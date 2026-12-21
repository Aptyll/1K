# Nature motion

Idle, move, attack, hit and death for four-legged nature units. Owner: thread "Animate nature unit movement and attacks".

Nature **flows**: a bend travels from the shoulders to the tail, the head leads, steps are uneven, and the mane and
tail arrive late. Robots do the opposite: upright, exact, and still between moves.

    pip install bpy==5.3.1                                        # Python 3.13
    python rig.py MODEL.blend OUT.blend nature-giant              # put every clip on a model, and write OUT.json
    python test_motion.py [MODEL.blend UNIT]                      # feet, ground, loops and jumps

- `motion.py` holds the motion. Each clip is a few curves of (time, value) keys. Legs are solved so planted feet stay
  put, and tail and mane are springs, so their follow-through comes from the body's movement.
- **Units:** `UNITS` in `motion.py` picks the march (`walk` or `trot`) and the attack for each unit id.
- **Attacks:** `shove` pushes with the forehead and neck shield. `hook` drives the horns forward and up at one target. `sweep` cuts a wide arc for units that hit an area.
- **Size:** distances and timing scale with the model, so a bigger creature moves further and slower.
- **Bones a model needs:** root, hips, spine, chest, neck, head, tail_1 to 3, mane_1 to 4, and
  front/back_upper/lower/foot with _L and _R. A jaw is optional. The model faces -Y and stands on Z = 0.
- `src/modules/animation/nature.ts` plays the clips. It has the numbers that `rig.py` prints for each unit, so change both together.
