# The trial of the frames' check

[FRAMES.md](../../FRAMES.md), stage 2: can xtmd tell from a frame alone, before a page is opened, that its layout
breaks on some screen? This is that check outside the compiler, and what holds it against a real browser.

```bash
node tools/frames/run.mjs --written              # the frames written by hand
node tools/frames/run.mjs --frames 1000 --seed 1 # random ones; --out file.json keeps the misses
node tools/frames/run.mjs --text 32 --widths 640,1280,1920   # the reader's text at 200 %
node tools/frames/run.mjs --font "serif"         # another font
```

It needs the packages built (`renderers/dom/test/browser.mjs`) and a Chromium.

| File | What it is |
|---|---|
| `check.mjs` | The check: each widget's smallest usable width, added up from the inside out |
| `css.mjs` | A frame as the web engine would write it. What was added up is in it as `min-width` |
| `frames.mjs` | The frames: written by hand with what is to be said of each, and random ones from a seed |
| `pages.mjs` | The same frames as a page of Extended Mark, for asking the compiler (`test/compiler.test.mjs`) |
| `drawn.mjs` | What is broken in Chromium, measured from boxes and letters, knowing nothing of the check's sums |
| `texts.json` | Texts with the widest the check takes them for: egui's and Android's tests measure them in their fonts |

**What a frame is tried with.** Every text the author doesn't know when writing is filled with a short one, a long
one, an 80 letter word, and other scripts with emoji; lists hold 1 to 30 items; one of the contents has its
pictures missing. Each is drawn 10 times, from 320 to 1920 wide.

**The two numbers.** *Got past*: the check said nothing, and something broke. *Good and refused*: the check refused,
and nothing broke, either as it would be drawn or with nothing held to its smallest width.

The tests are `test/` here (no browser) and `renderers/dom/test/frames.test.mjs`.
