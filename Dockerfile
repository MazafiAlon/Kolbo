# Production image. node:sqlite is built into Node 22, so there is nothing to compile.
FROM litestream/litestream:0.3.13 AS litestream

FROM node:22-alpine

ENV NODE_ENV=production \
    PORT=3000 \
    DB_PATH=/data/kolbo.db \
    TZ=Asia/Jerusalem \
    LITESTREAM_PATH=kolbo \
    LITESTREAM_REGION=auto \
    LITESTREAM_ENDPOINT=

# su-exec drops root after the entrypoint fixes the volume's ownership.
RUN apk add --no-cache su-exec

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Optional continuous backups (enabled by LITESTREAM_BUCKET, see docs/DEPLOYMENT.md).
COPY --from=litestream /usr/local/bin/litestream /usr/local/bin/litestream
COPY deploy/litestream.yml /etc/litestream.yml
COPY deploy/kolbo-entrypoint.sh /usr/local/bin/kolbo-entrypoint
COPY deploy/create-admin.sh /usr/local/bin/create-admin
COPY deploy/kolbo-restore.sh /usr/local/bin/kolbo-restore
RUN chmod 755 /usr/local/bin/kolbo-entrypoint /usr/local/bin/create-admin /usr/local/bin/kolbo-restore

COPY src ./src
COPY scripts ./scripts

# The database lives on a volume. The entrypoint starts as root only to chown it, then runs as "node".
RUN mkdir -p /data && chown node:node /data
VOLUME ["/data"]

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s \
  CMD wget -qO- "http://127.0.0.1:${PORT}/healthz" >/dev/null || exit 1

ENTRYPOINT ["kolbo-entrypoint"]
CMD ["node", "--disable-warning=ExperimentalWarning", "src/backend/server.js"]
