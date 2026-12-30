// Rust's tests, as `cargo test --workspace --no-fail-fast` runs them, but with the test programs side by side: cargo
// starts one when the one before it is done, and most hold one long test.
//
//   node tools/ci/rust-tests.mjs [--at-once 4] [--shard 1/2] [--least 300]
//
// --shard runs one share of the programs, shared out by how long they take, so that several machines run them all.
// It says how long the build and the tests took, and the slowest programs. A program that fails has its output shown.
// --least fails when fewer tests than that ran, so that a list gone empty isn't a pass.

import { execFileSync, spawn } from "node:child_process";
import { availableParallelism } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const compiler = join(dirname(fileURLToPath(import.meta.url)), "../../compiler");

/** The test programs in what `cargo test --no-run --message-format=json` prints: each with its crate's folder. */
export function programs(printed) {
  const out = [];
  for (const line of printed.split("\n")) {
    if (!line.startsWith("{")) continue;
    const m = JSON.parse(line);
    if (m.reason === "compiler-artifact" && m.profile.test && m.executable) out.push({ name: `${basename(dirname(m.manifest_path))}/${m.target.name}`, file: m.executable, dir: dirname(m.manifest_path) });
  }
  return out;
}

/** How long the slow programs take on CI's machine, in seconds, to share them out and to start the longest first. One that isn't
 * here counts as short: a number that is off only makes a share longer. The run names its slowest. */
const SECONDS = { "migrate_032 (first_half)": 96, "migrate_032 (the rest)": 92, cli_checks: 80, migrate_previous: 75, decompile: 70, migrate_032_format: 45, cli_rir: 33, migrate_packs: 29, cli: 28, check_schema: 22, check_commonmark: 20, migrate_032_language: 17, lsp_server: 16, check_md_inline: 9, check_reads: 8, cli_migrate_040: 8, live: 7, check_prune: 6, migrate_core: 6, migrate_pipeline: 6, cli_batch: 6 };
const cost = (p) => SECONDS[p.name.split("/")[1]] ?? 2;

/** A program so long that the tests with this in their name, and the others, are two jobs. */
const SPLIT = { migrate_032: "first_half" };
export const split = (all) =>
  all.flatMap((p) => {
    const some = SPLIT[p.name.split("/")[1]];
    return some ? [{ ...p, name: `${p.name} (${some})`, args: [some] }, { ...p, name: `${p.name} (the rest)`, args: ["--skip", some] }] : [p];
  });

/** One share of the programs, the longest first: each goes to the share that has the least so far. */
export function shard(all, k, n) {
  const shares = Array.from({ length: n }, () => ({ sum: 0, programs: [] }));
  for (const p of [...all].sort((a, b) => cost(b) - cost(a) || (a.name < b.name ? -1 : 1))) {
    const least = shares.reduce((x, y) => (y.sum < x.sum ? y : x));
    least.sum += cost(p);
    least.programs.push(p);
  }
  return shares[k - 1].programs;
}

/** What a test program's output counts: every `test result:` line of it. */
export function counts(output) {
  const n = { passed: 0, failed: 0, ignored: 0 };
  for (const [, p, f, i] of output.matchAll(/^test result: \w+\. (\d+) passed; (\d+) failed; (\d+) ignored/gm)) {
    n.passed += Number(p);
    n.failed += Number(f);
    n.ignored += Number(i);
  }
  return n;
}

/** Runs jobs, so many at once, each as soon as there is room. */
export async function pool(jobs, atOnce, run) {
  const left = [...jobs];
  await Promise.all(
    Array.from({ length: Math.max(1, Math.min(atOnce, left.length)) }, async () => {
      while (left.length) await run(left.shift());
    }),
  );
}

const start = ({ file, args = [], dir }) =>
  new Promise((done) => {
    const began = Date.now();
    let output = "";
    const child = spawn(file, args, { cwd: dir, env: { ...process.env, CARGO_MANIFEST_DIR: dir }, stdio: ["ignore", "pipe", "pipe"] });
    for (const s of [child.stdout, child.stderr]) s.setEncoding("utf8").on("data", (d) => (output += d));
    child.on("error", (e) => done({ ok: false, output: `${output}${e.message}\n`, ms: Date.now() - began }));
    child.on("close", (code, signal) => done({ ok: code === 0, output: signal ? `${output}ended by ${signal}\n` : output, ms: Date.now() - began }));
  });

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const option = (name, or) => (process.argv.includes(name) ? Number(process.argv[process.argv.indexOf(name) + 1]) : or);
  const seconds = (ms) => `${(ms / 1000).toFixed(1)} s`;
  const cargo = (args) => execFileSync("cargo", args, { cwd: compiler, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], maxBuffer: 1 << 28 });

  let began = Date.now();
  const all = programs(cargo(["test", "--workspace", "--no-run", "--message-format=json-render-diagnostics"]));
  const building = Date.now() - began;
  console.log(`built ${all.length} test programs in ${seconds(building)}`);

  began = Date.now();
  // the examples in the crates' documentation are cargo's own to run
  const at = process.argv.indexOf("--shard");
  const [k, n] = at < 0 ? [1, 1] : process.argv[at + 1].split("/").map(Number);
  if (!(k >= 1 && k <= n)) throw new Error("--shard is a share of so many, as 1/2");
  const jobs = shard(split(all), k, n);
  if (k === n) jobs.push({ name: "the documentation's examples", file: "cargo", args: ["test", "--workspace", "--doc", "--no-fail-fast"], dir: compiler });
  const sum = { passed: 0, failed: 0, ignored: 0 };
  const took = [];
  const failed = [];
  await pool(jobs, option("--at-once", availableParallelism()), async (job) => {
    const { ok, output, ms } = await start(job);
    const n = counts(output);
    for (const k of Object.keys(sum)) sum[k] += n[k];
    took.push({ name: job.name, ms });
    if (ok) return;
    failed.push(job.name);
    console.log(`\n==== ${job.name} failed\n${output}`);
    for (const [, test] of output.matchAll(/^test (.+) \.\.\. FAILED$/gm)) console.log(`::error::${job.name}: ${test} failed`);
  });
  const slowest = took.sort((a, b) => b.ms - a.ms).slice(0, 10).map((t) => `${t.name} ${seconds(t.ms)}`);
  // CI shows it with the run, so that a part grown slow is seen
  console.log(`${process.env.CI ? "::notice title=Rust's tests::" : ""}${sum.passed} passed, ${sum.failed} failed, ${sum.ignored} ignored; built in ${seconds(building)}, run in ${seconds(Date.now() - began)}; the slowest: ${slowest.join(", ")}`);
  if (failed.length) console.error(`failed: ${failed.join(", ")}`);
  const least = option("--least", 1);
  if (sum.passed < least) console.error(`only ${sum.passed} tests passed, and there are ${least} or more`);
  process.exitCode = failed.length || sum.passed < least ? 1 : 0;
}
