// A frame written out as HTML, as the web engine would: the browser does the layout. What the check added up is
// written into the CSS (min-width), so that a child isn't pressed below it while another has room to give.

import { EM, SCROLLED, need, widest, USABLE } from "./check.mjs";

const em = (px) => `calc(${(px / EM).toFixed(3)} * var(--xtmd-font-body-size))`;
const AT = { start: "flex-start", center: "center", end: "flex-end" };
const esc = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** The narrowest a child may be pressed to, as CSS. A short text's is its own width, which needs no guess. */
function held(n) {
  if (n.kind === "text" && !n.cut && (n.wrap === false || (n.text !== undefined && widest(n.text, n.bold) <= USABLE.text))) return "max-content";
  return em(need(n));
}

/**
 * The HTML of a node. `fill(leaf)` gives a leaf's own HTML, `times` how long lists are. With hold: false nothing is
 * kept from being pressed, for seeing whether a frame the check refuses would have been good without it.
 */
export function html(n, { fill, times = 3, hold = true }, style = "") {
  if (!n.kids) {
    const text = n.kind === "text" ? `${n.cut ? "white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" : n.wrap === false ? "white-space:nowrap;" : ""}` : "";
    return `<div class="leaf" data-kind="${n.kind}"${n.cut ? " data-cut" : ""}${n.wrap === false ? " data-one" : ""} style="${text}${esc(style)}">${fill(n)}</div>`;
  }
  const kids = n.each ? Array.from({ length: times }, () => n.kids[0]) : n.kids;
  const css = [`gap:${n.gap ?? 8}px`, `padding:${(n.pad ?? 0) + (n.card ? 16 : 0)}px`];
  if (n.card) css.push("border:1px solid #bbb");
  let kid = () => "max-width:100%;";
  const across = n.dir === "across";
  const least = (k, most) => (hold ? `min-width:${held(k) === "max-content" || !most ? held(k) : `min(100%, ${held(k)})`};` : "");
  if (n.columns || (across && n.shares)) {
    css.push("display:grid", `grid-template-columns:${n.columns ? `repeat(${n.columns}, minmax(0, 1fr))` : n.shares.map((s) => `minmax(0, ${s}fr)`).join(" ")}`);
    kid = () => "min-width:0;";
  } else if (!across) {
    css.push("display:flex", "flex-direction:column", `align-items:${(n.align ?? "start") === "start" ? "stretch" : AT[n.align]}`);
    // one in the middle or at the end is as wide as it likes to be, which can be less than is of use
    kid = (k) => ((n.align ?? "start") === "start" ? "min-width:0;max-width:100%;" : `max-width:100%;${least(k, true)}`);
  } else {
    css.push("display:flex", `align-items:${AT[n.align ?? "start"]}`, `justify-content:${n.room === "between" ? "space-between" : "flex-start"}`);
    const grow = (i) => (Array.isArray(n.room) && n.room.includes(i) ? 1 : 0);
    if (n.narrow === "keep") kid = (k, i) => `flex:${grow(i)} 1 auto;${least(k, false)}`;
    else if (n.narrow === "scroll") {
      css.push("overflow-x:auto");
      kid = (k) => `flex:none;max-width:${em(hold && Number.isFinite(need(k)) ? Math.max(SCROLLED * EM, need(k)) : SCROLLED * EM)};${least(k, false)}`;
    } else if (n.narrow === "stack") {
      // beside one another while each of them, equally wide, has what it needs; else all under one another
      css.push("flex-wrap:wrap");
      const all = kids.length * Math.max(...n.kids.map(need));
      kid = (k) => `flex:1 1 calc((${em(all)} + ${(kids.length - 1) * (n.gap ?? 8)}px - 100%) * 999);max-width:100%;${least(k, true)}`;
    } else {
      css.push("flex-wrap:wrap");
      kid = (k, i) => `flex:${grow(i)} 1 auto;max-width:100%;${least(k, true)}`;
    }
  }
  // a list in a list is short: how long one is matters, not how many there are in all
  const within = n.each ? Math.min(times, 3) : times;
  const inner = kids.map((k, i) => html(k, { fill, times: within, hold }, kid(k, n.each ? 0 : i))).join("");
  return `<div class="frame"${across && n.narrow === "scroll" ? " data-scrolls" : ""} style="box-sizing:border-box;min-width:0;${css.join(";")};${esc(style)}">${inner}</div>`;
}
