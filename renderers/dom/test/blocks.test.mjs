// core's blocks in a real browser: the pages of examples/blocks set no spacing, and at every width from a
// small phone to a desk nothing in them overlaps, sticks out, is squeezed or is cut off.

import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ir, launch, num, open, repo, xtmd, xtmdBinary } from "./browser.mjs";
import { broken } from "./layout.mjs";

const pack = join(repo, "examples/blocks");
// whole pages, and a page for each block of core's
const pages = ["pages", "each"].flatMap((d) => readdirSync(join(pack, d)).filter((f) => f.endsWith(".xtmd")).map((f) => `${d}/${f}`));
const source = (name) => readFileSync(join(pack, name.includes("/") ? name : `pages/${name}`), "utf8");
const SPACING = /\b(gap|pad)\s*=|\b(space|size)\.[A-Z]+|page\.width|@(row|column|grid|cell|stack|flex|sizing|grow|shrink|basis|min_size|max_size|aspect)\b/g;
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
  const page = await open(browser, ir(text), { context: { viewport: { width, height: 800 } } });
  await page.addStyleTag({ content: "body { width: auto !important; max-width: 1040px; margin: 0 auto !important; box-sizing: border-box; }" });
  return page;
}

/** Where the elements a selector finds are, rounded. */
const boxes = (page, selector) => page.locator(selector).evaluateAll((all) => all.map((el) => {
  const b = el.getBoundingClientRect();
  return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) };
}));

test("the pages are in the canonical layout", () => {
  const bin = xtmdBinary();
  execFileSync(bin, ["fmt", "--check", pack], { stdio: "pipe" });
});

for (const file of ["GUIDE.md", "PROMPT.md"]) test(`every page in ${file} compiles, and says nothing about spacing`, async () => {
  const guide = readFileSync(join(pack, file), "utf8");
  const written = [...guide.matchAll(/^```xtmd\n([\s\S]*?)^```$/gm)].map((m) => m[1]);
  assert.ok(written.length >= 4);
  for (const text of written) {
    assert.equal(text.match(SPACING), null);
    for (const width of [320, 1280]) {
      const page = await at(width, text);
      assert.deepEqual([await broken(page), page.errors], [[], []], `${text.slice(0, 80)} at ${width}`);
      await page.close();
    }
  }
});

test("cards are equally wide and high on a line, and one under another on a phone", async () => {
  const text = `@@@\n@cards {\n    @for (n in ["One", "Two words that go on for a while, so that this one is higher than the others are", "Three"]) {\n        @card {\n            @label(value = n);\n        }\n    }\n}\n`;
  for (const [width, lines] of [[1280, 1], [320, 3]]) {
    const page = await at(width, text);
    const b = await boxes(page, ".xtmd-card");
    assert.deepEqual([b.length, new Set(b.map((c) => c.y)).size, new Set(b.map((c) => c.w)).size], [3, lines, 1], JSON.stringify(b));
    if (lines === 1) assert.equal(new Set(b.map((c) => c.h)).size, 1, JSON.stringify(b));
    await page.close();
  }
});

test("a bar shows its name and its amount, and takes any number", async () => {
  const text = `fn n(x: number): number {\n    return x;\n}\n@@@\n@bar(label = "Half", value = n(2), max = n(4), shown = "2 of 4");\n@bar(label = "Over", value = n(9), max = n(4));\n@bar(label = "Of nothing", value = n(0), max = n(0));\n@bar(label = "Under", value = n(-3));\n`;
  const page = await at(360, text);
  assert.deepEqual(page.errors, []);
  assert.ok(await page.getByText("Half", { exact: true }).isVisible() && await page.getByText("2 of 4", { exact: true }).isVisible());
  const drawn = await page.locator(".xtmd-meter").evaluateAll((all) => all.map((el) => Math.round(100 * (el.firstElementChild?.getBoundingClientRect().width ?? 0) / el.getBoundingClientRect().width)));
  assert.deepEqual(drawn, [50, 100, 0, 0]);
  assert.match(await xtmd(page, "markdown"), /- Half: 2 of 4\n[\s\S]*- Over: 9 of 4/);
  assert.deepEqual(await broken(page), []);
  await page.close();
});

test("a badge keeps its word beside its symbol, on one line", async () => {
  const page = await at(320, `@@@\n@badge(value = "Paid", icon = glyph.CHECK, tone = color.OK);\n@badge(value = "Draft");\n`);
  const [icon] = await boxes(page, ".xtmd-icon");
  const words = await boxes(page, ".xtmd-label");
  assert.equal(words.length, 2);
  assert.ok(words[0].x >= icon.x + icon.w && Math.abs(words[0].y + words[0].h / 2 - icon.y - icon.h / 2) <= 2, JSON.stringify({ icon, words }));
  assert.match(await xtmd(page, "markdown"), /Paid[\s\S]*Draft/);
  await page.close();
});

test("what is typed in a row of items, in a frame and in cards is kept", async () => {
  const page = await at(360, `$state {\n    a: text = "Mia";\n    b: text = "";\n    c: text = "";\n}\n@@@\n@items {\n    @field(value = $state.a, label = "Row");\n}\n\n@frame {\n    @field(value = $state.b, label = "Frame");\n}\n\n@cards {\n    @field(value = $state.c, label = "Cards");\n}\n`);
  assert.equal(await page.getByLabel("Row").first().inputValue(), "Mia");
  for (const [label, name] of [["Row", "a"], ["Frame", "b"], ["Cards", "c"]]) {
    await page.getByLabel(label).first().fill(`in ${label}`);
    assert.deepEqual((await xtmd(page, "state"))[name], { text: `in ${label}` });
  }
  await page.close();
});

test("rows have an edge around them and a line between them, no edge when they are plain, and nothing when there are none", async () => {
  const rows = (given, n) => `@items${given} {\n    @for (i in 0..${n}) {\n        @if (i > 0) {\n            @entry(title = "Row \\{i}", note = "Note");\n        }\n    }\n}\n`;
  for (const [given, n, edges, lines] of [["", 3, 1, 2], ["(plain = true)", 3, 0, 2], ["", 0, 0, 0]]) {
    const page = await at(600, `@@@\n${rows(given, n)}`);
    const drawn = await page.locator(".xtmd-root .xtmd-card").evaluateAll((all) => all.filter((el) => parseFloat(getComputedStyle(el).borderTopWidth) > 0).length);
    assert.deepEqual([drawn, await page.locator(".xtmd-root hr, .xtmd-root .xtmd-divider").count()], [edges, lines], `${given} ${n}`);
    await page.close();
  }
});

test("choices are equally wide on a line, and go on the next one where they don't fit", async () => {
  const text = (labels) => `@@@\n@choices {\n${labels.map((l) => `    @press(label = "${l}", kind = press_kind.OPTION);\n`).join("")}}\n`;
  for (const [width, labels, lines] of [[1280, ["Mars", "Jupiter", "Venus"], 1], [320, ["A1", "A2", "A3", "A4"], 1], [320, ["One", "Two", "Three", "Four", "Five", "Six"], 2]]) {
    const page = await at(width, text(labels));
    const b = await boxes(page, ".xtmd-press");
    assert.deepEqual([b.length, new Set(b.map((x) => x.y)).size], [labels.length, lines], JSON.stringify(b));
    const first = b.filter((x) => x.y === b[0].y).map((x) => x.w);
    assert.ok(Math.max(...first) - Math.min(...first) <= 1, JSON.stringify(b));
    assert.deepEqual(await broken(page), []);
    await page.close();
  }
});

test("a frame with columns is a grid: as many on every line, and lined up from line to line, on a phone too", async () => {
  const seats = ["A1", "A2", "A3", "A4", "B1", "B2", "B3", "B4"];
  const text = `$state {\n    picked: text = "";\n}\n@@@\n@frame(columns = 4) {\n    @for (s in ${JSON.stringify(seats)}) {\n        @press(label = s, kind = press_kind.OPTION, selected = $state.picked == s, click = fn() { $state.picked = s; });\n    }\n}\n`;
  for (const width of [320, 1280]) {
    const page = await at(width, text);
    const b = await boxes(page, ".xtmd-press");
    assert.deepEqual([b.length, new Set(b.slice(0, 4).map((x) => x.y)).size, new Set(b.map((x) => x.x)).size], [8, 1, 4], JSON.stringify(b));
    assert.ok(b[4].y > b[0].y && b.slice(0, 4).every((x, k) => x.x === b[k + 4].x && x.w === b[k + 4].w), JSON.stringify(b));
    assert.deepEqual(await broken(page), [], `at ${width}`);
    await page.getByRole("button", { name: "B2" }).or(page.getByRole("option", { name: "B2" })).or(page.getByRole("radio", { name: "B2" })).first().click();
    assert.deepEqual((await xtmd(page, "state")).picked, { text: "B2" });
    await page.close();
  }
});

test("a fold opens and closes what is under it, and its Markdown has it either way", async () => {
  const page = await at(360, `@@@\n@items {\n    @fold(title = "Is there a trial?") {\n        Yes, for two weeks.\n    }\n}\n`);
  const answer = page.getByText("Yes, for two weeks.");
  const press = page.getByRole("button", { name: "Is there a trial?" });
  assert.equal(await answer.count(), 0);
  assert.match(await xtmd(page, "markdown"), /trial\?\*\*[\s\S]*Yes, for two weeks/);
  await press.click();
  assert.ok(await answer.isVisible());
  assert.deepEqual(await broken(page), []);
  await press.click();
  assert.equal(await answer.count(), 0);
  await page.close();
});

test("what stands in a bar goes on its line, and every bar is as long as the others", async () => {
  const page = await at(360, `@@@\n@bar(label = "Docs", value = 10, shown = "10%") {\n    @badge(value = "At risk", tone = color.BAD);\n}\n@bar(label = "App", value = 45, shown = "45%");\n`);
  const b = await boxes(page, ".xtmd-meter");
  assert.deepEqual([b.length, new Set(b.map((x) => x.w)).size], [2, 1], JSON.stringify(b));
  const badge = await page.getByText("At risk").boundingBox();
  assert.ok(badge.y < b[0].y, JSON.stringify({ badge, b }));
  assert.match(await xtmd(page, "markdown"), /Docs: 10%[\s\S]*At risk/);
  await page.close();
});

test("the check sees text squeezed into a column, and leaves short text alone", async () => {
  const page = await at(320, `@label(value = "5 left", size = text_size.SMALL);\n`);
  assert.deepEqual(await broken(page), []);
  await page.addStyleTag({ content: ".xtmd-label { width: 20px; overflow-wrap: anywhere; }" });
  assert.ok((await broken(page)).some((x) => /squeezed/.test(x)));
  await page.close();
});

test("every block of core's has a page of its own", () => {
  const core = readFileSync(join(repo, "core/pack.xtmdpack"), "utf8");
  const blocks = [...readFileSync(join(repo, "core/widgets.xtmdpack"), "utf8").matchAll(/^widget (\w+)\(/gm)].map((m) => m[1]).filter((n) => new RegExp(`\\b${n}\\b`).test(core));
  // a tile stands in tiles, and an entry in items
  const own = blocks.filter((n) => n !== "tile" && n !== "entry");
  assert.ok(own.length >= 13, own.join(" "));
  assert.deepEqual(own.filter((n) => !pages.includes(`each/${n}.xtmd`)), []);
});

test("no page says anything about spacing, sizes or the width it is read at", () => {
  assert.ok(pages.length >= 5);
  for (const name of pages) {
    const said = source(name).match(SPACING);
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
  const text = `@@@
# ${word}

@tiles {
    @tile(label = "${word}", value = "1,234,567,890", change = "+1,000,000", note = "${word}");
    @tile(label = "B", value = "2");
}

@section_with_buttons(title = "${word} and a title that goes on for longer than a phone is wide", note = "${word}") {
    @slot body {
        @items {
            @entry(title = "${word} ${word}", note = "${word}") {
                @press(label = "Approve this one");
                @press(label = "Send it back");
                @press(label = "Ask somebody else");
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
  const page = await at(320, `@frame(direction = direction.ACROSS, narrow = narrow.KEEP) {\n    @label(value = "One");\n    @label(value = "Two");\n}\n`);
  assert.deepEqual(await broken(page), []);
  // no page that compiles is broken, so its elements are made wider than it was checked for
  await page.addStyleTag({ content: ".xtmd-label { white-space: nowrap; flex: none; min-width: 300px; }" });
  assert.notDeepEqual(await broken(page), []);
  await page.close();
});

test("tiles are equally wide on a line: four on a desk, two on a phone", async () => {
  const tiles = ".xtmd-card";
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

test("a split's side part goes on top on a phone when it is said to come first", async () => {
  const page = await at(360, `@@@\n${SPLIT.replace("@split", "@split(side_first = true)")}`);
  const [m, s] = await Promise.all(["Main", "Side"].map((t) => page.getByText(t, { exact: true }).boundingBox()));
  assert.ok(s.y < m.y, JSON.stringify({ m, s }));
  await page.close();
});

test("a split folds by the room it has, not by the page: under one another in a narrow column of a wide page", async () => {
  const sides = async (width, text, nth) => {
    const page = await at(width, `@@@\n${text}`);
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
  const page = await at(1280, `@@@\n${frame("")}\n${frame(", gap = space.XL")}\n${frame("")}`);
  const b = await boxes(page, ".xtmd-label");
  const gaps = [0, 2, 4].map((k) => b[k + 1].x - (b[k].x + b[k].w));
  assert.ok(Math.abs(gaps[0] - 8) <= 1 && Math.abs(gaps[1] - 32) <= 1 && Math.abs(gaps[2] - 8) <= 1, JSON.stringify(gaps));
  await page.close();
});

test("a frame gives its spare room to its first child with room.TO(1), and to none of them when it is left out", async () => {
  const frame = (room) => `@frame(direction = direction.ACROSS${room}) {\n    @label(value = "A");\n    @label(value = "B");\n}\n`;
  const page = await at(800, `@@@\n${frame("")}\n${frame(", room = room.TO(1)")}`);
  const b = await boxes(page, ".xtmd-label");
  const [paper] = await boxes(page, ".xtmd-root");
  assert.ok(b[1].x + b[1].w < paper.x + 100, JSON.stringify(b));
  assert.ok(Math.abs(b[3].x + b[3].w - (paper.x + paper.w)) <= 1, JSON.stringify({ b, paper }));
  await page.close();
});

test("an icon stays beside its text where the text wraps, with narrow.KEEP", async () => {
  const page = await at(320, `@@@\n@frame(direction = direction.ACROSS, narrow = narrow.KEEP) {\n    @icon(name = glyph.CHECK);\n    @label(value = "A sentence that is a good deal longer than the page is wide");\n}\n`);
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
