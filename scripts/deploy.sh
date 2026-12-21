#!/bin/bash

set -euo pipefail

: "${AZURE_KEYVAULT_NAME:?Environment variable AZURE_KEYVAULT_NAME is required}"
: "${SERVER_IMAGE:?Set the versioned server image to deploy}"
if [[ ! "$SERVER_IMAGE" =~ ^ghcr\.io/.+(:[1-9][0-9]*|@sha256:[a-f0-9]{64})$ ]]; then
    printf '%s\n' 'SERVER_IMAGE must use GHCR with a release version or sha256 digest.' >&2
    exit 1
fi

# Must match the names the platform infrastructure created for this app.
NAMESPACE=daily-news
SERVER_RELEASE_NAME=daily-news-server
CLIENT_RELEASE_NAME=daily-news-client
SERVICE_ACCOUNT_NAME=daily-news-api-workload-identity

AZURE_KEYVAULT_ENDPOINT="https://${AZURE_KEYVAULT_NAME}.vault.azure.net/"

# The server reads its OpenAI key from Key Vault (openai-api-key); the model is
# set in the server's code (config.rs).
OPENAI_BASE_URL=https://api.openai.com
# The morning edition is made at this time, Zurich time (HH:MM, or manual).
EDITION_SCHEDULE=05:00

# Keep the kubeconfig in RAM and delete it on exit.
KUBECONFIG=$(mktemp /dev/shm/kubeconfig.XXXXXX)
export KUBECONFIG
trap 'rm -f "$KUBECONFIG"' EXIT

NAMESPACE=$NAMESPACE "$(dirname "$0")/pull_kubeconfig.sh"

secret() {
    az keyvault secret show --vault-name "$AZURE_KEYVAULT_NAME" --name "$1" --query value -o tsv
}

HOSTNAME=$(secret hostname)
API_CLIENT_ID=$(secret api-client-id)
AUTH_CONFIG=$(secret forward-auth-config)
AUTH_RELEASE=$(jq -er '.release_name | select(type == "string" and length > 0)' <<<"$AUTH_CONFIG")
PROXY_AUTH=$(jq -ce '.auth | select(.proxyService | type == "string" and length > 0) | select(.proxyPort | type == "number") | select(.mode == "api-token")' <<<"$AUTH_CONFIG")
CLIENT_STORAGE_CONFIG=$(secret client-storage-config)
CLIENT_ORIGIN=$(jq -er '.hostname | select(test("^[a-z0-9.-]+\\.web\\.core\\.windows\\.net$"))' <<<"$CLIENT_STORAGE_CONFIG")

echo "Updating Helm repositories..."
helm repo add mucsi96 https://mucsi96.github.io/k8s-helm-charts --force-update

# Look versions up in https://mucsi96.github.io/k8s-helm-charts/index.yaml.
serverChartVersion=7.0.0
staticClientAppChartVersion=5.0.0

helm status "$AUTH_RELEASE" --namespace "$NAMESPACE" >/dev/null
helm show chart mucsi96/rust-app --version "$serverChartVersion" >/dev/null
helm show chart mucsi96/static-client-app --version "$staticClientAppChartVersion" >/dev/null

echo "Deploying server: $SERVER_IMAGE using rust-app chart $serverChartVersion"

# Memory is sized from the server image measured in the test pod with cgroup
# memory.current/peak (2026-12-20): about 3Mi idle after startup and
# migrations, and a peak of 14Mi while serving 5,000 reads of a full edition
# with 20 concurrent clients. The 16Mi request covers that; the 128Mi limit
# leaves room for the database pool, the OIDC key cache and the OpenAI calls
# that edition generation adds later. CPU keeps the chart's 10m request and no
# limit, so startup is never throttled. The limit is left out rather than set
# to `null`: Helm 4 renders `cpu: null`, which server-side apply reads as 0.
helm upgrade "$SERVER_RELEASE_NAME" mucsi96/rust-app \
    --install \
    --reset-values \
    --namespace "$NAMESPACE" \
    --version "$serverChartVersion" \
    --set-string image="$SERVER_IMAGE" \
    --set host="$HOSTNAME" \
    --set basePath=/api \
    --set-json auth="$PROXY_AUTH" \
    --set clientId="$API_CLIENT_ID" \
    --set serviceAccountName="$SERVICE_ACCOUNT_NAME" \
    --set env.AZURE_KEYVAULT_ENDPOINT="$AZURE_KEYVAULT_ENDPOINT" \
    --set env.OPENAI_BASE_URL="$OPENAI_BASE_URL" \
    --set-string env.EDITION_SCHEDULE="$EDITION_SCHEDULE" \
    --set resources.requests.memory=16Mi \
    --set resources.requests.cpu=10m \
    --set resources.limits.memory=128Mi \
    --wait

echo "Updating client gateway using static-client-app chart $staticClientAppChartVersion"

helm upgrade "$CLIENT_RELEASE_NAME" mucsi96/static-client-app \
    --install \
    --reset-values \
    --namespace "$NAMESPACE" \
    --version "$staticClientAppChartVersion" \
    --set-string staticOrigin="$CLIENT_ORIGIN" \
    --set host="$HOSTNAME" \
    --set-json auth="$PROXY_AUTH" \
    --wait
