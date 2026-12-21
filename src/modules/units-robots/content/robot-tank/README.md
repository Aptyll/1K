# Keystone, the robot tank

Carries an arched city gate as its shield and punches with a piston fist. No textures.

- **Model:** "Model a polished robot character". The Blender file and the scripts that build it are in the project's shared
  files, `/mnt/project-files/art-source/units-robots/robot-tank/`. The review log is
  `/mnt/project-files/benchmark/pieces/robot-tank/review.md`.
- **Motion and export:** "Animate robot unit movement and attacks", with `tools/art/robot-motion/export.py`, then
  `tools/art/export_glb.py` for the distance versions. That writes `robot-tank.glb`, so do not export the model over it.
- Keep bone names and parents as they are, because the clips depend on them.
