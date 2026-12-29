// The site in a real Chromium: Home and its two libraries; the playground, which draws a page, follows the editor, and whose
// Markdown and $state follow the reader; and the pages compiled live, built ahead and in an app. Chromium is XTMD_CHROMIUM, or /usr/bin/chromium; none is
// downloaded. Skipped when @extended-mark/mui isn't built yet, or there is no Chromium or xtmd.wasm.

import { test, before, after, describe } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { startServer } from "../server.mjs";
import { DOCS, pathOf } from "../docs.mjs";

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
  let distDir;
  let browser;
  let tab;
  const pageErrors = [];

  before(async () => {
    // the bundle as it ships: minified, Monaco and its worker included
    const { buildBundle } = await import("../build.mjs");
    // in a folder of its own: dist/ may be served meanwhile. The pages most of these tests type into are in test/pages
    distDir = await mkdtemp(join(tmpdir(), "xtmd-site-test-"));
    await buildBundle({ outdir: distDir });
    server = await startServer({ port: 0, host: "127.0.0.1", buildBundle: false, distDir, examplesDir: fileURLToPath(new URL("pages", import.meta.url)), log: quiet, notifyUrl: "", notifyToken: "" });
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
    if (distDir) await rm(distDir, { recursive: true, force: true });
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

  test("/built: whole with no script, and taken over by its own", async () => {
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
      assert.equal(await main.getAttribute("data-xtmd-theme"), "light");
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

  test("frames: a page of them draws in the playground, and one on /live, as many on a line on a phone too", async () => {
    await opened("/playground?example=frames", async (t) => {
      await t.waitForSelector("[data-testid=status][data-state=ok]");
      await t.getByTestId("preview").getByRole("option", { name: "B4" }).waitFor();
      assert.deepEqual(await lines(t.getByTestId("preview")), [4, 4]);
    });
    await opened(
      "/live",
      async (t) => {
        const page = t.getByTestId("page");
        await page.getByRole("option", { name: "Hall" }).click();
        assert.deepEqual(await lines(page), [3]);
        await page.getByLabel("Your name").fill("Ada");
        await page.getByRole("button", { name: "Book the Hall" }).click();
        await page.getByText("The Hall is yours, Ada.").waitFor();
        // a layout that breaks on a phone doesn't compile, here in the browser too
        const box = t.getByTestId("source");
        await box.fill((await box.inputValue()).replace("columns = 3", "columns = 9"));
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
      await t.getByTestId("picker").selectOption("dinner");
      await page.getByLabel("Your name").fill("Ada");
      await box.fill((await box.inputValue()).replace('name = "Roof"', 'name = "Loft"'));
      await page.getByRole("option", { name: "Loft" }).click();
      await page.getByRole("button", { name: "Book the Loft" }).waitFor();
      assert.equal(await page.getByLabel("Your name").inputValue(), "Ada");
      await box.fill((await box.inputValue()).replace("columns = 3", "columns = "));
      await t.waitForFunction(() => document.querySelector("[data-testid=status]").dataset.state === "errors");
      assert.match(await t.getByTestId("status").textContent(), /^Doesn’t compile \(\d+ errors?\): page\.xtmd:\d+:\d+: /);
      assert.ok(await page.getByRole("button", { name: "Book the Loft" }).isVisible(), "the last page that compiled stays");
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
          await nav.getByText("Get started").waitFor();
assert.deepEqual((await nav.getByRole("link").evaluateAll((l) => l.map((a) => a.getAttribute("href")))).slice(0, 3), ["/playground", "/#start", "/demos"]);
          for (const to of ["start", "ways"]) assert.ok(path !== "/" || (await t.locator(`section#${to}`).count()) === 1, `Home has #${to}`);
          if (path !== "/") assert.deepEqual(await t.getByRole("navigation", { name: "Demos", includeHidden: true }).locator("a").evaluateAll((l) => l.map((a) => a.getAttribute("href"))), ["/live", "/built", "/embedded"]);
        },
        { viewport: { width: 390, height: 844 } },
      );
    }
  });

  test("Demos: the three ways to it, and every example works", async () => {
    await opened("/demos", async (t) => {
      const ways = await t.getByRole("region", { name: "Three ways to use it" }).locator("a").evaluateAll((l) => l.map((a) => a.getAttribute("href")));
      assert.deepEqual(ways, ["/live", "/built", "/embedded"]);
      const examples = JSON.parse(readFileSync(join(app, "examples/index.json"), "utf8"));
      for (const { id } of examples) {
        assert.equal(await t.locator(`section#${id} [data-xtmd-root]`).count(), 1, id);
        assert.equal(await t.locator(`section#${id} a[href="/playground?example=${id}"]`).count(), 1, id);
      }
      const launch = t.locator("section#launch");
      assert.ok(await launch.getByRole("button", { name: "Launch" }).isDisabled());
      for (const what of ["The rollback was tried", "Support knows"]) await launch.getByRole("checkbox", { name: what }).click();
      await launch.getByText("4 of 4 done").waitFor();
      assert.ok(await launch.getByRole("button", { name: "Launch" }).isEnabled());
    });
  });

  test("Docs: whole before any script runs, and every link in them leads somewhere", async () => {
    const seen = new Map();
    for (const { slug } of DOCS) {
      const path = pathOf(slug);
      const html = await (await fetch(server.url + path)).text();
      assert.match(html, /<h1 id="[^"]+"[^>]*data-part="heading"/, path);
      seen.set(path, html);
      assert.doesNotMatch(html, /href="(?!https:)[^"]*\.md[#"]/, `${path} links to a file`);
    }
    for (const [path, html] of seen)
      for (const [, to] of html.matchAll(/href="(\/docs[^"]*)"/g)) {
        const [page, at] = to.split("#");
        assert.ok(seen.has(page), `${path}: ${to}`);
        if (at) assert.ok(seen.get(page).includes(`id="${at}"`), `${path}: ${to}`);
      }
    assert.equal((await fetch(`${server.url}/docs/nothing`)).status, 404);
  });

  test("Docs: a way to install is chosen by its tab, code is copied, and the pages follow each other", async () => {
    await opened("/docs/start", async (t) => {
      await t.getByText("npm i -g extended-mark", { exact: true }).waitFor();
      await t.waitForLoadState("networkidle");
      await t.getByRole("tab", { name: "Windows" }).or(t.getByRole("button", { name: "Windows" })).first().click();
      await t.locator("#doc pre", { hasText: "install.ps1" }).waitFor();
      assert.equal(await t.locator("#doc pre", { hasText: "npm i -g" }).count(), 0);
      await t.context().grantPermissions(["clipboard-read", "clipboard-write"]);
      const check = t.locator("#doc [data-part=code]", { hasText: "xtmd check party.xtmd" });
      await check.getByRole("button", { name: "Copy" }).click();
      await check.getByRole("button", { name: "Copied" }).waitFor();
      assert.equal(await t.evaluate(() => navigator.clipboard.readText()), "xtmd check party.xtmd");
      assert.equal(await t.getByRole("navigation", { name: "On this page" }).locator("a").count(), 6);
      await t.getByRole("navigation", { name: "Before and after" }).getByRole("link", { name: /Overview/ }).click();
      await t.waitForURL("**/docs/overview");
    });
  });

  test("Docs: on a phone nothing is wider than it, and the menu opens", async () => {
    for (const { slug } of DOCS)
      await opened(
        pathOf(slug),
        async (t) => {
          assert.ok(await t.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${slug} is wider than a phone`);
          await t.locator("details > summary").click();
          assert.ok(await t.getByRole("navigation", { name: "All docs" }).getByRole("link", { name: "Grammar" }).isVisible());
        },
        { viewport: { width: 360, height: 800 } },
      );
  });

  test("the console says which xtmd it is, once on every page", async () => {
    const { version } = JSON.parse(readFileSync(join(app, "node_modules/@extended-mark/wasm/package.json"), "utf8"));
    for (const path of ["/", "/playground", "/live", "/built", "/embedded", "/demos", "/docs"]) {
      const t = await browser.newPage();
      const said = [];
      t.on("console", (m) => said.push(m.text()));
      await t.goto(`${server.url}${path}`, { waitUntil: "load" });
      await t.waitForTimeout(300);
      assert.equal(said.filter((x) => x.includes(`xtmd ${version}`)).length, 1, `${path}: ${said}`);
      await t.close();
    }
  });

  test("the bar: every button has its icon, only GitHub is underlined, and they fit from 900 wide", async () => {
    for (const width of [900, 1280])
      await opened(
        "/",
        async (t) => {
          const links = await t.getByRole("navigation", { name: "Pages" }).locator("a").evaluateAll((l) => l.map((a) => [a.textContent, a.querySelectorAll("svg").length, getComputedStyle(a).textDecorationLine]));
          assert.deepEqual(links, [["Get started", 1, "none"], ["Demos", 1, "none"], ["Docs", 1, "none"], ["GitHub", 1, "underline"], ["Playground", 1, "none"]]);
          assert.ok(await t.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `the bar is wider than ${width}`);
        },
        { viewport: { width, height: 700 } },
      );
  });

  test("Home: the library is changed under the page, and what was filled in stays", async () => {
    await opened("/", async (t) => {
      const dinner = t.getByTestId("dinner");
      const drawn = async () => [await dinner.locator("[data-xtmd-root] [class*=Mui]").count(), await dinner.locator("[data-xtmd-root] [data-slot]").count()];
      const [mui, none] = await drawn();
      assert.ok(mui > 5 && none === 0, "Material UI first");
      await dinner.getByRole("option", { name: "Roof" }).click();
      await dinner.getByLabel("Your name").fill("Mina");
      await dinner.getByRole("button", { name: "Book the Roof" }).click();
      // by the keyboard, as tabs are
      const tabs = t.getByRole("tablist", { name: "Drawn by" });
      await tabs.getByRole("tab", { name: "Material UI" }).focus();
      await t.keyboard.press("ArrowRight");
      await t.waitForSelector("[data-testid=dinner][data-library=shadcn]");
      // the new drawing fades in, briefly, and nothing else moves
      assert.deepEqual(await t.locator(".swap").first().evaluate((e) => [getComputedStyle(e).animationName, getComputedStyle(e).animationDuration]), ["swap", "0.22s"]);
      await dinner.getByText("The Roof is yours, Mina.").waitFor();
      const [left, shadcn] = await drawn();
      assert.ok(left === 0 && shadcn >= 8, `${left} of Material UI's, ${shadcn} of shadcn/ui's`);
      // every control of shadcn's writes what Material UI's do
      assert.equal(await dinner.getByLabel("Your name").inputValue(), "Mina");
      await dinner.getByRole("option", { name: "Hall" }).click();
      await t.keyboard.press("ArrowLeft");
      assert.equal(await dinner.getByRole("option", { name: "Barn" }).evaluate((o) => o === document.activeElement), true);
      await dinner.getByRole("switch", { name: "A cake at nine" }).click();
      await dinner.getByRole("slider", { name: "Guests" }).focus();
      await t.keyboard.press("ArrowRight");
      await dinner.getByText("€140 for 5").waitFor();
      await dinner.getByLabel("Your name").fill("Mina and Jo");
      await tabs.getByRole("tab", { name: "Material UI" }).click();
      await dinner.getByRole("button", { name: "Book the Hall" }).waitFor();
      assert.equal(await dinner.getByLabel("Your name").inputValue(), "Mina and Jo");
      await dinner.getByText("€140 for 5").waitFor();
      assert.ok((await drawn())[0] > 5);
    });
  });

  test("Home: an answer is drawn while it is written, works, and goes back to any moment", async () => {
    await opened("/", async (t) => {
      const agent = t.getByTestId("agent");
      await agent.scrollIntoViewIfNeeded();
      const page = t.getByTestId("agent-page");
      // the first of it is there while the rest is still to come, and works
      await page.getByRole("heading", { name: "Why your indoor photos are blurry" }).waitFor();
      assert.equal(await agent.getAttribute("data-state"), "writing");
      // its words come one by one, before their line has ended
      await page.getByText(/^A room is far/).waitFor();
      assert.doesNotMatch(await page.innerText(), /smeared across the picture/);
      const moment = agent.getByRole("slider", { name: "How much of the answer has come" });
      // a mouse that only rests where the page is scrolled to doesn't stop it
      const slid = await moment.inputValue();
      await t.waitForFunction((n) => Number(document.querySelector('[aria-label="How much of the answer has come"]').value) > n, Number(slid));
      // it stands still under the pointer, says so, and goes on when told to or left
      const panes = await t.getByTestId("agent-panes").boundingBox();
      await t.mouse.move(panes.x + 30, panes.y + 200);
      await t.mouse.move(panes.x + 60, panes.y + 220, { steps: 3 });
      const paused = agent.getByRole("button", { name: "Paused: go on" });
      await paused.waitFor();
      const stood = await moment.inputValue();
      await t.waitForTimeout(400);
      assert.equal(await moment.inputValue(), stood);
      await paused.click();
      await paused.waitFor({ state: "detached" });
      await t.waitForTimeout(400);
      assert.ok(Number(await moment.inputValue()) > Number(stood), "it went on");
      const last = await moment.getAttribute("max");
      await moment.fill(last);
      await t.waitForSelector("[data-testid=agent][data-state=done]");
      await page.getByRole("option", { name: "Pets" }).click();
      await page.getByText("An animal never quite stops").waitFor();
      await page.getByRole("checkbox", { name: "Lean your elbows on a table" }).click();
      assert.ok(await page.getByRole("checkbox", { name: "Lean your elbows on a table" }).isChecked());
      // about as much to read as to use
      assert.ok((await page.locator("[data-part=paragraph]").count()) >= 5 && (await page.locator("[data-part=press], [data-part=slider], [data-part=field]").count()) >= 5);
      await moment.fill(String(Math.round(last / 3)));
      assert.equal(await page.getByRole("checkbox").count(), 0, "its last widgets have not come yet");
      assert.ok(await page.getByRole("heading", { name: "Why your indoor photos are blurry" }).isVisible());
      await agent.getByRole("button", { name: "Play" }).click();
      await page.getByRole("checkbox").first().waitFor();
    });
  });

  test("Home: a dot opens its answer: what was written, and the page compiled again", async () => {
    const all = JSON.parse(readFileSync(join(here, "../src/recorded/answers.json"), "utf8"));
    assert.equal(all.length, 60);
    // nothing of who was asked, where, or with what
    assert.doesNotMatch(JSON.stringify(all), /bearer|api[_-]?key|study-pad|chat\/completions|"role"/i);
    for (const a of all) assert.deepEqual(Object.keys(a), ["ask", "text"]);
    await opened("/", async (t) => {
      const dots = t.getByRole("group", { name: "The 60 answers" }).getByRole("button");
      assert.equal(await dots.count(), 60);
      // they grow into place once a reader comes to them
      await t.getByRole("group", { name: "The 60 answers" }).scrollIntoViewIfNeeded();
      // it is said and shown that they open, until one was
      const hint = t.getByRole("group", { name: "The 60 answers", includeHidden: true });
      await t.getByText("Click a dot to open its test").waitFor();
      // once the page has seen that they are in view
      const moving = t.locator('[aria-label="The 60 answers"][data-hint=moving]');
      await moving.waitFor();
      await dots.first().click();
      await moving.waitFor({ state: "detached" });
      const answer = t.getByTestId("answer");
      await answer.getByRole("heading", { name: "One shot" }).waitFor();
      assert.ok(await answer.getByText(all[0].ask).isVisible());
      await answer.getByTestId("answer-page").locator("[data-xtmd-root]").waitFor();
      // the compiler's word comes last, under everything
      const said = answer.getByRole("region", { name: "What the compiler says" });
      await said.getByText("page.xtmd: clean").waitFor();
      // the arrow keys go from answer to answer, but leave a field its own
      const place = (n) => answer.getByText(`${n} of 60`).waitFor();
      await t.keyboard.press("ArrowRight");
      await place(2);
      await t.keyboard.press("ArrowLeft");
      await place(1);
      await t.keyboard.press("ArrowLeft");
      await place(1);
      const field = all.findIndex((a) => /@field\(/.test(a.text));
      for (let k = 0; k < field; k++) await t.keyboard.press("ArrowRight");
      await place(field + 1);
      await answer.getByTestId("answer-page").getByRole("textbox").first().focus();
      await t.keyboard.press("ArrowRight");
      await place(field + 1);
      await answer.getByRole("button", { name: "Close" }).focus();
      for (let k = 0; k < field; k++) await t.keyboard.press("ArrowLeft");
      await place(1);
      // the popup takes 95% of the screen; what was written scrolls in it, and the terminal stays where it is
      const popup = await t.getByRole("dialog").boundingBox();
      assert.ok(Math.abs(popup.width - 1280 * 0.95) < 2 && Math.abs(popup.height - 900 * 0.95) < 2, JSON.stringify(popup));
      const long = all.findIndex((a) => a.text.split("\n").length > 60);
      for (let k = 0; k < long; k++) await answer.getByRole("button", { name: "The next answer" }).click();
      await said.getByText("page.xtmd: clean").waitFor();
      const before = await said.boundingBox();
      const written = answer.getByTestId("answer-written");
      assert.ok(await written.evaluate((e) => (e.scrollTop = 1e6, e.scrollTop)) > 100, "it scrolls");
      const after = await said.boundingBox();
      assert.deepEqual(after, before);
      assert.ok(after.y + after.height <= popup.y + popup.height, "the terminal is in sight");
      // by the keyboard
      await t.keyboard.press("Escape");
      await answer.waitFor({ state: "detached" });
      await dots.nth(0).focus();
      await dots.nth(0).click();
      await t.keyboard.press("Escape");
      await answer.waitFor({ state: "detached" });
      await t.keyboard.press("ArrowRight");
      assert.equal(await dots.nth(1).evaluate((e) => e === document.activeElement), true);
      // every one of them compiles, with this compiler too
      await dots.nth(0).click();
      for (let k = 1; k <= 60; k++) {
        await place(k);
        await said.getByText("page.xtmd: clean").waitFor();
        await answer.getByTestId("answer-page").locator("[data-xtmd-root]").waitFor();
        if (k < 60) await answer.getByRole("button", { name: "The next answer" }).click();
      }
    });
  });

  test("Home: the same page at another width is laid out by its frames, in the middle", async () => {
    await opened("/", async (t) => {
      const page = t.getByTestId("stretch");
      await page.scrollIntoViewIfNeeded();
      await t.getByText("Try dragging the page").waitFor();
      await t.waitForSelector("[data-hint=moving]");
      await t.getByRole("slider", { name: "How wide the page is" }).fill("320");
      await t.waitForFunction(() => document.querySelector("[data-testid=stretch]").getBoundingClientRect().width < 370);
      const at = await page.boundingBox();
      assert.ok(Math.abs(at.x + at.width / 2 - 640) < 10, JSON.stringify(at));
      // by its edge too: that far out on one side is as far on the other, and the arrows that say so rest
      const hint = t.locator("[data-hint]");
      assert.equal(await hint.getAttribute("data-hint"), "still");
      // the handles are at the page's edges in every frame the slider moves through
      const apart = await t.evaluate(async () => {
        const slider = document.querySelector('[aria-label="How wide the page is"]');
        const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
        const at = (s) => document.querySelector(s).getBoundingClientRect();
        let most = 0;
        for (let v = 320; v <= 900; v += 20) {
          set.call(slider, v);
          slider.dispatchEvent(new Event("input", { bubbles: true }));
          await new Promise(requestAnimationFrame);
          const page = at("[data-testid=stretch]");
          most = Math.max(most, Math.abs(page.width - v - 48), Math.abs(at("[data-edge=left]").right - page.left), Math.abs(at("[data-edge=right]").left - page.right));
        }
        return most;
      });
      assert.ok(apart < 1, `${apart} apart`);
      await t.getByRole("slider", { name: "How wide the page is" }).fill("320");
      const edge = await t.locator("[data-edge=right]").boundingBox();
      await t.mouse.move(edge.x + 16, edge.y + 200);
      await t.mouse.down();
      await t.mouse.move(edge.x + 116, edge.y + 200, { steps: 4 });
      await t.mouse.up();
      assert.ok(Math.abs((await page.boundingBox()).width - at.width - 200) < 3, "200 wider");
      // the slider is there at the same moment: nothing of it eases
      const thumb = t.locator(".MuiSlider-thumb", { has: t.getByRole("slider", { name: "How wide the page is" }) });
      assert.equal(await thumb.evaluate((e) => getComputedStyle(e).transitionProperty === "none" || getComputedStyle(e).transitionDuration === "0s"), true);
      await t.getByRole("slider", { name: "How wide the page is" }).fill("320");
      const rooms = await page.getByRole("option").evaluateAll((o) => o.map((x) => { const b = x.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.width), x.scrollWidth <= x.clientWidth]; }));
      assert.equal(rooms.length, 3);
      for (const [top, width, fits] of rooms) assert.deepEqual([top, width, fits], [rooms[0][0], rooms[0][1], true]);
    });
  });

  test("Home: the UI is never broken: each error is of the layout, in the compiler's own words", async () => {
    await opened("/", async (t) => {
      const own = t.locator("section#unbroken");
      await own.getByRole("heading", { name: "The UI is never broken." }).waitFor();
      const says = (page) => own.getByRole("region", { name: `What the compiler says of ${page}` });
      const pages = [
        ["The button that matters is off the screen", "trip.xtmd", /error\[frames\.too-narrow\]\s+this frame needs \d+, and on a page 320 wide it gets 288/],
        ["A list that outgrows its line", "places.xtmd", /error\[frames\.list-on-one-line\]/],
        ["A long name pushes the button away", "hello.xtmd", /error\[frames\.too-narrow\]\s+this frame holds a text of any length/],
        ["Room kept for something that isn’t there", "stay.xtmd", /error\[frames\.shares\]/],
      ];
      for (const [k, [claim, page, error]] of pages.entries()) {
        if (k) await own.getByRole("button", { name: claim }).click();
        await says(page).waitFor();
        assert.match(await says(page).innerText(), error);
        assert.match(await own.locator("[data-marked]").nth(k).innerText(), /@frame\(/);
        // the phone does cut something off, but for the page that leaves room empty
        const cut = await own.getByTestId("would-be").nth(k).evaluate((e) => Math.max(...[...e.querySelectorAll("*")].map((x) => x.getBoundingClientRect().right)) - e.getBoundingClientRect().right);
        assert.ok(page === "stay.xtmd" || cut > 20, `${page}: ${cut}`);
      }
      await says("trip.xtmd").waitFor({ state: "hidden" });
    });
  });

  test("Home: every box of code is the same box, its sign as far from the side as from the top", async () => {
    await opened("/", async (t) => {
      const boxes = await t.locator("[data-box=code]:visible").evaluateAll((all) =>
        all.map((b) => {
          const [at, sign] = [b.getBoundingClientRect(), b.querySelector("[data-sign]").getBoundingClientRect()];
          return [sign.left - at.left, sign.top - at.top, sign.width, sign.height, getComputedStyle(b).borderRadius].map((x) => (typeof x === "number" ? Math.round(x) : x)).join(" ");
        }),
      );
      assert.ok(boxes.length >= 8, String(boxes.length));
      assert.deepEqual([...new Set(boxes)], ["12 12 20 20 14px"]);
      const corners = await t.locator("[data-box=sheet]").evaluateAll((all) => [...new Set(all.map((b) => getComputedStyle(b).borderRadius))]);
      assert.deepEqual(corners, ["14px"]);
    });
  });

  test("Home: the steps to bring a library end in the page their own files make", async () => {
    await opened("/", async (t) => {
      const steps = t.getByTestId("steps");
      const titles = ["Install Extended Mark", "List your components", "Write the page", "Compile it", "Pass the list to the page", "The result"];
      for (const [name, sign, from] of [["Material UI", "[class*=MuiButton-root]", "@mui/material"], ["shadcn/ui", "[data-slot=button]", "@/components/ui/button"]]) {
        await t.getByRole("tablist", { name: "The library to add" }).getByRole("tab", { name }).click();
        assert.deepEqual(await steps.locator("li h3").allInnerTexts(), titles);
        assert.ok((await steps.getByRole("region", { name: "components.tsx" }).innerText()).includes(`import { Button } from "${from}"`));
        // a part's lines are lit in the file while it is pointed at, or has the focus
        const file = steps.getByRole("region", { name: "party.xtmd" });
        const lit = () => file.locator("[data-lit]").evaluateAll((l) => l.map((e) => e.firstElementChild.textContent));
        await steps.getByRole("button", { name: /State/ }).hover();
        assert.deepEqual(await lit(), ["1", "2", "3"]);
        await steps.getByRole("button", { name: /A widget/ }).hover();
        assert.deepEqual(await lit(), ["9", "10", "11", "12"]);
        await t.mouse.move(0, 0);
        assert.deepEqual(await lit(), []);
        await steps.getByRole("button", { name: /The page starts here/ }).focus();
        assert.deepEqual(await lit(), ["4"]);
        const result = t.getByTestId("result");
        await result.locator(sign).filter({ hasText: "One more guest" }).click();
        await result.getByText("A table for 5.").waitFor();
      }
      // nothing that npm doesn't have
      assert.doesNotMatch(await steps.innerText(), /@extended-mark\/mui/);
    });
  });

  test("Home: the three ways say where the work is done, and the page ends in the playground and a footer", async () => {
    await opened("/", async (t) => {
      const ways = t.getByTestId("ways");
      const there = (name) => ways.getByRole("link", { name }).getByRole("list", { name: "In the browser" }).getByRole("listitem").allInnerTexts();
      // what moves there by itself stops under the pointer, and says so
      const pulse = () => ways.locator("li > :first-child").first().evaluate((e) => getComputedStyle(e).animationPlayState);
      assert.equal(await pulse(), "running");
      await ways.getByRole("link", { name: "Live editing" }).hover();
      assert.equal(await pulse(), "paused");
      await t.waitForFunction(() => [...document.querySelectorAll("[data-testid=ways] [data-paused]")].map((e) => getComputedStyle(e).opacity).join() === "0,0,1");
      assert.deepEqual((await there("Ready-made page")).map((x) => x.trim()), ["Used"]);
      assert.deepEqual((await there("Inside a React app")).map((x) => x.trim()), ["Drawn", "Used"]);
      assert.deepEqual((await there("Live editing")).map((x) => x.trim()), ["Text", "Compiled", "Drawn", "Used"]);
      assert.equal(await t.getByRole("link", { name: "Open the playground" }).getAttribute("href"), "/playground");
      const foot = t.getByRole("contentinfo");
      assert.deepEqual(await foot.getByRole("navigation", { name: "See it work" }).getByRole("link").evaluateAll((l) => l.map((a) => a.getAttribute("href"))), ["/playground", "/demos", "/live", "/built", "/embedded"]);
      assert.ok(await foot.getByRole("link", { name: "Source on GitHub" }).isVisible());
    });
  });

  test("Home: nothing is hidden from a reader without a script, or who asked for less movement", async () => {
    for (const options of [{ javaScriptEnabled: false }, { reducedMotion: "reduce" }]) {
      const context = await browser.newContext(options);
      const t = await context.newPage();
      await t.goto(server.url);
      for (const name of ["An agent writes it, and you watch the page appear", "Bring your own library", "Three ways to put it on the web", "Write your first page"]) {
        assert.equal(await t.getByRole("heading", { name }).evaluate((h) => { let o = 1; for (let e = h; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity); return o; }), 1, name);
      }
      await context.close();
    }
  });

  test("light only, whatever the reader's system says, and white words on the band that can be read", async () => {
    for (const path of ["/", "/playground", "/demos", "/live", "/built", "/embedded"]) {
      await opened(
        path,
        async (t) => {
          await t.waitForSelector("[data-xtmd-root] [data-part]");
          assert.equal(await t.evaluate(() => getComputedStyle(document.body).backgroundColor), "rgb(238, 242, 247)", path);
          assert.equal(await t.locator("[data-xtmd-root]").first().getAttribute("data-xtmd-theme"), "light", path);
          assert.equal(await t.getByRole("button", { name: /colours/ }).count(), 0);
          assert.equal(await t.locator("header a, header button").evaluateAll((all) => all.every((a) => getComputedStyle(a).color === "rgb(255, 255, 255)" || getComputedStyle(a).backgroundColor === "rgb(255, 255, 255)")), true, path);
        },
        { colorScheme: "dark" },
      );
    }
  });

  test("the playground's own examples draw with Material UI, and none is wider than a phone", async () => {
    const own = await startServer({ port: 0, host: "127.0.0.1", buildBundle: false, distDir, log: quiet, notifyUrl: "", notifyToken: "" });
    const t = await browser.newPage({ viewport: { width: 390, height: 844 } });
    try {
      await t.goto(`${own.url}/playground`);
      // the examples are fetched once the page has opened
      await t.getByTestId("example-picker").locator("option").first().waitFor({ state: "attached" });
      const names = await t.getByTestId("example-picker").locator("option").evaluateAll((o) => o.map((x) => x.value));
      assert.equal(names.length, 5);
      for (const id of names) {
        await t.goto(`${own.url}/playground?example=${id}`);
        await t.waitForSelector("[data-testid=status][data-state=ok]");
        await t.locator("[data-testid=preview] [class*=Mui]").first().waitFor({ state: "attached" });
        await t.getByRole("tab", { name: "Page" }).click();
        const over = await t.getByTestId("preview").evaluate((p) => p.scrollWidth - p.clientWidth);
        assert.ok(over <= 0, `${id} is ${over} too wide`);
      }
      // they do what they say
      await t.setViewportSize({ width: 1280, height: 900 });
      await t.goto(`${own.url}/playground?example=costs`);
      const page = t.getByTestId("preview");
      await page.getByText("700 €").waitFor();
      await page.getByRole("button", { name: "Remove The cabin" }).click();
      await page.getByText("70.00 €").waitFor();
      await page.getByLabel("What for").fill("Firewood");
      await page.getByRole("button", { name: "Add it" }).click();
      await page.getByText("330 €").waitFor();
      // whether it compiled is an icon after the library's name, with its words for who can't see it
      const [drawnBy, state] = await Promise.all([t.getByTestId("drawn-by").boundingBox(), t.getByTestId("status").boundingBox()]);
      assert.ok(state.x >= drawnBy.x + drawnBy.width && Math.abs(state.y - drawnBy.y) < 12, "after it, on its line");
      assert.equal(await t.getByRole("button", { name: "Compiled" }).count(), 1);
      // the same page drawn by the other library: what was done to it stays, and its controls work
      await t.getByTestId("drawn-by").selectOption("shadcn");
      await page.locator("[data-slot=button]").first().waitFor();
      assert.match(await t.getByTestId("drawn-by").evaluate((e) => e.parentElement.innerText), /^Drawn by shadcn\/ui/);
      assert.equal(await page.locator("[data-xtmd-root] [class*=Mui]").count(), 0);
      await page.getByRole("button", { name: "Remove Firewood" }).click();
      await page.getByText("280 €").waitFor();
      await t.locator("[data-example=launch]").click();
      await page.getByRole("checkbox", { name: "Support knows" }).click();
      await page.getByText("3 of 4 done").waitFor();
      await t.locator("[data-example=status]").click();
      await page.locator("[data-slot=table]").getByText("Card payments slow down").waitFor();
    } finally {
      await t.close();
      await own.close();
    }
  });

  test("no errors in the browser's console", () => {
    assert.deepEqual(
      pageErrors.map((e) => e.message),
      [],
    );
  });
});
