// What every live document shares: a document's text compiled in the browser by @extended-mark/wasm,
// into the IR a renderer's <XtmdDoc> draws. A text that compiles replaces the page (its
// `$state` carried over where its fields still exist); one that doesn't leaves the last page that
// did, and its errors go to the host, so a preview keeps up with an editor and only a broken draft
// waits. When to compile (each key, a pause, a save) is the host's: it changes `source`.

import { Compiler, type BuildOptions, type Built, type PackFile, type WasmSource } from "@extended-mark/wasm";
import type { Ir } from "@extended-mark/runtime";
import type { DocError } from "@extended-mark/widgets";

export { Compiler, type BuildOptions, type Built, type PackFile, type WasmSource } from "@extended-mark/wasm";

/** What compiles a text: @extended-mark/wasm's compiler, or anything that builds the same way, such as one
 * the host runs in a worker, which answers with a promise. */
export interface Builds {
  build(path: string, text: string, packs?: PackFile[], options?: BuildOptions): Built | Promise<Built>;
}

/** What a live document is given besides a renderer's props. */
export interface LiveProps {
  /** The document's text. */
  source: string;
  /** Its path, for diagnostics and to say it is a document: `page.xtmd` when left out. */
  path?: string;
  /** The files of the packs it uses. */
  packs?: PackFile[];
  /** Where xtmd.wasm is, when the compiler isn't given: its URL, its bytes or the module. */
  wasm?: WasmSource;
  /** The compiler: left out, one loaded from `wasm` and shared by every document on the page. */
  compiler?: Builds;
  /** The text is still arriving, as an agent writes it: the page follows it to its last word, and what isn't
   * finished yet is waited for. False (or left out) with the last of it, which is then compiled as a whole one is. */
  streaming?: boolean;
}

const loaded = new Map<unknown, Promise<Compiler>>();

/** The compiler for `wasm`, loaded once for the page. */
export function compiler(wasm?: WasmSource): Promise<Compiler> {
  let c = loaded.get(wasm);
  if (!c) {
    c = Compiler.load(wasm);
    // a load that failed may be tried again
    c.catch(() => loaded.delete(wasm));
    loaded.set(wasm, c);
  }
  return c;
}

/** One document's text, followed: `ir` is the last that compiled, `diagnostics` the latest text's. */
export class Live {
  /** The IR to draw: undefined until a text has compiled. */
  ir: Ir | undefined;
  /** The latest text's diagnostics, warnings included. */
  diagnostics: Built["diagnostics"] = [];
  private props: LiveProps | undefined;
  private builds: Builds | undefined;
  private wanted = "";
  private done = "";
  private seq = 0;
  private gone = false;
  /** A text that is arriving is being compiled elsewhere: the next waits, or a quick writer's page would never show. */
  private busy = false;

  /** `changed` is called when `ir` or `diagnostics` change; `onError` hears a text that didn't
   * compile, or a compiler that couldn't be loaded. */
  constructor(private readonly changed: () => void, private onError?: (e: DocError) => void) {}

  /** The renderer's props, each time they change. */
  update(props: LiveProps, onError?: (e: DocError) => void): void {
    this.props = props;
    this.onError = onError;
    const key = JSON.stringify([props.path ?? "page.xtmd", props.source, props.packs ?? [], !!props.streaming]);
    if (key === this.wanted) return;
    this.wanted = key;
    if (props.compiler) {
      this.builds = props.compiler;
      this.compile();
    } else if (this.builds) this.compile();
    else {
      compiler(props.wasm).then(
        (c) => {
          if (this.gone) return;
          this.builds = c;
          this.compile();
        },
        (e) => this.onError?.({ kind: "load", message: e instanceof Error ? e.message : String(e) }),
      );
    }
  }

  destroy(): void {
    this.gone = true;
  }

  private compile(): void {
    const p = this.props!;
    const key = this.wanted;
    if (key === this.done || (this.busy && p.streaming)) return;
    const seq = ++this.seq;
    const path = p.path ?? "page.xtmd";
    let built: Built | Promise<Built>;
    try {
      built = this.builds!.build(path, p.source, p.packs ?? [], p.streaming ? { streaming: true } : {});
    } catch (e) {
      this.onError?.({ kind: "compile", message: e instanceof Error ? e.message : String(e), diagnostics: [] });
      return;
    }
    const take = (b: Built) => {
      // a text changed again while this one was compiling: the later one wins
      if (this.gone || seq !== this.seq) return;
      this.busy = false;
      this.done = key;
      this.diagnostics = b.diagnostics;
      if (b.ir) this.ir = b.ir as unknown as Ir;
      else if (b.errors) {
        const first = b.diagnostics.find((d) => d.severity === "error");
        const where = first ? `${first.file}:${first.line}:${first.column}: ${first.message}` : "it has errors";
        this.onError?.({ kind: "compile", message: `${path} doesn't compile (${b.errors} error${b.errors === 1 ? "" : "s"}): ${where}`, diagnostics: b.diagnostics });
      }
      this.changed();
      // what came while this one was compiled
      if (this.wanted !== key) this.compile();
    };
    const failed = (e: unknown) => {
      if (this.gone || seq !== this.seq) return;
      this.busy = false;
      this.onError?.({ kind: "compile", message: e instanceof Error ? e.message : String(e), diagnostics: [] });
      if (this.wanted !== key) this.compile();
    };
    if (built instanceof Promise) {
      this.busy = true;
      built.then(take, failed);
    } else take(built);
  }
}
