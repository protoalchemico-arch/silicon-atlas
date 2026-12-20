# Silicon Atlas — Handoff Brief

A guided 3D dive from a motherboard down to a single FinFET transistor and the
silicon atom lattice, narrated and Q&A'd by a **local** LLM. Built as a
portfolio piece: every byte runs offline.

**Status (2026-12-20):** v1 complete + graphics pass landed (IBL environment
lighting, ACES tone mapping, bloom post-processing, soft shadows, animated
signal pulses / charge carriers / thermal lattice vibration). All 8 levels
verified rendering correctly. The suggestions below are the *next* tier.

---

## Run it

```bash
cd C:/Users/Enrico/board-xray
.venv/Scripts/python.exe -m uvicorn backend.main:app --port 8010
```

Open http://127.0.0.1:8010 — requires the local LLM server on
http://127.0.0.1:8080 (model `qwen4`; Basalt or llama-server both work).
The UI degrades gracefully (health pill goes red) but narration/Q&A need it.

## Architecture

```
backend/
  main.py      FastAPI app. Routes: /api/health, /api/levels,
               /api/narrate, /api/ask  + static mount of frontend/
  levels.py    8 levels (board, package, die, core, cache, gates,
               transistor, atoms) + educator prompts. THE SOUL — voice,
               accuracy, depth tiers. FROZEN.
  llm.py       OpenAI-compatible chat() + health() against the local server.
  config.py    Env-driven settings (.env / .env.example). No auth — local
               server needs none.
frontend/
  index.html   Import map: "three" -> ./vendor/three.module.js,
               "three/addons/" -> ./vendor/. DOM shell (topbar, guide panel,
               nav bar).
  app.js       ~980 lines. All 3D: scene setup, lighting, post-processing,
               8 scene builders, label projection, AI-guide wiring,
               ?debug=1 test hook. THE GRAPHICS FILE.
  styles.css   Dark glassmorphism theme. Palette: --accent #53e8d8,
               --accent-2 #4cc9f0, bg #05070d..#0a0f1a.
  vendor/      three.js r160 + addons (controls, postprocessing, shaders,
               environments). NEVER import from a CDN — see constraints.
```

### Backend contract (frozen — do not change shapes)

- `POST /api/narrate` `{"level_id": "...", "depth": "simple"|"deep"}` ->
  `{"text": "..."}` — streams a guide monologue for the level.
- `POST /api/ask` `{"level_id", "depth", "question"}` -> `{"text": "..."}`.
- Narration is typed out client-side; the typewriter in the guide box is
  intentional.

## Hard constraints

1. **100% offline.** No CDN imports, ever. Any new three.js addon must be
   downloaded into `frontend/vendor/` at the **r160** revision
   (`https://unpkg.com/three@0.160.0/examples/jsm/...`) and resolved through
   the existing import map. Addons' relative imports (`./Pass.js`,
   `../shaders/...`) must keep their directory layout intact.
2. **Stay on three.js r160.** Newer revisions carry breaking changes
   (lighting units, color management defaults) that would silently alter
   every scene. Vendor addons against r160 only.
3. **Don't touch the backend contract** — `/api/narrate`, `/api/ask`, and the
   educator prompts in `levels.py`. Graphics only.
4. **Accuracy over prettiness.** The FinFET (thin fin, conformal gate,
   source/drain pockets, gate oxide) and the die floorplan are hand-built to
   be *physically correct*. Never let a visual upgrade turn this into a
   plausible-looking but wrong chip. If a detail is a stylization (e.g.
   charge carriers riding above the fins), keep it legible as a
   stylization.
5. **Performance budget:** must hold 60 fps on an RTX 5070 Ti at 1080p;
   the bloom chain + 2048px shadow map are the current heaviest items.

## Current graphics pipeline (app.js)

- **Renderer:** ACES filmic tone mapping (exposure 1.12), PCF soft shadows,
  opaque backdrop `0x060a12` + `FogExp2(0x060a12, 0.006)` for depth.
  (The backdrop is opaque on purpose — bloom composites against the frame
  buffer; don't revert to a transparent canvas.)
- **IBL:** `RoomEnvironment` -> PMREM -> `scene.environment`. Direct lights
  are rebalanced around it (ambient 0.22, hemi 0.28, key 1.9 w/ 2048 shadow
  map covering +/-22 units, cyan rim 0.6).
- **Post chain:** `EffectComposer` = RenderPass -> UnrealBloomPass
  (strength 0.55, radius 0.5, threshold 0.6) -> OutputPass. Threshold 0.6
  keeps diffuse surfaces clean; only emissives (chip glows, pulses,
  carriers, dopant) bloom. Tune these three numbers before adding passes.
- **Shadows:** enabled per-mesh in `goToLevel()` — opaque meshes cast +
  receive; transparent shells (cache levels, gate oxide) are excluded
  because they'd cast solid-looking shadows.
- **Animations:** board trace pulses (4 dots), FinFET charge carriers
  (12 spheres along the fins), lattice thermal vibration (64 atoms),
  emissive pulses on clickable chips, gate glow pulse.
- **View offset:** `camera.setViewOffset(...)` shifts the projection 372 px
  left so the AI Guide panel never occludes the model (skipped below 720 px
  viewport width). Post-processing is screen-space and does not disturb
  this — keep it that way when adding passes.

## Suggested next upgrades (priority order)

1. **Detail geometry** (biggest visual win remaining):
   - Die floorplan: real block layout (compute tiles, cache banks, IO
     rings) instead of the current abstract slabs.
   - PCB: copper pour texture / silkscreen lines on the board surface.
   - Package: gold pin/column array (BGA balls) under the substrate.
   - FinFET fidelity: thinner fin, gate fully conformal around the fin,
     source/drain pockets recessed into the substrate.
2. **Motion:** eased camera dives between levels (currently instant
   swap + 280 ms guard); optional subtle depth-of-field on close-ups
   (BokehPass — vendor it the same way).
3. **WebXR:** `renderer.xr.enabled = true` + a "VR" button — the scenes
   are already built at walkable scale; this would let the FinFET be
   viewed inside a headset.

## Testing notes

- The project is a git repo; the initial commit is the verified pre-handoff
  baseline. Review every change with `git diff`; `git checkout -- .` restores
  the baseline if something breaks.
- Append `?debug=1` to expose `window.__atlas`
  (`goToLevel`, `next`, `prev`, `camera`, `scene`, `controls`,
  `clickables`, `current`). Inert in normal use.
- Hard-reload with cache disabled after editing `app.js` — the browser
  caches the module aggressively.
- All vendor files must serve 200 from the app (static mount):
  `curl http://127.0.0.1:8010/vendor/postprocessing/EffectComposer.js`.
- Headless test contexts throttle `requestAnimationFrame`; if a synthetic
  click projects to NaN, call `camera.lookAt(controls.target)` +
  `camera.updateMatrixWorld()` manually before projecting. Production is
  unaffected.
- After any scene-builder change, check all 8 levels — the shadow traverse
  and composer are global; a crash in one builder breaks navigation.
