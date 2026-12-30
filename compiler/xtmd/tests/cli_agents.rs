//! What the command has for somebody who writes a page and has never seen the language, an agent above all: `xtmd guide`,
//! `xtmd show`, `xtmd agents`, and errors that say what to write instead.

use std::path::PathBuf;
use std::process::{Command, Output};

fn xtmd(args: &[&str]) -> Output {
    Command::new(env!("CARGO_BIN_EXE_xtmd")).args(args).output().unwrap()
}

fn said(o: &Output) -> String {
    format!("{}{}", String::from_utf8_lossy(&o.stdout), String::from_utf8_lossy(&o.stderr))
}

fn folder(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("xtmd-agents-{}-{}", name, std::process::id()));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    dir
}

#[test]
fn the_guide_is_short_and_all_its_pages_compile() {
    let guide = said(&xtmd(&["guide"]));
    assert!(guide.starts_with("# Writing a page in Extended Mark"));
    assert!(guide.split_whitespace().count() < 2000, "a guide is read whole");
    let dir = folder("guide");
    let mut pages = 0;
    for (k, block) in guide.split("```xtmd\n").skip(1).enumerate() {
        let page = dir.join(format!("{k}.xtmd"));
        std::fs::write(&page, block.split("```").next().unwrap()).unwrap();
        let o = xtmd(&["check", page.to_str().unwrap()]);
        assert!(o.status.success() && !said(&o).contains("warning["), "{}", said(&o));
        pages += 1;
    }
    assert!(pages >= 4);
    let json: serde_json::Value = serde_json::from_slice(&xtmd(&["guide", "--format", "json"]).stdout).unwrap();
    assert_eq!(json["text"].as_str().unwrap(), guide);
}

#[test]
fn a_block_is_shown_with_its_inputs_and_an_example() {
    let all = said(&xtmd(&["show"]));
    for name in ["section ", "card ", "press ", "frame "] {
        assert!(all.contains(&format!("\n  {name}")), "{all}");
    }
    let card = said(&xtmd(&["show", "card"]));
    assert!(card.contains("extern widget card(") && card.contains("slot children: view;") && card.contains("A page that uses it:\n\n@@@\n@card {"), "{card}");
    let none = xtmd(&["show", "button"]);
    assert_eq!((none.status.code(), said(&none).contains("did you mean `press`")), (Some(1), true));
}

#[test]
fn agents_are_told_in_files_that_keep_what_was_there() {
    let dir = folder("files");
    let at = dir.to_str().unwrap();
    std::fs::write(dir.join("AGENTS.md"), "# Ours\n\nHello.\n").unwrap();
    assert_eq!(xtmd(&["agents", at, "--check"]).status.code(), Some(1));
    assert_eq!(std::fs::read_to_string(dir.join("AGENTS.md")).unwrap(), "# Ours\n\nHello.\n", "--check writes nothing");
    assert!(xtmd(&["agents", at]).status.success());
    let first = std::fs::read_to_string(dir.join("AGENTS.md")).unwrap();
    assert!(first.starts_with("# Ours\n\nHello.\n\n<!-- xtmd agents") && first.contains("xtmd guide"));
    // written again, it changes nothing; what follows it stays
    std::fs::write(dir.join("AGENTS.md"), format!("{}\n## After\n", first.replace("xtmd guide", "old words"))).unwrap();
    assert!(xtmd(&["agents", at]).status.success());
    let again = std::fs::read_to_string(dir.join("AGENTS.md")).unwrap();
    assert!(again.starts_with("# Ours") && again.ends_with("## After\n") && !again.contains("old words") && again.matches("## Extended Mark").count() == 1, "{again}");
    assert!(xtmd(&["agents", at, "--check"]).status.success());
    for skill in [".agents/skills/xtmd/SKILL.md", ".claude/skills/xtmd/SKILL.md"] {
        assert!(std::fs::read_to_string(dir.join(skill)).unwrap().starts_with("---\nname: xtmd\ndescription: "));
    }
}

/// What a writer who comes from another language writes, and a word of what they are told to write instead.
#[test]
fn an_error_says_what_to_write_instead() {
    const STATE: &str = "record item {\n    name: text;\n}\n\n$state {\n    n: number = 0;\n    s: text = \"\";\n    xs: list<number> = [];\n    items: list<item> = [];\n}\n";
    let dir = folder("habits");
    let mut wrong = Vec::new();
    let mut check = |text: String, wants: &str| {
        let page = dir.join("page.xtmd");
        std::fs::write(&page, &text).unwrap();
        let o = said(&xtmd(&["check", page.to_str().unwrap()]));
        if !o.contains("error[") || !o.contains(wants) {
            wrong.push(format!("{}\nwants {:?}, and says\n{}", text.lines().last().unwrap_or(""), wants, o));
        }
    };
    for (ty, code, wants) in [
        ("text", "return \"a\" + $state.s;", r#"`"\{a} \{b}"`"#),
        ("number", "return $state.xs.max();", "`.sorted().last()`"),
        ("number", "return $state.xs.at(0);", "`.or(…)`"),
        ("number", "return $state.xs.length;", "`len()`"),
        ("list<item>", "return $state.items.map(x => x);", "`fn(x) { return x; }`"),
        ("list<item>", "return $state.items.map((x) => x);", "`fn(x) { return x; }`"),
        ("text", "return 'a';", "double quotes"),
        ("text", "return null;", "opt.NONE"),
        ("text", "return $state.items[0].name;", "if (let x: item = "),
        ("text", "return $state.s.toUpperCase();", "fix: upper"),
        ("number", "let m: number = 1;\n    m = 2;\n    return m;", "`mut n: number = 0;`"),
        ("item", "return item { name: \"a\" };", "set with `=`"),
        ("number", "while ($state.n > 1) {\n    }\n    return 1;", "no while loop"),
        ("number", "if ($state.n === 0) {\n        return 1;\n    }\n    return 2;", "`==`"),
    ] {
        check(format!("{STATE}\nfn a(): {ty} {{\n    {code}\n}}\n@@@\nHi\n"), wants);
    }
    for (body, wants) in [
        ("@button(label = \"a\");", "`press`"),
        ("@row {\n    a\n}", "`frame`"),
        ("@press(label = \"a\", onClick = fn() { });", "fix: click"),
        ("@press(label = \"a\", click = fn() { $state.n += 1; });", "`n = n + 1;`"),
        ("@press(label = \"a\", click = $state.n = 1);", "`click = fn() {"),
        ("@press(label = $state.n);", r#"`"\{…}"`"#),
        ("@label(value = \"a\", color = color.OK);", "`tone`"),
        ("@label(value = \"a\", tone = \"ok\");", "`OK`"),
        ("@label(value = \"a\", tone = color.RED);", "`BAD`"),
        ("@label(value = \"a\", size = size.LARGE);", "it has `XS`"),
        ("@card(gap = space.S) {\n    a\n}", "it has `tone`"),
        ("for (x in $state.xs) {\n    a\n}", "`@for (…) {`"),
        ("@card {\n    a\n};", "not even a `;`"),
        ("@else {\n    a\n}", "`} else {`"),
    ] {
        check(format!("{STATE}@@@\n{body}\n"), wants);
    }
    check("widget w(t: text) {\n    @label(value = t);\n}\n@@@\n@w(t = \"a\");\n".into(), "`view { … }`");
    check("record a {\n    type: text;\n}\n@@@\nHi\n".into(), "such as `kind`");
    assert!(wrong.is_empty(), "{}", wrong.join("\n\n"));
}
