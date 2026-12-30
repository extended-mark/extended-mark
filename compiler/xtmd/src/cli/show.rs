//! What somebody who writes a page asks the tool instead of looking for documentation, an agent above all:
//! `xtmd guide`, the language on a few pages; `xtmd show card`, one name of core's or of a pack's, with its inputs and a
//! page that uses it.

use crate::check::Source;

include!(concat!(env!("OUT_DIR"), "/guide.rs"));

/// One thing a pack declares, as its source has it.
pub(crate) struct Shown {
    pub name: String,
    pub kind: &'static str,
    pub about: String,
    /// Its inputs, slots and events, or its cases: what a caller needs, with the comments that say what each is for.
    pub text: String,
}

const KINDS: &[&str] = &["extern widget interface", "extern widget", "widget", "enum", "token", "record", "interface", "frame"];

/// What a file in the canonical layout declares.
fn declared(text: &str) -> Vec<Shown> {
    let lines: Vec<&str> = text.lines().collect();
    let mut out = Vec::new();
    for (k, line) in lines.iter().enumerate() {
        let Some((kind, rest)) = KINDS.iter().find_map(|kind| Some((*kind, line.strip_prefix(kind)?.strip_prefix(' ')?))) else { continue };
        let name: String = rest.chars().take_while(|c| c.is_ascii_alphanumeric() || *c == '_').collect();
        if name.is_empty() {
            continue;
        }
        let first = (0..k).rev().take_while(|j| lines[*j].starts_with("//")).last().unwrap_or(k);
        let docs = &lines[first..k];
        let end = (k..lines.len()).find(|j| lines[*j].ends_with('}') && !lines[*j].starts_with(' ')).unwrap_or(k);
        let body = &lines[k..=end];
        let mut said: Vec<String> = docs.iter().map(|l| l.to_string()).collect();
        if kind.ends_with("widget") || kind == "frame" {
            // the inputs, then only what a caller fills or hears: not how it is drawn
            let open = body.iter().position(|l| !l.starts_with(' ') && l.ends_with(['{', '}'])).unwrap_or(0);
            said.extend(body[..=open].iter().map(|l| l.to_string()));
            let mut comments: Vec<&str> = Vec::new();
            for l in &body[(open + 1).min(body.len())..] {
                let inner = l.strip_prefix("    ").unwrap_or("");
                if inner.starts_with("//") {
                    comments.push(l);
                    continue;
                }
                if ["slot ", "opt slot ", "event "].iter().any(|w| inner.starts_with(w)) {
                    said.extend(comments.iter().map(|c| c.to_string()));
                    said.push(l.to_string());
                }
                comments.clear();
            }
            if !body[open].ends_with('}') {
                said.push("}".into());
            }
        } else {
            said.extend(body.iter().map(|l| l.to_string()));
        }
        let about = docs.iter().find_map(|l| l.strip_prefix("//@about ")).unwrap_or("").to_string();
        out.push(Shown { name, kind, about, text: said.join("\n") });
    }
    out
}

/// The canonical text of a source, or the text itself when it doesn't read.
fn canonical(s: &Source) -> String {
    crate::syntax::format(&s.text, crate::syntax::Entry::Xtmd).unwrap_or_else(|_| s.text.clone())
}

/// Core's files a page's writer calls from, in the order they are listed.
const PAGE: &[(&str, &str)] = &[("widgets", "Blocks, which space themselves"), ("layout", "Layout, and widgets placed on a plane"), ("controls", "What goes into them"), ("blocks", "Markdown, as calls"), ("gfx", "Drawings")];

/// Core's and the packs' names, a line each: what says nothing of itself is a pack's own business.
pub(crate) fn list(packs: &[Source]) -> String {
    let core = crate::live::core();
    let mut out = String::from("xtmd show <name> prints one of these with its inputs and an example.\n");
    let mut part = |title: &str, all: Vec<Shown>| {
        let widgets: Vec<&Shown> = all.iter().filter(|d| (d.kind.ends_with("widget") || d.kind == "frame") && !d.about.is_empty()).collect();
        if widgets.is_empty() {
            return;
        }
        out.push_str(&format!("\n{}\n", title));
        for w in widgets {
            out.push_str(format!("  {:<22} {}", w.name, w.about).trim_end());
            out.push('\n');
        }
    };
    for (file, title) in PAGE {
        part(title, core.iter().filter(|s| s.path == format!("core/{}.xtmdpack", file)).flat_map(|s| declared(&s.text)).collect());
    }
    for p in packs {
        part(&p.path, declared(&canonical(p)));
    }
    let names: Vec<String> = core.iter().filter(|s| s.path.ends_with("/tokens.xtmdpack") || s.path.ends_with("/options.xtmdpack")).flat_map(|s| declared(&s.text)).map(|d| d.name).collect();
    out.push_str(&format!("\nNames for looks and choices\n  {}\n", names.join(" ")));
    out
}

/// One name, with a page that uses it when there is one; or what it may have meant.
pub(crate) fn one(name: &str, packs: &[Source]) -> Result<(Vec<Shown>, Option<&'static str>), String> {
    let name = name.trim_start_matches('@');
    let core = crate::live::core();
    let mut all: Vec<Shown> = packs.iter().flat_map(|p| declared(&canonical(p))).collect();
    let own = all.iter().any(|d| d.name == name);
    all.extend(core.iter().flat_map(|s| declared(&s.text)));
    let known: Vec<String> = all.iter().map(|d| d.name.clone()).collect();
    let found: Vec<Shown> = all.into_iter().filter(|d| d.name == name).collect();
    if found.is_empty() {
        let near = crate::syntax::habits::other_names(name).iter().copied().find(|n| known.iter().any(|k| k == n)).or_else(|| crate::check::closest(name, known.iter().map(String::as_str)));
        return Err(match near {
            Some(n) => format!("there is no `{}`: did you mean `{}`? xtmd show lists all there is", name, n),
            None => format!("there is no `{}`: xtmd show lists all there is", name),
        });
    }
    let example = if own { None } else { EACH.iter().find(|(n, _)| *n == name).map(|(_, t)| *t) };
    Ok((found, example))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_name_is_shown_with_what_a_caller_needs_and_not_how_it_is_drawn() {
        let (found, example) = one("@split", &[]).unwrap();
        assert_eq!(found.len(), 1);
        assert!(found[0].text.contains("slot main: view;") && found[0].text.contains("side_first"), "{}", found[0].text);
        assert!(!found[0].text.contains("@frame") && !found[0].text.contains("markdown"), "{}", found[0].text);
        assert!(example.unwrap().contains("@split"));
        // a widget over several lines, and names
        assert!(one("frame", &[]).unwrap().0[0].text.contains("columns: opt<int 1..12>"));
        assert!(one("glyph", &[]).unwrap().0[0].text.contains("CHECK"));
        assert_eq!(one("buton", &[]).err().unwrap(), "there is no `buton`: xtmd show lists all there is");
        assert!(one("button", &[]).err().unwrap().contains("did you mean `press`"));
    }

    #[test]
    fn every_block_has_an_example_and_every_example_is_of_something() {
        let blocks = declared(&crate::live::core().into_iter().find(|s| s.path == "core/widgets.xtmdpack").unwrap().text);
        assert!(blocks.len() >= 15);
        for b in blocks.iter().filter(|b| b.kind == "widget" && !b.about.is_empty() && b.name != "tile" && b.name != "entry") {
            assert!(EACH.iter().any(|(n, _)| *n == b.name), "{} has no example", b.name);
        }
        for (n, _) in EACH {
            assert!(one(n, &[]).is_ok(), "{} is nothing of core's", n);
        }
    }

    #[test]
    fn a_packs_own_names_come_first() {
        let kit = Source { path: "kit.xtmdpack".into(), text: "package kit;\n\n//@about Ours.\nwidget card(name: text) { view { @label(value = name); } }\n".into() };
        let (found, example) = one("card", std::slice::from_ref(&kit)).unwrap();
        assert!(found[0].text.starts_with("//@about Ours.\nwidget card(name: text) {"), "{}", found[0].text);
        assert!(example.is_none());
        assert!(list(&[kit]).contains("kit.xtmdpack\n  card                   Ours."));
    }
}
