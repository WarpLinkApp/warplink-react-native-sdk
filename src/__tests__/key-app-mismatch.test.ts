const mockClaimReferral = jest.fn();

jest.mock('react-native', () => ({
  NativeModules: { WarpLinkModule: { claimReferral: mockClaimReferral } },
  Platform: { select: jest.fn(() => '') },
  NativeEventEmitter: jest.fn(),
}));

import { readFileSync } from 'fs';
import { join } from 'path';
import { WarpLink } from '../WarpLink';
import { ErrorCodes } from '../types';
import { nativeError } from '../../test-utils/referral-native';

const ROOT = join(__dirname, '..', '..');

function read(relative: string): string {
  return readFileSync(join(ROOT, relative), 'utf8');
}

describe('a key tied to another app', () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('WL-S76 survives the bridge as E_KEY_APP_MISMATCH, not as an invalid key', async () => {
    mockClaimReferral.mockRejectedValue(
      nativeError('E_KEY_APP_MISMATCH', 'This SDK key belongs to a different app.')
    );

    const failure = await WarpLink.claimReferral('inst-1').catch((e: unknown) => e);

    expect(failure).toMatchObject({ name: 'WarpLinkError', code: ErrorCodes.E_KEY_APP_MISMATCH });
    expect(ErrorCodes.E_KEY_APP_MISMATCH).toBe('E_KEY_APP_MISMATCH');
  });

  it('WL-S76 the iOS bridge maps keyAppMismatch to E_KEY_APP_MISMATCH', () => {
    const errors = read('ios/WarpLinkModule+Errors.swift');

    expect(errors).toContain('case .keyAppMismatch: return "E_KEY_APP_MISMATCH"');
  });

  it('WL-S76 the Android bridge maps KeyAppMismatch to E_KEY_APP_MISMATCH', () => {
    const errors = read('android/src/main/kotlin/app/warplink/reactnative/BridgeErrors.kt');

    expect(errors).toContain('is WarpLinkError.KeyAppMismatch -> "E_KEY_APP_MISMATCH"');
  });
});

describe('the SDK platform the Android bridge reports', () => {
  it('WL-S77 declares react-native before it configures the native SDK', () => {
    const module = read('android/src/main/kotlin/app/warplink/reactnative/WarpLinkModule.kt');

    expect(module).toContain('WarpLink.declareHostWrapper("react-native")');
    expect(module.indexOf('declareHostWrapper')).toBeLessThan(
      module.indexOf('WarpLink.configure(')
    );
  });

  it('WL-S77 the iOS bridge declares react-native before it configures the native SDK', () => {
    const configure = read('ios/WarpLinkModule+Configure.swift');

    expect(configure.indexOf('WarpLink.declareHostWrapper("react-native")')).toBeGreaterThan(-1);
    expect(configure.indexOf('declareHostWrapper')).toBeLessThan(
      configure.indexOf('WarpLink.configure(')
    );
  });
});
