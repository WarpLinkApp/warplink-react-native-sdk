import { afterCheckRequested } from '../automatic/check-handoff';
import NativeWarpLink from '../NativeWarpLink';
import { mapNativeError } from '../native-error';
import { ErrorCodes, WarpLinkError } from '../types';

/**
 * The answer to `WarpLink.trialStarted`. All three are ordinary answers, not
 * errors:
 *
 * - `counted`: the trial was counted for the link this install came from.
 * - `already_counted`: the trial of this user was counted before.
 * - `not_counted`: nothing was counted. Counting free trials is off for this
 *   app in the dashboard, or no WarpLink link led to this install. With debug
 *   logging on, the native SDK logs which.
 */
export type TrialStartedResult = 'counted' | 'already_counted' | 'not_counted';

/** A value this version cannot read is `not_counted`, never an error. */
function readTrialAnswer(raw: unknown): TrialStartedResult {
  return raw === 'counted' || raw === 'already_counted' ? raw : 'not_counted';
}

async function trialStarted(userId: string): Promise<TrialStartedResult> {
  if (typeof userId !== 'string') {
    throw new WarpLinkError(ErrorCodes.E_SERVER_ERROR, 'userId must be 1 to 128 characters');
  }
  await afterCheckRequested();
  try {
    return readTrialAnswer(await NativeWarpLink.trialStarted(userId));
  } catch (error) {
    throw mapNativeError(error);
  }
}

/** The trial call of `WarpLink`, spread into it like the referral ones. */
export const trialApi = {
  /**
   * Reports that a person started a free trial, so it counts for the link this
   * install came from. Call it when the trial starts, not at app launch.
   *
   * `userId` is your own stable id for that person, 1 to 128 characters, the
   * same one you give `claimReferral`: never an email or other personal data.
   * Calling again with the same id is safe.
   *
   * A call made while the first-launch check is still open waits for it, up to
   * 30 seconds, so do not block your next screen on the answer.
   *
   * @throws {WarpLinkError} `E_SERVER_ERROR` for an empty or too long id, or a
   *   server failure; `E_NETWORK_ERROR`, `E_INVALID_API_KEY`,
   *   `E_KEY_APP_MISMATCH` and `E_NOT_CONFIGURED` as for the other calls.
   */
  trialStarted,
};
