import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { DEMO_BEATS, demoSituations } from "../src/lib/demo-workspace";
import { MARKETING_SCENARIOS } from "../src/lib/marketing-scenarios";

type NativeClick = { href: string; prevented: boolean };

// Never let a test hand a real sms:, mailto: or tel: link to the operating system.
// The document listener runs after React's handlers, so it records whether the page itself
// prevented the default; the window listener then cancels the navigation.
async function guardNativeLinks(page: Page, options: { blockStorage?: boolean; blockClipboard?: boolean } = {}) {
  await page.addInitScript(({ blockStorage, blockClipboard }) => {
    const clicks: NativeClick[] = [];
    (window as unknown as { __demoNative: NativeClick[] }).__demoNative = clicks;
    const native = (event: Event) => {
      const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
      return link && /^(sms|mailto|tel):/i.test(link.getAttribute("href") ?? "") ? link : null;
    };
    document.addEventListener("click", event => { const link = native(event); if (link) clicks.push({ href: link.getAttribute("href")!, prevented: event.defaultPrevented }); });
    window.addEventListener("click", event => { if (native(event)) event.preventDefault(); });
    if (blockStorage) for (const name of ["localStorage", "sessionStorage"]) Object.defineProperty(window, name, { get() { throw new DOMException("Storage blocked", "SecurityError"); } });
    if (blockClipboard) Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new Error("Clipboard blocked")) } });
  }, options);
}
// Phones and Macs get the native link directly. Other computers (fine pointer) get a scan pop-out for
// text and call, finished with Done; email is always direct. Returns the native href, if one was used.
async function handOff(page: Page, channel: string, action: string) {
  const demo = page.locator("#sample");
  await expect(demo).toHaveAttribute("aria-busy", "false");
  const direct = demo.getByRole("link", { name: action, exact: true });
  if (channel === "email" || await direct.count()) { const href = await direct.getAttribute("href"); await direct.click(); return href; }
  await demo.getByRole("button", { name: action, exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();
  return null;
}
const linkFormats = (testInfo: { project: { name: string } }) => test.skip(testInfo.project.name === "desktop-chromium", "This computer shows a scan code; link formats are checked on the phone profile and the Mac test.");
const nativeClicks = (page: Page) => page.evaluate(() => (window as unknown as { __demoNative: NativeClick[] }).__demoNative);

test("Today demo hands off straight to the native app, then asks for the outcome; Not sent and Undo", async ({ page }, testInfo) => {
  const mutations: string[] = [];
  const errors: string[] = [];
  page.on("request", request => { if (!["GET", "HEAD"].includes(request.method())) mutations.push(request.url()); });
  page.on("pageerror", error => errors.push(error.message));
  await guardNativeLinks(page);
  await page.goto("/");
  await page.getByRole("link", { name: "Try the demo", exact: true }).click();
  const demo = page.locator("#sample");
  const message = demo.getByRole("textbox", { name: "Message to Alex Morgan" });
  await expect(message).toBeFocused();
  const schedule = demo.getByRole("list", { name: "Mix schedule" });
  await expect(schedule.getByRole("button")).toHaveText(["TextToday", "EmailTomorrow", "CallIn 1 week"]);
  await message.fill(" ");
  await expect(demo.getByRole("button", { name: "Open text" })).toBeDisabled();
  await message.fill("Hi Alex, would next week work for a quick check-in?");
  await page.keyboard.press("Tab");
  // On a phone the action is the native link itself: no in-page preview step or extra buttons.
  const desktop = testInfo.project.name === "desktop-chromium";
  await expect(demo.getByRole(desktop ? "button" : "link", { name: "Open text" })).toBeFocused();
  await page.keyboard.press("Enter");
  if (desktop) await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();
  await expect(demo.getByRole("heading", { name: "How did the text with Alex go?" })).toBeFocused();
  await expect(demo.locator("[data-demo-preview]")).toHaveCount(0);
  await expect(schedule).not.toContainText("Done in demo");
  await demo.getByRole("button", { name: "Not sent", exact: true }).click();
  await expect(message).toHaveValue("Hi Alex, would next week work for a quick check-in?");
  await handOff(page, "text", "Open text");
  await demo.getByRole("button", { name: "Sent", exact: true }).click();
  await expect(demo.getByRole("status")).toContainText("Nothing was sent");
  await expect(demo.getByText("Today’s Beat done", { exact: true })).toBeVisible();
  await demo.getByRole("button", { name: "Undo recorded outcome" }).click();
  await expect(schedule).not.toContainText("Done in demo");
  await expect(message).toHaveValue("Hi Alex, would next week work for a quick check-in?");
  for (const beat of DEMO_BEATS) {
    await demo.locator(`[data-demo-beat="${beat.channel}"]`).click();
    await handOff(page, beat.channel, beat.action);
    await demo.getByRole("button", { name: beat.channel === "phone" ? "Connected" : "Sent", exact: true }).click();
  }
  await expect(demo.getByRole("link", { name: "Join the waitlist" })).toHaveAttribute("href", "/waitlist");
  await expect(schedule.getByRole("button")).toHaveText(["TextTodayDone in demo", "EmailTomorrowDone in demo", "CallIn 1 weekDone in demo"]);
  expect((await nativeClicks(page)).map(click => click.href.split(":")[0])).toEqual(desktop ? ["mailto"] : ["sms", "sms", "sms", "mailto", "tel"]);
  expect(mutations).toEqual([]);
  expect(errors).toEqual([]);
});

const MARKER = "[DEMO — preview]";
test("practice distinguishes handoff, QR and waitlist requests on every profession page", async ({ page }) => {
  test.setTimeout(120_000);
  await guardNativeLinks(page, { blockClipboard: true });
  await page.addInitScript(() => {
    const events: unknown[] = [];
    Object.defineProperty(window, "practiceEvents", { value: events });
    window.addEventListener("jitm:conversion", event => events.push((event as CustomEvent).detail));
    document.addEventListener("click", event => {
      if (event.target instanceof Element && event.target.closest('#sample a[href^="/waitlist"]')) event.preventDefault();
    }, true);
  });
  for (const { slug, id } of MARKETING_SCENARIOS) {
    await page.goto(`/for/${slug}`);
    const demo = page.locator("#sample");
    await expect(demo).toHaveAttribute("aria-busy", "false");
    const draft = demo.locator("textarea:visible");
    await draft.fill("Private example for a client");
    await demo.getByRole("button", { name: "Copy example" }).click();
    const fallback = demo.getByLabel("Select and copy this example");
    await expect(fallback).toBeFocused();
    await expect(fallback).toHaveValue(`${MARKER}\n\nPrivate example for a client`);
    const expected: string[] = [];
    for (const beat of DEMO_BEATS) {
      await demo.locator(`[data-demo-beat="${beat.channel}"]`).click();
      const href = await handOff(page, beat.channel, beat.action);
      expected.push(href ? "handoff_requested" : "qr_requested");
      await demo.getByRole("button", { name: beat.channel === "phone" ? "Connected" : "Sent", exact: true }).click();
      if (beat.channel === "text") {
        const join = demo.getByRole("link", { name: "Join the waitlist" });
        await expect(join).toHaveAttribute("href", new RegExp(`^/waitlist\\?scenario=${id}~`));
        await join.click();
      }
    }
    const events = await page.evaluate(() => (window as Window & { practiceEvents?: Record<string, unknown>[] }).practiceEvents ?? []);
    expect(events.filter(event => event.name === "signup_start")).toMatchObject([{ placement: "sample", route: slug }]);
    expect(events.filter(event => event.name === "sample_engaged")).toHaveLength(1);
    expect(events.filter(event => event.channel)).toMatchObject(DEMO_BEATS.map(({ channel }, i) => ({ channel, name: expected[i], route: slug })));
    expect(events.every(event => Object.keys(event).every(key => ["name", "placement", "channel", "version", "viewport", "route"].includes(key)))).toBe(true);
    expect(JSON.stringify(events)).not.toMatch(/Private example|scenario|555|@|~/);
  }
});

const open = async (page: Page, channel: string) => {
  const demo = page.locator("#sample");
  await demo.locator(`[data-demo-beat="${channel}"]`).click();
  return demo;
};

test("each Beat hands the exact edited text to its native link; repeats only request again", async ({ page }, testInfo) => {
  linkFormats(testInfo);
  const mutations: string[] = [];
  page.on("request", request => { if (!["GET", "HEAD"].includes(request.method())) mutations.push(request.url()); });
  await guardNativeLinks(page);
  await page.goto("/");
  const demo = page.locator("#sample");
  await demo.getByRole("textbox", { name: "Message to Alex Morgan" }).fill("Hi Alex & co, 100% ready?\nSecond line");
  const sms = demo.getByRole("link", { name: "Open text", exact: true });
  await expect(sms).toHaveAttribute("href", `sms:+12025550142?body=${encodeURIComponent(`${MARKER}\n\nHi Alex & co, 100% ready?\nSecond line`)}`);
  const href = await sms.getAttribute("href");
  // Repeat before the outcome prompt: separate awaited clicks can wait through mobile smooth scrolling.
  await sms.dblclick();
  await expect(demo.getByRole("button", { name: "Sent", exact: true })).toBeVisible();
  await expect(demo.getByText("Today’s Beat done", { exact: true })).toHaveCount(0);
  const clicks = await nativeClicks(page);
  expect(clicks.map(click => click.href)).toEqual([href, href]);
  expect(clicks.every(click => !click.prevented)).toBe(true);
  expect(mutations).toEqual([]);
});

test("email and call links carry the marker, edited subject, CRLF body and number only", async ({ page }, testInfo) => {
  linkFormats(testInfo);
  await guardNativeLinks(page);
  await page.goto("/");
  let demo = await open(page, "email");
  await demo.getByRole("textbox", { name: "Subject", exact: true }).fill("Plan & more  ?");
  await demo.getByRole("textbox", { name: "Message to Alex Morgan" }).fill("Line one\nLine two");
  const mail = demo.locator('a[data-demo-native="email"]');
  await expect(mail).toHaveAttribute("href", `mailto:alex.morgan@example.invalid?subject=${encodeURIComponent("[DEMO] Plan & more ?")}&body=${encodeURIComponent(`${MARKER}\r\n\r\nLine one\r\nLine two`)}`);
  await mail.click();
  await demo.getByRole("button", { name: "Not sent", exact: true }).click();
  demo = await open(page, "phone");
  const tel = demo.getByRole("link", { name: "Call", exact: true });
  await expect(tel).toHaveAttribute("href", "tel:+12025550142");
  await tel.click();
  await expect(demo.getByRole("button")).toContainText(["Connected", "Left voicemail", "No answer", "Did not call"]);
  const hrefs = (await nativeClicks(page)).map(click => click.href);
  expect(hrefs).toHaveLength(2);
  expect(hrefs[0]).toMatch(/^mailto:alex\.morgan@example\.invalid\?subject=%5BDEMO%5D%20Plan%20%26%20more%20%3F&body=/);
  expect(hrefs[1]).toBe("tel:+12025550142");
});

test("focus and visibility changes never prove a handoff; edited email Beat survives Not sent, Undo; Reset restores default", async ({ page }) => {
  const SUBJECT = "Unique subject Q7 for Alex";
  const BODY = "Unique body Z9 line one\nUnique body Z9 line two";
  await guardNativeLinks(page, { blockStorage: true });
  await page.goto("/");
  const demo = await open(page, "email");
  await demo.getByRole("textbox", { name: "Subject", exact: true }).fill(SUBJECT);
  await demo.getByRole("textbox", { name: "Message to Alex Morgan" }).fill(BODY);
  await demo.locator('a[data-demo-native="email"]').click();
  await page.evaluate(() => { window.dispatchEvent(new Event("blur")); document.dispatchEvent(new Event("visibilitychange")); window.dispatchEvent(new Event("focus")); });
  await expect(demo.getByText("Opening an app does not send it.")).toBeVisible();
  await expect(demo.getByText("Done in demo")).toHaveCount(0);
  await demo.getByRole("button", { name: "Not sent", exact: true }).click();
  await expect(demo.getByRole("heading", { level: 3 })).toBeFocused();
  await expect(demo.getByRole("textbox", { name: "Subject", exact: true })).toHaveValue(SUBJECT);
  await expect(demo.getByRole("textbox", { name: "Message to Alex Morgan" })).toHaveValue(BODY);
  await demo.locator('a[data-demo-native="email"]').click();
  await demo.getByRole("button", { name: "Sent", exact: true }).click();
  await demo.getByRole("button", { name: "Undo recorded outcome" }).click();
  await expect(demo.locator('[data-demo-beat="email"]')).toBeVisible();
  await expect(demo.getByRole("textbox", { name: "Subject", exact: true })).toHaveValue(SUBJECT);
  await expect(demo.getByRole("textbox", { name: "Message to Alex Morgan" })).toHaveValue(BODY);
  expect((await nativeClicks(page)).map(click => click.href.split(":")[0])).toEqual(["mailto", "mailto"]);
  await demo.getByRole("button", { name: "Reset example" }).click();
  await expect(demo.getByRole("textbox", { name: "Message to Alex Morgan" })).toBeFocused();
  await expect(demo.getByRole("textbox", { name: "Message to Alex Morgan" })).not.toHaveValue(BODY);
  await expect(demo.getByRole("textbox", { name: "Subject", exact: true })).toHaveCount(0);
});

test("synthetic captures: handoff states in both themes at narrow and desktop widths", async ({ page }) => {
  await guardNativeLinks(page);
  for (const [name, width] of [["narrow", 390], ["desktop", 1280]] as const) {
    for (const colorScheme of ["light", "dark"] as const) {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ colorScheme });
      await page.goto("/");
      const demo = page.locator("#sample");
      await demo.screenshot({ path: `.artifacts/demo-handoff/captures/${name}-${colorScheme}-initial.png` });
      await handOff(page, "text", "Open text");
      await expect(demo.getByRole("button", { name: "Sent", exact: true })).toBeVisible();
      await demo.screenshot({ path: `.artifacts/demo-handoff/captures/${name}-${colorScheme}-handoff.png` });
    }
  }
});

test("situations retain separate drafts, subjects and progress; reset affects only the current one", async ({ page }) => {
  await page.goto("/");
  const demo = page.locator("#sample");
  await demo.getByRole("textbox").fill("Keep this client wording");
  await demo.locator('[data-demo-beat="email"]').click();
  await demo.getByRole("textbox", { name: "Subject", exact: true }).fill("Keep my subject");
  await demo.getByRole("textbox", { name: "Message to Alex Morgan" }).fill("Keep my email body");
  await demo.getByRole("combobox", { name: "Situation" }).selectOption("personal");
  await demo.getByRole("textbox").fill("Keep this personal wording");
  await demo.getByRole("combobox", { name: "Situation" }).selectOption("client");
  await expect(demo.getByRole("textbox", { name: "Message to Alex Morgan" })).toHaveValue("Keep my email body");
  await expect(demo.getByRole("textbox", { name: "Subject", exact: true })).toHaveValue("Keep my subject");
  await demo.locator('[data-demo-beat="text"]').click();
  await expect(demo.getByRole("textbox")).toHaveValue("Keep this client wording");
  await demo.getByRole("button", { name: "Reset example" }).click();
  await expect(demo.getByRole("textbox")).not.toHaveValue("Keep this client wording");
  await demo.getByRole("combobox", { name: "Situation" }).selectOption("personal");
  await expect(demo.getByRole("textbox")).toHaveValue("Keep this personal wording");
});

test("every situation uses SMS today, email tomorrow and a call in seven days, with valid access context", async ({ page }) => {
  // Each of the ~54 handoffs waits for the outcome question, as the app's return tray does.
  test.setTimeout(240_000);
  await guardNativeLinks(page);
  for (const persona of [undefined, ...MARKETING_SCENARIOS]) {
    await page.goto(persona ? `/for/${persona.slug}` : "/");
    const demo = page.locator("#sample");
    for (const situation of demoSituations(persona?.id)) {
      await demo.getByRole("combobox", { name: "Situation" }).selectOption(situation.id);
      await expect(demo.locator('[data-demo-beat="text"]')).toHaveAttribute("aria-current", "step");
      for (const beat of DEMO_BEATS) {
        const node = demo.locator(`[data-demo-beat="${beat.channel}"]`);
        await expect(node).toHaveAttribute("data-due-day", String(beat.day));
        await expect(node).toContainText(beat.due);
        await node.click();
        await expect(demo.getByRole("heading", { level: 3 })).toContainText(beat.due.toLowerCase());
        await handOff(page, beat.channel, beat.action);
        await expect(demo.getByRole("heading", { level: 3 })).toContainText(situation.person.split(" ")[0]);
        await demo.getByRole("button", { name: beat.channel === "phone" ? "Connected" : "Sent", exact: true }).click();
      }
      if (persona) {
        const selection = `${persona.id}~${situation.id}`;
        await expect(demo).toHaveAttribute("data-marketing-scenario", selection);
        await expect(demo.getByRole("link", { name: "Join the waitlist" })).toHaveAttribute("href", `/waitlist?scenario=${encodeURIComponent(selection)}`);
        await expect(page.locator('input[name="scenario"]')).toHaveValue(selection);
      }
    }
  }
});

test("all channel editors and outcome questions reflow accessibly in both themes", async ({ page }) => {
  test.setTimeout(180_000);
  await guardNativeLinks(page);
  for (const width of [320, 390, 834, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await page.goto("/");
      const demo = page.locator("#sample");
      for (const beat of DEMO_BEATS) {
        await demo.locator(`[data-demo-beat="${beat.channel}"]`).click();
        for (const view of ["edit", "returned"]) {
          if (view === "returned") await handOff(page, beat.channel, beat.action);
          expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
          // Scan all six states at the narrowest width; wider layouts still check fit.
          if (width === 320) {
            // A control that was just pressed eases back to its full colour first.
            await page.evaluate(() => Promise.all(document.getAnimations().filter(animation => "transitionProperty" in animation && animation.playState === "running").map(animation => Promise.race([animation.finished.catch(() => undefined), new Promise<void>(resolve => setTimeout(resolve, 500))]))));
            const scan = await new AxeBuilder({ page }).include("#sample").withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
            expect(scan.violations.map(v => v.id)).toEqual([]);
          }
        }
      }
    }
  }
});

test("native actions and outcome questions stay inside the viewport at 200% text in both themes", async ({ page }) => {
  test.setTimeout(150_000);
  await guardNativeLinks(page);
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      for (const beat of DEMO_BEATS) {
        await page.goto("/");
        const demo = await open(page, beat.channel);
        const href = await handOff(page, beat.channel, beat.action);
        await expect(demo.getByText("Opening an app does not send it.")).toBeVisible();
        // Snapshot every size first, then assign the doubled values, so nothing compounds.
        await page.evaluate(() => {
          const nodes = [...document.querySelectorAll<HTMLElement>("#sample *")];
          const sizes = nodes.map(node => parseFloat(getComputedStyle(node).fontSize));
          nodes.forEach((node, index) => { node.style.fontSize = `${sizes[index] * 2}px`; });
        });
        const fit = await page.evaluate(() => {
          const limit = document.documentElement.clientWidth + 0.5;
          const controls = [...document.querySelectorAll<HTMLElement>("#sample a[data-demo-native], #sample button, #sample textarea")]
            .filter(node => node.getClientRects().length > 0)
            .map(node => node.getBoundingClientRect());
          return { page: document.documentElement.scrollWidth <= innerWidth, controls: controls.length > 0 && controls.every(box => box.left >= -0.5 && box.right <= limit) };
        });
        expect(fit, `${beat.channel} ${width} ${colorScheme}`).toEqual({ page: true, controls: true });
        await expect(demo.getByRole("button", { name: beat.channel === "phone" ? "Did not call" : "Not sent", exact: true })).toBeVisible();
        // Truth survives the larger text: the draft stays here and nothing is recorded as done.
        await expect(demo.getByText("Today’s Beat done", { exact: true })).toHaveCount(0);
        expect((await nativeClicks(page)).map(click => click.href)).toEqual(href ? [href] : []);
      }
    }
  }
});

test("on a computer without a texting app, text and call show a short scan pop-out; Done asks for the outcome", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "Phones hand off directly.");
  await guardNativeLinks(page);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await page.goto("/");
    const demo = page.locator("#sample");
    await demo.getByRole("textbox", { name: "Message to Alex Morgan" }).fill("Hi Alex, is Tuesday good?");
    await demo.getByRole("button", { name: "Open text", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Scan to text Alex" });
    await expect(dialog).toHaveAccessibleDescription("Opens your phone’s messages app with this draft.");
    await expect(dialog.locator('[data-demo-qr="text"] path')).toHaveAttribute("d", /^M/);
    await expect(dialog.locator("a")).toHaveCount(0);
    // The close control sits on the title row.
    const [title, close] = await Promise.all([dialog.getByRole("heading").boundingBox(), dialog.getByRole("button", { name: "Close" }).boundingBox()]);
    expect(Math.abs((title!.y + title!.height / 2) - (close!.y + close!.height / 2))).toBeLessThan(4);
    expect((await new AxeBuilder({ page }).include("dialog").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze()).violations.map(v => v.id)).toEqual([]);
    await page.screenshot({ path: `.artifacts/demo-handoff/captures/desktop-${colorScheme}-scan-text.png` });
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(demo.getByRole("button", { name: "Open text", exact: true })).toBeFocused();
    await expect(demo.getByText("Done in demo")).toHaveCount(0);
    await demo.getByRole("button", { name: "Open text", exact: true }).click();
    await dialog.getByRole("button", { name: "Done" }).click();
    await expect(demo.getByRole("heading", { name: "How did the text with Alex go?" })).toBeFocused();
    await demo.locator('[data-demo-beat="phone"]').click();
    await demo.getByRole("button", { name: "Call", exact: true }).click();
    const call = page.getByRole("dialog", { name: "Scan to call Alex" });
    await expect(call).toHaveAccessibleDescription("Opens your phone’s calling app, ready to dial.");
    await page.screenshot({ path: `.artifacts/demo-handoff/captures/desktop-${colorScheme}-scan-call.png` });
    await call.getByRole("button", { name: "Close" }).click();
  }
  expect(await nativeClicks(page)).toEqual([]);
});

test("a Mac opens Messages and FaceTime directly, with Apple's message format", async ({ browser, baseURL }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-chromium", "Desktop only.");
  const context = await browser.newContext({ baseURL, userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36" });
  const page = await context.newPage();
  await guardNativeLinks(page);
  await page.goto("/");
  const demo = page.locator("#sample");
  await expect(demo).toHaveAttribute("aria-busy", "false");
  const sms = demo.getByRole("link", { name: "Open text", exact: true });
  await expect(sms).toHaveAttribute("href", /^sms:\+12025550142&body=/);
  await sms.click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(demo.getByRole("heading", { name: "How did the text with Alex go?" })).toBeVisible();
  await demo.locator('[data-demo-beat="phone"]').click();
  await expect(demo.getByRole("link", { name: "Call", exact: true })).toHaveAttribute("href", "tel:+12025550142");
  await context.close();
});

test("without JavaScript, the fictional schedule and access link remain readable", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(baseURL ?? "http://127.0.0.1:3000");
  expect(await page.locator("#sample noscript").textContent()).toContain("text today, email tomorrow, and a call in one week");
  await expect(page.locator("#sample").getByRole("list", { name: "Mix schedule" })).toContainText("Tomorrow");
  await expect(page.locator("#sample noscript a")).toHaveAttribute("href", "/waitlist");
  await context.close();
});
