//! Windows ships SQLite as winsqlite3.dll. Linking to a copy of it here means
//! this app builds without a C compiler; at run time Windows uses its own file.
use std::{env, fs, path::PathBuf};

fn main() {
    if env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("windows") {
        panic!("Agent Bots only runs on Windows for now.");
    }
    if env::var("CARGO_CFG_TARGET_ENV").as_deref() != Ok("gnu") {
        panic!("Build with: cargo +stable-x86_64-pc-windows-gnu build --release");
    }
    let out = PathBuf::from(env::var_os("OUT_DIR").unwrap());
    let system = PathBuf::from(env::var_os("SystemRoot").unwrap()).join("System32/winsqlite3.dll");
    fs::copy(&system, out.join("sqlite3.dll")).expect("winsqlite3.dll is part of Windows 10 and 11");
    println!("cargo:rustc-link-search=native={}", out.display());
    println!("cargo:rerun-if-changed=build.rs");
}
