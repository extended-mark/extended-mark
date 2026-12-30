// The pages written as HTML when the site is built (build.mjs runs this in Node): each with the styles it uses.

import createCache from "@emotion/cache";
import { CacheProvider } from "@emotion/react";
import createEmotionServer from "@emotion/server/create-instance";
import { renderToString } from "react-dom/server";
import type { ReactNode } from "react";
import docs from "#docs";
import notes from "#notes";
import { Built } from "../site/built.js";
import { Demos, type Example } from "../site/demos.js";
import { Article, Docs, type DocGiven } from "../site/docs.js";
import { Downloads, type Release } from "../site/downloads.js";
import { Home, type Given } from "../site/home.js";

function written(page: ReactNode, cache = createCache({ key: "css" })): { html: string; styles: string } {
  const { extractCriticalToChunks, constructStyleTagsFromChunks } = createEmotionServer(cache);
  const html = renderToString(<CacheProvider value={cache}>{page}</CacheProvider>);
  return { html, styles: constructStyleTagsFromChunks(extractCriticalToChunks(html)) };
}

export const home = (given: Given) => written(<Home {...given} />);
export const built = (facts: [string, string][]) => written(<Built facts={facts} />);
export const demos = (all: Example[]) => written(<Demos all={all} />);

/** The downloads, with each release's note drawn as a document is. */
export function download(all: Release[]) {
  const cache = createCache({ key: "css" });
  const drawn = all.map(({ version }) =>
    renderToString(
      <CacheProvider value={cache}>
        <Article Doc={notes[version]} />
      </CacheProvider>,
      { identifierPrefix: `v${version}` },
    ),
  );
  return written(<Downloads all={all} notes={drawn} />, cache);
}

const SIGNS: Record<string, string> = { "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#x27;": "'", "&amp;": "&" };
const plain = (html: string) => html.replace(/<[^>]*>/g, "").replace(/&(lt|gt|quot|#x27|amp);/g, (s) => SIGNS[s]);

/** A doc's page, its headings named as GitHub names them, so that a link into one leads to the same place in both. */
export function doc(page: Omit<DocGiven, "heads">): { html: string; styles: string; given: DocGiven } {
  const cache = createCache({ key: "css" });
  const found: { level: string; id: string; words: string }[] = [];
  const seen = new Map<string, number>();
  const article = renderToString(
    <CacheProvider value={cache}>
      <Article Doc={docs[page.slug]} />
    </CacheProvider>,
    { identifierPrefix: "doc" },
  );
  const html = article.replace(/<h([1-6])( [^>]*data-part="heading"[^>]*)>(.*?)<\/h\1>/gs, (_, level: string, rest: string, inside: string) => {
    const words = plain(inside).trim();
    const name = words.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").replace(/\s/g, "-");
    const n = seen.get(name) ?? 0;
    seen.set(name, n + 1);
    const id = n ? `${name}-${n}` : name;
    if (level !== "1") found.push({ level, id, words });
    return `<h${level} id="${id}"${rest}>${inside}</h${level}>`;
  });
  // the parts of the doc: its highest headings under the title, which in some docs are the third level
  const top = found.map((h) => h.level).sort()[0];
  const given = { ...page, heads: found.filter((h) => h.level === top).map(({ id, words }) => ({ id, words })) };
  return { ...written(<Docs {...given} html={html} />, cache), given };
}
