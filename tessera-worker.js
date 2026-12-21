/* ==========================================================================
   TESSERA WORKER — runs the local image model away from the editor UI.
   The model's documented CPU path is fastest as one four-sprite batch:
   four separate single-sprite runs repeat setup work and can exceed minutes.
   Peak browser memory for the quantized model is about 1.3 GB.
   Model weights are cached locally; prompts and images stay on this device.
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
    if (!response.ok) {
      throw new Error("Could not download the free model runtime (HTTP " + response.status + ").");
    }

    const source = await response.text();
    const moduleUrl = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
    let runtime;
    try {
      runtime = await import(moduleUrl);
    } finally {
      URL.revokeObjectURL(moduleUrl);
    }

    if (!runtime.Tessera) {
      throw new Error("The downloaded runtime did not expose Tessera.");
    }

    model = await runtime.Tessera.load({
      device: "auto",
      cache: true,
      onProgress(progress) {
        self.postMessage({ type: "progress", progress });
      }
    });
    return model;
  })();

  try {
    return await loading;
  } catch (error) {
    loading = null;
    throw error;
  }
}

self.addEventListener("message", async event => {
  const data = event.data || {};

  if (data.type === "load") {
    try {
      const loaded = await loadModel();
      self.postMessage({ type: "ready", backend: loaded.device || "automatic" });
    } catch (error) {
      self.postMessage({
        type: "error",
        operation: "load",
        message: error.message || String(error)
      });
    }
    return;
  }

  if (data.type !== "generate") return;

  try {
    const loaded = await loadModel();
    self.postMessage({ type: "generation-progress", step: 0, totalSteps: 16 });

    // Tessera is designed to paint four sprites together. One batch avoids
    // repeating text encoding and model setup four times on the CPU fallback.
    const sprites = await loaded.generate(data.prompt, {
      count: 4,
      seed: Number.isFinite(Number(data.seed)) ? Number(data.seed) : undefined,
      steps: 16,
      guidance: 3,
      onStep(step) {
        self.postMessage({
          type: "generation-progress",
          step: step + 1,
          totalSteps: 16
        });
      }
    });

    if (!Array.isArray(sprites) || sprites.length !== 4 ||
        sprites.some(sprite => !sprite || !sprite.rgba || sprite.rgba.length !== 16 * 16 * 4)) {
      throw new Error("The model did not return four valid 16×16 sprites.");
    }

    const buffers = sprites.map(sprite => new Uint8ClampedArray(sprite.rgba));
    self.postMessage({ type: "result", sprites: buffers }, buffers.map(sprite => sprite.buffer));
  } catch (error) {
    self.postMessage({
      type: "error",
      operation: "generate",
      message: error.message || String(error)
    });
  }
});
