//! core is a pack like any other: this core is core@3, core@2's surface is what 0.4.0's core
//! provided (written from the copy of it in compiler/xtmd/previous/), and core's migration accounts
//! for every difference, as any pack's must. `XTMD_BLESS=1 cargo test --test migrate_core` writes the
//! surface anew.

use std::path::PathBuf;
use std::process::Command;

fn repo() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..")
}

#[test]
fn core_at_2_is_the_surface_of_0_4_0s_core() {
    let sources: Vec<xtmd::check::Source> = xtmd::previous::core_files::SOURCES.iter().map(|(p, t)| xtmd::check::Source { path: p.to_string(), text: t.to_string() }).collect();
    let (name, version, text) = xtmd::cli::surface::surface_of(&sources).unwrap();
    assert_eq!((name.as_str(), version.as_str()), ("core", "2"));
    let kept = repo().join("core/surfaces/core@2.xtmdpack");
    if std::env::var("XTMD_BLESS").is_ok() {
        std::fs::create_dir_all(kept.parent().unwrap()).unwrap();
        std::fs::write(&kept, &text).unwrap();
    }
    assert_eq!(std::fs::read_to_string(&kept).unwrap_or_default(), text, "core/surfaces/core@2.xtmdpack isn't 0.4.0's core's surface (XTMD_BLESS=1 writes it)");
}

#[test]
fn cores_migration_accounts_for_every_difference_and_its_examples_hold() {
    let core = repo().join("core");
    let pack = format!("{},{}", core.join("surfaces/core@2.xtmdpack").display(), core.join("migrations/core@3.xtmdpack").display());
    let out = Command::new(env!("CARGO_BIN_EXE_xtmd")).args(["check", "--pack", &pack, core.join("migrations/core@3.xtmdpack").to_str().unwrap()]).output().unwrap();
    let said = format!("{}{}", String::from_utf8_lossy(&out.stdout), String::from_utf8_lossy(&out.stderr));
    assert!(out.status.success(), "{}", said);
}

/// A tree for 0.4.0, moved by `xtmd migrate`: its exit code, what was said, and each file as written.
fn moved(name: &str, files: &[(&str, &str)]) -> (i32, String, Vec<String>) {
    let dir = std::env::temp_dir().join(format!("xtmd-core-{}-{}", name, std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    let packs: Vec<String> = files.iter().filter(|(p, _)| p.ends_with(".xtmdpack")).map(|(p, _)| format!("{:?}", p.split('/').next().unwrap())).collect();
    std::fs::write(dir.join("xtmd.toml"), format!("xtmd = \"0.4.0\"\npacks = [{}]\n", packs.join(", "))).unwrap();
    for (path, text) in files {
        let p = dir.join(path);
        std::fs::create_dir_all(p.parent().unwrap()).unwrap();
        std::fs::write(p, text).unwrap();
    }
    let out = Command::new(env!("CARGO_BIN_EXE_xtmd")).current_dir(&dir).args(["migrate", ".", "--yes"]).env("XTMD_MIGRATE_STEP", "1").output().unwrap();
    let said = format!("{}{}", String::from_utf8_lossy(&out.stdout), String::from_utf8_lossy(&out.stderr));
    let texts = files.iter().map(|(p, _)| std::fs::read_to_string(dir.join(p)).unwrap()).collect();
    let _ = std::fs::remove_dir_all(&dir);
    (out.status.code().unwrap_or(-1), said, texts)
}

#[test]
fn a_packs_uses_line_moves_to_core_at_3() {
    let pack = "package kit;\n\npack kit@1 {\n    uses core@2;\n    provides tag;\n}\n\nwidget tag(t: text) {\n    view {\n        @column(gap = space.S) {\n            @label(value = t);\n        }\n    }\n    markdown {\n        \\{t}\n    }\n}\n";
    let (code, said, files) = moved("uses", &[("kit/kit.xtmdpack", pack), ("doc.xtmd", "import kit;\n@@@\n@tag(t = \"x\");\n")]);
    assert_eq!(code, 0, "{}", said);
    assert!(files[0].contains("    uses core@3;\n") && files[0].contains("@frame {"), "{}", files[0]);
    assert_eq!(files[1], "import kit;\n@@@\n@tag(t = \"x\");\n");
}

#[test]
fn what_names_a_dropped_option_some_other_way_is_left_for_a_person_with_why() {
    let (code, said, docs) = moved("option", &[("doc.xtmd", "widget w(way: axis = axis.X) {\n    view {\n        if (way == axis.X) {\n            @label(value = \"x\");\n        }\n    }\n    markdown {\n        x\n    }\n}\n@@@\n@w;\n")]);
    assert_eq!(code, 3, "a TODO is said out loud: {}", said);
    assert!(said.contains("core@3 drops axis: a frame goes one way or the other"), "{}", said);
    assert!(docs[0].contains("// TODO(xtmd migrate): core@3 drops axis"), "{}", docs[0]);
}

#[test]
fn a_files_own_widget_with_the_name_of_a_block_stays_its_own() {
    let doc = "widget items(a: text) {\n    slot card: view;\n\n    view {\n        @label(value = a);\n        @card;\n    }\n    markdown {\n        \\{a}\n    }\n}\n@@@\n@items(a = \"x\") {\n    y\n}\n";
    let (code, said, docs) = moved("own", &[("doc.xtmd", doc)]);
    assert_eq!((code, docs[0].as_str()), (0, doc), "{}", said);
}
