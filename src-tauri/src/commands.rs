//! What the UI may ask for. Thin: validate, delegate, shape the answer.
use crate::{
    assistants, backup, cli, connect,
    db::*,
    debug_env,
    error::{AppError, Result},
    example,
    openrouter::{Delta, KeyInfo, Model, TextRequest, TextResult, DEFAULT_IMAGE_MODEL, DEFAULT_TEXT_MODEL},
    library::*,
    notes,
    speech::{stopped, Progress},
    trash::{Deleted, Kind},
    ytdlp::{parse_list, parse_video_id, valid_id, Filters, ListLink, Picture, Segment, Transcript, VideoList},
    App,
};
use base64::Engine;
use serde::Serialize;
use serde_json::{json, Value};
use std::{fs, path::PathBuf, time::Duration};
use tauri::{ipc::Channel, AppHandle, Manager, State};
use tauri_plugin_dialog::DialogExt;
use tokio_util::sync::CancellationToken;

type S<'a> = State<'a, App>;
const DAY: i64 = 86_400_000;

// --- settings and key ---

#[tauri::command]
pub fn settings_get(app: S) -> Result<Value> {
    Ok(app.db.setting("app")?.unwrap_or(json!({})))
}
#[tauri::command]
pub fn settings_set(app: S, settings: Value) -> Result<()> {
    app.db.set_setting("app", &settings)
}
fn model(app: &App, field: &str, fallback: &str) -> Result<String> {
    let s = app.db.setting("app")?.unwrap_or(Value::Null);
    Ok(s[field].as_str().filter(|m| !m.is_empty()).unwrap_or(fallback).into())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KeyStatus {
    present: bool,
    /// Last four characters, so two keys can be told apart.
    hint: Option<String>,
}
#[tauri::command]
pub async fn key_status(app: S<'_>) -> Result<KeyStatus> {
    let key = app.keys.get()?;
    let hint = key.as_deref().filter(|k| k.len() > 12).and_then(|k| k.get(k.len() - 4..)).map(String::from);
    Ok(KeyStatus { present: key.is_some(), hint })
}
/// Saved only once OpenRouter accepts it.
#[tauri::command]
pub async fn key_set(app: S<'_>, key: String) -> Result<KeyInfo> {
    let key = key.trim().to_string();
    if key.is_empty() || !key.bytes().all(|b| b.is_ascii_graphic()) {
        return Err(AppError::new("invalid_key", "That does not look like an OpenRouter key."));
    }
    let info = app.router.key_info(&key).await?;
    app.keys.set(Some(key))?;
    Ok(info)
}
#[tauri::command]
pub async fn key_remove(app: S<'_>) -> Result<()> {
    app.keys.set(None)
}
#[tauri::command]
pub async fn key_info(app: S<'_>) -> Result<KeyInfo> {
    app.router.key_info(&app.keys.require()?).await
}

// --- models ---

/// Cached for a day, and used however old it is when offline.
#[tauri::command]
pub async fn models_list(app: S<'_>, refresh: bool) -> Result<Vec<Model>> {
    let cached = app.db.setting("models")?;
    let read = |v: &Value| serde_json::from_value::<Vec<Model>>(v["models"].clone()).ok().filter(|m| !m.is_empty());
    if let Some(v) = &cached {
        if !refresh && now() - v["at"].as_i64().unwrap_or(0) < DAY {
            if let Some(m) = read(v) {
                return Ok(m);
            }
        }
    }
    match app.router.models().await {
        Ok(m) => {
            app.db.set_setting("models", &json!({ "at": now(), "models": m }))?;
            Ok(m)
        }
        Err(e) => cached.as_ref().and_then(read).ok_or(e),
    }
}
#[tauri::command]
pub async fn image_price(app: S<'_>, model: String) -> Result<Option<f64>> {
    app.router.image_price(&model).await
}

// --- AI ---

#[tauri::command]
pub async fn text_generate(app: S<'_>, request: TextRequest, on_delta: Channel<Delta>) -> Result<TextResult> {
    let settings = app.db.setting("app")?.unwrap_or(Value::Null);
    let running = Running::start(&app, &request.request_id);
    let tell = move |d| {
        let _ = on_delta.send(d);
    };
    // A tool of the user's own, or OpenRouter for anything else.
    if let Ok(tool) = serde_json::from_value::<cli::Tool>(settings["provider"].clone()) {
        let model = settings["cliModels"][settings["provider"].as_str().unwrap_or("")].as_str().filter(|m| !m.is_empty());
        return app.cli.text(&app.db, tool, model, &request, running.token.clone(), tell).await;
    }
    let model = model(&app, "textModel", DEFAULT_TEXT_MODEL)?;
    app.router.text(&app.db, &app.keys, &model, &request, running.token.clone(), tell).await
}
/// Whether the command-line tools are there and signed in. All of them, or only the one asked about.
#[tauri::command]
pub async fn cli_status(app: S<'_>, tool: Option<cli::Tool>) -> Result<Vec<cli::Status>> {
    let tools = tool.map_or(cli::ALL.to_vec(), |t| vec![t]);
    Ok(futures_util::future::join_all(tools.into_iter().map(|t| app.cli.status(t))).await)
}
/// Work the user can stop, listed under an id for as long as it runs.
struct Running<'a> {
    app: &'a App,
    id: String,
    token: CancellationToken,
}
impl<'a> Running<'a> {
    fn start(app: &'a App, id: &str) -> Self {
        let token = CancellationToken::new();
        app.running.lock().unwrap_or_else(|e| e.into_inner()).insert(id.into(), token.clone());
        Self { app, id: id.into(), token }
    }
}
impl Drop for Running<'_> {
    fn drop(&mut self) {
        self.app.running.lock().unwrap_or_else(|e| e.into_inner()).remove(&self.id);
    }
}
#[tauri::command]
pub fn text_stop(app: S, request_id: String) {
    if let Some(t) = app.running.lock().unwrap_or_else(|e| e.into_inner()).get(&request_id) {
        t.cancel();
    }
}

fn with_path(app: &App, mut img: Image) -> Image {
    img.file = app.images.join(&img.file).to_string_lossy().into();
    img
}
fn with_paths(app: &App, mut c: Content) -> Content {
    c.images = c.images.into_iter().map(|i| with_path(app, i)).collect();
    c
}

#[tauri::command]
pub async fn image_generate(app: S<'_>, content_id: String, prompt: String, aspect: Option<String>) -> Result<Image> {
    let project = app.db.content(&content_id)?.project_id;
    let model = model(&app, "imageModel", DEFAULT_IMAGE_MODEL)?;
    let (bytes, ext, _) = app.router.image(&app.db, &app.keys, &model, &prompt, aspect.as_deref(), project).await?;
    let file = format!("{}.{ext}", new_id());
    fs::write(app.images.join(&file), bytes)?;
    Ok(with_path(&app, app.db.add_image(&content_id, &file, &prompt, &model)?))
}

// --- projects and chat ---

#[tauri::command]
pub fn projects_list(app: S) -> Result<Vec<Project>> {
    app.db.projects()
}
#[tauri::command]
pub fn project_open(app: S, id: String) -> Result<Project> {
    app.db.open_project(&id)
}
#[tauri::command]
pub fn project_create(app: S, name: String, topic: String, videos: Value) -> Result<Project> {
    app.db.create_project(&name, &topic, &videos)
}
#[tauri::command]
pub fn project_update(app: S, id: String, patch: ProjectPatch) -> Result<()> {
    app.db.update_project(&id, &patch)
}
/// Returns the id to bring it back with. None for the example, which can be added again, and for what nobody
/// needs back: the start of research that came to nothing.
#[tauri::command]
pub fn project_delete(app: S, id: String, forget: Option<bool>) -> Result<Option<String>> {
    if forget == Some(true) || id == example::ID {
        return app.db.delete_project(&id).map(|_| None);
    }
    app.db.delete(Kind::Project, &id).map(Some)
}
/// Returns the id of the example project, adding it first if needed.
#[tauri::command]
pub fn example_add(app: S) -> Result<&'static str> {
    example::add(&app.db)
}
#[tauri::command]
pub fn messages_list(app: S, project_id: String) -> Result<Vec<Message>> {
    app.db.messages(&project_id)
}
#[tauri::command]
pub fn message_add(app: S, message: Message) -> Result<Message> {
    app.db.add_message(message)
}
#[tauri::command]
pub fn messages_clear(app: S, project_id: String) -> Result<String> {
    app.db.delete(Kind::Chat, &project_id)
}

// --- library ---

#[tauri::command]
pub fn contents_list(app: S, project_id: Option<String>) -> Result<Vec<Content>> {
    Ok(app.db.contents(project_id.as_deref())?.into_iter().map(|c| with_paths(&app, c)).collect())
}
#[tauri::command]
pub fn content_get(app: S, id: String) -> Result<Content> {
    Ok(with_paths(&app, app.db.content(&id)?))
}
#[tauri::command]
pub fn content_create(app: S, content: NewContent) -> Result<Content> {
    app.db.create_content(&content)
}
#[tauri::command]
pub fn content_save(app: S, id: String, content: String, note: String, sources: Option<Value>) -> Result<Content> {
    Ok(with_paths(&app, app.db.save_cited(&id, &content, &note, sources.as_ref())?))
}
#[tauri::command]
pub fn content_rename(app: S, id: String, title: String) -> Result<()> {
    app.db.rename_content(&id, &title)
}
#[tauri::command]
pub fn content_delete(app: S, id: String) -> Result<String> {
    app.db.delete(Kind::Document, &id)
}
#[tauri::command]
pub fn deleted_list(app: S) -> Result<Vec<Deleted>> {
    app.db.deleted()
}
#[tauri::command]
pub fn deleted_restore(app: S, id: String) -> Result<()> {
    app.db.bring_back(&id)
}
#[tauri::command]
pub fn deleted_empty(app: S) -> Result<()> {
    app.forget_deleted(true)
}
#[tauri::command]
pub fn image_set_cover(app: S, content_id: String, image_id: String) -> Result<()> {
    app.db.set_cover(&content_id, &image_id)
}
#[tauri::command]
pub fn image_delete(app: S, id: String) -> Result<String> {
    app.db.delete(Kind::Illustration, &id)
}

// --- search history and usage ---

#[tauri::command]
pub fn searches_list(app: S) -> Result<Vec<String>> {
    app.db.searches()
}
#[tauri::command]
pub fn searches_clear(app: S) -> Result<()> {
    app.db.clear_searches()
}
#[tauri::command]
pub fn usage_log(app: S, filter: UsageFilter) -> Result<UsagePage> {
    app.db.usage_log(&filter)
}
#[tauri::command]
pub fn usage_summary(app: S, filter: UsageFilter) -> Result<UsageSummary> {
    app.db.usage_summary(&filter)
}

// --- YouTube ---

#[tauri::command]
pub async fn youtube_search(app: S<'_>, query: String, offset: usize, remember: Option<String>, filters: Option<Filters>) -> Result<Vec<Value>> {
    let query = query.trim();
    if query.is_empty() || query.len() > 300 {
        return Err(AppError::new("bad_query", "Type something to search for."));
    }
    if let Some(words) = remember.as_deref().map(str::trim).filter(|w| !w.is_empty() && w.len() <= 300) {
        app.db.add_search(words)?;
    }
    app.ytdlp.search(query, offset.min(200), 12, &filters.unwrap_or_default()).await
}
#[tauri::command]
pub async fn youtube_video(app: S<'_>, input: String) -> Result<Value> {
    let id = parse_video_id(&input).ok_or_else(|| AppError::new("bad_link", "That is not a YouTube video link or id."))?;
    app.ytdlp.video(&id).await
}
#[tauri::command]
pub async fn youtube_transcript(app: S<'_>, video_id: String, fresh: Option<bool>) -> Result<Transcript> {
    if !valid_id(&video_id) {
        return Err(AppError::new("bad_link", "That is not a YouTube video id."));
    }
    if let Some(t) = app.db.transcript(&video_id)?.filter(|_| fresh != Some(true)) {
        return Ok(t);
    }
    let t = app.ytdlp.transcript(&video_id).await?;
    app.db.save_transcript(&t)?;
    Ok(t)
}
/// Chapters, what people replay and the like. Videos saved before the app kept these are looked up once.
#[tauri::command]
pub async fn youtube_details(app: S<'_>, video_id: String) -> Result<Value> {
    let saved = app.db.details(&video_id)?.ok_or_else(|| AppError::new("not_found", "This video has no transcript yet."))?;
    if saved["chapters"].is_array() {
        return Ok(saved);
    }
    let video = app.ytdlp.video(&video_id).await?;
    app.db.set_details(&video_id, &video)?;
    Ok(video)
}
#[tauri::command]
pub fn player_url(app: S) -> Option<String> {
    app.player.clone()
}
#[tauri::command]
pub fn link_take(app: S) -> Option<String> {
    app.link.lock().unwrap_or_else(|e| e.into_inner()).take()
}
/// Opens the page with the bookmark in the user's browser. Test runs only get its address.
#[tauri::command]
pub fn bookmark_open(app: S) -> Result<String> {
    let page = app.player.as_ref().map(|p| p.replace("/player", "/bookmark")).ok_or_else(|| AppError::new("file", "The page could not be opened. Restart the app and try again."))?;
    if debug_env("YDS_DATA_DIR").is_none() {
        tauri_plugin_opener::open_url(&page, None::<&str>).map_err(|e| AppError::new("file", e.to_string()))?;
    }
    Ok(page)
}
/// Suggestions are a nicety: any failure is an empty list.
#[tauri::command]
pub async fn youtube_suggest(app: S<'_>, query: String) -> Result<Vec<String>> {
    if debug_env("YDS_DATA_DIR").is_some() {
        return Ok(vec![]);
    }
    let url = "https://suggestqueries.google.com/complete/search";
    let req = app.router.http.get(url).query(&[("client", "firefox"), ("ds", "yt"), ("oe", "utf-8"), ("q", query.trim())]);
    let Ok(res) = req.timeout(Duration::from_secs(4)).send().await else { return Ok(vec![]) };
    let v: Value = res.json().await.unwrap_or(Value::Null);
    Ok(v[1].as_array().into_iter().flatten().filter_map(|s| s.as_str().map(String::from)).take(6).collect())
}
#[tauri::command]
pub async fn ytdlp_version(app: S<'_>) -> Result<String> {
    app.ytdlp.version().await
}
#[tauri::command]
pub async fn ytdlp_update(app: S<'_>) -> Result<String> {
    app.ytdlp.update().await
}

#[tauri::command]
pub async fn youtube_list(app: S<'_>, input: String) -> Result<VideoList> {
    app.ytdlp.list(&list_link(&input)?, 100).await
}
fn list_link(input: &str) -> Result<ListLink> {
    parse_list(input).ok_or_else(|| AppError::new("bad_link", "That is not a YouTube channel or playlist link."))
}

#[tauri::command]
pub fn licenses_open(app: AppHandle) -> Result<()> {
    let file = app.path().resource_dir().map(|d| d.join("LICENSES.txt")).map_err(|e| AppError::new("file", e.to_string()))?;
    tauri_plugin_opener::open_path(file, None::<&str>).map_err(|e| AppError::new("file", e.to_string()))
}

// --- speech ---

#[tauri::command]
pub fn speech_ready(app: S) -> bool {
    app.speech.ready()
}
/// Stopped with `text_stop`, like any other running request.
#[tauri::command]
pub async fn speech_transcribe(app: S<'_>, video_id: String, request_id: String, on_progress: Channel<Progress>) -> Result<Transcript> {
    if !valid_id(&video_id) {
        return Err(AppError::new("bad_link", "That is not a YouTube video id."));
    }
    let running = Running::start(&app, &request_id);
    let details = std::sync::Mutex::new(Value::Null);
    let audio = |dir: PathBuf| {
        let (app, details, id) = (&app, &details, &video_id);
        async move {
            let (file, video) = app.ytdlp.audio(id, &dir).await?;
            *details.lock().unwrap_or_else(|e| e.into_inner()) = video;
            Ok(file)
        }
    };
    let progress = move |p| {
        let _ = on_progress.send(p);
    };
    let (language, segments) = app.speech.transcribe(&app.router.http, audio, progress, running.token.clone()).await?;
    let video = details.into_inner().unwrap_or_else(|e| e.into_inner());
    let t = Transcript { video_id, language, auto: true, local: true, segments, video };
    app.db.save_transcript(&t)?;
    Ok(t)
}

// --- what the picture shows ---

/// The video without its sound, for the page to look at. Nothing of it stays on disk. Stopped with `text_stop`.
#[tauri::command]
pub async fn screen_video(app: S<'_>, video_id: String, size: Picture, request_id: String) -> Result<tauri::ipc::Response> {
    let running = Running::start(&app, &request_id);
    let dir = tempfile::tempdir()?;
    let file = tokio::select! {
        f = app.ytdlp.picture(&video_id, size, dir.path()) => f?,
        _ = running.token.cancelled() => return Err(stopped()),
    };
    Ok(tauri::ipc::Response::new(fs::read(file)?))
}
/// An empty list takes out what was read before.
#[tauri::command]
pub fn screen_save(app: S, video_id: String, shown: Vec<Segment>, video: Option<Value>) -> Result<()> {
    if !valid_id(&video_id) {
        return Err(AppError::new("bad_link", "That is not a YouTube video id."));
    }
    app.db.save_shown(&video_id, shown, &video.unwrap_or(Value::Null))
}

// --- everything gathered so far ---

#[tauri::command]
pub fn library_search(app: S, query: String, any: bool, videos: Option<Vec<String>>, limit: i64) -> Result<Vec<Hit>> {
    app.db.search_library(&query, any, videos.as_deref(), limit)
}
#[tauri::command]
pub fn library_size(app: S) -> Result<i64> {
    app.db.library_size()
}
#[tauri::command]
pub fn library_videos(app: S) -> Result<Vec<Value>> {
    app.db.library_videos()
}
#[tauri::command]
pub fn watched_list(app: S) -> Result<serde_json::Map<String, Value>> {
    app.db.watched()
}
#[tauri::command]
pub fn watched_set(app: S, video_id: String, at: f64, length: f64) -> Result<()> {
    if !valid_id(&video_id) || !(at >= 0.0 && length > 0.0) {
        return Err(AppError::new("data", "That is not a place in a video."));
    }
    app.db.set_watched(&video_id, at.min(length), length)
}
#[tauri::command]
pub fn highlights_list(app: S, video_id: Option<String>) -> Result<Vec<Highlight>> {
    app.db.highlights(video_id.as_deref())
}
#[tauri::command]
pub fn highlight_add(app: S, video_id: String, start: f64, text: String) -> Result<Highlight> {
    app.db.add_highlight(&video_id, start, &text)
}
#[tauri::command]
pub fn highlight_note(app: S, id: String, note: String) -> Result<()> {
    app.db.note_highlight(&id, &note)
}
#[tauri::command]
pub fn highlight_delete(app: S, id: String) -> Result<()> {
    app.db.delete_highlight(&id)
}
#[tauri::command]
pub fn kept_get(app: S, keys: Vec<String>) -> Result<serde_json::Map<String, Value>> {
    app.db.kept(&keys)
}
#[tauri::command]
pub fn kept_set(app: S, entries: serde_json::Map<String, Value>) -> Result<()> {
    app.db.keep(&entries)
}

// --- following ---

#[tauri::command]
pub fn follows_list(app: S) -> Result<Vec<Follow>> {
    app.db.follows()
}
/// A channel link or @handle follows the channel, anything else is a topic.
#[tauri::command]
pub async fn follow_add(app: S<'_>, input: String) -> Result<()> {
    let input = input.trim();
    if input.is_empty() || input.len() > 200 {
        return Err(AppError::new("bad_query", "Type a topic, or paste a channel link."));
    }
    let (id, found) = match parse_list(input) {
        Some(link) if link.channel => {
            let list = app.ytdlp.list(&link, 15).await?;
            // Handles change, ids do not. This also recognises a channel followed through another link.
            let source = match list.videos.first().and_then(|v| v["channelId"].as_str()).filter(|c| !c.is_empty()) {
                Some(c) => format!("https://www.youtube.com/channel/{c}/videos"),
                None => link.url,
            };
            (app.db.add_follow("channel", &list.title, &source)?, list.videos)
        }
        Some(_) => return Err(AppError::new("bad_link", "Playlists can't be followed. Paste a channel link, or type a topic.")),
        None if input.contains("://") => return Err(AppError::new("bad_link", "That is not a YouTube channel link.")),
        None => {
            let found = app.ytdlp.this_week(input, 12).await?;
            (app.db.add_follow("topic", input, input)?, found)
        }
    };
    app.db.record_check(&id, &found)?;
    Ok(())
}
/// Returns how many videos are new.
#[tauri::command]
pub async fn follow_check(app: S<'_>, id: String) -> Result<usize> {
    let (kind, source) = app.db.follow(&id)?;
    let found = if kind == "channel" {
        app.ytdlp.list(&ListLink { url: source, channel: true }, 15).await.map(|l| l.videos)
    } else {
        app.ytdlp.this_week(&source, 12).await
    };
    match found {
        Ok(found) => app.db.record_check(&id, &found),
        Err(e) => {
            app.db.fail_check(&id, &e.message)?;
            Err(e)
        }
    }
}
#[tauri::command]
pub fn follow_seen(app: S, video_ids: Vec<String>) -> Result<()> {
    app.db.mark_seen(&video_ids)
}
#[tauri::command]
pub fn follow_remove(app: S, id: String) -> Result<()> {
    app.db.delete_follow(&id)
}

// --- AI assistants ---

#[tauri::command]
pub fn assistant_launch() -> Result<assistants::Launch> {
    assistants::launch()
}
#[tauri::command]
pub fn assistant_log(app: S, limit: i64) -> Result<Vec<assistants::Activity>> {
    app.db.assistant_log(limit)
}
#[tauri::command]
pub async fn assistant_connections(app: S<'_>) -> Result<Vec<connect::Connection>> {
    connect::list(&app.db)
}
#[tauri::command]
pub async fn assistant_connect(app: S<'_>, client: connect::Client, on: bool) -> Result<()> {
    connect::set(&app.db, client, on).await
}
#[tauri::command]
pub fn outside_changes(app: S) -> Result<i64> {
    app.db.outside_changes()
}

// --- files: the user always picks the place, except in test runs ---

async fn ask_save(handle: &AppHandle, name: &str) -> Option<PathBuf> {
    let name: String = name.chars().map(|c| if "/\\:*?\"<>|".contains(c) || c.is_control() { '-' } else { c }).collect();
    if let Some(dir) = debug_env("YDS_SAVE_DIR") {
        return Some(PathBuf::from(dir).join(name));
    }
    let (tx, rx) = tokio::sync::oneshot::channel();
    handle.dialog().file().set_file_name(name).save_file(move |p| {
        let _ = tx.send(p);
    });
    rx.await.ok().flatten().and_then(|p| p.into_path().ok())
}

/// Returns false when the user closed the dialog.
#[tauri::command]
pub async fn save_file(handle: AppHandle, name: String, base64: String) -> Result<bool> {
    let bytes = base64::engine::general_purpose::STANDARD.decode(base64).map_err(|_| AppError::new("data", "Nothing to save."))?;
    let Some(path) = ask_save(&handle, &name).await else { return Ok(false) };
    fs::write(path, bytes)?;
    Ok(true)
}
#[tauri::command]
pub async fn image_export(handle: AppHandle, app: S<'_>, id: String, name: String) -> Result<bool> {
    let file = app.db.image_file(&id)?;
    let ext = file.rsplit('.').next().unwrap_or("png").to_string();
    let Some(path) = ask_save(&handle, &format!("{name}.{ext}")).await else { return Ok(false) };
    fs::copy(app.images.join(file), path)?;
    Ok(true)
}
/// The image itself, to put inside an exported page.
#[tauri::command]
pub fn image_data(app: S, id: String) -> Result<String> {
    let file = app.db.image_file(&id)?;
    let ext = file.rsplit('.').next().unwrap_or("png").replace("jpg", "jpeg");
    Ok(format!("data:image/{ext};base64,{}", base64::engine::general_purpose::STANDARD.encode(fs::read(app.images.join(&file))?)))
}
#[tauri::command]
pub fn notes_dir(app: S) -> Result<Option<PathBuf>> {
    notes::dir(&app.db)
}
/// Returns None when the user closed the dialog.
#[tauri::command]
pub async fn notes_choose(handle: AppHandle, app: S<'_>) -> Result<Option<PathBuf>> {
    let dir = if let Some(d) = debug_env("YDS_NOTES_DIR") {
        d.into()
    } else {
        let (tx, rx) = tokio::sync::oneshot::channel();
        handle.dialog().file().pick_folder(move |p| {
            let _ = tx.send(p);
        });
        let Some(d) = rx.await.ok().flatten().and_then(|p| p.into_path().ok()) else { return Ok(None) };
        d
    };
    notes::choose(&app.db, dir.clone())?;
    Ok(Some(dir))
}
#[tauri::command]
pub fn notes_save(app: S, notes: Vec<notes::Note>) -> Result<Vec<notes::Saved>> {
    notes::save(&app.db, &notes)
}
#[tauri::command]
pub fn notes_show(app: S, key: String) -> Result<()> {
    tauri_plugin_opener::reveal_item_in_dir(notes::path(&app.db, &key)?).map_err(|e| AppError::new("file", e.to_string()))
}
#[tauri::command]
pub fn print_page(window: tauri::WebviewWindow) -> Result<()> {
    window.print().map_err(|e| AppError::new("print", format!("Printing failed: {e}")))
}
#[tauri::command]
pub async fn backup_create(handle: AppHandle, app: S<'_>, name: String) -> Result<bool> {
    let Some(path) = ask_save(&handle, &name).await else { return Ok(false) };
    backup::create(&app.db, &app.images, &path)?;
    Ok(true)
}
#[tauri::command]
pub async fn backup_restore(handle: AppHandle, app: S<'_>) -> Result<bool> {
    let path = if let Some(p) = debug_env("YDS_RESTORE_FILE") {
        p.into()
    } else {
        let (tx, rx) = tokio::sync::oneshot::channel();
        handle.dialog().file().add_filter("Backup", &["zip"]).pick_file(move |p| {
            let _ = tx.send(p);
        });
        let Some(p) = rx.await.ok().flatten().and_then(|p| p.into_path().ok()) else { return Ok(false) };
        p
    };
    restore(&app, &path)?;
    Ok(true)
}
#[derive(Serialize)]
pub struct Backups {
    saved: Vec<backup::Saved>,
    error: Option<String>,
}
/// Those the app made by itself.
#[tauri::command]
pub async fn backups_list(app: S<'_>) -> Result<Backups> {
    Ok(Backups { saved: backup::saved(&app.backups), error: app.backup_error.lock().unwrap_or_else(|e| e.into_inner()).clone() })
}
#[tauri::command]
pub async fn backup_restore_saved(app: S<'_>, name: String) -> Result<()> {
    // Only a name from the list, so nothing else can be opened with it.
    let one = backup::saved(&app.backups).into_iter().find(|s| s.name == name).ok_or_else(|| AppError::new("not_found", "That backup is no longer there."))?;
    restore(&app, &app.backups.join(one.name))
}
/// What is there now is kept first, so a restore can itself be undone.
fn restore(app: &App, path: &std::path::Path) -> Result<()> {
    let allowed = app.db.setting("app")?.unwrap_or(json!({}));
    backup::keep(&app.db, &app.images, &app.backups, backup::BEFORE_RESTORING)?;
    backup::restore(&app.db, &app.images, path)?;
    backup::prune(&app.backups, backup::BEFORE_RESTORING);
    // What assistants may do is a decision about now, which a backup from another day must not change.
    let mut settings = app.db.setting("app")?.unwrap_or(json!({}));
    for k in ["assistants", "assistantsAdd"] {
        settings[k] = json!(allowed[k] == true);
    }
    app.db.set_setting("app", &settings)
}
