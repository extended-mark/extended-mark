# Flows: the plan

**Status, 31 December 2026: a plan, on hold by Mujtaba's word; nothing built.** 0.4.2 went to the migration's fixes, so flows
go into a later release. Absolutes are on hold, by Mujtaba's word; what was planned for them is at
the end. This file is all you need besides the repository. `docs/specs` says what the language can do today.

## The idea

The author says **what is connected to what**. What stands in a node is ordinary Extended Mark: text, a card, a meter, a
button, a frame, a widget of their own.

```
@flow(label = "How a post is published") {
    @node(id = "draft") {
        @card {
            @label(value = "Write a draft", weight = weight.BOLD);
            @meter(label = "Done", value = 40);
        }
    }
    @node(id = "check") { @label(value = "Check it"); }
    @arrow(from = "draft", to = "check", label = "ready");
    @arrow(from = "check", to = "draft", label = "send back");
}
```

No positions, sizes or spacing. A sketch, but one that was tried: see "What was tried".

## Who does what

**Extended Mark works out where things go. The host draws them, with whatever it draws everything else with.**

1. The host draws each node as it draws any widget: a card is its own card, a button its own button.
2. It tells how big each came out.
3. Extended Mark's layout engine takes those sizes and the arrows, and gives back numbers: a place for each node, and the
   points each arrow runs through.
4. The host puts each node at its place and draws the lines, in its own style.

This isn't new here. A `plane` works so today, on the web, in egui and on Android: `widgets/web/src/planes.ts` and
`runtime/planes` measure live widgets, and `runtime/*/src/layout.*` places them.

**What a host has to supply: one widget, `core/flow`.** Nodes and arrows arrive inside it, already worked out. It has to
put children at given places and draw lines through given points. That is all, and there are three ways:

| | The host does | It gets |
|---|---|---|
| Uses our packages | Nothing. Its own cards and buttons are used in the nodes | Our lines, its components |
| Draws `core/flow` itself | Places children, draws lines | Its own look, our places |
| Brings its own layout too | Everything, for example with a graph library | Freedom, without our promise |

A host that supplies nothing shows the Markdown: what is in each node, then each arrow in words.

## What is promised

| | By whom |
|---|---|
| Each arrow joins two nodes there are, and no two nodes have the same `id` | The compiler |
| What is in a node fits, on a page from 320 wide | The compiler: the frames' check reaches into nodes |
| No node covers another, no arrow runs through a node | Our layout, proven by a trial in a real browser |
| The same, with a layout of the host's own | That host. The guide gives it a list to check against |

## WebAssembly, and widgets of the page

**Can a page use normal DOM components for cards and everything else, and WebAssembly for flows alone? Yes.** WebAssembly
can't draw the DOM, and it doesn't have to: it never draws. Sizes go in as numbers, places come out as numbers. The nodes
stay ordinary elements of the page, so they keep their styles, focus, typing, selection and screen readers.

The reference draws the whole map on a canvas, which works because its boxes hold only a name. With widgets in the nodes
that way is closed, and this one is open.

| Where | How the layout runs | WebAssembly for the reader? |
|---|---|---|
| A page in the browser: plain web, React and the rest | A small module, fetched only when a page has a flow | Yes |
| A live document | The same, beside the compiler, which runs as WebAssembly already | Yes |
| A page built ahead | Sizes are known only at the reader's, so a page with a flow gets a small script and the module. Other pages stay without | Yes |
| egui, Android | The same Rust code, compiled into the app | No |

- **Until it has run, or where it can't**, the nodes stand one below another in the order written, with each arrow in words.
  Every widget in them still works.
- A node that changes its size, such as a picture that arrives or a text being typed, is laid out again. Nodes keep their
  order, so nothing jumps to another side.
- A site with a strict content security policy has to allow `'wasm-unsafe-eval'`.
- To plan with: our compiler's module is 6.2 MB (1.7 MB compressed) and runs in browsers today. The reference's engine is
  0.39 MB (0.15 MB compressed). It took 0.6 s for 95 boxes and 15 s for 220 dense ones, so a large map needs a worker.

## What we take from the reference

Mujtaba's reference (`link-graph-rust-reference.zip`, in the workspace chat of 30 December 2026) draws large maps: boxes in
soft hexagons, links between groups bundled into highways. It is an inspiration, not a source: its code is not copied.

| Take | Leave |
|---|---|
| The page gives boxes, links and groups; the engine does the rest | Hexagons, doors and highways as the only look: that is one host's choice |
| The engine says what was pressed, the page decides what it means | Reading marks and learning paths: its product's own |
| The same input always gives the same picture | |
| `keep`: what was placed stays where it is when boxes are added | |
| The page measures, the engine works out the places | A canvas for the whole map: nodes hold widgets here |

## What was tried

On 30 December 2026, with the released 0.4.1 and throwaway packs, nothing of them kept:

- **Nodes with any widgets in them compile today**, with `flow`, `node` and `arrow` as extern widgets. No change to the IR.
- **The frames' check reaches into a node**: one with twelve columns of buttons is refused as too wide for a phone.
- **A mistyped arrow is a compile error** by a `require`, when nodes and arrows stand in a slot each (`@slot nodes { … }`,
  `@slot arrows { … }`), as a `plane` has them.
- **Not yet in one block, as sketched above.** There the compiler can't tell a node from an arrow in a `require`, and the
  mistake got through to the running page. Closing that is a small change to the compiler, in step 2. If it turns out
  not to be small, the two slots are the way.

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

Page 5 of the spec gets `flow`, `node` and `arrow`: every input, what a host is given and gives back, what the Markdown says.
Settle here: two arrows between the same nodes, an arrow from a node to itself, a node with no arrow, nodes made by a loop, a
flow inside a node.
Then the list a host checks its own drawing against, in `docs/guides/host.xtmd`.

*Prove it before it goes into core:* draw the same three pages (4 nodes, 30, 100, with cards, fields and pictures in them) with two
hosts that share nothing, one of plain HTML and one in React with Material UI's cards. *Done when* both work from the contract alone, and what they had
to guess is written into it.

### Step 2. Into core

`core/layout.xtmdpack` and `core/pack.xtmdpack`. It only adds, so core stays `core@3`. Nodes and arrows in one block, and the checks,
each with a case in `checks/cases`. Until step 4 our widget sets don't supply it, so it shows its Markdown.

*Done when* a host can supply its own on the web, in each framework, in egui and on Android, with a test in each.

### Step 3. Our engine

A Rust crate beside `runtime/planes`: measured sizes and arrows in, places and points out. No drawing in it. Steps first: ranks from
the arrows, across on a wide page and down on a narrow one, arrows that go back drawn around the side.

The trial, as in `tools/frames`: at least 3,000 random flows from 320 to 1920 wide in a real browser, and nothing of ours
where an arrow runs through a node or something overlaps, also after a node has changed its size. It also gives the number of
nodes up to which steps can be read. *If it can't get there*, stop and decide with Mujtaba.

### Step 4. Our drawings

- **Web**, in `widgets/web`: the nodes are the page's own elements, the lines SVG behind them, in the page's colours.
- **Built pages**, in `engines/web`: the nodes are in the HTML, a small script places them.
- **egui** and **Android**, on the same crate, held to the same places by shared cases in `checks/flows`.
- The WebAssembly module goes into `@extended-mark/widgets`. A package of its own would need its first publish by hand.

New folders go into `tools/ci/parts.mjs`, or their tests fail in CI: each job deletes what isn't listed.

### Step 5. Show and release

A guide, a flow in what `xtmd guide` tells agents, and `examples/graphs` moved over. On the site, one page drawn by two hosts,
ours and another library, as Home does with Material UI. The site is `extended-mark/extended-mark.github.io` and builds from the
published packages, so that comes after the release.

### Later: large maps

Networks with groups, zooming, a worker and kept places, as in the reference. Until then a host can bring its own layout.

## To decide

| | Recommended | Else |
|---|---|---|
| Does the first release with flows draw large maps itself? | No, steps only. Hosts can bring their own from the start | Yes: it waits for the largest piece of work here |

**Decided by Mujtaba, 30 December 2026:** a node holds any widget or frame, not only text; nodes and arrows are written in the
flow's block, not as lists of records. Settled before and still so: on a narrow page our layout runs downwards; arrows may go
back; `flow` is no reserved word.

## Releasing them

`tools/release/README.md` has the whole list. What to know beforehand:

- **Trees from 0.4.0 or not.** 0.4.2 moves 0.4.0's trees itself, and takes 0.4.1's as they are (`readers::SAME`). If flows change
  nothing in the files there are, name 0.4.2 there too and keep the step. If they need a step of their own, `node
  tools/release/previous.mjs v0.4.2` replaces 0.4.0's front end, `readers::PREVIOUS` becomes 0.4.2, `SAME` is empty, and 0.4.0's step
  goes, with `compiler/xtmd/tests/migrate_040.rs`; trees from 0.4.0 then go through 0.4.2 (`tools/migrate/chain.py`).
- **The files a new step is tested on go into `checks/migrate-0.4`, in place of 0.4.0's.** The release check looks for that name, made
  of the first two numbers, and can't tell whose files are in it: it passes with 0.4.0's still there.
- **`main` takes a merge request only from `staging` itself**, and merging it publishes. Only with Mujtaba's word.
- **After a failed publish**, use "Re-run failed jobs", never "Re-run all jobs".
- **The site** raises itself to a new release within about an hour. Watch it the first times.

## On hold: absolutes

The one place where an author would write exact positions, such as a seat map, taking over from `plane` and `spot`. What was
agreed: things overlap only where the author says so, `absolute` is no reserved word, and it is a release of its own. Before
picking it up, ask whether it should go the way of flows, as a widget the host draws. `plane` and `spot` stay as they are.

## Smaller things left over

- **A form's labels beside their fields** on wide pages, and **a block of tabs**: if there is room.
- **A server that lets AI tools call xtmd** (MCP). `llms.txt` was considered and turned down.
- **Text at 200% on a phone**: the frames' check holds from 640 wide, not from 320.
