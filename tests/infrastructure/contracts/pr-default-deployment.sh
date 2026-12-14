#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
cd "$ROOT"
TEST_DIR="$(mktemp -d)"
trap 'rm -f "$TEST_DIR/az" "$TEST_DIR/npx" "$TEST_DIR/calls" "$TEST_DIR/output"; rmdir "$TEST_DIR"' EXIT

cat > "$TEST_DIR/az" <<'EOF'
#!/usr/bin/env bash
echo "az $*" >> "$CALLS"
case "$1 $2 $3" in
  "staticwebapp show --name")
    if [ "${SCENARIO:-}" = wrong_hostname ]; then echo wrong.azurestaticapps.net; else echo app.azurestaticapps.net; fi
    ;;
  "staticwebapp environment show")
    if [ "${SCENARIO:-}" = not_ready ]; then
      echo '{"hostname":"app.azurestaticapps.net","status":"WaitingForDeployment"}'
    else
      echo '{"hostname":"app.azurestaticapps.net","status":"Ready"}'
    fi
    ;;
  *) exit 1 ;;
esac
EOF
cat > "$TEST_DIR/npx" <<'EOF'
#!/usr/bin/env bash
echo "npx $*" >> "$CALLS"
test "${SCENARIO:-}" != deploy_failure
EOF
chmod +x "$TEST_DIR/az" "$TEST_DIR/npx"
export PATH="$TEST_DIR:$PATH" CALLS="$TEST_DIR/calls" GITHUB_OUTPUT="$TEST_DIR/output"
export EVENT_NAME=pull_request PR_NUMBER=60 INSTANCE_ID=pr60
export AZURE_RESOURCE_GROUP=rg-gamevault-pr60 STATIC_WEB_APP=swa-gamevault-prod-pr60
export STATIC_WEB_APP_DEFAULT_HOSTNAME=app.azurestaticapps.net SWA_CLI_DEPLOYMENT_TOKEN=test-token

: > "$CALLS"
: > "$GITHUB_OUTPUT"
bash scripts/pipeline/direct/deploy-pr-default.sh
grep -Fxq 'npx --yes @azure/static-web-apps-cli@2.1.0 deploy ./dist --env production' "$CALLS"
grep -Fxq 'deployedUrl=https://app.azurestaticapps.net' "$GITHUB_OUTPUT"

for scenario in wrong_hostname deploy_failure not_ready; do
  : > "$GITHUB_OUTPUT"
  if SCENARIO="$scenario" bash scripts/pipeline/direct/deploy-pr-default.sh >/dev/null 2>&1; then
    echo "PR deployment accepted $scenario" >&2
    exit 1
  fi
  test ! -s "$GITHUB_OUTPUT"
done

: > "$CALLS"
if AZURE_RESOURCE_GROUP=rg-gamevault-49d433f9 bash scripts/pipeline/direct/deploy-pr-default.sh >/dev/null 2>&1; then
  echo "PR deployment accepted the production resource group" >&2
  exit 1
fi
test ! -s "$CALLS"

: > "$GITHUB_OUTPUT"
DEPLOYMENT_TARGET=default DEPLOYED_URL=https://app.azurestaticapps.net \
  bash scripts/pipeline/application/validate-static-web-app-deployment.sh
grep -Fxq 'deployedHostname=app.azurestaticapps.net' "$GITHUB_OUTPUT"
if DEPLOYMENT_TARGET=default DEPLOYED_URL=https://app-60.region.azurestaticapps.net \
  bash scripts/pipeline/application/validate-static-web-app-deployment.sh >/dev/null 2>&1; then
  echo "Default-target validation accepted a preview URL" >&2
  exit 1
fi

echo "PR default deployment contracts passed"
