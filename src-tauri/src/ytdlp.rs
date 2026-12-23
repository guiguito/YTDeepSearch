use crate::error::{AppError, Result};
use base64::Engine;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use std::{
    fs,
    path::{Path, PathBuf},
    process::Stdio,
    sync::{OnceLock, RwLock},
    time::{Duration, Instant},
};
use tokio::{process::Command, sync::{Mutex, Semaphore}};

const RELEASES: &str = "https://github.com/yt-dlp/yt-dlp/releases";
const TIMEOUT: Duration = Duration::from_secs(60);
const DAY: Duration = Duration::from_secs(86_400);
/// How often failures may make it look for a newer copy.
const LOOK_AGAIN: Duration = Duration::from_secs(3600);

#[cfg(target_os = "macos")]
const BUILD: (&str, &str) = ("yt-dlp_macos.zip", "yt-dlp_macos");
#[cfg(all(windows, target_arch = "x86_64"))]
const BUILD: (&str, &str) = ("yt-dlp_win.zip", "yt-dlp.exe");
#[cfg(all(windows, target_arch = "aarch64"))]
const BUILD: (&str, &str) = ("yt-dlp_win_arm64.zip", "yt-dlp_arm64.exe");
#[cfg(all(target_os = "linux", target_arch = "x86_64"))]
const BUILD: (&str, &str) = ("yt-dlp_linux.zip", "yt-dlp_linux");
#[cfg(all(target_os = "linux", target_arch = "aarch64"))]
const BUILD: (&str, &str) = ("yt-dlp_linux_aarch64.zip", "yt-dlp_linux_aarch64");

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
pub struct Segment {
    pub text: String,
    pub start: f64,
    pub duration: f64,
    /// Read from the picture rather than heard.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub shown: bool,
}

#[derive(Deserialize, Clone, Copy, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Picture {
    Small,
    Medium,
    Large,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Transcript {
    pub video_id: String,
    pub language: String,
    /// Machine-made captions, as opposed to captions the creator uploaded.
    pub auto: bool,
    /// Made by this app from the sound.
    #[serde(default)]
    pub local: bool,
    pub segments: Vec<Segment>,
    /// Full metadata, which search results lack (likes, exact date, description).
    pub video: Value,
}

pub struct YtDlp {
    /// Folder shipped with the app.
    bundled: PathBuf,
    /// Newer copies downloaded since, one folder per version.
    updates: PathBuf,
    exe: RwLock<PathBuf>,
    slots: Semaphore,
    http: reqwest::Client,
    releases: String,
    /// Held during an update, so there is one at a time. When it last looked for one.
    looked: Mutex<Option<Instant>>,
    /// Told when someone waits for an update: true as it starts, false once it is over.
    pub on_wait: OnceLock<Box<dyn Fn(bool) + Send + Sync>>,
}

pub fn valid_id(id: &str) -> bool {
    id.len() == 11 && id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

/// Accepts a bare id or any common YouTube link.
pub fn parse_video_id(input: &str) -> Option<String> {
    let s = input.trim();
    if valid_id(s) {
        return Some(s.into());
    }
    let rest = s.strip_prefix("https://").or_else(|| s.strip_prefix("http://")).unwrap_or(s);
    let (host, path) = rest.split_once('/')?;
    let host = host.strip_prefix("www.").or_else(|| host.strip_prefix("m.")).or_else(|| host.strip_prefix("music.")).unwrap_or(host);
    let first = |p: &str| p.split(['?', '&', '#', '/']).next().unwrap_or("").to_string();
    let id = match host {
        "youtu.be" => first(path),
        "youtube.com" | "youtube-nocookie.com" => {
            if let Some(p) = ["shorts/", "live/", "embed/", "v/"].iter().find_map(|k| path.strip_prefix(k)) {
                first(p)
            } else {
                let query = path.split_once('?')?.1;
                first(query.split('&').find_map(|kv| kv.strip_prefix("v="))?)
            }
        }
        _ => return None,
    };
    valid_id(&id).then_some(id)
}

/// A link to many videos.
#[derive(Debug, PartialEq)]
pub struct ListLink {
    pub url: String,
    pub channel: bool,
}

/// Accepts playlist links, channel links and bare @handles. The address is rebuilt from its parts,
/// so nothing else in the text reaches yt-dlp.
pub fn parse_list(input: &str) -> Option<ListLink> {
    let s = input.trim();
    let word = |s: &str| !s.is_empty() && s.len() <= 200 && s.chars().all(|c| c.is_alphanumeric() || "-_.%".contains(c));
    let channel = |path: String| Some(ListLink { url: format!("https://www.youtube.com/{path}/videos"), channel: true });
    if let Some(h) = s.strip_prefix('@') {
        return word(h).then(|| channel(format!("@{h}")))?;
    }
    let rest = s.strip_prefix("https://").or_else(|| s.strip_prefix("http://")).unwrap_or(s);
    let (host, path) = rest.split_once('/')?;
    if !matches!(host.strip_prefix("www.").or_else(|| host.strip_prefix("m.")).unwrap_or(host), "youtube.com") {
        return None;
    }
    if let Some(q) = path.strip_prefix("playlist?") {
        let id = q.split('&').find_map(|kv| kv.strip_prefix("list="))?;
        return word(id).then(|| ListLink { url: format!("https://www.youtube.com/playlist?list={id}"), channel: false });
    }
    let mut parts = path.split(['/', '?', '#']);
    let first = parts.next()?;
    if let Some(h) = first.strip_prefix('@') {
        return word(h).then(|| channel(format!("@{h}")))?;
    }
    let name = parts.next()?;
    (["channel", "c", "user"].contains(&first) && word(name)).then(|| channel(format!("{first}/{name}")))?
}

#[derive(Serialize, Debug)]
pub struct VideoList {
    pub title: String,
    pub videos: Vec<Value>,
    /// How many the list holds, when YouTube says so. Only the first 100 are read.
    pub total: Option<i64>,
}

/// Entries of a channel or playlist leave out the channel: it is only named once, at the top.
fn to_list(v: &Value, channel: bool) -> VideoList {
    let videos = v["entries"]
        .as_array()
        .into_iter()
        .flatten()
        .filter(|e| e["live_status"] != "is_upcoming" && e["live_status"] != "is_live")
        .filter_map(|e| {
            let mut e = e.clone();
            for k in ["channel", "channel_id"] {
                if e[k].is_null() {
                    e[k] = v[k].clone();
                }
            }
            to_video(&e)
        })
        .collect();
    let title = if channel { &v["channel"] } else { &v["title"] };
    VideoList { title: title.as_str().or(v["title"].as_str()).unwrap_or("Untitled list").into(), videos, total: v["playlist_count"].as_i64() }
}

fn clock(seconds: i64) -> String {
    let (h, m, s) = (seconds / 3600, seconds % 3600 / 60, seconds % 60);
    if h > 0 { format!("{h}:{m:02}:{s:02}") } else { format!("{m}:{s:02}") }
}

/// yt-dlp's record -> the shape the UI uses. Also drops live streams and removed videos (no duration).
pub fn to_video(v: &Value) -> Option<Value> {
    let id = v["id"].as_str().filter(|i| valid_id(i))?;
    let duration = v["duration"].as_f64()? as i64;
    let mut video = json!({
        "id": id,
        "title": v["title"].as_str().unwrap_or("Untitled"),
        "description": v["description"].as_str().unwrap_or("").chars().take(1000).collect::<String>(),
        "thumbnail": format!("https://i.ytimg.com/vi/{id}/hqdefault.jpg"),
        "channelName": v["channel"].as_str().or(v["uploader"].as_str()).unwrap_or("Unknown channel"),
        "channelId": v["channel_id"].as_str().unwrap_or(""),
        "duration": clock(duration),
        "viewCount": v["view_count"].as_i64().unwrap_or(0),
        "likeCount": v["like_count"].as_i64(),
        "subscriberCount": v["channel_follower_count"].as_i64(),
        "publishedAt": v["timestamp"].as_i64().map(|t| t * 1000),
        "url": format!("https://www.youtube.com/watch?v={id}"),
    });
    // Only a video's own page carries these. An empty list means there are none; no list, that nobody looked.
    if v["automatic_captions"].is_object() {
        video["chapters"] = chapters(v);
        video["replayed"] = v["heatmap"].as_array().into_iter().flatten().map(|h| json!((h["value"].as_f64().unwrap_or(0.0) * 100.0).round() / 100.0)).collect();
    }
    Some(video)
}

fn chapters(v: &Value) -> Value {
    let one = |c: &Value| {
        let title = c["title"].as_str()?.trim();
        // yt-dlp's name for what comes before the first chapter.
        (!title.is_empty() && !title.starts_with("<Untitled Chapter")).then(|| json!({ "start": c["start_time"].as_f64().unwrap_or(0.0), "title": title }))
    };
    v["chapters"].as_array().into_iter().flatten().filter_map(one).collect()
}

/// What to narrow a search to. Anything unknown is ignored.
#[derive(Deserialize, Default)]
#[serde(default)]
pub struct Filters {
    length: String,
    date: String,
    sort: String,
}
impl Filters {
    /// YouTube's `sp` parameter: a small protobuf message, in base64. None when nothing is narrowed.
    /// Sorting by newest is not here, because YouTube ignores it; the UI does that.
    fn sp(&self) -> Option<String> {
        let length = match self.length.as_str() { "short" => 1, "long" => 2, "medium" => 3, _ => 0 };
        let date = match self.date.as_str() { "week" => 3, "month" => 4, "year" => 5, _ => 0 };
        let views = self.sort == "views";
        if length == 0 && date == 0 && !views {
            return None;
        }
        let mut only = vec![];
        if date > 0 {
            only.extend([0x08, date]);
        }
        only.extend([0x10, 1]); // videos, not channels or playlists
        if length > 0 {
            only.extend([0x18, length]);
        }
        let mut all: Vec<u8> = if views { vec![0x08, 3] } else { vec![] };
        all.extend([0x12, only.len() as u8]);
        all.extend(only);
        Some(base64::engine::general_purpose::STANDARD.encode(all))
    }
}

#[derive(Debug, PartialEq)]
pub struct Track {
    pub key: String,
    pub auto: bool,
}

/// Picks captions in the language actually spoken. YouTube also lists a machine
/// translation per language, and answers those with HTTP 429, so they are never chosen
/// while an original exists.
///
/// YouTube sometimes mishears the language outright. When it claims one with its own script
/// but the title and description contain none of it, uploaded captions are trusted instead.
pub fn pick_track(info: &Value) -> Option<Track> {
    let keys = |k: &str| -> Vec<String> {
        info[k].as_object().into_iter().flat_map(|o| o.keys().cloned()).filter(|k| k != "live_chat").collect()
    };
    let (manual, auto) = (keys("subtitles"), keys("automatic_captions"));
    let base = |s: &str| s.split('-').next().unwrap_or(s).to_string();
    let originals: Vec<&String> = auto.iter().filter(|k| k.ends_with("-orig")).collect();
    // Without a declared language, a single original track identifies it.
    let lang = info["language"].as_str().map(String::from).or_else(|| match originals.as_slice() {
        [only] => only.strip_suffix("-orig").map(String::from),
        _ => None,
    });
    let track = |key: &String, auto| Some(Track { key: key.clone(), auto });
    let own_script = ["ko", "ja", "zh", "ru", "uk", "bg", "ar", "fa", "ur", "he", "iw", "el", "hi", "bn", "ta", "te", "mr", "th"];
    let written = format!("{}{}", info["title"].as_str().unwrap_or(""), info["description"].as_str().unwrap_or(""));
    // U+024F ends the Latin letters.
    let latin_only = !written.is_empty() && !written.chars().any(|c| c.is_alphabetic() && c > '\u{24F}');
    let lang = lang.filter(|l| manual.is_empty() || !latin_only || !own_script.contains(&base(l).as_str()));

    if let Some(lang) = &lang {
        if let Some(k) = manual.iter().find(|k| *k == lang).or_else(|| manual.iter().find(|k| base(k) == base(lang))) {
            return track(k, false);
        }
        for want in [format!("{lang}-orig"), format!("{}-orig", base(lang))] {
            if let Some(k) = auto.iter().find(|k| **k == want) {
                return track(k, true);
            }
        }
        if originals.is_empty() {
            if let Some(k) = auto.iter().find(|k| *k == lang).or_else(|| auto.iter().find(|k| **k == base(lang))) {
                return track(k, true);
            }
        }
    }
    let english = |k: &&String| base(k) == "en";
    manual
        .iter()
        .find(english)
        .or(manual.first())
        .and_then(|k| track(k, false))
        .or_else(|| originals.iter().copied().find(english).or(originals.first().copied()).and_then(|k| track(k, true)))
}

pub fn parse_json3(v: &Value) -> Vec<Segment> {
    v["events"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|e| {
            let raw: String = e["segs"].as_array()?.iter().filter_map(|s| s["utf8"].as_str()).collect();
            let text = raw.split_whitespace().collect::<Vec<_>>().join(" ");
            (!text.is_empty()).then(|| Segment {
                text,
                start: e["tStartMs"].as_f64().unwrap_or(0.0) / 1000.0,
                duration: e["dDurationMs"].as_f64().unwrap_or(0.0) / 1000.0,
                shown: false,
            })
        })
        .collect()
}

const FAILED: &str = "YouTube could not be read. It may have changed something: the app gets a corrected reader by itself as soon as there is one.";

fn explain(stderr: &str) -> AppError {
    let line = stderr.lines().rev().find(|l| l.contains("ERROR")).unwrap_or(stderr.lines().last().unwrap_or("")).trim();
    let has = |needles: &[&str]| needles.iter().any(|n| stderr.contains(n));
    if has(&["Requested format is not available"]) {
        // Not the video's fault: a copy that is out of date finds no formats.
        AppError::new("ytdlp", FAILED)
    } else if has(&["429", "Too Many Requests", "confirm you’re not a bot", "confirm you're not a bot"]) {
        AppError::new("youtube_busy", "YouTube is limiting requests from your connection. Wait a few minutes and try again.")
    } else if has(&["Failed to resolve", "getaddrinfo", "Network is unreachable", "Connection refused", "timed out", "No route to host"]) {
        AppError::new("network", "Could not reach YouTube. Check your internet connection.")
    } else if has(&["Private video", "Video unavailable", "This video is unavailable", "removed", "members-only", "not available"]) {
        AppError::new("video_unavailable", "This video is private, removed or not available in your region.")
    } else if has(&["confirm your age"]) {
        AppError::new("video_unavailable", "This video is age-restricted, so its captions can't be read.")
    } else {
        let detail: String = line.trim_start_matches("ERROR:").trim().chars().take(200).collect();
        AppError::new("ytdlp", format!("{FAILED} It said: {detail}"))
    }
}

fn version_in(dir: &Path) -> Option<String> {
    let v = fs::read_to_string(dir.join("VERSION")).ok()?;
    v.split_whitespace().next().map(String::from)
}

impl YtDlp {
    pub fn new(bundled: PathBuf, updates: PathBuf) -> Self {
        let me = Self { bundled, updates, ..Self::with_exe(PathBuf::new()) };
        me.select();
        me
    }
    /// For tests and debugging: always run this executable.
    pub fn with_exe(exe: PathBuf) -> Self {
        Self {
            bundled: PathBuf::new(),
            updates: PathBuf::new(),
            exe: RwLock::new(exe),
            slots: Semaphore::new(4),
            http: reqwest::Client::new(),
            releases: RELEASES.into(),
            looked: Mutex::default(),
            on_wait: OnceLock::new(),
        }
    }
    /// A copy given for a test is never replaced.
    fn fixed(&self) -> bool {
        self.updates.as_os_str().is_empty()
    }

    /// Uses the newest copy: a downloaded update, or the bundled one after an app upgrade.
    /// Versions are dates (2026.12.12), so text order is time order.
    fn select(&self) {
        let mut best = (version_in(&self.bundled).unwrap_or_default(), self.bundled.clone());
        for e in fs::read_dir(&self.updates).into_iter().flatten().flatten() {
            if let Some(v) = version_in(&e.path()).filter(|v| *v > best.0) {
                best = (v, e.path());
            }
        }
        *self.exe.write().unwrap_or_else(|e| e.into_inner()) = best.1.join(BUILD.1);
    }

    fn exe(&self) -> PathBuf {
        let current = || self.exe.read().unwrap_or_else(|e| e.into_inner()).clone();
        // The app and an assistant share the downloads, and either may have replaced this copy.
        if !self.fixed() && !current().exists() {
            self.select();
        }
        current()
    }

    async fn run(&self, args: &[&str]) -> Result<Vec<u8>> {
        self.run_for(args, TIMEOUT).await
    }
    /// A failure that is not YouTube's or the network's usually means this copy is out of date.
    async fn run_for(&self, args: &[&str], limit: Duration) -> Result<Vec<u8>> {
        let exe = self.exe();
        match self.run_once(args, limit).await {
            Err(e) if e.code == "ytdlp" && self.renew(&exe).await => self.run_once(args, limit).await,
            r => r,
        }
    }
    async fn run_once(&self, args: &[&str], limit: Duration) -> Result<Vec<u8>> {
        let _slot = self.slots.acquire().await.map_err(|_| AppError::new("ytdlp", "The app is closing."))?;
        run_exe(&self.exe(), args, limit).await
    }

    pub async fn version(&self) -> Result<String> {
        Ok(String::from_utf8_lossy(&self.run_once(&["--version"], TIMEOUT).await?).trim().into())
    }

    pub async fn search(&self, query: &str, offset: usize, limit: usize, filters: &Filters) -> Result<Vec<Value>> {
        let (from, to) = (offset + 1, offset + limit);
        if let Some(sp) = filters.sp() {
            return Ok(to_list(&self.flat(&results_page(query, &sp)?, &format!("{from}-{to}")).await?, false).videos);
        }
        let v = self.flat(&format!("ytsearch{to}:{query}"), &format!("{from}-{to}")).await?;
        Ok(v["entries"].as_array().into_iter().flatten().filter_map(to_video).collect())
    }
    async fn flat(&self, source: &str, items: &str) -> Result<Value> {
        let args = ["--flat-playlist", "-J", "--extractor-args", "youtubetab:approximate_date", "--playlist-items", items, "--", source];
        Ok(serde_json::from_slice(&self.run(&args).await?)?)
    }

    pub async fn list(&self, link: &ListLink, limit: usize) -> Result<VideoList> {
        Ok(to_list(&self.flat(&link.url, &format!("1-{limit}")).await?, link.channel))
    }
    /// Videos published this week.
    pub async fn this_week(&self, query: &str, limit: usize) -> Result<Vec<Value>> {
        self.search(query, 0, limit, &Filters { date: "week".into(), ..Default::default() }).await
    }

    /// The sound alone, for transcribing. Returns the file and the video's details.
    pub async fn audio(&self, id: &str, dir: &Path) -> Result<(PathBuf, Value)> {
        let info = self.info(id).await?;
        let output = dir.join("audio.%(ext)s");
        let url = format!("https://www.youtube.com/watch?v={id}");
        self.run_for(
            &["-f", "ba[ext=m4a]/ba[acodec^=mp4a]", "--fixup", "never", "--no-playlist", "-o", &output.to_string_lossy(), "--", &url],
            Duration::from_secs(900),
        )
        .await?;
        let file = fs::read_dir(dir)?.flatten().map(|e| e.path()).find(|p| p.file_stem().is_some_and(|n| n == "audio"));
        let file = file.ok_or_else(|| AppError::new("speech", "The sound of this video could not be downloaded."))?;
        Ok((file, to_video(&info).unwrap_or(Value::Null)))
    }

    /// The picture without the sound, small enough to hold in memory. YouTube's numbers for H.264, which every
    /// web view can play: 160 is 144p, 133 to 135 are 240p to 480p, 136 and 298 are 720p.
    pub async fn picture(&self, id: &str, size: Picture, dir: &Path) -> Result<PathBuf> {
        if !valid_id(id) {
            return Err(AppError::new("bad_link", "That is not a YouTube video id."));
        }
        let formats = match size {
            Picture::Small => "160/133/134",
            Picture::Medium => "134[filesize<?200M]/133/160",
            Picture::Large => "136[filesize<?200M]/298[filesize<?200M]/135[filesize<?200M]/134[filesize<?200M]/133",
        };
        let output = dir.join("picture.%(ext)s");
        let url = format!("https://www.youtube.com/watch?v={id}");
        let none = || AppError::new("picture", "The picture of this video could not be downloaded in a form the app can read.");
        self.run_for(
            &["-f", formats, "--fixup", "never", "--no-playlist", "--max-filesize", "250M", "-o", &output.to_string_lossy(), "--", &url],
            Duration::from_secs(900),
        )
        .await
        .map_err(|e| if e.message.contains("format is not available") { none() } else { e })?;
        fs::read_dir(dir)?.flatten().map(|e| e.path()).find(|p| p.file_stem().is_some_and(|n| n == "picture")).ok_or_else(none)
    }

    async fn info(&self, id: &str) -> Result<Value> {
        if !valid_id(id) {
            return Err(AppError::new("bad_link", "That is not a YouTube video link or id."));
        }
        let out = self.run(&["--skip-download", "-J", "--", &format!("https://www.youtube.com/watch?v={id}")]).await?;
        Ok(serde_json::from_slice(&out)?)
    }

    pub async fn video(&self, id: &str) -> Result<Value> {
        to_video(&self.info(id).await?).ok_or_else(|| AppError::new("video_unavailable", "Live streams and upcoming videos can't be used yet."))
    }

    pub async fn transcript(&self, id: &str) -> Result<Transcript> {
        let info = self.info(id).await?;
        let none = || AppError::new("no_captions", "This video has no captions.");
        let track = pick_track(&info).ok_or_else(none)?;
        let dir = tempfile::tempdir()?;
        let info_file = dir.path().join("info.json");
        fs::write(&info_file, serde_json::to_vec(&info)?)?;
        let output = dir.path().join("captions.%(ext)s");
        self.run(&[
            "--load-info-json",
            &info_file.to_string_lossy(),
            "--skip-download",
            // A video whose formats need a login can still have readable captions.
            "--ignore-no-formats-error",
            if track.auto { "--write-auto-subs" } else { "--write-subs" },
            "--sub-langs",
            &regex_escape(&track.key),
            "--sub-format",
            "json3",
            "-o",
            &output.to_string_lossy(),
        ])
        .await?;
        let file = fs::read_dir(dir.path())?.flatten().map(|e| e.path()).find(|p| p.extension().is_some_and(|x| x == "json3")).ok_or_else(none)?;
        let segments = parse_json3(&serde_json::from_slice(&fs::read(file)?)?);
        if segments.is_empty() {
            return Err(none());
        }
        Ok(Transcript {
            video_id: id.into(),
            language: track.key.trim_end_matches("-orig").into(),
            auto: track.auto,
            local: false,
            segments,
            video: to_video(&info).unwrap_or(Value::Null),
        })
    }

    async fn latest(&self) -> Result<String> {
        // The web redirect carries the tag and, unlike the API, is not rate limited.
        let res = self.http.get(format!("{}/latest", self.releases)).timeout(Duration::from_secs(20)).send().await?.error_for_status()?;
        let tag = res.url().path().rsplit('/').next().unwrap_or("").to_string();
        if tag.len() < 10 || !tag.bytes().all(|b| b.is_ascii_digit() || b == b'.') {
            return Err(AppError::new("update", "Could not read the latest version."));
        }
        Ok(tag)
    }

    pub async fn update(&self) -> Result<String> {
        let mut looked = self.looked.lock().await;
        *looked = Some(Instant::now());
        self.fetch_latest().await
    }
    /// Once a day. Being offline is no reason to say anything: it tries again at the next occasion.
    pub async fn freshen(&self) {
        let mark = self.updates.join(".checked");
        let recent = fs::metadata(&mark).and_then(|m| m.modified()).is_ok_and(|t| t.elapsed().is_ok_and(|e| e < DAY));
        if !self.fixed() && !recent && self.update().await.is_ok() {
            let _ = fs::create_dir_all(&self.updates).and_then(|_| fs::write(mark, ""));
        }
    }
    /// After `failed` could not do its work: true if there is now another copy to try.
    async fn renew(&self, failed: &Path) -> bool {
        if self.fixed() {
            return false;
        }
        let tell = |waiting| if let Some(f) = self.on_wait.get() { f(waiting) };
        let mut looked = match self.looked.try_lock() {
            Ok(l) => l,
            // The daily look, or someone else's failure, is fetching it already.
            Err(_) => {
                tell(true);
                let l = self.looked.lock().await;
                tell(false);
                l
            }
        };
        if self.exe() != failed {
            return true;
        }
        if looked.is_some_and(|t| t.elapsed() < LOOK_AGAIN) {
            return false;
        }
        *looked = Some(Instant::now());
        tell(true);
        let done = self.fetch_latest().await;
        tell(false);
        done.is_ok() && self.exe() != failed
    }
    /// Removes the copies that are no longer used, about 130 MB each. Only at the start, when none can be running.
    pub fn tidy(&self) {
        let used = self.exe();
        for e in fs::read_dir(&self.updates).into_iter().flatten().flatten().filter(|e| e.path().is_dir() && !used.starts_with(e.path())) {
            let _ = fs::remove_dir_all(e.path());
        }
    }

    /// Downloads, verifies and tries the latest release before switching to it.
    async fn fetch_latest(&self) -> Result<String> {
        let tag = self.latest().await?;
        if self.version().await.is_ok_and(|v| v >= tag) {
            return Ok(tag);
        }
        let get = |name: &str| self.http.get(format!("{}/download/{tag}/{name}", self.releases)).timeout(Duration::from_secs(300)).send();
        let sums = get("SHA2-256SUMS").await?.error_for_status()?.text().await?;
        let archive = get(BUILD.0).await?.error_for_status()?.bytes().await?;
        verify(&archive, &sums, BUILD.0)?;

        fs::create_dir_all(&self.updates)?;
        let staging = tempfile::Builder::new().prefix(".new-").tempdir_in(&self.updates)?;
        zip::ZipArchive::new(std::io::Cursor::new(&archive[..]))?.extract(staging.path())?;
        let exe = staging.path().join(BUILD.1);
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            fs::set_permissions(&exe, fs::Permissions::from_mode(0o755))?;
        }
        run_exe(&exe, &["--version"], TIMEOUT).await?;
        fs::write(staging.path().join("VERSION"), &tag)?;
        let dest = self.updates.join(&tag);
        if dest.exists() {
            fs::remove_dir_all(&dest)?;
        }
        fs::rename(staging.keep(), &dest)?;
        self.select();
        Ok(tag)
    }
}

fn results_page(query: &str, sp: &str) -> Result<String> {
    reqwest::Url::parse_with_params("https://www.youtube.com/results", [("search_query", query), ("sp", sp)])
        .map(String::from)
        .map_err(|e| AppError::new("bad_query", e.to_string()))
}

/// --sub-langs takes regular expressions.
fn regex_escape(s: &str) -> String {
    s.chars().flat_map(|c| if c.is_alphanumeric() || c == '-' || c == '_' { vec![c] } else { vec!['\\', c] }).collect()
}

fn verify(bytes: &[u8], sums: &str, name: &str) -> Result<()> {
    let actual: String = Sha256::digest(bytes).iter().map(|b| format!("{b:02x}")).collect();
    let listed = sums.lines().filter_map(|l| l.split_once(char::is_whitespace)).find(|(_, n)| n.trim() == name).map(|(h, _)| h);
    if listed != Some(actual.as_str()) {
        return Err(AppError::new("update", "The download did not match its checksum, so it was discarded."));
    }
    Ok(())
}

async fn run_exe(exe: &Path, args: &[&str], limit: Duration) -> Result<Vec<u8>> {
    let mut cmd = Command::new(exe);
    cmd.args(["--ignore-config", "--no-update", "--no-warnings", "--socket-timeout", "20", "--retries", "2"])
        .args(args)
        .stdin(Stdio::null())
        .env("PYTHONIOENCODING", "utf-8")
        // Set by AppImage launchers; would make yt-dlp load the wrong libraries.
        .env_remove("LD_LIBRARY_PATH")
        .kill_on_drop(true);
    #[cfg(windows)]
    cmd.creation_flags(0x0800_0000); // no console window
    let out = tokio::time::timeout(limit, cmd.output())
        .await
        .map_err(|_| AppError::new("network", "YouTube took too long to answer. Try again."))?
        .map_err(|e| AppError::new("ytdlp", format!("The YouTube reader could not start: {e}")))?;
    if !out.status.success() {
        return Err(explain(&String::from_utf8_lossy(&out.stderr)));
    }
    Ok(out.stdout)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_every_common_link() {
        for s in [
            "dQw4w9WgXcQ",
            " https://www.youtube.com/watch?v=dQw4w9WgXcQ ",
            "https://m.youtube.com/watch?app=desktop&v=dQw4w9WgXcQ&t=3s",
            "youtu.be/dQw4w9WgXcQ?si=x",
            "https://youtube.com/shorts/dQw4w9WgXcQ",
            "https://www.youtube.com/live/dQw4w9WgXcQ?x=1",
        ] {
            assert_eq!(parse_video_id(s).as_deref(), Some("dQw4w9WgXcQ"), "{s}");
        }
        for s in ["", "hello", "https://evil.com/watch?v=dQw4w9WgXcQ", "https://youtube.com/watch?v=../../etc", "--exec=rm"] {
            assert_eq!(parse_video_id(s), None, "{s}");
        }
    }

    #[test]
    fn reads_channel_and_playlist_links_and_nothing_else() {
        let url = |s: &str| parse_list(s).map(|l| (l.url, l.channel));
        for (s, path, channel) in [
            ("@3blue1brown", "@3blue1brown/videos", true),
            ("https://www.youtube.com/@3blue1brown/featured?x=1", "@3blue1brown/videos", true),
            ("youtube.com/channel/UCYO_jab_esuFRV4b17AJtAw", "channel/UCYO_jab_esuFRV4b17AJtAw/videos", true),
            ("https://m.youtube.com/playlist?si=q&list=PLZHQ-3pi", "playlist?list=PLZHQ-3pi", false),
        ] {
            assert_eq!(url(s), Some((format!("https://www.youtube.com/{path}"), channel)), "{s}");
        }
        for s in ["", "@", "@a b", "hello", "https://evil.com/@x", "https://youtube.com/watch?v=dQw4w9WgXcQ&list=PL1", "https://youtube.com/@x\"--exec", "youtube.com/feed/you"] {
            assert_eq!(url(s), None, "{s}");
        }
    }

    #[test]
    fn list_entries_take_the_channel_from_the_list() {
        let e = |id: &str, live: Option<&str>| json!({"id": id, "title": "t", "duration": 60, "channel": null, "live_status": live});
        let v = json!({"title": "C - Videos", "channel": "C", "channel_id": "UC1", "playlist_count": 9, "entries": [e("aaaaaaaaaaa", None), e("bbbbbbbbbbb", Some("is_upcoming"))]});
        let l = to_list(&v, true);
        assert_eq!((l.title.as_str(), l.videos.len(), l.total), ("C", 1, Some(9)));
        assert_eq!((l.videos[0]["channelName"].as_str(), l.videos[0]["channelId"].as_str()), (Some("C"), Some("UC1")));
        assert_eq!(to_list(&v, false).title, "C - Videos");
    }

    fn info(lang: Option<&str>, subs: &[&str], auto: &[&str]) -> Value {
        let m = |k: &[&str]| k.iter().map(|k| (k.to_string(), json!([]))).collect::<serde_json::Map<_, _>>();
        json!({"language": lang, "subtitles": m(subs), "automatic_captions": m(auto)})
    }
    fn pick(lang: Option<&str>, subs: &[&str], auto: &[&str]) -> Option<(String, bool)> {
        pick_track(&info(lang, subs, auto)).map(|t| (t.key, t.auto))
    }

    #[test]
    fn picks_the_spoken_language_and_never_a_translation() {
        let some = |k: &str, a| Some((k.to_string(), a));
        assert_eq!(pick(Some("en"), &["de-DE", "en", "ja"], &["en", "en-orig"]), some("en", false));
        assert_eq!(pick(Some("en-US"), &[], &["de", "en", "en-orig", "fr-orig"]), some("en-orig", true));
        assert_eq!(pick(None, &[], &["en", "fr", "fr-orig"]), some("fr-orig", true));
        assert_eq!(pick(Some("fr"), &["en"], &["en", "fr-orig"]), some("fr-orig", true));
        assert_eq!(pick(Some("pt"), &["pt-BR"], &[]), some("pt-BR", false));
        assert_eq!(pick(Some("ko"), &["en", "fr"], &[]), some("en", false));
        assert_eq!(pick(None, &["live_chat"], &["en", "fr"]), None);
        assert_eq!(pick(None, &[], &[]), None);
    }

    #[test]
    fn a_misheard_language_does_not_beat_uploaded_captions() {
        // Seen on a real English video that YouTube had labelled Korean.
        let mut v = info(Some("ko"), &["en"], &["en", "ko", "ko-orig"]);
        v["title"] = json!("The Ultimate Sourdough Starter Guide");
        assert_eq!(pick_track(&v), Some(Track { key: "en".into(), auto: false }));
        v["title"] = json!("사워도우 스타터 Guide");
        assert_eq!(pick_track(&v), Some(Track { key: "ko-orig".into(), auto: true }));
    }

    #[test]
    fn json3_becomes_clean_segments() {
        let v = json!({"events": [
            {"tStartMs": 0, "id": 1},
            {"tStartMs": 719, "dDurationMs": 4001, "segs": [{"utf8": "in this"}, {"utf8": " video\nwe"}]},
            {"tStartMs": 2470, "aAppend": 1, "segs": [{"utf8": "\n"}]},
        ]});
        assert_eq!(parse_json3(&v), [Segment { text: "in this video we".into(), start: 0.719, duration: 4.001, shown: false }]);
    }

    #[test]
    fn live_and_removed_entries_are_dropped() {
        assert!(to_video(&json!({"id": "dQw4w9WgXcQ", "title": "live", "duration": null})).is_none());
        let v = to_video(&json!({"id": "dQw4w9WgXcQ", "title": "x", "duration": 3723.0, "timestamp": 5})).unwrap();
        assert_eq!((v["duration"].as_str(), v["publishedAt"].as_i64()), (Some("1:02:03"), Some(5000)));
    }

    #[test]
    fn a_videos_own_page_adds_chapters_and_what_is_replayed() {
        let mut v = json!({"id": "dQw4w9WgXcQ", "title": "x", "duration": 60});
        assert!(to_video(&v).unwrap()["chapters"].is_null());
        v["automatic_captions"] = json!({});
        let none = to_video(&v).unwrap();
        assert_eq!((&none["chapters"], &none["replayed"]), (&json!([]), &json!([])));
        v["chapters"] = json!([{"start_time": 0, "title": "<Untitled Chapter 1>"}, {"start_time": 12.5, "title": " Feeding "}]);
        v["heatmap"] = json!([{"start_time": 0, "end_time": 30, "value": 1.0}, {"start_time": 30, "end_time": 60, "value": 0.34409}]);
        let some = to_video(&v).unwrap();
        assert_eq!((&some["chapters"], &some["replayed"]), (&json!([{"start": 12.5, "title": "Feeding"}]), &json!([1.0, 0.34])));
    }

    #[test]
    fn filters_are_written_the_way_youtube_reads_them() {
        let sp = |length: &str, date: &str, sort: &str| Filters { length: length.into(), date: date.into(), sort: sort.into() }.sp();
        // Each of these was seen to narrow real results.
        assert_eq!(sp("long", "year", "views").as_deref(), Some("CAMSBggFEAEYAg=="));
        assert_eq!(sp("short", "", "").as_deref(), Some("EgQQARgB"));
        assert_eq!(sp("", "week", "").as_deref(), Some("EgQIAxAB"));
        assert_eq!(sp("", "", "newest"), None);
        assert_eq!(sp("x", "y", "z"), None);
        assert!(results_page("a&sp=b c", "EgQIAxAB").unwrap().ends_with("search_query=a%26sp%3Db+c&sp=EgQIAxAB"));
    }

    #[test]
    fn errors_are_explained() {
        for (s, code) in [
            ("ERROR: Unable to download video subtitles for 'en': HTTP Error 429: Too Many Requests", "youtube_busy"),
            ("ERROR: [youtube] x: Private video. Sign in", "video_unavailable"),
            ("ERROR: Failed to resolve 'www.youtube.com'", "network"),
            ("ERROR: [youtube] x: Requested format is not available. Use --list-formats", "ytdlp"),
            ("ERROR: something new", "ytdlp"),
        ] {
            assert_eq!(explain(s).code, code, "{s}");
        }
    }

    #[test]
    fn tampered_downloads_are_refused() {
        let sums = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad  a.zip\n";
        assert!(verify(b"abc", sums, "a.zip").is_ok());
        assert!(verify(b"abd", sums, "a.zip").is_err());
        assert!(verify(b"abc", sums, "b.zip").is_err());
    }

    #[test]
    fn newest_copy_wins() {
        let d = tempfile::tempdir().unwrap();
        let (b, u) = (d.path().join("bundled"), d.path().join("updates"));
        for (dir, v) in [(b.clone(), "2026.12.12 x.zip"), (u.join("a"), "2026.10.01"), (u.join("b"), "2027.01.02")] {
            fs::create_dir_all(&dir).unwrap();
            fs::write(dir.join("VERSION"), v).unwrap();
        }
        assert_eq!(YtDlp::new(b.clone(), u.clone()).exe(), u.join("b").join(BUILD.1));
        fs::remove_dir_all(u.join("b")).unwrap();
        assert_eq!(YtDlp::new(b.clone(), u).exe(), b.join(BUILD.1));
    }

    #[cfg(unix)]
    mod updating {
        use super::*;
        use std::{io::Write, os::unix::fs::PermissionsExt, sync::{Arc, atomic::{AtomicUsize, Ordering}}};
        use wiremock::{matchers::path, Mock, MockServer, ResponseTemplate};

        /// Stands in for yt-dlp. Every run is written down beside it.
        fn script(version: &str, works: bool) -> String {
            let answer = if works { "echo '{\"id\":\"dQw4w9WgXcQ\",\"title\":\"t\",\"duration\":60}'" } else { "echo 'ERROR: Unable to extract something' >&2; exit 1" };
            format!("#!/bin/sh\ncase \"$*\" in *--version*) echo {version}; exit;; esac\n{answer}\n")
        }
        async fn github(tag: &str, works: bool) -> MockServer {
            let mut zip = zip::ZipWriter::new(std::io::Cursor::new(vec![]));
            zip.start_file(BUILD.1, zip::write::SimpleFileOptions::default()).unwrap();
            zip.write_all(script(tag, works).as_bytes()).unwrap();
            let zip = zip.finish().unwrap().into_inner();
            let sum: String = Sha256::digest(&zip).iter().map(|b| format!("{b:02x}")).collect();
            let s = MockServer::start().await;
            let ok = |body: Vec<u8>| ResponseTemplate::new(200).set_body_bytes(body);
            Mock::given(path("/latest")).respond_with(ResponseTemplate::new(302).insert_header("location", format!("/tag/{tag}").as_str())).mount(&s).await;
            Mock::given(path(format!("/tag/{tag}"))).respond_with(ok(vec![])).mount(&s).await;
            Mock::given(path(format!("/download/{tag}/SHA2-256SUMS"))).respond_with(ok(format!("{sum}  {}\n", BUILD.0).into_bytes())).mount(&s).await;
            Mock::given(path(format!("/download/{tag}/{}", BUILD.0))).respond_with(ok(zip)).mount(&s).await;
            s
        }
        fn shipped(dir: &Path, server: &MockServer, works: bool) -> YtDlp {
            let b = dir.join("bundled");
            fs::create_dir_all(&b).unwrap();
            fs::write(b.join("VERSION"), "2026.01.01").unwrap();
            fs::write(b.join(BUILD.1), script("2026.01.01", works)).unwrap();
            fs::set_permissions(b.join(BUILD.1), fs::Permissions::from_mode(0o755)).unwrap();
            YtDlp { releases: server.uri(), ..YtDlp::new(b, dir.join("updates")) }
        }
        async fn asked(s: &MockServer, end: &str) -> usize {
            s.received_requests().await.unwrap().iter().filter(|r| r.url.path().ends_with(end)).count()
        }

        #[tokio::test]
        async fn a_failure_fetches_the_new_copy_and_tries_again() {
            let d = tempfile::tempdir().unwrap();
            let s = github("2026.02.02", true).await;
            let y = shipped(d.path(), &s, false);
            let told = Arc::new(AtomicUsize::new(0));
            let t = told.clone();
            let _ = y.on_wait.set(Box::new(move |_| { t.fetch_add(1, Ordering::SeqCst); }));
            // Several at once, as when the captions of a whole selection are read.
            let (a, b, c) = tokio::join!(y.video("dQw4w9WgXcQ"), y.video("dQw4w9WgXcQ"), y.video("dQw4w9WgXcQ"));
            assert!(a.is_ok() && b.is_ok() && c.is_ok(), "{a:?} {b:?} {c:?}");
            assert_eq!((asked(&s, BUILD.0).await, told.load(Ordering::SeqCst)), (1, 6), "downloaded once, and each was told as it began and ended");
            assert_eq!(y.version().await.unwrap(), "2026.02.02");
        }

        #[tokio::test]
        async fn a_failure_no_update_can_fix_is_reported_without_asking_each_time() {
            let d = tempfile::tempdir().unwrap();
            let s = github("2026.01.01", false).await;
            let y = shipped(d.path(), &s, false);
            for _ in 0..3 {
                let e = y.video("dQw4w9WgXcQ").await.unwrap_err();
                assert!(e.code == "ytdlp" && e.message.contains("Unable to extract something"), "{e}");
            }
            assert_eq!((asked(&s, "/latest").await, asked(&s, BUILD.0).await), (1, 0));
        }

        #[tokio::test]
        async fn looks_once_a_day_and_clears_old_copies_at_the_start() {
            let d = tempfile::tempdir().unwrap();
            let s = github("2026.02.02", true).await;
            let y = shipped(d.path(), &s, true);
            let old = d.path().join("updates/2026.01.15");
            fs::create_dir_all(&old).unwrap();
            y.freshen().await;
            y.freshen().await;
            assert_eq!(asked(&s, "/latest").await, 1);
            assert_eq!(y.version().await.unwrap(), "2026.02.02");
            assert!(old.exists(), "a copy may still be running");
            y.tidy();
            assert!(!old.exists());
            assert_eq!(y.version().await.unwrap(), "2026.02.02");
            // Removed by another process: the one that came with the app still works.
            fs::remove_dir_all(d.path().join("updates")).unwrap();
            assert_eq!(y.version().await.unwrap(), "2026.01.01");
        }

        #[tokio::test]
        async fn offline_changes_nothing() {
            let d = tempfile::tempdir().unwrap();
            let s = MockServer::start().await;
            let y = shipped(d.path(), &s, true);
            y.freshen().await;
            assert!(!d.path().join("updates/.checked").exists(), "it tries again later");
            assert_eq!(y.version().await.unwrap(), "2026.01.01");
        }
    }
}
