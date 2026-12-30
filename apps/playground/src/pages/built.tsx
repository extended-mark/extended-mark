import { hydrateRoot } from "react-dom/client";
import { Built } from "../site/built.js";
import { given } from "./given.js";

hydrateRoot(document.getElementById("app")!, <Built facts={given<[string, string][]>()} />);
