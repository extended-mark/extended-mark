// The shared layout cases (checks/frames/layout.json), drawn by the web's own `frame` and laid out by Chromium:
// what the browser does is what egui's and Android's arrangement are held to.
// `node test/frame-layout.test.mjs --write` writes what it did into the file.

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { LEAST, Tokens, children, h, toHtml, widgets } from "@extended-mark/widgets";
import { launch, repo } from "./browser.mjs";

const file = join(repo, "checks/frames/layout.json");
const all = JSON.parse(readFileSync(file, "utf8"));
const css = readFileSync(join(repo, "widgets/web/src/style.css"), "utf8");

const GAPS = { 8: "M", 16: "L" };
const EACH = { 64: "CHOICE", 128: "TILE", 160: "S" };
const kase = (e, name, values = {}) => ({ case: { enum: `core/${e}`, name, values } });

/** A child as wide as it likes to be, unless it is pressed, and of use from its least width on. */
const box = (d) => {
  const v = h("div", "box");
  v.style = { width: `${d.inputs.likes.num}px`, "max-width": "100%", height: `${d.inputs.height.num}px` };
  return v;
};

function drawnCase(c, k) {
  const f = c.frame;
  const kids = c.children.map((b, i) => {
    LEAST[`test/box${b.least}`] = [b.least / 16];
    return { id: `${k}/${i}`, widget: `test/box${b.least}`, inputs: { likes: { num: `${b.likes}` }, height: { num: `${b.height}` } } };
  });
  const inputs = {
    direction: kase("direction", f.across ? "ACROSS" : "DOWN"),
    align: kase("align", f.align ?? "START"),
    narrow: kase("narrow", f.narrow ?? "WRAP"),
    room: f.to ? kase("room", "TO", { child: { num: `${f.to}` } }) : kase("room", f.between ? "BETWEEN" : "AFTER"),
    columns: f.columns ? { some: { num: `${f.columns}` } } : { none: {} },
    shares: { list: (f.shares ?? []).map((s) => ({ num: `${s}` })) },
    each: f.each ? { some: { token: `core/size.${EACH[f.each]}` } } : { none: {} },
    gap: { some: { token: `core/space.${GAPS[f.gap]}` } },
    pad: { none: {} },
    children: { nodes: kids },
  };
  return { id: `${k}`, widget: "core/frame", inputs };
}

async function measured() {
  const nodes = all.cases.map(drawnCase);
  const registry = { ...widgets, ...Object.fromEntries(Object.keys(LEAST).filter((n) => n.startsWith("test/")).map((n) => [n, box])) };
  const dr = { registry, tokens: new Tokens({ ir: { declarations: [{ declare: { token: { name: "core/space", type: { name: "core/number" }, values: { M: { num: "8" }, L: { num: "16" } } } } }, { declare: { token: { name: "core/size", type: { name: "core/number" }, values: { CHOICE: { num: "64" }, TILE: { num: "128" }, S: { num: "160" } } } } }] }, given: () => ({}), token: (v) => ({ num: Object.keys(EACH).find((n) => v.token === `core/size.${EACH[n]}`) }) }), uid: "x", node: () => undefined, event() {}, write() {}, call() {}, layout() {}, fail(f) { throw f; } };
  const body = nodes.map((d, k) => `<div class="case" style="width:${all.cases[k].room}px">${children(dr, [d]).map((v) => toHtml(v)).join("")}</div>`).join("");
  const browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1000, height: 1000 } });
    await page.setContent(`<style>${css}\n.case { margin: 0 0 20px }\n.xtmd-root { ${Object.entries(EACH).map(([px, name]) => `--xtmd-size-${name.toLowerCase()}: ${px}px;`).join(" ")} }</style><div class="xtmd-root" style="max-width:none">${body}</div>`);
    return await page.evaluate(() =>
      [...document.querySelectorAll(".case > .xtmd-frame")].map((f) => {
        const at = f.getBoundingClientRect();
        const r = (n) => Math.round(n * 100) / 100;
        return { boxes: [...f.children].map((i) => { const b = i.getBoundingClientRect(); return [r(b.x - at.x), r(b.y - at.y), r(b.width), r(b.height)]; }), height: r(at.height) };
      }),
    );
  } finally {
    await browser.close();
  }
}

if (process.argv.includes("--write")) {
  const got = await measured();
  const cases = all.cases.map((c, k) => `    ${JSON.stringify({ ...c, ...got[k] })}`);
  writeFileSync(file, `{\n  "about": ${JSON.stringify(all.about)},\n  "cases": [\n${cases.join(",\n")}\n  ]\n}\n`);
} else {
  test("the browser lays a frame out as the shared cases say", async () => {
    const got = await measured();
    const wrong = all.cases.flatMap((c, k) => {
      const want = [...c.boxes.flat(), c.height];
      const has = [...got[k].boxes.flat(), got[k].height];
      return want.length === has.length && want.every((w, i) => Math.abs(w - has[i]) < 0.6) ? [] : [`${c.name}: ${JSON.stringify(got[k])}`];
    });
    assert.ok(all.cases.length > 20);
    assert.deepEqual(wrong, []);
  });
}
