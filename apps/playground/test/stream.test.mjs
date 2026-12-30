// The answer on Home, and one a model wrote, compiled while they arrive: a page at every piece of them.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Compiler } from "@extended-mark/wasm";

const at = (f) => new URL(f, import.meta.url);
const compiler = await Compiler.load();
const arriving = (text) => compiler.build("page.xtmd", text, [], { streaming: true });

test("a real answer is a page from its heading on, at every piece", () => {
  const { pieces } = JSON.parse(readFileSync(at("./recorded/poll.json"), "utf8"));
  let text = "";
  let drawn = 0;
  for (const [, piece] of pieces) {
    const made = arriving((text += piece));
    assert.deepEqual(made.diagnostics.filter((d) => d.severity === "error"), [], text);
    if (made.ir) drawn++;
    else assert.equal(drawn, 0, "a page that was there is gone");
  }
  assert.ok(drawn > 20, String(drawn));
  assert.ok(compiler.build("page.xtmd", text).ir);
});

test("the answer on Home is a page wherever it is cut, and none of its words waits for the end of its line", () => {
  const answer = readFileSync(at("../pages/answer.xtmd"), "utf8");
  // every third letter: words are cut everywhere, and marks in the middle
  for (let k = answer.indexOf("@@@\n") + 7; k <= answer.length; k += 3) assert.ok(arriving(answer.slice(0, k)).ir, answer.slice(k - 60, k));
  const prose = answer.indexOf("A room is far darker") + "A room is far darker".length;
  assert.match(JSON.stringify(arriving(answer.slice(0, prose)).ir), /A room is far darker"/);
});
