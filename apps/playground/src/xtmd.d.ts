// A document's text, as esbuild gives it (build.mjs).
declare module "*.xtmd" {
  const text: string;
  export default text;
}
declare module "#shadcn.css";
declare module "*?text" {
  const text: string;
  export default text;
}
declare module "*.xtmdpack" {
  const text: string;
  export default text;
}
// pages/coffee.xtmd as the React engine makes it a component (build.mjs).
declare module "#coffee" {
  import type { ComponentType } from "react";
  import type { XtmdDocProps } from "@extended-mark/react";
  const Coffee: ComponentType<Pick<XtmdDocProps, "components" | "page">>;
  export default Coffee;
}
// The docs of docs/ and the examples as the same engine makes them components: each by its name. On the site a doc comes
// only if something in it can be pressed, when it is asked for.
declare module "#docs" {
  import type { Doc } from "./site/docs.js";
  const docs: Record<string, Doc>;
  export default docs;
}
declare module "#docs/live" {
  import type { Doc } from "./site/docs.js";
  const live: Record<string, (() => Promise<{ default: Doc }>) | undefined>;
  export default live;
}
declare module "#notes" {
  import type { Doc } from "./site/docs.js";
  const notes: Record<string, Doc>;
  export default notes;
}
declare module "#demos" {
  import type { Doc } from "./site/docs.js";
  const examples: Record<string, Doc>;
  export default examples;
}
