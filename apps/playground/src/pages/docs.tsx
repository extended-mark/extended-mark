import { hydrateRoot } from "react-dom/client";
import live from "#docs/live";
import { Article, Docs, type DocGiven } from "../site/docs.js";
import { given } from "./given.js";

const page = given<DocGiven>();
hydrateRoot(document.getElementById("app")!, <Docs {...page} html="" />);
// a doc that is only read stays the HTML it is
void live[page.slug]?.().then(({ default: Doc }) => hydrateRoot(document.getElementById("doc")!, <Article Doc={Doc} />, { identifierPrefix: "doc" }));

document.addEventListener("click", (e) => {
  const button = (e.target as Element).closest<HTMLElement>("[data-copy]");
  if (!button) return;
  // with no line break at its end, which would run a command as it is pasted
  void navigator.clipboard?.writeText(button.parentElement!.querySelector("pre")!.textContent!.trimEnd()).then(() => {
    button.dataset.done = "";
    button.setAttribute("aria-label", "Copied");
    setTimeout(() => {
      delete button.dataset.done;
      button.setAttribute("aria-label", "Copy");
    }, 1600);
  });
});
