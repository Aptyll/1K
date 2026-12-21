# Bases and buildings

Owner: thread "Design faction bases and buildings"

How both cores and every building look, and drawing the ones in the match. A building's id matches its rules.

Next: move the cores to the shared stylized materials when they merge, then replace the placeholder buildings with models.

## The cores

- **Sunhold** (`robot-base`): three dark arms carry pearl armor round a captive sun. Its ring of flames is `robot-sun`,
  which turns (`sun.ts`).
- **Firstfrond** (`nature-base`): a giant fern uncurls round a living seed, with a mane of leaves that shrinks
  into the curl. Three leaves close over the seed.

The heart is the only thing on a core that glows strongly. Each shield is a visual of its own, drawn at the core's
position and heading. Number 1 is nearest the enemy and breaks first. A broken shield stays for 0.25 s, very bright,
and then vanishes, so the blast effect should hide that moment.

For effects, in the model's own space (metres, Y up, facing +Z), before the core's heading:

| | Robots, heading 0.4 | Nature, heading -0.15 |
| --- | --- | --- |
| Centre of the heart | (0, 3.02, 0) | (-0.34, 2.17, -0.03) |
| Radius of the heart | 0.8, or 1.45 with its flames | 0.42 |
| Shields | Armor 0.9 to 4.7 m up, 1.3 to 2.8 m from the axis, at +X, -Z and -X | In front of the heart, at 205, 85 and 325 degrees round it |

`python tools/art/bases.py` builds every model here. It needs `pip install bpy==5.3.1 numpy`. Shade and the heart's
light are painted into the vertex colours until the renderer adds them.
