# Site server (Express + Prisma, TypeScript).
# Expects: `npm run build` compiles to dist/ with dist/index.js as entry point,
# the Prisma schema in prisma/schema.prisma, and a GET /health route.

FROM node:24-alpine AS base
# Prisma needs OpenSSL on Alpine.
RUN apk add --no-cache openssl
WORKDIR /app

# Full install (TypeScript, Prisma CLI). Also used by the `migrate` service.
FROM base AS build
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npx prisma generate && npm run build

# Drop dev dependencies, keep the generated Prisma client.
FROM build AS prod-deps
RUN npm prune --omit=dev

FROM base AS runner
ENV NODE_ENV=production \
    PORT=4000
COPY --from=prod-deps --chown=node:node /app/package.json ./
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=prod-deps --chown=node:node /app/prisma ./prisma
COPY --from=prod-deps --chown=node:node /app/dist ./dist
USER node
EXPOSE 4000
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=5 \
  CMD wget -qO- http://127.0.0.1:4000/health || exit 1
CMD ["node", "dist/index.js"]
