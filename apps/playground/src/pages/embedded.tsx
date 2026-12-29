import { createRoot } from "react-dom/client";
import type { Ir } from "@extended-mark/react";
import { report } from "../report.js";
import { Embedded } from "../site/embedded.js";
import { link } from "../link.js";

const root = createRoot(document.getElementById("app")!);
try {
  const res = await fetch(link("/basket.ir.json"));
  if (!res.ok) throw new Error(`the page's IR: the server answered ${res.status}`);
  root.render(<Embedded ir={(await res.json()) as Ir} />);
} catch (e) {
  report("embedded-start", (e as Error).message);
  root.render(<Embedded failed={(e as Error).message} />);
}
