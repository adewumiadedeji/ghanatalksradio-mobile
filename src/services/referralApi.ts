/**
 * Refer & Earn - ghanatalksradio-portal's Modules/Engagement
 * (PublicReferralController). Requires a real bearer token - a referral
 * code and points balance only exist for an account.
 */
import { STREAMING_API_BASE_URL } from './streamingApi';

const API_BASE_URL = `${STREAMING_API_BASE_URL}/api`;

export class ReferralApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ReferralApiError';
    this.status = status;
  }
}

export interface ReferralFriendDto {
  /** First name only - the server never sends a friend's full name. */
  name: string;
  /** earned = you've been paid for this friend; pending = still inside the qualifying period; not_eligible = never will be (suspended, or joined before the program began). */
  status: 'earned' | 'pending' | 'not_eligible';
  joined_at: string;
  /** For a pending friend: the date they complete the qualifying period (YYYY-MM-DD). */
  qualifies_on: string | null;
  points: number | null;
}

export interface ReferralDto {
  referral_code: string;
  /** https://ghanatalksradio.com/join/{code} - opens the app if installed, otherwise the store. */
  share_url: string;
  referred_count: number;
  /** False until staff set up a Referral commission rule - sharing still works, but no earnings claims should be shown. */
  program_active: boolean;
  /** One-time points paid per friend who stays for the qualifying period. */
  bonus_points: number | null;
  window_months: number | null;
  points_per_usd: number | null;
  redeemable_points: number;
  redeemable_minor: number;
  friends: ReferralFriendDto[];
}

export interface RedeemResultDto {
  points: number;
  amount_minor: number;
}

async function request<T>(path: string, method: 'GET' | 'POST', token: string, body?: Record<string, unknown>): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json', Authorization: `Bearer ${token}` };
  if (body) headers['Content-Type'] = 'application/json';

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch (networkErr) {
    throw new ReferralApiError(`Network error: ${(networkErr as Error).message}`, 0);
  }

  const json = await response.json().catch(() => null);
  if (!json || json.status !== true) {
    // The message of a business-rule rejection IS the user-facing reason.
    throw new ReferralApiError(json?.message || `Request failed (${response.status})`, response.status);
  }
  return json.data as T;
}

export const fetchReferral = (token: string) => request<ReferralDto>('/referrals', 'GET', token);

export const redeemReferralPoints = (token: string, points: number) =>
  request<RedeemResultDto>('/referrals/redeem', 'POST', token, { points });

/** The text a member shares - the link does the real work, the code is the fallback if the link can't carry it. */
export function buildShareMessage(referral: ReferralDto, context?: string): string {
  const lead = context ? `${context} on GhanaTalksRadio!` : 'Join me on GhanaTalksRadio!';
  return `${lead} Sign up with my code ${referral.referral_code} or use this link: ${referral.share_url}`;
}
