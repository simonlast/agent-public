#!/usr/bin/env bash
set -euo pipefail

if command -v brew >/dev/null 2>&1; then
  brew install supabase/tap/supabase
else
  echo "Homebrew is required to install Supabase CLI on this host." >&2
  exit 1
fi

supabase --version
