// The site's boxes. Every card and every piece of code stands in one of these two, so their corners and the room at their
// edges are the same everywhere.

import type { ComponentProps, ReactNode } from "react";
import { Box, Paper, Stack } from "@mui/material";
import { MONO } from "./theme.js";

const CORNER = "14px";
const list = <T,>(sx: T) => (Array.isArray(sx) ? sx : [sx]);

/** A white card. */
export const Sheet = ({ sx, ...given }: ComponentProps<typeof Paper> & { component?: "a" | "article" | "aside" | "section"; href?: string }) => (
  <Paper elevation={0} data-box="sheet" {...given} sx={[{ borderRadius: CORNER, p: { xs: 2, sm: 3 }, minWidth: 0 }, ...list(sx)]} />
);

const LOOK = {
  file: { ground: "#fff", ink: "#171c26", head: "#f6f8fb", line: "#dcdfe5", name: "#171c26" },
  terminal: { ground: "#171c26", ink: "#e9edf4", head: "transparent", line: "#ffffff1f", name: "#9aa6b8" },
};
/** The room at a code box's edges, in its bar and beside its text: the sign is as far from the side as from the top. */
export const EDGE = "12px";
const SIGN = 20;

/** A piece of code: a bar with a sign, a name and a button, and the text under it. */
export function CodeBox({ kind, sign, name, tool, children, sx }: { kind: keyof typeof LOOK; sign: ReactNode; name: string; tool: ReactNode; children: ReactNode; sx?: ComponentProps<typeof Box>["sx"] }) {
  const look = LOOK[kind];
  return (
    <Box
      data-widget={kind}
      data-box="code"
      sx={[{ display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden", borderRadius: CORNER, bgcolor: look.ground, color: look.ink, boxShadow: `inset 0 0 0 1px ${look.line}` }, ...list(sx)]}
    >
      <Stack direction="row" sx={{ flex: "none", alignItems: "center", gap: 1, height: `calc(${SIGN}px + 2 * ${EDGE})`, pl: EDGE, pr: 0.5, bgcolor: look.head, boxShadow: `inset 0 0 0 1px ${look.line}`, borderRadius: `${CORNER} ${CORNER} 0 0`, color: look.name }}>
        <Box aria-hidden data-sign sx={{ flex: "none", width: SIGN, height: SIGN, borderRadius: "4px", overflow: "hidden", display: "grid", placeItems: "center" }}>
          {sign}
        </Box>
        <Box component="span" sx={{ fontFamily: MONO, fontSize: "0.8125rem", mr: "auto", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {name}
        </Box>
        {tool}
      </Stack>
      {children}
    </Box>
  );
}
