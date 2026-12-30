// The docs are written in Extended Mark (docs/**/*.xtmd). GitHub shows Markdown, so each has an .md beside it, made here
// by `xtmd md`: a widget is there as its markdown block writes it. The site draws the .xtmd files themselves
// (extended-mark/extended-mark.github.io).
//
//   node tools/docs/md.mjs            writes every .md
//   node tools/docs/md.mjs --check    writes nothing, and fails naming each .md that isn't what its .xtmd makes
//
// XTMD_BINARY is the xtmd to use: this repository's own build, or left out, compiler/target/release/xtmd.

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repo = join(dirname(fileURLToPath(import.meta.url)), "../..");
/** At the end, so that a line of the .md is the line the spec's rules name (checks/rules.json). */
const note = (from) => `\n<!-- Made from ${from} by tools/docs/md.mjs. Change that file, not this one. -->\n`;

const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));

/** Every doc under a folder: its source, its .md, and what that has to be. */
export function docs(root = join(repo, "docs"), xtmd = process.env.XTMD_BINARY ?? join(repo, "compiler/target/release/xtmd")) {
  return walk(root).filter((f) => f.endsWith(".xtmd")).sort().map((source) => {
    const md = execFileSync(xtmd, ["md", source], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], maxBuffer: 1 << 26 });
    return { source, file: source.replace(/xtmd$/, "md"), text: `${md.trimEnd()}\n${note(relative(dirname(source), source))}` };
  });
}

/** What isn't as it should be: an .md its source doesn't make, or one with no source. */
export function stale(root = join(repo, "docs"), xtmd) {
  const all = docs(root, xtmd);
  const made = new Set(all.map((d) => d.file));
  return [
    ...all.filter((d) => !existsSync(d.file) || readFileSync(d.file, "utf8") !== d.text).map((d) => `${relative(repo, d.file)} isn't what ${relative(repo, d.source)} makes`),
    ...walk(root).filter((f) => f.endsWith(".md") && !made.has(f)).map((f) => `${relative(repo, f)} has no .xtmd`),
  ];
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes("--check")) {
    const wrong = stale();
    for (const w of wrong) console.error(w);
    if (wrong.length) console.error("run node tools/docs/md.mjs");
    else console.log("every .md in docs is what its .xtmd makes");
    process.exitCode = wrong.length ? 1 : 0;
  } else {
    const all = docs();
    for (const d of all) writeFileSync(d.file, d.text);
    console.log(`${all.length} docs written as Markdown`);
  }
}
