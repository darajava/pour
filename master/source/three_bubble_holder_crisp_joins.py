"""Give the fuller cloud holder two continuous, sharp lobe intersections."""
from pathlib import Path

import numpy as np

from three_bubble_holder_fuller_base import fuller_base
from three_bubble_holder_v2 import SECTORS, write_stl


def sharpen_loop(rings, minima):
    # Route a single mesh edge loop through the valley, even where it slopes
    # across the horizontal rows of the source mesh.
    width = 3.2
    start = minima.min() - 20
    end = minima.max() + 20
    middle = (start + end)//2
    rows = np.arange(start, end+1)
    centers = []
    for column, k in enumerate(minima):
        samples = rings[k-1:k+2, column]
        dz = samples[:, 2] - samples[1, 2]
        a, b, _ = np.polyfit(dz, np.linalg.norm(samples[:, :2], axis=1), 2)
        centers.append(samples[1, 2] - b/(2*a))
    # Remove sub-row sampling noise around the circumference.
    centers = np.convolve(np.pad(centers, 3, mode='wrap'),
                          np.array([1, 6, 15, 20, 15, 6, 1])/64, mode='valid')
    for column, center in enumerate(centers):
        flank = rings[start:end+1, column]
        z = flank[:, 2].copy()
        r = np.linalg.norm(flank[:, :2], axis=1)
        seam_row = np.interp(center, z, rows)
        source_rows = np.interp(rows, [start, middle, end], [start, seam_row, end])
        h = np.interp(source_rows, rows, z)
        h[middle-start] = center
        xy = np.column_stack([np.interp(source_rows, rows, axis) for axis in flank[:, :2].T])
        radius = np.linalg.norm(xy, axis=1)
        shaped = radius.copy()
        tip = np.interp(center, z, r) - 1.25
        for side in (-1, 1):
            edge = center + side*width
            edge_r = np.interp(edge, z, r)
            slope = side*(np.interp(edge+0.25, z, r)-np.interp(edge-0.25, z, r))/0.5
            d = side*(h-center)
            active = (d >= 0) & (d < width)
            # Meet the original flank tangentially and meet the opposite flank
            # at a corner. The two sides share the same seam vertex.
            u = 1-d[active]/width
            shaped[active] = edge_r - slope*width*u + (tip-edge_r+slope*width)*u**2
        flank[:, :2] = xy*(shaped/radius)[:, None]
        flank[:, 2] = h


def crisp_joins():
    vertices, faces = fuller_base()
    rings = vertices[:-2].reshape(-1, SECTORS, 3)
    seams = []
    for column in range(SECTORS):
        flank = rings[:, column]
        r = np.linalg.norm(flank[:flank[:, 2].argmax(), :2], axis=1)
        lower, upper = np.flatnonzero((r[1:-1] < r[:-2]) & (r[1:-1] < r[2:])) + 1
        seams.append((lower, upper))
    for minima in np.array(seams).T:
        sharpen_loop(rings, minima)
    return vertices, faces


if __name__ == '__main__':
    write_stl(Path(__file__).with_name('three-bubble-holder-crisp-joins.stl'), crisp_joins())
