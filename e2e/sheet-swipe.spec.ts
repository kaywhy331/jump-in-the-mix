import { createHash, randomUUID } from "node:crypto";
import { test, expect, type Locator, type Page } from "@playwright/test";
import { SWIPE } from "../src/lib/gestures/swipe";
import { prisma } from "../src/lib/prisma";

// Swipe down to dismiss bottom sheets (JITM-NAV-01; JITM-08 §2.46; docs/design/NATIVE-NAVIGATION.md §3 D).
test.skip(!/^postgres(?:ql)?:\/\/[^@]*@(?:localhost|127\.0\.0\.1):\d+\/jitm_design_/.test(process.env.DATABASE_URL ?? ""), "Requires isolated local fixtures.");
test.use({ screenshot: "off", video: "off", trace: "off", actionTimeout: 15_000 });
test.setTimeout(120_000);

let workspaceId: string, userId: string, jumpId: string;
const token = randomUUID();
const body = "Hi Alex, your estimate is ready.";

test.beforeAll(async () => {
  const suffix = randomUUID();
  userId = (await prisma.user.create({ data: { email: `sheet-swipe-${suffix}@example.com`, name: "Swipe fixture owner", passwordHash: "fixture-only", emailVerifiedAt: new Date() } })).id;
  workspaceId = (await prisma.workspace.create({ data: { ownerId: userId, slug: `sheet-swipe-${suffix}`, name: "Swipe fixture", members: { create: { userId } }, profile: { create: { onboardingDone: true } } } })).id;
  await prisma.userPreference.create({ data: { userId, timezone: "UTC" } });
  await prisma.session.create({ data: { userId, tokenHash: createHash("sha256").update(token).digest("hex"), expiresAt: new Date(Date.now() + 3_600_000) } });
  const template = await prisma.stepTemplate.create({ data: { workspaceId, name: "Estimate text", channel: "SMS" } });
  const version = await prisma.stepVersion.create({ data: { stepTemplateId: template.id, version: 1, body } });
  const mix = await prisma.mix.create({ data: { workspaceId, name: "Estimate plan", status: "ACTIVE", triggerMode: "MANUAL_START", steps: { create: [{ stepVersionId: version.id, dayOffset: 0, sortOrder: 1 }, { stepVersionId: version.id, dayOffset: 7, sortOrder: 2 }] } }, include: { steps: true } });
  // Long notes make the review sheet scroll, so inner scrolling can be checked against dismissal.
  const contactId = (await prisma.contact.create({ data: { workspaceId, firstName: "Alex", displayName: "Alex Rivera", publicNotes: Array.from({ length: 40 }, (_, line) => `Note ${line + 1}: prefers a text after five.`).join("\n"), phones: { create: { phone: "+15550100300", normalized: "+15550100300", isPrimary: true } } } })).id;
  const scheduledAt = new Date(Date.now() - 60_000);
  jumpId = `${suffix}-swipe-jump`;
  const nextScheduledAt = new Date(Date.now() + 7 * 86_400_000);
  await prisma.jump.createMany({ data: [
    {
      id: jumpId, workspaceId, contactId, mixId: mix.id, mixStepId: mix.steps.find(step => step.sortOrder === 1)!.id, stepVersionId: version.id, scheduledAt, baseScheduledAt: scheduledAt, status: "PENDING", reason: "Estimate follow-up", uniquenessKey: jumpId,
      templateSnapshot: { subject: null, body, script: null, channel: "SMS", originalLocalDate: scheduledAt.toISOString().slice(0, 10), timezone: "UTC" },
      renderedSnapshot: { subject: null, body, script: null }
    },
    {
      id: `${jumpId}-2`, workspaceId, contactId, mixId: mix.id, mixStepId: mix.steps.find(step => step.sortOrder === 2)!.id, stepVersionId: version.id, scheduledAt: nextScheduledAt, baseScheduledAt: nextScheduledAt, status: "PENDING", reason: "Second follow-up", uniquenessKey: `${jumpId}-2`,
      templateSnapshot: { subject: null, body, script: null, channel: "SMS", originalLocalDate: nextScheduledAt.toISOString().slice(0, 10), timezone: "UTC" },
      renderedSnapshot: { subject: null, body, script: null }
    }
  ] });
});
test.beforeEach(async ({ context }) => {
  await context.addCookies([{ name: process.env.AUTH_COOKIE_NAME ?? "jitm_session", value: token, url: process.env.APP_URL!, httpOnly: true, secure: true, sameSite: "Strict" }]);
});
test.afterAll(async () => {
  if (workspaceId) await prisma.workspace.deleteMany({ where: { id: workspaceId } });
  if (userId) await prisma.user.deleteMany({ where: { id: userId } });
});

async function today(page: Page) {
  await page.goto("/jumps");
  await expect(page.locator("[data-browser-scope]")).not.toHaveAttribute("inert", "", { timeout: 60_000 });
}
const review = (page: Page) => page.locator("dialog.follow-up-review-sheet");
const actions = (page: Page) => page.locator("dialog.sheet", { hasText: "Move it to a better day" });
const filter = (page: Page) => page.getByRole("dialog", { name: "Filter Today", exact: true });
const quickAdd = (page: Page) => page.getByRole("dialog", { name: "Quick Add", exact: true });
const panelOf = (sheet: Locator) => sheet.locator(":scope > .sheet-panel");
const headerOf = (sheet: Locator) => sheet.locator(".sheet-header, .quick-add-dialog-header").first();
async function openReview(page: Page) {
  await page.locator(`#jump-${jumpId}`).getByRole("button", { name: /^Review / }).click();
  await expect(review(page)).toHaveAttribute("open", "");
}
async function openFilter(page: Page) {
  await page.locator(".filter-trigger").first().click();
  await expect(filter(page)).toBeVisible();
}

/** A real touch drag through the browser's input pipeline, so touch-action, native scrolling and Pointer Events all apply. */
async function touchDrag(page: Page, from: Locator | { x: number; y: number }, dy: number, { fling = false } = {}) {
  const point = "x" in from ? from : await (async () => {
    const box = (await from.boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + Math.min(12, box.height / 2) };
  })();
  // Event times are set explicitly, so speed is exact whatever the dispatch latency: a slow drag moves 25 ms a
  // step and holds still for 200 ms before release (distance alone decides); a fling moves 10 ms a step.
  const cdp = await page.context().newCDPSession(page);
  const start = Date.now() / 1000, steps = fling ? 4 : 12, step = fling ? 0.01 : 0.025;
  const send = (type: "touchStart" | "touchMove" | "touchEnd", at: number, y?: number) => cdp.send("Input.dispatchTouchEvent", { type, timestamp: start + at, touchPoints: y === undefined ? [] : [{ x: point.x, y, id: 1 }] });
  await send("touchStart", 0, point.y);
  for (let index = 1; index <= steps; index++) await send("touchMove", index * step, point.y + (dy * index) / steps);
  await send("touchEnd", steps * step + (fling ? 0.01 : 0.2));
  await cdp.detach();
}
/**
 * A real touch held down between steps, so a test can look mid-gesture, add a second finger, then lift. Moves go in
 * 10 px steps 25 ms apart; the lift waits 200 ms, so distance alone decides the release.
 */
async function press(page: Page, at: { x: number; y: number }) {
  const cdp = await page.context().newCDPSession(page);
  const start = Date.now() / 1000;
  let time = 0, y = at.y;
  const send = (type: "touchStart" | "touchMove" | "touchEnd", touchPoints: Array<{ x: number; y: number; id: number }>) =>
    cdp.send("Input.dispatchTouchEvent", { type, timestamp: start + time, touchPoints });
  await send("touchStart", [{ x: at.x, y, id: 1 }]);
  return {
    async move(dy: number) {
      const steps = Math.max(1, Math.round(Math.abs(dy) / 10));
      for (let step = 1; step <= steps; step++) { time += 0.025; y += dy / steps; await send("touchMove", [{ x: at.x, y, id: 1 }]); }
    },
    /**
     * A second finger goes down while this one stays, and stays down while this one moves. On the lift, points
     * release in id order: `id` 0 lifts before this finger, so this one is the last to leave the screen.
     */
    async add(other: { x: number; y: number }, id = 2) { time += 0.025; await send("touchStart", [{ x: at.x, y, id: 1 }, { ...other, id }]); },
    async lift() { time += 0.2; await send("touchEnd", []); await cdp.detach(); }
  };
}
const swipeState = (surface: Locator) => surface.evaluate(element => element.dataset.swipeState ?? "");
const offsetOf = (surface: Locator) => surface.evaluate(element => new DOMMatrixReadOnly(getComputedStyle(element).transform).m42);
/** A point on the sheet's body, below its header, that is not a field or a control. */
async function bodyPoint(sheet: Locator) {
  return sheet.evaluate(dialog => {
    const panel = dialog.querySelector<HTMLElement>(":scope > .sheet-panel")!;
    const box = panel.getBoundingClientRect(), top = panel.querySelector(".sheet-header")!.getBoundingClientRect().bottom;
    // Clear of fields and controls by a margin, so the browser's touch targeting cannot land on one.
    const plain = (y: number) => {
      const target = document.elementFromPoint(box.left + box.width / 2, y);
      return target && panel.contains(target) && !target.closest("input, textarea, select, [contenteditable], a, button, .review-action-bar");
    };
    for (let y = top + 16; y < box.bottom - 16; y += 8) {
      if ([-16, 0, 16].every(offset => plain(y + offset))) return { x: box.left + box.width / 2, y };
    }
    throw new Error("The sheet shows no plain body content.");
  });
}
async function atRest(sheet: Locator, surface = panelOf(sheet)) {
  await expect(sheet).toHaveAttribute("open", "");
  await expect.poll(() => surface.evaluate(element => element.style.transform + (element.dataset.swipeState ?? ""))).toBe("");
}

test.describe("on a touch phone", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test.beforeEach(({}, testInfo) => { test.skip(testInfo.project.name !== "mobile-chromium", "Touch runs once, in the phone project."); });

  test("the review sheet's handle and header drag it closed past 30%, and spring back short of it", async ({ page }) => {
    await today(page);
    await openReview(page);
    const sheet = review(page), header = headerOf(sheet);
    await expect(header).toHaveCSS("touch-action", "none");
    const height = (await panelOf(sheet).boundingBox())!.height;
    await touchDrag(page, header, height * 0.2);
    await atRest(sheet);
    await expect(sheet.getByRole("heading", { name: "Alex Rivera" })).toBeVisible();
    // The handle is the top of the header.
    await touchDrag(page, header, height * 0.45);
    await expect(sheet).not.toHaveAttribute("open", "");
    // As Close does, focus returns to the trigger and the next open starts at rest.
    await expect(page.locator(`#jump-${jumpId}`).getByRole("button", { name: /^Review / })).toBeFocused();
    await openReview(page);
    await atRest(sheet);
    await sheet.getByRole("button", { name: "Close Follow up with Alex Rivera", exact: true }).click();
    await expect(sheet).not.toHaveAttribute("open", "");
  });

  test("inner content scrolls first, and dismissal from the body starts at its top, in the same pull", async ({ page }) => {
    // At this height the review scrolls.
    await page.setViewportSize({ width: 390, height: 570 });
    await today(page);
    await openReview(page);
    const sheet = review(page), panel = panelOf(sheet);
    const scrollTop = () => panel.evaluate(element => element.scrollTop);
    // The body keeps native scrolling.
    await touchDrag(page, await bodyPoint(sheet), -300);
    await expect.poll(scrollTop).toBeGreaterThan(50);
    await atRest(sheet);
    // Read once native scrolling has finished.
    let scrolled = -1;
    await expect.poll(async () => { const previous = scrolled; scrolled = await scrollTop(); return scrolled === previous; }).toBe(true);
    // Pulling down on the body scrolls it back toward its top first; the sheet stays put meanwhile.
    const pull = await press(page, await bodyPoint(sheet));
    await pull.move(scrolled / 2);
    await expect.poll(scrollTop).toBeLessThan(scrolled);
    expect(await scrollTop()).toBeGreaterThan(0);
    expect(await panel.evaluate(element => element.style.transform + (element.dataset.swipeState ?? ""))).toBe("");
    // Once the top is reached, the same pull moves the sheet; released short of 30%, it springs back.
    await pull.move(scrolled / 2 + 120);
    await expect.poll(() => swipeState(panel)).toBe("dragging");
    expect(await scrollTop()).toBe(0);
    expect(await offsetOf(panel)).toBeGreaterThan(0);
    await pull.lift();
    await atRest(sheet);
    expect(await scrollTop()).toBe(0);
    // A pinned header still drags the sheet closed while the body is scrolled.
    await panel.evaluate(element => { element.scrollTop = element.scrollHeight; });
    expect(await scrollTop()).toBeGreaterThan(50);
    await touchDrag(page, headerOf(sheet), 300);
    await expect(sheet).not.toHaveAttribute("open", "");
    // At the top, a downward drag on the body dismisses.
    await openReview(page);
    await panel.evaluate(element => { element.scrollTop = 0; });
    await touchDrag(page, await bodyPoint(sheet), 300);
    await expect(sheet).not.toHaveAttribute("open", "");
  });

  test("one continuous pull from a scrolled body scrolls it to its top, then dismisses past 30%, and springs back short of it", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 570 });
    await today(page);
    await openReview(page);
    const sheet = review(page), panel = panelOf(sheet);
    const scrollTop = () => panel.evaluate(element => element.scrollTop);
    const height = (await panel.boundingBox())!.height;
    const pullFrom = async (travel: number) => {
      await panel.evaluate(element => { element.scrollTop = 80; });
      expect(await scrollTop()).toBe(80);
      const pull = await press(page, await bodyPoint(sheet));
      await pull.move(travel);
      // Native scrolling went first, all the way to the top, then the same touch took the sheet.
      await expect.poll(() => swipeState(panel)).toBe("dragging");
      expect(await scrollTop()).toBe(0);
      await pull.lift();
    };
    // 80 px of scrolling and the browser's touch slop come first; then less than 30% of the sheet's height.
    await pullFrom(80 + height * SWIPE.commit.y - 40);
    await atRest(sheet);
    expect(await scrollTop()).toBe(0);
    // 80 px of scrolling, the slop, then well past 30%.
    await pullFrom(80 + height * SWIPE.commit.y + 100);
    await expect(sheet).not.toHaveAttribute("open", "");
  });

  test("a second finger anywhere, even on the backdrop outside the sheet, cancels the drag and springs back", async ({ page }) => {
    await today(page);
    await openFilter(page);
    const sheet = filter(page), panel = panelOf(sheet);
    const box = (await headerOf(sheet).boundingBox())!;
    const outside = { x: 100, y: 10 };
    expect(await panel.evaluate((element, { x, y }) => !element.contains(document.elementFromPoint(x, y)), outside)).toBe(true);
    const drag = await press(page, { x: box.x + box.width / 2, y: box.y + 12 });
    await drag.move(80);
    await expect.poll(() => swipeState(panel)).toBe("dragging");
    await expect.poll(() => offsetOf(panel)).toBe(80);
    await drag.add(outside);
    await expect.poll(() => swipeState(panel)).not.toBe("dragging");
    // The first finger no longer drives anything, even far past 30%.
    await drag.move(300);
    await drag.lift();
    await atRest(sheet);
    await expect(sheet).toBeVisible();
  });

  // NAV-QA-02, as the QA reproduced it. Once native scrolling has taken a touch, the browser cancels its pointer and
  // reports a finger that joins it only through Touch Events, with no pointerdown. A second touch must still cancel
  // and spring back wherever it lands (NATIVE-NAVIGATION.md §4, JITM-08 §2.47).
  test.describe("a second finger during a pull that native scrolling hands to the sheet", () => {
    /** The QA's observation window after the second finger landed. */
    const QA_WINDOW_MS = 300;
    /** The QA's landing point, outside the sheet. */
    const QA_POINT = { x: 90, y: 5 };
    const landings: Record<string, (panel: Locator) => Promise<{ x: number; y: number }>> = {
      "outside the sheet": async () => QA_POINT,
      // The middle of the panel's visible part, a quarter of the way across: clear of the first finger.
      "inside the panel": panel => panel.evaluate(element => {
        const box = element.getBoundingClientRect();
        return { x: box.left + box.width / 4, y: (Math.max(box.top, 0) + Math.min(box.bottom, innerHeight)) / 2 };
      }),
      // Half way down the backdrop above the sheet, three quarters of the way across.
      "on the backdrop": panel => panel.evaluate(element => {
        const box = element.getBoundingClientRect();
        return { x: box.left + box.width * 0.75, y: box.top / 2 };
      })
    };
    /** Where a point lands: on the panel, or outside it on the sheet's dialog and its backdrop. */
    const landsOn = (sheet: Locator, { x, y }: { x: number; y: number }) => sheet.evaluate((dialog, { x, y }) => {
      const target = document.elementFromPoint(x, y);
      return dialog.querySelector(":scope > .sheet-panel")!.contains(target) ? "panel" : target === dialog ? "backdrop" : target?.tagName.toLowerCase() ?? "nothing";
    }, { x, y });
    /** Every way the panel moves from now on: dragging, settling or springing back. */
    const watchForMoves = (panel: Locator) => panel.evaluate(element => {
      const marks = window as unknown as { swipeMoves: string[] };
      marks.swipeMoves = [];
      new MutationObserver(() => { if (element.dataset.swipeState) marks.swipeMoves.push(element.dataset.swipeState); }).observe(element, { attributes: true, attributeFilter: ["data-swipe-state"] });
    });
    const moves = (page: Page) => page.evaluate(() => (window as unknown as { swipeMoves: string[] }).swipeMoves);
    /** Records the contacts the browser reports, as the QA traced them. */
    const traceContacts = (page: Page) => page.evaluate(() => {
      const marks = window as unknown as { swipeTrace: string[] };
      marks.swipeTrace = [];
      for (const type of ["pointerdown", "pointercancel", "touchstart"]) {
        window.addEventListener(type, event => { marks.swipeTrace.push(event instanceof TouchEvent ? `${type} ${event.touches.length}` : type); }, { capture: true, passive: true });
      }
    });
    const contacts = (page: Page) => page.evaluate(() => (window as unknown as { swipeTrace: string[] }).swipeTrace);
    /** The path NAV-QA-02 found: the browser took the first touch for scrolling, and the second finger came with no pointer. */
    const QA_TRACE = ["pointerdown", "touchstart 1", "pointercancel", "touchstart 2"];
    /** The QA's set-up, on a phone low enough for the review to scroll that far: its body scrolled 80 px, a touch on its plain content. */
    async function scrolledReview(page: Page) {
      await page.setViewportSize({ width: 390, height: 570 });
      await today(page);
      await openReview(page);
      const sheet = review(page), panel = panelOf(sheet);
      await panel.evaluate(element => { element.scrollTop = 80; });
      expect(await panel.evaluate(element => element.scrollTop)).toBe(80);
      return { sheet, panel, scrollTop: () => panel.evaluate(element => element.scrollTop) };
    }

    for (const [landing, place] of Object.entries(landings)) {
      for (const travel of [190, 390]) {
        test(`${landing}, after a ${travel} px pull reached the top and took the sheet: it springs back within ${QA_WINDOW_MS} ms`, async ({ page }) => {
          const { sheet, panel, scrollTop } = await scrolledReview(page);
          await traceContacts(page);
          const pull = await press(page, await bodyPoint(sheet));
          // One continuous pull in 10 px steps: native scrolling to the top, then the same touch drags the sheet.
          await pull.move(travel);
          await expect.poll(() => swipeState(panel)).toBe("dragging");
          expect(await scrollTop()).toBe(0);
          expect(await offsetOf(panel)).toBeGreaterThan(0);
          const point = await place(panel);
          expect(await landsOn(sheet, point)).toBe(landing === "inside the panel" ? "panel" : "backdrop");
          await pull.add(point);
          await expect.poll(() => swipeState(panel), { timeout: QA_WINDOW_MS }).not.toBe("dragging");
          expect(await contacts(page)).toEqual(QA_TRACE);
          // Both fingers still down: the sheet is back at rest.
          await expect.poll(() => offsetOf(panel)).toBe(0);
          await expect.poll(() => swipeState(panel)).toBe("");
          await watchForMoves(panel);
          // The first finger keeps pulling, far past 30%, then both lift: it drives nothing.
          await pull.move(300);
          await pull.lift();
          await atRest(sheet);
          expect(await moves(page)).toEqual([]);
          await expect(sheet.getByRole("heading", { name: "Alex Rivera" })).toBeVisible();
        });
      }

      test(`${landing}, while native scrolling still has the pull: the sheet never moves for the rest of that touch`, async ({ page }) => {
        const { sheet, panel, scrollTop } = await scrolledReview(page);
        await traceContacts(page);
        const pull = await press(page, await bodyPoint(sheet));
        await pull.move(40);
        await expect.poll(scrollTop).toBeLessThan(80);
        expect(await scrollTop()).toBeGreaterThan(0);
        expect(await swipeState(panel)).toBe("");
        await watchForMoves(panel);
        const point = await place(panel);
        expect(await landsOn(sheet, point)).toBe(landing === "inside the panel" ? "panel" : "backdrop");
        // The other finger lifts first, so the pull is the last touch on the screen.
        await pull.add(point, 0);
        expect(await contacts(page)).toEqual(QA_TRACE);
        // The first finger keeps pulling, far past 30%, then lifts after the other: the sheet never moves.
        await pull.move(390);
        await pull.lift();
        await atRest(sheet);
        expect(await moves(page)).toEqual([]);
        await expect(sheet.getByRole("heading", { name: "Alex Rivera" })).toBeVisible();
      });
    }
  });

  test("a touch on a settling sheet catches it only where a fresh touch could start: never on an opt-out, a field, a slider, a sideways scroller, the screen edge or a nested layer", async ({ page }) => {
    await today(page);
    await openFilter(page);
    const sheet = filter(page), panel = panelOf(sheet), header = headerOf(sheet);
    // A long spring-back, from the existing token, so each touch lands while the sheet settles.
    await panel.evaluate(element => element.style.setProperty("--motion-cancel", "2000ms"));
    // Stand-ins for the controls the exclusions protect, and a layer nested in the sheet's markup.
    await panel.evaluate(element => {
      const body = element.querySelector(".sheet-body") ?? element;
      body.insertAdjacentHTML("afterbegin", `<div data-test-swipe="slider" role="slider" tabindex="0" aria-label="Test slider" aria-valuenow="1" style="height:40px"></div>
        <div data-test-swipe="scroller" style="overflow-x:auto;height:40px"><div style="width:2000px;height:40px"></div></div>
        <dialog data-test-swipe="nested"><p style="height:120px;width:240px">Nested layer</p></dialog>`);
    });
    // Points are measured as the touch lands: a settling sheet is still part way down.
    const centre = async (target: Locator) => { const area = (await target.boundingBox())!; return { x: area.x + area.width / 2, y: area.y + area.height / 2 }; };
    const grip = () => centre(header);
    const springBack = async () => {
      await atRest(sheet);
      const drag = await press(page, await grip());
      await drag.move(80);
      await drag.lift();
      await expect.poll(() => swipeState(panel)).toBe("cancel");
    };
    const touchDuringSettle = async (point: { x: number; y: number }) => {
      const touch = await press(page, point);
      await touch.move(30);
      const state = await swipeState(panel);
      await touch.lift();
      return state;
    };
    const cases: Array<[string, () => Promise<{ x: number; y: number }>]> = [
      ["data-swipe-ignore", async () => { await header.evaluate(element => element.setAttribute("data-swipe-ignore", "")); return grip(); }],
      ["a field", () => centre(sheet.locator("select").first())],
      ["a slider", () => centre(sheet.locator('[data-test-swipe="slider"]'))],
      ["a sideways scroller", () => centre(sheet.locator('[data-test-swipe="scroller"]'))],
      ["the 24 px screen edge", async () => ({ x: 10, y: (await grip()).y })],
      ["a nested layer", async () => { await sheet.locator('[data-test-swipe="nested"]').evaluate(element => (element as HTMLDialogElement).showModal()); return centre(sheet.locator('[data-test-swipe="nested"] p')); }]
    ];
    for (const [name, place] of cases) {
      await springBack();
      const point = await place();
      // The touch lands on the settling sheet itself, so only the exclusion can keep it from catching.
      expect.soft(await panel.evaluate((element, { x, y }) => element.contains(document.elementFromPoint(x, y)), point), name).toBe(true);
      // Each case is reported on its own.
      expect.soft(await touchDuringSettle(point), name).toBe("cancel");
      await header.evaluate(element => element.removeAttribute("data-swipe-ignore"));
      await sheet.locator('[data-test-swipe="nested"]').evaluate(element => (element as HTMLDialogElement).close());
    }
    // Where a fresh touch could start, the same touch does catch the settling sheet.
    await springBack();
    const catcher = await press(page, await grip());
    await catcher.move(30);
    await expect.poll(() => swipeState(panel)).toBe("dragging");
    await catcher.lift();
    await atRest(sheet);
  });

  test("a fling closes from a short distance, and fields, edges and upward drags never dismiss", async ({ page }) => {
    await today(page);
    await openFilter(page);
    const sheet = filter(page);
    const box = (await headerOf(sheet).boundingBox())!;
    // The 24 px screen edges belong to the system.
    await touchDrag(page, { x: 10, y: box.y + 12 }, 400);
    await atRest(sheet);
    // A field keeps its own touch.
    const field = sheet.locator("select").first();
    await touchDrag(page, field, 400);
    await atRest(sheet);
    // An upward drag never moves a resting sheet.
    await touchDrag(page, headerOf(sheet), -200);
    await atRest(sheet);
    // 60 px is far short of 30%, but fast.
    await touchDrag(page, headerOf(sheet), 60, { fling: true });
    await expect(sheet).toBeHidden();
  });

  test("the follow-up actions sheet drags closed", async ({ page }) => {
    await today(page);
    await page.getByRole("button", { name: /^More options for Alex Rivera/ }).first().click();
    const sheet = actions(page);
    await expect(sheet).toHaveAttribute("open", "");
    await touchDrag(page, headerOf(sheet), 400);
    await expect(sheet).not.toHaveAttribute("open", "");
  });

  test("closing the review by swipe keeps unsaved message edits exactly as Close does, and Today's guard still asks", async ({ page }) => {
    let release = () => undefined as void;
    const held = new Promise<void>(resolve => { release = resolve; });
    let saves = 0;
    await page.route(`**/api/jumps/${jumpId}/draft`, async route => { saves += 1; await held; await route.continue(); });
    await today(page);
    await openReview(page);
    const field = review(page).getByRole("textbox", { name: "Your message", exact: true });
    await field.fill(`${body} Whenever you are ready.`);
    await expect(page.locator('[data-follow-up-draft="true"]')).toHaveCount(1);
    await expect.poll(() => saves).toBeGreaterThan(0);
    await touchDrag(page, headerOf(review(page)), 500);
    await expect(review(page)).not.toHaveAttribute("open", "");
    await expect(page.locator('[data-follow-up-draft="true"]')).toHaveCount(1);
    await page.locator(".today-queue-group").first().locator("summary").click();
    await page.getByRole("link", { name: "View upcoming follow-ups" }).click();
    const guard = page.getByRole("dialog", { name: "Keep your message edits?", exact: true });
    await expect(guard).toBeVisible();
    await guard.getByRole("button", { name: "Keep editing", exact: true }).click();
    await expect(page).toHaveURL(/\/jumps$/);
    await expect(review(page)).toHaveAttribute("open", "");
    await expect(field).toHaveValue(`${body} Whenever you are ready.`);
    release();
    await expect(page.locator('[data-follow-up-draft="true"]')).toHaveCount(0);
    await prisma.jumpDraft.deleteMany({ where: { jumpId } });
  });

  test("Quick Add drags closed, and asks first about a capture as Close does", async ({ page }) => {
    await today(page);
    const open = async () => { await page.getByRole("button", { name: "Quick Add", exact: true }).locator("visible=true").first().click(); await expect(quickAdd(page)).toBeVisible(); };
    await open();
    const dialog = quickAdd(page), header = headerOf(dialog);
    await expect(header).toHaveCSS("touch-action", "none");
    await touchDrag(page, header, 500);
    await expect(dialog).toBeHidden();

    await open();
    await dialog.getByRole("textbox").first().fill("Call Jordan tomorrow at 9");
    await touchDrag(page, header, 500);
    const discard = page.getByRole("dialog", { name: "Discard this Quick Add draft?", exact: true });
    await expect(discard).toBeVisible();
    await discard.getByRole("button", { name: "Cancel", exact: true }).click();
    // Keeping the draft springs the sheet back open, with the capture intact.
    await atRest(dialog, dialog);
    await expect(dialog.getByRole("textbox").first()).toHaveValue("Call Jordan tomorrow at 9");
    await touchDrag(page, header, 500);
    await discard.getByRole("button", { name: "Discard draft", exact: true }).click();
    await expect(dialog).toBeHidden();
  });

  test("settles with the motion tokens, and instantly under reduced motion", async ({ page }) => {
    const dismissMs = async () => {
      await openFilter(page);
      await filter(page).evaluate(dialog => {
        const marks = window as unknown as { swipeUp?: number; swipeClosed?: number };
        delete marks.swipeUp; delete marks.swipeClosed;
        window.addEventListener("pointerup", () => { marks.swipeUp = performance.now(); }, { capture: true, once: true });
        dialog.addEventListener("close", () => { marks.swipeClosed = performance.now(); }, { once: true });
      });
      await touchDrag(page, headerOf(filter(page)), 400);
      await expect(filter(page)).toBeHidden();
      await page.waitForFunction(() => { const marks = window as unknown as { swipeUp?: number; swipeClosed?: number }; return Number.isFinite(marks.swipeUp) && Number.isFinite(marks.swipeClosed); });
      return page.evaluate(() => { const marks = window as unknown as { swipeUp: number; swipeClosed: number }; return marks.swipeClosed - marks.swipeUp; });
    };
    await today(page);
    // --motion-settle is 220ms.
    expect(await dismissMs()).toBeGreaterThanOrEqual(150);
    await page.emulateMedia({ reducedMotion: "reduce" });
    expect(await dismissMs()).toBeLessThan(100);
  });

  test("the sheet follows the finger 1:1 in both themes, and its Close and Escape stay", async ({ page }) => {
    await today(page);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      for (const width of [320, 390]) {
        await page.setViewportSize({ width, height: 844 });
        await openReview(page);
        const sheet = review(page), panel = panelOf(sheet);
        const box = (await headerOf(sheet).boundingBox())!;
        const point = { x: box.x + box.width / 2, y: box.y + 12 };
        const cdp = await page.context().newCDPSession(page);
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...point, id: 1 }] });
        for (const dy of [20, 60, 120]) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: point.x, y: point.y + dy, id: 1 }] });
        await expect.poll(() => panel.evaluate(element => new DOMMatrixReadOnly(getComputedStyle(element).transform).m42)).toBe(120);
        await expect(panel).toHaveAttribute("data-swipe-state", "dragging");
        const file = `.artifacts/nav01/screens/review-drag-${colorScheme}-${width}.png`;
        const png = await page.screenshot({ path: file });
        // PNG width and height, from the header, at the device's pixel ratio.
        expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual(await page.evaluate(() => [innerWidth * devicePixelRatio, innerHeight * devicePixelRatio].map(Math.round)));
        await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: point.x, y: point.y + 30, id: 1 }] });
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        await cdp.detach();
        await atRest(sheet);
        // The visible equivalents are unchanged.
        await expect(sheet.getByRole("button", { name: "Close Follow up with Alex Rivera", exact: true })).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(sheet).not.toHaveAttribute("open", "");
      }
    }
  });

  test("works below 768px at every phone width, at 200% text and on a short sideways phone, and not from 768px", async ({ page }) => {
    await today(page);
    // Phones both sides of 768px, a sideways phone under 480px high, then tablets and large touch screens.
    for (const [width, height, closes] of [[320, 640, true], [390, 844, true], [767, 1024, true], [768, 1024, false], [834, 1194, false], [667, 375, true],
      [1194, 834, false], [1280, 800, false], [1920, 1080, false], [3440, 1440, false]] as const) {
      await page.setViewportSize({ width, height });
      await openFilter(page);
      await touchDrag(page, headerOf(filter(page)), Math.min(400, height * 0.6));
      if (closes) await expect(filter(page), `${width}x${height}`).toBeHidden();
      else {
        await expect(filter(page), `${width}x${height}`).toBeVisible();
        await expect.poll(() => panelOf(filter(page)).evaluate(element => element.style.transform)).toBe("");
        await page.keyboard.press("Escape");
        await expect(filter(page)).toBeHidden();
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    // 110% zoom gives a fractional width.
    const zoom = await page.addStyleTag({ content: "html { zoom: 1.1; }" });
    await openFilter(page);
    await touchDrag(page, headerOf(filter(page)), 400);
    await expect(filter(page), "110% zoom").toBeHidden();
    await zoom.evaluate(element => (element as Element).remove());
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    await openReview(page);
    await touchDrag(page, headerOf(review(page)), 600);
    await expect(review(page)).not.toHaveAttribute("open", "");
  });
});

test.describe("with a fine pointer", () => {
  test.use({ hasTouch: false, isMobile: false });
  test.beforeEach(({}, testInfo) => { test.skip(testInfo.project.name !== "desktop-chromium", "Fine pointers run once, in the desktop project."); });

  test("a mouse drag never moves or closes a sheet, at phone or desktop width", async ({ page }) => {
    for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
      await page.setViewportSize(viewport);
      await today(page);
      await openFilter(page);
      const header = headerOf(filter(page));
      await expect(header).toHaveCSS("touch-action", "auto");
      const box = (await header.boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + 12);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2, box.y + 400, { steps: 12 });
      await page.mouse.up();
      await expect(filter(page)).toBeVisible();
      await expect.poll(() => panelOf(filter(page)).evaluate(element => element.style.transform)).toBe("");
      await filter(page).getByRole("button", { name: "Close Filter Today", exact: true }).click();
      await expect(filter(page)).toBeHidden();
    }
  });
});
