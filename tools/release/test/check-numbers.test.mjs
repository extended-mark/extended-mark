// The release's check of an xtmd program's numbers: what it asks is exact, and a program that adds wrongly is told.

import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { sums, wrong } from "../check-numbers.mjs";

/** A program that answers each sum as `answer` does. */
function program(answer) {
  const file = join(mkdtempSync(join(tmpdir(), "check-numbers-")), "xtmd");
  const said = sums().map((s, k) => `sum${k}: ${answer(s, k)} end`).join("\n\n");
  writeFileSync(file, `#!/usr/bin/env node\nprocess.stdout.write(${JSON.stringify(said)});\n`);
  chmodSync(file, 0o755);
  return file;
}

test("every sum fits decimal128 exactly, and some are past where its zeros are written out", () => {
  for (const s of sums()) {
    const digits = s.want.replace("-", "");
    assert.ok(digits.replace(/0+$/, "").length <= 34, s.name);
    assert.ok(digits.length <= 6145, s.name);
  }
  assert.ok(sums().filter((s) => s.want.replace("-", "").length > 6112).length >= 10);
});

test("a program that is right passes, and one that is wrong is told which sums", () => {
  assert.deepEqual(wrong(program((s) => s.want)), []);
  assert.deepEqual(wrong(program((s, k) => (k === 3 ? `${s.want.slice(0, -1)}1` : s.want))), [sums()[3].name]);
});
