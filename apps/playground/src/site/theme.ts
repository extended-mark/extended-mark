// The site's look: the brand's coral, ink and paper (brand/README.md). Bricolage Grotesque says what a
// page is about, Atkinson Hyperlegible is read.

import { createTheme } from "@mui/material/styles";

const HEAD = '"Bricolage Grotesque Variable", system-ui, sans-serif';
const BODY = '"Atkinson Hyperlegible Next Variable", system-ui, sans-serif';
export const MONO = '"Atkinson Hyperlegible Mono Variable", ui-monospace, monospace';

/** The band across the top of each page: the icon's coral, as deep as white words on it need (4.5 to 1). */
export const BAND = { ground: "#d2401a", ink: "#ffffff", tint: "#ffffff2b" };

/** Movement: quick to start, long to settle. */
export const EASE = "cubic-bezier(0.16, 1, 0.3, 1)";

const head = (size: string, weight: number, line: number, spacing = "-0.02em") => ({ fontFamily: HEAD, fontSize: size, fontWeight: weight, lineHeight: line, letterSpacing: spacing });

export const theme = createTheme({
  cssVariables: true,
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
    MuiCssBaseline: { styleOverrides: { body: { overflowWrap: "break-word" }, "code, pre": { fontFamily: MONO }, ".xtmd-root.xtmd-root": { "--xtmd-font-mono-family": MONO },
        // Home's document, drawn by another library: the new drawing is uncovered from the left, and nothing else moves
        "::view-transition-old(root), ::view-transition-new(root)": { animation: "none" },
        "::view-transition-old(dinner)": { animation: "none" },
        "::view-transition-new(dinner)": { animation: `uncover 700ms ${EASE}` },
        "@keyframes uncover": { from: { clipPath: "inset(0 100% 0 0)" }, to: { clipPath: "inset(0)" } },
      },
    },
  },
});
