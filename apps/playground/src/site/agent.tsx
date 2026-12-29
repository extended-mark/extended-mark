// Home's second pitch: an answer to a question, half words and half widgets, drawn while it is being written. The reader
// can stop it, and go to any moment of it: what of the answer has come by then, and the page it makes.

import { useEffect, useMemo, useRef, useState } from "react";
import { Box, IconButton, Paper, Slider, Stack, Typography } from "@mui/material";
import EditNoteIcon from "@mui/icons-material/EditNote";
import FactCheckOutlinedIcon from "@mui/icons-material/FactCheckOutlined";
import PauseIcon from "@mui/icons-material/Pause";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import ReplayIcon from "@mui/icons-material/Replay";
import VerifiedOutlinedIcon from "@mui/icons-material/VerifiedOutlined";
import { XtmdDoc, type Ir } from "@extended-mark/react";
import { Material, material } from "@extended-mark/mui";
import { ask, type PackFile } from "../compiler.js";
import { whole } from "../stream.js";
import blocks from "../../../../examples/blocks/blocks.xtmdpack";
import answer from "../../pages/answer.xtmd";
import { File } from "./code.js";
import { Rise, still, useSeen } from "./motion.js";
import { EASE } from "./theme.js";

const ASK = "Why do my photos come out blurry indoors?";
/** The answer in words, as a model writes it. */
const PIECES = answer.match(/\s*\S+/g)!;
const PACKS: PackFile[] = [{ path: "blocks/blocks.xtmdpack", text: blocks }];
/** Between two words, in milliseconds: a little slower than somebody reads. */
const PACE = 45;
const LAST = PIECES.length;

/** The page after each piece: the last of it that compiled by then. */
async function drawn(): Promise<(Ir | undefined)[]> {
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
  }
  return pages;
}

export function Agent() {
  const box = useRef<HTMLDivElement>(null);
  const seen = useSeen(box, "0px 0px -20% 0px");
  const [pages, setPages] = useState<(Ir | undefined)[]>();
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
    void drawn().then((p) => {
      if (!here) return;
      setPages(p);
      if (still()) setN(LAST);
      else setPlaying(true);
    });
    return () => void (here = false);
  }, [seen]);
  useEffect(() => {
    if (!playing) return;
    if (n >= LAST) return setPlaying(false);
    const next = setTimeout(() => setN(n + 1), n ? PACE : 500);
    return () => clearTimeout(next);
  }, [playing, n]);

  const text = useMemo(() => PIECES.slice(0, n).join(""), [n]);
  const ir = pages?.[n];
  const done = n === LAST;
  const button = playing ? "Pause" : done ? "Play it again" : "Play";
  return (
    <Box ref={box} data-testid="agent" data-state={done ? "done" : n ? "writing" : "waiting"}>
      <Stack sx={{ alignItems: "center", mb: 3 }}>
        <Box sx={{ bgcolor: "primary.main", color: "primary.contrastText", px: 3, py: 1.75, borderRadius: "22px 22px 6px 22px", maxWidth: 620, lineHeight: 1.5 }}>{ASK}</Box>
      </Stack>
      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "minmax(0, 5fr) minmax(0, 7fr)" }, gridTemplateRows: { md: "600px" } }}>
        <File name="answer.xtmd" label="What the agent writes" text={text} writing={!done && n > 0} numbers={false} sx={{ height: { xs: 220, md: "auto" } }} />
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
          disabled={!pages}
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
          disabled={!pages}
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

const ROUND = [
  { title: "It writes", words: "A page is short: Markdown, and a line for each widget.", Icon: EditNoteIcon },
  { title: "The compiler checks", words: "An error names the line and the way out, so the agent puts it right itself.", Icon: FactCheckOutlinedIcon },
  { title: "You see what passed", words: "Every page that is drawn has passed. A broken one never gets there.", Icon: VerifiedOutlinedIcon },
];

/** Why what an agent writes can be shown at once. */
export function Checked() {
  return (
    <Rise sx={{ mt: { xs: 6, md: 8 }, display: "grid", gap: { xs: 4, md: 6 }, gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "repeat(3, minmax(0, 1fr))" } }}>
      {ROUND.map(({ title, words, Icon }) => (
        <Box key={title} sx={{ display: "grid", gridTemplateColumns: "auto minmax(0, 1fr)", columnGap: 2 }}>
          <Icon sx={{ fontSize: 34, color: "primary.main" }} />
          <Box>
            <Typography variant="h3">{title}</Typography>
            <Typography color="textSecondary" sx={{ mt: 0.75 }}>
              {words}
            </Typography>
          </Box>
        </Box>
      ))}
    </Rise>
  );
}
