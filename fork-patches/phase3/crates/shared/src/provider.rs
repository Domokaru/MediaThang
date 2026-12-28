//! Normalized multi-provider music schema for Nocturne.
//!
//! Destination in your Nocturne fork: `crates/shared/src/provider.rs`
//! Expose from `crates/shared/src/lib.rs` with: `pub mod provider;`
//!
//! Design rules:
//! - Spotify remains regression-safe via existing `spotify.*` wire methods.
//! - YouTube Music is isolated behind this normalized model and never bypasses
//!   Nocturne API licensing or entitlement checks.
//! - No audio stream URLs or download links exist in this schema; playback
//!   always stays inside the official mobile app on Android/iOS.

use serde::{Deserialize, Serialize};

/// Supported music providers selectable by the user.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum ProviderId {
    #[default]
    Spotify,
    #[serde(rename = "youtube_music")]
    YouTubeMusic,
}

/// Feature capability flags advertised by each provider.
///
/// The Car Thing UI reads these flags instead of hardcoding provider names,
/// allowing Stage A YouTube Music (transport + now-playing only) to degrade
/// gracefully without broken browse or search screens.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderCapabilities {
    pub transport: bool,
    pub search: bool,
    pub browse: bool,
    pub playlists: bool,
    pub queue: bool,
    pub artwork: bool,
}

impl ProviderCapabilities {
    /// Full capability set matching Nocturne's existing Spotify integration.
    pub const fn spotify_default() -> Self {
        Self {
            transport: true,
            search: true,
            browse: true,
            playlists: true,
            queue: true,
            artwork: true,
        }
    }

    /// Stage A YouTube Music: standard Android MediaSession / AVRCP metadata
    /// and transport controls with zero unofficial API dependency.
    pub const fn youtube_music_stage_a() -> Self {
        Self {
            transport: true,
            search: false,
            browse: false,
            playlists: false,
            queue: false,
            artwork: true,
        }
    }

    /// Stage B YouTube Music: adds catalog browse, playlists, and search via
    /// an isolated Android companion adapter plus official-app Intent handoff.
    pub const fn youtube_music_stage_b() -> Self {
        Self {
            transport: true,
            search: true,
            browse: true,
            playlists: true,
            queue: false,
            artwork: true,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NormalizedArtist {
    pub id: String,
    pub name: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NormalizedAlbum {
    pub id: String,
    pub title: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub artwork_url: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NormalizedTrack {
    pub id: String,
    pub title: String,
    pub artists: Vec<NormalizedArtist>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub album: Option<NormalizedAlbum>,
    pub duration_ms: u64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub artwork_url: Option<String>,
    pub provider: ProviderId,
    /// Deep-link URI or platform identifier handed to the official phone app
    /// (for example `https://music.youtube.com/watch?v=...` or `spotify:track:...`).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub external_uri: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NormalizedPlaylist {
    pub id: String,
    pub title: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub subtitle: Option<String>,
    pub track_count: u32,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub artwork_url: Option<String>,
    pub provider: ProviderId,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub external_uri: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum RepeatMode {
    #[default]
    Off,
    Context,
    Track,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ProviderAvailability {
    Ready,
    Disconnected,
    RateLimited,
    Unavailable,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NormalizedPlaybackState {
    pub provider: ProviderId,
    pub availability: ProviderAvailability,
    pub capabilities: ProviderCapabilities,
    pub is_playing: bool,
    pub position_ms: u64,
    pub shuffle: bool,
    pub repeat: RepeatMode,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub track: Option<NormalizedTrack>,
    /// Monotonic server timestamp in milliseconds for client progress interpolation.
    pub updated_at_ms: u64,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case", tag = "action")]
pub enum TransportCommand {
    Play,
    Pause,
    TogglePlayPause,
    Next,
    Previous,
    Seek { position_ms: u64 },
    SetShuffle { enabled: bool },
    SetRepeat { mode: RepeatMode },
    OpenExternalUri { uri: String },
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderSummary {
    pub id: ProviderId,
    pub display_name: String,
    pub availability: ProviderAvailability,
    pub capabilities: ProviderCapabilities,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn provider_id_serializes_cleanly() {
        let encoded = serde_json::to_string(&ProviderId::YouTubeMusic)
            .expect("ProviderId should serialize");
        assert_eq!(encoded, "\"youtube_music\"");

        let spotify = serde_json::to_string(&ProviderId::Spotify)
            .expect("ProviderId::Spotify should serialize");
        assert_eq!(spotify, "\"spotify\"");
    }

    #[test]
    fn stage_a_capabilities_disable_unofficial_catalog_features() {
        let caps = ProviderCapabilities::youtube_music_stage_a();
        assert!(caps.transport);
        assert!(caps.artwork);
        assert!(!caps.search);
        assert!(!caps.browse);
        assert!(!caps.playlists);
        assert!(!caps.queue);
    }

    #[test]
    fn playback_state_round_trips_cleanly() {
        let state = NormalizedPlaybackState {
            provider: ProviderId::YouTubeMusic,
            availability: ProviderAvailability::Ready,
            capabilities: ProviderCapabilities::youtube_music_stage_a(),
            is_playing: true,
            position_ms: 42_000,
            shuffle: false,
            repeat: RepeatMode::Off,
            track: Some(NormalizedTrack {
                id: "ytm-sample".to_string(),
                title: "Sodium Rain".to_string(),
                artists: vec![NormalizedArtist {
                    id: "artist-1".to_string(),
                    name: "Kestrel".to_string(),
                }],
                album: Some(NormalizedAlbum {
                    id: "album-1".to_string(),
                    title: "Midnight Telemetry".to_string(),
                    artwork_url: None,
                }),
                duration_ms: 238_000,
                artwork_url: None,
                provider: ProviderId::YouTubeMusic,
                external_uri: Some("https://music.youtube.com/watch?v=sample".to_string()),
            }),
            updated_at_ms: 1_700_000_000_000,
        };

        let json = serde_json::to_string(&state).expect("playback state should serialize");
        let decoded: NormalizedPlaybackState =
            serde_json::from_str(&json).expect("playback state should deserialize");
        assert_eq!(decoded, state);
    }
}
