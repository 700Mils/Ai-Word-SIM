import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
const page = await browser.newPage({ acceptDownloads: true });
const pageErrors = [];
const paidApiRequests = [];
page.on("pageerror", error => pageErrors.push(error.message));
page.on("request", request => {
  if (/api\.openai\.com|replicate\.com|stability\.ai|runwayml\.com/i.test(request.url())) paidApiRequests.push(request.url());
});
try {
  await page.goto("http://127.0.0.1:4173/ai-art-studio.html", { waitUntil: "domcontentloaded", timeout: 45000 });
  await page.locator("#artStatus").waitFor();
  await page.waitForFunction(() => window.TesseraModelModuleLoaded === true, null, { timeout: 20000 });

  // The local sprite tool must expose and generate the full 60-frame option.
  assert.ok(await page.locator("#localPixelFrames option").evaluateAll(options => options.some(option => option.value === "60" || option.textContent.trim() === "60")),
    "local sprite animation should offer 60 frames");
  const sixtyFrameResult = await page.evaluate(() => {
    const frames = window.LocalPixelAI.generateAnimation({
      prompt: "forest elf knight with green cloak",
      width: 64, height: 64, seed: 12345, action: "walking", frames: 60
    });
    return { count: frames.length, unique: new Set(frames).size, first: frames[0] };
  });
  assert.equal(sixtyFrameResult.count, 60, "local generator should create all 60 requested frames");
  assert.ok(sixtyFrameResult.unique > 1, "60-frame sequence should contain motion, not duplicates");
  assert.ok(sixtyFrameResult.first.startsWith("data:image/png;base64,"), "generated frames should be PNG data URLs");

  // Exercise the actual visible Generate Motion button, not only the exported helper.
  await page.locator("#localPixelPrompt").fill("forest elf knight with green cloak");
  await page.locator("#localPixelFrames").selectOption("60");
  await page.locator("#localPixelAnimationBtn").click();
  await page.waitForFunction(() => window.AIArtEngine?.state.frames.length === 60, null, { timeout: 15000 });
  assert.equal(await page.evaluate(() => window.AIArtEngine.state.frames.length), 60,
    "the visible local animation button must honor the selected 60-frame count");

  await page.locator("#manualNewCanvasBtn").click();
  const canvas = page.locator("#pixelCanvas");
  await canvas.waitFor({ state: "visible" });
  await page.waitForFunction(() => {
    const c = document.querySelector("#pixelCanvas");
    return c.width === 64 && c.height === 64 && c.style.pointerEvents !== "none";
  }, null, { timeout: 5000 });
  assert.equal(await canvas.evaluate(c => c.width), 64, "new canvas should be 64px wide by default");

  // Import an existing PNG and confirm the editor preserves its real dimensions.
  const importedPng = await page.evaluate(() => {
    const c = document.createElement("canvas"); c.width = 8; c.height = 12;
    const x = c.getContext("2d"); x.fillStyle = "#e24"; x.fillRect(1, 1, 5, 8);
    return c.toDataURL("image/png").split(",")[1];
  });
  await page.locator("#manualImageUpload").setInputFiles({
    name: "existing-character.png", mimeType: "image/png", buffer: Buffer.from(importedPng, "base64")
  });
  await page.waitForFunction(() => {
    const c = document.querySelector("#pixelCanvas");
    return c.width === 8 && c.height === 12 && c.style.pointerEvents !== "none";
  }, null, { timeout: 5000 });
  assert.equal(await canvas.evaluate(c => c.width), 8, "imported drawing width should be preserved");
  assert.equal(await canvas.evaluate(c => c.height), 12, "imported drawing height should be preserved");
  await page.locator("#manualNewCanvasBtn").click();
  await page.waitForFunction(() => {
    const c = document.querySelector("#pixelCanvas");
    return c.width === 64 && c.height === 64 && c.style.pointerEvents !== "none";
  }, null, { timeout: 5000 });

  const bounds = await canvas.boundingBox();
  assert.ok(bounds && bounds.width > 0, "canvas must have a visible drawing area");
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width / 2 + 18, bounds.y + bounds.height / 2 + 12);
  await page.mouse.up();
  await page.locator('[data-pixel-tool="ellipse"]').click();
  const ellipseBounds = await canvas.boundingBox();
  await page.mouse.move(ellipseBounds.x + 12, ellipseBounds.y + 12);
  await page.mouse.down();
  await page.mouse.move(ellipseBounds.x + 38, ellipseBounds.y + 34);
  await page.mouse.up();

  await page.locator("#manualDuplicateFrame").click();
  assert.equal(await page.locator("#frameStrip .frame-thumb").count(), 2, "duplicate should create second frame");
  await page.waitForFunction(() => document.querySelector("#pixelCanvas").style.pointerEvents !== "none", null, { timeout: 5000 });

  // Load two unmistakably different frames and prove playback advances and loops.
  await page.evaluate(() => {
    const makeFrame = colour => {
      const c = document.createElement("canvas"); c.width = 64; c.height = 64;
      const x = c.getContext("2d"); x.fillStyle = colour; x.fillRect(0, 0, 64, 64);
      return c.toDataURL("image/png");
    };
    window.AIArtEngine.loadLocalFrames([makeFrame("#0000ff"), makeFrame("#ff0000")]);
  });
  await page.waitForFunction(() => {
    const c = document.querySelector("#pixelCanvas");
    const p = c.getContext("2d").getImageData(0, 0, 1, 1).data;
    return p[2] > 200 && p[0] < 40 && c.style.pointerEvents !== "none";
  }, null, { timeout: 5000 });
  await page.locator("#frameDelay").fill("100");
  await page.locator("#manualPlayBtn").click();
  await page.waitForFunction(() => {
    const p = document.querySelector("#pixelCanvas").getContext("2d").getImageData(0, 0, 1, 1).data;
    return p[0] > 200 && p[1] < 80 && p[3] > 200;
  }, null, { timeout: 3000 });
  await page.waitForFunction(() => {
    const p = document.querySelector("#pixelCanvas").getContext("2d").getImageData(0, 0, 1, 1).data;
    return p[2] > 200 && p[0] < 40;
  }, null, { timeout: 3000 });
  await page.locator("#manualStopBtn").click();
  assert.equal(await page.locator("#manualPlayBtn").textContent(), "▶ Preview animation");

  await page.locator("#onionSkinToggle").click();
  assert.equal(await page.locator("#onionSkinToggle").getAttribute("aria-pressed"), "true");
  await page.waitForTimeout(300);
  assert.equal(await page.locator("#onionSkinCanvas").evaluate(c => c.style.display), "block", "onion skin should show previous frame");



  // Verify unsaved edits are recovered after a full browser reload.
  await page.waitForTimeout(1000);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator("#artStatus").waitFor();
  await page.getByText(/Recovered your last autosaved draft/).waitFor({ timeout: 10000 });
  assert.equal(await page.locator("#frameStrip .frame-thumb").count(), 2, "autosave should restore both frames");

  await page.locator("#projectName").fill("Browser smoke test");
  await page.locator("#saveProjectBtn").click();
  await page.getByRole("button", { name: /Browser smoke test/ }).waitFor({ timeout: 10000 });
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("button", { name: /Browser smoke test/ }).waitFor({ timeout: 10000 });
  await page.getByRole("button", { name: /Browser smoke test/ }).click();
  await page.locator("#frameStrip .frame-thumb").first().waitFor();

  const pngDownload = page.waitForEvent("download", { timeout: 15000 });
  await page.locator("#exportPngBtn").click();
  assert.match((await pngDownload).suggestedFilename(), /ai-art\.png$/);

  const sheetDownload = page.waitForEvent("download", { timeout: 15000 });
  await page.locator("#exportSheetBtn").click();
  const sheet = await sheetDownload;
  assert.match(sheet.suggestedFilename(), /spritesheet\.png$/);

  const gifDownload = page.waitForEvent("download", { timeout: 30000 });
  await page.locator("#exportGifBtn").click();
  const gif = await gifDownload;
  assert.match(gif.suggestedFilename(), /animation\.gif$/);

  // GIF timing uses 10 ms units: a 17 ms / ~60 FPS preview target
  // must export at 20 ms, rather than the old accidental 80 ms minimum.
  await page.evaluate(async () => {
    const RealGIF = window.GIF;
    window.__gifFrameDelays = [];
    window.GIF = class {
      constructor() { this.handlers = {}; }
      addFrame(_frame, options) { window.__gifFrameDelays.push(options.delay); }
      on(name, callback) { this.handlers[name] = callback; }
      render() {
        this.handlers.finished?.(new Blob(["GIF89a"], { type: "image/gif" }));
      }
    };
    document.querySelector("#frameDelay").value = "17";
    await window.AIArtEngine.exportGif();
    window.GIF = RealGIF;
  });
  await page.waitForFunction(() => window.__gifFrameDelays?.length > 0);
  assert.ok(
    (await page.evaluate(() => window.__gifFrameDelays)).every(delay => delay === 20),
    "17 ms preview frames should export as 20 ms GIF frames (50 FPS), not 80 ms"
  );

  // Verify a single still drawing can be turned into a multi-frame motion loop.
  await page.locator("#stillMotionType").selectOption("float");
  await page.locator("#stillMotionFrameCount").selectOption("6");
  await page.locator("#createStillMotionBtn").click();
  await page.waitForFunction(() => document.querySelectorAll("#frameStrip .frame-thumb").length === 6, null, { timeout: 10000 });
  const generatedMotionFrames = await page.evaluate(() => window.AIArtEngine.state.frames);
  assert.equal(generatedMotionFrames.length, 6, "still-frame motion tool should create six frames");
  assert.ok(new Set(generatedMotionFrames).size > 1, "still-frame motion frames should contain visible movement");

  // Verify that two simulator accounts receive separate local project libraries.
  await page.evaluate(() => window.AIArtEngine.setLibraryUser("browser-test-account-A"));
  await page.locator("#newProjectBtn").click();
  await page.locator("#manualNewCanvasBtn").click();
  await page.locator("#projectName").fill("Account A private project");
  await page.locator("#saveProjectBtn").click();
  await page.getByRole("button", { name: /Account A private project/ }).waitFor({ timeout: 10000 });
  await page.evaluate(() => window.AIArtEngine.setLibraryUser("browser-test-account-B"));
  assert.equal(await page.locator("#savedProjects .saved-project").count(), 0, "account B must not see account A's projects");
  await page.evaluate(() => window.AIArtEngine.setLibraryUser("browser-test-account-A"));
  await page.getByRole("button", { name: /Account A private project/ }).waitFor({ timeout: 10000 });

  // Verify the embedded studio can send an asset to a newly created simulator character.
  await page.goto("http://127.0.0.1:4173/index.html", { waitUntil: "domcontentloaded", timeout: 45000 });
  const beforeCharacters = await page.locator(".character").count();
  await page.locator("#openArtStudioBtn").click();
  const studio = page.frameLocator("#artStudioFrame");
  await studio.locator("#manualNewCanvasBtn").click();
  // Inject two deterministic local frames into the embedded shared editor API.
  await page.evaluate(() => {
    const engine = document.querySelector("#artStudioFrame").contentWindow.AIArtEngine;
    const makeFrame = colour => {
      const c = document.createElement("canvas"); c.width = 64; c.height = 64;
      const x = c.getContext("2d"); x.fillStyle = colour; x.fillRect(0, 0, 64, 64);
      return c.toDataURL("image/png");
    };
    engine.loadLocalFrames([makeFrame("#0000ff"), makeFrame("#ff0000")]);
  });
  await page.waitForFunction(() => {
    const canvas = document.querySelector("#artStudioFrame").contentDocument.querySelector("#pixelCanvas");
    const pixel = canvas.getContext("2d").getImageData(0, 0, 1, 1).data;
    return pixel[2] > 200 && pixel[0] < 40;
  }, null, { timeout: 5000 });
  await studio.locator("#frameDelay").fill("100");
  await studio.locator("#simCharacterTarget").selectOption("new");
  await studio.locator("#sendArtToSim").click();
  await page.locator("#artStudioOverlay").waitFor({ state: "hidden", timeout: 10000 });
  const afterNewCharacter = await page.locator(".character").count();
  assert.ok(afterNewCharacter > beforeCharacters, "studio should create a new simulator character");
  const receivedSprite = page.locator(".character img").last();
  await receivedSprite.waitFor({ state: "attached", timeout: 10000 });
  const animatedSources = await page.evaluate(async () => {
    const images = document.querySelectorAll(".character img");
    const image = images[images.length - 1];
    const sources = new Set();
    for (let i = 0; i < 12; i++) {
      sources.add(image.getAttribute("src"));
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    return [...sources];
  });
  assert.ok(animatedSources.length > 1, "simulator character should cycle through the imported animation frames");

  // Reopen the studio and send to the selected character; it should update, not duplicate.
  await page.locator("#openArtStudioBtn").click();
  const studioAgain = page.frameLocator("#artStudioFrame");
  await studioAgain.locator("#manualNewCanvasBtn").click();
  await studioAgain.locator("#simCharacterTarget").selectOption("selected");
  await studioAgain.locator("#sendArtToSim").click();
  await page.locator("#artStudioOverlay").waitFor({ state: "hidden", timeout: 10000 });
  assert.equal(await page.locator(".character").count(), afterNewCharacter, "sending to selected character should not create a duplicate");

  assert.deepEqual(pageErrors, [], "browser must not report uncaught JavaScript errors");
  assert.deepEqual(paidApiRequests, [], "creative workflow must not call paid generation APIs");
  console.log("PASS: editor boot, drawing, duplicate frame, onion skin, playback stop, autosave recovery, project save/reload, PNG/GIF/spritesheet exports, simulator character import.");
} finally {
  await browser.close();
}
