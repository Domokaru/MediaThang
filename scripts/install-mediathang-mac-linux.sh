#!/usr/bin/env bash
set -euo pipefail

# All-in-one macOS / Linux installer & rollback helper for MediaThang
# Usage:
#   ./scripts/install-mediathang-mac-linux.sh --ui ~/Downloads/mediathang-carthing-ui.zip
#   ./scripts/install-mediathang-mac-linux.sh --ui ./dist-device --apk ~/Downloads/MediaThang.apk
#   ./scripts/install-mediathang-mac-linux.sh --rollback

DEVICE_HOST="nocturne.local"
DEVICE_USER="root"
WEBAPP_NAME="nocturne"
UI_PATH=""
APK_PATH=""
ROLLBACK=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --host) DEVICE_HOST="$2"; shift 2 ;;
    --ui) UI_PATH="$2"; shift 2 ;;
    --apk) APK_PATH="$2"; shift 2 ;;
    --rollback) ROLLBACK=1; shift ;;
    *) echo "Unknown option: $1"; exit 1 ;;
  esac
done

TARGET="${DEVICE_USER}@${DEVICE_HOST}"
REMOTE_WEBAPP="/opt/nocturne/webapps/${WEBAPP_NAME}"

if [[ "$ROLLBACK" -eq 1 ]]; then
  echo "[Rollback] Restoring previous UI backup on ${TARGET}..."
  ssh -o ConnectTimeout=6 "${TARGET}" "if [ -d ${REMOTE_WEBAPP}.previous ]; then rm -rf ${REMOTE_WEBAPP} && mv ${REMOTE_WEBAPP}.previous ${REMOTE_WEBAPP} && sync && echo ROLLBACK_OK; else echo NO_BACKUP_FOUND >&2; exit 1; fi"
  echo "Car Thing UI restored."
  exit 0
fi

if [[ -z "$UI_PATH" && -z "$APK_PATH" ]]; then
  echo "MediaThang macOS/Linux Installer"
  echo "  Deploy UI:       ./scripts/install-mediathang-mac-linux.sh --ui ~/Downloads/mediathang-carthing-ui.zip"
  echo "  Deploy UI + APK: ./scripts/install-mediathang-mac-linux.sh --ui ./dist-device --apk ~/Downloads/MediaThang.apk"
  echo "  Rollback UI:     ./scripts/install-mediathang-mac-linux.sh --rollback"
  exit 0
fi

if [[ -n "$UI_PATH" ]]; then
  TMP_DIR=""
  RESOLVED_DIR="$UI_PATH"
  cleanup() { [[ -n "$TMP_DIR" && -d "$TMP_DIR" ]] && rm -rf "$TMP_DIR"; }
  trap cleanup EXIT

  if [[ -f "$UI_PATH" && "$UI_PATH" == *.zip ]]; then
    TMP_DIR="$(mktemp -d)"
    echo "[1/3] Extracting ${UI_PATH}..."
    unzip -q "$UI_PATH" -d "$TMP_DIR"
    if [[ -f "${TMP_DIR}/dist-device/index.html" ]]; then
      RESOLVED_DIR="${TMP_DIR}/dist-device"
    else
      RESOLVED_DIR="$TMP_DIR"
    fi
  fi

  if [[ ! -f "${RESOLVED_DIR}/index.html" ]]; then
    echo "Error: index.html not found inside ${RESOLVED_DIR}" >&2
    exit 1
  fi

  echo "[2/3] Checking USB SSH connection to ${TARGET}..."
  ssh -o ConnectTimeout=6 "${TARGET}" "uname -m && echo MEDIATHANG_LINK_OK"

  echo "[3/3] Uploading MediaThang UI bundle..."
  ssh "${TARGET}" "mkdir -p ${REMOTE_WEBAPP}.staging && rm -rf ${REMOTE_WEBAPP}.staging/*"
  scp -r "${RESOLVED_DIR}/." "${TARGET}:${REMOTE_WEBAPP}.staging/"
  ssh "${TARGET}" "rm -rf ${REMOTE_WEBAPP}.previous && if [ -d ${REMOTE_WEBAPP} ]; then mv ${REMOTE_WEBAPP} ${REMOTE_WEBAPP}.previous; fi && mv ${REMOTE_WEBAPP}.staging ${REMOTE_WEBAPP} && sync"
  echo "MediaThang UI deployed cleanly!"
fi

if [[ -n "$APK_PATH" ]]; then
  if command -v adb >/dev/null 2>&1; then
    echo "[Android] Installing ${APK_PATH} via adb..."
    adb install -r "${APK_PATH}"
    echo "MediaThang.apk installed on Android!"
  else
    echo "[Android] adb not found — copy ${APK_PATH} to your phone and tap it to install."
  fi
fi
