// How well a model writes a page as a coding agent: pi (https://pi.dev) with its own tools, the guide in its system prompt,
// and the checker to run. One fresh agent for each request, in a folder of its own.
//
//   KEY=… PI=<pi's cli> node tools/score/agent.mjs https://host/v1 <model> /tmp/run [--held] [--only 2]
//   PI=<pi's cli> node tools/score/agent.mjs --prompt        the system prompt as it reaches the model, with no key
//
// PI_NODE is the Node that runs pi, when it wants a newer one than this. Writes a folder `score.mjs report /tmp/run <name>`
// reads, in /tmp/run/said what each agent said and ran, and /tmp/run/system.md, the prompt.

import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { held, prepare, requests } from "./score.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "../..");
export const RULES = `# How you work

You make one page for the reader, page.xtmd in this folder. Write it, run \`./xtmd check page.xtmd\`, and correct what it reports until it has no errors. The blocks pack is set up here already.

Use nothing outside this folder. When the page has no errors, answer with one line that says so.`;

const guide = () => readFileSync(join(repo, "examples/blocks/GUIDE.md"), "utf8").trim();

/** The system message of a request, its parts joined. */
export const systemOf = (body) => body.messages.filter((m) => m.role === "system" || m.role === "developer")
  .map((m) => (typeof m.content === "string" ? m.content : m.content.map((c) => c.text).join(""))).join("\n\n");

/** Stands between the agents and the model. It holds the key, which an agent with a shell must not have. */
function between(url, key, onSystem) {
  const server = createServer(async (req, res) => {
    const parts = [];
    for await (const p of req) parts.push(p);
    const body = Buffer.concat(parts).toString();
    if (body) onSystem(systemOf(JSON.parse(body)));
    if (!url) return void res.writeHead(400).end("{}");
    try {
      const got = await fetch(url + req.url, { method: req.method, headers: { "content-type": "application/json", authorization: `Bearer ${key}` }, body: body || undefined });
      res.writeHead(got.status, { "content-type": got.headers.get("content-type") ?? "application/json" });
      if (got.body) for await (const chunk of got.body) res.write(chunk);
      res.end();
    } catch (e) {
      res.destroy(e);
    }
  });
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => ok(server)));
}

/** One agent: what it was asked, in its folder, until it is done. Its events come back, without the pieces of each word. */
function agent(cwd, home, model, ask) {
  const args = [process.env.PI, "--mode", "json", "--no-session", "--offline", "--no-extensions", "--no-skills", "--no-context-files", "--no-mcp", "--no-approve", "--tools", "read,bash,edit,write", "--model", `asked/${model}`, "--thinking", "low", "--append-system-prompt", `${guide()}\n\n${RULES}`, "--", ask];
  return new Promise((ok) => {
    // a bare environment: nothing of this machine's own is in it
    const p = spawn(process.env.PI_NODE ?? process.execPath, args, { cwd, env: { PATH: "/usr/bin:/bin", HOME: home, PI_CODING_AGENT_DIR: home, PI_OFFLINE: "1", LANG: "C.UTF-8" }, stdio: ["ignore", "pipe", "pipe"], timeout: 480_000 });
    let out = "";
    let err = "";
    p.stdout.setEncoding("utf8").on("data", (d) => (out += d));
    p.stderr.setEncoding("utf8").on("data", (d) => (err += d));
    p.on("close", (code) => ok({ code, err: err.trim(), events: out.split("\n").filter((l) => l.startsWith("{") && !l.startsWith('{"type":"message_update"')).map((l) => JSON.parse(l)) }));
  });
}

/** What an agent's run took: its turns, what it ran, its tokens, and the error that ended it, if one did. */
export function took(events) {
  const said = events.filter((e) => e.type === "message_end" && e.message.role === "assistant").map((e) => e.message);
  const calls = said.flatMap((m) => m.content.filter((c) => c.type === "toolCall"));
  return {
    turns: said.length,
    calls: calls.map((c) => c.name),
    read: said.reduce((n, m) => n + (m.usage?.input ?? 0) + (m.usage?.cacheRead ?? 0), 0),
    wrote: said.reduce((n, m) => n + (m.usage?.output ?? 0), 0),
    failed: said.at(-1)?.stopReason === "error" ? (said.at(-1).errorMessage ?? "error") : said.length ? undefined : "no answer",
  };
}

async function run(url, model, into, { which = "requests", only = Infinity, prompt = false } = {}) {
  const root = resolve(into);
  if (!prompt) prepare(root, { xtmd: process.env.XTMD ?? join(repo, "target/release/xtmd"), version: "0.4.0", guide: true, which });
  const home = mkdtempSync(join(tmpdir(), "pi-"));
  let system;
  const server = await between(url, process.env.KEY, (s) => (system ??= s));
  writeFileSync(join(home, "models.json"), JSON.stringify({ providers: { asked: { baseUrl: `http://127.0.0.1:${server.address().port}`, api: "openai-completions", apiKey: "none", compat: { supportsDeveloperRole: false, supportsStore: false, supportsReasoningEffort: true }, models: [{ id: model, reasoning: true }] } } }));
  try {
    if (prompt) {
      await agent(root, home, model, "Hello");
      return system;
    }
    mkdirSync(join(root, "said"));
    const queue = (which === "held" ? held : requests).slice(0, only);
    const tokens = {};
    const all = [];
    await Promise.all(Array.from({ length: 6 }, async () => {
      for (let q = queue.shift(); q; q = queue.shift()) {
        const cwd = join(root, "asked", q.id);
        // the guide is in the prompt, and the request is what the agent is told
        for (const f of ["GUIDE.md", "README.md", "docs", "request.md"]) rmSync(join(cwd, f), { recursive: true, force: true });
        const began = Date.now();
        const { events, code, err } = await agent(cwd, home, model, q.ask);
        const t = { ...took(events), seconds: (Date.now() - began) / 1000, checks: readdirSync(join(root, "tries", q.id)).length };
        if (code && !t.failed) t.failed = err.slice(-300) || `pi ended with ${code}`;
        tokens[q.id] = t.read + t.wrote;
        all.push(t);
        writeFileSync(join(root, "said", `${q.id}.json`), JSON.stringify({ ask: q.ask, ...t, events }));
        console.log(q.id, t.failed ? `FAILED ${t.failed}` : `${t.turns} turns, ${t.checks} checks, ${t.wrote} tokens written, ${Math.round(t.seconds)} s`);
      }
    }));
    writeFileSync(join(root, "tokens.json"), JSON.stringify(tokens));
    writeFileSync(join(root, "system.md"), system ?? "");
    console.log(`${all.filter((t) => !t.failed).length} of ${all.length} agents finished`);
  } finally {
    server.closeAllConnections();
    server.close();
    rmSync(home, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const only = args.includes("--only") ? Number(args.splice(args.indexOf("--only"), 2)[1]) : undefined;
  const [url, model, into] = args.filter((a) => !a.startsWith("--"));
  if (process.env.PI && args.includes("--prompt")) {
    const folder = mkdtempSync(join(tmpdir(), "page-"));
    console.log(await run(undefined, model ?? "model", folder, { prompt: true }));
    rmSync(folder, { recursive: true });
  } else if (!into || !process.env.KEY || !process.env.PI) {
    console.error("usage: KEY=… PI=<pi's cli> node tools/score/agent.mjs <url of the API> <model> <folder> [--held] [--only <n>]");
    process.exit(2);
  } else await run(url, model, into, { which: args.includes("--held") ? "held" : "requests", only });
}
