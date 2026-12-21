import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
const page = await browser.newPage();
const errors = [];
page.on("pageerror", error => errors.push(error.message));
let generatedImages = [];
let requestPayload = null;

try {
  await page.route("**/api/status", route => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ ready: true, loading: false, generating: false, message: "Mock local service ready." })
  }));
  await page.route("**/api/generate", async route => {
    requestPayload = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ images: generatedImages })
    });
  });

  await page.goto("http://127.0.0.1:8765/ai-art-studio.html", {
    waitUntil: "domcontentloaded",
    timeout: 45000
  });
  await page.waitForFunction(() => window.LiliPixelLocal && window.AIArtEngine, null, { timeout: 20000 });

  const pngs = await page.evaluate(() => ["#ff0000", "#0000ff", "#00ff00", "#ffff00"].map(colour => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 32;
    const context = canvas.getContext("2d");
    context.fillStyle = colour;
    context.fillRect(0, 0, 32, 32);
    return canvas.toDataURL("image/png").split(",")[1];
  }));
  generatedImages = pngs.map((png, index) => ({ png, width: 32, height: 32, seed: index + 10 }));

  await page.locator("#localPixelPrompt").fill("a silver robot fox with blue eyes and a red scarf");
  const staleImage = await page.evaluate(() => {
    const old = window.LocalPixelAI.generate({
      prompt: "generic human warrior", width: 64, height: 64, seed: 1
    });
    window.AIArtEngine.loadLocalImage(old);
    return window.AIArtEngine.state.frames[0];
  });

  await page.locator("#liliPixelResolution").selectOption("32");
  await page.locator("#liliPixelCount").selectOption("4");
  await page.locator("#generateLiliPixelBtn").click();
  await page.getByText(/Created 4 new AI variations/).waitFor({ timeout: 10000 });

  assert.deepEqual(requestPayload, {
    prompt: "a silver robot fox with blue eyes and a red scarf",
    resolution: 32,
    count: 4,
    seed: 1,
    mode: "sprite"
  }, "UI must send the exact prompt and selected generation settings to the local service");
  assert.equal(await page.locator("#liliPixelVariations button").count(), 4);
  const firstImage = await page.evaluate(() => window.AIArtEngine.state.frames[0]);
  assert.ok(firstImage.startsWith("data:image/png;base64,"));
  assert.notEqual(firstImage, staleImage, "fresh AI output must replace the old generic character");

  await page.locator("#liliPixelVariations button").nth(2).click();
  const selectedImage = await page.evaluate(() => window.AIArtEngine.state.frames[0]);
  assert.notEqual(selectedImage, firstImage, "choosing another variation must update the editor image");
  assert.deepEqual(errors, [], "local AI UI must not produce uncaught browser errors");
  console.log("PASS: local AI UI sends prompt/settings, renders four variations, replaces stale art and loads a selected variation.");
} finally {
  await browser.close();
}
