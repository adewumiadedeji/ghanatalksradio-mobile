/**
 * Survey API - ghanatalksradio-portal's Modules/Engagement (see
 * PublicSurveyController). Unlike quizApi.ts/predictionApi.ts, there is
 * deliberately NO guest_token fallback on submit() - a survey reward is a
 * real, immediately-credited balance on a genuine user_id, which an
 * anonymous guest token can't hold (see PublicSurveyController's own
 * docblock). Browsing (fetchSurveyPlatforms/fetchSurveyPlatform/
 * fetchSurveyDetail) works without a token; submitting requires one.
 */
import { STREAMING_API_BASE_URL } from './streamingApi';

const API_BASE_URL = `${STREAMING_API_BASE_URL}/api`;

export class SurveyApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'SurveyApiError';
    this.status = status;
  }
}

export interface SurveyPlatformSummaryDto {
  code: string;
  label: string;
  is_live: boolean;
}

export interface AvailableSurveyDto {
  id: number;
  title: string;
  reward_amount_minor: number;
}

export interface YourSurveyResponseDto {
  survey_title: string | null;
  status: 'APPROVED' | 'REJECTED';
  reward_amount_minor: number | null;
}

export interface SurveyPlatformDetailDto {
  is_live: boolean;
  label: string;
  available: AvailableSurveyDto[];
  your_responses: YourSurveyResponseDto[];
}

export interface SurveyQuestionDto {
  id: string;
  type: 'TEXT' | 'SINGLE_CHOICE' | 'ATTENTION_CHECK';
  prompt: string;
  options?: string[];
  required: boolean;
}

export interface SurveyDetailDto {
  id: number;
  title: string;
  description: string | null;
  reward_amount_minor: number;
  questions: SurveyQuestionDto[];
}

export interface SurveySubmitResultDto {
  status: 'APPROVED' | 'REJECTED';
  reward_amount_minor: number | null;
}

async function apiGet<T>(path: string, token?: string | null): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, { headers });
  } catch (networkErr) {
    throw new SurveyApiError(`Network error reaching survey API: ${(networkErr as Error).message}`, 0);
  }
  const json = await response.json().catch(() => null);
  if (!json || json.status !== true) {
    throw new SurveyApiError(json?.message || `Survey API request failed (${response.status})`, response.status);
  }
  return json.data as T;
}

async function apiPost<T>(path: string, body: Record<string, unknown>, token: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
  } catch (networkErr) {
    throw new SurveyApiError(`Network error reaching survey API: ${(networkErr as Error).message}`, 0);
  }
  const json = await response.json().catch(() => null);
  if (!json || json.status !== true) {
    throw new SurveyApiError(json?.message || `Survey API request failed (${response.status})`, response.status);
  }
  return json.data as T;
}

export async function fetchSurveyPlatforms(): Promise<SurveyPlatformSummaryDto[]> {
  const data = await apiGet<{ platforms: SurveyPlatformSummaryDto[] }>('/survey-platforms');
  return data.platforms;
}

/** $token, if the caller is signed in, personalizes `available` (excludes already-responded surveys) and populates `your_responses` - omit it for an anonymous, unpersonalized view. */
export async function fetchSurveyPlatform(platformCode: string, token?: string | null): Promise<SurveyPlatformDetailDto> {
  return apiGet<SurveyPlatformDetailDto>(`/survey-platforms/${encodeURIComponent(platformCode)}`, token);
}

export async function fetchSurveyDetail(surveyId: number): Promise<SurveyDetailDto> {
  return apiGet<SurveyDetailDto>(`/survey-platforms/native/${surveyId}`);
}

/** `answers` maps question id -> the respondent's answer text. Requires a real bearer token - see this file's own docblock. */
export async function submitSurvey(surveyId: number, answers: Record<string, string>, token: string): Promise<SurveySubmitResultDto> {
  return apiPost<SurveySubmitResultDto>(`/survey-platforms/native/${surveyId}/submit`, { answers }, token);
}
