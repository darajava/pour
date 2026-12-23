"""Roll the 12 mm-base holder's top bubble into its 76 mm bore."""
from pathlib import Path

import numpy as np

from four_bubble_holder import HEIGHT
from three_bubble_holder_low import BORE_DIAMETER
from three_bubble_holder_single_join import single_join, smoothstep
from three_bubble_holder_v2 import SECTORS, mesh_from_rings, write_stl


FLOOR = 12.0


def crown_rings(shoulder_tuck=0.6, lip_depth=7.0):
    angle = 2*np.pi*np.arange(SECTORS)/SECTORS
    direction = np.column_stack((np.cos(angle), np.sin(angle)))
    outer = single_join(angle)
    z = outer[:, :, 2]
    # Tuck the upper shoulder in gradually, above the highest contact.
    outer[:, :, :2] -= (shoulder_tuck*smoothstep((z-68)/(HEIGHT-68)))[:, :, None]*direction

    bore = BORE_DIAMETER/2
    radius = np.linalg.norm(outer[-2:, :, :2], axis=2)
    crest = radius[-1]
    # At the crest the tangent is horizontal. Match its curvature with the
    # first three controls of a quartic Bezier on the inside of the lip.
    curvature = 2*(HEIGHT-z[-2])/(radius[-2]-crest)**2
    reach = (crest-bore)/2
    drop = 4/3*curvature*reach**2
    rings = list(outer)
    for t in np.linspace(0, 1, 49)[1:]:
        u = 1-t
        # The last three controls lie on the bore and ease into its straight wall.
        r = bore + u**4*(crest-bore) + 4*u**3*t*(crest-reach-bore)
        h = HEIGHT - (6*u*u*t*t*drop + lip_depth*(4*u*t**3*(4.5/7) + t**4))
        rings.append(np.column_stack((r[:, None]*direction, h)))
    rings.append(np.column_stack((bore*direction, np.full(SECTORS, FLOOR))))
    return rings


def rounded_crown():
    return mesh_from_rings(crown_rings(), FLOOR)


if __name__ == '__main__':
    write_stl(Path(__file__).with_name('three-bubble-holder-rounded-crown.stl'), rounded_crown())
