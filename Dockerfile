FROM node:22-alpine
RUN corepack enable
WORKDIR /app

# Install deps first so this layer is cached until a package.json changes
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/client/package.json apps/client/
COPY apps/server/package.json apps/server/
COPY packages/protocol/package.json packages/protocol/
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm --filter client build

ENV NODE_ENV=production \
    PORT=3000 \
    CLIENT_DIST=/app/apps/client/dist
EXPOSE 3000
USER node
WORKDIR /app/apps/server
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://localhost:3000/health || exit 1
CMD ["pnpm", "start"]
