// The site's look, in both schemes: the brand's coral, ink and paper (brand/README.md). Bricolage Grotesque says what a
// page is about, Atkinson Hyperlegible is read.

import { createTheme } from "@mui/material/styles";

const HEAD = '"Bricolage Grotesque Variable", system-ui, sans-serif';
const BODY = '"Atkinson Hyperlegible Next Variable", system-ui, sans-serif';
export const MONO = '"Atkinson Hyperlegible Mono Variable", ui-monospace, monospace';

/** The band across the top of each page: the icon's tile, with ink on it. At night, a deep red-orange with paper on it,
 * which doesn't light the room. */
export const BAND = {
  light: { ground: "#f2542d", ink: "#151b26", head: "#ffffff", tint: "#151b2621", over: "#151b2636" },
  dark: { ground: "#8a2c12", ink: "#fbeee9", head: "#ffffff", tint: "#ffffff26", over: "#ffffff3d" },
};

const head = (size: string, weight: number, line: number, spacing = "-0.02em") => ({ fontFamily: HEAD, fontSize: size, fontWeight: weight, lineHeight: line, letterSpacing: spacing });

export const theme = createTheme({
  cssVariables: { colorSchemeSelector: "data" },
  colorSchemes: {
    light: {
      palette: {
        // the coral, dark enough to carry white words and to be read on paper
        primary: { main: "#bd3812", contrastText: "#ffffff" },
        secondary: { main: "#2a5a9c" },
        // away from the coral, so that a problem isn't taken for a button
        error: { main: "#a80f45" },
        warning: { main: "#8a5a00" },
        success: { main: "#1d7044" },
        background: { default: "#eef2f7", paper: "#ffffff" },
        text: { primary: "#151b26", secondary: "#535d6e" },
        divider: "#151b2626",
      },
    },
    dark: {
      palette: {
        primary: { main: "#ff7a59", contrastText: "#151b26" },
        secondary: { main: "#8fbcff" },
        error: { main: "#ff8fb0" },
        warning: { main: "#f0be5c" },
        success: { main: "#79d49c" },
        background: { default: "#0e1219", paper: "#181f2b" },
        text: { primary: "#eef2f7", secondary: "#a4afc1" },
        divider: "#eef2f726",
      },
    },
  },
  shape: { borderRadius: 10 },
  typography: {
    fontFamily: BODY,
    h1: head("clamp(2.5rem, 7.2vw, 5.25rem)", 700, 0.98, "-0.035em"),
    h2: head("clamp(1.75rem, 3.6vw, 2.75rem)", 650, 1.08, "-0.025em"),
    h3: head("1.5rem", 650, 1.2),
    h4: head("1.875rem", 680, 1.15),
    h5: head("1.375rem", 650, 1.25),
    h6: head("1.125rem", 650, 1.3, "-0.01em"),
    button: { textTransform: "none", fontWeight: 600, fontSize: "0.9375rem", letterSpacing: 0 },
    body1: { lineHeight: 1.55 },
  },
  components: {
    MuiButtonBase: { defaultProps: { disableRipple: true }, styleOverrides: { root: { "&.Mui-focusVisible": { outline: "2px solid currentColor", outlineOffset: 2 } } } },
    MuiPaper: { styleOverrides: { root: { backgroundImage: "none" } } },
    MuiCssBaseline: { styleOverrides: { body: { overflowWrap: "break-word" }, "code, pre": { fontFamily: MONO }, ".xtmd-root.xtmd-root": { "--xtmd-font-mono-family": MONO } } },
  },
});
