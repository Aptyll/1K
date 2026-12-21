"""Where things stand on the nature half. Blender axes: +Y is away from the camera."""
import math
# one 24 m stretch, repeated along the field. Building plots (|y| 7.8 to 12.4) stay open: only grass at their edges.
BACK=[("tree_large",3.6,16.2,0,1.0),("fern",5.8,14.0,.4,1.0),("boulder",1.2,14.0,.6,.85),("sprouts",6.9,13.3,0,1.1),("tree_small",8.6,17.0,0,1.1),
      ("outcrop",12.6,16.9,.2,.9),("fern",14.6,14.3,1.1,.85),("tree_medium",18.6,15.6,0,1.05),("tree_small",21.6,17.2,0,1.15),("boulder",20.6,13.9,2.2,.7),("fern",22.6,14.4,2,1.05)]
FRONT=[("fern",3.0,-14.0,.7,.85),("sprouts",4.8,-13.3,0,.9),("boulder",11.6,-14.4,2.0,.55),("fern",13.2,-13.5,.2,.7),("fern",20.8,-14.2,2.1,.85)]
GRASS=[(2.2,13.2,5,1.3,.4),(9.6,14.6,5,1.2,.7),(16.4,13.4,4,1.0,.3),(23.0,16.0,4,.8,.8),(6.4,18.2,4,1.6,.4),(15.8,18.0,4,1.2,.5),(4.2,-13.2,5,1.2,.4),(12.0,-13.4,5,1.2,.3),(20.4,-13.1,4,1.0,.3)]
STRETCH = 24
def dressing():
    import numpy as np
    r = np.random.default_rng(4); yield from BACK + FRONT
    for x, y, n, sx, sy in GRASS:
        for _ in range(n): yield ("grass", x + sx * r.uniform(-1, 1), y + sy * r.uniform(-1, 1), r.uniform(0, 6.28), r.uniform(.8, 1.3))
def items(x0, x1):
    for i in range(int((x1 - x0) / 4)):
        x = x0 + 2 + 4 * i; yield ("road_" + "abc"[i % 3], x, 0, 0, 1); yield ("curb", x, 6.5, 0, 1); yield ("curb", x, -6.5, math.pi, 1)
    for i in range(int((x1 - x0) / 12)): yield ("yard", x0 + 6 + 12 * i, 13, 0, 1); yield ("yard", x0 + 6 + 12 * i, -13, 0, 1)
    yield ("roots", 0, 0, 0, 1)
    for b in range(int((x1 - x0) / STRETCH)):
        for n, x, y, a, s in dressing(): yield (n, x0 + STRETCH * b + x, y, a, s)
