//! Says that long work is done while the user looks at another app.
use crate::debug_env;
use tauri::WebviewWindow;

/// Test runs do not disturb whoever is at the computer, unless they are about this.
fn quiet() -> bool {
    debug_env("YDS_DATA_DIR").is_some() && debug_env("YDS_NOTIFY").is_none()
}

/// macOS asks the user once. Called when long work starts, so the question has a reason.
#[tauri::command]
pub async fn notify_allow() {
    #[cfg(target_os = "macos")]
    if !quiet() {
        let _ = mac_usernotifications::request_auth().await;
    }
}

/// Answers once the notification is gone: true if the user clicked it, and then the app is in front.
/// False at once when they are already looking at the app, whose own message is enough.
#[tauri::command]
pub async fn notify(window: WebviewWindow, title: String, body: String) -> bool {
    if quiet() || window.is_focused().unwrap_or(false) {
        return false;
    }
    let clicked = show(&window, &title, &body).await;
    if clicked {
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
    clicked
}

/// Not through notify-rust: it gives up whenever the main thread happens to be busy.
#[cfg(target_os = "macos")]
async fn show(_: &WebviewWindow, title: &str, body: &str) -> bool {
    use mac_usernotifications::Notification;
    // Gone after a day. Without an end, the library looks twice a second whether it is still there.
    let n = Notification::new().title(title).message(body).timeout(std::time::Duration::from_secs(86_400));
    let Ok(shown) = n.send().await else { return false };
    shown.response().await.is_ok_and(|r| r.is_default_action())
}

#[cfg(not(target_os = "macos"))]
async fn show(window: &WebviewWindow, title: &str, body: &str) -> bool {
    use notify_rust::{Notification, NotificationResponse};
    let mut n = Notification::new();
    n.summary(title).body(body);
    #[cfg(target_os = "linux")]
    n.appname("YT DeepSearch").action("default", "Open");
    // Only the installer registers this name with Windows.
    #[cfg(windows)]
    if !cfg!(debug_assertions) {
        n.app_id(&tauri::Manager::config(window).identifier);
    }
    #[cfg(not(windows))]
    let _ = window;
    let (tx, rx) = tokio::sync::oneshot::channel();
    // Its own thread, because it waits for as long as the notification stays.
    std::thread::spawn(move || {
        let mut clicked = false;
        if let Ok(shown) = n.show() {
            let _ = shown.wait_for_response(|r: &NotificationResponse| {
                clicked = match r {
                    NotificationResponse::Default => true,
                    NotificationResponse::Action(a) => a == "default",
                    _ => false,
                }
            });
        }
        let _ = tx.send(clicked);
    });
    rx.await.unwrap_or(false)
}
