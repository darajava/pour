"""Generate the four-bubble Jesmonite mould master in millimetres."""
from pathlib import Path

import numpy as np

from three_bubble_holder_low import BORE_DIAMETER, CAVITY_DEPTH
from three_bubble_holder_plump import FOOTPRINT
from three_bubble_holder_v2 import build_mesh, write_stl


HEIGHT = 80.0


def contact_radius(a, b, depth):
    # A smooth minimum keeps the waist inside both neighbouring bellies
    # even where their offsets exchange which lobe protrudes farthest.
    return (a + b - np.hypot(a-b, 1.4))/2 - depth


def end_oval(distance, span, end, belly, contact):
    ratio = (contact-end)/(belly-end)
    peak = span/(1 + np.sqrt(1-ratio**2))
    return end+(belly-end)*np.sqrt(np.maximum(0, 1-(distance/peak-1)**2))


def inner_lobe(z, start, stop, lower, upper, belly):
    u = (z-start)/(stop-start)
    return (1-u)*lower + u*upper + 4*u*(1-u)*(belly-(lower+upper)/2)


def four_bubbles(angle):
    c, s = np.cos(angle), np.sin(angle)
    left = np.cos(angle + 2.64)
    right = np.cos(angle + 0.28)
    z1 = 23.6 - 6.1*np.cos(angle+2.94)
    z2 = 42.6 + 5.2*np.cos(angle+2.85)
    z3 = 61.2 + 3.4*np.cos(angle-0.42)
    foot = 40.3 + 1.2*right
    base = 54.0 + 2.65*right - 1.1*s*s
    second = 52.3 + 3.2*left - 0.4*s*s
    third = 50.8 + 2.2*right - 0.55*s*s
    crown = 48.5 + 1.65*np.cos(angle+2.05) - 0.35*s*s
    r1 = contact_radius(base, second, 4.25 + .45*left)
    r2 = contact_radius(second, third, 3.95 + .4*right)
    r3 = contact_radius(third, crown, 3.65 - .35*s)

    def radius(z):
        return np.select(
            [z < z1, z < z2, z < z3],
            [end_oval(z, z1, foot, base, r1),
             inner_lobe(z, z1, z2, r1, r2, second),
             inner_lobe(z, z2, z3, r2, r3, third)],
            default=end_oval(HEIGHT-z, HEIGHT-z3, 42.2, crown, r3),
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
    mesh = build_mesh(four_bubbles, height=HEIGHT, bore_radius=BORE_DIAMETER/2,
                      floor=HEIGHT-CAVITY_DEPTH)
    write_stl(Path(__file__).with_name('four-bubble-holder.stl'), mesh)
