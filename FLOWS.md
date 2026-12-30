# Flows: the plan for 0.4.2

**Status, 30 December 2026: a plan, nothing built.** Absolutes are on hold, by Mujtaba's word; what was planned for them is at
the end. This file is all you need besides the repository. `docs/specs` says what the language can do today.

## The idea

The author says **what is connected to what**. The host draws it, however it likes.

```
@flow(label = "How a post is published", boxes = [
    flow_box { id = "draft", name = "Write a draft" },
    flow_box { id = "check", name = "Check it" },
    flow_box { id = "out", name = "Publish" },
], links = [
    flow_link { from = "draft", to = "check" },
    flow_link { from = "check", to = "out", label = "passes" },
    flow_link { from = "check", to = "draft", label = "send back" },
]);
```

No positions, sizes, spacing or arrows. A sketch, but one that was tried: see "What was tried".

**This replaces the first version of this plan,** in which the compiler laid flows out with frames and proved the result.
A flow is a picture whose best form depends on who shows it: a list on a watch, steps on a phone, a map one can move
around on a desktop. So Extended Mark holds the meaning, and drawing is the host's.

## What a host has to supply: one widget

A host supplies **`core/flow`, and nothing else**. Boxes, links and groups are data inside it, not widgets of their own.

| | What it is | Must a host use it? |
|---|---|---|
| `label` | What the flow shows, in words | Yes, for screen readers |
| `boxes` | `id`, `name`, and if wanted `note` and `group` | Yes |
| `links` | `from`, `to`, and if wanted `label` and `dash` | Yes |
| `groups` | `id`, `name` | May ignore it |
| `arrange` | `STEPS`, in order, or `MAP`, a network. A wish, not an order | May ignore it |
| `pick(id)` | An event: the reader pressed a box | Only if it can be pressed |
| `chosen` | The box that stands out; the page can set it | May ignore it |

**The least work, in three sizes:**

1. **None.** A host that supplies nothing shows the flow's Markdown: its boxes, then each link in words. Every flow has
   this already, as every extern widget does.
2. **One widget of its own.** It gets plain data and draws with what it has: React Flow, a canvas, a native view. That is
   one component in `components` for a framework, `widgets` on the plain web, `XtmdPage::widget` in egui, the registry on Android.
3. **Ours.** Our widget sets draw `core/flow`, so whoever uses them does nothing.

**A box holds text, not other widgets.** If it could hold any widget, every host would have to place live widgets inside its
drawing, and one that paints on a canvas couldn't. What a box is about in detail goes beside the flow, shown on `pick`.

## What the compiler checks, and what it can't

| Checked when compiling | The host's to keep |
|---|---|
| Each link joins two boxes there are | No arrow runs through a box |
| No two boxes have the same `id` | Names can be read |
| Each `group` a box names is there | It fits from 320 wide |
| The room the flow gets is at least its smallest usable width | It works with a keyboard and a screen reader |

**This is a change to the promise of FRAMES.md.** "A layout that would break doesn't compile" can't hold inside a drawing the
compiler never sees. It holds for the room around the flow. Inside, *our* drawing is proven by a trial, and other hosts
get a list to check theirs against.

## WebAssembly

**Can today's hosts run it? Yes, and most won't need to.** WebAssembly is only one way to run a layout engine.
What decides is where the page is made:

| Where | How the layout runs | WebAssembly for the reader? |
|---|---|---|
| Pages built ahead | When the page is built. The places are written into it, once for wide and once for narrow | **No, and no script** |
| egui, Android | The same Rust code, compiled into the app, as the runtime is today | **No** |
| A live document, compiled where it is read | The browser already runs our compiler as WebAssembly | Already there |
| React and the rest, with a page built to IR | A small module, fetched only when a page has a flow | Yes |

So one engine in Rust serves all of them. Facts to plan with:

- Our compiler's module is 6.2 MB (1.7 MB compressed) and runs in browsers today. The reference's layout engine is 0.39 MB
  (0.15 MB compressed) and asks nothing of the browser.
- A site with a strict content security policy has to allow `'wasm-unsafe-eval'`, and `worker-src` for a worker.
- **Where it can't run**, the flow is shown as its Markdown. Nothing is lost but the picture.
- Large maps take time whatever they run on: in the reference's own figures 95 boxes took 0.6 s and 220 dense ones 15 s.
  So the layout runs in a worker, and places once found are kept.

## What we take from the reference

Mujtaba's reference (`link-graph-rust-reference.zip`, in the workspace chat of 30 December 2026) draws large maps: boxes in
soft hexagons, links between groups bundled into highways. It is an inspiration, not a source: its code is not copied.

| Take | Leave |
|---|---|
| The page gives boxes, links and groups; the engine does the rest | Hexagons, doors and highways as the only look: that is one host's choice |
| The engine says what was pressed, the page decides what it means | Reading marks and learning paths: its product's own |
| The same input always gives the same picture | |
| `keep`: what was placed stays where it is when boxes are added | |
| Names are measured by the page, places worked out by the engine | |
| A list of buttons beside the canvas, for the keyboard and screen readers | |

## What was tried

On 30 December 2026, with the released 0.4.1 and a throwaway pack, nothing of it kept:

- A `flow` as one `extern widget` with records for boxes and links **compiles today**. No new syntax, no change to the compiler
  or to the IR.
- A link to a box that isn't there is a compile error, by a `require` in the declaration.
- Its Markdown comes from its declaration, and the runtime hands a host the boxes and links as plain data.

So the language side is small. The work is in the contract, and in our own drawing.

## Start here

1. `CLAUDE.md`: the ground rules. `.index/00-OVERVIEW.txt` and `.index/20-TASKS.txt` ("add or change an extern widget of core").
2. `docs/guides/host.xtmd` and page 6 of the spec: how a host supplies a widget.
3. `.knowledge/drawing/host-components.txt` and `.knowledge/runtime/layout.txt`.
4. `examples/graphs`: a graph on a `plane`, where the author still places each node. A flow takes its place.
5. [tools/frames/README.md](tools/frames/README.md): how a drawing is held against a real browser. The trial below copies its method.

`.knowledge/testing/run-all.txt` has the commands for building and testing, `.knowledge/building/traps.txt` what goes wrong.
Work goes to `staging` by merge request.

## The steps

Each ends in something to look at, as its own merge request.

### Step 1. The contract

Page 5 of the spec gets `flow` and its three records: every input, what a host may ignore, what the Markdown says. Settle here:
two links between the same boxes, a link from a box to itself, a box with no link, boxes made by a loop.
Then the list a host checks its own drawing against, in `docs/guides/host.xtmd`.

*Prove it before it goes into core:* draw the same three pages (4 boxes, 30, 100) with two hosts that share nothing, one of
plain HTML and one on an existing graph library. *Done when* both work from the contract alone, and what they had
to guess is written into it.

### Step 2. Into core

`core/layout.xtmdpack` and `core/pack.xtmdpack`. It only adds, so core stays `core@3`. The checks are `require`s in the
declaration, each with a case in `checks/cases`. Until step 4 our widget sets don't supply it, so it shows its Markdown.

*Done when* a host can supply its own on the web, in each framework, in egui and on Android, with a test in each.

### Step 3. Our engine

A Rust crate beside `runtime/planes`: boxes with their measured sizes and links in, places and lines out. No drawing in it.
`STEPS` first: ranks from the links, across on a wide page and down on a narrow one, links that go back drawn around
the side.

The trial, as in `tools/frames`: at least 3,000 random flows from 320 to 1920 wide in a real browser, and nothing of ours
where an arrow runs through a box, a name is cut or something overlaps. It also gives the size up to which `STEPS` can
be read. *If it can't get there*, stop and decide with Mujtaba.

### Step 4. Our drawings

- **Web**, in `widgets/web`: SVG in the page's own colours, with a button for each box, so the keyboard works.
- **Built pages**, in `engines/web`: laid out while building, with no script unless a box can be pressed.
- **egui** and **Android**, on the same crate, held to the same places by shared cases in `checks/flows`.
- The WebAssembly module goes into `@extended-mark/widgets`. A package of its own would need its first publish by hand.

New folders go into `tools/ci/parts.mjs`, or their tests fail in CI: each job deletes what isn't listed.

### Step 5. Show and release

A guide, a flow in what `xtmd guide` tells agents, and `examples/graphs` moved over. On the site, one page drawn by two hosts,
ours and another library, as Home does with Material UI. The site is `extended-mark/extended-mark.github.io` and builds from the
published packages, so that comes after the release.

### Later: `MAP`

Large networks, with groups, zooming, a worker and kept places. Until then a host that needs them supplies its own widget,
which the contract allows from step 2 on. Without one, `MAP` is drawn as `STEPS` up to its limit, and as Markdown above it.

## To decide

| | Recommended | Else |
|---|---|---|
| 1. What may a box hold? | Text only: any host can draw it | Any widget: richer, and much more for each host to do |
| 2. Does 0.4.2 draw large maps itself? | No, `STEPS` only. Hosts can bring their own from the start | Yes: 0.4.2 waits for the largest piece of work here |

Settled before and still so: on a narrow page our drawing runs downwards; links may go back; `flow` is no reserved word.

## Releasing 0.4.2

`tools/release/README.md` has the whole list. What to know beforehand:

- **The step from 0.4.0 makes way for one from 0.4.1.** The repository holds one older front end. `node tools/release/previous.mjs
  v0.4.1` replaces 0.4.0's, `readers::PREVIOUS` becomes 0.4.1, and 0.4.0's step goes, with `compiler/xtmd/tests/migrate_040.rs` and what
  `migrate_previous.rs` expects of it. Trees from 0.4.0 go through 0.4.1's xtmd first (`tools/migrate/chain.py`).
- **The files to test the step on go into `checks/migrate-0.4`, in place of 0.4.0's.** The release check looks for that name, made
  of the first two numbers, and can't tell whose files are in it: it passes with 0.4.0's still there.
- **`main` takes a merge request only from `staging` itself**, and merging it publishes. Only with Mujtaba's word.
- **After a failed publish**, use "Re-run failed jobs", never "Re-run all jobs".
- **The site** raises itself to a new release within about an hour. 0.4.2 is the first time for real: watch it.

## On hold: absolutes

The one place where an author would write exact positions, such as a seat map, taking over from `plane` and `spot`. What was
agreed: things overlap only where the author says so, `absolute` is no reserved word, and it is a release of its own. Before
picking it up, ask whether it should go the way of flows, as a widget the host draws. `plane` and `spot` stay as they are.

## Smaller things left over

- **A form's labels beside their fields** on wide pages, and **a block of tabs**: meant for 0.4.2 if there is room.
- **A server that lets AI tools call xtmd** (MCP). `llms.txt` was considered and turned down.
- **Text at 200% on a phone**: the frames' check holds from 640 wide, not from 320.
