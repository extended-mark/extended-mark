import { test } from "node:test";
import assert from "node:assert/strict";
import { brief, requests, sum, tries } from "../score.mjs";

test("every request has a name of its own, something to look for, and steps the score knows", () => {
  assert.equal(new Set(requests.map((r) => r.id)).size, requests.length);
  for (const r of requests) {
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
