// A page's `$state`, live: each field with its type and a control to write it as a host would, checked by the page.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Alert, Box, Button, IconButton, Stack, Switch, TextField, Typography } from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import RemoveIcon from "@mui/icons-material/Remove";
import { Num, type Input, type Page, type ir } from "@extended-mark/runtime";
import { plainCases, shapeError, stateDecl, typeText, valueText } from "../values.js";
import { MONO } from "./theme.js";

type Kind = "int" | "number" | "text" | "bool" | "enum" | "other";

function kindOf(file: ir.File, f: ir.Field): Kind {
  const plain = ({ "core/int": "int", "core/number": "number", "core/text": "text", "core/bool": "bool" } as Record<string, Kind>)[f.type.name];
  return plain ?? (plainCases(file, f.type.name) ? "enum" : "other");
}

/** A write to `$state`: done, or why not. */
function write(page: Page, file: ir.File, f: ir.Field, x: Input): string | undefined {
  // Page.set checks contracts, not shapes: a list given a number would break the page
  const wrong = shapeError(x, f.type, file);
  if (wrong) return `Refused: ${wrong.replaceAll("`", "")}`;
  try {
    page.set({ [f.name]: x });
  } catch (e) {
    return `Not a value: ${(e as Error).message}`;
  }
  const [r] = page.takeOutcome().refused;
  if (!r) return undefined;
  return r.rule ? `Refused by a rule: ${r.rule}` : `Refused: ${valueText(x)} is outside ${typeText(f.type)}`;
}

/** What is typed, until it is written: at Enter, or as the field is left. */
function Typed({ id, value, onWrite, mono, numeric }: { id: string; value: string; onWrite: (s: string) => void; mono?: boolean; numeric?: boolean }) {
  const [typed, setTyped] = useState<string>();
  const give = () => {
    if (typed !== undefined && typed !== value) onWrite(typed);
    setTyped(undefined);
  };
  return (
    <TextField
      id={id}
      size="small"
      fullWidth
      value={typed ?? value}
      onChange={(e) => setTyped(e.target.value)}
      onBlur={give}
      onKeyDown={(e) => {
        if (e.key === "Enter") give();
        if (e.key === "Escape") setTyped(undefined);
      }}
      slotProps={{ htmlInput: { spellCheck: false, autoComplete: "off", inputMode: numeric ? "decimal" : undefined, style: mono ? { fontFamily: MONO } : undefined } }}
    />
  );
}

function Row({ page, file, f, value }: { page: Page; file: ir.File; f: ir.Field; value: Input }) {
  const [refused, setRefused] = useState<string>();
  const [json, setJson] = useState<string>();
  const [flash, setFlash] = useState(false);
  const was = useRef(JSON.stringify(value));
  const kind = kindOf(file, f);
  const id = `state-${f.name}`;
  const give = (x: Input | string): boolean => {
    const no = typeof x === "string" ? x : write(page, file, f, x);
    setRefused(no);
    return no === undefined;
  };
  // a value that changed says so for a moment, whoever changed it
  useEffect(() => {
    const now = JSON.stringify(value);
    if (now === was.current) return;
    was.current = now;
    setFlash(true);
    const t = setTimeout(() => setFlash(false), 900);
    return () => clearTimeout(t);
  }, [value]);

  const number = (s: string): Input | string => {
    const t = s.trim().replaceAll("_", "");
    if (!Num.parse(t)) return `Not a number: ${s}`;
    return kind === "int" && !/^-?\d+$/.test(t) ? `Not a whole number: ${s}` : { num: t };
  };
  let control: ReactNode;
  if ((kind === "int" || kind === "number") && "num" in value) {
    const by = (d: number) => give({ num: Num.parse(value.num)!.add(Num.int(d)).show() });
    control = (
      <Stack direction="row" sx={{ gap: 0.5, alignItems: "center" }}>
        <IconButton size="small" aria-label={`${f.name} minus one`} onClick={() => by(-1)}>
          <RemoveIcon fontSize="small" />
        </IconButton>
        <Typed id={id} value={value.num} onWrite={(s) => give(number(s))} mono numeric />
        <IconButton size="small" aria-label={`${f.name} plus one`} onClick={() => by(1)}>
          <AddIcon fontSize="small" />
        </IconButton>
      </Stack>
    );
  } else if (kind === "text" && "text" in value) {
    control = <Typed id={id} value={value.text} onWrite={(text) => give({ text })} />;
  } else if (kind === "bool" && "bool" in value) {
    control = <Switch id={id} checked={value.bool} onChange={(e) => give({ bool: e.target.checked })} />;
  } else if (kind === "enum" && "case" in value) {
    control = (
      <TextField id={id} select size="small" fullWidth value={value.case.name} onChange={(e) => give({ case: { enum: f.type.name, name: e.target.value } })} slotProps={{ select: { native: true } }}>
        {plainCases(file, f.type.name)!.map((c) => (
          <option key={c}>{c}</option>
        ))}
      </TextField>
    );
  } else if (json === undefined) {
    control = (
      <Stack direction="row" sx={{ gap: 1, alignItems: "flex-start" }}>
        <Box component="pre" id={id} sx={{ m: 0, flex: 1, minWidth: 0, overflow: "auto", maxHeight: 180, fontFamily: MONO, fontSize: "0.8125rem", whiteSpace: "pre-wrap" }}>
          {valueText(value, file)}
        </Box>
        <Button size="small" onClick={() => setJson(JSON.stringify(value, null, 2))} aria-label={`Edit ${f.name}`}>
          Edit
        </Button>
      </Stack>
    );
  } else {
    control = (
      <Stack sx={{ gap: 1 }}>
        <TextField multiline maxRows={12} size="small" value={json} onChange={(e) => setJson(e.target.value)} autoFocus helperText="The value in the IR’s JSON form" slotProps={{ htmlInput: { "aria-label": `${f.name} as IR JSON`, spellCheck: false, style: { fontFamily: MONO, fontSize: "0.8125rem" } } }} />
        <Stack direction="row" sx={{ gap: 1 }}>
          <Button
            size="small"
            variant="contained"
            disableElevation
            onClick={() => {
              let x: Input;
              try {
                x = JSON.parse(json);
              } catch (e) {
                setRefused(`Not JSON: ${(e as Error).message}`);
                return;
              }
              if (give(x)) setJson(undefined);
            }}
          >
            Apply
          </Button>
          <Button
            size="small"
            onClick={() => {
              setJson(undefined);
              setRefused(undefined);
            }}
          >
            Cancel
          </Button>
        </Stack>
      </Stack>
    );
  }
  return (
    <Box
      data-testid={`state-${f.name}`}
      data-changed={flash}
      sx={{ py: 1.5, px: 2, borderBottom: 1, borderColor: "divider", display: "grid", gap: 1, gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "minmax(0, 2fr) minmax(0, 3fr)" }, alignItems: "center", transition: "background-color 500ms", bgcolor: flash ? "action.selected" : undefined }}
    >
      <Box component={kind === "other" ? "div" : "label"} htmlFor={kind === "other" ? undefined : id} sx={{ minWidth: 0 }}>
        <Typography component="span" sx={{ fontWeight: 600, display: "block" }}>
          {f.name}
        </Typography>
        <Typography component="span" variant="body2" color="textSecondary" sx={{ fontFamily: MONO, fontSize: "0.8125rem" }}>
          {typeText(f.type)}
        </Typography>
      </Box>
      <Box sx={{ minWidth: 0 }}>{control}</Box>
      {refused ? (
        <Alert severity="error" variant="outlined" data-testid="refusal" onClose={() => setRefused(undefined)} sx={{ gridColumn: "1 / -1", py: 0 }}>
          {refused}
        </Alert>
      ) : null}
    </Box>
  );
}

export function State({ page, file, onReset }: { page: Page | undefined; file: ir.File | undefined; onReset: () => void }) {
  const fields = file ? stateDecl(file) : undefined;
  if (!page || !file || !fields?.fields.length) {
    return (
      <Box sx={{ p: 3 }}>
        <Typography variant="h6">No $state</Typography>
        <Typography color="textSecondary">Declare it above the @@@ line, as in $state {"{ count: int = 0; }"}, and it shows here.</Typography>
      </Box>
    );
  }
  const values = page.state();
  return (
    <Box>
      {fields.fields.map((f) => (f.name in values ? <Row key={f.name} page={page} file={file} f={f} value={values[f.name]} /> : null))}
      <Stack direction="row" sx={{ p: 2, gap: 2, justifyContent: "space-between", alignItems: "flex-start" }}>
        <Box>
          {(fields.requires ?? []).map((r) => (
            <Typography key={r.message} variant="body2" color="textSecondary">
              Rule: {r.message}
            </Typography>
          ))}
        </Box>
        <Button onClick={onReset} data-testid="state-reset" sx={{ flex: "none" }}>
          Start again
        </Button>
      </Stack>
    </Box>
  );
}
