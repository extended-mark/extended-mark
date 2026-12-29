// The playground: a page's text on one side, and on the other the page, its Markdown, its problems and its `$state`, all
// live. It compiles here, in the browser (compiler.ts), and Material UI draws it. On a phone the text is a tab as well.

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent, type ReactNode } from "react";
import { Alert, Box, Button, CircularProgress, IconButton, Snackbar, Stack, Tab, Tabs, TextField, ToggleButton, ToggleButtonGroup, Typography } from "@mui/material";
import useMediaQuery from "@mui/material/useMediaQuery";
import { XtmdDoc, type XtmdDocHandle } from "@extended-mark/react";
import { webFns, type DocError } from "@extended-mark/widgets";
import { makePage, type Page, type ir } from "@extended-mark/runtime";
import { ask, type Built, type PackFile } from "../compiler.js";
import { Editor, type Diagnostic } from "../editor.js";
import { failedCalls } from "../failures.js";
import { proseLines } from "../highlight.js";
import { clockExterns, widthOf } from "../host.js";
import { report } from "../report.js";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import ErrorIcon from "@mui/icons-material/Error";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import WarningIcon from "@mui/icons-material/Warning";
import { LIBRARIES } from "./libraries.js";
import { Band, Bar, Site } from "./shell.js";
import { State } from "./state.js";
import { colours } from "./code.js";
import { MONO } from "./theme.js";
import { link } from "../link.js";

interface Example {
  id: string;
  title: string;
  description: string;
  packs: string[];
  source: string;
}

/** The page drawn now: the last text that compiled. `run` is another for each start with `$state` as it first is. */
interface Shown {
  run: number;
  ir: ir.File;
  source: string;
  sites: Built["sites"];
}

type Kind = "loading" | "pending" | "compiling" | "ok" | "warnings" | "errors" | "error";
type View = "text" | "page" | "markdown" | "problems" | "state";

const PATH = "page.xtmd";
const PAUSE = 300;

/** What the playground holds, read only, for the tests and the video's take. */
declare global {
  interface Window {
    playground: {
      source(): string;
      caret(): { line: number; col: number } | null;
      hasFocus(): boolean;
      visibleLines(): { first: number; last: number };
      markers(): ReturnType<Editor["markers"]>;
      /** The marks of widgets that failed while the page was drawn. */
      failures(): ReturnType<Editor["failures"]>;
      tokens(line: number): ReturnType<Editor["tokens"]>;
      language(): string;
      /** Selects the first place `text` is: a test's way to point at something before typing. */
      select(text: string): boolean;
      /** How many builds the compiler was asked for. */
      compiles(): number;
    };
  }
}

const many = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** Follows a running page: another number at each change. */
function useChanges(page: Page | undefined): number {
  const n = useRef(0);
  return useSyncExternalStore(
    useCallback(
      (f) => {
        n.current++;
        return page?.onChange(() => (n.current++, f())) ?? (() => {});
      },
      [page],
    ),
    () => n.current,
  );
}

/** The page's Markdown, each line that is new since the last time marked for a moment. */
function Markdown({ text }: { text: string }) {
  const [compiled, setCompiled] = useState<Set<number>>(new Set());
  const last = useRef<string>(undefined);
  const lines = useMemo(() => text.replace(/\n$/, "").split("\n"), [text]);
  const html = useMemo(() => proseLines(lines), [lines]);
  useEffect(() => {
    const before = last.current?.split("\n");
    last.current = text;
    if (!before) return;
    const left = new Map<string, number>();
    for (const l of before) left.set(l, (left.get(l) ?? 0) + 1);
    setCompiled(new Set(lines.flatMap((l, k) => ((left.get(l) ?? 0) > 0 ? (left.set(l, left.get(l)! - 1), []) : l.trim() ? [k] : []))));
    const t = setTimeout(() => setCompiled(new Set()), 900);
    return () => clearTimeout(t);
  }, [text, lines]);
  return (
    <Box component="pre" data-testid="markdown-output" tabIndex={0} sx={[{ m: 0, p: 2.5, fontFamily: MONO, fontSize: "0.84375rem", lineHeight: 1.65, whiteSpace: "pre-wrap" }, colours]}>
      {lines.map((_, k) => (
        <Box key={k} component="span" data-changed={compiled.has(k) || undefined} sx={{ display: "block", transition: "background-color 500ms", bgcolor: compiled.has(k) ? "action.selected" : undefined }} dangerouslySetInnerHTML={{ __html: `${html[k]}\n` }} />
      ))}
    </Box>
  );
}

function Problems({ list, stopped, onGo }: { list: Diagnostic[]; stopped?: string; onGo: (d: Diagnostic) => void }) {
  if (stopped || !list.length) {
    return (
      <Box sx={{ p: 3 }}>
        <Typography variant="h6">{stopped ? "The compiler did not answer" : "No problems"}</Typography>
        <Typography color="textSecondary">{stopped ?? "The page compiled with no errors or warnings."}</Typography>
      </Box>
    );
  }
  const sorted = [...list].sort((a, b) => (a.file ? 1 : 0) - (b.file ? 1 : 0) || a.line - b.line || a.col - b.col);
  return (
    <Stack component="ul" sx={{ m: 0, p: 1.5, gap: 1, listStyle: "none" }}>
      {sorted.map((d, k) => (
        <li key={k}>
          <Alert severity={d.severity === "error" ? "error" : "warning"} variant="outlined" action={d.file ? undefined : <Button size="small" color="inherit" onClick={() => onGo(d)}>Go to line {d.line}</Button>} data-testid="diagnostic" data-line={d.line} data-col={d.col}>
            {d.message}
            <Typography component="div" variant="body2" color="textSecondary" sx={{ fontFamily: MONO, fontSize: "0.8125rem", mt: 0.5 }}>
              {d.file ? `${d.file}:` : ""}
              {d.line}:{d.col} {d.code}
            </Typography>
          </Alert>
        </li>
      ))}
    </Stack>
  );
}

/** Which library draws the page: a button to look at, and the system's own menu when it is pressed. */
function DrawnBy({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const { name, Sign } = LIBRARIES.find((l) => l.id === value)!;
  return (
    <Stack direction="row" sx={{ position: "relative", alignItems: "center", gap: 1, height: 40, my: 0.5, pl: 1.25, pr: 0.5, borderRadius: 1, whiteSpace: "nowrap", typography: "body2", fontWeight: 600, "&:hover": { bgcolor: "action.hover" }, "&:focus-within:has(:focus-visible)": { outline: "2px solid", outlineColor: "primary.main" } }}>
      <Sign plain={false} />
      <Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>
        Drawn by {name}
      </Box>
      <ExpandMoreIcon sx={{ fontSize: 20, color: "text.secondary" }} />
      <Box component="select" data-testid="drawn-by" aria-label="Drawn by" value={value} onChange={(e) => onChange((e.target as HTMLSelectElement).value)} sx={{ position: "absolute", inset: 0, width: "100%", opacity: 0, cursor: "pointer", font: "inherit" }}>
        {LIBRARIES.map((l) => (
          <option key={l.id} value={l.id}>
            {l.name}
          </option>
        ))}
      </Box>
    </Stack>
  );
}

function Workspace() {
  const [by, setBy] = useState(LIBRARIES[0].id);
  const doc = useRef<XtmdDocHandle | null>(null);
  const taken = useRef<ReturnType<XtmdDocHandle["snapshot"]>>(undefined);
  const wide = useMediaQuery("(min-width: 900px)", { noSsr: true });
  const [examples, setExamples] = useState<Example[]>([]);
  const packs = useRef<Record<string, PackFile[]>>({});
  const [chosen, setChosen] = useState("");
  const [status, setStatus] = useState<{ kind: Kind; words: string; title?: string }>({ kind: "loading", words: "Loading" });
  const [problems, setProblems] = useState<{ list: Diagnostic[]; stopped?: string }>({ list: [] });
  const [shown, setShown] = useState<Shown>();
  const [stale, setStale] = useState<string>();
  const [page, setPage] = useState<Page>();
  const [view, setView] = useState<View>("page");
  const [asWritten, setAsWritten] = useState(false);
  const [notice, setNotice] = useState<{ words: string; severity: "error" | "info" }>();
  const [share, setShare] = useState(46);
  const [width, setWidth] = useState<ReturnType<typeof widthOf>>("MEDIUM");
  const host = useRef<HTMLDivElement>(null);
  const halves = useRef<HTMLDivElement>(null);
  const editor = useRef<Editor>(null);
  const seq = useRef(0);
  const run = useRef(0);
  const shownNow = useRef<Shown>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const externs = useMemo(() => clockExterns(), []);
  const changes = useChanges(page);

  /** Draws nothing, or the last page that compiled, and says why. */
  const keep = (why: string) => setStale(why);

  const compile = async (fresh = false) => {
    clearTimeout(timer.current);
    const source = editor.current!.value;
    const mine = ++seq.current;
    setStatus({ kind: "compiling", words: "Compiling" });
    const used = new Set([...source.matchAll(/^\s*import\s+([a-z_][a-z0-9_]*)\b/gm)].map((m) => m[1]).filter((p) => Object.hasOwn(packs.current, p)));
    const a = await ask({ path: PATH, text: source, packs: [...used].flatMap((p) => packs.current[p]) });
    // a later edit is compiling: its answer is the one shown
    if (mine !== seq.current) return;
    if ("error" in a) {
      setStatus({ kind: "error", words: "Compiler error", title: a.error });
      editor.current!.setDiagnostics([], source);
      setProblems({ list: [], stopped: a.error });
      keep(a.stage === "load" ? "The compiler could not be loaded." : "The compiler stopped on this text.");
      report(a.stage === "load" ? "compiler-load" : "compiler-crash", a.error, source);
      return;
    }
    const built = a.built!;
    const list = built.diagnostics.map((d): Diagnostic => ({ line: d.line, col: d.column, severity: d.severity, code: d.code, message: d.message, end: d.end && { line: d.end.line, col: d.end.column }, file: d.file === PATH ? undefined : d.file }));
    const errors = list.filter((d) => d.severity === "error").length;
    editor.current!.setDiagnostics(list, source);
    setProblems({ list });
    if (errors || !built.ir) {
      setStatus({ kind: "errors", words: many(errors, "problem") });
      keep(shownNow.current ? "This is the last page that compiled." : "This text has never compiled.");
      return;
    }
    if (fresh || !shownNow.current) run.current++;
    const next: Shown = { run: run.current, ir: built.ir as unknown as ir.File, source, sites: built.sites ?? {} };
    shownNow.current = next;
    setShown(next);
    setStale(undefined);
    setStatus({ kind: list.length ? "warnings" : "ok", words: list.length ? many(list.length, "warning") : "Compiled", title: `Compiled in ${a.ms} ms` });
  };
  const latest = useRef(compile);
  latest.current = compile;

  const open = (ex: Example) => {
    setChosen(ex.id);
    setNotice(undefined);
    editor.current!.value = ex.source;
    const url = new URL(location.href);
    url.searchParams.set("example", ex.id);
    history.replaceState(null, "", url);
    // nothing of the page before is this one's
    shownNow.current = undefined;
    setShown(undefined);
    setPage(undefined);
    setStale(undefined);
    void latest.current(true);
  };

  // the editor, once; and the examples, while the compiler loads
  useEffect(() => {
    const e = new Editor(
      host.current!,
      {
        change: () => {
          clearTimeout(timer.current);
          setStatus((s) => (s.kind === "compiling" ? s : { kind: "pending", words: "Editing" }));
          timer.current = setTimeout(() => void latest.current(), PAUSE);
        },
        run: () => void latest.current(),
      },
    );
    editor.current = e;
    window.playground = {
      source: () => e.value,
      caret: () => {
        const p = e.view.getPosition();
        return p ? { line: p.lineNumber, col: p.column } : null;
      },
      hasFocus: () => e.view.hasTextFocus(),
      visibleLines: () => {
        const r = e.view.getVisibleRanges();
        return { first: r[0]?.startLineNumber ?? 0, last: r[r.length - 1]?.endLineNumber ?? 0 };
      },
      markers: () => e.markers(),
      failures: () => e.failures(),
      tokens: (line) => e.tokens(line),
      language: () => e.model.getLanguageId(),
      select: (text) => {
        const [found] = e.model.findMatches(text, false, false, true, null, false, 1);
        if (!found) return false;
        e.view.setSelection(found.range);
        e.view.revealRangeInCenterIfOutsideViewport(found.range);
        e.focus();
        return true;
      },
      compiles: () => seq.current,
    };
    // core is compiled as the compiler loads; a failure shows at the first build, which tries again
    void ask();
    void (async () => {
      try {
        const res = await fetch(link("/api/examples"));
        if (!res.ok) throw new Error(`the server answered ${res.status}`);
        const body = (await res.json()) as { examples: Example[]; packFiles: Record<string, PackFile[]> };
        packs.current = body.packFiles;
        setExamples(body.examples);
        const wanted = new URLSearchParams(location.search).get("example");
        open(body.examples.find((x) => x.id === wanted) ?? body.examples[0]);
      } catch (err) {
        setStatus({ kind: "error", words: "Server error", title: `The examples could not be loaded: ${(err as Error).message}` });
      }
    })();
  }, []);

  // where the page is read
  const paper = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const seen = new ResizeObserver(() => paper.current?.clientWidth && setWidth(widthOf(paper.current.clientWidth)));
    seen.observe(paper.current!);
    return () => seen.disconnect();
  }, []);

  // a widget that failed is marked where its call is written, while that text is the editor's
  useEffect(() => {
    if (page && shown) editor.current?.setFailures(failedCalls(page, shown.ir, shown.sites), shown.source);
  }, [page, shown, changes]);

  const markdown = useMemo(() => {
    if (!shown) return "";
    if (!asWritten) return page?.markdown() ?? "";
    // as `xtmd md` gives it: the page as it starts
    return makePage(shown.ir, { page: { width, theme: "LIGHT" }, externs, fns: webFns() }, {}, false).page.markdown();
  }, [shown, page, changes, asWritten]);

  const heard = (e: DocError) => {
    if (e.kind === "refused") setNotice({ severity: "error", words: e.rule ? `Refused: ${e.rule}` : "Refused: the value is outside its type" });
    else setNotice({ severity: "error", words: `Failed: ${e.kind === "failed" ? (e.rule ?? e.code ?? "a widget stopped") : e.message}` });
  };

  const errors = problems.list.length;
  const at: View = wide && view === "text" ? "page" : view;
  const slide = (e: PointerEvent<HTMLElement>) => {
    const box = halves.current!.getBoundingClientRect();
    setShare(Math.min(70, Math.max(25, ((e.clientX - box.left) / box.width) * 100)));
  };
  // whether the text compiles, beside what is made of it
  const bad = status.kind === "errors" || status.kind === "error";
  const state = (
    <IconButton
      data-testid="status"
      data-state={status.kind}
      aria-live="polite"
      title={status.title ? `${status.words}. ${status.title}` : status.words}
      color={bad ? "error" : status.kind === "warnings" ? "warning" : status.kind === "ok" ? "success" : "default"}
      onClick={() => setView("problems")}
      sx={{ width: 40, height: 40, flex: "none" }}
    >
      {bad ? <ErrorIcon /> : status.kind === "warnings" ? <WarningIcon /> : status.kind === "ok" ? <CheckCircleIcon /> : <CircularProgress size={18} color="inherit" aria-hidden />}
      <Box component="span" sx={{ position: "absolute", width: "1px", height: "1px", overflow: "hidden", clipPath: "inset(50%)" }}>
        {status.words}
      </Box>
    </IconButton>
  );
  // another library is another tree, so the page starts anew in it: what it held is taken along
  const drawn = useCallback((d: XtmdDocHandle | null) => {
    doc.current = d;
    if (d && taken.current !== undefined) d.restore(taken.current);
    if (d) taken.current = undefined;
  }, []);
  const drawWith = (id: string) => {
    taken.current = doc.current?.snapshot();
    setBy(id);
  };
  const { Around, components } = LIBRARIES.find((l) => l.id === by)!;
  const panel = (v: View, children: ReactNode) => (
    <Box role="tabpanel" id={`panel-${v}`} aria-labelledby={`tab-${v}`} hidden={at !== v} sx={{ flex: 1, minHeight: 0, overflow: "auto", display: at === v ? "block" : "none" }}>
      {children}
    </Box>
  );
  return (
    <Box sx={{ height: "100dvh", minHeight: 420, display: "flex", flexDirection: "column" }}>
      <Band>
        <Bar path="/playground" />
      </Band>
      <Stack direction="row" sx={{ px: { xs: 1.5, md: 2 }, py: { xs: 1.75, md: 2 }, gap: 2, alignItems: "center", flex: "none" }}>
        {/* every example to see where there is room, and a list of them where there isn't */}
        <Stack role="group" aria-label="Examples" direction="row" sx={{ display: { xs: "none", md: "flex" }, flex: 1, minWidth: 0, gap: 1 }}>
          {examples.map((x) => {
            const on = x.id === chosen;
            return (
              <Button
                key={x.id}
                data-example={x.id}
                aria-pressed={on}
                title={x.description}
                color="inherit"
                onClick={() => open(x)}
                sx={{ flex: "1 1 0", minWidth: 0, height: 44, px: 1.5, bgcolor: on ? "primary.main" : "background.paper", color: on ? "primary.contrastText" : "text.primary", "&:hover": { bgcolor: on ? "primary.main" : "#ffe9e1" } }}
              >
                <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {x.title}
                </Box>
              </Button>
            );
          })}
        </Stack>
        <TextField
          select
          size="small"
          label="Example"
          value={chosen}
          onChange={(e) => open(examples.find((x) => x.id === e.target.value)!)}
          sx={{ minWidth: 0, flex: 1, display: { md: "none" } }}
          slotProps={{ select: { native: true }, htmlInput: { "data-testid": "example-picker" }, inputLabel: { shrink: true } }}
        >
          {examples.map((x) => (
            <option key={x.id} value={x.id}>
              {x.title}
            </option>
          ))}
        </TextField>
      </Stack>
      <Box
        ref={halves}
        sx={{ flex: 1, minHeight: 0, px: { xs: 0, md: 2 }, pb: { xs: 0, md: 2 }, display: "grid", gridTemplateColumns: wide ? `minmax(0, ${share}fr) 12px minmax(0, ${100 - share}fr)` : "minmax(0, 1fr)", gridTemplateRows: wide ? "minmax(0, 1fr)" : "auto minmax(0, 1fr)" }}
      >
        <Box
          sx={(t) => ({
            order: wide ? 0 : 1,
            gridRow: wide ? undefined : 2,
            gridColumn: 1,
            display: wide || at === "text" ? "flex" : "none",
            minHeight: 0,
            bgcolor: "background.paper",
            borderRadius: { xs: 0, md: 1 },
            overflow: "hidden",
            "& .line-numbers.has-error": { color: `${t.vars!.palette.error.main} !important`, fontWeight: 700 },
            "& .line-numbers.has-warning": { color: `${t.vars!.palette.warning.main} !important`, fontWeight: 700 },
            "& .line-flash": { bgcolor: "action.selected" },
          })}
        >
          <Box ref={host} data-testid="editor" sx={{ flex: 1, minWidth: 0 }} />
        </Box>
        {wide ? (
          <Box
            role="separator"
            aria-label="Width of the text"
            aria-orientation="vertical"
            aria-valuenow={Math.round(share)}
            aria-valuemin={25}
            aria-valuemax={70}
            tabIndex={0}
            onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
            onPointerMove={(e) => e.buttons === 1 && slide(e)}
            onDoubleClick={() => setShare(46)}
            onKeyDown={(e) => {
              const by = e.key === "ArrowLeft" ? -2 : e.key === "ArrowRight" ? 2 : 0;
              if (by) setShare((s) => Math.min(70, Math.max(25, s + by)));
            }}
            sx={{ cursor: "col-resize", touchAction: "none", display: "grid", placeItems: "center", borderRadius: 1, "&::before": { content: '""', width: 4, height: 40, borderRadius: 2, bgcolor: "divider" }, "&:hover::before, &:focus-visible::before": { bgcolor: "primary.main" }, "&:focus-visible": { outline: "none" } }}
          />
        ) : null}
        <Box sx={{ display: "contents" }}>
          <Box sx={{ gridColumn: wide ? 3 : 1, gridRow: 1, minHeight: 0, display: "flex", flexDirection: "column", bgcolor: "background.paper", borderRadius: { xs: 0, md: 1 }, overflow: "hidden", ...(wide ? {} : { gridRow: at === "text" ? 1 : "1 / span 2" }) }}>
            <Stack direction="row" sx={{ flex: "none", alignItems: "center", borderBottom: 1, borderColor: "divider" }}>
            <Tabs value={at} onChange={(_, v) => setView(v as View)} aria-label="What is shown" variant="scrollable" scrollButtons={false} sx={{ flex: 1, minWidth: 0, px: { md: 1 }, "& .MuiTab-root": { minWidth: 0, px: { xs: 1.75, sm: 2 } } }}>
              {wide ? null : <Tab value="text" id="tab-text" label="Text" />}
              <Tab value="page" id="tab-page" aria-controls="panel-page" label="Page" />
              <Tab value="markdown" id="tab-markdown" aria-controls="panel-markdown" label="Markdown" data-testid="tab-markdown" />
              <Tab
                value="problems"
                id="tab-problems"
                aria-controls="panel-problems"
                data-testid="tab-diagnostics"
                label={
                  <span>
                    Problems
                    {errors ? (
                      <Box component="span" sx={{ ml: 0.75, color: status.kind === "warnings" ? "warning.main" : "error.main" }}>
                        {errors}
                      </Box>
                    ) : null}
                  </span>
                }
              />
              <Tab value="state" id="tab-state" aria-controls="panel-state" label="State" data-testid="tab-state" />
            </Tabs>
              <Stack direction="row" sx={{ alignItems: "center", gap: 0.5, pr: 1.5, flex: "none" }}>
                <DrawnBy value={by} onChange={drawWith} />
                {state}
              </Stack>
            </Stack>
            {stale && at !== "text" && at !== "problems" ? (
              <Alert severity="warning" variant="standard" data-testid="stale-banner" sx={{ borderRadius: 0, flex: "none" }} action={<Button size="small" color="inherit" onClick={() => setView("problems")}>See why</Button>}>
                {stale}
              </Alert>
            ) : null}
            {panel(
              "page",
              <Box ref={paper} data-testid="preview" data-stale={!!stale} sx={{ p: { xs: 2, sm: 4 }, maxWidth: 860, mx: "auto", opacity: stale ? 0.6 : 1 }}>
                {shown ? (
                  <Box key={by} className="swap">
                    <Around>
                      <XtmdDoc ref={drawn} key={shown.run} ir={shown.ir} components={components} page={{ width, theme: "LIGHT" }} externs={externs} onPage={setPage} onError={heard} />
                    </Around>
                  </Box>
                ) : stale ? null : (
                  <Stack sx={{ alignItems: "center", py: 8, gap: 2 }}>
                    <CircularProgress size={28} aria-label="Compiling" />
                  </Stack>
                )}
              </Box>,
            )}
            {panel(
              "markdown",
              <>
                <Stack direction="row" sx={{ p: 1.5, pb: 0, gap: 1, justifyContent: "space-between" }}>
                  <ToggleButtonGroup exclusive size="small" value={asWritten} onChange={(_, v) => v !== null && setAsWritten(v)} aria-label="Which Markdown">
                    <ToggleButton value={false} sx={{ textTransform: "none", px: 1.5 }}>Now</ToggleButton>
                    <ToggleButton value={true} sx={{ textTransform: "none", px: 1.5 }}>As it starts</ToggleButton>
                  </ToggleButtonGroup>
                  <Button size="small" onClick={() => void navigator.clipboard.writeText(markdown).then(() => setNotice({ severity: "info", words: "Copied" }), () => setNotice({ severity: "error", words: "The browser did not let it be copied" }))}>Copy</Button>
                </Stack>
                <Markdown text={markdown} />
              </>,
            )}
            {panel(
              "problems",
              <Problems
                {...problems}
                onGo={(d) => {
                  if (wide) return editor.current?.goTo(d.line, d.col);
                  setView("text");
                  // once the text is there to be scrolled
                  requestAnimationFrame(() => editor.current?.goTo(d.line, d.col));
                }}
              />,
            )}
            {panel(
              "state",
              <State
                key={shown?.run}
                page={page}
                file={shown?.ir}
                onReset={() => {
                  run.current++;
                  setShown((s) => s && (shownNow.current = { ...s, run: run.current }));
                  setNotice({ severity: "info", words: "$state is as it first was" });
                }}
              />,
            )}
          </Box>
        </Box>
      </Box>
      <Snackbar open={!!notice} autoHideDuration={6000} onClose={(_, why) => why !== "clickaway" && setNotice(undefined)}>
        <Alert severity={notice?.severity} variant="filled" data-testid="notice" onClose={() => setNotice(undefined)}>
          {notice?.words}
        </Alert>
      </Snackbar>
    </Box>
  );
}

export function Playground() {
  return (
    <Site>
      <Workspace />
    </Site>
  );
}
