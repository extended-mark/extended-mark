// What the site uses of react-dom: its types (@types/react-dom) aren't needed for three functions.
declare module "react-dom/client" {
  import type { ReactNode } from "react";
  interface Root {
    render(node: ReactNode): void;
    unmount(): void;
  }
  export function createRoot(container: Element): Root;
  export function hydrateRoot(container: Element, node: ReactNode, options?: { identifierPrefix?: string }): Root;
}
declare module "react-dom/server" {
  import type { ReactNode } from "react";
  export function renderToString(node: ReactNode, options?: { identifierPrefix?: string }): string;
}
