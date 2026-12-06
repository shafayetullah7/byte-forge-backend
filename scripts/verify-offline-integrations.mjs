// Local and CI entrypoint for offline SDK and loopback contract checks.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const temporary = mkdtempSync(join(tmpdir(), 'byte-forge-integrations-'));
try {
  for (const [script, ...args] of [
    ['verify-integrations-runtime.mjs', 'capture', join(temporary, 'integrations.json')],
    ['verify-stripe-contract.mjs', 'capture', join(temporary, 'stripe.json'), '2026-11-18.endive'],
  ]) {
    const result = spawnSync(process.execPath, [
      fileURLToPath(new URL(script, import.meta.url)),
      ...args,
    ], { stdio: 'inherit' });
    if (result.error) throw result.error;
    if (result.status !== 0) {
      process.exitCode = result.status ?? 1;
      break;
    }
  }
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
