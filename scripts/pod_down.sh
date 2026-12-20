#!/bin/bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
POD_ENV="$PROJECT_DIR/test/.pod.env"

echo "Stopping pod..."
if [ -f "$POD_ENV" ]; then
  . "$POD_ENV"
  podman pod rm -f "$POD_NAME" > /dev/null 2>&1 || true
fi
# A stale address would fail with a refused connection instead of the start hint.
rm -f "$POD_ENV"

echo "Pod stopped and cleaned up."
