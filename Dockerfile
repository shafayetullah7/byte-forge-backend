FROM node:22-alpine AS base

# Prepare the pinned package manager once, in a cache readable by runtime users.
ENV COREPACK_HOME=/opt/corepack
RUN corepack enable && corepack prepare pnpm@10.24.0 --activate \
    && chmod -R a+rX /opt/corepack

WORKDIR /app

COPY package.json pnpm-lock.yaml ./

FROM base AS development

RUN pnpm install --frozen-lockfile

COPY --chown=node:node . .
RUN chown node:node /app
USER node

CMD ["pnpm", "run", "start:dev"]

FROM base AS builder

RUN pnpm install --frozen-lockfile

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

CMD ["pnpm", "run", "start:prod"]
