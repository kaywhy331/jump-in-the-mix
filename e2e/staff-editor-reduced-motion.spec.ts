import { resolve } from "node:path";
import { build, type Plugin } from "esbuild";
import { expect, test, type Locator, type Page } from "@playwright/test";

// D-10 (DRIFT_BASELINE, UXD-03): the staff library editor's scripted scrolling honours reduced motion
// (JITM-10 §2.13). An explicit `behavior: "smooth"` overrides base.css's reduced-motion `scroll-behavior: auto`,
// so each path is sampled frame by frame: with reduced motion the target arrives in a single step.
test.use({ serviceWorkers: "block" });

// The scroll paths never save, navigate or hash. Only these server and Node imports are replaced.
const serverBoundary: Plugin = { name: "staff-editor-server-boundary", setup(build) {
  const stubs: Record<string, string> = {
    "next/navigation": "export const useRouter = () => ({ push() {} });",
    "@/lib/shared-mix-admin-actions": "export async function saveSharedMixDraftFormAction() { return {}; }",
    "node:crypto": "export function createHash() { throw new Error('The fixture does not hash'); }"
  };
  build.onResolve({ filter: /^(?:next\/navigation|@\/lib\/shared-mix-admin-actions|node:crypto)$/ }, args => ({ path: args.path, namespace: "server-boundary" }));
  build.onLoad({ filter: /.*/, namespace: "server-boundary" }, args => ({ loader: "js", contents: stubs[args.path] }));
} };
let bundle: string, css: string;
test.beforeAll(async () => {
  const result = await build({ entryPoints: [resolve("e2e/fixtures/staff-editor-motion.tsx")], outfile: "staff-editor-motion.js", bundle: true, write: false, platform: "browser", format: "iife", jsx: "automatic", plugins: [serverBoundary], define: { "process.env.NODE_ENV": '"production"', "process.env": "{}" } });
  bundle = result.outputFiles.find(file => file.path.endsWith(".js"))!.text;
  css = result.outputFiles.find(file => file.path.endsWith(".css"))!.text;
});
test.beforeEach(async ({ page }) => {
  await page.route("**/__staff-editor-motion", route => route.fulfill({ contentType: "text/html", body: `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Staff editor motion fixture</title><style>${css}</style></head><body><div id="root"></div><script>${bundle}</script></body></html>` }));
  await page.route("**/api/admin/browser-context", route => route.fulfill({ json: { scope: "fixture" } }));
});

async function open(page: Page, reducedMotion: "reduce" | "no-preference") {
  await page.emulateMedia({ reducedMotion });
  await page.goto("/__staff-editor-motion");
  // The draft provider hides the editor until its staff session check answers.
  await expect(page.getByRole("navigation", { name: "Content workflow" })).toBeVisible();
  await expect(page.getByLabel("Title", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => matchMedia("(prefers-reduced-motion: reduce)").matches)).toBe(reducedMotion === "reduce");
}
/** The distinct window positions `target` passes through, frame by frame, while `act` runs and for 1.5 s after. */
async function positionsDuring(target: Locator, act: () => Promise<void>) {
  await target.evaluate(element => {
    (window as unknown as { motion: Promise<number[]> }).motion = new Promise(done => {
      const tops: number[] = [], start = performance.now();
      const sample = () => {
        const top = Math.round(element.getBoundingClientRect().top);
        if (tops.at(-1) !== top) tops.push(top);
        if (performance.now() - start < 1_500) requestAnimationFrame(sample); else done(tops);
      };
      requestAnimationFrame(sample);
    });
  });
  await act();
  return target.page().evaluate(() => (window as unknown as { motion: Promise<number[]> }).motion);
}
async function inWindow(target: Locator) {
  return target.evaluate(element => { const box = element.getBoundingClientRect(); return box.top >= 0 && box.bottom <= innerHeight; });
}
/**
 * Open the readiness list, then scroll instantly so the title starts above the window: "far" puts the end of the
 * form in view; "edge" leaves half the title across the top edge. From "far", focus() alone centres the field;
 * from "edge" it does not, which is where an unconditional smooth scroll showed.
 */
async function scrollTitleAway(page: Page, start: "far" | "edge") {
  await page.locator(".admin-draft-readiness summary").click();
  await expect(page.getByRole("button", { name: "Add a title", exact: true })).toBeVisible();
  const title = page.getByLabel("Title", { exact: true });
  // The compact editor nearly fits the default window, so a lower one puts its title out of view.
  if (start === "far") await page.setViewportSize({ width: 1280, height: 600 });
  if (start === "far") await page.locator(".admin-library-editor-grid").evaluate(grid => grid.scrollIntoView({ block: "end", behavior: "instant" }));
  else await title.evaluate(field => scrollBy({ top: field.getBoundingClientRect().top + field.getBoundingClientRect().height / 2, behavior: "instant" }));
  const box = await title.evaluate(field => { const { top, bottom } = field.getBoundingClientRect(); return { top, bottom }; });
  expect(box.top, "The title must start above the window's top edge").toBeLessThan(0);
  if (start === "far") expect(box.bottom, "The whole title must start above the window").toBeLessThan(0);
  else expect(box.bottom, "Part of the title must start inside the window").toBeGreaterThan(0);
}
/** Clicked in the page, so the measurement starts where the test scrolled, whatever the readiness bar's sticky layout. */
const chooseAddTitle = (page: Page) => page.getByRole("button", { name: "Add a title", exact: true }).evaluate(button => (button as HTMLButtonElement).click());

for (const [link, id] of [["2. Preview and publish", "library-review"], ["Version history", "library-history"]] as const) {
  test(`reduced motion: "${link}" reveals its section in one step and focuses it`, async ({ page }) => {
    await open(page, "reduce");
    const section = page.locator(`#${id}`);
    expect(await inWindow(section), "The section must start outside the window").toBe(false);
    const tops = await positionsDuring(section, () => page.getByRole("link", { name: link, exact: true }).click());
    expect(tops, `${id} must jump without intermediate frames`).toHaveLength(2);
    await expect(section).toBeFocused();
    expect(await inWindow(section)).toBe(true);
    expect(await section.evaluate(element => (element instanceof HTMLDetailsElement ? element : element.querySelector<HTMLDetailsElement>(":scope > details"))?.open), "The jump opens the section").toBe(true);
    expect(new URL(page.url()).hash).toBe(`#${id}`);
  });
}

for (const start of ["far", "edge"] as const) {
  test(`reduced motion: a readiness item reveals its field in one step and focuses it (title starts ${start === "far" ? "far above the window" : "across the top edge"})`, async ({ page }) => {
    await open(page, "reduce");
    await scrollTitleAway(page, start);
    const title = page.getByLabel("Title", { exact: true });
    const tops = await positionsDuring(title, () => chooseAddTitle(page));
    expect(tops, "The title must arrive without intermediate frames").toHaveLength(2);
    await expect(title).toBeFocused();
    expect(await inWindow(title)).toBe(true);
  });
}

test("without a motion preference, the jump and the readiness item still scroll smoothly to a focused target", async ({ page }) => {
  await open(page, "no-preference");
  const section = page.locator("#library-history");
  const jump = await positionsDuring(section, () => page.getByRole("link", { name: "Version history", exact: true }).click());
  expect(jump.length, "The section jump keeps its smooth scroll").toBeGreaterThan(2);
  await expect(section).toBeFocused();
  expect(await inWindow(section)).toBe(true);

  await scrollTitleAway(page, "edge");
  const title = page.getByLabel("Title", { exact: true });
  const reveal = await positionsDuring(title, () => chooseAddTitle(page));
  expect(reveal.length, "The readiness item keeps its smooth scroll").toBeGreaterThan(2);
  await expect(title).toBeFocused();
  expect(await inWindow(title)).toBe(true);
});
