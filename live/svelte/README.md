# @extended-mark/svelte-live

Extended Mark documents in Svelte 5, live: `XtmdLiveDoc` compiles a document's text in the
browser with [@extended-mark/wasm](../../compiler/npm/wasm) as it is edited, and draws it with [@extended-mark/svelte](../../renderers/svelte)'s
`XtmdDoc`. A text that compiles replaces the page, keeping `$state` where its fields still exist.
One that doesn't leaves the last page that did, and its errors reach `onError` as
`{ kind: "compile", message, diagnostics }`. When to change `source` (each key, a pause, a save) is
the host's. The renderer, @extended-mark/svelte, ships no WebAssembly; this one does.

```svelte
<XtmdLiveDoc source={text} wasm={wasmUrl} onError={(e) => e.kind === "compile" && show(e.diagnostics)} />
<!-- import { XtmdLiveDoc } from "@extended-mark/svelte-live" -->
```

| Prop | What it does |
|---|---|
| `source` | The document's text. |
| `path` | Its path, for diagnostics: `page.xtmd` when left out. |
| `packs` | The files of the packs it uses, `{ path, text }`. |
| `streaming` | The text is still arriving, as an agent writes it: the page follows it to its last word. False with the last of it ([how](../../docs/guides/runtime.md#a-text-that-is-still-arriving)). |
| `wasm` or `compiler` | Where xtmd.wasm is (its URL, its bytes or the module), or a compiler in hand (one in a worker, which answers with a promise). Given a compiler already loaded, the first render has the page, on a server too. |

Everything else is `XtmdDoc`'s ([@extended-mark/svelte](../../renderers/svelte/README.md#props)), the handle included.

`npm test`: a server render with a compiler in hand, then the shared live steps in Chromium
(`../../renderers/testing/browser.mjs`, `liveSteps`).
