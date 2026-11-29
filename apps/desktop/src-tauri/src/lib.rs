//! Thin Rust shell: window, persistence plugins, logging, and saving/opening
//! files through the system dialogs (teacher CSV export and content packs).
//! All teaching logic lives in the TypeScript packages.

use tauri_plugin_dialog::DialogExt;
use tauri_plugin_sql::{Migration, MigrationKind};

/// Largest file the app will open (content packs are small JSON files).
const MAX_OPEN_BYTES: u64 = 5 * 1024 * 1024;

/// SQLite database for attempt history, stored in the app's per-user data directory.
const PROGRESS_DB: &str = "sqlite:progress.db";

fn progress_migrations() -> Vec<Migration> {
    vec![Migration {
        version: 1,
        description: "create_attempts",
        sql: include_str!("../migrations/0001_create_attempts.sql"),
        kind: MigrationKind::Up,
    }]
}

/// Ask where to save, then write the text there. The web page never chooses a path itself:
/// the user does, in the system dialog. Returns the path saved to, or None if cancelled.
#[tauri::command]
async fn save_text_file(
    app: tauri::AppHandle,
    suggested_name: String,
    filter_name: String,
    extension: String,
    contents: String,
) -> Result<Option<String>, String> {
    let Some(chosen) = app
        .dialog()
        .file()
        .set_file_name(&suggested_name)
        .add_filter(&filter_name, &[extension.as_str()])
        .blocking_save_file()
    else {
        return Ok(None);
    };
    let path = chosen.into_path().map_err(|e| e.to_string())?;
    std::fs::write(&path, contents).map_err(|e| format!("Could not save the file: {e}"))?;
    log::info!("Saved {}", path.display());
    Ok(Some(path.display().to_string()))
}

/// Ask which file to open, then return its text. Returns None if cancelled.
#[tauri::command]
async fn open_text_file(
    app: tauri::AppHandle,
    filter_name: String,
    extension: String,
) -> Result<Option<String>, String> {
    let Some(chosen) = app
        .dialog()
        .file()
        .add_filter(&filter_name, &[extension.as_str()])
        .blocking_pick_file()
    else {
        return Ok(None);
    };
    let path = chosen.into_path().map_err(|e| e.to_string())?;
    let size = std::fs::metadata(&path).map_err(|e| e.to_string())?.len();
    if size > MAX_OPEN_BYTES {
        return Err(format!(
            "The file is too large ({size} bytes). Content packs are at most 5 MiB."
        ));
    }
    std::fs::read_to_string(&path)
        .map(Some)
        .map_err(|e| format!("Could not read the file: {e}"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(
            tauri_plugin_log::Builder::default()
                .level(log::LevelFilter::Info)
                .build(),
        )
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations(PROGRESS_DB, progress_migrations())
                .build(),
        )
        .invoke_handler(tauri::generate_handler![save_text_file, open_text_file])
        .run(tauri::generate_context!())
        .expect("error while running SyllabusStudio-0478");
}
