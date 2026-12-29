// Seventy answers of a model, a dot each, in the order of how soon they were right (tools/score/README.md). A dot opens
// its record: the turns it took, what was asked, what was written, the page, and the compiler's word on it. The page is
// compiled here, so the reader doesn't have to take the record's word for it.

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Box, Dialog, IconButton, Stack, Typography } from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import BoltIcon from "@mui/icons-material/Bolt";
import CloseIcon from "@mui/icons-material/Close";
import TouchAppOutlinedIcon from "@mui/icons-material/TouchAppOutlined";
import ErrorIcon from "@mui/icons-material/Error";
import { XtmdDoc, type Ir } from "@extended-mark/react";
import { Material, material } from "@extended-mark/mui";
import { ask, type PackFile } from "../compiler.js";
import blocks from "../../../../examples/blocks/blocks.xtmdpack";
import { Sheet } from "./boxes.js";
import { File, Terminal, type Shown } from "./code.js";
import { useSeen } from "./motion.js";
import { EASE } from "./theme.js";

const PACKS: PackFile[] = [{ path: "blocks/blocks.xtmdpack", text: blocks }];

/** An answer as it was recorded. Nothing of who was asked, where, or with what instructions is in it. */
interface Recorded {
  ask: string;
  turns: { text: string; fenced?: boolean; ms: number; tokens: number; errors: { line: number; column: number; code: string; message: string }[] }[];
}

/** TODO: measure again once the guide is better and tools are left out of the prompt, and put the new answers in
 * recorded/answers.json and their numbers here. */
const KINDS = [
  { count: 59, words: "one shot: no errors at once", colour: "#bd3812" },
  { count: 9, words: "had none after reading their errors once", colour: "#e88a68" },
  { count: 1, words: "after reading them twice", colour: "#f4c3b0" },
  { count: 1, words: "had one that it was never told of", colour: "transparent" },
];
/** The dots that show they can be opened, and when each does, in milliseconds. */
const HINTS: Record<number, number> = { 17: 600, 38: 2100, 24: 3600 };
const DOTS = KINDS.flatMap((a) => Array.from({ length: a.count }, () => a));

export function Answers() {
  const box = useRef<HTMLDivElement>(null);
  const seen = useSeen(box);
  const [open, setOpen] = useState<number>();
  const [opened, setOpened] = useState(false);
  /** The one dot the Tab key comes to: the arrow keys go on from it. */
  const [at, setAt] = useState(0);
  const show = useCallback((k: number) => {
    setAt(k);
    setOpen(k);
  }, []);
  const go = (e: KeyboardEvent<HTMLElement>) => {
    const across = getComputedStyle(e.currentTarget).gridTemplateColumns.split(" ").length;
    const by = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: across, ArrowUp: -across }[e.key];
    if (by === undefined) return;
    e.preventDefault();
    const to = Math.min(DOTS.length - 1, Math.max(0, at + by));
    setAt(to);
    (e.currentTarget.children[to] as HTMLElement).focus();
  };
  return (
    <Box ref={box} data-testid="answers" sx={{ mt: { xs: 6, md: 8 }, display: "grid", gap: { xs: 3, md: 6 }, gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "minmax(0, 7fr) minmax(0, 5fr)" }, alignItems: "center" }}>
      <Box>
        {/* that they can be opened: said, and shown by one dot after another, until a reader has opened one */}
        <Stack direction="row" sx={{ alignItems: "center", gap: 1, mb: 2.5, typography: "h5" }}>
          <TouchAppOutlinedIcon sx={{ color: "primary.main" }} />
          Click a dot to open its test
        </Stack>
        <Box role="group" aria-label="The 70 answers" data-hint={seen && !opened ? "moving" : undefined} onKeyDown={go} sx={{ display: "grid", gridTemplateColumns: { xs: "repeat(10, 1fr)", sm: "repeat(14, 1fr)" }, gap: { xs: 1, md: 1.25 } }}>
          {DOTS.map(({ colour, words }, k) => (
            <Box
              key={k}
              component="button"
              type="button"
              tabIndex={k === at ? 0 : -1}
              aria-label={`Answer ${k + 1}: ${words}`}
              onClick={() => {
                setAt(k);
                setOpen(k);
                setOpened(true);
              }}
              sx={{ aspectRatio: "1", p: 0, minWidth: 0, borderRadius: "50%", cursor: "pointer", bgcolor: colour, border: colour === "transparent" ? "2px solid #bd3812" : 0, transition: seen ? `transform 200ms ${EASE}` : `transform 600ms ${EASE} ${k * 14}ms`, transform: seen === false ? "scale(0)" : "none", "&:hover": { transform: "scale(1.18)" },
                ...(k in HINTS ? { "[data-hint=moving] &": { animation: `ring 4500ms ease-out ${HINTS[k]}ms infinite` }, "[data-hint=moving]:hover &": { animation: "none" }, "@keyframes ring": { "0%": { boxShadow: "0 0 0 0 #bd3812b0" }, "22%, 100%": { boxShadow: "0 0 0 16px #bd381200" } }, "@media (prefers-reduced-motion: reduce)": { "[data-hint=moving] &": { animation: "none" } } } : {}), "&:focus-visible": { outline: "3px solid #161b25", outlineOffset: 2 } }}
            />
          ))}
        </Box>
      </Box>
      <Box>
        <Typography variant="h3">70 pages, asked of one fast model</Typography>
        <Stack component="ul" sx={{ listStyle: "none", p: 0, m: 0, mt: 2, gap: 1 }}>
          {KINDS.map((a) => (
            <Stack component="li" key={a.words} direction="row" sx={{ alignItems: "baseline", gap: 1.5 }}>
              <Box component="span" sx={{ fontWeight: 700, minWidth: "1.6em", textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
                {a.count}
              </Box>
              <Box aria-hidden sx={{ width: 12, height: 12, borderRadius: "50%", bgcolor: a.colour, border: a.colour === "transparent" ? "2px solid #bd3812" : 0, flex: "none" }} />
              {a.words}
            </Stack>
          ))}
        </Stack>
      </Box>
      <Dialog open={open !== undefined} onClose={() => setOpen(undefined)} maxWidth={false} aria-labelledby="answer-title" slotProps={{ paper: { sx: { borderRadius: "14px", m: 0, width: "95vw", height: "95vh", maxWidth: "none", maxHeight: "none", "@supports (height: 1dvh)": { height: "95dvh" } } } }}>
        {open === undefined ? null : (
          <Answer
            k={open}
            onGo={show}
            onClose={() => setOpen(undefined)}
          />
        )}
      </Dialog>
    </Box>
  );
}

const TURNS = ["One shot", "Two turns", "Three turns"];

/** The turns, a dot each, in the colour of how it ended. With more than one, a dot shows what was written in its turn. */
const Turns = ({ turns, n, onChoose }: { turns: Recorded["turns"]; n: number; onChoose: (n: number) => void }) => (
  <Stack role="group" aria-label="The turns it took" direction="row" sx={{ mr: "auto", ml: 1 }}>
    {turns.map((x, k) => (
      <Box
        key={k}
        component="button"
        type="button"
        data-turn={k + 1}
        disabled={turns.length === 1}
        aria-pressed={turns.length > 1 ? k === n : undefined}
        aria-label={`Turn ${k + 1}: ${x.errors.length || "no"} error${x.errors.length === 1 ? "" : "s"}`}
        title={`Turn ${k + 1}: ${x.errors.length || "no"} error${x.errors.length === 1 ? "" : "s"}`}
        onClick={() => onChoose(k)}
        // the dot is small, and what is pressed isn't
        sx={{ width: 30, height: 40, p: 0, border: 0, bgcolor: "transparent", display: "grid", placeItems: "center", cursor: turns.length > 1 ? "pointer" : "default", color: x.errors.length ? "error.main" : "success.main", "&::before": { content: '""', width: 14, height: 14, borderRadius: "50%", bgcolor: "currentColor", ...(turns.length > 1 && k === n ? { boxShadow: "0 0 0 3px #eef1f6, 0 0 0 5px currentColor" } : {}) }, "&:focus-visible": { outline: "3px solid #161b25", borderRadius: 1 } }}
      />
    ))}
  </Stack>
);

function Answer({ k, onGo, onClose }: { k: number; onGo: (k: number) => void; onClose: () => void }) {
  const [all, setAll] = useState<Recorded[]>();
  /** The turn that is looked at, of the answer it was chosen in: the last, until another is. */
  const [chosen, setChosen] = useState<{ k: number; n: number }>();
  const [made, setMade] = useState<{ of: string; ir?: Ir; failed?: string }>();
  useEffect(() => {
    let here = true;
    void import("../recorded/answers.json").then((m) => here && setAll(m.default as Recorded[]));
    return () => void (here = false);
  }, []);
  // left and right go from answer to answer, but where they already mean something: in a field, a slider, a choice
  useEffect(() => {
    const go = (e: globalThis.KeyboardEvent) => {
      const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (!by || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if ((e.target as Element).closest?.("input:not([type=checkbox]), textarea, select, [role=slider], [role=option], [role=tab], [role=radio]")) return;
      const to = k + by;
      if (to < 0 || to >= DOTS.length) return;
      e.preventDefault();
      onGo(to);
    };
    addEventListener("keydown", go);
    return () => removeEventListener("keydown", go);
  }, [k, onGo]);
  const a = all?.[k];
  const n = chosen?.k === k ? chosen.n : a ? a.turns.length - 1 : 0;
  const turn = a?.turns[n];
  const text = turn?.text;
  // compiled here, not taken from the record
  useEffect(() => {
    if (text === undefined) return;
    let here = true;
    void ask({ path: "page.xtmd", text, packs: PACKS }).then((r) => {
      if (here) setMade("built" in r && r.built ? { of: text, ir: r.built.ir as unknown as Ir | undefined } : { of: text, failed: "The compiler couldn’t be loaded." });
    });
    return () => void (here = false);
  }, [text]);
  const page = made?.of === text ? made : undefined;
  // how it ended is told first: right in one turn, right in more, or not right
  const wrong = !!a?.turns.at(-1)!.errors.length;
  const shot = a?.turns.length === 1 && !wrong;
  const lines: Shown[] = [{ type: "xtmd check page.xtmd" }];
  if (turn) {
    for (const e of turn.errors.slice(0, 3)) lines.push({ says: `page.xtmd:${e.line}:${e.column}: error[${e.code}]`, tone: "bad" }, { says: e.message });
    if (turn.errors.length > 3) lines.push({ says: `and ${turn.errors.length - 3} more` });
    if (!turn.errors.length) lines.push({ says: "page.xtmd: clean", tone: "good" });
  }
  return (
    <Box data-testid="answer" data-turns={a?.turns.length} sx={{ p: { xs: 2, sm: 3 }, bgcolor: "#eef1f6", height: "100%", display: "flex", flexDirection: "column", gap: 2 }}>
      <Stack direction="row" sx={{ alignItems: "center", gap: 0.5, flex: "none" }}>
        <Stack id="answer-title" component="h2" direction="row" sx={{ m: 0, mr: a ? 0 : "auto", whiteSpace: "nowrap", alignItems: "center", gap: 1, typography: "h3" }}>
          {shot ? <BoltIcon sx={{ color: "primary.main", fontSize: 30 }} /> : null}
          {wrong ? <ErrorIcon sx={{ color: "error.main", fontSize: 30 }} /> : null}
          {!a ? "Opening" : wrong ? "Ended with an error" : TURNS[a.turns.length - 1]}
        </Stack>
        {a ? <Turns turns={a.turns} n={n} onChoose={(to) => setChosen({ k, n: to })} /> : null}
        <Typography color="textSecondary" sx={{ mr: 1, whiteSpace: "nowrap" }}>
          {k + 1} of {DOTS.length}
        </Typography>
        <IconButton aria-label="The answer before" disabled={!k} onClick={() => onGo(k - 1)}>
          <ArrowBackIcon />
        </IconButton>
        <IconButton aria-label="The next answer" disabled={k === DOTS.length - 1} onClick={() => onGo(k + 1)}>
          <ArrowForwardIcon />
        </IconButton>
        <IconButton aria-label="Close" onClick={onClose}>
          <CloseIcon />
        </IconButton>
      </Stack>
      {a && turn ? (
        <>
          {/* what was asked and written, and the page, each go up and down by themselves: on a phone they are one */}
          <Box key={`${k} ${n}`} data-testid="answer-body" sx={{ flex: 1, minHeight: 0, display: { xs: "block", md: "grid" }, overflow: { xs: "auto", md: "hidden" }, gap: 2, gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gridTemplateRows: "minmax(0, 1fr)", "& > *": { overflow: { md: "auto" } } }}>
            <Stack data-testid="answer-written" tabIndex={0} role="region" aria-label="What was asked and written" sx={{ gap: 2, minWidth: 0, mb: { xs: 2, md: 0 }, "& > *": { flex: "none" } }}>
              <Box sx={{ alignSelf: "flex-end", bgcolor: "primary.main", color: "primary.contrastText", px: 2.5, py: 1.5, borderRadius: "18px 18px 6px 18px", ml: { sm: 4 } }}>{a.ask}</Box>
              <File name="page.xtmd" text={turn.text} label={`What it wrote in turn ${n + 1}`} at={turn.errors[0] && { line: turn.errors[0].line, tone: "bad" }} />
              {turn.fenced ? (
                <Typography variant="body2" color="textSecondary">
                  It came in a code fence, which was taken off.
                </Typography>
              ) : null}
            </Stack>
            <Sheet data-testid="answer-page" tabIndex={0} role="region" aria-label="The page it makes">
              {page?.ir ? (
                <Material>
                  <XtmdDoc ir={page.ir} components={material} page={{ theme: "LIGHT", width: "MEDIUM" }} />
                </Material>
              ) : (
                <Typography color="textSecondary">{!page ? "Compiling it" : (page.failed ?? "No page: it doesn’t compile.")}</Typography>
              )}
            </Sheet>
          </Box>
          <Terminal label={`What the compiler said of turn ${n + 1}`} lines={lines} sx={{ flex: "none", maxHeight: "28%" }} />
        </>
      ) : null}
    </Box>
  );
}
