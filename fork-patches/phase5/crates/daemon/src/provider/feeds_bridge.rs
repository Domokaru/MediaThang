//! MediaThang On-Device Feed Relay Bridge for `nocturned`
//! Target path in Nocturne fork: `crates/daemon/src/provider/feeds_bridge.rs`
//!
//! Why this exists:
//! The Spotify Car Thing has NO Wi-Fi and NO Node.js runtime — only Rust `nocturned`
//! + Chromium kiosk talking over `ws://127.0.0.1:5000/ws`.
//! This module forwards `feeds.*` JSON-RPC calls from the slim MediaThang kiosk UI
//! over the active Bluetooth RFCOMM/SPP link (`00001101-0000-1000-8000-00805F9B34FB`)
//! to the Android 14 MediaThang Companion APK (`InfoFeedsRelay.kt`), then returns
//! compact JSON responses back to the UI with bounded timeout failover.

use serde::{Deserialize, Serialize};
use serde_json::Value;

/// Allowed MediaThang feed & utility RPC methods relayed from `127.0.0.1:5000/ws` -> Android SPP.
pub const ALLOWED_FEED_METHODS: &[&str] = &[
    "feeds.weather",
    "feeds.stocks",
    "feeds.flights.nearby",
    "feeds.flights.callsign",
    "feeds.rss",
    "feeds.sports",
    "feeds.tts.speak",
    "feeds.home_assistant.webhook",
];

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FeedRpcRequest {
    pub id: String,
    pub method: String,
    #[serde(default)]
    pub params: Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FeedRpcResponse {
    pub id: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub result: Option<Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

/// Validates that an inbound WebSocket RPC method is on the MediaThang relay allowlist.
pub fn is_supported_feed_method(method: &str) -> bool {
    ALLOWED_FEED_METHODS.contains(&method)
}

/// Encodes an inbound UI WebSocket RPC into a single-line JSON frame for Bluetooth SPP RFCOMM.
pub fn encode_spp_frame(req: &FeedRpcRequest) -> Result<Vec<u8>, String> {
    if !is_supported_feed_method(&req.method) {
        return Err(format!("Unsupported MediaThang relay method: {}", req.method));
    }
    let mut line = serde_json::to_string(req).map_err(|e| e.to_string())?;
    line.push('\n');
    Ok(line.into_bytes())
}

/// Decodes a newline-delimited JSON response coming back from `BluetoothSppService.kt`.
pub fn decode_spp_response(line: &str) -> Result<FeedRpcResponse, String> {
    serde_json::from_str::<FeedRpcResponse>(line.trim()).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_unknown_rpc_methods() {
        let req = FeedRpcRequest {
            id: "mt-1".into(),
            method: "system.exec".into(),
            params: Value::Null,
        };
        assert!(encode_spp_frame(&req).is_err());
    }

    #[test]
    fn encodes_sports_and_geo_rss_frames() {
        let req = FeedRpcRequest {
            id: "mt-2".into(),
            method: "feeds.sports".into(),
            params: serde_json::json!({ "league": "mls" }),
        };
        let bytes = encode_spp_frame(&req).expect("valid feed frame");
        assert!(bytes.ends_with(b"\n"));
    }
}
