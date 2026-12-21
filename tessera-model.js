/* ==========================================================================
   TESSERA MODEL UI — controls a local inference worker.
   This small model creates 16x16 pixel-art sprites, not detailed characters.
   ========================================================================== */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  let worker = null, modelReady = false, loading = false, generating = false;

  function setStatus(message, isError = false) {
    const status = $("neuralModelStatus");
    if (!status) return;
    status.textContent = message;
    status.className = "status" + (isError ? " error" : "");
  }

  function setBusy() {
    $("loadNeuralModelBtn").disabled = loading || modelReady;
    $("generateNeuralModelBtn").disabled = loading || generating || !modelReady;
  }

  function addVariation(rgba, index) {
    const host = $("neuralModelVariations");
    const button = document.createElement("button");
    button.type = "button";
    button.style.cssText = "padding:6px;min-width:0";
    button.title = "Use AI variation " + (index + 1) + " in the editor";

    const small = document.createElement("canvas");
    small.width = small.height = 16;
    small.getContext("2d").putImageData(
      new ImageData(new Uint8ClampedArray(rgba), 16, 16), 0, 0
    );

    const preview = document.createElement("canvas");
    preview.width = preview.height = 128;
    preview.style.cssText = "display:block;width:100%;height:auto;image-rendering:pixelated;background:#0b121b;border-radius:5px";
    const context = preview.getContext("2d");
    context.imageSmoothingEnabled = false;
    context.drawImage(small, 0, 0, 128, 128);

    const label = document.createElement("span");
    label.textContent = "Use variation " + (index + 1);
    label.style.cssText = "display:block;font-size:11px;margin-top:5px";
    button.append(preview, label);
    button.addEventListener("click", () => {
      if (!window.AIArtEngine) {
        setStatus("The drawing editor is not ready yet.", true);
        return;
      }
      window.AIArtEngine.loadLocalImage(preview.toDataURL("image/png"));
      setStatus("AI variation " + (index + 1) + " opened in the editor. Refine it, animate it and export it.");
    });
    host.append(button);
  }

  function getWorker() {
    if (worker) return worker;
    if (!("Worker" in window)) throw new Error("This browser does not support local model workers.");

    worker = new Worker("./tessera-worker.js", { type: "module" });
    worker.addEventListener("message", event => {
      const data = event.data || {};

      if (data.type === "progress") {
        const progress = data.progress || {};
        if (progress.stage === "download" && progress.total) {
          setStatus("Downloading and caching the free model: " +
            Math.round(progress.loaded / progress.total * 100) + "%");
        } else if (progress.stage) {
          setStatus("Preparing local model: " + progress.stage + "…");
        }
        return;
      }

      if (data.type === "ready") {
        modelReady = true;
        loading = false;
        setBusy();
        setStatus("Neural model ready. Backend: " + data.backend + ". Inference runs on this device.");
        return;
      }

      if (data.type === "generation-progress") {
        const total = data.totalSteps || 16;
        const percent = Math.round((data.step / total) * 100);
        setStatus("Generating four sprites locally: " + percent +
          "% (denoising step " + data.step + " of " + total + ").");
        return;
      }

      if (data.type === "result") {
        generating = false;
        setBusy();
        const sprites = data.sprites || [];
        if (!sprites.length) {
          setStatus("Generation failed: the model returned no images. Please try again.", true);
          return;
        }
        $("neuralModelVariations").replaceChildren();
        sprites.forEach(addVariation);
        // Automatically put the first fresh AI result in the main workspace.
        // Otherwise the previous procedural placeholder remains visible and
        // makes it look as if the AI returned the old character again.
        const firstVariation = $("neuralModelVariations").querySelector("button");
        if (firstVariation) firstVariation.click();
        setStatus("Created " + sprites.length + " new AI variations. Variation 1 is open in the editor; choose another below.");
        return;
      }

      if (data.type === "error") {
        loading = false;
        generating = false;
        setBusy();
        setStatus((data.operation === "load" ? "Could not load the model: " : "Generation failed: ") +
          (data.message || "Unknown model error."), true);
      }
    });

    worker.addEventListener("error", event => {
      loading = false;
      generating = false;
      setBusy();
      setStatus("Local model worker failed: " + (event.message || "unknown worker error"), true);
    });
    return worker;
  }

  function loadModel() {
    if (modelReady || loading) return;
    loading = true;
    setBusy();
    setStatus("Starting the free local model worker. The first download is about 115 MB.");
    try {
      getWorker().postMessage({ type: "load" });
    } catch (error) {
      loading = false;
      setBusy();
      setStatus("Could not start the local model: " + error.message, true);
    }
  }

  function generate() {
    if (!modelReady || generating) return;
    const prompt = $("localPixelPrompt").value.trim();
    if (!prompt) {
      setStatus("Describe what you want the AI model to draw.", true);
      return;
    }
    generating = true;
    setBusy();
    $("neuralModelVariations").replaceChildren();
    setStatus("Generating four variations locally. No API or credits are used.");
    getWorker().postMessage({
      type: "generate",
      prompt,
      seed: Number($("localPixelSeed").value) || undefined
    });
  }

  function init() {
    const loadButton = $("loadNeuralModelBtn");
    const generateButton = $("generateNeuralModelBtn");
    if (!loadButton || !generateButton) return;
    loadButton.addEventListener("click", loadModel);
    generateButton.addEventListener("click", generate);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
  window.TesseraModelModuleLoaded = true;
})();
