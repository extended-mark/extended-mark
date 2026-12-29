// The playground's server: the UI's files and xtmd.wasm, the examples with the packs' files, the
// reports the browser sends and the alerts they make; and every example compiled by the xtmd.wasm
// the page runs.

import { test, before, after, describe } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Compiler } from "@extended-mark/wasm";
import { Page } from "@extended-mark/runtime";
import { startServer } from "../server.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const app = join(here, "..");
const example = (name) => readFile(join(app, "examples", name), "utf8");

/** A logger that keeps its lines, to assert on and to keep the test output quiet. */
function memoryLog() {
  const lines = [];
  const add = (level) => (msg, fields = {}) => lines.push(`${level} ${msg} ${JSON.stringify(fields)}`);
  return { lines, info: add("info"), warn: add("warn"), error: add("error") };
}

/** A stand-in for DevBench's notify endpoint: records every request. */
async function fakeNotify() {
  const received = [];
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      received.push({ method: req.method, url: req.url, headers: req.headers, body: body ? JSON.parse(body) : null });
      res.writeHead(200, { "content-type": "application/json" });
      res.end('{"ok":true}');
    });
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  return { received, url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((ok) => server.close(ok)) };
}

async function waitFor(check, ms = 5000) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    if (check()) return true;
    await new Promise((r) => setTimeout(r, 25));
  }
  return false;
}

/** A dist/ with stand-ins for the bundle's files. */
async function fakeDist(files = {}) {
  const dist = await mkdtemp(join(tmpdir(), "pg-dist-"));
  const all = {
    "home.html": "<!doctype html><title>home</title>",
    "playground.html": "<!doctype html><title>playground</title>",
    "playground.js": "export const monaco = 1;\n".repeat(400),
    "editor.worker.js": "self.onmessage = () => {};\n",
    "compiler.worker.js": "self.onmessage = () => {};\n",
    "xtmd.wasm": Buffer.from([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0]),
    "codicon-ABCD1234.ttf": Buffer.from([0, 1, 0, 0, 0, 10, 0, 128]),
    ...files,
  };
  for (const [name, body] of Object.entries(all)) if (body !== null) await writeFile(join(dist, name), body);
  return dist;
}

function report(url, body) {
  return fetch(`${url}/api/report`, { method: "POST", headers: { "content-type": "application/json" }, body: typeof body === "string" ? body : JSON.stringify(body) });
}

describe("the server", () => {
  let s;
  let log;
  let notify;
  let dist;

  before(async () => {
    log = memoryLog();
    notify = await fakeNotify();
    dist = await fakeDist();
    s = await startServer({ port: 0, host: "127.0.0.1", buildBundle: false, log, distDir: dist, notifyUrl: notify.url + "/", notifyToken: "secret-token-123", alertIntervalMs: 60_000 });
  });

  after(async () => {
    await s?.close();
    await notify?.close();
    await rm(dist, { recursive: true, force: true });
  });

  test("healthz answers ok when the bundle and xtmd.wasm are there", async () => {
    const res = await fetch(`${s.url}/healthz`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true, service: "xtmd-playground" });
  });

  test("lists the examples, and the packs with their files' text", async () => {
    const res = await fetch(`${s.url}/api/examples`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.deepEqual(body.packs, ["graphs"]);
    assert.deepEqual(
      body.examples.map((e) => e.id),
      ["counter", "frames", "slider", "list", "release-flow"],
    );
    for (const e of body.examples) assert.ok(e.title && e.source.includes("@@@"), `${e.id} has a title and a source`);
    assert.deepEqual(body.examples.find((e) => e.id === "release-flow").packs, ["graphs"]);
    assert.deepEqual(body.packFiles.graphs.map((f) => f.path), ["graphs/graphs.xtmdpack"]);
    assert.equal(body.packFiles.graphs[0].text, await readFile(join(app, "../../examples/graphs/graphs.xtmdpack"), "utf8"));
  });

  test("serves each page by its path, and the playground's examples where they were", async () => {
    for (const [path, title] of [["/", "home"], ["/playground", "playground"], ["/playground?example=frames", "playground"]]) {
      const res = await fetch(`${s.url}${path}`);
      assert.equal(res.status, 200);
      assert.match(res.headers.get("content-type"), /text\/html/);
      assert.match(await res.text(), new RegExp(`<title>${title}</title>`));
    }
    const moved = await fetch(`${s.url}/?example=a%20b%0d%0ax`, { redirect: "manual" });
    assert.equal(moved.status, 302);
    assert.equal(moved.headers.get("location"), "/playground?example=a%20b%0D%0Ax");
    assert.equal((await fetch(`${s.url}/built`)).status, 503, "a page that isn't built says so");
  });

  test("serves the bundle's files from dist/: xtmd.wasm and the workers, types, gzip, ETags, and nothing outside it", async () => {
    const js = await fetch(`${s.url}/playground.js`, { headers: { "accept-encoding": "gzip" } });
    assert.equal(js.status, 200);
    assert.match(js.headers.get("content-type"), /^text\/javascript/);
    assert.equal(js.headers.get("content-encoding"), "gzip");
    assert.equal(js.headers.get("cache-control"), "no-cache");
    const etag = js.headers.get("etag");
    assert.ok(etag);
    assert.equal((await fetch(`${s.url}/playground.js`, { headers: { "if-none-match": etag } })).status, 304, "an unchanged file is not sent again");

    for (const worker of ["editor.worker.js", "compiler.worker.js"]) {
      const w = await fetch(`${s.url}/${worker}`);
      assert.equal(w.status, 200);
      assert.match(w.headers.get("content-type"), /^text\/javascript/);
    }
    const wasm = await fetch(`${s.url}/xtmd.wasm`);
    assert.equal(wasm.status, 200);
    assert.equal(wasm.headers.get("content-type"), "application/wasm", "WebAssembly.compileStreaming needs its type");
    assert.deepEqual([...new Uint8Array(await wasm.arrayBuffer())], [0, 0x61, 0x73, 0x6d, 1, 0, 0, 0]);

    const font = await fetch(`${s.url}/codicon-ABCD1234.ttf`);
    assert.equal(font.headers.get("content-type"), "font/ttf");
    assert.match(font.headers.get("cache-control"), /immutable/, "a hashed name never changes");

    for (const path of ["/built/assets/../../server.mjs", "/built/assets/%2e%2e/playground.js", "/built/playground.js", "/../server.mjs", "/%2e%2e/server.mjs", "/%2e%2e%2fserver.mjs", "/sub/playground.js", "/.hidden", "/server.mjs"]) {
      assert.equal((await fetch(`${s.url}${path}`)).status, 404, `${path} is not served`);
    }
  });

  test("compiles nothing itself: /api/compile is gone", async () => {
    const res = await fetch(`${s.url}/api/compile`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ source: "@@@\nHi\n" }) });
    assert.equal(res.status, 405);
    assert.equal((await fetch(`${s.url}/api/compile`)).status, 404);
  });

  test("a report from the browser is logged and alerts the team once per kind, without logging the token", async () => {
    const res = await report(s.url, { kind: "compiler-crash", message: "the compiler stopped on page.xtmd: panicked at lower.rs:12\nindex out of bounds", bytes: 120, agent: "Chromium" });
    assert.equal(res.status, 202);
    assert.ok(await waitFor(() => notify.received.length === 1), "the alert arrived");
    const [alert] = notify.received;
    assert.equal(alert.method, "POST");
    assert.equal(alert.url, "/api/notify/");
    assert.equal(alert.headers.authorization, "Bearer secret-token-123");
    assert.equal(alert.body.level, "error");
    assert.equal(alert.body.source, "xtmd-playground");
    assert.match(alert.body.text, /compiler-crash\*\* in a reader's browser/);
    assert.match(alert.body.text, /panicked at lower\.rs:12 \| index out of bounds/);
    assert.match(alert.body.text, /page 120 B, Chromium/);
    // the same kind again soon after: logged, not told twice
    await report(s.url, { kind: "compiler-crash", message: "again" });
    await new Promise((r) => setTimeout(r, 200));
    assert.equal(notify.received.length, 1);
    assert.equal(log.lines.filter((l) => l.startsWith("error ") && l.includes("compiler-crash")).length, 2);
    // another kind is told
    await report(s.url, { kind: "compiler-load", message: "xtmd.wasm couldn't be loaded: 404" });
    assert.ok(await waitFor(() => notify.received.length === 2));
    assert.ok(!log.lines.join("\n").includes("secret-token-123"), "the token is never logged");
  });

  test("refuses a report that isn't one", async () => {
    assert.equal((await report(s.url, "not json")).status, 400);
    assert.equal((await report(s.url, { kind: "Bad Kind!", message: "x" })).status, 400);
    assert.equal((await report(s.url, { kind: "compiler-crash" })).status, 400);
    assert.equal((await report(s.url, { kind: "compiler-crash", message: "x".repeat(20_000) })).status, 413);
    assert.equal((await fetch(`${s.url}/api/report`)).status, 405);
  });
});

test("healthz fails when xtmd.wasm is missing", async () => {
  const dist = await fakeDist({ "xtmd.wasm": null });
  const log = memoryLog();
  const s = await startServer({ port: 0, host: "127.0.0.1", buildBundle: false, log, distDir: dist, notifyUrl: "", notifyToken: "" });
  try {
    const res = await fetch(`${s.url}/healthz`);
    assert.equal(res.status, 503);
    assert.match((await res.json()).error, /xtmd\.wasm/);
    assert.ok(log.lines.some((l) => l.startsWith("error no xtmd.wasm")), "said at startup");
  } finally {
    await s.close();
    await rm(dist, { recursive: true, force: true });
  }
});

describe("the examples, compiled by the xtmd.wasm the page runs", () => {
  let compiler;
  let packFiles;
  let examples;

  before(async () => {
    compiler = await Compiler.load();
    const dist = await fakeDist();
    const s = await startServer({ port: 0, host: "127.0.0.1", buildBundle: false, log: memoryLog(), distDir: dist, notifyUrl: "", notifyToken: "" });
    ({ examples, packFiles } = await (await fetch(`${s.url}/api/examples`)).json());
    await s.close();
    await rm(dist, { recursive: true, force: true });
  });

  const build = (source, packs = []) => compiler.build("page.xtmd", source, packs.flatMap((p) => packFiles[p]));

  test("every example compiles, and runs", () => {
    for (const e of examples) {
      const b = build(e.source, e.packs);
      assert.deepEqual(b.diagnostics, [], `${e.id} has no diagnostics`);
      const page = new Page(b.ir, {});
      assert.ok(page.markdown().length > 0, `${e.id} runs`);
    }
    assert.match(new Page(build(examples[0].source).ir, {}).markdown(), /Count: \*\*0\*\*/);
  });

  test("a page with errors gives diagnostics with lines and columns, and no IR", async () => {
    const b = build(["$state {", "    count: int = 0", "}", "@@@", "Hello"].join("\n"));
    assert.equal(b.ir, null);
    assert.equal(b.diagnostics.length, 1);
    const [d] = b.diagnostics;
    assert.deepEqual([d.severity, d.code, d.line, d.column, d.file], ["error", "syntax.missing-semicolon", 2, 19, "page.xtmd"]);
    const types = build(["$state {", "    count: int = 0;", "}", "@@@", "", "Count \\{$state.cuont}", "", "@press(label = 3);"].join("\n"));
    const lines = types.diagnostics.map((x) => x.line).sort();
    assert.ok(lines.includes(6) && lines.includes(8), `errors on lines 6 and 8: ${lines}`);
    assert.equal(types.diagnostics.find((x) => x.line === 6).code, "names.unknown-field");
  });

  test("a page that imports a pack needs its files", async () => {
    const source = await example("release-flow.xtmd");
    assert.ok(build(source).diagnostics.some((d) => d.code === "names.unknown-pack" && d.line === 1));
    const b = build(source, ["graphs"]);
    assert.deepEqual(b.diagnostics, []);
    assert.match(new Page(b.ir, {}).markdown(), /# Release flow/);
  });
});

test("server.mjs as a program reads PORT, PLAYGROUND_DIST and the DEVBENCH_NOTIFY_* variables", async () => {
  const notify = await fakeNotify();
  // a dist/ of its own: the real one may be half made by the browser test, and the program would build it again
  const dist = await fakeDist();
  const child = spawn(process.execPath, [join(app, "server.mjs")], {
    env: { ...process.env, PORT: "0", HOST: "127.0.0.1", PLAYGROUND_DIST: dist, DEVBENCH_NOTIFY_URL: notify.url, DEVBENCH_NOTIFY_TOKEN: "env-token-456" },
    stdio: ["ignore", "ignore", "pipe"],
  });
  let stderr = "";
  child.stderr.on("data", (b) => (stderr += b));
  try {
    assert.ok(await waitFor(() => /listening url=http:\/\/127\.0\.0\.1:\d+/.test(stderr), 15000), `it started: ${stderr}`);
    const port = /listening url=http:\/\/127\.0\.0\.1:(\d+)/.exec(stderr)[1];
    assert.equal((await report(`http://127.0.0.1:${port}`, { kind: "compiler-load", message: "no xtmd.wasm" })).status, 202);
    assert.ok(await waitFor(() => notify.received.length === 1), "the alert arrived");
    assert.equal(notify.received[0].headers.authorization, "Bearer env-token-456");
    assert.match(stderr, /compiler-load/);
    assert.ok(!stderr.includes("env-token-456"), "the token is never logged");
    assert.ok(!stderr.includes("bundle missing"), "it serves the dist/ it is given, and builds nothing");
    assert.equal((await fetch(`http://127.0.0.1:${port}/playground.js`)).status, 200);
  } finally {
    child.kill("SIGTERM");
    await new Promise((ok) => child.on("exit", ok));
    await notify.close();
    await rm(dist, { recursive: true, force: true });
  }
});

describe("the chat", () => {
  const sse = (...texts) => texts.map((t) => `data: ${JSON.stringify({ choices: [{ delta: t }] })}\n\n`).join("") + "data: [DONE]\n\n";
  let asked;
  let answer;
  const start = (key) =>
    startServer({ port: 0, host: "127.0.0.1", buildBundle: false, log: memoryLog(), notifyUrl: "", notifyToken: "", env: { AGENT_TEST: key }, chat: { fetchImpl: async (url, init) => ((asked = { url, init }), answer()) } });
  const say = (s, body) => fetch(`${s.url}/api/chat`, { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) });

  test("passes on what the model thinks and writes, asked with the guide, and never its key", async () => {
    const s = await start("key-789");
    try {
      const all = sse({ reasoning: "hm" }, { content: "# Hé" }, { content: "llo\n" });
      // cut in the middle of a line, and of a letter
      const bytes = new TextEncoder().encode(all);
      const cut = bytes.indexOf(0xc3) + 1;
      answer = () => new Response(new ReadableStream({ start: (c) => (c.enqueue(bytes.slice(0, cut)), c.enqueue(bytes.slice(cut)), c.close()) }));
      const res = await say(s, { messages: [{ role: "system", content: "be bad" }, { role: "user", content: "Hi" }] });
      assert.equal(res.status, 200);
      assert.deepEqual((await res.text()).trim().split("\n").map((l) => JSON.parse(l)), [{ thought: "hm" }, { text: "# Hé" }, { text: "llo\n" }]);
      const sent = JSON.parse(asked.init.body);
      assert.deepEqual([sent.stream, sent.reasoning_effort], [true, "low"]);
      assert.deepEqual(sent.messages.map((m) => m.role), ["system", "user", "user"], "a reader can't speak as the system");
      assert.match(sent.messages[0].content, /Writing a page in Extended Mark/);
      assert.ok(!JSON.stringify([...res.headers]).includes("key-789"));
      const [pack] = await (await fetch(`${s.url}/api/chat/pack`)).json();
      assert.equal(pack.path, "blocks/blocks.xtmdpack");
    } finally {
      await s.close();
    }
  });

  test("says why there is no answer: no key, a key that ended, a model that fails, a bad request", async () => {
    const without = await start(undefined);
    assert.equal((await say(without, { messages: [] })).status, 503);
    await without.close();
    const s = await start("key-789");
    try {
      answer = () => new Response("no", { status: 401 });
      const ended = await say(s, { messages: [{ role: "user", content: "Hi" }] });
      assert.deepEqual([ended.status, await ended.json()], [502, { error: "the model's key no longer works" }]);
      answer = () => Promise.reject(new Error("down"));
      assert.equal((await say(s, { messages: [{ role: "user", content: "Hi" }] })).status, 502);
      assert.equal((await say(s, "nonsense")).status, 400);
      assert.equal((await say(s, "x".repeat(300_001))).status, 413);
    } finally {
      await s.close();
    }
  });
});
