const mockClaimReferral = jest.fn();

jest.mock('react-native', () => ({
  NativeModules: { WarpLinkModule: { claimReferral: mockClaimReferral } },
  Platform: { select: jest.fn(() => '') },
  NativeEventEmitter: jest.fn(),
}));

import { WarpLink } from '../WarpLink';
import { ErrorCodes } from '../types';
import { nativeError } from '../../test-utils/referral-native';

describe('signedUp', () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('WL-S80 makes the native claim call with the user id as written', async () => {
    mockClaimReferral.mockResolvedValue({ status: 'none' });

    const signup = await WarpLink.signedUp(' user-42 ');

    expect(mockClaimReferral.mock.calls).toEqual([[' user-42 ']]);
    expect(signup).toEqual(await WarpLink.claimReferral(' user-42 '));
  });

  it.each([
    ['empty', ''],
    ['too long', 'x'.repeat(129)],
    ['too long in two-unit characters', '\u{1F600}'.repeat(65)],
    ['not text', 42 as unknown as string],
  ])('WL-S80 a user id that is %s fails without a request', async (_name, id) => {
    await expect(WarpLink.signedUp(id)).rejects.toMatchObject({
      name: 'WarpLinkError',
      code: ErrorCodes.E_SERVER_ERROR,
      message: 'userId must be 1 to 128 characters',
    });
    expect(mockClaimReferral).not.toHaveBeenCalled();
  });

  it('WL-S80 a native failure is an error', async () => {
    mockClaimReferral.mockRejectedValue(nativeError(ErrorCodes.E_NOT_CONFIGURED, 'failed'));

    await expect(WarpLink.signedUp('user-42')).rejects.toMatchObject({ code: ErrorCodes.E_NOT_CONFIGURED });
  });
});
