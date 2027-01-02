//! Phase 4: YouTube Music Stage A bridge (Now Playing + Transport).
//!
//! Destination in your Nocturne fork: `crates/daemon/src/provider/youtube_stage_a.rs`
//! Declare inside `crates/daemon/src/provider/mod.rs` with: `pub mod youtube_stage_a;`
//!
//! Stage A goals:
//! - Zero unofficial YouTube API calls, zero credentials/cookies, zero audio ripping.
//! - Parses `libnocturne::generated::media_control::MediaNowPlayingUpdateEvent`
//!   using PascalCase, snake_case, and camelCase keys (per Nocturne `AGENTS.md`).
//! - Maps normalized `TransportCommand` actions onto Nocturne's existing
//!   `media.control.*` wire commands so the official YouTube Music app on Android 14
//!   handles all audio playback cleanly.

use libnocturne::generated::media_control::MediaNowPlayingUpdateEvent;
use libnocturne::provider::{
    NormalizedAlbum, NormalizedArtist, NormalizedPlaybackState, NormalizedTrack,
    ProviderAvailability, ProviderCapabilities, ProviderId, RepeatMode, TransportCommand,
};
use serde_json::Value;
use std::time::{SystemTime, UNIX_EPOCH};

/// Official YouTube Music Android package identifier.
pub const YOUTUBE_MUSIC_ANDROID_PACKAGE: &str = "com.google.android.apps.youtube.music";

/// Extracts a string field accepting PascalCase, snake_case, and camelCase aliases.
fn first_str<'a>(obj: Option<&'a Value>, keys: &[&str]) -> Option<&'a str> {
    let map = obj?.as_object()?;
    for key in keys {
        if let Some(val) = map.get(*key).and_then(Value::as_str) {
            let trimmed = val.trim();
            if !trimmed.is_empty() {
                return Some(trimmed);
            }
        }
    }
    None
}

/// Extracts an integer/float millisecond value accepting seconds or milliseconds fields.
fn first_u64(obj: Option<&Value>, keys: &[&str]) -> Option<u64> {
    let map = obj?.as_object()?;
    for key in keys {
        if let Some(val) = map.get(*key) {
            if let Some(n) = val.as_u64() {
                return Some(n);
            }
            if let Some(f) = val.as_f64() {
                if f.is_finite() && f >= 0.0 {
                    return Some(f.round() as u64);
                }
            }
        }
    }
    None
}

fn first_bool(obj: Option<&Value>, keys: &[&str]) -> Option<bool> {
    let map = obj?.as_object()?;
    for key in keys {
        if let Some(b) = map.get(*key).and_then(Value::as_bool) {
            return Some(b);
        }
    }
    None
}

fn now_unix_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

/// Checks whether a `MediaNowPlayingUpdateEvent` originated from the official
/// YouTube Music Android app (or an explicit YouTube Music companion tag).
pub fn is_youtube_music_session(event: &MediaNowPlayingUpdateEvent) -> bool {
    let pkg = first_str(
        event.playback_attributes.as_ref(),
        &[
            "PlaybackAppBundleID",
            "playback_app_bundle_id",
            "playbackAppBundleId",
            "package_name",
            "packageName",
            "app_id",
            "appId",
        ],
    );
    matches!(
        pkg,
        Some(YOUTUBE_MUSIC_ANDROID_PACKAGE) | Some("youtube_music")
    )
}

/// Parses a Nocturne `MediaNowPlayingUpdateEvent` into a Stage A
/// `NormalizedPlaybackState` for `YouTubeMusicProvider`.
pub fn parse_stage_a_update(
    event: &MediaNowPlayingUpdateEvent,
    artwork_url: Option<String>,
) -> NormalizedPlaybackState {
    let item = event.media_item_attributes.as_ref();
    let playback = event.playback_attributes.as_ref();

    let title = first_str(
        item,
        &["MediaItemTitle", "media_item_title", "title", "trackTitle"],
    );
    let artist = first_str(
        item,
        &[
            "MediaItemArtist",
            "media_item_artist",
            "artist",
            "artistName",
        ],
    );
    let album = first_str(
        item,
        &[
            "MediaItemAlbumTitle",
            "media_item_album_title",
            "album",
            "albumTitle",
        ],
    );

    let duration_ms = first_u64(
        item,
        &[
            "MediaItemPlaybackDurationInMilliseconds",
            "duration_ms",
            "durationMs",
            "duration",
        ],
    )
    .unwrap_or(0);

    let position_ms = first_u64(
        playback,
        &[
            "PlaybackElapsedTimeInMilliseconds",
            "position_ms",
            "positionMs",
            "elapsed_ms",
            "elapsedMs",
        ],
    )
    .unwrap_or(0);

    let is_playing = first_bool(playback, &["is_playing", "isPlaying"]).unwrap_or_else(|| {
        let status = first_str(
            playback,
            &["PlaybackStatus", "playback_status", "playbackStatus", "state"],
        );
        matches!(status, Some("playing" | "Playing" | "PLAYING"))
            || first_u64(playback, &["PlaybackStatus", "playback_status"]) == Some(1)
    });

    let shuffle = first_bool(playback, &["shuffle", "isShuffling"]).unwrap_or(false);
    let repeat = match first_str(playback, &["repeat", "repeatMode", "repeat_mode"]) {
        Some("track" | "one" | "REPEAT_ONE") => RepeatMode::Track,
        Some("context" | "all" | "REPEAT_ALL") => RepeatMode::Context,
        _ => RepeatMode::Off,
    };

    let track = title.map(|track_title| {
        let track_id = first_str(
            item,
            &[
                "MediaItemPersistentIdentifier",
                "media_item_persistent_identifier",
                "id",
                "trackId",
            ],
        )
        .map(str::to_string)
        .unwrap_or_else(|| {
            format!(
                "ytm-stage-a:{}:{}",
                track_title.to_lowercase(),
                artist.unwrap_or("unknown").to_lowercase()
            )
        });

        let artists = artist
            .map(|name| {
                vec![NormalizedArtist {
                    id: format!("ytm-artist:{}", name.to_lowercase()),
                    name: name.to_string(),
                }]
            })
            .unwrap_or_default();

        let album_model = album.map(|album_title| NormalizedAlbum {
            id: format!("ytm-album:{}", album_title.to_lowercase()),
            title: album_title.to_string(),
            artwork_url: artwork_url.clone(),
        });

        NormalizedTrack {
            id: track_id,
            title: track_title.to_string(),
            artists,
            album: album_model,
            duration_ms,
            artwork_url,
            provider: ProviderId::YouTubeMusic,
            external_uri: None,
        }
    });

    NormalizedPlaybackState {
        provider: ProviderId::YouTubeMusic,
        availability: ProviderAvailability::Ready,
        capabilities: ProviderCapabilities::youtube_music_stage_a(),
        is_playing,
        position_ms,
        shuffle,
        repeat,
        track,
        updated_at_ms: now_unix_ms(),
    }
}

/// Maps a normalized `TransportCommand` onto Nocturne's existing canonical
/// `media.control.*` method name (already defined in `media_control.rs`).
pub fn to_nocturne_media_control_method(
    command: &TransportCommand,
    currently_playing: bool,
) -> Option<&'static str> {
    match command {
        TransportCommand::Play => Some("media.control.play"),
        TransportCommand::Pause => Some("media.control.pause"),
        TransportCommand::TogglePlayPause => {
            if currently_playing {
                Some("media.control.pause")
            } else {
                Some("media.control.play")
            }
        }
        TransportCommand::Next => Some("media.control.next"),
        TransportCommand::Previous => Some("media.control.previous"),
        TransportCommand::SetShuffle { .. } => Some("media.control.shuffle"),
        TransportCommand::SetRepeat { .. } => Some("media.control.repeat"),
        TransportCommand::Seek { .. } | TransportCommand::OpenExternalUri { .. } => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn parses_pascal_case_media_now_playing_event() {
        let event = MediaNowPlayingUpdateEvent {
            media_item_attributes: Some(json!({
                "MediaItemTitle": "Sodium Rain",
                "MediaItemArtist": "Kestrel",
                "MediaItemAlbumTitle": "Midnight Telemetry",
                "MediaItemPlaybackDurationInMilliseconds": 238_000
            })),
            playback_attributes: Some(json!({
                "PlaybackAppBundleID": YOUTUBE_MUSIC_ANDROID_PACKAGE,
                "PlaybackStatus": "Playing",
                "PlaybackElapsedTimeInMilliseconds": 45_000
            })),
            media_generation: Some(7),
        };

        assert!(is_youtube_music_session(&event));
        let state = parse_stage_a_update(&event, Some("http://127.0.0.1:8080/art/7.jpg".into()));
        assert_eq!(state.provider, ProviderId::YouTubeMusic);
        assert!(state.is_playing);
        assert_eq!(state.position_ms, 45_000);
        assert!(!state.capabilities.search);
        let track = state.track.expect("track should parse");
        assert_eq!(track.title, "Sodium Rain");
        assert_eq!(track.artists[0].name, "Kestrel");
        assert_eq!(track.duration_ms, 238_000);
    }

    #[test]
    fn parses_companion_camel_case_and_filters_non_ytm_packages() {
        let spotify_event = MediaNowPlayingUpdateEvent {
            media_item_attributes: Some(json!({ "title": "Other Song" })),
            playback_attributes: Some(json!({
                "packageName": "com.spotify.music",
                "isPlaying": true
            })),
            media_generation: Some(1),
        };
        assert!(!is_youtube_music_session(&spotify_event));

        let ytm_camel = MediaNowPlayingUpdateEvent {
            media_item_attributes: Some(json!({
                "trackTitle": "Pale Saltwater Morning",
                "artistName": "Maren Lindqvist",
                "albumTitle": "Coastal Drift",
                "durationMs": 262_000
            })),
            playback_attributes: Some(json!({
                "packageName": YOUTUBE_MUSIC_ANDROID_PACKAGE,
                "isPlaying": false,
                "positionMs": 12_000
            })),
            media_generation: Some(2),
        };
        assert!(is_youtube_music_session(&ytm_camel));
        let parsed = parse_stage_a_update(&ytm_camel, None);
        assert!(!parsed.is_playing);
        assert_eq!(parsed.track.expect("track").title, "Pale Saltwater Morning");
    }

    #[test]
    fn maps_transport_commands_to_existing_media_control_methods() {
        assert_eq!(
            to_nocturne_media_control_method(&TransportCommand::TogglePlayPause, true),
            Some("media.control.pause")
        );
        assert_eq!(
            to_nocturne_media_control_method(&TransportCommand::TogglePlayPause, false),
            Some("media.control.play")
        );
        assert_eq!(
            to_nocturne_media_control_method(&TransportCommand::Next, true),
            Some("media.control.next")
        );
        assert_eq!(
            to_nocturne_media_control_method(&TransportCommand::Seek { position_ms: 1000 }, true),
            None
        );
    }
}
