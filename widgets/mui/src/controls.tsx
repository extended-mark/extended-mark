"use client";
// What a reader presses, types in and drags, as Material UI's own controls. Each keeps the role, the name and the keys
// core gives it, so a page works the same whichever library draws it.

import { useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { Box, Button, Checkbox, FormControlLabel, LinearProgress, Radio, Slider as MuiSlider, Switch, TextField, ToggleButton, Typography, type SxProps, type Theme } from "@mui/material";
import { endsOf, exact, flag, kase, nodes, num, snap, str } from "@extended-mark/widgets";
import type { ReactWidgetProps } from "@extended-mark/react";
import { tokenOf } from "./read.js";

const TOGGLES: Record<string, typeof Switch | typeof Checkbox | typeof Radio> = { SWITCH: Switch, CHECK: Checkbox, RADIO: Radio };

/** Tabs, options and radios move along their group with the arrow keys. */
function along(e: KeyboardEvent<HTMLElement>, kind: string): void {
  const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
  const group = step && e.currentTarget.closest("[role=tablist], [role=listbox], [role=radiogroup]");
  if (!group) return;
  const all = [...group.querySelectorAll<HTMLElement>(`[data-kind="${kind}"]:not(:disabled)`)];
  e.preventDefault();
  all[(all.indexOf(e.currentTarget) + step + all.length) % all.length]?.focus();
}

export function Press({ node, event, slot }: ReactWidgetProps) {
  const p = node.inputs;
  const kind = kase(p.kind) ?? "BUTTON";
  const selected = flag(p.selected);
  const disabled = flag(p.disabled);
  const name = str(p.label);
  const inside = nodes(p.content).length > 0;
  const shown: ReactNode = inside ? slot("content") : name;
  const tone = tokenOf(p.tone);
  const Toggle = TOGGLES[kind];
  if (Toggle) {
    const input = {
      role: ({ SWITCH: "switch", CHECK: "checkbox", RADIO: "radio" } as const)[kind as "SWITCH" | "CHECK" | "RADIO"],
      "aria-label": inside ? name : undefined,
      "data-kind": kind.toLowerCase(),
      onKeyDown: kind === "RADIO" ? (e: KeyboardEvent<HTMLElement>) => along(e, "radio") : undefined,
    };
    return (
      <FormControlLabel
        data-part="press"
        disabled={disabled}
        label={shown}
        control={<Toggle checked={selected} size="small" onChange={() => event("click")} slotProps={{ input }} />}
        sx={{ m: 0, ml: kind === "SWITCH" ? -0.5 : -0.75, maxWidth: "100%", minWidth: 0, alignItems: "center", "& .MuiCheckbox-root, & .MuiRadio-root": { p: 0.75 }, "& .MuiFormControlLabel-label": { minWidth: 0 } }}
      />
    );
  }
  const common = {
    "data-part": "press",
    "data-kind": kind.toLowerCase(),
    "aria-label": inside ? name : undefined,
    disabled,
    onClick: (e: MouseEvent) => {
      // a container around it that can be pressed as well leaves this click to it
      e.stopPropagation();
      event("click");
    },
  };
  // as wide as its words: a frame says how wide it may get
  const sx: SxProps<Theme> = { minWidth: 0, minHeight: "2.25rem", maxWidth: "100%", gap: 0.75 };
  if (kind === "TOGGLE") {
    return (
      <ToggleButton {...common} value={name} selected={selected} size="small" sx={{ ...sx, px: 1.5, textTransform: "none" }}>
        {shown}
      </ToggleButton>
    );
  }
  if (kind === "TAB") {
    return (
      <Button {...common} role="tab" aria-selected={selected} onKeyDown={(e) => along(e, "tab")} color={selected ? "primary" : "inherit"} sx={{ ...sx, borderRadius: 0, borderBottom: 2, borderColor: selected ? "primary.main" : "transparent" }}>
        {shown}
      </Button>
    );
  }
  if (kind === "OPTION") {
    // one of several is as wide as its place among them
    return (
      <Button {...common} role="option" aria-selected={selected} onKeyDown={(e) => along(e, "option")} variant={selected ? "contained" : "outlined"} disableElevation fullWidth sx={sx}>
        {shown}
      </Button>
    );
  }
  return (
    <Button
      {...common}
      variant={kind === "PLAIN" ? "text" : tone ? "contained" : "outlined"}
      disableElevation
      sx={{ ...sx, ...(tone && kind !== "PLAIN" && !disabled ? { bgcolor: tone, color: "var(--xtmd-color-surface)", "&:hover": { bgcolor: `color-mix(in srgb, ${tone} 86%, var(--xtmd-color-ink))` } } : tone && !disabled ? { color: tone } : {}) }}
    >
      {shown}
    </Button>
  );
}

export function Field({ node, event, write }: ReactWidgetProps) {
  const p = node.inputs;
  const lines = Math.max(1, Math.min(20, Math.round(Number(str(p.lines))) || 1));
  const shown = str(p.value);
  const [typed, setTyped] = useState(shown);
  const page = useRef(shown);
  page.current = shown;
  const composing = useRef(false);
  useEffect(() => setTyped(shown), [shown]);
  const give = (text: string) => {
    write("value", { text });
    // the page's value wins: a write it refused shows what $state holds again
    setTimeout(() => setTyped(page.current));
  };
  return (
    <TextField
      data-part="field"
      label={str(p.label)}
      placeholder={str(p.placeholder) || undefined}
      value={typed}
      size="small"
      fullWidth
      multiline={lines > 1}
      minRows={lines > 1 ? lines : undefined}
      onChange={(e) => {
        setTyped(e.target.value);
        if (!composing.current) give(e.target.value);
      }}
      onCompositionStart={() => (composing.current = true)}
      onCompositionEnd={(e) => {
        composing.current = false;
        give((e.target as HTMLInputElement).value);
      }}
      onKeyDown={(e) => {
        // Enter submits a one-line field; a longer one takes Ctrl or Cmd with it
        if (e.key !== "Enter" || composing.current || e.nativeEvent.isComposing || (lines > 1 && !(e.ctrlKey || e.metaKey))) return;
        e.preventDefault();
        event("submit");
      }}
      onClick={(e) => e.stopPropagation()}
    />
  );
}

export function Meter({ node }: ReactWidgetProps) {
  const most = num(node.inputs.max) ?? 100;
  const value = Math.min(Math.max(num(node.inputs.value) ?? 0, 0), most);
  const tone = tokenOf(node.inputs.tone);
  return (
    <LinearProgress
      data-part="meter"
      variant="determinate"
      role="meter"
      aria-label={str(node.inputs.label)}
      aria-valuemin={0}
      aria-valuemax={most}
      aria-valuenow={value}
      value={most > 0 ? (value / most) * 100 : 0}
      sx={{ height: 8, minWidth: 0, borderRadius: 4, "& .MuiLinearProgress-bar": { borderRadius: 4, ...(tone ? { backgroundColor: tone } : {}) } }}
    />
  );
}

export function Slider({ node, write }: ReactWidgetProps) {
  const id = useId();
  const ends = endsOf(node);
  const value = exact(node.inputs.value);
  return (
    <Box data-part="slider" onClick={(e) => e.stopPropagation()} sx={{ minWidth: 0 }}>
      <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
        <Typography id={id} component="span" variant="body2" color="textSecondary" sx={{ minWidth: 0 }}>
          {str(node.inputs.label)}
        </Typography>
        <Typography component="output" variant="body2" aria-hidden sx={{ fontVariantNumeric: "tabular-nums", fontWeight: "fontWeightMedium" }}>
          {value?.show() ?? ""}
        </Typography>
      </Box>
      <Box sx={{ px: 1.75 }}>
        <MuiSlider
          aria-labelledby={id}
          value={Number(value?.show() ?? ends.low.show())}
          min={Number(ends.low.show())}
          max={Number(ends.high.show())}
          step={Number(ends.step.show())}
          disabled={flag(node.inputs.disabled)}
          getAriaValueText={() => value?.show() ?? ""}
          size="small"
          // the part of the thumb a finger may touch stays within the slider at its ends
          sx={{ display: "block", "& .MuiSlider-thumb::after": { width: 28, height: 28 } }}
          onChange={(_, to) => {
            const x = exact({ num: String(Array.isArray(to) ? to[0] : to) });
            const v = x && snap(x, ends);
            if (v && !(value && v.equals(value))) write("value", { num: v.show() });
          }}
        />
      </Box>
    </Box>
  );
}
