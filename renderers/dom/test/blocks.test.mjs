// The blocks pack (examples/blocks) in a real browser: its pages set no spacing, and at every width from a
// small phone to a desk nothing in them overlaps, sticks out, is squeezed or is cut off.

import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ir, launch, num, open, repo, xtmd, xtmdBinary } from "./browser.mjs";

const pack = join(repo, "examples/blocks");
const pages = readdirSync(join(pack, "pages")).filter((f) => f.endsWith(".xtmd"));
const source = (name) => readFileSync(join(pack, "pages", name), "utf8");
const WIDTHS = [320, 360, 480, 600, 768, 1024, 1280];

let browser;
before(async () => {
  browser = await launch();
});
after(async () => {
  await browser?.close();
});

/** A page of blocks in a window `width` wide, on paper as a host gives it. */
async function at(width, text) {
  const page = await open(browser, ir(text, { packs: [pack] }), { context: { viewport: { width, height: 800 } } });
  await page.addStyleTag({ content: "body { width: auto !important; max-width: 1040px; margin: 0 auto !important; box-sizing: border-box; }" });
  return page;
}

/** What is broken in the layout of the page as it is drawn, in words: empty when nothing is. */
function broken(page) {
  return page.evaluate(() => {
    const out = [];
    const root = document.querySelector(".xtmd-root");
    const name = (el) => `${el.className.toString().split(" ")[0]} "${el.textContent.trim().slice(0, 30)}"`;
    if (document.documentElement.scrollWidth > innerWidth) out.push(`the page is ${document.documentElement.scrollWidth} wide in ${innerWidth}`);
    const paper = root.getBoundingClientRect();
    for (const el of root.querySelectorAll("*")) {
      if (el.closest("svg") !== null && el.tagName !== "svg") continue;
      const b = el.getBoundingClientRect();
      if (b.width === 0 && b.height === 0) continue;
      if (b.left < paper.left - 1 || b.right > paper.right + 1) out.push(`${name(el)} sticks out of the page`);
      if (el.matches(".xtmd-flex, .xtmd-sizing")) {
        const kids = [...el.children].map((k) => [k, k.getBoundingClientRect()]).filter(([, r]) => r.width > 0 && r.height > 0);
        for (const [k, r] of kids) if (r.left < b.left - 1 || r.right > b.right + 1 || r.top < b.top - 1 || r.bottom > b.bottom + 1) out.push(`${name(k)} sticks out of ${name(el)}`);
        kids.forEach(([k, r], i) => {
          for (const [k2, r2] of kids.slice(i + 1)) if (Math.min(r.right, r2.right) - Math.max(r.left, r2.left) > 1 && Math.min(r.bottom, r2.bottom) - Math.max(r.top, r2.top) > 1) out.push(`${name(k)} overlaps ${name(k2)}`);
        });
      }
      if (el.matches(".xtmd-label, .xtmd-press, .xtmd-field, p")) {
        if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) out.push(`${name(el)} is cut off or runs over`);
        // narrower than its longest word would be, or than about six letters: squeezed
        const letters = el.textContent.trim().length;
        if (letters >= 6 && b.width < 40) out.push(`${name(el)} is squeezed to ${Math.round(b.width)}`);
      }
    }
    return [...new Set(out)];
  });
}

/** Where the elements a selector finds are, rounded. */
const boxes = (page, selector) => page.locator(selector).evaluateAll((all) => all.map((el) => {
  const b = el.getBoundingClientRect();
  return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) };
}));

test("the pack compiles, and it and its pages are in the canonical layout", () => {
  const bin = xtmdBinary();
  execFileSync(bin, ["check", join(pack, "blocks.xtmdpack")], { stdio: "pipe" });
  execFileSync(bin, ["fmt", "--check", pack], { stdio: "pipe" });
});

test("no page says anything about spacing, sizes or the width it is read at", () => {
  assert.ok(pages.length >= 5);
  for (const name of pages) {
    const said = source(name).match(/\b(gap|pad)\s*=|\b(space|size)\.[A-Z]+|page\.width|@(row|column|grid|cell|stack|flex|sizing|grow|shrink|basis|min_size|max_size|aspect)\b/g);
    assert.equal(said, null, `${name} says ${said}`);
  }
});

for (const name of pages) {
  test(`${name}: nothing overlaps, sticks out, is squeezed or is cut off, from 320 to 1280`, async () => {
    for (const width of WIDTHS) {
      const page = await at(width, source(name));
      assert.deepEqual(await broken(page), [], `at ${width}`);
      assert.deepEqual(page.errors, []);
      await page.close();
    }
  });
}

test("long words, long titles and many buttons fold too", async () => {
  const word = "Donaudampfschifffahrtsgesellschaftskapitän";
  const text = `import blocks;

@@@
# ${word}

@tiles {
    @tile(label = "${word}", value = "1,234,567,890", change = "+1,000,000", note = "${word}");
    @tile(label = "B", value = "2");
}

@section(title = "${word} and a title that goes on for longer than a phone is wide", note = "${word}") {
    @slot body {
        @items(divided = true) {
            @entry {
                @slot body {
                    @label(value = "${word} ${word}");
                }
                @slot end {
                    @press(label = "Approve this one");
                    @press(label = "Send it back");
                    @press(label = "Ask somebody else");
                }
            }
        }
    }
    @slot buttons {
        @press(label = "One");
        @press(label = "Another one");
        @press(label = "And yet another one");
    }
}

@empty(title = "${word}", note = "${word}");
`;
  for (const width of WIDTHS) {
    const page = await at(width, text);
    assert.deepEqual(await broken(page), [], `at ${width}`);
    await page.close();
  }
});

test("the check for what is broken sees a page that is", async () => {
  const page = await at(320, `@row(wrap = false) {\n    @label(value = "A line that may not wrap and doesn't fit", wrap = false);\n    @label(value = "Another beside it that may not either", wrap = false);\n}\n`);
  assert.notDeepEqual(await broken(page), []);
  await page.close();
});

test("tiles are equally wide on a line: four on a desk, two on a phone", async () => {
  const tiles = ".xtmd-sizing";
  let page = await at(1280, source("stats.xtmd"));
  let b = await boxes(page, tiles);
  assert.equal(new Set(b.map((t) => t.y)).size, 1);
  assert.equal(new Set(b.map((t) => t.w)).size, 1);
  await page.close();
  page = await at(320, source("stats.xtmd"));
  b = await boxes(page, tiles);
  assert.deepEqual([b[0].y === b[1].y, b[2].y === b[3].y, b[1].y < b[2].y], [true, true, true]);
  assert.equal(new Set(b.map((t) => t.w)).size, 1);
  await page.close();
});

const SPLIT = `@split {
    @slot main {
        @label(value = "Main");
    }
    @slot side {
        @label(value = "Side");
    }
}
`;

test("a split folds by the room it has, not by the page: under one another in a narrow column of a wide page", async () => {
  const sides = async (width, text, nth) => {
    const page = await at(width, `import blocks;\n\n@@@\n${text}`);
    const [m, s] = await Promise.all(["Main", "Side"].map((t) => page.getByText(t, { exact: true }).nth(nth).boundingBox()));
    await page.close();
    return m.y === s.y ? "beside" : "under";
  };
  assert.equal(await sides(1280, SPLIT, 0), "beside");
  assert.equal(await sides(360, SPLIT, 0), "under");
  const inside = `@split {\n    @slot main {\n        @label(value = "Wide");\n    }\n    @slot side {\n${SPLIT.replace(/^(?=.)/gm, "        ")}    }\n}\n`;
  assert.equal(await sides(1280, inside, 0), "under");
});

test("a frame's gap is worked out when it is left out, and is what is said when it is set, for that frame alone", async () => {
  const frame = (gap) => `@frame(direction = direction.ACROSS${gap}) {\n    @label(value = "A");\n    @label(value = "B");\n}\n`;
  const page = await at(1280, `import blocks;\n\n@@@\n${frame("")}\n${frame(", gap = space.XL")}\n${frame("")}`);
  const b = await boxes(page, ".xtmd-label");
  const gaps = [0, 2, 4].map((k) => b[k + 1].x - (b[k].x + b[k].w));
  assert.ok(Math.abs(gaps[0] - 8) <= 1 && Math.abs(gaps[1] - 32) <= 1 && Math.abs(gaps[2] - 8) <= 1, JSON.stringify(gaps));
  await page.close();
});

test("a frame gives its spare room to its first child with room.FIRST, and to none of them when it is left out", async () => {
  const frame = (room) => `@frame(direction = direction.ACROSS${room}) {\n    @label(value = "A");\n    @label(value = "B");\n}\n`;
  const page = await at(800, `import blocks;\n\n@@@\n${frame("")}\n${frame(", room = room.FIRST")}`);
  const b = await boxes(page, ".xtmd-label");
  const [paper] = await boxes(page, ".xtmd-root");
  assert.ok(b[1].x + b[1].w < paper.x + 100, JSON.stringify(b));
  assert.ok(Math.abs(b[3].x + b[3].w - (paper.x + paper.w)) <= 1, JSON.stringify({ b, paper }));
  await page.close();
});

test("an icon stays beside its text where the text wraps, with narrow.KEEP", async () => {
  const page = await at(320, `import blocks;\n\n@@@\n@frame(direction = direction.ACROSS, narrow = narrow.KEEP) {\n    @icon(name = glyph.CHECK);\n    @label(value = "A sentence that is a good deal longer than the page is wide");\n}\n`);
  const [icon] = await boxes(page, ".xtmd-icon");
  const [label] = await boxes(page, ".xtmd-label");
  assert.ok(label.x >= icon.x + icon.w && label.h > 30, JSON.stringify({ icon, label }));
  await page.close();
});

test("a box to tick stands at the start of its text, also where the text wraps", async () => {
  const page = await at(320, source("checklist.xtmd"));
  const press = page.locator(".xtmd-press[data-kind=check]").nth(3);
  assert.ok((await press.boundingBox()).height > 40, "it wraps");
  assert.equal(await press.evaluate((el) => getComputedStyle(el).textAlign), "start");
  await press.click();
  assert.match(await xtmd(page, "markdown"), /3 of 5 done/);
  await page.close();
});

test("the shop: a row leaves with its item, an empty basket says so, and its rule still refuses", async () => {
  const page = await at(360, source("shop.xtmd"));
  const slider = page.locator("input[type=range]");
  const slide = (to) => slider.evaluate((el, v) => {
    el.value = v;
    for (const e of ["input", "change"]) el.dispatchEvent(new Event(e, { bubbles: true }));
  }, String(to));
  await slide(45);
  assert.deepEqual((await xtmd(page, "state")).budget, num(45));
  assert.deepEqual((await xtmd(page, "outcome")).refused, []);
  // the basket costs 36
  await slide(20);
  assert.ok((await xtmd(page, "outcome")).refused.length > 0, "a budget under the basket is refused");
  assert.deepEqual((await xtmd(page, "state")).budget, num(45));
  assert.equal(await slider.inputValue(), "45");
  for (const name of ["Tea", "Honey", "Bread"]) await page.getByRole("button", { name: `Remove ${name}` }).click();
  assert.ok(await page.getByText("The basket is empty").isVisible());
  assert.ok(await page.getByRole("button", { name: "Check out" }).isDisabled());
  assert.deepEqual(await broken(page), []);
  await page.close();
});

test("Markdown says what a block shows: a row's end, a tile's change and note", async () => {
  const page = await at(1280, source("dense.xtmd"));
  const md = await xtmd(page, "markdown");
  assert.match(md, /- \*\*Failed\*\*: 9 \(\+4\)/);
  assert.match(md, /- \*\*Machines\*\*: 6 \(1 is offline\)/);
  assert.match(md, /- egui \/ widgets\n\n {2}staging\n\n {2}55 s\n\n {2}Failed/);
  await page.close();
});
