import { claimReferral } from '../referral/referral-calls';
import type { ReferralClaimResult } from '../referral/referral-types';
import { ErrorCodes, WarpLinkError } from '../types';

const MAX_USER_ID_LENGTH = 128;

async function signedUp(userId: string): Promise<ReferralClaimResult> {
  // Checked here, because the native claim call names the id `installerId`.
  if (typeof userId !== 'string' || userId.length < 1 || userId.length > MAX_USER_ID_LENGTH) {
    throw new WarpLinkError(ErrorCodes.E_SERVER_ERROR, 'userId must be 1 to 128 characters');
  }
  return claimReferral(userId);
}

/** The signup call of `WarpLink`, spread into it like the trial one. */
export const signupApi = {
  /**
   * Reports that a person created an account, so the signup counts for the link
   * this install came from. Call it when the account is created, not at app
   * launch or when an existing user signs in.
   *
   * `userId` is your own stable id for that person, 1 to 128 characters, the
   * same one you give `trialStarted`: never an email or other personal data.
   * Calling again with the same id is safe.
   *
   * It makes the same call as `claimReferral`, so use one of the two. When a
   * referral link led to the install, it also records the referral, and the
   * answer describes it. Status `none` means that there was no referral. It does
   * not say whether the signup was counted.
   *
   * A call made while the first-launch check is still open waits for it, up to
   * 30 seconds, so do not block your next screen on the answer.
   *
   * @throws {WarpLinkError} `E_SERVER_ERROR` for an empty or too long id, or a
   *   server failure; `E_NETWORK_ERROR`, `E_INVALID_API_KEY` and
   *   `E_NOT_CONFIGURED` as for the other calls.
   */
  signedUp,
};
