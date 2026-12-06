import { formatMoney, lineTotalMinor, parseMoney } from '../money.util';

describe('exact monetary arithmetic', () => {
  it('parses decimal strings without floating-point conversion', () => {
    expect(parseMoney('12.3')).toBe(1230n);
    expect(parseMoney('0.01')).toBe(1n);
    expect(parseMoney('0')).toBe(0n);
  });

  it('formats exact minor units', () => {
    expect(formatMoney(1001n)).toBe('10.01');
    expect(formatMoney(0n)).toBe('0.00');
  });

  it('rejects negative minor units instead of formatting an invalid amount', () => {
    expect(() => formatMoney(-1n)).toThrow('Invalid monetary amount');
  });

  it('calculates exact line totals', () => {
    expect(formatMoney(lineTotalMinor('0.29', 7))).toBe('2.03');
    expect(formatMoney(lineTotalMinor('99999999.99', 999))).toBe(
      '99899999990.01',
    );
  });

  it.each(['1.005', '-1', '1abc', 'NaN', 'Infinity'])(
    'rejects invalid money %s',
    (value) => {
      expect(() => parseMoney(value)).toThrow('Invalid monetary amount');
    },
  );
});
