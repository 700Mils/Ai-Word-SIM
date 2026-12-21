/* LiliPixel local AI client. Requires ai-generator-server.py on localhost:8765. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  let busy = false;
  const localHost = ["127.0.0.1", "localhost"].includes(location.hostname) && location.port === "8765";
  function status(message, error = false) {
    const node = $("liliPixelStatus"); if (!node) return;
    node.textContent = message; node.className = "status" + (error ? " error" : "");
  }
  function showVariations(images) {
    const host = $("liliPixelVariations"); host.replaceChildren();
    images.forEach((item, index) => {
      const button = document.createElement("button"); button.type = "button";
      button.style.cssText = "padding:6px;min-width:0";
      button.title = "Open AI variation " + (index + 1) + " in the editor";
      const image = document.createElement("img");
      image.src = "data:image/png;base64," + item.png; image.alt = "AI variation " + (index + 1);
      image.style.cssText = "display:block;width:100%;height:auto;image-rendering:pixelated;background:#0b121b;border-radius:5px";
      const label = document.createElement("span"); label.textContent = "Use variation " + (index + 1);
      label.style.cssText = "display:block;font-size:11px;margin-top:5px";
      button.append(image, label);
      button.addEventListener("click", () => {
        if (!window.AIArtEngine) return status("The drawing editor is not ready.", true);
        window.AIArtEngine.loadLocalImage(image.src); status("Variation " + (index + 1) + " loaded into the editor.");
      });
      host.append(button);
    });
    if (images.length && window.AIArtEngine) window.AIArtEngine.loadLocalImage("data:image/png;base64," + images[0].png);
  }
  async function checkServer() {
    if (!localHost) {
      status("To use the real free AI model, download the project ZIP, run start-ai-generator.bat, then use the local page it opens. GitHub Pages cannot run a model on your computer by itself.");
      return;
    }
    try {
      const response = await fetch("/api/status", { cache: "no-store" });
      if (!response.ok) throw new Error("Local AI server returned HTTP " + response.status);
      const data = await response.json();
      status(data.ready ? "Local AI server is online. The model loads automatically on first generation." : data.message);
    } catch (error) {
      status("Local AI server is not responding. Run start-ai-generator.bat and use the page it opens.", true);
    }
  }
  async function generate() {
    if (busy) return;
    if (!localHost) return checkServer();
    const prompt = $("localPixelPrompt")?.value.trim();
    if (!prompt) return status("Describe the character or object you want the AI to create.", true);
    const button = $("generateLiliPixelBtn"); busy = true; button.disabled = true;
    $("liliPixelVariations").replaceChildren();
    const resolution = Number($("liliPixelResolution").value) || 32;
    const count = Math.max(1, Math.min(4, Number($("liliPixelCount").value) || 4));
    const seed = Number($("localPixelSeed")?.value) || 1;
    const mode = $("liliPixelMode").value;
    status("Starting local AI. The first run downloads the model; keep this tab open…");
    try {
      const response = await fetch("/api/generate", { method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, resolution, count, seed, mode }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Generation failed.");
      if (!Array.isArray(data.images) || data.images.length !== count) throw new Error("The AI returned an incomplete set of images.");
      showVariations(data.images);
      status("Created " + data.images.length + " new AI variations. The first is open in the editor.");
    } catch (error) { status(error.message || "The AI generator failed.", true); }
    finally { busy = false; button.disabled = false; }
  }
  function init() {
    const button = $("generateLiliPixelBtn"); if (!button) return;
    button.addEventListener("click", generate); checkServer();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  window.LiliPixelLocal = { checkServer, generate };
})();