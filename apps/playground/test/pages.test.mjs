// The site as GitHub Pages serves it: files in a folder of an address, with no server of ours. Every page is opened in
// Chromium, and nothing may ask for a file that isn't there, or lead out of the folder.

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";

const app = join(dirname(fileURLToPath(import.meta.url)), "..");
const chromiumPath = process.env.XTMD_CHROMIUM ?? "/usr/bin/chromium";
const skip = !existsSync(join(app, "node_modules/@extended-mark/mui/dist/index.js"))
  ? "@extended-mark/mui is not built: run node tools/release/build-ts.mjs"
  : !existsSync(chromiumPath)
    ? `no Chromium at ${chromiumPath}: set XTMD_CHROMIUM`
    : !existsSync(join(app, "node_modules/@extended-mark/wasm/xtmd.wasm"))
      ? "no xtmd.wasm: run compiler/wasm/build.sh"
      : false;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm" };

// at the address itself, where it stands, and in a folder of one
for (const BASE of ["", "/extended-mark"]) test(`the site as files at ${BASE || "the address itself"}: every page works, and nothing leads out`, { skip }, async () => {
  const { writeSite } = await import("../pages.mjs");
  const { chromium } = await import("playwright-core");
  const dir = await mkdtemp(join(tmpdir(), "xtmd-pages-test-"));
  const lost = [];
  const errors = [];
  // as Pages finds a file: the path, or the path with .html
  const server = createServer((req, res) => {
    const { pathname } = new URL(req.url, "http://x");
    const name = pathname === `${BASE}/` ? "index.html" : pathname.startsWith(`${BASE}/`) ? pathname.slice(BASE.length + 1) : undefined;
    const file = name && [name, `${name}.html`, `${name}/index.html`].map((f) => join(dir, f)).find((f) => existsSync(f) && statSync(f).isFile());
    if (!file || req.method !== "GET") {
      lost.push(`${req.method} ${pathname}`);
      return void res.writeHead(404).end();
    }
    res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" }).end(readFileSync(file));
  });
  let browser;
  try {
    await writeSite(dir, `${BASE}/`);
    await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
    const root = `http://127.0.0.1:${server.address().port}`;
    browser = await chromium.launch({ executablePath: chromiumPath });
    const t = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    t.on("pageerror", (e) => errors.push(String(e)));
    const links = new Set();
    const open = async (path) => {
      await t.goto(`${root}${BASE}${path}`);
      for (const a of await t.locator("a[href]").evaluateAll((l) => l.map((e) => e.href))) if (a.startsWith(root)) links.add(a.slice(root.length).split("#")[0]);
    };
    await open("/");
    await t.getByRole("group", { name: "The 60 answers" }).scrollIntoViewIfNeeded();
    await t.getByRole("button", { name: "Answer 1", exact: true }).click();
    // compiled in the browser: the worker and xtmd.wasm were found
    await t.getByTestId("answer-page").locator("[data-xtmd-root]").waitFor();
    await open("/playground?example=plans");
    await t.waitForFunction(() => document.querySelector("[data-testid=status]")?.dataset.state === "ok");
    assert.equal(await t.getByTestId("example-picker").inputValue(), "plans");
    for (const page of ["/live", "/built", "/embedded", "/demos", "/download", "/docs", "/docs/start"]) {
      await open(page);
      await t.locator("[data-xtmd-root]").first().waitFor();
    }
    assert.ok(links.size >= 20, [...links].join());
    for (const l of links) assert.ok(l.startsWith(`${BASE}/`) && (await fetch(root + l)).ok, `${l} leads nowhere`);
    assert.deepEqual([lost, errors], [[], []]);
  } finally {
    await browser?.close();
    server.close();
    await rm(dir, { recursive: true, force: true });
  }
});
