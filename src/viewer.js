/* =====================================================================
   Escena 3D (Three.js) · PCB integrada real
   Geometría teselada del .STEP de KiCad (placa, cobre, pads, borneras,
   resistencias, LM324, LM7810…) + .STEP del módulo LM2596.
   La ESP32 y el transmisor 4-20 mA no traen modelo en el STEP: se modelan
   aquí sobre sus pads reales.
   ===================================================================== */
const V3 = { ok: false };
// Mallas del STEP: posiciones int16 (unidad 0.01 mm) + índices. Generado con OpenCASCADE.
const PCB3D_B64 = '__PCB3D_B64__';
const PCB3D_MAN = __PCB3D_MAN__;

/* Bloques funcionales (coordenadas KiCad en mm: x, z = −y de KiCad) */
const BLOCKS = [
  { id: 'pwr', n: 1, short: 'Alimentación', title: 'Alimentación 24 V + Buck LM2596', sub: 'J5 · +24 V / GND · módulo DC-DC',
    box: [86, 37.5, 140.5, 88], h: 19, at: [129, 21, 63], part: 'lm', ch: -1,
    html: 'La bornera <b>J5</b> recibe <b>+24 V</b>. El módulo DC-DC <b>LM2596</b> (buck ajustable, PCB azul) baja el voltaje para alimentar la ESP32 y la lógica de la placa.',
    specs: ['Entrada 24 V DC', 'Buck LM2596', 'Trimpot de ajuste'] },
  { id: 'esp', n: 2, short: 'ESP32 BLE', title: 'ESP32 NodeMCU-32S · Bluetooth LE', sub: 'U1 · ESP32-WROOM-32 · 38 pines · USB-C',
    box: [151, 33.5, 183, 90.5], h: 17, at: [167, 21, 66], part: 'esp', ch: -1,
    html: 'Corre <code>plc_ble.py</code> y se anuncia como <b>ESP32-PLC</b> (servicio Nordic UART). Genera PWM de 5 kHz en GPIO25 / 26 / 27 hacia la etapa analógica. El LED azul indica el enlace BLE.',
    specs: ['BLE · NUS', 'PWM 5 kHz', 'GPIO25 · 26 · 27'] },
  { id: 'ana', n: 3, short: 'Etapa LM324', title: 'Etapa analógica LM324', sub: 'U2 LM324 en zócalo DIP-14 · U3 LM7810 · resistencias de precisión',
    box: [108, 86, 182, 151], h: 9, at: [141.5, 12, 99], part: 'u2', ch: 0,
    html: 'Cada PWM pasa por un filtro RC y un amplificador del <b>LM324</b> (DIP-14). El <b>LM7810</b> (TO-220) regula su riel. Salidas en bornera: <b>J1 0–10 V</b> y <b>J2 0.5–4.5 V</b>. <b>AO3 (0–5 V)</b> va por dentro al transmisor 4–20 mA. <b>J4</b> (GND · SIG · VCC) es la entrada para un sensor <b>NTC</b>.',
    specs: ['AO1 0–10 V · J1', 'AO2 0.5–4.5 V · J2', 'AO3 0–5 V → V→I', 'J4 NTC'] },
  { id: 'mod', n: 4, short: 'Transmisor 4-20 mA', title: 'Transmisor 4–20 mA', sub: 'Módulo convertidor voltaje → corriente (电压转电流模块)',
    box: [82, 92.5, 107, 153.5], h: 21, at: [94.5, 24, 116], part: 'mod', ch: 3,
    html: 'Convierte <b>AO3 (0–5 V, interna)</b> en un lazo de corriente <b>4–20 mA</b> para el PLC. Trimpots <b>ZERO</b> (4 mA) y <b>SPAN</b> (20 mA). VCC y GND van con pines soldados; la señal sale por su clema de 1 polo <b>4–20 mA</b>.',
    specs: ['Entrada 0–5 V', 'Clema 1 polo · OUT', 'ZERO / SPAN'] },
];

const BLOCKS_EN = {
  pwr: { short: 'Power', title: '24 V supply + LM2596 buck', sub: 'J5 · +24 V / GND · DC-DC module',
    html: 'Terminal <b>J5</b> receives <b>+24 V</b>. The <b>LM2596</b> DC-DC module (adjustable buck, blue PCB) steps the voltage down to power the ESP32 and the board logic.',
    specs: ['24 V DC input', 'LM2596 buck', 'Adjustment trimpot'] },
  esp: { short: 'ESP32 BLE', title: 'ESP32 NodeMCU-32S · Bluetooth LE', sub: 'U1 · ESP32-WROOM-32 · 38 pins · USB-C',
    html: 'Runs <code>plc_ble.py</code> and advertises as <b>ESP32-PLC</b> (Nordic UART service). Generates 5 kHz PWM on GPIO25 / 26 / 27 for the analog stage. The blue LED shows the BLE link.',
    specs: ['BLE · NUS', '5 kHz PWM', 'GPIO25 · 26 · 27'] },
  ana: { short: 'LM324 stage', title: 'LM324 analog stage', sub: 'U2 LM324 in DIP-14 socket · U3 LM7810 · precision resistors',
    html: 'Each PWM goes through an RC filter and an <b>LM324</b> amplifier (DIP-14). The <b>LM7810</b> (TO-220) regulates its rail. Terminal outputs: <b>J1 0–10 V</b> and <b>J2 0.5–4.5 V</b>. <b>AO3 (0–5 V)</b> goes internally to the 4–20 mA transmitter. <b>J4</b> (GND · SIG · VCC) is the input for an <b>NTC</b> sensor.',
    specs: ['AO1 0–10 V · J1', 'AO2 0.5–4.5 V · J2', 'AO3 0–5 V → V→I', 'J4 NTC'] },
  mod: { short: '4-20 mA transmitter', title: '4–20 mA transmitter', sub: 'Voltage → current converter module',
    html: 'Converts <b>AO3 (0–5 V, internal)</b> into a <b>4–20 mA</b> current loop for the PLC. <b>ZERO</b> (4 mA) and <b>SPAN</b> (20 mA) trimpots. VCC and GND are soldered pins; the signal leaves through its 1-pole <b>4–20 mA</b> terminal.',
    specs: ['0–5 V input', '1-pole terminal · OUT', 'ZERO / SPAN'] },
};
const bT = (b, k) => (LANG === 'en' && BLOCKS_EN[b.id] ? BLOCKS_EN[b.id][k] : b[k]);

function init3D() {
  const stage = $('#stage'), canvas = $('#scene');
  if (!window.THREE) { stage.classList.add('no3d'); return; }
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); }
  catch (e) { stage.classList.add('no3d'); return; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0d1117, 32, 70);
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 220);
  const TGT0 = new THREE.Vector3(-0.9, 0.9, 0.35);
  const target = TGT0.clone(), tgtGoal = TGT0.clone();

  scene.add(new THREE.HemisphereLight(0xe6edf6, 0x14100c, 0.38));
  const key = new THREE.DirectionalLight(0xfff3e4, 0.72); key.position.set(-5, 14, 10); scene.add(key);
  const rim = new THREE.DirectionalLight(0x58b8ff, 0.32); rim.position.set(10, 6, -9); scene.add(rim);
  const warm = new THREE.PointLight(0xd47a46, 0.5, 42); warm.position.set(-10, 6, -7); scene.add(warm);

  const M = (color, o) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.55, metalness: 0.1 }, o || {}));
  const maxAniso = renderer.capabilities.getMaxAnisotropy ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 1;
  function canvasTex(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); draw(g, w, h);
    const t = new THREE.CanvasTexture(c); t.anisotropy = maxAniso;
    return { tex: t, canvas: c, ctx: g };
  }
  function roundRect(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  // texto girado −90° en un canvas que se pega con su parte superior hacia −z (se lee de izquierda a derecha en la vista principal)
  function rotText(g, t, x, y, font, color, align) {
    g.save(); g.translate(x, y); g.rotate(-Math.PI / 2);
    g.fillStyle = color; g.font = font; g.textAlign = align || 'center'; g.textBaseline = 'middle'; g.fillText(t, 0, 0); g.restore();
  }

  /* ---------- reflejos (entorno de estudio para el cobre y los metales) ---------- */
  const envSrc = canvasTex(512, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#6a7482'); gr.addColorStop(0.45, '#2c333d'); gr.addColorStop(0.55, '#14181e'); gr.addColorStop(1, '#07090c');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,240,222,.95)'; g.fillRect(70, 26, 120, 34); g.fillRect(320, 34, 110, 26);
    g.fillStyle = 'rgba(120,200,255,.55)'; g.fillRect(205, 70, 80, 16);
    g.fillStyle = 'rgba(212,122,70,.5)'; g.fillRect(450, 80, 50, 22);
  }).tex;
  envSrc.mapping = THREE.EquirectangularReflectionMapping;
  let envMap = null;
  try { const pm = new THREE.PMREMGenerator(renderer); envMap = pm.fromEquirectangular(envSrc).texture; pm.dispose(); scene.environment = envMap; } catch (e) { /* sin reflejos */ }

  const dotTex = canvasTex(64, 64, (g, w, h) => {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.75)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, w, h);
  }).tex;

  /* ---------- materiales fieles a la placa física ---------- */
  const MAT = {
    fr4: M(0xB5A472, { roughness: 0.74, metalness: 0, transparent: true, opacity: 0.9, envMapIntensity: 0.1, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 }),
    cu: M(0xC87544, { metalness: 0.85, roughness: 0.3, envMapIntensity: 1.15 }),
    pad: M(0xCF8450, { metalness: 0.88, roughness: 0.26, envMapIntensity: 1.2 }),
    steel: M(0xc4c9cf, { metalness: 0.9, roughness: 0.32 }),
    gold: M(0xd9a740, { metalness: 0.9, roughness: 0.28 }),
    black: M(0x1C1C1C, { roughness: 0.8, metalness: 0.04, envMapIntensity: 0.5 }),
    tblock: M(0x1C1C1C, { roughness: 0.74, metalness: 0.04, envMapIntensity: 0.5 }),
    res: M(0x2B7BBA, { roughness: 0.4, metalness: 0.08 }),
    disc: M(0xC4612B, { roughness: 0.5 }),
    film: M(0x8E2B1C, { roughness: 0.45 }),
    lmPcb: M(0x1B5E91, { roughness: 0.55 }),
    lmEdge: M(0x164d77, { roughness: 0.6 }),
    trim: M(0x1D6FA5, { roughness: 0.42 }),
    modPcb: M(0x1E824C, { roughness: 0.55 }),
    brass: M(0xc9a65a, { metalness: 0.85, roughness: 0.3 }),
  };
  const LMMAT = [M(0xc9ced4, { metalness: 0.8, roughness: 0.32 }), M(0x161616, { roughness: 0.6 }), M(0x0a0a0a), M(0x9a5424, { metalness: 0.7, roughness: 0.35 }),
    M(0xeeeeea, { roughness: 0.7 }), MAT.trim, MAT.trim, MAT.lmPcb, MAT.lmEdge, M(0xc2c7ce, { metalness: 0.85, roughness: 0.3 }),
    M(0xd4d4d4, { metalness: 0.7, roughness: 0.35 }), M(0x9c8f6e, { roughness: 0.8 }), M(0x111111, { roughness: 0.5 })];
  // NodeMCU-32S (STEP de Rhino): 0 botón, 1 metal (blindaje, pines, USB-C), 2 SMD, 3 tantalio, 4 pads dorados, 5 PCB negra, 6 serigrafía, 7-8 regulador
  const ESPMAT = [M(0x2a2a2a), M(0xd2d6db, { metalness: 0.92, roughness: 0.24 }), M(0x161616, { roughness: 0.5 }), M(0xe8b21e, { roughness: 0.45 }),
    MAT.gold, M(0x1C1C1C, { roughness: 0.68, envMapIntensity: 0.5 }), M(0xeeeeee, { roughness: 0.8 }), M(0x141414, { roughness: 0.45 }), M(0x0a0a0a)];
  const near = (c, r, g, b) => Math.abs(c[0] - r) + Math.abs(c[1] - g) + Math.abs(c[2] - b) < 0.09;
  function matFor(mesh, k, c) {
    if (mesh === 'PCB_ESP_ISAI_PCB') return MAT.fr4;
    if (mesh === 'PCB_ESP_ISAI_copper' || mesh === 'PCB_ESP_ISAI_via') return MAT.cu;
    if (mesh === 'PCB_ESP_ISAI_pad') return MAT.pad;
    if (mesh === 'LM2596') return LMMAT[k] || MAT.black;
    if (mesh === 'ESP32') return ESPMAT[k] || MAT.black;
    if (near(c, 0.09, 0.42, 0.17)) return MAT.tblock;          // cuerpo de bornera (KiCad lo exporta verde)
    if (near(c, 0.75, 0.46, 0.21)) return MAT.res;             // cuerpo de resistencia
    if (near(c, 0.65, 0.64, 0.57)) return MAT.steel;           // patas, tornillos
    if (near(c, 0.71, 0.5, 0.21)) return MAT.gold;             // pines dorados
    if (near(c, 0.62, 0.15, 0.02)) return MAT.disc;            // capacitor cerámico
    if (near(c, 0.45, 0.01, 0)) return MAT.film;               // capacitor de película
    if (c[0] < 0.06 && c[1] < 0.06 && c[2] < 0.06) return MAT.black;
    return M(new THREE.Color(c[0], c[1], c[2]).getHex());
  }

  /* ---------- jerarquía: mundo ← board (rotado como en la foto) ← kic (mm de KiCad) ---------- */
  const CX = 133, CZ = 95.5, LIFT = 8;                         // centro de la placa · altura de los separadores (mm)
  const pivot = new THREE.Group(); scene.add(pivot);
  const board = new THREE.Group(); board.rotation.y = -Math.PI / 2; board.scale.setScalar(0.1); board.position.y = LIFT / 10; pivot.add(board);
  const kic = new THREE.Group(); kic.position.set(-CX, 0, -CZ); board.add(kic);
  const box = (w, h, d, mat, x, y, z, parent) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); (parent || kic).add(m); return m; };
  const cyl = (r, h, mat, x, y, z, parent, seg) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg || 18), mat); m.position.set(x, y, z); (parent || kic).add(m); return m; };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const TOP = 1.6;                                             // cara superior de la placa (mm)

  /* ---------- decodificar las mallas del STEP ---------- */
  const raw = atob(PCB3D_B64), buf = new ArrayBuffer(raw.length), u8 = new Uint8Array(buf);
  for (let k = 0; k < raw.length; k++) u8[k] = raw.charCodeAt(k);
  const GEO = PCB3D_MAN.meshes.map(m => m.p.map(p => {
    const q = new Int16Array(buf, p.po, p.nv * 3), f = new Float32Array(p.nv * 3), o = p.o;
    for (let k = 0; k < p.nv * 3; k += 3) { f[k] = q[k] / 100 + o[0]; f[k + 1] = q[k + 1] / 100 + o[1]; f[k + 2] = q[k + 2] / 100 + o[2]; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(f, 3));
    g.setIndex(new THREE.BufferAttribute(p.i32 ? new Uint32Array(buf, p.io, p.ni) : new Uint16Array(buf, p.io, p.ni), 1));
    g.computeVertexNormals(); g.computeBoundingBox();
    return { g, c: p.c };
  }));
  const parts = { lm: new THREE.Group(), esp: new THREE.Group(), mod: new THREE.Group(), u2: new THREE.Group(), u3: new THREE.Group() };
  Object.values(parts).forEach(p => kic.add(p));
  const PART_OF = { LM2596: 'lm', 'IN+1': 'lm', 'IN-1': 'lm', 'OUT+1': 'lm', 'OUT-1': 'lm', U2: 'u2', U3: 'u3', ESP32: 'esp' };
  const inst = {};
  PCB3D_MAN.inst.forEach(it => {
    if (it.n === 'DC-AC1' || it.n === 'DC-AC2') return;        // pads del módulo 4-20 mA: van pines soldados (se modelan abajo)
    const grp = new THREE.Group(); grp.name = it.n;
    grp.position.fromArray(it.t); grp.quaternion.set(it.r[0], it.r[1], it.r[2], it.r[3]);
    const mname = PCB3D_MAN.meshes[it.m].name;
    GEO[it.m].forEach((pg, k) => { const mesh = new THREE.Mesh(pg.g, matFor(mname, k, pg.c)); mesh.userData.inst = it.n; grp.add(mesh); });
    (parts[PART_OF[it.n]] || kic).add(grp); inst[it.n] = grp;
  });
  // módulo LM2596 (STEP aparte): sobre sus pines IN± / OUT±, entrada hacia +z, trimpot hacia x = 120
  const lm = inst.LM2596;
  lm.rotation.set(0, Math.PI / 2, 0); lm.quaternion.setFromEuler(lm.rotation);
  lm.position.set(128.64 + 36.7, TOP + 2.5 - 23.4, 63.24 - 4.2);
  const MB = TOP + 3, MT = MB + 1.6;                          // base y cara superior del módulo 4-20 mA
  // NodeMCU-32S (STEP aparte) en zócalos hembra de 8.5 mm: pines a lo largo de z, USB-C hacia el borde (z = 37)
  const SOCK = 8.5;
  const espM = inst.ESP32;
  espM.rotation.set(0, Math.PI / 2, 0); espM.quaternion.setFromEuler(espM.rotation);
  espM.position.set(167.05 + 12.95, TOP + SOCK + 4.07, 64.93 + 24.05);
  const meshesOf = n => (inst[n] ? inst[n].children : []);
  const ownMat = (n, base) => { const m = base.clone(); meshesOf(n).forEach(me => { if (me.material === base) me.material = m; }); return m; };

  /* ---------- separadores de latón y tornillos en los 4 barrenos ---------- */
  [[81, 41], [184.75, 41], [81, 149.75], [184.75, 149.75]].forEach(([x, z]) => {
    cyl(2.7, LIFT, MAT.brass, x, -LIFT / 2, z, kic, 6);
    cyl(2.8, 1.2, MAT.steel, x, TOP + 0.6, z, kic, 20);
    box(3.2, 0.3, 0.5, M(0x2a2d33), x, TOP + 1.25, z);
  });

  /* ---------- suelo ---------- */
  const floorTex = canvasTex(512, 512, (g) => {
    const r = g.createRadialGradient(256, 256, 0, 256, 256, 256);
    r.addColorStop(0, 'rgba(0,120,190,.32)'); r.addColorStop(0.45, 'rgba(212,122,70,.10)'); r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r; g.fillRect(0, 0, 512, 512);
  }).tex;
  const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 64), new THREE.MeshBasicMaterial({ map: floorTex, transparent: true, depthWrite: false }));
  floor.rotation.x = -Math.PI / 2; scene.add(floor);
  const floorTexL = canvasTex(512, 512, (g) => {
    const r = g.createRadialGradient(256, 256, 0, 256, 256, 256);
    r.addColorStop(0, 'rgba(255,255,255,.75)'); r.addColorStop(0.5, 'rgba(212,122,70,.08)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 512, 512);
  }).tex;
  const mkGrid = (c1, c2, op) => { const gr = new THREE.GridHelper(60, 60, c1, c2); gr.material.transparent = true; gr.material.opacity = op; gr.material.depthWrite = false; gr.position.y = 0.003; scene.add(gr); return gr; };
  const grid = mkGrid(0x0097e6, 0x1f2a36, 0.14), gridL = mkGrid(0x0079c2, 0x9aa6b2, 0.22); gridL.visible = false;
  const shTex = canvasTex(256, 256, (g) => {
    const r = g.createRadialGradient(128, 128, 30, 128, 128, 128);
    r.addColorStop(0, 'rgba(0,0,0,.8)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 256, 256);
  }).tex;
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(17, 17), new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.006; scene.add(shadow);

  /* ---------- LM324: montado en su porta-integrados, con marca en el encapsulado ---------- */
  const SOCKH = 4.2;                                           // altura del porta-integrados DIP-14
  if (inst.U2) inst.U2.position.y += SOCKH - 0.6;
  (() => {
    const body = meshesOf('U2').find(m => m.material === MAT.black);
    const top = TOP + SOCKH - 0.6 + (body ? body.geometry.boundingBox.max.y : 3.3) + 0.03;
    const L = canvasTex(128, 380, (g, w, h) => {
      g.fillStyle = '#1e1f22'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#121214'; g.beginPath(); g.arc(w / 2, h, 22, Math.PI, 0); g.fill();
      g.fillStyle = '#3a3d42'; g.beginPath(); g.arc(w - 26, h - 46, 8, 0, Math.PI * 2); g.fill();
      rotText(g, 'LM324N', w / 2 - 10, h / 2, '700 50px "JetBrains Mono", monospace', '#c9ced6');
      rotText(g, 'TI · 2618', w / 2 + 34, h / 2, '600 26px "JetBrains Mono", monospace', '#8b939e');
    });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(6.3, 18.6), new THREE.MeshBasicMaterial({ map: L.tex }));
    p.geometry.rotateX(-Math.PI / 2); p.position.set(141.53, top, 98.96); parts.u2.add(p);
  })();

  /* ---------- ESP32 (NodeMCU-32S, STEP real) · zócalos, LEDs y marca del blindaje ---------- */
  const metal = MAT.steel, gold = MAT.gold;
  const espPick = meshesOf('ESP32').slice();
  [155.45, 178.66].forEach(x => {                                         // zócalos hembra 1x19
    espPick.push(box(2.5, SOCK, 48.8, M(0x1C1C1C, { roughness: 0.62, envMapIntensity: 0.6 }), x, TOP + SOCK / 2, 64.93));
    for (let k = 0; k < 19; k++) box(1.0, 0.05, 1.0, M(0x050505), x, TOP + SOCK + 0.03, 42.07 + k * 2.54);
  });
  // marca sobre el blindaje del WROOM (coordenadas del modelo, mm)
  const shieldLbl = canvasTex(354, 314, (g, w, h) => {
    g.fillStyle = '#d9dde2'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#3a4048'; g.font = '700 30px "JetBrains Mono", monospace'; g.textAlign = 'center';
    g.fillText('ESP32-WROOM-32', w / 2, 64);
    g.font = '600 19px "JetBrains Mono", monospace'; g.fillStyle = '#5b636d';
    g.fillText('Wi-Fi · Bluetooth LE', w / 2, 104); g.fillText('ESP32-PLC', w / 2, 136);
    g.strokeStyle = '#7c848e'; g.lineWidth = 4; roundRect(g, w / 2 - 46, 168, 92, 92, 12); g.stroke();
    g.fillStyle = '#7c848e'; g.font = '700 42px Rajdhani, sans-serif'; g.fillText('BLE', w / 2, 230);
  });
  const shGeo = new THREE.PlaneGeometry(17.2, 15.2); shGeo.rotateX(-Math.PI / 2);
  const shTop = new THREE.Mesh(shGeo, new THREE.MeshBasicMaterial({ map: shieldLbl.tex, polygonOffset: true, polygonOffsetFactor: -2 }));
  shTop.position.set(15.6, 3.33, -12.93); espM.add(shTop);
  // LEDs: rojo de alimentación y azul de enlace BLE (GPIO2)
  const pwrLed = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.6, 0.8), M(0xff2222, { emissive: 0xff1111, emissiveIntensity: 1.6 }));
  pwrLed.position.set(41.5, 0.3, -6.2); espM.add(pwrLed);
  const espGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, color: 0xff3030, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }));
  espGlow.position.set(41.5, 1.2, -6.2); espGlow.scale.set(7, 7, 1); espM.add(espGlow);
  const bleMat = M(0x111827, { emissive: 0x0097e6, emissiveIntensity: 0.3 });
  const bleLed = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.6, 0.8), bleMat); bleLed.position.set(41.5, 0.3, -19.8); espM.add(bleLed);
  const bleGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, color: 0x0097e6, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  bleGlow.position.set(41.5, 1.3, -19.8); espM.add(bleGlow);

  /* ---------- transmisor 4-20 mA (电压转电流模块, PCB verde) · mm, según la placa armada ---------- */
  const MX = 94.5, MZ = 123, MW = 24, ML = 61, MX0 = MX - MW / 2, MZ0 = MZ - ML / 2;
  const modBoard = box(MW, 1.6, ML, MAT.modPcb, MX, MB + 0.8, MZ, parts.mod);
  const PPM = 20;                                                   // px por mm del serigrafiado
  const P = (x, z) => [(x - MX0) * PPM, (z - MZ0) * PPM];
  // pines soldados: entrada GND / IN+ y salida GND / OUT / VCC
  const MPINS = [[92.0, 96.21], [97.08, 96.21], [89.33, 142.99], [94.41, 142.99], [99.49, 142.99]];
  MPINS.forEach(([x, z]) => {
    box(2.5, 2.5, 2.5, MAT.black, x, TOP + 1.25, z, parts.mod);
    cyl(0.32, MT - TOP + 1.6, gold, x, TOP + (MT - TOP + 1.6) / 2, z, parts.mod, 8);
    const sj = new THREE.Mesh(new THREE.SphereGeometry(0.95, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), M(0xc7ccd2, { metalness: 0.9, roughness: 0.25 }));
    sj.scale.set(1, 0.55, 1); sj.position.set(x, MT + 0.01, z); parts.mod.add(sj);                     // soldadura
  });
  // componentes SMD (x, z, ancho x, largo z, alto, tipo)
  const SMD = [];
  const r0805 = (x, z, rot) => SMD.push([x, z, rot ? 1.25 : 2.0, rot ? 2.0 : 1.25, 0.5, 'R']);
  [108.6, 111.4, 114.2, 117.0, 119.8, 122.6].forEach(z => r0805(85.6, z));     // columna izquierda R13…R16, R8, R7
  [104.6, 107.2].forEach(z => r0805(102.8, z));                                 // R2, R3 junto al IC
  r0805(91.0, 104.4); r0805(93.8, 104.4, false);                               // R1, R17
  [[93.2, 124.6], [96.6, 124.6], [100.0, 124.6]].forEach(([x, z]) => r0805(x, z)); // R9, R10, R4
  r0805(93.2, 128.6); r0805(96.6, 128.6, true);                                 // R5, R6
  SMD.push([99.6, 118.2, 2.0, 1.25, 0.9, 'C']);                                // C1
  SMD.push([96.2, 118.2, 2.0, 1.25, 0.9, 'C']);                                // C2
  const modSilk = canvasTex(MW * PPM, ML * PPM, (g, w, h) => {
    // máscara verde con pistas
    g.fillStyle = '#1E824C'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(70,170,105,.55)'; g.lineCap = 'round'; g.lineJoin = 'round';
    const tr = (pts, lw) => { g.lineWidth = lw || 7; g.beginPath(); pts.forEach((p, k) => { const [x, y] = P(p[0], p[1]); k ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); };
    tr([[92.0, 96.2], [92.0, 101], [88.5, 104], [88.5, 125], [89.6, 130]]);
    tr([[97.08, 96.2], [97.08, 102], [96.5, 106.5]]);
    tr([[85.6, 108.6], [87.4, 106.5], [93.5, 106.5]], 5); tr([[85.6, 122.6], [90.5, 122.6], [93.2, 124.6]], 5);
    tr([[102.8, 104.6], [101, 106.5]], 5); tr([[96.5, 110.5], [96.5, 116.2], [96.2, 118.2]], 5);
    tr([[99.6, 118.2], [101, 121], [101, 129.5]], 9); tr([[101, 136], [104.8, 138.5], [104.8, 141]], 9);
    tr([[99.49, 143], [99.49, 140], [104.8, 141]], 9); tr([[89.6, 130], [89.6, 135.4], [89.33, 143]], 8);
    tr([[94.41, 143], [94.41, 131], [96.6, 128.6]], 8); tr([[93.2, 124.6], [93.2, 128.6]], 5);
    tr([[100.0, 124.6], [103.2, 119.2]], 5);
    // pads estañados
    g.fillStyle = '#c9cdd2';
    SMD.forEach(([x, z, sx, sz]) => {
      const [px, py] = P(x, z), along = sx > sz;
      const pw = along ? 0.9 : sx + 0.3, ph = along ? sz + 0.3 : 0.9, off = (along ? sx : sz) / 2;
      [-1, 1].forEach(s => g.fillRect(px + (along ? s * off : 0) * PPM - pw * PPM / 2, py + (along ? 0 : s * off) * PPM - ph * PPM / 2, pw * PPM, ph * PPM));
    });
    // barrenos de montaje
    [[85, 105.2], [104.8, 105.2], [85, 147.8], [104.8, 147.8]].forEach(([x, z]) => {
      const [px, py] = P(x, z);
      g.fillStyle = '#c9cdd2'; g.beginPath(); g.arc(px, py, 2.4 * PPM, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#0c120e'; g.beginPath(); g.arc(px, py, 1.6 * PPM, 0, Math.PI * 2); g.fill();
    });
    // anillos de los pines
    MPINS.forEach(([x, z]) => { const [px, py] = P(x, z); g.fillStyle = '#c9cdd2'; g.beginPath(); g.arc(px, py, 1.25 * PPM, 0, Math.PI * 2); g.fill(); });
    // serigrafía
    const wt = 'rgba(246,248,246,.94)', F = (s, wgt) => `${wgt || 700} ${s}px Arial, Helvetica, sans-serif`;
    const tx = (t, x, z, s, al, rot) => { const [px, py] = P(x, z); g.save(); g.translate(px, py); if (rot) g.rotate(rot); g.fillStyle = wt; g.font = F(s); g.textAlign = al || 'center'; g.textBaseline = 'middle'; g.fillText(t, 0, 0); g.restore(); };
    g.strokeStyle = wt; g.lineWidth = 3;
    SMD.forEach(([x, z, sx, sz]) => { const [px, py] = P(x, z); g.strokeRect(px - (sx / 2 + 0.75) * PPM, py - (sz / 2 + 0.55) * PPM, (sx + 1.5) * PPM, (sz + 1.1) * PPM); });
    tx('GND', 92.0, 99.6, 26); tx('IN+', 97.08, 99.6, 26);
    ['R13', 'R14', 'R15', 'R16', 'R8', 'R7'].forEach((t, k) => tx(t, 83.4, 108.6 + k * 2.8, 18, 'left'));
    tx('R2', 105.4, 104.6, 18); tx('R3', 105.4, 107.2, 18); tx('R1', 91.0, 102.4, 18);
    tx('IC2', 99.9, 112.6, 20); tx('C1', 99.6, 116.3, 18); tx('R4', 100.0, 126.6, 18); tx('R10', 96.6, 126.6, 18);
    tx('Q1', 87.6, 130.2, 18); tx('D2', 87.6, 135.4, 18); tx('Power', 103.4, 116.6, 18);
    // texto vertical del módulo
    '电压转电流模块'.split('').forEach((c, k) => tx(c, 83.6, 128.4 + k * 2.55, 40));
    // recuadro del conector de salida
    const [bx, by] = P(86.6, 137.2); g.strokeRect(bx, by, 15.6 * PPM, 9.8 * PPM);
    tx('GND', 89.33, 139.0, 26); tx('OUT', 94.41, 139.0, 26); tx('VCC', 99.49, 139.0, 26);
    tx('电流上限', 102.6, 110.4, 22, 'center', Math.PI / 2);
  });
  const mtGeo = new THREE.PlaneGeometry(MW, ML); mtGeo.rotateX(-Math.PI / 2);
  const modTop = new THREE.Mesh(mtGeo, new THREE.MeshStandardMaterial({ map: modSilk.tex, roughness: 0.42, metalness: 0.04, polygonOffset: true, polygonOffsetFactor: -1 }));
  modTop.position.set(MX, MT + 0.005, MZ); parts.mod.add(modTop);
  // resistencias / capacitores SMD
  const smdBlack = M(0x1b1b1b, { roughness: 0.5 }), smdCap = M(0xb48a5a, { roughness: 0.55 }), smdEnd = M(0xd4d8dc, { metalness: 0.85, roughness: 0.3 });
  SMD.forEach(([x, z, sx, sz, hgt, t]) => {
    const along = sx > sz;
    box(along ? sx - 0.7 : sx, hgt, along ? sz : sz - 0.7, t === 'C' ? smdCap : smdBlack, x, MT + hgt / 2, z, parts.mod);
    [-1, 1].forEach(s => box(along ? 0.35 : sx, hgt + 0.02, along ? sz : 0.35, smdEnd, x + (along ? s * (sx / 2 - 0.17) : 0), MT + hgt / 2, z + (along ? 0 : s * (sz / 2 - 0.17)), parts.mod));
  });
  // trimpots multivuelta 3296W (W104): ZERO y SPAN
  const w104 = canvasTex(97, 190, (g, w, h) => {
    g.fillStyle = '#1D6FA5'; g.fillRect(0, 0, w, h);
    g.save(); g.translate(w / 2, h * 0.62); g.rotate(-Math.PI / 2);
    g.fillStyle = '#f2f5f8'; g.font = '700 30px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('W104', 0, 0);
    g.restore();
  });
  [[87.1, 99.0], [101.8, 99.0]].forEach(([x, z]) => {
    box(4.83, 10, 9.53, MAT.trim, x, MT + 5, z, parts.mod);
    const lab = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 9.2), new THREE.MeshStandardMaterial({ map: w104.tex, roughness: 0.42 }));
    lab.geometry.rotateX(-Math.PI / 2); lab.position.set(x, MT + 10.01, z); parts.mod.add(lab);
    cyl(1.15, 0.9, gold, x, MT + 10.4, z - 3.3, parts.mod, 16);
    box(1.9, 0.25, 0.35, M(0x6b5a2a), x, MT + 10.9, z - 3.3, parts.mod);
  });
  // IC2 (SOIC-14), horizontal
  box(8.65, 1.5, 3.9, M(0x1a1a1a, { roughness: 0.45 }), 96.5, MT + 0.85, 108.6, parts.mod);
  for (let k = 0; k < 7; k++) [-1, 1].forEach(s => box(0.42, 0.3, 1.1, metal, 92.69 + k * 1.27, MT + 0.25, 108.6 + s * 2.4, parts.mod));
  // Q1 (SOT-23) y D2
  box(1.3, 1.0, 2.9, smdBlack, 89.6, MT + 0.5, 130.2, parts.mod);
  [[90.6, 129.25], [90.6, 131.15], [88.6, 130.2]].forEach(([x, z]) => box(0.7, 0.2, 0.45, metal, x, MT + 0.1, z, parts.mod));
  box(1.25, 0.7, 2.0, M(0x2a2a2a), 89.6, MT + 0.35, 135.4, parts.mod);
  // regulador DPAK con aleta metálica hacia −z, y diodo SMA
  box(6.5, 2.3, 6.1, M(0x161616, { roughness: 0.42 }), 101.0, MT + 1.15, 133.3, parts.mod);
  box(5.4, 0.5, 2.0, metal, 101.0, MT + 0.25, 129.4, parts.mod);
  [99.0, 103.0].forEach(x => box(0.75, 0.4, 2.2, metal, x, MT + 0.2, 137.4, parts.mod));
  box(2.6, 2.0, 4.3, M(0x161616), 104.8, MT + 1.0, 140.8, parts.mod);
  box(2.62, 2.02, 0.5, M(0x9aa0a6), 104.8, MT + 1.0, 139.0, parts.mod);
  // LED de encendido (Power) y LED del lazo
  // LED Power del módulo: se enciende solo con la ESP32 conectada (o en el modo demo)
  const modPwrMat = M(0x5a1414, { roughness: 0.35, emissive: 0xff2d2d, emissiveIntensity: 0 });
  const modPwr = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.6, 2.0), modPwrMat);
  modPwr.position.set(103.2, MT + 0.3, 119.2); parts.mod.add(modPwr);
  const modPwrGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, color: 0xff3b3b, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  modPwrGlow.position.set(103.2, MT + 1.2, 119.2); modPwrGlow.scale.set(7, 7, 1); parts.mod.add(modPwrGlow);
  // LED de encendido del LM2596 (SMD junto al trimpot, extremo OUT; coordenadas del STEP del módulo)
  const lmLedMat = M(0x5a1414, { roughness: 0.35, emissive: 0xff2d2d, emissiveIntensity: 0 });
  const lmLed = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.95, 1.3), lmLedMat);
  lmLed.position.set(12.8, 25.35, -41.8); lm.add(lmLed);
  const lmLedGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, color: 0xff3b3b, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  lmLedGlow.position.set(12.8, 27.2, -41.8); lmLedGlow.scale.set(10, 10, 1); lm.add(lmLedGlow);
  let pwrLvl = 0;
  const modLedMat = M(0x2a1408, { emissive: 0xd47a46, emissiveIntensity: 0.1 });
  const modLed = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.6, 2.0), modLedMat); modLed.position.set(89.6, MT + 0.3, 135.4); parts.mod.add(modLed);
  const modGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, color: 0xd47a46, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  modGlow.position.set(89.6, MT + 1.3, 135.4); modGlow.scale.set(8, 8, 1); parts.mod.add(modGlow);

  // clema de 1 polo (solo la señal OUT 4-20 mA), montada sobre el pin OUT · entrada del cable hacia +z
  const modTermMat = MAT.tblock.clone();
  const modTerm = new THREE.Group(); modTerm.position.set(94.41, MT, 142.99); parts.mod.add(modTerm);
  const termPick = [
    box(5.0, 7.2, 8.6, modTermMat, 0, 3.6, 0.2, modTerm),
    box(5.0, 2.0, 4.6, modTermMat, 0, 8.2, -1.8, modTerm),
  ];
  cyl(1.75, 0.6, metal, 0, 9.4, -1.8, modTerm, 20);
  box(3.0, 0.25, 0.5, M(0x2a2d33), 0, 9.75, -1.8, modTerm);
  box(3.6, 3.2, 0.4, M(0x050608), 0, 3.9, 4.52, modTerm);                 // boca del cable
  box(2.6, 2.0, 0.3, metal, 0, 3.9, 4.4, modTerm);
  box(4.2, 0.9, 0.6, metal, 0, 0.45, 4.0, modTerm);

  /* ---------- detalles de la placa principal ---------- */
  // bandas de color de las resistencias (mapeo real de la placa armada)
  // lectura: ARRIBA → ABAJO en las verticales e IZQUIERDA → DERECHA en la horizontal (vista con borneras a la izquierda)
  const BC = { cafe: 0x6b3e26, negro: 0x1a1a1a, rojo: 0xd62828, naranja: 0xf77f00, amarillo: 0xfcbf49, morado: 0x7b2cbf,
    verde: 0x2a9d8f, azul: 0x1d4ed8, dorado: 0xd4af37 };
  const RVAL = {
    '470': ['amarillo', 'morado', 'cafe', 'dorado'],
    '1k': ['cafe', 'negro', 'rojo', 'dorado'],
    '4.7k': ['amarillo', 'morado', 'rojo', 'dorado'],
    '10k': ['cafe', 'negro', 'naranja', 'dorado'],
    '15k': ['cafe', 'verde', 'naranja', 'dorado'],
    '6.8k': ['cafe', 'cafe', 'negro', 'dorado', 'azul'],              // única de 5 bandas
  };
  const RMAP = {
    R5: '4.7k', R3: '1k', R4: '10k', R7: '4.7k', R8: '1k', R9: '10k',   // fila superior, posiciones 1 → 6
    R2: '10k', R6: '10k',                                              // junto a 0.5-4.5v · horizontal
    R1: '10k', R12: '10k',                                             // junto a 0-10v · derecha de NTC
    R14: '6.8k', R13: '15k',                                           // bajo el LM7810 · beige junto al ESP32
  };
  const CARBON = { R13: true };                                        // única con cuerpo beige de carbón
  const bandMat = {};
  const bm = k => bandMat[k] || (bandMat[k] = M(BC[k], k === 'dorado' ? { metalness: 0.8, roughness: 0.3 } : { roughness: 0.5 }));
  const carbonMat = M(0xD8C7A0, { roughness: 0.55 });
  const toKic = (grp, x, y, z) => V(x, y, z).applyQuaternion(grp.quaternion).add(grp.position);
  Object.entries(RMAP).forEach(([ref, val]) => {
    const grp = inst[ref], body = meshesOf(ref).find(m => m.material === MAT.res); if (!body) return;
    if (CARBON[ref]) body.material = carbonMat;
    const bb = body.geometry.boundingBox, L = bb.max.x - bb.min.x, rad = (bb.max.y - bb.min.y) / 2;
    const cy = (bb.max.y + bb.min.y) / 2, cz = (bb.max.z + bb.min.z) / 2;
    // extremo donde va la primera banda: en pantalla "arriba" es −x de KiCad e "izquierda" es +z
    const e0 = toKic(grp, bb.min.x, cy, cz), e1 = toKic(grp, bb.max.x, cy, cz);
    const vertical = Math.abs(e1.x - e0.x) > Math.abs(e1.z - e0.z);
    const startAtMin = vertical ? e0.x < e1.x : e0.z > e1.z;
    const x0 = startAtMin ? bb.min.x : bb.max.x, dir = startAtMin ? 1 : -1;
    const code = RVAL[val], pos = code.length === 5 ? [0.18, 0.29, 0.4, 0.51, 0.82] : [0.2, 0.33, 0.46, 0.8];
    code.forEach((c, k) => {
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(rad * 1.035, rad * 1.035, L * 0.07, 20), bm(c));
      ring.rotation.z = Math.PI / 2; ring.position.set(x0 + dir * L * pos[k], cy, cz); grp.add(ring);
    });
  });
  // capacitores de lenteja 104 (C1, C3, C4)
  const t104 = canvasTex(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#1a1a1a'; g.beginPath(); g.arc(w / 2, 38, 6, 0, Math.PI * 2); g.fill();
    g.font = '700 46px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('104', w / 2, 76);
  });
  const discMat = M(0xD4552B, { roughness: 0.45 });
  ['C1', 'C3', 'C4'].forEach(ref => {
    const body = meshesOf(ref).find(m => m.material === MAT.disc); if (!body) return;
    body.material = discMat;
    const bb = body.geometry.boundingBox, d = Math.min(bb.max.x - bb.min.x, bb.max.y - bb.min.y);
    const c = V((bb.max.x + bb.min.x) / 2, (bb.max.y + bb.min.y) / 2, 0);
    [1, -1].forEach(s => {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(d * 0.82, d * 0.82), new THREE.MeshBasicMaterial({ map: t104.tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
      p.position.set(c.x, c.y, s > 0 ? bb.max.z + 0.03 : bb.min.z - 0.03); if (s < 0) p.rotation.y = Math.PI; inst[ref].add(p);
    });
  });
  // capacitor grande (C2): cuerpo moldeado café rojizo, brillante, sobre patas largas
  (() => {
    if (!inst.C2) return;
    inst.C2.visible = false;
    const shp = new THREE.Shape(), Lc = 13, Hc = 8.6, R = 2.6;
    shp.moveTo(-Lc / 2 + R, -Hc / 2); shp.lineTo(Lc / 2 - R, -Hc / 2); shp.quadraticCurveTo(Lc / 2, -Hc / 2, Lc / 2, -Hc / 2 + R);
    shp.lineTo(Lc / 2, Hc / 2 - R); shp.quadraticCurveTo(Lc / 2, Hc / 2, Lc / 2 - R, Hc / 2); shp.lineTo(-Lc / 2 + R, Hc / 2);
    shp.quadraticCurveTo(-Lc / 2, Hc / 2, -Lc / 2, Hc / 2 - R); shp.lineTo(-Lc / 2, -Hc / 2 + R); shp.quadraticCurveTo(-Lc / 2, -Hc / 2, -Lc / 2 + R, -Hc / 2);
    const geo = new THREE.ExtrudeGeometry(shp, { depth: 3.2, bevelEnabled: true, bevelThickness: 0.9, bevelSize: 0.9, bevelSegments: 4, curveSegments: 10 });
    geo.translate(0, 0, -1.6); geo.computeVertexNormals();
    const capMat = M(0x74271A, { roughness: 0.3, metalness: 0.02, envMapIntensity: 0.9 });
    const cap = new THREE.Mesh(geo, capMat);
    const cz = (69.04 + 76.54) / 2, base = TOP + 5.2;
    cap.rotation.y = Math.PI / 2; cap.position.set(95.35, base + Hc / 2 + 0.9, cz); kic.add(cap);
    // patas: de los pads a la base del cuerpo, un poco abiertas hacia afuera
    [[69.04, -1], [76.54, 1]].forEach(([z, s]) => {
      const pts = [V(95.35, TOP - 0.2, z), V(95.35, TOP + 1.6, z), V(95.35, base - 0.4, z + s * 1.4), V(95.35, base + 1.6, z + s * 1.4)];
      const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.3, 6, false), metal); kic.add(m);
    });
  })();
  // porta-integrados DIP-14 (300 mil) del LM324: se queda en la placa y el LM324 sale de él en la vista explotada
  const SCX = 141.53, SCZ = 98.96;
  const sockMat = M(0x1C1C1C, { roughness: 0.6, envMapIntensity: 0.5 }), sockDark = M(0x050505), sockMetal = M(0xd8b04a, { metalness: 0.9, roughness: 0.3 });
  const sockPick = [];
  [137.72, 145.34].forEach(x => {
    sockPick.push(box(2.6, SOCKH, 17.8, sockMat, x, TOP + SOCKH / 2, SCZ));
    for (let k = 0; k < 7; k++) {
      const z = 91.34 + k * 2.54;
      box(1.35, 0.06, 1.35, sockDark, x, TOP + SOCKH + 0.02, z);                    // embudo de contacto
      box(0.55, 0.07, 0.55, sockMetal, x, TOP + SOCKH + 0.03, z);
      if (k < 6) box(2.62, 0.07, 0.22, sockDark, x, TOP + SOCKH + 0.025, z + 1.27);  // separación entre celdas
    }
  });
  sockPick.push(box(5.0, SOCKH - 0.8, 1.5, sockMat, SCX, TOP + (SOCKH - 0.8) / 2, SCZ - 8.15));
  [-1, 1].forEach(s => sockPick.push(box(1.7, SOCKH - 0.8, 1.5, sockMat, SCX + s * 1.65, TOP + (SOCKH - 0.8) / 2, SCZ + 8.15)));  // muesca del pin 1
  sockPick.push(box(5.0, 1.6, 1.0, sockMat, SCX, TOP + 0.8, SCZ));

  /* ---------- cables hacia el PLC / fuente ---------- */
  const pickables = [];
  function tube(points, radius, mat, parent) {
    const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
    const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 90, radius, 8, false), mat); (parent || kic).add(m); return m;
  }
  const FL = -LIFT + 0.8;                                       // altura del cable sobre el suelo (mm, coords kic)
  // borneras con entrada hacia +z (borde inferior de KiCad)
  function outWire(x, base, k) {
    return [V(x, base + 4.4, 146.6), V(x, base + 4.6, 151), V(x + k * 0.6, base + 2.5, 157.5), V(x + k * 1.5, FL + 4, 163),
            V(x + k * 3, FL, 170), V(x + k * 8, FL, 192), V(x + k * 18, FL, 225)];
  }
  const wireMats = [];
  const mkWireMat = col => { const m = M(new THREE.Color(col).multiplyScalar(0.55).getHex(), { roughness: 0.4, emissive: new THREE.Color(col), emissiveIntensity: 0.1 }); wireMats.push(m); return m; };
  const gndMat = M(0x16181d, { roughness: 0.5 }), redMat = M(0xc0262d, { roughness: 0.45 });
  const TB = {
    J1: { sig: [152.50, 144.39], gnd: [147.42, 144.39] },
    J2: { sig: [133.38, 144.32], gnd: [128.30, 144.32] },
    J4: { sig: [172.16, 144.70], gnd: [167.08, 144.70], vcc: [177.24, 144.70] },
  };
  const chTerm = ['J1', 'J2', 'J4'];
  const wireMatCh = CH.map(d => mkWireMat(d.color));
  const ntcMat = M(0x9aa0a6, { roughness: 0.5 });                // J4: cable del sensor NTC (entrada, sin animación)
  const tailWire = chTerm.map((j, i) => {
    const t = TB[j], k = (t.sig[0] - CX) / 30;
    const w = outWire(t.sig[0], TOP, k); tube(w, 0.8, CH[i].internal ? ntcMat : wireMatCh[i]);
    tube(outWire(t.gnd[0], TOP, k), 0.8, gndMat);
    if (t.vcc) tube(outWire(t.vcc[0], TOP, k), 0.8, redMat);
    return w;
  });
  // salida 4-20 mA: un solo cable de señal desde la clema de 1 polo
  const modOutMat = mkWireMat('#D47A46');
  const wOut = outWire(94.41, MT, -0.9);
  tube(wOut, 0.8, modOutMat, parts.mod);
  // alimentación J5 (+24 V / GND) sale por −z
  [[92.66, redMat, -1], [97.74, gndMat, 1]].forEach(([x, mat, s]) => {
    tube([V(x, TOP + 4.4, 42.4), V(x, TOP + 4.6, 38), V(x, TOP + 2.5, 32), V(x + s, FL + 4, 26), V(x + s * 2, FL, 19), V(x + s * 5, FL, 0), V(x + s * 12, FL, -30)], 0.8, mat);
  });

  /* ---------- flujo de señal: LM324 → bornera → cable ---------- */
  const SY = TOP + 0.6;
  const PATHS = [
    [[145.34, 106.58], [148.6, 110.5], [148.6, 126], [152.5, 131], [152.5, 144.4]],
    [[145.34, 91.34], [141.5, 88.6], [134.6, 88.6], [129.5, 100], [129.5, 125], [133.4, 130], [133.4, 144.3]],
    [[137.72, 106.58], [140.2, 112], [140.2, 120.5], [160.5, 123.5], [172.2, 132], [172.2, 144.7]],
  ];
  function polyCurve(pts) {
    const path = new THREE.CurvePath();
    for (let k = 0; k < pts.length - 1; k++) if (pts[k].distanceTo(pts[k + 1]) > 1e-4) path.add(new THREE.LineCurve3(pts[k], pts[k + 1]));
    return path;
  }
  function makeLUT(pcbPts, wire, n) {
    const a = polyCurve(pcbPts), b = new THREE.CatmullRomCurve3(wire, false, 'centripetal');
    const la = a.getLength(), lb = b.getLength(), na = Math.max(20, Math.round(n * la / (la + lb)));
    return a.getSpacedPoints(na - 1).concat(b.getSpacedPoints(n - na)).slice(0, n);
  }
  function makeLabel() {
    const L = canvasTex(512, 240, () => {});
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: L.tex, transparent: true, depthTest: false, depthWrite: false }));
    spr.renderOrder = 10;
    return { L, spr, last: '' };
  }
  function drawLabel(lab, o) {
    const g = lab.L.ctx, W = 512, H = 240;
    g.clearRect(0, 0, W, H);
    roundRect(g, 10, 10, W - 20, H - 20, 30);
    g.fillStyle = 'rgba(13,17,23,.88)'; g.fill();
    g.lineWidth = o.sel ? 7 : 4; g.strokeStyle = o.fault ? '#f85149' : o.color; g.stroke();
    g.textAlign = 'left'; g.fillStyle = o.fault ? '#ff7b72' : o.color; g.font = '700 38px Rajdhani, sans-serif';
    g.fillText(o.title, 36, 64);
    g.textAlign = 'right'; g.fillStyle = '#8b949e'; g.font = '600 30px Rajdhani, sans-serif';
    g.fillText(o.tag, W - 36, 62);
    g.textAlign = 'left'; g.fillStyle = o.fault ? '#ffdcd7' : '#e6edf3'; g.font = '700 96px "JetBrains Mono", monospace';
    g.fillText(o.val, 30, 166);
    const wv = g.measureText(o.val).width;
    g.fillStyle = '#8b949e'; g.font = '700 44px Rajdhani, sans-serif'; g.fillText(o.unit, 42 + wv, 164);
    roundRect(g, 36, 190, W - 72, 14, 7); g.fillStyle = '#21262d'; g.fill();
    if (o.zone) { const [z0, z1] = o.zone; roundRect(g, 36 + (W - 72) * z0, 190, (W - 72) * (z1 - z0), 14, 7); g.fillStyle = 'rgba(63,185,80,.25)'; g.fill(); }
    if (o.n > 0.002) { roundRect(g, 36, 190, Math.max(14, (W - 72) * o.n), 14, 7); g.fillStyle = o.fault ? '#f85149' : o.color; g.fill(); }
    lab.L.tex.needsUpdate = true;
  }
  const LAB_W = 25, LAB_H = 11.7;
  // etiquetas flotantes por encima del cableado (fuera del borde de la placa)
  const LAB_POS = [V(151, 26, 172), V(126, 26, 172), V(177, 26, 172), V(97, 26, 172)];
  const N = 80, chs = [];
  CH.forEach((d, i) => {
    if (d.internal) {                                             // AO3 no sale por bornera: va al transmisor (su flujo es el del lazo 4-20 mA)
      meshesOf(chTerm[i]).forEach(m => { m.userData.block = 'ana'; pickables.push(m); });
      return;
    }
    const tb = TB[chTerm[i]];
    const pcbPts = PATHS[i].map(p => V(p[0], SY, p[1]));
    pcbPts.push(V(tb.sig[0], TOP + 3.2, tb.sig[1] + 1.5));
    const lut = makeLUT(pcbPts, tailWire[i], 420);
    const geo = new THREE.BufferGeometry(), ppos = new Float32Array(N * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(ppos, 3));
    const pmat = new THREE.PointsMaterial({ size: 0.28, map: dotTex, color: new THREE.Color(d.color), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const pts = new THREE.Points(geo, pmat); pts.frustumCulled = false; kic.add(pts);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, color: new THREE.Color(d.color), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.position.set(tb.sig[0], TOP + 4.6, 147.4); kic.add(glow);
    const lab = makeLabel(); lab.spr.position.copy(LAB_POS[i]); lab.spr.scale.set(LAB_W, LAB_H, 1); lab.spr.userData.ch = i; kic.add(lab.spr); pickables.push(lab.spr);
    const termMat = ownMat(chTerm[i], MAT.tblock);
    meshesOf(chTerm[i]).forEach(m => { m.userData.ch = i; m.userData.block = 'ana'; pickables.push(m); });
    const tc = V((tb.sig[0] + tb.gnd[0] + (tb.vcc ? tb.vcc[0] : 0)) / (tb.vcc ? 3 : 2), TOP + 0.15, tb.sig[1] - 0.3);
    const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(d.color), transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    const ring = new THREE.Mesh(new THREE.RingGeometry(tb.vcc ? 10.5 : 8, tb.vcc ? 11.6 : 9.1, 48), ringMat); ring.rotation.x = -Math.PI / 2; ring.position.copy(tc); kic.add(ring);
    // guía punteada etiqueta → bornera
    const lg = new THREE.BufferGeometry().setFromPoints([LAB_POS[i].clone().setY(LAB_POS[i].y - LAB_H / 2), V(tb.sig[0], TOP + 14, tb.sig[1] + 3)]);
    const lm2 = new THREE.LineDashedMaterial({ color: new THREE.Color(d.color), dashSize: 1.2, gapSize: 1, transparent: true, opacity: 0.45 });
    const line = new THREE.Line(lg, lm2); line.computeLineDistances(); kic.add(line);
    chs.push({ i, d, lut, ppos, geo, pmat, glow, wireMat: wireMatCh[i], lab, ringMat, ring, termMat, phase: Math.random(), labT: 0, base: new THREE.Color(d.color) });
  });
  // corriente del lazo: AO3 → VIN del módulo → convertidor → OUT → PLC
  const modLut = makeLUT([V(137.72, SY, 106.58), V(131, SY, 106.4), V(118, SY, 101), V(101.5, SY, 97.5), V(97.08, SY, 96.2), V(97.08, MT + 0.6, 96.2),
    V(95.6, MT + 2.1, 104), V(95.6, MT + 2.1, 113.5), V(98.5, MT + 2.6, 124), V(94.41, MT + 0.6, 131), V(94.41, MT + 4.4, 146.6)], wOut, 300);
  const mgeo = new THREE.BufferGeometry(), mpos = new Float32Array(60 * 3); mgeo.setAttribute('position', new THREE.BufferAttribute(mpos, 3));
  const mpmat = new THREE.PointsMaterial({ size: 0.3, map: dotTex, color: new THREE.Color('#D47A46'), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const mpts = new THREE.Points(mgeo, mpmat); mpts.frustumCulled = false; kic.add(mpts);
  const modLab = makeLabel(); modLab.spr.position.copy(LAB_POS[3]); modLab.spr.scale.set(LAB_W, LAB_H, 1); modLab.spr.userData.ch = 3; kic.add(modLab.spr); pickables.push(modLab.spr);
  (() => {
    const lg = new THREE.BufferGeometry().setFromPoints([LAB_POS[3].clone().setY(LAB_POS[3].y - LAB_H / 2), V(94.41, MT + 14, 147)]);
    const l = new THREE.Line(lg, new THREE.LineDashedMaterial({ color: 0xD47A46, dashSize: 1.2, gapSize: 1, transparent: true, opacity: 0.45 })); l.computeLineDistances(); kic.add(l);
  })();
  let modPhase = 0, modLabT = 0;

  /* ---------- piezas seleccionables por bloque ---------- */
  modBoard.userData = { ch: 3, block: 'mod' }; pickables.push(modBoard);
  termPick.forEach(m => { m.userData.ch = 3; m.userData.block = 'mod'; pickables.push(m); });
  meshesOf('LM2596').concat(meshesOf('J5')).forEach(m => { m.userData.block = 'pwr'; pickables.push(m); });
  espPick.forEach(m => { m.userData.block = 'esp'; pickables.push(m); });
  sockPick.forEach(m => { m.userData.block = 'ana'; pickables.push(m); });
  meshesOf('U2').concat(meshesOf('U3')).forEach(m => { m.userData.block = 'ana'; pickables.push(m); });

  /* ---------- ondas BLE ---------- */
  const waveC = V(167.05, TOP + 22, 76);
  const waves = [0, 1, 2].map(k => {
    const m = new THREE.Mesh(new THREE.RingGeometry(4, 4.7, 64), new THREE.MeshBasicMaterial({ color: 0x0097e6, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.rotation.x = -Math.PI / 2; m.position.copy(waveC); kic.add(m); return { m, k };
  });

  /* ---------- resaltado de bloque ---------- */
  const hlMat = new THREE.LineBasicMaterial({ color: 0xD47A46, transparent: true, opacity: 0 });
  const hl = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), hlMat); kic.add(hl);
  const hlFillMat = new THREE.MeshBasicMaterial({ color: 0xD47A46, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const hlFill = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), hlFillMat); hlFill.rotation.x = -Math.PI / 2; kic.add(hlFill);
  let blk = null, blkT = 0;

  /* ---------- etapa activa del comandante de seguridad ---------- */
  const stMat = new THREE.LineBasicMaterial({ color: 0x0097e6, transparent: true, opacity: 0 });
  const stHl = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), stMat); kic.add(stHl);
  const stFillMat = new THREE.MeshBasicMaterial({ color: 0x0097e6, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const stFill = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), stFillMat); stFill.rotation.x = -Math.PI / 2; kic.add(stFill);
  const stLab = makeLabel(); stLab.spr.scale.set(LAB_W, LAB_H, 1); stLab.spr.visible = false; kic.add(stLab.spr);
  const labS = { state: 'SAFE_STOP', block: 'ana', text: '', val: '', unit: '', n: 0, paused: false, flash: 0 };
  const stCol = { SAFE_STOP: 0xf85149, IDLE: 0xd47a46, RUNNING: 0x0097e6 };
  V3.setLab = o => { Object.assign(labS, o); stLab.last = ''; };
  V3.labFlash = () => { labS.flash = 1.6; };

  /* ---------- polvo ambiental ---------- */
  const DN = 140, dpos = new Float32Array(DN * 3), dvel = new Float32Array(DN);
  for (let k = 0; k < DN; k++) { dpos[k * 3] = (Math.random() - 0.5) * 30; dpos[k * 3 + 1] = Math.random() * 10; dpos[k * 3 + 2] = (Math.random() - 0.5) * 30; dvel[k] = 0.15 + Math.random() * 0.35; }
  const dgeo = new THREE.BufferGeometry(); dgeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
  const dust = new THREE.Points(dgeo, new THREE.PointsMaterial({ size: 0.08, map: dotTex, color: 0x9ad8ff, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending }));
  dust.frustumCulled = false; scene.add(dust);

  /* ---------- tema claro / oscuro ---------- */
  V3.setTheme = light => {
    scene.fog.color.setHex(light ? 0xd5dbe1 : 0x0d1117);
    floor.material.map = light ? floorTexL : floorTex; floor.material.needsUpdate = true;
    grid.visible = !light; gridL.visible = light;
    dust.material.color.setHex(light ? 0x7a8794 : 0x9ad8ff); dust.material.opacity = light ? 0.22 : 0.32;
    dust.material.blending = light ? THREE.NormalBlending : THREE.AdditiveBlending; dust.material.needsUpdate = true;
    shadow.material.opacity = light ? 0.55 : 1;
  };
  V3.setTheme(document.documentElement.dataset.theme === 'light');

  /* ---------- vista explotada ---------- */
  const EXP = { lm: 26, esp: 32, mod: 28, u2: 16, u3: 13 };
  let exGoal = 0, ex = 0;
  const exOf = part => (EXP[part] || 0) * ex;

  /* ---------- puntos de información (HTML sobre el canvas) ---------- */
  const hsBox = $('#hotspots'), info = $('#binfo');
  hsBox.setAttribute('data-noi18n', ''); info.setAttribute('data-noi18n', '');
  const hsEls = BLOCKS.map(b => {
    const el = document.createElement('button');
    el.type = 'button'; el.className = 'hs'; el.innerHTML = `<i>${b.n}</i><span>${bT(b, 'short')}</span>`;
    el.setAttribute('aria-label', L('Bloque ', 'Block ') + b.n + ': ' + bT(b, 'title'));
    el.addEventListener('click', e => { e.stopPropagation(); selectBlock(b.id === (blk && blk.id) ? null : b.id, true); });
    hsBox.appendChild(el);
    return { b, el, x: -1, y: -1, vis: null };
  });
  function selectBlock(id, focus) {
    blk = BLOCKS.find(b => b.id === id) || null; blkT = 0;
    hsEls.forEach(h => h.el.classList.toggle('on', blk === h.b));
    if (!blk) { info.hidden = true; tgtGoal.copy(TGT0); orb.zt = 1; return; }
    const [x0, z0, x1, z1] = blk.box;
    hl.scale.set(x1 - x0, blk.h, z1 - z0); hl.position.set((x0 + x1) / 2, TOP + blk.h / 2, (z0 + z1) / 2);
    hlFill.scale.set(x1 - x0, z1 - z0, 1); hlFill.position.set((x0 + x1) / 2, TOP + 0.08, (z0 + z1) / 2);
    info.innerHTML = `<button class="bi-x" type="button" aria-label="${L('Cerrar', 'Close')}">×</button>
      <div class="bi-n">${blk.n}</div><b class="bi-t">${bT(blk, 'title')}</b><small class="bi-s">${bT(blk, 'sub')}</small>
      <p>${bT(blk, 'html')}</p><div class="bi-specs">${bT(blk, 'specs').map(s => `<span>${s}</span>`).join('')}</div>
      ${blk.ch >= 0 ? `<button class="btn sm bi-go" type="button">${blk.id === 'mod' ? L('Controlar 4–20 mA', 'Control 4–20 mA') : L('Ir a las salidas', 'Go to the outputs')}</button>` : ''}`;
    info.hidden = false;
    info.querySelector('.bi-x').addEventListener('click', () => selectBlock(null));
    const go = info.querySelector('.bi-go');
    if (go) go.addEventListener('click', () => selectChannel(blk.ch, true));
    $('#hint').classList.add('gone');
    if (focus) {
      tgtGoal.copy(kic.localToWorld(V((x0 + x1) / 2, TOP + 4, (z0 + z1) / 2))); tgtGoal.y = Math.max(0.9, tgtGoal.y);
      orb.zt = 0.8;
    }
  }
  V3.block = id => selectBlock(id, true);
  V3.setLang = () => {
    hsEls.forEach(h => { h.el.querySelector('span').textContent = bT(h.b, 'short'); h.el.setAttribute('aria-label', L('Bloque ', 'Block ') + h.b.n + ': ' + bT(h.b, 'title')); });
    if (blk) { const keep = orb.zt; selectBlock(blk.id, false); orb.zt = keep; }
    chs.forEach(c => { c.lab.last = ''; }); modLab.last = ''; stLab.last = '';
  };
  $('#tExplode').addEventListener('click', e => {
    exGoal = exGoal ? 0 : 1; e.currentTarget.classList.toggle('on', !!exGoal); e.currentTarget.setAttribute('aria-pressed', exGoal ? 'true' : 'false');
    interacted();
  });
  $('#tBlocks').addEventListener('click', e => {
    const off = stage.classList.toggle('noblocks'); e.currentTarget.classList.toggle('on', !off); e.currentTarget.setAttribute('aria-pressed', off ? 'false' : 'true');
    if (off) selectBlock(null);
  });
  $('#tReset').addEventListener('click', () => {
    selectBlock(null); exGoal = 0; $('#tExplode').classList.remove('on'); $('#tExplode').setAttribute('aria-pressed', 'false');
    orb.theta = 0.18; orb.phi = 0.86; orb.zt = 1; orb.vt = orb.vp = 0;
  });

  /* ---------- cámara orbital ---------- */
  const orb = { theta: 0.18, phi: 0.86, zoom: 1, zt: null, base: 22, vt: 0, vp: 0, intro: 0 };
  let lastInteract = -10, mode = S.mode, sel = 0;
  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    const a = w / h; orb.base = clamp(25 + Math.max(0, 1.25 - a) * 27, 25, 50);
  }
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(stage); else window.addEventListener('resize', resize);
  resize();

  const ptrs = new Map(); let drag = null, pinch = 0;
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const dist = () => { const p = [...ptrs.values()]; return Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y); };
  function pickAt(cx, cy) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(pickables, false)[0];
    return hit ? hit.object.userData : null;
  }
  function interacted() { lastInteract = now() / 1000; $('#hint').classList.add('gone'); }
  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 1) drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: now(), moved: false };
    else if (ptrs.size === 2) { pinch = dist(); if (drag) drag.moved = true; }
    canvas.classList.add('grabbing'); interacted();
  });
  canvas.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId)) {
      if (e.pointerType === 'mouse') canvas.classList.toggle('pointer', !!pickAt(e.clientX, e.clientY));
      return;
    }
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 2) { const dd = dist(); if (pinch) { orb.zoom = clamp(orb.zoom * pinch / dd, 0.4, 1.7); orb.zt = null; } pinch = dd; return; }
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    orb.theta -= dx * 0.0085; orb.phi = clamp(orb.phi - dy * 0.006, 0.12, 1.4);
    orb.vt = -dx * 0.0085; orb.vp = -dy * 0.006;
    drag.x = e.clientX; drag.y = e.clientY;
    if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 7) drag.moved = true;
    interacted();
  });
  const up = e => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    if (drag && ptrs.size === 0) {
      if (!drag.moved && now() - drag.t < 450) {
        const u = pickAt(e.clientX, e.clientY);
        if (u && u.ch >= 0) { selectChannel(u.ch, true); if (u.block) selectBlock(u.block, false); }
        else if (u && u.block) selectBlock(u.block, true);
      }
      drag = null;
    }
    if (ptrs.size < 2) pinch = 0;
    if (ptrs.size === 0) canvas.classList.remove('grabbing');
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { e.preventDefault(); orb.zoom = clamp(orb.zoom * (1 + Math.sign(e.deltaY) * 0.08), 0.4, 1.7); orb.zt = null; interacted(); }, { passive: false });

  const red = new THREE.Color('#f85149'), tmp = new THREE.Color(), modCol = new THREE.Color('#D47A46');
  const easeOut = x => 1 - Math.pow(1 - x, 3);
  const ease2 = x => x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
  function flow(lut, arr, count, phase, t) {
    const L = lut.length - 1;
    for (let p = 0; p < count; p++) {
      const f = ((p / count + phase) % 1) * L, idx = Math.floor(f), fr = f - idx;
      const a = lut[idx], b = lut[Math.min(idx + 1, L)];
      arr[p * 3] = a.x + (b.x - a.x) * fr;
      arr[p * 3 + 1] = a.y + (b.y - a.y) * fr + Math.sin(t * 3 + p) * 0.12;
      arr[p * 3 + 2] = a.z + (b.z - a.z) * fr;
    }
  }
  const hv = new THREE.Vector3();

  V3.select = i => { sel = i; chs.forEach(c => { c.lab.last = ''; }); modLab.last = ''; };
  V3.setMode = m => { mode = m; };
  V3.redraw = () => { chs.forEach(c => { c.lab.last = ''; }); modLab.last = ''; };
  V3.frame = (dt, t) => {
    orb.intro = Math.min(1, orb.intro + dt / 2.2);
    const k = easeOut(orb.intro);
    if (!drag) {
      orb.theta += orb.vt; orb.phi = clamp(orb.phi + orb.vp, 0.12, 1.4); orb.vt *= 0.9; orb.vp *= 0.9;
      if (t - lastInteract > 7 && !blk) orb.theta += (0.18 + 0.45 * Math.sin(t * 0.11) - orb.theta) * Math.min(1, dt * 0.4);
    }
    if (orb.zt != null) { orb.zoom += (orb.zt - orb.zoom) * Math.min(1, dt * 3); if (Math.abs(orb.zt - orb.zoom) < 0.002) orb.zt = null; }
    target.lerp(tgtGoal, Math.min(1, dt * 3));
    const r = orb.base * orb.zoom * (1 + (1 - k) * 0.9), th = orb.theta - (1 - k) * 1.4, ph = orb.phi - (1 - k) * 0.25;
    camera.position.set(target.x + r * Math.sin(ph) * Math.sin(th), target.y + r * Math.cos(ph), target.z + r * Math.sin(ph) * Math.cos(th));
    camera.lookAt(target);

    // vista explotada
    ex += (exGoal - ex) * Math.min(1, dt * 3.5); if (Math.abs(exGoal - ex) < 0.0005) ex = exGoal;
    const ee = ease2(ex);
    Object.keys(EXP).forEach(p => { parts[p].position.y = EXP[p] * ee; });
    waves.forEach(w => { w.m.position.y = waveC.y + EXP.esp * ee; });

    chs.forEach(c => {
      const i = c.i, st = S.ch[i], d = c.d;
      const n = clamp(st.out / d.gmax, 0, 1), fault = faultOf(i), off = !st.en, active = n > 0.003;
      tmp.copy(fault ? red : c.base);
      c.phase = (c.phase + dt * (active ? 0.03 + 0.18 * n : 0.004)) % 1;
      flow(c.lut, c.ppos, N, c.phase, t);
      c.geo.attributes.position.needsUpdate = true;
      const op = active ? 0.4 + 0.6 * Math.min(1, n * 1.4) : 0;
      c.pmat.opacity += (op - c.pmat.opacity) * Math.min(1, dt * 6);
      c.pmat.color.copy(tmp);
      const blink = fault ? (Math.sin(t * 14) > 0 ? 1 : 0.12) : 1;
      c.glow.material.color.copy(tmp); c.glow.material.opacity = (active ? 0.25 + 0.75 * n : 0) * blink;
      const gs = 6 + 14 * n; c.glow.scale.set(gs, gs, 1);
      c.wireMat.emissive.copy(tmp); c.wireMat.emissiveIntensity = 0.06 + 0.5 * n * (0.8 + 0.2 * Math.sin(t * 5 + i));
      const isSel = sel === i;
      c.ringMat.opacity = isSel ? 0.35 + 0.3 * Math.sin(t * 4) : 0;
      c.ring.scale.setScalar(isSel ? 1 + 0.04 * Math.sin(t * 4) : 1);
      c.termMat.emissive.copy(c.base); c.termMat.emissiveIntensity = isSel ? 0.22 + 0.12 * Math.sin(t * 4) : 0;
      c.lab.spr.position.y = LAB_POS[i].y + Math.sin(t * 1.6 + i * 1.7) * 0.8;
      const s = isSel ? 1.08 : 1; c.lab.spr.scale.set(LAB_W * s, LAB_H * s, 1);
      const keyS = fmt(st.out, 2) + '|' + fault + '|' + off + '|' + isSel + '|' + Math.round(n * 60);
      if (keyS !== c.lab.last && t - c.labT > 0.06) {
        c.lab.last = keyS; c.labT = t;
        drawLabel(c.lab, { color: d.color, title: `AO${d.id} · ${d.j}`, tag: off ? 'OFF' : fault ? (fault === 'low' ? L('FALLA BAJA', 'LOW FAULT') : L('FALLA ALTA', 'HIGH FAULT')) : d.name.replace(/\s/g, ''),
          val: fmt(st.out, 2), unit: 'V', n, fault: !!fault, sel: isSel });
      }
    });

    // transmisor 4-20 mA
    const ma = modMA(S.ch[2].out), mf = modFault(ma), mn = clamp(ma / 24, 0, 1);
    tmp.copy(mf ? red : modCol);
    modPhase = (modPhase + dt * (0.03 + 0.2 * clamp((ma - 3) / 17, 0, 1))) % 1;
    flow(modLut, mpos, 60, modPhase, t); mgeo.attributes.position.needsUpdate = true;
    mpmat.opacity += ((ma > 0.5 ? 0.45 + 0.55 * mn : 0) * (1 - ee) - mpmat.opacity) * Math.min(1, dt * 6); mpmat.color.copy(tmp);
    const mblink = mf ? (Math.sin(t * 14) > 0 ? 1 : 0.12) : 1;
    modLedMat.emissive.copy(tmp); modLedMat.emissiveIntensity = (0.15 + 1.8 * mn) * mblink;
    modGlow.material.color.copy(tmp); modGlow.material.opacity = (0.2 + 0.8 * mn) * mblink;
    modOutMat.emissive.copy(tmp); modOutMat.emissiveIntensity = 0.06 + 0.5 * mn * (0.8 + 0.2 * Math.sin(t * 5));
    // LEDs de encendido (módulo 4-20 mA y LM2596): fundido al conectar / desconectar, con un destello al encender
    const pwrOn = mode === 'connected' || mode === 'demo';
    const prevLvl = pwrLvl;
    pwrLvl += ((pwrOn ? 1 : 0) - pwrLvl) * Math.min(1, dt * (pwrOn ? 5 : 3.5));
    if (Math.abs((pwrOn ? 1 : 0) - pwrLvl) < 0.002) pwrLvl = pwrOn ? 1 : 0;
    const flash = pwrOn && prevLvl < 0.98 ? Math.sin(pwrLvl * Math.PI) * 0.6 : 0;
    const lvl = pwrLvl * (1 + 0.04 * Math.sin(t * 2.7)) + flash;
    modPwrMat.emissiveIntensity = 1.8 * lvl; lmLedMat.emissiveIntensity = 1.8 * lvl;
    modPwrGlow.material.opacity = Math.min(1, 0.55 * lvl); lmLedGlow.material.opacity = Math.min(1, 0.8 * lvl);
    const mSel = sel === 3 || sel === 2;                         // AO3 alimenta al transmisor
    modTermMat.emissive.copy(modCol); modTermMat.emissiveIntensity = mSel ? 0.25 + 0.12 * Math.sin(t * 4) : 0;
    modLab.spr.position.y = LAB_POS[3].y + Math.sin(t * 1.6 + 5) * 0.8;
    const ms = mSel ? 1.08 : 1; modLab.spr.scale.set(LAB_W * ms, LAB_H * ms, 1);
    const mk = fmt(ma, 2) + '|' + mf + '|' + mSel;
    if (mk !== modLab.last && t - modLabT > 0.06) {
      modLab.last = mk; modLabT = t;
      drawLabel(modLab, { color: '#D47A46', title: '4-20 mA · OUT', tag: mf ? (mf === 'low' ? L('BAJO 4 mA', 'BELOW 4 mA') : L('SOBRE 20 mA', 'ABOVE 20 mA')) : L('LAZO', 'LOOP'),
        val: fmt(ma, 2), unit: 'mA', n: mn, zone: [4 / 24, 20 / 24], fault: !!mf, sel: mSel });
    }

    // estado del enlace
    let col = 0x6e7681, inten = 0.15 + 0.1 * Math.sin(t * 2), wavesOn = false;
    if (mode === 'connected') { col = 0x0097e6; inten = 1.4 + 0.4 * Math.sin(t * 3); wavesOn = true; }
    else if (mode === 'demo') { col = 0xd47a46; inten = 1.3 + 0.4 * Math.sin(t * 3); wavesOn = true; }
    else if (mode === 'reconnecting' || mode === 'connecting') { col = 0xe3b341; inten = Math.sin(t * 16) > 0 ? 1.6 : 0.1; }
    else if (mode === 'lost') { col = 0xf85149; inten = Math.sin(t * 6) > 0 ? 1.4 : 0.1; }
    bleMat.emissive.setHex(col); bleMat.emissiveIntensity = inten;
    bleGlow.material.color.setHex(col); bleGlow.material.opacity = Math.min(1, inten * 0.45); bleGlow.scale.set(0.9, 0.9, 1);
    waves.forEach(w => {
      const p = ((t * 0.45 + w.k / 3) % 1);
      w.m.scale.setScalar(1 + p * 6);
      w.m.material.color.setHex(col);
      w.m.material.opacity = wavesOn ? (1 - p) * 0.45 : Math.max(0, w.m.material.opacity - dt);
    });
    espGlow.material.opacity = 0.42 + 0.1 * Math.sin(t * 2.3);

    // etapa activa (LM324 o transmisor) según el estado del comandante
    {
      const b = BLOCKS.find(x => x.id === labS.block) || BLOCKS[2], [x0, z0, x1, z1] = b.box, eb = EXP[b.part] * ee;
      const act = labS.state === 'IDLE' || labS.state === 'RUNNING';
      labS.flash = Math.max(0, labS.flash - dt);
      const pulse = labS.state === 'RUNNING' ? (labS.paused ? 0.55 : 0.55 + 0.4 * Math.sin(t * 7)) : 0.32 + 0.1 * Math.sin(t * 2.2);
      const col = labS.flash > 0 ? 0xf85149 : (stCol[labS.state] || 0x0097e6);
      stMat.color.setHex(col); stFillMat.color.setHex(col);
      const op = labS.flash > 0 ? (Math.sin(t * 22) > 0 ? 0.95 : 0.25) * Math.min(1, labS.flash) : act ? pulse : 0;
      stMat.opacity += (op - stMat.opacity) * Math.min(1, dt * 10); stFillMat.opacity = stMat.opacity * (labS.state === 'RUNNING' ? 0.22 : 0.12);
      const pad = 1.8;
      stHl.scale.set(x1 - x0 + pad * 2, b.h + 2, z1 - z0 + pad * 2); stHl.position.set((x0 + x1) / 2, TOP + (b.h + 2) / 2 + eb, (z0 + z1) / 2);
      stFill.scale.set(x1 - x0 + pad * 2, z1 - z0 + pad * 2, 1); stFill.position.set((x0 + x1) / 2, TOP + 0.12, (z0 + z1) / 2);
      const showL = labS.state === 'RUNNING' && !!labS.text;
      stLab.spr.visible = showL;
      if (showL) {
        stLab.spr.position.set(b.at[0], b.at[1] + 22 + eb + Math.sin(t * 1.8) * 0.8, b.at[2]);
        const k2 = labS.text + '|' + labS.val + '|' + Math.round(labS.n * 50) + '|' + labS.paused;
        if (k2 !== stLab.last) {
          stLab.last = k2;
          drawLabel(stLab, { color: '#0097E6', title: L('RUTINA', 'ROUTINE') + ' · ' + labS.text, tag: labS.paused ? L('PAUSA', 'PAUSED') : L('EJECUTANDO', 'RUNNING'),
            val: labS.val, unit: labS.unit, n: labS.n, sel: true });
        }
      }
    }

    // bloque resaltado
    if (blk) {
      blkT += dt;
      const eb = EXP[blk.part] * ee;
      hl.position.y = TOP + blk.h / 2 + eb;
      hlMat.opacity = Math.min(1, blkT * 3) * (0.55 + 0.35 * Math.sin(t * 4));
      hlFillMat.opacity = Math.min(1, blkT * 3) * (0.1 + 0.05 * Math.sin(t * 4));
    } else { hlMat.opacity = Math.max(0, hlMat.opacity - dt * 3); hlFillMat.opacity = Math.max(0, hlFillMat.opacity - dt * 3); }

    for (let p = 0; p < DN; p++) { dpos[p * 3 + 1] += dvel[p] * dt * 0.4; if (dpos[p * 3 + 1] > 10) dpos[p * 3 + 1] = 0; }
    dgeo.attributes.position.needsUpdate = true;
    dust.rotation.y += dt * 0.01;

    renderer.render(scene, camera);

    // puntos de información
    if (!stage.classList.contains('noblocks')) {
      const W = stage.clientWidth, H = stage.clientHeight;
      kic.updateMatrixWorld();
      hsEls.forEach(h => {
        const a = h.b.at;
        hv.set(a[0], a[1] + EXP[h.b.part] * ee, a[2]); kic.localToWorld(hv); hv.project(camera);
        const vis = hv.z < 1 && Math.abs(hv.x) < 1.1 && Math.abs(hv.y) < 1.1;
        if (vis !== h.vis) { h.vis = vis; h.el.style.opacity = vis ? '' : '0'; h.el.style.pointerEvents = vis ? '' : 'none'; }
        const x = Math.round((hv.x * 0.5 + 0.5) * W), y = Math.round((-hv.y * 0.5 + 0.5) * H);
        if (x !== h.x || y !== h.y) { h.x = x; h.y = y; h.el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`; }
      });
    }
  };
  V3.ok = true;
  V3.setMode(S.mode);
}
