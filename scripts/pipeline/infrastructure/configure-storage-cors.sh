#!/usr/bin/env bash
set -e

echo "🌐 Configuring CORS for Table Service..."
echo "Storage Account: $STORAGE_ACCOUNT"
echo "Allowed Origin: $WEB_APP_URL"

./scripts/cors-add-origin.sh \
  --storage-account-name "$STORAGE_ACCOUNT" \
  --resource-group "$AZURE_RESOURCE_GROUP" \
  --origin "$WEB_APP_URL"

echo "✅ CORS configured successfully"
