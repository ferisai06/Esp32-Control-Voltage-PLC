import sys, re, base64, json
src, out, viewer, modcard, binp, manp = sys.argv[1:7]
h = open(src, encoding='utf-8').read()
cnt = {}
def rep(old, new, n=1):
    global h
    c = h.count(old)
    assert c == n, (c, n, old[:90])
    h = h.replace(old, new)

# ---------------------------------------------------------------- <head>
rep('<meta name="theme-color" content="#060a11">', '<meta name="theme-color" content="#0D1117">')
rep('content="Control por Bluetooth (BLE) de las salidas 0-10 V, 0.5-4.5 V y 0-5 V de una ESP32 para pruebas con PLC."',
    'content="Control por Bluetooth (BLE) de las salidas 0-10 V, 0.5-4.5 V, 0-5 V y 4-20 mA de la PCB integrada con ESP32 para pruebas con PLC."')
rep("fill='%230b1220'/%3E%3Cpath d='M10 40 L22 40 L28 18 L36 46 L42 30 L54 30' fill='none' stroke='%2322d3ee'",
    "fill='%230D1117'/%3E%3Cpath d='M10 40 L22 40 L28 18 L36 46 L42 30 L54 30' fill='none' stroke='%23D47A46'")

# ---------------------------------------------------------------- paleta
rep("""  --bg:#060a11; --panel:#0c1420; --panel2:#101a29; --line:#1a2638; --line2:#25354b;
  --text:#e8eef7; --muted:#8696ab; --dim:#56667b;
  --c1:#22d3ee; --c2:#fbbf24; --c3:#4ade80; --ble:#60a5fa; --bad:#f43f5e; --ok:#34d399; --warn:#fbbf24;""",
"""  --bg:#0D1117; --panel:#161B22; --panel2:#1A2029; --line:#262D36; --line2:#30363D;
  --text:#E6EDF3; --muted:#8B949E; --dim:#6E7681;
  --cu:#D47A46; --cu2:#B8612F; --blue:#0097E6; --blue2:#0077B6;
  --c1:#0097E6; --c2:#E3B341; --c3:#3FB950; --ble:#0097E6; --bad:#F85149; --ok:#3FB950; --warn:#E3B341;""")
rep("""    radial-gradient(1100px 600px at 15% -10%,rgba(34,211,238,.10),transparent 60%),
    radial-gradient(900px 520px at 105% 5%,rgba(124,58,237,.10),transparent 60%),
    radial-gradient(800px 600px at 50% 110%,rgba(74,222,128,.05),transparent 60%),""",
"""    radial-gradient(1100px 600px at 15% -10%,rgba(0,151,230,.09),transparent 60%),
    radial-gradient(900px 520px at 105% 5%,rgba(212,122,70,.09),transparent 60%),
    radial-gradient(800px 600px at 50% 110%,rgba(0,151,230,.04),transparent 60%),""")
rep("background:rgba(6,10,17,.74);backdrop-filter", "background:rgba(13,17,23,.8);backdrop-filter")
rep("background:linear-gradient(135deg,#0891b2,#6d28d9);box-shadow:0 0 26px rgba(34,211,238,.35),inset 0 0 0 1px rgba(255,255,255,.15)}",
    "background:linear-gradient(135deg,#E08A55,#9C4F24);box-shadow:0 0 24px rgba(212,122,70,.38),inset 0 0 0 1px rgba(255,255,255,.18)}")
rep(".pill[data-s=connected]{color:#a7f3d0;border-color:rgba(52,211,153,.4)}", ".pill[data-s=connected]{color:#aff5b4;border-color:rgba(63,185,80,.45)}")
rep(".pill[data-s=demo]{color:#ddd6fe;border-color:rgba(167,139,250,.45)}", ".pill[data-s=demo]{color:#f3c5a8;border-color:rgba(212,122,70,.5)}")
rep(".pill[data-s=demo] i{background:#a78bfa;", ".pill[data-s=demo] i{background:var(--cu);")
rep("@keyframes ping{0%{box-shadow:0 0 0 0 rgba(52,211,153,.6)}80%,100%{box-shadow:0 0 0 9px rgba(52,211,153,0)}}",
    "@keyframes ping{0%{box-shadow:0 0 0 0 rgba(63,185,80,.6)}80%,100%{box-shadow:0 0 0 9px rgba(63,185,80,0)}}")
rep(".pill[data-s=reconnecting],.pill[data-s=lost]{color:#fde68a;border-color:rgba(251,191,36,.45)}", ".pill[data-s=reconnecting],.pill[data-s=lost]{color:#f2d58a;border-color:rgba(227,179,65,.45)}")
rep(".btn:hover{border-color:#3b5476}", ".btn:hover{border-color:#4a5563}")
rep(".btn.primary{background:linear-gradient(135deg,#2563eb,#7c3aed);border-color:transparent;box-shadow:0 8px 26px -8px rgba(99,102,241,.75)}",
    ".btn.primary{background:linear-gradient(135deg,var(--blue),var(--blue2));border-color:transparent;box-shadow:0 8px 26px -8px rgba(0,151,230,.75)}")
rep(".btn.primary.on{background:linear-gradient(135deg,#0f766e,#155e75);box-shadow:0 8px 26px -10px rgba(45,212,191,.6)}",
    ".btn.primary.on{background:linear-gradient(135deg,#1f6f3a,#196c2e);box-shadow:0 8px 26px -10px rgba(63,185,80,.55)}")
rep(".btn.warnb{border-color:rgba(244,63,94,.45);color:#fecdd3}", ".btn.warnb{border-color:rgba(248,81,73,.45);color:#ffc9c4}")
rep("background:rgba(36,22,6,.93);border:1px solid rgba(251,191,36,.5);", "background:rgba(38,28,10,.94);border:1px solid rgba(227,179,65,.5);")
rep(".banner b{color:#fde68a}", ".banner b{color:#f2d58a}")
rep(".spin{width:20px;height:20px;border-radius:50%;border:3px solid rgba(251,191,36,.25);border-top-color:#fbbf24;", ".spin{width:20px;height:20px;border-radius:50%;border:3px solid rgba(227,179,65,.25);border-top-color:#E3B341;")
rep(".toast{padding:11px 14px;border-radius:12px;background:rgba(15,23,36,.96);", ".toast{padding:11px 14px;border-radius:12px;background:rgba(22,27,34,.97);")
# escenario
rep("background:radial-gradient(120% 90% at 50% 15%,#0f1b2e 0%,#080d16 55%,#05080e 100%);animation:fadein 1s ease both}",
    "background:radial-gradient(120% 90% at 50% 15%,#1a222c 0%,#0f141b 55%,#0a0d12 100%);animation:fadein 1s ease both}")
rep(".corner{position:absolute;width:22px;height:22px;border:2px solid rgba(96,165,250,.45);pointer-events:none}",
    ".corner{position:absolute;width:22px;height:22px;border:2px solid rgba(212,122,70,.5);pointer-events:none}")
rep(".hud{position:absolute;left:16px;top:16px;display:flex;flex-wrap:wrap;gap:6px;max-width:calc(100% - 32px);pointer-events:none}",
    ".hud{position:absolute;left:16px;top:16px;display:flex;flex-wrap:wrap;gap:6px;max-width:calc(100% - 210px);pointer-events:none;z-index:3}")
rep("color:#b8c6d8;background:rgba(8,13,22,.7);border:1px solid rgba(96,165,250,.22);", "color:#b8c2cc;background:rgba(13,17,23,.72);border:1px solid rgba(0,151,230,.25);")
rep("body[data-mode=demo] .hud-chip .dot{background:#a78bfa;box-shadow:0 0 8px #a78bfa}", "body[data-mode=demo] .hud-chip .dot{background:var(--cu);box-shadow:0 0 8px var(--cu)}")
rep(".stage-title b{display:block;font-size:26px;letter-spacing:.12em;color:rgba(226,232,240,.85);line-height:1}",
    ".stage-title b{display:block;font-size:26px;letter-spacing:.12em;color:rgba(230,237,243,.85);line-height:1}\n.stage-title b em{font-style:normal;color:var(--cu)}")
rep("""background:rgba(8,13,22,.66);border:1px solid var(--line);pointer-events:none;transition:opacity .6s}""",
    """background:rgba(13,17,23,.7);border:1px solid var(--line);pointer-events:none;transition:opacity .6s}
/* barra de herramientas del visor, puntos de información y ficha del bloque */
.stage-tools{position:absolute;right:14px;top:14px;display:flex;gap:6px;z-index:4}
.tbtn{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 11px;border-radius:10px;border:1px solid var(--line2);background:rgba(13,17,23,.78);
  color:#c9d1d9;font:600 12px var(--ui);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);transition:all .2s}
.tbtn svg{width:16px;height:16px;flex:none}
.tbtn:hover{border-color:#4a5563}
.tbtn.on{color:#cdeeff;border-color:var(--blue);background:rgba(0,151,230,.18);box-shadow:0 0 14px -4px rgba(0,151,230,.7)}
.hotspots{position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:2}
.stage.noblocks .hotspots,.stage.no3d .hotspots,.stage.no3d .stage-tools{display:none}
.hs{position:absolute;left:0;top:0;pointer-events:auto;display:inline-flex;align-items:center;gap:7px;height:30px;padding:0 11px 0 4px;border-radius:999px;
  background:rgba(13,17,23,.84);border:1px solid rgba(212,122,70,.6);color:var(--text);font:600 12px var(--ui);white-space:nowrap;
  backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);transition:opacity .25s,background .2s,border-color .2s,color .2s;will-change:transform}
.hs i{width:22px;height:22px;border-radius:50%;display:grid;place-items:center;background:var(--cu);color:#0D1117;font:700 12px var(--mono);font-style:normal;animation:hsping 2.4s infinite}
.hs:hover{border-color:var(--cu)}
.hs.on{background:var(--cu);color:#0D1117;border-color:var(--cu)}
.hs.on i{background:#0D1117;color:var(--cu);animation:none}
@keyframes hsping{0%{box-shadow:0 0 0 0 rgba(212,122,70,.65)}70%,100%{box-shadow:0 0 0 10px rgba(212,122,70,0)}}
.binfo{position:absolute;left:14px;bottom:14px;z-index:5;width:min(350px,calc(100% - 28px));padding:13px 15px 14px;border-radius:14px;
  background:rgba(22,27,34,.95);border:1px solid var(--line2);border-left:3px solid var(--cu);box-shadow:0 20px 40px -14px rgba(0,0,0,.7);
  font-size:13px;line-height:1.5;color:#c9d1d9;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);animation:rise .35s cubic-bezier(.2,.8,.2,1) both}
.binfo .bi-n{float:left;width:28px;height:28px;margin:1px 10px 0 0;border-radius:50%;display:grid;place-items:center;background:var(--cu);color:#0D1117;font:700 14px var(--mono)}
.binfo .bi-t{display:block;font:700 18px var(--disp);letter-spacing:.04em;color:var(--text);line-height:1.15;padding-right:24px}
.binfo .bi-s{display:block;color:var(--muted);font-size:11.5px;margin-top:1px}
.binfo p{margin:9px 0 8px;clear:both}
.binfo b{color:#f0c3a5}
.binfo code{font:600 12px var(--mono);background:#0D1117;border:1px solid var(--line);padding:0 5px;border-radius:5px}
.bi-specs{display:flex;flex-wrap:wrap;gap:5px}
.bi-specs span{font:600 11px var(--mono);color:#9fd6f5;padding:3px 8px;border-radius:999px;border:1px solid rgba(0,151,230,.35);background:rgba(0,151,230,.08)}
.bi-x{position:absolute;right:8px;top:6px;width:28px;height:28px;border:0;border-radius:8px;background:transparent;color:var(--muted);font-size:20px;line-height:1}
.bi-x:hover{color:var(--text);background:rgba(255,255,255,.05)}
.bi-go{margin-top:10px}
.stage:has(.binfo:not([hidden])) .hint{opacity:0}
@media (max-width:560px){.hs span,.tbtn span{display:none}.hs{padding:0 4px}.tbtn{padding:0 8px}.hud{max-width:calc(100% - 140px)}.stage-title{display:none}}""")
# tarjetas
rep(".notice{border-color:rgba(251,191,36,.45);background:linear-gradient(180deg,rgba(60,40,8,.5),var(--panel))}",
    ".notice{border-color:rgba(227,179,65,.45);background:linear-gradient(180deg,rgba(60,44,12,.5),var(--panel))}")
rep(".ch{--c:var(--c1);--cg:rgba(34,211,238,.35);", ".ch{--c:var(--c1);--cg:rgba(0,151,230,.35);")
rep(".g-bg{fill:none;stroke:#172233;", ".g-bg{fill:none;stroke:#21262d;")
rep(".g-zone.okz{stroke:rgba(52,211,153,.55)} .g-zone.badz{stroke:rgba(244,63,94,.7)}", ".g-zone.okz{stroke:rgba(63,185,80,.55)} .g-zone.badz{stroke:rgba(248,81,73,.7)}")
rep(".tick{stroke:#2c3d55;stroke-width:2}", ".tick{stroke:#30363d;stroke-width:2}")
rep(".tick.maj{stroke:#587092;stroke-width:3}", ".tick.maj{stroke:#6e7681;stroke-width:3}")
rep(".tl{fill:#71829a;", ".tl{fill:#8b949e;")
rep(".needle circle{fill:#0b1220;", ".needle circle{fill:#0D1117;")
rep(".edit input{width:100%;min-width:0;height:52px;padding:0 12px;border-radius:12px;border:2px solid var(--c);background:#070c15;",
    ".edit input{width:100%;min-width:0;height:52px;padding:0 12px;border-radius:12px;border:2px solid var(--c);background:#0D1117;")
rep(".meta b{color:#cbd5e1;", ".meta b{color:#d0d7de;")
rep(".badge{display:inline-flex;align-items:center;gap:6px;padding:4px 9px;border-radius:999px;font:700 11px var(--mono);letter-spacing:.05em;\n  border:1px solid var(--line2);color:#a9b8cc;",
    ".badge{display:inline-flex;align-items:center;gap:6px;padding:4px 9px;border-radius:999px;font:700 11px var(--mono);letter-spacing:.05em;\n  border:1px solid var(--line2);color:#adbac7;")
rep(".badge.okb{color:#a7f3d0;border-color:rgba(52,211,153,.45);background:rgba(52,211,153,.08)}", ".badge.okb{color:#aff5b4;border-color:rgba(63,185,80,.45);background:rgba(63,185,80,.08)}")
rep(".badge.badb{color:#fecdd3;border-color:rgba(244,63,94,.6);background:rgba(244,63,94,.12);", ".badge.badb{color:#ffc9c4;border-color:rgba(248,81,73,.6);background:rgba(248,81,73,.12);")
rep(".badge.offb{color:#fde68a;border-color:rgba(251,191,36,.45)}", ".badge.offb{color:#f2d58a;border-color:rgba(227,179,65,.45)}")
rep(".mameta b{color:#f0abfc}", ".mameta b{color:#f0b48c}")
rep(".mbar{position:relative;height:16px;margin:16px 0 5px;border-radius:99px;background:#17212f;", ".mbar{position:relative;height:16px;margin:16px 0 5px;border-radius:99px;background:#21262d;")
rep(".mbar .zone{position:absolute;top:0;bottom:0;left:16.667%;width:66.667%;background:rgba(52,211,153,.12);border-left:2px solid rgba(52,211,153,.6);border-right:2px solid rgba(52,211,153,.6)}",
    ".mbar .zone{position:absolute;top:0;bottom:0;left:16.667%;width:66.667%;background:rgba(63,185,80,.12);border-left:2px solid rgba(63,185,80,.6);border-right:2px solid rgba(63,185,80,.6)}")
rep(".mbar.bad .fill{background:#f43f5e;box-shadow:0 0 14px rgba(244,63,94,.6)}", ".mbar.bad .fill{background:var(--bad);box-shadow:0 0 14px rgba(248,81,73,.6)}")
rep(".mod-foot b{font-family:var(--mono);color:#e2e8f0;font-weight:600}", ".mod-foot b{font-family:var(--mono);color:var(--text);font-weight:600}\n.pscale{padding:0 52px}\n.chip small{margin-left:6px;opacity:.65;font-size:10.5px}\n.mod .mbar{margin-top:14px}")
rep(".cal-note b{color:#e2e8f0}", ".cal-note b{color:var(--text)}")
rep(".slider::-webkit-slider-runnable-track{height:10px;border-radius:99px;background:linear-gradient(90deg,var(--c) 0 var(--p),#17212f var(--p) 100%);",
    ".slider::-webkit-slider-runnable-track{height:10px;border-radius:99px;background:linear-gradient(90deg,var(--c) 0 var(--p),#21262d var(--p) 100%);")
rep("background:#0a111c;border:3px solid var(--c);box-shadow:0 0 0 6px var(--cg),0 4px 12px rgba(0,0,0,.6);transition:transform .15s}",
    "background:#0D1117;border:3px solid var(--c);box-shadow:0 0 0 6px var(--cg),0 4px 12px rgba(0,0,0,.6);transition:transform .15s}")
rep(".slider::-moz-range-track{height:10px;border-radius:99px;background:#17212f}", ".slider::-moz-range-track{height:10px;border-radius:99px;background:#21262d}")
rep(".slider::-moz-range-thumb{width:24px;height:24px;border-radius:50%;background:#0a111c;", ".slider::-moz-range-thumb{width:24px;height:24px;border-radius:50%;background:#0D1117;")
rep("font:600 12.5px var(--mono);color:#b6c3d4;transition:all .2s}", "font:600 12.5px var(--mono);color:#b8c2cc;transition:all .2s}")
rep(".chip.on{background:var(--c);color:#081018;", ".chip.on{background:var(--c);color:#0D1117;")
rep(".ch-tag{font:700 13px var(--mono);color:#081018;", ".ch-tag{font:700 13px var(--mono);color:#0D1117;")
rep(".fbtn{height:32px;padding:0 11px;border-radius:10px;border:1px solid rgba(244,63,94,.45);background:rgba(244,63,94,.06);color:#fecdd3;",
    ".fbtn{height:32px;padding:0 11px;border-radius:10px;border:1px solid rgba(248,81,73,.45);background:rgba(248,81,73,.06);color:#ffc9c4;")
rep(".fbtn.okf{border-color:rgba(52,211,153,.45);background:rgba(52,211,153,.06);color:#a7f3d0}", ".fbtn.okf{border-color:rgba(63,185,80,.45);background:rgba(63,185,80,.06);color:#aff5b4}")
rep(".fbtn.on{background:#e11d48;color:#fff;border-color:#e11d48;box-shadow:0 0 16px rgba(244,63,94,.5)}", ".fbtn.on{background:#da3633;color:#fff;border-color:#da3633;box-shadow:0 0 16px rgba(248,81,73,.5)}")
rep(".fbtn.okf.on{background:#059669;border-color:#059669;box-shadow:0 0 16px rgba(52,211,153,.4)}", ".fbtn.okf.on{background:#238636;border-color:#238636;box-shadow:0 0 16px rgba(63,185,80,.4)}")
rep(".seg{display:inline-flex;padding:3px;border-radius:12px;background:#0a111b;", ".seg{display:inline-flex;padding:3px;border-radius:12px;background:#0D1117;")
rep(".seg button.on{background:linear-gradient(135deg,#1d4ed8,#6d28d9);color:#fff;box-shadow:0 4px 14px -4px rgba(99,102,241,.7)}",
    ".seg button.on{background:linear-gradient(135deg,var(--blue),var(--blue2));color:#fff;box-shadow:0 4px 14px -4px rgba(0,151,230,.7)}")
rep(".set-switch{--c:var(--ble);--cg:rgba(96,165,250,.3)}", ".set-switch{--c:var(--ble);--cg:rgba(0,151,230,.3)}")
rep(".tab.on{color:#081018;", ".tab.on{color:#0D1117;")
rep(".box{padding:11px 12px;border-radius:12px;background:#0a111b;", ".box{padding:11px 12px;border-radius:12px;background:#0D1117;")
rep("border:1px solid var(--line2);background:#060b13;font:600 15px var(--mono);outline:none}", "border:1px solid var(--line2);background:#0D1117;font:600 15px var(--mono);outline:none}")
rep(".inrow input:focus,.r-input input:focus{border-color:var(--ble);box-shadow:0 0 0 3px rgba(96,165,250,.2)}", ".inrow input:focus,.r-input input:focus{border-color:var(--ble);box-shadow:0 0 0 3px rgba(0,151,230,.2)}")
rep(".runner{margin-top:12px;padding:14px;border-radius:14px;border:1px solid rgba(96,165,250,.4);background:linear-gradient(180deg,rgba(29,78,216,.12),rgba(10,17,27,.6));",
    ".runner{margin-top:12px;padding:14px;border-radius:14px;border:1px solid rgba(0,151,230,.4);background:linear-gradient(180deg,rgba(0,151,230,.1),rgba(13,17,23,.6));")
rep(".r-bg{stroke:#1a2738}", ".r-bg{stroke:#21262d}")
rep(".r-hint{font-size:13px;color:#93c5fd;", ".r-hint{font-size:13px;color:#8fd3f7;")
rep(".fitbox{margin-top:12px;padding:14px;border-radius:14px;border:1px solid rgba(52,211,153,.4);background:rgba(6,78,59,.18);", ".fitbox{margin-top:12px;padding:14px;border-radius:14px;border:1px solid rgba(63,185,80,.4);background:rgba(35,134,54,.14);")
rep(".tablewrap{margin-top:12px;border:1px solid var(--line);border-radius:12px;overflow:auto;max-height:290px;background:#080e17}", ".tablewrap{margin-top:12px;border:1px solid var(--line);border-radius:12px;overflow:auto;max-height:290px;background:#0D1117}")
rep("th{position:sticky;top:0;background:#0d1622;", "th{position:sticky;top:0;background:#161B22;")
rep(".ph.a{background:rgba(251,191,36,.14);color:#fde68a}", ".ph.a{background:rgba(227,179,65,.14);color:#f2d58a}")
rep(".ph.d{background:rgba(52,211,153,.14);color:#a7f3d0}", ".ph.d{background:rgba(63,185,80,.14);color:#aff5b4}")
rep(".e-ok{color:#86efac} .e-mid{color:#fde68a} .e-bad{color:#fda4af}", ".e-ok{color:#7ee787} .e-mid{color:#f2d58a} .e-bad{color:#ffa198}")
rep(".log{height:180px;overflow:auto;font:12px/1.55 var(--mono);background:#050911;", ".log{height:180px;overflow:auto;font:12px/1.55 var(--mono);background:#0a0d12;")
rep(".log .tx{color:#67e8f9} .log .rx{color:#86efac} .log .sys{color:#94a3b8} .log .err{color:#fda4af}", ".log .tx{color:#5cc8ff} .log .rx{color:#7ee787} .log .sys{color:#8b949e} .log .err{color:#ffa198}")
rep(".guide ol{margin:0;padding-left:20px;color:#c9d4e3;", ".guide ol{margin:0;padding-left:20px;color:#c9d1d9;")
rep(".guide code{font:600 12.5px var(--mono);background:#0a111b;", ".guide code{font:600 12.5px var(--mono);background:#0D1117;")

# ---------------------------------------------------------------- HTML
rep("<div><h1>PLC SIGNAL LAB</h1><small>ESP32 · BLE · LM324</small></div>", "<div><h1>PLC SIGNAL LAB</h1><small>PCB integrada · ESP32 · BLE · 4-20 mA</small></div>")
rep('<section class="stage" id="stage" aria-label="Modelo 3D del módulo">', '<section class="stage" id="stage" aria-label="Modelo 3D de la PCB integrada">')
rep("""    <div class="stage-title"><b>PLC SIGNAL LAB</b><span>Caja · ESP32 · 4-20 mA</span></div>
    <div class="hint" id="hint">Arrastra para girar · pellizca para acercar · toca una borna</div>""",
"""    <div class="stage-tools">
      <button class="tbtn" id="tExplode" type="button" aria-pressed="false" title="Separar los módulos de la placa"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v7M9 7l3 3 3-3M4 14l8 4 8-4M4 18l8 4 8-4"/></svg><span>Vista explotada</span></button>
      <button class="tbtn on" id="tBlocks" type="button" aria-pressed="true" title="Mostrar los bloques de la placa"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v.01M11 12h1v5h1"/></svg><span>Bloques</span></button>
      <button class="tbtn" id="tReset" type="button" title="Volver a la vista inicial" aria-label="Volver a la vista inicial"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4"/></svg></button>
    </div>
    <div class="hotspots" id="hotspots"></div>
    <div class="binfo" id="binfo" hidden></div>
    <div class="stage-title"><b>PLC SIGNAL <em>LAB</em></b><span>PCB integrada · ESP32 · 4-20 mA</span></div>
    <div class="hint" id="hint">Arrastra para girar · pellizca para acercar · toca un bloque o una bornera</div>""")
rep("<small>Estado seguro: J1 0 V · J2 0.5 V · J3 0 V</small>", "<small>Estado seguro: AO1 0 V · AO2 0.5 V · AO3 0 V (lazo ≈ 4 mA)</small>")
rep("""        <li>Mueve el deslizador, usa los atajos o toca el número para escribir el voltaje.</li>
        <li>El valor se queda fijo hasta que lo cambies. <b>PARO</b> pone J1 0 V · J2 0.5 V · J3 0 V.</li>
        <li>El número es el voltaje <b>pedido</b>. Compruébalo con el multímetro y calibra si hace falta.</li>
        <li>El módulo <b>4-20 mA</b> (conectado a J3) muestra la corriente <b>estimada</b> con su calibración. Calíbralo en la pestaña <code>AO3 → 4-20 mA</code>.</li>
      </ol>
      <p class="foot">PWM 5 kHz → filtro RC → LM324 · Web Bluetooth (Chrome / Edge)</p>""",
"""        <li>Mueve el deslizador, usa los atajos o toca el número para escribir el voltaje.</li>
        <li>El valor se queda fijo hasta que lo cambies. <b>PARO</b> pone AO1 0 V · AO2 0.5 V · AO3 0 V (lazo ≈ 4 mA).</li>
        <li>El número es el voltaje <b>pedido</b>. Compruébalo con el multímetro y calibra si hace falta.</li>
        <li>El canal <b>4-20 mA</b> fija la corriente del transmisor V→I moviendo AO3 con su calibración (<code>I = m·V + c</code>). Escribe mA o % (por ejemplo <code>12</code> o <code>50%</code>). Calíbralo en la pestaña <code>AO3 → 4-20 mA</code>.</li>
        <li>En la vista 3D toca los números <b>1-4</b> para ver cada bloque de la PCB, o usa <b>Vista explotada</b>.</li>
      </ol>
      <p class="foot">24 V → LM2596 · PWM 5 kHz → filtro RC → LM324 · V→I 4-20 mA · Web Bluetooth (Chrome / Edge)</p>""")

# ---------------------------------------------------------------- JS: canales y textos
rep("""    color: '#22d3ee', glow: 'rgba(34,211,238,.36)', presets: [0, 2.5, 5, 7.5, 10], cal: [0, 2.5, 5, 7.5, 10], vmaxDef: 10.29 },""",
    """    color: '#0097E6', glow: 'rgba(0,151,230,.36)', presets: [0, 2.5, 5, 7.5, 10], cal: [0, 2.5, 5, 7.5, 10], vmaxDef: 10.29 },""")
rep("""    color: '#fbbf24', glow: 'rgba(251,191,36,.34)', presets: [0.5, 1.5, 2.5, 3.5, 4.5], cal: [0.5, 1.5, 2.5, 3.5, 4.5], vmaxDef: 4.88, faults: true },""",
    """    color: '#E3B341', glow: 'rgba(227,179,65,.34)', presets: [0.5, 1.5, 2.5, 3.5, 4.5], cal: [0.5, 1.5, 2.5, 3.5, 4.5], vmaxDef: 4.88, faults: true,
    zones: [[0, 0.5, 'badz'], [0.5, 4.5, 'okz'], [4.5, 5, 'badz']] },""")
rep("""  { id: 3, name: '0 – 5 V', j: 'J3', gpio: 27, pin: 'pin 14', min: 0, max: 5, safe: 0, gmax: 5,
    color: '#4ade80', glow: 'rgba(74,222,128,.32)',""",
    """  { id: 3, name: '0 – 5 V', j: 'J4', gpio: 27, pin: 'pin 14', min: 0, max: 5, safe: 0, gmax: 5,
    color: '#3FB950', glow: 'rgba(63,185,80,.32)',""")
rep("const MODC = { color: '#e879f9', glow: 'rgba(232,121,249,.32)' };",
    "const MODC = { color: '#D47A46', glow: 'rgba(212,122,70,.34)' };\n"
    "const MAG = { gmax: 24, gsteps: 24, gmaj: 4, unit: 'mA', lbl: 'LAZO EN VIVO', zones: [[0, 3.8, 'badz'], [4, 20, 'okz'], [20.5, 24, 'badz']] };")
rep("const modMA = v => S.mod.m * v + S.mod.c;                       // corriente estimada del módulo con J3 = v",
    "const modMA = v => S.mod.m * v + S.mod.c;                       // corriente del transmisor 4-20 mA con AO3 = v")
rep("if (l === 'SAFE') { toast('Estado seguro aplicado: J1 0 V · J2 0.5 V · J3 0 V', 'warn'); return; }",
    "if (l === 'SAFE') { toast('Estado seguro aplicado: AO1 0 V · AO2 0.5 V · AO3 0 V (lazo ≈ 4 mA)', 'warn'); return; }")
rep("msg = 'Conexión perdida. La ESP32 ya puso las salidas en <b>estado seguro</b> (J1 0 V · J2 0.5 V · J3 0 V).';",
    "msg = 'Conexión perdida. La ESP32 ya puso las salidas en <b>estado seguro</b> (AO1 0 V · AO2 0.5 V · AO3 0 V, lazo ≈ 4 mA).';")
rep("toast('PARO: J1 0 V · J2 0.5 V · J3 0 V', 'warn', 3200);", "toast('PARO: AO1 0 V · AO2 0.5 V · AO3 0 V · lazo ≈ 4 mA', 'warn', 3200);")
rep("La app pone J3 en 0, 1.25, 2.5, 3.75 y 5 V y tú escribes la corriente que marca en cada punto.",
    "La app pone AO3 en 0, 1.25, 2.5, 3.75 y 5 V y tú escribes la corriente que marca en cada punto.")
rep("$('#rPed').textContent = (mod ? 'J3 = ' : '') + fmt(v, 2) + ' V';", "$('#rPed').textContent = (mod ? 'AO3 = ' : '') + fmt(v, 2) + ' V';")
rep("<div>Con J3 = 0 V da", "<div>Con AO3 = 0 V da")
rep("Multímetro en <b>mA</b>, en serie entre <b>OUT</b> del módulo y la carga (o la entrada del PLC).",
    "Multímetro en <b>mA</b>, en serie entre <b>OUT</b> de la bornera 4-20 mA y la carga (o la entrada del PLC).")

# gauge genérico (V o mA)
rep("""function gaugeSVG(d) {
  let ticks = '', labels = '';
  const steps = d.gmax === 10 ? 20 : 10;
  for (let k = 0; k <= steps; k++) {
    const v = d.gmax * k / steps, a = angOf(v, d.gmax), maj = d.gmax === 10 ? k % 4 === 0 : k % 2 === 0;""",
"""function gaugeSVG(d) {
  let ticks = '', labels = '';
  const steps = d.gsteps || (d.gmax === 10 ? 20 : 10), majE = d.gmaj || (d.gmax === 10 ? 4 : 2);
  for (let k = 0; k <= steps; k++) {
    const v = d.gmax * k / steps, a = angOf(v, d.gmax), maj = k % majE === 0;""")
rep("""  let zones = '';
  if (d.faults) {
    zones = `<path class="g-zone badz" d="${arc(100, 100, 93, A0, angOf(0.5, 5))}"/>`
          + `<path class="g-zone okz" d="${arc(100, 100, 93, angOf(0.5, 5) + 1, angOf(4.5, 5) - 1)}"/>`
          + `<path class="g-zone badz" d="${arc(100, 100, 93, angOf(4.5, 5), A1)}"/>`;
  }""",
"""  const zones = (d.zones || []).map(([z0, z1, cls]) =>
    `<path class="g-zone ${cls}" d="${arc(100, 100, 93, angOf(z0, d.gmax) + (z0 > 0 ? 1 : 0), angOf(z1, d.gmax) - (z1 < d.gmax ? 1 : 0))}"/>`).join('');""")
rep("""    <text class="g-val" x="100" y="146">0.00 V</text>
    <text class="g-lbl" x="100" y="162">SALIDA ESTIMADA</text>""",
"""    <text class="g-val" x="100" y="146">0.00 ${d.unit || 'V'}</text>
    <text class="g-lbl" x="100" y="162">${d.lbl || 'SALIDA ESTIMADA'}</text>""")
rep("""        ${d.id === 3 ? '<div class="meta mameta">→ módulo 4-20 mA ≈ <b class="ma">4.00 mA</b></div>' : ''}""",
    """        ${d.id === 3 ? '<div class="meta mameta">→ transmisor 4-20 mA ≈ <b class="ma">4.00 mA</b></div>' : ''}""")
rep("""      <div class="ch-title"><b>${d.name}</b><span>${d.j} · GPIO${d.gpio} · ${d.pin} del LM324</span></div>""",
    """      <div class="ch-title"><b>${d.name}</b><span>Bornera ${d.j} · GPIO${d.gpio} · ${d.pin} del LM324</span></div>""")
rep("""  el.querySelector('.g-fill').setAttribute('stroke-dasharray', (clamp(outTarget(i) / d.gmax, 0, 1) * 100).toFixed(2) + ' 100');
}""", """  el.querySelector('.g-fill').setAttribute('stroke-dasharray', (clamp(outTarget(i) / d.gmax, 0, 1) * 100).toFixed(2) + ' 100');
  if (i === 2) renderMod(bump);
}""")

# tarjeta 4-20 mA: reemplazar modCardHTML … updateModule
a = h.index('function modCardHTML() {'); b = h.index('function buildCards() {')
h = h[:a] + open(modcard, encoding='utf-8').read() + '\n' + h[b:]
rep("""  $('#cards').innerHTML = CH.map(cardHTML).join('') + modCardHTML();
  $('#modCard').addEventListener('pointerdown', () => selectChannel(3, false, true));
  $('#modCal').addEventListener('click', () => {
    if (cal.phase) { toast('Termina o cancela la medición actual', 'warn'); return; }
    cal.i = 3; $('#fitbox').hidden = true; renderCal();
    $('#calCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });""", """  $('#cards').innerHTML = CH.map(cardHTML).join('') + modCardHTML();
  bindModCard();""")
rep("""    if (i < 3 && canSend()) setTimeout(() => openEditor(i), 420);""",
    """    if (canSend()) setTimeout(() => (i < 3 ? openEditor(i) : openModEditor()), 420);""")
rep("""    S.mod.m = +m[1]; S.mod.c = +m[2]; store.set('mod', { m: S.mod.m, c: S.mod.c }); renderCal(); return;""",
    """    S.mod.m = +m[1]; S.mod.c = +m[2]; store.set('mod', { m: S.mod.m, c: S.mod.c }); renderCal(); renderMod(); return;""")
rep("""      toast('Tu ESP32 tiene plc_ble.py ' + S.fw + '. Cópiale la versión 1.1 para guardar la calibración del módulo 4-20 mA.', 'warn', 6500);""",
    """      toast('Tu ESP32 tiene plc_ble.py ' + S.fw + '. Cópiale la versión 1.1 para guardar la calibración del transmisor 4-20 mA.', 'warn', 6500);""")
rep("const renderAll = () => CH.forEach((_, i) => renderCh(i));", "const renderAll = () => { CH.forEach((_, i) => renderCh(i)); renderMod(); };")

# ---------------------------------------------------------------- escena 3D
a = h.index('/* =====================================================================\n   Escena 3D (Three.js)')
b = h.index('/* =====================================================================\n   Ciclo de animación')
v = open(viewer, encoding='utf-8').read()
v = v.replace("'__PCB3D_B64__'", "'" + base64.b64encode(open(binp, 'rb').read()).decode() + "'")
v = v.replace('__PCB3D_MAN__', open(manp).read())
h = h[:a] + v + '\n' + h[b:]
assert 'BOX_B64' not in h and 'PCB_TEX_B64' not in h and 'LOGO_DAIKIN_B64' not in h
open(out, 'w', encoding='utf-8').write(h)
print('ok', len(h))
