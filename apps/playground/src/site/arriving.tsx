// A document drawn while its text is still arriving: always the last version of it that compiled.

import { useEffect, useRef, useState } from "react";
import { XtmdDoc, type Ir } from "@extended-mark/react";
import { Material, material } from "@extended-mark/mui";
import { ask, type PackFile } from "../compiler.js";
import { whole } from "../stream.js";
import { useDark } from "./shell.js";

/** `done` once `text` is all of it. */
export function Arriving({ text, done, packs, width }: { text: string; done: boolean; packs: PackFile[]; width: "NARROW" | "MEDIUM" }) {
  const dark = useDark();
  const [ir, setIr] = useState<Ir>();
  const latest = useRef({ text, done, packs });
  latest.current = { text, done, packs };
  const busy = useRef(false);
  const built = useRef("");
  useEffect(() => {
    if (busy.current) return;
    busy.current = true;
    void (async () => {
      // one build at a time, always of the newest text
      for (;;) {
        const now = latest.current;
        const part = now.done ? now.text : whole(now.text);
        if (!part || part === built.current) break;
        built.current = part;
        const a = await ask({ path: "page.xtmd", text: part, packs: now.packs });
        if ("built" in a && a.built?.ir) setIr(a.built.ir as unknown as Ir);
      }
      busy.current = false;
    })();
  }, [text, done, packs]);
  return ir ? (
    <Material>
      <XtmdDoc ir={ir} components={material} page={{ theme: dark ? "DARK" : "LIGHT", width }} />
    </Material>
  ) : null;
}
