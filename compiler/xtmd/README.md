# xtmd

Extended Mark's command: it checks, formats and builds Extended Mark documents (`.xtmd`) and packs
(`.xtmdpack`), writes their Markdown, migrates them between versions and runs the language server.

## Install

```sh
cargo install xtmd            # this crate, built from source
npm i -g extended-mark        # the same command, a prebuilt binary for this machine; or npx extended-mark …

# no Node or Rust: the binary from the latest release, checked against its SHA256SUMS
curl -fsSL https://raw.githubusercontent.com/extended-mark/extended-mark/main/install.sh | sh     # Linux, macOS
irm https://raw.githubusercontent.com/extended-mark/extended-mark/main/install.ps1 | iex          # Windows (PowerShell)
```

The [releases](https://github.com/extended-mark/extended-mark/releases) have the binaries too.

## Use

```sh
xtmd check docs/              # every error and warning
xtmd fmt docs/                # the canonical layout, in place
xtmd compile page.xtmd        # the IR a page runs from
xtmd compile docs --out dist  # every document's, core compiled once
xtmd compile page.xtmd --rir  # the resolved IR, for tools: every name resolved, every comment kept
xtmd decompile page.rir.json  # a resolved IR (or an IR) written back as source
xtmd md page.xtmd             # the page as Markdown
xtmd export docs --out dist --engine ./web   # the files an engine makes: IR in, files out
xtmd migrate docs/            # a tree moved from the release before (its xtmd.toml says which), and
                              # documents brought up to the packs they use
xtmd compile page.xtmd --streaming   # a text still being written: only its unfinished end is forgiven
xtmd guide                    # the language on one page, for an agent (or anybody) who writes it
xtmd show card                # a block or a widget: its inputs, and a page that uses it
xtmd agents                   # tells a folder's coding agents about xtmd: AGENTS.md and a skill
xtmd lsp                      # the language server, for an editor
xtmd help <command>           # each command's flags and an example
```

## As a library

```rust
use xtmd::live::Compiler;

let compiler = Compiler::new(); // compiles core, the slow part
let built = compiler.build("page.xtmd", "# Hello\n", &[]);
assert!(built.ir.is_some());
```

`xtmd::live` is what a live document embeds: `Live` follows a text as it is edited, and keeps the last IR that
compiled while a draft has errors. A runtime, or an engine that is given IR, takes the crate with
`default-features = false`: the formats' types, the evaluator and the Markdown writer, with no compiler in it.

The language, its spec and what runs, draws and builds a page are at
[extended-mark/extended-mark](https://github.com/extended-mark/extended-mark).
