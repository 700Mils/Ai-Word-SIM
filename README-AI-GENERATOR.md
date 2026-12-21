# Free local AI pixel generator

AI World Simulator's pixel-art generator uses **Pinkstack/LiliPixel-V1-190M**, a prompt-conditioned diffusion model trained for pixel art. It can create 16×16 and 32×32 transparent sprites, plus 64×64 opaque scenes. The model is downloaded from Hugging Face on first use and runs locally on the computer. Prompts and generated images are not sent to an inference API.

## Windows setup

1. Download the repository as a ZIP and extract it.
2. Install Python 3.11 (64-bit) from https://www.python.org/downloads/windows/.
3. Double-click start-ai-generator.bat.
4. The first launch installs the local runtime. The first image generation downloads the model weights and text encoder (roughly 1 GB total).
5. Keep the black server window open while using the generator. The browser opens the local AI Art Studio at http://127.0.0.1:8765/ai-art-studio.html.

The setup uses CPU-only PyTorch so it does not require an NVIDIA graphics card. Generation speed depends on the processor. Model files are cached by Hugging Face, so they are not downloaded on every run.

## Using the generator

- Use 32×32 for transparent character sprites (recommended).
- Use 16×16 for very small icons.
- Use 64×64 for opaque scenes; the model's 64×64 mode does not produce transparent backgrounds.
- Generate up to four variations and select the best one. The first result is automatically loaded into the editor.
- Edit, resize, animate and export the result with the existing editor.

Prompts work best when they name one clear subject and describe its appearance simply. This is a small model, not a replacement for a large photorealistic image model; it may miss rare details or mix up complex descriptions.

## Model and licence

- Model: Pinkstack/LiliPixel-V1-190M — https://huggingface.co/Pinkstack/LiliPixel-V1-190M
- Licence: OpenMDW-1.1.
- Model weights are not bundled in this repository; they are downloaded directly from Hugging Face at first use.
- This project does not use a paid API, API key, account, subscription or generation credits.

## Troubleshooting

- If the browser says the local server is offline, close the tab and double-click start-ai-generator.bat again.
- Keep the black server window open; closing it stops local generation.
- If setup fails, confirm Python 3.11 (64-bit) is installed and that Windows can access pypi.org, download.pytorch.org and huggingface.co.
- If model download fails, retry while connected to the internet. Once downloaded, inference can run offline.
