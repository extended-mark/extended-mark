// The adapter on a page that has every widget it draws: on a server, and in Chromium as a reader uses it, drawn from its
// IR and as the engine built it.

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { createElement as h } from "react";
import { renderToString } from "react-dom/server";
import * as esbuild from "esbuild";
import { chromium } from "playwright-core";
import * as cli from "extended-mark";
import { XtmdDoc } from "@extended-mark/react";
import { build } from "@extended-mark/react/engine";
import { GLYPHS } from "@extended-mark/widgets";
import { drawn, material } from "@extended-mark/mui";
import { ICONS } from "../dist/icons.js";
import { builtPages, bundle, launch, open } from "../../../renderers/testing/browser.mjs";

const at = (f) => fileURLToPath(new URL(f, import.meta.url));
const irs = { everything: await cli.build(at("./everything.xtmd")) };
await builtPages(build, irs, at("./built"), { components: drawn });
const app = (page) => bundle(esbuild, at("./app.mjs"), { alias: { "#page": at(page) } });

test("on a server every widget of the adapter's is on the page, drawn by Material UI", () => {
  const html = renderToString(h(XtmdDoc, { ir: irs.everything, components: material }));
  // what opens over the page isn't there until it is open
  for (const name of ["label", "icon", "press", "field", "slider", "meter", "overlay", "paragraph", "heading", "bullets", "item", "quote", "code", "table", "divider"]) {
    const [, first] = new RegExp(`<xtmd-widget[^>]*data-xtmd-widget="core/${name}"[^>]*>(?:<style[^>]*>[^<]*</style>)*(<[^>]*>)`).exec(html) ?? [];
    assert.match(first ?? "", new RegExp(`data-part="${name}"`), name);
    assert.match(first, /class="[^"]*Mui/, name);
  }
  assert.match(html, /<a class="[^"]*MuiLink-root[^>]*href="https:\/\/github\.com"/);
  assert.ok(!html.includes("javascript:"), "an unsafe link is its words alone");
  // a table's cells are placed one by one, what is marked in them included
  assert.match(html.replace(/<!-- -->/g, ""), /<td[^>]*MuiTableCell[^>]*><strong[^>]*>Sour<\/strong><\/td>/);
  // and layout stays Extended Mark's
  assert.match(html, /<div data-part="frame"/);
});

test("every glyph of core's has an icon", () => assert.deepEqual(Object.keys(ICONS).sort(), Object.keys(GLYPHS).sort()));

for (const [what, file] of [["from its IR", "./page-ir.mjs"], ["as the engine built it", "./page-built.mjs"]]) {
  describe(`in Chromium, ${what}`, () => {
    let browser;
    let page;
    let errors;
    before(async () => {
      browser = await launch(chromium);
      ({ page, errors } = await open(browser, { js: await app(file), irs }));
      page.setDefaultTimeout(5000);
    });
    after(() => browser?.close());
    const says = (words) => page.getByText(words).waitFor();

    test("buttons, tabs, options, radios, switches and checks, by their roles and names", async () => {
      await page.getByRole("button", { name: "Send" }).click();
      await page.getByRole("button", { name: "Add one" }).click();
      await says(/sent 2,/);
      assert.ok(await page.getByRole("button", { name: "Not now" }).isDisabled());
      assert.equal(await page.getByRole("tab", { name: "one" }).getAttribute("aria-selected"), "true");
      // the arrow keys move along a group, as native ones do
      await page.getByRole("tab", { name: "one" }).focus();
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("Enter");
      await says(/tab two,/);
      await page.getByRole("option", { name: "M" }).focus();
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("Enter");
      await says(/size L,/);
      await page.getByRole("radio", { name: "Size S" }).click();
      await says(/size S,/);
      await page.getByRole("switch", { name: "Wide" }).click();
      assert.ok(await page.getByRole("switch", { name: "Wide" }).isChecked());
      assert.equal(await page.getByRole("button", { name: "Bold" }).getAttribute("aria-pressed"), "true");
      await page.getByRole("checkbox", { name: "Ask me first" }).click();
      assert.ok(await page.getByRole("checkbox", { name: "Ask me first" }).isChecked());
    });

    test("a field: what is typed is $state, a write it refuses is put back, and Enter submits", async () => {
      const name = page.getByLabel("Name");
      await name.fill("Grace");
      await says(/name Grace,/);
      // in the middle of the text the caret stays where it is
      await name.focus();
      await page.keyboard.press("Home");
      await page.keyboard.type("Dr ");
      await says(/name Dr Grace,/);
      const before = await page.getByText(/^sent/).textContent();
      await page.keyboard.press("Enter");
      await says(new RegExp(`sent ${Number(/sent (\d+)/.exec(before)[1]) + 10},`));
      const code = page.getByLabel("Code");
      await code.fill("abcdefgh");
      await page.waitForFunction(() => window.__test.heard.some((e) => e.kind === "refused"));
      assert.equal(await code.inputValue(), "abc");
      await page.getByLabel("Note").fill("two\nlines");
      assert.equal(await page.getByLabel("Note").inputValue(), "two\nlines");
    });

    test("a slider keeps to its variable's steps and ends", async () => {
      const level = page.getByRole("slider", { name: "Level" });
      await level.focus();
      await page.keyboard.press("ArrowRight");
      await says(/level 6,/);
      await page.keyboard.press("End");
      await says(/level 10,/);
      assert.equal(await level.getAttribute("aria-valuetext"), "10");
    });

    test("a menu, a dialog and a tooltip open, move, and close", async () => {
      await page.getByRole("button", { name: "Menu" }).click();
      await page.getByRole("button", { name: "First" }).focus();
      await page.keyboard.press("ArrowDown");
      assert.equal(await page.evaluate(() => document.activeElement.textContent), "Second");
      await page.keyboard.press("Enter");
      await page.getByRole("button", { name: "Second" }).waitFor({ state: "hidden" });
      await page.getByRole("button", { name: "Dialog" }).click();
      await page.getByRole("dialog", { name: "Sure?" }).getByText("Do you want to?").waitFor();
      // it is drawn in the page, with the page's tokens
      assert.ok(await page.getByRole("dialog", { name: "Sure?" }).evaluate((e) => !!e.closest("[data-xtmd-root]")));
      await page.keyboard.press("Escape");
      await page.getByRole("dialog").waitFor({ state: "hidden" });
      await page.getByRole("button", { name: "Hover" }).hover();
      await page.getByRole("tooltip").getByText("A word of help").waitFor();
      await page.mouse.move(0, 0);
      await page.getByRole("tooltip").waitFor({ state: "hidden" });
    });

    test("the theme is the page's: core's tokens, and both of its schemes", async () => {
      const token = (n) => page.evaluate((n) => getComputedStyle(document.querySelector("[data-xtmd-root]")).getPropertyValue(n).trim(), n);
      assert.equal(await token("--xtmd-color-accent"), "#006644");
      assert.equal(await token("--xtmd-radius-card"), "12px");
      await page.evaluate(() => window.__test.setMode("dark"));
      await page.waitForFunction(() => document.querySelector("[data-xtmd-root]").dataset.xtmdTheme === "dark");
      assert.equal(await token("--xtmd-color-accent"), "#66ccaa");
      await page.evaluate(() => window.__test.setMode("light"));
    });

    test("it fits from 320 wide: nothing is past the page, cut off, or over what stands beside it", async () => {
      for (const width of [320, 390, 768, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        const bad = await page.evaluate(() => {
          const out = [];
          if (document.documentElement.scrollWidth > innerWidth) out.push(`the page is ${document.documentElement.scrollWidth} wide`);
          for (const frame of document.querySelectorAll("[data-part=frame]")) {
            const items = [...frame.children].map((c) => ({ words: c.textContent, at: c.getBoundingClientRect(), over: c.scrollWidth - c.clientWidth }));
            for (const [k, a] of items.entries()) {
              if (a.over > 1) out.push(`${a.words} is ${a.over} wider than its place`);
              for (const b of items.slice(k + 1)) if (a.at.left < b.at.right - 1 && b.at.left < a.at.right - 1 && a.at.top < b.at.bottom - 1 && b.at.top < a.at.bottom - 1) out.push(`${a.words} is over ${b.words}`);
            }
          }
          return out;
        });
        assert.deepEqual(bad, [], `${width} wide`);
      }
    });

    test("blocks have room between them, and nothing went wrong", async () => {
      const room = await page.evaluate(() => {
        const blocks = [...document.querySelector("[data-xtmd-root]").children].filter((e) => e.tagName !== "STYLE").map((e) => (getComputedStyle(e).display === "contents" ? e.firstElementChild : e).getBoundingClientRect());
        return blocks.slice(1).map((b, k) => Math.round(b.top - blocks[k].bottom));
      });
      assert.ok(room.every((r) => r >= 8), room.join(" "));
      assert.deepEqual(errors, []);
      assert.deepEqual(await page.evaluate(() => window.__test.heard.filter((e) => e.kind !== "refused")), []);
    });
  });
}
