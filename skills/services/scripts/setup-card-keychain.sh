#!/usr/bin/env bash
set -euo pipefail

ACCOUNT="${USER}"

add_secret() {
  local key="$1"
  local label="$2"
  local value=""
  while true; do
    read -r -p "$label: " value
    if [[ -n "$value" ]]; then
      break
    fi
    echo "Value required."
  done
  security add-generic-password -U -a "$ACCOUNT" -s "agent.card.$key" -w "$value" >/dev/null
  unset value
}

add_text_required() {
  local key="$1"
  local label="$2"
  local value=""
  while true; do
    read -r -p "$label: " value
    if [[ -n "$value" ]]; then
      break
    fi
    echo "Value required."
  done
  security add-generic-password -U -a "$ACCOUNT" -s "agent.card.$key" -w "$value" >/dev/null
  unset value
}

echo "Storing payment details in macOS Keychain for account: $ACCOUNT"
add_secret "number" "Card number"
add_secret "exp_mm" "Expiry month (MM)"
add_secret "exp_yy" "Expiry year (YY or YYYY)"
add_secret "cvv" "CVV"
add_text_required "name" "Name on card"
add_text_required "zip" "Billing ZIP"
echo "Keychain setup complete."
echo "Stored services:"
echo "- agent.card.number"
echo "- agent.card.exp_mm"
echo "- agent.card.exp_yy"
echo "- agent.card.cvv"
echo "- agent.card.name"
echo "- agent.card.zip"
