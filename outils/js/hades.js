/* BridgeAI Studios — HADÈS : calcul des sollicitations dans une fondation profonde spatiale
 * (reprogrammation du logiciel HADÈS 5.5 du SETRA, d'après son manuel d'utilisation, juin 2014).
 *
 * Modèle (manuel §2 à §4, annexes 7.1 et 7.2) :
 *  - repère direct (O, X, Y, Z), Z vertical DESCENDANT ; torseur extérieur appliqué en O ; semelle infiniment rigide ;
 *  - pieu i : tête I (x, y, z), longueur L, angles θ (autour de Z), φ (autour de Y'), ψ (autour de l'axe) ;
 *    repère local (Xi, Yi, Zi) = Rz(θ)·Ry(φ)·Rz(ψ) ; efforts et déplacements des pieux donnés dans ce repère ;
 *  - flexion dans les plans XiZi et YiZi : EI x'''' + r(x − g(z)) = 0, r = loi de réaction du sol à deux paliers
 *    (modules k1, k2 en kN/m³ multipliés par le diamètre B faisant front au déplacement, pressions p1, p2 en kPa) ;
 *    conventions de la RDM du manuel (figures 3 et 4) : ROTY = dx/dz, MY = −EI x'', dMY/dz = −VX, dVX/dz = RSOL ;
 *    ROTX = −dy/dz, MX = EI y'', dMX/dz = VY, dVY/dz = RSOL ; RSOL = réaction du sol (kN/m) ;
 *  - effort normal : raideur axiale EA/L (ni frottement latéral ni frottement négatif) ; torsion : GJ/L ;
 *  - liaisons : tête encastrée (SENCAS) ou articulée (SARTIC) ; pied libre, articulé, encastré ou encastrement élastique ;
 *  - sol en couches (pendages possibles), découpées en sous-couches dont la trace sur chaque pieu donne des points de calcul
 *    équidistants ; la loi de chaque intervalle est celle de la zone (1, 2, 3) du point qui le termine vers le bas ;
 *  - non-linéarité : itérations sur la distribution des zones (annexe 7.1), calcul élastique initial en zone 1 ;
 *  - superposition (annexe 7.2) : la part instantanée est un incrément calculé, avec la loi courte durée, à partir de l'état
 *    d'équilibre sous la part différée ; le déplacement libre du sol n'intervient qu'en longue durée ;
 *  - lois d'après l'essai pressiométrique (fascicule 62-V, annexe C5) : Bkf = 12 EM / [4/3 B0/B (2,65 B/B0)^α + α],
 *    k1 = 2kf, k2 = kf, p1 = min(4 qs Ll/B, 2 pf), p2 = pf + 2 qs Ll/B ; longue durée = courte durée / AFFV (2 par défaut).
 * Résolution : chaque intervalle de calcul est découpé en éléments finis de poutre d'Hermite sur appuis élastiques
 * (solution exacte à la précision de l'affichage), puis condensation en tête et équilibre de la semelle (6 ddl).
 * Moteur pur (aucun accès au DOM) : window.BA.hades dans le navigateur, module.exports sous node. */
(function (root) {
  'use strict';
  const abs = Math.abs, sqrt = Math.sqrt, PI = Math.PI, DEG = PI / 180;
  const sgn = (v) => (v < 0 ? -1 : 1);

  /* ───────────── Bibliothèque des profilés HP (fichier hades.geo du SETRA) : IX, DX, IY, DY, J, A ───────────── */
  const HP = {
    '220x57': [5729e-8, 0.2100, 2079e-8, 0.2245, 44.18e-8, 72.85e-4], '260x75': [10650e-8, 0.2490, 3733e-8, 0.2650, 79.29e-8, 95.54e-4],
    '260x87': [12590e-8, 0.2530, 4455e-8, 0.2670, 115.70e-8, 111.20e-4], '305x88': [18380e-8, 0.3017, 5949e-8, 0.3072, 69.30e-8, 111.60e-4],
    '305x95': [20170e-8, 0.3038, 6552e-8, 0.3083, 88.49e-8, 121.70e-4], '305x110': [23550e-8, 0.3079, 7680e-8, 0.3103, 132.30e-8, 140.20e-4],
    '305x126': [27540e-8, 0.3124, 9019e-8, 0.3125, 198.70e-8, 161.60e-4], '305x149': [33050e-8, 0.3185, 10870e-8, 0.3156, 315.70e-8, 190.00e-4],
    '305x180': [40970e-8, 0.3267, 13550e-8, 0.3197, 541.70e-8, 229.30e-4], '305x186': [42580e-8, 0.3283, 14090e-8, 0.3205, 595.90e-8, 237.00e-4],
    '305x223': [52840e-8, 0.3380, 17590e-8, 0.3254, 1011.00e-8, 285.00e-4], '320x88': [18740e-8, 0.3030, 5634e-8, 0.3040, 99.04e-8, 112.70e-4],
    '320x103': [22050e-8, 0.3070, 6704e-8, 0.3060, 142.30e-8, 131.00e-4], '320x117': [25480e-8, 0.3110, 7815e-8, 0.3080, 198.50e-8, 149.50e-4],
    '320x147': [32670e-8, 0.3190, 10160e-8, 0.3120, 357.10e-8, 186.90e-4], '320x184': [42340e-8, 0.3290, 13330e-8, 0.3170, 662.00e-8, 234.50e-4],
    '360x84': [23190e-8, 0.3400, 8243e-8, 0.3670, 44.15e-8, 107.30e-4], '360x109': [30620e-8, 0.3464, 10940e-8, 0.3705, 91.46e-8, 138.90e-4],
    '360x133': [37730e-8, 0.3519, 13540e-8, 0.3733, 158.70e-8, 168.50e-4], '360x152': [43950e-8, 0.3564, 15810e-8, 0.3755, 237.70e-8, 193.80e-4],
    '360x174': [51020e-8, 0.3615, 18400e-8, 0.3781, 350.20e-8, 221.70e-4], '360x180': [53040e-8, 0.3629, 19140e-8, 0.3788, 387.20e-8, 229.50e-4],
    '400x122': [34770e-8, 0.3480, 13850e-8, 0.3900, 118.70e-8, 155.90e-4], '400x140': [40270e-8, 0.3520, 16080e-8, 0.3920, 175.30e-8, 178.60e-4],
    '400x158': [45940e-8, 0.3560, 18370e-8, 0.3940, 248.00e-8, 201.40e-4], '400x176': [51770e-8, 0.3600, 20720e-8, 0.3960, 338.90e-8, 224.30e-4],
    '400x194': [57760e-8, 0.3640, 23150e-8, 0.3980, 450.20e-8, 247.50e-4], '400x213': [63920e-8, 0.3680, 25640e-8, 0.4000, 584.20e-8, 270.70e-4],
    '400x231': [70260e-8, 0.3720, 28200e-8, 0.4020, 743.10e-8, 294.20e-4],
  };
  const LIMITES = { pieux: 150, geos: 5, mats: 3, depsols: 3, points: 500, couches: 12, cas: 15 };

  /* ───────────── Caractéristiques des sections et des matériaux (manuel §5.3.1, §5.3.2) ───────────── */
  function geoProps(g) {
    const t = (g.type || 'CIRC').toUpperCase();
    if (t === 'CIRC') { const D = +g.D; return { IX: PI * D ** 4 / 64, IY: PI * D ** 4 / 64, J: PI * D ** 4 / 32, DX: D, DY: D, A: PI * D * D / 4 }; }
    if (t === 'RECT') {
      const a = +g.DX, b = +g.DY, be = g.beta == null ? 0 : +g.beta;
      return { IX: a * b ** 3 / 12, IY: b * a ** 3 / 12, J: be * Math.max(a, b) * Math.min(a, b) ** 3, DX: a, DY: b, A: a * b };
    }
    if (t === 'HP') {
      const v = HP[String(g.ref || '').replace(/'/g, '').toLowerCase()];
      if (!v) throw new Error('Profilé HP inconnu : ' + g.ref);
      return { IX: v[0], DX: v[1], IY: v[2], DY: v[3], J: v[4], A: v[5] };
    }
    return { IX: +g.IX, IY: +g.IY, J: +g.J, DX: +g.DX, DY: +g.DY, A: +g.A }; /* SPEC */
  }
  function matProps(m) {
    const t = (m.type || 'BETON').toUpperCase();
    if (t === 'BETON') {
      const c = Math.cbrt(+m.fc), nu = m.fiss === false ? 0.2 : 0;
      const Ei = 11000 * c * 1000, Ev = 3700 * c * 1000;
      return { Ei, Ev, Gi: Ei / (2 * (1 + nu)), Gv: Ev / (2 * (1 + nu)) };
    }
    if (t === 'ACIER') return { Ei: 2e8, Ev: 2e8, Gi: 2e8 / 2.6, Gv: 2e8 / 2.6 };
    return { Ei: +m.Ei, Ev: +m.Ev, Gi: +m.Gi, Gv: +m.Gv }; /* SPEC, kPa */
  }

  /* ───────────── Déplacement libre du sol g(z) (manuel §5.3.3, annexe 7.6.4) ───────────── */
  function gFun(d) {
    if (!d) return () => 0;
    const t = (d.type || 'NUL').toUpperCase();
    if (t === 'NUL') return () => 0;
    if (t === 'POINT') {
      const p = (d.pts || []).slice().sort((a, b) => a[0] - b[0]);
      return (z) => {
        if (!p.length || z > p[p.length - 1][0] + 1e-9) return 0;
        if (z <= p[0][0]) return p[0][1];
        for (let i = 1; i < p.length; i++) if (z <= p[i][0] + 1e-12) {
          const [z0, g0] = p[i - 1], [z1, g1] = p[i];
          return z1 > z0 ? g0 + (g1 - g0) * (z - z0) / (z1 - z0) : g1;
        }
        return 0;
      };
    }
    if (t === 'POLY') {
      /* tronçons [z(i−1), z(i)] : g = Σ a_k (z − z(i−1))^k (origine à la borne supérieure du tronçon, cf. écho du programme) */
      const P = d.polys || [];
      return (z) => {
        let z0 = 0;
        for (const q of P) {
          if (z <= q.z + 1e-12) { let s = 0, u = 1; for (const a of q.a) { s += a * u; u *= (z - z0); } return s; }
          z0 = q.z;
        }
        return 0;
      };
    }
    if (t === 'REGL') {
      /* g(z) = G(Z)·(gmax(0) + Γ·Δs) dans la couche compressible [z1, z2], Z = (z − z1)/D ; courbe 1 ou 2 (fascicule 62-V, G3) */
      const z1 = +d.z1 || 0, z2 = +d.z2, D = z2 - z1, A = (+d.gmax0 || 0) + (+d.gamma || 0) * (+d.ds || 0);
      const G = +d.courbe === 1 ? (Z) => 1.83 * Z ** 3 - 4.69 * Z * Z + 2.13 * Z + 0.73 : (Z) => -2 * Z ** 3 + 1.5 * Z + 0.5;
      const gTop = A * G(0), gz1 = d.gz1 != null ? +d.gz1 : gTop, g0 = d.g0 != null ? +d.g0 : gTop;
      return (z) => {
        if (z > z2 + 1e-12) return 0;
        if (z < z1 - 1e-12) return z1 > 0 ? g0 + (gz1 - g0) * z / z1 : gTop;
        if (abs(z - z1) < 1e-12 && z1 > 0) return gz1 === gTop ? gTop : gTop;
        return A * G((z - z1) / D);
      };
    }
    return () => 0;
  }

  /* ───────────── Modèle par défaut (INITIAL) ───────────── */
  function newModel() {
    return {
      titre: '', geos: [], mats: [], depsols: [], piles: [],
      sol: { couches: [], decoupe: { mode: 1, pas: 1 }, mode: 'DIRECT', direct: [], regl: [] },
      opts: { xy: true, ctlt: true, echo: true, niter: 5, torsion51: false },
      efinst: [], efdiff: [],
    };
  }
  function newPile(n) {
    return { n, geo: 1, mat1: 1, mat2: 1, gzx: 1, gzy: 1, cotchg: 50, x: 0, y: 0, z: 0, L: 0, teta: 0, phi: 0, psi: 0,
      pied: { x: { t: 'LIBRE' }, y: { t: 'LIBRE' } }, tete: { x: 'ENCAS', y: 'ENCAS' }, rho: { kf: 1, rf: 1, ks: 1, rs: 1 } };
  }
  const LAW0 = () => ({ k1: 0, k2: 0, p1: 0, p2: 0, set: false });

  /* ───────────── Lecture d'un fichier de commandes HADÈS (.dat / .prn) ───────────── */
  const VERBS = ['CREER', 'CR', 'MODIFIER', 'LISTER', 'DETRUIRE', 'SAUVER', 'CHARGER', 'ENREGISTRER', 'INSERER', 'INITIAL', 'DESSINER',
    'EXECUTER', 'RESULTAT', 'RECALCUL', 'QUITTER', 'AIDE', 'PILOTE', 'NITER', 'CONFIG', 'ACTIVE', 'INHIBE'];
  const OBJS = ['GEOMETRIE', 'GEOSOL', 'MATERIAU', 'DEPSOL', 'PIEU', 'LIMITX', 'LIMITY', 'MECSOL_CTX', 'MECSOL_CTY', 'MECSOL_LTX',
    'MECSOL_LTY', 'MECSOL_REGL', 'EFFET_GROUPE', 'EFINST', 'EFDIFF', 'LIMIT', 'MECSOL', 'DONNEES', 'RESULTAT', 'SEMELLE', 'DEPSEM',
    'DEPLACEMENT', 'MOMENT', 'TRANCHANT', 'INST', 'DIFF', 'CUMUL'];
  function kw(tok, list) {
    if (!tok) return null;
    const t = tok.toUpperCase();
    if (list.includes(t)) return t;
    return list.find((k) => k.startsWith(t)) || null;
  }
  const isNum = (t) => t != null && /^[+-]?(\d+\.?\d*|\.\d+)([ED][+-]?\d+)?$/i.test(t);
  const toNum = (t) => +String(t).replace(/[dD]/, 'e');

  function parse(text) {
    const lines = String(text).replace(/\r/g, '').split('\n').map((l) => {
      const out = [];
      let s = l.replace(/\t/g, ' ');
      /* commentaires : % ou $ jusqu'à la fin de la ligne (hors chaînes entre cotes) */
      let res = '', q = false;
      for (const ch of s) { if (ch === "'") q = !q; if (!q && (ch === '%' || ch === '$')) break; res += ch; }
      const re = /'[^']*'|"[^"]*"|\S+/g; let m;
      while ((m = re.exec(res))) out.push(m[0]);
      return out;
    });
    let li = 0, ti = 0;
    const peek = () => { let a = li, b = ti; while (a < lines.length && b >= lines[a].length) { a++; b = 0; } return a < lines.length ? lines[a][b] : null; };
    const next = () => { while (li < lines.length && ti >= lines[li].length) { li++; ti = 0; } if (li >= lines.length) return null; return lines[li][ti++]; };
    const num = () => { const t = next(); if (!isNum(t)) throw new Error(`Valeur numérique attendue (ligne ${li + 1}) : « ${t} »`); return toNum(t); };
    const nums = () => { const v = []; while (isNum(peek())) v.push(num()); return v; };
    const restOfLine = () => { const r = lines[li] ? lines[li].slice(ti).join(' ') : ''; li++; ti = 0; return r; };
    const M = newModel(), script = [], warn = [];
    const law = (c, key) => {
      while (M.sol.direct.length < c) M.sol.direct.push({ CTX: LAW0(), CTY: LAW0(), LTX: LAW0(), LTY: LAW0() });
      return M.sol.direct[c - 1][key];
    };
    const pileOf = (n) => {
      if (n === 0) return M.piles;
      let p = M.piles.find((q) => q.n === n);
      if (!p) { p = newPile(n); M.piles.push(p); }
      return [p];
    };
    /* liaison des lois (manuel §5.3.7) : X → Y si XY actif ; CT ↔ LT (modules ×2, pressions égales, seuils ÷2) si CTLT
       actif. La dernière définition l'emporte (constaté sur les listings : une loi CT saisie après la loi LT redéfinit LT). */
    const propagate = (c, key, at) => {
      const L = M.sol.direct[c - 1], src = L[key];
      const put = (k, f) => {
        const d = L[k];
        if (at === 'MODULE') { d.k1 = src.k1 * f; d.k2 = src.k2 * f; }
        else if (at === 'PLIM') { d.p1 = src.p1; d.p2 = src.p2; d.useS = false; }
        else { d.s1 = src.s1 / f; d.s2 = src.s2 / f; d.useS = true; }
        if (d.useS && d.s2 != null && (d.k1 || d.k2)) { d.p1 = d.k1 * d.s1; d.p2 = d.p1 + d.k2 * (d.s2 - d.s1); }
        d.set = true;
      };
      const dir = key[2], ty = key.slice(0, 2), oty = ty === 'CT' ? 'LT' : 'CT', f = ty === 'CT' ? 0.5 : 2;
      if (M.opts.ctlt) put(oty + dir, f);
      if (M.opts.xy && dir === 'X') { put(ty + 'Y', 1); if (M.opts.ctlt) put(oty + 'Y', f); }
    };
    let stop = false;
    while (!stop) {
      const t = next();
      if (t == null) break;
      const v = kw(t, VERBS);
      if (!v) { warn.push(`Mot ignoré : « ${t} » (ligne ${li + 1})`); continue; }
      if (v === 'QUITTER') break;
      if (v === 'CREER' || v === 'CR' || v === 'MODIFIER') {
        const o = kw(next(), OBJS);
        if (o === 'GEOMETRIE') {
          let a = next(); let typ = (a || '').toUpperCase(); let no = null;
          if (isNum(a)) { no = toNum(a); typ = next().toUpperCase(); }
          const T = 'CIRC'.startsWith(typ) ? 'CIRC' : 'RECT'.startsWith(typ) ? 'RECT' : 'SPEC'.startsWith(typ) ? 'SPEC' : 'HP';
          let g;
          if (T === 'CIRC') g = { type: 'CIRC', D: num() };
          else if (T === 'RECT') g = { type: 'RECT', DX: num(), DY: num(), beta: num() };
          else if (T === 'SPEC') g = { type: 'SPEC', IX: num(), IY: num(), J: num(), DX: num(), DY: num(), A: num() };
          else g = { type: 'HP', ref: next().replace(/['"]/g, '') };
          if (no) M.geos[no - 1] = g; else M.geos.push(g);
        } else if (o === 'MATERIAU') {
          let a = next(); let typ = (a || '').toUpperCase(); let no = null;
          if (isNum(a)) { no = toNum(a); typ = next().toUpperCase(); }
          let m;
          if ('BETON'.startsWith(typ)) { const fc = num(); const f = (next() || 'O').toUpperCase(); m = { type: 'BETON', fc, fiss: f[0] !== 'N' }; }
          else if ('ACIER'.startsWith(typ)) m = { type: 'ACIER' };
          else m = { type: 'SPEC', Ei: num(), Ev: num(), Gi: num(), Gv: num() };
          if (no) M.mats[no - 1] = m; else M.mats.push(m);
        } else if (o === 'DEPSOL') {
          let a = next(); let typ = (a || '').toUpperCase(); let no = null;
          if (isNum(a)) { no = toNum(a); typ = next().toUpperCase(); }
          let d;
          if ('NUL'.startsWith(typ)) d = { type: 'NUL' };
          else if ('POINT'.startsWith(typ) && typ.length >= 3) { const v2 = nums(); const pts = []; for (let i = 0; i + 1 < v2.length; i += 2) pts.push([v2[i], v2[i + 1]]); d = { type: 'POINT', pts }; }
          else if ('POLY'.startsWith(typ)) {
            const v2 = nums(), polys = []; let i = 0;
            while (i + 1 < v2.length) { const z = v2[i], dg = Math.round(v2[i + 1]); polys.push({ z, a: v2.slice(i + 2, i + 3 + dg) }); i += 3 + dg; }
            d = { type: 'POLY', polys };
          } else {
            const c = num(), z1 = num(), z2 = num(), gamma = num(), ds = num(), gmax0 = num();
            d = { type: 'REGL', courbe: c, z1, z2, gamma, ds, gmax0 };
            if (z1 > 0) { d.g0 = num(); const on = (next() || 'O').toUpperCase(); if (on[0] === 'N') d.gz1 = num(); }
          }
          if (no) M.depsols[no - 1] = d; else M.depsols.push(d);
        } else if (o === 'PIEU') {
          const n = Math.round(num());
          const ps = pileOf(n);
          const at = kw(next(), ['TYPGEO', 'TYPMAT1', 'TYPMAT2', 'TYPMAT', 'TYPGZX', 'TYPGZY', 'COTCHG', 'COORXY', 'COORZ', 'LONGU', 'TETA', 'PHI', 'PSI']);
          if (at === 'COORXY') { const x = num(), y = num(); ps.forEach((p) => { p.x = x; p.y = y; }); }
          else {
            const val = num();
            const key = { TYPGEO: 'geo', TYPMAT1: 'mat1', TYPMAT: 'mat1', TYPMAT2: 'mat2', TYPGZX: 'gzx', TYPGZY: 'gzy', COTCHG: 'cotchg', COORZ: 'z', LONGU: 'L', TETA: 'teta', PHI: 'phi', PSI: 'psi' }[at];
            if (!key) throw new Error(`Attribut de pieu inconnu (ligne ${li + 1})`);
            ps.forEach((p) => { p[key] = val; });
          }
        } else if (o === 'LIMITX' || o === 'LIMITY') {
          const n = Math.round(num()), ty = kw(next(), ['ENCAS_ELAS', 'ENCAS', 'ARTIC', 'LIBRE', 'SARTIC', 'SENCAS']);
          const d = o === 'LIMITX' ? 'x' : 'y';
          let val = { t: ty };
          if (ty === 'ENCAS_ELAS') val = { t: ty, mu: num(), lam: num() };
          pileOf(n).forEach((p) => { if (ty === 'SARTIC') p.tete[d] = 'ARTIC'; else if (ty === 'SENCAS') p.tete[d] = 'ENCAS'; else p.pied[d] = Object.assign({}, val); });
        } else if (o === 'GEOSOL') {
          const s = kw(next(), ['TOPO', 'DECOUPE']);
          if (s === 'TOPO') {
            const h = (next() || 'O').toUpperCase()[0] !== 'N';
            const nc = Math.round(num()); M.sol.couches = [];
            for (let i = 0; i < nc; i++) M.sol.couches.push(h ? { h: num(), a: 0, b: 0 } : { h: num(), a: num(), b: num() });
          } else {
            const mode = Math.round(num());
            M.sol.decoupe = mode === 1 ? { mode: 1, pas: num() } : { mode: 2, n: M.sol.couches.map(() => Math.round(num())) };
          }
        } else if (o && o.startsWith('MECSOL_') && o !== 'MECSOL_REGL') {
          const key = o.slice(7), c = Math.round(num()), at = kw(next(), ['MODULE', 'DEPLIM', 'PLIM']);
          M.sol.mode = 'DIRECT';
          const L = law(c, key), a = num(), b = num();
          if (at === 'MODULE') {
            L.k1 = a; L.k2 = b;
            if (L.s1 != null && L.s1 !== undefined && L.useS) { L.p1 = a * L.s1; L.p2 = L.p1 + b * (L.s2 - L.s1); }
          } else if (at === 'PLIM') { L.p1 = a; L.p2 = b; L.useS = false; }
          else { L.s1 = a; L.s2 = b; L.useS = true; if (L.k1 || L.k2) { L.p1 = L.k1 * a; L.p2 = L.p1 + L.k2 * (b - a); } else if (L.p2) { L.k1 = a > 0 ? L.p1 / a : L.k1; L.k2 = (L.p2 - L.p1) / (b - a); } }
          L.set = true;
          propagate(c, key, at);
        } else if (o === 'MECSOL_REGL') {
          const c = Math.round(num()), at = kw(next(), ['COEF', 'AFFV']);
          M.sol.mode = 'REGL';
          while (M.sol.regl.length < c) M.sol.regl.push({ EM: 0, alpha: 0.5, pf: 0, qs: 0, affv: 2 });
          const R = M.sol.regl[c - 1];
          if (at === 'COEF') { R.EM = num(); R.alpha = num(); R.pf = num(); R.qs = num(); } else R.affv = num();
        } else if (o === 'EFFET_GROUPE') {
          const n = Math.round(num()), f = kw(next(), ['FRONTAL', 'TANGENT']), rk = num(), rr = num();
          pileOf(n).forEach((p) => { if (f === 'FRONTAL') { p.rho.kf = rk; p.rho.rf = rr; } else { p.rho.ks = rk; p.rho.rs = rr; } });
        } else if (o === 'EFINST' || o === 'EFDIFF' || o === 'INST' || o === 'DIFF') {
          const arr = (o === 'EFINST' || o === 'INST') ? M.efinst : M.efdiff;
          let a = peek(); let no = null;
          const vals = nums();
          if (vals.length === 7) { no = Math.round(vals[0]); vals.shift(); }
          while (vals.length < 6) vals.push(0);
          if (v === 'MODIFIER' && vals.length > 6) { no = Math.round(vals.shift()); }
          if (no) arr[no - 1] = vals.slice(0, 6); else arr.push(vals.slice(0, 6));
          void a;
        } else warn.push(`Objet non traité : ${o} (ligne ${li + 1})`);
      } else if (v === 'DETRUIRE') {
        next(); const n = Math.round(num()); M.piles = M.piles.filter((p) => p.n !== n);
      } else if (v === 'EXECUTER') {
        const ty = (next() || '').toUpperCase(), n = Math.round(num());
        const pl = kw(peek(), ['PLANS', 'PLANX', 'PLANY']); if (pl) next();
        script.push({ op: ty[0] === 'I' ? 'ins' : 'dif', n, plan: pl || 'PLANS' });
      } else if (v === 'SAUVER') {
        const w = kw(next(), ['RESULTAT', 'DONNEES']);
        const f = next();
        /* ligne de commentaire facultative (« sinon tapez RETOUR ») */
        const nx = peek(); let com = '';
        if (li < lines.length && ti >= (lines[li] || []).length) { li++; ti = 0; }
        if (lines[li] && lines[li].length === 0) { li++; ti = 0; }
        else if (nx && !kw(nx, VERBS)) com = restOfLine();
        script.push({ op: w === 'DONNEES' ? 'don' : 'res', file: f, com });
      } else if (v === 'NITER') { if (isNum(peek())) M.opts.niter = Math.round(num()); }
      else if (v === 'ACTIVE' || v === 'INHIBE') {
        const o = kw(next(), ['ECHO', 'XY', 'CTLT']); const on = v === 'ACTIVE';
        if (o === 'ECHO') M.opts.echo = on; else if (o === 'XY') M.opts.xy = on; else if (o === 'CTLT') M.opts.ctlt = on;
      } else if (v === 'INITIAL') { Object.assign(M, newModel()); }
      else if (v === 'INSERER' || v === 'CHARGER' || v === 'ENREGISTRER') { next(); warn.push(`Commande ${v} ignorée (fichier externe)`); }
      else if (v === 'DESSINER' || v === 'RESULTAT' || v === 'LISTER' || v === 'AIDE' || v === 'PILOTE' || v === 'CONFIG' || v === 'RECALCUL') {
        restOfLine();
      }
    }
    M.piles.sort((a, b) => a.n - b.n);
    if (!M.geos.length) M.geos.push({ type: 'CIRC', D: 1 });
    if (!M.mats.length) M.mats.push({ type: 'BETON', fc: 25, fiss: true });
    if (!M.depsols.length) M.depsols.push({ type: 'NUL' });
    return { model: M, script, warn };
  }

  /* ───────────── Écriture d'un fichier de commandes HADÈS (compatible INSERER) ───────────── */
  function toCommands(M, script) {
    const o = [], f = (v) => (Number.isFinite(+v) ? String(+(+v).toPrecision(10)) : String(v));
    o.push('% Fichier de commandes HADES — BridgeAI Studios' + (M.titre ? ' — ' + M.titre : ''));
    M.geos.forEach((g) => {
      if (g.type === 'CIRC') o.push(`CR GEO CIRC\n${f(g.D)}`);
      else if (g.type === 'RECT') o.push(`CR GEO RECT\n${f(g.DX)} ${f(g.DY)}\n${f(g.beta || 0)}`);
      else if (g.type === 'HP') o.push(`CR GEO HP\n'${g.ref}'`);
      else o.push(`CR GEO SPEC\n${[g.IX, g.IY, g.J, g.DX, g.DY, g.A].map(f).join(' ')}`);
    });
    M.mats.forEach((m) => {
      if (m.type === 'BETON') o.push(`CR MAT BETON\n${f(m.fc)}\n${m.fiss === false ? 'N' : 'O'}`);
      else if (m.type === 'ACIER') o.push('CR MAT ACIER');
      else o.push(`CR MAT SPEC\n${[m.Ei, m.Ev, m.Gi, m.Gv].map(f).join(' ')}`);
    });
    M.depsols.forEach((d) => {
      if (!d || d.type === 'NUL') o.push('CR DEPSOL NUL');
      else if (d.type === 'POINT') o.push('CR DEPSOL POINT\n' + d.pts.map((p) => p.map(f).join(' ')).join('\n'));
      else if (d.type === 'POLY') o.push('CR DEPSOL POLY\n' + d.polys.map((p) => `${f(p.z)} ${p.a.length - 1}\n${p.a.map(f).join(' ')}`).join('\n'));
      else {
        let s = `CR DEPSOL REGL\n${d.courbe}\n${f(d.z1)} ${f(d.z2)}\n${f(d.gamma)} ${f(d.ds)} ${f(d.gmax0)}`;
        if (+d.z1 > 0) s += `\n${f(d.g0 != null ? d.g0 : 0)}\n${d.gz1 != null ? 'N\n' + f(d.gz1) : 'O'}`;
        o.push(s);
      }
    });
    const P0 = newPile(0);
    M.piles.forEach((p) => {
      o.push(`CR PIEU ${p.n} COORXY\n${f(p.x)} ${f(p.y)}`);
      o.push(`CR PIEU ${p.n} LONGU\n${f(p.L)}`);
      ['z:COORZ', 'teta:TETA', 'phi:PHI', 'psi:PSI', 'geo:TYPGEO', 'mat1:TYPMAT1', 'mat2:TYPMAT2', 'gzx:TYPGZX', 'gzy:TYPGZY', 'cotchg:COTCHG']
        .forEach((kv) => { const [k, c] = kv.split(':'); if (+p[k] !== +P0[k]) o.push(`CR PIEU ${p.n} ${c}\n${f(p[k])}`); });
      ['x', 'y'].forEach((d) => {
        const L = 'LIMIT' + d.toUpperCase(), pd = p.pied[d];
        if (pd.t === 'ENCAS_ELAS') o.push(`CR ${L} ${p.n} ENCAS_ELAS\n${f(pd.mu)} ${f(pd.lam)}`);
        else if (pd.t !== 'LIBRE') o.push(`CR ${L} ${p.n} ${pd.t}`);
        if (p.tete[d] === 'ARTIC') o.push(`CR ${L} ${p.n} SARTIC`);
      });
      if (p.rho.kf !== 1 || p.rho.rf !== 1) o.push(`CR EFFET_GROUPE ${p.n} FRONTAL\n${f(p.rho.kf)} ${f(p.rho.rf)}`);
      if (p.rho.ks !== 1 || p.rho.rs !== 1) o.push(`CR EFFET_GROUPE ${p.n} TANGENT\n${f(p.rho.ks)} ${f(p.rho.rs)}`);
    });
    const C = M.sol.couches, hz = C.every((c) => !c.a && !c.b);
    o.push(`CR GEOSOL TOPO\n${hz ? 'O' : 'N'}\n${C.length}\n` + C.map((c) => hz ? f(c.h) : `${f(c.h)} ${f(c.a)} ${f(c.b)}`).join('\n'));
    const D = M.sol.decoupe;
    o.push(D.mode === 2 ? `CR GEOSOL DECOUPE\n2\n${D.n.join(' ')}` : `CR GEOSOL DECOUPE\n1\n${f(D.pas)}`);
    if (!M.opts.xy) o.splice(1, 0, 'INHIBE XY');
    if (!M.opts.ctlt) o.splice(1, 0, 'INHIBE CTLT');
    if (M.sol.mode === 'REGL') {
      M.sol.regl.forEach((r, i) => { o.push(`CR MECSOL_REGL ${i + 1} COEF\n${f(r.EM)} ${f(r.alpha)} ${f(r.pf)} ${f(r.qs)}`); if (+r.affv !== 2) o.push(`CR MECSOL_REGL ${i + 1} AFFV\n${f(r.affv)}`); });
    } else {
      /* toutes les lois sont écrites explicitement : on désactive les liaisons pour une relecture fidèle */
      if (M.opts.xy) o.splice(1, 0, 'INHIBE XY');
      if (M.opts.ctlt) o.splice(1, 0, 'INHIBE CTLT');
      M.sol.direct.forEach((L, i) => ['LTX', 'LTY', 'CTX', 'CTY'].forEach((k) => {
        o.push(`CR MECSOL_${k} ${i + 1} MODULE\n${f(L[k].k1)} ${f(L[k].k2)}`);
        o.push(`CR MECSOL_${k} ${i + 1} PLIM\n${f(L[k].p1)} ${f(L[k].p2)}`);
      }));
    }
    if (+M.opts.niter !== 5) o.push(`NITER ${M.opts.niter}`);
    M.efdiff.forEach((e) => o.push('CR EFDIFF\n' + e.map(f).join(' ')));
    M.efinst.forEach((e) => o.push('CR EFINST\n' + e.map(f).join(' ')));
    (script || []).forEach((s) => {
      if (s.op === 'dif') o.push(`EX DIF ${s.n} ${s.plan || 'PLANS'}`);
      else if (s.op === 'ins') o.push(`EX INS ${s.n} ${s.plan || 'PLANS'}`);
      else if (s.op === 'res') o.push(`SA RES\n${s.file}\n`);
    });
    o.push('Q\nN\nN');
    return o.join('\n') + '\n';
  }

  /* ───────────── Lois de réaction (manuel §5.3.7, §5.3.8) ───────────── */
  /* loi « par unité de B » : k1, k2 (kN/m³), p1, p2 (kPa) ; seuils s1, s2 (m) */
  function finishLaw(L) {
    const k1 = Math.max(+L.k1 || 0, 0), k2 = Math.max(+L.k2 || 0, 0), p1 = Math.max(+L.p1 || 0, 0), p2 = Math.max(+L.p2 || 0, p1);
    const s1 = k1 > 0 ? p1 / k1 : 0, s2 = s1 + (k2 > 0 ? (p2 - p1) / k2 : 0);
    return { k1, k2, p1, p2, s1, s2 };
  }
  function kfPressio(EM, alpha, B) {
    const B0 = 0.6;
    const Bk = B >= B0 ? 12 * EM / (4 / 3 * B0 / B * Math.pow(2.65 * B / B0, alpha) + alpha) : 12 * EM / (4 / 3 * Math.pow(2.65, alpha) + alpha);
    return Bk / B;
  }
  /* lois d'un pieu, couche c, plan 'X' | 'Y', durée 'CT' | 'LT' — modules et pressions avec effet de groupe */
  function lawFor(M, gp, rho, c, plan, dur) {
    const B = plan === 'X' ? gp.DY : gp.DX, Lf = plan === 'X' ? gp.DX : gp.DY;
    const nC = M.sol.couches.length, ci = Math.min(c, nC - 1);
    if (M.sol.mode === 'REGL') {
      const R = M.sol.regl[ci] || M.sol.regl[M.sol.regl.length - 1];
      if (!R) throw new Error('Caractéristiques mécaniques du sol non définies (couche ' + (ci + 1) + ')');
      const kf = kfPressio(R.EM, R.alpha, B), Ll = Math.max(0, Lf - B);
      const p1f = Math.min(4 * R.qs * Ll / B, 2 * R.pf), p2f = R.pf + 2 * R.qs * Ll / B;
      const af = dur === 'CT' ? 1 : 1 / (+R.affv || 2);
      return Object.assign(finishLaw({ k1: kf * (rho.kf + rho.ks) * af, k2: kf * rho.kf * af, p1: p1f * rho.rs, p2: R.pf * rho.rf + 2 * R.qs * Ll / B * rho.rs }), { B, kf, p1f, p2f });
    }
    const D = M.sol.direct[ci];
    if (!D) throw new Error('Caractéristiques mécaniques du sol non définies (couche ' + (ci + 1) + ')');
    const L = D[dur + plan];
    if (!L || !(L.k1 > 0 || L.k2 > 0)) throw new Error(`Loi de réaction ${dur}${plan} de la couche ${ci + 1} non définie`);
    return Object.assign(finishLaw({ k1: L.k1 * rho.kf, k2: L.k2 * rho.kf, p1: L.p1 * rho.rf, p2: L.p2 * rho.rf }), { B });
  }
  /* loi vraie φ (kPa) en fonction du déplacement relatif (m), et zone */
  function zoneOf(Lw, d) { const a = abs(d); return a < Lw.s1 ? 1 : a < Lw.s2 ? 2 : 3; }
  function phi(Lw, d) {
    const a = abs(d), s = sgn(d);
    if (a < Lw.s1) return Lw.k1 * d;
    if (a < Lw.s2) return s * (Lw.p1 + Lw.k2 * (a - Lw.s1));
    return s * Lw.p2;
  }
  function phiInv(Lw, p) { /* d* tel que φ(d*) = p (|p| ≤ p2) */
    const a = abs(p), s = sgn(p);
    if (a <= Lw.p1 && Lw.k1 > 0) return p / Lw.k1;
    if (a < Lw.p2 && Lw.k2 > 0) return s * (Lw.s1 + (a - Lw.p1) / Lw.k2);
    return s * Lw.s2;
  }
  /* linéarisation φ ≈ K·e + σ·C sur un intervalle de zone z */
  function lin(Lw, z, s) {
    if (z === 1) return [Lw.k1, 0];
    if (z === 2) return [Lw.k2, s * (Lw.p1 - Lw.k2 * Lw.s1)];
    return [0, s * Lw.p2];
  }

  /* ───────────── Géométrie des pieux : repère local, points de calcul ───────────── */
  function frame(p) {
    const t = p.teta * DEG, f = p.phi * DEG, s = p.psi * DEG;
    const ct = Math.cos(t), st = Math.sin(t), cf = Math.cos(f), sf = Math.sin(f), cs = Math.cos(s), ss = Math.sin(s);
    const Rz = (c, n) => [[c, -n, 0], [n, c, 0], [0, 0, 1]], Ry = [[cf, 0, sf], [0, 1, 0], [-sf, 0, cf]];
    const mul = (A, B) => A.map((r) => B[0].map((_, j) => r.reduce((x, v, k) => x + v * B[k][j], 0)));
    return mul(mul(Rz(ct, st), Ry), Rz(cs, ss)); /* colonnes : Xi, Yi, Zi exprimés dans (X, Y, Z) */
  }
  function sections(M, p, R) {
    const e = [R[0][2], R[1][2], R[2][2]], C = M.sol.couches;
    if (!C.length) throw new Error('Géométrie du sol non définie (GEOSOL TOPO)');
    const L = +p.L;
    if (!(L > 0)) throw new Error(`Longueur du pieu ${p.n} non définie`);
    /* abscisse sur le pieu de l'intersection avec l'interface inférieure de la couche c */
    let Zc = 0;
    const sBot = C.map((c) => {
      Zc += +c.h;
      const ta = Math.tan((+c.a || 0) * DEG), tb = Math.tan((+c.b || 0) * DEG);
      const den = e[2] - e[0] * ta - e[1] * tb;
      return abs(den) < 1e-12 ? Infinity : (Zc + p.x * ta + p.y * tb - p.z) / den;
    });
    const D = M.sol.decoupe;
    /* découpage au pas : le pas est divisé par 2 tant qu'une couche est plus mince que lui (constaté sur les listings
       HADÈS 5.5 : couche de 0,64 m et pas de 1 m → pas de 0,50 m dans toutes les couches) */
    let pas = +D.pas || 1;
    if (D.mode !== 2) { let g = 0; while (C.some((c) => Math.floor(+c.h / pas + 1e-6) < 1) && g++ < 12) pas /= 2; }
    const nsc = C.map((c, i) => D.mode === 2 ? Math.max(1, Math.round(D.n[i] || 1)) : Math.max(1, Math.floor(+c.h / pas + 1e-6)));
    const pts = [{ s: 0, c: 0 }];
    let sTop = (0 - p.z) / e[2]; /* intersection avec la surface z = 0 */
    for (let c = 0; c < C.length; c++) {
      let sB = sBot[c], n = nsc[c];
      const last = c === C.length - 1;
      const step = (sB - sTop) / n;
      if (last && sB < L - 1e-6) { n = Math.ceil((L - sTop) / step - 1e-9); sB = sTop + n * step; }
      for (let k = 1; k <= n; k++) {
        const s = sTop + k * step;
        if (s > 1e-6 && s < L - 1e-4) pts.push({ s, c });
      }
      /* couche au-dessus de la tête : l'intervalle qui suit la tête relève de la première couche atteinte */
      if (sB <= 1e-6) pts[0].c = Math.min(c + 1, C.length - 1);
      sTop = sB;
      if (sB >= L) break;
    }
    const cEnd = (() => { for (let c = 0; c < C.length; c++) if (sBot[c] >= L - 1e-9) return c; return C.length - 1; })();
    pts.push({ s: L, c: cEnd });
    /* couche de chaque point = couche de l'intervalle qui le termine vers le bas (le point 0 : couche du premier intervalle) */
    for (let i = 1; i < pts.length; i++) {
      const sm = (pts[i - 1].s + pts[i].s) / 2;
      let c = 0; while (c < C.length - 1 && sBot[c] <= sm) c++;
      pts[i].c = c;
    }
    pts[0].c = pts.length > 1 ? pts[1].c : 0;
    if (pts.length > LIMITES.points) throw new Error(`Pieu ${p.n} : plus de ${LIMITES.points} points de calcul`);
    return pts;
  }

  /* ───────────── Préparation ───────────── */
  function prepare(M) {
    if (!M.piles.length) throw new Error('Aucun pieu défini');
    const piles = M.piles.map((p) => {
      const gdef = M.geos[(p.geo || 1) - 1]; if (!gdef) throw new Error(`Pieu ${p.n} : géométrie ${p.geo} non définie`);
      const m1 = M.mats[(p.mat1 || 1) - 1], m2 = M.mats[(p.mat2 || 1) - 1];
      if (!m1) throw new Error(`Pieu ${p.n} : matériau ${p.mat1} non défini`);
      if (!m2) throw new Error(`Pieu ${p.n} : matériau ${p.mat2} non défini`);
      const gp = geoProps(gdef), mp1 = matProps(m1), mp2 = matProps(m2), R = frame(p), pts = sections(M, p, R);
      const gx = gFun(M.depsols[(p.gzx || 1) - 1]), gy = gFun(M.depsols[(p.gzy || 1) - 1]);
      if (!M.depsols[(p.gzx || 1) - 1] || !M.depsols[(p.gzy || 1) - 1]) throw new Error(`Pieu ${p.n} : courbe de déplacement de sol non définie`);
      const ez = R[2][2], ex = R[0][2], ey = R[1][2];
      const depth = (s) => p.z + s * ez;
      /* composantes locales du déplacement libre du sol (manuel §5.3.4) : seule la composante normale à l'axe compte */
      const gLoc = (s) => { const z = depth(s), X = gx(z), Y = gy(z); return [R[0][0] * X + R[1][0] * Y, R[0][1] * X + R[1][1] * Y]; };
      const laws = {};
      for (const pl of ['X', 'Y']) for (const du of ['CT', 'LT'])
        laws[pl + du] = M.sol.couches.map((_, c) => lawFor(M, gp, p.rho, c, pl, du));
      void ex; void ey;
      return { p, gp, mp1, mp2, R, pts, gLoc, laws };
    });
    return { M, piles };
  }

  /* ───────────── Pieu dans un plan : éléments finis d'Hermite par intervalle ───────────── */
  /* état de base (instantané) : pression différée pv (kPa) aux nœuds fins */
  function pileMesh(P) {
    const pts = P.pts, nodes = [], elems = [];
    const cot = +P.p.cotchg;
    for (let i = 0; i < pts.length; i++) {
      if (i === 0) { nodes.push({ s: 0, sec: 0 }); continue; }
      const a = pts[i - 1].s, b = pts[i].s, h = b - a;
      const cuts = [a, b];
      if (cot > a + 1e-6 && cot < b - 1e-6) cuts.splice(1, 0, cot);
      for (let q = 1; q < cuts.length; q++) {
        const u = cuts[q - 1], v = cuts[q], nsub = Math.max(4, Math.ceil((v - u) / 0.08));
        for (let k = 1; k <= nsub; k++) {
          const s = u + (v - u) * k / nsub;
          nodes.push({ s, sec: (q === cuts.length - 1 && k === nsub) ? i : -1 });
          elems.push({ k: elems.length, a: nodes.length - 2, b: nodes.length - 1, h: (v - u) / nsub, iv: i, mat: (u + v) / 2 < cot ? 1 : 2 });
        }
      }
      void h;
    }
    const secNode = []; nodes.forEach((n, k) => { if (n.sec >= 0) secNode[n.sec] = k; });
    /* intervalle (section inférieure) auquel appartient chaque nœud ; nœud de tête : section 0 */
    const nodeSec = new Int32Array(nodes.length); elems.forEach((e) => { nodeSec[e.b] = e.iv; });
    return { nodes, elems, secNode, nodeSec };
  }

  /* assemble et condense en tête un plan de flexion : retourne Kc (2×2), fc (2), et la restitution */
  function planeSolve(P, mesh, plan, dur, zones, signs, base) {
    const nn = mesh.nodes.length, n = 2 * nn, hb = 3;
    const W = 2 * hb + 1; /* stockage bande : A[i][j−i+hb] */
    const A = new Float64Array(n * W), F = new Float64Array(n);
    const add = (i, j, v) => { A[i * W + (j - i + hb)] += v; };
    const laws = P.laws[plan + dur], gIdx = plan === 'X' ? 0 : 1;
    const Iz = plan === 'X' ? P.gp.IY : P.gp.IX; /* plan XiZi : inertie autour de Yi (IY) */
    const gauss = [[-0.861136311594053, 0.347854845137454], [-0.339981043584856, 0.652145154862546], [0.339981043584856, 0.652145154862546], [0.861136311594053, 0.347854845137454]];
    for (const e of mesh.elems) {
      const h = e.h, E = e.mat === 1 ? (dur === 'CT' ? P.mp1.Ei : P.mp1.Ev) : (dur === 'CT' ? P.mp2.Ei : P.mp2.Ev);
      const c = E * Iz / (h * h * h);
      const ke = [[12, 6 * h, -12, 6 * h], [6 * h, 4 * h * h, -6 * h, 2 * h * h], [-12, -6 * h, 12, -6 * h], [6 * h, 2 * h * h, -6 * h, 4 * h * h]];
      const sec = e.iv, Lw = laws[P.pts[sec].c], B = Lw.B;
      const z = zones[sec], sg = signs[sec];
      const [K, C] = lin(Lw, z, sg);
      const kB = K * B;
      const dof = [2 * e.a, 2 * e.a + 1, 2 * e.b, 2 * e.b + 1];
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) add(dof[i], dof[j], c * ke[i][j]);
      /* sol : raideur et chargement répartis q(s) (intégration de Gauss à 4 points) */
      const sA = mesh.nodes[e.a].s;
      for (const [xi, w] of gauss) {
        const t = (xi + 1) / 2, s = sA + t * h, wt = w * h / 2;
        const N = [1 - 3 * t * t + 2 * t ** 3, h * (t - 2 * t * t + t ** 3), 3 * t * t - 2 * t ** 3, h * (t ** 3 - t * t)];
        let q;
        if (!base) q = kB * P.gLoc(s)[gIdx] - B * C; /* EI w'''' + kB w = kB g − B σ C */
        else {
          const kS = mesh.secNode[e.iv], pv = base.pv[kS], ds = base.ds[kS]; /* état de base du point inférieur, constant sur l'intervalle */
          q = B * (pv - K * ds - C); /* incrément : EI w'''' + kB w = B (pv − K d* − σ C) */
        }
        for (let i = 0; i < 4; i++) {
          F[dof[i]] += N[i] * q * wt;
          if (kB) for (let j = 0; j < 4; j++) add(dof[i], dof[j], kB * N[i] * N[j] * wt);
        }
      }
    }
    /* liaison en pied */
    const pd = P.p.pied[plan.toLowerCase()], last = 2 * (nn - 1);
    const big = 1e16;
    if (pd.t === 'ARTIC' || pd.t === 'ENCAS') add(last, last, big);
    if (pd.t === 'ENCAS') add(last + 1, last + 1, big);
    if (pd.t === 'ENCAS_ELAS') { add(last, last, +pd.lam || 0); add(last + 1, last + 1, +pd.mu || 0); }
    /* condensation : inconnues internes = ddl 2..n−1 ; seconds membres : K_ih (2 colonnes) et F_i */
    const ni = n - 2, nr = 3;
    const a = new Float64Array(ni * W), b = new Float64Array(ni * nr);
    for (let i = 0; i < ni; i++) {
      for (let k = 0; k < W; k++) a[i * W + k] = A[(i + 2) * W + k];
      for (let r = 0; r < 2; r++) { const j = r, I = i + 2; const kk = j - I + hb; b[i * nr + r] = kk >= 0 && kk < W ? A[I * W + kk] : 0; }
      b[i * nr + 2] = F[i + 2];
    }
    /* Gauss bande */
    for (let k = 0; k < ni; k++) {
      const piv = a[k * W + hb];
      if (!(abs(piv) > 1e-300)) throw new Error(`Pieu ${P.p.n} : système singulier (vérifier liaisons et sol)`);
      const iMax = Math.min(ni - 1, k + hb);
      for (let i = k + 1; i <= iMax; i++) {
        const f = a[i * W + (k - i + hb)] / piv; if (!f) continue;
        for (let j = k; j <= Math.min(ni - 1, k + hb); j++) a[i * W + (j - i + hb)] -= f * a[k * W + (j - k + hb)];
        for (let r = 0; r < nr; r++) b[i * nr + r] -= f * b[k * nr + r];
      }
    }
    for (let k = ni - 1; k >= 0; k--) {
      for (let r = 0; r < nr; r++) {
        let s = b[k * nr + r];
        for (let j = k + 1; j <= Math.min(ni - 1, k + hb); j++) s -= a[k * W + (j - k + hb)] * b[j * nr + r];
        b[k * nr + r] = s / a[k * W + hb];
      }
    }
    /* u_i = X·(−u_h) + Y  avec X = K_ii⁻¹ K_ih, Y = K_ii⁻¹ F_i */
    const Khi = (r, i) => { const I = i + 2, kk = I - r + hb; return kk >= 0 && kk < W ? A[r * W + kk] : 0; };
    const Kc = [[A[hb], A[1 + hb]], [A[W + hb - 1], A[W + hb]]], fc = [F[0], F[1]];
    for (let i = 0; i < Math.min(ni, hb + 1); i++) for (let r = 0; r < 2; r++) {
      const kr = Khi(r, i); if (!kr) continue;
      Kc[r][0] -= kr * b[i * nr]; Kc[r][1] -= kr * b[i * nr + 1]; fc[r] -= kr * b[i * nr + 2];
    }
    /* tête articulée : moment nul (condensation de la rotation) */
    const art = P.p.tete[plan.toLowerCase()] === 'ARTIC';
    let K2 = Kc, f2 = fc;
    if (art) {
      const k = Kc[0][0] - Kc[0][1] * Kc[1][0] / Kc[1][1], f = fc[0] - Kc[0][1] * fc[1] / Kc[1][1];
      K2 = [[k, 0], [0, 0]]; f2 = [f, 0];
    }
    return { Kc: K2, fc: f2, raw: { Kc, fc, art }, X: b, ni, A, F, W, hb, n };
  }
  function planeRecover(P, mesh, S, wh, th) {
    if (S.raw.art) th = (S.raw.fc[1] - S.raw.Kc[1][0] * wh) / S.raw.Kc[1][1];
    const nn = mesh.nodes.length, u = new Float64Array(2 * nn);
    u[0] = wh; u[1] = th;
    for (let i = 0; i < S.ni; i++) u[i + 2] = S.X[i * 3 + 2] - S.X[i * 3] * wh - S.X[i * 3 + 1] * th;
    return u;
  }
  /* efforts internes aux nœuds : V(s), M(s) (définition de la RDM du manuel, plan XiZi) depuis les éléments */
  function internalForces(P, mesh, plan, dur, zones, signs, base, u) {
    const nn = mesh.nodes.length, V = new Float64Array(nn), Mm = new Float64Array(nn);
    const laws = P.laws[plan + dur], gIdx = plan === 'X' ? 0 : 1, Iz = plan === 'X' ? P.gp.IY : P.gp.IX;
    const gauss = [[-0.861136311594053, 0.347854845137454], [-0.339981043584856, 0.652145154862546], [0.339981043584856, 0.652145154862546], [0.861136311594053, 0.347854845137454]];
    mesh.elems.forEach((e, ie) => {
      const h = e.h, E = e.mat === 1 ? (dur === 'CT' ? P.mp1.Ei : P.mp1.Ev) : (dur === 'CT' ? P.mp2.Ei : P.mp2.Ev), c = E * Iz / (h * h * h);
      const ke = [[12, 6 * h, -12, 6 * h], [6 * h, 4 * h * h, -6 * h, 2 * h * h], [-12, -6 * h, 12, -6 * h], [6 * h, 2 * h * h, -6 * h, 4 * h * h]];
      const sec = e.iv, Lw = laws[P.pts[sec].c], B = Lw.B, [K, C] = lin(Lw, zones[sec], signs[sec]), kB = K * B;
      const ue = [u[2 * e.a], u[2 * e.a + 1], u[2 * e.b], u[2 * e.b + 1]];
      const f = [0, 0, 0, 0];
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) f[i] += c * ke[i][j] * ue[j];
      const sA = mesh.nodes[e.a].s;
      for (const [xi, w] of gauss) {
        const t = (xi + 1) / 2, s = sA + t * h, wt = w * h / 2;
        const N = [1 - 3 * t * t + 2 * t ** 3, h * (t - 2 * t * t + t ** 3), 3 * t * t - 2 * t ** 3, h * (t ** 3 - t * t)];
        const wv = N[0] * ue[0] + N[1] * ue[1] + N[2] * ue[2] + N[3] * ue[3];
        let q;
        if (!base) q = kB * P.gLoc(s)[gIdx] - B * C;
        else { const kS = mesh.secNode[e.iv], pv = base.pv[kS], ds = base.ds[kS]; /* état de base du point inférieur, constant sur l'intervalle */ q = B * (pv - K * ds - C); }
        for (let i = 0; i < 4; i++) f[i] += N[i] * (kB * wv - q) * wt;
      }
      /* f = forces exercées sur l'élément par ses nœuds : au nœud supérieur (V, M) de la section */
      V[e.a] = f[0]; Mm[e.a] = f[1];
      if (ie === mesh.elems.length - 1) { V[e.b] = -f[2]; Mm[e.b] = -f[3]; }
    });
    return { V, M: Mm };
  }

  /* ───────────── Une phase : différée (base = null) ou instantanée (base = état différé) ───────────── */
  function phase(ctx, F, dur, base, opts) {
    const { piles, M } = ctx, niter = +M.opts.niter || 5;
    const meshes = ctx.meshes || (ctx.meshes = piles.map(pileMesh));
    const st = piles.map((P, ip) => {
      const ns = P.pts.length;
      const z0 = { X: new Array(ns).fill(1), Y: new Array(ns).fill(1) }, s0 = { X: new Array(ns).fill(1), Y: new Array(ns).fill(1) };
      if (base) for (const pl of ['X', 'Y']) for (let i = 0; i < ns; i++) {
        const Lw = P.laws[pl + 'CT'][P.pts[i].c], dsv = base.st[ip][pl].ds[ctx.meshes[ip].secNode[i]];
        z0[pl][i] = zoneOf(Lw, dsv); s0[pl][i] = sgn(dsv);
      }
      return { zones: z0, signs: s0 };
    });
    let Q = null, out = null, it = 0, converged = false;
    const history = [];
    for (it = 0; it <= niter; it++) {
      const Kg = Array.from({ length: 6 }, () => new Array(6).fill(0)), Fg = F.slice(0, 6).map(Number);
      const loc = piles.map((P, ip) => {
        const m = meshes[ip];
        const bx = base ? base.st[ip].X : null, by = base ? base.st[ip].Y : null;
        const SX = planeSolve(P, m, 'X', dur, st[ip].zones.X, st[ip].signs.X, bx);
        const SY = planeSolve(P, m, 'Y', dur, st[ip].zones.Y, st[ip].signs.Y, by);
        const E = dur === 'CT' ? 'Ei' : 'Ev', G = dur === 'CT' ? 'Gi' : 'Gv';
        const L = +P.p.L, cot = Math.min(Math.max(+P.p.cotchg, 0), L);
        const ka = 1 / (cot / (P.mp1[E] * P.gp.A) + (L - cot) / (P.mp2[E] * P.gp.A));
        const kt = M.opts.torsion51 ? P.mp1[G] * P.gp.J : 1 / (cot / (P.mp1[G] * P.gp.J || 1e-30) + (L - cot) / (P.mp2[G] * P.gp.J || 1e-30));
        /* matrice locale 6×6 (ux, uy, uz, rx, ry, rz) et efforts « de chargement » fl */
        const K = Array.from({ length: 6 }, () => new Array(6).fill(0)), fl = new Array(6).fill(0);
        K[0][0] = SX.Kc[0][0]; K[0][4] = SX.Kc[0][1]; K[4][0] = SX.Kc[1][0]; K[4][4] = SX.Kc[1][1];
        K[1][1] = SY.Kc[0][0]; K[1][3] = -SY.Kc[0][1]; K[3][1] = -SY.Kc[1][0]; K[3][3] = SY.Kc[1][1];
        K[2][2] = ka; K[5][5] = kt;
        fl[0] = SX.fc[0]; fl[4] = SX.fc[1]; fl[1] = SY.fc[0]; fl[3] = -SY.fc[1];
        const T = Tmat(P);
        for (let a = 0; a < 6; a++) {
          for (let b2 = 0; b2 < 6; b2++) { let s = 0; for (let i = 0; i < 6; i++) { if (!T[i][a]) continue; for (let j = 0; j < 6; j++) if (K[i][j] && T[j][b2]) s += T[i][a] * K[i][j] * T[j][b2]; } Kg[a][b2] += s; }
          let s = 0; for (let i = 0; i < 6; i++) s += T[i][a] * fl[i]; Fg[a] += s;
        }
        return { SX, SY, K, fl, T, ka, kt };
      });
      Q = solve6(Kg, Fg);
      /* restitution */
      let change = false;
      out = piles.map((P, ip) => {
        const m = meshes[ip], l = loc[ip];
        const q = l.T.map((r) => r.reduce((s, v, j) => s + v * Q[j], 0));
        const F6 = l.K.map((r, i) => r.reduce((s, v, j) => s + v * q[j], 0) - l.fl[i]);
        const res = {};
        for (const pl of ['X', 'Y']) {
          const S = pl === 'X' ? l.SX : l.SY;
          const wh = pl === 'X' ? q[0] : q[1], th = pl === 'X' ? q[4] : -q[3];
          const bpl = base ? base.st[ip][pl] : null;
          const u = planeRecover(P, m, S, wh, th);
          const zones = st[ip].zones[pl], signs = st[ip].signs[pl];
          const IF = internalForces(P, m, pl, dur, zones, signs, bpl, u);
          const laws = P.laws[pl + dur], lawsCT = P.laws[pl + 'CT'], gi = pl === 'X' ? 0 : 1;
          /* déplacement relatif, réaction vraie, zones calculées aux points de calcul et aux nœuds fins */
          const nn = m.nodes.length, w = new Float64Array(nn), th2 = new Float64Array(nn), rel = new Float64Array(nn), rs = new Float64Array(nn), ds = new Float64Array(nn), pv = new Float64Array(nn);
          const secOf = m.nodeSec;
          for (let i = 0; i < nn; i++) {
            w[i] = u[2 * i]; th2[i] = u[2 * i + 1];
            const Lw = laws[P.pts[secOf[i]].c];
            if (!base) { rel[i] = w[i] - P.gLoc(m.nodes[i].s)[gi]; const ph = phi(Lw, rel[i]); rs[i] = -Lw.B * ph; ds[i] = rel[i]; pv[i] = ph; }
            else {
              rel[i] = w[i];
              const LwC = lawsCT[P.pts[secOf[i]].c], e = bpl.ds[i] + w[i], ph = phi(LwC, e);
              rs[i] = -LwC.B * (ph - bpl.pv[i]); ds[i] = e; pv[i] = ph;
            }
          }
          const nz = zones.map((z0, sec) => {
            const k = m.secNode[sec], Lw = (base ? lawsCT : laws)[P.pts[sec].c];
            const z = zoneOf(Lw, ds[k]);
            if (z !== z0) change = true;
            return z;
          });
          res[pl] = { u, w, th: th2, rel, rs, IF, zonesIn: zones.slice(), zonesOut: nz, ds, pv };
        }
        return { q, F6, res };
      });
      history.push(it);
      if (!change) { converged = true; break; }
      if (it === niter) break;
      /* nouvelle hypothèse de zones pour l'itération suivante */
      piles.forEach((P, ip) => { for (const pl of ['X', 'Y']) { const r = out[ip].res[pl]; st[ip].zones[pl] = r.zonesOut.slice(); st[ip].signs[pl] = r.zonesOut.map((_, sec) => sgn(r.ds[meshes[ip].secNode[sec]])); } });
    }
    return { Q, out, it, converged, dur, ctx };
  }
  function Tmat(P) {
    const R = P.R, r = [P.p.x, P.p.y, P.p.z];
    const Rt = [[R[0][0], R[1][0], R[2][0]], [R[0][1], R[1][1], R[2][1]], [R[0][2], R[1][2], R[2][2]]];
    const rx = [[0, -r[2], r[1]], [r[2], 0, -r[0]], [-r[1], r[0], 0]]; /* [r]× */
    const T = Array.from({ length: 6 }, () => new Array(6).fill(0));
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      T[i][j] = Rt[i][j]; T[i + 3][j + 3] = Rt[i][j];
      let s = 0; for (let k = 0; k < 3; k++) s += Rt[i][k] * rx[k][j]; T[i][j + 3] = -s;
    }
    return T;
  }
  function solve6(K, F) {
    const n = 6, a = K.map((r) => r.slice()), b = F.slice();
    const scale = Math.max(...a.map((r, i) => abs(r[i])), 1);
    for (let k = 0; k < n; k++) {
      let p = k; for (let i = k + 1; i < n; i++) if (abs(a[i][k]) > abs(a[p][k])) p = i;
      [a[k], a[p]] = [a[p], a[k]]; [b[k], b[p]] = [b[p], b[k]];
      if (abs(a[k][k]) < 1e-14 * scale) { a[k][k] = 1; b[k] = 0; for (let j = k + 1; j < n; j++) a[k][j] = 0; continue; }
      for (let i = k + 1; i < n; i++) { const f = a[i][k] / a[k][k]; if (!f) continue; for (let j = k; j < n; j++) a[i][j] -= f * a[k][j]; b[i] -= f * b[k]; }
    }
    const x = new Array(n).fill(0);
    for (let k = n - 1; k >= 0; k--) { let s = b[k]; for (let j = k + 1; j < n; j++) s -= a[k][j] * x[j]; x[k] = s / a[k][k]; }
    return x;
  }
  /* ───────────── Mise en forme des résultats d'une phase ───────────── */
  function phaseResult(ph) {
    const { ctx } = ph;
    return ctx.piles.map((P, ip) => {
      const o = ph.out[ip], m = ctx.meshes[ip];
      const planes = {};
      for (const pl of ['X', 'Y']) {
        const r = o.res[pl];
        planes[pl] = P.pts.map((pt, sec) => {
          const k = m.secNode[sec];
          const rot = pl === 'X' ? r.th[k] : -r.th[k];
          const Mv = pl === 'X' ? r.IF.M[k] : -r.IF.M[k];
          return { s: pt.s, zIn: r.zonesIn[sec], zOut: r.zonesOut[sec], d: r.w[k], rel: r.rel[k], rot, M: Mv, V: r.IF.V[k], R: r.rs[k] };
        });
      }
      const q = o.q, F6 = o.F6;
      return { n: P.p.n, dep: q, eff: F6, planes };
    });
  }
  /* état différé transmis à la phase instantanée : pv (kPa) et déplacement relatif équivalent d* sur la loi courte durée */
  function baseFrom(ph) {
    return {
      st: ph.ctx.piles.map((P, ip) => {
        const o = ph.out[ip], m = ph.ctx.meshes[ip], r = {};
        for (const pl of ['X', 'Y']) {
          const R = o.res[pl], nn = m.nodes.length, pv = new Float64Array(nn), ds = new Float64Array(nn);
          for (let i = 0; i < nn; i++) {
            const sec = m.nodeSec[i];
            const LwL = P.laws[pl + 'LT'][P.pts[sec].c], LwC = P.laws[pl + 'CT'][P.pts[sec].c];
            const p = phi(LwL, R.rel[i]);
            pv[i] = p; ds[i] = phiInv(LwC, Math.max(-LwC.p2, Math.min(LwC.p2, p)));
          }
          /* valeurs par extrémité d'élément, avec la loi de l'élément (discontinues aux interfaces de couches) */
          const ne = m.elems.length, pvE = new Float64Array(2 * ne), dsE = new Float64Array(2 * ne);
          m.elems.forEach((e) => {
            const LwL = P.laws[pl + 'LT'][P.pts[e.iv].c], LwC = P.laws[pl + 'CT'][P.pts[e.iv].c];
            [e.a, e.b].forEach((nd, j) => { const p = phi(LwL, R.rel[nd]); pvE[2 * e.k + j] = p; dsE[2 * e.k + j] = phiInv(LwC, Math.max(-LwC.p2, Math.min(LwC.p2, p))); });
          });
          r[pl] = { pv, ds, pvE, dsE };
        }
        return r;
      }),
    };
  }

  /* ───────────── Calcul d'un cas (part différée n, part instantanée n) ───────────── */
  function computeCase(model, nd, ni, opts) {
    const ctx = opts && opts.ctx ? opts.ctx : prepare(model);
    const Fd = nd ? model.efdiff[nd - 1] : null, Fi = ni ? model.efinst[ni - 1] : null;
    if (nd && !Fd) throw new Error('Charge différée ' + nd + ' non définie');
    if (ni && !Fi) throw new Error('Charge instantanée ' + ni + ' non définie');
    const dif = Fd ? phase(ctx, Fd, 'LT', null) : null;
    const ins = Fi ? phase(ctx, Fi, 'CT', dif ? baseFrom(dif) : null) : null;
    const R = { ctx, nd, ni, Fd, Fi, dif: dif ? pack(dif) : null, ins: ins ? pack(ins) : null };
    if (dif && ins) R.cum = cumul(R.dif, R.ins);
    return R;
  }
  function pack(ph) {
    return { Q: ph.Q, piles: phaseResult(ph), it: ph.it, converged: ph.converged, K: capStiff(ph), dur: ph.dur };
  }
  function capStiff(ph) {
    /* raideur de la semelle : Σ Tᵀ K T avec les zones de la dernière itération */
    const { ctx } = ph, Kg = Array.from({ length: 6 }, () => new Array(6).fill(0));
    ctx.piles.forEach((P, ip) => {
      const m = ctx.meshes[ip], o = ph.out[ip];
      const bx = null;
      void bx;
      const SX = planeSolve(P, m, 'X', ph.dur, o.res.X.zonesIn, o.res.X.zonesIn.map(() => 1), null);
      const SY = planeSolve(P, m, 'Y', ph.dur, o.res.Y.zonesIn, o.res.Y.zonesIn.map(() => 1), null);
      const E = ph.dur === 'CT' ? 'Ei' : 'Ev', G = ph.dur === 'CT' ? 'Gi' : 'Gv', L = +P.p.L, cot = Math.min(Math.max(+P.p.cotchg, 0), L);
      const K = Array.from({ length: 6 }, () => new Array(6).fill(0));
      K[0][0] = SX.Kc[0][0]; K[0][4] = SX.Kc[0][1]; K[4][0] = SX.Kc[1][0]; K[4][4] = SX.Kc[1][1];
      K[1][1] = SY.Kc[0][0]; K[1][3] = -SY.Kc[0][1]; K[3][1] = -SY.Kc[1][0]; K[3][3] = SY.Kc[1][1];
      K[2][2] = 1 / (cot / (P.mp1[E] * P.gp.A) + (L - cot) / (P.mp2[E] * P.gp.A));
      K[5][5] = ctx.M.opts.torsion51 ? P.mp1[G] * P.gp.J : 1 / (cot / (P.mp1[G] * P.gp.J || 1e-30) + (L - cot) / (P.mp2[G] * P.gp.J || 1e-30));
      const T = Tmat(P);
      for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) { let s = 0; for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) s += T[i][a] * K[i][j] * T[j][b]; Kg[a][b] += s; }
    });
    return Kg;
  }
  function cumul(d, i) {
    const piles = d.piles.map((pd, ip) => {
      const pi = i.piles[ip], planes = {};
      for (const pl of ['X', 'Y']) planes[pl] = pd.planes[pl].map((a, k) => {
        const b = pi.planes[pl][k];
        return { s: a.s, zIn: b.zIn, zOut: b.zOut, d: a.d + b.d, rel: a.rel + b.d, rot: a.rot + b.rot, M: a.M + b.M, V: a.V + b.V, R: a.R + b.R };
      });
      return { n: pd.n, dep: pd.dep.map((v, k) => v + pi.dep[k]), eff: pd.eff.map((v, k) => v + pi.eff[k]), planes };
    });
    return { Q: d.Q.map((v, k) => v + i.Q[k]), piles, K: i.K };
  }

  /* ───────────── Exécution d'un script (EX DIF / EX INS / SA RES) ───────────── */
  function run(model, script, opts) {
    const ctx = prepare(model);
    const files = [];
    let lastDif = null, lastIns = null, dIdx = 0, iIdx = 0, difPh = null;
    for (const s of script) {
      if (s.op === 'dif') {
        const F = model.efdiff[s.n - 1]; if (!F) throw new Error('Charge différée ' + s.n + ' non définie');
        difPh = phase(ctx, F, 'LT', null); lastDif = pack(difPh); dIdx = s.n; lastIns = null;
      } else if (s.op === 'ins') {
        const F = model.efinst[s.n - 1]; if (!F) throw new Error('Charge instantanée ' + s.n + ' non définie');
        const ph = phase(ctx, F, 'CT', difPh ? baseFrom(difPh) : null); lastIns = pack(ph); iIdx = s.n;
      } else if (s.op === 'res') {
        const R = { ctx, nd: lastDif ? dIdx : null, ni: lastIns ? iIdx : null, Fd: lastDif ? model.efdiff[dIdx - 1] : null, Fi: lastIns ? model.efinst[iIdx - 1] : null, dif: lastDif, ins: lastIns };
        if (lastDif && lastIns && difPh) R.cum = cumul(lastDif, lastIns);
        files.push({ name: s.file, R, text: resText(R, Object.assign({ file: s.file, com: s.com }, opts || {})) });
      }
    }
    return { ctx, files };
  }

  /* ───────────── Fichier de résultats au format HADÈS (.res) ───────────── */
  function E3(v) {
    /* format Fortran E10.3 : ".259E-02" */
    if (!Number.isFinite(v)) return '  NaN    ';
    if (v === 0 || abs(v) < 1e-99) return '.000E+00';
    let e = Math.floor(Math.log10(abs(v))) + 1, m = abs(v) / Math.pow(10, e);
    let d = Math.round(m * 1000);
    if (d >= 1000) { d = 100; e += 1; }
    const s = (v < 0 ? '-' : '') + '.' + String(d).padStart(3, '0') + 'E' + (e < 0 ? '-' : '+') + String(abs(e)).padStart(2, '0');
    return s;
  }
  const E5 = (v) => {
    if (!Number.isFinite(v)) return 'NaN';
    if (v === 0) return '.00000E+00';
    let e = Math.floor(Math.log10(abs(v))) + 1, d = Math.round(abs(v) / Math.pow(10, e) * 1e5);
    if (d >= 1e5) { d = 1e4; e += 1; }
    return (v < 0 ? '-' : '') + '.' + String(d).padStart(5, '0') + 'E' + (e < 0 ? '-' : '+') + String(abs(e)).padStart(2, '0');
  };
  const F2 = (v, w) => { let s = abs(v) < 0.005 ? '.00' : v.toFixed(2); if (s.startsWith('0.')) s = s.slice(1); if (s.startsWith('-0.')) s = '-' + s.slice(2); return s.padStart(w); };
  const col = (v, w = 12) => E3(v).padStart(w);
  function resText(R, o) {
    const L = [], A = (s) => L.push(s);
    const now = new Date(), dd = (x) => String(x).padStart(2, '0');
    A(`                    FICHIER DE RESULTATS : ${o.file || 'hades.res'} `); A(' ');
    A(' ** HADES V 5.5 ** BridgeAI Studios — reprogrammation du logiciel du SETRA');
    A(`    cree le ${dd(now.getDate())}/${dd(now.getMonth() + 1)}/${now.getFullYear()}  a ${dd(now.getHours())}:${dd(now.getMinutes())} `); A(' ');
    A(' #' + (o.com ? ' ' + o.com : '')); A('');
    const head = (F, lab) => {
      A(` DONNEES : fichier ${o.data || 'hades.prn'}   `); A('*****************************************************************'); A('');
      if (lab) A(lab);
    };
    const torseur = (F, lab) => {
      A(` ==> ${lab}`); A(' ');
      A(`  FX=${col(F[0], 11)}    FY=${col(F[1], 11)}    FZ=${col(F[2], 11)}`);
      A(`  MX=${col(F[3], 11)}    MY=${col(F[4], 11)}    MZ=${col(F[5], 11)}`); A(' ');
    };
    const block = (Ph, kind) => {
      A(' --DEPLACEMENT DE LA SEMELLE--                   BRIDGEAI STUDIOS'); A(' ');
      A('            DEPX        DEPY        DEPZ        ROTX        ROTY        ROTZ');
      A('            (m)         (m)         (m)         (rd)        (rd)        (rd)');
      A('      ' + Ph.Q.map((v) => col(v)).join('')); A(' ');
      if (kind !== 'DIF') {
        A(' --MATRICE DE RIGIDITE DE LA SEMELLE (Instantane)--'); A(' ');
        Ph.K.forEach((r) => A(' ' + r.map((v) => E5(v).padStart(13)).join(''))); A(' ');
      }
      A(' --DEPLACEMENTS EN TETE DES PIEUX--'); A(' ');
      A('            DEPX        DEPY        DEPZ        ROTX        ROTY        ROTZ');
      A('            (m)         (m)         (m)         (rd)        (rd)        (rd)');
      Ph.piles.forEach((p) => A(` PIEU${String(p.n).padStart(3)}` + p.dep.map((v, k) => col(v, k ? 12 : 10)).join(''))); A(' ');
      A(' --EFFORTS EN TETE DES PIEUX--'); A(' ');
      A('            FX          FY          FZ           MX          MY           MZ');
      A('           (kN)        (kN)        (kN)        (kN.m)      (kN.m)       (kN.m) ');
      Ph.piles.forEach((p) => A(` PIEU${String(p.n).padStart(3)}` + p.eff.map((v, k) => col(v, k ? 12 : 10)).join(''))); A(' ');
      Ph.piles.forEach((p) => {
        for (const pl of ['X', 'Y']) {
          A(` --PIEU N.${String(p.n).padStart(3)}--`); A(` PLAN D'ETUDE ${pl}IZ`); A(' ');
          A(pl === 'X' ? ' COTE    ZONE     X        X-G(Z)     ROTY         MY         VX        RSOL ' : ' COTE    ZONE     Y        Y-G(Z)     ROTX         MX         VY        RSOL ');
          A(' PIEU    PLAS    (m)        (m)       (rd)       (kN.m)      (kN)      (kN/m)'); A(' ');
          let dm = 0, mm = 0, vm = 0;
          p.planes[pl].forEach((r, k) => {
            const z = r.zIn === r.zOut ? `${r.zIn}  ` : `${r.zIn} ${r.zOut}`;
            A(`${F2(r.s, 6)}   ${z}  ${col(r.d, 9)}${col(r.rel, 11)}${col(r.rot, 11)}${col(r.M, 11)}${col(r.V, 11)}${col(r.R, 11)}`);
            if (abs(r.d) > abs(p.planes[pl][dm].d)) dm = k;
            if (abs(r.M) > abs(p.planes[pl][mm].M)) mm = k;
            if (abs(r.V) > abs(p.planes[pl][vm].V)) vm = k;
          });
          const P = p.planes[pl]; A(' ');
          A(` depmax =${col(abs(P[dm].d), 9)}     M.max =${col(abs(P[mm].M), 10)}     V.max =${col(abs(P[vm].V), 10)}`);
          A(`   cote =${F2(P[dm].s, 9)}      cote =${F2(P[mm].s, 10)}      cote =${F2(P[vm].s, 10)}`); A(' ');
        }
      });
      if (kind !== 'CUM') A(` NOMBRE D'ITERATIONS DE CALCUL : ${Ph.it}`);
      A(' ******************************************************************************');
      A(" --NORMES DU MOMENT ET DE L'EFFORT TRANCHANT--");
      if (kind === 'CUM') A(' PRISE EN COMPTE DU CUMUL DES EFFORTS');
      A(' ');
      Ph.piles.forEach((p) => {
        A(` PIEU N.${String(p.n).padStart(3)}`); A(' '); A(' COTE PIEU      M             V ');
        p.planes.X.forEach((r, k) => { const y = p.planes.Y[k]; A(`${F2(r.s, 6)}   ${col(Math.hypot(r.M, y.M), 11)}   ${col(Math.hypot(r.V, y.V), 11)}`); });
        A(' ');
      });
    };
    if (R.dif) { head(); torseur(R.Fd, `CHARGE DIFFEREE N. ${R.nd}`); block(R.dif, 'DIF'); }
    if (R.ins) { head(); torseur(R.Fi, `CHARGE INSTANTANEE N. ${R.ni}`); block(R.ins, 'INS'); }
    if (R.cum) {
      head(); A('  ==> CUMUL DES CHARGES INSTANTANEE ET DIFFEREE'); A(' ');
      torseur(R.Fi, `CHARGE INSTANTANEE N. ${R.ni}`); torseur(R.Fd, `CHARGE DIFFEREE N. ${R.nd}`);
      block(R.cum, 'CUM');
    }
    return L.join('\n') + '\n';
  }

  /* ───────────── Lecture d'un fichier de résultats HADÈS (.res) — contrôle et comparaison ───────────── */
  function parseRes(text) {
    const lines = String(text).replace(/\r/g, '').split('\n');
    const nums = (s) => (s.match(/[-+]?(\d+\.\d*|\.\d+|\d+)(E[-+]?\d+)?/gi) || []).map(Number);
    const blocks = []; let cur = null, mode = null, plane = null, pile = null;
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (/==> CUMUL/.test(l)) { cur = { kind: 'CUM', piles: {} }; blocks.push(cur); mode = null; continue; }
      let m;
      if ((m = /==> CHARGE (DIFFEREE|INSTANTANEE) N\.\s*(\d+)/.exec(l))) {
        if (cur && cur.kind === 'CUM' && !cur.Q) continue;
        cur = { kind: m[1][0] === 'D' ? 'DIF' : 'INS', n: +m[2], piles: {} }; blocks.push(cur); mode = null; continue;
      }
      if (!cur) continue;
      const nextRows = (k, cnt) => { const r = []; for (let j = i + 1; j < lines.length && r.length < cnt; j++) { const v = nums(lines[j]); if (v.length >= k && !/[A-DF-Z]{2}/i.test(lines[j].replace(/E[-+]\d+/gi, ''))) r.push(v); } return r; };
      if (/--DEPLACEMENT DE LA SEMELLE--/.test(l)) { cur.Q = nextRows(6, 1)[0]; continue; }
      if (/--MATRICE DE RIGIDITE/.test(l)) { cur.K = nextRows(6, 6); continue; }
      if (/--DEPLACEMENTS EN TETE/.test(l)) { mode = 'dep'; continue; }
      if (/--EFFORTS EN TETE/.test(l)) { mode = 'eff'; continue; }
      if ((m = /--PIEU N\.\s*(\d+)--/.exec(l))) { pile = +m[1]; plane = /XIZ/.test(lines[i + 1]) ? 'X' : 'Y'; mode = 'prof'; continue; }
      if (/--LOIS DE REACTION/.test(l)) { mode = null; continue; }
      if (/NORMES DU MOMENT|NOMBRE D'ITERATIONS/.test(l)) { if ((m = /ITERATIONS DE CALCUL : (\d+)/.exec(l))) cur.it = +m[1]; mode = null; continue; }
      if (mode === 'dep' || mode === 'eff') {
        if ((m = /^\s*PIEU\s+(\d+)\s+(.*)$/.exec(l))) { const p = (cur.piles[m[1]] = cur.piles[m[1]] || { planes: {} }); p[mode] = nums(m[2]); }
        continue;
      }
      if (mode === 'prof') {
        if (/depmax/.test(l)) { mode = null; continue; }
        const v = nums(l);
        if (v.length >= 7 && !/[A-DF-Z]/i.test(l.replace(/E[-+]\d+/gi, ''))) {
          const p = (cur.piles[pile] = cur.piles[pile] || { planes: {} });
          const P = (p.planes[plane] = p.planes[plane] || []);
          const rest = v.slice(v.length - 6), zs = v.slice(1, v.length - 6);
          P.push({ s: v[0], zIn: zs[0], zOut: zs[1] || zs[0], d: rest[0], rel: rest[1], rot: rest[2], M: rest[3], V: rest[4], R: rest[5] });
        }
      }
    }
    return blocks;
  }

  /* ───────────── Combinaisons (part différée + part instantanée) ───────────── */
  /* combos : [{nom, cat, d:[FX..MZ], i:[FX..MZ]}] → charges EFDIFF / EFINST et script « ex dif n / ex ins n / sa res » */
  function applyCombos(M, combos) {
    M.efdiff = combos.map((c) => c.d.map(Number)); M.efinst = combos.map((c) => c.i.map(Number));
    const script = [];
    combos.forEach((c, k) => { script.push({ op: 'dif', n: k + 1 }, { op: 'ins', n: k + 1 }, { op: 'res', file: (c.nom || 'cas' + (k + 1)).replace(/[^\w.-]+/g, '_') + '.res' }); });
    return script;
  }
  /* script d'un fichier de commandes → combinaisons (une par « sa res ») */
  function combosFromScript(M, script) {
    const out = []; let d = null, i = null;
    for (const s of script) {
      if (s.op === 'dif') { d = s.n; i = null; } else if (s.op === 'ins') i = s.n;
      else if (s.op === 'res') {
        const nom = String(s.file || 'cas').replace(/\.res$/i, '');
        out.push({ nom, cat: catOf(nom), d: (d ? M.efdiff[d - 1] : null) || [0, 0, 0, 0, 0, 0], i: (i ? M.efinst[i - 1] : null) || [0, 0, 0, 0, 0, 0] });
      }
    }
    if (!out.length) {
      const n = Math.max(M.efdiff.length, M.efinst.length);
      for (let k = 0; k < n; k++) out.push({ nom: 'cas' + (k + 1), cat: 'ELU', d: M.efdiff[k] || [0, 0, 0, 0, 0, 0], i: M.efinst[k] || [0, 0, 0, 0, 0, 0] });
    }
    return out;
  }
  function catOf(nom) {
    const n = String(nom).toLowerCase();
    if (/^s[ltv]|sis|acc|ela/.test(n)) return 'ELA';
    if (/qp|quasi/.test(n)) return 'QP';
    if (/rar|els/.test(n)) return 'RARE';
    return 'ELU';
  }
  /* calcul de toutes les combinaisons ; chacune : différé puis instantané à partir de l'état différé, puis cumul */
  function runCombos(M, combos) {
    const ctx = prepare(M), Mx = JSON.parse(JSON.stringify(M));
    applyCombos(Mx, combos);
    ctx.M = Mx;
    return combos.map((c, k) => {
      const R = computeCase(Mx, k + 1, k + 1, { ctx });
      R.nom = c.nom; R.cat = c.cat; R.sum = summary(R);
      return R;
    });
  }
  /* synthèse par pieu (cumul) : efforts en tête, maxima le long du fût, déplacements en tête */
  function summary(R) {
    const Ph = R.cum || R.ins || R.dif;
    return Ph.piles.map((p) => {
      const X = p.planes.X, Y = p.planes.Y;
      let Mm = 0, zM = 0, Vm = 0, zV = 0, MxF = 0, MyF = 0, Nz = 0;
      X.forEach((r, k) => {
        const m = Math.hypot(r.M, Y[k].M), v = Math.hypot(r.V, Y[k].V);
        if (m > Mm) { Mm = m; zM = r.s; } if (v > Vm) { Vm = v; zV = r.s; }
        MyF = Math.max(MyF, abs(r.M)); MxF = Math.max(MxF, abs(Y[k].M));
      });
      void Nz;
      return { n: p.n, N: p.eff[2], Tx: p.eff[0], Ty: p.eff[1], Mx: p.eff[3], My: p.eff[4], Mz: p.eff[5], Dx: p.dep[0], Dy: p.dep[1], Dz: p.dep[2],
        Mmax: Mm, zM, Vmax: Vm, zV, MxF, MyF, plast: X.concat(Y).filter((r) => r.zOut === 3).length };
    });
  }

  const api = { HP, LIMITES, parse, toCommands, newModel, newPile, prepare, computeCase, run, runCombos, applyCombos, combosFromScript, catOf, summary, resText, parseRes, geoProps, matProps, kfPressio, gFun, lawFor, phi, zoneOf, frame, sections, E3 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else { root.BA = root.BA || {}; root.BA.hades = api; }
})(typeof window !== 'undefined' ? window : globalThis);
