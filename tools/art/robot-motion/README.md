# Robot motion

Owner: thread "Animate robot unit movement and attacks"

Robot animation, written as code, so timing can be tuned with small, readable changes.

| File | What it does |
| --- | --- |
| `motion.py` | The motion itself: poses over time, springs for loose parts, leg solving. No Blender needed. |
| `keystone.py` | The same motion fitted to the robot tank, with its gate shield and ram fist. |
| `glint.py` | The robot runner: a low sprint, a lunge behind its blade, idle, hit and fall. |
| `glint_shape.py`, `.json` | Measures the runner's joints and outline. Run it again when its model changes. |
| `keystone_rig.py` | Drives a robot's Blender rig. Reads joint positions from the model, so the model may change. |
| `export.py` | Writes the animated `.blend` and `.glb`, with clip lengths, march speed and event times in `motion.json`. |
| `render_keystone.py`, `render.py` | Review clips, close up and from the game's camera angle. |
| `rig.py`, `stage.py` | A plain test robot, a practice target and a neutral stage. |
| `test_motion.py` | Checks feet do not slide, legs reach, soles stay above ground and loops close. |

    pip install bpy==5.3.1 numpy
    python test_motion.py
    python export.py --model piece.blend --out out
    python ../export_glb.py out/piece.blend <module>/content/robot-tank/robot-tank.glb --kind unit
    python export.py --robot glint --model robot-runner-rig.blend --out out
    python render_keystone.py attack out/attack --model piece.blend

How robots move: upright and exact. They move in steps with a hold after each, joints fire from the
ground up, parts stop dead, and only loose mass such as the gate and the shoulder plates rings on.
