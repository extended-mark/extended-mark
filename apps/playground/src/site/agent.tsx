// Home's second pitch: an answer to a question, half words and half widgets, drawn while it is being written. The reader
// can stop it, and go to any moment of it: what of the answer has come by then, and the page it makes.

import { useEffect, useMemo, useRef, useState } from "react";
import { Box, IconButton, Paper, Slider, Stack, Typography } from "@mui/material";
import PauseIcon from "@mui/icons-material/Pause";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import ReplayIcon from "@mui/icons-material/Replay";
import { XtmdDoc, type Ir } from "@extended-mark/react";
import { Material, material } from "@extended-mark/mui";
import { ask, type PackFile } from "../compiler.js";
import { whole } from "../stream.js";
import blocks from "../../../../examples/blocks/blocks.xtmdpack";
import answer from "../../pages/answer.xtmd";
import { File } from "./code.js";
import { still, useSeen } from "./motion.js";
import { EASE } from "./theme.js";

const ASK = "Why do my photos come out blurry indoors?";
/** The answer in words, as a model writes it. */
const PIECES = answer.match(/\s*\S+/g)!;
const PACKS: PackFile[] = [{ path: "blocks/blocks.xtmdpack", text: blocks }];
/** Between two words, in milliseconds: a little slower than somebody reads. */
const PACE = 45;
const LAST = PIECES.length;

/** The page after each word: the last of it that compiled by then. Told as each is made. */
async function draw(made: (pages: (Ir | undefined)[]) => boolean) {
  const pages: (Ir | undefined)[] = [undefined];
  let text = "";
  let before = "";
  for (const [k, piece] of PIECES.entries()) {
    text += piece;
    const part = k === LAST - 1 ? text : whole(text);
    let page = pages[k];
    if (part && part !== before) {
      const a = await ask({ path: "page.xtmd", text: part, packs: PACKS });
      if ("built" in a && a.built?.ir) page = a.built.ir as unknown as Ir;
      before = part;
    }
    pages.push(page);
    if (!made(pages)) return;
  }
}

export function Agent() {
  const box = useRef<HTMLDivElement>(null);
  const seen = useSeen(box, "0px 0px -20% 0px");
  const pages = useRef<(Ir | undefined)[]>([undefined]);
  /** How many words the compiler has been through: it keeps ahead of what is shown. */
  const [ready, setReady] = useState(0);
  const [n, setN] = useState(0);
  const [playing, setPlaying] = useState(false);

  // the page grows downwards: what was added last is what is read
  const paper = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (playing && paper.current) paper.current.scrollTop = paper.current.scrollHeight;
  }, [playing, n]);
  // the compiler is only fetched by a reader who comes this far
  useEffect(() => {
    if (!seen) return;
    let here = true;
    if (!still()) setPlaying(true);
    void draw((p) => {
      if (!here) return false;
      pages.current = p;
      // told in tens: a word is not worth a drawing of its own
      if (p.length % 10 === 0 || p.length > LAST) setReady(p.length - 1);
      return true;
    }).then(() => here && still() && setN(LAST));
    return () => void (here = false);
  }, [seen]);
  useEffect(() => {
    if (!playing) return;
    if (n >= LAST) return setPlaying(false);
    if (n >= ready) return;
    const next = setTimeout(() => setN(n + 1), n ? PACE : 500);
    return () => clearTimeout(next);
  }, [playing, n, ready]);

  const text = useMemo(() => PIECES.slice(0, n).join(""), [n]);
  // a reader may go further than the compiler has come: the page follows
  const ir = pages.current[Math.min(n, ready)];
  const done = n === LAST && ready === LAST;
  const button = playing ? "Pause" : done ? "Play it again" : "Play";
  return (
    <Box ref={box} data-testid="agent" data-state={done ? "done" : n ? "writing" : "waiting"}>
      <Stack sx={{ alignItems: "center", mb: 3 }}>
        <Box sx={{ bgcolor: "primary.main", color: "primary.contrastText", px: 3, py: 1.75, borderRadius: "22px 22px 6px 22px", maxWidth: 620, lineHeight: 1.5 }}>{ASK}</Box>
      </Stack>
      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "minmax(0, 5fr) minmax(0, 7fr)" }, gridTemplateRows: { md: "600px" } }}>
        <File name="answer.xtmd" label="What the agent writes" text={text} writing={!done && n > 0} numbers={false} wrap sx={{ height: { xs: 220, md: "auto" } }} />
        <Paper ref={paper} variant="outlined" tabIndex={0} role="region" aria-label="The page it makes" data-testid="agent-page" sx={{ p: { xs: 2, sm: 4 }, minHeight: { xs: 400, md: 0 }, overflow: "auto", "& [data-part]": ADDED }}>
          {ir ? (
            <Material>
              <XtmdDoc ir={ir} components={material} page={{ theme: "LIGHT", width: "MEDIUM" }} />
            </Material>
          ) : (
            <Typography color="textSecondary">{n ? "Its first lines set the page up. The page follows." : "The page appears here."}</Typography>
          )}
        </Paper>
      </Box>
      <Stack direction="row" sx={{ mt: 2, gap: { xs: 2, sm: 3 }, alignItems: "center" }}>
        <IconButton
          aria-label={button}
          disabled={!ready}
          onClick={() => {
            if (done) setN(0);
            setPlaying(!playing);
          }}
          sx={{ bgcolor: "primary.main", color: "primary.contrastText", width: 48, height: 48, "&:hover": { bgcolor: "primary.dark" } }}
        >
          {playing ? <PauseIcon /> : done ? <ReplayIcon /> : <PlayArrowIcon />}
        </IconButton>
        <Slider
          aria-label="How much of the answer has come"
          getAriaValueText={() => `${n} of ${LAST} words`}
          disabled={!ready}
          value={n}
          max={LAST}
          sx={{ flex: 1, minWidth: 0 }}
          onChange={(_, v) => {
            setPlaying(false);
            setN(v as number);
          }}
        />
      </Stack>
    </Box>
  );
}

/** A part of the page fades in as it is added. */
const ADDED = { animation: `xtmd-in 500ms ${EASE}`, "@keyframes xtmd-in": { from: { opacity: 0 } }, "@media (prefers-reduced-motion: reduce)": { animation: "none" } };

/** Seventy answers, a dot each, in the order of how soon they were right (tools/score/README.md).
 * TODO: measure again once the guide is better and tools are left out of the prompt, and put the new numbers here. */
const ANSWERS = [
  { count: 60, words: "had no errors at once", colour: "#bd3812" },
  { count: 8, words: "had none after reading their errors once", colour: "#e88a68" },
  { count: 1, words: "after reading them twice", colour: "#f4c3b0" },
  { count: 1, words: "still had one", colour: "transparent" },
];

export function Answers() {
  const box = useRef<HTMLDivElement>(null);
  const seen = useSeen(box);
  const dots = ANSWERS.flatMap((a) => Array.from({ length: a.count }, () => a.colour));
  return (
    <Box ref={box} sx={{ mt: { xs: 6, md: 8 }, display: "grid", gap: { xs: 3, md: 6 }, gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "minmax(0, 7fr) minmax(0, 5fr)" }, alignItems: "center" }}>
      <Box role="img" aria-label="Of 70 answers, 60 had no errors at once, 8 after one correction, 1 after two, and 1 still had one" sx={{ display: "grid", gridTemplateColumns: { xs: "repeat(10, 1fr)", sm: "repeat(14, 1fr)" }, gap: { xs: 1, md: 1.25 } }}>
        {dots.map((c, k) => (
          <Box key={k} sx={{ aspectRatio: "1", borderRadius: "50%", bgcolor: c, border: c === "transparent" ? "2px solid #bd3812" : 0, transition: `transform 600ms ${EASE}`, transitionDelay: `${k * 14}ms`, transform: seen === false ? "scale(0)" : "none" }} />
        ))}
      </Box>
      <Box>
        <Typography variant="h3">70 pages, asked of one fast model</Typography>
        <Stack component="ul" sx={{ listStyle: "none", p: 0, m: 0, mt: 2, gap: 1 }}>
          {ANSWERS.map((a) => (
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
    </Box>
  );
}
