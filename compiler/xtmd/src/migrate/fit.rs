//! What a step printed that a phone has no room for, loosened. The release before let a row be wider than the page; this
//! one's check doesn't (check/frames.rs), and whether a text fits is known only once the whole tree is compiled, with what
//! every call gives. So the pipeline compiles what was printed, and what the check says there doesn't fit is let wrap:
//! first a text of any length that was kept on one line, then a row the step kept on one. Only that text and that row,
//! and each file says how many. What still doesn't fit is a person's.

use std::collections::BTreeMap;

use serde_json::{json, Value};

use crate::check::codes::{LIST_ON_ONE_LINE, TOO_NARROW};
use crate::migrate::pipeline::Fault;
use crate::migrate::rir::Asked;

/// A step into a resolved IR: a field, or a place in a list.
#[derive(Clone)]
pub enum At {
    Key(String),
    Nth(usize),
}

/// The innermost use of a widget that holds this place of the file, by the way to it.
fn innermost(v: &Value, start: usize, way: &mut Vec<At>, found: &mut Option<Vec<At>>) {
    match v {
        Value::Object(o) => {
            if ["use", "call"].iter().any(|k| o.get(*k).is_some_and(|u| u["widget"].is_string())) {
                let at = |k: usize| o.get("span").and_then(|s| s[k].as_u64()).map(|x| x as usize);
                if at(0).zip(at(1)).is_some_and(|(a, b)| a <= start && start < b) {
                    *found = Some(way.clone());
                }
            }
            for (k, x) in o {
                way.push(At::Key(k.clone()));
                innermost(x, start, way, found);
                way.pop();
            }
        }
        Value::Array(a) => {
            for (k, x) in a.iter().enumerate() {
                way.push(At::Nth(k));
                innermost(x, start, way, found);
                way.pop();
            }
        }
        _ => {}
    }
}

/// The way to the use a fault is about, in the file as it was compiled: the step's own resolved IR has the same parts.
pub fn place(compiled: &Value, start: usize) -> Option<Vec<At>> {
    let mut found = None;
    innermost(compiled, start, &mut Vec::new(), &mut found);
    found
}

fn go<'a>(v: &'a mut Value, way: &[At]) -> Option<&'a mut Value> {
    way.iter().try_fold(v, |v, a| match a {
        At::Key(k) => v.get_mut(k.as_str()),
        At::Nth(n) => v.get_mut(*n),
    })
}

fn file<'a>(v: &'a mut Value, path: &str) -> Option<&'a mut Value> {
    v["files"].as_array_mut()?.iter_mut().find(|f| f["path"] == path)
}

/// The file and the place in its declarations of a widget of the tree, by its name, when one has it.
fn widget(v: &Value, name: &str) -> Option<(String, Vec<At>)> {
    let mut all = v["files"].as_array()?.iter().flat_map(|f| {
        let ds = f["declarations"].as_array().into_iter().flatten().enumerate();
        ds.filter(|(_, d)| d["widget"]["id"].as_str().is_some_and(|id| id.rsplit('/').next() == Some(name))).map(|(k, _)| (f["path"].as_str().unwrap_or("").to_string(), vec![At::Key("declarations".into()), At::Nth(k)]))
    });
    all.next().filter(|_| all.next().is_none())
}

/// Every use in here, given to `each`.
fn uses(v: &mut Value, each: &mut dyn FnMut(&mut Value)) {
    match v {
        Value::Object(o) => {
            for k in ["use", "call"] {
                if let Some(u) = o.get_mut(k).filter(|u| u["widget"].is_string()) {
                    each(u);
                }
            }
            o.values_mut().for_each(|x| uses(x, each));
        }
        Value::Array(a) => a.iter_mut().for_each(|x| uses(x, each)),
        _ => {}
    }
}

/// Takes an argument off a use when it is what `is` says.
fn drop_arg(u: &mut Value, name: &str, is: impl Fn(&Value) -> bool) -> usize {
    let Some(a) = u["args"].as_array_mut() else { return 0 };
    let had = a.len();
    a.retain(|a| !(a["name"] == name && is(&a["value"])));
    had - a.len()
}

fn texts(v: &mut Value, any: bool) -> usize {
    let mut n = 0;
    uses(v, &mut |u| {
        let written = u["args"].as_array().into_iter().flatten().any(|a| a["name"] == "value" && a["value"]["text"].is_string());
        if u["widget"] == "core/label" && (any || !written) {
            n += drop_arg(u, "wrap", |x| x["bool"] == false);
        }
    });
    n
}

fn rows(v: &mut Value, inside: bool) -> usize {
    let keep = |x: &Value| x["case"]["of"] == "core/narrow" && x["case"]["case"] == "KEEP";
    let mut n = 0;
    if inside {
        uses(v, &mut |u| n += drop_arg(u, "narrow", keep));
    } else if let Some(u) = ["use", "call"].into_iter().find(|k| v.get(*k).is_some()).map(|k| &mut v[k]) {
        n += drop_arg(u, "narrow", keep);
    }
    n
}

/// How many texts and rows of a file may wrap that didn't.
pub type Loosened = BTreeMap<String, (usize, usize)>;

/// What doesn't fit let wrap, in the step's resolved IR; `at` gives each file as it was compiled. Whether anything was.
pub fn loosen(v: &mut Value, faults: &[Fault], at: &dyn Fn(&str) -> Option<Value>, done: &mut Loosened) -> bool {
    let mut some = false;
    for f in faults.iter().filter(|f| f.code == TOO_NARROW || f.code == LIST_ON_ONE_LINE) {
        // a widget that only this call makes too wide: what may wrap is in the widget
        let (path, way, whole) = match f.of_a_call().and_then(|n| widget(v, n)) {
            Some((p, w)) => (p, w, true),
            None => match at(&f.file).and_then(|c| place(&c, f.start?)) {
                Some(w) => (f.file.clone(), w, false),
                None => continue,
            },
        };
        let Some(node) = file(v, &path).and_then(|x| go(x, &way)) else { continue };
        let long = f.code == TOO_NARROW && f.message.contains("a text of any length");
        let (mut t, mut r) = (0, 0);
        if long {
            t = texts(node, false);
        }
        if t == 0 {
            r = rows(node, whole);
        }
        if t + r == 0 && f.code == TOO_NARROW {
            t = texts(node, true);
        }
        if t + r > 0 {
            let d = done.entry(path).or_default();
            *d = (d.0 + t, d.1 + r);
            some = true;
        }
    }
    some
}

/// A TODO above each use a fault is about, saying it: what `--allow-todos` leaves to a person.
pub fn todos(v: &mut Value, faults: &[Fault], at: &dyn Fn(&str) -> Option<Value>) -> Vec<String> {
    let mut asked = Asked::default();
    let mut last_first: Vec<&Fault> = faults.iter().collect();
    last_first.sort_by_key(|f| std::cmp::Reverse(f.start));
    for f in last_first {
        let Some(way) = f.start.and_then(|s| place(&at(&f.file)?, s)) else { continue };
        let Some((At::Nth(k), list)) = way.split_last() else { continue };
        let Some(Value::Array(list)) = file(v, &f.file).and_then(|x| go(x, list)) else { continue };
        let Some(node) = list.get_mut(*k) else { continue };
        if node.get("call").is_some() {
            // in prose a comment is a line of its own
            let span = node["span"].clone();
            list.insert(*k, json!({ "comment": format!("@// TODO(xtmd migrate): {}", f.message), "span": span }));
            asked.todos.push(format!("{}: {}", f.file, f.message));
        } else {
            asked.todo(node, &f.file, &f.message);
        }
    }
    asked.todos.reverse();
    asked.todos
}
