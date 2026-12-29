// Home's second pitch: an answer to a question, half words and half widgets, drawn while it is being written. The reader
// can stop it, and go to any moment of it: what of the answer has come by then, and the page it makes.

import { useEffect, useMemo, useRef, useState } from "react";
import { Box, IconButton, Slider, Stack, Typography } from "@mui/material";
import { Sheet } from "./boxes.js";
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
import { Paused, still, useSeen } from "./motion.js";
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
  /** The pointer is over it: what is being read stands still, until the reader leaves or says to go on. */
  const [over, setOver] = useState(false);
  /** Told to go on although the pointer is there. */
  const told = useRef(false);
  const held = playing && over;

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
    if (!playing || held) return;
    if (n >= LAST) return setPlaying(false);
    if (n >= ready) return;
    const next = setTimeout(() => setN(n + 1), n ? PACE : 500);
    return () => clearTimeout(next);
  }, [playing, held, n, ready]);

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
      <Box
        data-testid="agent-panes"
        // only a mouse that moves there: a finger can't be over it, and a page scrolled under a resting mouse isn't pointed at
        onPointerMove={(e) => e.pointerType === "mouse" && (e.movementX || e.movementY) && !told.current && setOver(true)}
        onPointerLeave={() => {
          told.current = false;
          setOver(false);
        }}
        sx={{ position: "relative", display: "grid", gap: 2, gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "minmax(0, 5fr) minmax(0, 7fr)" }, gridTemplateRows: { md: "600px" } }}
      >
        {held ? <Paused component="button" aria-label="Paused: go on" onClick={() => {
              told.current = true;
              setOver(false);
            }}
            sx={{ top: "auto", bottom: 16, transform: "translateX(-50%)", cursor: "pointer", "&:hover": { bgcolor: "#161b25" } }} /> : null}
        <File name="answer.xtmd" label="What the agent writes" text={text} writing={!done && n > 0} numbers={false} wrap sx={{ height: { xs: 220, md: "auto" } }} />
        <Sheet ref={paper} variant="outlined" tabIndex={0} role="region" aria-label="The page it makes" data-testid="agent-page" sx={{ minHeight: { xs: 400, md: 0 }, overflow: "auto", "& [data-part]": ADDED }}>
          {ir ? (
            <Material>
              <XtmdDoc ir={ir} components={material} page={{ theme: "LIGHT", width: "MEDIUM" }} />
            </Material>
          ) : (
            <Typography color="textSecondary">{n ? "Its first lines set the page up. The page follows." : "The page appears here."}</Typography>
          )}
        </Sheet>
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
