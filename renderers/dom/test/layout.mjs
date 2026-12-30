// What is wrong with a page as a browser drew it: for the blocks' tests, and for tools/score.

/** What is broken in the layout of the page as it is drawn, in words: empty when nothing is. */
export function broken(page) {
  return page.evaluate(() => {
    const out = [];
    const root = document.querySelector(".xtmd-root");
    const name = (el) => `${el.className.toString().split(" ")[0]} "${el.textContent.trim().slice(0, 30)}"`;
    if (document.documentElement.scrollWidth > innerWidth) out.push(`the page is ${document.documentElement.scrollWidth} wide in ${innerWidth}`);
    const paper = root.getBoundingClientRect();
    for (const el of root.querySelectorAll("*")) {
      if (el.closest("svg") !== null && el.tagName !== "svg") continue;
      const b = el.getBoundingClientRect();
      if (b.width === 0 && b.height === 0) continue;
      // what is wider than the page in a box that scrolls can be reached
      let box = el.parentElement;
      while (box !== root && box !== null && !["auto", "scroll"].includes(getComputedStyle(box).overflowX)) box = box.parentElement;
      if (box !== root && box !== null) continue;
      if (b.left < paper.left - 1 || b.right > paper.right + 1) out.push(`${name(el)} sticks out of the page`);
      if (el.matches(".xtmd-flex, .xtmd-sizing, .xtmd-frame") && getComputedStyle(el).overflowX !== "auto") {
        const kids = [...el.children].map((k) => [k, k.getBoundingClientRect()]).filter(([, r]) => r.width > 0 && r.height > 0);
        for (const [k, r] of kids) if (r.left < b.left - 1 || r.right > b.right + 1 || r.top < b.top - 1 || r.bottom > b.bottom + 1) out.push(`${name(k)} sticks out of ${name(el)}`);
        kids.forEach(([k, r], i) => {
          for (const [k2, r2] of kids.slice(i + 1)) if (Math.min(r.right, r2.right) - Math.max(r.left, r2.left) > 1 && Math.min(r.bottom, r2.bottom) - Math.max(r.top, r2.top) > 1) out.push(`${name(k)} overlaps ${name(k2)}`);
        });
      }
      if (el.matches(".xtmd-label, .xtmd-press, .xtmd-field, p")) {
        if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) out.push(`${name(el)} is cut off or runs over`);
        // a column a few letters wide, its text broken over lines: squeezed. Short text on one line is only short
        const letters = el.textContent.trim().length;
        const line = parseFloat(getComputedStyle(el).lineHeight) || parseFloat(getComputedStyle(el).fontSize) * 1.2;
        if (letters >= 6 && b.width < 40 && b.height > line * 1.5) out.push(`${name(el)} is squeezed to ${Math.round(b.width)}`);
      }
    }
    return [...new Set(out)];
  });
}
