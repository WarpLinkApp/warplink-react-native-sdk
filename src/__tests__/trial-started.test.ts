const mockTrialStarted = jest.fn();

jest.mock('react-native', () => ({
  NativeModules: { WarpLinkModule: { trialStarted: mockTrialStarted } },
  Platform: { select: jest.fn(() => '') },
  NativeEventEmitter: jest.fn(),
}));

import { WarpLink } from '../WarpLink';
import { ErrorCodes } from '../types';
import { nativeError } from '../../test-utils/referral-native';

describe('trialStarted', () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('WL-S78 sends the user id to the native SDK as written', async () => {
    mockTrialStarted.mockResolvedValue('counted');

    await WarpLink.trialStarted(' user-42 ');

    expect(mockTrialStarted).toHaveBeenCalledWith(' user-42 ');
  });

  it.each(['counted', 'already_counted', 'not_counted'])('WL-S78 answers %s', async (answer) => {
    mockTrialStarted.mockResolvedValue(answer);

    await expect(WarpLink.trialStarted('user-42')).resolves.toBe(answer);
  });

  it.each([
    ['null', null],
    ['an unknown status', 'queued'],
    ['an object', { status: 'counted' }],
  ])('WL-S78 an unreadable answer (%s) is not counted', async (_name, raw) => {
    mockTrialStarted.mockResolvedValue(raw);

    await expect(WarpLink.trialStarted('user-42')).resolves.toBe('not_counted');
  });

  it.each([
    [ErrorCodes.E_NOT_CONFIGURED],
    [ErrorCodes.E_NETWORK_ERROR],
    [ErrorCodes.E_INVALID_API_KEY],
    [ErrorCodes.E_SERVER_ERROR],
  ])('WL-S78 a %s failure is an error', async (code) => {
    mockTrialStarted.mockRejectedValue(nativeError(code, 'failed'));

    await expect(WarpLink.trialStarted('user-42')).rejects.toMatchObject({
      name: 'WarpLinkError',
      code,
    });
  });

  it('WL-S78 a user id that is not text fails without a request', async () => {
    const id = 42 as unknown as string;

    await expect(WarpLink.trialStarted(id)).rejects.toMatchObject({
      code: ErrorCodes.E_SERVER_ERROR,
      message: 'userId must be 1 to 128 characters',
    });
    expect(mockTrialStarted).not.toHaveBeenCalled();
  });
});
