import { beforeEach, describe, expect, it, jest } from '@jest/globals';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn() },
}));
jest.mock('@react-native-clipboard/clipboard', () => ({
  __esModule: true,
  default: { getString: jest.fn(), setString: jest.fn() },
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import Clipboard from '@react-native-clipboard/clipboard';
import {
  captureReferralFromClipboardOnce,
  captureReferralFromUrl,
  normalizeReferralCode,
  parseReferralCodeFromUrl,
} from '../src/utils/pendingReferral';

type Mock = ReturnType<typeof jest.fn>;
const storage = AsyncStorage as unknown as { getItem: Mock; setItem: Mock };
const clipboard = Clipboard as unknown as { getString: Mock; setString: Mock };

beforeEach(() => {
  jest.clearAllMocks();
});

describe('parseReferralCodeFromUrl', () => {
  it('reads the code from a /join link, with or without www, query or trailing slash', () => {
    expect(parseReferralCodeFromUrl('https://ghanatalksradio.com/join/ABC1234')).toBe('ABC1234');
    expect(parseReferralCodeFromUrl('https://www.ghanatalksradio.com/join/abc1234/')).toBe('ABC1234');
    expect(parseReferralCodeFromUrl('https://ghanatalksradio.com/join/ABC1234?utm=x')).toBe('ABC1234');
  });

  it('ignores every other link and other hosts', () => {
    expect(parseReferralCodeFromUrl('https://ghanatalksradio.com/surveys')).toBeNull();
    expect(parseReferralCodeFromUrl('https://evil.example.com/join/ABC1234')).toBeNull();
    expect(parseReferralCodeFromUrl('https://ghanatalksradio.com/join/')).toBeNull();
    expect(parseReferralCodeFromUrl('https://ghanatalksradio.com/join/AB')).toBeNull();
  });
});

describe('normalizeReferralCode', () => {
  it('uppercases and trims, and rejects junk', () => {
    expect(normalizeReferralCode(' abc1234 ')).toBe('ABC1234');
    expect(normalizeReferralCode('has space')).toBeNull();
    expect(normalizeReferralCode('')).toBeNull();
    expect(normalizeReferralCode(undefined)).toBeNull();
  });
});

describe('captureReferralFromUrl', () => {
  it('remembers the code from a referral link', async () => {
    expect(await captureReferralFromUrl('https://ghanatalksradio.com/join/ABC1234')).toBe(true);
    expect(storage.setItem).toHaveBeenCalledWith('gtr_pending_referral_v1', 'ABC1234');
  });

  it('does nothing for an ordinary link', async () => {
    expect(await captureReferralFromUrl('https://ghanatalksradio.com/surveys')).toBe(false);
    expect(storage.setItem).not.toHaveBeenCalled();
  });
});

describe('captureReferralFromClipboardOnce', () => {
  it('picks up the website hand-off, remembers it and clears the clipboard', async () => {
    storage.getItem.mockResolvedValue(null);
    clipboard.getString.mockResolvedValue('GTRREF:abc1234');

    await captureReferralFromClipboardOnce();

    expect(storage.setItem).toHaveBeenCalledWith('gtr_pending_referral_v1', 'ABC1234');
    expect(clipboard.setString).toHaveBeenCalledWith('');
  });

  it('leaves an ordinary clipboard alone', async () => {
    storage.getItem.mockResolvedValue(null);
    clipboard.getString.mockResolvedValue('some other text I copied');

    await captureReferralFromClipboardOnce();

    expect(storage.setItem).not.toHaveBeenCalledWith('gtr_pending_referral_v1', expect.anything());
    expect(clipboard.setString).not.toHaveBeenCalled();
  });

  it('only ever reads the clipboard once per install', async () => {
    storage.getItem.mockResolvedValue('1');

    await captureReferralFromClipboardOnce();

    expect(clipboard.getString).not.toHaveBeenCalled();
  });
});
