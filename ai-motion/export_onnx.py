"""Export a trained AI Motion Lab checkpoint to ONNX."""
from __future__ import annotations
import argparse
from pathlib import Path
import torch
from model import MotionNet


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--checkpoint", default="checkpoints/motion_model.pt")
    parser.add_argument("--output", default="motion_model.onnx")
    args = parser.parse_args()
    checkpoint = torch.load(args.checkpoint, map_location="cpu", weights_only=False)
    model = MotionNet().eval()
    model.load_state_dict(checkpoint["model_state"])
    action = torch.zeros((1,), dtype=torch.long)
    phase = torch.zeros((1, 1), dtype=torch.float32)
    destination = Path(args.output)
    destination.parent.mkdir(parents=True, exist_ok=True)
    torch.onnx.export(model, (action, phase), destination,
                      input_names=["action_id", "phase"],
                      output_names=["joint_positions"],
                      dynamic_axes={"action_id": {0: "batch"},
                                    "phase": {0: "batch"},
                                    "joint_positions": {0: "batch"}},
                      opset_version=17, dynamo=False)
    print(f"Exported ONNX model to {destination}")


if __name__ == "__main__":
    main()
