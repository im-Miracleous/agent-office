"""
Builds the stylized seated AI Agent character (`public/models/agent_default.glb`).
Facing convention: -Y in Blender -> +Z forward in Three.js.
Material slot names (`Body`, `Trim`, `SkinWarm`, `DarkMetal`) are painted per-agent
at runtime by `paintModel()` in `src/client/world/toon.ts`.

Run headless:
  blender --background --factory-startup --python blender/scripts/build_agent_avatar.py
"""

from __future__ import annotations
import sys
from pathlib import Path

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

import kit  # noqa: E402


def build() -> None:
    kit.reset_scene()

    # Static lower body + torso (seated facing -Y in Blender -> +Z in Three.js)
    torso = kit.add_beveled_box(
        name="torso_part",
        size=(0.42, 0.24, 0.52),
        location=(0.0, 0.0, 0.80),
        material="Body",
        bevel_width=0.06,
    )
    left_thigh = kit.add_beveled_box(
        name="left_thigh",
        size=(0.15, 0.34, 0.14),
        location=(-0.11, -0.12, 0.50),
        material="DarkMetal",
        bevel_width=0.04,
    )
    right_thigh = kit.add_beveled_box(
        name="right_thigh",
        size=(0.15, 0.34, 0.14),
        location=(0.11, -0.12, 0.50),
        material="DarkMetal",
        bevel_width=0.04,
    )
    left_calf = kit.add_cylinder(
        name="left_calf",
        radius=0.068,
        depth=0.36,
        location=(-0.11, -0.24, 0.28),
        material="DarkMetal",
    )
    right_calf = kit.add_cylinder(
        name="right_calf",
        radius=0.068,
        depth=0.36,
        location=(0.11, -0.24, 0.28),
        material="DarkMetal",
    )
    kit.join_static([torso, left_thigh, right_thigh, left_calf, right_calf], "body_static")

    # Moving head group (snake_case pivot at neck z = 1.08)
    head_sphere = kit.add_sphere(
        name="head_skin",
        radius=0.20,
        location=(0.0, 0.0, 1.28),
        material="SkinWarm",
    )
    hair_cap = kit.add_beveled_box(
        name="hair_cap",
        size=(0.41, 0.41, 0.18),
        location=(0.0, 0.02, 1.40),
        material="Trim",
        bevel_width=0.08,
    )
    left_eye = kit.add_sphere(
        name="left_eye",
        radius=0.025,
        location=(-0.068, -0.18, 1.29),
        material="ScreenFrame",
        segments=10,
        rings=8,
    )
    right_eye = kit.add_sphere(
        name="right_eye",
        radius=0.025,
        location=(0.068, -0.18, 1.29),
        material="ScreenFrame",
        segments=10,
        rings=8,
    )
    head = kit.join_static([head_sphere, hair_cap, left_eye, right_eye], "head")
    kit.set_origin(head, (0.0, 0.0, 1.08))

    # Moving arms with pivots at shoulders
    left_arm_upper = kit.add_cylinder(
        name="left_arm_mesh",
        radius=0.062,
        depth=0.34,
        location=(-0.27, -0.12, 0.88),
        material="Body",
    )
    left_hand = kit.add_sphere(
        name="left_hand_mesh",
        radius=0.065,
        location=(-0.27, -0.24, 0.72),
        material="SkinWarm",
    )
    left_arm = kit.join_static([left_arm_upper, left_hand], "left_arm")
    kit.set_origin(left_arm, (-0.27, 0.0, 1.00))

    right_arm_upper = kit.add_cylinder(
        name="right_arm_mesh",
        radius=0.062,
        depth=0.34,
        location=(0.27, -0.12, 0.88),
        material="Body",
    )
    right_hand = kit.add_sphere(
        name="right_hand_mesh",
        radius=0.065,
        location=(0.27, -0.24, 0.72),
        material="SkinWarm",
    )
    right_arm = kit.join_static([right_arm_upper, right_hand], "right_arm")
    kit.set_origin(right_arm, (0.27, 0.0, 1.00))

    kit.export_glb("agent_default.glb")


if __name__ == "__main__":
    build()
