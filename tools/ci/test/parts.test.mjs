// CI skips a part whose files are the ones it passed with: what depends on what, and that ci.yml keeps to it.

import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PARTS, depends, fits, hashes } from "../parts.mjs";

const repo = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const parts = Object.keys(PARTS);
const of = (file) => parts.filter((p) => depends(p, file));

test("a change reaches the parts it can break, and no other", () => {
  assert.deepEqual(of("apps/playground/src/site/home.tsx"), ["site"]);
  assert.deepEqual(of("docs/guides/start.xtmd"), ["site"]);
  assert.deepEqual(of("apps/playground/examples/loan.xtmd"), ["rust", "npm", "site"], "tests of both go through every page of the apps");
  assert.deepEqual(of("compiler/xtmd/src/lib.rs"), parts);
  assert.deepEqual(of("core/layout.xtmdpack"), parts);
  assert.deepEqual(of("compiler/xtmd/tests/cli.rs"), ["rust"]);
  assert.deepEqual(of("widgets/compose/src/main/kotlin/xtmd/android/FrameWriter.kt"), ["android"]);
  assert.deepEqual(of("widgets/web/src/index.ts"), ["npm", "site"]);
  assert.deepEqual(of("FRAMES.md"), []);
  for (const f of [".github/workflows/ci.yml", ".github/actions/packages/action.yml", "tools/ci/parts.mjs"]) assert.deepEqual(of(f), parts, f);
});

test("everything a part names fits a file there is", () => {
  const files = execFileSync("git", ["ls-files"], { cwd: repo, encoding: "utf8", maxBuffer: 1 << 26 }).split("\n");
  for (const [part, names] of Object.entries(PARTS)) for (const n of new Set(names.map((x) => x.replace(/^!/, "")))) assert.ok(files.some((f) => fits(n, f)), `${part}: ${n}`);
  assert.ok(!files.some((f) => fits("apps/**.nosuch", f) || fits("VERSIO", f)), "an ending or a name that is wrong fits none");
});

test("a hash is a part's files', and `leave` leaves nothing else", () => {
  const dir = mkdtempSync(join(tmpdir(), "parts-"));
  const git = (...args) => execFileSync("git", ["-c", "user.name=a", "-c", "user.email=a@example.com", "-c", "commit.gpgsign=false", ...args], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  const write = (file, text) => {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), text);
  };
  const commit = () => (git("add", "-A"), git("commit", "-qm", "x"), hashes(dir));
  try {
    git("init", "-q");
    write("core/a.xtmdpack", "a");
    write("apps/playground/a.ts", "a");
    write("docs/specs/a.md", "a");
    write("README.md", "a");
    const first = commit();
    write("README.md", "b");
    assert.deepEqual(commit(), first, "nothing depends on it");
    write("apps/playground/a.ts", "b");
    const second = commit();
    assert.deepEqual(parts.filter((p) => second[p] !== first[p]), ["site"]);
    write("apps/playground/a.ts", "a");
    assert.deepEqual(commit(), first, "the same files again are the same hash");
    const leave = (env, ...more) => execFileSync(process.execPath, [join(repo, "tools/ci/parts.mjs"), "leave", "rust", ...more], { cwd: dir, env: { ...process.env, CI: env }, stdio: "pipe" });
    assert.throws(() => leave(""), /say --yes/);
    assert.ok(existsSync(join(dir, "README.md")));
    leave("true");
    assert.deepEqual(["core/a.xtmdpack", "docs/specs/a.md", "README.md", "apps/playground/a.ts"].map((f) => existsSync(join(dir, f))), [true, true, false, false]);
    assert.ok(!existsSync(join(dir, "apps")), "nor a folder with nothing in it");
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("in ci.yml a part's job deletes what it doesn't depend on, and is skipped only for its own files", () => {
  const ci = readFileSync(join(repo, ".github/workflows/ci.yml"), "utf8");
  const jobs = Object.fromEntries([...ci.slice(ci.indexOf("\njobs:\n")).matchAll(/^  ([\w-]+):\n([\s\S]*?)(?=^  [\w-]+:\n|(?![\s\S]))/gm)].map((m) => [m[1], m[2]]));
  for (const part of parts.filter((p) => p !== "compiler")) {
    assert.ok(jobs[part].includes(`if: needs.gate.outputs.${part} == 'true'`), `${part} runs when it has to`);
    assert.match(jobs[part], new RegExp(`parts\\.mjs leave ${part}\\n|part: ${part}\\n`), `${part} has only its files`);
    assert.ok(jobs.checks.includes(`name: passed-${part}-\${{ needs.gate.outputs.${part}-files }}`), `${part} is remembered by its files`);
    assert.ok(jobs.checks.includes(`needs.${part}.result == 'success'\n`), `${part} is remembered only when it passed`);
    assert.ok(jobs.checks.includes(`"\${{ needs.gate.outputs.${part} }}" "\${{ needs.${part}.result }}"`), `the check main requires asks for ${part}`);
  }
  assert.match(jobs.checks, /name: Types, tests and conformance\n/, "main's ruleset names it");
  const every = jobs.checks.match(/needs: \[(.*)\]/)[1].split(", ");
  assert.deepEqual(every.sort(), Object.keys(jobs).filter((j) => j !== "checks").sort(), "it waits for every job");
});

test("Android's tests run whenever its part does: Gradle, which keeps what it built, keeps no test's result", () => {
  const build = readFileSync(join(repo, "renderers/compose/build.gradle.kts"), "utf8");
  assert.match(build, /allprojects \{\s*tasks\.withType<Test>\(\)\.configureEach \{\s*outputs\.upToDateWhen \{ false \}\s*outputs\.cacheIf\([^)]*\) \{ false \}/);
});

test("a guide is the site's alone; the spec is Rust's too, whose tests compile its examples", () => {
  const parts = (file) => ["rust", "npm", "site", "android"].filter((p) => depends(p, file));
  assert.deepEqual(parts("docs/guides/start.xtmd"), ["site"]);
  assert.deepEqual(parts("docs/README.md"), parts("docs/guides/host.md"));
  assert.ok(!parts("docs/README.md").includes("rust"));
  assert.deepEqual(parts("docs/specs/03-widgets.md").filter((p) => p !== "site"), ["rust"]);
  assert.ok(parts("docs/guides/migration.md").includes("rust"));
});

test("no name in the workflows has a colon that would make it a mapping: GitHub starts no job of a file it can't read", () => {
  for (const f of readdirSync(join(repo, ".github/workflows"))) {
    const bad = readFileSync(join(repo, ".github/workflows", f), "utf8").split("\n").filter((l) => /^\s*(- )?name: [^"'].*: /.test(l));
    assert.deepEqual(bad, [], f);
  }
});

test("when what to run can't be worked out, nothing passes for it", () => {
  const ci = readFileSync(join(repo, ".github/workflows/ci.yml"), "utf8");
  // as GitHub runs a step: a failure ends it
  const sh = (script) => spawnSync("bash", ["-e", "-c", script], { encoding: "utf8" });
  assert.ok(ci.includes("hashes=$(node tools/ci/parts.mjs hash)\n") && !ci.includes("< <("), "a failure inside `< <( )` is not seen");
  assert.notEqual(sh("hashes=$(false)\necho on").status, 0);
  const part = ci.match(/^ {10}part\(\) \{\n[\s\S]*?^ {10}\}\n/m)[0];
  const passes = (runs, result) => sh(`ok=true\n${part}part it "${runs}" "${result}"\ntest "$ok" = true`).status === 0;
  assert.ok(passes("true", "success") && passes("false", "skipped"));
  for (const [runs, result] of [["true", "skipped"], ["true", "failure"], ["false", "failure"], ["", "skipped"], ["", "success"]]) assert.ok(!passes(runs, result), `${runs || "nothing"}, ${result}`);
});
