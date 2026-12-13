#!/usr/bin/env bash
set -e

. "$(dirname "$0")/../../lib/production.sh"

# Required environment: EVENT_NAME, INPUT_ENVIRONMENT, INPUT_INSTANCE_ID,
# PR_NUMBER, GITHUB_OUTPUT, GITHUB_ENV.
PERSISTENT_PRODUCTION=false
if [ "$EVENT_NAME" == "workflow_dispatch" ]; then
  ENVIRONMENT="$INPUT_ENVIRONMENT"
  INPUT_ID="$INPUT_INSTANCE_ID"
  case "$ENVIRONMENT" in
    prod)
      if [ "${GITHUB_REF:-}" != "refs/heads/main" ]; then
        echo "::error::Production deployments must run from main."
        exit 1
      fi
      if [ -n "$INPUT_ID" ] && [ "$INPUT_ID" != "$PRODUCTION_INSTANCE_ID" ]; then
        echo "::error::Production is pinned to instance $PRODUCTION_INSTANCE_ID."
        exit 1
      fi
      INPUT_ID="$PRODUCTION_INSTANCE_ID"
      PERSISTENT_PRODUCTION=true
      ;;
    dev|staging) ;;
    *) echo "::error::Invalid deployment environment."; exit 1 ;;
  esac
elif [ "$EVENT_NAME" == "pull_request" ]; then
  # PR instances currently use prod infrastructure with their own stable ID
  # until separate non-production platforms are enabled.
  ENVIRONMENT="prod"
  INPUT_ID="pr${PR_NUMBER}"
elif [ "$EVENT_NAME" == "push" ] && [ "${GITHUB_REF:-}" = "refs/heads/main" ]; then
  ENVIRONMENT="prod"
  INPUT_ID="$PRODUCTION_INSTANCE_ID"
  PERSISTENT_PRODUCTION=true
else
  echo "::error::Unsupported deployment event or branch."
  exit 1
fi

echo "Environment: $ENVIRONMENT"

if [ -n "$INPUT_ID" ]; then
  if ! [[ "$INPUT_ID" =~ ^[a-z0-9]{1,8}$ ]]; then
    echo "::error::Instance IDs must contain 1-8 lowercase letters or digits."
    exit 1
  fi
  INSTANCE_ID="$INPUT_ID"
  echo "♻️  Redeploying to existing instance: $INSTANCE_ID"
else
  INSTANCE_ID=$(openssl rand -hex 4)
  echo "🆕 Generated new instance ID: $INSTANCE_ID"
fi

if [ "$PERSISTENT_PRODUCTION" != "true" ] && [ "$INSTANCE_ID" = "$PRODUCTION_INSTANCE_ID" ]; then
  echo "::error::The production instance cannot be used for a disposable deployment."
  exit 1
fi

RESOURCE_GROUP="rg-gamevault-${INSTANCE_ID}"

echo "instanceId=$INSTANCE_ID" >> "$GITHUB_OUTPUT"
echo "resourceGroup=$RESOURCE_GROUP" >> "$GITHUB_OUTPUT"
echo "environment=$ENVIRONMENT" >> "$GITHUB_OUTPUT"
echo "persistentProduction=$PERSISTENT_PRODUCTION" >> "$GITHUB_OUTPUT"

echo "AZURE_RESOURCE_GROUP=$RESOURCE_GROUP" >> "$GITHUB_ENV"
echo "DEPLOYMENT_ENVIRONMENT=$ENVIRONMENT" >> "$GITHUB_ENV"
echo "INSTANCE_ID=$INSTANCE_ID" >> "$GITHUB_ENV"
echo "PERSISTENT_PRODUCTION=$PERSISTENT_PRODUCTION" >> "$GITHUB_ENV"

if [ "$ENVIRONMENT" == "dev" ] || [ "$ENVIRONMENT" == "pr" ]; then
  echo "BICEP_PARAMS_FILE=infra/main.dev.bicepparam" >> "$GITHUB_ENV"
elif [ "$ENVIRONMENT" == "staging" ]; then
  echo "BICEP_PARAMS_FILE=infra/main.staging.bicepparam" >> "$GITHUB_ENV"
else
  echo "BICEP_PARAMS_FILE=infra/main.bicepparam" >> "$GITHUB_ENV"
fi
