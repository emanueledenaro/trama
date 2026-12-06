//! Trama's Tauri shell (Rust migration, phase 0).
//!
//! The renderer keeps the bridge it had under Electron: one action call, the full state, and the state and menu
//! events. In this phase the engine is not ported yet: the state comes from a captured fixture
//! (`TRAMA_STATE_FIXTURE`) and every action is refused, so the shell and the renderer can be compared with Electron
//! on the same state.

use serde::Deserialize;
use serde_json::Value;

/// What the renderer says about the action it asks for, as the Electron preload did.
#[derive(Debug, Default, Deserialize)]
pub struct ActionMeta {
    /// Whether a gesture of the person started the action (issue #597).
    #[serde(default)]
    pub gesture: bool,
}

/// The state shown before the engine is ported: the captured fixture, or nothing.
fn fixture_state() -> Result<Value, String> {
    let Some(path) = std::env::var_os("TRAMA_STATE_FIXTURE") else {
        return Err("No engine yet: set TRAMA_STATE_FIXTURE to a captured state.".into());
    };
    let text = std::fs::read_to_string(&path).map_err(|error| format!("Cannot read the state fixture: {error}"))?;
    serde_json::from_str(&text).map_err(|error| format!("The state fixture is not valid JSON: {error}"))
}

#[tauri::command]
fn trama_state() -> Result<Value, String> {
    fixture_state()
}

#[tauri::command]
fn trama_action(action: String, payload: Option<Value>, meta: Option<ActionMeta>) -> Result<Value, String> {
    let _ = (payload, meta.unwrap_or_default());
    Err(format!("The action {action} is not ported to Rust yet."))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![trama_state, trama_action])
        .run(tauri::generate_context!())
        .expect("error while running Trama");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn refuses_actions_that_are_not_ported() {
        let error = trama_action("project:openDemo".into(), None, None).unwrap_err();
        assert!(error.contains("project:openDemo"));
    }

    #[test]
    fn action_meta_defaults_to_no_gesture() {
        let meta: ActionMeta = serde_json::from_str("{}").unwrap();
        assert!(!meta.gesture);
    }
}
