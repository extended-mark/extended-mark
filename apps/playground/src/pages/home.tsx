import { hydrateRoot } from "react-dom/client";
import type { Ir } from "@extended-mark/react";
import { Home } from "../site/home.js";
import { given } from "./given.js";

hydrateRoot(document.getElementById("app")!, <Home ir={given<Ir>()} />);
