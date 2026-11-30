#!/usr/bin/env bash
# Publish known, source-accurate development tags after a successful local update.
# Tagging is best-effort and never blocks installation or app launch.
# Existing remote tags are immutable here: never overwrite or force-push them.
set -uo pipefail

REPO="${1:-}"
if [[ -z "$REPO" || ! -d "$REPO/.git" ]]; then
  exit 0
fi

VERSION="$(python3 - "$REPO/maintenance/release-gate.json" <<'PYTHON'
import json, re, sys
try:
    value = json.load(open(sys.argv[1], encoding="utf-8")).get("development_version", "")
    print(value if isinstance(value, str) and re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", value) else "")
except (OSError, ValueError):
    print("")
PYTHON
)"
if [[ -z "$VERSION" ]]; then
  exit 0
fi

# Use only credentials already configured on the user's computer.
# Never trigger an interactive password, browser authorization or credential UI.
export GIT_TERMINAL_PROMPT=0 GCM_INTERACTIVE=never GIT_ASKPASS=/bin/false
if ! REMOTE_TAGS="$(git -C "$REPO" ls-remote --tags --refs origin 2>/dev/null)"; then
  echo "Version tagging unavailable; the player update is complete."
  exit 0
fi

# Verified prior development milestones. Never move existing remote tags.
# The current version points to the exact revision just installed.
TAGS=("v1.23.0" "v1.24.0" "v1.25.0" "v1.25.1" "v1.26.0" "v1.27.0" "v$VERSION")
REVISIONS=(
  "e4de0b19204ed174c647f04f7339927103ce91d7"
  "004a4af1d1a554ff5b302d19117d690c0e645f2c"
  "2d0c12f5cbd84bac360d22a6190d607d929027c6"
  "d89824b0a97bdfff1ab591520e90851dabf73e25"
  "cfc98de6a2ff5a3195d67669a04ed81253c1d9b5"
  "5710611a43b7644d80c86578dff74ecfe451d4f7"
  "$(git -C "$REPO" rev-parse HEAD)"
)

# Only include historical versions older than the installed version.
# Fetch a missing pinned commit directly, rather than cloning old media assets.
PUBLISHED=0
for i in "${!TAGS[@]}"; do
  TAG="${TAGS[i]}"
  REV="${REVISIONS[i]}"
  if (( i < ${#TAGS[@]}-1 )); then
    if ! python3 - "${TAG#v}" "$VERSION" <<'PYTHON'
import sys
sys.exit(0 if tuple(map(int, sys.argv[1].split("."))) < tuple(map(int, sys.argv[2].split("."))) else 1)
PYTHON
    then
      continue
    fi
  fi
  if awk -v ref="refs/tags/$TAG" '$2 == ref {found=1} END {exit !found}' <<< "$REMOTE_TAGS"; then
    continue
  fi
  if ! git -C "$REPO" cat-file -e "${REV}^{commit}" 2>/dev/null; then
    if command -v timeout >/dev/null 2>&1; then
      timeout -k 2s 20s git -C "$REPO" fetch --quiet --no-tags --depth=1 origin "$REV" >/dev/null 2>&1 || continue
    else
      git -C "$REPO" fetch --quiet --no-tags --depth=1 origin "$REV" >/dev/null 2>&1 || continue
    fi
  fi
  if ! git -C "$REPO" tag "$TAG" "$REV" 2>/dev/null; then
    continue
  fi
  if command -v timeout >/dev/null 2>&1; then
    timeout -k 2s 15s git -C "$REPO" push --quiet origin "refs/tags/$TAG:refs/tags/$TAG" >/dev/null 2>&1
    result=$?
  else
    git -C "$REPO" push --quiet origin "refs/tags/$TAG:refs/tags/$TAG" >/dev/null 2>&1
    result=$?
  fi
  if (( result != 0 )); then
    echo "Version tag publishing needs existing GitHub push credentials; the player update is complete."
    break
  fi
  PUBLISHED=$((PUBLISHED+1))
done
if (( PUBLISHED > 0 )); then
  echo "Published $PUBLISHED missing DK Kinehall version tag(s)."
fi
