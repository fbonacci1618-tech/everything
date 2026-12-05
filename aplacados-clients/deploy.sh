#!/usr/bin/env bash
# Compile l'application et la copie dans docs/clients (publiée par GitHub Pages).
set -euo pipefail
cd "$(dirname "$0")"
rm -rf .next out
NEXT_PUBLIC_BASE_PATH=/everything/clients npx next build
rm -rf ../docs/clients
cp -r out ../docs/clients
echo "OK : docs/clients prêt à être publié."
