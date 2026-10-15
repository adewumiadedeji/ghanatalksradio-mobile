import { STREAMING_API_BASE_URL } from './streamingApi';

/**
 * The studio's live video broadcast + scheduled video-playlist system
 * (ghanatalksradio-portal's Modules/VideoOnDemand and
 * Modules/StreamingIntegration) - the video analog of the radio live
 * stream, ported from ghanatalksradio-laravel-web's VodSection.tsx (the
 * reference implementation; see that file for the full priority/polling
 * logic this mirrors). Public, no auth required - same posture as every
 * other public read endpoint this app already calls.
 */
const REQUEST_TIMEOUT_MS = 4000;

export class VodApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'VodApiError';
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
    response = await fetch(`${STREAMING_API_BASE_URL}${path}`, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
  } catch (err) {
    const aborted = (err as Error).name === 'AbortError';
    throw new VodApiError(
      aborted ? 'Video API request timed out' : `Network error reaching video API: ${(err as Error).message}`,
      0
    );
  } finally {
    clearTimeout(timeout);
  }

  const json: ApiEnvelope<T> = await response.json();

  if (!response.ok || json.status === false) {
    throw new VodApiError(json.message || `Video API request failed (${response.status})`, response.status);
  }

  return json.data;
}

export interface VideoLiveStatus {
  video_live: boolean;
  hls_url: string | null;
}

/** Is the studio's live video feed on right now, and if so, its real HLS (.m3u8) manifest URL. */
export async function fetchVideoLiveStatus(): Promise<VideoLiveStatus> {
  const data = await callApi<{ video_live: boolean; hls_url?: string | null }>('/api/video/status');
  return { video_live: data.video_live, hls_url: data.hls_url ?? null };
}

export interface ScheduledCurrentVideo {
  playlist_id: number;
  playlist_name: string;
  video: {
    id: number;
    title: string;
    slug: string;
    video_url: string;
    thumbnail_url: string | null;
  };
  offset_seconds: number;
  seconds_remaining_in_item: number;
}

/**
 * What the scheduled video playlist feature says should be playing right
 * now, or null if nothing's scheduled (see VideoPlaylistScheduleService on
 * the backend - this is a pure, repeatable function of the current time,
 * never a stateful queue, so it's safe to poll from as many devices as
 * are watching).
 */
export async function fetchScheduledCurrent(): Promise<ScheduledCurrentVideo | null> {
  const data = await callApi<{ current: ScheduledCurrentVideo | null }>('/api/vod/playlists/current');
  return data.current;
}

/** A YouTube link staff pasted in as a playlist item's video_url, as opposed to a direct file - same distinction VodSection.tsx makes. */
export function isYoutubeUrl(url: string): boolean {
  return /(?:youtube\.com|youtu\.be)/i.test(url);
}

/** Extracts the video ID from either a youtu.be short link or a youtube.com/watch?v= link - the two forms staff might realistically paste. */
export function extractYoutubeVideoId(url: string): string | null {
  const watchMatch = url.match(/[?&]v=([^&]+)/);
  if (watchMatch) return watchMatch[1];

  const shortMatch = url.match(/youtu\.be\/([^?&]+)/);
  if (shortMatch) return shortMatch[1];

  return null;
}
