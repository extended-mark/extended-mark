// The site's other pages in a real Chromium: those compiled live, built ahead and in an app, the demos, the docs, and what every
// page has.

import { test, before, after, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { startServer } from "../server.mjs";
import { packages, repo } from "../../../tools/release/packages.mjs";
import { DOCS, pathOf } from "../docs.mjs";
import { releases } from "../releases.mjs";
import { app, quiet, skip, start } from "./site.mjs";

describe("the site in Chromium", { skip }, () => {
  let site;
  let server;
  let browser;
  let opened;
  let distDir;

  before(async () => {
    site = await start();
    ({ server, browser, opened, distDir } = site);
  });

  after(() => site?.stop());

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

  test("Download: what is there is published, every release has its files and its note, on a phone too", async () => {
    const html = await (await fetch(`${server.url}/download`)).text();
    const all = releases();
    assert.deepEqual(all.map((r) => r.version), [...all.map((r) => r.version)].sort((a, b) => b.localeCompare(a, "en", { numeric: true })));
    assert.equal(all[0].version, readFileSync(join(repo, "VERSION"), "utf8").trim(), "the newest is this one");
    for (const { version, summary } of all) {
      assert.ok(html.includes(`/releases/download/v${version}/xtmd-${version}-linux-x64.tar.gz"`), version);
      assert.ok(html.includes(summary.replaceAll("'", "&#x27;").replaceAll('"', "&quot;")), version);
      // whole before any script runs
      assert.match(html, new RegExp(`data-note="${version.replaceAll(".", "[.]")}"[^>]*><[^]{200}`), version);
    }
    // a package named here is one of this repository's, and is published
    const named = [...html.matchAll(/npmjs\.com\/package\/([^"]+)"/g)].map((m) => m[1]);
    assert.ok(named.length > 10);
    const ours = packages().map((p) => p.pkg.name);
    for (const name of named) assert.ok(ours.includes(name), name);
    await opened(
      "/download#v0.4.0",
      async (t) => {
        assert.ok(await t.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "wider than a phone");
        for (const [where, typed] of [["With Node", "npm i -g"], ["macOS and Linux", "install.sh"], ["Windows, in PowerShell", "install.ps1"]]) {
          assert.ok(await t.getByRole("heading", { name: where, exact: true }).isVisible(), where);
          assert.ok((await t.getByRole("region", { name: `Install: ${where}` }).innerText()).includes(typed), where);
        }
        const old = t.locator("[id='v0.4.0']");
        await old.getByRole("heading", { name: "New", exact: true }).waitFor();
        const other = t.locator("[id='v0.3.2']");
        assert.equal(await other.getByRole("list", { name: "Files of 0.3.2" }).isVisible(), false);
        await other.locator("summary").click();
        assert.equal(await other.getByRole("link", { name: "macOS, Apple silicon" }).getAttribute("href"), "https://github.com/extended-mark/extended-mark/releases/download/v0.3.2/xtmd-0.3.2-darwin-arm64.tar.gz");
      },
      { viewport: { width: 360, height: 800 } },
    );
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
      assert.equal(await t.getByRole("navigation", { name: "On this page" }).locator("a").count(), 7);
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
    for (const path of ["/", "/playground", "/live", "/built", "/embedded", "/demos", "/download", "/docs"]) {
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
          assert.deepEqual(links, [["Get started", 1, "none"], ["Demos", 1, "none"], ["Docs", 1, "none"], ["Download", 1, "none"], ["GitHub", 1, "underline"], ["Playground", 1, "none"]]);
          assert.ok(await t.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `the bar is wider than ${width}`);
        },
        { viewport: { width, height: 700 } },
      );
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
});
