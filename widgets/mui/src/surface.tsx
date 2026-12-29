"use client";
// The page's surroundings: core's tokens as the Material UI theme has them, so that what Extended Mark draws itself, a
// frame's room, a graph, a formula, is in the same colours and type as what Material UI draws.

import type { ReactNode } from "react";
import { Box, type SxProps, type Theme } from "@mui/material";

const length = (x: string | number) => (typeof x === "number" ? `${x}px` : x);

/** Core's tokens from a theme, as rules on the page inside. */
export function tokens(theme: Theme): Record<string, unknown> {
  const palette = (theme.vars ?? theme).palette;
  const type = theme.typography;
  return {
    "& .xtmd-root.xtmd-root": {
      "--xtmd-color-surface": palette.background.paper,
      "--xtmd-color-ink": palette.text.primary,
      "--xtmd-color-muted": palette.text.secondary,
      "--xtmd-color-line": palette.divider,
      "--xtmd-color-accent": palette.primary.main,
      "--xtmd-color-info": palette.info.main,
      "--xtmd-color-ok": palette.success.main,
      "--xtmd-color-warn": palette.warning.main,
      "--xtmd-color-bad": palette.error.main,
      "--xtmd-color-c1": palette.primary.main,
      "--xtmd-color-c2": palette.secondary.main,
      "--xtmd-radius-card": length(theme.shape.borderRadius),
      "--xtmd-font-body-family": type.fontFamily,
      "--xtmd-font-heading-family": type.h2.fontFamily,
      background: "none",
    },
    // Material UI's controls show the focus themselves
    "& .xtmd-root.xtmd-root :is(.MuiInputBase-input, .MuiSlider-thumb, input[type=checkbox], input[type=radio]):focus-visible": { outline: "none" },
  };
}

/** Around a page drawn with `material`. */
export function Material({ children, sx }: { children: ReactNode; sx?: SxProps<Theme> }) {
  return <Box sx={[tokens, ...(Array.isArray(sx) ? sx : [sx])]}>{children}</Box>;
}
