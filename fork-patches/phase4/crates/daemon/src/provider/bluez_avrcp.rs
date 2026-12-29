//! Optional BlueZ AVRCP (`org.bluez.MediaPlayer1`) D-Bus transport fallback.
//!
//! Destination in your Nocturne fork: `crates/daemon/src/provider/bluez_avrcp.rs`
//! Uses ONLY the `dbus` crate already declared in `crates/daemon/Cargo.toml`.
//!
//! IMPORTANT CAR-AUDIO CAVEAT:
//! On Android 14, BlueZ `org.bluez.MediaPlayer1` is only populated when the
//! phone negotiates AVRCP with the Car Thing. If your phone is simultaneously
//! streaming Bluetooth A2DP audio to your car stereo, Android typically routes
//! AVRCP to the car stereo rather than the Car Thing (which has no speaker).
//! Prefer the minimal Android 14 Stage A SPP bridge (`NocturneYtmStageABridge.kt`)
//! whenever your car stereo handles Bluetooth audio; use this BlueZ AVRCP helper
//! for bench testing or setups where no Android companion service is running.

use anyhow::{Context, Result};
use dbus::blocking::Connection;
use std::time::Duration;

const BLUEZ_SERVICE: &str = "org.bluez";
const MEDIA_PLAYER_IFACE: &str = "org.bluez.MediaPlayer1";
const DBUS_TIMEOUT: Duration = Duration::from_secs(2);

/// Supported AVRCP transport calls exposed by BlueZ `org.bluez.MediaPlayer1`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum AvrcpCommand {
    Play,
    Pause,
    Next,
    Previous,
}

impl AvrcpCommand {
    fn dbus_method(self) -> &'static str {
        match self {
            Self::Play => "Play",
            Self::Pause => "Pause",
            Self::Next => "Next",
            Self::Previous => "Previous",
        }
    }
}

/// Sends a standard AVRCP transport method to a known BlueZ `MediaPlayer1` path
/// (for example `/org/bluez/hci0/dev_AA_BB_CC_DD_EE_FF/player0`).
pub fn send_avrcp_command(player_object_path: &str, command: AvrcpCommand) -> Result<()> {
    let conn = Connection::new_system().context("open system D-Bus for BlueZ AVRCP")?;
    let proxy = conn.with_proxy(BLUEZ_SERVICE, player_object_path, DBUS_TIMEOUT);
    proxy
        .method_call::<(), _, _, _>(MEDIA_PLAYER_IFACE, command.dbus_method(), ())
        .with_context(|| {
            format!(
                "call {}.{} on {}",
                MEDIA_PLAYER_IFACE,
                command.dbus_method(),
                player_object_path
            )
        })?;
    Ok(())
}
