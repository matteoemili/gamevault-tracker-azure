#!/usr/bin/env bash
set -e

. "$(dirname "$0")/../../lib/production.sh"

if [ "${PERSISTENT_PRODUCTION:-false}" = "true" ]; then
  if [ "${AZURE_RESOURCE_GROUP:-}" != "$PRODUCTION_RESOURCE_GROUP" ]; then
    echo "::error::Unexpected production resource group."
    exit 1
  fi
  echo "Using the existing production resource group without modifying it."
  exit 0
fi

if [ "$(printf '%s' "${AZURE_RESOURCE_GROUP:-}" | tr '[:upper:]' '[:lower:]')" = "$PRODUCTION_RESOURCE_GROUP" ]; then
  echo "::error::Refusing to modify the production resource group for a disposable deployment."
  exit 1
fi

echo "📦 Creating resource group: $AZURE_RESOURCE_GROUP"
az group create \
  --name "$AZURE_RESOURCE_GROUP" \
  --location "$AZURE_LOCATION" \
  --tags \
    application="GameVault Tracker" \
    environment="$DEPLOYMENT_ENVIRONMENT" \
    managedBy="GitHub Actions" \
    instanceId="$INSTANCE_ID"
echo "✅ Resource group created"
