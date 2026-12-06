import type { ExecutionContext } from '@nestjs/common';
import { RequestRateLimitGuard } from '../../request-rate-limit.guard';

describe('request rate limits', () => {
  const policy = {
    name: 'test',
    perIp: 2,
    perEmail: 2,
    global: 4,
    windowMs: 60_000,
  };

  function setup() {
    const reflector = { get: jest.fn().mockReturnValue(policy) };
    const guard = new RequestRateLimitGuard(reflector as never);
    const setHeader = jest.fn();
    const run = (ip: string, email: string) =>
      guard.canActivate({
        getHandler: () => () => undefined,
        switchToHttp: () => ({
          getRequest: () => ({ ip, body: { email } }),
          getResponse: () => ({ setHeader }),
        }),
      } as unknown as ExecutionContext);
    return { run, setHeader, reflector };
  }

  afterEach(() => jest.restoreAllMocks());

  it('limits the same email across IPs and casing', () => {
    const { run, setHeader } = setup();
    expect(run('192.0.2.1', 'admin@example.com')).toBe(true);
    expect(run('192.0.2.2', 'ADMIN@example.com')).toBe(true);
    expect(() => run('192.0.2.3', 'admin@example.com')).toThrow(
      'Too many requests',
    );
    expect(setHeader).toHaveBeenCalledWith('Retry-After', expect.any(String));
  });

  it('limits an IP across email values and enforces a global budget', () => {
    const { run } = setup();
    expect(run('192.0.2.1', 'a@example.com')).toBe(true);
    expect(run('192.0.2.1', 'b@example.com')).toBe(true);
    expect(() => run('192.0.2.1', 'c@example.com')).toThrow();
    expect(run('192.0.2.2', 'c@example.com')).toBe(true);
    expect(run('192.0.2.3', 'd@example.com')).toBe(true);
    expect(() => run('192.0.2.4', 'e@example.com')).toThrow();
  });

  it('resets the window and leaves unconfigured routes unaffected', () => {
    const clock = jest.spyOn(Date, 'now').mockReturnValue(100_000);
    const { run, reflector } = setup();
    run('192.0.2.1', 'a@example.com');
    run('192.0.2.1', 'a@example.com');
    expect(() => run('192.0.2.1', 'a@example.com')).toThrow();
    clock.mockReturnValue(160_000);
    expect(run('192.0.2.1', 'a@example.com')).toBe(true);
    reflector.get.mockReturnValue(undefined);
    for (let i = 0; i < 10; i++) {
      expect(run('192.0.2.1', 'a@example.com')).toBe(true);
    }
  });
});
