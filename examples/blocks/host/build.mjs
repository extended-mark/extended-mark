// Builds the host into dist/: every page of ../pages compiled by xtmd with the pack, and the two scripts
// bundled with renderers/dom as it is built, and its esbuild, so this folder installs nothing. The binary is
// XTMD_BINARY, or compiler/target/release/xtmd.

import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const dom = join(here, "../../../renderers/dom");
const { build } = createRequire(join(dom, "package.json"))("esbuild");
const pack = join(here, "..");
const dist = join(here, "dist");
const xtmd = process.env.XTMD_BINARY || join(here, "../../../compiler/target/release/xtmd");

/** The pages in the order they are shown; one that isn't named comes last. */
const ORDER = ["frames", "stats", "checklist", "shop", "dense", "airy"];

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

const names = readdirSync(join(pack, "pages")).filter((f) => f.endsWith(".xtmd")).map((f) => f.slice(0, -5));
const at = (n) => (ORDER.includes(n) ? ORDER.indexOf(n) : ORDER.length);
names.sort((a, b) => at(a) - at(b) || a.localeCompare(b));
const pages = names.map((name) => {
  const file = join(pack, "pages", `${name}.xtmd`);
  const source = readFileSync(file, "utf8");
  const ir = JSON.parse(execFileSync(xtmd, ["compile", file, "--pack", pack], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));
  return { name, title: /^# (.+)$/m.exec(source)?.[1] ?? name, source, ir };
});
writeFileSync(join(dist, "pages.json"), JSON.stringify(pages));

await build({ entryPoints: [join(here, "src/gallery.js"), join(here, "src/page.js")], bundle: true, minify: true, format: "esm", target: "es2022", outdir: dist, alias: { "@extended-mark/dom": join(dom, "dist/index.js") } });
for (const f of ["index.html", "page.html", "host.css"]) copyFileSync(join(here, "src", f), join(dist, f));
console.log(`${pages.length} pages in dist: ${names.join(", ")}`);
