//! What a TODO in a resolved IR goes above, and view statements printed for a comment that keeps them.

use serde_json::Value;

/// Whether an item of the list `key` is one a TODO goes above: a statement, a declaration, a member, a
/// block of prose; never an expression, which a list of arguments or a list's items hold.
pub fn holds(key: &str, item: &Value) -> bool {
    const LISTS: &[&str] = &["declarations", "body", "else", "view", "prose", "markdown", "fields", "inputs", "slots", "events", "fns", "then"];
    // a declaration's span is in what it is: `{ "let": { …, "span" } }`
    let tagged = key == "declarations" && item.as_object().map_or(false, |o| o.len() == 1 && o.values().all(|x| x.get("span").is_some()));
    LISTS.contains(&key) && (item.get("span").is_some() || tagged) && item.get("comment").is_none() && (key != "fields" || item.get("id").is_some())
}

/// View statements printed as this release prints them, a line each, for a comment that keeps them.
pub fn printed(stmts: &[Value]) -> Vec<String> {
    let file = serde_json::json!({
        "path": "kept.xtmd",
        "kind": "document",
        "imports": [],
        "prose": [],
        "declarations": [{ "widget": { "id": "kept/kept", "inputs": [], "slots": [], "events": [], "view": stmts, "markdown": [], "span": [0, 0] } }],
    });
    let p = match crate::decompile::file(&file) {
        Ok(p) => p,
        Err(e) => return vec![format!("(it couldn't be printed: {})", e.join("; "))],
    };
    let lines: Vec<&str> = p.text.lines().collect();
    let Some(open) = lines.iter().position(|l| l.trim() == "view {") else { return Vec::new() };
    let depth = lines[open].len() - lines[open].trim_start().len();
    let close = lines.iter().skip(open + 1).position(|l| l.trim() == "}" && l.len() - l.trim_start().len() == depth).map_or(lines.len(), |k| open + 1 + k);
    lines[open + 1..close].iter().map(|l| l.get(depth + 4..).unwrap_or(l.trim_start()).to_string()).collect()
}
