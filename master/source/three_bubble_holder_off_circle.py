"""Mould master with the reference silhouette carried through the cavity and lobes."""
from pathlib import Path

import numpy as np

from three_bubble_holder_continuous_curves import continuous_curves
from three_bubble_holder_low import BORE_DIAMETER
from three_bubble_holder_mould_foot import mould_master
from three_bubble_holder_v2 import SECTORS, write_stl


def off_circle_body():
    vertices, faces = continuous_curves()
    rings = vertices[:-2].reshape(-1, SECTORS, 3)
    bore = rings[-1, :, :2].copy()
    angles = np.arctan2(bore[:, 1], bore[:, 0])
    direction = bore/np.linalg.norm(bore, axis=1)[:, None]

    # Cosine/sine pairs fitted to the reference's half-tone boundary,
    # centred on its area centroid, with +Y towards the top of the image.
    coefficients = np.array([
        [0.006528, -0.002901], [-0.365344, 0.740993], [0.044721, -0.113858],
        [-0.285121, -0.563711], [0.169653, -0.063200], [0.093965, 0.120913],
        [0.087088, 0.009810],
    ])
    phase = angles[:, None]*np.arange(1, len(coefficients)+1)
    radius = 37.992226 + np.cos(phase)@coefficients[:, 0] + np.sin(phase)@coefficients[:, 1]
    target = radius[:, None]*direction
    area = np.sum(target[:, 0]*np.roll(target[:, 1], -1)-target[:, 1]*np.roll(target[:, 0], -1))/2
    target *= np.sqrt(np.pi*(BORE_DIAMETER/2)**2/area)

    # Translate each complete vertical profile by one vector. The taper is
    # entirely inside the cylindrical foot and disappears when the foot is fitted.
    distance = np.linalg.norm(rings[:, :, :2], axis=2)
    rings[:, :, :2] += np.clip(distance/30, 0, 1)[:, :, None]*(target-bore)
    return vertices, faces


if __name__ == '__main__':
    write_stl(Path(__file__).with_name('cloud-holder-off-circle.stl'), mould_master(off_circle_body))
