// What can be drawn of a document that is still arriving: src/stream.ts, and every prefix of a real answer compiled.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { build } from "esbuild";
import { Compiler } from "@extended-mark/wasm";

const at = (f) => new URL(f, import.meta.url);
const made = await build({ entryPoints: [at("../src/stream.ts").pathname], bundle: true, write: false, format: "esm" });
const { whole } = await import(`data:text/javascript;base64,${Buffer.from(made.outputFiles[0].contents).toString("base64")}`);

test("nothing is drawn of definitions, and prose is drawn to its last word", () => {
  assert.equal(whole("import blocks;\n\n$state {\n"), undefined);
  assert.equal(whole("import blocks;\n@@@\n"), undefined);
  assert.equal(whole("import blo"), undefined);
  assert.equal(whole("# Hel"), "# Hel\n");
  assert.equal(whole("# Hello\nThere"), "# Hello\nThere\n");
  assert.equal(whole("@@@\n@card {\n    A room is"), "@@@\n@card {\n    A room is\n}\n", "in a block too");
});

test("what of a line may still be something else waits, and marks are closed", () => {
  for (const [line, shown] of [
    ["**One hund", "**One hund**"], ["It is **", "It is"], ["It is **so*", "It is **so**"], ["Run `npm i", "Run `npm i`"], ["You owe \\{$state.a", "You owe"], ["See [the do", "See"], ["See [the docs](https://x", "See"],
  ]) assert.equal(whole(`Hi\n\n${line}`), `Hi\n\n${shown}\n`, line);
  for (const line of ["#", "-", "@pre", "@", "}", "|", "| a", "```", "\\"]) assert.equal(whole(`Hi\n${line}`), "Hi\n", line);
});

test("open blocks are ended, and a call that is half there is left out", () => {
  assert.equal(whole('@@@\n@card {\n    @label(value = "a {");\n    @press(\n        label = "x",\n'), '@@@\n@card {\n    @label(value = "a {");\n}\n');
  assert.equal(whole("@@@\n@card {\n    Hi\n}\nBye\n"), "@@@\n@card {\n    Hi\n}\nBye\n");
  assert.equal(whole("Hi\n```\n@card {\n"), "Hi\n", "a code fence is whole once it is closed");
});

test("a real answer is a page from its heading on, at every piece", async () => {
  const compiler = await Compiler.load();
  const packs = [{ path: "blocks/blocks.xtmdpack", text: readFileSync(at("../../../examples/blocks/blocks.xtmdpack"), "utf8") }];
  const { pieces } = JSON.parse(readFileSync(at("./recorded/poll.json"), "utf8"));
  let text = "";
  let drawn = 0;
  for (const [, piece] of pieces) {
    const part = whole((text += piece));
    if (part === undefined) continue;
    drawn++;
    assert.deepEqual(compiler.build("page.xtmd", part, packs).diagnostics.filter((d) => d.severity === "error"), [], part);
  }
  assert.ok(drawn > 20, String(drawn));
  assert.ok(compiler.build("page.xtmd", text, packs).ir);
});

test("the answer on Home is a page wherever it is cut, and none of its words waits for the end of its line", async () => {
  const compiler = await Compiler.load();
  const packs = [{ path: "blocks/blocks.xtmdpack", text: readFileSync(at("../../../examples/blocks/blocks.xtmdpack"), "utf8") }];
  const answer = readFileSync(at("../pages/answer.xtmd"), "utf8");
  const from = answer.indexOf("@@@\n") + 4;
  const broken = new Set();
  // every third letter: words are cut everywhere, and marks in the middle
  const seen = new Set();
  for (let k = from + 3; k <= answer.length; k += 3) {
    const part = whole(answer.slice(0, k));
    if (!part || seen.has(part)) continue;
    seen.add(part);
    if (!compiler.build("page.xtmd", part, packs).ir) broken.add(part.slice(-60));
  }
  assert.deepEqual([...broken], []);
  const prose = answer.indexOf("A room is far darker") + "A room is far darker".length;
  assert.match(whole(answer.slice(0, prose)), /A room is far darker\n$/);
});
