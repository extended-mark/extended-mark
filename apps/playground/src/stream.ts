// A document that is still arriving: what of it can be drawn now. It is cut back to its last whole line or call, and the
// blocks still open are ended. A block that needs a part that hasn't come yet still doesn't compile: the page before stays.

/** A model's answer without the code fence some put around it, whatever has come of it. */
export function unwrapped(text: string): string {
  const fence = /^\s*(`{3,}|~{3,})[^\n]*\n/.exec(text);
  if (!fence) return /^\s*[`~]{1,}[a-z]*$/.test(text) ? "" : text;
  const inside = text.slice(fence[0].length);
  const end = inside.lastIndexOf(`\n${fence[1]}`);
  return end >= 0 && !inside.slice(end + 1 + fence[1].length).trim() ? inside.slice(0, end + 1) : inside;
}

/** Where a page's text begins: under its `@@@` line, or at its start when it is only prose. */
function bodyAt(text: string): number {
  const at = /^@@@[ \t]*\n/m.exec(text);
  if (at) return at.index + at[0].length;
  return /^\s*(import|let|record|enum|type|interface|fn|widget|frame|extern|tokens|\$state|\/\/|@@)/.test(text) ? -1 : 0;
}

const bare = (line: string) => line.replace(/"(?:[^"\\]|\\.)*"/g, '""').replace(/\/\/.*$/, "");

/** The part of an unfinished document that is whole, or nothing while only its definitions have come. */
export function whole(text: string): string | undefined {
  const from = bodyAt(text);
  if (from < 0) return undefined;
  // the last line may go on
  const lines = text.slice(from).split("\n").slice(0, -1);
  let kept = 0;
  let open = 0;
  let blocks = 0; // open at `kept`
  let depth = 0; // brackets of a call over several lines
  let fence = false;
  lines.forEach((line, k) => {
    const keep = () => ((kept = k + 1), (blocks = open));
    if (!depth && /^\s*(```|~~~)/.test(line)) {
      fence = !fence;
      if (!fence) keep();
      return;
    }
    if (fence) return;
    const code = bare(line);
    if (!depth && !/^\s*(@[a-z]|\})/.test(line)) return keep();
    if (!depth && /^\s*\}/.test(code)) open--;
    for (const c of code) depth += "([".includes(c) ? 1 : ")]".includes(c) ? -1 : 0;
    if (depth > 0) return;
    if (/\{\s*$/.test(code)) open++;
    if (/[;{}]\s*$/.test(code)) keep();
  });
  if (!kept) return undefined;
  return `${text.slice(0, from)}${lines.slice(0, kept).join("\n")}\n${"}\n".repeat(Math.max(0, blocks))}`;
}
