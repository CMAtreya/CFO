import { describe, it, expect } from 'vitest';
import { sanitizeNumericInput, formatIndianNumber, countNonCommas, findPosInFormatted } from './numberFormat';

describe('numberFormat utilities', () => {
  it('sanitizeNumericInput removes commas and non-numeric chars', () => {
    expect(sanitizeNumericInput('1,23,456')).toBe('123456');
    expect(sanitizeNumericInput('₹12,34,567.89')).toBe('1234567.89');
    expect(sanitizeNumericInput('abc1234')).toBe('1234');
  });

  it('formatIndianNumber formats integers and preserves decimals', () => {
    expect(formatIndianNumber('123')).toBe('123');
    expect(formatIndianNumber('1234')).toBe('1,234');
    expect(formatIndianNumber('12345')).toBe('12,345');
    expect(formatIndianNumber('123456')).toBe('1,23,456');
    expect(formatIndianNumber('1234567')).toBe('12,34,567');
    expect(formatIndianNumber('1234567.89')).toBe('12,34,567.89');
    expect(formatIndianNumber('7.')).toBe('7.');
    expect(formatIndianNumber('7.0')).toBe('7.0');
    expect(formatIndianNumber('7.25')).toBe('7.25');
    expect(formatIndianNumber('.5')).toBe('.5');
  });

  it('countNonCommas counts non-comma chars before position', () => {
    const s = '12,34,567';
    expect(countNonCommas(s, 0)).toBe(0);
    expect(countNonCommas(s, 1)).toBe(1);
    expect(countNonCommas(s, 3)).toBe(2); // '12,' index 3 -> two non-commas
    expect(countNonCommas(s, s.length)).toBe(7);
  });

  it('findPosInFormatted maps non-comma count to formatted index', () => {
    const formatted = '12,34,567';
    // non-comma counts 1..7 should map to positions in string
    const results = [1,2,3,4,5,6,7].map(n => findPosInFormatted(formatted, n));
    // validate increasing indices within string length
    expect(results[0]).toBeGreaterThanOrEqual(1);
    for (let i = 1; i < results.length; i++) expect(results[i]).toBeGreaterThan(results[i-1]);
  });
});
