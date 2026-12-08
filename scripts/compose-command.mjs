import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const modes = new Set(['development', 'test', 'production']);
const markerPath = '.compose-active-env';
const lifecycleCommands = new Set(['up', 'down', 'purge']);
const commands = {
  studio: ['exec', 'app', 'pnpm', 'run', 'db:studio'],
  migrate: ['exec', 'app', 'pnpm', 'run', 'db:migrate'],
  seed: ['exec', 'app', 'pnpm', 'run', 'db:seed'],
  logs: ['logs', '-f', 'app'],
  down: ['down'],
  purge: ['down', '--remove-orphans', '--rmi', 'local'],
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
  if (!modes.has(mode) || (!Object.hasOwn(commands, command) && !['up', 'build'].includes(command))) {
    throw new Error('Invalid Compose environment or command.');
  }
  if (command === 'studio' && mode === 'production') {
    throw new Error('Drizzle Studio is not installed in production.');
  }
  if (command === 'seed' && mode === 'production') {
    throw new Error('Legacy development seeding is disabled in production');
  }
  if (command === 'purge' && mode !== 'development') {
    throw new Error('Volume purge is restricted to development.');
  }
  const operation = command === 'up'
    ? mode === 'production'
      ? ['up', '-d', '--build', '--remove-orphans']
      : mode === 'test'
        ? ['up', '--abort-on-container-exit', '--exit-code-from', 'app']
        : ['up']
    : command === 'build'
      ? mode === 'test' ? ['build'] : ['build', '--no-cache']
      : commands[command];
  const args = ['compose', '-f', 'docker-compose.yml'];
  const childEnv = { ...env, NODE_ENV: mode };
  if (mode === 'production') {
    args.push('-f', 'docker-compose.prod.yml');
    childEnv.DOCKER_BUILD_TARGET = 'production';
  }
  args.push('--env-file', `.env.${mode}`, ...operation);
  return { args, env: childEnv };
}

export function assertLifecycleAllowed(mode, command, marker, env) {
  if (!lifecycleCommands.has(command)) return;
  const active = marker === undefined ? undefined : resolveComposeMode('active', {}, marker);
  if (active !== undefined && active !== mode) {
    throw new Error(`Compose environment ${active} is marked active; stop it before running ${command} for ${mode}.`);
  }
  if (command === 'purge' && (mode !== 'development' || active !== 'development' || env.CONFIRM_DEVELOPMENT_PURGE !== '1')) {
    throw new Error('Purge deletes development volumes. Require a development marker and CONFIRM_DEVELOPMENT_PURGE=1.');
  }
}

export function developmentVolume(config) {
  const volumes = config.volumes ?? {};
  const development = volumes.pgdata_development;
  const mounts = config.services?.db?.volumes ?? [];
  const databaseMount = mounts.find(mount => mount.target === '/var/lib/postgresql/data');
  if (!development?.name || development.external ||
      development.name === volumes.pgdata_test?.name ||
      development.name === volumes.pgdata_production?.name ||
      databaseMount?.type !== 'volume' || databaseMount.source !== 'pgdata_development') {
    throw new Error('Cannot verify an isolated development database volume.');
  }
  return development.name;
}

function resolveDevelopmentVolume(invocation) {
  const args = invocation.args.slice(0, invocation.args.indexOf('down'));
  const result = spawnSync('docker', [...args, 'config', '--format', 'json'], {
    env: invocation.env,
    encoding: 'utf8',
    stdio: ['inherit', 'pipe', 'inherit'],
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error('Could not resolve the development Compose configuration.');
  return developmentVolume(JSON.parse(result.stdout));
}

export function markerAction(command, status, marker, mode) {
  if (status !== 0) return 'keep';
  return (command === 'down' || command === 'purge') && marker?.trim() === mode ? 'remove' : 'keep';
}

function readActiveMarker() {
  try {
    return readFileSync(markerPath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  }
}

function readMarkerAfterLifecycle(command) {
  return command === 'down' || command === 'purge' ? readActiveMarker() : undefined;
}

function main() {
  const [requested, command, ...extra] = process.argv.slice(2);
  if (extra.length || !requested || !command) {
    throw new Error('Usage: compose-command.mjs <active|development|test|production> <studio|migrate|seed|logs|up|build|down|purge>');
  }
  if (lifecycleCommands.has(command) && requested === 'active') {
    throw new Error('Lifecycle operations require an explicit Compose environment.');
  }
  const marker = requested === 'active' || lifecycleCommands.has(command) ? readActiveMarker() : undefined;
  const mode = resolveComposeMode(requested, process.env, marker);
  assertLifecycleAllowed(mode, command, marker, process.env);
  const invocation = composeInvocation(mode, command, process.env);
  // Keep the marker on interrupted/failed startup: Compose may have created containers.
  if (command === 'up') writeFileSync(markerPath, `${mode}\n`);
  const volume = command === 'purge' ? resolveDevelopmentVolume(invocation) : undefined;
  const result = spawnSync('docker', invocation.args, {
    env: invocation.env,
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  if (result.signal) {
    process.kill(process.pid, result.signal);
    return;
  }
  if (volume && result.status === 0) {
    const removed = spawnSync('docker', ['volume', 'rm', volume], {
      env: invocation.env,
      stdio: 'inherit',
    });
    if (removed.error) throw removed.error;
    if (removed.signal) {
      process.kill(process.pid, removed.signal);
      return;
    }
    if (removed.status !== 0) {
      process.exitCode = removed.status ?? 1;
      return;
    }
  }
  if (markerAction(command, result.status, readMarkerAfterLifecycle(command), mode) === 'remove') {
    rmSync(markerPath, { force: true });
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
