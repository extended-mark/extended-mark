// The editor's two themes, light and dark, in the brand's colours (src/site/theme.ts), and the colours of code wherever
// the site shows it (src/site/code.tsx). Monaco draws a weight over 500 as bold.

import type { monaco as Monaco } from "./monaco.js";

interface Palette {
  panel: string;
  gutter: string;
  line: string;
  lineStrong: string;
  faint: string;
  muted: string;
  text: string;
  accent: string;
  /** a hex with its alpha */
  selection: string;
  err: string;
  warn: string;
  tok: Record<"keyword" | "string" | "number" | "comment" | "doc" | "call" | "fn" | "state" | "hole" | "case" | "heading" | "mark", string>;
}

export const LIGHT: Palette = {
  panel: "#ffffff",
  gutter: "#ffffff",
  line: "#dfe4ec",
  lineStrong: "#c2cad6",
  faint: "#6d7789",
  muted: "#535d6e",
  text: "#151b26",
  accent: "#bd3812",
  selection: "#f2542d38",
  err: "#a80f45",
  warn: "#8a5a00",
  tok: {
    keyword: "#bd3812",
    string: "#1d7044",
    number: "#8a5a00",
    comment: "#667082",
    doc: "#5c6677",
    call: "#2a5a9c",
    fn: "#2a5a9c",
    state: "#75359a",
    hole: "#75359a",
    case: "#8a5a00",
    heading: "#151b26",
    mark: "#bd3812",
  },
};

export const DARK: Palette = {
  panel: "#181f2b",
  gutter: "#181f2b",
  line: "#273040",
  lineStrong: "#3b4659",
  faint: "#7f8ba0",
  muted: "#a4afc1",
  text: "#eef2f7",
  accent: "#ff7a59",
  selection: "#ff7a5947",
  err: "#ff8fb0",
  warn: "#f0be5c",
  tok: {
    keyword: "#ff8f73",
    string: "#8bd8a9",
    number: "#f0be5c",
    comment: "#8b97ab",
    doc: "#99a5b8",
    call: "#8fbcff",
    fn: "#8fbcff",
    state: "#d9a6f5",
    hole: "#d9a6f5",
    case: "#f0be5c",
    heading: "#eef2f7",
    mark: "#ff8f73",
  },
};

export const LIGHT_THEME = "xtmd-light";
export const DARK_THEME = "xtmd-dark";

const hex = (c: string) => c.replace("#", "");
/** A colour with an alpha, from a fraction. */
const alpha = (c: string, a: number) => c + Math.round(a * 255).toString(16).padStart(2, "0");

function theme(base: "vs" | "vs-dark", p: Palette): Monaco.editor.IStandaloneThemeData {
  const t = p.tok;
  const rule = (token: string, color: string, fontStyle?: string) => ({ token, foreground: hex(color), ...(fontStyle ? { fontStyle } : {}) });
  return {
    base,
    // nothing from Monaco's own themes: every token below is coloured as the playground colours it
    inherit: false,
    rules: [
      rule("", p.text),
      rule("identifier", p.text),
      rule("type", p.text),
      rule("delimiter", p.text),
      rule("operator", p.text),
      rule("keyword", t.keyword, "bold"),
      rule("state", t.state, "bold"),
      rule("call", t.call, "bold"),
      rule("function", t.fn),
      rule("string", t.string),
      rule("hole", t.hole),
      rule("number", t.number),
      rule("comment", t.comment, "italic"),
      rule("comment.doc", t.doc, "italic"),
      rule("case", t.case),
      rule("divider", p.accent, "bold"),
      rule("heading", t.heading, "bold"),
      rule("strong", p.text, "bold"),
      rule("emphasis", p.text, "italic"),
      rule("code", t.string),
      rule("link", t.call),
      rule("list", t.mark, "bold"),
    ],
    colors: {
      "editor.background": p.panel,
      "editor.foreground": p.text,
      // the gutter's own colour is drawn by style.css, up to its border, so the gap before the
      // text has the editor's background as it did
      "editorGutter.background": p.panel,
      "editorLineNumber.foreground": p.faint,
      "editorLineNumber.activeForeground": p.faint,
      "editor.lineHighlightBackground": alpha(p.accent, 0.07),
      "editor.lineHighlightBorder": "#00000000",
      "editorCursor.foreground": p.text,
      "editor.selectionBackground": p.selection,
      "editor.inactiveSelectionBackground": alpha(p.accent, 0.12),
      "editor.selectionHighlightBackground": "#00000000",
      "editorError.foreground": p.err,
      "editorWarning.foreground": p.warn,
      // brackets are text, as they were: no pair colours even if colourising comes back on
      ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((k) => [`editorBracketHighlight.foreground${k}`, p.text])),
      "editorBracketHighlight.unexpectedBracket.foreground": p.text,
      "editorBracketMatch.background": alpha(p.accent, 0.14),
      "editorBracketMatch.border": alpha(p.accent, 0.45),
      "editor.findMatchBackground": alpha(p.accent, 0.3),
      "editor.findMatchHighlightBackground": alpha(p.accent, 0.15),
      "editorWidget.background": p.panel,
      "editorWidget.foreground": p.text,
      "editorWidget.border": p.lineStrong,
      "editorHoverWidget.background": p.panel,
      "editorHoverWidget.foreground": p.text,
      "editorHoverWidget.border": p.lineStrong,
      "input.background": p.panel,
      "input.foreground": p.text,
      "input.border": p.lineStrong,
      "focusBorder": p.accent,
      "scrollbarSlider.background": alpha(p.muted, 0.18),
      "scrollbarSlider.hoverBackground": alpha(p.muted, 0.3),
      "scrollbarSlider.activeBackground": alpha(p.muted, 0.42),
      "scrollbar.shadow": "#00000000",
    },
  };
}

export function defineThemes(monaco: typeof Monaco): void {
  monaco.editor.defineTheme(LIGHT_THEME, theme("vs", LIGHT));
  monaco.editor.defineTheme(DARK_THEME, theme("vs-dark", DARK));
}

export function themeFor(dark: boolean): string {
  return dark ? DARK_THEME : LIGHT_THEME;
}
