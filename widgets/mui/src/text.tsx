"use client";
// Markdown's own blocks and core's label as Material UI's Typography, List, Table, Paper, Link and Divider.

import { Box, Checkbox, Divider, Link, List, ListItem, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from "@mui/material";
import { flag, inner, kase, list, num, safeHref, str } from "@extended-mark/widgets";
import type { ReactWidgetProps } from "@extended-mark/react";
import { alignOf, tokenOf } from "./read.js";

const SIZE: Record<string, string> = { SMALL: "0.875em", LARGE: "1.25em" };
const WEIGHT: Record<string, "fontWeightMedium" | "fontWeightBold"> = { MEDIUM: "fontWeightMedium", BOLD: "fontWeightBold" };

export function Label({ node: { inputs: p } }: ReactWidgetProps) {
  const value = str(p.value);
  const font = kase(p.font);
  const clip = flag(p.clip);
  return (
    <Typography
      component="span"
      data-part="label"
      noWrap={clip}
      title={clip ? value : undefined}
      align={alignOf(p.align)}
      sx={(theme) => ({
        display: "block",
        minWidth: 0,
        maxWidth: "100%",
        color: tokenOf(p.tone) ?? "inherit",
        fontSize: SIZE[kase(p.size) ?? ""] ?? "inherit",
        fontWeight: WEIGHT[kase(p.weight) ?? ""] ? theme.typography[WEIGHT[kase(p.weight) ?? ""]] : undefined,
        fontFamily: font === "MONO" ? "var(--xtmd-font-mono-family)" : font === "HEADING" ? theme.typography.h2.fontFamily : undefined,
        whiteSpace: clip || !flag(p.wrap, true) ? "nowrap" : undefined,
        textShadow: flag(p.halo) ? "0 0 2px var(--xtmd-color-surface), 0 0 2px var(--xtmd-color-surface), 0 0 4px var(--xtmd-color-surface)" : undefined,
      })}
    >
      {value}
    </Typography>
  );
}

export function Paragraph({ node: { inputs: p }, slot }: ReactWidgetProps) {
  return (
    <Typography component="p" variant="body1" data-part="paragraph" align={alignOf(p.align)} sx={{ color: tokenOf(p.tone) ?? "inherit" }}>
      {slot("value")}
    </Typography>
  );
}

const LEVELS = ["h1", "h2", "h3", "h4", "h5", "h6"] as const;
/** A page's headings in the theme's type for headings within a page: its h1 to h3 are for posters. */
const VARIANTS = ["h4", "h5", "h6", "subtitle1", "subtitle2", "overline"] as const;

export function Heading({ node: { inputs: p }, slot }: ReactWidgetProps) {
  const k = Math.min(6, Math.max(1, Math.round(num(p.level) ?? 1))) - 1;
  return (
    <Typography component={LEVELS[k]} variant={VARIANTS[k]} data-part="heading" sx={{ textWrap: "balance" }}>
      {slot("value")}
    </Typography>
  );
}

export function Bullets({ node: { inputs: p }, slot }: ReactWidgetProps) {
  const ordered = flag(p.ordered);
  const start = num(p.start) ?? 1;
  return (
    <List component={ordered ? "ol" : "ul"} data-part="bullets" disablePadding sx={{ listStyleType: ordered ? "decimal" : "disc", pl: 3 }} {...(ordered && start !== 1 ? { start } : {})}>
      {slot("items")}
    </List>
  );
}

export function Item({ node: { inputs: p }, slot }: ReactWidgetProps) {
  const done = inner(p.done);
  const ticked = flag(done);
  if (!done) {
    return (
      <ListItem data-part="item" disablePadding sx={{ display: "list-item", py: 0.25 }}>
        {slot("body")}
      </ListItem>
    );
  }
  return (
    <ListItem data-part="item" disablePadding alignItems="flex-start" sx={{ gap: 1, py: 0.25, ml: -3, width: "auto" }}>
      <Checkbox checked={ticked} disabled size="small" sx={{ p: 0.25 }} slotProps={{ input: { "aria-label": ticked ? "Done" : "Not done" } }} />
      <Box sx={{ minWidth: 0, flex: 1 }}>{slot("body")}</Box>
    </ListItem>
  );
}

export function Quote({ slot }: ReactWidgetProps) {
  return (
    <Box component="blockquote" data-part="quote" sx={{ m: 0, pl: 2, borderLeft: 3, borderColor: "primary.main", color: "text.secondary" }}>
      {slot("body")}
    </Box>
  );
}

export function Code({ node: { inputs: p } }: ReactWidgetProps) {
  const lang = str(p.lang).trim().split(/\s+/)[0]?.replace(/[^\w+#.-]/g, "");
  return (
    <Paper component="pre" variant="outlined" tabIndex={0} data-part="code" data-lang={lang || undefined} sx={{ m: 0, px: 2, py: 1.5, overflowX: "auto", tabSize: 4, bgcolor: "action.hover", fontFamily: "var(--xtmd-font-mono-family)", fontSize: "var(--xtmd-font-mono-size)", lineHeight: "var(--xtmd-font-mono-line)" }}>
      <code className={`xtmd-code-text${lang ? ` language-${lang}` : ""}`}>{str(p.src)}</code>
    </Paper>
  );
}

export function Grid({ node: { inputs: p }, slot }: ReactWidgetProps) {
  const align = list(p.align).map((a) => alignOf(a));
  return (
    <TableContainer component={Paper} variant="outlined" tabIndex={0} data-part="table" sx={{ width: "fit-content", maxWidth: "100%" }}>
      <Table size="small">
        <TableHead>
          <TableRow>
            {list(p.head).map((_, k) => (
              <TableCell key={k} scope="col" align={align[k]} sx={{ fontWeight: "fontWeightBold" }}>
                {slot(`head.${k}`)}
              </TableCell>
            ))}
          </TableRow>
        </TableHead>
        <TableBody>
          {list(p.rows).map((r, i) => (
            <TableRow key={i} sx={{ "&:last-child td": { borderBottom: 0 } }}>
              {list(r).map((_, k) => (
                <TableCell key={k} align={align[k]}>
                  {slot(`rows.${i}.${k}`)}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

export function Rule() {
  return <Divider data-part="divider" />;
}

/** A link that may be followed, or its words alone. */
export function Anchor({ node: { inputs: p }, slot }: ReactWidgetProps) {
  const safe = safeHref(str(p.to));
  if (!safe) return <span data-unsafe-link="">{slot("body")}</span>;
  return (
    <Link href={safe} rel={/^https?:/i.test(safe) ? "noopener noreferrer" : undefined}>
      {slot("body")}
    </Link>
  );
}
