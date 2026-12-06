import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const modes = new Set(['development', 'test', 'production']);
const commands = {
  studio: ['exec', 'app', 'pnpm', 'run', 'db:studio'],
  migrate: ['exec', 'app', 'pnpm', 'run', 'db:migrate'],
  seed: ['exec', 'app', 'pnpm', 'run', 'db:seed'],
  logs: ['logs', '-f', 'app'],
};

export function resolveComposeMode(requested, env, marker) {
  const mode = requested === 'active'
    ? marker === undefined ? env.NODE_ENV || 'development' : marker.trim()
    : requested;
  if (!modes.has(mode)) {
    throw new Error('Invalid Compose environment; expected development, test or production.');
  }
  return mode;
}

export function composeInvocation(mode, command, env) {
  if (!modes.has(mode) || !Object.hasOwn(commands, command)) {
    throw new Error('Invalid Compose environment or command.');
  }
  const args = ['compose', '-f', 'docker-compose.yml'];
  const childEnv = { ...env, NODE_ENV: mode };
  if (mode === 'production') {
    args.push('-f', 'docker-compose.prod.yml');
    childEnv.DOCKER_BUILD_TARGET = 'production';
  }
  args.push('--env-file', `.env.${mode}`, ...commands[command]);
  return { args, env: childEnv };
}

function readActiveMarker() {
  try {
    return readFileSync('.compose-active-env', 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  }
}

function main() {
  const [requested, command, ...extra] = process.argv.slice(2);
  if (extra.length || !requested || !command) {
    throw new Error('Usage: compose-command.mjs <active|development|test|production> <studio|migrate|seed|logs>');
  }
  const mode = resolveComposeMode(
    requested,
    process.env,
    requested === 'active' ? readActiveMarker() : undefined,
  );
  const invocation = composeInvocation(mode, command, process.env);
  const result = spawnSync('docker', invocation.args, {
    env: invocation.env,
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  if (result.signal) {
    process.kill(process.pid, result.signal);
    return;
  }
  process.exitCode = result.status ?? 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
