// The playground in a real Chromium, typing as a person does: it draws a page, follows the editor, and its Markdown and $state
// follow the reader. The tests share a tab, each going on from the one before.

import { test, before, after, describe } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { skip, start } from "./site.mjs";

describe("the playground in Chromium", { skip }, () => {
  let site;
  let server;
  let browser;
  let opened;
  let tab;
  const pageErrors = [];

  before(async () => {
    site = await start();
    ({ server, browser, opened } = site);
    tab = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    tab.setDefaultTimeout(20_000);
    tab.on("pageerror", (e) => pageErrors.push(e));
    tab.on("console", (m) => {
      if (m.type() === "error") pageErrors.push(new Error(m.text()));
    });
  });

  after(() => site?.stop());

  const status = () => tab.getByTestId("status");
  const preview = () => tab.getByTestId("preview");
  const markdown = () => tab.getByTestId("markdown-output");

  /** Waits for the compile the last edit started to finish with the given state. */
  async function compiled(state = "ok") {
    await tab.waitForFunction(() => !["pending", "compiling", "loading"].includes(document.querySelector("[data-testid=status]")?.dataset.state ?? ""));
    assert.equal(await status().getAttribute("data-state"), state, `status: ${await status().textContent()}`);
  }

  /** Brings a tab of the playground's to the front. */
  const show = (name) => tab.getByRole("tab", { name }).click();

  /** Types at the end of the editor as a reader would, and as the video's take does: a real
   * click in the editor, Control+End, then the keys. */
  async function typeAtEnd(text) {
    const editor = tab.getByTestId("editor");
    await editor.click();
    await editor.press("Control+End");
    await tab.keyboard.type(text);
  }

  /** What the editor holds, read through the playground's read-only window.playground. */
  const source = () => tab.evaluate(() => window.playground.source());
  const caret = () => tab.evaluate(() => window.playground.caret());
  const markers = () => tab.evaluate(() => window.playground.markers());

  test("loads the first example and draws it", async () => {
    await tab.goto(`${server.url}/playground`);
    await tab.waitForSelector('[data-testid=status][data-state=ok]');
    assert.equal(await tab.locator("[data-example][aria-pressed=true]").getAttribute("data-example"), "counter");
    await preview().getByRole("button", { name: "Add 1" }).waitFor();
    assert.match(await preview().textContent(), /Count/);
    assert.match(await markdown().textContent(), /Count: \*\*0\*\*/);
    assert.equal(await preview().getAttribute("data-stale"), "false");
  });

  test("the editor colours Extended Mark: $state and a Markdown heading get their tokens and colours", async () => {
    assert.equal(await tab.evaluate(() => window.playground.language()), "xtmd");
    const lines = (await source()).split("\n");
    const state = await tab.evaluate(() => window.playground.tokens(1));
    assert.deepEqual(state[0], { text: "$state", type: "state.xtmd" });
    const headingLine = lines.indexOf("# A counter") + 1;
    assert.ok(headingLine > 0);
    assert.deepEqual(await tab.evaluate((n) => window.playground.tokens(n), headingLine), [{ text: "# A counter", type: "heading.xtmd" }]);
    const divider = await tab.evaluate((n) => window.playground.tokens(n), lines.indexOf("@@@") + 1);
    assert.deepEqual(divider, [{ text: "@@@", type: "divider.xtmd" }]);
    const call = await tab.evaluate((n) => window.playground.tokens(n), lines.indexOf("@counter;") + 1);
    assert.equal(call[0].type, "call.xtmd");
    // and Monaco draws them with the playground's colours: a class of its own for each. It
    // draws only the lines in view, so the heading's line is brought into view first
    assert.equal(await tab.evaluate(() => window.playground.select("# A counter")), true);
    await tab.waitForSelector("[data-testid=editor] .view-lines >> text=# A counter");
    const drawn = await tab.evaluate(() => {
      const spans = [...document.querySelectorAll("[data-testid=editor] .view-lines span span")];
      const look = (text) => {
        // Monaco draws a space as a no-break space
        const s = spans.find((x) => x.textContent.replace(/\u00a0/g, " ") === text);
        if (!s) return null;
        const cs = getComputedStyle(s);
        return { cls: s.className, color: cs.color, weight: cs.fontWeight };
      };
      return { state: look("$state"), heading: look("# A counter"), number: look("0") };
    });
    assert.match(drawn.state.cls, /\bmtk\d+\b/);
    assert.equal(drawn.state.color, "rgb(117, 53, 154)", "$state in its colour");
    assert.equal(drawn.state.weight, "700");
    assert.match(drawn.heading.cls, /\bmtk\d+\b/);
    assert.notEqual(drawn.heading.cls, drawn.state.cls);
    assert.equal(drawn.heading.color, "rgb(21, 27, 38)", "a heading in the text colour, bold");
    assert.equal(drawn.heading.weight, "700");
    assert.equal(drawn.number.color, "rgb(138, 90, 0)", "a number in its colour");
  });

  test("typing into the editor redraws the page", async () => {
    await typeAtEnd("\n@counter(by = 5);\n");
    await preview().getByRole("button", { name: "Add 5" }).waitFor();
    await compiled("ok");
    assert.equal(await preview().getByRole("button", { name: "Add 1" }).count(), 1, "the first counter is still there");
  });

  test("pressing a button in the page updates its Markdown and $state", async () => {
    await preview().getByRole("button", { name: "Add 5" }).click();
    await tab.waitForFunction(() => document.querySelector("[data-testid=markdown-output]")?.textContent?.includes("Count: **5**"));
    await tab.getByTestId("tab-state").click();
    assert.equal(await tab.locator("#state-count").inputValue(), "5");
    await show("Page");
    await preview().getByRole("button", { name: "Add 1" }).click();
    await tab.waitForFunction(() => document.querySelector("#state-count")?.value === "6");
    assert.match(await markdown().textContent(), /Count: \*\*6\*\*/);
  });

  test("a recompile keeps $state", async () => {
    await typeAtEnd("\nMore prose.\n");
    await tab.waitForFunction(() => document.querySelector("[data-testid=markdown-output]")?.textContent?.includes("More prose."));
    await compiled("ok");
    assert.equal(await tab.locator("#state-count").inputValue(), "6");
  });

  test("an error lists its diagnostics and keeps the last page, stale", async () => {
    await typeAtEnd("@nowhere;");
    await tab.waitForSelector("[data-testid=status][data-state=errors]");
    assert.equal(await preview().getAttribute("data-stale"), "true");
    assert.equal(await tab.getByTestId("stale-banner").isVisible(), true);
    assert.equal(await preview().getByRole("button", { name: "Add 5" }).count(), 1, "the last page is still drawn");
    assert.match(await tab.getByTestId("tab-diagnostics").innerText(), /Problems\s*[1-9]/);

    await tab.getByTestId("tab-diagnostics").click();
    const first = tab.getByTestId("diagnostic").first();
    const line = Number(await first.getAttribute("data-line"));
    assert.equal((await source()).split("\n")[line - 1], "@nowhere;", "the diagnostic is on the line typed");
    assert.match(await first.textContent(), new RegExp(`${line}:\\d+`));
  });

  test("clicking a diagnostic moves Monaco's caret there and reveals it", async () => {
    const first = tab.getByTestId("diagnostic").first();
    const line = Number(await first.getAttribute("data-line"));
    const col = Number(await first.getAttribute("data-col"));
    // to the top first: the error's line is out of view
    const editor = tab.getByTestId("editor");
    await editor.click();
    await editor.press("Control+Home");
    await tab.waitForFunction((l) => window.playground.visibleLines().last < l, line);
    await first.getByRole("button", { name: `Go to line ${line}` }).click();
    assert.deepEqual(await caret(), { line, col });
    await tab.waitForFunction((l) => { const v = window.playground.visibleLines(); return v.first <= l && l <= v.last; }, line);
    assert.equal(await tab.evaluate(() => window.playground.hasFocus()), true, "the editor has the focus, to fix it there");

    // fix it there: the page is fresh again
    await tab.keyboard.press("Home");
    await tab.keyboard.press("Shift+End");
    await tab.keyboard.press("Backspace");
    await tab.waitForSelector("[data-testid=status][data-state=ok]");
    assert.equal(await preview().getAttribute("data-stale"), "false");
    assert.equal(await tab.getByTestId("diagnostic").count(), 0);
  });

  test("markers: a mistake is underlined where it is, and taking it out clears it", async () => {
    // as the video types it: auto-closed pairs are stepped over, so the text is exactly this
    const mistake = '@counter(by = "five");';
    await typeAtEnd(mistake);
    assert.ok((await source()).endsWith("\n" + mistake), JSON.stringify((await source()).slice(-40)));
    await tab.waitForSelector("[data-testid=status][data-state=errors]");
    const line = (await source()).split("\n").length;
    await tab.waitForFunction(() => window.playground.markers().length > 0);
    const found = await markers();
    assert.ok(found.length >= 1);
    for (const m of found) {
      assert.equal(m.line, line, `on the line typed: ${JSON.stringify(m)}`);
      assert.equal(m.severity, "error");
      assert.ok(m.code && m.message, "with the compiler's code and message");
      assert.ok(m.endLine > m.line || m.endCol >= m.col);
    }
    await tab.waitForSelector("[data-testid=editor] .squiggly-error");
    assert.equal(await tab.locator("[data-testid=editor] .line-numbers.has-error").count(), 1, "the line's number is marked too");

    const editor = tab.getByTestId("editor");
    await editor.click();
    await editor.press("Control+End");
    for (let k = 0; k < mistake.length; k++) await tab.keyboard.press("Backspace");
    await tab.waitForSelector("[data-testid=status][data-state=ok]");
    assert.deepEqual(await markers(), []);
    assert.equal(await tab.locator("[data-testid=editor] .squiggly-error").count(), 0);
    assert.equal(await tab.locator("[data-testid=editor] .line-numbers.has-error").count(), 0);
  });

  test("a widget that fails while drawn is marked on the call that placed it, until it draws", async () => {
    // a second counter whose step divides by the count, which starts at 0
    const call = "@counter(by = (100 / $state.count).round());";
    await typeAtEnd("\n" + call);
    await compiled("ok");
    // the count the tests before left is kept: back to its starting 0
    await tab.getByTestId("tab-state").click();
    await tab.getByTestId("state-reset").click();
    const line = (await source()).split("\n").length;
    await tab.waitForFunction(() => window.playground.failures().length > 0);
    const [m] = await tab.evaluate(() => window.playground.failures());
    assert.equal(m.line, line, `on the line it is written on: ${JSON.stringify(m)}`);
    assert.equal(m.col, 1);
    assert.equal(m.severity, "error");
    assert.match(m.message, /^counter failed: .*division by zero.*, when the page was drawn$/);
    assert.deepEqual(await markers(), [], "the compiler's markers are its own: this compiled");
    // a count of 1 draws it, and the mark goes
    await show("Page");
    await tab.locator("[data-part=press]").first().click();
    await tab.waitForFunction(() => window.playground.failures().length === 0);
    const editor = tab.getByTestId("editor");
    await editor.click();
    await editor.press("Control+End");
    for (let k = 0; k <= call.length; k++) await tab.keyboard.press("Backspace");
    await compiled("ok");
    await tab.getByTestId("tab-markdown").click();
  });

  test("an example from the picker, and a $state write refused by its rule", async () => {
    await tab.locator('[data-example="slider"]').click();
    await tab.waitForSelector("[data-testid=status][data-state=ok]");
    await tab.waitForFunction(() => document.querySelector("[data-testid=markdown-output]")?.textContent?.includes("Level **4**, limit **7**"));
    await tab.getByTestId("tab-state").click();

    const level = tab.locator("#state-level");
    await level.fill("9");
    await level.press("Enter");
    const msg = tab.getByTestId("state-level").getByTestId("refusal");
    await msg.waitFor({ state: "visible" });
    assert.match(await msg.textContent(), /the level stays at or below the limit/);
    assert.equal(await level.inputValue(), "4", "the refused value is not kept");
    assert.match(await markdown().textContent(), /Level \*\*4\*\*/);

    await level.fill("2");
    await level.press("Enter");
    await tab.waitForFunction(() => document.querySelector("[data-testid=markdown-output]")?.textContent?.includes("Level **2**"));
    assert.equal(await msg.count(), 0);
    await tab.waitForSelector("[data-testid=state-level][data-changed=true]");
  });

  test("a kept $state value that no longer fits its field starts again from its default", async () => {
    const level = tab.locator("#state-level");
    await level.fill("6");
    await level.press("Enter");
    await tab.waitForFunction(() => document.querySelector("[data-testid=markdown-output]")?.textContent?.includes("Level **6**"));
    // the field now allows 0..5: 6 doesn't fit, so level is 4 again; limit keeps its 7
    assert.equal(await tab.evaluate(() => window.playground.select("level: int 0..10 = 4;")), true);
    await tab.keyboard.insertText("level: int 0..5 = 4;");
    await tab.waitForFunction(() => document.querySelector("[data-testid=markdown-output]")?.textContent?.includes("Level **4**, limit **7**"));
    await compiled("ok");
    assert.equal(await tab.locator("#state-level").inputValue(), "4");
    assert.match(await tab.getByTestId("state-level").textContent(), /int 0\.\.5/);
  });

  test("a list page: rows follow their items", async () => {
    await tab.locator('[data-example="list"]').click();
    await tab.waitForSelector("[data-testid=status][data-state=ok]");
    await tab.getByTestId("tab-markdown").click();
    await tab.waitForFunction(() => document.querySelector("[data-testid=markdown-output]")?.textContent?.includes("Write the page"));
    await show("Page");
    await preview().getByRole("button", { name: "Drop" }).first().click();
    await tab.waitForFunction(() => !document.querySelector("[data-testid=markdown-output]")?.textContent?.includes("Write the page"));
    assert.match(await markdown().textContent(), /- \[x\] Try it in the playground/);
  });

  test("a $state list edited as JSON, and a value of the wrong shape refused", async () => {
    await tab.getByTestId("tab-state").click();
    const row = tab.getByTestId("state-tasks");
    // written as Extended Mark writes it, each record's fields in the order task declares them
    assert.match(await row.locator("pre").textContent(), /task \{ title = "Ship it", done = false \}/);
    await row.getByRole("button", { name: "Edit tasks" }).click();
    const area = row.getByRole("textbox", { name: "tasks as IR JSON" });
    const value = JSON.parse(await area.inputValue());
    value.list.push({ record: { type: "doc/task", fields: { title: { text: "Added as JSON" }, done: { bool: false } } } });
    await area.fill(JSON.stringify(value));
    await row.getByRole("button", { name: "Apply" }).click();
    await tab.waitForFunction(() => document.querySelector("[data-testid=markdown-output]")?.textContent?.includes("- [ ] Added as JSON"));
    assert.equal(await area.isVisible(), false, "the JSON editor closes once applied");
    await preview().getByText("Added as JSON").waitFor({ state: "attached" });

    await row.getByRole("button", { name: "Edit tasks" }).click();
    await area.fill('{"num": "3"}');
    await row.getByRole("button", { name: "Apply" }).click();
    assert.match(await row.getByTestId("refusal").textContent(), /Refused: the value is a number, not a list<task>/);
    assert.match(await markdown().textContent(), /Added as JSON/, "the page is as it was");
    await row.getByRole("button", { name: "Cancel" }).click();
  });

  test("the graphs pack's release flow draws", async () => {
    await tab.locator('[data-example="release-flow"]').click();
    await tab.waitForSelector("[data-testid=status][data-state=ok]");
    await tab.waitForFunction(() => document.querySelector("[data-testid=markdown-output]")?.textContent?.includes("Release flow"));
    for (const step of ["Build", "Test", "Ship"]) assert.match(await preview().textContent(), new RegExp(step));
    // drawn while another tab was in front: its nodes have their places once it is seen
    await show("Page");
    const places = () => preview().locator("svg, [data-part=plane], [data-part=graph]").first().boundingBox();
    assert.ok((await places()).height > 60, JSON.stringify(await places()));
  });

  test("on a phone the text is a tab as well, one thing at a time, and nothing is wider than it", async () => {
    await tab.setViewportSize({ width: 390, height: 844 });
    await show("Text");
    assert.equal(await preview().isVisible(), false);
    // Monaco lays itself out again to the editor's new size
    await tab.waitForFunction(() => {
      const host = document.querySelector("[data-testid=editor]").getBoundingClientRect();
      const inner = document.querySelector("[data-testid=editor] .monaco-editor").getBoundingClientRect();
      return host.width > 380 && host.height > 400 && Math.abs(inner.width - host.width) < 2;
    });
    for (const name of ["Page", "Markdown", /Problems/, "State"]) {
      await show(name);
      assert.equal(await tab.getByTestId("editor").isVisible(), false);
      assert.ok(await tab.evaluate(() => document.documentElement.scrollWidth <= innerWidth), String(name));
    }
    await tab.setViewportSize({ width: 1440, height: 900 });
    await tab.getByTestId("editor").waitFor();
  });

  test("the divider moves with the arrow keys and the mouse", async () => {
    const wide = async () => (await tab.getByTestId("editor").boundingBox()).width;
    const divider = tab.getByRole("separator", { name: "Width of the text" });
    const before = await wide();
    await divider.focus();
    for (let k = 0; k < 4; k++) await tab.keyboard.press("ArrowRight");
    const keyed = await wide();
    assert.ok(keyed > before + 60, `${before} to ${keyed}`);
    const at = await divider.boundingBox();
    await tab.mouse.move(at.x + at.width / 2, at.y + 200);
    await tab.mouse.down();
    await tab.mouse.move(at.x - 240, at.y + 220, { steps: 4 });
    await tab.mouse.up();
    assert.ok((await wide()) < keyed - 200);
    await divider.dblclick();
    assert.ok(Math.abs((await wide()) - before) < 2);
  });

  test("the page follows the example in the address, and an edit is gone when it is opened again", async () => {
    await tab.locator('[data-example="slider"]').click();
    await compiled("ok");
    await typeAtEnd("\nAn edit to throw away.\n");
    await tab.waitForFunction(() => document.querySelector("[data-testid=markdown-output]")?.textContent?.includes("An edit to throw away."));
    await tab.reload();
    await tab.waitForSelector("[data-testid=status][data-state=ok]");
    assert.equal(await tab.locator("[data-example][aria-pressed=true]").getAttribute("data-example"), "slider");
    assert.doesNotMatch(await source(), /An edit to throw away/);
    assert.deepEqual(await caret(), { line: (await source()).split("\n").length, col: 1 }, "the caret starts at the end");
    // where the playground was
    await tab.goto(`${server.url}/?example=counter`);
    await tab.waitForURL(`${server.url}/playground?example=counter`);
    await compiled("ok");
  });

  test("Tab inserts four spaces, and Ctrl+S compiles now", async () => {
    await typeAtEnd("\n");
    await tab.keyboard.press("Tab");
    assert.ok((await source()).endsWith("\n    "), JSON.stringify((await source()).slice(-10)));
    await tab.keyboard.press("Tab");
    assert.ok((await source()).endsWith("\n        "));
    await tab.keyboard.press("Shift+Home");
    await tab.keyboard.press("Backspace");
    await tab.keyboard.press("Backspace");
    await compiled("ok");
    // no edit now, so only Ctrl+S can start a compile
    const before = await tab.evaluate(() => window.playground.compiles());
    await tab.keyboard.press("Control+s");
    await tab.waitForTimeout(800);
    assert.equal(await tab.evaluate(() => window.playground.compiles()) - before, 1, "one compile, straight away");
    await compiled("ok");
  });

  test("a source with no @@@ is prose; one with only code is code", async () => {
    const editor = tab.getByTestId("editor");
    await editor.click();
    await editor.press("Control+a");
    await tab.keyboard.type("# Just prose\n\nSome *words* and `code`.\n");
    assert.equal(await tab.evaluate(() => window.playground.language()), "xtmd-prose");
    assert.deepEqual(await tab.evaluate(() => window.playground.tokens(1)), [{ text: "# Just prose", type: "heading.xtmd" }]);
    const types = (await tab.evaluate(() => window.playground.tokens(3))).map((t) => t.type);
    assert.ok(types.includes("emphasis.xtmd") && types.includes("code.xtmd"), types.join(" "));
    await compiled("ok");
    await tab.waitForFunction(() => document.querySelector("[data-testid=markdown-output]")?.textContent?.includes("# Just prose"));

    await editor.press("Control+a");
    await tab.keyboard.type("$state {\n");
    assert.equal(await tab.evaluate(() => window.playground.language()), "xtmd");
    assert.equal((await tab.evaluate(() => window.playground.tokens(1)))[0].type, "state.xtmd");
    // back to an example, for the tests after this one
    await tab.locator('[data-example="counter"]').click();
    await compiled("ok");
  });

  test("a prose comment, @// to the end of the line, is coloured as a comment and draws nothing", async () => {
    await tab.locator('[data-example="slider"]').click();
    await compiled("ok");
    await typeAtEnd("\n@// a note nobody sees\n");
    await compiled("ok");
    const lines = (await tab.evaluate(() => window.playground.source())).split("\n");
    const at = lines.findIndex((l) => l.startsWith("@// a note")) + 1;
    assert.ok(at > 0);
    assert.deepEqual(await tab.evaluate((n) => window.playground.tokens(n), at), [{ text: "@// a note nobody sees", type: "comment.xtmd" }]);
    assert.doesNotMatch(await markdown().textContent(), /a note nobody sees/);
    assert.doesNotMatch(await preview().textContent(), /a note nobody sees/);
  });

  test("compiles in the browser: no request to the server for a build", async () => {
    const asked = [];
    const seen = (r) => r.url().startsWith(server.url) && r.method() === "POST" && asked.push(r.url());
    tab.on("request", seen);
    await typeAtEnd("\nCompiled here.\n");
    await compiled("ok");
    tab.off("request", seen);
    assert.deepEqual(asked, []);
    assert.match(await preview().textContent(), /Compiled here\./);
  });

  test("a compiler that can't be loaded says so, and the server is told", async () => {
    const other = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    try {
      await other.route("**/xtmd.wasm", (r) => r.fulfill({ status: 404, body: "gone" }));
      const reported = other.waitForRequest((r) => r.url().endsWith("/api/report") && r.method() === "POST");
      await other.goto(`${server.url}/playground`);
      const req = await reported;
      assert.equal(JSON.parse(req.postData()).kind, "compiler-load");
      await other.waitForSelector("[data-testid=status][data-state=error]");
      assert.match(await other.getByTestId("status").textContent(), /Compiler error/);
      assert.match(await other.getByTestId("stale-banner").textContent(), /The compiler could not be loaded/);
    } finally {
      await other.close();
    }
  });


  test("no errors in the browser's console", () => {
    assert.deepEqual(
      pageErrors.map((e) => e.message),
      [],
    );
  });
});
