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
