#!/usr/bin/env bash
# Compile l'application et la publie dans ../docs (servi par GitHub Pages à /everything/).
set -euo pipefail
cd "$(dirname "$0")"
rm -rf .next out
NEXT_PUBLIC_BASE_PATH=/everything npx next build
rm -rf ../docs
cp -r out ../docs
touch ../docs/.nojekyll   # indispensable : sinon GitHub Pages ignore le dossier _next
