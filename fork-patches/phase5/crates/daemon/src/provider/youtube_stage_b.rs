//! Phase 5: YouTube Music Stage B (Catalog Search, Browse, Playlists & Intent Handoff).
//!
//! Destination in your Nocturne fork: `crates/daemon/src/provider/youtube_stage_b.rs`
//! Export from `crates/daemon/src/provider/mod.rs` with: `pub mod youtube_stage_b;`
//!
//! Design & safety guarantees:
//! - Zero new Cargo dependencies (uses only std + serde/serde_json/anyhow already in Cargo.toml).
//! - Zero audio stream extraction, ripping, or caching. All playable items are validated
//!   official `https://music.youtube.com/...` URLs handed to the Android companion, which
//!   launches the official YouTube Music app via `Intent.ACTION_VIEW`.
//! - Bounded in-memory catalog cache tailored for Car Thing RAM limits (max 24 search
//!   entries, max 48 playlists, 5-minute TTL) with automatic fallback to Stage A capabilities
//!   if the unofficial InnerTube adapter reports rate limiting or schema breakage.

use std::collections::VecDeque;
use std::time::{Duration, Instant};

use anyhow::{bail, Result};
use libnocturne::provider::{
    NormalizedPlaylist, NormalizedTrack, ProviderAvailability, ProviderCapabilities, ProviderId,
};
use serde::{Deserialize, Serialize};

const MAX_CACHED_SEARCHES: usize = 24;
const MAX_PLAYLISTS: usize = 48;
const CACHE_TTL: Duration = Duration::from_secs(300);

/// Stage B catalog mode reported by the Android 14 companion over SPP.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum StageBCatalogMode {
    /// Stage A only: no catalog adapter connected.
    Disabled,
    /// "Do Less" fallback: user-curated static YouTube Music playlist shortcuts (zero scraping).
    StaticShortcuts,
    /// Full Stage B: isolated unofficial InnerTube catalog adapter on Android 14.
    UnofficialInnerTube,
}

/// Request sent from `nocturned` over the existing SPP link to the Android 14 companion.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case", tag = "op")]
pub enum CompanionCatalogRequest {
    Search { query: String, limit: u8 },
    ListPlaylists { limit: u8 },
    OpenExternalUri { uri: String },
}

/// Response returned from the Android 14 companion over SPP.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case", tag = "status")]
pub enum CompanionCatalogResponse {
    Tracks {
        mode: StageBCatalogMode,
        items: Vec<NormalizedTrack>,
    },
    Playlists {
        mode: StageBCatalogMode,
        items: Vec<NormalizedPlaylist>,
    },
    Opened {
        uri: String,
    },
    RateLimited {
        retry_after_secs: u64,
    },
    AdapterBroken {
        reason: String,
    },
}

struct CachedSearch {
    normalized_query: String,
    tracks: Vec<NormalizedTrack>,
    stored_at: Instant,
}

/// Bounded Stage B state held inside `YouTubeMusicProvider`.
pub struct YouTubeStageBCatalog {
    mode: StageBCatalogMode,
    availability: ProviderAvailability,
    playlists: Vec<NormalizedPlaylist>,
    playlists_updated_at: Option<Instant>,
    search_cache: VecDeque<CachedSearch>,
}

impl Default for YouTubeStageBCatalog {
    fn default() -> Self {
        Self::new()
    }
}

impl YouTubeStageBCatalog {
    pub fn new() -> Self {
        Self {
            mode: StageBCatalogMode::Disabled,
            availability: ProviderAvailability::Ready,
            playlists: Vec::new(),
            playlists_updated_at: None,
            search_cache: VecDeque::new(),
        }
    }

    pub fn mode(&self) -> StageBCatalogMode {
        self.mode
    }

    pub fn availability(&self) -> ProviderAvailability {
        self.availability
    }

    /// Advertises exact capabilities so the Car Thing UI hides or disables features
    /// cleanly when running Stage A, Static Shortcuts, or degraded InnerTube mode.
    pub fn effective_capabilities(&self) -> ProviderCapabilities {
        if self.availability == ProviderAvailability::RateLimited
            || self.availability == ProviderAvailability::Unavailable
        {
            return ProviderCapabilities::youtube_music_stage_a();
        }

        match self.mode {
            StageBCatalogMode::Disabled => ProviderCapabilities::youtube_music_stage_a(),
            StageBCatalogMode::StaticShortcuts => ProviderCapabilities {
                transport: true,
                search: true,
                browse: true,
                playlists: true,
                queue: false,
                artwork: true,
            },
            StageBCatalogMode::UnofficialInnerTube => {
                ProviderCapabilities::youtube_music_stage_b()
            }
        }
    }

    /// Records the catalog mode negotiated during companion handshake.
    pub fn set_mode(&mut self, mode: StageBCatalogMode) {
        self.mode = mode;
        if mode != StageBCatalogMode::Disabled {
            self.availability = ProviderAvailability::Ready;
        }
    }

    /// Returns cached search tracks if fresh, avoiding redundant phone round-trips.
    pub fn cached_search(&mut self, query: &str, now: Instant) -> Option<Vec<NormalizedTrack>> {
        let key = normalize_query(query);
        self.evict_expired(now);
        self.search_cache
            .iter()
            .find(|entry| entry.normalized_query == key)
            .map(|entry| entry.tracks.clone())
    }

    /// Stores validated search results from the Android companion into the bounded cache.
    pub fn ingest_search_results(
        &mut self,
        query: &str,
        mode: StageBCatalogMode,
        tracks: Vec<NormalizedTrack>,
        now: Instant,
    ) {
        let key = normalize_query(query);
        self.mode = mode;
        self.availability = ProviderAvailability::Ready;

        let sanitized: Vec<NormalizedTrack> = tracks
            .into_iter()
            .filter(|t| t.provider == ProviderId::YouTubeMusic)
            .filter(|t| {
                t.external_uri
                    .as_deref()
                    .map(is_allowed_youtube_music_uri)
                    .unwrap_or(false)
            })
            .take(20)
            .collect();

        self.search_cache
            .retain(|entry| entry.normalized_query != key);
        if self.search_cache.len() >= MAX_CACHED_SEARCHES {
            self.search_cache.pop_front();
        }
        self.search_cache.push_back(CachedSearch {
            normalized_query: key,
            tracks: sanitized,
            stored_at: now,
        });
    }

    /// Stores validated playlists (either from Static Shortcuts or InnerTube).
    pub fn ingest_playlists(
        &mut self,
        mode: StageBCatalogMode,
        playlists: Vec<NormalizedPlaylist>,
        now: Instant,
    ) {
        self.mode = mode;
        self.availability = ProviderAvailability::Ready;
        self.playlists = playlists
            .into_iter()
            .filter(|p| p.provider == ProviderId::YouTubeMusic)
            .filter(|p| {
                p.external_uri
                    .as_deref()
                    .map(is_allowed_youtube_music_uri)
                    .unwrap_or(false)
            })
            .take(MAX_PLAYLISTS)
            .collect();
        self.playlists_updated_at = Some(now);
    }

    /// Returns cached playlists if populated and within TTL (or indefinitely for StaticShortcuts).
    pub fn playlists(&self, now: Instant) -> Option<&[NormalizedPlaylist]> {
        let updated = self.playlists_updated_at?;
        if self.mode == StageBCatalogMode::StaticShortcuts
            || now.saturating_duration_since(updated) <= CACHE_TTL
        {
            Some(&self.playlists)
        } else {
            None
        }
    }

    /// Gracefully degrades Stage B to Stage A transport when InnerTube breaks or rate-limits.
    pub fn record_catalog_error(&mut self, response: &CompanionCatalogResponse) {
        match response {
            CompanionCatalogResponse::RateLimited { .. } => {
                self.availability = ProviderAvailability::RateLimited;
            }
            CompanionCatalogResponse::AdapterBroken { .. } => {
                self.availability = ProviderAvailability::Unavailable;
            }
            _ => {}
        }
    }

    /// Validates an outbound external URI before forwarding `OpenExternalUri` to Android 14.
    pub fn build_open_uri_request(&self, uri: &str) -> Result<CompanionCatalogRequest> {
        let trimmed = uri.trim();
        if !is_allowed_youtube_music_uri(trimmed) {
            bail!(
                "Rejected URI for YouTube Music handoff; only official https://music.youtube.com/ watch, playlist, or browse links are allowed"
            );
        }
        Ok(CompanionCatalogRequest::OpenExternalUri {
            uri: trimmed.to_string(),
        })
    }

    fn evict_expired(&mut self, now: Instant) {
        self.search_cache
            .retain(|entry| now.saturating_duration_since(entry.stored_at) <= CACHE_TTL);
    }
}

/// Strict allowlist ensuring the Car Thing can only ask Android to open official
/// YouTube Music web/app deep links (never arbitrary URLs, file://, or stream endpoints).
pub fn is_allowed_youtube_music_uri(uri: &str) -> bool {
    let Some(path) = uri.strip_prefix("https://music.youtube.com/") else {
        return false;
    };

    if path.is_empty() || path.contains(char::is_whitespace) || path.contains("..") {
        return false;
    }

    path.starts_with("watch?v=")
        || path.starts_with("playlist?list=")
        || path.starts_with("browse/")
        || path.starts_with("channel/")
}

fn normalize_query(query: &str) -> String {
    query.trim().to_lowercase()
}

#[cfg(test)]
mod tests {
    use super::*;
    use libnocturne::provider::NormalizedArtist;

    fn sample_track(id: &str, uri: &str) -> NormalizedTrack {
        NormalizedTrack {
            id: id.to_string(),
            title: format!("Track {id}"),
            artists: vec![NormalizedArtist {
                id: "artist-1".to_string(),
                name: "Sample Artist".to_string(),
            }],
            album: None,
            duration_ms: 210_000,
            artwork_url: None,
            provider: ProviderId::YouTubeMusic,
            external_uri: Some(uri.to_string()),
        }
    }

    #[test]
    fn validates_only_official_youtube_music_deep_links() {
        assert!(is_allowed_youtube_music_uri(
            "https://music.youtube.com/watch?v=dQw4w9WgXcQ"
        ));
        assert!(is_allowed_youtube_music_uri(
            "https://music.youtube.com/playlist?list=RDCLAK5uy_example"
        ));
        assert!(!is_allowed_youtube_music_uri("http://music.youtube.com/watch?v=abc"));
        assert!(!is_allowed_youtube_music_uri("https://evil.example/watch?v=abc"));
        assert!(!is_allowed_youtube_music_uri("https://googlevideo.com/videoplayback?id=1"));
        assert!(!is_allowed_youtube_music_uri("intent://music.youtube.com/#Intent;end"));
    }

    #[test]
    fn degrades_gracefully_to_stage_a_when_innertube_rate_limits() {
        let mut catalog = YouTubeStageBCatalog::new();
        catalog.set_mode(StageBCatalogMode::UnofficialInnerTube);
        assert!(catalog.effective_capabilities().search);
        assert!(catalog.effective_capabilities().playlists);

        catalog.record_catalog_error(&CompanionCatalogResponse::RateLimited {
            retry_after_secs: 60,
        });
        let degraded = catalog.effective_capabilities();
        assert!(degraded.transport);
        assert!(degraded.artwork);
        assert!(!degraded.search);
        assert!(!degraded.playlists);
    }

    #[test]
    fn filters_non_official_uris_and_enforces_cache_bound() {
        let mut catalog = YouTubeStageBCatalog::new();
        let now = Instant::now();

        catalog.ingest_search_results(
            "  Synthwave ",
            StageBCatalogMode::UnofficialInnerTube,
            vec![
                sample_track("ok", "https://music.youtube.com/watch?v=valid123"),
                sample_track("bad", "https://googlevideo.com/videoplayback?stream=1"),
            ],
            now,
        );

        let cached = catalog
            .cached_search("synthwave", now)
            .expect("query should be cached case-insensitively");
        assert_eq!(cached.len(), 1);
        assert_eq!(cached[0].id, "ok");

        for i in 0..(MAX_CACHED_SEARCHES + 6) {
            catalog.ingest_search_results(
                &format!("query-{i}"),
                StageBCatalogMode::StaticShortcuts,
                vec![sample_track("ok", "https://music.youtube.com/watch?v=valid123")],
                now,
            );
        }
        assert!(catalog.search_cache.len() <= MAX_CACHED_SEARCHES);
    }

    #[test]
    fn rejects_disallowed_external_uri_requests() {
        let catalog = YouTubeStageBCatalog::new();
        assert!(catalog
            .build_open_uri_request("https://music.youtube.com/playlist?list=PL123")
            .is_ok());
        assert!(catalog
            .build_open_uri_request("https://example.com/phishing")
            .is_err());
    }
}
