import NativeWarpLink from '../NativeWarpLink';
import { mapNativeError } from '../native-error';
import type { WarpLinkConfig } from '../types';
import { abandonSession, beginSession, currentSink, isCurrentGeneration } from './auto-session';
import { holdInstallReports, releaseIfCheckDone } from './check-handoff';
import { clearStamp } from './dedupe-stamp';
import { dispatchDeferredLink, retryDeferredLink } from './deferred-link';
import {
  configureSignature,
  forgetLiveConfigure,
  joinLiveConfigure,
  liveConfigureFor,
  ownRun,
  recordDeferredRun,
  recordLiveConfigure,
} from './live-configure';
import { dispatchColdStartLink } from './launch-link';
import { subscribeUrlHandler } from './native-subscription';
import { autoDispatchUrl } from './auto-dispatch';
import { claimAutoTap } from './tap-ledger';
import { buildNativeConfig, hasValidApiKey, reportInvalidKey } from './configure-options';

const TEST_KEY_PREFIX = 'wl_test_';

let autoWarmUnsub: (() => void) | null = null;

function teardownAutoWiring(): void {
  if (autoWarmUnsub) {
    autoWarmUnsub();
    autoWarmUnsub = null;
  }
  // Abandons any in-flight dispatch for the same reason configure() does: its
  // result belongs to a configuration that no longer exists. The tap counters
  // are deliberately NOT reset: a tap still in flight across a reconfigure must
  // never share a number with a new one.
  abandonSession();
  clearStamp();
}

/**
 * Configures the native module. Resolves true when the rest of the launch is to
 * go ahead. A failure goes to the sink when auto-wiring is on, and otherwise
 * rejects so an awaiting caller sees it: never a bare unhandled rejection.
 */
async function configureNative(
  config: Record<string, unknown>,
  generation: number
): Promise<boolean> {
  try {
    await NativeWarpLink.configure(config);
    return true;
  } catch (error) {
    forgetLiveConfigure(generation);
    const err = mapNativeError(error);
    const sink = currentSink(generation);
    if (sink) {
      sink({ error: err });
      return false;
    }
    // Superseded mid-flight: a later configure() owns the SDK now, so this
    // failure is not the caller's to act on and must not reach the new sink.
    if (!isCurrentGeneration(generation)) {
      return false;
    }
    throw err;
  }
}

async function finishConfigure(
  config: Record<string, unknown>,
  wantDeepLinks: boolean,
  wantDeferred: boolean,
  generation: number,
  coldTap: number | null,
  release: () => void
): Promise<void> {
  if (!(await configureNative(config, generation))) {
    return;
  }
  if (wantDeferred) {
    // Not awaited: the launch link does not wait for this answer.
    void releaseIfCheckDone(release);
  }
  try {
    if (wantDeepLinks && coldTap !== null && currentSink(generation)) {
      await dispatchColdStartLink(generation, coldTap);
    }
  } finally {
    // The deferred check runs even when the cold-start host callback threw
    // (routine in React Native when the navigation container is not mounted
    // yet). Skipping it would mean no attribution request for this launch.
    // A throw from the deferred dispatch's own host callback still
    // propagates; when both throw it is the one configure() rejects with.
    if (wantDeferred && isCurrentGeneration(generation)) {
      const hasSink = currentSink(generation) !== null;
      const check = dispatchDeferredLink(generation);
      // The check holds those calls itself until it has asked native.
      release();
      // With a sink, await so a host callback throw still rejects configure().
      // Without one there is nothing to deliver, so fire and forget. Awaiting
      // would block configure() on a full attribution round trip.
      if (hasSink) {
        await check;
      } else {
        recordDeferredRun(generation, check);
      }
    }
  }
}

/** The body of `WarpLink.configure`: see its documentation. */
export function configureSdk(options: WarpLinkConfig): Promise<void> {
  if (!hasValidApiKey(options)) {
    reportInvalidKey(options);
    return Promise.resolve();
  }

  const config = buildNativeConfig(options);
  const wantDeepLinks = options.onLink != null && options.automaticDeepLinks !== false;
  const wantDeferred = options.automaticDeferredDeepLinks !== false;

  // The same key and options again is the session already running.
  const signature = configureSignature(config, wantDeepLinks, wantDeferred);
  const running = liveConfigureFor(signature);
  if (running) {
    return joinLiveConfigure(running, options.onLink, wantDeferred ? retryDeferredLink : null);
  }

  // Reset any prior auto-wiring so reconfiguration is clean.
  teardownAutoWiring();

  // Claim a generation BEFORE any await: everything this call starts is
  // tagged with it, and a later configure() invalidates the lot.
  const generation = beginSession(options.onLink ?? null, {
    testKey: options.apiKey.startsWith(TEST_KEY_PREFIX),
    restartDeferred: wantDeferred,
  });

  // Register the warm-start listener synchronously so events that arrive
  // during/after native configuration are captured.
  if (wantDeepLinks) {
    autoWarmUnsub = subscribeUrlHandler(autoDispatchUrl);
  }

  // The launch url arrived before anything this configure() will hear, so its
  // tap is claimed now, ahead of any warm tap made while the native side
  // configures. Claimed after that await it would be numbered behind such a tap
  // and could silence the tap the user made last. Claimed with no url yet, let
  // alone a classification of one: the launch link records the tap as unused
  // when the url turns out to be foreign, or a duplicate of a warm arrival.
  const coldTap = wantDeepLinks ? claimAutoTap() : null;

  // Claims and trial reports made from here wait until the automatic check was
  // asked for, or native says none is due. The hold ends with the run at the
  // latest, and each call waits CALL_WAIT_CEILING_MS at most.
  const release = wantDeferred ? holdInstallReports() : () => undefined;
  const settled = finishConfigure(
    config, wantDeepLinks, wantDeferred, generation, coldTap, release
  ).finally(release);
  recordLiveConfigure(signature, generation, settled);
  return ownRun(settled);
}
