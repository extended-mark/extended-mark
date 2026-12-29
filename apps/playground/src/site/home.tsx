// The first page: one document, and the library that draws it changed under the reader's hands.

import { useState, type ReactNode } from "react";
import { Box, Button, Paper, Slider, Stack, Typography } from "@mui/material";
import { XtmdDoc, type Input, type Ir, type XtmdDocProps } from "@extended-mark/react";
import { material, tokens } from "@extended-mark/mui";
import { widthOf } from "../host.js";
import text from "../../pages/home.xtmd";
import { Band, Bar, Mark, Site, useDark } from "./shell.js";
import { Agent } from "./agent.js";
import { Code } from "./code.js";

type Components = XtmdDocProps["components"];

/** A library's sign: Material UI's three shapes, and Extended Mark's call sign. */
const MaterialSign = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
    <circle cx="6.5" cy="7" r="4.5" fill="#1976d2" />
    <rect x="13" y="2.5" width="9" height="9" rx="1.5" fill="#1976d2" opacity=".55" />
    <path d="M12 13.5l5 8.5H7z" fill="#1976d2" opacity=".8" />
  </svg>
);
const OwnSign = () => <Mark size={24} />;

const LIBRARIES: { id: string; name: string; Logo: () => ReactNode; components: Components }[] = [
  { id: "material", name: "Material UI", Logo: MaterialSign, components: material },
  { id: "own", name: "Built in", Logo: OwnSign, components: undefined },
];

const ADAPTER = `import { XtmdDoc } from "@extended-mark/react";
import { Material, material } from "@extended-mark/mui";

<Material>
  <XtmdDoc ir={dinner} components={material} />
</Material>`;

const OTHER = `const mine = {
  "core/press": ({ node, event }) => (
    <MyButton onClick={() => event("click")}>
      {node.inputs.label.text}
    </MyButton>
  ),
  // a field, a slider, a table …
};`;

const BROKEN = `@frame(columns = 9) { … }

error[frames.too-narrow]: this frame needs 592, and on a page
320 wide it gets 288: take fewer \`columns\``;

const WAYS = [
  { to: "/live", name: "While you type", words: "The text is compiled in your browser as it changes. For editors, and documents that arrive as text.", ships: "the compiler, as WebAssembly, and the runtime" },
  { to: "/built", name: "As a ready page", words: "The page is HTML before anybody opens it, and React takes it over. For sites and documentation.", ships: "HTML, and the page’s own script" },
  { to: "/embedded", name: "Inside your app", words: "Your app holds the page’s state, gives it values, and hears what it calls.", ships: "the compiled page, and the runtime" },
];

function Section({ title, words, children }: { title: string; words: ReactNode; children: ReactNode }) {
  return (
    <Box component="section" sx={{ pt: { xs: 9, md: 13 } }}>
      <Typography variant="h2" sx={{ maxWidth: "22ch", textWrap: "balance" }}>
        {title}
      </Typography>
      <Typography color="textSecondary" sx={{ mt: 1.5, mb: 4, maxWidth: "62ch" }}>
        {words}
      </Typography>
      {children}
    </Box>
  );
}

function Dinner({ ir }: { ir: Ir }) {
  const [at, setAt] = useState(0);
  // one $state for every drawing of it: what is filled in stays, whichever library draws it
  const [state, setState] = useState<Record<string, Input>>();
  const [across, setAcross] = useState(420);
  const dark = useDark();
  const library = LIBRARIES[at];
  const doc = (components: Components, width: number) => <XtmdDoc ir={ir} state={state} onStateChange={setState} components={components} page={{ theme: dark ? "DARK" : "LIGHT", width: widthOf(width) }} />;
  return (
    <>
      <Band>
        <Bar path="/" />
        <Box sx={{ px: { xs: 2, md: 4 }, pt: { xs: 5, md: 8 }, maxWidth: 1240, mx: "auto" }}>
          <Typography variant="h1" sx={{ textWrap: "balance", color: "var(--band-head)" }}>
            <Box component="span" sx={{ display: "inline-block" }}>
              One document.
            </Box>{" "}
            <Box component="span" sx={{ display: "inline-block" }}>
              Any component library.
            </Box>
          </Typography>
          <Typography sx={{ mt: 2.5, mb: { xs: 4, md: 6 }, maxWidth: "54ch", fontSize: "1.125rem", fontWeight: 500 }}>
            xtmd lays the page out and checks that it holds on every screen. The library only draws the pieces, so you can change it. Try it: what you fill in stays.
          </Typography>
          <Stack direction="row" sx={{ alignItems: "flex-end", gap: 2.5, flexWrap: "wrap", rowGap: 1 }}>
            <Typography id="drawn-by" sx={{ fontWeight: 600, pb: { sm: 1.75 } }}>
              Drawn by
            </Typography>
            <Stack role="tablist" aria-labelledby="drawn-by" direction="row" sx={{ gap: 0.5, flex: { xs: "1 0 100%", sm: "none" } }}>
              {LIBRARIES.map((l, k) => (
                <Button
                  key={l.id}
                  id={`by-${l.id}`}
                  role="tab"
                  aria-selected={k === at}
                  aria-controls="dinner"
                  tabIndex={k === at ? 0 : -1}
                  color="inherit"
                  startIcon={<l.Logo />}
                  onClick={() => setAt(k)}
                  onKeyDown={(e) => {
                    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
                    const next = (k + 1) % LIBRARIES.length;
                    setAt(next);
                    document.getElementById(`by-${LIBRARIES[next].id}`)?.focus();
                  }}
                  sx={{
                    typography: "h6",
                    flex: { xs: 1, sm: "none" },
                    px: { xs: 1.5, sm: 3 },
                    height: 56,
                    borderRadius: "14px 14px 0 0",
                    whiteSpace: "nowrap",
                    transition: "background-color 150ms",
                    color: k === at ? "text.primary" : "inherit",
                    bgcolor: k === at ? "background.paper" : "transparent",
                    "&:hover": { bgcolor: k === at ? "background.paper" : "var(--band-tint)" },
                    "& .MuiButton-startIcon": { mr: 1.25 },
                  }}
                >
                  {l.name}
                </Button>
              ))}
            </Stack>
          </Stack>
        </Box>
      </Band>
      <Box component="main" sx={{ px: { xs: 0, sm: 2, md: 4 }, maxWidth: 1240, mx: "auto" }}>
        <Paper
          elevation={0}
          id="dinner"
          role="tabpanel"
          aria-labelledby={`by-${library.id}`}
          data-testid="dinner"
          data-library={library.id}
          sx={{ borderRadius: { xs: 0, sm: "0 14px 14px 14px" }, display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "minmax(0, 1fr) minmax(0, 1fr)" } }}
        >
          <Box sx={{ p: { xs: 2, sm: 4, md: 5 } }}>
            <Box sx={library.components ? tokens : undefined}>{doc(library.components, 500)}</Box>
          </Box>
          <Stack sx={{ p: { xs: 2, sm: 4, md: 5 }, borderColor: "divider", borderStyle: "solid", borderWidth: { xs: "1px 0 0 0", md: "0 0 0 1px" }, gap: 1.5, minWidth: 0 }}>
            <Code text={text} document label="The document’s text" sx={{ flex: "1 1 0", minHeight: 280 }} />
          </Stack>
        </Paper>

        <Box sx={{ px: { xs: 2, sm: 0 }, pb: 10 }}>
          <Section title="An agent writes it, and you watch the page appear" words="xtmd is short, and the compiler tells the agent what is wrong. One fast model was asked for 70 pages with a two-page guide: 60 had no errors at once, and 68 once it had been shown its errors. A page is drawn from its first lines on, while the rest is still being written.">
            <Agent />
          </Section>

          <Section title="Layout is xtmd’s, in every library" words="You say what belongs together. How much room goes where, and what folds on a narrow screen, is worked out, whoever draws it. This is the same dinner, at another width.">
            {/* a phone has no wider to go */}
            <Box sx={{ maxWidth: 560, mb: 2, px: 1.5, display: { xs: "none", md: "block" } }}>
              <Typography variant="body2">Drag it narrower or wider</Typography>
              <Slider aria-label="How wide the page is" value={across} min={288} max={900} step={4} onChange={(_, v) => setAcross(v as number)} valueLabelDisplay="auto" valueLabelFormat={(v) => `${v} wide`} />
            </Box>
            <Paper elevation={0} data-testid="stretch" sx={[{ width: across + 48, maxWidth: "100%", p: 3 }, tokens]}>
              {doc(material, across)}
            </Paper>
            <Typography sx={{ mt: 5, mb: 1.5, maxWidth: "62ch" }}>A page that would break on a phone is not drawn badly. It does not compile, and the error says the way out:</Typography>
            <Paper elevation={0} sx={{ p: { xs: 2, sm: 3 }, maxWidth: 780 }}>
              <Code label="A layout that breaks, and its error" text={BROKEN} sx={{ whiteSpace: "pre-wrap" }} />
            </Paper>
          </Section>

          <Section title="A library is an adapter you install" words="An adapter is an object: the name of a widget, and the component that draws it. The one for Material UI is ready, and draws the documents on this site.">
            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "minmax(0, 1fr) minmax(0, 1fr)" }, gap: 3 }}>
              {[
                ["Use Material UI", ADAPTER],
                ["Or write your own", OTHER],
              ].map(([title, code]) => (
                <Paper key={title} elevation={0} sx={{ p: { xs: 2, sm: 3 }, minWidth: 0 }}>
                  <Typography variant="h3" sx={{ mb: 2 }}>
                    {title}
                  </Typography>
                  <Code label={title} text={code} />
                </Paper>
              ))}
            </Box>
          </Section>

          <Section title="Three ways to put it on the web" words="The same adapter goes into each.">
            <Stack sx={{ borderTop: 1, borderColor: "divider" }}>
              {WAYS.map((w) => (
                <Box
                  key={w.to}
                  sx={{ py: 3, borderBottom: 1, borderColor: "divider", display: "grid", gap: { xs: 1, md: 4 }, gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "11rem minmax(0, 1fr) 16rem auto" }, alignItems: "baseline" }}
                >
                  <Typography variant="h3">{w.name}</Typography>
                  <Typography>{w.words}</Typography>
                  <Typography variant="body2" color="textSecondary">
                    It ships {w.ships}
                  </Typography>
                  <Button href={w.to} variant="outlined" aria-label={`Open ${w.name}`} sx={{ justifySelf: "start" }}>
                    Open
                  </Button>
                </Box>
              ))}
            </Stack>
            <Button href="/playground" variant="contained" disableElevation size="large" sx={{ mt: 5 }}>
              Write a page in the playground
            </Button>
          </Section>
        </Box>
      </Box>
    </>
  );
}

export function Home({ ir }: { ir: Ir }) {
  return (
    <Site>
      <Dinner ir={ir} />
    </Site>
  );
}
