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
    if (step === 'ouv') h += box(txt('Nom du projet', 'projet.nom') + txt('Ouvrage', 'projet.ouvrage') + (D ? '' : sel('Usage', 'usage', Object.entries(C.CADRE_USAGES).filter(([k]) => k !== 'hydraulique'))) + sel('Béton armé (plans de ferraillage)', 'normeBA', [['EC2', 'Eurocode 2 — EN 1992'], ['BAEL', 'BAEL 91 révisé 99']])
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
    const T = [['plan', 'Plan de coffrage'], ['ferr', 'Plan de ferraillage']].concat(canTete() ? [['ferrT', 'Ferraillage têtes']] : [], C.cadreDetails && window.FERR ? [['det', 'Plan de détails'], ['cote', 'Plan coté']] : [], [['3d', 'Vue 3D'], ['metre', 'Métré & estimation']]);
    $('#bar').innerHTML = T.map(([k, l]) => `<button type="button" class="mtab${view === k ? ' on' : ''}" data-view="${k}">${l}</button>`).join('')
      + (view === '3d' && can3F() ? '<span class="sep"></span><button type="button" class="btn' + (v3 === 'beton' ? ' on' : '') + '" data-cmd="v3:beton">Béton</button> <button type="button" class="btn' + (v3 === 'ferr' ? ' on' : '') + '" data-cmd="v3:ferr">Ferraillage</button>'
        + (v3 === 'ferr' ? ' ' + [['radier', S.cadre.type === 'portique' ? 'Semelles' : 'Radier'], ['piedroits', 'Piédroits'], ['traverse', 'Traverse']].map(([k, l]) => `<button type="button" class="btn${f3.hide[k] ? '' : ' on'}" data-cmd="f3:${k}" title="Afficher / masquer">${l}</button>`).join(' ')
          + ' ' + [['tranche', 'Tranche 1,50 m'], ['plot', 'Plot'], ['ouvrage', 'Ouvrage entier']].map(([k, l]) => `<button type="button" class="btn${f3.mode === k ? ' on' : ''}" data-cmd="f3m:${k}">${l}</button>`).join(' ') : '') : '')
      + (view === 'ferr' && window.FERR ? '<span class="sep"></span><button type="button" class="btn" data-cmd="ferrDxf" title="DXF du moteur de ferraillage (calques KLE, barres cintrées)">DXF aciers (KLE)</button>' + (S.cadre.type === 'portique' ? '' : ' <a class="btn" href="' + ferrLink() + '" target="_blank" rel="noopener" title="Changer un diamètre, un espacement, l’enrobage…">Modifier les aciers</a>') : '')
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
    // ouvrage biais : aciers transversaux parallèles aux têtes, coupe B-B prise suivant les têtes → largeurs de la coupe × 1/sin φ,
    // espacement mesuré le long de l'axe de l'ouvrage ; hauteurs inchangées
    const fort = (c.biais || 100) < 70, kb = fort ? 1 : ((M && M.geo && M.geo.kb) || 1), r3 = (v) => Math.round(1000 * v) / 1000;   // règle KLE : biais prononcé (< 70 gr) → ferraillage droit
    const g = { n: Math.min(4, c.n), O: r3(c.O * kb), Hi: c.H, et: c.et, ep: r3(c.ep * kb), er: c.er, ei: r3(c.ei * kb), g: c.gs, L: Math.round(1000 * c.Lo / Math.max(1, c.nL)) / 1000, biais: fort ? 100 : (c.biais || 100), biaisReel: c.biais || 100, kbReel: (M && M.geo && M.geo.kb) || 1, dalot: c.type !== 'portique', joints: c.nL > 1 };
    if (c.type === 'portique' && M && M.geo && M.geo.sem && M.geo.sem.length) {   // portique : semelles sous les piédroits, pas de radier
      g.er = c.sem.e; g.sems = M.geo.sem.slice(0, g.n + 1).map((q) => ({ x0: r3(q.x * kb), x1: r3((q.x + q.B) * kb) }));
      if (g.sems.length === g.n + 1 && c.n > g.n) g.sems[g.n] = (() => { const q = M.geo.sem[c.n]; return { x0: r3((q.x - (c.n - g.n) * (c.O + c.ei)) * kb), x1: r3((q.x + q.B - (c.n - g.n) * (c.O + c.ei)) * kb) }; })();
    }
    return Object.assign(F.defaults('dalot'), g);
  }
  /* aciers modifiés dans le module ferraillage (onglet ouvert par « Modifier les aciers ») : repris ici et rangés dans le projet (S.ferr) */
  const ferrKey = () => { if (!S.ferrKey) { S.ferrKey = 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); save(); } return S.ferrKey; };
  function pullFerr() {
    try { const L = JSON.parse(localStorage.getItem('ferr.lien.' + ferrKey()) || 'null'); if (L && (!S.ferr || !(S.ferr.t >= L.t))) { S.ferr = L; save(); return true; } } catch (e) { /* stockage indisponible */ }
    return false;
  }
  function ferrRes() {
    const F = window.FERR, L = S.ferr || {};
    const g = ferrGeom(), P = Object.assign({ norme: S.normeBA || 'EC2' }, L.params || {}, { blocs: S.cadre.blocs * Math.max(1, S.cadre.nL) });
    if (g.joints && !(L.params && L.params.fermeture)) P.fermeture = 'retours';   // joints water-stop : pas de U de fermeture (ils gêneraient le water-stop), détail de bord à retours
    const R = F.compute('dalot', g, P, L.overrides || {});
    return reglesKLE(F, R, g);
  }
  /* Règles KLE des dalots : renfort des bords libres en biais prononcé, murettes d'extrémité */
  function reglesKLE(F, R, g) {
    const c = S.cadre, add = [], cc = (R.params && R.params.cAutre) || 0.03, B = (g.n || 1) * c.O + 2 * c.ep + Math.max(0, (g.n || 1) - 1) * c.ei;
    const fil = R.bars.find((b) => b.kind === 'filant') || {}, eF = fil.esp > 0 ? fil.esp : 0.20;
    const tr = R.bars.filter((b) => /traverse|radier/i.test(b.role || '') && b.kind === 'reparti').sort((a, b) => b.d - a.d)[0] || { d: 16, esp: 0.15 };
    if (g.biaisReel < 70) {   // bande de 1,00 m le long de chaque bord libre, selon le biais, section doublée
      const n = Math.ceil(1.0 / (tr.esp || 0.15)) + 1, Lb = Math.round((B * g.kbReel - 2 * cc) * 1000) / 1000;
      add.push({ grp: 'RENFORTS DE BIAIS', role: 'Renfort des bords libres (traverse) — bande de 1,00 m selon le biais, section doublée', d: tr.d, kind: 'unite', count: n, mult: 2, esp: tr.esp, segs: [{ l: Lb, a: 0 }], hooks: [0, 0], sides: [1, -1], place: {} },
        { grp: 'RENFORTS DE BIAIS', role: 'Renfort des bords libres (radier) — bande de 1,00 m selon le biais, section doublée', d: tr.d, kind: 'unite', count: n, mult: 2, esp: tr.esp, segs: [{ l: Lb, a: 0 }], hooks: [0, 0], sides: [1, -1], place: {} });
    }
    if (g.dalot && c.type === 'dalot') {   // murette d'extrémité (retenue du remblai, fixation d'un garde-corps) : cadres HA12 au pas des filants
      const nC = Math.ceil((B - 2 * cc) / eF) + 1;
      add.push({ grp: 'MURETTES', role: 'Murettes d’extrémité — cadres HA12 au pas des filants', d: 12, kind: 'unite', count: nC, mult: 2, esp: eF, segs: [{ l: 0.22, a: 0 }, { l: 0.42, a: 90 }, { l: 0.22, a: 180 }, { l: 0.42, a: 270 }], hooks: [135, 135], sides: [1, -1], closed: true, place: {} },
        { grp: 'MURETTES', role: 'Murettes d’extrémité — filants', d: 12, kind: 'unite', count: 4, mult: 2, segs: [{ l: Math.round((B - 2 * cc) * 1000) / 1000, a: 0 }], hooks: [0, 0], sides: [1, -1], place: {} });
    }
    if (!add.length) return R;
    let n0 = Math.max(0, ...R.bars.map((b) => +b.id || 0)); add.forEach((b) => { b.id = String(++n0); b.mult = (b.mult || 1) * Math.max(1, S.cadre.blocs); });
    const bars = R.bars.concat(add), rows = F.computeRows(bars, R.params);
    return Object.assign({}, R, { bars, rows, recap: F.recap(rows), geom: Object.assign({}, R.geom, { biaisReel: g.biaisReel }) });
  }
  window.addEventListener('storage', (ev) => { if (ev.key && S.ferrKey && ev.key === 'ferr.lien.' + S.ferrKey && pullFerr() && view === 'ferr') renderView(); });
  const canTete = () => !!(window.FERR && C.ferrTete && S.cadre.tete && (S.cadre.tete.type === 'aile' || (S.cadre.type !== 'portique' && S.cadre.tete.type === 'U')));
  function detSheet(k) { const q = C.cadreDetails ? C.cadreDetails(M, k) : null; return q ? C.ferrSheetSVG(M, q.F, q.R, { mise: S.mise && S.mise[k], format: S.format, tgap: S.tgap }) : '<p class="hint">Indisponible.</p>'; }
  const isSh = (v) => ['plan', 'ferr', 'ferrT', 'det', 'cote'].includes(v);
  function teteSheet() { const q = C.ferrTete ? C.ferrTete(M) : null; return q ? C.ferrSheetSVG(M, q.F, q.R, { mise: S.mise && S.mise.ferrT, format: S.format, tgap: S.tgap }) : '<p class="hint">Ferraillage des têtes : têtes en U seulement (murs en aile à venir).</p>'; }
  function ferrSheet() {
    pullFerr();
    const F = window.FERR; if (!F || !F.compute || !C.ferrSheetSVG) return '<p class="hint">Module de ferraillage indisponible.</p>';
    return C.ferrSheetSVG(M, F, ferrRes(), { mise: S.mise && S.mise.ferr, format: S.format, tgap: S.tgap });
  }
  function ferrLink() {
    const F = window.FERR, r = ferrRes(), g = r.geom;
    const q = new URLSearchParams(Object.assign(Object.fromEntries(F.STRUCTURES.dalot.fields.map((f) => [f.k, String(g[f.k])])), { nom: (S.projet.ouvrage || S.projet.nom || 'Dalot') + ' — ' + M.T.nom, blocs: String(r.params.blocs), norme: S.normeBA || 'EC2' }));
    q.set('src', ferrKey());
    if (S.ferr) try { localStorage.setItem('ferr.lien.' + ferrKey(), JSON.stringify(S.ferr)); } catch (e) { /* rien */ }   // le module repart des aciers du projet
    return 'plans-ferraillage.html#dalot?' + q.toString();
  }
  function renderView() {
    const host = $('#host'); host.className = view === '3d' ? 'd3' : ''; $('#zoom').style.display = isSh(view) ? '' : 'none';
    if (view === 'ferr') { host.innerHTML = ferrSheet(); host.style.setProperty('--zw', (100 * zoom) + '%'); }
    else if (view === 'det' || view === 'cote') { host.innerHTML = detSheet(view); host.style.setProperty('--zw', (100 * zoom) + '%'); }
    else if (view === 'ferrT') { if (!canTete()) { view = 'ferr'; return renderView(); } host.innerHTML = teteSheet(); host.style.setProperty('--zw', (100 * zoom) + '%'); }
    else if (view === 'plan') { host.innerHTML = C.cadreSVG(M, { mise: S.mise && S.mise.plan, format: S.format, tgap: S.tgap }); host.style.setProperty('--zw', (100 * zoom) + '%'); }
    else if (view === 'metre') host.innerHTML = metreHTML();
    else draw3D();
    if (MEP) MEP.bar();   // barre de mise en page : planche seulement
  }
  /* vue 3D : béton, ou ferraillage (dalots et cadres fermés) — filtres par élément et tranche de 1,50 m pour la lisibilité */
  let v3 = 'beton'; const f3 = { hide: {}, mode: 'tranche', solo: null };   // mode : tranche (1,50 m) | plot | ouvrage ; solo : repère affiché seul (nappe par nappe)
  const can3F = () => window.FERR && window.FERR.ferr3DSVG;
  /* panneau « nappe par nappe » : chaque repère s'affiche ou se masque, ou s'affiche seul (◀ ▶ pour parcourir les nappes) */
  function ferrPanel(r) {
    const P_ = S.cadre.type === 'portique', grp = (id) => (+id < 10 || +id >= 30 ? (P_ ? 'Semelles' : 'Radier') : +id < 20 ? 'Piédroits' : 'Traverse'), F = window.FERR;
    let h = '<div class="f3p" style="position:absolute;right:12px;top:52px;width:250px;max-height:calc(100% - 70px);overflow:auto;background:rgba(255,255,255,.97);border:1px solid #d5dbe4;border-radius:8px;padding:8px 10px;font:12px system-ui;box-shadow:0 4px 14px rgba(0,0,0,.08)">'
      + '<b>Nappes</b> <span style="color:#6b7383">(repères)</span><div style="display:flex;gap:4px;margin:6px 0">'
      + '<button type="button" class="btn" data-cmd="f3:all">Toutes</button><button type="button" class="btn" data-cmd="f3:none">Aucune</button><button type="button" class="btn" data-cmd="f3:prev" title="Nappe précédente, seule">◀</button><button type="button" class="btn" data-cmd="f3:next" title="Nappe suivante, seule">▶</button></div>';
    let last = '';
    r.bars.forEach((b, i) => {
      if (b.kind === 'densite') return;
      const gname = grp(b.id); if (gname !== last) { h += `<div style="margin:6px 0 2px;font-weight:600;color:#3b4252">${gname}</div>`; last = gname; }
      const on = f3.solo ? f3.solo === b.id : !f3.hide[b.id], col = F.barColor(b, i);
      h += `<label style="display:flex;gap:6px;align-items:center;padding:1px 0;cursor:pointer${f3.solo === b.id ? ';background:#eef3fb' : ''}"><input type="checkbox" data-f3="${b.id}"${on ? ' checked' : ''}><span style="width:14px;height:3px;background:${col};display:inline-block"></span><b style="width:20px">${b.id}</b><span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${esc(b.role)}">HA${b.d} — ${esc(b.role.replace(/^(Radier|Traverse|Piédroits[^—]*) — /, ''))}</span></label>`;
    });
    return h + '</div>';
  }
  function draw3D() {
    const host = $('#host'), w = Math.max(300, host.clientWidth || 900), h = Math.max(240, host.clientHeight || 600);
    if (v3 === 'ferr' && can3F()) {
      const r = ferrRes(), c = S.cadre, g = r.geom, hide = Object.assign({}, f3.hide);
      if (f3.solo) r.bars.forEach((b) => { hide[b.id] = b.id !== f3.solo; });
      let copies = [[0, 0]], note = '';
      if (f3.mode === 'ouvrage') {   // tous les plots (joint 2 cm) et tous les blocs (joint jb), limité pour rester fluide
        const kb = (M.geo && M.geo.kb) || 1, dz = g.L + 0.02, dxs = g.Bext + (c.jb || 0.02) * kb, nP = Math.max(1, c.nL), nB = Math.max(1, c.blocs);
        copies = []; for (let i = 0; i < nB; i++) for (let j = 0; j < nP; j++) copies.push([i * dxs, j * dz]);
        const lim = Math.max(1, Math.floor(36 / Math.max(1, Math.ceil(r.bars.length / 10)))) * 4;
        if (copies.length > lim) { note = 'Affichage limité à ' + lim + ' plots sur ' + copies.length + ' (fluidité).'; copies = copies.slice(0, lim); }
      }
      host.innerHTML = window.FERR.ferr3DSVG('dalot', g, r.bars, r.rows, cam, { width: w, height: h, hide, zmax: f3.mode === 'tranche' ? 1.5 : 0, copies })
        + ferrPanel(r) + (note ? `<div style="position:absolute;left:14px;bottom:10px;font:12px system-ui;color:#6b7383">${esc(note)}</div>` : '');
      return;
    }
    host.innerHTML = C.render3D(C.cadre3D(M), cam, { width: w, height: h });
  }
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
  document.addEventListener('change', (ev) => { const id = ev.target.dataset && ev.target.dataset.f3; if (!id) return; if (f3.solo) { f3.hide = {}; ferrRes().bars.forEach((q) => { if (q.id !== f3.solo) f3.hide[q.id] = true; }); f3.solo = null; } f3.hide[id] = !ev.target.checked; draw3D(); });
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.view) { view = b.dataset.view; renderBar(); renderView(); return; }
    if (b.dataset.step) { step = b.dataset.step; renderPC(); return; }
    if (b.dataset.tete) { S.cadre.tete.type = b.dataset.tete; recompute(); return; }
    if (b.dataset.mod) { S = C.cadreNormalize(C.cadreDefaults(b.dataset.mod === 'portique' ? null : b.dataset.mod)); recompute(); return; }
    if (b.dataset.n) { S.cadre.n = +b.dataset.n; recompute(); return; }
    if (b.dataset.z != null) { const z = +b.dataset.z; zoom = z === 0 ? 1 : Math.max(0.5, Math.min(6, zoom * (z > 0 ? 1.4 : 1 / 1.4))); renderView(); return; }
    const cmd = b.dataset.cmd; if (!cmd) return;
    if (cmd.startsWith('v3:')) { v3 = cmd.slice(3); renderBar(); draw3D(); return; }
    if (cmd.startsWith('f3m:')) { f3.mode = cmd.slice(4); renderBar(); draw3D(); return; }
    if (cmd.startsWith('f3:')) {
      const k = cmd.slice(3), ids = ferrRes().bars.filter((q) => q.kind !== 'densite').map((q) => q.id);
      if (k === 'all') { f3.hide = {}; f3.solo = null; }
      else if (k === 'none') { f3.solo = null; f3.hide = {}; ids.forEach((id) => { f3.hide[id] = true; }); }
      else if (k === 'prev' || k === 'next') { const i = ids.indexOf(f3.solo), d = k === 'next' ? 1 : -1; f3.solo = ids[((i < 0 ? (d > 0 ? -1 : 0) : i) + d + ids.length) % ids.length]; }
      else f3.hide[k] = !f3.hide[k];
      renderBar(); draw3D(); return;
    }
    const ouv = (S.projet.ouvrage || S.projet.nom || 'Ouvrage') + ' — ' + M.T.nom + ' ' + fx(S.cadre.O, 2) + ' × ' + fx(S.cadre.H, 2) + ' m';
    if (cmd === 'xls') download('Metre-BPDE-' + slug() + '.xlsx', C.metreXLSX(M, C.cadreBPDE(M), { ouvrage: ouv, date: today(), labW: 'Largeur totale de l’ouvrage (m)', labL: 'Longueur de l’ouvrage (m)', labS: 'Surface (largeur × longueur)', labC: 'COÛT HT AU m² D’OUVRAGE', params: params() }), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    else if (cmd === 'dxf') download((view === 'ferr' ? 'ferraillage-' : 'coffrage-') + slug() + '.dxf', C.sheetsDXF(view === 'det' || view === 'cote' ? [{ name: (view === 'det' ? 'Plan de détails' : 'Plan coté') + ' — ' + M.T.nom, svg: detSheet(view) }] : view === 'ferrT' ? [{ name: 'Ferraillage têtes — ' + M.T.nom, svg: teteSheet() }] : view === 'ferr' && window.FERR ? [{ name: 'Plan de ferraillage — ' + M.T.nom, svg: ferrSheet() }] : [{ name: 'Plan de coffrage — ' + M.T.nom, svg: C.cadreSVG(M, { mise: S.mise && S.mise.plan, format: S.format, tgap: S.tgap }) }]), 'application/dxf');
    else if (cmd === 'ferrDxf' && window.FERR) { const r = ferrRes(); download('ferraillage-' + slug() + '.dxf', window.FERR.buildDXF('dalot', r.geom, r, { structureLabel: M.T.nom + ' ' + fx(S.cadre.O, 2) + ' × ' + fx(S.cadre.H, 2), titre: 'BridgeAI Studios — ' + (S.projet.ouvrage || S.projet.nom || M.T.nom) }), 'application/dxf'); }
    else if (cmd === 'svg') download((view === 'ferr' ? 'ferraillage-' : 'coffrage-') + slug() + '.svg', '<?xml version="1.0" encoding="UTF-8"?>\n' + (view === 'det' || view === 'cote' ? detSheet(view) : view === 'ferrT' ? teteSheet() : view === 'ferr' && window.FERR ? ferrSheet() : C.cadreSVG(M, { mise: S.mise && S.mise.plan, format: S.format, tgap: S.tgap })), 'image/svg+xml');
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
  MEP = C.mepAttach({ cont: $('#main'), root: () => $('#host > svg'), isSheet: () => isSh(view), key: () => (view === 'ferr' || view === 'ferrT' || view === 'det' || view === 'cote' ? view : 'plan'), getS: () => S, redraw: () => recompute() });
  $('#host').addEventListener('pointerdown', (ev) => { if (view !== '3d' || ev.target.closest('.f3p')) return; drag = [ev.clientX, ev.clientY, cam.yaw, cam.pitch]; ev.target.setPointerCapture && ev.target.setPointerCapture(ev.pointerId); });
  window.addEventListener('pointermove', (ev) => { if (!drag) return; cam.yaw = drag[2] + (ev.clientX - drag[0]) * 0.008; cam.pitch = Math.max(-1.4, Math.min(1.4, drag[3] + (ev.clientY - drag[1]) * 0.006)); draw3D(); });
  window.addEventListener('pointerup', () => { drag = null; });
  // planches : Ctrl + molette pour zoomer (comme les boutons − / ⤢ / +)
  $('#host').addEventListener('wheel', (ev) => { if (!isSh(view) || !ev.ctrlKey) return; ev.preventDefault(); zoom = Math.max(0.5, Math.min(6, zoom * (ev.deltaY < 0 ? 1.15 : 1 / 1.15))); $('#host').style.setProperty('--zw', (100 * zoom) + '%'); }, { passive: false });
  $('#host').addEventListener('wheel', (ev) => { if (view !== '3d') return; ev.preventDefault(); cam.zoom = Math.max(0.3, Math.min(8, cam.zoom * (ev.deltaY < 0 ? 1.12 : 1 / 1.12))); draw3D(); }, { passive: false });
  window.addEventListener('resize', () => { if (view === '3d') draw3D(); });
  const q = new URLSearchParams(location.search).get('modele'); if (q && ['portique', 'cadre', 'pietons', 'dalot'].includes(q)) S = C.cadreNormalize(C.cadreDefaults(q === 'portique' ? null : q));
  recompute();
})();
