/* BridgeAI Studios — Planche de ferraillage d'un pieu, au format des plans KLE (ADFER).
 * Reprend la présentation des plans KLE de pieux (Lahdar, Pieux C2 19 m, Tensift) :
 *   - COUPE-ÉLÉVATION (1/25) : semelle partielle, barres en double trait, cerces en points (pleins / vides
 *     selon la zone), cerces de montage et ligne de répartition, écarteurs, cotes rouges « CERCES n »,
 *     repères en bulle avec flèche et « n HAd », marques de coupe ;
 *   - COUPES à 1/10 (dans la semelle, zone haute, partie courante), détails TUBES D'AUSCULTATION SONIQUE
 *     et ARMATURES DE LEVAGE ;
 *   - NOMENCLATURE GÉNÉRALE DES ACIERS et RÉCAPITULATIF DES ACIERS (tableaux ADFER) ;
 *   - cartouche A4 et NOTA des plans du Composer, hauteurs d'écriture NF EN ISO 3098-0 selon le format,
 *     format choisi automatiquement (modifiable), impression à la taille du format.
 * Tout est produit en primitives « papier » (mm, y vers le bas), rendues en SVG et en DXF R12 (mètres).
 */
(function (root) {
  'use strict';
  const PZ = (typeof module === 'object' && module.exports) ? require('./pieux.js') : root.PIEUX;
  const fr = PZ.fr;
  const f3 = (x) => (Math.round(x * 1000) / 1000).toFixed(3);

  const FORMATS = { A2: [594, 420], A1: [841, 594], A0: [1189, 841] };
  const FORDER = ['A2', 'A1', 'A0'];
  const ISO3098 = { A0: [3.5, 5, 7], A1: [2.5, 3.5, 5], A2: [2.5, 3.5, 5] };
  const CAP = 0.716, MARG = { l: 20, r: 10, t: 10, b: 10 }, CART = [210, 297];

  /* Calques (nom, couleur AutoCAD) — noms des plans KLE ; jamais de jaune */
  const ACI_HA = { 6: 1, 8: 30, 10: 3, 12: 4, 14: 22, 16: 6, 20: 7, 25: 8, 32: 9, 40: 5 };
  const LAYERS = [['KLE-Ligne_Vue', 7], ['KLE-Cotation', 1], ['KLE-Texte', 7], ['KLE-Ligne-axe', 6], ['ADFER-REPERAGE', 7], ['ADFER-FAUX_REPERES', 1],
    ['ADFER-COT_ACIERS', 8], ['ADFER-NOMENC', 7], ['A-Cot', 1], ['A-Rep-Section', 6], ['KLE-Cartouche', 7], ['KLE-Cadre', 7]]
    .concat([6, 8, 10, 12, 14, 16, 20, 25, 32, 40].map((d) => ['ADFER-ACIERS__HA' + d, ACI_HA[d]])).concat([6, 8, 10, 12, 14, 16, 20, 25, 30, 32, 40].map((d) => ['ADFER-ACIERS__DX' + d, { 6: 1, 8: 11, 10: 12, 12: 12, 14: 13, 16: 13, 20: 14, 25: 14, 30: 15, 32: 15, 40: 16 }[d]]));
  const LCOL = { 'KLE-Cotation': '#d22b2b', 'ADFER-FAUX_REPERES': '#d22b2b', 'A-Cot': '#d22b2b', 'A-Rep-Section': '#a656a6', 'KLE-Ligne-axe': '#a656a6' };
  const ACI_RGB = { 1: '#e00000', 3: '#00a000', 4: '#00a8a8', 5: '#0000e0', 6: '#e000e0', 7: '#14171f', 8: '#808080', 9: '#a8a8a8', 11: '#e06a6a', 12: '#a50000', 13: '#a55252', 14: '#7f0000', 15: '#7f3f3f', 16: '#4c0000', 22: '#a52900', 30: '#e07000' };
  const LAYC = {}; let LAYERS_READY = false;
  const layCol = (ly) => { if (!LAYERS_READY) { LAYERS.forEach(([n, c]) => { LAYC[n] = ACI_RGB[c] || '#14171f'; }); LAYERS_READY = true; } return LAYC[ly] || '#14171f'; };
  const barCol = null, montCol = null;

  /* ───────── Primitives papier ───────── */
  function Pen() {
    const P = [];
    const o = {
      P,
      line(pts, ly, w, opt) { P.push(Object.assign({ t: 'pl', pts, ly, w: w || 0.18 }, opt || {})); return o; },
      circ(c, r, ly, w, opt) { P.push(Object.assign({ t: 'c', c, r, ly, w: w || 0.18 }, opt || {})); return o; },
      disc(c, r, ly, col) { P.push({ t: 'd', c, r, ly, col }); return o; },
      tri(pts, ly, col) { P.push({ t: 'tri', pts, ly, col }); return o; },
      text(p, h, s, ly, opt) { P.push(Object.assign({ t: 'tx', p, h, s: String(s), ly }, opt || {})); return o; },
      img(x, y, w, h, href) { P.push({ t: 'img', x, y, w, h, href }); return o; },
    };
    return o;
  }

  /* Hauteurs d'écriture (hauteur des majuscules, mm) */
  let TX = { N: 2.5, T: 3.5, H: 5 };

  /* ───────── Outils de dessin dans une vue (m → mm) ───────── */
  function Vue(pen, k, ox, oy) {
    const X = (p) => [ox + p[0] * k, oy - p[1] * k];
    const V = {
      k, X,
      line(pts, ly, w, opt) { pen.line(pts.map(X), ly, w, opt); return V; },
      circ(c, r, ly, w, opt) { pen.circ(X(c), r * k, ly, w, opt); return V; },
      disc(c, r, ly, col) { pen.disc(X(c), r, ly, col); return V; },   // r en mm
      text(p, h, s, ly, opt) { pen.text(X(p), h, s, ly, opt); return V; },
      /* barre en double trait (épaisseur réelle, 0,6 mm au minimum) */
      bar(pts, d0, ly, col, closed) {
        const d = +String(d0).replace(/\D/g, ''); ly = ly || 'ADFER-ACIERS__' + (typeof d0 === 'string' ? d0 : 'HA' + d0);
        pen.P.push({ t: 'bw', pts: pts.map(X), w: Math.max(d / 1000 * k, 0.35), ly, col: col || layCol(ly), closed: !!closed });   // un acier = un seul élément
        return V;
      },
      dot(p, d0, full, ly) { const d = +String(d0).replace(/\D/g, ''); ly = ly || 'ADFER-ACIERS__' + (typeof d0 === 'string' ? d0 : 'HA' + d0); const r = Math.max(d / 2000 * k, 0.3), q = X(p); if (full) pen.disc(q, r, ly, layCol(ly)); else pen.circ(q, r, ly, 0.15, { col: layCol(ly) }); return V; },
      /* cote KLE : ligne rouge, petites flèches, texte noir parallèle à la ligne */
      dim(a, b, off, txt, side) {
        const A = X(a), B = X(b), dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy) || 1, u = [dx / l, dy / l], n = [-u[1], u[0]];
        const o = off, A2 = [A[0] + n[0] * o, A[1] + n[1] * o], B2 = [B[0] + n[0] * o, B[1] + n[1] * o], s = Math.sign(o) || 1;
        pen.line([A2, B2], 'KLE-Cotation', 0.18);
        pen.line([[A[0] + n[0] * s * 1, A[1] + n[1] * s * 1], [A2[0] + n[0] * s * 1.5, A2[1] + n[1] * s * 1.5]], 'KLE-Cotation', 0.13);
        pen.line([[B[0] + n[0] * s * 1, B[1] + n[1] * s * 1], [B2[0] + n[0] * s * 1.5, B2[1] + n[1] * s * 1.5]], 'KLE-Cotation', 0.13);
        const ah = Math.min(1.6, l / 4), aw = ah * 0.3;
        [[A2, 1], [B2, -1]].forEach(([P, sg]) => pen.tri([P, [P[0] + u[0] * ah * sg + n[0] * aw, P[1] + u[1] * ah * sg + n[1] * aw], [P[0] + u[0] * ah * sg - n[0] * aw, P[1] + u[1] * ah * sg - n[1] * aw]], 'KLE-Cotation', '#d22b2b'));
        let ang = Math.atan2(-dy, dx) * 180 / Math.PI; let tn = [n[0], n[1]];
        if (ang > 90.01 || ang < -89.99) { ang += 180; }
        // texte du côté extérieur de la ligne de cote (au-dessus pour une cote horizontale, à gauche pour une verticale)
        const up = (Math.abs(dy) < 1e-6) ? [0, -1] : (dx === 0 ? [-1, 0] : [tn[0], tn[1]]);
        const T = [(A2[0] + B2[0]) / 2 + up[0] * 0.9, (A2[1] + B2[1]) / 2 + up[1] * 0.9];
        pen.text(T, TX.N * 0.9, txt, 'KLE-Cotation', { a: 'middle', rot: ang, col: '#14171f', base: 'bottom' });
        return V;
      },
      /* repère : bulle (numéro), ligne de rappel horizontale terminée par une flèche, texte « n HAd » au-dessus */
      rep(anchor, xb, yb, num, txt, faux) {
        const P = X(anchor), C = [ox + xb * k, oy - yb * k], rb = TX.T * 1.05, dir = Math.sign(P[0] - C[0]) || 1;
        const E = [C[0] + dir * rb, C[1]];
        pen.circ(C, rb, 'ADFER-REPERAGE', 0.25);
        pen.text([C[0], C[1] + TX.T * 0.5], TX.T * 0.95, num, faux ? 'ADFER-FAUX_REPERES' : 'ADFER-REPERAGE', { a: 'middle', col: faux ? '#d22b2b' : '#14171f' });
        const T = [P[0] - dir * 0.15, C[1]];
        pen.line([E, [T[0], C[1]]].concat(Math.abs(P[1] - C[1]) > 0.3 ? [P] : []), 'ADFER-REPERAGE', 0.18);
        const ah = 2.2, aw = 0.55, Q = Math.abs(P[1] - C[1]) > 0.3 ? P : [P[0], C[1]], v = Math.abs(P[1] - C[1]) > 0.3 ? [P[0] - T[0], P[1] - C[1]] : [dir, 0], lv = Math.hypot(v[0], v[1]) || 1, uu = [v[0] / lv, v[1] / lv];
        pen.tri([Q, [Q[0] - uu[0] * ah - uu[1] * aw, Q[1] - uu[1] * ah + uu[0] * aw], [Q[0] - uu[0] * ah + uu[1] * aw, Q[1] - uu[1] * ah - uu[0] * aw]], 'ADFER-REPERAGE', '#14171f');
        if (txt) pen.text([E[0] + dir * 1.2, C[1] - 0.8], TX.N, txt, 'ADFER-REPERAGE', { a: dir > 0 ? 'start' : 'end' });
        return V;
      },
      /* marque de coupe : lettre, triangle plein et double trait */
      cut(p, letter) {
        const Q = X(p), w = TX.T * 1.6, h = TX.T * 0.7;
        pen.text([Q[0], Q[1] - h - 0.8], TX.T, letter, 'A-Rep-Section', { a: 'middle', col: '#14171f' });
        pen.tri([[Q[0] - w * 0.3, Q[1] - h], [Q[0] + w * 0.3, Q[1] - h], [Q[0], Q[1]]], 'A-Rep-Section', '#a656a6');
        pen.line([[Q[0] - w / 2, Q[1] + 0.3], [Q[0] + w / 2, Q[1] + 0.3]], 'A-Rep-Section', 0.35, { col: '#a656a6' });
        pen.line([[Q[0] - w / 2, Q[1] + 1.1], [Q[0] + w / 2, Q[1] + 1.1]], 'A-Rep-Section', 0.35, { col: '#a656a6' });
        return V;
      },
    };
    return V;
  }
  /* titre de vue « COUPE-ELEVATION » + « ECH : 1/25 » */
  function titre(pen, cx, y, t, ech) {
    pen.text([cx, y], TX.T, t, 'KLE-Texte', { a: 'middle' });
    pen.text([cx, y + TX.N * 1.9], TX.N * 0.85, 'ECH : 1/' + ech, 'KLE-Texte', { a: 'middle' });
  }

  /* ───────── COUPE-ÉLÉVATION ───────── */
  /* Emprise (m) : x de −xl à xr autour de l'axe, y de ytop à ybot */
  function elevExt(r, k) {
    const W = r.R + Math.max(0.75, r.D * 0.75), m = 1 / k;
    const R = r.R, cl = Math.max(R + Math.max(0.30, (W - R) * 0.55) + 30 * m, W + 4 * m);
    return { xl: cl + TX.T * 1.05 * m + 18 * m, xr: W + 36 * m, ytop: 0.25 + 4 * m, ybot: -(r.ep + r.L) - 10 * m };
  }
  function elevation(pen, r, k, ox, oy) {
    const V = Vue(pen, k, ox, oy), R = r.R, ep = r.ep, sP = r.ep + r.L, Y = (s) => -s, m = 1 / k;
    const W = R + Math.max(0.75, r.D * 0.75), rb = TX.T * 1.05 * m;
    // semelle (partielle) : dessus, arase, bords interrompus
    V.line([[-W, 0], [W, 0]], 'KLE-Ligne_Vue', 0.35).line([[-W, Y(ep)], [-R, Y(ep)]], 'KLE-Ligne_Vue', 0.35).line([[R, Y(ep)], [W, Y(ep)]], 'KLE-Ligne_Vue', 0.35);
    [-W, W].forEach((x) => V.line([[x, 0.15], [x, Y(ep) - 0.15]], 'KLE-Ligne_Vue', 0.18, { dash: '6 3' }));
    // fût du pieu, angles inférieurs arrondis
    const rc = Math.min(0.15, R * 0.25), arc = (cx, cy, a0, a1) => { const o = []; for (let i = 0; i <= 8; i++) { const t = a0 + (a1 - a0) * i / 8; o.push([cx + rc * Math.cos(t), cy + rc * Math.sin(t)]); } return o; };
    V.line([[-R, Y(ep)], [-R, Y(sP) + rc]].concat(arc(-R + rc, Y(sP) + rc, Math.PI, 1.5 * Math.PI), arc(R - rc, Y(sP) + rc, 1.5 * Math.PI, 2 * Math.PI), [[R, Y(ep)]]), 'KLE-Ligne_Vue', 0.35);
    // barres verticales : une par face (A à droite, B à gauche en cas d'alternance), tronçons et recouvrements
    const xv = r.rv, dv = r.fv / 1000, cr = 0.04, lc = 0.15;
    const drawSide = (tr, sg) => tr.forEach((t, j) => {
      const s0 = r.xTop + t.a, s1 = s0 + t.l, x = sg * (xv - (j % 2 ? dv * 1.15 : 0)), pts = [];
      if (j === 0) pts.push([x - sg * cr * 2, Y(s0)], [x, Y(s0 + lc * 1.4)]); else pts.push([x, Y(s0)]);
      if (j === tr.length - 1) pts.push([x, Y(s1 - lc)], [x - sg * cr, Y(s1)]); else pts.push([x, Y(s1)]);
      V.bar(pts, r.tv + r.fv);
    });
    drawSide(r.tronA, 1); drawSide(r.tronB || r.tronA, -1);
    // cerces vues en coupe : points pleins (semelle, zone haute, zone basse) ou vides (partie courante)
    const xc = r.rcOf(Math.max(...r.zones.map((z) => z.phi)));
    r.zones.forEach((z) => { const xz = r.rcOf(z.phi); z.xs.forEach((s) => [-1, 1].forEach((sg) => V.dot([sg * xz, Y(s)], z.ty + z.phi, false))); });
    // cerces de montage (double trait) et ligne de répartition
    r.xm.forEach((s) => V.bar([[-r.rm, Y(s)], [r.rm, Y(s)]], r.repM.ty + r.repM.phi));
    if (r.xm.length > 1) {
      const a = V.X([0, Y(r.xm[0])]), b = V.X([0, Y(r.xm[r.xm.length - 1])]);
      pen.line([a, b], 'ADFER-COT_ACIERS', 0.13, { col: '#6b707a' });
      [[a, 1], [b, -1]].forEach(([P, sg]) => pen.tri([P, [P[0] - 0.5, P[1] + sg * 1.8], [P[0] + 0.5, P[1] + sg * 1.8]], 'ADFER-COT_ACIERS', '#6b707a'));
    }
    // écarteurs (de part et d'autre, à chaque niveau)
    const de = r.repE ? r.repE.phi : 20, ex = xv + dv / 2 + de / 2000;
    (r.xe || []).forEach((s) => [-1, 1].forEach((sg) => {
      const y = Y(s), b = 0.06;
      V.bar([[sg * ex, y + 0.20], [sg * ex, y + 0.12], [sg * (ex + b), y + 0.06], [sg * (ex + b), y - 0.06], [sg * ex, y - 0.12], [sg * ex, y - 0.20]], (r.repE ? r.repE.ty : 'HA') + de);
    }));
    // cotes à gauche : zones de cerces (près du pieu) puis semelle + longueur (à l'extérieur)
    const xz = -R - Math.max(0.30, (W - R) * 0.55), colL0 = Math.min(xz - 30 * m, -W - 4 * m), xt = colL0 - TX.T * 1.05 * m - 10 * m;
    r.zones.forEach((z) => {
      const a = z.id === 'semelle' ? z.xs[0] : z.a, b = z.id === 'semelle' ? z.xs[z.xs.length - 1] : z.b, rp = r.repZ[z.id];
      V.dim([-xc, Y(a)], [-xc, Y(b)], (-xc - xz) * k, 'CERCES ' + rp.rep);
    });
    V.dim([-W, 0], [-W, Y(ep)], (-W - xt) * k, fr(ep));
    V.dim([-R, Y(ep)], [-R, Y(sP)], (-R - xt) * k, fr(r.L));
    // cotes à droite : attentes dans la semelle ; en bas : diamètre
    V.dim([xv, Y(ep)], [xv, Y(r.xTop)], (W + 8 * m - xv) * k, fr(ep - r.xTop));
    V.dim([-R, Y(sP)], [R, Y(sP)], 7, 'Ø ' + fr(r.D));
    // marques de coupe
    const sect = [];
    if (r.zones.some((z) => z.id === 'semelle')) sect.push(['A', ep * 0.45]);
    const zh = r.zones.find((z) => z.id === 'haute'), zc = r.zones.find((z) => z.id === 'courante');
    if (zh) sect.push([String.fromCharCode(65 + sect.length), (zh.a + zh.b) / 2]);
    if (zc) sect.push([String.fromCharCode(65 + sect.length), zc.a + (zc.b - zc.a) * 0.35]);
    sect.forEach(([l, s]) => [-1, 1].forEach((sg) => V.cut([sg * (R + Math.min(0.22, (W - R) * 0.3) + 3 * m), Y(s) - 0.02], l)));
    r.sections = sect;
    // repères
    const colL = colL0, colR = W + 12 * m, used = { L: [], R: [] };
    const place = (side, y) => { const L = used[side]; let yy = y; for (let i = 0; i < 40 && L.some((v) => Math.abs(v - yy) < rb * 2.6); i++) yy -= rb * 1.3; L.push(yy); return yy; };
    const lab = (b) => b.nb + ' ' + b.ty + b.phi;
    r.tronA.forEach((t) => { const y = Y(r.xTop + t.a + t.l * 0.45); V.rep([xv, y], colR, place('R', y), t.v.b.rep, lab(t.v.b)); });
    (r.tronB || r.tronA).forEach((t) => { const y = Y(r.xTop + t.a + t.l * 0.45); V.rep([-xv, y], colL, place('L', y), t.v.b.rep, lab(t.v.b)); });
    r.zones.forEach((z) => { const b = r.repZ[z.id], s = z.xs[Math.floor(z.xs.length / 2)], y = Y(s); V.rep([-(r.rcOf(z.phi) + z.phi / 2000), y], colL, place('L', y), b.rep, lab(b)); });
    if (r.xm.length) { const y = Y(r.xm[Math.min(1, r.xm.length - 1)] + 0.6); V.rep([0, y], colR, place('R', y), r.repM.rep, lab(r.repM)); V.circ([0, y], 0.6 * m, 'ADFER-REPERAGE', 0.18); }
    if (r.repE && r.xe.length) { const y = Y(r.xe[0]); V.rep([-(ex + 0.06), y], colL, place('L', y), r.repE.rep, r.repE.parElt + ' ' + r.repE.ty + r.repE.phi); }
    return V;
  }

  /* ───────── Barre verticale seule (même échelle que l'élévation) ───────── */
  const barW = (r) => (r.tronB ? 2 : 1) * 46;
  function barreSeule(pen, r, k, ox, oy) {
    const V = Vue(pen, k, ox, oy), Y = (s) => -s, m = 1 / k, dv = r.fv / 1000, cr = 0.04, lc = 0.15;
    const cols = r.tronB ? [r.tronA, r.tronB] : [r.tronA];
    cols.forEach((tr, ci) => {
      const x0 = ci * 46 * m;
      tr.forEach((t, j) => {
        const s0 = r.xTop + t.a, s1 = s0 + t.l, x = x0 + (j % 2 ? dv * 1.6 : 0), pts = [];
        if (j === 0) pts.push([x + cr * 2, Y(s0)], [x, Y(s0 + lc * 1.4)]); else pts.push([x, Y(s0)]);
        if (j === tr.length - 1) pts.push([x, Y(s1 - lc)], [x - cr, Y(s1)]); else pts.push([x, Y(s1)]);
        V.bar(pts, r.tv + r.fv);
        V.dim([x, Y(s0)], [x, Y(s1)], -(8 + (j % 2) * 7), fr(t.l));
        V.rep([x, Y(s0 + t.l * 0.5)], x0 - 14 * m, Y(s0 + t.l * 0.5), t.v.b.rep, '');
        if (j > 0) V.text([x0 + 3 * m, Y(s0 + r.lr / 2) - 1 * m], TX.N * 0.8, 'l0=' + fr(r.lr), 'KLE-Cotation', { col: '#14171f' });
      });
      if (r.tronB) V.text([x0, 1.2 * TX.T * m + 0.1], TX.N, ci ? 'Barres B' : 'Barres A', 'KLE-Texte', { a: 'middle' });
    });
    return V;
  }

  /* Fermeture d'une cerce (comme les coupes KLE) : épingles symétriques par rapport à l'axe horizontal ; l'arc de l'épingle
     (rayon ≈ 0,22 R) est tangent intérieurement à l'anneau, puis la branche redescend vers l'axe en laissant un jeu. */
  function crochetPts(rr, side, top) {
    const a = (side > 0 ? 40 : 140) * Math.PI / 180, rb = 0.22 * rr, C = [(rr - rb) * Math.cos(a), (rr - rb) * Math.sin(a)], pts = [];
    const a1 = side > 0 ? Math.PI * 190 / 180 : -Math.PI * 10 / 180, n = 18;
    for (let i = 0; i <= n; i++) { const t = a + (a1 - a) * i / n; pts.push([C[0] + rb * Math.cos(t), C[1] + rb * Math.sin(t)]); }
    const E = pts[pts.length - 1]; pts.push([E[0] + side * 0.12 * rb, 0.07 * rr]);
    return top ? pts : pts.map((q) => [q[0], -q[1]]);
  }
  /* Cerce complète d'un seul tenant : épingle haute, anneau (un tour + recouvrement), épingle basse */
  function cercePts(rr) {
    const h1 = crochetPts(rr, 1, true).reverse(), h2 = crochetPts(rr, 1, false), ring = [];
    const a0 = 40, a1 = 40 - 360 - 80;
    for (let i = 1; i < 120; i++) { const t = (a0 + (a1 - a0) * i / 120) * Math.PI / 180; ring.push([rr * Math.cos(t), rr * Math.sin(t)]); }
    return h1.concat(ring, h2);
  }
  const ringPts = (rr) => Array.from({ length: 96 }, (_, i) => [rr * Math.cos(2 * Math.PI * i / 96), rr * Math.sin(2 * Math.PI * i / 96)]);

  /* ───────── Coupes transversales (1/10) ───────── */
  function coupeSize(r, k2) { const R = r.R * k2; return [2 * R + 64, 2 * R + 26]; }
  function coupe(pen, r, k2, cx, cy, z, opts) {
    const V = Vue(pen, k2, cx, cy), R = r.R, m = 1 / k2, fz = z ? z.phi : 12, rcz = r.rcOf(fz);
    V.circ([0, 0], R, 'KLE-Ligne_Vue', 0.35);
    const lyz = 'ADFER-ACIERS__' + (z ? z.ty : 'HA') + fz;
    V.bar(cercePts(rcz), (z ? z.ty : 'HA') + fz);
    if (r.tronB) { V.text([0, 0.3 * TX.N / k2 * 1.6], TX.N, (r.np * r.k) + ' barres filantes', 'KLE-Texte', { a: 'middle' }); V.text([0, -1.1 * TX.N / k2 * 1.6], TX.N, r.pos.filter((p) => p.grp === 'A').length * r.k + ' (A) alternés avec ' + r.pos.filter((p) => p.grp === 'B').length * r.k + ' (B)', 'KLE-Texte', { a: 'middle' }); }
    const fv = r.fv / 1000;
    r.pos.forEach((p) => {
      const tx = -Math.sin(p.th), ty = Math.cos(p.th), cx0 = r.rv * Math.cos(p.th), cy0 = r.rv * Math.sin(p.th);
      let pts = [[cx0, cy0]];
      if (r.k === 2) pts = [[cx0 + tx * fv / 2, cy0 + ty * fv / 2], [cx0 - tx * fv / 2, cy0 - ty * fv / 2]];
      if (r.k === 3) pts = [[cx0 + tx * fv / 2, cy0 + ty * fv / 2], [cx0 - tx * fv / 2, cy0 - ty * fv / 2], [cx0 - Math.cos(p.th) * fv * 0.87, cy0 - Math.sin(p.th) * fv * 0.87]];
      pts.forEach((q) => V.circ(q, Math.max(r.fv / 2000, 0.3 / k2), 'ADFER-ACIERS__' + r.tv + r.fv, 0.18, { col: layCol('ADFER-ACIERS__' + r.tv + r.fv) }));
      // faux repère de la barre (petit numéro rouge vers l'intérieur)
      const rr = r.rv - 3.2 * m, lbl = String(r.repV[0].rep);
      if (!r.tronB) V.text([rr * Math.cos(p.th), rr * Math.sin(p.th) - TX.N * 0.3 * m], TX.N * 0.7, lbl, 'ADFER-FAUX_REPERES', { a: 'middle', col: '#d22b2b' });
    });
    // diamètre : trait rouge en biais
    const a = -0.32, L0 = R + 9 * m, P1 = [-L0 * Math.cos(a), -L0 * Math.sin(a)], P2 = [L0 * Math.cos(a), L0 * Math.sin(a)];
    V.line([P1, P2], 'KLE-Cotation', 0.18);
    V.text([P1[0] + 1.5 * m, P1[1] + 1.5 * m], TX.N, 'Ø' + fr(r.D), 'KLE-Cotation', { a: 'start', rot: a * 180 / Math.PI, col: '#14171f' });
    // repères : cerces à gauche, verticales à droite
    if (z) V.rep([-rcz, 0], -R - 26 * m, 0, r.repZ[z.id].rep, r.repZ[z.id].nb + ' ' + z.ty + z.phi);
    const bA = r.tronB ? r.tronA[0].v.b : r.repV[0];
    V.rep([r.rv, -0.001], R + 26 * m, 0, opts && opts.repR ? opts.repR.rep : bA.rep, opts && opts.repR ? opts.repR.txt : (r.np * r.k) + ' ' + r.tv + r.fv);
    return V;
  }
  function tubesDetail(pen, r, k2, cx, cy) {
    const V = Vue(pen, k2, cx, cy), R = r.R, m = 1 / k2, zz = (r.zones.find((z) => z.id === 'courante') || r.zones[0] || { phi: 12, ty: 'HA' }), fz = zz.phi, rcz = r.rcOf(fz), lyz = 'ADFER-ACIERS__' + (zz.ty || 'HA') + fz;
    V.circ([0, 0], R, 'KLE-Ligne_Vue', 0.35);
    V.bar(cercePts(rcz), (zz.ty || 'HA') + fz);
    r.pos.forEach((p) => V.circ([r.rv * Math.cos(p.th), r.rv * Math.sin(p.th)], Math.max(r.fv / 2000, 0.3 / k2), 'ADFER-ACIERS__' + r.tv + r.fv, 0.18, { col: layCol('ADFER-ACIERS__' + r.tv + r.fv) }));
    const fm = +r.E.cerces_montage.phi / 1000;
    V.bar(ringPts(r.rm), r.repM.ty + r.repM.phi, null, null, true);
    // tubes, rayons et angles
    const n = r.tubes.length;
    V.circ([0, 0], 0.12 * R, 'A-Cot', 0.13, { col: '#d22b2b' });
    r.tubes.forEach((t, i) => {
      V.line([[0, 0], t.c], 'KLE-Ligne_Vue', 0.1, { col: '#a9adb5' });
      V.circ(t.c, t.d / 2000, 'KLE-Ligne_Vue', 0.3).circ(t.c, t.d / 2000 * 0.82, 'KLE-Ligne_Vue', 0.13);
      if (n > 1) { const am = t.th + Math.PI / n, ra = 0.26 * R; V.text([ra * Math.cos(am), ra * Math.sin(am) - TX.N * 0.35 * m], TX.N, Math.round(360 / n) + '°', 'KLE-Texte', { a: 'middle' }); }
    });
    // légendes rouges (A-Cot) : une par diamètre de tube, et cerce de montage
    const byD = {}; r.tubes.forEach((t) => { (byD[t.d] = byD[t.d] || []).push(t); });
    Object.keys(byD).forEach((d, j) => {
      const ts = byD[d], yl = R + (7 + j * 7) * m, xl = R * 0.15, txt = (ts.length > 1 ? ts.length + ' TUBES' : 'TUBE') + " D'AUSCULTATION Ø" + d;
      ts.forEach((t) => V.line([t.c, [xl, yl]], 'A-Cot', 0.13, { col: '#d22b2b' }));
      V.line([[xl, yl], [xl + txt.length * TX.N * 0.62 * m, yl]], 'A-Cot', 0.13, { col: '#d22b2b' });
      V.text([xl + 0.8 * m, yl + 0.8 * m], TX.N * 0.85, txt, 'A-Cot', { col: '#d22b2b' });
    });
    const pm = [r.rm * Math.cos(-0.6), r.rm * Math.sin(-0.6)], yl = -R - 6 * m, txt = 'CERCE DE MONTAGE';
    V.line([pm, [R * 0.75, yl], [R * 0.75 + txt.length * TX.N * 0.62 * m, yl]], 'A-Cot', 0.13, { col: '#d22b2b' });
    V.text([R * 0.75 + 0.8 * m, yl + 0.8 * m], TX.N * 0.85, txt, 'A-Cot', { col: '#d22b2b' });
    V.rep([-r.rm, 0], -R - 26 * m, 0, r.repM.rep, r.repM.nb + ' ' + r.repM.ty + r.repM.phi);
    return V;
  }
  function levageSize(r, k2) { return [r.D * k2 + 60, 1.25 * k2 + 26]; }
  function levageDetail(pen, r, k2, cx, cy) {
    const V = Vue(pen, k2, cx, cy), w = r.rv, h = 1.20, m = 1 / k2, fz = (r.zones.find((z) => z.id === 'haute') || r.zones[0] || { phi: 12 }).phi;
    // portion de cage : verticales vues et cerces
    const nv = Math.max(4, Math.min(8, Math.round(r.np / 2)));
    for (let i = 0; i < nv; i++) { const x = -w + 2 * w * i / (nv - 1); V.bar([[x, h / 2], [x, -h / 2]], r.tv + r.fv); }
    const ys = []; for (let y = h / 2 - 0.05; y > -h / 2; y -= 0.10) ys.push(y);
    ys.forEach((y) => V.bar([[-w - 0.03, y], [w + 0.03, y]], fz));
    V.line([[-w - 0.06, h / 2 + 0.02], [-w - 0.06, -h / 2 - 0.02]], 'KLE-Ligne_Vue', 0.25).line([[w + 0.06, h / 2 + 0.02], [w + 0.06, -h / 2 - 0.02]], 'KLE-Ligne_Vue', 0.25);
    // crochet en U renversé (rep crochets)
    if (r.repH) {
      const b = 0.25, leg = Math.min(h * 0.85, Math.max(0.3, (r.repH.lu - b) / 2)), d = r.repH.phi, y0 = h / 2 - 0.12;
      V.bar([[-b / 2, y0 - leg], [-b / 2, y0], [b / 2, y0], [b / 2, y0 - leg]], r.repH.ty + d);
      V.rep([b / 2, y0 - leg * 0.55], w + 24 * m, y0 - leg * 0.55, r.repH.rep, r.repH.nb + ' ' + r.repH.ty + d);
    }
    return V;
  }

  /* ───────── Nomenclature générale des aciers + récapitulatif (tableaux ADFER) ───────── */
  const KGM = { 6: 0.222, 8: 0.395, 10: 0.617, 12: 0.888, 14: 1.208, 16: 1.578, 20: 2.466, 25: 3.854, 32: 6.313, 40: 9.864 };
  function nomenclature(pen, r, x0, y0, f) {
    const L = 'ADFER-NOMENC', ln = (a, b, w) => pen.line([[x0 + a[0] * f, y0 + a[1] * f], [x0 + b[0] * f, y0 + b[1] * f]], L, (w || 0.18));
    const tx = (x, y, h, s, a, opt) => pen.text([x0 + x * f, y0 + y * f], h * f, s, L, Object.assign({ a: a || 'middle' }, opt || {}));
    const cw = [12, 9, 9, 14, 14, 13, 14, 16, 42, 10, 22, 5], cx = [0]; cw.forEach((w) => cx.push(cx[cx.length - 1] + w));
    const W = cx[cx.length - 1], rh = 13, h1 = 9, h2 = 12;
    let y = 0;
    // titre
    ln([0, y], [W, y], 0.5); tx(W / 2, y + 6.4, 3.6, 'Nomenclature générale des aciers .'); y += h1; ln([0, y], [W, y], 0.35);
    // en-têtes
    const hy = y; y += h2;
    [[0, 'N°', 3.2], [1, 'TYPE', 1.6], [2, 'Ø', 3.2], [6, 'Esp', 2.4], [7, 'Long.', 2.2], [8, 'Façonnage', 3.0], [9, 'Mandrin', 1.3], [10, 'Long.', 2.2], [11, 'Indice', 1.2]].forEach(([i, s, h]) => {
      const xm = (cx[i] + cx[i + 1]) / 2;
      if (s === 'Long.') { tx(xm, hy + 5, h, 'Long.'); tx(xm, hy + 9, h, i === 7 ? 'Unitaire' : 'TOTALE'); }
      else if (s === 'Mandrin') { tx(xm, hy + 3, h, 'Mandrin'); tx(xm, hy + 5, h, '(cm)'); }
      else if (s === 'Indice') tx(xm + 0.4, hy + h2 / 2, h, s, 'middle', { rot: 90 });
      else tx(xm, hy + h2 / 2 + h * 0.36, h, s);
    });
    tx((cx[3] + cx[6]) / 2, hy + 4.3, 2.4, 'Nombre'); ln([cx[3], hy + 6], [cx[6], hy + 6]);
    [['Par Elément', 3], ["d'éléments", 4], ['Total', 5]].forEach(([s, i]) => tx((cx[i] + cx[i + 1]) / 2, hy + 10.2, 1.45, s));
    ln([0, y], [W, y], 0.35);
    cx.forEach((x, i) => { if (i > 0 && i < cx.length - 1) ln([x, hy + (i === 4 || i === 5 ? 6 : 0)], [x, hy + h2]); });
    // lignes
    r.reps.forEach((b) => {
      const yy = y, mid = yy + rh / 2 + 1.3;
      tx((cx[0] + cx[1]) / 2, mid, 3.0, b.rep); tx((cx[1] + cx[2]) / 2, mid, 2.6, b.ty); tx((cx[2] + cx[3]) / 2, mid, 2.6, b.phi);
      tx((cx[3] + cx[4]) / 2, mid, 2.6, b.parElt); tx((cx[4] + cx[5]) / 2, mid, 2.6, b.nElt); tx((cx[5] + cx[6]) / 2, mid, 2.6, b.nb);
      tx((cx[6] + cx[7]) / 2, mid, 2.4, b.esp ? f3(b.esp) : ''); tx((cx[7] + cx[8]) / 2, mid, 2.4, f3(b.lu));
      const man = b.forme === 'droite' ? '' : b.forme === 'cerce' ? (b.phi >= 16 ? b.phi : 10).toFixed(1) : (Math.max(5, Math.round(7 * b.phi / 10 / 5) * 5)).toFixed(1);
      tx((cx[9] + cx[10]) / 2, mid, 1.8, man); tx((cx[10] + cx[11]) / 2, mid, 2.8, f3(b.nb * b.lu));
      faconnage(pen, b, x0 + cx[8] * f, y0 + yy * f, cw[8] * f, rh * f, f);
      y += rh; ln([0, y], [W, y], 0.18);
    });
    // verticaux du corps
    cx.forEach((x, i) => { if (i > 0 && i < cx.length - 1) ln([x, hy + h2], [x, y]); });
    // pied
    const dm = dMoy(r); tx(14, y + 5.6, 2.0, '*  : LONGUEUR MOYENNE', 'start'); tx(cx[7] + 6, y + 5.6, 3.0, 'Diamètre moyen : ' + dm.toFixed(1));
    y += 8.5; ln([0, y], [W, y], 0.35);
    // récapitulatif
    tx(W / 2, y + 6.6, 3.6, 'RECAPITULATIF DES ACIERS'); y += 9.5; ln([0, y], [W, y], 0.5);
    y += 1.8;
    // deux tableaux, comme les plans ADFER : HA puis DX
    const table = (ty, D, kgm) => {
      const c0 = 18, cwd = (W - c0 - 20) / (D.length + (ty === 'HA' ? 1 : 0)), rr = 7.5, ry = y, col = (i) => c0 + i * cwd, nc = D.length + (ty === 'HA' ? 1 : 0);
      const sub = Object.values(r.recap).filter((x) => x.ty === ty), tot = sub.reduce((a, x) => a + x.kg, 0);
      let aa = 0, bb = 0; sub.forEach((x) => { aa += x.ml * x.phi * x.phi; bb += x.ml; }); const dmt = bb ? Math.sqrt(aa / bb) : 0;
      const g = (d, f) => { const x = r.recap[ty + d]; return x ? f(x) : '-'; };
      const extra = ty === 'HA' ? ['-'] : [];
      const rows = [['DIAMETRE', D.map((d) => ty + d).concat(ty === 'HA' ? ['HA-'] : []), 'D.MOY(mm)'], ['MASSE\n(kg/ml)', D.map((d) => kgm(d).toFixed(3)).concat(extra), dmt ? dmt.toFixed(2) : '-'],
        ['LONG. (m)', D.map((d) => g(d, (x) => x.ml.toFixed(1))).concat(extra), 'TOTAL(kg)'], ['MASSE (Kg)', D.map((d) => g(d, (x) => x.kg.toFixed(1))).concat(extra), tot ? tot.toFixed(1) : '-']];
      rows.forEach(([h, vals, last], i) => {
        const yy = ry + i * rr, mid = yy + rr / 2 + 0.8;
        const hl = h.split('\n'); hl.forEach((s2, j) => tx(c0 / 2, mid + (j - (hl.length - 1) / 2) * 2.4, 1.6, s2));
        vals.forEach((v, j) => tx(col(j) + cwd / 2, mid, 1.8, v));
        tx(col(nc) + (W - col(nc)) / 2, mid, i === 0 ? 2.2 : 2.8, last);
      });
      const yb = ry + rows.length * rr;
      [0, ...rows.map((_, i) => (i + 1) * rr)].forEach((d) => ln([0, ry + d], [W, ry + d], d === 0 || d === rows.length * rr ? 0.35 : 0.18));
      ln([0, ry], [0, yb], 0.35); ln([W, ry], [W, yb], 0.35); ln([c0, ry], [c0, yb]);
      for (let j = 1; j <= nc; j++) ln([col(j), ry], [col(j), yb]);
      y = yb + 1.8;
    };
    table('HA', [6, 8, 10, 12, 14, 16, 20, 25, 32, 40], (d) => KGM[d]);
    table('DX', [6, 8, 10, 12, 14, 16, 20, 25, 30, 32, 40], (d) => (d === 30 ? 5.549 : KGM[d]));
    y -= 1.8;
    const yb = y;
    y = yb + 1.8;
    ln([0, y], [W, y], 0.35); ln([0, y + 7], [W, y + 7], 0.35); ln([0, y], [0, y + 7], 0.35); ln([W, y], [W, y + 7], 0.35); ln([W * 0.32, y], [W * 0.32, y + 7]); ln([W * 0.69, y], [W * 0.69, y + 7]);
    tx(2, y + 4.6, 2.2, 'Diamètre moyen : ' + dm.toFixed(1) + ' mm', 'start'); tx(W - 2, y + 4.6, 2.2, 'Masse totale : ' + r.kgTot.toFixed(1) + ' kg', 'end');
    y += 7;
    // quantités : volume de béton, poids d'acier, ratio
    y += 3; const qh = 8, q3 = W / 3;
    [y, y + qh, y + 2 * qh].forEach((yy, i) => ln([0, yy], [W, yy], i === 1 ? 0.18 : 0.35));
    [0, q3, 2 * q3, W].forEach((xx, i) => ln([xx, y], [xx, y + 2 * qh], i === 0 || i === 3 ? 0.35 : 0.18));
    [['VOLUME BETON (m³)', r.Vb.toFixed(2)], ['POIDS ACIER (kg)', r.kgTot.toFixed(1)], ['RATIO (kg/m³)', r.ratio.toFixed(1)]].forEach(([h, v], i) => {
      tx(q3 * i + q3 / 2, y + 5.3, 2.0, h); tx(q3 * i + q3 / 2, y + qh + 5.6, 2.8, v);
    });
    y += 2 * qh;
    // cadre du tableau principal
    ln([0, 0], [0, hy + h2 + r.reps.length * rh + 8.5 + 9.5], 0.5); ln([W, 0], [W, hy + h2 + r.reps.length * rh + 8.5 + 9.5], 0.5);
    return { w: W * f, h: y * f };
  }
  function dMoy(r) { let a = 0, b = 0; Object.values(r.recap).forEach((x) => { a += x.ml * x.phi * x.phi; b += x.ml; }); return b ? Math.sqrt(a / b) : 0; }
  /* Croquis de façonnage cotés (comme ADFER) */
  function faconnage(pen, b, x, y, w, h, f) {
    const L = 'ADFER-NOMENC', cxm = x + w / 2, cym = y + h / 2, t = 1.55 * f;
    if (b.forme === 'droite') { pen.line([[x + 5 * f, cym + 1.5 * f], [x + w - 5 * f, cym + 1.5 * f]], L, 0.25); pen.text([cxm, cym], t, f3(b.lu), L, { a: 'middle' }); }
    else if (b.forme === 'cerce') {
      const rr = h * 0.36, c = [cxm - 3 * f, cym];
      pen.circ(c, rr, L, 0.25); pen.line([c, [c[0] + rr * 0.7, c[1] - rr * 0.7]], L, 0.13);
      pen.text([c[0] + rr * 0.15, c[1] + 0.2 * f], t * 0.9, f3(b.ray || 0), L, { a: 'middle', rot: 45 });
      [-1, 1].forEach((sg) => { const o = [], cc = [c[0] + rr * 0.62, c[1] + sg * rr * 0.42], rh = rr * 0.24; for (let i = 0; i <= 8; i++) { const a = (sg < 0 ? -0.3 : 0.3) * Math.PI + sg * Math.PI * i / 8; o.push([cc[0] + rh * Math.cos(a), cc[1] + rh * Math.sin(a)]); } o.push([o[o.length - 1][0], c[1] + sg * rr * 0.08]); pen.line(o, L, 0.18); });
      pen.text([c[0] + rr + 3.6 * f, cym], t * 0.9, 'Rec ' + f3(b.rec || 0), L, { a: 'middle', rot: 90 });
    } else if (b.forme === 'crochet') {
      // U couché, ouvert à gauche (comme ADFER) : branches de longueur l, dos de 0,25 à droite
      const leg = (b.lu - (b.base || 0.25)) / 2, bw = w * 0.6, bh = h * 0.38, x1 = cxm - bw / 2, y1 = cym - bh / 2;
      pen.line([[x1, y1], [x1 + bw, y1], [x1 + bw, y1 + bh], [x1, y1 + bh]], L, 0.25);
      pen.text([cxm, y1 - 0.6 * f], t, f3(leg), L, { a: 'middle' }); pen.text([cxm, y1 + bh + t + 0.5 * f], t, f3(leg), L, { a: 'middle' });
      pen.text([x1 + bw + 2.4 * f, cym], t, f3(b.base || 0.25), L, { a: 'middle', rot: 90 });
    } else if (b.forme === 'chevron') {
      const s = w / 7.5, yb = cym + 2.6 * f, yt = cym - 1.0 * f, P = [[x + 0.5 * s, yt], [x + 2 * s, yt], [x + 3 * s, yb], [x + 4.5 * s, yb], [x + 5.5 * s, yt], [x + 7 * s, yt]];
      pen.line(P, L, 0.25);
      pen.text([x + 1.25 * s, yt - 0.6 * f], t, '0.140', L, { a: 'middle' }); pen.text([x + 6.25 * s, yt - 0.6 * f], t, '0.140', L, { a: 'middle' });
      pen.text([x + 3.75 * s, yb + t + 0.4 * f], t, '0.150', L, { a: 'middle' });
      const sl = Math.atan2(yb - yt, s) * 180 / Math.PI;
      pen.text([x + 2.35 * s, (yt + yb) / 2 + 0.3 * f], t * 0.85, '0.135', L, { a: 'middle', rot: -sl });
      pen.text([x + 5.15 * s, (yt + yb) / 2 + 0.3 * f], t * 0.85, '0.135', L, { a: 'middle', rot: sl });
      pen.text([x + 2 * s + 0.3 * f, yt + t + 0.2 * f], t * 0.75, '123°', L, { a: 'start' }); pen.text([x + 5.5 * s - 0.3 * f, yt + t + 0.2 * f], t * 0.75, '123°', L, { a: 'end' });
    }
  }
  function nomenSize(r) { return [180, 12 + 9 + 12 + r.reps.length * 13 + 8.5 + 9.5 + 1.8 + 4 * 7.5 + 1.8 + 4 * 7.5 + 1.8 + 7 + 3 + 16]; }

  /* ───────── Cartouche A4 et NOTA (comme les plans du Composer) ───────── */
  const NOTA_H = () => Math.max(34, TX.N / CAP * 2.75 + 5 * TX.N / CAP * 1.55 + 2);
  function cartouche(pen, meta, x, y, logos) {
    const [W, H] = CART, L = 'KLE-Cartouche';
    const T = (tx, ty, s, h, opt) => pen.text([tx, ty], Math.max(h * CAP, TX.N), s, L, opt);
    const ln = (a, b, w) => pen.line([a, b], L, w || 0.25);
    pen.line([[x, y], [x + W, y], [x + W, y + H], [x, y + H], [x, y]], L, 0.7);
    const rows = [['mo', 40], ['projet', 34], ['ouvrage', 26], ['objet', 46], ['bet', 34], ['ent', 24], ['id', 24], ['vis', 24], ['rev', 45]];
    let yy = y; const cx = x + W / 2, lab = (s) => T(x + 2.5, yy + 4.5, s, 2.4, { col: '#5f6778' });
    const wrap = (s, n) => { const o = []; let l = ''; String(s).split(/\s+/).forEach((w) => { if ((l + ' ' + w).trim().length > n && l) { o.push(l); l = w; } else l = (l + ' ' + w).trim(); }); if (l) o.push(l); return o.slice(0, 3); };
    rows.forEach(([k, h]) => {
      ln([x, yy + h], [x + W, yy + h]);
      if (k === 'mo') { lab("MAÎTRE D'OUVRAGE"); if (logos && logos.mo) pen.img(x + 4, yy + 7, h - 10, h - 10, logos.mo); T(cx + (logos && logos.mo ? 10 : 0), yy + h / 2 + 3, meta.mo || '—', 4.2, { a: 'middle', bold: true }); }
      else if (k === 'projet') { lab('PROJET'); wrap(meta.projet || '—', 46).forEach((l, i, a) => T(cx, yy + h / 2 + 2 + (i - (a.length - 1) / 2) * 5.2, l, 4, { a: 'middle', bold: true })); }
      else if (k === 'ouvrage') { lab('OUVRAGE'); T(cx, yy + h / 2 + 3, meta.ouvrage || '—', 4, { a: 'middle' }); }
      else if (k === 'objet') { lab('OBJET'); wrap(meta.objet || '', 34).forEach((l, i, a) => T(cx, yy + h / 2 + 2.5 + (i - (a.length - 1) / 2) * 7, l, 5.6, { a: 'middle', bold: true, col: '#1d4ed8' })); }
      else if (k === 'bet') { lab("BUREAU D'ÉTUDES"); if (logos && logos.bet) pen.img(x + 4, yy + 7, h - 10, h - 10, logos.bet); T(cx + (logos && logos.bet ? 10 : 0), yy + h / 2 + 3, meta.bet || '—', 4.2, { a: 'middle', bold: true }); }
      else if (k === 'ent') { lab('ENTREPRISE'); T(cx, yy + h / 2 + 3, meta.ent || '—', 4, { a: 'middle' }); }
      else if (k === 'id' || k === 'vis') {
        const cells = k === 'id' ? [['N° PLAN', meta.num || '—'], ['INDICE', meta.ind || 'A'], ['ÉCHELLE', meta.ech || ''], ['FORMAT', meta.fmt || ''], ['DATE', meta.date || '']] : [['ÉTABLI PAR', meta.etabli || ''], ['VÉRIFIÉ PAR', meta.verifie || ''], ['APPROUVÉ PAR', meta.approuve || '']];
        const w = W / cells.length;
        cells.forEach((c, i) => { if (i) ln([x + i * w, yy], [x + i * w, yy + h]); T(x + i * w + w / 2, yy + 6, c[0], 2.3, { a: 'middle', col: '#5f6778' }); T(x + i * w + w / 2, yy + h / 2 + 5, c[1], 3.7, { a: 'middle', bold: k === 'id' }); });
      } else if (k === 'rev') {
        T(x + 2.5, yy + 4.5, 'INDICES', 2.4, { col: '#5f6778' });
        const c1 = x + 14, c2 = x + 40, rh = 7, top = yy + 8, n = Math.floor((h - 8) / rh);
        ln([x, top], [x + W, top], 0.25);
        T(x + 7, top + 5, 'Ind.', 2.4, { a: 'middle', bold: true }); T((c1 + c2) / 2, top + 5, 'Date', 2.4, { a: 'middle', bold: true }); T(c2 + 3, top + 5, 'Modification', 2.4, { bold: true });
        for (let i = 1; i <= n; i++) ln([x, top + i * rh], [x + W, top + i * rh], 0.18);
        ln([c1, top], [c1, yy + h], 0.18); ln([c2, top], [c2, yy + h], 0.18);
        T(x + 7, top + rh + 5, meta.ind || 'A', 2.6, { a: 'middle' }); T((c1 + c2) / 2, top + rh + 5, meta.date || '', 2.6, { a: 'middle' }); T(c2 + 3, top + rh + 5, meta.rev || 'Première émission', 2.6);
      }
      yy += h;
    });
    pen.line([[x + W - 34, y + H - 11], [x + W, y + H - 11], [x + W, y + H], [x + W - 34, y + H], [x + W - 34, y + H - 11]], L, 0.35);
    T(x + W - 17, y + H - 3.2, 'FORMAT ' + (meta.fmt || ''), 3.8, { a: 'middle', bold: true });
  }

  /* ───────── Mise en page ───────── */
  /* Liste des coupes et détails (coupes en colonne, détails en colonne voisine) */
  function itemsOf(r) {
    const zS = r.zones.find((z) => z.id === 'semelle'), zH = r.zones.find((z) => z.id === 'haute'), zC = r.zones.find((z) => z.id === 'courante');
    const L = ['A', 'B', 'C', 'D'], cps = [], dts = []; let i = 0;
    if (zS) cps.push(['COUPE ' + L[i] + '-' + L[i++] + ' (dans la semelle)', 'c', zS]);
    if (zH) cps.push(['COUPE ' + L[i] + '-' + L[i++] + ' (zone haute)', 'c', zH]);
    if (zC) cps.push(['COUPE ' + L[i] + '-' + L[i++] + ' (partie courante)', 'c', zC]);
    dts.push(["TUBES D'AUSCULTATION SONIQUE", 't']);
    if (r.repH) dts.push(['ARMATURES DE LEVAGE', 'l']);
    return { cps, dts };
  }
  /* Mise en page des plans du Composer : feuille paysage, cadre (marge de reliure 20 mm), colonne de droite de 210 mm
     réservée au NOTA (en haut) et au cartouche A4 (en bas) ; chaque vue à la plus grande échelle normalisée qui tient ;
     coupes et détails jamais en dessous de 1/50 ; format automatique = le plus petit qui garde les échelles lisibles. */
  const ELS = [10, 20, 25, 30, 40, 50, 60, 75, 100, 125, 150, 200, 250];
  const SECS = [5, 10, 20, 25, 30, 40, 50];
  const GAP = 6;
  function fitFmt(r, f, opt) {
    const [N, T, H] = ISO3098[f]; TX = { N, T, H };
    const [FW, FH] = FORMATS[f], FX0 = 20, FY0 = 10, FX1 = FW - 10, FY1 = FH - 10, xr = FX1 - CART[0];
    const mx0 = FX0 + 4, my0 = FY0 + 4, mx1 = xr - GAP, my1 = FY1 - 4, W = mx1 - mx0, Hm = my1 - my0, it = itemsOf(r);
    const ns = nomenSize(r), nf = Math.max(1, TX.N / 2.5), nw = ns[0] * nf, nh = ns[1] * nf;
    if (nh > Hm || nw > W) return null;
    let best = null;
    (opt.scale ? [+opt.scale] : ELS).forEach((s) => {
      const k = 1000 / s, e = elevExt(r, k), ew = (e.xl + e.xr) * k + barW(r) + 10, eh = (e.ytop - e.ybot) * k + 16;
      if (eh > Hm) return;
      SECS.forEach((s2) => {
        if (s2 > Math.max(s, 10)) return;                   // coupes au moins à l'échelle de l'élévation
        const k2 = 1000 / s2, [cw, ch] = coupeSize(r, k2), [lw, lh] = levageSize(r, k2), colW = Math.max(cw, lw) + 8, rowH = Math.max(ch, lh) + 18;
        ['droite', 'dessous'].forEach((mode) => {
          const Hc = mode === 'dessous' ? Hm - nh - GAP : Hm, perCol = Math.floor(Hc / rowH); if (perCol < 1) return;
          const nc1 = Math.ceil(it.cps.length / perCol), nc2 = Math.ceil(it.dts.length / perCol), bw = (nc1 + nc2) * colW;
          if (mode === 'droite' && ew + GAP + bw + GAP + nw > W) return;
          if (mode === 'dessous' && ew + GAP + Math.max(bw, nw) > W) return;
          const score = Math.log(s) + 2 * Math.log(s2) + (mode === 'dessous' ? 0.01 : 0);
          if (!best || score < best.score) best = { s, s2, f, k, k2, FW, FH, FX0, FY0, FX1, FY1, xr, mx0, my0, mx1, my1, colW, rowH, perCol, nc1, nc2, nf, nw, nh, e, ew, eh, score, mode, rowsUsed: Math.min(perCol, Math.max(it.cps.length, it.dts.length)), TX: { N, T, H } };
        });
      });
    });
    return best;
  }
  function layout(r, opt) {
    opt = opt || {};
    if (opt.format && FORMATS[opt.format]) { const L = fitFmt(r, opt.format, opt); if (L) return L; }
    const ref = fitFmt(r, 'A0', opt);
    if (ref && !opt.format) for (const f of ['A2', 'A1']) {
      const L = fitFmt(r, f, opt);
      if (L && L.s <= Math.max(ref.s, 100) && L.s2 <= Math.max(ref.s2, 50)) return L;
    }
    if (ref) return ref;
    const L = fitFmt(r, 'A0', {}) ; if (L) return L;
    const [N, T, H] = ISO3098.A0; TX = { N, T, H }; const k = 4, e = elevExt(r, k);
    return { s: 250, s2: 50, f: 'A0', k, k2: 20, FW: 1189, FH: 841, FX0: 20, FY0: 10, FX1: 1179, FY1: 831, xr: 969, mx0: 24, my0: 14, mx1: 963, my1: 827, colW: 150, rowH: 150, perCol: 5, nc1: 1, nc2: 1, nf: 1.4, nw: 252, nh: 400, e, ew: (e.xl + e.xr) * k + barW(r) + 10, eh: 0, TX: { N, T, H }, forced: true };
  }

  /* Planche. mise : { [vue] : { dx, dy (mm), e (échelle 1/e imposée), r (angle °) } } — réglages de la « Mise en page » (composer/mep.js) */
  function planche(r, meta, opt, logos, mise) {
    if (r.errs.length) return null;
    mise = mise || {};
    const Lt = layout(r, opt); TX = Lt.TX;
    const pen = Pen(), { FW, FH } = Lt, x0 = Lt.mx0, y0 = Lt.my0, regions = {}, views = [];
    let cur = null;
    const V0 = (vid, e) => { cur = { vid, e, i0: pen.P.length }; };
    const V1 = () => { cur.i1 = pen.P.length; views.push(cur); cur = null; };
    const eOf = (vid, d) => { const m = mise[vid]; return m && m.e ? +m.e : d; };
    pen.line([[Lt.FX0, Lt.FY0], [Lt.FX1, Lt.FY0], [Lt.FX1, Lt.FY1], [Lt.FX0, Lt.FY1], [Lt.FX0, Lt.FY0]], 'KLE-Cadre', 0.7);
    // élévation
    const sE = eOf('elev', Lt.s), kE = 1000 / sE, eE = elevExt(r, kE), oxE = x0 + eE.xl * kE, oyE = y0 + 16 + eE.ytop * kE;
    V0('elev', sE); titre(pen, oxE, y0 + TX.T, 'COUPE-ELEVATION', sE); elevation(pen, r, kE, oxE, oyE); V1();
    // barre verticale
    const sB = eOf('barre', Lt.s), kB = 1000 / sB, eB = elevExt(r, kB), oxB = x0 + (Lt.e.xl + Lt.e.xr) * Lt.k + 24, oyB = y0 + 16 + eB.ytop * kB;
    V0('barre', sB); titre(pen, oxB + (r.tronB ? 23 : 0), y0 + TX.T, 'BARRE VERTICALE', sB); barreSeule(pen, r, kB, oxB, oyB); V1();
    // coupes rangées à la verticale, détails dans la colonne voisine
    const it = itemsOf(r), gx = x0 + Lt.ew + GAP + (Lt.mode === 'dessous' ? Math.max(0, (Lt.nw - (Lt.nc1 + Lt.nc2) * Lt.colW) / 2) : 0);
    const put = (vid, t, kind, z, col, row) => {
      const s2 = eOf(vid, Lt.s2), k2 = 1000 / s2, bx = gx + col * Lt.colW, by = y0 + row * Lt.rowH, cx = bx + Lt.colW / 2;
      V0(vid, s2);
      titre(pen, cx, by + TX.T, t, s2);
      if (kind !== 'c') pen.text([cx, by + TX.T + TX.N * 3.6], TX.N * 0.85, '-DETAIL-', 'KLE-Texte', { a: 'middle' });
      const cy = by + 18 + (Lt.rowH - 18) / 2 - 4;
      if (kind === 'c') coupe(pen, r, k2, cx, cy, z); else if (kind === 't') tubesDetail(pen, r, k2, cx, cy); else levageDetail(pen, r, k2, cx, cy);
      V1();
    };
    it.cps.forEach(([t, kd, z], i) => put('coupe' + (i + 1), t, kd, z, Math.floor(i / Lt.perCol), i % Lt.perCol));
    it.dts.forEach(([t, kd], i) => put(kd === 't' ? 'tubes' : 'levage', t, kd, null, Lt.nc1 + Math.floor(i / Lt.perCol), i % Lt.perCol));
    // nomenclature
    const nx = Lt.mode === 'dessous' ? gx : Lt.mx1 - Lt.nw, ny = Lt.mode === 'dessous' ? y0 + Lt.rowsUsed * Lt.rowH + GAP : y0;
    V0('nomen', 0); nomenclature(pen, r, nx, ny, Lt.nf); V1();
    // NOTA (cadre propre, en haut de la colonne de droite) et cartouche A4 vide (titre au centre, en bas)
    const m = Object.assign({}, meta), cx = Lt.xr, nh = NOTA_H(), cyC = Lt.FY1 - CART[1];
    pen.line([[cx, Lt.FY0], [cx + CART[0], Lt.FY0], [cx + CART[0], Lt.FY0 + nh], [cx, Lt.FY0 + nh], [cx, Lt.FY0]], 'KLE-Cartouche', 0.5);
    pen.text([cx + 3, Lt.FY0 + TX.N / CAP * 1.35], TX.N, 'NOTA :', 'KLE-Cartouche', { bold: true, ul: true });
    String(m.nota || notaDefaut(r)).split('\n').slice(0, 5).forEach((l, i) => pen.text([cx + 3, Lt.FY0 + TX.N / CAP * (2.75 + i * 1.55)], TX.N, l, 'KLE-Cartouche'));
    pen.line([[cx, cyC], [cx + CART[0], cyC], [cx + CART[0], cyC + CART[1]], [cx, cyC + CART[1]], [cx, cyC]], 'KLE-Cartouche', 0.7);
    const tl = String(m.titre || 'PIEUX — FERRAILLAGE').split('\n');
    tl.forEach((l, i) => pen.text([cx + CART[0] / 2, cyC + CART[1] / 2 + (i - (tl.length - 1) / 2) * TX.H * 1.8 + TX.H / 2], TX.H, l, 'KLE-Cartouche', { a: 'middle', bold: true }));
    // déplacements et rotations de la mise en page, puis emprise de chaque vue
    views.forEach((v) => {
      const q = mise[v.vid] || {}, P = pen.P.slice(v.i0, v.i1);
      let bb = bboxP(P);
      if (q.r) { const c = [bb[0] + bb[2] / 2, bb[1] + bb[3] / 2]; P.forEach((p) => xform(p, c, +q.r, 0, 0)); }
      if (q.dx || q.dy) P.forEach((p) => xform(p, null, 0, +q.dx || 0, +q.dy || 0));
      bb = bboxP(P); v.box = [bb[0] - 2, bb[1] - 2, bb[2] + 4, bb[3] + 4];
    });
    const box = (ids) => { const B = views.filter((v) => ids.includes(v.vid)).map((v) => v.box); if (!B.length) return null; const xa = Math.min(...B.map((b) => b[0])), ya = Math.min(...B.map((b) => b[1])), xb = Math.max(...B.map((b) => b[0] + b[2])), yb = Math.max(...B.map((b) => b[1] + b[3])); return [xa, ya, xb - xa, yb - ya]; };
    regions.elev = box(['elev', 'barre']); regions.coupes = box(views.filter((v) => /^(coupe|tubes|levage)/.test(v.vid)).map((v) => v.vid)); regions.nomen = box(['nomen']); regions.sheet = [0, 0, FW, FH];
    return { FW, FH, s: Lt.s, s2: Lt.s2, f: Lt.f, prims: pen.P, regions, views, meta: m };
  }
  function bboxP(P) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; const a = (q) => { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); };
    P.forEach((p) => { if (p.pts) p.pts.forEach(a); else if (p.c) { a([p.c[0] - p.r, p.c[1] - p.r]); a([p.c[0] + p.r, p.c[1] + p.r]); } else if (p.p) { const w = p.s.length * p.h * 0.85; a([p.p[0] - (p.a === 'middle' ? w / 2 : p.a === 'end' ? w : 0), p.p[1] - p.h * 1.3]); a([p.p[0] + (p.a === 'middle' ? w / 2 : p.a === 'end' ? 0 : w), p.p[1] + p.h * 0.3]); } });
    return isFinite(x0) ? [x0, y0, x1 - x0, y1 - y0] : [0, 0, 1, 1];
  }
  /* rotation de r° (sens trigonométrique à l'écran) autour de c, puis translation (dx, dy) */
  function xform(p, c, rdeg, dx, dy) {
    const a = rdeg * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
    const T = (q) => { let x = q[0], y = q[1]; if (rdeg) { const u = x - c[0], v = y - c[1]; x = c[0] + u * ca + v * sa; y = c[1] - u * sa + v * ca; } return [x + dx, y + dy]; };
    if (p.pts) p.pts = p.pts.map(T); if (p.c) p.c = T(p.c); if (p.p) p.p = T(p.p);
    if (rdeg && p.t === 'tx') p.rot = (p.rot || 0) + rdeg;
  }
  function notaDefaut(r) {
    return ['- Cotes en mètres, diamètres en millimètres.', '- Enrobage des aciers : ' + fr(r.c * 100, 1) + ' cm. Aciers HA FeE500.', '- Recouvrement des barres verticales : ' + r.E.regles.recouvrement_long_phi + 'φ (' + fr(r.lr) + ' m).',
      '- Tubes d\'auscultation fermés en pied, arrêtés à ' + fr(r.E.regles.tube_pied_m) + ' m du fond.', '- Galets d\'écartement : 4 par niveau, tous les 3 m.'].join('\n');
  }

  /* ───────── Rendu SVG ───────── */
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  function colOf(q) { return q.col || LCOL[q.ly] || '#14171f'; }
  function primSVG(q) {
    if (q.t === 'bw') return `<${q.closed ? 'polygon' : 'polyline'} points="${q.pts.map((p) => p[0].toFixed(2) + ',' + p[1].toFixed(2)).join(' ')}" fill="none" stroke="${q.col}" stroke-width="${q.w.toFixed(2)}" stroke-linejoin="round" class="acier"/>`;
    if (q.t === 'pl') return `<polyline points="${q.pts.map((p) => p[0].toFixed(2) + ',' + p[1].toFixed(2)).join(' ')}" fill="none" stroke="${colOf(q)}" stroke-width="${q.w}"${q.dash ? ` stroke-dasharray="${q.dash}"` : ''} stroke-linejoin="round"/>`;
    if (q.t === 'c') return `<circle cx="${q.c[0].toFixed(2)}" cy="${q.c[1].toFixed(2)}" r="${q.r.toFixed(2)}" fill="${q.ly === 'ADFER-REPERAGE' ? '#fff' : 'none'}" stroke="${colOf(q)}" stroke-width="${q.w}"/>`;
    if (q.t === 'd') return `<circle cx="${q.c[0].toFixed(2)}" cy="${q.c[1].toFixed(2)}" r="${q.r.toFixed(2)}" fill="${q.col || '#6b707a'}"/>`;
    if (q.t === 'tri') return `<polygon points="${q.pts.map((p) => p[0].toFixed(2) + ',' + p[1].toFixed(2)).join(' ')}" fill="${q.col || '#14171f'}"/>`;
    if (q.t === 'img') return `<image href="${q.href}" x="${q.x}" y="${q.y}" width="${q.w}" height="${q.h}" preserveAspectRatio="xMidYMid meet"/>`;
    if (q.t === 'tx') {
      const fs = q.h / CAP, tr = q.rot ? ` transform="rotate(${(-q.rot).toFixed(1)} ${q.p[0].toFixed(2)} ${q.p[1].toFixed(2)})"` : '';
      return `<text x="${q.p[0].toFixed(2)}" y="${q.p[1].toFixed(2)}" font-size="${fs.toFixed(2)}" text-anchor="${q.a || 'start'}" fill="${colOf(q)}" font-family="Arial,Helvetica,sans-serif"${q.bold ? ' font-weight="700"' : ''}${q.ul ? ' text-decoration="underline"' : ''}${tr}>${esc(q.s)}</text>`;
    }
    return '';
  }
  /* zones : chaque vue dans un <svg class="zone" data-vid data-ech> (déplaçable par la mise en page) */
  function svg(pl, region, attrs, zones) {
    const [vx, vy, vw, vh] = region || [0, 0, pl.FW, pl.FH];
    let o = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vx} ${vy} ${vw} ${vh}" ${attrs || ''}>` + (region ? `<defs><clipPath id="rg"><rect x="${vx}" y="${vy}" width="${vw}" height="${vh}"/></clipPath></defs><g clip-path="url(#rg)">` : '<g>') + `<rect x="${vx}" y="${vy}" width="${vw}" height="${vh}" fill="#fff"/>`;
    const owner = new Array(pl.prims.length).fill(null);
    if (zones && pl.views) pl.views.forEach((v) => { for (let i = v.i0; i < v.i1; i++) owner[i] = v; });
    let i = 0;
    while (i < pl.prims.length) {
      const v = owner[i];
      if (!v) { o += primSVG(pl.prims[i]); i++; continue; }
      const b = v.box;
      o += `<svg class="zone" data-vid="${v.vid}" data-ech="${v.e || 0}" x="${b[0].toFixed(2)}" y="${b[1].toFixed(2)}" width="${b[2].toFixed(2)}" height="${b[3].toFixed(2)}" viewBox="${b.map((x) => x.toFixed(2)).join(' ')}" overflow="visible"><rect x="${b[0].toFixed(2)}" y="${b[1].toFixed(2)}" width="${b[2].toFixed(2)}" height="${b[3].toFixed(2)}" fill="transparent" stroke="none"/>`;
      for (; i < v.i1; i++) o += primSVG(pl.prims[i]);
      o += '</svg>';
    }
    return o + '</g></svg>';
  }

  /* ───────── DXF R12 (mètres ; feuille à l'échelle de l'élévation) ───────── */
  function dxf(pl) {
    const sc = pl.s / 1000, FH = pl.FH, o = [], p = (...a) => { for (let i = 0; i < a.length; i += 2) o.push(String(a[i]), String(a[i + 1])); };
    const N = (v) => (Math.abs(v) < 1e-9 ? 0 : v).toFixed(4), M = (q) => [q[0] * sc, (FH - q[1]) * sc];
    const enc = (s) => { let r = ''; for (const ch of String(s)) { const c = ch.codePointAt(0); r += c < 128 ? ch : '\\U+' + c.toString(16).toUpperCase().padStart(4, '0'); } return r; };
    p(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 9, '$INSUNITS', 70, 6, 9, '$EXTMIN', 10, 0, 20, 0, 30, 0, 9, '$EXTMAX', 10, N(pl.FW * sc), 20, N(FH * sc), 30, 0, 0, 'ENDSEC');
    p(0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'LTYPE', 70, 2, 0, 'LTYPE', 2, 'CONTINUOUS', 70, 0, 3, 'Solid line', 72, 65, 73, 0, 40, 0, 0, 'LTYPE', 2, 'CACHE', 70, 0, 3, '__ __', 72, 65, 73, 2, 40, 0.3 * pl.s / 25, 49, 0.2 * pl.s / 25, 49, -0.1 * pl.s / 25, 0, 'ENDTAB');
    p(0, 'TABLE', 2, 'LAYER', 70, LAYERS.length); LAYERS.forEach(([n, c]) => p(0, 'LAYER', 2, n, 70, 0, 62, c, 6, 'CONTINUOUS')); p(0, 'ENDTAB');
    p(0, 'TABLE', 2, 'STYLE', 70, 1, 0, 'STYLE', 2, 'STANDARD', 70, 0, 40, 0, 41, 1, 50, 0, 71, 0, 42, 0.25, 3, 'arial.ttf', 4, '', 0, 'ENDTAB', 0, 'ENDSEC');
    p(0, 'SECTION', 2, 'ENTITIES');
    pl.prims.forEach((q) => {
      if (q.t === 'bw') { const ww = N(q.w * sc); p(0, 'POLYLINE', 8, q.ly, 66, 1, 70, q.closed ? 1 : 0, 40, ww, 41, ww); q.pts.forEach((pt) => { const m = M(pt); p(0, 'VERTEX', 8, q.ly, 10, N(m[0]), 20, N(m[1]), 30, 0); }); p(0, 'SEQEND', 8, q.ly); }
      else if (q.t === 'pl') { p(0, 'POLYLINE', 8, q.ly, 66, 1, 70, 0); if (q.dash) p(6, 'CACHE'); q.pts.forEach((pt) => { const m = M(pt); p(0, 'VERTEX', 8, q.ly, 10, N(m[0]), 20, N(m[1]), 30, 0); }); p(0, 'SEQEND', 8, q.ly); }
      else if (q.t === 'c') { const m = M(q.c); p(0, 'CIRCLE', 8, q.ly, 10, N(m[0]), 20, N(m[1]), 30, 0, 40, N(q.r * sc)); }
      else if (q.t === 'd') { const m = M(q.c), rr = q.r * sc; p(0, 'POLYLINE', 8, q.ly, 66, 1, 70, 1, 40, N(rr), 41, N(rr)); p(0, 'VERTEX', 8, q.ly, 10, N(m[0] - rr / 2), 20, N(m[1]), 30, 0, 42, 1); p(0, 'VERTEX', 8, q.ly, 10, N(m[0] + rr / 2), 20, N(m[1]), 30, 0, 42, 1); p(0, 'SEQEND', 8, q.ly); }
      else if (q.t === 'tri') { const a = M(q.pts[0]), b = M(q.pts[1]), c = M(q.pts[2]); p(0, 'SOLID', 8, q.ly, 10, N(a[0]), 20, N(a[1]), 30, 0, 11, N(b[0]), 21, N(b[1]), 31, 0, 12, N(c[0]), 22, N(c[1]), 32, 0, 13, N(c[0]), 23, N(c[1]), 33, 0); }
      else if (q.t === 'tx') {
        const m = M(q.p), al = q.a === 'middle' ? 1 : q.a === 'end' ? 2 : 0;
        p(0, 'TEXT', 8, q.ly, 10, N(m[0]), 20, N(m[1]), 30, 0, 40, N(q.h * sc), 1, enc(q.s)); if (q.rot) p(50, N(q.rot)); p(7, 'STANDARD');
        if (al) p(72, al, 11, N(m[0]), 21, N(m[1]), 31, 0);
      }
    });
    p(0, 'ENDSEC', 0, 'EOF');
    return o.join('\r\n') + '\r\n';
  }

  const API = { planche, svg, dxf, FORMATS };
  if (typeof module === 'object' && module.exports) module.exports = API; else root.PIEUXPLAN = API;
})(typeof self !== 'undefined' ? self : this);
