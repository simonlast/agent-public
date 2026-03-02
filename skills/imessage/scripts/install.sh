#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TMP_DIR="$(mktemp -d)"
REPO_URL="https://github.com/steipete/imsg.git"

cleanup() {
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

echo "installing imsg CLI from ${REPO_URL}"
git clone "$REPO_URL" "$TMP_DIR/imsg-src"

pushd "$TMP_DIR/imsg-src" >/dev/null
make build
popd >/dev/null

mkdir -p "$ROOT_DIR/bin"
cp "$TMP_DIR/imsg-src/bin/imsg" "$ROOT_DIR/bin/imsg"
chmod +x "$ROOT_DIR/bin/imsg"

# imsg expects PhoneNumberKit resource bundle adjacent to the binary at runtime.
BUNDLE_PATH="$TMP_DIR/imsg-src/.build/arm64-apple-macosx/release/PhoneNumberKit_PhoneNumberKit.bundle"
if [[ -d "$BUNDLE_PATH" ]]; then
  rm -rf "$ROOT_DIR/bin/PhoneNumberKit_PhoneNumberKit.bundle"
  cp -R "$BUNDLE_PATH" "$ROOT_DIR/bin/PhoneNumberKit_PhoneNumberKit.bundle"
fi

echo "installed: $ROOT_DIR/bin/imsg"
