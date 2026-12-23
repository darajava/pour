"""Cloud mould master with a centred 70 mm foot and a 5 mm body lift."""
from pathlib import Path

import numpy as np

from three_bubble_holder_continuous_curves import continuous_curves
from three_bubble_holder_v2 import SECTORS, mesh_from_rings, write_stl


FOOT_RADIUS = 35.0
LIFT = 5.0


def mould_master(profile=continuous_curves):
    vertices, _ = profile()
    body = vertices[:-2].reshape(-1, SECTORS, 3)
    body[:, :, 2] += LIFT
    radii = np.linalg.norm(body[:, :, :2], axis=2)
    first_full = np.flatnonzero(radii.min(axis=1) > FOOT_RADIUS)[0]

    # Trim the curved underside at the cylinder and stitch directly to it.
    # Follow the existing meridians until they reach the first complete body ring.
    r = np.linspace(FOOT_RADIUS, radii[first_full], 16, endpoint=False)
    collar = np.empty((*r.shape, 3))
    for column in range(SECTORS):
        flank = body[:first_full+1, column]
        for axis in range(3):
            collar[:, column, axis] = np.interp(
                r[:, column], radii[:first_full+1, column], flank[:, axis])

    collar[0, :, :2] *= (FOOT_RADIUS/np.linalg.norm(collar[0, :, :2], axis=1))[:, None]
    ground = collar[0].copy()
    ground[:, 2] = 0
    return mesh_from_rings([ground, *collar, *body[first_full:]], vertices[-1, 2]+LIFT)


if __name__ == '__main__':
    write_stl(Path(__file__).with_name('three-bubble-holder-mould-foot-70mm.stl'), mould_master())
