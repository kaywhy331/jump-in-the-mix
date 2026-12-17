import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const isSpec = path => /^e2e\/.*\.spec\.[cm]?[jt]sx?$/.test(path);
const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// This is a textual minimum, not an import graph or a CSS/JS parser. Role/text-only
// specs and selectors assembled dynamically still need an agent's judgment.
export function extractNames(path, lines) {
  const names = new Set(lines.match(/\bdata-[\w-]+/g) ?? []);
  if (/\.css$/.test(path)) {
    for (const match of lines.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) names.add(match[1]);
  } else {
    for (const match of lines.matchAll(/\bclass(?:Name)?\s*=\s*(?:"([^"]*)"|'([^']*)'|\{([^}]*)(?:\}|$))/g)) {
      const literals = match[1] ?? match[2];
      const values = literals !== undefined ? [literals] : [
        ...[...match[3].matchAll(/(["'])(.*?)\1/g)].map(item => item[2]),
        ...[...match[3].matchAll(/`([^`]*?)(?:\$\{|`|$)/g)].map(item => item[1]),
      ];
      for (const value of values) {
        for (const token of value.replace(/\$\{.*$/s, "").split(/\s+/)) {
          if (/^-?[_a-zA-Z][\w-]*$/.test(token)) names.add(token);
        }
      }
    }
  }
  return [...names].sort();
}

export function changedLines(patch) {
  return patch.split("\n")
    .filter(line => /^[+-]/.test(line) && !/^(---|\+\+\+)/.test(line))
    .map(line => line.slice(1)).join("\n");
}

export function selectSpecs(changes, specs) {
  const selected = new Map();
  const unmatchedSources = [];
  const add = (path, reason) => {
    if (!selected.has(path)) selected.set(path, new Set());
    selected.get(path).add(reason);
  };
  for (const change of changes) {
    if (isSpec(change.path) && specs.some(spec => spec.path === change.path)) add(change.path, "changed spec");
    if (!change.path.startsWith("src/")) continue;
    const names = extractNames(change.path, change.lines);
    let matched = false;
    for (const spec of specs) {
      for (const name of names) {
        const prefix = name.startsWith("data-") ? "(?<![\\w-])" : "\\.";
        if (new RegExp(`${prefix}${escapeRegex(name)}(?![\\w-])`).test(spec.text)) {
          add(spec.path, name);
          matched = true;
        }
      }
    }
    if (!matched) unmatchedSources.push(change.path);
  }
  return {
    selected: [...selected].sort(([a], [b]) => a.localeCompare(b)).map(([path, reasons]) => ({ path, reasons: [...reasons].sort() })),
    unmatchedSources,
    relevant: changes.some(change => change.path.startsWith("src/") || isSpec(change.path)),
    total: specs.length,
  };
}

export function formatSelection(result) {
  const lines = result.selected.map(({ path, reasons }) => `${path} — ${reasons.join(", ")}`);
  if (!result.relevant) lines.push("No changed src/ files or browser specs in this diff.");
  for (const path of result.unmatchedSources) lines.push(`No spec match for changed source: ${path}`);
  if (result.relevant && !result.selected.length && !result.unmatchedSources.length) lines.push("No matching spec files exist in the working tree.");
  lines.push(`${result.selected.length} of ${result.total} spec files (a targeted set).`);
  if (result.selected.length > result.total / 2) lines.push("Change is broad; the hosted suite is the check. This list is a minimum, not proof of complete coverage.");
  if (result.selected.length) {
    // Quote for the shell and escape Playwright's regex file filters.
    const quote = value => `'${value.replaceAll("'", "'\\''")}'`;
    lines.push(`npx playwright test ${result.selected.map(({ path }) => quote(escapeRegex(path) + "$" )).join(" ")} --project=desktop-chromium --project=mobile-chromium`);
  }
  return lines.join("\n");
}

export function parseArgs(args) {
  const refs = { base: "origin/main", head: "HEAD" };
  const seen = new Set();
  for (let index = 0; index < args.length; index += 2) {
    const option = args[index];
    const value = args[index + 1];
    if (!["--base", "--head"].includes(option) || seen.has(option) || typeof value !== "string" || !value.trim() || value.startsWith("-")) {
      throw new Error("Usage: node scripts/related-e2e.mjs [--base <ref>] [--head <ref>]");
    }
    seen.add(option);
    refs[option.slice(2)] = value;
  }
  return refs;
}

export function main(args = process.argv.slice(2)) {
  const { base, head } = parseArgs(args);
  const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
  const root = git("rev-parse", "--show-toplevel").trim();
  // Resolve to commits first: refs cannot be interpreted as diff flags or paths.
  const commit = ref => git("rev-parse", "--verify", "--end-of-options", `${ref}^{commit}`).trim();
  const range = `${commit(base)}...${commit(head)}`;
  const paths = git("diff", "--no-ext-diff", "--no-renames", "--name-only", "-z", range, "--").split("\0").filter(Boolean);
  const changes = paths.map(path => ({ path, lines: path.startsWith("src/")
    ? changedLines(git("diff", "--no-color", "--no-ext-diff", "--no-textconv", "--no-renames", "--unified=0", range, "--", `:(literal)${path}`)) : "" }));
  const specs = [];
  function walk(directory) {
    for (const entry of readdirSync(join(root, directory), { withFileTypes: true })) {
      const path = `${directory}/${entry.name}`;
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile() && isSpec(path)) specs.push({ path, text: readFileSync(join(root, path), "utf8") });
    }
  }
  walk("e2e");
  return formatSelection(selectSpecs(changes, specs));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    console.log(main());
  } catch (error) {
    console.error(`Could not list affected browser specs: ${error.message}`);
    process.exitCode = 1;
  }
}
