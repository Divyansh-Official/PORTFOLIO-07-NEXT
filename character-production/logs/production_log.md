# Production log

Checkpoints, failures and fixes, newest last.

- 2026-12-08 05:06 [M0] Saved character_master_v001.blend: master scene with 12 collections, AgX, 6 cameras, 5 studio lights, preview ground
- 2026-12-08 05:09 [M1] Base human: MPFB male, macros {'gender': 1.0, 'age': 0.5, 'muscle': 0.5, 'weight': 0.45, 'proportions': 0.5}, height macro 0.525 gives 1.747 m, 19158 verts
- 2026-12-08 05:09 [M1] Saved character_master_v002.blend: MPFB base human with preview skin
- 2026-12-08 05:09 [M1] Eyes: sclera/iris/pupil eyeballs and bulged corneas fitted to MPFB eye helpers
- 2026-12-08 05:09 [M1] Saved character_master_v003.blend: eyes and corneas
- 2026-12-08 05:13 [PAUSE] Paused at the user's request after the M1 renders. Done: MPFB 2.0.18 and MediaPipe 1.3.0 installed (the MediaPipe env is 295 MB with its OpenCV/matplotlib dependencies), M0 scene (v001), MPFB base human at 1.747 m (v002), eyes and corneas (v003). Previews rendered to renders/m1_base_preview.png but NOT yet reviewed.
  RESUME HERE: (1) review renders/m1_base_preview.png. Eye radius came out 15.9 mm (real eyeballs are about 12 mm) and IPD 59.1 mm, so check the eyes against the eyelids and shrink them if they poke through. (2) Check the studio light exposure. (3) Close M1 with a checkpoint, then wait for the Reference A photos (and the user's height) before M2 face fitting.
