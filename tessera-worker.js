/* ==========================================================================
   TESSERA WORKER — keeps local neural inference off the editor's UI thread.
   Model weights are downloaded from the public Hugging Face repository and
   cached locally. No prompt or image is sent to a generation API.
   ========================================================================== */
"use strict";
const RUNTIME_URL = "https://huggingface.co/cfahlgren1/tessera-small-onnx/resolve/main/web/tessera.js";
let model = null;
let loading = null;
async function loadModel() {
  if (model) return model;
  if (loading) return loading;
  loading = (async () => {
    const response = await fetch(RUNTIME_URL);
    if (!response.ok) throw new Error("Could not download the free model runtime (HTTP " + response.status + ").");
    const source = await response.text();
    const moduleUrl = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
    let runtime;
    try { runtime = await import(moduleUrl); }
    finally { URL.revokeObjectURL(moduleUrl); }
    if (!runtime.Tessera) throw new Error("The downloaded runtime did not expose Tessera.");
    model = await runtime.Tessera.load({
      device: "auto", cache: true,
      onProgress(progress) { self.postMessage({ type: "progress", progress }); }
    });
    return model;
  })();
  try { return await loading; }
  catch (error) { loading = null; throw error; }
}
self.addEventListener("message", async event => {
  const data = event.data || {};
  if (data.type === "load") {
    try {
      const loaded = await loadModel();
      self.postMessage({ type: "ready", backend: loaded.device || "automatic" });
    } catch (error) {
      self.postMessage({ type: "error", operation: "load", message: error.message || String(error) });
    }
    return;
  }
  if (data.type === "generate") {
    try {
      const loaded = await loadModel();
      const sprites = await loaded.generate(data.prompt, { count: 4, seed: Number(data.seed) || undefined, steps: 16, guidance: 3 });
      const pixels = sprites.map(sprite => new Uint8ClampedArray(sprite.rgba));
      self.postMessage({ type: "result", sprites: pixels }, pixels.map(sprite => sprite.buffer));
    } catch (error) {
      self.postMessage({ type: "error", operation: "generate", message: error.message || String(error) });
    }
  }
});
