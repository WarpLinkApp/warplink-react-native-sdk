import NativeWarpLink from '../NativeWarpLink';
import { CALL_WAIT_CEILING_MS } from './waits';

/**
 * Holds back the calls that report this install while the wrapper has yet to
 * ask native for its automatic deferred check.
 *
 * Native makes a claim or a trial report wait for a check that is in flight.
 * The wrapper asks for that check only after the launch link and a native
 * round trip, so without a hold a call made right after configure() would
 * reach native first and be sent without the install the check matches.
 */
const holds = new Set<Promise<void>>();

/**
 * Starts a hold. The returned step ends it: once native was asked for the
 * check, or once it is clear that it will not be. Running it again does nothing.
 */
export function holdInstallReports(): () => void {
  let end: () => void = () => undefined;
  const hold = new Promise<void>((resolve) => {
    end = resolve;
  });
  holds.add(hold);
  return () => {
    holds.delete(hold);
    end();
  };
}

/**
 * Ends a hold at once when the first check of this install is done, since no
 * check follows that a call should wait for. Ends it too when native cannot say.
 */
export async function releaseIfCheckDone(release: () => void): Promise<void> {
  try {
    if (await NativeWarpLink.isAttributionComplete()) {
      release();
    }
  } catch {
    release();
  }
}

async function noHoldLeft(): Promise<void> {
  while (holds.size > 0) {
    await Promise.all(holds);
  }
}

/**
 * Native times the limit, see `resolveAfter`. A native build older than this
 * JavaScript has no such method, so a JavaScript timer steps in: a call must
 * never fail because the limit could not be timed.
 */
async function callWaitLimit(): Promise<void> {
  try {
    await NativeWarpLink.resolveAfter(CALL_WAIT_CEILING_MS);
  } catch {
    await new Promise<void>((resolve) => setTimeout(resolve, CALL_WAIT_CEILING_MS));
  }
}

/**
 * Resolves once no hold is left, those started while waiting included, and
 * after `CALL_WAIT_CEILING_MS` at the latest.
 */
export function afterCheckRequested(): Promise<void> {
  if (holds.size === 0) {
    return Promise.resolve();
  }
  return Promise.race([noHoldLeft(), callWaitLimit()]);
}
