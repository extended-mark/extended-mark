"use client";
// @extended-mark/mui: Extended Mark's documents drawn with Material UI. `material` is an adapter: a component of the
// library's for each of core's widgets that a reader sees or uses, given to a page as its `components`. What lays a page
// out (`frame`, `card`) and what is drawn by points (`canvas`, `plane`) is Extended Mark's, in every library.

import type { ComponentType } from "react";
import type { ReactWidgetProps } from "@extended-mark/react";
import { Field, Meter, Press, Slider } from "./controls.js";
import { Icon } from "./icons.js";
import { Overlay } from "./overlay.js";
import { Anchor, Bullets, Code, Grid, Heading, Item, Label, Paragraph, Quote, Rule } from "./text.js";

export const material: Record<string, ComponentType<ReactWidgetProps>> = {
  "core/label": Label,
  "core/icon": Icon,
  "core/press": Press,
  "core/field": Field,
  "core/meter": Meter,
  "core/slider": Slider,
  "core/overlay": Overlay,
  "core/paragraph": Paragraph,
  "core/heading": Heading,
  "core/bullets": Bullets,
  "core/item": Item,
  "core/quote": Quote,
  "core/code": Code,
  "core/table": Grid,
  "core/divider": Rule,
  "core/link": Anchor,
};

/** The widgets it draws, by full name: what `xtmd-react` is told with `--components`. */
export const drawn: string[] = Object.keys(material);

export { Material, tokens } from "./surface.js";
