"""Bake a vertex-painted desert oasis and moored airship into one indexed mesh."""
from math import atan2, cos, sin, pi, sqrt
from pathlib import Path
import random
import struct

rng = random.Random(74)
vertices, colors, indices = [], [], []
TAU = 2 * pi

def color(hexcode):
    srgb = bytes.fromhex(hexcode)
    return tuple(round(255 * ((n / 255 + .055) / 1.055) ** 2.4) if n > 10 else round(n / 12.92)
                 for n in srgb) + (255,)

def vertex(p, shade):
    vertices.append(p)
    colors.append(color(shade))
    return len(vertices) - 1

def face(shade, *points):
    start = len(vertices)
    for p in points:
        vertex(p, shade)
    for offset in range(1, len(points) - 1):
        indices.extend((start, start + offset, start + offset + 1))

def ring_strip(a, b):
    for i in range(len(a)):
        j = (i + 1) % len(a)
        indices.extend((a[i], a[j], b[j], a[i], b[j], b[i]))

def ring(x, y, z, rx, rz, shade, count=32):
    return [vertex((x + rx * cos(i * TAU / count), y, z + rz * sin(i * TAU / count)), shade)
            for i in range(count)]

def lake():
    # Uneven pale salt apron and patterned shallows surround a darker center.
    def shore(rx, rz, y, palette):
        points = []
        for i in range(44):
            t = i * TAU / 44
            warp = 1 + .052 * cos(t * 5 + .5) + .025 * sin(t * 9)
            points.append(vertex((warp * rx * cos(t), y, warp * rz * sin(t)),
                                 palette[(i * i + 5 * i) % len(palette)]))
        return points
    rim = shore(5.35, 6.85, .04, ['eac6a1','f1d5b3','dbb58c','edc9a0','f4d9bd'])
    salt = shore(4.68, 6.19, .136, ['e9dbc0','f3e3c5','d0b99b','e8d4ac','f3e0bd'])
    beach = shore(4.44, 5.94, .128, ['b2c9ae','b0d3bf','84b9a7','cce0c6','a4c6ad'])
    shallows = shore(3.74, 5.03, .130, ['439597','63b1ae','7bbfbe','4da1a4','8ec8be'])
    deep = shore(1.68, 2.98, .131, ['307d85','377f89','479099','3a858e','438f94'])
    for a,b in zip([rim,salt,beach,shallows], [salt,beach,shallows,deep]):
        ring_strip(a,b)
    center = vertex((.24,.13,-.21), '549da4')
    for i in range(44):
        indices.extend((deep[i], deep[(i+1) % 44], center))
    for _ in range(48):
        x,z = rng.uniform(-4.1,4.1), rng.uniform(-5.9,5.9)
        if (x/4.1)**2+(z/5.5)**2 > .98:
            continue
        k = rng.uniform(.11,.47)
        shade = rng.choice(['acd3c6','82beba','6ab1ad','b9d5cc','9ac9c2'])
        face(shade, (x-k*.25,.139,z-k), (x+.046,.139,z+.12), (x-.022,.139,z+k))

def stone(x,z,r,w,h):
    src = [(x + r * cos(t), .035, z + w * sin(t)) for t in [i*TAU/5+.14 for i in range(5)]]
    cap = [(x + .60*(p[0]-x) + .10*r, h + rng.uniform(-.13, .06)*h,
            z+.64*(p[2]-z) - .06*w) for p in src]
    for i in range(5):
        j = (i+1)%5
        face(['a48775','907668','8d766a','be9f89','baa08b'][i],src[i],src[j],cap[j],cap[i])
    face(rng.choice(['d9b897','c0a18d','d0b192']), *cap)

def rod(p,q,r,shade,taper=1):
    dx,dy,dz = (v-u for u,v in zip(p,q))
    # Cross-product with a horizontal basis forms a stable ring.
    angle = atan2(dz,dx)
    u=(-sin(angle),0,cos(angle))
    mag=sqrt(dx*dx+dy*dy+dz*dz)
    v=(dy*u[2]/mag,(dz*u[0]-dx*u[2])/mag,-dy*u[0]/mag)
    def end(base, rad):
        return [tuple(k+rad*(a*cos(i*TAU/5)+b*sin(i*TAU/5)) for k,a,b in zip(base,u,v)) for i in range(5)]
    a,b=end(p,r),end(q,r*taper)
    for i in range(5):
        j=(i+1)%5
        face(shade[i % len(shade)] if isinstance(shade,list) else shade, a[i],a[j],b[j],b[i])

def palm(x,z,h,lean):
    # Short violet contact shadows and small clumps of saltbush near the roots.
    shadow = ring(x+.26,.060,z+.17,.8,.53,'ab8878',9)
    for i in range(1,8):
        indices.extend((shadow[0],shadow[i],shadow[i+1]))
    for i in range(5):
        a = i*TAU/5+x
        cx,cz=x+.38*cos(a),z+.35*sin(a)
        foot_ring=ring(cx,.070,cz,.29,.24,'445951',5)
        high=vertex((cx+.13,.27+.11*cos(3*a),cz),'82906a')
        for j in range(5):
            indices.extend((foot_ring[j],foot_ring[(j+1)%5],high))

    foot=(x,.05,z)
    knee=(x+.18*lean,h*.46,z+.01)
    shoulder=(x+.56*lean,h*.82,z+.13)
    crown=(x+lean,h,z+.21)
    shades=['90745c','7d6250','6b5546','a28364','98765a']
    rod(foot,knee,h*.049,shades,.76)
    rod(knee,shoulder,h*.037,shades,.79)
    rod(shoulder,crown,h*.029,shades,.77)
    for i in range(8):
        a=i*TAU/8 + rng.uniform(-.25,.25)
        c,s=cos(a),sin(a)
        length=h*rng.uniform(.37,.59)
        start=(crown[0],h,crown[2])
        outer=(crown[0]+length*c*.53+.14,h+length*.19,crown[2]+length*s*.53)
        tip=(crown[0]+length*c+.33,h-length*rng.uniform(.23,.49),crown[2]+length*s)
        w=length*.15
        for sign in [-1,1]:
            fan=(outer[0]-s*w*sign,outer[1]-.16,outer[2]+c*w*sign)
            mid=(fan[0]+c*.13, fan[1]-.14, fan[2]+s*.13)
            shade=rng.choice(['617960','4c6b59','405a50','71836a','55725b'])
            face(shade,start,outer,fan)
            face(shade,fan,outer,tip,mid)

def canopy():
    # A shaded landing stop just off the drive-through side of the pool.
    x,z=-3.8,5.45
    posts=[(x+dx,dy,z+dz) for dx,dy,dz in [(-1.55,2.12,-1.01),(1.06,2.08,-1.05),(1.08,1.64,.74),(-1.61,1.70,.7)]]
    for p in posts:
        rod((p[0],.05,p[2]),p,.055,'735440')
    a,b,c,d=posts
    waist=(x-.31,1.78,z-.18)
    for shade,p,q in zip(['b17956','b98762','946445','a97454'],posts,posts[1:]+posts[:1]):
        face(shade,p,q,waist)
    face('ba9267',(x-1,.75,z-.62),(x+.62,.75,z-.62),(x+.62,.75,z-.23),(x-1,.75,z-.23))
    for dx in [-.9,.52]:
        rod((x+dx,.08,z-.45),(x+dx,.74,z-.45),.06,'664f3e')

def balloon():
    # The original Sirocco balloon has a round canvas envelope, dark horizontal
    # shrouds, a heavy frame below its widest point, and a compact basket.
    x, y, z = -7.7, 45.0, -4.6
    panels = 20
    def section(latitude, band_strength=0, seam=0):
        ring_radius = 8.85 * cos(latitude) + seam
        section_y = y + 9.63 * sin(latitude)
        points = []
        for i in range(panels):
            angle = i * TAU / panels
            facing = .80 * sin(angle) * cos(latitude) + .60 * sin(latitude)
            sun = (.96 if facing > .50 else .74 if facing > .04 else .49 if facing > -.48 else .22) + .04 * facing
            cloth = (round(135 + 120 * sun), round(85 + 108 * sun), round(63 + 72 * sun))
            cord = (107, 77, 66)
            rgb = tuple(round(a * (1 - band_strength) + b * band_strength)
                        for a,b in zip(cloth,cord))
            points.append(vertex((x + ring_radius * cos(angle), section_y,
                                  z + ring_radius * sin(angle)),
                                 ''.join(f'{channel:02x}' for channel in rgb)))
        return points

    rings = []
    bands = [-1.13, -.86, -.61, -.37, -.19, .11, .38, .67, 1.04]
    for latitude in [-1.57, -1.34, *bands, 1.32, 1.57]:
        if latitude in bands:
            strength = .78 if latitude == -.19 else .69
            width = .018 if latitude == -.19 else .006
            rings.extend((section(latitude-width-.005),section(latitude-width,strength,.025),
                          section(latitude+width,strength,.025),section(latitude+width+.005)))
        else:
            rings.append(section(latitude))
    for low,high in zip(rings,rings[1:]):
        ring_strip(low,high)
    ring_strip(ring(x, y-1.96, z, 8.83, 8.83, '4f3b37',panels),
               ring(x, y-1.62, z, 8.81, 8.81, '785749',panels))
    basket_bottom = ring(x,y-10.8,z,1.22,1.36,'463536',12)
    basket_side = ring(x,y-10.51,z,1.72,1.76,'573e39',12)
    basket_top = ring(x,y-9.36,z,1.92,1.96,'745041',12)
    ring_strip(basket_bottom,basket_side)
    ring_strip(basket_side,basket_top)
    face('4d3935',*(vertices[i] for i in basket_bottom))
    face('765c48',*(vertices[i] for i in basket_top))
    for side in [-1,1]:
        for dz in [-.75,0,.75]:
            px=x+side*1.79*(1-abs(dz)*.13)
            face('a48251',(px,y-9.81,z+dz-.11),(px,y-9.81,z+dz+.11),
                 (px,y-10.08,z+dz+.13),(px,y-10.08,z+dz-.13))

balloon()
balloon_indices = len(indices)
lake()
for t in range(24):
    a=t*TAU/24+rng.uniform(-.09,.09)
    stone(5.1*cos(a),6.18*sin(a),rng.uniform(.17,.48),rng.uniform(.14,.51),rng.uniform(.16,.69))
for x,z,h,lean in [
        (-3.90,-4.30,3.18,.76), (-2.37,-6.12,2.45,.58), (-.58,-6.63,3.45,.64),
        (2.21,-5.80,2.41,.46), (4.49,-3.5,3.1,.66), (4.98,-1.25,2.84,.54),
        (3.83,4.26,3.55,.68), (2.62,5.25,2.38,.58), (1.07,6.40,2.89,.71),
        (-1.25,6.72,3.03,.52), (-4.31,4.46,2.53,.70), (-4.89,1.2,2.18,.46)]:
    palm(x,z,h,lean)
canopy()
print(f'{len(vertices):,} vertices and {len(indices)//3:,} triangles')
out = Path(__file__).resolve().parents[1] / 'src' / 'oasis.mesh'
with out.open('wb') as stream:
    stream.write(struct.pack('<III',len(vertices),len(indices),balloon_indices))
    for p in vertices:
        stream.write(struct.pack('<fff',*p))
    for c in colors:
        stream.write(bytes(c))
    stream.write(struct.pack(f'<{len(indices)}H',*indices))
