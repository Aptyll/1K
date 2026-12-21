"""Where things stand on the nature half. Blender axes: +Y is away from the camera."""
import math
# one 24 m stretch, repeated along the field. Building plots (|y| 7.8 to 12.4) stay open: only grass at their edges.
# Few, large, uneven groups, with open ground between them.
BACK=[("tree_large",9.4,14.8,0,1.0),("cluster",14.6,14.9,0,.95),("boulder",12.4,14.2,.6,.8),("tree_small",18.6,17.2,0,1.2),
      ("outcrop",23.4,17.0,.2,.95),("bush",21.4,14.6,1.1,.95),("tree_medium",28.4,16.0,0,1.05),("cluster",30.6,14.4,3.6,.8)]
FRONT=[("bush",10.0,-14.3,.7,.85),("boulder",16.8,-14.6,2.0,.5),("bush",18.4,-13.9,2.6,.7),("bush",28.6,-14.6,4.1,.9)]
GRASS=[(13.0,13.3,3,.8,.2),(20.0,13.6,3,.7,.3),(26.2,14.6,3,.8,.4),(12.2,-13.3,3,.8,.2),(25.6,-13.6,3,.7,.3)]
# The free corner between the gorge and the first building plot, where the camera looks most.
EDGE=[("cluster",9.2,9.8,2.2,1.0),("grass",8.2,8.0,.4,1.2),("grass",10.8,8.2,.1,1.0),("bush",9.4,-9.4,1.0,.8),("grass",11.0,-8.4,.3,1.0)]
GORGE=7  # the first 7 m beside the road stay open: the valley floor ends there in a cliff
STRETCH = 24
def dressing():
    import numpy as np
    r = np.random.default_rng(4); yield from BACK + FRONT
    for x, y, n, sx, sy in GRASS:
        for _ in range(n): yield ("grass", x + sx * r.uniform(-1, 1), y + sy * r.uniform(-1, 1), r.uniform(0, 6.28), r.uniform(.8, 1.3))
def items(x0, x1):
    for i in range(int((x1 - x0) / 4)):
        x = x0 + 2 + 4 * i; yield ("road_" + "abc"[i % 3], x, 0, 0, 1); yield ("curb", x, 6.5, 0, 1); yield ("curb", x, -6.5, math.pi, 1)
    yield ("bank", GORGE, 13, 0, 1); yield ("bank", GORGE, -13, 0, 1)
    for x in range(GORGE + 6, x1 + 6, 12): yield ("yard", x, 13, 0, 1); yield ("yard", x, -13, 0, 1)
    yield ("roots", 0, 0, 0, 1)
    for n, x, y, a, s in (*EDGE, *dressing()):
        if x < x1: yield (n, x, y, a, s)
