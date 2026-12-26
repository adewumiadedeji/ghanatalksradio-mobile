/**
 * Remembers which referral code a new install arrived with, until the
 * member actually signs up (authApi attaches it to register()/social
 * sign-in, then clears it).
 *
 * Two ways a code reaches the app, both landing on the same
 * `https://ghanatalksradio.com/join/{CODE}` link a member shared:
 *  1. The app is already installed - the OS (App Links / Universal Links)
 *     opens it straight from the link; RootNavigator hands that URL to
 *     captureReferralFromUrl().
 *  2. The app ISN'T installed - the website's /join page sends them to the
 *     store, and just before it does, copies `GTRREF:{CODE}` to the
 *     clipboard (it's a user tap, so browsers allow it). On first launch,
 *     captureReferralFromClipboardOnce() picks that up. A real install
 *     referrer would be cleaner on Android, but needs a native module and
 *     doesn't exist on iOS at all - this one mechanism covers both
 *     platforms with no new native dependency. iOS 14+/Android 12+ show a
 *     brief "pasted from..." notice when an app reads the clipboard.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import Clipboard from '@react-native-clipboard/clipboard';

const PENDING_KEY = 'gtr_pending_referral_v1';
const CLIPBOARD_CHECKED_KEY = 'gtr_referral_clipboard_checked_v1';

/** Must match the website's /join page (ghanatalksradio-laravel-web). */
export const CLIPBOARD_PREFIX = 'GTRREF:';

const CODE_PATTERN = /^[A-Za-z0-9]{4,12}$/;
const JOIN_URL_PATTERN = /^https?:\/\/(?:www\.)?ghanatalksradio\.com\/join\/([A-Za-z0-9]{4,12})(?:[/?#]|$)/i;

export function normalizeReferralCode(raw: string | null | undefined): string | null {
  const code = (raw ?? '').trim();
  return CODE_PATTERN.test(code) ? code.toUpperCase() : null;
}

export function parseReferralCodeFromUrl(url: string): string | null {
  const match = url.match(JOIN_URL_PATTERN);
  return match ? normalizeReferralCode(match[1]) : null;
}

async function savePending(code: string): Promise<void> {
  try {
    await AsyncStorage.setItem(PENDING_KEY, code);
  } catch {
    // Storage can fail (private mode / full disk) - the member can still type the code at signup.
  }
}

export async function getPendingReferralCode(): Promise<string | null> {
  try {
    return normalizeReferralCode(await AsyncStorage.getItem(PENDING_KEY));
  } catch {
    return null;
  }
}

export async function clearPendingReferralCode(): Promise<void> {
  try {
    await AsyncStorage.removeItem(PENDING_KEY);
  } catch {
    // nothing to do
  }
}

/** Returns true if `url` was a referral link (and its code is now remembered). */
export async function captureReferralFromUrl(url: string | null | undefined): Promise<boolean> {
  const code = url ? parseReferralCodeFromUrl(url) : null;
  if (!code) {
    return false;
  }
  await savePending(code);
  return true;
}

/**
 * Looks for the website's clipboard hand-off - at most ONCE per install, and
 * only called for someone not signed in yet (see RootNavigator), so an
 * existing member updating the app is never shown a clipboard-access notice.
 */
export async function captureReferralFromClipboardOnce(): Promise<void> {
  try {
    if (await AsyncStorage.getItem(CLIPBOARD_CHECKED_KEY)) {
      return;
    }
    await AsyncStorage.setItem(CLIPBOARD_CHECKED_KEY, '1');

    const text = (await Clipboard.getString()).trim();
    if (!text.startsWith(CLIPBOARD_PREFIX)) {
      return;
    }
    const code = normalizeReferralCode(text.slice(CLIPBOARD_PREFIX.length));
    if (code) {
      await savePending(code);
      // It was only ever our hand-off marker - don't leave it sitting there to be pasted by accident.
      Clipboard.setString('');
    }
  } catch {
    // Best effort - the member can still type the code at signup.
  }
}
