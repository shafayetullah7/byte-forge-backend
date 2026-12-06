import { isIP } from 'node:net';

/** Never trust an arbitrary hop count or all incoming proxy headers. */
export function parseTrustedProxies(raw?: string): string[] {
  if (!raw?.trim()) return [];
  return [...new Set(raw.split(',').map((entry) => entry.trim()))].map(
    (entry) => {
      const [address, prefix, ...rest] = entry.split('/');
      const version = isIP(address);
      if (
        !version ||
        rest.length ||
        (prefix !== undefined &&
          (!/^\d+$/.test(prefix) ||
            Number(prefix) < 1 ||
            Number(prefix) > (version === 4 ? 32 : 128)))
      ) {
        throw new Error('TRUSTED_PROXIES must contain explicit IPs or CIDRs');
      }
      return entry;
    },
  );
}
