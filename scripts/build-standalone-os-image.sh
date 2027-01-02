#!/usr/bin/env bash
set -euo pipefail

# Build a single standalone Terbium-flashable MediaThang Car Thing OS image
# (`mediathang-carthing-os.zip`) by injecting MediaThang's slim `dist-device/`
# UI directly into the official open-source Nocturne base image's `bandaid.ext4`
# overlay partition.
#
# Result: Users flash ONE file in Chrome at https://terbium.app and boot straight
# into MediaThang - no separate Nocturne download and no SSH step required.
#
# Usage (Linux / GitHub Actions ubuntu-latest):
#   ./scripts/build-standalone-os-image.sh [dist_device_dir] [output_zip] [nocturne_tag] [unpacked_out_dir]

DIST_DIR="${1:-dist-device}"
OUTPUT_ZIP="${2:-mediathang-carthing-os.zip}"
NOCTURNE_TAG="${3:-latest}"
UNPACKED_OUT_DIR="${4:-}"
BRIDGE_BIN="${5:-}"
UPSTREAM_REPO="usenocturne/nocturne"

if [[ ! -f "${DIST_DIR}/index.html" ]]; then
  echo "[ERROR] ${DIST_DIR}/index.html not found. Run 'npm run build:device' first." >&2
  exit 1
fi

for cmd in curl jq unzip zip mount umount e2fsck stat; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "[ERROR] Missing required Linux tool: $cmd" >&2
    exit 1
  fi
done

WORK_DIR="$(mktemp -d "${TMPDIR:-/tmp}/mediathang-os.XXXXXX")"
MNT_DIR="${WORK_DIR}/mnt"
UNPACK_DIR="${WORK_DIR}/unpack"
mkdir -p "$MNT_DIR" "$UNPACK_DIR"

cleanup() {
  if mountpoint -q "$MNT_DIR" 2>/dev/null; then
    sudo umount "$MNT_DIR" || true
  fi
  sudo rm -rf "$WORK_DIR" || true
}
trap cleanup EXIT

echo "[1/6] Resolving upstream Nocturne base image (${NOCTURNE_TAG})..."
AUTH_HEADER=()
if [[ -n "${GITHUB_TOKEN:-}" ]]; then
  AUTH_HEADER=(-H "Authorization: Bearer ${GITHUB_TOKEN}")
fi

if [[ "$NOCTURNE_TAG" == "latest" ]]; then
  API_URL="https://api.github.com/repos/${UPSTREAM_REPO}/releases/latest"
else
  API_URL="https://api.github.com/repos/${UPSTREAM_REPO}/releases/tags/${NOCTURNE_TAG}"
fi

RELEASE_JSON="$(curl -fsSL -H "Accept: application/vnd.github+json" "${AUTH_HEADER[@]}" "$API_URL")"
RESOLVED_TAG="$(printf '%s' "$RELEASE_JSON" | jq -r '.tag_name')"
ASSET_URL="$(printf '%s' "$RELEASE_JSON" | jq -r '.assets[] | select(.name | test("^nocturne_image_.*\\.zip$")) | .browser_download_url' | head -n 1)"
ASSET_NAME="$(printf '%s' "$RELEASE_JSON" | jq -r '.assets[] | select(.name | test("^nocturne_image_.*\\.zip$")) | .name' | head -n 1)"

if [[ -z "$ASSET_URL" || "$ASSET_URL" == "null" ]]; then
  echo "[ERROR] Could not locate nocturne_image_*.zip in ${UPSTREAM_REPO} release ${RESOLVED_TAG}" >&2
  exit 1
fi

echo "      Base OS: ${ASSET_NAME} (${RESOLVED_TAG})"
BASE_ZIP="${WORK_DIR}/${ASSET_NAME}"

echo "[2/6] Downloading base Car Thing OS image..."
curl -fL --retry 3 --retry-delay 3 -o "$BASE_ZIP" "$ASSET_URL"

echo "[3/6] Unpacking Terbium image package..."
unzip -q "$BASE_ZIP" -d "$UNPACK_DIR"
rm -f "$BASE_ZIP"

for req in meta.json superbird-boot.bin superbird.wic bandaid.ext4; do
  if [[ ! -f "${UNPACK_DIR}/${req}" ]]; then
    echo "[ERROR] Expected file missing from upstream image: ${req}" >&2
    ls -la "$UNPACK_DIR" >&2
    exit 1
  fi
done

BANDAID_IMG="${UNPACK_DIR}/bandaid.ext4"
BANDAID_SIZE_BYTES="$(stat -c%s "$BANDAID_IMG")"
echo "      bandaid.ext4 exact size: ${BANDAID_SIZE_BYTES} bytes"

echo "[4/6] Injecting MediaThang UI and Bluetooth-WebSocket bridge into bandaid.ext4 (in-place)..."
# Modify bandaid.ext4 in-place via read-write loop mount to preserve 100% of the exact
# upstream ext4 superblock, UUID, block size, inode layout, feature flags, and .floor-version.
sudo mount -o loop,rw "$BANDAID_IMG" "$MNT_DIR"

if [[ ! -d "${MNT_DIR}/nocturne" ]]; then
  echo "[ERROR] Unexpected bandaid.ext4 layout: missing /nocturne directory" >&2
  ls -la "$MNT_DIR" >&2
  exit 1
fi

UI_TARGET="${MNT_DIR}/nocturne/webapps/ui"

# Preserve upstream backup inside the image for optional on-device rollback
if [[ -d "$UI_TARGET" ]]; then
  sudo rm -rf "${UI_TARGET}.stock"
  sudo mv "$UI_TARGET" "${UI_TARGET}.stock"
fi

sudo mkdir -p "$UI_TARGET"
sudo cp -r "${DIST_DIR}/." "${UI_TARGET}/"
sudo chown -R root:root "$UI_TARGET"
sudo find "$UI_TARGET" -type d -exec chmod 0755 {} \;
sudo find "$UI_TARGET" -type f -exec chmod 0644 {} \;

if [[ ! -f "${UI_TARGET}/index.html" ]]; then
  echo "[ERROR] MediaThang index.html missing after injection" >&2
  exit 1
fi

# Inject static ARM64 mediathang-bridge sidecar and wrap nocturned so both start cleanly on boot
if [[ -n "$BRIDGE_BIN" && -f "$BRIDGE_BIN" ]]; then
  NOCTURNED_BIN=""
  for candidate in \
    "${MNT_DIR}/nocturne/daemon/nocturned.current" \
    "${MNT_DIR}/nocturne/daemon/nocturned"; do
    if sudo test -f "$candidate" || sudo test -L "$candidate"; then
      NOCTURNED_BIN="$candidate"
      break
    fi
  done

  if [[ -z "$NOCTURNED_BIN" ]]; then
    NOCTURNED_BIN="$(sudo find "${MNT_DIR}" -maxdepth 5 \( -type f -o -type l \) \( -name 'nocturned' -o -name 'nocturned.current' -o -name 'nocturned-*' \) ! -name '*.real' | head -n 1 || true)"
  fi

  if [[ -n "$NOCTURNED_BIN" ]]; then
    NOCTURNED_DIR="$(dirname "$NOCTURNED_BIN")"
    NOCTURNED_NAME="$(basename "$NOCTURNED_BIN")"
    echo "      Found daemon at ${NOCTURNED_BIN#${MNT_DIR}} — installing mediathang-bridge sidecar"
    sudo cp "$BRIDGE_BIN" "${NOCTURNED_DIR}/mediathang-bridge"
    sudo chown root:root "${NOCTURNED_DIR}/mediathang-bridge"
    sudo chmod 0755 "${NOCTURNED_DIR}/mediathang-bridge"

    sudo mv "$NOCTURNED_BIN" "${NOCTURNED_DIR}/nocturned.real"
    if ! sudo test -L "${NOCTURNED_DIR}/nocturned.real"; then
      sudo chmod 0755 "${NOCTURNED_DIR}/nocturned.real"
    fi

    # Pure POSIX /bin/sh wrapper with ZERO external binary dependencies (no dirname/killall/pwd).
    # Launches mediathang-bridge immediately so ws://127.0.0.1:5055/ws is bound before Chromium
    # loads (mediathang-bridge internally waits 2s before BlueZ RegisterProfile so nocturned.real
    # initializes hci0 and http://127.0.0.1:8080 first).
    sudo tee "$NOCTURNED_BIN" >/dev/null <<'WRAPPER'
#!/bin/sh
SELF_DIR="${0%/*}"
if [ ! -x "${SELF_DIR}/nocturned.real" ]; then
  SELF_DIR="/opt/nocturne/daemon"
fi
if [ -x "${SELF_DIR}/mediathang-bridge" ]; then
  "${SELF_DIR}/mediathang-bridge" </dev/null >/tmp/mediathang-bridge.log 2>&1 &
fi
exec "${SELF_DIR}/nocturned.real" "$@"
WRAPPER
    sudo chown root:root "$NOCTURNED_BIN"
    sudo chmod 0755 "$NOCTURNED_BIN"
    sh -n "$NOCTURNED_BIN"
    echo "      Wrapped ${NOCTURNED_NAME} -> nocturned.real + mediathang-bridge"
  else
    echo "[ERROR] Could not locate nocturned binary inside bandaid.ext4 to launch mediathang-bridge" >&2
    sudo find "${MNT_DIR}" -maxdepth 4 -ls >&2
    exit 1
  fi
else
  echo "      [WARN] No mediathang-bridge binary supplied; live Android Bluetooth bridge will not be embedded"
fi

echo "      Verifying injected bandaid.ext4 tree:"
ls -la "${MNT_DIR}/nocturne" "${MNT_DIR}/nocturne/daemon" "${MNT_DIR}/nocturne/webapps/ui"
df -h "$MNT_DIR"

echo "[5/6] Unmounting bandaid.ext4 and verifying filesystem integrity..."
sync
sudo umount "$MNT_DIR"

NEW_SIZE="$(stat -c%s "$BANDAID_IMG")"
if [[ "$NEW_SIZE" != "$BANDAID_SIZE_BYTES" ]]; then
  echo "[ERROR] Modified bandaid.ext4 size mismatch: expected ${BANDAID_SIZE_BYTES}, got ${NEW_SIZE}" >&2
  exit 1
fi

# Read-only fsck verification (exits 0 when filesystem is 100% clean)
e2fsck -fn "$BANDAID_IMG"

# Update Terbium meta.json display name/description while preserving all flash steps untouched
TMP_META="${WORK_DIR}/meta.json"
jq --arg baseTag "$RESOLVED_TAG" \
  '.name = "mediathang-carthing-os" | .description = ("MediaThang Standalone Car Thing OS (based on Nocturne " + $baseTag + " with MediaThang UI pre-installed)")' \
  "${UNPACK_DIR}/meta.json" > "$TMP_META"
mv -f "$TMP_META" "${UNPACK_DIR}/meta.json"

if [[ -n "$UNPACKED_OUT_DIR" ]]; then
  UNPACKED_ABS="$(realpath -m "$UNPACKED_OUT_DIR")"
  rm -rf "$UNPACKED_ABS"
  mkdir -p "$UNPACKED_ABS"
  cp "${UNPACK_DIR}/meta.json" "${UNPACK_DIR}/superbird-boot.bin" "${UNPACK_DIR}/superbird.wic" "${UNPACK_DIR}/bandaid.ext4" "$UNPACKED_ABS/"
  echo "Exported unpacked Terbium files -> ${UNPACKED_ABS}"
fi

if [[ "$OUTPUT_ZIP" != "none" ]]; then
  echo "[6/6] Packaging Terbium-ready standalone zip -> ${OUTPUT_ZIP}..."
  OUT_ABS="$(realpath -m "$OUTPUT_ZIP")"
  mkdir -p "$(dirname "$OUT_ABS")"
  rm -f "$OUT_ABS"
  (
    cd "$UNPACK_DIR"
    zip -q -r "$OUT_ABS" meta.json superbird-boot.bin superbird.wic bandaid.ext4
  )
  ls -lh "$OUT_ABS"
  echo "SUCCESS! Standalone Terbium flash image ready: ${OUT_ABS}"
else
  echo "[6/6] Skipping redundant zip packaging (unpacked files exported for Actions artifact)."
fi
