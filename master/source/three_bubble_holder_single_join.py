"""Preserve the lowered middle belly while fairing the contact with its base."""
from pathlib import Path

import numpy as np

from four_bubble_holder import HEIGHT
from three_bubble_holder_80mm import three_bubbles
from three_bubble_holder_low import BORE_DIAMETER
from three_bubble_holder_v2 import build_mesh, write_stl


def smoothstep(t):
    t = np.clip(t, 0, 1)
    return t**3 * (10 + t*(-15 + 6*t))


def single_join(angle):
    revised = three_bubbles(angle)
    z = revised[:, :, 2]
    cheek = ((1 + np.cos(angle + 2.05))/2)**3
    lower = 28.1 - 5.2*np.cos(angle+2.94) - 1.15*cheek
    upper = 52.3 + 5.4*np.cos(angle+2.60) + 0.7*np.sin(2*angle+0.4)

    # Move the two mating surfaces with a single broad displacement field.
    # Peak displacement sits on the low cheek of the approved middle lobe.
    facing = (1 + np.cos(angle+2.12))/2
    distance = z-lower-3.5
    sag = 4.15*facing**1.5*np.exp(-(distance/12)**2)
    extent = smoothstep(z/lower)*smoothstep((upper-z)/9)
    revised[:, :, 2] -= sag*extent
    return revised


if __name__ == '__main__':
    mesh = build_mesh(single_join, height=HEIGHT, bore_radius=BORE_DIAMETER/2,
                      floor=12.0)
    write_stl(Path(__file__).with_name('three-bubble-holder-12mm-base.stl'),mesh)
