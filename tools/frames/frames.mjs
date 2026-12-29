// The frames the check is tried on: some written by hand, with what is to be said of each, and any number of random ones.

const t = (text, more = {}) => ({ kind: "text", text, ...more });
const any = (more = {}) => ({ kind: "text", ...more });
const b = (text) => ({ kind: "button", text });
const icon = { kind: "icon" };
const across = (kids, more = {}) => ({ dir: "across", narrow: "wrap", kids, ...more });
const down = (kids, more = {}) => ({ dir: "down", kids, ...more });

/** name, what the check has to say, the frame. */
export const written = [
  ["a paragraph", true, down([any()])],
  ["an icon beside a sentence", true, across([icon, any()], { narrow: "keep", align: "center" })],
  ["a row: its title, and a button at the end", true, across([down([any(), any({ size: "small" })]), b("Remove")], { narrow: "keep", room: [0] })],
  ["key numbers, as many on a line as fit", true, across([down([any({ size: "small" }), any({ size: "large", bold: true })], { card: true })], { each: true })],
  ["key numbers held on one line by their shares", false, across([1, 2, 3, 4].map(() => down([any(), any()], { card: true })), { shares: [1, 1, 1, 1] })],
  ["a main part and a side part that stack", true, across([down([any(), any()]), down([any()], { card: true })], { narrow: "stack", gap: 16 })],
  ["the same held side by side", false, across([down([any(), any()]), down([any()], { card: true })], { shares: [2, 1], gap: 16 })],
  ["eight seats, four on a line", true, { dir: "down", columns: 4, kids: ["A1", "A2", "A3", "A4", "B1", "B2", "B3", "B4"].map(b) }],
  ["seven days with their names in full", false, { dir: "down", columns: 7, kids: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map(b) }],
  ["seven days by their letters", true, { dir: "down", columns: 7, gap: 4, kids: [..."MTWTFSS"].map((x) => t(x)) }],
  ["a label and its field side by side", true, across([t("Email"), { kind: "field" }], { narrow: "keep", room: [1] })],
  ["three fields on one line", false, across([{ kind: "field" }, { kind: "field" }, { kind: "field" }], { narrow: "keep" })],
  ["buttons that wrap", true, across([b("Save"), b("Save as a draft"), b("Cancel")])],
  ["a list kept on one line", false, across([any()], { narrow: "keep", each: true })],
  ["a list that scrolls", true, across([down([any()], { card: true })], { narrow: "scroll", each: true })],
  ["text of any length that may not wrap", false, down([any({ wrap: false })])],
  ["the same, cut", true, down([any({ wrap: false, cut: true })])],
  ["a short text that may not wrap", true, across([t("12 April", { wrap: false }), any()], { narrow: "keep" })],
  ["a long sentence that may not wrap", false, down([t("The delivery arrives between nine and noon tomorrow", { wrap: false })])],
  ["cards in cards in cards", true, down([down([down([down([any()], { card: true })], { card: true })], { card: true })], { card: true })],
  ["a table and code", true, down([{ kind: "table" }, { kind: "code" }])],
  ["a table beside a table", true, across([{ kind: "table" }, { kind: "table" }], { shares: [1, 1] })],
  ["a picture beside its caption", true, across([{ kind: "image" }, any()], { narrow: "keep" })],
  ["three pictures in columns", true, { dir: "down", columns: 3, kids: [{ kind: "image" }, { kind: "image" }, { kind: "image" }] }],
  ["an empty state, centred", true, down([icon, any({ bold: true }), any(), b("Add one")], { align: "center" })],
  ["a box to tick and its remove button", true, across([{ kind: "tick" }, b("Remove")], { narrow: "keep", room: [0] })],
];

/** Numbers from a seed, the same each time. */
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export const KNOWN = ["Tea", "Total", "Rate", "12", "3 of 8", "W", "MMMM", "Overdue", "1 215,00 €", "Remove", "Berlin", "Save as a draft", "Where it is delivered", "Donaudampfschifffahrt", "Two of the four suppliers haven't answered yet, and the order waits for them."];

/** A frame from random numbers: parts as pages have them, put together in every way a frame allows. */
export function random(next, deep = 0) {
  const pick = (xs) => xs[Math.floor(next() * xs.length)];
  const chance = (p) => next() < p;
  const text = () => (chance(0.5) ? {} : { text: pick(KNOWN) });
  const leaf = () => {
    const kind = pick(["text", "text", "text", "text", "text", "button", "button", "icon", "tick", "field", "slider", "image", "table", "code"]);
    const n = { kind, ...(["text", "button", "tick", "field", "slider"].includes(kind) ? text() : {}) };
    if (kind === "text") {
      if (chance(0.25)) n.size = pick(["small", "large"]);
      if (chance(0.2)) n.bold = true;
      if (chance(0.15)) n.wrap = false;
      if (n.wrap === false && n.text === undefined) Object.assign(n, chance(0.5) ? { cut: true } : { max: pick([4, 8, 12, 20]) });
      else if (n.wrap === false && chance(0.3)) n.cut = true;
    }
    return n;
  };
  const kids = Array.from({ length: 1 + Math.floor(next() * 4) }, () => (deep < 3 && chance(0.4 - deep * 0.08) ? random(next, deep + 1) : leaf()));
  const n = { dir: chance(0.55) ? "across" : "down", align: pick(["start", "start", "center", "end"]), kids, gap: pick([4, 8, 8, 16]) };
  if (chance(0.25)) n.card = true;
  if (chance(0.1)) n.pad = pick([4, 8, 16]);
  if (chance(0.12)) Object.assign(n, { each: true, kids: [kids[0]] });
  if (chance(0.1)) n.columns = 1 + Math.floor(next() * 5);
  else if (n.dir === "across") {
    n.narrow = pick(["wrap", "wrap", "wrap", "keep", "keep", "stack", "scroll"]);
    if (chance(0.15) && !n.each) Object.assign(n, { shares: n.kids.map(() => pick([1, 1, 2, 3])), narrow: "keep" });
    n.room = pick(["after", "after", "between", [Math.floor(next() * n.kids.length)]]);
  }
  return n;
}
