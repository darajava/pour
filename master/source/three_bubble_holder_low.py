"""Generate the low Jesmonite mould master in millimetres. Requires NumPy."""
from pathlib import Path

import numpy as np

from three_bubble_holder_v2 import HEIGHT as CONCEPT_HEIGHT
from three_bubble_holder_v2 import build_mesh, outer_rings, write_stl


HEIGHT = 65.0
BORE_DIAMETER = 76.0
CAVITY_DEPTH = 50.0


def low_profile(angle):
    rings = outer_rings(angle)
    xy = rings[:, :, :2]
    radius = np.linalg.norm(xy, axis=2)
    height_fraction = rings[:, :, 2] / CONCEPT_HEIGHT
    # Open the upper pinch more than the broad foot so the larger bore fits
    # while the original opposing compression folds remain visible.
    t = np.clip((height_fraction - 0.18) / 0.45, 0, 1)
    offset = 18.5 + 4.8 * t**2 * (3 - 2*t)
    xy *= (0.68 + offset / radius)[:, :, None]
    rings[:, :, 2] *= HEIGHT / CONCEPT_HEIGHT
    return rings


if __name__ == '__main__':
    mesh = build_mesh(low_profile, height=HEIGHT, bore_radius=BORE_DIAMETER / 2,
                      floor=HEIGHT - CAVITY_DEPTH)
    write_stl(Path(__file__).with_name('three-bubble-holder-76mm-low.stl'), mesh)
