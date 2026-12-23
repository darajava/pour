"""Generate the three-bubble candle holder. Dimensions are millimetres. Requires NumPy."""
from pathlib import Path
import struct
import numpy as np


HEIGHT = 100.0
WIDTH = 105.0
BORE_RADIUS = 26.0
FLOOR = 10.0
SECTORS = 360

# Measured on the left view of the 1774 x 887 concept board. The first
# four values trace opposing outlines in pixels, from the foot to the rim.
# The other values sculpt the front/back depths and front fold lift in mm.
# Back geometry is designed, since the concept board shows only the front.
#             left x,y   right x,y   front  back  lift
MERIDIANS = np.array([
    [237,766,   635,766,    39.5, 37,   0],
    [219,762,   652,762,    41.0, 38.3, 0],
    [190,734,   684,729,    45.7, 42.8, 0],
    [165,686,   711,668,    49.0, 46.5, 0],
    [158,645,   719,625,    49.6, 47.1, 0.3],
    [165,605,   710,579,    47.3, 45.5, 1.0],
    [184,571,   677,520,    42.7, 42.4, 2.2],
    [207,549,   629,478,    37.5, 37.9, 3.8],
    [211,544,   621,470,    35.9, 37.0, 4.1],  # lower fold
    [205,534,   623,457,    37.7, 37.6, 4.0],
    [179,502,   624,433,    42.4, 41.1, 3.0],
    [149,451,   617,408,    46.1, 44.6, 1.2],
    [137,399,   607,382,    46.4, 45.0, 0.4],
    [146,351,   602,370,    43.8, 43.4, 0.2],
    [175,303,   600,363,    40.1, 40.5, 0.3],
    [217,268,   599,359,    35.6, 37.2, 0.8],
    [231,256,   600,356,    33.9, 36.3, 1.0],  # upper fold
    [229,244,   607,341,    35.5, 36.9, 0.9],
    [225,217,   627,303,    38.4, 38.7, 0.4],
    [230,189,   643,261,    39.4, 39.7, 0.1],
    [246,157,   650,222,    38.8, 39.4, 0],
    [263,137,   642,176,    35.6, 36.8, 0],
    [278,125,   621,136,    31.7, 32.2, 0],
    [286,121,   606,123,    29.0, 29.3, 0],
    [288.5,120, 601.5,120,  28.24,28.24,0],
], dtype=float)


def interpolate_sections():
    # Shape-preserving Hermite splines. Chord length gives the short, pinched
    # contacts more curvature and the broad bellies a long uninterrupted sweep.
    data = MERIDIANS.copy()
    data[:, [0,2]] = (data[:, [0,2]] - 445) * WIDTH / 582
    data[:, [1,3]] = (766 - data[:, [1,3]]) * HEIGHT / 646
    data[-1, [0,2]] = [-28.24, 28.24]
    steps = np.linalg.norm(np.diff(data, axis=0), axis=1)
    slopes = np.diff(data, axis=0) / steps[:, None]
    tangent = np.zeros_like(data)
    for k in range(1, len(data)-1):
        a,b = slopes[k-1],slopes[k]
        both = a*b > 0
        w1,w2 = 2*steps[k]+steps[k-1], steps[k]+2*steps[k-1]
        tangent[k,both] = (w1+w2)/(w1/a[both]+w2/b[both])
    tangent[[0,-1]] = slopes[[0,-1]]
    tangent[[0,-1],1] = tangent[[0,-1],3] = 0  # tangent to foot and lip
    samples = []
    for k, length in enumerate(steps):
        t = np.linspace(0, 1, max(6, int(np.ceil(length/0.55))), endpoint=False)[:,None]
        samples.append((1+2*t)*(1-t)**2*data[k] + t*(1-t)**2*length*tangent[k]
                       + t*t*(3-2*t)*data[k+1] + t*t*(t-1)*length*tangent[k+1])
    return np.vstack([*samples,data[-1]]).T[:,:,None]


def outer_rings(angle):
    left, zl, right, zr, front, back, lift = interpolate_sections()
    # Parameterise the two outlines independently by height. This avoids
    # pulling a band across the front wherever one side changes curvature.
    u = np.linspace(0, 1, 485)
    h = HEIGHT * (1 - np.cos(np.pi*u)) / 2
    contacts = (766 - np.array([507.0, 306.0])) * HEIGHT / 646
    knots = [0, *contacts, HEIGHT]
    def blend(values):
        i = np.clip(np.searchsorted(knots,h)-1,0,2)
        t = (h-np.array(knots)[i]) / np.diff(knots)[i]
        w = (1-np.cos(np.pi*t))/2
        v = np.array(values)
        return v[i]*(1-w) + v[i+1]*w
    lean = blend([0, (544-470)*50/646, (256-356)*50/646, 0])
    z_left, z_right = h-lean, h+lean
    left = np.interp(z_left,zl.ravel(),left.ravel())
    right = np.interp(z_right,zr.ravel(),right.ravel())
    # Long cubic sweeps form each belly. The front meridian is independent
    # of the traced sides, including at the deeply compressed contact points.
    def depth_profile(depths):
        anchors = np.array([0,0.65,7,17,29,contacts[0]-1.2,contacts[0],
                            contacts[0]+1.6,50,56,63,contacts[1]-1.3,contacts[1],
                            contacts[1]+1.4,79,85,91,97,99.5,100])
        # Solve the natural cubic spline and evaluate the depth at each sample.
        d = np.asarray(depths)
        dt = np.diff(anchors)
        A = np.diag(2*(dt[:-1]+dt[1:])) + np.diag(dt[1:-1],1) + np.diag(dt[1:-1],-1)
        second = np.r_[0,np.linalg.solve(A,6*np.diff(np.diff(d)/dt)),0]
        i = np.clip(np.searchsorted(anchors,h)-1,0,len(dt)-1)
        a,b = (anchors[i+1]-h)/dt[i], (h-anchors[i])/dt[i]
        return a*d[i]+b*d[i+1]+((a**3-a)*second[i]+(b**3-b)*second[i+1])*dt[i]**2/6
    front = depth_profile([39.5,40.5,46,49,47,37.5,36.8,38.2,44.6,45.6,
                           43.8,35.9,35,36,39.4,40.1,38.7,33.7,30,28.24])
    back = depth_profile([37,37.9,42.4,46,44.6,38,37.5,38.2,42.2,43.4,
                          42,37.4,36.9,37.5,39.1,39.9,38.5,33.6,30,28.24])
    c,s = np.cos(angle),np.sin(angle)
    clearance = np.clip((HEIGHT-h)/8, 0, 1)
    center = (right+left)/2 + 1.7*clearance**2*(3-2*clearance)
    x = center[:,None] + (right-left)[:,None]/2*c
    y = (back-front)[:,None]/2 + (back+front)[:,None]/2*s
    z = h[:,None]+lean[:,None]*c + blend([0,3.8,0.9,0])[:,None]*s*s*(0.25-0.75*s)
    return np.stack((x,y,z), axis=-1)


def build_mesh(profile=outer_rings, *, height=HEIGHT, bore_radius=BORE_RADIUS, floor=FLOOR):
    angle = 2*np.pi*np.arange(SECTORS)/SECTORS
    rings = list(profile(angle))

    def circle(radius, z):
        return np.stack((radius*np.cos(angle), radius*np.sin(angle),
                         np.full(SECTORS, z)), axis=-1)

    # Level annular rim and a 1 mm round-over into the straight bore.
    for t in np.linspace(np.pi/2, np.pi, 13):
        rings.append(circle(bore_radius + 1 + np.cos(t), height - 1 + np.sin(t)))
    rings.append(circle(bore_radius, floor))
    return mesh_from_rings(rings, floor)


def mesh_from_rings(rings, floor):
    vertices = np.vstack([*rings, [0, 0, 0], [0, 0, floor]])
    i = np.arange(SECTORS)
    j = (i + 1) % SECTORS
    faces = []
    for row in range(len(rings)-1):
        a, b = row*SECTORS + i, row*SECTORS + j
        faces.extend([np.column_stack((a,b,b+SECTORS)), np.column_stack((a,b+SECTORS,a+SECTORS))])
    last = (len(rings)-1)*SECTORS
    faces.extend([np.column_stack((np.full_like(i,len(vertices)-2), j, i)),
                  np.column_stack((np.full_like(i,len(vertices)-1), last+i, last+j))])
    return vertices, np.vstack(faces)


def write_stl(path, mesh=None):
    vertices, faces = build_mesh() if mesh is None else mesh
    triangles = vertices[faces].astype('<f4')
    normals = np.cross(triangles[:,1]-triangles[:,0], triangles[:,2]-triangles[:,0])
    normals /= np.linalg.norm(normals, axis=1)[:,None]
    records = np.empty(len(faces), dtype=[('normal','<f4',3), ('vertices','<f4',(3,3)), ('attr','<u2')])
    records['normal'], records['vertices'], records['attr'] = normals, triangles, 0
    with path.open('wb') as out:
        out.write(b'Three-bubble candle holder | millimetres | base at Z=0'.ljust(80, b' '))
        out.write(struct.pack('<I', len(records)))
        out.write(records.tobytes())


if __name__ == '__main__':
    write_stl(Path(__file__).with_name('three-bubble-candle-holder-v2.stl'))
