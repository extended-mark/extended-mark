// Serves dist/ on PORT (8080): the files the build made, and nothing else.

import { createServer } from "node:http";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dist = join(dirname(fileURLToPath(import.meta.url)), "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8" };
const files = new Map(readdirSync(dist).map((f) => [`/${f}`, { body: readFileSync(join(dist, f)), type: TYPES[extname(f)] ?? "application/octet-stream" }]));
files.set("/", files.get("/index.html"));
files.set("/healthz", { body: "ok", type: "text/plain" });

const port = Number(process.env.PORT || 8080);
createServer((req, res) => {
  const path = new URL(req.url, "http://x").pathname;
  const file = files.get(path);
  if (!file) console.error(`${new Date().toISOString()} warn no such file path=${JSON.stringify(path)}`);
  res.writeHead(file ? 200 : 404, { "content-type": file?.type ?? "text/plain", "cache-control": "no-cache" });
  res.end(file?.body ?? "not found");
}).listen(port, "0.0.0.0", () => console.log(`${new Date().toISOString()} info serving port=${port} files=${files.size}`));
