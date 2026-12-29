import { test } from "node:test";
import assert from "node:assert/strict";
import { counts, pool, programs } from "../rust-tests.mjs";

const artifact = (more) => JSON.stringify({ reason: "compiler-artifact", manifest_path: "/r/compiler/xtmd/Cargo.toml", target: { name: "cli" }, profile: { test: true }, executable: "/t/cli-1", ...more });

test("the test programs are those cargo built as tests", () => {
  const printed = [artifact(), artifact({ profile: { test: false }, executable: "/t/xtmd" }), artifact({ executable: null }), JSON.stringify({ reason: "build-finished" }), "a warning"].join("\n");
  assert.deepEqual(programs(printed), [{ name: "xtmd/cli", file: "/t/cli-1", dir: "/r/compiler/xtmd" }]);
});

test("every result line of a program counts", () => {
  assert.deepEqual(counts("test result: ok. 3 passed; 0 failed; 1 ignored; 0 measured\nx\ntest result: FAILED. 2 passed; 1 failed; 0 ignored; 0 measured\n"), { passed: 5, failed: 1, ignored: 1 });
  assert.deepEqual(counts("killed"), { passed: 0, failed: 0, ignored: 0 });
});

test("so many at once, and every one", async () => {
  let now = 0;
  let most = 0;
  const ran = [];
  await pool([1, 2, 3, 4, 5], 2, async (k) => {
    most = Math.max(most, ++now);
    await new Promise((ok) => setTimeout(ok, 5));
    ran.push(k);
    now--;
  });
  assert.deepEqual([most, ran.sort()], [2, [1, 2, 3, 4, 5]]);
});
