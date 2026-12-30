// Whether an xtmd program works numbers out right, from the largest decimal128 holds to the ordinary:
//   node tools/release/check-numbers.mjs <path to xtmd>
// Its C library is built by another compiler for a release than for the tests (zig's clang, and gcc), and one
// release added numbers past 10^6111 wrongly for it. Every sum here is exact, so BigInt says what it is.

import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** The sums: each is exact in 34 digits. `at` is how many zeros the numbers end in. */
export function sums() {
  const out = [];
  for (const at of [0, 30, 3000, 5990, 6077, 6100, 6109, 6111, 6117, 6120]) {
    for (const [a, op, b] of [["9", "-", "0.06"], ["8", "-", "9"], ["7", "+", "7"], ["1234567890123456789", "+", "9876543210987654321"], ["4", "*", "2"], ["71093523376960696027", "-", "99999999999999999999"], ["99999999999999999999", "+", "35217"], ["77145439101448518321", "-", "4001"], ["31415926535897932384", "*", "3"]]) {
      // a hundred times each, so that every one is whole
      const whole = (x) => (x.includes(".") ? BigInt(x.replace("0.", "")) : BigInt(x) * 100n);
      const zeros = "0".repeat(at);
      const [x, y] = [`${whole(a)}${zeros}`, op === "*" ? b : `${whole(b)}${zeros}`];
      const want = op === "+" ? BigInt(x) + BigInt(y) : op === "-" ? BigInt(x) - BigInt(y) : BigInt(x) * BigInt(y);
      out.push({ sum: `${x} ${op} ${y}`, name: `${a} ${op} ${b}, with ${at} zeros`, want: String(want) });
    }
  }
  return out;
}

/** The names of the sums a program gets wrong. */
export function wrong(xtmd) {
  const dir = mkdtempSync(join(tmpdir(), "xtmd-numbers-"));
  try {
    const page = join(dir, "sums.xtmd");
    const all = sums();
    writeFileSync(page, all.map((s, k) => `sum${k}: \\{${s.sum}} end\n`).join("\n"));
    const text = execFileSync(xtmd, ["md", page], { encoding: "utf8", maxBuffer: 1 << 26 }).replaceAll("\\", "");
    const got = new Map([...text.matchAll(/sum(\d+): (\S+) end/g)].map((m) => [Number(m[1]), m[2]]));
    return all.filter((s, k) => got.get(k) !== s.want).map((s) => s.name);
  } finally {
    rmSync(dir, { recursive: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const bad = wrong(process.argv[2]);
  if (bad.length) {
    console.error(`wrong: ${bad.join("; ")}`);
    process.exit(1);
  }
  console.log(`${sums().length} sums are right`);
}
