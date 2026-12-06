/* BridgeAI Studios — Bridge Composer : troisième famille — CADRES, PORTIQUES ET DALOTS.
 *
 *   - cadre fermé (radier) à une ou plusieurs ouvertures : grands cadres routiers (5 à 20 m), petits cadres pour piétons et bétail ;
 *   - portique ouvert sur semelles, portique simple ou multiple (d'après le modèle KLE du passage inférieur sur la RN1, PL2I Zenata) ;
 *   - dalot hydraulique, une ou plusieurs ouvertures, en blocs juxtaposés (ex. Tanger : 75 ouvertures = 15 blocs de 5) ;
 *   - têtes : murs en aile (avec semelle), murs en U (prolongement des piédroits sur le radier, avec ou sans parafouille),
 *     murs de soutènement classiques (guide SETRA) ou sans tête ;
 *   - dalle de transition en option, toujours sur un corbeau sortant du piédroit.
 * Repère : x transversal (à travers les ouvertures, 0 à la face extérieure du piédroit gauche du premier bloc), y suivant l'axe
 * de l'ouvrage (longueur Lo, 0 à la tête amont), z vertical (0 sous le radier ou sous la semelle).
 * Sorties : géométrie, métrés détaillés (rows : facteurs dont le produit donne la quantité — repris dans l'Excel),
 * BPDE par rubriques (présentation KLE), scènes de dessin (format draw.js), faces 3D (format view3d.js). */
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const C = isNode ? require('./calc.js') : root.COMP;
  const api = factory(C);
  if (isNode) module.exports = api;
  else root.COMP = Object.assign(root.COMP || {}, api);
})(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';
  const fr = (v, d) => Number(v).toFixed(d == null ? 2 : d).replace('.', ',');
  const frn = (v) => { v = +v; if (!Number.isFinite(v)) return String(v); const d = Math.abs(Math.round(v * 1000) - Math.round(v * 100) * 10) > 0 ? 3 : 2; return v.toFixed(d).replace(/^(-?)0\./, '$1.'); };
  const sum = (a) => a.reduce((s, v) => s + v, 0);
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ───────── Données par défaut selon l'usage ───────── */
  const TYPES = {
    cadre: { nom: 'Cadre fermé', titre: 'Cadre fermé en béton armé (PICF)' },
    portique: { nom: 'Portique', titre: 'Portique ouvert sur semelles (PIPO)' },
    dalot: { nom: 'Dalot', titre: 'Dalot cadre hydraulique' },
  };
  const USAGES = { route: 'Grand cadre routier (véhicules)', pietons: 'Passage piétons / bétail', hydraulique: 'Ouvrage hydraulique (dalot)' };
  function cadreDefaults(kind) {
    const S = {
      famille: 'cadre', usage: 'route', devise: 'MAD',
      projet: { nom: 'Ouvrage cadre', ouvrage: '', moa: '', lieu: '', phase: 'Projet d’exécution', indice: '00' },
      hyp: { beton: 'C30/37', acier: 'HA FeE500' },
      cadre: { type: 'portique', n: 1, O: 12.0, H: 7.0, et: 0.90, er: 0.90, ep: 0.90, ei: 0.90, gs: 0.40, gi: 0.30, Lo: 31.30, nL: 2,
        blocs: 1, jb: 0.02, hr: 1.25, hc: 0.10, biais: 100,
        sem: { B: 4.00, e: 1.00, av: 1.55, gb: 0.30 },
        tete: { type: 'aile', para: false, La: 15.60, e: 0.40, H2: 0.70, ang: 15, B: 3.20, es: 0.90 },
        dt: { on: true, L: 4.00, e: 0.30 } },
      bpde: {},
      nota: null,
    };
    if (kind === 'cadre') Object.assign(S.cadre, { type: 'cadre', n: 1, O: 8.0, H: 5.0, et: 0.60, er: 0.65, ep: 0.55, ei: 0.50, gs: 0.60, gi: 0.30, Lo: 14.0, nL: 2, hr: 1.0, tete: Object.assign({}, S.cadre.tete, { type: 'aile', para: false, La: 7.0, e: 0.35, H2: 0.8, ang: 30, B: 2.6, es: 0.60 }) });
    if (kind === 'pietons') { S.usage = 'pietons'; Object.assign(S.cadre, { type: 'cadre', n: 1, O: 4.0, H: 3.0, et: 0.35, er: 0.35, ep: 0.30, ei: 0.30, gs: 0.20, gi: 0.15, Lo: 18.0, nL: 2, hr: 1.5, tete: Object.assign({}, S.cadre.tete, { type: 'aile', La: 4.5, e: 0.30, H2: 0.6, B: 2.2, es: 0.40, ang: 30 }), dt: { on: false, L: 3.0, e: 0.30 } }); }
    if (kind === 'dalot') { S.usage = 'hydraulique'; Object.assign(S.cadre, { type: 'dalot', n: 2, O: 2.0, H: 2.0, et: 0.25, er: 0.25, ep: 0.25, ei: 0.25, gs: 0.10, gi: 0.10, Lo: 12.0, nL: 2, blocs: 1, hr: 0.5, tete: Object.assign({}, S.cadre.tete, { type: 'U', ev: 30, para: true, hp: 0.80, ret: 1.0, La: 3.0, e: 0.25, H2: 1.2 }), dt: { on: false, L: 3.0, e: 0.25 } }); }   // dalot double 2 × 2,00 × 2,00 (OH1 KLE), têtes en U évasé avec parafouille
    return S;
  }
  function cadreNormalize(S0) {
    const S = JSON.parse(JSON.stringify(S0 || {})), D = cadreDefaults(S0 && S0.cadre && S0.cadre.type === 'dalot' ? 'dalot' : null);
    S.famille = 'cadre'; S.usage = USAGES[S.usage] ? S.usage : D.usage;
    S.normeBA = S.normeBA === 'BAEL' ? 'BAEL' : 'EC2';   // plans de ferraillage : mandrins et crochets EC2 ou BAEL
    S.projet = Object.assign({}, D.projet, S.projet); S.hyp = Object.assign({}, D.hyp, S.hyp); S.bpde = S.bpde || {};
    const c = S.cadre = Object.assign({}, D.cadre, S.cadre);
    c.sem = Object.assign({}, D.cadre.sem, c.sem); c.tete = Object.assign({}, D.cadre.tete, c.tete); c.dt = Object.assign({}, D.cadre.dt, c.dt);
    c.type = TYPES[c.type] ? c.type : 'cadre';
    c.n = Math.round(clamp(num(c.n, 1), 1, c.type === 'portique' ? 4 : 20));       // portique : simple ou multiple (jusqu'à 4 ouvertures)
    c.blocs = Math.round(clamp(num(c.blocs, 1), 1, 60)); c.nL = Math.round(clamp(num(c.nL, 1), 1, 20));
    [['O', 0.5, 30], ['H', 0.5, 15], ['et', 0.15, 2], ['er', 0.15, 2], ['ep', 0.15, 2], ['ei', 0.15, 2], ['gs', 0, 1.5], ['gi', 0, 1], ['Lo', 1, 200], ['jb', 0, 0.2], ['hr', 0, 20], ['hc', 0, 0.5], ['biais', 40, 100]]
      .forEach(([k, a, b]) => { c[k] = clamp(num(+c[k], D.cadre[k]), a, b); });
    if (c.type === 'portique') { c.gi = 0; c.blocs = 1; }
    const t = c.tete; t.type = ['aile', 'U', 'soutenement', 'aucune'].includes(t.type) ? t.type : 'aile';
    t.La = clamp(num(+t.La, 4), 0.5, 40); t.ev = clamp(num(+t.ev, 0), 0, 50); t.ret = clamp(num(+t.ret, 0), 0, 5); t.hp = clamp(num(+t.hp, 0.8), 0.3, 3); t.e = clamp(num(+t.e, 0.3), 0.15, 1.5); t.H2 = clamp(num(+t.H2, 0.6), 0.2, 10); t.ang = clamp(num(+t.ang, 15), 0, 60); t.B = clamp(num(+t.B, 2.5), 0.5, 10); t.es = clamp(num(+t.es, 0.6), 0.2, 2);
    c.par = Object.assign({ on: true, e: 0.30 }, c.par); c.par.on = c.par.on !== false; c.par.e = clamp(num(+c.par.e, 0.30), 0.15, 0.8);
    c.dt.on = !!c.dt.on; c.dt.L = clamp(num(+c.dt.L, 4), 1, 8); c.dt.e = clamp(num(+c.dt.e, 0.3), 0.2, 0.5);
    ['B', 'e', 'av', 'gb'].forEach((k) => { c.sem[k] = clamp(num(+c.sem[k], D.cadre.sem[k]), 0, 15); });
    return S;
  }

  /* ───────── Calcul : géométrie, métrés, BPDE ───────── */
  const rnd3 = (v) => Math.round(v * 1000) / 1000;
  /* semelle des murs en aile : largeur B côté ouvrage (partie haute), réduite en about en proportion de la hauteur du mur (≥ voile + 0,60) */
  const alaBout = (t, H1) => Math.max(t.e + 0.6, Math.min(t.B, r05c(t.B * Math.max(t.H2, 0.3) / Math.max(H1, 0.5))));
  const r05c = (v) => Math.ceil(v * 20 - 1e-9) / 20;
  const g0B = (c, n) => 2 * c.ep + n * c.O + (n - 1) * c.ei;
  function cadreCompute(S0) {
    const S = cadreNormalize(S0), c = S.cadre, P = c.type === 'portique', n = c.n;
    const B = 2 * c.ep + n * c.O + (n - 1) * c.ei;                // largeur d'un bloc
    const Ht = (P ? 0 : c.er) + c.H + c.et;                        // hauteur hors tout (portique : du dessus de semelle au dessus de traverse)
    const Wt = c.blocs * B + (c.blocs - 1) * c.jb;                 // largeur totale (blocs juxtaposés)
    const x0s = Array.from({ length: c.blocs }, (_, k) => k * (B + c.jb));
    // abscisses (dans le bloc) des piédroits : [x gauche, épaisseur]
    const leg = []; { let x = 0; for (let k = 0; k <= n; k++) { const e = k === 0 || k === n ? c.ep : c.ei; leg.push([x, e]); x += e + (k < n ? c.O : 0); } }
    const zR = P ? 0 : c.er, zT = zR + c.H;                       // dessus radier (ou semelle), sous-face traverse
    const sem = P ? leg.map(([x, e], k) => { const Bs = Math.max(c.sem.B, e + 0.6), off = k === 0 ? -(Bs - e - c.sem.av) : k === n ? -c.sem.av : -(Bs - e) / 2; return { x: x + off, B: Bs, e: c.sem.e }; }) : [];
    const tete = c.tete, H1 = Ht + c.hr, cor = { b: 0.30, h: 0.30 };
    /* biais φ (gr) : angle entre l'axe de l'ouvrage (piédroits, y) et l'axe de la voie portée (têtes). Les longueurs mesurées le long
       des têtes sont multipliées par kb = 1/sin φ ; l'ouvrage est dessiné en plan et en 3D par cisaillement y' = y + (x − Wt/2)·cot φ. */
    const phi = (c.biais || 100) * Math.PI / 200, kb = 1 / Math.sin(phi), cot = Math.abs(c.biais - 100) < 0.01 ? 0 : Math.cos(phi) / Math.sin(phi);
    const geo = { B, Ht, Wt, x0s, leg, zR, zT, sem, H1, cor, P, kb, cot };
    // métrés : rows {p, t, f, o}
    const MT = [], add = (code, des, u, rows, key) => { rows = rows.filter((r) => r.f.every(isFinite) && Math.abs(r.f.reduce((a, b) => a * b, 1)) > 1e-9); if (!rows.length) return; MT.push({ code, des, u, key, rows, q: sum(rows.map((r) => r.f.reduce((a, b) => a * b, 1))) }); };
    const nb = c.blocs, Lo = c.Lo, ni = n - 1;
    const gS = c.gs, gI = P ? 0 : c.gi;
    const bet = [
      { p: 'Traverse', t: 'Traverse ' + frn(B) + ' × ' + frn(c.et) + ' m', f: [nb, B, c.et, Lo], o: 'Nbre de blocs × largeur × épaisseur × longueur' },
      !P && { p: 'Radier', t: 'Radier ' + frn(B) + ' × ' + frn(c.er) + ' m', f: [nb, B, c.er, Lo], o: 'Nbre de blocs × largeur × épaisseur × longueur' },
      { p: 'Piédroits', t: 'Piédroits de rive ép. ' + frn(c.ep) + ' m, hauteur ' + frn(c.H), f: [nb * 2, c.ep, c.H, Lo], o: 'Nbre × épaisseur × hauteur libre × longueur' },
      ni > 0 && { p: 'Piédroits', t: 'Piédroits intermédiaires ép. ' + frn(c.ei) + ' m', f: [nb * ni, c.ei, c.H, Lo], o: 'Nbre × épaisseur × hauteur libre × longueur' },
      gS > 0 && { p: 'Goussets', t: 'Goussets supérieurs ' + frn(gS) + ' × ' + frn(gS), f: [nb * 2 * n, gS * gS / 2, Lo], o: 'Nbre (2 par ouverture) × aire du triangle × longueur' },
      gI > 0 && { p: 'Goussets', t: 'Goussets inférieurs ' + frn(gI) + ' × ' + frn(gI), f: [nb * 2 * n, gI * gI / 2, Lo], o: 'Nbre (2 par ouverture) × aire du triangle × longueur' },
    ].filter(Boolean);
    if (P) sem.forEach((s, k) => bet.push({ p: 'Semelles', t: 'Semelle ' + (k === 0 || k === n ? 'de rive' : 'intermédiaire') + ' ' + frn(s.B) + ' × ' + frn(s.e) + ' m', f: [1, s.B, s.e, Lo], o: 'largeur × épaisseur × longueur' }));
    const cDT = c.dt.on;
    if (cDT) bet.push({ p: 'Corbeaux', t: 'Corbeaux d’appui des dalles de transition 0,30 × 0,30', f: [2, cor.b * cor.h, Lo], o: '2 × section × longueur' });
    // têtes
    const nT = tete.type === 'aucune' ? 0 : 2;     // têtes amont et aval
    if (c.par.on && c.hr >= 0.2) bet.push({ p: 'Parapets', t: 'Parapets en tête de traverse (amont et aval) ép. ' + frn(c.par.e) + ', hauteur ' + frn(c.hr), f: [2 * c.blocs, rnd3(g0B(c, n) * kb), c.hr, c.par.e], o: 'Nbre × longueur (le long de la tête) × hauteur × épaisseur' });
    const hm = (H1 + tete.H2) / 2;
    const rT = [];
    if (tete.type === 'aile') {
      rT.push({ p: 'Têtes', t: 'Murs en aile (4) — voile ép. ' + frn(tete.e) + ', hauteur ' + frn(H1) + ' à ' + frn(tete.H2), f: [2 * nT, tete.La, hm, tete.e], o: 'Nbre × longueur × hauteur moyenne × épaisseur' });
      const Bb = alaBout(tete, H1);
      rT.push({ p: 'Têtes', t: 'Semelles des murs en aile, largeur ' + frn(tete.B) + ' côté ouvrage à ' + frn(Bb) + ' en about, ép. ' + frn(tete.es), f: [2 * nT, tete.La, rnd3((tete.B + Bb) / 2), tete.es], o: 'Nbre × longueur × largeur moyenne × épaisseur' });
    } else if (tete.type === 'U') {
      const tev = Math.tan((tete.ev || 0) * Math.PI / 200), Lw = tete.La * Math.sqrt(1 + tev * tev), Wm = Wt + tete.La * tev, We = Wt + 2 * tete.La * tev;
      rT.push({ p: 'Têtes', t: 'Murs en U' + (tete.ev > 0 ? ' évasés (' + frn(tete.ev) + ' gr)' : '') + ' (4) — ép. ' + frn(tete.e), f: [2 * nT, rnd3(Lw), hm, tete.e], o: 'Nbre × longueur développée × hauteur moyenne × épaisseur' });
      if (!P) rT.push({ p: 'Têtes', t: 'Radier des têtes' + (tete.ev > 0 ? ' (trapèze, largeur moyenne)' : ''), f: [nT, tete.La, rnd3(Wm), c.er], o: 'Nbre × longueur × largeur moyenne × épaisseur' });
      if (tete.ret > 0) rT.push({ p: 'Têtes', t: 'Retours des murs en about (4) ' + frn(tete.ret) + ' m, ép. ' + frn(tete.e), f: [2 * nT, tete.ret, tete.H2, tete.e], o: 'Nbre × longueur × hauteur × épaisseur' });
      if (tete.para) rT.push({ p: 'Têtes', t: 'Parafouilles 0,30 × ' + frn(tete.hp || 0.8) + ' en extrémité de radier' + (tete.ret > 0 ? ', retours compris' : ''), f: [nT, rnd3(We * kb + 2 * (tete.ret || 0)), 0.30, tete.hp || 0.8], o: 'Nbre × largeur × épaisseur × profondeur' });
    } else if (tete.type === 'soutenement') {
      rT.push({ p: 'Têtes', t: 'Murs de soutènement en tête (voile) ép. ' + frn(tete.e), f: [nT, rnd3(Wt * kb + 2 * tete.La), hm, tete.e], o: 'Nbre × longueur × hauteur moyenne × épaisseur' });
      rT.push({ p: 'Têtes', t: 'Semelles des murs de soutènement ' + frn(tete.B) + ' × ' + frn(tete.es), f: [nT, rnd3(Wt * kb + 2 * tete.La), tete.B, tete.es], o: 'Nbre × longueur × largeur × épaisseur' });
    }
    const rDT = cDT ? [{ p: 'Dalles de transition', t: 'Dalles de transition ' + frn(c.dt.L) + ' × ' + frn(c.dt.e), f: [2, c.dt.L, c.dt.e, Lo], o: '2 × longueur × épaisseur × largeur' }] : [];
    add('1.1', 'Béton de l’ouvrage (' + TYPES[c.type].nom.toLowerCase() + ')', 'm³', bet, 'beton');
    add('1.2', 'Béton des têtes', 'm³', rT, 'beton');
    add('1.3', 'Béton des dalles de transition', 'm³', rDT, 'beton');
    // coffrages : soigné (parements vus : intrados des ouvertures, faces de tête), ordinaire (parements enterrés)
    const per = 2 * (c.H - gS - gI) + 2 * (c.O - gS - gI) + 2 * Math.SQRT2 * (gS + gI) - (P ? c.O : c.O - 2 * gI);   // intrados d'une ouverture, hors dessus du radier / sol
    const secA = sum(bet.filter((r) => /Traverse|Radier|Piédroits|Goussets/.test(r.p)).map((r) => r.f.reduce((a, b) => a * b, 1))) / Lo / nb;
    const rCS = [{ p: 'Ouvertures', t: 'Intrados des ouvertures (piédroits, sous-face de traverse, goussets)', f: [nb * n, per, Lo], o: 'Nbre d’ouvertures × développé × longueur' },
      { p: 'Têtes', t: 'Faces de tête de l’ouvrage (amont et aval)' + (kb > 1.0001 ? ', biaises' : ''), f: [2, nb, rnd3(secA * kb)], o: kb > 1.0001 ? '2 × Nbre de blocs × section du bloc / sin φ' : '2 × Nbre de blocs × section du bloc' }];
    if (rT.length) rCS.push({ p: 'Têtes', t: 'Parements vus des murs de tête', f: [tete.type === 'soutenement' ? nT : 2 * nT, tete.type === 'soutenement' ? rnd3(Wt * kb + 2 * tete.La) : tete.La, hm], o: 'Nbre × longueur × hauteur moyenne' });
    const rCO = [{ p: 'Piédroits', t: 'Faces extérieures des piédroits de rive', f: [2, Ht, Lo], o: '2 × hauteur × longueur' },
      { p: 'Traverse', t: 'Rives de traverse et de radier', f: [2, P ? c.et : c.et + c.er, Lo], o: '2 × épaisseurs × longueur' }];
    if (P) sem.forEach((s) => rCO.push({ p: 'Semelles', t: 'Rives de semelle', f: [2, s.e, Lo], o: '2 × épaisseur × longueur' }));
    if (rT.length) rCO.push({ p: 'Têtes', t: 'Parements arrière des murs de tête', f: [tete.type === 'soutenement' ? nT : 2 * nT, tete.type === 'soutenement' ? rnd3(Wt * kb + 2 * tete.La) : tete.La, hm], o: 'Nbre × longueur × hauteur moyenne' });
    if (cDT) rCO.push({ p: 'Dalles de transition', t: 'Rives des dalles de transition', f: [2, 2 * (c.dt.L + Lo), c.dt.e], o: '2 × périmètre × épaisseur' });
    add('1.4', 'Coffrage soigné (parements vus)', 'm²', rCS, 'coffS');
    add('1.5', 'Coffrage ordinaire (parements enterrés)', 'm²', rCO, 'coffO');
    // aciers par ratio
    const RAT = { Traverse: 120, Radier: 110, Piédroits: 100, Goussets: 100, Semelles: 80, Corbeaux: 120, Têtes: 80, 'Dalles de transition': 100 };
    const rA = [].concat(bet, rT, rDT).map((r) => ({ p: r.p, t: r.t, f: [r.f.reduce((a, b) => a * b, 1), RAT[r.p] || 100], o: 'm³ × ratio kg/m³' }));
    add('1.6', 'Aciers HA', 'kg', rA, 'acier');
    // fondations, terrassements
    const lb = Wt + (P ? Math.max(0, ...sem.map((s) => -s.x)) * 2 : 0), Lf = Lo + (tete.type === 'U' && !P ? 2 * tete.La : 0);
    const prop = P ? sem.map((s) => ({ p: 'Semelles', t: 'Propreté sous semelle', f: [s.B, Lo, 0.10], o: 'largeur × longueur × 0,10' }))
      : [{ p: 'Radier', t: 'Propreté sous radier', f: [Wt + 0.2, Lf, 0.10], o: '(largeur + 0,20) × longueur × 0,10' }];
    add('2.1', 'Béton de propreté', 'm³', prop, 'prop');
    if (P && c.sem.gb > 0) add('2.2', 'Gros béton sous semelles', 'm³', sem.map((s) => ({ p: 'Semelles', t: 'Gros béton ép. ' + frn(c.sem.gb), f: [s.B + 0.5, Lo, c.sem.gb], o: '(largeur + 0,50) × longueur × épaisseur' })), 'gros');
    const hF = P ? c.sem.e + c.sem.gb + 0.6 : c.er + 0.10 + 0.5;
    add('2.3', 'Déblai des fouilles', 'm³', [{ p: 'Fouille', t: 'Fouille générale sous l’ouvrage', f: [lb + 2, Lf + 2, hF], o: '(largeur + 2,00) × (longueur + 2,00) × profondeur' }], 'deblai');
    add('2.4', 'Remblai technique contigu', 'm³', [{ p: 'Remblai', t: 'Remblai derrière les piédroits de rive', f: [2, Math.max(2, 0.5 * H1), H1, Lo], o: '2 × largeur moyenne max(2 ; 0,5 H) × hauteur × longueur' }], 'remblai');
    // équipements
    add('3.1', 'Étanchéité (chape) sur traverse et faces enterrées', 'm²', [{ p: 'Traverse', t: 'Dessus de traverse', f: [Wt, Lo], o: 'largeur × longueur' }, { p: 'Piédroits', t: 'Faces enterrées des piédroits (badigeon)', f: [2, Ht, Lo], o: '2 × hauteur × longueur' }], 'etanch');
    if (c.nL > 1 || nb > 1) add('3.2', 'Joints waterstop', 'm', [c.nL > 1 && { p: 'Joints', t: 'Joints de dilatation transversaux', f: [c.nL - 1, nb, rnd3(2 * (B * kb + Ht))], o: 'Nbre de joints × Nbre de blocs × périmètre du bloc' + (kb > 1.0001 ? ' (joints parallèles aux têtes)' : '') }, nb > 1 && { p: 'Joints', t: 'Joints entre blocs', f: [nb - 1, 2 * Ht + 0, Lo / Lo, Lo], o: 'Nbre × 2 × hauteur × longueur' }].filter(Boolean).map((r) => (r.f.length === 4 ? Object.assign(r, { f: [r.f[0], 2 * Ht, r.f[3]] }) : r)), 'joint');
    add('3.3', 'Drainage derrière les piédroits et les murs', 'm²', [{ p: 'Drainage', t: 'Nappe drainante + drain Ø160', f: [2, H1, Lo], o: '2 × hauteur × longueur' }], 'drain');
    if (S.usage !== 'hydraulique') add('3.4', 'Garde-corps sur les têtes', 'm', [{ p: 'Têtes', t: 'Garde-corps en crête des têtes', f: [nT, rnd3(Wt * kb + (tete.type === 'aile' ? 2 * tete.La * Math.cos(tete.ang * Math.PI / 200) : 0))], o: 'Nbre de têtes × longueur' }], 'gc');
    if (S.usage === 'hydraulique') add('3.5', 'Perrés maçonnés / enrochements amont et aval', 'm²', [{ p: 'Têtes', t: 'Protection du lit amont et aval', f: [nT, rnd3(Wt * kb + 2), 3.0], o: 'Nbre × (largeur le long de la tête + 2,00) × 3,00 m' }], 'perre');
    const surf = Wt * Lo;
    return { S, T: { nom: TYPES[c.type].nom + (n > 1 ? ' ' + n + ' ouvertures' : ''), famille: 'cadre', titre: TYPES[c.type].titre }, geo, metres: MT, W: Wt, Ldeck: Lo, surf,
      travees: Array.from({ length: n }, () => c.O), warn: warnings(S, geo) };
  }
  function warnings(S, g) {
    const c = S.cadre, w = [];
    if (c.type === 'portique' && c.O > 25) w.push('Portique de ' + fr(c.O, 2) + ' m : au-delà des portées courantes des PIPO (≈ 25 m).');
    if (c.type !== 'portique' && c.O > 20) w.push('Cadre de ' + fr(c.O, 2) + ' m d’ouverture : au-delà du domaine courant des PICF (≈ 20 m).');
    { const Lp = c.Lo / Math.max(1, c.nL), nK = Math.max(1, Math.ceil(c.Lo / 12 - 1e-9)); if (Lp > 12.5 || (c.nL > 1 && Lp < 8)) w.push('Plots de ' + fr(Lp, 2) + ' m : découper l’ouvrage en éléments de 10 à 12 m (' + nK + ' plot' + (nK > 1 ? 's' : '') + ' de ' + fr(c.Lo / nK, 2) + ' m), joints de 2 cm avec water-stop.'); }
    if ((c.biais || 100) < 70) w.push('Biais prononcé (' + fr(c.biais, 1) + ' gr < 70 gr) : ferraillage droit, bords libres renforcés sur 1,00 m selon le biais (section doublée).');
    if (c.et < c.O / 18) w.push('Traverse mince : ' + fr(c.et, 2) + ' m < O/18 = ' + fr(c.O / 18, 2) + ' m (élancement courant des cadres).');
    return w;
  }

  /* BPDE (même structure que COMP.bpde : rub, ht, tva, ttc, surf, parM2, devise) */
  const CADRE_PU = { 101: 300000, 102: 30000, 201: 50, 202: 100, 301: 800, 302: 800, 303: 1500, 304: 150, 305: 180, 306: 14, 307: 20, 501: 120, 502: 450, 503: 150, 504: 1000, 505: 350 };
  function cadreBPDE(M) {
    const S = M.S, ov = S.bpde || {}, mt = M.metres, R = [];
    const rq = (code) => { const m = mt.find((x) => x.code === code); return m ? m.rows : []; };
    const rqs = (codes) => [].concat.apply([], codes.map(rq));
    const add = (n, des, u, rows) => { const q = sum(rows.map((r) => r.f.reduce((a, b) => a * b, 1))); if (!(q > 1e-9)) return; const pu = ov[n] > 0 ? ov[n] : CADRE_PU[n]; R.push({ n, des, u, q, pu, def: CADRE_PU[n], mt: q * pu, rows }); };
    const F = [{ t: 'Forfait', f: [1] }];
    add(101, 'Installation et repli du chantier', 'F', F); add(102, 'Signalisation temporaire et déviation provisoire', 'F', F);
    add(201, 'Déblai des fouilles yc blindage et épuisement', 'm³', rq('2.3')); add(202, 'Remblai technique contigu', 'm³', rq('2.4'));
    add(301, 'Béton de propreté', 'm³', rq('2.1')); add(302, 'Gros béton', 'm³', rq('2.2'));
    add(303, 'Béton ' + (S.hyp.beton || 'C30/37'), 'm³', rqs(['1.1', '1.2', '1.3']));
    add(304, 'Coffrage ordinaire', 'm²', rq('1.5')); add(305, 'Coffrage soigné', 'm²', rq('1.4')); add(306, 'Aciers HA', 'Kg', rq('1.6'));
    add(307, 'Badigeonnage des parements enterrés', 'm²', rq('1.5'));
    add(501, 'Étanchéité et chape', 'm²', rq('3.1').slice(0, 1)); add(502, 'Joints waterstop', 'm', rq('3.2'));
    add(503, 'Drainage (nappe drainante, drain Ø160, barbacanes)', 'm²', rq('3.3')); add(504, 'Garde-corps', 'm', rq('3.4')); add(505, 'Perrés maçonnés / enrochements', 'm²', rq('3.5'));
    const RUB = [[100, 'TRAVAUX GENERAUX', 200], [200, 'TERRASSEMENTS', 300], [300, 'OUVRAGE EN BETON ARME', 500], [500, 'EQUIPEMENTS', 600]];
    const rub = RUB.map(([n, t, nx]) => { const L = R.filter((r) => r.n >= n && r.n < nx); return { n, t, lignes: L, mt: sum(L.map((r) => r.mt)) }; }).filter((r) => r.lignes.length);
    const ht = sum(rub.map((r) => r.mt)); rub.forEach((r) => { r.pct = ht > 0 ? r.mt / ht : 0; });
    const tva = 0.2 * ht;
    return { rub, ht, tva, ttc: Math.round((ht + tva) / 1000) * 1000, surf: M.surf, parM2: ht / M.surf, devise: S.devise || 'MAD' };
  }

  /* ───────── Scènes de dessin (format draw.js : mètres, échelle) ───────── */
  const poly = (P, pts, lay, closed) => P.push({ k: 'poly', pts, lay, closed: closed !== false });
  const line = (P, a, b, lay) => P.push({ k: 'poly', pts: [a, b], lay, closed: false });
  const rect = (P, x0, y0, x1, y1, lay) => poly(P, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], lay);
  const text = (P, p, s, o) => P.push(Object.assign({ k: 'text', p, s, ht: 2.5, anchor: 'middle', lay: 'texte', dy: 0 }, o || {}));
  const dim = (P, a, b, dir, off, s) => P.push({ k: 'dim', a, b, dir, off, s });
  const title = (P, p, s, ech) => P.push({ k: 'title', p, s, sub: 'Ech:1/' + ech });
  /* cote horizontale à l'ordonnée yl (m) ; cote verticale à l'abscisse xl (m) */
  const mk = (ech) => {
    const k = 1000 / ech;
    return {
      dh: (P, x1, x2, y, yl, s) => dim(P, [x1, y], [x2, y], 'h', (yl - y) * k, s == null ? frn(Math.abs(x2 - x1)) : s),
      dv: (P, x, y1, y2, xl, s) => dim(P, [x, y1], [x, y2], 'v', (xl - x) * k, s == null ? frn(Math.abs(y2 - y1)) : s),
      m: (mm) => mm * ech / 1000,
    };
  };
  /* contour intérieur d'une ouverture, goussets en pan coupé */
  const opening = (x0, O, z0, z1, gs, gi) => [[x0 + gi, z0], [x0 + O - gi, z0], [x0 + O, z0 + gi], [x0 + O, z1 - gs], [x0 + O - gs, z1], [x0 + gs, z1], [x0, z1 - gs], [x0, z0 + gi]];

  /* COUPE TRANSVERSALE B-B (à travers les ouvertures) */
  function coupeT(M, o) {
    const S = M.S, c = S.cadre, g = M.geo, ech = (o && o.ech) || 75, D = mk(ech), P = [], Pt = g.P, B = g.B, n = c.n;
    const nbD = Math.min(c.blocs, 2), z1 = g.Ht, zs = z1 + c.hr;
    const gi = Pt ? 0 : c.gi;
    for (let b = 0; b < nbD; b++) {
      const x0 = g.x0s[b];
      if (Pt) {   // portique : traverse + piédroits (une seule pièce), semelles
        const cont = [[x0, z1], [x0 + B, z1]];
        for (let k = n; k >= 0; k--) {
          const [x, e] = g.leg[k], xa = x0 + x, xb = xa + e;
          cont.push([xb, g.zR], [xa, g.zR]);
          if (k > 0) { const xp = x0 + g.leg[k - 1][0] + g.leg[k - 1][1]; cont.push([xa, g.zT - c.gs], [xa - c.gs, g.zT], [xp + c.gs, g.zT], [xp, g.zT - c.gs]); }
        }
        poly(P, cont, 'beton');
        g.sem.forEach((s) => { rect(P, x0 + s.x, 0, x0 + s.x + s.B, -s.e, 'beton'); if (c.sem.gb > 0) rect(P, x0 + s.x - 0.25, -s.e, x0 + s.x + s.B + 0.25, -s.e - c.sem.gb, 'gros'); rect(P, x0 + s.x - 0.05, -s.e - c.sem.gb, x0 + s.x + s.B + 0.05, -s.e - c.sem.gb - 0.10, 'prop'); });
      } else {
        rect(P, x0, 0, x0 + B, z1, 'beton');
        g.leg.slice(0, n).forEach(([x, e]) => poly(P, opening(x0 + x + e, c.O, g.zR, g.zT, c.gs, gi), 'vuB'));
        rect(P, x0 - 0.10, 0, x0 + B + 0.10, -0.10, 'prop');
        if (c.tete.para && c.tete.type === 'U') { /* parafouilles : vues en coupe longitudinale */ }
      }
    }
    const xR = c.blocs > nbD ? g.x0s[nbD - 1] + B : g.Wt;
    if (c.blocs > nbD) text(P, [xR + 1.2, z1 / 2], '… ' + c.blocs + ' blocs identiques (joint ' + frn(c.jb) + ')', { ht: 2.6, anchor: 'start', lay: 'note' });
    // corbeaux et dalles de transition
    if (c.dt.on) [[0, -1], [xR, 1]].forEach(([xe, sd]) => {
      const cb = g.cor, zc = g.zT - c.gs - cb.h;   // corbeau : arase supérieure à la naissance du gousset
      poly(P, [[xe, zc], [xe + sd * cb.b, zc], [xe + sd * cb.b, zc + cb.h - 0.10], [xe + sd * (cb.b - 0.10), zc + cb.h], [xe, zc + cb.h]], 'beton');
      const L = c.dt.L, d = 0.05 * L;
      poly(P, [[xe + sd * 0.02, zc + cb.h], [xe + sd * L, zc + cb.h - d], [xe + sd * L, zc + cb.h - d + c.dt.e], [xe + sd * 0.02, zc + cb.h + c.dt.e]], 'hachP');
      D.dh(P, xe, xe + sd * L, zc + cb.h + c.dt.e, zs + D.m(14), frn(L));
    });
    // remblai, chaussée
    const xa = -(c.dt.on ? c.dt.L : 0) - 1.5, xb = xR + (c.dt.on ? c.dt.L : 0) + 1.5;
    line(P, [xa, zs], [xb, zs], 'tn'); line(P, [xa, zs - c.hc], [xb, zs - c.hc], 'vuT');
    text(P, [(xa + 0.6), zs + 0.2], 'Chaussée', { ht: 2.2, anchor: 'start', lay: 'note' });
    if (!Pt) line(P, [xa, -0.10], [xb, -0.10], 'tn');
    if (S.usage === 'hydraulique') g.leg.slice(0, n).forEach(([x, e]) => { const xm = x + e + c.O / 2; text(P, [xm, g.zR + 0.35], '▽ écoulement', { ht: 2.2, lay: 'note' }); });
    // cotes
    const yT = zs + D.m(8);
    for (let b = 0; b < nbD; b++) {
      const x0 = g.x0s[b];
      g.leg.forEach(([x, e], k) => { D.dh(P, x0 + x, x0 + x + e, z1, yT); if (k < n) D.dh(P, x0 + x + e, x0 + x + e + c.O, z1, yT); });
      D.dh(P, x0, x0 + B, z1, yT + D.m(7));
    }
    const xl = -D.m(10) - (c.dt.on ? c.dt.L : 0);
    if (!Pt) D.dv(P, 0, 0, g.zR, xl); D.dv(P, 0, g.zR, g.zT, xl); D.dv(P, 0, g.zT, z1, xl); D.dv(P, 0, z1, zs, xl);
    D.dv(P, 0, Pt ? 0 : 0, z1, xl - D.m(7));
    if (Pt) { const s0 = g.sem[0]; D.dv(P, s0.x, 0, -s0.e, s0.x - D.m(6)); D.dh(P, s0.x, s0.x + s0.B, -s0.e - c.sem.gb - 0.1, -s0.e - c.sem.gb - 0.1 - D.m(8)); }
    if (c.gs > 0) { const [x, e] = g.leg[0]; text(P, [x + e + c.gs + 0.15, g.zT - c.gs - 0.1], 'gousset ' + frn(c.gs) + ' × ' + frn(c.gs), { ht: 2.2, anchor: 'start', lay: 'note' }); }
    // axe de l'ouvrage
    line(P, [g.Wt / 2, -1.2], [g.Wt / 2, zs + D.m(24)], 'axe');
    title(P, [g.Wt / 2, zs + D.m(30)], 'COUPE TRANSVERSALE B-B', ech);
    return { P, ech };
  }

  /* COUPE LONGITUDINALE A-A (suivant l'axe, dans une ouverture) : radier, traverse, piédroit vu, joints, têtes */
  function coupeL(M, o) {
    const S = M.S, c = S.cadre, g = M.geo, ech = (o && o.ech) || 100, D = mk(ech), P = [], Lo = c.Lo, Pt = g.P, t = c.tete;
    const z1 = g.Ht, zs = z1 + c.hr;
    // le long de l'axe : abscisse y (0 → Lo) dessinée horizontalement
    rect(P, 0, g.zT, Lo, z1, 'beton');
    if (!Pt) rect(P, 0, 0, Lo, g.zR, 'beton'); else rect(P, 0, -c.sem.e, Lo, 0, 'vuT');
    rect(P, 0, g.zR, Lo, g.zT, 'vuT');   // piédroit vu au fond
    if (c.par.on && c.hr >= 0.2) { rect(P, 0, z1, c.par.e, z1 + c.hr, 'beton'); rect(P, Lo - c.par.e, z1, Lo, z1 + c.hr, 'beton'); }   // parapets en tête
    for (let k = 1; k < c.nL; k++) { const y = Lo * k / c.nL; line(P, [y, Pt ? -c.sem.e : 0], [y, z1], 'ble'); text(P, [y + 0.3, (g.zR + g.zT) / 2], 'WATERSTOP', { ht: 2.0, anchor: 'start', lay: 'note', rot: 90 }); }
    // têtes
    const hm = t.H2;
    if (t.type === 'aile' || t.type === 'U' || t.type === 'soutenement') [[0, -1], [Lo, 1]].forEach(([ye, sd]) => {
      const L = t.type === 'soutenement' ? t.e + 0.2 : t.La * (t.type === 'aile' ? Math.cos(t.ang * Math.PI / 200) : 1);
      const zb = Pt || t.type !== 'U' ? -t.es : 0;
      if (t.type === 'soutenement') { rect(P, ye, zb, ye + sd * t.e, g.H1, 'beton'); rect(P, ye + sd * (-1.0), -t.es, ye + sd * (t.B - 1.0), 0, 'beton'); }
      else poly(P, [[ye, zb], [ye + sd * L, zb], [ye + sd * L, Math.max(zb + 0.2, hm)], [ye, g.H1]], 'vuB');
      if (t.type === 'U' && !Pt) { rect(P, ye, 0, ye + sd * L, g.zR, 'beton'); if (t.para) rect(P, ye + sd * L, g.zR, ye + sd * (L - 0.30), -0.80, 'beton'); }
      else if (t.type === 'aile') rect(P, ye, -t.es, ye + sd * L, 0, 'vuT');
      D.dh(P, ye, ye + sd * L, g.H1, zs + D.m(8));
    });
    line(P, [-(t.La + 2), zs], [Lo + t.La + 2, zs], 'tn');
    // cotes
    const yT = zs + D.m(8);
    for (let k = 0; k < c.nL; k++) D.dh(P, Lo * k / c.nL, Lo * (k + 1) / c.nL, z1, yT);
    D.dh(P, 0, Lo, z1, yT + D.m(7));
    const xl = Lo + D.m(12) + (t.type === 'aucune' ? 0 : t.La);
    if (!Pt) D.dv(P, Lo, 0, g.zR, xl); D.dv(P, Lo, g.zR, g.zT, xl); D.dv(P, Lo, g.zT, z1, xl);
    title(P, [Lo / 2, zs + D.m(24)], 'COUPE LONGITUDINALE A-A', ech);
    return { P, ech };
  }

  /* VUE EN PLAN : blocs, piédroits (cachés), joints, dalles de transition, têtes */
  function vuePlan(M, o) {
    const S = M.S, c = S.cadre, g = M.geo, ech = (o && o.ech) || 100, D = mk(ech), P = [], Lo = c.Lo, t = c.tete, Wt = g.Wt;
    // x transversal (horizontal), y axe de l'ouvrage (vertical sur la planche)
    for (let b = 0; b < c.blocs; b++) {
      const x0 = g.x0s[b]; rect(P, x0, 0, x0 + g.B, Lo, 'vuB');
      g.leg.forEach(([x, e]) => { rect(P, x0 + x, 0, x0 + x + e, Lo, 'vu'); line(P, [x0 + x + e / 2, -1.0], [x0 + x + e / 2, Lo + 1.0], 'axeC'); });
      if (g.P) g.sem.forEach((s) => rect(P, x0 + s.x, 0, x0 + s.x + s.B, Lo, 'vu'));
    }
    for (let k = 1; k < c.nL; k++) line(P, [0, Lo * k / c.nL], [Wt, Lo * k / c.nL], 'ble');
    if (c.dt.on) [[0, -1], [Wt, 1]].forEach(([xe, sd]) => {
      rect(P, xe, 0.5, xe + sd * c.dt.L, Lo - 0.5, 'vuT'); text(P, [xe + sd * c.dt.L / 2, Lo / 2], 'DALLE DE TRANSITION', { ht: 2.4, lay: 'note', rot: 90 });
      D.dh(P, xe, xe + sd * c.dt.L, Lo - 0.5, Lo + D.m(10));
    });
    const a = t.ang * Math.PI / 200;
    if (t.type === 'aile') [[0, 0, -1, -1], [Wt, 0, 1, -1], [0, Lo, -1, 1], [Wt, Lo, 1, 1]].forEach(([x, y, sx, sy]) => {
      const dx = sx * t.La * Math.sin(a), dy = sy * t.La * Math.cos(a), nx = -sx * t.e * Math.cos(a), ny = sy * t.e * Math.sin(a);
      poly(P, [[x, y], [x + dx, y + dy], [x + dx + nx * 0, y + dy], [x + dx - sx * t.e, y + dy], [x - sx * t.e, y]], 'beton');
      void nx; void ny;
      { const toe = 0.30, hA = Math.max(0, t.B - t.e - toe), hBo = Math.max(0, alaBout(t, g.H1) - t.e - toe);   // semelle : talon côté terre, large en haut, réduit en about
        poly(P, [[x - sx * (t.e + toe), y], [x + dx - sx * (t.e + toe), y + dy], [x + dx + sx * hBo, y + dy], [x + sx * hA, y]], 'vu'); }
      D.dh(P, x, x + dx, y + dy, y + dy + sy * D.m(10));
    });
    else if (t.type === 'U') [[0, -1], [Lo, 1]].forEach(([y, sy]) => {
      const dx = t.La * Math.tan((t.ev || 0) * Math.PI / 200), ye = y + sy * t.La;
      poly(P, [[0, y], [-dx, ye], [-dx + t.e, ye], [t.e, y]], 'beton'); poly(P, [[Wt, y], [Wt + dx, ye], [Wt + dx - t.e, ye], [Wt - t.e, y]], 'beton');
      poly(P, [[t.e, y], [Wt - t.e, y], [Wt + dx - t.e, ye], [-dx + t.e, ye]], 'vuT');
      const Lr = t.ret || 0; if (Lr > 0) { rect(P, -dx - Lr, ye, -dx, ye - sy * t.e, 'beton'); rect(P, Wt + dx, ye, Wt + dx + Lr, ye - sy * t.e, 'beton'); }
      if (t.para) line(P, [-dx - Lr, y + sy * (t.La - 0.15)], [Wt + dx + Lr, y + sy * (t.La - 0.15)], 'vu');
      D.dv(P, Wt, y, y + sy * t.La, Wt + D.m(10));
    });
    else if (t.type === 'soutenement') [[0, -1], [Lo, 1]].forEach(([y, sy]) => { rect(P, -t.La, y, Wt + t.La, y + sy * t.e, 'beton'); rect(P, -t.La, y + sy * (t.e - (t.B - 1.0)), Wt + t.La, y + sy * (t.e + 1.0), 'vu'); });
    line(P, [Wt / 2, -(t.La + 2)], [Wt / 2, Lo + t.La + 2], 'axe');
    text(P, [Wt / 2 + 0.4, -(t.La + 1.0)], 'AXE DE L’OUVRAGE', { ht: 2.4, anchor: 'start', lay: 'note', rot: 90 });
    // cotes
    const yT = -D.m(10) - (t.type === 'aile' ? 0 : t.type === 'aucune' ? 0 : 0);
    for (let b = 0; b < Math.min(c.blocs, 2); b++) { const x0 = g.x0s[b]; g.leg.forEach(([x, e], k) => { if (k < c.n) D.dh(P, x0 + x + e, x0 + x + e + c.O, Lo / 2, Lo / 2, frn(c.O)); }); }
    D.dh(P, 0, Wt, 0, yT - (t.type === 'aile' ? t.La * Math.cos(a) : t.type === 'aucune' ? 0 : t.La));
    for (let k = 0; k < c.nL; k++) D.dv(P, Wt, Lo * k / c.nL, Lo * (k + 1) / c.nL, Wt + D.m(10) + (c.dt.on ? c.dt.L : 0));
    D.dv(P, Wt, 0, Lo, Wt + D.m(18) + (c.dt.on ? c.dt.L : 0));
    let ymax = Lo + (t.type === 'aucune' ? 0 : t.type === 'aile' ? t.La * Math.cos(a) : t.La) + 1;
    title(P, [Wt / 2, ymax + D.m(14)], 'VUE EN PLAN', ech);
    if (g.cot) {   // ouvrage biais : têtes parallèles à la voie portée, piédroits suivant l'axe de l'ouvrage
      const sh = (q) => [q[0], q[1] + (q[0] - Wt / 2) * g.cot];
      P.forEach((q) => {
        if (q.pts) q.pts = q.pts.map(sh);
        if (q.k === 'dim' && q.dir === 'h') { const d = ((q.a[0] + q.b[0]) / 2 - Wt / 2) * g.cot; q.a = [q.a[0], q.a[1] + d]; q.b = [q.b[0], q.b[1] + d]; }   // cotes transversales : perpendiculaires aux piédroits
        else { if (q.a) q.a = sh(q.a); if (q.b) q.b = sh(q.b); }
        if (q.p && q.k !== 'title') q.p = sh(q.p);
      });
      let yt = -Infinity; P.forEach((q) => { if (q.pts) q.pts.forEach((v) => { yt = Math.max(yt, v[1]); }); });
      P.forEach((q) => { if (q.k === 'title') { q.p = [Wt / 2, yt + D.m(14)]; q.sub2 = 'Biais ' + fr(c.biais, 1) + ' gr — ouverture biaise ' + fr(c.O * g.kb, 2) + ' m'; } });
    }
    return { P, ech };
  }

  /* ÉLÉVATION DU MUR DE TÊTE */
  function elevMur(M, o) {
    const S = M.S, c = S.cadre, g = M.geo, t = c.tete; if (t.type === 'aucune') return null;
    const ech = (o && o.ech) || 100, D = mk(ech), P = [];
    const L = t.type === 'soutenement' ? g.Wt + 2 * t.La : t.La, H1 = g.H1, H2 = t.type === 'soutenement' ? H1 : t.H2;
    poly(P, [[0, 0], [L, 0], [L, H2], [0, H1]], 'vuB');
    if (t.type !== 'U' || g.P) { rect(P, -0.2, 0, L + 0.2, -t.es, 'vuT'); D.dv(P, L + 0.2, 0, -t.es, L + 0.2 + D.m(8)); }
    else if (t.para) { rect(P, L - 0.30, 0, L, -0.80, 'vuT'); D.dv(P, L, 0, -0.80, L + D.m(8)); }
    D.dh(P, 0, L, H1, H1 + D.m(10)); D.dv(P, 0, 0, H1, -D.m(10)); D.dv(P, L, 0, H2, L + D.m(16));
    line(P, [0, H1], [L, H2], 'vuT');
    title(P, [L / 2, H1 + D.m(22)], t.type === 'U' ? 'MUR EN U : ELEVATION' : t.type === 'soutenement' ? 'MUR DE TETE : ELEVATION' : 'ELEVATION DU MUR', ech);
    return { P, ech };
  }

  /* COUPE TYPE DES MURS DE TÊTE */
  function coupeMur(M, o) {
    const S = M.S, c = S.cadre, g = M.geo, t = c.tete; if (t.type === 'aucune') return null;
    const ech = (o && o.ech) || 50, D = mk(ech), P = [], H = g.H1 * 0.55;
    if (t.type === 'U' && !g.P) {
      rect(P, 0, 0, t.e, H, 'beton'); rect(P, 0, 0, 2.0, -c.er, 'beton');
      if (t.para) rect(P, 1.70, -c.er, 2.0, -0.80 - c.er + 0.1, 'beton');
      D.dh(P, 0, t.e, H, H + D.m(8)); D.dv(P, 0, 0, -c.er, -D.m(8));
      text(P, [2.2, -c.er / 2], t.para ? 'radier prolongé + parafouille' : 'radier prolongé', { ht: 2.2, anchor: 'start', lay: 'note' });
    } else {
      const av = 0.9, Bs = t.B;
      poly(P, [[av, 0], [av + t.e, 0], [av + t.e, H], [av + t.e - 0.05 * H, H]].map((q, i) => (i === 3 ? [av + t.e - Math.min(t.e - 0.2, 0.05 * H), H] : q)).concat([[av, H]]).slice(0, 4).concat([[av, H]]), 'beton');
      rect(P, 0, 0, Bs, -t.es, 'beton'); rect(P, -0.05, -t.es, Bs + 0.05, -t.es - 0.10, 'prop');
      line(P, [av + t.e, 0.4], [Bs, 0.25], 'vuT'); text(P, [Bs - 0.2, 0.55], 'drain Ø160', { ht: 2.2, anchor: 'end', lay: 'note' });
      line(P, [av + t.e, H], [av + t.e + 1.5, H + 0.75], 'tn'); text(P, [av + t.e + 0.3, H - 0.4], 'REMBLAI', { ht: 2.2, anchor: 'start', lay: 'note' });
      D.dh(P, 0, av, -t.es - 0.1, -t.es - 0.1 - D.m(8)); D.dh(P, av, Bs, -t.es - 0.1, -t.es - 0.1 - D.m(8), 'VAR.'); D.dv(P, 0, 0, -t.es, -D.m(8)); D.dh(P, av, av + t.e, H, H + D.m(8));
      text(P, [av - 0.2, H / 2], 'VAR.', { ht: 2.4, anchor: 'end', lay: 'cote', rot: 90 });
    }
    title(P, [1.2, H + D.m(20)], 'COUPE TYPE DES MURS DE TETE', ech);
    return { P, ech };
  }

  /* DÉTAIL : CORBEAU ET DALLE DE TRANSITION */
  function detCorbeau(M, o) {
    const S = M.S, c = S.cadre, g = M.geo; if (!c.dt.on) return null;
    const ech = (o && o.ech) || 20, D = mk(ech), P = [], cb = g.cor, z = 0, L = 1.6;
    rect(P, -c.ep, -1.2, 0, cb.h + 0.40, 'beton'); rect(P, -c.ep, cb.h + 0.40 - c.et, -c.ep - 0.6, cb.h + 0.40, 'beton');
    poly(P, [[0, z], [cb.b, z], [cb.b, z + cb.h - 0.10], [cb.b - 0.10, z + cb.h], [0, z + cb.h]], 'beton');
    poly(P, [[0.02, cb.h], [L, cb.h - 0.05 * L], [L, cb.h - 0.05 * L + c.dt.e], [0.02, cb.h + c.dt.e]], 'hachP');
    rect(P, 0.10, cb.h - 0.01, 0.22, cb.h + 0.01, 'vuT'); text(P, [0.4, cb.h + c.dt.e + 0.12], 'appui néoprène + goujon', { ht: 2.2, anchor: 'start', lay: 'note' });
    D.dh(P, 0, cb.b, z, z - D.m(8)); D.dv(P, cb.b, z, z + cb.h, cb.b + D.m(8)); D.dv(P, L, cb.h - 0.05 * L, cb.h - 0.05 * L + c.dt.e, L + D.m(8));
    text(P, [L * 0.6, cb.h - 0.05 * L * 0.6 + c.dt.e / 2], 'DALLE DE TRANSITION — pente 5 %', { ht: 2.2, lay: 'note', dy: 0 });
    title(P, [0.4, cb.h + c.dt.e + D.m(18)], 'DETAIL CORBEAU ET DALLE DE TRANSITION', ech);
    return { P, ech };
  }

  function cadreScenes(M) { return { vp: vuePlan, cl: coupeL, ct: coupeT, el: elevMur, cm: coupeMur, dt: detCorbeau }; }

  /* ───────── 3D (format view3d) ───────── */
  function cadre3D(M) {
    const S = M.S, c = S.cadre, g = M.geo, F = [], Lo = c.Lo;
    let mat = 'beton', ph = 'futs';
    const face = (p, inw) => {
      let nx = 0, ny = 0, nz = 0;
      for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); }
      if (nx * inw[0] + ny * inw[1] + nz * inw[2] < 0) p = p.slice().reverse();
      F.push({ p, mat, tag: null, ne: false, hz: null, or: true, ph, under: false, inside: null });
    };
    /* prisme : profil (x, z) convexe extrudé suivant y de y0 à y1 */
    const prism = (Q, y0, y1, split) => {   // découpé en bandes de 1,5 m suivant y (faces latérales seulement) : tri du peintre juste
      const cx = sum(Q.map((q) => q[0])) / Q.length, cz = sum(Q.map((q) => q[1])) / Q.length;
      face(Q.map((q) => [q[0], y0, q[1]]), [0, 1, 0]); face(Q.map((q) => [q[0], y1, q[1]]), [0, -1, 0]);
      const nb = split ? Math.max(1, Math.ceil(Math.abs(y1 - y0) / 1.5)) : 1;
      if (split) {   // arêtes longues du profil découpées aussi (dalles larges : tuiles ≈ 1,5 m)
        const Q2 = []; Q.forEach((a, i) => { const b = Q[(i + 1) % Q.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(1, Math.ceil(L / 1.5)); for (let k = 0; k < m; k++) Q2.push([a[0] + (b[0] - a[0]) * k / m, a[1] + (b[1] - a[1]) * k / m]); });
        Q = Q2;
      }
      for (let k = 0; k < nb; k++) {
        const ya = y0 + (y1 - y0) * k / nb, yb = y0 + (y1 - y0) * (k + 1) / nb;
        Q.forEach((a, i) => { const b = Q[(i + 1) % Q.length], mx = (a[0] + b[0]) / 2 - cx, mz = (a[1] + b[1]) / 2 - cz; face([[a[0], ya, a[1]], [b[0], ya, b[1]], [b[0], yb, b[1]], [a[0], yb, a[1]]], [-mx, 0, -mz]); });
      }
    };
    const box = (x0, x1, y0, y1, z0, z1) => prism([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], Math.min(y0, y1), Math.max(y0, y1), true);
    /* gousset : seules la face inclinée et les deux faces d'about (les faces collées au piédroit et à la traverse ou au radier sont internes) */
    const gous = (P0, P1, P2, y0, y1) => {   // P0 sur le piédroit, P1 sur la traverse/radier, P2 angle
      const cx = (P0[0] + P1[0] + P2[0]) / 3, cz = (P0[1] + P1[1] + P2[1]) / 3;
      face([P0, P1, P2].map((q) => [q[0], y0, q[1]]), [0, 1, 0]); face([P0, P1, P2].map((q) => [q[0], y1, q[1]]), [0, -1, 0]);
      const mx = (P0[0] + P1[0]) / 2 - cx, mz = (P0[1] + P1[1]) / 2 - cz;
      const nb = Math.max(1, Math.ceil(Math.abs(y1 - y0) / 1.5));
      for (let k = 0; k < nb; k++) { const ya = y0 + (y1 - y0) * k / nb, yb = y0 + (y1 - y0) * (k + 1) / nb; face([[P0[0], ya, P0[1]], [P1[0], ya, P1[1]], [P1[0], yb, P1[1]], [P0[0], yb, P0[1]]], [-mx, 0, -mz]); }
    };
    const boxS = (x0, x1, y0, y1, z0, z1) => prism([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], Math.min(y0, y1), Math.max(y0, y1), true);   // en bandes
    const segs = Array.from({ length: c.nL }, (_, k) => [Lo * k / c.nL + (k ? 0.01 : 0), Lo * (k + 1) / c.nL - (k < c.nL - 1 ? 0.01 : 0)]);
    g.x0s.forEach((x0) => segs.forEach(([y0, y1]) => {
      if (g.P) { mat = 'fond'; ph = 'semelles'; g.sem.forEach((s) => box(x0 + s.x, x0 + s.x + s.B, y0, y1, -s.e, 0)); }
      else { mat = 'fond'; ph = 'semelles'; box(x0, x0 + g.B, y0, y1, 0, g.zR); }
      mat = 'beton'; ph = 'futs'; g.leg.forEach(([x, e]) => box(x0 + x, x0 + x + e, y0, y1, g.zR, g.zT));
      mat = 'hourdis'; ph = 'hourdis'; boxS(x0, x0 + g.B, y0, y1, g.zT, g.Ht);
      if (c.par.on && c.hr >= 0.2) { mat = 'beton'; ph = 'gg'; if (y0 < 0.02) box(x0, x0 + g.B, 0, c.par.e, g.Ht, g.Ht + c.hr); if (y1 > Lo - 0.02) box(x0, x0 + g.B, Lo - c.par.e, Lo, g.Ht, g.Ht + c.hr); }
      if (c.gs > 0) g.leg.slice(0, c.n).forEach(([x, e]) => { const xa = x0 + x + e, xb = xa + c.O; gous([xa, g.zT - c.gs], [xa + c.gs, g.zT], [xa, g.zT], y0, y1); gous([xb, g.zT - c.gs], [xb - c.gs, g.zT], [xb, g.zT], y0, y1); });
      if (!g.P && c.gi > 0) g.leg.slice(0, c.n).forEach(([x, e]) => { const xa = x0 + x + e, xb = xa + c.O; gous([xa, g.zR + c.gi], [xa + c.gi, g.zR], [xa, g.zR], y0, y1); gous([xb, g.zR + c.gi], [xb - c.gi, g.zR], [xb, g.zR], y0, y1); });   // goussets inférieurs (cadres, dalots)
    }));
    const t = c.tete, a = t.ang * Math.PI / 200;
    mat = 'beton'; ph = 'gg';
    /* solide à base et sommet quadrangulaires (voiles biais, radiers évasés) */
    const solid = (bot, top) => {
      const all = bot.concat(top), cen = [0, 1, 2].map((k) => all.reduce((m, q) => m + q[k], 0) / all.length);
      const fc = (Q) => { const c0 = [0, 1, 2].map((k) => Q.reduce((m, q) => m + q[k], 0) / Q.length); face(Q, [cen[0] - c0[0], cen[1] - c0[1], cen[2] - c0[2]]); };
      fc(bot); fc(top); for (let k = 0; k < bot.length; k++) { const k2 = (k + 1) % bot.length; fc([bot[k], bot[k2], top[k2], top[k]]); }
    };
    if (t.type === 'U') [[0, -1], [Lo, 1]].forEach(([y, sy]) => {
      /* têtes en U, droites ou évasées (angle ev) : voiles sur le prolongement du radier, arase de H1 à H2, parafouille en about */
      const ta = Math.tan((t.ev || 0) * Math.PI / 200), dx = t.La * ta, ye = y + sy * t.La, z0 = g.P ? 0 : g.zR, hB = Math.max(t.H2, z0 + 0.3);
      [[0, -1], [g.Wt, 1]].forEach(([x, sx]) => {
        const A = [x, y], B = [x + sx * dx, ye], B2 = [B[0] - sx * t.e, ye], A2 = [x - sx * t.e, y];
        solid([A, B, B2, A2].map((q) => [q[0], q[1], z0]), [[A[0], A[1], g.H1], [B[0], B[1], hB], [B2[0], B2[1], hB], [A2[0], A2[1], g.H1]]);
      });
      if (!g.P) {
        mat = 'fond'; ph = 'semelles';
        const R = [[0, y], [g.Wt, y], [g.Wt + dx, ye], [-dx, ye]];
        solid(R.map((q) => [q[0], q[1], 0]), R.map((q) => [q[0], q[1], g.zR]));
        const Lr = t.ret || 0;   // petits retours des murs en about, parafouille prolongée sous les retours
        if (t.para) { const hp = t.hp || 0.8, ep = 0.30, P1 = [[-dx - Lr, ye], [g.Wt + dx + Lr, ye], [g.Wt + dx + Lr, ye - sy * ep], [-dx - Lr, ye - sy * ep]]; solid(P1.map((q) => [q[0], q[1], -hp]), P1.map((q) => [q[0], q[1], 0])); }
        mat = 'beton'; ph = 'gg';
        if (Lr > 0) [[-dx, -1], [g.Wt + dx, 1]].forEach(([xb, sx]) => { const R = [[xb, ye], [xb + sx * Lr, ye], [xb + sx * Lr, ye - sy * t.e], [xb, ye - sy * t.e]]; solid(R.map((q) => [q[0], q[1], 0]), R.map((q) => [q[0], q[1], hB])); });
        mat = 'beton'; ph = 'gg';
      }
    });
    else if (t.type === 'aile') [[0, 0, -1, -1], [g.Wt, 0, 1, -1], [0, Lo, -1, 1], [g.Wt, Lo, 1, 1]].forEach(([x, y, sx, sy]) => {
      /* mur en aile : voile à arase inclinée (H1 contre l'ouvrage → H2 en about), biais de l'angle d'ouverture */
      const dx = sx * t.La * Math.sin(a), dy = sy * t.La * Math.cos(a), ex = -sx * t.e;   // voile dans le prolongement du piédroit (parement extérieur au nu de l'ouvrage)
      const A = [x, y], B = [x + dx, y + dy], B2 = [B[0] + ex, B[1]], A2 = [A[0] + ex, A[1]], hA = g.H1, hB = t.H2;
      const bot = [A, B, B2, A2].map((q) => [q[0], q[1], 0]), top = [[A[0], A[1], hA], [B[0], B[1], hB], [B2[0], B2[1], hB], [A2[0], A2[1], hA]];
      const cen = [0, 1, 2].map((k) => (bot.concat(top)).reduce((m, q) => m + q[k], 0) / 8);
      const fc = (P) => { const c = [0, 1, 2].map((k) => P.reduce((m, q) => m + q[k], 0) / P.length); face(P, [cen[0] - c[0], cen[1] - c[1], cen[2] - c[2]]); };
      fc(bot); fc(top);
      for (let k = 0; k < 4; k++) { const k2 = (k + 1) % 4; fc([bot[k], bot[k2], top[k2], top[k]]); }
      /* semelle du mur en aile (largeur B, épaisseur es), centrée sous le voile */
      if (t.B > 0 && t.es > 0) {
        mat = 'fond'; ph = 'semelles';
        const toe = 0.30, hA = Math.max(0, t.B - t.e - toe), hBo = Math.max(0, alaBout(t, g.H1) - t.e - toe);   // talon côté terre, large en haut, réduit en about
        const F0 = [[A[0] + sx * hA, A[1]], [B[0] + sx * hBo, B[1]], [B2[0] - sx * toe, B2[1]], [A2[0] - sx * toe, A2[1]]];
        const sb = F0.map((q) => [q[0], q[1], -t.es]), st = F0.map((q) => [q[0], q[1], 0]);
        const cs = [0, 1, 2].map((k) => sb.concat(st).reduce((m, q) => m + q[k], 0) / 8);
        const fs = (P) => { const c0 = [0, 1, 2].map((k) => P.reduce((m, q) => m + q[k], 0) / P.length); face(P, [cs[0] - c0[0], cs[1] - c0[1], cs[2] - c0[2]]); };
        fs(sb); fs(st); for (let k = 0; k < 4; k++) { const k2 = (k + 1) % 4; fs([sb[k], sb[k2], st[k2], st[k]]); }
        mat = 'beton'; ph = 'gg';
      }
    });
    else if (t.type === 'soutenement') [[0, -1], [Lo, 1]].forEach(([y, sy]) => box(-t.La, g.Wt + t.La, y, y + sy * t.e, 0, g.H1));
    if (c.dt.on) {   // corbeaux sortant des piédroits (arase à la naissance du gousset) et dalles de transition posées dessus
      const cb = g.cor, zc = g.zT - c.gs;
      const strips = boxS;
      mat = 'beton'; ph = 'gg'; strips(-cb.b, 0, 0, Lo, zc - cb.h, zc); strips(g.Wt, g.Wt + cb.b, 0, Lo, zc - cb.h, zc);
      mat = 'dt'; ph = 'dt'; strips(-c.dt.L, 0, 0.5, Lo - 0.5, zc, zc + c.dt.e); strips(g.Wt, g.Wt + c.dt.L, 0.5, Lo - 0.5, zc, zc + c.dt.e);
    }
    /* faces de contact internes (tête de piédroit sous la traverse, pied sur le radier, voiles sur semelles…) : une face plane
       entièrement contenue dans une face coplanaire de normale opposée est supprimée — sans quoi le tri du peintre la fait ressortir */
    const info = F.map((fc) => {
      let nx = 0, ny = 0, nz = 0; const p = fc.p;
      for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); }
      const n = [nx, ny, nz], ax = [0, 1, 2].find((k) => Math.abs(n[k]) > 0.999 * Math.hypot(nx, ny, nz));
      if (ax == null) return null;
      const lo = [0, 1, 2].map((k) => Math.min(...p.map((q) => q[k]))), hi = [0, 1, 2].map((k) => Math.max(...p.map((q) => q[k])));
      return { ax, sg: Math.sign(n[ax]), c: lo[ax], lo, hi };
    });
    const drop = new Set();
    info.forEach((A, i) => { if (!A) return; const o = [0, 1, 2].filter((k) => k !== A.ax);
      for (let j = 0; j < info.length; j++) { const B = info[j]; if (j === i || !B || B.ax !== A.ax || B.sg === A.sg) continue;
        const d = Math.abs(B.c - A.c);   // B face à A : contact (d = 0) ou joint entre plots (0 < d ≤ 3 cm, faces qui se regardent)
        if (d > 0.03) continue;
        const same = o.every((k) => Math.abs(A.lo[k] - B.lo[k]) < 1e-4 && Math.abs(A.hi[k] - B.hi[k]) < 1e-4);
        if (o.every((k) => A.lo[k] >= B.lo[k] - 1e-4 && A.hi[k] <= B.hi[k] + 1e-4) && (d > 1e-4 || !(same && j < i))) { drop.add(i); break; } } });
    const F2 = F.filter((_, i) => !drop.has(i));
    if (g.cot) F2.forEach((fc) => { fc.p = fc.p.map((q) => [q[0], q[1] + (q[0] - g.Wt / 2) * g.cot, q[2]]); });   // ouvrage biais
    const bx = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    F2.forEach((fc) => fc.p.forEach((q) => { for (let k = 0; k < 3; k++) { bx[k] = Math.min(bx[k], q[k]); bx[k + 3] = Math.max(bx[k + 3], q[k]); } }));
    return { faces: F2, box: bx };
  }

  return { cadreDefaults, cadreNormalize, cadreCompute, cadreBPDE, cadreScenes, cadre3D, CADRE_PU, CADRE_TYPES: TYPES, CADRE_USAGES: USAGES };
});
