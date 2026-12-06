/* BridgeAI Studios — Bridge Composer : modèle de l'ouvrage.
 *
 * Configurateur v1 : à partir de la composition choisie (type de tablier, travées, piles, culées,
 * fondations, équipements), le module calcule
 *   - le prédimensionnement (élancements SETRA, géométrie de la coupe transversale) ;
 *   - une descente de charges ESTIMÉE par ligne d'appui (EN 1991-2 ou Fascicule 61 titre II / UIC 71),
 *     lignes d'influence triangulaires, coefficients de continuité forfaitaires ;
 *   - les appareils d'appui, joints, fondations (semelles ou pieux) ;
 *   - les métrés (béton, aciers, coffrages, équipements) et un chiffrage à prix unitaires modifiables.
 * Tout résultat est indicatif : il prépare la note de calcul, il ne la remplace pas.
 *
 * Unités : m, kN, kg, MPa (contraintes), MN (capacité de pieu).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.COMP = Object.assign(root.COMP || {}, api);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  let GB = 25;                // béton armé, kN/m³ (hypothèse modifiable, fixée à chaque calcul)
  let HY = null;              // hypothèses du calcul en cours
  const RHO_S = 7850;         // acier, kg/m³
  const r05 = (v) => Math.ceil(v / 0.05 - 1e-6) * 0.05;
  const r10 = (v) => Math.ceil(v / 0.10 - 1e-6) * 0.10;
  const rnd = (v, d) => Math.round(v * 10 ** d) / 10 ** d;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const sum = (a) => a.reduce((s, v) => s + v, 0);
  const fr = (v, d) => (+v).toFixed(d).replace(/^-(0[.,]?0*)$/, '$1').replace('.', ',');
  const frn = (v) => String(rnd(+v, 2)).replace('.', ',');
  const num = (v, def) => (Number.isFinite(+v) && v !== '' && v !== null ? +v : def);

  /* ───────── Catalogue des tabliers ─────────
   * dom   : domaine d'emploi usuel (portée maxi, m) ;
   * lam   : élancement h/L (L / lam) — iso : travées indépendantes, cont : travées continues ;
   * ratio : aciers passifs kg/m³ ; prec : précontrainte kg/m³ de béton précontraint. */
  const TYPES = {
    PSIDA: {
      nom: 'PSI-DA', titre: 'Dalle en béton armé', famille: 'dalle', iso: true, cont: true, contDef: true,
      dom: { route: [6, 18], rail: [5, 15] },
      lam: { route: { iso: 19, cont: 26 }, rail: { iso: 13, cont: 16 } },
      hmin: { route: 0.35, rail: 0.5 }, ratio: { route: 140, rail: 160 }, prec: { route: 0, rail: 0 },
      ref: 'SETRA, guide PSI-DA (1989) : L/20 (isostatique) à L/26 (continu) — plans KLE OA30 : 0,80 m pour 15 m.',
    },
    PSIDP: {
      nom: 'PSI-DP', titre: 'Dalle précontrainte', famille: 'dalle', iso: true, cont: true, contDef: true,
      dom: { route: [14, 30], rail: [12, 25] },
      lam: { route: { iso: 22, cont: 28 }, rail: { iso: 16, cont: 20 } },
      hmin: { route: 0.6, rail: 0.8 }, ratio: { route: 90, rail: 100 }, prec: { route: 30, rail: 35 },
      ref: 'SETRA, guide PSI-DP (1989) : élancement L/22 (isostatique) à L/28 (continu).',
    },
    VIPP: {
      nom: 'VIPP', titre: 'Poutres préfabriquées précontraintes par post-tension', famille: 'poutres', iso: true, cont: false, contDef: false,
      dom: { route: [30, 50], rail: [25, 45] },
      lam: { route: { iso: 16 }, rail: { iso: 16 } },
      hmin: { route: 1.5, rail: 1.9 }, ratio: { route: 120, rail: 130 }, ratioH: { route: 160, rail: 180 }, prec: { route: 50, rail: 55 },
      ref: 'SETRA, guide VIPP (1996) : L/16 à L/18 — plans KLE PRO2334 (pont-rail LGV) : 2,28 + 0,24 = 2,52 m pour 40 m, soit L/16.',
    },
    PRAD: {
      nom: 'PRAD', titre: 'Poutres précontraintes par adhérence', famille: 'poutres', iso: true, cont: false, contDef: false,
      dom: { route: [10, 35], rail: [10, 30] },
      lam: { route: { iso: 20 }, rail: { iso: 15 } },
      hmin: { route: 0.6, rail: 0.8 }, ratio: { route: 110, rail: 120 }, ratioH: { route: 150, rail: 170 }, prec: { route: 35, rail: 40 },
      ref: 'SETRA, guide PRAD (1996) : élancement de l’ordre de L/18 à L/22.',
    },
    PPBA: {
      nom: 'PPBA', titre: 'Poutres préfabriquées en béton armé', famille: 'poutres', iso: true, cont: false, contDef: false,
      dom: { route: [10, 30], rail: [8, 22] },
      lam: { route: { iso: 16 }, rail: { iso: 13 } },
      hmin: { route: 0.9, rail: 1.1 }, ratio: { route: 150, rail: 170 }, ratioH: { route: 160, rail: 180 }, prec: { route: 0, rail: 0 },
      ref: 'Modèle KLE (programme PPBA) : poutres en T à talon, table 1,20, hourdis 0,20 coulé sur prédalles — 1,45 + 0,20 = 1,65 m pour 26,5 m, soit L/16.',
    },
    PRP: {
      nom: 'PRP', titre: 'Poutrelles métalliques enrobées', famille: 'prp', iso: true, cont: true, contDef: false,
      dom: { route: [8, 30], rail: [6, 25] },
      lam: { route: { iso: 30, cont: 35 }, rail: { iso: 22, cont: 26 } },
      hmin: { route: 0.45, rail: 0.55 }, ratio: { route: 100, rail: 120 }, prec: { route: 0, rail: 0 },
      ref: 'SETRA, guide PRP (1995) : élancement L/25 à L/35 (route), plus massif en ferroviaire.',
    },
    MIXTE: {
      nom: 'Bipoutre', titre: 'Bipoutre mixte acier-béton', famille: 'mixte', iso: true, cont: true, contDef: true,
      dom: { route: [30, 100], rail: [25, 80] },
      lam: { route: { iso: 22, cont: 28 }, rail: { iso: 14, cont: 18 } },
      hmin: { route: 1.2, rail: 1.8 }, ratio: { route: 220, rail: 250 }, prec: { route: 0, rail: 0 },
      ref: 'SETRA, guide des ponts mixtes bipoutres : hauteur de poutre L/22 (iso) à L/28 (continu).',
    },
  };
  const TYPE_KEYS = Object.keys(TYPES);

  const PILES = {
    voile: { nom: 'Voile', desc: 'Fût plein, tête élargie si besoin' },
    colonnes: { nom: 'Colonnes', desc: 'Colonnes circulaires + chevêtre' },
    marteau: { nom: 'Marteau', desc: 'Fût unique + chevêtre en console' },
    vy: { nom: 'En V / Y', desc: 'Appui spécial PP73 (voile en V ou en Y)' },
  };
  const CULEES = {
    enterree: { nom: 'Enterrée', desc: 'Sommier dans le remblai, talus 3/2' },
    remblayee: { nom: 'Remblayée', desc: 'Mur de front, semelle à talon, murs en retour en U ou suspendus' },
  };

  /* Profilés HEB : hauteur (m), masse (kg/m), largeur (m) — poutrelles enrobées */
  const HEB = [[0.30, 117, 0.30], [0.32, 127, 0.30], [0.34, 134, 0.30], [0.36, 142, 0.30], [0.40, 155, 0.30],
    [0.45, 171, 0.30], [0.50, 187, 0.30], [0.55, 199, 0.30], [0.60, 212, 0.30], [0.65, 225, 0.30],
    [0.70, 241, 0.30], [0.80, 262, 0.30], [0.90, 291, 0.30], [1.00, 314, 0.30]];

  /* Appareils d'appui en élastomère fretté : a × b (mm) */
  const ELASTO = [[150, 200], [200, 250], [200, 300], [250, 300], [250, 400], [300, 400], [300, 500], [350, 450],
    [400, 500], [400, 600], [450, 600], [500, 600], [600, 600], [600, 700], [700, 700], [800, 800], [900, 900]];

  /* ───────── Prix unitaires indicatifs (MAD HT) ───────── */
  const PRIX = {
    betonTab: { des: 'Béton de tablier coulé en place', u: 'm³', pu: 1900 },
    betonPref: { des: 'Béton de poutres préfabriquées', u: 'm³', pu: 2600 },
    betonApp: { des: 'Béton d’appuis (piles, culées)', u: 'm³', pu: 1700 },
    betonFond: { des: 'Béton de fondations', u: 'm³', pu: 1500 },
    betonProp: { des: 'Béton de propreté', u: 'm³', pu: 900 },
    coffSoigne: { des: 'Coffrage soigné (parements vus)', u: 'm²', pu: 320 },
    coffOrd: { des: 'Coffrage ordinaire', u: 'm²', pu: 220 },
    acierHA: { des: 'Aciers HA façonnés posés', u: 'kg', pu: 18 },
    prec: { des: 'Précontrainte (câbles ou torons)', u: 'kg', pu: 75 },
    charpente: { des: 'Charpente métallique fournie, posée, protégée', u: 'kg', pu: 42 },
    profiles: { des: 'Poutrelles laminées fournies, posées', u: 'kg', pu: 30 },
    pieu: { des: 'Pieux forés (hors aciers)', u: 'ml', pu: 3600 },
    fouilles: { des: 'Fouilles en grande masse', u: 'm³', pu: 80 },
    remblaiT: { des: 'Remblai technique contigu', u: 'm³', pu: 180 },
    elasto: { des: 'Appareils d’appui en élastomère fretté', u: 'dm³', pu: 180 },
    joint: { des: 'Joints de chaussée', u: 'ml', pu: 9000 },
    etanch: { des: 'Étanchéité de tablier', u: 'm²', pu: 280 },
    enrobe: { des: 'Couche de roulement en enrobés', u: 'm²', pu: 220 },
    retenue: { des: 'Dispositif de retenue', u: 'ml', pu: 1800 },
    gardeCorps: { des: 'Garde-corps', u: 'ml', pu: 1500 },
    corniche: { des: 'Corniches préfabriquées', u: 'ml', pu: 1600 },
    gargouille: { des: 'Gargouilles et descentes d’eau', u: 'u', pu: 2500 },
    ballast: { des: 'Ballast', u: 'm³', pu: 450 },
    caniveau: { des: 'Caniveaux à câbles', u: 'ml', pu: 900 },
    installation: { des: 'Installation de chantier, études et essais', u: '%', pu: 8 },
    aleas: { des: 'Aléas et imprévus', u: '%', pu: 10 },
  };

  /* ───────── Hypothèses (zone « Hypothèses ») ───────── */
  const CLASSES_BETON = ['C25/30', 'C30/37', 'C35/45', 'C40/50', 'C45/55', 'C50/60'];
  function hypDefaults(usage, type) {
    const rail = usage === 'rail', pre = ['PSIDP', 'VIPP', 'PRAD'].includes(type);
    return {
      betonTab: pre ? 'C40/50' : 'C35/45', betonApp: 'C30/37', betonFond: 'C30/37', betonPieux: 'C30/37',
      acier: 'B500B', precontrainte: 'T15S — Y1860', charpente: 'S355',
      enrobTab: 3, enrobApp: 4, enrobFond: 5,
      gammaB: 25, gammaEnrobes: 24, gammaBallast: 20, gammaRemblai: 20,
      qTrottoir: 0,              // kN/m² ; 0 = valeur du règlement (EC 3,0 ; Fasc. 61 1,5)
      dT: 35, retrait: rail ? 3.0 : 3.0, kExc: 0, majCulees: 25,
      seismeA: 0.10, seismeClasse: 'courant',
      dureeVie: 100, exposition: 'XC4 / XF1',
      notes: '',
    };
  }

  /* ───────── Données par défaut ───────── */
  function defaults(usage) {
    const rail = usage === 'rail';
    return {
      projet: { nom: rail ? 'Pont-rail sur oued' : 'Pont-route sur oued', ouvrage: 'OA 1', moa: '', lieu: '', ref: '', phase: 'Avant-projet', indice: '00', date: '', bet: '', dessine: '', verifie: '', valide: '' },
      usage: rail ? 'rail' : 'route',
      reglement: 'EC',
      classe: 1,
      alpha: 1.33,
      profil: { roulable: 8.0, trottoirG: 1.25, trottoirD: 1.25, nbVoiesFer: 2, entraxe: 4.5, demiLarg: 2.75, largeurForcee: 0 },
      tablier: { type: rail ? 'PRP' : 'VIPP', h: 0, continu: null, dalleContinuite: true },
      travees: rail ? [19.4] : [30, 40, 40, 30],
      biais: 100,
      piles: { type: 'colonnes', hauteurs: rail ? [] : [7.5, 7.5, 7.5] },
      culees: { type: 'enterree', hauteurs: rail ? [5.5, 5.5] : [7.5, 7.5], dalleTransition: !rail },
      fond: { piles: 'superficielle', culees: rail ? 'pieux' : 'superficielle', sigma: 0.25, diam: 1.0, long: 15, qadm: 3.0 },
      equip: { retenue: rail ? 'GC' : 'BN4', corniches: true, etancheite: true, revetement: 0.06, gargouilles: !rail },
      prix: Object.fromEntries(Object.keys(PRIX).map((k) => [k, PRIX[k].pu])),
      devise: 'MAD',
      hyp: hypDefaults(rail ? 'rail' : 'route', rail ? 'PRP' : 'VIPP'),
    };
  }

  /* ───────── Normalisation des saisies ───────── */
  /* nota du plan d'ensemble, modifiable par l'utilisateur (une ligne par point) */
  const NOTA_DEF = 'Les cotes sont exprimées en mètres et les niveaux en m NGM, sauf indication contraire.\nLe présent plan est à lire avec la note de calcul et les plans de détail.\nAucune cote ne doit être mesurée sur le plan.';
  function normalize(src) {
    const S = JSON.parse(JSON.stringify(src || {}));
    const D = defaults(S.usage);
    const out = Object.assign({}, D, S);
    ['projet', 'profil', 'tablier', 'piles', 'culees', 'fond', 'equip'].forEach((k) => { out[k] = Object.assign({}, D[k], S[k] || {}); });
    out.prix = Object.assign({}, D.prix, S.prix || {});
    const HD = hypDefaults(out.usage, (S.tablier || {}).type);
    const h = out.hyp = Object.assign({}, HD, S.hyp || {});
    ['betonTab', 'betonApp', 'betonFond', 'betonPieux'].forEach((k) => { if (!CLASSES_BETON.includes(h[k])) h[k] = HD[k]; });
    const nb = (k, a, b) => { h[k] = clamp(num(h[k], HD[k]), a, b); };
    nb('enrobTab', 1, 10); nb('enrobApp', 1, 10); nb('enrobFond', 1, 10);
    nb('gammaB', 20, 30); nb('gammaEnrobes', 18, 26); nb('gammaBallast', 15, 25); nb('gammaRemblai', 15, 24);
    nb('qTrottoir', 0, 10); nb('dT', 0, 80); nb('retrait', 0, 10); nb('kExc', 0, 3); nb('majCulees', 0, 100);
    nb('seismeA', 0, 1); nb('dureeVie', 10, 150);
    if (!['strategique', 'important', 'courant'].includes(h.seismeClasse)) h.seismeClasse = 'courant';
    ['acier', 'precontrainte', 'charpente', 'exposition', 'notes'].forEach((k) => { h[k] = String(h[k] == null ? HD[k] : h[k]).slice(0, k === 'notes' ? 4000 : 60); });
    Object.keys(out.prix).forEach((k) => { out.prix[k] = Math.max(0, num(out.prix[k], D.prix[k])); });
    out.nota = typeof S.nota === 'string' ? S.nota.slice(0, 2000)
      : NOTA_DEF + '\nBéton : tablier ' + h.betonTab + ', appuis ' + h.betonApp + ', fondations ' + h.betonFond + '.\nToute paroi en contact avec le sol est à badigeonner.\nLes arêtes vues seront chanfreinées à 2 cm × 2 cm.';
    { const c = S.cartouche || {}; out.cartouche = { orient: c.orient === 'h' ? 'h' : 'v', img: typeof c.img === 'string' && /^data:image\/(svg\+xml|png|jpe?g|webp);base64,/.test(c.img) && c.img.length < 3e6 ? c.img : '', nom: typeof c.nom === 'string' ? c.nom.slice(0, 120) : '' }; }
    out.usage = out.usage === 'rail' ? 'rail' : 'route';
    out.reglement = out.reglement === 'F61' ? 'F61' : 'EC';
    { const fo = {}, src = out.ferrOver && typeof out.ferrOver === 'object' ? out.ferrOver : {};   // aciers modifiés par l'utilisateur (Ø, espacement) par planche de ferraillage
      ['dalle', 'poutre', 'hourdis', 'entretoise', 'dt', 'mr', 'piles', 'culees', 'pieux', 'corn', 'tete'].forEach((k) => { const m = src[k]; if (!m || typeof m !== 'object') return; const q = {};
        Object.keys(m).slice(0, 200).forEach((id) => { const o = m[id] || {}, d = [6, 8, 10, 12, 14, 16, 20, 25, 32, 40].includes(+o.d) ? +o.d : 0, e = +o.esp > 0.04 && +o.esp <= 2 ? Math.round(+o.esp * 1000) / 1000 : 0; const nn = +o.n >= 1 && +o.n <= 5000 ? Math.round(+o.n) : 0; if (d || e || nn) q[String(id).slice(0, 8)] = Object.assign({}, d ? { d } : {}, e ? { esp: e } : {}, nn ? { n: nn } : {}); });
        if (Object.keys(q).length) fo[k] = q; });
      out.ferrOver = fo; }
    { const f = out.ferrPar; out.ferrPar = f && typeof f === 'object' && +f.c >= 0.02 && +f.c <= 0.10 ? { c: Math.round(+f.c * 1000) / 1000, cf: +f.cf >= 0.02 && +f.cf <= 0.12 ? Math.round(+f.cf * 1000) / 1000 : 0.05, recouv: [30, 40, 45, 50, 60].includes(+f.recouv) ? +f.recouv : 50 } : null; }   // enrobages et recouvrement fixés par l'ingénieur
    { const fa = {}, src = out.ferrAdd && typeof out.ferrAdd === 'object' ? out.ferrAdd : {}, DI = [6, 8, 10, 12, 14, 16, 20, 25, 32, 40];   // repères ajoutés par l'utilisateur
      ['dalle', 'poutre', 'hourdis', 'entretoise', 'dt', 'mr', 'piles', 'culees', 'pieux', 'corn', 'tete'].forEach((k) => { const L = Array.isArray(src[k]) ? src[k] : []; const q = [];
        L.slice(0, 60).forEach((x) => { if (!x || typeof x !== 'object') return; const d = DI.includes(+x.d) ? +x.d : 0, Lb = +x.L; if (!d || !(Lb > 0 && Lb <= 60)) return;
          q.push({ grp: String(x.grp || 'ARMATURES COMPLÉMENTAIRES').slice(0, 40), role: String(x.role || 'Repère ajouté').slice(0, 80), forme: ['droite', 'L', 'U', 'cadre'].includes(x.forme) ? x.forme : 'droite', d, L: Math.round(Lb * 1000) / 1000,
            b: +x.b > 0 && +x.b <= 10 ? Math.round(+x.b * 1000) / 1000 : 0, n: +x.n > 0 ? Math.min(100000, Math.round(+x.n)) : 0, esp: +x.esp > 0.04 && +x.esp <= 2 ? Math.round(+x.esp * 1000) / 1000 : 0,
            rep: +x.rep > 0 && +x.rep <= 2000 ? Math.round(+x.rep * 1000) / 1000 : 0, mult: +x.mult >= 1 ? Math.min(1000, Math.round(+x.mult)) : 1 }); });
        if (q.length) fa[k] = q; });
      out.ferrAdd = fa; }
    out.normeBA = out.normeBA === 'BAEL' || out.normeBA === 'EC2' ? out.normeBA : (out.reglement === 'F61' ? 'BAEL' : 'EC2');   // mandrins, crochets des plans de ferraillage
    out.classe = clamp(Math.round(num(out.classe, 1)), 1, 3);
    out.alpha = clamp(num(out.alpha, 1.33), 0.75, 1.46);
    if (!TYPES[out.tablier.type]) out.tablier.type = D.tablier.type;
    const T = TYPES[out.tablier.type];
    out.tablier.h = Math.max(0, num(out.tablier.h, 0));
    if (out.tablier.continu === null || out.tablier.continu === undefined) out.tablier.continu = T.contDef;
    out.tablier.continu = !!out.tablier.continu && T.cont;
    if (!T.iso) out.tablier.continu = true;
    out.tablier.dalleContinuite = out.tablier.dalleContinuite !== false;
    { // modules : piles portant un joint de chaussée intermédiaire (tablier tronçonné)
      const nT = (out.travees || []).length, m = Array.isArray(out.tablier.modules) ? out.tablier.modules : [];
      out.tablier.modules = Array.from(new Set(m.map((v) => Math.round(+v)).filter((v) => v >= 1 && v < nT))).sort((a, b) => a - b);
      // ouvrage hybride : type de tablier propre à certains modules { indice du module : type }
      const hy = out.tablier.hyb && typeof out.tablier.hyb === 'object' ? out.tablier.hyb : {};
      out.tablier.hyb = {}; Object.keys(hy).forEach((k) => { const v = typeof hy[k] === 'string' ? hy[k] : hy[k] && hy[k].type; if (TYPES[v] && +k <= out.tablier.modules.length) out.tablier.hyb[+k] = v; });
    }
    out.tablier.jumeaux = !!out.tablier.jumeaux;
    out.tablier.dab = out.tablier.dab > 0 ? clamp(num(out.tablier.dab, 0.6), 0.3, 2) : undefined;
    out.tablier.hp = out.tablier.hp > 0 ? clamp(num(out.tablier.hp, 0), 0.5, 5) : undefined;
    out.tablier.joint = clamp(num(out.tablier.joint, 0.02), 0.01, 2);
    { const P0 = out.tablier.p && typeof out.tablier.p === 'object' ? out.tablier.p : {}, P1 = {};   // cotes de la poutre / hourdis / prédalles imposées par l'utilisateur (vide : valeur du modèle)
      Object.keys(PKEYS).forEach((k) => { const v = num(P0[k], 0); if (v > 0) P1[k] = clamp(v, PKEYS[k][0], PKEYS[k][1]); }); out.tablier.p = P1; }
    out.tablier.pos = Array.isArray(out.tablier.pos) ? out.tablier.pos.map((v) => num(v, NaN)).filter(Number.isFinite).slice(0, 40).sort((a, b) => a - b) : null;
    if (out.tablier.pos && out.tablier.pos.length < 2) out.tablier.pos = null;
    let tr = (Array.isArray(out.travees) ? out.travees : String(out.travees).split(/[;\s]+/)).map((v) => num(v, NaN)).filter((v) => Number.isFinite(v));
    if (!tr.length) tr = D.travees.slice();
    out.travees = tr.slice(0, 12).map((v) => clamp(rnd(v, 2), 3, 150));
    const np = out.travees.length - 1;
    const hp = (Array.isArray(out.piles.hauteurs) ? out.piles.hauteurs : []).map((v) => clamp(num(v, 6), 1, 60));
    while (hp.length < np) hp.push(hp.length ? hp[hp.length - 1] : 6);
    out.piles.hauteurs = hp.slice(0, np);
    if (!PILES[out.piles.type]) out.piles.type = 'voile';
    if (!CULEES[out.culees.type]) out.culees.type = 'enterree';
    if (out.culees.type === 'remblayee') out.culees.retours = out.culees.retours === 'suspendus' ? 'suspendus' : 'U';
    else out.culees.retours = ['AR', 'AV', 'suspendus', 'aucun'].includes(out.culees.retours) ? out.culees.retours : 'AR';
    out.culees.gg = out.culees.gg !== false;
    out.culees.chev = out.culees.chev === 'C' ? 'C' : 'L';
    out.culees.section = ['carre', 'rect'].includes(out.culees.section) ? out.culees.section : 'circ';
    const hc = (Array.isArray(out.culees.hauteurs) ? out.culees.hauteurs : []).map((v) => clamp(num(v, 3.5), 0.5, 15));
    while (hc.length < 2) hc.push(hc.length ? hc[0] : 3.5);
    out.culees.hauteurs = hc.slice(0, 2);
    out.culees.dalleTransition = !!out.culees.dalleTransition;
    // dimensions imposées par l'utilisateur (0 ou vide : valeur automatique)
    const dims = (o, keys, max) => { const d = {}; keys.forEach((k) => { const v = num(o && o[k], 0); if (v > 0) d[k] = Math.min(v, max[k] || 30); }); return d; };
    out.piles.dim = dims(out.piles.dim, ['e', 'e1', 'Lv', 'nl', 'fruit', 'D', 'bc', 'sp', 'cp', 'n', 'hch', 'bch', 'Lch', 'a', 'bf', 'h2', 'rh', 'rl', 'rain'], { rh: 1, rl: 5, rain: 3, n: 12, D: 4, bc: 6, sp: 10, cp: 40, e: 5, e1: 5, a: 6, hch: 5, bch: 8, Lch: 40, Lv: 40, h2: 5, nl: 3, fruit: 25 });
    out.piles.bout = ['droit', 'arrondi', 'pointu'].includes(out.piles.bout) ? out.piles.bout : 'droit';
    out.piles.grp = [1, 2, 3].includes(+out.piles.grp) ? +out.piles.grp : 1;
    out.piles.face = ['A', 'B', 'C'].includes(out.piles.face) ? out.piles.face : (out.piles.dim.fruit > 0 ? 'B' : 'A');
    out.piles.sect = ['plane', 'arete', 'creuse'].includes(out.piles.sect) ? out.piles.sect : 'plane';
    out.piles.col = ['circ', 'carre', 'rect', 'octo', 'ellip'].includes(out.piles.col) ? out.piles.col : 'circ';
    out.piles.paires = !!out.piles.paires;
    out.piles.vform = out.piles.vform === 'Y' ? 'Y' : 'V';
    const CK = ['egg', 'D', 'bc', 'n', 'hs', 'bs', 'Lmr', 'em', 'ef', 'a1', 'pat', 'gb', 'h2r', 'Ldt', 'tal', 'nez'], CM = { tal: 1.5, nez: 0.6, D: 4, bc: 4, n: 24, hs: 5, bs: 6, Lmr: 15, ef: 4, egg: 1.5, em: 2, a1: 3, pat: 6, gb: 8, h2r: 5, Ldt: 8 };
    out.culees.dim = dims(out.culees.dim, CK, CM);
    const posA = (a) => (Array.isArray(a) ? a.map((v) => num(v, NaN)).filter(Number.isFinite).slice(0, 30) : null);
    out.culees.pos = posA(out.culees.pos); out.culees.pieuxPos = posA(out.culees.pieuxPos);
    const FK = ['B', 'L', 'e', 'nr', 'm', 's', 'Lx', 'Ly'], FM = { B: 40, L: 60, e: 5, nr: 8, m: 20, s: 10, Lx: 40, Ly: 60 };
    out.piles.fdim = dims(out.piles.fdim, FK, FM); out.culees.fdim = dims(out.culees.fdim, FK, FM);
    out.culees.par = Array.isArray(out.culees.par) ? out.culees.par.slice(0, 2).map((p) => (p && typeof p === 'object' ? {
      fond: ['superficielle', 'pieux'].includes(p.fond) ? p.fond : undefined, dim: dims(p.dim, CK, CM), fdim: dims(p.fdim, FK, FM),
      section: ['circ', 'carre', 'rect'].includes(p.section) ? p.section : undefined, pos: posA(p.pos) || undefined, pieuxPos: posA(p.pieuxPos) || undefined,
      retours: typeof p.retours === 'string' ? p.retours : undefined, nervure: typeof p.nervure === 'boolean' ? p.nervure : undefined,
    } : null)) : null;
    if (out.culees.par) out.culees.par.forEach((p) => { if (p) Object.keys(p).forEach((k) => p[k] === undefined && delete p[k]); });
    [out.piles.dim, out.culees.dim, out.piles.fdim, out.culees.fdim].forEach((d) => ['n', 'nr', 'm', 'nl'].forEach((k) => { if (d[k]) d[k] = Math.max(1, Math.round(d[k])); }));
    const p = out.profil;
    p.roulable = clamp(num(p.roulable, 8), 3, 30);
    p.trottoirG = clamp(num(p.trottoirG, 1.25), 0, 5);
    p.trottoirD = clamp(num(p.trottoirD, 1.25), 0, 5);
    p.nbVoiesFer = clamp(Math.round(num(p.nbVoiesFer, 2)), 1, 4);
    p.entraxe = clamp(num(p.entraxe, 4.5), 3.5, 6);
    p.demiLarg = clamp(num(p.demiLarg, 2.75), 2.5, 6);
    p.largeurForcee = Math.max(0, num(p.largeurForcee, 0));
    out.biais = clamp(num(out.biais, 100), 40, 100);
    const f = out.fond;
    f.piles = f.piles === 'pieux' ? 'pieux' : 'superficielle';
    f.culees = f.culees === 'pieux' ? 'pieux' : 'superficielle';
    f.sigma = clamp(num(f.sigma, 0.3), 0.05, 2);
    f.diam = [0.6, 0.8, 1.0, 1.2, 1.5].includes(+f.diam) ? +f.diam : 1.0;
    f.long = clamp(num(f.long, 15), 4, 60);
    f.qadm = clamp(num(f.qadm, 3), 0.3, 20);
    const e = out.equip;
    if (!['BN4', 'GBA', 'GC'].includes(e.retenue)) e.retenue = 'BN4';
    e.revetement = clamp(num(e.revetement, 0.06), 0, 0.2);
    e.corniches = !!e.corniches; e.etancheite = !!e.etancheite; e.gargouilles = !!e.gargouilles;
    out.trace = normTrace(S.trace);
    if (S.geo && Array.isArray(S.geo.sondages)) out.geo = S.geo; else delete out.geo;
    return out;
  }

  /* ───────── Tracé simple : TP (droite ou arc), PL (pente + raccordement parabolique), PT (dévers), TN, obstacle ───────── */
  const TRACE_DEF = {
    actif: false, pk0: 0, X0: 0, Y0: 0, G0: 100, R: 0, versG: '', versD: '',
    z0: 100, p1: 0, pkS: 0, p2: 0, Rv: 0, typeDevers: 'toit', devers: 2.5,
    tnTxt: '', couv: 1.0,
    obstacle: { type: 'aucun', nom: '', zFond: 0, phe: 0, aff: 0, revanche: 1.0, pk: 0, zVoie: 0, gabarit: 0, gis: 0 },
  };
  /* « PK;Z PK;Z … » (ou une paire « PK Z » par ligne) → [[pk, z], …] triés */
  function parsePts(txt) {
    const T = String(txt || ''), out = [];
    const nb = (v) => +String(v).replace(',', '.');
    if (/;/.test(T)) { const re = /(-?\d+(?:[.,]\d+)?)\s*;\s*(-?\d+(?:[.,]\d+)?)/g; let m; while ((m = re.exec(T))) out.push([nb(m[1]), nb(m[2])]); }
    else { const v = (T.match(/-?\d+(?:\.\d+)?/g) || []).map(Number); for (let k = 0; k + 1 < v.length; k += 2) out.push([v[k], v[k + 1]]); }
    return out.filter((a) => a.every(Number.isFinite)).sort((a, b) => a[0] - b[0]);
  }
  function normTrace(t) {
    t = t || {};
    const o = Object.assign({}, TRACE_DEF, t);
    o.obstacle = Object.assign({}, TRACE_DEF.obstacle, t.obstacle || {});
    o.actif = !!o.actif;
    ['pk0', 'X0', 'Y0', 'G0', 'R', 'z0', 'p1', 'pkS', 'p2', 'Rv', 'devers', 'couv'].forEach((k) => { o[k] = num(o[k], TRACE_DEF[k]); });
    o.G0 = ((o.G0 % 400) + 400) % 400; o.Rv = Math.max(0, o.Rv); o.devers = clamp(o.devers, 0, 8); o.couv = clamp(o.couv, 0, 5);
    if (Math.abs(o.R) > 0 && Math.abs(o.R) < 20) o.R = Math.sign(o.R) * 20;
    o.typeDevers = o.typeDevers === 'unique' ? 'unique' : 'toit';
    o.tnTxt = String(o.tnTxt || '').slice(0, 2000);
    o.tn = parsePts(o.tnTxt);
    o.versG = String(o.versG || '').slice(0, 40); o.versD = String(o.versD || '').slice(0, 40);
    const b = o.obstacle;
    b.type = ['oued', 'voie', 'route'].includes(b.type) ? b.type : 'aucun';
    b.nom = String(b.nom || '').slice(0, 60);
    ['zFond', 'phe', 'aff', 'revanche', 'pk', 'zVoie', 'gabarit', 'gis'].forEach((k) => { b[k] = num(b[k], TRACE_DEF.obstacle[k]); });
    b.aff = clamp(b.aff, 0, 20); b.revanche = clamp(b.revanche, 0, 5); b.gabarit = clamp(b.gabarit, 0, 12);
    return o;
  }
  /* ligne rouge (profil en long projet) au PK pk */
  function lrAt(t, pk) {
    const p1 = t.p1 / 100, p2 = t.p2 / 100;
    if (!(t.Rv > 0) || Math.abs(p2 - p1) < 1e-9) return t.z0 + p1 * (pk - t.pk0);
    const zS = t.z0 + p1 * (t.pkS - t.pk0), T = t.Rv * Math.abs(p2 - p1) / 2;
    if (pk <= t.pkS - T) return zS + p1 * (pk - t.pkS);
    if (pk >= t.pkS + T) return zS + p2 * (pk - t.pkS);
    const d = pk - (t.pkS - T);
    return zS + p1 * (pk - t.pkS) + Math.sign(p2 - p1) * d * d / (2 * t.Rv);
  }
  const penteAt = (t, pk) => (lrAt(t, pk + 0.5) - lrAt(t, pk - 0.5)) * 100;
  /* axe en plan : X (est), Y (nord), gisement G (grades) au PK pk */
  function xyAt(t, pk) {
    const s = pk - t.pk0, th = t.G0 * Math.PI / 200;
    if (!t.R) return { X: t.X0 + s * Math.sin(th), Y: t.Y0 + s * Math.cos(th), G: t.G0 };
    const ph = s / t.R;
    return { X: t.X0 + t.R * (Math.cos(th) - Math.cos(th + ph)), Y: t.Y0 + t.R * (Math.sin(th + ph) - Math.sin(th)), G: (((th + ph) * 200 / Math.PI) % 400 + 400) % 400 };
  }
  function tnAt(t, pk) {
    const P = t.tn; if (!P.length) return null;
    if (pk <= P[0][0]) return P[0][1];
    for (let i = 1; i < P.length; i++) if (pk <= P[i][0]) { const a = P[i - 1], b = P[i]; return a[1] + (b[1] - a[1]) * (pk - a[0]) / Math.max(1e-9, b[0] - a[0]); }
    return P[P.length - 1][1];
  }
  /* hauteurs d'appui, cotes et contrôles issus du tracé (h : hauteur du tablier, W : largeur) */
  function traceCompute(S, h, xs, W, warn) {
    const t = S.trace, ob = t.obstacle, n = xs.length - 1, rev = S.equip.revetement;
    const rail = S.usage === 'rail', ep = rail ? 0.60 + 0.25 : rev;          // pont-rail : ballast + traverse sous le rail (LR = niveau du rail)
    const drop = t.devers / 100 * W / 2;                                    // abaissement de la rive basse
    const zTop = (pk) => lrAt(t, pk) - ep;
    const sup = [];
    for (let j = 0; j <= n; j++) {
      const isC = j === 0 || j === n, pk = t.pk0 + xs[j], LR = lrAt(t, pk);
      const zInt = zTop(pk) - h, zSeat = zInt - 0.30, TN = tnAt(t, pk);
      let zFondTop = null, H = null, limAff = false;
      if (TN != null) {
        zFondTop = TN - t.couv;
        if (ob.type === 'oued' && ob.aff > 0 && ob.zFond && !isC) { const za = ob.zFond - ob.aff; if (za < zFondTop) { zFondTop = za; limAff = true; } }
        H = rnd(zSeat - zFondTop, 2);
      }
      sup.push(Object.assign({ j, id: isC ? 'C' + j : 'P' + j, kind: isC ? 'culee' : 'pile', pk, LR, zTop: zTop(pk), zInt, zSeat, TN, zFondTop, H, limAff, pente: penteAt(t, pk) }, xyAt(t, pk)));
    }
    const checks = [];
    let biais = null;
    if (ob.type !== 'aucun' && ob.gis > 0) {
      const pkO = ob.pk > 0 ? ob.pk : t.pk0 + xs[n] / 2, Ga = xyAt(t, pkO).G;
      let d = Math.abs(Ga - ob.gis) % 200; if (d > 100) d = 200 - d;
      biais = rnd(d, 1);
    }
    let zIntMin = Infinity, pkMin = t.pk0;
    for (let k = 0; k <= 200; k++) { const pk = t.pk0 + xs[n] * k / 200, z = zTop(pk) - h - drop; if (z < zIntMin) { zIntMin = z; pkMin = pk; } }
    if (ob.type === 'oued' && ob.phe) {
      const r = zIntMin - ob.phe;
      checks.push({ lab: 'Revanche sous intrados / PHE', val: r, lim: ob.revanche, ok: r >= ob.revanche - 1e-6, txt: 'intrados mini ' + fr(zIntMin, 2) + ' (PK ' + fr(pkMin, 2) + ') − PHE ' + fr(ob.phe, 2) });
    }
    if ((ob.type === 'voie' || ob.type === 'route') && ob.zVoie && ob.pk) {
      const z = zTop(ob.pk) - h - drop, g = z - ob.zVoie;
      checks.push({ lab: 'Gabarit au droit de ' + (ob.nom || (ob.type === 'voie' ? 'la voie' : 'la route')), val: g, lim: ob.gabarit, ok: !(ob.gabarit > 0) || g >= ob.gabarit - 1e-6, txt: 'intrados ' + fr(z, 2) + ' − ' + (ob.type === 'voie' ? 'rail ' : 'chaussée ') + fr(ob.zVoie, 2) });
      const inPile = sup.some((s) => s.kind === 'pile' && Math.abs(s.pk - ob.pk) < 2.5);
      if (inPile) warn.push('Tracé : une pile est implantée à moins de 2,5 m de l’axe de ' + (ob.nom || 'l’obstacle') + ' (PK ' + fr(ob.pk, 2) + ').');
    }
    checks.forEach((c) => { if (!c.ok) warn.push('Tracé : ' + c.lab.toLowerCase() + ' = ' + fr(c.val, 2) + ' m < ' + fr(c.lim, 2) + ' m requis.'); });
    sup.forEach((s) => {
      if (s.H != null && s.kind === 'pile' && s.H < 1) warn.push('Tracé : ' + s.id + ' — hauteur disponible ' + fr(s.H, 2) + ' m trop faible (intrados trop bas par rapport au TN).');
      if (s.H != null && s.kind === 'culee' && s.H < 0.5) warn.push('Tracé : ' + s.id + ' — hauteur disponible ' + fr(s.H, 2) + ' m trop faible.');
    });
    const prof = [];
    const a = t.pk0 - 15, b = t.pk0 + xs[n] + 15;
    for (let k = 0; k <= 120; k++) { const pk = a + (b - a) * k / 120; prof.push({ pk, LR: lrAt(t, pk), TN: tnAt(t, pk) }); }
    return { actif: true, sup, checks, biais, prof, zIntMin, pkMin, ep, drop, hasTN: t.tn.length > 0, coords: !!(t.X0 || t.Y0) };
  }

  /* Statut d'un type de tablier vis-à-vis des portées : ok / limite / hors domaine */
  function typeStatus(key, travees, usage) {
    const T = TYPES[key], [a, b] = T.dom[usage === 'rail' ? 'rail' : 'route'];
    const Lmax = Math.max.apply(null, travees);
    if (Lmax >= a && Lmax <= b) return { k: 'ok', txt: a + '–' + b + ' m' };
    if (Lmax >= a * 0.85 && Lmax <= b * 1.12) return { k: 'lim', txt: 'limite (' + a + '–' + b + ' m)' };
    return { k: 'hors', txt: 'hors domaine (' + a + '–' + b + ' m)' };
  }

  /* ───────── Polygone : aire et périmètre hors face supérieure ───────── */
  function area(pts) {
    let a = 0;
    for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; }
    return Math.abs(a) / 2;
  }
  /* longueur des arêtes non situées à y = yTop (coffrage par mètre linéaire) */
  function coffLen(pts, yTop) {
    let l = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      if (Math.abs(p[1] - yTop) < 1e-6 && Math.abs(q[1] - yTop) < 1e-6) continue;
      l += Math.hypot(q[0] - p[0], q[1] - p[1]);
    }
    return l;
  }

  /* ───────── Largeur et profil en travers ───────── */
  function profilEnTravers(S) {
    const p = S.profil, rail = S.usage === 'rail';
    if (rail) {
      const W = p.largeurForcee || rnd((p.nbVoiesFer - 1) * p.entraxe + 2 * p.demiLarg, 2);
      const axes = []; for (let i = 0; i < p.nbVoiesFer; i++) axes.push(-(p.nbVoiesFer - 1) * p.entraxe / 2 + i * p.entraxe);
      return { W, roulable: 0, trottoirs: 0, voiesFer: p.nbVoiesFer, axesVoies: axes };
    }
    const W0 = p.trottoirG + p.roulable + p.trottoirD;
    const W = p.largeurForcee || rnd(W0, 2);
    return { W, roulable: p.roulable, trottoirs: p.trottoirG + p.trottoirD, voiesFer: 0, axesVoies: [] };
  }

  /* ───────── Hauteur de tablier (prédimensionnement) ───────── */
  function predimH(S, T) {
    const u = S.usage, tr = S.travees, n = tr.length, lam = T.lam[u];
    const cont = S.tablier.continu && n > 1;
    let h, regle;
    if (cont) {
      const Lint = n > 2 ? Math.max.apply(null, tr.slice(1, -1)) : 0;
      const Lriv = Math.max(tr[0], tr[n - 1]);
      const hi = Lint / lam.cont, hr = Lriv / (lam.cont * 0.85);
      h = Math.max(hi, hr);
      regle = hr >= hi ? 'travée de rive ' + frn(Lriv) + ' m / (' + lam.cont + ' × 0,85)' : 'travée centrale ' + frn(Lint) + ' m / ' + lam.cont;
    } else {
      const L = Math.max.apply(null, tr);
      h = L / lam.iso;
      regle = 'portée ' + frn(L) + ' m / ' + lam.iso;
    }
    if (T.famille === 'mixte') {
      const hs = u === 'rail' ? 0.35 : 0.28;
      h = r05(h) + hs;
      regle += ' (poutre) + hourdis ' + fr(hs, 2) + ' m';
    }
    const hc = r05(h);
    if (T.hmin[u] > hc + 1e-9) regle += ' = ' + fr(hc, 2) + ' m → minimum constructif ' + fr(T.hmin[u], 2) + ' m';
    h = rnd(Math.max(T.hmin[u], hc), 2);
    return { h, regle, cont };
  }

  /* ───────── Coupe transversale du tablier ───────── */
  function section(S, T, PT, h0) {
    const rail = S.usage === 'rail', u = S.usage, W = PT.W;
    const polys = [], info = {};
    let h = h0;
    const add = (pts, mat, role) => polys.push({ pts, mat, role });
    let Abet = 0, Aprefa = 0, coff = 0, coffPrefa = 0, kgCharp = 0, kgProf = 0, bear = [], nbPoutres = 0, entraxe = 0;
    if (T.famille === 'dalle') {
      const PO = S.tablier.p || {};   // cotes saisies (encorbellements, appareils) — vides : modèle
      const lc = PO.lc > 0 ? Math.min(PO.lc, W * 0.4) : h >= 0.5 ? clamp(r05(0.15 * W), 0.5, Math.min(2.5, W * 0.25)) : 0;
      const et = PO.et > 0 ? PO.et : rail ? 0.25 : 0.20, er = PO.er > 0 ? Math.min(PO.er, h) : clamp(r05(0.45 * h + 0.02), et + 0.10, h);
      const Bn = W - 2 * lc, dn = lc > 0 ? (PO.dn >= 0 && PO.dn != null && PO.dn !== '' ? Math.min(+PO.dn, (h - er)) : r05(0.25 * (h - er) + 0.02)) : 0;   // fruit des flancs de la nervure (≈ 1/4)
      const pts = lc > 0
        ? [[-W / 2, 0], [W / 2, 0], [W / 2, -et], [Bn / 2, -er], [Bn / 2 - dn, -h], [-Bn / 2 + dn, -h], [-Bn / 2, -er], [-W / 2, -et]]   // flancs de nervure inclinés, intrados horizontal
        : [[-W / 2, 0], [W / 2, 0], [W / 2, -h], [-W / 2, -h]];
      add(pts, 'beton', 'dalle');
      Abet = area(pts); coff = coffLen(pts, 0);
      Object.assign(info, { lc, et, er, Bn, dn });
      const nb = PO.nap > 0 ? Math.max(1, Math.round(PO.nap)) : Math.max(2, Math.ceil((Bn - 1.0) / 3.0) + 1), sp = PO.eap > 0 ? PO.eap : nb > 1 ? (Bn - 1.0) / (nb - 1) : 0;
      for (let i = 0; i < nb; i++) bear.push(-(nb - 1) * sp / 2 + i * sp);
      Object.assign(info, { nap: nb, eap: sp });
    } else if (T.famille === 'prp') {
      const s = rail ? 0.60 : 0.70;
      const target = h - 0.15;
      let prof = HEB.find((p) => p[0] >= target - 1e-6);
      if (!prof) { prof = HEB[HEB.length - 1]; info.profilMax = true; }
      h = Math.max(h, r05(prof[0] + 0.10));
      const n = Math.max(2, Math.floor((W - 0.7) / s) + 1), sp = (W - 0.7) / (n - 1);
      const As = prof[1] / RHO_S;
      const pts = [[-W / 2, 0], [W / 2, 0], [W / 2, -h], [-W / 2, -h]];
      add(pts, 'beton', 'dalle');
      const hp = prof[0], bf = prof[2], tf = 0.019 + (hp - 0.3) * 0.024, tw = 0.011 + (hp - 0.3) * 0.011;
      for (let i = 0; i < n; i++) {
        const x = -(W - 0.7) / 2 + i * sp, yb = -h, yt = -h + hp;
        add([[x - bf / 2, yb], [x + bf / 2, yb], [x + bf / 2, yb + tf], [x + tw / 2, yb + tf], [x + tw / 2, yt - tf], [x + bf / 2, yt - tf],
          [x + bf / 2, yt], [x - bf / 2, yt], [x - bf / 2, yt - tf], [x - tw / 2, yt - tf], [x - tw / 2, yb + tf], [x - bf / 2, yb + tf]], 'acier', 'profile');
      }
      Abet = W * h - n * As; coff = W + 2 * h; kgProf = n * prof[1];
      Object.assign(info, { profil: 'HEB ' + Math.round(prof[0] * 1000), nbProfils: n, espacement: rnd(sp, 3), Bn: W });
      const nb = Math.max(2, Math.ceil((W - 1.0) / 3.0) + 1), spb = (W - 1.0) / (nb - 1);
      for (let i = 0; i < nb; i++) bear.push(-(W - 1.0) / 2 + i * spb);
    } else if (T.famille === 'poutres') {
      /* familles de poutres des plans KLE :
         VIPP (PRO2334) : table 1,50 (bords .12, sous-face + goussets jusqu'à .29), âme .23 (travée), talon .80 × .21 + gousset .35, hourdis .24, rive .75, entraxe ≈ 3,00
         PPBA (programme PPBA KLE) : table 1,20 (.12 / .17), âme .40, talon .65 × .40 + gousset .10, hourdis .20, rive .60, entraxe ≈ 2,20
         PRAD : poutre en I compacte */
      const ty = S.tablier.type, vipp = ty === 'VIPP', ppba = ty === 'PPBA';
      const K = vipp ? { eh: rail ? 0.25 : 0.24, rive: 0.75, ent: 3.0, b0: 0.23, bt: rail ? 0.90 : 0.80, ht: 0.21, gs: 0.35, tab: 1.50, etab: 0.12, gtab: 0.17 }
        : ppba ? { eh: 0.20, rive: 0.60, ent: 2.20, b0: 0.40, bt: 0.65, ht: 0.40, gs: 0.10, tab: 1.20, etab: 0.12, gtab: 0.05 }
          : { eh: rail ? 0.25 : 0.22, rive: 0.40, ent: 1.40, b0: 0.22, bt: 0.70, ht: 0.20, gs: 0.10, tab: 1.20, etab: 0.10, gtab: 0.06 };
      const PO = S.tablier.p || {};
      ['eh', 'rive', 'ent', 'b0', 'bt', 'ht', 'gs', 'tab', 'etab', 'gtab'].forEach((k) => { if (PO[k] > 0) K[k] = PO[k]; });
      if (PO.gtab === 0) K.gtab = 0;
      const eh = K.eh, rive = K.rive, kle = vipp || ppba;
      let posP = Array.isArray(S.tablier.pos) && S.tablier.pos.length >= 2 && !(PO.n > 0 || PO.ent > 0 || PO.rive > 0) ? S.tablier.pos : null;   // axes des poutres imposés (plans)
      if (!posP && S.tablier.jumeaux && kle) {        // tabliers jumelés : poutres réparties dans chaque demi-tablier
        const j = S.tablier.joint, Wh = (W - j) / 2, nh = PO.n > 0 ? Math.round(PO.n) : Math.max(2, Math.round((Wh - 2 * rive) / K.ent) + 1), bh = (Wh - 2 * rive) / (nh - 1);
        posP = []; for (let i = 0; i < nh; i++) posP.push(-W / 2 + rive + i * bh); for (let i = nh - 1; i >= 0; i--) posP.push(W / 2 - rive - i * bh);
      }
      const n = posP ? posP.length : PO.n > 0 ? Math.round(PO.n) : kle ? Math.max(2, Math.round((W - 2 * rive) / K.ent) + 1) : Math.max(3, Math.ceil(W / 1.4));
      const b = posP ? (posP[n - 1] - posP[0]) / (n - 1) : kle ? (W - 2 * rive) / (n - 1) : W / n, x0 = posP ? posP[0] : kle ? -W / 2 + rive : -W / 2 + b / 2, hb = h - eh;
      const xP = (i) => (posP ? posP[i] : x0 + b * i);
      const b0 = K.b0, bt = K.bt, ht = K.ht, gs = K.gs;
      const btab = kle ? Math.min(K.tab, b - 0.30) : Math.min(b - 0.05, K.tab), etab = K.etab, gtab = K.gtab;
      const ptsH = [[-W / 2, 0], [W / 2, 0], [W / 2, -eh], [-W / 2, -eh]];
      add(ptsH, 'beton', 'hourdis');
      let Ab = 0, cb = 0;
      for (let i = 0; i < n; i++) {
        const x = xP(i), y0 = -eh, ya = y0 - etab, yb = ya - gtab, y1 = -(h - ht - gs), y2 = -(h - ht), y3 = -h;
        const pts = [[x - btab / 2, y0], [x + btab / 2, y0], [x + btab / 2, ya], [x + b0 / 2, yb], [x + b0 / 2, y1], [x + bt / 2, y2], [x + bt / 2, y3],
          [x - bt / 2, y3], [x - bt / 2, y2], [x - b0 / 2, y1], [x - b0 / 2, yb], [x - btab / 2, ya]];
        add(pts, 'beton', 'poutre');
        Ab += area(pts); cb += coffLen(pts, y0);
        bear.push(x);
      }
      Abet = W * eh; Aprefa = Ab; coff = (W - n * btab) + 2 * eh; coffPrefa = cb;
      nbPoutres = n; entraxe = b;
      Object.assign(info, { eh, hb, b0, bt, ht, gs, btab, etab, gtab, x0, rive, Bn: W - 2 * rive + bt, ent: (() => { const d = []; for (let q = 1; q < n; q++) d.push(xP(q) - xP(q - 1)); d.sort((u, v) => u - v); return d.length ? d[Math.floor(d.length / 2)] : b; })(), n,
        bA: PO.bA || (vipp ? 0.40 : b0), gsA: PO.gsA || (vipp ? 0.246 : gs), TR: PO.TR != null ? PO.TR : (vipp ? 9.30 : 0), ea: PO.ea || 0.60, ee: PO.ee || 0.40,
        jt: PO.jt || 0.10, pre: PO.pre || 0.06, prA: PO.prA || 1.00, prR: PO.prR || 0.06 });
    } else { // mixte
      const hs = rail ? 0.35 : 0.28, te = rail ? 0.30 : 0.25;
      const a = Math.max(2.5, Math.round(0.55 * W * 10) / 10);
      const hp = h - hs;
      const bfs = rail ? 0.8 : 0.6, bfi = rail ? 1.1 : 0.8, tfs = rail ? 0.05 : 0.04, tfi = rail ? 0.07 : 0.06, tw = 0.022;
      const ptsH = [[-W / 2, 0], [W / 2, 0], [W / 2, -te], [a / 2 + bfs / 2, -hs], [-a / 2 - bfs / 2, -hs], [-W / 2, -te]];
      add(ptsH, 'beton', 'hourdis');
      [-a / 2, a / 2].forEach((x) => {
        const yt = -hs, yb = -h;
        add([[x - bfi / 2, yb], [x + bfi / 2, yb], [x + bfi / 2, yb + tfi], [x + tw / 2, yb + tfi], [x + tw / 2, yt - tfs], [x + bfs / 2, yt - tfs],
          [x + bfs / 2, yt], [x - bfs / 2, yt], [x - bfs / 2, yt - tfs], [x - tw / 2, yt - tfs], [x - tw / 2, yb + tfi], [x - bfi / 2, yb + tfi]], 'acier', 'poutre');
        bear.push(x);
      });
      const L = Math.max.apply(null, S.travees);
      const q = (rail ? 120 + 7.0 * L : 60 + 2.3 * L) * (S.tablier.continu ? 0.9 : 1);
      Abet = area(ptsH); coff = coffLen(ptsH, 0) - 2 * bfs; kgCharp = q * W;
      nbPoutres = 2; entraxe = a;
      Object.assign(info, { hs, te, hp: rnd(hp, 2), a, bfs, bfi, kgm2: Math.round(q), Bn: a + bfi });
    }
    let polysOut = polys;
    if (S.tablier.jumeaux) {   // deux tabliers jumelés séparés par un joint longitudinal : on coupe les éléments continus sur l'axe
      const j = S.tablier.joint / 2;
      polysOut = [];
      polys.forEach((pg) => {
        const xs = pg.pts.map((q) => q[0]);
        if (Math.min(...xs) < -j && Math.max(...xs) > j) {
          [clipX(pg.pts, -1e9, -j), clipX(pg.pts, j, 1e9)].forEach((pts) => { if (pts.length >= 3) polysOut.push(Object.assign({}, pg, { pts })); });
        } else polysOut.push(pg);
      });
      Abet -= S.tablier.joint * (info.eh || 0.25); info.joint = S.tablier.joint;
    }
    return { polys: polysOut, h, Abet, Aprefa, coff, coffPrefa, kgCharp, kgProf, bear, nbPoutres, entraxe, info, jumeaux: !!S.tablier.jumeaux, joint: S.tablier.jumeaux ? S.tablier.joint : 0 };
  }
  /* découpe d'un polygone par la bande verticale x0 ≤ x ≤ x1 (Sutherland–Hodgman sur deux droites) */
  function clipX(pts, x0, x1) {
    const cut = (P, inside, ix) => {
      const out = [];
      for (let i = 0; i < P.length; i++) {
        const a = P[i], b = P[(i + 1) % P.length], ia = inside(a), ib = inside(b);
        if (ia) out.push(a);
        if (ia !== ib) { const x = ix, t = (x - a[0]) / (b[0] - a[0]); out.push([x, a[1] + t * (b[1] - a[1])]); }
      }
      return out;
    };
    let r = cut(pts, (q) => q[0] >= x0, x0);
    r = r.length ? cut(r, (q) => q[0] <= x1, x1) : r;
    return r;
  }

  /* ───────── Lignes d'influence (triangle) et charges roulantes ───────── */
  const eta = (x, Lg, Ld) => {
    if (Math.abs(x) < 1e-6) return 1;
    return x < 0 ? (Lg > 0 && x > -Lg ? 1 + x / Lg : 0) : (Ld > 0 && x < Ld ? 1 - x / Ld : 0);
  };
  function etaInt(a, b, Lg, Ld) { // ∫ η dx sur [a, b]
    const f = (x) => (x <= -Lg ? 0 : x <= 0 ? (Lg > 0 ? (x + Lg) ** 2 / (2 * Lg) : 0) : Lg / 2 + (x >= Ld ? Ld / 2 : (Ld > 0 ? x - x * x / (2 * Ld) : 0)));
    return f(Math.min(b, Ld)) - f(Math.max(a, -Lg));
  }
  /* maximum de Σ P·η pour un convoi d'essieux [[d, P]] (d depuis le premier essieu), dans les deux sens */
  function axleMax(axles, Lg, Ld) {
    const len = Math.max.apply(null, axles.map((a) => a[0]));
    let best = 0;
    for (const dir of [1, -1]) {
      for (let s = -Lg - len - 0.1; s <= Ld + len + 0.1; s += 0.05) {
        let v = 0;
        for (const [d, P] of axles) v += P * eta(s + dir * d, Lg, Ld);
        if (v > best) best = v;
      }
    }
    return best;
  }
  /* LM71 (par voie, hors α et Φ) : 4 × 250 kN à 1,6 m + 80 kN/m au-delà de 0,8 m des essieux extrêmes */
  function lm71(Lg, Ld) {
    let best = 0;
    for (let x0 = -Lg - 3.2; x0 <= Ld + 3.2; x0 += 0.05) {
      let v = 0;
      for (const d of [-2.4, -0.8, 0.8, 2.4]) v += 250 * eta(x0 + d, Lg, Ld);
      v += 80 * (etaInt(-1e4, x0 - 3.2, Lg, Ld) + etaInt(x0 + 3.2, 1e4, Lg, Ld));
      if (v > best) best = v;
    }
    return best;
  }
  /* SW/2 : 150 kN/m sur 2 × 25 m séparés de 7 m */
  function sw2(Lg, Ld) {
    let best = 0;
    for (let x0 = -Lg - 57; x0 <= Ld + 0.1; x0 += 0.1) {
      const v = 150 * (etaInt(x0, x0 + 25, Lg, Ld) + etaInt(x0 + 32, x0 + 57, Lg, Ld));
      if (v > best) best = v;
    }
    return best;
  }
  const BC_AXLES = [[0, 60], [4.5, 120], [6.0, 120], [10.5, 60], [15.0, 120], [16.5, 120]];

  /* Coefficients de répartition longitudinale des charges réparties (travées continues) */
  function kCont(j, n, cont) {
    if (!cont || n < 2) return 1;
    if (j === 0 || j === n) return 0.8;
    if (n === 2) return 1.25;
    return j === 1 || j === n - 1 ? 1.12 : 1.0;
  }

  /* Charges d'exploitation (valeur caractéristique) sur une ligne d'appui de portées adjacentes Lg, Ld */
  function trafic(S, PT, Lg, Ld, kc, g, ctx) {
    const l = Lg + Ld, rail = S.usage === 'rail', det = {};
    if (rail) {
      const nt = Math.min(PT.voiesFer, 2);
      const LPhi = ctx.LPhi, Phi = clamp(1.44 / (Math.sqrt(LPhi) - 0.2) + 0.82, 1, 1.67);
      const r71 = S.alpha * lm71(Lg, Ld) * Phi, rsw = sw2(Lg, Ld) * Phi;
      det.Phi = Phi; det.LM71 = r71; det.SW2 = rsw; det.voies = nt;
      det.mod = rsw > r71 ? 'SW/2' : (S.reglement === 'F61' ? 'UIC 71' : 'LM71');
      return { Q: nt * Math.max(r71, rsw), det };
    }
    const w = PT.roulable, trot = Math.max(0, PT.trottoirs - (S.profil.trottoirG > 0 ? 0.5 : 0) - (S.profil.trottoirD > 0 ? 0.5 : 0));
    if (S.reglement === 'EC') {
      const nl = Math.max(1, Math.floor(w / 3)), res = Math.max(0, w - 3 * nl);
      const C = S.classe;
      const aQ = C === 1 ? [1, 1, 1] : C === 2 ? [0.9, 0.8, 0.8] : [0.8, 0.7, 0.7];
      const aq1 = C === 1 ? 1 : C === 2 ? 0.7 : 0.5, aqi = C === 1 ? 1.2 : 1.0;
      const Qk = [300, 200, 100];
      const E2 = axleMax([[0, 1], [1.2, 1]], Lg, Ld);
      let ts = 0; for (let i = 0; i < Math.min(3, nl); i++) ts += aQ[i] * Qk[i];
      const qUDL = 3 * 9 * aq1 + (nl - 1) * 3 * 2.5 * aqi + res * 2.5 * aqi;
      const R_TS = E2 * ts, R_UDL = qUDL * l / 2 * kc, R_tr = (HY.qTrottoir || 3) * trot * l / 2 * kc;
      Object.assign(det, { voies: nl, TS: R_TS, UDL: R_UDL, trottoirs: R_tr, mod: 'LM1' });
      return { Q: R_TS + R_UDL + R_tr, det };
    }
    // Fascicule 61 titre II
    const C = S.classe;
    const n = w >= 6 ? Math.floor(w / 3) : (w >= 5 ? 2 : 1), v = w / n;
    const v0 = C === 1 ? 3.5 : C === 2 ? 3.0 : 2.75, a2 = v0 / v;
    const A1T = { 1: [1, 1, 0.9, 0.75, 0.7], 2: [1, 0.9], 3: [0.9, 0.8] }[C];
    const BCT = { 1: [1.2, 1.1, 0.95, 0.8, 0.7], 2: [1, 1], 3: [1, 0.8] }[C];
    const at = (t, k) => t[Math.min(k, t.length) - 1];
    const Al = 2.3 + 360 / (l + 12);
    let RA = 0, nfA = 1;
    for (let k = 1; k <= n; k++) {
      const q = a2 * Math.max(at(A1T, k) * Al, 4 - 0.002 * l) * k * v;
      const R = q * l / 2 * kc; if (R > RA) { RA = R; nfA = k; }
    }
    const EBc = axleMax(BC_AXLES, Lg, Ld);
    let kBc = 0, nfB = 1;
    for (let k = 1; k <= n; k++) { const c = at(BCT, k) * k; if (c > kBc) { kBc = c; nfB = k; } }
    const Ls = Math.max(Lg, Ld), G = g * Ls, Sb = kBc * 600;
    const delta = 1 + 0.4 / (1 + 0.2 * Ls) + 0.6 / (1 + 4 * G / Sb);
    const RBc = delta * kBc * EBc;
    const R_tr = (HY.qTrottoir || 1.5) * trot * l / 2 * kc;
    Object.assign(det, { voies: n, A: RA, Bc: RBc, delta, trottoirs: R_tr, mod: RA >= RBc ? 'A(l)' : 'Bc', nfA, nfB });
    return { Q: Math.max(RA, RBc) + R_tr, det };
  }

  /* Combinaisons */
  function combos(S) {
    if (S.usage === 'rail') return { gG: 1.35, gQ: 1.45, els: 1.0, lab: S.reglement === 'EC' ? 'EN 1990/A1 : 1,35 G + 1,45 Q' : 'Livret 2.01 : 1,35 G + 1,45 Q' };
    if (S.reglement === 'EC') return { gG: 1.35, gQ: 1.35, els: 1.0, lab: 'EN 1990/A2 : 1,35 G + 1,35 Q (ELU), G + Q (ELS car.)' };
    return { gG: 1.35, gQ: 1.6, els: 1.2, lab: 'Fasc. 62 : 1,35 G + 1,6 Q (ELU), G + 1,2 Q (ELS)' };
  }

  /* Superstructures (kN/m) */
  function superstructures(S, PT) {
    const e = S.equip, W = PT.W, rows = [];
    if (S.usage === 'rail') {
      const Wb = Math.max(0, W - 2.4);
      rows.push(['Ballast ' + frn(HY.gammaBallast) + ' kN/m³ × 0,60 m × ' + fr(Wb, 2) + ' m', HY.gammaBallast * 0.60 * Wb]);
      rows.push(['Voies (rails, attaches) 1,5 kN/m × ' + PT.voiesFer, 1.5 * PT.voiesFer]);
      rows.push(['Corniches-caniveaux 2 × 5,0 kN/m', 10]);
      if (e.etancheite) rows.push(['Étanchéité 0,7 kN/m²', 0.7 * W]);
      rows.push(['Garde-corps 2 × 0,5 kN/m', 1]);
    } else {
      const w = PT.roulable;
      if (e.revetement > 0) rows.push(['Enrobés ' + fr((e.revetement * 100), 0) + ' cm × ' + frn(HY.gammaEnrobes) + ' kN/m³ × ' + fr(w, 2) + ' m', HY.gammaEnrobes * e.revetement * w]);
      if (e.etancheite) rows.push(['Étanchéité 0,7 kN/m²', 0.7 * W]);
      if (PT.trottoirs > 0) rows.push(['Trottoirs (remplissage 0,20 m)', 24 * 0.20 * Math.max(0, PT.trottoirs - 1.0)]);
      if (e.corniches) rows.push(['Corniches 2 × 2,5 kN/m', 5]);
      const ret = { BN4: ['Barrières BN4 2 × 0,65 kN/m', 1.3], GBA: ['GBA 2 × 6,5 kN/m', 13], GC: ['Garde-corps 2 × 0,5 kN/m', 1] }[e.retenue];
      rows.push(ret);
    }
    return { rows, g: sum(rows.map((r) => r[1])) };
  }

  /* ───────── Appuis : géométrie ───────── */
  function pileGeom(S, H, Lsup, iso, W) {
    const rail = S.usage === 'rail', t = S.piles.type, dm = S.piles.dim || {};
    const ov = (k, v) => (dm[k] > 0 ? dm[k] : v);
    const bt = (iso ? 2.6 : 1.2) + (rail ? 0.2 : 0);
    const parts = [];
    let lx, ly, ch = null, fut;
    if (t === 'voile') {
      /* voiles PP73 (pièce 1.2.2) : 9 modèles de base = groupe (profil de l'épaisseur) × type (contour de face)
         groupe 1 : épaisseur constante ; 2 : plus épaisse en tête (E0 ≤ 0,80, E1 ≥ 0,50) ; 3 : plus épaisse en pied
         type A : faces latérales verticales ; B : fruit négatif (L1 en pied ≥ 1,50 et ≥ 0,6 L0) ; C : fruit positif
         section courante plane, à arête (1A1) ou creuse (1A2) ; extrémités droites, arrondies ou pointues ; 1 à 3 lames */
      const grp = [1, 2, 3].includes(+S.piles.grp) ? +S.piles.grp : 1;
      const face = ['A', 'B', 'C'].includes(S.piles.face) ? S.piles.face : (dm.fruit > 0 ? 'B' : 'A');
      const sect = ['plane', 'arete', 'creuse'].includes(S.piles.sect) ? S.piles.sect : 'plane';
      const ev = ov('e', Math.max(rail ? 1.2 : 0.8, r05(H / 15)));
      const e1 = grp === 1 ? ev : ov('e1', grp === 2 ? Math.max(0.50, r05(ev - 0.30)) : r05(ev + 0.30));
      let hch = 0;
      const nl = [1, 2, 3].includes(dm.nl) ? dm.nl : 1, Lch = ov('Lch', Lsup);
      const Lv = ov('Lv', nl >= 2 ? r05(Math.max(1.5, (nl === 2 ? 0.27 : 0.18) * Lch)) : Lsup);
      if (nl >= 2 || ev < ov('bch', bt) || dm.hch) { hch = ov('hch', nl >= 2 ? r10(Math.max(1.2, 0.12 * Lch)) : 0.8); ch = { b: Math.max(ev, ov('bch', bt)), h: hch, L: nl >= 2 ? Lch : Math.max(Lv, Lch === Lsup ? Lv : Lch), kind: nl >= 2 ? 'chevetre' : 'tete' }; }
      const Hf = Math.max(0.5, H - hch);
      let fru = face === 'A' ? 0 : (dm.fruit > 0 ? dm.fruit : 10) / 100;
      let Lb = face === 'C' ? Lv + 2 * fru * Hf : Lv - 2 * fru * Hf;
      if (face === 'B') { const Lmin = Math.min(Lv, Math.max(1.5, 0.6 * Lv)); if (Lb < Lmin) { Lb = Lmin; fru = (Lv - Lb) / 2 / Hf; } }
      const d = nl >= 2 ? ch.L / 2 - 0.9 - Math.max(Lv, Lb) / 2 : 0;
      const xl = nl === 1 ? [0] : nl === 2 ? [-d, d] : [-d, 0, d];
      fut = { kind: 'voile', e: ev, e1, grp, face, sect, L: Lv, Lb, H: Hf, n: nl, xl, bout: sect === 'plane' ? S.piles.bout : 'droit', fruit: fru };
      const em = (ev + e1) / 2, red = sect === 'arete' ? 0.25 * (em - 0.40) : sect === 'creuse' ? 0.30 * (em - 0.40) : 0;
      const Ab = (L) => (em - red) * L - (fut.bout === 'droit' ? 0 : (fut.bout === 'pointu' ? em * em / 2 : em * em * (1 - Math.PI / 4)));
      const nom = 'Voile PP73 ' + grp + face + (sect === 'arete' ? '1' : sect === 'creuse' ? '2' : '');
      parts.push({ des: (nl >= 2 ? nl + ' lames — ' : '') + nom + ', ' + fr(ev, 2) + (grp !== 1 ? '/' + fr(e1, 2) : '') + ' × ' + fr(Lv, 2) + (Math.abs(Lb - Lv) > 0.01 ? '/' + fr(Lb, 2) : '') + ' m', V: nl * (Ab(Lv) + Ab(Lb)) / 2 * Hf, coff: nl * (2 * em + Lv + Lb) * Hf * (sect === 'plane' ? 1 : 1.05), ratio: 100 });
      lx = Math.max(ev, e1); ly = nl >= 2 ? xl[xl.length - 1] - xl[0] + Math.max(Lv, Lb) : Math.max(Lv, Lb);
    } else if (t === 'colonnes') {
      /* colonnes et poteaux (PP73 1.2.2 § 1.3) : section circulaire Φ ≥ 0,60, carrée a ≥ 0,50, rectangulaire, octogonale, elliptique ;
         fûts isolés régulièrement espacés ou groupés par paires (plans KLE, LGV lot 10 : fûts 1,50 × 1,50 par paire) */
      const sec = ['circ', 'carre', 'rect', 'octo', 'ellip'].includes(S.piles.col) ? S.piles.col : 'circ';
      const D = ov('D', H > 15 ? 1.50 : (rail ? 1.40 : 1.20));
      const bD = sec === 'rect' || sec === 'ellip' ? ov('bc', r05(D * 1.5)) : D;        // dimension transversale
      const Lc = ov('Lch', Math.max(W, Lsup)), ax = Math.max(D, bD);                       // axes des fûts extrêmes à ~bD du nu du chevêtre
      const paires = !!S.piles.paires;
      let nc = ov('n', Math.max(2, Math.round((Lc - 2 * ax) / 2.7) + 1));
      if (paires) nc = Math.max(4, nc + (nc % 2));
      let pos, s;
      if (paires) {
        const np = nc / 2, cMax = Lc / 2 - (bD / 2 + 0.6);                         // axe du fût extrême à bD/2 + 0,60 du bout du chevêtre
        let sp = ov('sp', r05(bD + 0.60));                                            // entraxe des deux fûts d'une paire (vide 0,60 m)
        const c = np > 1 ? (2 * cMax - sp) / (np - 1) : 0;
        if (np > 1 && c - sp < bD + 0.3) sp = Math.max(bD + 0.3, (2 * cMax - (np - 1) * (bD + 0.3)) / np);
        const c2 = np > 1 ? ov('cp', (2 * cMax - sp) / (np - 1)) : 0;                // entraxe des paires (ex. tabliers jumeaux PRO2334 : 10,52)
        pos = []; for (let k = 0; k < np; k++) { const xc = -(np - 1) * c2 / 2 + k * c2; pos.push(xc - sp / 2, xc + sp / 2); }
        s = sp;
      } else { s = nc > 1 ? (Lc - 2 * ax) / (nc - 1) : 0; pos = Array.from({ length: nc }, (_, i) => -(nc - 1) * s / 2 + i * s); }
      const hch = ov('hch', r10(Math.max(1.2, 0.14 * Lc)));
      ch = { b: ov('bch', Math.max(bt, D + 0.6)), h: hch, L: Lc, kind: 'chevetre' };
      const Hf = Math.max(0.5, H - hch);
      const A = sec === 'circ' ? Math.PI * D * D / 4 : sec === 'ellip' ? Math.PI * D * bD / 4 : sec === 'octo' ? 0.8284 * D * D : D * bD;
      const per = sec === 'circ' ? Math.PI * D : sec === 'ellip' ? Math.PI * (D + bD) / 2 : sec === 'octo' ? 3.3137 * D : 2 * (D + bD);
      fut = { kind: 'colonnes', D, b: bD, sec, n: nc, s, pos, paires, H: Hf };
      const nomS = sec === 'circ' ? 'colonnes Ø ' + fr(D, 2) : sec === 'carre' ? 'poteaux ' + fr(D, 2) + ' × ' + fr(D, 2) : sec === 'rect' ? 'fûts ' + fr(D, 2) + ' × ' + fr(bD, 2) : sec === 'octo' ? 'fûts octogonaux ' + fr(D, 2) : 'fûts elliptiques ' + fr(D, 2) + ' × ' + fr(bD, 2);
      parts.push({ des: nc + ' ' + nomS + ' m' + (paires ? ' (par paires)' : ''), V: nc * A * Hf, coff: nc * per * Hf, ratio: 160, d: [nc, A, Hf], dn: 'Nbre × section × hauteur' });
      lx = D; ly = Lc;
    } else if (t === 'vy') {
      /* appuis non courants du PP73 (1.2.2 § 2) : voile en V (deux bras depuis le pied) ou en Y (fût puis deux bras) */
      const form = S.piles.vform === 'Y' ? 'Y' : 'V';
      const ev = ov('e', Math.max(rail ? 1.2 : 0.8, r05(H / 15)));
      const hch = ov('hch', 0.8), Hf = Math.max(1.5, H - hch);
      const Lt = ov('Lv', r05(Math.max(4, 0.85 * Lsup))), bw = ov('bf', r05(clamp(0.18 * Lt, 1.0, 2.5))), Lb = ov('a', r05(Math.max(bw, form === 'Y' ? bw : 1.2 * bw)));
      const hn = form === 'V' ? 0.85 * Hf : 0.50 * Hf;
      ch = { b: Math.max(ev, ov('bch', bt)), h: hch, L: ov('Lch', Lt + 0.4), kind: 'tete' };
      fut = { kind: 'vy', form, e: ev, Lt, Lb, bw, hn, H: Hf };
      const A = (Lt + Lb) / 2 * Hf - (Lt - 2 * bw) * hn / 2;
      parts.push({ des: 'Voile en ' + form + ' ' + fr(ev, 2) + ' × ' + fr(Lt, 2) + ' m (pied ' + fr(Lb, 2) + ' m)', V: ev * A, coff: 2 * A + ev * (2 * Math.hypot((Lt - Lb) / 2, Hf) + 2 * Math.hypot(Lt / 2 - bw, hn) + Lb), ratio: 130 });
      lx = ev; ly = Lb;
    } else {
      const a = ov('a', Math.max(rail ? 1.5 : 1.2, r05(H / 12)));
      const bf = ov('bf', clamp(r05(0.35 * Lsup), 2.0, Math.max(2.0, Lsup - 1.0))), fru = (dm.fruit || 0) / 100;
      const h1 = ov('hch', rail ? 2.0 : 1.6), h2 = Math.min(h1, ov('h2', Math.min(0.8, h1 * 0.5)));
      ch = { b: ov('bch', Math.max(bt, a + 0.2)), h: h1, h2, L: ov('Lch', Lsup), bf, kind: 'marteau' };
      const Hf = Math.max(0.5, H - h1);
      const bb = Math.max(0.6, bf - 2 * fru * Hf);
      fut = { kind: 'marteau', a, b: bf, bb, H: Hf, fruit: fru };
      parts.push({ des: 'Fût ' + fr(a, 2) + ' × ' + fr(bf, 2) + ' m' + (fru ? ' (pied ' + fr(bb, 2) + ' m)' : ''), V: a * (bf + bb) / 2 * Hf, coff: (2 * a + bf + bb) * Hf, ratio: 120, d: [1, a, (bf + bb) / 2, Hf] });
      lx = a; ly = bf;
    }
    if (ch) {
      let V, coff;
      if (ch.kind === 'marteau') {
        const lc = (ch.L - ch.bf) / 2;
        const Aside = ch.bf * ch.h + 2 * lc * (ch.h + ch.h2) / 2;
        V = ch.b * Aside;
        coff = 2 * Aside + ch.b * (ch.bf + 2 * Math.hypot(lc, ch.h - ch.h2)) + 2 * ch.b * ch.h2;
      } else { V = ch.b * ch.h * ch.L; coff = (2 * ch.h + ch.b) * ch.L + 2 * ch.b * ch.h - (fut.kind === 'colonnes' ? fut.n * fut.D * fut.b * 0.8 : fut.kind === 'vy' ? 2 * fut.e * fut.bw : fut.e * fut.L); }
      parts.push({ des: (ch.kind === 'tete' ? 'Tête élargie ' : 'Chevêtre ') + fr(ch.b, 2) + ' × ' + fr(ch.h, 2) + ' m', V, coff, ratio: 150, d: ch.kind === 'marteau' ? null : [1, ch.b, ch.h, ch.L] });
    }
    // chevêtre à redans en sous-face (plans KLE PRO2334 : 1.00 + .50, retraits de 1.50) et rainures de fûts tous les 1,00 m
    const redan = ch && ch.kind === 'chevetre' && dm.rh > 0 ? { h: Math.min(dm.rh, ch.h * 0.6), l: ov('rl', 1.5) } : null;
    const rain = dm.rain > 0 ? dm.rain : 0;
    return { type: t, H, fut, ch, parts, lx, ly, redan, rain, V: sum(parts.map((p) => p.V)) };
  }

  /* réglages propres à une culée (C0 ou dernière culée) : type de fondation, dimensions, positions des appuis — repris des plans */
  function culeeS(S, k) {
    const p = (S.culees.par || [])[k];
    if (!p) return S;
    const cu = Object.assign({}, S.culees, p, { dim: Object.assign({}, S.culees.dim, p.dim || {}), fdim: Object.assign({}, S.culees.fdim, p.fdim || {}) });
    delete cu.par;
    return Object.assign({}, S, { culees: cu, fond: Object.assign({}, S.fond, p.fond ? { culees: p.fond } : {}) });
  }
  /* about du tablier (axe des appareils → extrémité) et descente sous le tablier jusqu'à l'arase des appuis :
     route : bossage + appareil .20 sous la poutre de rive, abaissée par le dévers en toit 2,5 % (plans KLE) ; rail : .30 */
  /* cotes personnalisables de la poutre (bornes) */
  const PKEYS = { n: [2, 30], ent: [0.6, 6], rive: [0.2, 3], eh: [0.12, 0.6], tab: [0.4, 4], etab: [0.05, 0.4], gtab: [0, 0.6], b0: [0.1, 1], bA: [0.1, 1.5], bt: [0.2, 2],
    ht: [0.05, 1], gs: [0, 1], gsA: [0, 1], TR: [0, 30], ea: [0.1, 3], ee: [0.1, 2], jt: [0.02, 1], pre: [0.03, 0.2], prA: [0.3, 3], prR: [0.02, 0.3],
    lc: [0.2, 5], et: [0.1, 1], er: [0.15, 2], nap: [1, 20], eap: [0.5, 10], dbt: [0.2, 2] };
  function aboutD(S) { return S.tablier && S.tablier.dab > 0 ? S.tablier.dab : 0.6; }
  function seatDrop(S, W) { return S.usage === 'rail' ? 0.30 : 0.20 + 0.025 * Math.max(0, W / 2 - 0.75); }
  function culeeGeom(S, h, H, W, Lsup, iso, PT, cote) {
    const rail = S.usage === 'rail', t = S.culees.type, parts = [], dm = S.culees.dim || {};
    const ov = (k, v) => (dm[k] > 0 ? dm[k] : v);
    /* culée enterrée (pile-culée PP73) : disposition de la partie supérieure 1 à 4 (PP73 1.2.3 § 3.1.1)
       1 chevêtre simple ; 2 avec mur garde-grève ; 3 dalle de transition sans garde-grève ; 4 garde-grève + corbeau + dalle de transition */
    const dtOn = !!S.culees.dalleTransition && !rail, ggOn = t !== 'enterree' || S.culees.gg !== false;
    const dispo = ggOn ? (dtOn ? 4 : 2) : (dtOn ? 3 : 1);
    const avecGG = dispo === 2 || dispo === 4, avecDT = (dispo === 3 || dispo === 4) && !rail;
    const egg = avecGG ? ov('egg', rail ? 0.40 : 0.30) : 0, hgg = h + seatDrop(S, W);
    const bt = (iso ? 2.6 : 1.6) + (rail ? 0.2 : 0);
    const dab = aboutD(S);
    if (avecGG) parts.push({ des: 'Mur garde-grève ' + fr(egg, 2) + ' × ' + fr(hgg, 2) + ' m', V: egg * hgg * W, coff: 2 * hgg * W + 2 * egg * hgg, ratio: 120, d: [1, egg, hgg, W] });
    const Ht = H + hgg;
    let lx, ly = W, sommier = null, mur = null, colonnes = null, retours, Bmin = 0, gros = 0, nervure = null;
    if (t === 'enterree') {
      const section = ['carre', 'rect'].includes(S.culees.section) ? S.culees.section : 'circ';
      const bs = ov('bs', Math.max(bt, dab + 0.05 + egg + 0.6)), hs = ov('hs', r10(Math.max(1.2, 0.14 * W)));
      const Hc = H - hs;
      let Lc = W;
      if (Hc > 0.5) {
        const D = ov('D', rail ? 1.40 : 1.20), bc = section === 'rect' ? ov('bc', D) : D;
        const posC = Array.isArray(S.culees.pos) && S.culees.pos.length >= 2 ? S.culees.pos.slice().sort((a, b) => a - b) : null;
        const nc = posC ? posC.length : ov('n', Math.max(2, Math.round((W - 2 * D) / 2.7) + 1));
        const s_ = posC ? (posC[nc - 1] - posC[0]) / (nc - 1) : nc > 1 ? (W - 2 * D) / (nc - 1) : 0;
        colonnes = { D, b: bc, n: nc, H: Hc, s: s_, section, pos: posC || Array.from({ length: nc }, (_, i) => -(nc - 1) * s_ / 2 + i * s_) };
        if (S.culees.chev === 'C') Lc = r05((nc - 1) * s_ + D + 0.20);     // chevêtre court : Lc ≥ (n − 1) e + Φ + 0,20 (PP73, exemple 1)
        const A = section === 'circ' ? Math.PI * D * D / 4 : D * bc, per = section === 'circ' ? Math.PI * D : 2 * (D + bc);
        parts.push({ des: nc + (section === 'carre' ? ' poteaux ' + fr(D, 2) + ' × ' + fr(D, 2) : section === 'rect' ? ' poteaux ' + fr(bc, 2) + ' × ' + fr(D, 2) : ' colonnes Ø ' + fr(D, 2)) + ' m (enterrés)', V: nc * A * Hc, coff: nc * per * Hc, ratio: 160, d: [nc, A, Hc], dn: 'Nbre × section × hauteur' });
        lx = D; ly = W;
      } else lx = bs;
      sommier = { b: bs, h: hs, L: Lc, court: Lc < W - 1e-6 };
      parts.push({ des: (Lc < W - 1e-6 ? 'Chevêtre court ' : 'Chevêtre long ') + fr(bs, 2) + ' × ' + fr(hs, 2) + ' × ' + fr(Lc, 2) + ' m', V: bs * hs * Lc, coff: (2 * hs + bs) * Lc + 2 * bs * hs, ratio: 120, d: [1, bs, hs, Lc] });
      if (!avecGG && avecDT) parts.push({ des: 'Corbeau d’appui de la dalle de transition', V: 0.30 * (hgg - 0.70) * Lc, coff: 2 * (hgg - 0.70) * Lc, ratio: 120, d: [1, 0.30, hgg - 0.70, Lc] });
      const mr = ['AR', 'AV', 'suspendus', 'aucun'].includes(S.culees.retours) ? S.culees.retours : 'AR';
      if (mr === 'AR') {          // petits murs en retour ≤ 1,50 m, ép. 0,20 (PP73 modèles 1AR / 2AR, disposition conseillée)
        const Lmr = ov('Lmr', 1.50), em = ov('em', 0.20);
        retours = { mode: 'AR', L: Math.min(Lmr, 1.5), h: hgg + hs, e: em, h2: 0.6 };
        parts.push({ des: 'Petits murs en retour 2 × ' + fr(retours.L, 2) + ' m, ép. ' + fr(em, 2), V: 2 * retours.L * (hgg + 0.6) / 2 * em, coff: 2 * retours.L * (hgg + 0.6), ratio: 100, d: [2, retours.L, (hgg + 0.6) / 2, em] });
      } else if (mr === 'AV') {   // murettes latérales sur les extrémités du chevêtre (PP73 1AV / 2AV)
        const em = ov('em', 0.20);
        retours = { mode: 'AV', L: bs, h: hgg, e: em };
        parts.push({ des: 'Murettes latérales 2 × ' + fr(bs, 2) + ' m, ép. ' + fr(em, 2), V: 2 * bs * hgg * em, coff: 4 * bs * hgg, ratio: 80, d: [2, bs, hgg, em] });
      } else if (mr === 'suspendus') {
        const Lmr = ov('Lmr', clamp(r05(0.55 * (hgg + hs + 4)), 3, 6.5)), hmr = hgg + hs, em = ov('em', rail ? 0.60 : 0.50);
        retours = { mode: 'suspendus', L: Lmr, h: hmr, e: em, h2: ov('h2r', 0.9) };
        parts.push({ des: 'Murs en retour suspendus 2 × ' + fr(Lmr, 2) + ' m, ép. ' + fr(em, 2), V: 2 * Lmr * (hmr + 0.9) / 2 * em, coff: 2 * Lmr * (hmr + 0.9), ratio: 90, d: [2, Lmr, (hmr + 0.9) / 2, em] });
      } else retours = { mode: 'aucun', L: 0, h: 0, e: 0 };
      if (colonnes && S.fond.culees !== 'pieux' && S.culees.nervure !== false) {   // nervure sur semelle filante (PP73 1.2.3 § 1.1)
        const bn = r05(colonnes.D + 0.10), hn = Math.max(0.60, r05(0.3 * colonnes.s - 0.60));
        nervure = { b: bn, h: Math.min(hn, Hc - 0.5), L: r10((nc_ => (nc_ - 1) * colonnes.s + colonnes.D + 0.6)(colonnes.n)) };
        colonnes.H = Hc - nervure.h;
        parts.push({ des: 'Nervure ' + fr(bn, 2) + ' × ' + fr(nervure.h, 2) + ' × ' + fr(nervure.L, 2) + ' m', V: bn * nervure.h * nervure.L, coff: 2 * nervure.h * nervure.L, ratio: 100, d: [1, bn, nervure.h, nervure.L] });
      }
      gros = ov('gb', 0);
      if (gros > 0) parts.push({ des: 'Gros béton sous semelle, ép. ' + fr(gros, 2) + ' m', V: 0, coff: 0, ratio: 0 });
    } else {
      /* culée remblayée (plans KLE : Ardoum, Kert, PK386, Grou) : mur de front épais, élargi en tête en sommier côté pont,
         gousset côté remblai, semelle excentrée (patin côté brèche, talon sous le remblai), murs en retour en U sur la semelle ou suspendus */
      const ef = ov('ef', clamp(r05(0.80 + 0.05 * (H - 4)), 0.80, 1.20));
      const a1 = ov('a1', rail ? 0.70 : 0.60);                 // axe des appareils → parement avant du mur
      const hs = ov('hs', 1.00), bs = Math.max(a1 + dab + 0.05 + egg, ef);
      sommier = { b: bs, h: hs, L: W, a1 };
      mur = { e: ef, H: H - hs, L: W };
      const gw = Math.max(0, bs - ef);
      parts.push({ des: 'Sommier (tête du mur de front) ' + fr(bs, 2) + ' × ' + fr(hs, 2) + ' m', V: bs * hs * W + gw * gw / 2 * W, coff: (2 * hs + bs + gw * 1.42) * W + 2 * bs * hs, ratio: 120 });
      parts.push({ des: 'Mur de front ' + fr(ef, 2) + ' × ' + fr(H - hs, 2) + ' m', V: ef * (H - hs) * W, coff: 2 * (H - hs) * W + 2 * ef * (H - hs), ratio: 90, d: [1, ef, H - hs, W] });
      if (S.culees.retours === 'suspendus') {
        const Lmr = ov('Lmr', 3.50), em = ov('em', 0.35), hm = hgg + hs + 0.5;
        const lv = Math.min(ov('lvr', 0.50), Lmr / 2), Am = Lmr * 0.9 + (hm - 0.9) * (Lmr + lv) / 2;   // aire : arase Lr, about hb = 0,90, sous-face inclinée jusqu'à lv du mur
        retours = { mode: 'suspendus', L: Lmr, h: hm, e: em, h2: 0.9, lv };
        parts.push({ des: 'Murs en retour suspendus 2 × ' + fr(Lmr, 2) + ' m, ép. ' + fr(em, 2), V: 2 * Am * em, coff: 2 * 2 * Am, ratio: 90, d: [2, Am / Lmr, Lmr, em] });
      } else {
        const Lmr = ov('Lmr', r05(Math.max(3, 0.55 * Ht + 1.0))), em = ov('em', clamp(r05(0.25 + Ht / 40), 0.30, 0.45));
        retours = { mode: 'U', L: Lmr, h: Ht, e: em };
        parts.push({ des: 'Murs en retour en U sur semelle 2 × ' + fr(Lmr, 2) + ' m, ép. ' + fr(em, 2), V: 2 * Lmr * 0.7 * Ht * em, coff: 4 * Lmr * 0.7 * Ht, ratio: 90, d: [2, Lmr, 0.7 * Ht, em] });
      }
      const gb = ov('gb', 0);
      if (gb > 0) parts.push({ des: 'Gros béton sous semelle, ép. ' + fr(gb, 2) + ' m', V: 0, coff: 0, ratio: 0 });
      lx = ef;
      Bmin = retours.mode === 'U' ? retours.L + Math.max(1.0, ov('pat', 1.0)) : 0;
      gros = gb;
    }
    let dt = null;
    if (avecDT) {
      const Ldt = ov('Ldt', Ht > 9 ? 5.0 : 4.0), Bdt = PT.roulable || W;
      dt = { L: Ldt, e: 0.30, B: Bdt };
      parts.push({ des: 'Dalle de transition ' + fr(Ldt, 2) + ' m × 0,30', V: Ldt * 0.30 * Bdt, coff: 2 * 0.30 * Ldt + 0.30 * Bdt, ratio: 100, d: [1, Ldt, 0.30, Bdt] });
      parts.push({ des: 'Corbeau d’appui de dalle', V: 0.30 * 0.30 * W, coff: 0.6 * W, ratio: 120, d: [1, 0.30, 0.30, W] });
    }
    const Vrem = W * Ht * Math.max(3, 0.6 * Ht) * (t === 'enterree' ? 0.5 : 1);
    // talon du sommier derrière le garde-grève (appui de la dalle de transition) et nez du garde-grève — plans KLE (PRO2334 C0)
    const tal = t === 'enterree' && sommier ? (dm.tal > 0 ? dm.tal : 0) : 0, nez = egg > 0 && dm.nez > 0 ? dm.nez : 0;
    return { type: t, H, Ht, hgg, egg, dab, sommier, mur, colonnes, retours, dt, parts, lx, ly, V: sum(parts.map((p) => p.V)), Vrem, remD: [t === 'enterree' ? 0.5 : 1, W, Ht, Math.max(3, 0.6 * Ht)], cote, Bmin, gros, pat: dm.pat > 0 ? dm.pat : 0, dispo, nervure, tal, nez };
  }


  /* ───────── Profil d'une culée dans son axe (repère local) ─────────
     u : distance à l'axe des appareils, positive vers le remblai ; z : cote rapportée au dessus du sommier (appui des appareils),
     le dessus de la fondation est en z = −H, le dessus du tablier en z = hgg.
     Renvoie les contours coupés (cut) et vus (seen), l'emprise de la fondation [u0, u1] et son centre uc. */
  const ZDT = 0.60;   // arase supérieure de la dalle de transition sous le profil en long (m) : corbeau calé en partie haute du garde-grève
  function culeeProfil(sp) {
    const g = sp.geo, f = sp.fo, H = sp.H, hgg = g.hgg, nez = g.nez || 0, ug = g.dab + 0.05 + nez, ub = ug + g.egg, tal = g.tal || 0;
    const cut = [], seen = [], P = (a, pts, lay, role) => a.push({ pts, lay, role });
    if (tal > 0) {
      // plans KLE : garde-grève à nez (.60 en tête, chanfrein .20), sommier prolongé d'un talon derrière le garde-grève,
      // dalle de transition posée sur ce talon (pente 5 %), mur en retour suspendu à sous-face inclinée jusqu'à l'arrière du sommier
      const so = g.sommier, bs = so.b, hs = so.h, ut = ub + tal;
      P(cut, nez > 0 ? [[ug - nez, hgg], [ub, hgg], [ub, 0], [ug, 0], [ug, hgg - 0.80], [ug - nez, hgg - 0.60]] : [[ug, hgg], [ub, hgg], [ub, 0], [ug, 0]], 'beton', 'gg');
      P(cut, [[ut - bs, 0], [ut, 0], [ut, -hs], [ut - bs, -hs]], 'beton', 'som');
      if (g.dt) {
        const L = g.dt.L, d = 0.05 * L;
        P(cut, [[ub, 0.30], [ub + L, 0.30 - d], [ub + L, -d], [ub, 0]], 'beton', 'dt');
        P(cut, [[ut, -0.05 * tal], [ub + L, -d], [ub + L, -d - 0.08], [ut, -0.05 * tal - 0.08]], 'prop', 'prop');
      }
      const uc = f.mode === 'pieux' && !(f.e > 0) ? 0 : ut - bs / 2, B = f.mode === 'pieux' ? (f.e > 0 ? f.Lx : 0) : f.B;
      const nv = g.nervure, zc = nv ? -H + nv.h : -H;
      if (g.colonnes) P(seen, [[uc - g.colonnes.D / 2, -hs], [uc + g.colonnes.D / 2, -hs], [uc + g.colonnes.D / 2, zc], [uc - g.colonnes.D / 2, zc]], g.colonnes.section !== 'circ' ? 'vuB' : 'col');
      const rt = g.retours;
      if (rt.mode === 'AV') P(seen, [[ut - bs, 0], [ut, 0], [ut, hgg], [ut - bs, hgg]], 'vuL', 'mr');
      else if (rt.mode !== 'aucun') P(seen, [[ub, hgg], [ub + rt.L, hgg], [ub + rt.L, hgg - (rt.h2 || 0.9)], [ut, -hs]], 'vuL', 'mr');
      return { cut, seen, u0: uc - B / 2, u1: uc + B / 2, uc, ug, ub, uf: null, uE: null, hgg, back: [[ut, -hs]], B, tal, ut };
    }
    if (g.dt && g.egg > 0) {
      P(cut, [[ug, hgg], [ub, hgg], [ub, hgg - ZDT], [ub + 0.30, hgg - ZDT], [ub + 0.30, hgg - ZDT - 0.30], [ub, hgg - ZDT - 0.45], [ub, 0], [ug, 0]], 'beton');
      const L = g.dt.L, d = 0.05 * L;
      P(cut, [[ub + 0.30, hgg - ZDT], [ub + 0.30 + L, hgg - ZDT - d], [ub + 0.30 + L, hgg - ZDT - 0.30 - d], [ub + 0.30, hgg - ZDT - 0.30]], 'beton');
      P(cut, [[ub + 0.30, hgg - ZDT - 0.30], [ub + 0.30 + L, hgg - ZDT - 0.30 - d], [ub + 0.30 + L, hgg - ZDT - 0.40 - d], [ub + 0.30, hgg - ZDT - 0.40]], 'prop');
    } else if (g.egg > 0) P(cut, [[ug, hgg], [ub, hgg], [ub, 0], [ug, 0]], 'beton');
    if (g.dt && !(g.egg > 0)) {     // disposition 3 (PP73) : dalle de transition sur corbeau, sans garde-grève
      const L = g.dt.L, d = 0.05 * L, uc0 = ub - 0.30;
      P(cut, [[uc0, 0], [ub, 0], [ub, hgg - ZDT - 0.30], [uc0, hgg - ZDT - 0.30]], 'beton');
      P(cut, [[uc0, hgg - ZDT], [ub + L, hgg - ZDT - d], [ub + L, hgg - ZDT - 0.30 - d], [uc0, hgg - ZDT - 0.30]], 'beton');
      P(cut, [[ub, hgg - ZDT - 0.30], [ub + L, hgg - ZDT - 0.30 - d], [ub + L, hgg - ZDT - 0.40 - d], [ub, hgg - ZDT - 0.40]], 'prop');
    }
    const B = f.mode === 'pieux' ? (f.e > 0 ? f.Lx : 0) : f.B;
    let u0, u1, uc, back, uf = null, uE = null;
    if (g.type === 'remblayee') {
      const so = g.sommier, ef = g.mur.e, hs = so.h;
      uf = -so.a1;
      const ubk = Math.max(ub, uf + ef), gw = Math.max(0, ubk - (uf + ef));
      P(cut, [[uf, 0], [ubk, 0], [ubk, -hs], [uf, -hs]], 'beton');
      P(cut, gw > 0.05 ? [[uf, -hs], [ubk, -hs], [uf + ef, -hs - gw], [uf + ef, -H], [uf, -H]] : [[uf, -hs], [uf + ef, -hs], [uf + ef, -H], [uf, -H]], 'beton');
      back = [[ubk, -hs], [uf + ef, -hs - gw], [uf + ef, -H]];
      const rt = g.retours;
      if (rt.mode === 'U') {
        u1 = B > 0 ? Math.max(uf + rt.L, uf + ef + 0.5) : uf + rt.L;
        u0 = B > 0 ? u1 - B : uf - 1.0;
        if (B > 0 && u0 > uf - 1.0) { u0 = uf - 1.0; u1 = u0 + B; }
        if (B > 0 && g.pat > 0) { u0 = uf - g.pat; u1 = u0 + B; }
        uE = Math.min(u1, uf + rt.L) > uf + 1 ? Math.min(Math.max(u1, uf + 1), uf + rt.L) : uf + rt.L;
        if (B > 0) uE = u1;
        const Lr = uE - uf, Lh = Math.max(1.5, Lr - (hgg + H - 0.6)), zE = Math.max(-H + 0.6, hgg - (Lr - Lh));
        P(seen, [[uf, hgg], [uf + Lh, hgg], [uE, zE], [uE, -H], [uf, -H]], 'vuL');
      } else {
        const pat = g.pat > 0 ? g.pat : B > 0 ? Math.min(Math.max(1.0, Math.round(0.3 * (B - ef) / 0.05) * 0.05), 2.6, Math.max(0.5, B - ef - 0.5)) : 1;
        u0 = uf - pat; u1 = u0 + Math.max(B, ef);
        P(seen, [[ub, hgg], [ub + rt.L, hgg], [ub + rt.L, hgg - (rt.h2 || 0.9)], [ub, -hs - 0.3]], 'vuL');
      }
      uc = (u0 + u1) / 2;
    } else {
      const so = g.sommier, bs = so.b, hs = so.h;
      uc = ub - bs / 2;
      P(cut, [[ub - bs, 0], [ub, 0], [ub, -hs], [ub - bs, -hs]], 'beton');
      const nv = g.nervure, zc = nv ? -H + nv.h : -H;
      if (nv) P(cut, [[uc - nv.b / 2, -H + nv.h], [uc + nv.b / 2, -H + nv.h], [uc + nv.b / 2, -H], [uc - nv.b / 2, -H]], 'beton');
      if (g.colonnes) P(seen, [[uc - g.colonnes.D / 2, -hs], [uc + g.colonnes.D / 2, -hs], [uc + g.colonnes.D / 2, zc], [uc - g.colonnes.D / 2, zc]], g.colonnes.section !== 'circ' ? 'vuB' : 'col');
      const rt = g.retours;
      if (rt.mode === 'AV') P(seen, [[ub - bs, 0], [ub, 0], [ub, hgg], [ub - bs, hgg]], 'vuL');
      else if (rt.mode !== 'aucun') P(seen, [[ub, hgg], [ub + rt.L, hgg], [ub + rt.L, hgg - (rt.h2 || 0.9)], [ub, -hs]], 'vuL');
      u0 = uc - B / 2; u1 = uc + B / 2;
      back = [[ub, -hs]];
    }
    return { cut, seen, u0, u1, uc, ug, ub, uf, uE, hgg, back, B };
  }

  /* ───────── Fondations ───────── */
  function fondation(S, N, lx, ly, mode, opt) {
    const F = S.fond;
    opt = opt || {};
    if (mode === 'superficielle') {
      const sig = F.sigma * 1000, L0 = r10(ly + 1.0);
      let B = Math.max(lx + 1.0, 2.5), L = L0, e = 1.0;
      for (let i = 0; i < 12; i++) {
        const Ws = GB * B * L * e + HY.gammaRemblai * 0.6 * B * L;
        const A = (N + Ws) / sig * (opt.excentre ? 1 + HY.majCulees / 100 : 1);
        /* fût étroit (pile marteau, voile court) : semelle élargie dans les deux sens plutôt qu'une bande */
        L = opt.excentre ? L0 : Math.max(L0, r10(Math.sqrt(A) * 0.9));
        B = r10(Math.max(lx + 1.0, 2.5, opt.Bmin || 0, A / L));
        e = Math.max(0.8, r05(Math.max(B - lx, L - ly) / 4 + 0.05), opt.colonnes ? Math.min(1.5, r05(0.3 * B)) : 0);
      }
      const o = opt.ov || {};
      B = o.B || B; L = o.L || L; e = o.e || e;
      const Ws = GB * B * L * e + HY.gammaRemblai * 0.6 * B * L, q = (N + Ws) / (B * L);
      return { mode, B, L, e, V: B * L * e, coff: 2 * (B + L) * e, ratio: 90, prop: B * L * 0.10, fouilles: (B + 1) * (L + 1) * (e + 0.6), q, Ws };
    }
    const o = opt.ov || {}, D = F.diam, Q = F.qadm * 1000, s = o.s || 3 * D;
    let n = opt.min || 2, nr, m, Lx, Ly, e, Wm = 0, sy;
    for (let it = 0; it < 8; it++) {
      nr = opt.uneRangee ? ((n - 1) * s + D + 0.6 <= ly + 1e-6 ? 1 : 2) : (n <= 3 ? 1 : (n <= 12 ? 2 : 3));
      m = Math.ceil(n / nr); n = nr * m;
      Lx = Math.max(opt.uneRangee ? lx : 0, (nr - 1) * s + D + 0.6);
      Ly = Math.max((m - 1) * s + D + 0.6, ly + (opt.uneRangee ? 0 : 0.5));
      sy = m > 1 ? (Ly - D - 0.6) / (m - 1) : 0;
      e = opt.sansMassif ? 0 : Math.max(1.0, r05(1.2 * D + 0.3));
      Wm = GB * Lx * Ly * e;
      const nn = Math.max(opt.min || 2, Math.ceil((N + Wm) * 1.05 / Q));
      if (nn <= n) break;
      n = nn;
    }
    if (o.nr || o.m || o.Lx || o.Ly || o.e) {                 // disposition imposée par l'utilisateur
      nr = o.nr || nr; m = o.m || m; n = nr * m;
      Lx = o.Lx || Math.max(opt.uneRangee ? lx : 0, (nr - 1) * s + D + 0.6);
      Ly = o.Ly || Math.max((m - 1) * s + D + 0.6, ly + (opt.uneRangee ? 0 : 0.5));
      sy = m > 1 ? Math.min(s * 1.6, (Ly - D - 0.6) / (m - 1)) : 0;
      e = opt.sansMassif ? 0 : (o.e || e);
      Wm = GB * Lx * Ly * e;
    }
    let ys = null;
    if (Array.isArray(opt.ys) && opt.ys.length >= 1) {        // positions transversales des pieux imposées (une file)
      ys = opt.ys.slice().sort((a, b) => a - b); nr = 1; m = ys.length; n = m;
      Ly = Math.max(Ly, ys[m - 1] - ys[0] + D + 0.6); sy = m > 1 ? (ys[m - 1] - ys[0]) / (m - 1) : 0;
    }
    const Vp = n * Math.PI * D * D / 4 * F.long;
    Lx = r10(Lx); Ly = r10(Ly);
    return {
      mode, D, n, nr, m, s, sy, ys, Lp: F.long, Lx, Ly, e, V: opt.sansMassif ? 0 : Lx * Ly * e,
      coff: opt.sansMassif ? 0 : 2 * (Lx + Ly) * e, ratio: 100, prop: opt.sansMassif ? 0 : Lx * Ly * 0.10,
      fouilles: opt.sansMassif ? 0 : (Lx + 1) * (Ly + 1) * (e + 0.6), Vp, mlPieux: n * F.long, Npieu: (N + Wm) / n, Q,
    };
  }

  /* ───────── Appareils d'appui ───────── */
  function appareil(Rels, ux) {
    const A = Rels * 1000 / 15; // mm² pour σ ≤ 15 MPa
    const pick = ELASTO.find(([a, b]) => a * b >= A);
    const T = Math.max(20, Math.ceil(ux / 0.5 / 10) * 10);
    const nf = T / 10;
    if (!pick) return { type: 'pot', des: 'Appareil à pot (R = ' + fr((Rels / 1000), 2) + ' MN)', a: 0, b: 0, T, nf, dm3: 0 };
    const [a, b] = pick, ep = T + (nf + 1) * 3;
    return { type: 'elasto', des: a + ' × ' + b + ' ; ' + nf + '(10 + 3)', a, b, T, nf, dm3: a * b * ep / 1e6, sigma: Rels * 1000 / (a * b) };
  }
  function jointType(Wmm) {
    if (Wmm <= 50) return { des: 'Joint à revêtement amélioré / cantilever (Wd 50)', pu: 0.6 };
    if (Wmm <= 100) return { des: 'Joint à peigne en console (Wd 100)', pu: 1.0 };
    if (Wmm <= 200) return { des: 'Joint à peigne (Wd 200)', pu: 1.6 };
    return { des: 'Joint modulaire (W > 200 mm)', pu: 3.3 };
  }

  /* ───────── Calcul complet ───────── */
  /* ───────── Ouvrages hybrides : chaque module peut avoir son propre type de tablier (ex. 2 modules VIPP + 1 module PSI-DA) ─────────
     Le tablier de chaque module est calculé sur un sous-ouvrage (ses travées, son type) ; ses métrés remplacent ceux du tablier unique. */
  function compute(src) {
    const M = compute0(src), S = M.S, hy = S.tablier.hyb || {}, mods = M.modules || [];
    if (mods.length < 2 || !Object.keys(hy).some((k) => hy[k] !== S.tablier.type)) return M;
    const n = S.travees.length, Hj = (j) => (j === 0 ? S.culees.hauteurs[0] : j === n ? S.culees.hauteurs[1] : S.piles.hauteurs[j - 1]);
    M.hyb = mods.map((m, k) => {
      const type = hy[k] || S.tablier.type, own = type === S.tablier.type;
      const B = JSON.parse(JSON.stringify(S));
      B.tablier = Object.assign({}, S.tablier, { type, h: own ? S.tablier.h : 0, continu: own ? S.tablier.continu : null, modules: [], hyb: {}, p: own ? S.tablier.p : undefined });
      if (TYPES[type].famille === 'dalle' && !own) B.tablier.continu = true;
      B.travees = S.travees.slice(m.a, m.b); B.piles = Object.assign({}, S.piles, { hauteurs: S.piles.hauteurs.slice(m.a, m.b - 1) });
      B.culees = Object.assign({}, S.culees, { hauteurs: [Hj(m.a), Hj(m.b)] }); if (m.a > 0 || m.b < n) delete B.culees.par;
      B.trace = Object.assign({}, S.trace, { actif: false });
      const sub = compute0(normalize(B));
      return { k, a: m.a, b: m.b, x0: m.x0, x1: m.x1, type, T: sub.T, sec: sub.sec, h: sub.h, cont: sub.cont, sub };
    });
    // métrés du tablier : module par module
    const rest = M.metres.filter((m) => m.lot !== '1. Tablier'), deck = [];
    M.hyb.forEach((hm) => hm.sub.metres.filter((m) => m.lot === '1. Tablier').forEach((m) => deck.push(Object.assign({}, m, {
      code: m.code.replace(/^1\./, '1.' + (hm.k + 1) + '.'), des: m.des + ' — module ' + (hm.k + 1) + ' (' + hm.T.nom + ')',
      rows: (m.rows || [{ t: m.des, f: [m.q] }]).map((r) => Object.assign({}, r, { p: 'Module ' + (hm.k + 1) + (r.p ? ' — ' + r.p : '') })),
    }))));
    M.metres = deck.concat(rest);
    const sousTotal = sum(M.metres.filter((m) => m.lot !== '6. Divers').map((m) => m.mt)), P = S.prix;
    const inst = sousTotal * P.installation / 100, ale = (sousTotal + inst) * P.aleas / 100;
    M.metres.forEach((m) => { if (m.key === 'installation') { m.pu = sousTotal / 100; m.mt = inst; } if (m.key === 'aleas') { m.pu = (sousTotal + inst) / 100; m.mt = ale; } });
    M.sousTotal = sousTotal; M.total = sousTotal + inst + ale;
    return M;
  }
  function compute0(src) {
    const S = normalize(src);
    HY = S.hyp; GB = HY.gammaB;
    const T = TYPES[S.tablier.type], rail = S.usage === 'rail', u = S.usage;
    const warn = [], notes = [];
    const PT = profilEnTravers(S);
    const W = PT.W;
    const st = typeStatus(S.tablier.type, S.travees, u);
    if (st.k === 'hors') warn.push(T.nom + ' : portée maximale ' + frn(Math.max.apply(null, S.travees)) + ' m hors du domaine d’emploi usuel (' + T.dom[u].join('–') + ' m).');
    else if (st.k === 'lim') warn.push(T.nom + ' : portée en limite du domaine d’emploi usuel (' + T.dom[u].join('–') + ' m).');

    // hauteur
    const pd = predimH(S, T);
    let h = S.tablier.h > 0 ? S.tablier.h : pd.h;
    const sec = section(S, T, PT, h);
    h = sec.h;
    const hAuto = S.tablier.h > 0 ? false : true;
    if (!hAuto && S.tablier.h < pd.h * 0.85) warn.push('Hauteur imposée ' + fr(S.tablier.h, 2) + ' m nettement inférieure au prédimensionnement (' + fr(pd.h, 2) + ' m).');
    if (sec.info.profilMax) warn.push('PRP : hauteur supérieure au plus grand HEB (1000) — prévoir des HEM ou des PRS.');

    // implantation
    const tr = S.travees, n = tr.length, xs = [0];
    tr.forEach((L) => xs.push(rnd(xs[xs.length - 1] + L, 3)));
    const Ltot = xs[n], cont = S.tablier.continu && n > 1;
    let TR = null;
    if (S.trace.actif) {
      TR = traceCompute(S, h, xs, W, warn);
      TR.sup.forEach((s) => {
        if (s.H == null) return;
        if (s.kind === 'culee') S.culees.hauteurs[s.j === 0 ? 0 : 1] = clamp(s.H, 0.5, 15);
        else S.piles.hauteurs[s.j - 1] = clamp(s.H, 1, 60);
      });
      if (TR.biais != null) {
        if (TR.biais < 40) warn.push('Tracé : biais déduit de ' + fr(TR.biais, 1) + ' gr — franchissement très biais, pris égal à 40 gr pour le prédimensionnement ; vérifier le gisement de l’obstacle.');
        S.biais = clamp(TR.biais, 40, 100);
      }
    }
    const iso = !cont;
    const dab = aboutD(S), Ldeck = Ltot + 2 * dab;
    const surf = W * Ltot;
    if (cont && n > 2) {
      const Lint = Math.max.apply(null, tr.slice(1, -1)), rr = Math.max(tr[0], tr[n - 1]) / Lint;
      if (rr < 0.6) warn.push('Travées de rive courtes (' + fr((rr * 100), 0) + ' % de la travée centrale) : risque de soulèvement sur culées.');
      if (rr > 1.0) warn.push('Travées de rive plus longues que les travées centrales : rapport 0,75 à 0,85 recommandé pour un tablier continu.');
    }
    if (S.biais < 70) warn.push('Biais de ' + frn(S.biais) + ' grades : le prédimensionnement suppose un biais modéré (≥ 70 gr) ; étude spécifique des réactions d’appui nécessaire.');
    if (T.famille === 'mixte' && W > (rail ? 13 : 14)) warn.push('Bipoutre de ' + fr(W, 2) + ' m de large : au-delà de ~14 m, envisager pièces de pont, multipoutre ou caisson.');

    // charges permanentes
    const gStruct = GB * (sec.Abet + sec.Aprefa) + (sec.kgCharp + sec.kgProf) * 9.81 / 1000;
    const sup = superstructures(S, PT);
    const gEnt = T.famille === 'poutres' ? GB * (sec.nbPoutres - 1) * (sec.entraxe - sec.info.b0) * (sec.info.hb - 0.2) * 0.25 * 2 * n / Ltot : 0;
    const g = gStruct + sup.g + gEnt;
    const cb = combos(S);

    // longueur déterminante (Φ ferroviaire)
    const Lm = Ltot / n, kPhi = n >= 5 ? 1.5 : [1, 1, 1.2, 1.3, 1.4][n];
    const LPhi = cont ? kPhi * Lm : Math.max.apply(null, tr);

    // lignes d'appui
    const indep = iso && !S.tablier.dalleContinuite && n > 1;
    /* modules : tablier tronçonné par des joints de chaussée intermédiaires sur les piles S.tablier.modules (ex. 3 + 3 + 3 travées) */
    const modJ = new Set(indep ? [] : (S.tablier.modules || []).filter((j) => j > 0 && j < n));
    const cuts = [0].concat(Array.from(modJ).sort((a, b) => a - b), [n]);
    const modules = cuts.slice(0, -1).map((a, k) => ({ a, b: cuts[k + 1], x0: xs[a], x1: xs[cuts[k + 1]], L: xs[cuts[k + 1]] - xs[a] }));
    const modOf = (j, side) => modules.find((m) => (side === 'G' ? m.b === j : side === 'D' ? m.a === j : j >= m.a && j <= m.b && (j > m.a || j === 0)) ) || modules.find((m) => j >= m.a && j <= m.b);
    // déplacement horizontal : dilatation ΔT × 1e-5 + retrait et fluage (béton) ou retrait de la dalle seule (mixte)
    const xFix = Ltot / 2, epsU = HY.dT * 1e-5 + (T.famille === 'mixte' ? 0.5 : 1) * HY.retrait * 1e-4;
    const lines = [];
    const kExc = HY.kExc > 0 ? HY.kExc : (T.famille === 'poutres' || T.famille === 'mixte' ? 1.5 : 1.3);
    const nbB = sec.bear.length;
    const Lsup = Math.max(2.5, (Math.max.apply(null, sec.bear) - Math.min.apply(null, sec.bear)) + 1.2);
    const mkLine = (j, side, x, Lg, Ld) => {
      const md = modOf(j, side), kc = cont ? kCont(j - md.a, md.b - md.a, md.b - md.a > 1) : kCont(j, n, cont);
      const G = g * (Lg + Ld) / 2 * kc;
      const tq = trafic(S, PT, Lg, Ld, kc, g, { LPhi });
      const Q = tq.Q;
      const els = G + cb.els * Q, elu = cb.gG * G + cb.gQ * Q;
      const ux = (indep ? (Lg || Ld) / 2 : Math.abs(x - (md.x0 + md.x1) / 2)) * epsU * 1000; // mm (point fixe au milieu du module)
      const Rb = (G + cb.els * Q * kExc) / nbB;
      const app = appareil(Rb, ux);
      return { j, side, x, Lg, Ld, kc, G, Q, els, elu, det: tq.det, ux, nb: nbB, Rb, app };
    };
    for (let j = 0; j <= n; j++) {
      const Lg = j > 0 ? tr[j - 1] : 0, Ld = j < n ? tr[j] : 0;
      if ((cont && !modJ.has(j)) || j === 0 || j === n) lines.push(mkLine(j, j === 0 ? 'D' : j === n ? 'G' : 'C', xs[j], Lg, Ld));
      else { lines.push(mkLine(j, 'G', xs[j] - 0.45, Lg, 0)); lines.push(mkLine(j, 'D', xs[j] + 0.45, 0, Ld)); }
    }

    // appuis
    const supports = [];
    for (let j = 0; j <= n; j++) {
      const isC = j === 0 || j === n, Lg = j > 0 ? tr[j - 1] : 0, Ld = j < n ? tr[j] : 0;
      const L_ = lines.filter((l) => l.j === j);
      const G = sum(L_.map((l) => l.G));
      const tq = L_.length > 1 ? trafic(S, PT, Lg, Ld, 1, g, { LPhi }) : { Q: L_[0].Q, det: L_[0].det };
      const Q = tq.Q;
      const H = isC ? S.culees.hauteurs[j === 0 ? 0 : 1] : S.piles.hauteurs[j - 1];
      const twoLines = L_.length > 1;
      const Sx = isC ? culeeS(S, j === 0 ? 0 : 1) : S;
      const geo = isC ? culeeGeom(Sx, h, H, W, Lsup, iso, PT, j === 0 ? 'G' : 'D') : pileGeom(S, H, Lsup, twoLines, W);
      const Gapp = GB * geo.V;
      const N = G + Q + Gapp; // ELS caractéristique en tête de fondation
      const mode = isC ? Sx.fond.culees : S.fond.piles;
      let fo;
      if (isC && mode === 'pieux' && geo.type === 'enterree' && !geo.colonnes) {
        fo = fondation(Sx, N, geo.sommier.b, W, 'pieux', { min: 3, uneRangee: true, sansMassif: true, ov: Sx.culees.fdim, ys: Sx.culees.pieuxPos });
        if (fo.Lx > geo.sommier.b + 1e-6) { // sommier élargi pour deux rangées de pieux
          const sp = geo.parts.find((p) => /^(Sommier|Chevêtre)/.test(p.des)), b0 = geo.sommier.b;
          geo.sommier.b = fo.Lx;
          if (sp) { sp.V *= fo.Lx / b0; if (sp.d) sp.d = [sp.d[0], fo.Lx].concat(sp.d.slice(2)); sp.des = 'Sommier ' + fr(fo.Lx, 2) + ' × ' + fr(geo.sommier.h, 2) + ' m (2 rangées de pieux)'; }
          geo.V = sum(geo.parts.map((p) => p.V));
        }
      } else if (!isC && geo.fut && geo.fut.paires && S.piles.massifs !== false && (() => {
        const fu = geo.fut, np = fu.n / 2, c = []; for (let k = 0; k < np; k++) c.push((fu.pos[2 * k] + fu.pos[2 * k + 1]) / 2);
        const sub = fondation(S, N / np, fu.D, fu.s + fu.b, mode, { min: 2, colonnes: true, ov: S.piles.fdim });
        const Ls = mode === 'pieux' ? sub.Ly : sub.L, dmin = np > 1 ? Math.min(...c.slice(1).map((x, i) => x - c[i])) : Infinity;
        geo._split = Ls <= dmin - 0.5 ? { sub, c } : null;      // massifs séparés seulement s'ils ne se chevauchent pas
        return !!geo._split;
      })()) {
        /* fûts par paires (KLE, LGV lot 10) : un massif par paire, chacun dimensionné pour sa part de la descente de charges */
        const np = geo.fut.n / 2, sub = geo._split.sub, centers = geo._split.c;
        delete geo._split;
        fo = Object.assign({}, sub, {
          split: { n: np, centers }, V: sub.V * np, coff: sub.coff * np, prop: sub.prop * np, fouilles: sub.fouilles * np,
          n: (sub.n || 0) * np, mlPieux: (sub.mlPieux || 0) * np, Vp: (sub.Vp || 0) * np,
        });
      } else fo = fondation(Sx, N, geo.lx, geo.ly, mode, {
        min: 4, excentre: isC, colonnes: (geo.fut && geo.fut.kind === 'colonnes') || !!geo.colonnes,
        Bmin: isC ? Math.max(r10(0.65 * geo.Ht), geo.Bmin || 0) : 0,    // semelle de culée (poussée des terres) : ≈ 0,65 Ht (PRO2334 : 7,00 m)
        ov: isC ? Sx.culees.fdim : S.piles.fdim,
      });
      if (fo.mode === 'superficielle' && fo.q / 1000 > S.fond.sigma * 1.001) warn.push((isC ? 'Culée C' : 'Pile P') + j + ' : contrainte sous semelle ' + fr(fo.q / 1000, 3) + ' MPa > ' + fr(S.fond.sigma, 2) + ' MPa admissible.');
      if (fo.mode === 'pieux' && fo.Npieu > fo.Q * 1.001) warn.push((isC ? 'Culée C' : 'Pile P') + j + ' : effort par pieu ' + fr(fo.Npieu / 1000, 2) + ' MN > ' + fr(fo.Q / 1000, 2) + ' MN admissible.');
      if (fo.mode === 'superficielle' && Math.max(fo.B, fo.L * (isC ? 0 : 0.6)) > 10) warn.push((isC ? 'Culée ' : 'Pile ') + (isC ? 'C' + j : 'P' + j) + ' : semelle de ' + fr(fo.B, 1) + ' m — fondations profondes à envisager (σ adm = ' + S.fond.sigma + ' MPa).');
      if (!isC && H > 25) warn.push('Pile P' + j + ' de ' + frn(H) + ' m : piles hautes, vérifier flambement, effets du second ordre et séisme.');
      supports.push({
        j, id: isC ? 'C' + j : 'P' + j, kind: isC ? 'culee' : 'pile', x: xs[j], Lg, Ld, H, G, Q, det: tq.det,
        els: G + cb.els * Q, elu: cb.gG * G + cb.gQ * Q, Gapp, N, geo, fo, lines: L_,
      });
    }

    // joints
    const joints = [];
    const jt = (x, Wmm, lab) => joints.push(Object.assign({ x, W: Wmm, lab }, rail ? { des: 'Couvre-joint de dalle (ferroviaire)', pu: 0.4 } : jointType(Wmm)));
    if (indep) {
      for (let j = 0; j <= n; j++) {
        const Lj = (j > 0 ? tr[j - 1] : 0) + (j < n ? tr[j] : 0);
        jt(j === 0 ? -dab : j === n ? Ltot + dab : xs[j], Math.ceil(Lj * epsU * 1000 / 5) * 5, (j === 0 || j === n ? 'C' : 'P') + j);
      }
    } else {   // joints aux culées et sur les piles de joint des modules
      const uxm = (m) => m.L / 2 * epsU * 1000;
      jt(-dab, Math.ceil(2 * uxm(modules[0]) / 5) * 5, 'C0');
      modules.slice(1).forEach((m, k) => jt(xs[m.a], Math.ceil(2 * (uxm(modules[k]) + uxm(m)) / 5) * 5, 'P' + m.a));
      jt(Ltot + dab, Math.ceil(2 * uxm(modules[modules.length - 1]) / 5) * 5, 'C' + n);
    }
    if (rail) {
      const LT_ = indep ? Math.max.apply(null, tr) : Ltot / 2, lim = T.famille === 'mixte' ? 60 : 90;
      if (LT_ > lim) notes.push('Longueur dilatable ' + fr(LT_, 0) + ' m > ' + lim + ' m (EN 1991-2 § 6.5.4.4) : appareils de dilatation de voie ou étude d’interaction voie-ouvrage nécessaires.');
    }

    // ───────── Métrés ─────────
    const M = [], P = S.prix;
    /* rows : détail du calcul de la quantité — { p: partie, t: désignation, f: facteurs (quantité = produit), o: mode de calcul } */
    const add = (lot, code, des, uu, q, key, coef, rows) => {
      if (!(q > 1e-9)) return;
      const pu = key ? P[key] * (coef || 1) : 0;
      M.push({ lot, code, des, u: uu, q, key, pu, mt: q * pu, rows: rows || [{ t: des, f: [q] }] });
    };
    const nbF = (f) => (f.split ? f.split.n : 1), aP = (f) => Math.PI * f.D * f.D / 4;
    // 1. tablier
    const LT = '1. Tablier';
    if (T.famille === 'poutres') {
      const Lp = sum(tr.map((L) => L + 0.8)), Vp = sec.Aprefa * Lp;
      const Vh = sec.Abet * Ldeck;
      const Ve = (sec.nbPoutres - 1) * (sec.entraxe - sec.info.b0) * (sec.info.hb - 0.2) * 0.25 * 2 * n;
      const nP = sec.nbPoutres, fE = [nP - 1, sec.entraxe - sec.info.b0, sec.info.hb - 0.2, 0.25, 2, n];
      const oE = '(Nbre poutres − 1) × (entraxe − b0) × (hauteur − 0,20) × ép. 0,25 × 2 abouts × Nbre travées';
      const rT = (k, t) => tr.map((L, i) => ({ p: 'Travée ' + (i + 1), t, f: [k, L + 0.8], o: t.split(' : ')[1] || '' }));
      add(LT, '1.1', 'Béton des poutres préfabriquées (' + nP + ' × ' + n + ' poutres)', 'm³', Vp, 'betonPref', 0,
        rT(sec.Aprefa, 'Poutres préfabriquées : section des ' + nP + ' poutres (m²) × longueur (L + 0,80)'));
      add(LT, '1.2', 'Béton d’hourdis et entretoises d’about', 'm³', Vh + Ve, 'betonTab', 0, [{ p: 'Tablier', t: 'Hourdis et superstructure béton', f: [sec.Abet, Ldeck], o: 'section (m²) × longueur du tablier' }]
        .concat(Ve > 0 ? [{ p: 'Abouts', t: 'Entretoises d’about', f: fE, o: oE }] : []));
      add(LT, '1.3', 'Coffrage des poutres (moules)', 'm²', sec.coffPrefa * Lp, 'coffSoigne', 0, rT(sec.coffPrefa, 'Moules : périmètre coffré des ' + nP + ' poutres (m²/m) × longueur (L + 0,80)'));
      add(LT, '1.4', 'Coffrage d’hourdis, entretoises et abouts', 'm²', sec.coff * Ldeck + 2 * Ve / 0.25, 'coffOrd', 0, [{ p: 'Tablier', t: 'Hourdis, rives et prédalles', f: [sec.coff, Ldeck], o: 'développé coffré (m²/m) × longueur du tablier' }]
        .concat(Ve > 0 ? [{ p: 'Abouts', t: 'Entretoises d’about, 2 faces', f: [2].concat(fE.filter((x, i) => i !== 3)), o: '2 faces × (Nbre − 1) × (entraxe − b0) × (h − 0,20) × 2 × Nbre travées' }] : []));
      add(LT, '1.5', 'Aciers passifs', 'kg', Vp * T.ratio[u] + (Vh + Ve) * T.ratioH[u], 'acierHA', 0, [{ p: 'Poutres', t: 'Béton des poutres × ratio', f: [Vp, T.ratio[u]], o: 'm³ × kg/m³' }, { p: 'Hourdis', t: 'Béton d’hourdis et entretoises × ratio', f: [Vh + Ve, T.ratioH[u]], o: 'm³ × kg/m³' }]);
      add(LT, '1.6', 'Précontrainte', 'kg', Vp * T.prec[u], 'prec', 0, [{ p: 'Poutres', t: 'Béton des poutres × ratio de précontrainte', f: [Vp, T.prec[u]], o: 'm³ × kg/m³' }]);
    } else {
      const V = sec.Abet * Ldeck;
      const nD = T.famille === 'mixte' ? 'Hourdis' : 'Dalle';
      add(LT, '1.1', 'Béton de ' + (T.famille === 'mixte' ? 'hourdis' : 'dalle'), 'm³', V, 'betonTab', 0, [{ p: 'Tablier', t: nD + ' : section transversale × longueur', f: [sec.Abet, Ldeck], o: 'section (m²) × longueur du tablier' }]);
      add(LT, '1.2', 'Coffrage ' + (T.famille === 'prp' ? '(intrados en coffrage perdu, rives)' : 'd’intrados et de rives'), 'm²', sec.coff * Ldeck + 2 * sec.Abet, T.famille === 'prp' ? 'coffOrd' : 'coffSoigne', 0,
        [{ p: 'Tablier', t: 'Intrados et rives', f: [sec.coff, Ldeck], o: 'développé coffré (m²/m) × longueur' }, { p: 'Abouts', t: 'Faces d’about', f: [2, sec.Abet], o: '2 × section' }]);
      add(LT, '1.3', 'Aciers passifs', 'kg', V * T.ratio[u], 'acierHA', 0, [{ p: 'Tablier', t: 'Béton × ratio', f: [V, T.ratio[u]], o: 'm³ × kg/m³' }]);
      if (T.prec[u] > 0) add(LT, '1.4', 'Précontrainte longitudinale', 'kg', V * T.prec[u], 'prec', 0, [{ p: 'Tablier', t: 'Béton × ratio de précontrainte', f: [V, T.prec[u]], o: 'm³ × kg/m³' }]);
      if (sec.kgProf > 0) add(LT, '1.5', 'Poutrelles ' + sec.info.profil + ' (' + sec.info.nbProfils + ' u, e = ' + fr(sec.info.espacement, 2) + ' m)', 'kg', sec.kgProf * (Ltot + 2 * 0.4), 'profiles', 0, [{ p: 'Tablier', t: 'Poutrelles ' + sec.info.profil, f: [sec.kgProf, Ltot + 0.8], o: 'kg/m × (longueur + 0,80)' }]);
      if (sec.kgCharp > 0) add(LT, '1.5', 'Charpente métallique (' + sec.info.kgm2 + ' kg/m², ratio statistique)', 'kg', sec.kgCharp * (Ltot + 2 * 0.4), 'charpente', 0, [{ p: 'Tablier', t: 'Charpente', f: [sec.kgCharp, Ltot + 0.8], o: 'kg/m × (longueur + 0,80)' }]);
    }
    // 2. piles, 3. culées
    const lotPart = (lot, code, sp, sups) => {
      const pp = [].concat.apply([], sups.map((s) => s.geo.parts.filter((p) => p.V > 1e-9 || p.coff > 1e-9).map((p) => ({ s: s.id, p }))));
      const V = sum(pp.map((x) => x.p.V)), C = sum(pp.map((x) => x.p.coff)), A = sum(pp.map((x) => x.p.V * x.p.ratio));
      add(lot, code + '.1', 'Béton ' + sp, 'm³', V, 'betonApp', 0, pp.filter((x) => x.p.V > 1e-9).map((x) => ({ p: x.s, t: x.p.des, f: x.p.d || [x.p.V], o: x.p.d ? x.p.dn || 'Nbre × longueur × largeur × hauteur' : 'volume de la pièce (forme non prismatique)' })));
      add(lot, code + '.2', 'Coffrage ' + sp, 'm²', C, 'coffSoigne', 0, pp.filter((x) => x.p.coff > 1e-9).map((x) => ({ p: x.s, t: x.p.des, f: [x.p.coff], o: 'développé des faces coffrées' })));
      add(lot, code + '.3', 'Aciers ' + sp, 'kg', A, 'acierHA', 0, pp.filter((x) => x.p.V > 1e-9).map((x) => ({ p: x.s, t: x.p.des, f: [x.p.V, x.p.ratio], o: 'm³ × ratio kg/m³' })));
    };
    const piles = supports.filter((s) => s.kind === 'pile'), culees = supports.filter((s) => s.kind === 'culee');
    if (piles.length) lotPart('2. Piles', '2', 'des piles (' + piles.length + ')', piles);
    lotPart('3. Culées', '3', 'des culées', culees);
    if (!rail) add('3. Culées', '3.4', 'Remblai technique contigu', 'm³', sum(culees.map((c) => c.geo.Vrem)), 'remblaiT', 0,
      culees.map((c) => ({ p: c.id, t: 'Remblai technique derrière la culée', f: c.geo.remD, o: 'coef. (0,5 culée enterrée) × largeur × hauteur × longueur max(3 ; 0,6 H)' })));
    // 4. fondations
    const FO = '4. Fondations', fos = supports.map((s) => s.fo);
    const sF = supports.filter((s) => s.fo.V > 1e-9), dBL = (f) => (f.mode === 'pieux' ? [f.Lx, f.Ly] : [f.B, f.L]);
    const nSem = (s) => (s.fo.mode === 'pieux' ? 'Massif sur pieux ' : 'Semelle ') + dBL(s.fo).map((v) => fr(v, 2)).join(' × ') + ' × ' + fr(s.fo.e, 2) + ' m' + (s.fo.split ? ' (' + s.fo.split.n + ' massifs)' : '');
    add(FO, '4.1', 'Fouilles', 'm³', sum(fos.map((f) => f.fouilles)), 'fouilles', 0, sF.map((s) => { const [a, b] = dBL(s.fo); return { p: s.id, t: 'Fouille de ' + nSem(s).toLowerCase(), f: [nbF(s.fo), a + 1, b + 1, s.fo.e + 0.6], o: 'Nbre × (B + 1,00) × (L + 1,00) × (e + 0,60)' }; }));
    add(FO, '4.2', 'Béton de propreté', 'm³', sum(fos.map((f) => f.prop)), 'betonProp', 0, sF.map((s) => ({ p: s.id, t: 'Propreté sous ' + nSem(s).toLowerCase(), f: [nbF(s.fo)].concat(dBL(s.fo), [0.10]), o: 'Nbre × B × L × ép. 0,10' })));
    add(FO, '4.3', 'Béton de semelles et massifs', 'm³', sum(fos.map((f) => f.V)), 'betonFond', 0, sF.map((s) => ({ p: s.id, t: nSem(s), f: [nbF(s.fo)].concat(dBL(s.fo), [s.fo.e]), o: 'Nbre × B × L × e' })));
    add(FO, '4.4', 'Coffrage de semelles et massifs', 'm²', sum(fos.map((f) => f.coff)), 'coffOrd', 0, sF.map((s) => ({ p: s.id, t: nSem(s), f: [nbF(s.fo), 2 * sum(dBL(s.fo)), s.fo.e], o: 'Nbre × périmètre 2 (B + L) × e' })));
    add(FO, '4.5', 'Aciers de semelles et massifs', 'kg', sum(fos.map((f) => f.V * f.ratio)), 'acierHA', 0, sF.map((s) => ({ p: s.id, t: nSem(s), f: [s.fo.V, s.fo.ratio], o: 'm³ × ratio kg/m³' })));
    const pFo = fos.filter((f) => f.mode === 'pieux');
    if (pFo.length) {
      const D = S.fond.diam, ml = sum(pFo.map((f) => f.mlPieux));
      const sP = supports.filter((s) => s.fo.mode === 'pieux');
      add(FO, '4.6', 'Pieux forés Ø ' + fr(D, 2) + ' m (' + sum(pFo.map((f) => f.n)) + ' u × ' + frn(S.fond.long) + ' m)', 'ml', ml, 'pieu', (D / 1.0) ** 1.4, sP.map((s) => ({ p: s.id, t: s.fo.n + ' pieux Ø ' + fr(s.fo.D, 2) + ' m', f: [s.fo.n, s.fo.Lp], o: 'Nbre × longueur' })));
      add(FO, '4.7', 'Aciers de pieux (80 kg/m³)', 'kg', sum(pFo.map((f) => f.Vp)) * 80, 'acierHA', 0, sP.map((s) => ({ p: s.id, t: s.fo.n + ' pieux Ø ' + fr(s.fo.D, 2) + ' m', f: [s.fo.n, aP(s.fo), s.fo.Lp, 80], o: 'Nbre × π D²/4 × longueur × 80 kg/m³' })));
    }
    // 5. équipements
    const EQ = '5. Équipements';
    const nApp = sum(lines.map((l) => l.nb)), dm3 = sum(lines.map((l) => l.nb * l.app.dm3));
    const r2 = (t) => [{ p: 'Tablier', t, f: [2, Ldeck], o: '2 rives × longueur du tablier' }];
    add(EQ, '5.1', 'Appareils d’appui en élastomère fretté (' + nApp + ' u)', 'dm³', dm3, 'elasto', 0, lines.map((l) => ({ p: (l.j === 0 || l.j === n ? 'C' : 'P') + l.j + (l.side === 'C' ? '' : ' ' + l.side), t: 'Appareils ' + (l.app.des || ''), f: [l.nb, l.app.dm3], o: 'Nbre × volume unitaire (dm³)' })));
    joints.forEach((jj, i) => add(EQ, '5.2.' + (i + 1), (rail ? jj.des : jj.des + ' — souffle ' + jj.W + ' mm') + ' (' + jj.lab + ')', 'ml', W, 'joint', jj.pu, [{ p: jj.lab, t: 'Joint sur la largeur du tablier', f: [W], o: 'largeur du tablier' }]));
    if (S.equip.etancheite) add(EQ, '5.3', 'Étanchéité', 'm²', W * Ldeck, 'etanch', 0, [{ p: 'Tablier', t: 'Surface du tablier', f: [W, Ldeck], o: 'largeur × longueur' }]);
    if (!rail && S.equip.revetement > 0) add(EQ, '5.4', 'Enrobés ép. ' + fr((S.equip.revetement * 100), 0) + ' cm', 'm²', PT.roulable * Ldeck, 'enrobe', 0, [{ p: 'Tablier', t: 'Chaussée', f: [PT.roulable, Ldeck], o: 'largeur roulable × longueur' }]);
    if (!rail && S.equip.retenue !== 'GC') add(EQ, '5.5', S.equip.retenue === 'BN4' ? 'Barrières BN4' : 'Glissières en béton adhérent (GBA)', 'ml', 2 * Ldeck, 'retenue', S.equip.retenue === 'GBA' ? 1.2 : 1, r2('Dispositif de retenue'));
    if (rail || S.equip.retenue === 'GC') add(EQ, '5.5', 'Garde-corps', 'ml', 2 * Ldeck, 'gardeCorps', 0, r2('Garde-corps'));
    if (S.equip.corniches) add(EQ, '5.6', 'Corniches', 'ml', 2 * Ldeck, 'corniche', 0, r2('Corniches'));
    if (!rail && S.equip.gargouilles) add(EQ, '5.7', 'Gargouilles', 'u', 2 * Math.ceil(Ldeck / 12), 'gargouille', 0, [{ p: 'Tablier', t: 'Une gargouille tous les 12 m par rive', f: [2, Math.ceil(Ldeck / 12)], o: '2 rives × arrondi sup. (longueur / 12)' }]);
    if (rail) {
      add(EQ, '5.8', 'Ballast (ép. 0,60 m)', 'm³', Math.max(0, W - 2.4) * 0.60 * Ldeck, 'ballast');
      add(EQ, '5.9', 'Caniveaux à câbles', 'ml', 2 * Ldeck, 'caniveau');
    }
    const sousTotal = sum(M.map((m) => m.mt));
    const inst = sousTotal * P.installation / 100;
    M.push({ lot: '6. Divers', code: '6.1', des: PRIX.installation.des, u: '%', q: P.installation, key: 'installation', pu: sousTotal / 100, mt: inst });
    const ale = (sousTotal + inst) * P.aleas / 100;
    M.push({ lot: '6. Divers', code: '6.2', des: PRIX.aleas.des, u: '%', q: P.aleas, key: 'aleas', pu: (sousTotal + inst) / 100, mt: ale });
    const total = sousTotal + inst + ale;

    // récapitulatifs
    const lots = [];
    M.forEach((m) => { let L = lots.find((l) => l.lot === m.lot); if (!L) lots.push(L = { lot: m.lot, mt: 0 }); L.mt += m.mt; });
    const isBet = (m) => m.u === 'm³' && /^Béton/.test(m.des) && !/propreté/.test(m.des);
    const kpi = {
      Ltot, W, surf, h, nbTravees: n,
      beton: sum(M.filter(isBet).map((m) => m.q)),
      acier: sum(M.filter((m) => m.key === 'acierHA').map((m) => m.q)),
      prec: sum(M.filter((m) => m.key === 'prec').map((m) => m.q)),
      metal: sum(M.filter((m) => m.key === 'charpente' || m.key === 'profiles').map((m) => m.q)),
      total, parM2: total / surf,
    };
    kpi.betonTab = sum(M.filter((m) => m.lot === LT && isBet(m)).map((m) => m.q));
    kpi.epEq = kpi.betonTab / (W * Ldeck);

    notes.push('Descente de charges estimée : lignes d’influence triangulaires, coefficients de continuité forfaitaires (rive 0,8 ; 1er appui intermédiaire 1,12 à 1,25).');
    notes.push('Effort par appareil d’appui majoré de ×' + fr(kExc, 1) + ' sur la part d’exploitation (excentrement transversal).');
    notes.push('Déplacements des appareils et souffle des joints : ΔT = ±' + frn(HY.dT) + ' °C, retrait et fluage ' + frn(HY.retrait) + '×10⁻⁴.');
    notes.push('Non pris en compte à ce stade : séisme (RPOA 2005, a = ' + fr(HY.seismeA, 2) + ' g, ouvrage ' + { strategique: 'stratégique', important: 'important', courant: 'courant' }[HY.seismeClasse] + '), freinage, vent, poussée des terres, gradient thermique, phasage.');

    return {
      S, T, PT, W, h, hAuto, pd, sec, st, xs, Ltot, Ldeck, dab, cont, iso, surf, g, gStruct, gEnt, sup, cb, LPhi,
      lines, supports, joints, modules, metres: M, lots, sousTotal, total, kpi, warn, notes, Lsup, trace: TR,
    };
  }

  /* ───────── Bordereau des prix — détail estimatif (BPDE), présentation KLE (PK145 Oued Adroum, déc. 2025) ─────────
     rubriques 100 travaux généraux, 200 terrassements, 300 appuis, 350 fondations profondes, 400 tablier, 500 équipements ;
     quantités tirées de l'ouvrage calculé ; prix unitaires HT (MAD) du modèle, modifiables (S.bpde[n° de prix]). */
  const BPDE_PU = { 101: 400000, 102: 40000, 201: 50, 202: 50, 203: 100, 301: 800, 302: 800, 303: 1500, 304: 150, 305: 180, 306: 14, 307: 20,
    351: 2500, 352: 1500, 353: 14, 354: 1500, 355: 60, 401: 1500, 402: 180, 403: 14, 404: 60, 405: 42, 406: 50000, 407: 18000, 408: 150,
    501: 750, 502: 5000, 503: 4000, 504: 120, 505: 150, 506: 150, 507: 120, 508: 800, 509: 1000, 510: 1800, 511: 600, 512: 150 };
  function bpde(M) {
    const S = M.S, ov = S.bpde || {}, mt = M.metres, rail = S.usage === 'rail';
    /* chaque prix porte le détail de sa quantité (rows : facteurs dont le produit donne la quantité partielle) — repris dans l'export Excel */
    const pr = (f) => f.reduce((a, b) => a * b, 1);
    const rq = (re, lot, u) => [].concat.apply([], mt.filter((m) => (!lot || m.lot.startsWith(lot)) && (!u || m.u === u) && re.test(m.des)).map((m) => (m.rows || [{ t: m.des, f: [m.q] }]).map((r) => Object.assign({ src: m.code }, r))));
    const sq = (rows) => sum(rows.map((r) => pr(r.f)));
    const R = [], add = (n, des, u, rows) => {
      rows = (Array.isArray(rows) ? rows : [{ t: des, f: [rows] }]).filter((r) => r.f.every((x) => isFinite(x)) && Math.abs(pr(r.f)) > 1e-9);
      const qte = sq(rows); if (!(qte > 1e-9)) return;
      const pu = ov[n] > 0 ? ov[n] : BPDE_PU[n]; R.push({ n, des, u, q: qte, pu, def: BPDE_PU[n], mt: qte * pu, rows });
    };
    const sups = M.supports, Ld = M.Ldeck, W = M.W, nbF = (f) => (f.split ? f.split.n : 1);
    const rF = rq(/^Fouilles/, '4.', 'm³'), rSem = rq(/^Béton de semelles/, '4.', 'm³'), rProp = rq(/propreté/, '4.', 'm³');
    const rGros = sups.filter((s) => s.geo.gros > 0 && s.fo.mode !== 'pieux').map((s) => ({ p: s.id, t: 'Gros béton sous semelle, ép. ' + fr(s.geo.gros, 2) + ' m', f: [nbF(s.fo), s.fo.B + 1.0, s.fo.L + 1.0, s.geo.gros], o: 'Nbre × (B + 1,00) × (L + 1,00) × épaisseur' }));
    const neg = (rows, t) => rows.map((r) => Object.assign({}, r, { t: 'À déduire : ' + (t || r.t), f: [-1].concat(r.f), o: '− ' + (r.o || '') }));
    const rOrd = rq(/^Coffrage de semelles/, '4.', 'm²'), rCul = rq(/^Coffrage des culées/, '', 'm²');
    // 100
    add(101, 'Installation et repli du chantier', 'F', [{ t: 'Forfait', f: [1] }]); add(102, 'Signalisation temporaire et définitive', 'F', [{ t: 'Forfait', f: [1] }]);
    // 200
    add(201, 'Déblai des fouilles yc blindage', 'm³', rF);
    if (sq(rF) - sq(rSem) - sq(rProp) - sq(rGros) > 0) add(202, 'Remblai des fouilles', 'm³', rF.map((r) => Object.assign({}, r, { t: 'Déblai : ' + r.t })).concat(neg(rSem), neg(rProp), neg(rGros)));
    add(203, 'Remblai contigu', 'm³', rq(/Remblai technique/, '', 'm³'));
    // 300
    add(301, 'Béton de propreté', 'm³', rProp); add(302, 'Gros béton', 'm³', rGros);
    add(303, 'Béton ' + (S.hyp.betonApp || 'C30/37'), 'm³', rq(/^Béton des (piles|culées)/, '', 'm³').concat(rSem));
    add(304, 'Coffrage ordinaire', 'm²', rOrd); add(305, 'Coffrage soigné', 'm²', rq(/^Coffrage des (piles|culées)/, '', 'm²'));
    add(306, 'Aciers HA', 'Kg', rq(/^Aciers (des piles|des culées|de semelles)/, '', 'kg'));
    add(307, 'Badigeonnage', 'm²', rOrd.map((r) => Object.assign({}, r, { t: 'Parements enterrés : ' + r.t }))
      .concat(rCul.map((r) => Object.assign({}, r, { t: 'Parements enterrés des culées (35 %) : ' + r.t, f: [0.35].concat(r.f), o: '0,35 × ' + (r.o || '') }))));
    // 350 fondations profondes
    const sP = sups.filter((s) => s.fo.mode === 'pieux');
    if (sP.length) {
      const rML = rq(/^Pieux forés/, '4.', 'ml');
      add(351, 'Forage et bétonnage des pieux Ø' + fr(S.fond.diam, 2) + ' m', 'm', rML);
      add(352, 'Béton des pieux', 'm³', sP.map((s) => ({ p: s.id, t: s.fo.n + ' pieux Ø ' + fr(s.fo.D, 2) + ' m', f: [s.fo.n, Math.PI * s.fo.D * s.fo.D / 4, s.fo.Lp], o: 'Nbre × π D²/4 × longueur' })));
      add(353, 'Aciers des pieux', 'Kg', rq(/^Aciers de pieux/, '4.', 'kg'));
      add(354, 'Recépage des pieux', 'U', sP.map((s) => ({ p: s.id, t: 'Pieux', f: [s.fo.n], o: 'Nbre' })));
      add(355, 'Auscultation sonique des pieux', 'm', rML.map((r) => Object.assign({}, r, { t: '3 tubes par pieu : ' + r.t, f: [3].concat(r.f), o: '3 tubes × ' + (r.o || '') })));
    }
    // 400 tablier
    add(401, 'Béton ' + (S.hyp.betonTab || 'C35/45'), 'm³', rq(/^Béton/, '1.', 'm³'));
    add(402, 'Coffrage soigné', 'm²', rq(/^Coffrage/, '1.', 'm²')); add(403, 'Aciers HA', 'Kg', rq(/^Aciers/, '1.', 'kg'));
    add(404, 'Précontrainte', 'Kg', rq(/^Précontrainte/, '1.', 'kg')); add(405, 'Charpente métallique / poutrelles', 'Kg', rq(/(Charpente|Poutrelles|profilés)/i, '1.', 'kg'));
    const PM = M.hyb ? M.hyb.filter((h) => h.T.famille === 'poutres').map((h) => ({ sec: h.sec, nt: h.b - h.a, L: h.sub.Ldeck, p: 'Module ' + (h.k + 1) }))
      : M.T.famille === 'poutres' ? [{ sec: M.sec, nt: M.S.travees.length, L: Ld, p: 'Tablier' }] : [];
    if (PM.length) {
      add(406, 'Atelier de préfabrication des poutres', 'F', [{ t: 'Forfait', f: [1] }]);
      add(407, 'Mise en place des poutres préfabriquées', 'U', PM.map((q) => ({ p: q.p, t: q.sec.bear.length + ' poutres par travée × ' + q.nt + ' travées', f: [q.sec.bear.length, q.nt], o: 'Nbre de poutres × Nbre de travées' })));
      add(408, 'Préfabrication et mise en place des prédalles', 'm²', PM.map((q) => ({ p: q.p, t: 'Largeur hors tables de poutres × longueur', f: [Math.max(0, W - ((q.sec.info || {}).btab || 0) * q.sec.bear.length), q.L], o: '(largeur − Nbre × largeur de table) × longueur' })));
    }
    // 500 équipements
    add(501, 'Appareils d’appui en élastomère fretté (yc bossage)', 'dm³', rq(/^Appareils d/, '5.', 'dm³'));
    M.joints.forEach((jj) => add(502, 'Joints de chaussée souffle ' + jj.W + ' (' + jj.lab + ')', 'm', [{ p: jj.lab, t: 'Largeur du tablier', f: [W], o: 'largeur' }]));
    const tG = S.profil.trottoirG || 0, tD = S.profil.trottoirD || 0;
    if (!rail) add(503, 'Joints de trottoir', 'm', [{ p: 'Tablier', t: M.joints.length + ' joints × largeur des trottoirs', f: [M.joints.length, tG + tD], o: 'Nbre de joints × (trottoir G + trottoir D)' }]);
    add(504, 'Etanchéité sur ouvrage', 'm²', rq(/^Étanchéité/, '5.', 'm²')); add(505, 'Revêtement sur ouvrage', 'm²', rq(/^Enrobés/, '5.', 'm²'));
    const r2 = (t) => [{ p: 'Tablier', t, f: [2, Ld], o: '2 rives × longueur du tablier' }];
    if (!rail) { add(506, 'Corps de trottoir', 'm²', [{ p: 'Tablier', t: 'Trottoirs G + D × longueur', f: [tG + tD, Ld], o: '(trottoir G + trottoir D) × longueur' }]); add(507, 'Bordures de trottoir', 'm', r2('Bordures')); }
    add(508, 'Corniches préfabriquées yc contre corniche', 'm', rq(/^Corniches/, '5.', 'ml'));
    add(509, 'Garde-corps S7', 'm', rail || S.equip.retenue !== 'GC' ? r2('Garde-corps') : rq(/^Garde-corps/, '5.', 'ml'));
    if (!rail && S.equip.retenue !== 'GC') add(510, S.equip.retenue === 'GBA' ? 'Glissières en béton adhérent (GBA)' : 'Barrières BN4', 'm', r2('Dispositif de retenue'));
    add(511, 'Gargouilles', 'U', rq(/^Gargouilles/, '5.', 'u'));
    add(512, 'Drainage derrière les culées tout compris', 'm²', sups.filter((s) => s.kind === 'culee').map((s) => ({ p: s.id, t: 'Largeur × hauteur de la culée', f: [W, Math.max(1, s.H)], o: 'largeur × max(1 ; H)' })));
    // regroupement par rubrique, totaux, prix au m² de tablier
    const RUB = [[100, 'TRAVAUX GENERAUX'], [200, 'TERRASSEMENTS'], [300, 'APPUIS'], [350, 'FONDATIONS PROFONDES'], [400, 'TABLIER'], [500, 'EQUIPEMENTS']];
    const rub = RUB.map(([n, t]) => { const L = R.filter((r) => r.n >= n && r.n < (n === 300 ? 350 : n === 350 ? 400 : n + 100)); return { n, t, lignes: L, mt: sum(L.map((r) => r.mt)) }; }).filter((r) => r.lignes.length);
    const ht = sum(rub.map((r) => r.mt)); rub.forEach((r) => { r.pct = ht > 0 ? r.mt / ht : 0; });
    const surf = W * Ld, tva = 0.20 * ht;
    return { rub, ht, tva, ttc: Math.round((ht + tva) / 1000) * 1000, surf, parM2: ht / surf, devise: S.devise || 'MAD' };
  }

  /* ───────── Tabliers jumelés traités comme deux ouvrages (gauche / droit) ─────────
     L'état commun décrit la paire ; chaque ouvrage est une moitié (largeur (W − joint) / 2, poutres, fûts et pieux de son côté),
     à laquelle s'ajoutent ses réglages propres S.gauche / S.droit (cotes saisies pour ce pont seul). */
  const isObj = (o) => o && typeof o === 'object' && !Array.isArray(o);
  function deepMerge(a, b) { Object.keys(b || {}).forEach((k) => { if (isObj(b[k]) && isObj(a[k])) deepMerge(a[k], b[k]); else a[k] = JSON.parse(JSON.stringify(b[k])); }); return a; }
  function deuxOuvrages(S) { return !!(S && S.tablier && S.tablier.jumeaux && S.tablier.deux); }
  function ouvrageRaw(S0, side) {
    const S = normalize(S0), M0 = compute(S), j = S.tablier.joint, W = M0.W, Wh = (W - j) / 2, sh = (side === 'G' ? 1 : -1) * (Wh + j) / 2;
    const B = JSON.parse(JSON.stringify(S0)); delete B.gauche; delete B.droit;
    B.tablier = Object.assign({}, B.tablier, { jumeaux: false, deux: false });
    const keep = (a) => { if (!Array.isArray(a)) return a; const r = a.filter((x) => (side === 'G' ? x < 0 : x > 0)).map((x) => Math.round((x + sh) * 1000) / 1000); return r.length >= 2 ? r : null; };
    if (B.tablier.pos) B.tablier.pos = keep(B.tablier.pos);
    if (B.culees) { if (B.culees.pos) B.culees.pos = keep(B.culees.pos); if (B.culees.pieuxPos) B.culees.pieuxPos = keep(B.culees.pieuxPos);
      if (Array.isArray(B.culees.par)) B.culees.par = B.culees.par.map((p) => { if (!p) return p; p = Object.assign({}, p); if (p.pos) p.pos = keep(p.pos); if (p.pieuxPos) p.pieuxPos = keep(p.pieuxPos);
        if (p.fdim) { p.fdim = Object.assign({}, p.fdim); ['L', 'Ly'].forEach((k) => { if (p.fdim[k] > 0) p.fdim[k] = Math.round((p.fdim[k] - j) / 2 * 100) / 100; }); } return p; }); }
    const half = (o, keys) => { if (!o) return; keys.forEach((k) => { if (o[k] > 0) o[k] = k === 'n' || k === 'm' ? Math.max(1, Math.round(o[k] / 2)) : Math.round((o[k] - j) / 2 * 100) / 100; }); };
    if (B.piles) { B.piles = Object.assign({}, B.piles, { dim: Object.assign({}, B.piles.dim), fdim: Object.assign({}, B.piles.fdim) }); half(B.piles.dim, ['n', 'Lch']); delete B.piles.dim.cp; half(B.piles.fdim, ['L', 'Ly']); }
    if (B.culees) { B.culees = Object.assign({}, B.culees, { dim: Object.assign({}, B.culees.dim), fdim: Object.assign({}, B.culees.fdim) }); half(B.culees.dim, ['n']); half(B.culees.fdim, ['L', 'Ly']); }
    B.profil = Object.assign({}, S.profil, B.profil || {});
    if (S.usage !== 'rail') {
      const out = side === 'G' ? S.profil.trottoirG : S.profil.trottoirD, inn = 0.5;
      B.profil.trottoirG = side === 'G' ? out : inn; B.profil.trottoirD = side === 'G' ? inn : out; B.profil.roulable = Math.max(3, Math.round((Wh - out - inn) * 100) / 100);
    }
    B.profil.largeurForcee = Math.round(Wh * 100) / 100;
    B.projet = Object.assign({}, B.projet, { ouvrage: (S.projet.ouvrage || S.projet.nom || 'Ouvrage') + (side === 'G' ? ' — pont gauche' : ' — pont droit') });
    const ov = S0[side === 'G' ? 'gauche' : 'droit'];
    if (isObj(ov)) deepMerge(B, ov);
    return B;
  }
  function ouvrageS(S0, side) { return normalize(ouvrageRaw(S0, side)); }

  return {
    fr, frn, TYPES, TYPE_KEYS, CLASSES_BETON, hypDefaults, PILES, CULEES, PRIX, HEB, ELASTO,
    defaults, normalize, compute, bpde, BPDE_PU, deuxOuvrages, ouvrageRaw, ouvrageS, seatDrop, aboutD, typeStatus, predimH, profilEnTravers, lrAt, xyAt, tnAt, normTrace, culeeProfil,
    _int: { eta, etaInt, axleMax, lm71, sw2, area, coffLen, appareil, kCont },
  };
});
