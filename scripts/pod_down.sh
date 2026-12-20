#!/bin/bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
POD_ENV="$PROJECT_DIR/test/.pod.env"

echo "Stopping pod..."
# pod_up.sh rendered it with this checkout's pod name, so other checkouts' pods keep running.
if [ -f "$PROJECT_DIR/test/.pod.yaml" ]; then
  podman kube down "$PROJECT_DIR/test/.pod.yaml" > /dev/null 2>&1 || true
fi
# A stale address would fail with a refused connection instead of the start hint.
rm -f "$POD_ENV"

echo "Pod stopped and cleaned up."
