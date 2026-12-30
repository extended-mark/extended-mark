// Frames as a real browser draws them, and what is broken there. The leaves are the HTML our own renderer makes
// of core's widgets. What counts as broken is measured from boxes and letters alone, and knows nothing of what
// check.mjs worked out: the two share only the smallest usable widths, which are a declaration and not a sum.

import { dirname, join } from "node:path";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { SIZES, USABLE } from "./check.mjs";
import { html } from "./css.mjs";

const repo = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dom = await import(join(repo, "renderers/dom/test/browser.mjs"));
export const { launch } = dom;

const PICTURE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="240"><rect width="400" height="240" fill="#9bd"/></svg>')}`;
const MARK = "Zq";

/** What stands where the author's text isn't known: what readers' data is really like, at its worst. */
export const CONTENTS = {
  short: { text: "Tea", times: 1 },
  long: { text: "The delivery arrives on Thursday between nine and noon, unless it rains, and then on Friday.", times: 4 },
  word: { text: "Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft", times: 3, missing: true },
  many: { text: "Milk and 2 eggs", times: 30 },
  scripts: { text: "東京都渋谷区の配達は木曜日です 🚚🚚 доставка в четверг", times: 3 },
};

/** The leaves' HTML, drawn once by our renderer: a function from a leaf and a content to its HTML. */
export async function leaves(browser) {
  const calls = { button: `@press(label = "${MARK}");`, tick: `@press(label = "${MARK}", kind = press_kind.CHECK);`, field: `@field(value = $state.v, label = "${MARK}");`, slider: `@slider(value = $state.n, label = "${MARK}", range = 0..10);`, icon: "@icon(name = glyph.CART);", table: `@table(head = ["Item", "Quantity", "Rate", "Amount"], rows = [["Development", "10 hours", "95.00 €", "950.00 €"]]);`, code: `@code(src = "const total = items.map((i) => i.price).reduce((a, b) => a + b, 0);", lang = "js");`, image: `@image(src = "${PICTURE}", alt = "${MARK}");` };
  for (const size of ["small", "normal", "large"]) for (const bold of [false, true]) calls[`text ${size} ${bold}`] = `@label(value = "${MARK}", size = text_size.${size.toUpperCase()}, weight = weight.${bold ? "BOLD" : "REGULAR"});`;
  const page = await dom.open(browser, `$state {\n    v: text = "";\n    n: int 0..10 = 4;\n}\n@@@\n${Object.values(calls).join("\n\n")}\n`);
  const got = await page.evaluate(() => {
    const root = document.querySelector(".xtmd-root");
    return { root: root.className, kids: [...root.children].map((k) => k.outerHTML) };
  });
  await page.close();
  const names = Object.keys(calls);
  if (got.kids.length !== names.length) throw new Error(`${got.kids.length} leaves drawn of ${names.length}`);
  const drawn = Object.fromEntries(names.map((n, i) => [n, got.kids[i]]));
  const esc = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  return {
    root: got.root,
    fill: (content) => (n) => {
      const h = drawn[n.kind === "text" ? `text ${n.size ?? "normal"} ${n.bold === true}` : n.kind];
      let text = n.text ?? content.text;
      if (n.text === undefined && n.max !== undefined) text = [...content.text].slice(0, n.max).join("");
      const said = h.replaceAll(MARK, () => esc(text));
      return n.kind === "image" && content.missing ? said.replace(/src="[^"]*"/, 'src="/gone.png"') : said;
    },
  };
}

/** A page of its own to draw cases in. */
export async function paper(browser, root, { font } = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.setContent(`<!doctype html><meta charset="utf-8"><body style="margin:0;padding:16px"><main class="${root}" id="cases" style="padding:0;margin:0;max-width:none;width:auto"></main>`);
  await page.addStyleTag({ content: readFileSync(join(repo, "widgets/web/src/style.css"), "utf8") });
  // the trial's own: a leaf's widget fills it, and one that may not wrap or is cut says so on the text itself
  await page.addStyleTag({ content: `.leaf > * { margin: 0 !important; max-width: 100%; box-sizing: border-box; } .leaf[data-one] > * { white-space: nowrap; } .leaf[data-cut] > * { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }${font ? ` #cases { --xtmd-font-body-family: ${font}; }` : ""}` });
  return page;
}

/** Draws the cases ({ frame, content, hold }) under one another and says for each width which are broken, and how. */
export async function draw(page, cases, fill, { widths, text = 16 }) {
  await page.evaluate(async ([hs, size]) => {
    const root = document.getElementById("cases");
    root.style.setProperty("--xtmd-font-body-size", `${size}px`);
    root.innerHTML = hs.map((h) => `<div class="case" style="contain:layout style;margin-bottom:8px">${h}</div>`).join("");
    // a picture far down a page is loaded when it is scrolled to: here all are, or found missing, before measuring
    await Promise.all([...root.querySelectorAll("img")].map((i) => {
      i.loading = "eager";
      return i.complete ? undefined : new Promise((done) => (i.onload = i.onerror = done));
    }));
  }, [cases.map((c) => html(c.frame, { fill: fill(c.content), times: c.content.times, hold: c.hold !== false })), text]);
  const out = cases.map(() => ({}));
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    const said = await page.evaluate(measure, { usable: USABLE, sizes: SIZES, em: text });
    said.forEach((s, i) => s.length > 0 && (out[i][width] = s));
  }
  return out;
}

/* Runs in the page. */
function measure({ usable, em }) {
  const scrolls = (el) => ["auto", "scroll"].includes(getComputedStyle(el).overflowX);
  const room = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    const px = (side) => parseFloat(s[`padding${side}`]) + parseFloat(s[`border${side}Width`]);
    return { left: r.left + px("Left"), right: r.right - px("Right"), top: r.top + px("Top"), bottom: r.bottom - px("Bottom") };
  };
  return [...document.querySelectorAll("#cases > .case")].map((root) => {
    const out = new Set();
    const name = (el) => `${el.dataset.kind ?? "frame"} "${el.textContent.trim().slice(0, 16)}"`;
    const box = root.getBoundingClientRect();
    // is it in a box that scrolls sideways, where what is outside can be reached?
    const reached = (el) => {
      for (let p = el.parentElement; p !== root; p = p.parentElement) if (scrolls(p)) return true;
      return false;
    };
    for (const el of root.querySelectorAll(".frame, .leaf")) {
      const r = el.getBoundingClientRect();
      const up = el.parentElement;
      // a frame's room is inside its padding and its edge: what stands on them has run out of it
      const p = room(up);
      if (!reached(el) && (r.left < box.left - 1 || r.right > box.right + 1)) out.add(`${name(el)} sticks out of the page`);
      if (up !== root && !scrolls(up) && (r.left < p.left - 1 || r.right > p.right + 1 || r.top < p.top - 1 || r.bottom > p.bottom + 1)) out.add(`${name(el)} sticks out of its frame`);
      if (el.matches(".frame")) {
        const kids = [...el.children].map((k) => k.getBoundingClientRect());
        for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < Math.min(kids.length, i + 8); j++) if (Math.min(kids[i].right, kids[j].right) - Math.max(kids[i].left, kids[j].left) > 1 && Math.min(kids[i].bottom, kids[j].bottom) - Math.max(kids[i].top, kids[j].top) > 1) out.add(`${name(el.children[i])} overlaps ${name(el.children[j])}`);
        if (scrolls(el) && el.scrollWidth > el.clientWidth + 1 && r.width < usable.scroll * em - 1) out.add(`${name(el)} scrolls in ${Math.round(r.width)}`);
        continue;
      }
      const kind = el.dataset.kind;
      const inner = el.firstElementChild;
      const size = parseFloat(getComputedStyle(inner).fontSize);
      if (kind === "table" || kind === "code") {
        const it = [inner, ...inner.querySelectorAll("*")].find((x) => x.scrollWidth > x.clientWidth + 1 && scrolls(x));
        if (it && r.width < usable[kind] * em - 1) out.add(`${name(el)} scrolls in ${Math.round(r.width)}`);
        const wide = [inner, ...inner.querySelectorAll("*")].some((x) => x.getBoundingClientRect().right > r.right + 1);
        if (wide && !it) out.add(`${name(el)} sticks out of its room`);
        continue;
      }
      const own = inner.getBoundingClientRect();
      if (own.left < r.left - 1 || own.right > r.right + 1) out.add(`${name(el)} sticks out of its room`);
      if (kind === "icon" && own.width < own.height - 1) out.add(`icon is pressed to ${Math.round(own.width)}`);
      if (kind === "image") {
        if (r.width < usable.image * em - 1) out.add(`image is ${Math.round(r.width)} wide`);
        continue;
      }
      if (kind === "field" || kind === "slider") if (r.width < usable[kind] * em - 1) out.add(`${name(el)} is ${Math.round(r.width)} wide`);
      // its letters: inside its box, and not in a column too narrow to read
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const lines = new Set();
      let left = Infinity;
      let right = -Infinity;
      for (let t = walk.nextNode(); t; t = walk.nextNode()) {
        if (t.data.trim() === "") continue;
        const range = document.createRange();
        range.selectNodeContents(t);
        for (const q of range.getClientRects()) {
          if (q.width === 0) continue;
          lines.add(Math.round(q.top / 4));
          left = Math.min(left, q.left);
          right = Math.max(right, q.right);
        }
      }
      if (right === -Infinity) continue;
      const cut = "cut" in el.dataset;
      if (!cut && (left < r.left - 1.5 || right > r.right + 1.5)) out.add(`${name(el)} runs over its box`);
      const has = kind === "button" || kind === "tick" ? inner.clientWidth - (right - left) > size * 3.5 ? Infinity : right - left + size : r.width;
      if (kind !== "field" && kind !== "slider" && (lines.size > 1 || (cut && inner.scrollWidth > inner.clientWidth + 1)) && has < usable.text * size - 1.5) out.add(`${name(el)} is squeezed to ${Math.round(has)}`);
    }
    return [...out];
  });
}
