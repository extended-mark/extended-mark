# Frames: the final plan

**Status: waiting for review. Nothing here is built, and no work starts until it is approved.**

A UI framework inside Extended Mark where the author doesn't think about spacing. They pick a ready-made
block and fill it in. When no block fits, they arrange things themselves and spacing is still worked out. When
they want control over a detail, they ask for it by name. **If a layout would break on a screen, it doesn't
compile**, at any of those levels.

The code below shows the shape. It is a sketch, not final syntax.

## Three levels

| | The author writes | Who decides the spacing |
|---|---|---|
| **1. Block** | What it is: tiles, a form, a list | The block |
| **2. Frame** | What belongs together, and in which direction | Extended Mark |
| **3. Custom** | One detail, named in `custom` | The author, for that detail only |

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

**3. Custom**: the same frame, with one detail changed on purpose.

```
@frame(direction = direction.ACROSS, custom = custom { gap = space.XS }) {
    @icon(name = glyph.CHECK);
    @label(value = "All checks passed");
}
```

`custom` is the only place spacing can be set. It takes the named steps (`space.XS` to `space.XL`), never pixels,
and what isn't named in it stays worked out. It is easy to find in a review, and the check still applies.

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

Tabs join them once these work. Every block passes `custom` on to its frame.

## What a frame can say

| | Choices | If left out |
|---|---|---|
| Direction | Across, down | Down |
| Alignment | Start, centre, end | Start |
| Spare room | Left at the end, between the items, or given to named items | Left at the end |
| Too narrow | Wrap, stack, scroll | Wrap |
| Shared columns | On or off: columns that line up from row to row | Off |
| `custom` | Gap, inner padding, each item's share of the width | Worked out |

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
  custom.share keeps all 4 on one line
  fix: remove share from custom, so that they wrap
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
| **Compiler** | Works out spacing, checks every frame, writes both into the IR |
| **Provider** | Says each widget's smallest usable width, and draws |
| **Web** | Writes frames out as CSS, and the browser places things |
| **egui and Android** | Place things by the same rules |

The browser keeps doing the layout on the web, so a page that is plain HTML today stays plain HTML. Frames can
only say what CSS can do. One set of test cases, sizes in and boxes out, holds all platforms to the same result.

## What changes from the language today

| Today | New |
|---|---|
| `row`, `column`, `grid`, `stack`, `grow` and the other sizing widgets | Blocks and `frame` |
| `gap` and `pad` on every container | Worked out, or named in `custom` |
| `widget board() { … }` in a file | `frame board() { … }`, with the same inputs, state and events |
| `widget` | Native only |
| Core's `frame`, a box with a title | `section` in a `card`; the name goes to the new `frame` |
| `core@2` | `core@3`, with a migration |

Types, `$state`, fns, events, loops, prose and packs stay. A frame writes its content's Markdown, in order, as
`row` and `column` do today, and a named frame can have a `markdown` block of its own.

## The stages

Each stage ends in something to look at and approve, as its own merge request.

**Stage 1. Blocks you can use.** The seven blocks and the spacing rule, as a separate trial pack written in
today's language, with no change to the compiler. Rewrite the stat tiles, the checklist and the shop page with
it.
*Done when* those three set no spacing at all, a dense page and an airy page both look right at 320 and 1280, and
you have approved how they look.

**Stage 2. Prove the check.** A trial of the check, outside the compiler. It runs on frames written by hand, and on
thousands of random ones, and each is opened in a real browser from 320 to 1920 wide, with long words, long
lists, missing pictures and larger text. Also measure text on egui and Android.
*Done when* nothing that broke in the browser got past the check, and at most 1 in 20 good frames is refused.
*If it can't get there*, we stop and decide together: raise the 320 limit, or make some errors warnings.

**Stage 3. Into the language.** The spec first, then `frame`, `custom` and the errors in the compiler, each with its
rule and test case, and the smallest widths in the IR. Then web, egui and Android, on the shared test cases.
*Done when* those cases pass on all three.

**Stage 4. Move over and release.** `core@3`, the migration for `row`, `column` and `grid`, docs and examples. Where
an old page sets its own spacing, the migration keeps it in `custom`, so pages don't change their look by
surprise. What can't be moved is listed for a person.
*Done when* every page in the repo has moved, and old packs have a tested way across.

**Stage 5. Flows, then absolutes.** Flows go the way frames did: define, prove against the browser, build. The author
says what connects to what and never places anything. Absolutes are where exact numbers go. Until then, `plane`
and `spot` keep working as they do today.

## Risks

| Risk | What we do |
|---|---|
| Fixed spacing makes everything look the same | Stage 1 shows it early, before anything else is built |
| Fonts differ, so sizes are estimates, and good frames get refused | Stage 2 measures how often, and has a limit |
| Authors put `custom` everywhere | Count it in the rewritten pages. A detail that keeps coming back means a missing block |
| Platforms drift apart | The shared test cases, run on all of them |

## Not now

- Overlap inside an absolute
- Frames inside a canvas
- Very large flows, and arrows that have to cross
- Custom themes, other than colours
