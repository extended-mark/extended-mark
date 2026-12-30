# Pages made of core's blocks

A page says what it shows, and core's blocks (`section`, `tiles`, `items`, `form` and the others) work out the spacing and
how it folds on a narrow screen. None of the pages here sets any room of its own.

```sh
xtmd check examples/blocks/pages/shop.xtmd
```

- `pages/` has whole pages, and `each/` one for each block.
- `GUIDE.md` is how to write such a page: `xtmd guide` prints it, and `xtmd show` the pages of `each/`.
- `PROMPT.md` is what an agent that writes one is told besides: `tools/score` measures how well that goes.

`renderers/dom/test/blocks.test.mjs` holds the pages, and every page in the guide, to their layout in Chromium. The
blocks themselves are in `core/widgets.xtmdpack`, and page 5 of the spec lists them.
