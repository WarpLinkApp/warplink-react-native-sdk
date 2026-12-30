import { ErrorCodes, WarpLinkError, type WarpLinkConfig } from '../types';
import { tetherReadModeWire } from '../tether/read-mode';

/** What configure() reads from its options before it touches native. */

const API_KEY_PATTERN = /^wl_(live|test)_[a-zA-Z0-9]{32}$/;

export function hasValidApiKey(options: WarpLinkConfig): boolean {
  return Boolean(options.apiKey) && API_KEY_PATTERN.test(options.apiKey);
}

export function buildNativeConfig(options: WarpLinkConfig): Record<string, unknown> {
  const config: Record<string, unknown> = {
    apiKey: options.apiKey,
  };
  if (options.apiEndpoint !== undefined) {
    config['apiEndpoint'] = options.apiEndpoint;
  }
  if (options.debugLogging !== undefined) {
    config['debugLogging'] = options.debugLogging;
  }
  // Forwarded verbatim, deliberately. Normalizing here would make a third
  // dialect that can drift from the two native ones, and the native SDKs have
  // to normalize anyway for the domains declared in Info.plist / the Android
  // manifest, which never pass through JavaScript.
  if (options.linkDomains !== undefined) {
    config['linkDomains'] = options.linkDomains;
  }
  // Sent only when the host chose a mode, like every other optional field. The
  // native default is the paste button, so omitting it changes nothing. A value
  // that is not a mode is sent as the paste button, never as a read.
  if (options.tetherReadMode !== undefined) {
    config['tetherReadMode'] = tetherReadModeWire(options.tetherReadMode);
  }
  // matchWindowHours is intentionally NOT forwarded: the match window is
  // server-side (per link in the dashboard) and the native SDKs no longer
  // accept the option. The deprecated config field is kept as a no-op so
  // existing integrations keep compiling.
  return config;
}

export function reportInvalidKey(options: WarpLinkConfig): void {
  const error = new WarpLinkError(
    ErrorCodes.E_INVALID_API_KEY_FORMAT,
    'Invalid API key format. Expected: wl_live_xxx or wl_test_xxx (32 alphanumeric characters after prefix)'
  );
  // Report and return, matching iOS and Android. A bad key is a setup mistake,
  // and crashing the host app over it is worse than leaving the SDK
  // unconfigured and saying so. Always logged, so a host with no onLink still
  // sees it.
  console.warn(`[WarpLink] ${error.message}`);
  options.onLink?.({ error });
}
