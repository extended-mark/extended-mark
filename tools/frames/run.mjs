#!/usr/bin/env node
// Holds the check against a real browser: node tools/frames/run.mjs [--frames 3000] [--seed 1] [--out file.json]
// See README.md.

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { check } from "./check.mjs";
import { CONTENTS, draw, launch, leaves, paper } from "./drawn.mjs";
import { random, seeded, written } from "./frames.mjs";

export const WIDTHS = [320, 360, 390, 480, 600, 768, 1024, 1280, 1600, 1920];

/** Tries frames ({ name, frame }): what the check says of each, and what the browser shows. */
export async function compare(browser, frames, { widths = WIDTHS, text = 16, font, contents = CONTENTS, batch = 60 } = {}) {
  const { root, fill } = await leaves(browser);
  let page = await paper(browser, root, { font });
  const out = frames.map((f) => ({ ...f, errors: check(f.frame), broken: [], loose: [] }));
  // every frame as it would be drawn; and one that is refused also with nothing held, in case it would do so
  const cases = out.flatMap((f) => Object.entries(contents).flatMap(([what, content]) => (f.errors.length > 0 ? [true, false] : [true]).map((hold) => ({ f, what, content, hold, frame: f.frame }))));
  for (let i = 0; i < cases.length; i += batch) {
    // a page grows with what it has drawn, so each does a part of the work
    if (i > 0 && (i / batch) % 15 === 0) {
      await page.close();
      page = await paper(browser, root, { font });
    }
    const some = cases.slice(i, i + batch);
    const said = await draw(page, some, fill, { widths, text });
    said.forEach((s, k) => {
      for (const [width, how] of Object.entries(s)) (some[k].hold ? some[k].f.broken : some[k].f.loose).push({ what: some[k].what, width: Number(width), how });
    });
  }
  await page.close();
  return out;
}

/** The two numbers the stage is about, and which frames they come from. */
export function sum(tried) {
  const good = (f) => f.broken.length === 0 || (f.errors.length > 0 && f.loose.length === 0);
  const past = tried.filter((f) => f.errors.length === 0 && f.broken.length > 0);
  const wrong = tried.filter((f) => f.errors.length > 0 && good(f));
  return { frames: tried.length, refused: tried.filter((f) => f.errors.length > 0).length, good: tried.filter(good).length, past, wrong };
}

export const randoms = (n, seed) => Array.from({ length: n }, (_, i) => ({ name: `random ${seed + i}`, frame: random(seeded(seed + i)) }));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = (name, or) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : or);
  const frames = process.argv.includes("--written") ? written.map(([name, , frame]) => ({ name, frame })) : randoms(Number(arg("--frames", 3000)), Number(arg("--seed", 1)));
  const browser = await launch();
  const began = Date.now();
  const s = sum(await compare(browser, frames, { text: Number(arg("--text", 16)), font: arg("--font"), widths: arg("--widths", WIDTHS.join(",")).split(",").map(Number) }));
  await browser.close();
  const why = {};
  for (const f of s.wrong) for (const e of f.errors.slice(0, 1)) why[e.fix] = (why[e.fix] ?? 0) + 1;
  console.log(`${s.frames} frames, ${s.refused} refused, in ${Math.round((Date.now() - began) / 1000)} s`);
  console.log(`got past the check: ${s.past.length}`);
  console.log(`good and refused:   ${s.wrong.length} of ${s.good} good (${((100 * s.wrong.length) / Math.max(1, s.good)).toFixed(1)} %)`);
  console.log(`those were told:    ${JSON.stringify(why)}`);
  if (arg("--out")) writeFileSync(arg("--out"), JSON.stringify(s, null, 1));
}
