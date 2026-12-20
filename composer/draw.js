/* BridgeAI Studios — Bridge Composer : dessins (élévation longitudinale, coupe transversale + coupe sur pile).
 *
 * Les scènes sont décrites en mètres (repère : x le long de l'axe, y vers le haut, dessus du tablier à y = 0)
 * par des primitives communes au rendu SVG (écran, note PDF) et à l'export DXF :
 *   { k: 'poly', pts, closed, lay }            lay : beton, prefa, acier, vu, axe, tn, remblai, app, equip, eau
 *   { k: 'text', p, s, ht, anchor, lay, dy }   ht et dy en mm « papier »
 *   { k: 'dim', a, b, dir: 'h'|'v', off, s }   off en mm papier (positif : au-dessus / à droite)
 *   { k: 'brk', a, b }                         coupure (pieux tronqués)
 */
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const C = isNode ? require('./calc.js') : root.COMP;
  const api = factory(C);
  if (isNode) module.exports = api;
  else root.COMP = Object.assign(root.COMP || {}, api);
})(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';
  const fr = C.fr;
  const frn = (v) => {   // cotes comme sur les plans KLE (AutoCAD) : « .75 », « 1.50 », « .023 », point décimal
    v = +v; if (!Number.isFinite(v)) return String(v);
    const d = Math.abs(Math.round(v * 1000) - Math.round(v * 100) * 10) > 0 ? 3 : 2;
    return v.toFixed(d).replace(/^(-?)0\./, '$1.');
  };

  const poly = (P, pts, lay, closed) => P.push({ k: 'poly', pts, lay, closed: closed !== false });
  const line = (P, a, b, lay) => P.push({ k: 'poly', pts: [a, b], lay, closed: false });
  const rect = (P, x0, y0, x1, y1, lay) => poly(P, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], lay);
  const text = (P, p, s, o) => P.push(Object.assign({ k: 'text', p, s, ht: 2.5, anchor: 'middle', lay: 'texte', dy: 0 }, o || {}));
  const dim = (P, a, b, dir, off, s) => P.push({ k: 'dim', a, b, dir, off, s });

  /* étiquette de sélection (data-tag) des primitives ajoutées depuis l'indice i */
  const tagFrom = (P, i, t) => { for (let k = i; k < P.length; k++) if (!P[k].tag) P[k].tag = t; };
  const pickScale = (len, maxmm, list) => list.find((e) => len / e * 1000 <= maxmm) || list[list.length - 1];

  /* cercle (fourreaux, colonnes en plan) en polygone */
  const circ = (P, cx, cy, r, lay, nseg) => {
    const k = nseg || 14, pts = [];
    for (let i = 0; i < k; i++) { const a = i * 2 * Math.PI / k; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); }
    poly(P, pts, lay);
  };
  /* titre de vue à la manière des plans KLE : « COUPE TRANSVERSALE » souligné, « Ech : 1/50 » dessous */
  const title = (P, p, s, ech) => P.push({ k: 'title', p, s, sub: 'Ech:1/' + ech });
  /* repère avec ligne d'attache */
  let curEch = 50;   // échelle de la scène en cours (taille des flèches de repère)
  /* repère à la manière des plans : flèche pleine sur l'objet, trait, épaulement horizontal, texte */
  const leader = (P, from, to, s, anchor) => {
    const k = curEch / 1000, sd = anchor === 'end' ? -1 : 1, dx = from[0] - to[0], dy = from[1] - to[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
    const ah = 1.8 * k, aw = 0.4 * k, sh = [to[0] + sd * 3 * k, to[1]];
    line(P, from, to, 'lead'); line(P, to, sh, 'lead');
    poly(P, [from, [from[0] - ux * ah - uy * aw, from[1] - uy * ah + ux * aw], [from[0] - ux * ah + uy * aw, from[1] - uy * ah - ux * aw]], 'arrowF');
    text(P, [sh[0] + sd * 0.8 * k, sh[1]], s, { ht: 2.6, anchor: anchor || 'start', dy: -0.9, lay: 'note' });
  };

  /* ───────── Élévation (coupe longitudinale) ───────── */
  function elevScene(M, o) {
    const P = [], h = M.h, sec = M.sec, n = M.xs.length - 1, xs = M.xs, dab = M.dab, Ltot = M.Ltot, S = M.S;
    const ech = (o && o.ech) || pickScale(Ltot + 2 * dab + 24, 400, [50, 100, 150, 200, 250, 500, 1000, 2000]);
    const mm = (v) => v * ech / 1000;
    const ySeat = -(h + C.seatDrop(M.S, M.W));
    /* ouvrage hybride : hauteur de tablier propre à chaque module ; arase des appuis à la hauteur du module porté (le plus haut sur une pile de joint) */
    const HY = M.hyb || null, drop = C.seatDrop(M.S, M.W);
    const hAtJ = (j, side) => {
      if (!HY) return h;
      let L = HY.filter((m) => (side === 'G' ? m.b === j : side === 'D' ? m.a === j : false));
      if (!L.length) L = HY.filter((m) => m.a <= j && j <= m.b);
      return Math.max(...L.map((m) => m.h));
    };
    const ySeatJ = (j) => -(hAtJ(j) + drop);
    const T = M.T, fam = T.famille, rail = S.usage === 'rail';
    const yInner = fam === 'poutres' ? -sec.info.eh : fam === 'mixte' ? -sec.info.hs : null;

    // ── terrain naturel, remblais d'accès, talus perrés ──
    const xFo = (s) => {
      if (s.kind === 'pile') return s.x;
      const o = s.j === 0 ? -1 : 1, R = C.culeeProfil(s);
      return s.x + o * (R.uf != null ? R.uf + s.geo.mur.e / 2 : R.uc);
    };
    // tracé : altitude du dessus du tablier en x (repère local : dessus du tablier en y = 0, cisaillé à la fin)
    const TR = M.trace, tr0 = S.trace;
    const ZT = TR ? (x) => C.lrAt(tr0, tr0.pk0 + x) - TR.ep : () => 0;
    const tnS = (s) => (TR && TR.sup[s.j].TN != null ? TR.sup[s.j].TN - ZT(s.x) : ySeatJ(s.j) - s.H + 0.6);
    let tn = M.supports.map((s) => [xFo(s), tnS(s)]);
    const xL = -dab - 14, xR = Ltot + dab + 14;
    if (TR && TR.hasTN) { tn = []; for (let k = 0; k <= 80; k++) { const x = xL + (xR - xL) * k / 80; tn.push([x, C.tnAt(tr0, tr0.pk0 + x) - ZT(x)]); } }
    const yBot = Math.min.apply(null, M.supports.map((s) => ySeatJ(s.j) - s.H - (s.fo.mode === 'pieux' ? s.fo.e + s.fo.Lp : s.fo.e))) - 1.5;
    poly(P, [[xL, tn[0][1]]].concat(tn, [[xR, tn[tn.length - 1][1]], [xR, yBot], [xL, yBot]]), 'sol');
    line(P, [xL, tn[0][1]], tn[0], 'tn'); for (let i = 0; i < tn.length - 1; i++) line(P, tn[i], tn[i + 1], 'tn');
    line(P, tn[tn.length - 1], [xR, tn[tn.length - 1][1]], 'tn');
    M.supports.filter((s) => s.kind === 'culee').forEach((s) => {
      const o = s.j === 0 ? -1 : 1, g = s.geo, ytn = tnS(s), ySeat = ySeatJ(s.j);
      const back = s.x + o * (dab + 0.05 + g.egg), far = o < 0 ? xL : xR, yTop = -0.10;
      const yb = g.sommier ? ySeat - g.sommier.h : ytn;
      const xin = back - o * (g.sommier ? g.sommier.b : g.mur.e);
      if (g.type === 'enterree') {
        const dx = (yb - ytn) * 1.5;                   // talus 3/2 sous le chevêtre, perré
        poly(P, [[far, yTop], [back, yTop], [back, ySeat], [xin, ySeat], [xin, yb], [xin - o * dx, ytn], [far, ytn]], 'remblai');
        line(P, [xin, yb], [xin - o * dx, ytn], 'perre');
        text(P, [xin - o * dx * 0.55, (yb + ytn) / 2], 'Perré 3/2', { ht: 1.8, anchor: o < 0 ? 'start' : 'end', dy: 2, lay: 'note' });
      } else {                                          // culée remblayée : remblai contre le sommier, le gousset et le mur de front
        const R = C.culeeProfil(s), X = (u) => s.x + o * u;
        const bk = R.back.map((q) => [X(q[0]), ySeat + q[1]]).filter((q) => q[1] >= ytn - 1e-6);
        poly(P, [[far, yTop], [back, yTop]].concat(bk, [[X(R.uf + g.mur.e), ytn], [far, ytn]]), 'remblai');
      }
    });

    // ── tablier (vu) ──
    const i0 = P.length;
    const piece = (x0, x1, hm) => {
      const h = hm ? hm.h : M.h, sec = hm ? hm.sec : M.sec, fam = hm ? hm.T.famille : M.T.famille, yInner = fam === 'poutres' ? -sec.info.eh : fam === 'mixte' ? -sec.info.hs : null;
      if (fam === 'poutres') {
        rect(P, x0, 0, x1, yInner, 'vuB');
        rect(P, x0 + 0.02, yInner, x1 - 0.02, -h, 'vuB');
        line(P, [x0 + 0.02, -h + sec.info.ht], [x1 - 0.02, -h + sec.info.ht], 'vuT');   // dessus du talon
      } else if (fam === 'mixte') { rect(P, x0, 0, x1, yInner, 'vuB'); rect(P, x0 + 0.2, yInner, x1 - 0.2, -h, 'acier'); }
      else {
        rect(P, x0, 0, x1, -h, 'vuB');
        if (sec.info.lc > 0) line(P, [x0, -sec.info.er], [x1, -sec.info.er], 'vuT');       // naissance des encorbellements
        if (fam === 'prp') line(P, [x0 + 0.1, -h + 0.02], [x1 - 0.1, -h + 0.02], 'acierL');
      }
    };
    const mj = new Set((M.modules || []).slice(1).map((m) => m.a));   // piles de joint (tablier tronçonné en modules)
    if (HY) HY.forEach((hm) => {
      const fm = hm.T.famille, X0 = hm.a === 0 ? -dab : xs[hm.a] + 0.05, X1 = hm.b === n ? Ltot + dab : xs[hm.b] - 0.05;
      if (hm.cont || fm !== 'poutres') piece(X0, X1, hm);
      else for (let i = hm.a; i < hm.b; i++) piece(i === hm.a ? X0 : xs[i] + 0.03, i === hm.b - 1 ? X1 : xs[i + 1] - 0.03, hm);
      if (fm === 'poutres' && !hm.cont && S.tablier.dalleContinuite) for (let i = hm.a + 1; i < hm.b; i++) rect(P, xs[i] - 0.03, 0, xs[i] + 0.03, -hm.sec.info.eh, 'vuB');
      text(P, [(Math.max(X0, xs[hm.a]) + Math.min(X1, xs[hm.b])) / 2, -hm.h - 0.6], 'MODULE ' + (hm.k + 1) + ' — ' + hm.T.nom, { ht: 2.4, lay: 'note' });
    });
    else if (M.cont) (M.modules || [{ a: 0, b: n }]).forEach((m) => piece(m.a === 0 ? -dab : xs[m.a] + 0.05, m.b === n ? Ltot + dab : xs[m.b] - 0.05));
    else for (let i = 0; i < n; i++) piece(i === 0 ? -dab : xs[i] + 0.03, i === n - 1 ? Ltot + dab : xs[i + 1] - 0.03);
    if (!HY && fam === 'poutres' && !M.cont && S.tablier.dalleContinuite) for (let i = 1; i < n; i++) if (!mj.has(i)) rect(P, xs[i] - 0.03, 0, xs[i] + 0.03, yInner, 'vuB');
    mj.forEach((j) => { line(P, [xs[j], 0.9], [xs[j], 0.15], 'axeC'); text(P, [xs[j], 1.1], 'JOINT', { ht: 2.2, lay: 'note' }); });
    // corniche (bande sombre) et dispositif de retenue vus en élévation
    if (S.equip.corniches || rail) rect(P, -dab, 0.30, Ltot + dab, -Math.min(0.35, 0.4 * (HY ? Math.min(...HY.map((m) => m.h)) : h)), 'cornE');
    const yg = rail ? 1.40 : 1.05, stp = Math.max(2, Math.ceil(ech / 100));
    line(P, [-dab, yg], [Ltot + dab, yg], 'gc');
    for (let x = -dab; x <= Ltot + dab + 1e-6; x += stp) line(P, [x, 0.30], [x, yg], 'gcF');
    tagFrom(P, i0, 'tablier');

    // appareils d'appui et bossages
    M.lines.forEach((l) => {
      const hl = hAtJ(l.j, l.side === 'C' ? null : l.j === 0 ? 'D' : l.j === n ? 'G' : l.side);
      rect(P, l.x - 0.25, -hl, l.x + 0.25, -hl - 0.10, 'app');
      rect(P, l.x - 0.35, -hl - 0.10, l.x + 0.35, ySeatJ(l.j), 'vuB');
    });

    // ── appuis ──
    M.supports.forEach((s) => {
      const ySeat = ySeatJ(s.j), g = s.geo, yft = ySeat - s.H, i1 = P.length;
      let xf = s.x;
      if (s.kind === 'pile') {
        let yTopFut = ySeat;
        if (g.ch) { rect(P, s.x - g.ch.b / 2, ySeat, s.x + g.ch.b / 2, ySeat - g.ch.h, 'vuB'); yTopFut = ySeat - g.ch.h; }
        const fu = g.fut;
        if (fu.kind === 'voile' && fu.e1 && Math.abs(fu.e1 - fu.e) > 0.01) poly(P, [[s.x - fu.e / 2, yTopFut], [s.x + fu.e / 2, yTopFut], [s.x + fu.e1 / 2, yft], [s.x - fu.e1 / 2, yft]], 'vuB');
        else rect(P, s.x - (fu.kind === 'voile' || fu.kind === 'vy' ? fu.e : g.lx) / 2, yTopFut, s.x + (fu.kind === 'voile' || fu.kind === 'vy' ? fu.e : g.lx) / 2, yft, fu.kind === 'colonnes' ? colLay(fu) : 'vuB');
      } else {
        const o = s.j === 0 ? -1 : 1, R = C.culeeProfil(s), X = (q) => [s.x + o * q[0], ySeat + q[1]];
        R.seen.forEach((c) => poly(P, c.pts.map(X), c.lay === 'col' ? 'col' : c.lay === 'vuB' ? 'vuB' : 'vuL'));
        R.cut.forEach((c) => poly(P, c.pts.map(X), c.lay === 'prop' ? 'prop' : 'vuB'));
        xf = s.x + o * R.uc;
        if (g.gros > 0 && s.fo.mode === 'superficielle') rect(P, xf - s.fo.B / 2 - 0.5, yft - s.fo.e - 0.10, xf + s.fo.B / 2 + 0.5, yft - s.fo.e - 0.10 - g.gros, 'prop');
      }
      // fondation (coupée, hachurée) sur béton de propreté
      const f = s.fo;
      if (f.mode === 'superficielle') {
        rect(P, xf - f.B / 2, yft, xf + f.B / 2, yft - f.e, 'beton');
        rect(P, xf - f.B / 2 - 0.10, yft - f.e, xf + f.B / 2 + 0.10, yft - f.e - 0.10, 'prop');
      } else {
        const sansMassif = f.e === 0;
        const yb = sansMassif ? (s.geo.sommier ? ySeat - s.geo.sommier.h : yft) : yft - f.e;
        if (!sansMassif) {
          rect(P, xf - f.Lx / 2, yft, xf + f.Lx / 2, yb, 'beton');
          rect(P, xf - f.Lx / 2 - 0.10, yb, xf + f.Lx / 2 + 0.10, yb - 0.10, 'prop');
        }
        for (let r = 0; r < f.nr; r++) {
          const xp = xf + (r - (f.nr - 1) / 2) * f.s;
          rect(P, xp - f.D / 2, yb - (sansMassif ? 0 : 0.10), xp + f.D / 2, yb - f.Lp, 'pieu');
        }
      }
      // axe et repère d'appui
      line(P, [s.x, 1.6 + mm(4)], [s.x, yft - (f.mode === 'pieux' ? 0 : f.e + 0.3)], 'axe');
      text(P, [s.x, 1.6 + mm(6)], s.id, { ht: 3.2, lay: 'titre', bold: true });
      tagFrom(P, i1, s.id);
    });

    // ── cotes ──
    for (let i = 0; i < n; i++) { dim(P, [xs[i], 1.6], [xs[i + 1], 1.6], 'h', 10, frn(xs[i + 1] - xs[i])); P[P.length - 1].tag = 'T' + (i + 1); }
    if (n > 1) dim(P, [0, 1.6], [Ltot, 1.6], 'h', 18, frn(Ltot));
    const xh = n > 1 ? xs[1] * 0.3 : Ltot * 0.3;
    dim(P, [xh, 0], [xh, -h], 'v', 4, frn(h));
    M.supports.filter((s) => s.kind === 'pile').forEach((s) => {
      const xd = s.x + (s.geo.ch ? s.geo.ch.b : s.geo.lx) / 2;
      dim(P, [xd, ySeatJ(s.j)], [xd, ySeatJ(s.j) - s.H], 'v', 5, frn(s.H));
    });
    M.supports.forEach((s) => {
      const f = s.fo, yft = ySeatJ(s.j) - s.H;
      const lab = f.mode === 'pieux' ? f.n + ' pieux Ø' + fr(f.D, 2) + ' — L = ' + frn(f.Lp) : 'Semelle ' + fr(f.B, 2) + ' × ' + fr(f.L, 2) + ' × ' + fr(f.e, 2);
      text(P, [s.x, (f.mode === 'pieux' ? yft - (f.e || 0) - f.Lp : yft - f.e - 0.1)], lab, { ht: 2, dy: -4, lay: 'note' });
    });
    const yT = 1.6 + mm(n > 1 ? 38 : 30);
    title(P, [Ltot / 2, yT], 'COUPE LONGITUDINALE', ech);
    if (TR || (S.geo && S.geo.sondages && S.geo.sondages.length)) tracer(P, M, ZT, xL, xR, mm, ySeat, tn);
    return { P, ech, titre: 'COUPE LONGITUDINALE — échelle 1/' + ech, abs: !!TR };
  }

  /* passage en altitudes réelles (cisaillement y += Z(x)) puis habillage : cotes, PHE, gabarit, sondages, guitare */
  /* ───────── Plans de coffrage KLE (PRO2334 0003) : vues de la pile type ─────────
     cl : coupe longitudinale ; cf : coupe sur fûts ; som : chevêtre (« sommier ») en vue en plan. Échelle 1/50. */
  const f2c = (v) => frn(v), f3c = (v) => Math.abs(v).toFixed(3).replace(/^0\./, '.');
  function cofPile(M, id) {
    const sp = M.supports.find((x) => x.id === id); if (!sp || sp.kind !== 'pile' || !sp.geo.fut || sp.geo.fut.kind !== 'colonnes' || !sp.geo.ch || sp.geo.ch.kind !== 'chevetre') return null;   // planche KLE : piles à fûts et chevêtre
    curEch = 50;
    const g = sp.geo, f0 = sp.fo, pz = f0.mode === 'pieux', f = pz ? Object.assign({}, f0, { B: f0.Lx, L: f0.Ly, e: f0.e > 0 ? f0.e : 1.5, split: null }) : f0, ch = g.ch || { b: 2.6, h: 1.5, L: M.W }, fut = g.fut, sec = M.sec, S = M.S;
    const piles = M.supports.filter((q) => q.kind === 'pile'), oth = piles.filter((q) => Math.abs(q.H - sp.H) > 0.01);
    const hF = sp.H - ch.h, D = fut.b || fut.D, mm = (v) => v * 50 / 1000;
    const dh = (P, x1, x2, y, yl, s_) => dim(P, [x1, y], [x2, y], 'h', (yl - y) * 20, s_ == null ? f2c(x2 - x1) : s_);
    const dv = (P, x, y1, y2, xl, s_) => dim(P, [x, y1], [x, y2], 'v', (xl - x) * 20, s_ == null ? f2c(Math.abs(y2 - y1)) : s_);
    const out = {};
    // ── COUPE LONGITUDINALE ──
    {
      const P = [], b = ch.b, h = ch.h, yS = 0, yC = -h, yF = yC - hF, yB = yF - f.e, ea = b / 2 - 0.45, rd = g.redan;
      rect(P, -b / 2, yS, b / 2, yC, 'hachP');
      if (rd) line(P, [-b / 2, yC + rd.h], [b / 2, yC + rd.h], 'note');
      [-1, 1].forEach((sg) => { const x = sg * ea; rect(P, x - 0.36, yS, x + 0.36, yS + 0.07, 'vuB'); rect(P, x - 0.18, yS + 0.07, x + 0.18, yS + 0.17, 'vuB'); rect(P, x - 0.36, yS + 0.17, x + 0.36, yS + 0.27, 'vuB'); line(P, [x, yS + 0.05], [x, yS - 0.6], 'vuT'); });
      rect(P, -D / 2, yC, D / 2, yF, 'vuB');
      for (let y = yC - 1; y > yF + 0.05; y -= 1) { line(P, [-D / 2, y], [D / 2, y], 'rain'); line(P, [-D / 2, y - 0.05], [D / 2, y - 0.05], 'rain'); }
      rect(P, -f.B / 2, yF, f.B / 2, yB, 'hachP'); rect(P, -f.B / 2 - 0.1, yB, f.B / 2 + 0.1, yB - 0.1, 'vuB');
      if (pz) { const xs_ = Array.from({ length: f0.nr || 1 }, (_, q) => (q - ((f0.nr || 1) - 1) / 2) * (f0.s || 3)); xs_.forEach((x) => { rect(P, x - f0.D / 2, yB, x + f0.D / 2, yB - 5, 'col'); P.push({ k: 'poly', pts: Array.from({ length: 9 }, (_, q) => [x - f0.D / 2 + q * f0.D / 8, yB - 5 + 0.1 * Math.sin(q * Math.PI / 4)]), lay: 'brkO', closed: false }); });
        dim(P, [xs_[0] - f0.D / 2, yB - 3], [xs_[0] + f0.D / 2, yB - 3], 'h', 0, 'Ø' + f2c(f0.D)); dim(P, [-f.B / 2 - 1.2, yB], [-f.B / 2 - 1.2, yB - 5], 'v', 0, 'H_PIEUX=' + fr(f0.Lp, 0) + 'm'); }
      line(P, [0, yS + 0.6], [0, yB - 0.7], 'axeC');
      dh(P, -b / 2, -ea, yS + 0.3, yS + 1.55, '.45'); dh(P, -ea, ea, yS + 0.3, yS + 1.55); dh(P, ea, b / 2, yS + 0.3, yS + 1.55, '.45');
      dh(P, -ea, 0, yS + 0.3, yS + 0.95, f2c(ea)); dh(P, 0, ea, yS + 0.3, yS + 0.95, f2c(ea));
      dh(P, -b / 2, b / 2, yC, yC - 1.0);
      dh(P, -D / 2, D / 2, yF, yF + 0.75);
      dh(P, -f.B / 2, f.B / 2, yB - 0.1, yB - 1.5);
      const xr = f.B / 2 + 0.95;
      dv(P, b / 2, yS, yC, xr); dv(P, b / 2, yC, yF, xr); dv(P, f.B / 2, yF, yB, xr);
      for (let y = yC, k = 0; y > yF + 1e-6; y -= 1, k++) dv(P, -D / 2, y, Math.max(yF, y - 1), -D / 2 - 0.45, f2c(Math.min(1, y - yF)));
      leader(P, [D / 2 - 0.15, yC - 4.05], [D / 2 + 0.6, yC - 4.05], 'Rainure :');
      text(P, [D / 2 + 0.9, yC - 4.05], '+ 5cm largeur', { ht: 2.4, anchor: 'start', dy: -4.2, lay: 'note' });
      text(P, [D / 2 + 0.9, yC - 4.05], '+ 3cm de profondeur', { ht: 2.4, anchor: 'start', dy: -7.6, lay: 'note' });
      dv(P, D / 2 - 0.15, yC - 3.0, yC - 3.05, D / 2 - 0.15, '.05');
      if (oth.length) leader(P, [xr + 0.35, (yC + yF) / 2 + 0.3], [xr + 0.9, (yC + yF) / 2 - 0.3], oth.map((q) => fr(q.H - ch.h, 0) + 'm pour ' + q.id).join(', '));
      title(P, [0, yS + 3.0], 'COUPE LONGITUDINALE', 50);
      out.cl = { P, ech: 50, titre: 'COUPE LONGITUDINALE' };
    }
    // ── COUPE SUR FUTS ──
    {
      const P = [], cs = f.split ? f.split.centers : [0], Bf = f.B, Lf = f.L, xs = (fut.pos || []).slice().sort((a, b) => a - b);
      cs.forEach((c, k) => {
        rect(P, c - Lf / 2 - 0.08, -Bf / 2 - 0.08, c + Lf / 2 + 0.08, Bf / 2 + 0.08, 'vuT');
        rect(P, c - Lf / 2, -Bf / 2, c + Lf / 2, Bf / 2, 'vuB');
        line(P, [c, -Bf / 2], [c, Bf / 2], 'axeC');
        const cx = xs.filter((x) => Math.abs(x - c) < Lf / 2);
        cx.forEach((x) => rect(P, x - D / 2, -D / 2, x + D / 2, D / 2, 'hachP'));
        if (pz) for (let r_ = 0; r_ < (f0.m || 1); r_++) for (let q = 0; q < (f0.nr || 1); q++) circ(P, c - Lf / 2 + (Lf - ((f0.m || 1) - 1) * (f0.sy || f0.s || 3)) / 2 + r_ * (f0.sy || f0.s || 3), (q - ((f0.nr || 1) - 1) / 2) * (f0.s || 3), f0.D / 2, 'zoneO', 24);
        if (cx.length) {
          const a0 = Math.min(...cx) - D / 2, a1 = Math.max(...cx) + D / 2, yt = Bf / 2 + 0.75;
          dh(P, c - Lf / 2, a0, Bf / 2, yt); dh(P, a0, a1, Bf / 2, yt); dh(P, a1, c + Lf / 2, Bf / 2, yt);
          const r = [a0]; cx.forEach((x, q) => { if (q) r.push(cx[q - 1] + D / 2, x - D / 2); }); r.push(a1); const rr = [a0, cx[0] + D / 2]; for (let q = 1; q < cx.length; q++) rr.push(cx[q] - D / 2, cx[q] + D / 2);
          for (let q = 0; q < rr.length - 1; q++) dh(P, rr[q], rr[q + 1], D / 2, D / 2 + 2.25 - D / 2);
          dh(P, a0, a1, -D / 2, -D / 2 - 0.8);
          const xe = k === 0 ? c - Lf / 2 - 1.4 : c + Lf / 2 + 1.4;
          dv(P, k === 0 ? c - Lf / 2 : c + Lf / 2, Bf / 2, D / 2, xe); dv(P, k === 0 ? c - Lf / 2 : c + Lf / 2, D / 2, -D / 2, xe); dv(P, k === 0 ? c - Lf / 2 : c + Lf / 2, -D / 2, -Bf / 2, xe);
          dv(P, k === 0 ? c + Lf / 2 : c - Lf / 2, Bf / 2, -Bf / 2, k === 0 ? c + Lf / 2 + 1.35 : c - Lf / 2 - 1.35);
        }
        dh(P, c - Lf / 2, c + Lf / 2, -Bf / 2, -Bf / 2 - 1.3);
      });
      if (cs.length > 1) { const i0 = xs.filter((x) => x < 0), i1 = xs.filter((x) => x > 0); if (i0.length && i1.length) dh(P, Math.max(...i0) + D / 2, Math.min(...i1) - D / 2, -D / 2, -D / 2 - 0.8); }
      const xL = Math.min(...cs) - Lf / 2 - 3.5, xR = Math.max(...cs) + Lf / 2 + 3.5;
      line(P, [xL, 0], [xR, 0], 'axeC'); line(P, [0, Bf / 2 + 0.9], [0, -Bf / 2 - 2.2], 'axeC');
      title(P, [0, Bf / 2 + 2.2], 'COUPE SUR FUTS', 50);
      out.cf = { P, ech: 50, titre: 'COUPE SUR FUTS' };
    }
    // ── CHEVÊTRE : VUE EN PLAN ──
    {
      const P = [], L = ch.L, b = ch.b, j = sec.jumeaux ? sec.joint / 2 : 0, bx = sec.bear, ea = b / 2 - 0.45, eh = 0.575;
      (j ? [[-L / 2, -j], [j, L / 2]] : [[-L / 2, L / 2]]).forEach(([a, c]) => rect(P, a, -b / 2, c, b / 2, 'vuB'));
      [-ea, 0, ea].forEach((y) => line(P, [-L / 2, y], [L / 2, y], 'axeC'));
      line(P, [0, b / 2 + 0.6], [0, -b / 2 - 2.2], 'axeC');
      const deck = (x) => (j && x > 0 ? 1 : 0), nb = (x, d) => bx.some((q) => q !== x && deck(q) === deck(x) && Math.sign(q - x) === d && Math.abs(q - x) < 4);
      const mid = (a) => (bx[a] + bx[a + 1]) / 2, nh = Math.floor(bx.length / 2), buts = j ? [mid(Math.max(0, Math.floor((nh - 1) / 2))), mid(Math.min(bx.length - 2, nh + Math.floor((nh - 1) / 2)))] : [mid(Math.floor((bx.length - 1) / 2))];
      bx.forEach((x) => [-ea, ea].forEach((y) => {
        rect(P, x - 0.30, y - 0.30, x + 0.30, y + 0.30, 'vuB'); rect(P, x - 0.18, y - 0.18, x + 0.18, y + 0.18, 'app2');
        [-1, 1].forEach((d) => { if (nb(x, d)) rect(P, x + d * eh - 0.13, y - 0.13, x + d * eh + 0.13, y + 0.13, 'verin'); });
        line(P, [x, y - 0.3], [x, y + 0.3], 'axeC');
      }));
      (M.T.famille === 'poutres' ? buts : []).filter((xb) => isFinite(xb)).forEach((xb, q, B_) => {
        q = q === B_.length - 1 ? buts.length - 1 : -1;
        rect(P, xb - 0.67, -1.10, xb + 0.67, 1.10, 'vuB');
        const k = bx.findIndex((v, n) => n < bx.length - 1 && v < xb && bx[n + 1] > xb), x1 = bx[k] - eh - 0.13, x2 = bx[k + 1] + eh + 0.13;
        poly(P, [[x1, -ea], [x1, ea], [xb - 0.67, ea], [xb - 0.67, -ea]], 'zoneO', true); poly(P, [[xb + 0.67, -ea], [xb + 0.67, ea], [x2, ea], [x2, -ea]], 'zoneO', true);
        dh(P, xb - 0.67, xb + 0.67, -0.45, -0.45, '1.34'); dv(P, xb + 0.4, 1.10, -1.10, xb + 0.4, '2.20');
        dv(P, xb, b / 2, 1.10, xb, '.20'); dv(P, xb, -1.10, -b / 2, xb, '.20');
        if (q === buts.length - 1) { leader(P, [xb + 0.67, 1.1], [xb + 1.6, b / 2 + 1.0], 'Butée de sécurité'); text(P, [xb + 1.75, b / 2 + 1.0], '(et non blocage)', { ht: 2.4, anchor: 'start', dy: -3.6, lay: 'note' }); }
      });
      const x0 = bx[0]; leader(P, [x0 + eh, ea + 0.13], [x0 - 0.6, b / 2 + 1.0], 'BOSSAGE DE VERINAGE', 'end');
      { const xq = bx[Math.max(0, bx.length - 3)]; leader(P, [xq, -ea - 0.3], [xq - 1.0, -b / 2 - 0.9], 'Bossages :'); ['Voir dimensions', 'sur plan des', 'equipements'].forEach((t_, n) => text(P, [xq - 1.0, -b / 2 - 0.9], t_, { ht: 2.2, anchor: 'start', dy: -3.4 * (n + 1), lay: 'note' })); }
      dv(P, -L / 2, b / 2, -b / 2, -L / 2 - 0.6);
      const xr = L / 2 + 0.6; dv(P, L / 2, b / 2, ea, xr, '.45'); dv(P, L / 2, ea, 0, xr); dv(P, L / 2, 0, -ea, xr); dv(P, L / 2, -ea, -b / 2, xr, '.45');
      const yb = -b / 2 - 2.2, ch_ = [-L / 2].concat(bx, j ? [-j, j] : [], [L / 2]).sort((a, c) => a - c);
      for (let q = 0; q < ch_.length - 1; q++) if (ch_[q + 1] - ch_[q] > 0.05) dh(P, ch_[q], ch_[q + 1], -b / 2, yb, f3c(ch_[q + 1] - ch_[q]));
      if (bx.length > 1) { const y_ = -b / 2 - 0.55, x1 = bx[0], x2 = bx[1]; dh(P, x1, x1 + eh, -b / 2, y_, '.575'); dh(P, x1 + eh, x2 - eh, -b / 2, y_, f3c(x2 - x1 - 2 * eh)); dh(P, x2 - eh, x2, -b / 2, y_, '.575'); }
      title(P, [0, b / 2 + 2.4], (S.usage === 'rail' ? 'CHEVETRE' : 'SOMMIER') + ' : VUE EN PLAN', 50);
      out.som = { P, ech: 50, titre: 'SOMMIER : VUE EN PLAN' };
    }
    return out;
  }

  /* ───────── Plans de coffrage KLE (PRO2334 0004 pl1/pl2) : vues d'une culée enterrée à talon ─────────
     cl : coupe longitudinale ; cp : coupe sur pieux / sur fûts ; som : sommier en vue en plan. Échelle 1/50. */
  function cofCulee(M, id) {
    const sp = M.supports.find((x) => x.id === id); if (!sp || sp.kind !== 'culee') return null;
    const g = sp.geo, f0 = sp.fo, pzM = f0.mode === 'pieux' && f0.e > 0, f = pzM ? Object.assign({}, f0, { B: f0.Lx, L: f0.Ly }) : f0, so = g.sommier; if (!so || !(g.tal > 0)) return null;
    curEch = 50;
    const S = M.S, sec = M.sec, W = M.W, j = sec.jumeaux ? sec.joint / 2 : 0, o = sp.j === 0 ? -1 : 1;   // C0 : tablier à droite ; dernière culée : à gauche
    const dh = (P, x1, x2, y, yl, s_) => dim(P, [Math.min(x1, x2), y], [Math.max(x1, x2), y], 'h', (yl - y) * 20, s_ == null ? f2c(Math.abs(x2 - x1)) : s_);
    const dv = (P, x, y1, y2, xl, s_) => dim(P, [x, y1], [x, y2], 'v', (xl - x) * 20, s_ == null ? f2c(Math.abs(y2 - y1)) : s_);
    const pieux = f.mode === 'pieux' && !(f.e > 0), col = g.colonnes, b = so.b, hs = so.h, egg = g.egg, nez = g.nez || 0, tal = g.tal, ea = Math.max(0.3, b - (g.dab + 0.05 + nez) - egg - tal);
    const hgg = g.hgg, hE = S.usage === 'rail' ? hgg : hgg - 0.025 * W / 2, out = {};
    // repère longitudinal : u = 0 axe des appareils, u > 0 vers le remblai ; X(u) = −o·u pour mettre le tablier du côté de l'ouvrage
    const X = (u) => o * u, uF = -ea, uG = b - ea - tal - egg, uB = b - ea - tal, uT = b - ea;
    // ── COUPE LONGITUDINALE ──
    const f2r = (v) => (Math.round(v * 100 + 1e-6) / 100).toFixed(2).replace(/^0\./, '.');
    const clv = (mr) => {
      const hgg = mr ? hE : g.hgg, P = [];
      poly(P, [[X(uF), 0], [X(uT), 0], [X(uT), -hs], [X(uF), -hs]], 'hachP');
      line(P, [X(uF), -0.35], [X(uT), -0.35], 'note');
      poly(P, nez > 0 ? [[X(uG - nez), hgg], [X(uB), hgg], [X(uB), 0], [X(uG), 0], [X(uG), hgg - 0.8], [X(uG - nez), hgg - 0.6]] : [[X(uG), hgg], [X(uB), hgg], [X(uB), 0], [X(uG), 0]], 'hachP');
      if (g.dt && !mr) { const L = g.dt.L, d = 0.05 * L; poly(P, [[X(uB), 0.30], [X(uB + L), 0.30 - d], [X(uB + L), -d], [X(uB), 0]], 'hachP'); poly(P, [[X(uB), -0.06], [X(uB + L + 0.1), -d - 0.06], [X(uB + L + 0.1), -d]], 'vuT', false);
        dh(P, X(uB), X(uB + L), 0.6, 1.2, f2c(L)); dv(P, X(uB + L), 0.30 - d, -d, X(uB + L) + o * 0.6, '.30'); }
      rect(P, -0.36, 0, 0.36, 0.07, 'vuB'); rect(P, -0.18, 0.07, 0.18, 0.15, 'vuB'); rect(P, -0.36, 0.15, 0.36, 0.22, 'vuB');
      let yb;
      if (pieux) {
        const Lv = 6.0, yw = -hs - 4.0; rect(P, -f.D / 2, -hs, f.D / 2, -hs - Lv, 'col'); yb = -hs - Lv;
        [1, -1].forEach((sg) => P.push({ k: 'poly', pts: Array.from({ length: 17 }, (_, n) => [-f.D / 2 + n * f.D / 16, yw + sg * 0.11 * Math.abs(Math.sin(n * Math.PI / 8))]), lay: 'brkO', closed: false }));
        dh(P, -f.D / 2, f.D / 2, -hs - 3.0, -hs - 3.0, 'Ø' + f2c(f.D));
        if (!mr) dv(P, X(uF), -hs, yb, X(uF) - o * 3.4, 'H_PIEUX=' + fr(f.Lp, 0) + 'm');
        const c = [X(uF), -f.D / 2, 0, f.D / 2, X(uT)].sort((p_, q_) => p_ - q_); for (let k = 0; k < 4; k++) dh(P, c[k], c[k + 1], -hs, -hs - 0.3);
      } else if (!col) {   // semelle directement sous le sommier
        const e = f.e || 1.5, gb = g.gros || 0, yF = -hs; yb = yF - e - gb;
        rect(P, -f.B / 2 + X(uT - b / 2) * 0, yF, f.B / 2, yF - e, 'hachP');
        if (gb > 0) { rect(P, -f.B / 2 - 0.5, yF - e, f.B / 2 + 0.5, yF - e - gb, 'gros'); text(P, [0, yF - e - gb * 0.75], 'GROS BETON', { ht: 2.4, lay: 'note' }); }
        dh(P, -f.B / 2, f.B / 2, yF - e, yF - e - 0.8); dv(P, -f.B / 2, yF, yF - e, -f.B / 2 - 1.0);
      } else if (col) {
        const bp = col.D, yF = -sp.H, e = f.e || 1.5, gb = g.gros || 0;
        rect(P, -bp / 2, -hs, bp / 2, yF, 'vuB');
        rect(P, -f.B / 2, yF, f.B / 2, yF - e, 'hachP'); if (gb > 0) { rect(P, -f.B / 2 - 0.5, yF - e, f.B / 2 + 0.5, yF - e - gb, 'gros'); text(P, [0, yF - e - gb * 0.75], 'GROS BETON', { ht: 2.4, lay: 'note' });
          dh(P, -f.B / 2 - 0.5, -f.B / 2, yF - e, yF - e - 0.4, '.50'); dh(P, f.B / 2, f.B / 2 + 0.5, yF - e, yF - e - 0.4, '.50'); }
        dh(P, -f.B / 2, f.B / 2, yF - e, yF - e - 0.8);
        dh(P, -bp / 2, bp / 2, -hs - 3.0, -hs - 3.0);
        const c = [X(uF), -bp / 2, 0, bp / 2, X(uT)].sort((p_, q_) => p_ - q_); for (let k = 0; k < 4; k++) dh(P, c[k], c[k + 1], -hs, -hs - 0.3);
        yb = yF - e - gb;
        if (pzM) { const xs_ = Array.from({ length: f0.nr || 1 }, (_, q) => (q - ((f0.nr || 1) - 1) / 2) * (f0.s || 3)); xs_.forEach((x) => { rect(P, x - f0.D / 2, yb, x + f0.D / 2, yb - 2.5, 'col'); P.push({ k: 'poly', pts: Array.from({ length: 9 }, (_, q) => [x - f0.D / 2 + q * f0.D / 8, yb - 2.5 + 0.1 * Math.sin(q * Math.PI / 4)]), lay: 'brkO', closed: false }); }); dh(P, xs_[0] - f0.D / 2, xs_[0] + f0.D / 2, yb - 1.5, yb - 1.5, 'Ø' + f2c(f0.D)); yb -= 2.5; }
        const xl = -o * (f.B / 2 + 0.5 + 1.6); dv(P, xl + o * 0.5, -hs, yF, xl); dv(P, xl + o * 0.5, yF, yF - e, xl); if (gb > 0) dv(P, xl + o * 0.5, yF - e, yF - e - gb, xl);
      }
      dh(P, X(uF), X(uT), -hs, -hs - 1.6, f2c(b));
      { const c = [uF, 0, uG, uB, uT].map(X).sort((p_, q_) => p_ - q_); for (let k = 0; k < 4; k++) dh(P, c[k], c[k + 1], -0.35, -0.35); }
      if (nez > 0) { dh(P, 0, X(uG - nez), hgg, hgg + 0.6); dh(P, X(uG - nez), X(uB), hgg, hgg + 0.6); const xn = X(uG - nez) + o * 0.6; dv(P, X(uG - nez), hgg, hgg - 0.6, xn, '.60'); dv(P, X(uG - nez), hgg - 0.6, hgg - 0.8, xn, '.20'); }
      const xv = col && !pieux ? -o * (f.B / 2 + 0.5 + 1.6) : X(uF) - o * 2.6;
      if (!mr) { dv(P, X(uG), hgg, 0, xv, 'VAR : ' + f2r(hE) + ' à ' + f2r(g.hgg)); dv(P, X(uF), 0, -hs, xv); }
      else {   // mur en retour suspendu vu de côté : 5.00 depuis l'arrière du garde-grève, .90 en about, biais jusqu'au pied arrière du sommier
        const rt = g.retours, Lm = rt.L || 5, h2 = rt.h2 || 0.9;
        P.push({ k: 'poly', pts: [[X(uB), hgg], [X(uB + Lm), hgg], [X(uB + Lm), hgg - h2], [X(uT), -hs]], lay: 'vuT', closed: false });
        dh(P, X(uB + Lm), X(uB), hgg, hgg + 0.6, f2r(Lm));
        const xm = X(uB + Lm) + o * 0.5; dv(P, X(uB + Lm), hgg, hgg - h2, xm, f2r(h2)); dv(P, X(uB + Lm), hgg - h2, -hs, xm, f2r(hgg - h2 + hs));
        const x2 = X(uF) - o * 2.0; dv(P, X(uF), hgg, 0, x2, f2r(hgg)); dv(P, X(uF), 0, -hs, x2, f2r(hs)); dv(P, X(uF), hgg, -hs, x2 - o * 1.2, f2r(hgg + hs));
      }
      line(P, [0, 1.6], [0, (yb || -hs - 6) - 0.3], 'axeC');
      title(P, [mr ? X(uB + 2.5) : 0, hgg + 2.6], mr ? 'MUR EN RETOUR : ELEVATION COTE BAS' : 'COUPE LONGITUDINALE', 50);
      return P;
    };
    out.cl = { P: clv(false), ech: 50, titre: 'COUPE LONGITUDINALE' };
    if (g.retours && g.retours.mode !== 'aucun') out.mre = { P: clv(true), ech: 50, titre: 'MUR EN RETOUR : ELEVATION COTE BAS' };
    // ── COUPE SUR PIEUX / SUR FÛTS ──
    {
      const P = [], Lc = so.L || W, halves = j ? [[-Lc / 2, -j], [j, Lc / 2]] : [[-Lc / 2, Lc / 2]];
      if (pieux) {
        const ys = (f.ys || []).slice().sort((p_, q_) => p_ - q_);
        ys.forEach((y) => { circ(P, y, 0, f.D / 2, 'hachP', 32); line(P, [y, -f.D / 2], [y, f.D / 2], 'axeC'); });
        (j ? [-(Lc / 2 + j) / 2, (Lc / 2 + j) / 2] : []).forEach((m) => line(P, [m, 4.2], [m, -4.2], 'axeC'));
        if (ys.length) { const yN = ys[ys.length - 1]; leader(P, [yN - 0.1, f.D / 2], [yN - 1.0, f.D / 2 + 0.4], 'PIEU COTE NORD', 'end'); }
        line(P, [-Lc / 2 - 0.5, 0], [Lc / 2 + 0.5, 0], 'axeC'); line(P, [0, 5.2], [0, -5.2], 'axeC');
        { const r = [-Lc / 2].concat(ys, [Lc / 2]); for (let k = 0; k < r.length - 1; k++) dh(P, r[k], r[k + 1], -0.9, -0.9); }
        if (ys.length > 2) { const c_ = Math.cos(0.44) * f.D / 2, s_ = Math.sin(0.44) * f.D / 2; line(P, [ys[2] - c_, -s_], [ys[2] + c_, s_], 'cote'); text(P, [ys[2] - 0.05, 0.12], f2c(f.D), { ht: 2.5, lay: 'note', rot: -25 }); }
        title(P, [0, 6.4], 'COUPE SUR PIEUX', 50);
      } else if (col) {
        const Bf = f.B, gb = g.gros || 0, xs = (col.pos || []).slice().sort((p_, q_) => p_ - q_), bc = col.section === 'rect' ? col.b : col.D, dl = col.D;
        if (gb > 0) { rect(P, -f.L / 2 - 0.5, -Bf / 2 - 0.5, f.L / 2 + 0.5, Bf / 2 + 0.5, 'gros'); }
        halves.forEach(([a, c]) => rect(P, a, -Bf / 2, c, Bf / 2, 'vuB'));
        xs.forEach((x) => { rect(P, x - bc / 2, -dl / 2, x + bc / 2, dl / 2, 'hachP'); line(P, [x, -dl / 2], [x, dl / 2], 'axeC'); });
        line(P, [-f.L / 2, 0], [f.L / 2, 0], 'axeC'); line(P, [0, Bf / 2 + 0.9], [0, -Bf / 2 - 1.6], 'axeC');
        halves.forEach(([a, c]) => { const m = (a + c) / 2; line(P, [m, Bf / 2], [m, -Bf / 2], 'axeC'); const r = [a].concat(xs.filter((x) => x > a && x < c), [c]); for (let k = 0; k < r.length - 1; k++) dh(P, r[k], r[k + 1], -dl / 2 - 0.75, -dl / 2 - 0.75); dh(P, a, c, -Bf / 2, -Bf / 2 - 0.5); });
        if (xs.length > 5) { const x = xs[5]; dh(P, x - bc / 2, x + bc / 2, dl / 2, dl / 2 + 0.85); dv(P, x - bc / 2, dl / 2, -dl / 2, x - bc / 2 - 0.6); }
        dv(P, -f.L / 2, Bf / 2, 0, -f.L / 2 - 1.0); dv(P, -f.L / 2, 0, -Bf / 2, -f.L / 2 - 1.0);
        if (j) dh(P, -j, j, -Bf / 2 + 0.8, -Bf / 2 + 0.8, f2c(2 * j));
        title(P, [0, Bf / 2 + 1.9], 'COUPE SUR FUTS', 50);
      }
      out.cp = P.length ? { P, ech: 50, titre: pieux ? 'COUPE SUR PIEUX' : 'COUPE SUR FUTS' } : null;
    }
    // ── SOMMIER : VUE EN PLAN ── (avant du sommier en haut, remblai et dalles de transition en bas)
    {
      const P = [], L = so.L || W, bx = sec.bear, eh = 0.575, yT = b / 2, yA = yT - ea, yG = -b / 2 + tal + egg, yGb = -b / 2 + tal, yBk = -b / 2;
      (j ? [[-L / 2, -j], [j, L / 2]] : [[-L / 2, L / 2]]).forEach(([a, c]) => { rect(P, a, yT, c, yBk, 'vuB'); rect(P, a, yG, c, yGb, 'hachP'); });
      line(P, [-L / 2, yA], [L / 2, yA], 'axeC'); line(P, [0, yT + 3.0], [0, yBk - 6.5], 'axeC');
      const deck = (x) => (j && x > 0 ? 1 : 0), nb = (x, d) => bx.some((q) => q !== x && deck(q) === deck(x) && Math.sign(q - x) === d && Math.abs(q - x) < 4);
      const mid = (a) => (bx[a] + bx[a + 1]) / 2, nh = Math.floor(bx.length / 2), buts = j ? [mid(Math.max(0, Math.floor((nh - 1) / 2))), mid(Math.min(bx.length - 2, nh + Math.floor((nh - 1) / 2)))] : [mid(Math.floor((bx.length - 1) / 2))];
      const supY = pieux ? (f.ys || []) : col ? (col.pos || []) : [];
      supY.forEach((y) => { if (pieux) circ(P, y, yA, f.D / 2, 'zoneO', 28); else rect(P, y - (col.section === 'rect' ? col.b : col.D) / 2, yA - col.D / 2 + 0.0, y + (col.section === 'rect' ? col.b : col.D) / 2, yA + col.D / 2 - 0.0, 'zoneO'); });
      bx.forEach((x) => { rect(P, x - 0.30, yA - 0.30, x + 0.30, yA + 0.30, 'vuB'); rect(P, x - 0.18, yA - 0.18, x + 0.18, yA + 0.18, 'app2'); [-1, 1].forEach((d) => { if (nb(x, d)) rect(P, x + d * eh - 0.13, yA - 0.13, x + d * eh + 0.13, yA + 0.13, 'verin'); }); line(P, [x, yA - 0.6], [x, yA + 0.6], 'axeC'); });
      buts.filter((xb) => isFinite(xb) && M.T.famille === 'poutres').forEach((xb, q, B_) => { q = q === B_.length - 1 ? buts.length - 1 : q; rect(P, xb - 0.67, yA + 0.75, xb + 0.67, yA - 0.75, 'vuB'); dh(P, xb - 0.67, xb + 0.67, yA + 0.2, yA + 0.2, '1.34'); dv(P, xb + 0.3, yA + 0.75, yA - 0.75, xb + 0.3, '1.50'); dv(P, xb - 0.3, yT, yA + 0.75, xb - 0.3, '.20'); dv(P, xb - 0.3, yA - 0.75, yG, xb - 0.3, '.20');
        if (q === buts.length - 1) { leader(P, [xb + 0.67, yA + 0.75], [xb + 1.4, yT + 0.9], 'Butée de sécurité'); text(P, [xb + 1.55, yT + 0.9], '(et non blocage)', { ht: 2.4, anchor: 'start', dy: -3.6, lay: 'note' }); } });
      if (bx.length) { const xq = bx[bx.length > 4 ? 3 : 0]; leader(P, [xq - eh, yA + 0.13], [xq - 1.4, yT + 0.9], 'BOSSAGE DE VERINAGE', 'end'); }
      if (bx.length) { const x0 = bx[0]; leader(P, [x0 - 0.3, yA + 0.3], [x0 - 1.3, yT + 1.4], 'Bossages :', 'end'); ['Voir dimensions', 'sur plan des', 'equipements'].forEach((t_, n) => text(P, [x0 - 2.6, yT + 1.4], t_, { ht: 2.2, anchor: 'start', dy: -3.4 * (n + 1), lay: 'note' })); }
      // dalles de transition et murs en retour suspendus (vus)
      const em = g.retours.e || 0.5, Lmr = g.retours.L || 5, Ldt = g.dt ? g.dt.L : 0, yD = yG;
      [-1, 1].forEach((sg) => rect(P, sg * L / 2, yG, sg * (L / 2 - em), yG - Lmr - 0.3, 'vuB'));
      if (Ldt > 0) {
        (j ? [[-L / 2 + em + 0.8, -j - 0.2], [j + 0.2, L / 2 - em - 0.8]] : [[-L / 2 + em + 0.8, L / 2 - em - 0.8]]).forEach(([a, c]) => {
          rect(P, a, yD, c, yD - Ldt, 'vuB'); text(P, [(a + c) / 2, yD - Ldt / 2], 'DALLE DE TRANSITION', { ht: 2.8, lay: 'note' }); dh(P, a, c, yD - Ldt, yD - Ldt - 0.6);
        });
        dh(P, -L / 2 + em, -L / 2 + em + 0.8, yD - Ldt / 2 - 1.2, yD - Ldt / 2 - 1.2, '.80'); dh(P, L / 2 - em - 0.8, L / 2 - em, yD - Ldt / 2 - 1.2, yD - Ldt / 2 - 1.2, '.80');
        if (j) { dh(P, -j - 0.2, -j, yD - 0.25, yD - 0.6, '.20'); dh(P, j, j + 0.2, yD - 0.25, yD - 0.6, '.20'); dh(P, -j, j, yD - 0.9, yD - 1.1, f2c(2 * j)); }
      }
      [-1, 1].forEach((sg) => dh(P, sg * L / 2, sg * (L / 2 - em), yG - Lmr - 0.3, yG - Lmr - 0.9, f2c(em)));
      dv(P, -L / 2, yT, yBk, -L / 2 - 0.9);
      const xr = L / 2 + 0.9; dv(P, L / 2, yT, yA, xr); dv(P, L / 2, yA, yG, xr); dv(P, L / 2, yG, yGb, xr); dv(P, L / 2, yGb, yBk, xr);
      if (j) { dv(P, j + 0.15, yA, yBk, j + 0.15, f3c(yA - yBk)); dv(P, j + 0.45, yG, yGb, j + 0.45, f3c(egg)); }
      const yc = yT + 1.6, ch_ = [-L / 2].concat(bx, j ? [-j, j] : [], [L / 2]).sort((a, c) => a - c);
      for (let q = 0; q < ch_.length - 1; q++) if (ch_[q + 1] - ch_[q] > 0.05) dh(P, ch_[q], ch_[q + 1], yT, yc, f3c(ch_[q + 1] - ch_[q]));
      (j ? [[-L / 2, -j], [j, L / 2]] : [[-L / 2, L / 2]]).forEach(([a, c]) => dh(P, a, c, yT, yc + 0.6));
      if (j) dh(P, -j, j, yT, yc - 0.35, f2c(2 * j));
      if (bx.length > 1) { const x1 = bx[0], x2 = bx[1], y_ = yT + 0.75; dh(P, x1, x1 + eh, yA, y_, '.575'); dh(P, x1 + eh, x2 - eh, yA, y_, f3c(x2 - x1 - 2 * eh)); dh(P, x2 - eh, x2, yA, y_, '.575'); }
      title(P, [0, yT + 3.4], 'SOMMIER : VUE EN PLAN', 50);
      out.som = { P, ech: 50, titre: 'SOMMIER : VUE EN PLAN' };
    }
    return out;
  }

  /* ───────── Plan de coffrage du tablier KLE (PRO2334 0007a8 / 0008) ─────────
     kind 'rive' | 'centr' : vues de la planche « tablier des travées de rive / centrales ». */
  function cofTablier(M, kind) {
    const S = M.S, sec = M.sec, i = sec.info || {};
    if (M.T.famille !== 'poutres' || !i.btab || S.tablier.type !== 'VIPP') return null;
    const W = M.W, j = sec.jumeaux ? sec.joint / 2 : 0, bx = sec.bear.slice().sort((a, b) => a - b), dab = S.tablier.dab > 0 ? S.tablier.dab : 0.6, gap = i.jt || 0.10, bA2 = (i.bA || 0.4) / 2, b02 = (i.b0 || 0.23) / 2, fl = (i.btab || 1.5) / 2, prR = i.prR || 0.06, prA = i.prA || 1.0, dG = Math.max(0, bA2 - b02);
    const sups = M.supports.slice().sort((a, b) => a.x - b.x), out = {};
    const f2r = (v) => (Math.round(Math.abs(v) * 100 + 1e-6) / 100).toFixed(2).replace(/^0\./, '.'), f3r = (v) => Math.abs(v).toFixed(3).replace(/^0\./, '.');
    const dh = (P, x1, x2, y, yl, s_) => dim(P, [Math.min(x1, x2), y], [Math.max(x1, x2), y], 'h', (yl - y) * 1000 / curEch, s_ == null ? f2r(x2 - x1) : s_);
    const dv = (P, x, y1, y2, xl, s_) => dim(P, [x, Math.min(y1, y2)], [x, Math.max(y1, y2)], 'v', (xl - x) * 1000 / curEch, s_ == null ? f2r(y2 - y1) : s_);
    // poutres de chaque travée : about .80 sur culée, joint .10 sur pile
    const beams = [];
    for (let k = 0; k < sups.length - 1; k++) {
      const a = sups[k], b = sups[k + 1];
      const e0 = a.kind === 'culee' ? a.x - dab : a.x + gap / 2, e1 = b.kind === 'culee' ? b.x + dab : b.x - gap / 2;
      beams.push({ k, e0, e1, b0: a.kind === 'culee' ? a.x : e0 + dab, b1: b.kind === 'culee' ? b.x : e1 - dab, c0: a.kind === 'culee', c1: b.kind === 'culee', L: e1 - e0 });
    }
    const rives = beams.filter((q) => q.c0 || q.c1), centr = beams.filter((q) => !q.c0 && !q.c1);
    const B = kind === 'centr' ? (centr[0] || null) : rives[0];
    if (!B) return null;
    const TR = i.TR != null ? i.TR : 9.30, ea = i.ea || 0.60, ee = i.ee || 0.40;                       // transition d'âme, about, entretoise d'about
    // prédalles d'une poutre : D .60 à l'about culée, C 1.30 à cheval sur le joint de pile, B pour l'appoint, A 1.00 courantes
    const pred = (q) => {
      const r = []; let x = q.e0, xe = q.e1;
      if (q.c0) r.push(['D', x, x + ea]); x += ea + ee;   // côté pile : la prédalle C de la travée précédente couvre le joint
      const tail = []; if (q.c1) { tail.push(['D', xe - ea, xe]); xe -= ea + ee; } else { tail.push(['C', xe - ea, xe + gap + ea]); xe -= ea + ee; }
      const n = Math.floor((xe - x) / prA + 1e-6), rem = xe - x - n * prA;
      for (let m = 0; m < n; m++) r.push(['A', x + m * prA, x + (m + 1) * prA]);
      if (rem > 0.05) r.push([rem < 0.78 * prA ? 'B1' : 'B2', xe - rem, xe]);
      return r.concat(tail);
    };
    // ── VUE EN PLAN (1/2 tablier) 1/100 ──
    {
      curEch = 100; const P = [], x0 = sups[0].x - dab, xm = (sups[0].x + sups[sups.length - 1].x) / 2, xM = xm + 2.2;
      const clip = (a) => Math.min(a, xM), half = j ? [[-W / 2, -j], [j, W / 2]] : [[-W / 2, W / 2]];
      const yb = (b) => -b;                                     // y du plan : rive gauche en haut
      half.forEach(([a, c]) => { line(P, [x0, yb(a)], [xM, yb(a)], 'epais'); line(P, [x0, yb(c)], [xM, yb(c)], 'epais'); line(P, [x0, yb(a)], [x0, yb(c)], 'epais'); });
      beams.filter((q) => q.e0 < xM).forEach((q) => {
        const xe = clip(q.e1);
        bx.forEach((b) => {
          const y = yb(b);
          line(P, [q.e0, y - fl], [xe, y - fl], 'note'); line(P, [q.e0, y + fl], [xe, y + fl], 'note');
          // âme (orange) : .40 aux abouts, .23 en partie courante après 9.30 de transition
          const w = (x) => { const d = Math.min(x - q.e0, q.e1 - x) - ea - ee; return d <= 0 ? bA2 : d >= TR ? b02 : bA2 - (dG * d) / TR; };
          [-1, 1].forEach((sg) => { const pts = []; for (let x = q.e0 + ea + ee; x <= xe + 1e-6; x += 0.5) pts.push([x, y + sg * w(x)]); P.push({ k: 'poly', pts, lay: 'orL', closed: false }); });
          [q.e0 + ea, q.e0 + ea + ee].concat(q.e1 < xM ? [q.e1 - ea - ee, q.e1 - ea] : []).forEach((x) => line(P, [x, y - fl + prR], [x, y + fl - prR], 'orL'));
        });
        // prédalles entre poutres voisines d'un même demi-tablier
        for (let m = 0; m < bx.length - 1; m++) {
          if (j && bx[m] < 0 && bx[m + 1] > 0) continue;
          const ya = yb(bx[m]) - fl + prR, yc = yb(bx[m + 1]) + fl - prR, lower = j && bx[m] > 0;
          let tPrev = null;   // type repéré une seule fois par suite de prédalles identiques (lisible au tirage, hauteur ≥ 1,8 mm)
          pred(q).forEach(([t, a, c]) => {
            if (a >= xM) return; c = Math.min(c, xM); rect(P, a, ya, c, yc, 'vuB'); line(P, [a, ya], [c, ya], 'epais'); line(P, [a, yc], [c, yc], 'epais');
            if (c - a > 0.3 && t !== tPrev) { const xc = (a + c) / 2, ym = (ya + yc) / 2; circ(P, xc, ym, 0.17, 'cercR', 16); text(P, [xc, ym], t.charAt(0), { ht: 1.8, dy: lower ? 0.55 : -0.55, fill: '#e00000', rot: lower ? 180 : 0 }); }
            tPrev = t;
          });
        }
        bx.forEach((b) => line(P, [q.e0, yb(b)], [xe, yb(b)], 'axeC'));
      });
      sups.filter((sp) => sp.x <= xM).forEach((sp) => line(P, [sp.x, yb(-W / 2) + 0.4], [sp.x, yb(W / 2) - 0.4], 'axeC'));
      beams.filter((q) => (q.b0 + q.b1) / 2 < xM).forEach((q) => line(P, [(q.b0 + q.b1) / 2, yb(bx[0]) + 0.8], [(q.b0 + q.b1) / 2, yb(bx[bx.length - 1]) - 0.8], 'axeC'));
      // cotes : about / appuis en haut, travées en bas, entraxes à gauche
      const yT = yb(-W / 2) + 1.3, cx = [];
      beams.forEach((q) => { cx.push(q.e0, q.b0, q.b1, q.e1); }); const ch = cx.filter((x) => x <= xM + 1e-6).filter((x, n, a) => n === 0 || Math.abs(x - a[n - 1]) > 1e-6);
      for (let n = 0; n < ch.length - 1; n++) dh(P, ch[n], ch[n + 1], yb(-W / 2), yT);
      const sx = [x0].concat(sups.map((sp) => sp.x).filter((x) => x <= xM));
      for (let n = 0; n < sx.length - 1; n++) dh(P, sx[n], sx[n + 1], yb(W / 2), yb(W / 2) - 1.0);
      const yy = [-W / 2].concat(bx, j ? [-j, j] : [], [W / 2]).sort((a, b) => a - b);
      for (let n = 0; n < yy.length - 1; n++) dv(P, x0, yb(yy[n]), yb(yy[n + 1]), x0 - 1.1);
      half.forEach(([a, c]) => dv(P, x0, yb(a), yb(c), x0 - 2.6));
      { const q = beams[0], pr = pred(q), A1 = pr.find((r) => r[0] === 'A'), D1 = pr[0]; const y1 = yb(bx[0]) - fl + prR, y2 = yb(bx[bx.length - 1]) + fl - prR;
        if (A1) { dh(P, A1[1] + 3, A1[2] + 3, y1, y1 + 0.35); dh(P, A1[1] + 3, A1[2] + 3, y2, y2 - 0.35); }
        if (D1) { dh(P, D1[1], D1[2], y1, y1 + 0.35); dh(P, D1[1], D1[2], y2, y2 - 0.35); } }
      { const q = beams.find((r) => !r.c1); if (q) { const pr = pred(q), C1 = pr[pr.length - 1], Bq = pr.find((r) => r[0].charAt(0) === 'B'); const y1 = yb(bx[0]) - fl + prR, y2 = yb(bx[bx.length - 1]) + fl - prR;
        [y1, y2].forEach((y, n) => { const yl = y + (n ? -0.35 : 0.35); dh(P, C1[1], C1[2], y, yl); if (Bq) dh(P, Bq[1], Bq[2], y, yl); }); } }
      title(P, [(x0 + xM) / 2, yb(-W / 2) + 3.0], 'VUE EN PLAN (1/2 Tablier)', 100);
      out.vp = { P, ech: 100, titre: 'VUE EN PLAN (1/2 Tablier)' };
    }
    // ── COUPE TYPE DES POUTRES (sur appuis / en travée) 1/20 ──
    {
      const a = poutreScene(M, { ech: 20, where: 'appui' }), t = poutreScene(M, { ech: 20, where: 'travee' });
      if (a && t) {
        const P = [], H0 = (S.tablier.hp || 2.3), dy = -(H0 + 1.25);
        a.P.forEach((q) => { if (q.k !== 'title') P.push(q); });
        t.P.forEach((q) => { if (q.k === 'title') return; q = Object.assign({}, q); const m = (v) => [v[0], v[1] + dy];
          if (q.pts) q.pts = q.pts.map(m); if (q.a) { q.a = m(q.a); q.b = m(q.b); } if (q.p) q.p = m(q.p); if (q.o) q.o = m(q.o); if (q.c) q.c = m(q.c); P.push(q); });
        const H = (S.tablier.hp || 2.3);
        text(P, [0, H + 0.42], 'Sur Appuis', { ht: 3.2, lay: 'note' }); text(P, [0, H + 0.42 + dy], 'En travée', { ht: 3.2, lay: 'note' });
        curEch = 20; title(P, [0, H + 0.95], 'COUPE TYPE DES POUTRES', 20);
        out.ctp = { P, ech: 20, titre: 'COUPE TYPE DES POUTRES' };
      }
    }
    // ── PRÉDALLES : VUE EN PLAN 1/20 ──
    {
      curEch = 20; const P = [], used = new Set(); beams.forEach((q) => pred(q).forEach((r) => used.add(r[0])));
      const wOf = (t) => { let w = 0; beams.forEach((q) => pred(q).forEach((r) => { if (r[0] === t) w = Math.max(w, r[2] - r[1]); })); return w; };
      const T = [['A', prA], ['B1', wOf('B1')], ['B2', wOf('B2')], ['C', 2 * ea + gap], ['D', ea]].filter((t) => used.has(t[0]) && t[1] > 0), Lp = (i.ent || 3) - 2 * fl + 2 * prR;
      let x = 0; const y0 = 0, xw = T.reduce((a, t) => a + t[1] + 0.45, -0.45);
      T.forEach(([t, w], n) => {
        const P0 = P.length;
        rect(P, x, 0, x + w, Lp, 'vuB'); dh(P, x, x + w, Lp, Lp + 0.12, f2r(w)); dv(P, x, 0, Lp, x - 0.18, f2r(Lp));
        text(P, [x + w / 2, Lp + 0.30], 'TYPE ' + t, { ht: 2.6, lay: 'note' });
        if (t === 'C') { text(P, [x + w / 2, Lp / 2], 'au niveau de la', { ht: 2.0, lay: 'note' }); text(P, [x + w / 2, Lp / 2], 'dalette de continuité', { ht: 2.0, lay: 'note', dy: -2.8 }); }
        for (let q = P0; q < P.length; q++) { const e = P[q]; const m = (v) => [v[0], v[1] + y0]; if (e.pts) e.pts = e.pts.map(m); if (e.a) { e.a = m(e.a); e.b = m(e.b); } if (e.p) e.p = m(e.p); }
        x += w + 0.45;
      });
      title(P, [xw / 2, Lp + 0.75], 'PRÉDALLES - VUE EN PLAN', 20);
      out.pr = { P, ech: 20, titre: 'PRÉDALLES - VUE EN PLAN' };
    }
    // ── CONTRE CORNICHE / LONGRINE AU CENTRE : COUPES DROITES 1/20 ──
    {
      curEch = 20; const P = [], ed = 0.24, p_ = 0.025;
      poly(P, [[0, 0], [1.46, p_ * 1.46 * -1 + 0.0 + 0.0365 * 0], [1.46, -0.24 - 0.0365], [0, -0.24 - 0.02], [0, -0.24]].map((v, n) => n === 1 ? [1.46, -0.0365 * 0.0 - p_ * 1.46 * 0] : v), 'hachD');
      P.pop(); poly(P, [[0, -0.24], [0, 0], [1.46, 0.0365 * -0], [1.46, -0.24 - 0.0365 * 0.5], [0, -0.24 - 0.0]], 'hachD');
      poly(P, [[ed, 0], [ed, 0.31], [ed + 0.41, 0.30], [ed + 0.41, 0]], 'hachD');
      P.push({ k: 'poly', pts: [[0, -0.28], [0, -0.47], [0.65, -0.52], [0.70, -0.57], [0.70, -0.72]], lay: 'note', closed: false });
      P.push({ k: 'poly', pts: [[1.20, -0.72], [1.20, -0.58], [1.25, -0.53], [1.46, -0.52]], lay: 'note', closed: false });
      line(P, [-0.12, -0.72], [1.46, -0.72], 'tn'); line(P, [1.46, 0.12], [1.46, -0.72], 'tn'); line(P, [0, -0.72], [0, -0.24], 'note');
      dh(P, 0, ed, 0.31, 0.55, '.24'); dh(P, ed, ed + 0.41, 0.31, 0.55, '.41'); dv(P, ed, 0, 0.31, ed - 0.18, '.31'); dv(P, ed + 0.41, 0, 0.30, ed + 0.62, '.30'); dv(P, 0, 0, -0.24, -0.15, '.24');
      leader(P, [1.05, 0.08], [1.40, 0.08], '2.5%', 'end');
      title(P, [0.73, 0.95], 'CONTRE CORNICHE : COUPE DROITE', 20);
      out.cc = { P, ech: 20, titre: 'CONTRE CORNICHE : COUPE DROITE' };
    }
    {
      curEch = 20; const P = [];
      poly(P, [[0, 0], [1.42, 0.035], [1.42, -0.24 + 0.035], [0, -0.24]], 'hachD');
      rect(P, 1.42 - 0.36, 0.035, 1.42 - 0.07, 0.035 + 0.29, 'hachD');
      P.push({ k: 'poly', pts: [[0, -0.40], [0.15, -0.40], [0.30, -0.55], [0.30, -0.84]], lay: 'note', closed: false });
      P.push({ k: 'poly', pts: [[0.60, -0.84], [0.60, -0.56], [0.75, -0.40], [1.42, -0.24 + 0.035]], lay: 'note', closed: false });
      line(P, [0, 0.35], [0, -0.84], 'tn'); line(P, [0, -0.84], [1.0, -0.84], 'note');
      dh(P, 1.42 - 0.36, 1.42 - 0.07, 0.035 + 0.29, 0.62, '.29'); dv(P, 1.42 - 0.36, 0.035, 0.325, 1.42 - 0.53, '.29'); dv(P, 1.42 - 0.07, 0.035, 0.315, 1.42 + 0.18, '.28');
      title(P, [0.71, 1.0], 'LONGRINE AU CENTRE : COUPE DROITE', 20);
      out.lg = { P, ech: 20, titre: 'LONGRINE AU CENTRE : COUPE DROITE' };
    }
    // ── POUTRE : ÉLÉVATION et VUE EN PLAN 1/50 ──
    {
      curEch = 50; const L = B.L, x0 = 0, x1 = L, H = S.tablier.hp || Math.round((i.hb + 0.02) * 100) / 100, ht = i.etab, hg = i.gsA, hT = i.ht, hw = H - ht - hg - hT, xs = [x0, x0 + ea, x0 + ea + ee, x0 + ea + ee + TR, x1 - ea - ee - TR, x1 - ea - ee, x1 - ea, x1];
      const P = [], yT = H, yF = H - ht, yW = hT + hg, yb_ = hT;
      rect(P, x0, yF, x1, yT, 'vuB'); line(P, [x0, yF - 0.04], [x1, yF - 0.04], 'note');
      line(P, [x0, 0], [x1, 0], 'vuT'); line(P, [x0, yb_], [x1, yb_], 'vuT');
      P.push({ k: 'poly', pts: [[xs[2], yW + 0.0], [xs[3], yW - 0.05], [xs[4], yW - 0.05], [xs[5], yW]], lay: 'note', closed: false });
      P.push({ k: 'poly', pts: [[xs[2], yF - 0.04], [xs[3], yF - 0.12], [xs[4], yF - 0.12], [xs[5], yF - 0.04]], lay: 'note', closed: false });
      [[xs[2], xs[3], 1], [xs[5], xs[4], -1]].forEach(([a, c, sg]) => { for (let n = 1; n <= 18; n++) { const t = 1 - Math.pow(1 - n / 19, 1.6); const x = a + (c - a) * t; line(P, [x, yW], [x, yF - 0.06], 'vuT'); } });
      line(P, [xs[3], yW - 0.05], [xs[3], yF - 0.12], 'note'); line(P, [xs[4], yW - 0.05], [xs[4], yF - 0.12], 'note');
      [[xs[1], xs[2]], [xs[5], xs[6]]].forEach(([a, c]) => rect(P, a, 0, c, yT, 'grisF'));
      line(P, [x0, yb_ + 0.03], [x0, yT], 'note'); line(P, [x1, yb_ + 0.03], [x1, yT], 'note');
      [B.b0 - B.e0, B.b1 - B.e0].forEach((xa, n) => { rect(P, xa - 0.30, -0.05, xa + 0.30, 0, 'grisF'); leader(P, [xa + (n ? -0.3 : 0.3), -0.03], [xa + (n ? -1.2 : 1.2), -0.25], 'BOSSAGE PREFA', n ? 'end' : 'start'); line(P, [xa, -0.3], [xa, yT + 0.2], 'axeC'); });
      line(P, [L / 2, -0.2], [L / 2, yT + 0.3], 'note');
      dh(P, x0, x1, yT, yT + 0.75); dh(P, x0, B.b0 - B.e0, yT, yT + 0.45); dh(P, B.b0 - B.e0, B.b1 - B.e0, yT, yT + 0.45); dh(P, B.b1 - B.e0, x1, yT, yT + 0.45);
      for (let n = 0; n < xs.length - 1; n++) dh(P, xs[n], xs[n + 1], 0, -0.6, n >= 2 && n <= 4 ? f3r(xs[n + 1] - xs[n]) : null);
      [[x0, -0.55], [x1, 0.55]].forEach(([x, o]) => { dv(P, x, yT, yF, x + o); dv(P, x, yF, yW, x + o); dv(P, x, yW, yb_, x + o, f3r(hg)); dv(P, x, yb_, 0, x + o); });
      title(P, [L / 2, yT + 1.5], 'POUTRE : ELEVATION', 50);
      out.pe = { P, ech: 50, titre: 'POUTRE : ELEVATION' };
      const Q = [];
      rect(Q, x0, -fl, x1, fl, 'vuB'); line(Q, [x0, -i.bt / 2], [x1, -i.bt / 2], 'orL'); line(Q, [x0, i.bt / 2], [x1, i.bt / 2], 'orL');
      const w = (x) => { const d = Math.min(x - x0, x1 - x) - ea - ee; return d <= 0 ? bA2 : d >= TR ? b02 : bA2 - dG * d / TR; };
      const top = [], bot = []; for (let x = xs[2]; x <= xs[5] + 1e-6; x += 0.25) { top.push([x, w(x)]); bot.unshift([x, -w(x)]); }
      poly(Q, top.concat(bot), 'grisF');
      [[xs[1], xs[2]], [xs[5], xs[6]]].forEach(([a, c]) => rect(Q, a, -fl, c, fl, 'grisF'));
      rect(Q, x0 + 0.05, -bA2, xs[1], bA2, 'vuB'); rect(Q, xs[6], -bA2, x1 - 0.05, bA2, 'vuB');
      line(Q, [x0 - 0.3, 0], [x1 + 0.3, 0], 'axeC'); [B.b0 - B.e0, B.b1 - B.e0, L / 2].forEach((x) => line(Q, [x, -1.0], [x, 1.0], 'axeC'));
      for (let n = 0; n < xs.length - 1; n++) dh(Q, xs[n], xs[n + 1], fl, fl + 0.5, n >= 2 && n <= 4 ? f3r(xs[n + 1] - xs[n]) : null);
      dh(Q, x0, B.b0 - B.e0, -fl, -fl - 0.5); dh(Q, B.b0 - B.e0, B.b1 - B.e0, -fl, -fl - 0.5); dh(Q, B.b1 - B.e0, x1, -fl, -fl - 0.5); dh(Q, x0, x1, -fl, -fl - 1.0);
      [[x0, -0.55, -1.0], [x1, 0.55, 1.0]].forEach(([x, o, o2]) => { dv(Q, x, -fl, 0, x + o); dv(Q, x, 0, fl, x + o); dv(Q, x, -fl, fl, x + o2); dv(Q, x + (o < 0 ? 0.12 : -0.12), -bA2, bA2, x + (o < 0 ? 0.12 : -0.12)); });
      [xs[3], L / 2, xs[4]].forEach((x) => dv(Q, x, -b02, -fl, x, f2r(2 * b02)));
      title(Q, [L / 2, fl + 1.45], 'POUTRE : VUE EN PLAN', 50);
      out.pp = { P: Q, ech: 50, titre: 'POUTRE : VUE EN PLAN' };
    }
    // ── DÉTAIL DES TROUS DE LEVAGE 1/20 (planche de rive) ; « identique » sur la planche centrale ──
    if (kind !== 'centr') {
      curEch = 20; const P = [];
      rect(P, 0, -1.92, 2.92, 0, 'vuT');
      poly(P, [[0, -0.71], [0.77, -0.71], [0.77, 0], [1.28, 0], [1.28, -0.71], [2.92, -0.71], [2.92, -1.22], [1.28, -1.22], [1.28, -1.92], [0.77, -1.92], [0.77, -1.22], [0, -1.22]], 'grisF');
      line(P, [1.02, 0], [1.02, -1.92], 'note'); line(P, [0, -0.965], [2.92, -0.965], 'note');
      rect(P, 1.45, -0.71, 1.62, -1.22, 'vuB'); for (let n = 1; n < 6; n++) line(P, [1.45 + n * 0.028, -0.71], [1.45 + n * 0.028, -1.22], 'note');
      circ(P, 1.535, -0.965 + 0.66, 0.075, 'note', 18); circ(P, 1.535, -0.965 - 0.66, 0.075, 'note', 18);
      dv(P, 1.88, -0.965, -0.965 + 0.66, 1.88, '.45'); dv(P, 1.88, -0.965 - 0.66, -0.965, 1.88, '.45');
      dh(P, 1.02, 1.54, -0.62, -0.62, '.40'); dv(P, 0.26, -0.71, -1.22, 0.26, '.40');
      [[0.62, '1'], [2.34, '1']].forEach(([x, t]) => { circ(P, x, -0.965, 0.1, 'note', 18); text(P, [x, -0.965], t, { ht: 3, dy: -1.0, fill: '#e00000' }); });
      text(P, [0.95, -0.965], '7 DX10', { ht: 2.6, dy: 1.2 }); text(P, [1.95, -0.965], '7 DX10', { ht: 2.6, dy: 1.2 });
      leader(P, [1.56, -1.30], [1.80, -1.80], 'Réservation Ø120 mm');
      line(P, [2.95, 0], [2.95, -1.92], 'tn');
      // élévation : réservation et épingles
      const X = 3.6; rect(P, X, -1.92, X + 2.73, 0, 'vuT'); line(P, [X, -0.12], [X + 2.73, -0.12], 'epais'); line(P, [X + 0.77, -0.12], [X + 0.77, -1.65], 'epais'); line(P, [X + 1.28, -0.12], [X + 1.28, -1.65], 'epais'); line(P, [X + 0.77, -1.65], [X + 1.28, -1.65], 'epais');
      for (let n = 0; n < 5; n++) poly(P, [[X + 0.18, -0.30 - n * 0.30], [X + 1.64, -0.52 - n * 0.30], [X + 1.64, -0.58 - n * 0.30], [X + 0.18, -0.36 - n * 0.30]], 'lilas');
      line(P, [X + 0.77, 0], [X + 0.77, -1.92], 'axeC'); line(P, [X + 1.02, 0], [X + 1.02, -1.92], 'axeC');
      circ(P, X + 1.53, -0.82, 0.06, 'note', 18); P.push({ k: 'poly', pts: [[X + 1.41, -1.20], [X + 1.41, -0.82], [X + 1.45, -0.74], [X + 1.53, -0.71], [X + 1.61, -0.74], [X + 1.65, -0.82], [X + 1.65, -1.20]], lay: 'cote', closed: false });
      dh(P, X + 1.02, X + 1.53, -0.62, -0.62, '.40'); dv(P, X + 2.0, -0.82, -1.92, X + 2.0, '1,10');
      leader(P, [X + 1.56, -0.76], [X + 1.85, -0.50], 'Réservation Ø120 mm'); leader(P, [X + 1.65, -1.05], [X + 2.25, -1.05], '7 DX10 (1)');
      line(P, [X + 2.76, 0.2], [X + 2.76, -2.05], 'tn');
      title(P, [X - 0.3, 0.65], 'Detail des trous de levage', 20);
      out.lev = { P, ech: 20, titre: 'Detail des trous de levage' };
    }
    return out;
  }

  /* ───────── Plan de coffrage du tablier des ponts-dalles KLE (PSI-DA OA26 « Oued Beni Ounjil », PSI-DP) ─────────
     vues : vue en plan, coupe longitudinale, contre-flèche, détail des trottoirs, avaloir (coupe et vue en plan), goutte d'eau */
  function cofDalle(M) {
    if (M.T.famille !== 'dalle' || !M.sec.info || M.sec.info.Bn == null) return null;
    const S = M.S, i = M.sec.info, W = M.W, h = M.h, lc = i.lc, Bn = i.Bn, et = i.et, er = i.er, out = {};
    const PO = S.tablier.p || {}, dbt = PO.dbt > 0 ? PO.dbt : 0.50, sups = M.supports.slice().sort((a, b) => a.x - b.x), bx = M.sec.bear.slice().sort((a, b) => a - b);
    const f2r = (v) => (Math.round(Math.abs(v) * 100 + 1e-6) / 100).toFixed(2).replace(/^0\./, '.'), f3r = (v) => Math.abs(v).toFixed(3).replace(/^0\./, '.');
    const dh = (P, x1, x2, y, yl, s_) => dim(P, [Math.min(x1, x2), y], [Math.max(x1, x2), y], 'h', (yl - y) * 1000 / curEch, s_ == null ? f2r(x2 - x1) : s_);
    const dv = (P, x, y1, y2, xl, s_) => dim(P, [x, Math.min(y1, y2)], [x, Math.max(y1, y2)], 'v', (xl - x) * 1000 / curEch, s_ == null ? f2r(y2 - y1) : s_);
    const x0 = sups[0].x - dbt, x1 = sups[sups.length - 1].x + dbt, cont = M.cont;
    const lines = []; sups.forEach((sp, k) => { if (sp.kind === 'culee' || cont) lines.push(sp.x); else lines.push(sp.x - 0.55, sp.x + 0.55); });
    const tg = S.usage === 'rail' ? 0.8 : (S.profil.trottoirG || 1.0), td = S.usage === 'rail' ? 0.8 : (S.profil.trottoirD || 1.0), cor = 0.30;
    const lab = (P, x, y, t) => { circ(P, x, y, 0.75 * curEch / 100, 'rep', 20); text(P, [x, y], t, { ht: 2.6, dy: -0.95, fill: '#c00000', bold: true }); };
    // ── VUE EN PLAN ──
    {
      curEch = 100; const P = [], yb = (y) => -y;
      rect(P, x0, yb(-W / 2), x1, yb(W / 2), 'epais');
      [W / 2 - cor, -(W / 2 - cor)].forEach((y) => line(P, [x0, yb(y)], [x1, yb(y)], 'orL'));
      [W / 2 - tg, -(W / 2 - td)].forEach((y) => line(P, [x0, yb(y)], [x1, yb(y)], 'orL'));
      [Bn / 2, -Bn / 2].forEach((y) => line(P, [x0, yb(y)], [x1, yb(y)], 'vuT'));
      line(P, [x0 - 0.6, 0], [x1 + 0.6, 0], 'axeC');
      sups.forEach((sp) => { line(P, [sp.x, yb(-W / 2) + 1.2], [sp.x, yb(W / 2) - 0.6], 'axeC'); lab(P, sp.x, yb(-W / 2) + 2.6, sp.id); });
      lines.forEach((x) => bx.forEach((y) => { rect(P, x - 0.30, yb(y) - 0.30, x + 0.30, yb(y) + 0.30, 'grisF'); rect(P, x - 0.18, yb(y) - 0.18, x + 0.18, yb(y) + 0.18, 'app2'); }));
      for (let k = 0; k < sups.length - 1; k++) {
        const a = sups[k].x, b = sups[k + 1].x, L = b - a; if (L < 7) continue;
        [[a + 3.0, -1], [b - 3.0, 1]].forEach(([x, sg]) => [W / 2 - 1.125, -(W / 2 - 1.125)].forEach((y) => { circ(P, x, yb(y), 0.08, 'rep', 12); text(P, [x + sg * 0.5, yb(y) + (y > 0 ? -1.4 : 1.4)], 'GARGOUILLE', { ht: 1.8, lay: 'note', rot: -90 });
          dv(P, x, yb(y), yb(y) + (y > 0 ? -0 : 0), x, ''); }));
        if (k === 0) { const y = W / 2 - 1.125; dh(P, a, a + 3.0, yb(y), yb(y) - 1.2, '3.00'); dv(P, a + 3.0, yb(W / 2), yb(y), a + 3.0 - 0.4, f3r(1.125)); dh(P, b - 3.0, b, yb(y), yb(y) - 1.2, '3.00'); }
      }
      { const x = lines[0], yt = yb(-W / 2) + 0.8; for (let q = 0; q < bx.length - 1; q++) dh(P, x, x, 0, 0, ''); for (let q = 0; q < bx.length - 1; q++) dv(P, x - 0.9, yb(bx[q]), yb(bx[q + 1]), x - 0.9, f3r(bx[q + 1] - bx[q])); void yt; }
      { const ch = [x0].concat(sups.map((sp) => sp.x), [x1]); const xr = 0; for (let q = 0; q < ch.length - 1; q++) dh(P, ch[q], ch[q + 1], yb(W / 2), yb(W / 2) - 1.0); dh(P, x0, x1, yb(W / 2), yb(W / 2) - 1.9); void xr; }
      { const ch = [-W / 2, -W / 2 + cor, -Bn / 2, Bn / 2, W / 2 - cor, W / 2]; for (let q = 0; q < ch.length - 1; q++) dv(P, x1, yb(ch[q]), yb(ch[q + 1]), x1 + 1.0); dv(P, x1, yb(-W / 2), yb(W / 2), x1 + 2.0); }
      title(P, [(x0 + x1) / 2, yb(-W / 2) + 4.4], 'VUE EN PLAN', 100);
      out.vp = { P, ech: 100, titre: 'VUE EN PLAN' };
    }
    // ── COUPE LONGITUDINALE ──
    {
      curEch = 100; const P = [], pente = 0.002;
      poly(P, [[x0, 0], [x1, -pente * (x1 - x0)], [x1, -pente * (x1 - x0) - h], [x0, -h]], 'hachD');
      line(P, [x0, -et], [x1, -et - pente * (x1 - x0)], 'vuT');
      sups.forEach((sp) => { const y = -h - pente * (sp.x - x0); line(P, [sp.x, y + h + 1.0], [sp.x, y - 0.9], 'axeC'); lab(P, sp.x, y + h + 1.8, sp.id); });
      lines.forEach((x) => { const y = -h - pente * (x - x0); rect(P, x - 0.30, y, x + 0.30, y - 0.12, 'grisF'); });
      leader(P, [(x0 + x1) / 2, -pente * (x1 - x0) / 2 + 0.05], [(x0 + x1) / 2 + 1.5, 0.9], (pente * 100).toFixed(2) + '%');
      { const ch = [x0].concat(sups.map((sp) => sp.x), [x1]); for (let q = 0; q < ch.length - 1; q++) dh(P, ch[q], ch[q + 1], -h - pente * (x1 - x0), -h - pente * (x1 - x0) - 1.2); dh(P, x0, x1, -h - pente * (x1 - x0), -h - pente * (x1 - x0) - 2.1); }
      dv(P, x0, 0, -h, x0 - 0.8); dh(P, x0, x0 + 0.8, 0, 0.7, '.80'); P.pop();
      title(P, [(x0 + x1) / 2, 2.9], 'TABLIER : COUPE LONGITUDINALE', 100);
      out.cl = { P, ech: 100, titre: 'TABLIER : COUPE LONGITUDINALE' };
    }
    // ── CONTRE-FLÈCHE (par portée type) ──
    {
      curEch = 100; const P = [], spans = [], sk = []; for (let k = 0; k < sups.length - 1; k++) { const L = sups[k + 1].x - sups[k].x; if (!spans.some((q) => Math.abs(q - L) < 0.01)) { spans.push(L); sk.push(k); } }
      const fl = M.an && M.an.contreFleche ? M.an.contreFleche : null;
      let y = 0;
      spans.forEach((L, q_) => {
        const fmax = fl ? fl : L * 1000 / 382, n = 10, ex = 0.06;     // flèche max (mm) : note de calcul, à défaut L / 380 ; amplification graphique
        line(P, [0, y], [L, y], 'note');
        const pts = []; for (let q = 0; q <= 40; q++) { const x = L * q / 40; pts.push([x, y - ex * 4 * fmax * x * (L - x) / L / L]); } P.push({ k: 'poly', pts, lay: 'orL', closed: false });
        for (let q = 0; q <= n; q++) { const x = L * q / n, f = 4 * fmax * x * (L - x) / L / L; line(P, [x, y], [x, y - ex * f - 0.05], 'vuT');
          text(P, [x, y + 0.35], f2r(x), { ht: 1.8, fill: '#c00000', rot: -90, anchor: 'start' }); if (q > 0 && q < n) text(P, [x, y - ex * f - 0.35], f.toFixed(1) + 'mm', { ht: 1.8, fill: '#1f5fd1', rot: -90, anchor: 'end' }); }
        lab(P, 0, y + 2.2, sups[sk[q_]].id); lab(P, L, y + 2.2, sups[sk[q_] + 1].id);
        y -= 5.5;
      });
      title(P, [spans[0] / 2, 3.6], 'CONTRE-FLECHE', 100);
      out.cf = { P, ech: 100, titre: 'CONTRE-FLECHE' };
    }
    // ── DÉTAIL DES TROTTOIRS 1/20 ──
    {
      curEch = 20; const P = [], wT = Math.max(0.8, Math.min(tg, 2.0)), xE = 0, xB = wT;      // bord extérieur en x = 0, bordure à x = wT
      poly(P, [[xE + 0.10, -0.24], [xB + 0.6, -0.24 - 0.025 * (xB + 0.5)], [xB + 0.6, -0.24 - 0.025 * (xB + 0.5) - 0.35], [xE + 0.10, -0.24 - 0.12]], 'hachD');   // encorbellement
      poly(P, [[xE, 0.26], [xE + 0.31, 0.26], [xE + 0.31, -0.24], [xE + 0.12, -0.24], [xE + 0.12, -0.44], [xE + 0.02, -0.44], [xE + 0.02, -0.46], [xE, -0.46]], 'hachP');   // corniche préfabriquée
      poly(P, [[xE + 0.31, 0.15], [xB, 0.15], [xB, -0.24 - 0.025 * (xB - 0.31)], [xE + 0.31, -0.24]], 'vuB');   // béton de remplissage
      [0.42, 0.72].filter((u) => u < wT - 0.2).forEach((u) => circ(P, xE + u + 0.1, -0.05, 0.075, 'note', 20));
      rect(P, xB - 0.15, 0.27, xB, -0.15, 'hachP');   // bordure T1
      line(P, [xE + 0.31, 0.15], [xB - 0.15, 0.15], 'epais'); line(P, [xB, 0.12], [xB + 0.6, 0.12 - 0.015], 'epais');
      line(P, [xE + 0.18, 0.26], [xE + 0.18, 1.26], 'ble'); line(P, [xE + 0.10, 1.15], [xE + 0.26, 1.15], 'ble');
      leader(P, [xE + 0.16, 0.10], [xE - 0.6, 0.6], 'CORNICHE PREFABRIQUEE', 'end'); leader(P, [xE + 0.5, 0.05], [xE + 0.5, 1.0], 'BETON DE REMPLISSAGE');
      leader(P, [xE + 0.52, -0.05], [xE + 1.2, 0.85], 'TUBE PVC Ø150mm'); leader(P, [xB - 0.07, 0.20], [xB + 0.3, 0.75], 'BORDURE TYPE T1'); leader(P, [xB + 0.3, 0.115], [xB + 0.7, 0.55], 'REVETEMENT EP=60mm');
      leader(P, [xE + 0.07, -0.45], [xE - 0.5, -0.75], "GOUTTE D'EAU", 'end');
      dv(P, xE + 0.31, 0.26, -0.24, xE - 0.3, '.50'); dh(P, xE, xE + 0.31, 0.26, 0.45, '.31'); dh(P, xE + 0.31, xB, 0.15, 0.40, f2r(xB - 0.31)); dh(P, xB - 0.15, xB, 0.27, 0.62, '.15');
      dv(P, xE + 0.12, -0.24, -0.44, xE + 0.25, '.20'); dh(P, xE, xE + 0.12, -0.46, -0.62, '.12'); dv(P, xB + 0.6, -0.24 - 0.025 * (xB + 0.5), -0.24 - 0.025 * (xB + 0.5) - 0.35, xB + 0.8, f2r(0.35));
      title(P, [wT / 2, 1.6], 'DETAILS DES TROTTOIRS', 20);
      out.tr = { P, ech: 20, titre: 'DETAILS DES TROTTOIRS' };
    }
    // ── AVALOIR : COUPE DANS L'AXE et VUE EN PLAN 1/10 ──
    {
      curEch = 10; const P = [];
      poly(P, [[0, 0], [0.75, 0], [0.75, -0.35], [0.20, -0.35], [0.20, -0.85], [0, -0.85]], 'hachD');
      rect(P, 0.075, 0.0, 0.125, -1.10, 'vuB'); rect(P, 0.05, 0.0, 0.15, -0.02, 'grisF');
      line(P, [0.1, -1.10], [0.1, -1.25], 'vuT'); line(P, [0.30, 0.06], [0.75, 0.06 - 0.011], 'epais');
      leader(P, [0.10, -0.01], [-0.35, 0.25], 'PLATINE SOUDEE SUR LE TUYAU', 'end'); leader(P, [0.12, -0.6], [-0.35, -0.6], 'TUYAU Ø100 mm', 'end'); leader(P, [0.5, 0.05], [0.9, 0.35], 'REVETEMENT EP=60mm');
      dh(P, 0.075, 0.125, -0.85, -0.95, 'Ø100'); dv(P, 0.75, 0, -0.35, 0.85, '.35'); dh(P, 0, 0.20, -0.85, -1.05, '.20');
      title(P, [0.35, 0.65], "COUPE DANS L'AXE D'UN AVALOIR", 10);
      out.ac = { P, ech: 10, titre: "COUPE DANS L'AXE D'UN AVALOIR" };
      const Q = [];
      rect(Q, 0, 0, 0.50, 0.35, 'vuB'); circ(Q, 0.25, 0.125, 0.075, 'note', 24); circ(Q, 0.25, 0.125, 0.05, 'note', 24);
      for (let q = 0; q < 9; q++) { const a = Math.PI * (0.15 + 0.7 * q / 8); line(Q, [0.25 + 0.09 * Math.cos(a), 0.125 + 0.09 * Math.sin(a)], [0.25 + 0.22 * Math.cos(a), 0.125 + 0.22 * Math.sin(a)], 'vuT'); }
      dh(Q, 0, 0.50, 0.35, 0.45, '500'); dv(Q, 0, 0, 0.35, -0.10, '350'); dv(Q, 0, 0.05, 0.20, -0.04, 'Ø150'); dv(Q, 0.5, 0, 0.125, 0.56, '125');
      line(Q, [-0.05, 0], [0.55, 0], 'epais'); text(Q, [0.25, -0.06], 'BORDURE', { ht: 2.2, lay: 'note' });
      title(Q, [0.25, 0.62], "VUE EN PLAN D'UN AVALOIR", 10);
      out.ap = { P: Q, ech: 10, titre: "VUE EN PLAN D'UN AVALOIR" };
    }
    // ── ZONE D'ABOUT SUR CULÉE : COUPE LONGITUDINALE 1/20 (joint de chaussée, appareil d'appui, bossages, garde-grève) ──
    {
      curEch = 20; const P = [], Lx = Math.min(2.4, dbt + 1.6), jl = 0.30, jh = 0.10, sf = 0.10, ga = 0.30, hn = 0.06, hb = 0.10, ab = 0.40, bb = 0.60;
      poly(P, [[0, -jh], [jl, -jh], [jl, 0], [Lx, 0], [Lx, -h], [0.02, -h], [0, -h + 0.02]], 'hachD');                     // about du tablier, réservation du joint
      line(P, [Lx, 0.12], [Lx - 0.05, -h / 2 + 0.04], 'tn'); line(P, [Lx - 0.05, -h / 2 + 0.04], [Lx + 0.05, -h / 2 - 0.04], 'tn'); line(P, [Lx + 0.05, -h / 2 - 0.04], [Lx, -h - 0.12], 'tn');
      line(P, [jl, hn], [Lx, hn], 'epais');                                                                              // revêtement
      rect(P, -sf - ga, -h - hn - hb - 0.02, -sf, 0.06, 'hachP');                                                         // garde-grève
      poly(P, [[-sf - ga - 0.05, -h - hn - hb], [dbt + bb / 2 + 0.45, -h - hn - hb], [dbt + bb / 2 + 0.45, -h - hn - hb - 0.35], [-sf - ga - 0.05, -h - hn - hb - 0.35]], 'hachP');   // sommier de culée
      rect(P, dbt - bb / 2, -h - hn - hb, dbt + bb / 2, -h - hn, 'grisF');                                                 // bossage inférieur
      rect(P, dbt - ab / 2, -h - hn, dbt + ab / 2, -h, 'app2');                                                           // appareil d'appui
      for (let q = 1; q < 4; q++) line(P, [dbt - ab / 2 + 0.02, -h - hn * q / 4], [dbt + ab / 2 - 0.02, -h - hn * q / 4], 'note');   // frettes
      rect(P, -sf + 0.01, -jh + 0.01, jl - 0.01, -0.005, 'vuB');                                                         // joint de chaussée
      line(P, [dbt, 0.55], [dbt, -h - hn - hb - 0.55], 'axeC'); lab(P, dbt, 0.80, sups[0].id);
      leader(P, [jl / 2, -jh / 2], [-0.20, 0.55], 'JOINT DE CHAUSSEE', 'end'); leader(P, [jl + 0.6, hn], [jl + 0.9, 0.45], 'REVETEMENT EP=60mm');
      leader(P, [dbt + ab / 2 - 0.05, -h - hn / 2], [dbt + bb / 2 + 0.55, -h + 0.25], "APPAREIL D'APPUI EN ELASTOMERE FRETTE");
      leader(P, [dbt + bb / 2 - 0.05, -h - hn - hb / 2], [dbt + bb / 2 + 0.55, -h - hn - hb - 0.15], 'BOSSAGE INFERIEUR');
      leader(P, [-sf - ga / 2, -h / 2], [-sf - ga - 0.45, -h / 2 + 0.2], 'GARDE-GREVE', 'end'); leader(P, [0.01, -h + 0.01], [-0.35, -h - 0.05], 'CHANFREIN 2x2 cm', 'end');
      dh(P, 0, jl, 0, 0.25, f2r(jl)); dv(P, jl + 0.12, -jh, 0, jl + 0.12, f2r(jh)); dh(P, -sf, 0, -h - 0.02, -h + 0.18, f2r(sf));
      dh(P, 0, dbt, -h - hn - hb - 0.35, -h - hn - hb - 0.65, f2r(dbt)); dv(P, Lx, 0, -h, Lx + 0.35, f2r(h));
      dv(P, dbt + bb / 2, -h - hn, -h, dbt + bb / 2 + 0.25, f2r(hn)); dv(P, dbt + bb / 2, -h - hn - hb, -h - hn, dbt + bb / 2 + 0.25, f2r(hb)); dh(P, dbt - bb / 2, dbt + bb / 2, -h - hn - hb, -h - hn - hb - 0.15, f2r(bb));
      title(P, [Lx / 2 - 0.2, 1.25], "ZONE D'ABOUT : COUPE LONGITUDINALE", 20);
      out.ab = { P, ech: 20, titre: "ZONE D'ABOUT : COUPE LONGITUDINALE" };
    }
    // ── GOUTTE D'EAU 1/1 ──
    {
      curEch = 1; const P = [], r = 0.015, pts = [];
      for (let q = 0; q <= 20; q++) { const a = Math.PI * q / 20; pts.push([-r * Math.cos(a), -r * Math.sin(a)]); }
      poly(P, [[-0.06, 0], [-r, 0]].concat(pts.map((q) => q), [[r, 0], [0.06, 0], [0.06, 0.05], [-0.06, 0.05]]), 'hachD');
      dh(P, -r, r, 0, 0.012, '3'); dim(P, [0, 0], [r * 0.7, -r * 0.7], 'h', 0, 'R1.5');
      title(P, [0, 0.075], "DETAIL DE LA GOUTTE D'EAU", 1);
      out.gd = { P, ech: 1, titre: "DETAIL DE LA GOUTTE D'EAU" };
    }
    return out;
  }

  /* nature de sol d'après la description du log : une hachure par nature */
  const SOL_LAB = { remblai: 'Remblai', argile: 'Argile, limon', sable: 'Sable, grave', calc: 'Calcaire, tuf', schisteA: 'Schiste altéré / argileux', schiste: 'Schiste, schiste fracturé', quartz: 'Quartzite, blocs de quartzite', roche: 'Rocher' };
  function solType(desc) {
    const d = String(desc || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (/remblai/.test(d)) return 'remblai';
    if (/quartzit/.test(d) && !/schiste/.test(d)) return 'quartz';
    if (/schiste/.test(d)) return /alter|argil|alternance/.test(d) ? 'schisteA' : 'schiste';
    if (/argil|limon|marne/.test(d)) return 'argile';
    if (/sable|grave|gravier/.test(d)) return 'sable';
    if (/calcai|tuf/.test(d)) return 'calc';
    return 'roche';
  }
  function tracer(P, M, ZT, xL, xR, mm, ySeat, tn) {
    const TR = M.trace, S = M.S, t = S.trace, f2 = (v) => fr(v, 2);
    if (TR) {
      const sh = (q) => [q[0], q[1] + ZT(q[0])];
      P.forEach((p) => {
        if (p.k === 'poly') p.pts = p.pts.map(sh);
        else if (p.k === 'dim' || p.k === 'brk') { p.a = sh(p.a); p.b = sh(p.b); }
        else if (p.k === 'text' || p.k === 'title') p.p = sh(p.p);
      });
    }
    let yMin = Infinity;
    P.forEach((p) => { if (p.k === 'poly' && p.lay !== 'sol') p.pts.forEach((q) => { if (q[1] < yMin) yMin = q[1]; }); });
    const ob = t.obstacle, i0 = P.length;
    if (TR) {
      // cotes d'appui et d'arase des fondations
      TR.sup.forEach((s, k) => {
        const sp = M.supports[k];
        text(P, [sp.x + 0.5, s.zSeat - 0.05], 'Z = ' + f2(s.zSeat), { ht: 1.7, anchor: 'start', dy: -2.2, lay: 'note' });
        const yf = s.zSeat - sp.H;
        text(P, [sp.x + 0.5, yf], 'Z = ' + f2(yf), { ht: 1.7, anchor: 'start', dy: 0.8, lay: 'note' });
      });
      if (ob.type === 'oued') {
        if (ob.phe) { line(P, [xL, ob.phe], [xR, ob.phe], 'eau'); text(P, [xL + 1, ob.phe], 'PHE = ' + f2(ob.phe), { ht: 1.9, anchor: 'start', dy: 3.2, lay: 'note' }); }
        if (ob.zFond && ob.aff > 0) { const za = ob.zFond - ob.aff; line(P, [xL + 8, za], [xR - 8, za], 'aff'); text(P, [xR - 8, za], 'Limite des affouillements ' + f2(za), { ht: 1.8, anchor: 'end', dy: 0.8, lay: 'note' }); }
      } else if ((ob.type === 'voie' || ob.type === 'route') && ob.pk && ob.zVoie) {
        const x = ob.pk - t.pk0, rail = ob.type === 'voie';
        rect(P, x - (rail ? 1.5 : 3.5), ob.zVoie, x + (rail ? 1.5 : 3.5), ob.zVoie - (rail ? 0.55 : 0.3), rail ? 'ballast' : 'rev');
        line(P, [x, ob.zVoie - 1], [x, ob.zVoie + Math.max(ob.gabarit, 1) + 0.5], 'axe');
        if (ob.gabarit > 0) dim(P, [x + 2, ob.zVoie], [x + 2, ob.zVoie + ob.gabarit], 'v', 2, 'gabarit ' + f2(ob.gabarit));
        text(P, [x, ob.zVoie - (rail ? 0.55 : 0.3)], (ob.nom || (rail ? 'Voie ferrée' : 'Route')) + ' — Z = ' + f2(ob.zVoie), { ht: 1.8, dy: -3, lay: 'note' });
      }
    }
    // sondages
    const SD = (S.geo && S.geo.sondages || []).filter((d) => Number.isFinite(+d.pk) && d.pk !== null && d.pk !== '' && Number.isFinite(+d.z) && +d.z !== 0);
    const usedSol = new Set();
    const tnAtX = (x) => { if (!tn || !tn.length) return 0; if (x <= tn[0][0]) return tn[0][1]; for (let i = 0; i < tn.length - 1; i++) if (x <= tn[i + 1][0]) { const a = tn[i], b = tn[i + 1]; return a[1] + (b[1] - a[1]) * (x - a[0]) / Math.max(1e-9, b[0] - a[0]); } return tn[tn.length - 1][1]; };
    SD.forEach((d) => {
      let x = (+d.pk) - (TR ? t.pk0 : 0);
      { // sondage au droit d'un appui : dessiné à côté, vers l'intérieur de l'ouvrage (repère d'implantation conservé)
        const sp = M.supports.find((q) => Math.abs(q.x - x) < 3 + (q.fo && (q.fo.B || q.fo.Lx) ? (q.fo.B || q.fo.Lx) / 2 : 0));
        if (sp) { const sg = sp.j === 0 ? 1 : sp.kind === 'culee' ? -1 : 1, x0 = x; x = sp.x + sg * (((sp.fo && (sp.fo.B || sp.fo.Lx)) || 3) / 2 + mm(16)); line(P, [x0, tnAtX(x0)], [x, tnAtX(x)], 'lead'); }
      }
      const zN = +d.z, fin = +d.fin || Math.max(1, ...(d.lithologie || []).map((c) => +c.z || 0)), w = mm(4);
      // sans tracé : la tête du sondage est calée sur le terrain dessiné, les cotes NGM restent celles du sondage
      const dz = TR ? 0 : tnAtX(x) - zN, zt = zN + dz, fz = (z) => f2(z - dz);
      const L = (d.lithologie || []).slice().sort((a, b) => a.z - b.z);
      if (!L.length) rect(P, x - w / 2, zt, x + w / 2, zt - fin, 'sond');
      const fd = (v) => fr(v, 2);   // profondeur depuis la tête du sondage
      text(P, [x - w / 2 - mm(0.8), zt], '0,00', { ht: 1.4, anchor: 'end', dy: -0.5, lay: 'note' });
      L.forEach((c, k) => {
        const z1 = zt - c.z, z2 = zt - (k + 1 < L.length ? L[k + 1].z : fin), sol = solType(c.desc);
        rect(P, x - w / 2, z1, x + w / 2, z2, 'sol_' + sol); usedSol.add(sol);   // même hachure pour un même sol
        if (k) line(P, [x - w / 2, z1], [x + w / 2 + mm(1.5), z1], 'note');
        text(P, [x + w / 2 + mm(1.2), (z1 + z2) / 2], String(c.desc || '').slice(0, 34), { ht: 1.5, anchor: 'start', dy: -0.5, lay: 'note' });
        if (k) text(P, [x - w / 2 - mm(0.8), z1], fd(c.z), { ht: 1.4, anchor: 'end', dy: -0.5, lay: 'note' });
      });
      text(P, [x - w / 2 - mm(0.8), zt - fin], fd(fin), { ht: 1.4, anchor: 'end', dy: -0.5, lay: 'note' });
      // essais pressiométriques : pl* et EM (MPa) à chaque profondeur d'essai, cotés à gauche du sondage
      (d.essais || []).forEach((e) => { const ze = zt - e.z; line(P, [x - w / 2, ze], [x - w / 2 - mm(1), ze], 'note'); text(P, [x - w / 2 - mm(8), ze], (e.sup ? '>' : '') + fr(e.pl, 2) + ' / ' + fr(+e.em || +e.EM || 0, 1), { ht: 1.5, anchor: 'end', dy: -0.45, lay: 'note' }); });
      if ((d.essais || []).length) text(P, [x - w / 2 - mm(8), zt], 'pl (MPa) / EM (MPa)', { ht: 1.5, anchor: 'end', dy: 1.6, lay: 'note' });
      text(P, [x, zt], 'Z = ' + f2(zN), { ht: 1.4, dy: 5.2, lay: 'note' });
      if (+d.nappe > 0) { const zn = zt - d.nappe; poly(P, [[x - mm(1.6), zn + mm(1.4)], [x + mm(1.6), zn + mm(1.4)], [x, zn]], 'eauF'); }
      text(P, [x, zt], d.sondage || 'S', { ht: 2.2, dy: 2, lay: 'titre', bold: true });
      yMin = Math.min(yMin, zt - fin);
    });
    if (false && usedSol.size) {   // légende des sols — non portée sur les plans de ponts (KLE) (une hachure par nature de sol)
      const lx = xL + mm(4); let ly = Math.min(yMin, ...(tn || [[0, 0]]).map((q) => q[1])) - mm(12);
      text(P, [lx, ly + mm(5)], 'LÉGENDE DES SOLS', { ht: 2, anchor: 'start', lay: 'note', bold: true });
      [...usedSol].forEach((sl, i) => { const yy = ly - i * mm(6); rect(P, lx, yy, lx + mm(8), yy - mm(4), 'sol_' + sl); text(P, [lx + mm(10), yy - mm(2)], SOL_LAB[sl], { ht: 1.8, anchor: 'start', dy: -0.6, lay: 'note' }); });
      yMin = Math.min(yMin, ly - usedSol.size * mm(6));
    }
    if (!TR) return;
    // guitare (profil en long)
    const rh = mm(7), xg = xL - mm(48), y0 = yMin - mm(9);
    const rows = [['Abscisses (PK)', (s) => f2(s.pk)], ['Altitudes projet (LR)', (s) => f2(s.LR)], ['Altitudes TN', (s) => (s.TN == null ? '—' : f2(s.TN))], ['Arase des fondations', (s) => f2(s.zSeat - M.supports[s.j].H)]];
    const nr = rows.length + 1;
    for (let r = 0; r <= nr; r++) line(P, [xg, y0 - r * rh], [xR, y0 - r * rh], 'guit');
    line(P, [xg, y0], [xg, y0 - nr * rh], 'guit'); line(P, [xL, y0], [xL, y0 - nr * rh], 'guit'); line(P, [xR, y0], [xR, y0 - nr * rh], 'guit');
    rows.forEach(([lab, fn], r) => {
      const yr = y0 - (r + 0.5) * rh;
      text(P, [xg + mm(2), yr], lab, { ht: 2, anchor: 'start', dy: -0.7, lay: 'note' });
      TR.sup.forEach((s, k) => text(P, [M.supports[k].x, yr], fn(s), { ht: 1.9, dy: -0.7, lay: 'note' }));
    });
    TR.sup.forEach((s, k) => line(P, [M.supports[k].x, y0], [M.supports[k].x, y0 - rows.length * rh], 'guitF'));
    const yp = y0 - (rows.length + 0.5) * rh;
    text(P, [xg + mm(2), yp], 'Pentes et rampes', { ht: 2, anchor: 'start', dy: -0.7, lay: 'note' });
    const pct = (v) => (v > 0 ? '+' : '') + fr(v, 2) + ' %';
    const Ltot = M.Ltot;
    if (t.Rv > 0 && Math.abs(t.p2 - t.p1) > 1e-9) {
      const T_ = t.Rv * Math.abs(t.p2 - t.p1) / 200, xs_ = t.pkS - t.pk0;
      text(P, [Math.max(xL + 4, (xL + xs_ - T_) / 2), yp], 'p = ' + pct(t.p1), { ht: 1.9, dy: -0.7, lay: 'note' });
      text(P, [xs_, yp], 'R = ' + fr(t.Rv, 0) + ' m', { ht: 1.9, dy: -0.7, lay: 'note' });
      text(P, [Math.min(xR - 4, (xs_ + T_ + xR) / 2), yp], 'p = ' + pct(t.p2), { ht: 1.9, dy: -0.7, lay: 'note' });
    } else text(P, [Ltot / 2, yp], 'p = ' + pct(t.p1) + '  ·  L = ' + fr(xR - xL, 2) + ' m', { ht: 1.9, dy: -0.7, lay: 'note' });
    tagFrom(P, i0, 'trace');
  }

  /* ───────── Vue en plan ───────── */
  function planScene(M, o) {
    const P = [], S = M.S, t = S.trace, TR = M.trace, n = M.xs.length - 1, xs = M.xs, Ltot = M.Ltot, W = M.W, dab = M.dab;
    const ech = (o && o.ech) || pickScale(Ltot + 2 * dab + 30, 420, [100, 150, 200, 250, 500, 1000, 2000]);
    const mm = (v) => v * ech / 1000;
    const g2r = (g) => g * Math.PI / 200;
    // repère local : axe au départ selon +x ; courbure éventuelle de rayon R (R > 0 : virage à droite)
    const R = TR ? t.R : 0;
    const ax = (s) => {                                   // point d'axe et tangente à l'abscisse curviligne s depuis C0
      if (!R) return { p: [s, 0], u: [1, 0] };
      const ph = s / R;
      return { p: [R * Math.sin(ph), -R * (1 - Math.cos(ph))], u: [Math.cos(ph), -Math.sin(ph)] };
    };
    const at = (s, d) => { const a = ax(s); return [a.p[0] - a.u[1] * d, a.p[1] + a.u[0] * d]; };   // d > 0 : à gauche
    const beta = g2r(S.biais);
    const band = (s0, s1, d0, d1, lay) => {
      const k = Math.max(2, Math.ceil(Math.abs(s1 - s0) / 2)), A = [], B = [];
      for (let i = 0; i <= k; i++) { const s = s0 + (s1 - s0) * i / k; A.push(at(s, d0)); B.push(at(s, d1)); }
      poly(P, A.concat(B.reverse()), lay);
    };
    // ligne d'appui (biaise) passant par l'axe en s, demi-longueur l
    const supLine = (s, l) => { const a = ax(s), c = Math.cos(beta), sn = Math.sin(beta); const d = [a.u[0] * c - a.u[1] * sn, a.u[1] * c + a.u[0] * sn]; return [[a.p[0] - d[0] * l, a.p[1] - d[1] * l], [a.p[0] + d[0] * l, a.p[1] + d[1] * l], d, a]; };
    // obstacle
    const ob = t.obstacle;
    if (ob.type === 'oued') {
      let s0 = n > 1 ? xs[1] - 3 : 2, s1 = n > 1 ? xs[n - 1] + 3 : xs[n] - 2;
      if (TR && TR.hasTN && ob.phe) {                  // lit mouillé : TN sous les PHE
        const wet = []; for (let k = 0; k <= 200; k++) { const x = -dab + (Ltot + 2 * dab) * k / 200; if (C.tnAt(t, t.pk0 + x) < ob.phe) wet.push(x); }
        if (wet.length) { s0 = wet[0]; s1 = wet[wet.length - 1]; }
      }
      const hl = W / 2 / Math.max(0.3, Math.sin(beta)) + 6;
      const [a0, b0] = supLine(s0, hl), [a1, b1] = supLine(s1, hl);
      poly(P, [a0, b0, b1, a1], 'eauP');
      const [, , , am] = supLine((s0 + s1) / 2, 0);
      text(P, [am.p[0], am.p[1] - W / 2 - mm(9)], ob.nom || 'Oued', { ht: 2.4, lay: 'note' });
    } else if (ob.type === 'voie' || ob.type === 'route') {
      const s = (ob.pk || t.pk0 + Ltot / 2) - t.pk0, hl = W / 2 / Math.max(0.3, Math.sin(beta)) + 6;
      const [a, b, d] = supLine(s, hl), nrm = [-d[1], d[0]], e = ob.type === 'voie' ? 2.2 : 4;
      poly(P, [[a[0] - nrm[0] * e, a[1] - nrm[1] * e], [b[0] - nrm[0] * e, b[1] - nrm[1] * e], [b[0] + nrm[0] * e, b[1] + nrm[1] * e], [a[0] + nrm[0] * e, a[1] + nrm[1] * e]], ob.type === 'voie' ? 'ballastP' : 'routeP');
      line(P, a, b, 'axe');
      text(P, [b[0], b[1]], ob.nom || (ob.type === 'voie' ? 'Voie ferrée' : 'Route'), { ht: 2.2, anchor: 'start', dy: 1, lay: 'note' });
    }
    // tablier
    const i0 = P.length;
    band(-dab, Ltot + dab, -W / 2, W / 2, 'vuL');
    const tg = S.usage === 'rail' ? 0 : S.profil.trottoirG, td = S.usage === 'rail' ? 0 : S.profil.trottoirD;
    if (tg > 0) { const A = [], k = 40; for (let i = 0; i <= k; i++) A.push(at(-dab + (Ltot + 2 * dab) * i / k, W / 2 - tg)); poly(P, A, 'vuT', false); }
    if (td > 0) { const A = [], k = 40; for (let i = 0; i <= k; i++) A.push(at(-dab + (Ltot + 2 * dab) * i / k, -W / 2 + td)); poly(P, A, 'vuT', false); }
    { const A = [], k = 40; for (let i = 0; i <= k; i++) A.push(at(-dab - 10 + (Ltot + 2 * dab + 20) * i / k, 0)); poly(P, A, 'axe', false); }
    if (M.sec.jumeaux) [-1, 1].forEach((sg) => { const A = [], k = 40; for (let i = 0; i <= k; i++) A.push(at(-dab + (Ltot + 2 * dab) * i / k, sg * Math.max(M.sec.joint / 2, 0.05))); poly(P, A, 'vuT', false); });   // joint longitudinal entre tabliers jumelés
    tagFrom(P, i0, 'tablier');
    // appuis
    M.supports.forEach((sp) => {
      const i1 = P.length, hl = W / 2 / Math.max(0.3, Math.sin(beta));
      const [a, b, d, A] = supLine(sp.x, hl + 1.5);
      line(P, a, b, 'axe');
      text(P, [b[0] + d[0] * 1.2, b[1] + d[1] * 1.2], sp.id, { ht: 3, lay: 'titre', bold: true, dy: -1 });
      const f = sp.fo, g = sp.geo;
      // emprise de la fondation (parallélogramme biais)
      const isC = sp.kind === 'culee', o = sp.j === 0 ? -1 : 1;
      const RC = isC ? C.culeeProfil(sp) : null, xf = isC ? sp.x + o * RC.uc : sp.x;
      const B = f.mode === 'pieux' ? (f.Lx || f.B || 2) : f.B, L = f.mode === 'pieux' ? (f.Ly || f.L || W) : f.L;
      const c = ax(xf).p, u = ax(xf).u, ds = supLine(xf, 1)[2];
      const hb = B / 2 / Math.max(0.3, Math.sin(beta)), hL = L / 2;
      const cys = f.split ? f.split.centers : [0];
      cys.forEach((cy) => { const cc = [c[0] + ds[0] * cy, c[1] + ds[1] * cy]; if (B > 0 && L > 0) poly(P, [[cc[0] - u[0] * hb - ds[0] * hL, cc[1] - u[1] * hb - ds[1] * hL], [cc[0] + u[0] * hb - ds[0] * hL, cc[1] + u[1] * hb - ds[1] * hL], [cc[0] + u[0] * hb + ds[0] * hL, cc[1] + u[1] * hb + ds[1] * hL], [cc[0] - u[0] * hb + ds[0] * hL, cc[1] - u[1] * hb + ds[1] * hL]], 'vu'); });
      if (f.mode === 'pieux') for (const cy of cys) for (let r = 0; r < f.nr; r++) for (let m = 0; m < f.m; m++) {
        const ex = (r - (f.nr - 1) / 2) * f.s, ey = cy + (f.ys ? f.ys[m] : (m - (f.m - 1) / 2) * (f.sy || f.s));
        circ(P, c[0] + u[0] * ex / Math.max(0.3, Math.sin(beta)) + ds[0] * ey, c[1] + u[1] * ex / Math.max(0.3, Math.sin(beta)) + ds[1] * ey, f.D / 2, 'vu');
      }
      if (isC && g.retours) {                          // murs en retour
        const md = g.retours.mode, u0 = md === 'U' ? RC.uf : md === 'AV' ? RC.ub - g.sommier.b : RC.ub, u1 = md === 'U' ? RC.uE : md === 'AV' ? RC.ub : RC.ub + g.retours.L, Lw = md === 'U' ? W : (g.sommier.L || W);
        if (md !== 'aucun') [-1, 1].forEach((sd) => { const p0 = at(sp.x + o * u0, sd * (Lw / 2 - g.retours.e / 2)), p1 = at(sp.x + o * u1, sd * (Lw / 2 - g.retours.e / 2)); line(P, p0, p1, 'beton'); });
        if (g.mur) { const a = at(sp.x + o * RC.uf, -W / 2), b = at(sp.x + o * RC.uf, W / 2); line(P, a, b, 'beton'); }
      }
      // chevêtre, colonnes / fûts (cachés sous le tablier), appareils d'appui, dalles de transition — plans d'ensemble KLE
      { const sb = Math.max(0.3, Math.sin(beta)), rc = (x, cy, hu, hd, lay) => { const q = ax(x), cc = [q.p[0] + ds[0] * cy, q.p[1] + ds[1] * cy], uu = q.u; poly(P, [[cc[0] - uu[0] * hu - ds[0] * hd, cc[1] - uu[1] * hu - ds[1] * hd], [cc[0] + uu[0] * hu - ds[0] * hd, cc[1] + uu[1] * hu - ds[1] * hd], [cc[0] + uu[0] * hu + ds[0] * hd, cc[1] + uu[1] * hu + ds[1] * hd], [cc[0] - uu[0] * hu + ds[0] * hd, cc[1] - uu[1] * hu + ds[1] * hd]], lay); };
        if (!isC && g.ch && g.ch.L) rc(sp.x, 0, g.ch.b / 2 / sb, g.ch.L / 2, 'vu');
        const fu = isC ? g.colonnes : g.fut;
        if (fu && fu.pos) fu.pos.forEach((py) => { const q = ax(sp.x).p; if (fu.sec === 'rect' || fu.section === 'rect') rc(sp.x, py, (fu.D || fu.b) / 2 / sb, (fu.b || fu.D) / 2, 'vu'); else circ(P, q[0] + ds[0] * py, q[1] + ds[1] * py, (fu.D || 1) / 2, 'vu', 24); });
        (sp.lines || []).forEach((ln) => { const ap = ln.app; if (!ap || !ap.a) return; M.sec.bear.forEach((by) => rc(ln.x, by / sb, ap.a / 2000 / sb, ap.b / 2000, 'app2')); });
        if (isC && g.dt && g.dt.L) { const x0d = sp.x + o * (dab + 0.05 + (g.egg || 0.3)), x1d = x0d + o * g.dt.L; rc((x0d + x1d) / 2, 0, g.dt.L / 2 / sb * sb, (g.dt.B || W) / 2, 'vu'); const q = ax((x0d + x1d) / 2).p; text(P, [q[0], q[1]], 'DALLE DE TRANSITION', { ht: 1.6, lay: 'note', dy: -0.6 }); }
      }
      if (TR && TR.coords) {
        const s = TR.sup[sp.j];
        text(P, [A.p[0] - d[0] * (hl + 2), A.p[1] - d[1] * (hl + 2)], 'X = ' + fr(s.X, 3), { ht: 1.7, anchor: 'start', dy: -1, lay: 'note' });
        text(P, [A.p[0] - d[0] * (hl + 2), A.p[1] - d[1] * (hl + 2)], 'Y = ' + fr(s.Y, 3), { ht: 1.7, anchor: 'start', dy: -3.4, lay: 'note' });
      }
      tagFrom(P, i1, sp.id);
    });
    // cotes, biais, directions
    let yTop = -Infinity; for (let k = 0; k <= 40; k++) yTop = Math.max(yTop, at(-dab + (Ltot + 2 * dab) * k / 40, W / 2)[1]);
    const dp = (x) => [ax(x).p[0], yTop + 3];                 // cotes projetées sur une ligne de rappel commune
    for (let i = 0; i < n; i++) dim(P, dp(xs[i]), dp(xs[i + 1]), 'h', 4, fr(xs[i + 1] - xs[i], 2));
    if (n > 1) dim(P, dp(0), dp(Ltot), 'h', 11, fr(Ltot, 2));
    { // cotes transversales à l'about droit : largeur totale, trottoirs, chaussée ; axe de l'ouvrage
      const xe = Ltot + dab, q = ax(xe + 5).p, tgg = tg || 0, tdd = td || 0, xd = q[0] + mm(8);
      const ys = [-W / 2].concat(tdd > 0 ? [-W / 2 + tdd] : [], tgg > 0 ? [W / 2 - tgg] : [], [W / 2]).map((y) => at(xe, y)[1]);
      for (let k = 0; k < ys.length - 1; k++) dim(P, [xd, ys[k]], [xd, ys[k + 1]], 'v', 0, fr(ys[k + 1] - ys[k], 2));
      dim(P, [xd + mm(8), ys[0]], [xd + mm(8), ys[ys.length - 1]], 'v', 0, fr(W, 2));
      text(P, at(Ltot / 2, 0), "AXE DE L'OUVRAGE", { ht: 1.8, lay: 'note', dy: -0.8 });
    }
    if (S.biais < 99.9) { const [a] = supLine(0, W / 2 + 4); text(P, a, 'biais ' + fr(S.biais, 1) + ' gr', { ht: 2.2, anchor: 'end', dy: -3.5, lay: 'note' }); }
    if (t.versG) text(P, at(-dab - 10, 0), '← ' + t.versG, { ht: 2.3, anchor: 'start', dy: 2.2, lay: 'note' });
    if (t.versD) text(P, at(Ltot + dab + 10, 0), t.versD + ' →', { ht: 2.3, anchor: 'end', dy: 2.2, lay: 'note' });
    if (TR && R) text(P, at(Ltot / 2, -W / 2 - 3), 'Axe en courbe R = ' + fr(Math.abs(R), 0) + ' m', { ht: 2, dy: -3, lay: 'note' });
    title(P, [ax(Ltot / 2).p[0], yTop + 3 + mm(24)], 'VUE EN PLAN', ech);
    return { P, ech, titre: 'VUE EN PLAN — échelle 1/' + ech };
  }

  /* ───────── Coupe transversale (tablier + pile) ───────── */
  function secScene(M, o) {
    o = o || {};
    const part = o.part || 'pile';
    const P = [], h = M.h, sec = M.sec, W = M.W, rail = M.S.usage === 'rail', S = M.S, fam = M.T.famille;
    const ech = o.ech || pickScale(W + 4, 190, [20, 25, 50, 75, 100, 200]);
    const mm = (v) => v * ech / 1000;
    const f2 = (v) => (Math.round(Math.abs(v) * 100 + 1e-6) / 100).toFixed(2).replace(/^0\./, '.');
    const buts = [];
    const dh = (x1, y1, x2, y2, yl, s_) => dim(P, [x1, y1], [x2, y2], 'h', ((Number.isFinite(yl) ? yl : Math.max(y1, y2)) - Math.max(y1, y2)) * 1000 / ech, s_ || frn(Math.abs(x2 - x1)));
    // dévers en toit (2,5 % de part et d'autre de l'axe / du joint) — comme les coupes des plans KLE :
    // hourdis et superstructures suivent la pente, chaque poutre est abaissée de p·|x| (talon horizontal, table inclinée)
    const pv = rail ? 0 : 0.025, dyx = (x) => -pv * Math.abs(x);
    const ybeam = (x) => -h + dyx(x);                         // dessous du talon d'une poutre d'axe x
    const tb = fam === 'poutres' ? sec.info.eh + sec.info.etab + 0.10 : 0;
    sec.polys.forEach((pg) => {
      let pts = pg.pts;
      if (o.appui && pg.role === 'poutre' && fam === 'poutres' && sec.info.b0) {   // section sur appuis : âme épaissie à .40
        const xb = (Math.min(...pts.map((q) => q[0])) + Math.max(...pts.map((q) => q[0]))) / 2;
        pts = pts.map((q) => (Math.abs(Math.abs(q[0] - xb) - sec.info.b0 / 2) < 0.004 ? [xb + Math.sign(q[0] - xb) * (sec.info.bA || 0.4) / 2, q[1]] : q));
      }
      if (pv && pg.role === 'poutre' && fam === 'poutres') {
        const xb = (Math.min(...pts.map((q) => q[0])) + Math.max(...pts.map((q) => q[0]))) / 2;
        pts = pts.map((q) => [q[0], q[1] + (q[1] >= -tb - 1e-9 ? dyx(q[0]) : dyx(xb))]);   // table inclinée, âme et talon translatés
      }
      let dsD = false;
      if (pv && fam === 'dalle' && pg.role === 'dalle' && sec.info.er != null) {   // dévers sur l'extrados et les encorbellements ; nervure à intrados horizontal
        const out = []; pts.forEach((a, n) => { const b = pts[(n + 1) % pts.length]; out.push(a); if (Math.abs(a[1]) < 1e-9 && Math.abs(b[1]) < 1e-9 && a[0] * b[0] < 0) out.push([0, 0]); });
        pts = out.map((q) => [q[0], q[1] + (q[1] >= -sec.info.er - 1e-6 ? dyx(q[0]) : 0)]); dsD = true;
      }
      P.push({ k: 'poly', pts, lay: pg.mat === 'acier' ? 'acier' : 'hachD', closed: true, ds: (!!pv && pg.role === 'poutre') || dsD });
    });
    if (fam === 'poutres' && sec.info.btab) {        // prédalles (.060) posées de .060 sur les tables
      const i = sec.info, bx = sec.bear;
      for (let k = 0; k < bx.length - 1; k++) {
        const xa = bx[k] + i.btab / 2, xb = bx[k + 1] - i.btab / 2;
        if (sec.jumeaux && bx[k] < 0 && bx[k + 1] > 0) continue;
        const pr_ = i.prR || 0.06, pe_ = i.pre || 0.06; if (xb - xa > 0.1) rect(P, xa - pr_, -i.eh, xb + pr_, -i.eh + pe_, 'pred');   // prédalle posée sur les tables (appui .060), dans l'épaisseur du hourdis
      }
    }
    const lc = sec.jumeaux ? (S.tablier.lcentre || 1.02) : 0;
    if (sec.jumeaux && !rail) {   // longrine au centre sur le joint
      rect(P, -lc / 2, 0, lc / 2, 0.24, 'vuB');
      rect(P, -0.29, 0.03, 0.29, 0.21, 'equip');
      line(P, [0, 0.24], [0, -h - 0.2], 'note');
    }
    tagFrom(P, 0, 'tablier');
    if (fam === 'poutres' && part !== 'tablier') {   // entretoise d'about vue (coupes sur appuis seulement)
      const i = sec.info;
      for (let k = 0; k < sec.bear.length - 1; k++) {
        if (sec.jumeaux && sec.bear[k] < 0 && sec.bear[k + 1] > 0) continue;
        const xa = sec.bear[k] + i.b0 / 2, xb = sec.bear[k + 1] - i.b0 / 2;
        rect(P, xa, -i.eh - i.etab - 0.10, xb, -(h - 0.25), 'vuT');
      }
    }
    if (fam === 'mixte') {
      const a = sec.info.a, yt = -sec.info.hs - 0.15, yb = -h + 0.25;
      rect(P, -a / 2 + 0.02, yt, a / 2 - 0.02, yt - Math.max(0.4, (yt - yb) * 0.55), 'vu');
    }

    // ── superstructures ──
    const iEq = P.length;
    let top = 0;
    if (rail) {
      const ax = M.PT.axesVoies, xa = Math.min.apply(null, ax) - 2.3, xb = Math.max.apply(null, ax) + 2.3;
      const xl = Math.max(xa, -W / 2 + 0.9), xr = Math.min(xb, W / 2 - 0.9);
      if (S.equip.etancheite) line(P, [xl, 0.02], [xr, 0.02], 'etan');
      poly(P, [[xl, 0.03], [xr, 0.03], [xr - 0.9, 0.62], [xl + 0.9, 0.62]], 'ballast');
      ax.forEach((x, i) => {
        rect(P, x - 1.3, 0.40, x + 1.3, 0.62, 'vuB');
        [-0.7175, 0.7175].forEach((d) => poly(P, [[x + d - 0.075, 0.62], [x + d + 0.075, 0.62], [x + d + 0.012, 0.645], [x + d + 0.012, 0.74], [x + d + 0.035, 0.74], [x + d + 0.035, 0.79], [x + d - 0.035, 0.79], [x + d - 0.035, 0.74], [x + d - 0.012, 0.74], [x + d - 0.012, 0.645]], 'acier'));
        line(P, [x, -h - 0.2], [x, 2.0], 'axe');
        text(P, [x, 2.0], 'Voie ' + (i + 1), { ht: 2.2, dy: 1.5 });
      });
      [-1, 1].forEach((o) => {        // corniche-caniveau préfabriquée et garde-corps
        const xe = o * W / 2;
        poly(P, [[xe, 0.70], [xe - o * 0.25, 0.70], [xe - o * 0.25, 0.25], [xe - o * 0.85, 0.25], [xe - o * 0.85, 0.0], [xe, 0.0], [xe, -0.45], [xe + o * 0.05, -0.45], [xe + o * 0.05, 0.70]].map((q) => q), 'corn');
        rect(P, xe - o * 0.80, 0.05, xe - o * 0.30, 0.22, 'vuL');
        line(P, [xe - o * 0.10, 0.70], [xe - o * 0.10, 1.70], 'gc'); line(P, [xe - o * 0.10, 1.70], [xe - o * 0.45, 1.70], 'gc');
      });
      top = 2.2;
      if (ax.length > 1) for (let i = 0; i < ax.length - 1; i++) dim(P, [ax[i], 2.0], [ax[i + 1], 2.0], 'h', 4, frn(ax[i + 1] - ax[i]));
    } else {
      const tG = S.profil.trottoirG, tD = S.profil.trottoirD, w = S.profil.roulable;
      const x1 = -W / 2 + tG, x2 = x1 + w, rev = S.equip.revetement;
      // revêtement (épaisseur constante, suit le dévers) et étanchéité
      if (rev > 0) {
        const zones = lc ? [[x1, -lc / 2], [lc / 2, x2]] : [[x1, x2]];
        zones.forEach(([a, b]) => { rect(P, a, 0.005, b, rev, 'rev'); if (S.equip.etancheite) line(P, [a, 0.003], [b, 0.003], 'etan'); });
        const xr = lc ? (lc / 2 + x2) / 2 : w * 0.16;
        [-1, 1].forEach((o) => {
          if (lc) {
            leader(P, [o * xr - 0.25 * o, rev], [o * xr - o * 1.6, rev + 0.75], 'Revêtement ' + fr(rev * 100, 0) + 'cm', o < 0 ? 'start' : 'end');
            if (S.equip.etancheite) leader(P, [o * xr - 0.6 * o, 0.0], [o * xr - o * 1.6, rev + 0.45], 'Etanchéité 5mm', o < 0 ? 'start' : 'end');
          } else if (o > 0) {   // tablier unique : repères d'un seul côté
            leader(P, [xr, rev], [xr + 0.5, rev + 0.95], 'Revêtement ' + fr(rev * 100, 0) + 'cm');
            if (S.equip.etancheite) leader(P, [xr - 0.35, 0.0], [xr + 0.5, rev + 0.65], 'Etanchéité 5mm');
          }
          const xa = o * (lc ? (lc / 2 + x2) / 2 + 1.6 : o > 0 ? w * 0.36 : w * 0.30), xb = xa + o * 1.2;   // flèche de pente
          line(P, [xa, rev + 0.32], [xb, rev + 0.32 - 1.2 * pv], 'pente');
          line(P, [xb, rev + 0.32 - 1.2 * pv], [xb - o * 0.18, rev + 0.36 - 1.2 * pv], 'pente');
          text(P, [(xa + xb) / 2, rev + 0.36], '2.5%', { ht: 2.4, dy: 0.6, lay: 'note' });
        });
      }
      [-1, 1].forEach((o) => {
        const xe = o * W / 2, tw = o < 0 ? tG : tD, xin = o < 0 ? x1 : x2, hc = S.equip.corniches ? 0.25 : 0;
        // corniche préfabriquée arrondie, débordant du nu (BLE) et enveloppant la rive du hourdis — plan KLE
        const ht = 0.24, xe2 = xe;
        if (S.equip.corniches) {
          const c = [[xe2 - o * 0.23, ht]];
          for (let k = 0; k <= 14; k++) { const a = (80 - k * 170 / 14) * Math.PI / 180; c.push([xe2 + o * (0.05 + 0.27 * Math.cos(a)), -0.05 + 0.30 * Math.sin(a)]); }
          c.push([xe2, -0.35], [xe2, 0], [xe2 - o * 0.23, 0]);
          poly(P, c, 'corn');
        }
        // trottoir : bloc d'ancrage BN4 (orange hachuré), fourreaux, longrine de relevage L.R
        if (tw > 0.7) {
          const xa = xe2 - o * 0.23, xo = xe2 - o * 0.65;
          rect(P, xo, 0, xin + o * 0.12, ht, 'vuB');
          rect(P, xa, 0, xo, ht, 'orH');
          const nf = Math.max(1, Math.min(4, Math.floor((Math.abs(xin - xo) - 0.35) / 0.22)));
          for (let k = 0; k < nf; k++) circ(P, xo - o * (0.17 + k * 0.22), ht / 2, 0.065, 'four', 18);
          rect(P, xin + o * 0.12, 0, xin, ht, 'lr');
          leader(P, [xin + o * 0.03, ht * 0.7], [xin + o * 0.55, ht + 0.75], 'L.R', o < 0 ? 'start' : 'end');
        }
        const yb = tw > 0.7 ? ht : 0;
        if (S.equip.retenue === 'BN4') {               // barrière BN4 : poteau sur le bloc d'ancrage, entretoises côté chaussée
          const xb0 = xe2 - o * 0.27, xp = xe2 - o * 0.52, yt = yb + 1.0;
          poly(P, [[xb0, yb], [xp, yb], [xp, yt], [xp + o * 0.12, yt]], 'bn4');
          [0.30, 0.55, 0.80].forEach((z) => rect(P, xp, yb + z - 0.035, xp - o * 0.07, yb + z + 0.035, 'bn4'));
          rect(P, xp + o * 0.02, yt - 0.02, xp - o * 0.07, yt + 0.04, 'bn4');
          leader(P, [xp - o * 0.03, yb + 0.70], [xp - o * 0.65, yb + 1.25], 'BN4', o < 0 ? 'start' : 'end');
        } else if (S.equip.retenue === 'GBA') {
          const xp = xin - o * 0.30;
          poly(P, [[xp - 0.30, yb], [xp + 0.30, yb], [xp + 0.12, yb + 0.25], [xp + 0.08, yb + 0.80], [xp - 0.08, yb + 0.80], [xp - 0.12, yb + 0.25]], 'beton');
        }
        // dispositif anti-jet de pierres (BLE, montant double) : en retrait du nu, vers la BN4, retour de tête vers l'intérieur du pont
        const xg = xe2 - o * 0.14;
        [0, 0.035].forEach((d) => poly(P, [[xg - o * d, ht], [xg - o * d, ht + 1.95], [xg - o * (0.13 + d), ht + 2.18]], 'ble', false));
        leader(P, [xg - o * 0.02, ht + 1.55], [xg - o * 0.60, ht + 1.95], 'BLE', o < 0 ? 'start' : 'end');
      });
      top = 2.3;
    }
    // application du dévers à tout ce qui a été dessiné (sauf poutres déjà traitées)
    if (pv) {
      for (let k = 0; k < P.length; k++) {
        const q = P[k];
        if (q.k === 'poly' && !q.ds) {
          let pts = q.pts;
          if (q.closed !== false && pts.length > 2) {      // sommet ajouté sur l'axe pour que le toit se plie
            const out = [];
            pts.forEach((a, n) => { const b = pts[(n + 1) % pts.length]; out.push(a); if ((a[0] < -1e-9 && b[0] > 1e-9) || (a[0] > 1e-9 && b[0] < -1e-9)) { const t = -a[0] / (b[0] - a[0]); out.push([0, a[1] + t * (b[1] - a[1])]); } });
            pts = out;
          } else if (pts.length === 2 && ((pts[0][0] < -1e-9 && pts[1][0] > 1e-9) || (pts[0][0] > 1e-9 && pts[1][0] < -1e-9)) && Math.abs(pts[0][1] - pts[1][1]) < 1e-9) pts = [pts[0], [0, pts[0][1]], pts[1]];
          q.pts = pts.map((a) => [a[0], a[1] + (q.lay === 'axe' ? 0 : dyx(a[0]))]);
        } else if (q.k === 'text') q.p = [q.p[0], q.p[1] + dyx(q.p[0])];
      }
    }
    // cotes du tablier, disposition des plans : chaînes en tête, hauteurs, entraxes au pied des poutres
    if (!rail) {
      const tG = S.profil.trottoirG, tD = S.profil.trottoirD, w = S.profil.roulable, x1 = -W / 2 + tG, x2 = x1 + w;
      const yT = top - 0.3;
      if (lc) {
        dim(P, [-W / 2, yT], [-sec.joint / 2, yT], 'h', 9, frn(W / 2 - sec.joint / 2));
        dim(P, [-sec.joint / 2, yT], [sec.joint / 2, yT], 'h', 9, frn(sec.joint));
        dim(P, [sec.joint / 2, yT], [W / 2, yT], 'h', 9, frn(W / 2 - sec.joint / 2));
        [[-W / 2, x1], [x1, -lc / 2], [-lc / 2, lc / 2], [lc / 2, x2], [x2, W / 2]].forEach((c) => { if (c[1] - c[0] > 1e-6) dim(P, [c[0], yT], [c[1], yT], 'h', 3, frn(c[1] - c[0])); });
      } else {
        [[-W / 2, x1], [x1, x2], [x2, W / 2]].forEach((c) => { if (c[1] - c[0] > 1e-6) dim(P, [c[0], yT], [c[1], yT], 'h', 3, frn(c[1] - c[0])); });
        dim(P, [-W / 2, yT], [W / 2, yT], 'h', 9, frn(W));
      }
    } else dim(P, [-W / 2, top], [W / 2, top], 'h', 11, frn(W));
    // axe (repère X en tête)
    line(P, [0, top + mm(14)], [0, -h - 0.6], 'axe');
    { const ya = top + mm(14), d = mm(3.5); line(P, [-d * 0.7, ya + d], [d * 0.7, ya - d * 1.2], 'axeC'); line(P, [d * 0.7, ya + d], [-d * 0.7, ya - d * 1.2], 'axeC'); }
    if (fam === 'poutres' && sec.info.x0 != null) {
      const bx = sec.bear, f3 = (v) => Math.abs(v).toFixed(3).replace(/^0\./, '.');
      const yL = Math.min(...bx.map(ybeam)) - 0.15;
      // hauteurs aux rives et encombrement
      const ytr = 0.24 + dyx(W / 2), ydk = dyx(W / 2), xo = bx[bx.length - 1], yob = ybeam(xo);
      const hbE = (S.tablier.hp || sec.info.hb + 0.02) - 0.02, xt = W / 2, ytt = yob + hbE;   // hauteur de poutre au bord de table (plan : 2.28)
      if (part === 'tablier') { dim(P, [xt, ytt], [xt, yob], 'v', 8, frn(hbE)); dim(P, [-xt, ytt], [-xt, yob], 'v', -8, frn(hbE)); }
      if (!rail) { if (part !== 'culee') dim(P, [W / 2, ytr], [W / 2, ydk], 'v', 3, frn(0.24)); if (part === 'tablier') { dim(P, [-W / 2, ytr], [-W / 2, ydk], 'v', -3, frn(0.24));
        dim(P, [-W / 2, ytr], [-W / 2, yob], 'v', -14, 'ENCOMBREMENT:' + f3(ytr - yob)); } }
      // entraxes des poutres au pied (.750 / 3.000)
      const xsP = [-W / 2].concat(bx); if (sec.jumeaux) xsP.push(-sec.joint / 2, sec.joint / 2); xsP.push(W / 2); xsP.sort((a, b) => a - b);
      for (let k = 0; k < xsP.length - 1; k++) if (xsP[k + 1] - xsP[k] > 0.05) dim(P, [xsP[k], bx.includes(xsP[k]) ? ybeam(xsP[k]) : yL], [xsP[k + 1], bx.includes(xsP[k + 1]) ? ybeam(xsP[k + 1]) : yL], 'h', (yL - 0.35 - Math.max(bx.includes(xsP[k]) ? ybeam(xsP[k]) : yL, bx.includes(xsP[k + 1]) ? ybeam(xsP[k + 1]) : yL)) * 1000 / ech, f3(xsP[k + 1] - xsP[k]));
      // décrochements successifs des poutres (.075) — coupe en travée seulement
      if (pv && part === 'tablier') for (let k = 0; k < bx.length - 1; k++) {
        if (sec.jumeaux && bx[k] < 0 && bx[k + 1] > 0) continue;
        const xi = Math.abs(bx[k]) < Math.abs(bx[k + 1]) ? bx[k] : bx[k + 1], xo2 = xi === bx[k] ? bx[k + 1] : bx[k], xm = (xi + xo2) / 2 + Math.sign(xo2 - xi) * 0.9;
        dim(P, [xm, ybeam(xi)], [xm, ybeam(xo2)], 'v', 0, f3(ybeam(xi) - ybeam(xo2)));
        line(P, [xi + Math.sign(xo2 - xi) * sec.info.bt / 2, ybeam(xi)], [xm + Math.sign(xo2 - xi) * 0.15, ybeam(xi)], 'vuT');
      }
      // prédalle cotée (deuxième travée de prédalles depuis la gauche)
      if (bx.length > 2 && part === 'tablier') {
        const i = sec.info, xa = bx[1] + i.btab / 2, xb = bx[2] - i.btab / 2, yp = -i.eh + dyx((xa + xb) / 2) - 0.35;
        const pr = i.prR || 0.06, pe = i.pre || 0.06;
        dim(P, [xa - pr, yp], [xa, yp], 'h', 0, f3(pr)); dim(P, [xa, yp], [xb, yp], 'h', 0, f3(xb - xa)); dim(P, [xb, yp], [xb + pr, yp], 'h', 0, f3(pr));
        dim(P, [xa - pr, yp - 0.35], [xb + pr, yp - 0.35], 'h', 0, f3(xb - xa + 2 * pr));
        dim(P, [bx[0] + i.btab / 2 + 0.3, -i.eh + pe + dyx(bx[0] + i.btab / 2 + 0.3)], [bx[0] + i.btab / 2 + 0.3, -i.eh + dyx(bx[0] + i.btab / 2 + 0.3)], 'v', 0, f3(pe));
      }
    }
    tagFrom(P, iEq, 'equip');
    const hApp = 0.06, ySeat = Math.min(...sec.bear.map(ybeam)) - (fam === 'poutres' ? 0.20 : 0.30);   // bossage + appareil : .20 sous la poutre la plus basse (plans KLE)   // arase du chevêtre / sommier (horizontale), bossages de hauteur variable
    // bossages et appareils d'appui
    if (part === 'tablier') {
      title(P, [0, top + mm(22)], o.titre || 'COUPE TRANSVERSALE COURANTE DU TABLIER', ech);
      return { P, ech, titre: 'COUPE TRANSVERSALE COURANTE — échelle 1/' + ech };
    }
    sec.bear.forEach((x) => {
      const yb = ybeam(x);
      rect(P, x - 0.25, yb, x + 0.25, yb - hApp, 'app'); rect(P, x - 0.30, yb - hApp, x + 0.30, ySeat, 'vuB');
      dim(P, [x, yb], [x, ySeat], 'v', 0, f2(yb - ySeat));               // hauteur de bossage (.20 / .28 / .35 / .43)
      if (fam === 'poutres') [-1, 1].forEach((sg) => rect(P, x + sg * 0.575 - 0.10, ySeat, x + sg * 0.575 + 0.10, ySeat + 0.10, 'vuB'));   // bossages de vérinage
    });

    // ── pile la plus haute ──
    const piles = M.supports.filter((s) => s.kind === 'pile');
    let ref = null, iP = P.length;
    {
      ref = part === 'culee' || !piles.length ? ((o.id && M.supports.find((x) => x.id === o.id && x.kind === 'culee')) || M.supports[0]) : (o.id && M.supports.find((x) => x.id === o.id)) || piles.reduce((a, b) => (b.H > a.H ? b : a));
      iP = P.length;
      let g = ref.geo;
      if (ref.kind === 'culee') {                     // ouvrage à une travée : coupe sur culée
        const so = g.sommier;
        g = {
          ch: so ? { kind: 'chevetre', L: so.L || W, h: so.h, b: so.b } : null,
          fut: g.colonnes ? { kind: 'colonnes', D: g.colonnes.D, b: g.colonnes.section === 'rect' ? g.colonnes.b : g.colonnes.D, n: g.colonnes.n, s: g.colonnes.s, pos: g.colonnes.pos, sec: g.colonnes.section, section: g.colonnes.section } : { kind: 'voile', L: W },
          nervure: g.nervure,
        };
      }
      const hch = g.ch ? g.ch.h : 0;
      const cut = ref.H - hch > 7.5;
      const Hd = cut ? hch + 5.0 : ref.H, yft = ySeat - Hd;
      const yC1 = ySeat - hch - 3.0, yC2 = yC1 - 0.5;
      let yTop = ySeat;
      if (g.ch) {
        if (g.ch.kind === 'marteau') {
          const L = g.ch.L, bf = g.ch.bf;
          poly(P, [[-L / 2, ySeat], [L / 2, ySeat], [L / 2, ySeat - g.ch.h2], [bf / 2, ySeat - g.ch.h], [-bf / 2, ySeat - g.ch.h], [-L / 2, ySeat - g.ch.h2]], 'beton');
        } else {
          const j = sec.jumeaux ? sec.joint / 2 : 0, rd = ref.kind === 'pile' ? ref.geo.redan : null;
          const halves = sec.jumeaux ? [[-g.ch.L / 2, -j], [j, g.ch.L / 2]] : [[-g.ch.L / 2, g.ch.L / 2]];
          halves.forEach(([xa, xb], q) => {
            if (rd) {   // chevêtre à redans en sous-face (plans KLE : 1.00 + .50, retraits 1.50)
              const yR = ySeat - (g.ch.h - rd.h), yB = ySeat - g.ch.h, la = sec.jumeaux || q === 0 ? rd.l : 0;
              const ra = rd.l, rb = sec.jumeaux ? rd.l : rd.l;
              poly(P, [[xa, ySeat], [xb, ySeat], [xb, yR], [xb - rb, yR], [xb - rb, yB], [xa + ra, yB], [xa + ra, yR], [xa, yR]], 'beton');
              dh(xa, yR, xa + ra, yR, yR + 0.3); dh(xb - rb, yR, xb, yR, yR + 0.3);
              if (!q) { dim(P, [xa, ySeat], [xa, yR], 'v', -6, frn(g.ch.h - rd.h)); dim(P, [xa, yR], [xa, yB], 'v', -6, frn(rd.h)); }
              void la;
            } else rect(P, xa, ySeat, xb, ySeat - g.ch.h, 'beton');
          });
          if (sec.jumeaux) dim(P, [-j, ySeat - g.ch.h], [j, ySeat - g.ch.h], 'h', 4, frn(sec.joint));
        }
        yTop = ySeat - g.ch.h;
        if (fam === 'poutres' && sec.nbPoutres >= 2) {   // butée de sécurité (et non blocage)
          const bx = sec.bear, mid = (a) => (bx[a] + bx[a + 1]) / 2, nh = Math.floor(bx.length / 2);
          const xbs = sec.jumeaux ? [mid(Math.max(0, Math.floor((nh - 1) / 2))), mid(Math.min(bx.length - 2, nh + Math.floor((nh - 1) / 2)))] : [mid(Math.floor((bx.length - 1) / 2) - (bx.length % 2 ? 0 : 0))];
          xbs.forEach((xb, q) => {   // butée 1.34, dessus parallèle au dessous des poutres (+ .375)
            const kk = bx.findIndex((v, n) => n < bx.length - 1 && v < xb && bx[n + 1] > xb);
            const xa = xb - 0.67, xc = xb + 0.67, ya = ybeam(bx[kk]) + 0.45, yc = ybeam(bx[kk + 1]) + 0.45;   // dessus : talons voisins + .45 (plan : .73 / .80)
            poly(P, [[xa, ySeat], [xc, ySeat], [xc, yc], [xa, ya]], 'butee');
            dim(P, [xa, ySeat], [xa, ya], 'v', 0, f2(ya - ySeat)); dim(P, [xc, ySeat], [xc, yc], 'v', 0, f2(yc - ySeat));
            buts.push(xa, xc);
            if (q === xbs.length - 1) { leader(P, [xb, ySeat + 0.25], [xb + 0.4, ySeat + 1.9], 'Butée de sécurité'); text(P, [xb + 0.4, ySeat + 1.9], '(et non blocage)', { ht: 2.6, anchor: 'start', dy: -3.4, lay: 'note' }); }
          });
        }
        dim(P, [g.ch.L / 2, ySeat], [g.ch.L / 2, ySeat - g.ch.h], 'v', 6, frn(g.ch.h));
        if (ref.kind === 'culee') { dim(P, [-W / 2, ySeat - g.ch.h], [-W / 2, ySeat], 'v', -6, frn(g.ch.h));
          dim(P, [-W / 2, dyx(W / 2)], [-W / 2, ySeat], 'v', -6, f2(dyx(W / 2) - ySeat)); dim(P, [W / 2, dyx(W / 2)], [W / 2, ySeat], 'v', 6, f2(dyx(W / 2) - ySeat));
          dim(P, [0.05, 0], [0.05, ySeat], 'v', 0, f2(-ySeat)); }
        if (fam === 'poutres') {   // chaînes de cotes sur l'arase : vérinage / butées, puis axes des poutres
          const j = sec.jumeaux ? sec.joint / 2 : 0, bx = sec.bear, fc = (v) => (Math.abs(Math.abs(v) - 0.575) < 1e-6 ? '.575' : f2(v));
          (sec.jumeaux ? [[-g.ch.L / 2, -j], [j, g.ch.L / 2]] : [[-g.ch.L / 2, g.ch.L / 2]]).forEach(([xa, xb]) => {
            const ax = bx.filter((x) => x > xa && x < xb);
            let r1 = []; ax.forEach((x) => r1.push(x - 0.575, x, x + 0.575)); r1 = r1.concat(buts.filter((x) => x > xa && x < xb)).filter((x) => x > xa + 0.01 && x < xb - 0.01).sort((a, b) => a - b);
            for (let k = 0; k < r1.length - 1; k++) if (r1[k + 1] - r1[k] > 0.05) dh(r1[k], ySeat, r1[k + 1], ySeat, ySeat - 0.22, fc(r1[k + 1] - r1[k]));
            const r2 = [xa].concat(ax, [xb]);
            for (let k = 0; k < r2.length - 1; k++) dh(r2[k], ySeat, r2[k + 1], ySeat, ySeat - 0.45, f2(r2[k + 1] - r2[k]));
          });
        }
      }
      const futRect = (x0, x1, lay) => {
        if (!cut) return rect(P, x0, yTop, x1, yft, lay);
        rect(P, x0, yTop, x1, yC1, lay); rect(P, x0, yC2, x1, yft, lay);
        P.push({ k: 'brk', a: [x0 - 0.15, yC1], b: [x1 + 0.15, yC1] }, { k: 'brk', a: [x0 - 0.15, yC2], b: [x1 + 0.15, yC2] });
      };
      /* fût à fruit : largeur wt en tête, wb en pied (interpolée de part et d'autre d'une coupure) */
      const futTrap = (xc, wt, wb, lay) => {
        if (Math.abs(wt - wb) < 1e-6) return futRect(xc - wt / 2, xc + wt / 2, lay);
        const H0 = yTop - yft, w = (y) => wb + (wt - wb) * (y - yft) / Math.max(1e-6, H0);
        const seg = (ya, yb) => poly(P, [[xc - w(ya) / 2, ya], [xc + w(ya) / 2, ya], [xc + w(yb) / 2, yb], [xc - w(yb) / 2, yb]], lay);
        if (!cut) return seg(yTop, yft);
        seg(yTop, yC1); seg(yC2, yft);
        P.push({ k: 'brk', a: [xc - wt / 2 - 0.15, yC1], b: [xc + wt / 2 + 0.15, yC1] }, { k: 'brk', a: [xc - wb / 2 - 0.15, yC2], b: [xc + wb / 2 + 0.15, yC2] });
      };
      let xcols = [];
      if (g.fut.kind === 'voile') (g.fut.xl || [0]).forEach((xc) => futTrap(xc, g.fut.L, g.fut.Lb || g.fut.L, 'vuB'));
      else if (g.fut.kind === 'marteau') futTrap(0, g.fut.b, g.fut.bb || g.fut.b, 'vuB');
      else if (g.fut.kind === 'vy') {
        const f_ = g.fut, yT = yTop, yB = ySeat - ref.H, a = f_.Lt / 2, b = f_.Lb / 2, w = f_.bw, yN = yT - f_.hn;
        const yS = f_.form === 'Y' ? yN : yB, kx = (y) => b + (a - b) * (y - yB) / (yT - yB);
        if (f_.form === 'Y') { const yA = yN + Math.min(0.8 * w, (yT - yN) * 0.4); poly(P, [[-b, yB], [b, yB], [b, yN], [a, yT], [a - w, yT], [0, yA], [-(a - w), yT], [-a, yT], [-b, yN]], 'vuB'); dim(P, [b, yB], [b, yN], 'v', 4, frn(yN - yB)); }
        else poly(P, [[-b, yB], [b, yB], [a, yT], [a - w, yT], [0, yN], [-(a - w), yT], [-a, yT]], 'vuB');
        dim(P, [-a, yT], [-(a - w), yT], 'h', 3, frn(w)); dim(P, [-b, yB], [b, yB], 'h', -3, frn(f_.Lb));
        void yS; void kx;
      }
      else {
        if (g.nervure) { const nv = g.nervure; rect(P, -nv.L / 2, yft + nv.h, nv.L / 2, yft, 'beton'); dim(P, [nv.L / 2, yft], [nv.L / 2, yft + nv.h], 'v', 4, frn(nv.h)); }
        const yfc = g.nervure ? yft + g.nervure.h : yft, yf0 = yft;
        colPos(g.fut).forEach((x) => {
          const lay = colLay(g.fut), w = (g.fut.b || g.fut.D) / 2;
          xcols.push(x);
          if (g.nervure) rect(P, x - w, yTop, x + w, yfc, lay); else futRect(x - w, x + w, lay);
        });
        void yf0;
      }
      if (xcols.length && ref.kind === 'pile' && sec.jumeaux && g.fut.paires) {
        // disposition des plans KLE : chaîne bord / faces extérieures des fûts / joint, largeur de chaque demi-chevêtre
        const wf = (g.fut.b || g.fut.D), j = sec.joint / 2, Lc = g.ch.L, yd = yTop - 0.35;
        [[-Lc / 2, -j], [j, Lc / 2]].forEach(([xa, xb]) => {
          const cs = xcols.filter((x) => x > xa && x < xb), f0 = Math.min(...cs) - wf / 2, f1 = Math.max(...cs) + wf / 2;
          dh(xa, yTop, f0, yTop, yd); dh(f0, yTop, f1, yTop, yd); dh(f1, yTop, xb, yTop, yd);
          dh(xa, yTop, xb, yTop, yd - 0.6, frn(xb - xa));
          const xm = (f0 + f1) / 2; line(P, [xm, ySeat + 2.8], [xm, yft - (ref.fo.e || 1.5) - 0.8], 'axeC');
          cs.forEach((x) => dh(x - wf / 2, yft, x + wf / 2, yft, yft + 0.8));
          if (cs.length >= 2) dh(cs[0] + wf / 2, yTop - 3.6, cs[1] - wf / 2, yTop - 3.6, yTop - 3.6);
        });
        line(P, [0, ySeat + 0.3], [0, yTop - 2.0], 'axeC'); line(P, [0, yTop - 5.5], [0, yft - 2.5], 'axeC');
        leader(P, [-Lc / 2 + 0.25, ySeat - 0.8], [-Lc / 2 - 0.9, ySeat - 1.6], 'Bossages :', 'end');
        text(P, [-Lc / 2 - 2.4, ySeat - 1.6], 'Voir dimensions', { ht: 2.6, anchor: 'start', dy: -3.4, lay: 'note' });
        text(P, [-Lc / 2 - 2.4, ySeat - 1.6], 'sur plan des', { ht: 2.6, anchor: 'start', dy: -6.8, lay: 'note' });
        text(P, [-Lc / 2 - 2.4, ySeat - 1.6], 'equipements', { ht: 2.6, anchor: 'start', dy: -10.2, lay: 'note' });
      } else if (xcols.length && sec.jumeaux) {
        const wf = (g.fut.b || g.fut.D), j = sec.joint / 2, Lc = g.ch.L, yd = yTop - 0.35;
        [[-Lc / 2, -j], [j, Lc / 2]].forEach(([xa, xb]) => {
          const cs = xcols.filter((x) => x > xa && x < xb), r = [xa].concat(cs, [xb]);
          for (let k = 0; k < r.length - 1; k++) dh(r[k], yTop, r[k + 1], yTop, yd);
          dh(xa, yTop, xb, yTop, yd - 0.9, frn(xb - xa));
          cs.forEach((x) => { dh(x - wf / 2, yTop - 2.6, x + wf / 2, yTop - 2.6, yTop - 2.6); line(P, [x, yTop], [x, yft], 'axeC'); });
        });
        dim(P, [Lc / 2, yTop], [Lc / 2, yft], 'v', 6, frn(yTop - yft)); dim(P, [-Lc / 2, yTop], [-Lc / 2, yft], 'v', -6, frn(yTop - yft));
      } else if (xcols.length) {
        const Lc = g.ch.L, ch = [-Lc / 2].concat(xcols, [Lc / 2]);
        for (let k = 0; k < ch.length - 1; k++) dim(P, [ch[k], yTop], [ch[k + 1], yTop], 'h', -5, frn(ch[k + 1] - ch[k]));
        const xc = xcols[xcols.length - 1];
        dim(P, [xc - (g.fut.b || g.fut.D) / 2, yTop - 1.6], [xc + (g.fut.b || g.fut.D) / 2, yTop - 1.6], 'h', 2, colLab(g.fut));
      }
      if (xcols.length && ref.geo.rain > 0) {   // rainures des fûts (5 cm × 3 cm) tous les 1,00 m
        const wf = (g.fut.b || g.fut.D);
        for (let y = yTop - ref.geo.rain; y > yft + 0.4; y -= ref.geo.rain) xcols.forEach((x) => { line(P, [x - wf / 2, y], [x + wf / 2, y], 'rain'); line(P, [x - wf / 2, y - 0.05], [x + wf / 2, y - 0.05], 'rain'); });
      }
      if (ref.kind === 'culee' && ref.geo.type === 'remblayee') {   // barbacanes Ø100 tous les 1,50 m au-dessus du terrain
        const yb = yft + 1.1, nB = Math.max(2, Math.floor((W - 1) / 1.5) + 1);
        for (let i = 0; i < nB; i++) circ(P, -(nB - 1) * 0.75 + i * 1.5, yb, 0.05, 'vu', 10);
        text(P, [0, yb], 'barbacanes Ø100 tous les 1,50 m', { ht: 1.8, dy: 3, lay: 'note' });
      }
      const f = ref.fo;
      const ytn = yft + 0.6, half = Math.max(W / 2, (f.mode === 'pieux' ? f.Ly : f.L) / 2 + (f.split ? Math.max(...f.split.centers.map(Math.abs)) : 0)) + 1.5;
      let yLow;
      if (f.mode === 'superficielle' && ref.kind === 'culee' && sec.jumeaux && !f.split) {
        // semelle filante coupée au joint, gros béton (débord .50) — plan C4
        const j = sec.joint / 2, Lh = f.L / 2;
        rect(P, -Lh, yft, -j, yft - f.e, 'beton'); rect(P, j, yft, Lh, yft - f.e, 'beton');
        dim(P, [-j, yft - f.e / 2], [j, yft - f.e / 2], 'h', 0, frn(sec.joint));
        dim(P, [Lh, yft], [Lh, yft - f.e], 'v', 6, frn(f.e)); dim(P, [-Lh, yft], [-Lh, yft - f.e], 'v', -6, frn(f.e));
        yLow = yft - f.e;
        const gb = ref.geo.gros || 0;
        if (gb > 0) {
          const yg = yft - f.e;
          rect(P, -Lh - 0.5, yg, Lh + 0.5, yg - gb, 'gros');
          [-1, 1].forEach((sg) => text(P, [sg * Lh / 2, yg - gb * 0.55], 'GROS BETON', { ht: 2.8, lay: 'note' }));
          const yd = yg - 0.25; dh(-Lh - 0.5, yg, -Lh, yg, yd); dh(-Lh, yg, -j, yg, yd, frn(Lh - j + 0.0)); dh(j, yg, Lh, yg, yd, frn(Lh - j)); dh(Lh, yg, Lh + 0.5, yg, yd);
          dim(P, [Lh + 0.5, yg], [Lh + 0.5, yg - gb], 'v', 4, frn(gb));
          yLow = yg - gb;
        }
      } else if (f.mode === 'superficielle') {
        (f.split ? f.split.centers : [0]).forEach((c0, i) => {
          rect(P, c0 - f.L / 2, yft, c0 + f.L / 2, yft - f.e, 'beton');
          rect(P, c0 - f.L / 2 - 0.1, yft - f.e, c0 + f.L / 2 + 0.1, yft - f.e - 0.1, 'prop');
          dim(P, [c0 - f.L / 2, yft - f.e - 0.1], [c0 + f.L / 2, yft - f.e - 0.1], 'h', -6, frn(f.L));
          if (!i) dim(P, [c0 + f.L / 2, yft], [c0 + f.L / 2, yft - f.e], 'v', 6, frn(f.e));
        });
        yLow = yft - f.e - 0.1;
        if (ref.kind === 'culee' && ref.geo.gros > 0) {   // gros béton sous la semelle (débord 0,50)
          const gb = ref.geo.gros; rect(P, -f.L / 2 - 0.5, yft - f.e, f.L / 2 + 0.5, yft - f.e - gb, 'prop');
          text(P, [0, yft - f.e - gb / 2], 'GROS BÉTON', { ht: 2, lay: 'note' }); dim(P, [f.L / 2 + 0.5, yft - f.e], [f.L / 2 + 0.5, yft - f.e - gb], 'v', 6, frn(gb));
          yLow = yft - f.e - gb;
        }
      } else {
        const Lv = Math.min(f.Lp, f.e > 0 ? 4 : 4.3), cs = f.split ? f.split.centers : [0];
        if (!(f.e > 0) && ref.kind === 'culee') {
          // pieux directement sous le sommier (plan C0) : fûts cylindriques, coupure, cotes par demi-sommier
          const j = sec.jumeaux ? sec.joint / 2 : 0, Lc = g.ch ? g.ch.L : W, ys = Array.from({ length: f.m }, (_, i) => pieY(f, i)), yb = yft - Lv;
          ys.forEach((x, i) => {
            rect(P, x - f.D / 2, yft, x + f.D / 2, yb, 'col');
            line(P, [x, yft], [x, yb], 'axeC');
            const yw = yft - Lv * 0.5, d = f.D / 2;
            [1, -1].forEach((sg) => P.push({ k: 'poly', pts: Array.from({ length: 17 }, (_, n) => [x - d + n * d / 8, yw + sg * 0.11 * Math.abs(Math.sin(n * Math.PI / 8))]), lay: 'brkO', closed: false }));
            void i;
          });
          (sec.jumeaux ? [[-Lc / 2, -j], [j, Lc / 2]] : [[-Lc / 2, Lc / 2]]).forEach(([xa, xb], q) => {
            const px = ys.filter((x) => x > xa && x < xb), r = [xa].concat(px, [xb]), yd = yft - 0.35;
            for (let k = 0; k < r.length - 1; k++) dh(r[k], yft, r[k + 1], yft, yd);
            dh(xa, yft, xb, yft, yd - 0.9, frn(xb - xa));
            if (px.length > 1) dh(px[1] - f.D / 2, yft - 3.0, px[1] + f.D / 2, yft - 3.0, yft - 3.0, frn(f.D));
            void q;
          });
          dim(P, [-Lc / 2, yft], [-Lc / 2, yb], 'v', -6, 'H_PIEUX=' + fr(f.Lp, 0) + 'm'); dim(P, [Lc / 2, yft], [Lc / 2, yb], 'v', 6, 'H_PIEUX=' + frn(f.Lp) + 'm');
          line(P, [-Lc / 2, yb], [Lc / 2, yb], 'tn');
          yLow = yb;
        } else {
        cs.forEach((c0) => {
          rect(P, c0 - f.Ly / 2, yft, c0 + f.Ly / 2, yft - f.e, 'beton');
          rect(P, c0 - f.Ly / 2 - 0.1, yft - f.e, c0 + f.Ly / 2 + 0.1, yft - f.e - 0.1, 'prop');
          for (let i = 0; i < f.m; i++) {
            const x = c0 + pieY(f, i);
            rect(P, x - f.D / 2, yft - f.e - 0.1, x + f.D / 2, yft - f.e - Lv, 'pieu');
            if (Lv < f.Lp) P.push({ k: 'brk', a: [x - f.D / 2 - 0.15, yft - f.e - Lv], b: [x + f.D / 2 + 0.15, yft - f.e - Lv] });
          }
          dim(P, [c0 - f.Ly / 2, yft - f.e], [c0 + f.Ly / 2, yft - f.e], 'h', -5, frn(f.Ly));
        });
        text(P, [0, yft - f.e - Lv], (cs.length > 1 ? cs.length + ' massifs — ' + f.n + ' pieux' : f.m + ' × ' + f.nr + ' pieux') + ' Ø' + fr(f.D, 2) + ' — L = ' + frn(f.Lp) + ' m', { ht: 2.2, dy: -6, lay: 'note' });
        yLow = yft - f.e - Lv;
        }
      }
      if (ref.kind !== 'pile' && !sec.jumeaux) { poly(P, [[-half, ytn], [half, ytn], [half, yLow - 0.6], [-half, yLow - 0.6]], 'sol'); line(P, [-half, ytn], [half, ytn], 'tn'); }
      const xd = g.fut.kind === 'voile' ? Math.max(...(g.fut.xl || [0]).map(Math.abs)) + g.fut.L / 2 : (g.fut.kind === 'marteau' ? g.fut.b : g.fut.kind === 'vy' ? g.fut.Lt : 2 * Math.max(...colPos(g.fut).map(Math.abs)) + (g.fut.b || g.fut.D)) / 2;
      if (g.fut.kind === 'voile' && g.fut.n === 2) dim(P, [g.fut.xl[0] - g.fut.L / 2, yTop - 0.6], [g.fut.xl[0] + g.fut.L / 2, yTop - 0.6], 'h', -2, frn(g.fut.L));
      if (ref.H - hch > 0.05 && !(ref.kind === 'culee' && sec.jumeaux)) dim(P, [-xd, yTop], [-xd, yft], 'v', -6, frn(ref.H - hch));
      if (ref.kind === 'pile') {   // renvoi « 7m pour P1 » pour les piles de hauteur différente
        const oth = piles.filter((q) => Math.abs(q.H - ref.H) > 0.01);
        if (oth.length) [-1, 1].forEach((sg) => { const xx = sg * (xd + 3.2), yy = (yTop + yft) / 2 - 0.4; leader(P, [sg * (xd + 2.2), yy + 0.5], [xx, yy], oth.map((q) => fr(q.H - hch, 0) + 'm pour ' + q.id).join(', '), sg < 0 ? 'end' : 'start'); });
        if (sec.jumeaux) dim(P, [xd, yTop], [xd, yft], 'v', 6, frn(ref.H - hch));
      }
    }
    tagFrom(P, iP, ref.id);
    P.sort((a, b) => (a.lay === 'sol' ? -1 : 0) - (b.lay === 'sol' ? -1 : 0));
    const tt = 'COUPE TRANSVERSALE SUR ' + (ref.kind === 'pile' ? 'PILE ' : 'CULÉE ') + ref.id;
    title(P, [0, top + mm(22)], o.titre || tt, ech);
    return { P, ech, titre: tt + ' — échelle 1/' + ech, pile: ref.id };
  }

  /* ───────── Appuis : vues de détail (d'après les plans de coffrage KLE : Larache, Bata, CIMAT) ─────────
     supScenes(M, id) → { lo : coupe longitudinale à l'axe, pl : coupe en plan au niveau des fûts, top : vue en plan du chevêtre / sommier }
     Repère : x longitudinal (axe des appareils de la ligne d'appui en x = 0), y vertical (dessus de la fondation en y = 0) ou transversal en plan. */
  const PIL = 'pieuP', FSEC = 'beton';
  function fondLo(P, f, xc, isLo) {
    // fondation vue en coupe longitudinale (isLo) ou transversale : semelle / massif + pieux
    const W_ = f.mode === 'pieux' ? (isLo ? f.Lx : f.Ly) : (isLo ? f.B : f.L), e = f.mode === 'pieux' ? f.e : f.e;
    if (e > 0) { rect(P, xc - W_ / 2, 0, xc + W_ / 2, -e, 'beton'); rect(P, xc - W_ / 2 - 0.1, -e, xc + W_ / 2 + 0.1, -e - 0.1, 'prop'); }
    let yl = -e - (e > 0 ? 0.1 : 0);
    if (f.mode === 'pieux') {
      const k = isLo ? f.nr : f.m, sp = isLo ? f.s : (f.sy || f.s), Lv = Math.min(f.Lp, 4);
      for (let i = 0; i < k; i++) {
        const x = xc - (k - 1) * sp / 2 + i * sp;
        rect(P, x - f.D / 2, -e, x + f.D / 2, -e - Lv, 'pieu');
        P.push({ k: 'brk', a: [x - f.D / 2 - 0.15, -e - Lv], b: [x + f.D / 2 + 0.15, -e - Lv] });
        if (i < k - 1) dim(P, [x, -e - Lv], [x + sp, -e - Lv], 'h', -4, frn(sp));
      }
      yl = -e - Math.min(f.Lp, 4);
    }
    if (W_ > 0 && e > 0) { dim(P, [xc - W_ / 2, -e - 0.1], [xc + W_ / 2, -e - 0.1], 'h', f.mode === 'pieux' ? -14 : -6, frn(W_)); dim(P, [xc + W_ / 2, 0], [xc + W_ / 2, -e], 'v', 6, frn(e)); }
    return { yl, W: W_ };
  }
  /* section de lame de voile en plan : longueur L (sens transversal y), épaisseur e (sens x), extrémités droites, arrondies ou pointues */
  function lame(P, xc, yc, e, L, bout, lay, sect) {
    const h = L / 2, r = e / 2, r0 = Math.min(r, 0.20);
    if (sect === 'arete') return poly(P, [[xc - r0, yc - h], [xc - r, yc], [xc - r0, yc + h], [xc + r0, yc + h], [xc + r, yc], [xc + r0, yc - h]], lay);
    if (sect === 'creuse') return poly(P, [[xc - r, yc - h], [xc - r0, yc], [xc - r, yc + h], [xc + r, yc + h], [xc + r0, yc], [xc + r, yc - h]], lay);
    if (bout === 'pointu') poly(P, [[xc - r, yc - h + r], [xc, yc - h], [xc + r, yc - h + r], [xc + r, yc + h - r], [xc, yc + h], [xc - r, yc + h - r]], lay);
    else if (bout === 'arrondi') {
      const pts = [];
      for (let i = 0; i <= 8; i++) { const a = Math.PI + i * Math.PI / 8; pts.push([xc + r * Math.cos(a), yc - h + r + r * Math.sin(a)]); }
      for (let i = 0; i <= 8; i++) { const a = i * Math.PI / 8; pts.push([xc + r * Math.cos(a), yc + h - r + r * Math.sin(a)]); }
      poly(P, pts, lay);
    } else rect(P, xc - r, yc - h, xc + r, yc + h, lay);
  }
  const pieY = (f, k, sy) => (f.ys ? f.ys[k] : -(f.m - 1) * (sy == null ? f.sy : sy) / 2 + k * (sy == null ? f.sy : sy));
  /* section d'un fût en plan : D le long de l'axe (x), b en travers (y) — circulaire, carrée, rectangulaire, octogonale, elliptique */
  function colSec(P, xc, yc, D, b, sec, lay) {
    if (sec === 'carre' || sec === 'rect') return rect(P, xc - D / 2, yc - b / 2, xc + D / 2, yc + b / 2, lay);
    if (sec === 'octo') { const k = D / 2, c = k * 0.4142; return poly(P, [[xc - c, yc - k], [xc + c, yc - k], [xc + k, yc - c], [xc + k, yc + c], [xc + c, yc + k], [xc - c, yc + k], [xc - k, yc + c], [xc - k, yc - c]], lay); }
    if (sec === 'ellip') { const pts = []; for (let i = 0; i < 32; i++) { const a = i * Math.PI / 16; pts.push([xc + D / 2 * Math.cos(a), yc + b / 2 * Math.sin(a)]); } return poly(P, pts, lay); }
    return circ(P, xc, yc, D / 2, lay, 24);
  }
  const colPos = (f) => f.pos || Array.from({ length: f.n }, (_, i) => -(f.n - 1) * f.s / 2 + i * f.s);
  const colLay = (f) => (f.sec === 'circ' || f.sec === 'ellip' || (!f.sec && f.section !== 'carre') ? 'col' : 'vuB');
  const colLab = (f) => (f.sec === 'carre' ? frn(f.D) + ' × ' + frn(f.D) : f.sec === 'rect' || f.sec === 'ellip' ? frn(f.D) + ' × ' + frn(f.b) : f.sec === 'octo' ? 'oct. ' + frn(f.D) : 'Ø' + frn(f.D));

  function supScenes(M, id) {
    const sp = M.supports.find((x) => x.id === id); if (!sp) return null;
    const S = M.S, g = sp.geo, f = sp.fo, isC = sp.kind === 'culee', H = sp.H, out = {};
    const nm = isC ? 'CULÉE ' + id : 'PILE ' + id, W = M.W;
    // ── coupe longitudinale à l'axe ──
    {
      const P = [];
      if (!isC) {
        const ch = g.ch, fut = g.fut, Hf = fut.H, th = fut.kind === 'colonnes' ? fut.D : fut.kind === 'voile' || fut.kind === 'vy' ? fut.e : fut.a;
        const fl = fondLo(P, f, 0, true);
        line(P, [-(fl.W / 2 + 2), 0.6], [fl.W / 2 + 2, 0.6], 'tn');
        if (fut.kind === 'voile' && fut.e1 && Math.abs(fut.e1 - fut.e) > 0.01) poly(P, [[-fut.e1 / 2, 0], [fut.e1 / 2, 0], [fut.e / 2, Hf], [-fut.e / 2, Hf]], 'vuB');
        else rect(P, -th / 2, 0, th / 2, Hf, fut.kind === 'colonnes' ? colLay(fut) : 'vuB');
        if (fut.kind === 'voile' && fut.e1 && Math.abs(fut.e1 - fut.e) > 0.01) dim(P, [-fut.e1 / 2, 0.4], [fut.e1 / 2, 0.4], 'h', -3, frn(fut.e1));
        if (ch) { rect(P, -ch.b / 2, Hf, ch.b / 2, H, 'beton'); dim(P, [-ch.b / 2, H], [ch.b / 2, H], 'h', 14, frn(ch.b)); dim(P, [ch.b / 2, Hf], [ch.b / 2, H], 'v', 8, frn(ch.h)); }
        dim(P, [-th / 2, Hf * 0.55], [th / 2, Hf * 0.55], 'h', 3, fut.kind === 'colonnes' ? (fut.sec === 'circ' ? 'Ø' : '') + frn(th) : frn(th));
        dim(P, [-(ch ? ch.b : th) / 2, 0], [-(ch ? ch.b : th) / 2, H], 'v', -10, 'H = ' + frn(H));
        // appareils d'appui, bossages, abouts du tablier
        const hd = M.h, yb = H + 0.10 + 0.06;
        sp.lines.forEach((l) => {
          const x = l.x - sp.x, a = Math.max(0.2, (l.app.a || 300) / 1000);
          rect(P, x - a / 2 - 0.05, H, x + a / 2 + 0.05, H + 0.10, 'vuB'); rect(P, x - a / 2, H + 0.10, x + a / 2, yb, 'app');
        });
        const xs_ = sp.lines.map((l) => l.x - sp.x), L2 = 2.6;
        if (xs_.length > 1) { rect(P, -L2 - 0.3, yb, xs_[0] + 0.35, yb + hd, 'vuL'); rect(P, xs_[1] - 0.35, yb, L2 + 0.3, yb + hd, 'vuL'); dim(P, [xs_[0], yb], [xs_[1], yb], 'h', 4, frn(xs_[1] - xs_[0])); }
        else rect(P, -L2, yb, L2, yb + hd, 'vuL');
        line(P, [0, fl.yl - 0.5], [0, yb + hd + 0.8], 'axe');
        tagFrom(P, 0, id);
        title(P, [0, yb + hd + 2.2], 'COUPE LONGITUDINALE À L’AXE — ' + nm, 50);
      } else if (C.culeeProfil(sp).tal > 0) {
        // coupe longitudinale des plans KLE (PRO2334 C0) : remblai à gauche, garde-grève à nez, sommier à talon,
        // dalle de transition posée sur le talon, appareil, pieu ou poteau — cotes du plan
        curEch = 50;
        const R = C.culeeProfil(sp), X = (q) => [-q[0], q[1]], so = g.sommier, hs = so.h, hgg = g.hgg, hE = S.usage === 'rail' ? hgg : hgg - 0.025 * M.W / 2;
        R.cut.forEach((c) => poly(P, c.pts.map(X), c.lay === 'prop' ? 'vuT' : 'beton'));
        const uF = R.ut - so.b, nz = g.nez || 0;
        rect(P, -0.30, 0, 0.30, 0.06, 'vuB'); rect(P, -0.20, 0.06, 0.20, 0.12, 'vuB'); rect(P, -0.30, 0.12, 0.30, 0.18, 'vuB');   // appareil
        if (f.mode === 'pieux') { const Lv = 6.0; rect(P, -f.D / 2, -hs, f.D / 2, -hs - Lv, 'col'); const yw = -hs - Lv * 0.58;
          [1, -1].forEach((sg) => P.push({ k: 'poly', pts: Array.from({ length: 17 }, (_, n) => [-f.D / 2 + n * f.D / 16, yw + sg * 0.11 * Math.abs(Math.sin(n * Math.PI / 8))]), lay: 'brkO', closed: false }));
          dim(P, [-f.D / 2, yw + 1.1], [f.D / 2, yw + 1.1], 'h', 0, 'Ø' + frn(f.D)); dim(P, [-uF + 2.2, -hs], [-uF + 2.2, -hs - Lv], 'v', 0, 'H_PIEUX=' + fr(f.Lp, 0) + 'm'); }
        else if (g.colonnes) { rect(P, -(R.uc) - g.colonnes.D / 2, -hs, -(R.uc) + g.colonnes.D / 2, -sp.H, 'vuB'); }
        line(P, [0, hgg - 1.3], [0, -hs - 8], 'axeC');
        const xR = -uF + 6.5, f2 = (v) => (Math.round(v * 100 + 1e-6) / 100).toFixed(2).replace(/^0\./, '.');
        dim(P, [xR, hgg], [xR, 0], 'v', 0, 'VAR : ' + f2(hE) + ' à ' + f2(hgg)); dim(P, [xR, 0], [xR, -hs], 'v', 0, frn(hs));
        const yT = hgg + 0.5;
        dim(P, [-R.ub, hgg], [-(R.ug - nz), hgg], 'h', (yT - hgg) * 20, frn(R.ub - R.ug + nz)); dim(P, [-(R.ug - nz), hgg], [0, hgg], 'h', (yT - hgg) * 20, frn(R.ug - nz));
        if (nz > 0) { dim(P, [-(R.ug - nz) + 0.6, hgg], [-(R.ug - nz) + 0.6, hgg - 0.60], 'v', 0, frn(0.60)); dim(P, [-(R.ug - nz) + 0.6, hgg - 0.60], [-(R.ug - nz) + 0.6, hgg - 0.80], 'v', 0, frn(0.20)); }
        if (g.dt) { const L = g.dt.L; dim(P, [-R.ub - L, 0.30 - 0.05 * L], [-R.ub, 0.30], 'h', 18, frn(L)); dim(P, [-R.ub - L - 0.8, 0.30 - 0.05 * L], [-R.ub - L - 0.8, -0.05 * L], 'v', 0, frn(0.30)); }
        const ch = [-R.ut, -R.ub, -R.ug, 0, -uF].sort((p_, q_) => p_ - q_), yc = -0.25;
        for (let k = 0; k < ch.length - 1; k++) dim(P, [ch[k], 0], [ch[k + 1], 0], 'h', (yc - 0) * 20, frn(ch[k + 1] - ch[k]));
        if (f.mode === 'pieux') { const c2 = [-R.ut, -f.D / 2, 0, f.D / 2, -uF]; for (let k = 0; k < c2.length - 1; k++) dim(P, [c2[k], -hs], [c2[k + 1], -hs], 'h', -0.4 * 20, frn(c2[k + 1] - c2[k])); }
        dim(P, [-R.ut, -hs], [-uF, -hs], 'h', -1.6 * 20, frn(so.b));
        P.push({ k: 'title', p: [-R.ub, hgg + 2.4], s: 'COUPE LONGITUDINALE', sub: 'Ech:1/50' });
        tagFrom(P, 0, id);
      } else {
        const o = sp.j === 0 ? -1 : 1, R = C.culeeProfil(sp), X = (u) => o * u, Q = (q) => [X(q[0]), q[1] + H];
        const rt = g.retours, hgg = g.hgg, so = g.sommier, hs = so.h, yTop = H + hgg, rem = g.type === 'remblayee';
        const lo_ = (a, b) => [Math.min(a, b), Math.max(a, b)];
        // remblai d'accès (dessous de chaussée ≈ 0,35 sous le dessus du tablier)
        const uFar = Math.max(R.ub + Math.max(rt.mode === 'U' ? 0 : rt.L, g.dt ? g.dt.L + 0.3 : 0) + 1.5, (R.u1 || 0) + 1.0, rem ? R.uE + 1.0 : 0);
        if (rem) {
          const ubk = R.uf + so.b;
          poly(P, [[X(R.ub), yTop - 0.35], [X(uFar), yTop - 0.35], [X(uFar), 0]].concat(R.back.slice().reverse().map(Q), [Q([ubk, 0]), Q([R.ub, 0])]), 'remblai');
          line(P, [X(R.u0 - 3), 0.6], [X(R.uf), 0.6], 'tn');
        } else {
          const uF = R.ub - so.b, ut = uF - Math.max(0, H - hs - 0.6) * 1.5;
          poly(P, [[X(R.ub), yTop - 0.35], [X(uFar), yTop - 0.35], [X(uFar), 0.6], [X(ut), 0.6], [X(uF), H - hs], [X(R.ub), H - hs]], 'remblai');
          line(P, [X(ut), 0.6], [X(uF), H - hs], 'perre');
          line(P, [X(ut - 3), 0.6], [X(ut), 0.6], 'tn');
        }
        // structure : parties vues (murs en retour, colonnes) puis coupées (garde-grève, sommier, mur de front, dalle de transition)
        R.seen.forEach((c) => poly(P, c.pts.map(Q), c.lay === 'col' ? 'col' : c.lay === 'vuB' ? 'vuB' : 'vu'));
        R.cut.forEach((c) => poly(P, c.pts.map(Q), c.lay));
        if (g.dt) { const a = lo_(X(R.ub + 0.30), X(R.ub + 0.30 + g.dt.L)); dim(P, [a[0], yTop - 0.60], [a[1], yTop - 0.60], 'h', 6, 'dalle de transition ' + frn(g.dt.L) + ' — 5 %'); }
        if (rem) {   // drainage (plans KLE) : nappe drainante + géotextile contre le mur, drain Ø160 en pied, barbacanes Ø100 tous les 1,50 m
          const ub_ = R.uf + g.mur.e, yTN = 0.6 + 0.5;
          line(P, [X(ub_ + 0.08), 0.3], [X(ub_ + 0.08), Math.max(0.6, H - so.h - (so.b - g.mur.e))], 'vuT');
          circ(P, X(ub_ + 0.30), 0.35, 0.08, 'vu', 12);
          line(P, [X(R.uf - 0.15), yTN], [X(ub_ + 0.05), yTN + 0.05], 'eau');
          text(P, [X(ub_ + 0.6), 0.35], 'drain Ø160 + géotextile, nappe drainante', { ht: 1.8, anchor: o < 0 ? 'end' : 'start', lay: 'note' });
          text(P, [X(R.uf - 0.2), yTN], 'barbacanes Ø100 / 1,50 m', { ht: 1.8, anchor: o < 0 ? 'start' : 'end', dy: 2, lay: 'note' });
        }
        // fondation (semelle à patin et talon, ou massif sur pieux) et gros béton éventuel
        const fl = fondLo(P, f, X(R.uc), true);
        if (g.gros > 0 && f.mode === 'superficielle') {
          const a = lo_(X(R.u0 - 0.5), X(R.u1 + 0.5)), y0 = -f.e - 0.10;
          rect(P, a[0], y0, a[1], y0 - g.gros, 'prop'); text(P, [(a[0] + a[1]) / 2, y0 - g.gros / 2], 'gros béton ép. ' + frn(g.gros), { ht: 2, lay: 'note' });
        }
        // appareils d'appui et about du tablier
        const a = Math.max(0.2, ((sp.lines[0] && sp.lines[0].app.a) || 300) / 1000), yb = H + 0.16, xg = X(g.dab);
        rect(P, -a / 2 - 0.05, H, a / 2 + 0.05, H + 0.10, 'vuB'); rect(P, -a / 2, H + 0.10, a / 2, yb, 'app');
        rect(P, xg - o * 0.05, yb, xg - o * 3.2, yb + Math.min(M.h, hgg - 0.16), 'vuL');
        // cotes
        const ufr = rem ? R.uf : R.ub - so.b, ubk = ufr + so.b;
        { const q = lo_(X(ufr), X(ubk)); dim(P, [q[0], H], [q[1], H], 'h', 9, frn(so.b)); dim(P, [q[1], H - hs], [q[1], H], 'v', 6, frn(hs)); }
        { const q = lo_(X(R.ug), X(R.ub)); dim(P, [q[0], yTop], [q[1], yTop], 'h', 4, frn(g.egg)); }
        if (rem) {
          const ef = g.mur.e, q = lo_(X(R.uf), X(R.uf + ef)), ym = (H - hs) * 0.45;
          dim(P, [q[0], ym], [q[1], ym], 'h', 3, frn(ef));
          if (f.mode === 'superficielle') {
            const pa = lo_(X(R.u0), X(R.uf)), ta = lo_(X(R.uf + ef), X(R.u1));
            dim(P, [pa[0], 0], [pa[1], 0], 'h', 3, 'patin ' + frn(R.uf - R.u0));
            dim(P, [ta[0], 0], [ta[1], 0], 'h', 3, 'talon ' + frn(R.u1 - R.uf - ef));
          }
          const qr = lo_(X(rt.mode === 'U' ? R.uf : R.ub), X(rt.mode === 'U' ? R.uE : R.ub + rt.L));
          dim(P, [qr[0], yTop], [qr[1], yTop], 'h', 16, 'mur en retour ' + (rt.mode === 'U' ? 'en U ' : 'suspendu ') + frn(qr[1] - qr[0]) + ' — ép. ' + frn(rt.e));
        } else {
          if (g.colonnes) { const q = lo_(X(R.uc - g.colonnes.D / 2), X(R.uc + g.colonnes.D / 2)); dim(P, [q[0], (H - hs) * 0.5], [q[1], (H - hs) * 0.5], 'h', 3, (g.colonnes.section === 'circ' ? 'Ø' : '') + frn(g.colonnes.D)); }
          if (rt.mode === 'suspendus' || rt.mode === 'AR') { const qr = lo_(X(R.ub), X(R.ub + rt.L)); dim(P, [qr[0], yTop], [qr[1], yTop], 'h', 16, (rt.mode === 'AR' ? 'petit mur en retour ' : 'mur en retour suspendu ') + frn(rt.L) + ' — ép. ' + frn(rt.e)); }
          else if (rt.mode === 'AV') text(P, [X(R.ub - so.b / 2), yTop], 'murettes latérales ép. ' + frn(rt.e), { ht: 2, dy: 6, lay: 'note' });
          if (g.nervure) { const q = lo_(X(R.uc - g.nervure.b / 2), X(R.uc + g.nervure.b / 2)); dim(P, [q[1], 0], [q[1], g.nervure.h], 'v', 4, frn(g.nervure.h)); text(P, [q[0], g.nervure.h / 2], 'nervure', { ht: 1.8, anchor: 'end', dy: 0, lay: 'note' }); }
          text(P, [X(R.ub - so.b / 2), yTop], 'disposition ' + g.dispo + ' (PP73)' + (so.court ? ' — chevêtre court' : ' — chevêtre long'), { ht: 2, dy: 12, lay: 'note' });
        }
        { const xm = Math.min(X(R.u0), X(ufr)) - 0.6; dim(P, [xm, 0], [xm, H], 'v', -6, 'H = ' + frn(H)); }
        line(P, [0, fl.yl - 0.5], [0, yTop + 1], 'axe');
        P.sort((a_, b_) => (a_.lay === 'remblai' ? -1 : 0) - (b_.lay === 'remblai' ? -1 : 0));
        tagFrom(P, 0, id);
        title(P, [X((R.u0 + R.u1) / 2), yTop + 2.6], 'COUPE LONGITUDINALE À L’AXE — ' + nm, 50);
      }
      out.lo = { P, ech: 50, titre: 'Coupe longitudinale à l’axe' };
    }
    // ── coupe en plan au niveau des fûts (fondation, pieux, sections des fûts) ──
    {
      const P = [];
      const Bf = f.mode === 'pieux' ? (f.e > 0 ? f.Lx : 0) : f.B, Lf = f.mode === 'pieux' ? (f.e > 0 ? f.Ly : W) : f.L;
      const o = isC ? (sp.j === 0 ? -1 : 1) : 0, RC = isC ? C.culeeProfil(sp) : null, cx = isC ? o * RC.uc : 0;
      const cys = f.split ? f.split.centers : [0];
      if (Bf > 0) cys.forEach((cy, i) => { rect(P, cx - Bf / 2, cy - Lf / 2, cx + Bf / 2, cy + Lf / 2, 'vuL'); if (!i) dim(P, [cx - Bf / 2, cy - Lf / 2], [cx + Bf / 2, cy - Lf / 2], 'h', -6, frn(Bf)); dim(P, [cx + Bf / 2, cy - Lf / 2], [cx + Bf / 2, cy + Lf / 2], 'v', 8, frn(Lf)); });
      if (f.mode === 'pieux') {
        const sy = f.sy || f.s;
        for (const cy of cys) for (let i = 0; i < f.nr; i++) for (let k = 0; k < f.m; k++) {
          const x = cx - (f.nr - 1) * f.s / 2 + i * f.s, y = cy + pieY(f, k, sy);
          circ(P, x, y, f.D / 2, PIL, 20); line(P, [x - f.D * 0.7, y], [x + f.D * 0.7, y], 'axe'); line(P, [x, y - f.D * 0.7], [x, y + f.D * 0.7], 'axe');
        }
        if (f.m > 1) dim(P, [cx - (f.nr - 1) * f.s / 2 - (Bf / 2 || f.D) - 0.2, -(f.m - 1) * sy / 2], [cx - (f.nr - 1) * f.s / 2 - (Bf / 2 || f.D) - 0.2, -(f.m - 1) * sy / 2 + sy], 'v', -6, frn(sy));
        text(P, [cx, cys[0] - Lf / 2], f.n + ' pieux Ø' + fr(f.D, 2) + ' — L = ' + frn(f.Lp) + ' m', { ht: 2.4, dy: -11, lay: 'note' });
      }
      if (!isC) {
        const fut = g.fut;
        if (fut.kind === 'colonnes') { const ps = colPos(fut); ps.forEach((y, i) => { colSec(P, 0, y, fut.D, fut.b || fut.D, fut.sec, FSEC); if (i < ps.length - 1) dim(P, [0, y], [0, ps[i + 1]], 'v', -4, frn(ps[i + 1] - y)); }); text(P, [0, ps[0]], colLab(fut), { ht: 2, dy: -8, lay: 'note', anchor: 'start' }); }
        else if (fut.kind === 'voile') {
          const eb = fut.e1 || fut.e;
          (fut.xl || [0]).forEach((y) => { lame(P, 0, y, eb, fut.Lb || fut.L, fut.bout, FSEC, fut.sect); dim(P, [eb / 2, y - (fut.Lb || fut.L) / 2], [eb / 2, y + (fut.Lb || fut.L) / 2], 'v', 3, frn(fut.Lb || fut.L)); });
          const y0 = (fut.xl || [0])[0] - (fut.Lb || fut.L) / 2; dim(P, [-eb / 2, y0], [eb / 2, y0], 'h', -4, frn(eb));
          text(P, [0, (fut.xl || [0])[0]], 'PP73 ' + fut.grp + fut.face + (fut.sect === 'arete' ? '1' : fut.sect === 'creuse' ? '2' : ''), { ht: 2, dy: 0, lay: 'note', anchor: 'start' });
        }
        else if (fut.kind === 'vy') { rect(P, -fut.e / 2, -fut.Lb / 2, fut.e / 2, fut.Lb / 2, FSEC); dim(P, [fut.e / 2, -fut.Lb / 2], [fut.e / 2, fut.Lb / 2], 'v', 3, frn(fut.Lb)); text(P, [0, fut.Lb / 2], 'voile en ' + fut.form + ' — section au pied', { ht: 2, dy: 4, lay: 'note' }); }
        else rect(P, -fut.a / 2, -(fut.bb || fut.b) / 2, fut.a / 2, (fut.bb || fut.b) / 2, FSEC);
      } else {
        const R = RC, X = (u) => o * u, rt = g.retours, rr = (a, b, y0, y1, lay) => rect(P, Math.min(X(a), X(b)), y0, Math.max(X(a), X(b)), y1, lay);
        if (g.type === 'remblayee') {
          rr(R.uf, R.uf + g.mur.e, -W / 2, W / 2, FSEC);
          dim(P, [Math.min(X(R.uf), X(R.uf + g.mur.e)), W / 2], [Math.max(X(R.uf), X(R.uf + g.mur.e)), W / 2], 'h', 4, frn(g.mur.e));
        } else if (g.colonnes) {
          const D = g.colonnes.D, nv = g.nervure;
          if (nv) rr(R.uc - nv.b / 2, R.uc + nv.b / 2, -nv.L / 2, nv.L / 2, 'vu');
          const cb_ = g.colonnes.section === 'rect' ? g.colonnes.b : D;
          (g.colonnes.pos || colPos(g.colonnes)).forEach((y) => { if (g.colonnes.section !== 'circ') rr(R.uc - D / 2, R.uc + D / 2, y - cb_ / 2, y + cb_ / 2, FSEC); else circ(P, X(R.uc), y, D / 2, FSEC, 24); });
        }
        const Lch = g.sommier.L;
        if (rt.mode !== 'aucun') [-1, 1].forEach((sd) => {   // murs en retour : coupés s'ils descendent sur la semelle (U), vus sinon
          const y0 = sd * ((rt.mode === 'U' ? W : Lch) / 2 - rt.e / 2);
          if (rt.mode === 'U') rr(R.uf, R.uE, y0 - rt.e / 2, y0 + rt.e / 2, FSEC);
          else if (rt.mode === 'AV') rr(R.ub - g.sommier.b, R.ub, y0 - rt.e / 2, y0 + rt.e / 2, 'vu');
          else rr(R.ub, R.ub + rt.L, y0 - rt.e / 2, y0 + rt.e / 2, 'vu');
        });
        if (rt.mode === 'U') dim(P, [Math.min(X(R.uf), X(R.uE)), -W / 2], [Math.max(X(R.uf), X(R.uE)), -W / 2], 'h', -14, 'murs en retour ' + frn(R.uE - R.uf) + ' — ép. ' + frn(rt.e));
      }
      line(P, [cx - (Bf / 2 + 1.5), 0], [cx + Bf / 2 + 1.5, 0], 'axe'); line(P, [0, -(Lf / 2 + 1)], [0, Lf / 2 + 1], 'axe');
      tagFrom(P, 0, id);
      title(P, [cx, Lf / 2 + 2.6], (isC ? 'COUPE SUR SEMELLE — ' : 'COUPE EN PLAN AU NIVEAU DES FÛTS — ') + nm, 50);
      out.pl = { P, ech: 50, titre: isC ? 'Coupe sur semelle' : 'Coupe en plan au niveau des fûts' };
    }
    // ── vue en plan du chevêtre / sommier : appareils d'appui et bossages ──
    {
      const P = [];
      let x0, x1, L;
      if (!isC) { const ch = g.ch || { b: g.fut.e || g.fut.a || 1.2, L: g.fut.L || W }; x0 = -ch.b / 2; x1 = ch.b / 2; L = ch.L; }
      else {
        const o = sp.j === 0 ? -1 : 1, R = C.culeeProfil(sp), so = g.sommier, uF = g.type === 'remblayee' ? R.uf : R.ub - so.b;
        x0 = Math.min(o * uF, o * (uF + so.b)); x1 = Math.max(o * uF, o * (uF + so.b)); L = so.L || W;
        if (g.egg > 0) rect(P, Math.min(o * R.ug, o * R.ub), -L / 2, Math.max(o * R.ug, o * R.ub), L / 2, 'vuB');
        const rt = g.retours, ua = rt.mode === 'U' ? R.uf : rt.mode === 'AV' ? R.ub - so.b : R.ub, ue = rt.mode === 'U' ? R.uE : rt.mode === 'AV' ? R.ub : R.ub + rt.L;
        if (rt.mode !== 'aucun') [-1, 1].forEach((sd) => rect(P, Math.min(o * ua, o * ue), sd * (L / 2 - rt.e), Math.max(o * ua, o * ue), sd * L / 2, 'vuB'));
      }
      rect(P, x0, -L / 2, x1, L / 2, 'vuL');
      const bear = M.sec.bear;
      sp.lines.forEach((l) => {
        const x = l.x - sp.x, a = Math.max(0.2, (l.app.a || 300) / 1000), b = Math.max(0.2, (l.app.b || 400) / 1000);
        bear.forEach((y) => { rect(P, x - a / 2 - 0.05, y - b / 2 - 0.05, x + a / 2 + 0.05, y + b / 2 + 0.05, 'vuB'); rect(P, x - a / 2, y - b / 2, x + a / 2, y + b / 2, 'app'); });
        line(P, [x, -L / 2 - 0.4], [x, L / 2 + 0.4], 'axe');
        // bossages de vérinage entre les appareils (plans KLE : Larache, LGV lot 10)
        for (let k = 0; k < bear.length - 1; k++) { const y = (bear[k] + bear[k + 1]) / 2; rect(P, x - 0.25, y - 0.25, x + 0.25, y + 0.25, 'vuB'); }
      });
      if (bear.length > 1) text(P, [(x0 + x1) / 2, (bear[0] + bear[1]) / 2], 'vérinage', { ht: 1.8, dy: 10, lay: 'note' });
      const bmax = Math.max(...bear.map(Math.abs)) + Math.max(0.2, ((sp.lines[0] && sp.lines[0].app.b) || 400) / 1000) / 2 + 0.45;
      if (S.usage === 'rail' && bmax + 0.25 <= L / 2 - 0.05) [-1, 1].forEach((sd) => {   // butées de sécurité transversales (et non blocage), au-delà des appareils
        const y = sd * bmax; rect(P, (x0 + x1) / 2 - 0.4, y - 0.25, (x0 + x1) / 2 + 0.4, y + 0.25, 'beton');
        if (sd > 0) text(P, [x1, y], 'butée de sécurité', { ht: 1.8, dy: -6, lay: 'note' });
      });
      for (let k = 0; k < bear.length - 1; k++) dim(P, [x1, bear[k]], [x1, bear[k + 1]], 'v', 6, frn(bear[k + 1] - bear[k]));
      dim(P, [x1, -L / 2], [x1, L / 2], 'v', 14, frn(L));
      dim(P, [x0, -L / 2], [x1, -L / 2], 'h', -5, frn(x1 - x0));
      const ap = sp.lines[0] && sp.lines[0].app;
      text(P, [(x0 + x1) / 2, -L / 2], (bear.length * sp.lines.length) + ' appareils ' + (ap ? ap.des : ''), { ht: 2.2, dy: -12, lay: 'note' });
      line(P, [x0 - 1, 0], [x1 + 1, 0], 'axe');
      tagFrom(P, 0, id);
      title(P, [(x0 + x1) / 2, L / 2 + 2.4], 'VUE EN PLAN ' + (isC ? 'DU SOMMIER' : 'DU CHEVÊTRE') + ' — ' + nm, 50);
      out.top = { P, ech: 50, titre: isC ? 'Vue en plan du sommier' : 'Vue en plan du chevêtre' };
    }
    // ── coupe biaise à l'axe : longueurs mesurées le long de l'axe de l'ouvrage (÷ sin φ), cotes recalculées ──
    if (S.biais < 99.5) {
      const k = 1 / Math.max(0.3, Math.sin(S.biais * Math.PI / 200)), num = (t) => (t.match(/\d+,\d{2}/) || [null])[0];
      const P = out.lo.P.map((p) => {
        const q = JSON.parse(JSON.stringify(p)), sx = (pt) => [pt[0] * k, pt[1]];
        if (q.k === 'poly') q.pts = q.pts.map(sx);
        else if (q.k === 'dim' || q.k === 'brk') {
          const L0 = Math.abs(q.b[0] - q.a[0]); q.a = sx(q.a); q.b = sx(q.b);
          if (q.k === 'dim' && q.dir === 'h' && L0 > 0.01) { const n = num(q.s || ''); if (n && Math.abs(parseFloat(n.replace(',', '.')) - L0) < 0.02) q.s = q.s.replace(n, frn(L0 * k)); }
        } else if (q.k === 'text' || q.k === 'title') { q.p = sx(q.p); if (q.k === 'title') q.s = q.s.replace('COUPE LONGITUDINALE', 'COUPE BIAISE'); }
        return q;
      });
      out.lob = { P, ech: 50, titre: 'Coupe biaise à l’axe (φ = ' + fr(S.biais, 0) + ' gr)' };
    }
    // ── culées : mur en retour (élévation et coupe type), garde-grève (élévation) ──
    if (isC) {
      const R = C.culeeProfil(sp), rt = g.retours, hgg = g.hgg, H = sp.H, nm2 = 'CULÉE ' + id;
      if (rt.mode !== 'aucun') {
        const P = [];
        const src = R.seen.find((c) => c.lay === 'vuL');
        if (src && R.tal > 0) {
          // élévation côté bas comme sur le plan KLE : remblai à gauche (u → −u), mur suspendu, garde-grève et sommier coupés
          curEch = 50;
          const hgg0 = hgg, hE = S.usage === 'rail' ? hgg0 : hgg0 - 0.025 * M.W / 2;   // hauteur à la rive (dévers) : 2.72 sur le plan
          const X = (q) => [-q[0], q[1] > hgg0 - 1.0 ? q[1] - (hgg0 - hE) : q[1]], hs = g.sommier.h;
          { const hgg = hE, f2m = (v) => (Math.round(v * 100 + 1e-6) / 100).toFixed(2).replace(/^0\./, '.');   // cotes à la rive
          poly(P, src.pts.map(X), 'vuT');
          R.cut.filter((c) => c.role === 'gg' || c.role === 'som').forEach((c) => poly(P, c.pts.map(X), 'beton'));
          const uL = R.ub + rt.L, z2 = hgg - (rt.h2 || 0.9);
          { const fo = sp.fo, cl_ = g.colonnes; let yb_ = -hs - 3.6;
            if (fo.mode === 'pieux' && !(fo.e > 0)) rect(P, -fo.D / 2, -hs, fo.D / 2, -hs - 3.2, 'col');
            else if (cl_) { const yF = -sp.H, e_ = fo.e || 1.5, gb = g.gros || 0; rect(P, -cl_.D / 2, -hs, cl_.D / 2, yF, 'vuB'); rect(P, -fo.B / 2, yF, fo.B / 2, yF - e_, 'beton');
              if (gb > 0) { rect(P, -fo.B / 2 - 0.5, yF - e_, fo.B / 2 + 0.5, yF - e_ - gb, 'gros'); text(P, [0, yF - e_ - gb * 0.75], 'GROS BETON', { ht: 2.4, lay: 'note' }); }
              dim(P, [-fo.B / 2, yF - e_], [fo.B / 2, yF - e_], 'h', -8, f2m(fo.B)); dim(P, [-cl_.D / 2, yF + 2], [cl_.D / 2, yF + 2], 'h', 0, f2m(cl_.D));
              const xl_ = fo.B / 2 + 1.4; dim(P, [xl_, -hs], [xl_, yF], 'v', 0, f2m(yF + hs < 0 ? -hs - yF : 0)); dim(P, [xl_, yF], [xl_, yF - e_], 'v', 0, f2m(e_)); if (gb > 0) dim(P, [xl_, yF - e_], [xl_, yF - e_ - gb], 'v', 0, f2m(gb));
              yb_ = yF - e_ - gb - 0.4; }
            line(P, [0, hgg - 1.2], [0, yb_], 'axeC'); }
          const yT = hgg + 0.45;
          dim(P, [-uL, hgg], [-R.ub, hgg], 'h', (yT - hgg) * 20, f2m(rt.L)); dim(P, [-R.ub, hgg], [-(R.ug - (g.nez || 0)), hgg], 'h', (yT - hgg) * 20, f2m(R.ub - R.ug + (g.nez || 0))); dim(P, [-(R.ug - (g.nez || 0)), hgg], [0, hgg], 'h', (yT - hgg) * 20, f2m(R.ug - (g.nez || 0)));
          dim(P, [-uL, hgg], [-uL, z2], 'v', -6, f2m(hgg - z2)); dim(P, [-uL, z2], [-uL, -hs], 'v', -6, f2m(z2 + hs));
          const xr = R.bs !== undefined ? 0 : 0; void xr;
          const xd = -(R.ut - g.sommier.b) + 2.2;
          dim(P, [xd, hgg], [xd, 0], 'v', 0, f2m(hgg)); dim(P, [xd, 0], [xd, -hs], 'v', 0, f2m(hs)); dim(P, [xd + 1.2, hgg], [xd + 1.2, -hs], 'v', 0, f2m(hgg + hs));
          P.push({ k: 'title', p: [-uL / 2, hgg + 2.0], s: 'MUR EN RETOUR : ELEVATION COTE BAS', sub: 'Ech:1/50' });
          const mir = (Q) => (sp.j === 0 ? Q : Q.map((q) => { q = Object.assign({}, q); const m = (v) => [-v[0], v[1]];
            if (q.pts) q.pts = q.pts.map(m); if (q.a) { q.a = m(q.a); q.b = m(q.b); if (q.dir === 'v') q.off = -q.off; } if (q.p) q.p = m(q.p);
            if (q.o) q.o = m(q.o); if (q.c) q.c = m(q.c); if (q.anchor === 'start') q.anchor = 'end'; else if (q.anchor === 'end') q.anchor = 'start'; return q; }));
          out.mre = { P: mir(P.splice(0)), ech: 50, titre: 'MUR EN RETOUR : ELEVATION COTE BAS' };
          // coupe type : voile .50, tête avec bloc d'ancrage et corniche
          const cx = xd + 4.5, e = rt.e, yb = -hs;
          poly(P, [[cx, yb], [cx + e, yb], [cx + e, hgg + 0.31], [cx - 0.15, hgg + 0.31], [cx - 0.15, hgg - 0.49], [cx, hgg - 0.49]], 'beton');
          rect(P, cx - 0.15, hgg, cx + 0.26, hgg + 0.31, 'orH');
          P.push({ k: 'poly', pts: [[cx + e, hgg + 0.32], [cx + e + 0.18, hgg + 0.32], [cx + e + 0.29, hgg + 0.16], [cx + e + 0.27, hgg - 0.04], [cx + e + 0.18, hgg - 0.28], [cx + e + 0.04, hgg - 0.28], [cx + e + 0.04, hgg]], lay: 'orL', closed: false });
          P.push({ k: 'poly', pts: [[cx + 0.20, hgg + 0.31], [cx + 0.20, hgg + 1.05], [cx + 0.30, hgg + 1.05], [cx + e + 0.0, hgg + 0.36]], lay: 'orL', closed: false });
          dim(P, [cx - 0.15, hgg + 0.31], [cx + 0.26, hgg + 0.31], 'h', 7, f2m(0.41)); dim(P, [cx + 0.26, hgg + 0.31], [cx + e, hgg + 0.31], 'h', 7, f2m(e - 0.26));
          dim(P, [cx - 0.15, hgg], [cx - 0.15, hgg + 0.31], 'v', -5, f2m(0.31)); dim(P, [cx + e + 0.3, hgg], [cx + e + 0.3, hgg + 0.32], 'v', 4, f2m(0.32));
          dim(P, [cx - 0.15, hgg], [cx - 0.15, hgg - 0.49], 'v', -5, f2m(0.49)); dim(P, [cx - 0.15, hgg - 0.6], [cx, hgg - 0.6], 'h', -2, f2m(0.15));
          dim(P, [cx, hgg - 0.49], [cx, yb], 'v', -9, f2m(hgg - 0.49 - yb)); dim(P, [cx + e, hgg], [cx + e, yb], 'v', 6, f2m(hgg - yb));
          dim(P, [cx, yb], [cx + e, yb], 'h', -5, f2m(e));
          P.push({ k: 'title', p: [cx + e / 2, hgg + 2.0], s: 'MUR EN RETOUR : COUPE TYPE', sub: 'Ech:1/50' });
          out.mrt = { P: P.slice(), ech: 50, titre: 'MUR EN RETOUR : COUPE TYPE' };
          out.mr = { P: out.mre.P.concat(P), ech: 50, titre: 'Mur en retour : élévation et coupe type' };
          }
        } else if (src) {
          const pts = src.pts.map((q) => [q[0], q[1] + H]);
          poly(P, pts, 'beton');
          const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
          dim(P, [x0, y1], [x1, y1], 'h', 6, frn(x1 - x0));
          dim(P, [x0, y0], [x0, y1], 'v', -6, frn(y1 - y0));
          const top = pts.filter((q) => Math.abs(q[1] - y1) < 1e-6), xe = Math.max(...top.map((q) => q[0]));
          if (xe < x1 - 0.05) dim(P, [x0, y1], [xe, y1], 'h', 14, frn(xe - x0));
          const rr = pts.filter((q) => Math.abs(q[0] - x1) < 1e-6), ye = Math.max(...rr.map((q) => q[1]));
          if (ye > y0 + 0.05) dim(P, [x1, y0], [x1, ye], 'v', 6, frn(ye - y0));
          if (rt.mode === 'U') { rect(P, x0 - 0.5, y0, x1 + 0.3, y0 - (sp.fo.e || 1), 'vuL'); text(P, [(x0 + x1) / 2, y0 - (sp.fo.e || 1) / 2], 'semelle', { ht: 2, lay: 'note' }); }
          // coupe type à côté
          const cx = x1 + 3, e = rt.e;
          rect(P, cx, y0, cx + e, y1, 'beton'); rect(P, cx - 0.10, y1, cx + e + 0.10, y1 - 0.25, 'vuB');
          dim(P, [cx, y0], [cx + e, y0], 'h', -5, frn(e));
          text(P, [cx + e / 2, y1], 'coupe type', { ht: 2.2, dy: 8, lay: 'note' });
          title(P, [(x0 + x1) / 2, y1 + 3], 'MUR EN RETOUR — ÉLÉVATION ET COUPE TYPE — ' + nm2, 50);
          out.mr = { P, ech: 50, titre: 'Mur en retour : élévation et coupe type' };
        }
      }
      if (g.egg > 0) {
        const P = [], Lg = g.sommier.L || M.W, W2 = Lg / 2;
        rect(P, -W2, 0, W2, hgg, 'vuB');
        if (g.dt) line(P, [-W2, hgg - 0.70], [W2, hgg - 0.70], 'vuT');
        M.sec.bear.forEach((y) => { rect(P, y - 0.35, -0.0, y + 0.35, 0.10, 'vuB'); rect(P, y - 0.25, 0.10, y + 0.25, 0.16, 'app'); });
        rect(P, -W2 - 0.2, 0, W2 + 0.2, -0.6, 'vuL');
        dim(P, [-W2, hgg], [W2, hgg], 'h', 6, frn(Lg));
        dim(P, [W2, 0], [W2, hgg], 'v', 6, frn(hgg));
        const b = M.sec.bear; for (let i = 0; i < b.length - 1; i++) dim(P, [b[i], 0], [b[i + 1], 0], 'h', -5, frn(b[i + 1] - b[i]));
        text(P, [0, hgg / 2], 'ép. ' + frn(g.egg) + (g.dt ? ' — corbeau d’appui de la dalle de transition' : ''), { ht: 2, lay: 'note' });
        title(P, [0, hgg + 2.6], 'GARDE-GRÈVE — ÉLÉVATION — ' + nm2, 50);
        out.gg = { P, ech: 50, titre: 'Garde-grève : élévation' };
      }
    }
    return out;
  }

  /* ───────── Rendu SVG ───────── */
  /* Habillage des plans KLE : béton coupé hachuré, colonnes ombrées, cotes rouges, axes magenta,
     corniches préfabriquées sombres, équipements violets. #ID- est remplacé par l'identifiant du dessin. */
  const STY = {
    beton: 'fill:url(#ID-b);stroke:#1a1a1a;stroke-width:1.1',
    cornP: 'fill:url(#ID-pc);stroke:#1a1a1a;stroke-width:1.1',   // béton préfabriqué (corniche) : hachures serrées, bleu acier
    prefa: 'fill:#cdcdcd;stroke:#1a1a1a;stroke-width:1.1',
    pred: 'fill:url(#ID-d);stroke:#1a1a1a;stroke-width:.6',
    vuB: 'fill:#ffffff;stroke:#1e1e1e;stroke-width:.8',
    vuL: 'fill:#fbfaf6;stroke:#3a3a3a;stroke-width:.7',
    cornE: 'fill:#8a8a8a;stroke:#2b2b2b;stroke-width:.6',
    gcF: 'fill:none;stroke:#2020ff;stroke-width:.6',
    vuT: 'fill:none;stroke:#4a4a4a;stroke-width:.6',
    rep: 'fill:none;stroke:#e8590c;stroke-width:1.6',
    cote: 'fill:none;stroke:#e00000;stroke-width:.9',
    orL: 'fill:none;stroke:#f08a00;stroke-width:.9',
    grisF: 'fill:#c8c8c8;stroke:#1e1e1e;stroke-width:.8',
    cercR: 'fill:none;stroke:#e00000;stroke-width:.6',
    lilas: 'fill:#c9c9ea;stroke:none',
    epais: 'fill:none;stroke:#000;stroke-width:1.6',
    tn: 'fill:none;stroke:#1fa21f;stroke-width:.9',
    arrowF: 'fill:#000;stroke:#000;stroke-width:.3',
    orH: 'fill:url(#ID-o);stroke:#1a1a1a;stroke-width:.7',
    ble: 'fill:none;stroke:#2020ff;stroke-width:1.1',
    bn4: 'fill:#fff;stroke:#666;stroke-width:.7',
    lr: 'fill:url(#ID-k);stroke:#1a1a1a;stroke-width:.7',
    pente: 'fill:none;stroke:#ff0000;stroke-width:.9',
    rain: 'fill:none;stroke:#7b2fbe;stroke-width:.9',
    brkO: 'fill:none;stroke:#e8590c;stroke-width:.9',
    gros: 'fill:url(#ID-s);stroke:#444;stroke-width:.7',
    butee: 'fill:url(#ID-w);stroke:#1a1a1a;stroke-width:.9',
    gcN: 'fill:#f4f4f4;stroke:#555;stroke-width:.6',
    hachP: 'fill:url(#ID-w);stroke:#000;stroke-width:1.3',
    hachD: 'fill:url(#ID-w);stroke:#1a1a1a;stroke-width:.9',
    axeC: 'fill:none;stroke:#ff00bf;stroke-width:.8',
    col: 'fill:url(#ID-c);stroke:#2b2b2b;stroke-width:.8',
    acier: 'fill:#9fb3cc;stroke:#1f3a5f;stroke-width:.9',
    acierL: 'fill:none;stroke:#1f3a5f;stroke-width:1.3;stroke-dasharray:6 3',
    vu: 'fill:none;stroke:#6f6f6f;stroke-width:.7;stroke-dasharray:4 2.5',
    axe: 'fill:none;stroke:#ff00bf;stroke-width:.7;stroke-dasharray:14 3 2 3',      // axes magenta (plans KLE)
    tn: 'fill:none;stroke:#2eb800;stroke-width:1.1',                                 // terrain naturel vert (plans KLE)
    sol: 'fill:none;stroke:none',
    remblai: 'fill:none;stroke:none',
    perre: 'fill:none;stroke:#8a6a2a;stroke-width:2.4;stroke-dasharray:3 2',
    pieu: 'fill:#f3f3f3;stroke:#2b2b2b;stroke-width:.8;stroke-dasharray:6 3',
    pieuP: 'fill:none;stroke:#e8590c;stroke-width:.8;stroke-dasharray:5 3',
    prop: 'fill:#cfcfcf;stroke:#555;stroke-width:.4',
    app: 'fill:#222;stroke:#111;stroke-width:.5',
    app2: 'fill:#7a7a7a;stroke:#111;stroke-width:.5',
    verin: 'fill:#7a7a7a;stroke:#111;stroke-width:.5',
    zoneO: 'fill:none;stroke:#e8590c;stroke-width:.8',
    corn: 'fill:#6e6e6e;stroke:#1e1e1e;stroke-width:.7',
    rev: 'fill:#9b9b9b;stroke:#444;stroke-width:.4',
    etan: 'fill:none;stroke:#111;stroke-width:1.4',
    four: 'fill:#fff;stroke:#1e1e1e;stroke-width:.6',
    gc: 'fill:none;stroke:#2020ff;stroke-width:1.5;stroke-linecap:round',
    gcR: 'fill:#d6d6ff;stroke:#2020ff;stroke-width:.8',
    equip: 'fill:#f2b25c;stroke:#7a4a10;stroke-width:.8',
    trottoir: 'fill:#dde3ea;stroke:#3d4a5c;stroke-width:.8',
    ballast: 'fill:url(#ID-g);stroke:#6e6455;stroke-width:.7',
    lead: 'fill:none;stroke:#1e1e1e;stroke-width:.5',
    eau: 'fill:none;stroke:#1c7ed6;stroke-width:1.1;stroke-dasharray:10 3',
    eauF: 'fill:#1c7ed6;stroke:#1c7ed6;stroke-width:.4',
    eauP: 'fill:#e7f1fb;stroke:#74a9dd;stroke-width:.8',
    routeP: 'fill:#eceef1;stroke:#868e96;stroke-width:.8',
    ballastP: 'fill:#ece6da;stroke:#8d8170;stroke-width:.8',
    aff: 'fill:none;stroke:#a61e4d;stroke-width:.8;stroke-dasharray:6 2 1 2',
    sond: 'fill:#fff4d6;stroke:#7a5b00;stroke-width:.7',
    sol_remblai: 'fill:url(#ID-sr);stroke:#333;stroke-width:.6', sol_argile: 'fill:url(#ID-sa);stroke:#333;stroke-width:.6', sol_sable: 'fill:url(#ID-ss);stroke:#333;stroke-width:.6',
    sol_calc: 'fill:url(#ID-sc);stroke:#333;stroke-width:.6', sol_schisteA: 'fill:url(#ID-sh2);stroke:#333;stroke-width:.6', sol_schiste: 'fill:url(#ID-sh);stroke:#333;stroke-width:.6',
    sol_quartz: 'fill:url(#ID-sq);stroke:#333;stroke-width:.6', sol_roche: 'fill:url(#ID-sk);stroke:#333;stroke-width:.6',
    guit: 'fill:none;stroke:#1e1e1e;stroke-width:.6',
    guitF: 'fill:none;stroke:#9a9a9a;stroke-width:.4',
    note: 'fill:none;stroke:#1e1e1e;stroke-width:.6',
  };
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  /* opt : { width (px), kp (px par mm papier), pad (px), id } */
  function toSVG(sc, opt) {
    const TXo = opt && opt.txt;   // corps de police (mm papier) imposés par le format : { n : cotes et notes, t : titres }
    const oneT = sc.P.filter((q) => q.k === 'title').length === 1;
    opt = opt || {};
    const Wpx = opt.width || 900, kp = opt.kp || 3.6, pad = opt.pad || 10, id = opt.id || 'cz';
    const P = sc.P;
    let bx = [Infinity, Infinity, -Infinity, -Infinity];
    const grow = (x, y) => { bx[0] = Math.min(bx[0], x); bx[1] = Math.min(bx[1], y); bx[2] = Math.max(bx[2], x); bx[3] = Math.max(bx[3], y); };
    P.forEach((p) => {
      if (p.k === 'poly') { if (p.lay !== 'sol') p.pts.forEach((q) => grow(q[0], q[1])); }
      else if (p.k === 'dim') { grow(p.a[0], p.a[1]); grow(p.b[0], p.b[1]); }
      else if (p.k === 'text' || p.k === 'title') grow(p.p[0], p.p[1]);
    });
    const bw = Math.max(1, bx[2] - bx[0]);
    const render = (s) => {
      const X = (x) => (x - bx[0]) * s, Y = (y) => (bx[3] - y) * s;
      const out = [], ext = [Infinity, Infinity, -Infinity, -Infinity];
      const g = (x, y) => { ext[0] = Math.min(ext[0], x); ext[1] = Math.min(ext[1], y); ext[2] = Math.max(ext[2], x); ext[3] = Math.max(ext[3], y); };
      const T = (x, y, s_, fs, anchor, extra) => {
        const w = String(s_).length * fs * 0.56;
        const x0 = anchor === 'middle' ? x - w / 2 : anchor === 'end' ? x - w : x;
        g(x0, y - fs); g(x0 + w, y + fs * 0.25);
        out.push(`<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${fs.toFixed(1)}" text-anchor="${anchor}"${extra || ''}>${esc(s_)}</text>`);
      };
      let defT = null;
      const drawT = (p, x, y) => {
        const fs = (TXo ? TXo.t : 7) * kp;
        out.push(`<g class="vtitle" data-a="${x.toFixed(2)} ${y.toFixed(2)}">`);   // groupe repéré : reste horizontal quand la vue est tournée (sheet.js)
        T(x, y, p.s, fs, 'middle', ' data-l="titre"');
        const fe = (TXo ? TXo.n : 3.4) * kp;
        T(x, y + fs * 0.35 + fe, p.sub, fe, 'middle', ' data-l="echelle"');
        if (p.sub2) T(x, y + fs * 0.35 + fe * 2.3, p.sub2, Math.max(4.6 * kp, fe), 'middle', ' data-l="titre"');
        out.push('</g>');
      };
      P.forEach((p) => {
        if (p.k === 'poly') {
          const d = p.pts.map((q, i) => (i ? 'L' : 'M') + X(q[0]).toFixed(1) + ' ' + Y(q[1]).toFixed(1)).join('') + (p.closed && p.pts.length > 2 ? 'Z' : '');
          if (p.lay !== 'sol') p.pts.forEach((q) => g(X(q[0]), Y(q[1])));
          out.push(`<path data-l="${p.lay}"${p.tag ? ` data-tag="${p.tag}"` : ''} d="${d}" style="${(STY[p.lay] || STY.vu).split('#ID-').join('#' + id + '-')}${p.pts.length === 2 || !p.closed ? ';fill:none' : ''}"/>`);
          if (p.lay === 'sol' || p.lay === 'remblai') {   // terrain : trait du terrain et hachures courtes en dessous (convention de dessin), sans aplat
            const yb = Math.min(...p.pts.map((q) => q[1])), n = p.pts.length, sp = 3.2 * kp, tl = 2.2 * kp;
            let dd = '';
            for (let i = 0; i < n; i++) {
              const a = p.pts[i], b = p.pts[(i + 1) % n];
              if (Math.abs(a[1] - yb) < 1e-6 && Math.abs(b[1] - yb) < 1e-6) continue;         // fond de la zone
              const x1 = X(a[0]), y1 = Y(a[1]), x2 = X(b[0]), y2 = Y(b[1]), L = Math.hypot(x2 - x1, y2 - y1);
              if (L < 1 || Math.abs(y2 - y1) > 2 * Math.abs(x2 - x1)) continue;               // bords verticaux
              dd += `M${x1.toFixed(1)} ${y1.toFixed(1)}L${x2.toFixed(1)} ${y2.toFixed(1)}`;
              for (let t = sp / 2; t < L; t += sp) { const x = x1 + (x2 - x1) * t / L, y = y1 + (y2 - y1) * t / L; dd += `M${x.toFixed(1)} ${y.toFixed(1)}l${(-tl * 0.7).toFixed(1)} ${(tl * 0.7).toFixed(1)}`; }
            }
            if (dd) out.push(`<path d="${dd}" style="fill:none;stroke:#2eb800;stroke-width:.5"/>`);
          }
        } else if (p.k === 'text') {
          const fs = (p.keep || !TXo ? p.ht : Math.max(p.ht, TXo.n)) * kp;   // NF EN ISO 3098-0 : pas d'indication sous la hauteur du format
          T(X(p.p[0]), Y(p.p[1]) - p.dy * kp, p.s, fs, p.anchor, (p.fill ? ` fill="${p.fill}"` : '') + (p.rot ? ` transform="rotate(${p.rot} ${X(p.p[0]).toFixed(2)} ${(Y(p.p[1]) - p.dy * kp).toFixed(2)})"` : '') + (p.bold ? ' font-weight="700"' : '') + (p.lay === 'titre' ? ' fill="#000"' : '') + (p.tag ? ` data-tag="${p.tag}"` : '') + ' data-l="' + p.lay + '"');
        } else if (p.k === 'title') {
          if (oneT) { defT = p; return; }   // titre unique : placé à la fin, au-dessus de tout le dessin (cotes comprises)
          drawT(p, X(p.p[0]), Y(p.p[1]));
        } else if (p.k === 'dim') {
          if (opt.dims === false) return;
          const off = p.off * kp, fs = (TXo ? TXo.n : 2.9) * kp, ah = 1.8 * kp, aw = 0.32 * kp, ov = 1.2 * kp;
          const arr = (x, y, ux, uy) => `M${x.toFixed(1)} ${y.toFixed(1)}l${(-ux * ah - uy * aw).toFixed(1)} ${(-uy * ah + ux * aw).toFixed(1)}l${(2 * uy * aw).toFixed(1)} ${(-2 * ux * aw).toFixed(1)}Z`;
          if (p.dir === 'h') {
            const ya = Y(Math.max(p.a[1], p.b[1])) - off, x1 = Math.min(X(p.a[0]), X(p.b[0])), x2 = Math.max(X(p.a[0]), X(p.b[0]));
            const ea = Y(p.a[1]), eb = Y(p.b[1]), sg = (e) => (ya < e ? -ov : ov);
            out.push(`<path d="M${X(p.a[0]).toFixed(1)} ${ea.toFixed(1)}V${(ya + sg(ea)).toFixed(1)}M${X(p.b[0]).toFixed(1)} ${eb.toFixed(1)}V${(ya + sg(eb)).toFixed(1)}" class="dx"/>`);
            out.push(`<path d="M${x1.toFixed(1)} ${ya.toFixed(1)}H${x2.toFixed(1)}" class="dl"/>`);
            if (x2 - x1 > 2.2 * ah) out.push(`<path d="${arr(x1, ya, -1, 0)}${arr(x2, ya, 1, 0)}" class="da"/>`);
            else out.push(`<path d="${arr(x1, ya, 1, 0)}${arr(x2, ya, -1, 0)}" class="da"/><path d="M${(x1 - 2 * ah).toFixed(1)} ${ya.toFixed(1)}H${(x2 + 2 * ah).toFixed(1)}" class="dl"/>`);
            g(x1, ya); g(x2, ya);
            const w = String(p.s).length * fs * 0.55;
            const tx = w < x2 - x1 - 1 ? (x1 + x2) / 2 : (p.side === 'l' ? x1 - w / 2 - 2 : x2 + w / 2 + 2);
            T(tx, ya - 1.6, p.s, fs, 'middle', ' class="dt"');
          } else {
            const xa = X(p.a[0]) + off, y1 = Math.min(Y(p.a[1]), Y(p.b[1])), y2 = Math.max(Y(p.a[1]), Y(p.b[1]));
            const ea = X(p.a[0]), eb = X(p.b[0]), sg = (e) => (xa < e ? -ov : ov);
            if (Math.abs(off) > 0.5) out.push(`<path d="M${ea.toFixed(1)} ${Y(p.a[1]).toFixed(1)}H${(xa + sg(ea)).toFixed(1)}M${eb.toFixed(1)} ${Y(p.b[1]).toFixed(1)}H${(xa + sg(eb)).toFixed(1)}" class="dx"/>`);
            out.push(`<path d="M${xa.toFixed(1)} ${y1.toFixed(1)}V${y2.toFixed(1)}" class="dl"/>`);
            if (y2 - y1 > 2.2 * ah) out.push(`<path d="${arr(xa, y1, 0, -1)}${arr(xa, y2, 0, 1)}" class="da"/>`);
            else out.push(`<path d="${arr(xa, y1, 0, 1)}${arr(xa, y2, 0, -1)}" class="da"/><path d="M${xa.toFixed(1)} ${(y1 - 2 * ah).toFixed(1)}V${(y2 + 2 * ah).toFixed(1)}" class="dl"/>`);
            g(xa, y1); g(xa, y2);
            const w = String(p.s).length * fs * 0.55, ym = w < y2 - y1 - 1 ? (y1 + y2) / 2 : y2 + w / 2 + 2, xt = xa - 1.6;
            g(xt - fs, ym - w / 2); g(xt, ym + w / 2);
            out.push(`<text x="${xt.toFixed(1)}" y="${ym.toFixed(1)}" font-size="${fs.toFixed(1)}" text-anchor="middle" transform="rotate(-90 ${xt.toFixed(1)} ${ym.toFixed(1)})" class="dt">${esc(p.s)}</text>`);
          }
        } else if (p.k === 'brk') {
          const x1 = X(p.a[0]), x2 = X(p.b[0]), y = Y(p.a[1]), m = (x1 + x2) / 2;
          out.push(`<path d="M${x1.toFixed(1)} ${y.toFixed(1)}L${(m - 3).toFixed(1)} ${y.toFixed(1)}l2 -5l2 10l2 -5L${x2.toFixed(1)} ${y.toFixed(1)}" style="fill:none;stroke:#2b2e36;stroke-width:.8"/>`);
        }
      });
      if (defT) {   // titre au-dessus de l'emprise du dessin, à « tgap » mm papier (réglable dans la mise en page)
        const fs = (TXo ? TXo.t : 7) * kp, fe = (TXo ? TXo.n : 3.4) * kp, gap = (opt.tgap != null ? opt.tgap : 8) * kp;
        const bot = fs * 0.35 + fe * (defT.sub2 ? 2.3 : 1) + fe * 0.25;
        drawT(defT, X(defT.p[0]), (isFinite(ext[1]) ? ext[1] : Y(defT.p[1])) - gap - bot);
      }
      return { out, ext };
    };
    let s = opt.scale || (Wpx - 2 * pad) / bw;
    let r = render(s);
    const geoW = bw * s, extra = (r.ext[2] - r.ext[0]) - geoW;
    if (!opt.scale && extra > 0) { s = Math.max(0.5, (Wpx - 2 * pad - extra) / bw); r = render(s); }
    const e = r.ext, vw = e[2] - e[0] + 2 * pad, vh = e[3] - e[1] + 2 * pad;
    const pat = (k, size, bg, ln, w, rot) => `<pattern id="${id}-${k}" width="${size}" height="${size}" patternUnits="userSpaceOnUse" patternTransform="rotate(${rot == null ? 45 : rot})"><rect width="${size}" height="${size}" fill="${bg}"/><line x1="0" y1="0" x2="0" y2="${size}" stroke="${ln}" stroke-width="${w}"/></pattern>`;
    const defs = '<defs>' + pat('b', 6, '#ffffff', '#9a9a9a', 0.6) + pat('p', 5, '#e8ebf0', '#a9b1bd', 0.7) + pat('d', 3, '#d9d9d9', '#888', 0.6, -45)
      + pat('pc', 4, '#eef3f8', '#4f6f8f', 0.7, -45) + pat('h', 8, '#f7f3e8', '#cdbb8e', 0.9) + pat('w', 9, '#ffffff', '#a6a6a6', 0.8) + pat('o', 5, '#f6c27a', '#e07b00', 0.8) + `<pattern id="${id}-sr" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="#efe6d3"/><circle cx="2" cy="2" r=".9" fill="#7b6a4a"/><circle cx="6" cy="5.5" r=".6" fill="#7b6a4a"/><path d="M4.5 1.5l1.5 1" stroke="#7b6a4a" stroke-width=".5"/></pattern>`
      + `<pattern id="${id}-sa" width="6" height="4" patternUnits="userSpaceOnUse"><rect width="6" height="4" fill="#e9dcc4"/><path d="M0 1h6M0 3h3" stroke="#8a6b3c" stroke-width=".5"/></pattern>`
      + `<pattern id="${id}-ss" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="#ece7df"/><circle cx="1.5" cy="1.5" r=".5" fill="#7a6a55"/><circle cx="4.5" cy="4" r=".5" fill="#7a6a55"/></pattern>`
      + `<pattern id="${id}-sc" width="10" height="6" patternUnits="userSpaceOnUse"><rect width="10" height="6" fill="#eef0e6"/><path d="M0 .3h10M0 3.3h10M3 .3v3M8 3.3v2.7" stroke="#6f7860" stroke-width=".5"/></pattern>`
      + `<pattern id="${id}-sh2" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(20)"><rect width="7" height="7" fill="#dfe3e8"/><path d="M0 2h7M0 5h3" stroke="#5b6675" stroke-width=".55" stroke-dasharray="2 1"/></pattern>`
      + `<pattern id="${id}-sh" width="6" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(20)"><rect width="6" height="4" fill="#cfd6df"/><path d="M0 1h6M0 3h6" stroke="#3f4a59" stroke-width=".55"/></pattern>`
      + `<pattern id="${id}-sq" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="#e6e1ee"/><path d="M0 8L8 0M-2 2L2 -2M6 10L10 6" stroke="#5c4e78" stroke-width=".6"/><path d="M0 0L8 8" stroke="#5c4e78" stroke-width=".3"/></pattern>`
      + `<pattern id="${id}-sk" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="#e4e4e4"/><path d="M0 4h8M4 0v4M0 8h8M8 4v4" stroke="#555" stroke-width=".5"/></pattern>` + pat('k', 3, '#6e6e6e', '#3a3a3a', 0.6) + `<pattern id="${id}-s" width="34" height="22" patternUnits="userSpaceOnUse"><rect width="34" height="22" fill="#fff"/><path d="M2 4l8-2 6 4-2 7-9 1-4-5zM18 3l9 0 4 6-5 5-8-2zM6 14l8 1 3 6-9 1-4-4zM20 14l8 1 4 5-7 2-6-3z" fill="none" stroke="#9a9a9a" stroke-width=".7"/></pattern>`
      + `<pattern id="${id}-g" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="#d8d0bf"/><circle cx="1.5" cy="1.5" r=".9" fill="#8d8170"/><circle cx="4.5" cy="4" r=".7" fill="#a59a88"/></pattern>`
      + `<linearGradient id="${id}-c" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#8f8f8f"/><stop offset=".35" stop-color="#f4f4f4"/><stop offset=".55" stop-color="#e2e2e2"/><stop offset="1" stop-color="#7d7d7d"/></linearGradient>`
      + `<style>text{font-family:Arial,Helvetica,sans-serif;fill:#000}.dx{stroke:#ff0000;stroke-width:.45;fill:none}.dl{stroke:#ff0000;stroke-width:.6;fill:none}.da{fill:#000;stroke:none}.dt{fill:#000}.tt{letter-spacing:.04em}</style></defs>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${(e[0] - pad).toFixed(1)} ${(e[1] - pad).toFixed(1)} ${vw.toFixed(1)} ${vh.toFixed(1)}" width="${vw.toFixed(0)}" height="${vh.toFixed(0)}" data-ox="${(-bx[0] * s).toFixed(2)}" role="img">${defs}${r.out.join('')}</svg>`;
  }

  /* coupe type d'une poutre VIPP — reproduction des coupes 1/20 des plans KLE (PRO2334, CO2334-0002) :
   *   table 1.50 à dévers (bords .12), sous-face inclinée (.05 / .07), goussets vers l'âme ;
   *   en travée : âme .23, goussets .110 × .10 / .132 × .12, talon .80 (gousset .350, hauteur .21) ;
   *   sur appuis : âme épaissie .40, chanfreins .025 × .023 / .047 × .042, talon (gousset .246),
   *   entretoise d'about vue en arrière-plan et repères « 40 ».  Origine : dessous du talon, axe de la poutre. */
  function poutreScene(M, o) {
    o = o || {};
    const S = M.S, sec = M.sec, i = sec.info || {};
    if (!i.btab || !['VIPP', 'PPBA'].includes(S.tablier.type)) return null;
    if (S.tablier.type === 'PPBA') return poutrePPBA(M, o);
    const ech = o.ech || 20, ap = o.where === 'appui', P = []; curEch = ech;
    const H = S.tablier.hp || rnd2(i.hb + 0.02), B = i.btab, dv = 0.02 * B / 1.5;   // hauteur à l'axe, demi-dévers sur la table (cotes de la poutre : modèle ou saisies)
    const yTL = H - dv, yTR = H + dv, yL = yTL - i.etab, yR = yTR - i.etab;           // dessus et sous-face des bords de table
    const kg = B / 1.5, xgL = -B / 2 + 0.525 * kg, xgR = B / 2 - 0.503 * kg, ygL = yL - 0.05 * Math.min(1, i.gtab / 0.17), ygR = yR - 0.07 * Math.min(1, i.gtab / 0.17);
    const bw = ap ? i.bA : i.b0, yW = ap ? null : H - (i.etab + i.gtab);              // âme ; départ de l'âme sous les goussets (travée)
    const yWL = ap ? ygL - 0.023 : yW, yWR = ap ? ygR - 0.042 : yW;
    const hg = ap ? i.gsA : i.gs, yT = i.ht, bt = i.bt;
    const pts = [[-B / 2, yTL], [0, H], [B / 2, yTR], [B / 2, yR], [xgR, ygR], [bw / 2, yWR], [bw / 2, yT + hg], [bt / 2, yT], [bt / 2, 0],
      [-bt / 2, 0], [-bt / 2, yT], [-bw / 2, yT + hg], [-bw / 2, yWL], [xgL, ygL], [-B / 2, yL]];
    poly(P, pts, 'hachP');
    if (ap) {   // entretoise d'about vue au-delà de la coupe
      poly(P, [[-B / 2, yL], [-B / 2, yT], [-bt / 2, yT]], 'vuT', false);
      poly(P, [[B / 2, yR], [B / 2, yT], [bt / 2, yT]], 'vuT', false);
      [-1, 1].forEach((sg) => { circ(P, sg * 0.48, 1.18, 0.045, 'rep', 20); text(P, [sg * 0.48, 1.18], '40', { ht: 2.6, dy: -0.9, lay: 'note' }); });
    }
    line(P, [0, H + 0.02], [0, 0], 'axeC');
    // cotes — disposition et valeurs du plan
    const f3 = (v) => Math.abs(v).toFixed(3).replace(/^0\./, '.');
    const dh = (x1, y1, x2, y2, yl, s_) => dim(P, [x1, y1], [x2, y2], 'h', (yl - Math.max(y1, y2)) * 1000 / ech, s_ || frn(Math.abs(x2 - x1)));
    const dvv = (x1, y1, x2, y2, xl, s_) => dim(P, [x1, y1], [x2, y2], 'v', (xl - x1) * 1000 / ech, s_ || frn(Math.abs(y2 - y1)));
    dh(-B / 2, yTL, B / 2, yTR, H + 0.30, frn(B));
    dh(-B / 2, yTL, 0, H, H + 0.16); dh(0, H, B / 2, yTR, H + 0.16);
    // gauche
    dvv(-B / 2, yTL, -B / 2, 0, -1.15, frn(yTL));
    dvv(-B / 2, yTL, -B / 2, yL, -1.0);
    dvv(-B / 2, yL, -B / 2, yT + hg, -1.0, ap && Math.abs(H - 2.30) < 1e-6 && Math.abs(B - 1.5) < 1e-6 && Math.abs(hg - 0.246) < 1e-6 && Math.abs(i.etab - 0.12) < 1e-6 ? '1.71' : frn(yL - yT - hg));   // valeur du plan PRO2334
    dvv(-bt / 2, yT + hg, -bt / 2, yT, -1.0, f3(hg));
    dvv(-bt / 2, yT, -bt / 2, 0, -1.0);
    dvv(-B / 2, yL, -B / 2, ygL, -0.85);
    dvv(xgL, ygL, xgL, yWL, xgL - 0.05);
    const yc = Math.min(yWL, yWR) - 0.12;
    dh(-B / 2, yL, xgL, ygL, yc, f3(xgL + B / 2)); dh(xgL, ygL, -bw / 2, yWL, yc, f3(xgL + bw / 2));
    dh(-B / 2, yL, -bw / 2, yWL, yc - 0.10, f3(B / 2 - bw / 2));
    // droite
    dvv(B / 2, yTR, B / 2, 0, 1.15, frn(yTR));
    dvv(B / 2, yTR, B / 2, yR, 1.0);
    dvv(B / 2, yR, B / 2, yT, 1.0);
    dvv(bt / 2, yT, bt / 2, 0, 1.0);
    dvv(B / 2, yR, B / 2, ygR, 0.86);
    dvv(xgR, ygR, xgR, yWR, xgR + 0.18);
    dh(bw / 2, yWR, xgR, ygR, yc, f3(xgR - bw / 2)); dh(xgR, ygR, B / 2, yR, yc, f3(B / 2 - xgR));
    dh(bw / 2, yWR, B / 2, yR, yc - 0.10, f3(B / 2 - bw / 2));
    // axe et talon
    dvv(0, 0, 0, H, 0, frn(H));
    const yb = yT + hg + 0.25;
    const fT = (v) => (ap ? frn(v) : f3(v)); dh(-bt / 2, yT, -bw / 2, yT + hg, yb, fT(bt / 2 - bw / 2)); dh(-bw / 2, yT + hg, bw / 2, yT + hg, yb); dh(bw / 2, yT + hg, bt / 2, yT, yb, fT(bt / 2 - bw / 2));
    dh(-bt / 2, 0, bt / 2, 0, -0.18);
    P.push({ k: 'title', p: [0, H + 0.95], s: 'COUPE TYPE DES POUTRES', sub: 'Ech:1/' + ech, sub2: ap ? 'Sur Appuis' : 'En travée' });
    return { P, ech, titre: 'COUPE TYPE DES POUTRES — ' + (ap ? 'sur appuis' : 'en travée') };
  }
  const rnd2 = (v) => Math.round(v * 100) / 100;
  /* coupe type d'une poutre PPBA (programme PPBA KLE) : table 1,20 (.12 / .17), âme .40, talon .65 (.40 + gousset .10) */
  function poutrePPBA(M, o) {
    const ech = o.ech || 20, ap = o.where === 'appui', P = [], i = M.sec.info; curEch = ech;
    const H = rnd2(i.hb), B = i.btab, hs1 = i.etab, hs2 = i.etab + i.gtab, b0 = i.b0, bt = i.bt, ht1 = i.ht, ht2 = i.ht + i.gs;
    const R_ = [[B / 2, H], [B / 2, H - hs1], [b0 / 2, H - hs2], [b0 / 2, ht2], [bt / 2, ht1], [bt / 2, 0]];
    poly(P, R_.concat(R_.slice().reverse().map((q) => [-q[0], q[1]])), 'hachP');
    if (ap) { poly(P, [[-B / 2, H - hs1], [-B / 2, 0.25], [-bt / 2, 0.25]], 'vuT', false); poly(P, [[B / 2, H - hs1], [B / 2, 0.25], [bt / 2, 0.25]], 'vuT', false); }
    line(P, [0, H + 0.02], [0, 0], 'axeC');
    const dh = (x1, y1, x2, y2, yl, s_) => dim(P, [x1, y1], [x2, y2], 'h', (yl - Math.max(y1, y2)) * 1000 / ech, s_ || frn(Math.abs(x2 - x1)));
    const dv = (x1, y1, x2, y2, xl, s_) => dim(P, [x1, y1], [x2, y2], 'v', (xl - x1) * 1000 / ech, s_ || frn(Math.abs(y2 - y1)));
    dh(-B / 2, H, B / 2, H, H + 0.25); dh(-B / 2, H, 0, H, H + 0.12); dh(0, H, B / 2, H, H + 0.12);
    dh(-b0 / 2, H / 2, b0 / 2, H / 2, H / 2); dh(-bt / 2, 0, bt / 2, 0, -0.15);
    dv(B / 2, H, B / 2, H - hs1, B / 2 + 0.12); dv(B / 2, H - hs1, B / 2, H - hs2, B / 2 + 0.12); dv(B / 2, H - hs2, B / 2, ht2, B / 2 + 0.12); dv(B / 2, ht2, B / 2, ht1, B / 2 + 0.12); dv(B / 2, ht1, B / 2, 0, B / 2 + 0.12);
    dv(-B / 2, H, -B / 2, 0, -B / 2 - 0.2);
    P.push({ k: 'title', p: [0, H + 0.85], s: 'COUPE TYPE DES POUTRES', sub: 'Ech:1/' + ech, sub2: ap ? 'Sur Appuis' : 'En travée' });
    return { P, ech, titre: 'COUPE TYPE DES POUTRES PPBA — ' + (ap ? 'sur appuis' : 'en travée') };
  }

  return { elevScene, secScene, planScene, supScenes, poutreScene, cofPile, cofCulee, cofTablier, cofDalle, toSVG };
});
