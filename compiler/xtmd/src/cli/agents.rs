//! `xtmd agents`: tells the coding agents that work in a folder that it has Extended Mark, and what to run. What they
//! need to know stays in the tool (`xtmd guide`, `xtmd show`, `xtmd check`), so these files are never behind a release.

use std::path::Path;

const BEGIN: &str = "<!-- xtmd agents: written by `xtmd agents`, which rewrites what is between these lines -->";
const END: &str = "<!-- /xtmd agents -->";

const SNIPPET: &str = "## Extended Mark (.xtmd, .xtmdpack)

Pages here are written in Extended Mark: Markdown with typed widgets, checked by a compiler.

- Before you write or change one, run `xtmd guide`: the language on a few pages. Don't go by a language it looks like.
- `xtmd show` lists the blocks there are, and `xtmd show card` prints one with its inputs and an example.
- After every change run `xtmd check <file>`, and correct what it says until it is `clean`. It also refuses a layout that
  would break on a phone, so nothing has to be previewed for that. Then run `xtmd fmt <file>`.
- Blocks work out their own spacing: don't set `gap`, `pad` or widths unless asked to.";

const SKILL: &str = "---
name: xtmd
description: Write or change an Extended Mark page or pack (.xtmd, .xtmdpack): Markdown with typed widgets such as cards, forms, tiles and buttons. Use it whenever a file with one of these endings is made, edited or fails to compile.
---

# Extended Mark

1. Run `xtmd guide` and read all of it. It is short, and the language is not one you know: don't go by one it looks like.
2. Run `xtmd show` for the blocks there are, with the packs of this folder, and `xtmd show <name>` for one's inputs and an example.
3. Write the whole page in one go.
4. Run `xtmd check <file>`. Each error has a line, a code and what to write instead. Correct all of them, and check again until
   it says `clean`. What stands after that, such as `needs core.draw`, asks nothing of you.
5. Run `xtmd fmt <file>`.
6. Read the page once more against what was asked: every fact is there, and every button does what it should.

Without `xtmd` on the path, `npx extended-mark` runs the same command.
";

/// The files, by their paths in the folder, and what each is to hold.
pub(crate) fn files(root: &Path) -> Vec<(&'static str, String)> {
    let block = format!("{}\n{}\n{}\n", BEGIN, SNIPPET, END);
    let agents = match std::fs::read_to_string(root.join("AGENTS.md")) {
        Ok(old) => match (old.find(BEGIN), old.find(END)) {
            (Some(a), Some(b)) if a < b => format!("{}{}{}", &old[..a], block, old[b + END.len()..].trim_start_matches('\n')),
            _ if old.trim().is_empty() => block,
            _ => format!("{}\n\n{}", old.trim_end(), block),
        },
        Err(_) => block,
    };
    vec![("AGENTS.md", agents), (".agents/skills/xtmd/SKILL.md", SKILL.to_string()), (".claude/skills/xtmd/SKILL.md", SKILL.to_string())]
}
