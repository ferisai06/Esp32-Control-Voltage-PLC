# Tesela un .STEP (KiCad, SolidWorks…) y lo exporta a GLB conservando nombres y colores.
# Uso: python step2glb.py placa.step salida.glb [deflexion_mm=0.12] [angulo_rad=0.7]
# Requiere: pip install cadquery-ocp
import sys
from OCP.STEPCAFControl import STEPCAFControl_Reader
from OCP.TDocStd import TDocStd_Document
from OCP.TCollection import TCollection_ExtendedString, TCollection_AsciiString
from OCP.XCAFDoc import XCAFDoc_DocumentTool
from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.RWGltf import RWGltf_CafWriter, RWGltf_WriterTrsfFormat
from OCP.RWMesh import RWMesh_CoordinateSystem, RWMesh_NameFormat
from OCP.Message import Message_ProgressRange
from OCP.OCP.collections import IndexedDataMap_TCollection_AsciiString_TCollection_AsciiString as FileInfo

src, out = sys.argv[1], sys.argv[2]
defl = float(sys.argv[3]) if len(sys.argv) > 3 else 0.12
ang = float(sys.argv[4]) if len(sys.argv) > 4 else 0.7

doc = TDocStd_Document(TCollection_ExtendedString("XmlOcaf"))
r = STEPCAFControl_Reader(); r.SetNameMode(True); r.SetColorMode(True)
assert r.ReadFile(src) == 1, 'no se pudo leer ' + src
r.Transfer(doc)
shape = XCAFDoc_DocumentTool.ShapeTool_s(doc.Main()).GetOneShape()
BRepMesh_IncrementalMesh(shape, defl, False, ang, True)

w = RWGltf_CafWriter(TCollection_AsciiString(out), True)
w.SetTransformationFormat(RWGltf_WriterTrsfFormat.RWGltf_WriterTrsfFormat_TRS)
w.SetNodeNameFormat(RWMesh_NameFormat.RWMesh_NameFormat_InstanceOrProduct)
w.SetMeshNameFormat(RWMesh_NameFormat.RWMesh_NameFormat_Product)
w.SetMergeFaces(True)
w.ChangeCoordinateSystemConverter().SetInputLengthUnit(0.001)
w.ChangeCoordinateSystemConverter().SetInputCoordinateSystem(RWMesh_CoordinateSystem.RWMesh_CoordinateSystem_Zup)
print('ok' if w.Perform(doc, FileInfo(), Message_ProgressRange()) else 'error')
