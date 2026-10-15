import { STREAMING_API_BASE_URL } from './streamingApi';

/**
 * GTR's own job aggregator (ghanatalksradio-portal's Modules\Careers) -
 * merges Jooble/Adzuna/BOQQS/Himalayas/Ardent into one deduplicated feed,
 * biased toward Ghana by default (see that module's own docs). This app
 * never talks to any of those providers directly, only this endpoint -
 * same "GTR-owned redirect, never a raw provider URL" posture the web
 * client already follows (`apply_url` below is already wrapped server-side
 * by CareersRedirectService).
 */
const JOBS_API_BASE_URL = `${STREAMING_API_BASE_URL}/api/careers`;
const REQUEST_TIMEOUT_MS = 8000;

export class JobsApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'JobsApiError';
    this.status = status;
  }
}

interface ApiEnvelope<T> {
  status: boolean;
  message: string;
  data: T;
}

async function callApi<T>(path: string): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(`${JOBS_API_BASE_URL}${path}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
  } catch (err) {
    const aborted = (err as Error).name === 'AbortError';
    throw new JobsApiError(
      aborted ? 'Jobs API request timed out' : `Network error reaching Jobs API: ${(err as Error).message}`,
      0
    );
  } finally {
    clearTimeout(timeout);
  }

  const json: ApiEnvelope<T> = await response.json();

  if (!response.ok || json.status === false) {
    throw new JobsApiError(json.message || `Jobs API request failed (${response.status})`, response.status);
  }

  return json.data;
}

export interface JobSalary {
  min?: number | null;
  max?: number | null;
  currency?: string | null;
}

export interface JobDto {
  title: string;
  company: string | null;
  location: string | null;
  country: string | null;
  description: string | null;
  employment_type: string | null;
  workplace_type: string | null;
  salary: JobSalary | null;
  posted_at: string | null;
  source: string;
  source_job_id: string | null;
  source_url: string | null;
  /** Already a GTR-owned redirect link (see CareersRedirectService on the backend) - never the raw provider/employer URL. */
  apply_url: string;
}

export interface JobSearchParams {
  q?: string;
  location?: string;
  country?: string;
  category?: string;
  employmentType?: string;
  workplaceType?: string;
  page?: number;
  sort?: 'relevance' | 'newest';
}

export interface JobSearchPage {
  jobs: JobDto[];
  total: number;
  page: number;
  limit: number;
}

export async function searchJobs(params: JobSearchParams = {}): Promise<JobSearchPage> {
  const query = new URLSearchParams();
  if (params.q) query.set('q', params.q);
  if (params.location) query.set('location', params.location);
  if (params.country) query.set('country', params.country);
  if (params.category) query.set('category', params.category);
  if (params.employmentType) query.set('employment_type', params.employmentType);
  if (params.workplaceType) query.set('workplace_type', params.workplaceType);
  if (params.page) query.set('page', String(params.page));
  if (params.sort) query.set('sort', params.sort);

  const qs = query.toString();
  return callApi<JobSearchPage>(`/jobs${qs ? `?${qs}` : ''}`);
}

export async function fetchJobDetail(provider: string, reference: string): Promise<JobDto> {
  const data = await callApi<{ job: JobDto }>(
    `/jobs/${encodeURIComponent(provider)}/${encodeURIComponent(reference)}`
  );
  return data.job;
}

export async function fetchJobOfTheDay(): Promise<JobDto | null> {
  const data = await callApi<{ job: JobDto | null }>('/job-of-the-day');
  return data.job;
}
