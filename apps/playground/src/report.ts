// A failure in a reader's browser is the team's to hear about.

export function report(kind: string, message: string, source?: string): void {
  console.error(`[site] ${kind}: ${message}`);
  // of a page's text, only how long it was
  const bytes = source === undefined ? undefined : new TextEncoder().encode(source).length;
  void fetch("/api/report", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind, message, bytes, agent: navigator.userAgent }) }).catch(() => {});
}
