//! Every 0.4.0 file, migrated: the corpus in checks/migrate-0.4 (made by its make.py from tag v0.4.0,
//! and the probes, each a tree of what 0.4.0 laid out with), each unit copied to a folder of its own whose xtmd.toml says 0.4.0, and
//! `xtmd migrate` run on it without writing. What each unit came to is checked against expected.tsv,
//! so a phase that moves more files says so there, and one that moves fewer fails. Nothing is skipped.
//!
//! Each unit goes through the step from 0.4.0 (src/migrate/rir/core.rs), XTMD_MIGRATE_STEP set while it isn't
//! yet what `xtmd migrate` takes by itself. `XTMD_BLESS=1 cargo test --test migrate_040` writes what this
//! xtmd does into expected.tsv. Where it goes: every unit valid in 0.4.0 `moved` or `todo`, and every
//! unit 0.4.0 refuses `refused`.

use std::path::{Path, PathBuf};
use std::process::Command;

use serde_json::Value;

fn corpus() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../checks/migrate-0.4")
}

/// One unit of the corpus: the files moved together, and the packs they are built with.
struct Unit {
    id: String,
    root: PathBuf,
    files: Vec<String>,
    packs: Vec<String>,
    valid: bool,
}

fn units() -> Vec<Unit> {
    let v: Value = serde_json::from_str(&std::fs::read_to_string(corpus().join("units.json")).unwrap()).unwrap();
    let strings = |x: &Value| x.as_array().unwrap().iter().map(|s| s.as_str().unwrap().to_string()).collect::<Vec<_>>();
    v["units"]
        .as_array()
        .unwrap()
        .iter()
        .map(|u| {
            let id = u["id"].as_str().unwrap().to_string();
            let root = match id.strip_prefix("probes/") {
                Some(p) => corpus().join("probes").join(p),
                None => corpus().join("v0.4.0"),
            };
            Unit { id, root, files: strings(&u["files"]), packs: strings(&u["packs"]), valid: u["valid"].as_bool().unwrap() }
        })
        .collect()
}

fn copy(from: &Path, to: &Path) {
    if from.is_dir() {
        for e in std::fs::read_dir(from).unwrap() {
            let e = e.unwrap();
            copy(&e.path(), &to.join(e.file_name()));
        }
    } else {
        std::fs::create_dir_all(to.parent().unwrap()).unwrap();
        std::fs::copy(from, to).unwrap();
    }
}

/// What migrating a unit came to: `moved`, `todo` (written, with what a person must look at),
/// `refused` (nothing written), or the exit code of anything else.
fn migrate(u: &Unit, scratch: &Path) -> String {
    let dir = scratch.join(u.id.replace('/', "~"));
    let _ = std::fs::remove_dir_all(&dir);
    // a probe is a tree already; a file of the tag goes in a tree whose xtmd.toml says 0.4.0
    if u.id.starts_with("probes/") {
        copy(&u.root, &dir);
    } else {
        for f in u.files.iter().chain(&u.packs) {
            copy(&u.root.join(f), &dir.join(f));
        }
        let own = u.files.iter().filter_map(|f| Path::new(f).ancestors().map(|a| a.join("xtmd.toml")).find(|t| u.root.join(t).is_file()));
        for t in own {
            copy(&u.root.join(&t), &dir.join(&t));
        }
        if !dir.join("xtmd.toml").is_file() {
            std::fs::write(dir.join("xtmd.toml"), "xtmd = \"0.4.0\"\n").unwrap();
        }
    }
    let mut args: Vec<String> = vec!["migrate".into()];
    if u.id.starts_with("probes/") {
        args.push(".".into());
    } else {
        args.extend(u.files.iter().cloned());
        if !u.packs.is_empty() {
            args.extend(["--pack".into(), u.packs.join(",")]);
        }
        args.extend(["--config".into(), "xtmd.toml".into()]);
    }
    args.extend(["--dry-run".into(), "--format".into(), "json".into()]);
    // through the step from 0.4.0, whole or not yet (rir::READY)
    let out = Command::new(env!("CARGO_BIN_EXE_xtmd")).current_dir(&dir).args(&args).env("XTMD_MIGRATE_STEP", "1").output().unwrap();
    let _ = std::fs::remove_dir_all(&dir);
    match out.status.code() {
        Some(0) => "moved".into(),
        Some(3) => "todo".into(),
        Some(1) => "refused".into(),
        c => format!("exit-{}", c.unwrap_or(-1)),
    }
}

// Two tests, for CI to run on two machines (tools/ci/rust-tests.mjs): each unit is a run of xtmd, and there are hundreds.
#[test]
fn every_0_4_0_file_is_migrated_as_expected_first_half() {
    migrated_as_expected(0);
}

#[test]
fn every_0_4_0_file_is_migrated_as_expected_second_half() {
    migrated_as_expected(1);
}

/// Every other unit of the corpus, from the first or the second.
fn migrated_as_expected(half: usize) {
    let units = units();
    let bless = std::env::var("XTMD_BLESS").is_ok();
    if bless && half == 1 {
        return; // the first writes the file, of them all
    }
    // the whole tag: its documents and its packs' files, but core's
    let docs = units.iter().filter(|u| !u.id.starts_with("probes/")).flat_map(|u| &u.files).filter(|f| f.ends_with(".xtmd")).count();
    assert!(docs >= 120 && units.len() >= 250, "the corpus is short: {} units, {} documents", units.len(), docs);
    let scratch = std::env::temp_dir().join(format!("xtmd-migrate-040-{}-{}", half, std::process::id()));
    let ours: Vec<&Unit> = units.iter().enumerate().filter(|(i, _)| bless || i % 2 == half).map(|(_, u)| u).collect();
    let next = std::sync::atomic::AtomicUsize::new(0);
    let results: Vec<(String, bool, String)> = std::thread::scope(|s| {
        // a thread a core: each unit is a run of its own xtmd
        let threads = std::thread::available_parallelism().map_or(4, |n| n.get());
        let (next, ours, scratch) = (&next, &ours, &scratch);
        let take = move || {
            let mut done = Vec::new();
            loop {
                let i = next.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
                let Some(u) = ours.get(i) else { return done };
                done.push((i, (u.id.clone(), u.valid, migrate(u, scratch))));
            }
        };
        let handles: Vec<_> = (0..threads).map(|_| s.spawn(take)).collect();
        let mut all: Vec<_> = handles.into_iter().flat_map(|h| h.join().unwrap()).collect();
        all.sort_by_key(|(i, _)| *i);
        all.into_iter().map(|(_, r)| r).collect()
    });
    let _ = std::fs::remove_dir_all(&scratch);
    let now: String = results.iter().map(|(id, valid, s)| format!("{}\t{}\t{}\n", id, if *valid { "valid" } else { "invalid" }, s)).collect();
    let count = |valid: bool, s: &str| results.iter().filter(|(_, v, r)| *v == valid && r == s).count();
    eprintln!(
        "0.4.0 corpus: {} units valid in 0.4.0: {} moved, {} with TODOs, {} refused; {} invalid in 0.4.0: {} refused",
        results.iter().filter(|r| r.1).count(),
        count(true, "moved"),
        count(true, "todo"),
        count(true, "refused"),
        results.iter().filter(|r| !r.1).count(),
        count(false, "refused")
    );
    let expected_path = corpus().join("expected.tsv");
    if bless {
        std::fs::write(&expected_path, &now).unwrap();
        return;
    }
    let expected = std::fs::read_to_string(&expected_path).unwrap_or_default();
    assert_eq!(expected.lines().count(), units.len(), "expected.tsv has a line a unit (XTMD_BLESS=1 writes it anew)");
    let expected: Vec<&str> = expected.lines().skip(half).step_by(2).collect();
    let differ: Vec<String> = now.lines().zip(expected.iter().copied()).filter(|(a, b)| a != b).map(|(a, b)| format!("  was {:?}, is {:?}", b, a)).collect();
    assert!(differ.is_empty() && now.lines().count() == expected.len(), "{} units changed (XTMD_BLESS=1 writes expected.tsv anew):\n{}", differ.len(), differ.join("\n"));
}
