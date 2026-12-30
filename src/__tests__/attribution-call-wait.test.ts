const mockConfigure = jest.fn();
const mockCheckDeferredDeepLink = jest.fn();
const mockIsAttributionComplete = jest.fn();
const mockGetInitialURL = jest.fn();
const mockClaimReferral = jest.fn();
const mockTrialStarted = jest.fn();
const mockResolveAfter = jest.fn();
/** False for a native build older than this JavaScript. */
let mockHasNativeTimer = true;

jest.mock('react-native', () => ({
  NativeModules: {
    WarpLinkModule: {
      configure: mockConfigure,
      checkDeferredDeepLink: mockCheckDeferredDeepLink,
      isAttributionComplete: mockIsAttributionComplete,
      getInitialURL: mockGetInitialURL,
      claimReferral: mockClaimReferral,
      trialStarted: mockTrialStarted,
      get resolveAfter() {
        return mockHasNativeTimer ? mockResolveAfter : undefined;
      },
    },
  },
  Platform: { select: jest.fn((obj: Record<string, string>) => obj['default'] ?? '') },
  NativeEventEmitter: jest.fn().mockImplementation(() => ({
    addListener: jest.fn(() => ({ remove: jest.fn() })),
    removeAllListeners: jest.fn(),
  })),
}));

import type { WarpLinkConfig } from '../types';
import { held } from '../../test-utils/held';
import { FAKE_CLOCK_ONLY, settleEventLoop, waitFor } from '../../test-utils/wait-for';

/**
 * The wrapper runs the automatic deferred check itself, after the launch link.
 * A claim or a trial made before it asked native for that check would reach
 * native with no check in flight, and be sent without the install it matches.
 * So both wait until the check was asked for. Native then waits for its answer.
 * An install whose first check is done holds nothing, and no hold outlives the
 * limit of the call.
 */
let WarpLink: typeof import('../WarpLink').WarpLink;

const KEY = 'wl_live_a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6';

function configure(options: Partial<WarpLinkConfig> = {}): Promise<void> {
  return WarpLink.configure({ apiKey: KEY, ...options });
}

function claimAndStartTrial(): Promise<unknown> {
  return Promise.all([WarpLink.claimReferral('user-42'), WarpLink.trialStarted('user-42')]);
}

/** Where the first call to `mock` falls among all native calls. */
function calledAt(mock: jest.Mock): number {
  return mock.mock.invocationCallOrder[0] ?? Number.NaN;
}

async function expectBothSent(): Promise<void> {
  await waitFor(() => {
    expect(mockClaimReferral).toHaveBeenCalledTimes(1);
    expect(mockTrialStarted).toHaveBeenCalledTimes(1);
  });
}

describe('claim and trial while the automatic check is being started', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockHasNativeTimer = true;
    jest.isolateModules(() => {
      WarpLink = (require('../WarpLink') as typeof import('../WarpLink')).WarpLink;
    });
    mockConfigure.mockResolvedValue(undefined);
    mockIsAttributionComplete.mockResolvedValue(false);
    mockCheckDeferredDeepLink.mockResolvedValue(null);
    mockGetInitialURL.mockResolvedValue(null);
    mockClaimReferral.mockResolvedValue({ status: 'none' });
    mockTrialStarted.mockResolvedValue('counted');
    // No limit passes unless a test says so.
    mockResolveAfter.mockReturnValue(held<void>().promise);
  });

  it('WL-S79 both are sent after native was asked for the check, not after its answer', async () => {
    const complete = held<boolean>();
    const answer = held<null>();
    mockIsAttributionComplete.mockReturnValue(complete.promise);
    mockCheckDeferredDeepLink.mockReturnValue(answer.promise);
    void configure();

    const calls = claimAndStartTrial();
    // Absence check: nothing announces that a call is being held back.
    await settleEventLoop();
    expect(mockClaimReferral).not.toHaveBeenCalled();
    expect(mockTrialStarted).not.toHaveBeenCalled();
    complete.resolve(false);
    await calls;

    expect(calledAt(mockClaimReferral)).toBeGreaterThan(calledAt(mockCheckDeferredDeepLink));
    expect(calledAt(mockTrialStarted)).toBeGreaterThan(calledAt(mockCheckDeferredDeepLink));
    answer.resolve(null);
  });

  it('WL-S79 both wait for the launch link that comes before the check', async () => {
    const url = held<string | null>();
    mockGetInitialURL.mockReturnValue(url.promise);
    const configured = configure({ onLink: jest.fn() });

    const calls = claimAndStartTrial();
    // Absence check: nothing announces that a call is being held back.
    await settleEventLoop();
    expect(mockClaimReferral).not.toHaveBeenCalled();
    url.resolve(null);
    await Promise.all([configured, calls]);

    expect(calledAt(mockClaimReferral)).toBeGreaterThan(calledAt(mockCheckDeferredDeepLink));
  });

  it('WL-S79 both are sent when the check turns out not to be needed', async () => {
    mockIsAttributionComplete.mockResolvedValue(true);
    void configure();

    await claimAndStartTrial();

    expect(mockCheckDeferredDeepLink).not.toHaveBeenCalled();
    await expectBothSent();
  });

  it('WL-S79 both are sent when native refuses the configuration', async () => {
    const refused = held<void>();
    mockConfigure.mockReturnValue(refused.promise);
    const configured = configure();

    const calls = claimAndStartTrial();
    refused.reject(new Error('refused'));

    await expect(configured).rejects.toThrow('refused');
    await calls;
    await expectBothSent();
  });

  it('WL-S79 with the automatic check off they are sent at once', async () => {
    const url = held<string | null>();
    mockGetInitialURL.mockReturnValue(url.promise);
    void configure({ onLink: jest.fn(), automaticDeferredDeepLinks: false });

    await claimAndStartTrial();

    await expectBothSent();
    url.resolve(null);
  });

  it('WL-S79 before configure they go to native at once', async () => {
    await claimAndStartTrial();

    await expectBothSent();
    expect(mockResolveAfter).not.toHaveBeenCalled();
  });

  it('WL-S79 both wait through a second configure with another key', async () => {
    const first = held<boolean>();
    const second = held<boolean>();
    mockIsAttributionComplete.mockReturnValue(first.promise);
    void configure();
    await waitFor(() => expect(mockIsAttributionComplete).toHaveBeenCalled());
    const calls = claimAndStartTrial();

    mockIsAttributionComplete.mockReturnValue(second.promise);
    void configure({ apiKey: 'wl_live_b1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6' });
    first.resolve(false);
    // Absence check: the second check has not been asked for yet.
    await settleEventLoop();
    expect(mockClaimReferral).not.toHaveBeenCalled();
    second.resolve(false);
    await calls;

    await expectBothSent();
  });

  it.each([
    ['the first check is done', () => mockIsAttributionComplete.mockResolvedValue(true)],
    ['native cannot say', () => mockIsAttributionComplete.mockRejectedValue(new Error('no answer'))],
  ])('WL-S79 both are sent before an unanswered launch link when %s', async (_name, answer) => {
    answer();
    mockGetInitialURL.mockReturnValue(held<string | null>().promise);
    void configure({ onLink: jest.fn() });

    await claimAndStartTrial();

    await expectBothSent();
    expect(mockCheckDeferredDeepLink).not.toHaveBeenCalled();
  });

  // A push-started Android app has no screen, so its JavaScript timers never fire.
  it('WL-S79 native times the limit, not a JavaScript timer', async () => {
    const limit = held<void>();
    mockResolveAfter.mockReturnValue(limit.promise);
    mockGetInitialURL.mockReturnValue(held<string | null>().promise);
    void configure({ onLink: jest.fn() });

    const calls = claimAndStartTrial();
    // Absence check: nothing announces that a call is being held back.
    await settleEventLoop();
    expect(mockClaimReferral).not.toHaveBeenCalled();
    expect(mockResolveAfter).toHaveBeenCalledWith(15_000);
    limit.resolve();
    await calls;

    await expectBothSent();
  });

  describe('the limit', () => {
    beforeEach(() => {
      jest.useFakeTimers({ doNotFake: FAKE_CLOCK_ONLY });
      mockResolveAfter.mockImplementation(
        (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds))
      );
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('WL-S79 a check never asked for holds each call 15 seconds, then it is sent once', async () => {
      const url = held<string | null>();
      mockGetInitialURL.mockReturnValue(url.promise);
      const configured = configure({ onLink: jest.fn() });

      const calls = claimAndStartTrial();
      await jest.advanceTimersByTimeAsync(14_999);
      expect(mockClaimReferral).not.toHaveBeenCalled();
      expect(mockTrialStarted).not.toHaveBeenCalled();
      await jest.advanceTimersByTimeAsync(1);
      await calls;
      await expectBothSent();

      url.resolve(null);
      await configured;
      expect(mockCheckDeferredDeepLink).toHaveBeenCalledTimes(1);
      await expectBothSent();
    });

    it('WL-S79 the 15 seconds count from the call, not from configure', async () => {
      mockGetInitialURL.mockReturnValue(held<string | null>().promise);
      void configure({ onLink: jest.fn() });
      await jest.advanceTimersByTimeAsync(10_000);

      const claim = WarpLink.claimReferral('user-42');
      await jest.advanceTimersByTimeAsync(14_999);
      expect(mockClaimReferral).not.toHaveBeenCalled();
      await jest.advanceTimersByTimeAsync(1);
      await claim;

      expect(mockClaimReferral).toHaveBeenCalledTimes(1);
    });

    it('WL-S79 a native build without the native timer, as after a JavaScript-only update, still sends each call', async () => {
      mockHasNativeTimer = false;
      mockGetInitialURL.mockReturnValue(held<string | null>().promise);
      void configure({ onLink: jest.fn() });

      const calls = claimAndStartTrial();
      await jest.advanceTimersByTimeAsync(14_999);
      expect(mockClaimReferral).not.toHaveBeenCalled();
      await jest.advanceTimersByTimeAsync(1);
      await calls;

      await expectBothSent();
    });

    it('WL-S79 a native timer that fails does not fail the call', async () => {
      mockResolveAfter.mockRejectedValue(new Error('no timer'));
      mockGetInitialURL.mockReturnValue(held<string | null>().promise);
      void configure({ onLink: jest.fn() });

      const calls = claimAndStartTrial();
      await jest.advanceTimersByTimeAsync(15_000);
      await calls;

      await expectBothSent();
    });
  });
});
