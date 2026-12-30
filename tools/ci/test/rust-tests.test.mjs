import { test } from "node:test";
import assert from "node:assert/strict";
import { counts, pool, programs, shard, split } from "../rust-tests.mjs";

const artifact = (more) => JSON.stringify({ reason: "compiler-artifact", manifest_path: "/r/compiler/xtmd/Cargo.toml", target: { name: "cli" }, profile: { test: true }, executable: "/t/cli-1", ...more });

test("the test programs are those cargo built as tests", () => {
  const printed = [artifact(), artifact({ profile: { test: false }, executable: "/t/xtmd" }), artifact({ executable: null }), JSON.stringify({ reason: "build-finished" }), "a warning"].join("\n");
  assert.deepEqual(programs(printed), [{ name: "xtmd/cli", file: "/t/cli-1", dir: "/r/compiler/xtmd" }]);
});

test("every result line of a program counts", () => {
  assert.deepEqual(counts("test result: ok. 3 passed; 0 failed; 1 ignored; 0 measured\nx\ntest result: FAILED. 2 passed; 1 failed; 0 ignored; 0 measured\n"), { passed: 5, failed: 1, ignored: 1 });
  assert.deepEqual(counts("killed"), { passed: 0, failed: 0, ignored: 0 });
});

test("the shares are every program, each once, and none has all the long ones", () => {
  const all = ["xtmd/migrate_032 (first_half)", "xtmd/migrate_previous", "xtmd/decompile", "xtmd/cli_checks", "xtmd/order", "rust/host", "egui/doc"].map((name) => ({ name }));
  const [a, b] = [shard(all, 1, 2), shard(all, 2, 2)];
  assert.deepEqual([...a, ...b].map((p) => p.name).sort(), all.map((p) => p.name).sort());
  assert.equal(a[0].name, "xtmd/migrate_032 (first_half)", "the longest first");
  const long = ["xtmd/migrate_previous", "xtmd/decompile", "xtmd/cli_checks"];
  for (const s of [a, b]) assert.ok(s.some((p) => long.includes(p.name)) && !long.every((n) => s.some((p) => p.name === n)), s.map((p) => p.name).join(" "));
  assert.deepEqual(shard(all, 1, 1).length, all.length);
});

test("a long program is two jobs, one with the tests of a name and one with every other", () => {
  const all = split([{ name: "xtmd/migrate_032", file: "a" }, { name: "xtmd/order", file: "b" }]);
  assert.deepEqual(all.map((p) => [p.name, p.args]), [["xtmd/migrate_032 (first_half)", ["first_half"]], ["xtmd/migrate_032 (the rest)", ["--skip", "first_half"]], ["xtmd/order", undefined]]);
  assert.notDeepEqual(shard(all, 1, 2).map((p) => p.file), shard(all, 2, 2).map((p) => p.file), "on two machines");
  assert.ok(shard(all, 1, 2)[0].name !== shard(all, 2, 2)[0].name);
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
