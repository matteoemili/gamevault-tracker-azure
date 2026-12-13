#!/usr/bin/env bash
set -e

if ! [[ "$RESOURCE_GROUP" =~ ^rg-gamevault-pr[0-9]+$ ]]; then
  echo "::error::Refusing to delete a non-PR resource group: $RESOURCE_GROUP"
  exit 1
fi

if az group exists --name "$RESOURCE_GROUP" | grep -q "true"; then
  echo "Deleting resource group $RESOURCE_GROUP..."
  az group delete --name "$RESOURCE_GROUP" --yes --no-wait
else
  echo "Resource group $RESOURCE_GROUP already deleted."
fi
