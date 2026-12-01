/* =====================================================================
   Idioma (ES / EN)
   · Los textos nuevos usan L('es', 'en').
   · La interfaz existente se traduce en el DOM con el diccionario EN
     (texto exacto en español → inglés) y reglas para textos con números.
   ===================================================================== */
let LANG = store.get('lang', (navigator.language || 'es').toLowerCase().startsWith('en') ? 'en' : 'es');
if (LANG !== 'en' && LANG !== 'es') LANG = 'es';
const L = (es, en) => (LANG === 'en' ? en : es);
const EN = __EN_DICT__;
const EN_RX = __EN_RX__;
const EN_VALUES = new Set(Object.values(EN));
function trEs(s) {
  const k = s.replace(/\s+/g, ' ').trim();
  if (!k || EN_VALUES.has(k)) return null;
  let v = EN[k];
  if (v === undefined) for (const [rx, rep] of EN_RX) { if (rx.test(k)) { v = k.replace(rx, rep); break; } }
  if (v === undefined) { const m = k.match(/^([·→←✕]) (.+)$/); if (m) { const r = trEs(m[2]); if (r) v = m[1] + ' ' + r.trim(); } }
  if (v === undefined) return null;
  const lead = s.match(/^\s*/)[0], trail = s.match(/\s*$/)[0];
  return lead + v + trail;
}
const I18N_ATTRS = ['placeholder', 'aria-label', 'title'];
const i18nText = new Map();                                      // nodo de texto → { es, set }
const i18nAttr = new Map();                                      // elemento → { attr: { es, set } }
let i18nBusy = false;
function i18nSkip(el) {
  for (let e = el; e && e !== document.body; e = e.parentElement) {
    if (e.hasAttribute && (e.hasAttribute('data-noi18n') || e.hasAttribute('data-en'))) return true;
    if (e.tagName === 'SCRIPT' || e.tagName === 'STYLE' || e.tagName === 'CANVAS') return true;
  }
  return false;
}
function i18nNode(n) {
  if (n.nodeType === 3) {
    if (!n.nodeValue.trim() || i18nSkip(n.parentElement)) return;
    let rec = i18nText.get(n);
    if (!rec || n.nodeValue !== rec.set) { rec = { es: n.nodeValue, set: null }; i18nText.set(n, rec); }
    const want = LANG === 'en' ? (trEs(rec.es) || rec.es) : rec.es;
    if (n.nodeValue !== want) n.nodeValue = want;
    rec.set = want;
    return;
  }
  if (n.nodeType !== 1 || i18nSkip(n)) {
    if (n.nodeType === 1 && n.hasAttribute('data-en')) i18nHtml(n);
    if (n.nodeType === 1) n.querySelectorAll && n.querySelectorAll('[data-en]').forEach(i18nHtml);
    return;
  }
  I18N_ATTRS.forEach(a => {
    if (!n.hasAttribute(a)) return;
    let m = i18nAttr.get(n); if (!m) { m = {}; i18nAttr.set(n, m); }
    const cur = n.getAttribute(a);
    if (!m[a] || cur !== m[a].set) m[a] = { es: cur, set: null };
    const want = LANG === 'en' ? (trEs(m[a].es) || m[a].es) : m[a].es;
    if (cur !== want) n.setAttribute(a, want);
    m[a].set = want;
  });
  n.childNodes.forEach(i18nNode);
}
function i18nHtml(el) {
  if (el.dataset.es === undefined) el.dataset.es = el.innerHTML;
  const want = LANG === 'en' ? el.dataset.en : el.dataset.es;
  if (el.innerHTML !== want) el.innerHTML = want;
}
function i18nAll() {
  i18nBusy = true;
  i18nNode(document.body);
  document.querySelectorAll('[data-en]').forEach(i18nHtml);
  for (const n of i18nText.keys()) if (!n.isConnected) i18nText.delete(n);
  for (const n of i18nAttr.keys()) if (!n.isConnected) i18nAttr.delete(n);
  document.title = L('PLC Signal Lab · ESP32', 'PLC Signal Lab · ESP32');
  i18nBusy = false;
}
const i18nObs = new MutationObserver(muts => {
  if (i18nBusy) return;
  i18nBusy = true;
  for (const m of muts) {
    if (m.type === 'characterData') i18nNode(m.target);
    else if (m.type === 'attributes') { if (I18N_ATTRS.includes(m.attributeName)) i18nNode(m.target); }
    else m.addedNodes.forEach(i18nNode);
  }
  i18nBusy = false;
});
function setLang(l, save) {
  LANG = l === 'en' ? 'en' : 'es';
  if (save) store.set('lang', LANG);
  document.documentElement.lang = LANG;
  $$('#langSw button').forEach(b => { b.classList.toggle('on', b.dataset.l === LANG); b.setAttribute('aria-pressed', b.dataset.l === LANG ? 'true' : 'false'); });
  i18nAll();
  if (typeof onLangChange === 'function') onLangChange();
}
