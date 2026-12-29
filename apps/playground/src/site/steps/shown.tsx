// What stands beside each step's file: the same thing seen, not read.

import { useState, type ReactNode } from "react";
import { Box, Paper, Slider as MuiSlider, Stack, TextField, Button as MuiButton } from "@mui/material";
import EastIcon from "@mui/icons-material/East";
import { Button } from "../shadcn/ui/button.js";
import { Input } from "../shadcn/ui/input.js";
import { Slider } from "../shadcn/ui/slider.js";
import { Shadcn } from "../shadcn/adapter.js";
import { MONO } from "../theme.js";

const Row = ({ name, children }: { name: string; children: ReactNode }) => (
  <Stack component="li" direction="row" sx={{ alignItems: "center", gap: 1.5, minHeight: 64, borderTop: 1, borderColor: "divider", "&:first-of-type": { borderTop: 0 } }}>
    <Box component="code" sx={{ fontFamily: MONO, fontSize: "0.875rem", color: "secondary.main", fontWeight: 600, width: "5.5em", flex: "none" }}>
      @{name}
    </Box>
    <EastIcon aria-hidden sx={{ fontSize: 18, color: "text.secondary", flex: "none" }} />
    <Box sx={{ flex: 1, minWidth: 0, display: "flex", justifyContent: "center", px: 1 }}>{children}</Box>
  </Stack>
);

/** Widgets, and the library's component that draws each. */
export function Pairs({ library }: { library: "material" | "shadcn" }) {
  const [name, setName] = useState("Mina");
  const [at, setAt] = useState(60);
  const list = (press: ReactNode, slider: ReactNode, field: ReactNode) => (
    <Stack component="ul" sx={{ listStyle: "none", m: 0, p: 0 }}>
      <Row name="press">{press}</Row>
      <Row name="slider">{slider}</Row>
      <Row name="field">{field}</Row>
    </Stack>
  );
  return (
    <Paper elevation={0} sx={{ px: 2.5, py: 1 }} data-testid="pairs">
      {library === "material" ? (
        list(
          <MuiButton variant="contained" disableElevation>
            Book it
          </MuiButton>,
          <MuiSlider size="small" aria-label="A slider of Material UI’s" value={at} onChange={(_, v) => setAt(v as number)} />,
          <TextField size="small" label="Your name" fullWidth value={name} onChange={(e) => setName(e.target.value)} />,
        )
      ) : (
        <Shadcn>
          {list(
            <Button>Book it</Button>,
            <Slider value={[at]} onValueChange={([v]) => setAt(v)} />,
            <Input aria-label="Your name" value={name} onChange={(e) => setName(e.target.value)} />,
          )}
        </Shadcn>
      )}
    </Paper>
  );
}

/** A file seen from afar, line by line as long as they are, with the lines of one part lit. */
function Afar({ text, from, to }: { text: string; from: number; to: number }) {
  const lines = text.trimEnd().split("\n");
  return (
    <svg role="img" aria-label={from === to ? `Line ${from}` : `Lines ${from} to ${to}`} width="58" viewBox={`0 0 76 ${lines.length * 5 + 11}`} style={{ display: "block" }}>
      <rect x=".75" y=".75" width="74.5" height={lines.length * 5 + 9.5} rx="6" fill="#fff" stroke="#f3b9a4" strokeWidth="1.5" />
      <rect x="1.5" y={from * 5 + 0.5} width="73" height={(to - from + 1) * 5 + 1} fill="#ffd8ca" />
      {lines.map((l, k) => {
        const start = l.length - l.trimStart().length;
        const lit = k + 1 >= from && k + 1 <= to;
        return l.trim() ? <rect key={k} x={8 + start * 1.1} y={k * 5 + 6.5} width={Math.max(3, Math.min(60 - start * 1.1, (l.length - start) * 1.1))} height="2.5" rx="1.25" fill={lit ? "#bd3812" : "#cdd3dd"} /> : null;
      })}
    </svg>
  );
}

/** The parts of a file: where each stands in it, and what it is for. */
export const Parts = ({ text, parts }: { text: string; parts: { from: number; to: number; is: string; says: string }[] }) => (
  <Stack component="ul" sx={{ listStyle: "none", m: 0, p: 0, gap: 1.5 }}>
    {parts.map((p) => (
      <Stack key={p.from} component="li" direction="row" sx={{ gap: 2, alignItems: "center" }}>
        <Box sx={{ flex: "none" }}>
          <Afar text={text} from={p.from} to={p.to} />
        </Box>
        <Box>
          <Box sx={{ fontWeight: 600 }}>{p.is}</Box>
          <Box sx={{ color: "text.secondary" }}>{p.says}</Box>
        </Box>
      </Stack>
    ))}
  </Stack>
);
