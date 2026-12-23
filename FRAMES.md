# Frames and flows: the plan

A redesign of how Extended Mark lays things out. **The goal: an agent writes a page, and if its layout would
break on a screen, it doesn't compile.** So nobody has to look at the result to check spacing, overlap or
overflow. An ugly page can still be written, as bad code can in Rust; a broken one can't.

This is a plan, not the spec. Nothing in the language has changed yet.

## Settled

- **Widgets are native only**: text, button, picture, canvas, and so on. The provider (a platform's renderer
  and widget set) supplies them.
- **They are arranged in three ways**, and each can hold the others:

  | Category | The author says | Like |
  |---|---|---|
  | **Frame** | What belongs together | A flexbox |
  | **Flow** | What connects to what | A flowchart, a timeline |
  | **Absolute** | Exact numbers | A floor plan, an unusual chart |

- **A frame has no look of its own.** It is a flexbox, not a card.
- **Named and reusable**: `frame name() { … }` above the `@@@` line, with its own inputs, state and events, and
  shareable in packs. Frames can also be written directly in the prose.
- **Spacing is never the author's**, except inside an absolute.
- **In a flow, the author never places anything**, only says what connects to what.
- **Colours can be changed.** Roundness, text sizes and spacing are one fixed style. Light and dark both stay.
- **Popovers and dialogs belong to the provider**, which draws them on a surface of its own.

### Who does what

| Part | Its job |
|---|---|
| **File** | Frames, flows and absolutes, with widgets placed in them |
| **Compiler** | Knows the three categories and checks their layout |
| **Runtime** | Asks for sizes, then works out every position and all spacing |
| **Provider** | Says how big a thing is, draws it in the box it is given |
| **Engine** | Freezes the layout into files, for pages built ahead |

`plane` already works this way: the provider measures each spot, and the runtime places it.

## What changes from the language today

| | Today | New |
|---|---|---|
| In a file you write | `widget board() { … }` | `frame`, `flow` or `absolute` |
| "Widget" means | Native, or written in Extended Mark | Native only |
| Arranging | `row`, `column`, `stack`, `grid`, `grow`, … | Frame |
| Spacing | The author picks `gap` and `pad` | Worked out |
| Flowcharts | x and y for every box, lines drawn by hand | What connects to what |
| Exact placement | `plane` and `spot` | Absolute |
| Who lays out | Each platform, in its own way | One set of rules for all |
| Layout checks | One warning, for a spot outside its plane | Part of compiling |

The platforms disagree today: `justify = justify.BETWEEN` on a row spreads its items on the web and Android and
not in egui, and `shrink` does something only on the web. No check in the compiler can hold while that is so.

What stays: types and contracts, `$state`, fns, events, loops and conditions, prose, `@@@`, Markdown out, packs,
one compiler.

## What a frame can say

| | Means | |
|---|---|---|
| Direction | Across or down | agreed |
| Order | The order things are written in | agreed |
| Spare room | Who takes what is left over, or that it goes between things | agreed |
| Too narrow | Wrap, stack, scroll or cut | agreed |
| Alignment | Start, centre or end: an icon beside two lines of text, a centred empty state | proposed |
| Shared columns | Columns that line up from row to row, as in a form. Flexbox can't; `grid` does today | proposed |

Also proposed: `card` is a native widget that holds a frame, the way a button holds its content.

## The steps

1. **Define the frame**, on paper. Rewrite five real pieces as frames: the stat tiles, the checklist, the tabs,
   the to-do list and the shop page. *Done when* all five are written and the table above is final.
   Risk: with no spacing settings, a dense table and an airy intro may come out the same.
2. **Say what broken means**, on paper. Every error a frame can give, with an example, the message and the fix,
   and the questions a provider has to answer for the check to work. *Done when* each error has all three.
3. **Try the frame check on the web**, in throwaway code. Check good and broken frames, then open the same ones in
   a real browser from 320 to 1280 wide and measure what overflows or overlaps. *Done when* nothing that breaks
   there got past the check, and we know how often it refuses a frame that was fine.
   Risk, the biggest in the plan: the compiler doesn't know the reader's font, so it works from cautious sizes.
   Too cautious, and it refuses good frames.
4. **The same for flows**: what one can say, what broken means (a link to a step that doesn't exist, a step too
   wide for the screen), and the same browser test.
5. **Decide, then build.** If the check holds: the spec, the compiler, both runtimes, then web, egui and Android,
   with a way for today's files to move over.

Steps 1 to 4 change nothing in the language.

## Not now

- Overlap inside an absolute
- Frames inside a canvas
- Very large flows, and arrows that have to cross
- Custom themes
