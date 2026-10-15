/**
 * CPX Research survey list - ghanatalksradio-portal's
 * Modules/Engagement (see PublicSurveyController::cpxSurveys()). Unlike
 * the native survey flow in surveyApi.ts, taking a CPX survey happens
 * inside a WebView (CpxWebViewScreen) opened from a tapped card here -
 * the backend only ever returns pre-filtered, already-validated links
 * (https, cpx-research.com or a subdomain), so this client never needs
 * to re-validate them. Always requires a real bearer token - there is no
 * anonymous/guest view of this list.
 */
import { STREAMING_API_BASE_URL } from './streamingApi';

const API_BASE_URL = `${STREAMING_API_BASE_URL}/api`;

export class CpxSurveyApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'CpxSurveyApiError';
    this.status = status;
  }
}

export interface CpxSurveyDto {
  id: number;
  loi_minutes: number;
  payout: number;
  you_earn: number;
  rating_avg: number | null;
  rating_count: number | null;
  needs_qualification: boolean;
  is_top: boolean;
  needs_webcam: boolean;
  link: string;
}

export interface CpxSurveyListDto {
  is_live: boolean;
  surveys: CpxSurveyDto[];
  message?: string;
}

async function request(path: string, method: 'GET' | 'POST', token: string): Promise<CpxSurveyListDto> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: { Accept: 'application/json', Authorization: `Bearer ${token}` },
    });
  } catch (networkErr) {
    throw new CpxSurveyApiError(`Network error reaching the survey API: ${(networkErr as Error).message}`, 0);
  }
  const json = await response.json().catch(() => null);
  if (!json || json.status !== true) {
    throw new CpxSurveyApiError(json?.message || `Couldn't load surveys (${response.status})`, response.status);
  }
  return json.data as CpxSurveyListDto;
}

export async function fetchCpxSurveys(token: string): Promise<CpxSurveyListDto> {
  return request('/survey-platforms/cpx-research/surveys', 'GET', token);
}

/** Rate-limited server-side (6/minute) - a 429-equivalent failure here shows as a normal CpxSurveyApiError with that message. */
export async function refreshCpxSurveys(token: string): Promise<CpxSurveyListDto> {
  return request('/survey-platforms/cpx-research/surveys/refresh', 'POST', token);
}
