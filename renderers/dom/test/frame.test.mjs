// core's `frame` in a page, in Chromium: what compiles holds on every page from 320 wide, and what the page draws is
// what the compiler took it for.

import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { LEAST, need, widest } from "@extended-mark/widgets";
import { ir, launch, open, repo } from "./browser.mjs";
import { broken } from "./layout.mjs";

let browser;
before(async () => {
  browser = await launch();
});
after(() => browser.close());

const PAGE = `$state {
    plan: text = "Basic";
    said: text = "";
    size: int 0..10 = 4;
    names: list<text> = ["Ana", "Benedikt", "Charlotte-Alexandra", "Dee"];
}

widget tile(label: text, value: text) {
    view {
        @flex(gap = space.S, pad = space.L, stroke = color.LINE) {
            @label(value = label);
            @label(value = value, size = text_size.LARGE);
        }
    }
}

frame check_line(said: text) {
    view {
        @frame(direction = direction.ACROSS, narrow = narrow.KEEP) {
            @icon(name = glyph.CHECK);
            @label(value = said);
        }
    }
}
@@@
@frame(direction = direction.ACROSS, align = align.STRETCH) {
    @tile(label = "Orders today", value = "1,284");
    @tile(label = "Waiting", value = "36");
    @tile(label = "Returns this week", value = "12");
}

@frame(columns = 2) {
    @tile(label = "Orders", value = "1,284");
    @tile(label = "Waiting", value = "36");
    @tile(label = "Returns", value = "12");
}

@frame(direction = direction.ACROSS, narrow = narrow.KEEP, room = room.TO(1), align = align.CENTER) {
    @label(value = "A long sentence that says what this row is about, and goes on another line where it must.");
    @press(label = "Change");
}

@frame(direction = direction.ACROSS) {
    @for (n in $state.names) {
        @press(label = n, kind = press_kind.TAB, selected = $state.plan == n, click = fn() { $state.plan = n; });
    }
}

@frame(direction = direction.ACROSS, narrow = narrow.STACK) {
    @field(value = $state.said, label = "Name");
    @field(value = $state.said, label = "Town");
    @field(value = $state.said, label = "Street");
}

@frame(direction = direction.ACROSS, narrow = narrow.SCROLL) {
    @for (n in $state.names) {
        @tile(label = n, value = "Lorem ipsum dolor sit amet, consectetur adipiscing");
    }
}

@check_line(said = "Everything that was asked for is here, and it was looked at twice.");

@frame(align = align.CENTER) {
    @slider(value = $state.size, label = "Size");
    @press(label = "Save");
}
`;

async function at(width) {
  const page = await open(browser, ir(PAGE), { context: { viewport: { width, height: 900 } } });
  await page.addStyleTag({ content: "body { width: auto !important; max-width: 1040px; margin: 0 auto !important; box-sizing: border-box; }" });
  return page;
}

const boxes = (page, k) => page.locator(".xtmd-frame").nth(k).evaluate((f) => [...f.children].map((c) => {
  const b = c.getBoundingClientRect();
  return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) };
}));

test("nothing in a page of frames overlaps, sticks out, is squeezed or cut off, from 320 to 1280 wide", async () => {
  for (const width of [320, 360, 480, 600, 768, 1024, 1280]) {
    const page = await at(width);
    assert.deepEqual([await broken(page), page.errors], [[], []], `at ${width}`);
    await page.close();
  }
});

test("a frame's children stand as it says, on a phone and on a desk", async () => {
  for (const [width, lines] of [[320, 2], [1280, 1]]) {
    const page = await at(width);
    const tiles = await boxes(page, 0);
    assert.equal(new Set(tiles.map((b) => b.y)).size, lines, `tiles at ${width}: ${JSON.stringify(tiles)}`);
    // columns line up, two on a line, at any width; a child is as wide as its column, and what it draws too
    const columns = await boxes(page, 1);
    assert.deepEqual([new Set(columns.map((b) => b.x)).size, new Set(columns.map((b) => b.w)).size], [2, 1]);
    const [item, inside] = await page.locator(".xtmd-frame").nth(1).locator(".xtmd-frame-item").first().evaluate((i) => [i, i.firstElementChild].map((e) => e.getBoundingClientRect().width));
    assert.ok(Math.abs(item - inside) < 1, `${inside} in ${item}`);
    // the room left over goes to the sentence, so the button ends where the frame does
    const row = await boxes(page, 2);
    const frame = await page.locator(".xtmd-frame").nth(2).boundingBox();
    assert.ok(Math.abs(row[1].x + row[1].w - frame.x - frame.width) <= 1, JSON.stringify(row));
    // three fields beside one another, or all under one another: never two and one
    assert.equal(new Set((await boxes(page, 4)).map((b) => b.y)).size, width === 320 ? 3 : 1);
    await page.close();
  }
});

test("a frame that scrolls keeps its children on one line, and the page itself doesn't scroll sideways", async () => {
  const page = await at(320);
  assert.equal(new Set((await boxes(page, 5)).map((b) => b.y)).size, 1);
  assert.ok(await page.locator(".xtmd-frame").nth(5).evaluate((f) => f.scrollWidth > f.clientWidth));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.close();
});

test("the arrow keys move through tabs in a frame", async () => {
  const page = await at(800);
  const tabs = page.locator("[role=tablist] [role=tab]");
  await tabs.first().focus();
  await page.keyboard.press("ArrowRight");
  assert.equal(await page.evaluate(() => document.activeElement.textContent), "Benedikt");
  await page.close();
});

test("the web takes each of core's widgets to need what core says", () => {
  const said = {};
  for (const f of ["blocks", "controls", "gfx", "layout"]) {
    const src = readFileSync(join(repo, "core", `${f}.xtmdpack`), "utf8");
    for (const [, name, body] of src.matchAll(/^extern widget (\w+)([\s\S]*?)^}/gm)) {
      const m = /^ {4}least ([\d.]+)(?: for (\w+))?(?: \+ ([\d.]+))?;$/m.exec(body);
      if (m) said[`core/${name}`] = [Number(m[1]), m[2] ?? "", Number(m[3] ?? 0)];
    }
  }
  const ours = Object.fromEntries(Object.entries(LEAST).map(([k, [w, of, beside]]) => [k, [w, of ?? "", beside ?? 0]]));
  assert.ok(Object.keys(said).length > 15);
  assert.deepEqual(ours, said);
});

test("a text is taken to be as wide as the compiler takes it", () => {
  const texts = JSON.parse(readFileSync(join(repo, "tools/frames/texts.json"), "utf8"));
  assert.deepEqual(texts.filter((t) => Math.abs(widest(t.text, t.bold) - t.widest) > 0.01).map((t) => t.text), []);
});

test("what a frame needs is added up from its children", () => {
  const label = (value) => ({ id: value, widget: "core/label", inputs: { value: { text: value } } });
  const field = { id: "f", widget: "core/field", inputs: {} };
  const frame = (narrow, ...kids) => ({ id: "x", widget: "core/frame", inputs: { direction: { case: { enum: "core/direction", name: "ACROSS" } }, narrow: { case: { enum: "core/narrow", name: narrow } }, children: { nodes: kids } } });
  assert.equal(need(frame("KEEP", field, field)), 128 + 8 + 128);
  assert.equal(need(frame("WRAP", field, label("Hi"))), 128);
  // a frame in it: more room between
  assert.equal(need(frame("KEEP", frame("WRAP", field), field)), 128 + 16 + 128);
});
