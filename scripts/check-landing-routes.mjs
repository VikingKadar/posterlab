// Run with the local test store on port 3282. Stop before choosing a photo.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";

const { chromium } = createRequire(path.resolve(".data/flow-qa/package.json"))("playwright-core");
const origin = "http://127.0.0.1:3282";
const folder = ".data/flow-qa/landing";
const offer = "custom-pet-portrait-two-pack";
const viewports = [{ width: 390, height: 664 }, { width: 320, height: 568 }];
const landings = [
  ["/custom-dog-portrait", "gallery", "The Gallery"],
  ["/custom-cat-portrait", "scandinavian", "The Scandinavian"],
  ["/styles/the-royal", "royal", "The Royal"],
  ["/styles/the-gallery"],
  ["/styles/the-scandinavian"],
];
const failures = [];
let titles = 0, clicks = 0, offers = 0;

async function snapshot(page, name) {
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => Promise.all(Array.from(document.images, img => img.decode())));
  await page.screenshot({ path: path.join(folder, name + ".png"), animations: "disabled" });
}

function checkDestination(url, style, withOffer) {
  assert.equal(url.origin, origin);
  assert.equal(url.pathname, "/create");
  assert.deepEqual(url.searchParams.getAll("style"), [style]);
  assert.deepEqual(url.searchParams.getAll("offer"), withOffer ? [offer] : []);
  assert(!url.searchParams.has("utm_campaign") && !url.href.includes("neutral_03"), url.href);
}

async function checkLanding(page, [slug, style, heading], index) {
  const width = page.viewportSize().width;
  const url = new URL(slug, origin);
  // The upper link starts from a clean search landing. Exercise the lower one with campaign data.
  const withOffer = index === 1;
  if (withOffer) url.search = new URLSearchParams({ offer, utm_campaign: "neutral_03" });
  const response = await page.goto(url.href, { waitUntil: "load" });
  assert.equal(response.status(), 200);
  assert.equal(new URL(page.url()).pathname, slug);
  if (!withOffer) {
    // Next can stream the document title into the body before hydration.
    const title = await page.title();
    assert.equal(await page.locator("title:not(svg title)").count(), 1);
    if (title.match(/posterlab/gi)?.length === 1) titles++;
    else failures.push(`${width} ${slug} title: ${title}`);
  }
  if (!style) return;

  const links = page.locator('main a[href^="/create"]');
  assert.equal(await links.count(), 2);
  const link = links.nth(index);
  // FunnelLink copies the offer after hydration. Wait for that on both links.
  if (withOffer) {
    await page.locator(`main a[href^="/create"][href*="offer=${offer}"]`).nth(1).waitFor();
  } else {
    await snapshot(page, `${width}-${style}-landing`);
  }
  const hrefs = await links.evaluateAll(nodes => nodes.map(node => node.href));
  const example = "/images/sample-" + style + ".webp";
  const checkPicture = async locator => {
    const src = await locator.getAttribute("src");
    const url = new URL(src, origin);
    assert.equal(url.searchParams.get("url") || url.pathname, example);
    await locator.evaluate(img => img.decode());
  };
  await checkPicture(page.locator("main figure img").first());
  const action = await links.first().boundingBox();
  assert(action && action.y >= 0 && action.y + action.height <= page.viewportSize().height,
    slug + " first action is below the fold");
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await link.click();
  await page.locator('fieldset:enabled input[name="style"]:checked').waitFor({ state: "attached" });
  await page.getByRole("button", { name: "Choose a photo", exact: true }).waitFor();
  await checkPicture(page.locator("main figure img").first());
  const details = page.locator("main details").filter({hasText:"Sizes and prices"});
  await details.locator("summary").click();
  assert(await details.locator("p").first().isVisible());
  const detailsText = await details.textContent();
  for (const price of ["$99", "$149", "$15 per order", "12 × 16 in"]) assert(detailsText.includes(price));
  if (!withOffer) await snapshot(page, `${width}-${style}-prices`);
  await details.locator("summary").click();
  await page.evaluate(() => scrollTo({top:0, behavior:"instant"}));
  if (!withOffer) await snapshot(page, `${width}-${style}-picker`);
  assert.equal(await page.locator('input[name="style"]:checked').inputValue(), style);
  assert.equal(await page.locator("main h1").innerText(), heading);
  for (const href of hrefs) checkDestination(new URL(href), style, withOffer);
  checkDestination(new URL(page.url()), style, withOffer);
  clicks++;
  if (withOffer) offers++;
}

await mkdir(folder, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.EDGE_PATH ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  headless: true, args: ["--disable-background-networking", "--no-first-run"],
});
try {
  for (const viewport of viewports) {
    const context = await browser.newContext({ viewport, hasTouch: true, isMobile: true, serviceWorkers: "block" });
    await context.route("**/*", route => {
      const url = new URL(route.request().url());
      const readPrivacy = url.pathname === "/api/privacy" && route.request().method() === "GET";
      if (url.origin === origin && (!url.pathname.startsWith("/api/") || readPrivacy)) return route.continue();
      failures.push("Blocked request to " + url.origin + url.pathname);
      return route.abort();
    });
    await context.routeWebSocket("**/*", socket => {
      if (new URL(socket.url()).origin === "ws://127.0.0.1:3282") socket.connectToServer();
      else {
        failures.push("Blocked external WebSocket");
        return socket.close();
      }
    });
    const page = await context.newPage();
    page.on("pageerror", error => failures.push(error.message));
    page.on("console", message => {
      if (message.type() === "error") failures.push(message.text().slice(0, 260));
    });
    for (const landing of landings) {
      for (const index of landing[1] ? [0, 1] : [0]) {
        try {
          await checkLanding(page, landing, index);
        } catch (error) {
          failures.push(`${viewport.width} ${landing[0]} link ${index + 1}: ${error.message}`);
        }
      }
    }
    await context.close();
  }
} finally {
  await browser.close();
}
console.log(`${titles}/10 titles, ${clicks}/12 clicks, ${offers}/6 offer + campaign clicks. Screenshots: ${folder}`);
assert.equal(failures.length, 0, failures.join("\n"));
