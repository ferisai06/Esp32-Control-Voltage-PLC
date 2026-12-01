/* =====================================================================
   Laboratorio: comandante de seguridad, voz + IA, rutinas programables
   ---------------------------------------------------------------------
   Arquitectura determinista:
   · La IA (OpenRouter, Ollama, Gemini) o el intérprete local SOLO proponen un JSON.
   · Este código convierte unidades a enteros (mV / µA), valida contra el
     perfil activo y pide confirmación humana. `stop` actúa al instante.
   · Máquina de estados con latch: SAFE_STOP → IDLE ⇄ RUNNING (rutina).
   ===================================================================== */
const PROFILES = {
  v10: { id: 'v10', label: '0–10 V', hint: '0-10V', kind: 'V', min: 0, max: 10000, ch: 0, block: 'ana' },
  v5: { id: 'v5', label: '0–5 V', hint: '0-5V', kind: 'V', min: 0, max: 5000, ch: 2, block: 'ana' },
  v45: { id: 'v45', label: '0.5–4.5 V', hint: '0.5-4.5V', kind: 'V', min: 500, max: 4500, ch: 1, block: 'ana' },
  ma: { id: 'ma', label: '4–20 mA', hint: '4-20mA', kind: 'mA', min: 4000, max: 20000, abs: 20500, ch: 2, block: 'mod' },
};
const HW_ABS = 20500;                                            // µA, límite absoluto del lazo
const STATES = ['SAFE_STOP', 'IDLE', 'RUNNING'];
const LAB = {
  state: 'SAFE_STOP', reason: ['arranque de la app', 'app start'], prof: PROFILES[store.get('prof', 'v10')] || PROFILES.v10,
  run: null, pending: null, audit: store.get('audit', []), tts: store.get('tts', true),
  hist: [], target: null,
};
const linkUp = () => S.mode === 'connected' || S.mode === 'demo' || S.mode === 'remote';
const unitOf = p => (p.kind === 'V' ? 'V' : 'mA');
const rawToEng = (p, raw) => raw / 1000;                         // mV → V · µA → mA
const fmtEng = (p, raw, d) => fmt(rawToEng(p, raw), d === undefined ? (p.kind === 'V' ? 2 : 2) : d) + ' ' + unitOf(p);
const pctOf = (p, raw) => (raw - p.min) / (p.max - p.min) * 100;
const STATE_TXT = {
  SAFE_STOP: ['PARO TOTAL', 'TOTAL STOP'], IDLE: ['LISTO', 'IDLE'], RUNNING: ['EJECUTANDO', 'RUNNING'],
};
const stTxt = s => L(STATE_TXT[s][0], STATE_TXT[s][1]);

/* ---------- mensajes de error del validador ---------- */
function errMsg(code, d) {
  d = d || {};
  const M2 = {
    E_OUT_OF_RANGE: [`Fuera del rango de la salida ${d.prof || ''}: ${d.what || ''} (permitido ${d.lim || ''}).`, `Outside the range of output ${d.prof || ''}: ${d.what || ''} (allowed ${d.lim || ''}).`],
    E_INVALID_STEP: ['El salto debe ser mayor que 0.', 'Step size must be greater than 0.'],
    E_INVALID_DWELL: ['El tiempo entre saltos debe estar entre 0.2 y 3600 s.', 'Dwell time must be between 0.2 and 3600 s.'],
    E_TOO_MANY_STEPS: [`La rutina tendría ${d.n || '?'} pasos (máximo 400).`, `The routine would have ${d.n || '?'} steps (maximum 400).`],
    E_UNIT_MISMATCH: [`La unidad ${d.unit || ''} no corresponde a la salida ${d.prof || ''}. Di en qué salida (ej. «en la salida de 0 a 10 V» o «en la de corriente»).`, `Unit ${d.unit || ''} does not match output ${d.prof || ''}. Say which output (e.g. "on the 0 to 10 V output" or "on the current output").`],
    E_NO_SENSOR_RANGE: [`Para ${d.unit || 'esa unidad'} necesito el rango del sensor (ej. "sensor de 0 a 10 bar").`, `For ${d.unit || 'that unit'} I need the sensor range (e.g. "0 to 10 bar sensor").`],
    E_HW_LIMIT: [`Excede el límite del hardware (${d.lim || ''}).`, `Exceeds the hardware limit (${d.lim || ''}).`],
    E_BUSY: ['Hay una rutina en curso: páusala, usa Reset o PARO.', 'A routine is running: pause it, use Reset or STOP.'],
    E_LATCHED: ['PARO TOTAL activo: pulsa Rearmar.', 'TOTAL STOP latched: press Rearm.'],
    E_NO_LINK: ['Sin ESP32: conéctala o activa el modo demo.', 'No ESP32: connect it or start the demo mode.'],
    E_PLC_OFF: ['El PLC no está conectado: conéctalo en la tarjeta PLC Delta.', 'The PLC is not connected: connect it in the Delta PLC card.'],
    E_PLC_RO: [`${d.reg || 'Ese registro'} no está habilitado para escritura en el mapa de registros.`, `${d.reg || 'That register'} is not enabled for writing in the register map.`],
    E_PARSE: ['No entendí un valor o una rutina en el comando.', 'I could not find a value or a routine in the command.'],
    E_CAL_MAP: [`No hay un registro del PLC vinculado a la salida ${d.prof || ''}: vincúlalo en el Mapa de registros (columna Vínculo).`, `No PLC register is linked to output ${d.prof || ''}: link one in the Register map (Link column).`],
    E_CAL_RES: [`${d.reg || 'El registro'} solo tiene ${d.res || ''} por cuenta: no alcanza para calibrar. Usa «Escala ×1000» si el PLC manda milésimas, escala el valor en ISPSoft, o calibra con el multímetro por voz.`, `${d.reg || 'The register'} only has ${d.res || ''} per count: not enough to calibrate. Use "Scale ×1000" if the PLC sends thousandths, scale the value in ISPSoft, or calibrate with the multimeter by voice.`],
    E_CAL_RANGE: [`La corrección calculada (${d.what || ''}) está fuera de lo que acepta la ESP32 (${d.lim || ''}): revisa los valores medidos o el cableado.`, `The computed correction (${d.what || ''}) is outside what the ESP32 accepts (${d.lim || ''}): check the measured values or the wiring.`],
    E_CAL_NTC: [`El NTC (${d.reg || ''}) no da una lectura válida: revisa el registro (D1110 por defecto), el cableado y Vs / R fija en el mapa.`, `The NTC (${d.reg || ''}) gives no valid reading: check the register (D1110 by default), the wiring and Vs / fixed R in the map.`],
    E_CAL_POINTS: ['Los puntos de calibración están demasiado juntos o no forman una recta: usa valores separados (p. ej. 2 V y 8 V).', 'The calibration points are too close together or do not form a line: use spread values (e.g. 2 V and 8 V).'],
    E_MISSING: [`Falta ${d.what || 'un dato'} para la rutina.`, `Missing ${d.what || 'a value'} for the routine.`],
  };
  const m = M2[code] || [code, code];
  return L(m[0], m[1]);
}

/* ---------- conversión de unidades ---------- */
const UNIT_ALIAS = [
  [/^(v|volt|volts|voltio|voltios|vdc)$/i, 'V'], [/^(mv|milivolt|milivoltios|millivolts?)$/i, 'mV'],
  [/^(ma|miliamperios?|milliamps?|milliamperes?|miliamps?)$/i, 'mA'], [/^(ua|µa|μa|microamperios?|microamps?)$/i, 'uA'],
  [/^(%|pct|percent|porciento|por ciento)$/i, '%'], [/^(bar|bares|bars)$/i, 'bar'], [/^(psi)$/i, 'psi'], [/^(kpa)$/i, 'kPa'], [/^(mpa)$/i, 'MPa'],
  [/^(°?c|celsius|grados|degrees|degc|ºc)$/i, 'C'], [/^(°?f|fahrenheit)$/i, 'F'], [/^(m|metros?|meters?)$/i, 'm'], [/^(l\/min|lpm)$/i, 'L/min'],
];
function normUnit(u) {
  if (u == null) return null;
  const s = String(u).trim();
  for (const [rx, n] of UNIT_ALIAS) if (rx.test(s)) return n;
  return s;
}
const PRESS = { bar: 1, psi: 0.0689476, kPa: 0.01, MPa: 10 };    // → bar
function convertEng(v, from, to) {
  if (from === to) return v;
  if (PRESS[from] && PRESS[to]) return v * PRESS[from] / PRESS[to];
  if (from === 'F' && to === 'C') return (v - 32) * 5 / 9;
  if (from === 'C' && to === 'F') return v * 9 / 5 + 32;
  return NaN;
}
// valor eléctrico o de ingeniería → entero (mV o µA) del perfil
function toRaw(p, value, unit, sensor) {
  const u = normUnit(unit);
  if (!isFinite(value)) return { code: 'E_PARSE' };
  if (u === '%') return { raw: Math.round(p.min + value / 100 * (p.max - p.min)), pct: value, via: '%' };
  if (u === 'V' || u === 'mV') {
    if (p.kind !== 'V') return { code: 'E_UNIT_MISMATCH', d: { unit: u, prof: p.label } };
    return { raw: Math.round(u === 'V' ? value * 1000 : value), via: u };
  }
  if (u === 'mA' || u === 'uA') {
    if (p.kind !== 'mA') return { code: 'E_UNIT_MISMATCH', d: { unit: u, prof: p.label } };
    return { raw: Math.round(u === 'mA' ? value * 1000 : value), via: u };
  }
  // unidad de ingeniería: necesita el rango del sensor
  if (!sensor || !isFinite(sensor.min) || !isFinite(sensor.max) || sensor.max === sensor.min) return { code: 'E_NO_SENSOR_RANGE', d: { unit: u || unit } };
  const su = normUnit(sensor.unit) || u;
  const v = convertEng(value, u || su, su);
  if (!isFinite(v)) return { code: 'E_UNIT_MISMATCH', d: { unit: u, prof: su } };
  const pct = (v - sensor.min) / (sensor.max - sensor.min) * 100;
  return { raw: Math.round(p.min + pct / 100 * (p.max - p.min)), pct, via: 'sensor', eng: `${fmt(value, 2)} ${u} · ${fmt(sensor.min, 1)}–${fmt(sensor.max, 1)} ${su}` };
}
const HINT_PROF = { '0-10V': 'v10', '0-5V': 'v5', '0.5-4.5V': 'v45', '4-20mA': 'ma' };

/* ---------- validador determinista ---------- */
function checkRange(p, raw, what) {
  const lim = `${fmtEng(p, p.min)} – ${fmtEng(p, p.max)}`;
  if (!Number.isInteger(raw)) return { code: 'E_PARSE' };
  if (raw < p.min || raw > p.max) return { code: 'E_OUT_OF_RANGE', d: { prof: p.label, what: what + ' = ' + fmtEng(p, raw), lim } };
  if (p.kind === 'mA') {
    if (raw > (p.abs || HW_ABS)) return { code: 'E_HW_LIMIT', d: { lim: fmtEng(p, HW_ABS) } };
    const mv = Math.round((raw / 1000 - S.mod.c) / (S.mod.m || 1) * 1000);
    if (mv < 0 || mv > 5000) return { code: 'E_HW_LIMIT', d: { lim: L('AO3 0–5 V con la calibración actual', 'AO3 0–5 V with the current calibration') } };
  }
  return null;
}
// salida que usa un comando: la que nombró el usuario; si habló en mA, la de corriente; si no, la seleccionada
function outputFor(cmd) {
  if (cmd.profile_hint && HINT_PROF[cmd.profile_hint]) return PROFILES[HINT_PROF[cmd.profile_hint]];
  const u = normUnit(cmd.intent === 'run_routine' && cmd.routine ? (cmd.routine.unit || cmd.unit) : cmd.unit);
  if (u === 'mA' || u === 'uA') return PROFILES.ma;
  if ((u === 'V' || u === 'mV') && LAB.prof.kind !== 'V') return null;   // pidió volts estando en corriente: que diga la salida
  return LAB.prof;
}
function validate(cmd) {
  if (!cmd || !cmd.intent || cmd.intent === 'unknown') return { ok: false, code: 'E_PARSE' };
  if (cmd.intent === 'stop' || cmd.intent === 'reset') return { ok: true, plan: { kind: cmd.intent } };
  if (cmd.intent === 'answer') return { ok: true, plan: { kind: 'answer' } };
  if (cmd.intent === 'plc_write') return validatePlc(cmd.plc);
  if (cmd.intent === 'calibrate') {
    const c = cmd.cal || {};
    if (c.target === 'temperature') return ntcCalValidate(cmd);                  // no mueve salidas: se permite siempre
    if (LAB.state === 'SAFE_STOP') return { ok: false, code: 'E_LATCHED' };
    if (!(c.points && c.points.length)) {                                        // sin valores: elegir PLC o multímetro
      if (LAB.state === 'RUNNING') return { ok: false, code: 'E_BUSY' };
      const p = outputFor(cmd) || LAB.prof;
      if (c.source === 'plc') return autoCalValidate({ intent: 'auto_calibrate', profile_hint: p.hint });
      return { ok: true, plan: { kind: 'calchoice', prof: p.id, manual: c.source === 'manual' } };
    }
    return calValidate(cmd);
  }
  if (cmd.intent === 'auto_calibrate') {
    if (LAB.state === 'SAFE_STOP') return { ok: false, code: 'E_LATCHED' };
    if (LAB.state === 'RUNNING') return { ok: false, code: 'E_BUSY' };
    return autoCalValidate(cmd);
  }
  const p = outputFor(cmd);
  if (!p) return { ok: false, code: 'E_UNIT_MISMATCH', d: { unit: 'V', prof: LAB.prof.label } };
  const v = validateOn(cmd, p);
  if (v.ok) v.plan.prof = p.id;
  return v;
}
function validateOn(cmd, p) {
  if (cmd.intent === 'set_output') {
    const r = toRaw(p, cmd.value, cmd.unit, sensorOf(cmd));
    if (r.code) return { ok: false, code: r.code, d: r.d };
    const e = checkRange(p, r.raw, L('valor', 'value'));
    if (e) return Object.assign({ ok: false }, e);
    return { ok: true, plan: { kind: 'set', raw: r.raw, pct: pctOf(p, r.raw), eng: r.eng } };
  }
  if (cmd.intent === 'run_routine') {
    const rt = cmd.routine || {};
    const pattern = rt.pattern || 'ramp_up';
    const dwell = +rt.dwell_s;
    if (!isFinite(dwell)) return { ok: false, code: 'E_MISSING', d: { what: L('el tiempo entre saltos', 'the dwell time') } };
    if (dwell < 0.2 || dwell > 3600) return { ok: false, code: 'E_INVALID_DWELL' };
    let steps;
    if (pattern === 'five_point') steps = [0, 25, 50, 75, 100].map(k => Math.round(p.min + k / 100 * (p.max - p.min)));
    else {
      const u = rt.unit || cmd.unit || unitOf(p);
      if (!isFinite(+rt.start) || !isFinite(+rt.end)) return { ok: false, code: 'E_MISSING', d: { what: L('el valor inicial o final', 'the start or end value') } };
      if (!isFinite(+rt.step) || +rt.step <= 0) return { ok: false, code: 'E_INVALID_STEP' };
      const a = toRaw(p, +rt.start, u), b = toRaw(p, +rt.end, u), s = toRaw(p, +rt.step, u);
      for (const r of [a, b, s]) if (r.code) return { ok: false, code: r.code, d: r.d };
      let st = normUnit(u) === '%' ? Math.round(+rt.step / 100 * (p.max - p.min)) : s.raw;
      if (st <= 0) return { ok: false, code: 'E_INVALID_STEP' };
      for (const [raw, w] of [[a.raw, L('inicial', 'start')], [b.raw, L('final', 'end')]]) { const e = checkRange(p, raw, w); if (e) return Object.assign({ ok: false }, e); }
      const n = Math.floor(Math.abs(b.raw - a.raw) / st + 1e-9) + 1;
      if (n > 400) return { ok: false, code: 'E_TOO_MANY_STEPS', d: { n } };
      const dir = b.raw >= a.raw ? 1 : -1;
      steps = [];
      for (let k = 0; k < n; k++) steps.push(a.raw + dir * k * st);
      if (steps[steps.length - 1] !== b.raw) steps.push(b.raw);
      if (pattern === 'up_down') steps = steps.concat(steps.slice(0, -1).reverse());
      if (steps.length > 400) return { ok: false, code: 'E_TOO_MANY_STEPS', d: { n: steps.length } };
    }
    for (const raw of steps) { const e = checkRange(p, raw, L('paso', 'step')); if (e) return Object.assign({ ok: false }, e); }
    return { ok: true, plan: { kind: 'routine', steps, dwell_ms: Math.round(dwell * 1000), loop: !!rt.loop, pattern } };
  }
  return { ok: false, code: 'E_PARSE' };
}
function sensorOf(cmd) {
  return (cmd.sensor_min != null && cmd.sensor_max != null) ? { min: +cmd.sensor_min, max: +cmd.sensor_max, unit: cmd.sensor_unit || cmd.unit } : null;
}

/* ---------- intérprete local (determinista, ES/EN) ---------- */
function localParse(text) {
  const t = ' ' + String(text).toLowerCase().replace(/,(\d)/g, '.$1').replace(/[¿?¡!]/g, ' ').replace(/\s+/g, ' ') + ' ';
  const num = '(-?\\d+(?:\\.\\d+)?)';
  const U = '(v|volts?|voltios?|mv|ma|miliamperios?|milliamps?|milliamperes?|%|por ciento|percent|bar|psi|kpa|mpa|°c|ºc|c|celsius|grados|°f|f)';
  const out = { intent: 'unknown', rationale: '' };
  if (/\b(paro|parar|det[eé]n|detener|alto|emergencia|stop|halt|emergency|abort|apaga todo)\b/.test(t) || /^\s*para\s*$/.test(t) || /\bpara (todo|ya|las salidas|el generador)\b/.test(t)) {
    return { intent: 'stop', rationale: L('Paro total solicitado: todas las salidas a 0 V de inmediato.', 'Total stop requested: all outputs to 0 V immediately.') };
  }
  // escritura en el PLC: «escribe 5 en D7004», «write 5 to D7004», «activa M0», «apaga M2», «set M0 on»
  let pw = t.match(/(?:escribe|escribir|pon|manda|write|set)\s*(-?\d+(?:\.\d+)?)\s*(?:\S+\s*)?(?:en|a|al|to|into|in)\s*(?:el\s*|the\s*)?(?:registro\s*|register\s*)?d\s*(\d+)/);
  if (pw) return { intent: 'plc_write', plc: { area: 'D', index: +pw[2], value: +pw[1] }, rationale: L(`Escribir ${pw[1]} en D${pw[2]} del PLC.`, `Write ${pw[1]} to PLC D${pw[2]}.`) };
  // bobinas M y también X/Y (entradas y salidas físicas: el validador responde que son de solo lectura)
  pw = t.match(/\b(activa|enciende|prende|arranca|turn on|switch on|enable|set)\s*(?:la\s*|el\s*|the\s*)?(?:marca\s*|bobina\s*|entrada\s*|salida\s*|coil\s*|relay\s*|input\s*|output\s*)?([mxy])\s*(\d+)(\s*on)?\b/) ||
       t.match(/\b(desactiva|apaga|deten|turn off|switch off|disable|reset)\s*(?:la\s*|el\s*|the\s*)?(?:marca\s*|bobina\s*|entrada\s*|salida\s*|coil\s*|relay\s*|input\s*|output\s*)?([mxy])\s*(\d+)\b/);
  if (pw) { const on = /activa|enciende|prende|arranca|turn on|switch on|enable|set/.test(pw[1]) && !/desactiva/.test(pw[1]), A = pw[2].toUpperCase();
    return { intent: 'plc_write', plc: { area: A, index: +pw[3], value: on ? 1 : 0 }, rationale: L(`${on ? 'Activar' : 'Desactivar'} ${A}${pw[3]} del PLC.`, `Turn ${on ? 'on' : 'off'} PLC ${A}${pw[3]}.`) }; }
  if (/(diagn[oó]stic|anali[zs]a|qu[eé] (lee|mide|marca)|c[oó]mo (est[aá]|va)|revisa (las )?lecturas|conclusi|diagnos|analy[sz]e|what (does|is) the plc|readings|check the signals)/.test(t)) {
    return { intent: 'answer', answer: localDiagnose(), rationale: L('Diagnóstico local: generador contra lecturas del PLC.', 'Local diagnosis: generator vs PLC readings.') };
  }
  if (/\b(reset|resetea|reinicia|reiniciar|a m[ií]nimos?|al m[ií]nimo|minimums?|to minimum)\b/.test(t)) {
    return { intent: 'reset', rationale: L('Reset: salidas a su valor mínimo.', 'Reset: outputs to their minimum value.') };
  }
  // salida nombrada: «en la salida de 0 a 5 V», «canal 0.5-4.5», «on the 0 to 10 V output», «en la de corriente»
  const RG = '(0\\.5\\s*(?:a|-|–|to)\\s*4\\.5|0\\s*(?:a|-|–|to)\\s*10|0\\s*(?:a|-|–|to)\\s*5|4\\s*(?:a|-|–|to)\\s*20)';
  const hint = t.match(new RegExp(`(?:salida|canal|perfil|output|channel|profile)\\s*(?:de\\s*|of\\s*)?(?:los\\s*|the\\s*)?${RG}`)) ||
    t.match(new RegExp(`(?:en|on)\\s*(?:la|el|the)\\s*(?:de\\s*)?${RG}\\s*(?:v\\b|volts?\\b|voltios?\\b|ma\\b|output|salida|canal|$)`)) ||
    t.match(new RegExp(`${RG}\\s*(?:v|ma)?\\s*(?:output|channel|profile)`));
  if (hint) {
    const h = hint[1].replace(/\s/g, '').replace(/a|to/, '-').replace('–', '-');
    out.profile_hint = { '0.5-4.5': '0.5-4.5V', '0-10': '0-10V', '0-5': '0-5V', '4-20': '4-20mA' }[h] || null;
  }
  if (!out.profile_hint && /(de corriente|la corriente|current output|current loop|lazo|4 ?- ?20 ?ma)/.test(t)) out.profile_hint = '4-20mA';
  // temperatura: «la temperatura real es 23.5», «corrige la temperatura, el termómetro marca 24 grados» (nunca mueve salidas)
  if (/(temperatura|\bntc\b|term[oó]metro|thermometer|temperature)/.test(t) && /(calibr|corrig|ajust|real|marca|mide|es de|correct|adjust|reads|actual)/.test(t)) {
    const m = t.match(new RegExp(`(?:real|marca|mide|es de|es|reads|is|son|est[aá] (?:a|en))\\s*(?:de\\s*|en\\s*)?${num}`)) || t.match(new RegExp(`${num}\\s*(?:°c|ºc|grados|degrees|celsius)`));
    return { intent: 'calibrate', cal: { target: 'temperature', real: m ? +m[1] : null, points: [] }, rationale: L('Ajuste de la temperatura del NTC con la temperatura real.', 'NTC temperature offset with the real temperature.') };
  }
  // calibración automática con el PLC: «calibra la salida de 0 a 10 con el PLC», «ajusta automáticamente la de 0.5 a 4.5»
  if (/(calibr|ajust|adjust|corrig|correct|match|coincid)/.test(t) && /(plc|modbus|autom[aá]tic|auto ?calibr|automatic)/.test(t)) {
    return { intent: 'auto_calibrate', profile_hint: out.profile_hint, rationale: L('Calibración automática de la salida con las lecturas del PLC.', 'Automatic calibration of the output with the PLC readings.') };
  }
  // calibración dictada: «pedí 5 V y el multímetro marca 4.87», «a 2 volts mide 1.95 y a 8 volts mide 7.82»
  if (/(calibr|mult[ií]metro|multimeter|tester)/.test(t) || /\b(marca|mide|lee|leo|reads|measures|shows)\b\s*-?\d/.test(t)) {
    const re = new RegExp(`${num}\\s*${U}?[^0-9]{0,40}?\\b(?:marca|mide|lee|leo|da|sale|reads?|measures?|shows?|gives?)\\b\\s*(?:el\\s*mult[ií]metro\\s*|the\\s*meter\\s*)?${num}\\s*${U}?`, 'g');
    // se quitan los nombres de salida («de 0 a 10», «0.5-4.5»…) para no confundirlos con valores pedidos
    const tc = t.replace(new RegExp(RG, 'g'), ' ');
    const pts = []; let m, unit = null;
    while ((m = re.exec(tc))) { pts.push({ set: +m[1], measured: +m[3] }); unit = unit || normUnit(m[2] || m[4]); }
    if (!pts.length && /calibr/.test(t)) {                                     // sin valores: la app pregunta PLC o multímetro
      const man = /(mult[ií]metro|multimeter|tester|a mano|manual|yo mido|f[ií]sic|dict)/.test(t);
      return { intent: 'calibrate', profile_hint: out.profile_hint, cal: { target: 'output', source: man ? 'manual' : null, points: [] }, rationale: L('Calibración de la salida: elige cómo medir.', 'Output calibration: choose how to measure.') };
    }
    if (pts.length) {
      if (!out.profile_hint && (unit === 'mA' || unit === 'uA')) out.profile_hint = '4-20mA';
      return { intent: 'calibrate', profile_hint: out.profile_hint, cal: { unit, points: pts }, rationale: L(`Calibración con ${pts.length} punto${pts.length > 1 ? 's' : ''} medido${pts.length > 1 ? 's' : ''}.`, `Calibration with ${pts.length} measured point${pts.length > 1 ? 's' : ''}.`) };
    }
  }
  const isRoutine = /(rutina|barrido|escal[oó]n|escalones|saltos|routine|sweep|ramp|staircase|steps? routine|hist[eé]resis|hysteresis|5 puntos|five[- ]point|cinco puntos)/.test(t);
  if (isRoutine) {
    const r = {};
    let m = t.match(new RegExp(`(?:de|desde|from)\\s*${num}\\s*${U}?\\s*(?:a|hasta|to)\\s*${num}\\s*${U}?`));
    if (m) { r.start = +m[1]; r.end = +m[3]; r.unit = normUnit(m[2] || m[4]); }
    m = t.match(new RegExp(`(?:saltos?|pasos?|incrementos?|escalones?|steps?|increments?)\\s*(?:de|of)\\s*${num}\\s*${U}?`)) ||
      t.match(new RegExp(`(?:in|en)\\s*${num}\\s*${U}?\\s*(?:steps?|saltos?|pasos?)`)) || t.match(new RegExp(`${num}\\s*${U}\\s*(?:steps?|saltos?|pasos?)`));
    if (m) { r.step = +m[1]; if (!r.unit && m[2]) r.unit = normUnit(m[2]); }
    m = t.match(new RegExp(`(?:cada|every|each)\\s*${num}\\s*(s|seg|segundos?|seconds?|secs?|ms)?`)) || t.match(new RegExp(`(?:dwell|espera)\\s*(?:de|of)?\\s*${num}\\s*(s|seg|segundos?|seconds?|ms)?`));
    if (m) r.dwell_s = /ms/.test(m[2] || '') ? +m[1] / 1000 : +m[1];
    r.pattern = /(ida y vuelta|hist[eé]resis|sube y baja|up (and|&) down|hysteresis|back)/.test(t) ? 'up_down'
      : /(5 puntos|cinco puntos|five[- ]point|0 ?% ?- ?25|25 ?%)/.test(t) ? 'five_point' : 'ramp_up';
    r.loop = /(bucle|continu|loop|repeat|repite|indefinid|forever)/.test(t);
    if (r.pattern === 'five_point' && r.dwell_s == null) r.dwell_s = 2;
    return Object.assign(out, { intent: 'run_routine', routine: r, unit: r.unit,
      rationale: L('Rutina detectada por el intérprete local.', 'Routine detected by the local interpreter.') });
  }
  // valor con rango de sensor: "3.5 bar en un sensor de 0 a 10 bar" / "3.5 bar on a 0 to 10 bar sensor"
  let m = t.match(new RegExp(`${num}\\s*${U}`));
  if (m) {
    out.intent = 'set_output'; out.value = +m[1]; out.unit = normUnit(m[2]);
    const sm = t.match(new RegExp(`(?:sensor|transmisor|transmitter|rango|range)[^\\d-]*${num}\\s*${U}?\\s*(?:a|to|-|–|hasta)\\s*${num}\\s*${U}?`)) ||
      t.match(new RegExp(`${num}\\s*${U}?\\s*(?:a|to|-|–)\\s*${num}\\s*${U}?\\s*(?:sensor|transmitter|transmisor)`));
    if (sm) { out.sensor_min = +sm[1]; out.sensor_max = +sm[3]; out.sensor_unit = normUnit(sm[4] || sm[2]) || out.unit; }
    out.rationale = out.sensor_min != null
      ? L(`Valor ${out.value} ${out.unit} en un sensor de ${out.sensor_min} a ${out.sensor_max} ${out.sensor_unit}.`, `Value ${out.value} ${out.unit} on a ${out.sensor_min} to ${out.sensor_max} ${out.sensor_unit} sensor.`)
      : L(`Fijar la salida en ${out.value} ${out.unit}.`, `Set the output to ${out.value} ${out.unit}.`);
  }
  return out;
}

/* ---------- Motores de IA (solo interpretan; nunca ejecutan) ----------
   local      · reglas dentro de la página (sin red, siempre disponible)
   openrouter · una key para Claude, GPT, Qwen, DeepSeek, Llama, Gemini… (internet)
   ollama     · modelo en la propia computadora (http://localhost:11434, sin internet)
   gemini     · Google Gemini directo (internet)
   Cualquier respuesta pasa por el mismo validador; si el motor falla se usa el local. */
// Gemini: el modelo se elige solo (el Flash estable más reciente que ofrezca la key), porque Google retira modelos con el tiempo
const GEMINI_API = 'https://generativelanguage.googleapis.com/v1beta';
const AI_DEF = {
  provider: 'local',
  openrouter: { key: '', model: 'openrouter/auto' },
  ollama: { url: 'http://localhost:11434', model: 'qwen2.5:3b' },
  gemini: { key: '', model: '', auto: '' },          // model vacío = automático; auto = último modelo detectado
};
function aiCfg() {
  let c = store.get('ai', null);
  if (!c) {                                                       // migra la key de Gemini de la versión anterior
    c = JSON.parse(JSON.stringify(AI_DEF));
    const old = store.get('gemini_key', '');
    if (old) { c.gemini.key = old; c.provider = 'gemini'; }
  }
  for (const k of ['openrouter', 'ollama', 'gemini']) c[k] = Object.assign({}, AI_DEF[k], c[k] || {});
  if (!['local', 'openrouter', 'ollama', 'gemini'].includes(c.provider)) c.provider = 'local';
  return c;
}
const AI_NAME = { local: 'Local', openrouter: 'OpenRouter', ollama: 'Ollama', gemini: 'Gemini' };
function aiLabel(c) {
  c = c || aiCfg();
  if (c.provider === 'local') return L('Intérprete local (sin IA externa)', 'Local interpreter (no external AI)');
  if (c.provider === 'openrouter') return 'OpenRouter · ' + c.openrouter.model;
  if (c.provider === 'ollama') return 'Ollama · ' + c.ollama.model;
  return 'Gemini · ' + (c.gemini.model || c.gemini.auto || L('automático', 'automatic'));
}
function aiReady(c) {
  if (c.provider === 'openrouter') return !!c.openrouter.key && !!c.openrouter.model;
  if (c.provider === 'gemini') return !!c.gemini.key;
  if (c.provider === 'ollama') return !!c.ollama.url && !!c.ollama.model;
  return false;
}

const INTENTS = ['set_output', 'run_routine', 'plc_write', 'calibrate', 'auto_calibrate', 'answer', 'stop', 'reset', 'unknown'];
// esquema para Gemini (formato OpenAPI de Google)
const GEMINI_SCHEMA = {
  type: 'OBJECT',
  properties: {
    intent: { type: 'STRING', enum: INTENTS },
    value: { type: 'NUMBER', nullable: true },
    unit: { type: 'STRING', nullable: true, description: 'V, mV, mA, uA, %, bar, psi, kPa, MPa, C, F' },
    sensor_min: { type: 'NUMBER', nullable: true },
    sensor_max: { type: 'NUMBER', nullable: true },
    sensor_unit: { type: 'STRING', nullable: true },
    profile_hint: { type: 'STRING', nullable: true, enum: ['0-10V', '0-5V', '0.5-4.5V', '4-20mA'] },
    routine: {
      type: 'OBJECT', nullable: true,
      properties: {
        start: { type: 'NUMBER', nullable: true }, end: { type: 'NUMBER', nullable: true }, step: { type: 'NUMBER', nullable: true },
        dwell_s: { type: 'NUMBER', nullable: true }, pattern: { type: 'STRING', enum: ['ramp_up', 'up_down', 'five_point'] },
        loop: { type: 'BOOLEAN' }, unit: { type: 'STRING', nullable: true },
      },
    },
    plc: { type: 'OBJECT', nullable: true, properties: { area: { type: 'STRING', enum: ['D', 'M'] }, index: { type: 'INTEGER' }, value: { type: 'NUMBER' } } },
    cal: { type: 'OBJECT', nullable: true, properties: { target: { type: 'STRING', nullable: true, enum: ['output', 'temperature'] }, source: { type: 'STRING', nullable: true, enum: ['plc', 'manual'] }, real: { type: 'NUMBER', nullable: true }, unit: { type: 'STRING', nullable: true }, points: { type: 'ARRAY', items: { type: 'OBJECT', properties: { set: { type: 'NUMBER' }, measured: { type: 'NUMBER' } }, required: ['set', 'measured'] } } } },
    answer: { type: 'STRING', nullable: true },
    rationale: { type: 'STRING' },
  },
  required: ['intent', 'rationale'],
};
// el mismo esquema en JSON Schema estándar (OpenRouter / Ollama)
const nul = t => ({ type: [t, 'null'] });
const JSON_SCHEMA = {
  type: 'object', additionalProperties: false,
  properties: {
    intent: { type: 'string', enum: INTENTS },
    value: nul('number'), unit: nul('string'), sensor_min: nul('number'), sensor_max: nul('number'), sensor_unit: nul('string'),
    profile_hint: { type: ['string', 'null'], enum: ['0-10V', '0-5V', '0.5-4.5V', '4-20mA', null] },
    routine: {
      type: ['object', 'null'], additionalProperties: false,
      properties: { start: nul('number'), end: nul('number'), step: nul('number'), dwell_s: nul('number'),
        pattern: { type: 'string', enum: ['ramp_up', 'up_down', 'five_point'] }, loop: { type: 'boolean' }, unit: nul('string') },
      required: ['start', 'end', 'step', 'dwell_s', 'pattern', 'loop', 'unit'],
    },
    plc: { type: ['object', 'null'], additionalProperties: false, properties: { area: { type: 'string', enum: ['D', 'M'] }, index: { type: 'integer' }, value: { type: 'number' } }, required: ['area', 'index', 'value'] },
    cal: { type: ['object', 'null'], additionalProperties: false, properties: { target: { type: ['string', 'null'], enum: ['output', 'temperature', null] }, source: { type: ['string', 'null'], enum: ['plc', 'manual', null] }, real: nul('number'), unit: nul('string'), points: { type: 'array', items: { type: 'object', additionalProperties: false, properties: { set: { type: 'number' }, measured: { type: 'number' } }, required: ['set', 'measured'] } } }, required: ['target', 'source', 'real', 'unit', 'points'] },
    answer: nul('string'),
    rationale: { type: 'string' },
  },
  required: ['intent', 'value', 'unit', 'sensor_min', 'sensor_max', 'sensor_unit', 'profile_hint', 'routine', 'plc', 'cal', 'answer', 'rationale'],
};
// inspección por foto (Gemini Vision)
const VISION_SCHEMA = {
  type: 'OBJECT',
  properties: {
    answer: { type: 'STRING' },
    findings: { type: 'ARRAY', items: { type: 'OBJECT', properties: { severity: { type: 'STRING', enum: ['ok', 'warn', 'error'] }, text: { type: 'STRING' } }, required: ['severity', 'text'] } },
    wiring: { type: 'ARRAY', items: { type: 'OBJECT', properties: { signal: { type: 'STRING' }, terminal: { type: 'STRING' }, note: { type: 'STRING' } }, required: ['signal', 'terminal'] } },
  },
  required: ['answer'],
};
function visionSystem() {
  const lang = LANG === 'en' ? 'English' : 'Spanish (Mexico)';
  return `You are an industrial automation technician inspecting a photo of a control panel with a Delta DVP-20SX2 PLC (programmed in ISPSoft) wired to "PLC Signal Lab", an ESP32 signal generator.
Generator outputs: AO1 0-10 V (terminal J1), AO2 0.5-4.5 V (terminal J2), AO3 0-5 V goes internally to a voltage-to-current transmitter whose 1-pole "4-20 mA" terminal gives the current loop; J4 (GND/SIG/VCC) is an NTC sensor input.
DVP-20SX2 terminals: 4 analog inputs CH0-CH3, each with V+ (Vn+), I+ (In+) and common VI- (VIn-); 2 analog outputs with voltage VO0/VO1, current IO0/IO1 and AG common; digital inputs X0-X7 with S/S common; outputs Y0-Y5 with their C commons; 24 V supply +24V / 0V.
Key rules: a voltage signal goes to Vn+ with its ground/negative to VIn-. A 4-20 mA signal goes to In+ with return to VIn-, and Vn+ must be jumpered to In+ for current mode. Generator GND must share the PLC analog common (VIn-) or the reading floats. The channel mode (voltage/current) must match the PLC configuration. Never connect a voltage output to an In+ input without the jumper logic, never short outputs.
Tasks: identify what is connected and to which terminals, detect wiring errors (polarity, missing common reference, missing V+/I+ jumper for 4-20 mA, wrong channel, loose or mixed wires) and recommend exactly which DVP-20SX2 terminal each signal should go to (e.g. V0+, I0+, VI0-, VO0, IO0, X0-X7, Y0-Y5).
If something is not visible or unclear, say so instead of guessing. Use the live telemetry to cross-check (e.g. a channel reading 0 while the generator sends 5 V suggests a disconnected wire).
Write all text in ${lang}. "answer": a short spoken-style summary (2-4 sentences). "findings": list with severity ok/warn/error. "wiring": recommended connections (signal → terminal, note).`;
}
function aiSystem() {
  const p = LAB.prof;
  return `You are the command interpreter of "PLC Signal Lab", an ESP32 industrial signal generator (0-10 V, 0-5 V, 0.5-4.5 V outputs and a 4-20 mA loop) used to test PLC analog inputs.
Accept natural commands in Spanish OR English at any time (e.g. "Simula 3.5 bar en un sensor de 0 a 10 bar", "Haz una rutina de 3 a 7 volts con saltos de 0.5 volts cada 2 segundos", "Set 12 milliamps", "Run a step routine from 3 to 7 volts in 0.5V steps every 2 seconds", "Emergency stop", "Paro").
You never control hardware: deterministic code converts units, validates against the active load profile and asks a human to confirm.
Rules:
- intent "stop" for any stop / emergency / halt / paro / alto request.
- intent "set_output": copy the number and unit as said (V, mV, mA, uA, %, bar, psi, kPa, MPa, C, F). Numbers said in words become digits ("tres punto cinco" = 3.5). "half / la mitad" = 50 %. If the user gives a sensor/transmitter range (e.g. "sensor de 0 a 10 bar"), fill sensor_min, sensor_max and sensor_unit. Do NOT convert to volts or milliamps yourself.
- intent "run_routine": fill routine {start, end, step, dwell_s (seconds), pattern: ramp_up | up_down (ida y vuelta / histéresis) | five_point (0-25-50-75-100 %), loop (true for bucle / continuo / loop), unit}.
- intent "reset" for reset / reinicia / "a mínimos": outputs go to their minimum.
- OUTPUT selection: if the user names which output to use (e.g. "en la salida de 0 a 5 V", "canal 0.5 a 4.5", "en la de 0 a 10", "en la de corriente", "on the current output"), set profile_hint to 0-10V, 0-5V, 0.5-4.5V or 4-20mA. If values are in mA/uA, profile_hint is 4-20mA. A sensor range like "sensor de 0 a 10 bar" is NOT an output. Never invent values that were not said; use null.
- intent "unknown" if the request is not about outputs, routines or stopping.
- "rationale": one short sentence in ${LANG === 'en' ? 'English' : 'Spanish (Mexico)'} explaining what you understood.
Answer with ONE JSON object only (no markdown, no extra text) with exactly these keys:
{"intent":"set_output|run_routine|plc_write|calibrate|auto_calibrate|answer|stop|reset|unknown","value":number|null,"unit":string|null,"sensor_min":number|null,"sensor_max":number|null,"sensor_unit":string|null,"profile_hint":string|null,"routine":{"start":number|null,"end":number|null,"step":number|null,"dwell_s":number|null,"pattern":"ramp_up|up_down|five_point","loop":boolean,"unit":string|null}|null,"plc":{"area":"D|M","index":number,"value":number}|null,"cal":{"target":"output|temperature|null","source":"plc|manual|null","real":number|null,"unit":string|null,"points":[{"set":number,"measured":number}]}|null,"answer":string|null,"rationale":string}
Currently selected output (used when the user does not name one): ${p.label} (${p.kind === 'V' ? 'voltage' : 'current'}).
PLC: a Delta DVP-20SX2 is read over Modbus. Its ISPSoft program stores raw analog readings in D7000 (AD_CH0), D7001 (AD_CH1), D7002 (AD_CH3) and scaled values in D7004 voltaje1 (V, CH0), D7005 voltaje2 (V, CH1), D7003 amp4_20 (mA); M0 Aux (internal relay, writable), X0 Paro (physical stop push-button input, read-only), X1 Arranque (physical start push-button input, read-only), M2 Paro_MODBUS (stop command over Modbus, writable: set it to 1 to stop the process from the app). The telemetry lists the configured map with each register resolution. Writable registers and coils are marked writable in the telemetry.
- intent "plc_write" to write a PLC register or coil: plc {area: "D" or "M", index (number after D/M), value (engineering units of that register as listed in telemetry; 1/0 for coils)}. Only use registers marked writable.
- intent "answer" when the user asks a question, wants a diagnosis, conclusions or an analysis of the readings: put the explanation in "answer" (2-6 short sentences, in ${LANG === 'en' ? 'English' : 'Spanish (Mexico)'}), comparing what the generator sends with what the PLC reads (expected 0-10 V ↔ CH0, 0.5-4.5 V ↔ CH1, 4-20 mA ↔ CH3, NTC temperature ↔ CH2 / D1112 by default), flagging deviations > 2 % of full scale, open loops (< 4 mA), alarms or a TOTAL STOP state. If an adjustment would help, you may instead return the action intent (set_output / run_routine / plc_write) and still explain it in "answer"; the human confirms every action.
- CALIBRATION. Generator outputs (voltage / 4-20 mA) and the NTC temperature are different things: never move an output to "calibrate" a temperature.
  · Temperature: "la temperatura real es 23.5", "corrige la temperatura, el termómetro marca 24" → intent "calibrate", cal {target:"temperature", real: 23.5, points: []}. If no real value was said, cal.real null.
  · Output without saying how ("calibra la salida de 0 a 10", "quiero calibrar la de corriente") → intent "calibrate", cal {target:"output", source:null, points: []} and profile_hint: the app asks whether to use the PLC or the multimeter.
  · Output with the multimeter but without values ("con el multímetro", "a mano", "yo mido") → intent "calibrate", cal {target:"output", source:"manual", points: []}: the app guides point by point.
- intent "calibrate" when the user dictates calibration measurements of a generator output ("pedí 5 volts y el multímetro marca 4.87", "a 2 V mide 1.95 y a 8 V mide 7.82", "at 12 mA the meter reads 11.8"): cal {unit, points: [{set: value requested, measured: value read on the multimeter}]} and profile_hint for the output. Never compute the correction yourself.
- intent "auto_calibrate" ONLY when the user explicitly asks to use the PLC / Modbus readings to calibrate an output ("calibra la salida de 0 a 10 con el PLC", "ajusta las salidas para que coincidan con lo que mide el PLC", "auto calibrate the 0.5-4.5 V output"): set profile_hint for the output (one output per command). The app steps the output, reads the PLC and asks the human to confirm the correction.
- "answer" is null for plain commands.
Live telemetry (JSON, generator + PLC): ${JSON.stringify(typeof plcTelemetry === 'function' ? plcTelemetry() : {})}`;
}
// extrae el objeto JSON aunque el modelo lo envuelva en texto o en ```json
function parseAIJson(txt) {
  if (txt && typeof txt === 'object') return normAI(txt);
  let s = String(txt || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) throw new Error(L('la respuesta no trae JSON', 'the answer has no JSON'));
  return normAI(JSON.parse(s.slice(a, b + 1)));
}
function normAI(o) {
  const num = v => (v === null || v === undefined || v === '' ? null : isFinite(+v) ? +v : null);
  const out = { intent: INTENTS.includes(o.intent) ? o.intent : 'unknown', rationale: String(o.rationale || ''), answer: o.answer ? String(o.answer) : null };
  if (o.plc && typeof o.plc === 'object' && o.plc.area) out.plc = { area: String(o.plc.area).toUpperCase(), index: num(o.plc.index), value: num(o.plc.value) };
  if (Array.isArray(o.findings) || Array.isArray(o.wiring)) { out.findings = o.findings || []; out.wiring = o.wiring || []; }
  if (o.cal && typeof o.cal === 'object') out.cal = { target: o.cal.target === 'temperature' ? 'temperature' : 'output', source: ['plc', 'manual'].includes(o.cal.source) ? o.cal.source : null, real: num(o.cal.real), unit: o.cal.unit == null ? null : String(o.cal.unit), points: (Array.isArray(o.cal.points) ? o.cal.points : []).map(q => ({ set: num(q && q.set), measured: num(q && q.measured) })).filter(q => q.set != null && q.measured != null).slice(0, 12) };
  ['value', 'sensor_min', 'sensor_max'].forEach(k => { out[k] = num(o[k]); });
  ['unit', 'sensor_unit', 'profile_hint'].forEach(k => { out[k] = o[k] == null ? null : String(o[k]); });
  if (o.routine && typeof o.routine === 'object') {
    const r = o.routine;
    out.routine = { start: num(r.start), end: num(r.end), step: num(r.step), dwell_s: num(r.dwell_s),
      pattern: ['ramp_up', 'up_down', 'five_point'].includes(r.pattern) ? r.pattern : 'ramp_up', loop: !!r.loop, unit: r.unit == null ? null : String(r.unit) };
  }
  return out;
}
async function aiFetch(url, opt, ms) {
  const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, Object.assign({ signal: ctl.signal }, opt));
    if (!r.ok) {
      let msg = 'HTTP ' + r.status;
      let full = '';
      try { const j = await r.json(); const m = j && (j.error && (j.error.message || j.error) || j.message); if (m) { full = String(m); msg += ' · ' + full.slice(0, 160); } } catch (e) {}
      const err = new Error(msg); err.status = r.status; err.detail = full; throw err;
    }
    return await r.json();
  } catch (e) {
    if (e.name === 'AbortError') { const er = new Error(L('tiempo de espera agotado', 'timed out')); er.timeout = true; throw er; }
    if (e instanceof TypeError) throw new Error(L('sin conexión con el servicio (red o permiso CORS)', 'cannot reach the service (network or CORS permission)'));
    throw e;
  } finally { clearTimeout(to); }
}
async function askOpenRouter(text, c, o) {
  o = o || {};
  if (o.image) throw new Error(L('la inspección por foto usa Gemini: configura una key de Gemini', 'photo inspection uses Gemini: set up a Gemini key'));
  const body = { model: c.openrouter.model, temperature: 0, max_tokens: 700,
    messages: [{ role: 'system', content: aiSystem() }, { role: 'user', content: text }] };
  const send = b => aiFetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + c.openrouter.key, 'X-Title': 'PLC Signal Lab' },
    body: JSON.stringify(b),
  }, 25000);
  let j;
  try { j = await send(Object.assign({ response_format: { type: 'json_schema', json_schema: { name: 'plc_command', strict: true, schema: JSON_SCHEMA } } }, body)); }
  catch (e) {
    // algunos modelos no aceptan json_schema: se repite pidiendo JSON por instrucciones
    if (e.status === 400 || e.status === 404 || e.status === 422) j = await send(body); else throw e;
  }
  const msg = j && j.choices && j.choices[0] && j.choices[0].message;
  if (!msg) throw new Error(L('respuesta vacía', 'empty answer'));
  return parseAIJson(msg.content);
}
async function askOllama(text, c, o) {
  if (o && o.image) throw new Error(L('la inspección por foto usa Gemini: configura una key de Gemini', 'photo inspection uses Gemini: set up a Gemini key'));
  const base = c.ollama.url.replace(/\/+$/, '');
  const j = await aiFetch(base + '/api/chat', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: c.ollama.model, stream: false, format: JSON_SCHEMA, options: { temperature: 0 },
      messages: [{ role: 'system', content: aiSystem() }, { role: 'user', content: text }] }),
  }, 60000);                                                      // la primera llamada carga el modelo en memoria
  return parseAIJson(j && j.message && j.message.content);
}
const gmRank = n => {                                            // prioridad: Flash estable más nuevo → Flash anterior → Flash lite
  const v = parseFloat((n.match(/gemini-(\d+(?:\.\d+)?)/) || [0, 0])[1]);
  const odd = /(image|tts|audio|live|embed|exp|preview|thinking|8b|vision|learnlm|nano)/.test(n);
  return (/flash/.test(n) ? 1000 : 0) + (odd ? 0 : /lite/.test(n) ? 300 : 500) + v * 10;
};
let gmCache = null;                                              // { key, list } de la sesión
async function geminiModels(key, fresh) {
  if (!fresh && gmCache && gmCache.key === key) return gmCache.list;
  const j = await aiFetch(`${GEMINI_API}/models?pageSize=1000`, { method: 'GET', headers: { 'x-goog-api-key': key } }, 12000);
  const list = (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
    .map(m => m.name.replace(/^models\//, '')).filter(n => /^gemini-/.test(n)).sort((a, b) => gmRank(b) - gmRank(a));
  gmCache = { key, list };
  return list;
}
function saveGeminiAuto(c, model) {
  c.gemini.auto = model;
  const st = aiCfg(); if (st.gemini.key === c.gemini.key) { st.gemini.auto = model; store.set('ai', st); }
}
// variantes de la petición: sin "pensar" y con esquema → sin ajuste de pensamiento → solo JSON
const GM_VARIANTS = [{ schema: true, think: true }, { schema: true, think: false }, { schema: false, think: false }];
async function geminiCall(text, c, model, ms, o) {
  o = o || {};
  let lastErr = null;
  const parts = o.image ? [{ inlineData: { mimeType: o.image.mime, data: o.image.data } }, { text }] : [{ text }];
  for (const v of GM_VARIANTS) {
    const gen = { responseMimeType: 'application/json', temperature: o.image ? 0.2 : 0, maxOutputTokens: o.image ? 1500 : 800 };
    if (v.schema) gen.responseSchema = o.schema || GEMINI_SCHEMA;
    if (v.think) gen.thinkingConfig = { thinkingBudget: 0 };
    try {
      const j = await aiFetch(`${GEMINI_API}/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': c.gemini.key },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: o.sys || aiSystem() }] }, contents: [{ role: 'user', parts }], generationConfig: gen }),
      }, ms);
      const rp = j && j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts || [];
      const part = rp.filter(x => x.text && !x.thought).pop();
      return parseAIJson(part && part.text);
    } catch (e) { lastErr = e; if (e.status !== 400) throw e; }  // 400: el modelo no acepta algún ajuste → siguiente variante
  }
  throw lastErr;
}
const gmBusy = e => e.status === 429 || e.status === 500 || e.status === 503 || e.status === 504 || e.timeout;
async function askGemini(text, c, o) {
  const t0 = performance.now(), budget = o && o.image ? 90000 : 50000, perCall = c.gemini.model ? 30000 : 14000;
  let cands;
  if (c.gemini.model) cands = [c.gemini.model];
  else {
    const list = await geminiModels(c.gemini.key);
    if (!list.length) throw new Error(L('la key no tiene modelos Gemini disponibles', 'the key has no Gemini models available'));
    // alterna Flash y Flash-lite (la lite suele estar menos saturada) y después cualquier otro modelo
    const full = list.filter(n => /flash/.test(n) && !/lite/.test(n)), lite = list.filter(n => /flash/.test(n) && /lite/.test(n));
    const mix = []; for (let k = 0; k < Math.max(full.length, lite.length); k++) { if (full[k]) mix.push(full[k]); if (lite[k]) mix.push(lite[k]); }
    cands = [...new Set([c.gemini.auto, ...mix, ...list].filter(Boolean))].slice(0, 6);
  }
  const tried = []; let lastErr = null;
  for (let i = 0; i < cands.length; i++) {
    const model = cands[i];
    for (let rep = 0; rep < 2; rep++) {                           // un reintento si el servidor está ocupado
      const left = budget - (performance.now() - t0);
      if (left < 3000) break;
      try {
        const r = await geminiCall(text, c, model, Math.min(o && o.image ? 45000 : perCall, left), o);
        if (!c.gemini.model && c.gemini.auto !== model) saveGeminiAuto(c, model);
        return r;
      } catch (e) {
        lastErr = e;
        if (e.status === 401 || e.status === 403) throw e;
        if (e.status === 404 && !c.gemini.model) {                 // modelo retirado: prueba el que sugiere Google
          const sug = ((e.detail || e.message).match(/models\/(gemini-[\w.\-]+)/g) || []).map(x => x.replace('models/', '')).find(n => n !== model && !cands.includes(n));
          if (sug) cands.splice(i + 1, 0, sug);
          break;
        }
        if (gmBusy(e)) { if (rep === 0 && !e.timeout) { await sleep(1200); continue; } break; }
        throw e;
      }
    }
    tried.push(`${model}: ${lastErr ? (lastErr.timeout ? L('sin respuesta', 'no answer') : lastErr.status || '?') : '?'}`);
  }
  if (lastErr && gmBusy(lastErr)) {
    const err = new Error(L(`Google no atendió la petición (${tried.join(' · ')}). 503 = saturado, 429 = límite gratuito, «sin respuesta» = tardó demasiado. Suele ser temporal.`, `Google did not serve the request (${tried.join(' · ')}). 503 = overloaded, 429 = free-tier limit, "no answer" = too slow. Usually temporary.`));
    err.status = lastErr.status; throw err;
  }
  throw lastErr || new Error(L('no se encontró un modelo Gemini que responda', 'no responding Gemini model found'));
}
async function askAI(text, c, o) {
  if (c.provider === 'openrouter') return askOpenRouter(text, c, o);
  if (c.provider === 'ollama') return askOllama(text, c, o);
  if (c.provider === 'gemini') return askGemini(text, c, o);
  throw new Error('local');
}

/* ---------- diálogo "Motor de IA" ---------- */
let aiDraft = null;
function openAIDialog() {
  aiDraft = aiCfg();
  renderAIDialog();
  const dlg = $('#keyDlg'); if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
}
function readAIDialog() {
  const d = aiDraft, v = id => { const e = document.getElementById(id); return e ? e.value.trim() : ''; };
  if (d.provider === 'openrouter') { d.openrouter.key = v('aiOrKey'); d.openrouter.model = v('aiOrModel') || AI_DEF.openrouter.model; }
  if (d.provider === 'ollama') { d.ollama.url = v('aiOlUrl') || AI_DEF.ollama.url; d.ollama.model = v('aiOlModel') || AI_DEF.ollama.model; }
  if (d.provider === 'gemini') { const k = v('aiGmKey'); if (k !== d.gemini.key) d.gemini.auto = ''; d.gemini.key = k; d.gemini.model = v('aiGmModel'); }
}
function renderAIDialog(status) {
  const d = aiDraft, dlg = $('#keyDlg');
  const tab = (id, label) => `<button type="button" data-p="${id}" class="${d.provider === id ? 'on' : ''}">${label}</button>`;
  const origin = location.origin && location.origin !== 'null' ? location.origin : 'https://ferisai06.github.io';
  let body = '';
  if (d.provider === 'local') body = `<p>${L('Usa las reglas que vienen dentro de la página: no necesita internet ni cuenta. Entiende frases con número y unidad («pon 12 miliamperios», «3.5 bar en un sensor de 0 a 10 bar»), rutinas y paros. Para frases libres o números dichos con palabras, elige una IA.',
    'Uses the rules built into the page: no internet or account needed. It understands phrases with a number and unit ("set 12 milliamps", "3.5 bar on a 0 to 10 bar sensor"), routines and stops. For free phrasing or numbers said in words, pick an AI.')}</p>`;
  if (d.provider === 'openrouter') body = `<p>${L('Una sola key para elegir entre Claude, GPT, Qwen, DeepSeek, Llama, Gemini y más. Se paga por uso (fracciones de centavo por comando) y hay modelos gratuitos con límite.',
    'One key to choose among Claude, GPT, Qwen, DeepSeek, Llama, Gemini and more. Pay per use (fractions of a cent per command); some models are free with limits.')} <a href="https://openrouter.ai/keys" target="_blank" rel="noopener">${L('Crear key', 'Create key')}</a></p>
    <label class="kd-f"><span>API key</span><input id="aiOrKey" type="password" autocomplete="off" spellcheck="false" placeholder="sk-or-…" value="${escapeHtml(d.openrouter.key)}"></label>
    <label class="kd-f"><span>${L('Modelo', 'Model')}</span><input id="aiOrModel" type="text" autocomplete="off" spellcheck="false" list="aiOrList" value="${escapeHtml(d.openrouter.model)}"></label>
    <datalist id="aiOrList"></datalist>
    <div class="kd-quick">${[['openrouter/auto', 'auto'], ['anthropic/', 'Claude'], ['openai/', 'GPT'], ['qwen/', 'Qwen'], ['deepseek/', 'DeepSeek'], ['google/', 'Gemini'], ['meta-llama/', 'Llama'], ['mistralai/', 'Mistral']].map(([m, t]) => `<button type="button" class="chip" data-m="${m}">${t}</button>`).join('')}</div>
    <small class="kd-hint">${L('Toca una familia y elige el modelo en la lista (o escribe su nombre). «auto» deja que OpenRouter elija.', 'Tap a family and pick the model from the list (or type its name). "auto" lets OpenRouter choose.')}</small>`;
  if (d.provider === 'ollama') body = `<p>${L('La IA corre en esta computadora: gratis, privada y sin internet. Instala Ollama, descarga un modelo y permite esta página una sola vez (pasos en la documentación). No funciona desde el celular.',
    'The AI runs on this computer: free, private and offline. Install Ollama, download a model and allow this page once (steps in the docs). It does not work from a phone.')} <a href="https://github.com/ferisai06/Esp32-Control-Voltage-PLC/blob/main/docs/MOTORES_IA.md#ollama" target="_blank" rel="noopener">${L('Ver pasos', 'See steps')}</a></p>
    <label class="kd-f"><span>${L('Dirección', 'Address')}</span><input id="aiOlUrl" type="text" autocomplete="off" spellcheck="false" value="${escapeHtml(d.ollama.url)}"></label>
    <label class="kd-f"><span>${L('Modelo', 'Model')}</span><input id="aiOlModel" type="text" autocomplete="off" spellcheck="false" list="aiOlList" value="${escapeHtml(d.ollama.model)}"></label>
    <datalist id="aiOlList"></datalist>
    <pre class="kd-code">ollama pull qwen2.5:3b
OLLAMA_ORIGINS=${origin}</pre>`;
  if (d.provider === 'gemini') body = `<p>${L('Google Gemini directo, con respuesta JSON estructurada. Funciona con la capa gratuita de Google AI Studio.', 'Google Gemini directly, with structured JSON output. Works with the Google AI Studio free tier.')} <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener">${L('Crear key', 'Create key')}</a></p>
    <label class="kd-f"><span>API key</span><input id="aiGmKey" type="password" autocomplete="off" spellcheck="false" placeholder="AIza…" value="${escapeHtml(d.gemini.key)}"></label>
    <label class="kd-f"><span>${L('Modelo', 'Model')}</span><input id="aiGmModel" type="text" autocomplete="off" spellcheck="false" list="aiGmList" placeholder="${escapeHtml(L('automático', 'automatic') + (d.gemini.auto ? ' · ' + d.gemini.auto : ''))}" value="${escapeHtml(d.gemini.model)}"></label>
    <datalist id="aiGmList"></datalist>
    <small class="kd-hint">${L('Déjalo vacío para que la app use el Flash más reciente de tu key y se adapte cuando Google retire un modelo.', 'Leave it empty so the app uses the newest Flash of your key and adapts when Google retires a model.')}</small>`;
  const priv = d.provider === 'local' ? '' : d.provider === 'ollama'
    ? L('El texto de cada comando se queda en esta computadora.', 'The text of each command stays on this computer.')
    : L('La key se guarda solo en este navegador y el texto de cada comando se envía al proveedor. Si el proveedor falla, la app usa el intérprete local.', 'The key is stored only in this browser and the text of each command is sent to the provider. If the provider fails, the app uses the local interpreter.');
  dlg.innerHTML = `<h3>${L('Motor de IA', 'AI engine')}</h3>
    <div class="seg kd-tabs">${tab('local', L('Local', 'Local'))}${tab('openrouter', 'OpenRouter')}${tab('ollama', 'Ollama')}${tab('gemini', 'Gemini')}</div>
    <div class="kd-body">${body}</div>
    ${priv ? `<small class="kd-priv">${priv}</small>` : ''}
    <div class="kd-status ${status ? status.cls : ''}" id="aiStatus">${status ? escapeHtml(status.txt) : ''}</div>
    <div class="kd-act">
      ${d.provider !== 'local' ? `<button class="btn sm" id="aiTest" type="button">${L('Probar conexión', 'Test connection')}</button>` : ''}
      <button class="btn sm ghost" id="aiClose" type="button">${L('Cerrar', 'Close')}</button>
      <button class="btn sm primary" id="aiSave" type="button">${L('Guardar', 'Save')}</button>
    </div>`;
  $$('.kd-tabs button', dlg).forEach(b => b.addEventListener('click', () => { readAIDialog(); aiDraft.provider = b.dataset.p; renderAIDialog(); }));
  $$('.kd-quick .chip', dlg).forEach(b => b.addEventListener('click', () => {
    const inp = $('#aiOrModel'); inp.value = b.dataset.m; inp.focus();
    if (b.dataset.m.endsWith('/')) { try { inp.showPicker && inp.showPicker(); } catch (er) {} }
  }));
  $('#aiClose').addEventListener('click', () => dlg.close());
  $('#aiSave').addEventListener('click', () => {
    readAIDialog(); store.set('ai', aiDraft); dlg.close(); renderLab();
    const c = aiCfg();
    if (c.provider !== 'local' && !aiReady(c)) toast(L('Falta la key o el modelo: mientras tanto se usa el intérprete local.', 'Key or model missing: the local interpreter is used meanwhile.'), 'warn', 4000);
    else toast(L('Motor de IA: ', 'AI engine: ') + aiLabel(c), 'ok');
    audit('state', 'Motor de IA → ' + aiLabel(c), 'AI engine → ' + aiLabel(c), { src: 'ui' });
  });
  const tb = $('#aiTest'); if (tb) tb.addEventListener('click', testAI);
  if (d.provider === 'openrouter') fillOpenRouterModels();
  if (d.provider === 'ollama') fillOllamaModels();
  if (d.provider === 'gemini') fillGeminiModels();
}
async function fillGeminiModels() {
  const k = $('#aiGmKey') ? $('#aiGmKey').value.trim() : ''; if (!k) return;
  try { const list = await geminiModels(k, true); const dl = $('#aiGmList'); if (dl) dl.innerHTML = list.map(n => `<option value="${escapeHtml(n)}">`).join(''); } catch (e) { /* key inválida o sin red */ }
}
let orModels = null;
async function fillOpenRouterModels() {
  try {
    if (!orModels) {
      const j = await aiFetch('https://openrouter.ai/api/v1/models', { method: 'GET' }, 12000);
      orModels = (j.data || []).map(m => ({ id: m.id, free: /:free$/.test(m.id) || (m.pricing && +m.pricing.prompt === 0 && +m.pricing.completion === 0) }));
      orModels.sort((a, b) => a.id.localeCompare(b.id));
    }
    const dl = $('#aiOrList'); if (!dl) return;
    dl.innerHTML = '<option value="openrouter/auto">' + orModels.map(m => `<option value="${escapeHtml(m.id)}">${m.free ? L('gratis', 'free') : ''}</option>`).join('');
  } catch (e) { /* sin lista: se puede escribir el modelo a mano */ }
}
async function fillOllamaModels() {
  try {
    const base = ($('#aiOlUrl') ? $('#aiOlUrl').value.trim() : aiDraft.ollama.url).replace(/\/+$/, '');
    const j = await aiFetch(base + '/api/tags', { method: 'GET' }, 4000);
    const dl = $('#aiOlList'); if (dl) dl.innerHTML = (j.models || []).map(m => `<option value="${escapeHtml(m.name)}">`).join('');
  } catch (e) { /* Ollama apagado o sin permiso */ }
}
async function testAI() {
  readAIDialog();
  const c = aiDraft;
  if (!aiReady(c)) { renderAIDialog({ cls: 'bad', txt: L('Completa la key / dirección y el modelo.', 'Fill in the key / address and the model.') }); return; }
  const st = $('#aiStatus'); st.className = 'kd-status live'; st.textContent = L('Probando…', 'Testing…');
  const t0 = performance.now();
  try {
    const r = await askAI(L('Pon doce miliamperios', 'Set twelve milliamps'), c);
    const ms = Math.round(performance.now() - t0);
    const ok = r.intent === 'set_output' && Math.abs((r.value || 0) - 12) < 0.01;
    const mdl = c.provider === 'gemini' ? ' · ' + (c.gemini.model || c.gemini.auto) : '';
    renderAIDialog({ cls: ok ? 'ok' : 'warn', txt: (ok ? '✓ ' : '⚠ ') + L(`Responde en ${ms} ms${mdl} · entendió: ${r.intent} ${r.value ?? ''} ${r.unit ?? ''}`, `Answers in ${ms} ms${mdl} · understood: ${r.intent} ${r.value ?? ''} ${r.unit ?? ''}`)
      + (ok ? '' : L(' (esperado: set_output 12 mA; prueba otro modelo)', ' (expected: set_output 12 mA; try another model)')) });
  } catch (e) {
    let hint = '';
    if (c.provider === 'ollama') hint = L(' · ¿Ollama está abierto, el modelo descargado y OLLAMA_ORIGINS configurado?', ' · Is Ollama running, the model downloaded and OLLAMA_ORIGINS set?');
    if (e.status === 401 || e.status === 403) hint = L(' · revisa la key', ' · check the key');
    if (e.status === 402) hint = L(' · sin saldo en la cuenta', ' · no credit on the account');
    if (e.status === 429) hint = L(' · llegaste al límite gratuito por minuto o por día; espera un poco', ' · free-tier per-minute or daily limit reached; wait a bit');
    renderAIDialog({ cls: 'bad', txt: '✕ ' + e.message + hint });
  }
}

/* ---------- voz: lectura (TTS) y reconocimiento ---------- */
function speak(es, en) {
  if (!LAB.tts || !('speechSynthesis' in window)) return;
  try {
    const u = new SpeechSynthesisUtterance(L(es, en));
    u.lang = LANG === 'en' ? 'en-US' : 'es-MX';
    const vs = speechSynthesis.getVoices(), pref = vs.find(v => v.lang === u.lang) || vs.find(v => v.lang && v.lang.startsWith(LANG));
    if (pref) u.voice = pref;
    u.rate = 1.03;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  } catch (e) { /* sin voz */ }
}
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null, recOn = false;
function micToggle() {
  if (!SR) { toast(L('Este navegador no tiene reconocimiento de voz. Usa Chrome o Edge.', 'This browser has no speech recognition. Use Chrome or Edge.'), 'warn'); return; }
  if (recOn) { try { rec.stop(); } catch (e) {} return; }
  rec = new SR();
  rec.lang = LANG === 'en' ? 'en-US' : 'es-MX';
  rec.interimResults = true; rec.maxAlternatives = 1; rec.continuous = false;
  let finalTxt = '';
  rec.onstart = () => { recOn = true; $('#aiMic').classList.add('on'); setLive(L('Escuchando…', 'Listening…'), 'live'); };
  rec.onresult = e => {
    let interim = '';
    for (let k = e.resultIndex; k < e.results.length; k++) { const r = e.results[k]; if (r.isFinal) finalTxt += r[0].transcript; else interim += r[0].transcript; }
    $('#aiText').value = (finalTxt + ' ' + interim).trim();
    setLive('🎙 ' + (finalTxt + ' ' + interim).trim(), 'live');
  };
  rec.onerror = e => { setLive(L('Error de micrófono: ', 'Microphone error: ') + e.error, 'bad'); };
  rec.onend = () => {
    recOn = false; $('#aiMic').classList.remove('on');
    if (finalTxt.trim()) submitCommand(finalTxt.trim(), 'voice'); else if (!$('#aiLive').classList.contains('bad')) setLive('', '');
  };
  try { rec.start(); } catch (e) { recOn = false; }
}
function setLive(t, cls) { const el = $('#aiLive'); el.textContent = t; el.className = 'ai-live ' + (cls || ''); }

/* ---------- bitácora de auditoría ---------- */
function audit(kind, es, en, extra) {
  const e = Object.assign({ t: Date.now(), kind, es, en }, extra || {});
  LAB.audit.push(e); if (LAB.audit.length > 300) LAB.audit.splice(0, LAB.audit.length - 300);
  store.set('audit', LAB.audit); renderAudit();
}
const AUDIT_TAG = {
  state: ['ESTADO', 'STATE'], cmd: ['COMANDO', 'COMMAND'], ok: ['VALIDADO', 'VALIDATED'], block: ['BLOQUEADO', 'BLOCKED'],
  exec: ['EJECUTADO', 'EXECUTED'], cancel: ['CANCELADO', 'CANCELLED'], stop: ['SAFE_STOP', 'SAFE_STOP'], routine: ['RUTINA', 'ROUTINE'], ai: ['IA', 'AI'],
};
function renderAudit() {
  const box = $('#auditList'); if (!box) return;
  const rows = LAB.audit.slice(-80).reverse();
  if (!rows.length) { box.innerHTML = `<div class="au-empty">${L('Sin eventos todavía', 'No events yet')}</div>`; return; }
  box.innerHTML = rows.map(e => {
    const d = new Date(e.t), tm = d.toTimeString().slice(0, 8), tag = AUDIT_TAG[e.kind] || [e.kind, e.kind];
    const meta = [e.src && L({ voice: 'voz', text: 'texto', preset: 'demo', ui: 'UI', sys: 'sistema' }[e.src] || e.src, { voice: 'voice', text: 'text', preset: 'demo', ui: 'UI', sys: 'system' }[e.src] || e.src), e.engine, e.code].filter(Boolean).join(' · ');
    const msg = document.createElement('span'); msg.textContent = L(e.es, e.en);
    return `<div class="au-row k-${e.kind}"><span class="au-t">${tm}</span><span class="au-tag">${L(tag[0], tag[1])}</span><span class="au-msg">${msg.innerHTML}${meta ? `<em>${meta}</em>` : ''}</span></div>`;
  }).join('');
}
function exportAudit() {
  if (!LAB.audit.length) { toast(L('La bitácora está vacía', 'The audit log is empty'), 'warn'); return; }
  const esc = s => '"' + String(s == null ? '' : s).replace(/"/g, '""') + '"';
  const lines = LAB.audit.map(e => [new Date(e.t).toISOString(), e.kind, e.src || '', e.engine || '', e.code || '', esc(L(e.es, e.en))].join(','));
  const blob = new Blob(['﻿' + 'timestamp,kind,source,engine,code,message\n' + lines.join('\n') + '\n'], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'bitacora_plc_signal_lab.csv';
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ---------- máquina de estados ---------- */
function setLab(st, rEs, rEn) {
  const prev = LAB.state;
  LAB.state = st; LAB.reason = rEs ? [rEs, rEn || rEs] : null;
  if (prev !== st) audit('state', `${STATE_TXT[prev][0]} → ${STATE_TXT[st][0]}${rEs ? ' · ' + rEs : ''}`, `${STATE_TXT[prev][1]} → ${STATE_TXT[st][1]}${rEs ? ' · ' + (rEn || rEs) : ''}`, { src: 'sys' });
  renderLab();
}
function labSafeStop(reasonEs, reasonEn, src) {
  if (SHARE.guest) { shareSend({ t: 'stop' }); return; }      // invitado: el PARO lo ejecuta la laptop
  const wasRun = !!LAB.run;
  LAB.run = null; LAB.pending = null; LAB.target = null;
  if (linkUp()) {
    if (cal.phase) { cal.saved = null; finishCal(true); }
    pending.clear();
    S.ch.forEach((c, i) => { c.sp = CH[i].safe; c.raw = false; c.lastValid = CH[i].safe; c.touched = now(); });
    // PARO TOTAL: STOP del firmware (AO1 0 V, AO3 0 V) y AO2 también a 0 V, sin calibración (su mínimo normal sería 0.5 V)
    const c2 = S.ch[1]; c2.sp = 0; c2.raw = true;
    renderAll();
    send('STOP', 'STOP');
    send('R2=0', 'V2');
  }
  LAB.state = 'SAFE_STOP'; LAB.reason = [reasonEs, reasonEn];
  audit('stop', `${reasonEs}${wasRun ? ' · rutina detenida' : ''}`, `${reasonEn}${wasRun ? ' · routine stopped' : ''}`, { src: src || 'sys' });
  $('#aiConfirm').hidden = true;
  renderLab(); renderRoutineProgress();
  if (V3.ok && V3.labFlash) V3.labFlash();
}
function rearm() {
  if (SHARE.guest) {                                             // invitado: rearma la laptop, con confirmación aquí
    if (LAB.state === 'SAFE_STOP' && confirm(L('¿Rearmar el banco desde este dispositivo? La laptop saldrá de PARO TOTAL y las salidas se podrán mover.', 'Rearm the bench from this device? The laptop will leave TOTAL STOP and the outputs can move.'))) shareSend({ t: 'rearm' });
    return;
  }
  if (!linkUp()) { toast(errMsg('E_NO_LINK'), 'warn'); return; }
  if (LAB.state !== 'SAFE_STOP') return;
  setLab('IDLE', 'rearme manual', 'manual rearm');
  toast(L('Rearmado: sistema LISTO. Ya puedes mover las salidas, usar la voz y las rutinas.', 'Rearmed: system IDLE. You can now move the outputs, use voice and routines.'), 'ok', 3600);
}
// Reset: detiene la rutina y lleva cada salida a su mínimo normal (AO1 0 V · AO2 0.5 V · AO3 0 V → lazo ≈ 4 mA), sin latch
function labReset(src) {
  if (SHARE.guest) { if (shareSend({ t: 'reset' })) toast(L('Reset enviado a la laptop', 'Reset sent to the laptop'), 'info'); return; }
  if (!linkUp()) { toast(errMsg('E_NO_LINK'), 'warn'); return; }
  if (LAB.state === 'SAFE_STOP') { toast(errMsg('E_LATCHED'), 'warn'); return; }
  const wasRun = !!LAB.run;
  LAB.run = null; LAB.pending = null; $('#aiConfirm').hidden = true;
  if (cal.phase) { cal.saved = null; finishCal(true); }
  S.ch.forEach((c, i) => {
    const d = CH[i];
    c.sp = d.min; c.raw = false; c.lastValid = d.min; c.touched = now();
    if (!c.en) { c.en = true; send(`E${d.id}=1`, 'E' + d.id); }
    send(`S${d.id}=${Math.round(d.min * 1000)}`, 'V' + d.id);
  });
  LAB.target = LAB.prof.kind === 'V' ? Math.round(CH[LAB.prof.ch].min * 1000) : Math.round(modMA(0) * 1000);
  renderAll();
  if (LAB.state === 'RUNNING') setLab('IDLE', 'reset', 'reset');
  audit('state', `Reset: salidas al mínimo${wasRun ? ' · rutina detenida' : ''}`, `Reset: outputs to minimum${wasRun ? ' · routine stopped' : ''}`, { src: src || 'ui' });
  toast(L('Reset: AO1 0 V · AO2 0.5 V · AO3 0 V (lazo ≈ 4 mA)', 'Reset: AO1 0 V · AO2 0.5 V · AO3 0 V (loop ≈ 4 mA)'), 'info', 3200);
  renderLab(); renderRoutineProgress(); previewRoutine();
}
function useOutput(id, src) {                                   // cambia la salida activa (no durante una rutina)
  if (LAB.prof.id === id) return true;
  if (LAB.run) { toast(errMsg('E_BUSY'), 'warn'); return false; }
  LAB.prof = PROFILES[id]; store.set('prof', id);
  audit('state', `Salida activa → ${LAB.prof.label}`, `Active output → ${LAB.prof.label}`, { src: src || 'ui' });
  LAB.hist = []; renderLab();
  return true;
}
function setProfile(id) {
  if (SHARE.guest) { shareSend({ t: 'prof', id }); return; }
  if (useOutput(id, 'ui')) { fillRoutineDefaults(); previewRoutine(); }
}
// los controles manuales también respetan el latch
function denyMsg() { return linkUp() && LAB.state === 'SAFE_STOP' ? errMsg('E_LATCHED') : L('Conéctate a la ESP32 o activa el modo demo', 'Connect to the ESP32 or start the demo mode'); }
function manualBlocked(i) {
  if (LAB.run && i === LAB.prof.ch) { toast(L('Rutina en curso en este canal: páusala, usa Reset o PARO.', 'Routine running on this channel: pause it, use Reset or STOP.'), 'warn'); return true; }
  return false;
}

/* ---------- escritura de salidas (después de validar) ---------- */
function labWrite(raw, p) {
  p = p || LAB.prof;
  const i = p.ch, d = CH[i], c = S.ch[i];
  let mv = raw;
  if (p.kind === 'mA') mv = Math.round((raw / 1000 - S.mod.c) / (S.mod.m || 1) * 1000);
  mv = clamp(mv, Math.round(d.min * 1000), Math.round(d.max * 1000));
  if (!c.en) { c.en = true; send(`E${d.id}=1`, 'E' + d.id); }
  c.sp = mv / 1000; c.raw = false; c.lastValid = c.sp; c.touched = now();
  renderCh(i, true);
  send(`S${d.id}=${mv}`, 'V' + d.id);
  LAB.target = raw;
}
const liveRaw = () => {                                           // valor actual del perfil (mV o µA), estimado o de la ESP32 virtual
  const p = LAB.prof, i = p.ch;
  const v = S.mode === 'demo' && vfw.on ? vfw.out[i] : S.ch[i].out;
  return p.kind === 'V' ? v * 1000 : modMA(v) * 1000;
};

/* ---------- ESP32 virtual: firmware emulado a 5 Hz (modo demo) ---------- */
const vfw = { on: false, out: [0, 0.5, 0], timer: null };
function vfwStart() {
  vfw.on = true; vfw.out = sim.sp.map(v => v / 1000);
  clearInterval(vfw.timer);
  vfw.timer = setInterval(() => {
    if (S.mode !== 'demo') { vfwStop(); return; }
    for (let i = 0; i < 3; i++) {
      const tgt = (sim.en[i] ? sim.sp[i] : sim.safe[i]) / 1000;
      vfw.out[i] += (tgt - vfw.out[i]) * (1 - Math.exp(-0.2 / TAU)) + (Math.random() - 0.5) * 0.002;
    }
  }, 200);
}
function vfwStop() { vfw.on = false; clearInterval(vfw.timer); vfw.timer = null; }

/* ---------- comandos (voz, texto, presets) ---------- */
let busy = false;
async function submitCommand(text, src) {
  text = String(text || '').trim();
  if (SHARE.guest) { shareGuestCmd(text); return; }            // invitado: se ejecuta en la laptop
  if (GCAL.run && text && !/\b(paro|stop|alto|cancela|cancel)\b/i.test(text)) { guidedValue(text); return; }   // valor dictado del multímetro
  if (GCAL.run && /\b(cancela|cancel)\b/i.test(text)) { guidedCancel(L('cancelada por voz', 'cancelled by voice')); return; }
  if (GCAL.choice && text) {
    if (/(plc|modbus)/i.test(text)) { calChoiceAct('cal-plc'); return; }
    if (/(mult[ií]metro|multimeter|tester|a mano|manual|yo|f[ií]sic|dict)/i.test(text)) { calChoiceAct('cal-man'); return; }
  }
  if (LAB.photo) { if (!busy) inspectPhoto(text, src); return; }
  if (!text || busy) return;
  busy = true; $('#aiSend').disabled = true;
  const c = aiCfg();
  let cmd = null, engine = 'local';
  try {
    if (c.provider !== 'local' && aiReady(c)) {
      const name = AI_NAME[c.provider];
      setLive(L(`Consultando a ${name}…`, `Asking ${name}…`), 'live');
      try { cmd = await askAI(text, c); engine = aiLabel(c); }
      catch (e) {
        toast(L(`${name} no respondió (${e.message}). Uso el intérprete local.`, `${name} did not answer (${e.message}). Using the local interpreter.`), 'warn', 4500);
        audit('ai', `${name} falló: ${e.message} → intérprete local`, `${name} failed: ${e.message} → local interpreter`, { src: 'sys' });
      }
    }
    if (!cmd) cmd = localParse(text);
    // el paro nunca espera confirmación
    if (cmd.intent === 'stop') {
      audit('cmd', `"${text}" → paro`, `"${text}" → stop`, { src, engine });
      labSafeStop('Paro total por comando de voz/texto', 'Total stop by voice/text command', src);
      setLive(L('PARO TOTAL ejecutado: todas las salidas a 0 V.', 'TOTAL STOP executed: all outputs at 0 V.'), 'bad');
      speak('Paro total activado', 'Total stop activated');
      return;
    }
    if (cmd.intent === 'reset') {
      audit('cmd', `"${text}" → reset`, `"${text}" → reset`, { src, engine });
      labReset(src); setLive(L('Reset ejecutado: salidas al mínimo.', 'Reset executed: outputs to minimum.'), 'ok');
      speak('Reset, salidas al mínimo', 'Reset, outputs to minimum');
      return;
    }
    const v = validate(cmd);
    audit('cmd', `"${text}" → ${cmd.intent}`, `"${text}" → ${cmd.intent}`, { src, engine });
    if (cmd.answer) audit('ai', cmd.answer, cmd.answer, { src, engine });
    if (cmd.intent === 'answer') {                                // solo diagnóstico / respuesta: se muestra y se lee
      showConfirm(cmd, v, text, engine); setLive(cmd.rationale || '', 'ok');
      speak(cmd.answer || cmd.rationale, cmd.answer || cmd.rationale);
      return;
    }
    if (cmd.intent === 'run_routine') {                           // la rutina dictada se carga en el formulario de su salida
      const po = outputFor(cmd);
      if (po && po.id !== LAB.prof.id && !LAB.run) useOutput(po.id, src);
      loadRoutineForm(cmd);
    }
    if (!v.ok) {
      const msg = errMsg(v.code, v.d), [mEs, mEn] = both(() => errMsg(v.code, v.d));
      audit('block', mEs, mEn, { src, engine, code: v.code });
      showConfirm(cmd, v, text, engine);
      setLive(`${v.code} · ${msg}`, 'bad');
      speak('Bloqueado. ' + msg, 'Blocked. ' + msg);
      return;
    }
    audit('ok', planText(v.plan, 'es'), planText(v.plan, 'en'), { src, engine });
    showConfirm(cmd, v, text, engine);
    setLive(cmd.rationale || '', 'ok');
    if (cmd.answer) speak(cmd.answer + ' ' + L('¿Confirmar?', 'Confirm?'), cmd.answer + ' ' + L('¿Confirmar?', 'Confirm?')); else speakPlan(v.plan);
  } finally { busy = false; $('#aiSend').disabled = false; }
}
/* ---------- inspección del tablero por foto (Gemini Vision) ---------- */
async function readPhoto(file) {                                   // reduce a 1600 px JPEG para enviarla rápido
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const cv = document.createElement('canvas'); cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k);
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
    const data = cv.toDataURL('image/jpeg', 0.86);
    return { mime: 'image/jpeg', data: data.split(',')[1], url: data, w: cv.width, h: cv.height };
  } finally { URL.revokeObjectURL(url); }
}
function renderPhoto() {
  const box = $('#aiPhoto'), ph = LAB.photo;
  box.hidden = !ph;
  if (ph) box.innerHTML = `<img src="${ph.url}" alt=""><div><b>${L('Foto lista para inspección', 'Photo ready for inspection')}</b><small>${ph.w}×${ph.h} · ${L('escribe o di tu pregunta y pulsa Interpretar', 'type or say your question and press Interpret')}</small></div><button class="btn sm ghost" type="button" id="aiPhotoX">✕</button>`;
  if (ph) $('#aiPhotoX').addEventListener('click', () => { LAB.photo = null; renderPhoto(); });
  $('#aiSend').textContent = ph ? L('Inspeccionar foto', 'Inspect photo') : L('Interpretar', 'Interpret');
}
async function inspectPhoto(text, src) {
  const c0 = aiCfg();
  if (!c0.gemini.key) { toast(L('La inspección por foto usa Gemini: agrega tu key en Motor de IA → Gemini.', 'Photo inspection uses Gemini: add your key in AI engine → Gemini.'), 'warn', 5000); return; }
  const c = JSON.parse(JSON.stringify(c0)); c.provider = 'gemini';
  const q = text || L('Revisa el cableado del tablero y del PLC.', 'Check the panel and PLC wiring.');
  busy = true; $('#aiSend').disabled = true;
  setLive(L('Gemini está revisando la foto…', 'Gemini is reviewing the photo…'), 'live');
  try {
    const prompt = `${q}\n\nLive telemetry (JSON): ${JSON.stringify(plcTelemetry())}`;
    const r = await askGemini(prompt, c, { image: LAB.photo, sys: visionSystem(), schema: VISION_SCHEMA });
    const cmd = { intent: 'answer', answer: r.answer, findings: r.findings || [], wiring: r.wiring || [], rationale: L('Inspección del tablero con Gemini Vision.', 'Panel inspection with Gemini Vision.') };
    audit('ai', 'Foto: ' + (r.answer || ''), 'Photo: ' + (r.answer || ''), { src, engine: aiLabel(c) });
    showConfirm(cmd, { ok: true, plan: { kind: 'answer' } }, q, aiLabel(c), LAB.photo.url);
    setLive(L('Inspección lista.', 'Inspection ready.'), 'ok');
    speak(r.answer || '', r.answer || '');
    LAB.photo = null; renderPhoto();
  } catch (e) {
    setLive(L('No se pudo inspeccionar la foto: ', 'Could not inspect the photo: ') + e.message, 'bad');
    toast(L('Gemini no pudo revisar la foto: ', 'Gemini could not review the photo: ') + e.message, 'bad', 5000);
  } finally { busy = false; $('#aiSend').disabled = false; }
}
function planText(plan, lang) {
  if (plan.kind === 'plc') return 'PLC ' + plcPlanText(plan);
  if (plan.kind === 'cal') return calText(plan, lang);
  if (plan.kind === 'ntccal') return (lang === 'en' ? 'NTC offset ' : 'Ajuste del NTC ') + fmt(plan.off, 2) + ' °C';
  if (plan.kind === 'calchoice') return (lang === 'en' ? 'Calibrate ' : 'Calibrar ') + PROFILES[plan.prof].label;
  if (plan.kind === 'autocal') return (lang === 'en' ? 'Automatic calibration of ' : 'Calibración automática de ') + PROFILES[plan.prof].label + (lang === 'en' ? ' with the PLC' : ' con el PLC');
  if (plan.kind === 'answer') return lang === 'en' ? 'Answer' : 'Respuesta';
  const p = PROFILES[plan.prof] || LAB.prof, en = lang === 'en';
  if (plan.kind === 'set') return `${p.label} → ${fmtEng(p, plan.raw)} (${plan.raw} ${p.kind === 'V' ? 'mV' : 'µA'}) · ${fmt(plan.pct, 1)} %`;
  if (plan.kind === 'routine') {
    const s = plan.steps;
    return en ? `Routine ${s.length} steps · ${fmtEng(p, s[0])} → ${fmtEng(p, Math.max(...s))} · ${fmt(plan.dwell_ms / 1000, 1)} s/step${plan.loop ? ' · loop' : ''}`
      : `Rutina de ${s.length} pasos · ${fmtEng(p, s[0])} → ${fmtEng(p, Math.max(...s))} · ${fmt(plan.dwell_ms / 1000, 1)} s/paso${plan.loop ? ' · bucle' : ''}`;
  }
  return '';
}
const sayNum = (v, d) => fmt(v, d).replace(/\.00$/, '');
function speakPlan(plan) {
  if (plan.kind === 'ntccal') { speak(`La app lee ${sayNum(plan.reading, 1)} grados y la temperatura real es ${sayNum(plan.real, 1)}. ¿Guardar el ajuste?`, `The app reads ${sayNum(plan.reading, 1)} degrees and the real temperature is ${sayNum(plan.real, 1)}. Store the offset?`); return; }
  if (plan.kind === 'calchoice') { speak('¿Calibrar con lo que mide el PLC o con tu multímetro?', 'Calibrate with what the PLC measures or with your multimeter?'); return; }
  if (plan.kind === 'cal') { const p = PROFILES[plan.prof]; speak(`Calibración de la salida ${p.label.replace('–', ' a ')} con ${plan.pts.length} puntos. ¿Guardar en la ESP32?`, `Calibration of the ${p.label.replace('–', ' to ')} output with ${plan.pts.length} points. Store it on the ESP32?`); return; }
  if (plan.kind === 'autocal') { const p = PROFILES[plan.prof]; speak(`Calibración automática de la salida ${p.label.replace('–', ' a ')} con el PLC, unos ${plan.secs} segundos. ¿Iniciar?`, `Automatic calibration of the ${p.label.replace('–', ' to ')} output with the PLC, about ${plan.secs} seconds. Start?`); return; }
  if (plan.kind === 'plc') { speak('Escribir en el PLC: ' + plcPlanText(plan) + '. ¿Confirmar?', 'Write to the PLC: ' + plcPlanText(plan) + '. Confirm?'); return; }
  const p = PROFILES[plan.prof] || LAB.prof;
  if (plan.kind === 'set') {
    const v = sayNum(rawToEng(p, plan.raw), 2), pc = Math.round(plan.pct);
    speak(`${v} ${p.kind === 'V' ? 'voltios' : 'miliamperios'}, ${pc} por ciento, en la salida ${p.label.replace('–', ' a ')}. ¿Confirmar?`, `${v} ${p.kind === 'V' ? 'volts' : 'milliamps'}, ${pc} percent, on the ${p.label.replace('–', ' to ')} output. Confirm?`);
  } else if (plan.kind === 'routine') {
    const tot = Math.round(plan.steps.length * plan.dwell_ms / 1000);
    speak(`Rutina de ${plan.steps.length} pasos, ${tot} segundos, en la salida ${p.label.replace('–', ' a ')}. ¿Confirmar?`, `Routine of ${plan.steps.length} steps, ${tot} seconds, on the ${p.label.replace('–', ' to ')} output. Confirm?`);
  }
}
function showConfirm(cmd, v, text, engine, photoUrl) {
  const box = $('#aiConfirm'), p = v.ok && v.plan.prof ? PROFILES[v.plan.prof] : (outputFor(cmd) || LAB.prof);
  LAB.lastConfirm = { cmd, v, text, engine, photoUrl };
  LAB.pending = v.ok && v.plan.kind !== 'answer' ? { cmd, plan: v.plan, text, engine } : null;
  let body = '';
  const sev = { ok: '✓', warn: '⚠', error: '✕' };
  const ans = cmd.answer ? `<div class="cf-ans">${escapeHtml(cmd.answer).replace(/\n/g, '<br>')}</div>` : '';
  const extra = (photoUrl ? `<img class="cf-photo" src="${photoUrl}" alt="">` : '')
    + (cmd.findings && cmd.findings.length ? `<ul class="cf-find">${cmd.findings.map(f => `<li class="s-${escapeHtml(f.severity)}"><i>${sev[f.severity] || '•'}</i>${escapeHtml(f.text)}</li>`).join('')}</ul>` : '')
    + (cmd.wiring && cmd.wiring.length ? `<table class="cf-wire"><thead><tr><th>${L('Señal', 'Signal')}</th><th>${L('Bornera del PLC', 'PLC terminal')}</th><th>${L('Nota', 'Note')}</th></tr></thead><tbody>${cmd.wiring.map(w => `<tr><td>${escapeHtml(w.signal)}</td><td><b>${escapeHtml(w.terminal)}</b></td><td>${escapeHtml(w.note || '')}</td></tr>`).join('')}</tbody></table>` : '');
  if (v.ok && v.plan.kind === 'answer') {
    body = ans + extra;
  } else if (v.ok && v.plan.kind === 'plc') {
    const e = PLC.map.find(x => x.key === v.plan.e), a = plcAddr(e.area, e.index);
    body = ans + `<div class="cf-big">${isCoil(e) ? (v.plan.raw ? 'ON' : 'OFF') : fmt(v.plan.eng, 2)}<small>${isCoil(e) ? '' : escapeHtml(e.unit)}</small></div>
      <div class="cf-grid"><span>PLC</span><b>${plcName(e)} · ${escapeHtml(e.name)}</b>
      <span>Modbus</span><b>${isCoil(e) ? `FC05 · ${a} ← ${v.plan.raw ? 'FF00' : '0000'}` : `FC06 · ${a} ← ${v.plan.raw}`}</b>
      <span>${L('Transporte', 'Transport')}</span><b>${plcTxName()}</b></div>`;
  } else if (v.ok && v.plan.kind === 'ntccal') {
    body = ans + ntcCalCardHtml(v.plan);
  } else if (v.ok && v.plan.kind === 'calchoice') {
    body = ans + calChoiceCardHtml(v.plan);
  } else if (v.ok && v.plan.kind === 'cal') {
    body = ans + calCardHtml(v.plan);
  } else if (v.ok && v.plan.kind === 'autocal') {
    body = ans + autoCalCardHtml(v.plan);
  } else if (!v.ok) {
    body = `<div class="cf-err"><b>${v.code}</b> ${escapeHtml(errMsg(v.code, v.d))}</div>`;
  } else if (v.plan.kind === 'set') {
    const mvAO3 = p.kind === 'mA' ? Math.round((v.plan.raw / 1000 - S.mod.c) / (S.mod.m || 1) * 1000) : null;
    body = `<div class="cf-big">${fmtEng(p, v.plan.raw)}<small>${fmt(v.plan.pct, 1)} %</small></div>
      <div class="cf-grid">
        <span>${L('Salida', 'Output')}</span><b>${p.label}${p.id !== LAB.prof.id ? ' · ' + L('cambia la salida activa', 'switches the active output') : ''}</b>
        <span>${L('Canal', 'Channel')}</span><b>AO${CH[p.ch].id}${p.kind === 'mA' ? ' → ' + L('transmisor 4-20 mA', '4-20 mA transmitter') : ' · ' + CH[p.ch].j}</b>
        <span>${L('Entero enviado', 'Integer sent')}</span><b>${p.kind === 'V' ? `S${CH[p.ch].id}=${v.plan.raw} mV` : `${v.plan.raw} µA → S3=${mvAO3} mV`}</b>
        ${v.plan.eng ? `<span>${L('Ingeniería', 'Engineering')}</span><b>${escapeHtml(v.plan.eng)}</b>` : ''}
      </div>`;
  } else {
    const s = v.plan.steps, tot = s.length * v.plan.dwell_ms / 1000;
    body = `<div class="cf-big">${s.length} ${L('pasos', 'steps')}<small>${fmt(tot, 1)} s${v.plan.loop ? ' · ' + L('bucle', 'loop') : ''}</small></div>
      <div class="cf-grid"><span>${L('Salida', 'Output')}</span><b>${p.label} · AO${CH[p.ch].id}</b>
      <span>${L('Recorrido', 'Path')}</span><b>${s.slice(0, 7).map(r => fmt(rawToEng(p, r), 2)).join(' → ')}${s.length > 7 ? ' …' : ''} ${unitOf(p)}</b></div>`;
  }
  const free = v.ok && v.plan.kind === 'ntccal';                     // ajuste de temperatura: no mueve salidas
  const can = v.ok && (LAB.state === 'IDLE' || free);
  const why = !v.ok || free ? '' : LAB.state === 'SAFE_STOP' ? errMsg('E_LATCHED') : LAB.state === 'RUNNING' ? errMsg('E_BUSY') : '';
  box.innerHTML = `<div class="cf-head"><span class="cf-tag ${v.ok ? 'ok' : 'bad'}">${v.ok ? L('VALIDADO', 'VALIDATED') : L('BLOQUEADO', 'BLOCKED')}</span>
      <span class="cf-src">${engine} · ${escapeHtml(cmd.intent)}</span></div>
    <div class="cf-q">“${escapeHtml(text)}”</div>
    ${cmd.rationale ? `<div class="cf-why">${escapeHtml(cmd.rationale)}</div>` : ''}
    ${v.ok ? '' : ans}${body}
    ${why ? `<div class="cf-note">${why}</div>` : ''}
    <div class="cf-act">
      ${v.ok && v.plan.kind !== 'answer' && v.plan.kind !== 'calchoice' ? `<button class="btn sm primary" id="cfOk" type="button" ${can ? '' : 'disabled'}>${v.plan.kind === 'routine' ? L('Confirmar y ejecutar rutina', 'Confirm and run routine') : v.plan.kind === 'plc' ? L('Confirmar y escribir en el PLC', 'Confirm and write to the PLC') : v.plan.kind === 'cal' ? L('Guardar calibración en la ESP32', 'Store calibration on the ESP32') : v.plan.kind === 'autocal' ? L('Iniciar calibración automática', 'Start automatic calibration') : v.plan.kind === 'ntccal' ? L('Guardar ajuste de temperatura', 'Store temperature offset') : L('Confirmar', 'Confirm')}</button>` : ''}
      ${v.ok && !free && LAB.state === 'SAFE_STOP' ? `<button class="btn sm" id="cfArm" type="button">${L('Rearmar', 'Rearm')}</button>` : ''}
      <button class="btn sm ghost" id="cfNo" type="button">${v.ok && v.plan.kind !== 'answer' ? L('Cancelar', 'Cancel') : L('Cerrar', 'Close')}</button>
    </div>`;
  box.hidden = false;
  const ok = $('#cfOk'); if (ok) ok.addEventListener('click', confirmPending);
  GCAL.choice = v.ok && v.plan.kind === 'calchoice' ? v.plan : null;
  if (GCAL.choice) { LAB.pending = null; box.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => calChoiceAct(b.dataset.act))); if (v.plan.manual) setTimeout(() => calChoiceAct('cal-man'), 0); }
  const ar = $('#cfArm'); if (ar) ar.addEventListener('click', () => { rearm(); showConfirm(cmd, v, text, engine); });
  $('#cfNo').addEventListener('click', () => {
    if (LAB.pending) audit('cancel', 'Comando cancelado por el usuario', 'Command cancelled by the user', { src: 'ui' });
    LAB.pending = null; box.hidden = true;
  });
}
function both(fn) { const keep = LANG; try { LANG = 'es'; const es = fn(); LANG = 'en'; return [es, fn()]; } finally { LANG = keep; } }
function escapeHtml(s) { const d = document.createElement('div'); d.textContent = s == null ? '' : String(s); return d.innerHTML; }
function confirmPending() {
  const pd = LAB.pending; if (!pd) return;
  if (pd.plan.kind === 'ntccal') { const v = validate(pd.cmd); LAB.pending = null; $('#aiConfirm').hidden = true; if (v.ok) applyNtcCal(v.plan); else toast(`${v.code}: ${errMsg(v.code, v.d)}`, 'bad', 4200); return; }
  if (LAB.state !== 'IDLE') { toast(LAB.state === 'RUNNING' ? errMsg('E_BUSY') : errMsg('E_LATCHED'), 'warn'); return; }
  if (!linkUp()) { toast(errMsg('E_NO_LINK'), 'warn'); return; }
  const v = validate(pd.cmd);                                       // se revalida al confirmar (el perfil o la calibración pudieron cambiar)
  if (!v.ok) { const m = errMsg(v.code, v.d), [mEs, mEn] = both(() => errMsg(v.code, v.d)); audit('block', mEs, mEn, { code: v.code, src: 'ui' }); toast(`${v.code}: ${m}`, 'bad', 4200); return; }
  LAB.pending = null; $('#aiConfirm').hidden = true;
  if (v.plan.kind === 'plc') { plcWrite(v.plan, 'ui'); speak('Confirmado', 'Confirmed'); return; }
  if (v.plan.kind === 'cal') { applyCal(v.plan); return; }
  if (v.plan.kind === 'autocal') { runAutoCal(v.plan); return; }
  if (v.plan.prof && !useOutput(v.plan.prof, 'ui')) return;
  if (v.plan.kind === 'set') {
    labWrite(v.plan.raw, PROFILES[v.plan.prof]);
    audit('exec', planText(v.plan, 'es'), planText(v.plan, 'en'), { src: 'ui', engine: pd.engine });
    toast(L('Ejecutado: ', 'Executed: ') + planText(v.plan, LANG), 'ok');
    speak('Confirmado', 'Confirmed');
  } else if (v.plan.kind === 'routine') startRoutine(v.plan, pd.engine);
}

/* ---------- rutinas programables ---------- */
const RT = { pattern: 'ramp_up', loop: false };
function fillRoutineDefaults() {
  const p = LAB.prof, u = unitOf(p);
  const d = p.kind === 'V' ? { v10: [3, 7, 0.5], v5: [1, 4, 0.5], v45: [0.5, 4.5, 0.5] }[p.id] : [4, 20, 2];
  $('#rtStart').value = d[0]; $('#rtEnd').value = d[1]; $('#rtStep').value = d[2];
  if (!$('#rtDwell').value) $('#rtDwell').value = 2;
  $$('.rt-u').forEach(e => { e.textContent = u; });
}
function routineCmd() {
  return { intent: 'run_routine', routine: { start: parseNum($('#rtStart').value), end: parseNum($('#rtEnd').value), step: parseNum($('#rtStep').value),
    dwell_s: parseNum($('#rtDwell').value), pattern: RT.pattern, loop: RT.loop, unit: unitOf(LAB.prof) }, rationale: '' };
}
function loadRoutineForm(cmd) {
  const r = cmd.routine || {};
  const set = (id, v) => { if (v != null && isFinite(v)) $(id).value = v; };
  set('#rtStart', r.start); set('#rtEnd', r.end); set('#rtStep', r.step); set('#rtDwell', r.dwell_s);
  if (r.pattern) RT.pattern = r.pattern; RT.loop = !!r.loop;
  renderRoutineControls(); previewRoutine();
}
function renderRoutineControls() {
  $$('#rtPattern button').forEach(b => b.classList.toggle('on', b.dataset.p === RT.pattern));
  $$('#rtLoop button').forEach(b => b.classList.toggle('on', (b.dataset.l === '1') === RT.loop));
  const five = RT.pattern === 'five_point';
  ['#rtStart', '#rtEnd', '#rtStep'].forEach(s => { $(s).disabled = five; });
}
function previewRoutine() {
  const v = validate(routineCmd()), err = $('#rtErr'), sum = $('#rtSummary');
  LAB.rtPlan = v.ok ? v.plan : null;
  if (!v.ok) { err.hidden = false; err.innerHTML = `<b>${v.code}</b> ${escapeHtml(errMsg(v.code, v.d))}`; sum.innerHTML = ''; drawMini(); }
  else {
    err.hidden = true;
    const p = LAB.prof, s = v.plan.steps, tot = s.length * v.plan.dwell_ms / 1000;
    sum.innerHTML = rtSummaryHtml(v.plan); bindRtChips();
    drawMini();
  }
  $('#rtRun').disabled = !v.ok || !!LAB.run;
  return v;
}
function startRoutine(plan, engine) {
  if (SHARE.guest) { if (shareSend({ t: 'routine', plan: { prof: plan.prof || LAB.prof.id, steps: plan.steps, dwell_ms: plan.dwell_ms, loop: !!plan.loop, pattern: plan.pattern } })) toast(L('Rutina enviada a la laptop', 'Routine sent to the laptop'), 'info'); return; }
  if (LAB.state !== 'IDLE') { toast(LAB.state === 'RUNNING' ? errMsg('E_BUSY') : errMsg('E_LATCHED'), 'warn'); return; }
  if (plan.prof && !useOutput(plan.prof, 'ui')) return;
  if (!linkUp()) { toast(errMsg('E_NO_LINK'), 'warn'); return; }
  LAB.run = { plan, i: 0, cycle: 1, paused: false, tNext: now() + plan.dwell_ms, t0: now(), remain: 0 };
  setLab('RUNNING', `rutina de ${plan.steps.length} pasos`, `routine of ${plan.steps.length} steps`);
  audit('routine', planText(plan, 'es'), planText(plan, 'en'), { src: engine ? 'ui' : 'ui', engine });
  labWrite(plan.steps[0]);
  speak('Rutina iniciada', 'Routine started');
  renderRoutineProgress();
}
function pauseRoutine() {
  if (SHARE.guest) { shareSend({ t: 'rtpause' }); return; }
  const r = LAB.run; if (!r) return;
  if (!r.paused) { r.paused = true; r.remain = Math.max(0, r.tNext - now()); audit('routine', 'Rutina en pausa', 'Routine paused', { src: 'ui' }); }
  else { r.paused = false; r.tNext = now() + r.remain; audit('routine', 'Rutina reanudada', 'Routine resumed', { src: 'ui' }); }
  renderRoutineProgress(); renderLab();
}
function routineTick() {
  if (SHARE.guest) return;                                       // la rutina la ejecuta la laptop; aquí solo se refleja
  const r = LAB.run; if (!r) return;
  if (!linkUp()) { labSafeStop('Enlace perdido durante la rutina', 'Link lost during the routine'); return; }
  if (!r.paused && now() >= r.tNext) {
    r.i++;
    if (r.i >= r.plan.steps.length) {
      if (r.plan.loop) { r.i = 0; r.cycle++; }
      else {
        LAB.run = null;
        audit('routine', 'Rutina completada', 'Routine completed', { src: 'sys' });
        setLab('IDLE', 'rutina completada', 'routine completed');
        toast(L('Rutina completada', 'Routine completed'), 'ok'); speak('Rutina completada', 'Routine completed');
        renderRoutineProgress(); previewRoutine();
        return;
      }
    }
    r.tNext = now() + r.plan.dwell_ms;
    labWrite(r.plan.steps[r.i]);
  }
  renderRoutineProgress();
}
function renderRoutineProgress() {
  const box = $('#rtProg'), r = LAB.run, p = LAB.prof;
  $('#rtPause').disabled = !r; $('#rtRun').disabled = !!r || !LAB.rtPlan;
  if (!r) { box.hidden = true; rtChips(); if (V3.ok && V3.setLab) V3.setLab({ text: '', n: 0 }); return; }
  box.hidden = false; rtChips();
  const n = r.plan.steps.length, left = r.paused ? r.remain : Math.max(0, r.tNext - now());
  const frac = (r.i + 1 - left / r.plan.dwell_ms) / n;
  box.querySelector('i').style.width = (clamp(frac, 0, 1) * 100).toFixed(1) + '%';
  const val = fmtEng(p, r.plan.steps[r.i]);
  $('#rtProgTxt').textContent = r.paused
    ? L(`En pausa · paso ${r.i + 1} de ${n} · ${val}`, `Paused · step ${r.i + 1} of ${n} · ${val}`)
    : L(`Paso ${r.i + 1} de ${n} · ${val} · siguiente salto en ${fmt(left / 1000, 1)} s${r.plan.loop ? ` · ciclo ${r.cycle}` : ''}`,
        `Step ${r.i + 1} of ${n} · ${val} · next step in ${fmt(left / 1000, 1)} s${r.plan.loop ? ` · cycle ${r.cycle}` : ''}`);
  $('#rtPause').textContent = r.paused ? L('Reanudar', 'Resume') : L('Pausar', 'Pause');
  if (V3.ok && V3.setLab) V3.setLab({ text: `${r.i + 1}/${n}`, val: fmt(rawToEng(p, r.plan.steps[r.i]), 2), unit: unitOf(p), n: frac, paused: r.paused });
}

/* ---------- gráfica en vivo (5 Hz, 60 s) ---------- */
function sampleLive() {
  const p = LAB.prof;
  LAB.hist.push({ t: now(), v: liveRaw(), tg: LAB.target, st: LAB.state });
  const cut = now() - 60000; while (LAB.hist.length && LAB.hist[0].t < cut) LAB.hist.shift();
  const v = liveRaw();
  $('#liveVal').textContent = fmt(rawToEng(p, v), 2);
  $('#liveUnit').textContent = unitOf(p);
  $('#livePct').textContent = fmt(clamp(pctOf(p, v), -50, 150), 0) + ' %';
}
function drawLive() {
  const cv = $('#liveChart'); if (!cv || !cv.clientWidth || document.hidden) return;
  vzHover(cv);
  const dpr = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  const cs = getComputedStyle(document.documentElement), col = n => cs.getPropertyValue(n).trim();
  const p = LAB.prof, pad = { l: 44, r: 10, t: 10, b: 22 }, W = w - pad.l - pad.r, H = h - pad.t - pad.b;
  const span = p.max - p.min, lo = p.kind === 'V' ? 0 : 0, hi = p.kind === 'V' ? Math.max(p.max, 1000) * 1.05 : 24000;
  const Y = v => pad.t + H * (1 - (v - lo) / (hi - lo)), tNow = now(), X = t => pad.l + W * (1 - (tNow - t) / 60000);
  // banda permitida del perfil
  g.fillStyle = 'rgba(63,185,80,.08)'; g.fillRect(pad.l, Y(p.max), W, Y(p.min) - Y(p.max));
  g.strokeStyle = 'rgba(63,185,80,.45)'; g.setLineDash([4, 4]); g.lineWidth = 1;
  [p.min, p.max].forEach(v => { g.beginPath(); g.moveTo(pad.l, Y(v)); g.lineTo(pad.l + W, Y(v)); g.stroke(); });
  g.setLineDash([]);
  // rejilla y ejes
  g.strokeStyle = col('--line') || '#262D36'; g.fillStyle = col('--muted') || '#8B949E'; g.font = '600 10px ' + (col('--mono') || 'monospace');
  const div = p.kind === 'V' ? (hi > 6000 ? 2000 : 1000) : 4000;
  for (let v = 0; v <= hi; v += div) { const y = Y(v); g.beginPath(); g.moveTo(pad.l, y); g.lineTo(pad.l + W, y); g.stroke(); g.textAlign = 'right'; g.fillText(fmt(v / 1000, 0) + (p.kind === 'V' ? ' V' : ' mA'), pad.l - 6, y + 3); }
  g.textAlign = 'center';
  for (let s = 0; s <= 60; s += 15) { const x = pad.l + W * (1 - s / 60); g.fillText(s ? `-${s} s` : L('ahora', 'now'), Math.min(x, pad.l + W - 16), h - 6); }
  const H2 = LAB.hist; if (H2.length < 2) return;
  // señal
  const blue = col('--blue') || '#0097E6';
  g.strokeStyle = blue; g.lineWidth = 2.2; g.shadowColor = blue; g.shadowBlur = 8; g.beginPath();
  H2.forEach((s, k) => { const x = X(s.t), y = Y(s.v); if (k) g.lineTo(x, y); else g.moveTo(x, y); });
  g.stroke(); g.shadowBlur = 0;
  const last = H2[H2.length - 1]; g.fillStyle = blue; g.beginPath(); g.arc(X(last.t), Y(last.v), 3.5, 0, Math.PI * 2); g.fill();
  // objetivo (escalones) en cobre punteado
  g.strokeStyle = col('--cu') || '#D47A46'; g.setLineDash([5, 4]); g.lineWidth = 1.5; g.beginPath(); let started = false;
  H2.forEach((s, k) => { if (s.tg == null) { started = false; return; } const x = X(s.t), y = Y(s.tg); if (!started) { g.moveTo(x, y); started = true; } else { g.lineTo(x, Y(H2[k - 1].tg == null ? s.tg : H2[k - 1].tg)); g.lineTo(x, y); } });
  g.stroke(); g.setLineDash([]);
  // marcas de SAFE_STOP
  g.fillStyle = 'rgba(248,81,73,.85)';
  H2.forEach((s, k) => { if (k && s.st === 'SAFE_STOP' && H2[k - 1].st !== 'SAFE_STOP') { const x = X(s.t); g.fillRect(x - 1, pad.t, 2, H); } });
  liveHover(cv, g, { pad, W, H, X, Y, H2, p, ink: Object.assign(vzInk(), { blue }) });
}

/* ---------- render del comandante ---------- */
function renderLab() {
  const st = LAB.state, p = LAB.prof;
  document.body.dataset.lab = st;
  $('#cards').dataset.latched = L('PARO TOTAL activo: todas las salidas en 0 V. No se mueven hasta que pulses Rearmar en el Comandante de seguridad.', 'TOTAL STOP latched: all outputs at 0 V. They will not move until you press Rearm in the Safety commander.');
  const box = $('#labState'); box.dataset.s = st;
  $('#labStateTxt').textContent = stTxt(st) + (LAB.run && LAB.run.paused ? ' · ' + L('EN PAUSA', 'PAUSED') : '');
  const MSG = {
    SAFE_STOP: [`Todas las salidas en 0 V. ${LAB.reason ? 'Motivo: ' + LAB.reason[0] + '. ' : ''}Pulsa Rearmar para continuar.`, `All outputs at 0 V. ${LAB.reason ? 'Reason: ' + LAB.reason[1] + '. ' : ''}Press Rearm to continue.`],
    IDLE: [`Listo: control manual, voz y rutinas activos. Cada comando de voz se confirma en pantalla. Salida activa: ${p.label}.`, `Ready: manual control, voice and routines active. Every voice command is confirmed on screen. Active output: ${p.label}.`],
    RUNNING: ['Rutina en curso. Reset = salidas al mínimo · PARO, Espacio o Esc = todo a 0 V.', 'Routine running. Reset = outputs to minimum · STOP, Space or Esc = everything to 0 V.'],
  };
  $('#labStateMsg').textContent = L(MSG[st][0], MSG[st][1]);
  $('#labRearm').hidden = st !== 'SAFE_STOP';
  $('#labReset').disabled = st === 'SAFE_STOP';
  $$('#labFlow span').forEach(s => s.classList.toggle('on', s.dataset.s === st));
  $$('#labProf button').forEach(b => { b.classList.toggle('on', b.dataset.p === p.id); b.disabled = st === 'RUNNING'; });
  const ci = CH[p.ch];
  $('#labProfInfo').textContent = L(`AO${ci.id} · ${p.kind === 'mA' ? 'transmisor 4-20 mA (desde AO3)' : ci.internal ? 'interna → transmisor 4-20 mA' : 'bornera ' + ci.j} · también se elige por voz${st === 'RUNNING' ? ' · bloqueada durante la rutina' : ''}`,
    `AO${ci.id} · ${p.kind === 'mA' ? '4-20 mA transmitter (from AO3)' : ci.internal ? 'internal → 4-20 mA transmitter' : 'terminal ' + ci.j} · can also be chosen by voice${st === 'RUNNING' ? ' · locked during the routine' : ''}`);
  const chip = $('#labChip'); chip.dataset.s = st; chip.querySelector('span').textContent = stTxt(st);
  $('#hudLab').dataset.s = st; $('#hudLabTxt').textContent = stTxt(st) + ' · ' + p.label;
  $('#rtUnitInfo').textContent = L(`Perfil ${p.label} · AO${CH[p.ch].id}`, `Profile ${p.label} · AO${CH[p.ch].id}`);
  $('#liveSub').textContent = `${p.label} · AO${CH[p.ch].id} · ${S.mode === 'demo' ? L('ESP32 virtual 5 Hz', 'virtual ESP32 5 Hz') : L('estimada', 'estimated')}`;
  $('#aiEngine').textContent = (() => { const c = aiCfg(); return c.provider !== 'local' && !aiReady(c) ? L('Local (falta configurar ', 'Local (finish setting up ') + AI_NAME[c.provider] + ')' : aiLabel(c); })();
  $('#aiTts').classList.toggle('on', LAB.tts); $('#aiTts').setAttribute('aria-pressed', LAB.tts ? 'true' : 'false');
  if (V3.ok && V3.setLab) V3.setLab({ state: st, block: p.block });
  if (LAB.pending && !$('#aiConfirm').hidden) {                    // refresca el estado de la tarjeta de confirmación
    const ok = $('#cfOk'); if (ok) ok.disabled = st !== 'IDLE';
  }
  renderRoutineProgress();
}
function buildLab() {
  $('#labProf').innerHTML = Object.values(PROFILES).map(p => `<button type="button" data-p="${p.id}">${p.label}</button>`).join('');
  $$('#labProf button').forEach(b => b.addEventListener('click', () => setProfile(b.dataset.p)));
  $('#labRearm').addEventListener('click', rearm);
  $('#labReset').addEventListener('click', () => labReset('ui'));
  $('#labChip').addEventListener('click', () => $('#labCard').scrollIntoView({ behavior: 'smooth', block: 'start' }));
  $('#aiMic').addEventListener('click', micToggle);
  $('#aiCam').addEventListener('click', () => $('#aiCamIn').click());
  $('#aiCamIn').addEventListener('change', async ev => {
    const f = ev.target.files[0]; ev.target.value = ''; if (!f) return;
    try { LAB.photo = await readPhoto(f); renderPhoto(); $('#aiText').focus(); }
    catch (e) { toast(L('No se pudo leer la foto', 'Could not read the photo'), 'bad'); }
  });
  if (!SR) { $('#aiMic').classList.add('na'); $('#aiMic').title = L('Reconocimiento de voz no disponible en este navegador', 'Speech recognition not available in this browser'); }
  $('#aiSend').addEventListener('click', () => submitCommand($('#aiText').value, 'text'));
  $('#aiText').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submitCommand($('#aiText').value, 'text'); } });
  $('#aiTts').addEventListener('click', () => { LAB.tts = !LAB.tts; store.set('tts', LAB.tts); if (!LAB.tts && 'speechSynthesis' in window) speechSynthesis.cancel(); renderLab(); });
  $$('#aiPresets .chip').forEach(b => b.addEventListener('click', () => {
    const P = { 1: ['Simula 3.5 bar en un sensor de 0 a 10 bar', 'Simulate 3.5 bar on a 0 to 10 bar sensor'],
      2: ['Haz una rutina de 3 a 7 volts con saltos de 0.5 volts cada 2 segundos en la salida de 0 a 10 V', 'Run a step routine from 3 to 7 volts in 0.5 V steps every 2 seconds on the 0 to 10 V output'],
      3: ['Pon 9 volts en la salida de 0 a 5 V', 'Set 9 volts on the 0 to 5 V output'] }[b.dataset.p];
    const t = L(P[0], P[1]); $('#aiText').value = t; submitCommand(t, 'preset');
  }));
  $$('#rtPattern button').forEach(b => b.addEventListener('click', () => { RT.pattern = b.dataset.p; renderRoutineControls(); previewRoutine(); }));
  $$('#rtLoop button').forEach(b => b.addEventListener('click', () => { RT.loop = b.dataset.l === '1'; renderRoutineControls(); previewRoutine(); }));
  ['#rtStart', '#rtEnd', '#rtStep', '#rtDwell'].forEach(s => $(s).addEventListener('input', previewRoutine));
  $('#rtRun').addEventListener('click', () => { const v = previewRoutine(); if (v.ok) startRoutine(v.plan); else toast(`${v.code}: ${errMsg(v.code, v.d)}`, 'bad'); });
  $('#rtPause').addEventListener('click', pauseRoutine);
  $('#rtStop').addEventListener('click', () => labReset('ui'));
  $('#auditCsv').addEventListener('click', exportAudit);
  $('#auditClear').addEventListener('click', () => { if (!LAB.audit.length || !confirm(L('¿Borrar la bitácora?', 'Clear the audit log?'))) return; LAB.audit = []; store.set('audit', []); renderAudit(); });
  // motor de IA (local, OpenRouter, Ollama o Gemini); las keys se guardan solo en este navegador
  $('#btnKey').addEventListener('click', openAIDialog);
  $('#aiEngine').addEventListener('click', () => { if (!SHARE.guest) openAIDialog(); });
  // atajos físicos de seguridad: Escape siempre; Espacio fuera de campos de texto
  document.addEventListener('keydown', e => {
    const tg = e.target, typing = tg && (tg.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName));
    if (e.key === 'Escape' || (e.code === 'Space' && !typing && !e.repeat)) {
      e.preventDefault();
      const d = document.querySelector('dialog[open]'); if (d) d.close();
      estop();
    }
  }, true);
  fillRoutineDefaults(); renderRoutineControls(); previewRoutine(); renderAudit(); renderLab();
  setInterval(() => { sampleLive(); }, 200);
  setInterval(routineTick, 100);
  (function anim() { drawLive(); drawMini(); setTimeout(() => requestAnimationFrame(anim), 90); })();
  window.addEventListener('resize', () => previewRoutine());
}
