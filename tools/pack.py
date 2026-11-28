# Empaqueta las mallas de los GLB (placa KiCad + módulo LM2596) en un binario compacto
# para incrustarlo en index.html (PCB3D_B64 / PCB3D_MAN):
# posiciones int16 (unidad 0.01 mm, con desfase por primitiva), índices u16/u32, sin normales.
# Uso: python pack.py placa.glb pcb3d.bin pcb3d.json LM2596=lm2596.glb ESP32=esp32.glb
import json, struct, sys, numpy as np, base64, zlib
def load(path):
    b = open(path,'rb').read(); jl = struct.unpack('<I', b[12:16])[0]
    g = json.loads(b[20:20+jl]); bin0 = 20+jl+8
    def acc(i):
        a = g['accessors'][i]; bv = g['bufferViews'][a['bufferView']]
        dt = {5126:np.float32,5125:np.uint32,5123:np.uint16}[a['componentType']]
        n = {'SCALAR':1,'VEC3':3,'VEC2':2}[a['type']]
        off = bin0 + bv.get('byteOffset',0) + a.get('byteOffset',0)
        r = np.frombuffer(b, dt, a['count']*n, off)
        return r.reshape(-1,n) if n>1 else r
    return g, acc
meshes = []   # (name, [ (posInt16, idx, colorTag) ])
mesh_index = {}
instances = []
def add_mesh(key, prims):
    if key in mesh_index: return mesh_index[key]
    mesh_index[key] = len(meshes); meshes.append((key, prims)); return mesh_index[key]
def prims_of(g, acc, m):
    out = []
    for p in g['meshes'][m]['primitives']:
        P = acc(p['attributes']['POSITION']).astype(np.float64)*1000.0
        I = acc(p['indices']).astype(np.int64)
        col = g['materials'][p['material']]['pbrMetallicRoughness'].get('baseColorFactor',[1,1,1,1])[:3]
        out.append((P, I, col))
    return out
# --- placa KiCad
g, acc = load(sys.argv[1])
for root in g['scenes'][0]['nodes']:
    for c in g['nodes'][root].get('children', []):
        nd = g['nodes'][c]
        t = [v*1000 for v in nd.get('translation',[0,0,0])]; r = nd.get('rotation',[0,0,0,1])
        if 'mesh' in nd:
            name = g['meshes'][nd['mesh']]['name']
            mi = add_mesh(name, prims_of(g, acc, nd['mesh']))
            instances.append({'n': name.replace('PCB_ESP_ISAI_',''), 'm': mi, 't': [0,0,0], 'r': [0,0,0,1]})
        for cc in nd.get('children', []):
            sub = g['nodes'][cc]
            if 'mesh' not in sub: continue
            name = g['meshes'][sub['mesh']]['name']
            mi = add_mesh(name, prims_of(g, acc, sub['mesh']))
            instances.append({'n': nd['name'], 'm': mi, 't': [round(v,3) for v in t], 'r': [round(v,5) for v in r]})
# --- módulos con STEP propio (se colocan en JS): NOMBRE=archivo.glb
for arg in sys.argv[4:]:
    nm, path = arg.split('=', 1)
    g2, acc2 = load(path)
    mi = add_mesh(nm, prims_of(g2, acc2, 0))
    instances.append({'n': nm, 'm': mi, 't': [0,0,0], 'r': [0,0,0,1]})

chunks = []; manifest = {'meshes': [], 'inst': instances}
off = 0
for name, prims in meshes:
    md = {'name': name, 'p': []}
    for P, I, col in prims:
        # recentrar para que int16 alcance (offset por primitiva)
        o = np.round(P.mean(0)).astype(np.int64)
        q = np.round((P - o)*100).astype(np.int64)
        assert q.min() >= -32768 and q.max() <= 32767, (name, q.min(), q.max())
        pos = q.astype('<i2').tobytes()
        nv = len(P)
        dt = '<u2' if nv < 65536 else '<u4'
        idx = I.astype(dt).tobytes()
        pad = (-len(pos)) % 4
        chunks += [pos, b'\0'*pad, idx, b'\0'*((-len(idx))%4)]
        md['p'].append({'o': o.tolist(), 'nv': nv, 'ni': len(I), 'i32': int(nv >= 65536), 'c': [round(c,3) for c in col],
                        'po': off, 'io': off + len(pos) + pad})
        off += len(pos) + pad + len(idx) + ((-len(idx))%4)
    manifest['meshes'].append(md)
blob = b''.join(chunks)
open(sys.argv[2],'wb').write(blob)
json.dump(manifest, open(sys.argv[3],'w'), separators=(',',':'))
print('bin', len(blob), 'gz', len(zlib.compress(blob,9)), 'b64', len(base64.b64encode(blob)), 'b64gz', len(zlib.compress(base64.b64encode(blob),9)))
print('manifest', len(json.dumps(manifest, separators=(',',':'))))
for md in manifest['meshes']: print(md['name'], [(p['nv'],p['ni']) for p in md['p']])
