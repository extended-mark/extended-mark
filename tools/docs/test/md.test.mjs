import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { docs, stale } from "../md.mjs";

const repo = join(dirname(fileURLToPath(import.meta.url)), "../../..");

test("every .md in docs is what its .xtmd makes", () => {
  assert.deepEqual(stale(), []);
});

test("a changed source, a changed .md and an .md alone are each named", () => {
  const dir = mkdtempSync(join(tmpdir(), "docs-"));
  try {
    writeFileSync(join(dir, "a.xtmd"), "# A\n\nOne.\n");
    const [a] = docs(dir);
    assert.match(a.text, /^# A\n\nOne\.\n\n<!-- Made from a\.xtmd /);
    assert.equal(stale(dir).length, 1);
    writeFileSync(a.file, a.text);
    assert.deepEqual(stale(dir), []);
    writeFileSync(join(dir, "a.xtmd"), "# A\n\nTwo.\n");
    writeFileSync(join(dir, "b.md"), "# B\n");
    assert.deepEqual(stale(dir).map((s) => s.replace(/^\S*\//, "").replace(/ makes$|\S*\/(?=a\.xtmd)/g, "")), ["a.md isn't what a.xtmd", "b.md has no .xtmd"]);
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("every way to install it is in the Markdown, where the page shows one at a time", () => {
  const md = readFileSync(join(repo, "docs/guides/start.md"), "utf8");
  for (const w of ["npm i -g extended-mark", "install.sh", "install.ps1", "cargo install xtmd"]) assert.ok(md.includes(w), w);
});

test("no link in the docs leads to a file that isn't there", () => {
  const lost = [];
  for (const { file, text } of docs()) for (const [, to] of text.replace(/^(`{3,})[\s\S]*?^\1$/gm, "").replace(/`[^`]*`/g, "").matchAll(/\]\(<([^>#]+)[^>]*>\)/g)) if (!/^[a-z]+:/.test(to) && !existsSync(resolve(dirname(file), to))) lost.push(`${file}: ${to}`);
  assert.deepEqual(lost, []);
});
