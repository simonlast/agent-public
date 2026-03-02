#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

climate_json="$(npm run --silent homectl -- entities --domain climate)"
light_json="$(npm run --silent homectl -- entities --domain light)"
camera_json="$(npm run --silent homectl -- entities --domain camera)"

[[ "$climate_json" == *"climate."* ]] || { echo "no climate entities" >&2; exit 1; }
[[ "$light_json" == *"light."* ]] || { echo "no light entities" >&2; exit 1; }
[[ "$camera_json" == *"camera."* ]] || { echo "no camera entities" >&2; exit 1; }

echo "home-automation healthcheck ok"
