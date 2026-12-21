import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
const page = await browser.newPage();
const pageErrors = [];
const consoleErrors = [];
page.on("pageerror", error => pageErrors.push(error.message));
page.on("console", message => {
  if (message.type() === "error") consoleErrors.push(message.text());
});

try {
  await page.goto("http://127.0.0.1:4173/ai-art-studio.html", {
    waitUntil: "domcontentloaded",
    timeout: 45000
  });
  await page.locator("#neuralModelStatus").waitFor();
  await page.waitForFunction(() => window.TesseraModelModuleLoaded === true, null, {
    timeout: 20000
  });

  await page.locator("#localPixelPrompt").fill("a red mushroom");
  // Seed the workspace with old art; a successful AI run must replace it.
  const staleImage = await page.evaluate(() => {
    const old = window.LocalPixelAI.generate({ prompt: "generic human warrior", width: 64, height: 64, seed: 1 });
    window.AIArtEngine.loadLocalImage(old);
    return window.AIArtEngine.state.frames[0];
  });
  await page.locator("#loadNeuralModelBtn").click();

  await page.waitForFunction(() => {
    const status = document.querySelector("#neuralModelStatus")?.textContent || "";
    return /Neural model ready|Could not load the model|Local model worker failed/.test(status);
  }, null, { timeout: 240000 });

  const modelLoadStatus = await page.locator("#neuralModelStatus").textContent();
  assert.match(modelLoadStatus, /Neural model ready/, "neural runtime failed to load: " + modelLoadStatus);

  await page.locator("#generateNeuralModelBtn").click();
  try {
    await page.waitForFunction(() => {
      const status = document.querySelector("#neuralModelStatus")?.textContent || "";
      return /Created 4 neural-model variations|Generation failed:|Local model worker failed:/.test(status);
    }, null, { timeout: 180000 });
  } catch (error) {
    const status = await page.locator("#neuralModelStatus").textContent();
    throw new Error("Neural generation did not finish within 180 seconds. Last status: " + status +
      ". Browser wait error: " + error.message);
  }

  const generationStatus = await page.locator("#neuralModelStatus").textContent();
  assert.match(generationStatus, /Created 4 neural-model variations/,
    "neural generation failed: " + generationStatus);
  assert.equal(await page.locator("#neuralModelVariations button").count(), 4,
    "neural model should return four usable variations");
  const displayedAiImage = await page.evaluate(() => window.AIArtEngine.state.frames[0]);
  assert.ok(displayedAiImage && displayedAiImage.startsWith("data:image/png;base64,"),
    "first generated AI variation must be loaded into the main editor");
  assert.notEqual(displayedAiImage, staleImage,
    "main editor must replace the previous placeholder with a fresh AI result");
  assert.deepEqual(pageErrors, [], "neural model workflow must not report uncaught JavaScript errors");
  assert.deepEqual(consoleErrors, [], "neural model workflow must not report browser console errors");

  console.log("PASS: local Tessera model loaded and generated four image variations.");
} finally {
  await browser.close();
}
