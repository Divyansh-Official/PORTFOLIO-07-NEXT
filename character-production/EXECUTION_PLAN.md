# Digital Double: Execution Plan

_Prepared 2026-12-08. Status: M0 done; M1 paused before the preview review (see logs/production_log.md). Reference A photos are still needed for M2._

## 1. Inspection results

| Area | Finding | Impact |
|---|---|---|
| Blender | 5.3.0 at `/Applications/Blender.app`. The open session is an unsaved default scene (cube, camera, light). | Nothing there needs preserving. All work goes into new files in this folder, and nothing is ever saved over. |
| Blender MCP | Not connected. No MCP servers are configured in Claude Code or the desktop app. | Not needed. I drive Blender through its Python API (headless runs checked with renders) and open checkpoints in your Blender window for review. |
| Hardware | Apple M5, 10-core GPU (Metal 4), 24 GB RAM, 627 GB free. Cycles GPU rendering works. | Enough for 4K bakes, hair and cloth. Long simulations run in the background. |
| Bundled tools | Rigify, glTF, FBX, procedural hair assets (curl, clump, frizz), sculpt brushes. | Rigging, export and grooming need no extra installs. |
| Missing | MPFB 2.0.18 (MakeHuman for Blender): 46 MB from extensions.blender.org, supports Blender 4.2+, GPL-3 code with CC0 assets. MediaPipe 1.3.0: 36.9 MB from PyPI. | Needs your approval (section 8). |
| Portfolio | Next 16.2.4, React 19.2.4. three 0.184 is already installed and used directly through hooks (`src/hooks/use3dElement.ts`). No React Three Fiber. A `MobileGate` component exists. | See the web stack decision in section 3. |
| References | Reference B (character sheet, 1212×1298) saved to `references/`. **Reference A (real photos) was not provided.** | Face work is blocked until it arrives. |

## 2. Quality target, honestly

What will be delivered and tested:
- A complete, anatomically correct body, including under the clothes. Eyes, teeth, tongue, brows and lashes are separate meshes. Clean quad topology with facial edge loops, and UVs.
- Every garment as its own mesh and material. Hiding the clothes leaves a complete body.
- A Rigify rig: IK/FK arms, leg IK, foot roll, fingers, spine, neck, head, eye look-at and jaw. Facial shape keys, and 8 animation clips.
- Curly hair, beard and moustache as curve grooms for Blender renders, plus hair cards for the web.
- Skin with subsurface scattering and baked albedo, roughness, normal and AO maps (4K masters, 1–2K for the web).
- GLB and FBX exports with re-import tests, and the particle assembly running in your portfolio.

What is not promised:
- **Film or AAA photorealism.** Those characters rely on head scans, scanned skin textures and hand sculpting. I work through scripts and renders, so expect a realistic game-character look. The reports will describe it that way.
- **Exact likeness from photos alone.** Photos give reliable proportions. A 3D head scan gives true shape and real skin detail, and is the single biggest quality upgrade available (section 8).
- **Motion-capture-quality walk and run.** Without mocap, these are keyframed cycles: clean, but simpler than captured motion.
- **The web version matching Blender renders.** The site uses hair cards and cloth baked into the mesh, because strand hair and live cloth can't hold 60 fps on phones.

## 3. Pipeline decisions

| Decision | Choice | Why |
|---|---|---|
| Anatomical base | MPFB2 parametric human, fitted to you | Correct anatomy, hidden geometry, animation-ready topology, UVs and a Rigify-compatible skeleton. It is the starting topology, not a stand-in: the face and body get fitted to your references. A body built from raw script geometry would look like a mannequin. |
| Face fitting from photos | MediaPipe face landmarks (run locally), then solve MPFB's face shape targets, then fix the remaining differences with a local deformation, then project skin detail from the photos | A measurable fit against your photos instead of eyeballing. Runs on this Mac and uploads nothing. |
| Face fitting from a scan (if you provide one) | Align and wrap the MPFB head onto the scan, then bake the scan's texture onto MPFB's UVs | The standard scan-to-character workflow. Keeps the clean topology and the rig. |
| Privacy | No external services (Mixamo, AI 3D generators, cloud fitting) | Your photos stay on this Mac. `references/` is git-ignored. |
| Clothing | Shells offset from the body and garment panels, Solidify for thickness, then seams, pockets, collar and hems, then a cloth simulation settled on a body collider and applied | Separate wearable meshes that fit without intersections and stay riggable. |
| Graphics | "05" and the sleeve stripes as texture decals in the shirt's UVs | Crisp at any size and cheap on the web. The sneakers get the colourway but no brand logo. |
| Pose | Model in A-pose. The hands-in-pockets look becomes an animation pose. | A-pose deforms best when rigging. |
| Web assets | Only optimized files go in `public/`. Masters stay in `character-production/`. | Keeps the repo and deploys light. The brief lists `character_master.glb` under `public/`, but it is too heavy for a website, so it stays here. |
| Web stack | Vanilla three.js in a hook, matching your existing 3D code | One 3D approach in the codebase and no new runtime dependency. Say if you'd rather use React Three Fiber. |

## 4. Reference B notes (outfit and build)

- Build: slim to average, medium height, relaxed stance.
- T-shirt: black, oversized with dropped shoulders, ribbed crew collar, red block "05" on the front and back, two red stripes on each sleeve.
- Trousers: dark brown, loose straight leg, belt loops, flapped cargo pockets on both thighs, stacking at the ankles.
- Sneakers: white low-tops with grey overlays (toe, heel, side panel), white laces and soles.
- Watch: black analogue with a black strap, on the left wrist.
- Hair: tight, voluminous curls on top, tapered shorter at the sides and back. Beard: short and full, joined to the moustache.
- The sheet is painted and slightly stylized: outlines, a reddish tint in the hair, and a face that varies between panels. Face, hair colour and skin tone will come from Reference A.

## 5. Milestones and dependencies

| # | Milestone | Needs | Produces | Gate |
|---|---|---|---|---|
| M0 | Project setup: folders, log, master .blend with the 12 collections, AgX colour, six cameras, studio lights, preview ground | none | `blend/character_master_v001.blend` | |
| M1 | Base human: install MPFB, build a male base matched to Reference B's proportions, add eyes, teeth, tongue, brows and lashes | install approval | base checkpoint, turntable renders | |
| M2 | Face identity: fit to Reference A. Head previews (front, ¾ both sides, both profiles, neutral and smiling) beside your photos | M1, Reference A | head preview sheet | **G1: you approve the face** |
| M3 | Skin, eye and teeth materials; 4K bakes | G1 | `textures/skin`, `textures/eyes` | |
| M4 | Hair, beard and brow grooms; hair cards for the web | G1 | `04_HAIR_GROOM` | G2: look-dev review |
| M5 | Clothing: T-shirt, cargo trousers, sneakers (left and right), watch. Cloth settle and intersection checks | G1 | collections 05–08 | G3: outfit review |
| M6 | Topology and UV checks, high/low-poly split, normal and displacement bakes | M3–M5 | `character_high_poly.blend`, `character_low_poly.blend` | |
| M7 | Rig, weights and facial shape keys; deformation test in 8 poses | M6 | `character_rigged.blend` | G4: pose sheet review |
| M8 | Clips: idle/breathing, look-around, wave, turn, walk, run, smile, talk | M7 | `character_animations/` | |
| M9 | Exports: master GLB, optimized GLB (Meshopt plus WebP/KTX2 textures), FBX. Re-import tests and particle targets | M8 | `public/models`, `public/particles` | |
| M10 | Website: particle assembly, materialization, interactive hero, quality levels, reduced motion, fallback. Performance tests in the browser | M9 (can be prototyped on M1's base) | working demo in the portfolio | |
| M11 | QA (all 18 checks), final renders, production report, asset manifest, implementation guide | all | final delivery | G5: sign-off |

After G1, M3, M4 and M5 can be interleaved. M10 can be prototyped early against the base export and switched to the final character when M9 lands.

## 6. Particle assembly design

- **Targets:** points sampled on the final mesh in proportion to surface area, each with a position, a normal and a colour taken from the skin and clothing maps. Three densities (about 120k, 50k and 15k points) stored as a compact Float32 `.bin`. The file is small, so it loads before the character.
- **Motion:** instanced particles, with all motion computed in the vertex shader from one progress value. Particles start scattered along the screen edges and at near and far depths, then swirl through curl noise, are pulled towards their targets, and settle. Each particle has its own delay, size and spin.
- **Progressive loading:** the particles start assembling from the `.bin` while the GLB downloads. When it's ready, a dissolve shader reveals the mesh, the particles fade, and a highlight sweeps across the body.
- **After assembly:** an idle breathing loop. The head and eyes follow the cursor within limits and with smoothing, and the body turns slightly.
- **Performance:** a GPU check sets the particle count and caps the pixel ratio at 1.5–2. Rendering pauses when the hero is off-screen or the tab is hidden. With `prefers-reduced-motion` set, the character simply fades in. Devices without WebGL 2 get a static render.

## 7. Working rules

- A checkpoint after every milestone (`blend/character_master_v###.blend`). Nothing is overwritten.
- One small, re-runnable script per operation in `scripts/`.
- Failures and fixes are logged in `logs/production_log.md`.
- Nothing is reported as done until it has been rendered, exported or tested.

## 8. What I need from you

1. **Reference A photos:** front (neutral), front (smiling), ¾ left, ¾ right, left profile, right profile, and the top and back of your hair if possible. Even daylight, no filters, no glasses, phone at eye level about 1–1.5 m away, hair as you normally wear it.
2. **Optional but recommended:** a phone head scan (for example RealityScan, KIRI Engine or Polycam), exported as OBJ or GLB with its texture.
3. **Install approval:** MPFB 2.0.18 (46 MB, from extensions.blender.org) and MediaPipe 1.3.0 (36.9 MB from PyPI, plus Google's face model of about 4 MB), installed into an isolated environment inside this folder.
4. **Budget:** this is a long job, likely several sessions. Each gate is a natural place to stop.
