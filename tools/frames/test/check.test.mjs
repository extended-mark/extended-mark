// The trial check on its own, without a browser: what it adds up, what it refuses, and what it says to do.

import { test } from "node:test";
import assert from "node:assert/strict";
import { EM, check, need, widest } from "../check.mjs";
import { random, seeded, written } from "../frames.mjs";
import { html } from "../css.mjs";
import { readFileSync } from "node:fs";
import { texts } from "../texts.mjs";

const text = { kind: "text" };
const field = { kind: "field" };

for (const [name, good, frame] of written) test(`${name}: ${good ? "is good" : "is refused"}`, () => assert.deepEqual(check(frame).length === 0, good, JSON.stringify(check(frame))));

test("widths are added up from the inside out, with the room between and around", () => {
  assert.equal(need({ dir: "across", narrow: "keep", gap: 8, kids: [text, field] }), 5 * EM + 8 + 8 * EM);
  assert.equal(need({ dir: "across", narrow: "wrap", gap: 8, kids: [text, field] }), 8 * EM);
  assert.equal(need({ dir: "down", card: true, pad: 4, kids: [text] }), 5 * EM + 2 * 4 + 2 * 17);
  assert.equal(need({ dir: "down", columns: 3, gap: 8, kids: [text] }), 3 * 5 * EM + 16);
  assert.equal(need({ dir: "across", shares: [3, 1], gap: 8, kids: [text, text] }), 4 * 5 * EM + 8);
  assert.equal(need({ dir: "across", narrow: "keep", each: true, kids: [text] }), Infinity);
});

test("the innermost frame that needs too much is named, with the way out, and not what holds it", () => {
  const inner = { dir: "across", narrow: "keep", kids: [field, field, field] };
  const errors = check({ dir: "down", kids: [text, { dir: "down", card: true, kids: [inner] }] });
  assert.deepEqual(errors.map((e) => [e.at, e.gets, e.fix]), [["frame.1.0", 288 - 34, "leave out what keeps them on one line, so that they wrap"]]);
});

test("boxes held too narrow by their shares are the shares' fault, and not each box's", () => {
  const box = { dir: "down", card: true, kids: [text] };
  assert.deepEqual(check({ dir: "across", shares: [1, 1, 1, 1], kids: [box, box, box, box] }).map((e) => [e.at, e.fix]), [["frame", "leave the shares out, so that they wrap"]]);
  assert.deepEqual(check({ dir: "down", columns: 4, kids: [box] }).map((e) => [e.at, e.fix]), [["frame", "take fewer columns"]]);
});

test("a short text needs no more than its own width, and one that isn't known the least that can be read", () => {
  assert.ok(need({ kind: "text", text: "12" }) < 2 * EM);
  assert.equal(need({ kind: "text", text: "a sentence that goes on" }), 5 * EM);
  assert.equal(need({ kind: "text", wrap: false }), Infinity);
  assert.ok(Number.isFinite(need({ kind: "text", wrap: false, max: 8 })));
  assert.ok(widest("東京") > widest("ab") && widest("W", true) > widest("W"));
});

test("a frame is the same for the same seed, and is written out as HTML that says what a child is held to", () => {
  assert.deepEqual(random(seeded(7)), random(seeded(7)));
  const out = html({ dir: "across", narrow: "keep", kids: [field, { kind: "text", text: "Tea" }] }, { fill: (n) => n.kind });
  assert.match(out, /min-width:calc\(8\.000 \* var\(--xtmd-font-body-size\)\)/);
  assert.match(out, /min-width:max-content/);
});

test("texts.json, which egui and Android measure, says what the check says now", () => {
  assert.deepEqual(JSON.parse(readFileSync(new URL("../texts.json", import.meta.url), "utf8")), texts);
});
