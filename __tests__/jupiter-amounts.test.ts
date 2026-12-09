import {describe, expect, it} from '@jest/globals';
import {fromRawAmount, toRawAmount} from '../src/api/jupiter';

describe('toRawAmount across decimals (SOL 9, USDC 6, TSLAx 8)', () => {
  it('converts whole and fractional amounts exactly', () => {
    expect(toRawAmount('1', 9)).toBe('1000000000');
    expect(toRawAmount('0.1', 9)).toBe('100000000');
    expect(toRawAmount('1.5', 6)).toBe('1500000');
    expect(toRawAmount('0.000001', 6)).toBe('1');
    expect(toRawAmount('2.25', 8)).toBe('225000000');
    expect(toRawAmount('0.00000001', 8)).toBe('1');
    expect(toRawAmount('12,5', 6)).toBe('12500000'); // comma decimal sep
  });
  it('rejects zero, empty and over-precision input', () => {
    expect(toRawAmount('0', 9)).toBeNull();
    expect(toRawAmount('0.0', 9)).toBeNull();
    expect(toRawAmount('', 9)).toBeNull();
    expect(toRawAmount('abc', 9)).toBeNull();
    expect(toRawAmount('0.0000001', 6)).toBeNull(); // 7 frac digits > 6
    expect(toRawAmount('-1', 9)).toBeNull();
  });
});

describe('fromRawAmount', () => {
  it('formats raw amounts back without float error', () => {
    expect(fromRawAmount('1000000000', 9)).toBe('1');
    expect(fromRawAmount('6228419', 6)).toBe('6.228419');
    expect(fromRawAmount('1731441', 8)).toBe('0.01731441');
    expect(fromRawAmount('1', 8)).toBe('0.00000001');
  });
  it('round-trips', () => {
    for (const [amt, dec] of [
      ['3.75', 9],
      ['10.5', 6],
      ['0.125', 8],
    ] as Array<[string, number]>) {
      const raw = toRawAmount(amt, dec);
      expect(raw).not.toBeNull();
      expect(fromRawAmount(raw as string, dec)).toBe(amt);
    }
  });
});
