import sys, json, re
p, D = sys.argv[1], sys.argv[2]           # index.html a parchar, carpeta con lab.js / lab.css / lab_html.html / i18n_core.js / i18n_dict.py
h = open(p, encoding='utf-8').read()
def rep(old, new, n=1):
    global h
    c = h.count(old)
    assert c == n, (c, n, old[:100])
    h = h.replace(old, new)
rd = lambda f: open(D + '/' + f, encoding='utf-8').read()

# ---------------------------------------------------------------- CSS
rep('</style>', rd('lab.css') + '</style>')

# ---------------------------------------------------------------- barra superior
rep('<button class="btn ghost icon" id="btnTheme"',
    '<button class="labchip" id="labChip" type="button" data-s="SAFE_STOP" title="Estado del comandante de seguridad"><i></i><span>PARO TOTAL</span></button>\n  '
    '<div class="lang" id="langSw" role="group" aria-label="Idioma"><button type="button" data-l="es">ES</button><button type="button" data-l="en">EN</button></div>\n  '
    '<button class="btn ghost icon" id="btnKey" type="button" aria-label="Motor de IA" title="Motor de IA (local, OpenRouter, Ollama, Gemini)">'
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3M15 8l2 2"/></svg></button>\n  '
    '<button class="btn ghost icon" id="btnTheme"')
rep('<div class="hud-chip" id="hudSafe">', '<div class="hud-chip labhud" id="hudLab" data-s="SAFE_STOP"><i class="dot"></i><span id="hudLabTxt">PARO TOTAL</span></div>\n      <div class="hud-chip" id="hudSafe">')

# ---------------------------------------------------------------- tarjetas nuevas
rep('    <div id="cards"></div>', rd('lab_html.html') + '\n    <div id="cards"></div>')
rep('    <section class="card" id="logCard">', '''    <section class="card audit" id="auditCard">
      <div class="sec-head"><h2>Bitácora de auditoría</h2><span class="sub">Comandos, validaciones y cambios de estado</span></div>
      <div class="audit-list" id="auditList"></div>
      <div class="cal-foot"><button class="btn sm" id="auditCsv" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 4v11m0 0l-4-4m4 4l4-4M5 20h14"/></svg>Exportar CSV</button><button class="btn sm ghost" id="auditClear" type="button">Borrar bitácora</button></div>
    </section>

    <section class="card" id="logCard">''')
rep('<div class="toasts" id="toasts"></div>', '''<div class="toasts" id="toasts"></div>
<dialog class="keydlg" id="keyDlg" data-noi18n></dialog>''')

# guía rápida (con marcado) y crédito: versión en inglés completa
rep('''    <section class="card guide">
      <div class="sec-head"><h2>Guía rápida</h2></div>
      <ol>''', '''    <section class="card guide">
      <div class="sec-head"><h2>Guía rápida</h2></div>
      <ol data-en="__GUIDE_EN__">''')
GUIDE_EN = ('<li>Run <code>plc_ble.py</code> on the ESP32 (it shows up as <code>ESP32-PLC</code>).</li>'
  '<li>Tap <b>Connect</b> and pick <code>ESP32-PLC</code> in Chrome\'s list, or use <b>Demo</b> (virtual ESP32).</li>'
  '<li>Everything starts in <b>TOTAL STOP</b> (all outputs at 0 V): press <b>Rearm</b> and the system is <b>IDLE</b>: manual control, voice and routines work, every voice command is confirmed on screen.</li>'
  '<li>Move a slider, use the shortcuts or tap the number to type the voltage. The value stays until you change it.</li>'
  '<li>Say or type commands in Spanish or English (<code>Set 12 milliamps</code>, <code>3.5 bar on a 0 to 10 bar sensor</code>). They are validated against the profile and need your confirmation.</li>'
  '<li><b>STOP</b>, <kbd>Space</kbd> or <kbd>Esc</kbd> put <b>everything at 0 V</b> (AO2 included; the 4-20 mA loop stays at its ≈ 4 mA minimum) and latch until Rearm. <b>Reset</b> sends outputs to their minimum (AO2 0.5 V) without latching.</li>'
  '<li>Choose the output by voice: <code>routine from 1 to 4 volts every 2 seconds on the 0 to 5 V output</code>, <code>set 12 milliamps</code> (current output).</li>'
  '<li>The <b>4-20 mA</b> channel sets the V→I transmitter current by moving AO3 with its calibration (<code>I = m·V + c</code>).</li>'
  '<li>In the 3D view tap numbers <b>1-4</b> to see each PCB block, or use <b>Exploded view</b>.</li>')
h = h.replace('__GUIDE_EN__', GUIDE_EN.replace('&', '&amp;').replace('"', '&quot;').replace('<', '&lt;').replace('>', '&gt;'))
# la versión en español de la guía también menciona el comandante
rep('''        <li>Toca <b>Conectar</b> y elige <code>ESP32-PLC</code> en la lista de Chrome.</li>''',
    '''        <li>Toca <b>Conectar</b> y elige <code>ESP32-PLC</code> en la lista de Chrome, o usa <b>Demo</b> (ESP32 virtual).</li>
        <li>Todo arranca en <b>PARO TOTAL</b> (salidas en 0 V): pulsa <b>Rearmar</b> y el sistema queda <b>LISTO</b>: control manual, voz y rutinas funcionan, y cada comando de voz se confirma en pantalla.</li>
        <li>Elige la salida por voz: <code>rutina de 1 a 4 volts cada 2 segundos en la salida de 0 a 5 V</code>, <code>pon 12 miliamperios</code> (salida de corriente).</li>''')
rep('''        <li>El valor se queda fijo hasta que lo cambies. <b>PARO</b> pone AO1 0 V · AO2 0.5 V · AO3 0 V (lazo ≈ 4 mA).</li>''',
    '''        <li>El valor se queda fijo hasta que lo cambies. <b>PARO</b>, <kbd>Espacio</kbd> o <kbd>Esc</kbd> ponen <b>todo en 0 V</b> (también AO2; el lazo 4-20 mA queda en su mínimo ≈ 4 mA) y bloquean hasta Rearmar. <b>Reset</b> lleva las salidas a su mínimo (AO2 0.5 V) sin bloquear.</li>
        <li>Di o escribe comandos en español o inglés (<code>Pon 12 miliamperios</code>, <code>3.5 bar en un sensor de 0 a 10 bar</code>). Se validan contra el perfil y piden tu confirmación.</li>''')
rep('<p class="foot credit">Desarrollado por', '<p class="foot credit" data-en="Developed by &lt;b&gt;Fernando Isaí Hernández González&lt;/b&gt; · Mechatronics Engineering, 5th semester · Tecnológico de Monterrey, Campus San Luis Potosí · &lt;a href=&quot;https://github.com/ferisai06/Esp32-Control-Voltage-PLC&quot; target=&quot;_blank&quot; rel=&quot;noopener&quot;&gt;Repository&lt;/a&gt;">Desarrollado por')

# ---------------------------------------------------------------- JS: idioma
core = rd('i18n_core.js')
ns = {}; exec(rd('i18n_dict.py'), ns)
core = core.replace('__EN_DICT__', json.dumps(ns['EN'], ensure_ascii=False, indent=0))
def jsrep(r): return json.dumps(re.sub(r'\\(\d)', r'$\1', r), ensure_ascii=False)
core = core.replace('__EN_RX__', '[\n' + ',\n'.join('  [/' + rx + '/, ' + jsrep(r) + ']' for rx, r in ns['EN_RX']) + '\n]')
rep('''/* =====================================================================
   Configuración de canales y protocolo''', core + '''
/* =====================================================================
   Configuración de canales y protocolo''')

# ---------------------------------------------------------------- JS: compuerta del latch
rep("const canSend = () => S.mode === 'connected' || S.mode === 'demo';",
    "// enlace activo Y sin latch de PARO TOTAL: ningún comando de salida pasa sin esta compuerta\n// («remote» = celular en sesión compartida: sus órdenes las vuelve a validar y ejecuta la laptop)\nconst canSend = () => (S.mode === 'connected' || S.mode === 'demo' || S.mode === 'remote') && LAB.state !== 'SAFE_STOP';")
# sesión compartida: en el invitado send() va a la laptop; en el anfitrión las respuestas de la ESP32 se retransmiten
rep("function send(cmd, key) {\n  if (S.mode === 'demo') {", "function send(cmd, key) {\n  if (S.mode === 'remote') { shareTx(cmd); return; }\n  if (S.mode === 'demo') {")
n = h.count("toast('Conéctate a la ESP32 o activa el modo demo', 'warn')")
h = h.replace("toast('Conéctate a la ESP32 o activa el modo demo', 'warn')", "toast(denyMsg(), 'warn')")
print('deny toasts:', n)
rep("""  if (!canSend()) { toast(denyMsg(), 'warn'); renderCh(i); return; }
  v = clamp(Math.round(v * 1000) / 1000, d.min, d.max);""", """  if (!canSend()) { toast(denyMsg(), 'warn'); renderCh(i); return; }
  if (manualBlocked(i)) { renderCh(i); return; }
  v = clamp(Math.round(v * 1000) / 1000, d.min, d.max);""")
rep("""      if (!canSend()) { toast(denyMsg(), 'warn'); renderCh(i); return; }
      c.en = e.target.checked;""", """      if (!canSend()) { toast(denyMsg(), 'warn'); renderCh(i); return; }
      if (manualBlocked(i)) { renderCh(i); return; }
      c.en = e.target.checked;""")
rep("""      if (!canSend()) { toast(denyMsg(), 'warn'); return; }
      const f = b.dataset.f;""", """      if (!canSend()) { toast(denyMsg(), 'warn'); return; }
      if (manualBlocked(i)) return;
      const f = b.dataset.f;""")
rep("""function startCal(phase) {
  if (!canSend()) { toast(denyMsg(), 'warn'); return; }""", """function startCal(phase) {
  if (!canSend()) { toast(denyMsg(), 'warn'); return; }
  if (LAB.run) { toast(L('Detén la rutina antes de calibrar.', 'Stop the routine before calibrating.'), 'warn'); return; }""")
# ajustes de la ESP32 (no son salidas): solo necesitan enlace
rep("""    if (!canSend()) { toast('Conéctate para cambiar este ajuste en la ESP32', 'warn'); return; }
    S.discMode""", """    if (!linkUp()) { toast(L('Conéctate para cambiar este ajuste en la ESP32', 'Connect to change this setting on the ESP32'), 'warn'); return; }
    S.discMode""")
rep("""    if (!canSend()) { toast('Conéctate para cambiar este ajuste en la ESP32', 'warn'); return; }
    S.delay""", """    if (!linkUp()) { toast(L('Conéctate para cambiar este ajuste en la ESP32', 'Connect to change this setting on the ESP32'), 'warn'); return; }
    S.delay""")
rep("keepAwake(S.wake && canSend());", "keepAwake(S.wake && linkUp());")
rep("if (document.visibilityState === 'visible' && S.wake && canSend()) keepAwake(true);", "if (document.visibilityState === 'visible' && S.wake && linkUp()) keepAwake(true);")
rep("  if (V3.ok) V3.setMode(m);\n}", "  if (V3.ok) V3.setMode(m);\n  labOnMode(m);\n}")
rep("  if (l === 'SAFE') { toast('Estado seguro aplicado: AO1 0 V · AO2 0.5 V · AO3 0 V (lazo ≈ 4 mA)', 'warn'); return; }\n  if (/^ERR/.test(l)) toast('La ESP32 rechazó una orden', 'bad');",
    "  if (l === 'SAFE') { if (LAB.state !== 'SAFE_STOP') labSafeStop('La ESP32 aplicó el estado seguro', 'The ESP32 applied the safe state'); toast('Estado seguro aplicado: AO1 0 V · AO2 0.5 V · AO3 0 V (lazo ≈ 4 mA)', 'warn'); return; }\n"
    "  if (/^ERR/.test(l)) { toast('La ESP32 rechazó una orden', 'bad'); if (LAB.state !== 'SAFE_STOP') labSafeStop('La ESP32 rechazó una orden (ERR)', 'The ESP32 rejected a command (ERR)'); }")
a = h.index('function estop() {'); b = h.index('\n}\n', a) + 3
h = h[:a] + '''function estop() {
  const b = $('#estop'); b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit');
  if (navigator.vibrate) navigator.vibrate(120);
  if (SHARE.guest) { if (shareSend({ t: 'stop' })) toast(L('PARO TOTAL enviado a la laptop', 'TOTAL STOP sent to the laptop'), 'warn', 3000); speak('Paro total', 'Total stop'); return; }
  const had = linkUp();
  labSafeStop('PARO TOTAL', 'TOTAL STOP', 'ui');
  toast(had ? L('PARO TOTAL: AO1 0 V · AO2 0 V · AO3 0 V (lazo al mínimo ≈ 4 mA) · bloqueado hasta Rearmar', 'TOTAL STOP: AO1 0 V · AO2 0 V · AO3 0 V (loop at its ≈ 4 mA minimum) · latched until Rearm')
    : L('PARO TOTAL activado (sin ESP32 conectada)', 'TOTAL STOP latched (no ESP32 connected)'), 'warn', 3400);
  speak('Paro total activado', 'Total stop activated');
}
''' + h[b:]

# textos con marcado generados por JS
rep("""    if (left > 0) msg = `Conexión perdida. Si no vuelve, la ESP32 pondrá las salidas en estado seguro en <b>${left} s</b>.`;""",
    """    if (left > 0) msg = L(`Conexión perdida. Si no vuelve, la ESP32 pondrá las salidas en estado seguro en <b>${left} s</b>.`, `Connection lost. If it does not come back, the ESP32 will put the outputs in safe state in <b>${left} s</b>.`);""")
rep("""      msg = 'Conexión perdida. La ESP32 ya puso las salidas en <b>estado seguro</b> (AO1 0 V · AO2 0.5 V · AO3 0 V, lazo ≈ 4 mA).';""",
    """      msg = L('Conexión perdida. La ESP32 ya puso las salidas en <b>estado seguro</b> (AO1 0 V · AO2 0.5 V · AO3 0 V, lazo ≈ 4 mA).', 'Connection lost. The ESP32 already put the outputs in <b>safe state</b> (AO1 0 V · AO2 0.5 V · AO3 0 V, loop ≈ 4 mA).');""")
rep("""  } else msg = 'Conexión perdida. Las salidas <b>mantienen su último valor</b>.';
  msg += S.mode === 'reconnecting' ? ' Reconectando…' : ' Toca Reconectar.';""",
    """  } else msg = L('Conexión perdida. Las salidas <b>mantienen su último valor</b>.', 'Connection lost. The outputs <b>keep their last value</b>.');
  msg += S.mode === 'reconnecting' ? L(' Reconectando…', ' Reconnecting…') : L(' Toca Reconectar.', ' Tap Reconnect.');""")
rep("""  if (!window.isSecureContext) msg = 'Esta página no se abrió por HTTPS. Ábrela desde tu dirección de GitHub Pages (https://…github.io/…).';
  else if (!('bluetooth' in navigator)) msg = 'Este navegador no tiene Web Bluetooth. Usa Chrome en Android, o Chrome / Edge en la laptop. No funciona en iPhone ni en Firefox.';
  if (msg) { $('#supportMsg').textContent = msg + ' Mientras tanto puedes probar la interfaz con el botón Demo.'; $('#support').hidden = false; }""",
    """  if (!window.isSecureContext) msg = L('Esta página no se abrió por HTTPS. Ábrela desde tu dirección de GitHub Pages (https://…github.io/…).', 'This page was not opened over HTTPS. Open it from your GitHub Pages address (https://…github.io/…).');
  else if (!('bluetooth' in navigator)) msg = L('Este navegador no tiene Web Bluetooth. Usa Chrome en Android, o Chrome / Edge en la laptop. No funciona en iPhone ni en Firefox.', 'This browser has no Web Bluetooth. Use Chrome on Android, or Chrome / Edge on a laptop. It does not work on iPhone or Firefox.');
  if (msg) { $('#supportMsg').textContent = msg + L(' Mientras tanto puedes probar la interfaz con el botón Demo.', ' Meanwhile you can try the interface with the Demo button.'); $('#support').hidden = false; }""")
rep("""    $('#calNote').innerHTML = 'Multímetro en <b>mA</b>, en serie entre <b>OUT</b> de la bornera 4-20 mA y la carga (o la entrada del PLC). La app pone AO3 en 0, 1.25, 2.5, 3.75 y 5 V y tú escribes la corriente que marca en cada punto.';""",
    """    $('#calNote').innerHTML = L('Multímetro en <b>mA</b>, en serie entre <b>OUT</b> de la bornera 4-20 mA y la carga (o la entrada del PLC). La app pone AO3 en 0, 1.25, 2.5, 3.75 y 5 V y tú escribes la corriente que marca en cada punto.', 'Multimeter in <b>mA</b>, in series between <b>OUT</b> of the 4-20 mA terminal and the load (or the PLC input). The app sets AO3 to 0, 1.25, 2.5, 3.75 and 5 V and you type the current it reads at each point.');""")
rep("""    $('#calNote').innerHTML = `Multímetro en <b>V DC</b> en la salida <b>${d.j}</b> (${d.pin} del LM324). La app pone cada voltaje, espera a que se estabilice y tú escribes lo que marca.`;""",
    """    $('#calNote').innerHTML = L(`Multímetro en <b>V DC</b> en la salida <b>${d.j}</b> (${d.pin} del LM324). La app pone cada voltaje, espera a que se estabilice y tú escribes lo que marca.`, `Multimeter in <b>V DC</b> on output <b>${d.j}</b> (LM324 ${d.pin}). The app sets each voltage, waits for it to settle and you type what it reads.`);""")
rep("""    <div class="meta" style="position:relative;z-index:1;margin-top:8px">La corriente se fija""",
    """    <div class="meta" style="position:relative;z-index:1;margin-top:8px" data-en="The current is set by moving AO3 with your calibration &lt;b&gt;I = m·V + c&lt;/b&gt;. Type &lt;b&gt;12&lt;/b&gt; (mA) or &lt;b&gt;50%&lt;/b&gt;. Check it with the multimeter in series with the loop.">La corriente se fija""")
rep("  log('sys', 'Modo demo: la ESP32 se simula en el navegador');", "  log('sys', 'Modo demo: la ESP32 se simula en el navegador');\n  vfwStart();")
rep("demo: 'Modo demo' }[m];", "demo: 'Modo demo · ESP32 virtual' }[m];")

# ---------------------------------------------------------------- AO3 interna (va al transmisor 4-20 mA); J4 es la entrada NTC
rep("  { id: 3, name: '0 – 5 V', j: 'J4', gpio: 27, pin: 'pin 14', min: 0, max: 5, safe: 0, gmax: 5,",
    "  { id: 3, name: '0 – 5 V', j: 'V→I', internal: true, gpio: 27, pin: 'pin 14', min: 0, max: 5, safe: 0, gmax: 5,")
rep('<div class="ch-title"><b>${d.name}</b><span>Bornera ${d.j} · GPIO${d.gpio} · ${d.pin} del LM324</span></div>',
    '<div class="ch-title"><b>${d.name}</b><span>${d.internal ? \'Interna → transmisor 4-20 mA\' : \'Bornera \' + d.j} · GPIO${d.gpio} · ${d.pin} del LM324</span></div>')
rep("    $('#calNote').innerHTML = L(`Multímetro en <b>V DC</b> en la salida <b>${d.j}</b> (${d.pin} del LM324).",
    "    $('#calNote').innerHTML = d.internal ? L(`Multímetro en <b>V DC</b> en la entrada <b>VIN</b> del transmisor 4-20 mA (AO3, ${d.pin} del LM324). La app pone cada voltaje, espera a que se estabilice y tú escribes lo que marca.`, `Multimeter in <b>V DC</b> on the <b>VIN</b> input of the 4-20 mA transmitter (AO3, LM324 ${d.pin}). The app sets each voltage, waits for it to settle and you type what it reads.`) : L(`Multímetro en <b>V DC</b> en la salida <b>${d.j}</b> (${d.pin} del LM324).")
# en PARO TOTAL la salida 0.5-4.5 V queda en 0 V a propósito: no se marca como falla
rep("function faultOf(i) {\n  if (!CH[i].faults || !S.ch[i].en) return null;", "function faultOf(i) {\n  if (!CH[i].faults || !S.ch[i].en || LAB.state === 'SAFE_STOP') return null;")
rep("  if (!c.en) st = `<span class=\"badge offb\">SALIDA APAGADA → ${fmt(d.safe, 1)} V</span>`;",
    "  if (LAB.state === 'SAFE_STOP') st = '<span class=\"badge badb\">PARO TOTAL · 0 V</span>';\n  else if (!c.en) st = `<span class=\"badge offb\">SALIDA APAGADA → ${fmt(d.safe, 1)} V</span>`;")

# ---------------------------------------------------------------- Modbus vía ESP32 (respuestas MBV / MBK / MBE) y simulador
# el visor 3D no se dibuja mientras está fuera de pantalla (celular con la tarjeta del PLC a la vista)
rep("  if (V3.ok) { try { V3.frame(dt, tNow / 1000);", "  if (V3.ok && V3.vis !== false) { try { V3.frame(dt, tNow / 1000);")
rep("function handleLine(l) {\n  let m;", "function handleLine(l) {\n  if (/^MB[VKE],/.test(l) || (GW.pend && /^ERR/.test(l))) { plcOnLine(l); return; }\n  if (SHARE.role === 'host') shareRelay(l);\n  let m;")
rep("    const l = cmd.trim().toUpperCase(); let m;", "    const l = cmd.trim().toUpperCase(); let m;\n    if (/^MB[RW],/.test(l)) return simModbus(l);")

# ---------------------------------------------------------------- JS: laboratorio
lab = rd('lab.js') + '\n' + rd('plc.js') + '\n' + rd('calib.js') + '\n' + rd('charts.js') + '\n' + rd('share.js') + '''
/* enlace con el resto de la app */
function labOnMode(m) {
  if (m !== 'demo') vfwStop();
  if (m !== 'connected' && m !== 'demo' && LAB.state !== 'SAFE_STOP')
    labSafeStop(m === 'idle' ? 'Desconexión de la ESP32' : 'Enlace BLE perdido', m === 'idle' ? 'ESP32 disconnected' : 'BLE link lost');
  else renderLab();
}
function onLangChange() {
  renderLab(); renderAudit(); previewRoutine(); renderRoutineProgress(); renderAll(); renderCal(); renderSettings();
  if ($('#banner').classList.contains('show')) updateBanner();
  if (!$('#support').hidden) showSupport();
  const lc = LAB.lastConfirm; if (lc && !$('#aiConfirm').hidden) showConfirm(lc.cmd, lc.cmd.intent === 'stop' ? lc.v : validate(lc.cmd), lc.text, lc.engine, lc.photoUrl);
  renderPlc(); renderPhoto();
  $('#cards').dataset.latched = L('PARO TOTAL activo: todas las salidas en 0 V. No se mueven hasta que pulses Rearmar en el Comandante de seguridad.', 'TOTAL STOP latched: all outputs at 0 V. They will not move until you press Rearm in the Safety commander.');
  if (V3.ok && V3.setLang) V3.setLang();
  if ($('#keyDlg').open && aiDraft) { readAIDialog(); renderAIDialog(); }
}
'''
rep('''/* =====================================================================
   Ciclo de animación''', lab + '''
/* =====================================================================
   Ciclo de animación''')
rep("""  renderSettings();
  setMode('idle');""", """  buildLab();
  buildPlc();
  buildShare();
  $$('#langSw button').forEach(b => b.addEventListener('click', () => setLang(b.dataset.l, true)));
  renderSettings();
  setMode('idle');""")
rep("""  requestAnimationFrame(loop);
}
init();""", """  requestAnimationFrame(loop);
  setLang(LANG);
  i18nObs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: I18N_ATTRS });
}
init();""")
# diálogos nativos de confirmación
rep("if (!confirm('¿Restaurar la calibración del módulo 4-20 mA a la ideal (0 V → 4 mA, 5 V → 20 mA)?')) return;",
    "if (!confirm(L('¿Restaurar la calibración del módulo 4-20 mA a la ideal (0 V → 4 mA, 5 V → 20 mA)?', 'Restore the 4-20 mA module calibration to ideal (0 V → 4 mA, 5 V → 20 mA)?'))) return;")
rep("if (!confirm(`¿Restaurar la calibración de AO${d.id} (a = 1, b = 0) y VMAX = ${d.vmaxDef} V?`)) return;",
    "if (!confirm(L(`¿Restaurar la calibración de AO${d.id} (a = 1, b = 0) y VMAX = ${d.vmaxDef} V?`, `Restore the AO${d.id} calibration (a = 1, b = 0) and VMAX = ${d.vmaxDef} V?`))) return;")
rep("if (!confirm('¿Borrar todas las mediciones de la tabla?')) return;", "if (!confirm(L('¿Borrar todas las mediciones de la tabla?', 'Clear all measurements from the table?'))) return;")
open(p, 'w', encoding='utf-8').write(h)
print('lab ok', len(h))
