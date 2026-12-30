//! A document that is still arriving, as an agent writes it: what of it can be read already. Its end may
//! be unfinished, and nothing else may be. Prose is read to its last word, with the marks around words
//! closed; a call is held back until it is whole; the blocks still open are ended; and a block that needs a
//! part that hasn't come is left out with the text after it, until it has.

/// A text to compile in place of one that isn't finished.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Cut {
    pub text: String,
    /// How many bytes of the unfinished text are in it.
    pub upto: usize,
}

/// What may begin a declaration: a text that starts so is definitions, up to its `@@@` line.
const DECLARES: &[&str] = &["import ", "let ", "record ", "enum ", "type ", "interface ", "fn ", "widget ", "frame ", "extern ", "token ", "tokens ", "pack ", "package ", "$state", "expose ", "//", "@@@", "---"];

/// Where the page's own text begins: under its `@@@` line, or at its start when it is only prose. None
/// while its definitions are still arriving.
fn page_at(text: &str) -> Option<usize> {
    let mut at = 0;
    for line in text.split_inclusive('\n') {
        at += line.len();
        if line.ends_with('\n') && line.trim_end() == "@@@" {
            return Some(at);
        }
    }
    let mut from = 0;
    if text.starts_with("---") {
        from = text.find("\n---\n")? + 5;
    }
    let first = text[from..].trim_start();
    // a first word that is only begun may become one of these
    let line = first.lines().next().unwrap_or("");
    let begun = !first.contains('\n') && DECLARES.iter().any(|d| d.starts_with(line));
    if first.is_empty() || begun || DECLARES.iter().any(|d| first.starts_with(d)) {
        return None;
    }
    Some(from)
}

/// A line of code without what its texts say and its comment: what brackets it opens and closes is left.
fn bare(line: &str) -> String {
    let c: Vec<char> = line.chars().collect();
    let (mut out, mut k) = (String::new(), 0);
    while k < c.len() {
        match c[k] {
            '"' => {
                out.push('"');
                k = after_text(&c, k + 1);
            }
            '/' if c.get(k + 1) == Some(&'/') => break,
            x => {
                out.push(x);
                k += 1;
            }
        }
    }
    out
}

/// Where a `"text"` that began before `k` ends, the holes in it and the texts in those passed over.
fn after_text(c: &[char], mut k: usize) -> usize {
    while k < c.len() {
        match c[k] {
            '"' => return k + 1,
            '\\' if c.get(k + 1) == Some(&'{') => {
                k += 2;
                let mut open = 1;
                while k < c.len() && open > 0 {
                    match c[k] {
                        '"' => k = after_text(c, k + 1) - 1,
                        '{' => open += 1,
                        '}' => open -= 1,
                        _ => {}
                    }
                    k += 1;
                }
            }
            '\\' => k += 2,
            _ => k += 1,
        }
    }
    k
}

/// The marker of a line that opens or closes a block of code: its fence, and what stands before it.
fn fence(line: &str) -> Option<&str> {
    let t = line.trim_start();
    let mark = t.chars().next().filter(|c| *c == '`' || *c == '~')?;
    let n = t.chars().take_while(|c| *c == mark).count();
    (n >= 3).then(|| &line[..line.len() - t.len() + n])
}

fn is_call(line: &str) -> bool {
    let mut c = line.trim_start().chars();
    match c.next() {
        Some('}') => true,
        Some('@') => c.next().is_some_and(|x| x.is_ascii_lowercase()),
        _ => false,
    }
}

/// A block that is open: where the line it begins with starts.
type Open = usize;

/// The texts to compile in place of `text`, the fullest first: the next is for when the one before
/// doesn't compile, and leaves out the innermost block that isn't finished. A mistake that is in all of them
/// is one in what is finished. None at all while only definitions have come.
pub fn cuts(text: &str) -> Vec<Cut> {
    let Some(from) = page_at(text) else { return Vec::new() };
    // what is kept: up to where, and the blocks open there
    let (mut kept, mut open_at_kept): (usize, Vec<Open>) = (from, Vec::new());
    let mut open: Vec<Open> = Vec::new();
    let mut depth = 0i32; // brackets of a call over several lines
    let mut began = from; // the statement that is being read
    let mut code: Option<(String, usize)> = None; // a block of code: its fence, and its lines so far
    let mut at = from;
    let mut last = "";
    for line in text[from..].split_inclusive('\n') {
        let start = at;
        if !line.ends_with('\n') {
            last = line;
            break;
        }
        at += line.len();
        if let Some((mark, lines)) = &mut code {
            if fence(line).is_some_and(|f| f.trim_start().starts_with(mark.trim_start())) && line.trim().chars().all(|c| mark.ends_with(c)) {
                code = None;
                (kept, open_at_kept) = (at, open.clone());
            } else {
                *lines += 1;
            }
            continue;
        }
        if depth == 0 {
            began = start;
            if let Some(f) = fence(line) {
                code = Some((f.to_string(), 0));
                continue;
            }
            if !is_call(line) {
                (kept, open_at_kept) = (at, open.clone());
                continue;
            }
        }
        let said = bare(line);
        // `} else {` goes on with the block it ends
        let ended = if depth == 0 && said.trim_start().starts_with('}') { open.pop() } else { None };
        for c in said.chars() {
            depth += match c {
                '(' | '[' => 1,
                ')' | ']' => -1,
                _ => 0,
            };
        }
        if depth > 0 {
            continue;
        }
        depth = 0;
        let said = said.trim_end();
        if said.ends_with('{') {
            open.push(ended.unwrap_or(began));
        }
        if said.ends_with([';', '{', '}']) {
            (kept, open_at_kept) = (at, open.clone());
        }
    }
    let whole = kept == at;
    let ends = |blocks: usize| "}\n".repeat(blocks);
    let cut = |upto: usize, tail: &str, blocks: usize, more: usize| Cut { text: format!("{}{}{}", &text[..upto], tail, ends(blocks)), upto: upto + more };
    let mut out = Vec::new();
    match &code {
        // a block of code is read line by line
        Some((mark, lines)) if *lines > 0 => out.push(cut(at, &format!("{}\n", mark), open.len(), 0)),
        None if whole && depth == 0 => {
            let words = prose(last);
            if !words.is_empty() && !table_begun(&text[from..at], last) {
                out.push(cut(at, &format!("{}\n", words), open.len(), words.trim_end_matches(['*', '`']).len().min(last.len())));
            }
        }
        _ => {}
    }
    // a table is one from its second line on: its head alone would be read as words
    let head = head_of_table(&text[from..kept]);
    if let Some(before) = head.filter(|_| code.is_none() && !text[from..kept].is_empty()) {
        out.clear();
        kept = from + before;
    }
    out.push(cut(kept, "", open_at_kept.len(), 0));
    for (n, start) in open_at_kept.iter().enumerate().rev() {
        out.push(cut(*start, "", n, 0));
    }
    // the last may be a page with nothing on it yet: a mistake in the definitions is told already
    out.dedup();
    out
}

/// Where the last lines of a text are the beginning of a table that has no line under its head yet: its start.
fn head_of_table(text: &str) -> Option<usize> {
    let mut at = text.len();
    let mut lines = Vec::new();
    for line in text.split_inclusive('\n').rev() {
        if !line.trim_start().starts_with('|') {
            break;
        }
        at -= line.len();
        lines.push(line);
    }
    (lines.len() == 1).then_some(at)
}

fn table_begun(before: &str, last: &str) -> bool {
    last.trim_start().starts_with('|') || head_of_table(before).is_some()
}

/// An unfinished line of prose as it can be read already: up to a hole, a link or a symbol that hasn't ended,
/// with the marks around words closed. Nothing of a line that may still turn out to be something else.
fn prose(line: &str) -> String {
    let inner = line.trim_start();
    let mut words = inner;
    for mark in ["###### ", "##### ", "#### ", "### ", "## ", "# ", "- [ ] ", "- [x] ", "- ", "* ", "+ ", "> "] {
        if let Some(rest) = inner.strip_prefix(mark) {
            words = rest;
            break;
        }
    }
    let digits = inner.chars().take_while(char::is_ascii_digit).count();
    if digits > 0 && inner[digits..].starts_with(". ") {
        words = &inner[digits + 2..];
    } else if digits == inner.trim_end().len() {
        return String::new(); // a number alone may be a list's
    }
    let bold = words.strip_prefix("**").is_some_and(|w| w.starts_with(|c: char| !c.is_whitespace() && c != '*'));
    if !bold && words.chars().next().is_none_or(|c| c.is_whitespace() || "@}|`~<#>*+-=_[!\\&$".contains(c)) {
        return String::new();
    }
    // up to the first thing that has begun and not ended
    let c: Vec<(usize, char)> = line.char_indices().collect();
    let (mut end, mut k) = (line.len(), 0);
    let to = |from: usize, close: char| c[from..].iter().position(|(_, x)| *x == close).map(|p| from + p + 1);
    while k < c.len() {
        let (i, x) = c[k];
        let next = c.get(k + 1).map(|n| n.1);
        let ends = match (x, next) {
            ('\\', None) => None,
            ('\\', Some('{')) => to(k + 2, '}'),
            ('\\', _) => Some(k + 2),
            ('`', _) => to(k + 1, '`').or(Some(c.len())),
            ('[', _) => to(k + 1, ']').and_then(|e| match c.get(e).map(|n| n.1) {
                Some('(') => to(e + 1, ')'),
                None => None,
                _ => Some(e),
            }),
            ('!', None) => Some(k + 1),
            ('!', Some('[')) => Some(k + 1),
            ('<', Some(n)) if n.is_ascii_alphabetic() || n == '/' => to(k + 1, '>'),
            ('<', None) => None,
            ('&', Some(n)) if n.is_ascii_alphabetic() || n == '#' => match c[k + 1..].iter().position(|(_, x)| !x.is_ascii_alphanumeric() && *x != '#') {
                Some(p) => Some(k + 1 + p),
                None => None,
            },
            ('$', Some(n)) if !n.is_whitespace() && !n.is_ascii_digit() => to(k + 1, '$'),
            _ => Some(k + 1),
        };
        match ends {
            Some(e) => k = e,
            None => {
                end = i;
                break;
            }
        }
    }
    let mut text = line[..end].trim_end().to_string();
    if text.matches('`').count() % 2 == 1 {
        text.push('`');
    }
    for mark in ["**", "~~"] {
        // a mark that has only just begun, or is half written, has nothing in it yet
        let one = &mark[..1];
        let bare = text.trim_end_matches(one).trim_end().len();
        let trailing = text.len() - bare;
        if trailing > 0 {
            let inside = text[..bare].matches(mark).count() % 2 == 1;
            text.truncate(bare);
            if inside {
                text.push_str(mark);
            }
        }
        if text.matches(mark).count() % 2 == 1 {
            text.push_str(mark);
        }
    }
    // one star or line: a word that leans
    let singles = text.replace("**", "").matches('*').count();
    if singles % 2 == 1 && !text.trim_start().starts_with("* ") {
        match text.ends_with("**") {
            true => text.insert(text.len() - 2, '*'),
            false => text.push('*'),
        }
    }
    let left = text.trim();
    if left.is_empty() || left.chars().all(|c| "#-+>*0123456789. ".contains(c)) {
        return String::new();
    }
    text
}

#[cfg(test)]
mod tests {
    use super::*;

    fn first(text: &str) -> String {
        cuts(text).into_iter().next().map(|c| c.text).unwrap_or_default()
    }

    #[test]
    fn definitions_wait_for_their_end() {
        for t in ["", "$st", "impo", "import kit;\n\n$state {\n", "let x: number = 1;\n@@", "import kit;\n@@@", "---\ntitle: A\n"] {
            assert_eq!(cuts(t), [], "{t:?}");
        }
        assert_eq!(first("import kit;\n@@@\n# Hi"), "import kit;\n@@@\n# Hi\n");
        assert_eq!(first("---\ntitle: A\n---\nHello wor"), "---\ntitle: A\n---\nHello wor\n");
    }

    #[test]
    fn prose_is_read_to_its_last_word_and_its_marks_are_closed() {
        for (line, read) in [
            ("Two trips are **pla", "Two trips are **pla**"),
            ("Two trips are **", "Two trips are"),
            ("Two trips **are** *", "Two trips **are**"),
            ("It is `co", "It is `co`"),
            ("See [the gui", "See"),
            ("See [the guide](https://exa", "See"),
            ("See [the guide](a.md) now", "See [the guide](a.md) now"),
            ("There are \\{len", "There are"),
            ("There are \\{len()} of", "There are \\{len()} of"),
            ("Tom &am", "Tom"),
            ("- a thing", "- a thing"),
            ("- ", ""),
            ("1", ""),
            ("1. first", "1. first"),
            ("## Tit", "## Tit"),
            ("##", ""),
            ("| a | b", ""),
            ("@pre", ""),
            ("It *leans", "It *leans*"),
            ("5 $ each", "5 $ each"),
            ("so $a^2", "so"),
        ] {
            assert_eq!(prose(line), read, "{line:?}");
        }
    }

    #[test]
    fn a_call_waits_until_it_is_whole_and_open_blocks_are_ended() {
        assert_eq!(first("@@@\n@card {\n    @label(value = \"a {\");\n    @press(\n        label = \"x\",\n"), "@@@\n@card {\n    @label(value = \"a {\");\n}\n");
        assert_eq!(first("@@@\n@if (x) {\n    A\n} else {\n    B"), "@@@\n@if (x) {\n    A\n} else {\n    B\n}\n");
        // the braces of a hole in a text aren't the page's
        assert_eq!(first("@@@\n@card {\n    @label(value = \"\\{a ? \"}\" : \"{\"}\");\nBye"), "@@@\n@card {\n    @label(value = \"\\{a ? \"}\" : \"{\"}\");\nBye\n}\n");
    }

    #[test]
    fn what_doesnt_compile_yet_is_left_out_from_the_inside() {
        let all: Vec<String> = cuts("@@@\nHi\n\n@section(title = \"A\") {\n    One.\n\n    @cards {\n").into_iter().map(|c| c.text).collect();
        assert_eq!(all, ["@@@\nHi\n\n@section(title = \"A\") {\n    One.\n\n    @cards {\n}\n}\n", "@@@\nHi\n\n@section(title = \"A\") {\n    One.\n\n}\n", "@@@\nHi\n\n"]);
    }

    #[test]
    fn code_is_read_line_by_line_and_a_table_from_its_second_line() {
        assert_eq!(first("Run:\n\n```sh\nnpm i\nnpm "), "Run:\n\n```sh\nnpm i\n```\n");
        assert_eq!(first("Run:\n\n```sh\n"), "Run:\n\n");
        assert_eq!(first("Hi\n\n| a | b |\n"), "Hi\n\n");
        assert_eq!(first("Hi\n\n| a | b |\n|---|---|\n| 1"), "Hi\n\n| a | b |\n|---|---|\n");
    }
}
