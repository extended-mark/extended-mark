// The test host: a page drawn with `material` inside a theme of the host's, from its IR or as the engine built it (#page).
import { createElement as h, StrictMode, useState } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { ThemeProvider, createTheme } from "@mui/material";
import { Material, material } from "../dist/index.js";
import { page } from "#page";

const themes = Object.fromEntries(["light", "dark"].map((mode) => [mode, createTheme({ palette: { mode, primary: { main: mode === "dark" ? "#66ccaa" : "#006644" } }, shape: { borderRadius: 12 } })]));
let setMode;
const heard = [];

export function App() {
  const [mode, set] = useState("light");
  setMode = set;
  const { of, props } = page();
  return h(ThemeProvider, { theme: themes[mode] }, h(Material, null, h(of, { ...props, components: material, page: { theme: mode.toUpperCase() }, onError: (e) => heard.push(e) })));
}

const root = document.getElementById("app");
if (window.__mine) hydrateRoot(root, h(StrictMode, null, h(App)), { onRecoverableError: (e) => heard.push(String(e)) });
else createRoot(root).render(h(StrictMode, null, h(App)));

window.__test = { heard, setMode: (m) => setMode(m) };
