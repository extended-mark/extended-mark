// Bundles the site into dist/: a script for each page (src/pages/), and what they share; the fonts; the playground's
// Monaco with its web worker, editor.worker.js (src/monaco.ts finds it through MonacoEnvironment.getWorkerUrl); and the
// compiler: compiler.worker.js, which runs xtmd.wasm (@extended-mark/wasm's, copied beside it).
// Then the pages' HTML. Home and /built are whole in it, drawn here by src/pages/ahead.tsx; /built's document is the
// component the React engine makes of pages/coffee.xtmd. The others are drawn in the browser.
// `npm run build` runs it; the server runs it at startup when dist/ isn't built.
// `node build.mjs --dev` leaves the code readable and writes source maps.

import { build } from "esbuild";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";

const here = dirname(fileURLToPath(import.meta.url));
const NAMES = ["home", "playground", "live", "built", "embedded", "chat"];

// One copy of each: the packages of ours are linked from their own folders, which may have others. Found from here, by
// each package's own exports, wherever it is asked for.
const one = {
  name: "one copy",
  setup(b) {
    b.onResolve({ filter: /^(react|react-dom|@mui\/|@emotion\/)/ }, (a) => (a.pluginData === one || !/^(react|react-dom|@mui\/[^/]+|@emotion\/[^/]+)(\/|$)/.test(a.path) ? undefined : b.resolve(a.path, { kind: a.kind, resolveDir: here, pluginData: one })));
  },
};

const PAGES = {
  home: { title: "Extended Mark: one document, any component library", about: "Extended Mark turns a Markdown document with typed widgets into a page. It lays the page out and checks it; the component library is yours." },
  playground: { title: "Playground · Extended Mark", about: "Edit an Extended Mark page and see it drawn, with its Markdown, its problems and its $state, live." },
  live: { title: "Live · Extended Mark", about: "An Extended Mark page compiled in the browser as its text is typed." },
  built: { title: "Built ahead · Extended Mark", about: "An Extended Mark page turned into HTML before anybody opens it." },
  embedded: { title: "In an app · Extended Mark", about: "An Extended Mark page as part of a React app, which holds its state and hears what it calls." },
  chat: { title: "Chat · Extended Mark", about: "A model answers in Extended Mark, and the page is drawn while it writes." },
};

export async function buildBundle({ minify = true, sourcemap = !minify } = {}) {
  const outdir = join(here, "dist");
  // the compiler the page runs: compiler/wasm/build.sh makes it
  let wasm;
  try {
    wasm = createRequire(join(here, "package.json")).resolve("@extended-mark/wasm/xtmd.wasm");
  } catch {
    wasm = undefined;
  }
  if (!wasm || !existsSync(wasm)) throw new Error("no xtmd.wasm in @extended-mark/wasm: run compiler/wasm/build.sh");
  rmSync(outdir, { recursive: true, force: true });
  mkdirSync(outdir, { recursive: true });
  copyFileSync(wasm, join(outdir, "xtmd.wasm"));
  const { Compiler } = await import("@extended-mark/wasm");
  const compiler = await Compiler.load(pathToFileURL(wasm));
  const ir = (name) => {
    const made = compiler.build(`${name}.xtmd`, readFileSync(join(here, "pages", `${name}.xtmd`), "utf8"));
    if (!made.ir) throw new Error(`pages/${name}.xtmd doesn't compile: ${JSON.stringify(made.diagnostics)}`);
    return made.ir;
  };

  const work = mkdtempSync(join(tmpdir(), "xtmd-site-"));
  try {
    const { build: engine } = await import("@extended-mark/react/engine");
    const { drawn } = await import("@extended-mark/mui");
    const { files } = await engine({ version: 1, documents: [{ name: "coffee", ir: ir("coffee").ir }] }, { components: drawn });
    for (const f of files) {
      mkdirSync(dirname(join(work, f.path)), { recursive: true });
      writeFileSync(join(work, f.path), f.text);
    }
    const shared = {
      absWorkingDir: here,
      bundle: true,
      format: "esm",
      target: "es2022",
      jsx: "automatic",
      logLevel: "warning",
      loader: { ".xtmd": "text", ".ttf": "file", ".woff2": "file" },
      assetNames: "[name]-[hash]",
      define: { "process.env.NODE_ENV": '"production"' },
      alias: { "#coffee": join(work, "coffee.js") },
      plugins: [one],
    };
    const browser = { ...shared, outdir, platform: "browser", minify, sourcemap, legalComments: "linked" };
    const [{ metafile }] = await Promise.all([
      build({
        ...browser,
        entryPoints: Object.fromEntries([...NAMES.map((n) => [n, join(here, `src/pages/${n}.tsx`)]), ["fonts", join(here, "src/pages/fonts.css")]]),
        splitting: true,
        chunkNames: "shared-[hash]",
        metafile: true,
      }),
      // a module: Monaco starts it from a small blob that imports this URL
      build({ ...browser, entryPoints: { "editor.worker": "monaco-editor/editor/editor.worker.js" } }),
      build({ ...browser, entryPoints: { "compiler.worker": join(here, "src/compiler.worker.ts") } }),
      build({
        ...shared,
        platform: "node",
        outfile: join(work, "ahead.mjs"),
        entryPoints: [join(here, "src/pages/ahead.tsx")],
        banner: { js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);' },
      }),
    ]);
    await writePages(outdir, metafile, await import(pathToFileURL(join(work, "ahead.mjs"))), ir);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

/** The files a page's script brings with it at once: itself, and what is shared. */
function scripts(metafile, name) {
  const all = new Set();
  const add = (f) => {
    if (all.has(f)) return;
    all.add(f);
    for (const i of metafile.outputs[f].imports) if (i.kind === "import-statement" && !i.external) add(i.path);
  };
  add(`dist/${name}.js`);
  return [...all].map((f) => f.slice("dist/".length));
}

async function writePages(outdir, metafile, ahead, ir) {
  const icon = `data:image/svg+xml,${encodeURIComponent(readFileSync(join(here, "src/site/icon.svg"), "utf8"))}`;
  const css = readdirSync(outdir).filter((f) => f.endsWith(".css"));
  const page = (name, { html = "", styles = "", given } = {}) => {
    const { title, about } = PAGES[name];
    const [own, ...more] = scripts(metafile, name);
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${title}</title>
<meta name="description" content="${about}">
<link rel="icon" href="${icon}">
<link rel="stylesheet" href="/fonts.css">
${css.includes(`${name}.css`) ? `<link rel="stylesheet" href="/${name}.css">\n` : ""}${more.map((f) => `<link rel="modulepreload" href="/${f}">\n`).join("")}<script type="module" src="/${own}"></script>
${styles}
</head>
<body>
${ahead.scheme}
<div id="app">${html}</div>
${given === undefined ? "" : `<script type="application/json" id="given">${JSON.stringify(given).replaceAll("<", "\\u003c")}</script>\n`}</body>
</html>
`;
  };
  const write = (name, how) => writeFileSync(join(outdir, `${name}.html`), page(name, how));

  const dinner = ir("home");
  write("home", { ...ahead.home(dinner), given: dinner });

  const kb = (n) => `${(n / 1000).toFixed(0)} kB`;
  const script = scripts(metafile, "built").reduce((n, f) => n + gzipSync(readFileSync(join(outdir, f))).length, 0);
  const facts = [
    ["Compiler", "none"],
    ["Compiled page (IR)", "none"],
    ["Script, zipped", kb(script)],
  ];
  write("built", { ...ahead.built(facts), given: facts });

  writeFileSync(join(outdir, "basket.ir.json"), JSON.stringify(ir("basket")));
  for (const name of ["playground", "live", "embedded", "chat"]) write(name);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await buildBundle({ minify: !process.argv.includes("--dev") });
  process.stderr.write(`built dist/: ${NAMES.join(", ")}, the two workers, xtmd.wasm and the fonts\n`);
}
