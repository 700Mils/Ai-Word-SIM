import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
const page = await browser.newPage({ acceptDownloads: true });
const pageErrors = [];
page.on("pageerror", error => pageErrors.push(error.message));
try {
  await page.goto("http://127.0.0.1:4173/ai-art-studio.html", { waitUntil: "domcontentloaded", timeout: 45000 });
  await page.locator("#artStatus").waitFor();
  await page.locator("#manualNewCanvasBtn").click();
  const canvas = page.locator("#pixelCanvas");
  await canvas.waitFor({ state: "visible" });
  assert.equal(await canvas.evaluate(c => c.width), 64, "new canvas should be 64px wide by default");

  const bounds = await canvas.boundingBox();
  assert.ok(bounds && bounds.width > 0, "canvas must have a visible drawing area");
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width / 2 + 18, bounds.y + bounds.height / 2 + 12);
  await page.mouse.up();

  await page.locator("#manualDuplicateFrame").click();
  assert.equal(await page.locator("#frameStrip .frame-thumb").count(), 2, "duplicate should create second frame");
  await page.locator("#onionSkinToggle").click();
  assert.equal(await page.locator("#onionSkinToggle").getAttribute("aria-pressed"), "true");
  await page.waitForTimeout(300);
  assert.equal(await page.locator("#onionSkinCanvas").evaluate(c => c.style.display), "block", "onion skin should show previous frame");

  await page.locator("#manualPlayBtn").click();
  await page.waitForTimeout(250);
  await page.locator("#manualStopBtn").click();
  assert.equal(await page.locator("#manualPlayBtn").textContent(), "▶ Preview animation");

  await page.locator("#projectName").fill("Browser smoke test");
  await page.locator("#saveProjectBtn").click();
  await page.getByRole("button", { name: /Browser smoke test/ }).waitFor({ timeout: 10000 });
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("button", { name: /Browser smoke test/ }).waitFor({ timeout: 10000 });
  await page.getByRole("button", { name: /Browser smoke test/ }).click();
  await page.locator("#frameStrip .frame-thumb").first().waitFor();

  const sheetDownload = page.waitForEvent("download", { timeout: 15000 });
  await page.locator("#exportSheetBtn").click();
  const sheet = await sheetDownload;
  assert.match(sheet.suggestedFilename(), /spritesheet\\.png$/);

  const gifDownload = page.waitForEvent("download", { timeout: 30000 });
  await page.locator("#exportGifBtn").click();
  const gif = await gifDownload;
  assert.match(gif.suggestedFilename(), /animation\\.gif$/);

  assert.deepEqual(pageErrors, [], "browser must not report uncaught JavaScript errors");
  console.log("PASS: editor boot, blank canvas, drawing, duplicate frame, onion skin, playback stop, IndexedDB save/reload, PNG spritesheet export, GIF export.");
} finally {
  await browser.close();
}
