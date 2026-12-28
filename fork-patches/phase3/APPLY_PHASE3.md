# Phase 3: Provider Abstraction, Wire Schema & Codegen Guide

Follow these steps inside **GitHub Codespaces** on your fork of `usenocturne/nocturne` (no local Rust, Bun, or Docker install required on Windows).

## What Phase 3 Adds (Zero Spotify Regressions)
- **`crates/shared/src/provider.rs`**: Normalized `ProviderId`, `ProviderCapabilities`, `NormalizedTrack`, `NormalizedAlbum`, `NormalizedArtist`, `NormalizedPlaylist`, `NormalizedPlaybackState`, and `TransportCommand` with unit tests.
- **`crates/daemon/src/provider/mod.rs`**: Idiomatic `MusicProvider` trait (using `async-trait` already in `crates/daemon/Cargo.toml`), a regression-safe `SpotifyLegacyProvider`, an isolated `YouTubeMusicProvider` shell (Stage A ready), and `ProviderRegistry` persisting the user's last provider in `/var/lib/nocturne/active-provider.json`.
- **`tools/codegen/src/dispatch/inventory.rs`**: Additive `Family::Provider` wire methods (`provider.list`, `provider.active.get`, `provider.active.set`, `provider.playback.state`, `provider.playback.command`, `provider.browse`, `provider.search`) and `provider.state.changed` event.
- **`packages/ui/src/hooks/useMusicProvider.ts`**: UI hook that keeps Spotify on its existing `useSpotifyWebSocket` path while enabling clean switching to YouTube Music.

## Step-by-Step Apply Commands (in GitHub Codespaces)

1. **Create a clean Phase 3 branch** so `main` always stays known-good:
   ```bash
   git checkout -b feat/phase3-provider-abstraction
   ```

2. **Copy the Phase 3 files into your Nocturne fork**:
   - Copy `fork-patches/phase3/crates/shared/src/provider.rs` -> `crates/shared/src/provider.rs`
   - Add `pub mod provider;` to `crates/shared/src/lib.rs`
   - Copy `fork-patches/phase3/crates/daemon/src/provider/mod.rs` -> `crates/daemon/src/provider/mod.rs`
   - Add `mod provider;` to `crates/daemon/src/main.rs`
   - Apply the additive `Family::Provider` entries from `fork-patches/phase3/tools/codegen/provider_inventory_patch.rs` into `tools/codegen/src/dispatch/inventory.rs` (and wire `Family::Provider => "provider"` in `tools/codegen/src/dispatch/{plan,rust,typescript,swift,kotlin}.rs`)
   - Copy `fork-patches/phase3/packages/ui/src/hooks/useMusicProvider.ts` -> `packages/ui/src/hooks/useMusicProvider.ts`

3. **Regenerate all Rust, TypeScript, Swift, and Kotlin bindings** (never edit `crates/shared/generated/**` by hand):
   ```bash
   just codegen
   ```
   *What you should see:* Updated files under `crates/shared/generated/{rust,ts,swift,kotlin}/provider.*` and updated `mod.rs` exports with zero errors.

4. **Run every mandatory Nocturne verification gate**:
   ```bash
   just codegen-check
   just lint
   just test
   just ui-lint
   just ui-build
   ```
   *How to verify it worked:*
   - `just codegen-check` exits `0` (proving checked-in bindings match `inventory.rs` deterministically).
   - `just lint` passes `cargo clippy --workspace -- -D warnings` and `cargo fmt --check`.
   - `just test` passes all existing Spotify wire snapshot tests (`spotify_wire_snapshot_test`, `protocol_fragmentation_test`) PLUS the new `provider` serialization and `ProviderRegistry` persistence tests.
   - `just ui-lint` and `just ui-build` compile `packages/ui/dist` cleanly with Bun.

## Safety & Licensing Verification
- Zero new Cargo dependencies added (GPL-3.0 compatible, aarch64 cross-compile safe).
- `packages/ui/src/hooks/useSubscription.ts` and all existing `spotify.*` handlers remain untouched.
- No credentials, cookies, tokens, or audio stream extractors exist anywhere in these files.
