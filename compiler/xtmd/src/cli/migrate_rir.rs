//! `xtmd migrate` on a tree written for the release before this one: moved to this one through what
//! each release understands of it (migrate/pipeline.rs). The tree's release is xtmd.toml's `xtmd`, and
//! one that says none is taken as written for the release before, out loud. A tree written for any
//! other release is refused by name: each release in between moves it, in turn. Every file is planned
//! first; a plan with a file refused or a question open writes nothing, and one that can be written is
//! written whole, every file or none. What it leaves for a person is listed, and exits 3.

use std::collections::BTreeMap;
use std::io::{IsTerminal, Write};
use std::path::{Path, PathBuf};
use std::process::ExitCode;

use crate::check::Source;
use crate::migrate::pipeline::{self, Allow, Checked, Failed, Fault, Plan};
use crate::migrate::readers::{self, Reader, PREVIOUS, SAME};
use crate::migrate::{is_doc, release_in, release_of, with_release, RELEASE};

/// The exit code of a run that writes, or would write, what a person must look at, or that waits on a
/// question only a person can answer.
pub const FOR_A_PERSON: u8 = 3;

/// The answers in an answers file: `[steps]`, each question's id and its answer.
fn answers_in(text: &str) -> Result<BTreeMap<String, String>, String> {
    let v: toml::Value = text.parse().map_err(|e: toml::de::Error| e.message().to_string())?;
    let mut out = BTreeMap::new();
    for (k, x) in v.get("steps").and_then(|t| t.as_table()).into_iter().flatten() {
        out.insert(k.clone(), x.as_str().ok_or_else(|| format!("[steps] \"{}\" is one of the answers its question lists, in quotes", k))?.to_string());
    }
    Ok(out)
}

/// The arguments that name files and what builds them: what another flag was given is none of these.
fn named(args: &[String]) -> Vec<String> {
    let mut out = Vec::new();
    let mut rest = args.iter().peekable();
    while let Some(a) = rest.next() {
        match a.as_str() {
            "--pack" | "--config" => out.extend([Some(a), rest.next()].into_iter().flatten().cloned()),
            f if super::flags::VALUED.contains(&f) => {
                rest.next();
            }
            "--yes" => {
                rest.next_if(|v| *v == "all" && !Path::new("all").exists());
            }
            f if super::flags::is_flag(f) && !f.starts_with("--pack=") && !f.starts_with("--config=") => {}
            _ => out.push(a.clone()),
        }
    }
    out
}

/// The release a tree is written for, by its xtmd.toml, and whether it was taken to be the previous
/// one because the file says none.
fn tree_release(args: &[String]) -> Result<(String, bool), String> {
    let (files, _, config, _) = super::given(&named(args))?;
    let path = config.map(PathBuf::from).or_else(|| super::find_config(files.first().map(String::as_str)));
    match path.as_ref().and_then(|p| std::fs::read_to_string(p).ok()).and_then(|t| release_in(&t)) {
        Some(r) => Ok((r, false)),
        None => Ok((PREVIOUS.to_string(), true)),
    }
}

/// Where `xtmd migrate` goes for these arguments: here, for a tree written for the release before this
/// one; nowhere, with why, for one written for any other but this; or, for a tree written for this
/// release and an IR, the pack migrations and IR steps of cli/migrate.rs (none).
pub fn route(args: &[String]) -> Option<ExitCode> {
    if named(args).iter().any(|a| a.ends_with(".json")) {
        return None;
    }
    let (release, assumed) = match tree_release(args) {
        Ok(r) => r,
        Err(e) => {
            eprintln!("{}", e);
            return Some(ExitCode::from(2));
        }
    };
    // one of a release that means the same: nothing to move but what xtmd.toml says, which cli/migrate.rs writes
    if release == RELEASE || SAME.contains(&release.as_str()) {
        return None;
    }
    let (Some(r), Some(now), Some(before)) = (release_of(&release), release_of(RELEASE), release_of(PREVIOUS)) else {
        eprintln!("xtmd.toml: xtmd = \"{}\" isn't a release of xtmd, such as \"{}\"", release, PREVIOUS);
        return Some(ExitCode::from(2));
    };
    if r > now {
        eprintln!("xtmd.toml says the tree is written for xtmd {}, which is newer than this xtmd ({}): use xtmd {} or later", release, RELEASE, release);
        return Some(ExitCode::from(2));
    }
    if r != before {
        eprintln!("nothing written: the tree is written for xtmd {}, and this xtmd ({}) moves only a tree written for {}. Migrate it with the xtmd of each release from {}'s next to {} first, in turn (tools/migrate/chain.py does).", release, RELEASE, [&[PREVIOUS], SAME].concat().join(" or "), release, PREVIOUS);
        return Some(ExitCode::from(1));
    }
    // until the step from the release before is whole, its trees still go the way they went
    if !crate::migrate::rir::ready() {
        return None;
    }
    if assumed {
        eprintln!("xtmd.toml says no release (xtmd = \"…\"): the tree is read as written for {}{}", PREVIOUS, if SAME.is_empty() { String::new() } else { format!("; one written for {} says so there", SAME.join(" or ")) });
    }
    Some(run(args, readers::previous(), crate::migrate::rir::STEP.as_ref()))
}

/// What a run was asked, each flag read as the help writes it: one it can't take stops the run, and none is
/// passed over or taken for a file.
#[derive(Default)]
struct Asks {
    dry: bool,
    check: bool,
    diff: bool,
    stdout: bool,
    yes: bool,
    dirty: bool,
    json: bool,
    allow: Allow,
    answers: Option<String>,
    report: Option<String>,
    targets: Vec<String>,
    /// `--pack` and `--config`, as given.
    build: Vec<String>,
}

fn asks(args: &[String]) -> Result<Asks, String> {
    let mut a = Asks::default();
    let numbers = |v: &str| !v.is_empty() && v.chars().all(|c| c.is_ascii_digit() || c == ',');
    let by_id = "this migration's questions are answered by their ids, in --answers answers.toml, and --yes alone writes";
    let mut rest = args.iter().peekable();
    while let Some(arg) = rest.next() {
        let (name, given) = match arg.split_once('=').filter(|_| arg.starts_with("--")) {
            Some((n, v)) => (n, Some(v.to_string())),
            None => (arg.as_str(), None),
        };
        if super::flags::VALUED.contains(&name) {
            let Some(v) = given.or_else(|| rest.next().cloned()) else { return Err(format!("{} needs a value", name)) };
            match name {
                "--pack" | "--config" => a.build.extend([name.to_string(), v]),
                "--answers" => a.answers = Some(v),
                "--format" if v == "json" || v == "text" => a.json = v == "json",
                "--format" => return Err("--format takes json or text".into()),
                "--report" if v.ends_with(".md") || v.ends_with(".json") => a.report = Some(v),
                "--report" => return Err("--report takes a file to write the report to: report.md, or report.json".into()),
                "--from" => return Err(format!("--from {}: a tree written for {} says its packs' versions itself, in xtmd.toml's [uses]: leave --from out", v, PREVIOUS)),
                // --out: what the run prints goes there (cli/mod.rs)
                _ => {}
            }
            continue;
        }
        match (name, given.as_deref()) {
            ("--yes", None) => {
                a.yes = true;
                // `--yes all`: nothing here is asked with a yes or a no, so it is --yes
                if rest.peek().is_some_and(|v| *v == "all" && !Path::new("all").exists()) {
                    rest.next();
                } else if let Some(v) = rest.next_if(|v| numbers(v) && !Path::new(v.as_str()).exists()) {
                    return Err(format!("--yes {}: {}", v, by_id));
                }
            }
            ("--yes", Some("all")) => a.yes = true,
            ("--yes", Some(v)) if numbers(v) => return Err(format!("--yes={}: {}", v, by_id)),
            ("--yes", Some(v)) => return Err(format!("--yes={}: --yes takes all, or nothing", v)),
            (n, Some(_)) if super::flags::is_flag(arg) => return Err(format!("{} takes no value", n)),
            ("--dry-run", _) => a.dry = true,
            ("--check", _) => a.check = true,
            ("--diff", _) => a.diff = true,
            ("--stdout", _) => a.stdout = true,
            ("--allow-dirty", _) => a.dirty = true,
            ("--allow-errors", _) => a.allow.errors = true,
            ("--allow-todos", _) => a.allow.todos = true,
            _ if super::flags::is_flag(arg) => return Err(format!("{}: a tree written for {} is moved without it", arg, PREVIOUS)),
            _ => a.targets.push(arg.clone()),
        }
    }
    if a.stdout && (a.json || a.targets.len() != 1 || !is_doc(&a.targets[0])) {
        return Err(format!("--stdout prints one document's result: name one .xtmd file{}", if a.json { ", and leave out --format json" } else { "" }));
    }
    Ok(a)
}

/// The tree the arguments name, read by `reader` and moved by `step` when it was written for the
/// release before.
pub fn run(args: &[String], reader: Option<Box<dyn Reader>>, step: Option<&crate::migrate::rir::Step>) -> ExitCode {
    let Asks { dry, check, diff, stdout, yes, dirty: dirty_ok, json, allow, answers, report, mut targets, build } = match asks(args) {
        Ok(a) => a,
        Err(e) => {
            eprintln!("{}", e);
            return ExitCode::from(2);
        }
    };
    let Some(reader) = reader else {
        eprintln!("nothing written: this xtmd isn't built with {}'s front end (compiler/xtmd/previous/), so it can't read a tree written for it", PREVIOUS);
        return ExitCode::from(1);
    };
    let answers = match answers {
        None => BTreeMap::new(),
        Some(f) => match std::fs::read_to_string(&f).map_err(|e| e.to_string()).and_then(|t| answers_in(&t)) {
            Ok(a) => a,
            Err(e) => {
                eprintln!("--answers {}: {}", f, e);
                return ExitCode::from(2);
            }
        },
    };
    if targets.is_empty() {
        targets.push(".".into());
    }
    let mut files = Vec::new();
    for t in &targets {
        if Path::new(t).is_dir() {
            super::under(Path::new(t), &mut files);
        } else if Path::new(t).is_file() {
            files.push(t.clone());
        } else {
            eprintln!("{}: no such file or folder", t);
            return ExitCode::from(2);
        }
    }
    files.sort();
    files.dedup();
    if files.is_empty() {
        eprintln!("nothing to move: {} holds no document or pack's file", targets.join(", "));
        return ExitCode::SUCCESS;
    }
    // the tree's own packs' files are read with it; the other packs are what it is built with
    let packs = match super::options(&[targets.clone(), build.clone()].concat()) {
        Ok((_, p, _)) => p,
        Err(e) => {
            eprintln!("{}", e);
            return ExitCode::from(2);
        }
    };
    let mut sources = Vec::new();
    for f in &files {
        match std::fs::read_to_string(f) {
            Ok(text) => sources.push(Source { path: f.clone(), text }),
            Err(e) => {
                eprintln!("{}: {}", f, e);
                return ExitCode::from(2);
            }
        }
    }
    let others: Vec<Source> = packs.iter().filter(|p| !files.iter().any(|f| same(f, &p.path))).cloned().collect();
    let read = match reader.read(&sources, &others) {
        Ok(r) => r,
        Err(e) => {
            for e in e {
                eprintln!("error: {}", e);
            }
            eprintln!("nothing written: {} doesn't take the tree as it is, and a migration starts from a tree valid for the release it is written for", reader.release());
            return ExitCode::from(1);
        }
    };
    let base = crate::check::compile_core(&super::core_sources());
    let compiles = |printed: &[Source]| compile_all(&base, &others, printed);
    let step = if read.release == RELEASE { None } else { step };
    let plan = pipeline::plan(read, step, answers, allow, &compiles);

    // what is written: the files that change, and xtmd.toml's release, which says the tree is moved
    let mut writes: Vec<(String, Option<String>, String)> = Vec::new();
    for p in &plan.files {
        let old = std::fs::read_to_string(&p.path).ok();
        if old.as_deref() != Some(p.text.as_str()) {
            writes.push((p.path.clone(), old, p.text.clone()));
        }
    }
    for toml in configs(&targets, &build) {
        if let Ok(text) = std::fs::read_to_string(&toml) {
            let now = with_release(&text, RELEASE);
            if now != text {
                writes.push((toml.display().to_string(), Some(text), now));
            }
        }
    }
    if stdout {
        // the document alone on stdout, and what is said of it on stderr
        say(&plan, &[], false, false);
        if let Some(p) = plan.files.first().filter(|_| plan.ready()) {
            super::out::print(&p.text);
        }
    } else {
        say(&plan, &writes, json, diff);
    }
    let mut wrote = false;
    let code = 'run: {
        // a question open, and nothing refused: a person answers it, and the run goes on
        if plan.refused.is_empty() && !plan.open.is_empty() {
            break 'run FOR_A_PERSON;
        }
        if !plan.ready() {
            break 'run 1;
        }
        let done = if plan.for_a_person() { FOR_A_PERSON } else { 0 };
        if stdout {
            break 'run done;
        }
        // what has edits no commit holds: a run that wrote over them couldn't be undone
        let paths: Vec<&Path> = writes.iter().map(|(p, _, _)| Path::new(p.as_str())).collect();
        let dirty = super::migrate::git_dirty(&paths);
        let edits: Vec<String> = dirty.iter().flatten().map(|p| p.display().to_string()).collect();
        let edits = (!edits.is_empty() && !dirty_ok).then(|| format!("{} {} uncommitted changes, which the migration's would mix with", edits.join(", "), if edits.len() == 1 { "has" } else { "have" }));
        if dry || diff || check {
            if let Some(e) = edits {
                eprintln!("git: {}: commit them first, or give --allow-dirty", e);
            }
            break 'run if check && !writes.is_empty() && !plan.for_a_person() { 1 } else { done };
        }
        if writes.is_empty() {
            break 'run done;
        }
        if dirty.is_none() {
            eprintln!("not in git: nothing can undo these changes, so keep a copy first");
        }
        if !yes {
            if !std::io::stdin().is_terminal() || json {
                eprintln!("nothing written: --yes writes it");
                break 'run 1;
            }
            if let Some(e) = edits {
                eprintln!("git: {}", e);
            }
            eprint!("Write {}? [y/N] ", files_of(writes.len()));
            let _ = std::io::stderr().flush();
            let mut line = String::new();
            let _ = std::io::stdin().read_line(&mut line);
            if !matches!(line.trim(), "y" | "Y" | "yes") {
                eprintln!("nothing written");
                break 'run 1;
            }
        } else if let Some(e) = edits {
            eprintln!("nothing written: {}: commit them first, or give --allow-dirty (every file is written, or none)", e);
            break 'run 1;
        }
        match write_all(&writes) {
            Ok(()) => {
                wrote = true;
                if !json {
                    let mut left = Vec::new();
                    if !plan.todos.is_empty() {
                        left.push(format!("{} TODO{}", plan.todos.len(), if plan.todos.len() == 1 { "" } else { "s" }));
                    }
                    if !plan.errors.is_empty() {
                        left.push(format!("{} error{}", plan.errors.len(), if plan.errors.len() == 1 { "" } else { "s" }));
                    }
                    eprintln!("written: {}{}", files_of(writes.len()), if left.is_empty() { String::new() } else { format!(", with {} for a person: look at each before relying on the files", left.join(" and ")) });
                }
                done
            }
            Err(e) => {
                eprintln!("error: {}; nothing written", e);
                1
            }
        }
    };
    if let Some(f) = report {
        if let Err(e) = super::out::write_file(&f, report_of(&plan, &writes, wrote, code, f.ends_with(".json"))) {
            eprintln!("--report {}", e);
            return ExitCode::from(2);
        }
    }
    ExitCode::from(code)
}

fn files_of(n: usize) -> String {
    format!("{} file{}", n, if n == 1 { "" } else { "s" })
}

/// `--report`: the whole run, as Markdown or JSON.
fn report_of(plan: &Plan, writes: &[(String, Option<String>, String)], wrote: bool, code: u8, json: bool) -> String {
    let files: Vec<(&str, &str)> = {
        let changes = |p: &str| writes.iter().any(|(w, _, _)| w == p);
        let result = |p: &str| if !changes(p) { "up to date" } else if wrote { "migrated" } else { "to migrate" };
        let toml = writes.iter().map(|(p, _, _)| p.as_str()).filter(|p| !plan.files.iter().any(|f| f.path == *p));
        plan.files.iter().map(|f| f.path.as_str()).chain(toml).map(|p| (p, result(p))).collect()
    };
    let questions: Vec<String> = plan.open.iter().map(|q| format!("{}: {}{}", q.id, q.question, if q.options.is_empty() { String::new() } else { format!(" ({})", q.options.join(" | ")) })).collect();
    if json {
        let v = serde_json::json!({
            "xtmd": RELEASE, "from": plan.from_release, "written": wrote, "exit": code,
            "files": files.iter().map(|(p, r)| serde_json::json!({ "file": p, "result": r })).collect::<Vec<_>>(),
            "refused": plan.refused, "errors": plan.errors, "todos": plan.todos, "questions": questions, "warnings": plan.warnings,
        });
        return serde_json::to_string_pretty(&v).unwrap() + "\n";
    }
    let mut out = format!("# xtmd migrate\n\nFrom xtmd {} to {}: {}, {}.\n\n", plan.from_release, RELEASE, files_of(files.len()), if wrote { "written" } else { "nothing written" });
    for (p, r) in files {
        out.push_str(&format!("- `{}`: {}\n", p, r));
    }
    for (title, xs) in [("Refused", &plan.refused), ("Errors", &plan.errors), ("TODO", &plan.todos), ("Questions", &questions), ("To know", &plan.warnings)] {
        if !xs.is_empty() {
            out.push_str(&format!("\n## {}\n\n", title));
            for x in xs {
                out.push_str(&format!("- {}\n", x));
            }
        }
    }
    out
}

/// Each file printed, compiled by this xtmd with the packs printed beside it in place of their old
/// files: its resolved IR and a document's Markdown, or its errors.
pub fn compile_all(base: &crate::check::Checker, packs: &[Source], printed: &[Source]) -> BTreeMap<String, Result<Checked, Failed>> {
    let new_packs: Vec<Source> = printed.iter().filter(|s| !is_doc(&s.path)).cloned().collect();
    let mut world: Vec<Source> = packs.iter().filter(|p| !new_packs.iter().any(|n| same(&n.path, &p.path))).cloned().collect();
    world.extend(new_packs);
    let mut out = BTreeMap::new();
    for file in printed {
        let doc = is_doc(&file.path);
        let others: Vec<Source> = world.iter().filter(|p| p.path != file.path).cloned().collect();
        let options = crate::check::RirOptions { partial: true, ..Default::default() };
        let (c, rir) = crate::check::compile_rir_with(base, &[others], &[file.clone()], if doc { "doc" } else { "main" }, options);
        let text = |path: &str| printed.iter().chain(packs).find(|s| s.path == path).map_or("", |s| s.text.as_str());
        let errors: Vec<Fault> = c
            .diagnostics
            .iter()
            .filter(|d| d.diagnostic.is_error())
            .map(|d| {
                let start = d.diagnostic.span.start as usize;
                let at = crate::syntax::Lines::new(text(&d.file)).place(d.diagnostic.span.start);
                Fault { file: d.file.clone(), start: Some(start), line: at.line as usize, column: at.column as usize, code: d.diagnostic.code, message: d.diagnostic.message.to_string() }
            })
            .collect();
        let whole = |message: String| Fault { file: file.path.clone(), start: None, line: 0, column: 0, code: "", message };
        let entry = rir.as_ref().and_then(|r| r["files"].as_array()?.iter().find(|f| f["path"] == file.path.as_str()).cloned());
        let result = match (c.module, entry) {
            (Some(mut m), Some(rir)) if errors.is_empty() => {
                let markdown = if doc {
                    crate::lower::lower(&mut m);
                    match crate::markdown::page(&m) {
                        Ok(b) => Some(crate::markdown::write_page(m.front_matter.as_deref(), &b)),
                        Err(e) => {
                            out.insert(file.path.clone(), Err(Failed { faults: vec![whole(format!("its Markdown can't be written: {}", e.0))], rir: Some(rir) }));
                            continue;
                        }
                    }
                } else {
                    None
                };
                Ok(Checked { rir, markdown })
            }
            (_, rir) => Err(Failed { faults: if errors.is_empty() { vec![whole("it gave no resolved IR".into())] } else { errors }, rir }),
        };
        out.insert(file.path.clone(), result);
    }
    out
}

fn same(a: &str, b: &str) -> bool {
    Path::new(a) == Path::new(b) || std::fs::canonicalize(a).ok().zip(std::fs::canonicalize(b).ok()).map_or(false, |(x, y)| x == y)
}

/// The xtmd.toml files that say the tree's release: `--config`'s, or a folder's own.
fn configs(targets: &[String], build: &[String]) -> Vec<PathBuf> {
    let given = build.windows(2).find(|w| w[0] == "--config").map(|w| PathBuf::from(&w[1])).or_else(|| build.iter().find_map(|a| a.strip_prefix("--config=").map(PathBuf::from)));
    if let Some(c) = given {
        return vec![c];
    }
    targets.iter().map(|t| Path::new(t).join("xtmd.toml")).filter(|p| p.is_file()).collect()
}

/// Every file, or none: each new text is written beside its file first, and only when all of them are
/// does each take its file's place.
fn write_all(writes: &[(String, Option<String>, String)]) -> Result<(), String> {
    let beside = |p: &str| format!("{}.xtmd-migrate", p);
    for (k, (path, _, text)) in writes.iter().enumerate() {
        if let Err(e) = std::fs::write(beside(path), text) {
            for (p, _, _) in &writes[..=k] {
                let _ = std::fs::remove_file(beside(p));
            }
            return Err(format!("{}: {}", path, e));
        }
    }
    for (path, _, _) in writes {
        std::fs::rename(beside(path), path).map_err(|e| format!("{}: {}", path, e))?;
    }
    Ok(())
}

fn say(plan: &Plan, writes: &[(String, Option<String>, String)], json: bool, diff: bool) {
    if json {
        let line = super::out::line;
        for (path, _, _) in writes {
            line(serde_json::json!({ "type": "file", "path": path, "change": "changed" }));
        }
        for t in &plan.todos {
            line(serde_json::json!({ "type": "todo", "message": t }));
        }
        for q in &plan.open {
            line(serde_json::json!({ "type": "question", "id": q.id, "question": q.question, "options": q.options }));
        }
        for w in &plan.warnings {
            line(serde_json::json!({ "type": "warning", "message": w }));
        }
        for e in &plan.errors {
            line(serde_json::json!({ "type": "error", "message": e }));
        }
        for r in &plan.refused {
            line(serde_json::json!({ "type": "refused", "message": r }));
        }
        line(serde_json::json!({ "type": "summary", "from": plan.from_release, "from_rir": plan.from_rir, "to": RELEASE, "to_rir": crate::migrate::rir::VERSION, "files": writes.len(), "ready": plan.ready(), "todos": plan.todos.len(), "errors": plan.errors.len(), "warnings": plan.warnings.len() }));
        return;
    }
    eprintln!("read as written for {} (rir {}), moved to {} (rir {})", plan.from_release, plan.from_rir, RELEASE, crate::migrate::rir::VERSION);
    for (path, old, new) in writes {
        if diff {
            super::out::print(&crate::migrate::unified(path, old.as_deref().unwrap_or(""), new));
        } else {
            eprintln!("  {}: changes", path);
        }
    }
    if writes.is_empty() && plan.ready() {
        eprintln!("  nothing to change");
    }
    for t in &plan.todos {
        eprintln!("  TODO {}", t);
    }
    for q in &plan.open {
        let options = if q.options.is_empty() { String::new() } else { format!(" ({})", q.options.join(" | ")) };
        let example = q.options.first().cloned().unwrap_or_else(|| "…".into());
        eprintln!("  question {}: {}{}: answer it in --answers answers.toml as [steps] \"{}\" = \"{}\"", q.id, q.question, options, q.id, example);
    }
    for w in &plan.warnings {
        eprintln!("  warning: {}", w);
    }
    for e in &plan.errors {
        eprintln!("  error: {}", e);
    }
    for r in &plan.refused {
        eprintln!("  refused: {}", r);
    }
    if plan.refused.iter().any(|r| r.contains("what was printed doesn't compile")) {
        eprintln!("(each place is in the file as it would be written, which --diff shows; --allow-todos writes it with a TODO above each, and --allow-errors as it is)");
    }
    if plan.ready() && !plan.todos.is_empty() {
        eprintln!("{} TODO{} left for a person: migrating moves what is plain, and these it couldn't", plan.todos.len(), if plan.todos.len() == 1 { "" } else { "s" });
    }
    if !plan.ready() {
        eprintln!("nothing written: {}", if plan.refused.is_empty() { "a question is open" } else { "every file is written, or none" });
    }
}
