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

# The two prior source milestones are pinned to their actual final commits.
# The current version always tags the exact source revision just installed.
TAGS=("v1.23.0" "v1.24.0" "v$VERSION")
REVISIONS=(
  "e4de0b19204ed174c647f04f7339927103ce91d7"
  "004a4af1d1a554ff5b302d19117d690c0e645f2c"
  "$(git -C "$REPO" rev-parse HEAD)"
)

# Only fetch shallow history when an earlier version tag is missing.
NEED_HISTORY=0
for TAG in "v1.23.0" "v1.24.0"; do
  if ! awk -v ref="refs/tags/$TAG" '$2 == ref {found=1} END {exit !found}' <<< "$REMOTE_TAGS"; then
    NEED_HISTORY=1
  fi
done
if (( NEED_HISTORY )); then
  git -C "$REPO" fetch --quiet --no-tags --depth=40 origin main >/dev/null 2>&1 || true
fi

PUBLISHED=0
for i in "${!TAGS[@]}"; do
  TAG="${TAGS[i]}"
  REV="${REVISIONS[i]}"
  # Don't create an inaccurate future tag if this older source is installed.
  if [[ "$TAG" != "v$VERSION" && "$VERSION" != "1.25.0" ]]; then
    continue
  fi
  if awk -v ref="refs/tags/$TAG" '$2 == ref {found=1} END {exit !found}' <<< "$REMOTE_TAGS"; then
    continue
  fi
  if ! git -C "$REPO" cat-file -e "${REV}^{commit}" 2>/dev/null; then
    continue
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
