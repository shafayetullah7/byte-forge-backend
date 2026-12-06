FROM node:26.14.0-alpine AS base

# Install the pinned native pnpm release without Corepack.
RUN npm install --global --allow-scripts=pnpm pnpm@12.27.0 && pnpm --version

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./

FROM base AS full-dependencies

RUN pnpm install --frozen-lockfile

FROM full-dependencies AS development

COPY --chown=node:node . .
RUN chown node:node /app
USER node

CMD ["pnpm", "run", "start:dev"]

FROM full-dependencies AS builder

COPY . .

RUN pnpm run build

FROM base AS production

RUN pnpm install --frozen-lockfile --prod

COPY --chown=node:node --from=builder /app/dist ./dist
COPY --chown=node:node --from=builder /app/drizzle.config.ts ./drizzle.config.ts
COPY --chown=node:node --from=builder /app/src/_db/drizzle/migrations ./src/_db/drizzle/migrations
COPY --chown=node:node --from=builder /app/src/_db/drizzle/schema ./src/_db/drizzle/schema
RUN chown node:node /app
USER node

CMD ["node", "dist/main.js"]
