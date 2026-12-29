// Text as it is written, in the editor's colours.

import { Box, type SxProps, type Theme } from "@mui/material";
import { codeHtml, proseLines } from "../highlight.js";
import { DARK, LIGHT } from "../themes.js";
import { MONO } from "./theme.js";

const rules = ({ tok, muted, faint }: typeof LIGHT) => ({
  "& .tok-keyword": { color: tok.keyword, fontWeight: 600 },
  "& .tok-string, & .tok-md-code": { color: tok.string },
  "& .tok-number": { color: tok.number },
  "& .tok-comment, & .tok-doc": { color: tok.comment },
  "& .tok-call, & .tok-fn, & .tok-md-link": { color: tok.call },
  "& .tok-state, & .tok-hole": { color: tok.state },
  "& .tok-case": { color: tok.case },
  "& .tok-divider": { color: faint },
  "& .tok-md-heading, & .tok-md-strong": { fontWeight: 700 },
  "& .tok-md-mark": { color: muted },
});

/** The colours of code, wherever `highlight.ts` marked it. */
export const colours = (t: Theme) => ({ ...rules(LIGHT), ...t.applyStyles("dark", rules(DARK)) });

/** An Extended Mark document's text: code above its `@@@` line, Markdown below it. */
function documentHtml(text: string): string {
  const at = text.indexOf("\n@@@\n");
  if (at < 0) return proseLines(text.split("\n")).join("\n");
  return `${codeHtml(text.slice(0, at))}\n<span class="tok-divider">@@@</span>\n${proseLines(text.slice(at + 5).split("\n")).join("\n")}`;
}

export function Code({ text, document = false, label, sx }: { text: string; document?: boolean; label: string; sx?: SxProps<Theme> }) {
  return (
    <Box
      component="pre"
      role="region"
      aria-label={label}
      tabIndex={0}
      sx={[{ m: 0, overflow: "auto", fontFamily: MONO, fontSize: "0.84375rem", lineHeight: 1.65, tabSize: 4 }, colours, ...(Array.isArray(sx) ? sx : [sx])]}
      dangerouslySetInnerHTML={{ __html: document ? documentHtml(text) : codeHtml(text) }}
    />
  );
}
