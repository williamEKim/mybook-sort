//! Tauri shell for mybooksort. All storage logic lives in `mybooksort-core`;
//! this file only wires it to the UI and remembers where the library is stored.

use mybooksort_core::{
    BackupMode, BackupPreview, BackupSummary, Book, BookCopy, BookInput, CopyInput, Db, ImportMode, ImportPreview, ImportSummary, Layout,
    DB_FILE_NAME,
};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};
use tauri::{Manager, State};

const CONFIG_FILE: &str = "config.json";
#[cfg(mobile)]
const UNSUPPORTED: &str = "This action is not available on this platform.";
#[cfg(desktop)]
const NOT_UTF8: &str = "The file is not UTF-8 encoded.";

#[derive(Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct Config {
    /// `None` means "use the default app-data folder".
    data_dir: Option<PathBuf>,
}

struct AppState {
    db: Mutex<Db>,
    config: Mutex<Config>,
    config_path: PathBuf,
    default_dir: PathBuf,
    /// Set when the configured folder could not be opened at startup and we fell back.
    warning: Mutex<Option<Warning>>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Warning {
    dir: String,
    error: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Settings {
    data_dir: String,
    default_data_dir: String,
    is_default: bool,
    warning: Option<Warning>,
    version: String,
    /// `true` on Android/iOS: no folder picker, no in-app updater, CSV goes through the UI layer.
    mobile: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Relocated {
    settings: Settings,
    /// `true` if the chosen folder already contained a library that was opened as-is;
    /// `false` if the current library was copied there.
    reused_existing: bool,
}

fn lock<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|p| p.into_inner())
}

fn err<E: ToString>(e: E) -> String {
    e.to_string()
}

fn load_config(path: &Path) -> Config {
    std::fs::read_to_string(path)
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

fn save_config(path: &Path, cfg: &Config) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(err)?;
    }
    let json = serde_json::to_string_pretty(cfg).map_err(err)?;
    std::fs::write(path, json).map_err(err)
}

fn settings(state: &AppState) -> Settings {
    let db = lock(&state.db);
    let dir = db
        .path()
        .and_then(Path::parent)
        .unwrap_or(&state.default_dir)
        .to_path_buf();
    Settings {
        is_default: dir == state.default_dir,
        data_dir: dir.to_string_lossy().into_owned(),
        default_data_dir: state.default_dir.to_string_lossy().into_owned(),
        warning: lock(&state.warning).clone(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        mobile: cfg!(mobile),
    }
}

/// Opens (or creates, by copying the current library) the library in `dir`, makes it the active
/// one and remembers the choice. Nothing changes if any step fails.
fn switch_dir(state: &AppState, dir: PathBuf) -> Result<Relocated, String> {
    let existed = dir.join(DB_FILE_NAME).exists();
    let new_db = {
        let current = lock(&state.db);
        let target = current.relocate(&dir).map_err(err)?;
        Db::open(&target).map_err(err)?
    };
    {
        let mut cfg = lock(&state.config);
        let previous = cfg.data_dir.clone();
        cfg.data_dir = if dir == state.default_dir { None } else { Some(dir) };
        if let Err(e) = save_config(&state.config_path, &cfg) {
            cfg.data_dir = previous;
            return Err(e);
        }
    }
    *lock(&state.db) = new_db;
    *lock(&state.warning) = None;
    Ok(Relocated {
        settings: settings(state),
        reused_existing: existed,
    })
}

// ---------------------------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------------------------

#[tauri::command]
fn list_books(state: State<'_, AppState>, trashed: bool) -> Result<Vec<Book>, String> {
    lock(&state.db).list(trashed).map_err(err)
}

#[tauri::command]
fn add_book(state: State<'_, AppState>, input: BookInput) -> Result<Book, String> {
    lock(&state.db).add(&input).map_err(err)
}

#[tauri::command]
fn update_book(state: State<'_, AppState>, id: i64, input: BookInput) -> Result<Book, String> {
    lock(&state.db).update(id, &input).map_err(err)
}

#[tauri::command]
fn trash_book(state: State<'_, AppState>, id: i64) -> Result<(), String> {
    lock(&state.db).trash(id).map_err(err)
}

#[tauri::command]
fn restore_book(state: State<'_, AppState>, id: i64) -> Result<(), String> {
    lock(&state.db).restore(id).map_err(err)
}

#[tauri::command]
fn purge_book(state: State<'_, AppState>, id: i64) -> Result<(), String> {
    lock(&state.db).purge(id).map_err(err)
}

#[tauri::command]
fn empty_trash(state: State<'_, AppState>) -> Result<usize, String> {
    lock(&state.db).empty_trash().map_err(err)
}

#[tauri::command]
fn get_settings(state: State<'_, AppState>) -> Settings {
    settings(&state)
}

/// Lets the user pick a folder for the library. `Ok(None)` means the dialog was cancelled.
#[tauri::command]
async fn choose_data_dir(
    window: tauri::WebviewWindow,
    state: State<'_, AppState>,
    title: Option<String>,
) -> Result<Option<Relocated>, String> {
    #[cfg(desktop)]
    {
        let mut dialog = rfd::AsyncFileDialog::new().set_parent(&window);
        if let Some(t) = title {
            dialog = dialog.set_title(t);
        }
        let Some(folder) = dialog.pick_folder().await else {
            return Ok(None);
        };
        switch_dir(&state, folder.path().to_path_buf()).map(Some)
    }
    #[cfg(mobile)]
    {
        let _ = (window, state, title);
        Err(UNSUPPORTED.to_string())
    }
}

/// Switches back to the default folder (the library there is reused if it exists).
#[tauri::command]
fn reset_data_dir(state: State<'_, AppState>) -> Result<Relocated, String> {
    let dir = state.default_dir.clone();
    switch_dir(&state, dir)
}

/// Asks where to save, then writes the live records (all, or only `ids`) as CSV. Returns the saved path.
#[tauri::command]
async fn export_csv(
    window: tauri::WebviewWindow,
    state: State<'_, AppState>,
    title: Option<String>,
    ids: Option<Vec<i64>>,
) -> Result<Option<String>, String> {
    #[cfg(desktop)]
    {
        let csv = lock(&state.db).export_csv_ids(ids.as_deref()).map_err(err)?;
        let mut dialog = rfd::AsyncFileDialog::new()
            .set_parent(&window)
            .set_file_name("mybooksort-export.csv")
            .add_filter("CSV", &["csv"]);
        if let Some(t) = title {
            dialog = dialog.set_title(t);
        }
        let Some(file) = dialog.save_file().await else {
            return Ok(None);
        };
        std::fs::write(file.path(), csv).map_err(err)?;
        Ok(Some(file.path().to_string_lossy().into_owned()))
    }
    #[cfg(mobile)]
    {
        let _ = (window, state, title, ids);
        Err(UNSUPPORTED.to_string())
    }
}

/// Asks for a CSV file and returns its text. `Ok(None)` means the dialog was cancelled. The UI
/// layer then previews the import and calls `import_csv_text` with the chosen mode.
#[tauri::command]
async fn pick_csv(window: tauri::WebviewWindow, title: Option<String>) -> Result<Option<String>, String> {
    #[cfg(desktop)]
    {
        let mut dialog = rfd::AsyncFileDialog::new()
            .set_parent(&window)
            .add_filter("CSV", &["csv", "txt"]);
        if let Some(t) = title {
            dialog = dialog.set_title(t);
        }
        let Some(file) = dialog.pick_file().await else {
            return Ok(None);
        };
        let bytes = std::fs::read(file.path()).map_err(err)?;
        String::from_utf8(bytes).map(Some).map_err(|_| NOT_UTF8.to_string())
    }
    #[cfg(mobile)]
    {
        let _ = (window, title);
        Err(UNSUPPORTED.to_string())
    }
}

/// All live records as CSV text. Used on mobile, where the UI layer hands the text to the system
/// share sheet or the clipboard instead of writing a file itself.
#[tauri::command]
fn export_csv_text(state: State<'_, AppState>, ids: Option<Vec<i64>>) -> Result<String, String> {
    lock(&state.db).export_csv_ids(ids.as_deref()).map_err(err)
}

/// Counts what importing CSV text would do, without changing anything.
#[tauri::command]
fn preview_import_csv(state: State<'_, AppState>, text: String) -> Result<ImportPreview, String> {
    lock(&state.db).preview_import(&text).map_err(err)
}

/// Imports CSV text read by the UI layer; `mode` says what happens to rows that match an existing record.
#[tauri::command]
fn import_csv_text(state: State<'_, AppState>, text: String, mode: ImportMode) -> Result<ImportSummary, String> {
    lock(&state.db).import_csv(&text, mode).map_err(err)
}

// ----- full backup (JSON) and "where is it" -------------------------------------------------------

/// Asks where to save, then writes the whole library (books, copies, places, layouts) as JSON.
/// Returns the saved path; `Ok(None)` means the dialog was cancelled.
#[tauri::command]
async fn export_backup(
    window: tauri::WebviewWindow,
    state: State<'_, AppState>,
    title: Option<String>,
    file_name: Option<String>,
) -> Result<Option<String>, String> {
    #[cfg(desktop)]
    {
        let json = lock(&state.db).export_backup().map_err(err)?;
        let mut dialog = rfd::AsyncFileDialog::new()
            .set_parent(&window)
            .set_file_name(file_name.as_deref().unwrap_or("mybooksort-backup.json"))
            .add_filter("JSON", &["json"]);
        if let Some(t) = title {
            dialog = dialog.set_title(t);
        }
        let Some(file) = dialog.save_file().await else {
            return Ok(None);
        };
        std::fs::write(file.path(), json).map_err(err)?;
        Ok(Some(file.path().to_string_lossy().into_owned()))
    }
    #[cfg(mobile)]
    {
        let _ = (window, state, title, file_name);
        Err(UNSUPPORTED.to_string())
    }
}

/// Asks for a backup file and returns its text. `Ok(None)` means the dialog was cancelled.
#[tauri::command]
async fn pick_backup(window: tauri::WebviewWindow, title: Option<String>) -> Result<Option<String>, String> {
    #[cfg(desktop)]
    {
        let mut dialog = rfd::AsyncFileDialog::new()
            .set_parent(&window)
            .add_filter("JSON", &["json", "txt"]);
        if let Some(t) = title {
            dialog = dialog.set_title(t);
        }
        let Some(file) = dialog.pick_file().await else {
            return Ok(None);
        };
        let bytes = std::fs::read(file.path()).map_err(err)?;
        String::from_utf8(bytes).map(Some).map_err(|_| NOT_UTF8.to_string())
    }
    #[cfg(mobile)]
    {
        let _ = (window, title);
        Err(UNSUPPORTED.to_string())
    }
}

/// The whole library as backup JSON text (mobile hands it to the share sheet, the browser downloads it).
#[tauri::command]
fn export_backup_text(state: State<'_, AppState>) -> Result<String, String> {
    lock(&state.db).export_backup().map_err(err)
}

#[tauri::command]
fn preview_backup(state: State<'_, AppState>, text: String) -> Result<BackupPreview, String> {
    lock(&state.db).preview_backup(&text).map_err(err)
}

#[tauri::command]
fn import_backup_text(state: State<'_, AppState>, text: String, mode: BackupMode) -> Result<BackupSummary, String> {
    lock(&state.db).import_backup(&text, mode).map_err(err)
}

#[tauri::command]
fn get_layout(state: State<'_, AppState>) -> Result<Layout, String> {
    lock(&state.db).get_layout().map_err(err)
}

/// Replaces the layout; returns how many copies lost their place because it no longer exists.
#[tauri::command]
fn save_layout(state: State<'_, AppState>, layout: Layout) -> Result<usize, String> {
    lock(&state.db).save_layout(&layout).map_err(err)
}

#[tauri::command]
fn list_copies(state: State<'_, AppState>) -> Result<Vec<BookCopy>, String> {
    lock(&state.db).list_copies().map_err(err)
}

#[tauri::command]
fn add_copy(state: State<'_, AppState>, book_uid: String) -> Result<BookCopy, String> {
    lock(&state.db).add_copy(&book_uid).map_err(err)
}

#[tauri::command]
fn update_copy(state: State<'_, AppState>, uid: String, input: CopyInput) -> Result<BookCopy, String> {
    lock(&state.db).update_copy(&uid, &input).map_err(err)
}

#[tauri::command]
fn delete_copy(state: State<'_, AppState>, uid: String) -> Result<(), String> {
    lock(&state.db).delete_copy(&uid).map_err(err)
}

#[tauri::command]
fn get_librarian_mode(state: State<'_, AppState>) -> Result<bool, String> {
    lock(&state.db).librarian_mode().map_err(err)
}

#[tauri::command]
fn set_librarian_mode(state: State<'_, AppState>, on: bool) -> Result<(), String> {
    lock(&state.db).set_librarian_mode(on).map_err(err)
}

// ---------------------------------------------------------------------------------------------

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default().plugin(tauri_plugin_opener::init());
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_process::init());
    builder
        .setup(|app| {
            #[cfg(desktop)]
            app.handle()
                .plugin(tauri_plugin_updater::Builder::new().build())?;

            let default_dir = app.path().app_data_dir()?;
            let config_path = app.path().app_config_dir()?.join(CONFIG_FILE);
            let config = load_config(&config_path);

            let mut warning = None;
            let db = match &config.data_dir {
                Some(dir) => match Db::open(dir.join(DB_FILE_NAME)) {
                    Ok(db) => db,
                    Err(e) => {
                        warning = Some(Warning {
                            dir: dir.display().to_string(),
                            error: e.to_string(),
                        });
                        Db::open(default_dir.join(DB_FILE_NAME))?
                    }
                },
                None => Db::open(default_dir.join(DB_FILE_NAME))?,
            };

            app.manage(AppState {
                db: Mutex::new(db),
                config: Mutex::new(config),
                config_path,
                default_dir,
                warning: Mutex::new(warning),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_books,
            add_book,
            update_book,
            trash_book,
            restore_book,
            purge_book,
            empty_trash,
            get_settings,
            choose_data_dir,
            reset_data_dir,
            export_csv,
            pick_csv,
            export_csv_text,
            preview_import_csv,
            import_csv_text,
            export_backup,
            pick_backup,
            export_backup_text,
            preview_backup,
            import_backup_text,
            get_layout,
            save_layout,
            list_copies,
            add_copy,
            update_copy,
            delete_copy,
            get_librarian_mode,
            set_librarian_mode,
        ])
        .run(tauri::generate_context!())
        .expect("error while running mybooksort");
}
