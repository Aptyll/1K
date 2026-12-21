"""Which clips each nature unit gets."""

import burrsling
import motion
import sickleleaf

UNITS = {  # the clips, and how many degrees to hold the head up so that low horns clear the ground
    "nature-giant": ((motion.Idle, motion.Move, motion.Sweep, motion.Hit, motion.Topple), 0),
    "nature-tank": ((motion.Idle, motion.Trot, motion.Shove, motion.Hit, motion.Death), 14),
    "nature-shooter": (burrsling.CLIPS, 0),
    "nature-runner": (sickleleaf.CLIPS, 0),
}


def use(unit):
    motion.use(*UNITS[unit])
