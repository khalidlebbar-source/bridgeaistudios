/* BridgeAI Studios — assistant vocal (navigateur)
 * Bouton micro flottant, visible seulement pour le propriétaire :
 *  - ouvrir une fois une page du site avec « ?assistant » à la fin de l'adresse, puis saisir le code d'accès ;
 *  - ou être connecté à l'espace privé.
 * Reconnaissance et synthèse vocales du navigateur (Chrome, Edge, Safari). Réponses : /api/assistant (Claude).
 */
(function () {
  'use strict';
  if (window.__basAssistant) return;
  window.__basAssistant = true;

  const LS = { on: 'bas-va-on', code: 'bas-va-code', mode: 'bas-va-mode', voix: 'bas-va-voix' };
  const SS = { hist: 'bas-va-hist', open: 'bas-va-open' };
  const store = {
    get(k, s) { try { return (s ? sessionStorage : localStorage).getItem(k); } catch (e) { return null; } },
    set(k, v, s) { try { (s ? sessionStorage : localStorage).setItem(k, v); } catch (e) { /* stockage indisponible */ } },
    del(k, s) { try { (s ? sessionStorage : localStorage).removeItem(k); } catch (e) { /* idem */ } },
  };

  const params = new URLSearchParams(location.search);
  if (params.has('assistant')) {
    if (params.get('assistant') === 'off') { store.del(LS.on); store.del(LS.code); return; }
    store.set(LS.on, '1');
  }
  if (store.get(LS.on) !== '1') return;

  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const synth = window.speechSynthesis;
  let hist = [];
  try { hist = JSON.parse(store.get(SS.hist, true) || '[]'); } catch (e) { hist = []; }
  let mode = store.get(LS.mode) || 'go';        // 'go' : envoi au mot « go » ; 'auto' : envoi en fin de phrase
  let voixOn = store.get(LS.voix) !== '0';
  let rec = null, listening = false, buffer = '', busy = false;

  /* ───────── styles ───────── */
  const css = `
  #va-btn{position:fixed;left:18px;bottom:18px;z-index:2147483000;width:54px;height:54px;border-radius:50%;border:0;cursor:pointer;
    background:#1a1e2e;color:#fff;box-shadow:0 4px 16px rgba(0,0,0,.3);display:flex;align-items:center;justify-content:center;transition:transform .15s}
  #va-btn:hover{transform:scale(1.06)}
  #va-btn.ecoute{background:#c0392b;animation:va-pulse 1.2s infinite}
  #va-btn.pense{background:#2d6be4}
  #va-btn.parle{background:#1ab8a0}
  @keyframes va-pulse{0%{box-shadow:0 0 0 0 rgba(192,57,43,.5)}70%{box-shadow:0 0 0 14px rgba(192,57,43,0)}100%{box-shadow:0 0 0 0 rgba(192,57,43,0)}}
  #va-pan{position:fixed;left:18px;bottom:82px;z-index:2147483000;width:380px;max-width:calc(100vw - 36px);max-height:min(560px,calc(100vh - 110px));
    background:#fff;color:#1a1e2e;border:1px solid #d9dce3;border-radius:12px;box-shadow:0 10px 32px rgba(0,0,0,.22);display:none;flex-direction:column;
    font:14px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
  #va-pan.ouvert{display:flex}
  #va-pan header{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid #eceef2;font-weight:600}
  #va-pan header span{flex:1}
  #va-pan header button{border:0;background:none;cursor:pointer;color:#5a6275;font-size:13px;padding:2px 6px;border-radius:6px}
  #va-pan header button:hover{background:#f1f2f5}
  #va-log{flex:1;overflow-y:auto;padding:10px 12px;display:flex;flex-direction:column;gap:8px}
  .va-m{padding:8px 10px;border-radius:10px;max-width:92%;white-space:pre-wrap;word-wrap:break-word}
  .va-q{align-self:flex-end;background:#e8eefc}
  .va-a{align-self:flex-start;background:#f4f5f7}
  .va-a .va-act{display:block;margin-top:6px;font-size:12px;color:#1a7f6e}
  .va-e{align-self:center;color:#b03a2e;font-size:13px;text-align:center}
  .va-i{align-self:flex-end;color:#8892a4;font-style:italic}
  #va-pan form{display:flex;gap:6px;padding:10px 12px;border-top:1px solid #eceef2}
  #va-pan input{flex:1;min-width:0;border:1px solid #d9dce3;border-radius:8px;padding:8px 10px;font:inherit}
  #va-pan form button{border:0;border-radius:8px;background:#1a1e2e;color:#fff;padding:0 12px;cursor:pointer;font:inherit}
  #va-pan .va-opt{display:flex;gap:12px;flex-wrap:wrap;padding:0 12px 10px;font-size:12px;color:#5a6275}
  #va-pan .va-opt label{display:flex;align-items:center;gap:4px;cursor:pointer}
  .va-hl{outline:2px solid #1ab8a0!important;outline-offset:1px;transition:outline-color 1s}
  @media (max-width:760px){#va-pan{left:8px;right:8px;width:auto;max-width:none;bottom:78px}#va-btn{left:12px;bottom:12px}}
  @media print{#va-btn,#va-pan{display:none!important}}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  const MIC = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0"/><line x1="12" y1="17" x2="12" y2="22"/></svg>';

  /* ───────── interface ───────── */
  const btn = document.createElement('button');
  btn.id = 'va-btn'; btn.type = 'button'; btn.innerHTML = MIC;
  btn.title = 'Assistant vocal — clic : parler · clic droit : ouvrir le panneau · glisser : déplacer';
  const pan = document.createElement('div');
  pan.id = 'va-pan';
  pan.innerHTML = `<header><span>Assistant BridgeAI</span><button type="button" data-a="stop" title="Arrêter la voix">■ Voix</button><button type="button" data-a="clear" title="Effacer la conversation">Effacer</button><button type="button" data-a="close" title="Fermer">✕</button></header>
    <div id="va-log"></div>
    <form><input id="va-in" autocomplete="off" placeholder="Écrire ou dicter…"><button type="submit">Envoyer</button></form>
    <div class="va-opt">
      <label><input type="radio" name="va-mode" value="go"> envoi au mot « go »</label>
      <label><input type="radio" name="va-mode" value="auto"> envoi en fin de phrase</label>
      <label><input type="checkbox" id="va-voix"> réponse lue</label>
    </div>`;
  document.body.appendChild(pan); document.body.appendChild(btn);
  const log = pan.querySelector('#va-log'), inp = pan.querySelector('#va-in');
  pan.querySelectorAll('input[name=va-mode]').forEach((r) => { r.checked = r.value === mode; r.onchange = () => { mode = r.value; store.set(LS.mode, mode); }; });
  const cbVoix = pan.querySelector('#va-voix'); cbVoix.checked = voixOn;
  cbVoix.onchange = () => { voixOn = cbVoix.checked; store.set(LS.voix, voixOn ? '1' : '0'); if (!voixOn) stopVoix(); };

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (s) => esc(s).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
  function bulle(cls, html) { const d = document.createElement('div'); d.className = 'va-m ' + cls; d.innerHTML = html; log.appendChild(d); log.scrollTop = log.scrollHeight; return d; }
  function etat(s) { btn.className = s || ''; }
  function ouvrir(o) { pan.classList.toggle('ouvert', o); store.set(SS.open, o ? '1' : '0', true); if (o) log.scrollTop = log.scrollHeight; }
  function render() {
    log.innerHTML = '';
    if (!hist.length) bulle('va-a', SR ? 'Clique sur le micro et parle. En mode « go », termine ta demande par « go » (ou reclique sur le micro).' : 'La dictée n’est pas disponible dans ce navigateur (utilise Chrome, Edge ou Safari). Tu peux écrire ici.');
    hist.forEach((h) => { bulle('va-q', fmt(h.q)); bulle('va-a', fmt(h.a) + (h.act ? `<span class="va-act">${esc(h.act)}</span>` : '')); });
  }
  render();
  if (store.get(SS.open, true) === '1') ouvrir(true);

  pan.addEventListener('click', (e) => {
    const a = e.target.closest('button[data-a]'); if (!a) return;
    if (a.dataset.a === 'close') { ouvrir(false); stopEcoute(); }
    if (a.dataset.a === 'stop') stopVoix();
    if (a.dataset.a === 'clear') { hist = []; store.del(SS.hist, true); render(); }
  });
  pan.querySelector('form').onsubmit = (e) => { e.preventDefault(); const t = inp.value.trim(); if (t) { inp.value = ''; envoyer(t); } };
  /* bouton déplaçable : glisser-déposer (souris ou doigt), position gardée d'une visite à l'autre */
  (function () {
    const K = 'va-pos', S = 54, M = 6;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const placePan = () => { const r = btn.getBoundingClientRect(), w = Math.min(380, innerWidth - 16);
      pan.style.left = clamp(r.left, 8, innerWidth - w - 8) + 'px'; pan.style.right = 'auto';
      if (r.top > innerHeight / 2) { pan.style.bottom = (innerHeight - r.top + 10) + 'px'; pan.style.top = 'auto'; }
      else { pan.style.top = (r.bottom + 10) + 'px'; pan.style.bottom = 'auto'; } };
    const put = (x, y) => { x = clamp(x, M, innerWidth - S - M); y = clamp(y, M, innerHeight - S - M);
      btn.style.left = x + 'px'; btn.style.top = y + 'px'; btn.style.bottom = 'auto'; btn.style.right = 'auto'; placePan(); };
    let saved = null; try { saved = JSON.parse(localStorage.getItem(K)); } catch (e) {}
    if (saved && isFinite(saved.x) && isFinite(saved.y)) put(saved.x * innerWidth, saved.y * innerHeight);
    addEventListener('resize', () => { if (btn.style.top) { const r = btn.getBoundingClientRect(); put(r.left, r.top); } });
    let d = null, moved = false;
    btn.style.touchAction = 'none';
    btn.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; const r = btn.getBoundingClientRect(); d = { dx: e.clientX - r.left, dy: e.clientY - r.top, x0: e.clientX, y0: e.clientY }; moved = false; btn.setPointerCapture(e.pointerId); });
    btn.addEventListener('pointermove', (e) => { if (!d) return; if (!moved && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 6) return; moved = true; btn.style.cursor = 'grabbing'; btn.style.transition = 'none'; put(e.clientX - d.dx, e.clientY - d.dy); });
    btn.addEventListener('pointerup', () => { if (!d) return; d = null; btn.style.cursor = ''; btn.style.transition = '';
      if (moved) { const r = btn.getBoundingClientRect(); try { localStorage.setItem(K, JSON.stringify({ x: r.left / innerWidth, y: r.top / innerHeight })); } catch (e) {} } });
    btn.addEventListener('click', (e) => { if (moved) { e.stopImmediatePropagation(); e.preventDefault(); moved = false; } }, true);
    btn.addEventListener('dblclick', (e) => { if (!e.altKey) return; try { localStorage.removeItem(K); } catch (x) {} btn.style.cssText = ''; pan.style.cssText = ''; });
  })();
  btn.addEventListener('contextmenu', (e) => { e.preventDefault(); ouvrir(!pan.classList.contains('ouvert')); });
  btn.addEventListener('click', () => {
    ouvrir(true);
    if (busy) return;
    if (listening) { finEcoute(true); return; }
    stopVoix();
    if (!SR) { inp.focus(); return; }
    ecouter();
  });

  /* ───────── synthèse vocale ───────── */
  let voix = null;
  function choisirVoix() {
    if (!synth) return;
    const v = synth.getVoices().filter((x) => /^fr(-|_|$)/i.test(x.lang));
    const rang = (x) => (/natural|online|neural/i.test(x.name) ? 0 : /google/i.test(x.name) ? 1 : /amélie|amelie|thomas|audrey|aurélie|denise|henri|marie/i.test(x.name) ? 2 : 3) + (/fr-fr/i.test(x.lang) ? 0 : 0.5);
    voix = v.sort((a, b) => rang(a) - rang(b))[0] || null;
  }
  if (synth) { choisirVoix(); synth.onvoiceschanged = choisirVoix; }
  function dire(t, fin) {
    if (!synth || !voixOn || !t) { if (fin) fin(); return; }
    synth.cancel();
    // découpe en phrases : Chrome coupe les énoncés longs
    const morceaux = String(t).match(/[^.!?;]+[.!?;]?/g) || [t];
    let i = 0;
    etat('parle');
    const suivant = () => {
      if (i >= morceaux.length) { etat(''); if (fin) fin(); return; }
      const u = new SpeechSynthesisUtterance(morceaux[i++].trim());
      u.lang = (voix && voix.lang) || 'fr-FR'; if (voix) u.voice = voix; u.rate = 1.05;
      u.onend = suivant; u.onerror = () => { etat(''); };
      synth.speak(u);
    };
    suivant();
  }
  function stopVoix() { if (synth) synth.cancel(); if (!listening && !busy) etat(''); }

  /* ───────── reconnaissance vocale ───────── */
  let interim = null;
  const GO = /(?:^|[\s,.;!?])(go|gô|gau|gogo|go go)[\s.!?]*$/i;
  function ecouter() {
    buffer = '';
    rec = new SR();
    rec.lang = 'fr-FR'; rec.interimResults = true; rec.continuous = mode === 'go'; rec.maxAlternatives = 1;
    rec.onresult = (e) => {
      let tmp = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) buffer += (buffer ? ' ' : '') + r[0].transcript.trim(); else tmp += r[0].transcript;
      }
      const vu = (buffer + ' ' + tmp).trim();
      if (!interim) interim = bulle('va-i', '');
      interim.textContent = vu || '…';
      log.scrollTop = log.scrollHeight;
      if (mode === 'go' && GO.test(buffer)) { buffer = buffer.replace(GO, '').trim(); finEcoute(true); }
    };
    rec.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      bulle('va-e', e.error === 'not-allowed' ? 'Micro refusé : autorise le micro pour ce site.' : 'Micro : ' + esc(e.error));
      listening = false; etat('');
    };
    rec.onend = () => {
      if (!listening) return;
      if (mode === 'go') { try { rec.start(); } catch (err) { finEcoute(true); } return; }   // Chrome s'arrête seul après un silence
      finEcoute(true);
    };
    try { rec.start(); listening = true; etat('ecoute'); } catch (err) { bulle('va-e', 'Micro indisponible.'); }
  }
  function finEcoute(envoi) {
    listening = false;
    try { rec && rec.stop(); } catch (e) { /* déjà arrêté */ }
    if (interim) { interim.remove(); interim = null; }
    etat('');
    const t = buffer.trim(); buffer = '';
    if (envoi && t) envoyer(t);
  }
  function stopEcoute() { if (listening) finEcoute(false); }

  /* ───────── lecture de la page ───────── */
  function visible(el) { return !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length) && getComputedStyle(el).visibility !== 'hidden'; }
  function txt(el) { return el ? el.textContent.replace(/\s+/g, ' ').trim() : ''; }
  function txtSp(el) { return el ? [...el.childNodes].map((n) => n.textContent).join(' ').replace(/\s+/g, ' ').trim() : ''; }
  function libelle(el) {
    if (el.id) { const l = document.querySelector('label[for="' + CSS.escape(el.id) + '"]'); if (l) return txtSp(l); }
    const pl = el.closest('label'); if (pl) { const c = pl.cloneNode(true); c.querySelectorAll('input,select,textarea,option').forEach((x) => x.remove()); const t = txt(c); if (t) return t; }
    if (el.getAttribute('aria-label')) return el.getAttribute('aria-label');
    const td = el.closest('td,th');
    if (td) {
      const tr = td.parentElement, tab = td.closest('table'), idx = [...tr.children].indexOf(td);
      const th = tab && tab.querySelector('thead tr') ? tab.querySelector('thead tr').children[idx] : null;
      const ligne = txt(tr.children[0]) && tr.children[0] !== td ? txt(tr.children[0]) : 'ligne ' + ([...tr.parentElement.children].indexOf(tr) + 1);
      return (th ? txt(th) + ' — ' : '') + ligne;
    }
    if (el.placeholder) return el.placeholder;
    if (el.title) return el.title;
    const prev = el.previousElementSibling; if (prev && txt(prev).length < 80) return txt(prev);
    return el.name || '';
  }
  let compteur = 0;
  function champs() {
    const out = [];
    document.querySelectorAll('input,select,textarea').forEach((el) => {
      if (out.length >= 200 || el.closest('#va-pan')) return;
      const ty = (el.type || '').toLowerCase();
      if (['hidden', 'file', 'submit', 'button', 'reset', 'image', 'password'].includes(ty) || el.disabled || el.readOnly || !visible(el)) return;
      let id = el.id;
      if (!id) { id = el.dataset.vaId || (el.dataset.vaId = 'va' + (++compteur)); }
      const c = { id, label: libelle(el), type: el.tagName === 'SELECT' ? 'liste' : ty === 'checkbox' ? 'case' : ty === 'radio' ? 'radio' : ty || 'texte' };
      if (ty === 'checkbox' || ty === 'radio') c.value = el.checked ? 'oui' : 'non'; else c.value = el.value;
      if (el.tagName === 'SELECT') c.options = [...el.options].map((o) => o.text.trim());
      out.push(c);
    });
    return out;
  }
  function trouver(id) { return document.getElementById(id) || document.querySelector('[data-va-id="' + CSS.escape(id) + '"]'); }
  const norm = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  function poser(el, v) {
    const ty = (el.type || '').toLowerCase();
    if (el.tagName === 'SELECT') {
      const n = norm(v), opts = [...el.options];
      const o = opts.find((x) => norm(x.value) === n || norm(x.text) === n) || opts.find((x) => norm(x.text).includes(n) || n.includes(norm(x.text)));
      if (!o) return false;
      el.value = o.value;
    } else if (ty === 'checkbox' || ty === 'radio') {
      el.checked = /^(oui|vrai|true|1|coch)/i.test(String(v).trim());
    } else {
      let val = String(v);
      if (ty === 'number') val = val.replace(/\s/g, '').replace(',', '.');
      const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value');
      if (setter && setter.set) setter.set.call(el, val); else el.value = val;
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.classList.add('va-hl'); setTimeout(() => el.classList.remove('va-hl'), 2500);
    return true;
  }
  function textePage() {
    const main = document.querySelector('main') || document.body;
    const c = main.cloneNode(true);
    c.querySelectorAll('script,style,noscript,svg,#va-pan,#va-btn,nav,footer').forEach((x) => x.remove());
    return (c.innerText || c.textContent || '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, 5000);
  }

  /* ───────── échange avec le serveur ───────── */
  async function envoyer(texte, retry) {
    if (busy) return;
    busy = true; etat('pense');
    const q = bulle('va-q', fmt(texte));
    const attente = bulle('va-i', 'Réflexion…');
    const ch = champs();
    let r, j;
    try {
      r = await fetch('/api/assistant', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-Assistant-Code': store.get(LS.code) || '' },
        body: JSON.stringify({
          text: texte, champs: ch,
          page: { path: location.pathname, title: document.title, h1: txt(document.querySelector('h1')), texte: textePage() },
          history: hist.slice(-8).map((h) => ({ q: h.q, a: h.a })),
        }),
      });
      j = await r.json().catch(() => ({}));
    } catch (e) { j = { error: 'Connexion impossible' }; }
    attente.remove(); busy = false; etat('');

    if (r && r.status === 401 && !retry) {
      q.remove();
      const code = window.prompt('Code d’accès de l’assistant :');
      if (code) { store.set(LS.code, code.trim()); return envoyer(texte, true); }
      bulle('va-e', 'Code d’accès requis.'); return;
    }
    if (!r || !r.ok) {
      if (r && r.status === 401) store.del(LS.code);
      bulle('va-e', esc(j.error || 'Erreur ' + (r ? r.status : ''))); return;
    }

    const faits = [], rates = [];
    (j.remplir || []).forEach((f) => { const el = trouver(f.champ); const c = ch.find((x) => x.id === f.champ); (el && poser(el, f.valeur) ? faits : rates).push((c && c.label ? c.label : f.champ) + ' = ' + f.valeur); });
    let act = '';
    if (faits.length) act += '✓ ' + faits.length + ' champ' + (faits.length > 1 ? 's' : '') + ' rempli' + (faits.length > 1 ? 's' : '') + ' : ' + faits.join(' ; ');
    if (rates.length) act += (act ? '\n' : '') + '✗ non rempli : ' + rates.join(' ; ');
    if (j.aller_a) act += (act ? '\n' : '') + '→ ouverture de ' + j.aller_a;
    bulle('va-a', fmt(j.message || '') + (act ? `<span class="va-act">${esc(act)}</span>` : ''));
    hist.push({ q: texte, a: j.message || '', act });
    hist = hist.slice(-20);
    store.set(SS.hist, JSON.stringify(hist), true);

    dire(j.oral || j.message, () => {
      if (j.aller_a && j.aller_a !== location.pathname) { store.set(SS.open, '1', true); location.href = j.aller_a; }
    });
  }
})();
