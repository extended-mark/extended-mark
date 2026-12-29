// The model behind /chat. It answers in Extended Mark, taught by the blocks pack's guide, and its words are passed on as
// they come. Its key stays here: a page gets what the model thinks and writes, and nothing else. With no key there is no chat.

import { readFile } from "node:fs/promises";
import { join } from "node:path";

const RULES = `# How you answer

You are writing straight to the reader's screen: what you write is compiled and drawn while you write it. Every answer is one document, from its first character: no words around it and no code fence. A plain answer is plain Markdown. When something is better shown or used than read, make it a page that does something: the page's first line is then \`import blocks;\`, and its Markdown starts under the \`@@@\` line. Asked for a change, write the whole document again. You cannot run the checker, so write only what this guide shows.`;

const MOST = 300_000;

export function chatWith({ key, url = "https://ai.study-pad.dev/v1", model = "study-pad-1", blocks, log, fetchImpl = fetch, atOnce = 6 }) {
  let answering = 0;
  let system;
  return {
    on: Boolean(key),
    /** The pack its answers are written with, as the compiler is given it. */
    pack: async () => [{ path: "blocks/blocks.xtmdpack", text: await readFile(join(blocks, "blocks.xtmdpack"), "utf8") }],
    /** Answers `messages`, as it comes: a line of JSON for each piece, `{thought}` while it thinks and then `{text}`. */
    async answer(req, res) {
      const refuse = (status, error) => res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify({ error }));
      if (!key) return refuse(503, "no model is set up here");
      let body = "";
      for await (const c of req) if ((body += c).length > MOST) return refuse(413, "too long");
      let messages;
      try {
        messages = JSON.parse(body).messages.slice(-20).map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: String(m.content) }));
      } catch {
        return refuse(400, "messages is a list of {role, content}");
      }
      if (answering >= atOnce) return refuse(429, "too many are asking now");
      answering++;
      const began = Date.now();
      const left = new AbortController();
      res.on("close", () => left.abort());
      try {
        system ??= `${await readFile(join(blocks, "GUIDE.md"), "utf8")}\n\n${RULES}`;
        const from = await fetchImpl(`${url}/chat/completions`, {
          method: "POST",
          signal: AbortSignal.any([left.signal, AbortSignal.timeout(180_000)]),
          headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
          body: JSON.stringify({ model, reasoning_effort: "low", stream: true, messages: [{ role: "system", content: system }, ...messages] }),
        });
        if (!from.ok || !from.body) {
          log.error("the model refused", { status: from.status });
          return refuse(502, from.status === 401 || from.status === 403 ? "the model's key no longer works" : `the model answered ${from.status}`);
        }
        res.writeHead(200, { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-accel-buffering": "no" });
        res.flushHeaders();
        const words = new TextDecoder();
        let rest = "";
        for await (const c of from.body) {
          rest += words.decode(c, { stream: true });
          const lines = rest.split("\n");
          rest = lines.pop();
          for (const l of lines) {
            if (!l.startsWith("data:") || l.includes("[DONE]")) continue;
            const { reasoning, content } = JSON.parse(l.slice(5)).choices?.[0]?.delta ?? {};
            if (reasoning) res.write(`${JSON.stringify({ thought: reasoning })}\n`);
            if (content) res.write(`${JSON.stringify({ text: content })}\n`);
          }
        }
        res.end();
        log.info("chat answered", { ms: Date.now() - began });
      } catch (e) {
        if (left.signal.aborted) return;
        log.error("chat failed", { error: e?.message ?? String(e) });
        if (res.headersSent) res.destroy();
        else refuse(502, "the model did not answer");
      } finally {
        answering--;
      }
    },
  };
}
