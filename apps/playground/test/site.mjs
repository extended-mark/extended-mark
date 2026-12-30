// The site as its tests in Chromium have it: built, served, and open in a browser. Chromium is XTMD_CHROMIUM, or
// /usr/bin/chromium; none is downloaded. `skip` says why the tests can't run: @extended-mark/mui isn't built yet, or there is
// no Chromium or xtmd.wasm.

import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { startServer } from "../server.mjs";

export const app = join(dirname(fileURLToPath(import.meta.url)), "..");
export const chromiumPath = process.env.XTMD_CHROMIUM ?? "/usr/bin/chromium";

export const skip = !existsSync(join(app, "node_modules/@extended-mark/mui/dist/index.js"))
  ? "@extended-mark/mui is not built: run node tools/release/build-ts.mjs"
  : !existsSync(chromiumPath)
    ? `no Chromium at ${chromiumPath}: set XTMD_CHROMIUM`
    : !existsSync(join(app, "node_modules/@extended-mark/wasm/xtmd.wasm"))
      ? "no xtmd.wasm: run compiler/wasm/build.sh"
      : false;

export const quiet = { info() {}, warn() {}, error: (m, f) => process.stderr.write(`server: ${m} ${JSON.stringify(f ?? {})}\n`) };

/**
 * The bundle as it ships, minified, Monaco and its worker included, served with the pages of test/pages as its examples; and a
 * browser. `opened` is a tab of its own on a page: what goes wrong in it fails the test.
 *
 * Each file of tests has its own, so that they run at once. XTMD_SITE_DIST is a dist/ built already, which CI has.
 */
export async function start() {
  const given = process.env.XTMD_SITE_DIST && resolve(process.env.XTMD_SITE_DIST);
  // in a folder of its own: dist/ may be served meanwhile
  const distDir = given || (await mkdtemp(join(tmpdir(), "xtmd-site-test-")));
  if (!given) {
    const { buildBundle } = await import("../build.mjs");
    await buildBundle({ outdir: distDir });
  }
  const server = await startServer({ port: 0, host: "127.0.0.1", buildBundle: false, distDir, examplesDir: join(app, "test/pages"), log: quiet, notifyUrl: "", notifyToken: "" });
  const { chromium } = await import("playwright-core");
  const browser = await chromium.launch({ executablePath: chromiumPath, headless: true });
  return {
    distDir,
    server,
    browser,
    async opened(path, fn, options = {}) {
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
    },
    async stop() {
      await browser.close();
      await server.close();
      if (!given) await rm(distDir, { recursive: true, force: true });
    },
  };
}
