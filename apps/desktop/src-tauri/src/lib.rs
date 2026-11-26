//! Thin Rust shell: window, persistence plugins and logging.
//! All teaching logic lives in the TypeScript packages.

use tauri_plugin_sql::{Migration, MigrationKind};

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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(
            tauri_plugin_log::Builder::default()
                .level(log::LevelFilter::Info)
                .build(),
        )
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations(PROGRESS_DB, progress_migrations())
                .build(),
        )
        .run(tauri::generate_context!())
        .expect("error while running SyllabusStudio-0478");
}
