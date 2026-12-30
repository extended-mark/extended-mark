// The site as plain files, for a host with no server of ours: GitHub Pages. The repository
// extended-mark/extended-mark.github.io builds it from main, and publishes it at https://extended-mark.github.io.
//
//   node pages.mjs <folder> [--base /extended-mark]
//
// --base is the folder of the address it stands in. The files are dist/'s, with home.html as index.html, and what the
// server answers at /api/examples as a file. /live is live.html: Pages finds it without its ending. There is nobody to
// send a failure in a reader's browser to, so it stays in that browser's console.

import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildBundle } from "./build.mjs";
import { examplesAndPacks } from "./server.mjs";

export async function writeSite(outdir, base = "") {
  base = base.replace(/\/+$/, "");
  if (base && !/^(\/[\w.-]+)+$/.test(base)) throw new Error(`--base is a path, as /extended-mark, not ${base}`);
  await buildBundle({ outdir, base, server: false });
  renameSync(join(outdir, "home.html"), join(outdir, "index.html"));
  mkdirSync(join(outdir, "api"));
  writeFileSync(join(outdir, "api", "examples"), JSON.stringify(await examplesAndPacks()));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const at = args.indexOf("--base");
  const [, base] = at < 0 ? [] : args.splice(at, 2);
  if (args.length !== 1) {
    console.error("usage: node pages.mjs <folder> [--base /extended-mark]");
    process.exit(2);
  }
  await writeSite(resolve(args[0]), base);
  console.log(`the site is in ${args[0]}`);
}
