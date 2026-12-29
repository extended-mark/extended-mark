// What is around each page: its theme, and the way from one to another.

import { useState, type ReactNode } from "react";
import { Box, Button, CssBaseline, Drawer, IconButton, Link, List, ListItemButton, ListItemText, ListSubheader, Popover, Stack, type SxProps, type Theme } from "@mui/material";
import { ThemeProvider } from "@mui/material/styles";
import ArticleOutlinedIcon from "@mui/icons-material/ArticleOutlined";
import BoltOutlinedIcon from "@mui/icons-material/BoltOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import WidgetsOutlinedIcon from "@mui/icons-material/WidgetsOutlined";
import MenuIcon from "@mui/icons-material/Menu";
import { BAND, theme } from "./theme.js";

/** What there is to do here, in a newcomer's words. */
const PAGES = [
  { to: "/playground", words: "Try it", about: "Write a page and watch it appear", Icon: EditOutlinedIcon },
];
const WAYS = [
  { to: "/live", words: "While you type", about: "The browser turns text into a page at every change", Icon: BoltOutlinedIcon },
  { to: "/built", words: "As a ready page", about: "Finished HTML, there before the first visitor", Icon: ArticleOutlinedIcon },
  { to: "/embedded", words: "Inside your app", about: "A page as one part of a React app", Icon: WidgetsOutlinedIcon },
];

/** The product's icon, brand/icon.svg, on paper so that it stands on the band: its call sign, frame, M and arrow. */
export function Mark({ size = 36 }: { size?: number }) {
  return (
    <Box component="svg" viewBox="0 0 64 64" aria-hidden sx={{ height: size, width: size, flex: "none" }}>
      <rect width="64" height="64" rx="15" fill="#fff" />
      <g transform="translate(20.3 20.5) scale(0.18)" fill="#e5461f">
        <rect x="5" y="5" width="198" height="118" rx="12" fill="none" stroke="#e5461f" strokeWidth="11" />
        <path d="M30 98V30h20l20 25 20-25h20v68H90V59L70 84 50 59v39zM155 98l-30-33h20V30h20v35h20z" />
        <path d="M-45.03 118Q-55.6 118 -63.24 113.89Q-70.88 109.77 -75.11 102.13Q-79.34 94.5 -79.34 83.92V44.08Q-79.34 33.5 -75.35 25.87Q-71.35 18.23 -63.95 14.11Q-56.54 10 -46.2 10Q-36.8 10 -30.04 13.58Q-23.29 17.17 -19.64 23.57Q-16 29.98 -16 38.44V89.33H-27.16L-26.46 82.86H-29.98L-28.22 79.81Q-28.22 84.51 -31.69 87.5Q-35.16 90.5 -40.91 90.5Q-48.32 90.5 -52.37 85.56Q-56.43 80.63 -56.43 71.58V58.18Q-56.43 49.13 -52.37 44.2Q-48.32 39.26 -40.91 39.26Q-35.16 39.26 -31.69 42.2Q-28.22 45.14 -28.22 49.96L-29.87 47.61H-26.34L-28.22 39.61V38.44Q-28.22 33.15 -30.34 29.16Q-32.45 25.16 -36.45 22.87Q-40.44 20.58 -46.2 20.58Q-56.19 20.58 -61.66 26.75Q-67.12 32.92 -67.12 44.08V83.92Q-67.12 94.85 -61.3 100.84Q-55.49 106.84 -45.03 106.84H-36.8V118ZM-36.21 81.57Q-31.98 81.57 -30.1 79.1Q-28.22 76.63 -28.22 71.11V58.18Q-28.22 53.25 -30.22 50.72Q-32.22 48.19 -36.21 48.19Q-40.21 48.19 -42.21 50.72Q-44.2 53.25 -44.2 58.18V71.58Q-44.2 76.87 -42.21 79.22Q-40.21 81.57 -36.21 81.57Z" />
      </g>
    </Box>
  );
}

/** Material UI's three shapes, in its blue where that can be seen. */
export const MaterialSign = ({ plain = false }: { plain?: boolean }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden fill={plain ? "currentColor" : "#1976d2"}>
    <circle cx="6.5" cy="7" r="4.5" />
    <rect x="13" y="2.5" width="9" height="9" rx="1.5" opacity=".6" />
    <path d="M12 13.5l5 8.5H7z" opacity=".85" />
  </svg>
);

function Item({ page: { to, words, about, Icon }, path }: { page: (typeof PAGES)[number]; path: string }) {
  return (
    <ListItemButton component="a" href={to} selected={to === path} aria-current={to === path ? "page" : undefined} sx={{ borderRadius: 1, alignItems: "flex-start", gap: 1.5, py: 1.25 }}>
      <Icon color="primary" sx={{ mt: 0.25 }} />
      <ListItemText primary={words} secondary={about} sx={{ m: 0 }} slotProps={{ primary: { sx: { fontWeight: 600 } } }} />
    </ListItemButton>
  );
}

/** The way about the site, on the band. */
export function Bar({ path }: { path: string }) {
  const [open, setOpen] = useState(false);
  const [ways, setWays] = useState<HTMLElement | null>(null);
  // by the stylesheet, so that a page written ahead is right at any width before its script runs
  const wide = { xs: "none", md: "flex" };
  const here = (on: boolean) => ({ px: 1.75, height: 40, borderRadius: 20, bgcolor: on ? "var(--band-tint)" : undefined, "&:hover": { bgcolor: "var(--band-tint)" } });
  return (
    <Stack component="header" direction="row" sx={{ alignItems: "center", gap: 1, px: { xs: 2, md: 4 }, height: 68, flex: "none" }}>
      <Stack component="a" href="/" direction="row" sx={{ alignItems: "center", gap: 1.25, color: "inherit", textDecoration: "none", typography: "h6", fontSize: "1.1875rem", mr: "auto", whiteSpace: "nowrap" }}>
        <Mark />
        Extended Mark
      </Stack>
      <Stack component="nav" aria-label="Pages" direction="row" sx={{ gap: 0.5, display: wide }}>
        {PAGES.map(({ to, words, Icon }) => (
          <Button key={to} href={to} color="inherit" startIcon={<Icon />} aria-current={to === path ? "page" : undefined} sx={here(to === path)}>
            {words}
          </Button>
        ))}
        <Button color="inherit" endIcon={<ExpandMoreIcon />} aria-haspopup="true" aria-expanded={!!ways} onClick={(e) => setWays(e.currentTarget)} sx={here(WAYS.some((w) => w.to === path))}>
          Ways to use it
        </Button>
        <Popover open={!!ways} anchorEl={ways} onClose={() => setWays(null)} anchorOrigin={{ vertical: "bottom", horizontal: "right" }} transformOrigin={{ vertical: "top", horizontal: "right" }} slotProps={{ paper: { sx: { mt: 1, p: 1, width: 340 } } }}>
          <List component="nav" aria-label="Ways to use it" disablePadding>
            {WAYS.map((w) => (
              <Item key={w.to} page={w} path={path} />
            ))}
          </List>
        </Popover>
      </Stack>
      <IconButton color="inherit" aria-label="Pages" aria-expanded={open} onClick={() => setOpen(true)} sx={{ display: { xs: "inline-flex", md: "none" } }}>
        <MenuIcon />
      </IconButton>
      <Drawer anchor="bottom" open={open} onClose={() => setOpen(false)}>
        <List component="nav" aria-label="Pages" sx={{ p: 1 }}>
          {PAGES.map((p) => (
            <Item key={p.to} page={p} path={path} />
          ))}
          <ListSubheader disableSticky sx={{ bgcolor: "transparent" }}>
            Ways to use it
          </ListSubheader>
          {WAYS.map((p) => (
            <Item key={p.to} page={p} path={path} />
          ))}
        </List>
      </Drawer>
    </Stack>
  );
}

export function Band({ children, sx }: { children: ReactNode; sx?: SxProps<Theme> }) {
  return <Box sx={[{ backgroundColor: BAND.ground, color: BAND.ink, "--band-tint": BAND.tint, flex: "none" }, ...(Array.isArray(sx) ? sx : [sx])]}>{children}</Box>;
}

export function Site({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {children}
    </ThemeProvider>
  );
}

const ELSEWHERE = [
  { to: "https://github.com/extended-mark/extended-mark", words: "Source on GitHub" },
  { to: "https://github.com/extended-mark/extended-mark/issues", words: "Report a problem" },
  { to: "https://www.npmjs.com/package/extended-mark", words: "The compiler on npm" },
  { to: "https://www.npmjs.com/package/@extended-mark/react", words: "For React, on npm" },
];

export function Footer() {
  const list = (title: string, all: { to: string; words: string }[]) => (
    <Box component="nav" aria-label={title}>
      <Box sx={{ typography: "h6", mb: 1 }}>{title}</Box>
      <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0 }}>
        {all.map(({ to, words }) => (
          <li key={to}>
            <Link href={to} color="textSecondary" underline="hover" sx={{ display: "inline-block", py: 0.75 }}>
              {words}
            </Link>
          </li>
        ))}
      </Box>
    </Box>
  );
  return (
    <Box component="footer" sx={{ bgcolor: "background.paper" }}>
      <Box sx={{ maxWidth: 1240, mx: "auto", px: { xs: 2, md: 4 }, py: { xs: 6, md: 8 }, display: "grid", gap: { xs: 4, md: 6 }, gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "minmax(0, 1fr) minmax(0, 1fr)", md: "minmax(0, 2fr) minmax(0, 1fr) minmax(0, 1fr)" } }}>
        <Box sx={{ gridColumn: { sm: "1 / -1", md: "auto" } }}>
          <Stack direction="row" sx={{ alignItems: "center", gap: 1.25, typography: "h5" }}>
            <Box sx={{ border: 1, borderColor: "divider", borderRadius: "11px", display: "flex" }}>
              <Mark size={40} />
            </Box>
            Extended Mark
          </Stack>
          <Box component="p" sx={{ m: 0, mt: 1.5, color: "text.secondary", maxWidth: "36ch" }}>
            Markdown with typed widgets, checked before anybody reads it.
          </Box>
        </Box>
        {list("See it work", [...PAGES.map((p) => ({ ...p, words: "The playground" })), ...WAYS])}
        {list("Take it along", ELSEWHERE)}
      </Box>
    </Box>
  );
}

/** A page with a band that says what it is, and its content over the band's edge. */
export function Page({ path, title, about, children }: { path: string; title: string; about: string; children: ReactNode }) {
  return (
    <Site>
      <Band>
        <Bar path={path} />
        <Box sx={{ px: { xs: 2, md: 4 }, pt: { xs: 2, md: 4 }, pb: { xs: 9, md: 11 }, maxWidth: 1240, mx: "auto" }}>
          <Box component="h1" sx={{ typography: "h2", m: 0, textWrap: "balance" }}>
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
      <Footer />
    </Site>
  );
}
