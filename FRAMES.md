# Frames: the final plan

**Status: approved on 29 December 2026, for release 0.4.1. The look of stage 1 was approved the same day, stage 2 met its target, and stage 3 is being built.** The stages follow one another without waiting for approval, unless one misses its "done when".

A UI framework inside Extended Mark where the author doesn't think about spacing. They pick a ready-made
block and fill it in. When no block fits, they arrange things themselves and spacing is still worked out. When
they want control over a detail, they set that one input. **If a layout would break on a screen, it doesn't
compile**, at any of those levels.

The code below shows the shape. It is a sketch, not final syntax.

## Three levels

| | The author writes | Who decides the spacing |
|---|---|---|
| **1. Block** | What it is: tiles, a form, a list | The block |
| **2. Frame** | What belongs together, and in which direction | Extended Mark |
| **3. A frame of their own** | `frame name() { … }`, with its own inputs | Extended Mark, except for what they set |

**1. A block**: fill it in, nothing else.

```
@tiles {
    @tile(label = "Failures", value = "3");
    @tile(label = "p95", value = "180 ms");
}
```

**2. A frame**: an arrangement of your own, with no spacing in it.

```
@frame(direction = direction.ACROSS, align = align.CENTER) {
    @icon(name = glyph.CHECK);
    @label(value = "All checks passed");
}
```

**3. A frame of your own**: named, reusable, and with inputs you choose.

```
frame check_line(text: text, gap: opt<space> = opt.NONE) {
    view {
        @frame(direction = direction.ACROSS, gap = gap) {
            @icon(name = glyph.CHECK);
            @label(value = text);
        }
    }
}
```

**Changing a detail needs nothing new.** Inputs can already be optional in Extended Mark. A frame's `gap`, `pad` and
`share` are optional inputs: leave one out and it is worked out, set one and that is what you get, for that frame
only.

```
@frame(direction = direction.ACROSS, gap = space.XS) { … }
```

`gap` and `pad` take the named steps (`space.XS` to `space.XL`), never pixels, and the check applies either way. A named
frame passes on only the inputs its author chose to have, as `gap` above.

Blocks are frames written in Extended Mark, so a team can make its own and share them in a pack. Core's have no
special powers.

## The first blocks

| Block | For | On a narrow screen |
|---|---|---|
| `section` | A heading, its content and optional actions | Actions go under the heading |
| `tiles` | Equal boxes side by side, such as key numbers | Fewer on each line |
| `items` | Rows of the same kind: a checklist, a to-do list, a basket | The end of a row goes under its start |
| `form` | Labels and fields that line up | Labels go above their fields |
| `actions` | A group of buttons | Wraps |
| `split` | A main part and a side part | The side goes under the main part |
| `empty` | A centred message with an icon and a button | Unchanged |

Tabs join them once these work. A block has an optional `gap` only where changing it makes sense.

## What a frame can say

| | Choices | If left out |
|---|---|---|
| Direction | Across, down | Down |
| Alignment | Start, centre, end | Start |
| Spare room | Left at the end, between the items, or given to named items | Left at the end |
| Too narrow | Wrap, keep on one line, stack, scroll | Wrap |
| Shared columns | How many: that many on every line, lined up from row to row | None |
| Gap, padding | A named step | Worked out |
| Share | Each item's part of the width | Worked out |

Order is the order things are written in. A frame has no look and takes no clicks:

- **`card`** is a native widget that draws a surface, and can be clicked. It holds a frame.
- **`press`** already holds content today, so a clickable row is a `press` with a frame in it.

## How spacing is worked out

Spacing says how closely things belong together. The first version of the rule uses today's steps:

| Between | Step | Today |
|---|---|---|
| Widgets in one frame | `space.M` | 8 |
| Items where at least one is a frame, a block or a card | `space.L` | 16 |
| Sections of a page | `space.XL` | 32 |
| A card's edge and its content | `space.L` | 16 |

A block may use a tighter or wider step where its job needs it, such as a tile's label and its value. Stage 1
tests these numbers on real pages, and they may change there.

## What "broken" means

On a page 320 wide or more:

1. Two things overlap.
2. Something sticks out of the box it is in.
3. Something is narrower than its smallest **usable** width. A column of text one letter wide is broken.
4. Content is hidden without the reader being able to tell.

So hiding is limited. Only text can be cut, and it shows "…". Only a frame that says so, a table, code or maths can
scroll sideways, and the reader can see that it does. Neither is a way to silence an error.

**How the check works.** Each widget has a smallest usable width. The compiler adds these up from the inside out,
with the spacing, and compares the sum with the narrowest room the frame can get. Pages scroll down, so height
only matters in a box with a fixed height. An error says what to change:

```
error: these 4 tiles need 640, and the narrowest this frame gets is 320
  share keeps all 4 on one line
  fix: remove share, so that they wrap
```

Because wrapping is the default, most frames can't fail. Errors come from what the author fixed: shares of the
width, shared columns, text that may not wrap, a wide widget.

**Content that isn't known when compiling**: text wraps, and a word too long for its line is broken. Text that may
not wrap needs a longest length in its type, or is cut with "…". Lists of any length are fine going down or
wrapping. Pictures shrink to their room and keep their shape.

**Ordinary Markdown is held to the same rules**: paragraphs, lists, tables, code and maths.

**What it doesn't promise**: that a page looks good, or that it holds below 320. Browser zoom is covered, since
zooming makes the page narrower. Larger text set by the reader is tested up to 200%.

## Who does what

| Part | Its job |
|---|---|
| **Compiler** | Checks every frame, with the spacing worked out |
| **Provider** | Draws each widget, usable at the smallest width its declaration says |
| **Web** | Writes frames out as CSS, and the browser places things |
| **egui and Android** | Place things by the same rules |

The browser keeps doing the layout on the web, so a page that is plain HTML today stays plain HTML. Frames can
only say what CSS can do. One set of test cases, sizes in and boxes out, holds all platforms to the same result.

## What changes from 0.4.0

### The language

| 0.4.0 | New |
|---|---|
| `widget board() { … }`, with a `view` | `frame board() { … }`. Inputs, slots, events, `mut`, fns, `view` and `markdown` stay as they are |
| `widget` is native (`extern widget`) or written in a file | Native only, still declared `extern widget`. Until stage 4 moves what exists, both words work |
| `frame` is a name like any other | A word where a declaration starts, and still a name anywhere else |
| An `extern widget` says its inputs, tokens and Markdown | It also says its smallest usable width |
| One layout warning, for a spot outside its plane | A layout that would break is a compile error |

`flow` and `absolute` become keywords in stage 5. Types, contracts, `$state`, events, loops, `@@@`, prose and packs
don't change.

### Core, the standard pack: `core@2` to `core@3`

| 0.4.0 | New |
|---|---|
| `row`, `column`, `flex`, `grid`, `cell`, `stack` | `frame`, or a block |
| `grow`, `shrink`, `basis`, `min_size`, `max_size`, `aspect`, `sizing` | Spare room and `share` on the frame |
| `gap` and `pad`: left out means none | Left out means worked out |
| `fill`, `stroke`, `edge`, `radius`, `shadow`, `click` on a container | On `card`, which is native. `radius` and `shadow` are fixed |
| `titled` (0.4.0's `frame`, a box with a title), `pane` | `section`, in a `card` for the box |
| `meter`, built from `flex` and `grow` | Native |
| | New blocks: `section`, `tiles`, `items`, `form`, `actions`, `split`, `empty` |

`stack` puts things on top of each other, which a frame can't do, so it has no direct replacement before absolutes.
No page in the repo uses it. `plane` and `spot` stay until stage 5.

### Everything else

| Part | Change |
|---|---|
| **IR** | Stays IR 4: a frame is a call of core's `frame`, and what draws it adds the same widths up |
| **Compiler** | A new pass works out spacing and checks each layout |
| **Runtimes** | Named frames run as widgets written in files do today |
| **Web** | Still CSS. Draws `frame`, `card` and `meter` in place of `flex`, `grid`, `cell` and `sizing` |
| **egui, Android** | The same, and both now follow the shared layout cases |
| **Web engine** | Pages that never change still have no script |
| **Your own packs** | Files are moved by `xtmd migrate`. Each native widget needs its smallest width added |
| **Your own hosts** | One that draws the tree itself has to draw `frame` in place of `flex` and `grid` |
| **Editors, playground** | The new keyword and errors |

## The stages

Each stage ends in something to look at, as its own merge request.

**Stage 1. Blocks you can use.** The seven blocks and the spacing rule, as a separate trial pack written in
today's language, with no change to the compiler. Rewrite the stat tiles, the checklist and the shop page with
it.
It is in `examples/blocks`.
*Done when* those three set no spacing at all, a dense page and an airy page both look right at 320 and 1280, and
you have approved how they look.

**Stage 2. Prove the check.** A trial of the check, outside the compiler. It runs on frames written by hand, and on
thousands of random ones, and each is opened in a real browser from 320 to 1920 wide, with long words, long
lists, missing pictures and larger text. Also measure text on egui and Android.
*Done when* nothing that broke in the browser got past the check, and at most 1 in 20 good frames is refused.
*If it can't get there*, we stop and decide together: raise the 320 limit, or make some errors warnings.

**Stage 3. Into the language.** The spec first, then `frame` and the errors in the compiler, each with its
rule and test case, and the smallest widths in core. Then web, egui and Android, on the shared test cases.
*Done when* those cases pass on all three.

**Stage 4. Move over and release.** `core@3`, the migration for `row`, `column` and `grid`, docs and examples. Where
an old page sets its own spacing, the migration keeps it as `gap` or `pad`, so pages don't change their look by
surprise. What can't be moved is listed for a person.
*Done when* every page in the repo has moved, and old packs have a tested way across.

**Stage 5. Flows, then absolutes.** Flows go the way frames did: define, prove against the browser, build. The author
says what connects to what and never places anything. Absolutes are where exact numbers go. Until then, `plane`
and `spot` keep working as they do today.

## What stage 1 found

- **A frame needs "keep on one line".** An icon beside a sentence wrapped onto a line of its own on a phone. Its text
  should wrap instead. The compiler could choose this itself when a frame starts with an icon.
- **Spare room has to go to an item.** A bar beside its count takes the rest of the line. The trial's frame gives it to
  its first child (`room.FIRST`); stage 3 has to let any item be named.
- **The room between a page's parts has to come from the language.** The renderer spaces prose, and a pack can't
  reach it, so the trial has a block, `parts`, that goes away in stage 3.
- **A form's labels can't stand beside their fields yet**: core's `field` draws its own label above. Stage 3 has to
  say who draws it before shared columns are of use there.
- **Rows can fold differently in one list**, when one row's end is much wider than the others'. A frame checks itself,
  not its neighbours. Stage 2 should say whether that counts as broken.

## What stage 2 found

The check holds. The trial is `tools/frames`; its README says how frames are made, drawn and measured.

| Run | Frames | Got past and broke | Good ones refused |
|---|---|---|---|
| Text at its usual size, 320 to 1920 | 3,000 | 0 | 17 of 1,913 (0.9%) |
| Text at 200%, 640 to 1920 | 1,000 | 0 | 31 of 685 (4.5%) |
| Three other fonts | 1,200 | 0 | 11 of 771 (1.4%) |

- **The widths have to be drawn too, not only checked.** The browser presses a child below its smallest usable width
  as soon as another wants the room. So the compiler writes each width into the page, as `min-width`.
- **It isn't enough on a phone with text at 200%.** Of 172 frames the check allowed, 50 broke at 320 to 390 wide.
  Text twice as big needs a page twice as wide. The promise is for a page 640 wide or more at 200%.
- **A list of any length can't be kept on one line.** That is an error of its own: let it wrap, or scroll.
- **Text is within the check's widths on egui and Android**, in their own fonts. Only text was measured there: how
  frames are laid out on them is stage 3's.
- **What a widget draws has to hold as well.** A word longer than a button ran out over its edge, in 0.4.0 too.

## What stage 3 decided

- **`frame` is no keyword.** It is a word where a declaration starts, so no page that uses the name breaks.
- **No new IR version.** Each native widget's smallest width is said in core (`least 5 for label + 2.1;`), and what
  draws a page adds the widths up from the page's real values. A page built by 0.4.0 needs nothing.
- **Core's old `frame`, a box with a title, is `titled` for now.** `xtmd migrate` renames it in pages from 0.3.
  Pages from 0.4.0 get the same rename in stage 4, with `core@3`, and until then can't be released.
- **The compiler agrees with the trial**: of 600 random frames it let through none that the trial refuses, and refused
  1 more. `tools/frames/test/compiler.test.mjs` keeps it so.
- **Android draws some things wider** than the trial knew: a switch, and large text. The check now takes those widths.
- **Left for stage 4**: the seven blocks in core, the room between a page's parts, and who draws a form's labels.

## What stage 4 decided

- **core has fifteen blocks**: `section`, `section_with_buttons`, `split`, `cards`, `tiles`, `tile`, `items`, `entry`, `bar`,
  `badge`, `fold`, `actions`, `choices`, `form` and `empty`. They are written in Extended Mark, on frames alone.
- **`card` and `meter` are native**, so each platform draws a surface and an amount its own way.
- **Everything 0.4.0 laid out with is gone from core**, not kept beside frames: two ways to lay out would leave half of
  every page unchecked. `xtmd migrate` moves it, and keeps the room an author had set.
- **`each`, `width` and shares that stack** came into `frame`, since the blocks couldn't be written without them.
- **The room between a page's parts is the renderer's**: two groups in a row stand `space.XL` apart.
- **core's names give way to a file's own**, for slots and fns as well. Fifteen new names would have broken pages that
  use `items` or `form` for something of theirs.
- **A form's labels stay above their fields.** Beside them needs a field that doesn't draw its own label.

## Risks

| Risk | What we do |
|---|---|
| Fixed spacing makes everything look the same | Stage 1 shows it early, before anything else is built |
| Fonts differ, so sizes are estimates, and good frames get refused | Stage 2 measures how often, and has a limit |
| Authors set `gap` and `pad` everywhere | Count it in the rewritten pages. A detail that keeps coming back means a missing block |
| Platforms drift apart | The shared test cases, run on all of them |

## Not now

- Overlap inside an absolute
- Frames inside a canvas
- Very large flows, and arrows that have to cross
- Custom themes, other than colours
