// The first page: one document, and the library that draws it changed under the reader's hands.

import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { Accordion, AccordionDetails, AccordionSummary, Box, Button, Paper, Slider, Stack, Typography } from "@mui/material";
import EastIcon from "@mui/icons-material/East";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import WestIcon from "@mui/icons-material/West";
import { XtmdDoc, type Input, type Ir, type XtmdDocProps } from "@extended-mark/react";
import { Material, material } from "@extended-mark/mui";
import { widthOf } from "../host.js";
import text from "../../pages/home.xtmd";
import party from "../../pages/party.xtmd";
import { Band, Bar, Footer, MaterialSign, Site } from "./shell.js";
import { Agent, Checked } from "./agent.js";
import { File, Terminal, type Shown } from "./code.js";
import { Rise, still, useSeen } from "./motion.js";
import { Shadcn, shadcn } from "./shadcn/adapter.js";
import { components as materialComponents } from "./steps/material.js";
import materialList from "./steps/material.tsx?text";
import { Pairs, Parts } from "./steps/shown.js";
import { components as shadcnComponents } from "./steps/shadcn.js";
import shadcnList from "./steps/shadcn.tsx?text";
import { EASE } from "./theme.js";
import { Ways } from "./ways.js";

/** A page that doesn't compile, what the compiler says of it, and the line that puts it right (build.mjs asks it). */
interface Broken {
  path: string;
  claim: string;
  text: string;
  line: number;
  column: number;
  code: string;
  message: string;
  fix: string;
}
export interface Given {
  ir: Ir;
  /** The small page of the steps. */
  party: Ir;
  broken: Broken[];
}

/** shadcn/ui's two strokes. */
const ShadcnSign = () => (
  <svg viewBox="0 0 256 256" width="22" height="22" aria-hidden fill="none" stroke="currentColor" strokeWidth="24" strokeLinecap="round">
    <path d="M208 128l-80 80M192 40L40 192" />
  </svg>
);

type Width = ReturnType<typeof widthOf>;
type Draw = (l: Library, width: Width) => ReactNode;
interface Library {
  id: string;
  name: string;
  Sign: (p: { plain: boolean }) => ReactNode;
  Around: (p: { children: ReactNode }) => ReactNode;
  components: XtmdDocProps["components"];
}
const LIBRARIES: Library[] = [
  { id: "material", name: "Material UI", Sign: MaterialSign, Around: Material, components: material },
  { id: "shadcn", name: "shadcn/ui", Sign: ShadcnSign, Around: Shadcn, components: shadcn },
];

/** One of the two libraries: the tabs over the dinner, and over the steps. */
function Libraries({ at, onChange, name, controls, onBand = false }: { at: number; onChange: (k: number) => void; name: string; controls: string; onBand?: boolean }) {
  return (
    <Stack role="tablist" aria-label={name} direction="row" sx={{ position: "relative", flex: { xs: "1 0 100%", sm: "none" }, isolation: "isolate", ...(onBand ? {} : { bgcolor: "#dfe5ee", borderRadius: "14px", p: 0.5 }) }}>
      {/* the paper under the chosen one slides to it */}
      <Box aria-hidden sx={{ position: "absolute", zIndex: -1, top: onBand ? 0 : 4, bottom: onBand ? 0 : 4, left: onBand ? 0 : 4, width: onBand ? "50%" : "calc(50% - 4px)", bgcolor: "background.paper", borderRadius: onBand ? "14px 14px 0 0" : "10px", transform: `translateX(${at * 100}%)`, transition: `transform 450ms ${EASE}`, "@media (prefers-reduced-motion: reduce)": { transition: "none" } }} />
      {LIBRARIES.map((l, k) => (
        <Button
          key={l.id}
          id={`${controls}-by-${l.id}`}
          role="tab"
          aria-selected={k === at}
          aria-controls={controls}
          tabIndex={k === at ? 0 : -1}
          color="inherit"
          startIcon={<l.Sign plain={onBand && k !== at} />}
          onClick={() => onChange(k)}
          onKeyDown={(e) => {
            if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
            const next = (k + 1) % LIBRARIES.length;
            onChange(next);
            document.getElementById(`${controls}-by-${LIBRARIES[next].id}`)?.focus();
          }}
          sx={{ typography: "h6", flex: "1 1 0", minWidth: { sm: 184 }, px: { xs: 1, sm: 3 }, height: onBand ? 56 : 48, whiteSpace: "nowrap", transition: "color 250ms", color: k === at || !onBand ? "text.primary" : "inherit", "&:hover": { bgcolor: "transparent" }, "& .MuiButton-startIcon": { mr: 1.25 } }}
        >
          {l.name}
        </Button>
      ))}
    </Stack>
  );
}

const WIDE = { maxWidth: 1240, mx: "auto", px: { xs: 2, md: 4 } } as const;

function Section({ title, words, children, tint = false, centered = false }: { title: string; words?: ReactNode; children: ReactNode; tint?: boolean; centered?: boolean }) {
  return (
    <Box component="section" sx={{ py: { xs: 8, md: 12 }, bgcolor: tint ? "#fff3ee" : undefined }}>
      <Box sx={WIDE}>
        <Rise sx={{ mb: words ? { xs: 4, md: 6 } : 3, ...(centered ? { textAlign: "center", "& > *": { mx: "auto" } } : {}) }}>
          <Typography variant="h2" sx={{ maxWidth: "24ch", textWrap: "balance" }}>
            {title}
          </Typography>
          {words ? (
            <Typography color="textSecondary" sx={{ mt: 1.5, maxWidth: "60ch", textWrap: "pretty" }}>
              {words}
            </Typography>
          ) : null}
        </Rise>
        {children}
      </Box>
    </Box>
  );
}

/** The brand's frame, M and arrow, drawn on the band as the page opens. */
const Drawn = () => (
  <Box
    component="svg"
    viewBox="0 0 208 128"
    aria-hidden
    fill="none"
    stroke="#fff"
    strokeWidth="1.6"
    strokeLinejoin="round"
    sx={{
      position: "absolute",
      left: "calc(50% + 370px)",
      top: 96,
      width: 600,
      opacity: 0.3,
      display: { xs: "none", md: "block" },
      "& > *": { strokeDasharray: 1, animation: `draw 2400ms ${EASE} both` },
      "& > :nth-of-type(2)": { animationDelay: "350ms" },
      "@keyframes draw": { from: { strokeDashoffset: 1 }, to: { strokeDashoffset: 0 } },
      "@media (prefers-reduced-motion: reduce)": { "& > *": { animation: "none" } },
    }}
  >
    <rect x="5" y="5" width="198" height="118" rx="12" pathLength={1} />
    <path d="M30 98V30h20l20 25 20-25h20v68H90V59L70 84 50 59v39z" pathLength={1} />
    <path d="M155 98l-30-33h20V30h20v35h20z" pathLength={1} />
  </Box>
);

/** The first words and what follows them, risen into place as the page opens. */
const opening = (k: number) => ({ animation: `up 900ms ${EASE} ${k * 90}ms both`, "@keyframes up": { from: { opacity: 0, transform: "translateY(28px)" } }, "@media (prefers-reduced-motion: reduce)": { animation: "none" } });

const NARROW = 320;
const WIDEST = 900;

const nudge = (to: number) => ({
  fontSize: 34,
  color: "primary.main",
  "[data-hint=moving] &": { animation: `nudge${to < 0 ? "Left" : "Right"} 1500ms ${EASE} infinite` },
  [`@keyframes nudge${to < 0 ? "Left" : "Right"}`]: { "0%": { transform: "none", opacity: 1 }, "55%": { transform: `translateX(${to}px)`, opacity: 0.35 }, "100%": { transform: "none", opacity: 1 } },
  "@media (prefers-reduced-motion: reduce)": { "[data-hint=moving] &": { animation: "none" } },
});

/** The dinner in a page of its own, which the reader makes narrower and wider: by its edges, or with the slider. */
function Widths({ doc }: { doc: Draw }) {
  const box = useRef<HTMLDivElement>(null);
  const seen = useSeen(box, "0px 0px -35% 0px");
  const [across, setAcross] = useState(620);
  const [dragged, setDragged] = useState(false);
  // drawn again when what it shows changes, not at every pixel: its frames fit it to the width by themselves
  const kind = widthOf(across);
  const page = useMemo(() => doc(LIBRARIES[0], kind), [doc, kind]);
  const held = useRef<{ x: number; width: number; side: number }>(undefined);
  const set = (v: number) => {
    setDragged(true);
    setAcross(Math.round(Math.min(WIDEST, Math.max(NARROW, v))));
  };
  // for a hand: the slider does the same for the keyboard
  const edge = (side: 1 | -1) => (
    <Box
      aria-hidden
      data-edge={side < 0 ? "left" : "right"}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        held.current = { x: e.clientX, width: across, side };
      }}
      // the page stays in the middle, so each edge moves by half of what it grows
      onPointerMove={(e) => held.current && set(held.current.width + 2 * held.current.side * (e.clientX - held.current.x))}
      onPointerUp={() => (held.current = undefined)}
      onPointerCancel={() => (held.current = undefined)}
      sx={{ flex: "none", width: 32, cursor: "ew-resize", touchAction: "none", display: { xs: "none", md: "grid" }, placeItems: "center", "&::before": { content: '""', width: 6, height: 72, borderRadius: 3, bgcolor: "#de8f78", transition: "background-color 200ms" }, "&:hover::before, &:active::before": { bgcolor: "primary.main" } }}
    />
  );
  return (
    <Box ref={box} data-hint={seen && !dragged ? "moving" : "still"}>
      {/* a phone has no wider to go */}
      <Box sx={{ display: { xs: "none", md: "block" } }}>
        <Stack direction="row" sx={{ justifyContent: "center", alignItems: "center", gap: 3, mb: 4, typography: "h5" }}>
          <WestIcon sx={nudge(-26)} />
          Try dragging the page
          <EastIcon sx={nudge(26)} />
        </Stack>
        <Box sx={{ maxWidth: 560, mx: "auto", mb: 4, px: 2 }}>
          <Slider
            aria-label="How wide the page is"
            value={across}
            min={NARROW}
            max={WIDEST}
            step={4}
            marks={[
              { value: NARROW, label: "Phone" },
              { value: 620, label: "Tablet" },
              { value: WIDEST, label: "Laptop" },
            ]}
            onChange={(_, v) => set(v as number)}
          />
        </Box>
      </Box>
      {/* the handles stand beside the page, in one line with it, so they are where its edges are at every moment */}
      <Box sx={{ display: "flex", justifyContent: "center" }}>
        {edge(-1)}
        <Paper elevation={0} data-testid="stretch" style={{ width: across + 48 }} sx={{ flex: "0 1 auto", minWidth: 0, p: 3 }}>
          {page}
        </Paper>
        {edge(1)}
      </Box>
    </Box>
  );
}

function Errors({ broken }: { broken: Broken[] }) {
  const [open, setOpen] = useState(0);
  return (
    <Box>
      {broken.map((b, k) => {
        const shown: Shown[] = [{ type: `xtmd check ${b.path}` }, { says: `${b.path}:${b.line}:${b.column}: error[${b.code}]`, tone: "bad" }, { says: b.message }];
        const right = b.text.split("\n");
        right[b.line - 1] = b.fix;
        return (
          <Accordion key={b.path} disableGutters elevation={0} expanded={open === k} onChange={(_, on) => setOpen(on ? k : -1)} slotProps={{ transition: { unmountOnExit: false } }} sx={{ bgcolor: "background.paper", mb: 1.5, borderRadius: "14px !important", "&::before": { display: "none" } }}>
            <AccordionSummary expandIcon={<ExpandMoreIcon />} aria-controls={`error-${k}`} id={`error-${k}-title`} sx={{ px: { xs: 2, md: 3 }, minHeight: 72 }}>
              <Typography component="span" variant="h5">
                {b.claim}
              </Typography>
            </AccordionSummary>
            <AccordionDetails sx={{ px: { xs: 2, md: 3 }, pb: 3, pt: 0, display: "grid", gap: 2, gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "minmax(0, 1fr) minmax(0, 1fr)" }, alignItems: "start" }}>
              <File name={b.path} text={b.text} at={{ line: b.line, tone: "bad" }} label={`${b.path}, with the line that is wrong`} />
              <Stack sx={{ gap: 2, minWidth: 0 }}>
                <Terminal label={`What the compiler says of ${b.path}`} lines={shown} />
                <File name={b.path} text={right.slice(Math.max(0, b.line - 1), b.line).join("\n")} numbers={false} at={{ line: 1, tone: "good" }} label={`${b.path}, line ${b.line} put right`} />
                <Typography variant="body2" color="textSecondary">
                  Line {b.line} put right, and the page compiles.
                </Typography>
              </Stack>
            </AccordionDetails>
          </Accordion>
        );
      })}
    </Box>
  );
}

interface Step {
  title: string;
  words: string;
  /** Under the words: the same thing seen. */
  shown?: ReactNode;
  code: ReactNode;
}
const APP = `import { XtmdDoc } from "@extended-mark/react";
import { components } from "./components";
import party from "./party.ir.json";

export const Party = () => (
  <XtmdDoc ir={party} components={components} />
);`;

/** The steps for a library: the list is the reader's own file, and the one shown is the one that draws the last step. */
const steps = (library: "Material UI" | "shadcn/ui", list: string, result: ReactNode): Step[] => [
  {
    title: "Install Extended Mark",
    words: `Only xtmd itself. ${library} is in your app already.`,
    code: <Terminal label="Installing Extended Mark" lines={[{ type: "npm install @extended-mark/react @extended-mark/widgets" }, { type: "npm install --save-dev extended-mark" }]} />,
  },
  {
    title: "List your components",
    words: "Say which of your components draws which widget. You write the list once, and it stays yours. A widget you leave out is drawn plainly.",
    shown: <Pairs library={library === "Material UI" ? "material" : "shadcn"} />,
    code: <File name="components.tsx" text={list} />,
  },
  {
    title: "Write the page",
    words: "Markdown, and widgets where you want them. No spacing, no widths and no styles.",
    shown: (
      <Parts
        parts={[
          { lines: "1–3", is: "State:", says: "what the page remembers" },
          { lines: "5–7", is: "Words:", says: "Markdown, with a value in it" },
          { lines: "9–12", is: "A widget:", says: "your button, and what it does" },
        ]}
      />
    ),
    code: <File name="party.xtmd" text={party} />,
  },
  {
    title: "Compile it",
    words: "The compiler checks the page and its layout, and writes the file your app draws.",
    code: <Terminal label="Compiling the page" lines={[{ type: "npx xtmd compile party.xtmd --out src/party.ir.json" }]} />,
  },
  {
    title: "Pass the list to the page",
    words: "That is all. This is the page those files make.",
    shown: (
      <Paper elevation={0} data-testid="result" sx={{ p: 3 }}>
        {result}
      </Paper>
    ),
    code: <File name="Party.tsx" text={APP} />,
  },
];

function Steps({ ir }: { ir: Ir }) {
  const [at, setAt] = useState(0);
  const page = (components: XtmdDocProps["components"]) => <XtmdDoc ir={ir} components={components} page={{ theme: "LIGHT", width: "MEDIUM" }} />;
  const all = [
    // a page's own colours are the app's, as in any app that sets core's tokens
    () => steps("Material UI", materialList, <Material>{page(materialComponents)}</Material>),
    () => steps("shadcn/ui", shadcnList.replace("../shadcn/ui/button.js", "@/components/ui/button"), <Shadcn>{page(shadcnComponents)}</Shadcn>),
  ][at]();
  return (
    <Box>
      <Box sx={{ display: "flex", mb: { xs: 4, md: 6 } }}>
        <Libraries at={at} onChange={setAt} name="The library to add" controls="steps" />
      </Box>
      <Box id="steps" role="tabpanel" aria-labelledby={`steps-by-${LIBRARIES[at].id}`} data-testid="steps">
        <Box component="ol" sx={{ listStyle: "none", m: 0, p: 0 }}>
          {all.map((s, k) => (
            <Box component="li" key={`${at} ${s.title}`} sx={{ position: "relative", pl: { xs: 6, md: 8 }, pb: k === all.length - 1 ? 0 : { xs: 5, md: 6 } }}>
              {k === all.length - 1 ? null : <Box aria-hidden sx={{ position: "absolute", left: { xs: 17, md: 21 }, top: 44, bottom: 0, width: 2, bgcolor: "#f3b9a4" }} />}
              <Box aria-hidden sx={{ position: "absolute", left: 0, top: 0, width: { xs: 36, md: 44 }, height: { xs: 36, md: 44 }, borderRadius: "50%", bgcolor: "primary.main", color: "primary.contrastText", display: "grid", placeItems: "center", typography: "h6" }}>
                {k + 1}
              </Box>
              <Rise sx={{ display: "grid", gap: { xs: 2, md: 6 }, gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "minmax(0, 4fr) minmax(0, 7fr)" } }}>
                <Box sx={{ pt: { xs: 0.5, md: 1 } }}>
                  <Typography variant="h3">{s.title}</Typography>
                  <Typography color="textSecondary" sx={{ mt: 1, maxWidth: "44ch" }}>
                    {s.words}
                  </Typography>
                  {s.shown ? <Box sx={{ mt: 3 }}>{s.shown}</Box> : null}
                </Box>
                <Box sx={{ minWidth: 0 }}>{s.code}</Box>
              </Rise>
            </Box>
          ))}
        </Box>
      </Box>
    </Box>
  );
}

function Landing({ ir, party, broken }: Given) {
  const [at, setAt] = useState(0);
  // one $state for every drawing of it: what is filled in stays, whichever library draws it
  const [state, setState] = useState<Record<string, Input>>();
  const library = LIBRARIES[at];
  const doc = useCallback<Draw>(
    ({ Around, components }, width) => (
      <Around>
        <XtmdDoc ir={ir} state={state} onStateChange={setState} components={components} page={{ theme: "LIGHT", width }} />
      </Around>
    ),
    [ir, state],
  );
  // the other library's drawing is wiped over this one's, piece on piece: the layout doesn't move
  const change = (k: number) => {
    if (k === at) return;
    if (!document.startViewTransition || still()) return setAt(k);
    document.startViewTransition(() => flushSync(() => setAt(k)));
  };
  return (
    <>
      <Band sx={{ position: "relative", overflow: "hidden" }}>
        <Drawn />
        <Box sx={{ position: "relative" }}>
          <Bar path="/" />
          <Box sx={{ ...WIDE, pt: { xs: 5, md: 8 } }}>
            <Typography variant="h1" sx={{ textWrap: "balance" }}>
              <Box component="span" sx={{ display: "inline-block", ...opening(0) }}>
                One document.
              </Box>{" "}
              <Box component="span" sx={{ display: "inline-block", ...opening(1) }}>
                Any component library.
              </Box>
            </Typography>
            <Typography sx={{ mt: 2.5, mb: { xs: 4, md: 6 }, maxWidth: "54ch", fontSize: "1.125rem", fontWeight: 500, ...opening(2) }}>
              xtmd lays the page out and checks that it holds on every screen. Your library draws the pieces. Try another one: what you fill in stays.
            </Typography>
            <Box sx={{ display: "flex", ...opening(3) }}>
              <Libraries at={at} onChange={change} name="Drawn by" controls="dinner" onBand />
            </Box>
          </Box>
        </Box>
      </Band>
      <Box component="main">
        <Box sx={{ ...WIDE, px: { xs: 0, sm: 2, md: 4 } }}>
          <Paper
            elevation={0}
            id="dinner"
            role="tabpanel"
            aria-labelledby={`dinner-by-${library.id}`}
            data-testid="dinner"
            data-library={library.id}
            sx={{ borderRadius: { xs: 0, sm: "0 0 14px 14px" }, display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "minmax(0, 1fr) minmax(0, 1fr)" } }}
          >
            <Box sx={{ p: { xs: 2, sm: 4, md: 5 }, viewTransitionName: "dinner" }}>{doc(library, "NARROW")}</Box>
            <Stack sx={{ p: { xs: 2, md: 3 }, minWidth: 0 }}>
              <File name="dinner.xtmd" text={text} label="The document’s text" sx={{ flex: "1 1 0", minHeight: { xs: 320, md: 420 } }} />
            </Stack>
          </Paper>
        </Box>

        <Section title="An agent writes it, and you watch the page appear" words="Ask, and the answer comes back as words with controls among them, drawn from the first lines on while the rest is still being written. Stop it anywhere, and use it.">
          <Agent />
          <Checked />
        </Section>

        <Section tint centered title="Layout is xtmd’s, in every library">
          <Widths doc={doc} />
        </Section>

        <Section title="A page that would break doesn’t compile" words="Nobody finds it on their phone a week later. The compiler names the line, says what is wrong, and says the way out.">
          <Errors broken={broken} />
        </Section>

        <Section tint title="Bring your own library" words="You pass xtmd a list: which of your components draws which widget. Any library fits, and so do components of your own.">
          <Steps ir={party} />
        </Section>

        <Section title="Three ways to put it on the web" words="The page and your list stay the same. What differs is where the work is done.">
          <Ways />
        </Section>
      </Box>
      <Band sx={{ position: "relative", overflow: "hidden" }}>
        <Drawn />
        <Box component="section" sx={{ ...WIDE, position: "relative", py: { xs: 9, md: 14 } }}>
          <Rise>
            <Typography variant="h1" component="h2" sx={{ maxWidth: "14ch", textWrap: "balance" }}>
              Write your first page
            </Typography>
            <Typography sx={{ mt: 2.5, maxWidth: "48ch", fontSize: "1.125rem", fontWeight: 500 }}>Change an example and watch it follow. It runs in your browser, so there is nothing to install.</Typography>
            <Button href="/playground" size="large" endIcon={<EastIcon />} sx={{ mt: 4, px: 3.5, height: 56, fontSize: "1.0625rem", color: "primary.main", bgcolor: "#fff", "&:hover": { bgcolor: "#ffe9e1" } }}>
              Open the playground
            </Button>
          </Rise>
        </Box>
      </Band>
      <Footer />
    </>
  );
}

export function Home(given: Given) {
  return (
    <Site>
      <Landing {...given} />
    </Site>
  );
}
