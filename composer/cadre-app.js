/* BridgeAI Studios — Bridge Composer, famille des cadres, portiques et dalots : interface (panneau de contrôle, planche, 3D, métré). */
(function () {
  'use strict';
  const C = window.COMP, $ = (q) => document.querySelector(q), KEY = 'bas.cadre.v1';
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const fx = (v, d) => (+v).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const f0 = (v) => fx(Math.round(v), 0), show = (v) => (v === 0 || v ? String(v).replace('.', ',') : '');
  const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
  const setPath = (o, p, v) => { const k = p.split('.'); let a = o; k.slice(0, -1).forEach((x) => { if (a[x] == null || typeof a[x] !== 'object') a[x] = {}; a = a[x]; }); a[k[k.length - 1]] = v; };
  const MOD0 = new URLSearchParams(location.search).get('modele');   // lien depuis l'accueil du Composer : cadre, portique ou dalot
  let S = MOD0 && ['cadre', 'portique', 'dalot'].includes(MOD0) ? C.cadreNormalize(C.cadreDefaults(MOD0 === 'portique' ? null : MOD0)) : (() => { try { const t = localStorage.getItem(KEY); return t ? C.cadreNormalize(JSON.parse(t)) : null; } catch (e) { return null; } })() || C.cadreNormalize(C.cadreDefaults(null));
  let M = null, view = 'plan', zoom = 1;
  const cam = { yaw: -0.62, pitch: 0.42, zoom: 1, panX: 0, panY: 0 };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* stockage indisponible */ } };
  const slug = () => (S.projet.nom || 'cadre').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'cadre';
  const today = () => new Date().toLocaleDateString('fr-FR');
  function download(name, data, type) { const u = URL.createObjectURL(new Blob([data], { type })), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(u); a.remove(); }, 500); }

  /* ───────── Panneau de contrôle ───────── */
  const num = (label, path, unit, note) => `<tr><td>${label}</td><td class="v"><input type="text" inputmode="decimal" data-k="${path}" value="${esc(show(getPath(S, path)))}" aria-label="${esc(label)}"></td><td class="u">${unit || ''}</td></tr>` + (note ? `<tr class="note"><td colspan="3">${note}</td></tr>` : '');
  const sel = (label, path, opts) => { const v = String(getPath(S, path)); return `<tr><td>${label}</td><td class="v" colspan="2"><select data-k="${path}" data-sel="1" aria-label="${esc(label)}">${opts.map(([a, t]) => `<option value="${esc(a)}"${String(a) === v ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></td></tr>`; };
  const chk = (label, path) => `<tr><td>${label}</td><td class="v" colspan="2"><input type="checkbox" data-k="${path}" data-chk="1"${getPath(S, path) ? ' checked' : ''}></td></tr>`;
  const txt = (label, path) => `<tr><td>${label}</td><td class="v" colspan="2"><input type="text" data-k="${path}" data-txt="1" value="${esc(getPath(S, path) || '')}"></td></tr>`;
  const sec = (t, body, open) => `<details class="pcs"${open === false ? '' : ' open'}><summary>${t}</summary><table class="pg"><tbody>${body}</tbody></table></details>`;
  function renderPC() {
    const c = S.cadre, P = c.type === 'portique', t = c.tete;
    let h = `<div class="pch"><b>PANNEAU DE CONTRÔLE</b><small>${esc(M.T.nom)} — ${fx(c.O, 2)} × ${fx(c.H, 2)} m · ${c.blocs > 1 ? c.blocs + ' blocs · ' : ''}L ${fx(c.Lo, 2)} m</small></div>`;
    h += `<details class="pcs" open><summary>Modèles</summary><div class="mods">`
      + `<button type="button" data-mod="portique">Portique 12 m<small>PIPO simple</small></button>`
      + `<button type="button" data-mod="cadre">Grand cadre routier<small>1 ouverture 8 m</small></button>`
      + `<button type="button" data-mod="pietons">Passage piétons / bétail<small>cadre 4 × 3 m</small></button>`
      + `<button type="button" data-mod="dalot">Dalot hydraulique<small>double 2 × 2,00, têtes en U évasé</small></button></div></details>`;
    h += M.warn.map((w) => `<div class="warn">${esc(w)}</div>`).join('');
    h += sec('Ouvrage', txt('Nom du projet', 'projet.nom') + txt('Ouvrage', 'projet.ouvrage')
      + sel('Type', 'cadre.type', [['portique', 'Portique ouvert (semelles)'], ['cadre', 'Cadre fermé (radier)'], ['dalot', 'Dalot hydraulique']])
      + sel('Usage', 'usage', Object.entries(C.CADRE_USAGES))
      + `<tr><td>Nombre d’ouvertures</td><td class="v" colspan="2"><div class="seg">${(P ? [1, 2, 3, 4] : [1, 2, 3, 4, 5, 6]).map((k) => `<button type="button" data-n="${k}" class="${c.n === k ? 'on' : ''}">${k}</button>`).join('')}</div></td></tr>`
      + (P ? '<tr class="note"><td colspan="3">Portique simple ou multiple (1 à 4 ouvertures).</td></tr>' : num('… ou saisir', 'cadre.n', '', 'Cadres et dalots : une ou plusieurs ouvertures (jusqu’à 20 par bloc).'))
      + num('Ouverture libre O', 'cadre.O', 'm') + num('Hauteur libre H', 'cadre.H', 'm') + num('Longueur de l’ouvrage', 'cadre.Lo', 'm') + num('Nombre de plots (joints)', 'cadre.nL', ''));
    h += sec('Épaisseurs et goussets', num('Traverse', 'cadre.et', 'm') + (P ? '' : num('Radier', 'cadre.er', 'm')) + num('Piédroits de rive', 'cadre.ep', 'm') + (c.n > 1 ? num('Piédroits intermédiaires', 'cadre.ei', 'm') : '')
      + num('Gousset supérieur', 'cadre.gs', 'm') + (P ? '' : num('Gousset inférieur', 'cadre.gi', 'm')));
    if (!P) h += sec('Blocs juxtaposés', num('Nombre de blocs', 'cadre.blocs', '', 'Ex. Tanger : 75 ouvertures = 15 blocs de 5 ouvertures.') + num('Joint entre blocs', 'cadre.jb', 'm'), c.blocs > 1 || c.type === 'dalot');
    if (P) h += sec('Semelles', num('Largeur B', 'cadre.sem.B', 'm') + num('Épaisseur', 'cadre.sem.e', 'm') + num('Débord avant (rive)', 'cadre.sem.av', 'm') + num('Gros béton', 'cadre.sem.gb', 'm'));
    h += sec('Têtes', sel('Type de tête', 'cadre.tete.type', [['aile', 'Murs en aile'], ['U', 'Murs en U (droits ou évasés)'], ['soutenement', 'Murs de soutènement (SETRA)'], ['aucune', 'Sans mur de tête']])
      + (t.type === 'U' ? num('Évasement des murs', 'cadre.tete.ev', 'gr') + num('Retour en about (0 : sans)', 'cadre.tete.ret', 'm') + chk('Parafouille', 'cadre.tete.para') + (t.para ? num('Profondeur de parafouille', 'cadre.tete.hp', 'm') : '') : '')
      + (t.type !== 'aucune' ? num('Longueur des murs', 'cadre.tete.La', 'm') + num('Épaisseur du voile', 'cadre.tete.e', 'm') + (t.type !== 'soutenement' ? num('Hauteur en about', 'cadre.tete.H2', 'm') : '')
        + (t.type === 'aile' ? num('Angle avec l’axe', 'cadre.tete.ang', 'gr') : '') + (t.type !== 'U' ? num('Largeur de semelle', 'cadre.tete.B', 'm') + num('Épaisseur de semelle', 'cadre.tete.es', 'm') : '') : ''));
    h += sec('Remblai et dalles de transition', num('Remblai sur traverse', 'cadre.hr', 'm') + num('Chaussée', 'cadre.hc', 'm') + chk('Dalles de transition', 'cadre.dt.on')
      + (c.dt.on ? num('Longueur', 'cadre.dt.L', 'm', 'Toujours appuyée sur un corbeau sortant du piédroit.') + num('Épaisseur', 'cadre.dt.e', 'm') : ''));
    h += sec('Matériaux', txt('Béton', 'hyp.beton') + txt('Aciers', 'hyp.acier'), false);
    $('#pc').innerHTML = h;
  }

  /* ───────── Onglets, vues ───────── */
  function renderBar() {
    const T = [['plan', 'Plan de coffrage'], ['3d', 'Vue 3D'], ['metre', 'Métré & estimation']];
    $('#bar').innerHTML = T.map(([k, l]) => `<button type="button" class="mtab${view === k ? ' on' : ''}" data-view="${k}">${l}</button>`).join('')
      + '<span class="sp"></span><button type="button" class="btn" data-cmd="xls">Excel : détail des calculs + BPDE</button> <button type="button" class="btn" data-cmd="dxf">DXF (calques KLE)</button> <button type="button" class="btn" data-cmd="svg">SVG</button> <button type="button" class="btn" data-cmd="json">Enregistrer</button> <label class="btn" style="margin-bottom:5px">Ouvrir<input type="file" accept=".json" id="openf" hidden></label>';
  }
  function metreHTML() {
    const B = C.cadreBPDE(M), dv = B.devise, ouv = esc((S.projet.ouvrage || S.projet.nom || 'Ouvrage') + ' — ' + M.T.nom + ' ' + fx(S.cadre.O, 2) + ' × ' + fx(S.cadre.H, 2) + ' m');
    let h = `<div class="bpde"><div class="bph"><div><b>BORDEREAU DES PRIX — DÉTAIL ESTIMATIF</b><small>${ouv}</small></div><div><button type="button" class="btn" data-cmd="xls">Excel : détail des calculs + BPDE</button> <button type="button" class="btn" data-cmd="pureset">Prix du modèle</button></div></div>`
      + `<table class="bp"><thead><tr><th>N° PRIX</th><th class="l">DÉSIGNATION</th><th>UNITÉ</th><th>QTÉ</th><th>PU HT (${esc(dv)})</th><th>MONTANT (${esc(dv)})</th><th>%</th></tr></thead><tbody>`;
    B.rub.forEach((r) => {
      h += `<tr class="lot"><td>${r.n}</td><td class="l">${esc(r.t)}</td><td></td><td></td><td></td><td>${f0(r.mt)}</td><td>${fx(100 * r.pct, 1)}</td></tr>`;
      r.lignes.forEach((l) => { const own = S.bpde[l.n] > 0; h += `<tr><td class="mute">${l.n}</td><td class="l">${esc(l.des)}</td><td class="mute">${esc(l.u)}</td><td>${l.u === 'F' || l.u === 'Kg' ? f0(l.q) : fx(l.q, 2)}</td><td class="pu"><input type="text" inputmode="decimal" data-k="bpde.${l.n}" value="${own ? esc(show(S.bpde[l.n])) : ''}" placeholder="${esc(f0(l.def))}"${own ? ' class="own"' : ''}></td><td>${f0(l.mt)}</td><td></td></tr>`; });
    });
    h += `<tr class="grand"><td></td><td class="l">TOTAL HT</td><td></td><td></td><td></td><td>${f0(B.ht)}</td><td>100</td></tr><tr><td></td><td class="l">TVA 20 %</td><td></td><td></td><td></td><td>${f0(B.tva)}</td><td></td></tr><tr class="grand"><td></td><td class="l">TOTAL TTC ARRONDI</td><td></td><td></td><td></td><td>${f0(B.ttc)}</td><td></td></tr></tbody></table>`
      + `<div class="bpk"><div><span>Coût HT au m² d’ouvrage</span><b>${f0(B.parM2)} ${esc(dv)}/m²</b></div><div><span>Surface (largeur × longueur)</span><b>${fx(B.surf, 0)} m²</b><span>${fx(M.W, 2)} m × ${fx(M.Ldeck, 2)} m</span></div><div><span>Total TTC</span><b>${f0(B.ttc)} ${esc(dv)}</b></div></div>`
      + '<p class="hint">Quantités calculées sur l’ouvrage configuré. Prix unitaires par défaut en grisé : saisissez un prix pour le remplacer, videz la case pour revenir au modèle.</p></div>';
    return h;
  }
  function renderView() {
    const host = $('#host'); host.className = view === '3d' ? 'd3' : ''; $('#zoom').style.display = view === 'plan' ? '' : 'none';
    if (view === 'plan') { host.innerHTML = C.cadreSVG(M, {}); host.style.setProperty('--zw', (100 * zoom) + '%'); }
    else if (view === 'metre') host.innerHTML = metreHTML();
    else draw3D();
  }
  function draw3D() { const host = $('#host'), w = Math.max(300, host.clientWidth || 900), h = Math.max(240, host.clientHeight || 600); host.innerHTML = C.render3D(C.cadre3D(M), cam, { width: w, height: h }); }
  function recompute() { M = C.cadreCompute(S); S = M.S; save(); renderPC(); renderBar(); renderView(); }

  /* ───────── Événements ───────── */
  const parse = (v) => { const x = parseFloat(String(v).replace(',', '.')); return isFinite(x) ? x : null; };
  document.addEventListener('change', (ev) => {
    const el = ev.target;
    if (el.id === 'openf' && el.files[0]) { el.files[0].text().then((t) => { try { const o = JSON.parse(t); S = C.cadreNormalize(o.projet || o); recompute(); } catch (e) { alert('Fichier illisible'); } }); return; }
    const k = el.dataset && el.dataset.k; if (!k) return;
    if (el.dataset.chk) setPath(S, k, el.checked);
    else if (el.dataset.sel) { setPath(S, k, el.value); if (k === 'cadre.type' && el.value === 'portique' && S.cadre.n > 4) S.cadre.n = 4; }
    else if (el.dataset.txt) setPath(S, k, el.value);
    else if (k.startsWith('bpde.')) { const x = parse(el.value); if (x > 0) S.bpde[k.slice(5)] = x; else delete S.bpde[k.slice(5)]; }
    else { const x = parse(el.value); if (x == null) { el.value = show(getPath(S, k)); return; } setPath(S, k, x); }
    recompute();
  });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target.dataset && ev.target.dataset.k) ev.target.blur(); });
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.view) { view = b.dataset.view; renderBar(); renderView(); return; }
    if (b.dataset.mod) { S = C.cadreNormalize(C.cadreDefaults(b.dataset.mod === 'portique' ? null : b.dataset.mod)); recompute(); return; }
    if (b.dataset.n) { S.cadre.n = +b.dataset.n; recompute(); return; }
    if (b.dataset.z != null) { const z = +b.dataset.z; zoom = z === 0 ? 1 : Math.max(0.5, Math.min(6, zoom * (z > 0 ? 1.4 : 1 / 1.4))); renderView(); return; }
    const cmd = b.dataset.cmd; if (!cmd) return;
    const ouv = (S.projet.ouvrage || S.projet.nom || 'Ouvrage') + ' — ' + M.T.nom + ' ' + fx(S.cadre.O, 2) + ' × ' + fx(S.cadre.H, 2) + ' m';
    if (cmd === 'xls') download('Metre-BPDE-' + slug() + '.xlsx', C.metreXLSX(M, C.cadreBPDE(M), { ouvrage: ouv, date: today(), labW: 'Largeur totale de l’ouvrage (m)', labL: 'Longueur de l’ouvrage (m)', labS: 'Surface (largeur × longueur)', labC: 'COÛT HT AU m² D’OUVRAGE', params: params() }), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    else if (cmd === 'dxf') download('coffrage-' + slug() + '.dxf', C.sheetsDXF([{ name: 'Plan de coffrage — ' + M.T.nom, svg: C.cadreSVG(M, {}) }]), 'application/dxf');
    else if (cmd === 'svg') download('coffrage-' + slug() + '.svg', '<?xml version="1.0" encoding="UTF-8"?>\n' + C.cadreSVG(M, {}), 'image/svg+xml');
    else if (cmd === 'json') download('cadre-' + slug() + '.json', JSON.stringify({ app: 'BridgeAI Studios — Bridge Composer (cadres)', version: 1, projet: S }, null, 2), 'application/json');
    else if (cmd === 'pureset') { S.bpde = {}; recompute(); }
  });
  function params() {
    const c = S.cadre, g = M.geo;
    return [['Type', M.T.titre], ['Nombre d’ouvertures par bloc', c.n], ['Nombre de blocs', c.blocs], ['Ouverture libre', c.O, 'm'], ['Hauteur libre', c.H, 'm'], ['Longueur de l’ouvrage', c.Lo, 'm'],
      ['Traverse', c.et, 'm'], ['Radier', c.type === 'portique' ? '—' : c.er, 'm'], ['Piédroits de rive', c.ep, 'm'], ['Piédroits intermédiaires', c.ei, 'm'], ['Largeur d’un bloc', g.B, 'm'], ['Hauteur hors tout', g.Ht, 'm'],
      ['Remblai sur traverse', c.hr, 'm'], ['Têtes', c.tete.type], ['Dalles de transition', c.dt.on ? c.dt.L + ' m' : 'non']];
  }
  // 3D : rotation à la souris, molette
  let drag = null;
  $('#host').addEventListener('pointerdown', (ev) => { if (view !== '3d') return; drag = [ev.clientX, ev.clientY, cam.yaw, cam.pitch]; ev.target.setPointerCapture && ev.target.setPointerCapture(ev.pointerId); });
  window.addEventListener('pointermove', (ev) => { if (!drag) return; cam.yaw = drag[2] + (ev.clientX - drag[0]) * 0.008; cam.pitch = Math.max(-1.4, Math.min(1.4, drag[3] + (ev.clientY - drag[1]) * 0.006)); draw3D(); });
  window.addEventListener('pointerup', () => { drag = null; });
  $('#host').addEventListener('wheel', (ev) => { if (view !== '3d') return; ev.preventDefault(); cam.zoom = Math.max(0.3, Math.min(8, cam.zoom * (ev.deltaY < 0 ? 1.12 : 1 / 1.12))); draw3D(); }, { passive: false });
  window.addEventListener('resize', () => { if (view === '3d') draw3D(); });
  const q = new URLSearchParams(location.search).get('modele'); if (q && ['portique', 'cadre', 'pietons', 'dalot'].includes(q)) S = C.cadreNormalize(C.cadreDefaults(q === 'portique' ? null : q));
  recompute();
})();
