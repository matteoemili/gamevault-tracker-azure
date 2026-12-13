#!/usr/bin/env bash
set -euo pipefail

. "$(dirname "$0")/../../lib/production.sh"

if [ "${INSTANCE_ID:-}" != "$PRODUCTION_INSTANCE_ID" ] ||
   [ "${AZURE_RESOURCE_GROUP:-}" != "$PRODUCTION_RESOURCE_GROUP" ]; then
  echo "::error::Production instance or resource group does not match the pinned target."
  exit 1
fi

apps=$(az staticwebapp list --resource-group "$PRODUCTION_RESOURCE_GROUP" -o json)
app_name=$(echo "$apps" | jq -er --arg host "$PRODUCTION_HOSTNAME" \
  '[.[] | select(.defaultHostname == $host) | .name] | if length == 1 and (.[0] | type == "string" and length > 0) then .[0] else error("Expected exactly one Static Web App with the pinned hostname") end')

accounts=$(az storage account list --resource-group "$PRODUCTION_RESOURCE_GROUP" -o json)
storage_account=$(echo "$accounts" | jq -er \
  '[.[].name] | if length == 1 and (.[0] | type == "string" and length > 0) then .[0] else error("Expected exactly one production storage account") end')

for table in games categories; do
  exists=$(az storage table exists --account-name "$storage_account" --name "$table" --auth-mode key --query exists -o tsv)
  if [ "$(printf '%s' "$exists" | tr '[:upper:]' '[:lower:]')" != "true" ]; then
    echo "::error::Production table '$table' was not found."
    exit 1
  fi
done

{
  echo "instanceId=$PRODUCTION_INSTANCE_ID"
  echo "storageAccountName=$storage_account"
  echo "staticWebAppName=$app_name"
  echo "staticWebAppDefaultHostname=$PRODUCTION_HOSTNAME"
  echo "staticWebAppUrl=https://$PRODUCTION_HOSTNAME"
  echo "gamesTableName=games"
  echo "categoriesTableName=categories"
} >> "$GITHUB_OUTPUT"

echo "Verified the existing production app and storage in $PRODUCTION_RESOURCE_GROUP."
