// One page, by its name in the address: /page.html?name=shop&theme=dark.
import { run } from "@extended-mark/dom";

const asked = new URLSearchParams(location.search);
const pages = await (await fetch("/pages.json")).json();
const page = pages.find((p) => p.name === asked.get("name")) ?? pages[0];
const dark = asked.get("theme") === "dark";
document.title = page.title;
document.documentElement.dataset.theme = dark ? "dark" : "light";
run(page.ir, document.getElementById("page"), { page: { theme: dark ? "DARK" : "LIGHT" } });
