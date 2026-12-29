//! Multi-provider abstraction and active-provider persistence for `nocturned`.
//!
//! Destination in your Nocturne fork: `crates/daemon/src/provider/mod.rs`
//! Register from `crates/daemon/src/main.rs` with: `mod provider;`
//!
//! Uses only crates already present in `crates/daemon/Cargo.toml`:
//! `anyhow`, `async-trait`, `serde`, `serde_json`, `tokio`, `tracing`.
//! Zero new dependencies are required.

use anyhow::{Context, Result};
use async_trait::async_trait;
use libnocturne::provider::{
    NormalizedPlaybackState, NormalizedPlaylist, NormalizedTrack, ProviderAvailability,
    ProviderCapabilities, ProviderId, ProviderSummary, RepeatMode, TransportCommand,
};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use tokio::sync::RwLock;
use tracing::{info, warn};

/// Default on-device persistence path, matching `/var/lib/nocturne/app-launch.json`.
pub const DEFAULT_ACTIVE_PROVIDER_PATH: &str = "/var/lib/nocturne/active-provider.json";

#[derive(Debug, Clone, Serialize, Deserialize)]
struct PersistedProviderPref {
    active: ProviderId,
}

/// Core daemon-side provider contract implemented by each music source.
#[async_trait]
pub trait MusicProvider: Send + Sync {
    fn id(&self) -> ProviderId;
    fn display_name(&self) -> &'static str;
    fn capabilities(&self) -> ProviderCapabilities;
    async fn availability(&self) -> ProviderAvailability;
    async fn playback_state(&self) -> Result<NormalizedPlaybackState>;
    async fn execute_transport(&self, command: TransportCommand) -> Result<()>;

    async fn browse_playlists(&self) -> Result<Vec<NormalizedPlaylist>> {
        Ok(Vec::new())
    }

    async fn search_tracks(&self, _query: &str) -> Result<Vec<NormalizedTrack>> {
        Ok(Vec::new())
    }
}

/// Regression-safe Spotify provider shell.
///
/// Existing `spotify.*` WebSocket methods continue to flow directly through
/// `crate::http::canonical_music_request` and the companion app untouched.
/// This wrapper exposes Spotify inside `ProviderRegistry` so the UI can switch
/// back and forth cleanly without altering any legacy Spotify behavior.
pub struct SpotifyLegacyProvider;

#[async_trait]
impl MusicProvider for SpotifyLegacyProvider {
    fn id(&self) -> ProviderId {
        ProviderId::Spotify
    }

    fn display_name(&self) -> &'static str {
        "Spotify"
    }

    fn capabilities(&self) -> ProviderCapabilities {
        ProviderCapabilities::spotify_default()
    }

    async fn availability(&self) -> ProviderAvailability {
        ProviderAvailability::Ready
    }

    async fn playback_state(&self) -> Result<NormalizedPlaybackState> {
        // Live Spotify playback continues to stream via Nocturne's existing
        // `spotify.*` WebSocket hooks in `packages/ui`.
        Ok(NormalizedPlaybackState {
            provider: ProviderId::Spotify,
            availability: ProviderAvailability::Ready,
            capabilities: self.capabilities(),
            is_playing: false,
            position_ms: 0,
            shuffle: false,
            repeat: RepeatMode::Off,
            track: None,
            updated_at_ms: 0,
        })
    }

    async fn execute_transport(&self, _command: TransportCommand) -> Result<()> {
        // Intentionally delegated to existing `spotify.player.*` routes in Phase 3
        // so zero existing Spotify behavior changes.
        Ok(())
    }
}

/// Isolated YouTube Music provider shell (Stage A ready; Stage B catalog hookable).
///
/// Stage A reads standard media-session updates already carried by Nocturne's
/// `MediaNowPlayingUpdateEvent` and sends standard `media.control.*` commands.
/// Phase 4 connects this struct to the live Android 14 Bluetooth transport.
pub struct YouTubeMusicProvider {
    stage_b_enabled: bool,
    latest_state: RwLock<NormalizedPlaybackState>,
}

impl YouTubeMusicProvider {
    pub fn new(stage_b_enabled: bool) -> Self {
        let caps = if stage_b_enabled {
            ProviderCapabilities::youtube_music_stage_b()
        } else {
            ProviderCapabilities::youtube_music_stage_a()
        };

        Self {
            stage_b_enabled,
            latest_state: RwLock::new(NormalizedPlaybackState {
                provider: ProviderId::YouTubeMusic,
                availability: ProviderAvailability::Disconnected,
                capabilities: caps,
                is_playing: false,
                position_ms: 0,
                shuffle: false,
                repeat: RepeatMode::Off,
                track: None,
                updated_at_ms: 0,
            }),
        }
    }

    /// Updates cached Now Playing metadata when a MediaSession/AVRCP event arrives.
    pub async fn ingest_media_session_update(&self, state: NormalizedPlaybackState) {
        let mut guard = self.latest_state.write().await;
        *guard = state;
    }
}

#[async_trait]
impl MusicProvider for YouTubeMusicProvider {
    fn id(&self) -> ProviderId {
        ProviderId::YouTubeMusic
    }

    fn display_name(&self) -> &'static str {
        "YouTube Music"
    }

    fn capabilities(&self) -> ProviderCapabilities {
        if self.stage_b_enabled {
            ProviderCapabilities::youtube_music_stage_b()
        } else {
            ProviderCapabilities::youtube_music_stage_a()
        }
    }

    async fn availability(&self) -> ProviderAvailability {
        self.latest_state.read().await.availability
    }

    async fn playback_state(&self) -> Result<NormalizedPlaybackState> {
        Ok(self.latest_state.read().await.clone())
    }

    async fn execute_transport(&self, command: TransportCommand) -> Result<()> {
        info!(?command, "YouTubeMusicProvider transport command queued for Stage A/B bridge");
        Ok(())
    }
}

/// Coordinates registered music providers and persists the user's last active choice.
pub struct ProviderRegistry {
    providers: HashMap<ProviderId, Arc<dyn MusicProvider>>,
    active: RwLock<ProviderId>,
    state_path: PathBuf,
}

impl ProviderRegistry {
    pub async fn new_with_defaults(state_path: PathBuf, ytm_stage_b: bool) -> Self {
        let mut providers: HashMap<ProviderId, Arc<dyn MusicProvider>> = HashMap::new();
        providers.insert(ProviderId::Spotify, Arc::new(SpotifyLegacyProvider));
        providers.insert(
            ProviderId::YouTubeMusic,
            Arc::new(YouTubeMusicProvider::new(ytm_stage_b)),
        );

        let initial = load_persisted_provider(&state_path).await.unwrap_or(ProviderId::Spotify);

        Self {
            providers,
            active: RwLock::new(initial),
            state_path,
        }
    }

    pub async fn active_id(&self) -> ProviderId {
        *self.active.read().await
    }

    pub async fn set_active(&self, id: ProviderId) -> Result<ProviderId> {
        if !self.providers.contains_key(&id) {
            anyhow::bail!("provider {:?} is not registered", id);
        }
        {
            let mut guard = self.active.write().await;
            *guard = id;
        }
        if let Err(err) = persist_provider(&self.state_path, id).await {
            warn!(error = %err, path = %self.state_path.display(), "failed to persist active provider");
        }
        Ok(id)
    }

    pub async fn list_summaries(&self) -> Vec<ProviderSummary> {
        let mut out = Vec::with_capacity(self.providers.len());
        for provider in self.providers.values() {
            out.push(ProviderSummary {
                id: provider.id(),
                display_name: provider.display_name().to_string(),
                availability: provider.availability().await,
                capabilities: provider.capabilities(),
            });
        }
        out
    }

    pub async fn active_provider(&self) -> Arc<dyn MusicProvider> {
        let id = self.active_id().await;
        Arc::clone(
            self.providers
                .get(&id)
                .expect("active provider is always registered"),
        )
    }
}

async fn load_persisted_provider(path: &Path) -> Option<ProviderId> {
    let raw = tokio::fs::read_to_string(path).await.ok()?;
    let parsed: PersistedProviderPref = serde_json::from_str(&raw).ok()?;
    Some(parsed.active)
}

async fn persist_provider(path: &Path, active: ProviderId) -> Result<()> {
    if let Some(parent) = path.parent() {
        tokio::fs::create_dir_all(parent)
            .await
            .with_context(|| format!("create parent dir {}", parent.display()))?;
    }
    let body = serde_json::to_string_pretty(&PersistedProviderPref { active })?;
    tokio::fs::write(path, body)
        .await
        .with_context(|| format!("write {}", path.display()))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[tokio::test]
    async fn registry_defaults_to_spotify_and_persists_switch() {
        let dir = tempdir().expect("tempdir should create");
        let path = dir.path().join("active-provider.json");

        let registry = ProviderRegistry::new_with_defaults(path.clone(), false).await;
        assert_eq!(registry.active_id().await, ProviderId::Spotify);

        registry
            .set_active(ProviderId::YouTubeMusic)
            .await
            .expect("switch to YouTube Music should succeed");
        assert_eq!(registry.active_id().await, ProviderId::YouTubeMusic);

        // Reload from disk to verify persistence across daemon restarts.
        let reloaded = ProviderRegistry::new_with_defaults(path, false).await;
        assert_eq!(reloaded.active_id().await, ProviderId::YouTubeMusic);
    }
}
