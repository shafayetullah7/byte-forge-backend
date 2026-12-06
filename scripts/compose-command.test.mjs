import { test } from 'node:test';
import assert from 'node:assert/strict';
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
