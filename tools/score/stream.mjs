// How well a model writes a page in one go, as a chat has it write: one streamed answer, with the guide and no checker. An
// answer with errors goes back with them, twice at most. Any server that speaks OpenAI's chat completions will do.
//
//   KEY=… node tools/score/stream.mjs https://host/v1 <model> /tmp/run [--held]
//
// Writes a folder `score.mjs report /tmp/run <name>` reads, and in /tmp/run/streamed each answer's pieces with their times.

import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "../..");
const RULES = `# How you answer

You are writing straight to the reader's screen: what you write is compiled and drawn while you write it. Answer with the document alone, from its first character: no words around it and no code fence. You cannot run the checker, so write only what this guide shows.`;

/** The text in a chunk of a streamed answer's lines, and what is left of an unfinished one. */
export function words(rest, chunk) {
  const lines = (rest + chunk).split("\n");
  const left = lines.pop();
  const texts = lines.filter((l) => l.startsWith("data:") && !l.includes("[DONE]")).map((l) => JSON.parse(l.slice(5)).choices?.[0]?.delta?.content ?? "");
  return { text: texts.join(""), rest: left };
}

/** An answer without the code fence some put around it: left on, a page is only a block of code, which has no errors. */
export function unfenced(text) {
  const fence = /^\s*(`{3,})[^\n]*\n([\s\S]*?\n)\1\s*$/.exec(text);
  return fence ? fence[2] : text;
}

async function answer(url, model, messages) {
  const began = performance.now();
  const res = await fetch(`${url}/chat/completions`, {
    method: "POST",
    signal: AbortSignal.timeout(240_000),
    headers: { "content-type": "application/json", authorization: `Bearer ${process.env.KEY}` },
    body: JSON.stringify({ model, messages, stream: true, reasoning_effort: "low" }),
  });
  if (!res.ok) throw new Error(`the model answered ${res.status}`);
  const pieces = [];
  const letters = new TextDecoder();
  let rest = "";
  for await (const chunk of res.body) {
    const got = words(rest, letters.decode(chunk, { stream: true }));
    rest = got.rest;
    if (got.text) pieces.push([Math.round(performance.now() - began), got.text]);
  }
  return { pieces, text: unfenced(pieces.map((p) => p[1]).join("")) };
}

async function run(url, model, into, held) {
  const { Compiler } = await import(pathToFileURL(join(repo, "compiler/npm/wasm/dist/index.js")));
  const compiler = await Compiler.load(pathToFileURL(join(repo, "compiler/npm/wasm/xtmd.wasm")));
  const pack = join(repo, "examples/blocks/blocks.xtmdpack");
  const packs = [{ path: "blocks/blocks.xtmdpack", text: readFileSync(pack, "utf8") }];
  const system = `${readFileSync(join(repo, "examples/blocks/GUIDE.md"), "utf8")}\n\n${RULES}`;
  const which = held ? "held" : "requests";
  const queue = JSON.parse(readFileSync(join(here, `${which}.json`), "utf8"));
  const root = resolve(into);
  const seen = [];
  mkdirSync(join(root, "streamed"), { recursive: true });
  writeFileSync(join(root, "about.json"), JSON.stringify({ xtmd: process.env.XTMD ?? "xtmd", version: readFileSync(join(repo, "VERSION"), "utf8").trim(), guide: true, which }));
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      for (let q = queue.shift(); q; q = queue.shift()) {
        const messages = [{ role: "system", content: system }, { role: "user", content: q.ask }];
        const dir = join(root, "asked", q.id);
        const tries = join(root, "tries", q.id);
        for (const d of [join(dir, "blocks"), tries]) mkdirSync(d, { recursive: true });
        copyFileSync(pack, join(dir, "blocks", "blocks.xtmdpack"));
        const counts = [];
        for (let k = 0; k < 3; k++) {
          const a = await answer(url, model, messages);
          const errors = compiler.build("page.xtmd", a.text, packs).diagnostics.filter((d) => d.severity === "error");
          if (k === 0) writeFileSync(join(root, "streamed", `${q.id}.json`), JSON.stringify({ ask: q.ask, pieces: a.pieces }));
          writeFileSync(join(tries, `00${k}.xtmd`), a.text);
          writeFileSync(join(dir, "page.xtmd"), a.text);
          counts.push(errors.length);
          if (!errors.length) break;
          messages.push({ role: "assistant", content: a.text }, { role: "user", content: `The checker says:\n${errors.slice(0, 12).map((d) => `page.xtmd:${d.line}:${d.column}: error[${d.code}]: ${d.message}`).join("\n")}\nWrite the whole document again, corrected.` });
        }
        seen.push(counts);
        console.log(q.id, counts.join(" > "));
      }
    }),
  );
  const by = (n) => seen.filter((c) => c.slice(0, n).includes(0)).length;
  console.log(`${by(1)} of ${seen.length} compiled at once, ${by(2)} after their errors were sent back once, ${by(3)} after twice`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [url, model, into] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  if (!into || !process.env.KEY) {
    console.error("usage: KEY=… node tools/score/stream.mjs <url of the API> <model> <folder> [--held]");
    process.exit(2);
  }
  await run(url, model, into, process.argv.includes("--held"));
}
