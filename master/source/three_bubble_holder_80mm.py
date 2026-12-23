"""Generate the three-bubble, 80 mm Jesmonite mould master in millimetres."""
from pathlib import Path

import numpy as np

from four_bubble_holder import HEIGHT, contact_radius, end_oval, inner_lobe
from three_bubble_holder_low import BORE_DIAMETER, CAVITY_DEPTH
from three_bubble_holder_plump import FOOTPRINT
from three_bubble_holder_v2 import build_mesh, write_stl


def three_bubbles(angle):
    c, s = np.cos(angle), np.sin(angle)
    left = np.cos(angle + 2.64)
    right = np.cos(angle + 0.28)
    # A single broad swell changes the pressure at the front-left contact.
    cheek = ((1 + np.cos(angle + 2.05))/2)**3
    lower_z = 28.1 - 5.2*np.cos(angle+2.94) - 1.15*cheek
    upper_z = 52.3 + 5.4*np.cos(angle+2.60) + 0.7*np.sin(2*angle+0.4)
    foot = 40.3 + 1.2*right
    base = 54.0 + 2.65*right - 1.1*s*s
    middle = 51.8 + 2.85*left - 0.55*s*s + 1.55*cheek
    crown = 50.1 + 2.15*np.cos(angle-0.18) - 0.45*s*s
    lower = contact_radius(base, middle, 4.25 + .45*left)
    upper = contact_radius(middle, crown, 4.0 + .4*right)

    def radius(z):
        u = np.clip((z-lower_z)/(upper_z-lower_z), 0, 1)
        # Shift the forward cheek a little lower. The term is zero with
        # zero slope at each join, so the two contact lines stay clean.
        middle_r = inner_lobe(z, lower_z, upper_z, lower, upper, middle)
        middle_r += 13.0*cheek*(u*(1-u))**2*np.sin(2*np.pi*u)
        return np.select(
            [z < lower_z, z < upper_z],
            [end_oval(z, lower_z, foot, base, lower), middle_r],
            default=end_oval(HEIGHT-z, HEIGHT-upper_z, 42.2, crown, upper),
        )

    z = HEIGHT*(1-np.cos(np.linspace(0, np.pi, 525)[:, None]))/2
    fade = np.clip(np.minimum(z, HEIGHT-z)/5, 0, 1)
    sigma = 0.36*fade**2*(3-2*fade)
    samples = np.linspace(-3.5, 3.5, 29)
    weights = np.exp(-0.5*samples**2)
    r = sum(w*radius(z+sigma*k) for w,k in zip(weights,samples))/weights.sum()
    x, y = r*c, r*s
    fade = np.clip((HEIGHT-z)/8, 0, 1)
    for axis, target in zip((x, y), FOOTPRINT):
        axis *= 1 + fade**2*(3-2*fade)*(target/np.ptp(axis)-1)
    return np.stack((x, y, np.broadcast_to(z, x.shape)), axis=-1)


if __name__ == '__main__':
    mesh = build_mesh(three_bubbles, height=HEIGHT, bore_radius=BORE_DIAMETER/2,
                      floor=HEIGHT-CAVITY_DEPTH)
    write_stl(Path(__file__).with_name('three-bubble-holder-80mm.stl'), mesh)
