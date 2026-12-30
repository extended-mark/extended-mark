import { hydrateRoot } from "react-dom/client";
import { Downloads, type Release } from "../site/downloads.js";
import { given } from "./given.js";

hydrateRoot(document.getElementById("app")!, <Downloads all={given<Release[]>()} notes={[]} />);
// a link to a release opens its note
const open = () => document.getElementById(location.hash.slice(1))?.querySelector("details")?.setAttribute("open", "");
addEventListener("hashchange", open);
open();
