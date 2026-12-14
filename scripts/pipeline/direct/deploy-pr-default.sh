#!/usr/bin/env bash
set -euo pipefail

case "${PR_NUMBER:-}" in
  ''|*[!0-9]*) echo "::error::A numeric PR number is required." >&2; exit 1 ;;
esac
if [ "${EVENT_NAME:-}" != "pull_request" ] ||
   [ "${INSTANCE_ID:-}" != "pr${PR_NUMBER}" ] ||
   [ "${AZURE_RESOURCE_GROUP:-}" != "rg-gamevault-pr${PR_NUMBER}" ] ||
   [ "${STATIC_WEB_APP:-}" != "swa-gamevault-prod-pr${PR_NUMBER}" ]; then
  echo "::error::Refusing to deploy outside the isolated PR instance." >&2
  exit 1
fi

: "${STATIC_WEB_APP_DEFAULT_HOSTNAME:?Default hostname is required}"
: "${SWA_CLI_DEPLOYMENT_TOKEN:?Deployment token is required}"
actual_hostname=$(az staticwebapp show --name "$STATIC_WEB_APP" \
  --resource-group "$AZURE_RESOURCE_GROUP" --query defaultHostname -o tsv)
if [ "$actual_hostname" != "$STATIC_WEB_APP_DEFAULT_HOSTNAME" ]; then
  echo "::error::Static Web App hostname does not match the deployment target." >&2
  exit 1
fi

npx --yes @azure/static-web-apps-cli@2.1.0 deploy ./dist --env production

environment=$(az staticwebapp environment show --name "$STATIC_WEB_APP" \
  --resource-group "$AZURE_RESOURCE_GROUP" --environment-name default -o json)
if ! echo "$environment" | jq -e --arg hostname "$STATIC_WEB_APP_DEFAULT_HOSTNAME" \
  '.hostname == $hostname and .status == "Ready"' >/dev/null; then
  echo "::error::The PR app's default environment is not ready at the expected hostname." >&2
  exit 1
fi
echo "deployedUrl=https://${STATIC_WEB_APP_DEFAULT_HOSTNAME}" >> "$GITHUB_OUTPUT"
