import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { expect, test as base, type Locator, type Page } from "@playwright/test";
import { prisma } from "../src/lib/prisma";

const test = base.extend({ context: async ({ playwright }, use, info) => {
  if (info.title.includes("real zoom")) {
    const extension = info.outputPath("zoom-extension");
    mkdirSync(extension, { recursive: true });
    writeFileSync(`${extension}/manifest.json`, JSON.stringify({ manifest_version: 3, name: "Synthetic fractional viewport probe", version: "1.0", permissions: ["tabs"], background: { service_worker: "background.js" } }));
    writeFileSync(`${extension}/background.js`, "chrome.runtime.onInstalled.addListener(() => {});");
    const context = await playwright.chromium.launchPersistentContext(info.outputPath("zoom-profile"), {
      // Browser zoom needs desktop layout emulation, even in the mobile project.
      // The placement matrix below still uses that project's real device profile.
      channel: "chromium", isMobile: false, viewport: { width: 2399, height: 1800 }, baseURL: process.env.PLAYWRIGHT_BASE_URL,
      args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`, `--blink-settings=defaultFontSize=${info.title.includes("200%") ? 32 : 16}`],
    });
    await use(context);
    await context.close();
    return;
  }
  const browser = await playwright.chromium.launch({ args: [`--blink-settings=defaultFontSize=${info.title.includes("200%") ? 32 : 16}`] });
  const width = Number(info.title.match(/ (\d+)x\d+/)?.[1] ?? 390);
  const context = await browser.newContext({ ...info.project.use, hasTouch: width <= 900 || info.project.name === "mobile-chromium", baseURL: process.env.PLAYWRIGHT_BASE_URL });
  await use(context);
  await browser.close();
} });

test.skip(!/^postgres(?:ql)?:\/\/[^@/?#]+@(?:localhost|127\.0\.0\.1):\d+\/jitm_design_[A-Za-z0-9_]+(?:\?schema=public)?$/.test(process.env.DATABASE_URL ?? ""), "Isolated synthetic database required");
test.use({ video: "off", trace: "off" });
let userId: string, workspaceId: string, jumpId: string, contactId: string;
const token = randomUUID();
test.beforeAll(async () => {
  const suffix = randomUUID();
  userId = (await prisma.user.create({ data: { email: `placement-${suffix}@example.test`, name: "Placement owner", passwordHash: "fixture-only", emailVerifiedAt: new Date() } })).id;
  workspaceId = (await prisma.workspace.create({ data: { ownerId: userId, slug: `placement-${suffix}`, name: "Placement fixture", members: { create: { userId } }, profile: { create: { onboardingDone: true } } } })).id;
  await prisma.userPreference.create({ data: { userId, timezone: "UTC" } });
  await prisma.session.create({ data: { userId, tokenHash: createHash("sha256").update(token).digest("hex"), expiresAt: new Date(Date.now() + 3_600_000) } });
  const contact = await prisma.contact.create({ data: { workspaceId, displayName: "Alex Morgan", phones: { create: { phone: "+15550100221", normalized: "+15550100221", isPrimary: true } } } });
  contactId=contact.id;
  const template = await prisma.stepTemplate.create({ data: { workspaceId, name: "Check in", channel: "SMS" } });
  const version = await prisma.stepVersion.create({ data: { stepTemplateId: template.id, version: 1, body: "Hi Alex, shall we catch up?" } });
  const mix = await prisma.mix.create({ data: { workspaceId, name: "Stay in touch", status: "ACTIVE", triggerMode: "MANUAL_START", steps: { create: [{ stepVersionId: version.id, dayOffset: 0, sortOrder: 1 }, { stepVersionId: version.id, dayOffset: 7, sortOrder: 2 }] } }, include: { steps: true } });
  jumpId = (await prisma.jump.create({ data: { workspaceId, contactId: contact.id, mixId: mix.id, mixStepId: mix.steps[0].id, stepVersionId: version.id, scheduledAt: new Date("2026-01-01T12:00:00Z"), reason: "Check in", uniquenessKey: suffix, templateSnapshot: { channel: "SMS", body: version.body }, renderedSnapshot: { body: version.body } } })).id;
});
test.beforeEach(async ({ context }, info) => {
  await prisma.contact.update({where:{id:contactId},data:{displayName:info.title.includes("long name") ? "Alexanderson Montgomery-Worthington" : "Alex Morgan"}});
  await context.addCookies([{ name: "jitm_session", value: token, url: process.env.APP_URL!, httpOnly: true, secure: true, sameSite: "Strict" }]);
});
test.afterAll(async () => { if (workspaceId) await prisma.workspace.deleteMany({ where: { id: workspaceId } }); if (userId) await prisma.user.deleteMany({ where: { id: userId } }); });

async function boxes(review: Locator) {
  return review.evaluate(dialog => {
    const header = dialog.querySelector<HTMLElement>(":scope > .sheet-panel > .sheet-header")!;
    const bar = dialog.querySelector<HTMLElement>(".review-action-bar")!;
    const desktop = matchMedia("(min-width: 768px) and (min-height: 481px) and (min-width: 1200px)").matches;
    const container = (desktop ? header : bar).getBoundingClientRect();
    const controls = [dialog.querySelector<HTMLButtonElement>('button[aria-label="Snooze"]')!, dialog.querySelector<HTMLButtonElement>('button[aria-label="Skip Beat"]')!, header.querySelector<HTMLButtonElement>("button")!];
    return { desktop, headerHeight: header.getBoundingClientRect().height, row: (dialog as HTMLElement).dataset.reviewPairRow,
      controls: controls.map((button, index) => { const r = button.getBoundingClientRect(); const base = index === 2 ? header.getBoundingClientRect() : container; return { x: r.x, y: r.y, width: r.width, height: r.height, relativeX: r.x - base.x, relativeY: r.y - base.y, clipped: button.scrollWidth > button.clientWidth }; }),
      headingWidth: header.querySelector(".sheet-heading-copy")!.getBoundingClientRect().width,
      fontSize: parseFloat(getComputedStyle(document.documentElement).fontSize),
      fieldTop: dialog.querySelector(".speech-bubble--compose")!.getBoundingClientRect().top,
      fieldBottom: dialog.querySelector(".speech-bubble--compose")!.getBoundingClientRect().bottom,
      contextLeft: dialog.querySelector(".review-person-context")!.getBoundingClientRect().left,
      inBar: controls.slice(0, 2).every(button => bar.contains(button)),
      overflow: Math.max(document.documentElement.scrollWidth - innerWidth, ...Array.from(dialog.querySelectorAll<HTMLElement>(":scope > .sheet-panel")).map(panel => panel.scrollWidth - panel.clientWidth)) };
  });
}
function stable(before: Awaited<ReturnType<typeof boxes>>, after: Awaited<ReturnType<typeof boxes>>) {
  expect(Math.abs(before.headerHeight - after.headerHeight)).toBeLessThanOrEqual(.5);
  for (let i = 0; i < 3; i++) for (const key of ["relativeX", "relativeY", "width", "height"] as const) expect(Math.abs(before.controls[i][key] - after.controls[i][key]), `${i} ${key}`).toBeLessThanOrEqual(.5);
}
async function confirmationInView(group: Locator) {
  // The phone's shared bar observer scrolls on its next animation frame.
  await expect.poll(() => group.evaluate(el => {
    const header = el.closest(".sheet-panel")!.querySelector(".sheet-header")!;
    const ceiling = getComputedStyle(header).position === "sticky" ? header.getBoundingClientRect().bottom : 0;
    const top = el.getBoundingClientRect().top;
    return top >= ceiling && top < innerHeight;
  })).toBe(true);
}
async function open(page: Page) {
  await page.goto("/jumps?range=all");
  await expect(page.locator("[data-browser-scope]")).not.toHaveAttribute("inert", "");
  const review = page.locator(".follow-up-review-sheet[open]");
  if (!await review.count()) await page.locator("[data-review-trigger]").first().click();
  await expect(review).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  if (await review.evaluate(dialog => dialog.matches(":modal"))) await expect.poll(() => review.locator(":scope > .sheet-panel").evaluate(panel => panel.style.getPropertyValue("--review-bar-height"))).not.toBe("");
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  return review;
}

async function dockedConfirmationClearance(group: Locator) {
  if (await group.evaluate(el => el.closest("dialog")!.matches(":modal"))) return;
  const measure = () => group.evaluate(el => {
    const rect = el.getBoundingClientRect();
    const header = document.querySelector<HTMLElement>(".mobile-app-header");
    const navigation = document.querySelector<HTMLElement>(".mobile-nav");
    const ceiling = header?.checkVisibility() ? Math.max(0, header.getBoundingClientRect().bottom) : 0;
    const navigationVisible = Boolean(navigation?.checkVisibility());
    const floor = navigationVisible ? Math.min(innerHeight, navigation!.getBoundingClientRect().top) : innerHeight;
    return {
      headerClearance: rect.top - ceiling,
      visibleHeight: Math.min(rect.bottom, floor) - Math.max(rect.top, ceiling),
      navigationClearance: navigationVisible ? floor - rect.bottom : null,
    };
  });
  await expect.poll(async () => (await measure()).headerClearance, "Docked confirmation clears the visible app header").toBeGreaterThanOrEqual(0);
  await expect.poll(async () => (await measure()).visibleHeight, "At least 24 CSS pixels of confirmation remain between header and navigation or viewport bottom").toBeGreaterThanOrEqual(24);
  if ((await measure()).navigationClearance !== null) {
    await expect.poll(async () => (await measure()).navigationClearance, "Docked confirmation bottom clears the visible bottom navigation").toBeGreaterThanOrEqual(0);
  }
}

for (const theme of ["light", "dark"] as const) for (const scale of [100, 200]) {
  for (const [width, height] of [[768, 1024], [834, 1147], [900, 900], [901, 900]]) {
    for (const longName of [false, true]) test(`Skip Beat navigation clearance ${theme} ${scale}% ${width}x${height}${longName ? " long name" : ""}`, async ({ page }, info) => {
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      await page.addInitScript(theme => localStorage.setItem("jitm-appearance", theme), theme);
      await page.route("**/api/mix-workflow?*", route => route.fulfill({ json: { decisions: [{ id: "synthetic-rule", name: "Visit result", choices: ["Interested", "Later"] }] } }));
      const review = await open(page);
      expect(await review.evaluate(dialog => dialog.matches(":modal"))).toBe(false);
      expect((await boxes(review)).fontSize).toBe(scale * 16 / 100);
      if (width <= 900) await expect(page.locator(".mobile-nav")).toBeVisible();
      else await expect(page.locator(".mobile-nav")).toBeHidden();
      const skip = review.getByRole("button", { name: "Skip Beat", exact: true });
      // Activate by pointer without manually centering or revealing the confirmation.
      await skip.click();
      const group = review.getByRole("group", { name: "Record journey outcome" });
      await expect(group.getByRole("combobox")).toBeVisible();
      await expect(group).toBeFocused();
      await confirmationInView(group);
      await page.screenshot({ path: info.outputPath("Skip-Beat-confirmation.png") });
      await info.attach("confirmation-clearance", { body: JSON.stringify(await group.evaluate(el => ({
        confirmation: el.getBoundingClientRect().toJSON(),
        header: document.querySelector(".mobile-app-header")?.getBoundingClientRect().toJSON(),
        navigation: document.querySelector(".mobile-nav")?.getBoundingClientRect().toJSON(),
        viewport: { width: innerWidth, height: innerHeight },
        fontSize: getComputedStyle(document.documentElement).fontSize,
      }))), contentType: "application/json" });
      await dockedConfirmationClearance(group);
      await group.getByRole("button", { name: "Cancel", exact: true }).click();
      await expect(skip).toBeFocused();
      await expect(group).toHaveCount(0);
    });
  }
}

for (const theme of ["light", "dark"] as const) test(`UXA-01 four phone outcomes ${theme}`, async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: theme });
  await page.addInitScript(theme => localStorage.setItem("jitm-appearance", theme), theme);
  const callTemplate = await prisma.stepTemplate.create({data:{workspaceId,name:"Phone check in",channel:"PHONE_CALL"}});
  const callVersion = await prisma.stepVersion.create({data:{stepTemplateId:callTemplate.id,version:1,script:"Ask how the visit went."}});
  const callMix = await prisma.mix.create({data:{workspaceId,name:"Phone sequence",status:"ACTIVE",triggerMode:"MANUAL_START",steps:{create:[{stepVersionId:callVersion.id,sortOrder:1,dayOffset:0},{stepVersionId:callVersion.id,sortOrder:2,dayOffset:7}]}},include:{steps:true}});
  const first={mixId:callMix.id,mixStepId:callMix.steps[0].id,stepVersionId:callVersion.id};
  const ids: string[] = [];
  const futureIds: string[] = [];
  const contacts: string[] = [];
  const observations: unknown[] = [];
  try {
    for (let index=0; index<5; index++) {
      const contact = await prisma.contact.create({ data: { workspaceId, displayName: `Phone Sequence ${index+1}`, phones: { create: { phone: `+1555010032${index}`, normalized: `+1555010032${index}`, isPrimary: true } } } });
      contacts.push(contact.id);
      ids.push((await prisma.jump.create({ data: { workspaceId, contactId: contact.id, mixId: first.mixId, mixStepId: first.mixStepId, stepVersionId: first.stepVersionId, scheduledAt: new Date(`2020-01-0${index+1}T12:00:00Z`), uniquenessKey: randomUUID(), reason: "Phone sequence", templateSnapshot: { channel: "PHONE_CALL", script: "Ask how the visit went." }, renderedSnapshot: { script: "Ask how the visit went." } } })).id);
      const laterStep=await prisma.mixStep.findFirstOrThrow({where:{mixId:first.mixId,sortOrder:2}});
      futureIds.push((await prisma.jump.create({data:{workspaceId,contactId:contact.id,mixId:first.mixId,mixStepId:laterStep.id,stepVersionId:first.stepVersionId,scheduledAt:new Date("2030-01-01T12:00:00Z"),uniquenessKey:randomUUID(),reason:"Future check in",templateSnapshot:{channel:"SMS",body:"Check in later."},renderedSnapshot:{body:"Check in later."}}})).id);
    }
    await page.goto("/jumps?range=all");
    await expect(page.locator("[data-browser-scope]")).not.toHaveAttribute("inert", "");
    await page.locator(`[id="jump-${ids[0]}"] [data-review-trigger]`).tap();
    for (let index=0; index<5; index++) {
      const review=page.locator(".follow-up-review-sheet[open]");
      await expect(review).toHaveCount(1);
      const mark=review.getByRole("button",{name:`Mark done for Phone Sequence ${index+1}`,exact:true});
      await expect(mark).toBeVisible();
      await page.screenshot({path:info.outputPath(`UXA-${index}.png`)});
      const targets=await review.evaluate(dialog => {
        const controls=[dialog.querySelector('button[aria-label^="Mark done"]')!,dialog.querySelector('button[aria-label="Snooze"]')!];
        return { modal:dialog.matches(":modal"), viewport:[innerWidth,innerHeight], targets:controls.map(control=>{const r=control.getBoundingClientRect();const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {label:control.getAttribute("aria-label"),box:r.toJSON(),hit:hit?.closest("button,a")?.getAttribute("aria-label")??hit?.closest("button,a")?.textContent,correct:control.contains(hit)};})};
      });
      observations.push(targets);
      await info.attach(`UXA-${index}`,{body:JSON.stringify(targets),contentType:"application/json"});
      // Record the observed pointer target before clicking: an intercepted tap is
      // an audit result, not permission to force the click through another control.
      expect.soft(targets.targets.every(target => target.correct), "Review taps must reach their named controls").toBe(true);
      if (targets.targets.some(target=>!target.correct)) break;
      await review.getByRole("button",{name:"Snooze",exact:true}).tap();
      const popup = page.getByRole("dialog",{name:"Snooze follow-up",exact:true});
      await expect(popup).toBeVisible();
      if (index === 0) {
        await page.screenshot({ path: info.outputPath("Snooze-popup.png") });
        await info.attach("Snooze-popup-style", { body: JSON.stringify(await popup.locator("button.button").evaluateAll(buttons => buttons.map(button => { const style = getComputedStyle(button); const box = button.getBoundingClientRect(); return { text: button.textContent, width: box.width, height: box.height, background: style.backgroundColor, color: style.color, fontSize: style.fontSize, padding: style.padding }; }))), contentType: "application/json" });
      }
      await page.keyboard.press("Escape");
      await expect(review.getByRole("button",{name:"Snooze",exact:true})).toBeFocused();
      if(index===4) break;
      await mark.tap();
      const group=review.getByRole("group",{name:"Record journey outcome"});
      if(await group.isVisible()) await group.getByRole("button",{name:"Save outcome",exact:true}).click();
      await expect.poll(async()=>(await prisma.jump.findUniqueOrThrow({where:{id:ids[index]}})).status).toBe("DONE");
      await expect(page.locator(".follow-up-review-sheet[open]").getByRole("heading",{name:`Phone Sequence ${index+2}`,exact:true})).toBeVisible();
    }
    expect.soft(observations).toHaveLength(5);
    await info.attach("UXA-sequence",{body:JSON.stringify(observations),contentType:"application/json"});
  } finally {
    await prisma.jump.deleteMany({where:{id:{in:[...ids,...futureIds]}}});
    await prisma.contact.deleteMany({where:{id:{in:contacts}}});
  }
});

test("resizing keeps the same controls, draft and focus", async ({ page }) => {
  await page.route("**/api/mix-workflow?*", route => route.fulfill({json:{decisions:[]}}));
  const review=await open(page);
  const message=review.getByRole("textbox",{name:"Your message",exact:true});
  await message.fill("Synthetic retained wording");
  await review.getByRole("button",{name:"Snooze",exact:true}).focus();
  await review.evaluate(dialog=>Object.assign(window,{placementControls:[dialog.querySelector('button[aria-label="Snooze"]'),dialog.querySelector('button[aria-label="Skip Beat"]')]}));
  for (const [width,height] of [[767,1024],[768,1024],[1199,900],[1200,900],[1600,900],[1280,480],[1280,481]]) {
    await page.setViewportSize({width,height});
    await expect(message).toHaveValue("Synthetic retained wording");
    await expect(review.getByRole("button",{name:"Snooze",exact:true})).toBeFocused();
    expect(await review.evaluate(dialog=>{const saved=(window as unknown as {placementControls:Element[]}).placementControls;return saved[0]===dialog.querySelector('button[aria-label="Snooze"]')&&saved[1]===dialog.querySelector('button[aria-label="Skip Beat"]');})).toBe(true);
  }
});

for (const theme of ["light", "dark"] as const) for (const scale of [100, 200]) test(`real zoom 1199.5 boundary ${theme} ${scale}%`, async ({ page, context }, info) => {
  await page.emulateMedia({ colorScheme: theme });
  await page.addInitScript(theme => localStorage.setItem("jitm-appearance", theme), theme);
  await page.route("**/api/mix-workflow?*", route => route.fulfill({ json: { decisions: [] } }));
  const review = await open(page);
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
  await worker.evaluate(async () => {
    const tabs = (globalThis as unknown as { chrome: { tabs: { query: (query: object) => Promise<{ id: number; url: string }[]>; setZoom: (id: number, zoom: number) => Promise<void> } } }).chrome.tabs;
    const tab = (await tabs.query({})).find(tab => tab.url.startsWith("http://127.0.0.1:"))!;
    await tabs.setZoom(tab.id, 2);
  });
  await expect.poll(() => page.evaluate(() => matchMedia("(width: 1199.5px)").matches)).toBe(true);
  await expect(review).not.toHaveAttribute("data-review-header-pair", "");
  expect((await boxes(review)).desktop).toBe(false);
  await page.screenshot({ path: info.outputPath("1199.5.png") });
  await info.attach("fractional-viewport", { body: JSON.stringify(await page.evaluate(() => ({ exact1199Point5: matchMedia("(width: 1199.5px)").matches, min1200: matchMedia("(min-width: 1200px)").matches, innerWidth, devicePixelRatio, fontSize: getComputedStyle(document.documentElement).fontSize }))), contentType: "application/json" });
  await page.setViewportSize({ width: 2400, height: 1800 });
  await expect(review).toHaveAttribute("data-review-header-pair", "");
  expect((await boxes(review)).desktop).toBe(true);
});

for (const theme of ["light", "dark"] as const) test(`content boundaries ${theme} 200% text`, async ({page},info)=>{
  await page.emulateMedia({colorScheme:theme});
  await page.addInitScript(theme=>localStorage.setItem("jitm-appearance",theme),theme);
  await page.setViewportSize({width:1200,height:900});
  await page.route("**/api/mix-workflow?*",route=>route.fulfill({json:{decisions:[]}}));
  const review=await open(page);
  const measure=async(width:number)=>{
    await page.setViewportSize({width,height:900});
    await page.evaluate(()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    const result=await boxes(review);
    if(result.row==="1") expect(result.headingWidth).toBeGreaterThanOrEqual(9*result.fontSize-.5);
    return result;
  };
  let previous=await measure(1200);
  const boundaries: { lower:number; upper:number; before:unknown; after:unknown }[]=[];
  // Scan every pixel around the compact-rail boundary: its brief first-row
  // interval can fall entirely between two 20px samples.
  for(let width=1201;width<=2200;width+=width<1300?1:20){
    const current=await measure(width);
    if(current.row!==previous.row){
      let lower=width-(width<=1300?1:20),upper=width;
      while(upper-lower>1){const middle=Math.floor((lower+upper)/2);if((await measure(middle)).row===previous.row)lower=middle;else upper=middle;}
      boundaries.push({lower,upper,before:await measure(lower),after:await measure(upper)});
      await page.screenshot({path:info.outputPath(`boundary-${upper}.png`)});
    }
    previous=current;
  }
  expect(boundaries.length).toBeGreaterThan(0);
  expect(boundaries.filter(boundary=>boundary.upper<=1300)).toHaveLength(2);
  await info.attach("content-boundaries",{body:JSON.stringify(boundaries),contentType:"application/json"});
});

const sizes = [[320,640],[360,800],[375,667],[390,844],[430,932],[599,900],[600,900],[601,900],[767,1024],[768,1024],[834,1147],[900,900],[901,900],[1194,834],[1199,900],[1200,900],[1279,900],[1280,900],[1440,900],[1599,900],[1600,900],[1699,1080],[1700,1080],[1920,1080],[2199,1080],[2200,1080],[2201,1080],[2560,1080],[3110,1147],[3440,1440],[3840,2160],[667,375],[844,390],[1280,479],[1280,480],[1280,481],[1440,900,1],[1600,900,1]];
for (const theme of ["light", "dark"] as const) for (const scale of [1, 2]) test.describe(`${theme} ${scale * 100}% text`, () => {
  for (const [width, height, longName] of sizes) test(`placement ${theme} ${scale * 100}% ${width}x${height}${longName ? " long name" : ""}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    await page.addInitScript(theme => localStorage.setItem("jitm-appearance", theme), theme);
    let release!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    await page.route("**/api/mix-workflow?*", async route => { await held; await route.fulfill({ json: { decisions: [] } }); });
    const review = await open(page);
    const snooze = review.getByRole("button", { name: "Snooze", exact: true });
    const skip = review.getByRole("button", { name: "Skip Beat", exact: true });
    await expect(snooze).toHaveCount(1); await expect(skip).toHaveCount(1);
    const sharedIconGap = await snooze.evaluate(button => getComputedStyle(button).columnGap);
    for (const control of [skip, review.getByRole("button", { name: /^Mark sent for / })]) {
      await expect(control.locator(".review-outcome-label > span").first()).toHaveCSS("column-gap", sharedIconGap);
    }
    if (scale === 1 && [375,390].includes(width)) for (const control of [snooze, skip, review.getByRole("button", { name: "Mark sent for Alex Morgan" }), review.getByRole("link", { name: /Open text/ })]) await expect(control).toBeInViewport({ ratio: 1 });
    // At enlarged text the existing sticky bar can cover part of the wording
    // before scrolling. Measure placement with the full action pair in view;
    // the no-scroll phone requirement above is checked before this scroll.
    await skip.scrollIntoViewIfNeeded();
    const initial = await boxes(review);
    await info.attach("geometry", { body: JSON.stringify(initial), contentType: "application/json" });
    expect(initial.fontSize).toBe(scale * 16);
    for (const b of initial.controls) { expect(b.width).toBeGreaterThanOrEqual(44); expect(b.height).toBeGreaterThanOrEqual(44); expect(b.clipped).toBe(false); }
    const [a, b, close] = initial.controls;
    if (scale === 1 && [360,375,390].includes(width)) {
      const mark = await review.getByRole("button", { name: "Mark sent for Alex Morgan" }).boundingBox();
      expect(Math.abs(mark!.y - a.y)).toBeLessThanOrEqual(.5);
      expect(Math.abs(a.y - b.y)).toBeLessThanOrEqual(.5);
    }
    // Same-row buttons can have different intrinsic heights and share a baseline.
    // Skip must still start no higher than Snooze and remain at its inline end.
    const sameRow = b.y >= a.y - .5 && b.y < a.y + a.height && b.x >= a.x + a.width + 8 - .5;
    expect(b.y >= a.y + a.height + 8 - .5 || sameRow).toBe(true);
    if (initial.desktop) {
      if (scale === 1 && !longName) expect(initial.row).toBe("1");
      expect(close.relativeY).toBeCloseTo(12, 0);
      expect(Math.max(a.y+a.height,b.y+b.height)).toBeLessThan(initial.fieldTop);
      if (initial.row === "1") { expect(initial.headingWidth).toBeGreaterThanOrEqual(9*initial.fontSize-.5); expect(close.x-b.x-b.width).toBeGreaterThanOrEqual(7.5); }
      if (width >= 1600) expect(Math.max(a.x+a.width,b.x+b.width,close.x+close.width)).toBeLessThanOrEqual(initial.contextLeft);
    } else { expect(initial.inBar).toBe(true); expect(Math.min(a.y,b.y)).toBeGreaterThanOrEqual(initial.fieldBottom); }
    expect(initial.overflow).toBeLessThanOrEqual(1);
    for (const control of [snooze, skip, review.locator(":scope > .sheet-panel > .sheet-header > button")]) {
      // A control can be inside the viewport but behind the fixed app header.
      // Center the probe target, then retain every edge hit requirement.
      await control.evaluate(button => button.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" }));
      await expect.poll(() => control.evaluate(button => { const r=button.getBoundingClientRect(); return [[r.left+1,r.top+r.height/2],[r.right-1,r.top+r.height/2],[r.left+r.width/2,r.top+1],[r.left+r.width/2,r.bottom-1]].every(([x,y]) => button.contains(document.elementFromPoint(x,y))); })).toBe(true);
    }
    const gaps = await review.evaluate(dialog => {
      const buttons = [dialog.querySelector('button[aria-label="Snooze"]')!, dialog.querySelector('button[aria-label="Skip Beat"]')!];
      const neighbors = [...buttons, dialog.querySelector('button[aria-label^="Mark sent"]')!, dialog.querySelector('.workflow-option-actions button')!, dialog.querySelector(':scope > .sheet-panel > .sheet-header > button')!];
      return buttons.flatMap(button => neighbors.filter(other => other !== button).map(other => { const a=button.getBoundingClientRect(), b=other.getBoundingClientRect(); return Math.max(b.left-a.right,a.left-b.right,b.top-a.bottom,a.top-b.bottom); }));
    });
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(7.5);
    await snooze.focus(); await page.keyboard.press("Tab"); await expect(skip).toBeFocused();
    await expect(skip).toHaveCSS("outline-width", "3px");
    const capture = [390,768,1440,1600].includes(width) && height > 480;
    await page.screenshot({ path: info.outputPath("S0.png") });
    await skip.click();
    const group = review.getByRole("group", { name: "Record journey outcome" });
    if (await review.evaluate(dialog => dialog.matches(":modal"))) await expect(skip).toBeFocused();
    else await expect(group).toBeFocused();
    await expect(group.getByRole("button", { name: "Save outcome", exact: true })).toBeDisabled();
    await expect(group.getByRole("button", { name: "Record follow-up only" })).toBeVisible();
    await confirmationInView(group);
    await dockedConfirmationClearance(group);
    stable(initial, await boxes(review));
    const block = await group.evaluate(el => { const r=el.getBoundingClientRect(), bar=el.closest(".review-action-bar")!.getBoundingClientRect(), header=el.closest(".sheet-panel")!.querySelector(".sheet-header")!; return { top:r.top, width:r.width, barWidth:bar.width, ceiling:getComputedStyle(header).position==="sticky"?header.getBoundingClientRect().bottom:0 }; });
    expect(block.top).toBeGreaterThanOrEqual(block.ceiling); expect(block.top).toBeLessThan(height); expect(block.width).toBeCloseTo(block.barWidth,0);
    const confirmationGeometry = await group.evaluate(el => Array.from(el.querySelectorAll("button.button")).map(button => {const r=button.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};}));
    expect(confirmationGeometry).toHaveLength(3);
    for (const box of confirmationGeometry) expect(box.height).toBeGreaterThanOrEqual(44);
    if (initial.desktop && scale === 1) for (const box of confirmationGeometry) expect(Math.abs(box.y - confirmationGeometry[0].y)).toBeLessThanOrEqual(.5);
    for (let index=1;index<confirmationGeometry.length;index++) {const a=confirmationGeometry[index-1],b=confirmationGeometry[index];expect(Math.max(b.x-a.x-a.width,b.y-a.y-a.height)).toBeGreaterThanOrEqual(7.5);}
    if (capture) await page.screenshot({ path: info.outputPath("S1.png") });
    release();
    await expect(group.getByRole("button", { name: "Save outcome", exact: true })).toBeEnabled();
    await expect(group.getByRole("button", { name: "Record follow-up only" })).toHaveCount(0);
    stable(initial, await boxes(review));
    await group.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(skip).toBeFocused(); stable(initial, await boxes(review));
    let finish!: () => void;
    const saving = new Promise<void>(resolve => { finish = resolve; });
    await page.route("**/api/jumps/*/outcome", async route => { await saving; await route.fulfill({ status: 503, json: { error: "Synthetic unavailable response" } }); });
    await skip.click(); await expect(skip).toBeDisabled(); await expect(skip).toContainText("Saving…"); stable(initial, await boxes(review));
    finish(); await expect(review.getByRole("alert").filter({ hasText: "Synthetic unavailable response" })).toBeVisible();
    for (const state of ["S3", "S4"] as const) {
      await page.unroute("**/api/mix-workflow?*");
      await page.route("**/api/mix-workflow?*", route => route.fulfill(state === "S3" ? { json: { decisions: [{ id: "synthetic-rule", name: "Visit result", choices: ["Interested", "Later"] }] } } : { status: 503, json: {} }));
      const fresh = await open(page);
      const before = await boxes(fresh);
      await fresh.getByRole("button", { name: "Skip Beat", exact: true }).click();
      const confirmation = fresh.getByRole("group", { name: "Record journey outcome" });
      if (state === "S3") { await expect(confirmation.getByRole("combobox")).toBeVisible(); await expect(confirmation.getByRole("button", { name: "Save outcome", exact: true })).toBeEnabled(); await expect(confirmation.getByRole("button", { name: "Record follow-up only" })).toHaveCount(0); }
      else { await expect(confirmation.getByRole("button", { name: "Retry", exact: true })).toBeVisible(); await expect(confirmation.getByRole("button", { name: "Save outcome", exact: true })).toBeDisabled(); await expect(confirmation.getByRole("button", { name: "Record follow-up only" })).toBeVisible(); }
      if (await fresh.evaluate(dialog => dialog.matches(":modal"))) await expect(fresh.getByRole("button", { name: "Skip Beat", exact: true })).toBeFocused();
      else await expect(confirmation).toBeFocused();
      await confirmationInView(confirmation);
      await dockedConfirmationClearance(confirmation);
      const top=await confirmation.evaluate(el=>el.getBoundingClientRect().top);
      expect(top).toBeGreaterThanOrEqual(0); expect(top).toBeLessThan(height);
      stable(before, await boxes(fresh));
      if (capture && state === "S3") await page.screenshot({ path: info.outputPath("S3.png") });
      if (state === "S4") {
        await page.unroute("**/api/mix-workflow?*");
        await page.route("**/api/mix-workflow?*", route => route.fulfill({ json: { decisions: [] } }));
        await confirmation.getByRole("button", { name: "Retry", exact: true }).click();
        await expect(confirmation.getByRole("button", { name: "Save outcome", exact: true })).toBeEnabled();
        await expect(confirmation.getByRole("button", { name: "Record follow-up only" })).toHaveCount(0);
        stable(before, await boxes(fresh));
      }
    }
  });
});

test("both outcome confirmations stack in the action bar",async({page})=>{
  await page.setViewportSize({width:1440,height:900});
  await page.route("**/api/mix-workflow?*",route=>route.fulfill({json:{decisions:[{id:"synthetic-rule",name:"Visit result",choices:["Interested","Later"]}]}}));
  const review=await open(page);
  const before=await boxes(review);
  await review.getByRole("button",{name:"Mark sent for Alex Morgan",exact:true}).click();
  await expect(review.getByRole("group",{name:"Record journey outcome"})).toBeVisible();
  await review.getByRole("button",{name:"Skip Beat",exact:true}).click();
  await expect(review.getByRole("group",{name:"Record journey outcome"})).toHaveCount(2);
  const groups=review.locator(".review-action-bar [data-outcome-choices]");
  await expect(groups).toHaveCount(2);
  // Read both boxes in one frame; revealing the second group can scroll the
  // page between two separate browser calls without changing their gap.
  expect(await groups.evaluateAll(elements => { const [a,b]=elements.map(el=>el.getBoundingClientRect()); return b.top-a.bottom; })).toBeGreaterThanOrEqual(7.5);
  stable(before,await boxes(review));
});

test("phone choices retain the opener when a touch does not focus it", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 240 });
  await page.route("**/api/mix-workflow?*", route => route.fulfill({ status: 503, json: {} }));
  const review = await open(page);
  const mark = review.getByRole("button", { name: "Mark sent for Alex Morgan", exact: true });
  await mark.scrollIntoViewIfNeeded();
  await page.evaluate(() => document.addEventListener("click", event => {
    const button = (event.target as Element).closest<HTMLButtonElement>('button[aria-label^="Mark sent"]');
    button?.blur();
  }, true));
  await mark.click();
  await expect(review.getByRole("group", { name: "Record journey outcome" })).toBeVisible();
  await expect.poll(() => mark.evaluate(button => {
    const panel = button.closest(".sheet-panel")!, header = panel.querySelector(".sheet-header")!;
    const ceiling = getComputedStyle(header).position === "sticky" ? header.getBoundingClientRect().bottom : panel.getBoundingClientRect().top;
    return button.getBoundingClientRect().top >= ceiling;
  })).toBe(true);
  await expect(mark).toBeInViewport({ ratio: 1 });
});

test("a tall docked confirmation reveals its top at 200% text", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 481 });
  await page.route("**/api/mix-workflow?*", route => route.fulfill({ json: { decisions: Array.from({ length: 12 }, (_, index) => ({ id: `synthetic-${index}`, name: `Visit result ${index + 1}`, choices: ["Interested", "Later"] })) } }));
  const review = await open(page);
  await review.getByRole("button", { name: "Skip Beat", exact: true }).click();
  const group = review.getByRole("group", { name: "Record journey outcome" });
  await expect(group.getByRole("combobox")).toHaveCount(12);
  await expect(group).toBeFocused();
  expect((await group.boundingBox())!.height).toBeGreaterThan(481);
  await confirmationInView(group);
});

test("a ready Skip Beat records only Skipped", async ({ page }) => {
  await page.route("**/api/mix-workflow?*", route => route.fulfill({ json: { decisions: [] } }));
  const review = await open(page);
  await expect.poll(async () => page.evaluate(() => performance.getEntriesByType("resource").some(entry => entry.name.includes("/api/mix-workflow?")))).toBe(true);
  await review.getByRole("button", { name: "Skip Beat", exact: true }).click();
  await expect.poll(async () => (await prisma.jump.findUniqueOrThrow({ where: { id: jumpId } })).status).toBe("SKIPPED");
  const saved = await prisma.jump.findUniqueOrThrow({ where: { id: jumpId }, include: { attempts: true, automatedDelivery: true } });
  expect(saved.attempts).toHaveLength(0);
  expect(saved.automatedDelivery).toBeNull();
  await expect(page.getByRole("group", { name: "Record journey outcome" })).toHaveCount(0);
});

test.describe('confirmation reveal regressions', () => {
  test.beforeAll(async () => {
    // The preceding outcome test completes its follow-up. Give these additive
    // geometry cases their own pending follow-up when the whole spec runs.
    const source = await prisma.jump.findUniqueOrThrow({ where: { id: jumpId } });
    await prisma.jump.create({ data: {
      workspaceId, contactId, mixId: source.mixId, mixStepId: source.mixStepId,
      stepVersionId: source.stepVersionId, scheduledAt: new Date('2026-01-01T12:00:00Z'),
      reason: 'Check in', uniquenessKey: randomUUID(),
      templateSnapshot: { channel: 'SMS', body: 'Hi Alex, shall we catch up?' },
      renderedSnapshot: { body: 'Hi Alex, shall we catch up?' },
    } });
  });

// These cases intentionally inspect natural geometry before Playwright can
// scroll a confirmation control into view on the test's behalf.
async function confirmationSnapshot(review: Locator) {
  return review.evaluate(dialog => {
    const group = dialog.querySelector<HTMLElement>('[data-outcome-choices]');
    const header = document.querySelector<HTMLElement>('.mobile-app-header');
    const nav = document.querySelector<HTMLElement>('.mobile-nav');
    const ceiling = header?.checkVisibility() ? Math.max(0, header.getBoundingClientRect().bottom) : 0;
    const floor = nav?.checkVisibility() ? Math.min(innerHeight, nav.getBoundingClientRect().top) : innerHeight;
    const hit = (element: Element) => {
      const r = element.getBoundingClientRect();
      return [[r.left + 1, r.top + r.height / 2], [r.right - 1, r.top + r.height / 2],
        [r.left + r.width / 2, r.top + 1], [r.left + r.width / 2, r.bottom - 1]]
        .every(([x, y]) => element.contains(document.elementFromPoint(x, y)));
    };
    const close = dialog.querySelector<HTMLElement>(':scope > .sheet-panel > .sheet-header > button')!;
    const closeRect = close.getBoundingClientRect();
    const rect = group?.getBoundingClientRect();
    const actions = group ? Array.from(group.querySelectorAll<HTMLButtonElement>('.review-outcome-confirm-actions button')).map(button => ({
      name: button.textContent, rect: button.getBoundingClientRect().toJSON(), hit: hit(button), disabled: button.disabled,
    })) : [];
    return { scroll: scrollY, activationScroll: (window as unknown as { confirmationActivationScroll?: number }).confirmationActivationScroll ?? scrollY,
      ceiling, floor, viewport: innerHeight, nav: Boolean(nav?.checkVisibility()),
      header: header?.getBoundingClientRect().toJSON(), close: closeRect.toJSON(), closeHit: hit(close),
      group: rect?.toJSON(), bottomClearance: rect ? floor - rect.bottom : null,
      visibleHeight: rect ? Math.min(rect.bottom, floor) - Math.max(rect.top, ceiling) : null,
      fontSize: getComputedStyle(document.documentElement).fontSize, actions };
  });
}

const fallbackProfiles = [
  { width: 901, height: 900, scale: 100, hideNav: false },
  { width: 1199, height: 900, scale: 100, hideNav: false },
  { width: 901, height: 900, scale: 200, hideNav: false },
  { width: 1199, height: 900, scale: 200, hideNav: false },
  { width: 900, height: 900, scale: 100, hideNav: true },
];
const visibleNavigationProfiles = [768, 834, 900].flatMap(width => [100, 200].map(scale => ({
  width, height: width === 768 ? 1024 : width === 834 ? 1147 : 900, scale, hideNav: false,
})));
for (const theme of ['light', 'dark'] as const) {
  for (const [kind, profiles] of [['viewport fallback', fallbackProfiles], ['visible navigation long name', visibleNavigationProfiles]] as const) {
    for (const { width, height, scale, hideNav } of profiles) test(`Skip Beat natural clearance ${kind} ${theme} ${scale}% ${width}x${height}${hideNav ? ' hidden nav' : ''}`, async ({ page }, info) => {
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
      await page.addInitScript(theme => localStorage.setItem('jitm-appearance', theme), theme);
      if (hideNav) await page.addInitScript(() => {
        document.addEventListener('DOMContentLoaded', () => {
          const style = document.createElement('style');
          style.textContent = '.mobile-nav { display: none !important; }';
          document.head.append(style);
        });
      });
      for (const state of ['S1', 'S3', 'S4'] as const) {
        await page.unroute('**/api/mix-workflow?*');
        let release!: () => void;
        const pending = new Promise<void>(resolve => { release = resolve; });
        const requests: Promise<void>[] = [];
        await page.route('**/api/mix-workflow?*', route => {
          const request = (async () => {
            if (state === 'S1') await pending;
            await route.fulfill(state === 'S4' ? { status: 503, json: {} } : { json: {
              decisions: [{ id: 'synthetic-rule', name: 'Visit result', choices: ['Interested', 'Later'] }],
            } });
          })();
          requests.push(request);
          return request;
        });
        try {
          const review = await open(page);
          const skip = review.getByRole('button', { name: 'Skip Beat', exact: true });
          const before = await confirmationSnapshot(review);
          expect(before.fontSize).toBe(`${scale * 16 / 100}px`);
          expect(before.nav).toBe(kind === 'visible navigation long name');
          expect(await review.evaluate(dialog => dialog.matches(':modal'))).toBe(false);
          await skip.evaluate(button => button.addEventListener('pointerdown', () => {
            Object.assign(window, { confirmationActivationScroll: scrollY });
          }, { once: true }));
          await skip.click();
          const group = review.getByRole('group', { name: 'Record journey outcome' });
          if (state === 'S3') await expect(group.getByRole('combobox')).toBeVisible();
          if (state === 'S4') await expect(group.getByRole('button', { name: 'Retry', exact: true })).toBeVisible();
          await expect(group).toBeFocused();
          await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
          const after = await confirmationSnapshot(review);
          await info.attach(`${state}-natural-geometry`, { body: JSON.stringify({ before, after }), contentType: 'application/json' });
          await page.screenshot({ path: info.outputPath(`${state}-natural.png`) });
          expect.soft(after.bottomClearance, `${state}: full confirmation clears nav or viewport`).toBeGreaterThanOrEqual(0);
          expect.soft(after.visibleHeight, `${state}: at least 24 visible CSS px`).toBeGreaterThanOrEqual(24);
          expect.soft(after.group!.top, `${state}: confirmation clears header`).toBeGreaterThanOrEqual(after.ceiling);
          for (const action of after.actions) expect.soft(action.hit, `${state}: ${action.name} hit before auto-scroll`).toBe(true);
          // If the confirmation and Close fit together, revealing it must not
          // sacrifice an initially accessible Close to unnecessary movement.
          const fitsWithClose = after.group!.bottom - after.close.top <= after.floor - after.ceiling;
          if (before.closeHit && fitsWithClose) expect.soft(after.closeHit, `${state}: preserve accessible Close when both fit`).toBe(true);
          if (before.header && before.header.bottom > 0) expect.soft(after.header!.bottom, `${state}: preserve visible app header`).toBeGreaterThan(0);
          // The established reveal gap is 8px, with at most one pixel of
          // rounding. Exclude the driver's scroll to reach the opener.
          const moved = after.scroll - after.activationScroll;
          if (moved > 0) expect.soft(after.bottomClearance, `${state}: minimum downward scroll`).toBeLessThanOrEqual(9);
          const cancel = after.actions.find(action => action.name === 'Cancel')!;
          if (cancel.hit) {
            const { x, y, width: w, height: h } = cancel.rect;
            if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await page.touchscreen.tap(x + w / 2, y + h / 2);
            else await page.mouse.click(x + w / 2, y + h / 2);
            await expect(group).toHaveCount(0);
            await expect(skip).toBeFocused();
            const beforeKeyboard = await confirmationSnapshot(review);
            await page.keyboard.press('Enter');
            await expect(group).toBeFocused();
            await expect(group.getByRole('button', { name: 'Cancel', exact: true })).toHaveCount(1);
            await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
            const keyboard = await confirmationSnapshot(review);
            await info.attach(`${state}-keyboard-geometry`, { body: JSON.stringify({ before: beforeKeyboard, after: keyboard }), contentType: 'application/json' });
            expect.soft(keyboard.bottomClearance, `${state}: keyboard reopen bottom clearance`).toBeGreaterThanOrEqual(0);
            if (keyboard.scroll > beforeKeyboard.scroll) expect.soft(keyboard.bottomClearance, `${state}: minimum keyboard reveal`).toBeLessThanOrEqual(9);
            if (state === 'S3') {
              await group.getByRole('combobox').selectOption('Later');
              expect(await page.evaluate(() => scrollY), 'Changing a choice does not restart confirmation reveal').toBe(keyboard.scroll);
            }
          }
        } finally { release(); await Promise.all(requests); }
      }
    });
  }
}

test('Skip Beat protects an initially visible Close at the viewport limit 100% 1199x874', async ({ page }, info) => {
  await page.setViewportSize({ width: 1199, height: 874 });
  await page.route('**/api/mix-workflow?*', route => route.fulfill({ json: {
    decisions: [{ id: 'synthetic-rule', name: 'Visit result', choices: ['Interested', 'Later'] }],
  } }));
  const review = await open(page);
  const before = await confirmationSnapshot(review);
  expect(before.closeHit).toBe(true);
  await review.getByRole('button', { name: 'Skip Beat', exact: true }).click();
  const group = review.getByRole('group', { name: 'Record journey outcome' });
  await expect(group.getByRole('combobox')).toBeVisible();
  await expect(group).toBeFocused();
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  const after = await confirmationSnapshot(review);
  await info.attach('protected-close', { body: JSON.stringify({ before, after }), contentType: 'application/json' });
  expect.soft(after.bottomClearance).toBeGreaterThanOrEqual(0);
  expect.soft(after.close.top).toBeGreaterThanOrEqual(after.ceiling);
  expect.soft(after.closeHit).toBe(true);
  for (const action of after.actions) expect.soft(action.hit).toBe(true);
});

test('Skip Beat retains clearance as loading becomes ready without taking Cancel focus 100% 901x900', async ({ page }, info) => {
  await page.setViewportSize({ width: 901, height: 900 });
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  const requests: Promise<void>[] = [];
  await page.route('**/api/mix-workflow?*', route => {
    const request = pending.then(() => route.fulfill({ json: {
      decisions: [{ id: 'synthetic-rule', name: 'Visit result', choices: ['Interested', 'Later'] }],
    } }));
    requests.push(request);
    return request;
  });
  try {
    const review = await open(page);
    await review.getByRole('button', { name: 'Skip Beat', exact: true }).click();
    const group = review.getByRole('group', { name: 'Record journey outcome' });
    await expect(group).toBeFocused();
    const cancel = group.getByRole('button', { name: 'Cancel', exact: true });
    await cancel.evaluate(button => (button as HTMLElement).focus({ preventScroll: true }));
    const before = await confirmationSnapshot(review);
    release();
    await expect(group.getByRole('combobox')).toBeVisible();
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    const after = await confirmationSnapshot(review);
    await info.attach('loading-ready-geometry', { body: JSON.stringify({ before, after }), contentType: 'application/json' });
    expect.soft(after.bottomClearance).toBeGreaterThanOrEqual(0);
    for (const action of after.actions) expect.soft(action.hit).toBe(true);
    await expect(cancel).toBeFocused();
  } finally { release(); await Promise.all(requests); }
});
});

test.describe('confirmation shrink Close recovery', () => {
  // Runner tracing covers custom contexts, but its worker-scoped trace option
  // cannot change inside a describe. Trace this context explicitly on every
  // attempt, leaving the file's other suites and the context fixture unchanged.

  type DiagnosticWindow = Window & typeof globalThis & {
    closeRecoveryDiagnostic: {
      timeOrigin: number;
      fontsReadyAt: number | null;
      events: Record<string, unknown>[];
    };
  };
  test.beforeEach(async ({ page, context }) => {
    await context.tracing.start({ screenshots: true, snapshots: true, sources: true });
    await page.addInitScript(() => {
      const diagnostic = (window as DiagnosticWindow).closeRecoveryDiagnostic = {
        timeOrigin: performance.timeOrigin, fontsReadyAt: null as number | null,
        events: [] as Record<string, unknown>[],
      };
      const target = (value: EventTarget | null) => value instanceof Element ? {
        tag: value.tagName, id: value.id, classes: value.getAttribute('class'),
        role: value.getAttribute('role'), label: value.getAttribute('aria-label'),
      } : { tag: value === document ? '#document' : value === window ? '#window' : null };
      // No layout reads, preventDefault, font waits or app callbacks in listeners.
      // now and eventTime are milliseconds on this document's monotonic timeline.
      for (const type of ['scroll', 'wheel', 'pointerdown', 'pointerup', 'pointercancel', 'touchstart', 'touchend', 'touchcancel', 'click']) {
        document.addEventListener(type, event => {
          diagnostic.events.push({
            type, now: performance.now(), eventTime: event.timeStamp,
            target: target(event.target), path: event.composedPath().slice(0, 5).map(target),
            scrollX, scrollY, fontsStatus: document.fonts.status,
            ...('clientX' in event ? { clientX: event.clientX, clientY: (event as MouseEvent).clientY } : {}),
            ...('pointerType' in event ? { pointerType: event.pointerType } : {}),
            ...(event instanceof WheelEvent ? { deltaX: event.deltaX, deltaY: event.deltaY, deltaMode: event.deltaMode } : {}),
            ...(event instanceof TouchEvent ? { touches: Array.from(event.changedTouches, touch => ({
              clientX: touch.clientX, clientY: touch.clientY, target: target(touch.target),
            })) } : {}),
          });
        }, { capture: true, passive: true });
      }
      void document.fonts.ready.then(() => {
        diagnostic.fontsReadyAt = performance.now();
        diagnostic.events.push({ type: 'fonts-ready', now: diagnostic.fontsReadyAt, fontsStatus: document.fonts.status });
      });
      for (const type of ['loading', 'loadingdone', 'loadingerror']) document.fonts.addEventListener(type, () => {
        diagnostic.events.push({ type: `fonts-${type}`, now: performance.now(), fontsStatus: document.fonts.status });
      });
    });
  });
  test.afterEach(async ({ page, context }, info) => {
    let observation: unknown;
    try {
      observation = await page.evaluate(() => ({
        ...((window as DiagnosticWindow).closeRecoveryDiagnostic),
        collectedAt: performance.now(), fontsStatus: document.fonts.status,
      }));
    } catch (error) {
      observation = { collectionError: String(error) };
    }
    try {
      await info.attach('close-recovery-page-events', { body: JSON.stringify(observation), contentType: 'application/json' });
    } finally {
      const path = info.outputPath('close-recovery-trace.zip');
      await context.tracing.stop({ path });
      await info.attach('trace', { path, contentType: 'application/zip' });
    }
  });

  async function settle(page: Page) {
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  }

  async function snapshot(review: Locator) {
    return review.evaluate(dialog => {
      const header = document.querySelector<HTMLElement>('.mobile-app-header');
      const nav = document.querySelector<HTMLElement>('.mobile-nav');
      const ceiling = header?.checkVisibility() ? Math.max(0, header.getBoundingClientRect().bottom) : 0;
      const floor = nav?.checkVisibility() ? Math.min(innerHeight, nav.getBoundingClientRect().top) : innerHeight;
      const hit = (el: Element) => {
        const r = el.getBoundingClientRect();
        return [[r.left + r.width / 2, r.top + r.height / 2], [r.left + 1, r.top + r.height / 2],
          [r.right - 1, r.top + r.height / 2], [r.left + r.width / 2, r.top + 1], [r.left + r.width / 2, r.bottom - 1]]
          .every(([x, y]) => el.contains(document.elementFromPoint(x, y)));
      };
      const close = dialog.querySelector<HTMLElement>(':scope > .sheet-panel > .sheet-header > button')!;
      const skip = dialog.querySelector<HTMLElement>('button[aria-label="Skip Beat"]')!;
      const group = dialog.querySelector<HTMLElement>('[data-outcome-choices]');
      return { measuredAt: performance.now(), fontsStatus: document.fonts.status,
        fontsReadyAt: (window as DiagnosticWindow).closeRecoveryDiagnostic?.fontsReadyAt,
        scroll: scrollY, ceiling, floor, close: close.getBoundingClientRect().toJSON(), closeHit: hit(close),
        skip: skip.getBoundingClientRect().toJSON(), skipHit: hit(skip), group: group?.getBoundingClientRect().toJSON(),
        header: header?.getBoundingClientRect().toJSON(),
        actions: group ? Array.from(group.querySelectorAll<HTMLButtonElement>('.review-outcome-confirm-actions button')).map(el => ({
          name: el.textContent, rect: el.getBoundingClientRect().toJSON(), hit: hit(el),
        })) : [] };
    });
  }

  const profiles = [
    { width: 900, height: 900, name: 'normal hidden nav', displayName: 'Alex Morgan', hideNav: true },
    { width: 900, height: 900, name: 'cannot fit', displayName: 'Alex Morgan', hideNav: false },
    { width: 901, height: 900, name: 'normal', displayName: 'Alex Morgan', hideNav: false },
    { width: 768, height: 1024, name: 'long70', displayName: 'Alexanderson Montgomery-Worthington Northfield Resident Services Group', hideNav: false },
    { width: 768, height: 1024, name: 'author35', displayName: 'Alexanderson Montgomery-Worthington', hideNav: false },
  ];
  for (const profile of profiles) for (const theme of ['light', 'dark'] as const) for (const input of profile.width === 901 ? ['pointer'] : ['pointer', 'touch']) {
    for (const mode of profile.name === 'cannot fit' ? ['cannot fit'] : profile.name === 'author35' ? ['plain', 'late', 'user scroll', 'user scroll return', 'initially hidden', 'viewport return'] : ['plain']) {
    test(`Skip Beat S1-to-S2 restores Close ${theme} 100% ${profile.width}x${profile.height} ${profile.name} ${input} ${mode}`, async ({ page }, info) => {
      await prisma.contact.update({ where: { id: contactId }, data: { displayName: profile.displayName } });
      await page.setViewportSize({ width: profile.width, height: profile.height });
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
      await page.addInitScript(theme => localStorage.setItem('jitm-appearance', theme), theme);
      if (profile.hideNav) await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
        const style = document.createElement('style');
        style.textContent = '.mobile-nav { display: none !important; }';
        document.head.append(style);
      }));
      let release!: () => void;
      const pending = new Promise<void>(resolve => { release = resolve; });
      const requests: Promise<void>[] = [];
      await page.route('**/api/mix-workflow?*', route => {
        const request = pending.then(() => route.fulfill({ json: { decisions: [] } }));
        requests.push(request);
        return request;
      });
      const diagnostic: {
        stage: string;
        opened?: Awaited<ReturnType<typeof snapshot>>;
        before?: Awaited<ReturnType<typeof snapshot>>;
        preInput?: unknown;
      } = { stage: 'raw-input-not-run: opening' };
      try {
        const review = await open(page);
        const opened = await snapshot(review);
        diagnostic.opened = opened;
        diagnostic.stage = 'raw-input-not-run: initial scroll and frames';
        const delta = Math.max(0, Math.ceil(opened.skip.bottom - opened.floor + 8));
        if (delta) {
          await page.mouse.wheel(0, delta);
          await expect.poll(async () => (await snapshot(review)).skipHit).toBe(true);
        }
        await settle(page);
        if (mode === 'initially hidden') {
          await page.mouse.wheel(0, 100);
          await expect.poll(async () => (await snapshot(review)).close.top).toBeLessThan(opened.ceiling);
          await settle(page);
        }
        const before = await snapshot(review);
        diagnostic.before = before;
        diagnostic.stage = 'raw-input-not-run: pre-input assertions';
        if (mode !== 'initially hidden') {
          expect(before.close.top).toBeGreaterThanOrEqual(before.ceiling);
          expect(before.closeHit).toBe(true);
        }
        const { x, y, width, height } = before.skip;
        // This extra protocol round trip and hit test can shift input scheduling.
        // Use the original measured point; do not remeasure or wait for fonts here.
        diagnostic.preInput = await page.evaluate(({ x, y }) => {
          const hit = document.elementFromPoint(x, y);
          return { now: performance.now(), x, y, scrollX, scrollY, fontsStatus: document.fonts.status,
            fontsReadyAt: (window as DiagnosticWindow).closeRecoveryDiagnostic?.fontsReadyAt,
            target: hit ? { tag: hit.tagName, id: hit.id, classes: hit.getAttribute('class'),
              role: hit.getAttribute('role'), label: hit.getAttribute('aria-label'),
              skipAncestor: Boolean(hit.closest('button[aria-label="Skip Beat"]')) } : null };
        }, { x: x + width / 2, y: y + height / 2 });
        diagnostic.stage = 'raw-input-requested';
        if (input === 'touch') await page.touchscreen.tap(x + width / 2, y + height / 2);
        else await page.mouse.click(x + width / 2, y + height / 2);
        diagnostic.stage = 'raw-input-returned: outcome assertions';
        const group = review.getByRole('group', { name: 'Record journey outcome' });
        await expect(group).toBeFocused();
        await expect(group.getByRole('status')).toContainText('Checking the next step');
        await settle(page);
        const loading = await snapshot(review);
        expect(loading.floor - loading.group!.bottom).toBeGreaterThanOrEqual(0);
        expect(loading.group!.top - loading.ceiling).toBeGreaterThanOrEqual(8);
        for (const action of loading.actions) expect(action.hit).toBe(true);
        if (mode === 'late') await page.waitForTimeout(1100); // A slow response must retain eligibility.
        if (mode.startsWith('user scroll')) {
          await page.mouse.wheel(0, 20);
          await expect.poll(() => page.evaluate(() => scrollY)).toBe(loading.scroll + 20);
          if (mode === 'user scroll return') {
            await page.mouse.wheel(0, -20);
            await expect.poll(() => page.evaluate(() => scrollY)).toBe(loading.scroll);
          }
          await settle(page);
        }
        if (mode === 'viewport return') {
          await page.setViewportSize({ width: profile.width, height: profile.height + 1 });
          await settle(page);
          await page.setViewportSize({ width: profile.width, height: profile.height });
          await settle(page);
        }
        const transition = await snapshot(review);
        release();
        await expect(group.getByRole('status')).toHaveCount(0);
        await settle(page);
        const ready = await snapshot(review);
        await info.attach('S1-to-S2-geometry', { body: JSON.stringify({ before, loading, transition, ready }), contentType: 'application/json' });
        await page.screenshot({ path: info.outputPath('S2.png') });
        expect(ready.group!.height).toBeLessThan(loading.group!.height);
        if (mode === 'cannot fit') expect(ready.group!.bottom - ready.close.top).toBeGreaterThan(ready.floor - ready.ceiling);
        else expect(ready.group!.bottom - ready.close.top).toBeLessThanOrEqual(ready.floor - ready.ceiling);
        const preserveScroll = mode.startsWith('user scroll') || ['initially hidden', 'cannot fit', 'viewport return'].includes(mode);
        if (preserveScroll) expect(ready.scroll, 'Respect owner scrolling and an initially hidden Close').toBe(transition.scroll);
        else {
          expect.soft(ready.close.top, 'Initially accessible Close is fully clear after shrink').toBeGreaterThanOrEqual(ready.ceiling);
          expect.soft(ready.closeHit, 'Direct five-point Close hit without driver auto-scroll').toBe(true);
          expect(loading.scroll - ready.scroll, 'Only the minimum upward correction to restore Close').toBeCloseTo(Math.max(0, Math.ceil(loading.ceiling - loading.close.top)), 0);
        }
        expect(ready.floor - ready.group!.bottom, 'Full confirmation and its 6px focus ring clear the floor').toBeGreaterThanOrEqual(6);
        expect(ready.group!.top - ready.ceiling).toBeGreaterThanOrEqual(8);
        await expect(group).toBeFocused();
        for (const action of ready.actions) expect(action.hit).toBe(true);
        if (before.header && before.header.bottom > 0) expect(ready.header!.bottom).toBe(before.header.bottom);
        if (preserveScroll) {
          // Close remains reachable by intentional scrolling, without changing
          // the earlier natural-state measurement or using locator auto-scroll.
          await page.mouse.wheel(0, -Math.ceil(ready.ceiling + 8 - ready.close.top));
          await expect.poll(async () => (await snapshot(review)).closeHit).toBe(true);
        }
        const close = (await snapshot(review)).close;
        if (input === 'touch') await page.touchscreen.tap(close.x + close.width / 2, close.y + close.height / 2);
        else await page.mouse.click(close.x + close.width / 2, close.y + close.height / 2);
        await expect(review).toHaveCount(0);
      } finally {
        try {
          await info.attach('close-recovery-input', { body: JSON.stringify({ input, mode, ...diagnostic }), contentType: 'application/json' });
        } finally { release(); await Promise.all(requests); }
      }
    });
    }
  }
  for (const theme of ['light', 'dark'] as const) for (const state of ['small shrink', 'no shrink', 'already fits'] as const) {
    const scale = state === 'small shrink' ? 200 : 100;
    const width = state === 'small shrink' ? 901 : 1199;
    test(`Skip Beat preserves other resize paths ${theme} ${scale}% ${width}x900 ${state}`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
      await page.addInitScript(theme => localStorage.setItem('jitm-appearance', theme), theme);
      let release!: () => void;
      const pending = new Promise<void>(resolve => { release = resolve; });
      const requests: Promise<void>[] = [];
      await page.route('**/api/mix-workflow?*', route => {
        const request = pending.then(() => route.fulfill(state === 'no shrink' ? { status: 503, json: {} } : { json: {
          decisions: state === 'small shrink' ? [{ id: 'synthetic-rule', name: 'Visit result', choices: ['Interested', 'Later'] }] : [],
        } }));
        requests.push(request);
        return request;
      });
      try {
        const review = await open(page);
        if (state === 'already fits') {
          const opened = await snapshot(review);
          const delta = Math.max(0, Math.ceil(opened.skip.bottom - opened.floor + 8));
          if (delta) await page.mouse.wheel(0, delta);
          await expect.poll(async () => (await snapshot(review)).skipHit).toBe(true);
          await settle(page);
          const origin = await snapshot(review);
          expect(origin.closeHit).toBe(true);
          await page.mouse.click(origin.skip.x + origin.skip.width / 2, origin.skip.y + origin.skip.height / 2);
        } else await review.getByRole('button', { name: 'Skip Beat', exact: true }).click();
        const group = review.getByRole('group', { name: 'Record journey outcome' });
        await expect(group).toBeFocused();
        await settle(page);
        // Keyboard modality makes the retained focus ring measurable; focusing
        // with preventScroll keeps this probe independent of driver scrolling.
        await page.keyboard.press('Shift');
        const cancel = group.getByRole('button', { name: 'Cancel', exact: true });
        await cancel.evaluate(el => (el as HTMLElement).focus({ preventScroll: true }));
        const before = await snapshot(review);
        release();
        if (state === 'no shrink') await expect(group.getByRole('button', { name: 'Retry', exact: true })).toBeVisible();
        else await expect(group.getByRole('status')).toHaveCount(0);
        await settle(page);
        const after = await snapshot(review);
        await info.attach('other-resize-geometry', { body: JSON.stringify({ before, after }), contentType: 'application/json' });
        await page.screenshot({ path: info.outputPath('other-resize.png') });
        expect(after.scroll).toBe(before.scroll);
        expect(after.floor - after.group!.bottom).toBeGreaterThanOrEqual(6);
        expect(after.group!.top - after.ceiling).toBeGreaterThanOrEqual(8);
        await expect(cancel).toBeFocused();
        for (const action of after.actions) expect(action.hit).toBe(true);
        if (state === 'no shrink') expect(after.group!.height).toBe(before.group!.height);
        else expect(after.group!.height).toBeLessThan(before.group!.height);
        if (state === 'small shrink') {
          expect(after.group!.bottom - after.close.top).toBeGreaterThan(after.floor - after.ceiling);
          const oldCancel = before.actions.find(action => action.name === 'Cancel')!.rect;
          const newCancel = after.actions.find(action => action.name === 'Cancel')!.rect;
          expect(Math.abs(newCancel.y - oldCancel.y), 'UIR1835-02 must not worsen').toBeLessThanOrEqual(163.5);
          // The oversized case retains a keyboard route back to Close.
          const close = review.locator(':scope > .sheet-panel > .sheet-header > button');
          for (let i = 0; i < 30 && !await close.evaluate(el => el === document.activeElement); i++) await page.keyboard.press('Shift+Tab');
          await expect(close).toBeFocused();
          expect((await snapshot(review)).closeHit).toBe(true);
        } else if (state === 'already fits') expect(after.closeHit).toBe(true);
      } finally { release(); await Promise.all(requests); }
    });
  }
});
