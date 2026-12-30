//! A live document's compiler: a text built into the IR xtmd compile writes, a broken draft that leaves the last IR,
//! packs given as text, and what an editor asks for: the resolved IR and the canonical layout.

use xtmd::live::{BuildOptions, Compiler, Followed, Live, Severity, Source};

const COUNTER: &str = "$state {\n    n: int 0..10 = 0;\n}\n@@@\n# Count: \\{$state.n}\n\n@press(label = \"Add one\", click = fn() {\n    $state.n = ($state.n + 1).clamp(0, 10);\n});\n";

#[test]
fn a_document_builds_into_the_binarys_ir() {
    let c = Compiler::new();
    let b = c.build("page.xtmd", COUNTER, &[]);
    assert_eq!(b.errors, 0, "{:?}", b.diagnostics);
    let ir = b.ir.expect("an IR");
    assert_eq!(ir.ir.module, "doc");
    // lowered as xtmd compile lowers it: the press's label is a constant, its click a handler
    assert!(!ir.ir.handlers.is_empty());
    let sites = b.sites.clone();
    let json = xtmd::live::Built { ir: Some(ir), diagnostics: b.diagnostics, errors: 0, sites: b.sites, rir: None }.to_json();
    assert!(json.starts_with("{\"ir\":{\"ir\":{"), "{}", &json[..40]);
    // where each call is written, beside the IR and never in it: the press is a site of the
    // page's own template, from its line to the line its call ends on
    assert!(!json.contains("\"at\":{\"line\""), "the IR holds no places");
    let press = COUNTER.lines().position(|l| l.starts_with("@press(")).unwrap() as u32 + 1;
    let w = sites["doc"].values().find(|w| w.line == press).unwrap_or_else(|| panic!("{:?}", sites));
    assert_eq!((w.column, w.end.line), (1, press + 2));
}

#[test]
fn errors_give_diagnostics_with_places_and_no_ir() {
    let c = Compiler::new();
    let b = c.build("page.xtmd", "$state {\n    count: int = 0\n}\n@@@\nHello\n", &[]);
    assert!(b.ir.is_none());
    assert_eq!(b.errors, 1);
    let d = &b.diagnostics[0];
    assert_eq!((d.code.as_str(), d.severity, d.line, d.column, d.file.as_str()), ("syntax.missing-semicolon", Severity::Error, 2, 19, "page.xtmd"));
    assert!(d.end.line >= d.line);
}

#[test]
fn a_pack_given_as_text_is_used() {
    let c = Compiler::new();
    let pack = Source { path: "shapes/shapes.xtmdpack".into(), text: "package shapes;\n\npack shapes@1 {\n    provides double;\n}\n\nfn double(x: number): number {\n    return x * 2;\n}\n".into() };
    let doc = "import shapes;\n@@@\nTwice: \\{double(4)}\n";
    let b = c.build("page.xtmd", doc, &[pack]);
    assert_eq!(b.errors, 0, "{:?}", b.diagnostics);
    assert!(c.build("page.xtmd", doc, &[]).diagnostics.iter().any(|d| d.code == "names.unknown-pack"));
}

#[test]
fn a_followed_text_keeps_the_last_ir_through_a_broken_draft() {
    let c = Compiler::new();
    let mut live = Live::default();
    assert_eq!(live.follow(&c, COUNTER), Followed::Compiled);
    assert_eq!(live.revision(), 1);
    let first = live.ir().cloned();
    // the same text: nothing built
    assert_eq!(live.follow(&c, COUNTER), Followed::Same);
    // a draft with an error: the IR stays, the error is said with where it is
    let broken = COUNTER.replace("$state.n}", "$state.nope}");
    assert_eq!(live.follow(&c, &broken), Followed::Broken);
    assert_eq!(live.ir().cloned(), first);
    assert_eq!(live.revision(), 1);
    let why = live.why().expect("why");
    assert!(why.starts_with("page.xtmd doesn't compile (1 error): page.xtmd:5:"), "{}", why);
    // fixed: a new IR
    assert_eq!(live.follow(&c, &COUNTER.replace("Count", "Total")), Followed::Compiled);
    assert_eq!(live.revision(), 2);
    assert!(live.why().is_none() && live.errors() == 0);
    // new packs are a new build, with the same text
    live.set_packs(vec![Source { path: "x/x.xtmdpack".into(), text: "package x;\n\npack x@1 {\n    provides y;\n}\n\nlet y: int = 1;\n".into() }]);
    assert_ne!(live.follow(&c, &COUNTER.replace("Count", "Total")), Followed::Same);
}

#[test]
fn the_resolved_ir_comes_when_asked_and_only_then() {
    let c = Compiler::new();
    assert!(c.build("page.xtmd", COUNTER, &[]).rir.is_none());
    assert!(!c.build("page.xtmd", COUNTER, &[]).to_json().contains("\"rir\""));
    let b = c.build_with("page.xtmd", COUNTER, &[], BuildOptions { rir: true, core: false, streaming: false });
    let rir = b.rir.expect("a resolved IR");
    assert_eq!(rir["rir"], xtmd::check::RIR_VERSION);
    let files = rir["files"].as_array().unwrap();
    assert_eq!(files.len(), 1);
    assert_eq!(files[0]["path"], "page.xtmd");
    // the press's label is resolved to the input it sets
    assert!(rir.to_string().contains("\"target\":\"core/press.label\""), "{}", rir);
    // the IR is the same as without it
    assert_eq!(b.ir, c.build("page.xtmd", COUNTER, &[]).ir);
}

#[test]
fn a_draft_with_errors_still_has_its_resolved_ir() {
    let c = Compiler::new();
    let broken = COUNTER.replace("label = \"Add one\"", "label = 3");
    let b = c.build_with("page.xtmd", &broken, &[], BuildOptions { rir: true, core: false, streaming: false });
    assert!(b.errors > 0 && b.ir.is_none());
    let rir = b.rir.expect("the resolved IR of a broken draft");
    // what was resolved before the error is there: $state's field and its type
    assert!(rir.to_string().contains("\"core/int\""), "{}", rir);
}

#[test]
fn cores_files_come_first_and_resolved_when_asked() {
    let c = Compiler::new();
    let b = c.build_with("page.xtmd", COUNTER, &[], BuildOptions { rir: true, core: true, streaming: false });
    let rir = b.rir.unwrap();
    let files = rir["files"].as_array().unwrap();
    assert!(files.len() > 10 && files.last().unwrap()["path"] == "page.xtmd", "{}", files.len());
    let controls = files.iter().find(|f| f["path"] == "core/controls.xtmdpack").expect("core's controls");
    let press = controls["declarations"].as_array().unwrap().iter().find(|d| d["extern_widget"]["id"] == "core/press").expect("press");
    assert_eq!(press["extern_widget"]["inputs"][0]["id"], "core/press.label");
    assert!(press["extern_widget"]["comments"]["doc"]["about"].as_str().unwrap().starts_with("Something to press"));
    // core's own expressions are typed: what a name resolves to is kept for core too
    let list = files.iter().find(|f| f["path"] == "core/list.xtmdpack").unwrap().to_string();
    assert!(list.matches("\"type\":").count() > 50);
    // a second build reuses the logged core
    assert_eq!(c.build_with("page.xtmd", COUNTER, &[], BuildOptions { rir: true, core: true, streaming: false }).rir.unwrap()["files"].as_array().unwrap().len(), files.len());
}

#[test]
fn a_text_formats_as_xtmd_fmt_writes_it() {
    let c = Compiler::new();
    let f = c.format("page.xtmd", "$state {\n  n: int = 0;\n}\n@@@\n# Hi\n");
    assert_eq!(f.text.as_deref(), Some("$state {\n    n: int = 0;\n}\n@@@\n# Hi\n"));
    assert!(f.diagnostics.is_empty());
    // a pack's file, by its path
    let p = c.format("kit/kit.xtmdpack", "package kit;\nlet   a: int = 1;\n");
    assert_eq!(p.text.as_deref(), Some("package kit;\nlet a: int = 1;\n"));
    // a path that is neither: said, and no text
    let n = c.format("notes.md", "# Hi\n");
    assert!(n.text.is_none() && n.diagnostics[0].message.contains("not an Extended Mark file"));
}

const ARRIVING: &str = r#"$state {
    size: text = "M";
}
@@@
# Which size?

Most people take **medium**, which is \\{$state.size} here.

@section(title = "Sizes") {
    Pick one:

    @choices {
        @press(label = "S", click = fn() { $state.size = "S"; });
        @press(label = "M", click = fn() { $state.size = "M"; });
    }
}

| Size | Cups |
|------|------|
| S    | 1    |

That is `all`.
"#;

#[test]
fn a_text_that_is_arriving_is_a_page_at_every_letter_and_the_whole_one_at_its_end() {
    let c = Compiler::new();
    let streaming = BuildOptions { streaming: true, ..BuildOptions::default() };
    let text = ARRIVING.replace("\\\\", "\\");
    let (mut drawn, mut before) = (0, 0);
    for (at, _) in text.char_indices().skip(1) {
        let b = c.build_with("page.xtmd", &text[..at], &[], streaming);
        assert_eq!(b.errors, 0, "after {:?}: {:?}", &text[..at], b.diagnostics);
        match b.ir {
            Some(_) => drawn += 1,
            // nothing is drawn while its definitions come, and from then on there always is something
            None => assert!(drawn == 0, "after {:?} there is nothing", &text[..at]),
        }
        before = at;
    }
    assert!(before > 0 && drawn > text.len() / 2, "{drawn} of {} letters", text.len());
    assert_eq!(c.build_with("page.xtmd", &text, &[], streaming).ir, c.build("page.xtmd", &text, &[]).ir);
}

#[test]
fn only_the_end_of_a_text_that_is_arriving_is_forgiven() {
    let c = Compiler::new();
    let streaming = BuildOptions { streaming: true, ..BuildOptions::default() };
    let b = c.build_with("page.xtmd", "Hello.\n\n@lable(value = \"a\");\n\nAnd th", &[], streaming);
    assert_eq!((b.ir.is_none(), b.errors, b.diagnostics[0].code.as_str(), b.diagnostics[0].line), (true, 1, "names.unknown-widget", 3));
    // the same end, said to be the whole text, is a page that was cut off
    let cut = "Hello.\n\n@card {\n    @label(value = \"a\");\n";
    assert!(c.build_with("page.xtmd", cut, &[], streaming).ir.is_some());
    assert!(c.build("page.xtmd", cut, &[]).errors > 0);

    let mut live = Live::new("page.xtmd");
    live.set_streaming(true);
    assert_eq!(live.follow(&c, "$state {\n    a: int"), Followed::Waiting);
    assert_eq!(live.follow(&c, cut), Followed::Compiled);
    live.set_streaming(false);
    assert_eq!(live.follow(&c, cut), Followed::Broken);
    assert!(live.ir().is_some(), "the last page stays");
}

/// Every page of the blocks' examples (and of a file of others, `XTMD_MORE`), cut in the middle and at the end
/// of each line.
#[test]
fn a_page_that_is_right_has_no_error_on_its_way() {
    let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../..");
    let mut pages: Vec<(String, String)> = Vec::new();
    for dir in ["examples/blocks/pages", "examples/blocks/each"] {
        for f in std::fs::read_dir(root.join(dir)).unwrap().map(|e| e.unwrap().path()) {
            pages.push((f.display().to_string(), std::fs::read_to_string(&f).unwrap()));
        }
    }
    if let Ok(more) = std::env::var("XTMD_MORE") {
        let v: serde_json::Value = serde_json::from_str(&std::fs::read_to_string(more).unwrap()).unwrap();
        pages.extend(v.as_array().unwrap().iter().map(|a| (a["ask"].as_str().unwrap()[..20].into(), a["text"].as_str().unwrap().into())));
    }
    assert!(pages.len() >= 20, "{}", pages.len());
    pages.sort();
    let next = std::sync::atomic::AtomicUsize::new(0);
    let wrong = std::sync::Mutex::new(Vec::new());
    std::thread::scope(|s| {
        for _ in 0..4 {
            std::thread::Builder::new().stack_size(64 << 20).spawn_scoped(s, || {
                let c = Compiler::new();
                while let Some((path, text)) = pages.get(next.fetch_add(1, std::sync::atomic::Ordering::Relaxed)) {
                    let mut start = 0;
                    for line in text.split_inclusive('\n') {
                        let middle = (start + line.len() / 2..=start + line.len()).find(|k| text.is_char_boundary(*k)).unwrap();
                        for at in [middle, start + line.len()] {
                            let b = c.build_with("page.xtmd", &text[..at], &[], BuildOptions { streaming: true, ..BuildOptions::default() });
                            if b.errors > 0 {
                                wrong.lock().unwrap().push(format!("{path}, up to {:?}: {}", text[..at].lines().last().unwrap_or(""), b.diagnostics[0].located()));
                                break;
                            }
                        }
                        start += line.len();
                    }
                }
            }).unwrap();
        }
    });
    let wrong = wrong.into_inner().unwrap();
    assert!(wrong.is_empty(), "{}", wrong.join("\n"));
}
