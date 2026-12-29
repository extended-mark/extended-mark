// The pages of the pack, one at a time, at a width the reader picks, beside what was written.

const pages = await (await fetch("/pages.json")).json();
const $ = (id) => document.getElementById(id);
const WIDTHS = [["Phone", 360], ["Tablet", 768], ["Desktop", 1280]];
let name = pages.some((p) => p.name === location.hash.slice(1)) ? location.hash.slice(1) : pages[0].name;
let width = 1280;
let dark = false;

/** Buttons of which one is on. */
function choices(into, all, picked, pick) {
  into.replaceChildren(...all.map(([label, value, id]) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.id = id;
    b.setAttribute("aria-pressed", String(value === picked));
    b.onclick = () => pick(value);
    return b;
  }));
}

function load() {
  const page = pages.find((p) => p.name === name);
  $("frame").src = `/page.html?name=${name}${dark ? "&theme=dark" : ""}`;
  $("source").textContent = page.source;
  $("dark").setAttribute("aria-pressed", String(dark));
  choices($("pages"), pages.map((p) => [p.title, p.name, `page-${p.name}`]), name, (n) => {
    name = n;
    history.replaceState(null, "", `#${n}`);
    load();
  });
}

function size() {
  $("frame").style.width = `${width}px`;
  $("width").value = String(width);
  $("px").textContent = `${width}`;
  choices($("widths"), WIDTHS.map(([l, w]) => [l, w, `width-${w}`]), width, (w) => {
    width = w;
    size();
  });
}

$("width").oninput = (e) => {
  width = Number(e.target.value);
  size();
};
$("dark").onclick = () => {
  dark = !dark;
  load();
};
load();
size();
