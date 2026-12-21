# Silicon Atlas — Handoff Brief (Phase 2)

A guided 3D dive from a motherboard down to a single FinFET transistor and the
silicon atom lattice, narrated and Q&A'd by a **local** LLM. Built as a
portfolio piece: every byte runs offline.

**Status (2026-12-20, Phase 2):** commit `02600ba` ("photorealistic hardware
detail, seamless optical zoom, offline guide, README") was end-to-end tested
from a fresh GitHub clone: boots clean, all 8 levels render, scroll-dive
navigation, live narration/Q&A, and the offline-guide fallback all work.
This brief lists the **prioritized fixes** that close the gap between what the
app claims (README, deep narration) and what it actually renders.

---

## Verified working — do not regress

- Fresh clone boots with **zero CDN/vendor gaps**; every import resolves
  against `frontend/vendor/` (incl. the zoom-blur `ShaderPass`).
- **Scroll-dive navigation:** per-level `diveInDist`/`diveOutDist` thresholds +
  camera min/max distance + 260 ms scroll window + 920 ms dive cooldown;
  board→package dive verified live.
- **Offline guide mode:** with no backend, the health pill reads "offline guide
  mode" and built-in narration ("GUIDE · OFFLINE") loads. Verified.
- Narration + Ask stream from local qwen4; health pill "local model ready".
- BGA count is structurally correct: 14×14 grid minus central 4×4 = 180
  ("FCBGA-180" silkscreen, app.js ~963).
- View offset (372 px, skipped < 720 px), `?debug=1` hook, shadow traverse,
  bloom chain, die floorplan (8 L3 slices verified), POST display, silkscreen.

## Hard constraints

1. **100% offline.** No CDN imports, ever. Any new three.js addon must be
   downloaded into `frontend/vendor/` at the **r160** revision
   (`https://unpkg.com/three@0.160.0/examples/jsm/...`) and resolved through
   the existing import map. Addons' relative imports must keep their directory
   layout intact.
2. **Stay on three.js r160.** Newer revisions carry breaking changes
   (lighting units, color management defaults). Vendor addons against r160 only.
3. **Don't touch the backend contract** — `/api/narrate`, `/api/ask`, and the
   educator prompts in `levels.py`. Graphics/frontend only.
4. **Accuracy over prettiness.** Hand-built geometry stays physically correct.
   Never let a visual upgrade turn this into a plausible-looking but wrong
   chip. Stylizations (e.g. charge carriers riding above the fins) must stay
   legible as stylizations.
5. **Narration–geometry consistency (NEW).** The deep narration (app.js ~2885)
   and the README describe a conformal tri-gate with recessed source/drain
   pockets. The scene must match the words — or the words must be softened to
   match the scene. A reviewer reading the guide and looking at the model must
   never find a contradiction.
6. **Performance budget:** 60 fps on an RTX 5070 Ti at 1080p; the bloom chain
   + 2048 px shadow map are the current heaviest items.

## Fix list (priority order)

### Fix 1 — Rebuild the FinFET (title scene; biggest credibility win)
**Anchor:** `buildTransistor()` — `frontend/app.js:2238`.
**Current state (live-tested):** gate is a box sitting *on top of* the fin;
source/drain are *raised* trapezoid bumps; fin/substrate interpenetration.
**Target — a physically correct tri-gate:**
- High-aspect-ratio thin silicon fin standing up out of the substrate.
- Gate stack **conformal around three faces** of the fin: ultra-thin high-k
  dielectric liner, then replacement-metal-gate (RMG) fill. Hand-buildable as
  three panels following the fin profile plus a top cap — no CSG needed.
- Source/drain: **epitaxial pockets recessed into the substrate** around the
  fin base (trench + raised epi fill), not bumps sitting on the surface.
- Keep the charge carriers as a legible stylization (constraint 4).

**Acceptance:** screenshots of the transistor level from the default camera and
one orbit angle show the gate visibly wrapping the fin sides and recessed S/D;
the deep narration (~2885) and README line 14 are literally true.

### Fix 2 — README truth pass (mandatory final step)
**Anchor:** `README.md:13-14, 23`.
Audit every claim against the actual render: "procedural 2K PCB textures with
Sobel tangent-space normal maps", "clearcoat solder mask", "baked contact AO",
"brushed anisotropic metals", "laser-etched LGA CPU lid", "exposed M.2 NVMe
SSD", "tri-gate conformal FinFET with recessed source/drain pockets", and the
level-table names.
**Rule:** every claim that survives must be visible in a screenshot. Whatever
Fix 3 does not deliver, soften the wording for. Overclaiming costs more trust
than underclaiming.

### Fix 3 — Material pass (closes the "flat render" gap)
**Anchors:** material creation (~app.js:54-90), board traces (`buildBoard`),
package lid/IHS.
- `MeshPhysicalMaterial.anisotropy` + `.anisotropyRotation` on brushed metals
  (heatsinks, IHS, heatpipe) — supported in r160.
- Clearcoat on the PCB solder mask (`clearcoat` ~0.4-0.6, low
  `clearcoatRoughness`).
- Procedural normal map: render the trace layout to a canvas, Sobel it into a
  tangent-space normal map on the board surface (the README already claims
  this).
- Etched lid: `CanvasTexture` logo/text driving roughness/normal variation —
  the CPU lid currently reads as a glowing rectangle, not etched metal.
- Vary metalness/roughness per material class; add subtle contact-AO darkening
  at component feet.
Budget: prefer texture-level fixes over geometry adds; keep the 60 fps target.

### Fix 4 — Defect sweep (~1 hour)
- Heatpipe (`buildBoard` ~1209): endpoints float disconnected — connect them
  to the heatsink mounts.
- BGA balls (`buildPackage` ~1756-1777): currently open cylinders with dark
  hollow centres — make `padGeo` half-spheres / squashed spheres.
- Package underside: stray wireframe edge along the substrate top edge.
- Gate/fin interpenetration — resolved by Fix 1.

---

## Run it

```bash
cd C:/Users/Enrico/board-xray
.venv/Scripts/python.exe -m uvicorn backend.main:app --port 8010
```

Open http://127.0.0.1:8010 — requires the local LLM server on
http://127.0.0.1:8080 (model `qwen4`; Basalt or llama-server both work).
The UI degrades gracefully to offline-guide mode without it.

## Architecture

```
backend/
  main.py      FastAPI app. Routes: /api/health, /api/levels,
               /api/narrate, /api/ask  + static mount of frontend/
  levels.py    8 levels (board, package, die, core, cache, gates,
               transistor, atoms) + educator prompts. THE SOUL — voice,
               accuracy, depth tiers. FROZEN.
  llm.py       OpenAI-compatible chat() + health() against the local server.
  config.py    Env-driven settings (.env / .env.example). No auth.
frontend/
  index.html   Import map: "three" -> ./vendor/three.module.js,
               "three/addons/" -> ./vendor/. DOM shell.
  app.js       All 3D: scene setup, lighting, post-processing (incl. the
               zoom-blur transition pass), scroll-dive navigation with
               per-level camera limits, 8 scene builders, label projection,
               AI-guide wiring + offline fallback, ?debug=1 test hook.
  styles.css   Dark glassmorphism theme. Palette: --accent #53e8d8.
  vendor/      three.js r160 + addons. NEVER import from a CDN.
```

### Backend contract (frozen — do not change shapes)

- `POST /api/narrate` `{"level_id": "...", "depth": "simple"|"deep"}` ->
  `{"text": "..."}` — streams a guide monologue for the level.
- `POST /api/ask` `{"level_id", "depth", "question"}` -> `{"answer": "..."}`.
- Narration is typed out client-side; the typewriter in the guide box is
  intentional.

## Testing notes

- The project is a git repo; baseline = `02600ba` + this brief. Review every
  change with `git diff`; `git checkout -- .` restores the baseline.
  **Commit each fix separately** so they can be reviewed/reverted per item.
- Append `?debug=1` to expose `window.__atlas`
  (`goToLevel`, `next`, `prev`, `camera`, `scene`, `controls`,
  `clickables`, `current`). Inert in normal use.
- Hard-reload with cache disabled (Ctrl+Shift+R) after editing `app.js` — the
  browser caches the module aggressively.
- After any scene-builder change, check all 8 levels — the shadow traverse and
  composer are global; a crash in one builder breaks navigation everywhere.
- All vendor files must serve 200 from the app:
  `curl http://127.0.0.1:8010/vendor/postprocessing/EffectComposer.js`.
- After Fixes 1+2: re-screenshot the transistor level and confirm that
  README, deep narration, and geometry all agree.