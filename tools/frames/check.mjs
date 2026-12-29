// The check of FRAMES.md, as a trial: can it be told from a frame alone that it breaks on some screen?
//
// Each widget has a smallest usable width. They are added up from the inside out, with the room between and
// around them, and the sum is held against the room the frame gets on the narrowest page. Nothing here
// measures a drawn page: that is what drawn.mjs is for, and the two are compared by run.mjs.
//
// A node is a frame ({ kids, ... }) or a leaf ({ kind, ... }):
//   frame: dir "down" | "across", narrow "wrap" | "keep" | "stack" | "scroll", align "start" | "center" | "end",
//          room "after" | "between" | [which kids], shares [number, ...], columns n, each (its one kid is a
//          list's item, any number of times), gap, pad (px), card (an edge, and its room)
//   text:  text (left out: not known when compiling), max (its longest length then), wrap, cut, size, bold
//   others: button, tick, field, slider (all with a text, which may be left out), icon, image, table, code

/** The narrowest page, the room at its edges, and the text's size, in px. */
export const PAGE = 320;
export const MARGIN = 16;
export const EM = 16;

/** The smallest widths things are of use at, in em of their own text. A provider would declare its widgets'. */
export const USABLE = { text: 5, button: 5, tick: 5, field: 8, slider: 8, image: 3, table: 8, code: 8, scroll: 8 };
/** What a button has beside its text, and a box to tick, in em; and their edges in px. */
export const BESIDE = { button: 1.8, tick: 1.05 + 0.5 + 0.4 };
export const SIZES = { small: 0.875, normal: 1, large: 1.25 };
export const ICON = 1.25;
/** The widest a child of a frame that scrolls gets, in em, unless it needs more. */
export const SCROLLED = 20;

// The widest each letter is in the fonts pages are read in, in em: DejaVu Sans's and Verdana's, which are
// wider than the systems' own, and Roboto's with Material's room between letters where that is more. A letter that isn't here counts as WIDE.
const WIDE = 1.4;
const LETTERS = [
  ["il'|jI.,:;!", 0.41], [" frt()[]-\"", 0.46], ["/\\", 0.5], ["cksvxyzJL", 0.65], ["abdeghnopquEFT?*_", 0.7],
  ["0123456789$ABCKPRSVXYZ€", 0.78], ["DGHNOQU+=<>~^#", 0.86], ["mMWw%@&…–—", 1.1],
];
const LETTER = new Map(LETTERS.flatMap(([ls, w]) => [...ls].map((l) => [l, w])));
const BOLD = 1.12;

/** The widest a text may be on one line, in em of its own size. */
export function widest(text, bold = false) {
  let w = 0;
  for (const c of text) w += LETTER.get(c) ?? (/\p{Script=Latin}|\p{Script=Greek}|\p{Script=Cyrillic}/u.test(c) ? 0.95 : WIDE);
  return w * (bold ? BOLD : 1);
}

const beside = (n) => (n.gap ?? 8) * Math.max(0, n.kids.length - 1);
const around = (n) => 2 * (n.pad ?? 0) + (n.card ? 2 * (16 + 1) : 0);

/** The smallest usable width of a node, in px. Infinity where there is none. */
export function need(n) {
  if (!n.kids) return leaf(n);
  const kids = n.kids.map(need);
  const most = Math.max(0, ...kids);
  if (n.columns) return n.columns * most + (n.gap ?? 8) * (n.columns - 1) + around(n);
  if (n.dir !== "across") return most + around(n);
  if (n.shares) {
    if (n.each) return Infinity;
    const all = n.shares.reduce((a, b) => a + b, 0);
    return Math.max(...kids.map((k, i) => (k * all) / n.shares[i])) + beside(n) + around(n);
  }
  if (n.narrow === "keep") return n.each ? Infinity : kids.reduce((a, b) => a + b, 0) + beside(n) + around(n);
  if (n.narrow === "scroll") return USABLE.scroll * EM + around(n);
  return most + around(n);
}

function leaf(n) {
  const size = EM * (SIZES[n.size] ?? 1);
  const one = n.text === undefined ? (n.max === undefined ? Infinity : n.max * LETTER.get("W")) : widest(n.text, n.bold);
  switch (n.kind) {
    case "text":
      if (n.cut) return Math.min(USABLE.text, one) * size;
      return (n.wrap === false ? one : Math.min(USABLE.text, one)) * size;
    case "button":
    case "tick":
      return (Math.min(USABLE[n.kind], one) + BESIDE[n.kind]) * EM + 2;
    case "icon":
      return ICON * size;
    default:
      return USABLE[n.kind] * EM;
  }
}

/** What is wrong with a frame on a page this wide: the innermost frames that need more than they get. */
export function check(n, room = PAGE - 2 * MARGIN) {
  const out = [];
  visit(n, room, "frame", out);
  return out;
}

function visit(n, room, at, out) {
  if (!n.kids) return;
  const before = out.length;
  const inside = room - around(n);
  n.kids.forEach((k, i) => {
    let gets = inside;
    if (n.columns) gets = (inside - (n.gap ?? 8) * (n.columns - 1)) / n.columns;
    else if (n.dir === "across" && n.shares) gets = ((inside - beside(n)) * n.shares[i]) / n.shares.reduce((a, b) => a + b, 0);
    // what a scrolling frame holds is as wide as it needs, since it can be reached; only never without an end
    else if (n.dir === "across" && n.narrow === "scroll") gets = Number.isFinite(need(k)) ? Math.max(SCROLLED * EM, need(k)) : SCROLLED * EM;
    // one that breaks by itself is named itself, and not only what holds it
    const where = `${at}.${i}`;
    // one that would fit if it weren't for its share or its column is this frame's fault, not its own
    if ((n.columns || (n.dir === "across" && n.shares)) && need(k) <= inside) gets = Math.max(gets, need(k));
    if (k.kids) visit(k, gets, where, out);
    else if (need(k) > gets + 0.01 && n.dir === "across" && n.narrow === "scroll") out.push({ at: where, needs: need(k), gets, fix: "let its text wrap" });
  });
  if (out.length > before) return;
  const needs = need(n);
  if (needs > room + 0.01) out.push({ at, needs, gets: room, fix: fix(n) });
}

function fix(n) {
  if (n.columns) return "take fewer columns";
  if (n.dir === "across" && n.shares) return "leave the shares out, so that they wrap";
  if (n.dir === "across" && n.narrow === "keep") return n.each ? "let the list wrap: it may be of any length" : "leave out what keeps them on one line, so that they wrap";
  return "let the text wrap, or be cut";
}
