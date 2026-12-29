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

/** The lines of a file, and what each part of it is for. */
export const Parts = ({ parts }: { parts: { lines: string; is: string; says: string }[] }) => (
  <Box component="dl" sx={{ m: 0, display: "grid", gridTemplateColumns: "auto minmax(0, 1fr)", columnGap: 2, rowGap: 1.5, alignItems: "baseline" }}>
    {parts.map((p) => (
      <Box key={p.lines} sx={{ display: "contents" }}>
        <Box component="dt" sx={{ fontFamily: MONO, fontSize: "0.8125rem", bgcolor: "#ffd8ca", borderRadius: 1, px: 1, py: 0.25, whiteSpace: "nowrap" }}>
          {p.lines}
        </Box>
        <Box component="dd" sx={{ m: 0 }}>
          <Box component="span" sx={{ fontWeight: 600 }}>
            {p.is}
          </Box>
          <Box component="span" sx={{ color: "text.secondary" }}> {p.says}</Box>
        </Box>
      </Box>
    ))}
  </Box>
);
