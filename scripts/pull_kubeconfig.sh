#!/bin/bash

set -euo pipefail

: "${AZURE_KEYVAULT_NAME:?Environment variable AZURE_KEYVAULT_NAME is required}"
NAMESPACE="${NAMESPACE:-daily-news}"
export KUBECONFIG="${KUBECONFIG:-.kube/config}"

mkdir -p "$(dirname "$KUBECONFIG")"

az keyvault secret show --vault-name "$AZURE_KEYVAULT_NAME" --name k8s-config --query value --output tsv > "$KUBECONFIG"

chmod 0600 "$KUBECONFIG"

kubectl config set-context --current --namespace="$NAMESPACE" > /dev/null
