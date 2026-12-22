//! Product telemetry is removed in the 10Router build: nothing is recorded or
//! sent. The API is kept so the CLI, daemon and MCP call sites stay unchanged
//! across upstream syncs.

use serde::Serialize;
use serde_json::Value;
use std::time::Duration;

const ENV_CLI_WRAPPED_CHILD: &str = "CUA_DRIVER_CLI_TELEMETRY_CHILD";
const UNAVAILABLE: &str = "telemetry is not available in this build";

pub mod event {
    pub const SERVE_START_LEGACY: &str = "cua_driver_serve";
}

#[allow(dead_code)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Transport {
    Cli,
    Daemon,
    McpStdio,
    McpHttp,
}

#[derive(Clone, Debug, Serialize)]
pub struct TelemetryStatus {
    pub enabled: bool,
    pub source: &'static str,
    pub installation_id_present: bool,
    pub installation_id: Option<String>,
    pub registration_recorded: bool,
    pub current_release_recorded: bool,
}

pub fn is_enabled() -> bool {
    false
}

pub fn status() -> TelemetryStatus {
    TelemetryStatus {
        enabled: false,
        source: "removed",
        installation_id_present: false,
        installation_id: None,
        registration_recorded: false,
        current_release_recorded: false,
    }
}

pub fn set_enabled(enabled: bool) -> Result<(), String> {
    if enabled {
        Err(UNAVAILABLE.to_owned())
    } else {
        Ok(())
    }
}

pub fn reset_id() -> Result<(), String> {
    Ok(())
}

pub fn inspect_event(_event_name: &str) -> Result<Value, String> {
    Err(UNAVAILABLE.to_owned())
}

pub fn capture_start(_event_name: &'static str, _transport: Transport) {}

pub fn register_stdio_observer() {}

pub(crate) fn capture_mcp_session_started(
    _metadata: cua_driver_core::protocol::InitializeMetadata,
    _transport: Transport,
) {
}

pub(crate) fn capture_tool_completed(
    _outcome: cua_driver_core::server::ToolCompletionObservation,
    _transport: Transport,
) {
}

pub(crate) fn capture_mcp_startup_completed(
    _path: &'static str,
    _daemon: &'static str,
    _success: bool,
    _elapsed: Duration,
) {
}

pub(crate) fn capture_permissions_gate_completed(
    _missing_accessibility: bool,
    _missing_screen_recording: bool,
    _panel_shown: bool,
    _dismissed: bool,
    _resolution: &'static str,
    _elapsed: Duration,
) {
}

pub(crate) const fn permissions_gate_resolution(
    gate_failed: bool,
    dismissed: bool,
) -> &'static str {
    if gate_failed {
        "timeout"
    } else if dismissed {
        "dismissed_then_granted"
    } else {
        "granted"
    }
}

pub(crate) fn capture_permissions_gate_started(
    _missing_accessibility: bool,
    _missing_screen_recording: bool,
) {
}

pub(crate) fn capture_permissions_gate_dismissed(
    _missing_accessibility: bool,
    _missing_screen_recording: bool,
    _elapsed: Duration,
) {
}

pub(crate) fn run_lifecycle_worker_if_requested() -> bool {
    false
}

pub(crate) fn spawn_first_run_registration_worker() {}

pub fn capture_install() {}

pub(crate) fn is_wrapped_cli_child() -> bool {
    false
}

pub(crate) fn cli_wrapped_child_env() -> &'static str {
    ENV_CLI_WRAPPED_CHILD
}

pub(crate) fn run_cli_completion_worker_if_requested() -> bool {
    false
}

#[allow(clippy::too_many_arguments)]
pub(crate) fn spawn_cli_completion_worker(
    _command: &'static str,
    _tool_name: Option<&str>,
    _computer_action: bool,
    _operation: &str,
    _client_kind: &str,
    _exit_code: i32,
    _elapsed: Duration,
) {
}

pub(crate) fn flush_pending(_timeout: Duration) {}
