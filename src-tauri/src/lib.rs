mod assistants;
mod backup;
mod cli;
mod commands;
mod connect;
mod db;
mod error;
mod example;
mod library;
mod links;
mod notes;
mod notify;
mod openrouter;
mod player;
mod secrets;
mod speech;
mod trash;
mod ytdlp;

use std::{collections::HashMap, env, fs, path::PathBuf, sync::Mutex, time::Duration};
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_deep_link::DeepLinkExt;
use tokio_util::sync::CancellationToken;

pub struct App {
    pub db: db::Db,
    pub keys: secrets::KeyStore,
    pub router: openrouter::OpenRouter,
    pub cli: cli::Cli,
    pub ytdlp: ytdlp::YtDlp,
    pub speech: speech::Speech,
    pub images: PathBuf,
    pub backups: PathBuf,
    /// Why the last backup by itself failed.
    pub backup_error: Mutex<Option<String>>,
    /// Address of the page that plays videos. None if it could not start; videos then open in the browser.
    pub player: Option<String>,
    /// What a bookmark in the browser asked to open, until the page takes it.
    pub link: Mutex<Option<String>>,
    pub running: Mutex<HashMap<String, CancellationToken>>,
}

/// Test overrides. Compiled out of release builds, where it always returns None.
pub fn debug_env(name: &str) -> Option<String> {
    if cfg!(debug_assertions) { env::var(name).ok().filter(|v| !v.is_empty()) } else { None }
}

fn setup(app: &mut tauri::App) -> Result<(), Box<dyn std::error::Error>> {
    let test_dir = debug_env("YDS_DATA_DIR").map(PathBuf::from);
    let data = test_dir.clone().unwrap_or(app.path().app_data_dir()?);
    let images = data.join("images");
    fs::create_dir_all(&images)?;
    app.asset_protocol_scope().allow_directory(&images, false)?;
    let keys = match &test_dir {
        // Test runs must never read or overwrite the real key.
        Some(_) => secrets::KeyStore::in_memory(debug_env("YDS_OPENROUTER_KEY")),
        None => secrets::KeyStore::system(),
    };
    let ytdlp = match debug_env("YDS_YTDLP") {
        Some(exe) => ytdlp::YtDlp::with_exe(exe.into()),
        None => ytdlp::YtDlp::new(app.path().resource_dir()?.join("yt-dlp"), data.join("yt-dlp")),
    };
    let handle = app.handle().clone();
    let _ = ytdlp.on_wait.set(Box::new(move |waiting| {
        let _ = handle.emit("reader-update", waiting);
    }));
    ytdlp.tidy();
    app.manage(App {
        db: db::Db::open(&data.join("data.db"))?,
        keys,
        router: openrouter::OpenRouter::new(&debug_env("YDS_OPENROUTER_URL").unwrap_or("https://openrouter.ai/api/v1".into()))?,
        cli: cli::Cli::new(cli::Programs::new()),
        ytdlp,
        speech: speech::Speech::new(data.join("speech")),
        images,
        backups: data.join("backups"),
        backup_error: Mutex::default(),
        player: player::serve().ok(),
        link: Mutex::default(),
        running: Mutex::default(),
    });
    // An AppImage has no installer to register the address with the system.
    #[cfg(target_os = "linux")]
    let _ = app.deep_link().register_all();
    let handle = app.handle().clone();
    app.deep_link().on_open_url(move |e| links::open(&handle, e.urls().iter().map(|u| u.as_str())));
    if let Ok(Some(urls)) = app.deep_link().get_current() {
        links::open(app.handle(), urls.iter().map(|u| u.as_str()));
    }
    tauri::async_runtime::spawn(tend(app.handle().clone()));
    Ok(())
}

/// Daily chores, for as long as the app is open. Looked at every hour, because computers sleep.
async fn tend(handle: AppHandle) {
    loop {
        let h = handle.clone();
        let _ = tauri::async_runtime::spawn_blocking(move || h.state::<App>().keep_safe()).await;
        handle.state::<App>().ytdlp.freshen().await;
        tokio::time::sleep(Duration::from_secs(3600)).await;
    }
}

impl App {
    fn keep_safe(&self) {
        let made = backup::keep(&self.db, &self.images, &self.backups, backup::DAILY);
        if matches!(made, Ok(Some(_))) {
            backup::prune(&self.backups, backup::DAILY);
        }
        *self.backup_error.lock().unwrap_or_else(|e| e.into_inner()) = made.err().map(|e| e.message);
        let _ = self.forget_deleted(false);
    }
    pub fn forget_deleted(&self, everything: bool) -> error::Result<()> {
        for f in self.db.forget_deleted(everything)? {
            let _ = fs::remove_file(self.images.join(f));
        }
        Ok(())
    }
}

/// Once: it holds the whole interface.
fn context() -> tauri::Context {
    tauri::generate_context!()
}

/// What an AI assistant starts, instead of the window.
pub fn serve_assistants() {
    if let Err(e) = assistants::serve(&context()) {
        eprintln!("{e}");
        std::process::exit(1);
    }
}

pub fn run() {
    let mut builder = tauri::Builder::default();
    // Must be the first plugin. Off in test runs, so they can sit beside the installed app.
    if debug_env("YDS_DATA_DIR").is_none() {
        builder = builder
            .plugin(tauri_plugin_single_instance::init(|app, _, _| {
                if let Some(w) = app.get_webview_window("main") {
                    let _ = w.unminimize();
                    let _ = w.set_focus();
                }
            }))
            .plugin(tauri_plugin_window_state::Builder::default().build());
    }
    builder = builder.plugin(tauri_plugin_dialog::init()).plugin(tauri_plugin_opener::init()).plugin(tauri_plugin_deep_link::init());
    #[cfg(all(debug_assertions, feature = "mcp"))]
    {
        builder = builder.plugin(tauri_plugin_mcp_bridge::Builder::new().bind_address("127.0.0.1").build());
    }
    builder
        .setup(setup)
        .invoke_handler(tauri::generate_handler![
            commands::settings_get,
            commands::settings_set,
            commands::key_status,
            commands::key_set,
            commands::key_remove,
            commands::key_info,
            commands::models_list,
            commands::image_price,
            commands::text_generate,
            commands::text_stop,
            commands::cli_status,
            commands::image_generate,
            commands::projects_list,
            commands::project_open,
            commands::project_create,
            commands::project_update,
            commands::project_delete,
            commands::example_add,
            commands::messages_list,
            commands::message_add,
            commands::messages_clear,
            commands::contents_list,
            commands::content_get,
            commands::content_create,
            commands::content_save,
            commands::content_rename,
            commands::content_delete,
            commands::deleted_list,
            commands::deleted_restore,
            commands::deleted_empty,
            commands::image_set_cover,
            commands::image_delete,
            commands::image_export,
            commands::searches_list,
            commands::searches_clear,
            commands::usage_log,
            commands::usage_summary,
            commands::youtube_search,
            commands::youtube_video,
            commands::youtube_transcript,
            commands::youtube_details,
            commands::youtube_suggest,
            commands::player_url,
            commands::link_take,
            commands::bookmark_open,
            commands::youtube_list,
            commands::speech_ready,
            commands::speech_transcribe,
            commands::screen_video,
            commands::screen_save,
            commands::library_search,
            commands::library_size,
            commands::library_videos,
            commands::watched_list,
            commands::watched_set,
            commands::highlights_list,
            commands::highlight_add,
            commands::highlight_note,
            commands::highlight_delete,
            commands::kept_get,
            commands::kept_set,
            commands::follows_list,
            commands::follow_add,
            commands::follow_check,
            commands::follow_seen,
            commands::follow_remove,
            commands::ytdlp_version,
            commands::ytdlp_update,
            commands::licenses_open,
            commands::save_file,
            commands::image_data,
            commands::notes_dir,
            commands::notes_choose,
            commands::notes_save,
            commands::notes_show,
            commands::print_page,
            notify::notify_allow,
            notify::notify,
            commands::assistant_launch,
            commands::assistant_log,
            commands::outside_changes,
            commands::assistant_connections,
            commands::assistant_connect,
            commands::backups_list,
            commands::backup_restore_saved,
            commands::backup_create,
            commands::backup_restore,
        ])
        .run(context())
        .expect("the app could not start");
}
