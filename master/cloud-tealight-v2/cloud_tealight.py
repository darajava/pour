"""Cloud tea light, finished cast and mould master. Millimetres, Python 3 + NumPy."""
from pathlib import Path
import numpy as np

CUP_DIAMETER = 38.0
CLEARANCE = 1.0  # radial at the tightest part of the straight wall
FLOOR = 6.0
DEPTH = 19.2
BASE_RADIUS = 19.5
CASTING_HEIGHT = 4.0
SECTORS = 360


def cloud(lift=0.0):
    a = 2*np.pi*np.arange(SECTORS)/SECTORS
    # The seven harmonics traced for the original off-circle Cloud.
    coefficients = np.array([
        [0.006528, -0.002901], [-0.365344, 0.740993], [0.044721, -0.113858],
        [-0.285121, -0.563711], [0.169653, -0.063200], [0.093965, 0.120913],
        [0.087088, 0.009810],
    ])
    phase = a[:, None]*np.arange(1, len(coefficients)+1)
    wave = np.cos(phase)@coefficients[:, 0] + np.sin(phase)@coefficients[:, 1]
    wall = CUP_DIAMETER/2 + CLEARANCE + 0.36*(wave-wave.min())

    # The low side reaches furthest out. Ease the tilt out towards the rim,
    # leaving a flat foot and a level, unobstructed seat for the metal cup.
    fall = 0.78*np.cos(a+0.38) + 0.22*np.cos(2*a+1.24)
    width = 30.3 + 0.83*wave + 2.45*fall + 0.65*np.cos(2*a)
    belly = 11.6 - 2.6*fall
    lip = wall + 3.0 + 0.28*wave + 0.4*fall
    top = FLOOR + DEPTH - 1.1*fall

    def ring(r, z):
        return np.column_stack((r*np.cos(a), r*np.sin(a), np.broadcast_to(z, a.shape)))

    # The entire contact disc and the first tangent of the cloud are at z=0.
    rings = [ring(BASE_RADIUS, 0)]

    def sweep(handle1, handle2, end, steps):
        p, q, r, s = rings[-1], ring(*handle1), ring(*handle2), ring(*end)
        for t in np.arange(1, steps+1)/steps:
            u = 1-t
            rings.append(u**3*p + 3*u*u*t*q + 3*u*t*t*r + t**3*s)

    # Match the curvature where the underside turns up into the shoulder.
    low = 6.75 - 0.55*fall
    high = low*np.sqrt((width-lip-3.8)/(width-BASE_RADIUS-5.0))
    sweep((BASE_RADIUS+5.0, 0), (width, belly-low), (width, belly), 64)
    sweep((width, belly+high), (lip+3.8, top), (lip, top), 64)
    sweep((lip-2.0, top), (wall, top-1.6), (wall, top-4.5), 36)
    rings.append(ring(wall, FLOOR+0.45))
    sweep((wall, FLOOR+0.20), (wall-0.20, FLOOR), (wall-0.45, FLOOR), 16)

    # The cylindrical extension exists only on the mould master.
    if lift:
        for row in rings:
            row[:, 2] += lift
        rings.insert(0, ring(BASE_RADIUS, 0))

    points = np.vstack([*rings, [0, 0, 0], [0, 0, FLOOR+lift]])
    ids = np.arange(len(rings)*SECTORS).reshape(-1, SECTORS)
    nxt = np.roll(ids, -1, axis=1)
    i, j = ids[:-1].ravel(), nxt[:-1].ravel()
    faces = np.vstack([np.column_stack(triangle) for triangle in [
        (i, j, j+SECTORS), (i, j+SECTORS, i+SECTORS),
        (np.full(SECTORS, len(points)-2), nxt[0], ids[0]),
        (np.full(SECTORS, len(points)-1), ids[-1], nxt[-1]),
    ]])
    return points[faces].astype('<f4')


def export(name, lift=0.0):
    triangles = cloud(lift)
    normals = np.cross(triangles[:, 1]-triangles[:, 0], triangles[:, 2]-triangles[:, 0])
    records = np.zeros(len(triangles), dtype=[('n', '<f4', 3), ('v', '<f4', (3, 3)), ('attr', '<u2')])
    records['n'] = normals / np.linalg.norm(normals, axis=1)[:, None]
    records['v'] = triangles
    with Path(__file__).with_name(name+'.stl').open('wb') as out:
        out.write((name+' | millimetres').encode().ljust(80))
        out.write(len(records).to_bytes(4, 'little'))
        records.tofile(out)
    print(name, 'size (mm)', np.ptp(triangles, axis=(0, 1)))


if __name__ == '__main__':
    export('cloud-tealight-finished')
    export('cloud-tealight-master', CASTING_HEIGHT)
