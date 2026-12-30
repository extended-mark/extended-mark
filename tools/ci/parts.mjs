// What CI tests, in parts, and the files each part depends on. A part whose files are the ones it last passed with isn't
// tested again (.github/workflows/ci.yml).
//
//   node tools/ci/parts.mjs hash            a line a part, `rust=<hash>`: its files, by their contents, at HEAD
//   node tools/ci/parts.mjs files <part>    the files themselves
//   node tools/ci/parts.mjs leave <part>    deletes every other file git has from the checkout
//
// The list can't be wrong in silence. A part's job first runs `leave`, so a test that needs a file its part doesn't name
// doesn't find it, and fails. A test that walks the repository for pages would only find fewer: the parts with such tests
// depend on every page there is (PAGES). In a clone of your own `leave` asks for --yes.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, rmSync, rmdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** CI itself: a change to how the parts are tested tests them all again. */
const CI = [".github/workflows/ci.yml", ".github/actions/", "tools/ci/"];

/** The crates of compiler/'s workspace, which cargo loads together, and what they embed. */
const CRATES = ["compiler/", "!compiler/npm/", "core/", "checks/rules.json", "examples/blocks/", "runtime/rust/", "runtime/planes/", "runtime/kotlin/rust/", "widgets/egui/", "renderers/egui/", "live/egui/", "live/compose/rust/"];

/** Every document and pack, wherever it is: tests of Rust's and of the engines go through all of them. */
const PAGES = ["**.xtmd", "**.xtmdpack"];

/** What every npm package is installed and built with, and the pages their tests share. */
const NPM = ["VERSION", "compiler/npm/", "engines/", "runtime/typescript/", "widgets/web/", "widgets/mui/", "renderers/", "!renderers/compose/", "!renderers/egui/", "live/", "!live/compose/", "!live/egui/", "tools/release/"];

/**
 * Each part's files, as a path, a folder (with its `/`), or an ending anywhere under a folder (`apps/**.xtmd`). A `!`
 * takes files out again; the last that fits a file decides.
 */
export const PARTS = {
  // xtmd, and xtmd.wasm: what the other parts' pages are built with
  compiler: [...CRATES, "!compiler/xtmd/tests/", ...CI],
  // its tests compile the spec's examples and read the migration guide's, the cases both runtimes run, and what the example host draws
  rust: [...CRATES, ...PAGES, "!docs/", "docs/specs/", "docs/guides/migration.md", "checks/", "schemas/", "examples/", "apps/example-host/", "runtime/typescript/src/generated/", "runtime/typescript/test/cases/", "renderers/testing/", "tools/frames/texts.json", ...CI],
  npm: [...CRATES, "!compiler/xtmd/tests/", ...NPM, ...PAGES, "!docs/", "apps/example-host/", "checks/", "core/", "schemas/", "examples/", "tools/frames/", ...CI],
  site: [...CRATES, "!compiler/xtmd/tests/", ...NPM, "apps/playground/", "docs/", "notes/", "examples/", ...CI],
  android: [...CRATES, "!compiler/xtmd/tests/", "runtime/kotlin/", "widgets/compose/", "renderers/compose/", "live/compose/", "renderers/testing/", "checks/packs/", "checks/frames/", "examples/", "apps/playground/test/pages/", "tools/frames/texts.json", "tools/release/android-failures.py", "VERSION", ...CI],
};

/** Whether a pattern of PARTS, without its `!`, fits a file. */
export function fits(pattern, file) {
  const any = pattern.indexOf("**");
  if (any >= 0) return file.startsWith(pattern.slice(0, any)) && file.endsWith(pattern.slice(any + 2));
  return pattern.endsWith("/") ? file.startsWith(pattern) : file === pattern;
}

/** Whether a part depends on a file. */
export function depends(part, file) {
  let yes = false;
  for (const p of PARTS[part]) {
    if (p.startsWith("!")) {
      if (yes && fits(p.slice(1), file)) yes = false;
    } else if (!yes && fits(p, file)) yes = true;
  }
  return yes;
}

/** Every file git has at HEAD, with what it is and the hash of its contents. */
function tree(repo) {
  return execFileSync("git", ["ls-tree", "-r", "-z", "HEAD"], { cwd: repo, encoding: "utf8", maxBuffer: 1 << 28 })
    .split("\0")
    .filter(Boolean)
    .map((l) => {
      const [what, file] = l.split("\t");
      return { what, file };
    });
}

export function hashes(repo) {
  const all = tree(repo);
  return Object.fromEntries(
    Object.keys(PARTS).map((part) => {
      const h = createHash("sha256");
      for (const { what, file } of all) if (depends(part, file)) h.update(`${what}\t${file}\0`);
      return [part, h.digest("hex").slice(0, 40)];
    }),
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [what, part, yes] = process.argv.slice(2);
  const repo = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
  if (what === "hash") for (const [p, h] of Object.entries(hashes(repo))) console.log(`${p}=${h}`);
  else if ((what === "files" || what === "leave") && PARTS[part]) {
    const all = tree(repo).map((t) => t.file);
    if (what === "files") for (const f of all.filter((f) => depends(part, f))) console.log(f);
    else if (!process.env.CI && yes !== "--yes") {
      console.error(`this deletes the files ${part} doesn't depend on from ${repo}: say --yes`);
      process.exitCode = 2;
    } else {
      const others = all.filter((f) => !depends(part, f));
      for (const f of others) {
        rmSync(join(repo, f), { force: true });
        // and the folder it leaves empty: a test that lists it must fail too
        for (let d = dirname(join(repo, f)); d !== repo; d = dirname(d)) {
          try {
            if (readdirSync(d).length) break;
            rmdirSync(d);
          } catch {
            break;
          }
        }
      }
      console.log(`${part}: ${all.length - others.length} files left, ${others.length} it doesn't depend on deleted`);
    }
  } else {
    console.error(`usage: node tools/ci/parts.mjs hash | files <part> | leave <part> [--yes]\nparts: ${Object.keys(PARTS).join(", ")}`);
    process.exitCode = 2;
  }
}
