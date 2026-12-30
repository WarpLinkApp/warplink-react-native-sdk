# Changelog

All notable changes to the WarpLink React Native SDK will be documented in this
file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.6.0] - 2026-12-30

### Added

- **`WarpLink.signedUp(userId)`.** Reports that a person created an account, so
  the signup counts for the link the install came from. It makes the same report
  as `claimReferral`, under a clearer name for apps without referral links. An
  app that already calls `claimReferral` when an account is created needs no
  change.
- **`WarpLink.trialStarted(userId)`.** Reports that a person started a free
  trial, so the trial counts for the link the install came from. Call it when
  the trial starts, not at app launch. It resolves `counted`, `already_counted`
  or `not_counted`. A call made while the first-launch check is still open waits
  for it, up to 30 seconds, so do not block your next screen on the answer. With
  debug logging on, the native SDK logs why a trial was not counted.

### Changed

- `claimReferral` also sends the native SDK's installation id, so a signup can
  be counted when the install has no stored match yet, such as an install from
  Google Play.
- The native SDKs are 1.6.0: `app.warplink:sdk:1.6.0` on Android and WarpLink
  iOS 1.6.0 or later.
- On iOS the native SDK's privacy manifest declares the user id your app passes
  to `signedUp`, `claimReferral` and `trialStarted`: linked to identity, not used for
  tracking, for App Functionality and Analytics.
  It now declares the device ID and the reinstall flag as linked to identity too.
  Update your App Store privacy answers if they say "not linked".

### Fixed

- A claim made while the first-launch check was still open was sent without the
  install it matched. `claimReferral` now waits for that check to answer or
  fail, then sends, also when you call it right after `configure()`. The wait always
  has a limit, and an install whose first check is complete does not wait.

## [1.5.0] - 2026-12-29

### Added

- **`E_KEY_APP_MISMATCH`.** A `403` with the code `KEY_APP_MISMATCH` now has its
  own error code. Before, it surfaced as `E_INVALID_API_KEY`, which sent you to
  check a key that was valid. The SDK key is tied to a different app: use the
  SDK key created for this app. It applies to the deferred check, a pasted
  invitation and a referral claim. A `403` with any other code, and every `401`,
  still surfaces as `E_INVALID_API_KEY`. Add the new code to any `switch` over
  `ErrorCodes`.

### Changed

- On Android, the React Native SDK uses WarpLink 1.5.0 to send up to
  16,384 characters of the Google Play install referrer. This keeps long,
  encoded campaign details intact for attribution.
- `MatchMethod` has a new value, `'referrer'`. A match that the server stored
  as `referrer` (a plain link ID from the Play install referrer) no longer
  reads as `'android_referrer'`, which now means an invitation token only.

### Fixed

- On Android, attribution requests now report `react-native` as their
  `sdk_platform`, like iOS. They reported `android` or nothing, so React Native
  apps could not be told apart from native Android apps.

## [1.4.1] - 2026-11-22

### Changed

- The npm description and keywords now name deferred deep linking, install
  attribution, Tether and referral handoff, so the package is easier to find.
  No behavior changes.
- The README links the Tether guide at https://warplink.app/docs/tether.

## [1.4.0] - 2026-11-22

### Added

- **`WarpLink.getDeferredCheckStatus()`.** A read-only status that tells a check
  the SDK skipped from a check that found no match. It resolves
  `{ state, retryAt? }`, where `state` is `'notChecked'`, `'checking'`,
  `'matched'`, `'noMatch'`, `'waiting'`, `'skippedOldInstall'` or `'stopped'`.
  For `'waiting'`, `retryAt` is the time the next check is allowed, in epoch
  milliseconds. It sends no request, and it comes from state stored on the
  device, so a relaunch keeps it. A `wl_test_` key never reports `'waiting'`,
  `'skippedOldInstall'` or `'stopped'`. The types `DeferredCheckState` and
  `DeferredCheckStatus` are exported.
- **Tether read modes.** `configure({ tetherReadMode })` takes `'pasteButton'`
  (the default), `'automatic'` or `'onCall'`. The default never shows the iOS
  paste alert. An unknown value falls back to `'pasteButton'`.
- **`<WarpLinkPasteButton />`.** The system paste button, bridged from the
  native iOS control. The person taps it, and the native SDK redeems the code.
  It renders nothing on Android and on iOS below 16.
- **`WarpLink.readTether()`.** Reads the clipboard for a Tether code on demand
  and resolves with a `TetherReadResult`: `matched`, `noCode` (with a reason),
  `unusable` or `test`. On Android it resolves `noCode` with a `null` reason.
- **`WarpLink.lastTetherTestReceipt()`.** The receipt of the last test code
  (`wl1t_`) this session, or `null`.
- Types `TetherReadMode`, `TetherMissReason` and `TetherReadResult`.

### Changed

- When a Tether code resolves an exact link after `onLink` already received an
  estimate, through `readTether()` or `<WarpLinkPasteButton />`, `onLink` fires
  again with the exact link (`matchType: 'deterministic'`, `evidenceClass:
  'exact'`). The same link is never delivered twice, whatever its evidence. Links are the same when the link id matches.
- **Far fewer repeat attribution requests.** The first-launch check is still
  automatic and still sends one request when it succeeds. When it does not
  succeed, it now asks less often. The native SDKs make these decisions, and
  this package runs the check through them, so it follows the same rules.
  - An install older than 30 days sends no request and answers no match.
  - An install older than 48 hours sends no raw device signals.
  - After a check fails, the next one waits 15 minutes, then 1 hour, 6 hours
    and 1 day. The SDK stops for good 3 days after the first failure. A call
    made during a wait answers no match and sends nothing.
  - The check starts only while your app is on screen. A call made earlier
    waits and then runs.
  - A `wl_test_` key skips the age limits and the waits, so you can test a
    first launch as often as you like.
- Calling `WarpLink.configure` with the same key and the same options keeps
  the running session. It does not configure the native SDK again. A new
  `onLink` function replaces the old one and receives the results. If the
  first-launch check has not finished and none is running, the call asks the
  native SDK for one more check, at most once a minute. The native SDK decides
  whether that sends a request: a check inside its wait, or on an install past
  the age limit, sends nothing. A `wl_test_` key follows the same minute. A
  different key or different options still rebuilds the SDK.
- The native SDKs this package bridges to are now 1.4.0 on Android and iOS.
- Android never reads the clipboard. A test code in the install referrer
  returns its receipt and records nothing.

## [1.3.0] - 2026-11-02

### Added

- **`WarpLink.clearAttribution()`.** Forgets this install's attribution so the
  next first launch can be tested again. It works with a `wl_test_` key and
  does nothing, resolving normally, with a `wl_live_` key. With a Test key and
  the automatic deferred check on, a fresh check starts and a match reaches
  `onLink`.
- **`E_STORAGE_ERROR`.** A new error code, raised only by
  `clearAttribution()`, which rejects with it when a stored item could not be
  deleted. Calling again is safe.

### Changed

- The native SDKs this package bridges to are now 1.3.0 on Android and iOS.

## [1.2.0] - 2026-10-25

### Added

- **`WarpLink.redeemInvitation(text)`.** Pass the text a person pasted. It
  resolves a `WarpLinkDeepLink` when the text is an invitation that matched, and
  `null` when it is not an invitation. A refused invitation rejects with a
  `WarpLinkError` (code `E_SERVER_ERROR`) whose message tells the person to open
  the link again. A network failure rejects once. The native SDK keeps the
  invitation and tries again on a later launch, a bounded number of times. A
  resumed invitation is delivered through `getAttributionResult()` and
  `claimReferral`, not through `onLink`.
- **`WarpLink.claimReferral(installerId)`.** Claim the referral behind this
  install for the person who just signed up. It resolves a `ReferralClaimResult`
  whose `status` is `claimed`, `flagged`, `ignored` or `none`. Status `none` is
  an answer, not an error. Calling again with the same id returns the same
  claim.
- **Evidence fields on `WarpLinkDeepLink` and `AttributionResult`.**
  `attributionId`, `matchMethod`, `evidenceClass`, `replayState`,
  `capturedParams` and `tappedAt`. A payload from an older native SDK, or a
  value this version does not know, reads as `null` (`{}` for `capturedParams`).
  An unknown value is never read as exact.

### Changed

- **Upgrade note for TypeScript.** `WarpLinkDeepLink` and `AttributionResult`
  now carry the six evidence fields (`attributionId`, `matchMethod`,
  `evidenceClass`, `replayState`, `capturedParams`, `tappedAt`) as required
  properties. Code that only reads these objects needs no change. Code that
  builds them itself, such as test fixtures and mocks, must set all six, using
  `null` for the first four and the last, and `{}` for `capturedParams`.
- The native SDKs this package bridges to are now 1.2.0 on Android and iOS.
- The package reads no clipboard. The host app passes the pasted text.

## [1.1.1] - 2026-10-10

### Changed

- **Rate limits are retried once.** The native SDKs this package bridges to now
  retry a `429` from the link resolve or the attribution match once when its
  `Retry-After` is 5 seconds or less (1 second when the header is unreadable). A
  longer `Retry-After` is not retried. When the call still fails, it rejects with
  a `WarpLinkError` whose code is `E_SERVER_ERROR`. The JavaScript API does not
  change.

### Match guarantee

`matchGuaranteed` is not a credential. Use it, like a confidence threshold, to
pick the destination the attribution result routes to, and keep sign-in and
personal data on your own authentication.

On Android, a deterministic match comes from the Play Install Referrer. On iOS,
the IDFV lookup returns the install the device already has, with that install's
own match type and confidence.

## [1.1.0] - 2026-09-15

Additive, opt-out release. A bare `configure({ apiKey, onLink })` now makes deep
linking, deferred deep linking, and attribution work automatically. Every piece
stays disable-able and all existing manual methods are preserved, so upgrading is
non-breaking.

### Added

- Opt-out configuration: `configure()` gains a single `onLink` sink plus
  `automaticDeepLinks` (default `true`) and `automaticDeferredDeepLinks`
  (default `true`). When `onLink` is provided, cold-start, warm-start, and
  deferred matches are auto-wired into that one callback (disambiguate deferred
  installs via `WarpLinkDeepLink.isDeferred`). A light internal dedupe prevents
  the same source URL from being dispatched twice.
- The deferred deep link check auto-fires from `configure()` and routes its
  result through `onLink`. It fires with or without `onLink`, matching iOS and
  Android: that request is what attributes the install, and the match is
  recorded server-side either way. Pass `automaticDeferredDeepLinks: false` to
  switch it off. With no `onLink` the check runs in the background, so the
  promise returned by `configure()` does not wait on it.
- Custom domain support: the native SDKs this package bridges to now resolve deep
  links on your organization's verified custom domains, fetched when the SDK is
  configured and cached for offline launches, instead of only `aplnk.to`.
- **`linkDomains` configure option:** declare the hosts that serve your links,
  for example `linkDomains: ['links.yourapp.com']`. Optional and additive. The
  fetched domain list arrives over the network, but a link that opens your app
  has to be recognized as yours immediately. Declared domains are known from the
  first line of `configure()`, so custom-domain links resolve on first launch and
  offline, and they are merged with the fetched list. The equivalent no-code
  declarations are a `WarpLinkDomains` array in `Info.plist` on iOS and an
  `<meta-data android:name="app.warplink.DOMAINS" android:value="..." />` entry
  in the Android manifest, both read natively; declaring in several places is
  safe. Entries are trimmed, lowercased and reduced to their host natively
  (`https://Links.YourApp.com/` and `links.yourapp.com` are the same domain);
  `www.` is a real host and is never stripped.
- Attribution requests now carry the host app's identifier (`app_bundle_id` on
  iOS, `app_package_name` on Android), added by the native SDKs this package
  bridges to. An API key is scoped to an organization rather than to one app, so
  an organization shipping more than one app could have an install attributed to
  a sibling app. Nothing to configure and no JavaScript field to pass: the
  native modules read the identifier from the app itself.
- **Reinstall flag:** attribution requests now carry `is_reinstall`, added by
  the native SDKs this package bridges to. It is `true` when the device had
  already completed WarpLink attribution for your app under an earlier install.
  A reinstall is still an install: it is still attributed and still counted, and
  the flag only lets the two be told apart afterwards. The native SDKs decide
  the value from two separate markers, one tied to the install and one tied to
  the device. Nothing to configure and no JavaScript field to pass: the flag is
  reported to the attribution API and is not surfaced to your app.
- **`E_PASSWORD_REQUIRED`:** a named error code for a password protected link.
  Resolving one returns no destination and no platform URLs, because the password
  is checked in the browser and the app never sees it. Earlier versions reported
  that refusal as an invalid API key. Handle it by opening the short URL itself
  with `Linking.openURL`: the password form lives there, and a correct password
  redirects on to the destination. A link on a suspended custom domain reuses the
  existing `E_LINK_NOT_FOUND`, so no second code was added.

### Changed

- **`configure()` now returns a `Promise<void>`** instead of being synchronous
  fire-and-forget. The API key **format** is still validated synchronously, but
  a malformed key no longer throws: it logs a warning, is reported to `onLink` as
  an `{ error }` event with code `E_INVALID_API_KEY_FORMAT`, and leaves the SDK
  unconfigured, matching iOS and Android. The returned promise resolves once native
  configuration (including the automatic cold-start and deferred dispatch)
  completes. A native configuration failure is delivered to `onLink` as an
  `{ error }` event when `onLink` is provided, or rejects the promise when it is
  not.
- **Attribution signals:** attribution requests stop sending `user_agent` and
  screen width/height. The enriched body carries `accept_language` and
  `timezone_offset` (plus the optional `device_id` / IDFV on iOS); the server
  derives the IP and computes the fingerprint hash.
- **Attribution signals:** the body now also carries `timezone`, the IANA zone
  name (read by the native SDKs this package bridges to), alongside `timezone_offset`. The zone name carries more entropy
  than a raw offset and does not shift at a daylight-saving boundary. The offset
  is still sent, and still used, when the server has no zone name for the click.
- **Match guarantee:** a resolved link now exposes `matchGuaranteed`. It is
  `true` only for a deterministic match (a real universal/app link or the install
  referrer) and `false` for a probabilistic one.
- **Match window:** the deferred payload's default lifetime drops from 72 hours
  to 6, with a 24-hour ceiling. The probabilistic tier only. Deterministic
  matches are unaffected.
- **First-launch robustness:** the first-launch marker is split into "attempted"
  vs "completed" and is consumed only on a definitive server response, so an
  offline first launch retries on the next launch. The marker is now scoped to
  one install on both platforms, in storage that neither an uninstall nor a
  restore from backup brings back, so a reinstall always re-runs attribution.
- **The tapped URL's parameters now reach the resolved link.** The native SDKs
  this package bridges to forward the tapped URL's query string when they resolve
  a link, so `WarpLinkDeepLink`'s `destination` and `deepLinkUrl` carry the link's
  UTM and custom parameters exactly as a browser redirect would, and
  `customParams` is the full parameter set on the resolved destination rather
  than an empty object. Nothing to configure and no JavaScript field to pass.
- **Resolved URLs are normalized like redirected ones.** `WarpLinkDeepLink`'s
  `destination` and the platform URLs come back shaped exactly the way the
  redirect path shapes them, so a bare origin arrives carrying its trailing
  slash, and the `customParams` object now includes the query parameters already
  present on the stored destination. Both were always true of a browser redirect.
  This happens on the server, so there is nothing to configure and no JavaScript
  field to pass.
- **In-app opens are now recorded as clicks.** Links an app opens directly
  through verified App Links or Universal Links appear in analytics, alongside
  the redirects that reach the link in a browser, and they count toward your
  plan's click allowance. This is a server-side change, so it applies to 1.0.x
  hosts too, and there is nothing to configure.

### Deprecated

- `matchWindowHours` on `configure()` is deprecated and ignored. The match window is
  server-authoritative (set per link in the dashboard, `match_window_hours`).

### Removed

- The `installId` field on `AttributionResult`. The native serializers never
  emitted it, so it was always `null`.

### Fixed

- **Taps count once.** An OAuth callback or an unrelated custom scheme reaches
  the bridge like any other url. The bridge asks the native SDK whether an
  arriving url is a WarpLink link before it records anything, which is what both
  native SDKs already do for themselves, so a foreign url takes no window,
  claims no tap, supersedes nothing, and is not resolved at all unless an
  explicit `onDeepLink()` subscriber asked for every event. Arrivals are handled
  in the order they arrive, so two taps milliseconds apart still count as one.
- **Attribution retries on the next launch** when the first response carries no
  usable match. A confirmed no-match completes the check. Fixed in the native
  SDKs this package bridges to.
- **A second `configure()` supersedes the first.** Each run is tagged with its
  configuration and stays silent once superseded.
- **Reinstalls are attributed on iOS and Android alike.** The gate lives in
  per-install storage that a delete and a restore from backup both clear. Fixed
  in the native SDKs this package bridges to.
- On Android, an install upgrading from 1.0.x is attributed.
- On iOS, an install upgrading from 1.0.x is reported as a first install. Fixed
  in the native SDKs this package bridges to.
- Android attribution requests on the install referrer path carry the device
  signals.
- `linkDomains` accepts a single string or an array on Android.
- A custom param sent as an explicit JSON null reaches JavaScript as `null`, not
  the string `"null"`, on Android.
- `checkDeferredDeepLink()` resolves with `null` on both platforms when a
  reconfigure abandons the check in flight.

- A URL whose path is not exactly one segment fails with `E_INVALID_URL`.
- **Both native SDK pins point at 1.1.0.**
- A tapped link that fails on a weak connection is retried by the native SDK
  this bridge is built against. Nothing changes in your JavaScript: one tap is
  still one `onLink` event.
- On iOS, a tap arriving after the app was backgrounded is retried by the native
  iOS SDK. Nothing changes in your JavaScript.
- **iOS and Android cancel a superseded tap the same way.** A superseded tap's
  own answer, success or failure, never reaches `onLink`.

## [1.0.2] - 2026-06-26

### Changed

- Version bump only. The JavaScript API and both native bridges are unchanged
  from 1.0.1.

## [1.0.1] - 2026-06-25

### Added

- `engines: { "node": ">=18" }` in `package.json`.

### Fixed

- The README requirements table lists React Native `>= 0.75.0`.

## [1.0.0] - 2026-06-17

### Changed

- First stable release. Promotes the initial API surface to 1.0.0 with semantic
  versioning guarantees. Single TypeScript API bridging to the native iOS and
  Android WarpLink SDKs: `configure()`, `handleDeepLink()`,
  `getInitialDeepLink()`, `onDeepLink()`, `checkDeferredDeepLink()`, and
  `getAttributionResult()`.

## [0.1.1] - 2026-06-07

### Changed

- The podspec now declares the iOS SDK as a Swift Package Manager dependency,
  which React Native 0.75 and later autolink. It was previously left for the
  consuming app to add to its own Xcode project. `peerDependencies` moves to
  React Native `>= 0.75.0`, and the Podfile needs
  `use_frameworks! :linkage => :dynamic`.
- The Android dependency moves to `app.warplink:sdk:0.1.1`, which carries the
  Play Install Referrer attribution fix.
- The explicit Android `sourceDir` is dropped from `react-native.config.js`.

### Fixed

- Both native bridges import the module names the SDKs publish: `WarpLink` and
  `app.warplink.*`.
- `WarpLinkOptions` is built through its initializer on both platforms, in place
  of a mutable-property form on iOS and a `Builder` on Android.
- `matchType` reaches JavaScript as a string.
- A rejected promise carries an `E_*` code mapped from the specific SDK error,
  in place of a single fallback code.
- `addListener` and `removeListeners` are declared on the Android module, which
  `NativeEventEmitter` requires of the module it wraps.

## [0.1.0] - 2026-05-16

### Added

- First published release. One TypeScript API bridging to the native iOS and
  Android WarpLink SDKs: `configure()`, `handleDeepLink()`,
  `getInitialDeepLink()`, `onDeepLink()`, `checkDeferredDeepLink()`,
  `getAttributionResult()`, and `isConfigured()`.
