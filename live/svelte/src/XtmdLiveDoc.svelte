<!--
  <XtmdLiveDoc source={text} />: an Extended Mark document compiled in the browser by @extended-mark/wasm as it is
  edited, and drawn by @extended-mark/svelte's <XtmdDoc>. A text that compiles replaces the page, keeping
  $state where its fields still exist; one that doesn't leaves the last page that did, and its
  errors reach `onError` ({ kind: "compile", diagnostics }). `wasm` is where xtmd.wasm is, or
  `compiler` a compiler in hand; given one already loaded, the first render has the page, on a
  server too. bind:this gives <XtmdDoc>'s handle.
-->
<script lang="ts">
  import { onDestroy } from "svelte";
  import { XtmdDoc } from "@extended-mark/svelte";
  import { Live, type LiveProps } from "@extended-mark/live";
  import type { Input, ir as Ir } from "@extended-mark/runtime";
  import type { Restored, Snapshot } from "@extended-mark/widgets";
  import type { Doc, DocProps } from "@extended-mark/widgets/doc";

  let { source, path = undefined, packs = undefined, wasm = undefined, compiler = undefined, streaming = undefined, ...props }: Omit<DocProps, "ir"> & LiveProps & { class?: string; id?: string } = $props();

  let ir: DocProps["ir"] = $state.raw(undefined);
  const live = new Live(() => (ir = live.ir));
  // a compiler in hand compiles now, so a server renders the page
  // svelte-ignore state_referenced_locally
  if (compiler) live.update({ source, path, packs, wasm, compiler, streaming }, (e) => props.onError?.(e));
  ir = live.ir;
  $effect(() => {
    live.update({ source, path, packs, wasm, compiler, streaming }, (e) => props.onError?.(e));
  });
  onDestroy(() => live.destroy());

  let view: ReturnType<typeof XtmdDoc> | undefined = $state.raw(undefined);

  /** The running document. */
  export function document(): Doc {
    return view!.document();
  }
  export function set(changes: Record<string, Input>): void {
    view?.set(changes);
  }
  export function getState(): Record<string, Input> {
    return view?.getState() ?? {};
  }
  export function markdown(): string {
    return view?.markdown() ?? "";
  }
  export function expose(channel: string, name: string, ...args: (Input)[]): void {
    view?.expose(channel, name, ...args);
  }
  export function snapshot(): Snapshot {
    return view!.snapshot();
  }
  export function restore(snap: Snapshot): Restored {
    return view!.restore(snap);
  }
</script>

<XtmdDoc bind:this={view} {...props} {ir} />
