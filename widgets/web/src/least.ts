// The smallest usable width of what is drawn, for a frame to hold its children to (page 5, "Frames"): each extern's
// own `least`, added up as the compiler adds it (compiler/xtmd/src/check/frames.rs), here from the page's real values.
// In px at a text 16 high, so that it is written as a length that grows with the text.

import type { Node as Drawn } from "@extended-mark/runtime";
import { field, flag, inner, kase, list, nodes, num, str } from "./values.js";

export const EM = 16;
/** The widest a frame that scrolls lets a child be that doesn't need more, and the narrowest it is itself, in em. */
export const SCROLLED = 20;
const SCROLLS = 8;
/** What an extern that says nothing needs. */
const UNSAID = 5;
/** The room inside a card's edge where nothing is said, core's space.L. */
export const CARD_PAD = 16;
/** What a switch draws beside its text: more than any other press. */
const SWITCH = 4.3;

/** Core's own `least` lines: the width, the input whose text is shown, what is drawn around it. A test holds them to
 * core's. Whoever supplies a pack's extern adds what its declaration says, by full name. */
export const LEAST: Record<string, readonly [width: number, of?: string, beside?: number]> = {
  "core/label": [5, "value"],
  "core/image": [3],
  "core/icon": [1.25],
  "core/press": [5, "label", 2.1],
  "core/field": [8],
  "core/meter": [3],
  "core/slider": [8],
  "core/overlay": [5],
  "core/paragraph": [5, "value"],
  "core/heading": [10],
  "core/bullets": [5, undefined, 1.5],
  "core/item": [5],
  "core/quote": [5, undefined, 1.2],
  "core/code": [8],
  "core/math": [8],
  "core/table": [8],
  "core/footnote": [5, undefined, 1.5],
  "core/plane": [8],
  "core/canvas": [8],
};

/** Those whose children stand in units of their own. */
const APART = new Set(["core/plane", "core/canvas"]);
/** What a sentence is made of: a text, not children. */
const SENTENCE = new Set(["words", "bold", "italic", "strike", "link", "code_span", "inline_math", "inline_image", "note_mark", "line_break"].map((n) => `core/${n}`));
const GROUPS = new Set(["core/frame", "core/card", "core/flex", "core/grid"]);

const WIDTHS: readonly [RegExp, number][] = [
  [/[il'|jI.,:;!]/, 0.41],
  [/[ frt()[\]\-"]/, 0.46],
  [/[/\\]/, 0.5],
  [/[cksvxyzJL]/, 0.65],
  [/[abdeghnopquEFT?*_]/, 0.7],
  [/[0-9$ABCKPRSVXYZ€]/, 0.78],
  [/[DGHNOQU+=<>~^#]/, 0.86],
  [/[mMWw%@&…–—]/, 1.1],
  [/[\u00a1-\u052f\u1e00-\u1fff]/, 0.95],
];

/** The widest a text may be on one line, in em of its size, in any font a page is read in. */
export function widest(text: string, bold = false): number {
  let w = 0;
  for (const c of text) w += WIDTHS.find(([r]) => r.test(c))?.[1] ?? 1.4;
  return w * (bold ? 1.12 : 1);
}

const SPACE: Readonly<Record<string, number>> = { NONE: 0, XS: 2, S: 4, M: 8, L: 16, XL: 32 };

function space(v: Parameters<typeof kase>[0]): number {
  return inner(v) ? SPACE[kase(v) ?? ""] ?? 16 : 0;
}

/** The room between a frame's children, as a step of core's: more where one is a group of its own. */
export function gapOf(d: Drawn): string {
  return kase(d.inputs.gap) ?? (nodes(d.inputs.children).some((k) => GROUPS.has(k.widget)) ? "L" : "M");
}

const most = (kids: readonly Drawn[]) => kids.reduce((w, k) => Math.max(w, need(k)), 0);

const kept = new WeakMap<Drawn, number>();

/** The smallest usable width of a node, in px at a text 16 high. */
export function need(d: Drawn): number {
  let w = kept.get(d);
  if (w === undefined) kept.set(d, (w = worked(d)));
  return w;
}

function worked(d: Drawn): number {
  const p = d.inputs;
  if (d.failed !== undefined) return UNSAID * EM;
  switch (d.widget) {
    case "core/frame":
      return frameNeeds(d);
    case "core/card":
      return most(nodes(p.children)) + 2 * (inner(p.pad) ? space(p.pad) : CARD_PAD) + 2;
    case "core/flex": {
      const kids = nodes(p.children);
      const line = kase(p.axis) === "X" && !flag(p.wrap);
      const w = line ? kids.reduce((n, k) => n + need(k), 0) + space(p.gap) * Math.max(0, kids.length - 1) : most(kids);
      return w + edge(d);
    }
    case "core/grid": {
      const n = kase(p.cols) === "EQUAL" ? num(field(p.cols, "count")) ?? 1 : 1;
      return n * most(nodes(p.children)) + space(p.gap) * (n - 1) + edge(d);
    }
    case "core/sizing":
    case "core/cell":
      return most(nodes(p.child));
    case "core/overlay":
      return most(nodes(p.anchor));
    case "core/label": {
      const size = { SMALL: 0.875, LARGE: 1.25 }[kase(p.size) ?? ""] ?? 1;
      const own = widest(str(p.value), (kase(p.weight) ?? "REGULAR") !== "REGULAR");
      return (flag(p.wrap, true) || flag(p.clip) ? Math.min(LEAST[d.widget][0], own) : own) * size * EM;
    }
    case "core/icon":
      return ({ SMALL: 0.8, LARGE: 1.4 }[kase(p.size) ?? ""] ?? 1) * LEAST[d.widget][0] * EM;
  }
  const [width, of, around = 0] = LEAST[d.widget] ?? [UNSAID];
  const beside = d.widget === "core/press" && kase(p.kind) === "SWITCH" ? SWITCH : around;
  let held = 0;
  if (!APART.has(d.widget)) for (const v of Object.values(p)) held = Math.max(held, most(nodes(v).filter((k) => !SENTENCE.has(k.widget))));
  // what it holds stands in place of its own text
  if (held > 0) return held + beside * EM;
  return (Math.min(width, of ? textOf(p[of]) : Infinity) + beside) * EM;
}

function textOf(v: Parameters<typeof nodes>[0]): number {
  const i = inner(v);
  return i && "text" in i ? widest(i.text) : Infinity;
}

function edge(d: Drawn): number {
  return 2 * space(d.inputs.pad) + (inner(d.inputs.stroke) ? 2 : 0);
}

function frameNeeds(d: Drawn): number {
  const p = d.inputs;
  const kids = nodes(p.children);
  const gap = SPACE[gapOf(d)] ?? 16;
  const around = 2 * space(p.pad);
  const columns = num(p.columns);
  if (columns) return around + columns * most(kids) + gap * (columns - 1);
  if (kase(p.direction) !== "ACROSS") return around + most(kids);
  const shares = list(p.shares).map((s) => num(s) ?? 1);
  if (shares.length && kase(p.narrow) !== "STACK") {
    const all = shares.reduce((a, b) => a + b, 0);
    return around + kids.reduce((w, k, i) => Math.max(w, (need(k) * all) / (shares[i] ?? 1)), 0) + gap * (shares.length - 1);
  }
  switch (kase(p.narrow)) {
    case "KEEP":
      return around + kids.reduce((n, k) => n + need(k), 0) + gap * Math.max(0, kids.length - 1);
    case "SCROLL":
      return around + SCROLLS * EM;
    default:
      return around + most(kids);
  }
}
