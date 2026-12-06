import { AppConfigService } from '../../app-config.service';

describe('AppConfigService infrastructure configuration', () => {
  const createConfig = (values: Record<string, unknown>) =>
    new AppConfigService({
      get: (key: string) => values[key],
      getOrThrow: (key: string) => {
        if (values[key] === undefined) throw new Error(`Missing ${key}`);
        return values[key];
      },
    } as never);

  it('exposes validated application, database and hashing settings', () => {
    const config = createConfig({
      NODE_ENV: 'test',
      PORT: 3005,
      DB_HOST: 'localhost',
      DB_PORT: 5432,
      DB_USER: 'test',
      DB_PASSWORD: 'fixture',
      DB_NAME: 'test',
      SALT_ROUNDS: 10,
    });
    expect(config.nodeEnv).toBe('test');
    expect(config.port).toBe(3005);
    expect(config.dbHost).toBe('localhost');
    expect(config.dbPort).toBe(5432);
    expect(config.dbUser).toBe('test');
    expect(config.dbPassword).toBe('fixture');
    expect(config.dbName).toBe('test');
    expect(config.saltRounds).toBe(10);
  });

  it.each([
    ['true', true],
    ['false', false],
    [undefined, false],
  ])('preserves database SSL interpretation for %s', (value, expected) => {
    expect(createConfig({ DB_SSL: value }).dbSsl).toBe(expected);
  });

  it('preserves mail and notification settings', () => {
    const config = createConfig({
      MAIL_PROVIDER: 'console',
      MAIL_HOST: 'localhost',
      MAIL_PORT: 1025,
      MAIL_SECURE: 'false',
      MAIL_FROM_NAME: 'ByteForge',
      MAIL_FROM_EMAIL: 'test@example.com',
      FRONTEND_URL: 'https://shop.example.com',
    });
    expect(config.mailProvider).toBe('console');
    expect(config.mailHost).toBe('localhost');
    expect(config.mailPort).toBe(1025);
    expect(config.mailSecure).toBe('false');
    expect(config.mailUser).toBeUndefined();
    expect(config.mailPassword).toBeUndefined();
    expect(config.mailFromName).toBe('ByteForge');
    expect(config.mailFromEmail).toBe('test@example.com');
    expect(config.frontendUrl).toBe('https://shop.example.com');
  });
});
