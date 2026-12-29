// A live page: @extended-mark/react-live compiles the text in the box with xtmd.wasm as it changes, and Material UI draws
// it. A draft that doesn't compile leaves the last page that did.

import { useDeferredValue, useLayoutEffect, useState } from "react";
import { Alert, Box, Paper, TextField } from "@mui/material";
import { XtmdLiveDoc } from "@extended-mark/react-live";
import { Material, material } from "@extended-mark/mui";
import { report } from "../report.js";
import coffee from "../../pages/coffee.xtmd";
import triangle from "../../pages/triangle.xtmd";
import counter from "../../examples/counter.xtmd";
import frames from "../../examples/frames.xtmd";
import { Page, useDark } from "./shell.js";
import { MONO } from "./theme.js";

const TEXTS = {
  frames: { name: "A theatre", text: frames },
  triangle: { name: "A triangle", text: triangle },
  coffee: { name: "Coffee", text: coffee },
  counter: { name: "A counter", text: counter },
};
type Name = keyof typeof TEXTS;

function Halves() {
  const dark = useDark();
  const [name, setName] = useState<Name>("frames");
  const [text, setText] = useState(TEXTS.frames.text);
  const given = useDeferredValue(text);
  const [said, setSaid] = useState<{ state: "loading" | "ok" | "errors"; words: string }>({ state: "loading", words: "Loading the compiler…" });
  // a text that compiles says nothing: what is wrong with it is told, so until it is, it is right. Before the document
  // hears of the text, which is in an effect of its own
  useLayoutEffect(() => setSaid((s) => (s.state === "errors" ? { state: "ok", words: "Compiled in your browser" } : s)), [given]);
  return (
    <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "minmax(0, 1fr) minmax(0, 1fr)" }, alignItems: "start" }}>
      <Paper elevation={0} sx={{ p: { xs: 2, sm: 3 }, display: "grid", gap: 2 }}>
        <TextField
          select
          size="small"
          label="Document"
          value={name}
          onChange={(e) => {
            setName(e.target.value as Name);
            setText(TEXTS[e.target.value as Name].text);
          }}
          slotProps={{ select: { native: true }, htmlInput: { "data-testid": "picker" } }}
        >
          {Object.entries(TEXTS).map(([k, t]) => (
            <option key={k} value={k}>
              {t.name}
            </option>
          ))}
        </TextField>
        <TextField multiline minRows={12} maxRows={24} label="The document’s text" value={text} onChange={(e) => setText(e.target.value)} slotProps={{ htmlInput: { "data-testid": "source", spellCheck: false, autoCapitalize: "off", autoComplete: "off", style: { fontFamily: MONO, fontSize: "0.84375rem", lineHeight: 1.6 } } }} />
        <Alert severity={said.state === "errors" ? "error" : said.state === "ok" ? "success" : "info"} variant="outlined" data-testid="status" data-state={said.state} sx={{ overflowWrap: "anywhere" }}>
          {said.words}
        </Alert>
      </Paper>
      <Paper elevation={0} data-testid="page" sx={{ p: { xs: 2, sm: 4 }, minWidth: 0, minHeight: 200 }}>
        <Material>
          <XtmdLiveDoc
            source={given}
            wasm="/xtmd.wasm"
            components={material}
            page={{ theme: dark ? "DARK" : "LIGHT" }}
            onPage={() => setSaid({ state: "ok", words: "Compiled in your browser" })}
            onError={(e) => {
              if (e.kind === "compile") setSaid({ state: "errors", words: e.message.replace(/^page\.xtmd doesn't compile/, "Doesn’t compile") });
              else if (e.kind === "load") {
                setSaid({ state: "errors", words: e.message });
                report("compiler-load", e.message);
              }
            }}
          />
        </Material>
      </Paper>
    </Box>
  );
}

export function Live() {
  return (
    <Page path="/live" title="A page as you write it" about="This text is compiled in your browser each time it changes, and Material UI draws the page. What you set on it stays, and a draft that doesn’t compile leaves the last page that did.">
      <Halves />
    </Page>
  );
}
