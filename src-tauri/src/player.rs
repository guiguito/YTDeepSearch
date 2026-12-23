//! Serves two static pages on 127.0.0.1: the one with the bookmark for the user's browser, and the player. YouTube refuses to play (error 153) unless the page
//! around its player has a normal web address, which the app's own window does not have.
use std::{
    io::{Read, Result, Write},
    net::{TcpListener, TcpStream},
    thread,
    time::Duration,
};

const PAGE: &str = include_str!("player.html");
const BOOKMARK: &str = include_str!("bookmark.html");

/// Starts the server for as long as the app runs and returns the page's address.
pub fn serve() -> Result<String> {
    let listener = TcpListener::bind(("127.0.0.1", 0))?;
    let url = format!("http://{}/player", listener.local_addr()?);
    thread::spawn(move || {
        for stream in listener.incoming().flatten() {
            // Browsers open spare connections and leave them idle, so none may block the others.
            thread::spawn(move || answer(stream));
        }
    });
    Ok(url)
}

fn answer(mut stream: TcpStream) -> Result<()> {
    stream.set_read_timeout(Some(Duration::from_secs(5)))?;
    stream.set_write_timeout(Some(Duration::from_secs(5)))?;
    let (mut request, mut chunk) = (Vec::new(), [0; 2048]);
    while !request.windows(4).any(|w| w == b"\r\n\r\n") {
        let n = stream.read(&mut chunk)?;
        if n == 0 || request.len() > 16_384 {
            return Ok(());
        }
        request.extend_from_slice(&chunk[..n]);
    }
    let (status, body) = if request.starts_with(b"GET /player?") || request.starts_with(b"GET /player ") {
        ("200 OK", PAGE)
    } else if request.starts_with(b"GET /bookmark ") {
        ("200 OK", BOOKMARK)
    } else {
        ("404 Not Found", "")
    };
    write!(
        stream,
        "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n{body}",
        body.len()
    )
}

#[cfg(test)]
mod tests {
    #[tokio::test]
    async fn serves_the_player_page_and_nothing_else() {
        let url = super::serve().unwrap();
        assert!(url.starts_with("http://127.0.0.1:"));
        // An idle connection must not hold up the page.
        let _idle = std::net::TcpStream::connect(url.trim_start_matches("http://").trim_end_matches("/player")).unwrap();
        let page = reqwest::get(format!("{url}?v=dQw4w9WgXcQ&t=5")).await.unwrap();
        assert_eq!(page.status(), 200);
        assert!(page.text().await.unwrap().contains("strict-origin-when-cross-origin"));
        let bookmark = reqwest::get(url.replace("/player", "/bookmark")).await.unwrap().text().await.unwrap();
        assert!(bookmark.contains("yt-deepsearch://open?url="));
        for path in ["s", "/../../etc/passwd"] {
            assert_eq!(reqwest::get(format!("{url}{path}")).await.unwrap().status(), 404);
        }
    }
}
