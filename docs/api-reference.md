# API Reference

Complete reference for all public types and methods in the WarpLink React Native SDK.

## WarpLink

The main entry point for the SDK. Exported as both a named and default export from `@warplink/react-native`.

```typescript
import { WarpLink } from '@warplink/react-native';
// or
import WarpLink from '@warplink/react-native';
```

### Methods

#### `configure(options)`

```typescript
configure(options: WarpLinkConfig): Promise<void>
```

Configure the SDK with your SDK key. Must be called before any other SDK methods.

Pass an `onLink` callback to enable the **opt-out model**: cold-start, warm-start,
and deferred deep links are auto-wired and funneled into that one callback. Each
source is independently disable-able via `automaticDeepLinks` /
`automaticDeferredDeepLinks`.

**Parameters:**

| Parameter | Type | Description |
|-----------|------|-------------|
| `options` | `WarpLinkConfig` | Configuration object with your SDK key, `onLink`, and optional settings. |

**Behavior:**
- Returns a `Promise<void>` that resolves once native configuration (and any
  automatic cold-start + deferred dispatch) completes.
- The SDK key **format** is validated **synchronously**, but a malformed key
  does **not** throw. It logs a warning, is reported to `onLink` as an
  `{ error }` event with code `E_INVALID_API_KEY_FORMAT`, and leaves the SDK
  unconfigured. iOS and Android behave the same way.
- A native/server configuration failure is delivered to `onLink` as an
  `{ error }` event when `onLink` is provided; otherwise the returned promise
  rejects with a mapped `WarpLinkError`.
- Cold-start and warm-start auto-wiring only activates when `onLink` is
  provided. The deferred check is the exception: it is the install attribution
  request, so it fires with or without `onLink` unless
  `automaticDeferredDeepLinks` is `false`. A repeat of the same URL within
  1.5 seconds is dispatched to `onLink` once (for example when it arrives as
  both a cold start and a warm start).
- Reconfiguring tears down prior auto-wiring first (idempotent).
- Calling `configure()` again with the same key and the same options keeps the
  running session. It does not configure the native SDK again, and a new
  `onLink` replaces the old one. If the first-launch check has not finished and
  none is running, the call asks the native SDK for one more check, at most
  once a minute. The native SDK decides whether that sends a request.
- `linkDomains` is forwarded to the native layer untouched. Normalization
  (trim, lowercase, full URL reduced to its host) happens natively, so the same
  rules apply to domains declared in `Info.plist` or the Android manifest.
- Call once at app startup, outside of any React component.

**Example:**

```tsx
import { WarpLink } from '@warplink/react-native';

// Opt-out model: one call wires everything.
WarpLink.configure({
  apiKey: 'wl_live_yoursdkkeyhere000000000000000000',
  onLink: ({ deepLink, error }) => {
    if (deepLink) navigate(deepLink.deepLinkUrl ?? deepLink.destination);
    else if (error) console.error(error.code, error.message);
  },
});

// Disable individual pieces to wire them manually.
WarpLink.configure({
  apiKey: 'wl_live_yoursdkkeyhere000000000000000000',
  onLink: handleLink,
  debugLogging: true,
  automaticDeepLinks: false,
  automaticDeferredDeepLinks: false,
});
```

---

#### `handleDeepLink(url)`

```typescript
handleDeepLink(url: string): Promise<WarpLinkDeepLink | null>
```

Resolve a deep link URL to its link data. Call this when you receive a URL from the native layer that you want to resolve manually.

**Parameters:**

| Parameter | Type | Description |
|-----------|------|-------------|
| `url` | `string` | The deep link URL to resolve (e.g., `https://yourapp.aplnk.to/abc123`). |

**Returns:** `Promise<WarpLinkDeepLink | null>`, the resolved deep link, or `null` if the response could not be deserialized.

**Errors:**

| Error Code | When |
|------------|------|
| `E_NOT_CONFIGURED` | SDK not configured yet |
| `E_INVALID_URL` | URL is not a recognized WarpLink domain |
| `E_LINK_NOT_FOUND` | Link does not exist or is turned off |
| `E_PASSWORD_REQUIRED` | Link is password protected, so it resolves to nothing |
| `E_NETWORK_ERROR` | Network request failed |
| `E_SERVER_ERROR` | The server refused or failed the request: a 5xx, an expired link (410) or a rate limit (429) |
| `E_INVALID_API_KEY` | Key rejected by server |
| `E_DECODING_ERROR` | Response parsing failed |

**Example:**

```tsx
try {
  const deepLink = await WarpLink.handleDeepLink('https://yourapp.aplnk.to/abc123');
  if (deepLink) {
    console.log('Link ID:', deepLink.linkId);
    console.log('Destination:', deepLink.destination);
    if (deepLink.deepLinkUrl) {
      console.log('Deep link URL:', deepLink.deepLinkUrl);
    }
  }
} catch (error) {
  if (error instanceof WarpLinkError) {
    console.error(`[${error.code}] ${error.message}`);
  }
}
```

---

#### `checkDeferredDeepLink()`

```typescript
checkDeferredDeepLink(): Promise<WarpLinkDeepLink | null>
```

Check for a deferred deep link on first launch. Returns `null` if no match was found. Once the check has completed, later calls return the same cached result instead of running it again.

**Returns:** `Promise<WarpLinkDeepLink | null>`, the matched deep link with `isDeferred: true`, or `null`.

**Behavior:**
- On the first launch of an install: collects device signals, sends them to the attribution API, and returns the match result.
- On subsequent launches of that same install: returns the cached result without a network request, which is the match found on the first launch, or `null` if there was none.
- After a reinstall: the check runs again, on both platforms. A reinstall counts as an install and is attributed again.
- The matched deep link has `isDeferred: true` and includes `matchType`, `matchConfidence`, and `matchGuaranteed`.

**Errors:**

| Error Code | When |
|------------|------|
| `E_NOT_CONFIGURED` | SDK not configured yet |
| `E_NETWORK_ERROR` | Network request failed |
| `E_SERVER_ERROR` | The server refused or failed the request: a 5xx or a rate limit (429) |
| `E_INVALID_API_KEY` | Key rejected by server |
| `E_KEY_APP_MISMATCH` | The SDK key belongs to a different app |
| `E_DECODING_ERROR` | Response parsing failed |

**Example:**

```tsx
const link = await WarpLink.checkDeferredDeepLink();
if (link?.isDeferred) {
  const confidence = link.matchConfidence ?? 0;
  if (link.matchGuaranteed) {
    // Deterministic match: a reliable hint, never an identity
    personalizeOnboarding(link);
  }
  if (confidence > 0.5) {
    // High confidence: route to specific content
    navigateTo(link.deepLinkUrl ?? link.destination);
  } else {
    // Low confidence: show suggestion
    showSuggestion(link.destination);
  }
}
```

---

#### `getAttributionResult()`

```typescript
getAttributionResult(): Promise<AttributionResult | null>
```

Get install attribution data for the current app install. Returns the attribution match including the link that drove the install.

**Returns:** `Promise<AttributionResult | null>`, attribution data, or `null` when there is none yet: no link matched, or the first-launch check has not finished. `getDeferredCheckStatus()` tells the two apart.

**Behavior:**
- Reads the result stored on the device. It sends no request.
- Throws `E_DECODING_ERROR` when a non-null but malformed payload is returned,
  so a decode failure is distinguishable from a `null` answer.

**Errors:**

| Error Code | When |
|------------|------|
| `E_NOT_CONFIGURED` | SDK not configured yet |
| `E_DECODING_ERROR` | Non-null response could not be decoded |

**Example:**

```tsx
const attribution = await WarpLink.getAttributionResult();
if (attribution) {
  console.log('Matched link:', attribution.linkId);
  console.log('Match type:', attribution.matchType); // 'deterministic' or 'probabilistic'
  console.log('Confidence:', attribution.matchConfidence);
  console.log('Guaranteed:', attribution.matchGuaranteed); // true only when deterministic
  console.log('Is deferred:', attribution.isDeferred);
}
```

---

#### `getDeferredCheckStatus()`

```typescript
getDeferredCheckStatus(): Promise<DeferredCheckStatus>
```

Tells a check the SDK skipped from a check that found no match. It sends no request and comes from state stored on the device, so a relaunch keeps it.

**Returns:** `Promise<DeferredCheckStatus>`, `{ state, retryAt? }`.

| `state` | Meaning |
|---------|---------|
| `'notChecked'` | No check has finished and none is running. A failed check whose wait is over reads this too. |
| `'checking'` | A check is running, or waiting for the app to come on screen. |
| `'matched'` | The check finished and found a link. |
| `'noMatch'` | The check finished and found no link. |
| `'waiting'` | A check failed. No request is sent before `retryAt`, in epoch milliseconds. |
| `'skippedOldInstall'` | The install is older than 30 days by default, so no request is sent. |
| `'stopped'` | The SDK gave up, 3 days by default after the first failure. No request is sent. |

A `wl_test_` key never reports `'waiting'`, `'skippedOldInstall'` or `'stopped'`.

**Errors:** `E_DECODING_ERROR` when the native payload is malformed.

**Example:**

```tsx
const status = await WarpLink.getDeferredCheckStatus();
if (status.state === 'waiting') {
  console.log('Next check allowed at', new Date(status.retryAt ?? 0));
}
```

---

#### `redeemInvitation(text)`

```typescript
redeemInvitation(text: string): Promise<WarpLinkDeepLink | null>
```

Redeems the invitation in `text`, which the person pasted. This call reads nothing from the clipboard. It resolves the matched link, or `null` when the text is not an invitation. A refused invitation rejects with a `WarpLinkError` (code `E_SERVER_ERROR`) whose message says how to open the link again. After a network failure the native SDK keeps the invitation and tries again on a later launch. That later result is delivered through `getAttributionResult()` and `claimReferral`, not through `onLink`.

**Errors:** `E_NOT_CONFIGURED`, `E_NETWORK_ERROR`, `E_SERVER_ERROR`, `E_INVALID_API_KEY`, `E_KEY_APP_MISMATCH`

---

#### `claimReferral(installerId)`

```typescript
claimReferral(installerId: string): Promise<ReferralClaimResult>
```

Claims the referral behind this install for the person who just signed up. `installerId` is your own stable id for that person, 1 to 128 characters. Calling again with the same id returns the same claim. A `status` of `none` is an answer, not an error.

A call made while the first-launch check is still open waits for it, up to 30 seconds, so do not block your next screen on the answer.

---

#### `signedUp(userId)`

```ts
signedUp(userId: string): Promise<ReferralClaimResult>
```

Reports that a person created an account, so the signup counts for the link this install came from. Call it when the account is created, not at app launch or when an existing user signs in.

`userId` is your own stable id for that person, 1 to 128 characters. Use the same id you give `trialStarted`, never an email or other personal data. Calling again with the same id is safe.

It makes the same report as `claimReferral`, so use one of the two. The answer is a `ReferralClaimResult` and describes the referral, if a referral link led to the install. `none` means that there was no referral. It does not say whether the signup was counted.

The call fails for the same reasons as `trialStarted`. A call made while the first-launch check is still open waits for it, up to 30 seconds, so do not block your next screen on the answer.

---

#### `trialStarted(userId)`

```typescript
trialStarted(userId: string): Promise<TrialStartedResult>
```

Reports that a person started a free trial, so the trial counts for the link this install came from. Call it when the trial starts, not at app launch.

`userId` is your own stable id for that person, 1 to 128 characters. Use the same id you give `signedUp`, never an email or other personal data. Calling again with the same id is safe.

| `TrialStartedResult` | Meaning |
|---|---|
| `'counted'` | The trial was counted. |
| `'already_counted'` | The trial of this user was counted before. |
| `'not_counted'` | Nothing was counted: counting free trials is off for this app in the dashboard, or no WarpLink link led to this install. |

The call rejects with a `WarpLinkError` when the SDK is not configured, the id is empty or too long, the key is refused, or the server cannot be reached after its retries. A call made while the first-launch check is still open waits for it, up to 30 seconds, so do not block your next screen on the answer.

---

#### `clearAttribution()`

```typescript
clearAttribution(): Promise<void>
```

Forgets this install's attribution, so you can test a first launch again without deleting the app: the cached match, the attempt and completed markers, and any held referral invitation. Only the device is cleared. Server records are not deleted.

This is for testing. With a `wl_live_` key it does nothing and resolves. With a `wl_test_` key and `automaticDeferredDeepLinks` on, a check in progress is discarded and a new check starts. A match from it reaches `onLink`.

**Errors:** `E_NOT_CONFIGURED` before `configure`. `E_STORAGE_ERROR` when a stored item could not be deleted and some state may remain. Calling again is safe.

---

#### `sdkVersion()`

```typescript
sdkVersion(): Promise<string>
```

Returns the version of the native WarpLink SDK that your app runs. This is read from the native side, not from the `@warplink/react-native` package.

---

#### `isAttributionComplete()`

```typescript
isAttributionComplete(): Promise<boolean>
```

`true` when the first-launch check has finished for this install. It reads `false` again after the app is deleted and installed again, because a reinstall is checked again.

---

#### `isConfigured()`

```typescript
isConfigured(): Promise<boolean>
```

Check whether the SDK has been configured via `configure()`.

**Returns:** `Promise<boolean>`, `true` if `configure()` has been called successfully.

**Example:**

```tsx
const configured = await WarpLink.isConfigured();
if (!configured) {
  console.warn('WarpLink SDK not configured');
}
```

---

#### `onDeepLink(listener)`

```typescript
onDeepLink(listener: DeepLinkListener): () => void
```

Register a listener for incoming deep links (warm-start events). The listener receives deep link events when the app is already running and a new deep link arrives.

**Parameters:**

| Parameter | Type | Description |
|-----------|------|-------------|
| `listener` | `DeepLinkListener` | Callback function that receives `DeepLinkEvent` objects. |

**Returns:** `() => void`, an unsubscribe function. Call it to remove the listener.

**Behavior:**
- Supports multiple concurrent listeners. Each listener receives every event.
- When the last listener is removed, the native event subscription is cleaned up.
- The native event name is `onWarpLinkDeepLink`.

**Example:**

```tsx
import { useEffect } from 'react';
import { WarpLink } from '@warplink/react-native';

function App() {
  useEffect(() => {
    const unsubscribe = WarpLink.onDeepLink((event) => {
      if (event.deepLink) {
        console.log('Received deep link:', event.deepLink.destination);
        // Navigate to content
      } else if (event.error) {
        console.error('Deep link error:', event.error.code, event.error.message);
      }
    });

    return unsubscribe; // Clean up on unmount
  }, []);

  return <>{/* Your app */}</>;
}
```

---

#### `getInitialDeepLink()`

```typescript
getInitialDeepLink(): Promise<WarpLinkDeepLink | null>
```

Get the deep link that launched the app (cold start). Returns `null` if the app was not launched via a deep link.

**Returns:** `Promise<WarpLinkDeepLink | null>`, the resolved deep link, or `null`.

**Behavior:**
- Retrieves the initial URL from the native module, then resolves it via `handleDeepLink()`.
- Only returns a value on cold start, if the app was launched by tapping a WarpLink URL.

**Errors:**

| Error Code | When |
|------------|------|
| `E_NOT_CONFIGURED` | SDK not configured yet |
| `E_INVALID_URL` | URL is not a recognized WarpLink domain |
| `E_LINK_NOT_FOUND` | Link does not exist or is turned off |
| `E_PASSWORD_REQUIRED` | Link is password protected, so it resolves to nothing |
| `E_NETWORK_ERROR` | Network request failed |
| `E_SERVER_ERROR` | The server refused or failed the request: a 5xx, an expired link (410) or a rate limit (429) |
| `E_INVALID_API_KEY` | Key rejected by server |
| `E_DECODING_ERROR` | Response parsing failed |

**Example:**

```tsx
useEffect(() => {
  WarpLink.getInitialDeepLink().then((link) => {
    if (link) {
      console.log('App launched via deep link:', link.destination);
      navigateTo(link.deepLinkUrl ?? link.destination);
    }
  });
}, []);
```

---

#### `readTether()`

```typescript
readTether(): Promise<TetherReadResult>
```

Reads the clipboard for a Tether code now. This is the one read the `'onCall'`
read mode allows. The native SDK decides everything: whether the text is a code,
the request, and clearing the clipboard once the server accepts a valid code.
Clipboard text never reaches JavaScript.

On iOS the first read can show the system paste alert. On Android nothing is
read, and the result is `{ kind: 'noCode', reason: null }`.

**Returns:** `Promise<TetherReadResult>`. A code that led nowhere is a result,
not an error.

**Errors:**

| Error Code | When |
|------------|------|
| `E_NOT_CONFIGURED` | SDK not configured yet |
| `E_NETWORK_ERROR` | Network request failed |
| `E_SERVER_ERROR` | The server refused or failed the request: a 5xx or a rate limit (429) |

**Example:**

```tsx
const result = await WarpLink.readTether();
if (result.kind === 'matched') {
  navigateTo(result.link.deepLinkUrl ?? result.link.destination);
}
```

A `matched` result is returned to you. It also reaches `onLink` when it replaces a different link that `onLink` already received from the first-launch check.

---

#### `lastTetherTestReceipt()`

```typescript
lastTetherTestReceipt(): Promise<string | null>
```

The receipt the server returned for the last test code (`wl1t_`) in this
session, or `null`. It is kept in memory only, so it is gone after a restart or
`clearAttribution()`.

---

#### `<WarpLinkPasteButton />`

The system paste button that reads a Tether code. In the default `'pasteButton'`
mode this is the only way the clipboard is read: the person taps it, so iOS
shows no paste alert. The component renders nothing on Android and on iOS below
16.

```tsx
import { WarpLinkPasteButton } from '@warplink/react-native';

<WarpLinkPasteButton
  onResult={(result) => {
    if (result.kind === 'matched') navigateTo(result.link.destination);
  }}
  onError={(error) => console.warn(error.code)}
/>
```

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `onResult` | `(result: TetherReadResult) => void` | | Called with the outcome after a tap. |
| `onError` | `(error: WarpLinkError) => void` | | Called when the read or the request failed. |
| `style` | `StyleProp<ViewStyle>` | `{ width: 160, height: 44 }` | Layout. Your style is merged over the default size. |
| `baseBackgroundColor` | `ColorValue` | system | Button fill. |
| `baseForegroundColor` | `ColorValue` | system | Icon and label color. |
| `cornerStyle` | `'dynamic' \| 'fixed' \| 'small' \| 'medium' \| 'large' \| 'capsule'` | `'dynamic'` | Corner shape. |
| `displayMode` | `'iconAndLabel' \| 'iconOnly' \| 'labelOnly'` | `'iconAndLabel'` | What the button shows. |

---

## Types

### `TetherReadMode`

```typescript
type TetherReadMode = 'pasteButton' | 'automatic' | 'onCall';
```

| Mode | When the clipboard is read |
|------|----------------------------|
| `'pasteButton'` (default) | Only when the person taps `<WarpLinkPasteButton />`. No paste alert. |
| `'automatic'` | Once, at the first open. iOS shows its paste alert. |
| `'onCall'` | Only when your app calls `WarpLink.readTether()`. |

An unknown value falls back to `'pasteButton'`, so a typo never turns a read on.
Android reads no clipboard in any mode.

### `TetherReadResult`

```typescript
type TetherReadResult =
  | { kind: 'matched'; link: WarpLinkDeepLink }
  | { kind: 'noCode'; reason: TetherMissReason | null }
  | { kind: 'unusable' }
  | { kind: 'test'; receipt: string | null };
```

`noCode` carries the reason when the SDK knows it: `paste_not_allowed`,
`clipboard_empty`, `in_app_browser`, `expired`, `other_app`, `link_ended` or
`older_sdk`. `reason` is `null` on Android and for a reason this version does
not know. `unusable` means the answer could not be read. `test` is the answer
to a test code (`wl1t_`), which records nothing.

### `WarpLinkConfig`

Configuration options passed to `WarpLink.configure()`.

```typescript
interface WarpLinkConfig {
  apiKey: string;
  apiEndpoint?: string;
  debugLogging?: boolean;
  matchWindowHours?: number;
  linkDomains?: string[];
  onLink?: DeepLinkListener;
  automaticDeepLinks?: boolean;
  automaticDeferredDeepLinks?: boolean;
  tetherReadMode?: TetherReadMode;
}
```

| Property | Type | Required | Default | Description |
|----------|------|----------|---------|-------------|
| `apiKey` | `string` | Yes | | Your WarpLink **SDK key**, created under **Keys** > **SDK keys** in the dashboard. Must match `wl_live_` or `wl_test_` + 32 alphanumeric characters. An API key satisfies the format check but cannot record installs. |
| `onLink` | `DeepLinkListener` | No | | Single sink for cold-start, warm-start, AND deferred deep links. Providing it enables the opt-out auto-wiring. Disambiguate deferred results via `deepLink.isDeferred`. Native config failures arrive here as `{ error }`. |
| `automaticDeepLinks` | `boolean` | No | `true` | Auto-handle cold + warm start through `onLink`. Only applies when `onLink` is set. |
| `automaticDeferredDeepLinks` | `boolean` | No | `true` | Auto-fire the deferred check from `configure()` and deliver through `onLink`. The check itself runs with or without `onLink`, because it is the install attribution request; `onLink` only decides whether the match is handed back to you. |
| `tetherReadMode` | `TetherReadMode` | No | `'pasteButton'` | When the SDK reads the clipboard for a Tether code. See [`TetherReadMode`](#tetherreadmode). Applied on iOS only, because Android reads no clipboard. |
| `apiEndpoint` | `string` | No | `"https://api.warplink.app/v1"` | The API endpoint URL. Override for testing or custom deployments. |
| `debugLogging` | `boolean` | No | `false` | Enable debug logging in the native console. |
| `linkDomains` | `string[]` | No | `[]` | Extra hosts that serve your links, on top of `aplnk.to`. Declare your app's subdomain (`yourapp.aplnk.to`) and any custom domain here so links on them resolve on the very first launch and on offline launches. Additive: merged with the domains the SDK fetches. Full URLs are accepted and reduced to their host. See [Custom link domains](#custom-link-domains). |
| `matchWindowHours` | `number` | No | | **Server-side only / deprecated.** The effective match window is set per link in the dashboard (6 hours by default, 24 at most). Accepted for backward compatibility but has no client-side effect. |

#### Custom link domains

Your links are on your app's subdomain, such as `yourapp.aplnk.to` (the
dashboard shows yours), or on a custom domain. Apps made before app subdomains
also keep `aplnk.to`.

The SDK always recognizes `aplnk.to`. It also fetches your app subdomain and
your verified custom domains and caches them, but that answer arrives over the
network, and "is this URL mine?" has to be answered the instant a link opens
your app. On a first launch, or any launch that starts offline, the fetched
list is not there yet and your link is handed back to your app unresolved.

Declaring the domain locally closes that gap. Three places work, and all of them
are merged with each other and with the fetched list:

```tsx
WarpLink.configure({
  apiKey: 'wl_live_yoursdkkeyhere000000000000000000',
  linkDomains: ['yourapp.aplnk.to', 'links.yourapp.com'],
  onLink: handleLink,
});
```

```xml
<!-- iOS: ios/YourApp/Info.plist -->
<key>WarpLinkDomains</key>
<array>
  <string>yourapp.aplnk.to</string>
  <string>links.yourapp.com</string>
</array>
```

```xml
<!-- Android: android/app/src/main/AndroidManifest.xml, inside <application> -->
<meta-data
    android:name="app.warplink.DOMAINS"
    android:value="yourapp.aplnk.to,links.yourapp.com" />
```

The native declarations suit an app whose links can arrive before the
JavaScript bundle has run. Entries are trimmed, lowercased, and reduced to their
host, so `https://Links.YourApp.com/` and `links.yourapp.com` mean the same
thing. `www.` is a different host and is never stripped.

Declaring a domain does not by itself make the operating system open your app
for it. List each host in your iOS Associated Domains entitlement
(`applinks:yourapp.aplnk.to`) and in your Android intent filter. A custom
domain also has to be verified and live in the dashboard.

---

### `WarpLinkDeepLink`

Resolved deep link data returned by SDK methods.

```typescript
interface WarpLinkDeepLink {
  linkId: string;
  destination: string;
  deepLinkUrl: string | null;
  customParams: Record<string, unknown>;
  isDeferred: boolean;
  matchType: 'deterministic' | 'probabilistic' | null;
  matchConfidence: number | null;
  matchGuaranteed: boolean;
  attributionId: string | null;
  matchMethod: MatchMethod | null;
  evidenceClass: EvidenceClass | null;
  replayState: ReplayState | null;
  capturedParams: Record<string, unknown>;
  tappedAt: string | null;
}
```

| Property | Type | Description |
|----------|------|-------------|
| `linkId` | `string` | The unique identifier of the link. |
| `destination` | `string` | The resolved destination URL. |
| `deepLinkUrl` | `string \| null` | The platform-specific deep link URL (e.g., `myapp://product/123`), if configured on the link. |
| `customParams` | `Record<string, unknown>` | On a direct tap, the query parameters of the link's destination URL, as strings. A first-launch match can carry none. |
| `isDeferred` | `boolean` | Whether this deep link was resolved via deferred attribution. |
| `matchType` | `'deterministic' \| 'probabilistic' \| null` | The type of attribution match. A tapped link reads `'deterministic'`. |
| `matchConfidence` | `number \| null` | The confidence score (0.0 to 1.0). A tapped link reads `1.0`. |
| `matchGuaranteed` | `boolean` | `true` only when the match was deterministic. Use it, like `matchConfidence`, to pick the destination to route to, not as a credential: a probabilistic match is an estimated match from device signals, so use it to route the user, not to identify them. Authenticate the user and check authorization separately before anything sensitive. |
| `attributionId` | `string \| null` | The id of the attribution record behind this match, when there is one. |
| `matchMethod` | [`MatchMethod`](#matchmethod-evidenceclass-and-replaystate) `\| null` | How the match was made. |
| `evidenceClass` | [`EvidenceClass`](#matchmethod-evidenceclass-and-replaystate) `\| null` | How strong the evidence is. |
| `replayState` | [`ReplayState`](#matchmethod-evidenceclass-and-replaystate) `\| null` | Whether this is the first answer for the match or a repeat of it. |
| `capturedParams` | `Record<string, unknown>` | The parameters captured at the tap. Empty when there are none. |
| `tappedAt` | `string \| null` | When the link was tapped, as an ISO 8601 string. |

**Working with `customParams`:**

```tsx
const link = await WarpLink.handleDeepLink(url);
if (link) {
  const productId = link.customParams['product_id'] as string | undefined;
  const discount = Number(link.customParams['discount'] ?? 0);
  if (productId) {
    navigateToProduct(productId, discount);
  }
}
```

---

### `AttributionResult`

Install attribution data returned by `getAttributionResult()`.

```typescript
interface AttributionResult {
  linkId: string;
  matchType: 'deterministic' | 'probabilistic';
  matchConfidence: number;
  matchGuaranteed: boolean;
  isDeferred: boolean;
  attributionId: string | null;
  matchMethod: MatchMethod | null;
  evidenceClass: EvidenceClass | null;
  replayState: ReplayState | null;
  capturedParams: Record<string, unknown>;
  tappedAt: string | null;
}
```

| Property | Type | Description |
|----------|------|-------------|
| `linkId` | `string` | The ID of the link that drove the install. |
| `matchType` | `'deterministic' \| 'probabilistic'` | The type of attribution match. Always present (unlike `WarpLinkDeepLink` where it's nullable). |
| `matchConfidence` | `number` | Confidence score (0.0 to 1.0). Always present. |
| `matchGuaranteed` | `boolean` | `true` only when the match was deterministic. Use it, like `matchConfidence`, to pick the destination to route to, not as a credential: a probabilistic match is an estimated match from device signals, so use it to route the user, not to identify them. Authenticate the user and check authorization separately before anything sensitive. |
| `isDeferred` | `boolean` | Whether this attribution was from a deferred deep link. |

It also has `attributionId`, `matchMethod`, `evidenceClass`, `replayState`, `capturedParams` and `tappedAt`, as described for [`WarpLinkDeepLink`](#warplinkdeeplink).

> **Removed in 1.1.0:** the `installId` field. The native serializers never
> emitted it, so it was always `null`.

---

### `MatchMethod`, `EvidenceClass` and `ReplayState`

```typescript
type MatchMethod =
  | 'install_token'     // an invitation or a Tether code
  | 'android_referrer'  // a tap token from the Play Install Referrer
  | 'referrer'          // a plain link ID from the Play Install Referrer
  | 'device_id'         // the same install asking again
  | 'link_open'         // a tapped link
  | 'probabilistic';    // an estimate from device signals
type EvidenceClass = 'exact' | 'estimated' | 'legacy_link';
type ReplayState = 'original' | 'replayed';
```

A value that this SDK version does not know reads as `null`. Never read `null` as exact.

`AttributionEvidence` is the exported type for the six evidence fields above.

---

### `ReferralClaimResult`

The answer to `claimReferral` and `signedUp`.

| Property | Type | Description |
|----------|------|-------------|
| `status` | `ReferralClaimStatus` | `'claimed'`, `'flagged'`, `'ignored'` or `'none'`. |
| `referralId` | `string \| null` | The referral's id. `null` for `'none'`. |
| `linkId`, `linkUrl` | `string \| null` | The link the referral came from. |
| `matchMethod` | `MatchMethod \| null` | How the referral was matched. |
| `isExact` | `boolean` | `true` when the match rests on exact evidence. |
| `matchConfidence` | `number \| null` | The confidence of an estimated match. |
| `flags` | `string[]` | Reasons for review, for example `outside_window`. |
| `duplicateOf` | `string \| null` | For `'ignored'`, the referral that holds the credit. |
| `updated` | `boolean` | `true` when this call replaced an estimate with an exact match. |
| `replayState` | `ReplayState \| null` | `'original'` or `'replayed'`. |

---

### `DeferredCheckStatus`

```typescript
type DeferredCheckState =
  | 'notChecked' | 'checking' | 'matched' | 'noMatch'
  | 'waiting' | 'skippedOldInstall' | 'stopped';

interface DeferredCheckStatus {
  state: DeferredCheckState;
  retryAt?: number; // epoch milliseconds, only when state is 'waiting'
}
```

---

### `DeepLinkEvent`

Discriminated union delivered to `onDeepLink` listeners. Exactly one of `deepLink` or `error` is present.

```typescript
type DeepLinkEvent =
  | { deepLink: WarpLinkDeepLink; error?: undefined }
  | { deepLink?: undefined; error: WarpLinkError };
```

| Property | Type | Description |
|----------|------|-------------|
| `deepLink` | `WarpLinkDeepLink \| undefined` | The resolved deep link, if successful. |
| `error` | `WarpLinkError \| undefined` | The error, if resolution failed. |

**Example:**

```tsx
WarpLink.onDeepLink((event) => {
  if (event.deepLink) {
    // Success
    navigateTo(event.deepLink.destination);
  } else if (event.error) {
    // Error
    console.error(event.error.code, event.error.message);
  }
});
```

---

### `DeepLinkListener`

Type alias for the callback function passed to `onDeepLink()`.

```typescript
type DeepLinkListener = (event: DeepLinkEvent) => void;
```

---

## Error Types

### `WarpLinkError`

Custom error class for all SDK errors. Extends `Error`.

```typescript
class WarpLinkError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string);
}
```

| Property | Type | Description |
|----------|------|-------------|
| `name` | `string` | Always `'WarpLinkError'`. |
| `code` | `ErrorCode` | One of the `ErrorCodes` values. |
| `message` | `string` | Human-readable error message. |

**Example:**

```tsx
import { WarpLinkError, ErrorCodes } from '@warplink/react-native';

try {
  const link = await WarpLink.handleDeepLink(url);
} catch (error) {
  if (error instanceof WarpLinkError) {
    switch (error.code) {
      case ErrorCodes.E_NOT_CONFIGURED:
        console.error('SDK not configured');
        break;
      case ErrorCodes.E_NETWORK_ERROR:
        console.error('Network error: retry later');
        break;
      default:
        console.error(`[${error.code}] ${error.message}`);
    }
  }
}
```

---

### `ErrorCodes`

Constant object containing all error code values.

```typescript
const ErrorCodes = {
  E_NOT_CONFIGURED: 'E_NOT_CONFIGURED',
  E_INVALID_API_KEY_FORMAT: 'E_INVALID_API_KEY_FORMAT',
  E_INVALID_API_KEY: 'E_INVALID_API_KEY',
  E_KEY_APP_MISMATCH: 'E_KEY_APP_MISMATCH',
  E_NETWORK_ERROR: 'E_NETWORK_ERROR',
  E_SERVER_ERROR: 'E_SERVER_ERROR',
  E_INVALID_URL: 'E_INVALID_URL',
  E_LINK_NOT_FOUND: 'E_LINK_NOT_FOUND',
  E_PASSWORD_REQUIRED: 'E_PASSWORD_REQUIRED',
  E_DECODING_ERROR: 'E_DECODING_ERROR',
  E_STORAGE_ERROR: 'E_STORAGE_ERROR',
} as const;
```

| Code | Description |
|------|-------------|
| `E_NOT_CONFIGURED` | SDK not initialized: call `configure()` first. |
| `E_INVALID_API_KEY_FORMAT` | Key doesn't match `wl_(live\|test)_[a-zA-Z0-9]{32}`. |
| `E_INVALID_API_KEY` | Key rejected by server (revoked, incorrect, or an API key instead of an SDK key). |
| `E_KEY_APP_MISMATCH` | The SDK key is valid but tied to a different app. Use the SDK key created for this app. |
| `E_NETWORK_ERROR` | Network unreachable or request timed out. |
| `E_SERVER_ERROR` | The server refused or failed the request: a 5xx, an expired link (410), a rate limit (429) or a refused invitation. |
| `E_INVALID_URL` | URL is not a recognized WarpLink domain. |
| `E_LINK_NOT_FOUND` | Link slug doesn't exist or is turned off (404). |
| `E_PASSWORD_REQUIRED` | Link is password protected (403), so it resolves to no destination and no platform URLs. |
| `E_DECODING_ERROR` | Malformed or unexpected server response. |
| `E_STORAGE_ERROR` | `clearAttribution()` could not delete a stored item. Call it again. |

See [Error Handling](error-handling.md) for recommended recovery actions for each code.

---

### `ErrorCode`

Union type of all error code string values.

```typescript
type ErrorCode = (typeof ErrorCodes)[keyof typeof ErrorCodes];
// 'E_NOT_CONFIGURED' | 'E_INVALID_API_KEY_FORMAT' | ... | 'E_STORAGE_ERROR'
```

## Related Guides

- [Error Handling](error-handling.md): recovery actions for each error code
- [Deferred Deep Links](deferred-deep-links.md): `checkDeferredDeepLink()` in depth
- [Attribution](attribution.md): match types and confidence scores
