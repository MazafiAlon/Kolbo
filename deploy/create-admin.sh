#!/bin/sh
# Inside the container: create-admin <email> <password> ["Full name"]
# Runs as the app's "node" user, so any database files it creates stay writable by the app.
set -eu
if [ "$(id -u)" = 0 ]; then exec su-exec node "$0" "$@"; fi
cd /app
exec node --disable-warning=ExperimentalWarning scripts/create-admin.js "$@"
