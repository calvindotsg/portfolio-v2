import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {describe, expect, it} from "vitest";

/**
 * A PASSING GATE ROW STILL HAS SOMETHING TO SAY, AND `./gate` DELETES ITS LOG ON EXIT.
 *
 * `check()` sends a row's output to a temporary file and prints only `ok` when the row passes,
 * so anything a passing row printed was gone once the run ended. The two design rows pass with
 * findings a reviewer is meant to read — the lint's warnings and waivers, and the accessibility
 * row's warnings and axe's needs-review count — and both were silently dropped (Codex P2 on
 * #395). The contract is a prefix: a line a row writes as `note: ...` is printed under its `ok`.
 *
 * This runs the gate's own `check()`, cut out of the script rather than copied, against stand-in
 * rows, because running the real rows needs a build, Chromium and the design skill.
 */
const gate = readFileSync("gate", "utf8");
const checkFn = /^check\(\) \{\n[\s\S]*?\n\}\n/m.exec(gate)?.[0];

const run = (row: string) =>
  execFileSync(
    "bash",
    [
      "-c",
      `set -u; LOG="$(mktemp -d)"; trap 'rm -rf "$LOG"' EXIT; passed=0 failed=0 notrun=0 n=0
applies() { return 0; }
${checkFn}
${row}
check "row" "linux" "" row`,
    ],
    {encoding: "utf8"},
  );

describe("gate check() prints a passing row's notes", () => {
  it("finds check() in the gate", () => {
    expect(checkFn).toBeDefined();
  });

  it("prints the note lines of a passing row and nothing else from it", () => {
    const out = run(`row() { echo "chatter"; echo "note: lint warn S20 x2; waived none"; return 0; }`);
    expect(out).toMatch(/^ok {5}row \(\d+ s\)$/m);
    expect(out).toContain("       lint warn S20 x2; waived none");
    expect(out).not.toContain("chatter");
  });

  it("prints a failing row's tail, notes included", () => {
    const out = run(`row() { echo "note: a11y 3 pages"; echo "S01 block x"; return 1; }`);
    expect(out).toMatch(/^FAIL {3}row/m);
    expect(out).toContain("S01 block x");
  });

  it("both design rows write their findings as notes", () => {
    const body = (name: string) => new RegExp(`^${name}\\(\\) \\{[\\s\\S]*?\\n\\}`, "m").exec(gate)?.[0] ?? "";
    expect(body("design_lint")).toContain('print "note: lint warn ');
    expect(body("design_a11y")).toContain('echo "note: a11y ');
  });
});
