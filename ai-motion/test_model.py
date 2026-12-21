"""Small CPU smoke test for the trainable motion model."""
from __future__ import annotations
import numpy as np
import torch
from model import MotionNet


def main() -> None:
    model = MotionNet().eval()
    action_ids = torch.tensor([0, 1, 2, 3, 4, 5], dtype=torch.long)
    phases = torch.tensor([[0.0], [0.1], [0.25], [0.5], [0.75], [0.9]])
    with torch.no_grad():
        output = model(action_ids, phases)
    assert tuple(output.shape) == (6, 13, 2), output.shape
    assert torch.isfinite(output).all()
    assert float(output.min()) >= 0.0 and float(output.max()) <= 1.0
    assert not np.allclose(output[1].numpy(), output[2].numpy())
    print("PASS: neural motion model returns finite, normalized 13-joint poses.")


if __name__ == "__main__":
    main()
