use crate::{
    db::{new_id, now, Db, Usage},
    error::{AppError, Result},
    secrets::KeyStore,
};
use base64::Engine;
use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::time::{Duration, Instant};
use tokio_util::sync::CancellationToken;

pub const DEFAULT_TEXT_MODEL: &str = "mistralai/mistral-5-flash";
pub const DEFAULT_IMAGE_MODEL: &str = "black-forest-labs/flux-3-image-klein";

pub struct OpenRouter {
    pub base: String,
    pub http: reqwest::Client,
}

#[derive(Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct TextRequest {
    pub request_id: String,
    pub feature: String,
    pub project_id: Option<String>,
    pub messages: Value,
    pub temperature: Option<f64>,
    pub max_tokens: u32,
    pub reasoning_effort: Option<String>,
    /// JPEG in base64, for the last message, which calls them picture 1, 2 and so on.
    #[serde(default)]
    pub pictures: Vec<String>,
}
impl TextRequest {
    /// A message with its pictures, each after its number. `image` writes one the way the receiver expects it.
    pub fn parts(&self, text: &str, image: impl Fn(&str) -> Value) -> Value {
        let mut parts = vec![json!({ "type": "text", "text": text })];
        for (i, p) in self.pictures.iter().enumerate() {
            parts.push(json!({ "type": "text", "text": format!("Picture {}:", i + 1) }));
            parts.push(image(p));
        }
        parts.into()
    }
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct TextResult {
    pub text: String,
    pub model: String,
    /// None when it counts in the plan of a tool the user has.
    pub cost: Option<f64>,
    /// The model hit its output limit, so the text is cut short.
    pub truncated: bool,
    pub cancelled: bool,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase", tag = "type", content = "text")]
pub enum Delta {
    Text(String),
    Thinking,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Model {
    pub id: String,
    pub name: String,
    pub description: String,
    pub kind: String,
    pub created: i64,
    pub context: i64,
    /// USD per token.
    pub prompt_price: f64,
    pub completion_price: f64,
    pub aspect_ratios: Vec<String>,
    /// Whether it can be shown pictures. None in a list saved before the app asked.
    #[serde(default)]
    pub sees: Option<bool>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KeyInfo {
    pub limit_remaining: Option<f64>,
    pub usage: Option<f64>,
}

pub fn status_error(status: u16, body: &Value) -> AppError {
    let detail = body["error"]["message"].as_str().unwrap_or("").trim();
    match status {
        401 => AppError::new("invalid_key", "OpenRouter rejected your API key. Check it in Settings."),
        402 => AppError::new("no_credit", "Your OpenRouter account is out of credit. Add some at openrouter.ai/credits."),
        403 => AppError::new("refused", format!("OpenRouter refused this request. {detail}")),
        404 => AppError::new("model", format!("This model is not available. Pick another in Settings. {detail}")),
        413 => AppError::new("too_long", "The selected videos are too long for this request. Remove one and try again."),
        429 => AppError::new("rate_limited", "The model is busy. Wait a moment and try again."),
        500..=599 => AppError::new("provider", format!("The model provider had a problem ({status}). Try again. {detail}")),
        _ if detail.contains("context length") => AppError::new("too_long", "The selected videos are too long for this model. Remove one or pick a model with a larger context."),
        _ => AppError::new("openrouter", format!("OpenRouter error {status}. {detail}")),
    }
}

/// Splits a byte stream into server-sent-event payloads. Works on bytes because a
/// network chunk can end in the middle of a line or of a UTF-8 character.
#[derive(Default)]
pub struct Sse(Vec<u8>);
impl Sse {
    pub fn push(&mut self, bytes: &[u8]) -> Vec<Value> {
        self.0.extend_from_slice(bytes);
        let mut out = vec![];
        while let Some(end) = self.0.iter().position(|b| *b == b'\n') {
            let line: Vec<u8> = self.0.drain(..=end).collect();
            // Comments (": OPENROUTER PROCESSING") and "[DONE]" fail to parse and are skipped.
            if let Some(v) = line.strip_prefix(b"data:").and_then(|p| serde_json::from_slice(p).ok()) {
                out.push(v);
            }
        }
        out
    }
}

fn apply_usage(u: &mut Usage, v: &Value) {
    let int = |v: &Value| v.as_i64().unwrap_or(0);
    u.prompt_tokens = int(&v["prompt_tokens"]);
    u.completion_tokens = int(&v["completion_tokens"]);
    u.reasoning_tokens = int(&v["completion_tokens_details"]["reasoning_tokens"]);
    u.cached_tokens = int(&v["prompt_tokens_details"]["cached_tokens"]);
    u.cost = v["cost"].as_f64().unwrap_or(0.0);
}

/// The usage row of a text request, before and after it ran.
pub fn opened(req: &TextRequest, model: &str) -> Usage {
    Usage {
        id: new_id(),
        created_at: now(),
        kind: "text".into(),
        feature: req.feature.clone(),
        model: model.into(),
        project_id: req.project_id.clone(),
        status: "ok".into(),
        ..Default::default()
    }
}
pub fn closed<T>(u: &mut Usage, started: Instant, outcome: &Result<Option<T>>) {
    u.duration_ms = started.elapsed().as_millis() as i64;
    match outcome {
        Ok(Some(_)) => {}
        Ok(None) => u.status = "stopped".into(),
        Err(e) => {
            u.status = "error".into();
            u.error = Some(e.message.clone());
        }
    }
}

impl OpenRouter {
    pub fn new(base: &str) -> Result<Self> {
        let http = reqwest::Client::builder()
            .connect_timeout(Duration::from_secs(15))
            // Idle limit, not total: long answers may stream for minutes.
            .read_timeout(Duration::from_secs(120))
            .build()?;
        Ok(Self { base: base.trim_end_matches('/').into(), http })
    }

    fn post(&self, path: &str, key: &str, body: &Value) -> reqwest::RequestBuilder {
        self.http.post(format!("{}{path}", self.base)).bearer_auth(key).header("X-Title", "YT DeepSearch").json(body)
    }

    async fn get(&self, path: &str, key: Option<&str>) -> Result<Value> {
        let mut req = self.http.get(format!("{}{path}", self.base)).timeout(Duration::from_secs(30));
        if let Some(k) = key {
            req = req.bearer_auth(k);
        }
        let res = req.send().await?;
        let status = res.status();
        let body: Value = res.json().await.unwrap_or(Value::Null);
        if !status.is_success() {
            return Err(status_error(status.as_u16(), &body));
        }
        Ok(body)
    }

    pub async fn key_info(&self, key: &str) -> Result<KeyInfo> {
        let v = self.get("/key", Some(key)).await?;
        Ok(KeyInfo { limit_remaining: v["data"]["limit_remaining"].as_f64(), usage: v["data"]["usage"].as_f64() })
    }

    /// The only way to run a text model on OpenRouter. Success, failure or stop: it always leaves a usage row.
    pub async fn text(
        &self,
        db: &Db,
        keys: &KeyStore,
        model: &str,
        req: &TextRequest,
        cancel: CancellationToken,
        on_delta: impl Fn(Delta) + Send + Sync,
    ) -> Result<TextResult> {
        let key = keys.require()?;
        let started = Instant::now();
        let mut u = opened(req, model);
        let mut text = String::new();
        let outcome = tokio::select! {
            biased;
            _ = cancel.cancelled() => Ok(None),
            r = self.stream(&key, model, req, &mut u, &mut text, &on_delta) => r.map(Some),
        };
        closed(&mut u, started, &outcome);
        db.log_usage(&u)?;
        // A dropped stream carries no usage chunk, but the tokens were still billed.
        if u.status != "ok" && u.cost == 0.0 {
            if let Some(gen) = &u.generation_id {
                self.settle(db, &key, &u.id, gen).await;
            }
        }
        let finish = outcome?;
        Ok(TextResult {
            text,
            model: model.into(),
            cost: Some(u.cost),
            truncated: finish.as_deref() == Some("length"),
            cancelled: finish.is_none(),
        })
    }

    async fn stream(
        &self,
        key: &str,
        model: &str,
        req: &TextRequest,
        u: &mut Usage,
        text: &mut String,
        on_delta: &(impl Fn(Delta) + Send + Sync),
    ) -> Result<String> {
        let mut body = json!({
            "model": model, "messages": req.messages, "max_tokens": req.max_tokens,
            "stream": true, "usage": { "include": true },
        });
        if let Some(last) = body["messages"].as_array_mut().and_then(|m| m.last_mut()).filter(|_| !req.pictures.is_empty()) {
            let text = last["content"].as_str().unwrap_or("").to_string();
            last["content"] = req.parts(&text, |p| json!({ "type": "image_url", "image_url": { "url": format!("data:image/jpeg;base64,{p}") } }));
        }
        if let Some(t) = req.temperature {
            body["temperature"] = json!(t);
        }
        if let Some(e) = &req.reasoning_effort {
            body["reasoning"] = json!({ "effort": e });
        }
        let res = self.post("/chat/completions", key, &body).send().await?;
        let status = res.status();
        if !status.is_success() {
            return Err(status_error(status.as_u16(), &res.json().await.unwrap_or(Value::Null)));
        }
        let mut finish = None;
        let mut sse = Sse::default();
        let mut bytes = res.bytes_stream();
        while let Some(chunk) = bytes.next().await {
            for v in sse.push(&chunk?) {
                if let Some(id) = v["id"].as_str() {
                    u.generation_id = Some(id.into());
                }
                if let Some(p) = v["provider"].as_str() {
                    u.provider = Some(p.into());
                }
                if v["usage"].is_object() {
                    apply_usage(u, &v["usage"]);
                }
                if v["error"].is_object() {
                    return Err(status_error(v["error"]["code"].as_u64().unwrap_or(502) as u16, &v));
                }
                let choice = &v["choices"][0];
                if let Some(f) = choice["finish_reason"].as_str() {
                    finish = Some(f.to_string());
                }
                match choice["delta"]["content"].as_str() {
                    Some(t) if !t.is_empty() => {
                        text.push_str(t);
                        on_delta(Delta::Text(t.into()));
                    }
                    _ if choice["delta"]["reasoning"].is_string() => on_delta(Delta::Thinking),
                    _ => {}
                }
            }
        }
        // No finish reason means the connection dropped: never pass that off as a complete answer.
        let finish = finish.ok_or_else(|| AppError::new("network", "The connection dropped before the answer finished. Try again."))?;
        if text.trim().is_empty() {
            return Err(AppError::new("empty", "The model returned nothing. Try again or pick another model."));
        }
        Ok(finish)
    }

    async fn settle(&self, db: &Db, key: &str, usage_id: &str, generation: &str) {
        for wait in [400, 1200] {
            tokio::time::sleep(Duration::from_millis(wait)).await;
            if let Ok(v) = self.get(&format!("/generation?id={generation}"), Some(key)).await {
                let d = &v["data"];
                if let Some(cost) = d["total_cost"].as_f64() {
                    let int = |k: &str| d[k].as_i64().unwrap_or(0);
                    let _ = db.settle_usage(usage_id, cost, int("tokens_prompt"), int("tokens_completion"));
                    return;
                }
            }
        }
    }

    /// Generates one image. Returns its bytes, file extension and real cost.
    pub async fn image(
        &self,
        db: &Db,
        keys: &KeyStore,
        model: &str,
        prompt: &str,
        aspect: Option<&str>,
        project_id: Option<String>,
    ) -> Result<(Vec<u8>, &'static str, f64)> {
        let key = keys.require()?;
        let started = Instant::now();
        let mut u = Usage {
            id: new_id(),
            created_at: now(),
            kind: "image".into(),
            feature: "illustration".into(),
            model: model.into(),
            project_id,
            status: "ok".into(),
            ..Default::default()
        };
        let out = self.image_inner(&key, model, prompt, aspect, &mut u).await;
        u.duration_ms = started.elapsed().as_millis() as i64;
        if let Err(e) = &out {
            u.status = "error".into();
            u.error = Some(e.message.clone());
        }
        db.log_usage(&u)?;
        out.map(|(bytes, ext)| (bytes, ext, u.cost))
    }

    async fn image_inner(&self, key: &str, model: &str, prompt: &str, aspect: Option<&str>, u: &mut Usage) -> Result<(Vec<u8>, &'static str)> {
        let mut body = json!({ "model": model, "prompt": prompt });
        if let Some(a) = aspect {
            body["aspect_ratio"] = json!(a);
        }
        let res = self.post("/images", key, &body).timeout(Duration::from_secs(240)).send().await?;
        let status = res.status();
        let header = |n: &str| res.headers().get(n).and_then(|v| v.to_str().ok()).map(String::from);
        u.generation_id = header("x-generation-id");
        u.provider = header("x-provider-name");
        let v: Value = res.json().await.unwrap_or(Value::Null);
        if !status.is_success() {
            return Err(status_error(status.as_u16(), &v));
        }
        apply_usage(u, &v["usage"]);
        let bytes = v["data"][0]["b64_json"]
            .as_str()
            .and_then(|b| base64::engine::general_purpose::STANDARD.decode(b).ok())
            .ok_or_else(|| AppError::new("empty", "The model returned no image. Try again or pick another model."))?;
        // Trust the bytes, not the declared type. SVG is refused: it can carry scripts.
        let ext = match bytes.as_slice() {
            [0x89, b'P', b'N', b'G', ..] => "png",
            [0xFF, 0xD8, ..] => "jpg",
            [b'R', b'I', b'F', b'F', _, _, _, _, b'W', b'E', b'B', b'P', ..] => "webp",
            _ => return Err(AppError::new("format", "The model returned an unsupported image format.")),
        };
        Ok((bytes, ext))
    }

    pub async fn models(&self) -> Result<Vec<Model>> {
        let (text, images) = tokio::try_join!(self.get("/models", None), self.get("/images/models", None))?;
        let mut out = parse_models(&text, "text");
        out.extend(parse_models(&images, "image"));
        Ok(out)
    }

    /// Lowest listed price for one image, or None when the model bills per token.
    pub async fn image_price(&self, model: &str) -> Result<Option<f64>> {
        if !model.chars().all(|c| c.is_ascii_alphanumeric() || "/.-_:~".contains(c)) || model.contains("..") {
            return Err(AppError::new("model", "Invalid model name."));
        }
        let v = self.get(&format!("/images/models/{model}/endpoints"), None).await?;
        let prices = v["endpoints"].as_array().into_iter().flatten().flat_map(|e| e["pricing"].as_array().into_iter().flatten());
        Ok(prices
            .filter(|p| p["billable"] == "output_image" && p["unit"] == "image")
            .filter_map(|p| p["cost_usd"].as_f64())
            .min_by(f64::total_cmp))
    }
}

fn parse_models(v: &Value, kind: &str) -> Vec<Model> {
    let price = |v: &Value| v.as_str().and_then(|s| s.parse::<f64>().ok()).unwrap_or(0.0).max(0.0);
    v["data"]
        .as_array()
        .into_iter()
        .flatten()
        .filter(|m| {
            let outputs = m["architecture"]["output_modalities"].as_array();
            // ":batch" variants answer hours later, which is useless in an interactive app.
            outputs.is_some_and(|o| o.iter().any(|x| x == kind)) && !m["id"].as_str().unwrap_or("").ends_with(":batch")
        })
        .map(|m| Model {
            id: m["id"].as_str().unwrap_or_default().into(),
            name: m["name"].as_str().unwrap_or_default().into(),
            description: m["description"].as_str().unwrap_or_default().chars().take(240).collect(),
            kind: kind.into(),
            created: m["created"].as_i64().unwrap_or(0),
            context: m["context_length"].as_i64().unwrap_or(0),
            prompt_price: price(&m["pricing"]["prompt"]),
            completion_price: price(&m["pricing"]["completion"]),
            aspect_ratios: m["supported_parameters"]["aspect_ratio"]["values"]
                .as_array()
                .into_iter()
                .flatten()
                .filter_map(|x| x.as_str().map(String::from))
                .collect(),
            sees: m["architecture"]["input_modalities"].as_array().map(|i| i.iter().any(|x| x == "image")),
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::UsageFilter;
    use std::sync::Mutex;
    use wiremock::{matchers::*, Mock, MockServer, ResponseTemplate};

    fn req() -> TextRequest {
        TextRequest {
            request_id: "r".into(),
            feature: "chat".into(),
            project_id: None,
            messages: json!([{"role": "user", "content": "hi"}]),
            temperature: Some(0.5),
            max_tokens: 100,
            reasoning_effort: None,
            pictures: vec![],
        }
    }
    async fn serve(res: ResponseTemplate) -> (MockServer, OpenRouter, Db, KeyStore) {
        let s = MockServer::start().await;
        Mock::given(method("POST")).respond_with(res).mount(&s).await;
        let or = OpenRouter::new(&s.uri()).unwrap();
        (s, or, Db::memory(), KeyStore::in_memory(Some("sk-test".into())))
    }
    fn sse(lines: &[&str]) -> ResponseTemplate {
        let body: String = lines.iter().map(|l| format!("data: {l}\n\n")).collect();
        ResponseTemplate::new(200).set_body_raw(format!(": OPENROUTER PROCESSING\n\n{body}data: [DONE]\n\n"), "text/event-stream")
    }

    #[test]
    fn sse_survives_splits_inside_a_character() {
        let raw = "data: {\"a\":\"é✓\"}\n\ndata: {\"b\":1}\n".as_bytes();
        for cut in 0..raw.len() {
            let mut p = Sse::default();
            let mut got = p.push(&raw[..cut]);
            got.extend(p.push(&raw[cut..]));
            assert_eq!(got, vec![json!({"a": "é✓"}), json!({"b": 1})], "cut at {cut}");
        }
    }

    #[tokio::test]
    async fn pictures_go_with_the_last_message() {
        let (s, router, db, keys) = serve(ResponseTemplate::new(200).set_body_string("data: {\"choices\":[{\"delta\":{\"content\":\"ok\"},\"finish_reason\":\"stop\"}]}\n\n")).await;
        let req = TextRequest { pictures: vec!["/9j/".into()], ..req() };
        router.text(&db, &keys, "m", &req, CancellationToken::new(), |_| {}).await.unwrap();
        let sent: Value = s.received_requests().await.unwrap()[0].body_json().unwrap();
        assert_eq!(sent["messages"][0]["content"], json!([{ "type": "text", "text": "hi" }, { "type": "text", "text": "Picture 1:" }, { "type": "image_url", "image_url": { "url": "data:image/jpeg;base64,/9j/" } }]));
    }
    #[tokio::test]
    async fn streams_text_and_logs_the_real_cost() {
        let (server, or, db, keys) = serve(sse(&[
            r#"{"id":"gen-1","provider":"Mistral","choices":[{"delta":{"reasoning":"hm"}}]}"#,
            r#"{"id":"gen-1","choices":[{"delta":{"content":"Hel"}}]}"#,
            r#"{"id":"gen-1","choices":[{"delta":{"content":"lo"},"finish_reason":"stop"}]}"#,
            r#"{"id":"gen-1","choices":[{"delta":{"content":""},"finish_reason":"stop"}],"usage":{"prompt_tokens":17,"completion_tokens":88,"cost":0.0012,"completion_tokens_details":{"reasoning_tokens":74}}}"#,
        ]))
        .await;
        let seen = Mutex::new(vec![]);
        let r = or.text(&db, &keys, "m", &req(), CancellationToken::new(), |d| seen.lock().unwrap().push(d)).await.unwrap();
        assert_eq!((r.text.as_str(), r.cost, r.truncated), ("Hello", Some(0.0012), false));
        assert_eq!(*seen.lock().unwrap(), [Delta::Thinking, Delta::Text("Hel".into()), Delta::Text("lo".into())]);
        let row = &db.usage_log(&UsageFilter::default()).unwrap().rows[0];
        assert_eq!((row.cost, row.reasoning_tokens, row.provider.as_deref(), row.status.as_str()), (0.0012, 74, Some("Mistral"), "ok"));
        let sent = &server.received_requests().await.unwrap()[0];
        assert_eq!(sent.headers["authorization"], "Bearer sk-test");
    }

    #[tokio::test]
    async fn reports_truncation() {
        let (_s, or, db, keys) = serve(sse(&[r#"{"choices":[{"delta":{"content":"half"},"finish_reason":"length"}]}"#])).await;
        assert!(or.text(&db, &keys, "m", &req(), CancellationToken::new(), |_| {}).await.unwrap().truncated);
    }

    #[tokio::test]
    async fn failures_are_explained_and_logged() {
        for (res, code) in [
            (ResponseTemplate::new(401).set_body_json(json!({"error": {"message": "x"}})), "invalid_key"),
            (ResponseTemplate::new(402), "no_credit"),
            (ResponseTemplate::new(429), "rate_limited"),
            (sse(&[r#"{"error":{"code":502,"message":"gone"},"choices":[{"delta":{"content":""},"finish_reason":"error"}]}"#]), "provider"),
            (sse(&[r#"{"choices":[{"delta":{"content":"cut"}}]}"#]), "network"),
            (sse(&[r#"{"choices":[{"delta":{"content":""},"finish_reason":"stop"}]}"#]), "empty"),
        ] {
            let (_s, or, db, keys) = serve(res).await;
            let e = or.text(&db, &keys, "m", &req(), CancellationToken::new(), |_| {}).await.unwrap_err();
            assert_eq!(e.code, code);
            assert_eq!(db.usage_log(&UsageFilter::default()).unwrap().rows[0].status, "error");
        }
    }

    #[tokio::test]
    async fn stopping_is_logged_not_failed() {
        let (_s, or, db, keys) = serve(sse(&[]).set_delay(Duration::from_secs(5))).await;
        let cancel = CancellationToken::new();
        let c = cancel.clone();
        tokio::spawn(async move {
            tokio::time::sleep(Duration::from_millis(50)).await;
            c.cancel()
        });
        let r = or.text(&db, &keys, "m", &req(), cancel, |_| {}).await.unwrap();
        assert!(r.cancelled);
        assert_eq!(db.usage_log(&UsageFilter::default()).unwrap().rows[0].status, "stopped");
    }

    #[tokio::test]
    async fn no_key_means_no_request() {
        let (s, or, db, _) = serve(sse(&[])).await;
        let e = or.text(&db, &KeyStore::in_memory(None), "m", &req(), CancellationToken::new(), |_| {}).await.unwrap_err();
        assert_eq!(e.code, "no_key");
        assert!(s.received_requests().await.unwrap().is_empty());
    }

    #[tokio::test]
    async fn images_are_checked_by_content() {
        let b64 = |b: &[u8]| base64::engine::general_purpose::STANDARD.encode(b);
        let body = |b: &[u8]| ResponseTemplate::new(200).set_body_json(json!({"data": [{"b64_json": b64(b), "media_type": "image/png"}], "usage": {"cost": 0.009}}));
        let (_s, or, db, keys) = serve(body(b"\x89PNG....")).await;
        let (_, ext, cost) = or.image(&db, &keys, "m", "p", Some("16:9"), None).await.unwrap();
        assert_eq!((ext, cost), ("png", 0.009));
        let (_s, or, db, keys) = serve(body(b"<svg onload=x>")).await;
        assert_eq!(or.image(&db, &keys, "m", "p", None, None).await.unwrap_err().code, "format");
    }

    #[test]
    fn model_list_skips_batch_and_other_kinds() {
        let m = |id: &str, out: &str| json!({"id": id, "name": id, "architecture": {"output_modalities": [out]}, "pricing": {"prompt": "0.000001", "completion": "-1"}});
        let v = json!({"data": [m("a", "text"), m("a:batch", "text"), m("b", "image")]});
        let got = parse_models(&v, "text");
        assert_eq!(got.len(), 1);
        assert_eq!((got[0].prompt_price, got[0].completion_price), (0.000001, 0.0));
    }
}
