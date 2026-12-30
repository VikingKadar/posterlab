// Isolated QA dependencies in .data/flow-qa, never bundled into the application.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
const requireQA = createRequire(path.resolve(".data/flow-qa/package.json"));
const { chromium } = requireQA("playwright-core");
const axe = requireQA("axe-core");
const root = "http://127.0.0.1:3282";
const folder = ".data/flow-qa/results";
await mkdir(folder, {recursive:true});
const browser = await chromium.launch({
  executablePath: process.env.EDGE_PATH ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  headless: true, args: ["--disable-background-networking", "--no-first-run"]
});
const warnings = new Set(), outside = new Set(), checks = [];
async function snap(page, name, audit = true) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => !document.querySelector("button[type=submit]:disabled, fieldset:disabled input[name=style]") ||
    !!document.querySelector("input[required][type=checkbox]:not(:checked)"));
  await page.evaluate(() => Promise.all(Array.from(document.images, img => img.decode())));
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  assert(width <= page.viewportSize().width, name + " overflows at " + width);
  await page.screenshot({path:folder + "/" + name + ".png", animations:"disabled"});
  if (audit) {
    await page.addScriptTag({ content: axe.source });
    const violations = await page.evaluate(async () => (await window.axe.run(document,{
      runOnly: { type:"tag", values:["wcag2a","wcag2aa","wcag21a","wcag21aa"] }
    })).violations.map(v => ({id:v.id, nodes:v.nodes.map(n => n.target)})));
    if (violations.length) console.log(name, JSON.stringify(violations).slice(0,320));
    checks.push({name, width, violations});
  }
}
async function run(group, slug, style, viewport, goal) {
  const ctx = await browser.newContext({viewport, hasTouch:true, isMobile:true});
  await ctx.route("**/*",route => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:" || url.origin === root) return route.continue();
    outside.add(url.hostname);
    return route.abort();
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(75000);
  page.on("pageerror",err => warnings.add(err.name));
  let fetches = 0;
  page.on("request",r => {
    const pathname = new URL(r.url()).pathname;
    if (pathname.endsWith("/image") && pathname.startsWith("/api/previews/")) fetches++;
    if (pathname === "/api/tracking") warnings.add("tracking request");
  });
  try {
    await page.goto(root, {waitUntil:"domcontentloaded"});
    await page.getByText("Test store. No real orders.",{exact:true}).waitFor();
    await snap(page, group + "-home", group === "pets");
    if (group === "pets") {
      await page.getByRole("button",{name:"Your Privacy Choices"}).click();
      await page.getByRole("button",{name:"Reject optional"}).click();
      await page.locator("dialog").waitFor({state:"hidden"});
    }
    await page.locator("main a[href='/" + slug + "']").click();
    await page.locator("input[name='style']").first().waitFor({state:"attached"});
    assert.equal(await page.locator("input[name='style']").count(),5);
    await page.locator('label:has(input[value="' + style + '"])').click();
    assert.equal(await page.locator("input[name='style']:checked").inputValue(),style);
    await page.evaluate(() => scrollTo(0,0));
    await snap(page, group + "-style");
    if (group === "pets") {
      const file = page.locator("input[type='file']");
      await file.setInputFiles({name:"no.txt",mimeType:"text/plain",buffer:Buffer.from("unsupported")});
      await page.getByText(/couldn’t open that photo/i).waitFor();
      await file.setInputFiles("public/images/sample-gallery.webp");
    } else await page.getByText("Try an example instead").click();
    const okay = page.getByRole("button",{name:"Preview my portrait"});
    await okay.waitFor();
    assert(await okay.isDisabled());
    if (style === "C5") {
      await page.locator('input[name="memorialName"]').fill("Luna");
      await page.locator('input[name="memorialYears"]').fill("2010–2025");
    }
    await page.locator("input[type='checkbox'][required]").check();
    await snap(page,group+"-upload");
    await okay.click();
    await page.waitForURL(/\/preview\//);
    const img = page.locator("img[src^='/api/previews/']");
    await img.waitFor();
    await img.evaluate(i => i.decode());
    const pixels = await img.evaluate(i => [i.naturalWidth,i.naturalHeight]);
    assert.deepEqual(pixels, [600,800]);
    await page.evaluate(() => scrollTo(0,0));
    await snap(page,group+"-preview");
    await page.getByRole("button",{name:"Enlarge portrait"}).click();
    const enlarged = page.getByRole("dialog",{name:"Enlarged preview"});
    assert.equal(await enlarged.locator("canvas").evaluate(c => c.width),600);
    if (group === "memory") await snap(page,"memory-zoom");
    await page.keyboard.press("Escape");
    await enlarged.waitFor({state:"hidden"});
    const address = new URL(await img.getAttribute("src"),root);
    const other = await browser.newContext();
    const denied = await other.request.get(address.toString());
    assert.equal(denied.status(),404);
    await other.close();
    assert.match((await ctx.request.get(address.toString())).headers()["cache-control"],/no-store/);
    await page.locator('label:has(input[name="frame"][value="oak"])').click();
    await page.getByText("Compare sizes",{exact:true}).click();
    const widths = [];
    for (const w of [12,18,24]) {
      await page.locator('label:has(input[name="wall-size"][value="' + w + '"])').click();
      widths.push((await img.boundingBox()).width);
      if (w !== 12) assert.equal(await page.getByRole("button",{name:/Continue to checkout/}).count(),0);
      if (w === 24) {
        await page.evaluate(() => scrollTo(0,0));
        await snap(page,group+"-room",group === "pets");
      }
    }
    assert(widths[0] < widths[1] && widths[1] < widths[2]);
    assert.equal(fetches,1);
    await page.getByRole("button",{name:/Return to 12/}).click();
    if (goal === 164) await page.locator("input[name='pack'][value='two_pack']").check();
    if (goal !== 99) await page.locator("#digital-file").check();
    await page.getByRole("button",{name:"Continue to checkout · $" + goal}).click();
    const submit = page.getByRole("button",{name:"Place test order · $" + goal});
    await submit.waitFor();
    await snap(page,group+"-checkout",group==="pets");
    await submit.click();
    await page.getByRole("heading",{name:"Order confirmed"}).waitFor();
    await snap(page,group+"-receipt",group==="pets");
    console.log("OK",group,goal,viewport.width,widths.map(Math.round),"image requests",fetches);
  } catch(e) {
    console.error(group, "failed on",new URL(page.url()).pathname.split("/")[1],
      (await page.locator("body").innerText()).replace(/[a-f0-9]{20,}/g,"...").slice(0,400));
    await page.screenshot({path:folder + "/" + group + "-failed.png"}).catch(()=>{});
    throw e;
  } finally { await ctx.close(); }
}
try {
  if (!process.argv.includes("--memorial-only")) {
    await run("pets","for-pets","royal",{width:390,height:664},164);
    await run("men","for-men","M1",{width:320,height:568},114);
  }
  await run("memory","pet-memorial-portrait","C5",{width:390,height:664},99);
  const desktop = await browser.newPage({viewport:{width:1280,height:850}});
  await desktop.goto(root + "/for-men");
  await snap(desktop,"desktop");
  const report = process.argv.includes("--memorial-only") ? "/memorial-checks.json" : "/checks.json";
  await writeFile(folder + report,JSON.stringify({checks,warnings:[...warnings],outside:[...outside]},null,2));
  assert.equal(outside.size,0,"unexpected external hosts");
  assert.equal(warnings.size,0,"page errors or tracking calls");
  assert.equal(checks.filter(c => c.violations.length).length,0,"axe violations");
  console.log(checks.length,"axe checks passed. No external hosts or tracking calls in the mobile tests.");
} finally {
  await browser.close();
}
