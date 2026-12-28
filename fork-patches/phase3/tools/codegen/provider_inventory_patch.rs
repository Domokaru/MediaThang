//! Additive wire-protocol inventory entries for `tools/codegen/src/dispatch/inventory.rs`.
//!
//! IMPORTANT: Never hand-edit `crates/shared/generated/**`.
//! 1. Add `Provider` to `pub enum Family` in `tools/codegen/src/dispatch/inventory.rs`
//!    (and map `Family::Provider => "provider"` in the emitter match arms in
//!    `tools/codegen/src/dispatch/{plan,rust,typescript,swift,kotlin}.rs`).
//! 2. Append these `method(...)` and `event(...)` definitions to the canonical
//!    method/event tables in `tools/codegen/src/dispatch/inventory.rs`.
//! 3. Run `just codegen && just codegen-check && just lint && just test`.
//!
//! All existing `Family::Spotify` and `Family::MediaControl` entries stay
//! completely untouched for zero Spotify regressions.

// --- Step 1: Add variant to `pub enum Family` ---
// pub enum Family {
//     Bluetooth,
//     Device,
//     Audio,
//     MediaControl,
//     Phone,
//     Spotify,
//     Provider, // <-- NEW: normalized multi-provider control family
//     Voice,
//     BtOnly,
//     Ota,
//     Iap2,
// }

// --- Step 2: Add request/response field tables ---
const PROVIDER_SET_ACTIVE_FIELDS: &[Field] = &[Field {
    name: "provider",
    source: "provider",
    kind: FieldKind::String,
    required: true,
    doc: "Target provider identifier: spotify or youtube_music.",
}];

const PROVIDER_ACTIVE_RESPONSE_FIELDS: &[Field] = &[
    Field {
        name: "provider",
        source: "provider",
        kind: FieldKind::String,
        required: true,
        doc: "Currently active provider identifier.",
    },
    Field {
        name: "availability",
        source: "availability",
        kind: FieldKind::String,
        required: true,
        doc: "Availability status: ready, disconnected, rate_limited, or unavailable.",
    },
    Field {
        name: "capabilities",
        source: "capabilities",
        kind: FieldKind::Object,
        required: true,
        doc: "Boolean capability flags: transport, search, browse, playlists, queue, artwork.",
    },
];

const PROVIDER_COMMAND_FIELDS: &[Field] = &[
    Field {
        name: "action",
        source: "action",
        kind: FieldKind::String,
        required: true,
        doc: "Normalized transport action: play, pause, toggle_play_pause, next, previous, seek, open_external_uri.",
    },
    Field {
        name: "position_ms",
        source: "positionMs",
        kind: FieldKind::U64,
        required: false,
        doc: "Target playback position in milliseconds when action is seek.",
    },
    Field {
        name: "uri",
        source: "uri",
        kind: FieldKind::String,
        required: false,
        doc: "Official mobile app deep-link URI when action is open_external_uri.",
    },
];

const PROVIDER_SEARCH_FIELDS: &[Field] = &[Field {
    name: "query",
    source: "query",
    kind: FieldKind::String,
    required: true,
    doc: "Search text forwarded to the active provider when capabilities.search is true.",
}];

// --- Step 3: Append to canonical METHODS slice ---
// method(
//     "provider.list",
//     Family::Provider,
//     "provider.list",
//     &[],
//     EMPTY_PAYLOAD,
//     OPAQUE_JSON_PAYLOAD,
//     "Lists all registered music providers and their capabilities.",
// ),
// method(
//     "provider.active.get",
//     Family::Provider,
//     "provider.active.get",
//     &[],
//     EMPTY_PAYLOAD,
//     Payload {
//         fields: PROVIDER_ACTIVE_RESPONSE_FIELDS,
//         example: r#"{"provider":"spotify","availability":"ready","capabilities":{"transport":true}}"#,
//         doc: "Returns the persisted active music provider and its capabilities.",
//     },
//     "Gets the persisted active music provider.",
// ),
// method(
//     "provider.active.set",
//     Family::Provider,
//     "provider.active.set",
//     &[],
//     Payload {
//         fields: PROVIDER_SET_ACTIVE_FIELDS,
//         example: r#"{"provider":"youtube_music"}"#,
//         doc: "Switches and persists the active music provider.",
//     },
//     Payload {
//         fields: PROVIDER_ACTIVE_RESPONSE_FIELDS,
//         example: r#"{"provider":"youtube_music","availability":"ready","capabilities":{"transport":true}}"#,
//         doc: "Confirmed active provider after persistence.",
//     },
//     "Switches and persists the active music provider without modifying Spotify auth.",
// ),
// method(
//     "provider.playback.state",
//     Family::Provider,
//     "provider.playback.state",
//     &[],
//     EMPTY_PAYLOAD,
//     OPAQUE_JSON_PAYLOAD,
//     "Returns NormalizedPlaybackState for the active provider.",
// ),
// method(
//     "provider.playback.command",
//     Family::Provider,
//     "provider.playback.command",
//     &[],
//     Payload {
//         fields: PROVIDER_COMMAND_FIELDS,
//         example: r#"{"action":"toggle_play_pause"}"#,
//         doc: "Dispatches a normalized transport or official-app Intent command.",
//     },
//     STATUS_OK_RESPONSE,
//     "Executes a normalized playback command on the active provider.",
// ),
// method(
//     "provider.browse",
//     Family::Provider,
//     "provider.browse",
//     &[],
//     EMPTY_PAYLOAD,
//     OPAQUE_JSON_PAYLOAD,
//     "Returns NormalizedPlaylist entries when capabilities.playlists is true.",
// ),
// method(
//     "provider.search",
//     Family::Provider,
//     "provider.search",
//     &[],
//     Payload {
//         fields: PROVIDER_SEARCH_FIELDS,
//         example: r#"{"query":"midnight"}"#,
//         doc: "Queries NormalizedTrack results when capabilities.search is true.",
//     },
//     OPAQUE_JSON_PAYLOAD,
//     "Searches tracks on the active provider when supported.",
// ),
//
// --- Step 4: Append to canonical EVENTS slice ---
// event(
//     "provider.state.changed",
//     Family::Provider,
//     "provider.state.changed",
//     &[],
//     OPAQUE_JSON_PAYLOAD,
//     None,
//     "Emitted by nocturned whenever the active provider or normalized playback state changes.",
// ),
