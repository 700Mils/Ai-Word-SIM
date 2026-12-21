# AI Motion Lab — original local animation model

This is the first real model-building component for AI Art Studio. It is not a preset effect and it does not call a paid generation API.

## What this model learns

A small neural network learns 2D articulated character motion from labelled pose sequences. It takes an action label and animation phase and predicts joint positions. The first version covers idle, walk, run, jump, wave and dance.

The network is intentionally a motion model, not an image generator. To animate a user's actual drawing, the predicted skeleton must be connected to a character rig (separate body-part layers and joints). This repository does not yet claim automatic rigging or full image-to-video generation.

## Train locally

Requirements: Python 3.10+, PyTorch, NumPy. Optional: ONNX and ONNX Runtime for export/inference.

```bash
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
source .venv/bin/activate
pip install -r requirements.txt
python generate_dataset.py --output data/motion_poses.npz --clips-per-action 500
python train.py --data data/motion_poses.npz --epochs 80 --output checkpoints/motion_model.pt
python export_onnx.py --checkpoint checkpoints/motion_model.pt --output motion_model.onnx
```

Training is local and free. The synthetic dataset generator makes labelled joint-motion examples, so no paid dataset or API key is needed. For better natural motion, replace or extend the synthetic dataset with animation/mocap data that you have rights to use.

## Hardware note

The network is small and should train on CPU, though slowly. A GPU is optional. The 8 GB RAM target is why this model predicts a compact skeleton rather than generating full-resolution video frames.

## Honest current status

- Implemented: synthetic pose dataset generator, trainable PyTorch model, training loop, checkpointing, ONNX export.
- Not yet implemented: browser ONNX runtime integration, automatic drawing rigging, image segmentation, and full RGB frame synthesis.
- 60 FPS is a playback target, not a promise that neural inference or training runs at 60 FPS.
