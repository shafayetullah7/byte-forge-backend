import { test } from 'node:test';
import assert from 'node:assert/strict';
import { composeInvocation, resolveComposeMode } from './compose-command.mjs';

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
  assert.throws(() => composeInvocation('test', 'purge', {}), /Invalid Compose/);
});
