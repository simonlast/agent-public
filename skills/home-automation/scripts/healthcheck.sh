#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

SESSION_NAME="agent-home-automation"

if command -v tmux >/dev/null 2>&1 && ! tmux has-session -t "$SESSION_NAME" 2>/dev/null; then
  echo "home-automation healthcheck skipped: on-demand runtime is stopped"
  exit 0
fi

domain_status() {
  local domain="$1"
  local json="$2"

  JSON_INPUT="$json" DOMAIN_NAME="$domain" node <<'EOF'
const domain = process.env.DOMAIN_NAME;
const raw = process.env.JSON_INPUT ?? "[]";

let entities;
try {
  entities = JSON.parse(raw);
} catch (error) {
  console.error(`invalid ${domain} entity payload: ${error.message}`);
  process.exit(1);
}

if (!Array.isArray(entities) || entities.length === 0) {
  console.error(`no ${domain} entities`);
  process.exit(1);
}

if (entities.every((entity) => entity?.state === "unavailable")) {
  console.error(`all ${domain} entities unavailable`);
  process.exit(1);
}
EOF
}

climate_json="$(npm run --silent homectl -- entities --domain climate)"
light_json="$(npm run --silent homectl -- entities --domain light)"
camera_json="$(npm run --silent homectl -- entities --domain camera)"

if [[ "$climate_json" != *"climate."* ]]; then
  sleep 10
  climate_json="$(npm run --silent homectl -- entities --domain climate)"
fi

domain_status climate "$climate_json"
domain_status light "$light_json"
domain_status camera "$camera_json"

echo "home-automation healthcheck ok"
