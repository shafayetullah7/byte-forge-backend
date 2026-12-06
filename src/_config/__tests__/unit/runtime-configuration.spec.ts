import { ConfigModule, ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  runtimeConfigOptions,
  validateRuntimeEnvironment,
} from '../../configuration';

const baseEnv = {
  NODE_ENV: 'development' as const,
  PORT: '3005',
  APP_NAME: 'byte-forge-auth',
  FRONTEND_URL: 'http://localhost:3000',
  DB_HOST: 'localhost',
  DB_PORT: '5432',
  DB_USER: 'user',
  DB_PASSWORD: 'password-password-password',
  DB_NAME: 'bf',
  COMPOSE_PROJECT_NAME: 'bf',
  APP_EXTERNAL_PORT: '3005',
  DB_EXTERNAL_PORT: '5432',
  SALT_ROUNDS: '10',
  MAIL_PROVIDER: 'console' as const,
  MAIL_HOST: 'localhost',
  MAIL_PORT: '25',
  MAIL_SECURE: 'false',
  MAIL_FROM_NAME: 'Byte Forge',
  MAIL_FROM_EMAIL: 'noreply@example.com',
  CLOUDINARY_CLOUD_NAME: 'cloud',
  CLOUDINARY_API_KEY: 'key',
  CLOUDINARY_API_SECRET: 'secret',
  SESSION_MAX_AGE: '86400',
  COOKIE_DOMAIN: 'localhost',
  JWT_ADMIN_ACCESS_SECRET: 'a'.repeat(32),
  JWT_ADMIN_ACCESS_EXP: '15m',
  JWT_ADMIN_REFRESH_SECRET: 'b'.repeat(32),
  JWT_ADMIN_REFRESH_EXP: '7d',
  ADMIN_REGISTRATION_OTP_EMAIL: 'admin@example.com',
};

describe('runtime environment loading', () => {
  let directory: string;
  const originalEnv = process.env;

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), 'byteforge-config-'));
    process.env = { NODE_ENV: 'test' };
    const contents = Object.entries(baseEnv)
      .map(([key, value]) => `${key}=${value}`)
      .join('\n');
    writeFileSync(join(directory, '.env'), contents + '\n');
  });

  afterEach(() => {
    process.env = originalEnv;
    rmSync(directory, { recursive: true, force: true });
  });

  async function readConfig() {
    const module = await Test.createTestingModule({
      imports: [ConfigModule.forRoot(runtimeConfigOptions('test', directory))],
    }).compile();
    return { config: module.get(ConfigService), close: () => module.close() };
  }

  it('prioritizes existing process variables, then mode-specific file, then fallback', async () => {
    process.env.PORT = '4001';
    writeFileSync(
      join(directory, '.env.test'),
      'PORT=4002\nAPP_NAME=mode-specific\nDB_PORT=5433\n',
    );
    const { config, close } = await readConfig();
    try {
      expect(config.get('NODE_ENV')).toBe('test');
      expect(config.get('PORT')).toBe(4001);
      expect(config.get('APP_NAME')).toBe('mode-specific');
      expect(config.get('DB_PORT')).toBe(5433);
      expect(config.get('DB_NAME')).toBe('bf');
      expect(config.get('DB_SSL')).toBe('false');
      expect(config.get('OIDC_HTTP_TIMEOUT_MS')).toBe(10_000);
    } finally {
      await close();
    }
  });

  it('works without the mode-specific file', async () => {
    const { config, close } = await readConfig();
    try {
      expect(config.get('PORT')).toBe(3005);
      expect(config.get('APP_NAME')).toBe(baseEnv.APP_NAME);
    } finally {
      await close();
    }
  });

  it('expands file variables via the single Nest loader', async () => {
    process.env.FIXTURE_HOST = 'shop.example.com';
    writeFileSync(
      join(directory, '.env.test'),
      'FRONTEND_URL=https://${FIXTURE_HOST}\n',
    );
    const { config, close } = await readConfig();
    try {
      expect(config.get('FRONTEND_URL')).toBe('https://shop.example.com');
    } finally {
      await close();
    }
  });

  it('selects the development file when the mode is unset', () => {
    delete process.env.NODE_ENV;
    expect(runtimeConfigOptions(undefined, directory).envFilePath).toEqual([
      join(directory, '.env.development'),
      join(directory, '.env'),
    ]);
  });

  it('reports invalid keys without including secret values', () => {
    const sensitive = 'fixture-invalid-secret';
    const input = { ...baseEnv, JWT_ADMIN_ACCESS_SECRET: sensitive };
    expect(() => validateRuntimeEnvironment(input)).toThrow(
      'Invalid environment keys: JWT_ADMIN_ACCESS_SECRET',
    );
    try {
      validateRuntimeEnvironment(input);
    } catch (error) {
      expect(String(error)).not.toContain(sensitive);
    }
  });
});
