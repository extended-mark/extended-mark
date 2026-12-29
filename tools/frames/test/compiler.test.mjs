// The compiler's check held to the trial's, which was held to a browser: the same frames, asked of both. The compiler
// takes a large text and a button a little wider than the trial does, as Android draws them, so it may refuse a few
// more; one the trial refuses it may never let through.

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { check } from "../check.mjs";
import { random, seeded, written } from "../frames.mjs";
import { page } from "../pages.mjs";

const repo = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const bin = process.env.XTMD_BINARY ?? ["release", "debug"].map((k) => join(repo, "compiler/target", k, "xtmd")).find(existsSync);

/** Which of the frames the compiler refuses, each with what it says. */
function refused(frames) {
  const { source, lines } = page(frames);
  const file = join(mkdtempSync(join(tmpdir(), "xtmd-frames-")), "page.xtmd");
  writeFileSync(file, source);
  const r = spawnSync(bin, ["check", file], { encoding: "utf8", maxBuffer: 1 << 28 });
  const said = `${r.stdout}${r.stderr}`;
  const out = new Map();
  for (const [, line, code, message] of said.matchAll(/page\.xtmd:(\d+):\d+: error\[([^\]]+)\]: (.*)/g)) {
    assert.match(code, /^frames\./, `${message}\n${source.split("\n")[line - 1]}`);
    const k = lines.findIndex(([a, b]) => line >= a && line <= b);
    out.set(k, `${code}: ${message}`);
  }
  assert.ok(out.size || r.status === 0, said);
  return out;
}

test("the frames written by hand are refused as they should be", () => {
  const got = refused(written.map(([, , f]) => f));
  assert.deepEqual(written.filter(([, holds], k) => holds === got.has(k)).map(([name]) => name), []);
});

test("of random frames, the compiler refuses each the trial does, and few more", () => {
  const next = seeded(9001);
  const frames = Array.from({ length: 600 }, () => random(next));
  const got = refused(frames);
  const trial = frames.map((f) => check(f).length > 0);
  const through = frames.filter((_, k) => trial[k] && !got.has(k));
  const more = frames.filter((_, k) => !trial[k] && got.has(k));
  assert.equal(through.map((f) => JSON.stringify(f)).join("\n"), "");
  const good = trial.filter((t) => !t).length;
  assert.ok(good > 200 && good < 550, `${good} good of ${frames.length}`);
  assert.ok(more.length <= good * 0.05, `${more.length} of ${good}: ${more.map((f) => JSON.stringify(f)).join("\n")}`);
  console.log(`${frames.length} frames: ${frames.length - good} refused by the trial, ${more.length} more by the compiler`);
});
