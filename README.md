# Agent Office 3D

An interactive 3D Virtual Office for AI Agents built with **Three.js**, **Anime.js**, **TypeScript**, and **Vite**, running cleanly inside **Docker (`node:22-alpine`)**.

## Quick Start (Docker Only — Zero Host Node Install Required)

```bash
docker compose up
```

Then open **http://localhost:5173** in your browser and click **"Click to Enter Office"**.

## Controls

| Input | Action |
| --- | --- |
| **Mouse** | Look around (PointerLock) |
| **W / A / S / D** | Walk & Strafe |
| **Shift** | Sprint |
| **Space** | Jump (with coyote-time & gravity) |
| **F5** | Toggle **First-Person ↔ Third-Person** camera (with smooth Anime.js boom transition & wall-clip pull-in) |
| **E** | Talk to / Assign task to focused AI Agent |
| **Esc** | Close Agent Drawer or release cursor |

## Customizing the Map & Agents

- **Procedural Map & Agent Roster:** Edit [`src/client/world/officeLayout.ts`](./src/client/world/officeLayout.ts) to add rooms, walls, windows, furniture props, or AI agent workstations.
- **Toon Palette:** Edit [`src/client/world/toon.ts`](./src/client/world/toon.ts) to adjust cartoon shading colors across both procedural meshes and `.glb` assets.
- **Blender Script-to-GLB Pipeline:** Author Python generator scripts in [`blender/scripts/`](./blender/README.md) that export `.glb` files into `public/models/`. `ModelRegistry` automatically loads `.glb` outputs when present and falls back to procedural Three.js primitives when absent.

## Running Checks Inside Docker

```bash
docker compose run --rm client npm run typecheck
docker compose run --rm client npm run test
docker compose run --rm client npm run build
```
