#!/usr/bin/env python3
"""Local, free LiliPixel inference server for AI World Simulator."""
from __future__ import annotations
import base64, io, json, os, threading, traceback, webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent
HOST, PORT = "127.0.0.1", 8765
MODEL_ID = "Pinkstack/LiliPixel-V1-190M"
CUSTOM_PIPELINE_REVISION = "ccfd954bfb89321d3e2d3c6fb62eb7296ea3bd78"
MODEL = None
MODEL_LOCK = threading.Lock()
GENERATION_LOCK = threading.Lock()
STATE_LOCK = threading.Lock()
STATE: dict[str, Any] = {"ready": False, "loading": False, "generating": False,
    "message": "Model not loaded. First generation downloads the model and text encoder.", "progress": 0}
TORCH = None

def update_state(**values):
    with STATE_LOCK: STATE.update(values)

def get_state():
    with STATE_LOCK: return dict(STATE)

def load_model():
    global MODEL, TORCH
    if MODEL is not None: return MODEL
    with MODEL_LOCK:
        if MODEL is not None: return MODEL
        update_state(loading=True, message="Loading LiliPixel and downloading its weights if needed…")
        try:
            import torch
            from diffusers import DiffusionPipeline
            TORCH = torch
            pipe = DiffusionPipeline.from_pretrained(
                MODEL_ID, custom_pipeline=MODEL_ID, custom_revision=CUSTOM_PIPELINE_REVISION,
                trust_remote_code=True, torch_dtype=torch.float32, low_cpu_mem_usage=True)
            pipe.to("cpu")
            try: pipe.set_progress_bar_config(disable=True)
            except Exception: pass
            MODEL = pipe
            update_state(ready=True, loading=False, message="LiliPixel is loaded and ready. Generation runs locally.", progress=100)
            return MODEL
        except Exception as exc:
            update_state(loading=False, ready=False, message="Model load failed: " + str(exc))
            raise

def generate_sprites(prompt, resolution=32, count=4, seed=1, steps=None, guidance=3.5, mode="sprite"):
    prompt = str(prompt or "").strip()
    if not prompt: raise ValueError("Write a description first.")
    if len(prompt) > 700: raise ValueError("Keep the prompt under 700 characters.")
    resolution, count = int(resolution), max(1, min(4, int(count)))
    if resolution not in (16, 32, 64): raise ValueError("Choose 16, 32 or 64 pixels.")
    seed = max(0, min(2**63 - 1, int(seed)))
    steps = max(8, min(60, int(steps or (50 if resolution == 64 else 30))))
    guidance = max(1.0, min(8.0, float(guidance)))
    text_prompt = prompt.rstrip(" ,")
    if resolution < 64 and mode != "raw" and not text_prompt.lower().endswith("transparent background"):
        text_prompt += ", transparent background"
    elif resolution == 64 and mode == "realistic" and not text_prompt.lower().startswith("realistic photo"):
        text_prompt = "realistic photo, " + text_prompt

    pipe, torch = load_model(), TORCH
    results = []
    with GENERATION_LOCK:
        update_state(generating=True, message=f"Generating {count} AI variations locally…", progress=0)
        try:
            for index in range(count):
                update_state(message=f"Generating AI variation {index + 1} of {count}…", progress=round(index / count * 100))
                generator = torch.Generator(device="cpu").manual_seed(seed + index)
                with torch.inference_mode():
                    output = pipe(prompt=text_prompt, height=resolution, width=resolution,
                        num_inference_steps=steps, guidance_scale=guidance, generator=generator)
                image = output.images[0].convert("RGBA")
                if resolution < 64:
                    alpha = image.getchannel("A").point(lambda value: 255 if value >= 128 else 0)
                    image.putalpha(alpha)
                buffer = io.BytesIO()
                image.save(buffer, format="PNG", optimize=True)
                results.append({"png": base64.b64encode(buffer.getvalue()).decode("ascii"),
                    "width": resolution, "height": resolution, "seed": seed + index})
            update_state(generating=False, progress=100, message=f"Finished {len(results)} new AI sprites.")
            return results
        except Exception:
            update_state(generating=False, message="Generation failed. See the error shown in the app.")
            raise

class Handler(SimpleHTTPRequestHandler):
    server_version = "AIWorldLocalGenerator/1.0"
    def __init__(self, *args, **kwargs): super().__init__(*args, directory=str(ROOT), **kwargs)
    def log_message(self, fmt, *args): print("[local-ai] " + (fmt % args))
    def _json(self, payload, status=200):
        data = json.dumps(payload).encode("utf-8")
        self.send_response(status); self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data))); self.send_header("Cache-Control", "no-store")
        self.end_headers(); self.wfile.write(data)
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
        if self.path.startswith("/api/") and not self._same_origin_only(): return
        if self.path == "/api/status":
            state = get_state(); state["model"] = MODEL_ID; state["local_only"] = True
            self._json(state); return
        if self.path == "/api/health":
            self._json({"ok": True, "service": "AI World Simulator local generator"}); return
        super().do_GET()
    def do_POST(self):
        if not self._same_origin_only(): return
        if self.path != "/api/generate": self._json({"error": "Unknown API route."}, 404); return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length < 2 or length > 12000: raise ValueError("Invalid request size.")
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
            if not isinstance(payload, dict): raise ValueError("Request body must be a JSON object.")
            results = generate_sprites(payload.get("prompt", ""), payload.get("resolution", 32),
                payload.get("count", 4), payload.get("seed", 1), payload.get("steps"),
                payload.get("guidance", 3.5), payload.get("mode", "sprite"))
            self._json({"images": results, "status": get_state()})
        except ValueError as exc: self._json({"error": str(exc)}, 400)
        except TypeError as exc: self._json({"error": "Invalid request value: " + str(exc)}, 400)
        except Exception as exc:
            traceback.print_exc(); update_state(generating=False, message="Generation failed: " + str(exc))
            self._json({"error": str(exc), "status": get_state()}, 500)

def main():
    os.chdir(ROOT)
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    server.daemon_threads = True
    print("\nAI World Simulator — free local pixel-art AI")
    print(f"Open: http://{HOST}:{PORT}/ai-art-studio.html")
    print("First generation downloads the model once; later runs use the local cache.")
    print("Keep this window open while generating. Press Ctrl+C to stop.\n")
    webbrowser.open(f"http://{HOST}:{PORT}/ai-art-studio.html")
    try: server.serve_forever()
    except KeyboardInterrupt: print("\nStopping local AI generator…")
    finally: server.server_close()

if __name__ == "__main__": main()
