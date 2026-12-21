"""Train the original AI Motion Lab pose predictor on local synthetic data."""
from __future__ import annotations
import argparse
from pathlib import Path
import numpy as np
import torch
from torch import nn
from torch.utils.data import DataLoader, TensorDataset
from model import MotionNet


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--data", default="data/motion_poses.npz")
    parser.add_argument("--epochs", type=int, default=80)
    parser.add_argument("--batch-size", type=int, default=256)
    parser.add_argument("--output", default="checkpoints/motion_model.pt")
    parser.add_argument("--seed", type=int, default=20261221)
    args = parser.parse_args()
    torch.manual_seed(args.seed)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    data = np.load(args.data)
    actions = torch.from_numpy(data["actions"]).long()
    phases = torch.from_numpy(data["phases"]).float().reshape(-1, 1)
    targets = torch.from_numpy(data["poses"]).float()
    dataset = TensorDataset(actions, phases, targets)
    loader = DataLoader(dataset, batch_size=args.batch_size, shuffle=True)
    model = MotionNet().to(device)
    optimizer = torch.optim.AdamW(model.parameters(), lr=1e-3, weight_decay=1e-5)
    loss_fn = nn.SmoothL1Loss()
    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    best_loss = float("inf")
    for epoch in range(1, args.epochs + 1):
        model.train()
        total = 0.0
        for action, phase, target in loader:
            action, phase, target = action.to(device), phase.to(device), target.to(device)
            prediction = model(action, phase)
            loss = loss_fn(prediction, target)
            optimizer.zero_grad(set_to_none=True)
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            optimizer.step()
            total += loss.item() * action.size(0)
        mean_loss = total / len(dataset)
        if mean_loss < best_loss:
            best_loss = mean_loss
            torch.save({"model_state": model.cpu().state_dict(),
                        "action_names": data["action_names"].tolist(),
                        "joint_count": 13, "best_train_loss": best_loss,
                        "epoch": epoch}, output)
            model.to(device)
        print(f"epoch {epoch:03d}/{args.epochs} | train loss {mean_loss:.6f} | best {best_loss:.6f}")
    print(f"Saved best checkpoint: {output} (train loss {best_loss:.6f})")


if __name__ == "__main__":
    main()
