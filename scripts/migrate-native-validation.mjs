// One-time, reviewable candidate generator. No writes until all unsupported
// DTO forms and runtime references have been reported. Run only on the pilot branch.
import ts from 'typescript';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';

const root = process.cwd();
const config = ts.readConfigFile('tsconfig.json', ts.sys.readFile);
assert.ok(!config.error, 'tsconfig must parse');
const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, root);
const program = ts.createProgram(parsed.fileNames, parsed.options);
const checker = program.getTypeChecker();
const files = program.getSourceFiles().filter((sf) =>
  !sf.isDeclarationFile && resolve(sf.fileName).startsWith(resolve('src') + '/'),
);
const bySymbol = new Map();
const plans = new Map();
const blockers = [];
const regressionTest = 'src/libs/schemas/__tests__/unit/http-dto-validation.spec.ts';
const filename = (sf) => relative(root, sf.fileName).replaceAll('\\', '/');
const walk = (node, visit) => {
  visit(node);
  ts.forEachChild(node, (child) => walk(child, visit));
};
const symbol = (node) => {
  const s = checker.getSymbolAtLocation(node);
  return s && s.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(s) : s;
};
const report = (sf, node, message) => blockers.push(
  filename(sf) + ':' + (sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1) + ': ' + message,
);
const plan = (sf) => {
  if (!plans.has(sf)) plans.set(sf, { edits: [], imports: new Map() });
  return plans.get(sf);
};
const edit = (sf, start, end, text) => plan(sf).edits.push({ start, end, text });
const isOldImport = (node) =>
  ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier) &&
  node.moduleSpecifier.text === 'nestjs-zod';

for (const sf of files) {
  const adapterImports = sf.statements.filter(isOldImport);
  const factoryImport = adapterImports.find((node) =>
    node.importClause?.namedBindings &&
    ts.isNamedImports(node.importClause.namedBindings) &&
    node.importClause.namedBindings.elements.some((el) =>
      (el.propertyName ?? el.name).text === 'createZodDto'),
  );
  if (!factoryImport) continue;
  let count = 0;
  for (const node of sf.statements) {
    if (!ts.isClassDeclaration(node) || !node.name) continue;
    const heritage = node.heritageClauses?.flatMap((clause) => [...clause.types]) ?? [];
    const factory = heritage.find((item) =>
      ts.isCallExpression(item.expression) &&
      item.expression.expression.getText(sf) === 'createZodDto',
    );
    if (!factory) continue;
    const call = factory.expression;
    if (node.members.length || heritage.length !== 1 || call.arguments.length !== 1 ||
      !node.modifiers?.some((mod) => mod.kind === ts.SyntaxKind.ExportKeyword) ||
      node.modifiers?.some((mod) => mod.kind === ts.SyntaxKind.DefaultKeyword)) {
      report(sf, node, 'nontrivial DTO class: ' + node.name.text);
      continue;
    }
    const name = node.name.text;
    const schemaName = name + 'Schema';
    if (sf.text.match(new RegExp('\\b' + schemaName + '\\b'))) {
      report(sf, node, 'schema export name already exists: ' + schemaName);
      continue;
    }
    const expression = call.arguments[0].getText(sf);
    const info = { sf, name, schemaName, node, expression };
    bySymbol.set(symbol(node.name), info);
    // Preserve the existing schema object and output type. This alias also works
    // with an imported schema or a schema expression without changing its rules.
    edit(sf, node.getStart(sf), node.getEnd(),
      'export const ' + schemaName + ' = ' + expression + ';\n' +
      'export type ' + name + " = import('zod').output<typeof " + schemaName + '>;',
    );
    count++;
  }
  if (!count) report(sf, factoryImport, 'no simple factory DTO found');
  edit(sf, factoryImport.getStart(sf), factoryImport.getEnd(), '');
}

const schemaReference = (sf, info) => {
  if (sf === info.sf) return info.schemaName;
  const p = plan(sf);
  const modulePath = '@/' + filename(info.sf).replace(/^src\//, '').replace(/\.ts$/, '');
  const name = info.schemaName;
  if (!p.imports.has(name)) {
    // An existing local binding would require a human-reviewed alias.
    if (new RegExp('\\b' + name + '\\b').test(sf.text)) {
      report(sf, sf, 'schema import collision: ' + name);
    }
    p.imports.set(name, modulePath);
  } else if (p.imports.get(name) !== modulePath) {
    report(sf, sf, 'duplicate schema name: ' + name);
  }
  return name;
};

let routes = 0;
let staticUses = 0;
for (const sf of files) {
  if (filename(sf) === regressionTest) continue;
  walk(sf, (node) => {
    if (ts.isParameter(node) && node.type && ts.isTypeReferenceNode(node.type)) {
      const info = bySymbol.get(symbol(node.type.typeName));
      const decorators = ts.canHaveDecorators(node) ? ts.getDecorators(node) ?? [] : [];
      if (info && decorators.length) {
        const relevant = decorators.filter((d) =>
          ts.isCallExpression(d.expression) &&
          /^(Body|Query|Param)$/.test(d.expression.expression.getText(sf)),
        );
        if (relevant.length !== 1) {
          report(sf, node, 'DTO parameter on unsupported decorator: ' + info.name);
          return;
        }
        const call = relevant[0].expression;
        const args = [...call.arguments];
        const schema = '{ schema: ' + schemaReference(sf, info) + ' }';
        if (args.length === 0) {
          edit(sf, call.getStart(sf), call.getEnd(),
            call.expression.getText(sf) + '(' + schema + ')');
          routes++;
        } else if (args.length === 1 && ts.isStringLiteral(args[0])) {
          edit(sf, call.getStart(sf), call.getEnd(),
            call.expression.getText(sf) + '(' + args[0].getText(sf) + ', ' + schema + ')');
          routes++;
        } else {
          report(sf, call, 'route has custom arguments/pipes: ' + info.name);
        }
      }
    }
    if (!ts.isIdentifier(node)) return;
    const info = bySymbol.get(symbol(node));
    if (!info) return;
    const p = node.parent;
    if (p === info.node || ts.isImportSpecifier(p) || ts.isExportSpecifier(p) ||
      ts.isTypeReferenceNode(p) || ts.isImportTypeNode(p)) return;
    if (ts.isPropertyAccessExpression(p) && p.expression === node) {
      if (p.name.text === 'schema' || p.name.text === 'create') {
        edit(sf, p.getStart(sf), p.getEnd(),
          schemaReference(sf, info) + (p.name.text === 'create' ? '.parse' : ''));
        staticUses++;
        return;
      }
    }
    if (filename(sf) === 'src/modules/inventory/controllers/seller-inventory.controller.ts' &&
      info.name === 'GetMovementsQueryDto' && ts.isPropertyAssignment(p) &&
      p.name.getText(sf) === 'type' && p.initializer === node &&
      ts.isObjectLiteralExpression(p.parent) && p.parent.properties.length === 1 &&
      ts.isCallExpression(p.parent.parent) &&
      p.parent.parent.expression.getText(sf) === 'ApiQuery' &&
      ts.isDecorator(p.parent.parent.parent)) {
      // Native Query schema metadata supplies this documentation. Keep the
      // actual pre-migration document as the comparison gate.
      const decorator = p.parent.parent.parent;
      edit(sf, decorator.getStart(sf), decorator.getEnd(), '');
      const apiQueryImport = sf.statements.filter(ts.isImportDeclaration)
        .find((imp) => imp.moduleSpecifier.getText(sf) === "'@nestjs/swagger'");
      const binding = apiQueryImport?.importClause?.namedBindings;
      const spec = binding && ts.isNamedImports(binding) &&
        binding.elements.find((el) => el.name.text === 'ApiQuery');
      if (!spec || (sf.text.match(/\bApiQuery\b/g) ?? []).length !== 2) {
        report(sf, node, 'unexpected ApiQuery imports or other usages');
        return;
      }
      const next = binding.elements[binding.elements.indexOf(spec) + 1];
      if (!next) {
        report(sf, node, 'unexpected final import specifier');
        return;
      }
      edit(sf, spec.getStart(sf), next.getStart(sf), '');
      return;
    }
    report(sf, node, 'runtime DTO reference requires review: ' + info.name + ' in ' + p.getText(sf).slice(0, 140));
  });
}

console.log(JSON.stringify({
  dtoClasses: bySymbol.size, routeParameters: routes, staticUses,
  affectedFiles: plans.size, blockers,
}, null, 2));
if (blockers.length) throw Error('Unsupported DTO usages; no source edits applied.');
assert.ok(bySymbol.size > 100 && routes > 100, 'unexpectedly small migration');
for (const [sf, p] of plans) {
  const edits = p.edits.slice().sort((a, b) => b.start - a.start || b.end - a.end);
  let text = sf.text;
  let boundary = text.length + 1;
  for (const e of edits) {
    assert.ok(e.end <= boundary, 'overlapping edits in ' + filename(sf));
    text = text.slice(0, e.start) + e.text + text.slice(e.end);
    boundary = e.start;
  }
  if (p.imports.size) {
    text = [...p.imports].map(([name, path]) =>
      "import { " + name + " } from '" + path + "';\n").join('') + text;
  }
  writeFileSync(sf.fileName, text);
}
function replace(path, before, after) {
  const old = readFileSync(path, 'utf8');
  assert.ok(old.includes(before), 'missing expected source in ' + path);
  writeFileSync(path, old.replace(before, after));
}
replace('src/modules/catalog/controllers/seller-plants.controller.ts',
  "description: 'Comma-separated tag UUIDs'",
  "description: 'Tag UUID array (repeat tagIds query key; maximum 10)'",
);
replace('src/app.module.ts', "import { ZodValidationPipe } from 'nestjs-zod';\n", '');
replace('src/app.module.ts', '    {\n      provide: APP_PIPE,\n      useClass: ZodValidationPipe,\n    },\n', '');
const filter = 'src/libs/exception-filters/all.exception.filter.ts';
replace(filter, "import { ZodError } from 'zod';\n", '');
replace(filter, "import { ZodValidationException } from 'nestjs-zod';\n", '');
replace(filter,
  '    // 1. Schema validation errors (native and legacy during migration)\n' +
  '    if (\n      exception instanceof SchemaValidationException ||\n      exception instanceof ZodValidationException\n    ) {\n' +
  '      const issues =\n        exception instanceof SchemaValidationException\n          ? exception.issues\n          : (exception.getZodError() as ZodError).issues;',
  '    // 1. Schema validation errors\n    if (exception instanceof SchemaValidationException) {\n      const issues = exception.issues;',
);
replace(filter,
  '    if (res instanceof ZodValidationException) {\n      validationErrors = this.formatSchemaIssues(\n        (res.getZodError() as ZodError).issues,\n        lang,\n      );',
  '    if (res instanceof SchemaValidationException) {\n      validationErrors = this.formatSchemaIssues(res.issues, lang);',
);
const test = readFileSync(regressionTest, 'utf8');
let migrated = test
  .replace("import { ZodValidationException, ZodValidationPipe } from 'nestjs-zod';\n", '')
  .replace('  LoginLocalAdminDto,\n', '')
  .replace('import { ListProductsQueryDto }', 'import { ListProductsQueryDtoSchema }')
  .replace('new ZodValidationPipe()', 'createNativeSchemaPipe()')
  .replace('metatype: LoginLocalAdminDto', 'schema: loginLocalAdminSchema')
  .replace('metatype: ListProductsQueryDto', 'schema: ListProductsQueryDtoSchema')
  .replaceAll('ZodValidationException', 'SchemaValidationException')
  .replace("      const zodError: unknown = error.getZodError();\n      expect(zodError).toBeInstanceOf(z.ZodError);\n      if (!(zodError instanceof z.ZodError)) throw error;\n      expect(zodError.issues", '      expect(error.issues');
const first = migrated.indexOf("describe('HTTP DTO validation contract'");
const last = migrated.indexOf("describe('Native Standard Schema validation pilot'");
assert.ok(first >= 0 && last > first, 'regression test sections');
let section = migrated.slice(first, last)
  .replace(/(\bit\('[^'\n]*', )\(\) => \{/g, '$1async () => {')
  .replaceAll('= pipe.transform(', '= await pipe.transform(')
  .replace('      pipe.transform({}, loginMetadata);', '      await pipe.transform({}, loginMetadata);')
  .replace("    expect(() => {\n      pipe.transform({ page: '0', limit: '101' }, queryMetadata);\n    }).toThrow(SchemaValidationException);",
    "    await expect(pipe.transform({ page: '0', limit: '101' }, queryMetadata)).rejects.toThrow(SchemaValidationException);");
migrated = migrated.slice(0, first) + section + migrated.slice(last);
writeFileSync(regressionTest, migrated);
for (const sf of files) {
  assert.ok(!/from ['"]nestjs-zod['"]/.test(readFileSync(sf.fileName, 'utf8')), 'legacy import remains: ' + filename(sf));
}
console.log('Candidate generated; dependency removal, formatting and checks follow.');
