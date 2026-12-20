# Silicon Atlas

An interactive, **100% offline** 3D dive from a modern ATX motherboard down to a single FinFET transistor and the silicon crystal lattice — guided by a local AI hardware educator with automatic built-in offline narration.

![Silicon Atlas — ATX Motherboard](docs/screenshots/motherboard.png)

## Highlights

- **8 Interactive Hardware Scales:** Continuously scroll-zoom (or click landmarks) from **The Motherboard → The CPU Package → The Silicon Die → Inside a Core → The Cache Hierarchy → Logic Gates → A Single Transistor → The Silicon Lattice** and scroll right back out.
- **Plane-Angle-Matched Optical Cross-Zoom:** Preserves your viewing angle across adjacent dives with a GPU radial zoom-blur and scale-matched cross-dissolve — no abrupt angle snaps or black fade cuts.
- **100% Procedural PBR Graphics (Zero External Assets / Zero CDNs):**
  - Vendored **Three.js r160** with custom Macro Studio Softbox IBL, 4× MSAA `EffectComposer`, ACES filmic tone mapping, restrained bloom, and dynamic per-level shadow frustums.
  - Procedural 2K PCB textures with Sobel tangent-space normal maps, clearcoat solder mask, baked contact AO, brushed anisotropic metals (`MeshPhysicalMaterial.anisotropy`), thin-film iridescent silicon, and micro-beveled geometry.
  - Physically grounded hardware details: 13-phase VRM with `R22` chokes & mounted copper heatpipe, laser-etched brushed-nickel LGA CPU lid, `A0.` 7-segment POST display, exposed M.2 NVMe SSD, 180-ball solid gold BGA underside array, multi-block CPU die floorplan with 8 L3 SRAM slices, and a conformal tri-gate FinFET with recessed source/drain pockets.
- **Local-First AI Guide + Offline Fallback:** Connects to any local OpenAI-compatible LLM server (e.g. `llama-server` or Basalt on `:8080`) for live `Simple` / `Deep` explanations and Q&A — and automatically switches to built-in `Simple` / `Deep` narrations and topic Q&A when running without an LLM or hosted statically.

## Gallery

| The CPU Package (Delidded) | Package Underside (180-Ball Gold BGA) |
| :---: | :---: |
| ![The CPU Package](docs/screenshots/package.png) | ![180-Ball Gold BGA Underside](docs/screenshots/bga.png) |

| The Silicon Die Floorplan | A Single Transistor (Conformal Tri-Gate FinFET) |
| :---: | :---: |
| ![The Silicon Die](docs/screenshots/die.png) | ![A Single Transistor (FinFET)](docs/screenshots/finfet.png) |

## Quick Start

### Full App (with optional Local AI Guide)

Requires Python 3.11+.

```bash
git clone https://github.com/protoalchemico-arch/silicon-atlas.git
cd silicon-atlas
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS / Linux:
# source .venv/bin/activate

pip install -e .
cp .env.example .env   # optional: configure LLM_BASE_URL / LLM_MODEL
uvicorn backend.main:app --port 8010
```

Open **http://127.0.0.1:8010** in your browser.

- To enable live AI narration and free-form Q&A, run any local OpenAI-compatible server on `http://127.0.0.1:8080/v1` (configured via `.env`).
- Without an LLM server running, the entire 3D experience and built-in `Simple` / `Deep` hardware guide still work automatically.

### Static / No-Backend Mode

Because `frontend/` is pure static HTML/CSS/ES modules with vendored Three.js r160, you can also serve it directly with any static file server (or host `frontend/` on GitHub Pages):

```bash
python -m http.server 8010 --directory frontend
```

## Controls

- **Drag:** Orbit around the current hardware level (try orbiting underneath the CPU Package to inspect the 14×14 gold BGA matrix and underside decoupling cavity).
- **Scroll In Deeply:** Smoothly dive into the next scale level all the way from the motherboard to the FinFET and silicon lattice.
- **Scroll Out:** Seamlessly climb back up through the parent levels.
- **Click Landmarks to Dive:** Click the CPU, Silicon Die, highlighted Core, Load/Store unit, Cache Core, Logic Gates, or FinFET Fin to step inward.
- **Bottom Bar:** Jump to any level, toggle **Tour** mode, or switch the AI Guide between **Simple** and **Deep** depth.

## Project Layout

```text
backend/
  main.py        FastAPI app (/api/health, /api/levels, /api/narrate, /api/ask + static mount)
  levels.py      8 level definitions and educator prompts
  llm.py         OpenAI-compatible local LLM client
  config.py      Environment configuration (.env / .env.example)
frontend/
  index.html     Import map + glassmorphism HUD shell
  app.js         Three.js r160 PBR scenes, studio IBL, optical cross-zoom, offline guide
  styles.css     Dark glassmorphism theme
  vendor/        Vendored Three.js r160 + addons (100% offline)
```

## License

[MIT](LICENSE)
