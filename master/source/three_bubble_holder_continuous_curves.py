"""Three cloud-holder bubbles meeting on two sharp crease edges, in mm."""
from pathlib import Path

import numpy as np

from three_bubble_holder_crisp_joins import crisp_joins
from three_bubble_holder_single_join import smoothstep
from three_bubble_holder_v2 import SECTORS, write_stl


def outer_flank(z, r, seam, belly):
    # Measure the broad belly's tangent and curvature. Continue that arc
    # with a single cubic whose far endpoint is the existing sharp crease.
    direction = np.sign(seam-belly)
    distance = direction*(z-belly)
    sample = np.linspace(-2, 2, 25)
    quadratic = np.polynomial.Polynomial.fit(
        sample, np.interp(belly+direction*sample, z, r), 2)
    span = abs(seam-belly)
    tip = np.interp(seam, z, r)
    weight = smoothstep((distance+2)/2)
    active = (distance > -2) & (distance < span)
    x = distance[active]
    curve = quadratic(x) + (tip-quadratic(span))*(x/span)**3
    r[active] += weight[active]*(curve-r[active])


def continuous_curves():
    vertices, faces = crisp_joins()
    rings = vertices[:-2].reshape(-1, SECTORS, 3)
    for column in range(SECTORS):
        flank = rings[:, column]
        outside = flank[:flank[:, 2].argmax()+1]
        z = outside[:, 2]
        radius = np.linalg.norm(outside[:, :2], axis=1)
        lower, upper = np.flatnonzero((radius[1:-1] < radius[:-2]) &
                                      (radius[1:-1] < radius[2:])) + 1
        shaped = radius.copy()
        outer_flank(z[:lower+1], shaped[:lower+1], z[lower], 0.60*z[lower])
        outer_flank(z[upper:], shaped[upper:], z[upper], (z[upper]+z[-1])/2)

        # A single parabola passes through both creases and has exactly the
        # original belly width. Its curvature has one sign over the whole lobe.
        middle = slice(lower+1, upper)
        a, b = radius[[lower, upper]]
        peak = radius[middle].max()
        bow = (np.sqrt(peak-a) + np.sqrt(peak-b))**2
        t = (z[middle]-z[lower])/(z[upper]-z[lower])
        shaped[middle] = (1-t)*a + t*b + bow*t*(1-t)
        outside[:, :2] *= (shaped/radius)[:, None]
    return vertices, faces


if __name__ == '__main__':
    write_stl(Path(__file__).with_name('three-bubble-holder-continuous-curves.stl'),
              continuous_curves())
