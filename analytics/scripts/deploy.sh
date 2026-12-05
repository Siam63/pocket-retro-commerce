#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ "$(git branch --show-current)" != "codex/business-intelligence-dashboard" ]]; then
  echo "Run the release script from codex/business-intelligence-dashboard." >&2
  exit 1
fi

wrangler=(npx --yes wrangler@4.171.0)
case "${1:---check}" in
  --check)
    npm test
    "${wrangler[@]}" d1 migrations apply FINANCE --local
    "${wrangler[@]}" deploy --dry-run
    ;;
  --production)
    if [[ "${BI_DEPLOY_APPROVED:-}" != "yes" || ! "${BI_D1_DATABASE_ID:-}" =~ ^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$ ||
          "$BI_D1_DATABASE_ID" == "00000000-0000-0000-0000-000000000000" ]]; then
      echo "Production approval and the dedicated D1 database UUID are required." >&2
      exit 1
    fi
    bash scripts/deploy.sh --check
    config="$(mktemp "${TMPDIR:-/tmp}/pocket-retro-bi.XXXXXX")"
    # Wrangler resolves paths relative to its config, so use absolute paths in the temporary copy.
    trap 'unlink "$config"' EXIT
    node --input-type=module - "$config" <<'JS'
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
const template = readFileSync("wrangler.toml", "utf8");
const production = template.replace("00000000-0000-0000-0000-000000000000", process.env.BI_D1_DATABASE_ID)
  .replace('"src/worker.js"', JSON.stringify(resolve("src/worker.js")))
  .replace('"./public"', JSON.stringify(resolve("public")))
  .replace('"migrations"', JSON.stringify(resolve("migrations")));
writeFileSync(process.argv[2], production, { mode: 0o600 });
JS
    # Preserve the TOML extension for Wrangler config discovery.
    mv "$config" "$config.toml"
    config="$config.toml"
    "${wrangler[@]}" d1 migrations apply FINANCE --config "$config" --remote
    "${wrangler[@]}" deploy --config "$config" --keep-vars
    ;;
  *)
    echo "Usage: bash scripts/deploy.sh [--check|--production]" >&2
    exit 2
    ;;
esac
