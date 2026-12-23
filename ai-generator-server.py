#!/usr/bin/env python3
"""Local Stable Diffusion 1.5 + pixel-art LoRA inference server for AI World Simulator."""
from __future__ import annotations

import base64
import io
import json
import os
import threading
import traceback
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

from PIL import Image

ROOT = Path(__file__).resolve().parent
HOST, PORT = "127.0.0.1", 8765

# SD 1.5 supplies the image-generation model; this small adapter specializes it
# for pixel art. Both are downloaded once and cached by Hugging Face.
MODEL_ID = "stable-diffusion-v1-5/stable-diffusion-v1-5"
PIXEL_ART_LORA_ID = "SedatAl/pixel-art-LoRa"
MODEL = None
MODEL_LOCK = threading.Lock()
GENERATION_LOCK = threading.Lock()
STATE_LOCK = threading.Lock()
STATE: dict[str, Any] = {
    "ready": False,
    "loading": False,
    "generating": False,
    "message": "Model not loaded. First generation downloads Stable Diffusion 1.5 and its pixel-art LoRA.",
    "progress": 0,
}
TORCH = None


def update_state(**values):
    with STATE_LOCK:
        STATE.update(values)


def get_state():
    with STATE_LOCK:
        return dict(STATE)


def load_model():
    global MODEL, TORCH
    if MODEL is not None:
        return MODEL

    with MODEL_LOCK:
        if MODEL is not None:
            return MODEL

        update_state(loading=True, message="Loading Stable Diffusion 1.5 + pixel-art LoRA; downloading weights if needed…")
        try:
            import torch
            from diffusers import StableDiffusionPipeline

            TORCH = torch
            pipe = StableDiffusionPipeline.from_pretrained(
                MODEL_ID,
                torch_dtype=torch.float32,
                low_cpu_mem_usage=True,
                use_safetensors=True,
            )
            pipe.load_lora_weights(PIXEL_ART_LORA_ID)
            pipe.to("cpu")

            # Reduce peak CPU memory use. This is slower, but is appropriate for
            # the CPU-only launcher and avoids requiring an additional package.
            try:
                pipe.enable_attention_slicing("max")
            except Exception:
                pass
            try:
                pipe.enable_vae_slicing()
            except Exception:
                pass
            try:
                pipe.set_progress_bar_config(disable=True)
            except Exception:
                pass

            MODEL = pipe
            update_state(
                ready=True,
                loading=False,
                message="Stable Diffusion 1.5 + pixel-art LoRA is loaded and ready. Generation runs locally on CPU.",
                progress=100,
            )
            return MODEL
        except Exception as exc:
            update_state(loading=False, ready=False, message="Model load failed: " + str(exc))
            raise


def generate_sprites(prompt, resolution=32, count=4, seed=1, steps=None, guidance=7.0, mode="sprite"):
    prompt = str(prompt or "").strip()
    if not prompt:
        raise ValueError("Write a description first.")
    if len(prompt) > 700:
        raise ValueError("Keep the prompt under 700 characters.")

    resolution, count = int(resolution), max(1, min(4, int(count)))
    if resolution not in (16, 32, 64, 128, 256):
        raise ValueError("Choose 16, 32, 64, 128 or 256 pixels.")

    seed = max(0, min(2**63 - 1, int(seed)))
    default_steps = {16: 20, 32: 25, 64: 30, 128: 30, 256: 40}[resolution]
    steps = max(8, min(60, int(steps or default_steps)))
    guidance = max(1.0, min(12.0, float(guidance)))
    mode = str(mode or "sprite").lower()

    text_prompt = prompt.rstrip(" ,")
    if "pixel" not in text_prompt.lower():
        text_prompt = "pixel art, " + text_prompt

    if resolution >= 128:
        text_prompt += (
            ", highly detailed 16-bit game sprite, clean readable silhouette, "
            "crisp square pixel clusters, carefully separated materials, "
            "rich but controlled colour palette, fine pixel-level highlights "
            "and shadows, single centred subject"
        )
    else:
        text_prompt += ", crisp retro pixel art, clean silhouette, limited colour palette"

    if mode == "sprite":
        text_prompt += ", isolated character or object, plain light background, no text, no border"
    elif mode == "realistic":
        text_prompt = "realistic pixel art scene, " + text_prompt
    else:
        text_prompt += ", detailed pixel art environment"

    pipe, torch = load_model(), TORCH
    results = []

    with GENERATION_LOCK:
        update_state(generating=True, message=f"Generating {count} AI variations locally…", progress=0)
        try:
            for index in range(count):
                update_state(
                    message=f"Generating AI variation {index + 1} of {count}…",
                    progress=round(index / count * 100),
                )
                generator = torch.Generator(device="cpu").manual_seed(seed + index)

                # SD 1.5 was trained around 512px. Generate high-resolution
                # requests at that native size, then downsample cleanly to the
                # requested sprite dimensions.
                inference_size = 512 if resolution >= 128 else max(256, resolution * 4)
                with torch.inference_mode():
                    output = pipe(
                        prompt=text_prompt,
                        height=inference_size,
                        width=inference_size,
                        num_inference_steps=steps,
                        guidance_scale=guidance,
                        generator=generator,
                    )

                image = output.images[0].convert("RGBA")
                if image.size != (resolution, resolution):
                    image = image.resize((resolution, resolution), resample=Image.Resampling.LANCZOS)

                # Keep semi-transparent edge pixels instead of hardening them.
                # SD normally returns opaque RGB images; this also handles any
                # alpha-bearing pipeline output without jagged threshold edges.
                if resolution >= 128:
                    alpha = image.getchannel("A").point(lambda value: 0 if value < 64 else value)
                    image.putalpha(alpha)
                elif resolution < 64:
                    alpha = image.getchannel("A").point(lambda value: 0 if value < 128 else value)
                    image.putalpha(alpha)

                buffer = io.BytesIO()
                image.save(buffer, format="PNG", optimize=True)
                results.append({
                    "png": base64.b64encode(buffer.getvalue()).decode("ascii"),
                    "width": resolution,
                    "height": resolution,
                    "seed": seed + index,
                })

            update_state(generating=False, progress=100, message=f"Finished {len(results)} new AI sprites.")
            return results
        except Exception:
            update_state(generating=False, message="Generation failed. See the error shown in the app.")
            raise


class Handler(SimpleHTTPRequestHandler):
    server_version = "AIWorldLocalGenerator/1.0"

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, fmt, *args):
        print("[local-ai] " + (fmt % args))

    def _json(self, payload, status=200):
        data = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def _same_origin_only(self):
        """Reject web pages from other sites (and DNS-rebinding hosts) calling the local API."""
        allowed_hosts = {f"127.0.0.1:{PORT}", f"localhost:{PORT}"}
        host = (self.headers.get("Host") or "").lower()
        origin = (self.headers.get("Origin") or "").lower()
        if host not in allowed_hosts or (origin and origin not in {"http://" + h for h in allowed_hosts}):
            self._json({"error": "Requests are only accepted from this computer's AI Art Studio page."}, 403)
            return False
        return True

    def do_GET(self):
        if self.path.startswith("/api/") and not self._same_origin_only():
            return
        if self.path == "/api/status":
            state = get_state()
            state["model"] = MODEL_ID
            state["pixel_art_lora"] = PIXEL_ART_LORA_ID
            state["local_only"] = True
            self._json(state)
            return
        if self.path == "/api/health":
            self._json({"ok": True, "service": "AI World Simulator local generator"})
            return
        super().do_GET()

    def do_POST(self):
        if not self._same_origin_only():
            return
        if self.path != "/api/generate":
            self._json({"error": "Unknown API route."}, 404)
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length < 2 or length > 12000:
                raise ValueError("Invalid request size.")
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
            if not isinstance(payload, dict):
                raise ValueError("Request body must be a JSON object.")
            results = generate_sprites(
                payload.get("prompt", ""),
                payload.get("resolution", 32),
                payload.get("count", 4),
                payload.get("seed", 1),
                payload.get("steps"),
                payload.get("guidance", 7.0),
                payload.get("mode", "sprite"),
            )
            self._json({"images": results, "status": get_state()})
        except ValueError as exc:
            self._json({"error": str(exc)}, 400)
        except TypeError as exc:
            self._json({"error": "Invalid request value: " + str(exc)}, 400)
        except Exception as exc:
            traceback.print_exc()
            update_state(generating=False, message="Generation failed: " + str(exc))
            self._json({"error": str(exc), "status": get_state()}, 500)


def main():
    os.chdir(ROOT)
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    server.daemon_threads = True
    print("\nAI World Simulator — free local pixel-art AI")
    print(f"Open: http://{HOST}:{PORT}/ai-art-studio.html")
    print("First generation downloads Stable Diffusion 1.5 + its pixel-art LoRA once.")
    print("Keep this window open while generating. Press Ctrl+C to stop.\n")
    webbrowser.open(f"http://{HOST}:{PORT}/ai-art-studio.html")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping local AI generator…")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
