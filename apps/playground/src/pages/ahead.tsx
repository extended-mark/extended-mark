// The pages written as HTML when the site is built (build.mjs runs this in Node): each with the styles it uses.

import createCache from "@emotion/cache";
import { CacheProvider } from "@emotion/react";
import createEmotionServer from "@emotion/server/create-instance";
import { renderToString } from "react-dom/server";
import type { ReactNode } from "react";
import { Built } from "../site/built.js";
import { Home, type Given } from "../site/home.js";

function written(page: ReactNode): { html: string; styles: string } {
  const cache = createCache({ key: "css" });
  const { extractCriticalToChunks, constructStyleTagsFromChunks } = createEmotionServer(cache);
  const html = renderToString(<CacheProvider value={cache}>{page}</CacheProvider>);
  return { html, styles: constructStyleTagsFromChunks(extractCriticalToChunks(html)) };
}

export const home = (given: Given) => written(<Home {...given} />);
export const built = (facts: [string, string][]) => written(<Built facts={facts} />);
