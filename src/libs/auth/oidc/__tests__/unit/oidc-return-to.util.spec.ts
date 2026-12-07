import { buildFrontendRedirect, safeReturnTo } from '../../oidc-return-to.util';

describe('oidc-return-to.util', () => {
  it('safeReturnTo blocks auth pages', () => {
    expect(safeReturnTo('/login')).toBe('/');
    expect(safeReturnTo('/app/profile')).toBe('/app/profile');
  });

  it('decodes then rejects encoded slashes and protocol-relative paths', () => {
    expect(safeReturnTo('/login%2Fevil')).toBe('/');
    expect(safeReturnTo('//evil')).toBe('/');
    expect(safeReturnTo('/app\\profile')).toBe('/');
    expect(safeReturnTo('/shops/foo?ref=1')).toBe('/shops/foo?ref=1');
  });

  it('buildFrontendRedirect joins frontend origin and path', () => {
    expect(buildFrontendRedirect('http://localhost:3000', '/app')).toBe(
      'http://localhost:3000/app',
    );
  });

  it('blocks authentication aliases before browser normalization', () => {
    for (const path of [
      '/LOGIN',
      '/register#form',
      '/forgot-password/next',
      '/reset-password',
      '/verify-reset',
      '/verify-account',
      '/app/../login',
      '/app/%2e%2e/login',
      '/app/./profile',
      '/app/%252e%252e/login',
    ]) {
      expect(safeReturnTo(path)).toBe('/');
    }
  });

  it('preserves permitted local query strings and fragments', () => {
    expect(safeReturnTo('/shops/login-tools?next=/login')).toBe(
      '/shops/login-tools?next=/login',
    );
    expect(safeReturnTo('/app/profile#settings')).toBe('/app/profile#settings');
  });
});
