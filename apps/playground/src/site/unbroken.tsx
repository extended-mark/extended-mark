// Home's word on layout: a page whose layout would break is an error of the compiler's, as a wrong type is. Each error
// stands beside what a phone would have shown, had the page got there.

import { useState, type ReactNode } from "react";
import { Accordion, AccordionDetails, AccordionSummary, Box, Button, Stack, Typography } from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { File, Terminal } from "./code.js";
import { Rise } from "./motion.js";

/** A page that doesn't compile, and what the compiler says of it (build.mjs asks it). */
export interface Broken {
  path: string;
  text: string;
  claim: string;
  line: number;
  column: number;
  code: string;
  message: string;
}

const wide = { flex: "none", whiteSpace: "nowrap" } as const;
const button = (x: string, variant: "contained" | "outlined" = "contained") => (
  <Button key={x} variant={variant} disableElevation sx={wide}>
    {x}
  </Button>
);
/** What each page would look like on a phone, drawn by hand: xtmd won't make it. */
const SEEN: Record<string, { title: string; row: ReactNode }> = {
  "trip.xtmd": { title: "Your trip", row: ["Change the dates", "Add a guest", "Book the cabin"].map((x) => button(x)) },
  "places.xtmd": { title: "Find a place", row: ["Quiet", "By the sea", "With a garden", "Dogs welcome"].map((x) => button(x, "outlined")) },
  "hello.xtmd": {
    title: "Hello",
    row: [
      <Typography key="name" sx={wide}>
        Signed in as Maximiliane Featherstone
      </Typography>,
      button("Leave"),
    ],
  },
  "stay.xtmd": {
    title: "Your stay",
    row: (
      <Box sx={{ width: 202, display: "grid", gridTemplateColumns: "2fr 1fr 1fr", gap: 1 }}>
        <span>Two nights</span>
        <span>280 €</span>
        <Box sx={{ border: "2px dashed", borderColor: "error.main", borderRadius: 1, minHeight: 48 }} />
      </Box>
    ),
  },
};

/** The front of a phone: its frame and buttons, the camera's island, the time, the browser's address, the home bar. */
function Phone({ path }: { path: string }) {
  const { title, row } = SEEN[path];
  const key = { position: "absolute", width: "3px", bgcolor: "#3b404b", borderRadius: "2px" } as const;
  return (
    <Stack component="figure" sx={{ m: 0, gap: 1.5, alignItems: "center" }}>
      <Box inert sx={{ position: "relative", mx: "3px" }}>
        <Box sx={{ ...key, left: "-3px", top: 84, height: 20 }} />
        <Box sx={{ ...key, left: "-3px", top: 122, height: 38 }} />
        <Box sx={{ ...key, left: "-3px", top: 170, height: 38 }} />
        <Box sx={{ ...key, right: "-3px", top: 138, height: 60 }} />
        <Box sx={{ width: 252, height: 516, p: "9px", borderRadius: "46px", background: "linear-gradient(120deg, #6d727d, #2c3038 22%, #1c1f26 60%, #5c616b)", boxShadow: "inset 0 0 0 2px #0b0d11, 0 14px 30px -12px #161b2566" }}>
          <Stack data-testid="would-be" sx={{ position: "relative", height: "100%", borderRadius: "37px", overflow: "hidden", bgcolor: "#fff" }}>
            <Stack direction="row" sx={{ height: 44, px: 2.5, pt: 0.5, alignItems: "center", justifyContent: "space-between", fontSize: "0.8125rem", fontWeight: 600, flex: "none" }}>
              9:41
              <Box sx={{ position: "absolute", top: 10, left: "calc(50% - 36px)", width: 72, height: 22, borderRadius: "11px", bgcolor: "#0b0d11" }} />
              <svg width="46" height="12" viewBox="0 0 46 12" fill="currentColor">
                <path d="M0 8h3v4H0zM4.5 5.5h3V12h-3zM9 3h3v9H9zM13.5 .5h3V12h-3z" />
                <rect x="22" y=".75" width="20" height="10.5" rx="3" fill="none" stroke="currentColor" strokeWidth="1.5" />
                <rect x="24.2" y="3" width="13" height="6" rx="1.2" />
                <path d="M43.5 4v4q2-.6 2-2t-2-2z" />
              </svg>
            </Stack>
            <Box sx={{ flex: 1, minHeight: 0, pt: 2.5, pl: 2 }}>
              <Typography component="div" variant="h4" sx={{ mb: 2.5 }}>
                {title}
              </Typography>
              <Stack direction="row" sx={{ gap: 1, width: "max-content", alignItems: "center" }}>
                {row}
              </Stack>
            </Box>
            <Box sx={{ flex: "none", bgcolor: "#f1f2f5", borderTop: "1px solid #dcdfe5", px: 1.5, pt: 1, pb: 0.75 }}>
              <Box sx={{ height: 32, borderRadius: "10px", bgcolor: "#fff", display: "grid", placeItems: "center", fontSize: "0.75rem", color: "text.secondary" }}>your-page.example</Box>
              <Box sx={{ width: 84, height: 4, borderRadius: 2, bgcolor: "#0b0d11", mx: "auto", mt: 1.5 }} />
            </Box>
          </Stack>
        </Box>
      </Box>
      <Typography component="figcaption" variant="body2" color="textSecondary" sx={{ textAlign: "center" }}>
        What a phone would have shown
      </Typography>
    </Stack>
  );
}

export function Unbroken({ broken }: { broken: Broken[] }) {
  const [open, setOpen] = useState(0);
  return (
    <Box component="section" id="unbroken" sx={{ bgcolor: "#161b25", color: "#fff", py: { xs: 8, md: 14 } }}>
      <Box sx={{ maxWidth: 1240, mx: "auto", px: { xs: 2, md: 4 } }}>
        <Rise sx={{ display: "grid", gap: { xs: 2, md: 6 }, gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "minmax(0, 6fr) minmax(0, 5fr)" }, alignItems: "end", mb: { xs: 4, md: 7 } }}>
          <Typography variant="h1" component="h2" sx={{ textWrap: "balance" }}>
            The UI is never broken.
          </Typography>
          <Typography sx={{ fontSize: { xs: "1.0625rem", md: "1.1875rem" }, maxWidth: "46ch" }}>
            Other compilers tell you that the code is wrong. This one also tells you that the screen is. Every frame is measured down to a page 320 wide, and one that doesn’t fit is an error: it never reaches a reader.
          </Typography>
        </Rise>
        {broken.map((b, k) => (
          <Accordion key={b.path} disableGutters elevation={0} expanded={open === k} onChange={(_, on) => setOpen(on ? k : -1)} sx={{ bgcolor: "background.paper", mb: 1.5, borderRadius: "14px !important", "&::before": { display: "none" } }}>
            <AccordionSummary expandIcon={<ExpandMoreIcon />} aria-controls={`error-${k}`} id={`error-${k}-title`} sx={{ px: { xs: 2, md: 3 }, minHeight: 72 }}>
              <Typography component="span" variant="h5">
                {b.claim}
              </Typography>
            </AccordionSummary>
            <AccordionDetails sx={{ px: { xs: 2, md: 3 }, pb: 3, pt: 0, display: "grid", gap: { xs: 3, md: 4 }, gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "auto minmax(0, 1fr)" } }}>
              <Phone path={b.path} />
              <Stack sx={{ gap: 2, minWidth: 0 }}>
                <File name={b.path} text={b.text} at={{ line: b.line, tone: "bad" }} label={`${b.path}, with the line that is wrong`} />
                <Terminal
                  label={`What the compiler says of ${b.path}`}
                  lines={[{ type: `xtmd check ${b.path}` }, { says: `${b.path}:${b.line}:${b.column}: error[${b.code}]`, tone: "bad" }, { says: b.message }]}
                  sx={{ flex: 1, minHeight: 168 }}
                />
              </Stack>
            </AccordionDetails>
          </Accordion>
        ))}
      </Box>
    </Box>
  );
}
