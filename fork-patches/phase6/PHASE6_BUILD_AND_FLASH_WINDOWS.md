# Phase 6: Windows Zero-Install Build, Flash, Fast Deploy & Recovery Guide

All commands, paths, and CI behaviors below are verified directly against `usenocturne/nocturne` (`main`).

---

## 1. Verified GitHub Actions Audit (What Already Builds in the Cloud)

| Upstream Workflow | Trigger | Produces Flashable Artifact? | What You Get on Windows (Zero Local Installs) |
|---|---|---|---|
| `.github/workflows/ui-build.yml` | Push/PR to `packages/ui/**`, manual `workflow_dispatch` | **Yes (UI bundle)** | Downloads `nocturne-ui` (`packages/ui/dist`) built with Bun (`bun run lint-check`, `bun test`, `bun run build`). |
| `.github/workflows/daemon-build.yml` | Push/PR to `crates/**`, `tools/**`, manual `workflow_dispatch`, Releases | **Yes (aarch64 daemon)** | Downloads `nocturned` cross-compiled for `aarch64-unknown-linux-gnu` (`--release --features device -p nocturned`). |
| `.github/workflows/image-lint.yml` | Image script changes | **No** | Runs shell/YAML lint only; does **not** build a Yocto `.swu` or `flashthing.zip`. |

### Honest Yocto / kas Hardware Reality Check
- Running a cold full OS image build (`just -f image/Justfile build nocturne-local`) requires **100+ GB free disk**, **16+ GB RAM**, Docker, and **1 to 3 hours** on first build.
- **Standard free GitHub Codespaces (32 GB disk) and standard GitHub Actions `ubuntu-latest` runners (~14 GB free disk) CANNOT complete a full Yocto image build.** They will fail with `ENOSPC` (No space left on device).
- **Recommended Lowest-Friction Strategy for Windows**:
  1. Flash an official prebuilt **`nocturne-dev-image`** ONCE on Windows.
  2. Build your custom UI (`nocturne-ui`) and custom daemon (`nocturned`) for free in **GitHub Actions** (or Codespaces).
  3. Push them directly onto your running Car Thing over USB-CDC-NCM (`nocturne.local`) using the fast-loop script (`windows-fast-deploy.ps1`). Zero Yocto rebuilds required!
  4. Only rent a temporary Linux cloud VM (e.g., 160 GB NVMe, 16-32 GB RAM) if you later modify Linux kernel/systemd recipes or want a standalone custom `nocturne-prod-image` installer zip.

---

## 2. Initial Flash on Windows (`nocturne-dev-image` First)

> **BRICK RISK WARNING**: Full image flashing overwrites the Car Thing eMMC partitions and U-Boot environment.
> - Use a **direct motherboard USB-A data cable** (avoid flaky hubs or charge-only cables).
> - **NEVER unplug USB or let Windows sleep during flashing.**
> - Download and save a **known-good backup** (your stock backup or official Nocturne installer zip) on Windows before starting.

### Step A: Enter Amlogic Mask-ROM USB Mode (`1b8e:c003`)
1. Unplug the Car Thing from USB.
2. Hold down hardware **Preset Button 1** and **Preset Button 4** simultaneously on the top edge.
3. While holding both buttons, plug the USB cable into your Windows PC.
4. Keep holding for ~3 seconds, then release. The screen stays **completely black** — this is normal for Amlogic mask-rom mode (`USB VID:PID 1b8e:c003`).
   *(If your device is already running Nocturne over SSH, you can also enter mask-rom with `just -f image/Justfile reboot-to-maskrom`.)*

### Step B: Install the Windows USB Driver (One-Time) — or Flash Directly from Android
- **Path 1 — Terbium Web/Desktop Installer (Recommended for Windows Beginners)**:
  - Install the **Terbium Windows driver** (WinUSB for `1b8e:c003`) per the Terbium instructions.
  - Open Terbium in Chrome/Edge, select `mediathang-carthing-os.zip` (or `nocturne-dev-image-superbird-flashthing.zip`), and click Flash.
- **Path 2 — `flashthing-cli` (Command-Line Alternative)**:
  - Ensure WinUSB is bound to `1b8e:c003`, then run:
    ```powershell
    flashthing-cli .\nocturne-dev-image-superbird-flashthing.zip
    ```
  - To refresh only the U-Boot environment without wiping rootfs, use `nocturne-dev-image-superbird-flashthing-env-only.zip`.
- **Path 3 — Alternate: Flash Directly from Your Android Phone (Zero PC / Zero Drivers)**:
  - Works on **Android phones with Google Chrome** *(not supported on iPhone/iOS because iOS blocks WebUSB)*. Great fallback if Windows shows *Access Denied* driver errors.
  - Download `mediathang-carthing-os.zip` onto your phone, set screen timeout to **10+ minutes** (50%+ battery), and open **`https://terbium.app`** in **Chrome**.
  - Hold **Preset Button 1 + Preset Button 4** and plug the Car Thing straight into your phone with a **data-capable USB-C to USB-C cable** *(or USB-C OTG adapter + USB-A-to-C data cable)*.
  - Pick **`GX-CHIP`**, tap **OK** on Android's USB permission dialog, start the flash, and tap **OK** promptly on the **second** Android USB permission popup after the bootloader uploads. *(If USB power dips mid-write, place a small powered USB-C hub in between.)*

### Step C: Why `nocturne-dev-image` Before `nocturne-prod-image`
- **`nocturne-dev-image`** includes USB-CDC-NCM SSH (`nocturne.local`), VNC screen mirroring, and Chromium DevTools forwarding (`just -f image/Justfile cdp` -> `127.0.0.1:9223`).
- Switch to **`nocturne-prod-image`** only after your UI redesign and YouTube Music provider have run reliably in your car.

---

## 3. Fast Loop on Windows (No Yocto Rebuild Needed)

1. Push your fork changes (Phases 2-5) to GitHub.
2. Open your fork's **Actions** tab and download the two artifacts built automatically:
   - `nocturne-ui` -> extract to `C:\nocturne-artifacts\dist\`
   - `nocturned` -> extract to `C:\nocturne-artifacts\nocturned`
3. Plug your booted `nocturne-dev-image` Car Thing into Windows via USB (it enumerates as a USB-CDC-NCM network adapter reachable at `nocturne.local`).
4. Run the zero-install PowerShell script in `fork-patches/phase6/windows-fast-deploy.ps1`:
   ```powershell
   .\windows-fast-deploy.ps1 -UiDistPath "C:\nocturne-artifacts\dist" -DaemonPath "C:\nocturne-artifacts\nocturned"
   ```
   - Safely backs up `/var/lib/bandaid/nocturne/daemon/nocturned.current` -> `nocturned.previous` before swapping!
   - Never touches GPT tables, bootloader, or A/B rootfs partitions (zero brick risk).

---

## 4. Full Local-Fork Yocto Build (Optional — Cloud Linux VM Only)

If you ever need a full custom `.swu` or `flashthing.zip` containing your fork baked into rootfs, spin up a Linux VM with **160+ GB disk and 16+ GB RAM**, install Docker + `just` + `kas`, and run:

```bash
# Required for fork builds without upstream's private RSA release key:
export NOCTURNE_SWUPDATE_SIGNING_MODE=development-unsigned

# Builds using image/kas/nocturne-local.yml (mounts your monorepo at /monorepo via EXTERNALSRC):
just -f image/Justfile build nocturne-local
```
*Output artifacts land in:* `image/build/tmp/deploy/images/superbird/nocturne-dev-image-superbird-flashthing.zip` (and `.swu`).

---

## 5. A/B OTA Slot Rollback & Emergency Recovery Plan

### Automatic A/B OS Rollback (Verified in `usenocturne/nocturne`)
- Nocturne uses **A/B partitions with `libswupdate`**.
- An `image` OTA writes strictly to the **inactive** root partition, flips `slot_active` in U-Boot env, and waits for you to reboot from Settings.
- **Automatic Safety Net**: If the newly flashed slot fails to come up **3 consecutive times**, U-Boot automatically rolls back `slot_active` to the last working slot.

### Instant Rollback by Failure Type

| What Broke? | Risk Level | Fastest Recovery on Windows |
|---|---|---|
| New `nocturned` crashes or fails to connect | Low (No Brick) | Run `.\windows-fast-deploy.ps1 -Rollback` to restore `nocturned.previous` and restart the daemon. |
| New UI bundle renders blank screen | Low (No Brick) | Re-push last good `nocturne-ui` `dist/` folder with `windows-fast-deploy.ps1 -UiDistPath ...` or clear the bandaid webapp override over SSH. |
| Bad full `.swu` OTA update | Low | Let the device reboot 3 times — U-Boot automatically reverts to the previous A/B slot. |
| Device hangs at boot / completely unbootable | Recoverable via Mask-ROM | Unplug USB, hold **Preset 1 + Preset 4**, plug into Windows (`1b8e:c003`), and flash a known-good official `nocturne-dev-image-superbird-flashthing.zip` (or your stock backup) via Terbium or `flashthing-cli`. |

---

## Legal & Trademark Reminder
- Keep GPL-3.0 (`LICENSE`) and credit to `usenocturne/nocturne` in your fork's README.
- "Spotify" and "Car Thing" are trademarks of Spotify AB; "Google" and "YouTube Music" are trademarks of Google LLC. This custom fork is independent and not affiliated with or endorsed by Spotify AB, Google LLC, or YouTube.
