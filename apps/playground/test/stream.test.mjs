// What can be drawn of a document that is still arriving: src/stream.ts, and every prefix of a real answer compiled.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { build } from "esbuild";
import { Compiler } from "@extended-mark/wasm";

const at = (f) => new URL(f, import.meta.url);
const made = await build({ entryPoints: [at("../src/stream.ts").pathname], bundle: true, write: false, format: "esm" });
const { whole, unwrapped } = await import(`data:text/javascript;base64,${Buffer.from(made.outputFiles[0].contents).toString("base64")}`);

test("nothing is drawn of definitions, and prose is drawn line by line", () => {
  assert.equal(whole("import blocks;\n\n$state {\n"), undefined);
  assert.equal(whole("import blocks;\n@@@\n"), undefined);
  assert.equal(whole("# Hel"), undefined, "a line that may go on");
  assert.equal(whole("# Hello\nThere"), "# Hello\n");
});

test("open blocks are ended, and a call that is half there is left out", () => {
  assert.equal(whole('@@@\n@card {\n    @label(value = "a {");\n    @press(\n        label = "x",\n'), '@@@\n@card {\n    @label(value = "a {");\n}\n');
  assert.equal(whole("@@@\n@card {\n    Hi\n}\nBye\n"), "@@@\n@card {\n    Hi\n}\nBye\n");
  assert.equal(whole("Hi\n```\n@card {\n"), "Hi\n", "a code fence is whole once it is closed");
});

test("a code fence around an answer is taken off, while it arrives too", () => {
  assert.equal(unwrapped("``"), "");
  assert.equal(unwrapped("```xtmd\n# A"), "# A");
  assert.equal(unwrapped("```xtmd\n# A\n```\n"), "# A\n");
  assert.equal(unwrapped("# A\n```\ncode\n```\n"), "# A\n```\ncode\n```\n");
});

test("a real answer is a page from its heading on, at every piece", async () => {
  const compiler = await Compiler.load();
  const packs = [{ path: "blocks/blocks.xtmdpack", text: readFileSync(at("../../../examples/blocks/blocks.xtmdpack"), "utf8") }];
  const { pieces } = JSON.parse(readFileSync(at("../src/recorded/poll.json"), "utf8"));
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
