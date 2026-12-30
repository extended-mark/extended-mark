import { hydrateRoot } from "react-dom/client";
import { Home, type Given } from "../site/home.js";
import { given } from "./given.js";

hydrateRoot(document.getElementById("app")!, <Home {...given<Given>()} />);
