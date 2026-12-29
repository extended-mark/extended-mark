// Extended Mark's documents drawn with shadcn/ui: what an app that has shadcn/ui writes once. The components in ui/ are
// shadcn's own; each function here gives one of them what a widget of core's says. It covers what the
// site's documents use, and a widget it leaves out is drawn by Extended Mark.

import { useEffect, useId, useRef, useState, type ComponentType, type KeyboardEvent, type ReactNode } from "react";
import { Check, CircleAlert, Clock, Info, Mail, Plus, Search, ShoppingCart, Star, Trash2, User, X, type LucideIcon } from "lucide-react";
import type { ReactWidgetProps } from "@extended-mark/react";
import { endsOf, exact, flag, inner, kase, list, nodes, num, snap, str, tokenVar } from "@extended-mark/widgets";
import "#shadcn.css";
import { cn } from "./cn.js";
import { Button } from "./ui/button.js";
import { Checkbox } from "./ui/checkbox.js";
import { Input } from "./ui/input.js";
import { Label } from "./ui/label.js";
import { Slider } from "./ui/slider.js";
import { Switch } from "./ui/switch.js";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./ui/table.js";
import { Textarea } from "./ui/textarea.js";

/** A token's custom property on the page. */
function tokenOf(v: Parameters<typeof inner>[0]): string | undefined {
  const t = inner(v);
  if (!t || !("token" in t)) return undefined;
  const dot = t.token.lastIndexOf(".");
  return `var(${tokenVar(t.token.slice(0, dot), t.token.slice(dot + 1))})`;
}

/** What one of several is, and the group it moves along with the arrow keys. */
const ROLES: Record<string, { role: string; group: string; chosen: "aria-selected" | "aria-checked" }> = {
  OPTION: { role: "option", group: "listbox", chosen: "aria-selected" },
  TAB: { role: "tab", group: "tablist", chosen: "aria-selected" },
  RADIO: { role: "radio", group: "radiogroup", chosen: "aria-checked" },
};

function along(e: KeyboardEvent<HTMLElement>, { role, group }: { role: string; group: string }) {
  const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
  const all = step ? [...(e.currentTarget.closest(`[role=${group}]`)?.querySelectorAll<HTMLElement>(`[role=${role}]:not(:disabled)`) ?? [])] : [];
  if (!all.length) return;
  e.preventDefault();
  all[(all.indexOf(e.currentTarget) + step + all.length) % all.length]?.focus();
}

function Press({ node, event, slot }: ReactWidgetProps) {
  const id = useId();
  const p = node.inputs;
  const kind = kase(p.kind) ?? "BUTTON";
  const selected = flag(p.selected);
  const disabled = flag(p.disabled);
  const name = str(p.label);
  const inside = nodes(p.content).length > 0;
  const shown: ReactNode = inside ? slot("content") : name;
  const click = () => event("click");
  if (kind === "SWITCH" || kind === "CHECK") {
    const Toggle = kind === "SWITCH" ? Switch : Checkbox;
    return (
      <div data-part="press" className="flex min-h-9 items-center gap-2">
        <Toggle id={id} checked={selected} disabled={disabled} onCheckedChange={click} />
        <Label htmlFor={id}>{shown}</Label>
      </div>
    );
  }
  const one = ROLES[kind];
  const option = one ? { role: one.role, [one.chosen]: selected, onKeyDown: (e: KeyboardEvent<HTMLElement>) => along(e, one) } : kind === "TOGGLE" ? { "aria-pressed": selected } : {};
  const variant = kind === "TAB" ? (selected ? "secondary" : "ghost") : one || kind === "TOGGLE" ? (selected ? "default" : "outline") : kind === "PLAIN" ? "ghost" : inner(p.tone) ? "default" : "outline";
  return (
    <Button data-part="press" type="button" variant={variant} disabled={disabled} aria-label={inside ? name : undefined} onClick={click} className={cn("max-w-full min-w-0", kind === "OPTION" && "w-full")} {...option}>
      {shown}
    </Button>
  );
}

function Field({ node, event, write }: ReactWidgetProps) {
  const id = useId();
  const lines = Number(str(node.inputs.lines)) || 1;
  // the two take the same of what is given here
  const Box = (lines > 1 ? Textarea : Input) as typeof Input;
  const shown = str(node.inputs.value);
  const [typed, setTyped] = useState(shown);
  const page = useRef(shown);
  page.current = shown;
  const composing = useRef(false);
  useEffect(() => setTyped(shown), [shown]);
  const give = (text: string) => {
    write("value", { text });
    // a write the page refused shows what $state holds again
    setTimeout(() => setTyped(page.current));
  };
  return (
    <div data-part="field" className="grid gap-2">
      <Label htmlFor={id}>{str(node.inputs.label)}</Label>
      <Box
        id={id}
        value={typed}
        placeholder={str(node.inputs.placeholder) || undefined}
        onChange={(e) => {
          setTyped(e.target.value);
          if (!composing.current) give(e.target.value);
        }}
        onCompositionStart={() => (composing.current = true)}
        onCompositionEnd={(e) => {
          composing.current = false;
          give(e.currentTarget.value);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing && (lines < 2 || e.ctrlKey || e.metaKey)) event("submit");
        }}
      />
    </div>
  );
}

function Slide({ node, write }: ReactWidgetProps) {
  const box = useRef<HTMLDivElement>(null);
  const ends = endsOf(node);
  const value = exact(node.inputs.value);
  const label = str(node.inputs.label);
  // shadcn's slider gives its thumb no name, and a screen reader needs one
  useEffect(() => box.current?.querySelector("[role=slider]")?.setAttribute("aria-label", label));
  return (
    <div ref={box} data-part="slider" className="grid gap-3 py-1">
      <div className="flex justify-between gap-2 text-sm">
        <span className="font-medium">{label}</span>
        <output aria-hidden className="text-muted-foreground tabular-nums">
          {value?.show() ?? ""}
        </output>
      </div>
      <Slider
        value={[Number(value?.show() ?? ends.low.show())]}
        min={Number(ends.low.show())}
        max={Number(ends.high.show())}
        step={Number(ends.step.show())}
        disabled={flag(node.inputs.disabled)}
        onValueChange={([to]) => {
          const x = exact({ num: String(to) });
          const v = x && snap(x, ends);
          if (v && !(value && v.equals(value))) write("value", { num: v.show() });
        }}
      />
    </div>
  );
}

const SIZE: Record<string, string> = { SMALL: "text-sm", LARGE: "text-xl" };
const WEIGHT: Record<string, string> = { MEDIUM: "font-medium", BOLD: "font-semibold" };

function Words({ node: { inputs: p } }: ReactWidgetProps) {
  return (
    <span data-part="label" className={cn("block max-w-full min-w-0", SIZE[kase(p.size) ?? ""], WEIGHT[kase(p.weight) ?? ""], !flag(p.wrap, true) && "whitespace-nowrap")} style={{ color: tokenOf(p.tone) }}>
      {str(p.value)}
    </span>
  );
}

const GLYPHS: Record<string, LucideIcon> = { CHECK: Check, CROSS: X, INFO: Info, PLUS: Plus, ALERT: CircleAlert, CLOCK: Clock, CART: ShoppingCart, MAIL: Mail, USER: User, SEARCH: Search, STAR: Star, TRASH: Trash2 };

function Glyph({ node: { inputs: p } }: ReactWidgetProps) {
  const Icon = GLYPHS[kase(p.name) ?? ""] ?? Info;
  return <Icon data-part="icon" aria-hidden className="size-5 shrink-0" style={{ color: tokenOf(p.tone) }} />;
}

function Heading({ node: { inputs: p }, slot }: ReactWidgetProps) {
  const level = Math.min(3, Math.max(1, Math.round(num(p.level) ?? 1)));
  const H = `h${level}` as "h1" | "h2" | "h3";
  return (
    <H data-part="heading" className={cn("font-semibold tracking-tight text-balance", ["text-3xl", "text-2xl", "text-xl"][level - 1])}>
      {slot("value")}
    </H>
  );
}

function Paragraph({ slot }: ReactWidgetProps) {
  return (
    <p data-part="paragraph" className="leading-7">
      {slot("value")}
    </p>
  );
}

function Rows({ node: { inputs: p }, slot }: ReactWidgetProps) {
  return (
    <div data-part="table" className="w-fit max-w-full">
      <Table>
        <TableHeader>
          <TableRow>
            {list(p.head).map((_, k) => (
              <TableHead key={k} scope="col">
                {slot(`head.${k}`)}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {list(p.rows).map((row, i) => (
            <TableRow key={i}>
              {list(row).map((_, k) => (
                <TableCell key={k}>{slot(`rows.${i}.${k}`)}</TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export const shadcn: Record<string, ComponentType<ReactWidgetProps>> = {
  "core/press": Press,
  "core/field": Field,
  "core/slider": Slide,
  "core/label": Words,
  "core/icon": Glyph,
  "core/heading": Heading,
  "core/paragraph": Paragraph,
  "core/table": Rows,
};

/** Around a page drawn with `shadcn`: its theme. */
export function Shadcn({ children }: { children: ReactNode }) {
  return <div className="shadcn">{children}</div>;
}
