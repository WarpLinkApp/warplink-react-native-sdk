import { NativeModules, Platform } from 'react-native';

export interface NativeWarpLinkModule {
  configure(config: object): Promise<void>;
  handleDeepLink(url: string): Promise<object | null>;
  /**
   * Whether the native SDK would treat this url as a WarpLink link: a host in
   * its known link-domain set, and a path that carries a slug.
   *
   * The one question this layer cannot answer for itself. The effective domain
   * set is the union of `aplnk.to`, what the host declared in code or in the
   * native manifest / Info.plist, and what `/sdk/validate` returned, and only
   * the native SDK holds all three. A copy in JavaScript would be a fourth
   * dialect, free to drift from the two that decide anything.
   *
   * Asked BEFORE the automatic path stamps its dedupe window or claims a tap,
   * which is what both natives do for themselves: Android
   * `AutoLinkHandler.dispatch` returns on `WarpLink.isWarpLinkUri` before
   * `claimLocked`, iOS `open()` returns on `WarpLink.isWarpLinkURL` before
   * `shouldSuppressDuplicate`. Learning it afterwards from an `E_INVALID_URL`
   * rejection is too late, because the dedupe state has already changed.
   *
   * Resolves nothing, claims nothing, touches no network, and never rejects. A
   * string that is not a url at all answers false.
   */
  isWarpLinkUrl(url: string): Promise<boolean>;
  checkDeferredDeepLink(): Promise<object | null>;
  getAttributionResult(): Promise<object | null>;
  isConfigured(): Promise<boolean>;
  /**
   * Whether the deferred attribution check has definitively completed for this
   * install. Read before the automatic deferred dispatch so a matched deferred
   * link reaches `onLink` at most once across launches (native returns the
   * cached match on every call, so the TS layer must gate on this).
   *
   * Scoped to ONE install, deliberately. It must go back to `false` after the
   * app is deleted and installed again, and after a restore from backup,
   * because a reinstall counts as an install and has to be attributed again.
   * Backing it with storage that outlives the install (an iOS Keychain item,
   * a backed-up preference) is the defect this contract exists to prevent: the
   * automatic deferred dispatch below would read `true` on the first launch
   * after a reinstall and skip attribution entirely. "Has this device ever been
   * attributed" is a separate native marker, and it gates nothing.
   */
  isAttributionComplete(): Promise<boolean>;
  /**
   * Where the native deferred check stands, read without sending anything.
   * Resolves `{ state, retryAt? }`, with `retryAt` in epoch milliseconds for
   * `waiting` only. Before `configure` the state is `notChecked`.
   */
  getDeferredCheckStatus(): Promise<object>;
  getInitialURL(): Promise<string | null>;
  /**
   * The version of the NATIVE SDK this bridge is built against, as that SDK
   * reports it over the wire.
   *
   * Deliberately not read from package.json. React Native pins its native SDK
   * by hand, and the published 1.0.2 pinned an Android SDK that reported
   * `0.1.1` while npm said `1.0.2`. A value taken from the package would agree
   * with itself and hide exactly that drift.
   */
  getSdkVersion(): Promise<string>;
  /**
   * Hands pasted text to the native referral redeemer. Resolves `null` for
   * text that is not an invitation. Rejects with a coded error when the
   * invitation is refused, expired or could not be confirmed yet.
   */
  redeemInvitation(text: string): Promise<object | null>;
  /**
   * Claims the referral behind this install. Resolves a result map whose
   * status may be `none`. Rejects only for a key or network failure.
   */
  claimReferral(installerId: string): Promise<object>;
  /**
   * Reports a free trial. Resolves `counted`, `already_counted` or
   * `not_counted`. Rejects like `claimReferral`.
   */
  trialStarted(userId: string): Promise<string>;
  /**
   * Resolves once `milliseconds` have passed, timed by native. React Native on
   * Android runs JavaScript timers only while a screen is resumed or a headless
   * task runs, so a limit that must hold after a push cannot use `setTimeout`.
   */
  resolveAfter(milliseconds: number): Promise<void>;
  /**
   * Tether read now. Takes no argument: the native SDK reads the clipboard
   * (iOS) or reads nothing (Android), so no clipboard text crosses the bridge.
   * Resolves `{ kind, link | reason | receipt }`.
   */
  readTether(): Promise<object>;
  /** The last test receipt, kept in native memory only. */
  getTetherTestReceipt(): Promise<string | null>;
  /**
   * Clears the Test attribution state of the native SDK. A live key makes this
   * a successful no-op. Rejects with `E_STORAGE_ERROR` when a stored item could
   * not be deleted, and `E_NOT_CONFIGURED` before `configure`. The bridge runs
   * the native SDK with its own automatic deferred check off, so the restart
   * after a reset is the JS layer's.
   */
  clearAttribution(): Promise<void>;
}

export const DEEP_LINK_EVENT = 'onWarpLinkDeepLink';

const LINKING_ERROR =
  `The package '@warplink/react-native' doesn't seem to be linked. Make sure:\n\n` +
  Platform.select({
    ios: "- You have run 'pod install'\n",
    default: '',
  }) +
  '- You rebuilt the app after installing the package\n' +
  '- You are not using Expo Go\n';

function createProxy(): NativeWarpLinkModule {
  return new Proxy({} as NativeWarpLinkModule, {
    get() {
      throw new Error(LINKING_ERROR);
    },
  });
}

const NativeWarpLink: NativeWarpLinkModule =
  NativeModules['WarpLinkModule'] ?? createProxy();

export default NativeWarpLink;
