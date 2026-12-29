// The docs (docs/**/*.xtmd) as pages of the site: which there are, in the order they are read, and where their links lead.

import { readFileSync } from "node:fs";
import { dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const SOURCE = "https://github.com/extended-mark/extended-mark";

/** Each doc: its file in docs/, its page (/docs/<slug>, or /docs itself), and its name in the menu. */
export const DOCS = [
  { file: "README", slug: "index", name: "All docs", group: "Start here" },
  { file: "guides/start", slug: "start", name: "Get started", group: "Start here" },
  { file: "specs/01-overview", slug: "overview", name: "Overview", group: "The language" },
  { file: "specs/02-values-and-types", slug: "values-and-types", name: "Values and types", group: "The language" },
  { file: "specs/03-widgets", slug: "widgets", name: "Widgets", group: "The language" },
  { file: "specs/04-interfaces", slug: "interfaces", name: "Interfaces", group: "The language" },
  { file: "specs/05-standard-library", slug: "standard-library", name: "Standard library", group: "The language" },
  { file: "specs/06-hosts-packs-implementers", slug: "hosts-packs-implementers", name: "Hosts and packs", group: "The language" },
  { file: "specs/07-examples", slug: "examples", name: "Examples", group: "The language" },
  { file: "specs/08-open-questions", slug: "open-questions", name: "Open questions", group: "The language" },
  { file: "specs/09-grammar", slug: "grammar", name: "Grammar", group: "The language" },
  { file: "guides/host", slug: "host", name: "Writing a host", group: "Guides" },
  { file: "guides/runtime", slug: "runtime", name: "Writing a runtime", group: "Guides" },
  { file: "guides/engine", slug: "engine", name: "Writing an engine", group: "Guides" },
  { file: "guides/migration", slug: "migration", name: "Moving to a new release", group: "Guides" },
];

export const pathOf = (slug) => (slug === "index" ? "/docs" : `/docs/${slug}`);

const textOf = (doc) => readFileSync(join(repo, "docs", `${doc.file}.xtmd`), "utf8");

/** Whether something in a doc can be pressed: its own widgets keep a variable. Any other doc needs no script. */
export function isLive(doc) {
  const [code, prose] = textOf(doc).split("\n@@@\n", 2);
  return prose !== undefined && /^\s+mut /m.test(code) && !code.includes("```");
}

/**
 * A doc's source with its links leading where a reader of the site goes: another doc is its page here, and any other file
 * of the repository is that file on GitHub. In the source each is a path to a file, which is right on GitHub.
 */
export function sourceOf(doc, base = "") {
  const from = join(repo, "docs", `${doc.file}.xtmd`);
  let fence = "";
  return textOf(doc)
    .split("\n")
    .map((line) => {
      const ticks = /^`{3,}/.exec(line)?.[0] ?? "";
      if (ticks && !fence) {
        fence = ticks;
        return line;
      }
      if (fence) {
        if (line === fence) fence = "";
        return line;
      }
      return line.replace(/\]\(([^)\s#]+)(#[^)\s]*)?\)/g, (all, to, at = "") => {
        // a path as the docs write it, and no `](url)` that shows how a link looks. That the file is there is tools/docs' to test
        if (!/^\.\.?\//.test(to) && !/^[\w./-]+\.md$/.test(to)) return all;
        const file = resolve(dirname(from), to);
        const other = DOCS.find((d) => join(repo, "docs", `${d.file}.md`) === file);
        return `](${other ? base + pathOf(other.slug) : `${SOURCE}/${extname(file) ? "blob" : "tree"}/main/${relative(repo, file)}`}${at})`;
      });
    })
    .join("\n");
}
