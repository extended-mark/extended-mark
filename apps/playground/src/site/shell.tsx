// What is around each page: its theme, the way from one to another, and the switch between light and dark.

import { useState, type ReactNode } from "react";
import { Box, Button, CssBaseline, Drawer, IconButton, List, ListItemButton, ListItemText, Stack, Tooltip } from "@mui/material";
import { ThemeProvider, useColorScheme } from "@mui/material/styles";
import DarkModeOutlinedIcon from "@mui/icons-material/DarkModeOutlined";
import LightModeOutlinedIcon from "@mui/icons-material/LightModeOutlined";
import MenuIcon from "@mui/icons-material/Menu";
import { BAND, theme } from "./theme.js";

const PAGES = [
  { to: "/playground", words: "Playground", about: "Write a page and see it drawn" },
  { to: "/live", words: "Live", about: "Compiled in the browser" },
  { to: "/built", words: "Built ahead", about: "HTML before you came" },
  { to: "/embedded", words: "In an app", about: "Part of a React app" },
];

/** Whether the page is in the dark scheme now, the reader's choice or their system's. */
export function useDark(): boolean {
  const { mode, systemMode } = useColorScheme();
  return (mode === "system" ? systemMode : mode) === "dark";
}

function Scheme() {
  const { setMode } = useColorScheme();
  const dark = useDark();
  const words = dark ? "Light colours" : "Dark colours";
  return (
    <Tooltip title={words}>
      <IconButton color="inherit" aria-label={words} onClick={() => setMode(dark ? "light" : "dark")}>
        {dark ? <LightModeOutlinedIcon /> : <DarkModeOutlinedIcon />}
      </IconButton>
    </Tooltip>
  );
}

/** The mark, brand/mark.svg, in the colour around it. */
function Mark() {
  return (
    <Box component="svg" viewBox="-79.34 0 287.34 128" aria-hidden sx={{ height: 24, width: 54, flex: "none" }}>
      <rect x="5" y="5" width="198" height="118" rx="12" fill="none" stroke="currentColor" strokeWidth="10" />
      <path
        fill="currentColor"
        d="M30 98V30h20l20 25 20-25h20v68H90V59L70 84 50 59v39zM155 98l-30-33h20V30h20v35h20zM-45.03 118Q-55.6 118 -63.24 113.89Q-70.88 109.77 -75.11 102.13Q-79.34 94.5 -79.34 83.92V44.08Q-79.34 33.5 -75.35 25.87Q-71.35 18.23 -63.95 14.11Q-56.54 10 -46.2 10Q-36.8 10 -30.04 13.58Q-23.29 17.17 -19.64 23.57Q-16 29.98 -16 38.44V89.33H-27.16L-26.46 82.86H-29.98L-28.22 79.81Q-28.22 84.51 -31.69 87.5Q-35.16 90.5 -40.91 90.5Q-48.32 90.5 -52.37 85.56Q-56.43 80.63 -56.43 71.58V58.18Q-56.43 49.13 -52.37 44.2Q-48.32 39.26 -40.91 39.26Q-35.16 39.26 -31.69 42.2Q-28.22 45.14 -28.22 49.96L-29.87 47.61H-26.34L-28.22 39.61V38.44Q-28.22 33.15 -30.34 29.16Q-32.45 25.16 -36.45 22.87Q-40.44 20.58 -46.2 20.58Q-56.19 20.58 -61.66 26.75Q-67.12 32.92 -67.12 44.08V83.92Q-67.12 94.85 -61.3 100.84Q-55.49 106.84 -45.03 106.84H-36.8V118ZM-36.21 81.57Q-31.98 81.57 -30.1 79.1Q-28.22 76.63 -28.22 71.11V58.18Q-28.22 53.25 -30.22 50.72Q-32.22 48.19 -36.21 48.19Q-40.21 48.19 -42.21 50.72Q-44.2 53.25 -44.2 58.18V71.58Q-44.2 76.87 -42.21 79.22Q-40.21 81.57 -36.21 81.57Z"
      />
    </Box>
  );
}

/** The way about the site, on the band. */
export function Bar({ path }: { path: string }) {
  const [open, setOpen] = useState(false);
  // by the stylesheet, so that a page written ahead is right at any width before its script runs
  const wide = { xs: "none", md: "flex" };
  const narrow = { xs: "inline-flex", md: "none" };
  return (
    <Stack component="header" direction="row" sx={{ alignItems: "center", gap: 1, px: { xs: 2, md: 4 }, height: 60, flex: "none" }}>
      <Stack component="a" href="/" direction="row" sx={{ alignItems: "center", gap: 1.25, color: "inherit", textDecoration: "none", typography: "h6", mr: "auto", whiteSpace: "nowrap" }}>
        <Mark />
        Extended Mark
      </Stack>
      <Stack component="nav" aria-label="Pages" direction="row" sx={{ gap: 0.5, display: wide }}>
        {PAGES.map((p) => (
          <Button key={p.to} href={p.to} color="inherit" aria-current={p.to === path ? "page" : undefined} sx={{ px: 1.5, bgcolor: p.to === path ? "var(--band-tint)" : undefined }}>
            {p.words}
          </Button>
        ))}
      </Stack>
      <Scheme />
      <IconButton color="inherit" aria-label="Pages" aria-expanded={open} onClick={() => setOpen(true)} sx={{ display: narrow }}>
        <MenuIcon />
      </IconButton>
      <Drawer anchor="bottom" open={open} onClose={() => setOpen(false)}>
        <List component="nav" aria-label="Pages" sx={{ py: 1 }}>
          {PAGES.map((p) => (
            <ListItemButton key={p.to} component="a" href={p.to} selected={p.to === path}>
              <ListItemText primary={p.words} secondary={p.about} />
            </ListItemButton>
          ))}
        </List>
      </Drawer>
    </Stack>
  );
}

const band = (c: typeof BAND.light) => ({ backgroundColor: c.ground, color: c.ink, "--band-head": c.head, "--band-tint": c.tint, "--band-over": c.over });

export function Band({ children }: { children: ReactNode }) {
  return <Box sx={(t) => ({ ...band(BAND.light), ...t.applyStyles("dark", band(BAND.dark)), flex: "none" })}>{children}</Box>;
}

export function Site({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider theme={theme} defaultMode="system">
      <CssBaseline />
      {children}
    </ThemeProvider>
  );
}

/** A page with a band that says what it is, and its content over the band's edge. */
export function Page({ path, title, about, children }: { path: string; title: string; about: string; children: ReactNode }) {
  return (
    <Site>
      <Band>
        <Bar path={path} />
        <Box sx={{ px: { xs: 2, md: 4 }, pt: { xs: 2, md: 4 }, pb: { xs: 9, md: 11 }, maxWidth: 1240, mx: "auto" }}>
          <Box component="h1" sx={{ typography: "h2", m: 0, textWrap: "balance", color: "var(--band-head)" }}>
            {title}
          </Box>
          <Box component="p" sx={{ typography: "body1", m: 0, mt: 1.5, maxWidth: "60ch", fontWeight: 500 }}>
            {about}
          </Box>
        </Box>
      </Band>
      <Box component="main" sx={{ px: { xs: 1.5, sm: 2, md: 4 }, mt: { xs: -6, md: -7 }, pb: 8, maxWidth: 1240, mx: "auto" }}>
        {children}
      </Box>
    </Site>
  );
}
