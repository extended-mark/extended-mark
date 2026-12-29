// Text as it is written, in the editor's colours, in the thing it belongs to: a file, or a terminal.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Box, IconButton, Paper, Stack, type SxProps, type Theme } from "@mui/material";
import CheckIcon from "@mui/icons-material/Check";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import { codeHtml, proseLines } from "../highlight.js";
import { LIGHT } from "../themes.js";
import { Mark } from "./shell.js";
import { MONO } from "./theme.js";

const { tok, muted, faint } = LIGHT;
/** The colours of code, wherever `highlight.ts` marked it. */
export const colours = {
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
};

/** An Extended Mark document's text: code above its `@@@` line, Markdown below it. */
function documentHtml(text: string): string {
  const at = text.startsWith("@@@\n") ? 0 : text.indexOf("\n@@@\n") + 1;
  if (!at && !text.startsWith("@@@\n")) return proseLines(text.split("\n")).join("\n");
  return `${at ? `${codeHtml(text.slice(0, at - 1))}\n` : ""}<span class="tok-divider">@@@</span>\n${proseLines(text.slice(at + 4).split("\n")).join("\n")}`;
}

const TEXT = { m: 0, overflow: "auto", fontFamily: MONO, fontSize: "0.84375rem", lineHeight: 1.65, tabSize: 4 } as const;

export function Code({ text, document = false, label, sx }: { text: string; document?: boolean; label: string; sx?: SxProps<Theme> }) {
  return (
    <Box
      component="pre"
      role="region"
      aria-label={label}
      tabIndex={0}
      sx={[TEXT, colours, ...(Array.isArray(sx) ? sx : [sx])]}
      dangerouslySetInnerHTML={{ __html: document ? documentHtml(text) : codeHtml(text) }}
    />
  );
}

function Copy({ text, what }: { text: string; what: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <IconButton
      size="small"
      color="inherit"
      aria-label={copied ? "Copied" : `Copy ${what}`}
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => {
          setCopied(true);
          clearTimeout(timer.current);
          timer.current = window.setTimeout(() => setCopied(false), 1600);
        });
      }}
    >
      {copied ? <CheckIcon sx={{ fontSize: 18 }} /> : <ContentCopyIcon sx={{ fontSize: 18 }} />}
    </IconButton>
  );
}

const KIND: Record<string, { sign: string; colour: string }> = { tsx: { sign: "TS", colour: "#3178c6" }, ts: { sign: "TS", colour: "#3178c6" } };

/** A file: its name, its lines with their numbers, and a way to take it along. `at` marks a line; `writing` is one that
 * is being written, which stays at its end. */
export function File({ name, text, at, writing = false, numbers = true, wrap = false, sx, label }: { name: string; text: string; at?: { line: number; tone: "bad" | "good" }; writing?: boolean; numbers?: boolean; wrap?: boolean; sx?: SxProps<Theme>; label?: string }) {
  const body = useRef<HTMLDivElement>(null);
  const kind = KIND[name.split(".").pop()!];
  const lines = (name.endsWith(".xtmd") ? documentHtml(text) : codeHtml(text)).split("\n");
  if (!writing && lines.at(-1) === "") lines.pop();
  useEffect(() => {
    if (writing && body.current) body.current.scrollTop = body.current.scrollHeight;
  }, [writing, text]);
  const tone = at?.tone === "good" ? "success" : "error";
  return (
    <Paper variant="outlined" data-widget="file" sx={[{ display: "flex", flexDirection: "column", overflow: "hidden", minWidth: 0 }, ...(Array.isArray(sx) ? sx : [sx])]}>
      <Stack direction="row" sx={{ alignItems: "center", gap: 1, pl: 1.75, pr: 0.75, height: 42, flex: "none", borderBottom: 1, borderColor: "divider", bgcolor: "#f6f8fb", color: "text.secondary" }}>
        {kind ? (
          <Box aria-hidden sx={{ bgcolor: kind.colour, color: "#fff", fontSize: 10, fontWeight: 700, borderRadius: 0.5, width: 20, height: 20, display: "grid", placeItems: "center" }}>
            {kind.sign}
          </Box>
        ) : (
          <Box aria-hidden sx={{ display: "flex", borderRadius: 0.6, border: 1, borderColor: "divider" }}>
            <Mark size={20} />
          </Box>
        )}
        <Box component="span" sx={{ fontFamily: MONO, fontSize: "0.8125rem", color: "text.primary", mr: "auto", overflow: "hidden", textOverflow: "ellipsis" }}>
          {name}
        </Box>
        <Copy text={text} what={name} />
      </Stack>
      <Box ref={body} role="region" aria-label={label ?? name} tabIndex={0} sx={[TEXT, colours, { py: 1.25, flex: "1 1 auto", minHeight: 0, "& > div": { px: 1.75, ...(wrap ? { whiteSpace: "pre-wrap", overflowWrap: "anywhere" } : { display: "flex", minWidth: "fit-content", whiteSpace: "pre" }) } }]}>
        {lines.map((html, k) => {
          const marked = at?.line === k + 1;
          return (
            <Box key={k} data-marked={marked || undefined} sx={marked ? { bgcolor: `color-mix(in srgb, var(--mui-palette-${tone}-main) 11%, transparent)`, boxShadow: `inset 3px 0 var(--mui-palette-${tone}-main)` } : undefined}>
              {numbers ? (
                <Box component="span" aria-hidden sx={{ width: "2ch", mr: 2, flex: "none", textAlign: "right", color: marked ? `${tone}.main` : LIGHT.faint, userSelect: "none" }}>
                  {k + 1}
                </Box>
              ) : null}
              <span dangerouslySetInnerHTML={{ __html: html || " " }} />
              {writing && k === lines.length - 1 ? <Box component="span" aria-hidden sx={{ width: "0.55em", height: "1.25em", bgcolor: "primary.main", display: "inline-block", verticalAlign: "text-bottom", alignSelf: "center", ml: "1px" }} /> : null}
            </Box>
          );
        })}
      </Box>
    </Paper>
  );
}

/** What a terminal shows: a line typed at its prompt, or what came back. */
export type Shown = { type: string } | { says: ReactNode; tone?: "bad" | "good" };

const SCREEN = { ground: "#171c26", line: "#ffffff1f", ink: "#e9edf4", soft: "#9aa6b8", bad: "#ff8c9f", good: "#7fd8a2", prompt: "#ff8e6b" };

/** A terminal, with what was typed and what came back. */
export function Terminal({ lines, label, sx }: { lines: Shown[]; label: string; sx?: SxProps<Theme> }) {
  const typed = lines.flatMap((l) => ("type" in l ? [l.type] : [])).join("\n");
  return (
    <Box data-widget="terminal" sx={[{ bgcolor: SCREEN.ground, color: SCREEN.ink, borderRadius: 1, overflow: "hidden", minWidth: 0 }, ...(Array.isArray(sx) ? sx : [sx])]}>
      <Stack direction="row" sx={{ alignItems: "center", pl: 1.75, pr: 0.75, height: 42, borderBottom: `1px solid ${SCREEN.line}`, color: SCREEN.soft, fontSize: "0.8125rem" }}>
        <svg aria-hidden width="20" height="20" viewBox="0 0 20 20" style={{ marginRight: 8, flex: "none" }}>
          <rect width="20" height="20" rx="4" fill="#fff" />
          <path d="M5 6.5 8.5 10 5 13.5M10.5 13.5H15" fill="none" stroke={SCREEN.ground} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <Box component="span" sx={{ mr: "auto" }}>
          Terminal
        </Box>
        <Copy text={typed} what="the command" />
      </Stack>
      <Box role="region" aria-label={label} tabIndex={0} sx={[TEXT, { px: 1.75, py: 1.5, "& > div": { whiteSpace: "pre-wrap", overflowWrap: "anywhere" } }]}>
        {lines.map((l, k) =>
          "type" in l ? (
            <Box key={k} sx={{ pl: "2ch", textIndent: "-2ch", "&:not(:first-of-type)": { mt: 1 } }}>
              <Box component="span" aria-hidden sx={{ color: SCREEN.prompt, userSelect: "none" }}>
                {"$ "}
              </Box>
              {l.type}
            </Box>
          ) : (
            <Box key={k} sx={{ color: l.tone ? SCREEN[l.tone] : SCREEN.soft }}>
              {l.says}
            </Box>
          ),
        )}
      </Box>
    </Box>
  );
}
