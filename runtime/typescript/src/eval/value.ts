// Values while a page runs, or while a constant is worked out. A port of
// compiler/xtmd/src/eval/value.rs.
//
// Values have no cycles and are never changed in place: a write makes a new value along its path
// (page 2: assigning makes a value of its own, and the implementer copies only when one of them is
// changed), so a value can be shared freely. Every item of a list has a hidden identity, kept
// through `add`, `insert`, `remove`, `move`, `sort` and writes, so `mut for` can find the real item
// and rows can follow their items.

import type * as ir from "../generated/ir.js";
import { Num } from "./num.js";
import type { Binding } from "./interp.js";
import type { Drawn } from "../page.js";

export interface Item {
  readonly id: number;
  readonly value: Value;
}

/** A record's field or a case's value: its name and its value. */
export type Entry = readonly [name: string, value: Value];

export interface NumValue {
  readonly kind: "num";
  readonly n: Num;
}

export interface TextValue {
  readonly kind: "text";
  readonly s: string;
}

export interface BoolValue {
  readonly kind: "bool";
  readonly b: boolean;
}

/** Milliseconds. */
export interface DurationValue {
  readonly kind: "duration";
  readonly n: Num;
}

export interface ListValue {
  readonly kind: "list";
  readonly items: readonly Item[];
  /** The list as the page writes it, `[a, b]`, that this one is: each of its items is the one written there, however
   * often it is worked out. None once it is changed, kept in a variable or built by a fn. */
  readonly written?: object;
}

export interface RecordValue {
  readonly kind: "record";
  readonly ty: string;
  /** In the order the record declares them. */
  readonly fields: readonly Entry[];
}

/** An enum's case, a token among them, with the values it carries. */
export interface CaseValue {
  readonly kind: "case";
  /** The enum or token type: `core/stage`, `core/color`. */
  readonly ty: string;
  readonly name: string;
  readonly values: readonly Entry[];
}

export interface OptValue {
  readonly kind: "opt";
  /** `null` for `opt.NONE`. */
  readonly value: Value | null;
}

export interface RangeValue {
  readonly kind: "range";
  readonly low: Value | null;
  readonly high: Value | null;
  readonly step: Value | null;
}

/** A lambda: its code, and what it saw when it was made. */
export interface FnValue {
  readonly kind: "fn";
  readonly params: readonly ir.Param[];
  readonly body: readonly ir.Stmt[];
  readonly captured: readonly [name: string, binding: Binding][];
  /** The widget instance it was made in, for its cells and inputs. */
  readonly owner: number | undefined;
}

/** A view as a value: a description of a call, drawn where it is placed. */
export interface ViewValue {
  readonly kind: "view";
  readonly widget: string;
  /** Its inputs' values, by name, in name order. */
  readonly args: ReadonlyMap<string, Value>;
  readonly slots: { readonly [name: string]: ir.Node[] };
  readonly events: { readonly [name: string]: string };
  /** Its inputs' expressions, as the IR gives them. */
  readonly exprs: { readonly [name: string]: ir.Expr };
  /** The locals where it was made, which its slots' nodes read, as a lambda's body does. */
  readonly captured: readonly [name: string, binding: Binding][];
  /** The widget instance it was made in, for its cells and inputs. */
  readonly owner: number | undefined;
  /** Who it is on the page, for a call of a slot: where its caller wrote it, not where it is placed. */
  readonly at?: string;
}

/** Calls held as a value, drawn where they are placed: a `rich_text`, or what a slot was filled with. */
export interface ContentValue {
  readonly kind: "content";
  readonly of: ContentNodes | ContentParts;
  /** Blocks, and not a sentence. */
  readonly blocks: boolean;
}

export interface ContentNodes {
  readonly nodes: readonly ir.Node[];
  /** The locals where it was made, which its nodes read. */
  readonly captured: readonly [name: string, binding: Binding][];
  /** The widget instance it was made in. */
  readonly owner: number | undefined;
  /** Where its nodes are on the page, for a slot's: its caller's place, not where it is placed. */
  readonly at?: { readonly path: string; readonly key: string };
}

/** Others one after another: rich_texts, or views. */
export interface ContentParts {
  readonly parts: readonly Value[];
}

/** An input's calls, drawn: what a page gives a widget whose input is a rich_text or a view. */
export interface NodesValue {
  readonly kind: "nodes";
  readonly nodes: readonly Drawn[];
}

export type Value =
  | NumValue
  | TextValue
  | BoolValue
  | DurationValue
  | ListValue
  | RecordValue
  | CaseValue
  | OptValue
  | RangeValue
  | FnValue
  | ViewValue
  | ContentValue
  | NodesValue;

const TRUE: BoolValue = { kind: "bool", b: true };
const FALSE: BoolValue = { kind: "bool", b: false };
const NONE: OptValue = { kind: "opt", value: null };

/** A number: a Num, or a JS whole number. */
export function num(n: Num | number): Value {
  return { kind: "num", n: typeof n === "number" ? Num.int(n) : n };
}

export function text(s: string): Value {
  return { kind: "text", s };
}

export function bool(b: boolean): Value {
  return b ? TRUE : FALSE;
}

/** A duration of `ms` milliseconds: a Num, or a JS whole number. */
export function duration(ms: Num | number): Value {
  return { kind: "duration", n: typeof ms === "number" ? Num.int(ms) : ms };
}

export function some(v: Value): Value {
  return { kind: "opt", value: v };
}

export function none(): Value {
  return NONE;
}

/** A list of these values, each with a new identity: `ids.next` is the last one given out. */
export function list(values: readonly Value[], ids: { next: number }): Value {
  const items: Item[] = new Array(values.length);
  for (let k = 0; k < values.length; k++) {
    ids.next += 1;
    items[k] = { id: ids.next, value: values[k] };
  }
  return { kind: "list", items };
}

/** A value as a variable keeps it: its lists' items are who they are by their numbers, and no longer by where they
 * were written, since a write can move them. */
export function kept(v: Value): Value {
  const entries = (of: readonly Entry[]): readonly Entry[] => {
    const out = of.map(([n, x]) => [n, kept(x)] as const);
    return out.every(([, x], k) => x === of[k][1]) ? of : out;
  };
  switch (v.kind) {
    case "list": {
      const items = v.items.map((i) => {
        const x = kept(i.value);
        return x === i.value ? i : { id: i.id, value: x };
      });
      return v.written === undefined && items.every((i, k) => i === v.items[k]) ? v : { kind: "list", items };
    }
    case "record": {
      const fields = entries(v.fields);
      return fields === v.fields ? v : { ...v, fields };
    }
    case "case": {
      const values = entries(v.values);
      return values === v.values ? v : { ...v, values };
    }
    case "opt": {
      const x = v.value === null ? null : kept(v.value);
      return x === v.value ? v : { kind: "opt", value: x };
    }
    default:
      return v;
  }
}

export function record(ty: string, fields: readonly Entry[]): RecordValue {
  return { kind: "record", ty, fields };
}

export function caseOf(ty: string, name: string, values: readonly Entry[] = []): CaseValue {
  return { kind: "case", ty, name, values };
}

/** A record's field, or a case's value, by name: the first of that name. */
export function entry(entries: readonly Entry[], name: string): Value | undefined {
  for (const [n, v] of entries) {
    if (n === name) {
      return v;
    }
  }
  return undefined;
}

export function asNum(v: Value): Num | undefined {
  return v.kind === "num" || v.kind === "duration" ? v.n : undefined;
}

export function asBool(v: Value): boolean | undefined {
  return v.kind === "bool" ? v.b : undefined;
}

export function asText(v: Value): string | undefined {
  return v.kind === "text" ? v.s : undefined;
}

/** The name of the value's own type, which an interface's fn is sent to. */
export function typeName(v: Value): string {
  switch (v.kind) {
    case "num":
      return "core/number";
    case "text":
      return "core/text";
    case "bool":
      return "core/bool";
    case "duration":
      return "core/duration";
    case "list":
      return "core/list";
    case "record":
      return v.ty;
    case "case":
      return v.ty;
    case "opt":
      return "core/opt";
    case "range":
      return "core/range";
    case "fn":
      return "fn";
    case "view":
    case "nodes":
      return "core/view";
    case "content":
      return "core/rich_text";
  }
}

/** Code point order, as Rust compares strings (UTF-8 bytes): -1, 0 or 1. */
export function compareText(a: string, b: string): number {
  const n = Math.min(a.length, b.length);
  for (let k = 0; k < n; k++) {
    let x = a.charCodeAt(k);
    let y = b.charCodeAt(k);
    if (x !== y) {
      // surrogates (U+D800..U+DFFF) stand for code points above U+FFFF: put them after U+E000..U+FFFF
      if (x >= 0xd800 && y >= 0xd800) {
        x = x >= 0xe000 ? x - 0x800 : x + 0x2000;
        y = y >= 0xe000 ? y - 0x800 : y + 0x2000;
      }
      return x < y ? -1 : 1;
    }
  }
  return a.length === b.length ? 0 : a.length < b.length ? -1 : 1;
}

/** An object's entries in its keys' order, as a Rust BTreeMap iterates them. */
export function sortedEntries<T>(o: { readonly [key: string]: T } | undefined): [string, T][] {
  if (o === undefined) {
    return [];
  }
  const out = Object.entries(o);
  if (out.length > 1) {
    out.sort((p, q) => compareText(p[0], q[0]));
  }
  return out;
}

function objectOf<T>(entries: Iterable<readonly [string, T]>): { [key: string]: T } {
  // a BTreeMap: keys in order, the last of a name wins
  const map = new Map<string, T>();
  for (const [k, v] of entries) {
    map.set(k, v);
  }
  const out: { [key: string]: T } = {};
  for (const k of [...map.keys()].sort(compareText)) {
    Object.defineProperty(out, k, { value: map.get(k), enumerable: true, writable: true, configurable: true });
  }
  return out;
}

/** The IR's form of a value, for the IR, observations and Markdown. */
export function toIr(v: Value): ir.Expr {
  switch (v.kind) {
    case "num":
      return { num: v.n.show() };
    case "text":
      return { text: v.s };
    case "bool":
      return { bool: v.b };
    case "duration":
      return { duration: v.n.show() };
    case "list":
      return { list: v.items.map((i) => toIr(i.value)) };
    case "record":
      return { record: { fields: objectOf(v.fields.map(([n, x]) => [n, toIr(x)] as const)), type: v.ty } };
    case "case": {
      const c: ir.ExprCase = { enum: v.ty, name: v.name };
      if (v.values.length > 0) {
        c.values = objectOf(v.values.map(([n, x]) => [n, toIr(x)] as const));
      }
      return { case: c };
    }
    case "opt":
      return v.value === null ? { none: {} } : { some: toIr(v.value) };
    case "range": {
      const r: ir.ExprRange = {};
      if (v.high !== null) {
        r.high = toIr(v.high);
      }
      if (v.low !== null) {
        r.low = toIr(v.low);
      }
      if (v.step !== null) {
        r.step = toIr(v.step);
      }
      return { range: r };
    }
    case "fn":
      return { text: "<fn>" };
    case "view": {
      const view: ir.ViewValue = { args: objectOf([...v.args].map(([k, x]) => [k, toIr(x)] as const)), widget: v.widget };
      if (Object.keys(v.events).length > 0) {
        view.events = { ...v.events };
      }
      if (Object.keys(v.slots).length > 0) {
        view.slots = { ...v.slots };
      }
      return { view };
    }
    case "content": {
      const rich = (nodes: ir.Node[]): ir.Expr => ({ rich: v.blocks ? { nodes, blocks: true } : { nodes } });
      if ("parts" in v.of) return rich(v.of.parts.map((p, k) => ({ place: v.blocks ? { site: `j${k}`, view: toIr(p) } : { site: `j${k}`, view: toIr(p), sentence: true } })));
      // the locals it was made with, declared in front of it
      const lets = v.of.captured.flatMap(([name, b]): ir.Node[] => ("value" in b ? [{ declare: { let: { name, type: { name: typeName(b.value) }, value: toIr(b.value) } } }] : []));
      return rich([...lets, ...v.of.nodes]);
    }
    case "nodes":
      return { list: v.nodes.map((n) => ({ text: n.path })) };
  }
}

/** A value with its lists' items numbered anew, in the order they are in: `ids.next` is the last one given out. */
export function numbered(v: Value, ids: { next: number }): Value {
  switch (v.kind) {
    case "list":
      return { kind: "list", items: v.items.map((i) => ({ id: ++ids.next, value: numbered(i.value, ids) })) };
    case "record":
      return { ...v, fields: v.fields.map(([n, x]) => [n, numbered(x, ids)] as const) };
    case "case":
      return { ...v, values: v.values.map(([n, x]) => [n, numbered(x, ids)] as const) };
    case "opt":
      return v.value === null ? v : { kind: "opt", value: numbered(v.value, ids) };
    default:
      return v;
  }
}

/** What a value is, as a text: two are the same exactly when they are the same value. */
function keyOf(v: Value): string {
  const entries = (of: readonly (readonly [string, Value])[]): string =>
    [...of]
      .sort(([a], [b]) => compareText(a, b))
      .map(([n, x]) => `${n}:${keyOf(x)}`)
      .join(",");
  switch (v.kind) {
    case "list":
      return `[${v.items.map((i) => keyOf(i.value)).join(",")}]`;
    case "record":
      return `${v.ty}{${entries(v.fields)}}`;
    case "case":
      return `${v.ty}.${v.name}(${entries(v.values)})`;
    case "opt":
      return v.value === null ? "none" : `some(${keyOf(v.value)})`;
    default:
      return JSON.stringify(toIr(v));
  }
}

/** A value from outside in the place of another: an item of a list there that the new one has too is the same item,
 * so its row stays. It is known by its value, so one that is in either list more than once is no one item, unless the
 * whole list is as it was. */
export function keptItems(v: Value, old: Value | undefined): Value {
  const entries = (of: readonly (readonly [string, Value])[], was: readonly (readonly [string, Value])[]) => {
    const at = new Map(was);
    return of.map(([n, x]) => [n, keptItems(x, at.get(n))] as const);
  };
  switch (v.kind) {
    case "list": {
      if (old?.kind !== "list") return v;
      const [keys, before] = [v.items.map((i) => keyOf(i.value)), old.items.map((i) => keyOf(i.value))];
      if (keys.length === before.length && keys.every((k, at) => k === before[at])) return old;
      const times = (of: readonly string[]) => of.reduce((m, k) => m.set(k, (m.get(k) ?? 0) + 1), new Map<string, number>());
      const [now, then] = [times(keys), times(before)];
      const item = new Map(old.items.map((i, at) => [before[at], i]));
      return { kind: "list", items: v.items.map((i, at) => (now.get(keys[at]) === 1 && then.get(keys[at]) === 1 ? item.get(keys[at])! : i)) };
    }
    case "record":
      return old?.kind === "record" && old.ty === v.ty ? { ...v, fields: entries(v.fields, old.fields) } : v;
    case "case":
      return old?.kind === "case" && old.ty === v.ty && old.name === v.name ? { ...v, values: entries(v.values, old.values) } : v;
    case "opt":
      return v.value !== null && old?.kind === "opt" && old.value !== null ? { kind: "opt", value: keptItems(v.value, old.value) } : v;
    default:
      return v;
  }
}

/** What a page starts with, numbered once it is settled: by what it holds, and not by how it came to hold it, so the
 * same values give the same ids on a server as in a browser. Gives the last number. */
export function numberedStart(...of: Map<string, Value>[]): number {
  const ids = { next: 0 };
  for (const m of of) for (const k of [...m.keys()].sort(compareText)) m.set(k, numbered(m.get(k)!, ids));
  return ids.next;
}

/** The helpers, under the type's name: `Value.text("a")`, `Value.some(v)`, `Value.none()`. */
export const Value = {
  num,
  text,
  bool,
  duration,
  some,
  none,
  list,
  record,
  caseOf,
  entry,
  asNum,
  asBool,
  asText,
  typeName,
  toIr,
};
