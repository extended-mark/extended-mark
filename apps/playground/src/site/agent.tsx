// Home's second pitch: a model's answer, recorded with its times, drawn again as it came.

import { useEffect, useRef, useState } from "react";
import { Box, Button, Paper, Stack, Typography } from "@mui/material";
import ReplayIcon from "@mui/icons-material/Replay";
import { ask, type PackFile } from "../compiler.js";
import recorded from "../recorded/poll.json";
import { Arriving } from "./arriving.js";
import { Code } from "./code.js";

const PIECES = recorded.pieces as [number, string][];
/** Written in half a second, which nobody can follow. */
const SLOWER = 10;

export function Agent() {
  const [n, setN] = useState(0);
  const [run, setRun] = useState(0);
  const [packs, setPacks] = useState<PackFile[]>();
  const box = useRef<HTMLDivElement>(null);
  const writing = useRef<HTMLElement>(null);

  // the compiler is only fetched by a reader who comes this far
  useEffect(() => {
    const seen = new IntersectionObserver((e) => {
      if (!e.some((x) => x.isIntersecting)) return;
      seen.disconnect();
      void Promise.all([fetch("/api/chat/pack").then((r) => r.json()), ask()]).then(([p]) => {
        setPacks(p as PackFile[]);
        setRun(1);
      });
    });
    seen.observe(box.current!);
    return () => seen.disconnect();
  }, []);
  useEffect(() => {
    if (!run) return;
    setN(0);
    const all = matchMedia("(prefers-reduced-motion: reduce)").matches ? [setTimeout(() => setN(PIECES.length))] : PIECES.map(([ms], k) => setTimeout(() => setN(k + 1), 400 + ms * SLOWER));
    return () => all.forEach(clearTimeout);
  }, [run]);
  useEffect(() => {
    const pre = writing.current?.querySelector("pre");
    if (pre) pre.scrollTop = pre.scrollHeight;
  }, [n]);

  const done = n === PIECES.length;
  const text = PIECES.slice(0, n).map((p) => p[1]).join("");
  return (
    <Box ref={box} data-testid="agent" data-state={done ? "done" : n ? "writing" : "waiting"}>
      <Paper elevation={0} sx={{ overflow: "hidden", display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "minmax(0, 1fr) minmax(0, 1fr)" } }}>
        <Stack sx={{ p: { xs: 2, sm: 4 }, gap: 2, minWidth: 0, bgcolor: "background.paper" }}>
          <Box sx={{ alignSelf: "flex-end", bgcolor: "primary.main", color: "primary.contrastText", px: 2, py: 1.25, borderRadius: 1, fontSize: "0.9375rem" }}>{recorded.ask}</Box>
          <Box ref={writing}>
            <Code text={text} document label="What the model writes" sx={{ height: { xs: 200, md: 320 } }} />
          </Box>
        </Stack>
        <Box data-testid="agent-page" sx={{ p: { xs: 2, sm: 4 }, minHeight: 400, borderColor: "divider", borderStyle: "solid", borderWidth: { xs: "1px 0 0 0", md: "0 0 0 1px" } }}>
          {packs ? <Arriving key={run} text={text} done={done} packs={packs} width="MEDIUM" /> : null}
        </Box>
      </Paper>
      <Stack direction="row" sx={{ mt: 2, gap: 1.5, flexWrap: "wrap", alignItems: "center" }}>
        <Button href="/chat" variant="contained" disableElevation>
          Ask for a page yourself
        </Button>
        <Button startIcon={<ReplayIcon />} disabled={!done} onClick={() => setRun(run + 1)}>
          Play it again
        </Button>
        <Typography variant="body2" color="textSecondary">
          A real answer, played ten times slower than it was written.
        </Typography>
      </Stack>
    </Box>
  );
}
