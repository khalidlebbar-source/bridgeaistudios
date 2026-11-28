/* BridgeAI Studios — Bridge Composer : GROUPE DE PIEUX SOUS SEMELLE RIGIDE (méthode du programme HADÈS, SETRA).
 *
 * Modèle (manuel HADÈS, §3) :
 *   - semelle infiniment rigide, 6 degrés de liberté (u, v, w, ωx, ωy, ωz), repère direct, Z vertical DESCENDANT,
 *     origine au centre de la sous-face de la semelle (tête des pieux) ;
 *     convention des efforts HADÈS : Fx > 0 produit My < 0, Fy > 0 produit Mx > 0 ;
 *   - chaque pieu = poutre d'Euler-Bernoulli sur appuis élastoplastiques (Winkler) dans les deux plans XZ et YZ :
 *     EI x'''' + r(x) = 0, loi de réaction à palier : p = k·B·d tant que |p| < Pl·B (k en kN/m3, Pl en kPa ; B = diamètre) ;
 *   - effort normal en tête : raideur axiale E·A/L (pas de frottement latéral, comme HADÈS) ;
 *   - tête encastrée dans la semelle (rotation du pieu = rotation de la semelle) ou articulée ; pied libre, articulé ou encastré ;
 *   - béton : Ei = 11000·fc^(1/3) (instantané), Ev = 3700·fc^(1/3) (différé) ; acier : 200 000 MPa ;
 *   - superposition différé + instantané (annexe 7.2) : la part instantanée est un incrément calculé à partir de l'état
 *     d'équilibre sous la part différée, avec les modules de courte durée et le palier restant (Pl − pv) ;
 *   - non-linéarité résolue par itérations sécantes (annexe 7.1) ; discrétisation : pas de calcul HADÈS (1 m par défaut),
 *     chaque pas étant subdivisé en éléments finis de poutre (Hermite) pour retrouver la solution exacte par tronçon.
 * Sorties par combinaison : N, Mx, My, Tx, Ty, Dx, Dy en tête de chaque pieu, profils (déplacement, moment, effort tranchant,
 * pression du sol) le long de chaque pieu, déplacements de la semelle.
 * Justifications (feuilles KLE « HADES-xxx.xls ») : portance (Qu/1,40 ; Qtu/1,40 ; Qu/1,20 ; Qtu/1,30 ; Qc/1,10 ; Qtc/1,40 ;
 * Qc/1,40), compression moyenne ≤ 0,3 fc, flexion composée (section circulaire, ferraillage longitudinal requis),
 * cisaillement (BAEL A.5.1), flèche en tête ≤ limite. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.COMP = Object.assign(root.COMP || {}, api);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : (v != null && v !== '' && isFinite(+v) ? +v : d));

  /* ───────── Algèbre : système symétrique bande (demi-largeur hb) ───────── */
  function bandSolve(A, n, hb, B, nr) {
    /* A : tableau plein n×n (Float64Array, ligne par ligne) — élimination de Gauss limitée à la bande ; B : n×nr */
    const a = Float64Array.from(A), b = Float64Array.from(B);
    for (let k = 0; k < n; k++) {
      const piv = a[k * n + k];
      if (!(Math.abs(piv) > 1e-300)) throw new Error('Système singulier (pieu instable : vérifier les liaisons et le sol)');
      const iMax = Math.min(n - 1, k + hb);
      for (let i = k + 1; i <= iMax; i++) {
        const f = a[i * n + k] / piv;
        if (!f) continue;
        for (let j = k; j <= iMax; j++) a[i * n + j] -= f * a[k * n + j];
        for (let r = 0; r < nr; r++) b[i * nr + r] -= f * b[k * nr + r];
      }
    }
    for (let k = n - 1; k >= 0; k--) {
      const jMax = Math.min(n - 1, k + hb);
      for (let r = 0; r < nr; r++) {
        let s = b[k * nr + r];
        for (let j = k + 1; j <= jMax; j++) s -= a[k * n + j] * b[j * nr + r];
        b[k * nr + r] = s / a[k * n + k];
      }
    }
    return b;
  }
  function solveDense(K, F) {
    const n = F.length, a = K.map((r) => r.slice()), b = F.slice();
    for (let k = 0; k < n; k++) {
      let p = k;
      for (let i = k + 1; i < n; i++) if (Math.abs(a[i][k]) > Math.abs(a[p][k])) p = i;
      [a[k], a[p]] = [a[p], a[k]]; [b[k], b[p]] = [b[p], b[k]];
      if (Math.abs(a[k][k]) < 1e-12) { a[k][k] = 1; b[k] = 0; continue; } /* degré de liberté sans raideur (ex. ωz sans pieu décalé) */
      for (let i = k + 1; i < n; i++) {
        const f = a[i][k] / a[k][k];
        if (!f) continue;
        for (let j = k; j < n; j++) a[i][j] -= f * a[k][j];
        b[i] -= f * b[k];
      }
    }
    const x = new Array(n).fill(0);
    for (let k = n - 1; k >= 0; k--) {
      let s = b[k];
      for (let j = k + 1; j < n; j++) s -= a[k][j] * x[j];
      x[k] = s / a[k][k];
    }
    return x;
  }

  /* ───────── Données ───────── */
  const BETON = (fc) => ({ Ei: 11000 * Math.cbrt(fc) * 1000, Ev: 3700 * Math.cbrt(fc) * 1000 }); /* kPa */

  /* Module pressiométrique → module de réaction (fascicule 62-V, annexe C5) : B·kf = 12 EM / [4/3 · B0/B · (2,65 B/B0)^α + α] */
  function kfPressio(EM, B, alpha, B0) {
    B0 = B0 || 0.6;
    const den = B >= B0 ? (4 / 3) * (B0 / B) * Math.pow(2.65 * B / B0, alpha) + alpha : (4 / 3) * Math.pow(2.65, alpha) + alpha;
    return 12 * EM / den / B; /* kN/m3 si EM en kPa */
  }

  function defaults() {
    /* Viaduc sur l'oued Tensift (KLE / UNIVERSBAT) — pile P1, fichier HADES-TENSIFT-P1.xls */
    return {
      nom: 'Pile P1 — viaduc sur l’oued Tensift',
      D: 1.20, L: 15, fc: 20.84, fissure: true, fe: 500, enrob: 0.07,
      tete: 'encastre', pied: 'libre', pas: 1, nsub: 8,
      grille: { nx: 2, ny: 2, ex: 5.0, ey: 5.0, Lx: 7.40, Ly: 7.40 },
      pieux: null, /* null → grille ; sinon [{x, y, L?}] */
      sol: [
        { e: 0.64, kv: 50145, ki: 100290, ks: 76050, pl: 850, nom: 'Couche 1' },
        { e: 20.0, kv: 122863, ki: 245726, ks: 594880, pl: 2000, nom: 'Couche 2' },
      ],
      cap: { Qu: 15708, Qtu: 5607, Qc: 8976, Qtc: 3924 }, /* kN par pieu */
      Gsn: 0, flecheLim: 25, pctMin: 1.0,
      /* combinaisons à la base de la semelle (convention HADÈS), kN et kN·m : différé (d) et instantané ou sismique (i) */
      combos: [
        { nom: 'ELUmax', cat: 'ELU', d: [135.4, 117.2, 26801.3, 809.3, -1624.9, 0], i: [259.8, 411.7, 3978.3, 4548.2, -4803.8, 0] },
        { nom: 'ELUmin', cat: 'ELU', d: [135.4, 117.2, 11856.9, 809.3, -1624.9, 0], i: [259.8, 411.7, 0, 4548.2, -3117.8, 0] },
        { nom: 'SLmax', cat: 'ELA', d: [100.3, 86.8, 19852.8, 599.5, -1203.7, 0], i: [1617.5, 485.3, 640.5, 4583.2, -15277.2, 0] },
        { nom: 'STmax', cat: 'ELA', d: [100.3, 86.8, 19852.8, 599.6, -1203.6, 0], i: [485.3, 1617.5, 640.5, 15277.2, -4583.2, 0] },
        { nom: 'SVmax', cat: 'ELA', d: [100.3, 86.8, 19852.8, 599.5, -1203.6, 0], i: [485.3, 485.3, 2135.0, 4583.2, -4583.2, 0] },
        { nom: 'SLmin', cat: 'ELA', d: [100.3, 86.8, 12097.8, 599.5, -1203.7, 0], i: [1617.5, 485.3, -640.5, 4583.2, -15277.2, 0] },
        { nom: 'STmin', cat: 'ELA', d: [100.3, 86.8, 12097.8, 599.6, -1203.6, 0], i: [485.3, 1617.5, -640.5, 15277.2, -4583.2, 0] },
        { nom: 'SVmin', cat: 'ELA', d: [100.3, 86.8, 12097.7, 599.5, -1203.6, 0], i: [485.3, 485.3, -2135.0, 4583.2, -4583.2, 0] },
        { nom: 'ELS rare max', cat: 'RARE', d: [100.3, 86.8, 19852.8, 599.5, -1203.6, 0], i: [196.5, 274.5, 2955.8, 3328.2, -3612.6, 0] },
        { nom: 'ELS rare min', cat: 'RARE', d: [100.3, 86.8, 12097.8, 599.5, -1203.6, 0], i: [196.5, 274.5, 0, 3032.1, -2358.5, 0] },
        { nom: 'QP', cat: 'QP', d: [100.3, 86.8, 19852.8, 599.5, -1203.6, 0], i: [0, 0, 0, 0, 0, 0] },
      ],
      /* résultats du logiciel HADÈS (KLE, 2018) pour comparaison — N1..N4, max Mx, My, Tx, Ty, Dx, Dy */
      ref: {
        'ELUmax': { N: [7780, 8910, 6480, 7610], M: [85, 91], T: [99, 132], D: [0.5, 0.4] },
        'ELUmin': { N: [2890, 4020, 1910, 3040], M: [85, 71], T: [99, 132], D: [0.4, 0.4] },
        'SLmax': { N: [6300, 7390, 2860, 3950], M: [99, 307], T: [430, 143], D: [0.9, 0.3] },
        'STmax': { N: [4060, 7390, 2860, 6190], M: [299, 107], T: [146, 426], D: [0.3, 0.8] },
        'SVmax': { N: [5550, 6640, 4350, 5440], M: [99, 107], T: [146, 143], D: [0.3, 0.3] },
        'SLmin': { N: [4040, 5130, 599, 1690], M: [99, 307], T: [429, 143], D: [0.9, 0.3] },
        'STmin': { N: [1800, 5130, 600, 3930], M: [299, 107], T: [146, 426], D: [0.3, 0.8] },
        'SVmin': { N: [2550, 3640, 1350, 2430], M: [99, 107], T: [146, 143], D: [0.3, 0.3] },
        'ELS rare max': { N: [5780, 6600, 4800, 5630], M: [61, 68], T: [74, 90], D: [0.3, 0.3] },
        'ELS rare min': { N: [3010, 3780, 2270, 3040], M: [58, 53], T: [74, 90], D: [0.3, 0.3] },
        'QP': { N: [5020, 5150, 4770, 4910], M: [15, 19], T: [25, 22], D: [0.2, 0.1] },
      },
    };
  }

  function pilesOf(P) {
    if (Array.isArray(P.pieux) && P.pieux.length) return P.pieux.map((p) => ({ x: +p.x, y: +p.y, L: num(p.L, P.L), D: num(p.D, P.D) }));
    const g = P.grille, out = [];
    /* numérotation HADÈS des feuilles KLE : x décroissant, puis y croissant (pieu 1 = (+x, −y)) */
    for (let i = 0; i < g.nx; i++) for (let j = 0; j < g.ny; j++) {
      const x = (g.nx - 1) / 2 * g.ex - i * g.ex, y = -(g.ny - 1) / 2 * g.ey + j * g.ey;
      out.push({ x: +x.toFixed(4), y: +y.toFixed(4), L: P.L, D: P.D });
    }
    return out;
  }

  /* ───────── Pieu : maillage, raideurs ───────── */
  function mesh(L, pas, nsub, sol) {
    /* points de calcul : pas de discrétisation + limites de couches */
    const cuts = new Set([0, L]);
    for (let z = pas; z < L - 1e-6; z += pas) cuts.add(+z.toFixed(6));
    let zc = 0;
    for (const c of sol) { zc += c.e; if (zc < L - 1e-6) cuts.add(+zc.toFixed(6)); }
    const pts = [...cuts].sort((a, b) => a - b);
    const z = [0];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      for (let s = 1; s <= nsub; s++) z.push(a + (b - a) * s / nsub);
    }
    /* couche de chaque élément */
    const layerAt = (zz) => { let t = 0; for (let k = 0; k < sol.length; k++) { t += sol[k].e; if (zz < t) return k; } return sol.length - 1; };
    const el = [];
    for (let i = 0; i < z.length - 1; i++) el.push({ a: z[i], b: z[i + 1], h: z[i + 1] - z[i], c: layerAt((z[i] + z[i + 1]) / 2) });
    const trib = z.map((_, i) => ((i > 0 ? z[i] - z[i - 1] : 0) + (i < z.length - 1 ? z[i + 1] - z[i] : 0)) / 2);
    return { z, el, pts, trib };
  }

  /* Analyse d'un pieu dans un plan : raideurs sécantes ks[node] (force/déplacement) → matrice condensée en tête et opérateur
   * de restitution. Inconnues : (d0, φ0, d1, φ1, …) ; φ = dd/dz. */
  function pileCondense(m, EI, ksNode, pied, tete) {
    const nn = m.z.length, n = 2 * nn;
    const K = new Float64Array(n * n);
    for (let e = 0; e < m.el.length; e++) {
      const h = m.el[e].h, c = EI / (h * h * h);
      const ke = [[12, 6 * h, -12, 6 * h], [6 * h, 4 * h * h, -6 * h, 2 * h * h], [-12, -6 * h, 12, -6 * h], [6 * h, 2 * h * h, -6 * h, 4 * h * h]];
      const dof = [2 * e, 2 * e + 1, 2 * e + 2, 2 * e + 3];
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) K[dof[i] * n + dof[j]] += c * ke[i][j];
    }
    for (let i = 0; i < nn; i++) K[(2 * i) * n + 2 * i] += ksNode[i];
    const big = 1e14 * (EI + 1);
    const last = 2 * (nn - 1);
    if (pied === 'articule' || pied === 'encastre') K[last * n + last] += big;
    if (pied === 'encastre') K[(last + 1) * n + last + 1] += big;
    /* condensation sur la tête (ddl 0 et 1) */
    const ni = n - 2;
    const Kii = new Float64Array(ni * ni);
    for (let i = 0; i < ni; i++) for (let j = Math.max(0, i - 3); j <= Math.min(ni - 1, i + 3); j++) Kii[i * ni + j] = K[(i + 2) * n + j + 2];
    const Kih = new Float64Array(ni * 2);
    for (let i = 0; i < ni; i++) for (let r = 0; r < 2; r++) Kih[i * 2 + r] = K[(i + 2) * n + r];
    const X = bandSolve(Kii, ni, 3, Kih, 2); /* Kii⁻¹ Kih */
    const Kh = [[K[0], K[1]], [K[n], K[n + 1]]];
    for (let i = 0; i < ni; i++) for (let r = 0; r < 2; r++) for (let s = 0; s < 2; s++) Kh[r][s] -= K[r * n + i + 2] * X[i * 2 + s];
    if (tete === 'articule') {
      /* moment nul en tête : raideur latérale condensée sur d0 seul */
      const k = Kh[0][0] - Kh[0][1] * Kh[1][0] / Kh[1][1];
      return { Kh: [[k, 0], [0, 0]], X, ni, art: Kh[1][0] / Kh[1][1] };
    }
    return { Kh, X, ni };
  }
  function pileRecover(m, EI, cond, d0, f0) {
    const nn = m.z.length;
    if (cond.art != null) f0 = -cond.art * d0;
    const d = new Float64Array(nn), f = new Float64Array(nn);
    d[0] = d0; f[0] = f0;
    for (let i = 0; i < cond.ni; i++) {
      const v = -(cond.X[i * 2] * d0 + cond.X[i * 2 + 1] * f0);
      const node = Math.floor(i / 2) + 1;
      if (i % 2 === 0) d[node] = v; else f[node] = v;
    }
    /* efforts internes par élément (moment et effort tranchant au début de chaque élément) */
    const M = new Float64Array(nn), T = new Float64Array(nn);
    for (let e = 0; e < m.el.length; e++) {
      const h = m.el[e].h, c = EI / (h * h * h);
      const de = [d[e], f[e], d[e + 1], f[e + 1]];
      const V1 = c * (12 * de[0] + 6 * h * de[1] - 12 * de[2] + 6 * h * de[3]);
      const M1 = c * (6 * h * de[0] + 4 * h * h * de[1] - 6 * h * de[2] + 2 * h * h * de[3]);
      const M2 = c * (6 * h * de[0] + 2 * h * h * de[1] - 6 * h * de[2] + 4 * h * h * de[3]);
      T[e] = V1; M[e] = -M1; if (e === m.el.length - 1) { M[e + 1] = M2; T[e + 1] = 0; }
    }
    return { d, f, M, T };
  }
  /* raideur nodale tributaire par couche (k·B par unité de longueur) et palier (Pl·B) */
  function tributary(m, sol, B, field) {
    const nn = m.z.length, kl = new Float64Array(nn), pl = new Float64Array(nn);
    for (let e = 0; e < m.el.length; e++) {
      const E = m.el[e], c = sol[E.c], w = E.h / 2;
      kl[e] += c[field] * B * w; kl[e + 1] += c[field] * B * w;
      pl[e] += c.pl * B * w; pl[e + 1] += c.pl * B * w;
    }
    return { kl, pl };
  }

  /* ───────── Groupe : une phase (différée ou instantanée) ───────── */
  /* T_i : q_i = (u_i, φx_i, v_i, φy_i, w_i) en fonction de Q = (u, v, w, ωx, ωy, ωz) */
  function Tmat(p) {
    return [
      [1, 0, 0, 0, 0, -p.y],
      [0, 0, 0, 0, 1, 0],
      [0, 1, 0, 0, 0, p.x],
      [0, 0, 0, -1, 0, 0],
      [0, 0, 1, p.y, -p.x, 0],
    ];
  }
  function phase(ctx, F, field, E, base) {
    /* base : état différé (forces nodales de réaction par pieu et par plan) pour l'incrément instantané */
    const { piles, meshes, P } = ctx;
    const B = P.D, I = Math.PI * Math.pow(B, 4) / 64, A = Math.PI * B * B / 4, EI = E * I;
    const st = piles.map((p, ip) => {
      const m = meshes[ip], tb = tributary(m, P.sol, p.D, field);
      return { m, tb, ks: [Float64Array.from(tb.kl), Float64Array.from(tb.kl)], ka: E * A / p.L };
    });
    let Q = [0, 0, 0, 0, 0, 0], res = null, it = 0, plast = 0;
    for (it = 0; it < 60; it++) {
      const Kc = Array.from({ length: 6 }, () => new Array(6).fill(0));
      const conds = st.map((s) => [pileCondense(s.m, EI, s.ks[0], P.pied, P.tete), pileCondense(s.m, EI, s.ks[1], P.pied, P.tete)]);
      piles.forEach((p, ip) => {
        const T = Tmat(p), k5 = Array.from({ length: 5 }, () => new Array(5).fill(0));
        const [cx, cy] = conds[ip];
        k5[0][0] = cx.Kh[0][0]; k5[0][1] = cx.Kh[0][1]; k5[1][0] = cx.Kh[1][0]; k5[1][1] = cx.Kh[1][1];
        k5[2][2] = cy.Kh[0][0]; k5[2][3] = cy.Kh[0][1]; k5[3][2] = cy.Kh[1][0]; k5[3][3] = cy.Kh[1][1];
        k5[4][4] = st[ip].ka;
        for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) {
          let s = 0;
          for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) if (k5[i][j]) s += T[i][a] * k5[i][j] * T[j][b];
          Kc[a][b] += s;
        }
      });
      Q = solveDense(Kc, F.slice(0, 6));
      /* restitution et mise à jour des raideurs sécantes */
      let change = 0; plast = 0;
      res = piles.map((p, ip) => {
        const T = Tmat(p), q = T.map((r) => r.reduce((s, v, j) => s + v * Q[j], 0));
        const rx = pileRecover(st[ip].m, EI, conds[ip][0], q[0], q[1]);
        const ry = pileRecover(st[ip].m, EI, conds[ip][1], q[2], q[3]);
        [rx, ry].forEach((r, pl) => {
          const s = st[ip], ks = s.ks[pl];
          for (let i = 0; i < r.d.length; i++) {
            const k0 = s.tb.kl[i], lim = s.tb.pl[i];
            if (!(k0 > 0)) continue;
            const d = r.d[i];
            const pv = base ? base[ip][pl][i] : 0;
            const up = lim - pv, dn = -lim - pv; /* palier restant dans chaque sens */
            const p = k0 * d;
            let knew = k0;
            if (p > up && d > 0) { knew = Math.max(up, 0) / d; plast++; }
            else if (p < dn && d < 0) { knew = Math.min(dn, 0) / d; plast++; }
            if (Math.abs(knew - ks[i]) > 1e-6 * k0) change = Math.max(change, Math.abs(knew - ks[i]) / k0);
            ks[i] = 0.5 * ks[i] + 0.5 * knew > 0 && it > 20 ? 0.5 * ks[i] + 0.5 * knew : knew;
          }
        });
        const N = st[ip].ka * q[4];
        const Hx = conds[ip][0].Kh[0][0] * q[0] + conds[ip][0].Kh[0][1] * q[1];
        const Mfx = conds[ip][0].Kh[1][0] * q[0] + conds[ip][0].Kh[1][1] * q[1];
        const Hy = conds[ip][1].Kh[0][0] * q[2] + conds[ip][1].Kh[0][1] * q[3];
        const Mfy = conds[ip][1].Kh[1][0] * q[2] + conds[ip][1].Kh[1][1] * q[3];
        return { q, N, Tx: Hx, Ty: Hy, My: Mfx, Mx: -Mfy, rx, ry,
          px: Array.from(rx.d, (d, i) => d * st[ip].ks[0][i]), py: Array.from(ry.d, (d, i) => d * st[ip].ks[1][i]) };
      });
      if (it > 0 && change < 1e-5) break;
    }
    /* forces nodales de réaction finales (pour la phase suivante) */
    const reac = res.map((r, ip) => [
      Array.from(r.rx.d, (d, i) => d * st[ip].ks[0][i] + (base ? base[ip][0][i] : 0)),
      Array.from(r.ry.d, (d, i) => d * st[ip].ks[1][i] + (base ? base[ip][1][i] : 0)),
    ]);
    return { Q, res, reac, it: it + 1, plast, tb: st.map((s) => s.tb) };
  }

  /* ───────── Calcul complet ───────── */
  function solve(P0) {
    const P = Object.assign(defaults(), P0 || {});
    const piles = pilesOf(P);
    const meshes = piles.map((p) => mesh(p.L, num(P.pas, 1), Math.max(2, Math.round(num(P.nsub, 8))), P.sol));
    const mat = BETON(P.fc);
    const ctx = { P, piles, meshes };
    const warn = [];
    const out = P.combos.map((C) => {
      const seis = C.cat === 'ELA';
      const dif = phase(ctx, C.d, 'kv', mat.Ev, null);
      const ins = phase(ctx, C.i, seis ? 'ks' : 'ki', mat.Ei, dif.reac);
      if (dif.it >= 60 || ins.it >= 60) warn.push(C.nom + ' : non-convergence (rupture possible de la fondation).');
      const heads = piles.map((p, ip) => {
        const a = dif.res[ip], b = ins.res[ip], m = meshes[ip];
        const prof = m.z.map((z, k) => ({
          z, dx: a.rx.d[k] + b.rx.d[k], dy: a.ry.d[k] + b.ry.d[k],
          Mx: -(a.ry.M[k] + b.ry.M[k]), My: a.rx.M[k] + b.rx.M[k],
          Tx: a.rx.T[k] + b.rx.T[k], Ty: a.ry.T[k] + b.ry.T[k],
          px: ins.reac[ip][0][k] / m.trib[k], py: ins.reac[ip][1][k] / m.trib[k], /* réaction du sol, kN/m */
        }));
        /* moments : maximum le long du fût dans chaque plan (c'est la valeur que reprennent les feuilles KLE « RES ») */
        let MxF = 0, MyF = 0, zMx = 0, zMy = 0;
        prof.forEach((r) => { if (Math.abs(r.Mx) > MxF) { MxF = Math.abs(r.Mx); zMx = r.z; } if (Math.abs(r.My) > MyF) { MyF = Math.abs(r.My); zMy = r.z; } });
        const Mmax = Math.max(...prof.map((r) => Math.hypot(r.Mx, r.My)));
        return { n: ip + 1, x: p.x, y: p.y, N: a.N + b.N, Mx0: a.Mx + b.Mx, My0: a.My + b.My, Mx: MxF, My: MyF, zMx, zMy,
          Tx: a.Tx + b.Tx, Ty: a.Ty + b.Ty, Dx: (a.q[0] + b.q[0]) * 1000, Dy: (a.q[2] + b.q[2]) * 1000, Mmax, prof };
      });
      return { nom: C.nom, cat: C.cat, heads, cap: dif.Q.map((v, i) => v + ins.Q[i]), it: [dif.it, ins.it], plast: [dif.plast, ins.plast] };
    });
    const just = verifier(P, piles, out);
    return { P, piles, meshes, mat, res: out, just, warn };
  }

  /* ───────── Justifications ───────── */
  const LIM = {
    ELU: { lab: 'ELU fondamental', tmin: (c) => -c.Qtu / 1.40, cmax: (c) => c.Qu / 1.40, ftmin: '−Qtu/1,40', fcmax: 'Qu/1,40' },
    ELA: { lab: 'ELA (accidentel)', tmin: (c) => -c.Qtu / 1.30, cmax: (c) => c.Qu / 1.20, ftmin: '−Qtu/1,30', fcmax: 'Qu/1,20' },
    RARE: { lab: 'ELS rare', tmin: (c) => -c.Qtc / 1.40, cmax: (c) => c.Qc / 1.10, ftmin: '−Qtc/1,40', fcmax: 'Qc/1,10' },
    QP: { lab: 'ELS quasi permanent', tmin: () => 0, cmax: (c) => c.Qc / 1.40, ftmin: '0', fcmax: 'Qc/1,40' },
  };
  function verifier(P, piles, out) {
    const A = Math.PI * P.D * P.D / 4, cap = P.cap;
    const port = out.map((r) => {
      const L = LIM[r.cat] || LIM.ELU;
      const Ns = r.heads.map((h) => h.N);
      const gsn = (r.cat === 'QP' || r.cat === 'ELA') ? num(P.Gsn, 0) : 0;
      const Nmin = Math.min(...Ns), Nmax = Math.max(...Ns) + gsn;
      const tl = L.tmin(cap), cl = L.cmax(cap);
      return { nom: r.nom, cat: r.cat, Nmin, Nmax, tl, cl, okT: Nmin >= tl - 0.5, okC: Nmax <= cl + 0.5 };
    });
    const rare = out.filter((r) => r.cat === 'RARE'), qp = out.filter((r) => r.cat === 'QP');
    const nMaxOf = (rs, g) => rs.length ? Math.max(...rs.map((r) => Math.max(...r.heads.map((h) => h.N)))) + (g || 0) : 0;
    const sLim = 0.3 * P.fc;
    const compr = [
      { lab: 'Sous ELS rare', N: nMaxOf(rare), A, s: nMaxOf(rare) / A / 1000, lim: sLim },
      { lab: 'Sous ELS QP + frottement négatif', N: nMaxOf(qp, num(P.Gsn, 0)), A, s: nMaxOf(qp, num(P.Gsn, 0)) / A / 1000, lim: sLim },
    ].map((c) => Object.assign(c, { ok: c.s <= c.lim + 1e-9 }));
    /* flexion composée : tenseur (N, M = √(Mx² + My²)) en tête, pieu le plus sollicité ; moment maximal le long du fût */
    const flex = out.map((r) => {
      const Ms = r.heads.map((h) => Math.hypot(h.Mx, h.My)); /* tenseur KLE : M = √(Mx² + My²), maxima le long du fût */
      const Nmax = Math.max(...r.heads.map((h) => h.N)), Nmin = Math.min(...r.heads.map((h) => h.N));
      const M = Math.max(...Ms), Mfut = Math.max(...r.heads.map((h) => h.Mmax));
      return { nom: r.nom, cat: r.cat, Nmax, Nmin, Mx: Math.max(...r.heads.map((h) => Math.abs(h.Mx))), My: Math.max(...r.heads.map((h) => Math.abs(h.My))), M, Mfut };
    });
    const ulti = flex.filter((f) => f.cat === 'ELU' || f.cat === 'ELA');
    let Areq = 0, crit = null;
    ulti.forEach((f) => {
      [f.Nmax, f.Nmin].forEach((N) => {
        const a = asRequired(P, N, f.M, f.cat);
        if (a > Areq) { Areq = a; crit = f.nom; }
      });
    });
    const Amin = num(P.pctMin, 1.0) / 100 * A * 1e4; /* pourcentage minimal (KLE / RPOA en zone sismique : 1 % ; fascicule 62-V : 0,5 %) */
    const nb = Math.max(6, Math.ceil(Math.max(Areq, Amin) / (Math.PI * 2.5 * 2.5 / 4)));
    const ferr = { Areq, Amin, crit, retenu: nb + ' HA25', Aret: nb * Math.PI * 2.5 * 2.5 / 4, pct: nb * Math.PI * 2.5 * 2.5 / 4 / (A * 1e4) * 100 };
    /* cisaillement (BAEL A.5.1,2 adapté aux sections circulaires : b0·d = 0,7·D·d, d = D − enrobage − ...) */
    const d = P.D - (P.enrob || 0.07) - 0.04;
    const ft = 0.6 + 0.06 * P.fc;
    const cis = out.filter((r) => r.cat === 'ELU' || r.cat === 'ELA').map((r) => {
      const T = Math.max(...r.heads.map((h) => Math.hypot(h.Tx, h.Ty)));
      const tu = T / (0.7 * P.D * d) / 1000;
      const lim = r.cat === 'ELA' ? 0.20 * P.fc / 1.30 : 0.15 * P.fc / 1.50;
      const gs = r.cat === 'ELA' ? 1.0 : 1.15;
      const atst = Math.max(0, (0.7 * P.D) * (tu - 0.3 * ft) * gs / (0.9 * P.fe)) * 1e4; /* cm²/m (k = 1) */
      const atmin = 0.4 * (0.7 * P.D) / P.fe * 1e4;
      return { nom: r.nom, cat: r.cat, T, tu, lim, ok: tu <= lim, atst, atmin, at: Math.max(atst, atmin) };
    });
    const fle = out.filter((r) => r.cat === 'RARE').map((r) => {
      const D = Math.max(...r.heads.map((h) => Math.hypot(h.Dx, h.Dy)));
      return { nom: r.nom, Dx: Math.max(...r.heads.map((h) => Math.abs(h.Dx))), Dy: Math.max(...r.heads.map((h) => Math.abs(h.Dy))), D, lim: P.flecheLim, ok: D <= P.flecheLim };
    });
    const ok = port.every((p) => p.okT && p.okC) && compr.every((c) => c.ok) && cis.every((c) => c.ok) && fle.every((f) => f.ok);
    return { port, compr, flex, ferr, cis, fle, ok, d, ft };
  }

  /* Section circulaire en flexion composée (BAEL, diagramme parabole-rectangle simplifié en rectangle 0,8 y) :
   * aire d'acier minimale (cm²) répartie sur une couronne, telle que (N, M) soit dans le domaine résistant. */
  function capacite(P, As, N, cat) {
    const R = P.D / 2, rs = R - (P.enrob || 0.07) - 0.02;
    const gb = cat === 'ELA' ? 1.15 : 1.5, gs = cat === 'ELA' ? 1.0 : 1.15;
    const fbu = 0.85 * P.fc / gb * 1000, fsu = P.fe / gs * 1000, Es = 2e8;
    const nbar = 36, Ab = As / 1e4 / nbar;
    /* recherche de la profondeur d'axe neutre donnant N, puis moment résistant */
    const NM = (y) => {
      /* y : profondeur comprimée depuis la fibre supérieure (0 < y) ; béton : bloc 0,8 y */
      const yb = Math.min(0.8 * y, 2 * R);
      const th = Math.acos(Math.max(-1, Math.min(1, (R - yb) / R)));
      const Ac = R * R * (th - Math.sin(th) * Math.cos(th));
      const yc = Ac > 0 ? (2 * Math.pow(R * Math.sin(th), 3)) / (3 * Ac) : 0; /* centre de gravité / centre */
      let Nr = fbu * Ac, Mr = fbu * Ac * yc;
      for (let k = 0; k < nbar; k++) {
        const t = 2 * Math.PI * k / nbar, ys = rs * Math.cos(t); /* > 0 côté comprimé */
        const dist = R - ys; /* depuis la fibre supérieure */
        const eps = 0.0035 * (y - dist) / y;
        const sg = Math.max(-fsu, Math.min(fsu, Es * eps));
        Nr += sg * Ab; Mr += sg * Ab * ys;
      }
      return [Nr, Mr];
    };
    let lo = 1e-4, hi = 50 * R;
    const Nmax = NM(hi)[0], Nmin = -fsu * As / 1e4;
    if (N >= Nmax) return 0; if (N <= Nmin) return 0;
    for (let k = 0; k < 80; k++) { const m = (lo + hi) / 2; if (NM(m)[0] > N) hi = m; else lo = m; }
    return NM((lo + hi) / 2)[1];
  }
  function asRequired(P, N, M, cat) {
    if (capacite(P, 0.01, N, cat) >= M) return 0;
    let lo = 0, hi = 2000;
    if (capacite(P, hi, N, cat) < M) return Infinity;
    for (let k = 0; k < 50; k++) { const m = (lo + hi) / 2; if (capacite(P, m, N, cat) >= M) hi = m; else lo = m; }
    return hi;
  }

  /* ───────── Fichier de commandes HADÈS (format des feuilles KLE H_normal / H_sismique) ───────── */
  function hadesCmd(P0, seisme) {
    const P = Object.assign(defaults(), P0 || {}), piles = pilesOf(P);
    const L = [], f = (v) => String(+(+v).toFixed(4));
    const c = (s, com) => L.push(com ? s + '\t\t\t%' + com : s);
    c('%FICHIER DE DONNEES DE ' + (P.nom || 'appui')); c(seisme ? '%ELA' : '%ELU , ELS'); c('');
    c('CR GEO CIRC', 'Créer géométrie circulaire'); c(f(P.D), 'Diamétre');
    c('CR MAT BETON', 'Créer matériau béton'); c(f(P.fc), 'fc28 après rabattement'); c(P.fissure ? 'O' : 'N', 'Béton fissuré O/N');
    c('CR DEPSOL NUL', 'Créer type de déplacement n°1'); c('');
    piles.forEach((p, i) => { c('CR PIEU ' + (i + 1) + ' COORXY', 'Créer pieu avec les cood x et y'); c(f(p.x) + '\t' + f(p.y), 'Coordonnées'); });
    piles.forEach((p, i) => { c('CR PIEU ' + (i + 1) + ' LONGU', 'Créer pieu avec la longueur indique'); c(f(p.L)); });
    if (P.tete === 'articule') { c('CR LIMITX 0 SARTIC', 'Tête articulée sur la semelle, tous les pieux, sens X'); c('CR LIMITY 0 SARTIC', 'Tête articulée, sens Y'); }
    if (P.pied !== 'libre') ['X', 'Y'].forEach((ax) => c('CR LIMIT' + ax + ' 0 ' + (P.pied === 'encastre' ? 'ENCAS' : 'ARTIC'), 'Liaison en pied, tous les pieux, sens ' + ax));
    c('');
    c('CR GEOSOL TOPO', 'Créer stratigraphie'); c('O', 'Horizontalité des couches du sol (O/N)'); c(String(P.sol.length), 'Nombre de couches');
    P.sol.forEach((s, i) => c(f(s.e), 'Epaisseur de la couche n°' + (i + 1)));
    c('CR GEOSOL DECOUPE', 'Créer le découpage de calcul'); c('1', 'Type de découpage : pas de discrétisation'); c(f(P.pas), 'Pas de discrétisation'); c('');
    P.sol.forEach((s, i) => {
      const n = i + 1;
      [['LT', s.kv, 'différées'], ['CT', seisme ? s.ks : s.ki, 'instantanées']].forEach(([t, k, lab]) => {
        c('%Caractéristiques ' + lab + ' de la couche n°' + n);
        ['X', 'Y'].forEach((ax) => {
          c('CR MECSOL_' + t + ax + ' ' + n + ' MODULE', 'Création des modules de la couche : sens ' + ax); c(f(k), 'K1 : EN KN/m3'); c(f(k), 'K2 : EN KN/m3');
          c('CR MECSOL_' + t + ax + ' ' + n + ' PLIM', 'Création des pressions limites : sens ' + ax); c('0', 'Pl1 en KN/m2'); c(f(s.pl), 'Pl2 en KN/m2');
        });
      });
    });
    c(''); c('%DEFINITION DES EFFORTS');
    const cs = P.combos.filter((C) => (C.cat === 'ELA') === !!seisme);
    cs.forEach((C) => {
      c('%COMBINAISON N° ' + C.nom);
      [['EFDIFF', C.d, 'différée'], ['EFINST', C.i, 'instantanée']].forEach(([k, v, lab]) => {
        c('%Partie ' + lab + ' de la combinaison'); c('CR ' + k, "Créer la partie de l'effort");
        ['Fx', 'Fy', 'Fz ou N', 'Mx', 'My', 'Mz ou torsion'].forEach((nm, j) => c((+v[j]).toFixed(1), nm));
      });
    });
    c(''); c('%EXECUTION DE HADES ET CREATION DES FICHIER RESULTATS');
    cs.forEach((C, j) => {
      c('ex dif ' + (j + 1) + ' plans', 'Executer la partie différée'); c('ex ins ' + (j + 1) + ' plans', 'Executer la partie instantanée');
      c('sa res', 'Sauvegarder les résultats'); c(C.nom.replace(/\s+/g, '_').toLowerCase() + '.res', 'Dans le fichier nommé xxx.res'); c('');
    });
    c('q'); c('n'); c('n');
    return L.join('\r\n');
  }

  /* ───────── Combinaisons depuis des efforts élémentaires (descente de charges) ─────────
   * G (permanent), Q (trafic, max), Qh (freinage + vent), T (thermique, différé), E (séisme L, T, V) : chacun
   * [Fx, Fy, N, Mx, My, Mz] à la base de la semelle, convention HADÈS. Coefficients du Composer (M.cb) ou, par défaut, du fascicule 62 / BAEL. */
  function combosFrom(e) {
    const z = [0, 0, 0, 0, 0, 0], G = e.G || z, Gmin = e.Gmin || G, Q = e.Q || z, H = e.Qh || z, T = e.T || z;
    const lin = (...t) => z.map((_, j) => t.reduce((s, [c, v]) => s + c * (v[j] || 0), 0));
    const gG = e.gG || 1.35, gQ = e.gQ || 1.6, eQ = e.els || 1.2; /* fascicule 62 : 1,35 G + 1,6 Q ; G + 1,2 Q */
    const Nonly = (v, keepN) => v.map((x, j) => (j === 2 && !keepN ? 0 : x));
    const out = [
      { nom: 'ELUmax', cat: 'ELU', d: lin([gG, G], [gG, T]), i: lin([gQ, Q], [gQ, H]) },
      { nom: 'ELUmin', cat: 'ELU', d: lin([1.0, Gmin], [gG, T]), i: Nonly(lin([gQ, Q], [gQ, H])) },
      { nom: 'ELS rare max', cat: 'RARE', d: lin([1, G], [1, T]), i: lin([eQ, Q], [eQ, H]) },
      { nom: 'ELS rare min', cat: 'RARE', d: lin([1, Gmin], [1, T]), i: Nonly(lin([eQ, Q], [eQ, H])) },
      { nom: 'QP', cat: 'QP', d: lin([1, G], [1, T]), i: z.slice() },
    ];
    if (e.E) {
      const [EL, ET, EV] = e.E; /* séisme seul dans chaque direction principale ; combinaison 1 / 0,3 / 0,3 */
      const comb = (a, b, c, s) => z.map((_, j) => Math.abs(a[j] || 0) + 0.3 * Math.abs(b[j] || 0) + 0.3 * Math.abs(c[j] || 0)).map((v, j) => (j === 2 ? s * v : (j === 4 ? -v : v)));
      [['SL', EL, ET, EV], ['ST', ET, EL, EV], ['SV', EV, EL, ET]].forEach(([n, a, b, c]) => {
        out.push({ nom: n + 'max', cat: 'ELA', d: lin([1, G], [1, T]), i: comb(a, b, c, 1) });
      });
      [['SL', EL, ET, EV], ['ST', ET, EL, EV], ['SV', EV, EL, ET]].forEach(([n, a, b, c]) => {
        out.push({ nom: n + 'min', cat: 'ELA', d: lin([1, Gmin], [1, T]), i: comb(a, b, c, -1) });
      });
    }
    return out;
  }

  return { hadesDefaults: defaults, hadesSolve: solve, hadesCmd, hadesPiles: pilesOf, hadesKf: kfPressio, hadesCombos: combosFrom, hadesCapacite: capacite, hadesAs: asRequired, HADES_LIM: LIM };
});
