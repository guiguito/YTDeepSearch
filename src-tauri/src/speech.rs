//! Transcribes videos that have no captions, entirely on this computer.
use crate::{
    error::{AppError, Result},
    ytdlp::Segment,
};
use futures_util::StreamExt;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{
    fs,
    io::Write,
    path::{Path, PathBuf},
};
use symphonia::core::{
    codecs::audio::AudioDecoderOptions,
    errors::Error as MediaError,
    formats::{probe::Hint, TrackType},
    io::MediaSourceStream,
};
use tokio_util::sync::CancellationToken;
use whisper_rs::{FullParams, SamplingStrategy, WhisperContext, WhisperContextParameters};

/// Whisper "small": the smallest that is dependable in many languages.
const MODEL: &str = "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small-q5_1.bin";
const MODEL_SHA256: &str = "ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb";
const MODEL_BYTES: u64 = 190_085_487;
const RATE: usize = 16_000;
/// Audio is held in memory while it is read: 230 MB per hour.
const MAX_SECONDS: usize = 4 * 3600;

#[derive(Serialize, Clone, Copy, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Progress {
    /// "model" (first use only), "audio" or "speech".
    pub stage: &'static str,
    pub percent: u8,
}

pub struct Speech {
    dir: PathBuf,
    /// One at a time: a second one would only make both slower.
    turn: tokio::sync::Mutex<()>,
}

pub fn stopped() -> AppError {
    AppError::new("stopped", "Stopped.")
}
fn failed(what: &str, e: impl std::fmt::Display) -> AppError {
    AppError::new("speech", format!("{what}: {e}"))
}

impl Speech {
    pub fn new(dir: PathBuf) -> Self {
        Self { dir, turn: tokio::sync::Mutex::default() }
    }
    fn model(&self) -> PathBuf {
        self.dir.join("ggml-small-q5_1.bin")
    }
    pub fn ready(&self) -> bool {
        self.model().exists()
    }

    async fn download_model(&self, http: &reqwest::Client, progress: &impl Fn(Progress), stop: &CancellationToken) -> Result<()> {
        if self.ready() {
            return Ok(());
        }
        fs::create_dir_all(&self.dir)?;
        let mut part = tempfile::NamedTempFile::new_in(&self.dir)?;
        let mut body = http.get(MODEL).send().await?.error_for_status()?.bytes_stream();
        let (mut hash, mut done) = (Sha256::new(), 0u64);
        loop {
            let chunk = tokio::select! {
                c = body.next() => c,
                _ = stop.cancelled() => return Err(stopped()),
            };
            let Some(chunk) = chunk.transpose()? else { break };
            hash.update(&chunk);
            part.write_all(&chunk)?;
            done += chunk.len() as u64;
            progress(Progress { stage: "model", percent: (done * 100 / MODEL_BYTES).min(100) as u8 });
        }
        let actual: String = hash.finalize().iter().map(|b| format!("{b:02x}")).collect();
        if actual != MODEL_SHA256 {
            return Err(AppError::new("speech", "The speech model did not match its checksum, so it was discarded. Try again."));
        }
        part.persist(self.model()).map_err(|e| failed("The speech model could not be saved", e))?;
        Ok(())
    }

    /// `audio` fetches the video's sound into the given folder. It runs after the model is in place,
    /// so a stopped download costs YouTube nothing.
    pub async fn transcribe<A, F>(&self, http: &reqwest::Client, audio: A, progress: impl Fn(Progress) + Send + Clone + 'static, stop: CancellationToken) -> Result<(String, Vec<Segment>)>
    where
        A: FnOnce(PathBuf) -> F,
        F: std::future::Future<Output = Result<PathBuf>>,
    {
        let _turn = tokio::select! {
            t = self.turn.lock() => t,
            _ = stop.cancelled() => return Err(stopped()),
        };
        self.download_model(http, &progress, &stop).await?;
        progress(Progress { stage: "audio", percent: 0 });
        let dir = tempfile::tempdir()?;
        let file = tokio::select! {
            f = audio(dir.path().into()) => f?,
            _ = stop.cancelled() => return Err(stopped()),
        };
        progress(Progress { stage: "speech", percent: 0 });
        let model = self.model();
        tokio::task::spawn_blocking(move || {
            let samples = decode(&file)?;
            listen(&model, &samples, move |percent| progress(Progress { stage: "speech", percent }), stop)
        })
        .await
        .map_err(|e| failed("Transcribing stopped unexpectedly", e))?
    }
}

/// Mono at 16 kHz, the only thing Whisper hears.
fn decode(file: &Path) -> Result<Vec<f32>> {
    let bad = |e: MediaError| failed("The sound of this video could not be read", e);
    let source = MediaSourceStream::new(Box::new(fs::File::open(file)?), Default::default());
    let mut hint = Hint::new();
    if let Some(x) = file.extension().and_then(|x| x.to_str()) {
        hint.with_extension(x);
    }
    let mut format = symphonia::default::get_probe().probe(&hint, source, Default::default(), Default::default()).map_err(bad)?;
    let none = || AppError::new("speech", "This video has no sound that can be read.");
    let track = format.default_track(TrackType::Audio).ok_or_else(none)?;
    let id = track.id;
    let params = track.codec_params.as_ref().and_then(|p| p.audio()).ok_or_else(none)?;
    let mut decoder = symphonia::default::get_codecs().make_audio_decoder(params, &AudioDecoderOptions::default()).map_err(bad)?;
    let (mut out, mut frames, mut resampler) = (Vec::new(), Vec::new(), None);
    while let Some(packet) = format.next_packet().map_err(bad)? {
        if packet.track_id != id {
            continue;
        }
        let sound = match decoder.decode(&packet) {
            Ok(s) => s,
            // A damaged packet is a few milliseconds of silence, not a reason to give up.
            Err(MediaError::DecodeError(_) | MediaError::IoError(_)) => continue,
            Err(e) => return Err(bad(e)),
        };
        let (rate, channels) = (sound.spec().rate() as usize, sound.spec().channels().count().max(1));
        sound.copy_to_vec_interleaved(&mut frames);
        let r = resampler.get_or_insert_with(|| Resampler::new(rate));
        for frame in frames.chunks_exact(channels) {
            r.push(frame.iter().sum::<f32>() / channels as f32, &mut out);
        }
        if out.len() > MAX_SECONDS * RATE {
            return Err(AppError::new("speech", "Videos longer than four hours can't be transcribed on this computer."));
        }
    }
    if out.is_empty() { Err(none()) } else { Ok(out) }
}

// ponytail: averages neighbouring samples, a crude low-pass. Speech recognition does not hear the difference; use rubato if music ever matters.
struct Resampler {
    from: usize,
    phase: usize,
    sum: f32,
    n: u32,
}
impl Resampler {
    fn new(from: usize) -> Self {
        Self { from, phase: 0, sum: 0.0, n: 0 }
    }
    fn push(&mut self, sample: f32, out: &mut Vec<f32>) {
        self.sum += sample;
        self.n += 1;
        self.phase += RATE;
        while self.phase >= self.from {
            self.phase -= self.from;
            out.push(self.sum / self.n as f32);
            if self.phase < self.from {
                (self.sum, self.n) = (0.0, 0);
            }
        }
    }
}

fn listen(model: &Path, samples: &[f32], progress: impl Fn(u8) + 'static, stop: CancellationToken) -> Result<(String, Vec<Segment>)> {
    whisper_rs::install_logging_hooks(); // Without the log features this silences whisper.cpp.
    let context = WhisperContext::new_with_params(model, WhisperContextParameters::default()).map_err(|e| failed("The speech model could not start", e))?;
    let mut state = context.create_state().map_err(|e| failed("The speech model could not start", e))?;
    let mut params = FullParams::new(SamplingStrategy::Greedy { best_of: 1 });
    params.set_language(Some("auto"));
    params.set_n_threads(std::thread::available_parallelism().map_or(4, |n| n.get().min(8)) as i32);
    params.set_print_progress(false);
    params.set_print_realtime(false);
    params.set_print_timestamps(false);
    params.set_print_special(false);
    // Earlier text as context makes Whisper repeat itself through music and silence.
    params.set_no_context(true);
    params.set_suppress_nst(true);
    params.set_progress_callback_safe(move |p: i32| progress(p.clamp(0, 100) as u8));
    unsafe extern "C" fn asked_to_stop(token: *mut std::ffi::c_void) -> bool {
        // SAFETY: set below to `stop`, which is only read, and outlives `state.full`.
        unsafe { &*token.cast::<CancellationToken>() }.is_cancelled()
    }
    // SAFETY: as above. whisper-rs 0.16's own `set_abort_callback_safe` reads its closure through the wrong type and crashes.
    unsafe {
        params.set_abort_callback(Some(asked_to_stop));
        params.set_abort_callback_user_data(std::ptr::from_ref(&stop).cast_mut().cast());
    }
    let result = state.full(params, samples);
    if stop.is_cancelled() {
        return Err(stopped());
    }
    result.map_err(|e| failed("Transcribing failed", e))?;
    let segments: Vec<Segment> = state
        .as_iter()
        .filter_map(|s| {
            let text = s.to_str_lossy().ok()?.trim().to_string();
            // Whisper writes sounds as [Music] or (applause).
            let sound = text.starts_with(['[', '(']) && text.ends_with([']', ')']);
            let (start, end) = (s.start_timestamp() as f64 / 100.0, s.end_timestamp() as f64 / 100.0);
            (!text.is_empty() && !sound).then_some(Segment { text, start, duration: (end - start).max(0.0), shown: false })
        })
        .collect();
    if segments.is_empty() {
        return Err(AppError::new("no_speech", "Nobody speaks in this video, so there is nothing to transcribe."));
    }
    let language = whisper_rs::get_lang_str(state.full_lang_id_from_state()).unwrap_or("en").to_string();
    Ok((language, segments))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resampling_keeps_length_and_level() {
        for from in [8_000, 16_000, 22_050, 44_100, 48_000] {
            let (mut r, mut out) = (Resampler::new(from), vec![]);
            (0..from * 2).for_each(|_| r.push(0.5, &mut out));
            assert!((out.len() as i64 - 2 * RATE as i64).abs() <= 1, "{from}: {}", out.len());
            assert!(out.iter().all(|s| (s - 0.5).abs() < 1e-3), "{from}");
        }
    }

    #[test]
    fn unreadable_sound_is_an_error_not_a_crash() {
        let d = tempfile::tempdir().unwrap();
        let f = d.path().join("x.m4a");
        fs::write(&f, "not audio").unwrap();
        assert_eq!(decode(&f).unwrap_err().code, "speech");
    }

    /// Needs the model and a recording: YDS_MODEL=… YDS_AUDIO=… cargo test --release hears -- --ignored --nocapture
    #[test]
    #[ignore]
    fn hears_real_speech() {
        let env = |k| PathBuf::from(std::env::var(k).unwrap());
        let t = std::time::Instant::now();
        let samples = decode(&env("YDS_AUDIO")).unwrap();
        println!("{} s of sound decoded in {:?}", samples.len() / RATE, t.elapsed());
        let (language, segments) = listen(&env("YDS_MODEL"), &samples, |_| {}, CancellationToken::new()).unwrap();
        println!("{language}, {} lines in {:?}: {:?}", segments.len(), t.elapsed(), &segments[..4]);
        assert!(segments.len() > 3);
        let stop = CancellationToken::new();
        let later = stop.clone();
        std::thread::spawn(move || {
            std::thread::sleep(std::time::Duration::from_secs(3));
            later.cancel();
        });
        let t = std::time::Instant::now();
        assert_eq!(listen(&env("YDS_MODEL"), &samples, |_| {}, stop).unwrap_err().code, "stopped");
        println!("stopped after {:?}", t.elapsed());
    }
}
