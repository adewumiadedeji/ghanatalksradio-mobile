import { create } from 'zustand';
import { fetchVideoLiveStatus } from '../services/vodApi';

// Matches useLiveVideo.ts's own STATUS_POLL_MS - same endpoint, same cadence,
// but polled independently here so LiveVideoBanner can show app-wide without
// LiveVideoScreen needing to be mounted. A second poll running in parallel
// while LiveVideoScreen also happens to be open is a negligible cost (one
// extra lightweight GET every 15s) - far lower risk than refactoring
// useLiveVideo's own proven-working polling to share state with this.
const STATUS_POLL_MS = 15000;
let pollHandle: ReturnType<typeof setInterval> | null = null;
let started = false;

interface VideoLiveState {
  /** True only once a live broadcast AND its HLS url are both confirmed - same definition as useLiveVideo's isLive. */
  isLive: boolean;
  /** Starts the app-wide poll once, regardless of which/how many screens are mounted - safe to call from multiple places (idempotent, same convention as radioStore's initXWatcher calls). */
  init: () => void;
}

export const useVideoLiveStore = create<VideoLiveState>((set) => ({
  isLive: false,

  init: () => {
    if (started) return;
    started = true;

    const poll = async () => {
      try {
        const status = await fetchVideoLiveStatus();
        set({ isLive: status.video_live && !!status.hls_url });
      } catch {
        // Keep showing whatever was last known rather than flashing "not live" on a transient network hiccup - same posture as useLiveVideo's own poll.
      }
    };

    poll();
    pollHandle = setInterval(poll, STATUS_POLL_MS);
  },
}));

// Exposed for a future screen-teardown scenario (none needed today - this
// store is meant to live for the app's whole lifetime, same as radioStore's
// watchers) - kept so a test or a future logout flow can stop the poll
// explicitly rather than leaking an interval.
export function stopVideoLivePoll() {
  if (pollHandle) {
    clearInterval(pollHandle);
    pollHandle = null;
  }
  started = false;
}
