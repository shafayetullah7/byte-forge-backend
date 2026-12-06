import { parseTrustedProxies } from '../../trusted-proxies';

describe('trusted proxy configuration', () => {
  it('trusts no proxies by default', () => {
    expect(parseTrustedProxies()).toEqual([]);
    expect(parseTrustedProxies(' ')).toEqual([]);
  });

  it('accepts explicit addresses and CIDRs', () => {
    expect(parseTrustedProxies('192.0.2.1, 2001:db8::/64, 192.0.2.1')).toEqual([
      '192.0.2.1',
      '2001:db8::/64',
    ]);
  });

  it.each(['true', '1', '*', '0.0.0.0/0', '::/0', '192.0.2.1/33'])(
    'rejects unsafe or invalid proxy configuration %s',
    (value) => {
      expect(() => parseTrustedProxies(value)).toThrow();
    },
  );
});
