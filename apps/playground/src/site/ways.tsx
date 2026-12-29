// The three ways a page reaches the web, told apart by where the work is done: before anybody comes, or in the reader's
// browser.

import type { ReactNode } from "react";
import { Box, Stack, Typography, type SvgIconProps } from "@mui/material";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import DrawOutlinedIcon from "@mui/icons-material/DrawOutlined";
import FactCheckOutlinedIcon from "@mui/icons-material/FactCheckOutlined";
import TouchAppOutlinedIcon from "@mui/icons-material/TouchAppOutlined";
import { Rise } from "./motion.js";
import { EASE } from "./theme.js";

type Stage = { words: string; Icon: (p: SvgIconProps) => ReactNode };
const TEXT: Stage = { words: "Text", Icon: DescriptionOutlinedIcon };
const CHECKED: Stage = { words: "Compiled", Icon: FactCheckOutlinedIcon };
const DRAWN: Stage = { words: "Drawn", Icon: DrawOutlinedIcon };
const USED: Stage = { words: "Used", Icon: TouchAppOutlinedIcon };

const WAYS: { to: string; name: string; words: string; before: Stage[]; there: Stage[] }[] = [
  { to: "/built", name: "As a ready page", words: "The page is finished HTML, so it is there at once. For sites and documentation.", before: [TEXT, CHECKED, DRAWN], there: [USED] },
  { to: "/embedded", name: "Inside your app", words: "Your app draws the compiled page, holds its state, and hears what it calls.", before: [TEXT, CHECKED], there: [DRAWN, USED] },
  { to: "/live", name: "While you type", words: "The browser compiles the text at every change. For editors, and for an agent’s answers.", before: [], there: [TEXT, CHECKED, DRAWN, USED] },
];

const GROUND = { before: "#dfe5ee", there: "#ffd8ca" };
const SIDES = { xs: "minmax(0, 1fr)", md: "minmax(0, 1fr) minmax(0, 1fr)" };

function Side({ side, stages, from, more }: { side: "before" | "there"; stages: Stage[]; from: number; more: boolean }) {
  const says = side === "before" ? "Before anybody comes" : "In the reader’s browser";
  return (
    <Box sx={{ bgcolor: GROUND[side], px: 2, py: { xs: 1.5, md: 3 }, minWidth: 0, display: { xs: stages.length ? "block" : "none", md: "flex" }, alignItems: "center" }}>
      <Typography variant="body2" sx={{ display: { md: "none" }, mb: 1, fontWeight: 600 }}>
        {says}
      </Typography>
      <Stack component="ol" aria-label={says} direction="row" sx={{ listStyle: "none", m: 0, p: 0, width: "100%", gap: 0.5, alignItems: "center", justifyContent: "space-around" }}>
        {stages.map(({ words, Icon }, k) => (
          <Stack key={words} component="li" direction="row" sx={{ alignItems: "center", gap: 0.5, flex: "1 1 0", minWidth: 0 }}>
            <Stack
              sx={{
                alignItems: "center",
                gap: 0.5,
                mx: "auto",
                fontSize: "0.8125rem",
                fontWeight: 600,
                // one after the other, over both sides, again and again: the way the work goes
                "& > :first-of-type": { animation: `pass 4800ms ${EASE} ${(from + k) * 700}ms infinite`, "@keyframes pass": { "0%, 16%, 100%": { background: "#fff", color: "#bd3812" }, "4%, 9%": { background: "#bd3812", color: "#fff" } }, "@media (prefers-reduced-motion: reduce)": { animation: "none" } },
              }}
            >
              <Box sx={{ width: 48, height: 48, borderRadius: "50%", bgcolor: "#fff", color: "primary.main", display: "grid", placeItems: "center" }}>
                <Icon />
              </Box>
              {words}
            </Stack>
            {k < stages.length - 1 || more ? <ArrowForwardIcon aria-hidden sx={{ fontSize: 18, mb: 2.5, color: "text.secondary", flex: "none" }} /> : null}
          </Stack>
        ))}
      </Stack>
    </Box>
  );
}

export function Ways() {
  const row = { display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "minmax(0, 5fr) minmax(0, 8fr)" }, columnGap: 6 } as const;
  return (
    <Box data-testid="ways">
      <Box aria-hidden sx={{ ...row, display: { xs: "none", md: "grid" } }}>
        <span />
        <Box sx={{ display: "grid", gridTemplateColumns: SIDES, typography: "h6", "& > *": { px: 3, py: 1.75 } }}>
          <Box sx={{ bgcolor: GROUND.before, borderRadius: "14px 0 0 0" }}>Before anybody comes</Box>
          <Box sx={{ bgcolor: GROUND.there, borderRadius: "0 14px 0 0" }}>In the reader’s browser</Box>
        </Box>
      </Box>
      <Rise>
        {WAYS.map((w, k) => (
          <Box
            key={w.to}
            component="a"
            href={w.to}
            aria-label={w.name}
            sx={{ ...row, color: "inherit", textDecoration: "none", mb: { xs: 5, md: 0 }, "&:hover h3, &:focus-visible h3": { color: "primary.main" }, "& h3 svg": { transition: `transform 400ms ${EASE}`, color: "primary.main" }, "&:hover h3 svg": { transform: "translateX(8px)" } }}
          >
            <Box sx={{ py: { xs: 0, md: 3.5 }, mb: { xs: 2, md: 0 }, borderTop: { md: 1 }, borderColor: { md: "divider" } }}>
              <Typography variant="h3" sx={{ display: "flex", alignItems: "center", gap: 1.5, transition: "color 200ms" }}>
                {w.name}
                <ArrowForwardIcon />
              </Typography>
              <Typography color="textSecondary" sx={{ mt: 1, maxWidth: "42ch" }}>
                {w.words}
              </Typography>
            </Box>
            <Box sx={{ display: "grid", gridTemplateColumns: SIDES, borderRadius: { xs: "14px", md: k === WAYS.length - 1 ? "0 0 14px 14px" : 0 }, overflow: "hidden" }}>
              <Side side="before" stages={w.before} from={0} more={w.there.length > 0} />
              <Side side="there" stages={w.there} from={w.before.length} more={false} />
            </Box>
          </Box>
        ))}
      </Rise>
    </Box>
  );
}
