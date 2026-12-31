// Use the same isolated Playwright setup as check-storefront.mjs. Only local test images.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const { chromium } = createRequire(path.resolve(".data/flow-qa/package.json"))("playwright-core");
const origin = "http://127.0.0.1:3282";
const before = process.argv.includes("--before");
const folder = ".data/flow-qa/" + (before ? "before" : "after");
await mkdir(folder, {recursive:true});
const browser = await chromium.launch({
  executablePath: process.env.EDGE_PATH ?? "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  headless: true, args: ["--disable-background-networking", "--no-first-run"]
});
const results = [], warnings = [];
const collections = {
  "for-pets": ["gallery", "royal", "scandinavian", "D4", "D5"],
  "for-men": ["M1", "M2", "M3", "M4", "M5"],
  "pet-memorial-portrait": ["C1", "C2", "C3", "C4", "C5"]
};

async function measure(button) {
  return button.evaluate(el => {
    const {top, bottom, left, right, height} = el.getBoundingClientRect();
    const fits = top >= 0 && bottom <= innerHeight && left >= 0 && right <= innerWidth &&
      height >= 44 && document.documentElement.scrollWidth <= innerWidth &&
      [left + 6, (left + right) / 2, right - 6].every(x =>
        [top + 5, bottom - 5].every(y => el.contains(document.elementFromPoint(x,y))));
    return { top:Math.floor(top), bottom:Math.ceil(bottom), fits };
  });
}
// Exercise the real picker, but intercept both attempts before a job can be created.
async function retry(page, row) {
  const permission = page.locator("input[type=checkbox][required]");
  const next = page.getByRole("button",{name:"Preview my portrait"});
  const photo = page.getByAltText("Selected photo",{exact:true});
  const alert = page.locator("main [role=alert]");
  const path = origin + "/api/previews";
  const attempts = [];
  await page.route(path, route => {
    const body = route.request().postDataBuffer();
    attempts.push(body);
    if (attempts.length === 1) return route.abort("internetdisconnected");
    return route.fulfill({ status:503, json:{error:"Test retry received."} });
  });
  assert.equal(await page.locator("[name=memorialName]").count(),0);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button",{name:"Choose a photo"}).click();
  await (await chooser).setFiles("public/images/sample-gallery.webp");
  await photo.waitFor();
  const thumbnail = await photo.getAttribute("src");
  assert(thumbnail?.startsWith("blob:"));
  await page.waitForFunction(() => document.querySelector("button[type=submit]").getBoundingClientRect().bottom <= innerHeight);
  row.previewFits = (await measure(next)).fits;
  assert(row.previewFits && await next.isDisabled(),row.id + " permission or placement");
  await permission.check();
  const name = page.locator("[name=memorialName]"), years = page.locator("[name=memorialYears]");
  if (row.id === "C5") {
    await name.fill("Luna<>");
    await years.fill("2025-2010");
    for (const [field, correction, pattern] of [[name,"Luna",/26 letters/],[years,"2010-2025",/earlier year/]]) {
      await next.click();
      await alert.filter({hasText:pattern}).waitFor();
      await page.locator("input:focus[aria-invalid=true]").waitFor();
      assert(await field.evaluate(e => e === document.activeElement));
      if (field === years) await page.screenshot({path:folder + "/" + row.width + "-years.png"});
      assert.equal(attempts.length,0);
      await field.fill(correction);
      await alert.waitFor({state:"hidden"});
    }
    const replacement = page.waitForEvent("filechooser");
    await page.getByRole("button",{name:"Change",exact:true}).click();
    await (await replacement).setFiles({name:"broken.png",mimeType:"image/png",buffer:Buffer.from("not a photo")});
    await alert.filter({hasText:/previous photo/}).waitFor();
    assert.equal(await photo.getAttribute("src"),thumbnail);
    assert(!await permission.isChecked() && await next.isDisabled());
    await permission.check();
  }
  await next.click();
  await alert.filter({hasText:/Check your connection/}).waitFor();
  assert.equal(await photo.getAttribute("src"),thumbnail);
  assert(await permission.isChecked() && await next.isEnabled());
  if (row.id === "C5") {
    assert.equal(await name.inputValue(),"Luna");
    assert.equal(await years.inputValue(),"2010-2025");
    await page.screenshot({path:folder + "/" + row.width + "-retry.png"});
  }
  await next.click();
  await alert.filter({hasText:/Test retry received/}).waitFor();
  assert.equal(attempts.length,2);
  for (const body of attempts) {
    assert(body.includes('name="styleId"\r\n\r\n' + row.id + '\r\n'));
    assert(body.includes('name="photo"; filename="portrait.webp"'));
    assert(body.includes('name="permission"\r\n\r\nyes'));
    assert.equal(body.includes('name="adult"'),row.id.startsWith("M"));
    assert.equal(body.includes('name="memorialName"\r\n\r\nLuna'),row.id === "C5");
    assert.equal(body.includes('name="memorialYears"\r\n\r\n2010-2025'),row.id === "C5");
  }
  await page.unroute(path);
  if (row.id === "C5") {
    const change = page.waitForEvent("filechooser");
    await page.getByRole("button",{name:"Change",exact:true}).click();
    await (await change).setFiles("public/images/studio-grid.png");
    await page.waitForFunction(old => {
      const current = document.querySelector('img[alt="Selected photo"]');
      return current && current.src !== old && current.complete && current.naturalWidth;
    }, thumbnail);
    assert(!await permission.isChecked() && await next.isDisabled());
    assert.equal(await name.inputValue(),"Luna");
    assert.equal(await years.inputValue(),"2010-2025");
  }
  await page.getByRole("button",{name:"Remove",exact:true}).click();
  await page.getByRole("button",{name:"Choose a photo"}).waitFor();
  assert.equal(await photo.count(),0);
  row.retry = true;
}

async function run(viewport) {
  const page = await browser.newPage({viewport, hasTouch:true, isMobile:true});
  page.setDefaultTimeout(18000);
  page.on("pageerror", e => warnings.push(e.name));
  await page.route("**/*",route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || url.pathname === "/api/tracking" || url.pathname === "/api/previews") {
      warnings.push(url.hostname + url.pathname.split("/").slice(0,3).join("/"));
      return route.abort();
    }
    return route.continue();
  });
  const button = page.getByRole("button",{name:"Choose a photo"});
  for (const [slug, ids] of Object.entries(collections)) {
    await page.goto(origin + "/" + slug, {waitUntil:"domcontentloaded",timeout:45000});
    await page.getByText("Test store. No real orders.",{exact:true}).waitFor();
    await page.locator("fieldset:enabled input[name=style]").first().waitFor({state:"attached"});
    assert.equal(await page.locator("input[name=style]").count(),5);
    for (const id of ids) {
      await page.locator('label:has(input[name=style][value="' + id + '"])').click();
      assert.equal(await page.locator("input[name=style]:checked").inputValue(),id);
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(Array.from(document.images, img => img.decode()));
        scrollTo(0,0);
      });
      const row = {width:viewport.width, height:viewport.height, id, ...await measure(button)};
      results.push(row);
      if (["C5", "M1", "royal"].includes(id)) {
        await page.screenshot({path:folder + "/" + row.width + "-" + id + ".png",animations:"disabled"});
      }
      if (!before) await retry(page,row);
    }
  }
  await page.context().close();
}

try {
  for (const viewport of [{width:390,height:664},{width:320,height:568}]) await run(viewport);
  await writeFile(folder + "/positions.json", JSON.stringify(results,null,2));
  assert.equal(results.length,30);
  console.log(results.map(r=>r.width+" "+r.id+" "+r.bottom+(r.fits?"":" FAIL")).join("\n"));
  console.log("Fully visible",results.filter(r=>r.fits).length,"of",results.length);
  assert.deepEqual(warnings,[]);
  if (!before) assert(results.every(r=>r.fits && r.previewFits && r.retry));
} finally {
  await browser.close();
}
