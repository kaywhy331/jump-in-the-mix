import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { build, type Plugin } from "esbuild";
import { expect, test, type Frame, type Page } from "@playwright/test";

// LAY-02: production-mode component/CSS fixture, no authentication or database.
// Full route loaders and delivery workflows are outside this geometry regression.
test.use({ serviceWorkers: "block" });
const navigation: Plugin = { name: "fixture-navigation", setup(build) {
  build.onResolve({ filter: /^next\/(link|navigation|image)$/ }, args => ({ path: args.path, namespace: "fixture" }));
  build.onLoad({ filter: /.*/, namespace: "fixture" }, args => ({ loader: "js", resolveDir: process.cwd(), contents: args.path === "next/image" ? 'import React from "react"; export default function Image({ unoptimized, ...props }) { return React.createElement("img", props); }' : args.path === "next/link"
    ? 'import React from "react"; export default function Link(props) { return React.createElement("a", props); } export function useLinkStatus() { return { pending: false }; }'
    : 'export const useRouter = () => ({ refresh() {}, push(url) { location.href = url; } }); export const usePathname = () => location.pathname; export const useSearchParams = () => new URLSearchParams(location.search);' }));
} };
let bundle: string, css: string;
test.beforeAll(async () => {
  const result = await build({ entryPoints: [resolve("e2e/fixtures/today-workspace.tsx")], outfile: "workspace.js", bundle: true, write: false, loader: { ".png": "dataurl" }, platform: "browser", format: "iife", jsx: "automatic", plugins: [navigation], define: { "process.env.NODE_ENV": '"production"', "process.env": "{}" } });
  bundle = result.outputFiles.find(file => file.path.endsWith(".js"))!.text;
  css = result.outputFiles.find(file => file.path.endsWith(".css"))!.text;
  const font = (file: string) => readFileSync(resolve("src/app/fonts", file)).toString("base64");
  css += [400, 500, 600, 700].map((weight, index) => `@font-face { font-family: fixture-ui; font-weight: ${weight}; src: url(data:font/ttf;base64,${font(`instrument-sans${index ? `-${index}` : ""}.ttf`)}); }`).join("");
  css += `@font-face { font-family: fixture-voice; src: url(data:font/ttf;base64,${font("newsreader.ttf")}); } :root { --font-instrument: fixture-ui; --font-newsreader: fixture-voice; }`;
});
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-01-01T12:00:00Z"));
  await page.route(/\/(jumps|journey)(\?.*)?$/, route => route.fulfill({ contentType: "text/html", body: `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Workspace geometry fixture</title><style>${css}</style></head><body><div id="root"></div><script>${bundle}</script></body></html>` }));
  await page.route("**/api/mix-workflow?*", async route => route.fulfill({ json: await page.evaluate(() => (window as unknown as { workspaceFixtureData: unknown }).workspaceFixtureData) }));
});

async function geometry(page: Page | Frame) {
  return page.locator(".app-main").evaluate(main => {
    const pane = main.querySelector<HTMLElement>(":scope > .page")!;
    const bounds = main.getBoundingClientRect(), box = pane.getBoundingClientRect(), style = getComputedStyle(main);
    const left = bounds.left + parseFloat(style.paddingLeft), right = bounds.right - parseFloat(style.paddingRight);
    const review = pane.querySelector(".follow-up-review-sheet[open]")?.getBoundingClientRect();
    return { viewport: innerWidth, available: right - left, width: box.width, left: box.left, right: box.right,
      leftSpace: box.left - left, rightSpace: right - box.right,
      queue: parseFloat(getComputedStyle(pane).gridTemplateColumns),
      review: review && { left: review.left, right: review.right, width: review.width },
      overflow: document.documentElement.scrollWidth - innerWidth,
      coarse: matchMedia("(pointer: coarse)").matches };
  });
}

const viewports = [
  [320, 640], [390, 844], [430, 932], [599, 900], [600, 900], [601, 900],
  [767, 1024], [768, 1024], [834, 1147], [900, 900], [901, 900],
  [1194, 834], [1199, 900], [1200, 900], [1279, 900], [1280, 600], [1440, 900],
  [1599, 1080], [1600, 1080], [1699, 1080], [1700, 1080], [1920, 1080],
  [2199, 1080], [2200, 1080], [2201, 1080], [2560, 1080], [3110, 1147], [3440, 1440], [3840, 2160],
  [667, 375], [844, 390], [1280, 480], [1280, 479], [1280, 481]
] as const;

for (const theme of ["light", "dark"] as const) {
  test(`Today ${theme} stays aligned at fractional widths`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 2200, height: 1147 });
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/jumps");
    await page.setContent('<iframe title="Fractional workspace" src="/jumps" style="width:1968.5px;height:1000px;border:0"></iframe>');
    const frame = await page.locator("iframe").elementHandle().then(handle => handle!.contentFrame());
    await expect(frame!.locator(".today-page")).toBeVisible();
    for (const width of [767.5, 768.5, 1967.5, 1968.5]) {
      await page.locator("iframe").evaluate((node, width) => { node.style.width = `${width}px`; }, width);
      const measured = await geometry(frame!);
      expect((await page.locator("iframe").boundingBox())!.width).toBe(width);
      expect(Math.abs(measured.leftSpace - measured.rightSpace)).toBeLessThanOrEqual(1);
      // Chromium rounds the iframe's layout viewport even though its outer box
      // is fractional. Record and assert the effective width, not an assumed one.
      expect(measured.viewport).toBe(Math.round(width));
      expect(await frame!.evaluate(() => matchMedia("(min-width: 768px)").matches)).toBe(measured.viewport >= 768);
      if (measured.viewport >= 768) expect(measured.width).toBeCloseTo(measured.available, 0);
      await testInfo.attach(`fractional-${width}`, { body: JSON.stringify(measured), contentType: "application/json" });
    }
  });

  test(`Today ${theme} preserves keyboard review and enlarged text`, async ({ page }, testInfo) => {
    await page.emulateMedia({ colorScheme: theme });
    for (const width of [320, 390, 430, 768, 834, 1440, 3110]) {
      await page.setViewportSize({ width, height: 1147 });
      await page.goto("/jumps");
      await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
      const review = page.getByRole("button", { name: "Review", exact: true });
      await review.focus();
      await expect(review).toBeFocused();
      await expect(review).toHaveCSS("outline-style", "solid");
      await review.press("Enter");
      await expect(page.getByRole("dialog", { name: "Alex Example" })).toBeVisible();
      await page.getByRole("textbox", { name: "Message" }).fill("Synthetic draft retained");
      const measured = await geometry(page);
      expect(Math.abs(measured.leftSpace - measured.rightSpace)).toBeLessThanOrEqual(1);
      expect(measured.overflow).toBeLessThanOrEqual(1);
      await page.screenshot({ path: testInfo.outputPath(`today-${theme}-${width}-text-200.png`), scale: "css" });
      await page.getByRole("button", { name: "Close Alex Example", exact: true }).click();
      await review.press("Enter");
      await expect(page.getByRole("textbox", { name: "Message" })).toHaveValue("Synthetic draft retained");
    }
  });

  for (const [width, height] of viewports) {
    test(`Today ${theme} ${width}x${height} aligns the queue and review with the app frame`, async ({ page }, testInfo) => {
      const docked = width >= 768 && height > 480;
      const directory = width >= 1700 ? 440 : width >= 1200 ? 360 : null;
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ colorScheme: theme });
      await page.goto("/jumps");
      await expect(page.getByRole("heading", { name: "Today", exact: true })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const closed = await geometry(page);
      await testInfo.attach("closed-geometry", { body: JSON.stringify(closed, null, 2), contentType: "application/json" });
      if (width === 3110) await page.screenshot({ path: testInfo.outputPath(`today-${theme}-closed.png`), scale: "css" });
      expect(Math.abs(closed.leftSpace - closed.rightSpace)).toBeLessThanOrEqual(1);
      expect(closed.overflow).toBeLessThanOrEqual(1);
      const placeholder = page.locator(".today-review-placeholder");
      if (docked) {
        expect(closed.width).toBeCloseTo(closed.available, 0);
        await expect(placeholder).toBeVisible();
        const prompt = await placeholder.boundingBox();
        expect(prompt!.x).toBeCloseTo(closed.left + (directory ?? closed.queue + 24), 0);
        expect(prompt!.x + prompt!.width).toBeCloseTo(closed.right, 0);
      } else {
        await expect(placeholder).toBeHidden();
      }
      await page.getByRole("button", { name: "Review", exact: true }).click();
      await expect(page.getByRole("dialog", { name: "Alex Example" })).toBeVisible();
      const opened = await geometry(page);
      expect(opened.left).toBeCloseTo(closed.left, 0);
      expect(opened.width).toBeCloseTo(closed.width, 0);
      if (docked) {
        expect(await page.locator("dialog").evaluate(node => node.matches(":modal"))).toBe(false);
        expect(opened.review!.left).toBeCloseTo(opened.left + (directory ?? opened.queue + 24), 0);
        expect(opened.review!.right).toBeCloseTo(opened.right, 0);
        expect(opened.review!.width).toBeGreaterThan(0);
      } else {
        expect(await page.locator("dialog").evaluate(node => node.matches(":modal"))).toBe(true);
        expect(opened.review!.width).toBeCloseTo(width, 0);
        await expect(page.locator(".review-back")).toBeVisible();
      }
      await testInfo.attach("geometry", { body: JSON.stringify({ theme, width, height, closed, opened }, null, 2), contentType: "application/json" });
      await page.screenshot({ path: testInfo.outputPath(`today-${theme}-${width}x${height}.png`), scale: "css" });
    });
  }

  test(`empty Today and Journey ${theme} preserve their app frame`, async ({ page }, testInfo) => {
    await page.emulateMedia({ colorScheme: theme });
    for (const width of [390, 834, 1194, 1440, 3110]) {
      await page.setViewportSize({ width, height: 1147 });
      await page.goto("/jumps?empty=1");
      await expect(page.getByText("No follow-ups due.")).toBeVisible();
      const empty = await geometry(page);
      expect(Math.abs(empty.leftSpace - empty.rightSpace)).toBeLessThanOrEqual(1);
      await page.goto("/journey");
      await expect(page.locator("[data-mobile-pane]")).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const journey = await geometry(page);
      expect(journey.width).toBeCloseTo(journey.available, 0);
      expect(journey.overflow).toBeLessThanOrEqual(1);
      if (width === 3110) expect(journey.width).toBeGreaterThan(1672);
      await testInfo.attach(`geometry-${width}`, { body: JSON.stringify({ empty, journey }, null, 2), contentType: "application/json" });
      await page.screenshot({ path: testInfo.outputPath(`journey-${theme}-${width}.png`), scale: "css" });
    }
  });
}
