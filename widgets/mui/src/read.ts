// What a widget's inputs say, for Material UI's props.

import { inner, kase, tokenVar } from "@extended-mark/widgets";
import type { Input } from "@extended-mark/runtime";

/** A token as CSS: its custom property on the page, which `Material` gives the theme's own value. */
export function tokenOf(v: Input | undefined): string | undefined {
  const t = inner(v);
  if (!t || !("token" in t)) return undefined;
  const dot = t.token.lastIndexOf(".");
  return `var(${tokenVar(t.token.slice(0, dot), t.token.slice(dot + 1))})`;
}

const ALIGN: Record<string, "left" | "center" | "right" | "justify"> = { CENTER: "center", END: "right", STRETCH: "justify" };

export function alignOf(v: Input | undefined): "left" | "center" | "right" | "justify" | undefined {
  return ALIGN[kase(v) ?? ""];
}
