import base64
import importlib.util
import io
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("ai_generator_server", ROOT / "ai-generator-server.py")
SERVER = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(SERVER)

def decode_png(payload):
    return Image.open(io.BytesIO(base64.b64decode(payload))).convert("RGBA")

def main():
    dragon = SERVER.generate_sprites(
        "a red dragon wearing silver armour, standing upright",
        resolution=32, count=1, seed=1234, steps=16, guidance=3.5,
    )[0]
    mushroom = SERVER.generate_sprites(
        "a blue mushroom with white spots and a short golden stem",
        resolution=32, count=1, seed=1234, steps=16, guidance=3.5,
    )[0]
    dragon_image, mushroom_image = decode_png(dragon["png"]), decode_png(mushroom["png"])
    assert dragon_image.size == (32, 32), f"unexpected image size: {dragon_image.size}"
    assert mushroom_image.size == (32, 32), f"unexpected image size: {mushroom_image.size}"
    assert dragon_image.getchannel("A").getextrema()[0] < 255, "dragon sprite should contain transparent pixels"
    assert mushroom_image.getchannel("A").getextrema()[0] < 255, "mushroom sprite should contain transparent pixels"
    assert dragon_image.tobytes() != mushroom_image.tobytes(), "different prompts with the same seed must produce different images"
    assert SERVER.get_state()["ready"] is True
    assert SERVER.get_state()["generating"] is False
    print("PASS: local server loaded LiliPixel and generated two prompt-specific 32x32 transparent sprites.")

if __name__ == "__main__":
    main()
