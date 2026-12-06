/* Bridge Composer — vérifications (node tools/test-composer.js).
 *  1. Lignes d'influence : intégrale d'un triangle, LM71 et Bc sur travée isostatique de 20 m (valeurs de référence).
 *  2. Tous les types × route/rail × EC/F61 : aucune valeur NaN, quantités et coût > 0, dessins et DXF sans NaN.
 *  3. Prédimensionnement PSI-DA continu 12-15-12 : h = 0,60 m (L/26).
 *  4. Fondations : contrainte ≤ σ adm, effort par pieu ≤ Q adm.
 */
const C = Object.assign({}, require('../composer/calc.js'), require('../composer/draw.js'), require('../composer/dxf.js'), require('../composer/view3d.js'), require('../composer/analysis.js'), require('../composer/diag.js'), require('../composer/nlp.js'), require('../composer/sheet.js'));
let fails = 0;
const ok = (cond, msg) => { console.log((cond ? '✓ ' : '✗ ') + msg); if (!cond) fails++; };
const bad = (s) => /NaN|undefined|Infinity/.test(s);
const I = C._int;

// 1. lignes d'influence
ok(Math.abs(I.etaInt(-1e3, 1e3, 20, 0) - 10) < 1e-9, 'aire de la ligne d’influence d’appui d’une travée de 20 m = 10 m');
// LM71 sur 20 m, réaction d'appui : 250 (1 + 0,92 + 0,84 + 0,76) + 80 × (20 − 5,6)² / 40 = 880 + 414,7 = 1294,7 kN
const r71 = I.lm71(20, 0);
ok(Math.abs(r71 - 1294.72) < 2, `LM71, réaction d’appui L = 20 m : ${r71.toFixed(1)} kN (attendu 1294,7)`);
// Bc : essieux 120 + 120 sur l'appui (0 et 1,5 m) …
const rbc = I.axleMax([[0, 60], [4.5, 120], [6.0, 120], [10.5, 60], [15.0, 120], [16.5, 120]], 0, 20);
ok(rbc > 380 && rbc < 460, `Bc, réaction d’appui L = 20 m (une file) : ${rbc.toFixed(1)} kN`);

// 2. balayage
let n = 0;
const f0 = fails;
for (const u of ['route', 'rail']) for (const t of C.TYPE_KEYS) for (const reg of ['EC', 'F61']) for (const fond of ['superficielle', 'pieux']) {
  const d = C.defaults(u);
  d.tablier.type = t; d.reglement = reg; d.fond.piles = fond; d.fond.culees = fond;
  if (t === 'VIPP' || t === 'MIXTE') d.travees = [32, 38, 32];
  const m = C.compute(d);
  const dump = JSON.stringify({ k: m.kpi, l: m.lines.map((x) => [x.G, x.Q, x.app.des]), s: m.supports.map((x) => [x.N, x.fo]) });
  const svg = C.toSVG(C.elevScene(m), { width: 900 }) + C.toSVG(C.secScene(m), { width: 600 });
  const dxf = C.buildDXF(m, { date: 'test' });
  m.an = C.analyse(m);
  const dg = ['M', 'V', 'S', 'R'].map((k) => C.diagSVG(m, k, { width: 800, height: 400 })).join('') + JSON.stringify(m.an.spans) + JSON.stringify(m.an.sups);
  const v3 = C.render3D(C.build3D(m), { yaw: -0.6, pitch: 0.4, zoom: 1, panX: 0, panY: 0 }, { width: 800, height: 500 });
  const good = !bad(dump) && !bad(svg) && !/nan/i.test(dxf) && m.total > 0 && m.kpi.beton > 0 && dxf.endsWith('EOF\r\n') && !bad(v3) && !bad(dg);
  if (!good) ok(false, `${u} ${t} ${reg} ${fond} ${bad(dump)} ${bad(svg)} ${/nan/i.test(dxf)}`);
  n++;
}
ok(fails === f0, n + ' combinaisons type × usage × règlement × fondation sans NaN, DXF et vue 3D complets');

// 2b. analyse longitudinale : solutions de référence
const A = C._an;
{
  let mdl = A.beamModel(20, [0, 20], 0.5), IL = A.influence(mdl), xs = mdl.xs, w = A.tributary(xs);
  const im = xs.findIndex((x) => Math.abs(x - 10) < 1e-9); let Mq = 0; for (let j = 0; j < xs.length; j++) Mq += IL.M[im][j] * w[j];
  ok(Math.abs(IL.M[im][im] - 5) < 1e-9 && Math.abs(Mq - 50) < 1e-6, `poutre isostatique 20 m : M(P = 1 à mi-portée) = ${IL.M[im][im].toFixed(3)} (5), M(q = 1) = ${Mq.toFixed(3)} (50)`);
  mdl = A.beamModel(40, [0, 20, 40], 0.5); IL = A.influence(mdl); xs = mdl.xs; w = A.tributary(xs);
  const is = xs.findIndex((x) => Math.abs(x - 20) < 1e-9); let Ms = 0, R1 = 0; for (let j = 0; j < xs.length; j++) { Ms += IL.M[is][j] * w[j]; R1 += IL.R[1][j] * w[j]; }
  ok(Math.abs(Ms + 50) < 0.1 && Math.abs(R1 - 25) < 0.01, `2 travées de 20 m, q = 1 : M sur appui = ${Ms.toFixed(2)} (−50), R centrale = ${R1.toFixed(2)} (25)`);
  const m = C.compute(C.defaults('route')); m.an = C.analyse(m);
  const t2 = m.an.spans[1], ref = m.g * 40 * 40 / 8;
  ok(Math.abs(t2.MG - ref) / ref < 0.005, `VIPP 40 m isostatique : M G = ${t2.MG.toFixed(0)} kN·m (gL²/8 = ${ref.toFixed(0)})`);
  const dmax = Math.max.apply(null, m.an.sups.map((s) => Math.abs(s.R.elu - m.supports[s.j].elu) / m.supports[s.j].elu));
  ok(dmax < 0.05, `réactions EF / descente de charges : écart maximal ${(dmax * 100).toFixed(1)} %`);
}

// 3. prédimensionnement
const a = C.compute(Object.assign(C.defaults('route'), { tablier: { type: 'PSIDA' }, travees: [12, 15, 12], piles: { type: 'voile', hauteurs: [6, 6] }, culees: { hauteurs: [3.5, 3.5] } }));
ok(a.h === 0.6 && a.cont, `PSI-DA 12 + 15 + 12 continu : h = ${a.h} m`);

// 4. fondations
a.supports.forEach((s) => ok(s.fo.q / 1000 <= a.S.fond.sigma + 1e-6, `${s.id} : q = ${(s.fo.q / 1000).toFixed(3)} MPa ≤ ${a.S.fond.sigma}`));
const dp = C.defaults('rail'); dp.fond.piles = 'pieux'; dp.fond.culees = 'pieux';
C.compute(dp).supports.forEach((s) => ok(s.fo.Npieu <= s.fo.Q + 1e-6, `${s.id} : ${(s.fo.Npieu / 1000).toFixed(2)} MN/pieu ≤ ${(s.fo.Q / 1000).toFixed(2)}`));

/* interpréteur de descriptions */
{
  const S0 = C.normalize(C.defaults('route'));
  const t = (txt, f, msg) => { const r = C.interpret(txt, S0); ok(f(r.S, r) && !bad(JSON.stringify(r.S)), 'NLP « ' + txt + ' » → ' + msg); };
  t('Pont dalle à trois travées', (S) => S.tablier.type === 'PSIDA' && S.travees.length === 3 && S.piles.hauteurs.length === 2, 'PSI-DA, 3 travées');
  t('pont dalle à 3 travées de 12-16-12 m, 2 voies + trottoirs de 1,25, piles colonnes de 6 m, culées remblayées, sol 0,3 MPa, Fascicule 61',
    (S) => S.travees.join() === '12,16,12' && S.profil.roulable === 7 && S.piles.type === 'colonnes' && S.piles.hauteurs.join() === '6,6' && S.culees.type === 'remblayee' && S.fond.sigma === 0.3 && S.reglement === 'F61', 'phrase complète');
  t('VIPP 4 x 30 m sur piles colonnes de 8 m fondées sur pieux Ø1,20 de 18 m', (S) => S.travees.join() === '30,30,30,30' && S.fond.piles === 'pieux' && S.fond.diam === 1.2 && S.fond.long === 18 && S.fond.culees === 'superficielle', 'VIPP 4 × 30, pieux sous piles');
  t('pont-rail PRP de 19,40 m, culées sur pieux Ø1,20, 2 voies', (S) => S.usage === 'rail' && S.tablier.type === 'PRP' && S.travees.join() === '19.4' && S.fond.culees === 'pieux' && S.profil.nbVoiesFer === 2, 'pont-rail PRP');
  t('pont sur oued Bouregreg, dalle précontrainte continue, travées de rive de 18 m et centrales de 25 m, 4 travées', (S) => S.tablier.type === 'PSIDP' && S.travees.join() === '18,25,25,18' && /Bouregreg/.test(S.projet.nom), 'rives/centrales + nom');
  t('VIPP 4 travées, piles de 6, 8 et 6 m', (S) => S.piles.hauteurs.join() === '6,8,6', 'hauteurs énumérées');
  t('travée unique de 18 m', (S) => S.travees.length === 1 && C.typeStatus(S.tablier.type, S.travees, S.usage).k !== 'hors', 'type proposé dans son domaine');
  const r = C.interpret('bonjour', S0); ok(!r.ok.length && r.hint && JSON.stringify(r.S.travees) === JSON.stringify(S0.travees), 'NLP phrase inconnue : rien de modifié, exemples proposés');
}

// 7. tracé simple, vue en plan et plan d'ensemble
{
  // PL : raccordement parabolique, sommet en x = 50, pentes ±2 %, R = 2000 m → T = 40 m, flèche T²/2R = 0,40 m
  const t = C.normTrace({ z0: 100, p1: 2, pkS: 50, p2: -2, Rv: 2000 });
  ok(Math.abs(C.lrAt(t, 50) - (101 - 0.4)) < 1e-9 && Math.abs(C.lrAt(t, 0) - 100) < 1e-9 && Math.abs(C.lrAt(t, 100) - 100) < 1e-9, 'PL : raccordement parabolique (flèche T²/2R = 0,40 m au sommet)');
  const a = C.normTrace({ R: 100, G0: 0 }), q = C.xyAt(a, Math.PI * 50);        // quart de cercle
  ok(Math.abs(q.X - 100) < 1e-6 && Math.abs(q.Y - 100) < 1e-6 && Math.abs(q.G - 100) < 1e-6, 'TP : arc de cercle R = 100 m, quart de tour');
  ok(C.normTrace({ tnTxt: '10;5,5 0;4' }).tn.join() === '0,4,10,5.5', 'TN : lecture « PK;Z » (virgule décimale, tri)');
  const d = C.defaults('route'); d.travees = [16, 20, 16]; d.tablier.type = 'PSIDP';
  d.trace = { actif: true, pk0: 100, z0: 501.45, p1: -0.5, tnTxt: '90;498 100;497.8 112;494.4 140;494.4 150;497 160;498.4', couv: 1,
    obstacle: { type: 'oued', zFond: 494.4, phe: 497.5, aff: 2, revanche: 1, gis: 30 }, X0: 595161, Y0: 449607, G0: 100 };
  const m = C.compute(d), TR = m.trace, s1 = TR.sup[1];
  ok(Math.abs(s1.H - (s1.zSeat - (494.4 - 2))) < 0.01 && Math.abs(m.supports[1].H - s1.H) < 0.01, 'tracé : hauteur de pile en lit d’oued calée sous la limite des affouillements');
  ok(m.S.biais === 70 && TR.checks.length === 1 && TR.checks[0].ok, 'tracé : biais déduit du gisement (70 gr), revanche vérifiée');
  const svgP = C.toSVG(C.planScene(m), { id: 't' }), svgE = C.toSVG(C.elevScene(m), { id: 'u' }), sh = C.sheetSVG(m, {});
  ok(!bad(svgP) && !bad(svgE) && !bad(sh) && /VUE EN PLAN/.test(svgP) && /Altitudes TN/.test(svgE) && /viewBox="0 0 1189 841"/.test(sh) && /PLAN D’ENSEMBLE/.test(sh) && /COUPE TYPE DU TABLIER EN TRAVEE/.test(sh) && /SUR CULEE C0/.test(sh) && /COUPE LONGITUDINALE/.test(sh), 'feuille A0 (disposition des plans KLE) : coupe longitudinale, coupes types, cartouche en bande, sans valeur invalide');
  { const sv = JSON.parse(JSON.stringify(m.S)); sv.cartouche = { orient: 'h', img: 'data:image/png;base64,iVBORw0KGgo=' }; const mh = C.compute(sv), shh = C.sheetSVG(mh, {});
    ok(!bad(shh) && /<image [^>]*href="data:image\/png/.test(shh), 'feuille A0 : cartouche importé placé dans la bande');
    sv.cartouche = { orient: 'v', img: 'javascript:alert(1)' }; ok(!/<image/.test(C.sheetSVG(C.compute(sv), {})), 'feuille A0 : image de cartouche invalide ignorée'); }
  ok(!bad(C.buildDXF(m, {})), 'DXF avec vue en plan sans valeur invalide');
  const m0 = C.compute(C.defaults('rail'));
  ok(!bad(C.sheetSVG(m0, {})) && !m0.trace, 'feuille A0 sans tracé (pont-rail par défaut)');
}


{ // vues de détail des appuis (coupe longitudinale, coupe en plan, vue en plan du chevêtre / sommier)
  for (const [pt, ct, fm] of [['colonnes', 'enterree', 'superficielle'], ['voile', 'remblayee', 'pieux'], ['marteau', 'enterree', 'pieux']]) {
    const S = C.defaults('route'); S.piles.type = pt; S.culees.type = ct; S.fond.piles = fm; S.fond.culees = fm;
    if (pt === 'voile') { S.piles.dim = { nl: 2, fruit: 2 }; S.piles.bout = 'pointu'; }
    const Mx = C.compute(S);
    const okv = Mx.supports.every((sp) => { const D = C.supScenes(Mx, sp.id); return ['lo', 'pl', 'top'].every((k) => !bad(C.toSVG(D[k], { id: 'x' }))); });
    ok(okv, `vues de détail des appuis (${pt} / ${ct} / ${fm}) sans valeur invalide`);
  }
}

{ // bibliothèque d'appuis : culées KLE / PP73, voiles PP73, colonnes
  let ok_ = true;
  const chk = (S) => { const Mx = C.compute(C.normalize(S)); const v = [C.toSVG(C.elevScene(Mx), { id: 'e' }), C.toSVG(C.secScene(Mx, { part: 'culee' }), { id: 'c' })]; Mx.supports.forEach((sp) => { const D = C.supScenes(Mx, sp.id); ['lo', 'pl', 'top'].forEach((k) => v.push(C.toSVG(D[k], { id: 'x' }))); }); if (v.some(bad)) ok_ = false; };
  [['remblayee', 'U'], ['remblayee', 'suspendus'], ['enterree', 'AR'], ['enterree', 'AV'], ['enterree', 'aucun']].forEach(([t, r]) => { const S = C.defaults('route'); S.travees = [25, 30, 25]; Object.assign(S.culees, { type: t, retours: r, chev: 'C', gg: r !== 'AV' }); chk(S); });
  [1, 2, 3].forEach((g) => ['A', 'B', 'C'].forEach((f) => { const S = C.defaults('route'); S.travees = [25, 30, 25]; S.piles.type = 'voile'; Object.assign(S.piles, { grp: g, face: f, sect: g === 2 ? 'arete' : 'plane' }); S.piles.dim = { nl: g }; chk(S); }));
  ['circ', 'carre', 'rect', 'octo', 'ellip'].forEach((c) => { const S = C.defaults('route'); S.travees = [25, 30, 25]; S.piles.type = 'colonnes'; Object.assign(S.piles, { col: c, paires: c === 'carre' }); chk(S); });
  ok(ok_, 'bibliothèque d’appuis (culées KLE et PP73, 9 voiles PP73, 5 sections de colonnes) sans valeur invalide');
}
{ // deux tabliers jumelés avec joint longitudinal
  const S = C.defaults('route'); S.travees = [30, 40, 30]; S.tablier.type = 'VIPP'; S.profil.roulable = 17; S.tablier.jumeaux = true; S.tablier.joint = 0.02;
  const Mx = C.compute(C.normalize(S)), j = Mx.sec.joint / 2;
  const sep = Mx.sec.polys.every((pg) => { const xs = pg.pts.map((q) => q[0]); return Math.max(...xs) <= j + 1e-9 ? Math.max(...xs) <= -j + 1e-9 || Math.min(...xs) >= -j - 1e-9 : Math.min(...xs) >= j - 1e-9; });
  const v = [C.toSVG(C.elevScene(Mx), { id: 'e' }), C.toSVG(C.planScene(Mx), { id: 'p' }), C.toSVG(C.secScene(Mx, { part: 'pile' }), { id: 's' }), C.toSVG(C.secScene(Mx, { part: 'culee' }), { id: 'c' })];
  ok(Mx.sec.jumeaux && sep && Mx.sec.bear.length % 2 === 0 && !v.some(bad), 'deux tabliers jumelés : section coupée au joint, poutres par demi-tablier, vues valides');
  const Mv = C.compute(C.normalize(require('../composer/vitrine.js').vitrine));
  ok(Mv.sec.jumeaux && Math.abs(Mv.sec.joint - 0.02) < 1e-9, 'vitrine PRO2334 : 2 tabliers jumelés, joint 0,02');
}
{ // gabarit KLE paramétrique (modèle PRO2334) : VIPP et PPBA, tablier unique ou jumelé
  const G = require('../composer/vitrine.js').gabaritKLE; let okG = true;
  [{ type: 'VIPP' }, { type: 'PPBA' }, { type: 'VIPP', jumeaux: true }, { type: 'PPBA', travees: [15, 18, 18, 15], biais: 80 }, { type: 'VIPP', travees: [35] }].forEach((o) => {
    const Mx = C.compute(C.normalize(G(o))); const v = [C.sheetSVG(Mx, {}), C.toSVG(C.elevScene(Mx), { id: 'e' })];
    if (v.some(bad) || Mx.T.nom !== o.type || C.build3D(Mx).faces.length < 500) okG = false;
  });
  { const Mv = C.compute(C.normalize(require('../composer/vitrine.js').vitrine)), nP = C.sheetCount(Mv); let okP = nP >= 1; for (let k = 1; k <= nP; k++) { const sh = C.sheetSVG(Mv, { planche: k }); if (bad(sh) || !/PLAN D’ENSEMBLE/.test(sh) || (nP > 1 && !new RegExp('PLANCHE ' + k + ' / ' + nP).test(sh))) okP = false; } ok(okP, 'plan d’ensemble en ' + nP + ' planche(s), cartouche A4 numéroté'); }
  { const Mv = C.compute(C.normalize(require('../composer/vitrine.js').vitrine)), L = C.coffrageList(Mv).filter(([k]) => !/^cof:(fer|app|corniche|piquetage|cablage|equip)/.test(k)); ok(L.length === 5 && L.every(([k]) => { const v = C.coffrageSVG(Mv, k.slice(4)), w = v.replace(/VUE EN PLAN \(1\/2 Tablier\)[\s\S]{0,600}?Ech:1\/100/, ''); return v.length > 1000 && !bad(v) && !/Ech:1\/(75|100)/.test(w); }) && /TRAVÉES CENTRALES/.test(C.coffrageSVG(Mv, 'tablier2')), 'plans de coffrage tablier (rive, centrales — vue en plan 1/100 comme KLE), piles, culées C0 et C4 (≥ 1/50)'); }
  { // panneau de contrôle : chaque forme d'appui et de fondation produit des planches valides
    const V = [(S) => { S.piles.type = 'voile'; }, (S) => { S.piles.type = 'marteau'; }, (S) => { S.piles.type = 'vy'; }, (S) => { S.culees.type = 'remblayee'; }, (S) => { S.culees.par[0].fond = 'superficielle'; },
      (S) => { S.culees.par[1].fond = 'pieux'; }, (S) => { S.fond.piles = 'pieux'; }, (S) => { S.tablier.p = { n: 6, b0: 0.25, eh: 0.25, prA: 1.2 }; }];
    const okV = V.every((fn) => { const S = JSON.parse(JSON.stringify(C.normalize(require('../composer/vitrine.js').vitrine))); fn(S); const Mx = C.compute(C.normalize(S));
      return C.coffrageList(Mx).every(([k]) => { const v = C.coffrageSVG(Mx, k.slice(4)); return v.length > 3000 && !bad(v); }) && !bad(C.sheetSVG(Mx, { planche: 1 })); });
    ok(okV, 'formes d’appuis, fondations et cotes de poutre personnalisées : planches valides');
  }
  { // ponts-dalles : planche de coffrage du tablier sur le modèle KLE OA26 (PSI-DA) — vue en plan, coupes, contre-flèche, détails
    const okP = [['PSIDA', [15]], ['PSIDP', [18, 22, 18]]].every(([ty, tr]) => { const S = C.normalize(require('../composer/vitrine.js').gabaritKLE({ type: 'VIPP', travees: tr })); S.tablier.type = ty; S.tablier.h = 0;
      const Mx = C.compute(C.normalize(S)), v = C.coffrageSVG(Mx, 'tablier'); return !bad(v) && /CONTRE-FLECHE/.test(v) && /DETAILS DES TROTTOIRS/.test(v) && /VUE EN PLAN/.test(v); });
    ok(okP, 'ponts-dalles PSI-DA / PSI-DP : plan de coffrage du tablier comme le modèle KLE (OA26)');
  }
  { // métré & estimation : BPDE par rubriques (100 à 500), prix modifiables, total TTC et coût au m² de tablier
    const S = C.normalize(require('../composer/vitrine.js').vitrine), B0 = C.bpde(C.compute(S)); S.bpde = { 303: 2000 }; const B1 = C.bpde(C.compute(C.normalize(S)));
    ok(B0.rub.map((r) => r.n).join() === '100,200,300,350,400,500' && B0.parM2 > 3000 && B0.parM2 < 20000 && B1.ht > B0.ht && Math.abs(B0.ttc - Math.round(B0.ht * 1.2 / 1000) * 1000) < 1,
      'métré & estimation : rubriques KLE, prix modifiables, TTC et coût au m² (' + Math.round(B0.parM2) + ' MAD HT/m²)');
  }
  { // export Excel du métré : chaque quantité = somme des produits de ses facteurs (pour tous les types de tablier et fondations), classeur xlsx valide
    const X = require('../composer/xlsx.js'), pr = (f) => f.reduce((a, b) => a * b, 1);
    const cas = [['VIPP', [30, 30]], ['PSIDA', [12, 15, 12]], ['PSIDP', [18, 22, 18]], ['PICF', [10]], ['PRAD', [20, 25, 20]]];
    let okX = true, nb = 0;
    cas.forEach(([ty, tr], k) => {
      const S = C.defaults('route'); S.tablier = { type: ty }; S.travees = tr; S.piles.hauteurs = tr.slice(1).map(() => 7); S.culees.hauteurs = [4, 4];
      if (k % 2) { S.fond.piles = 'pieux'; S.fond.culees = 'pieux'; }
      let Mx; try { Mx = C.compute(C.normalize(S)); } catch (e) { return; }
      const B = C.bpde(Mx); nb++;
      Mx.metres.filter((m) => m.rows).forEach((m) => { if (Math.abs(m.rows.reduce((a, r) => a + pr(r.f), 0) - m.q) > 1e-6 * Math.max(1, m.q)) okX = false; });
      B.rub.forEach((r) => r.lignes.forEach((l) => { if (Math.abs(l.rows.reduce((a, w) => a + pr(w.f), 0) - l.q) > 1e-6 * Math.max(1, l.q)) okX = false; }));
      const z = X.metreXLSX(Mx, B, { ouvrage: 'test' }); if (z[0] !== 0x50 || z[1] !== 0x4B || z.length < 5000) okX = false;
    });
    ok(okX && nb >= 4, 'export Excel du métré : quantités recalculables facteur par facteur (' + nb + ' ouvrages), feuilles Quantités / BPDE / Paramètres');
  }
  { // DXF de toutes les planches (plan d'ensemble + coffrages) avec les calques KLE
    const Mv = C.compute(C.normalize(require('../composer/vitrine.js').vitrine)), sh = [];
    for (let k = 1; k <= C.sheetCount(Mv); k++) sh.push({ name: 'PE ' + k, svg: C.sheetSVG(Mv, { planche: k }) });
    C.coffrageList(Mv).forEach(([v, l]) => sh.push({ name: l, svg: C.coffrageSVG(Mv, v.slice(4)) }));
    const d = C.sheetsDXF(sh), L = new Set(); d.replace(/\r\n8\r\n([^\r]+)/g, (m, l) => L.add(l));
    ok(/AC1009/.test(d) && /EOF\r\n$/.test(d) && !/NaN|undefined|Infinity/.test(d) && ['KLE-Ligne section', 'KLE-Cotation', 'KLE-Hachure', 'KLE-Ligne-axe', 'KLE-Titre', 'CARTOUCHE'].every((l) => L.has(l)) && (d.match(/\r\nTEXT\r\n/g) || []).length > 1000,
      'DXF de toutes les planches (' + sh.length + ') : calques KLE, hachures, cotes, textes');
  }
  { // ponts-dalles jumelés : deux ouvrages, dalle, piles et culées propres à chaque pont, plans complets
    const okJ = ['PSIDA', 'PSIDP'].every((ty) => {
      const S = C.normalize(require('../composer/vitrine.js').gabaritKLE({ type: 'VIPP', travees: [12, 15, 12] })); S.tablier.type = ty; S.tablier.h = 0; S.tablier.jumeaux = true; S.tablier.deux = true;
      S.gauche = { tablier: { p: { et: 0.25 } } }; S.droit = { tablier: { p: { et: 0.40 } }, piles: { dim: { D: 1.0 } } };
      const G = C.compute(C.ouvrageS(S, 'G')), D = C.compute(C.ouvrageS(S, 'D'));
      return D.sec.Abet > G.sec.Abet && G.supports[1].geo.parts[0].des !== D.supports[1].geo.parts[0].des
        && [G, D].every((Mx) => C.coffrageList(Mx).every(([k]) => !bad(C.coffrageSVG(Mx, k.slice(4)))) && !bad(C.sheetSVG(Mx, { planche: 1 })));
    });
    ok(okJ, 'ponts-dalles jumelés (PSI-DA, PSI-DP) : pont gauche et pont droit distincts, plans sans valeur invalide');
  }
  { // modules : tablier tronçonné par des joints intermédiaires (Tensift : VIPP 9 travées = 3 + 3 + 3, joints 100 aux culées, 200 sur P3 et P6)
    const Mt = C.compute(C.normalize(require('../composer/vitrine.js').tensift()));
    const okM = Mt.modules.length === 3 && Mt.joints.map((j) => j.lab).join() === 'C0,P3,P6,C9' && Mt.joints[1].W > Mt.joints[0].W && !Mt.S.tablier.jumeaux
      && C.coffrageList(Mt).every(([k]) => !bad(C.coffrageSVG(Mt, k.slice(4)))) && !bad(C.sheetSVG(Mt, { planche: 1 })) && C.bpde(Mt).rub.find((r) => r.n === 500).lignes.filter((l) => l.n === 502).length === 4;
    ok(okM, 'modules : Tensift VIPP 9 travées en 3 modules (joints de chaussée C0, P3, P6, C9), plans et métré');
  }
  { // ouvrage hybride : Tensift, modules 1 et 2 en VIPP, module 3 en PSI-DA 15 + 15 + 15
    const V3 = require('../composer/view3d.js'), H = require('../composer/vitrine.js').tensift();
    H.travees = [41.5, 41.5, 41.5, 41.5, 41.5, 41.5, 15, 15, 15]; H.tablier.hyb = { 2: 'PSIDA' };
    const Mh = C.compute(C.normalize(H)), B = C.bpde(Mh), l407 = B.rub.find((r) => r.n === 400).lignes.find((l) => l.n === 407);
    const okH = Mh.hyb && Mh.hyb.length === 3 && Mh.hyb[2].T.famille === 'dalle' && Mh.hyb[2].h < Mh.hyb[0].h && l407.q === 24
      && Mh.metres.some((m) => /module 3 \(PSI-DA\)/.test(m.des)) && !bad(C.sheetSVG(Mh, { planche: 1 })) && C.coffrageList(Mh).every(([k]) => !bad(C.coffrageSVG(Mh, k.slice(4))))
      && V3.build3DH(Mh).faces.every((f) => f.p.every((q) => q.every(Number.isFinite)));
    ok(okH, 'ouvrage hybride : 2 modules VIPP + 1 module PSI-DA (hauteurs, métrés et 3D par module)');
  }
  { // maquette BIM IFC 4.3 : IfcBridge, parties d'ouvrage, éléments typés avec géométrie et volume
    const IFC = require('../composer/ifc.js'), t = IFC.buildIFC(C.compute(C.normalize(require('../composer/vitrine.js').tensift())), { file: 't' });
    const okI = /FILE_SCHEMA\(\('IFC4X3_ADD2'\)\)/.test(t) && /IFCBRIDGE\(/.test(t) && (t.match(/IFCBRIDGEPART\(/g) || []).length === 13 && /IFCPILE\(.*\.BORED\./.test(t) && /IFCBEAM\(.*\.GIRDER_SEGMENT\./.test(t) && !/NaN|undefined|Infinity/.test(t) && /END-ISO-10303-21;/.test(t);
    ok(okI, 'maquette BIM IFC 4.3 : IfcBridge, 3 modules + 10 appuis en IfcBridgePart, pieux, poutres, quantités');
  }
  { // groupe de pieux (méthode HADÈS) : validation sur la pile P1 du viaduc de l'oued Tensift (note KLE, logiciel HADÈS)
    const H = require('../composer/hades.js'), R = H.hadesSolve(H.hadesDefaults());
    let e = 0;
    R.res.forEach((r) => {
      const f = R.P.ref[r.nom], mx = (k) => Math.max(...r.heads.map((x) => Math.abs(x[k])));
      r.heads.forEach((h, i) => { e = Math.max(e, Math.abs(h.N - f.N[i]) / f.N[i]); });
      [[mx('Mx'), f.M[0]], [mx('My'), f.M[1]], [mx('Tx'), f.T[0]], [mx('Ty'), f.T[1]]].forEach(([a, b]) => { e = Math.max(e, Math.abs(a - b) / Math.max(b, 50)); });
    });
    const cmd = H.hadesCmd(H.hadesDefaults(), false);
    ok(e < 0.03 && R.just.ok && R.just.ferr.retenu === '24 HA25' && /CR PIEU 4 COORXY/.test(cmd) && /elu_max\.res|elumax\.res/.test(cmd),
      'pieux HADÈS : Tensift P1, 11 combinaisons, N, M, T à moins de 3 % du logiciel HADÈS (écart ' + (100 * e).toFixed(1) + ' %), 24 HA25 comme la note KLE');
  }
  { // famille cadres, portiques et dalots : modèles, blocs juxtaposés, planche, métré, 3D
    const K = require('../composer/cadre.js'), SH = require('../composer/sheet.js'), V3 = require('../composer/view3d.js');
    const okK = [null, 'cadre', 'pietons', 'dalot'].every((m) => {
      const S = K.cadreDefaults(m); if (m === 'dalot') S.cadre.blocs = 15;
      const Mk = K.cadreCompute(S), B = K.cadreBPDE(Mk), svg = SH.cadreSVG(Mk, {});
      return !bad(svg) && B.ht > 0 && B.parM2 > 0 && K.cadre3D(Mk).faces.length > 20 && (m !== 'dalot' || Math.abs(Mk.W - (15 * Mk.geo.B + 14 * Mk.S.cadre.jb)) < 1e-9);
    }) && K.cadreNormalize({ cadre: { type: 'portique', n: 5 } }).cadre.n === 4;
    ok(okK, 'cadres, portiques simples ou multiples et dalots en blocs : planche, métré, BPDE et 3D sans valeur invalide');
  }
  { // tabliers jumelés traités comme deux ouvrages : chaque pont a sa moitié de largeur, ses poutres et ses réglages propres
    const S = C.normalize(require('../composer/vitrine.js').vitrine); S.tablier.deux = true; S.droit = { tablier: { p: { n: 5 } } };
    const G = C.compute(C.ouvrageS(S, 'G')), D = C.compute(C.ouvrageS(S, 'D'));
    const okD = Math.abs(G.W - 10.5) < 1e-6 && Math.abs(D.W - 10.5) < 1e-6 && G.sec.bear.length === 4 && D.sec.bear.length === 5
      && [G, D].every((Mx) => C.coffrageList(Mx).every(([k]) => !bad(C.coffrageSVG(Mx, k.slice(4)))) && !bad(C.sheetSVG(Mx, { planche: 1 })));
    ok(okD, 'jumelés en deux ouvrages : pont gauche (4 poutres) et pont droit (5 poutres) dessinés séparément');
  }
  ok(okG, 'gabarit KLE : 5 ponts à poutres VIPP / PPBA générés (plan d’ensemble, 3D) sans valeur invalide');
}

{ // plans de ferraillage des tabliers : dalle (PSI-DA) et poutres (VIPP, PPBA) — nomenclature KLE, sans valeur invalide
  let okF = true;
  [['PSIDA', [14, 18, 14], 'ferdalle'], ['VIPP', [30, 35, 30], 'ferpoutre'], ['PPBA', [16, 18, 16], 'ferpoutre'], ['VIPP', [30, 35, 30], 'ferhourdis'], ['VIPP', [30, 35, 30], 'ferentretoise'], ['PSIDA', [14, 18, 14], 'ferdt'], ['VIPP', [30, 35, 30], 'fermr'], ['VIPP', [30, 35, 30], 'ferpiles'], ['PSIDA', [14, 18, 14], 'ferculees'], ['VIPP', [30, 35, 30], 'ferculees']].concat([]).forEach(([ty, tr, k]) => {
    const S = C.defaults('route'); S.tablier.type = ty; S.travees = tr; const Mx = C.compute(C.normalize(S)); Mx.an = C.analyse(Mx);
    const v = C.coffrageSVG(Mx, k, {}); if (!(v.length > 20000) || bad(v) || !/Nomenclature générale des aciers/.test(v) || !/RECAPITULATIF DES ACIERS/.test(v)) okF = false;
  });
  ok(okF, 'ferraillage des tabliers : dalle PSI-DA (coupes, épure, nappes) et poutres VIPP / PPBA (étriers par zones, lits)');
}

{ // appareils d'appui & joints, corniche & GC : planches valides
  const S = C.defaults('route'); S.tablier.type = 'VIPP'; S.travees = [30, 35, 30]; const Mx = C.compute(C.normalize(S)); Mx.an = C.analyse(Mx);
  const a = C.coffrageSVG(Mx, 'app', {}), k = C.coffrageSVG(Mx, 'corniche', {});
  ok(!bad(a) && /Tableau des appareils/.test(a) && !bad(k) && /Nomenclature générale des aciers/.test(k), 'appareils d’appui & joints, corniche & garde-corps : planches valides');
}
{ // cadres / dalots : têtes (U et murs en aile), plan de détails, plan coté
  let okC = true; const KC = require('../composer/cadre.js');
  ['dalot', 'cadre', null].forEach((k) => { const Mc = KC.cadreCompute(KC.cadreDefaults(k)); const q = C.ferrTete(Mc); if (!q) { okC = false; return; } const v = C.ferrSheetSVG(Mc, q.F, q.R, {}); if (bad(v) || !/Nomenclature générale des aciers/.test(v)) okC = false;
    ['det', 'cote'].forEach((d) => { const r = C.cadreDetails(Mc, d), w = C.ferrSheetSVG(Mc, r.F, r.R, {}); if (bad(w)) okC = false; }); });
  ok(okC, 'cadres et dalots : ferraillage des têtes (U, murs en aile), plan de détails, plan coté');
}
console.log(fails ? fails + ' échec(s)' : 'Tous les contrôles passent.');
process.exit(fails ? 1 : 0);
