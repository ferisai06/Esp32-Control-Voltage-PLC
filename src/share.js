/* =====================================================================
   Sesión compartida: la laptop (anfitrión, con la ESP32 y el PLC) y hasta 5 dispositivos más
   ---------------------------------------------------------------------
   · Conexión directa entre navegadores (WebRTC, cifrada) con PeerJS. El servidor público de PeerJS
     solo presenta a los dispositivos; los datos no pasan por él. La librería se carga solo al usarla.
   · El anfitrión manda 2 veces por segundo el estado (latch, salida activa, lecturas del PLC) y la
     tarjeta de confirmación cuando cambia. Los invitados no tienen acceso directo al hardware:
     sus comandos, fotos y escrituras se ejecutan en la laptop con el mismo validador y la misma
     confirmación. PARO TOTAL funciona desde cualquier dispositivo; Rearmar solo en la laptop.
   ===================================================================== */
const SHARE_MAX = 5;                                               // invitados (6 dispositivos en total)
const SHARE_LIBS = {
  peer: 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js',
  qr: 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js',
};
const SHARE = { role: null, guest: false, peer: null, conn: null, guests: new Map(), hostId: null, timer: null, last: 0, sig: '', card: '', n: 1, ended: false, retry: null, pend: 0 };
const shareQS = new URLSearchParams(location.search);
function shareLoad(src) {
  return new Promise((res, rej) => {
    if (document.querySelector(`script[data-src="${src}"]`)) return res();
    const s = document.createElement('script'), to = setTimeout(() => rej(new Error(L('tiempo de espera al cargar la librería', 'timed out loading the library'))), 15000);
    s.src = src; s.async = true; s.dataset.src = src;
    s.onload = () => { clearTimeout(to); res(); };
    s.onerror = () => { clearTimeout(to); s.remove(); rej(new Error(L('no se pudo descargar la librería (¿sin internet?)', 'could not download the library (no internet?)'))); };
    document.head.appendChild(s);
  });
}
// ?peer=host:puerto usa un servidor PeerJS propio (pruebas o red sin internet)
function sharePeerOpts() {
  const pv = shareQS.get('peer');
  if (!pv) return { debug: 0 };
  const [host, port] = pv.split(':');
  return { host, port: +port || 9000, path: '/', secure: false, debug: 0 };
}
const shareRid = n => { const a = 'abcdefghijkmnpqrstuvwxyz23456789', r = crypto.getRandomValues(new Uint8Array(n)); return [...r].map(x => a[x % a.length]).join(''); };
function shareDevice() {
  const u = navigator.userAgent;
  const k = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? (/Mobile/.test(u) ? 'Android' : L('Tablet Android', 'Android tablet')) : /Mac/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows' : L('Dispositivo', 'Device');
  return `${k} · ${shareRid(3).toUpperCase()}`;
}
function shareLink() {
  const u = new URL(location.href); u.search = ''; u.hash = '';
  u.searchParams.set('s', SHARE.hostId);
  if (shareQS.get('peer')) u.searchParams.set('peer', shareQS.get('peer'));
  return u.toString();
}
// HTML que llega del anfitrión: se quitan scripts y atributos de eventos antes de mostrarlo
function shareClean(html) {
  const t = document.createElement('template'); t.innerHTML = String(html || '');
  t.content.querySelectorAll('script,iframe,object,embed,link,style,meta,base,form').forEach(n => n.remove());
  t.content.querySelectorAll('*').forEach(n => [...n.attributes].forEach(a => {
    if (/^on/i.test(a.name) || (/^(href|src|xlink:href|action)$/i.test(a.name) && /^\s*javascript:/i.test(a.value))) n.removeAttribute(a.name);
  }));
  return t.innerHTML;
}

/* ---------------------------------------------------------------- anfitrión (laptop) */
async function shareStart() {
  if (SHARE.role) return;
  SHARE.role = 'starting'; renderShareDlg();
  try { await shareLoad(SHARE_LIBS.peer); }
  catch (e) { SHARE.role = null; toast(L('Sesión compartida: ', 'Shared session: ') + e.message, 'bad', 5000); renderShareDlg(); return; }
  SHARE.hostId = sessionStorage.getItem('plcsl_share') || 'plcsl-' + shareRid(12);
  sessionStorage.setItem('plcsl_share', SHARE.hostId);
  const peer = SHARE.peer = new Peer(SHARE.hostId, sharePeerOpts());
  peer.on('open', () => {
    SHARE.role = 'host'; SHARE.sig = ''; SHARE.card = '';
    clearInterval(SHARE.timer); SHARE.timer = setInterval(shareBroadcast, 500);
    audit('state', 'Sesión compartida iniciada', 'Shared session started', { src: 'ui' });
    toast(L('Sesión compartida activa: escanea el código con el celular.', 'Shared session active: scan the code with the phone.'), 'ok');
    renderShareDlg(); renderShareBtn();
  });
  peer.on('connection', shareAccept);
  peer.on('disconnected', () => { if (SHARE.role === 'host') setTimeout(() => { try { peer.reconnect(); } catch (e) {} }, 1500); });
  peer.on('error', err => {
    if (err.type === 'unavailable-id') { sessionStorage.removeItem('plcsl_share'); shareStop(true); shareStart(); return; }
    if (err.type === 'peer-unavailable') return;
    toast(L('Sesión compartida: ', 'Shared session: ') + (err.message || err.type), 'bad', 5000);
    if (SHARE.role === 'starting') { shareStop(true); }
  });
}
function shareStop(quiet) {
  SHARE.guests.forEach(g => { try { g.conn.send({ t: 'bye' }); } catch (e) {} });
  setTimeout(() => {
    SHARE.guests.forEach(g => { try { g.conn.close(); } catch (e) {} });
    SHARE.guests.clear();
    try { SHARE.peer && SHARE.peer.destroy(); } catch (e) {}
    SHARE.peer = null;
  }, 150);
  clearInterval(SHARE.timer); SHARE.timer = null;
  const was = SHARE.role === 'host'; SHARE.role = null;
  if (was && !quiet) audit('state', 'Sesión compartida terminada', 'Shared session ended', { src: 'ui' });
  renderShareDlg(); renderShareBtn();
}
function shareAccept(conn) {
  conn.on('open', () => {
    if (SHARE.guests.size >= SHARE_MAX) { try { conn.send({ t: 'full', max: SHARE_MAX }); } catch (e) {} setTimeout(() => conn.close(), 400); return; }
    const g = { conn, id: conn.peer, name: L('Dispositivo', 'Device'), since: Date.now(), seen: Date.now() };
    SHARE.guests.set(conn.peer, g);
    conn.send({ t: 'welcome', max: SHARE_MAX });
    conn.send({ t: 'map', map: PLC.map });
    conn.send({ t: 'sync', lines: shareGenLines() });
    const box = $('#aiConfirm'); conn.send({ t: 'card', html: box.hidden ? '' : box.innerHTML, hidden: box.hidden });
    shareBroadcast(); renderShareDlg(); renderShareBtn();
  });
  conn.on('data', d => { shareHostMsg(SHARE.guests.get(conn.peer), d).catch(e => console.error(e)); });
  conn.on('close', () => shareDrop(conn.peer));
  conn.on('error', () => shareDrop(conn.peer));
}
function shareDrop(id, why) {
  const g = SHARE.guests.get(id); if (!g) return;
  SHARE.guests.delete(id);
  try { g.conn.close(); } catch (e) {}
  audit('state', `${g.name} salió de la sesión compartida${why ? ' (' + why + ')' : ''}`, `${g.name} left the shared session${why ? ' (' + why + ')' : ''}`, { src: 'remote' });
  renderShareDlg(); renderShareBtn();
}
function shareState() {
  const vals = {};
  Object.entries(PLC.vals).forEach(([k, v]) => { vals[k] = [v.raw, isFinite(v.eng) ? +(+v.eng).toFixed(4) : null]; });
  return {
    t: 'state', n: SHARE.guests.size + 1, eng: aiLabel(aiCfg()),
    lab: { st: LAB.state, prof: LAB.prof.id, reason: LAB.reason, run: !!LAB.run || !!ACAL.run },
    rt: LAB.run ? { steps: LAB.run.plan.steps, dwell: LAB.run.plan.dwell_ms, loop: !!LAB.run.plan.loop, prof: LAB.run.plan.prof || LAB.prof.id, i: LAB.run.i, paused: LAB.run.paused, cycle: LAB.run.cycle, left: LAB.run.paused ? LAB.run.remain : Math.max(0, LAB.run.tNext - now()) } : null,
    link: S.mode,
    plc: { st: PLC.st, tx: PLC.cfg.transport, err: PLC.err, ok: PLC.ok, vals, edges: PLC.edges, g: plcGenSnap() },
  };
}
function shareBroadcast() {
  if (SHARE.role !== 'host' || !SHARE.guests.size) return;
  const all = m => SHARE.guests.forEach(g => { if (g.conn.open) { try { g.conn.send(m); } catch (e) {} } });
  const sig = JSON.stringify(PLC.map);
  if (sig !== SHARE.sig) { SHARE.sig = sig; all({ t: 'map', map: PLC.map }); }
  const box = $('#aiConfirm'), card = box.hidden ? '' : box.innerHTML;
  if (card !== SHARE.card) { SHARE.card = card; all({ t: 'card', html: card, hidden: box.hidden }); }
  all(shareState());
  const now = Date.now();
  SHARE.guests.forEach(g => { if (now - g.seen > 20000) shareDrop(g.id, L('sin respuesta', 'not responding')); });
  if ($('#shareDlg') && $('#shareDlg').open) renderShareList();
}
async function shareHostMsg(g, d) {
  if (!g || !d || typeof d !== 'object') return;
  g.seen = Date.now();
  const reply = m => { try { g.conn.send(m); } catch (e) {} };
  const who = g.name;
  if (d.t === 'ping') { reply({ t: 'pong', ts: d.ts }); return; }
  if (d.t === 'hello') {
    g.name = String(d.name || '').replace(/[<>]/g, '').slice(0, 40) || g.name;
    audit('state', `${g.name} se unió a la sesión compartida`, `${g.name} joined the shared session`, { src: 'remote' });
    toast(L(`${g.name} se unió a la sesión`, `${g.name} joined the session`), 'info');
    renderShareDlg(); return;
  }
  if (d.t === 'stop') {                                           // siempre se acepta: lleva a un estado más seguro
    estopFrom(who); return;
  }
  if (d.t === 'reset') { labReset('remote'); return; }
  if (d.t === 'tx') { shareHostTx(g, d.l, reply); return; }
  if (d.t === 'rearm') {
    if (LAB.state === 'SAFE_STOP') { rearm(); if (LAB.state === 'IDLE') { audit('state', `Rearmado desde ${who}`, `Rearmed from ${who}`, { src: 'remote' }); toast(L(`Rearmado desde ${who}`, `Rearmed from ${who}`), 'info'); } }
    return;
  }
  if (d.t === 'prof') { if (PROFILES[d.id]) { if (LAB.run) reply({ t: 'toast', text: errMsg('E_BUSY'), kind: 'warn' }); else setProfile(d.id); } return; }
  if (d.t === 'rtpause') { pauseRoutine(); return; }
  if (d.t === 'routine') {
    const v = shareRoutineCheck(d.plan);
    if (!v.ok) { reply({ t: 'toast', text: `${v.code}: ${errMsg(v.code, v.d)}`, kind: 'bad' }); return; }
    if (LAB.state !== 'IDLE') { reply({ t: 'toast', text: LAB.state === 'RUNNING' ? errMsg('E_BUSY') : errMsg('E_LATCHED'), kind: 'warn' }); return; }
    audit('routine', `Rutina pedida desde ${who}`, `Routine requested from ${who}`, { src: 'remote' });
    startRoutine(v.plan, 'remote'); return;
  }
  if (d.t === 'acalstop') { if (ACAL.run) ACAL.run.stop = true; return; }
  if (d.t === 'act') {
    const a = String(d.act || '');
    if (a === 'cal-plc' || a === 'cal-man') calChoiceAct(a);
    else if (a === 'gcal-x') guidedCancel(L(`cancelada desde ${who}`, `cancelled from ${who}`));
    SHARE.card = null; shareBroadcast(); return;
  }
  if (d.t === 'cancel') {
    if (LAB.pending) { LAB.pending = null; $('#aiConfirm').hidden = true; audit('cancel', `Comando cancelado desde ${who}`, `Command cancelled from ${who}`, { src: 'remote' }); }
    else $('#aiConfirm').hidden = true;
    return;
  }
  if (d.t === 'confirm') {
    if (!LAB.pending) { reply({ t: 'toast', text: L('No hay nada pendiente de confirmar.', 'Nothing pending confirmation.'), kind: 'warn' }); return; }
    audit('ok', `Confirmado desde ${who}`, `Confirmed from ${who}`, { src: 'remote' });
    confirmPending(); return;
  }
  if (d.t === 'plcw') {
    const e = PLC.map.find(x => x.key === d.key); if (!e) return;
    const v = validatePlc({ area: e.area, index: e.index, value: d.value });
    if (!v.ok) { reply({ t: 'toast', text: `${v.code}: ${errMsg(v.code, v.d)}`, kind: 'bad' }); return; }
    const ok = await plcWrite(v.plan, 'remote');
    reply({ t: 'toast', text: ok ? L('Escrito en el PLC: ', 'Written to the PLC: ') + plcName(e) : L('No se pudo escribir en el PLC.', 'Could not write to the PLC.'), kind: ok ? 'ok' : 'bad' });
    return;
  }
  if (d.t === 'cmd' || d.t === 'photo') {
    if (busy) { reply({ t: 'toast', text: L('La laptop está procesando otro comando; intenta en un momento.', 'The laptop is processing another command; try again in a moment.'), kind: 'warn' }); return; }
    const text = String(d.text || '').slice(0, 500), keep = LAB.photo;
    SHARE.say = null; SHARE.capture = true;
    try {
      if (d.t === 'photo') {
        if (typeof d.data !== 'string' || d.data.length > 6e6) { reply({ t: 'toast', text: L('Foto no válida o demasiado grande.', 'Invalid or too large photo.'), kind: 'bad' }); return; }
        LAB.photo = { mime: 'image/jpeg', data: d.data, url: 'data:image/jpeg;base64,' + d.data, w: d.w, h: d.h };
        await inspectPhoto(text, 'remote');
      } else {
        LAB.photo = null;
        await submitCommand(text, 'remote');
      }
    } finally { LAB.photo = keep; renderPhoto(); SHARE.capture = false; }
    SHARE.card = null; shareBroadcast();                          // la tarjeta nueva llega a todos
    reply({ t: 'result', live: $('#aiLive').textContent, say: SHARE.say });
  }
}
// PARO desde un invitado
function estopFrom(who) {
  labSafeStop(`PARO TOTAL desde ${who}`, `TOTAL STOP from ${who}`, 'remote');
  toast(L(`PARO TOTAL desde ${who}`, `TOTAL STOP from ${who}`), 'warn', 4000);
}

/* ---------------------------------------------------------------- invitado (celular, tablet u otra laptop) */
async function shareJoin(hostId) {
  SHARE.role = 'guest'; SHARE.guest = true; SHARE.hostId = hostId;
  document.body.classList.add('guest');
  PLC.cfg = Object.assign({}, PLC.cfg, { transport: 'remote' });      // solo en memoria: no se guarda
  PLC.st = 'off'; renderPlc(); renderGuestBar('connecting');
  try { await shareLoad(SHARE_LIBS.peer); }
  catch (e) { renderGuestBar('error', e.message); return; }
  const peer = SHARE.peer = new Peer(undefined, sharePeerOpts());
  peer.on('open', shareConnect);
  peer.on('disconnected', () => { if (!SHARE.ended) setTimeout(() => { try { peer.reconnect(); } catch (e) {} }, 1500); });
  peer.on('error', err => {
    if (err.type === 'peer-unavailable') { renderGuestBar('nohost'); shareRetry(); return; }
    renderGuestBar('error', err.message || err.type);
  });
  setInterval(() => {                                               // latido: el anfitrión descarta a quien no responde
    if (SHARE.conn && SHARE.conn.open) { try { SHARE.conn.send({ t: 'ping', ts: Date.now() }); } catch (e) {} }
    if (SHARE.last && Date.now() - SHARE.last > 6000 && !SHARE.ended) renderGuestBar('stale');
  }, 3000);
  window.addEventListener('pagehide', () => { try { SHARE.conn && SHARE.conn.close(); SHARE.peer && SHARE.peer.destroy(); } catch (e) {} });
}
function shareConnect() {
  if (SHARE.ended || !SHARE.peer || SHARE.peer.destroyed) return;
  clearTimeout(SHARE.retry);
  const conn = SHARE.conn = SHARE.peer.connect(SHARE.hostId, { reliable: true });
  conn.on('open', () => { conn.send({ t: 'hello', name: shareDevice() }); shareRemote(true); renderGuestBar('connected'); });
  conn.on('data', shareGuestMsg);
  conn.on('close', () => { shareRemote(false); if (!SHARE.ended) { renderGuestBar('lost'); shareRetry(); } });
  conn.on('error', () => { if (!SHARE.ended) shareRetry(); });
}
// líneas de estado del generador (las mismas que respondería la ESP32 a GET)
function shareGenLines() {
  const o = [];
  S.ch.forEach((c, i) => o.push(`V${i + 1}=${Math.round(c.sp * 1000)}${c.raw ? 'r' : ''}`, `E${i + 1}=${c.en ? 1 : 0}`, `C${i + 1}=${(+c.a).toFixed(5)},${(+c.b).toFixed(4)}`, `X${i + 1}=${(+c.vmax).toFixed(3)}`));
  o.push(`K=${(+S.mod.m).toFixed(5)},${(+S.mod.c).toFixed(4)}`, `M=${S.discMode}`, `D=${S.delay}`);
  return o;
}
// anfitrión: las respuestas de la ESP32 sobre el generador se retransmiten a los invitados
const SHARE_RELAY = /^(V[1-3]=|E[1-3]=|C[1-3]=|X[1-3]=|K=|M=|D=)/;
function shareRelay(l) {
  if (!SHARE.guests.size || !SHARE_RELAY.test(l)) return;
  SHARE.guests.forEach(g => { if (g.conn.open) { try { g.conn.send({ t: 'rx', l }); } catch (e) {} } });
}
// invitado: aplica una respuesta retransmitida como si viniera de su propia ESP32 (sin efectos de seguridad locales)
function shareRx(l) { if (SHARE_RELAY.test(String(l))) handleLine(String(l)); }
// invitado: los controles del generador mandan sus órdenes a la laptop
function shareTx(cmd) {
  if (!SHARE.guest) return;
  log('tx', cmd + ' → laptop');
  shareSend({ t: 'tx', l: cmd });
}
// anfitrión: valida y ejecuta una orden del generador pedida desde un invitado
function shareHostTx(g, l, reply) {
  const line = String(l || '').trim().toUpperCase(), resync = () => reply({ t: 'sync', lines: shareGenLines() });
  if (line === 'STOP') { estopFrom(g.name); return; }
  if (line === 'GET') { resync(); return; }
  const m = /^([SRE])([1-3])=(-?\d+)$/.exec(line);
  const no = msg => { reply({ t: 'toast', text: msg, kind: 'warn' }); resync(); };
  if (!m) { no(L('Esa orden solo se puede dar desde la laptop.', 'That command can only be given on the laptop.')); return; }
  if (!canSend()) { no(LAB.state === 'SAFE_STOP' ? errMsg('E_LATCHED') : errMsg('E_NO_LINK')); return; }
  const k = m[1], i = +m[2] - 1, val = +m[3], c = S.ch[i], d = CH[i];
  if ((LAB.run && i === (PROFILES[LAB.run.plan.prof] || LAB.prof).ch) || ACAL.run || GCAL.run) { no(errMsg('E_BUSY')); return; }
  if (k === 'E' && val !== 0 && val !== 1) { no('E: 0/1'); return; }
  if (k === 'S' && (val < Math.round(d.min * 1000) || val > Math.round(d.max * 1000))) { no(errMsg('E_OUT_OF_RANGE', { prof: 'AO' + d.id, what: fmt(val / 1000, 2) + ' V', lim: `${d.min} – ${d.max} V` })); return; }
  if (k === 'R' && (val < 0 || val > Math.round(c.vmax * 1000) + 1)) { no(errMsg('E_HW_LIMIT', { lim: `0 – ${fmt(c.vmax, 2)} V` })); return; }
  // se refleja también en la laptop (y, por la respuesta de la ESP32, en todos los demás)
  if (k === 'E') c.en = val === 1;
  else { c.sp = val / 1000; c.raw = k === 'R'; if (k === 'S') c.lastValid = c.sp; c.touched = 0; }
  renderCh(i);
  send(line, (k === 'E' ? 'E' : 'V') + d.id);
}
// anfitrión: revisa una rutina armada en un invitado antes de ejecutarla
function shareRoutineCheck(pl) {
  const p = pl && PROFILES[pl.prof];
  if (!p || !Array.isArray(pl.steps) || !pl.steps.length || pl.steps.length > 400) return { ok: false, code: 'E_TOO_MANY_STEPS', d: { n: pl && pl.steps ? pl.steps.length : 0 } };
  if (!(pl.dwell_ms >= 200 && pl.dwell_ms <= 3600000)) return { ok: false, code: 'E_INVALID_DWELL' };
  const bad = pl.steps.find(r => !Number.isFinite(r) || r < p.min || r > p.max);
  if (bad !== undefined) return { ok: false, code: 'E_OUT_OF_RANGE', d: { prof: p.label, what: fmtEng(p, bad), lim: `${fmtEng(p, p.min)} – ${fmtEng(p, p.max)}` } };
  return { ok: true, plan: { kind: 'routine', prof: p.id, steps: pl.steps.map(Math.round), dwell_ms: Math.round(pl.dwell_ms), loop: !!pl.loop, pattern: pl.pattern } };
}
// invitado: con conexión, los controles del generador quedan activos y van a la laptop; sin conexión, bloqueados
function shareRemote(on) {
  S.mode = on ? 'remote' : 'idle';
  document.body.dataset.mode = S.mode;
  const hd = $('#hudDev'); if (hd) hd.textContent = on ? L('Sesión compartida', 'Shared session') : L('Sin enlace', 'No link');
  renderAll();
}
function shareRetry() { clearTimeout(SHARE.retry); if (!SHARE.ended) SHARE.retry = setTimeout(shareConnect, 3000); }
function shareSend(m) {
  if (!SHARE.conn || !SHARE.conn.open) { toast(L('Sin conexión con la laptop.', 'No connection with the laptop.'), 'warn'); return false; }
  try { SHARE.conn.send(m); return true; } catch (e) { toast(L('No se pudo enviar a la laptop.', 'Could not send to the laptop.'), 'bad'); return false; }
}
function shareGuestMsg(d) {
  if (!d || typeof d !== 'object') return;
  SHARE.last = Date.now();
  if (d.t === 'full') { SHARE.ended = true; shareRemote(false); renderGuestBar('full'); return; }
  if (d.t === 'bye') { SHARE.ended = true; shareRemote(false); renderGuestBar('ended'); PLC.st = 'off'; renderPlc(); return; }
  if (d.t === 'welcome') return;
  if (d.t === 'toast') { toast(String(d.text || ''), ['ok', 'bad', 'warn', 'info'].includes(d.kind) ? d.kind : 'info', 4200); return; }
  if (d.t === 'result') { setLive(String(d.live || ''), 'ok'); if (Array.isArray(d.say)) speak(String(d.say[0] || ''), String(d.say[1] || '')); return; }
  if (d.t === 'map' && Array.isArray(d.map)) { PLC.map = d.map; renderPlc(); return; }
  if (d.t === 'rx') { shareRx(d.l); return; }
  if (d.t === 'sync' && Array.isArray(d.lines)) { S.ch.forEach(c => { c.touched = 0; }); d.lines.forEach(shareRx); renderAll(); return; }
  if (d.t === 'card') { shareShowCard(d); return; }
  if (d.t === 'state') {
    const l = d.lab || {}, prev = LAB.state + LAB.prof.id;
    if (STATES.includes(l.st)) { LAB.state = l.st; LAB.reason = l.reason || null; }
    if (PROFILES[l.prof] && LAB.prof.id !== l.prof) { LAB.prof = PROFILES[l.prof]; fillRoutineDefaults(); previewRoutine(); }   // como en la laptop: la rutina toma los valores de esa salida
    if (prev !== LAB.state + LAB.prof.id) renderLab();
    const rt = d.rt;                                                // la rutina corre en la laptop; aquí se refleja el avance
    LAB.run = rt ? { plan: { kind: 'routine', steps: rt.steps, dwell_ms: rt.dwell, loop: rt.loop, prof: rt.prof }, i: rt.i, paused: rt.paused, cycle: rt.cycle, remain: rt.left, tNext: performance.now() + rt.left, mirror: true } : null;
    renderRoutineProgress();
    const p = d.plc || {}, vals = {}, snap = {}, now = Date.now();
    Object.entries(p.vals || {}).forEach(([k, v]) => { vals[k] = { raw: v[0], eng: v[1] == null ? NaN : v[1], t: now }; snap[k] = vals[k].eng; });
    const was = PLC.st;
    PLC.st = ['on', 'error', 'off', 'connecting'].includes(p.st) ? p.st : 'off';
    PLC.err = p.err || ''; PLC.ok = p.ok || 0; PLC.lastOk = now; PLC.vals = vals; PLC.edges = p.edges || {}; SHARE.tx = p.tx;
    if (PLC.st === 'on' || PLC.st === 'error') {
      PLC.hist.push({ t: performance.now(), v: snap, g: p.g || {} });
      const cut = performance.now() - 300000; while (PLC.hist.length && PLC.hist[0].t < cut) PLC.hist.shift();
    }
    if (was !== PLC.st) renderPlc(); else renderPlcVals();
    SHARE.n = d.n || 1; SHARE.link = d.link;
    const eg = $('#aiEngine'), et = L('En la laptop · ', 'On the laptop · ') + String(d.eng || '');
    if (eg && eg.textContent !== et) { eg.textContent = et; eg.title = L('Los comandos y fotos se interpretan con el motor de IA de la laptop.', 'Commands and photos are interpreted with the laptop AI engine.'); }
    renderGuestBar('connected');
  }
}
function shareShowCard(d) {
  const box = $('#aiConfirm');
  if (d.hidden || !d.html) { box.hidden = true; box.innerHTML = ''; return; }
  box.innerHTML = shareClean(d.html); box.hidden = false;
  const ok = $('#cfOk'), no = $('#cfNo'), arm = $('#cfArm'), st = $('#acalStop');
  if (arm) arm.remove();                                            // rearmar solo en la laptop
  if (ok) ok.addEventListener('click', () => { if (shareSend({ t: 'confirm' })) { ok.disabled = true; ok.textContent = L('Enviado…', 'Sent…'); } });
  if (no) no.addEventListener('click', () => { shareSend({ t: 'cancel' }); box.hidden = true; });
  if (st) st.addEventListener('click', () => shareSend({ t: 'acalstop' }));
  box.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => shareSend({ t: 'act', act: b.dataset.act })));
  const gi = $('#gcalIn'), gb = box.querySelector('[data-act="gcal-ok"]');
  if (gi && gb) { const go = () => { shareSend({ t: 'cmd', text: gi.value }); gi.value = ''; }; gb.addEventListener('click', go, true); gi.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); go(); } }); }
}
// comandos y fotos del invitado → laptop
function shareGuestCmd(text) {
  if (LAB.photo) {
    const ph = LAB.photo;
    if (shareSend({ t: 'photo', data: ph.data, w: ph.w, h: ph.h, text })) {
      setLive(L('Foto enviada a la laptop; Gemini la está revisando…', 'Photo sent to the laptop; Gemini is reviewing it…'), 'live');
      LAB.photo = null; renderPhoto(); $('#aiText').value = '';
    }
    return;
  }
  if (!text) return;
  if (shareSend({ t: 'cmd', text })) { setLive(L('Enviado a la laptop…', 'Sent to the laptop…'), 'live'); $('#aiText').value = ''; }
}

/* ---------------------------------------------------------------- interfaz */
function renderShareBtn() {
  const b = $('#btnShare'); if (!b) return;
  const n = SHARE.guests.size;
  b.classList.toggle('on', SHARE.role === 'host');
  b.querySelector('em').textContent = SHARE.role === 'host' ? String(n) : '';
  b.title = SHARE.role === 'host' ? L(`Sesión compartida activa · ${n} de ${SHARE_MAX} dispositivos`, `Shared session active · ${n} of ${SHARE_MAX} devices`) : L('Sesión compartida: usa el celular con esta laptop', 'Shared session: use the phone with this laptop');
  b.setAttribute('aria-label', b.title);
}
async function renderShareDlg() {
  const dlg = $('#shareDlg'); if (!dlg) return;
  const on = SHARE.role === 'host', starting = SHARE.role === 'starting';
  dlg.innerHTML = `<div class="sh-head"><h3>${L('Sesión compartida', 'Shared session')}</h3><button class="btn sm ghost icon" id="shClose" type="button" aria-label="${L('Cerrar', 'Close')}">✕</button></div>
    ${on ? `<div class="sh-on">
        <div class="sh-qr" id="shQr" aria-label="${L('Código QR para unirse', 'QR code to join')}"><span>${L('Cargando código…', 'Loading code…')}</span></div>
        <div class="sh-side">
          <p>${L('Escanea el código con la cámara del celular (o abre el enlace). Puede mover los deslizadores y las salidas, correr rutinas, usar la cámara con Gemini Vision, dictar comandos y ver las lecturas en vivo; todo se valida y se ejecuta en esta laptop.', 'Scan the code with the phone camera (or open the link). It can move the sliders and outputs, run routines, use the camera with Gemini Vision, dictate commands and see the live readings; everything is validated and runs on this laptop.')}</p>
          <div class="sh-link"><input id="shLink" readonly value="${escAttr(shareLink())}"><button class="btn sm" id="shCopy" type="button">${L('Copiar', 'Copy')}</button></div>
          <div class="sh-list" id="shList"></div>
          <button class="btn sm warnb" id="shStop" type="button">${L('Terminar sesión', 'End session')}</button>
        </div></div>`
      : `<p>${L(`Comparte esta laptop (ESP32 y PLC) con hasta ${SHARE_MAX} celulares, tablets u otras computadoras. Ellos mueven las salidas con los mismos controles, corren rutinas, ven las lecturas en vivo, usan su cámara para Gemini Vision y mandan comandos por voz; todo se valida en esta laptop con el mismo latch de seguridad. El PARO TOTAL funciona desde cualquier dispositivo.`, `Share this laptop (ESP32 and PLC) with up to ${SHARE_MAX} phones, tablets or other computers. They move the outputs with the same controls, run routines, see the live readings, use their camera for Gemini Vision and send voice commands; everything is validated on this laptop with the same safety latch. TOTAL STOP works from any device.`)}</p>
        <button class="btn primary" id="shStart" type="button" ${starting ? 'disabled' : ''}>${starting ? L('Iniciando…', 'Starting…') : L('Iniciar sesión compartida', 'Start shared session')}</button>`}
    <small class="sh-priv">${L('Conexión directa y cifrada entre dispositivos (WebRTC). El servidor público de PeerJS solo los presenta; las lecturas, fotos y comandos no pasan por él. Funciona mejor con todos en la misma red Wi-Fi. La key de Gemini se queda en esta laptop.', 'Direct, encrypted connection between devices (WebRTC). The public PeerJS server only introduces them; readings, photos and commands do not go through it. Works best with everyone on the same Wi-Fi. The Gemini key stays on this laptop.')}</small>`;
  $('#shClose').addEventListener('click', () => dlg.close());
  const st = $('#shStart'); if (st) st.addEventListener('click', shareStart);
  const sp = $('#shStop'); if (sp) sp.addEventListener('click', () => shareStop());
  const cp = $('#shCopy'); if (cp) cp.addEventListener('click', async () => { try { await navigator.clipboard.writeText(shareLink()); toast(L('Enlace copiado', 'Link copied'), 'ok'); } catch (e) { $('#shLink').select(); } });
  if (on) {
    renderShareList();
    try {
      await shareLoad(SHARE_LIBS.qr);
      const q = qrcode(0, 'M'); q.addData(shareLink()); q.make();
      const box = $('#shQr'); if (box) box.innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
    } catch (e) { const box = $('#shQr'); if (box) box.innerHTML = `<span>${L('Sin código QR (no se pudo cargar); usa el enlace.', 'No QR code (could not load); use the link.')}</span>`; }
  }
}
function renderShareList() {
  const box = $('#shList'); if (!box) return;
  const rows = [...SHARE.guests.values()];
  box.innerHTML = `<b>${L('Dispositivos', 'Devices')} ${rows.length + 1}/${SHARE_MAX + 1}</b>
    <div class="sh-dev me"><i></i><span>${L('Esta laptop (anfitrión)', 'This laptop (host)')}</span></div>
    ${rows.map(g => `<div class="sh-dev"><i></i><span>${escapeHtml(g.name)}<small>${L('desde hace', 'for')} ${Math.max(0, Math.round((Date.now() - g.since) / 60000))} min</small></span><button class="btn sm ghost" type="button" data-kick="${escAttr(g.id)}">${L('Sacar', 'Remove')}</button></div>`).join('')}`;
  box.querySelectorAll('[data-kick]').forEach(b => b.addEventListener('click', () => { const g = SHARE.guests.get(b.dataset.kick); if (g) { try { g.conn.send({ t: 'bye' }); } catch (e) {} setTimeout(() => shareDrop(b.dataset.kick, L('retirado por el anfitrión', 'removed by the host')), 150); } }));
}
function renderGuestBar(state, msg) {
  const bar = $('#shareGuest'); if (!bar) return;
  const txt = {
    connecting: L('Conectando con la laptop…', 'Connecting to the laptop…'),
    connected: L(`Conectado a la laptop · ${SHARE.n} de ${SHARE_MAX + 1} dispositivos · ESP32 ${SHARE.link === 'connected' ? 'conectada' : SHARE.link === 'demo' ? 'en demo' : 'sin conectar'} · PLC ${PLC.st === 'on' ? 'en línea' : PLC.st === 'error' ? 'con error' : 'desconectado'}`,
      `Connected to the laptop · ${SHARE.n} of ${SHARE_MAX + 1} devices · ESP32 ${SHARE.link === 'connected' ? 'connected' : SHARE.link === 'demo' ? 'in demo' : 'not connected'} · PLC ${PLC.st === 'on' ? 'online' : PLC.st === 'error' ? 'with error' : 'disconnected'}`),
    stale: L('Sin señal de la laptop… reintentando', 'No signal from the laptop… retrying'),
    lost: L('Se perdió la conexión; reintentando…', 'Connection lost; retrying…'),
    nohost: L('La laptop no está compartiendo en este momento; reintentando…', 'The laptop is not sharing right now; retrying…'),
    full: L(`La sesión está llena (máximo ${SHARE_MAX + 1} dispositivos).`, `The session is full (maximum ${SHARE_MAX + 1} devices).`),
    ended: L('La laptop terminó la sesión compartida.', 'The laptop ended the shared session.'),
    error: L('No se pudo conectar: ', 'Could not connect: ') + (msg || ''),
  }[state] || '';
  bar.dataset.s = state;
  bar.querySelector('.sg-txt').textContent = txt;
}
// en el anfitrión se guarda lo que se dijo en voz alta para repetirlo en el celular que mandó el comando
function shareWrapSpeak() {
  const orig = speak;
  speak = function (es, en) { if (SHARE.capture) SHARE.say = [es, en]; return orig(es, en); };
}
function buildShare() {
  shareWrapSpeak();
  // botón en la barra superior (solo en el anfitrión)
  const key = $('#btnKey');
  if (key && !$('#btnShare')) {
    const b = document.createElement('button');
    b.className = 'btn ghost icon share-btn'; b.id = 'btnShare'; b.type = 'button'; b.dataset.noi18n = '';
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="2.5" width="10" height="19" rx="2.2"/><path d="M10.5 18.5h3"/><path d="M3 8.5a6 6 0 0 1 0 7M21 8.5a6 6 0 0 0 0 7"/></svg><em></em>';
    key.parentNode.insertBefore(b, key);
    const dlg = document.createElement('dialog'); dlg.id = 'shareDlg'; dlg.className = 'sharedlg'; dlg.dataset.noi18n = '';
    document.body.appendChild(dlg);
    b.addEventListener('click', () => { renderShareDlg(); dlg.showModal(); });
    renderShareBtn();
  }
  // barra de estado del invitado
  const controls = $('.controls');
  if (controls && !$('#shareGuest')) {
    const bar = document.createElement('section'); bar.className = 'card share-guest'; bar.id = 'shareGuest'; bar.dataset.noi18n = '';
    bar.innerHTML = `<div class="sg-row"><i></i><span class="sg-txt"></span><button class="btn sm ghost" id="sgLeave" type="button">${L('Salir', 'Leave')}</button></div>`;
    const lay = $('.layout'), stage = $('#stage');                 // arriba de todo, antes del visor 3D
    if (lay && stage) lay.insertBefore(bar, stage); else controls.insertBefore(bar, controls.firstChild);
    bar.querySelector('#sgLeave').addEventListener('click', () => { SHARE.ended = true; try { SHARE.conn && SHARE.conn.close(); SHARE.peer && SHARE.peer.destroy(); } catch (e) {} location.href = location.pathname; });
  }
  const s = shareQS.get('s');
  if (s && /^plcsl-[a-z0-9]{6,32}$/.test(s)) shareJoin(s);
  window.addEventListener('pagehide', () => { if (SHARE.role === 'host') shareStop(true); });
}
