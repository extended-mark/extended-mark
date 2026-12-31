//! What a step writes by name must be what the file means by it. A tree may have a `card` of its own, and in its
//! files that is what `card` says, not core's: where a step brought in a name of core's that the file has for something
//! else, the file imports core's under another, `import core.card as core_card;`, and decompile writes that one.

use std::collections::BTreeSet;

use serde_json::{json, Value};

/// The end of an id: `card` of `kit/card`.
fn last(id: &str) -> &str {
    id.rsplit('/').next().unwrap_or(id)
}

fn package(id: &str) -> &str {
    id.split('/').next().unwrap_or("").split('@').next().unwrap_or("")
}

/// The ids of a file's own declarations.
fn declared(f: &Value) -> Vec<&str> {
    f["declarations"].as_array().into_iter().flatten().filter_map(|d| d.as_object()?.values().find_map(|x| x["id"].as_str())).collect()
}

/// The names in a declaration that hold a view: `@card` places one of these, whatever widget has the name.
fn views(v: &Value, out: &mut BTreeSet<String>) {
    match v {
        Value::Object(o) => {
            let holds = |t: &Value| t["name"] == "core/view" || t["args"][0]["name"] == "core/view";
            if let Some(n) = v["name"].as_str() {
                if holds(&v["type"]) || holds(&v["over"]["type"]) {
                    out.insert(n.to_string());
                }
            }
            o.values().for_each(|x| views(x, out));
        }
        Value::Array(a) => a.iter().for_each(|x| views(x, out)),
        _ => {}
    }
}

/// Every file imports what it calls of core's by a name it has for something else, under one it hasn't.
pub fn imported(v: &mut Value) {
    let packs = v["packs"].clone();
    let provides = |pack: &str| -> Vec<String> {
        let of = packs.as_array().into_iter().flatten().filter(|p| p["name"] == pack);
        of.flat_map(|p| p["provides"].as_array().into_iter().flatten().filter_map(|n| n.as_str().map(String::from))).collect()
    };
    // what each package declares, over all its files; a document is one of its own
    let in_packages: Vec<(String, String)> =
        v["files"].as_array().into_iter().flatten().filter(|f| f["kind"] != "document").flat_map(declared).map(|id| (package(id).to_string(), last(id).to_string())).collect();
    for f in v["files"].as_array_mut().into_iter().flatten() {
        let mut taken: BTreeSet<String> = declared(f).into_iter().map(|id| last(id).to_string()).collect();
        if f["kind"] != "document" {
            let own: BTreeSet<String> = declared(f).into_iter().map(|id| package(id).to_string()).collect();
            taken.extend(in_packages.iter().filter(|(p, _)| own.contains(p)).map(|(_, n)| n.clone()));
            own.iter().for_each(|p| taken.extend(provides(p)));
        }
        let mut of_core = BTreeSet::new();
        for i in f["imports"].as_array().into_iter().flatten() {
            let pack = i["pack"].as_str().unwrap_or("");
            match (i["name"].as_str(), i["as"].as_str()) {
                (Some(n), _) if pack == "core" => {
                    of_core.insert(n.to_string());
                }
                (Some(n), a) => {
                    taken.insert(a.unwrap_or(n).to_string());
                }
                (None, _) => taken.extend(provides(pack)),
            }
        }
        let mut hidden = BTreeSet::new();
        for (whole, names) in crate::decompile::names_of(f) {
            let mut held = BTreeSet::new();
            views(whole, &mut held);
            let clash = |n: &&str| taken.contains(*n) || held.contains(*n);
            hidden.extend(names.iter().filter_map(|id| id.strip_prefix("core/")).filter(clash).map(String::from));
            taken.extend(held.into_iter().filter(|n| n.starts_with("core_")));
        }
        for n in hidden.difference(&of_core) {
            let mut other = format!("core_{n}");
            while taken.contains(&other) {
                other.push('_');
            }
            let Some(o) = f.as_object_mut() else { continue };
            let Some(list) = o.entry("imports").or_insert_with(|| json!([])).as_array_mut() else { continue };
            // after the imports there are: they are written in the order they stand in
            let span = list.last().map_or(json!([0, 0]), |i| i["span"].clone());
            list.push(json!({ "as": other, "name": n, "pack": "core", "span": span, "target": format!("core/{n}") }));
        }
    }
}
