// FRAMES.md, stage 2: the trial check of tools/frames held against Chromium. The thousands of random frames are
// `node tools/frames/run.mjs`; here a few of them, and the ones written by hand, stand guard.

import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { launch } from "./browser.mjs";
import { compare, randoms, sum } from "../../../tools/frames/run.mjs";
import { CONTENTS, draw, leaves, paper } from "../../../tools/frames/drawn.mjs";
import { written } from "../../../tools/frames/frames.mjs";

let browser;
before(async () => {
  browser = await launch();
});
after(() => browser.close());

const said = (fs) => fs.map((f) => `${f.name}: ${JSON.stringify((f.broken[0] ?? f.errors[0]))}`).join("\n");

test("of the frames written by hand, those the check lets through are whole at every width, and those it refuses break", async () => {
  const s = sum(await compare(browser, written.map(([name, , frame]) => ({ name, frame }))));
  assert.deepEqual([said(s.past), said(s.wrong)], ["", ""]);
});

test("no random frame gets past the check and breaks, and at most 1 good one in 20 is refused", async () => {
  const s = sum(await compare(browser, randoms(100, 5001)));
  assert.equal(said(s.past), "");
  assert.ok(s.refused > 10 && s.good > 40, `${s.refused} refused, ${s.good} good`);
  assert.ok(s.wrong.length <= s.good / 20, said(s.wrong));
});

test("what the reader sets at 200 % holds too, on a page twice as wide", async () => {
  const s = sum(await compare(browser, [...written.map(([name, , frame]) => ({ name, frame })), { name: "a slider in the middle", frame: { dir: "down", align: "center", kids: [{ kind: "slider" }] } }], { text: 32, widths: [640, 1280] }));
  assert.equal(said(s.past), "");
});

test("the measuring sees what is broken: an overflow, a squeezed column, a picture too small", async () => {
  const { root, fill } = await leaves(browser);
  const page = await paper(browser, root);
  const text = { kind: "text" };
  const cases = [
    { dir: "down", kids: [{ kind: "text", wrap: false }] },
    { dir: "across", shares: [9, 1], kids: [text, text] },
    { dir: "across", shares: [9, 1], kids: [text, { kind: "image" }] },
    { dir: "down", kids: [text] },
  ].map((frame) => ({ frame, content: CONTENTS.long, hold: false }));
  const got = (await draw(page, cases, fill, { widths: [320] })).map((x) => (x[320] ?? []).join("; "));
  assert.match(got[0], /runs over its box|sticks out/);
  assert.match(got[1], /squeezed/);
  assert.match(got[2], /image is \d+ wide/);
  assert.equal(got[3], "");
  await page.close();
});

test("a word longer than a button breaks inside its edge", async () => {
  const { root, fill } = await leaves(browser);
  const page = await paper(browser, root);
  const cases = ["button", "tick"].map((kind) => ({ frame: { dir: "down", align: "end", kids: [{ kind }] }, content: CONTENTS.word }));
  assert.deepEqual(await draw(page, cases, fill, { widths: [320, 390] }), [{}, {}]);
  await page.close();
});
