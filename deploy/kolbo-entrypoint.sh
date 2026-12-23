#!/bin/sh
# Container entrypoint.
#  1. As root: make the database folder writable by the "node" user, then re-run this script as "node".
#     Hosting-platform volumes (Fly.io and others) are mounted owned by root.
#  2. If `kolbo-restore` left a <DB_PATH>.restore file: swap it in (the old files are kept aside).
#  3. If LITESTREAM_BUCKET is set: restore the latest backup when the volume is empty, then run the app
#     under Litestream, which copies every database change to S3-compatible storage within seconds.
#     Otherwise: run the app directly.
set -eu

: "${DB_PATH:?DB_PATH must be set}"
data_dir="$(dirname "$DB_PATH")"

if [ "$(id -u)" = 0 ]; then
  mkdir -p "$data_dir"
  chown -R node:node "$data_dir"
  exec su-exec node "$0" "$@"
fi

# A database prepared by `kolbo-restore` replaces the current one. The current files are kept aside.
if [ -f "$DB_PATH.restore" ]; then
  keep="$data_dir/before-restore-$(date +%Y%m%d-%H%M%S)"
  mkdir -p "$keep"
  for f in "$DB_PATH" "$DB_PATH-wal" "$DB_PATH-shm"; do
    if [ -e "$f" ]; then mv "$f" "$keep/"; fi
  done
  rm -rf "$data_dir/.$(basename "$DB_PATH")-litestream" # Litestream's tracking state for the old file
  rm -f "$DB_PATH.restore.tmp-wal" "$DB_PATH.restore.tmp-shm" # left behind by `litestream restore`
  mv "$DB_PATH.restore" "$DB_PATH"
  echo "Database replaced by the restored copy. Previous files: $keep"
fi

if [ -n "${LITESTREAM_BUCKET:-}" ]; then
  config="${LITESTREAM_CONFIG:-/etc/litestream.yml}"

  litestream restore -config "$config" -if-db-not-exists -if-replica-exists "$DB_PATH"
  # -exec takes one string: fine for our CMD, which has no arguments containing spaces.
  exec litestream replicate -config "$config" -exec "$*"
fi

exec "$@"
