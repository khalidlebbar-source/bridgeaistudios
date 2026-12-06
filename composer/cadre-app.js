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
  /* la carte : une étape à la fois, choix visuel puis cotes — sans rappel des autres familles */
  let step = 'ouv';
  const TETE_SK = {
    aile: '<path d="M20 8h20v14H20z" class="b"/><path d="M20 8L6 2v6l14 14M40 8l14-6v6L40 22" class="b"/>',
    U: '<path d="M20 8h20v14H20z" class="b"/><path d="M20 8L14 0h3l6 8M40 8l6-8h-3l-6 8" class="b"/><path d="M14 0h-5M46 0h5" class="b"/>',
    soutenement: '<path d="M20 8h20v14H20z" class="b"/><path d="M4 6h52v3H4z" class="b"/>',
    aucune: '<path d="M20 8h20v14H20z" class="b"/>',
  };
  const tsvg = (k) => `<svg viewBox="0 0 60 24" aria-hidden="true">${TETE_SK[k]}</svg>`;
  function renderPC() {
    const c = S.cadre, P = c.type === 'portique', t = c.tete, D = c.type === 'dalot';
    const STEPS = [['ouv', 'Ouvrage'], ['str', 'Structure'], ['tete', 'Têtes'], ['rem', 'Remblai'], ['mat', 'Matériaux']];
    let h = `<div class="pch"><b>${esc(P ? 'PORTIQUE' : D ? 'DALOT HYDRAULIQUE' : 'CADRE')}</b><small>${c.n > 1 ? c.n + ' × ' : ''}${fx(c.O, 2)} × ${fx(c.H, 2)} m · ${c.blocs > 1 ? c.blocs + ' blocs · ' : ''}L ${fx(c.Lo, 2)} m</small></div>`;
    h += '<div class="pcstep">' + STEPS.map(([k, l], i) => `<button type="button" data-step="${k}" class="${k === step ? 'on' : ''}"><i>${i + 1}</i>${l}</button>`).join('') + '</div>';
    h += M.warn.map((w) => `<div class="warn">${esc(w)}</div>`).join('');
    const box = (body) => `<div class="pcs"><table class="pg"><tbody>${body}</tbody></table></div>`;
    if (step === 'ouv') h += box(txt('Nom du projet', 'projet.nom') + txt('Ouvrage', 'projet.ouvrage') + (D ? '' : sel('Usage', 'usage', Object.entries(C.CADRE_USAGES).filter(([k]) => k !== 'hydraulique')))
      + `<tr><td>Nombre d’ouvertures</td><td class="v" colspan="2"><div class="seg">${(P ? [1, 2, 3, 4] : [1, 2, 3, 4, 5, 6]).map((k) => `<button type="button" data-n="${k}" class="${c.n === k ? 'on' : ''}">${k}</button>`).join('')}</div></td></tr>`
      + (P ? '' : num('… ou saisir', 'cadre.n', ''))
      + num('Ouverture libre O', 'cadre.O', 'm') + num('Hauteur libre H', 'cadre.H', 'm') + num('Longueur de l’ouvrage', 'cadre.Lo', 'm') + num('Biais φ (100 = droit)', 'cadre.biais', 'gr') + num('Nombre de plots', 'cadre.nL', '')
      + (P ? '' : num('Blocs juxtaposés', 'cadre.blocs', '', 'Ex. Tanger : 75 ouvertures = 15 blocs de 5 ouvertures.') + (c.blocs > 1 ? num('Joint entre blocs', 'cadre.jb', 'm') : '')));
    if (step === 'str') h += box('<tr class="grp"><td colspan="3">Épaisseurs</td></tr>' + num('Traverse', 'cadre.et', 'm') + (P ? '' : num('Radier', 'cadre.er', 'm')) + num('Piédroits de rive', 'cadre.ep', 'm') + (c.n > 1 ? num('Piédroits intermédiaires', 'cadre.ei', 'm') : '')
      + '<tr class="grp"><td colspan="3">Goussets</td></tr>' + num('Gousset supérieur', 'cadre.gs', 'm') + (P ? '' : num('Gousset inférieur', 'cadre.gi', 'm'))
      + (P ? '<tr class="grp"><td colspan="3">Semelles</td></tr>' + num('Largeur B', 'cadre.sem.B', 'm') + num('Épaisseur', 'cadre.sem.e', 'm') + num('Débord avant (rive)', 'cadre.sem.av', 'm') + num('Gros béton', 'cadre.sem.gb', 'm') : '')
      + '<tr class="grp"><td colspan="3">Parapets en tête de traverse</td></tr>' + chk('Parapets', 'cadre.par.on') + (c.par && c.par.on ? num('Épaisseur', 'cadre.par.e', 'm') : ''));
    if (step === 'tete') {
      h += '<div class="pctile">' + [['aile', 'Murs en aile'], ['U', D ? 'U évasé' : 'Murs en U'], ['soutenement', 'Soutènement'], ['aucune', 'Sans tête']].map(([k, l]) => `<button type="button" data-tete="${k}" class="${t.type === k ? 'on' : ''}">${tsvg(k)}<span>${l}</span></button>`).join('') + '</div>';
      if (t.type !== 'aucune') h += box(num('Longueur des murs', 'cadre.tete.La', 'm') + num('Épaisseur du voile', 'cadre.tete.e', 'm') + (t.type !== 'soutenement' ? num('Hauteur en about', 'cadre.tete.H2', 'm') : '')
        + (t.type === 'aile' ? num('Angle avec l’axe', 'cadre.tete.ang', 'gr') : '')
        + (t.type === 'U' ? num('Évasement', 'cadre.tete.ev', 'gr') + num('Retour en about (0 : sans)', 'cadre.tete.ret', 'm') + chk('Parafouille', 'cadre.tete.para') + (t.para ? num('Profondeur de parafouille', 'cadre.tete.hp', 'm') : '') : '')
        + (t.type !== 'U' ? num('Largeur de semelle', 'cadre.tete.B', 'm', t.type === 'aile' ? 'Côté ouvrage ; la semelle se réduit vers l’about.' : '') + num('Épaisseur de semelle', 'cadre.tete.es', 'm') : ''));
    }
    if (step === 'rem') h += box(num('Remblai sur traverse', 'cadre.hr', 'm') + num('Chaussée', 'cadre.hc', 'm') + chk('Dalles de transition', 'cadre.dt.on')
      + (c.dt.on ? num('Longueur', 'cadre.dt.L', 'm', 'Sur corbeau, arase à la naissance du gousset.') + num('Épaisseur', 'cadre.dt.e', 'm') : ''));
    if (step === 'mat') h += box(txt('Béton', 'hyp.beton') + txt('Aciers', 'hyp.acier'));
    $('#pc').innerHTML = h;
  }

  /* ───────── Onglets, vues ───────── */
  function renderBar() {
    const T = [['plan', 'Plan de coffrage']].concat(S.cadre.type !== 'portique' ? [['ferr', 'Plan de ferraillage']] : [], [['3d', 'Vue 3D'], ['metre', 'Métré & estimation']]);
    if (view === 'ferr' && S.cadre.type === 'portique') view = 'plan';
    $('#bar').innerHTML = T.map(([k, l]) => `<button type="button" class="mtab${view === k ? ' on' : ''}" data-view="${k}">${l}</button>`).join('')
      + '<span class="sp"></span><a class="btn" href="composer.html">Nouveau</a> <label class="btn" style="margin-bottom:5px">Ouvrir<input type="file" accept=".json" id="openf" hidden></label> <button type="button" class="btn" data-cmd="json">Enregistrer</button> <button type="button" class="btn" data-cmd="jsonAs">Enregistrer sous</button> <span class="sep"></span><button type="button" class="btn" data-cmd="xls">Excel : détail des calculs + BPDE</button> <button type="button" class="btn" data-cmd="dxf">DXF (calques KLE)</button> <button type="button" class="btn" data-cmd="svg">SVG</button>';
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
  /* ───────── Plan de ferraillage (dalots et cadres fermés, 1 à 4 ouvertures) : moteur des plans KLE (ferraillage/calc.js) ───────── */
  function ferrGeom() {
    const c = S.cadre, F = window.FERR;
    const g = { n: Math.min(4, c.n), O: c.O, Hi: c.H, et: c.et, ep: c.ep, er: c.er, ei: c.ei, g: c.gs, L: Math.round(1000 * c.Lo / Math.max(1, c.nL)) / 1000 };
    return Object.assign(F.defaults('dalot'), g);
  }
  function ferrRes() { const F = window.FERR; return F.compute('dalot', ferrGeom(), { blocs: S.cadre.blocs * Math.max(1, S.cadre.nL) }); }
  function ferrHTML() {
    const F = window.FERR; if (!F || !F.compute) return '<p class="hint">Module de ferraillage indisponible.</p>';
    const c = S.cadre, r = ferrRes(), g = r.geom, p = r.params, err = F.STRUCTURES.dalot.validate(g);
    const col = (id) => { const i = r.bars.findIndex((b) => b.id === id); return F.barColor(r.bars[i], i); };
    const rows = r.rows.map((row) => `<tr><td><b>${row.id}</b></td><td class="l">${esc((r.bars.find((b) => b.id === row.barId) || {}).role || row.type)}</td><td>HA${row.d}</td><td>${row.parElem}${row.mult > 1 ? ` (${row.n}×${row.mult})` : ''}</td><td>${row.nbElem}</td><td>${row.total}</td><td>${row.kind === 'densite' ? row.esp + '/m²' : row.esp.toFixed(2)}</td><td>${row.L.toFixed(2)}</td><td class="cq">${F.croquisSVG(row.shape, col(row.barId), 150, 40)}</td><td>${row.Ltot.toFixed(1)}</td><td>${row.masse.toFixed(1)}</td></tr>`).join('');
    const rc = r.recap.lignes.map((l) => `<tr><td>HA${l.d}</td><td>${l.ml.toFixed(3)}</td><td>${l.longueur ? l.longueur.toFixed(1) : '—'}</td><td>${l.masse ? l.masse.toFixed(1) : '—'}</td></tr>`).join('');
    const q = new URLSearchParams(Object.assign({}, Object.fromEntries(Object.entries(g).filter(([k]) => F.STRUCTURES.dalot.fields.some((f) => f.k === k)).map(([k, v]) => [k, String(v)])), { nom: (S.projet.ouvrage || S.projet.nom || 'Dalot') + ' — ' + M.T.nom, blocs: String(p.blocs) }));
    return `<div class="ferr"><style>.ferr{padding:14px 18px;max-width:1500px}.ferr .fh{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:8px}.ferr .fh b{font-size:15px}.ferr .fh .sp{flex:1}
.ferr .fv{display:grid;grid-template-columns:1.25fr 1fr;gap:12px}.ferr figure{margin:0;background:#fff;border:1px solid #dfe4ec;border-radius:8px;padding:8px}.ferr figcaption{font:600 12px system-ui;color:#3b4252;margin-bottom:4px}.ferr figure svg{width:100%;height:auto;display:block}
.ferr table{border-collapse:collapse;width:100%;font:12px system-ui;background:#fff}.ferr th,.ferr td{border:1px solid #dfe4ec;padding:3px 6px;text-align:center}.ferr td.l{text-align:left}.ferr th{background:#f3f5f9}.ferr .cq svg{width:150px;height:40px}
.ferr .kp{display:flex;gap:18px;font:13px system-ui;margin:6px 0 10px}.ferr .kp b{font-size:15px}.ferr .warn{color:#b42318;font:13px system-ui}</style>`
      + `<div class="fh"><b>Plan de ferraillage — ${esc(M.T.nom)} ${fx(c.O, 2)} × ${fx(c.H, 2)} m, plot de ${fx(g.L, 2)} m</b><span class="sp"></span>`
      + `<button type="button" class="btn" data-cmd="ferrDxf">DXF du ferraillage (calques KLE)</button> <a class="btn" href="plans-ferraillage.html#dalot?${q.toString()}" target="_blank" rel="noopener">Modifier les aciers (module ferraillage)</a></div>`
      + (c.n > 4 ? '<p class="warn">Ferraillage proposé pour 4 ouvertures au plus : les ouvertures au-delà de la 4e ne sont pas représentées.</p>' : '')
      + (err.length ? `<p class="warn">${err.map(esc).join('<br>')}</p>` : '')
      + `<div class="kp"><span>Aciers <b>${fx(r.recap.total / Math.max(1, p.blocs), 0)} kg</b> par plot</span><span>${p.blocs} plot(s) identique(s) : <b>${fx(r.recap.total, 0)} kg</b></span><span>Règlement ${esc(p.norme)} · enrobages ${Math.round(p.cTerre * 100)} / ${Math.round(p.cAutre * 100)} cm · recouvrement ${p.recouv}Ø</span></div>`
      + `<div class="fv"><figure><figcaption>Coupe transversale ferraillée</figcaption>${F.fitRender((u) => F.ferraillageScene('dalot', g, r.bars, p, u), 900, 560)}</figure>`
      + `<figure><figcaption>Coupe longitudinale A-A (radier et traverse)</figcaption>${F.fitRender((u) => F.longiScene('dalot', g, r.bars, p, u), 700, 360)}</figure></div>`
      + `<h3 style="font:600 14px system-ui;margin:14px 0 6px">Nomenclature des aciers (${p.blocs} plot(s) identique(s))</h3><table><thead><tr><th>N°</th><th>Désignation</th><th>Ø</th><th>Nb / élément</th><th>Nb d’éléments</th><th>Total</th><th>Esp.</th><th>L unit. (m)</th><th>Façonnage</th><th>L totale (m)</th><th>Masse (kg)</th></tr></thead><tbody>${rows}</tbody></table>`
      + `<h3 style="font:600 14px system-ui;margin:14px 0 6px">Récapitulatif par diamètre</h3><table style="max-width:520px"><thead><tr><th>Ø</th><th>kg/m</th><th>Longueur (m)</th><th>Masse (kg)</th></tr></thead><tbody>${rc}<tr><td><b>Total</b></td><td></td><td><b>${r.recap.longueur.toFixed(1)}</b></td><td><b>${r.recap.total.toFixed(1)}</b></td></tr></tbody></table>`
      + '<p class="hint">Ferraillage de principe proposé à partir de la géométrie du dalot (disposition des plans KLE), à justifier par la note de calcul. Pour changer un diamètre ou un espacement : « Modifier les aciers ».</p></div>';
  }
  function renderView() {
    const host = $('#host'); host.className = view === '3d' ? 'd3' : ''; $('#zoom').style.display = view === 'plan' ? '' : 'none';
    if (view === 'plan') { host.innerHTML = C.cadreSVG(M, { mise: S.mise && S.mise.plan, format: S.format, tgap: S.tgap }); host.style.setProperty('--zw', (100 * zoom) + '%'); }
    else if (view === 'metre') host.innerHTML = metreHTML();
    else if (view === 'ferr') host.innerHTML = ferrHTML();
    else draw3D();
    if (MEP) MEP.bar();   // barre de mise en page : planche seulement
  }
  function draw3D() { const host = $('#host'), w = Math.max(300, host.clientWidth || 900), h = Math.max(240, host.clientHeight || 600); host.innerHTML = C.render3D(C.cadre3D(M), cam, { width: w, height: h }); }
  let MEP = null;   // mise en page des vues de la planche (composer/mep.js)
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
    if (b.dataset.step) { step = b.dataset.step; renderPC(); return; }
    if (b.dataset.tete) { S.cadre.tete.type = b.dataset.tete; recompute(); return; }
    if (b.dataset.mod) { S = C.cadreNormalize(C.cadreDefaults(b.dataset.mod === 'portique' ? null : b.dataset.mod)); recompute(); return; }
    if (b.dataset.n) { S.cadre.n = +b.dataset.n; recompute(); return; }
    if (b.dataset.z != null) { const z = +b.dataset.z; zoom = z === 0 ? 1 : Math.max(0.5, Math.min(6, zoom * (z > 0 ? 1.4 : 1 / 1.4))); renderView(); return; }
    const cmd = b.dataset.cmd; if (!cmd) return;
    const ouv = (S.projet.ouvrage || S.projet.nom || 'Ouvrage') + ' — ' + M.T.nom + ' ' + fx(S.cadre.O, 2) + ' × ' + fx(S.cadre.H, 2) + ' m';
    if (cmd === 'xls') download('Metre-BPDE-' + slug() + '.xlsx', C.metreXLSX(M, C.cadreBPDE(M), { ouvrage: ouv, date: today(), labW: 'Largeur totale de l’ouvrage (m)', labL: 'Longueur de l’ouvrage (m)', labS: 'Surface (largeur × longueur)', labC: 'COÛT HT AU m² D’OUVRAGE', params: params() }), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    else if (cmd === 'dxf') download('coffrage-' + slug() + '.dxf', C.sheetsDXF([{ name: 'Plan de coffrage — ' + M.T.nom, svg: C.cadreSVG(M, { mise: S.mise && S.mise.plan, format: S.format, tgap: S.tgap }) }]), 'application/dxf');
    else if (cmd === 'ferrDxf' && window.FERR) { const r = ferrRes(); download('ferraillage-' + slug() + '.dxf', window.FERR.buildDXF('dalot', r.geom, r, { structureLabel: M.T.nom + ' ' + fx(S.cadre.O, 2) + ' × ' + fx(S.cadre.H, 2), titre: 'BridgeAI Studios — ' + (S.projet.ouvrage || S.projet.nom || M.T.nom) }), 'application/dxf'); }
    else if (cmd === 'svg') download('coffrage-' + slug() + '.svg', '<?xml version="1.0" encoding="UTF-8"?>\n' + C.cadreSVG(M, { mise: S.mise && S.mise.plan, format: S.format, tgap: S.tgap }), 'image/svg+xml');
    else if (cmd === 'jsonAs') { const n = prompt('Nom du fichier', 'cadre-' + slug()); if (n) download(n.replace(/\.json$/i, '') + '.json', JSON.stringify({ app: 'BridgeAI Studios — Bridge Composer (cadres)', version: 1, projet: S }, null, 2), 'application/json'); }
    else if (cmd === 'json') download('cadre-' + slug() + '.json', JSON.stringify({ app: 'BridgeAI Studios — Bridge Composer (cadres)', version: 1, projet: S }, null, 2), 'application/json');
    else if (cmd === 'pureset') { S.bpde = {}; recompute(); }
  });
  function params() {
    const c = S.cadre, g = M.geo;
    return [['Type', M.T.titre], ['Nombre d’ouvertures par bloc', c.n], ['Nombre de blocs', c.blocs], ['Ouverture libre', c.O, 'm'], ['Hauteur libre', c.H, 'm'], ['Longueur de l’ouvrage', c.Lo, 'm'], ['Biais', c.biais, 'gr'],
      ['Traverse', c.et, 'm'], ['Radier', c.type === 'portique' ? '—' : c.er, 'm'], ['Piédroits de rive', c.ep, 'm'], ['Piédroits intermédiaires', c.ei, 'm'], ['Largeur d’un bloc', g.B, 'm'], ['Hauteur hors tout', g.Ht, 'm'],
      ['Remblai sur traverse', c.hr, 'm'], ['Têtes', c.tete.type], ['Dalles de transition', c.dt.on ? c.dt.L + ' m' : 'non']];
  }
  // 3D : rotation à la souris, molette
  let drag = null;
  MEP = C.mepAttach({ cont: $('#main'), root: () => $('#host > svg'), isSheet: () => view === 'plan', key: () => 'plan', getS: () => S, redraw: () => recompute() });
  $('#host').addEventListener('pointerdown', (ev) => { if (view !== '3d') return; drag = [ev.clientX, ev.clientY, cam.yaw, cam.pitch]; ev.target.setPointerCapture && ev.target.setPointerCapture(ev.pointerId); });
  window.addEventListener('pointermove', (ev) => { if (!drag) return; cam.yaw = drag[2] + (ev.clientX - drag[0]) * 0.008; cam.pitch = Math.max(-1.4, Math.min(1.4, drag[3] + (ev.clientY - drag[1]) * 0.006)); draw3D(); });
  window.addEventListener('pointerup', () => { drag = null; });
  $('#host').addEventListener('wheel', (ev) => { if (view !== '3d') return; ev.preventDefault(); cam.zoom = Math.max(0.3, Math.min(8, cam.zoom * (ev.deltaY < 0 ? 1.12 : 1 / 1.12))); draw3D(); }, { passive: false });
  window.addEventListener('resize', () => { if (view === '3d') draw3D(); });
  const q = new URLSearchParams(location.search).get('modele'); if (q && ['portique', 'cadre', 'pietons', 'dalot'].includes(q)) S = C.cadreNormalize(C.cadreDefaults(q === 'portique' ? null : q));
  recompute();
})();
