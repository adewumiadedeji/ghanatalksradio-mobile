import { describe, expect, it } from '@jest/globals';
import { filterDestinations, hasMore, MAX_QUICK_PICKS, quickPicks, sortAlphabetically, uniqueByCode } from '../src/utils/destinationPicker';

const banks = (n: number) => Array.from({ length: n }, (_, i) => ({ code: `c${i + 1}`, name: `Bank ${i + 1}` }));

describe('quickPicks', () => {
  it('shows at most 10 destinations', () => {
    expect(quickPicks(banks(120), '')).toHaveLength(MAX_QUICK_PICKS);
  });

  it('shows everything when there are 10 or fewer, and no Others', () => {
    expect(quickPicks(banks(7), '')).toHaveLength(7);
    expect(hasMore(banks(7))).toBe(false);
    expect(hasMore(banks(10))).toBe(false);
  });

  it('offers Others once there are more than 10', () => {
    expect(hasMore(banks(11))).toBe(true);
  });

  it('keeps the first ones in the order given', () => {
    expect(quickPicks(banks(30), '').map((d) => d.code)).toEqual(['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8', 'c9', 'c10']);
  });

  it('keeps a bank picked from the Others list visible, after the first 10', () => {
    const picks = quickPicks(banks(120), 'c57');
    expect(picks).toHaveLength(11);
    expect(picks[picks.length - 1].code).toBe('c57');
  });

  it('does not duplicate a selection that is already among the first 10', () => {
    expect(quickPicks(banks(120), 'c3')).toHaveLength(10);
  });

  it('ignores a selection that no longer exists in the list', () => {
    expect(quickPicks(banks(120), 'gone')).toHaveLength(10);
  });
});

describe('filterDestinations', () => {
  const list = [
    { code: '1', name: 'Access Bank' },
    { code: '2', name: 'Guaranty Trust Bank' },
    { code: '3', name: 'Zenith Bank' },
    { code: '4', name: 'Kuda Microfinance' },
  ];

  it('returns everything for an empty or blank search', () => {
    expect(filterDestinations(list, '')).toHaveLength(4);
    expect(filterDestinations(list, '   ')).toHaveLength(4);
  });

  it('matches anywhere in the name, ignoring case', () => {
    expect(filterDestinations(list, 'TRUST').map((d) => d.code)).toEqual(['2']);
    expect(filterDestinations(list, 'bank').map((d) => d.code)).toEqual(['1', '2', '3']);
  });

  it('ignores extra spaces', () => {
    expect(filterDestinations(list, '  guaranty   trust ').map((d) => d.code)).toEqual(['2']);
  });

  it('returns nothing when nothing matches', () => {
    expect(filterDestinations(list, 'xyz')).toEqual([]);
  });
});

describe('uniqueByCode', () => {
  it('collapses a code listed twice into one, keeping the fuller name (real Flutterwave data)', () => {
    const list = [
      { code: '090176', name: 'BOSAK MFB' },
      { code: '044', name: 'Access Bank' },
      { code: '090176', name: 'Bosak Microfinance Bank' },
      { code: '63', name: 'Diamond Trust Bank Limited' },
      { code: '63', name: 'DTB' },
    ];

    const result = uniqueByCode(list);

    expect(result.map((d) => d.code)).toEqual(['090176', '044', '63']);
    expect(result[0].name).toBe('Bosak Microfinance Bank');
    expect(result[2].name).toBe('Diamond Trust Bank Limited');
  });

  it('leaves a list without repeats untouched and in order', () => {
    const list = [{ code: 'b', name: 'B' }, { code: 'a', name: 'A' }];
    expect(uniqueByCode(list)).toEqual(list);
  });

  it('means every badge key is unique once passed through the picker', () => {
    const list = uniqueByCode([{ code: '1', name: 'X' }, { code: '1', name: 'Xylophone' }, ...banks(30)]);
    const keys = quickPicks(list, '').map((d) => d.code);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('quick picks flagged by the server', () => {
  // 40 obscure A-banks, plus three well-known ones that sort late.
  const all = [
    ...Array.from({ length: 40 }, (_, i) => ({ code: `o${i}`, name: `Aardvark MFB ${String(i).padStart(2, '0')}` })),
    { code: 'g', name: 'Guaranty Trust Bank' },
    { code: 'z', name: 'Zenith Bank' },
  ].sort((a, b) => (a.name < b.name ? -1 : 1));
  const flagged = all.map((d) => ({ ...d, featured: ['g', 'z', 'o0', 'o1', 'o2', 'o3', 'o4', 'o5', 'o6', 'o7'].includes(d.code) }));

  it('shows the flagged options, not the alphabetically-first ones', () => {
    const picks = quickPicks(flagged, '');
    expect(picks).toHaveLength(10);
    expect(picks.map((d) => d.code)).toContain('z');
    expect(picks.map((d) => d.code)).toContain('g');
  });

  it('shows them in the list order (A to Z)', () => {
    const names = quickPicks(flagged, '').map((d) => d.name);
    expect(names).toEqual([...names].sort());
  });

  it('offers Others when more exist than are flagged', () => {
    expect(hasMore(flagged)).toBe(true);
  });

  it('does not offer Others when everything is flagged', () => {
    expect(hasMore(flagged.slice(0, 5).map((d) => ({ ...d, featured: true })))).toBe(false);
  });

  it('puts a bank picked from Others into its own place in the order, not the end', () => {
    const picks = quickPicks(flagged, 'o20');
    expect(picks).toHaveLength(11);
    const names = picks.map((d) => d.name);
    expect(names).toEqual([...names].sort());
  });
});

describe('sortAlphabetically', () => {
  it('lists mobile money first, then banks, each A to Z ignoring case', () => {
    const sorted = sortAlphabetically([
      { code: '1', name: 'Zenith Bank' },
      { code: '2', name: 'MTN Mobile', type: 'mobile-money' },
      { code: '3', name: 'access Bank' },
      { code: '4', name: 'AIRTEL-TIGO', type: 'mobile-money' },
      { code: '5', name: 'Guaranty Trust Bank' },
    ]);

    expect(sorted.map((d) => d.name)).toEqual(['AIRTEL-TIGO', 'MTN Mobile', 'access Bank', 'Guaranty Trust Bank', 'Zenith Bank']);
  });

  it('does not change the list it was given', () => {
    const original = [{ code: '1', name: 'B' }, { code: '2', name: 'A' }];
    sortAlphabetically(original);
    expect(original.map((d) => d.name)).toEqual(['B', 'A']);
  });
});
