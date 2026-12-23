"""Generate the low sculpted candle mould master. Dimensions are millimetres."""
from pathlib import Path

import numpy as np

from three_bubble_holder_low import BORE_DIAMETER, CAVITY_DEPTH, HEIGHT
from three_bubble_holder_v2 import build_mesh, write_stl


FOOTPRINT = (113.1015, 106.0773)


def plump_profile(angle):
    # The long middle lobe tips towards the left-front. Its two folds move
    # apart there, while on the far side the same volume is compressed.
    left = np.cos(angle + 2.55)
    right = np.cos(angle + 0.26)
    depth = np.sin(angle)**2
    lower = 22 - 6.4*left + 1.1*np.sin(2*angle + 0.45)
    upper = 43.5 + 6.9*left + 0.9*np.sin(2*angle - 0.65)
    spread = (1 + left)/2
    bottom = 54.2 + 2.7*right - 1.4*depth
    middle = 52.8 + 4.9*left - 0.7*depth
    crown = 50.2 + 2.8*right - 0.8*depth
    low_pinch = 45.4 - 1.7*left
    high_pinch = 44.6 + 0.7*left

    # These are control rings for a cubic B-spline, not mesh edges. The
    # underside of the middle belly hangs down over the base at the front.
    foot = 40.2 + 1.2*right
    stations = [
        (foot-1, 0), (foot, 0), (foot+1, 0),
        (bottom-4, lower*.09), (bottom+0.9, lower*.42),
        (bottom+0.4, lower*.72), (bottom-2.7, lower*.80),
        (low_pinch + .30*(bottom-low_pinch), lower-3.4), (low_pinch-1.0, lower),
        (low_pinch + .18*(middle-low_pinch), lower+0.45),
        (low_pinch + .75*(middle-low_pinch), lower+0.8-2.3*spread),
        (middle+0.3, lower+(upper-lower)*.16),
        (middle+0.8, lower+(upper-lower)*.42),
        (middle-0.4, lower+(upper-lower)*.67),
        (high_pinch + .60*(middle-high_pinch), upper-3.1),
        (high_pinch + .25*(middle-high_pinch), upper-1.7), (high_pinch-0.9, upper),
        (high_pinch + .27*(crown-high_pinch), upper+0.3),
        (crown-0.9, upper+(HEIGHT-upper)*.14),
        (crown+1.1, upper+(HEIGHT-upper)*.46),
        (crown+0.4, upper+(HEIGHT-upper)*.68),
        (crown-1.1, upper+(HEIGHT-upper)*.84),
        (45.7 + 0.8*right, 63.5), (43.8,64.9),
        (42.9,65), (42.2,65), (41.5,65),
    ]
    control = np.array([[np.broadcast_to(v,angle.shape) for v in pair] for pair in stations])
    t = np.linspace(0, 1, 18, endpoint=False)
    basis = np.stack(((1-t)**3, 3*t**3-6*t*t+4,
                      -3*t**3+3*t*t+3*t+1, t**3), axis=1)/6
    sections = [np.einsum('ij,jka->ika',basis,control[i:i+4])
                for i in range(len(control)-3)]
    end = (control[-3]+4*control[-2]+control[-1])/6
    radius, z = np.concatenate([*sections,end[None]]).transpose(1,0,2)
    x, y = radius*np.cos(angle), radius*np.sin(angle)

    # Fit the approved footprint without deforming the circular lip.
    fade = np.clip((HEIGHT-z)/7,0,1)
    fade = fade*fade*(3-2*fade)
    for axis, target in zip((x,y), FOOTPRINT):
        axis *= 1 + fade*(target/np.ptp(axis)-1)
    return np.stack((x,y,z),axis=-1)


if __name__ == '__main__':
    mesh = build_mesh(plump_profile, height=HEIGHT, bore_radius=BORE_DIAMETER/2,
                      floor=HEIGHT-CAVITY_DEPTH)
    write_stl(Path(__file__).with_name('three-bubble-holder-plump.stl'),mesh)
