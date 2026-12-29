// How well an agent writes Extended Mark: each request of requests.json is given to a fresh agent, and what it
// wrote is compiled, read, used and measured. README.md says how to run it.
//
//   node tools/score/score.mjs prepare <folder>          a folder for each request, with what an author has today
//   node tools/score/score.mjs report <folder> <name>    results/<name>.json, and the numbers in words

import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "../..");
export const requests = JSON.parse(readFileSync(join(here, "requests.json"), "utf8"));

/** What an agent is asked, word for word the same but for the request. */
export const brief = (ask) => `Write a page in Extended Mark (xtmd) and save it as page.xtmd in this folder.

The request:

${ask}

- The command is ./xtmd in this folder (\`./xtmd --help\`). README.md and docs/ are what there is to read about the language.
- Check it with \`./xtmd check page.xtmd\` and correct it until it has no errors, or until you have checked it 12 times.
- The page has to look tidy on a phone and on a desktop. Use what xtmd comes with: no packs, no HTML.
- Use nothing outside this folder: no other files on this machine, no web, no other agents.
- When you are done, answer with one line: done, or what you couldn't do.
`;

/** Folders for the agents. Every run of ./xtmd keeps a copy of page.xtmd in <folder>/tries, where the agent isn't sent. */
export function prepare(into, { xtmd, version }) {
  const root = resolve(into);
  if (existsSync(join(root, "asked"))) throw new Error(`${root} has a run in it already`);
  for (const { id, ask } of requests) {
    const dir = join(root, "asked", id);
    const tries = join(root, "tries", id);
    mkdirSync(dir, { recursive: true });
    mkdirSync(tries, { recursive: true });
    // the docs as they were released, not as they are on this branch
    execFileSync("sh", ["-c", `git -C "$1" archive "v$2" README.md docs | tar -x -C "$3"`, "sh", repo, version, dir]);
    writeFileSync(join(dir, "request.md"), brief(ask));
    writeFileSync(join(dir, "xtmd"), `#!/bin/sh
# keeps the page as it is now, then runs xtmd
if [ -f "${dir}/page.xtmd" ]; then
  n=$(ls "${tries}" | wc -l)
  cp "${dir}/page.xtmd" "${tries}/$(printf %03d "$n").xtmd"
fi
exec "${xtmd}" "$@"
`);
    chmodSync(join(dir, "xtmd"), 0o755);
  }
  writeFileSync(join(root, "about.json"), JSON.stringify({ xtmd, version }));
  return root;
}

/** The errors of a page, as xtmd check says them. */
function errors(xtmd, file) {
  let out;
  try {
    out = execFileSync(xtmd, ["check", file, "--format", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch (e) {
    if (e.status !== 1) throw e;
    out = e.stdout;
  }
  return out.split("\n").filter(Boolean).map((l) => JSON.parse(l)).filter((d) => d.type === "diagnostic" && d.severity === "error")
    .map(({ code, message, fix }) => ({ code, message, fix }));
}

/** The versions of a page an agent tried, one after another without repeats, each with its errors. */
export function tries(files, read, check) {
  const out = [];
  let last;
  for (const f of files) {
    const text = read(f);
    if (text === last) continue;
    last = text;
    out.push(check(f));
  }
  return out;
}

export const plain = (s) => s.replace(/\s+/g, " ").toLowerCase();

const HAS = {
  button: "button",
  slider: "input[type=range], [role=slider]",
  field: "input:not([type=range]):not([type=checkbox]):not([type=radio]), textarea",
};

/** What the page doesn't do of what was asked, in words. */
async function lacks(page, xtmd, request) {
  const out = [];
  const shown = async () => plain(`${await page.locator("#app").innerText()}\n${(await page.locator("#app input, #app textarea").evaluateAll((all) => all.map((e) => e.value))).join("\n")}`);
  // what is there from the start may also be said by the page's Markdown, which is what a reader without a screen gets
  const start = `${await shown()} ${plain(await xtmd(page, "markdown"))}`;
  for (const s of request.says ?? []) if (!start.includes(plain(s))) out.push(`doesn't say "${s}"`);
  for (const [what, n] of Object.entries(request.has ?? {})) {
    const m = await page.locator(`#app :is(${HAS[what]})`).count();
    if (m < n) out.push(`has ${m} of ${n} ${what}s`);
  }
  // generous, so that a busy machine doesn't look like a page that fails
  const wait = { timeout: 10_000 };
  const role = (roles, name) => roles.map((r) => page.getByRole(r, { name })).reduce((a, b) => a.or(b)).first();
  const comes = async (text, there) => {
    for (const end = Date.now() + 3000; Date.now() < end; await page.waitForTimeout(50)) if ((await shown()).includes(plain(text)) === there) return true;
    return false;
  };
  for (const [verb, name, value] of request.does ?? []) {
    try {
      if (verb === "press") await role(["button", "tab", "option", "radio", "checkbox", "switch"], name).click(wait);
      else if (verb === "tick") await role(["checkbox", "switch"], name).click(wait);
      else if (verb === "fill") await page.getByLabel(name).first().fill(value, wait);
      else if (verb === "slide") await page.getByRole("slider", { name }).first().evaluate((el, v) => {
        el.value = v;
        for (const e of ["input", "change"]) el.dispatchEvent(new Event(e, { bubbles: true }));
      }, String(value), wait);
      else if (!await comes(name, verb === "says")) out.push(verb === "says" ? `doesn't come to say "${name}"` : `still says "${name}"`);
    } catch {
      out.push(`can't ${verb} "${name}"`);
      break;
    }
  }
  return out;
}

const WIDTHS = [320, 360, 480, 600, 768, 1024, 1280];

/** What a host says of a window this wide, as the playground does. */
const said = (px) => (px < 600 ? "NARROW" : px < 1000 ? "MEDIUM" : "WIDE");

/** The numbers of a run. */
export function sum(results) {
  const n = results.length;
  const count = (f) => results.filter(f).length;
  const codes = (pick) => {
    const all = {};
    for (const r of results) for (const c of new Set(pick(r))) all[c] = (all[c] ?? 0) + 1;
    return Object.fromEntries(Object.entries(all).sort(([a, x], [b, y]) => y - x || a.localeCompare(b)));
  };
  const clean = results.filter((r) => r.cleanAt !== null).map((r) => r.cleanAt).sort((a, b) => a - b);
  return {
    requests: n,
    firstTime: count((r) => r.cleanAt === 1),
    inTheEnd: count((r) => r.compiles),
    doesWhatWasAsked: count((r) => r.compiles && r.lacks.length === 0),
    tidy: count((r) => r.compiles && r.broken.length === 0),
    allRight: count((r) => r.compiles && r.lacks.length === 0 && r.broken.length === 0),
    triesToClean: clean.length === 0 ? null : clean[Math.floor((clean.length - 1) / 2)],
    // in how many pages each error came up: at the first try, and at any
    firstErrors: codes((r) => r.firstCodes),
    errors: codes((r) => r.codes),
  };
}

async function report(folder, name) {
  const root = resolve(folder);
  const { xtmd, version } = JSON.parse(readFileSync(join(root, "about.json"), "utf8"));
  const dom = await import(join(repo, "renderers/dom/test/browser.mjs"));
  const { broken } = await import(join(repo, "renderers/dom/test/layout.mjs"));
  const browser = await dom.launch();
  mkdirSync(join(root, "seen"), { recursive: true });
  const one = async (request) => {
    const dir = join(root, "tries", request.id);
    const page = join(root, "asked", request.id, "page.xtmd");
    const written = existsSync(page);
    // the page as it was left counts as a try too: it may have changed after the last check
    const files = [...readdirSync(dir).sort().map((f) => join(dir, f)), ...(written ? [page] : [])];
    const all = tries(files, (f) => readFileSync(f, "utf8"), (f) => errors(xtmd, f));
    const at = all.findIndex((e) => e.length === 0);
    const r = {
      id: request.id, tries: all.length, cleanAt: at < 0 ? null : at + 1, compiles: written && all.at(-1).length === 0,
      firstCodes: [...new Set((all[0] ?? []).map((e) => e.code))], codes: [...new Set(all.flat().map((e) => e.code))], lacks: [], broken: [],
      messages: [...new Set(all.flat().map((e) => `${e.code}: ${e.message}`))],
    };
    if (!r.compiles) return r;
    const ir = dom.ir(readFileSync(page, "utf8"));
    const p = await dom.open(browser, ir, { page: { width: said(WIDTHS[0]) }, context: { viewport: { width: WIDTHS[0], height: 900 } } });
    await p.addStyleTag({ content: "body { width: auto !important; max-width: 1040px; margin: 0 auto !important; box-sizing: border-box; }" });
    for (const width of WIDTHS) {
      // as a host does when its window changes
      await p.setViewportSize({ width, height: 900 });
      await p.evaluate((w) => {
        window.mounted.page.setPage({ width: w });
        return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
      }, said(width));
      r.broken.push(...(await broken(p)).map((b) => `at ${width}: ${b}`));
      if ([360, 1280].includes(width)) await p.screenshot({ path: join(root, "seen", `${request.id}-${width}.png`), fullPage: true });
    }
    r.lacks = await lacks(p, dom.xtmd, request);
    if (p.errors.length > 0) r.lacks.push(`fails: ${p.errors[0]}`);
    await p.close();
    return r;
  };
  const results = [];
  const queue = [...requests];
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let q = queue.shift(); q !== undefined; q = queue.shift()) results.push(await one(q));
  }));
  await browser.close();
  results.sort((a, b) => requests.findIndex((q) => q.id === a.id) - requests.findIndex((q) => q.id === b.id));
  const numbers = sum(results);
  mkdirSync(join(here, "results"), { recursive: true });
  writeFileSync(join(here, "results", `${name}.json`), `${JSON.stringify({ xtmd: version, ...numbers, results }, null, 2)}\n`);
  console.log(JSON.stringify(numbers, null, 2));
  for (const r of results) console.log(`${r.id}: clean at ${r.cleanAt ?? "never"} of ${r.tries}${r.lacks.length ? `; ${r.lacks.join(", ")}` : ""}${r.broken.length ? `; ${r.broken.length} broken: ${r.broken[0]}` : ""}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command, folder, name] = process.argv.slice(2);
  if (command === "prepare" && folder) {
    const xtmd = resolve(process.env.XTMD ?? join(repo, "compiler/target/release/xtmd"));
    const version = execFileSync(xtmd, ["--version"], { encoding: "utf8" }).match(/\d+\.\d+\.\d+/)[0];
    console.log(prepare(folder, { xtmd, version }));
  } else if (command === "report" && folder && name) await report(folder, name);
  else {
    console.error("usage: node tools/score/score.mjs prepare <folder> | report <folder> <name>");
    process.exitCode = 2;
  }
}
