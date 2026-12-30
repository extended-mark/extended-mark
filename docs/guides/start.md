# Get started

Extended Mark is Markdown with typed widgets in it. The compiler, `xtmd`, checks a page before anybody reads it, and your own components draw it. This takes you from nothing to a page in your app.

## Install the compiler

**npm**: On any machine with Node. Or without installing it: npx extended-mark.

```sh
npm i -g extended-mark
```

**macOS, Linux**: The binary from the latest release, checked against its SHA256SUMS. It goes in \~/.local/bin.

```sh
curl -fsSL https://raw.githubusercontent.com/extended-mark/extended-mark/main/install.sh | sh
```

**Windows**: The same, in PowerShell. It goes in %LOCALAPPDATA%\\xtmd\\bin, which is added to your PATH.

```sh
irm https://raw.githubusercontent.com/extended-mark/extended-mark/main/install.ps1 | iex
```

**Rust**: Built from source.

```sh
cargo install xtmd
```

## Write a page

A page is its definitions, a line that holds only `@@@`, and Markdown with `@calls` in it. Save this as `party.xtmd`:

```markdown
$state {
    guests: number = 4;
}
@@@
# Dinner on Friday

We are **\{$state.guests}** at the table.

@press(label = "One more", click = fn() { $state.guests = $state.guests + 1; });
```

`$state` holds what the page remembers. `\{…}` puts a value in the text, and a button changes it.

## Check it

```sh
xtmd check party.xtmd
```

Each error says its line, what is wrong and often how to put it right. `xtmd fmt party.xtmd` writes the file in the one layout everybody's has. For an editor, `xtmd lsp` is the language server, and there is a VS Code extension.

To see what there is, `xtmd show` lists every block and widget, and `xtmd show card` prints one with a page that uses it.

## With a coding agent

```sh
xtmd agents
```

This tells the agents that work in your folder what to run: a part of `AGENTS.md`, and a skill. They read the language from `xtmd guide`, one short page that always fits the `xtmd` you have.

## Put it in your app

Compile the page to its IR, which is JSON, and give that to your framework's package. With React:

```sh
npm i @extended-mark/react
xtmd compile party.xtmd --out party.ir.json
```

```js
import { XtmdDoc } from "@extended-mark/react";
import ir from "./party.ir.json";

export default () => <XtmdDoc ir={ir} components={{ "core/press": MyButton }} />;
```

`components` names the widgets you draw yourself. What you leave out is drawn by Extended Mark. Vue, Svelte, Solid and Angular have a package each, and [the plain web](<../../renderers/dom>) has one too.

## Or build it ahead

A page can be finished HTML before anybody opens it:

```sh
xtmd export docs --out dist --engine web
```

These docs are made so: each is an `.xtmd` file, and [Writing an engine](<engine.md>) says what happens to it.

## Where next

- [Overview](<../specs/01-overview.md>): the rules and the words, in one page.
- [Examples](<../specs/07-examples.md>): whole widgets and a whole document.
- [The standard library](<../specs/05-standard-library.md>): every widget and type that comes with it.

<!-- Made from start.xtmd by tools/docs/md.mjs. Change that file, not this one. -->
