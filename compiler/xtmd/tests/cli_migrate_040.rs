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

// ---- found by Study Pad's move from 0.4.0 with 0.4.1

const OWN_CARD: &str = "package kit;\n\npack kit@1 {\n    uses core@2;\n    provides box, card;\n}\n\n//@about A card to sort.\nrecord card {\n    text: text;\n}\n\n//@about A titled box.\nwidget box(title: text = \"\") {\n    slot body: view;\n\n    view {\n        @frame(title = title) {\n            body {\n                @body;\n            }\n        }\n    }\n    markdown { }\n}\n";

#[test]
fn a_name_the_step_brings_in_that_the_tree_has_for_its_own_is_imported_under_another() {
    let user = "import kit;\n@@@\n@column(stroke = color.LINE) {\n    @label(value = \"a\");\n}\n";
    // a slot hides a widget of its name too
    let slot = "widget b() {\n    slot card: view;\n    view {\n        @column(stroke = color.LINE) {\n            @card;\n        }\n    }\n    markdown {\n        \\{card}\n    }\n}\n@@@\n@b {\n    x\n}\n";
    let dir = tree("own-card", &[("xtmd.toml", TOML), ("kit/kit.xtmdpack", OWN_CARD), ("user.xtmd", user), ("slot.xtmd", slot)]);
    let (code, out) = xtmd(&dir, &["migrate", ".", "--yes"]);
    assert_eq!(code, 0, "{out}");
    let kit = read(&dir, "kit/kit.xtmdpack");
    assert!(kit.contains("import core.card as core_card;\n") && kit.contains("@core_card {") && kit.contains("record card {"), "{kit}");
    assert!(read(&dir, "user.xtmd").contains("import kit;\nimport core.card as core_card;\n"), "{}", read(&dir, "user.xtmd"));
    assert!(read(&dir, "slot.xtmd").contains("@core_card("), "{}", read(&dir, "slot.xtmd"));
    let (code, after) = xtmd(&dir, &["check", "."]);
    assert_eq!(code, 0, "{after}");
}

/// A row that didn't wrap, with a text that didn't either: what 0.4.1 wrote of it didn't fit a phone.
const CHIPS: &str = "widget chips(names: list<text>) {\n    view {\n        @column(pad = space.L, stroke = color.LINE, radius = radius.CARD) {\n            for (n in names) {\n                @row(wrap = false, gap = space.S) {\n                    @icon(name = glyph.CHECK);\n                    @label(value = n, wrap = false);\n                }\n            }\n            @row(wrap = false) {\n                @label(value = \"A\", wrap = false);\n                @label(value = \"short\");\n            }\n        }\n    }\n    markdown {\n        @for (n in names) {\n            \\{n}\n        }\n    }\n}\n@@@\n@chips(names = [\"Roots\", \"Leaves\"]);\n";

#[test]
fn a_text_kept_on_one_line_may_wrap_where_a_phone_has_no_room_for_it_and_it_is_said() {
    let dir = tree("chips", &[("xtmd.toml", "xtmd = \"0.4.0\"\n"), ("a.xtmd", CHIPS)]);
    let (code, out) = xtmd(&dir, &["migrate", ".", "--yes"]);
    assert_eq!(code, 0, "{out}");
    assert!(out.contains("a.xtmd: 1 text") && out.contains("may wrap"), "{out}");
    let a = read(&dir, "a.xtmd");
    // the row stays one line, and only the text of any length wraps in it
    assert_eq!(a.matches("narrow.KEEP").count(), 2, "{a}");
    assert!(a.contains("@label(value = n);") && a.contains("@label(value = \"A\", wrap = false);"), "{a}");
    assert_eq!(xtmd(&dir, &["check", "."]).0, 0);
}

#[test]
fn a_text_in_a_pack_that_only_a_documents_call_makes_too_long_wraps_too() {
    let kit = "package kit;\n\npack kit@1 {\n    uses core@2;\n    provides chip;\n}\n\nwidget chip(name: text) {\n    view {\n        @row(wrap = false) {\n            @icon(name = glyph.CHECK);\n            @label(value = name, wrap = false);\n        }\n    }\n    markdown {\n        \\{name}\n    }\n}\n";
    let doc = "import kit;\n$state {\n    who: text = \"Roots\";\n}\n@@@\n@chip(name = $state.who);\n";
    let dir = tree("chip-pack", &[("xtmd.toml", TOML), ("kit/kit.xtmdpack", kit), ("doc.xtmd", doc)]);
    let (code, out) = xtmd(&dir, &["migrate", ".", "--yes"]);
    assert_eq!(code, 0, "{out}");
    assert!(read(&dir, "kit/kit.xtmdpack").contains("@label(value = name);"), "{}", read(&dir, "kit/kit.xtmdpack"));
    assert_eq!(xtmd(&dir, &["check", "."]).0, 0);
}

/// A pack that never fitted a phone, and two documents that use it.
fn too_wide(name: &str) -> PathBuf {
    let six = (0..6).map(|k| format!("            @press(label = \"A long name {k}\");\n")).collect::<String>();
    let kit = format!("package kit;\n\npack kit@1 {{\n    uses core@2;\n    provides wide;\n}}\n\nwidget wide() {{\n    view {{\n        @grid(cols = cols.EQUAL(count = 6)) {{\n{six}        }}\n    }}\n    markdown {{ }}\n}}\n");
    tree(name, &[("xtmd.toml", TOML), ("kit/kit.xtmdpack", &kit), ("a.xtmd", "import kit;\n@@@\n@wide;\n"), ("b.xtmd", "import kit;\n@@@\n@wide;\n")])
}

#[test]
fn an_error_is_said_once_at_its_place_and_not_for_each_file_that_uses_it() {
    let dir = too_wide("once");
    let (code, out) = xtmd(&dir, &["migrate", ".", "--yes"]);
    assert_eq!(code, 1, "{out}");
    assert_eq!(out.matches("on a page 320 wide it gets").count(), 1, "{out}");
    assert!(out.contains("kit/kit.xtmdpack:10:9: ") && !out.contains("migrate a pack before"), "{out}");
    assert!(out.contains("--allow-errors"), "what gets past it is said: {out}");
}

#[test]
fn allow_errors_writes_what_does_not_compile_and_leaves_it_to_a_person() {
    let dir = too_wide("allow");
    let (code, out) = xtmd(&dir, &["migrate", ".", "--yes", "--allow-errors"]);
    assert_eq!(code, 3, "{out}");
    assert!(read(&dir, "kit/kit.xtmdpack").contains("@frame(columns = 6"), "{out}");
    assert!(read(&dir, "xtmd.toml").contains(env!("CARGO_PKG_VERSION")), "{out}");
}

#[test]
fn flags_and_their_values_are_read_as_the_help_writes_them() {
    let small = |name: &str| tree(name, &[("xtmd.toml", "xtmd = \"0.4.0\"\n"), ("a.xtmd", "@column {\n    @label(value = \"a\");\n}\n")]);
    for args in [&["migrate", "--yes", "all", "."][..], &["migrate", "--yes=all", "."], &["migrate", ".", "--report", "run.md", "--yes"], &["migrate", ".", "--report=run.json", "--yes"], &["migrate", "--report", "run.json", ".", "--yes"], &["migrate", "--format=text", ".", "--yes"]] {
        let dir = small("flags");
        let (code, out) = xtmd(&dir, args);
        assert_eq!(code, 0, "{args:?}: {out}");
        assert!(read(&dir, "a.xtmd").contains("@frame"), "{args:?}: {out}");
        if let Some(f) = ["run.md", "run.json"].iter().find(|f| args.iter().any(|a| a.ends_with(*f))) {
            assert!(read(&dir, f).contains("a.xtmd"), "{args:?}");
        }
    }
    let dir = small("numbers");
    for (args, says) in [(&["migrate", ".", "--yes", "1,3"][..], "--answers"), (&["migrate", ".", "--yes=maybe"], "--yes"), (&["migrate", ".", "--report", "run.txt", "--yes"], "--report"), (&["migrate", ".", "--from", "kit@1", "--yes"], "--from")] {
        let (code, out) = xtmd(&dir, args);
        assert!(code == 2 && out.contains(says), "{args:?}: {code} {out}");
        assert!(read(&dir, "a.xtmd").contains("@column"), "{args:?} wrote");
    }
}

#[test]
fn stdout_prints_one_document_and_writes_nothing() {
    let dir = tree("stdout", &[("xtmd.toml", "xtmd = \"0.4.0\"\n"), ("a.xtmd", "@column {\n    @label(value = \"a\");\n}\n")]);
    let o = Command::new(env!("CARGO_BIN_EXE_xtmd")).args(["migrate", "a.xtmd", "--stdout", "--yes"]).current_dir(&dir).output().unwrap();
    assert_eq!(o.status.code(), Some(0));
    assert_eq!(String::from_utf8_lossy(&o.stdout), "@frame {\n    @label(value = \"a\");\n}\n");
    assert!(read(&dir, "a.xtmd").contains("@column") && read(&dir, "xtmd.toml").contains("0.4.0"));
    let (code, out) = xtmd(&dir, &["migrate", ".", "--stdout"]);
    assert!(code == 2 && out.contains("name one .xtmd file"), "{out}");
}

#[test]
fn a_file_with_uncommitted_changes_is_not_written_unless_allowed() {
    let dir = tree("dirty", &[("xtmd.toml", "xtmd = \"0.4.0\"\n"), ("a.xtmd", "@column {\n    @label(value = \"a\");\n}\n"), ("b.xtmd", "@column {\n    @label(value = \"b\");\n}\n")]);
    let git = |args: &[&str]| assert!(Command::new("git").args(["-c", "user.name=a", "-c", "user.email=a@example.com", "-c", "commit.gpgsign=false"]).args(args).current_dir(&dir).output().unwrap().status.success(), "{args:?}");
    git(&["init", "-q"]);
    git(&["add", "-A"]);
    git(&["commit", "-qm", "x"]);
    std::fs::write(dir.join("a.xtmd"), "@column {\n    @label(value = \"mine\");\n}\n").unwrap();
    let (code, out) = xtmd(&dir, &["migrate", ".", "--yes"]);
    assert_eq!(code, 1, "{out}");
    assert!(out.contains("a.xtmd") && out.contains("uncommitted") && out.contains("--allow-dirty"), "{out}");
    assert!(read(&dir, "a.xtmd").contains("mine") && read(&dir, "b.xtmd").contains("@column"), "every file, or none");
    let (code, out) = xtmd(&dir, &["migrate", ".", "--yes", "--allow-dirty"]);
    assert_eq!(code, 0, "{out}");
    assert!(read(&dir, "a.xtmd").contains("@frame") && read(&dir, "a.xtmd").contains("mine"));
}

#[test]
fn a_tree_written_for_0_4_1_means_the_same_here_and_only_its_release_is_written() {
    let doc = "@frame {\n    @label(value = \"a\");\n}\n";
    let dir = tree("same", &[("xtmd.toml", "xtmd = \"0.4.1\"\n"), ("a.xtmd", doc)]);
    let (code, out) = xtmd(&dir, &["migrate", ".", "--yes"]);
    assert_eq!(code, 0, "{out}");
    assert_eq!(read(&dir, "a.xtmd"), doc);
    assert_eq!(read(&dir, "xtmd.toml"), format!("xtmd = \"{}\"\n", env!("CARGO_PKG_VERSION")));
}

#[test]
fn allow_todos_writes_a_todo_above_each_place_that_does_not_compile() {
    let dir = too_wide("todos");
    let (code, out) = xtmd(&dir, &["migrate", ".", "--yes", "--allow-todos"]);
    assert_eq!(code, 3, "{out}");
    let kit = read(&dir, "kit/kit.xtmdpack");
    assert!(kit.contains("        // TODO(xtmd migrate): this frame needs ") && kit.contains("take fewer `columns`\n        @frame(columns = 6"), "{kit}");
    // in prose, where a comment is a line of its own
    let six = (0..6).map(|k| format!("    @press(label = \"A long name {k}\");\n")).collect::<String>();
    let dir = tree("todos-prose", &[("xtmd.toml", "xtmd = \"0.4.0\"\n"), ("wide.xtmd", &format!("# Wide\n\n@grid(cols = cols.EQUAL(count = 6)) {{\n{six}}}\n"))]);
    let (code, out) = xtmd(&dir, &["migrate", ".", "--yes", "--allow-todos"]);
    assert_eq!(code, 3, "{out}");
    assert!(read(&dir, "wide.xtmd").contains("\n@// TODO(xtmd migrate): this frame needs "), "{}", read(&dir, "wide.xtmd"));
}
