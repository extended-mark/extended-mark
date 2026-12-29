import { test } from "node:test";
import assert from "node:assert/strict";
import { brief, held, left, requests, spaced, sum, tries } from "../score.mjs";

test("every request has a name of its own, something to look for, and steps the score knows", () => {
  const all = [...requests, ...held];
  assert.equal(new Set(all.map((r) => r.id)).size, all.length);
  for (const r of all) {
    assert.ok((r.says?.length ?? 0) + (r.does?.length ?? 0) > 0, r.id);
    for (const w of Object.keys(r.has ?? {})) assert.ok(["button", "field", "slider"].includes(w), `${r.id}: ${w}`);
    for (const [verb, name] of r.does ?? []) {
      assert.ok(["press", "tick", "fill", "slide", "says", "hides"].includes(verb), `${r.id}: ${verb}`);
      assert.equal(typeof name, "string");
    }
  }
});

test("the brief carries the request and names the command", () => {
  assert.match(brief("A page about tea."), /A page about tea\.[\s\S]*\.\/xtmd check page\.xtmd/);
});

test("a page checked twice without a change is one try", () => {
  const texts = { a: "1", b: "1", c: "2", d: "1" };
  assert.deepEqual(tries(["a", "b", "c", "d"], (f) => texts[f], (f) => f), ["a", "c", "d"]);
});

test("the sum: first time, in the end, all right, the middle number of tries, and each error once a page", () => {
  const page = { compiles: true, lacks: [], broken: [], firstCodes: [], codes: [] };
  const s = sum([
    { ...page, cleanAt: 1 },
    { ...page, cleanAt: 3, firstCodes: ["x", "y"], codes: ["x", "y", "z"], lacks: ["doesn't say \"a\""] },
    { ...page, cleanAt: 4, firstCodes: ["x"], codes: ["x"], broken: ["at 360: it sticks out"] },
    { ...page, cleanAt: null, compiles: false, firstCodes: ["x"], codes: ["x"] },
  ]);
  assert.deepEqual([s.requests, s.firstTime, s.inTheEnd, s.doesWhatWasAsked, s.tidy, s.allRight, s.triesToClean], [4, 1, 3, 2, 2, 1, 3]);
  assert.deepEqual(s.firstErrors, { x: 3, y: 1 });
  assert.deepEqual(s.errors, { x: 3, y: 1, z: 1 });
  assert.equal(sum([]).triesToClean, null);
});

test("the brief sends to the guide only when there is one", () => {
  assert.doesNotMatch(brief("x"), /GUIDE\.md|blocks/);
  assert.match(brief("x", true), /Read GUIDE\.md first[\s\S]*the blocks pack/);
});

test("room and sizes set by hand are counted, and what a block is given is not", () => {
  assert.equal(spaced('@row(gap = space.S, pad = space.M) {\n    @max_size(width = size.L) {\nlet n: int = page.width == width.NARROW ? 1 : 2;'), 4);
  assert.equal(spaced('@tile(label = "Gap", value = "3");\n@frame(direction = direction.ACROSS) {'), 0);
});

test("in the pairs each run is on the left about as often as the other", () => {
  const n = requests.filter((r) => left(r.id)).length;
  assert.ok(n >= 10 && n <= 20, String(n));
});

test("the tokens are the mean of the pages that have them", () => {
  const page = { cleanAt: 1, compiles: true, lacks: [], broken: [], firstCodes: [], codes: [], spaced: 2 };
  const s = sum([{ ...page, tokens: 10 }, { ...page, tokens: 20 }, { ...page, tokens: null }]);
  assert.deepEqual([s.tokensEach, s.spacedByHand], [15, 6]);
});

test("a streamed answer's text is read whole, wherever its chunks are cut", async () => {
  const { unfenced, words } = await import("../stream.mjs");
  assert.equal(unfenced("```xtmd\n# A\n```"), "# A\n");
  assert.equal(unfenced("# A\n```\nb\n```\n"), "# A\n```\nb\n```\n");
  const line = (delta) => `data: ${JSON.stringify({ choices: [{ delta }] })}\n\n`;
  const all = `${line({ reasoning: "hm" })}${line({ content: "# A" })}${line({ content: "\n" })}data: [DONE]\n\n`;
  for (let cut = 0; cut <= all.length; cut++) {
    const one = words("", all.slice(0, cut));
    const two = words(one.rest, all.slice(cut));
    assert.equal(one.text + two.text, "# A\n", `cut at ${cut}`);
  }
});
