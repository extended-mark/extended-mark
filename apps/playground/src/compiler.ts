// The compiler as the site asks it: xtmd.wasm in a worker (compiler.worker.ts), an answer for each build.

import type { Built, PackFile } from "@extended-mark/wasm";
import type { Answer, Request } from "./compiler.worker.js";
import { link } from "./link.js";

const waiting = new Map<number, (a: Answer) => void>();
let worker: Worker | undefined;
let asked = 0;

function running(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL(link("/compiler.worker.js"), location.href), { type: "module" });
  worker.onmessage = (e: MessageEvent<Answer>) => {
    waiting.get(e.data.id)?.(e.data);
    waiting.delete(e.data.id);
  };
  worker.onerror = (e) => {
    const error = e.message || "the compiler's worker stopped";
    for (const [id, done] of waiting) done({ id, error, stage: "load" });
    waiting.clear();
  };
  return worker;
}

/** A build, or with none, only the compiler loaded, so that core is compiled before the first page asks. */
export function ask(build?: { path: string; text: string; packs: PackFile[] }): Promise<Answer> {
  const id = ++asked;
  return new Promise((done) => {
    waiting.set(id, done);
    running().postMessage({ id, wasm: new URL(link("/xtmd.wasm"), location.href).href, build } satisfies Request);
  });
}

export type { Answer, Built, PackFile };
