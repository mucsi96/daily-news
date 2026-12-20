#!/bin/bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
POD_NAME="daily-news-test"
# The pod's addresses, for the test suite, pod_down.sh and CI.
POD_ENV="$PROJECT_DIR/test/.pod.env"
BASE_URL="http://localhost:8150"
MAX_WAIT=120

# The pod's hostPath volumes are relative to the project root.
cd "$PROJECT_DIR"

if [ "${SKIP_BUILD:-}" = "1" ]; then
  echo "Skipping image build (SKIP_BUILD=1)..."
else
  echo "Building the images and the client..."
  podman build -t localhost/daily-news-server:test "$PROJECT_DIR/server" &
  SERVER_BUILD=$!
  podman build -t localhost/daily-news-mock-openai:test "$PROJECT_DIR/test/mock_openai" &
  MOCK_OPENAI_BUILD=$!
  (cd "$PROJECT_DIR/client" && npm run build)
  wait "$SERVER_BUILD"
  wait "$MOCK_OPENAI_BUILD"
fi

echo "Cleaning up existing pod..."
podman kube down "$PROJECT_DIR/test/test-pod.yaml" 2>/dev/null || true
rm -f "$POD_ENV"

echo "Starting pod..."
podman kube play "$PROJECT_DIR/test/test-pod.yaml"

# Written before the health checks, so CI can collect the logs of a pod that never got healthy.
cat > "$POD_ENV" <<EOF
POD_NAME=$POD_NAME
BASE_URL=$BASE_URL
DB_PORT=8152
OIDC_URL=http://localhost:8153
OPENAI_URL=http://localhost:8154
EOF

container_state() {
  podman inspect "$1" \
    --format 'status={{.State.Status}} exit={{.State.ExitCode}} error={{.State.Error}}' \
    2>&1 || true
}

CONTAINERS=$(podman pod inspect "$POD_NAME" --format '{{range .Containers}}{{.Name}} {{end}}')

dump_logs() {
  for c in $CONTAINERS; do
    echo "$c" | grep -q "infra" && continue
    echo "=== $c === $(container_state "$c")"
    podman logs "$c" 2>&1 | tail -20
  done
}

echo "Waiting for all containers to become healthy..."
for container in $CONTAINERS; do
  echo "$container" | grep -q "infra" && continue
  echo "  Waiting for $container..."
  ELAPSED=0
  # Run the probe on demand: some Podman setups never schedule healthchecks,
  # so .State.Health.Status alone may never become "healthy".
  until podman healthcheck run "$container" > /dev/null 2>&1; do
    if [ "$(podman inspect "$container" --format '{{.State.Status}}' 2>/dev/null)" = "exited" ]; then
      echo "$container exited before becoming healthy: $(container_state "$container")"
      dump_logs
      exit 1
    fi
    if [ "$ELAPSED" -ge "$MAX_WAIT" ]; then
      echo "Timeout waiting for $container to become healthy: $(container_state "$container")"
      dump_logs
      exit 1
    fi
    sleep 2
    ELAPSED=$((ELAPSED + 2))
  done
  echo "  $container is healthy"
done

echo "All services are ready on $BASE_URL"
