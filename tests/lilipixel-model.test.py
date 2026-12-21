import torch
from diffusers import DiffusionPipeline

MODEL_ID = "Pinkstack/LiliPixel-V1-190M"
CUSTOM_PIPELINE_REVISION = "ccfd954bfb89321d3e2d3c6fb62eb7296ea3bd78"

def main():
    pipe = DiffusionPipeline.from_pretrained(
        MODEL_ID,
        custom_pipeline=MODEL_ID,
        custom_revision=CUSTOM_PIPELINE_REVISION,
        trust_remote_code=True,
        torch_dtype=torch.float32,
        low_cpu_mem_usage=True,
    ).to("cpu")
    prompts = [
        "a red dragon wearing silver armour, standing upright, transparent background",
        "a blue mushroom with white spots and a short golden stem, transparent background",
    ]
    images = []
    for prompt in prompts:
        generator = torch.Generator(device="cpu").manual_seed(1234)
        with torch.inference_mode():
            image = pipe(
                prompt=prompt,
                height=32,
                width=32,
                num_inference_steps=16,
                guidance_scale=3.5,
                generator=generator,
            ).images[0].convert("RGBA")
        assert image.size == (32, 32), f"unexpected image size: {image.size}"
        assert image.getchannel("A").getextrema()[0] < 255, "sprite output should contain transparent pixels"
        images.append(image)
    assert images[0].tobytes() != images[1].tobytes(), "different prompts with the same seed must produce different images"
    print("PASS: LiliPixel loaded, generated two 32x32 transparent sprites, and responded differently to different prompts.")

if __name__ == "__main__":
    main()
