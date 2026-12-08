# Script-First Blender Asset Pipeline

Most of the 3D Virtual Office is built procedurally in Three.js code from primitives (`src/client/world/`).
Custom organic or hero 3D models (characters, mascots, bespoke props) are authored as **Python scripts** in `blender/scripts/` — never edited manually by hand — and compiled headlessly into `.glb` artifacts inside `public/models/`.

| Path | Purpose |
| --- | --- |
| `blender/scripts/kit.py` | Shared `bpy` helper kit: scene reset, named material slots, beveled shapes, pivot alignment (`set_origin`), static mesh merging, and glTF export |
| `blender/scripts/build_agent_avatar.py` | Builds the seated cartoon AI agent model and exports `public/models/agent_default.glb` |

## Conventions (`src/client/world/toon.ts` + `ModelRegistry.ts`)

1. **Units & Facing:** Meters. Blender is `+Z` up; build models facing **`-Y`** in Blender so glTF export (`+Y` up) turns them into **`+Z` forward, `+X` left** in Three.js.
2. **Materials are Slot Names:** Three.js repaints every imported `.glb` at runtime via `paintModel()` in `src/client/world/toon.ts` using material names (`Body`, `Trim`, `Chrome`, `DeskWood`, `DarkMetal`, `SkinWarm`, `Screen`, `Glow`, etc.). Any unrecognized material name is painted **bright magenta (`#ff00ff`)** so typos stand out immediately.
3. **Pivots & Draw Calls:**
   - Moving parts (`head`, `left_arm`, `right_arm`, `chair_seat`) stay separate `snake_case` objects with their origin placed at their rotation pivot (`kit.set_origin`).
   - Static parts merge via `kit.join_static(...)` so each prop costs one draw call per material rather than one per part.
4. **Canvas Screens:** Any surface driven by a live `THREE.CanvasTexture` gets material name `Screen` and clean `0..1` UVs.
5. **Graceful Fallback:** If `public/models/<name>.glb` has not been compiled yet, `ModelRegistry.loadOrFallback()` automatically renders the procedural Three.js primitive version from `src/client/world/` or `AgentEntity.ts`.

## Running a Build Script

With Blender (4.x / 5.x) installed locally:

```bash
blender --background --factory-startup --python blender/scripts/build_agent_avatar.py
```

Or via Docker (without installing Blender on WSL):

```bash
docker run --rm -u "$(id -u):$(id -g)" -v "$PWD":/work -w /work \
  linuxserver/blender:latest \
  blender --background --factory-startup --python blender/scripts/build_agent_avatar.py
```
