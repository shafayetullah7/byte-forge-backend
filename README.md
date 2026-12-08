# Byte Forge backend

Plant and nursery marketplace API under the Aponika ecosystem. NestJS, PostgreSQL and Drizzle ORM. User identity uses Aponika Auth (OIDC); marketplace admin authentication is local.

## Local development

Use Node 26.14.0 and pnpm 12.27.0 (pinned in .nvmrc and package.json). Install with `nvm install && nvm use`, then `npm install --global --allow-scripts=pnpm pnpm@12.27.0`. Docker Compose v2 is required for the Compose overrides.

```bash
pnpm install --frozen-lockfile
cp .env.example .env.development
# Replace the placeholders in .env.development.
APP_UID="$(id -u)" APP_GID="$(id -g)" pnpm docker:dev
pnpm db:migrate:docker
```

Run the migration from another terminal while the development container is running. Build before invoking the compiled legacy seed (`pnpm build && pnpm db:seed` for a host-run setup); Docker users can build inside the running development container before `pnpm db:seed:docker`. For an isolated local test stack, copy `.env.test.example` to `.env.test`, replace the test-only secrets, and run `pnpm docker:test` after stopping the marked development stack. The example uses API port 3305, PostgreSQL host port 55432, a separate Compose project and test database; register the test OIDC client in a disposable issuer before exercising authentication. It contains no real external provider credentials. `pnpm docker:test` retains the existing Compose lifecycle behavior and is not the canonical test runner. Use `pnpm test:unit`, `pnpm test:integration` or CI for automated tests. Compose shell variables override env-file interpolation; unset conflicting `COMPOSE_PROJECT_NAME`, database and port variables before switching environments.

Database container commands (`pnpm db:migrate:docker`, `pnpm db:studio:docker`, `pnpm db:seed:docker`) and `pnpm docker:logs` use the active Compose environment marker, then NODE_ENV, then development. Invalid or empty markers fail rather than guessing. `pnpm docker:logs:prod` explicitly selects production. Check the selected environment before running database mutations; these commands do not migrate or seed automatically on startup.

Lifecycle commands keep their existing names: `pnpm docker:dev`, `pnpm docker:test`, `pnpm docker:prod`, their `:build` variants, `pnpm docker:down`, `pnpm docker:test:down` and `pnpm docker:prod:down`. Stop the marked environment before starting a different one. The marker is shared within the checkout, even if environment files specify different Compose project names. A failed or interrupted start retains its marker because containers may still exist. A successful matching shutdown removes it. A build does not change it. Do not use the marker as proof of container health or as a substitute for inspecting Docker if starting services manually.

**Destructive development reset:** `CONFIRM_DEVELOPMENT_PURGE=1 pnpm docker:purge` removes the resolved development database volume and local images. It does not delete every named or anonymous Compose volume. It requires the development marker and refuses test/production markers. Back up any needed development data first; never use this command against a shared production Compose project. Inspect the actual Compose project before confirming.

The example API port is 3005; the storefront is 3000 and Aponika Auth issuer is 3010. For a host-run API, set DB_HOST=localhost and DB_PORT to the local published PostgreSQL port, then use pnpm start:dev. For Docker development, use DB_HOST=db and DB_PORT=5432. Auth must be available for OIDC flows. External integrations require your own credentials; placeholders are not operational credentials.

Docker development uses the host UID/GID (default 1000:1000); export APP_UID and APP_GID for non-default identities. If an earlier root-run container created root-owned dist files, stop the development container and, from the repository root, repair only the affected generated directories, e.g. `sudo chown -R "$(id -u):$(id -g)" dist` if dist exists. Do not recursively change ownership of the entire repository or database volumes.

## Checks

```bash
pnpm lint
pnpm typecheck
pnpm exec tsc6 --noEmit
pnpm test --runInBand
pnpm test:e2e --runInBand
node --test scripts/compare-openapi-contract.test.mjs scripts/compose-command.test.mjs
node scripts/verify-module-graph.mjs
node scripts/verify-lint-boundaries.mjs
pnpm build
```

The end-to-end Jest suite verifies the isolated HTTP health contract; CI additionally runs full application HTTP smoke, disposable PostgreSQL integration and migration checks, production-image tests, and dependency gates. See [testing and validation](docs/testing-and-validation.md) and [modernization verification](docs/modernization-verification.md) for scope and outstanding work.

## Production image (local build only)

Copy .env.production.example to .env.production and replace placeholders when configuring an actual environment. A staging instance, if needed later, uses the production runtime mode with separate values, project name and database. NODE_ENV=staging is not supported.

```bash
pnpm docker:prod:build
```

The production container runs as the image's non-root node user, has no host source bind mount, and PostgreSQL has no published host port. Database access is through the Compose network. Set PORT to the container listener and APP_EXTERNAL_PORT to the published host port. GET /health is liveness; GET /health/ready checks database connectivity. Production migrations are an explicit operator step. The legacy master seed and default-admin seed are development/test only; do not use them to provision production. They contain fixture-oriented behavior, including default admin credentials and language reconciliation. Production provisioning requires a separate reviewed procedure. No automated deployment is configured in this branch. Do not start production services or apply production migrations as part of modernization. Contabo deployment and centralized observability are deferred.

## Documentation

Start with the [documentation index](docs/README.md) for current guidance, historical records and release evidence.

- [Architecture](docs/architecture.md)
- [API conventions](docs/api-contract-conventions.md)
- [Modernization baseline (historical)](docs/modernization-baseline.md)
- [Release readiness](docs/release-readiness.md) and [historical modernization verification](docs/modernization-verification.md)
- [Architecture modernization](docs/modernization-architecture.md)
- [Security and compatibility changes](docs/modernization-security.md)
- [Historical OpenAPI baseline provenance](scripts/baselines/README.md)
