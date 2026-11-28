// Une main.glb + lm2596.glb, renombra materiales por función, coloca el LM2596 sobre IN±/OUT±,
// quita las capas de cobre (van como textura) y comprime con meshopt.
//   npm i @gltf-transform/core @gltf-transform/functions @gltf-transform/extensions meshoptimizer
//   node armar_glb.mjs salida/ ../../assets/pcb_plc.glb
import { NodeIO } from '@gltf-transform/core';
import { KHRMeshQuantization, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptEncoder } from 'meshoptimizer';
import { weld, quantize, dedup, prune, mergeDocuments, unpartition, join, meshopt } from '@gltf-transform/functions';
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions([KHRMeshQuantization, EXTMeshoptCompression]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const main = await io.read(process.argv[2] + '/main.glb');
const lm = await io.read(process.argv[2] + '/lm2596.glb');
const key = m => m.getBaseColorFactor().slice(0, 3).map(v => v.toFixed(2)).join(',');
// nombres semánticos por color (KiCad / modelo LM2596)
const MAIN = { '0.09,0.42,0.17': 'tb_body', '0.65,0.64,0.57': 'metal', '0.75,0.46,0.21': 'res_body', '0.62,0.15,0.02': 'cap_disc',
  '0.02,0.02,0.02': 'black_plastic', '0.71,0.50,0.21': 'pin_gold', '0.45,0.01,0.00': 'cap_film', '0.08,0.20,0.14': 'fr4', '0.70,0.61,0.00': 'copper', '0.50,0.50,0.50': 'pad' };
const LM = { '0.00,0.14,1.00': 'lm_mask', '0.00,0.11,1.00': 'lm_mask', '0.00,0.22,1.00': 'lm_trim', '0.00,0.05,0.22': 'lm_mask_dark', '1.00,1.00,1.00': 'lm_silk',
  '0.78,0.82,0.85': 'lm_metal', '0.05,0.05,0.05': 'lm_black', '0.00,0.00,0.00': 'lm_black', '0.01,0.01,0.01': 'lm_black', '0.34,0.14,0.03': 'lm_smd',
  '0.59,0.64,0.85': 'lm_cap_top', '0.84,0.84,0.84': 'lm_gray', '0.68,0.63,0.53': 'lm_tan' };
main.getRoot().listMaterials().forEach(m => m.setName(MAIN[key(m)] || ('main_' + key(m))));
const canon = {};
lm.getRoot().listMaterials().forEach(m => { const n = LM[key(m)] || ('lm_' + key(m)); m.setName(n); if (canon[n]) m.setBaseColorFactor(canon[n]); else canon[n] = m.getBaseColorFactor(); });
// colocar el LM2596 sobre sus pines IN±/OUT± (marco KiCad, metros)
const lroot = lm.getRoot().getDefaultScene().listChildren()[0];
lroot.setName('LM2596');
lroot.setRotation([0, 0, Math.SQRT1_2, Math.SQRT1_2]);
lroot.setTranslation([0.16531, -0.05903, -0.019275]);
lroot.listChildren().forEach(c => c.setName('LM2596_body'));
if (lroot.getMesh()) lroot.getMesh().setName('LM2596');
mergeDocuments(main, lm);
const scenes = main.getRoot().listScenes();
const sc = scenes[0];
const asm = sc.listChildren()[0]; asm.setName('PCB_PLC');
scenes[1].listChildren().forEach(n => { scenes[1].removeChild(n); asm.addChild(n); });
scenes[1].dispose();
// quitar capas de cobre (van como textura) y los bornes que ocupa el módulo 4-20 mA
for (const n of asm.listChildren()) {
  const nm = n.getName();
  const kids = n.listChildren();
  const part = kids[0] ? kids[0].getMesh()?.getName() : n.getMesh()?.getName();
  if (/^=>/.test(nm) && part) n.setName(part.replace('PCB_ESP_ISAI_', 'PCB_'));
  if (/^PCB_(copper|pad|via)$/.test(n.getName()) || nm === 'DC-AC1' || nm === 'DC-AC2') { n.dispose(); continue; }
  kids.forEach(k => { if (/^=>/.test(k.getName())) k.setName((k.getMesh()?.getName() || 'part')); });
}
await main.transform(dedup(), prune(), join({ keepNamed: false }), weld({ tolerance: 0.00001 }), quantize({ quantizePosition: 14, quantizeNormal: 10 }), dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14, quantizeNormal: 10 }), unpartition());
await io.write(process.argv[3] || process.argv[2] + '/pcb_plc.glb', main);
for (const n of main.getRoot().listNodes()) if (n.getParentNode() === asm || n === asm) console.log(n.getName());
console.log(main.getRoot().listMaterials().map(m => m.getName()).join(' '));
