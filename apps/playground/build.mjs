// Bundles the site into dist/: a script for each page (src/pages/), and what they share; the fonts; the playground's
// Monaco with its web worker, editor.worker.js (src/monaco.ts finds it through MonacoEnvironment.getWorkerUrl); and the
// compiler: compiler.worker.js, which runs xtmd.wasm (@extended-mark/wasm's, copied beside it).
// Then the pages' HTML. Home, /built, /demos, /download and the docs are whole in it, drawn here by src/pages/ahead.tsx; their
// documents (pages/coffee.xtmd, examples/, docs/) are the components the React engine makes of them. The others are drawn
// in the browser.
// `npm run build` runs it; the server runs it at startup when dist/ isn't built.
// `node build.mjs --dev` leaves the code readable and writes source maps.

import { build } from "esbuild";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { releases } from "./releases.mjs";
import { DOCS, isLive, pathOf, sourceOf } from "./docs.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const NAMES = ["home", "playground", "live", "built", "embedded", "demos", "docs", "download"];

// One copy of each: the packages of ours are linked from their own folders, which may have others. Found from here, by
// each package's own exports, wherever it is asked for.
const one = {
  name: "one copy",
  setup(b) {
    b.onResolve({ filter: /^(react|react-dom|@mui\/|@emotion\/)/ }, (a) => (a.pluginData === one || !/^(react|react-dom|@mui\/[^/]+|@emotion\/[^/]+)(\/|$)/.test(a.path) ? undefined : b.resolve(a.path, { kind: a.kind, resolveDir: here, pluginData: one })));
  },
};

// `file?text`: a source file as the text it is, for the page that shows it.
const asText = {
  name: "as text",
  setup(b) {
    b.onResolve({ filter: /[?]text$/ }, (a) => ({ path: join(a.resolveDir, a.path.slice(0, -"?text".length)), namespace: "text" }));
    b.onLoad({ filter: /^/, namespace: "text" }, (a) => ({ contents: readFileSync(a.path, "utf8"), loader: "text" }));
  },
};

// The stylesheet of shadcn/ui's components (src/site/shadcn): Tailwind, asked for the classes that are written there.
// Tailwind's own reset would reach the whole page: src/site/shadcn/theme.css holds the part the components need.
const shadcn = {
  name: "shadcn",
  setup(b) {
    const dir = join(here, "src/site/shadcn");
    b.onResolve({ filter: /^#shadcn[.]css$/ }, () => ({ path: "shadcn.css", namespace: "shadcn", sideEffects: true }));
    b.onLoad({ filter: /^/, namespace: "shadcn" }, async () => {
      const { compile } = await import("tailwindcss");
      const written = readdirSync(dir, { recursive: true }).filter((f) => f.endsWith(".tsx")).map((f) => readFileSync(join(dir, f), "utf8")).join("\n");
      const base = readFileSync(createRequire(import.meta.url).resolve("tailwindcss/theme.css"), "utf8");
      const { build: css } = await compile(`${base}\n${readFileSync(join(dir, "theme.css"), "utf8")}\n@tailwind utilities;`);
      return { contents: css([...new Set(written.split(/[\s"'`]+/))]), loader: "css", resolveDir: here };
    });
  },
};

const PAGES = {
  home: { title: "Extended Mark: one document, any component library", about: "Extended Mark turns a Markdown document with typed widgets into a page. It lays the page out and checks it; the component library is yours." },
  playground: { title: "Playground · Extended Mark", about: "Edit an Extended Mark page and see it drawn, with its Markdown, its problems and its $state, live." },
  live: { title: "Live · Extended Mark", about: "An Extended Mark page compiled in the browser as its text is typed." },
  built: { title: "Built ahead · Extended Mark", about: "An Extended Mark page turned into HTML before anybody opens it." },
  demos: { title: "Demos · Extended Mark", about: "Extended Mark pages that work: typed live, ready made, inside a React app, and five to try." },
  download: { title: "Download · Extended Mark", about: "Extended Mark's command, its VS Code extension and its packages, and every release with its files and its notes." },
  embedded: { title: "In an app · Extended Mark", about: "An Extended Mark page as part of a React app, which holds its state and hears what it calls." },
};

export async function buildBundle({ minify = true, sourcemap = !minify, outdir = join(here, "dist"), base = "", server = true } = {}) {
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
  const compiled = (path, text, packs) => {
    const made = compiler.build(path, text, packs);
    if (!made.ir) throw new Error(`${path} doesn't compile: ${JSON.stringify(made.diagnostics)}`);
    return made.ir;
  };
  const ir = (name) => compiled(`pages/${name}.xtmd`, readFileSync(join(here, "pages", `${name}.xtmd`), "utf8"));
  const examples = JSON.parse(readFileSync(join(here, "examples/index.json"), "utf8"));
  const versions = releases();
  const documents = [
    { name: "coffee", ir: ir("coffee").ir },
    ...examples.map((e) => ({ name: `demo-${e.id}`, ir: compiled(`examples/${e.file}`, readFileSync(join(here, "examples", e.file), "utf8")).ir })),
    ...DOCS.map((d) => ({ name: `doc-${d.slug}`, ir: compiled(`docs/${d.file}.xtmd`, sourceOf(d, base)).ir })),
    ...versions.map((r) => ({ name: `note-${r.version}`, ir: compiled(`notes/${r.version}.xtmd`, r.text).ir })),
  ];

  const work = mkdtempSync(join(tmpdir(), "xtmd-site-"));
  try {
    const { build: engine } = await import("@extended-mark/react/engine");
    const { drawn } = await import("@extended-mark/mui");
    const { files } = await engine({ version: 1, documents }, { components: drawn });
    for (const f of files) {
      mkdirSync(dirname(join(work, f.path)), { recursive: true });
      writeFileSync(join(work, f.path), f.text);
    }
    // the docs and the examples, each by its name; the browser asks for a doc only if something in it can be pressed
    const named = (all) => `${all.map(([, file], k) => `import a${k} from "./${file}.js";`).join("\n")}\nexport default { ${all.map(([id], k) => `${JSON.stringify(id)}: a${k}`).join(", ")} };\n`;
    writeFileSync(join(work, "docs.js"), named(DOCS.map((d) => [d.slug, `doc-${d.slug}`])));
    writeFileSync(join(work, "demos.js"), named(examples.map((e) => [e.id, `demo-${e.id}`])));
    writeFileSync(join(work, "notes.js"), named(versions.map((r) => [r.version, `note-${r.version}`])));
    writeFileSync(join(work, "docs-live.js"), `export default { ${DOCS.filter(isLive).map((d) => `${JSON.stringify(d.slug)}: () => import("./doc-${d.slug}.js")`).join(", ")} };\n`);
    const shared = {
      absWorkingDir: here,
      bundle: true,
      format: "esm",
      target: "es2022",
      jsx: "automatic",
      logLevel: "warning",
      loader: { ".xtmd": "text", ".xtmdpack": "text", ".ttf": "file", ".woff2": "file" },
      assetNames: "[name]-[hash]",
      // the folder of the address the site stands in, and whether our server is behind it (pages.mjs)
      define: { "process.env.NODE_ENV": '"production"', SITE_BASE: JSON.stringify(base), SITE_SERVER: String(server), XTMD_VERSION: JSON.stringify(JSON.parse(readFileSync(join(dirname(wasm), "package.json"), "utf8")).version) },
      alias: { "#coffee": join(work, "coffee.js"), "#docs/live": join(work, "docs-live.js"), "#docs": join(work, "docs.js"), "#demos": join(work, "demos.js"), "#notes": join(work, "notes.js") },
      plugins: [one, shadcn, asText],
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
    await writePages(outdir, base, metafile, await import(pathToFileURL(join(work, "ahead.mjs"))), ir, (path, text) => compiler.build(path, text), examples, versions);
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
  add(Object.keys(metafile.outputs).find((f) => basename(f) === `${name}.js`));
  return [...all].map((f) => basename(f));
}

/** The pages of pages/broken/, each with what the compiler says of it. Each is one line from right: `fix`, in place
 * of the line the error is on, or of `fixes`. */
function broken(compile) {
  const dir = join(here, "pages/broken");
  return JSON.parse(readFileSync(join(dir, "index.json"), "utf8")).map(({ file, claim, fix, fixes }) => {
    const path = `${file}.xtmd`;
    const text = readFileSync(join(dir, path), "utf8");
    const errors = compile(path, text).diagnostics;
    if (errors.length !== 1) throw new Error(`pages/broken/${path} has ${errors.length} errors, and the page shows one`);
    const [{ line, column, code, message }] = errors;
    const lines = text.split("\n");
    lines[(fixes ?? line) - 1] = fix;
    const now = compile(path, lines.join("\n"));
    if (!now.ir) throw new Error(`pages/broken/${path} doesn't compile once it is put right: ${JSON.stringify(now.diagnostics)}`);
    return { path, claim, text, line, column, code, message };
  });
}

async function writePages(outdir, base, metafile, ahead, ir, compile, examples, versions) {
  const icon = `data:image/svg+xml,${encodeURIComponent(readFileSync(join(here, "src/site/icon.svg"), "utf8"))}`;
  const css = readdirSync(outdir).filter((f) => f.endsWith(".css"));
  const page = (name, { html = "", styles = "", given, says = PAGES[name] } = {}) => {
    const { title, about } = says;
    const [own, ...more] = scripts(metafile, name);
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${title}</title>
<meta name="description" content="${about}">
<link rel="icon" href="${icon}">
<link rel="stylesheet" href="${base}/fonts.css">
${css.includes(`${name}.css`) ? `<link rel="stylesheet" href="${base}/${name}.css">\n` : ""}${more.map((f) => `<link rel="modulepreload" href="${base}/${f}">\n`).join("")}<script type="module" src="${base}/${own}"></script>
${styles}
</head>
<body>
<div id="app">${html}</div>
${given === undefined ? "" : `<script type="application/json" id="given">${JSON.stringify(given).replaceAll("<", "\\u003c")}</script>\n`}</body>
</html>
`;
  };
  const write = (name, how) => writeFileSync(join(outdir, `${name}.html`), page(name, how));

  const given = { ir: ir("home"), party: ir("party"), broken: broken(compile) };
  write("home", { ...ahead.home(given), given });

  const kb = (n) => `${(n / 1000).toFixed(0)} kB`;
  const script = scripts(metafile, "built").reduce((n, f) => n + gzipSync(readFileSync(join(outdir, f))).length, 0);
  const facts = [
    ["Compiler", "none"],
    ["Compiled page (IR)", "none"],
    ["Script, zipped", kb(script)],
  ];
  write("built", { ...ahead.built(facts), given: facts });

  const shown = examples.map(({ id, title, description }) => ({ id, title, description }));
  write("demos", { ...ahead.demos(shown), given: shown });

  const out = versions.map(({ version, date, summary }) => ({ version, date, summary }));
  write("download", { ...ahead.download(out), given: out });

  mkdirSync(join(outdir, "docs"));
  const all = DOCS.map(({ slug, name, group }) => ({ slug, name, group, path: pathOf(slug) }));
  for (const { slug, name } of DOCS) {
    const says = { title: `${slug === "index" ? "Docs" : name} · Extended Mark`, about: `Extended Mark's docs: ${name}.` };
    writeFileSync(join(outdir, "docs", `${slug}.html`), page("docs", { ...ahead.doc({ slug, all }), says }));
  }

  writeFileSync(join(outdir, "basket.ir.json"), JSON.stringify(ir("basket")));
  for (const name of ["playground", "live", "embedded"]) write(name);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await buildBundle({ minify: !process.argv.includes("--dev") });
  process.stderr.write(`built dist/: ${NAMES.join(", ")}, the two workers, xtmd.wasm and the fonts\n`);
}
