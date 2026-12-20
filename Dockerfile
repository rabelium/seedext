FROM node:24-bookworm-slim AS build
WORKDIR /workspace
RUN apt-get update && apt-get install -y --no-install-recommends git openssh-client ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && npm install --global pnpm@12.23.0
# GitHub host key from https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/githubs-ssh-key-fingerprints
RUN echo 'github.com ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl' > /etc/ssh/ssh_known_hosts
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# Both install and deploy resolve Git dependencies. Forward the agent only to Git.
RUN --mount=type=ssh,required=true git clone --bare --single-branch --branch packages \
    git@github.com:rabelium/nest-cqrs.git /opt/nest-cqrs.git \
    && git config --global url."file:///opt/nest-cqrs.git".insteadOf https://github.com/rabelium/nest-cqrs.git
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
