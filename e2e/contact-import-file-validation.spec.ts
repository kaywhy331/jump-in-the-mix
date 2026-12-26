import { readFile } from "node:fs/promises";
import { build } from "esbuild";
import { expect, test, type Page } from "@playwright/test";

// Exercise the real wizard and parsers with synthetic responses; no account or database writes.
let bundle: string;
let css: string;
const origin = "http://contact-import.test";
const csv = "Name,Email\nSynthetic Example,synthetic@example.test";
const vcard = "BEGIN:VCARD\r\nVERSION:3.0\r\nFN:Synthetic Example\r\nEMAIL:synthetic@example.test\r\nEND:VCARD";
const png = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");
const message = "This file is not supported. Choose a CSV or vCard file (.csv, .vcf, or .vcard).";

test.beforeAll(async () => {
  const result = await build({
    stdin: {
      contents: `import React from "react";
import { createRoot } from "react-dom/client";
import { ContactImportWizardV2 } from "./src/components/ContactImportWizardV2";
import "./src/styles/index.css";
window.fileReads = 0;
const read = File.prototype.text;
File.prototype.text = function() { window.fileReads++; return read.call(this); };
createRoot(document.getElementById("fixture")).render(<ContactImportWizardV2 groups={[]} customFields={[]} dateTypes={[]} initialUsage={{ activeContacts: 0, contactLimit: 5000, remainingContacts: 5000 }} />);`,
      resolveDir: process.cwd(), loader: "tsx"
    },
    outfile: "contact-import-fixture.js", bundle: true, write: false,
    platform: "browser", format: "iife", jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [{ name: "fixture-navigation", setup(build) {
      build.onResolve({ filter: /^next\/link$/ }, () => ({ path: "link", namespace: "fixture" }));
      build.onLoad({ filter: /.*/, namespace: "fixture" }, () => ({ contents: 'import React from "react"; export default function Link(props) { return React.createElement("a", props); }', loader: "js", resolveDir: process.cwd() }));
    } }]
  });
  bundle = result.outputFiles.find(file => file.path.endsWith(".js"))!.text;
  css = result.outputFiles.find(file => file.path.endsWith(".css"))!.text;
  for (const [index, weight] of [400, 500, 600, 700].entries()) {
    const font = await readFile(`src/app/fonts/instrument-sans${index ? `-${index}` : ""}.ttf`);
    css += `@font-face{font-family:uiFont;src:url(data:font/ttf;base64,${font.toString("base64")});font-weight:${weight};}`;
  }
  css += ":root{--font-instrument:uiFont;--font-instrument-emphasis:uiFont;}";
});

const startFailure = "The import could not start. Nothing was imported; try again.";
const completedBatch = { id: "batch-synthetic", importId: "import-synthetic", sourceFileName: "contacts.csv", status: "COMPLETED", totalRows: 1, processedRows: 1, progress: 100, createdCount: 1, mergedCount: 0, replacedCount: 0, skippedCount: 0, failedCount: 0, results: [], errorSummary: null, createdAt: "2026-12-02T12:00:00.000Z", startedAt: "2026-12-02T12:00:01.000Z", completedAt: "2026-12-02T12:00:02.000Z" };

async function openWizard(page: Page, options: { queueFails?: boolean } = {}) {
  const requests: Array<{ mode: string; records?: Array<{ displayName: string }> }> = [];
  await page.route(`${origin}/api/contacts/import`, async route => {
    if (route.request().method() === "GET") return route.fulfill({ json: { batches: [] } });
    const payload = route.request().postDataJSON();
    requests.push(payload);
    if (payload.mode === "queue") return route.fulfill(options.queueFails ? { status: 500, json: { error: startFailure } } : { json: { batch: completedBatch } });
    await route.fulfill({ json: { matches: payload.records.map((record: { rowId: string }) => ({ rowId: record.rowId, kind: "NONE", candidates: [] })), usage: { activeContacts: 0, contactLimit: 5000, remainingContacts: 5000 } } });
  });
  await page.route(`${origin}/fixture`, route => route.fulfill({ contentType: "text/html", body: `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><title>Import Contacts</title><style>${css}</style></head><body><main style="max-width:1040px;margin:auto;padding:16px"><h1>Import Contacts</h1><div id="fixture"></div></main><script>${bundle}</script></body></html>` }));
  await page.goto(`${origin}/fixture`);
  await expect(page.getByRole("heading", { name: "Choose a Contact file" })).toBeVisible();
  return requests;
}

test("check ambiguous dates before matching, then show interpreted and skipped dates", async ({ page }) => {
  const requests = await openWizard(page);
  const csv = "Name,Email,Visit Date\nAvery,avery@example.test,03/04/26\nCasey,casey@example.test,2026-12-233";
  await page.locator('input[type="file"]').setInputFiles({ name: "visits.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await expect(page.getByRole("heading", { name: /Check dates in/ })).toBeVisible();
  expect(requests).toHaveLength(0);
  await page.getByRole("radio", { name: /April 3 · Day first/ }).check();
  await page.getByRole("button", { name: "Review contacts" }).click();
  await expect(page.getByText(/1 date could not be read/)).toBeVisible();
  await page.getByText(/Preview mapped contacts/).click();
  await expect(page.getByText(/03\/04\/26 → 2026-04-03/)).toBeVisible();
  expect(requests).toHaveLength(1);
  await page.getByRole("button", { name: "Change date order" }).click();
  await page.getByRole("radio", { name: /March 4 · Month first/ }).check();
  await page.getByRole("button", { name: "Review contacts" }).click();
  await page.getByText(/Preview mapped contacts/).click();
  await expect(page.getByText(/03\/04\/26 → 2026-03-04/)).toBeVisible();
});

async function expectRejected(page: Page) {
  await expect(page.getByRole("alert")).toHaveText(message);
  await expect(page.getByRole("heading", { name: "Choose a Contact file" })).toBeVisible();
  await expect(page.getByText("Review or adjust field mapping")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Review import" })).toHaveCount(0);
  await expect(page.locator('input[type="file"]')).toBeEnabled();
}

test("picker rejects PNG and binary files before reading or mapping, then recovers", async ({ page }) => {
  const requests = await openWizard(page);
  const input = page.locator('input[type="file"]');
  for (const file of [
    { name: "synthetic.png", mimeType: "image/png", buffer: png },
    { name: "synthetic.bin", mimeType: "application/octet-stream", buffer: Buffer.from([0, 1, 2, 10, 65, 10, 66]) },
    { name: "synthetic.png", mimeType: "text/csv", buffer: Buffer.from(csv) }
  ]) {
    await input.setInputFiles(file);
    await expectRejected(page);
    await expect(input).toHaveValue("");
  }
  expect(await page.evaluate(() => (window as Window & { fileReads?: number }).fileReads)).toBe(0);
  expect(requests).toEqual([]);
  await input.setInputFiles({ name: "contacts.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await expect(page.getByRole("heading", { name: "Review import" })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(requests).toHaveLength(1);
  expect(requests[0].records?.[0].displayName).toBe("Synthetic Example");
});

test("binary contents with a CSV extension never reach mapping or matching", async ({ page }) => {
  const requests = await openWizard(page);
  await page.locator('input[type="file"]').setInputFiles({ name: "disguised.csv", mimeType: "text/csv", buffer: png });
  await expectRejected(page);
  expect(requests).toEqual([]);
  // The corrected export can keep the same filename after a rejection.
  await page.locator('input[type="file"]').setInputFiles({ name: "disguised.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await expect(page.getByRole("heading", { name: "Review import" })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(requests).toHaveLength(1);
});

test("dropping an unsupported file rejects it before reading and allows retry", async ({ page }) => {
  const requests = await openWizard(page);
  await page.locator(".import-drop-zone").evaluate((element, bytes) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([new Uint8Array(bytes)], "synthetic.png", { type: "image/png" }));
    element.dispatchEvent(new DragEvent("drop", { dataTransfer: transfer, bubbles: true }));
  }, [...png]);
  await expectRejected(page);
  expect(await page.evaluate(() => (window as Window & { fileReads?: number }).fileReads)).toBe(0);
  expect(requests).toEqual([]);
  await page.locator(".import-drop-zone").evaluate((element, contents) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([contents], "synthetic.vcf", { type: "text/vcard" }));
    element.dispatchEvent(new DragEvent("drop", { dataTransfer: transfer, bubbles: true }));
  }, vcard);
  await expect(page.getByRole("heading", { name: "Review import" })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

for (const [name, mimeType, contents] of [
  ["contacts.CSV", "", csv],
  ["contacts.csv", "application/vnd.ms-excel", csv],
  ["contacts.csv", "application/octet-stream", csv],
  ["contacts.VCF", "text/vcard", vcard],
  ["contacts.vcard", "", vcard]
]) {
  test(`${name} with MIME ${mimeType || "missing"} reaches preview`, async ({ page }) => {
    const requests = await openWizard(page);
    await page.locator('input[type="file"]').setInputFiles({ name, mimeType, buffer: Buffer.from(contents) });
    await expect(page.getByRole("heading", { name: "Review import" })).toBeVisible();
    await page.getByText("Review or adjust field mapping").click();
    await expect(page.locator(".import-mapping-list")).toContainText("Synthetic Example");
    expect(requests).toHaveLength(1);
    expect(requests[0].mode).toBe("match");
  });
}

for (const theme of ["light", "dark"]) {
  test(`${theme} error stays readable on narrow screens at 200% text`, async ({ page }, testInfo) => {
    await openWizard(page);
    await page.evaluate(value => { document.documentElement.dataset.theme = value; }, theme);
    await page.setViewportSize({ width: 320, height: 900 });
    await page.locator('input[type="file"]').setInputFiles({ name: "synthetic.png", mimeType: "image/png", buffer: png });
    await expectRejected(page);
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    const notice = page.getByRole("alert");
    const bounds = await notice.boundingBox();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(320);
    expect(await notice.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
    await page.locator('input[type="file"]').focus();
    await expect(page.locator('input[type="file"]')).toBeFocused();
    await page.screenshot({ path: testInfo.outputPath(`unsupported-${theme}-320-200.png`), fullPage: true });
  });
}

// F-11: each import step moves keyboard focus to its heading, or to the error notice when it fails; the mapping
// scroll honours reduced motion (JITM-10 §2.13). Synthetic files only; the file chooser opens from the keyboard.
const focusedText = (page: Page) => page.evaluate(() => document.activeElement === document.body ? "" : (document.activeElement as HTMLElement).innerText.trim().split("\n")[0] ?? "");
async function tabTo(page: Page, name: RegExp, limit = 40) {
  for (let step = 0; step < limit; step++) {
    await page.keyboard.press("Tab");
    if (name.test(await focusedText(page))) return;
  }
  throw new Error(`Tab never reached ${name}`);
}
/** Reaches the hidden file input by Tab and opens the chooser with the keyboard, as a keyboard user does. */
async function chooseByKeyboard(page: Page, file: { name: string; mimeType: string; buffer: Buffer }) {
  const input = page.locator('input[type="file"]');
  for (let step = 0; step < 5 && !(await input.evaluate(element => element === document.activeElement)); step++) await page.keyboard.press("Tab");
  await expect(input).toBeFocused();
  const chooser = page.waitForEvent("filechooser");
  await page.keyboard.press("Space");
  await (await chooser).setFiles(file);
}
const nameOnly = { name: "contacts.csv", mimeType: "text/csv", buffer: Buffer.from("Name\nSynthetic Example") };

test("each import step moves focus to its heading and the next Tab continues from it", async ({ page }) => {
  const requests = await openWizard(page);
  await chooseByKeyboard(page, nameOnly);
  await expect(page.getByRole("heading", { name: "Review import" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Choose another file" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Check field mapping" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator(".import-mapping-row select").first()).toBeFocused();
  await expect(page.locator("details").first()).toHaveJSProperty("open", true);
  await tabTo(page, /^Import 1 person$/);
  await page.keyboard.press("Enter");
  // The name-only file asks first (the Cancel button has focus); the keyboard confirms it.
  await expect(page.getByRole("button", { name: "Go back" })).toBeFocused();
  await tabTo(page, /^Import anyway$/);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Import results" })).toBeFocused();
  expect(requests.map(request => request.mode)).toEqual(["match", "queue"]);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "View imported Contacts" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Import another file" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Choose a Contact file" })).toBeFocused();
  // The file comes first, then the sample.
  await page.keyboard.press("Tab");
  await expect(page.locator('input[type="file"]')).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Download a sample file" })).toBeFocused();
});

test("Choose another file and Back return focus to the first heading", async ({ page }) => {
  await openWizard(page);
  for (const label of ["Choose another file", "Back"]) {
    await chooseByKeyboard(page, nameOnly);
    await expect(page.getByRole("heading", { name: "Review import" })).toBeFocused();
    await tabTo(page, new RegExp(`^${label}$`));
    await page.keyboard.press("Enter");
    await expect(page.getByRole("heading", { name: "Choose a Contact file" })).toBeFocused();
  }
});

test("on a short screen the import buttons scroll with the form (JITM-07 §2.26)", async ({ page }) => {
  await openWizard(page);
  await chooseByKeyboard(page, nameOnly);
  const actions = page.locator(".import-stage-actions");
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(actions).toHaveCSS("position", "static");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(actions).toHaveCSS("position", "sticky");
});

test("a rejected file moves focus to the error, and the corrected file moves it to the next heading", async ({ page }) => {
  await openWizard(page);
  await chooseByKeyboard(page, { name: "synthetic.png", mimeType: "image/png", buffer: png });
  await expect(page.getByRole("alert")).toBeFocused();
  await expect(page.getByRole("alert")).toHaveText(message);
  await chooseByKeyboard(page, nameOnly);
  await expect(page.getByRole("heading", { name: "Review import" })).toBeFocused();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("a repeated rejection moves focus back to the error", async ({ page }) => {
  await openWizard(page);
  const bad = { name: "synthetic.png", mimeType: "image/png", buffer: png };
  await chooseByKeyboard(page, bad);
  await expect(page.getByRole("alert")).toBeFocused();
  await page.locator("h2").first().focus();
  await chooseByKeyboard(page, bad);
  await expect(page.getByRole("alert")).toBeFocused();
});

test("an import that cannot start moves focus to its error and keeps the review", async ({ page }) => {
  await openWizard(page, { queueFails: true });
  await chooseByKeyboard(page, nameOnly);
  await expect(page.getByRole("heading", { name: "Review import" })).toBeFocused();
  await tabTo(page, /^Import 1 person$/);
  await page.keyboard.press("Enter");
  // The name-only file asks first (the Cancel button has focus); the keyboard confirms it.
  await expect(page.getByRole("button", { name: "Go back" })).toBeFocused();
  await tabTo(page, /^Import anyway$/);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toBeFocused();
  await expect(page.getByRole("alert")).toHaveText(startFailure);
  await expect(page.getByRole("heading", { name: "Review import" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Import 1 person" })).toBeEnabled();
});

test("focus is not taken on first render", async ({ page }) => {
  await openWizard(page);
  expect(await focusedText(page)).toBe("");
});

/** Observe real viewport movement, not scroll options or layout changes from opening the disclosure. */
async function positionsDuring(page: Page, act: () => Promise<void>) {
  await page.evaluate(() => {
    (window as Window & { motion?: Promise<number[]> }).motion = new Promise(done => {
      const positions: number[] = [window.scrollY], start = performance.now();
      const sample = () => {
        const position = window.scrollY;
        if (positions.at(-1) !== position) positions.push(position);
        if (performance.now() - start < 1_000) requestAnimationFrame(sample); else done(positions);
      };
      requestAnimationFrame(sample);
    });
  });
  await act();
  return page.evaluate(() => (window as Window & { motion?: Promise<number[]> }).motion!);
}
const wide = { name: "contacts.csv", mimeType: "text/csv", buffer: Buffer.from(`Name,${"Notes,".repeat(14)}Extra\nSynthetic Example`) };

for (const theme of ["light", "dark"] as const) {
  for (const [motion, label] of [["reduce", "instantly"], ["no-preference", "smoothly"]] as const) {
    test(`${theme}: with ${motion === "reduce" ? "reduced motion" : "no motion preference"}, Check field mapping scrolls ${label} and focuses the first mapping`, async ({ page }, testInfo) => {
      // Change the preference after mounting too: the handler must use the current setting.
      await page.emulateMedia({ reducedMotion: motion === "reduce" ? "no-preference" : "reduce", colorScheme: theme });
      const width = testInfo.project.name === "mobile-chromium" ? 412 : 1000;
      await page.setViewportSize({ width, height: 420 });
      await openWizard(page);
      await page.evaluate(value => { document.documentElement.dataset.theme = value; }, theme);
      await page.locator('input[type="file"]').setInputFiles(wide);
      await expect(page.getByRole("heading", { name: "Review import" })).toBeFocused();
      await page.emulateMedia({ reducedMotion: motion });
      const button = page.getByRole("button", { name: "Check field mapping" });
      const details = page.locator("details").first();
      const firstMapping = page.locator(".import-mapping-row select").first();
      await expect(details).toHaveJSProperty("open", false);
      for (const state of ["closed", "already-open", "reopened"]) {
        if (state === "reopened") {
          // The page learns of the close from the toggle event, a task after the panel shuts. Listen first, then press.
          await details.evaluate(element => { (window as Window & { toggled?: Promise<void> }).toggled = new Promise(resolve => element.addEventListener("toggle", () => setTimeout(resolve), { once: true })); });
          await details.locator("summary").press("Enter");
          await expect(details).toHaveJSProperty("open", false);
          await page.evaluate(() => (window as Window & { toggled?: Promise<void> }).toggled);
        }
        // Focus first so Playwright's keyboard activation cannot add its own scroll during sampling.
        await button.focus();
        await button.evaluate(element => { element.scrollIntoView({ block: "start", behavior: "instant" }); scrollBy({ top: -10, behavior: "instant" }); });
        expect(await details.evaluate(element => element.getBoundingClientRect().top), "The panel starts below the top edge").toBeGreaterThan(40);
        const positions = await positionsDuring(page, () => page.keyboard.press("Enter"));
        await testInfo.attach(`mapping-${theme}-${motion}-${state}-movement.json`, { body: JSON.stringify({ width, height: 420, positions }), contentType: "application/json" });
        if (motion === "reduce") expect(positions, "The viewport must arrive without intermediate frames").toHaveLength(2);
        else expect(positions.length, "Without the preference the scroll stays smooth").toBeGreaterThan(2);
        expect(Math.abs(positions.at(-1)! - positions[0]), "The viewport actually moved").toBeGreaterThan(40);
        await expect(details).toHaveJSProperty("open", true);
        await expect(firstMapping).toBeFocused();
        expect(await details.evaluate(element => Math.abs(element.getBoundingClientRect().top))).toBeLessThan(2);
        if (motion === "reduce" && state === "closed") {
          const path = testInfo.outputPath(`mapping-${theme}-${width}-reduced-motion.png`);
          await page.screenshot({ path });
          await testInfo.attach(`mapping-${theme}-reduced-motion`, { path, contentType: "image/png" });
        }
      }
    });
  }
}
