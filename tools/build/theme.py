import sys
p = sys.argv[1]
h = open(p, encoding='utf-8').read()
def rep(old, new):
    global h
    assert h.count(old) == 1, old[:90]
    h = h.replace(old, new)

rep('<meta name="theme-color" content="#0D1117">', '''<meta name="theme-color" content="#0D1117">
<script>(function(){var t=null;try{t=JSON.parse(localStorage.getItem('plcsl:theme'));}catch(e){}
if(t!=='light'&&t!=='dark')t=window.matchMedia&&matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';
document.documentElement.dataset.theme=t;var m=document.querySelector('meta[name=theme-color]');if(m)m.content=t==='light'?'#DDE2E7':'#0D1117';})();</script>''')

CSS = r'''
/* =====================================================================
   Modo claro (gris cálido, sin blanco puro)
   ===================================================================== */
.btn.icon{width:40px;padding:0}
.btn.icon .i-moon{display:none}
html[data-theme=light] .btn.icon .i-moon{display:block}
html[data-theme=light] .btn.icon .i-sun{display:none}
html[data-theme=light]{color-scheme:light;
  --bg:#DDE2E7; --panel:#EBEEF1; --panel2:#F2F4F6; --line:#CAD1D8; --line2:#B7C0C9;
  --text:#1C2128; --muted:#55606B; --dim:#6E7883;
  --cu:#B4602E; --cu2:#97501F; --blue:#0079C2; --blue2:#005F99;
  --c1:#0079C2; --c2:#A86F0F; --c3:#1F8A3B; --ble:#0079C2; --bad:#CF222E; --ok:#1F8A3B; --warn:#A86F0F}
html[data-theme=light] body{background:
    radial-gradient(1100px 600px at 15% -10%,rgba(0,121,194,.10),transparent 60%),
    radial-gradient(900px 520px at 105% 5%,rgba(180,96,46,.10),transparent 60%),var(--bg)}
html[data-theme=light] #ch0,html[data-theme=light] .tab[data-i="0"]{--c:#0079C2!important;--cg:rgba(0,121,194,.22)!important}
html[data-theme=light] #ch1,html[data-theme=light] .tab[data-i="1"]{--c:#A86F0F!important;--cg:rgba(168,111,15,.22)!important}
html[data-theme=light] #ch2,html[data-theme=light] .tab[data-i="2"]{--c:#1F8A3B!important;--cg:rgba(31,138,59,.2)!important}
html[data-theme=light] #modCard,html[data-theme=light] .tab[data-i="3"]{--c:#B4602E!important;--cg:rgba(180,96,46,.22)!important}
html[data-theme=light] #calCard{--c:var(--blue)!important}
html[data-theme=light] .topbar{background:rgba(221,226,231,.86)}
html[data-theme=light] .card{box-shadow:inset 0 1px 0 rgba(255,255,255,.65),0 12px 26px -20px rgba(30,40,60,.45)}
html[data-theme=light] .ch.sel{box-shadow:0 0 0 1px var(--c),0 16px 40px -20px var(--cg)}
html[data-theme=light] .pill[data-s=connected]{color:#1a7f37}
html[data-theme=light] .pill[data-s=demo]{color:#8a4a1f}
html[data-theme=light] .pill[data-s=reconnecting],html[data-theme=light] .pill[data-s=lost]{color:#7d5600}
html[data-theme=light] .btn.warnb{color:#cf222e}
html[data-theme=light] .toast{background:rgba(242,244,246,.98);box-shadow:0 14px 30px -14px rgba(30,40,60,.45)}
html[data-theme=light] .banner{background:rgba(250,238,208,.97);color:#3d2e00;box-shadow:0 24px 50px -16px rgba(30,40,60,.4)}
html[data-theme=light] .banner b{color:#7a5200}
html[data-theme=light] .stage{background:radial-gradient(120% 90% at 50% 15%,#f0f2f4 0%,#dfe4e9 55%,#cfd6dd 100%)}
html[data-theme=light] .stage::after{opacity:.35}
html[data-theme=light] .hud-chip{color:#3b4550;background:rgba(242,244,246,.85);border-color:rgba(0,121,194,.3)}
html[data-theme=light] .hud-chip b{color:var(--text)}
html[data-theme=light] .stage-title b{color:rgba(28,33,40,.78)}
html[data-theme=light] .hint{color:#46505b;background:rgba(242,244,246,.85)}
html[data-theme=light] .fallback{color:var(--muted)}
html[data-theme=light] .tbtn{background:rgba(242,244,246,.88);color:#33404c}
html[data-theme=light] .tbtn.on{color:#004f80;background:rgba(0,121,194,.14)}
html[data-theme=light] .hs{background:rgba(242,244,246,.92);color:var(--text)}
html[data-theme=light] .hs i,html[data-theme=light] .hs.on{color:#fff}
html[data-theme=light] .hs.on i{background:#fff;color:var(--cu)}
html[data-theme=light] .binfo{background:rgba(244,246,248,.97);color:#33404c;box-shadow:0 20px 40px -18px rgba(30,40,60,.45)}
html[data-theme=light] .binfo b{color:#97501F}
html[data-theme=light] .binfo .bi-n{color:#fff}
html[data-theme=light] .binfo code{background:#e2e6ea}
html[data-theme=light] .bi-specs span{color:#005f99}
html[data-theme=light] .bi-x:hover{background:rgba(0,0,0,.05)}
html[data-theme=light] .edit input,html[data-theme=light] .inrow input,html[data-theme=light] .r-input input,
html[data-theme=light] .seg,html[data-theme=light] .box,html[data-theme=light] .tablewrap,html[data-theme=light] .guide code{background:#F7F8FA}
html[data-theme=light] th{background:#E3E7EB}
html[data-theme=light] .log{background:#F3F5F7}
html[data-theme=light] .log .tx{color:#005f99} html[data-theme=light] .log .rx{color:#1a7f37}
html[data-theme=light] .log .sys{color:#57606a} html[data-theme=light] .log .err{color:#cf222e}
html[data-theme=light] .g-bg{stroke:#d2d8de}
html[data-theme=light] .tick{stroke:#c1c8cf} html[data-theme=light] .tick.maj{stroke:#87919b}
html[data-theme=light] .tl{fill:#5b6570}
html[data-theme=light] .needle line{stroke:#1c2128}
html[data-theme=light] .needle circle{fill:#f2f4f6}
html[data-theme=light] .slider::-webkit-slider-runnable-track{background:linear-gradient(90deg,var(--c) 0 var(--p),#d2d8de var(--p) 100%)}
html[data-theme=light] .slider::-webkit-slider-thumb{background:#fff}
html[data-theme=light] .slider::-moz-range-track{background:#d2d8de}
html[data-theme=light] .slider::-moz-range-thumb{background:#fff}
html[data-theme=light] .step{background:var(--panel2)}
html[data-theme=light] .mbar{background:#d2d8de}
html[data-theme=light] .meta b{color:#2d333b}
html[data-theme=light] .mameta b{color:#97501F}
html[data-theme=light] .num{text-shadow:none}
html[data-theme=light] .badge{color:#4b5560}
html[data-theme=light] .badge.okb{color:#1a7f37}
html[data-theme=light] .badge.badb{color:#cf222e}
html[data-theme=light] .badge.offb{color:#7d5600}
html[data-theme=light] .chip{color:#3b4550}
html[data-theme=light] .ch-tag,html[data-theme=light] .tab.on,html[data-theme=light] .chip.on{color:#fff}
html[data-theme=light] .switch .track{background:#d2d8de}
html[data-theme=light] .switch .knob{background:#8a949e}
html[data-theme=light] .switch input:checked + .track .knob{background:var(--c)}
html[data-theme=light] .notice{background:linear-gradient(180deg,rgba(240,213,150,.45),var(--panel))}
html[data-theme=light] .notice p{color:#4a3b14}
html[data-theme=light] .runner{background:linear-gradient(180deg,rgba(0,121,194,.08),var(--panel2))}
html[data-theme=light] .r-hint{color:#005f99}
html[data-theme=light] .r-bg{stroke:#d2d8de}
html[data-theme=light] .fitbox{background:rgba(31,138,59,.08)}
html[data-theme=light] .ph.a{color:#7d5600} html[data-theme=light] .ph.d{color:#1a7f37}
html[data-theme=light] .e-ok{color:#1a7f37} html[data-theme=light] .e-mid{color:#7d5600} html[data-theme=light] .e-bad{color:#cf222e}
html[data-theme=light] .guide ol,html[data-theme=light] .cal-note{color:#33404c}
html[data-theme=light] .fbtn{color:#a40e26}
html[data-theme=light] .fbtn.okf{color:#1a7f37}
html[data-theme=light] .fbtn.on{color:#fff}
'''
rep('</style>', CSS + '</style>')

rep('<button class="btn ghost" id="btnDemo" type="button">',
    '<button class="btn ghost icon" id="btnTheme" type="button" aria-label="Cambiar a modo claro" title="Modo claro / oscuro">'
    '<svg class="i-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'
    '<svg class="i-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg></button>\n  '
    '<button class="btn ghost" id="btnDemo" type="button">')

rep('''/* =====================================================================
   Toasts y consola''', '''/* tema claro / oscuro (se guarda en el navegador) */
function applyTheme(t, save) {
  const light = t === 'light';
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = light ? '#DDE2E7' : '#0D1117';
  const b = document.getElementById('btnTheme'); if (b) b.setAttribute('aria-label', light ? 'Cambiar a modo oscuro' : 'Cambiar a modo claro');
  if (save) store.set('theme', light ? 'light' : 'dark');
  if (V3.setTheme) V3.setTheme(light);
}

/* =====================================================================
   Toasts y consola''')
rep("  $('#btnDemo').addEventListener('click', () => { if (S.mode === 'demo') exitDemo(); else enterDemo(); });",
    "  $('#btnDemo').addEventListener('click', () => { if (S.mode === 'demo') exitDemo(); else enterDemo(); });\n"
    "  $('#btnTheme').addEventListener('click', () => applyTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light', true));\n"
    "  applyTheme(document.documentElement.dataset.theme);")
open(p, 'w', encoding='utf-8').write(h)
print('theme ok')
h = open(p, encoding='utf-8').read()
rep('<title>PLC Signal Lab · ESP32</title>', '<meta name="author" content="Fernando Isaí Hernández González">\n<title>PLC Signal Lab · ESP32</title>')
rep('<p class="foot">24 V → LM2596', '<p class="foot credit">Desarrollado por <b>Fernando Isaí Hernández González</b> · Ingeniería en Mecatrónica, 5.º semestre · Tecnológico de Monterrey, Campus San Luis Potosí · <a href="https://github.com/ferisai06/Esp32-Control-Voltage-PLC" target="_blank" rel="noopener">Repositorio</a></p>\n      <p class="foot">24 V → LM2596')
rep('</style>', '.credit{margin-top:14px;padding-top:12px;border-top:1px dashed var(--line2);color:var(--muted);line-height:1.6}\n.credit b{color:var(--text)}\n.credit a{color:var(--cu)}\n</style>')
open(p, 'w', encoding='utf-8').write(h)
print('credit ok')
