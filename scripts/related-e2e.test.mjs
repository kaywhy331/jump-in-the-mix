import { afterEach, describe, expect, it, vi } from "vitest";
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { selectSpecs, formatSelection, parseArgs, changedLines, main } from "./related-e2e.mjs";

vi.mock("node:child_process", () => ({ execFileSync: vi.fn() }));
vi.mock("node:fs", () => ({ readdirSync: vi.fn(), readFileSync: vi.fn() }));
afterEach(() => vi.resetAllMocks());

const spec = (path, text) => ({ path: `e2e/${path}.spec.ts`, text });
const change = (path, lines = "") => ({ path, lines });

describe("affected browser spec selection", () => {
  it("selects the same specs and reasons when Git is configured to force color", () => {
    let forceColor = false;
    vi.mocked(execFileSync).mockImplementation((_command, args) => {
      if (args.includes("--show-toplevel")) return "/fixture\n";
      if (args.includes("--verify")) return "a".repeat(40) + "\n";
      if (args.includes("--name-only")) return "src/a.tsx\0";
      const line = '+<div className="review-sheet" />';
      return forceColor && !args.includes("--no-color") ? `\u001b[32m${line}\u001b[m\n` : `${line}\n`;
    });
    vi.mocked(readdirSync).mockReturnValue([{ name: "review.spec.ts", isDirectory: () => false, isFile: () => true }]);
    vi.mocked(readFileSync).mockReturnValue('locator(".review-sheet")');
    const plain = main([]);
    expect(plain).toContain("e2e/review.spec.ts — review-sheet");
    forceColor = true;
    expect(main([])).toBe(plain);
  });

  it("matches changed page classes and stylesheet selectors, not unrelated specs", () => {
    const result = selectSpecs([
      change("src/app/(app)/jumps/page.tsx", '<div className="review-sheet secondary" />'),
      change("src/styles/details.css", ".review-actions:hover { display: flex; }"),
    ], [spec("page", 'locator(".review-sheet")'), spec("style", 'locator(".review-actions")'), spec("other", 'locator(".review-sheet-extra")')]);
    expect(result.selected.map(item => item.path)).toEqual(["e2e/page.spec.ts", "e2e/style.spec.ts"]);
    expect(result.selected[0].reasons).toContain("review-sheet");
  });

  it("includes changed specs even without a name match", () => {
    expect(selectSpecs([change("e2e/new.spec.ts")], [spec("new", "getByRole('button')")]).selected)
      .toEqual([{ path: "e2e/new.spec.ts", reasons: ["changed spec"] }]);
  });

  it("does not confuse class names with role or prose words", () => {
    const result = selectSpecs([change("src/a.tsx", '<div className="button primary" />')], [
      spec("role", 'getByRole("button"); // primary action'), spec("class", 'locator(".button.primary")'),
    ]);
    expect(result.selected.map(item => item.path)).toEqual(["e2e/class.spec.ts"]);
  });

  it("ignores names outside src and deduplicates matches from multiple sources", () => {
    const result = selectSpecs([
      change("docs/example.md", '<div className="ignore" data-ignored />'),
      change("src/a.tsx", '<div className="shared" />'),
      change("src/b.css", ".shared {}"),
    ], [spec("ignored", ".ignore [data-ignored]"), spec("shared", ".shared")]);
    expect(result.selected).toEqual([{ path: "e2e/shared.spec.ts", reasons: ["shared"] }]);
  });

  it("keeps frequent names and reports broad changes only above half", () => {
    const specs = [spec("a", ".shared"), spec("b", ".shared"), spec("c", "other"), spec("d", "other")];
    const changes = [change("src/styles/a.css", ".shared {}")];
    expect(formatSelection(selectSpecs(changes, specs))).not.toContain("Change is broad");
    const result = selectSpecs(changes, specs.slice(0, 3));
    expect(result.selected).toHaveLength(2);
    expect(formatSelection(result)).toContain("Change is broad; the hosted suite is the check");
  });

  it("matches data attributes and expression classes on added and removed lines", () => {
    const lines = changedLines('--- a/file\n+++ b/file\n@@ -1 +1 @@\n-<div className="old-class" />\n+<div className={`new-class${active ? " active-class" : ""}`} data-state="open" />\n context');
    const result = selectSpecs([change("src/component.tsx", lines)], [spec("old", ".old-class"), spec("new", ".new-class"), spec("active", ".active-class"), spec("data", "[data-state]")]);
    expect(result.selected).toHaveLength(4);
    expect(lines).not.toContain("context");
    expect(lines).not.toContain("b/file");
  });

  it("explains a diff without source or spec files and never prints a full-suite command", () => {
    const output = formatSelection(selectSpecs([change("README.md")], [spec("a", "") ]));
    expect(output).toContain("No changed src/ files or browser specs");
    expect(output).toContain("0 of 1 spec files");
    expect(output).not.toContain("npx playwright test");
  });

  it("reports every unmatched source even when another source matches", () => {
    const result = selectSpecs([change("src/a.ts", "const x = 1"), change("src/b.tsx", '<div className="hit" />')], [spec("a", ".hit")]);
    expect(formatSelection(result)).toContain("No spec match for changed source: src/a.ts");
    expect(formatSelection(result)).toContain("--project=desktop-chromium --project=mobile-chromium");
    expect(formatSelection(selectSpecs([change("src/a.ts")], []))).toContain("No spec match for changed source: src/a.ts");
  });

  it("does not select a deleted spec absent from the working tree", () => {
    const output = formatSelection(selectSpecs([change("e2e/deleted.spec.ts")], []));
    expect(output).toContain("No matching spec files exist in the working tree");
    expect(output).not.toContain("npx playwright test");
  });

  it("accepts explicit refs and rejects missing, repeated and unknown CLI arguments", () => {
    expect(parseArgs([])).toEqual({ base: "origin/main", head: "HEAD" });
    expect(parseArgs(["--head", "abc", "--base", "def"])).toEqual({ base: "def", head: "abc" });
    for (const args of [["--base"], ["--head", ""], ["--head", " "], ["--base", "--head"], ["--all", "a"], ["extra", "a"], ["--base", "a", "--base", "b"], ...[null, undefined, false, 0, -1, 1.5, NaN, Infinity, [], {}].map(value => ["--head", value])]) {
      expect(() => parseArgs(args)).toThrow();
    }
  });
});
