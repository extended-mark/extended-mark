import { hydrateRoot } from "react-dom/client";
import { Demos, type Example } from "../site/demos.js";
import { given } from "./given.js";

hydrateRoot(document.getElementById("app")!, <Demos all={given<Example[]>()} />);
