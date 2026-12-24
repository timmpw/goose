#!/usr/bin/env bash
set -euo pipefail

# Notarize, staple, and Gatekeeper-verify the macOS Desktop .dmg after Tauri
# builds it. Tauri notarizes the inner .app bundle, but the outer signed .dmg
# needs its own notarization ticket stapled so Gatekeeper accepts downloaded
# images when opened from a browser.

if [ "$#" -ne 1 ] || [ -z "$1" ]; then
  echo '::error::Usage: notarize-macos-dmg.sh <dmg-bundle-dir>' >&2
  exit 1
fi

dmg_dir="$1"

for var in APPLE_ID APPLE_PASSWORD APPLE_TEAM_ID; do
  if [ -z "${!var:-}" ]; then
    echo "::error::${var} is required to notarize the macOS DMG." >&2
    exit 1
  fi
done

if [ ! -d "$dmg_dir" ]; then
  echo "::error::DMG bundle directory not found: $dmg_dir" >&2
  exit 1
fi

dmgs=()
while IFS= read -r -d '' file; do
  dmgs+=("$file")
done < <(find "$dmg_dir" -maxdepth 1 -type f -name '*.dmg' -print0)

if [ "${#dmgs[@]}" -ne 1 ]; then
  echo "::error::Expected exactly 1 DMG in $dmg_dir, found ${#dmgs[@]}." >&2
  exit 1
fi

dmg="${dmgs[0]}"
notary_json="$(mktemp)"
trap 'rm -f "$notary_json"' EXIT

# An upload that never gets a submission id is an Apple-side or network
# hiccup, not a rejection; retry those, and only those.
for attempt in 1 2 3; do
  notary_exit=0
  xcrun notarytool submit "$dmg" \
    --apple-id "$APPLE_ID" \
    --password "$APPLE_PASSWORD" \
    --team-id "$APPLE_TEAM_ID" \
    --wait --timeout 20m \
    --output-format json > "$notary_json" || notary_exit=$?

  notary_status=""
  submission_id=""
  # One field per line: notary statuses may contain spaces ("In Progress").
  { read -r notary_status; read -r submission_id; } < <(
    node -e '
      const fs = require("node:fs");
      try {
        const data = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
        process.stdout.write((data.status ?? "") + "\n" + (data.id ?? "") + "\n");
      } catch {
        process.stdout.write("\n\n");
      }
    ' "$notary_json"
  ) || true
  if [ -n "$submission_id" ] || [ "$attempt" = 3 ]; then
    break
  fi
  echo "::warning::notarytool returned no submission id (exit=${notary_exit}); retrying in 30s (attempt ${attempt}/3)." >&2
  sleep 30
done

if [ "$notary_exit" -ne 0 ] || [ "$notary_status" != 'Accepted' ] || [ -z "$submission_id" ]; then
  echo "::error::Apple notarization failed for $(basename "$dmg") (exit=${notary_exit}, status=${notary_status:-unknown}, id=${submission_id:-none})." >&2
  cat "$notary_json" >&2 || true
  if [ -n "${submission_id:-}" ]; then
    xcrun notarytool log "$submission_id" \
      --apple-id "$APPLE_ID" \
      --password "$APPLE_PASSWORD" \
      --team-id "$APPLE_TEAM_ID" >&2 || true
  fi
  exit 1
fi

xcrun stapler staple "$dmg"
codesign --verify --strict --verbose=2 "$dmg"
xcrun stapler validate "$dmg"
spctl --assess --type open --context context:primary-signature --verbose=2 "$dmg"
