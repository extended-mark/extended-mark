// What stands beside each step's file: the same thing seen, not read.

import { useState, type ReactNode } from "react";
import { Box, Slider as MuiSlider, Stack, TextField, Button as MuiButton } from "@mui/material";
import { Sheet } from "../boxes.js";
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
    <Sheet sx={{ py: { xs: 1, sm: 1 } }} data-testid="pairs">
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
    </Sheet>
  );
}

export interface Lines {
  from: number;
  to: number;
}

/** The parts of a file: their lines, and what each is for. The one under the pointer, or with the focus, is told. */
export const Parts = ({ parts, onLit }: { parts: (Lines & { is: string; says: string })[]; onLit: (lines?: Lines) => void }) => (
  <Stack component="ul" sx={{ listStyle: "none", m: 0, p: 0, mx: -1.5 }}>
    {parts.map((p) => (
      <li key={p.from}>
        <Box
          component="button"
          type="button"
          onPointerEnter={() => onLit(p)}
          onPointerLeave={() => onLit()}
          onFocus={() => onLit(p)}
          onBlur={() => onLit()}
          sx={{ width: "100%", display: "grid", gridTemplateColumns: "4rem minmax(0, 1fr)", columnGap: 2, px: 1.5, py: 1, border: 0, borderRadius: 1, bgcolor: "transparent", color: "inherit", font: "inherit", lineHeight: "1.5rem", textAlign: "left", cursor: "default", "&:hover, &:focus-visible": { bgcolor: "#fff" }, "&:hover .lines, &:focus-visible .lines": { bgcolor: "primary.main", color: "#fff" } }}
        >
          <Box component="span" className="lines" sx={{ fontFamily: MONO, fontSize: "0.8125rem", height: "1.5rem", bgcolor: "#ffd8ca", borderRadius: 1, textAlign: "center", whiteSpace: "nowrap" }}>
            {p.from === p.to ? p.from : `${p.from}–${p.to}`}
          </Box>
          <span>
            <Box component="span" sx={{ display: "block", fontWeight: 600 }}>
              {p.is}
            </Box>
            <Box component="span" sx={{ color: "text.secondary" }}>
              {p.says}
            </Box>
          </span>
        </Box>
      </li>
    ))}
  </Stack>
);
