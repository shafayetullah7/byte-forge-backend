import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, delimiter } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertLifecycleAllowed, composeInvocation, developmentVolume, markerAction, resolveComposeMode } from './compose-command.mjs';

test('active marker takes precedence over NODE_ENV and defaults to development', () => {
  assert.equal(resolveComposeMode('active', { NODE_ENV: 'test' }, 'production\n'), 'production');
  assert.equal(resolveComposeMode('active', { NODE_ENV: 'test' }), 'test');
  assert.equal(resolveComposeMode('active', {}), 'development');
  assert.equal(resolveComposeMode('production', { NODE_ENV: 'test' }, 'development'), 'production');
});

test('invalid or empty environment markers fail closed', () => {
  for (const marker of ['', 'staging', 'production extra']) {
    assert.throws(() => resolveComposeMode('active', {}, marker), /Invalid Compose environment/);
  }
  assert.throws(() => resolveComposeMode('active', { NODE_ENV: 'staging' }), /Invalid Compose environment/);
});

test('development and test commands preserve the selected database environment', () => {
  for (const mode of ['development', 'test']) {
    for (const command of ['studio', 'migrate', 'seed']) {
      const result = composeInvocation(mode, command, { PATH: '/bin' });
      assert.deepEqual(result.args, [
        'compose', '-f', 'docker-compose.yml', '--env-file', `.env.${mode}`,
        'exec', 'app', 'pnpm', 'run', `db:${command}`,
      ]);
      assert.equal(result.env.NODE_ENV, mode);
      assert.equal(result.env.PATH, '/bin');
    }
  }
});

test('production uses the override, production build target and explicit env file', () => {
  const result = composeInvocation('production', 'migrate', { NODE_ENV: 'test' });
  assert.deepEqual(result.args, [
    'compose', '-f', 'docker-compose.yml', '-f', 'docker-compose.prod.yml',
    '--env-file', '.env.production', 'exec', 'app', 'pnpm', 'run', 'db:migrate',
  ]);
  assert.equal(result.env.NODE_ENV, 'production');
  assert.equal(result.env.DOCKER_BUILD_TARGET, 'production');
});

test('production rejects development-only Drizzle Studio', () => {
  assert.throws(() => composeInvocation('production', 'studio', {}), /not installed in production/);
});

test('logs use the same Compose environment without executing a database command', () => {
  assert.deepEqual(composeInvocation('test', 'logs', {}).args, [
    'compose', '-f', 'docker-compose.yml', '--env-file', '.env.test', 'logs', '-f', 'app',
  ]);
  assert.throws(() => composeInvocation('test', 'purge', {}), /restricted to development/);
});

test('all lifecycle commands retain the original Compose flags', () => {
  const cases = [
    ['development', 'up', ['up']],
    ['test', 'up', ['up', '--abort-on-container-exit', '--exit-code-from', 'app']],
    ['production', 'up', ['up', '-d', '--build', '--remove-orphans']],
    ['development', 'build', ['build', '--no-cache']],
    ['test', 'build', ['build']],
    ['production', 'build', ['build', '--no-cache']],
    ['development', 'down', ['down']],
    ['test', 'down', ['down']],
    ['production', 'down', ['down']],
    ['development', 'purge', ['down', '--remove-orphans', '--rmi', 'local']],
  ];
  for (const [mode, command, operation] of cases) {
    const { args } = composeInvocation(mode, command, {});
    const files = mode === 'production'
      ? ['-f', 'docker-compose.yml', '-f', 'docker-compose.prod.yml']
      : ['-f', 'docker-compose.yml'];
    assert.deepEqual(args, ['compose', ...files, '--env-file', `.env.${mode}`, ...operation]);
  }
});

test('lifecycle operations cannot replace a different active environment', () => {
  for (const command of ['up', 'down', 'purge']) {
    assert.throws(() => assertLifecycleAllowed('development', command, 'production\n', {}), /marked active/);
  }
  assert.doesNotThrow(() => assertLifecycleAllowed('test', 'up', undefined, {}));
  assert.doesNotThrow(() => assertLifecycleAllowed('production', 'down', 'production\n', {}));
  assert.doesNotThrow(() => assertLifecycleAllowed('development', 'build', 'production\n', {}));
});

test('purge requires explicit confirmation and a development marker', () => {
  const confirmed = { CONFIRM_DEVELOPMENT_PURGE: '1' };
  assert.throws(() => assertLifecycleAllowed('development', 'purge', 'development', {}), /CONFIRM_DEVELOPMENT_PURGE/);
  assert.throws(() => assertLifecycleAllowed('development', 'purge', undefined, confirmed), /development marker/);
  assert.throws(() => assertLifecycleAllowed('production', 'purge', 'production', confirmed), /development marker/);
  assert.throws(() => composeInvocation('production', 'purge', {}), /restricted to development/);
  assert.doesNotThrow(() => assertLifecycleAllowed('development', 'purge', 'development\n', confirmed));
});

test('only successful matching shutdowns remove the marker', () => {
  assert.equal(markerAction('down', 0, 'development\n', 'development'), 'remove');
  assert.equal(markerAction('purge', 0, 'development', 'development'), 'remove');
  assert.equal(markerAction('down', 1, 'development', 'development'), 'keep');
  assert.equal(markerAction('down', 0, 'production', 'development'), 'keep');
  assert.equal(markerAction('up', 0, 'development', 'development'), 'keep');
});

test('purge resolves only the development database volume, never every Compose volume', () => {
  const config = {
    volumes: {
      pgdata_development: { name: 'project_pgdata_development' },
      pgdata_test: { name: 'project_pgdata_test' },
      pgdata_production: { name: 'project_pgdata_production' },
    },
    services: {
      db: { volumes: [{ type: 'volume', source: 'pgdata_development', target: '/var/lib/postgresql/data' }] },
    },
  };
  assert.equal(developmentVolume(config), 'project_pgdata_development');
  assert.throws(() => developmentVolume({
    ...config,
    volumes: { ...config.volumes, pgdata_development: { name: 'project_pgdata_production' } },
  }), /Cannot verify/);
  assert.throws(() => developmentVolume({
    ...config,
    services: { db: { volumes: [] } },
  }), /Cannot verify/);
  assert.throws(() => developmentVolume({
    ...config,
    volumes: { ...config.volumes, pgdata_development: { name: 'external', external: true } },
  }), /Cannot verify/);
});

const cliPath = fileURLToPath(new URL('./compose-command.mjs', import.meta.url));

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'byte-forge-compose-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const bin = join(cwd, 'bin');
  mkdirSync(bin);
  const calls = join(cwd, 'calls.jsonl');
  const marker = join(cwd, '.compose-active-env');
  writeFileSync(join(bin, 'docker'), `#!/bin/sh
exec node -- "$(dirname "$0")/fake-docker.cjs" "$@"
`, { mode: 0o700 });
  writeFileSync(join(bin, 'fake-docker.cjs'), `const fs = require('node:fs');
const args = process.argv.slice(2);
fs.appendFileSync(process.env.FAKE_DOCKER_LOG, JSON.stringify({ args, mode: process.env.NODE_ENV }) + '\\n');
if (args.includes('config')) {
  console.log(JSON.stringify({
    volumes: {
      pgdata_development: { name: 'fixture_pgdata_development' },
      pgdata_test: { name: 'fixture_pgdata_test' },
      pgdata_production: { name: 'fixture_pgdata_production' },
    },
    services: { db: { volumes: [{ type: 'volume', source: 'pgdata_development', target: '/var/lib/postgresql/data' }] } },
  }));
}
process.exit(Number(args[0] === 'volume' ? process.env.FAKE_VOLUME_EXIT || 0 : process.env.FAKE_DOCKER_EXIT || 0));
`, { mode: 0o700 });
  const run = (args, env = {}) => spawnSync(process.execPath, [cliPath, ...args], {
    cwd,
    encoding: 'utf8',
    env: {
      PATH: bin + delimiter + process.env.PATH,
      FAKE_DOCKER_LOG: calls,
      ...env,
    },
  });
  const invocations = () => existsSync(calls)
    ? readFileSync(calls, 'utf8').trim().split('\n').map(line => JSON.parse(line))
    : [];
  return { run, invocations, marker };
}

test('CLI writes the marker before startup and preserves failed exit status', t => {
  const f = fixture(t);
  const result = f.run(['development', 'up'], { FAKE_DOCKER_EXIT: '17' });
  assert.equal(result.status, 17, result.stderr);
  assert.equal(readFileSync(f.marker, 'utf8'), 'development\n');
  assert.equal(f.invocations()[0].mode, 'development');
  assert.equal(f.run(['production', 'up']).status, 1);
  assert.equal(f.invocations().length, 1);
});

test('CLI removes the marker only after successful shutdown', t => {
  const f = fixture(t);
  writeFileSync(f.marker, 'test\n');
  assert.equal(f.run(['test', 'down'], { FAKE_DOCKER_EXIT: '3' }).status, 3);
  assert.equal(readFileSync(f.marker, 'utf8'), 'test\n');
  assert.equal(f.run(['test', 'down']).status, 0);
  assert.equal(existsSync(f.marker), false);
});

test('CLI purge removes only its resolved development volume and retains marker on failure', t => {
  const f = fixture(t);
  writeFileSync(f.marker, 'development\n');
  assert.equal(f.run(['development', 'purge']).status, 1);
  assert.deepEqual(f.invocations(), []);
  const confirmed = { CONFIRM_DEVELOPMENT_PURGE: '1' };
  assert.equal(f.run(['development', 'purge'], { ...confirmed, FAKE_VOLUME_EXIT: '4' }).status, 4);
  assert.equal(readFileSync(f.marker, 'utf8'), 'development\n');
  const result = f.run(['development', 'purge'], confirmed);
  assert.equal(result.status, 0, result.stderr);
  const calls = f.invocations();
  assert.equal(calls.length, 6);
  for (const index of [1, 4]) assert.ok(!calls[index].args.includes('-v'));
  for (const index of [2, 5]) assert.deepEqual(calls[index].args, ['volume', 'rm', 'fixture_pgdata_development']);
  assert.equal(existsSync(f.marker), false);
});

test('CLI production seed is blocked before invoking Docker', t => {
  const f = fixture(t);
  writeFileSync(f.marker, 'production\n');
  const result = f.run(['active', 'seed']);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /seeding is disabled in production/);
  assert.deepEqual(f.invocations(), []);
});
