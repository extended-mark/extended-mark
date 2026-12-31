//! The release before's reader: its own front end (crate::previous, copied from its tag), which gives
//! each file's resolved IR and each document's Markdown as that release did, with its own core. A file
//! it finds an error in isn't read: a migration starts from a tree valid for the release it is written for.

use std::collections::BTreeMap;

use serde_json::{json, Value};

use crate::check::Source;
use crate::migrate::readers::{Read, Reader};
use crate::previous::check as old;

pub struct Previous {
    base: old::Checker,
}

impl Previous {
    pub fn new() -> Self {
        let core: Vec<old::Source> = crate::previous::core_files::SOURCES.iter().map(|(p, t)| old::Source { path: p.to_string(), text: t.to_string() }).collect();
        Previous { base: old::compile_core(&core) }
    }
}

impl Default for Previous {
    fn default() -> Self {
        Self::new()
    }
}

fn old_source(s: &Source) -> old::Source {
    old::Source { path: s.path.clone(), text: s.text.clone() }
}

impl Reader for Previous {
    fn release(&self) -> String {
        crate::previous::RELEASE.to_string()
    }

    fn read(&self, files: &[Source], packs: &[Source]) -> Result<Read, Vec<String>> {
        let own: Vec<&Source> = files.iter().filter(|f| !crate::migrate::is_doc(&f.path)).collect();
        let (mut all, mut markdown, mut errors, mut top) = (Vec::new(), BTreeMap::new(), Vec::new(), None);
        // every file's packs: each is compiled with those it uses
        let mut packs_read: Vec<Value> = Vec::new();
        for f in files {
            let doc = crate::migrate::is_doc(&f.path);
            let mut world: Vec<old::Source> = packs.iter().map(old_source).collect();
            world.extend(own.iter().filter(|p| p.path != f.path).map(|p| old_source(p)));
            let module = if doc { "doc" } else { "main" };
            let (c, r) = old::compile_rir(&self.base, &[world], &[old_source(f)], module);
            let said: Vec<String> = c.diagnostics.iter().filter(|d| d.diagnostic.is_error()).map(|d| format!("{}: {}", d.file, d.diagnostic.message)).collect();
            let Some(r) = r.filter(|_| said.is_empty()) else {
                errors.extend(if said.is_empty() { vec![format!("{}: {} gave no resolved IR", f.path, self.release())] } else { said });
                continue;
            };
            for file in r["files"].as_array().into_iter().flatten() {
                if file["path"] == f.path.as_str() && !all.iter().any(|x: &Value| x["path"] == file["path"]) {
                    all.push(file.clone());
                }
            }
            if doc {
                if let Some(mut m) = c.module {
                    crate::previous::lower::lower(&mut m);
                    match crate::previous::markdown::page(&m) {
                        Ok(b) => {
                            markdown.insert(f.path.clone(), crate::previous::markdown::write_page(m.front_matter.as_deref(), &b));
                        }
                        Err(e) => errors.push(format!("{}: {} can't write its Markdown: {}", f.path, self.release(), e.0)),
                    }
                }
            }
            for p in r["packs"].as_array().into_iter().flatten() {
                if !packs_read.contains(p) {
                    packs_read.push(p.clone());
                }
            }
            top.get_or_insert(r);
        }
        if !errors.is_empty() {
            return Err(errors);
        }
        let mut rir = top.unwrap_or_else(|| json!({ "rir": 2, "xtmd": self.release(), "packs": [] }));
        rir.as_object_mut().map(|o| o.remove("levels"));
        rir["packs"] = Value::Array(packs_read);
        rir["files"] = Value::Array(all);
        Ok(Read { release: self.release(), rir, markdown })
    }
}
