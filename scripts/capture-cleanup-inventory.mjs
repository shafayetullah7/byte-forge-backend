// Read-only candidate inventory; no application bootstrap or database access.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import ts from 'typescript';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
const root = git('rev-parse', '--show-toplevel').trim();
const files = git('ls-files', '-z').split('\0').filter(p => p && existsSync(resolve(root, p))).sort();
const read = p => readFileSync(resolve(root, p), 'utf8');
const pkg = JSON.parse(read('package.json'));
const config = ts.readConfigFile(resolve(root, 'tsconfig.json'), ts.sys.readFile);
if (config.error) throw Error(ts.flattenDiagnosticMessageText(config.error.messageText, '\n'));
const options = ts.parseJsonConfigFileContent(config.config, ts.sys, root).options;
const cache = ts.createModuleResolutionCache(root, p => p, options);
const codeFiles = files.filter(p => /\.(?:[cm]?[jt]sx?)$/.test(p));
const codeSet = new Set(codeFiles);
const isTest = p => /(?:^tests\/|\/__tests__\/|\.(?:spec|test|e2e-spec)\.[jt]sx?$)/.test(p);
const incoming = new Map(), packages = new Map(), identifiers = new Map();
const namedExports = [], nonliteralImports = [], unresolvedLocalImports = [], sizes = [];
const add = (map, key, value) => {
  if (!map.has(key)) map.set(key, new Set());
  map.get(key).add(value);
};
function reference(path, specifier) {
  if (specifier.startsWith('.') || specifier.startsWith('@/')) {
    // Runtime regression scripts import compiled dist files; map those back to source.
    const absolute = resolve(root, path, '..', specifier);
    const relativePath = relative(root, absolute).split('\\').join('/');
    const sourcePath = relativePath.startsWith('dist/') ? 'src/' + relativePath.slice(5).replace(/\.js$/, '') : undefined;
    const sourceTarget = sourcePath && [sourcePath, sourcePath + '.ts', sourcePath + '/index.ts'].find(p => codeSet.has(p));
    if (sourceTarget) {
      add(incoming, sourceTarget, path);
      return;
    }
    const found = ts.resolveModuleName(specifier, resolve(root, path), options, ts.sys, cache).resolvedModule;
    const target = found && relative(root, found.resolvedFileName).split('\\').join('/');
    if (target && codeSet.has(target)) add(incoming, target, path);
    else if (!found) unresolvedLocalImports.push({ path, specifier });
  } else if (!specifier.startsWith('node:')) {
    const name = specifier.startsWith('@') ? specifier.split('/').slice(0, 2).join('/') : specifier.split('/')[0];
    add(packages, name, path);
  }
}
for (const path of codeFiles) {
  const content = read(path);
  sizes.push({ path, lines: content.split('\n').length });
  const source = ts.createSourceFile(path, content, ts.ScriptTarget.Latest, true);
  const recordExport = name => {
    if (name && ts.isIdentifier(name)) namedExports.push({ path, name: name.text });
  };
  for (const node of source.statements) {
    if (!node.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword) ||
        node.modifiers?.some(m => m.kind === ts.SyntaxKind.DefaultKeyword)) continue;
    if (ts.isVariableStatement(node)) {
      for (const declaration of node.declarationList.declarations) recordExport(declaration.name);
    } else recordExport(node.name);
  }
  function visit(node) {
    if (ts.isIdentifier(node)) add(identifiers, node.text, path);
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      if (node.moduleSpecifier && ts.isStringLiteralLike(node.moduleSpecifier)) reference(path, node.moduleSpecifier.text);
    } else if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
      const arg = node.moduleReference.expression;
      if (arg && ts.isStringLiteralLike(arg)) reference(path, arg.text);
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteralLike(node.argument.literal)) {
      reference(path, node.argument.literal.text);
    } else if (ts.isCallExpression(node)) {
      const target = node.expression;
      const loader = target.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(target) && target.text === 'require') ||
        (ts.isPropertyAccessExpression(target) && ts.isIdentifier(target.expression) &&
          target.expression.text === 'require' && target.name.text === 'resolve');
      if (loader) {
        const arg = node.arguments[0];
        if (arg && ts.isStringLiteralLike(arg)) reference(path, arg.text);
        else nonliteralImports.push({ path, line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1 });
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
}
// Exclude explicit runtime entrypoints, seed discovery and migration schemas.
const entrypoints = new Set(['src/main.ts', 'src/app.module.ts', 'src/_db/seeds/main.ts']);
const candidate = p => p.startsWith('src/') && !isTest(p) && !p.endsWith('.d.ts') &&
  !entrypoints.has(p) && !p.startsWith('src/_db/seeds/') && !p.startsWith('src/_db/drizzle/schema/');
const tooling = [
  ...Object.values(pkg.scripts ?? {}),
  ...files.filter(p => /^(?:Dockerfile|\.github\/.*\.ya?ml|docker-compose.*\.ya?ml|nest-cli\.json|tsconfig.*\.json|pnpm-workspace\.yaml|tests\/jest-e2e\.json)$/.test(p)).map(read),
].join('\n');
const dependencies = Object.entries({ ...pkg.dependencies, ...pkg.devDependencies }).map(([name, version]) => {
  const imports = [...(packages.get(name) ?? [])].sort();
  const manifestPath = resolve(root, 'node_modules', name, 'package.json');
  const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : {};
  const binaries = typeof manifest.bin === 'string' ? [name.split('/').at(-1)] : Object.keys(manifest.bin ?? {});
  // A textual mention is only a conservative reason not to auto-classify a package.
  const mentionedByTooling = [name, ...binaries].some(token => tooling.includes(token));
  return { name, version, section: Object.hasOwn(pkg.dependencies ?? {}, name) ? 'dependencies' : 'devDependencies',
    imports, binaries, mentionedByTooling, candidate: !imports.length && !mentionedByTooling };
});
// Resolve declaration ownership, including named imports through schema barrels.
// Inventory only: unresolved/namespace imports are explicit review candidates.
const schemaOwners = {
  user: 'user', admin: 'auth', session: 'auth', auth: 'auth',
  shop: 'shop', media: 'media', products: 'catalog', taxonomy: 'catalog',
  inventory: 'inventory', i18n: 'platform', cart: 'cart', order: 'order',
  payment: 'payment', shipping: 'order', review: 'review',
  location: 'location', subscription: 'subscription',
};
const moduleName = path => /^src\/modules\/([^/]+)\//.exec(path)?.[1] ?? null;
const schemaPrefix = 'src/_db/drizzle/schema/';
const repoPath = path => /^src\/modules\/[^/]+\/repositories\//.test(path);
const normalizePath = absolute => relative(root, absolute).split('\\').join('/');
const program = ts.createProgram({
  rootNames: codeFiles.filter(p => p.startsWith('src/') && /\.tsx?$/.test(p)).map(p => resolve(root, p)),
  options: { ...options, noEmit: true },
});
const checker = program.getTypeChecker();
const schemaImports = [], foreignRepositoryImports = [];
for (const path of codeFiles.filter(p => p.startsWith('src/') && !p.startsWith('src/_db/') && /\.tsx?$/.test(p))) {
  const source = program.getSourceFile(resolve(root, path));
  if (!source) continue;
  const importer = moduleName(path);
  for (const node of source.statements) {
    if (!ts.isImportDeclaration(node) || !ts.isStringLiteralLike(node.moduleSpecifier)) continue;
    const specifier = node.moduleSpecifier.text;
    const found = ts.resolveModuleName(specifier, resolve(root, path), options, ts.sys, cache).resolvedModule;
    if (!found) continue;
    const target = normalizePath(found.resolvedFileName);
    const clause = node.importClause;
    const bindings = clause?.namedBindings;
    const symbols = bindings && ts.isNamedImports(bindings)
      ? bindings.elements.map(element => ({
          name: element.propertyName?.text ?? element.name.text,
          local: element.name,
          explicitTypeOnly: clause.isTypeOnly || element.isTypeOnly,
        }))
      : [];
    if (clause?.name) symbols.push({ name: 'default', local: clause.name, explicitTypeOnly: clause.isTypeOnly });
    if (!symbols.length) symbols.push({ name: '*', local: null, explicitTypeOnly: clause?.isTypeOnly ?? false });
    for (const entry of symbols) {
      let symbol = entry.local && checker.getSymbolAtLocation(entry.local);
      if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
      const declarations = [...new Set((symbol?.declarations ?? []).map(d => normalizePath(d.getSourceFile().fileName)))];
      const targets = declarations.length ? declarations : [target];
      const typeOnly = entry.explicitTypeOnly || Boolean(symbol && !(symbol.flags & ts.SymbolFlags.Value));
      const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
      const record = { path, line, importer, specifier, name: entry.name, typeOnly, test: isTest(path) };
      const schemaTarget = targets.find(p => p.startsWith(schemaPrefix)) ?? (target.startsWith(schemaPrefix) ? target : null);
      if (schemaTarget) {
        const directory = schemaTarget.slice(schemaPrefix.length).split('/')[0];
        const owner = schemaOwners[directory] ?? null;
        const category = !owner || entry.name === '*' ? 'ownership-review'
          : importer !== owner ? 'foreign-schema'
          : !repoPath(path) ? 'own-schema-outside-repository' : 'own-repository-schema';
        schemaImports.push({ ...record, target: schemaTarget, owner, category });
      }
      const repositoryTarget = targets.find(repoPath) ?? (repoPath(target) ? target : null);
      if (repositoryTarget && moduleName(repositoryTarget) !== importer) {
        foreignRepositoryImports.push({ ...record, target: repositoryTarget, owner: moduleName(repositoryTarget) });
      }
    }
  }
}
const summarize = (entries, key) => entries.reduce((result, entry) => {
  const value = entry[key] ?? 'unknown';
  result[value] = (result[value] ?? 0) + 1;
  return result;
}, {});
const architecture = {
  schemaImports,
  foreignRepositoryImports,
  schemaSymbolsByCategory: summarize(schemaImports, 'category'),
  foreignRepositorySymbolsByImporter: summarize(foreignRepositoryImports, 'importer'),
  limitations: [
    'Counts imported symbols, not ESLint import-declaration warnings; includes test and type-only imports.',
    'Schema ownership follows declaration files and the explicit directory-to-module map; namespace and unresolved ownership require review.',
    'Static imports only. Does not prove the absence of raw SQL, dynamic dependencies, cross-domain joins, or runtime coupling.',
    'Foreign repository imports include shared infrastructure consumers; review each before changing the dependency.',
  ],
};

const report = {
  formatVersion: 1, commit: git('rev-parse', 'HEAD').trim(), trackedFiles: files.length, codeFiles: codeFiles.length,
  limitations: [
    'Static string imports and identifiers only; dynamic registration, reflection, peer dependencies and tooling entrypoints require manual review.',
    'Candidates are not proof of dead code. Re-export chains, namespace access and common identifier names can mask unused declarations.',
    'No environment values, database or external providers were accessed.',
  ],
  noStaticImporters: codeFiles.filter(p => candidate(p) && !incoming.get(p)?.size),
  testOnlyImporters: codeFiles.filter(p => candidate(p) && incoming.get(p)?.size && [...incoming.get(p)].every(isTest)),
  exportedNameOnlyInDeclaringFile: namedExports.filter(({ path, name }) => candidate(path) &&
    ![...(identifiers.get(name) ?? [])].some(other => other !== path)),
  nonliteralImports, unresolvedLocalImports, dependencies, architecture,
  largestSourceFiles: sizes.filter(x => candidate(x.path)).sort((a, b) => b.lines - a.lines || a.path.localeCompare(b.path)).slice(0, 30),
};
process.stdout.write(JSON.stringify(report, null, 2) + '\n');
