// The releases, from their notes (notes/<version>.md), the newest first, and what each of them put where.

import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const notes = join(resolve(dirname(fileURLToPath(import.meta.url)), "../.."), "notes");
const parts = (v) => v.split(".").map(Number);
const newer = (a, b) => parts(b).map((n, k) => n - parts(a)[k]).find(Boolean) ?? 0;

/** Each release: its version, the day it came out, what it is about, and its note as the text of a document. */
export function releases() {
  return readdirSync(notes)
    .filter((f) => /^\d+\.\d+\.\d+\.md$/.test(f))
    .map((f) => {
      const [, head, text] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(readFileSync(join(notes, f), "utf8"));
      const said = Object.fromEntries(head.split("\n").map((l) => /^(\w+):\s*(.*)$/.exec(l).slice(1)));
      return { version: said.version, date: said.date, summary: said.summary, text };
    })
    .sort((a, b) => newer(a.version, b.version));
}
