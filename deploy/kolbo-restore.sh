#!/bin/sh
# Inside the container: kolbo-restore [timestamp]
#   kolbo-restore                         latest backup
#   kolbo-restore 2027-01-05T16:00:00Z    the database as it was at that moment (UTC; Israel is UTC+2/+3)
# Downloads the Litestream backup to <DB_PATH>.restore. Nothing changes until the app restarts:
# on start, the entrypoint swaps it in and keeps the previous files in <data dir>/before-restore-<time>/.
set -eu
if [ "$(id -u)" = 0 ]; then exec su-exec node "$0" "$@"; fi
: "${DB_PATH:?DB_PATH must be set}"
: "${LITESTREAM_BUCKET:?LITESTREAM_BUCKET is not set, so there are no Litestream backups to restore from}"

out="$DB_PATH.restore"
rm -f "$out"
if [ $# -gt 0 ]; then
  litestream restore -config "${LITESTREAM_CONFIG:-/etc/litestream.yml}" -o "$out" -timestamp "$1" "$DB_PATH"
else
  litestream restore -config "${LITESTREAM_CONFIG:-/etc/litestream.yml}" -o "$out" "$DB_PATH"
fi
echo "Backup downloaded to $out."
echo "Restart the app to put it live: fly apps restart <app> (Fly) or docker compose restart (Docker)."
