import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchVideoLiveStatus, fetchScheduledCurrent, ScheduledCurrentVideo } from '../services/vodApi';

// Matches VodSection.tsx's own STATUS_POLL_MS (ghanatalksradio-laravel-web)
// - the reference implementation this hook is a mobile port of.
const STATUS_POLL_MS = 15000;

export interface LiveVideoState {
  loading: boolean;
  /** True only once a live broadcast AND its HLS URL are both confirmed - never true on a network hiccup that leaves hls_url stale/missing. */
  isLive: boolean;
  hlsUrl: string | null;
  /** Null whenever isLive is true - a live broadcast always outranks the scheduled playlist, same priority VodSection.tsx enforces. */
  scheduledCurrent: ScheduledCurrentVideo | null;
}

/**
 * Mobile port of VodSection.tsx's live-status + scheduled-playlist polling
 * (ghanatalksradio-laravel-web is the reference implementation - see that
 * file for the full reasoning). Two independent, self-rescheduling polls:
 * live status on a flat interval (an unpredictable, staff-triggered
 * event), scheduled-current on a variable interval that re-aligns itself
 * to the current item's own remaining runtime (a precisely-timed,
 * predictable event) rather than polling it needlessly often.
 */
export function useLiveVideo(): LiveVideoState {
  const [isLive, setIsLive] = useState(false);
  const [hlsUrl, setHlsUrl] = useState<string | null>(null);
  const [scheduledCurrent, setScheduledCurrent] = useState<ScheduledCurrentVideo | null>(null);
  const [loading, setLoading] = useState(true);

  const statusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scheduledTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  const pollStatus = useCallback(async () => {
    try {
      const status = await fetchVideoLiveStatus();
      if (mountedRef.current) {
        setIsLive(status.video_live && !!status.hls_url);
        setHlsUrl(status.hls_url);
      }
    } catch {
      // A failed poll keeps showing whatever was last known rather than
      // flashing "not live" on every transient network hiccup.
    } finally {
      if (mountedRef.current) {
        setLoading(false);
        statusTimer.current = setTimeout(pollStatus, STATUS_POLL_MS);
      }
    }
  }, []);

  const pollScheduled = useCallback(async () => {
    let current: ScheduledCurrentVideo | null = null;
    try {
      current = await fetchScheduledCurrent();
      if (mountedRef.current) setScheduledCurrent(current);
    } catch {
      // Keep whatever was last known; just retry on the default cadence below.
    }

    if (!mountedRef.current) return;

    // Re-poll right as the current item is due to end (clamped so a
    // buggy/zero remaining-seconds value can't busy-loop, and so a very
    // long item doesn't go a full minute without re-checking for a
    // schedule change) - same reasoning as VodSection.tsx's own
    // self-rescheduling poll.
    const nextDelayMs = current
      ? Math.min(60000, Math.max(2000, (current.seconds_remaining_in_item + 1) * 1000))
      : STATUS_POLL_MS;
    scheduledTimer.current = setTimeout(pollScheduled, nextDelayMs);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    pollStatus();
    pollScheduled();

    return () => {
      mountedRef.current = false;
      if (statusTimer.current) clearTimeout(statusTimer.current);
      if (scheduledTimer.current) clearTimeout(scheduledTimer.current);
    };
  }, [pollStatus, pollScheduled]);

  return { loading, isLive, hlsUrl, scheduledCurrent: isLive ? null : scheduledCurrent };
}
