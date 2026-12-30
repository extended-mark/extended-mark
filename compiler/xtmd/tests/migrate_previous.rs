//! The release before's front end, as this xtmd carries it (compiler/xtmd/previous, copied from tag
//! v0.4.0 by tools/release/previous.mjs): it reads every file of the 0.4.0 corpus (checks/migrate-0.4)
//! as the released 0.4.0 command did, refuses what that command refused, and loses no comment.

use std::path::{Path, PathBuf};

use serde_json::Value;
use xtmd::check::Source;
use xtmd::migrate::readers::previous::Previous;
use xtmd::migrate::readers::Reader;

fn repo() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..")
}

fn units() -> Vec<Value> {
    let v: Value = serde_json::from_str(&std::fs::read_to_string(repo().join("checks/migrate-0.4/units.json")).unwrap()).unwrap();
    v["units"].as_array().unwrap().clone()
}

fn root_of(u: &Value) -> PathBuf {
    match u["id"].as_str().unwrap().strip_prefix("probes/") {
        Some(p) => repo().join("checks/migrate-0.4/probes").join(p),
        None => repo().join("checks/migrate-0.4/v0.4.0"),
    }
}

fn sources(root: &Path, paths: &Value) -> Vec<Source> {
    paths.as_array().unwrap().iter().map(|p| p.as_str().unwrap()).map(|p| Source { path: p.to_string(), text: std::fs::read_to_string(root.join(p)).unwrap() }).collect()
}

#[test]
fn every_0_4_0_file_is_read_as_the_released_0_4_0_command_read_it() {
    // 0.4.0's checker goes deep, as the command's main thread lets it
    std::thread::Builder::new().stack_size(64 << 20).spawn(every_0_4_0_file_is_read_as_the_released_0_4_0_command_read_it_).unwrap().join().unwrap();
}

fn every_0_4_0_file_is_read_as_the_released_0_4_0_command_read_it_() {
    let previous = Previous::new();
    assert_eq!(previous.release(), "0.4.0");
    let schema: Value = serde_json::from_str(&std::fs::read_to_string(repo().join("schemas/rir.schema.json")).unwrap()).unwrap();
    let (mut read, mut refused, mut documents) = (0, 0, 0);
    let mut wrong = Vec::new();
    for u in units() {
        let id = u["id"].as_str().unwrap();
        let root = root_of(&u);
        let (files, packs) = (sources(&root, &u["files"]), sources(&root, &u["packs"]));
        let packs: Vec<Source> = packs.into_iter().filter(|p| !files.iter().any(|f| f.path == p.path)).collect();
        let got = previous.read(&files, &packs);
        match (u["valid"].as_bool().unwrap(), got) {
            (true, Ok(r)) => {
                read += 1;
                if let Some(e) = xtmd::migrate::ir::schema::check(&r.rir, &schema) {
                    wrong.push(format!("{}: doesn't fit rir 2, {}", id, e));
                }
                for (path, md) in u["markdown"].as_object().unwrap() {
                    documents += 1;
                    let ours = r.markdown.get(path).map(|s| s.trim_end());
                    if ours != md.as_str().map(str::trim_end) {
                        wrong.push(format!("{}: {}'s Markdown isn't the released 0.4.0's", id, path));
                    }
                }
            }
            (true, Err(e)) => wrong.push(format!("{}: 0.4.0 took it, and the copy refuses it: {}", id, e.join("; "))),
            (false, Err(e)) => {
                refused += 1;
                assert!(!e.is_empty(), "{}: refused with nothing said", id);
            }
            (false, Ok(_)) => wrong.push(format!("{}: 0.4.0 refused it, and the copy reads it", id)),
        }
    }
    eprintln!("0.4.0's front end: {} units read, {} documents' Markdown the same, {} refused as 0.4.0 refused them", read, documents, refused);
    assert!(wrong.is_empty(), "{} wrong:\n{}", wrong.len(), wrong.join("\n"));
    assert!(read >= 100 && documents >= 60 && refused >= 200, "{} read, {} documents, {} refused", read, documents, refused);
}

#[test]
fn every_comment_of_the_corpus_is_in_its_resolved_ir() {
    // 0.4.0's checker goes deep, as the command's main thread lets it
    std::thread::Builder::new().stack_size(64 << 20).spawn(every_comment_of_the_corpus_is_in_its_resolved_ir_).unwrap().join().unwrap();
}

/// What a comment says, without the mark that says what it is about: those are fields of their own in the IR.
fn said_by(line: &str) -> &str {
    let line = line.trim_start_matches("//");
    if let Some(of) = line.strip_prefix("@param ") {
        return of.trim_start().split_once(' ').map_or("", |(_, said)| said.trim());
    }
    ["@about", "@deprecated"].iter().find_map(|m| line.strip_prefix(m)).unwrap_or(line).trim()
}

fn every_comment_of_the_corpus_is_in_its_resolved_ir_() {
    let previous = Previous::new();
    let (mut lost, mut found) = (Vec::new(), 0);
    for u in units().into_iter().filter(|u| u["valid"].as_bool().unwrap()) {
        let root = root_of(&u);
        let files = sources(&root, &u["files"]);
        let packs: Vec<Source> = sources(&root, &u["packs"]).into_iter().filter(|p| !files.iter().any(|f| f.path == p.path)).collect();
        let r = previous.read(&files, &packs).unwrap();
        for f in r.rir["files"].as_array().unwrap() {
            let path = f["path"].as_str().unwrap();
            let text = &files.iter().find(|s| s.path == path).unwrap().text;
            let kept = f.to_string();
            // every line of the code (outside a widget's Markdown) that is a comment alone
            let code = text.split("\n@@@").next().unwrap();
            let mut in_markdown = 0usize;
            for line in code.lines().map(str::trim) {
                if in_markdown > 0 {
                    in_markdown = (in_markdown + line.matches('{').count()).saturating_sub(line.matches('}').count());
                    continue;
                }
                if line.starts_with("markdown {") && !line.ends_with('}') {
                    in_markdown = 1;
                } else if line.starts_with("//") {
                    found += 1;
                    let said = serde_json::to_string(said_by(line)).unwrap();
                    if !kept.contains(said.trim_matches('"')) {
                        lost.push(format!("{}: {}: {:?} isn't in it", u["id"], path, line));
                    }
                }
            }
        }
    }
    assert!(found > 60, "{} comments", found);
    assert!(lost.is_empty(), "{}", lost.join("\n"));
}

#[test]
fn the_front_end_is_the_command_lines_and_never_the_webassemblys() {
    let wasm = std::fs::read_to_string(repo().join("compiler/wasm/Cargo.toml")).unwrap();
    let dep = wasm.lines().find(|l| l.trim_start().starts_with("xtmd = ")).unwrap();
    assert!(dep.contains("default-features = false") && !dep.contains("\"cli\"") && !dep.contains("\"fs\""), "{}", dep);
    assert_eq!(xtmd::previous::RELEASE, xtmd::migrate::readers::PREVIOUS);
    assert_eq!(xtmd::previous::core_files::SOURCES.len(), std::fs::read_dir(repo().join("compiler/xtmd/previous/core")).unwrap().count());
}
