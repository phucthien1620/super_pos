import { describe, expect, it } from 'vitest';
import { parseMoney } from './NumInput';

describe('TTN-1 ô tiền hiểu k / tr', () => {
  it.each([['70k', 70000], ['70K', 70000], ['1,2tr', 1200000], ['1.2tr', 1200000], ['2tr5', 2500000], ['2tr50', 2500000], ['1k2', 1200], ['3t', 3000000],
    ['150.000', 150000], ['1.500.000', 1500000], ['abc', 0], ['1.500k', 1500000], ['2 tr', 2000000]])('%s → %d', (s, v) => expect(parseMoney(s)).toBe(v));
});
