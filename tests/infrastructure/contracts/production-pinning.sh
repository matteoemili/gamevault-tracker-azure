#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
cd "$ROOT"
TEST_DIR="$(mktemp -d)"
trap 'rm -f "$TEST_DIR/az" "$TEST_DIR/openssl" "$TEST_DIR/output" "$TEST_DIR/env" "$TEST_DIR/calls"; rmdir "$TEST_DIR"' EXIT

cat > "$TEST_DIR/az" <<'EOF'
#!/usr/bin/env bash
echo "$*" >> "$AZ_CALLS"
case "$1 $2 $3" in
  "staticwebapp list --resource-group")
    if [ "${SCENARIO:-}" = "wrong-host" ]; then
      echo '[{"name":"other","defaultHostname":"other.azurestaticapps.net"}]'
    else
      echo '[{"name":"existing-app","defaultHostname":"orange-coast-09e840503.8.azurestaticapps.net"}]'
    fi
    ;;
  "storage account list")
    if [ "${SCENARIO:-}" = "multiple-accounts" ]; then
      echo '[{"name":"existingstorage"},{"name":"otherstorage"}]'
    else
      echo '[{"name":"existingstorage"}]'
    fi
    ;;
  "storage table exists")
    if [ "${SCENARIO:-}" = "missing-table" ]; then echo False; else echo True; fi
    ;;
  *) echo "Unexpected Azure command: $*" >&2; exit 1 ;;
esac
EOF
chmod +x "$TEST_DIR/az"
export PATH="$TEST_DIR:$PATH" AZ_CALLS="$TEST_DIR/calls"
export GITHUB_OUTPUT="$TEST_DIR/output" GITHUB_ENV="$TEST_DIR/env"

determine() {
  : > "$GITHUB_OUTPUT"
  : > "$GITHUB_ENV"
  EVENT_NAME="$1" INPUT_ENVIRONMENT="${2:-}" INPUT_INSTANCE_ID="${3:-}" \
    PR_NUMBER="${4:-}" GITHUB_REF="${5:-refs/heads/main}" \
    bash scripts/pipeline/infrastructure/determine-instance.sh >/dev/null
}

determine push
grep -qx 'instanceId=49d433f9' "$GITHUB_OUTPUT"
grep -qx 'resourceGroup=rg-gamevault-49d433f9' "$GITHUB_OUTPUT"
grep -qx 'persistentProduction=true' "$GITHUB_OUTPUT"
determine workflow_dispatch prod
grep -qx 'instanceId=49d433f9' "$GITHUB_OUTPUT"
determine pull_request "" "" 123 refs/pull/123/merge
grep -qx 'instanceId=pr123' "$GITHUB_OUTPUT"
grep -qx 'persistentProduction=false' "$GITHUB_OUTPUT"
determine workflow_dispatch dev test123
grep -qx 'instanceId=test123' "$GITHUB_OUTPUT"
if determine workflow_dispatch dev 49d433f9 ||
   determine workflow_dispatch prod other ||
   determine workflow_dispatch prod "" "" refs/heads/feature ||
   determine workflow_dispatch staging 'bad/id'; then
  echo "Unsafe deployment selection was accepted" >&2
  exit 1
fi

cat > "$TEST_DIR/openssl" <<'EOF'
#!/usr/bin/env bash
echo 49d433f9
EOF
chmod +x "$TEST_DIR/openssl"
if determine workflow_dispatch dev; then
  echo "Generated production instance ID was accepted for development" >&2
  exit 1
fi

export INSTANCE_ID=49d433f9 AZURE_RESOURCE_GROUP=rg-gamevault-49d433f9 PERSISTENT_PRODUCTION=true
: > "$AZ_CALLS"
: > "$GITHUB_OUTPUT"
bash scripts/pipeline/infrastructure/create-resource-group.sh >/dev/null
bash scripts/pipeline/infrastructure/deploy-infrastructure.sh >/dev/null
grep -qx 'staticWebAppName=existing-app' "$GITHUB_OUTPUT"
grep -qx 'storageAccountName=existingstorage' "$GITHUB_OUTPUT"
grep -qx 'staticWebAppUrl=https://orange-coast-09e840503.8.azurestaticapps.net' "$GITHUB_OUTPUT"
if grep -Eq '(^group create|^deployment group create)' "$AZ_CALLS"; then
  echo "Production attempted to create infrastructure" >&2
  exit 1
fi

for scenario in wrong-host multiple-accounts missing-table; do
  : > "$GITHUB_OUTPUT"
  if SCENARIO="$scenario" bash scripts/pipeline/infrastructure/resolve-production.sh >/dev/null 2>&1; then
    echo "Production resolver accepted $scenario" >&2
    exit 1
  fi
  if [ -s "$GITHUB_OUTPUT" ]; then
    echo "Production resolver emitted partial outputs for $scenario" >&2
    exit 1
  fi
done

: > "$AZ_CALLS"
if RESOURCE_GROUP=rg-gamevault-49d433f9 bash scripts/pipeline/pull-request/delete-resource-group.sh >/dev/null 2>&1 ||
   PERSISTENT_PRODUCTION=false bash scripts/pipeline/infrastructure/create-resource-group.sh >/dev/null 2>&1 ||
   PERSISTENT_PRODUCTION=false bash scripts/pipeline/infrastructure/deploy-infrastructure.sh >/dev/null 2>&1 ||
   bash scripts/cleanup-infra.sh RG-GAMEVAULT-49D433F9 >/dev/null 2>&1 ||
   bash scripts/deploy-infra.sh dev rg-gamevault-49d433f9 >/dev/null 2>&1 ||
   bash scripts/deploy-infra.sh prod rg-gamevault-other >/dev/null 2>&1; then
  echo "Production protection was bypassed" >&2
  exit 1
fi
if [ -s "$AZ_CALLS" ]; then
  echo "Production rejection attempted Azure commands" >&2
  exit 1
fi

echo "Production pinning contracts passed"
