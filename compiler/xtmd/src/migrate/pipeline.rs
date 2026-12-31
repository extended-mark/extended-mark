//! A tree moved from the release before this one to this one, by what each release understands of it,
//! never by its text: the release that wrote it reads it (readers/), its resolved IR is moved one step
//! to this xtmd's (rir/), decompile prints every file again, and this xtmd compiles what was printed
//! back to its resolved IR, which has to be what the step made: the files written mean what the step
//! decided. Each document's Markdown is compared with the old release's, and a difference is a
//! warning, never a refusal: the Markdown misses what a page does, and a step may change it on purpose.
//!
//! A migration speeds up what is plain and never promises the result: what a step can't settle it
//! leaves at its place as a TODO, and the run lists it. A file is refused only when it can't be
//! written, and then nothing is.

use std::collections::BTreeMap;

use serde_json::Value;

use crate::check::Source;
use crate::migrate::fit;
use crate::migrate::readers::Read;
use crate::migrate::rir::{self, Asked, Question, Step};

/// A file as the plan would write it.
pub struct Planned {
    pub path: String,
    pub text: String,
}

/// What moving a tree comes to: every file's new text, what a person must look at, or why nothing can
/// be written.
#[derive(Default)]
pub struct Plan {
    /// The release that read it, and the resolved IR's version it gave.
    pub from_release: String,
    pub from_rir: u64,
    pub files: Vec<Planned>,
    /// Why it can't be written, each with the file it is about.
    pub refused: Vec<String>,
    /// Questions a step asked that no answer was given for.
    pub open: Vec<Question>,
    /// The TODOs written above what a step couldn't move.
    pub todos: Vec<String>,
    /// What is worth a look and needs nothing: a document whose Markdown changed.
    pub warnings: Vec<String>,
    /// What doesn't compile and is written all the same, as `--allow-errors` asked.
    pub errors: Vec<String>,
}

/// What is written that a run would otherwise refuse.
#[derive(Clone, Copy, Default)]
pub struct Allow {
    /// `--allow-errors`: a file that doesn't compile.
    pub errors: bool,
    /// `--allow-todos`: one with a TODO above each use it doesn't compile for.
    pub todos: bool,
}

/// An error in what was printed: where it is, in the text printed, and what is said of it.
#[derive(Clone, Debug, PartialEq)]
pub struct Fault {
    pub file: String,
    /// None for one that has no place, such as a page whose Markdown can't be written.
    pub start: Option<usize>,
    pub line: usize,
    pub column: usize,
    pub code: &'static str,
    pub message: String,
}

impl Fault {
    /// The widget whose view is at fault, when the place is a call of it.
    pub fn of_a_call(&self) -> Option<&str> {
        self.message.strip_prefix("in `").and_then(|m| m.split_once("`, with what this call gives it: ")).map(|(n, _)| n)
    }

    fn at(&self) -> String {
        if self.start.is_some() {
            format!("{}:{}:{}", self.file, self.line, self.column)
        } else {
            self.file.clone()
        }
    }
}

/// A printed file that doesn't compile: every error found on the way, in it or in what it uses, and its resolved IR as
/// far as it goes.
pub struct Failed {
    pub faults: Vec<Fault>,
    pub rir: Option<Value>,
}

impl Plan {
    /// Whether every file can be written.
    pub fn ready(&self) -> bool {
        self.refused.is_empty() && self.open.is_empty()
    }

    /// Whether what is written leaves anything for a person.
    pub fn for_a_person(&self) -> bool {
        !self.todos.is_empty() || !self.errors.is_empty()
    }
}

/// A printed file, compiled by this xtmd: its resolved IR's entry for the file, and a document's
/// Markdown.
pub struct Checked {
    pub rir: Value,
    pub markdown: Option<String>,
}

/// What this xtmd makes of the files printed, by each one's path: what it compiles to, or the errors it
/// doesn't compile with. Packs' files are compiled with the documents that import them.
pub type Check<'a> = &'a dyn Fn(&[Source]) -> BTreeMap<String, Result<Checked, Failed>>;

/// The plan for what `read` read: through `step` when it was read by the release before this one,
/// with `answers` to its questions.
/// `allow` says what is written though it doesn't compile.
pub fn plan(read: Read, step: Option<&Step>, answers: BTreeMap<String, String>, allow: Allow, check: Check) -> Plan {
    let mut plan = Plan { from_release: read.release.clone(), from_rir: rir::version(&read.rir).unwrap_or(0), ..Plan::default() };
    let mut v = read.rir;
    let mut asked = Asked::with(answers);
    let stepped = rir::migrate(&mut v, step, &mut asked);
    plan.open = asked.open;
    plan.todos = asked.todos;
    if let Err(e) = stepped {
        plan.refused.extend(e.into_iter().map(|e| format!("the resolved IR {} read: {}", read.release, e)));
        return plan;
    }
    // what the step made while a question is open isn't what it will make: nothing is printed till then
    if !plan.open.is_empty() {
        return plan;
    }
    let mut loosened = fit::Loosened::new();
    let mut marked = false;
    let (printed, compiled, faults) = loop {
        let printed = match crate::decompile::decompile(&v) {
            Ok(p) => p,
            Err(e) => {
                plan.refused.extend(e.into_iter().map(|e| format!("it can't be printed back: {}", e)));
                return plan;
            }
        };
        let sources: Vec<Source> = printed.iter().map(|p| Source { path: p.path.clone(), text: p.text.clone() }).collect();
        let compiled = check(&sources);
        let faults = faults_of(&v, &compiled);
        let as_compiled = |path: &str| compiled.get(path).and_then(|c| c.as_ref().map_or_else(|f| f.rir.clone(), |c| Some(c.rir.clone())));
        // each round takes something off what doesn't fit, so there is a last one
        if step.is_some() && !marked && fit::loosen(&mut v, &faults, &as_compiled, &mut loosened) {
            continue;
        }
        if allow.todos && !marked {
            marked = true;
            let own: Vec<Fault> = faults.iter().filter(|f| printed.iter().any(|p| p.path == f.file)).cloned().collect();
            let todos = fit::todos(&mut v, &own, &as_compiled);
            if !todos.is_empty() {
                plan.todos.extend(todos);
                continue;
            }
        }
        break (printed, compiled, faults);
    };
    for (path, (texts, rows)) in loosened {
        let some = |n: usize, what: &str| (n > 0).then(|| format!("{} {}{}", n, what, if n == 1 { "" } else { "s" }));
        let what: Vec<String> = [some(texts, "text"), some(rows, "row")].into_iter().flatten().collect();
        plan.warnings.push(format!("{}: {} kept on one line may wrap now, as a phone may have no room for {} on one", path, what.join(" and "), if texts + rows == 1 { "it" } else { "them" }));
    }
    let made: BTreeMap<&str, &Value> = v["files"].as_array().into_iter().flatten().filter_map(|f| Some((f["path"].as_str()?, f))).collect();
    // a file left with a TODO is written whether or not it compiles: what it can't compile with until a
    // person has done what the TODO says is said beside it
    let todo_in = |path: &str| plan.todos.iter().any(|t| t.strip_prefix(path).map_or(false, |r| r.starts_with(": ")));
    for f in &faults {
        if !printed.iter().any(|p| p.path == f.file) {
            let said = format!("{}: it isn't among what is moved, and doesn't compile with this xtmd: move it first, or with this tree: {}", f.at(), f.message);
            if allow.errors { &mut plan.errors } else { &mut plan.refused }.push(said);
        } else if todo_in(&f.file) {
            plan.warnings.push(format!("{}: it doesn't compile yet, and is written with its TODOs for a person: {}", f.at(), f.message));
        } else {
            if allow.errors { &mut plan.errors } else { &mut plan.refused }.push(format!("{}: what was printed doesn't compile: {}", f.at(), f.message));
        }
    }
    for p in &printed {
        match compiled.get(&p.path) {
            None => plan.refused.push(format!("{}: this xtmd didn't compile it", p.path)),
            // each of its errors is said above, once, or is another file's
            Some(Err(_)) => {}
            Some(Ok(now)) => {
                if let Some(d) = made.get(p.path.as_str()).and_then(|was| first_difference(&written(was), &written(&now.rir), "")) {
                    plan.refused.push(format!("{}: what was printed compiles to another resolved IR than the step made, at {}", p.path, d));
                }
                if let (Some(was), Some(now)) = (read.markdown.get(&p.path), &now.markdown) {
                    if was.trim_end() != now.trim_end() {
                        plan.warnings.push(format!("{}: its Markdown changed: {}", p.path, first_change(was, now)));
                    }
                }
            }
        }
    }
    plan.files = printed.into_iter().map(|p| Planned { path: p.path, text: p.text }).collect();
    plan
}

/// Every error of a run, once: a pack's is found again by each file that uses it, and what a call says of a widget that is
/// at fault itself is nothing new.
fn faults_of(v: &Value, compiled: &BTreeMap<String, Result<Checked, Failed>>) -> Vec<Fault> {
    let mut all: Vec<Fault> = Vec::new();
    for f in compiled.values().filter_map(|c| c.as_ref().err()).flat_map(|f| &f.faults) {
        if !all.contains(f) {
            all.push(f.clone());
        }
    }
    let declares = |f: &Value, name: &str| f["declarations"].as_array().into_iter().flatten().any(|d| d["widget"]["id"].as_str().is_some_and(|id| id.rsplit('/').next() == Some(name)));
    let at_fault = |name: &str| v["files"].as_array().into_iter().flatten().filter(|f| declares(f, name)).any(|f| all.iter().any(|x| f["path"] == x.file.as_str() && x.of_a_call().is_none()));
    let follows: Vec<bool> = all.iter().map(|f| f.of_a_call().is_some_and(at_fault)).collect();
    let mut k = 0;
    all.retain(|_| {
        k += 1;
        !follows[k - 1]
    });
    all.sort_by(|a, b| (&a.file, a.start).cmp(&(&b.file, b.start)));
    all
}

/// A file's resolved IR as it is written: without where its parts stand, which printing changes, and
/// without the types the checker gives each expression, which this xtmd works out again from what is
/// written. Every name's target stays: the files written must mean the same declarations.
pub fn written(v: &Value) -> Value {
    match v {
        Value::Object(m) => Value::Object(m.iter().filter(|(k, _)| !(k.as_str() == "span" || k.ends_with("_span") || k.as_str() == "sha256" || k.as_str() == "type")).map(|(k, x)| (k.clone(), written(x))).collect()),
        Value::Array(a) => Value::Array(a.iter().map(written).collect()),
        other => other.clone(),
    }
}

/// Where two values first differ, as a path into them, or none.
pub fn first_difference(a: &Value, b: &Value, at: &str) -> Option<String> {
    match (a, b) {
        (Value::Object(x), Value::Object(y)) => {
            let keys: std::collections::BTreeSet<&String> = x.keys().chain(y.keys()).collect();
            keys.into_iter().find_map(|k| first_difference(x.get(k).unwrap_or(&Value::Null), y.get(k).unwrap_or(&Value::Null), &format!("{}.{}", at, k)))
        }
        (Value::Array(x), Value::Array(y)) => (0..x.len().max(y.len())).find_map(|k| first_difference(x.get(k).unwrap_or(&Value::Null), y.get(k).unwrap_or(&Value::Null), &format!("{}[{}]", at, k))),
        _ if a == b => None,
        _ => Some(format!("{}: {} became {}", if at.is_empty() { "the file" } else { at.trim_start_matches('.') }, short(a), short(b))),
    }
}

fn short(v: &Value) -> String {
    let s = v.to_string();
    match s.char_indices().nth(120) {
        Some((k, _)) => format!("{}…", &s[..k]),
        None => s,
    }
}

/// The first line that differs, as it was and as it is.
fn first_change(was: &str, now: &str) -> String {
    let (a, b): (Vec<&str>, Vec<&str>) = (was.trim_end().lines().collect(), now.trim_end().lines().collect());
    let at = (0..a.len().max(b.len())).find(|&k| a.get(k) != b.get(k)).unwrap_or(0);
    let show = |l: Option<&&str>| l.map_or("(nothing)".to_string(), |l| format!("{:?}", l));
    format!("line {} was {} and is {}", at + 1, show(a.get(at)), show(b.get(at)))
}
