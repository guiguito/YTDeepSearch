//! `yt-deepsearch://open?url=…`, sent by the bookmark a user keeps in their browser. Any web page can send
//! one too, so nothing but a YouTube address gets through, and all it can do is open.
use crate::{
    ytdlp::{parse_list, parse_video_id},
    App,
};
use tauri::{AppHandle, Emitter, Manager};

const SCHEME: &str = "yt-deepsearch";

/// The video, playlist or channel asked for, with its address rebuilt from its parts. Empty for a YouTube page
/// that is none of these, so the app can say so. None when it is not for us.
fn read(url: &str) -> Option<String> {
    let url = reqwest::Url::parse(url).ok()?;
    if url.scheme() != SCHEME || url.host_str() != Some("open") {
        return None;
    }
    let page = url.query_pairs().find(|(k, _)| k == "url").map(|(_, v)| v.into_owned()).unwrap_or_default();
    Some(match parse_video_id(&page) {
        Some(id) => format!("https://www.youtube.com/watch?v={id}"),
        None => parse_list(&page).map(|l| l.url).unwrap_or_default(),
    })
}

/// Kept until the page asks for it: the link may be what started the app.
pub fn open<'a>(handle: &AppHandle, urls: impl Iterator<Item = &'a str>) {
    let Some(link) = urls.filter_map(read).last() else { return };
    let Some(app) = handle.try_state::<App>() else { return };
    *app.link.lock().unwrap_or_else(|e| e.into_inner()) = Some(link);
    let _ = handle.emit("open-link", ());
    if let Some(w) = handle.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_youtube_gets_through() {
        let ask = |page: &str| read(reqwest::Url::parse_with_params("yt-deepsearch://open", [("url", page)]).unwrap().as_str());
        assert_eq!(ask("https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PL1&t=5s").as_deref(), Some("https://www.youtube.com/watch?v=dQw4w9WgXcQ"));
        assert_eq!(ask("https://www.youtube.com/shorts/dQw4w9WgXcQ").as_deref(), Some("https://www.youtube.com/watch?v=dQw4w9WgXcQ"));
        assert_eq!(ask("https://www.youtube.com/@3blue1brown/featured").as_deref(), Some("https://www.youtube.com/@3blue1brown/videos"));
        assert_eq!(ask("https://www.youtube.com/playlist?list=PLZHQ-3pi").as_deref(), Some("https://www.youtube.com/playlist?list=PLZHQ-3pi"));
        for page in ["https://www.youtube.com/", "https://evil.com/watch?v=dQw4w9WgXcQ", "file:///etc/passwd", "javascript:alert(1)", ""] {
            assert_eq!(ask(page).as_deref(), Some(""), "{page}");
        }
        for url in ["yt-deepsearch://delete?url=https://youtu.be/dQw4w9WgXcQ", "https://open?url=x", "nonsense"] {
            assert_eq!(read(url), None, "{url}");
        }
    }
}
