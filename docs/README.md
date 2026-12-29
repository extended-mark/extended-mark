# Extended Mark's docs

Extended Mark is Markdown with typed widgets, checked before anybody reads it. Start with one of these.

[**Get started**](<guides/start.md>): From installing it to a page in your app.

[**Overview**](<specs/01-overview.md>): The rules, the words, and how a document is read.

[**Standard library**](<specs/05-standard-library.md>): Every widget, type and function that comes with it.

## The language

| Page | What it covers |
| --- | --- |
| [Overview](<specs/01-overview.md>) | The rules, the words, the two kinds of file, and how a document is read |
| [Values and types](<specs/02-values-and-types.md>) | Records, enums, constants and `mut`, optional values, numbers, contracts and proofs, and what a fn may change |
| [Widgets](<specs/03-widgets.md>) | Declaring and calling widgets, slots, events, views, loops and where variables live |
| [Interfaces](<specs/04-interfaces.md>) | Structural interfaces, the standard ones, literals for your own types, and generics |
| [Standard library](<specs/05-standard-library.md>) | What is built in, and all of `core`: types, text, dates, maths, Markdown, tokens and widgets |
| [Hosts, packs and implementers](<specs/06-hosts-packs-implementers.md>) | Packs and imports, tokens, talking to the host, levels, failures and limits |
| [Examples](<specs/07-examples.md>) | Whole widgets and a whole document |
| [Open questions](<specs/08-open-questions.md>) | What this version decided, and what was left for later |
| [Grammar](<specs/09-grammar.md>) | The grammar of files, documents and prose |

## Guides

- [Get started](<guides/start.md>): installing it, a first page, and that page in your app.
- [Writing a host](<guides/host.md>): drawing a page with code of your own, from its tree.
- [Writing a runtime](<guides/runtime.md>): running the IR on another platform.
- [Writing an engine](<guides/engine.md>): building pages into files ahead of time.
- [Moving a tree to a new release](<guides/migration.md>): `xtmd migrate`, and a release's step.

<!-- Made from README.xtmd by tools/docs/md.mjs. Change that file, not this one. -->
