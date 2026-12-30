#!/usr/bin/env node
// texts.json: texts with the widest the check takes them for, in em, which egui's and Android's tests measure in
// their own fonts. Written again with: node tools/frames/texts.mjs

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { widest } from "./check.mjs";
import { KNOWN } from "./frames.mjs";

const LETTERS = [..."abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,:;!?'\"()[]/\\-+=<>*_%@&#$€äéßñØ…–—"];
const MORE = ["Milk and 2 eggs", "The delivery arrives on Thursday between nine and noon, unless it rains.", "доставка в четверг", "παράδοση", "東京都渋谷区", "WWW", "illicit", "10:45–11:30"];

export const texts = [...LETTERS.map((l) => l.repeat(10)), ...KNOWN, ...MORE].flatMap((text) => [false, true].map((bold) => ({ text, bold, widest: Number(widest(text, bold).toFixed(4)) })));

if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(new URL("texts.json", import.meta.url), `${JSON.stringify(texts, null, 1)}\n`);
