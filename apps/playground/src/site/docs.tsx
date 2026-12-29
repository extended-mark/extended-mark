// The docs. Each is a document of docs/, made a component by the React engine and written as HTML when the site is built.
// In the browser only the page around it runs, and a doc in which something can be pressed.

import type { ComponentType } from "react";
import { Box, Stack, ThemeProvider, Typography } from "@mui/material";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { Material, material } from "@extended-mark/mui";
import { str } from "@extended-mark/widgets";
import type { ReactWidgetProps, XtmdDocProps } from "@extended-mark/react";
import { link } from "../link.js";
import { Sheet } from "./boxes.js";
import { Code } from "./code.js";
import { Band, Bar, Footer, Site } from "./shell.js";
import { MONO, theme } from "./theme.js";

export type Doc = ComponentType<Pick<XtmdDocProps, "components" | "page">>;
interface Entry {
  slug: string;
  path: string;
  name: string;
  group: string;
}
export interface DocGiven {
  slug: string;
  all: Entry[];
  heads: { id: string; words: string }[];
}

/** A piece of code in a doc. Its button has no script of its own: src/pages/docs.tsx hears every one of them. */
function Snippet({ node: { inputs: p } }: ReactWidgetProps) {
  const lang = str(p.lang);
  const text = str(p.src);
  const typed = lang === "sh";
  const ground = typed ? "#171c26" : "#f6f8fb";
  return (
    <Box data-part="code" data-lang={lang || undefined} sx={{ position: "relative", minWidth: 0, borderRadius: "10px", overflow: "hidden", bgcolor: ground, color: typed ? "#e9edf4" : "text.primary", boxShadow: typed ? "none" : "inset 0 0 0 1px #dcdfe5" }}>
      <Code label={typed ? "Commands" : "Code"} text={text} document={lang === "markdown" || lang === "xtmd"} plain={typed || lang === "txt" || !lang} sx={{ pl: 2, pr: 6, py: 1.5 }} />
      <Box
        component="button"
        type="button"
        data-copy
        aria-label="Copy"
        sx={{ position: "absolute", top: 6, right: 6, width: 32, height: 32, p: 0, display: "grid", placeItems: "center", border: 0, borderRadius: "8px", bgcolor: ground, color: "inherit", cursor: "pointer", opacity: 0.7, "&:hover, &:focus-visible": { opacity: 1 }, "&[data-done]": { color: typed ? "#7fd8a2" : "success.main", opacity: 1 } }}
      >
        <ContentCopyIcon sx={{ fontSize: 17 }} />
      </Box>
    </Box>
  );
}
const components = { ...material, "core/code": Snippet };

/** The document itself, drawn by Material UI. */
export function Article({ Doc }: { Doc: Doc }) {
  return (
    <ThemeProvider theme={theme}>
      <Material>
        <Doc components={components} page={{ theme: "LIGHT" }} />
      </Material>
    </ThemeProvider>
  );
}

function Menu({ all, slug }: { all: Entry[]; slug: string }) {
  return [...new Set(all.map((d) => d.group))].map((group) => (
    <Box key={group} sx={{ mb: 2.5 }}>
      <Box sx={{ typography: "subtitle2", color: "text.secondary", px: 1.5, mb: 0.5 }}>{group}</Box>
      {all
        .filter((d) => d.group === group)
        .map((d) => (
          <Box
            key={d.slug}
            component="a"
            href={link(d.path)}
            aria-current={d.slug === slug ? "page" : undefined}
            sx={{ display: "block", px: 1.5, py: 0.75, borderRadius: "8px", color: "text.primary", textDecoration: "none", "&:hover": { bgcolor: "#151b260d" }, "&[aria-current]": { bgcolor: "#ffe3d9", color: "primary.main", fontWeight: 600 } }}
          >
            {d.name}
          </Box>
        ))}
    </Box>
  ));
}

const STICKY = { position: "sticky", top: 0, maxHeight: "100vh", overflowY: "auto", py: 3 } as const;

/** The page around a doc. `html` is the doc as it was written; in the browser it is there already, and left alone. */
export function Docs({ slug, all, heads, html }: DocGiven & { html: string }) {
  const at = all.findIndex((d) => d.slug === slug);
  return (
    <Site>
      <Band>
        <Bar path={all[at].path} />
      </Band>
      <Box sx={{ maxWidth: 1400, mx: "auto", px: { xs: 1.5, sm: 2, md: 4 }, display: "grid", columnGap: 4, alignItems: "start", gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "15rem minmax(0, 1fr)", lg: "15rem minmax(0, 1fr) 14rem" } }}>
        <Box component="nav" aria-label="Docs" sx={{ ...STICKY, display: { xs: "none", md: "block" } }}>
          <Menu all={all} slug={slug} />
        </Box>
        {/* by the browser alone, so that it opens before any script is there */}
        <Box component="details" sx={{ display: { md: "none" }, mt: 1.5, bgcolor: "background.paper", borderRadius: "14px", "&[open] > summary svg": { transform: "rotate(180deg)" } }}>
          <Box component="summary" sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", px: 2, minHeight: 48, cursor: "pointer", fontWeight: 600, listStyle: "none", "&::-webkit-details-marker": { display: "none" } }}>
            {all[at].name}
            <ExpandMoreIcon />
          </Box>
          <Box component="nav" aria-label="All docs" sx={{ px: 0.5, pt: 1 }}>
            <Menu all={all} slug={slug} />
          </Box>
        </Box>
        <Box component="main" sx={{ py: { xs: 1.5, md: 3 }, minWidth: 0 }}>
          <Sheet component="article" sx={{ px: { xs: 2, sm: 4, lg: 6 }, py: { xs: 3, md: 5 }, "& [id]": { scrollMarginTop: 16 }, "& .xtmd-root": { "--xtmd-font-mono-family": `${MONO} !important` }, "& h2": { mt: 3 }, "& h3": { mt: 1.5 } }}>
            <div id="doc" dangerouslySetInnerHTML={{ __html: html }} suppressHydrationWarning />
          </Sheet>
          <Stack component="nav" aria-label="Before and after" direction="row" sx={{ mt: 2, gap: 2, "& > *": { flex: "1 1 0", minWidth: 0 } }}>
            {[all[at - 1], all[at + 1]].map((d, k) =>
              d ? (
                <Sheet key={d.slug} component="a" href={link(d.path)} sx={{ color: "text.primary", textDecoration: "none", textAlign: k ? "right" : "left", "&:hover": { color: "primary.main" } }}>
                  <Typography variant="body2" color="textSecondary">
                    {k ? "Next" : "Before"}
                  </Typography>
                  <Box sx={{ typography: "h6" }}>{d.name}</Box>
                </Sheet>
              ) : (
                <span key={k} />
              ),
            )}
          </Stack>
        </Box>
        <Box component="nav" aria-label="On this page" sx={{ ...STICKY, display: { xs: "none", lg: heads.length > 1 ? "block" : "none" } }}>
          <Box sx={{ typography: "subtitle2", color: "text.secondary", mb: 0.5 }}>On this page</Box>
          {heads.map((h) => (
            <Box key={h.id} component="a" href={`#${h.id}`} sx={{ display: "block", py: 0.5, color: "text.secondary", fontSize: "0.9375rem", textDecoration: "none", "&:hover": { color: "primary.main" } }}>
              {h.words}
            </Box>
          ))}
        </Box>
      </Box>
      <Footer />
    </Site>
  );
}
