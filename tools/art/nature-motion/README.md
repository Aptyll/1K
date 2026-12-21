# Nature motion

Idle, move, attack, hit and death for nature's units. Owner: thread "Animate nature unit movement and attacks".

Nature **flows**: a bend travels from the shoulders to the tail, the head leads, steps are uneven, and the mane and
tail arrive late. Robots do the opposite: upright, exact, and still between moves.

    pip install bpy==5.3.1                                        # Python 3.13
    python rig.py MODEL.blend OUT.blend nature-giant              # put every clip on a model, and write OUT.json
    python test_motion.py [MODEL.blend UNIT]                      # feet, ground, loops and jumps

- `motion.py` holds the maths, and the clips of the two big units. Each clip is a few curves of (time, value) keys. Legs are solved so planted feet stay
  put, and tail and mane are springs, so their follow-through comes from the body's movement.
- `burrsling.py` holds the shooter's clips: a bound, and a throw that whips the tail over its head.
- `sickleleaf.py` holds the runner's clips: a grounded sprint, and two blades that cross in front of its head.
- **Units:** `UNITS` in `units.py` picks the clips for each unit id.
- **Attacks:** `Shove` pushes the whole body through the forehead and neck shield. `Attack` drives the horns forward and up at one target. `Sweep` cuts a wide arc.
- **Size:** distances and timing scale with the model, so a bigger creature moves further and slower.
- **Bones a model needs, on four legs:** root, hips, spine, chest, neck, head, tail_1 to 3, and
  front/back_upper/lower/foot with _L and _R. A jaw, mane_1 to 4, and a hand and burr on the tail are optional. The model faces -Y and stands on Z = 0.
- **On two legs:** root, hips, chest, head, tail, leg_upper/lower/foot, arm_upper/lower and blade, with _L and _R.
- `src/modules/animation/nature.ts` plays the clips. It has the numbers that `rig.py` prints for each unit, so change both together.
