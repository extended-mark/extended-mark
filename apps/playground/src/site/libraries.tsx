// The component libraries a document on this site can be drawn with.

import type { ReactNode } from "react";
import type { XtmdDocProps } from "@extended-mark/react";
import { Material, material } from "@extended-mark/mui";
import { Shadcn, shadcn } from "./shadcn/adapter.js";

/** Material UI's three shapes, in its blue where that can be seen. */
export const MaterialSign = ({ plain = false }: { plain?: boolean }) => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden fill={plain ? "currentColor" : "#1976d2"}>
    <circle cx="6.5" cy="7" r="4.5" />
    <rect x="13" y="2.5" width="9" height="9" rx="1.5" opacity=".6" />
    <path d="M12 13.5l5 8.5H7z" opacity=".85" />
  </svg>
);

/** shadcn/ui's two strokes. */
const ShadcnSign = () => (
  <svg viewBox="0 0 256 256" width="22" height="22" aria-hidden fill="none" stroke="currentColor" strokeWidth="24" strokeLinecap="round">
    <path d="M208 128l-80 80M192 40L40 192" />
  </svg>
);

export interface Library {
  id: string;
  name: string;
  Sign: (p: { plain: boolean }) => ReactNode;
  Around: (p: { children: ReactNode }) => ReactNode;
  components: XtmdDocProps["components"];
}
export const LIBRARIES: Library[] = [
  { id: "material", name: "Material UI", Sign: MaterialSign, Around: Material, components: material },
  { id: "shadcn", name: "shadcn/ui", Sign: ShadcnSign, Around: Shadcn, components: shadcn },
];
