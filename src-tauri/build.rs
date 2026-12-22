fn main() {
    // The speech engine asks which macOS it runs on through clang's own runtime, which rustc leaves out.
    // Only optimised builds need it, so tests would not notice it missing.
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("macos") {
        let out = std::process::Command::new("clang").arg("--print-resource-dir").output().expect("clang, from the Xcode command line tools");
        println!("cargo:rustc-link-search=native={}/lib/darwin", String::from_utf8_lossy(&out.stdout).trim());
        println!("cargo:rustc-link-lib=static=clang_rt.osx");
    }
    tauri_build::build()
}
