import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import { build, type Plugin } from "esbuild";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { openMapOptions, openMixes } from "./journey-panes";

// D-03/D-07: browser component fixtures at the affected route paths. Authentication,
// persistence and full page loaders are intentionally outside this CSS regression.
test.use({ serviceWorkers: "block" });
const navigation: Plugin = { name: "fixture-navigation", setup(build) {
  build.onResolve({ filter: /^next\/(link|navigation)$/ }, args => ({ path: args.path, namespace: "fixture" }));
  build.onLoad({ filter: /.*/, namespace: "fixture" }, args => ({ loader: "js", resolveDir: process.cwd(), contents: args.path === "next/link"
    ? 'import React from "react"; export default function Link(props) { return React.createElement("a", props); } export function useLinkStatus() { return { pending: false }; }'
    : 'export const useRouter = () => ({ refresh() {}, push(url) { location.href = url; } }); export const usePathname = () => location.pathname; export const useSearchParams = () => new URLSearchParams(location.search);' }));
} };
let bundle: string, css: string;
test.beforeAll(async () => {
  const result = await build({ entryPoints: [resolve("e2e/fixtures/forced-colours.tsx")], outfile: "forced-colours.js", bundle: true, write: false, platform: "browser", format: "iife", jsx: "automatic", plugins: [navigation], define: { "process.env.NODE_ENV": '"production"', "process.env": "{}" } });
  bundle = result.outputFiles.find(file => file.path.endsWith(".js"))!.text;
  css = result.outputFiles.find(file => file.path.endsWith(".css"))!.text;
  // Match the root font variables normally supplied by next/font in layout.tsx.
  const font = (file: string) => readFileSync(resolve("src/app/fonts", file)).toString("base64");
  css += [400, 500, 600, 700].map((weight, index) => `@font-face { font-family: fixture-ui; font-weight: ${weight}; src: url(data:font/ttf;base64,${font(`instrument-sans${index ? `-${index}` : ""}.ttf`)}); }`).join("");
  css += `@font-face { font-family: fixture-voice; src: url(data:font/ttf;base64,${font("newsreader.ttf")}); } :root { --font-instrument: fixture-ui; --font-newsreader: fixture-voice; }`;
});
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-01-01T12:00:00Z"));
  await page.route(/\/(settings|mixes|journey)(\?.*)?$/, route => route.fulfill({ contentType: "text/html", body: `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Forced colours fixture</title><style>${css}</style></head><body><div id="root"></div><script>${bundle}</script></body></html>` }));
  await page.route("**/api/mix-workflow?*", async route => route.fulfill({ json: await page.evaluate(() => (window as unknown as { forcedColoursData: unknown }).forcedColoursData) }));
});

async function open(page: Page, path: string, theme: "light" | "dark") {
  await page.emulateMedia({ colorScheme: theme, forcedColors: "active" });
  await page.goto(path);
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => matchMedia("(forced-colors: active)").matches)).toBe(true);
}

async function selectedBoundary(selected: Locator, other: Locator) {
  await expect(selected).toBeVisible();
  // Unlike background and box-shadow assertions, these observe a painted boundary
  // that survives Chromium's forced-colour substitution and differs from its peer.
  await expect(selected).toHaveCSS("outline-style", "solid");
  await expect(selected).toHaveCSS("outline-width", "2px");
  const paint = await selected.evaluate(element => {
    const probe = document.createElement("span");
    probe.style.color = "Highlight";
    element.append(probe);
    const highlight = getComputedStyle(probe).color;
    probe.remove();
    const style = getComputedStyle(element);
    return { outline: style.outlineColor, background: style.backgroundColor, highlight };
  });
  expect(paint.outline).toBe(paint.highlight);
  expect(paint.outline).not.toBe(paint.background);
  await expect(other).not.toHaveCSS("outline-width", "2px");
}

async function keyboardActivate(control: Locator) {
  await control.page().keyboard.press("Tab");
  await control.focus();
  await expect(control).toHaveCSS("outline-style", "dashed");
  await expect(control).toHaveCSS("outline-width", "3px");
  await control.press("Enter");
}

async function focusedSelection(selected: Locator, other: Locator, capture: string) {
  // Focus both peers in keyboard modality: focus must not erase selection.
  await selected.page().keyboard.press("Tab");
  const marker = (control: Locator) => control.evaluate(element => {
    const style = getComputedStyle(element, "::after");
    return { content: style.content, border: style.borderTopStyle, width: style.borderTopWidth,
      color: style.borderTopColor, focusColor: getComputedStyle(element).outlineColor,
      inset: style.inset, position: style.position, pointerEvents: style.pointerEvents };
  });
  for (const [control, state] of [[other, "unselected"], [selected, "selected"]] as const) {
    await control.focus();
    await expect(control).toBeFocused();
    await expect(control).toHaveCSS("outline-style", "dashed");
    await expect(control).toHaveCSS("outline-width", "3px");
    await expect(control).toHaveCSS("outline-offset", "3px");
    await control.page().screenshot({ path: test.info().outputPath(`${capture}-focused-${state}.png`), fullPage: true });
    const paint = await marker(control);
    if (state === "selected") {
      expect(paint.content).toBe('""');
      expect(paint.border).toBe("solid");
      expect(paint.width).toBe("2px");
      expect(paint.color).toBe(paint.focusColor);
      expect(paint.position).toBe("absolute");
      expect(Number.parseFloat(paint.inset)).toBeLessThanOrEqual(0);
      expect(paint.pointerEvents).toBe("none");
    } else {
      expect(paint.content).toBe("none");
    }
    await control.blur();
  }
}

for (const theme of ["light", "dark"] as const) {
  test(`Settings: visible knob and keyboard toggle in ${theme}`, async ({ page }, testInfo) => {
    await open(page, "/settings", theme);
    const toggle = page.getByRole("switch", { name: "Dark mode", exact: true });
    const thumb = toggle.locator(".theme-switch-thumb");
    await expect(toggle).toHaveAttribute("aria-checked", String(theme === "dark"));
    await expect(thumb).toHaveCSS("border-top-style", "solid");
    await expect(thumb).toHaveCSS("border-top-width", "2px");
    const paint = await thumb.evaluate(element => ({ border: getComputedStyle(element).borderTopColor, track: getComputedStyle(element.parentElement!).backgroundColor }));
    expect(paint.border).not.toBe(paint.track);
    const thumbOffset = () => thumb.evaluate(element => element.getBoundingClientRect().x - element.parentElement!.getBoundingClientRect().x);
    // On a busy machine the knob can still be sliding to the device's side when the page is ready.
    await thumb.evaluate(element => Promise.all(element.getAnimations().map(animation => animation.finished)).then(() => {}));
    const before = await thumbOffset();
    await page.screenshot({ path: testInfo.outputPath(`settings-system-${theme}.png`), fullPage: true });
    await page.keyboard.press("Tab");
    await expect(toggle).toBeFocused();
    await expect(toggle.locator(".theme-switch-track")).toHaveCSS("outline-width", "3px");
    await page.keyboard.press("Space");
    await expect(toggle).toHaveAttribute("aria-checked", String(theme !== "dark"));
    await expect.poll(async () => Math.round(await thumbOffset() - before)).toBe(theme === "dark" ? -32 : 32);
    await expect(thumb).toHaveCSS("border-top-width", "2px");
    await page.screenshot({ path: testInfo.outputPath(`settings-${theme}.png`), fullPage: true });
  });

  test(`Mixes: selected library entry and phone pane in ${theme}`, async ({ page, isMobile }, testInfo) => {
    await open(page, "/mixes", theme);
    const first = page.locator(".mix-library-item").nth(0), second = page.locator(".mix-library-item").nth(1);
    await selectedBoundary(first, second);
    await focusedSelection(first, second, `mixes-entry-${theme}`);
    await selectedBoundary(page.locator(".mix-library-tabs a").nth(0), page.locator(".mix-library-tabs a").nth(1));
    await focusedSelection(page.locator(".mix-library-tabs a").nth(0), page.locator(".mix-library-tabs a").nth(1), `mixes-tabs-${theme}`);
    await page.screenshot({ path: testInfo.outputPath(`mixes-${theme}.png`), fullPage: true });
    await keyboardActivate(second);
    await expect(second).toHaveAttribute("aria-current", "page");
    // On a phone, choosing a Mix opens its Beats: the list is the pane before it.
    if (!isMobile) await selectedBoundary(second, first);
    else {
      const panes = page.getByRole("navigation", { name: "Mix workspace panels" });
      const details = panes.getByRole("button", { name: "Details", exact: true });
      const beats = panes.getByRole("button", { name: "Beats", exact: true });
      await selectedBoundary(beats, details);
      await focusedSelection(beats, details, `mixes-pane-${theme}`);
      await details.click();
      await details.blur();
      await selectedBoundary(details, beats);
      await page.screenshot({ path: testInfo.outputPath(`mixes-pane-${theme}.png`), fullPage: true });
    }
  });

  test(`Journey: selected modes, views, list and map in ${theme}`, async ({ page, isMobile }, testInfo) => {
    await open(page, "/journey", theme);
    await openMixes(page);
    if (isMobile) await openMapOptions(page);
    const modes = page.locator('[aria-label="Journey view"]');
    const setup = modes.getByRole("button", { name: "Setup", exact: true });
    const progress = modes.getByRole("button", { name: "Progress", exact: true });
    await selectedBoundary(setup, progress);
    await focusedSelection(setup, progress, `journey-mode-${theme}`);
    await keyboardActivate(progress);
    await expect(progress).toBeFocused();
    await expect(progress).toHaveAttribute("aria-pressed", "true");
    await focusedSelection(progress, setup, `journey-activated-mode-${theme}`);
    await progress.blur();
    await selectedBoundary(progress, setup);
    const views = page.getByRole("group", { name: "Show the journey as" });
    const list = views.getByRole("button", { name: "List", exact: true });
    const map = views.getByRole("button", { name: "Map", exact: true });
    await list.click();
    await list.blur();
    await selectedBoundary(list, map);
    await focusedSelection(list, map, `journey-view-${theme}`);
    const first = page.locator('[data-list-mix="fixture-mix-0"]');
    const second = page.locator('[data-list-mix="fixture-mix-1"]');
    await selectedBoundary(first, second);
    await focusedSelection(first, second, `journey-list-${theme}`);
    await page.screenshot({ path: testInfo.outputPath(`journey-list-${theme}.png`), fullPage: true });
    await map.click();
    await map.blur();
    await selectedBoundary(map, list);
    const firstNode = page.locator('[data-workflow-node="fixture-mix-0"]');
    const secondNode = page.locator('[data-workflow-node="fixture-mix-1"]');
    await selectedBoundary(firstNode, secondNode);
    await page.screenshot({ path: testInfo.outputPath(`journey-map-${theme}.png`), fullPage: true });
    await secondNode.getByRole("button", { pressed: false }).first().click();
    await selectedBoundary(secondNode, firstNode);
    if (isMobile) {
      const panes = page.getByRole("navigation", { name: "Journey workspace panels" });
      await selectedBoundary(panes.getByRole("button", { name: "Mixes", exact: true }), panes.getByRole("button", { name: "People", exact: true }));
      await focusedSelection(panes.getByRole("button", { name: "Mixes", exact: true }), panes.getByRole("button", { name: "People", exact: true }), `journey-pane-${theme}`);
    }
  });

  test(`Journey: selected status filter in ${theme}`, async ({ page }, testInfo) => {
    await open(page, "/journey", theme);
    const counts = page.locator('[aria-label="People by workflow status"]');
    const active = counts.getByRole("button", { name: "0 Active", exact: true });
    const waiting = counts.getByRole("button", { name: "0 Waiting", exact: true });
    await openMixes(page);
    if (page.viewportSize()!.width < 768) await openMapOptions(page);
    await active.click();
    await openMixes(page);
    await expect(active).toHaveAttribute("aria-pressed", "true");
    await selectedBoundary(active, waiting);
    await focusedSelection(active, waiting, `journey-status-${theme}`);
    await page.screenshot({ path: testInfo.outputPath(`journey-status-${theme}.png`), fullPage: true });
  });
}
