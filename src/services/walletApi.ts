/**
 * Wallet / cash-out API - ghanatalksradio-portal's Modules/Engagement
 * (see PublicPayoutController). Backs the mobile Wallet screen: survey
 * commissions land in the ledger server-side (via CPX's postback, never
 * this client), this is purely read-balance + request-a-payout. Every
 * route requires a real bearer token - there is no guest wallet.
 */
import { STREAMING_API_BASE_URL } from './streamingApi';

const API_BASE_URL = `${STREAMING_API_BASE_URL}/api`;

export class WalletApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'WalletApiError';
    this.status = status;
  }
}

interface Envelope<T> {
  status: boolean;
  message: string;
  data: T;
}

async function request<T>(
  path: string,
  method: 'GET' | 'POST',
  token: string,
  body?: Record<string, unknown>
): Promise<Envelope<T>> {
  const headers: Record<string, string> = { Accept: 'application/json', Authorization: `Bearer ${token}` };
  if (body) headers['Content-Type'] = 'application/json';

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (networkErr) {
    throw new WalletApiError(`Network error reaching the wallet API: ${(networkErr as Error).message}`, 0);
  }

  const json = await response.json().catch(() => null);
  if (!json) {
    throw new WalletApiError(`Wallet API request failed (${response.status})`, response.status);
  }
  if (json.status !== true) {
    // A business-rule rejection (insufficient balance, below minimum,
    // fraud hold, wrong code, ...) - the message IS the user-facing
    // reason, same convention as every other ApiResponse::fail() caller.
    throw new WalletApiError(json.message || `Wallet API request failed (${response.status})`, response.status);
  }
  return json as Envelope<T>;
}

export interface WalletCountryDto {
  code: string;
  name: string;
  /** What the member is paid in: their local currency, or USD for "Other countries". */
  currency: string;
  /** 'auto' = sent automatically through Flutterwave in local currency; 'manual' = "Other countries": paid in USD by our team after review. Optional so an older server still works (treated as auto). */
  mode?: 'auto' | 'manual';
  /** True where we can't look the account holder's name up ourselves - the member types it, and the request is reviewed before it's paid. */
  needs_account_name?: boolean;
  dial_code?: string | null;
}

export interface WalletDestinationDto {
  code: string;
  name: string;
  type: 'bank' | 'mobile-money';
  /** A quick-pick badge: the most-used options, flagged by the server. Absent on an older server. */
  featured?: boolean;
}

/** Referral points, shown in the wallet so it's the one place a member manages what they've earned. Points only become withdrawable cash once moved into Available (redeemReferralPoints). */
export interface WalletReferralDto {
  /** False until staff set up a Referral commission rule. */
  program_active: boolean;
  /** One-time points paid per friend who stays for the qualifying period. */
  bonus_points: number | null;
  window_months: number | null;
  points_per_usd: number | null;
  /** Earned and ready to move into the wallet. */
  redeemable_points: number;
  redeemable_minor: number;
  /** Still on their way: the bonus for each friend who hasn't finished the qualifying period yet. */
  pending_points: number;
  /** Every point earned (welcome bonus, quizzes, predictions...) - leaderboard points. Informational: only referral points can be cashed. */
  total_points?: number;
}

export interface WalletDto {
  pending_minor: number;
  available_minor: number;
  paid_minor: number;
  /** Admin-set minimum AVAILABLE balance needed before a cash-out can be requested; 0 = none. Optional so an older server that doesn't send it still works. */
  minimum_withdrawal_minor?: number;
  /** Optional so an older server that doesn't send it still works. */
  referral?: WalletReferralDto;
  countries: WalletCountryDto[];
}

export interface PayoutDestinationsDto {
  country: string;
  currency: string;
  destinations: WalletDestinationDto[];
}

export interface PayoutHistoryItemDto {
  id: number;
  gross_amount_minor: number;
  net_amount_minor: number;
  status: string;
  destination_name: string;
  destination_number_masked: string;
  /** What this payout is paid in (local currency, or USD for "Other countries"). Optional so an older server still works. */
  payout_currency?: string;
  payout_mode?: 'auto' | 'manual';
  created_at: string;
}

export interface ConfirmedPayoutDto {
  id: number;
  status: string;
  net_amount_minor: number;
}

export async function fetchWallet(token: string): Promise<WalletDto> {
  const res = await request<WalletDto>('/wallet', 'GET', token);
  return res.data;
}

/** The live bank/mobile-money list for one country (from Flutterwave, cached server-side) - call once the member picks a country from fetchWallet()'s countries list. */
export async function fetchPayoutDestinations(token: string, country: string): Promise<PayoutDestinationsDto> {
  const res = await request<PayoutDestinationsDto>(`/payouts/destinations?country=${encodeURIComponent(country)}`, 'GET', token);
  return res.data;
}

export async function fetchMyPayouts(token: string): Promise<PayoutHistoryItemDto[]> {
  const res = await request<{ payouts: PayoutHistoryItemDto[] }>('/payouts', 'GET', token);
  return res.data.payouts;
}

/** Validates + reserves `amount` server-side and emails a 6-digit
 * confirmation code to the member. Returns the server's own message
 * (e.g. "A confirmation code has been emailed to a***@example.com.") -
 * there is no separate "masked email" field, the message already has it. */
export async function initiateCashout(
  token: string,
  amount: string,
  country: string,
  destinationCode: string,
  destinationName: string,
  destinationNumber: string,
  accountName?: string
): Promise<string> {
  const res = await request<null>('/payouts/cashout', 'POST', token, {
    amount,
    country,
    destination_code: destinationCode,
    destination_name: destinationName,
    destination_number: destinationNumber,
    // Only sent where we can't look the name up ourselves.
    ...(accountName ? { account_name: accountName } : {}),
  });
  return res.message;
}

/** What "is this account yours?" found - see verifyPayoutAccount(). */
export interface AccountVerificationDto {
  /** False where we can't look the account holder's name up (every country except Ghana and Nigeria) - the member types it instead. */
  verifiable: boolean;
  /** The name the bank/mobile-money provider has on file for the account. The member confirms it's theirs; it is NOT compared with the name they signed up with (sign-up names are free text). */
  account_name: string | null;
}

/** Looks up whose account this is (Ghana/Nigeria) so the member can confirm it's theirs BEFORE asking for a code. The cash-out repeats the check server-side regardless. */
export async function verifyPayoutAccount(
  token: string,
  country: string,
  destinationCode: string,
  destinationNumber: string
): Promise<AccountVerificationDto> {
  const res = await request<AccountVerificationDto>('/payouts/verify-account', 'POST', token, {
    country,
    destination_code: destinationCode,
    destination_number: destinationNumber,
  });
  return res.data;
}

export async function resendCashoutCode(token: string): Promise<string> {
  const res = await request<null>('/payouts/cashout/resend', 'POST', token);
  return res.message;
}

export async function confirmCashout(token: string, code: string): Promise<ConfirmedPayoutDto> {
  const res = await request<ConfirmedPayoutDto>('/payouts/cashout/confirm', 'POST', token, { code });
  return res.data;
}

export async function cancelCashoutChallenge(token: string): Promise<void> {
  await request<null>('/payouts/cashout/cancel', 'POST', token);
}
