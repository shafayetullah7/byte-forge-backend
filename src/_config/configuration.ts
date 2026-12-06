import type { ConfigModuleOptions } from '@nestjs/config';
import { resolve } from 'node:path';
import { envSchema } from './env.schema';

/** Validate once, and never include raw environment values in startup errors. */
export function validateRuntimeEnvironment(input: Record<string, unknown>) {
  const parsed = envSchema.safeParse(input);
  if (!parsed.success) {
    const keys = [
      ...new Set(parsed.error.issues.map((issue) => issue.path.join('.'))),
    ];
    throw new Error(`Invalid environment keys: ${keys.join(', ')}`);
  }
  return parsed.data;
}

/** Nest owns application environment loading; standalone DB tools are separate. */
export function runtimeConfigOptions(
  nodeEnv = process.env.NODE_ENV,
  cwd = process.cwd(),
): ConfigModuleOptions {
  return {
    isGlobal: true,
    envFilePath: [
      resolve(cwd, `.env.${nodeEnv || 'development'}`),
      resolve(cwd, '.env'),
    ],
    validate: validateRuntimeEnvironment,
    expandVariables: true,
  };
}
