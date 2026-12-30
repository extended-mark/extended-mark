# Flows and absolutes: the plan for what is left

**Status, 30 December 2026: approved, not started.** Mujtaba accepted the five decisions below "for now", so each can be
reopened by what a trial finds. This file is all you need besides the repository. Nothing here is in the language
yet; `docs/specs` says what is.

| Stage | Gives | Release | State |
|---|---|---|---|
| 1 to 4, frames | Blocks that space themselves, and a compile error when a layout would break on a phone | 0.4.1 | Released |
| **5a, flows** | Boxes joined by arrows, placed by Extended Mark | 0.4.2 | **Next: start at "Step 1"** |
| 5b, absolutes | Things at exact places, still checked | 0.4.3 | After 5a |

## Start here

**What Extended Mark is.** A typed language for widgets in Markdown documents. One compiler, in Rust, turns a document
into IR. A runtime runs the IR, and a renderer draws it: the web, egui, or Compose on Android. The standard library,
`core`, is itself written in Extended Mark.

**What this work is about.** The author shouldn't have to think about spacing or phones. They say what belongs
together, the language arranges it, and **a layout that would break doesn't compile**. Frames do this for things that
stand beside or below one another. Flows do it for things that are connected. Absolutes are the one place where
the author writes positions.

**Read, in this order:**

1. `CLAUDE.md`: the ground rules. The spec comes first, both runtimes behave the same, every rule has a case.
2. `.index/00-OVERVIEW.txt` and `.index/20-TASKS.txt`: where things are, and what is changed together.
3. [FRAMES.md](FRAMES.md), from "What broken means" on: the promise that flows inherit, and what stages 1 to 4 found.
4. `.knowledge/drawing/frames.txt` and `.knowledge/runtime/layout.txt`: how frames and planes are laid out today.
5. [tools/frames/README.md](tools/frames/README.md): the trial that proved frames. The one for flows copies its method.

**Build and test.** `.knowledge/testing/run-all.txt` has every command, `.knowledge/testing/run-one.txt` how to run one thing, and
`.knowledge/building/traps.txt` what goes wrong. To see that your machine is ready:

```bash
cargo build --release --manifest-path compiler/Cargo.toml -p xtmd
compiler/wasm/build.sh
node tools/release/build-ts.mjs --only renderers/dom --needed
node tools/frames/run.mjs --written     # needs a Chromium, at XTMD_CHROMIUM or /usr/bin/chromium
```

**Branches.** Work goes to `staging` by merge request. A merge from `staging` into `main` that raises `VERSION` publishes
a release, and what a registry has taken can't be taken back: only with Mujtaba's word.

## What is decided

| | Decision | Why |
|---|---|---|
| 1 | Two releases: flows as 0.4.2, absolutes as 0.4.3 | Flows are useful alone, and a smaller release is easier to check |
| 2 | On a narrow page a flow always runs downwards | Nothing is hidden, and text stays readable |
| 3 | A flow may go back to an earlier step, **if the trial shows** it can be drawn around the side without crossing a box | "Try again" and "send back" are common in real processes |
| 4 | If CSS alone can't draw the arrows, a page with a flow gets a small script. Every other page stays without one | The boxes and their order are there before the script runs |
| 5 | In an absolute, things overlap only where the author says so | 0.4.1 took `stack` out of core and nothing replaced it. FRAMES.md had left overlap for later; this replaces that |
| 6 | `flow` and `absolute` are not reserved words | `frame` isn't either, so no page that uses the names breaks. FRAMES.md first said they would be |

**What stays true from frames:** the author sets no spacing; the promise is for pages 320 wide or more; what a flow or an
absolute does is the same on every platform; every widget still has its Markdown.

## Stage 5a: flows

A sketch, not final syntax:

```
@flow {
    @node(id = "draft") { @label(value = "Write a draft"); }
    @node(id = "check") { @label(value = "Check it"); }
    @node(id = "out") { @label(value = "Publish"); }
    @arrow(from = "draft", to = "check");
    @arrow(from = "check", to = "out", label = "passes");
}
```

`link` can't be the arrow's name: core has a `link` already, the one in a sentence. An arrow to a box that isn't there is a
compile error.

**The idea to try first.** Order the boxes into ranks from their arrows. Lay each rank out as a frame, so spacing,
wrapping and the check come from what exists. Then draw the arrows between boxes whose places are known.

**What there is to build on:**

| | Where | What it shows |
|---|---|---|
| A graph written in Extended Mark | `examples/graphs` | Arrows from one measured box to another, on a `plane`. The author still gives each node its place, and nothing is checked |
| Boxes measured and written back | `widgets/web/src/planes.ts`, `runtime/planes`, `runtime/*/src/layout.*` | Arrows that follow their boxes on all three platforms. On the web this takes a script |
| Shapes | `core/gfx.xtmdpack` (`path`) | Lines and arrowheads |
| The check for frames | `compiler/xtmd/src/check/frames.rs` | Smallest widths added up from the inside out |

### Step 1. Define

Write the rules into this file, as the section "What a flow is", before any code. It has to answer:

- What counts as **broken** for a flow, beyond FRAMES.md's four points. At least: an arrow that crosses a box, one that
  ends in empty space, a label that covers something or can't be read.
- How boxes get their rank, and their order within one. The same source must always give the same picture.
- What happens to a rank with more boxes than fit beside one another, wide and narrow.
- Where an arrow that skips a rank goes, and one that goes back.
- Two groups with no arrow between them, a box with no arrow, two arrows between the same boxes, an arrow to itself.
- Boxes made by a loop, whose number isn't known when compiling.
- What the Markdown says: the boxes, then each arrow in words, as `examples/graphs` does.

*Done when* each has an answer, with a drawing at 320 and at 1280 for the hard ones, and Mujtaba has seen it.

### Step 2. Prove

A trial outside the compiler, in `tools/flows`, built as `tools/frames` is: a check, the CSS or script that draws, flows
written by hand, random ones from a seed, and a measure of what is broken in Chromium that knows nothing of the
check's sums.

**Settle first whether CSS alone can draw the arrows.** It is the largest unknown: a page that never changes has no script
today, and an arrow depends on where two boxes ended up on the reader's screen. Try a handful of flows by hand,
and use decision 4 if it can't be done.

*Done when*, over at least 3,000 random flows from 320 to 1920 wide:

- nothing that broke in the browser got past the check, and
- at most 1 in 20 good flows is refused.

The trial also gives two limits, measured and not guessed: how many boxes a flow may have, and when it is too tangled to
draw. Both become compile errors that say what to change.

*If it can't get there*, stop and decide with Mujtaba before anything reaches the language.

### Step 3. Build

Commit `00e6e77` put `frame` into the language, and is the list of what such a change touches. In order:

1. **The spec:** `docs/specs/05-standard-library.xtmd`, and page 3 if there is new syntax. The `.md` beside each is
   made by `node tools/docs/md.mjs`.
2. **Core:** `core/layout.xtmdpack`, and its names in `core/pack.xtmdpack`. This only adds, so core stays `core@3`.
3. **The check:** beside `compiler/xtmd/src/check/frames.rs`. Each error is a code, a row in `checks/rules.json` and a case
   in `checks/cases`. A test holds the compiler to the trial, as `tools/frames/test/compiler.test.mjs` does.
4. **Drawing:** the web first (`widgets/web`, and `engines/web` for built pages), then egui (`widgets/egui`), then Android
   (`widgets/compose`). VS Code draws with the web's (`ide/vscode/src/webview/widgets.ts`).
5. **Shared cases:** `checks/flows/layout.json`, as `checks/frames/layout.json`, with where each arrow starts and ends.
   Chromium writes it; the other two are held to it.
6. **CI:** add new folders to `tools/ci/parts.mjs`, or their tests fail there: each job deletes what isn't listed.

IR 4 has shipped, in 0.4.0. If a flow can be a call of a core widget, as a frame is, the IR stays as it is. If it can't,
the version rises and needs a migration (`tools/release/README.md`, "The IR").

*Done when* the shared cases pass on all three platforms.

### Step 4. Show and release

- A guide in `docs/guides`, and flows in what `xtmd guide` and `xtmd show` tell agents.
- An example on the site. The site is another repository, `extended-mark/extended-mark.github.io`; it builds from the
  published packages, so it can show flows only after the release.
- Move `examples/graphs` and the diagram of tables on spec page 7 to flows, where a flow can say the same.
- Release 0.4.2, as described under "A release".

## Stage 5b: absolutes

A sketch:

```
@absolute(width = 100, height = 60) {
    @at(x = 10, y = 20) { @label(value = "Stage"); }
    @at(x = 70, y = 20) { @press(label = "A1", click = pick); }
}
```

It takes over from `plane` and `spot`. They place any widget by coordinates today, and only warn about a spot outside
the plane's bounds: overlap, and fitting a phone, aren't checked.

1. **Define.** How an absolute fits a narrow page (scale, scroll or pan), and at what size its text and buttons stop being
   usable. Which of `plane`'s abilities stay: panning, zooming, `fit`, clicks on empty space, a background of shapes, and
   the boxes it writes back. How an author says that two things may overlap (decision 5).
2. **Prove**, as for flows: things stay inside, overlap only where allowed, and can be read and tapped at 320.
3. **Build** on the web, egui and Android, with shared cases.
4. **Move.** Taking `plane` and `spot` out makes core `core@4`: a surface of `core@3`, a migration in `core/migrations`, and
   the step in `compiler/xtmd/src/migrate/rir`. What can't be moved is left with a TODO for a person, never changed
   without a word.

Who uses them in this repository: `git grep -lE "@(plane|spot)\(" -- '*.xtmd' '*.xtmdpack'`. Leave `checks/migrate-0.4` as it
is: those are 0.4.0's files, for the migration's tests.

*Done when* every page here has moved, and a test migrates every file 0.4.1 or 0.4.2 shipped that uses either.

## A release

`tools/release/README.md` has the whole list. What 0.4.1 taught:

- **Before raising `VERSION`**, the release before has to be readable: `node tools/release/previous.mjs v0.4.1` for 0.4.2, with
  its files in `checks/migrate-0.4.1/` and a step in `compiler/xtmd/src/migrate/rir`. The step there now is 0.4.0's.
- **`main` takes a merge request only from `staging` itself**, not from a branch with the same commits.
- **A new npm package** needs its Trusted Publisher set on npmjs.com, or npm refuses it. The dry run names such a package.
- **After a failed publish**, use "Re-run failed jobs", never "Re-run all jobs".
- **The site** looks for a new release every hour and raises itself. 0.4.2 is the first time it does so for real: watch it.

## Risks

| Risk | What to do |
|---|---|
| Arrows cross or run through boxes | The trial counts it. Too tangled is a compile error that says so |
| Large flows can't be read | A limit, taken from the trial |
| The platforms draw arrows differently | Shared cases, for boxes and for both ends of each arrow |
| Absolutes become the easy way out of frames | The docs say when to use one, and the check still applies |

## Smaller things left over

None holds up stage 5. The first two are meant for 0.4.2.

- **A form's labels beside their fields** on wide pages. It needs a `field` that doesn't draw its own label.
- **A block of tabs**, named in FRAMES.md and not built.
- **A server that lets AI tools call xtmd** (MCP). `llms.txt` was considered and turned down.
- **Text at 200% on a phone**: the check holds from 640 wide, not from 320.

Not planned: frames inside a canvas, very large flows, arrows that have to cross, themes beyond colours.
