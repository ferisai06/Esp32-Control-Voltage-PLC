"""
Convierte los .STEP de la PCB (KiCad) y del módulo LM2596 en los assets del visor 3D.

  python step_a_web.py PCB.step LM2596.step salida/

Genera en salida/:
  main.glb, lm2596.glb  → mallas con nombres y colores del STEP (entrada de armar_glb.mjs)
  pcb_capas.png         → R = cobre inferior, G = cobre superior (+ pads), B = sustrato (agujeros = 0)

Requiere:  pip install cadquery-ocp pillow
"""
import sys, os
from OCP.STEPCAFControl import STEPCAFControl_Reader
from OCP.TDocStd import TDocStd_Document
from OCP.TCollection import TCollection_ExtendedString, TCollection_AsciiString
from OCP.XCAFDoc import XCAFDoc_DocumentTool
from OCP.OCP.collections import Sequence_TDF_Label, IndexedDataMap_TCollection_AsciiString_TCollection_AsciiString as InfoMap
from OCP.TDF import TDF_Label
from OCP.TDataStd import TDataStd_Name
from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.RWGltf import RWGltf_CafWriter
from OCP.Message import Message_ProgressRange
from OCP.TopExp import TopExp_Explorer
from OCP.TopAbs import TopAbs_FACE
from OCP.TopoDS import TopoDS
from OCP.BRep import BRep_Tool
from OCP.TopLoc import TopLoc_Location
from PIL import Image, ImageDraw, ImageChops

# contorno de la placa en mm (KiCad); debe coincidir con BX0/BX1/BY0/BY1 del index.html
X0, X1, Y0, Y1 = 77.0, 189.0, -154.0, -37.0
TEX = 2048


def leer(path):
    doc = TDocStd_Document(TCollection_ExtendedString('doc'))
    r = STEPCAFControl_Reader(); r.SetNameMode(True); r.SetColorMode(True)
    if not r.ReadFile(path): raise SystemExit('No se pudo leer ' + path)
    r.Transfer(doc)
    return doc, XCAFDoc_DocumentTool.ShapeTool_s(doc.Main())


def a_glb(path, dst):
    doc, st = leer(path)
    free = Sequence_TDF_Label(); st.GetFreeShapes(free)
    for i in range(1, free.Length() + 1):
        BRepMesh_IncrementalMesh(st.GetShape_s(free.Value(i)), 0.08, False, 0.4, True)
    RWGltf_CafWriter(TCollection_AsciiString(dst), True).Perform(doc, InfoMap(), Message_ProgressRange())
    return doc, st


def nombre(l):
    a = TDataStd_Name()
    return a.Get().ToExtString() if l.FindAttribute(TDataStd_Name.GetID_s(), a) else ''


def capas(doc, st, dst):
    free = Sequence_TDF_Label(); st.GetFreeShapes(free)
    ch = Sequence_TDF_Label(); st.GetComponents_s(free.Value(1), ch)
    layers = {}
    for i in range(1, ch.Length() + 1):
        l = ch.Value(i); ref = TDF_Label(); st.GetReferredShape_s(l, ref)
        nm = nombre(ref)
        for k in ('copper', 'pad', 'via', 'PCB'):
            if nm.endswith('_' + k): layers[k] = st.GetShape_s(l)
    S = 2  # sobremuestreo para bordes suaves
    img = {k: Image.new('L', (TEX * S, TEX * S), 0) for k in ('top', 'bot', 'board')}
    drw = {k: ImageDraw.Draw(v) for k, v in img.items()}
    P = lambda x, y: ((x - X0) * TEX * S / (X1 - X0), (Y1 - y) * TEX * S / (Y1 - Y0))
    for lname, shp in layers.items():
        BRepMesh_IncrementalMesh(shp, 0.01, False, 0.2, True)
        ex = TopExp_Explorer(shp, TopAbs_FACE)
        while ex.More():
            f = TopoDS.Face(ex.Current()); ex.Next(); loc = TopLoc_Location()
            tri = BRep_Tool.Triangulation_s(f, loc)
            if tri is None: continue
            tr = loc.Transformation()
            pts = [tri.Node(k).Transformed(tr) for k in range(1, tri.NbNodes() + 1)]
            zs = [p.Z() for p in pts]
            if max(zs) - min(zs) > 0.02: continue          # paredes verticales
            z = zs[0]
            tgt = ('board' if z > 1.4 else None) if lname == 'PCB' else ('top' if z > 1.0 else 'bot')
            if not tgt: continue
            for k in range(1, tri.NbTriangles() + 1):
                drw[tgt].polygon([P(pts[n - 1].X(), pts[n - 1].Y()) for n in tri.Triangle(k).Get()], fill=255)
    im = {k: v.resize((TEX, TEX), Image.LANCZOS) for k, v in img.items()}
    out = Image.merge('RGB', (im['bot'], im['top'], im['board']))
    out = out.point(lambda v: int(round(v / 255 * 3)) * 85).quantize(colors=64, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
    out.save(dst, optimize=True)


if __name__ == '__main__':
    pcb, lm, out = sys.argv[1], sys.argv[2], sys.argv[3]
    os.makedirs(out, exist_ok=True)
    doc, st = a_glb(pcb, os.path.join(out, 'main.glb'))
    a_glb(lm, os.path.join(out, 'lm2596.glb'))
    capas(doc, st, os.path.join(out, 'pcb_capas.png'))
    print('Listo:', os.listdir(out))
