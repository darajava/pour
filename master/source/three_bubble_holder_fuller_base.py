"""A taller lower bubble and a softened shoulder around the rim, in mm."""
from pathlib import Path

import numpy as np

from three_bubble_holder_rounded_crown import FLOOR, crown_rings
from three_bubble_holder_single_join import smoothstep
from three_bubble_holder_v2 import SECTORS, mesh_from_rings, write_stl


EXTRA_HEIGHT = 7.0


def shape_underside(rings, angle):
    # Fit a whole ellipse from the pole to each flank. Matching the existing
    # radius and slope near the fold lets the thin and full sides rise differently.
    cheek = ((1 + np.cos(angle + 2.05))/2)**3
    contact = 28.1 - 5.2*np.cos(angle+2.94) - 1.15*cheek
    # Above this belt the entire original lower fold is already in place.
    belt = rings[:np.flatnonzero(rings[:, :, 2].min(axis=1) > 36)[0]]
    original_height = 40*(1-np.cos(np.linspace(0, np.pi, 525)))[:len(belt)]
    for column, join in enumerate(contact):
        flank = belt[:, column]
        old_z = flank[:, 2].copy()
        radius = np.linalg.norm(flank[:, :2], axis=1)
        cut = np.interp(join-3, original_height, old_z)
        r = np.interp(cut, old_z, radius)
        slope = np.diff(np.interp([cut-0.5, cut+0.5], old_z, radius))[0]
        length = cut + EXTRA_HEIGHT
        # r(z)^2 = a*z - b*z^2 with its pole at z=0.
        b = (r*r - 2*length*r*slope)/length**2
        a = r*r/length + b*length
        t = np.clip(old_z/cut, 0, 1)
        # Redistribute the existing samples over the longer underside.
        z = old_z + EXTRA_HEIGHT*(1-(1-t)**2)
        radius_new = np.sqrt(np.maximum(0, z*(a-b*z)))
        blend = 1-smoothstep((old_z-cut+1.5)/3)
        scale = 1 + blend*(radius_new/radius-1)
        flank[:, :2] *= scale[:, None]
        flank[:, 2] = z - EXTRA_HEIGHT  # shared translation applied at export


def soften_crown(rings):
    # Fair the radial section by arc length so the shoulder, crest and inside
    # share one continuous turn. Protect the folds with a gradual transition.
    step = 0.15
    offsets = np.arange(-90, 91)*step
    weights = np.exp(-0.5*(offsets/3.6)**2)
    weights /= weights.sum()
    for column in range(SECTORS):
        flank = rings[:, column]
        z = flank[:, 2].copy()
        r = np.linalg.norm(flank[:, :2], axis=1)
        crest = np.argmax(z)
        waist = np.argmin(np.where((z > 44) & (z < 60) & (np.arange(len(z)) < crest), r, np.inf))
        s = np.r_[0, np.cumsum(np.hypot(np.diff(r), np.diff(z)))]
        grid = np.arange(s[waist], s[-1]+step, step)
        blend = smoothstep((s-s[waist]-1.5)/7)
        for values in (r, z):
            samples = np.interp(grid, s, values)
            padded = np.pad(samples, len(weights)//2, mode='edge')
            fair = np.convolve(padded, weights, mode='valid')
            values += blend*(np.interp(s, grid, fair)-values)
        flank[:, :2] *= (r/np.linalg.norm(flank[:, :2], axis=1))[:, None]
        flank[:, 2] = z


def fuller_base():
    angle = 2*np.pi*np.arange(SECTORS)/SECTORS
    source = crown_rings(shoulder_tuck=0.15, lip_depth=7.7)
    floor = source.pop()
    # Give the crown fairing enough straight bore to become exactly cylindrical.
    inside = [source[-1] - [0, 0, d] for d in np.arange(0.5, 23, 0.5)]
    rings = np.stack(source + inside)
    rings[:, :, 2] -= smoothstep((rings[:, :, 2]-68)/10)
    soften_crown(rings)
    # Recover the approved crest height after fairing the tightest turn.
    z = rings[:, :, 2]
    z += (79-z.max(axis=0))*smoothstep((z-60)/16)
    shape_underside(rings, angle)
    rings[:, :, 2] += EXTRA_HEIGHT
    floor[:, 2] += EXTRA_HEIGHT
    return mesh_from_rings([*rings[1:], floor], FLOOR + EXTRA_HEIGHT)


if __name__ == '__main__':
    write_stl(Path(__file__).with_name('three-bubble-holder-fuller-base.stl'), fuller_base())
