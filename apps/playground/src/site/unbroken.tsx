// Home's word on layout: a page whose layout would break is an error of the compiler's, as a wrong type is. Each error
// stands beside what a phone would have shown, had the page got there.

import { useState, type ReactNode } from "react";
import { Accordion, AccordionDetails, AccordionSummary, Box, Button, Stack, TextField, Typography } from "@mui/material";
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
/** What each page would look like on a phone, drawn by hand: xtmd won't make it. */
const SEEN: Record<string, { title: string; row: ReactNode }> = {
  "trip.xtmd": { title: "Your trip", row: ["Change the dates", "Add a guest", "Book the cabin"].map((x) => <Button key={x} variant="contained" disableElevation sx={wide}>{x}</Button>) },
  "names.xtmd": { title: "Who is coming?", row: ["First name", "Last name", "Phone"].map((x) => <TextField key={x} size="small" label={x} defaultValue="Wilhelmina" sx={{ width: 58, flex: "none" }} />) },
  "seats.xtmd": { title: "Pick a seat", row: [1, 2, 3, 4, 5, 6, 7, 8, 9].map((x) => <Button key={x} variant="outlined" sx={wide}>{x}</Button>) },
};

function Phone({ path }: { path: string }) {
  const { title, row } = SEEN[path];
  return (
    <Stack component="figure" sx={{ m: 0, gap: 1.5, alignItems: "center" }}>
      <Box
        inert
        data-testid="would-be"
        sx={{ width: 232, flex: 1, minHeight: 300, border: "8px solid #161b25", borderRadius: "30px", overflow: "hidden", bgcolor: "#fff", pt: 4, pl: 2 }}
      >
        <Typography component="div" variant="h4" sx={{ mb: 2.5 }}>
          {title}
        </Typography>
        <Stack direction="row" sx={{ gap: 1, width: "max-content" }}>
          {row}
        </Stack>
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
