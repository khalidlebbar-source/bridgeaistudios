/* BridgeAI Studios — page HADÈS (outils/hades.html) : saisie, calcul, résultats, listing .res, contrôle, note de calcul.
 * Le calcul est fait par le moteur pur BA.hades (outils/js/hades.js). */
(function () {
  'use strict';
  BA.chrome({ base: '../' });
  const H = BA.hades, fmt = BA.fmt, esc = BA.esc, num = BA.num, KEY = 'hades-v1';
  const $ = (id) => document.getElementById(id);
  const abs = Math.abs;

  /* ───────────── État de la page ───────────── */
  function exempleDefaut() {
    return {
      projet: { nom: 'Pile P2 — groupe de 6 pieux', ouvrage: 'Ouvrage d’art', ingenieur: '' },
      geos: [{ type: 'CIRC', D: 1.2, DX: '', DY: '', beta: '', ref: '220x57', IX: '', IY: '', J: '', A: '' }],
      mats: [{ type: 'BETON', fc: 25, fiss: 'O', Ei: '', Ev: '', Gi: '', Gv: '' }],
      piles: [[1.8, -3], [1.8, 0], [1.8, 3], [-1.8, -3], [-1.8, 0], [-1.8, 3]].map(([x, y], i) => pileRow(i + 1, x, y, 18)),
      grp: [],
      couches: [{ h: 4, a: 0, b: 0, n: 4 }, { h: 8, a: 0, b: 0, n: 8 }, { h: 20, a: 0, b: 0, n: 20 }],
      dec: { mode: 1, pas: 1 },
      mode: 'DIRECT', yEqX: true,
      lawX: [lawRow(12000, 120), lawRow(45000, 900), lawRow(160000, 2500)],
      lawY: [lawRow(12000, 120), lawRow(45000, 900), lawRow(160000, 2500)],
      reg: [{ EM: 4000, alpha: 0.5, pf: 300, qs: 40, affv: 2 }, { EM: 15000, alpha: 0.5, pf: 900, qs: 80, affv: 2 }, { EM: 50000, alpha: 0.5, pf: 2500, qs: 120, affv: 2 }],
      deps: [{ type: 'NUL', courbe: 1, z1: 0, z2: 10, gamma: 0.16, ds: 0, gmax0: 0, pts: '' }],
      combos: [
        cmb('elu_max', 'ELU', [900, 0, 21000, 0, -1800, 0], [650, 300, 4200, 3900, -3600, 0]),
        cmb('elu_min', 'ELU', [900, 0, 14800, 0, -1800, 0], [650, 300, 0, 3900, -2400, 0]),
        cmb('rar_max', 'RARE', [660, 0, 15600, 0, -1330, 0], [480, 200, 3100, 2600, -2700, 0]),
        cmb('rar_min', 'RARE', [660, 0, 15000, 0, -1330, 0], [480, 200, 0, 2600, -1800, 0]),
        cmb('qp', 'QP', [660, 0, 15600, 0, -1330, 0], [0, 0, 0, 0, 0, 0]),
      ],
      opts: { niter: 5 },
      grid: { gnx: 2, gny: 3, gex: 3.6, gey: 3, gL: 18 },
      cap: { Qu: 14000, Qtu: 5000, Qc: 9500, Qtc: 3500, fc: 25, flim: 25, gsn: 0 },
    };
  }
  function pileRow(n, x, y, L) {
    return { n, x, y, z: 0, L, teta: 0, phi: 0, psi: 0, geo: 1, mat1: 1, mat2: 1, cotchg: 50, pX: 'LIBRE', pY: 'LIBRE', tX: 'ENCAS', tY: 'ENCAS', kth: '', kx: '', gzx: 1, gzy: 1 };
  }
  function lawRow(kl, p) { return { kl1: kl, kl2: kl, pl1: 0, pl2: p, kc1: 2 * kl, kc2: 2 * kl, pc1: 0, pc2: p }; }
  function cmb(nom, cat, d, i) {
    const o = { nom, cat }; ['Fx', 'Fy', 'Fz', 'Mx', 'My', 'Mz'].forEach((k, j) => { o['d' + k] = d[j]; o['i' + k] = i[j]; }); return o;
  }

  let S = BA.store.load(KEY) || exempleDefaut();
  let RES = null, ERR = null, CTL = null, dirty = true;
  let geoSpec = false;
  const ui = { tab: 'fond', pileView: 'pos', ci: 0, phase: 'cum', pile: 0, plane: 'X' };

  /* ───────────── Passage état ↔ modèle HADÈS ───────────── */
  const N = (v, d = 0) => num(v, d);
  function toModel(St) {
    const M = H.newModel();
    M.titre = St.projet.nom || '';
    M.geos = St.geos.map((g) => g.type === 'CIRC' ? { type: 'CIRC', D: N(g.D, 1) } : g.type === 'RECT' ? { type: 'RECT', DX: N(g.D, 1), DY: N(g.DY, 1), beta: N(g.beta, 0) }
      : g.type === 'HP' ? { type: 'HP', ref: g.ref } : { type: 'SPEC', IX: N(g.IX), IY: N(g.IY), J: N(g.J), DX: N(g.D), DY: N(g.DY), A: N(g.A) });
    M.mats = St.mats.map((m) => m.type === 'BETON' ? { type: 'BETON', fc: N(m.fc, 25), fiss: m.fiss !== 'N' } : m.type === 'ACIER' ? { type: 'ACIER' }
      : { type: 'SPEC', Ei: N(m.Ei) * 1000, Ev: N(m.Ev) * 1000, Gi: N(m.Gi) * 1000, Gv: N(m.Gv) * 1000 });
    M.depsols = St.deps.map((d) => {
      if (d.type === 'REGL') return { type: 'REGL', courbe: N(d.courbe, 1), z1: N(d.z1), z2: N(d.z2), gamma: N(d.gamma), ds: N(d.ds), gmax0: N(d.gmax0) };
      if (d.type === 'POINT') return { type: 'POINT', pts: String(d.pts || '').split(/[;\n]/).map((s) => s.trim().split(/[\s,]+/).map(Number)).filter((p) => p.length >= 2 && p.every(Number.isFinite)) };
      if (d.type === 'POLY') return { type: 'POLY', polys: String(d.pts || '').split(/[;\n]/).map((s) => { const v = s.trim().split(/[\s,:]+/).map(Number).filter(Number.isFinite); return { z: v[0], a: v.slice(1) }; }).filter((p) => Number.isFinite(p.z)) };
      return { type: 'NUL' };
    });
    M.piles = St.piles.map((r) => {
      const p = H.newPile(Math.round(N(r.n, 1)));
      Object.assign(p, { x: N(r.x), y: N(r.y), z: N(r.z), L: N(r.L), teta: N(r.teta), phi: N(r.phi), psi: N(r.psi), geo: Math.round(N(r.geo, 1)), mat1: Math.round(N(r.mat1, 1)), mat2: Math.round(N(r.mat2, 1)), cotchg: N(r.cotchg, 50), gzx: Math.round(N(r.gzx, 1)), gzy: Math.round(N(r.gzy, 1)) });
      const pd = (t) => t === 'ENCAS_ELAS' ? { t, mu: N(r.kth), lam: N(r.kx) } : { t };
      p.pied = { x: pd(r.pX), y: pd(r.pY) }; p.tete = { x: r.tX === 'ARTIC' ? 'ARTIC' : 'ENCAS', y: r.tY === 'ARTIC' ? 'ARTIC' : 'ENCAS' };
      const g = St.grp.find((q) => +q.n === p.n || +q.n === 0);
      if (g) p.rho = { kf: N(g.kf, 1), rf: N(g.rf, 1), ks: N(g.ks, 1), rs: N(g.rs, 1) };
      return p;
    });
    M.sol.couches = St.couches.map((c) => ({ h: N(c.h), a: N(c.a), b: N(c.b) }));
    M.sol.decoupe = +St.dec.mode === 2 ? { mode: 2, n: St.couches.map((c) => Math.max(1, Math.round(N(c.n, 1)))) } : { mode: 1, pas: N(St.dec.pas, 1) };
    M.sol.mode = St.mode;
    const lw = (r, t) => ({ k1: N(r['k' + t + '1']), k2: N(r['k' + t + '2']), p1: N(r['p' + t + '1']), p2: N(r['p' + t + '2']), set: true });
    M.sol.direct = St.couches.map((_, i) => {
      const X = St.lawX[i] || St.lawX[St.lawX.length - 1], Y = St.yEqX ? X : (St.lawY[i] || X);
      return { LTX: lw(X, 'l'), CTX: lw(X, 'c'), LTY: lw(Y, 'l'), CTY: lw(Y, 'c') };
    });
    M.sol.regl = St.couches.map((_, i) => { const r = St.reg[i] || St.reg[St.reg.length - 1] || {}; return { EM: N(r.EM), alpha: N(r.alpha, 0.5), pf: N(r.pf), qs: N(r.qs), affv: N(r.affv, 2) }; });
    M.opts.niter = Math.max(1, Math.round(N(St.opts.niter, 5)));
    return M;
  }
  function combosOf(St) {
    return St.combos.map((c) => ({ nom: String(c.nom || 'cas').trim() || 'cas', cat: c.cat || 'ELU', d: ['Fx', 'Fy', 'Fz', 'Mx', 'My', 'Mz'].map((k) => N(c['d' + k])), i: ['Fx', 'Fy', 'Fz', 'Mx', 'My', 'Mz'].map((k) => N(c['i' + k])) }));
  }
  function fromModel(M, combos) {
    const St = exempleDefaut();
    St.projet.nom = M.titre || 'Fondation importée';
    St.geos = M.geos.map((g) => Object.assign({ type: g.type, D: '', DX: '', DY: '', beta: '', ref: '220x57', IX: '', IY: '', J: '', A: '' }, g, g.type === 'RECT' || g.type === 'SPEC' ? { D: g.DX } : {}));
    St.mats = M.mats.map((m) => m.type === 'BETON' ? { type: 'BETON', fc: m.fc, fiss: m.fiss === false ? 'N' : 'O' } : m.type === 'ACIER' ? { type: 'ACIER' } : { type: 'SPEC', Ei: m.Ei / 1000, Ev: m.Ev / 1000, Gi: m.Gi / 1000, Gv: m.Gv / 1000 });
    St.deps = M.depsols.map((d) => {
      const o = { type: d.type, courbe: 1, z1: 0, z2: 10, gamma: 0, ds: 0, gmax0: 0, pts: '' };
      if (d.type === 'REGL') Object.assign(o, d);
      if (d.type === 'POINT') o.pts = d.pts.map((p) => p.join(' ')).join(' ; ');
      if (d.type === 'POLY') o.pts = d.polys.map((p) => [p.z, ...p.a].join(' ')).join(' ; ');
      return o;
    });
    St.piles = M.piles.map((p) => Object.assign(pileRow(p.n, p.x, p.y, p.L), { z: p.z, teta: p.teta, phi: p.phi, psi: p.psi, geo: p.geo, mat1: p.mat1, mat2: p.mat2, cotchg: p.cotchg, gzx: p.gzx, gzy: p.gzy,
      pX: p.pied.x.t, pY: p.pied.y.t, tX: p.tete.x, tY: p.tete.y, kth: p.pied.x.mu ?? p.pied.y.mu ?? '', kx: p.pied.x.lam ?? p.pied.y.lam ?? '' }));
    St.grp = M.piles.filter((p) => p.rho.kf !== 1 || p.rho.rf !== 1 || p.rho.ks !== 1 || p.rho.rs !== 1).map((p) => Object.assign({ n: p.n }, p.rho));
    const D = M.sol.decoupe;
    St.couches = M.sol.couches.map((c, i) => ({ h: c.h, a: c.a || 0, b: c.b || 0, n: D.mode === 2 ? D.n[i] : Math.max(1, Math.floor(c.h / (D.pas || 1))) }));
    St.dec = D.mode === 2 ? { mode: 2, pas: 1 } : { mode: 1, pas: D.pas };
    St.mode = M.sol.mode;
    const row = (L, C) => ({ kl1: L.k1, kl2: L.k2, pl1: L.p1, pl2: L.p2, kc1: C.k1, kc2: C.k2, pc1: C.p1, pc2: C.p2 });
    if (M.sol.mode === 'DIRECT') {
      St.lawX = M.sol.direct.map((d) => row(d.LTX, d.CTX)); St.lawY = M.sol.direct.map((d) => row(d.LTY, d.CTY));
      St.yEqX = St.lawX.every((r, i) => JSON.stringify(r) === JSON.stringify(St.lawY[i]));
    } else St.reg = M.sol.regl.map((r) => Object.assign({}, r));
    St.combos = combos.map((c) => cmb(c.nom, c.cat, c.d, c.i));
    St.opts.niter = M.opts.niter;
    St.cap.fc = (M.mats[0] && M.mats[0].fc) || St.cap.fc;
    return St;
  }

  /* ───────────── Calcul ───────────── */
  let timer = null;
  function changed() { dirty = true; BA.store.save(KEY, S); clearTimeout(timer); timer = setTimeout(compute, 450); drawDefs(); }
  function compute() {
    clearTimeout(timer);
    const t0 = performance.now();
    try {
      const M = toModel(S), C = combosOf(S);
      if (!C.length) throw new Error('Aucune combinaison définie (onglet 3 · Efforts)');
      RES = { M, C, R: H.runCombos(M, C), ctx: H.prepare(M) };
      ERR = null; CTL = null;
      $('status').innerHTML = `<span class="ok">●</span> ${C.length} combinaison${C.length > 1 ? 's' : ''} calculée${C.length > 1 ? 's' : ''} en ${Math.round(performance.now() - t0)} ms`;
    } catch (e) {
      ERR = e.message; RES = null;
      $('status').innerHTML = `<span class="ko">● ${esc(e.message)}</span>`;
    }
    dirty = false;
    ui.ci = Math.min(ui.ci, Math.max(0, S.combos.length - 1));
    renderOut();
  }

  /* ───────────── Saisie ───────────── */
  function rowsIn(id, cols, data, opts = {}) {
    const host = $(id); host.innerHTML = ''; const el = document.createElement('div'); host.append(el);
    return BA.rows(el, cols, data, Object.assign({ onChange: () => { if (opts.after) opts.after(); changed(); } }, opts));
  }
  const PIEDS = [['LIBRE', 'libre'], ['ARTIC', 'articulé'], ['ENCAS', 'encastré'], ['ENCAS_ELAS', 'encastr. élastique']];
  const TETES = [['ENCAS', 'encastrée'], ['ARTIC', 'articulée']];
  const idx = (arr, lab) => arr.map((_, i) => [i + 1, `${lab}${i + 1}`]);
  function renderIn() {
    geoSpec = S.geos.some((g) => g.type === 'SPEC');
    BA.form($('fProj'), [{ id: 'nom', label: 'Fondation / appui', type: 'txt', def: '' }, { id: 'ouvrage', label: 'Ouvrage', type: 'txt', def: '' }, { id: 'ingenieur', label: 'Établie par', type: 'txt', def: '' }], 'pj_', S.projet);
    ['nom', 'ouvrage', 'ingenieur'].forEach((k) => { $('pj_' + k).oninput = (e) => { S.projet[k] = e.target.value; BA.store.save(KEY, S); }; });
    rowsIn('rGeo', [{ id: 'type', label: 'Type', type: 'sel', w: '70px', options: [['CIRC', 'CIRC'], ['RECT', 'RECT'], ['HP', 'HP'], ['SPEC', 'SPEC']] },
      { id: 'D', label: 'D ou DX (m)' }, { id: 'DY', label: 'DY (m)' }, { id: 'beta', label: 'β' },
      { id: 'ref', label: 'Profilé HP', type: 'sel', w: '84px', options: Object.keys(H.HP).map((k) => [k, k]) },
      ...(S.geos.some((g) => g.type === 'SPEC') ? [{ id: 'IX', label: 'IX (m⁴)' }, { id: 'IY', label: 'IY (m⁴)' }, { id: 'J', label: 'J (m⁴)' }, { id: 'A', label: 'A (m²)' }] : [])], S.geos,
      { addLabel: 'Ajouter une géométrie', after: () => { const sp = S.geos.some((g) => g.type === 'SPEC'); if (sp !== geoSpec) { geoSpec = sp; renderIn(); } else renderGeoProps(); } });
    renderGeoProps();
    rowsIn('rMat', [{ id: 'type', label: 'Type', type: 'sel', w: '78px', options: [['BETON', 'BÉTON'], ['ACIER', 'ACIER'], ['SPEC', 'SPEC']] }, { id: 'fc', label: 'fc (MPa)' },
      { id: 'fiss', label: 'Fissuré', type: 'sel', options: [['O', 'oui'], ['N', 'non']] }, { id: 'Ei', label: 'Ei' }, { id: 'Ev', label: 'Ev' }, { id: 'Gi', label: 'Gi' }, { id: 'Gv', label: 'Gv' }], S.mats, { addLabel: 'Ajouter un matériau' });
    renderPiles();
    rowsIn('rGrp', [{ id: 'n', label: 'Pieu (0 = tous)' }, { id: 'kf', label: 'ρk frontal' }, { id: 'rf', label: 'ρr frontal' }, { id: 'ks', label: 'ρk tangent.' }, { id: 'rs', label: 'ρr tangent.' }], S.grp, { addLabel: 'Ajouter des coefficients' });
    BA.form($('fGrid'), [{ id: 'gnx', label: 'Files en X', def: 2, step: 1 }, { id: 'gny', label: 'Pieux par file (Y)', def: 3, step: 1 }, { id: 'gL', label: 'Longueur', unit: 'm', def: 18 }, { id: 'gex', label: 'Entraxe X', unit: 'm', def: 3.6 }, { id: 'gey', label: 'Entraxe Y', unit: 'm', def: 3 }], 'g_', S.grid);
    /* sol */
    rowsIn('rCou', [{ id: 'h', label: 'Épaisseur (m)' }, { id: 'a', label: 'Pendage α' }, { id: 'b', label: 'Pendage β' }, { id: 'n', label: 'Sous-couches (mode 2)' }], S.couches, { addLabel: 'Ajouter une couche', after: () => { syncLaws(); renderLaws(); } });
    BA.form($('fDec'), [{ id: 'mode', label: 'Découpage', type: 'sel', def: 1, options: [[1, 'au pas de discrétisation'], [2, 'nombre de sous-couches par couche']] }, { id: 'pas', label: 'Pas', unit: 'm', def: 1 }], 'd_', S.dec);
    $('d_mode').onchange = (e) => { S.dec.mode = +e.target.value; changed(); };
    $('d_pas').oninput = (e) => { S.dec.pas = num(e.target.value, 1); changed(); };
    BA.form($('fOpt'), [{ id: 'niter', label: 'Nombre maximal d’itérations (NITER)', def: 5, step: 1 }], 'o_', S.opts);
    $('o_niter').oninput = (e) => { S.opts.niter = num(e.target.value, 5); changed(); };
    BA.form($('fMode'), [{ id: 'mode', label: 'Définition des lois', type: 'sel', def: 'DIRECT', wide: true, options: [['DIRECT', 'directe : modules k (kN/m³) et pressions limites (kPa)'], ['REGL', 'réglementaire : essai pressiométrique (EM, α, pf, qs)']] },
      { id: 'yEqX', label: 'Lois du plan YZ identiques au plan XZ', type: 'chk', def: true, wide: true }], 'm_', S);
    $('m_mode').onchange = (e) => { S.mode = e.target.value; renderLaws(); changed(); };
    $('m_yEqX').onchange = (e) => { S.yEqX = e.target.checked; renderLaws(); changed(); };
    renderLaws();
    renderDeps();
    /* efforts */
    const E = (p, l) => ['Fx', 'Fy', 'Fz', 'Mx', 'My', 'Mz'].map((k) => ({ id: p + k, label: `${l} ${k.replace('F', 'F').replace('M', 'M')}` }));
    rowsIn('rCmb', [{ id: 'nom', label: 'Nom (fichier .res)', type: 'txt', w: '110px' }, { id: 'cat', label: 'Catégorie', type: 'sel', w: '118px', options: [['ELU', 'ELU fond.'], ['ELA', 'ELA (accid.)'], ['RARE', 'ELS rare'], ['QP', 'ELS q. perm.']] },
      ...E('d', 'diff.'), ...E('i', 'inst.')], S.combos, { addLabel: 'Ajouter une combinaison' });
    BA.form($('fCap'), [{ id: 'Qu', label: 'Charge limite en compression Qu', unit: 'kN' }, { id: 'Qtu', label: 'Charge limite en traction Qtu', unit: 'kN' }, { id: 'Qc', label: 'Charge de fluage en compression Qc', unit: 'kN' },
      { id: 'Qtc', label: 'Charge de fluage en traction Qtc', unit: 'kN' }, { id: 'fc', label: 'fc du béton (après rabattement)', unit: 'MPa' }, { id: 'flim', label: 'Flèche limite en tête (ELS rare)', unit: 'mm' }, { id: 'gsn', label: 'Frottement négatif Gsn', unit: 'kN' }], 'c_', S.cap);
    ['Qu', 'Qtu', 'Qc', 'Qtc', 'fc', 'flim', 'gsn'].forEach((k) => { $('c_' + k).oninput = (e) => { S.cap[k] = num(e.target.value, 0); BA.store.save(KEY, S); renderExp(); }; });
    drawDefs();
  }
  function renderDeps() {
    const hasR = S.deps.some((d) => d.type === 'REGL'), hasP = S.deps.some((d) => d.type === 'POINT' || d.type === 'POLY'), key = (hasR ? 'R' : '') + (hasP ? 'P' : '');
    const cols = [{ id: 'type', label: 'Courbe g1, g2…', type: 'sel', w: '82px', options: [['NUL', 'NUL'], ['REGL', 'REGL'], ['POINT', 'POINT'], ['POLY', 'POLY']] }];
    if (hasR) cols.push({ id: 'courbe', label: 'G' }, { id: 'z1', label: 'z1 (m)' }, { id: 'z2', label: 'z2 (m)' }, { id: 'gamma', label: 'Γ' }, { id: 'ds', label: 'Δs (m)' }, { id: 'gmax0', label: 'gmax(0)' });
    if (hasP) cols.push({ id: 'pts', label: 'Points « z g ; … » ou polynômes', type: 'txt' });
    rowsIn('rDep', cols, S.deps, { addLabel: 'Ajouter une courbe', after: () => { const k2 = (S.deps.some((d) => d.type === 'REGL') ? 'R' : '') + (S.deps.some((d) => d.type === 'POINT' || d.type === 'POLY') ? 'P' : ''); if (k2 !== key) renderDeps(); } });
  }
  function renderPiles() {
    const host = $('rPil');
    const seg = `<div class="seg" style="margin-bottom:6px"><button data-v="pos" class="${ui.pileView === 'pos' ? 'on' : ''}">Position et section</button><button data-v="inc" class="${ui.pileView === 'inc' ? 'on' : ''}">Inclinaison, matériau 2, sol</button><button data-v="lia" class="${ui.pileView === 'lia' ? 'on' : ''}">Liaisons</button></div><div id="rPilT"></div>`;
    host.innerHTML = seg;
    host.querySelectorAll('.seg button').forEach((b) => (b.onclick = () => { ui.pileView = b.dataset.v; renderPiles(); }));
    const cols = ui.pileView === 'pos'
      ? [{ id: 'n', label: 'N°' }, { id: 'x', label: 'x (m)' }, { id: 'y', label: 'y (m)' }, { id: 'z', label: 'z (m)' }, { id: 'L', label: 'Longueur (m)' },
        { id: 'geo', label: 'Géométrie', type: 'sel', options: idx(S.geos, 'G') }, { id: 'mat1', label: 'Matériau', type: 'sel', options: idx(S.mats, 'M') }]
      : ui.pileView === 'inc'
        ? [{ id: 'n', label: 'N°' }, { id: 'teta', label: 'θ (°)' }, { id: 'phi', label: 'φ (°)' }, { id: 'psi', label: 'ψ (°)' }, { id: 'mat2', label: 'Matériau 2', type: 'sel', options: idx(S.mats, 'M') },
          { id: 'cotchg', label: 'COTCHG (m)' }, { id: 'gzx', label: 'g suivant X', type: 'sel', options: idx(S.deps, 'g') }, { id: 'gzy', label: 'g suivant Y', type: 'sel', options: idx(S.deps, 'g') }]
        : [{ id: 'n', label: 'N°' }, { id: 'pX', label: 'Pied, plan X', type: 'sel', options: PIEDS }, { id: 'pY', label: 'Pied, plan Y', type: 'sel', options: PIEDS }, { id: 'tX', label: 'Tête X', type: 'sel', options: TETES }, { id: 'tY', label: 'Tête Y', type: 'sel', options: TETES },
          { id: 'kth', label: 'kθ' }, { id: 'kx', label: 'kx' }];
    rowsIn('rPilT', cols, S.piles, { addLabel: 'Ajouter un pieu', after: () => { S.piles.forEach((p, i) => { if (!Number.isFinite(+p.n) || p.n === '' ) p.n = i + 1; }); } });
  }
  function syncLaws() {
    const n = S.couches.length;
    for (const k of ['lawX', 'lawY']) { while (S[k].length < n) S[k].push(Object.assign({}, S[k][S[k].length - 1] || lawRow(20000, 500))); S[k].length = n; }
    while (S.reg.length < n) S.reg.push(Object.assign({}, S.reg[S.reg.length - 1] || { EM: 10000, alpha: 0.5, pf: 800, qs: 60, affv: 2 })); S.reg.length = n;
  }
  function renderLaws() {
    syncLaws();
    $('lawDirect').style.display = S.mode === 'DIRECT' ? '' : 'none';
    $('lawRegl').style.display = S.mode === 'REGL' ? '' : 'none';
    $('m_yEqX').closest('.field').style.display = S.mode === 'DIRECT' ? '' : 'none';
    $('lawY').style.display = S.yEqX ? 'none' : '';
    $('lawSub').textContent = S.mode === 'DIRECT' ? 'k en kN/m³ (× B par le programme) · p en kPa' : 'EM, pf, qs en kPa';
    const LC = [{ id: 'kl1', label: 'LT k1' }, { id: 'kl2', label: 'LT k2' }, { id: 'pl1', label: 'LT p1' }, { id: 'pl2', label: 'LT p2' }, { id: 'kc1', label: 'CT k1' }, { id: 'kc2', label: 'CT k2' }, { id: 'pc1', label: 'CT p1' }, { id: 'pc2', label: 'CT p2' }];
    rowsIn('rLawX', LC, S.lawX, { addLabel: 'Ajouter (couche suivante)' });
    rowsIn('rLawY', LC, S.lawY, { addLabel: 'Ajouter (couche suivante)' });
    rowsIn('rReg', [{ id: 'EM', label: 'EM (kPa)' }, { id: 'alpha', label: 'α' }, { id: 'pf', label: 'pf (kPa)' }, { id: 'qs', label: 'qs (kPa)' }, { id: 'affv', label: 'AFFV' }], S.reg, { addLabel: 'Ajouter (couche suivante)' });
    const ct = document.createElement('button'); ct.className = 'btn sm'; ct.textContent = 'CT = 2 × LT (pressions égales)'; ct.style.marginLeft = '6px';
    ct.onclick = () => { for (const k of ['lawX', 'lawY']) S[k].forEach((r) => { r.kc1 = 2 * N(r.kl1); r.kc2 = 2 * N(r.kl2); r.pc1 = N(r.pl1); r.pc2 = N(r.pl2); }); renderLaws(); changed(); };
    const add = $('rLawX').querySelector('[data-add]'); if (add) add.after(ct);
  }
  function renderGeoProps() {
    /* affichage des caractéristiques calculées (noir : valeurs déduites) */
    let h = '';
    try { h = S.geos.map((g, i) => { const p = H.geoProps(toModel(S).geos[i]); return `G${i + 1} : IX ${p.IX.toExponential(3)} · IY ${p.IY.toExponential(3)} m⁴ · A ${fmt(p.A, 4)} m² · DX ${fmt(p.DX, 3)} · DY ${fmt(p.DY, 3)} m`; }).join('<br>'); } catch (e) { h = esc(e.message); }
    let el = $('geoProps'); if (!el) { el = document.createElement('div'); el.id = 'geoProps'; el.className = 'ro'; el.style.cssText = 'margin-top:6px;line-height:1.6;white-space:normal'; $('rGeo').after(el); }
    el.innerHTML = h;
  }

  /* ───────────── Dessins (cotes en bleu) ───────────── */
  function drawDefs() {
    let M; try { M = toModel(S); } catch (e) { return; }
    const P = M.piles; if (!P.length) { $('dPlan').innerHTML = $('dCoupe').innerHTML = '<div class="empty">Aucun pieu</div>'; return; }
    const g = (p) => { try { return H.geoProps(M.geos[p.geo - 1]); } catch (e) { return { DX: 1, DY: 1 }; } };
    /* vue en plan : X vers la droite, Y vers le bas (Z descendant, repère direct) */
    const xs = P.map((p) => p.x), ys = P.map((p) => p.y), dmax = Math.max(...P.map((p) => Math.max(g(p).DX, g(p).DY)));
    let x0 = Math.min(...xs) - dmax - 1, x1 = Math.max(...xs) + dmax + 1, y0 = Math.min(...ys) - dmax - 1, y1 = Math.max(...ys) + dmax + 1;
    x0 = Math.min(x0, -1); x1 = Math.max(x1, 1); y0 = Math.min(y0, -1); y1 = Math.max(y1, 1);
    const W = 320, sc = Math.min((W - 40) / (x1 - x0), 300 / (y1 - y0)), Hh = (y1 - y0) * sc + 30;
    const X = (x) => 20 + (x - x0) * sc, Y = (y) => 15 + (y - y0) * sc;
    let s = `<path d="M${X(0)} ${Y(0)}h24M${X(0) + 24} ${Y(0)}l-5 -3v6z" stroke="#14171f" fill="#14171f"/><path d="M${X(0)} ${Y(0)}v24M${X(0)} ${Y(0) + 24}l-3 -5h6z" stroke="#14171f" fill="#14171f"/>
      <text class="lab" x="${X(0) + 27}" y="${Y(0) + 3}">X</text><text class="lab" x="${X(0) + 4}" y="${Y(0) + 32}">Y</text><circle cx="${X(0)}" cy="${Y(0)}" r="2.5" fill="#14171f"/><text class="lab" x="${X(0) - 10}" y="${Y(0) - 5}">O</text>`;
    P.forEach((p) => {
      const q = g(p), geo = M.geos[p.geo - 1];
      const wx = Math.max(q.DX * sc, 9), wy = Math.max(q.DY * sc, 9);
      if (geo.type === 'CIRC') s += `<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="${Math.max(q.DX / 2 * sc, 5)}" fill="#e8e3d6" stroke="#6f7484"/>`;
      else s += `<rect x="${X(p.x) - wx / 2}" y="${Y(p.y) - wy / 2}" width="${wx}" height="${wy}" fill="#e8e3d6" stroke="#6f7484"/>`;
      if (p.phi) { const R = H.frame(p), l = Math.min(1.6, p.L * abs(Math.sin(p.phi * Math.PI / 180))); s += `<path d="M${X(p.x)} ${Y(p.y)}L${X(p.x + R[0][2] / Math.hypot(R[0][2], R[1][2]) * l)} ${Y(p.y + R[1][2] / Math.hypot(R[0][2], R[1][2]) * l)}" stroke="#c0392b" stroke-width="1.4" stroke-dasharray="3 2"/>`; }
      s += geo.type === 'CIRC' && q.DX * sc > 12 ? `<text class="lab" x="${X(p.x)}" y="${Y(p.y) + 3.5}" text-anchor="middle" style="font-size:9.5px;fill:#14171f">${p.n}</text>` : `<text class="lab" x="${X(p.x) + 7}" y="${Y(p.y) - 7}" style="font-size:9.5px;fill:#14171f">${p.n}</text>`;
    });
    /* cotes d'entraxe (bleu) */
    const ux = [...new Set(xs.map((v) => +v.toFixed(3)))].sort((a, b) => a - b), uy = [...new Set(ys.map((v) => +v.toFixed(3)))].sort((a, b) => a - b);
    for (let i = 1; i < ux.length; i++) s += `<text x="${(X(ux[i - 1]) + X(ux[i])) / 2}" y="${Hh - 4}" text-anchor="middle">${fmt(ux[i] - ux[i - 1], 2)}</text>`;
    for (let i = 1; i < uy.length; i++) s += `<text x="${W - 4}" y="${(Y(uy[i - 1]) + Y(uy[i])) / 2 + 3}" text-anchor="end">${fmt(uy[i] - uy[i - 1], 2)}</text>`;
    $('dPlan').innerHTML = `<svg class="draw" viewBox="0 0 ${W} ${Hh}">${s}</svg>`;
    /* coupe XZ : couches et pieux projetés */
    const C = M.sol.couches, Ztot = C.reduce((a, c) => a + c.h, 0), Lmax = Math.max(...P.map((p) => p.z + p.L * Math.cos(p.phi * Math.PI / 180)));
    const zb = Math.max(Ztot, Lmax) * 1.04, xa = Math.min(...P.map((p) => Math.min(p.x, p.x + H.frame(p)[0][2] * p.L))) - 2, xb = Math.max(...P.map((p) => Math.max(p.x, p.x + H.frame(p)[0][2] * p.L))) + 2;
    const W2 = 320, H2 = 300, sx = (W2 - 70) / (xb - xa), sz = (H2 - 20) / zb;
    const X2 = (x) => 50 + (x - xa) * sx, Z2 = (z) => 10 + z * sz;
    let c = '', zc = 0;
    const tons = ['#efe9da', '#e4ddc9', '#f3efe4', '#ddd5bf', '#ebe5d5', '#e0d8c2'];
    C.forEach((cc, i) => { c += `<rect x="${X2(xa)}" y="${Z2(zc)}" width="${(xb - xa) * sx}" height="${cc.h * sz}" fill="${tons[i % tons.length]}"/><text x="${X2(xb) + 3}" y="${Z2(zc + cc.h / 2) + 3}">${fmt(cc.h, 2)}</text><text class="lab" x="${X2(xa) + 4}" y="${Z2(zc) + 11}">couche ${i + 1}</text>`; zc += cc.h; });
    c += `<path d="M${X2(xa)} ${Z2(0)}H${X2(xb)}" stroke="#14171f"/>`;
    c += `<rect x="${X2(Math.min(...xs) - dmax)}" y="${Z2(0) - 8}" width="${(Math.max(...xs) - Math.min(...xs) + 2 * dmax) * sx}" height="8" fill="#b9bdc6" stroke="#6f7484"/>`;
    P.forEach((p) => { const R = H.frame(p); c += `<path d="M${X2(p.x)} ${Z2(p.z)}L${X2(p.x + R[0][2] * p.L)} ${Z2(p.z + R[2][2] * p.L)}" stroke="#14171f" stroke-width="${Math.max(1.5, g(p).DX * sx * 0.6)}" stroke-opacity=".55"/>`; });
    const Lm = Math.max(...P.map((p) => p.L)); c += `<path d="M30 ${Z2(0)}V${Z2(Lm)}M26 ${Z2(Lm)}h8M26 ${Z2(0)}h8" stroke="#2d6be4"/><text x="27" y="${Z2(Lm / 2)}" transform="rotate(-90 27 ${Z2(Lm / 2)})" text-anchor="middle">${fmt(Lm, 2)}</text>`;
    $('dCoupe').innerHTML = `<svg class="draw" viewBox="0 0 ${W2} ${H2}">${c}</svg>`;
    /* déplacements du sol */
    const Ds = M.depsols.map((d) => H.gFun(d)), zz = []; for (let z = 0; z <= zb; z += zb / 80) zz.push(z);
    const gm = Math.max(1e-6, ...Ds.flatMap((f) => zz.map((z) => abs(f(z)))));
    if (gm > 1e-6) {
      const W3 = 300, H3 = 200, Xg = (v) => 40 + (v / gm) * (W3 - 60), Zg = (z) => 10 + z / zb * (H3 - 20);
      let d = `<path d="M40 10V${H3 - 10}" stroke="#14171f"/>`;
      Ds.forEach((f, i) => { d += `<polyline fill="none" stroke="${['#a8842a', '#2d6be4', '#0f8f7b'][i % 3]}" stroke-width="1.5" points="${zz.map((z) => `${Xg(f(z)).toFixed(1)},${Zg(z).toFixed(1)}`).join(' ')}"/>`; });
      d += `<text x="${W3 - 20}" y="22" text-anchor="end">${fmt(gm * 1000, 1)} mm</text>`;
      $('dDep').innerHTML = `<div class="sub">Courbes g(z) (z vertical vers le bas)</div><svg class="draw" viewBox="0 0 ${W3} ${H3}">${d}</svg>`;
    } else $('dDep').innerHTML = '';
    /* lois calculées */
    try {
      const ctx = H.prepare(M), seen = new Set(); let rows = [];
      ctx.piles.forEach((Pp) => {
        const key = Pp.p.geo + ':' + JSON.stringify(Pp.p.rho); if (seen.has(key)) return; seen.add(key);
        Pp.laws.XLT.forEach((L, c) => { const C2 = Pp.laws.XCT[c];
          rows.push([`G${Pp.p.geo}${ctx.piles.length > 1 && JSON.stringify(Pp.p.rho) !== '{"kf":1,"rf":1,"ks":1,"rs":1}' ? ' (P' + Pp.p.n + ')' : ''} · c${c + 1}`, fmt(L.B, 3), fmt(L.k1 * L.B, 0), fmt(L.k2 * L.B, 0), fmt(L.p2 * L.B, 1), fmt(C2.k1 * C2.B, 0), fmt(C2.k2 * C2.B, 0), fmt(C2.p1 * C2.B, 1), fmt(C2.p2 * C2.B, 1)]); });
      });
      $('lawTab').innerHTML = BA.table(['Plan XZ', 'B (m)', 'LT k1·B', 'LT k2·B', 'LT p2·B', 'CT k1·B', 'CT k2·B', 'CT p1·B', 'CT p2·B'], rows) + '<div class="note">k·B en kN/m², p·B en kN/m (réaction par mètre de pieu).</div>';
    } catch (e) { $('lawTab').innerHTML = `<div class="msg err">${esc(e.message)}</div>`; }
  }

  /* ───────────── Résultats ───────────── */
  const mm = (v) => fmt(v * 1000, 2);
  function phaseOf(R) { return ui.phase === 'dif' ? R.dif : ui.phase === 'ins' ? R.ins : (R.cum || R.ins || R.dif); }
  function renderOut() { renderRes(); renderExp(); renderLst(); renderCtl(); }
  function errBox() { return `<div class="card"><div class="msg err">${esc(ERR || 'Lancez le calcul.')}</div></div>`; }
  function renderRes() {
    if (!RES) { $('resL').innerHTML = errBox(); $('resR').innerHTML = ''; return; }
    const R = RES.R[ui.ci], Ph = phaseOf(R), sel = S.combos.map((c, i) => `<option value="${i}"${i === ui.ci ? ' selected' : ''}>${esc(c.nom)}</option>`).join('');
    const seg = (k, v, l) => `<button data-${k}="${v}" class="${ui[k] === v ? 'on' : ''}">${l}</button>`;
    const sum = R.sum, Ns = sum.map((p) => p.N);
    const all = RES.R.map((r) => { const s2 = r.sum; return [esc(r.nom), r.cat, fmt(Math.min(...s2.map((p) => p.N)), 0), fmt(Math.max(...s2.map((p) => p.N)), 0), fmt(Math.max(...s2.map((p) => p.Mmax)), 0), fmt(Math.max(...s2.map((p) => p.Vmax)), 0), mm(Math.max(...s2.map((p) => Math.hypot(p.Dx, p.Dy)))), `${r.dif ? r.dif.it : '–'} / ${r.ins ? r.ins.it : '–'}${(r.dif && !r.dif.converged) || (r.ins && !r.ins.converged) ? ' <span class="ko">non conv.</span>' : ''}`, s2.reduce((a, p) => a + p.plast, 0) ? `<span class="ko">${s2.reduce((a, p) => a + p.plast, 0)}</span>` : '0']; });
    let L = `<div class="card"><div class="card-title"><span>Combinaison</span><small>efforts et déplacements dans le repère local de chaque pieu</small></div>
      <div class="sel-row"><select id="rSel">${sel}</select><div class="seg" id="phSeg">${seg('phase', 'cum', 'Cumul')}${seg('phase', 'dif', 'Différé')}${seg('phase', 'ins', 'Instantané')}</div></div>
      ${BA.kpis([{ l: 'N max', v: fmt(Math.max(...Ns), 0), u: 'kN', hi: true }, { l: 'N min', v: fmt(Math.min(...Ns), 0), u: 'kN' }, { l: 'M max (fût)', v: fmt(Math.max(...sum.map((p) => p.Mmax)), 0), u: 'kN·m' },
        { l: 'V max', v: fmt(Math.max(...sum.map((p) => p.Vmax)), 0), u: 'kN' }, { l: 'Déplacement tête', v: mm(Math.max(...sum.map((p) => Math.hypot(p.Dx, p.Dy)))), u: 'mm' }])}</div>`;
    if (!Ph) L += `<div class="card"><div class="msg info">Phase non calculée pour cette combinaison.</div></div>`;
    else {
      const sp = Ph.piles.map((p) => { const X = p.planes.X, Y = p.planes.Y; let m = 0, z = 0; X.forEach((r, k) => { const v = Math.hypot(r.M, Y[k].M); if (v > m) { m = v; z = r.s; } }); return { m, z }; });
      L += BA.card('Efforts en tête des pieux', BA.table(['Pieu', 'N = FZ', 'FX', 'FY', 'MX', 'MY', 'MZ', '|M| max fût', 'à z', 'DX (mm)', 'DY (mm)', 'DZ (mm)'],
        Ph.piles.map((p, i) => [`<a href="#" data-pile="${i}">${p.n}</a>`, fmt(p.eff[2], 0), fmt(p.eff[0], 1), fmt(p.eff[1], 1), fmt(p.eff[3], 1), fmt(p.eff[4], 1), fmt(p.eff[5], 2), fmt(sp[i].m, 1), fmt(sp[i].z, 2), mm(p.dep[0]), mm(p.dep[1]), mm(p.dep[2])])), 'kN · kN·m');
      L += BA.card('Déplacement de la semelle', BA.table(['', 'DEPX', 'DEPY', 'DEPZ', 'ROTX', 'ROTY', 'ROTZ'], [['au point O', ...Ph.Q.slice(0, 3).map((v) => mm(v) + ' mm'), ...Ph.Q.slice(3).map((v) => (v * 1000).toFixed(4) + ' mrd')]]));
    }
    L += BA.card('Toutes les combinaisons', BA.table(['Combinaison', 'Cat.', 'N min', 'N max', 'M max', 'V max', 'Dépl. (mm)', 'Itérations dif./inst.', 'Points en zone 3'], all, { leftText: true }), 'cumul');
    $('resL').innerHTML = L;
    $('rSel').onchange = (e) => { ui.ci = +e.target.value; renderRes(); renderLst(); };
    $('resL').querySelectorAll('[data-phase]').forEach((b) => (b.onclick = () => { ui.phase = b.dataset.phase; renderRes(); }));
    $('resL').querySelectorAll('[data-pile]').forEach((a) => (a.onclick = (e) => { e.preventDefault(); ui.pile = +a.dataset.pile; renderRes(); }));
    renderPile(Ph);
  }
  function profileSVG(pts, key, lab, unit, f) {
    const W = 160, Hh = 330, vals = pts.map((r) => f(r)), zmax = pts[pts.length - 1].s || 1;
    const vm = Math.max(1e-12, ...vals.map(abs)), X = (v) => (W + 12) / 2 + v / vm * (W / 2 - 16), Z = (z) => 20 + z / zmax * (Hh - 30);
    let s = '';
    const st = zmax > 30 ? 10 : zmax > 12 ? 5 : zmax > 5 ? 2 : 1;
    for (let z = 0; z <= zmax + 1e-9; z += st) s += `<path d="M14 ${Z(z)}H${W - 4}" stroke="rgba(20,23,31,.07)"/><text class="lab" x="2" y="${Z(z) + 3}" style="font-size:8.5px">${z}</text>`;
    s += `<path d="M${(W + 12) / 2} 18V${Hh - 10}" stroke="#14171f"/>`;
    const pl = pts.map((r, k) => `${X(vals[k]).toFixed(1)},${Z(r.s).toFixed(1)}`).join(' ');
    s += `<polygon points="${(W + 12) / 2},${Z(0)} ${pl} ${(W + 12) / 2},${Z(zmax)}" fill="#a8842a" opacity=".12"/><polyline points="${pl}" fill="none" stroke="#a8842a" stroke-width="1.5"/>`;
    pts.forEach((r, k) => { if (r.zOut === 3) s += `<circle cx="${X(vals[k])}" cy="${Z(r.s)}" r="2.2" fill="#c0392b"/>`; });
    let im = 0; vals.forEach((v, k) => { if (abs(v) > abs(vals[im])) im = k; });
    s += `<text x="${X(vals[im]) + (vals[im] >= 0 ? -2 : 2)}" y="${Math.max(Z(pts[im].s) - 4, 28)}" style="font-size:10px" text-anchor="${vals[im] >= 0 ? 'end' : 'start'}">${fmt(vals[im], abs(vals[im]) < 10 ? 2 : 0)}</text>`;
    s += `<text class="lab" x="16" y="10" style="font-size:10.5px;fill:#3c3f4d">${lab} <tspan style="fill:#9aa0ac">(${unit})</tspan></text>`;
    return `<svg class="draw" viewBox="0 0 ${W} ${Hh}">${s}</svg>`;
  }
  function renderPile(Ph) {
    if (!Ph) { $('resR').innerHTML = ''; return; }
    ui.pile = Math.min(ui.pile, Ph.piles.length - 1);
    const p = Ph.piles[ui.pile], pts = p.planes[ui.plane], X = ui.plane === 'X';
    const opts = Ph.piles.map((q, i) => `<option value="${i}"${i === ui.pile ? ' selected' : ''}>Pieu ${q.n}</option>`).join('');
    const seg = (v, l) => `<button data-plane="${v}" class="${ui.plane === v ? 'on' : ''}">${l}</button>`;
    let h = `<div class="card"><div class="card-title"><span>Profils le long du pieu</span><small>repère local · cote mesurée sur l'axe · zone 3 en rouge</small></div>
      <div class="sel-row"><select id="pSel">${opts}</select><div class="seg">${seg('X', 'Plan XiZi')}${seg('Y', 'Plan YiZi')}</div></div>
      <div class="charts">${profileSVG(pts, 'd', X ? 'X' : 'Y', 'mm', (r) => r.d * 1000)}${profileSVG(pts, 'M', X ? 'MY' : 'MX', 'kN·m', (r) => r.M)}${profileSVG(pts, 'V', X ? 'VX' : 'VY', 'kN', (r) => r.V)}${profileSVG(pts, 'R', 'RSOL', 'kN/m', (r) => r.R)}</div></div>`;
    h += BA.card(`Pieu ${p.n} — plan ${X ? 'XiZi' : 'YiZi'}`, BA.table(['Cote', 'Zone', X ? 'X (m)' : 'Y (m)', X ? 'X−g (m)' : 'Y−g (m)', X ? 'ROTY (rd)' : 'ROTX (rd)', X ? 'MY' : 'MX', X ? 'VX' : 'VY', 'RSOL (kN/m)'],
      pts.map((r) => [fmt(r.s, 2), `<span class="${r.zOut === 3 ? 'ko' : ''}">${r.zIn === r.zOut ? r.zIn : r.zIn + ' → ' + r.zOut}</span>`, H.E3(r.d), H.E3(r.rel), H.E3(r.rot), fmt(r.M, 1), fmt(r.V, 1), fmt(r.R, 2)])), 'kN · kN·m');
    $('resR').innerHTML = h;
    $('pSel').onchange = (e) => { ui.pile = +e.target.value; renderRes(); };
    $('resR').querySelectorAll('[data-plane]').forEach((b) => (b.onclick = () => { ui.plane = b.dataset.plane; renderRes(); }));
  }

  /* ───────────── Exploitation (feuilles KLE) ───────────── */
  const LIM = {
    ELU: { lab: 'ELU fondamental', mn: (c) => -c.Qtu / 1.4, mx: (c) => c.Qu / 1.4, fmn: '−Qtu/1,40', fmx: 'Qu/1,40' },
    ELA: { lab: 'ELA accidentel', mn: (c) => -c.Qtu / 1.3, mx: (c) => c.Qu / 1.2, fmn: '−Qtu/1,30', fmx: 'Qu/1,20' },
    RARE: { lab: 'ELS rare', mn: (c) => -c.Qtc / 1.4, mx: (c) => c.Qc / 1.1, fmn: '−Qtc/1,40', fmx: 'Qc/1,10' },
    QP: { lab: 'ELS quasi permanent', mn: () => 0, mx: (c) => c.Qc / 1.4, fmn: '0', fmx: 'Qc/1,40' },
  };
  function exploitation() {
    if (!RES) return null;
    const c = S.cap, A = (() => { try { return H.geoProps(RES.M.geos[0]).A; } catch (e) { return 1; } })();
    const rows = RES.R.map((r) => {
      const L = LIM[r.cat] || LIM.ELU, s = r.sum, gsn = r.cat === 'QP' ? N(c.gsn) : 0;
      const nmin = Math.min(...s.map((p) => p.N)), nmax = Math.max(...s.map((p) => p.N)) + gsn, lmn = L.mn(c), lmx = L.mx(c);
      const pMax = s.reduce((a, p) => (p.N > a.N ? p : a), s[0]), pMin = s.reduce((a, p) => (p.N < a.N ? p : a), s[0]);
      const fl = Math.max(...s.map((p) => Math.hypot(p.Dx, p.Dy))) * 1000;
      return { r, L, nmin, nmax, lmn, lmx, ok: nmin >= lmn - 1e-6 && nmax <= lmx + 1e-6, pMax, pMin, fl, sig: nmax / A / 1000 };
    });
    return { rows, A };
  }
  function renderExp() {
    if (!RES) { $('expR').innerHTML = errBox(); return; }
    const E = exploitation(), c = S.cap;
    let h = BA.card('Portance (efforts normaux en tête, cumul)', BA.table(['Combinaison', 'Cat.', 'N min', 'Limite', 'N max', 'Limite', 'Vérif.'],
      E.rows.map((x) => [esc(x.r.nom), x.L.lab, fmt(x.nmin, 0), `${fmt(x.lmn, 0)} <small>${x.L.fmn}</small>`, fmt(x.nmax, 0), `${fmt(x.lmx, 0)} <small>${x.L.fmx}</small>`, BA.verdict(x.ok, 'OK', 'NON')]), { leftText: true }), 'kN');
    const rare = E.rows.filter((x) => x.r.cat === 'RARE'), qp = E.rows.filter((x) => x.r.cat === 'QP');
    const s1 = rare.length ? Math.max(...rare.map((x) => x.sig)) : NaN, s2 = qp.length ? Math.max(...qp.map((x) => x.sig)) : NaN, lim = 0.3 * N(c.fc);
    h += BA.card('Compression moyenne du béton', BA.table(['', 'σ moyenne', 'Limite 0,3 fc', 'Vérif.'], [
      ['ELS rare', Number.isFinite(s1) ? fmt(s1, 2) + ' MPa' : '—', fmt(lim, 2) + ' MPa', Number.isFinite(s1) ? BA.verdict(s1 <= lim, 'OK', 'NON') : '—'],
      ['ELS quasi permanent + Gsn', Number.isFinite(s2) ? fmt(s2, 2) + ' MPa' : '—', fmt(lim, 2) + ' MPa', Number.isFinite(s2) ? BA.verdict(s2 <= lim, 'OK', 'NON') : '—']], { leftText: true }), `aire d'un pieu ${fmt(E.A, 3)} m²`);
    h += BA.card('Flèche en tête (ELS rare)', BA.table(['Combinaison', '√(DX² + DY²)', 'Limite', 'Vérif.'], rare.map((x) => [esc(x.r.nom), fmt(x.fl, 2) + ' mm', fmt(c.flim, 1) + ' mm', BA.verdict(x.fl <= N(c.flim), 'OK', 'NON')]), { leftText: true }));
    h += BA.card('Torseurs de dimensionnement des pieux', BA.table(['Combinaison', 'Pieu N max', 'N', '|M| max fût', 'z', 'Pieu N min', 'N', '|M| max fût', 'V max'],
      E.rows.map((x) => [esc(x.r.nom), x.pMax.n, fmt(x.pMax.N, 0), fmt(x.pMax.Mmax, 0), fmt(x.pMax.zM, 2), x.pMin.n, fmt(x.pMin.N, 0), fmt(x.pMin.Mmax, 0), fmt(Math.max(...x.r.sum.map((p) => p.Vmax)), 0)]), { leftText: true }) +
      '<div class="note">|M| = √(MX² + MY²) le long du fût (cumul). Section en béton armé à justifier en flexion composée et à l’effort tranchant avec le module <a href="sections-ba.html" style="color:var(--gold)">SECTIONS</a>.</div>', 'kN · kN·m');
    $('expR').innerHTML = h;
  }

  /* ───────────── Listing .res ───────────── */
  function resOf(i) {
    const R = RES.R[i], nom = (R.nom || 'cas').replace(/[^\w.-]+/g, '_') + '.res';
    return { nom, txt: H.resText(R, { file: nom, data: (S.projet.nom || 'hades').replace(/[^\w.-]+/g, '_').toLowerCase() + '.prn' }) };
  }
  function renderLst() {
    if (!RES) { $('lstTxt').textContent = ERR || ''; return; }
    $('lstSel').innerHTML = S.combos.map((c, i) => `<option value="${i}"${i === ui.ci ? ' selected' : ''}>${esc(c.nom)}.res</option>`).join('');
    $('lstTxt').textContent = resOf(ui.ci).txt;
  }
  $('lstSel').onchange = (e) => { ui.ci = +e.target.value; renderLst(); renderRes(); };
  $('bLstDl').onclick = () => { if (RES) { const r = resOf(ui.ci); dl(r.nom, r.txt); } };
  $('bLstCp').onclick = () => { if (RES) navigator.clipboard && navigator.clipboard.writeText(resOf(ui.ci).txt); };
  function dl(name, txt, type = 'text/plain') {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt.replace(/\n/g, '\r\n')], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }

  /* ───────────── Contrôle contre des listings HADÈS ───────────── */
  function compare(R, text) {
    const B = H.parseRes(text), mine = { DIF: R.dif, INS: R.ins, CUM: R.cum };
    const st = { n: 0, ok1: 0, ok3: 0, worst: [] };
    const cmp = (lab, ours, ref, refmax) => {
      const tp = abs(ref) > 0 ? 0.5 * Math.pow(10, Math.floor(Math.log10(abs(ref))) - 2) : 0;
      const d = Math.max(0, abs(ours - ref) - tp), r = d / Math.max(abs(ref), refmax * 0.02, 1e-12);
      st.n++; if (r <= 0.01) st.ok1++; if (r <= 0.03) st.ok3++; st.worst.push([r, lab, ours, ref]);
    };
    const PH = { DIF: 'différé', INS: 'instantané', CUM: 'cumul' };
    for (const b of B) {
      const o = mine[b.kind]; if (!o) continue;
      if (b.Q) { const qm = Math.max(...b.Q.slice(0, 3).map(abs)), rm = Math.max(...b.Q.slice(3).map(abs)); b.Q.forEach((v, k) => cmp(`${PH[b.kind]} · semelle ${['DEPX', 'DEPY', 'DEPZ', 'ROTX', 'ROTY', 'ROTZ'][k]}`, o.Q[k], v, k < 3 ? qm : rm)); }
      for (const [n, P] of Object.entries(b.piles)) {
        const op = o.piles.find((p) => p.n === +n); if (!op) continue;
        if (P.eff) { const em = Math.max(...P.eff.slice(0, 2).map(abs)), mm2 = Math.max(...P.eff.slice(3, 5).map(abs)); P.eff.forEach((v, k) => cmp(`${PH[b.kind]} · pieu ${n} ${['FX', 'FY', 'FZ', 'MX', 'MY', 'MZ'][k]}`, op.eff[k], v, k === 2 || k === 5 ? abs(v) : k < 3 ? em : mm2)); }
        if (P.dep) P.dep.forEach((v, k) => cmp(`${PH[b.kind]} · pieu ${n} ${['DEPX', 'DEPY', 'DEPZ', 'ROTX', 'ROTY', 'ROTZ'][k]}`, op.dep[k], v, Math.max(...P.dep.slice(k < 3 ? 0 : 3, k < 3 ? 3 : 6).map(abs))));
        for (const pl of ['X', 'Y']) {
          const rp = P.planes[pl]; if (!rp) continue;
          const mx = {}; ['d', 'rot', 'M', 'V', 'R'].forEach((c) => (mx[c] = Math.max(...rp.map((r) => abs(r[c])))));
          rp.forEach((r, k) => { const q = op.planes[pl][k]; if (!q) { st.n++; st.worst.push([1, `${PH[b.kind]} · pieu ${n} : point de calcul ${fmt(r.s, 2)} absent`, NaN, NaN]); return; }
            [['d', pl], ['rot', 'ROT'], ['M', 'M'], ['V', 'V'], ['R', 'RSOL']].forEach(([c, l]) => cmp(`${PH[b.kind]} · pieu ${n} plan ${pl} ${l} à ${fmt(r.s, 2)}`, q[c], r[c], mx[c])); });
        }
      }
    }
    st.worst.sort((a, b) => b[0] - a[0]);
    return st;
  }
  function renderCtl() {
    $('valid').innerHTML = `Le moteur a été confronté aux listings du logiciel HADÈS 5.5 de cinq jeux de données réels (culées et piles de ponts, 4 à 8 pieux Ø1,20 à 1,25 m, 2 à 5 couches, ELU, ELS rare et quasi permanent, séisme, déplacement libre du sol réglementaire) :
      <b>119 172 valeurs comparées, 100 % à moins de 1 %</b> (déplacements de la semelle, déplacements et efforts en tête, profils complets X, X−g, rotation, M, V et réaction du sol, en différé, en instantané et en cumul).
      L'exemple du manuel (pieu HP incliné, plastification, version 5.1 du programme) est retrouvé à 1 % près sur 88 % des valeurs, les écarts restants portant sur les petits moments du pieu métallique incliné.`;
    if (!CTL) { $('ctlSum').innerHTML = ''; $('ctlR').innerHTML = ''; return; }
    let tot = { n: 0, ok1: 0, ok3: 0 }, rows = [], worst = [];
    CTL.forEach((f) => { if (f.err) { rows.push([esc(f.name), '—', '—', '—', `<span class="ko">${esc(f.err)}</span>`]); return; } tot.n += f.st.n; tot.ok1 += f.st.ok1; tot.ok3 += f.st.ok3; rows.push([esc(f.name), esc(f.combo), f.st.n, fmt(100 * f.st.ok1 / f.st.n, 2) + ' %', fmt(100 * f.st.ok3 / f.st.n, 2) + ' %']); worst.push(...f.st.worst.slice(0, 15).map((w) => [f.name, ...w])); });
    $('ctlSum').innerHTML = tot.n ? BA.kpis([{ l: 'Valeurs comparées', v: tot.n.toLocaleString('fr-FR') }, { l: 'À moins de 1 %', v: fmt(100 * tot.ok1 / tot.n, 2), u: '%', hi: true }, { l: 'À moins de 3 %', v: fmt(100 * tot.ok3 / tot.n, 2), u: '%' }]) : '';
    worst.sort((a, b) => b[1] - a[1]);
    $('ctlR').innerHTML = BA.card('Fichiers comparés', BA.table(['Fichier', 'Combinaison', 'Valeurs', '≤ 1 %', '≤ 3 %'], rows, { leftText: true })) +
      BA.card('Plus grands écarts', BA.table(['Fichier', 'Valeur', 'BridgeAI', 'HADÈS', 'Écart'], worst.slice(0, 25).map((w) => [esc(w[0]), esc(w[2]), Number.isFinite(w[3]) ? w[3].toPrecision(4) : '—', Number.isFinite(w[4]) ? w[4] : '—', `<span class="${w[1] > 0.01 ? 'ko' : 'ok'}">${fmt(100 * w[1], 2)} %</span>`]), { leftText: true }));
  }
  $('bCtl').onclick = () => {
    if (!RES) { alert('Calculez d’abord les données.'); return; }
    const i = document.createElement('input'); i.type = 'file'; i.accept = '.res,.RES,.txt'; i.multiple = true;
    i.onchange = async () => {
      CTL = [];
      for (const f of i.files) {
        const t = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsText(f, 'windows-1252'); });
        const base = f.name.replace(/\.res$/i, '').toLowerCase();
        let k = S.combos.findIndex((c) => String(c.nom).toLowerCase() === base);
        if (k < 0 || !RES.R[k]) { CTL.push({ name: f.name, err: 'aucune combinaison de ce nom dans l’onglet Efforts' }); continue; }
        CTL.push({ name: f.name, combo: S.combos[k].nom, st: compare(RES.R[k], t) });
      }
      renderCtl();
    };
    i.click();
  };

  /* ───────────── Note de calcul ───────────── */
  function note() {
    if (dirty) compute();
    if (!RES) { alert(ERR || 'Calcul impossible'); return; }
    const M = RES.M, sec = [];
    sec.push({ titre: 'Hypothèses et méthode', html: `<p>Calcul des sollicitations dans une fondation profonde spatiale par la méthode du logiciel HADÈS 5.5 (SETRA) : semelle infiniment rigide, pieux en poutres d'Euler-Bernoulli sur appuis élasto-plastiques (deux modules, deux paliers), effort normal par la raideur EA/L, torsion GJ/L. Résolution exacte par intervalle de calcul, itérations sur les zones de plasticité (NITER = ${M.opts.niter}). Pour chaque combinaison, la part instantanée est un incrément calculé à partir de l'état d'équilibre sous la part différée. Repère direct, Z vertical descendant ; efforts appliqués en O, sans pondération ajoutée.</p>` });
    sec.push({ titre: 'Pieux', html: BA.table(['Pieu', 'x', 'y', 'z', 'L', 'θ', 'φ', 'ψ', 'Géo', 'Mat.', 'Pied X / Y', 'Tête X / Y'], M.piles.map((p) => [p.n, fmt(p.x, 2), fmt(p.y, 2), fmt(p.z, 2), fmt(p.L, 2), fmt(p.teta, 1), fmt(p.phi, 1), fmt(p.psi, 1), p.geo, p.mat1 + (p.mat2 !== p.mat1 ? '/' + p.mat2 : ''), p.pied.x.t + ' / ' + p.pied.y.t, p.tete.x + ' / ' + p.tete.y])) + `<div style="display:flex;gap:16px;align-items:flex-start"><div style="width:46%">${$('dPlan').innerHTML}</div><div style="width:46%">${$('dCoupe').innerHTML}</div></div>` });
    sec.push({ titre: 'Sections et matériaux', html: BA.table(['Géométrie', 'Type', 'IX (m⁴)', 'IY (m⁴)', 'A (m²)', 'DX', 'DY'], M.geos.map((g, i) => { const p = H.geoProps(g); return ['G' + (i + 1), g.type + (g.ref && g.type === 'HP' ? ' ' + g.ref : ''), p.IX.toExponential(3), p.IY.toExponential(3), fmt(p.A, 4), fmt(p.DX, 3), fmt(p.DY, 3)]; })) +
      BA.table(['Matériau', 'Type', 'Ei (MPa)', 'Ev (MPa)'], M.mats.map((m, i) => { const p = H.matProps(m); return ['M' + (i + 1), m.type + (m.fc ? ' fc = ' + m.fc + ' MPa' : ''), fmt(p.Ei / 1000, 0), fmt(p.Ev / 1000, 0)]; })) });
    sec.push({ titre: 'Sol', html: BA.table(['Couche', 'Épaisseur (m)', 'Pendages'], M.sol.couches.map((c, i) => [i + 1, fmt(c.h, 2), `${fmt(c.a, 1)}° / ${fmt(c.b, 1)}°`])) + $('lawTab').innerHTML });
    sec.push({ titre: 'Combinaisons (torseurs en O)', html: BA.table(['Combinaison', 'Part', 'FX', 'FY', 'FZ', 'MX', 'MY', 'MZ'], RES.C.flatMap((c) => [[c.nom, 'différée', ...c.d.map((v) => fmt(v, 1))], ['', 'instantanée', ...c.i.map((v) => fmt(v, 1))]])) });
    RES.R.forEach((R) => {
      const Ph = R.cum || R.ins || R.dif;
      sec.push({ titre: `Résultats — ${R.nom} (cumul)`, html: BA.table(['Pieu', 'N', 'FX', 'FY', 'MX tête', 'MY tête', '|M| max', 'z', 'DX (mm)', 'DY (mm)'], R.sum.map((p) => [p.n, fmt(p.N, 0), fmt(p.Tx, 1), fmt(p.Ty, 1), fmt(p.Mx, 1), fmt(p.My, 1), fmt(p.Mmax, 1), fmt(p.zM, 2), mm(p.Dx), mm(p.Dy)])) +
        `<p>Déplacement de la semelle : DEPX ${mm(Ph.Q[0])} mm, DEPY ${mm(Ph.Q[1])} mm, DEPZ ${mm(Ph.Q[2])} mm. Itérations : différé ${R.dif ? R.dif.it : '–'}, instantané ${R.ins ? R.ins.it : '–'}.</p>` + (() => {
          const k = R.sum.reduce((a, p, i) => (p.Mmax > R.sum[a].Mmax ? i : a), 0), pp = Ph.piles[k], pl = R.sum[k].MyF >= R.sum[k].MxF ? 'X' : 'Y', X = pl === 'X';
          const pts = pp.planes[pl];
          return `<p>Profils du pieu ${pp.n} (le plus sollicité), plan ${X ? "XiZi" : "YiZi"} :</p><div style="display:flex;gap:8px;max-width:560px">${[profileSVG(pts, 'd', X ? 'X' : 'Y', 'mm', (r) => r.d * 1000), profileSVG(pts, 'M', X ? 'MY' : 'MX', 'kN·m', (r) => r.M), profileSVG(pts, 'V', X ? 'VX' : 'VY', 'kN', (r) => r.V), profileSVG(pts, 'R', 'RSOL', 'kN/m', (r) => r.R)].map((v) => `<div style="width:24%">${v}</div>`).join('')}</div>`;
        })() });
    });
    const E = exploitation();
    sec.push({ titre: 'Exploitation', html: BA.table(['Combinaison', 'Cat.', 'N min', 'Limite', 'N max', 'Limite', 'Vérif.'], E.rows.map((x) => [x.r.nom, x.L.lab, fmt(x.nmin, 0), fmt(x.lmn, 0), fmt(x.nmax, 0), fmt(x.lmx, 0), x.ok ? 'OK' : 'NON'])) });
    BA.note({ titre: 'HADÈS — ' + (S.projet.nom || 'fondation profonde'), code: 'HADÈS', regl: 'Méthode HADÈS 5.5 (SETRA) · Fascicule 62 titre V', projet: [S.projet.ouvrage, S.projet.ingenieur].filter(Boolean).join(' · '), sections: sec });
  }

  /* ───────────── Actions ───────────── */
  function loadState(St) { S = St; BA.store.save(KEY, S); renderIn(); compute(); }
  $('bCalc').onclick = compute;
  $('bNote').onclick = note;
  $('bImp').onclick = () => BA.store.pick('.prn,.dat,.PRN,.DAT,.txt', (t, name) => {
    try {
      const P = H.parse(t), C = H.combosFromScript(P.model, P.script);
      P.model.titre = P.model.titre || name.replace(/\.\w+$/, '');
      const St = fromModel(P.model, C); St.projet.nom = name.replace(/\.\w+$/, '');
      loadState(St);
      if (P.warn.length) $('status').innerHTML += ` <span class="warn">· ${P.warn.length} ligne(s) ignorée(s)</span>`;
    } catch (e) { alert('Fichier de commandes illisible : ' + e.message); }
  });
  $('bExp').onclick = () => {
    try { const M = toModel(S), sc = H.applyCombos(M, combosOf(S)); dl((S.projet.nom || 'hades').replace(/[^\w.-]+/g, '_') + '.prn', H.toCommands(M, sc)); } catch (e) { alert(e.message); }
  };
  const menu = $('mFile');
  $('bMore').onclick = (e) => { e.stopPropagation(); menu.classList.toggle('open'); };
  document.addEventListener('click', () => menu.classList.remove('open'));
  menu.querySelector('.dd').onclick = (e) => {
    const a = e.target.dataset.a; if (!a) return; menu.classList.remove('open');
    if (a === 'save') BA.store.download((S.projet.nom || 'hades').replace(/[^\w.-]+/g, '_') + '.json', S);
    if (a === 'open') BA.store.pick('.json', (t) => { try { loadState(Object.assign(exempleDefaut(), JSON.parse(t))); } catch (er) { alert('Projet illisible : ' + er.message); } });
    if (a === 'resAll' && RES) RES.R.forEach((_, i) => setTimeout(() => { const r = resOf(i); dl(r.nom, r.txt); }, i * 250));
    if (a === 'exDef') loadState(exempleDefaut());
    if (a === 'exMan') { const P = H.parse(EX1); const St = fromModel(P.model, H.combosFromScript(P.model, P.script)); St.projet.nom = 'Exemple du manuel HADÈS (ex1)'; St.cap.fc = 24; loadState(St); }
    if (a === 'new') { const St = exempleDefaut(); St.projet.nom = 'Nouvelle fondation'; St.piles = [pileRow(1, 0, 0, 15)]; St.combos = [cmb('cas1', 'ELU', [0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0])]; loadState(St); }
  };
  $('bGrid').onclick = () => {
    const g = BA.read([{ id: 'gnx' }, { id: 'gny' }, { id: 'gex' }, { id: 'gey' }, { id: 'gL' }], 'g_'); S.grid = g;
    const nx = Math.max(1, Math.round(g.gnx)), ny = Math.max(1, Math.round(g.gny)), out = []; let n = 1;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) out.push(Object.assign({}, S.piles[0] || pileRow(1, 0, 0, g.gL), { n: n++, x: +((i - (nx - 1) / 2) * g.gex).toFixed(3), y: +((j - (ny - 1) / 2) * g.gey).toFixed(3), L: g.gL }));
    S.piles = out; renderPiles(); changed();
  };
  document.querySelectorAll('#tabs .t').forEach((b) => (b.onclick = () => {
    ui.tab = b.dataset.t; document.querySelectorAll('#tabs .t').forEach((x) => x.classList.toggle('on', x === b));
    document.querySelectorAll('.pane').forEach((p) => p.classList.toggle('on', p.id === 'p-' + ui.tab));
    if (['res', 'exp', 'lst', 'ctl'].includes(ui.tab) && dirty) compute();
  }));

  /* exemple du manuel HADÈS 5.5 (§7.7) : 3 pieux, dont un profilé HP incliné, sol pressiométrique, déplacement du sol */
  const EX1 = `cr geo circ 1.1\ncr geo hp '220x57'\ncr mat beton 24 o\ncr mat acier\ncr depsol nul\ncr depsol regl 2 0 13 .18 .5 0\ncr geosol topo o 3 6 8 4\ncr geosol decoupe 1 1\ncr p 1 typgeo 2\ncr p 1 typmat 2\ncr pieu 1 coorxy 4 0\ncr pieu 2 coorxy -4 3\ncr p 3 coorxy -4 -3\ncr pieu 1 longu 15\ncr p 2 l 17\ncr p 3 l 18\ncr p 1 phi 20\ncr limitx 1 encas\ncr limity 1 encas\ncr limitx 2 artic\ncr pieu 1 typgzx 2\ncr pieu 2 typgzx 2\ncr p 3 typgzx 2\ncr mecsol_regl 1 coef 1500 .5 400 30\ncr mecsol_regl 2 coef 3200 .5 700 50\ncr mecsol_regl 3 coef 10000 .5 1500 100\ncr efinst 1000 3000 1000 0 0 0\ncr efdiff 500 0 0 0 0 0\nex dif 1 plans\nex ins 1 plans\nsa res\nex1.res\n\nq\nn\nn\n`;

  renderIn();
  compute();
})();
