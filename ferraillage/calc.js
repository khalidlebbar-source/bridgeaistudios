/* BridgeAI Studios — Plans de coffrage & ferraillage : calculs (fonctions pures).
 *
 * Unités : géométrie en mètres, diamètres Ø en millimètres, masses en kg.
 * Utilisable dans le navigateur (window.FERR) et sous Node (module.exports).
 *
 * HYPOTHÈSES DE FAÇONNAGE (simplifiées, à vérifier par le projeteur)
 *  - Les cotes des segments sont des cotes hors-tout (nu extérieur des coudes),
 *    comme sur les plans de façonnage usuels.
 *  - Longueur développée = Σ cotes − Σ déductions de pliage + Σ crosses,
 *    arrondie au 5 mm le plus proche.
 *  - Déduction d'un coude d'angle θ ≤ 90°, mandrin D, rayon r = D/2 :
 *        Δ = 2(r + Ø)·tan(θ/2) − θ·(r + Ø/2)      (axe de la barre)
 *  - Crosse d'angle α en extrémité : longueur ajoutée
 *        Lc = α·(r + Ø/2) + retour droit − (r + Ø)
 *    retour droit EC2 (§8.5, fig. 8.5) : α ≥ 150° → max(5Ø ; 50 mm),
 *                                        90° ≤ α < 150° → max(10Ø ; 70 mm)
 *    retour droit BAEL (simplifié) : 10Ø quel que soit l'angle.
 *  - Mandrins : EC2 (§8.3, tableau 8.1N) Ø ≤ 16 → 4Ø, Ø > 16 → 7Ø ;
 *               BAEL (simplifié, HA) → 5Ø.
 *  - Nombre de barres réparties = floor(longueur de répartition / espacement) + 1.
 *  - Barres à densité (épingles, écarteurs) : ceil(surface × densité).
 *  - Mur : aciers verticaux parallèles aux parements (fruits), barres identiques
 *    des deux faces regroupées sous un même repère.
 *  - Barre plus longue que Lmax : découpe en k barres indicées (4a, 4b…) avec
 *    recouvrement l0 = n·Ø, k = ceil((L − l0)/(Lmax − l0)).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FERR = Object.assign(root.FERR || {}, api);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DIAMS = [6, 8, 10, 12, 14, 16, 20, 25, 32, 40];
  const MASSE_LIN = { 6: 0.222, 8: 0.395, 10: 0.617, 12: 0.888, 14: 1.208, 16: 1.578, 20: 2.466, 25: 3.854, 32: 6.313, 40: 9.864 };
  const HOOKS = [0, 90, 135, 180];
  /* Paramétrage ADFER de KLE (aciers.dat) : diamètre d'encombrement (colonne REEL, Ø nominal + nervures) et
     couleur AutoCAD (ACI) par diamètre. L'encombrement sert au dessin (épaisseur des barres, diamètre des
     points) et au placement (enrobage au nu extérieur, imbrication des nappes, tangences). Longueurs
     développées, mandrins et masses restent au Ø nominal. */
  const ENCOMBREMENT = { 6: 8, 8: 10, 10: 12, 12: 14, 14: 17, 16: 19, 20: 24, 25: 30, 32: 38, 40: 48 };
  const COULEUR_ACI = { 6: 1, 8: 30, 10: 3, 12: 4, 14: 5, 16: 6, 20: 7, 25: 8, 32: 9, 40: 10 };
  const encM = (d) => (ENCOMBREMENT[d] || Math.round(1.2 * d)) / 1000;

  const DEFAULT_PARAMS = {
    norme: 'EC2',     // 'EC2' | 'BAEL'
    lmax: 12,         // longueur commerciale maximale (m)
    recouv: 50,       // recouvrement en nombre de Ø
    cTerre: 0.05,     // enrobage fondation / contact terre (m)
    cAutre: 0.03,     // enrobage autres parements (m)
    blocs: 1,         // nombre d'éléments identiques
    maintien: 'epingle', // barres de maintien des nappes : 'epingle' | 'etrier' (réglage global)
    fermeture: 'U',      // fermeture de la semelle : 'U' (nappes droites + U 5/6 + répartitions 7/8) | 'retours'
  };

  const rad = (deg) => deg * Math.PI / 180;
  const r3 = (x) => Math.round(x * 1000) / 1000;
  const round5mm = (x) => Math.round(x * 200 + 1e-9) / 200;
  const clone = (o) => JSON.parse(JSON.stringify(o));

  /* Repères du mur (règle KLE) : semelle 1 à 9 —
       1 nappe inférieure transversale, 2 filants inférieurs, 3 nappe supérieure transversale,
       4 filants supérieurs, 5 U de fermeture vus en coupe transversale (patin et talon),
       6 U de fermeture vus en coupe longitudinale (joints du plot), 7 répartition des 5,
       8 répartition des 6, 9 maintien (épingles / étriers) ;
     voile à partir de 10 ; bêche (semelle pleine) juste après le dernier repère du voile. */
  const SEMELLE_IDS = { I: 1, FsI: 2, S: 3, FsS: 4, U5: 5, U6: 6, R7: 7, R8: 8, Es: 9 };
  /* Numéros fixes du voile (KLE) : face à fruit 10 attente, 11 courante, 12 renfort, 13 filants ; face opposée
     14 attente, 15 courante, 16 filants ; 17 fourchette de tête ; 18 maintien (étrier). Un repère absent laisse
     son numéro libre. Bêche à partir du premier numéro libre après le voile. */
  const VOILE_IDS = { AttF: 10, CourF: 11, R: 12, FvF: 13, AttO: 14, CourO: 15, FvO: 16, Fo: 17, Ev: 18 };
  const VOILE_KEYS = Object.keys(VOILE_IDS);
  const BECHE_KEYS = ['Bc', 'Bf'];
  /* Dalot : numéros fixes par ordre de pose sur chantier (blocs comme le mur, numéro libre si repère absent).
     Radier 1-9 : 1 nappe inf., 2 filants inf., 3 attentes ext., 4 attentes int., 5 goussets inf., 6 nappe sup.,
     7 filants sup., 8 U de fermeture (joints), 9 épingles. Piédroits 10-19 : 10 courante ext., 11 filants ext.,
     12 courante int., 13 filants int., 14 attentes des piédroits intermédiaires, 15 courantes des piédroits intermédiaires,
     16 filants des piédroits intermédiaires, 18 épingles. Traverse 20-29 : 20 nappe inf., 21 filants inf.,
     22 goussets sup., 23 nappe sup., 24 filants sup., 25 U de fermeture (joints), 29 épingles. */
  const DALOT_IDS = { RI: 1, FRI: 2, AE: 3, AI: 4, GI: 5, RS: 6, FRS: 7, U8: 8, ER: 9, CE: 10, FPE: 11, CI: 12, FPI: 13, AM: 14, CM: 15, FPM: 16, EP: 18,
    TI: 20, FTI: 21, GS: 22, TS: 23, FTS: 24, U25: 25, ET: 29,
    SRI: 1, SRF: 2, SRS: 6, SRFS: 7, SII: 31, SIF: 32, SIS: 36, SIFS: 37 };   // portique : semelles de rive et intermédiaires

  /* Diamètre du mandrin (m) pour un Ø en mm. */
  /* Mandrins des plans KLE (cm) : HA10 4,0 · HA12 5,0 · HA14 7,0 · HA16 10,0 · HA20 15,0 · HA25 25,0 · HA32 30,0 —
     au moins le minimum réglementaire (EC2 : 4Ø jusqu'à Ø16, 7Ø au-delà ; BAEL : 5Ø). */
  const MANDRIN_KLE = { 6: 2.5, 8: 3.2, 10: 4, 12: 5, 14: 7, 16: 10, 20: 15, 25: 25, 32: 30, 40: 40 };
  function mandrin(d, norme) {
    const reg = norme === 'BAEL' ? 5 * d / 1000 : (d <= 16 ? 4 : 7) * d / 1000;
    return Math.max(reg, (MANDRIN_KLE[d] || 0) / 100);
  }

  /* Déviation (degrés, 0…180) entre deux directions successives. */
  function deviation(a1, a2) {
    let x = ((a2 - a1) % 360 + 540) % 360 - 180;
    return Math.abs(x);
  }

  /* Déduction de pliage (m) pour un coude de θ degrés. */
  function bendDeduction(theta, dm, D) {
    if (theta < 1e-6) return 0;
    const r = D / 2, t = rad(theta);
    const tanPart = theta <= 90 ? Math.tan(t / 2) : 1; // au-delà de 90°, cote prise à la tangente
    return 2 * (r + dm) * tanPart - t * (r + dm / 2);
  }

  /* Retour droit après une crosse (m). */
  function hookStraight(alpha, dm, norme) {
    if (!alpha) return 0;
    if (norme === 'BAEL') return 10 * dm;
    return alpha >= 150 ? Math.max(5 * dm, 0.05) : Math.max(10 * dm, 0.07);
  }

  /* Longueur ajoutée par une crosse d'extrémité (m). */
  function hookLength(alpha, dm, D, norme) {
    if (!alpha) return 0;
    const r = D / 2;
    return rad(alpha) * (r + dm / 2) + hookStraight(alpha, dm, norme) - (r + dm);
  }

  /* Longueur développée d'une forme {segs, hooks} pour Ø d (mm). */
  function devLength(shape, d, params) {
    const p = Object.assign({}, DEFAULT_PARAMS, params);
    const dm = d / 1000, D = mandrin(d, p.norme);
    let L = 0, ded = 0, hk = 0;
    shape.segs.forEach((s, i) => {
      L += s.l;
      if (i > 0) ded += bendDeduction(deviation(shape.segs[i - 1].a, s.a), dm, D);
    });
    (shape.hooks || [0, 0]).forEach((h) => { hk += hookLength(h, dm, D, p.norme); });
    const raw = L - ded + hk;
    return { raw, L: round5mm(raw), sumSegs: L, deductions: ded, hooks: hk, D };
  }

  /* Nombre de barres d'un repère (par élément, avant multiplicateur). */
  function barCount(bar) {
    if (bar.kind === 'densite') return Math.max(1, Math.ceil(bar.area * bar.esp - 1e-9));
    if (bar.kind === 'unite') return bar.count;
    if (!(bar.esp > 0)) return 1;
    return Math.floor(bar.distLen / bar.esp + 1e-9) + 1;
  }

  /* Découpe d'une forme trop longue en morceaux avec recouvrement. */
  function splitShape(shape, d, params) {
    const p = Object.assign({}, DEFAULT_PARAMS, params);
    const full = devLength(shape, d, p);
    if (full.raw <= p.lmax + 1e-9) return [{ suffix: '', shape, dev: full }];
    const l0 = p.recouv * d / 1000;
    if (l0 >= p.lmax) return [{ suffix: '', shape, dev: full, tooLong: true }];
    const k = Math.ceil((full.raw - l0) / (p.lmax - l0) - 1e-9);
    const target = (full.raw + (k - 1) * l0) / k;
    let m = 0;
    shape.segs.forEach((s, i) => { if (s.l > shape.segs[m].l) m = i; });
    const seg = shape.segs[m];
    const hooks = shape.hooks || [0, 0];
    const before = shape.segs.slice(0, m), after = shape.segs.slice(m + 1);
    const devOf = (segs, hk) => devLength({ segs, hooks: hk }, d, p).raw;
    // morceau de tête : segments avant + portion x1 du segment le plus long
    const x1 = Math.max(0.5, target - devOf(before.concat([{ l: 0, a: seg.a }]), [hooks[0], 0]));
    const xk = Math.max(0.5, target - devOf([{ l: 0, a: seg.a }].concat(after), [0, hooks[1]]));
    const xmid = k > 2 ? (seg.l + (k - 1) * l0 - x1 - xk) / (k - 2) : 0;
    const pieces = [];
    for (let i = 0; i < k; i++) {
      let segs, hk;
      if (i === 0) { segs = before.concat([{ l: r3(x1), a: seg.a, label: seg.label }]); hk = [hooks[0], 0]; }
      else if (i === k - 1) { segs = [{ l: r3(k === 2 ? seg.l + l0 - x1 : xk), a: seg.a, label: seg.label }].concat(after); hk = [0, hooks[1]]; }
      else { segs = [{ l: r3(xmid), a: seg.a, label: seg.label }]; hk = [0, 0]; }
      const sh = { segs, hooks: hk, sides: shape.sides };
      pieces.push({ suffix: String.fromCharCode(97 + i), shape: sh, dev: devLength(sh, d, p) });
    }
    return pieces;
  }

  /* Applique les modifications de l'utilisateur à un repère proposé. */
  function applyOverride(bar, ov) {
    const b = clone(bar);
    if (!ov) return b;
    if (ov.d && MASSE_LIN[ov.d]) b.d = ov.d;
    if (ov.esp > 0) {
      b.esp = ov.esp; if (b.role) b.role = b.role.replace(/e=\s*[\d.,]+/, 'e=' + ov.esp.toFixed(2));
      if (b.kind === 'unite' && b.zone && b.zone.b > b.zone.a) { b.count = Math.max(1, Math.round((b.zone.b - b.zone.a) / ov.esp)); b.zone = Object.assign({}, b.zone, { s: ov.esp }); }   // étriers par zone : nombre recalculé
      if (b.n && b.distLen > 0) b.n = Math.floor(b.distLen / ov.esp + 1e-9) + 1;
    }
    if (ov.n > 0 && b.kind === 'unite') { b.count = Math.round(ov.n); if (b.role) b.role = b.role.replace(/\s*\(nombre imposé\)$/, '') + ' (nombre imposé)'; }   // nombre de barres imposé par l'utilisateur
    if (ov.hooks) b.hooks = ov.hooks.slice(0, 2).map((h) => (HOOKS.includes(+h) ? +h : 0));
    if (ov.segs && ov.segs.length === b.segs.length) b.segs.forEach((s, i) => { if (ov.segs[i] > 0) s.l = ov.segs[i]; });
    return b;
  }

  /* Lignes de la nomenclature (avec découpe) pour une liste de repères. */
  function computeRows(bars, params) {
    const p = Object.assign({}, DEFAULT_PARAMS, params);
    const rows = [];
    bars.forEach((bar) => {
      const n = barCount(bar);
      const parElem = n * (bar.mult || 1);
      const total = parElem * Math.max(1, Math.round(p.blocs || 1));
      const shape = { segs: bar.segs, hooks: bar.hooks || [0, 0], sides: bar.sides || [1, -1] };
      const pieces = splitShape(shape, bar.d, p);
      pieces.forEach((pc) => {
        const L = pc.dev.L;
        const Ltot = total * L;
        rows.push({
          id: bar.id + pc.suffix, barId: bar.id, suffix: pc.suffix, role: bar.role,
          type: bar.type || 'HA', d: bar.d, kind: bar.kind, esp: bar.esp,
          n, mult: bar.mult || 1, parElem, nbElem: Math.max(1, Math.round(p.blocs || 1)), total,
          shape: pc.shape, L, D: pc.dev.D, Ltot, masse: Ltot * MASSE_LIN[bar.d],
          split: pieces.length > 1, tooLong: !!pc.tooLong, code: bar.code || '', maintien: bar.maintien || '',
        });
      });
    });
    return rows;
  }

  /* Récapitulatif par diamètre (HA6 à HA40). */
  function recap(rows) {
    const out = DIAMS.map((d) => ({ d, ml: MASSE_LIN[d], longueur: 0, masse: 0 }));
    rows.forEach((r) => {
      const o = out.find((x) => x.d === r.d);
      o.longueur += r.Ltot; o.masse += r.masse;
    });
    const total = out.reduce((s, o) => s + o.masse, 0);
    const longueur = out.reduce((s, o) => s + o.longueur, 0);
    return { lignes: out, total, longueur };
  }

  /* ───────────── Structures ───────────── */

  const fld = (k, label, def, min, max, step, hint) => ({ k, label, def, min, max, step: step || 0.005, hint });

  /* Choix indicatif du Ø principal selon une dimension caractéristique (m). */
  function mainDiam(h, steps) {
    for (const [lim, d] of steps) if (h <= lim + 1e-9) return d;
    return steps[steps.length - 1][1];
  }

  /* ── Outils géométriques (sections planes, y vers le haut) ── */
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const len2 = (v) => Math.hypot(v[0], v[1]);
  const angOf = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;

  /* Décale chaque côté d'un polygone (sens trigonométrique, intérieur à gauche)
     de dists[i] vers l'intérieur et renvoie les nouveaux sommets (même indexation). */
  function offsetPoly(poly, dists) {
    const n = poly.length, N = [];
    for (let i = 0; i < n; i++) {
      const d = sub(poly[(i + 1) % n], poly[i]), l = len2(d);
      N.push(l < 1e-9 ? null : [-d[1] / l, d[0] / l]);
    }
    for (let i = 0; i < n; i++) if (!N[i]) { let k = i; do { k = (k + n - 1) % n; } while (!N[k] && k !== i); N[i] = N[k]; }
    const out = [];
    for (let i = 0; i < n; i++) {
      const ip = (i + n - 1) % n, n0 = N[ip], n1 = N[i], d0 = typeof dists === 'number' ? dists : dists[ip], d1 = typeof dists === 'number' ? dists : dists[i];
      const P = poly[i], A = [P[0] + n0[0] * d0, P[1] + n0[1] * d0], B = [P[0] + n1[0] * d1, P[1] + n1[1] * d1];
      const u0 = [n0[1], -n0[0]], u1 = [n1[1], -n1[0]], cr = u0[0] * u1[1] - u0[1] * u1[0];
      if (Math.abs(cr) < 1e-9) { out.push(B); continue; }
      const t = ((B[0] - A[0]) * u1[1] - (B[1] - A[1]) * u1[0]) / cr;
      out.push([A[0] + u0[0] * t, A[1] + u0[1] * t]);
    }
    return out;
  }

  /* Supprime les points doublons et alignés d'un trajet ouvert. */
  function cleanPath(pts) {
    const p = [];
    pts.forEach((q) => { if (!p.length || len2(sub(q, p[p.length - 1])) > 1e-6) p.push(q); });
    for (let i = p.length - 2; i > 0; i--) {
      const a = sub(p[i], p[i - 1]), b = sub(p[i + 1], p[i]);
      if (Math.abs(a[0] * b[1] - a[1] * b[0]) < 1e-9 * len2(a) * len2(b) + 1e-12 && a[0] * b[0] + a[1] * b[1] > 0) p.splice(i, 1);
    }
    return p;
  }

  /* Segments cotés {l, a} à partir d'un trajet (cotes hors-tout = longueurs du trajet). */
  const segsOf = (pts) => pts.slice(1).map((q, i) => ({ l: r3(len2(sub(q, pts[i]))), a: Math.round(angOf(pts[i], q) * 1000) / 1000 }));
  /* Abscisse sur la droite AB à l'ordonnée y. */
  const xAt = (A, B, y) => A[0] + (B[0] - A[0]) * (y - A[1]) / (B[1] - A[1]);
  /* Droite AB décalée de d vers la gauche du sens A→B. */
  function offLine(A, B, d) {
    const v = sub(B, A), l = len2(v), n = [-v[1] / l * d, v[0] / l * d];
    return [[A[0] + n[0], A[1] + n[1]], [B[0] + n[0], B[1] + n[1]]];
  }

  /* Mur de soutènement cantilever. Repère : x depuis l'arête du patin (aval, à gauche),
     y depuis la sous-face de la semelle ; talon côté terres (droite).
     Paramétrage identique à la feuille de stabilité (Fascicule 62 titre V). */
  const BPOS = [['voile', 'sous le voile'], ['talon', 'au bout du talon'], ['patin', 'au bout du patin'], ['libre', 'abscisse libre']];
  const murT = {
    id: 'murT',
    label: 'Mur de soutènement en T',
    groups: [['geo', 'Géométrie'], ['ter', 'Terrain'], ['opt', 'Options']],
    fields: [
      { k: 'H', label: 'Hauteur totale H', def: 4.00, min: 0.6, max: 12, step: 0.05, unit: 'm', g: 'geo', hint: 'dessus voile → dessous semelle' },
      { k: 'hs', label: 'Semelle hs', def: 0.70, min: 0.2, max: 2, step: 0.05, unit: 'm', g: 'geo' },
      { k: 'e0', label: 'Voile en tête e0', def: 0.25, min: 0.15, max: 1.5, step: 0.01, unit: 'm', g: 'geo' },
      { k: 'fa', label: 'Fruit amont', def: 0.075, min: 0, max: 0.3, step: 0.005, unit: 'm/m', g: 'geo', hint: 'côté terres' },
      { k: 'fv', label: 'Fruit aval', def: 0, min: 0, max: 0.2, step: 0.005, unit: 'm/m', g: 'geo', hint: 'parement' },
      { k: 'p', label: 'Patin p', def: 0.50, min: 0, max: 6, step: 0.05, unit: 'm', g: 'geo' },
      { k: 'B', label: 'Semelle B', def: 3.70, min: 0.5, max: 12, step: 0.05, unit: 'm', g: 'geo' },
      { k: 'L', label: 'Longueur plot L', def: 10.00, min: 1, max: 40, step: 0.5, unit: 'm', g: 'geo' },
      { k: 'beta', label: 'Talus amont β', def: 26.57, min: 0, max: 45, step: 0.01, unit: '°', g: 'ter', hint: '0 = terre-plein' },
      { k: 'tn', label: 'TN aval', def: 0.50, min: 0, max: 10, step: 0.05, unit: 'm', g: 'ter', hint: 'au-dessus semelle' },
      { k: 'q', label: 'Surcharge q', def: 1.00, min: 0, max: 10, step: 0.1, unit: 't/m²', g: 'ter' },
      { k: 'beche', label: 'Bêche sous semelle', def: false, type: 'check', g: 'opt' },
      { k: 'bw', label: 'Largeur bêche', def: 0.50, min: 0.25, max: 3, step: 0.05, unit: 'm', g: 'opt', when: 'beche' },
      { k: 'bh', label: 'Hauteur bêche', def: 0.50, min: 0.2, max: 2, step: 0.05, unit: 'm', g: 'opt', when: 'beche' },
      { k: 'bpos', label: 'Position', def: 'voile', type: 'select', opts: BPOS, g: 'opt', when: 'beche' },
      { k: 'bx', label: 'Abscisse bêche', def: 1.00, min: 0, max: 12, step: 0.05, unit: 'm', g: 'opt', when: 'beche', whenVal: ['bpos', 'libre'], hint: 'bord gauche' },
      { k: 'biseau', label: 'Semelle en biseau', def: false, type: 'check', g: 'opt' },
      { k: 'hbp', label: 'Ép. bout patin', def: 0.40, min: 0.15, max: 2, step: 0.05, unit: 'm', g: 'opt', when: 'biseau' },
      { k: 'hbt', label: 'Ép. bout talon', def: 0.40, min: 0.15, max: 2, step: 0.05, unit: 'm', g: 'opt', when: 'biseau' },
    ],
    presets: {
      M4: { label: 'Mur M4 (H 4,00)', g: {} },
      M5: { label: 'Mur M5 (H 1,25)', g: { H: 1.25, hs: 0.25, e0: 0.25, fa: 0, fv: 0, p: 0.475, B: 1.20, L: 10, bp: 0.10, beta: 0, tn: 0.30, q: 1.00, beche: false, biseau: false } },
    },
    derive(g) {
      const Hv = g.H - g.hs, eb = g.e0 + (g.fa + g.fv) * Hv, talon = g.B - g.p - eb;
      const xAvT = g.p + g.fv * Hv, xAmT = xAvT + g.e0, dPou = g.B - xAmT;
      const hbp = g.biseau ? g.hbp : g.hs, hbt = g.biseau ? g.hbt : g.hs;
      let bx0 = 0, bx1 = 0;
      if (g.beche) {
        if (g.bpos === 'talon') bx0 = g.B - g.bw;
        else if (g.bpos === 'patin') bx0 = 0;
        else if (g.bpos === 'libre') bx0 = g.bx;
        else bx0 = g.p + eb / 2 - g.bw / 2;
        bx1 = bx0 + g.bw;
      }
      // coupe longitudinale A-A : plan vertical parallèle au mur, au milieu du talon
      const xCut = talon > 0.3 ? g.p + eb + talon / 2 : g.B / 2;
      const hCut = xCut <= g.p ? hbp + (g.hs - hbp) * xCut / Math.max(g.p, 1e-9) : xCut >= g.p + eb ? g.hs + (hbt - g.hs) * (xCut - g.p - eb) / Math.max(g.B - g.p - eb, 1e-9) : g.hs;
      return Object.assign({}, g, {
        xCut, hCut, bp: 0, // béton de propreté : non dessiné (plans KLE)
        Hv: r3(Hv), eb: Math.round(eb * 1e4) / 1e4, talon: Math.round(talon * 1e4) / 1e4, xAvT, xAmT, dPou,
        Hp: Math.round((g.H + dPou * Math.tan(rad(g.beta))) * 1e4) / 1e4, hbp, hbt, bx0, bx1, Htot: g.H,
      });
    },
    validate(g) {
      const e = [], d = this.derive(g);
      for (const f of this.fields) {
        if (f.type || (f.when && !g[f.when]) || (f.whenVal && g[f.whenVal[0]] !== f.whenVal[1])) continue;
        if (!(g[f.k] >= f.min - 1e-9)) e.push(f.label + ' doit être ≥ ' + f.min + ' ' + f.unit + '.');
        else if (g[f.k] > f.max + 1e-9) e.push(f.label + ' doit être ≤ ' + f.max + ' ' + f.unit + '.');
      }
      if (e.length) return e;
      if (d.Hv < 0.3) e.push('Hauteur du voile Hv = H − hs = ' + d.Hv.toFixed(2) + ' m : trop faible (≥ 0,30 m).');
      if (d.eb >= g.B) e.push('L’épaisseur du voile à la base (' + d.eb.toFixed(3) + ' m) dépasse la largeur de semelle B.');
      if (d.talon < -1e-9) e.push('Talon négatif : B − p − eb = ' + d.talon.toFixed(3) + ' m. Augmentez B ou réduisez p, e0 ou les fruits.');
      if (g.tn > d.Hv + 1e-9) e.push('Le TN aval dépasse la tête du voile.');
      if (g.biseau) {
        if (g.hbp > g.hs + 1e-9 || g.hbt > g.hs + 1e-9) e.push('Biseau : les épaisseurs aux abouts doivent être ≤ hs.');
        if (g.p < 0.1 && g.hbp < g.hs - 1e-9) e.push('Biseau côté patin impossible sans patin (p < 0,10 m).');
      }
      if (g.beche) {
        if (d.bx0 < -1e-9 || d.bx1 > g.B + 1e-9) e.push('La bêche sort de l’emprise de la semelle (0 à ' + g.B + ' m).');
      }
      return e;
    },
    /* Contour de coffrage (sens trigonométrique) et polygone de la semelle seule. */
    outline(g) {
      const d = this.derive(g), { B, hs, H } = g, { hbp, hbt, eb, xAvT, xAmT, bx0, bx1 } = d;
      const bottom = g.beche ? [[0, 0], [bx0, 0], [bx0, -g.bh], [bx1, -g.bh], [bx1, 0], [B, 0]] : [[0, 0], [B, 0]];
      const outer = cleanPath(bottom.concat([[B, hbt], [g.p + eb, hs], [xAmT, H], [xAvT, H], [g.p, hs], [0, hbp], [0, 0]]));
      outer.pop();
      return { outer, sole: [[0, 0], [B, 0], [B, hbt], [g.p + eb, hs], [g.p, hs], [0, hbp]] };
    },
    /* dMap : {repère: Ø} imposés par l'utilisateur — les barres sont replacées à l'axe en conséquence. */
    propose(g0, params, dMap, mMap) {
      const p = Object.assign({}, DEFAULT_PARAMS, params);
      const g = this.derive(g0), c = p.cTerre, ca = p.cAutre;
      const { H, hs, B, L, e0 } = g, { Hv, eb, hbp, hbt, xAvT, xAmT } = g;
      const big = H >= 3 - 1e-9;
      // Diamètres par défaut : petit mur (type M5) HA12 partout ; H ≥ 3 m principe M4.
      let dI, dS, dAv, dAm, dR = 0, dFs, dFv, dens;
      if (!big) { dI = dS = dAv = dAm = mainDiam(Hv, [[1.5, 12], [2.5, 14], [99, 16]]); dFs = dFv = 12; dens = 6; }
      else if (H < 5.5) { dI = 14; dS = 20; dAm = 14; dR = 20; dAv = 12; dFs = 12; dFv = 10; dens = 4; }
      else { dI = 16; dS = 25; dAm = 16; dR = 25; dAv = 12; dFs = 12; dFv = 10; dens = 4; }
      const fa0 = g.fa >= g.fv; // face à fruit = terres (sinon aval) : Ø de la face physique
      const D0 = { I: dI, S: dS, AttF: fa0 ? dAm : dAv, CourF: fa0 ? dAm : dAv, AttO: fa0 ? dAv : dAm, CourO: fa0 ? dAv : dAm, R: dR, Fo: dAv,
        FsI: dFs, FsS: dFs, FvF: dFv, FvO: dFv, Bc: dI, Bf: dFs, Es: 10, Ev: 10, U5: 12, U6: 12, R7: 10, R8: 10 };
      const build = (D, forceSame) => {
      ({ I: dI, S: dS, R: dR } = D);
      const dFsI = D.FsI, dFsS = D.FsS, dB = D.Bc, dBf = D.Bf, dEs = D.Es, dEv = D.Ev;
      const fermU = p.fermeture !== 'retours';
      const mm = encM, nom = (d) => d / 1000, m5 = fermU ? mm(D.U5) : 0, m6 = fermU ? mm(D.U6) : 0, m7 = fermU ? mm(D.R7) : 0, m8 = mm(D.R8), mI = mm(dI), mS = mm(dS), mR = mm(dR), mFsI = mm(dFsI), mFsS = mm(dFsS), mBf = mm(dBf);
      const lr = r3(L - 2 * c), yL = c + mI / 2;
      const sole = this.outline(g0).sole; // 0:(0,0) 1:(B,0) 2:(B,hbt) 3:(p+eb,hs) 4:(p,hs) 5:(0,hbp)
      const env = offsetPoly(sole, c);
      const ytop = (x) => (x <= g.p ? hbp + (hs - hbp) * x / Math.max(g.p, 1e-9) : x >= g.p + eb ? hs + (hbt - hs) * (x - g.p - eb) / Math.max(B - g.p - eb, 1e-9) : hs);
      const bars = [];
      const ext = (pts, d) => { const q = pts.map((x) => x.slice()), n = q.length; [[0, 1], [n - 1, n - 2]].forEach(([i, j]) => { const v = sub(q[i], q[j]), l = len2(v) || 1; q[i][0] += v[0] / l * d; q[i][1] += v[1] / l * d; }); return q; };
      const mkRep = (bar, key) => { bar.key = key; bars.push(bar); return bar; };
      const walk = (pts, len) => { // début d'une polyligne sur une longueur donnée
        const out = [pts[0].slice()]; let rest = len;
        for (let i = 1; i < pts.length && rest > 1e-9; i++) {
          const v = sub(pts[i], pts[i - 1]), l = len2(v);
          if (l >= rest) { out.push([pts[i - 1][0] + v[0] / l * rest, pts[i - 1][1] + v[1] / l * rest]); rest = 0; } else { out.push(pts[i].slice()); rest -= l; }
        }
        return out;
      };
      const xc = g.xCut, hc = g.hCut;
      const spreadDots = (y0, y1, n) => (n === 1 ? [(y0 + y1) / 2, (y0 + y1) / 2] : [y0, y1]);

      if (fermU) {
        // 1 — nappe inférieure transversale : droite, arrêtée contre l'âme intérieure des U 5
        const y1 = c + mI / 2, xa = c + m5, xb = B - c - m5;
        mkRep({ role: 'Nappe inférieure transversale (droite, arrêtée contre les U 5)', d: dI, kind: 'reparti', esp: 0.15, distLen: lr, mult: 1,
          segs: [{ l: r3(xb - xa), a: 0 }], hooks: [0, 0], sides: [1, -1], place: { items: [{ pts: [[xa, y1], [xb, y1]] }], tag: { seg: 0, t: 0.3 } },
          longi: { dotsZ: [{ y: y1, z0: c + mI / 2, z1: L - c - mI / 2 }] } }, 'I');
        // 3 — nappe supérieure transversale : suit le dessus de semelle (biseau compris), arrêtée contre les U 5
        const t3 = offsetPoly(sole, [0, c + m5, c + mS / 2, c + mS / 2, c + mS / 2, c + m5]);
        const k3 = offsetPoly(sole, [0, c + m5, c, c, c, c + m5]);
        mkRep({ role: 'Nappe supérieure transversale (suit le dessus, arrêtée contre les U 5)', d: dS, kind: 'reparti', esp: 0.15, distLen: lr, mult: 1,
          segs: segsOf(cleanPath([k3[5], k3[4], k3[3], k3[2]])), hooks: [0, 0], sides: [1, -1],
          place: { items: [{ pts: cleanPath([t3[5], t3[4], t3[3], t3[2]]) }], tag: { seg: 1, t: 0.6 } },
          longi: { dotsZ: [{ y: hc - c - mS / 2, z0: c + mS / 2, z1: L - c - mS / 2 }] } }, 'S');
      } else {
      // 1 — U semelle, nappe inférieure (retours vers le haut)
      const p1 = cleanPath([env[5], env[0], env[1], env[2]]);
      const ax1 = offsetPoly(sole, c + mI / 2);
      mkRep({ role: 'U semelle — nappe inférieure (retours vers le haut)', d: dI, kind: 'reparti', esp: 0.15, distLen: lr, mult: 1,
        segs: segsOf(p1), hooks: [0, 0], sides: [1, -1], place: { items: [{ pts: ext(cleanPath([ax1[5], ax1[0], ax1[1], ax1[2]]), mI / 2) }], tag: { seg: 1, t: 0.2 } },
        longi: { dotsZ: [{ y: c + mI / 2, z0: c + mI / 2, z1: L - c - mI / 2 }] } }, 'I');
      // 2 — U semelle, nappe supérieure (retours vers le bas), à l'intérieur des retours du n° 1
      const p2 = cleanPath([env[0], env[5], env[4], env[3], env[2], env[1]]);
      const ax2 = offsetPoly(sole, [c + mS / 2, c + mI + mS / 2, c + mS / 2, c + mS / 2, c + mS / 2, c + mI + mS / 2]);
      mkRep({ role: 'U semelle — nappe supérieure (retours vers le bas)', d: dS, kind: 'reparti', esp: 0.15, distLen: lr, mult: 1,
        segs: segsOf(p2), hooks: [0, 0], sides: [1, -1], place: { items: [{ pts: ext(cleanPath([ax2[0], ax2[5], ax2[4], ax2[3], ax2[2], ax2[1]]), mS / 2) }], tag: { seg: 2, t: 0.75 } },
        longi: { dotsZ: [{ y: hc - c - mS / 2, z0: c + mS / 2, z1: L - c - mS / 2 }] } }, 'S');

      }

      // Aciers verticaux du voile, par face, du parement vers l'intérieur : barre courante (à l'enrobage, droite
      // de la reprise jusqu'en tête, arrêtée sous l'âme de la fourchette 17), attente en L ancrée dans la
      // semelle et remontant de l0 = recouv·Ø au-dessus de la reprise, puis (face à fruit) renfort de pied.
      // Face à fruit : la plus inclinée ; à égalité (faces verticales), la face terres.
      const avA = [g.p, hs], avB = [xAvT, H], amA = [g.p + eb, hs], amB = [xAmT, H];
      const fruitAm = g.fa >= g.fv, fF = fruitAm ? 'am' : 'av', fO = fruitAm ? 'av' : 'am';
      const covOf = (face) => (face === 'av' ? ca : c);
      const faceLine = (face, off) => (face === 'av' ? offLine(avA, avB, -off) : offLine(amA, amB, off));
      const cosF = (face) => Math.cos(Math.atan(face === 'av' ? g.fv : g.fa));
      const lb5u = fermU ? r3(Math.min(p.recouv * nom(D.U5), (B - 2 * c) / 2)) : 0;
      const mFo = mm(D.Fo), yTopC = H - ca - mFo; // tête des barres courantes, sous l'âme de la fourchette
      // L ancré en pied : pied sur la nappe 1 (ou sur la branche d'un U 5 là où elle passe), retour vers l'intérieur
      const footL = (face, d, off, yTop, yBase) => {
        const m = mm(d), [A, Bp] = faceLine(face, off + m / 2), av = face === 'av';
        const xf0 = xAt(A, Bp, c), avail0 = av ? xf0 + m / 2 - c : B - c - (xf0 - m / 2);
        const leg0 = Math.max(0.15, Math.min(Math.max(0.30, 25 * nom(d)), avail0));
        const x0 = av ? xf0 - leg0 : xf0, x1 = av ? xf0 : xf0 + leg0;
        const lift = yBase != null ? 0 : (fermU && (x0 < c + lb5u || x1 > B - c - lb5u) ? m5 : 0);
        const yF = yBase != null ? yBase + m / 2 : c + mI + lift + m / 2;
        const xFoot = xAt(A, Bp, yF), top = [xAt(A, Bp, yTop), yTop];
        const avail = av ? xFoot + m / 2 - c : B - c - (xFoot - m / 2);
        const leg = r3(Math.max(0.15, Math.min(Math.max(0.30, 25 * nom(d)), avail)));
        const tip = [av ? xFoot + m / 2 - leg : xFoot - m / 2 + leg, yF];
        const Vl = r3((yTop - (yF - m / 2)) / cosF(face));
        return { leg, Vl, yF, m, pts: [tip, [xFoot, yF], top], segs: [{ l: leg, a: av ? 0 : 180 }, { l: Vl, a: r3(angOf([xFoot, yF], top)) }] };
      };
      const voileFace = (face, kAtt, kCour) => {
        const nomF = face === 'av' ? 'aval' : 'terres', dC = D[kCour], dA = D[kAtt], mC = mm(dC), cov = covOf(face);
        // courante : droite, de la reprise (y = hs) à la tête
        const [A, Bp] = faceLine(face, cov + mC / 2), P0 = [xAt(A, Bp, hs), hs], P1 = [xAt(A, Bp, yTopC), yTopC];
        mkRep({ role: 'Voile face ' + nomF + ' — barre courante (recouvre l’attente, arrêtée sous la fourchette)', d: dC, kind: 'reparti', esp: 0.15, distLen: lr, mult: 1,
          segs: [{ l: r3((yTopC - hs) / cosF(face)), a: r3(angOf(P0, P1)) }], hooks: [0, 0], sides: [1, -1],
          place: { items: [{ pts: [P0, P1] }], tag: { seg: 0, t: 0.75 } } }, kCour);
        // attente : L ancré, remonte de l0 au-dessus de la reprise, juste à l'intérieur de la courante
        const l0 = Math.min(p.recouv * nom(dA), Hv - ca - 0.05), att = footL(face, dA, cov + mC, hs + l0);
        mkRep({ role: 'Voile face ' + nomF + ' — attente en L (recouvrement ' + fmtCote(r3(l0)) + ' m au-dessus de la reprise)', d: dA, kind: 'reparti', esp: 0.15, distLen: lr, mult: 1,
          segs: att.segs, hooks: [0, 0], sides: [1, -1], l0: r3(l0),
          lapDim: [{ x: xAt(A, Bp, hs), y0: hs, y1: r3(hs + l0), side: face === 'av' ? -1 : 1 }],   // cote du recouvrement sur la coupe ferraillée
          place: { items: [{ pts: att.pts }], tag: { seg: 1, t: 0.3 } } }, kAtt);
        return { mC, att };
      };
      const vF = voileFace(fF, 'AttF', 'CourF');
      // Renfort de pied (face à fruit), à l'intérieur de l'attente, posé sur son pied ; hauteur ≈ 0,42·Hv
      let hopt = 0, mRf = 0;
      if (dR) {
        hopt = Math.round(0.42 * Hv * 20) / 20; mRf = mR;
        const rf = footL(fF, dR, covOf(fF) + vF.mC + vF.att.m, hs + hopt, vF.att.yF + vF.att.m / 2);
        mkRep({ role: 'Renfort de pied face ' + (fF === 'av' ? 'aval' : 'terres') + ' (arrêté à ' + fmtCote(hopt) + ' m au-dessus de la semelle)', d: dR, kind: 'reparti', esp: 0.15, distLen: lr, mult: 1,
          segs: rf.segs, hooks: [0, 0], sides: [-1, 1], place: { items: [{ pts: rf.pts }], tag: { seg: 1, t: 0.55 } } }, 'R');
      }
      const vO = voileFace(fO, 'AttO', 'CourO');
      // Fourchette 17 : U renversé en tête, âme sous l'enrobage de tête, branches de 0,25 m juste à l'intérieur des courantes
      {
        const BR = 0.25, cF = vF.mC, cO = vO.mC, mCav = fF === 'av' ? cF : cO, mCam = fF === 'am' ? cF : cO;
        const yTip = H - ca - BR, ya = H - ca - mFo / 2;
        const La = faceLine('av', ca + mCav + mFo / 2), Lm = faceLine('am', c + mCam + mFo / 2);
        const Lao = faceLine('av', ca + mCav), Lmo = faceLine('am', c + mCam);
        const pts = [[xAt(La[0], La[1], yTip), yTip], [xAt(La[0], La[1], ya), ya], [xAt(Lm[0], Lm[1], ya), ya], [xAt(Lm[0], Lm[1], yTip), yTip]];
        const hors = [[xAt(Lao[0], Lao[1], yTip), yTip], [xAt(Lao[0], Lao[1], H - ca), H - ca], [xAt(Lmo[0], Lmo[1], H - ca), H - ca], [xAt(Lmo[0], Lmo[1], yTip), yTip]];
        mkRep({ role: 'Fourchette de fermeture en tête du voile (branches ' + fmtCote(BR) + ' m)', d: D.Fo, kind: 'reparti', esp: 0.15, distLen: lr, mult: 1,
          segs: segsOf(hors), hooks: [0, 0], sides: [1, -1], place: { items: [{ pts }], tag: { seg: 1, t: 0.5 } } }, 'Fo');
      }

      // Filants de semelle et fermetures
      const r = r3(Math.min(hbp, hbt) - 2 * c);
      let fI, fS;
      if (fermU) {
        // U 5 : fermeture vue en coupe transversale, aux deux abouts (patin, talon). Âme sur la face
        // d'about, branches en recouvrement avec les nappes 1 et 3 (recouv·Ø, plafonné à (B − 2c)/2),
        // juste à l'intérieur de ces nappes ; la branche haute suit le dessus de semelle.
        const lb5 = r3(Math.min(p.recouv * nom(D.U5), (B - 2 * c) / 2));
        const o5 = offsetPoly(sole, [c + mI, c, c + mS, c + mS, c + mS, c]);
        const a5 = offsetPoly(sole, [c + mI + m5 / 2, c + m5 / 2, c + mS + m5 / 2, c + mS + m5 / 2, c + mS + m5 / 2, c + m5 / 2]);
        const uPath = (o, lb, end, m) => {
          const top = end === 'p' ? [o[5], o[4], o[3], o[2]] : [o[2], o[3], o[4], o[5]];
          const corner = end === 'p' ? o[0] : o[1], sg = end === 'p' ? 1 : -1;
          return cleanPath(walk(top, lb - m).reverse().concat([corner.slice(), [corner[0] + sg * (lb - m), corner[1]]]));
        };
        const c5p = uPath(o5, lb5, 'p', 0), c5t = uPath(o5, lb5, 't', 0);
        const sum = (q) => segsOf(q).reduce((t, x) => t + x.l, 0);
        mkRep({ role: 'U de fermeture des abouts (patin et talon), vus en coupe transversale', d: D.U5, kind: 'reparti', esp: 0.15, distLen: lr, mult: 2,
          segs: segsOf(sum(c5t) > sum(c5p) ? c5t : c5p), hooks: [0, 0], sides: [1, -1],
          place: { items: [{ pts: uPath(a5, lb5, 'p', m5 / 2) }, { pts: uPath(a5, lb5, 't', m5 / 2) }], tag: { pick: 'v', t: 0.5 } },
          longi: (xc <= c + lb5 || xc >= B - c - lb5) ? { dotsZ: [{ y: c + mI + m5 / 2, z0: c + m5 / 2, z1: L - c - m5 / 2 }, { y: hc - c - mS - m5 / 2, z0: c + m5 / 2, z1: L - c - m5 / 2 }] } : null }, 'U5');
        // 7 : répartition des 5, le long de l'âme, entre les branches (positions intermédiaires, e ≤ 0,15)
        const ends7 = [['p', 0, hbp], ['t', B, hbt]].map(([e, x0, h]) => {
          const yLo = c + mI + m5, yHi = h - c - mS - m5, hin = yHi - yLo, n = Math.ceil(hin / 0.15 - 1e-9) - 1;
          const x = e === 'p' ? x0 + c + m5 + m7 / 2 : x0 - c - m5 - m7 / 2;
          return { n, x, y0: yLo + hin / (n + 1), y1: yHi - hin / (n + 1) };
        });
        const n7 = Math.max(ends7[0].n, ends7[1].n);
        if (n7 > 0) {
          mkRep({ role: 'Répartition des U 5 (le long de l\u2019âme, entre les branches)', d: D.R7, kind: 'filant', esp: 0.15, distLen: r3((n7 - 1) * 0.15), mult: 2,
            segs: [{ l: r3(L - 2 * c - 2 * m6), a: 0 }], hooks: [0, 0], sides: [1, -1],
            place: { dots: ends7.filter((e) => e.n > 0).map((e) => ({ mode: 'poly', pts: [[e.x, e.y0], [e.x, e.y1]] })), tag: 0 } }, 'R7');
        }
        // Filants : droits, à l'intérieur des branches des U 5 et des répartitions 7, arrêtés contre l'âme des U 6
        const eF = (mF) => c + m5 + m7 + mF / 2;
        fI = offsetPoly(sole, [c + mI + m5 + mFsI / 2, eF(mFsI), 0, 0, 0, eF(mFsI)]);
        fS = offsetPoly(sole, [0, eF(mFsS), c + mS + m5 + mFsS / 2, c + mS + m5 + mFsS / 2, c + mS + m5 + mFsS / 2, eF(mFsS)]);
        const lF = r3(L - 2 * c - 2 * m6), yF2 = c + mI + m5 + mFsI / 2, yF4 = hc - c - mS - m5 - mFsS / 2;
        mkRep({ role: 'Filants semelle — nappe inférieure (droits, arrêtés contre les U 6)', d: dFsI, kind: 'filant', esp: 0.20, distLen: r3(B - 2 * c), mult: 1,
          segs: [{ l: lF, a: 0 }], hooks: [0, 0], sides: [1, -1],
          place: { dots: [{ mode: 'poly', pts: [fI[0], fI[1]] }], tag: 1 },
          longi: { items: [{ pts: [[c + m6, yF2], [L - c - m6, yF2]] }] } }, 'FsI');
        mkRep({ role: 'Filants semelle — nappe supérieure (droits, arrêtés contre les U 6)', d: dFsS, kind: 'filant', esp: 0.20, distLen: r3(B - 2 * c), mult: 1,
          segs: [{ l: lF, a: 0 }], hooks: [0, 0], sides: [1, -1],
          place: { dots: [{ mode: 'poly', pts: cleanPath([fS[5], fS[4], fS[3], fS[2]]) }], tag: -1 },
          longi: { items: [{ pts: [[c + m6, yF4], [L - c - m6, yF4]] }] } }, 'FsS');
        // U 6 : fermeture vue en coupe longitudinale, aux deux joints du plot ; branches le long de L en
        // recouvrement avec les filants (recouv·Ø, plafonné à (L − 2c)/2), juste à l'intérieur des filants.
        const lb6 = r3(Math.min(p.recouv * nom(D.U6), (L - 2 * c) / 2));
        // nus extérieurs des branches ; avec biseau, l'âme varie sur la largeur : la nomenclature prend
        // l'épaisseur moyenne de semelle (le dessin de la coupe A-A, l'épaisseur à l'abscisse de coupe)
        const hmoy = g.biseau ? (g.p * (hbp + hs) / 2 + eb * hs + (B - g.p - eb) * (hs + hbt) / 2) / B : hs;
        const yB6o = c + mI + m5 + mFsI, yT6o = hmoy - c - mS - m5 - mFsS;
        const yB6 = yB6o + m6 / 2, yT6 = hc - c - mS - m5 - mFsS - m6 / 2;
        const u6 = (zW, sg) => [[zW + sg * (lb6 - m6 / 2), yT6], [zW, yT6], [zW, yB6], [zW + sg * (lb6 - m6 / 2), yB6]];
        mkRep({ role: 'U de fermeture des joints du plot, vus en coupe longitudinale', d: D.U6, kind: 'reparti', esp: 0.20, distLen: r3(B - 2 * c), mult: 2,
          segs: [{ l: lb6, a: 180 }, { l: r3(yT6o - yB6o), a: -90 }, { l: lb6, a: 0 }], hooks: [0, 0], sides: [1, -1],
          place: {}, longi: { items: [{ pts: u6(c + m6 / 2, 1) }, { pts: u6(L - c - m6 / 2, -1) }], tag: { seg: 1, t: 0.5 } } }, 'U6');
        // 8 : répartition des U 6, transversales, le long de l'âme des 6 entre leurs branches
        const hmin = Math.min(hbp, hbt, hs), hin8 = (hmin - c - mS - m5 - mFsS - m6) - (yB6o + m6), n8 = Math.ceil(hin8 / 0.15 - 1e-9) - 1;
        if (n8 > 0) {
          const y0 = yB6o + m6, y1 = hc - c - mS - m5 - mFsS - m6, h8 = y1 - y0, sp = spreadDots(y0 + h8 / (n8 + 1), y1 - h8 / (n8 + 1), n8);
          mkRep({ role: 'Répartition des U 6 (transversales, le long de l\u2019âme aux joints)', d: D.R8, kind: 'filant', esp: 0.15, distLen: r3((n8 - 1) * 0.15), mult: 2,
            segs: [{ l: r3(B - 2 * c - 2 * m5), a: 0 }], hooks: [0, 0], sides: [1, -1],
            place: {}, longi: { dotsY: [{ z: c + m6 + m8 / 2, y0: sp[0], y1: sp[1] }, { z: L - c - m6 - m8 / 2, y0: sp[0], y1: sp[1] }], tag: 0 } }, 'R8');
        }
      } else {
        // Ancien principe : filants à retours aux joints du plot
        fI = offsetPoly(sole, [c + mI + mFsI / 2, c + mI + mFsI / 2, 0, 0, 0, c + mI + mFsI / 2]);
        fS = offsetPoly(sole, [0, c + mI + mS + mFsS / 2, c + mS + mFsS / 2, c + mS + mFsS / 2, c + mS + mFsS / 2, c + mI + mS + mFsS / 2]);
        const yF2 = c + mI + mFsI / 2, yF4 = hc - c - mS - mFsS / 2, zl = c + mFsI / 2;
        mkRep({ role: 'Filants semelle — nappe inférieure', d: dFsI, kind: 'filant', esp: 0.20, distLen: r3(B - 2 * c), mult: 1,
          segs: [{ l: r, a: 90 }, { l: lr, a: 0 }, { l: r, a: -90 }], hooks: [0, 0], sides: [1, -1],
          place: { dots: [{ mode: 'poly', pts: [fI[0], fI[1]] }], tag: 1 },
          longi: { items: [{ pts: [[zl, c + r], [zl, yF2], [L - zl, yF2], [L - zl, c + r]] }] } }, 'FsI');
        mkRep({ role: 'Filants semelle — nappe supérieure', d: dFsS, kind: 'filant', esp: 0.20, distLen: r3(B - 2 * c), mult: 1,
          segs: [{ l: r, a: -90 }, { l: lr, a: 0 }, { l: r, a: 90 }], hooks: [0, 0], sides: [1, -1],
          place: { dots: [{ mode: 'poly', pts: cleanPath([fS[5], fS[4], fS[3], fS[2]]) }], tag: -1 },
          longi: { items: [{ pts: [[zl, hc - c - r], [zl, yF4], [L - zl, yF4], [L - zl, hc - c - r]] }] } }, 'FsS');
      }
      const em = (e0 + eb) / 2, rv = r3(em - c - ca);
      // Filants du voile : deux repères, d'abord la face à fruit (la plus inclinée ; sans fruit, la face
      // terres), puis la face opposée. Rangées placées sous les deux crosses de tête.
      const yTopOf = (m) => H - ca - mFo - m / 2; // sous l'âme de la fourchette
      const filV = (key, face) => {
        const d = D[key], m = mm(d), am = face === 'am', vv = face === fF ? vF : vO;
        const inner = Math.max(mFo, vv.att.m + (face === fF ? mRf : 0));
        const line = faceLine(face, covOf(face) + vv.mC + inner + m / 2);
        mkRep({ role: 'Filants voile — face ' + (am ? 'terres' : 'aval') + (key === 'FvF' ? ' (face à fruit)' : ' (face opposée)'), d, kind: 'filant', esp: 0.20, distLen: r3(Hv - ca), mult: 1,
          segs: [{ l: rv, a: 90 }, { l: lr, a: 0 }, { l: rv, a: -90 }], hooks: [0, 0], sides: [1, -1],
          place: { dots: [{ mode: 'stepY', line, y0: yTopOf(m) }], tag: 1 } }, key);
      };
      filV('FvF', fF); filV('FvO', fO);
      const yTopV = yTopOf(Math.max(mm(D.FvF), mm(D.FvO))); // hauteur de la rangée haute (épingles / étriers du voile)

      // Bêche : cadre en U ancré dans la semelle + filants en fond de bêche
      if (g.beche) {
        const mB = mm(dB), x0 = g.bx0, x1 = g.bx1, yb = -g.bh;
        const yT = Math.min(ytop(x0 + c), ytop(x1 - c)) - c;
        const pts = [[x0 + c + mB / 2, yT], [x0 + c + mB / 2, yb + c + mB / 2], [x1 - c - mB / 2, yb + c + mB / 2], [x1 - c - mB / 2, yT]];
        mkRep({ role: 'Bêche — cadres en U ancrés dans la semelle', d: dB, kind: 'reparti', esp: 0.15, distLen: lr, mult: 1,
          segs: [{ l: r3(yT - yb - c), a: -90 }, { l: r3(g.bw - 2 * c), a: 0 }, { l: r3(yT - yb - c), a: 90 }], hooks: [0, 0], sides: [1, -1],
          place: { items: [{ pts }], tag: { seg: 1, t: 0.5 } } }, 'Bc');
        const yF = yb + c + mB + mBf / 2;
        mkRep({ role: 'Bêche — filants de fond', d: dBf, kind: 'filant', esp: 0.20, distLen: r3(g.bw - 2 * c), mult: 1,
          segs: [{ l: lr, a: 0 }], hooks: [0, 0], sides: [1, -1],
          place: { dots: [{ mode: 'poly', pts: [[x0 + c + mB + mBf / 2, yF], [x1 - c - mB - mBf / 2, yF]] }], tag: 0 } }, 'Bf');
      }

      // Barres de maintien des nappes (semelle, voile) : épingles ou étriers.
      //  - Épingle (code 3001) : barre droite, une crosse à chaque extrémité (135° par défaut),
      //    accrochée aux deux nappes.
      //  - Étrier : boucle FERMÉE étroite (deux branches parallèles écartées du seul mandrin) qui
      //    ceinture UN filant de chaque nappe ; extrémités en demi-cercle au mandrin, fermeture à une
      //    extrémité par deux crosses 135° parallèles (comme un cadre, mais d'une seule maille de large).
      //    Le cadre, lui, ceinture plusieurs barres.
      const hsm = g.biseau ? (g.p * (hbp + hs) / 2 + eb * hs + (B - g.p - eb) * (hs + hbt) / 2) / B : hs;
      const rs = r3(hsm - 2 * c);
      const fx = (t) => fI[0][0] + (fI[1][0] - fI[0][0]) * t;
      const epX = [g.p + eb + Math.max(0.05, (B - g.p - eb) * 0.5), Math.max(c + 0.05, g.p * 0.5)].filter((x, i) => i === 0 || g.p > 0.25).map((x) => Math.min(Math.max(x, fx(0.08)), fx(0.92)));
      const maint = (id) => ((mMap && mMap[id]) || p.maintien || 'epingle');
      const r5 = (x) => Math.round(x * 200) / 200;
      // — semelle
      const idEs = '9', mEs = mm(dEs);
      if (maint(idEs) === 'etrier') {
        const De = mandrin(dEs, p.norme), wE = r3(De + 2 * nom(dEs)), wa = De + mEs; // cote au Ø nominal, dessin à l'encombrement
        const nF = Math.floor((B - 2 * c) / 0.20 + 1e-9) + 1, pitch = (fI[1][0] - fI[0][0]) / Math.max(1, nF - 1);
        const items = epX.map((x) => {
          const k = Math.max(0, Math.min(nF - 1, Math.round((x - fI[0][0]) / pitch))), cx = fI[0][0] + k * pitch;
          const xL = cx - wa / 2, xR = cx + wa / 2, yB = c + mEs / 2, yT = ytop(cx) - c - mEs / 2;
          return { pts: [[xL, yT], [xR, yT], [xR, yB], [xL, yB], [xL, yT]], hs: [1, -1] };
        });
        mkRep({ role: 'Étriers semelle (boucle fermée autour d\u2019un filant de chaque nappe)', d: dEs, kind: 'densite', esp: dens, area: r3(B * L), mult: 1, maintien: 'etrier', code: '5201',
          segs: [{ l: wE, a: 0 }, { l: rs, a: -90 }, { l: wE, a: 180 }, { l: rs, a: 90 }], hooks: [135, 135], sides: [1, -1],
          place: { items, tag: { seg: 1, t: 0.5 } } }, 'Es');
      } else {
        mkRep({ role: 'Épingles semelle', d: dEs, kind: 'densite', esp: dens, area: r3(B * L), mult: 1, maintien: 'epingle', code: '3001',
          segs: [{ l: rs, a: 90 }], hooks: [135, 135], sides: [1, -1],
          place: { items: epX.map((x) => ({ pts: [[x, c], [x, ytop(x) - c]], hs: [1, -1] })), tag: { seg: 0, t: 0.5 } } }, 'Es');
      }
      const b9 = bars[bars.length - 1], Ls9 = Math.min(1.5, L / 2);
      b9.longi = { items: [0.45, 1.05].filter((z) => z < Ls9 - 0.1).flatMap((z) => [z, L - z]).map((z) => ({ pts: [[z, c + mEs / 2], [z, hc - c - mEs / 2]] })), tag: { seg: 0, t: 0.5 } };
      // — voile
      const idEv = String(VOILE_IDS.Ev), mEv = mm(dEv);
      const lav = offLine(avA, avB, -ca), lam = offLine(amA, amB, c);
      const xAv = (y) => xAt(lav[0], lav[1], y), xAm = (y) => xAt(lam[0], lam[1], y);
      if (((mMap && mMap[idEv]) || 'etrier') === 'etrier') { // 18 : étrier par défaut (KLE), basculable en épingle
        const De = mandrin(dEv, p.norme), wE = r3(De + 2 * nom(dEv)), wa = De + mEv;
        const items = [0.25, 0.6].map((f) => {
          const i = Math.max(0, Math.round((yTopV - (H - ca - f * Hv)) / 0.20)), yc = yTopV - i * 0.20;
          const yT = yc + wa / 2, yB = yc - wa / 2;
          const xLT = xAv(yT) + mEv / 2, xRT = xAm(yT) - mEv / 2, xLB = xAv(yB) + mEv / 2, xRB = xAm(yB) - mEv / 2;
          return { pts: [[xLT, yT], [xRT, yT], [xRB, yB], [xLB, yB], [xLT, yT]], hs: [1, -1] };
        });
        mkRep({ role: 'Étriers voile (boucle fermée autour d\u2019un filant de chaque face)', d: dEv, kind: 'densite', esp: dens, area: r3(Hv * L), mult: 1, maintien: 'etrier', code: '5201',
          segs: [{ l: rv, a: 0 }, { l: wE, a: -90 }, { l: rv, a: 180 }, { l: wE, a: 90 }], hooks: [135, 135], sides: [1, -1],
          place: { items, tag: { seg: 0, t: 0.5 } } }, 'Ev');
      } else {
        const ve = [0.25, 0.6].map((f) => H - ca - f * Hv).map((y) => ({ pts: [[xAv(y), y], [xAm(y), y]], hs: [-1, 1] }));
        mkRep({ role: 'Épingles voile', d: dEv, kind: 'densite', esp: dens, area: r3(Hv * L), mult: 1, maintien: 'epingle', code: '3001',
          segs: [{ l: rv, a: 0 }], hooks: [135, 135], sides: [-1, 1], place: { items: ve, tag: { seg: 0, t: 0.5 } } }, 'Ev');
      }

      // Numérotation KLE (piles, culées) : semelle 1 à 9 (voir SEMELLE_IDS), voile à partir de 10,
      // bêche juste après le voile. Les numéros libres (5-8 en mode « retours ») restent libres.
      bars.forEach((b) => { if (SEMELLE_IDS[b.key]) b.id = String(SEMELLE_IDS[b.key]); else if (VOILE_IDS[b.key]) b.id = String(VOILE_IDS[b.key]); });
      let nv = Math.max.apply(null, Object.values(VOILE_IDS)) + 1;
      BECHE_KEYS.forEach((k) => bars.filter((b) => b.key === k).forEach((b) => { b.id = String(nv++); }));
      bars.sort((a, b) => Number(a.id) - Number(b.id));
      bars.meta = { hopt, big };
      return bars;
      };
      const b0 = build(D0);
      if (!dMap || !Object.keys(dMap).length) return b0;
      const D1 = Object.assign({}, D0);
      b0.forEach((b) => { const d = dMap[b.id]; if (d) D1[b.key] = d; });
      return build(D1);
    },
  };

  /* Dalot cadre fermé, 1 à 4 cellules. x depuis le nu extérieur gauche, y depuis la sous-face du radier. */
  const dalot = {
    id: 'dalot',
    label: 'Dalot cadre fermé (1 à 4 cellules)',
    fields: [
      fld('n', 'Nombre d’ouvertures', 1, 1, 4, 1),
      fld('O', 'Ouverture intérieure O (par cellule)', 2.00, 0.5, 8),
      fld('Hi', 'Hauteur intérieure Hi', 1.50, 0.5, 6),
      fld('et', 'Épaisseur traverse', 0.25, 0.15, 1),
      fld('ep', 'Épaisseur piédroits', 0.25, 0.15, 1),
      fld('er', 'Épaisseur radier', 0.30, 0.15, 1),
      fld('ei', 'Épaisseur piédroits intermédiaires', 0.25, 0.15, 1),
      fld('g', 'Goussets g (45°)', 0.15, 0, 0.5),
      fld('L', 'Longueur L', 10.00, 1, 40, 0.05),
    ],
    presets: {
      D200: { label: 'Dalot 2,00 × 1,50', g: {} },
      D135: { label: 'Dalot 135 × 135 (plan KLE, plot de 6,75 m)', g: { O: 1.35, Hi: 1.35, et: 0.25, ep: 0.25, er: 0.25, g: 0.10, L: 6.75 } },
    },
    derive(g) {
      const n = Math.max(1, Math.min(4, Math.round(g.n || 1))), ei = g.ei != null ? g.ei : g.ep;
      const Bext = r3(n * g.O + 2 * g.ep + (n - 1) * ei), Hext = r3(g.er + g.Hi + g.et);
      const cells = Array.from({ length: n }, (_, j) => r3(g.ep + j * (g.O + ei)));   // nu intérieur gauche de chaque cellule
      // portique (pas de radier) : semelles sous chaque piédroit, g.sems = [{ x0, x1 }] (abscisses de la coupe), épaisseur er
      const sems = Array.isArray(g.sems) && g.sems.length === n + 1 ? g.sems.map((q) => ({ x0: r3(q.x0), x1: r3(q.x1) })) : null;
      return Object.assign({}, g, { n, ei, Bext, Hext, cells, sems, xCut: r3(cells[0] + g.O / 2) }); // coupe A-A dans l'axe de la 1re cellule
    },
    validate(g) {
      const e = [];
      for (const f of this.fields) if (!(g[f.k] >= f.min - 1e-9)) e.push(f.label + ' doit être ≥ ' + f.min + ' m.');
      if (g.g > Math.min(g.O, g.Hi) / 3) e.push('Goussets trop grands par rapport à l’ouverture.');
      if (!(Math.round(g.n || 1) >= 1 && Math.round(g.n || 1) <= 4)) e.push('Nombre d’ouvertures : de 1 à 4.');
      return e;
    },
    /* Ferraillage façon plans KLE (dalots 135×135, OH6, OH9) et numérotation par ORDRE DE POSE.
       Phasage retenu (cas courant des petits cadres) : 1) radier coulé avec les attentes des piédroits ;
       2) piédroits et traverse coulés ensemble — les barres courantes des piédroits recouvrent les attentes
       (l0 = recouv·Ø) et s'ancrent dans la traverse par un retour. Dalles : nappe extérieure droite, nappe
       intérieure en U dont les retours ferment l'about de la dalle ; angles extérieurs fermés par les retours
       (50Ø) des attentes (radier) et des courantes (traverse). Joints du plot : U de fermeture vus en coupe
       longitudinale (option « retours » : filants à retours). */
    propose(g0, params, dMap, mMap) {
      const p = Object.assign({}, DEFAULT_PARAMS, params);
      const g = this.derive(g0), c = p.cTerre, ca = p.cAutre;
      const { O, Hi, et, ep, er, L, Bext, Hext, n, ei, cells } = g, G = g.g;
      const S = Math.max(O, Hi);
      // Ø proposés d'après les plans KLE : 135×135 HA12 / HA10 / HA8, OH-75 HA12-14, OH6 HA14-16, OH9 HA16-20
      const row = S <= 1.5 ? [12, 12, 12, 10, 10, 8] : S <= 2.5 ? [14, 12, 12, 10, 10, 10] : S <= 3.5 ? [16, 14, 14, 10, 10, 10] : [20, 16, 16, 12, 12, 12];
      const [dOut, dIn, dWe, dWi, dF, dG] = row;
      const D0 = { RI: dOut, FRI: dF, AE: dWe, AI: dWi, GI: dG, RS: dIn, FRS: dF, U8: 12, ER: 10, CE: dWe, FPE: dF, CI: dWi, FPI: dF, EP: 10,
        TI: dIn, FTI: dF, GS: dG, TS: dOut, FTS: dF, U25: 12, ET: 10, AM: dWi, CM: dWi, FPM: dF };
      Object.entries(dMap || {}).forEach(([id, d]) => { const k = Object.keys(DALOT_IDS).find((x) => String(DALOT_IDS[x]) === id); if (k) D0[k] = d; });
      const D = D0, mm = encM, nom = (d) => d / 1000;
      const fermU = p.fermeture !== 'retours';
      const M = {}; Object.keys(D).forEach((k) => { M[k] = mm(D[k]); });
      const lr = r3(L - 2 * c), bars = [];
      const mk = (b, key) => { b.key = key; b.id = String(DALOT_IDS[key]); bars.push(b); return b; };
      const segsAx = (pts, m) => pts.slice(1).map((q, i) => { const n = pts.length - 1; let l = len2(sub(q, pts[i])); if (i > 0) l += m / 2; if (i < n - 1) l += m / 2; return { l: r3(l), a: Math.round(angOf(pts[i], q) * 1000) / 1000 }; });
      const mir = (pts) => pts.map((q) => [Bext - q[0], q[1]]);
      const items2 = (pts) => [{ pts }, { pts: mir(pts) }];
      const z0 = (m) => c + m / 2, z1 = (m) => L - c - m / 2;
      const yTraverse = Hext - et;
      // lignes de référence (axes) des faces
      const x10 = c + M.CE / 2, x3 = c + M.CE + M.AE / 2;                 // face extérieure : courante puis attente
      const x12 = ep - ca - M.CI / 2, x4 = ep - ca - M.CI - M.AI / 2;      // face intérieure
      // ── RADIER ──
      const y1 = c + M.RI / 2;
      mk({ role: 'Radier — nappe inférieure transversale (droite)', d: D.RI, kind: 'reparti', esp: 0.15, distLen: lr, mult: 1,
        segs: [{ l: r3(Bext - 2 * c), a: 0 }], hooks: [0, 0], sides: [1, -1], place: { items: [{ pts: [[c, y1], [Bext - c, y1]] }], tag: { seg: 0, t: 0.5 } },
        longi: { dotsZ: [{ y: y1, z0: z0(M.RI), z1: z1(M.RI) }] } }, 'RI');
      // attentes extérieures : L, retour 50Ø posé sur la nappe 1 vers la cellule, remontée l0 au-dessus de la reprise (y = er)
      const SM = g.sems;   // portique : semelles (pieds des attentes limités à la semelle)
      const l0e = Math.min(p.recouv * nom(D.AE), Hi - 0.1), legE = r3(Math.min(p.recouv * nom(D.AE), Bext / 2 - c, SM ? SM[0].x1 - c - (c + M.CE) : Infinity));
      const yAE = c + M.RI + M.AE / 2, pAE = [[x3 - M.AE / 2 + legE, yAE], [x3, yAE], [x3, er + l0e]];
      mk({ role: 'Attentes des piédroits — face extérieure (L, recouvrement ' + fmtCote(r3(l0e)) + ' m)', d: D.AE, kind: 'reparti', esp: 0.15, distLen: lr, mult: 2,
        segs: segsAx(pAE, M.AE), hooks: [0, 0], sides: [1, -1], place: { items: items2(pAE), tag: { seg: 1, t: 0.25 } },
        lapDim: [{ x: 0, y0: er, y1: r3(er + l0e), side: -1 }, { x: Bext, y0: er, y1: r3(er + l0e), side: 1 }] }, 'AE');
      // attentes intérieures : L, retour en travers du piédroit vers l'extérieur, posé sur le retour des attentes ext.
      const l0i = Math.min(p.recouv * nom(D.AI), Hi - 0.1), yAI = c + M.RI + M.AE + M.AI / 2, xEndI = x3 + M.AE / 2;
      const pAI = [[xEndI + M.AI / 2, yAI], [x4, yAI], [x4, er + l0i]];
      mk({ role: 'Attentes des piédroits — face intérieure (L, recouvrement ' + fmtCote(r3(l0i)) + ' m)', d: D.AI, kind: 'reparti', esp: 0.15, distLen: lr, mult: 2,
        segs: segsAx(pAI, M.AI), hooks: [0, 0], sides: [1, -1], place: { items: items2(pAI), tag: { seg: 1, t: 0.5 } },
        lapDim: [{ x: ep, y0: er + G, y1: r3(er + l0i), side: 1, l: r3(l0i) }, { x: Bext - ep, y0: er + G, y1: r3(er + l0i), side: -1, l: r3(l0i) }] }, 'AI');
      // goussets (barre parallèle au chanfrein, à l'enrobage intérieur)
      const gous = (top, key, id) => {
        if (!(G > 0.01)) return;
        const mg = M[key], off = ca + mg / 2;
        const cx = ep + G / 2 - off / Math.SQRT2, cy = top ? yTraverse - G / 2 + off / Math.SQRT2 : er + G / 2 - off / Math.SQRT2;
        const lim1 = (cx - (c + M.CE + M.AE + mg)) * Math.SQRT2, lim2 = top ? ((Hext - c - M.TS - mg) - cy) * Math.SQRT2 : (cy - (c + M.RI + mg)) * Math.SQRT2;
        const half = Math.max(0.1, Math.min(lim1, lim2, G * Math.SQRT2 / 2 + 30 * nom(D[key])));
        let lg = Math.floor(2 * half * 20) / 20;
        // angles contre un piédroit intermédiaire : la barre s'arrête à l'enrobage de la face opposée du voile (sans entrer dans la cellule voisine)
        if (n > 1) { const room = (cx - (ep - ei) - ca - mg) * Math.SQRT2; lg = Math.min(lg, Math.floor(2 * Math.max(0.1, room) * 20) / 20); }
        const dx = lg / 2 / Math.SQRT2;
        const pts = top ? [[cx - dx, cy - dx], [cx + dx, cy + dx]] : [[cx - dx, cy + dx], [cx + dx, cy - dx]];
        // chaque cellule : angle gauche (décalé) et angle droit (symétrique par rapport à l'axe de la cellule)
        const its = []; cells.forEach((x0) => { const d = x0 - ep, xc = x0 + O / 2, P1 = pts.map((q) => [q[0] + d, q[1]]); its.push({ pts: P1 }, { pts: P1.map((q) => [2 * xc - q[0], q[1]]) }); });
        mk({ role: 'Barres de gousset ' + (top ? 'supérieures (traverse)' : 'inférieures (radier)'), d: D[key], kind: 'reparti', esp: 0.15, distLen: lr, mult: 2 * n,
          segs: [{ l: lg, a: top ? 45 : -45 }], hooks: [0, 0], sides: [1, -1], place: { items: its, tag: { seg: 0, t: 0.5 } } }, key);
      };
      gous(false, 'GI');
      // nappe supérieure du radier : U, retours vers le bas juste à l'intérieur des attentes extérieures
      const y6 = er - ca - M.RS / 2, x6 = c + M.CE + M.AE + M.RS / 2, yb6 = c + M.RI + M.AE + M.AI;
      const p6 = [[x6, yb6], [x6, y6], [Bext - x6, y6], [Bext - x6, yb6]];
      mk({ role: 'Radier — nappe supérieure transversale (U, retours fermant l’about)', d: D.RS, kind: 'reparti', esp: 0.15, distLen: lr, mult: 1,
        segs: segsAx(p6, M.RS), hooks: [0, 0], sides: [1, -1], place: { items: [{ pts: p6 }], tag: { seg: 1, t: 0.5 } },
        longi: { dotsZ: [{ y: y6, z0: z0(M.RS), z1: z1(M.RS) }] } }, 'RS');
      // filants du radier (2 inf., 7 sup.) ; fermetures 8 aux joints
      const m8 = fermU ? M.U8 : 0, lF = r3(L - 2 * c - 2 * m8);
      const yF2 = c + M.RI + M.FRI / 2, yF7 = y6 - M.RS / 2 - M.FRS / 2;
      const filZ = (y, sg, r, m) => (fermU ? { items: [{ pts: [[c + m8, y], [L - c - m8, y]] }] } : { items: [{ pts: [[c + m / 2, y + sg * r], [c + m / 2, y], [L - c - m / 2, y], [L - c - m / 2, y + sg * r]] }] });
      const rR = r3(er - c - ca - M.RI - M.RS), rT = r3(et - c - ca - M.TI - M.TS);
      const segF = (r, sg) => (fermU ? [{ l: lF, a: 0 }] : [{ l: r, a: sg * 90 }, { l: lr, a: 0 }, { l: r, a: -sg * 90 }]);
      const xa = c + M.CE + M.AE + M.RS + 0.001;
      mk({ role: 'Radier — filants inférieurs', d: D.FRI, kind: 'filant', esp: 0.20, distLen: r3(Bext - 2 * c), mult: 1,
        segs: segF(rR, 1), hooks: [0, 0], sides: [1, -1], place: { dots: [{ mode: 'poly', pts: [[c + M.FRI / 2 + M.CE, yF2], [Bext - c - M.FRI / 2 - M.CE, yF2]] }], tag: 1 },
        longi: filZ(yF2, 1, rR, M.FRI) }, 'FRI');
      mk({ role: 'Radier — filants supérieurs', d: D.FRS, kind: 'filant', esp: 0.20, distLen: r3(Bext - 2 * c), mult: 1,
        segs: segF(rR, -1), hooks: [0, 0], sides: [1, -1], place: { dots: [{ mode: 'poly', pts: [[xa + M.FRS / 2, yF7], [Bext - xa - M.FRS / 2, yF7]] }], tag: -1 },
        longi: filZ(yF7, -1, rR, M.FRS) }, 'FRS');
      const uJ = (key, yB, yT, role) => {
        const m = M[key], lb = r3(Math.min(p.recouv * nom(D[key]), (L - 2 * c) / 2));
        const u6 = (zW, sg) => [[zW + sg * (lb - m / 2), yT], [zW, yT], [zW, yB], [zW + sg * (lb - m / 2), yB]];
        mk({ role, d: D[key], kind: 'reparti', esp: 0.20, distLen: r3(Bext - 2 * c), mult: 2,
          segs: [{ l: lb, a: 180 }, { l: r3(yT - yB + m), a: -90 }, { l: lb, a: 0 }], hooks: [0, 0], sides: [1, -1],
          place: {}, longi: { items: [{ pts: u6(c + m / 2, 1) }, { pts: u6(L - c - m / 2, -1) }], tag: { seg: 1, t: 0.5 } } }, key);
      };
      if (fermU) uJ('U8', yF2 + M.FRI / 2 + M.U8 / 2, yF7 - M.FRS / 2 - M.U8 / 2, 'Radier — U de fermeture des joints du plot (vus en coupe longitudinale)');
      // maintien (épingles 135°) dans les éléments d'au moins 0,30 m
      const epingles = (key, area, pts, longiPts) => {
        mk({ role: 'Épingles ' + ({ ER: 'radier', EP: 'piédroits', ET: 'traverse' })[key], d: D[key], kind: 'densite', esp: 4, area: r3(area), mult: 1, maintien: 'epingle', code: '3001',
          segs: [{ l: r3(len2(sub(pts[0][1], pts[0][0]))), a: 90 }], hooks: [135, 135], sides: [1, -1],
          place: { items: pts.map((q) => ({ pts: q, hs: [1, -1] })), tag: { seg: 0, t: 0.5 } }, longi: longiPts ? { items: longiPts.map((q) => ({ pts: q })), tag: { seg: 0, t: 0.5 } } : null }, key);
      };
      const zEp = [0.45, 1.05].filter((z) => z < Math.min(1.5, L / 2) - 0.1).flatMap((z) => [z, L - z]);
      if (er >= 0.30 - 1e-9) {
        const ya = c, yb = er - ca, xs = cells.flatMap((x0) => [x0 + O / 4, x0 + 3 * O / 4]);
        epingles('ER', Bext * L, xs.map((x) => [[x, ya], [x, yb]]), zEp.map((z) => [[z, ya], [z, yb]]));
      }
      // ── PIÉDROITS ── courantes : de la reprise (y = er) à la traverse, retour d'ancrage dans la traverse
      const yLegE = Hext - c - M.TS - M.CE / 2, legCE = r3(Math.min(p.recouv * nom(D.CE), Bext / 2 - c));
      const pCE = [[x10, er], [x10, yLegE], [x10 - M.CE / 2 + legCE, yLegE]];
      mk({ role: 'Piédroits — courante face extérieure (recouvre l’attente, retour 50Ø sous la nappe sup. de traverse)', d: D.CE, kind: 'reparti', esp: 0.15, distLen: lr, mult: 2,
        segs: segsAx(pCE, M.CE), hooks: [0, 0], sides: [1, -1], place: { items: items2(pCE), tag: { seg: 0, t: 0.62 } } }, 'CE');
      const yTop = Hext - c - M.TS - M.CE;
      const yF11a = er + 0.05, yF11b = yTop - M.FPE / 2 - 0.02;
      const xF11 = c + M.CE + M.AE + M.FPE / 2, xF13 = ep - ca - M.CI - M.AI - M.FPI / 2;
      mk({ role: 'Piédroits — filants face extérieure', d: D.FPE, kind: 'filant', esp: 0.20, distLen: r3(Hi), mult: 2,
        segs: [{ l: lr, a: 0 }], hooks: [0, 0], sides: [1, -1],
        place: { dots: [{ mode: 'poly', pts: [[xF11, yF11a], [xF11, yF11b]] }, { mode: 'poly', pts: [[Bext - xF11, yF11a], [Bext - xF11, yF11b]] }], tag: 1 } }, 'FPE');
      const yLegI = yTraverse + ca + M.TI + M.CI / 2, xEndC = c + M.CE + M.TI;
      const pCI = [[x12, er], [x12, yLegI], [xEndC + M.CI / 2, yLegI]];
      mk({ role: 'Piédroits — courante face intérieure (recouvre l’attente, retour en travers du piédroit)', d: D.CI, kind: 'reparti', esp: 0.15, distLen: lr, mult: 2,
        segs: segsAx(pCI, M.CI), hooks: [0, 0], sides: [1, -1], place: { items: items2(pCI), tag: { seg: 0, t: 0.62 } } }, 'CI');
      mk({ role: 'Piédroits — filants face intérieure', d: D.FPI, kind: 'filant', esp: 0.20, distLen: r3(Hi), mult: 2,
        segs: [{ l: lr, a: 0 }], hooks: [0, 0], sides: [1, -1],
        place: { dots: [{ mode: 'poly', pts: [[xF13, er + G + 0.05], [xF13, yTraverse - G - 0.05]] }, { mode: 'poly', pts: [[Bext - xF13, er + G + 0.05], [Bext - xF13, yTraverse - G - 0.05]] }], tag: 1 } }, 'FPI');
      if (ep >= 0.30 - 1e-9) {
        const xa2 = c, xb2 = ep - ca, ys = [er + Hi * 0.3, er + Hi * 0.7];
        const pts = ys.map((y) => [[xa2, y], [xb2, y]]);
        epingles('EP', 2 * Hi * L, pts.concat(pts.map(mir)));
        const b = bars[bars.length - 1]; b.segs[0].a = 0;
      }
      // ── PIÉDROITS INTERMÉDIAIRES (dalots à plusieurs ouvertures) : deux faces identiques, symétriques par rapport à l'axe du voile ──
      if (n > 1) {
        const walls = cells.slice(0, -1).map((x0) => r3(x0 + O));          // nu gauche de chaque piédroit intermédiaire
        const sym = (pts, xw) => pts.map((q) => [2 * (xw + ei / 2) - q[0], q[1]]);
        const both = (mkPts) => walls.flatMap((xw) => { const P1 = mkPts(xw); return [{ pts: P1 }, { pts: sym(P1, xw) }]; });
        // attentes : L dont le pied repose sur les nappes inférieures du radier, retour vers la cellule voisine
        const l0m = Math.min(p.recouv * nom(D.AM), Hi - 0.1), legM = r3(Math.min(p.recouv * nom(D.AM), O / 2, SM ? Math.min(...SM.slice(1, -1).map((q) => r3(q.x1 - q.x0))) / 2 - c : Infinity)), yAM = yAI;
        const pAM = (xw) => { const x = xw + ca + M.AM / 2; return [[x - legM + M.AM / 2, yAM], [x, yAM], [x, er + l0m]]; };
        mk({ role: 'Attentes des piédroits intermédiaires — 2 faces (L, recouvrement ' + fmtCote(r3(l0m)) + ' m)', d: D.AM, kind: 'reparti', esp: 0.15, distLen: lr, mult: 2 * walls.length,
          segs: segsAx(pAM(walls[0]), M.AM), hooks: [0, 0], sides: [1, -1], place: { items: both(pAM), tag: { seg: 1, t: 0.35 } },
          lapDim: walls.flatMap((xw) => [{ x: xw, y0: er + G, y1: r3(er + l0m), side: -1, l: r3(l0m) }, { x: r3(xw + ei), y0: er + G, y1: r3(er + l0m), side: 1, l: r3(l0m) }]) }, 'AM');
        // courantes : de la reprise à la traverse, retour d'ancrage sous la nappe supérieure, vers la cellule voisine
        const yLegM = Hext - c - M.TS - M.CM / 2, legCM = r3(Math.min(p.recouv * nom(D.CM), O / 2));
        const pCM = (xw) => { const x = xw + ca + M.AM + M.CM / 2; return [[x, er], [x, yLegM], [x + M.CM / 2 - legCM, yLegM]]; };
        mk({ role: 'Piédroits intermédiaires — courantes 2 faces (recouvrent les attentes, retour 50Ø dans la traverse)', d: D.CM, kind: 'reparti', esp: 0.15, distLen: lr, mult: 2 * walls.length,
          segs: segsAx(pCM(walls[0]), M.CM), hooks: [0, 0], sides: [1, -1], place: { items: both(pCM), tag: { seg: 0, t: 0.62 } } }, 'CM');
        const xFm = (xw) => xw + ca + M.AM + M.CM + M.FPM / 2;
        mk({ role: 'Piédroits intermédiaires — filants 2 faces', d: D.FPM, kind: 'filant', esp: 0.20, distLen: r3(Hi), mult: 2 * walls.length,
          segs: [{ l: lr, a: 0 }], hooks: [0, 0], sides: [1, -1],
          place: { dots: walls.flatMap((xw) => { const x = xFm(xw), xs2 = 2 * (xw + ei / 2) - x; return [{ mode: 'poly', pts: [[x, er + G + 0.05], [x, yTraverse - G - 0.05]] }, { mode: 'poly', pts: [[xs2, er + G + 0.05], [xs2, yTraverse - G - 0.05]] }]; }), tag: 1 } }, 'FPM');
      }
      // ── TRAVERSE ──
      const y20 = yTraverse + ca + M.TI / 2, x20 = c + M.CE + M.TI / 2, yt20 = Hext - c - M.TS - M.CE;
      const p20 = [[x20, yt20], [x20, y20], [Bext - x20, y20], [Bext - x20, yt20]];
      mk({ role: 'Traverse — nappe inférieure transversale (U, retours fermant l’about)', d: D.TI, kind: 'reparti', esp: 0.15, distLen: lr, mult: 1,
        segs: segsAx(p20, M.TI), hooks: [0, 0], sides: [1, -1], place: { items: [{ pts: p20 }], tag: { seg: 1, t: 0.5 } },
        longi: { dotsZ: [{ y: y20, z0: z0(M.TI), z1: z1(M.TI) }] } }, 'TI');
      const yF21 = y20 + M.TI / 2 + M.FTI / 2, y23 = Hext - c - M.TS / 2, yF24 = y23 - M.TS / 2 - M.CE - M.FTS / 2;
      const xb = c + M.CE + M.TI + 0.001;
      mk({ role: 'Traverse — filants inférieurs', d: D.FTI, kind: 'filant', esp: 0.20, distLen: r3(Bext - 2 * c), mult: 1,
        segs: segF(rT, 1), hooks: [0, 0], sides: [1, -1], place: { dots: [{ mode: 'poly', pts: [[xb + M.FTI / 2, yF21], [Bext - xb - M.FTI / 2, yF21]] }], tag: 1 },
        longi: filZ(yF21, 1, rT, M.FTI) }, 'FTI');
      gous(true, 'GS');
      mk({ role: 'Traverse — nappe supérieure transversale (droite)', d: D.TS, kind: 'reparti', esp: 0.15, distLen: lr, mult: 1,
        segs: [{ l: r3(Bext - 2 * c), a: 0 }], hooks: [0, 0], sides: [1, -1], place: { items: [{ pts: [[c, y23], [Bext - c, y23]] }], tag: { seg: 0, t: 0.5 } },
        longi: { dotsZ: [{ y: y23, z0: z0(M.TS), z1: z1(M.TS) }] } }, 'TS');
      mk({ role: 'Traverse — filants supérieurs', d: D.FTS, kind: 'filant', esp: 0.20, distLen: r3(Bext - 2 * c), mult: 1,
        segs: segF(rT, -1), hooks: [0, 0], sides: [1, -1], place: { dots: [{ mode: 'poly', pts: [[c + M.CE + M.FTS / 2, yF24], [Bext - c - M.CE - M.FTS / 2, yF24]] }], tag: -1 },
        longi: filZ(yF24, -1, rT, M.FTS) }, 'FTS');
      if (fermU) uJ('U25', yF21 + M.FTI / 2 + M.U25 / 2, yF24 - M.FTS / 2 - M.U25 / 2, 'Traverse — U de fermeture des joints du plot (vus en coupe longitudinale)');
      if (et >= 0.30 - 1e-9) {
        const ya = yTraverse + ca, yb = Hext - c, xs = cells.flatMap((x0) => [x0 + O / 4, x0 + 3 * O / 4]);
        epingles('ET', Bext * L, xs.map((x) => [[x, ya], [x, yb]]), zEp.map((z) => [[z, ya], [z, yb]]));
      }
      // ── PORTIQUE : pas de radier — semelles sous les piédroits (rive : 1, 2, 6, 7 ; intermédiaires : 31, 32, 36, 37) ──
      if (SM) {
        const RAD = new Set(['RI', 'FRI', 'RS', 'FRS', 'U8', 'ER', 'GI']);
        for (let i = bars.length - 1; i >= 0; i--) if (RAD.has(bars[i].key)) bars.splice(i, 1);
        const types = [['R', [SM[0], SM[SM.length - 1]]], ['I', SM.slice(1, -1)]].filter((t) => t[1].length);
        types.forEach(([T, list]) => {
          const W = r3(list[0].x1 - list[0].x0), nm = T === 'R' ? 'Semelles de rive' : 'Semelles intermédiaires', mI = M.RI, mS = M.RS;
          const yI = c + mI / 2, yS = er - ca - mS / 2, yFI = c + mI + M.FRI / 2, yFS = yS - mS / 2 - M.FRS / 2;
          const k = (s2) => 'S' + T + s2;
          mk({ role: nm + ' — nappe inférieure transversale (droite)', d: D.RI, kind: 'reparti', esp: 0.15, distLen: lr, mult: list.length,
            segs: [{ l: r3(W - 2 * c), a: 0 }], hooks: [0, 0], sides: [1, -1], place: { items: list.map((q) => ({ pts: [[q.x0 + c, yI], [q.x1 - c, yI]] })), tag: { seg: 0, t: 0.5 } } }, k('I'));
          const pS = (q) => [[q.x0 + c + mS / 2, yFI + M.FRI / 2 + mS / 2], [q.x0 + c + mS / 2, yS], [q.x1 - c - mS / 2, yS], [q.x1 - c - mS / 2, yFI + M.FRI / 2 + mS / 2]];
          mk({ role: nm + ' — nappe supérieure transversale (U, retours fermant l’about)', d: D.RS, kind: 'reparti', esp: 0.15, distLen: lr, mult: list.length,
            segs: segsAx(pS(list[0]), mS), hooks: [0, 0], sides: [1, -1], place: { items: list.map((q) => ({ pts: pS(q) })), tag: { seg: 1, t: 0.5 } } }, k('S'));
          mk({ role: nm + ' — filants inférieurs', d: D.FRI, kind: 'filant', esp: 0.20, distLen: r3(W - 2 * c), mult: list.length,
            segs: [{ l: r3(L - 2 * c), a: 0 }], hooks: [0, 0], sides: [1, -1], place: { dots: list.map((q) => ({ mode: 'poly', pts: [[q.x0 + c + M.FRI / 2, yFI], [q.x1 - c - M.FRI / 2, yFI]] })), tag: 1 } }, k('F'));
          mk({ role: nm + ' — filants supérieurs', d: D.FRS, kind: 'filant', esp: 0.20, distLen: r3(W - 2 * c), mult: list.length,
            segs: [{ l: r3(L - 2 * c), a: 0 }], hooks: [0, 0], sides: [1, -1], place: { dots: list.map((q) => ({ mode: 'poly', pts: [[q.x0 + c + mS + M.FRS / 2, yFS], [q.x1 - c - mS - M.FRS / 2, yFS]] })), tag: -1 } }, k('FS'));
        });
      }
      bars.sort((a, b2) => Number(a.id) - Number(b2.id));
      return bars;
    },
  };

  /* Tablier en dalle (PSI-DA, ponts-dalles BA) — ferraillage façon plans KLE (OA30 Taounate, BC Voie Express, OA6).
     Coupe transversale : x depuis le bord gauche de l'encorbellement (0 → W), y depuis l'intrados de la nervure (0 → h).
     Longitudinalement : z depuis l'about gauche du tablier (0 → L). Le dimensionnement vient de l'enveloppe ELU des moments
     (g.env = [{ z, inf, sup }] : sections d'acier requises, m², pour toute la largeur), calculée par le Composer.
     Aciers : LST1 filants supérieurs continus · LST2… chapeaux sur appuis · LIT1 filants inférieurs continus · LIT2… renforts
     en travée (alternés avec LIT1) · armatures transversales sup. (U fermant les encorbellements) et inf. (U suivant les flancs) ·
     filants d'encorbellement · épingles · U de fermeture des abouts · frettes des bossages d'appui. */
  const dalle = {
    id: 'dalle',
    label: 'Tablier en dalle (PSI-DA)',
    fields: [
      fld('W', 'Largeur du tablier W', 10.50, 4, 30), fld('h', 'Épaisseur de la nervure h', 0.70, 0.3, 1.6),
      fld('lc', 'Encorbellement lc', 1.60, 0, 4), fld('et', 'Épaisseur en bout d’encorbellement', 0.20, 0.15, 0.5),
      fld('er', 'Épaisseur à l’enracinement', 0.35, 0.2, 0.9), fld('dn', 'Fruit des flancs de nervure', 0.15, 0, 0.6),
      fld('L', 'Longueur du tablier L', 47.0, 5, 200, 0.05),
    ],
    derive(g) {
      const lc = Math.max(0, g.lc || 0), dn = lc > 0 ? Math.max(0, g.dn || 0) : 0;
      const Bb = r3(g.W - 2 * lc - 2 * dn);
      return Object.assign({}, g, { lc, dn, Bb, Bext: g.W, Hext: g.h, xb0: r3(lc + dn), xb1: r3(g.W - lc - dn) });
    },
    validate(g) { const e = []; if (!(g.W > 2 * (g.lc || 0) + 1)) e.push('Encorbellements trop larges pour la largeur du tablier.'); if (!(g.er < g.h)) e.push('L’épaisseur à l’enracinement doit être inférieure à celle de la nervure.'); return e; },
    outline(g) {
      const { W, h, lc, et, er, dn } = this.derive(g);
      return lc > 0 ? [[0, h], [0, h - et], [lc, h - er], [lc + dn, 0], [W - lc - dn, 0], [W - lc, h - er], [W, h - et], [W, h]] : [[0, 0], [W, 0], [W, h], [0, h]];
    },
    propose(g0, params, dMap) {
      const p = Object.assign({}, DEFAULT_PARAMS, params), g = this.derive(g0), c = p.cTab || 0.04;
      const { W, h, lc, et, er, dn, L, Bb } = g, env = (g.env || []).slice().sort((a, b) => a.z - b.z);
      const sups = (g.sups || []).slice().sort((a, b) => a.z - b.z), spans = [];
      for (let i = 0; i < sups.length - 1; i++) spans.push({ i, z0: sups[i].z, z1: sups[i + 1].z, a: sups[i].id, b: sups[i + 1].id });
      const A = (d) => Math.PI * d * d / 4e6, nb = (w, e) => Math.floor(w / e + 1e-9) + 1, bars = [];
      let id = 0; const mk = (b) => { b.id = String(++id); bars.push(b); return b; };
      const ov = (k, d) => (dMap && dMap[String(k)]) || d;
      const maxOf = (k, z0, z1) => env.filter((q) => q.z >= z0 - 1e-6 && q.z <= z1 + 1e-6).reduce((m, q) => Math.max(m, q[k] || 0), 0);
      // zone où le besoin dépasse une capacité : [za, zb] ∩ [z0, z1]
      const zone = (k, cap, z0, z1) => { const pts = env.filter((q) => q.z >= z0 - 1e-6 && q.z <= z1 + 1e-6 && (q[k] || 0) > cap); return pts.length ? [pts[0].z, pts[pts.length - 1].z] : null; };
      // ── nappe inférieure longitudinale ──
      const wB = r3(Bb - 2 * c), AinfMax = maxOf('inf', 0, L);
      let dI = 32, eI = 0.15; for (const d of [16, 20, 25, 32]) { if (nb(wB, 0.15) * A(d) >= AinfMax) { dI = d; break; } }
      if (nb(wB, 0.15) * A(dI) < AinfMax) { eI = 0.10; dI = [25, 32, 40].find((d) => nb(wB, 0.10) * A(d) >= AinfMax) || 40; }
      dI = ov(3, dI);
      const e1 = 2 * eI, n1 = nb(wB, e1), cap1 = n1 * A(dI), mI = encM(dI);
      const yLI = c + mI / 2;
      // ── nappe supérieure longitudinale ──
      const wT = r3(W - 2 * c), dS1 = ov(1, 16), nS1 = nb(wT, 0.15), capS1 = nS1 * A(dS1), mS = encM(dS1);
      const ySL = h - c - mS / 2;
      // ── transversales ──
      const AperI = AinfMax / Math.max(1, wB), AperS = maxOf('sup', 0, L) / Math.max(1, wT);
      const dTI = ov(6, [12, 14, 16, 20].find((d) => A(d) / 0.15 >= 0.25 * AperI) || 20);
      const dTS = ov(5, Math.max(14, [12, 14, 16, 20].find((d) => A(d) / 0.15 >= 0.25 * AperS) || 20));
      const mTI = encM(dTI), mTS = encM(dTS);
      const yTI = c + mI + mTI / 2, yTS = h - c - mS - mTS / 2;
      const zA = c, zB = r3(L - c), Lb = r3(zB - zA);
      // 1 — LST1 : filants supérieurs continus sur toute la largeur
      mk({ grp: 'LST', role: 'LST1 — filants supérieurs continus', d: dS1, kind: 'filant', esp: 0.15, distLen: wT, mult: 1,
        segs: [{ l: Lb, a: 0 }], hooks: [0, 0], sides: [1, -1], place: { dots: [{ mode: 'poly', pts: [[c, ySL], [W - c, ySL]] }], tag: -1 }, zon: [[zA, zB]], nappe: 'sup', y: ySL });
      // 2… — chapeaux sur appuis (alternés avec LST1, sur la largeur de la nervure)
      const wNt = r3(W - 2 * lc - 2 * c), chap = [];
      sups.forEach((sp, j) => {
        if (j === 0 || j === sups.length - 1) return;
        const Asup = maxOf('sup', sp.z - 0.5 * (sp.z - sups[j - 1].z), sp.z + 0.5 * (sups[j + 1].z - sp.z));
        if (!(Asup > capS1)) return;
        let d2 = 16; for (const d of [16, 20, 25, 32]) { d2 = d; if (capS1 + nb(wNt - 0.15, 0.15) * A(d) >= Asup) break; }
        const zn = zone('sup', capS1, sups[j - 1].z, sups[j + 1].z) || [sp.z - 1, sp.z + 1], la = 0.9 * (h - c) + 40 * d2 / 1000;
        const za = Math.max(zA, zn[0] - la), zb = Math.min(zB, zn[1] + la);
        chap.push({ sp, d: d2, za: r3(za), zb: r3(zb) });
      });
      chap.forEach((q) => {
        const same = bars.find((b) => b.chap && b.d === q.d && Math.abs(b.segs[0].l - r3(q.zb - q.za)) < 0.01);
        if (same) { same.mult++; same.zon.push([q.za, q.zb]); same.role += ', ' + q.sp.id; return; }
        mk({ grp: 'LST', chap: true, role: 'Chapeaux sur appui ' + q.sp.id, d: ov(id + 1, q.d), kind: 'filant', esp: 0.15, distLen: r3(wNt - 0.15), mult: 1,
          segs: [{ l: r3(q.zb - q.za), a: 0 }], hooks: [0, 0], sides: [1, -1], place: { dots: [{ mode: 'poly', pts: [[lc + c + 0.075, ySL], [W - lc - c - 0.075, ySL]] }], tag: -1 }, zon: [[q.za, q.zb]], nappe: 'sup', y: ySL });
      });
      // LIT1 : filants inférieurs continus (un sur deux)
      const xI0 = lc + dn + c, xI1 = W - lc - dn - c;
      mk({ grp: 'LIT', role: 'LIT1 — filants inférieurs continus', d: dI, kind: 'filant', esp: e1, distLen: wB, mult: 1,
        segs: [{ l: Lb, a: 0 }], hooks: [0, 0], sides: [1, -1], place: { dots: [{ mode: 'poly', pts: [[xI0, yLI], [xI1, yLI]] }], tag: 1 }, zon: [[zA, zB]], nappe: 'inf', y: yLI });
      // LIT2… : renforts en travée (alternés)
      spans.forEach((sp) => {
        const zn = zone('inf', cap1, sp.z0, sp.z1); if (!zn) return;
        const la = 0.9 * (h - c) + 40 * dI / 1000, za = r3(Math.max(zA, zn[0] - la)), zb = r3(Math.min(zB, zn[1] + la));
        const same = bars.find((b) => b.ren && Math.abs(b.segs[0].l - r3(zb - za)) < 0.01);
        if (same) { same.mult++; same.zon.push([za, zb]); same.role += ', ' + sp.a + '-' + sp.b; return; }
        mk({ grp: 'LIT', ren: true, role: 'Renforts inférieurs travée ' + sp.a + '-' + sp.b, d: dI, kind: 'filant', esp: e1, distLen: r3(wB - e1), mult: 1,
          segs: [{ l: r3(zb - za), a: 0 }], hooks: [0, 0], sides: [1, -1], place: { dots: [{ mode: 'poly', pts: [[xI0 + e1 / 2, yLI], [xI1 - e1 / 2, yLI]] }], tag: 1 }, zon: [[za, zb]], nappe: 'inf', y: yLI });
      });
      // armatures transversales supérieures : U, retours dans les bouts d'encorbellement
      const yTipS = h - et + c + mTS / 2, xS = c + mTS / 2;
      const pTS = lc > 0 ? [[xS, yTipS], [xS, yTS], [W - xS, yTS], [W - xS, yTipS]] : [[xS, yTS], [W - xS, yTS]];
      mk({ grp: 'ARM. TRANS. SUP', role: 'Armatures transversales supérieures (U fermant les encorbellements)', d: dTS, kind: 'reparti', esp: 0.15, distLen: Lb, mult: 1,
        segs: segsOf(pTS), hooks: [0, 0], sides: [1, -1], place: { items: [{ pts: pTS }], tag: { seg: lc > 0 ? 1 : 0, t: 0.3 } }, nappe: 'sup', trans: true });
      // armatures transversales inférieures : U suivant les flancs de la nervure
      const off = c + mTI / 2, fl = (x0, y0, x1, y1, sg) => { const v = [x1 - x0, y1 - y0], l = Math.hypot(v[0], v[1]), n = [-v[1] / l * sg, v[0] / l * sg]; return [[x0 + n[0] * off, y0 + n[1] * off], [x1 + n[0] * off, y1 + n[1] * off]]; };
      let pTI;
      if (lc > 0) {
        const fL = fl(lc, h - er, lc + dn, 0, 1), fR = fl(W - lc - dn, 0, W - lc, h - er, 1);
        const yb = yTI, xl = fL[0][0] + (fL[1][0] - fL[0][0]) * ((yb - fL[0][1]) / (fL[1][1] - fL[0][1] || 1)), xr = fR[0][0] + (fR[1][0] - fR[0][0]) * ((yb - fR[0][1]) / (fR[1][1] - fR[0][1] || 1));
        const yUp = h - er - c;
        const xlU = fL[0][0] + (fL[1][0] - fL[0][0]) * ((yUp - fL[0][1]) / (fL[1][1] - fL[0][1] || 1)), xrU = fR[0][0] + (fR[1][0] - fR[0][0]) * ((yUp - fR[0][1]) / (fR[1][1] - fR[0][1] || 1));
        pTI = [[xlU, yUp], [xl, yb], [xr, yb], [xrU, yUp]];
      } else pTI = [[c, yTI], [W - c, yTI]];
      mk({ grp: 'ARM. TRANS. INF', role: 'Armatures transversales inférieures (U suivant les flancs)', d: dTI, kind: 'reparti', esp: 0.15, distLen: Lb, mult: 1,
        segs: segsOf(pTI), hooks: [0, 0], sides: [1, -1], place: { items: [{ pts: pTI }], tag: { seg: 1, t: 0.7 } }, nappe: 'inf', trans: true });
      // filants inférieurs des encorbellements
      if (lc > 0.3) {
        const dF = 10, mF = encM(dF), yAt = (x) => h - et - (er - et) * x / lc + c + mF / 2;
        const xa = c + 0.10, xb = lc - 0.10, n = nb(xb - xa, 0.20);
        mk({ grp: 'FILANTS ENCORB.', role: 'Filants inférieurs des encorbellements', d: ov(id + 1, dF), kind: 'filant', esp: 0.20, distLen: r3(xb - xa), mult: 2,
          segs: [{ l: Lb, a: 0 }], hooks: [0, 0], sides: [1, -1], place: { dots: [{ mode: 'poly', pts: [[xa, yAt(xa)], [xb, yAt(xb)]] }, { mode: 'poly', pts: [[W - xa, yAt(xa)], [W - xb, yAt(xb)]] }], tag: 1 }, zon: [[zA, zB]], nappe: 'enc', n });
      }
      // épingles (maintien des nappes) dans la nervure
      const ya = c, yb2 = h - c, xsE = [0.25, 0.5, 0.75].map((t) => lc + dn + Bb * t);
      mk({ grp: 'CADRES ET ETRIERS', role: 'Épingles de la nervure', d: 10, kind: 'densite', esp: 4, area: r3((W - 2 * lc) * L), mult: 1, maintien: 'epingle',
        segs: [{ l: r3(yb2 - ya), a: 90 }], hooks: [135, 135], sides: [1, -1], place: { items: xsE.map((x) => ({ pts: [[x, ya], [x, yb2]], hs: [1, -1] })), tag: { seg: 0, t: 0.5 } } });
      // U de fermeture des abouts (vus en coupe longitudinale)
      const dU = 12, lb = r3(Math.min(p.recouv * dU / 1000, L / 4));
      mk({ grp: 'ARMATURES DE FERMETURE', role: 'U de fermeture des abouts', d: dU, kind: 'reparti', esp: 0.15, distLen: r3(W - 2 * c), mult: 2,
        segs: [{ l: lb, a: 180 }, { l: r3(h - 2 * c), a: -90 }, { l: lb, a: 0 }], hooks: [0, 0], sides: [1, -1], place: {}, about: lb });
      // bossages d'appui : frettes en deux nappes croisées
      const nApp = Math.max(0, g.nApp || 0);
      if (nApp > 0) {
        const bB = g.bBoss || 0.80;
        mk({ grp: 'BOSSAGES', role: 'Frettes des bossages d’appui (2 nappes croisées)', d: 10, kind: 'unite', count: 4 * nb(bB - 2 * 0.03, 0.10), mult: nApp,
          segs: [{ l: r3(bB - 0.06), a: 0 }], hooks: [0, 0], sides: [1, -1], place: {} });
      }
      return bars;
    },
  };

  /* Poutre préfabriquée (VIPP, PRAD, PPBA) — ferraillage passif façon plans KLE (Adroum PK145, Lahdar, Kert, CIMAT).
     Coupe : x de 0 à btab (bord gauche de la table), y depuis la sous-face du talon (0 → hb). Long de la poutre : z de 0 à Lp.
     g.kind : 'PPBA' (aciers principaux en lits, arrêtés sur l'épure de M) ou 'VIPP' / 'PRAD' (précontrainte : filants constructifs).
     g.Med (kN·m) et g.Ved (kN) : efforts ELU maximaux d'une poutre ; g.ap : distance about → axe d'appui. */
  const poutre = {
    id: 'poutre', label: 'Poutre préfabriquée (VIPP, PRAD, PPBA)',
    fields: [fld('btab', 'Largeur de table', 1.50, 0.5, 3), fld('etab', 'Épaisseur de table', 0.12, 0.08, 0.3), fld('gtab', 'Gousset de table', 0.07, 0, 0.3), fld('b0', 'Épaisseur d’âme', 0.20, 0.12, 0.6),
      fld('bt', 'Largeur du talon', 0.80, 0.2, 1.5), fld('ht', 'Hauteur du talon', 0.21, 0.1, 0.6), fld('gs', 'Gousset du talon', 0.25, 0, 0.6), fld('hb', 'Hauteur de la poutre', 2.00, 0.5, 3.5), fld('Lp', 'Longueur de la poutre', 30.55, 5, 60, 0.05)],
    derive(g) { return Object.assign({}, g, { Bext: g.btab, Hext: g.hb, xc: g.btab / 2 }); },
    validate() { return []; },
    outline(g) {
      const { btab, etab, gtab, b0, bt, ht, gs, hb } = g, xc = btab / 2;
      const R = [[xc + btab / 2, hb], [xc + btab / 2, hb - etab], [xc + b0 / 2, hb - etab - gtab], [xc + b0 / 2, ht + gs], [xc + bt / 2, ht], [xc + bt / 2, 0]];
      return R.concat(R.slice().reverse().map((q) => [2 * xc - q[0], q[1]])).filter((q, i, a) => !i || Math.hypot(q[0] - a[i - 1][0], q[1] - a[i - 1][1]) > 1e-9);
    },
    propose(g0, params, dMap) {
      const p = Object.assign({}, DEFAULT_PARAMS, params), g = this.derive(g0), c = p.cPoutre || 0.03;
      const { btab, etab, gtab, b0, bt, ht, gs, hb, Lp } = g, xc = btab / 2, kind = g.kind || 'VIPP', ppba = kind === 'PPBA';
      const A = (d) => Math.PI * d * d / 4e6, bars = []; let id = 0;
      const mk = (b) => { b.id = String(++id); bars.push(b); return b; };
      const d_ = hb + (g.eh || 0.2) - 0.10, z = 0.9 * d_, fyd = 435e3, ap = g.ap || 0.30, Med = g.Med || 0, Ved = g.Ved || 0;
      // ── étriers : zones d'espacement d'après l'effort tranchant (cot θ = 1,5 ; V décroît linéairement jusqu'à 35 % au milieu) ──
      const dSt = ov(dMap, 'st', Ved > 900 ? 12 : 10), mSt = encM(dSt), Asw = 2 * A(dSt), cot = ppba ? 1.5 : 2.0;
      const sMax = Math.min(0.30, 0.75 * d_), grid = [0.10, 0.125, 0.15, 0.20, 0.25, 0.30].filter((v) => v <= sMax + 1e-9);
      const Vz = (zz) => { const xi = Math.min(1, Math.max(0, (zz - ap) / (Lp / 2 - ap))); return Ved * (1 - 0.65 * xi); };
      const sOf = (zz) => { const s0 = Vz(zz) > 1 ? Asw * z * fyd * cot / Vz(zz) : sMax; let r = grid[0]; grid.forEach((v) => { if (v <= s0 + 1e-9) r = v; }); return r; };
      const zones = []; let zc = c;
      const z0end = Math.min(Lp / 2, ap + 0.60);   // zone 0 : about et appui, pas minimal
      zones.push({ nm: '0', s: grid[0], a: zc, b: z0end }); zc = z0end;
      while (zc < Lp / 2 - 1e-6) {
        const s = sOf(zc); let zb = zc; while (zb < Lp / 2 - 1e-6 && sOf(zb) === s) zb += 0.25;
        zb = Math.min(Lp / 2, zb); const last = zones[zones.length - 1];
        if (last.s === s) last.b = zb; else zones.push({ nm: String.fromCharCode(64 + zones.length), s, a: zc, b: zb });
        zc = zb;
      }
      // étrier d'âme : U de la sous-face du talon à la table, crosses à 135° dans la table
      const yB = c + mSt / 2, yT = hb - c - mSt / 2, xa = xc - b0 / 2 + c + mSt / 2, xb = xc + b0 / 2 - c - mSt / 2;
      const xta = xc - bt / 2 + c + mSt / 2, xtb = xc + bt / 2 - c - mSt / 2, yTal = ht - c - mSt / 2;
      zones.forEach((zn) => {
        const Lz = r3(zn.b - zn.a), n = Math.max(1, Math.round(Lz / zn.s));
        mk({ grp: 'CADRES ET ETRIERS', role: 'Zone ' + zn.nm + ' — étriers d’âme e=' + fmtCote(zn.s), zone: zn, d: dSt, kind: 'unite', count: n, mult: 2, esp: zn.s, maintien: '',
          segs: segsOf([[xa, yT], [xa, yB], [xb, yB], [xb, yT]]), hooks: [135, 135], sides: [1, -1],
          place: { items: [{ pts: [[xa, yT], [xa, yB], [xb, yB], [xb, yT]], hs: [1, -1] }], tag: { seg: 0, t: 0.55 } } });
      });
      const nCad = Math.round(zones.reduce((s0, zn) => s0 + (zn.b - zn.a) / Math.max(zn.s, 0.20), 0));
      mk({ grp: 'CADRES ET ETRIERS', role: 'Cadres du talon', d: 10, kind: 'unite', count: nCad, mult: 2,
        segs: segsOf([[xta, yTal], [xta, yB], [xtb, yB], [xtb, yTal], [xta, yTal]]), hooks: [0, 0], sides: [1, -1], closed: true, place: { items: [{ pts: [[xta, yTal], [xta, yB], [xtb, yB], [xtb, yTal], [xta, yTal]] }], tag: { seg: 1, t: 0.25 } } });
      // ── aciers principaux (PPBA) : lits dans le talon, arrêtés sur l'épure ; filants constructifs (VIPP, PRAD) ──
      const wTal = bt - 2 * c - 2 * mSt;
      if (ppba && Med > 0) {
        const Areq = Med / (z * fyd);
        let dP = 32; for (const d of [20, 25, 32]) { dP = d; const nl = Math.floor((wTal + 1.5 * d / 1000) / (2.5 * d / 1000)); if (nl * A(d) * 4 >= Areq) break; }
        const mP = encM(dP), nl = Math.max(2, Math.floor((wTal + 0.6 * mP) / (2.2 * mP))), nLits = Math.max(1, Math.ceil(Areq / (nl * A(dP))));
        for (let k = 0; k < nLits; k++) {
          const y = c + mSt + mP / 2 + k * 2 * mP, capBelow = k * nl * A(dP);
          // M(ξ) = Med·4ξ(1−ξ) ⇒ zone où M > MR(lits inférieurs)
          const ratio = capBelow * z * fyd / Med, half = ratio >= 1 ? 0 : 0.5 * Math.sqrt(1 - Math.min(1, ratio));
          const la = 0.9 * d_ + 40 * dP / 1000, za = k === 0 ? c : r3(Math.max(c, Lp / 2 - half * Lp - la)), zb = k === 0 ? r3(Lp - c) : r3(Math.min(Lp - c, Lp / 2 + half * Lp + la));
          const xs = (x0, x1) => [[x0, y], [x1, y]];
          mk({ grp: 'ACIERS PRINCIPAUX', role: 'Lit n°' + (k + 1) + ' — aciers principaux', d: dP, kind: 'filant', esp: r3((wTal - mP) / Math.max(1, nl - 1)), distLen: r3(wTal - mP), mult: 1, lit: k + 1,
            segs: [{ l: r3(zb - za), a: 0 }], hooks: [0, 0], sides: [1, -1], place: { dots: [{ mode: 'poly', pts: xs(xta + mSt / 2 + mP / 2, xtb - mSt / 2 - mP / 2) }], tag: 1 }, zon: [[za, zb]], y });
        }
      } else {
        const dT = 14, mT = encM(dT), y = c + mSt + mT / 2;
        mk({ grp: 'FILANTS DU TALON', role: 'Filants du talon', d: dT, kind: 'filant', esp: r3((wTal - mT) / 3), distLen: r3(wTal - mT), mult: 1,
          segs: [{ l: r3(Lp - 2 * c), a: 0 }], hooks: [0, 0], sides: [1, -1], place: { dots: [{ mode: 'poly', pts: [[xta + mSt / 2 + mT / 2, y], [xtb - mSt / 2 - mT / 2, y]] }, { mode: 'poly', pts: [[xta + mSt / 2 + mT / 2, ht - c - mSt - mT / 2], [xtb - mSt / 2 - mT / 2, ht - c - mSt - mT / 2]] }], tag: 1 }, zon: [[c, r3(Lp - c)]], y });
      }
      // ── aciers de peau de l'âme ──
      const dPe = 12, mPe = encM(dPe), y0 = ht + gs + 0.05, y1 = hb - etab - gtab - 0.05, nPe = Math.max(2, Math.round((y1 - y0) / 0.20) + 1);
      mk({ grp: 'ACIERS DE PEAU', role: 'Aciers de peau de l’âme (2 faces)', d: dPe, kind: 'filant', esp: r3((y1 - y0) / (nPe - 1)), distLen: r3(y1 - y0), mult: 2,
        segs: [{ l: r3(Lp - 2 * c), a: 0 }], hooks: [0, 0], sides: [1, -1], place: { dots: [{ mode: 'poly', pts: [[xa + mSt / 2 + mPe / 2, y0], [xa + mSt / 2 + mPe / 2, y1]] }, { mode: 'poly', pts: [[xb - mSt / 2 - mPe / 2, y0], [xb - mSt / 2 - mPe / 2, y1]] }], tag: 1 } });
      // ── table : aciers transversaux de tablette et filants ──
      const dTb = 10, mTb = encM(dTb), yTb = hb - c - mTb / 2;
      mk({ grp: 'ACIERS DE TABLETTE', role: 'Aciers transversaux de la table', d: dTb, kind: 'reparti', esp: 0.20, distLen: r3(Lp - 2 * c), mult: 1,
        segs: [{ l: r3(btab - 2 * c), a: 0 }], hooks: [0, 0], sides: [1, -1], place: { items: [{ pts: [[c, yTb], [btab - c, yTb]] }], tag: { seg: 0, t: 0.2 } } });
      const yFt = yTb - mTb / 2 - encM(10) / 2;
      mk({ grp: 'ACIERS DE TABLETTE', role: 'Filants de la table', d: 10, kind: 'filant', esp: 0.25, distLen: r3(btab - 2 * c - 0.1), mult: 1,
        segs: [{ l: r3(Lp - 2 * c), a: 0 }], hooks: [0, 0], sides: [1, -1], place: { dots: [{ mode: 'poly', pts: [[c + 0.05, yFt], [btab - c - 0.05, yFt]] }], tag: -1 } });
      // ── about : frettes et barre bouclée ──
      mk({ grp: 'FRETTE & COIN', role: 'Frettes d’about (sous appareil d’appui)', d: 12, kind: 'unite', count: 6, mult: 2, segs: segsOf([[0, 0], [r3(bt - 2 * c), 0], [r3(bt - 2 * c), 0.40], [0, 0.40], [0, 0]]), hooks: [0, 0], sides: [1, -1], closed: true, place: {} });
      if (g.cab && g.cab.n > 0) {   // VIPP : frettage des ancrages et barre bouclée d'about (plans KLE PK145, Lahdar)
        const nC = g.cab.n, lb = r3(Math.max(0.80, 50 * 16 / 1000)), wb = r3(Math.max(0.2, (g.ba || b0) - 2 * c - 0.02));
        mk({ grp: 'FRETTE & COIN', role: 'Frettes d’ancrage (4 quadrillages derrière chaque plaque)', d: 12, kind: 'unite', count: 4 * nC, mult: 2, segs: segsOf([[0, 0], [0.30, 0], [0.30, 0.30], [0, 0.30], [0, 0]]), hooks: [0, 0], sides: [1, -1], closed: true, place: {}, frAnc: true });
        mk({ grp: 'FRETTE & COIN', role: 'Barre bouclée d’about (une par niveau d’ancrage)', d: 16, kind: 'unite', count: nC + 1, mult: 2, segs: [{ l: lb, a: 180 }, { l: wb, a: 90 }, { l: lb, a: 0 }], hooks: [0, 0], sides: [1, -1], place: {}, boucle: true });
      }
      return bars;
    },
  };
  const ov = (dMap, k, d) => (dMap && dMap[k]) || d;

  /* Hourdis des ponts à poutres (coulé sur prédalles) — plans KLE « Hourdis-Ferr » (Adroum, Lahdar, Kert, CIMAT).
     Coupe : x de 0 à W, y de 0 (sous-face de l'hourdis) à eh ; z le long du tablier (0 → L) ; g.xb : axes des poutres (depuis le bord gauche).
     Nappe sup. transversale (chapeaux sur poutres compris), nappe inf. transversale, répartitions longitudinales sup. et inf.,
     aciers de la dallette de continuité sur piles, filants de contre-corniche. */
  const hourdis = {
    id: 'hourdis', label: 'Hourdis (ponts à poutres)',
    fields: [fld('W', 'Largeur', 10.50, 4, 30), fld('eh', 'Épaisseur de l’hourdis', 0.20, 0.16, 0.4), fld('L', 'Longueur du tablier', 95, 5, 300, 0.05)],
    derive(g) { return Object.assign({}, g, { Bext: g.W, Hext: g.eh, h: g.eh, lc: 0, dn: 0 }); },
    validate() { return []; },
    outline(g) { return [[0, 0], [g.W, 0], [g.W, g.eh], [0, g.eh]]; },
    propose(g0, params) {
      const p = Object.assign({}, DEFAULT_PARAMS, params), g = this.derive(g0), c = p.cTab || 0.03, { W, eh, L } = g, bars = []; let id = 0;
      const mk = (b) => { b.id = String(++id); bars.push(b); return b; };
      const xb = (g.xb || []).slice().sort((a, b) => a - b), ent = xb.length > 1 ? (xb[xb.length - 1] - xb[0]) / (xb.length - 1) : 3;
      const dT = ent > 3.2 || eh < 0.20 ? 14 : 12, mT = encM(dT), dL = 10, mL = encM(dL), zA = c, zB = r3(L - c), Lb = r3(zB - zA);
      const yTs = eh - c - mT / 2, yLs = yTs - mT / 2 - mL / 2, yTi = c + mT / 2, yLi = yTi + mT / 2 + mL / 2;
      mk({ grp: 'NAPPE SUPÉRIEURE', role: 'Nappe supérieure transversale (chapeaux sur poutres compris)', d: dT, kind: 'reparti', esp: 0.15, distLen: Lb, mult: 1, nappe: 'sup', trans: true,
        segs: segsOf([[c, c + mT / 2], [c, yTs], [W - c, yTs], [W - c, c + mT / 2]]), hooks: [0, 0], sides: [1, -1], place: { items: [{ pts: [[c, c + mT / 2], [c, yTs], [W - c, yTs], [W - c, c + mT / 2]] }], tag: { seg: 1, t: 0.3 } } });
      mk({ grp: 'NAPPE SUPÉRIEURE', role: 'Nappe supérieure longitudinale (répartition)', d: dL, kind: 'filant', esp: 0.20, distLen: r3(W - 2 * c - 2 * mT), mult: 1, nappe: 'sup', y: yLs,
        segs: [{ l: Lb, a: 0 }], hooks: [0, 0], sides: [1, -1], place: { dots: [{ mode: 'poly', pts: [[c + mT + mL / 2, yLs], [W - c - mT - mL / 2, yLs]] }], tag: -1 }, zon: [[zA, zB]] });
      mk({ grp: 'NAPPE INFÉRIEURE', role: 'Nappe inférieure transversale (sur prédalles)', d: 12, kind: 'reparti', esp: 0.15, distLen: Lb, mult: 1, nappe: 'inf', trans: true,
        segs: [{ l: r3(W - 2 * c), a: 0 }], hooks: [0, 0], sides: [1, -1], place: { items: [{ pts: [[c, yTi], [W - c, yTi]] }], tag: { seg: 0, t: 0.62 } } });
      mk({ grp: 'NAPPE INFÉRIEURE', role: 'Nappe inférieure longitudinale (répartition)', d: dL, kind: 'filant', esp: 0.25, distLen: r3(W - 2 * c - 2 * mT), mult: 1, nappe: 'inf', y: yLi,
        segs: [{ l: Lb, a: 0 }], hooks: [0, 0], sides: [1, -1], place: { dots: [{ mode: 'poly', pts: [[c + mT + mL / 2, yLi], [W - c - mT - mL / 2, yLi]] }], tag: 1 }, zon: [[zA, zB]] });
      // dallette de continuité sur chaque pile (VIPP isostatiques à hourdis continu)
      const piles = (g.sups || []).slice(1, -1);
      if (piles.length) {
        const dD = 16, ld = 1.50 + 50 * dD / 1000 / 2;
        mk({ grp: 'DALLETTE DE CONTINUITÉ', role: 'Dallette de continuité — aciers longitudinaux supérieurs', d: dD, kind: 'filant', esp: 0.10, distLen: r3(W - 2 * c - 0.1), mult: piles.length, nappe: 'sup', chap: true, y: yLs,
          segs: [{ l: r3(2 * ld), a: 0 }], hooks: [0, 0], sides: [1, -1], place: { dots: [{ mode: 'poly', pts: [[c + mT + 0.05, yLs - 0.002], [W - c - mT - 0.05, yLs - 0.002]] }], tag: -1 }, zon: piles.map((q) => [r3(q.z - ld), r3(q.z + ld)]) });
      }
      // filants de contre-corniche
      mk({ grp: 'CONTRE CORNICHE', role: 'Filants de contre-corniche', d: 10, kind: 'unite', count: 4, mult: 2, segs: [{ l: Lb, a: 0 }], hooks: [0, 0], sides: [1, -1], place: {} });
      return bars;
    },
  };

  /* Entretoise d'about (ponts à poutres) — plans KLE « Entretoises-Ferr » : coupe type (ee × he), élévation entre poutres.
     Coupe : x de 0 à ee, y de 0 à he. Long de l'entretoise : z de 0 à Le (entre les nus des poutres de rive). Vérinage sous l'entretoise. */
  const entretoise = {
    id: 'entretoise', label: 'Entretoise d’about',
    fields: [fld('ee', 'Épaisseur', 0.40, 0.2, 1), fld('he', 'Hauteur', 1.70, 0.5, 3), fld('Le', 'Longueur', 9.0, 2, 30)],
    derive(g) { return Object.assign({}, g, { Bext: g.ee, Hext: g.he }); },
    validate() { return []; },
    outline(g) { return [[0, 0], [g.ee, 0], [g.ee, g.he], [0, g.he]]; },
    propose(g0, params) {
      const p = Object.assign({}, DEFAULT_PARAMS, params), g = this.derive(g0), c = p.cPoutre || 0.03, { ee, he, Le } = g, bars = []; let id = 0;
      const mk = (b) => { b.id = String(++id); bars.push(b); return b; };
      const A = (d) => Math.PI * d * d / 4e6, ent = g.ent || 3, R = g.Rv || 1500, Mv = R * ent / 4, z = 0.9 * (he - 0.08), fyd = 435e3;
      const dI = [16, 20, 25, 32].find((d) => 4 * A(d) * z * fyd >= Mv) || 32, dS = dI >= 25 ? 20 : 16;
      const dC = 10, mC = encM(dC), mI = encM(dI), mS = encM(dS), x0 = c + mC + mI / 2, x1 = ee - c - mC - mI / 2;
      const L = r3(Le - 2 * c), yI = c + mC + mI / 2, yS = he - c - mC - mS / 2;
      mk({ grp: 'ACIERS HORIZONTAUX', role: 'Aciers inférieurs (vérinage, 2 lits)', d: dI, kind: 'filant', esp: r3(x1 - x0), distLen: r3(x1 - x0), mult: 2, y: yI,
        segs: [{ l: 0.40, a: 90 }, { l: L, a: 0 }, { l: 0.40, a: -90 }], hooks: [0, 0], sides: [1, -1], place: { dots: [{ mode: 'poly', pts: [[x0, yI], [x1, yI]] }, { mode: 'poly', pts: [[x0, yI + 2 * mI], [x1, yI + 2 * mI]] }], tag: 1 }, zon: [[c, r3(Le - c)]] });
      mk({ grp: 'ACIERS HORIZONTAUX', role: 'Aciers supérieurs', d: dS, kind: 'filant', esp: r3(x1 - x0), distLen: r3(x1 - x0), mult: 1, y: yS,
        segs: [{ l: 0.40, a: -90 }, { l: L, a: 0 }, { l: 0.40, a: 90 }], hooks: [0, 0], sides: [1, -1], place: { dots: [{ mode: 'poly', pts: [[x0, yS], [x1, yS]] }], tag: -1 }, zon: [[c, r3(Le - c)]] });
      const yp0 = yI + 2 * mI + 0.15, yp1 = yS - 0.12, np_ = Math.max(1, Math.round((yp1 - yp0) / 0.20) + 1);
      mk({ grp: 'ACIERS DE PEAU', role: 'Aciers de peau (2 faces)', d: 12, kind: 'filant', esp: r3((yp1 - yp0) / Math.max(1, np_ - 1)), distLen: r3(yp1 - yp0), mult: 2,
        segs: [{ l: L, a: 0 }], hooks: [0, 0], sides: [1, -1], place: { dots: [{ mode: 'poly', pts: [[c + mC + 0.006, yp0], [c + mC + 0.006, yp1]] }, { mode: 'poly', pts: [[ee - c - mC - 0.006, yp0], [ee - c - mC - 0.006, yp1]] }], tag: 1 } });
      const cad = [[c + mC / 2, c + mC / 2], [ee - c - mC / 2, c + mC / 2], [ee - c - mC / 2, he - c - mC / 2], [c + mC / 2, he - c - mC / 2], [c + mC / 2, c + mC / 2]];
      mk({ grp: 'CADRES ET ETRIERS', role: 'Cadres', d: dC, kind: 'reparti', esp: 0.15, distLen: L, mult: 1, closed: true,
        segs: segsOf(cad), hooks: [0, 0], sides: [1, -1], place: { items: [{ pts: cad }], tag: { seg: 3, t: 0.5 } }, cad: true });
      return bars;
    },
  };

  /* Dalle de transition (DT) — plans KLE « Dalle de transition — ferraillage » (Lahdar 16, PK395 19, OA30 09-pl2).
     Même repère que la dalle : coupe transversale x de 0 à B (largeur), y de 0 à e ; le long de la DT z de 0 (corbeau) à Ld.
     Dimensionnement (ELU, bande de 1 m, DT sur appuis simples corbeau / remblai) : g = 25 e + 20 hr ; charge d'exploitation
     répartie équivalente qe (70 kN/m² par défaut) ; M = (1,35 g + 1,5 qe) Ld² / 8 ; As = M / (0,9 d · 435 MPa). */
  const dt = {
    id: 'dt', label: 'Dalle de transition',
    fields: [fld('Ld', 'Longueur de la DT', 4.00, 2, 8), fld('B', 'Largeur de la DT', 9.00, 2, 30), fld('e', 'Épaisseur', 0.30, 0.2, 0.5), fld('hr', 'Remblai sur la DT', 0.60, 0, 2)],
    derive(g) { return Object.assign({}, g, { W: g.B, L: g.Ld, h: g.e, Bext: g.B, Hext: g.e, lc: 0, dn: 0, er: 0, sups: [] }); },
    validate() { return []; },
    outline(g) { return [[0, 0], [g.B, 0], [g.B, g.e], [0, g.e]]; },
    propose(g0, params, dMap) {
      const p = Object.assign({}, DEFAULT_PARAMS, params), g = this.derive(g0), c = p.cDT || 0.05, { B, Ld, e } = g, bars = []; let id = 0;
      const mk = (b) => { b.id = String(++id); bars.push(b); return b; };
      const qe = g.qe || 70, gp = 25 * e + 20 * (g.hr == null ? 0.6 : g.hr), Med = (1.35 * gp + 1.5 * qe) * Ld * Ld / 8;
      // aciers inférieurs longitudinaux : premier couple (Ø, e) qui couvre As
      let dI = 16, eI = 0.20, As = 0;
      for (const d of [16, 20, 25, 32]) { const dd = e - c - d / 2000; As = Med / (0.9 * dd * 435e3); const A1 = Math.PI * d * d / 4e6, ee = Math.floor(A1 / As / 0.005) * 0.005; if (ee >= 0.12) { dI = d; eI = Math.min(0.25, r3(ee)); break; } dI = d; eI = 0.10; }
      dI = ov(dMap, String(id + 1), dI);
      const dT = dI >= 25 ? 16 : 14, dS = 10, mI = encM(dI), mT = encM(dT), mS = encM(dS);
      const yLI = c + mT + mI / 2, yTI = c + mT / 2, yTS = e - c - mS / 2, yLS = yTS - mS / 2 - mS / 2;
      const zA = c, zB = r3(Ld - c), Lb = r3(zB - zA);
      mk({ grp: 'NAPPE INFÉRIEURE', role: 'Aciers longitudinaux inférieurs (porteurs)', d: dI, kind: 'filant', esp: eI, distLen: r3(B - 2 * c), mult: 1,
        segs: [{ l: Lb, a: 0 }], hooks: [0, 0], sides: [1, -1], place: { dots: [{ mode: 'poly', pts: [[c + mT, yLI], [B - c - mT, yLI]] }], tag: 1 }, zon: [[zA, zB]], nappe: 'inf', y: yLI });
      mk({ grp: 'NAPPE SUPÉRIEURE', role: 'Aciers longitudinaux supérieurs', d: dS, kind: 'filant', esp: 0.25, distLen: r3(B - 2 * c), mult: 1,
        segs: [{ l: Lb, a: 0 }], hooks: [0, 0], sides: [1, -1], place: { dots: [{ mode: 'poly', pts: [[c + mS, yLS], [B - c - mS, yLS]] }], tag: -1 }, zon: [[zA, zB]], nappe: 'sup', y: yLS });
      mk({ grp: 'NAPPE INFÉRIEURE', role: 'Aciers transversaux inférieurs (répartition)', d: dT, kind: 'reparti', esp: 0.25, distLen: Lb, mult: 1,
        segs: [{ l: r3(B - 2 * c), a: 0 }], hooks: [0, 0], sides: [1, -1], place: { items: [{ pts: [[c, yTI], [B - c, yTI]] }], tag: { seg: 0, t: 0.35 } }, nappe: 'inf', trans: true });
      mk({ grp: 'NAPPE SUPÉRIEURE', role: 'Aciers transversaux supérieurs', d: dS, kind: 'reparti', esp: 0.25, distLen: Lb, mult: 1,
        segs: [{ l: r3(B - 2 * c), a: 0 }], hooks: [0, 0], sides: [1, -1], place: { items: [{ pts: [[c, yTS], [B - c, yTS]] }], tag: { seg: 0, t: 0.65 } }, nappe: 'sup', trans: true });
      const lb = 0.40;
      mk({ grp: 'ARMATURES DE BORD', role: 'U de rive (côté corbeau et côté remblai)', d: 10, kind: 'reparti', esp: 0.25, distLen: r3(B - 2 * c), mult: 2,
        segs: [{ l: lb, a: 180 }, { l: r3(e - 2 * c), a: -90 }, { l: lb, a: 0 }], hooks: [0, 0], sides: [1, -1], place: {}, about: lb });
      mk({ grp: 'ARMATURES DE BORD', role: 'Filants de rive sur le corbeau', d: 12, kind: 'filant', esp: r3(e - 2 * c - 0.02), distLen: r3(e - 2 * c - 0.02), mult: 1,
        segs: [{ l: r3(B - 2 * c), a: 0 }], hooks: [0, 0], sides: [1, -1], place: {}, nappe: 'bord' });
      const nG = Math.max(2, Math.round((B - 1) / 2) + 1);
      mk({ grp: 'GOUJONS', role: 'Goujons DT / corbeau (e ≈ 2,00 m)', d: 32, type: 'DX', kind: 'unite', count: nG, mult: 1,
        segs: [{ l: 0.40, a: 90 }], hooks: [0, 0], sides: [1, -1], place: {} });
      bars.Med = Med; bars.As = As;
      return bars;
    },
  };

  /* Mur en retour suspendu (MR) — plans KLE « Mur en retour — ferraillage » (Lahdar 15, PK395 18, OA30 09-pl2).
     Élévation : x le long du mur depuis la reprise de bétonnage sur le garde-grève / sommier (0) jusqu'à l'extrémité (L),
     y depuis l'arase inférieure à l'encastrement (0) jusqu'au dessus (h) ; hauteur à l'extrémité h2 ; épaisseur e.
     Coupe horizontale A-A : x le long du mur, y dans l'épaisseur (0 : parement intérieur côté remblai, e : parement extérieur).
     Efforts (SETRA, mur en retour suspendu) : poussée des terres Ka = 0,33, γ = 20 kN/m³, surcharge 10 kN/m², force de 20 kN en bout ;
     Mh = 1,35 · Ka (γ hm / 2 + 10) · hm · L² / 2 + 1,5 · 20 · L (axe vertical, aciers horizontaux, face remblai)
     Mv = 1,35 · 25 · e · A · xG (porte-à-faux vertical, tirant supérieur). */
  const mr = {
    id: 'mr', label: 'Mur en retour suspendu',
    fields: [fld('L', 'Longueur du mur en retour', 3.00, 0.8, 10), fld('h', 'Hauteur à l’encastrement', 3.00, 0.8, 10), fld('h2', 'Hauteur en bout', 0.80, 0.4, 5), fld('e', 'Épaisseur', 0.30, 0.2, 0.6)],
    derive(g) { const xk = Math.max(0, r3(g.L - Math.max(0, g.h - g.h2))); return Object.assign({}, g, { xk, Bext: g.L, Hext: g.e, A: r3(g.L * g.h - (g.L - xk) * (g.h - g.h2) / 2) }); },
    validate() { return []; },
    outline(g) { return [[0, 0], [g.L, 0], [g.L, g.e], [0, g.e]]; },
    outlineV(g) { return [[0, 0], [g.e, 0], [g.e, g.h], [0, g.h]]; },
    elev(g) { const d = this.derive(g); return [[0, 0], [d.xk, 0], [g.L, r3(g.h - g.h2)], [g.L, g.h], [0, g.h]]; },
    propose(g0, params, dMap) {
      const p = Object.assign({}, DEFAULT_PARAMS, params), g = this.derive(g0), c = p.cMR || 0.04, { L, h, h2, e, xk, A } = g, bars = []; let id = 0;
      const mk = (b) => { b.id = String(++id); bars.push(b); return b; };
      const hm = A / L, Mh = 1.35 * 0.33 * (20 * hm / 2 + 10) * hm * L * L / 2 + 1.5 * 20 * L, xG = (h * L * L / 2 - (L - xk) * (h - h2) / 2 * (xk + 2 * (L - xk) / 3)) / A;
      const Mv = 1.35 * 25 * e * A * xG, dH = e - c - 0.012;
      // aciers horizontaux face remblai (nappe intérieure) : As réparti sur la hauteur moyenne, au moins HA12 e = 0,20
      const AsH = Mh / (0.9 * dH * 435e3) / Math.max(0.5, hm);   // m²/m de hauteur
      let dHi = 12, eHi = 0.20; for (const d of [12, 14, 16, 20, 25, 32]) { const ee = r3(Math.floor(Math.PI * d * d / 4e6 / AsH / 0.025) * 0.025); dHi = d; eHi = Math.max(0.10, Math.min(0.20, ee)); if (ee >= 0.125) break; }
      dHi = ov(dMap, String(id + 1), dHi);
      const la = r3(Math.max(0.60, 40 * dHi / 1000)), mH = encM(dHi), dV = 12, mV = encM(dV);
      const nHfull = Math.max(1, Math.floor((h2 - 2 * c) / eHi) + 1), nHvar = Math.max(0, Math.floor((h - h2) / eHi));
      const yInt = c + mV + mH / 2, yExt = e - c - mV - mH / 2, Lfull = r3(L - c + la), Lvar = r3(xk + (L - xk) / 2 - 0 + la);
      // horizontaux : partie haute sur toute la longueur, partie basse arrêtée sur l'arase biaise (longueur moyenne)
      mk({ grp: 'ACIERS HORIZONTAUX', role: 'Horizontaux nappe intérieure — partie haute (toute la longueur)', d: dHi, kind: 'reparti', esp: eHi, distLen: r3((nHfull - 1) * eHi), mult: 1,
        segs: [{ l: Lfull, a: 0 }], hooks: [0, 0], sides: [1, -1], place: { items: [{ pts: [[-la, yInt], [L - c, yInt]] }], tag: { seg: 0, t: 0.55 } }, face: 'int', zone: 'haut', rb: la });
      if (nHvar > 0) mk({ grp: 'ACIERS HORIZONTAUX', role: 'Horizontaux nappe intérieure — partie basse (arrêtés sur l’arase)', d: dHi, kind: 'unite', count: nHvar, mult: 1, esp: eHi,
        segs: [{ l: Lvar, a: 0 }], hooks: [0, 0], sides: [1, -1], place: {}, face: 'int', zone: 'bas', moy: true, rb: la });
      const dHe = 10, eHe = 0.20, laE = r3(Math.max(0.50, 40 * dHe / 1000));
      mk({ grp: 'ACIERS HORIZONTAUX', role: 'Horizontaux nappe extérieure — partie haute', d: dHe, kind: 'reparti', esp: eHe, distLen: r3((Math.max(1, Math.floor((h2 - 2 * c) / eHe) + 1) - 1) * eHe), mult: 1,
        segs: [{ l: r3(L - c + laE), a: 0 }], hooks: [0, 0], sides: [1, -1], place: { items: [{ pts: [[-laE, yExt], [L - c, yExt]] }], tag: { seg: 0, t: 0.35 } }, face: 'ext', zone: 'haut', rb: laE });
      if (nHvar > 0) mk({ grp: 'ACIERS HORIZONTAUX', role: 'Horizontaux nappe extérieure — partie basse', d: dHe, kind: 'unite', count: Math.max(1, Math.floor((h - h2) / eHe)), mult: 1, esp: eHe,
        segs: [{ l: r3(xk + (L - xk) / 2 + laE), a: 0 }], hooks: [0, 0], sides: [1, -1], place: {}, face: 'ext', zone: 'bas', moy: true, rb: laE });
      // verticaux (cadres ouverts en U renversé, deux faces) : longueur moyenne sur l'arase biaise
      const eV = 0.20, nV = Math.max(2, Math.floor((L - 2 * c) / eV) + 1), hV = r3(A / L - 2 * c);
      mk({ grp: 'ACIERS VERTICAUX', role: 'Verticaux en U renversé (deux nappes)', d: dV, kind: 'reparti', esp: eV, distLen: r3(L - 2 * c), mult: 1, moy: true,
        segs: [{ l: hV, a: -90 }, { l: r3(e - 2 * c), a: 0 }, { l: hV, a: 90 }], hooks: [0, 0], sides: [1, -1], place: { dots: [{ mode: 'poly', pts: [[c + 0.05, c + mV / 2], [L - c - 0.05, c + mV / 2]] }, { mode: 'poly', pts: [[c + 0.05, e - c - mV / 2], [L - c - 0.05, e - c - mV / 2]] }], tag: 1 }, n: nV });
      // tirant supérieur (porte-à-faux vertical)
      const AsT = Mv / (0.9 * Math.max(0.5, h - 0.1) * 435e3), dT = 20, nT = Math.max(3, Math.ceil(AsT / (Math.PI * dT * dT / 4e6)));
      mk({ grp: 'RENFORTS', role: 'Tirant supérieur (porte-à-faux du mur)', d: dT, kind: 'unite', count: nT, mult: 1,
        segs: [{ l: r3(L - c + 40 * dT / 1000), a: 0 }], hooks: [0, 0], sides: [1, -1], place: {}, face: 'top', rb: r3(40 * dT / 1000) });
      // U de rive en bout de mur et cadre de l'arase biaise
      mk({ grp: 'RENFORTS', role: 'U de rive en bout de mur', d: 10, kind: 'reparti', esp: 0.20, distLen: r3(h2 - 2 * c), mult: 1,
        segs: [{ l: 0.40, a: 180 }, { l: r3(e - 2 * c), a: 90 }, { l: 0.40, a: 0 }], hooks: [0, 0], sides: [1, -1], place: { items: [{ pts: [[L - c - 0.40, c], [L - c, c], [L - c, e - c], [L - c - 0.40, e - c]] }], tag: { seg: 1, t: 0.5 } } });
      if (L - xk > 0.2) mk({ grp: 'RENFORTS', role: 'Filants de l’arase biaise', d: 14, kind: 'unite', count: 2, mult: 1,
        segs: [{ l: r3(Math.hypot(L - xk, h - h2) + 0.40), a: 0 }], hooks: [0, 0], sides: [1, -1], place: {}, face: 'arase' });
      mk({ grp: 'ÉPINGLES', role: 'Épingles (4 / m², quinconce)', d: 8, kind: 'densite', esp: 4, area: r3(A), mult: 1, maintien: 'epingle',
        segs: [{ l: r3(e - 2 * c + 0.02), a: 90 }], hooks: [135, 135], sides: [1, -1], place: {} });
      // placement dans la coupe verticale C-C à l'encastrement (x dans l'épaisseur, y sur la hauteur)
      const yTop = h - c - mV - mH / 2, yHb = (n, esp) => r3(yTop - (n - 1) * esp);
      bars.forEach((b) => {
        if (b.face === 'int' || b.face === 'ext') {
          const x = b.face === 'int' ? c + mV + encM(b.d) / 2 : e - c - mV - encM(b.d) / 2, n = barCount(b), es = b.esp || 0.2;
          b.placeV = b.zone === 'haut' ? { dots: [{ mode: 'poly', pts: [[x, yHb(n, es)], [x, yTop]] }], tag: b.face === 'int' ? -1 : 1 }
            : { dots: [{ mode: 'poly', pts: [[x, c + mV + 0.05], [x, r3(yTop - (Math.floor((h2 - 2 * c) / es) + 1) * es)]] }], tag: b.face === 'int' ? -1 : 1 };
        } else if (b.grp === 'ACIERS VERTICAUX') b.placeV = { items: [{ pts: [[c + mV / 2, c], [c + mV / 2, h - c - mV / 2], [e - c - mV / 2, h - c - mV / 2], [e - c - mV / 2, c]] }], tag: { seg: 1, t: 0.5 } };
        else if (b.face === 'top') b.placeV = { dots: [{ mode: 'poly', pts: [[c + mV + 0.03, h - c - mV - 0.04], [e - c - mV - 0.03, h - c - mV - 0.04]] }], tag: 1 };
        else if (b.face === 'arase') b.placeV = { dots: [{ mode: 'poly', pts: [[c + mV + 0.02, c + mV + 0.02], [e - c - mV - 0.02, c + mV + 0.02]] }], tag: -1 };
        else if (b.maintien === 'epingle') b.placeV = { items: [0.35, 0.65].map((t) => ({ pts: [[c, r3(h * t)], [e - c, r3(h * t)]], hs: [1, -1] })), tag: { seg: 0, t: 0.5 } };
      });
      bars.g = { L, h, h2, e, xk, c, Mh, Mv };
      return bars;
    },
  };

  /* ───────── Appuis : pieux, fûts, chevêtres / sommiers, semelles, garde-grève (plans KLE « PILES / CULÉES / PIEUX — FERRAILLAGE ») ─────────
     Chaque barre porte, en plus de son placement en coupe (place), son tracé en élévation (el : polylignes ; rep : barres répétées). */
  const circPts = (cx, cy, r, n, a0) => { const P = []; for (let i = 0; i < n; i++) { const a = (a0 || 0) + 2 * Math.PI * i / n; P.push([r3(cx + r * Math.cos(a)), r3(cy + r * Math.sin(a))]); } return P; };
  const circPoly = (cx, cy, r, k) => circPts(cx, cy, r, k || 48);
  const pickBars = (As, d0, nMin, per, eMin, eMax) => {   // Ø et nombre de barres réparties sur un périmètre / une largeur per
    for (const d of d0) { const A1 = Math.PI * d * d / 4e6, n = Math.max(nMin, Math.ceil(As / A1)), e = per / n; if (e >= eMin) return { d, n: e > eMax ? Math.max(n, Math.ceil(per / eMax)) : n }; }
    const d = d0[d0.length - 1]; return { d, n: Math.max(nMin, Math.ceil(As / (Math.PI * d * d / 4e6))) };
  };
  /* Pieu foré : cage d'armatures (filants, cerces), zone de tête renforcée sur 2D, tubes d'auscultation sonique. */
  const pieu = {
    id: 'pieu', label: 'Pieu foré',
    fields: [fld('D', 'Diamètre', 1.00, 0.5, 2.5), fld('Lp', 'Longueur', 15, 3, 60), fld('Ned', 'Effort ELU par pieu (kN)', 3000, 0, 50000, 10)],
    derive(g) { return Object.assign({}, g, { Bext: g.D, Hext: g.D }); },
    validate() { return []; },
    outline(g) { return circPoly(g.D / 2, g.D / 2, g.D / 2); },
    propose(g0, params, dMap) {
      const p = Object.assign({}, DEFAULT_PARAMS, params), g = this.derive(g0), c = p.cPieu || 0.07, { D, Lp } = g, bars = []; let id = 0;
      const mk = (b) => { b.id = String(++id); bars.push(b); return b; };
      const Ac = Math.PI * D * D / 4, rc = D / 2 - c, dC = D >= 1.2 ? 12 : 10, mC = encM(dC);
      const L0 = pickBars(Math.max(0.005 * Ac, (g.Ned || 0) / 435e3 * 0.1), [16, 20, 25, 32], 6, 2 * Math.PI * (rc - mC), 0.10, 0.20);
      const dL = ov(dMap, '1', L0.d), mL = encM(dL), rL = rc - mC - mL / 2, nL = L0.n, la = r3(40 * dL / 1000);
      const P = circPts(D / 2, D / 2, rL, nL, Math.PI / 2);
      mk({ grp: 'ARMATURES LONGITUDINALES', role: 'Filants de la cage (attentes en tête ' + fmtCote(la) + ')', d: dL, kind: 'unite', count: nL, mult: 1,
        segs: [{ l: r3(Lp - c + la), a: 90 }], hooks: [0, 0], sides: [1, -1], place: { dots: [{ mode: 'poly', pts: P.concat([P[0]]).slice(0, nL) }], tag: 1 },
        el: { lines: [[D / 2 - rL, 0.10, D / 2 - rL, Lp + la], [D / 2 + rL, 0.10, D / 2 + rL, Lp + la]] } });
      const zt = Math.min(Lp / 3, 2 * D), nT = Math.max(2, Math.round(zt / 0.10)), nCo = Math.max(2, Math.round((Lp - zt - 0.10) / 0.20));
      const ring = { items: [{ pts: circPoly(D / 2, D / 2, rc - mC / 2, 40).concat([[r3(D / 2 + rc - mC / 2), r3(D / 2)]]) }], tag: { seg: 5, t: 0.5 } };
      const segR = [{ l: r3(2 * Math.PI * (rc - mC / 2) + 40 * dC / 1000), a: 0 }];
      mk({ grp: 'CERCES', role: 'Cerces zone de tête (2D) e=0.10', d: dC, kind: 'unite', count: nT, mult: 1, esp: 0.10, segs: segR, hooks: [0, 0], sides: [1, -1], place: ring, zone: { a: Lp - zt, b: Lp, s: 0.10 },
        el: { rep: { x0: D / 2 - rc + mC / 2, x1: D / 2 + rc - mC / 2, y0: Lp - zt, y1: Lp - 0.05, step: 0.10, dir: 'h' } } });
      mk({ grp: 'CERCES', role: 'Cerces zone courante e=0.20', d: dC, kind: 'unite', count: nCo, mult: 1, esp: 0.20, segs: segR, hooks: [0, 0], sides: [1, -1], place: {}, zone: { a: 0.10, b: Lp - zt, s: 0.20 },
        el: { rep: { x0: D / 2 - rc + mC / 2, x1: D / 2 + rc - mC / 2, y0: 0.10, y1: Lp - zt, step: 0.20, dir: 'h' } } });
      mk({ grp: 'RAIDISSEURS', role: 'Cerces raidisseuses (une tous les 2 m)', d: 16, kind: 'unite', count: Math.max(2, Math.round(Lp / 2)), mult: 1, segs: [{ l: r3(2 * Math.PI * (rL - mL / 2 - 0.01)), a: 0 }], hooks: [0, 0], sides: [1, -1], place: {} });
      const nTu = D > 1.2 ? 4 : 3;
      bars.g = { nTu, zt, c };
      bars.forEach((b) => { b.nTu = nTu; });
      return bars;
    },
  };
  /* Fût de pile / colonne de culée circulaire (ou rectangulaire) : filants avec attentes dans la semelle et le chevêtre, cerces. */
  const fut = {
    id: 'fut', label: 'Fût de pile',
    fields: [fld('D', 'Diamètre / largeur', 1.20, 0.4, 3), fld('H', 'Hauteur', 6, 1, 40), fld('Ned', 'Effort ELU par fût (kN)', 3000, 0, 60000, 10)],
    derive(g) { return Object.assign({}, g, { Bext: g.D, Hext: g.b || g.D }); },
    validate() { return []; },
    outline(g) { return g.rect ? [[0, 0], [g.D, 0], [g.D, g.b || g.D], [0, g.b || g.D]] : circPoly(g.D / 2, g.D / 2, g.D / 2); },
    propose(g0, params, dMap) {
      const p = Object.assign({}, DEFAULT_PARAMS, params), g = this.derive(g0), c = p.cFut || 0.04, { D, H } = g, bars = []; let id = 0;
      const mk = (b) => { b.id = String(++id); bars.push(b); return b; };
      const rect = !!g.rect, Bw = g.b || D, Ac = rect ? D * Bw : Math.PI * D * D / 4, dC = ov(dMap, '2', Math.max(D, Bw) > 1.6 ? 16 : 14), mC = encM(dC);   // cerces KLE : HA14 / HA16 e = 0,15
      const As = Math.max(0.008 * Ac, (g.Ned || 0) * 0.1 / 435e3), per = rect ? 2 * (D + Bw - 4 * c) : 2 * Math.PI * (D / 2 - c - mC);
      // pratique KLE : fûts pleins en une seule nappe ; si le pas devient trop serré, paquets de 2 barres (puis de 3, toujours en triangle) ; taux ≤ 3 %
      let L0 = pickBars(As, [20, 25, 32], rect ? 8 : 6, per, 0.12, 0.20), kP = 1;
      if (!rect) { const dU = dMap && dMap['1'] ? [dMap['1']] : [20, 25, 32]; let ok = null;
        for (const k of [1, 2, 3]) { for (const d of dU) { const a = k * Math.PI * d * d / 4e6, nP = Math.max(6, Math.ceil(As / a)); if (per / nP >= (k === 1 ? 0.10 : 0.12)) { ok = { k, d, n: nP }; break; } } if (ok) break; }
        if (ok) { kP = ok.k; L0 = { d: ok.d, n: ok.n * ok.k }; } }
      const dL = ov(dMap, '1', L0.d), mL = encM(dL), n = L0.n, la = r3(Math.max(0.6, 50 * dL / 1000)), ls = r3(Math.max(0.5, 40 * dL / 1000));
      let place, ring;
      if (rect) {
        const x0 = c + mC + mL / 2, y0 = c + mC + mL / 2, x1 = D - x0, y1 = Bw - y0;
        place = { dots: [{ mode: 'poly', pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, r3(y0 + 0.001)]] }], tag: 1 };
        ring = { items: [{ pts: [[c + mC / 2, c + mC / 2], [D - c - mC / 2, c + mC / 2], [D - c - mC / 2, Bw - c - mC / 2], [c + mC / 2, Bw - c - mC / 2], [c + mC / 2, c + mC / 2]] }], tag: { seg: 0, t: 0.5 } };
      } else {
        const rL = D / 2 - c - mC - mL / 2, nPos = Math.round(n / kP);
        if (kP === 1) place = { dots: [{ mode: 'poly', pts: circPts(D / 2, D / 2, rL, n, Math.PI / 2) }], tag: 1 };
        else { const L = [], da = (mL / 2) / rL; for (let i = 0; i < nPos; i++) { const a = Math.PI / 2 + 2 * Math.PI * i / nPos, at = (r, t) => [r3(D / 2 + r * Math.cos(t)), r3(D / 2 + r * Math.sin(t))];
            L.push(at(rL, a - da), at(rL, a + da)); if (kP === 3) L.push(at(rL - mL * 0.866, a)); }   // paquet de 2 côte à côte ; paquet de 3 en triangle (jamais aligné)
          place = { dots: [{ mode: 'list', pts: L }], tag: 1 }; }
        ring = { items: [{ pts: circPoly(D / 2, D / 2, D / 2 - c - mC / 2, 40).concat([[r3(D - c - mC / 2), r3(D / 2)]]) }], tag: { seg: 5, t: 0.5 } };
      }
      const xa = c + mC + mL / 2, xb = D - xa;
      const rho = n * Math.PI * dL * dL / 4e6 / Ac, pq = kP > 1 ? ' — ' + Math.round(n / kP) + ' paquets de ' + kP + (kP === 3 ? ' en triangle' : '') : '', rw = rho > 0.03 + 1e-9 ? ' — TAUX ' + (rho * 100).toFixed(2).replace('.', ',') + ' % > 3 % : AGRANDIR LE FÛT' : '';
      mk({ grp: 'ARMATURES LONGITUDINALES', role: 'Filants du fût' + pq + ' (ρ = ' + (rho * 100).toFixed(2).replace('.', ',') + ' %, attentes semelle ' + fmtCote(la) + ', chevêtre ' + fmtCote(ls) + ')' + rw, rho, paquet: kP, d: dL, kind: 'unite', count: n, mult: 1,
        segs: [{ l: 0.40, a: 180 }, { l: r3(la + H + ls), a: 90 }], hooks: [0, 0], sides: [1, -1], place,
        el: { lines: [[xa - 0.40, -la, xa, -la, xa, H + ls], [xb + 0.40, -la, xb, -la, xb, H + ls]] } });
      const eCe = 0.15, nCe = Math.max(2, Math.floor((H - 0.10) / eCe) + 1), rec = r3(Math.ceil(50 * dC / 1000 / 0.05) * 0.05);
      const segR = rect ? [{ l: r3(D - 2 * c - mC), a: 0 }, { l: r3(Bw - 2 * c - mC), a: 90 }, { l: r3(D - 2 * c - mC), a: 180 }, { l: r3(Bw - 2 * c - mC), a: 270 }] : [{ l: r3(2 * Math.PI * (D / 2 - c - mC / 2) + rec), a: 0 }];
      const hk = rect ? [135, 135] : [0, 0];
      const voile = rect && Math.max(D, Bw) / Math.min(D, Bw) > 2.5, Lg = Math.max(D, Bw), Ep = Math.min(D, Bw);
      if (voile) {   // voile (fût rectangulaire allongé) : aciers horizontaux en U sur les deux faces, recouvrés aux abouts — pas de cadre fermé de plusieurs mètres
        const lU = r3(Math.max(0.40, 40 * dC / 1000));
        mk({ grp: 'CERCES', role: 'Aciers horizontaux des faces (U aux abouts) e=0.150', d: dC, kind: 'unite', count: nCe, mult: 2, esp: eCe, segs: [{ l: lU, a: 90 }, { l: r3(Lg - 2 * c - mC), a: 0 }, { l: lU, a: -90 }].map((x, i) => (i === 1 ? x : { l: x.l, a: i ? -90 : 90 })), hooks: [0, 0], sides: [1, -1], place: ring,
          el: { rep: { x0: c, x1: D - c, y0: 0.05, y1: H - 0.05, step: eCe, dir: 'h' } } });
        mk({ grp: 'CERCES', role: 'Cadres d’about (épaisseur du voile) e=0.150', d: dC, kind: 'unite', count: nCe, mult: 2, esp: eCe, segs: [{ l: r3(Ep - 2 * c - mC), a: 0 }, { l: 0.30, a: 90 }, { l: r3(Ep - 2 * c - mC), a: 180 }, { l: 0.30, a: 270 }], hooks: [135, 135], sides: [1, -1], closed: true, place: {} });
      } else mk({ grp: 'CERCES', role: (rect ? 'Cadres' : 'Cerces (recouvrement ' + fmtCote(rec) + ')') + ' e=0.150', d: dC, kind: 'unite', count: nCe, mult: 1, esp: eCe, segs: segR, hooks: hk, sides: [1, -1], closed: rect, place: ring,
        el: { rep: { x0: c, x1: D - c, y0: 0.05, y1: H - 0.05, step: eCe, dir: 'h' } } });
      const nEpF = Math.max(2, Math.round(n / 2)) * Math.max(2, Math.floor(H / 0.30));
      mk({ grp: 'CERCES', role: 'Épingles de maintien des filants e=0.300', d: rect ? 12 : 10, kind: 'unite', count: nEpF, mult: 1, esp: 0.30,
        segs: [{ l: 0.10, a: 45 }, { l: r3(rect ? Math.min(D, Bw) - 2 * c : 0.33), a: 0 }, { l: 0.10, a: 135 }], hooks: [0, 0], sides: [1, -1], place: {} });
      return bars;
    },
  };
  /* Chevêtre de pile / sommier de culée : poutre b × h × L sur fûts (positions xs), appareils d'appui (positions xa, réaction ELU R chacun).
     Moments : console au-delà des fûts de rive (M− = Σ R·a), travée entre fûts (M+ = R·s / 4 au plus) ; tranchant V = Σ R en console. */
  const chev = {
    id: 'chev', label: 'Chevêtre / sommier',
    fields: [fld('b', 'Largeur', 2.0, 0.6, 5), fld('h', 'Hauteur', 1.2, 0.5, 3), fld('L', 'Longueur', 10, 2, 40)],
    derive(g) { return Object.assign({}, g, { Bext: g.b, Hext: g.h }); },
    validate() { return []; },
    outline(g) { return [[0, 0], [g.b, 0], [g.b, g.h], [0, g.h]]; },
    propose(g0, params, dMap) {
      const p = Object.assign({}, DEFAULT_PARAMS, params), g = this.derive(g0), c = p.cChev || 0.04, { b, h, L } = g, bars = []; let id = 0;
      const mk = (q) => { q.id = String(++id); bars.push(q); return q; };
      const xs = (g.xs || [L / 2]).slice().sort((a, b2) => a - b2), xa = (g.xa || []).slice().sort((a, b2) => a - b2), R = g.R || 0;
      let Mm = 0, Vm = 0; xa.forEach((x) => { if (x < xs[0]) { Mm += R * (xs[0] - x); Vm += R; } }); { let M2 = 0, V2 = 0; xa.forEach((x) => { if (x > xs[xs.length - 1]) { M2 += R * (x - xs[xs.length - 1]); V2 += R; } }); Mm = Math.max(Mm, M2); Vm = Math.max(Vm, V2); }
      const sMax = xs.length > 1 ? Math.max(...xs.slice(1).map((x, i) => x - xs[i])) : 0, Mp = R * sMax / 4;
      Vm = Math.max(Vm, R); const dd = h - c - 0.03, zz = 0.9 * dd;
      const AsS = Math.max(Mm / (zz * 435e3), 0.0040 * b * h), AsI = Math.max(Mp / (zz * 435e3), 0.0015 * b * h);   // pratique KLE (Lahdar, Kert) : HA32 e 0,125 en face supérieure (≈ 0,4 % b·h), HA20 e 0,125 en face inférieure
      const dCd = Vm > 3000 ? 16 : 14, mCd = encM(dCd), wb = b - 2 * c - 2 * mCd;   // cadres KLE HA14 / HA16 e = 0,15
      const S0 = pickBars(AsS, [25, 32], 4, wb, 0.10, 0.125), I0 = pickBars(AsI, [20, 25, 32], 4, wb, 0.10, 0.125);
      const dS = ov(dMap, '1', S0.d), dI = ov(dMap, '2', I0.d), mS = encM(dS), mI = encM(dI), yS = h - c - mCd - mS / 2, yI = c + mCd + mI / 2, lr = r3(Math.min(h - 2 * c, 0.5));
      const xsS = c + mCd + mS / 2, xsI = c + mCd + mI / 2;
      // KLE : espacement libre ≥ max(1,5 Ø ; 2 cm) — au-delà, aciers disposés en plusieurs lits (entraxe vertical Ø + max(Ø ; 25 mm)), bras de levier recalculé au centre de gravité des lits
      const lits = (d, n0, Mreq, Amin) => { const lim = Math.max(1.5 * d, 20), nPer = Math.max(2, Math.floor((wb * 1000 + lim) / (d + lim))), dy = (d + Math.max(d, 25)) / 1000, A1 = Math.PI * d * d / 4e6; let n = n0, k = 1;
        for (let it = 0; it < 8; it++) { k = Math.ceil(n / nPer); const yG = dy * (k - 1) / 2, need = Math.max(Mreq / (0.9 * (dd - yG) * 435e3), Amin), nN = Math.max(n0, Math.ceil(need / A1)); if (nN <= n) break; n = nN; }
        k = Math.ceil(n / nPer); const per = []; for (let j = 0; j < k; j++) per.push(Math.min(nPer, n - j * nPer)); return { n, k, per, dy }; };
      const LS = lits(dS, S0.n, Mm, 0.0040 * b * h), LI = lits(dI, I0.n, Mp, 0.0015 * b * h);
      const rowDots = (Q, y0, sg, xs0) => Q.per.map((nj, j) => ({ mode: 'list', pts: Array.from({ length: nj }, (_, i) => [r3(nj === 1 ? b / 2 : xs0 + (b - 2 * xs0) * i / (nj - 1)), r3(y0 + sg * j * Q.dy)]) }));
      const txtL = (Q) => (Q.k > 1 ? ' en ' + Q.k + ' lits (' + Q.per.join(' + ') + ')' : '');
      mk({ grp: 'ARMATURES PRINCIPALES', role: 'Aciers supérieurs' + txtL(LS) + ' (M− = ' + Math.round(Mm) + ' kN·m)', d: dS, kind: 'unite', count: LS.n, mult: 1, lits: LS.k, perLit: LS.per, Mm, Mp,
        segs: [{ l: lr, a: -90 }, { l: r3(L - 2 * c), a: 0 }, { l: lr, a: 90 }], hooks: [0, 0], sides: [1, -1], place: { dots: LS.k > 1 ? rowDots(LS, yS, -1, xsS) : [{ mode: 'poly', pts: [[xsS, yS], [b - xsS, yS]] }], tag: -1 },
        el: { lines: LS.per.map((_, j) => { const y = r3(yS - j * LS.dy); return [c + 0.02 * j, y - lr, c + 0.02 * j, y, L - c - 0.02 * j, y, L - c - 0.02 * j, y - lr]; }) } });
      mk({ grp: 'ARMATURES PRINCIPALES', role: 'Aciers inférieurs' + txtL(LI) + ' (M+ = ' + Math.round(Mp) + ' kN·m)', d: dI, kind: 'unite', count: LI.n, mult: 1, lits: LI.k, perLit: LI.per,
        segs: [{ l: lr, a: 90 }, { l: r3(L - 2 * c), a: 0 }, { l: lr, a: -90 }], hooks: [0, 0], sides: [1, -1], place: { dots: LI.k > 1 ? rowDots(LI, yI, 1, xsI) : [{ mode: 'poly', pts: [[xsI, yI], [b - xsI, yI]] }], tag: 1 },
        el: { lines: LI.per.map((_, j) => { const y = r3(yI + j * LI.dy); return [c + 0.02 * (j + 1), y + lr, c + 0.02 * (j + 1), y, L - c - 0.02 * (j + 1), y, L - c - 0.02 * (j + 1), y + lr]; }) } });
      const nP = Math.max(1, Math.floor((h - 2 * c - 0.2) / 0.15));
      mk({ grp: 'ACIERS DE PEAU', role: 'Aciers de peau (2 faces) e=0.150', d: h >= 1.2 ? 20 : 16, kind: 'unite', count: nP, mult: 2, segs: [{ l: r3(L - 2 * c), a: 0 }], hooks: [0, 0], sides: [1, -1],
        place: { dots: [{ mode: 'poly', pts: [[c + mCd + 0.007, yI + 0.18], [c + mCd + 0.007, yS - 0.18]] }, { mode: 'poly', pts: [[b - c - mCd - 0.007, yI + 0.18], [b - c - mCd - 0.007, yS - 0.18]] }], tag: 1 },
        el: { lines: Array.from({ length: nP }, (_, k) => [c, r3(yI + 0.18 + (yS - yI - 0.36) * (nP === 1 ? 0.5 : k / (nP - 1))), L - c, r3(yI + 0.18 + (yS - yI - 0.36) * (nP === 1 ? 0.5 : k / (nP - 1)))]) } });
      const Asw = Vm / (zz * 435e3 * 2.0), nBr = b > 1.4 ? 4 : 2, eC = Math.max(0.10, Math.min(0.15, Math.floor(nBr * Math.PI * dCd * dCd / 4e6 / Math.max(1e-6, Asw) / 0.025) * 0.025));
      const nCd = Math.max(2, Math.floor((L - 2 * c) / eC) + 1), cad = [[c + mCd / 2, c + mCd / 2], [b - c - mCd / 2, c + mCd / 2], [b - c - mCd / 2, h - c - mCd / 2], [c + mCd / 2, h - c - mCd / 2], [c + mCd / 2, c + mCd / 2]];
      if (b <= 2.8) mk({ grp: 'CADRES ET ETRIERS', role: 'Cadres extérieurs e=' + eC.toFixed(2), d: dCd, kind: 'unite', count: nCd, mult: 1, esp: eC, segs: segsOf(cad), hooks: [135, 135], sides: [1, -1], closed: true, place: { items: [{ pts: cad }], tag: { seg: 0, t: 0.3 } },
        el: { rep: { x0: c, x1: L - c, y0: c, y1: h - c, step: eC, dir: 'v' } } });
      else {   // grande largeur : U inférieur + chapeau supérieur recouvrant (cadre en deux pièces, comme les plans KLE)
        const x0 = c + mCd / 2, x1 = b - c - mCd / 2, y0 = c + mCd / 2, y1 = h - c - mCd / 2, lc = r3(Math.min(h - 2 * c - mCd, Math.max(0.5, 40 * dCd / 1000)));
        const uI = [[x0, y1], [x0, y0], [x1, y0], [x1, y1]], uS = [[x0 + mCd, r3(y1 - lc)], [x0 + mCd, y1], [x1 - mCd, y1], [x1 - mCd, r3(y1 - lc)]];
        mk({ grp: 'CADRES ET ETRIERS', role: 'Étriers en U inférieurs e=' + eC.toFixed(2), d: dCd, kind: 'unite', count: nCd, mult: 1, esp: eC, segs: segsOf(uI), hooks: [0, 0], sides: [1, -1], place: { items: [{ pts: uI }], tag: { seg: 1, t: 0.3 } },
          el: { rep: { x0: c, x1: L - c, y0: c, y1: h - c, step: eC, dir: 'v' } } });
        mk({ grp: 'CADRES ET ETRIERS', role: 'Chapeaux supérieurs (fermeture des U) e=' + eC.toFixed(2), d: dCd, kind: 'unite', count: nCd, mult: 1, esp: eC, segs: segsOf(uS), hooks: [0, 0], sides: [1, -1], place: { items: [{ pts: uS }], tag: { seg: 1, t: 0.7 } } });
      }
      if (nBr === 4) { const xi = b / 3, ci = [[xi, c + mCd / 2], [b - xi, c + mCd / 2], [b - xi, h - c - mCd / 2], [xi, h - c - mCd / 2], [xi, c + mCd / 2]];
        mk({ grp: 'CADRES ET ETRIERS', role: 'Cadres intérieurs e=' + eC.toFixed(2), d: dCd, kind: 'unite', count: nCd, mult: 1, esp: eC, segs: segsOf(ci), hooks: [135, 135], sides: [1, -1], closed: true, place: { items: [{ pts: ci }], tag: { seg: 2, t: 0.6 } } }); }
      const nF = Math.max(1, xa.length);
      mk({ grp: 'FRETTAGE', role: 'Frettes sous appareils d’appui (2 nappes croisées)', d: 12, kind: 'unite', count: 2 * 5, mult: nF, segs: [{ l: 0.70, a: 0 }], hooks: [0, 0], sides: [1, -1], place: {} });
      bars.forEach((q) => { q.Mm = Mm; q.Mp = Mp; });
      return bars;
    },
  };
  /* Semelle superficielle B × L × e sous fûts : nappe inférieure dans les deux directions (consoles au nu des fûts sous la contrainte nette), nappe supérieure, chaises. */
  const sem = {
    id: 'sem', label: 'Semelle',
    fields: [fld('B', 'Largeur', 4.5, 1, 20), fld('L', 'Longueur', 11.5, 1, 40), fld('e', 'Épaisseur', 1.2, 0.4, 3)],
    derive(g) { return Object.assign({}, g, { Bext: g.B, Hext: g.e }); },
    validate() { return []; },
    outline(g) { return [[0, 0], [g.B, 0], [g.B, g.e], [0, g.e]]; },
    propose(g0, params) {
      const p = Object.assign({}, DEFAULT_PARAMS, params), g = this.derive(g0), c = p.cSem || 0.05, { B, L, e } = g, bars = []; let id = 0;
      const mk = (q) => { q.id = String(++id); bars.push(q); return q; };
      const q = (g.Ned || 0) / (B * L), D = g.D || 1.2, a = Math.max(0.3, (B - D) / 2), dd = e - c - 0.03;
      const M1 = q * a * a / 2, As1 = Math.max(M1 / (0.9 * dd * 435e3), 0.0015 * e), sx = g.s || 3, a2 = Math.max(0.3, sx / 2 - D / 2), As2 = Math.max(q * a2 * a2 / 2 / (0.9 * dd * 435e3), 0.0015 * e);
      const pickE = (As, ds) => { for (const d of ds) { const ee = Math.floor(Math.PI * d * d / 4e6 / As / 0.025) * 0.025; if (ee >= 0.125) return { d, e: Math.min(0.20, ee) }; } return { d: ds[ds.length - 1], e: 0.10 }; };
      // pratique KLE (plans Lahdar, Kert, PK145) : nappe inférieure HA25 / HA32 identique dans les deux sens, e = 0,125 à 0,175,
      // crosses à 135° de 16 Ø aux deux extrémités ; nappe supérieure HA20 / HA25 au même pas ; minimum 0,25 % de e par mètre
      const AsMin = 0.0025 * e, Ainf = Math.max(As1, As2, AsMin);
      const pickK = (As, ds) => { for (const d of ds) { const ee = Math.floor(Math.PI * d * d / 4e6 / As / 0.025) * 0.025; if (ee >= 0.125) return { d, e: Math.min(0.175, ee) }; } return { d: ds[ds.length - 1], e: 0.125 }; };
      const T = pickK(Ainf, [25, 32]), Lg = T, dSup = T.d >= 32 ? 25 : 20, mT = encM(T.d), mL = encM(Lg.d), lh = (d) => r3(Math.ceil(16 * d / 1000 / 0.005) * 0.005), k7 = Math.SQRT1_2;
      const leg = (d, L0) => [{ l: lh(d), a: -135 }, { l: L0, a: 0 }, { l: lh(d), a: 135 }];
      const yT = c + mT / 2, yL = c + mT + mL / 2;
      mk({ grp: 'SEMELLE', role: 'Nappe inférieure transversale (M = ' + Math.round(M1) + ' kN·m/m)', d: T.d, kind: 'reparti', esp: T.e, distLen: r3(L - 2 * c), mult: 1,
        segs: leg(T.d, r3(B - 2 * c)), hooks: [0, 0], sides: [1, -1],
        place: { items: [{ pts: [[r3(c + lh(T.d) * k7), r3(yT + lh(T.d) * k7)], [c, yT], [B - c, yT], [r3(B - c - lh(T.d) * k7), r3(yT + lh(T.d) * k7)]] }], tag: { seg: 1, t: 0.3 } }, plan: { dir: 'T', y: 'inf' } });
      mk({ grp: 'SEMELLE', role: 'Nappe inférieure longitudinale', d: Lg.d, kind: 'reparti', esp: Lg.e, distLen: r3(B - 2 * c), mult: 1,
        segs: leg(Lg.d, r3(L - 2 * c)), hooks: [0, 0], sides: [1, -1], place: { dots: [{ mode: 'poly', pts: [[c + mT + 0.03, yL], [B - c - mT - 0.03, yL]] }], tag: 1 }, plan: { dir: 'L', y: 'inf' }, el: { lines: [[r3(c + lh(Lg.d) * k7), r3(yL + lh(Lg.d) * k7), c, yL, r3(L - c), yL, r3(L - c - lh(Lg.d) * k7), r3(yL + lh(Lg.d) * k7)]] } });
      const dSs = dSup, mS = encM(dSs), yS = e - c - mS / 2;
      mk({ grp: 'SEMELLE', role: 'Nappe supérieure transversale', d: dSs, kind: 'reparti', esp: T.e, distLen: r3(L - 2 * c), mult: 1,
        segs: leg(dSs, r3(B - 2 * c)).map((x, i) => (i === 1 ? x : { l: x.l, a: -x.a })), hooks: [0, 0], sides: [1, -1], place: { items: [{ pts: [[r3(c + lh(dSs) * k7), r3(yS - lh(dSs) * k7)], [c, yS], [B - c, yS], [r3(B - c - lh(dSs) * k7), r3(yS - lh(dSs) * k7)]] }], tag: { seg: 1, t: 0.7 } }, plan: { dir: 'T', y: 'sup' } });
      mk({ grp: 'SEMELLE', role: 'Nappe supérieure longitudinale', d: dSs, kind: 'reparti', esp: T.e, distLen: r3(B - 2 * c), mult: 1,
        segs: leg(dSs, r3(L - 2 * c)).map((x, i) => (i === 1 ? x : { l: x.l, a: -x.a })), hooks: [0, 0], sides: [1, -1], place: { dots: [{ mode: 'poly', pts: [[c + 0.05, yS - mS], [B - c - 0.05, yS - mS]] }], tag: -1 }, plan: { dir: 'L', y: 'sup' }, el: { lines: [[c, r3(e - c - 0.02), r3(L - c), r3(e - c - 0.02)]] } });
      const hU = r3(e - 2 * c), nUT = Math.max(2, Math.floor((L - 2 * c) / T.e) + 1), nUL = Math.max(2, Math.floor((B - 2 * c) / T.e) + 1);
      mk({ grp: 'SEMELLE', role: 'Cadres de rive en U, faces latérales (côtés B) e=' + T.e.toFixed(3), d: 10, kind: 'unite', count: nUL, mult: 2, esp: T.e,
        segs: [{ l: 0.50, a: 0 }, { l: hU, a: 90 }, { l: 0.50, a: 180 }], hooks: [0, 0], sides: [1, -1], place: {} });
      mk({ grp: 'SEMELLE', role: 'Cadres de rive en U, faces latérales (côtés L) e=' + T.e.toFixed(3), d: 10, kind: 'unite', count: nUT, mult: 2, esp: T.e,
        segs: [{ l: 0.50, a: 0 }, { l: hU, a: 90 }, { l: 0.50, a: 180 }], hooks: [0, 0], sides: [1, -1], place: {} });
      const nPe = Math.max(1, Math.floor((e - 2 * c) / 0.15) - 1);
      mk({ grp: 'SEMELLE', role: 'Aciers de peau des faces latérales e=0.150', d: 10, kind: 'unite', count: nPe, mult: 2, esp: 0.15, segs: [{ l: r3(L - 2 * c), a: 0 }], hooks: [0, 0], sides: [1, -1], place: {} });
      mk({ grp: 'SEMELLE', role: 'Aciers de peau des faces latérales e=0.150', d: 10, kind: 'unite', count: nPe, mult: 2, esp: 0.15, segs: [{ l: r3(B - 2 * c), a: 0 }], hooks: [0, 0], sides: [1, -1], place: {} });
      const nEp = Math.max(4, Math.ceil(B / 0.30) * Math.ceil(L / 0.30));
      mk({ grp: 'SEMELLE', role: 'Épingles de liaison des nappes (maille 0,30 × 0,30)', d: 10, kind: 'unite', count: nEp, mult: 1,
        segs: [{ l: 0.235, a: 45 }, { l: r3(e - 2 * c - 0.06), a: 90 }, { l: 0.235, a: 225 }], hooks: [0, 0], sides: [1, -1], place: {} });
      return bars;
    },
  };
  /* Garde-grève et corbeau d'appui de la DT (coupe verticale) : x horizontal (0 : face avant, côté tablier ; egg : face arrière, côté remblai),
     y vertical depuis l'arase du sommier (0) jusqu'au dessus du garde-grève (hgg). Corbeau côté remblai, sous la DT.
     SETRA (PP73, garde-grève) : M = 1,35·Ka·γ·h³/6 + 1,5·Mq, Mq ≈ 60·h / (0,75 + 2h) kN·m/m (roue Bc derrière le garde-grève). */
  const gg = {
    id: 'gg', label: 'Garde-grève et corbeau',
    fields: [fld('egg', 'Épaisseur du garde-grève', 0.30, 0.2, 0.6), fld('hgg', 'Hauteur du garde-grève', 1.80, 0.5, 4), fld('Lgg', 'Longueur', 10, 2, 40)],
    derive(g) { return Object.assign({}, g, { Bext: g.egg + 0.30, Hext: g.hgg, bc: 0.30, hc: 0.30 }); },
    validate() { return []; },
    outline(g) { const { egg, hgg } = g, yc = hgg - (g.dDT || 0.30) - 0.06; return [[0, 0], [egg, 0], [egg, yc - 0.30], [egg + 0.30, yc], [egg + 0.30, yc + 0.25], [egg, yc + 0.25], [egg, hgg], [0, hgg]]; },
    propose(g0, params) {
      const p = Object.assign({}, DEFAULT_PARAMS, params), g = this.derive(g0), c = p.cGG || 0.04, { egg, hgg, Lgg } = g, bars = []; let id = 0;
      const mk = (q) => { q.id = String(++id); bars.push(q); return q; };
      const yc = hgg - (g.dDT || 0.30) - 0.06, M = 1.35 * 0.33 * 20 * hgg ** 3 / 6 + 1.5 * 60 * hgg / (0.75 + 2 * hgg), dd = egg - c - 0.02;
      const As = M / (0.9 * dd * 435e3); let dV = 12, eV = 0.20; for (const d of [12, 14, 16, 20]) { const ee = Math.floor(Math.PI * d * d / 4e6 / As / 0.025) * 0.025; dV = d; eV = Math.max(0.10, Math.min(0.20, ee)); if (ee >= 0.125) break; }
      const mV = encM(dV), la = r3(Math.max(0.6, 40 * dV / 1000)), xr = egg - c - mV / 2, xf = c + 0.006;
      mk({ grp: 'ACIERS VERTICAUX', role: 'Verticaux face arrière (M = ' + fr1(M) + ' kN·m/m), ancrés dans le sommier', d: dV, kind: 'reparti', esp: eV, distLen: r3(Lgg - 2 * c), mult: 1,
        segs: [{ l: 0.30, a: 180 }, { l: r3(hgg - c + la), a: 90 }, { l: r3(egg - 2 * c), a: 180 }], hooks: [0, 0], sides: [1, -1],
        place: { items: [{ pts: [[xr - 0.30, -la], [xr, -la], [xr, hgg - c], [c, hgg - c]] }], tag: { seg: 1, t: 0.4 } } });
      mk({ grp: 'ACIERS VERTICAUX', role: 'Verticaux face avant, ancrés dans le sommier', d: 10, kind: 'reparti', esp: 0.20, distLen: r3(Lgg - 2 * c), mult: 1,
        segs: [{ l: r3(hgg - 2 * c + 0.5), a: 90 }], hooks: [0, 0], sides: [1, -1], place: { items: [{ pts: [[xf + 0.006, -0.5], [xf + 0.006, hgg - c - 0.02]] }], tag: { seg: 0, t: 0.6 } } });
      const nH = Math.max(2, Math.floor((hgg - 2 * c) / 0.20) + 1);
      mk({ grp: 'ACIERS HORIZONTAUX', role: 'Horizontaux (2 faces)', d: 10, kind: 'unite', count: nH, mult: 2, segs: [{ l: r3(Lgg - 2 * c), a: 0 }], hooks: [0, 0], sides: [1, -1],
        place: { dots: [{ mode: 'poly', pts: [[xr - mV / 2 - 0.006, c + 0.05], [xr - mV / 2 - 0.006, hgg - c - 0.05]] }, { mode: 'poly', pts: [[xf + 0.02, c + 0.05], [xf + 0.02, hgg - c - 0.05]] }], tag: -1 } });
      const cc = [[egg - 0.15, yc - 0.15 + 0.04], [egg + 0.30 - c, yc + 0.0], [egg + 0.30 - c, yc + 0.25 - c], [egg - 0.30, yc + 0.25 - c]];
      mk({ grp: 'CORBEAU', role: 'Cadres du corbeau e=0.15', d: 12, kind: 'reparti', esp: 0.15, distLen: r3(Lgg - 2 * c), mult: 1, segs: segsOf(cc), hooks: [0, 0], sides: [1, -1], place: { items: [{ pts: cc }], tag: { seg: 1, t: 0.5 } } });
      mk({ grp: 'CORBEAU', role: 'Filants du corbeau', d: 12, kind: 'unite', count: 3, mult: 1, segs: [{ l: r3(Lgg - 2 * c), a: 0 }], hooks: [0, 0], sides: [1, -1],
        place: { dots: [{ mode: 'poly', pts: [[egg + 0.30 - c - 0.02, yc + 0.02], [egg + 0.30 - c - 0.02, yc + 0.25 - c - 0.02], [egg + 0.05, yc + 0.25 - c - 0.02]] }], tag: 1 } });
      bars.forEach((q) => { q.M = M; });
      return bars;
    },
  };
  const fr1 = (v) => (Math.round(v * 10) / 10).toString().replace('.', ',');
  /* Bossages d'appui (ferraillage, plans KLE « Détails des bossages sur piles / culées ») : frettes en deux nappes croisées, attentes DX ;
     vue en plan : x de 0 à Bb (côté b de l'appareil + 0,10), y de 0 à Ab. n : nombre d'appareils (bossages). */
  const boss = {
    id: 'boss', label: 'Bossages d’appui',
    fields: [fld('a', 'Appareil a (m)', 0.30, 0.1, 1), fld('b', 'Appareil b (m)', 0.40, 0.1, 1.2), fld('n', 'Nombre de bossages', 4, 1, 40, 1)],
    derive(g) { const Ab = r3(g.a + 0.10), Bb = r3(g.b + 0.10); return Object.assign({}, g, { Ab, Bb, Bext: Bb, Hext: Ab }); },
    validate() { return []; },
    outline(g) { const d = this.derive(g); return [[0, 0], [d.Bb, 0], [d.Bb, d.Ab], [0, d.Ab]]; },
    propose(g0) {
      const g = this.derive(g0), c = 0.025, { Ab, Bb } = g, bars = []; let id = 0, n = g.n || 1;
      const mk = (q) => { q.id = String(++id); bars.push(q); return q; };
      const nx = Math.max(2, Math.floor((Bb - 2 * c) / 0.07) + 1), ny = Math.max(2, Math.floor((Ab - 2 * c) / 0.07) + 1);
      mk({ grp: 'BOSSAGES', role: 'Frettes (2 nappes) — sens a', d: 10, kind: 'reparti', esp: r3((Bb - 2 * c) / (nx - 1)), distLen: r3(Bb - 2 * c), mult: 2 * n, segs: [{ l: r3(Ab - 2 * c), a: 90 }], hooks: [0, 0], sides: [1, -1],
        place: { items: Array.from({ length: nx }, (_, i) => ({ pts: [[r3(c + i * (Bb - 2 * c) / (nx - 1)), c], [r3(c + i * (Bb - 2 * c) / (nx - 1)), r3(Ab - c)]] })), tag: { seg: 0, t: 0.5 } } });
      mk({ grp: 'BOSSAGES', role: 'Frettes (2 nappes) — sens b', d: 10, kind: 'reparti', esp: r3((Ab - 2 * c) / (ny - 1)), distLen: r3(Ab - 2 * c), mult: 2 * n, segs: [{ l: r3(Bb - 2 * c), a: 0 }], hooks: [0, 0], sides: [1, -1],
        place: { items: Array.from({ length: ny }, (_, i) => ({ pts: [[c, r3(c + i * (Ab - 2 * c) / (ny - 1))], [r3(Bb - c), r3(c + i * (Ab - 2 * c) / (ny - 1))]] })), tag: { seg: 0, t: 0.3 } } });
      mk({ grp: 'BOSSAGES', role: 'Attentes de liaison DX10 (bossage / appui)', d: 10, type: 'DX', kind: 'unite', count: 4, mult: n, segs: [{ l: 0.30, a: 90 }], hooks: [0, 0], sides: [1, -1], place: {} });
      mk({ grp: 'DIFFUSION', role: 'Armatures de diffusion sous appareil (U)', d: 12, kind: 'unite', count: 6, mult: n, segs: [{ l: 0.40, a: -90 }, { l: r3(Bb + 0.30), a: 0 }, { l: 0.40, a: 90 }], hooks: [0, 0], sides: [1, -1], place: {} });
      return bars;
    },
  };
  /* Butées transversales (anti-soulèvement / anti-séisme) en tête d'appui : cadres et U d'ancrage. */
  const butee = {
    id: 'butee', label: 'Butées',
    fields: [fld('lb', 'Longueur', 0.80, 0.3, 2), fld('bb', 'Largeur', 0.60, 0.3, 2), fld('hb', 'Hauteur', 0.60, 0.3, 2), fld('n', 'Nombre', 2, 1, 10, 1)],
    derive(g) { return Object.assign({}, g, { Bext: g.lb, Hext: g.hb }); },
    validate() { return []; },
    outline(g) { return [[0, 0], [g.lb, 0], [g.lb, g.hb], [0, g.hb]]; },
    propose(g0) {
      const g = this.derive(g0), c = 0.04, { lb, bb, hb } = g, bars = []; let id = 0, n = g.n || 2;
      const mk = (q) => { q.id = String(++id); bars.push(q); return q; };
      const U = [[c, r3(-0.50)], [c, r3(hb - c)], [r3(lb - c), r3(hb - c)], [r3(lb - c), -0.50]];
      mk({ grp: 'BUTÉES', role: 'U d’ancrage (attentes dans le chevêtre)', d: 16, kind: 'unite', count: Math.max(2, Math.round(bb / 0.15)), mult: n, segs: segsOf(U), hooks: [0, 0], sides: [1, -1], place: { items: [{ pts: U }], tag: { seg: 1, t: 0.5 } } });
      const cad = [[c, c], [r3(lb - c), c], [r3(lb - c), r3(hb - c)], [c, r3(hb - c)], [c, c]];
      mk({ grp: 'BUTÉES', role: 'Cadres horizontaux e=0.10', d: 10, kind: 'unite', count: Math.max(2, Math.floor((hb - 2 * c) / 0.10) + 1), mult: n, segs: segsOf([[0, 0], [r3(lb - 2 * c), 0], [r3(lb - 2 * c), r3(bb - 2 * c)], [0, r3(bb - 2 * c)], [0, 0]]), hooks: [135, 135], sides: [1, -1], closed: true, place: {} });
      void cad;
      return bars;
    },
  };

  /* Corniche préfabriquée (plan KLE « CORNICHE & GC ») : élément de longueur Le ; coupe x (0 : parement extérieur) / y (0 : sous-face de la goutte d'eau). */
  const corn = {
    id: 'corn', label: 'Corniche préfabriquée',
    fields: [fld('Le', 'Longueur d’un élément', 1.00, 0.5, 3)],
    derive(g) { return Object.assign({}, g, { Bext: 0.31, Hext: 0.72, Le: g.Le || 1.0 }); },
    validate() { return []; },
    outline() { return [[0, 0], [0.02, 0], [0.02, 0.02], [0.12, 0.02], [0.12, 0.22], [0.31, 0.22], [0.31, 0.72], [0, 0.72]]; },
    propose(g0, params) {
      const p = Object.assign({}, DEFAULT_PARAMS, params), g = this.derive(g0), c = p.cCorn || 0.025, Le = g.Le, bars = []; let id = 0;
      const mk = (q) => { q.id = String(++id); bars.push(q); return q; };
      const m8 = encM(8), x0 = c + m8 / 2, x1 = 0.31 - c - m8 / 2, y0 = 0.22 + c + m8 / 2, y1 = 0.72 - c - m8 / 2, xg = 0.12 - c - m8 / 2, yg = 0.02 + c + m8 / 2;
      const cad = [[x0, y1], [x0, yg], [xg, yg], [xg, y0], [x1, y0], [x1, y1], [x0, y1]];
      const nC = Math.max(2, Math.floor((Le - 2 * c) / 0.20) + 1);
      mk({ grp: 'CORNICHE', role: 'Cadres de la corniche e=0.20', d: 8, kind: 'unite', count: nC, mult: 1, esp: 0.20, segs: segsOf(cad), hooks: [0, 0], sides: [1, -1], closed: true, place: { items: [{ pts: cad }], tag: { seg: 0, t: 0.5 } },
        el: { rep: { x0: c, x1: Le - c, y0: 0.05, y1: 0.70, step: 0.20, dir: 'v' } } });
      const m10 = encM(10), P = [[x0 + m8 / 2 + m10 / 2, y1 - m8 / 2 - m10 / 2], [x1 - m8 / 2 - m10 / 2, y1 - m8 / 2 - m10 / 2], [x1 - m8 / 2 - m10 / 2, y0 + m8 / 2 + m10 / 2], [x0 + m8 / 2 + m10 / 2, r3((y0 + y1) / 2)], [x0 + m8 / 2 + m10 / 2, yg + m8 / 2 + m10 / 2]];
      mk({ grp: 'CORNICHE', role: 'Filants', d: 10, kind: 'unite', count: 5, mult: 1, segs: [{ l: r3(Le - 2 * c), a: 0 }], hooks: [0, 0], sides: [1, -1], place: { dots: [{ mode: 'poly', pts: P }], tag: 1 },
        el: { lines: [[c, r3(y1 - 0.01), Le - c, r3(y1 - 0.01)], [c, r3(y0 + 0.01), Le - c, r3(y0 + 0.01)], [c, r3((y0 + y1) / 2), Le - c, r3((y0 + y1) / 2)]] } });
      const ea = [[x1 - 0.08, 0.55], [r3(0.31 + 0.30), 0.55]];
      mk({ grp: 'LIAISON', role: 'Attentes de liaison avec la contre-corniche e=0.40', d: 10, kind: 'unite', count: Math.max(2, Math.round(Le / 0.40)), mult: 1, segs: segsOf([[x0 + 0.05, 0.62], [x1, 0.62], [r3(0.31 + 0.30), 0.62]]).slice(0, 1).concat([{ l: 0.30, a: 0 }]), hooks: [0, 0], sides: [1, -1],
        place: { items: [{ pts: [[x0 + 0.05, 0.60], [r3(0.31 + 0.30), 0.60]] }], tag: { seg: 0, t: 0.8 } } });
      void ea;
      return bars;
    },
  };

  /* Tête de dalot / cadre en U (plans KLE « TÊTE — FERRAILLAGE », PK7+130) : radier de tête, voiles latéraux (murs en U), parafouille.
     Coupe transversale A-A : x de 0 à W = Wi + 2e (Wi : ouverture entre voiles), y de 0 (sous-face du radier) à er + Hv (dessus des voiles).
     Voiles en console sur le radier : M = 1,35·Ka·γ·Hv³/6 + 1,5·Ka·q·Hv²/2 (Ka = 0,33, γ = 20 kN/m³, q = 10 kN/m²). */
  const tete = {
    id: 'tete', label: 'Tête de dalot (U)',
    fields: [fld('Wi', 'Largeur intérieure', 6, 1, 30), fld('e', 'Épaisseur des voiles', 0.25, 0.2, 0.6), fld('er', 'Épaisseur du radier', 0.25, 0.2, 0.8), fld('H1', 'Hauteur des voiles côté ouvrage', 2.5, 0.5, 8), fld('H2', 'Hauteur en about', 1.2, 0.3, 8), fld('La', 'Longueur de la tête', 3, 0.5, 15), fld('hp', 'Profondeur de la parafouille', 0.8, 0, 2)],
    derive(g) { const W = r3(g.Wi + 2 * g.e), Hv = r3(Math.max(g.H1, g.H2)); return Object.assign({}, g, { W, Hv, Bext: W, Hext: r3(g.er + Hv) }); },
    validate() { return []; },
    outline(g) { const d = this.derive(g), { W, e, er } = d, H = er + d.Hv; return [[0, 0], [W, 0], [W, H], [W - e, H], [W - e, er], [e, er], [e, H], [0, H]]; },
    propose(g0, params) {
      const p = Object.assign({}, DEFAULT_PARAMS, params), g = this.derive(g0), c = p.cTete || 0.04, { W, e, er, La, Hv, H1, H2 } = g, bars = []; let id = 0;
      const mk = (q) => { q.id = String(++id); bars.push(q); return q; };
      const H = er + Hv, Hm = (H1 + H2) / 2, M = 1.35 * 0.33 * 20 * Hv ** 3 / 6 + 1.5 * 0.33 * 10 * Hv * Hv / 2, dd = e - c - 0.012, As = M / (0.9 * dd * 435e3);
      let dV = 10, eV = 0.20; for (const d of [10, 12, 14, 16, 20]) { const ee = Math.floor(Math.PI * d * d / 4e6 / As / 0.025) * 0.025; dV = d; eV = Math.max(0.10, Math.min(0.20, ee)); if (ee >= 0.125) break; }
      const dR = Math.max(10, er >= 0.30 ? 12 : 10), mR = encM(dR), mV = encM(dV), lr = r3(Math.max(0.40, 40 * dV / 1000)), nL = Math.max(2, Math.floor((La - 2 * c) / 0.20) + 1);
      const yRi = c + mR / 2, yRs = er - c - mR / 2, mir = (P) => P.map((q) => [r3(W - q[0]), q[1]]);
      // radier : nappes inférieure et supérieure (transversale avec retours dans les voiles ; longitudinale)
      const pRi = [[c, r3(er + 0.30)], [c, yRi], [W - c, yRi], [W - c, r3(er + 0.30)]];
      mk({ grp: 'RADIER', role: 'Nappe inférieure transversale (retours dans les voiles)', d: dR, kind: 'reparti', esp: 0.20, distLen: r3(La - 2 * c), mult: 1, segs: segsOf(pRi), hooks: [0, 0], sides: [1, -1], place: { items: [{ pts: pRi }], tag: { seg: 1, t: 0.4 } }, plan: { y: 'inf', dir: 'T' } });
      mk({ grp: 'RADIER', role: 'Nappe inférieure longitudinale', d: dR, kind: 'reparti', esp: 0.20, distLen: r3(W - 2 * c), mult: 1, segs: [{ l: r3(La - 2 * c), a: 0 }], hooks: [0, 0], sides: [1, -1], place: { dots: [{ mode: 'poly', pts: [[c + 0.05, r3(yRi + mR)], [W - c - 0.05, r3(yRi + mR)]] }], tag: 1 }, plan: { y: 'inf', dir: 'L' } });
      mk({ grp: 'RADIER', role: 'Nappe supérieure transversale', d: dR, kind: 'reparti', esp: 0.20, distLen: r3(La - 2 * c), mult: 1, segs: [{ l: r3(W - 2 * c), a: 0 }], hooks: [0, 0], sides: [1, -1], place: { items: [{ pts: [[c, yRs], [W - c, yRs]] }], tag: { seg: 0, t: 0.6 } }, plan: { y: 'sup', dir: 'T' } });
      mk({ grp: 'RADIER', role: 'Nappe supérieure longitudinale', d: dR, kind: 'reparti', esp: 0.20, distLen: r3(W - 2 * e), mult: 1, segs: [{ l: r3(La - 2 * c), a: 0 }], hooks: [0, 0], sides: [1, -1], place: { dots: [{ mode: 'poly', pts: [[e + 0.05, r3(yRs - mR)], [W - e - 0.05, r3(yRs - mR)]] }], tag: -1 }, plan: { y: 'sup', dir: 'L' } });
      // voiles : verticaux face terre (porteurs, ancrés en L dans le radier), face intérieure, horizontaux, chapeaux de tête
      const xo = c + mR + mV / 2, xi = e - c - mV / 2, pO = [[r3(xo + lr), r3(yRi + mR)], [xo, r3(yRi + mR)], [xo, r3(H - c)]], pI = [[xi, r3(c + mR + 0.05)], [xi, r3(H - c)]];
      mk({ grp: 'VOILES', role: 'Verticaux face terre (M = ' + fr1(M) + ' kN·m/m)', d: dV, kind: 'reparti', esp: eV, distLen: r3(La - 2 * c), mult: 2, moy: true, segs: segsOf([[xo + lr, 0], [xo, 0], [xo, r3(Hm + er - c - yRi - mR)]]), hooks: [0, 0], sides: [1, -1],
        place: { items: [{ pts: pO }, { pts: mir(pO) }], tag: { seg: 1, t: 0.6 } }, el: { rep: { x0: c, x1: La - c, y0: er, y1: H, step: eV, dir: 'v' } } });
      mk({ grp: 'VOILES', role: 'Verticaux face intérieure', d: 10, kind: 'reparti', esp: 0.20, distLen: r3(La - 2 * c), mult: 2, moy: true, segs: [{ l: r3(Hm + er - 2 * c - mR - 0.05), a: 90 }], hooks: [0, 0], sides: [1, -1],
        place: { items: [{ pts: pI }, { pts: mir(pI) }], tag: { seg: 0, t: 0.5 } } });
      const nH = Math.max(2, Math.floor((Hm - 0.10) / 0.20) + 1);
      mk({ grp: 'VOILES', role: 'Horizontaux (2 faces)', d: 10, kind: 'unite', count: nH, mult: 4, segs: [{ l: r3(La - 2 * c + (g.ret || 0)), a: 0 }], hooks: [0, 0], sides: [1, -1],
        place: { dots: [{ mode: 'poly', pts: [[r3(xo + mV), r3(er + 0.10)], [r3(xo + mV), r3(H - c - 0.10)]] }, { mode: 'poly', pts: [[r3(xi - mV), r3(er + 0.10)], [r3(xi - mV), r3(H - c - 0.10)]] }], tag: 1 },
        el: { lines: Array.from({ length: nH }, (_, k) => [c, r3(er + 0.10 + k * 0.20), La - c, r3(er + 0.10 + k * 0.20)]) } });
      const pC = [[xo, r3(H - c - 0.30)], [xo, r3(H - c)], [xi, r3(H - c)], [xi, r3(H - c - 0.30)]];
      mk({ grp: 'VOILES', role: 'Chapeaux en tête de voile', d: 10, kind: 'reparti', esp: 0.20, distLen: r3(La - 2 * c), mult: 2, segs: segsOf(pC), hooks: [0, 0], sides: [1, -1], place: { items: [{ pts: pC }, { pts: mir(pC) }], tag: { seg: 1, t: 0.5 } } });
      // parafouille en extrémité de radier (et retours)
      if (g.hp > 0) {
        const hp = g.hp, wp = 0.30, nP = Math.max(2, Math.floor((W - 2 * c) / 0.20) + 1);
        mk({ grp: 'PARAFOUILLE', role: 'Cadres de la parafouille (0,30 × ' + fmtCote(hp) + ')', d: 10, kind: 'unite', count: nP, mult: 1, esp: 0.20, segs: segsOf([[c, 0], [c, -r3(hp + er - 2 * c)], [wp - c, -r3(hp + er - 2 * c)], [wp - c, 0]]), hooks: [0, 0], sides: [1, -1], place: {},
          elP: { rep: { x0: c, x1: W - c, y0: -hp + c, y1: er - c, step: 0.20, dir: 'v' } } });
        mk({ grp: 'PARAFOUILLE', role: 'Filants de la parafouille', d: 12, kind: 'unite', count: 4, mult: 1, segs: [{ l: r3(W - 2 * c), a: 0 }], hooks: [0, 0], sides: [1, -1], place: {},
          elP: { lines: [[c, -hp + c, W - c, -hp + c], [c, -hp / 2, W - c, -hp / 2]] } });
      }
      bars.forEach((q) => { q.M = M; });
      return bars;
    },
  };


  const STRUCTURES = { murT, dalot, dalle, poutre, hourdis, entretoise, dt, mr, pieu, fut, chev, sem, gg, tete, corn, boss, butee };

  function defaults(struct) {
    const g = {};
    STRUCTURES[struct].fields.forEach((f) => { g[f.k] = f.def; });
    return g;
  }

  /* Valeurs d'un exemple prédéfini (ex. murs M4, M5 de KLE). */
  function preset(struct, name) {
    const P = STRUCTURES[struct].presets && STRUCTURES[struct].presets[name];
    return Object.assign(defaults(struct), P ? P.g : {});
  }

  /* Calcul complet : proposition + modifications → lignes + récapitulatif. */
  function compute(struct, g, params, overrides) {
    const S = STRUCTURES[struct];
    const p = Object.assign({}, DEFAULT_PARAMS, params);
    const dMap = {};
    Object.entries(overrides || {}).forEach(([id, o]) => { if (o && o.d) dMap[id] = o.d; });
    const mMap = {};
    Object.entries(overrides || {}).forEach(([id, o]) => { if (o && o.maint) mMap[id] = o.maint; });
    const proposed = S.propose(g, p, dMap, mMap);
    const bars = proposed.map((b) => applyOverride(b, overrides && overrides[b.id]));
    const rows = computeRows(bars, p);
    return { bars, rows, recap: recap(rows), params: p, geom: S.derive(g) };
  }

  /* Format d'une cote en m : 2 décimales, 3 si nécessaire. */
  function fmtCote(l) {
    const v = Math.round(l * 1000) / 1000;
    return Math.abs(v * 100 - Math.round(v * 100)) > 1e-6 ? v.toFixed(3) : v.toFixed(2);
  }

  return {
    ENCOMBREMENT, COULEUR_ACI, DALOT_IDS, encM, DIAMS, MASSE_LIN, HOOKS, DEFAULT_PARAMS, STRUCTURES,
    mandrin, deviation, bendDeduction, hookStraight, hookLength, devLength,
    barCount, splitShape, applyOverride, computeRows, recap, defaults, preset, compute, fmtCote, round5mm, offsetPoly, cleanPath,
  };
});
