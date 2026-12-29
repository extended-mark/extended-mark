// The site while it is being written: built again at each change, and the pages open on it reload.
// PORT=8080 node dev.mjs. A build that fails leaves the one before.

import { createServer, request } from "node:http";
import { cpSync, existsSync, mkdtempSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { startServer } from "./server.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const dist = join(here, "dist");
let version = Date.now();
let building = false;
let again = false;

async function rebuild() {
  if (building) return void (again = true);
  building = true;
  // beside dist/, which is served meanwhile; as a program of its own, so that a changed build.mjs counts
  const next = mkdtempSync(join(tmpdir(), "xtmd-site-next-"));
  const { spawn } = await import("node:child_process");
  const code = await new Promise((done) => spawn(process.execPath, ["-e", `import(${JSON.stringify(join(here, "build.mjs"))}).then((b) => b.buildBundle({ outdir: ${JSON.stringify(next)} })).catch((e) => { console.error(e.message ?? e); process.exit(1); })`], { stdio: "inherit" }).on("exit", done));
  if (code === 0) {
    cpSync(next, dist, { recursive: true });
    // what the build before left, once pages have had time to leave it
    const made = new Set(readdirSync(next));
    for (const f of readdirSync(dist)) if (!made.has(f) && Date.now() - statSync(join(dist, f)).mtimeMs > 600_000) rmSync(join(dist, f), { recursive: true });
    version = Date.now();
    console.log(`built ${new Date().toISOString()}`);
  }
  rmSync(next, { recursive: true, force: true });
  building = false;
  if (again) {
    again = false;
    void rebuild();
  }
}

if (!existsSync(join(dist, "home.html"))) await rebuild();
const site = await startServer({ port: 0, host: "127.0.0.1", buildBundle: false, notifyUrl: "", notifyToken: "" });
const RELOAD = `<script>{let v;setInterval(async()=>{try{const n=await(await fetch("/dev/version")).text();if(v&&n!==v)location.reload();v=n}catch{}},1500)}</script></body>`;

createServer((req, res) => {
  if (req.url === "/dev/version") return void res.writeHead(200, { "cache-control": "no-store" }).end(String(version));
  const headers = { ...req.headers, "accept-encoding": "identity" };
  req.pipe(
    request({ host: "127.0.0.1", port: site.port, path: req.url, method: req.method, headers }, (from) => {
      if (!/text\/html/.test(from.headers["content-type"] ?? "")) return void from.pipe(res.writeHead(from.statusCode, from.headers));
      let html = "";
      from.setEncoding("utf8").on("data", (c) => (html += c));
      from.on("end", () => res.writeHead(from.statusCode, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" }).end(html.replace("</body>", RELOAD)));
    }).on("error", () => res.writeHead(502).end()),
  );
}).listen(Number(process.env.PORT ?? 8080), "0.0.0.0", () => console.log("the site, as it changes"));

// asked for, not listened to: a file system tells of a new folder's files on some machines only
const newest = () => Math.max(...["src", "pages", "examples", "../../docs", "build.mjs", "docs.mjs"].flatMap((d) => [d, ...(d.endsWith(".mjs") ? [] : readdirSync(join(here, d), { recursive: true }).map((f) => join(d, f)))]).map((f) => { try { return statSync(join(here, f)).mtimeMs; } catch { return 0; } }));
let seen = newest();
setInterval(() => {
  const now = newest();
  if (now === seen) return;
  seen = now;
  void rebuild();
}, 700);
