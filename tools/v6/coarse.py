# v6 terrain: whole-map coarse field (160 m) from data/h packs -> data/h/coarse.bin (u16 nx, nz; int16 dm ground, water)
import glob, os, struct, numpy as np
S = 20; GX0, GZ0 = -44800, -51200; NX, NZ = 4481, 5441; K = 8
F = np.zeros((NZ, NX), np.float32); Gw = np.full((NZ, NX), -3, np.float32)
for f in glob.glob('data/h/*_*.bin'):
    b = open(f, 'rb').read(); px, pz = struct.unpack_from('<hh', b, 4)
    a = np.cumsum(np.frombuffer(b, np.int16, 321 * 321, 12).reshape(321, 321).astype(np.int32), axis=1) / 10
    g = a + np.frombuffer(b, np.int16, 321 * 321, 12 + 321 * 321 * 2).reshape(321, 321) / 10
    i0 = (px * 6400 - GX0) // S; j0 = (pz * 6400 - GZ0) // S
    F[j0:j0 + 321, i0:i0 + 321] = a; Gw[j0:j0 + 321, i0:i0 + 321] = g
nx, nz = NX // K + 1, NZ // K + 1
cf = F[::K, ::K][:nz, :nx]; cg = Gw[::K, ::K][:nz, :nx]
out = struct.pack('<HH', cf.shape[1], cf.shape[0]) + np.round(cf * 10).astype(np.int16).tobytes() + np.round(cg * 10).astype(np.int16).tobytes()
open('data/h/coarse.bin', 'wb').write(out); print('coarse', cf.shape, len(out))
