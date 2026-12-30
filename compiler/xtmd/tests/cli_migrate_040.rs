//! `xtmd migrate` from 0.4.0, end to end through the step (src/migrate/rir), on trees with a pack: every file or
//! none, what a second run finds, and what is said of a page that doesn't fit a phone.

use std::path::{Path, PathBuf};
use std::process::Command;

fn tree(name: &str, files: &[(&str, &str)]) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("xtmd-migrate-040-{}-{}", std::process::id(), name));
    let _ = std::fs::remove_dir_all(&dir);
    for (p, text) in files {
        let p = dir.join(p);
        std::fs::create_dir_all(p.parent().unwrap()).unwrap();
        std::fs::write(p, text).unwrap();
    }
    dir
}

fn xtmd(dir: &Path, args: &[&str]) -> (i32, String) {
    let o = Command::new(env!("CARGO_BIN_EXE_xtmd")).args(args).current_dir(dir).output().unwrap();
    (o.status.code().unwrap_or(-1), format!("{}{}", String::from_utf8_lossy(&o.stdout), String::from_utf8_lossy(&o.stderr)))
}

const TOML: &str = "xtmd = \"0.4.0\"\npacks = [\"kit\"]\n";

const KIT: &str = r#"package kit;

pack kit@1 {
    uses core@2;
    provides board;
}

// what the team looks at
widget board(title: text) {
    slot body: view;
    view {
        @column(gap = space.M, stroke = color.LINE) {
            @label(value = title); // its name
            @body;
        }
    }
    markdown {
        **\{title}**

        \{body}
    }
}
"#;

const DOC: &str = "import kit;\n@@@\n# Week\n\n@board(title = \"Deploys\") {\n    Some **words**.\n}\n\n@row(justify = justify.BETWEEN) {\n    @label(value = \"a\");\n    @label(value = \"b\");\n}\n";

fn read(dir: &Path, file: &str) -> String {
    std::fs::read_to_string(dir.join(file)).unwrap()
}

#[test]
fn a_tree_with_its_pack_is_moved_and_a_second_run_finds_nothing() {
    let dir = tree("tree", &[("xtmd.toml", TOML), ("kit/kit.xtmdpack", KIT), ("doc.xtmd", DOC)]);
    assert_eq!(xtmd(&dir, &["check", "."]).0, 1);
    let (code, out) = xtmd(&dir, &["migrate", ".", "--dry-run"]);
    assert_eq!(code, 0, "{out}");
    assert_eq!((read(&dir, "doc.xtmd").as_str(), read(&dir, "kit/kit.xtmdpack").as_str()), (DOC, KIT));
    let (code, out) = xtmd(&dir, &["migrate", ".", "--yes"]);
    assert_eq!(code, 0, "{out}");
    let (code, after) = xtmd(&dir, &["check", "."]);
    assert_eq!(code, 0, "{after}");
    let kit = read(&dir, "kit/kit.xtmdpack");
    assert!(kit.contains("    uses core@3;\n") && kit.contains("// what the team looks at\nwidget board") && kit.contains("@label(value = title); // its name\n"), "{kit}");
    assert!(kit.contains("@card(") && !kit.contains("@column"), "{kit}");
    let doc = read(&dir, "doc.xtmd");
    assert!(doc.contains("room = room.BETWEEN") && !doc.contains("@row"), "{doc}");
    assert_eq!(read(&dir, "xtmd.toml"), TOML.replace("0.4.0", env!("CARGO_PKG_VERSION")));
    let (code, md) = xtmd(&dir, &["md", "doc.xtmd"]);
    assert!(code == 0 && md.contains("**Deploys**") && md.contains("Some **words**."), "{md}");
    let (_, again) = xtmd(&dir, &["migrate", "."]);
    assert!(again.contains("0 to migrate"), "{again}");
}

#[test]
fn a_page_that_never_fitted_a_phone_stops_the_tree_and_is_named() {
    let six = (0..6).map(|k| format!("    @press(label = \"A long name {k}\");\n")).collect::<String>();
    let wide = format!("@grid(cols = cols.EQUAL(count = 6)) {{\n{six}}}\n");
    let dir = tree("wide", &[("xtmd.toml", "xtmd = \"0.4.0\"\n"), ("wide.xtmd", &wide), ("fine.xtmd", "@column {\n    @label(value = \"a\");\n}\n")]);
    let (code, out) = xtmd(&dir, &["migrate", ".", "--yes"]);
    assert_eq!(code, 1, "{out}");
    assert!(out.contains("wide.xtmd") && out.contains("on a page 320 wide it gets"), "{out}");
    assert!(read(&dir, "fine.xtmd").contains("@column") && read(&dir, "wide.xtmd") == wide, "every file is written, or none");
}

#[test]
fn a_tree_that_says_no_release_is_read_as_the_release_before_out_loud() {
    let dir = tree("none", &[("a.xtmd", "@column {\n    @label(value = \"a\");\n}\n")]);
    let (code, out) = xtmd(&dir, &["migrate", "a.xtmd", "--yes"]);
    assert_eq!(code, 0, "{out}");
    assert!(out.contains("the tree is read as written for 0.4.0"), "{out}");
    assert!(read(&dir, "a.xtmd").contains("@frame"), "{}", read(&dir, "a.xtmd"));
}

#[test]
fn a_tree_already_written_for_this_release_is_left_alone() {
    let dir = tree("now", &[("xtmd.toml", &format!("xtmd = \"{}\"\n", env!("CARGO_PKG_VERSION"))), ("doc.xtmd", "# Hi\n")]);
    let (_, out) = xtmd(&dir, &["migrate", "."]);
    assert!(out.contains("0 to migrate"), "{out}");
}
