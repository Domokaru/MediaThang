#!/usr/bin/env bash
set -u

REPO_URL="https://github.com/Domokaru/MediaThang.git"
REPO_WEB="https://github.com/Domokaru/MediaThang"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

pause_and_exit() {
  local code="${1:-0}"
  echo ""
  read -r -p "Press Enter to close this window..." _ || true
  exit "$code"
}

echo ""
echo "============================================================"
echo "  MediaThang -> Overwrite Existing GitHub Repository"
echo "  Target: $REPO_WEB"
echo "============================================================"
echo ""

if [ ! -f "$PROJECT_ROOT/package.json" ]; then
  echo "[ERROR] Could not find package.json in: $PROJECT_ROOT"
  echo "Make sure you extracted the full MediaThang ZIP before running this tool."
  pause_and_exit 1
fi

if ! command -v git >/dev/null 2>&1; then
  echo "[ERROR] Git is not installed on this computer."
  echo "macOS : run 'xcode-select --install'"
  echo "Linux : install git via your package manager (e.g. sudo apt install git)"
  pause_and_exit 1
fi

cd "$PROJECT_ROOT" || pause_and_exit 1
echo "Project folder: $PROJECT_ROOT"

# Detect existing remote default branch (main vs master)
TARGET_BRANCH="main"
SYMREF_OUT="$(git ls-remote --symref "$REPO_URL" HEAD 2>/dev/null || true)"
DETECTED="$(printf '%s\n' "$SYMREF_OUT" | sed -n 's|^ref: refs/heads/\([^[:space:]]*\)[[:space:]]*HEAD.*|\1|p' | head -n 1)"
if [ -n "$DETECTED" ]; then
  TARGET_BRANCH="$DETECTED"
fi

echo "Target branch : $TARGET_BRANCH"
echo ""
echo "WARNING: This will OVERWRITE the '$TARGET_BRANCH' branch on"
echo "         $REPO_WEB"
echo "         with the exact files in this folder."
echo ""
read -r -p "Type Y and press Enter to continue (or anything else to cancel): " CONFIRM
case "$CONFIRM" in
  [Yy]*) ;;
  *)
    echo "Cancelled. No changes were pushed."
    pause_and_exit 0
    ;;
esac

if [ ! -d "$PROJECT_ROOT/.git" ]; then
  echo ""
  echo "[1/4] Initializing local Git repository..."
  git init >/dev/null
else
  echo ""
  echo "[1/4] Using existing local Git repository..."
fi

if [ -z "$(git config user.name 2>/dev/null || true)" ]; then
  git config user.name "Domokaru"
fi
if [ -z "$(git config user.email 2>/dev/null || true)" ]; then
  git config user.email "Domokaru@users.noreply.github.com"
fi

echo "[2/4] Pointing 'origin' to $REPO_URL..."
if git remote get-url origin >/dev/null 2>&1; then
  git remote set-url origin "$REPO_URL"
else
  git remote add origin "$REPO_URL"
fi

echo "[3/4] Staging and committing MediaThang files..."
git add -A
if ! git diff --cached --quiet || ! git rev-parse --verify HEAD >/dev/null 2>&1; then
  TIMESTAMP="$(date '+%Y-%m-%d %H:%M')"
  if ! git commit -m "Update MediaThang ($TIMESTAMP)"; then
    echo "[ERROR] Git commit failed. See message above."
    pause_and_exit 1
  fi
else
  echo "      Working tree already committed; proceeding to push."
fi

git branch -M "$TARGET_BRANCH"

echo "[4/4] Force-pushing to $REPO_WEB ($TARGET_BRANCH)..."
PUSH_OK=0
if git push --force --set-upstream origin "$TARGET_BRANCH"; then
  PUSH_OK=1
else
  echo ""
  echo "Standard push did not authenticate automatically."
  echo "You can push right now using a GitHub Personal Access Token (PAT)."
  echo "Create one in 15 seconds (check 'repo' scope):"
  echo "  https://github.com/settings/tokens/new?scopes=repo&description=MediaThang-Push"
  echo ""
  read -r -s -p "Paste your GitHub Personal Access Token (input is hidden, Enter to cancel): " PAT
  echo ""
  if [ -z "$PAT" ]; then
    echo "Cancelled. No changes were pushed."
    pause_and_exit 1
  fi

  B64_AUTH="$(printf 'x-access-token:%s' "$PAT" | base64 | tr -d '\n\r')"
  unset PAT

  echo "Retrying push with token (kept in memory only, never saved to disk)..."
  if git -c credential.helper= -c "http.https://github.com/.extraheader=AUTHORIZATION: basic $B64_AUTH" push --force --set-upstream origin "$TARGET_BRANCH"; then
    PUSH_OK=1
  fi
fi

if [ "$PUSH_OK" -eq 1 ]; then
  echo ""
  echo "============================================================"
  echo "  SUCCESS! MediaThang is now live on:"
  echo "  $REPO_WEB"
  echo "============================================================"
  pause_and_exit 0
else
  echo ""
  echo "[ERROR] Push failed. Check that:"
  echo "  1. You have write access to $REPO_WEB"
  echo "  2. Your PAT has 'repo' (or Contents: Read & Write) permission"
  echo "  3. Branch protection is not blocking force-pushes on '$TARGET_BRANCH'"
  pause_and_exit 1
fi
