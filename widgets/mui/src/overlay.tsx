"use client";
// What opens over the page: Material UI's Popover, Menu's keys, Tooltip and Dialog, all inside the page's own element, so
// that what is in them has the page's tokens.

import { useRef, type KeyboardEvent } from "react";
import { Box, Dialog, Popover, Tooltip } from "@mui/material";
import { flag, kase, str } from "@extended-mark/widgets";
import type { ReactWidgetProps } from "@extended-mark/react";

const INSIDE = "button:not(:disabled), [href], input:not(:disabled), select, textarea, [tabindex]:not([tabindex='-1'])";

export function Overlay({ node, event, write, slot }: ReactWidgetProps) {
  const mode = kase(node.inputs.mode) ?? "POPOVER";
  const open = flag(node.inputs.open);
  const name = str(node.inputs.label);
  const anchor = useRef<HTMLSpanElement>(null);
  const root = () => anchor.current?.closest<HTMLElement>("[data-xtmd-root]") ?? document.body;
  const set = (want: boolean) => {
    if (want === open) return;
    write("open", { bool: want });
    event("open_changed");
  };
  if (mode === "TOOLTIP") {
    return (
      <Tooltip open={open} onOpen={() => set(true)} onClose={() => set(false)} title={<Box>{slot("body")}</Box>} describeChild slotProps={{ popper: { container: root } }}>
        <Box component="span" ref={anchor} data-part="overlay" sx={{ display: "inline-block" }}>
          {slot("anchor")}
        </Box>
      </Tooltip>
    );
  }
  /** A menu's items are whatever the body holds, moved through with the arrow keys. */
  const along = (e: KeyboardEvent<HTMLElement>) => {
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (mode !== "MENU" || !step) return;
    e.preventDefault();
    const items = [...e.currentTarget.querySelectorAll<HTMLElement>(INSIDE)];
    items[(items.indexOf(document.activeElement as HTMLElement) + step + items.length) % items.length]?.focus();
  };
  const body = (
    <Box className="xtmd-overlay-body" onKeyDown={along} onClick={(e) => e.stopPropagation()} sx={{ p: 2, maxWidth: "100%" }}>
      {slot("body")}
    </Box>
  );
  return (
    <>
      {/* a press on what is in the anchor opens it, whatever that is */}
      <Box component="span" ref={anchor} data-part="overlay" data-open={open} onClickCapture={() => set(!open)} sx={{ display: "inline-block" }}>
        {slot("anchor")}
      </Box>
      {mode === "DIALOG" ? (
        <Dialog open={open} onClose={() => set(false)} container={root} slotProps={{ paper: { "aria-label": name || undefined } }}>
          {body}
        </Dialog>
      ) : (
        <Popover open={open} onClose={() => set(false)} container={root} anchorEl={() => anchor.current} anchorOrigin={{ vertical: "bottom", horizontal: "left" }} slotProps={{ paper: { role: "dialog", "aria-label": name || undefined, sx: { mt: 0.5 } } }}>
          {body}
        </Popover>
      )}
    </>
  );
}
