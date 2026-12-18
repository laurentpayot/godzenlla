#!/usr/bin/env bash
# Start the Karesansui Garden server on the local network.
#   ./start.sh [port]
set -euo pipefail
cd "$(dirname "$0")"
PORT="${1:-${PORT:-8080}}"
exec node server.mjs "$PORT"
