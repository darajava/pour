"""Cloud Tealight Ultra. Dimensions in millimetres. Run with Python 3 and NumPy."""
from pathlib import Path
import numpy as np

CUP_DIAMETER = 38.0
CLEARANCE = 1.0
FLOOR = 6.0
SECTORS = 360


def pebble():
    a = 2*np.pi*np.arange(SECTORS)/SECTORS
    c = np.cos
    # The cup is at the origin. A longer, lower shoulder runs away from it.
    oval = c(2*a-.4)
    span = (31.25 + 2.85*oval - 3.8*c(a-.35) + 1.2*c(3*a+.6)
            - .48*c(4*a-.6) + .25*c(5*a+1.6))
    rise = .77*c(a-.83) - .23*c(2*a+1.5)
    belly = 10.2 + 1.8*rise + .25*c(3*a-.2)
    top = 24.6 + 1.65*rise + .27*c(3*a-.5)
    ripple = .25*oval + .14*c(3*a-.7)
    wall = CUP_DIAMETER/2 + CLEARANCE + ripple - ripple.min()
    lip = wall + 2.9 + .17*(span-28) + .2*rise
    base = .70*span + 1.6

    def ring(r,z):
        return np.column_stack((r*c(a),r*np.sin(a),np.broadcast_to(z,a.shape)))

    # One planar underside at z=0. The sides meet it with a horizontal tangent.
    rings = [ring(base,0)]

    def sweep(first,second,end,steps):
        p,q,r,s = rings[-1],ring(*first),ring(*second),ring(*end)
        for t in np.arange(1,steps+1)/steps:
            u = 1-t
            rings.append(u**3*p + 3*u*u*t*q + 3*u*t*t*r + t**3*s)

    # Match the curvature where the two sides meet, and again over the rim.
    ratio = np.sqrt((span-lip)/(span-base))
    low = .26*belly + .24*(top-belly)/ratio
    high = low*ratio
    crown = .49*(span-lip)
    inner = .52*(lip-wall)
    drop = (top-belly-high)*(inner/crown)**2
    sweep((base+.49*(span-base),0),(span,belly-low),(span,belly),64)
    sweep((span,belly+high),(lip+crown,top),(lip,top),64)
    sweep((lip-inner,top),(wall,top-drop),(wall,top-5),36)
    rings.append(ring(wall,FLOOR+.45))
    sweep((wall,FLOOR+.20),(wall-.20,FLOOR),(wall-.45,FLOOR),16)

    # Close the underside and the level seat inside the recess.
    points = np.vstack([*rings,[0,0,0],[0,0,FLOOR]])
    ids = np.arange(len(rings)*SECTORS).reshape(-1,SECTORS)
    nxt = np.roll(ids,-1,axis=1)
    i,j = ids[:-1].ravel(),nxt[:-1].ravel()
    faces = np.vstack([np.column_stack(triangle) for triangle in [
        (i,j,j+SECTORS),(i,j+SECTORS,i+SECTORS),
        (np.full(SECTORS,len(points)-2),nxt[0],ids[0]),
        (np.full(SECTORS,len(points)-1),ids[-1],nxt[-1]),
    ]])
    return points[faces].astype('<f4')


if __name__ == '__main__':
    triangles = pebble()
    normals = np.cross(triangles[:,1]-triangles[:,0],triangles[:,2]-triangles[:,0])
    records = np.zeros(len(triangles),dtype=[('n','<f4',3),('v','<f4',(3,3)),('attr','<u2')])
    records['n'] = normals / np.linalg.norm(normals,axis=1)[:,None]
    records['v'] = triangles
    with Path(__file__).with_name('cloud-tealight-ultra.stl').open('wb') as out:
        out.write(b'Cloud Tealight Ultra | flat underside | millimetres'.ljust(80))
        out.write(len(records).to_bytes(4,'little'))
        records.tofile(out)
    print('Size in mm:',np.ptp(triangles,axis=(0,1)))
