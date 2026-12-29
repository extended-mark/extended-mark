// The site in a real Chromium: Home and its two libraries; the playground, which draws a page, follows the editor, and whose
// Markdown and $state follow the reader; and the pages compiled live, built ahead and in an app. Chromium is XTMD_CHROMIUM, or /usr/bin/chromium; none is
// downloaded. Skipped when @extended-mark/mui isn't built yet, or there is no Chromium or xtmd.wasm.

import { test, before, after, describe } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { startServer } from "../server.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const app = join(here, "..");
const chromiumPath = process.env.XTMD_CHROMIUM ?? "/usr/bin/chromium";
const built = existsSync(join(app, "node_modules/@extended-mark/mui/dist/index.js"));

const skip = !built
  ? "@extended-mark/mui is not built: run node tools/release/build-ts.mjs"
  : !existsSync(chromiumPath)
    ? `no Chromium at ${chromiumPath}: set XTMD_CHROMIUM`
    : !existsSync(join(app, "node_modules/@extended-mark/wasm/xtmd.wasm"))
      ? "no xtmd.wasm: run compiler/wasm/build.sh"
      : false;

const quiet = { info() {}, warn() {}, error: (m, f) => process.stderr.write(`server: ${m} ${JSON.stringify(f ?? {})}\n`) };

describe("the site in Chromium", { skip }, () => {
  let server;
  let browser;
  let tab;
  const pageErrors = [];

  before(async () => {
    // the bundle as it ships: minified, Monaco and its worker included
    const { buildBundle } = await import("../build.mjs");
    await buildBundle();
    server = await startServer({ port: 0, host: "127.0.0.1", buildBundle: false, log: quiet, notifyUrl: "", notifyToken: "" });
    const { chromium } = await import("playwright-core");
    browser = await chromium.launch({ executablePath: chromiumPath, headless: true });
    tab = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    tab.setDefaultTimeout(20_000);
    tab.on("pageerror", (e) => pageErrors.push(e));
    tab.on("console", (m) => {
      if (m.type() === "error") pageErrors.push(new Error(m.text()));
    });
  });

  after(async () => {
    await browser?.close();
    await server?.close();
  });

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
    assert.equal(await tab.getByTestId("example-picker").inputValue(), "counter");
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
    await tab.getByTestId("example-picker").selectOption("slider");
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
    await tab.getByTestId("example-picker").selectOption("list");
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
    await tab.getByTestId("example-picker").selectOption("release-flow");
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
    await tab.getByTestId("example-picker").selectOption("slider");
    await compiled("ok");
    await typeAtEnd("\nAn edit to throw away.\n");
    await tab.waitForFunction(() => document.querySelector("[data-testid=markdown-output]")?.textContent?.includes("An edit to throw away."));
    await tab.reload();
    await tab.waitForSelector("[data-testid=status][data-state=ok]");
    assert.equal(await tab.getByTestId("example-picker").inputValue(), "slider");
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
    await tab.getByTestId("example-picker").selectOption("counter");
    await compiled("ok");
  });

  test("a prose comment, @// to the end of the line, is coloured as a comment and draws nothing", async () => {
    await tab.getByTestId("example-picker").selectOption("slider");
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

  /** A tab of its own on one of the other pages; what goes wrong in it fails the test. */
  async function opened(path, fn, options = {}) {
    const t = await browser.newPage({ viewport: { width: 1280, height: 900 }, ...options });
    const errors = [];
    t.on("pageerror", (e) => errors.push(String(e)));
    try {
      await t.goto(`${server.url}${path}`);
      await fn(t);
      assert.deepEqual(errors, []);
    } finally {
      await t.close();
    }
  }

  test("/built: whole with no script, taken over by its own, with the reader's theme", async () => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const still = await context.newPage();
    await still.goto(`${server.url}/built`);
    assert.match(await still.locator("article").innerText(), /31 g[\s\S]*0:45\s+First pour, 175 ml/);
    // and Home, with Material UI's look before any script
    await still.goto(server.url);
    const book = still.getByTestId("dinner").getByRole("button", { name: "Book the Barn" });
    assert.ok(await book.isVisible());
    assert.equal(await book.evaluate((b) => getComputedStyle(b).borderRadius), "10px");
    await context.close();

    const asked = [];
    await opened("/built", async (t) => {
      t.on("request", (r) => asked.push(new URL(r.url()).pathname));
      await t.reload();
      const main = t.locator("article [data-xtmd-root]");
      await main.getByLabel("Cups").fill("4");
      await main.getByText("62 g", { exact: true }).or(main.getByText("63 g", { exact: true })).waitFor();
      await main.getByLabel("Time, in seconds").fill("100");
      await main.getByText("800 of 1000 ml poured").waitFor();
      // the page is told the reader's theme, and a change of it
      assert.equal(await main.getAttribute("data-xtmd-theme"), "light");
      await t.emulateMedia({ colorScheme: "dark" });
      await t.waitForFunction(() => document.querySelector("article [data-xtmd-root]").dataset.xtmdTheme === "dark");
      // what is said of it: no compiler, no runtime, no IR was fetched
      assert.match(await t.getByTestId("facts").innerText(), /Script, zipped\s+\d+ kB/);
      assert.ok(!asked.some((p) => /wasm|ir\.json|playground/.test(p)), asked.join(" "));
    });
  });

  /** The seats of the frames page, by the line they stand on. */
  const lines = (page) =>
    page.getByRole("option").evaluateAll((seats) => {
      const tops = seats.map((s) => Math.round(s.getBoundingClientRect().top));
      return [...new Set(tops)].map((y) => tops.filter((t) => t === y).length);
    });

  test("frames: the example draws in the playground and on /live, four seats on a line on a phone too", async () => {
    await opened("/playground?example=frames", async (t) => {
      await t.waitForSelector("[data-testid=status][data-state=ok]");
      await t.getByTestId("preview").getByRole("option", { name: "B4" }).waitFor();
      assert.deepEqual(await lines(t.getByTestId("preview")), [4, 4]);
    });
    await opened(
      "/live",
      async (t) => {
        await t.getByTestId("picker").selectOption("frames");
        const page = t.getByTestId("page");
        await page.getByRole("option", { name: "A3" }).click();
        assert.deepEqual(await lines(page), [4, 4]);
        await page.getByLabel("Name").fill("Ada");
        await page.getByRole("button", { name: "Book" }).click();
        await page.getByText("Seat A3 is booked for Ada.").waitFor();
        // a layout that breaks on a phone doesn't compile, here in the browser too
        const box = t.getByTestId("source");
        await box.fill((await box.inputValue()).replace("@frame(columns = 4)", "@frame(columns = 9)"));
        await t.waitForFunction(() => document.querySelector("[data-testid=status]").dataset.state === "errors");
        assert.ok(await t.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      },
      { viewport: { width: 390, height: 844 } },
    );
  });

  test("/built and /embedded are laid out by frames, a title beside its buttons on a phone", async () => {
    const phone = { viewport: { width: 390, height: 844 } };
    await opened("/built", async (t) => assert.ok((await t.locator("article [data-part=frame]").count()) >= 8), phone);
    await opened(
      "/embedded",
      async (t) => {
        const more = await t.getByRole("button", { name: "More Rye bread" }).boundingBox();
        const title = await t.locator("[data-xtmd-root]").getByText("Rye bread", { exact: true }).boundingBox();
        assert.ok(title.x + title.width <= more.x && title.y < more.y + more.height && more.y < title.y + 2 * title.height, JSON.stringify({ title, more }));
      },
      phone,
    );
  });

  test("/embedded: the app holds its state, gives it values, hears what it calls, and says what was refused", async () => {
    await opened("/embedded", async (t) => {
      const main = t.locator("[data-xtmd-root]");
      const holds = t.getByTestId("holds");
      await main.getByText("18 €, 2 in the basket").waitFor();
      await main.getByRole("button", { name: "More Forest honey" }).click();
      await main.getByText("36 €, 3 in the basket").waitFor();
      assert.match(await holds.innerText(), /1 × Forest honey/);
      // past the budget: the write is refused, and the app says by which rule
      await main.getByRole("button", { name: "More Forest honey" }).click();
      await main.getByRole("button", { name: "More Forest honey" }).click();
      await t.getByTestId("refused").waitFor();
      assert.match(await t.getByTestId("refused").innerText(), /the basket stays within the budget/);
      await main.getByText("54 €, 4 in the basket").waitFor();
      // kept, changed, and brought back
      await t.getByRole("button", { name: "Keep for later" }).click();
      await main.getByRole("button", { name: "Fewer Green tea" }).click();
      await main.getByText("42 €, 3 in the basket").waitFor();
      await t.getByRole("button", { name: "Bring it back" }).click();
      await main.getByText("54 €, 4 in the basket").waitFor();
      // heard, in the currency it was given
      await t.getByTestId("currency").selectOption("$");
      await main.getByText("54 $, 4 in the basket").waitFor();
      await main.getByRole("button", { name: "Order" }).click();
      assert.match(await t.getByTestId("orders").innerText(), /Order 1: 4 things, 54 \$/);
      await t.getByRole("switch", { name: "The shop is open" }).uncheck();
      assert.ok(await main.getByRole("button", { name: "The shop is closed" }).isDisabled());
    });
  });

  test("/embedded: an IR that can't be had is said, and reported", async () => {
    const t = await browser.newPage();
    try {
      await t.route("**/basket.ir.json", (r) => r.fulfill({ status: 404, body: "gone" }));
      const reported = t.waitForRequest((r) => r.url().endsWith("/api/report") && r.method() === "POST");
      await t.goto(`${server.url}/embedded`);
      assert.equal(JSON.parse((await reported).postData()).kind, "embedded-start");
      assert.match(await t.getByTestId("app").innerText(), /couldn’t be loaded: .*404/);
    } finally {
      await t.close();
    }
  });

  test("/live: compiled as it is typed, its $state kept, and a broken draft kept back", async () => {
    await opened("/live", async (t) => {
      const ok = () => t.waitForFunction(() => document.querySelector("[data-testid=status]").dataset.state === "ok");
      const page = t.getByTestId("page");
      const box = t.getByTestId("source");
      await ok();
      await t.getByTestId("picker").selectOption("triangle");
      await page.getByText("The area is 16 squares.").or(page.getByText("The area is 17 squares.")).waitFor();
      await t.getByTestId("picker").selectOption("counter");
      await page.getByRole("button", { name: "Add 1" }).click();
      await page.getByText("1", { exact: true }).waitFor();
      await box.fill((await box.inputValue()).replace("@counter;", "@counter(by = 5);"));
      await page.getByRole("button", { name: "Add 5" }).click();
      await page.getByText("6", { exact: true }).waitFor();
      await box.fill((await box.inputValue()).replace("@counter(by = 5);", "@counter(by = );"));
      await t.waitForFunction(() => document.querySelector("[data-testid=status]").dataset.state === "errors");
      assert.match(await t.getByTestId("status").textContent(), /^Doesn’t compile \(\d+ errors?\): page\.xtmd:\d+:\d+: /);
      assert.ok(await page.getByRole("button", { name: "Add 5" }).isVisible(), "the last page that compiled stays");
    });
  });

  test("every page fits a phone, says what it is, and is one tap from the others", async () => {
    for (const [path, name] of [["/", "One document. Any component library."], ["/built", /ready before you came/], ["/embedded", "A page in an app"], ["/live", "A page as you write it"]]) {
      await opened(
        path,
        async (t) => {
          await t.waitForSelector("[data-xtmd-root] [data-part]");
          assert.ok(await t.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${path} is wider than a phone`);
          assert.equal(await t.getByRole("heading", { level: 1, name }).first().isVisible(), true);
          await t.getByRole("button", { name: "Pages" }).click();
          const nav = t.getByRole("navigation", { name: "Pages" });
          await nav.getByText("As a ready page").waitFor();
          assert.deepEqual(await nav.getByRole("link").evaluateAll((l) => l.map((a) => a.getAttribute("href"))), ["/playground", "/chat", "/live", "/built", "/embedded"]);
        },
        { viewport: { width: 390, height: 844 } },
      );
    }
  });

  test("Home: the library is changed under the page, and what was filled in stays", async () => {
    await opened("/", async (t) => {
      const dinner = t.getByTestId("dinner");
      const mui = () => dinner.locator("[data-xtmd-root] [class*=Mui]").count();
      assert.ok((await mui()) > 5);
      await dinner.getByRole("option", { name: "Roof" }).click();
      await dinner.getByLabel("Your name").fill("Mina");
      await dinner.getByRole("button", { name: "Book the Roof" }).click();
      // by the keyboard, as tabs are
      await t.getByRole("tab", { name: "Material UI" }).focus();
      await t.keyboard.press("ArrowRight");
      await t.waitForSelector("[data-testid=dinner][data-library=own]");
      await dinner.getByText("The Roof is yours, Mina.").waitFor();
      assert.equal(await mui(), 0, "none of it is Material UI's now");
      assert.equal(await dinner.getByLabel("Your name").inputValue(), "Mina");
      await dinner.getByRole("option", { name: "Hall" }).click();
      await t.getByRole("tab", { name: "Material UI" }).click();
      await dinner.getByRole("button", { name: "Book the Hall" }).waitFor();
      assert.ok((await mui()) > 5);
    });
  });

  test("Home: a model's answer is drawn as it was written, and works", async () => {
    await opened("/", async (t) => {
      const agent = t.getByTestId("agent");
      await agent.scrollIntoViewIfNeeded();
      const page = t.getByTestId("agent-page");
      // the first of it is there while the rest is still to come
      await page.getByRole("heading", { name: "Where shall we meet?" }).waitFor();
      assert.equal(await agent.getAttribute("data-state"), "writing");
      await t.waitForSelector("[data-testid=agent][data-state=done]");
      await page.getByRole("button", { name: "Vote Oslo" }).click();
      await page.getByText("9 votes.").waitFor();
    });
  });

  test("the chat: an answer drawn while it comes, and sent back once when it is wrong", async () => {
    const t = await browser.newPage({ viewport: { width: 390, height: 844 } });
    try {
      const asked = [];
      await t.route("**/api/chat", (r) => {
        asked.push(JSON.parse(r.request().postData()).messages);
        const said = asked.length === 1 ? "```xtmd\nimport blocks;\n@@@\n# Glasses\n\n@nowhere;\n```" : "import blocks;\n$state { n: number = 0; }\n@@@\n# Glasses\n\n@press(label = \"Add\", click = fn() { $state.n = $state.n + 1; });\n\n\\{$state.n} today\n";
        return r.fulfill({ contentType: "application/x-ndjson", body: `${JSON.stringify({ thought: "Glasses, " })}\n${JSON.stringify({ thought: "so a number." })}\n${JSON.stringify({ text: said })}\n` });
      });
      await t.goto(`${server.url}/chat`);
      await t.getByRole("textbox", { name: "Your message" }).fill("Count my glasses");
      await t.getByRole("button", { name: "Send" }).click();
      const answer = t.locator("[data-testid=answer][data-state=done]");
      await answer.getByRole("button", { name: "Add" }).click();
      await answer.getByText("1 today").waitFor();
      assert.match(await t.getByTestId("how").innerText(), /Corrected itself once/);
      assert.equal(await t.getByTestId("thinking").count(), 0, "folded away once the page is there");
      await answer.getByRole("button", { name: "Show the thinking" }).click();
      assert.equal(await t.getByTestId("thinking").innerText(), "Glasses, so a number.");
      assert.match(asked[1].at(-1).content, /nowhere/);
      assert.ok(await t.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    } finally {
      await t.close();
    }
  });

  test("Home: the same page at another width is laid out by its frames", async () => {
    await opened("/", async (t) => {
      const page = t.getByTestId("stretch");
      await t.getByRole("slider", { name: "How wide the page is" }).fill("288");
      await t.waitForFunction(() => document.querySelector("[data-testid=stretch]").getBoundingClientRect().width < 340);
      const rooms = await page.getByRole("option").evaluateAll((o) => o.map((x) => { const b = x.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.width), x.scrollWidth <= x.clientWidth]; }));
      assert.equal(rooms.length, 3);
      for (const [top, width, fits] of rooms) assert.deepEqual([top, width, fits], [rooms[0][0], rooms[0][1], true]);
    });
  });

  test("light and dark: the reader's choice, kept on the next page, and told to the documents", async () => {
    await opened("/", async (t) => {
      const ground = () => t.evaluate(() => getComputedStyle(document.body).backgroundColor);
      assert.equal(await ground(), "rgb(238, 242, 247)");
      await t.getByRole("button", { name: "Dark colours" }).click();
      await t.waitForFunction(() => getComputedStyle(document.body).backgroundColor === "rgb(14, 18, 25)");
      await t.waitForSelector("[data-testid=dinner] [data-xtmd-root][data-xtmd-theme=dark]");
      await t.goto(`${server.url}/playground`);
      await t.waitForSelector("[data-testid=status][data-state=ok]");
      assert.equal(await ground(), "rgb(14, 18, 25)");
      await t.waitForSelector("[data-testid=preview] [data-xtmd-root][data-xtmd-theme=dark]");
      assert.equal(await t.locator(".monaco-editor").first().evaluate((e) => getComputedStyle(e).backgroundColor), "rgb(24, 31, 43)");
    });
  });

  test("no errors in the browser's console", () => {
    assert.deepEqual(
      pageErrors.map((e) => e.message),
      [],
    );
  });
});
