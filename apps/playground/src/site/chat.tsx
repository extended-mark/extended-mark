// A chat whose answers are Extended Mark documents, each drawn while it is still being written.

import { useEffect, useRef, useState } from "react";
import { Alert, Box, Button, CircularProgress, IconButton, Paper, Stack, TextField, Typography } from "@mui/material";
import SendIcon from "@mui/icons-material/ArrowUpward";
import { ask, type PackFile } from "../compiler.js";
import { unwrapped } from "../stream.js";
import { Arriving } from "./arriving.js";
import { Band, Bar, Site } from "./shell.js";
import { Code } from "./code.js";

interface Turn {
  id: number;
  who: "me" | "it";
  text: string;
  /** What it thought, in its own words. */
  thinking?: string;
  state: "thinking" | "writing" | "done" | "failed";
  thought?: number;
  took?: number;
  errors?: string[];
  fixed?: boolean;
  failed?: string;
}

const TRY = ["A quiz about the planets, one question at a time, with my score", "Split a restaurant bill between friends, with a tip", "Plan my week: tasks I can tick, add and remove", "Compare three phones and help me choose"];

const s = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

function Reply({ turn, packs }: { turn: Turn; packs: PackFile[] }) {
  const [source, setSource] = useState(false);
  const [shown, setShown] = useState(false);
  // while it thinks there is nothing else to see; once it writes, the page is what matters
  const thinks = turn.state === "thinking" || shown;
  const thoughts = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (turn.state === "thinking" && thoughts.current) thoughts.current.scrollTop = thoughts.current.scrollHeight;
  }, [turn.thinking, turn.state]);
  return (
    <Paper elevation={0} sx={{ p: { xs: 2, sm: 3 }, width: "100%" }} data-testid="answer" data-state={turn.state}>
      {thinks && turn.thinking ? (
        <Box ref={thoughts} data-testid="thinking" tabIndex={0} sx={{ maxHeight: 180, overflow: "auto", mb: turn.text ? 2 : 0, pl: 2, borderLeft: 2, borderColor: "divider", color: "text.secondary", fontSize: "0.9375rem", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
          {turn.thinking}
        </Box>
      ) : null}
      <Arriving text={turn.text} done={turn.state === "done"} packs={packs} width={innerWidth < 600 ? "NARROW" : "MEDIUM"} />
      {turn.state === "failed" ? <Alert severity="error">{turn.failed}</Alert> : null}
      {turn.state === "done" && turn.errors?.length ? (
        <Alert severity="warning" sx={{ mt: 2 }}>
          This answer has a mistake in it, so not all of it is drawn: {turn.errors[0]}
        </Alert>
      ) : null}
      <Stack direction="row" sx={{ mt: 1.5, alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
        {turn.state === "thinking" || turn.state === "writing" ? <CircularProgress size={14} /> : null}
        <Typography variant="body2" color="textSecondary" data-testid="how">
          {turn.state === "thinking" ? "Thinking" : turn.state === "writing" ? "Writing" : `Thought for ${s(turn.thought ?? 0)}, wrote for ${s((turn.took ?? 0) - (turn.thought ?? 0))}${turn.fixed ? ". Corrected itself once" : turn.errors?.length === 0 ? ". No errors" : ""}`}
        </Typography>
        {turn.text ? (
          <Stack direction="row" sx={{ ml: "auto" }}>
            {turn.thinking ? (
              <Button size="small" onClick={() => setShown(!shown)}>
                {shown ? "Hide the thinking" : "Show the thinking"}
              </Button>
            ) : null}
            <Button size="small" onClick={() => setSource(!source)}>
              {source ? "Hide the text" : "Show the text"}
            </Button>
          </Stack>
        ) : null}
      </Stack>
      {source ? <Code text={turn.text} document label="What the model wrote" sx={{ mt: 1, maxHeight: 420 }} /> : null}
    </Paper>
  );
}

function Window() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [packs, setPacks] = useState<PackFile[]>([]);
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    void ask();
    void fetch("/api/chat/pack").then(async (r) => setPacks(await r.json()));
  }, []);
  // newer browsers give a promise back, which is no clean-up
  useEffect(() => void end.current?.scrollIntoView({ block: "end" }), [turns]);

  const send = async (words: string) => {
    if (!words.trim() || busy) return;
    setBusy(true);
    setDraft("");
    const id = turns.length;
    const messages = [...turns.filter((t) => t.text).map((t) => ({ role: t.who === "me" ? "user" : "assistant", content: t.text })), { role: "user", content: words }];
    const turn: Turn = { id: id + 1, who: "it", text: "", state: "thinking" };
    setTurns([...turns, { id, who: "me", text: words, state: "done" }, turn]);
    const change = (c: Partial<Turn>) => {
      Object.assign(turn, c);
      setTurns((all) => all.map((t) => (t.id === turn.id ? { ...turn } : t)));
    };
    /** One answer, as it comes. */
    const answer = async (to: typeof messages): Promise<string> => {
      const began = performance.now();
      const res = await fetch("/api/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ messages: to }) });
      if (!res.ok || !res.body) throw new Error(`No answer: ${((await res.json().catch(() => ({}))) as { error?: string }).error ?? res.status}.`);
      let text = "";
      let thinking = "";
      let rest = "";
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        const lines = (rest + value).split("\n");
        rest = lines.pop()!;
        for (const line of lines) {
          const piece = JSON.parse(line) as { thought?: string; text?: string };
          if (piece.thought) thinking += piece.thought;
          if (piece.text && !text) change({ thought: performance.now() - began });
          text += piece.text ?? "";
        }
        change(text ? { thinking, text: unwrapped(text), state: "writing" } : { thinking });
      }
      if (!text) throw new Error("The model answered with nothing.");
      change({ took: performance.now() - began });
      return unwrapped(text);
    };
    const wrong = async (text: string) => {
      const a = await ask({ path: "page.xtmd", text, packs });
      return "built" in a && a.built ? a.built.diagnostics.filter((d) => d.severity === "error").map((d) => `${d.line}:${d.column}: ${d.message}`) : [];
    };
    try {
      let text = await answer(messages);
      let errors = await wrong(text);
      if (errors.length) {
        change({ state: "thinking" });
        const again = await answer([...messages, { role: "assistant", content: text }, { role: "user", content: `The checker says:\n${errors.slice(0, 12).join("\n")}\nWrite the whole document again, corrected.` }]);
        text = again;
        errors = await wrong(text);
        change({ fixed: !errors.length });
      }
      change({ state: "done", errors });
    } catch (e) {
      change({ state: "failed", failed: (e as Error).message });
    }
    setBusy(false);
  };

  return (
    <Box sx={{ height: "100dvh", display: "flex", flexDirection: "column" }}>
      <Band>
        <Bar path="/chat" />
      </Band>
      <Box sx={{ flex: 1, overflow: "auto", px: { xs: 1.5, md: 4 } }}>
        <Stack sx={{ maxWidth: 820, mx: "auto", py: 3, gap: 2, alignItems: "flex-start", minHeight: "100%", justifyContent: turns.length ? "flex-start" : "center" }}>
          {turns.length ? null : (
            <>
              <Typography variant="h2">Ask for a page</Typography>
              <Typography color="textSecondary">The model answers in Extended Mark, and the page is drawn while it writes.</Typography>
              <Stack sx={{ gap: 1, alignItems: "flex-start", mt: 1 }}>
                {TRY.map((t) => (
                  <Button key={t} variant="outlined" onClick={() => void send(t)} disabled={!packs.length} sx={{ textAlign: "left" }}>
                    {t}
                  </Button>
                ))}
              </Stack>
            </>
          )}
          {turns.map((t) =>
            t.who === "me" ? (
              <Box key={t.id} sx={{ alignSelf: "flex-end", bgcolor: "primary.main", color: "primary.contrastText", px: 2, py: 1, borderRadius: 1, maxWidth: "80%", whiteSpace: "pre-wrap" }}>
                {t.text}
              </Box>
            ) : (
              <Reply key={t.id} turn={t} packs={packs} />
            ),
          )}
          <div ref={end} />
        </Stack>
      </Box>
      <Box component="form" onSubmit={(e) => (e.preventDefault(), void send(draft))} sx={{ px: { xs: 1.5, md: 4 }, py: 1.5, borderTop: 1, borderColor: "divider", bgcolor: "background.paper" }}>
        <Stack direction="row" sx={{ maxWidth: 820, mx: "auto", gap: 1, alignItems: "flex-end" }}>
          <TextField
            fullWidth
            multiline
            maxRows={6}
            size="small"
            placeholder="Ask for a page, or for a change to the last one"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
              e.preventDefault();
              void send(draft);
            }}
            slotProps={{ htmlInput: { "aria-label": "Your message" } }}
          />
          <IconButton type="submit" aria-label="Send" disabled={busy || !draft.trim() || !packs.length} sx={{ bgcolor: "primary.main", color: "primary.contrastText", "&:hover": { bgcolor: "primary.dark" }, "&.Mui-disabled": { bgcolor: "action.disabledBackground" } }}>
            <SendIcon />
          </IconButton>
        </Stack>
      </Box>
    </Box>
  );
}

export function Chat() {
  return (
    <Site>
      <Window />
    </Site>
  );
}
