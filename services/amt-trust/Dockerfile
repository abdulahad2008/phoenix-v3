FROM node:22-alpine AS builder
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate

COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY packages/ packages/
COPY services/amt-trust/ services/amt-trust/

RUN pnpm install --frozen-lockfile
RUN pnpm -F @phoenix/contracts build
RUN pnpm -F @phoenix/observability build
RUN pnpm -F @phoenix/trust build

# pnpm deploy creates flat node_modules with all deps resolved (no symlinks)
RUN pnpm -F @phoenix/trust deploy --prod /app/deploy

FROM node:22-alpine
WORKDIR /app
RUN addgroup -g 1001 -S nodejs && adduser -S phoenix -u 1001
COPY --from=builder /app/deploy ./
USER phoenix
EXPOSE 8085
ENV NODE_ENV=production PORT=8085
CMD ["node", "dist/index.js"]
