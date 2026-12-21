/* ==========================================================================
   TESSERA-SMALL — real, local neural pixel-art generation
   Model: cfahlgren1/tessera-small-onnx (115 MB, CC BY-NC 4.0)
   Inference runs in the browser. The model files are cached locally.
   ========================================================================== */
let Tessera = null;

(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  let model = null;
  let loading = false;
  let generating = false;

  function setStatus(message, isError = false) {
    const status = $("neuralModelStatus");
    if (!status) return;
    status.textContent = message;
    status.className = "status" + (isError ? " error" : "");
  }

  function setBusy(value) {
    $("loadNeuralModelBtn").disabled = value || Boolean(model);
    $("generateNeuralModelBtn").disabled = value || !model;
  }

  async function loadModel() {
    if (model || loading) return;
    loading = true;
    setBusy(true);
    setStatus("Preparing the local model… the first download is about 115 MB.");
    try {
      if (!Tessera) {
        setStatus("Loading the free neural runtime…");
        const runtimeResponse = await fetch("https://huggingface.co/cfahlgren1/tessera-small-onnx/resolve/main/web/tessera.js");
        if (!runtimeResponse.ok) throw new Error("Could not download the free model runtime (HTTP " + runtimeResponse.status + ").");
        const runtimeSource = await runtimeResponse.text();
        const runtimeUrl = URL.createObjectURL(new Blob([runtimeSource], { type: "text/javascript" }));
        let runtime;
        try { runtime = await import(runtimeUrl); }
        finally { URL.revokeObjectURL(runtimeUrl); }
        Tessera = runtime.Tessera;
        if (!Tessera) throw new Error("The model runtime did not expose Tessera.");
      }
      model = await Tessera.load({
        device: "auto",
        cache: true,
        onProgress: ({ stage, loaded, total }) => {
          if (stage === "download" && total) {
            const percent = Math.round((loaded / total) * 100);
            setStatus("Downloading model to this browser: " + percent + "%");
          } else if (stage) {
            setStatus("Loading local model: " + stage + "…");
          }
        }
      });
      setStatus("Neural model ready. Backend: " + (model.backend?.() || "automatic") + ". No API or credits used.");
    } catch (error) {
      model = null;
      setStatus("Could not load the model: " + (error.message || error) + ". Check your connection and WebGPU/browser support, then retry.", true);
    } finally {
      loading = false;
      setBusy(false);
    }
  }

  function addVariation(sprite, index) {
    const host = $("neuralModelVariations");
    const button = document.createElement("button");
    button.type = "button";
    button.style.cssText = "padding:6px;min-width:0";
    button.title = "Use AI variation " + (index + 1) + " in the editor";
    const canvas = sprite.toCanvas(8);
    canvas.style.cssText = "display:block;width:100%;height:auto;image-rendering:pixelated;background:#0b121b;border-radius:5px";
    const label = document.createElement("span");
    label.textContent = "Use variation " + (index + 1);
    label.style.cssText = "display:block;font-size:11px;margin-top:5px";
    button.append(canvas, label);
    button.addEventListener("click", () => {
      if (!window.AIArtEngine) {
        setStatus("The drawing editor is not ready yet.", true);
        return;
      }
      window.AIArtEngine.loadLocalImage(canvas.toDataURL("image/png"));
      setStatus("AI variation " + (index + 1) + " opened in the editor. You can now draw, resize, add frames and export it.");
    });
    host.append(button);
  }

  async function generate() {
    if (!model || generating) return;
    const prompt = $("localPixelPrompt").value.trim();
    if (!prompt) {
      setStatus("Describe what you want the AI model to draw.", true);
      return;
    }
    generating = true;
    setBusy(true);
    $("neuralModelVariations").replaceChildren();
    try {
      setStatus("Generating four variations locally…");
      const seed = Number($("localPixelSeed").value) || undefined;
      const sprites = await model.generate(prompt, {
        count: 4,
        seed,
        steps: 16,
        guidance: 3
      });
      sprites.forEach(addVariation);
      setStatus("Created " + sprites.length + " genuine neural-model variations on this device. Choose one to edit.");
    } catch (error) {
      setStatus("Generation failed: " + (error.message || error), true);
    } finally {
      generating = false;
      setBusy(false);
    }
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
