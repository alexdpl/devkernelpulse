FROM node:22-slim AS builder
WORKDIR /app
RUN npm install -g pnpm@12.3.4
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
ENV NODE_ENV=production
RUN pnpm build

FROM node:22-slim AS runner
WORKDIR /app
USER node
COPY --chown=node:node --from=builder /app/.output ./.output
ENV PORT=8080
ENV HOST=0.0.0.0
ENV NODE_ENV=production
ENV NODE_OPTIONS="--enable-source-maps --max-old-space-size=4096"
EXPOSE 8080
CMD ["node", ".output/server/index.mjs"]
