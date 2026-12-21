"""Compact neural motion predictor for AI Motion Lab."""
from __future__ import annotations
import torch
from torch import nn

ACTION_COUNT = 6
JOINT_COUNT = 13


class MotionNet(nn.Module):
    """Predict normalized 2D joint locations from action and animation phase.

    Inputs: action_id [B], phase [B, 1], where phase is in [0, 1).
    Output: [B, 13, 2] normalized joint coordinates.
    """
    def __init__(self, hidden: int = 128):
        super().__init__()
        self.action_embedding = nn.Embedding(ACTION_COUNT, 16)
        self.phase_features = nn.Sequential(
            nn.Linear(4, 32), nn.SiLU(),
            nn.Linear(32, 32), nn.SiLU(),
        )
        self.network = nn.Sequential(
            nn.Linear(48, hidden), nn.SiLU(),
            nn.Linear(hidden, hidden), nn.SiLU(),
            nn.Linear(hidden, hidden), nn.SiLU(),
            nn.Linear(hidden, JOINT_COUNT * 2), nn.Sigmoid(),
        )

    def forward(self, action_id: torch.Tensor, phase: torch.Tensor) -> torch.Tensor:
        angle = phase * (2.0 * torch.pi)
        periodic = torch.cat([torch.sin(angle), torch.cos(angle),
                              torch.sin(2 * angle), torch.cos(2 * angle)], dim=1)
        features = torch.cat([self.action_embedding(action_id.long()),
                              self.phase_features(periodic)], dim=1)
        return self.network(features).view(-1, JOINT_COUNT, 2)
