// Read-only inventory of the checked-out backend. Does not start the app,
// contact integrations, load .env files, or execute database migrations.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

const git = (...args) => execFileSync('git', args, {
  encoding: 'utf8', maxBuffer: 32 * 1024 * 1024,
}).trimEnd();
const root = git('rev-parse', '--show-toplevel');
const read = (path) => readFileSync(join(root, path), 'utf8');
const tracked = git('ls-files', '-z').split('\0').filter(Boolean).sort();
const files = tracked.filter((path) => existsSync(join(root, path)));
const hash = (path) => createHash('sha256')
  .update(readFileSync(join(root, path))).digest('hex');
const hashes = (paths) => Object.fromEntries(paths.map((path) => [path, hash(path)]));
const pkg = JSON.parse(read('package.json'));
const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';
const installed = JSON.parse(execFileSync(pnpm, ['list', '--depth', '0', '--json'], {
  cwd: root, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024,
}))[0];
const direct = (section) => Object.fromEntries(
  Object.entries(pkg[section] ?? {}).sort(([a], [b]) => a.localeCompare(b)).map(([name, declared]) => [
    name, { declared, resolved: installed?.[section]?.[name]?.version ?? null },
  ]),
);

const decorators = (node, source) => (ts.canHaveDecorators(node) ? ts.getDecorators(node) ?? [] : [])
  .map((decorator) => {
    const expression = decorator.expression;
    const target = ts.isCallExpression(expression) ? expression.expression : expression;
    return {
      name: ts.isPropertyAccessExpression(target) ? target.name.text : target.getText(source),
      text: decorator.getText(source),
    };
  });
const httpDecorators = new Set(['Get', 'Post', 'Put', 'Patch', 'Delete', 'Head', 'Options', 'All', 'Sse', 'RequestMapping']);
const controllers = [];
const sourcePaths = files.filter((path) => /^src\/.*\.ts$/.test(path));
for (const path of sourcePaths.filter((path) => !/\.(?:spec|test)\.ts$/.test(path))) {
  const source = ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, true);
  function visit(node) {
    if (ts.isClassDeclaration(node)) {
      const classDecorators = decorators(node, source);
      if (classDecorators.some(({ name }) => name === 'Controller')) {
        const methods = node.members.filter(ts.isMethodDeclaration).flatMap((method) => {
          const routeDecorators = decorators(method, source);
          if (!routeDecorators.some(({ name }) => httpDecorators.has(name))) return [];
          return [{
            name: method.name.getText(source),
            decorators: routeDecorators,
            parameters: method.parameters.map((parameter) => ({
              name: parameter.name.getText(source),
              type: parameter.type?.getText(source) ?? null,
              decorators: decorators(parameter, source),
            })),
            returnType: method.type?.getText(source) ?? null,
          }];
        });
        controllers.push({ path, name: node.name?.text ?? null, decorators: classDecorators, methods });
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
}
const migrationRoot = 'src/_db/drizzle/migrations/';
const journalPath = migrationRoot + 'meta/_journal.json';
const journal = JSON.parse(read(journalPath));
const sqlFiles = files.filter((path) => path.startsWith(migrationRoot) && path.endsWith('.sql'));
const journalSql = journal.entries.map(({ tag }) => migrationRoot + tag + '.sql');
const journalIndices = new Set(journal.entries.map(({ idx }) => idx));
const maxIndex = Math.max(-1, ...journalIndices);
const envExamples = files.filter((path) => /^\.env(?:\.[\w-]+)*\.example$/.test(path));
const envKeys = (path) => [...new Set([...read(path).matchAll(/^\s*(?:#\s*)?([A-Z][A-Z0-9_]*)\s*=/gm)]
  .map((match) => match[1]))].sort();
const envSchemaPath = 'src/_config/env.schema.ts';
const envSchemaKeys = [...new Set([...read(envSchemaPath).matchAll(/^\s+([A-Z][A-Z0-9_]*)\s*:/gm)]
  .map((match) => match[1]))].sort();
const report = {
  formatVersion: 1,
  commit: git('rev-parse', 'HEAD'),
  dirtyTrackedFiles: git('status', '--porcelain', '--untracked-files=no') !== '',
  runtime: { node: process.version, pnpm: execFileSync(pnpm, ['--version'], { cwd: root, encoding: 'utf8' }).trim(), platform: process.platform, arch: process.arch },
  dependencies: { engines: pkg.engines, packageManager: pkg.packageManager, dependencies: direct('dependencies'), devDependencies: direct('devDependencies'), overrides: pkg.pnpm?.overrides ?? {}, lockfileSha256: hash('pnpm-lock.yaml') },
  api: { kind: 'static NestJS decorator inventory (not resolved OpenAPI)', controllerCount: controllers.length, methodCount: controllers.reduce((count, controller) => count + controller.methods.length, 0), controllers },
  database: {
    dialect: journal.dialect, journalVersion: journal.version, journalEntries: journal.entries,
    missingJournalSql: journalSql.filter((path) => !files.includes(path)),
    unjournaledSql: sqlFiles.filter((path) => !journalSql.includes(path)),
    duplicateJournalIndices: journal.entries.length - journalIndices.size,
    missingJournalIndices: Array.from({ length: maxIndex + 1 }, (_, i) => i).filter((i) => !journalIndices.has(i)),
    migrationHashes: hashes(files.filter((path) => path.startsWith(migrationRoot))),
    schemaHashes: hashes(files.filter((path) => path.startsWith('src/_db/drizzle/schema/'))),
  },
  environment: {
    exampleKeys: Object.fromEntries(envExamples.map((path) => [path, envKeys(path)])),
    schemaKeyCandidates: envSchemaKeys,
    schemaKeysAbsentFromPrimaryExample: envSchemaKeys.filter((key) => !envKeys('.env.example').includes(key)),
  },
  tests: files.filter((path) => /(?:\.spec|\.test|\.e2e-spec)\.ts$/.test(path)),
  sourceHashes: hashes(sourcePaths),
  configHashes: hashes(files.filter((path) => /^(?:package\.json|pnpm-lock\.yaml|tsconfig.*\.json|nest-cli\.json|drizzle\.config\.ts|eslint\.config\.mjs|Dockerfile|docker-compose.*\.yml|tests\/jest-e2e\.json)$/.test(path))),
};
process.stdout.write(JSON.stringify(report, null, 2) + '\n');
