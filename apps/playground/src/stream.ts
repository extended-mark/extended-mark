// A document that is still arriving: what of it can be drawn now. Prose is drawn to its last word. A call is cut back to
// the last whole one, and the blocks still open are ended. A block that needs a part that hasn't come yet still doesn't compile: the page before stays.

/** Where a page's text begins: under its `@@@` line, or at its start when it is only prose. */
function bodyAt(text: string): number {
  const at = /^@@@[ \t]*\n/m.exec(text);
  if (at) return at.index + at[0].length;
  return /^\s*(import|let|record|enum|type|interface|fn|widget|frame|extern|tokens|\$state|\/\/|@@)/.test(text) ? -1 : 0;
}

const bare = (line: string) => line.replace(/"(?:[^"\\]|\\.)*"/g, '""').replace(/\/\/.*$/, "");

/** An unfinished line of prose as it can be read already: up to a hole, a link or a symbol that hasn't ended, with the
 * marks around words closed. Nothing of a line whose first words say it is something else, or may. */
function prose(line: string): string {
  if (!/^\s*(#{1,6} |[-*+] |\d+\. |> )?[^\s@}|`~<#>*+-]/.test(line) && !/^\s*(#{1,6} |[-*+] |> )?\*\*[^\s*]/.test(line)) return "";
  let text = line.replace(/\\\{[^}]*$|\\$|!?\[[^\]]*$|!?\[[^\]]*\](\([^)]*)?$|<[^>]*$|&\w*$/, "").trimEnd();
  if ((text.match(/`/g)?.length ?? 0) % 2) text += "`";
  // a mark that has only just begun, or is half written, has nothing in it yet
  text = text.replace(/\s*\*+$/, (m) => (((text.slice(0, -m.length).match(/\*\*/g)?.length ?? 0) % 2 ? "**" : "")));
  if ((text.match(/\*\*/g)?.length ?? 0) % 2) text += "**";
  return text;
}

/** The part of an unfinished document that is whole, or nothing while only its definitions have come. */
export function whole(text: string): string | undefined {
  const from = bodyAt(text);
  if (from < 0) return undefined;
  // the last line may go on
  const lines = text.slice(from).split("\n");
  const last = lines.pop()!;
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
  // where nothing is held back, the words after it belong to the page as well
  const words = kept === lines.length && !fence && !depth ? prose(last) : "";
  if (!kept && !words) return undefined;
  return `${text.slice(0, from)}${lines.slice(0, kept).concat(words || []).join("\n")}\n${"}\n".repeat(Math.max(0, blocks))}`;
}
