# blocks

A trial pack: ready-made pieces of a page. The page says what it shows, and the block works out the spacing and
how it folds on a narrow screen. It is stage 1 of [FRAMES.md](../../FRAMES.md), written in Extended Mark alone.

```
import blocks;

@@@
# Release week

@tiles {
    @tile(label = "Failures", value = "3", change = "-2", tone = color.OK);
    @tile(label = "p95", value = "180 ms", note = "API");
}
```

| Block | For |
|---|---|
| `section`, `section_with_buttons` | A title and its content, with buttons beside the title or without |
| `bar` | How much of something: its name, a bar and the amount in words |
| `badge` | A state in a word, with its symbol and colour |
| `tiles`, `tile` | Key numbers, side by side and equally wide |
| `items`, `entry` | Rows of the same kind with an edge around them, each with something at its end |
| `choices` | Buttons to choose from, equally wide, or in a grid |
| `fold` | A line that opens and closes what is under it |
| `form` | Fields, and the buttons that send them |
| `actions` | A group of buttons |
| `split` | A main part with a side part beside it, or under it |
| `empty` | What stands where there is nothing yet |
| `parts` | The parts of a page, with a page's room between them |
| `card` | A surface with an edge around one group |
| `cards` | Cards to compare, side by side and equally wide |
| `frame` | Anything else that belongs together, across or down |

A frame's `room` says where spare room goes: after its children, between them, or to the first one (a bar beside its
count).

A frame's `gap` and `pad` may be set, by the names of core's steps. Left out, `gap` is worked out and there is no `pad`.

`import blocks;` hides core's own `frame`, the box with a title.

```sh
xtmd check --pack examples/blocks examples/blocks/pages/shop.xtmd
node examples/blocks/host/build.mjs && node examples/blocks/host/server.mjs
```

The first compiles a page. The second shows every page of `pages/` beside its source, at any width, on port 8080. It
needs `renderers/dom` built. `renderers/dom/test/blocks.test.mjs` holds the pages to their layout in Chromium.

What a pack can't do, and the language will:

- **Know what is in a frame.** Every frame has the same gap. Whether its children are words or groups is for the
  compiler to see.
- **Space a page's own parts.** The room between blocks in prose is the renderer's, so `parts` stands around them.
- **Put a field's label beside it.** Core's `field` draws its label itself, above.
- **Spread a frame out in egui**, whose rows don't do `room.BETWEEN`. No block uses it.
