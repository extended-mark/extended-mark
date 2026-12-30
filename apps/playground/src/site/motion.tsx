// How the page moves: what comes into view rises into its place, once. A page with no script, and a reader who asked for
// less movement, have everything where it belongs from the start.

import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import PauseIcon from "@mui/icons-material/Pause";
import { Box, Stack, type SxProps, type Theme } from "@mui/material";
import { EASE } from "./theme.js";

export const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Whether `box` has come into view: `undefined` until the page's script runs. */
export function useSeen(box: RefObject<HTMLElement | null>, margin = "0px 0px -12% 0px"): boolean | undefined {
  const [seen, setSeen] = useState<boolean>();
  useEffect(() => {
    const at = box.current!.getBoundingClientRect();
    // what is on the screen already stays as it is
    if (still() || at.top < innerHeight) return setSeen(true);
    setSeen(false);
    const eye = new IntersectionObserver(
      (e) => {
        if (!e.some((x) => x.isIntersecting)) return;
        eye.disconnect();
        setSeen(true);
      },
      { rootMargin: margin },
    );
    eye.observe(box.current!);
    return () => eye.disconnect();
  }, [box, margin]);
  return seen;
}

/** Its children, each a moment after the one before. */
export function Rise({ children, sx, step = 80 }: { children: ReactNode; sx?: SxProps<Theme>; step?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const seen = useSeen(box);
  return (
    <Box
      ref={box}
      data-seen={seen}
      sx={[
        {
          "& > *": { transition: `opacity 700ms ${EASE}, transform 900ms ${EASE}` },
          ...Object.fromEntries([2, 3, 4, 5, 6].map((k) => [`& > :nth-of-type(${k})`, { transitionDelay: `${(k - 1) * step}ms` }])),
          "&[data-seen=false] > *": { opacity: 0, transform: "translateY(36px)" },
          "@media (prefers-reduced-motion: reduce)": { "& > *": { transition: "none" } },
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {children}
    </Box>
  );
}

/** Over something that moves by itself, and has stopped under the pointer. */
export const Paused = ({ sx, ...given }: { sx?: SxProps<Theme>; component?: "button"; onClick?: () => void; "aria-label"?: string }) => (
  <Stack
    data-paused
    direction="row"
    {...given}
    sx={[
      { position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)", zIndex: 2, alignItems: "center", gap: 0.75, pl: 1.5, pr: 2.25, height: 44, borderRadius: 22, border: 0, bgcolor: "#161b25e6", color: "#fff", font: "inherit", fontSize: "0.9375rem", fontWeight: 600, boxShadow: "0 8px 24px -8px #161b2580" },
      ...(Array.isArray(sx) ? sx : [sx]),
    ]}
  >
    <PauseIcon fontSize="small" />
    Paused
  </Stack>
);
