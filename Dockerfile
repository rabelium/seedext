FROM node:24-bookworm-slim AS build
WORKDIR /workspace
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && npm install --global pnpm@12.23.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY src/package.json src/
COPY src/presentation/api/package.json src/presentation/api/
COPY src/presentation/web/package.json src/presentation/web/
COPY src/core/application/package.json src/core/application/
COPY src/core/domain/package.json src/core/domain/
COPY src/infrastructure/package.json src/infrastructure/
RUN pnpm install --frozen-lockfile
COPY tsconfig*.json ./
COPY src/ src/
RUN pnpm build && pnpm --filter @seedext/setup deploy --prod /app

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
COPY --from=build --chown=node:node /app/ ./
ENV NODE_ENV=production PORT=3000
EXPOSE 3000
USER node
CMD ["node", "dist/main.js"]
