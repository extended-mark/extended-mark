// The three ways a page reaches the web, told apart by where the work is done: before anybody comes, or in the reader's
// browser.

import type { ReactNode } from "react";
import { Box, Stack, Typography, type SvgIconProps } from "@mui/material";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import DrawOutlinedIcon from "@mui/icons-material/DrawOutlined";
import FactCheckOutlinedIcon from "@mui/icons-material/FactCheckOutlined";
import TouchAppOutlinedIcon from "@mui/icons-material/TouchAppOutlined";
import { Sheet } from "./boxes.js";
import { Paused, Rise } from "./motion.js";
import { EASE } from "./theme.js";
import { link } from "../link.js";

type Stage = { words: string; Icon: (p: SvgIconProps) => ReactNode };
const TEXT: Stage = { words: "Text", Icon: DescriptionOutlinedIcon };
const CHECKED: Stage = { words: "Compiled", Icon: FactCheckOutlinedIcon };
const DRAWN: Stage = { words: "Drawn", Icon: DrawOutlinedIcon };
const USED: Stage = { words: "Used", Icon: TouchAppOutlinedIcon };

const WAYS: { to: string; name: string; words: string; before: Stage[]; there: Stage[] }[] = [
  { to: "/built", name: "Ready-made page", words: "The page is finished HTML, so it is there at once. For sites and documentation.", before: [TEXT, CHECKED, DRAWN], there: [USED] },
  { to: "/embedded", name: "Inside a React app", words: "Your app draws the compiled page, holds its state, and hears what it calls.", before: [TEXT, CHECKED], there: [DRAWN, USED] },
  { to: "/live", name: "Live editing", words: "The browser compiles the text at every change. For editors, and for an agent’s answers.", before: [], there: [TEXT, CHECKED, DRAWN, USED] },
];

const GROUND = { before: "#dfe5ee", there: "#ffd8ca" };
const SAYS = { before: "Ahead of time", there: "In the browser" };

/** A side's stages. Every way has the same four, each in its own column: what differs is where one side ends. */
function Side({ side, stages, from }: { side: "before" | "there"; stages: Stage[]; from: number }) {
  if (!stages.length) return null;
  return (
    <Box sx={{ gridColumn: `span ${stages.length}`, bgcolor: GROUND[side], borderRadius: 1, pt: 1.5, pb: 2, minWidth: 0 }}>
      <Typography variant="body2" sx={{ px: { xs: 1, md: 2 }, mb: 1.5, minHeight: { xs: "3em", sm: 0 }, fontWeight: 600 }}>
        {SAYS[side]}
      </Typography>
      <Box component="ol" aria-label={SAYS[side]} sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gridTemplateColumns: `repeat(${stages.length}, minmax(0, 1fr))` }}>
        {stages.map(({ words, Icon }, k) => (
          <Stack
            key={words}
            component="li"
            sx={{
              position: "relative",
              alignItems: "center",
              gap: 0.75,
              fontSize: "0.8125rem",
              fontWeight: 600,
              // the line from the stage before, over the border between the sides as well
              "&::before": from + k ? { content: '""', position: "absolute", top: 23, right: "calc(50% + 24px)", width: "calc(100% - 48px)", height: 2, bgcolor: "primary.main", opacity: 0.45 } : undefined,
              // one after the other, over both sides, again and again: the way the work goes
              "& > :first-of-type": { animation: `pass 4800ms ${EASE} ${(from + k) * 700}ms infinite`, "@keyframes pass": { "0%, 16%, 100%": { background: "#fff", color: "#bd3812" }, "4%, 9%": { background: "#bd3812", color: "#fff" } }, "[data-testid=ways]:hover &": { animationPlayState: "paused" }, "@media (prefers-reduced-motion: reduce)": { animation: "none" } },
            }}
          >
            <Box sx={{ position: "relative", width: 48, height: 48, borderRadius: "50%", bgcolor: "#fff", color: "primary.main", display: "grid", placeItems: "center" }}>
              <Icon />
            </Box>
            {words}
          </Stack>
        ))}
      </Box>
    </Box>
  );
}

export function Ways() {
  return (
    <Box data-testid="ways" sx={{ display: "grid", gap: 2 }}>
      {WAYS.map((w) => (
        <Rise key={w.to}>
          <Sheet
            component="a"
            href={link(w.to)}
            aria-label={w.name}
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "minmax(0, 5fr) minmax(0, 8fr)" },
              gap: { xs: 2.5, md: 5 },
              alignItems: "center",
              color: "inherit",
              textDecoration: "none",
              "& .go svg": { transition: `transform 400ms ${EASE}` },
              "&:hover .go svg": { transform: "translateX(8px)" },
              "& [data-paused]": { opacity: 0, transition: "opacity 200ms", pointerEvents: "none" },
              "@media (hover: hover) and (prefers-reduced-motion: no-preference)": { "&:hover [data-paused]": { opacity: 1 } },
            }}
          >
            <Box>
              <Typography variant="h3">{w.name}</Typography>
              <Typography color="textSecondary" sx={{ mt: 1, maxWidth: "42ch" }}>
                {w.words}
              </Typography>
              <Stack className="go" direction="row" sx={{ mt: 2, gap: 1, alignItems: "center", color: "primary.main", fontWeight: 600 }}>
                Open the demo
                <ArrowForwardIcon fontSize="small" />
              </Stack>
            </Box>
            <Box sx={{ position: "relative", display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", columnGap: 0.75 }}>
              <Box aria-hidden sx={{ display: "contents" }}>
                <Paused sx={{ top: 0, left: "auto", right: 0, transform: "translate(8px, -14px)", height: 34, fontSize: "0.8125rem" }} />
              </Box>
              <Side side="before" stages={w.before} from={0} />
              <Side side="there" stages={w.there} from={w.before.length} />
            </Box>
          </Sheet>
        </Rise>
      ))}
    </Box>
  );
}
