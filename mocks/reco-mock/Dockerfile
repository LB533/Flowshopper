# The recommendation API mock (CONTRACT.md § 8). Runs the TypeScript sources directly: Node 24
# strips the types, so there is no build step.
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY src ./src
USER node
EXPOSE 8000
# The provided CSV files are mounted here (docker-compose.yml).
ENV DATA_DIR=/data PORT=8000
HEALTHCHECK --interval=5s --timeout=3s --retries=10 \
  CMD wget -qO- http://127.0.0.1:8000/health >/dev/null || exit 1
CMD ["node", "src/server.ts"]
