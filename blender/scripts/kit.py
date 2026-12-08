"""
Shared Blender Python helper kit for Agent Office 3D.
Every `build_<name>.py` script imports this module so coordinates, pivots,
named toon material slots, and glTF export options remain 100% consistent.
"""

from __future__ import annotations
from pathlib import Path
import bpy
from mathutils import Vector

REPO_ROOT = Path(__file__).resolve().parents[2]
MODELS_OUT_DIR = REPO_ROOT / "public" / "models"

# Preview colors matching PALETTE_HEX in src/client/world/toon.ts
PREVIEW_PALETTE: dict[str, tuple[float, float, float, float]] = {
    "Body": (0.22, 0.74, 0.97, 1.0),
    "Trim": (0.12, 0.16, 0.23, 1.0),
    "Chrome": (0.80, 0.84, 0.88, 1.0),
    "DeskWood": (0.83, 0.64, 0.45, 1.0),
    "DarkMetal": (0.20, 0.25, 0.33, 1.0),
    "SkinWarm": (0.99, 0.73, 0.45, 1.0),
    "ScreenFrame": (0.06, 0.09, 0.16, 1.0),
    "Screen": (0.04, 0.07, 0.13, 1.0),
    "Glow": (0.22, 0.74, 0.97, 1.0),
}


def reset_scene() -> None:
    """Clears all objects, meshes, and materials for a clean deterministic build."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0


def ensure_material(slot_name: str) -> bpy.types.Material:
    """Gets or creates a named Principled BSDF material matching toon.ts slot names."""
    existing = bpy.data.materials.get(slot_name)
    if existing is not None:
        return existing

    mat = bpy.data.materials.new(name=slot_name)
    mat.use_nodes = True
    rgba = PREVIEW_PALETTE.get(slot_name, (1.0, 0.0, 1.0, 1.0))
    mat.diffuse_color = rgba
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf is not None:
        bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Roughness"].default_value = 0.65
    return mat


def assign_material(obj: bpy.types.Object, slot_name: str) -> None:
    mat = ensure_material(slot_name)
    if obj.data.materials:
        obj.data.materials[0] = mat
    else:
        obj.data.materials.append(mat)


def shade_smooth(obj: bpy.types.Object) -> None:
    bpy.context.view_layer.objects.active = obj
    for poly in obj.data.polygons:
        poly.use_smooth = True


def add_beveled_box(
    name: str,
    size: tuple[float, float, float],
    location: tuple[float, float, float],
    material: str,
    bevel_width: float = 0.035,
    bevel_segments: int = 3,
) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=location)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (size[0], size[1], size[2])
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

    bevel = obj.modifiers.new(name="Bevel", type="BEVEL")
    bevel.width = bevel_width
    bevel.segments = bevel_segments
    bpy.ops.object.modifier_apply(modifier=bevel.name)

    shade_smooth(obj)
    assign_material(obj, material)
    return obj


def add_sphere(
    name: str,
    radius: float,
    location: tuple[float, float, float],
    material: str,
    segments: int = 20,
    rings: int = 14,
) -> bpy.types.Object:
    bpy.ops.mesh.primitive_uv_sphere_add(
        segments=segments,
        ring_count=rings,
        radius=radius,
        location=location,
    )
    obj = bpy.context.active_object
    obj.name = name
    shade_smooth(obj)
    assign_material(obj, material)
    return obj


def add_cylinder(
    name: str,
    radius: float,
    depth: float,
    location: tuple[float, float, float],
    material: str,
    vertices: int = 14,
) -> bpy.types.Object:
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=vertices,
        radius=radius,
        depth=depth,
        location=location,
    )
    obj = bpy.context.active_object
    obj.name = name
    shade_smooth(obj)
    assign_material(obj, material)
    return obj


def set_origin(obj: bpy.types.Object, pivot_xyz: tuple[float, float, float]) -> None:
    """Moves `obj`'s origin to `pivot_xyz` in world space without moving its vertices."""
    cursor = bpy.context.scene.cursor
    prev = cursor.location.copy()
    cursor.location = Vector(pivot_xyz)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    cursor.location = prev


def join_static(objects: list[bpy.types.Object], merged_name: str) -> bpy.types.Object:
    """Joins non-moving meshes into a single object to minimize WebGL draw calls."""
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    merged = bpy.context.active_object
    merged.name = merged_name
    return merged


def export_glb(filename: str) -> Path:
    """Exports the active scene to `public/models/<filename>`."""
    MODELS_OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_path = MODELS_OUT_DIR / filename
    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        export_format="GLB",
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
    )
    print(f"[kit] Exported GLB -> {out_path}")
    return out_path
