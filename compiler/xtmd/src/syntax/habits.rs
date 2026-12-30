//! What a writer who comes from another language writes by habit, and what Extended Mark has instead. Who writes a
//! page with only the compiler to learn from, an agent above all, needs the thing to write, not only what is wrong.
//! Which of them come up is measured (tools/score).

/// Another word for a name that is a keyword.
pub(crate) fn instead_of_keyword(word: &str) -> Option<&'static str> {
    Some(match word {
        "step" => "stage",
        "type" => "kind",
        "record" => "entry",
        "token" => "key",
        "slot" => "place",
        "view" => "shown",
        "event" => "happening",
        "only" => "just",
        "any" => "some_of",
        "match" => "game",
        "from" => "start",
        "in" => "inside",
        _ => return None,
    })
}

/// A name of another language's, in capitals and small letters, as Extended Mark has it: `onClick` is `click`.
/// Any other is the same words with `_` between them.
pub(crate) fn small_name(word: &str) -> String {
    let known = match word {
        "onClick" | "onPress" => "click",
        "onChange" | "onInput" => "change",
        "className" | "backgroundColor" => "tone",
        "toUpperCase" => "upper",
        "toLowerCase" => "lower",
        "startsWith" => "starts",
        "endsWith" => "ends",
        "replaceAll" => "replace",
        "indexOf" | "findIndex" => "position",
        "toFixed" | "toString" => "fmt",
        _ => "",
    };
    if !known.is_empty() {
        return known.to_string();
    }
    let mut out = String::new();
    let mut before = '_';
    for c in word.chars() {
        if c.is_ascii_uppercase() && (before.is_ascii_lowercase() || before.is_ascii_digit()) {
            out.push('_');
        }
        out.push(c.to_ascii_lowercase());
        before = c;
    }
    out
}

/// What a name that isn't there is called here: the names to look for, the likeliest first.
pub(crate) fn other_names(word: &str) -> &'static [&'static str] {
    match word {
        // widgets
        "button" | "btn" | "checkbox" | "switch" | "toggle" | "radio" | "tab" => &["press"],
        "input" | "textfield" | "text_field" | "textarea" | "textbox" => &["field"],
        "text" | "span" | "p" => &["label"],
        "row" | "column" | "col" | "stack" | "grid" | "flex" | "div" | "box" | "hstack" | "vstack" | "container" => &["frame"],
        "progress" | "progress_bar" => &["bar", "meter"],
        "list" | "rows" => &["items"],
        "stat" | "metric" | "kpi" => &["tile"],
        "stats" | "metrics" => &["tiles"],
        "tag" | "chip" | "pill" | "status" => &["badge"],
        "accordion" | "details" | "collapse" | "disclosure" => &["fold"],
        "callout" | "alert" | "panel" | "notice" => &["card"],
        "img" | "picture" => &["image"],
        "tabs" | "buttons" => &["actions"],
        // inputs and events
        "color" | "colour" | "variant" | "class" | "style" => &["tone"],
        "text_size" | "font_size" => &["size"],
        "onclick" | "on_click" | "press" | "action" => &["click"],
        "content" | "title" | "name" | "caption" => &["label", "value", "title"],
        "checked" | "active" | "chosen" => &["selected"],
        "subtitle" | "description" => &["note"],
        "min" | "max" => &["range", "max"],
        // fns and fields
        "length" | "size" | "count" => &["len"],
        "push" | "append" | "insert" => &["add"],
        "includes" | "contains" => &["has"],
        "to_upper" | "uppercase" => &["upper"],
        "to_lower" | "lowercase" => &["lower"],
        "every" => &["all"],
        "index_of" => &["position"],
        "strip" => &["trim"],
        "to_string" | "format" | "to_fixed" => &["fmt"],
        "sort" => &["sorted"],
        "reverse" => &["reversed"],
        "substring" | "substr" => &["slice"],
        "filter_map" => &["filter"],
        // cases
        "GREEN" | "SUCCESS" => &["OK"],
        "RED" | "ERROR" | "DANGER" => &["BAD"],
        "YELLOW" | "ORANGE" | "WARNING" => &["WARN"],
        "BLUE" | "INFORMATION" => &["INFO"],
        "PRIMARY" => &["ACCENT"],
        "GRAY" | "GREY" | "SECONDARY" => &["MUTED"],
        "ROW" | "HORIZONTAL" => &["ACROSS"],
        "COLUMN" | "VERTICAL" => &["DOWN"],
        "CHECKBOX" => &["CHECK"],
        "TOGGLE" => &["SWITCH"],
        "RADIO" => &["OPTION"],
        "WARNING_SIGN" | "EXCLAMATION" => &["ALERT"],
        "CLOSE" | "X" => &["CROSS"],
        "DELETE" | "REMOVE" => &["TRASH"],
        "ADD" => &["PLUS"],
        "PERSON" => &["USER"],
        "BASKET" => &["CART"],
        _ => &[],
    }
}

/// What to write in place of what stands at `at`, where the reader expected something else.
pub(crate) fn instead(src: &str, at: usize) -> Option<&'static str> {
    let (before, here) = src.split_at(at);
    let last = before.trim_end();
    let next = |s: &str| here.starts_with(s);
    let line = before.rsplit('\n').next().unwrap_or("");
    Some(if next("=>") || (last.ends_with('=') && next(">")) || (last.ends_with('(') && next(") =>")) {
        "a fn is written `fn(x) { return x; }`"
    } else if last.ends_with("==") && next("=") {
        "two values are compared with `==`"
    } else if ["+", "-", "*", "/"].iter().any(|o| last.ends_with(o)) && next("=") {
        "a value is changed as a whole, `n = n + 1;`"
    } else if last.ends_with('+') && next("+") || last.ends_with('-') && next("-") && here[1..].trim_start().starts_with(';') {
        "a value is changed as a whole, `n = n + 1;`"
    } else if last.ends_with('?') && next("?") {
        "a value that may not be there says what then with `.or(…)`"
    } else if last.ends_with('&') || next("&") {
        "both is `&&`"
    } else if next(":") && last.ends_with(|c: char| c.is_ascii_alphanumeric()) && line.contains('{') {
        "a record's fields are set with `=`, `item { name = \"Tea\" }`"
    } else if next("=") && !next("==") && line.contains("if (") {
        "two values are compared with `==`"
    } else if next("=") && line.contains("= $state.") {
        "what happens on a click is a fn, `click = fn() { $state.n = 1; }`"
    } else {
        return None;
    })
}
