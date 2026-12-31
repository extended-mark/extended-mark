//! The step from 0.4.0: the language and the resolved IR are 0.4.0's, and what changed is core. core is a pack
//! like any other, so its migration (core/migrations/core@3.xtmdpack) is applied as any pack's is
//! (migrate/packs/), to each file's resolved IR, once its layout, which takes more than one use to move, is frames
//! (layout.rs). What it can't move is a TODO above the node.

use serde_json::{json, Value};

use crate::check::Source;
use crate::migrate::packs::{Done, Moving};
use crate::migrate::rir::Asked;

/// The version of core the release before had, and this one's.
const FROM: u32 = 2;
const TO: u32 = 3;

/// Every file moved by core's migration; a pack's `uses core@2` becomes `uses core@3`.
pub fn step(v: &mut Value, asked: &mut Asked) -> Result<(), Vec<String>> {
    super::layout::moved(v, asked);
    let base = crate::check::compile_core(&crate::live::core());
    let sources: Vec<Source> = crate::live::core().into_iter().chain(crate::live::CORE_HISTORY.iter().map(|(p, t)| Source { path: p.to_string(), text: t.to_string() })).collect();
    let Some(core) = crate::migrate::packs_of(&sources).into_iter().find(|p| p.name == "core") else { return Ok(()) };
    if !core.steps.contains_key(&FROM) {
        return Ok(());
    }
    // what can't be moved is said, in the pipeline always: a TODO above it
    let todo = crate::migrate::step::TODO.swap(true, std::sync::atomic::Ordering::Relaxed);
    let mut refused = Vec::new();
    for f in v["files"].as_array_mut().into_iter().flatten() {
        let path = f["path"].as_str().unwrap_or("").to_string();
        let m = Moving::new(&base, &[], &core, FROM, &path, "");
        let mut done = Done::default();
        m.run(f, &mut done);
        refused.extend(done.refused.iter().map(|r| format!("{}: {}", path, without_line(r))));
        // each TODO is above its place in the file, and said once
        for t in done.todos.iter().map(|t| format!("{}: {}", path, without_line(t))) {
            if !asked.todos.contains(&t) {
                asked.todos.push(t);
            }
        }
        for d in f.get_mut("declarations").and_then(Value::as_array_mut).into_iter().flatten() {
            for u in d.pointer_mut("/pack/uses").and_then(Value::as_array_mut).into_iter().flatten() {
                if u["name"] == "core" && u["version"] == FROM {
                    u["version"] = json!(TO);
                }
            }
        }
    }
    crate::migrate::step::TODO.store(todo, std::sync::atomic::Ordering::Relaxed);
    // a name brought in that the tree has for something of its own
    super::names::imported(v);
    if refused.is_empty() {
        Ok(())
    } else {
        Err(refused)
    }
}

/// A finding without the `line N: ` the engine puts first: the step has no text to count lines in,
/// and the TODO is at the node.
fn without_line(s: &str) -> &str {
    s.strip_prefix("line ").and_then(|r| r.split_once(": ")).map_or(s, |(_, w)| w)
}
