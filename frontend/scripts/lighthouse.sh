#!/usr/bin/env bash
# Development only (#54, docs/ARCHITECTURE.md § Performance): Lighthouse on the main pages of the
# store, mobile and desktop, with the Chromium of Playwright (no Chrome to install). Against the
# store that runs: the Docker stack by default. Each page is measured 3 times; the median is kept.
#   npm run perf:lighthouse [-- http://localhost:3000 http://localhost:4000]
set -euo pipefail
cd "$(dirname "$0")/.."
SITE=${1:-http://localhost:3000}
API=${2:-http://localhost:4000}
RUNS=3
LIGHTHOUSE=lighthouse@12.6.0

CHROME_PATH=$(node -e "console.log(require('@playwright/test').chromium.executablePath())")
export CHROME_PATH
# A product of the catalog, so its page exists.
PRODUCT=$(curl -fsS "$API/products?limit=1" | node -e \
  "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s).data.items[0].id))")
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT

printf '%-28s %-8s %6s %6s %8s %8s %7s\n' page form perf a11y 'LCP ms' 'TBT ms' CLS
for page in / /place/market "/product/$PRODUCT" /cart; do
  for form in mobile desktop; do
    preset=()
    [ "$form" = desktop ] && preset=(--preset=desktop)
    for run in $(seq "$RUNS"); do
      npx --yes "$LIGHTHOUSE" "$SITE$page" "${preset[@]}" --quiet \
        --only-categories=performance,accessibility --output=json \
        --output-path="$out/$run.json" --chrome-flags='--headless=new --no-sandbox'
    done
    node scripts/lighthouse-median.mjs "$page" "$form" "$out"/*.json
    rm -f "$out"/*.json
  done
done
