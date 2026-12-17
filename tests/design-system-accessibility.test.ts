import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "postcss";

const read = (path: string) => readFileSync(path, "utf8");
const sourceFiles = (directory: string): string[] => readdirSync(directory, { withFileTypes: true }).flatMap((entry) => entry.isDirectory() ? sourceFiles(join(directory, entry.name)) : [join(directory, entry.name)]);

describe("design-system accessibility preferences", () => {
  it("scopes system-colour selection boundaries to forced colours without overriding the user's palette", () => {
    const controls: Record<string, string[]> = {
      "src/styles/design-system.css": [".theme-switch-thumb", ".theme-switch:focus-visible .theme-switch-track"],
      "src/styles/mix-library.css": [".mix-library-item[aria-current=page]", ".mix-library-tabs a[aria-current=page]", ".mix-phone-panes [aria-pressed=true]"],
      "src/components/WorkflowJourney.module.css": [".tabs button[aria-pressed=true]", ".paneNav button[aria-pressed=true]", ".countStrip button[aria-pressed=true]", ".listHeading[aria-pressed=true]", ".mixNode[data-selected=true]"]
    };
    for (const [file, selectors] of Object.entries(controls)) {
      const found = new Set<string>();
      parse(read(file)).walkAtRules("media", media => {
        if (media.params !== "(forced-colors: active)") return;
        media.walkRules(rule => {
          rule.walkDecls(declaration => {
            expect(declaration.prop === "forced-color-adjust" && declaration.value === "none").toBe(false);
            if (/^(border|outline)$/.test(declaration.prop) && /\b(ButtonText|Highlight)\b/.test(declaration.value)) {
              rule.selectors.forEach(selector => found.add(selector));
            }
          });
        });
      });
      for (const selector of selectors) expect(found, `${file}: ${selector}`).toContain(selector);
    }
  });

  it("defines canonical tokens and operating-system accessibility modes", () => {
    const css = read("src/styles/base.css");
    expect(read("src/styles/design-tokens.css")).toContain("--type-support: .875rem");
    for (const token of ["--line-height-body", "--z-modal", "--motion-fast", "--status-danger-bg"]) expect(css).toContain(token);
    expect(css).toContain("prefers-reduced-motion: reduce");
    expect(css).toContain("prefers-contrast: more");
    expect(css).toContain("forced-colors: active");
  });

  it("uses the native modal dialog contract for destructive confirmation", () => {
    const dialog = read("src/components/ConfirmDialog.tsx");
    expect(dialog).toContain("showModal()");
    expect(dialog).toContain("onClose");
    expect(dialog).toContain("Close confirmation");
    const tsx = sourceFiles("src").filter((path) => path.endsWith(".tsx")).map(read).join("\n");
    expect(tsx).not.toMatch(/<details[^>]+destructive-confirm/);
    for (const workflow of ["deleteContactGroupAction", "bulkArchiveContactsAction", "archiveContactAction", "archiveMixAction", "removeMixAssignmentAction", "stopMixForContactAction"]) {
      const location = sourceFiles("src").filter((path) => path.endsWith(".tsx") && read(path).includes(workflow));
      expect(location.some((path) => read(path).includes("ConfirmDialog"))).toBe(true);
    }
  });

  it("centralizes stylesheet ordering and uses SVG workflow icons", () => {
    const layout = read("src/app/layout.tsx");
    expect(layout).toContain('import "@/styles/index.css"');
    expect(sourceFiles("src/app").some((path) => /prd-.*\.css$/.test(path))).toBe(false);
    const icons = read("src/components/AppIcon.tsx");
    for (const name of ["email", "phone", "message", "arrowUp", "arrowDown", "check", "refresh"]) expect(icons).toContain(`${name}:`);
  });
});
