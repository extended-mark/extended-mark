# Extended Mark's site and playground

A site written in React and [Material UI](https://mui.com/material-ui/), where every Extended Mark document is drawn by the same library, through the adapter `@extended-mark/mui` (`widgets/mui`). It shows that a component library plugs into Extended Mark: layout and checks are Extended Mark's, the pieces are the library's.

| Page | What it is |
|---|---|
| `/` | One document (`pages/home.xtmd`), drawn by Material UI or by shadcn/ui (`src/site/shadcn`): the reader changes which, and what they filled in stays. Under it, an answer (`pages/answer.xtmd`) drawn while it is written (the compiler's `streaming`); the page at another width; pages that don't compile, with the compiler's own words, asked when the site is built (`pages/broken`); how a library is brought along, whose files are `src/site/steps` and draw the page at the end of the steps; and the three ways to the web. Written as HTML when the site is built. |
| `/download` | The command, the VS Code extension and the packages, and every release with its files and its note (`releases.mjs` reads `notes/`). Written as HTML when the site is built. |
| `/demos` | The three ways to put a page on the web, and the editor's examples (`examples/`), each working: made components and written as HTML when the site is built. |
| `/docs`, `/docs/…` | The docs: each `.xtmd` file of `docs/`, written as HTML when the site is built (`docs.mjs`: the menu, and where a link leads). Only a doc in which something can be pressed has a script of its own. |
| `/playground` | The editor, below. |
| `/live` | A page compiled where it is read: `@extended-mark/react-live`'s `XtmdLiveDoc`, from the text in a box. |
| `/built` | A page built ahead: `pages/coffee.xtmd` as the React engine makes it a component, written as HTML with Material UI's styles. The browser gets no compiler and no IR. |
| `/embedded` | A page in an app: a small shop that draws `pages/basket.xtmd`, holds its `$state`, gives it values, hears the orders it makes, and keeps a snapshot for later. |

The colours are the brand's (`brand/README.md`), light only: `src/site/theme.ts`. What moves is in `src/site/motion.tsx`, and stays still for a reader who asked for less movement.

## The playground

A page's text on one side and, on the other, a tab each for the page, its Markdown, its problems and its `$state`, all live. The divider between them moves by mouse or arrow keys; on a phone the text is a tab too. The page compiles in the browser: `xtmd.wasm` (`@extended-mark/wasm`, the compiler built as WebAssembly) in a worker of its own, so nothing is sent to a server to compile and the editor never waits on one.

- **Source**: [Monaco](https://microsoft.github.io/monaco-editor/) (`monaco-editor` 0.57.0, its editor API only), with Extended Mark's own Monarch tokenizer (`src/language.ts`: code above `@@@`, Markdown below it, a source with no `@@@` read as prose) and the playground's colours (`src/themes.ts`). The compiler's diagnostics are Monaco markers, and their messages the squiggles' tooltips. A widget that fails while the page is drawn is marked too, on the call that placed it, with its notice's message: the page has no source, so the playground walks the notice's site through the IR's templates to the call, and the compile says where each call is written (`Built.sites`, beside the IR; `src/failures.ts`). <kbd>Tab</kbd> inserts four spaces (<kbd>Shift</kbd>+<kbd>Tab</kbd> outdents), brackets and quotes close themselves and typing the closing one steps over it, <kbd>Ctrl</kbd>/<kbd>Cmd</kbd>+<kbd>S</kbd> compiles now, <kbd>Ctrl</kbd>+<kbd>F</kbd> finds. Otherwise the page compiles 300 ms after you stop typing.
- **Compiler**: `src/compiler.worker.ts` loads `xtmd.wasm` as the page opens, compiling core once then, and builds every version in turn. A pack a page imports (`blocks`, `graphs`) is given to it as its files' text, from `/api/examples`. If the compiler can't be loaded, or stops on a page, the status says so and the browser reports it to the server, which logs it and tells the team (below).
- **Page**: drawn by `@extended-mark/react` with Material UI's components. `$state` is kept across recompiles for every field that still exists with the same type. While the source has errors, the last page that compiled stays, paler and marked stale.
- **Markdown**: `page.markdown()`, redrawn after every change; "As it starts" shows `xtmd md`'s, with the starting values: the Markdown of a page just started from the IR.
- **Problems**: the compiler's diagnostics, each with its line, column and code, and a button that puts the caret there.
- **State**: the live values. Change one to write it as a host would (`page.set`); a refused write shows the rule it broke. **Start again** goes back to the starting values.

## Run it

It needs Node 20 or later and `xtmd.wasm`.

```sh
# the compiler as WebAssembly, once: Rust's wasm32-wasip1 target and zig (compiler/wasm/build.sh)
compiler/wasm/build.sh

# the packages it uses and the playground, installed and built, each after what it needs
node tools/release/build-ts.mjs

# the playground
cd apps/playground
npm install
npm run build        # bundles src/ into dist/, with xtmd.wasm (the server also does it at startup when dist/ is missing)
                     # node build.mjs --dev: readable, with source maps
npm start            # http://localhost:8080
node pages.mjs out --base /extended-mark   # the site as plain files, as GitHub Pages has it
npm run dev          # the same, built again at each change, and open pages reload (dev.mjs)
```

`/playground?example=plans` opens an example directly; `/?example=plans`, where the editor was, goes there.

`build.mjs` makes `dist/`: a script for each page (`src/pages/`) and what they share, the fonts, Monaco's stylesheet, font and web worker (`editor.worker.js`, an entry of its own, found through `MonacoEnvironment.getWorkerUrl`), `compiler.worker.js`, `xtmd.wasm`, and each page's HTML. There is one copy each of React, Material UI and Emotion in it, wherever a package asks for them from. The server serves every file there with an ETag and a gzip it keeps; a file whose name has a hash is cached for good.

The videos' takes are `devbench/takes/site.py` and `pages.py`.

For tests and takes, `window.playground` reads the editor without touching it: `source()`, `caret()`, `markers()`, `failures()` (the marks of widgets that failed), `tokens(line)`, `language()`, `visibleLines()`, `hasFocus()`, `compiles()` (how many builds were asked for), and `select(text)`, which only moves the selection.

## Environment

| Variable | What it does |
|---|---|
| `PORT` | The port to listen on, on all interfaces (`0.0.0.0`). Default `8080`. |
| `DEVBENCH_NOTIFY_URL` | DevBench's base URL. With the token, a failure (the server's, or one a browser reports) posts an alert to `<url>/api/notify/`. |
| `DEVBENCH_NOTIFY_TOKEN` | The workspace's production notification token (DevBench → workspace settings → Production notifications). A server-side secret: never put it in the bundle. |
| `HOST` | The interface to listen on. Default `0.0.0.0`. |
| `PLAYGROUND_DIST` | The folder the bundle is served from. Default `dist/` beside `server.mjs`. |

## The API

| Request | Answer |
|---|---|
| `GET /api/examples` | `{examples: [{id, title, description, packs, source}], packs, packFiles}`, from `examples/index.json`; `packFiles` holds each pack's files as the compiler is given them: `{blocks: […], graphs: [{path: "graphs/graphs.xtmdpack", text}]}`. |
| `POST /api/report` `{kind, message, bytes?, agent?}` | `202`: a failure in the reader's browser (`compiler-load`, `compiler-crash`, `embedded-…`), logged and told to the team. A body over 16 KB is refused (413). |
| `GET /healthz` | `200 {ok: true}`, or `503` when `dist/` has no `home.html`, `playground.js`, `compiler.worker.js` or `xtmd.wasm`. |

Nothing is compiled on the server: `/api/compile` is gone.

## Monitoring

Every failure is logged to stderr. Two kinds also post an alert to DevBench, when both `DEVBENCH_NOTIFY_*` variables are set: an unexpected exception in the server, and a failure a reader's browser reports through `/api/report`. The compiler runs in the browser, so when `xtmd.wasm` can't be loaded, or stops on a page (a panic), the page tells the server:

```json
{"text": "**Extended Mark playground: compiler-crash** in a reader's browser\n- the compiler stopped on page.xtmd: panicked at … | …\n- report 3f2a9c1e on host, page 1027 B, Mozilla/5.0 …", "level": "error", "source": "xtmd-playground"}
```

Alerts of one kind are sent at most once every five minutes, with a count of the ones held back. A diagnostic in the reader's page is not a failure and never alerts.

## Tests

```sh
npm test            # the types, then node --test test/*.test.mjs
npm run typecheck   # tsc over src/
```

- `test/pages.test.mjs`: the site as files in a folder, with no server: every page opened, no file missing, no link out of the folder.
- `test/server.test.mjs`: the server (healthz, the examples with the packs' files, the page, the bundle's files with their types, `xtmd.wasm` as `application/wasm`, gzip and ETags and nothing outside `dist/`, `/api/compile` gone), the browser's reports with a fake notify endpoint (an alert once per kind, bad reports refused, the token never logged), healthz failing without `xtmd.wasm`, `server.mjs` run as a program; and every example compiled and run with the `xtmd.wasm` the page uses, errors with their lines and columns, and a pack given as its files.
- `test/stream.test.mjs`: a real answer, compiled at every piece of it.
- `test/playground.test.mjs`, `test/home.test.mjs`, `test/browser.test.mjs`: the site in Chromium through `playwright-core`, typing as a person does; three files, so that they run at once, over one set-up (`test/site.mjs`). The playground: colours, redrawing, `$state` kept and refused, problems and their marks, a list edited as JSON, the graphs pack, a phone's tabs, the divider, Tab and Ctrl+S, prose, a compile that sends nothing to the server, and a compiler that can't be loaded. Home: the library changed under a page that keeps what was filled in, and each section. Then `/live`, `/built` (with no script too), `/embedded`, the demos and the docs, and every page at a phone's width. Chromium is `XTMD_CHROMIUM` or `/usr/bin/chromium`; no browser is downloaded. `XTMD_SITE_DIST` is a `dist/` built already, else each file builds its own. Skipped when the packages are not built, or there is no Chromium or `xtmd.wasm`.

## Docker

The image builds `xtmd.wasm` (Rust's wasm32-wasip1 target, with zig from pip for decNumber's C), the packages and the bundle, and runs `node apps/playground/server.mjs` on port 8080. Build it from the repository root:

```sh
docker build -f apps/playground/Dockerfile -t xtmd-playground .
docker run --rm -p 8080:8080 \
  -e DEVBENCH_NOTIFY_URL=https://devbench.example.com \
  -e DEVBENCH_NOTIFY_TOKEN=… \
  xtmd-playground
```
