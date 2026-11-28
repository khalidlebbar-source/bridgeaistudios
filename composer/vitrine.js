/* BridgeAI Studios — Bridge Composer : projet vitrine affiché à l'ouverture du site
 * PRO2334 — pont-route franchissant la voie ferrée et l'autoroute, LGV Kénitra–Marrakech lot 10 — projet d'exécution
 * (KLE Ingénierie / ABE, indice 01, 11/2026). Données relevées sur les plans PRO2334 indice 01 :
 *   0002 plan d'ensemble, 0003 piles coffrage, 0004 pl1/2 culées coffrage (C0, C4), 0007 tablier coffrage, et la note d'appuis.
 *   Travées 30,00 – 41,70 – 41,70 – 30,00 = 143,40 m. Tablier VIPP : 2 × 10,50 + joint 0,02 = 21,02 m ; par demi-tablier :
 *   trottoir 2,00 + chaussée 8,00 ; dévers en toit 2,5 % ; 8 poutres de 2,28 m (entraxe 3,00, rives 0,75) + hourdis 0,24.
 *   Piles : sous chaque demi-tablier 2 fûts 1,50 × 1,50 (vide 1,50), chevêtre 2,60 × 1,50, massif 5,50 × 5,50 × 1,50 ;
 *   fûts de 7,00 m (P1) et 6,00 m (P2, P3).
 *   Culée C0 : sommier 2,60 × 1,50 sur 8 pieux Ø 1,20 de 15 m (entraxes 1,20 / 2,70 / … / 3,20 / 0,70).
 *   Culée C4 : sommier 2,60 × 1,50 sur 8 poteaux 0,80 × 1,50 de 6,00 m, semelle 7,00 × 1,50 sur gros béton 1,50 (débord 0,50).
 *   Garde-grève 0,40, corbeau, dalle de transition 4,00 × 0,30 ; murs en retour suspendus 5,00 m, ép. 0,50, 0,80 en bout.
 *   Béton tablier C40/50, appuis C30/37 ; q'u = 4,30 MPa (SCP1) → contrainte admissible ≈ q'u / 3. */
(function (root) {
  'use strict';
  const pos8 = [-9.31, -6.61, -3.91, -1.21, 1.21, 3.91, 6.61, 9.31];
  const V = {
    projet: { nom: 'PRO2334 — Pont-route sur voie ferrée et autoroute (LGV Kénitra–Marrakech, lot 10)', ouvrage: 'PRO2334', moa: 'ONCF — Pôle Projets LGV', lieu: 'Lot 10', ref: 'L10-HUBC-X-27-GC-PRO-PLN-CO2334-0002', phase: 'Projet d’exécution', indice: '01', date: '11/2026', bet: 'KLE Ingénierie — ABE', dessine: 'MA', verifie: 'AA', valide: 'K.L' },
    usage: 'route',
    classe: 1,
    profil: { roulable: 17.02, trottoirG: 2.0, trottoirD: 2.0 },
    tablier: { type: 'VIPP', h: 2.54, continu: false, jumeaux: true, joint: 0.02, hp: 2.30, dab: 0.80, pos: [-9.76, -6.76, -3.76, -0.76, 0.76, 3.76, 6.76, 9.76] },
    travees: [30, 41.7, 41.7, 30],
    biais: 100,
    piles: { type: 'colonnes', col: 'carre', paires: true, hauteurs: [8.5, 7.5, 7.5], dim: { D: 1.5, n: 4, sp: 3.0, cp: 10.52, hch: 1.5, bch: 2.6, rh: 0.5, rl: 1.5, rain: 1.0 }, fdim: { B: 5.5, L: 5.5, e: 1.5 } },
    culees: {
      type: 'enterree', chev: 'L', retours: 'suspendus', section: 'circ', gg: true, dalleTransition: true, hauteurs: [1.5, 7.5],
      dim: { D: 1.2, hs: 1.5, bs: 2.6, egg: 0.4, Lmr: 5.0, em: 0.5, h2r: 0.9, Ldt: 4.0, tal: 0.3, nez: 0.2 },
      par: [
        { fond: 'pieux', pieuxPos: [-9.31, -6.61, -3.91, -1.21, 1.21, 3.91, 6.61, 9.81] },
        { fond: 'superficielle', nervure: false, section: 'rect', pos: pos8, dim: { D: 1.5, bc: 0.8, gb: 1.5 }, fdim: { B: 7.0, L: 21.02, e: 1.5 } },
      ],
    },
    // reconnaissances géotechniques LPEE (dossier 2025-110-01955), sondages pressiométriques SCP1 à SCP5 — abscisses depuis l'axe de C0 (X Lambert − 292 709,96)
    geo: { source: 'LPEE — SCP-01 à SCP-05 PRO2334 (2026)', sondages: [
      { sondage: 'SCP1', type: 'pressiométrique', appui: 'C0', pk: 0.0, z: 172.406, x: 292709.96, y: 316207.02, nappe: 0, fin: 11.2,
        lithologie: [{ z: 0, desc: 'Remblai' }, { z: 1.0, desc: 'Schiste' }, { z: 2.8, desc: 'Schiste à passage quartzitique' }, { z: 7.0, desc: 'Quartzite' }],
        essais: [{ z: 1.5, pf: 0.34, pl: 0.79, em: 8.1 }, { z: 3.0, pf: 2.13, pl: 2.50, em: 33.7 }, { z: 4.5, pl: 4.73, em: 71.6, sup: 1 }, { z: 6.0, pl: 4.98, em: 457.7, sup: 1 },
          { z: 7.5, pl: 4.99, em: 406.9, sup: 1 }, { z: 9.0, pl: 5.01, em: 853.7, sup: 1 }, { z: 10.5, pl: 5.03, em: 423.6, sup: 1 }] },
      { sondage: 'SCP2', type: 'pressiométrique', appui: 'P1', pk: 29.98, z: 171.751, x: 292739.94, y: 316208.34, nappe: 0, fin: 10.5,
        lithologie: [{ z: 0, desc: 'Remblai' }, { z: 0.5, desc: 'Argile brunâtre' }, { z: 1.7, desc: 'Schiste fracturé, remplissage argileux' }, { z: 2.0, desc: 'Schiste quartzitique fracturé' }, { z: 3.0, desc: 'Quartzite' }],
        essais: [{ z: 2.5, pf: 3.74, pl: 5.00, em: 116.5, sup: 1 }, { z: 4.0, pl: 4.97, em: 829.1, sup: 1 }, { z: 5.5, pl: 4.99, em: 1044.2, sup: 1 }, { z: 7.0, pl: 5.00, em: 1168.7, sup: 1 },
          { z: 8.5, pl: 5.02, em: 1424.1, sup: 1 }, { z: 10.0, pl: 5.03, em: 2281.4, sup: 1 }] },
      { sondage: 'SCP3', type: 'pressiométrique', appui: 'P2', pk: 81.59, z: 172.39, x: 292791.55, y: 316210.10, nappe: 0, fin: 15.0,
        lithologie: [{ z: 0, desc: 'Remblai (grave, limon et sable)' }, { z: 2.7, desc: 'Alternance d’argile et schiste' }, { z: 7.2, desc: 'Schiste fracturé, joints d’argile' }],
        essais: [{ z: 1.5, pf: 0.54, pl: 0.82, em: 6.1 }, { z: 3.0, pf: 1.15, pl: 3.18, em: 32.0 }, { z: 4.5, pl: 4.96, em: 124.7, sup: 1 }, { z: 6.0, pl: 3.94, em: 36.8, sup: 1 },
          { z: 7.5, pl: 4.98, em: 120.6, sup: 1 }, { z: 9.0, pl: 5.01, em: 400.5, sup: 1 }, { z: 10.5, pl: 5.03, em: 379.3, sup: 1 }, { z: 12.0, pl: 5.03, em: 203.1, sup: 1 }, { z: 13.5, pl: 5.04, em: 132.6, sup: 1 }] },
      { sondage: 'SCP4', type: 'pressiométrique', appui: 'P3', pk: 113.29, z: 172.26, x: 292823.25, y: 316212.01, nappe: 0, fin: 14.0,
        lithologie: [{ z: 0, desc: 'Remblai' }, { z: 2.1, desc: 'Blocs de quartzite' }, { z: 2.3, desc: 'Schiste altéré' }, { z: 3.7, desc: 'Schiste fracturé dur' }],
        essais: [{ z: 1.5, pf: 0.35, pl: 0.49, em: 3.2 }, { z: 3.0, pf: 0.63, pl: 1.08, em: 11.2 }, { z: 4.5, pl: 4.94, em: 75.5, sup: 1 }, { z: 6.0, pl: 4.98, em: 752.0, sup: 1 },
          { z: 7.5, pl: 4.98, em: 300.4, sup: 1 }, { z: 9.0, pl: 5.01, em: 496.4, sup: 1 }, { z: 10.5, pl: 5.02, em: 345.7, sup: 1 }, { z: 12.0, pl: 5.05, em: 247.0, sup: 1 }, { z: 13.5, pl: 5.06, em: 295.8, sup: 1 }] },
      { sondage: 'SCP5', type: 'pressiométrique', appui: 'C4', pk: 143.27, z: 171.021, x: 292853.23, y: 316213.33, nappe: 0, fin: 13.0,
        lithologie: [{ z: 0, desc: 'Remblai (béton, tuf, argile, blocs)' }, { z: 2.0, desc: 'Schiste altéré argileux' }, { z: 5.0, desc: 'Schiste fracturé' }, { z: 6.5, desc: 'Schiste fracturé dur à la base' }],
        essais: [{ z: 1.5, pf: 0.39, pl: 0.53, em: 3.9, sup: 1 }, { z: 4.5, pf: 2.13, pl: 3.57, em: 26.7 }, { z: 6.0, pf: 3.38, pl: 4.96, em: 107.0 }, { z: 7.5, pl: 4.98, em: 133.5, sup: 1 },
          { z: 9.0, pl: 5.01, em: 180.9, sup: 1 }, { z: 10.5, pl: 5.02, em: 379.5, sup: 1 }, { z: 12.0, pl: 5.03, em: 438.2, sup: 1 }] },
    ], reco: 'Essais à 1,50 m et 4,50 m de SCP5 : module affaibli par le remaniement ; éboulement à 3,00 m (SCP5). Nappe non rencontrée.' },
    fond: { piles: 'superficielle', culees: 'pieux', sigma: 1.45, diam: 1.2, long: 15 },
    equip: { retenue: 'BN4', corniches: true, etancheite: true, revetement: 0.06 },
    hyp: { betonTab: 'C40/50', betonApp: 'C30/37', betonFond: 'C30/37' },
    nota: 'Les cotes sont exprimées en mètres et les niveaux en m NGM, sauf indication contraire.\nBéton : tablier C40/50 ; culées et piles C30/37.\nToute paroi en contact avec le sol est à badigeonner.\nLes arêtes vues seront chanfreinées à 2 cm × 2 cm.\nRéceptionner les fonds de fouille de toutes les semelles par le laboratoire ; rattraper le bon sol (rocheux) par gros béton si nécessaire.\nBlindage à réaliser lors des fouilles : caniveaux à dévier pendant les travaux et à reconstruire ; les fouilles ne doivent en aucun cas affecter la GBA, qui doit rester intacte.',
  };
  /* ───────── Gabarit KLE paramétrique : un pont à poutres neuf construit sur le modèle PRO2334 ─────────
     Même conception et même habillage (culées enterrées à talon et nez, garde-grève, DT sur talon, murs en retour suspendus,
     piles à colonnes et chevêtre à redans, dévers en toit, BN4/BLE, NOTA KLE), sans aucune valeur propre à PRO2334 :
     nombre et entraxe des poutres, hauteur du tablier, appuis et fondations sont recalculés à partir des données saisies.
     o : { type: 'VIPP' | 'PPBA', travees, roulable, trottoirG, trottoirD, jumeaux, joint, biais, hPiles, hCulees, fondPiles, fondCulees } */
  function gabaritKLE(o) {
    o = o || {};
    const type = o.type === 'PPBA' ? 'PPBA' : 'VIPP', ppba = type === 'PPBA';
    const travees = o.travees || (ppba ? [20, 25, 20] : [30, 40, 40, 30]), np = travees.length - 1;
    const jum = !!o.jumeaux, tg = o.trottoirG != null ? o.trottoirG : (jum ? 2.0 : 1.25), td = o.trottoirD != null ? o.trottoirD : (jum ? 2.0 : 1.25);
    const roul = o.roulable || (jum ? 17.02 : 8.0);
    const hp = o.hPiles || Array.from({ length: np }, () => (ppba ? 6.0 : 7.5));
    const S = JSON.parse(JSON.stringify(V));
    S.projet = { nom: 'Pont-route à poutres ' + type + ' — modèle KLE', ouvrage: 'OA', moa: '', lieu: '', ref: '', phase: 'Avant-projet', indice: '00', date: '', bet: 'KLE Ingénierie', dessine: '', verifie: '', valide: '' };
    S.profil = { roulable: roul, trottoirG: tg, trottoirD: td };
    S.tablier = { type, h: 0, continu: false, dalleContinuite: true, jumeaux: jum, joint: o.joint || 0.02, dab: 0.80 };
    S.travees = travees.slice();
    S.biais = o.biais || 100;
    S.piles = { type: 'colonnes', col: 'carre', paires: jum, hauteurs: hp.slice(0, np), dim: { D: ppba ? 1.2 : 1.5, hch: ppba ? 1.2 : 1.5, rh: 0.5, rl: 1.5, rain: 1.0 }, fdim: {} };
    S.culees = {
      type: 'enterree', chev: 'L', retours: 'suspendus', section: 'circ', gg: true, dalleTransition: true, hauteurs: o.hCulees || [1.5, 1.5],
      dim: { D: ppba ? 1.0 : 1.2, hs: ppba ? 1.2 : 1.5, bs: 2.6, egg: ppba ? 0.3 : 0.4, Lmr: ppba ? 4.0 : 5.0, em: 0.5, h2r: 0.9, Ldt: 4.0, tal: 0.3, nez: 0.2 },
    };
    S.fond = Object.assign({}, S.fond, { piles: o.fondPiles || 'superficielle', culees: o.fondCulees || 'pieux' });
    S.hyp = { betonTab: ppba ? 'C35/45' : 'C40/50', betonApp: 'C30/37', betonFond: 'C30/37' };
    delete S.trace; delete S.geo;
    return S;
  }
  /* ───────── Ouvrage de départ de la famille « ponts à poutres » : viaduc sur l'oued Tensift (KLE Ingénierie / UNIVERSBAT) ─────────
     Rocade de Marrakech RN8–RN9, PK 5+000 — projet d'exécution de la variante VIPP, janvier 2018 (rapport de présentation et métré KLE).
     VIPP à 9 travées (≈ 41,50 m, poutres de 41,40 m, hourdis 373,40 m), tronçonné en 3 modules de 3 travées : joints de chaussée de
     souffle 100 aux culées et 200 sur les piles de joint (P3, P6). Tablier double sur l'ouvrage réel ; on présente ici un seul tablier
     (11,00 m : trottoir 1,00 + piste cyclable 1,50 + chaussée 7,50 + bande 1,00 côté GBA), 4 poutres VIPP + prédalles + hourdis.
     Piles : fût unique de 3,30 m² et chevêtre de 3,00 m, semelle 7,40 × 7,40 × 2,00 sur 4 pieux Ø 1,20 de 15 m ; fûts de 8,00 à 12,50 m.
     Culées : mur de front sur semelle 7,40 × 11,00 × 2,00 sur 6 pieux Ø 1,20, murs en retour, dalle de transition 4,00 × 0,30. */
  function tensift() {
    const S = gabaritKLE({ type: 'VIPP', travees: Array(9).fill(41.5), roulable: 9.0, trottoirG: 1.0, trottoirD: 1.0, jumeaux: false,
      hPiles: [8, 8, 9, 9, 12.5, 12.5, 11, 9].map((h) => h + 2.0), hCulees: [8.4, 8.4], fondPiles: 'pieux', fondCulees: 'pieux' });
    S.projet = { nom: 'Viaduc sur l’oued Tensift — rocade de Marrakech (RN8–RN9)', ouvrage: 'OA Tensift — VIPP 9 travées en 3 modules', moa: 'Commune de Marrakech', lieu: 'Marrakech, PK 5+000', ref: 'Marché n° 93/2016CC', phase: 'Projet d’exécution', indice: '00', date: '01/2018', bet: 'KLE Ingénierie', dessine: '', verifie: '', valide: '' };
    S.tablier = Object.assign(S.tablier, { modules: [3, 6], p: { n: 4 } });
    S.piles = { type: 'marteau', hauteurs: S.piles.hauteurs, dim: { a: 1.50, bf: 2.20, bch: 3.0, hch: 2.0, h2: 1.0 }, fdim: { Lx: 7.4, Ly: 7.4, e: 2.0, nr: 2, m: 2 } };
    S.culees = { type: 'remblayee', retours: 'U', gg: true, dalleTransition: true, hauteurs: [8.4, 8.4], dim: { egg: 0.3, Ldt: 4.0 }, fdim: { Lx: 7.4, Ly: 11.0, e: 2.0, nr: 2, m: 3 } };
    S.fond = Object.assign({}, S.fond, { piles: 'pieux', culees: 'pieux', diam: 1.2, long: 15, qadm: 4.5 });   // pieux ancrés dans l'argilite très dure
    S.equip = { retenue: 'BN4', corniches: true, etancheite: true, revetement: 0.06, gargouilles: true };
    S.hyp = { betonTab: 'C40/50', betonApp: 'C30/37', betonFond: 'C30/37' };
    return S;
  }
  root.COMP = root.COMP || {};
  root.COMP.tensift = tensift;
  root.COMP.vitrine = V;
  root.COMP.gabaritKLE = gabaritKLE;
  if (typeof module === 'object' && module.exports) module.exports = { vitrine: V, gabaritKLE, tensift };
})(typeof self !== 'undefined' ? self : this);
