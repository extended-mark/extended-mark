// A failure in a reader's browser is the team's to hear about, where our server is behind the site.

import { link } from "./link.js";

declare const SITE_SERVER: boolean;

export function report(kind: string, message: string, source?: string): void {
  console.error(`[site] ${kind}: ${message}`);
  if (!SITE_SERVER) return;
  // of a page's text, only how long it was
  const bytes = source === undefined ? undefined : new TextEncoder().encode(source).length;
  void fetch(link("/api/report"), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind, message, bytes, agent: navigator.userAgent }) }).catch(() => {});
}
