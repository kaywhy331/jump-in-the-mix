import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { DEMO_BEATS, demoDrafts, demoSituations } from "../src/lib/demo-workspace";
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

test("a busy Monday leads to John’s draft without losing anyone’s edits", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const story = page.getByRole("region", { name: "Meet Alex, a fictional story" });
  const demo = page.locator("#sample");
  await expect(demo).toHaveAttribute("aria-busy", "false");
  await expect(story.getByRole("button", { name: "Pause story" })).toHaveCount(0);
  await expect(story.getByRole("heading", { name: "Meet Alex." })).toBeVisible();
  const john = demo.getByRole("textbox", { name: "Message to John Rivera" });
  await john.fill("Hey John! Can we go over the kitchen quote?");
  await page.getByRole("button", { name: /Sam Taylor/ }).click();
  const sam = demo.getByRole("textbox", { name: "Message to Sam Taylor" });
  await sam.fill("How was the move?");
  const next = story.getByRole("button", { name: "Next scene" });
  await next.click();
  await expect(story.locator('[data-shot="promise"]').getByText(/I’ll send it tonight/)).toBeVisible();
  await next.click();
  await expect(story.getByText("Two days later (Wednesday, 9:10 AM)", { exact: true })).toBeVisible();
  await expect(story.getByText(/went with someone else/)).toBeVisible();
  await next.click();
  await expect(story.getByText(/went with someone else/)).toBeHidden();
  await expect(story.locator('[data-pose="missed"]')).toBeVisible();
  await next.click();
  await expect(story.getByText(/Hey Alex, I didn’t hear from you yesterday. Are you still available to do my shelves\?/)).toBeVisible();
  await expect(story.getByText(/Sorry, I forgot to check in. Yes, I can still do the shelves/)).toBeVisible();
  const samPortrait = await story.locator('[data-shot="timing"] .story-recipient .mix-preview-portrait').innerHTML();
  expect(await demo.locator(".mix-preview-person .mix-preview-portrait").innerHTML()).toBe(samPortrait);
  await next.click();
  await expect(story.locator(".story-alert")).toHaveCount(8);
  await next.click();
  await expect(story.getByRole("heading", { name: "Time to jump in the mix." })).toBeVisible();
  await next.click();
  await expect(story.getByRole("group", { name: "Alex’s Messages" })).toBeVisible();
  await expect(story.getByText(/Let’s get started tomorrow/)).toBeVisible();
  await next.click();
  await expect(story.getByRole("group", { name: "Alex’s Mail" })).toBeVisible();
  expect(await story.locator(".story-answer .mix-preview-portrait").innerHTML()).toBe(samPortrait);
  await expect(story.locator(".story-answer")).toContainText("Can you come Friday?");
  await expect(story.locator(".story-confirm strong")).toContainText("Alex");
  await expect(story.locator(".story-confirm p")).toHaveText("Friday sounds good.");
  await next.click();
  await expect(story.getByRole("link", { name: "View Alex’s demo" })).toHaveAttribute("href", "/demo");
  await expect(story.getByRole("button", { name: "Pause animation" })).toHaveCount(0);
  await expect(story.locator(".alex-eyes")).toHaveCSS("animation-name", "none");
  await expect(story.locator(".alex-phone")).toHaveCSS("animation-name", "none");
  await story.getByRole("button", { name: "Replay story" }).click();
  await expect(story.getByRole("heading", { name: "Meet Alex." })).toBeVisible();
  await story.getByRole("link", { name: "Try a draft" }).click();
  await expect(john).toBeFocused();
  await expect(john).toHaveValue("Hey John! Can we go over the kitchen quote?");
  await page.getByRole("button", { name: /Sam Taylor/ }).click();
  await expect(sam).toHaveValue("How was the move?");
  await page.reload();
  await expect(john).not.toHaveValue("Hey John! Can we go over the kitchen quote?");
});

test("story playback pauses and finishes on a user-controlled demo link", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const story = page.getByRole("region", { name: "Meet Alex, a fictional story" });
  await story.scrollIntoViewIfNeeded();
  await expect(story).toHaveAttribute("data-playing", "true");
  await story.getByRole("button", { name: "Pause story" }).click();
  await expect(story.locator(".story-progress i")).toHaveCSS("animation-play-state", "paused");
  await expect(story.locator(".alex-forearm")).toHaveCSS("animation-play-state", "paused");
  await story.getByRole("button", { name: "Resume story" }).click();
  const count = await story.locator(".story-progress > span").count();
  const shot = story.locator('.story-scene[aria-hidden="false"]');
  // Seek only the current shot. Leave the story clock independent so we can
  // verify transitions without relying on real-time sleeps in CI.
  const seek = (ms: number) => shot.evaluate((node, time) => {
    for (const animation of node.getAnimations({ subtree: true })) {
      animation.pause();
      animation.currentTime = time;
    }
  }, ms);
  const promiseY = () => shot.getByText(/I’ll send it tonight/).evaluate(el => el.getBoundingClientRect().top);
  let mondayY = 0;
  let phone;
  for (let i = 1; i < count; i++) {
    await story.locator(".story-progress i").evaluate(node => node.getAnimations()[0].finish());
    await expect(story).toHaveAttribute("data-scene", String(i));
    if ([1, 2, 4, 7, 8].includes(i)) {
      await seek(1200);
      const box = await shot.locator(".story-phone").boundingBox();
      if (i === 1) {
        expect(box).not.toBeNull();
        expect(box!.height / box!.width).toBeCloseTo(2, 1);
        phone = box;
      } else expect(box).toEqual(phone);
      if (i !== 8) await expect(shot.locator(".story-idle")).toHaveText("Message");
      await expect(shot.locator(".story-status svg")).toBeVisible();
      await expect(shot.locator(".story-home-bar")).toBeVisible();
    }
    if (i === 1) {
      await seek(9700);
      mondayY = await promiseY();
    }
    if (i === 2) {
      await seek(0);
      expect(Math.abs(await promiseY() - mondayY)).toBeLessThan(1);
      await seek(1200);
      const afterDate = await promiseY();
      expect(afterDate).toBeLessThan(mondayY - 10);
      await seek(3000);
      expect(await promiseY()).toBeLessThan(afterDate - 30);
    }
    if (i === 4) {
      const apology = shot.getByText(/I forgot to check in/);
      await seek(10000);
      await expect(shot.getByText(/I didn’t hear from you yesterday/)).toBeVisible();
      await expect(apology).toBeHidden();
      await seek(13000);
      await expect(apology).toBeVisible();
    }
    if (i === 5) {
      const arrivals = await story.locator(".story-alert").evaluateAll(elements =>
        elements.map(node => node.getAnimations()[0].effect!.getTiming().delay as number));
      for (let t = 2; t < arrivals.length; t++) {
        expect(arrivals[t] - arrivals[t-1]).toBeLessThan(arrivals[t-1] - arrivals[t-2]);
      }
      await seek(5800);
      await expect(shot.locator(".story-reveal img")).toHaveCSS("opacity", "0");
      await seek(7300);
      await expect(shot.locator(".story-reveal img")).toHaveCSS("opacity", "1");
    }
    if (i === 7 || i === 8) {
      await seek(3500);
      await expect(shot.getByText(i === 7 ? "Open text" : "Open email")).toBeVisible();
      await seek(5900);
      await expect(shot.locator(".story-send")).toBeVisible();
      const receipt = shot.getByText(i === 7 ? "Delivered" : "Message Sent", { exact: true });
      await expect(receipt).toBeHidden();
      await seek(7800);
      await expect(shot.locator(".story-send")).toBeHidden();
      await expect(receipt).toBeVisible();
      if (i === 7) {
        const thanks = shot.getByText(/Let’s get started tomorrow/);
        await expect(thanks).toBeHidden();
        await seek(9700);
        await expect(thanks).toBeVisible();
      } else {
        await expect(shot.locator(".story-inbox").getByText("Inbox")).toBeVisible();
        await expect(shot.locator(".story-unread")).toBeHidden();
        await seek(10000);
        await expect(receipt).toBeHidden();
        await expect(shot.locator(".story-unread")).toBeVisible();
        await seek(12200);
        await expect(shot.locator(".story-answer")).toBeVisible();
        await expect(shot.locator(".story-confirm")).toBeHidden();
        await seek(14700);
        await expect(shot.getByText("Friday sounds good.")).toBeVisible();
      }
    }
  }
  await expect(story.getByRole("link", { name: "View Alex’s demo" })).toHaveAttribute("href", "/demo");
  await expect(story).toHaveAttribute("data-playing", "false");
  await expect(story.locator(".story-progress i")).toHaveCount(0);
  await expect(story).toHaveAttribute("data-idle", "true");
  const pause = story.getByRole("button", { name: "Pause animation" });
  await pause.click();
  for (const part of [".alex-head", ".alex-eyes", ".alex-phone", ".alex-thumb"]) {
    const element = shot.locator(part);
    await expect(element).toHaveCSS("animation-iteration-count", "infinite");
    await expect(element).toHaveCSS("animation-play-state", "paused");
  }
  await story.getByRole("button", { name: "Resume animation" }).click();
  await expect(shot.locator(".alex-eyes")).toHaveCSS("animation-play-state", "running");
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
  await expect(shot.locator(".alex-phone")).toHaveCSS("animation-play-state", "paused");
  await story.scrollIntoViewIfNeeded();
  await expect(shot.locator(".alex-phone")).toHaveCSS("animation-play-state", "running");
  await expect(story).toHaveAttribute("data-scene", String(count - 1));
  await expect(page).toHaveURL(/\/$/);
  await story.getByRole("button", { name: "Replay story" }).click();
  await expect(story).toHaveAttribute("data-playing", "true");
});

test("Today demo hands off straight to the native app, then asks for the outcome; Not sent and Undo", async ({ page }, testInfo) => {
  const mutations: string[] = [];
  const errors: string[] = [];
  page.on("request", request => { if (!["GET", "HEAD"].includes(request.method())) mutations.push(request.url()); });
  page.on("pageerror", error => errors.push(error.message));
  await guardNativeLinks(page);
  await page.goto("/");
  await page.getByRole("link", { name: "Try a draft", exact: true }).click();
  const demo = page.locator("#sample");
  const message = demo.getByRole("textbox", { name: "Message to John Rivera" });
  await expect(message).toBeFocused();
  const schedule = demo.getByRole("list", { name: "Mix schedule" });
  await expect(schedule.getByRole("button")).toHaveText(["TextToday", "EmailTomorrow", "CallIn 1 week"]);
  await message.fill(" ");
  await expect(demo.getByRole("button", { name: "Open text" })).toBeDisabled();
  await message.fill("Hi John, would next week work for a quick check-in?");
  await page.keyboard.press("Tab");
  // On a phone the action is the native link itself: no in-page preview step or extra buttons.
  const desktop = testInfo.project.name === "desktop-chromium";
  await expect(demo.getByRole(desktop ? "button" : "link", { name: "Open text" })).toBeFocused();
  await page.keyboard.press("Enter");
  if (desktop) await page.getByRole("dialog").getByRole("button", { name: "Done" }).click();
  await expect(demo.getByRole("heading", { name: "How did the text with John go?" })).toBeFocused();
  await expect(demo.locator("[data-demo-preview]")).toHaveCount(0);
  await expect(schedule).not.toContainText("Done in demo");
  await demo.getByRole("button", { name: "Not sent", exact: true }).click();
  await expect(message).toHaveValue("Hi John, would next week work for a quick check-in?");
  await handOff(page, "text", "Open text");
  await demo.getByRole("button", { name: "Sent", exact: true }).click();
  await expect(demo.getByRole("status")).toContainText("Nothing was sent");
  await expect(demo.getByText("Today’s Beat done", { exact: true })).toBeVisible();
  await demo.getByRole("button", { name: "Undo recorded outcome" }).click();
  await expect(schedule).not.toContainText("Done in demo");
  await expect(message).toHaveValue("Hi John, would next week work for a quick check-in?");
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
test("one quote Mix shows the same template and a filled draft for each client", async ({ page }) => {
  await page.goto("/");
  const demo = page.locator("#sample");
  const contacts = page.getByRole("group", { name: "Fictional contacts" });
  const template = demo.locator(".mix-preview-template:visible");
  const sources = new Map<string, string>();
  for (const client of demoSituations()) {
    await contacts.getByRole("button", { name: new RegExp(client.person) }).click();
    const drafts = demoDrafts(client);
    for (const [index, beat] of DEMO_BEATS.entries()) {
      await demo.locator(`[data-demo-beat="${beat.channel}"]`).click();
      await expect(template).toContainText("Quote follow-up Mix");
      await expect(template).toContainText(`${beat.label} template`);
      if (beat.channel !== "text") await template.locator("summary").press("Enter");
      await expect(template.getByText("First Name", { exact: true })).toBeVisible();
      if (!sources.has(beat.channel)) sources.set(beat.channel, await template.innerText());
      expect(await template.innerText()).toBe(sources.get(beat.channel));
      await expect(demo.getByRole("textbox", { name: new RegExp(client.person) })).toHaveValue(drafts[index].message);
      if (beat.channel === "email") {
        await expect(demo.getByRole("textbox", { name: "Subject" })).toHaveValue(drafts[index].subject);
        const link = new URL((await demo.locator('[data-demo-native="email"]').getAttribute("href"))!);
        expect(link.searchParams.get("body")?.replaceAll("\r", "")).toBe(`${MARKER}\n\n${drafts[index].message}`);
      }
    }
  }
});

test("the sample conversation previews edits locally and keeps each draft separate", async ({ page }) => {
  await guardNativeLinks(page, { blockStorage: true });
  const mutations: string[] = [];
  page.on("request", request => { if (!["GET", "HEAD"].includes(request.method())) mutations.push(request.url()); });
  await page.goto("/");
  const demo = page.locator("#sample");
  await expect(demo).toHaveAttribute("aria-busy", "false");
  const draft = demo.getByRole("textbox", { name: "Message to John Rivera" });
  const preview = demo.getByRole("button", { name: "Preview reply" });
  const original = await draft.inputValue();
  await draft.fill("  ");
  await expect(preview).toBeDisabled();
  const edit = "Hi John, would you like to see a few tile samples?";
  await draft.fill(edit);
  await expect(demo.locator(".mix-preview-template:visible")).toContainText("Did my quote come through?");
  await expect(demo.locator(".mix-preview-template:visible")).not.toContainText(edit);
  await preview.press("Enter");
  await expect(demo.getByRole("heading", { name: "A sample reply from John" })).toBeFocused();
  await expect(demo.getByRole("paragraph").filter({ hasText: edit })).toHaveText(edit);
  await expect(demo.getByText(/Let’s get started tomorrow/)).toBeVisible();
  await expect(demo.getByText(/Nothing was sent/)).toBeVisible();
  await demo.getByRole("button", { name: "Back to draft" }).click();
  await expect(draft).toHaveValue(edit);
  const contacts = page.getByRole("group", { name: "Fictional contacts" });
  const portraits = new Set<string>();
  for (const name of ["John Rivera", "Sam Taylor", "Jordan Lee"]) {
    await expect(demo.getByRole("textbox", { name: `Message to ${name}` })).toBeVisible();
    const portrait = contacts.getByRole("button", { name: new RegExp(name) }).locator(".mix-preview-portrait");
    await expect(portrait).toBeVisible();
    const artwork = await portrait.innerHTML();
    portraits.add(artwork);
    expect(await demo.locator(".mix-preview-person .mix-preview-portrait").innerHTML()).toBe(artwork);
    if (name === "Jordan Lee") await expect(demo.getByRole("textbox")).toHaveValue(/^Hi Jordan, it’s Alex\. Did my quote come through/);
    await preview.click();
    if (name === "Jordan Lee") await expect(demo.getByText(/fix the front door on Friday/)).toBeVisible();
    await demo.getByRole("button", { name: "Next conversation" }).click();
  }
  expect(portraits.size).toBe(3);
  await expect(draft).toHaveValue(edit);
  await expect(demo.getByRole("list", { name: "Mix schedule" })).not.toContainText("Done in demo");
  await demo.getByRole("button", { name: "Reset example" }).click();
  await expect(draft).toHaveValue(original);
  expect(await nativeClicks(page)).toEqual([]);
  expect(mutations).toEqual([]);
});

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
  await demo.getByRole("textbox", { name: "Message to John Rivera" }).fill("Hi John & co, 100% ready?\nSecond line");
  const sms = demo.getByRole("link", { name: "Open text", exact: true });
  await expect(sms).toHaveAttribute("href", `sms:+12025550142?body=${encodeURIComponent(`${MARKER}\n\nHi John & co, 100% ready?\nSecond line`)}`);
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
  await demo.getByRole("textbox", { name: "Message to John Rivera" }).fill("Line one\nLine two");
  const mail = demo.locator('a[data-demo-native="email"]');
  await expect(mail).toHaveAttribute("href", `mailto:john.rivera@example.invalid?subject=${encodeURIComponent("[DEMO] Plan & more ?")}&body=${encodeURIComponent(`${MARKER}\r\n\r\nLine one\r\nLine two`)}`);
  await mail.click();
  await demo.getByRole("button", { name: "Not sent", exact: true }).click();
  demo = await open(page, "phone");
  const tel = demo.getByRole("link", { name: "Call", exact: true });
  await expect(tel).toHaveAttribute("href", "tel:+12025550142");
  await tel.click();
  await expect(demo.getByRole("button")).toContainText(["Connected", "Left voicemail", "No answer", "Did not call"]);
  const hrefs = (await nativeClicks(page)).map(click => click.href);
  expect(hrefs).toHaveLength(2);
  expect(hrefs[0]).toMatch(/^mailto:john\.rivera@example\.invalid\?subject=%5BDEMO%5D%20Plan%20%26%20more%20%3F&body=/);
  expect(hrefs[1]).toBe("tel:+12025550142");
});

test("focus and visibility changes never prove a handoff; edited email Beat survives Not sent, Undo; Reset restores default", async ({ page }) => {
  const SUBJECT = "Unique subject Q7 for John";
  const BODY = "Unique body Z9 line one\nUnique body Z9 line two";
  await guardNativeLinks(page, { blockStorage: true });
  await page.goto("/");
  const demo = await open(page, "email");
  await demo.getByRole("textbox", { name: "Subject", exact: true }).fill(SUBJECT);
  await demo.getByRole("textbox", { name: "Message to John Rivera" }).fill(BODY);
  await demo.locator('a[data-demo-native="email"]').click();
  await page.evaluate(() => { window.dispatchEvent(new Event("blur")); document.dispatchEvent(new Event("visibilitychange")); window.dispatchEvent(new Event("focus")); });
  await expect(demo.getByText("Opening an app does not send it.")).toBeVisible();
  await expect(demo.getByText("Done in demo")).toHaveCount(0);
  await demo.getByRole("button", { name: "Not sent", exact: true }).click();
  await expect(demo.getByRole("heading", { level: 3 })).toBeFocused();
  await expect(demo.getByRole("textbox", { name: "Subject", exact: true })).toHaveValue(SUBJECT);
  await expect(demo.getByRole("textbox", { name: "Message to John Rivera" })).toHaveValue(BODY);
  await demo.locator('a[data-demo-native="email"]').click();
  await demo.getByRole("button", { name: "Sent", exact: true }).click();
  await demo.getByRole("button", { name: "Undo recorded outcome" }).click();
  await expect(demo.locator('[data-demo-beat="email"]')).toBeVisible();
  await expect(demo.getByRole("textbox", { name: "Subject", exact: true })).toHaveValue(SUBJECT);
  await expect(demo.getByRole("textbox", { name: "Message to John Rivera" })).toHaveValue(BODY);
  expect((await nativeClicks(page)).map(click => click.href.split(":")[0])).toEqual(["mailto", "mailto"]);
  await demo.getByRole("button", { name: "Reset example" }).click();
  await expect(demo.getByRole("textbox", { name: "Message to John Rivera" })).toBeFocused();
  await expect(demo.getByRole("textbox", { name: "Message to John Rivera" })).not.toHaveValue(BODY);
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
  await demo.getByRole("textbox", { name: "Message to John Rivera" }).fill("Keep my email body");
  await demo.getByRole("combobox", { name: "Situation" }).selectOption("personal");
  await demo.getByRole("textbox").fill("Keep this personal wording");
  await demo.getByRole("combobox", { name: "Situation" }).selectOption("client");
  await expect(demo.getByRole("textbox", { name: "Message to John Rivera" })).toHaveValue("Keep my email body");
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
    await demo.getByRole("textbox", { name: "Message to John Rivera" }).fill("Hi John, is Tuesday good?");
    await demo.getByRole("button", { name: "Open text", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Scan to text John" });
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
    await expect(demo.getByRole("heading", { name: "How did the text with John go?" })).toBeFocused();
    await demo.locator('[data-demo-beat="phone"]').click();
    await demo.getByRole("button", { name: "Call", exact: true }).click();
    const call = page.getByRole("dialog", { name: "Scan to call John" });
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
  await expect(demo.getByRole("heading", { name: "How did the text with John go?" })).toBeVisible();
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
