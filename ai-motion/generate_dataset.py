"""Generate a small, reproducible labelled 2D pose dataset for AI Motion Lab.

Each pose has 13 joints in normalized [0, 1] canvas coordinates:
root, neck, head, left/right shoulders, elbows, wrists, hips, knees, ankles.
The generator uses smooth periodic curves and action-specific trajectories.
"""
from __future__ import annotations
import argparse
from pathlib import Path
import numpy as np

ACTIONS = ["idle", "walk", "run", "jump", "wave", "dance"]
JOINTS = 13


def pose(action: int, phase: float, rng: np.random.Generator) -> np.ndarray:
    """Return [13, 2] normalized joints. Phase wraps around [0, 1)."""
    t = phase * 2.0 * np.pi
    s, c = np.sin(t), np.cos(t)
    # Mild per-clip variation prevents the network memorizing one exact skeleton.
    stride = rng.uniform(0.075, 0.12)
    arm = rng.uniform(0.10, 0.16)
    bob = 0.0
    lean = 0.0
    if action == 0:  # idle / breathing
        bob = 0.012 * np.sin(t)
    elif action == 1:  # walk
        bob = 0.025 * abs(s)
    elif action == 2:  # run
        bob = 0.045 * abs(s)
        lean = 0.045
    elif action == 3:  # jump
        bob = 0.20 * (0.5 - 0.5 * c)
    elif action == 4:  # wave
        bob = 0.008 * s
    elif action == 5:  # dance
        bob = 0.04 * s
        lean = 0.055 * s

    root = np.array([0.5 + lean * s, 0.70 - bob])
    neck = root + np.array([0.0, -0.22])
    head = neck + np.array([0.0, -0.105])
    ls = neck + np.array([-0.105, 0.025])
    rs = neck + np.array([0.105, 0.025])
    lh = root + np.array([-0.075, 0.015])
    rh = root + np.array([0.075, 0.015])

    if action in (1, 2, 5):
        leg_l = stride * s
        leg_r = -stride * s
        arm_l = -arm * s
        arm_r = arm * s
    else:
        leg_l = leg_r = 0.0
        arm_l = arm_r = 0.0

    le = ls + np.array([-0.015 + arm_l * 0.45, 0.105 + 0.015 * c])
    re = rs + np.array([0.015 + arm_r * 0.45, 0.105 - 0.015 * c])
    lw = le + np.array([arm_l * 0.65, 0.095])
    rw = re + np.array([arm_r * 0.65, 0.095])

    if action == 4:  # waving right arm
        wave = 0.5 + 0.5 * np.sin(2 * t)
        re = rs + np.array([0.08 + 0.035 * wave, -0.07])
        rw = re + np.array([0.06 + 0.04 * np.sin(3 * t), -0.12])
    if action == 3:  # tuck legs slightly in the air
        leg_l = 0.035 * s
        leg_r = -0.035 * s

    lk = lh + np.array([leg_l, 0.105])
    rk = rh + np.array([leg_r, 0.105])
    la = lk + np.array([leg_l * 0.65, 0.12 + 0.015 * c])
    ra = rk + np.array([leg_r * 0.65, 0.12 - 0.015 * c])
    points = np.stack([root, neck, head, ls, rs, le, re, lw, rw, lh, rh, lk, rk])
    # Keep all coordinates in a stable normalized canvas range.
    points[:, 0] = np.clip(points[:, 0], 0.05, 0.95)
    points[:, 1] = np.clip(points[:, 1], 0.05, 0.95)
    # Add tiny measurement-like variation, shared across each pose.
    points += rng.normal(0.0, 0.0015, points.shape)
    return points.astype(np.float32)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", default="data/motion_poses.npz")
    parser.add_argument("--clips-per-action", type=int, default=500)
    parser.add_argument("--frames-per-clip", type=int, default=24)
    parser.add_argument("--seed", type=int, default=20261221)
    args = parser.parse_args()
    if args.clips_per_action < 1 or args.frames_per_clip < 4:
        parser.error("clips-per-action must be positive and frames-per-clip must be at least 4")
    rng = np.random.default_rng(args.seed)
    poses, actions, phases = [], [], []
    for action in range(len(ACTIONS)):
        for _ in range(args.clips_per_action):
            offset = rng.uniform(0, 1)
            speed = rng.uniform(0.85, 1.15)
            for frame in range(args.frames_per_clip):
                phase = (offset + speed * frame / args.frames_per_clip) % 1.0
                poses.append(pose(action, phase, rng))
                actions.append(action)
                phases.append(phase)
    destination = Path(args.output)
    destination.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(destination, poses=np.asarray(poses, dtype=np.float32),
                        actions=np.asarray(actions, dtype=np.int64),
                        phases=np.asarray(phases, dtype=np.float32),
                        action_names=np.asarray(ACTIONS))
    print(f"Saved {len(poses):,} poses × {JOINTS} joints to {destination}")


if __name__ == "__main__":
    main()
