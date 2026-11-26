-- One row per marked attempt. Profiles live in profiles.json (tauri-plugin-store),
-- so profile_id is not a foreign key; attempts are deleted with the profile.
CREATE TABLE attempts (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    profile_id   TEXT    NOT NULL,
    module_id    TEXT    NOT NULL,
    syllabus_ref TEXT    NOT NULL,
    mode         TEXT    NOT NULL CHECK (mode IN ('explore', 'practise', 'challenge')),
    generator_id TEXT    NOT NULL,
    seed         INTEGER NOT NULL,
    score        REAL    NOT NULL,
    max_score    REAL    NOT NULL,
    duration_ms  INTEGER NOT NULL,
    created_at   TEXT    NOT NULL -- ISO 8601, UTC
);

CREATE INDEX idx_attempts_profile_ref ON attempts (profile_id, syllabus_ref);
