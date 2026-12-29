// The trial's frames written as a page of Extended Mark, so that the compiler can be asked about the same ones.

const SPACE = { 4: "space.S", 8: "space.M", 16: "space.L" };
const quoted = (s) => JSON.stringify(s);

const HEAD = `$state {
    names: list<text> = ["Ana"];
    said: text = "";
    size: int 0..10 = 4;
${[4, 8, 12, 20].map((n) => `    max_${n}: text[0..${n}] = "";\n`).join("")}}
@@@
`;

function leaf(n) {
  const text = n.text !== undefined ? quoted(n.text) : n.max ? `$state.max_${n.max}` : "$state.said";
  switch (n.kind) {
    case "text":
      return `@label(${[`value = ${text}`, n.size && `size = text_size.${n.size.toUpperCase()}`, n.bold && "weight = weight.BOLD", n.wrap === false && "wrap = false", n.cut && "clip = true"].filter(Boolean).join(", ")});`;
    case "button":
      return `@press(label = ${text});`;
    case "tick":
      return `@press(label = ${text}, kind = press_kind.CHECK);`;
    case "field":
      return `@field(value = $state.said, label = ${text});`;
    case "slider":
      return `@slider(value = $state.size, label = ${text});`;
    case "icon":
      return "@icon(name = glyph.CHECK);";
    case "image":
      return `@image(src = "a.png", alt = "A picture");`;
    case "table":
      return `@table(head = ["One", "Two"], rows = []);`;
    default:
      return `@code(src = "let a = 1;");`;
  }
}

function node(n, deep) {
  const at = "    ".repeat(deep);
  if (!n.kids) return [`${at}${leaf(n)}`];
  const inputs = [n.dir === "across" && "direction = direction.ACROSS", n.align && n.align !== "start" && `align = align.${n.align.toUpperCase()}`, `gap = ${SPACE[n.gap ?? 8]}`, n.pad && `pad = ${SPACE[n.pad]}`];
  if (n.columns) inputs.push(`columns = ${n.columns}`);
  else if (n.dir === "across") {
    if (n.shares) inputs.push(`shares = [${n.shares.join(", ")}]`);
    if (n.narrow && n.narrow !== "wrap" && !n.shares) inputs.push(`narrow = narrow.${n.narrow.toUpperCase()}`);
    if (n.room === "between") inputs.push("room = room.BETWEEN");
    else if (Array.isArray(n.room)) inputs.push(`room = room.TO(${n.room[0] + 1})`);
  }
  const inner = n.each ? [`${at}    @for (x${deep} in $state.names) {`, ...node(n.kids[0], deep + 2), `${at}    }`] : n.kids.flatMap((k) => node(k, deep + 1));
  const frame = [`${at}@frame(${inputs.filter(Boolean).join(", ")}) {`, ...inner, `${at}}`];
  // what a card draws round its frame, a flex does until there is a card
  return n.card ? [`${at}@flex(pad = space.L, stroke = color.LINE) {`, ...frame.map((l) => `    ${l}`), `${at}}`] : frame;
}

/** One page of all the frames, and the lines each of them is on: [first, last]. */
export function page(frames) {
  let at = HEAD.split("\n").length;
  const lines = [];
  const out = frames.map((f) => {
    const ls = node(f, 0);
    lines.push([at, at + ls.length - 1]);
    at += ls.length + 1;
    return `${ls.join("\n")}\n`;
  });
  return { source: HEAD + out.join("\n"), lines };
}
