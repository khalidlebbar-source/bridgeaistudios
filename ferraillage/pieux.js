/* BridgeAI Studios — Ferraillage des pieux forés (contrat de données KLE-PIEU).
 * Moteur : à partir du bloc « entrees » du JSON, calcule la cage (tronçons, recouvrements,
 * cerces par zone, cerces de montage, crochets de levage), la nomenclature, les vérifications,
 * et produit des scènes (lignes, cercles, textes, en mètres, y vers le haut) rendues en SVG et en DXF.
 * Unités des entrées : D, L, ep_semelle en m ; enrobage en cm ; diamètres d'acier et de tubes en mm ;
 * espacements de cerces en cm ; longueurs de zones et espacement des cerces de montage en m.
 */
(function (root) {
  'use strict';

  const SCHEMA = 'KLE-PIEU v0.3';
  const DIAMS = [6, 8, 10, 12, 14, 16, 20, 25, 32, 40];
  const kgm = (d) => 0.006165 * d * d;                       // kg/m (d en mm)
  const r2 = (x) => Math.round(x * 100) / 100;
  const up5 = (x) => Math.ceil(x / 0.05 - 1e-9) * 0.05;       // arrondi supérieur aux 5 cm
  const fr = (x, n) => (x == null || !isFinite(x)) ? '—' : (+x).toFixed(n == null ? 2 : n).replace('.', ',');

  /* ───────── Données par défaut (bloc « entrees ») ───────── */
  const DEFAUT = {
    D: 1.00, L: 15.00, ep_semelle: 1.50, enrobage_cm: 7,
    tubes_auscultation: { n: 3, liste: [{ id: 'T1', diametre_mm: 60 }, { id: 'T2', diametre_mm: 60 }, { id: 'T3', diametre_mm: 60 }] },
    ferraillage_vertical: { type: 'HA', phi: 25, n_barres: 16, fagot: false, barres_par_fagot: 2, recouvrement_alterne: false },
    cerces: {
      dans_semelle: { actif: true, type: 'HA', phi: 12, n_cerces: 3 },
      partie_haute: { actif: true, type: 'HA', phi: 12, esp_cm: 10, longueur_zone: 3.00 },
      partie_courante: { type: 'HA', phi: 12, esp_cm: 20 },
      partie_basse: { actif: true, type: 'HA', phi: 12, esp_cm: 15, longueur_zone: 1.00 },
    },
    cerces_montage: { type: 'HA', phi: 20, esp_m: 2.50 },
    crochets_levage: { actif: true, type: 'HA', phi: 16, n: 6, longueur_dev: 2.25 },
    ecarteurs: { actif: true, type: 'HA', phi: 20, par_niveau: 4, esp_m: 3.00 },
    regles: { recouvrement_long_phi: 50, recouvrement_cerces_phi: 40, L_max_barre_m: 12, tube_depassement_m: 0.30, tube_pied_m: 0.10 },
  };
  const clone = (o) => JSON.parse(JSON.stringify(o));
  function merge(base, src) {
    if (!src || typeof src !== 'object') return base;
    Object.keys(base).forEach((k) => {
      if (!(k in src)) return;
      if (Array.isArray(base[k])) base[k] = Array.isArray(src[k]) ? clone(src[k]) : base[k];
      else if (base[k] && typeof base[k] === 'object') merge(base[k], src[k]);
      else base[k] = src[k];
    });
    return base;
  }
  const normalise = (e) => {
    const E = merge(clone(DEFAUT), e || {});
    const T = E.tubes_auscultation, n = Math.max(0, Math.min(8, Math.round(+T.n || 0)));
    T.n = n;
    while (T.liste.length < n) T.liste.push({ id: 'T' + (T.liste.length + 1), diametre_mm: (T.liste[T.liste.length - 1] || {}).diametre_mm || 60 });
    T.liste = T.liste.slice(0, n).map((t, i) => ({ id: 'T' + (i + 1), diametre_mm: +t.diametre_mm || 60 }));
    return E;
  };

  /* ───────── Scène : primitives en mètres ───────── */
  function Scene(title, th) {
    const it = [];
    const S = {
      title, th, it,
      line(pts, ly, st) { it.push({ t: 'line', pts, ly: ly || 'COUPE', st }); return S; },
      circ(c, r, ly, st) { it.push({ t: 'circ', c, r, ly: ly || 'COUPE', st }); return S; },
      text(p, s, o) { it.push(Object.assign({ t: 'text', p, s: String(s), h: th, ly: 'TEXTE' }, o || {})); return S; },
      dimH(x0, x1, y, txt, yref) {
        const k = th * 0.35;
        if (yref != null) { S.line([[x0, yref], [x0, y + k]], 'COTATION', 'thin'); S.line([[x1, yref], [x1, y + k]], 'COTATION', 'thin'); }
        S.line([[x0, y], [x1, y]], 'COTATION', 'thin');
        [x0, x1].forEach((x) => S.line([[x - k, y - k], [x + k, y + k]], 'COTATION'));
        return S.text([(x0 + x1) / 2, y + th * 0.35], txt, { ly: 'COTATION', a: 'middle' });
      },
      dimV(y0, y1, x, txt) {
        const k = th * 0.35;
        S.line([[x, y0], [x, y1]], 'COTATION', 'thin');
        [y0, y1].forEach((y) => S.line([[x - k, y - k], [x + k, y + k]], 'COTATION'));
        return S.text([x - th * 0.4, (y0 + y1) / 2], txt, { ly: 'COTATION', a: 'middle', rot: 90 });
      },
      bubble(p, q, rep, txt, side) {
        const R = th * 0.85, dir = side === 'L' ? -1 : 1;
        S.line([p, q], 'REPERAGE', 'thin');
        S.circ(q, R, 'REPERAGE');
        S.text([q[0], q[1] - th * 0.36], rep, { ly: 'REPERAGE', a: 'middle', h: th * 1.0, bold: true, rep: true });
        if (txt) {
          const x2 = q[0] + dir * (R + th * 0.4 + txt.length * th * 0.62);
          S.line([[q[0] + dir * R, q[1]], [x2, q[1]]], 'REPERAGE', 'thin');
          S.text([q[0] + dir * (R + th * 0.3), q[1] + th * 0.25], txt, { ly: 'REPERAGE', a: dir > 0 ? 'start' : 'end' });
        }
        return S;
      },
    };
    return S;
  }

  /* ───────── Calcul ───────── */
  function calc(entrees) {
    const E = normalise(entrees), RG = E.regles;
    const D = +E.D, L = +E.L, ep = +E.ep_semelle, c = (+E.enrobage_cm) / 100, R = D / 2;
    const V = E.ferraillage_vertical, C = E.cerces, M = E.cerces_montage, H = E.crochets_levage;
    const fv = +V.phi, k = V.fagot ? Math.max(2, Math.min(3, +V.barres_par_fagot || 2)) : 1, np = Math.max(3, Math.round(+V.n_barres || 0));
    const fc = +C.partie_courante.phi, fh = +C.partie_haute.phi, fb = +C.partie_basse.phi, fs = +C.dans_semelle.phi, fm = +M.phi;
    const fcMax = Math.max(fc, C.partie_haute.actif === false ? 0 : fh, C.partie_basse.actif === false ? 0 : fb);
    const errs = [], warns = [], oks = [];

    if (!(D > 0.2) || !(L > 1) || !(ep > 0.2)) errs.push('Diamètre, longueur ou épaisseur de semelle incorrects.');
    if (!(c > 0.02 && c < D / 4)) errs.push('Enrobage incorrect.');
    const Lh = C.partie_haute.actif === false ? 0 : Math.max(0, +C.partie_haute.longueur_zone || 0), Lb = C.partie_basse.actif === false ? 0 : Math.max(0, +C.partie_basse.longueur_zone || 0);
    if (Lh + Lb > L - c) errs.push('Les zones haute et basse dépassent la longueur du pieu.');

    /* Géométrie de la cage (x : 0 = dessus de semelle, croissant vers la pointe) */
    const xArase = ep, xPointe = ep + L;
    const xTop = c, xBot = xPointe - c, Lt = xBot - xTop;                       // longueur totale des verticales
    const rc = R - c - fcMax / 2000;                                            // rayon moyen des cerces
    const rv = R - c - fcMax / 1000 - fv / 2000;                                // axe des verticales : tangentes à la plus grosse cerce, posée à l'enrobage
    const rcOf = (phi) => rv + fv / 2000 + phi / 2000;                          // axe d'une cerce : tangente extérieurement aux verticales
    const rm = rv - fv / 2000 - fm / 2000 - (k === 3 ? fv / 1000 : 0);          // rayon moyen des cerces de montage

    /* Tronçons et recouvrements */
    const lr = RG.recouvrement_long_phi * fv / 1000, Lmax = +RG.L_max_barre_m;
    const alt = !!V.recouvrement_alterne, s = alt ? up5(1.3 * lr) : 0;
    let nt = 1, ell = Lt;
    while (nt < 12) { ell = up5((Lt + (nt - 1) * lr) / nt); if (nt === 1 ? Lt <= Lmax + 1e-9 : ell <= Lmax - s + 1e-9) break; nt++; }
    const tronA = [];
    if (nt === 1) tronA.push({ a: 0, l: Lt });
    else { let a = 0; for (let i = 0; i < nt; i++) { const l = i < nt - 1 ? ell : Lt - a; tronA.push({ a, l }); a += l - lr; } }
    const tronB = (alt && nt > 1) ? tronA.map((t, i) => i === 0 ? { a: 0, l: t.l + s } : i === nt - 1 ? { a: t.a + s, l: t.l - s } : { a: t.a + s, l: t.l }) : null;
    if (tronB && tronB[nt - 1].l < lr + 0.5) warns.push('Dernier tronçon alterné très court (' + fr(tronB[nt - 1].l) + ' m) : revoir le découpage.');
    if (tronA.some((t) => t.l > Lmax + 1e-6)) errs.push('Barre plus longue que ' + Lmax + ' m.');

    /* Positions des verticales (groupes) */
    const pos = [];
    for (let i = 0; i < np; i++) pos.push({ i, th: Math.PI / 2 + 2 * Math.PI * i / np, grp: (alt && nt > 1 && i % 2) ? 'B' : 'A' });
    const nA = pos.filter((p) => p.grp === 'A').length, nB = np - nA;

    /* Cerces par zone */
    const zones = [];
    const xr = (a, b, e) => { const o = []; if (b <= a) return o; const n = Math.max(1, Math.round((b - a) / e)); for (let i = 0; i <= n; i++) o.push(a + (b - a) * i / n); return o; };
    if (C.dans_semelle.actif && +C.dans_semelle.n_cerces > 0) {
      const n = Math.round(+C.dans_semelle.n_cerces), a = xTop + 0.10, b = xArase - 0.10;
      const xs = n === 1 ? [(a + b) / 2] : Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1));
      zones.push({ id: 'semelle', nom: 'Cerces dans la semelle', ty: C.dans_semelle.type, phi: fs, xs, a: xTop, b: xArase });
    }
    const eh = (+C.partie_haute.esp_cm) / 100, ec = (+C.partie_courante.esp_cm) / 100, eb = (+C.partie_basse.esp_cm) / 100;
    const zh = [xArase + 0.05, xArase + Lh], zb = [xPointe - Lb, xBot - 0.05], zc = [Lh > 0 ? zh[1] : xArase + 0.05, Lb > 0 ? zb[0] : xBot - 0.05];
    if (Lh > 0) zones.push({ id: 'haute', nom: 'Cerces partie haute', ty: C.partie_haute.type, phi: fh, esp: eh, xs: xr(zh[0], zh[1], eh), a: xArase, b: zh[1] });
    if (zc[1] > zc[0]) zones.push({ id: 'courante', nom: 'Cerces partie courante', ty: C.partie_courante.type, phi: fc, esp: ec, xs: xr(zc[0], zc[1], ec).slice(Lh > 0 ? 1 : 0, Lb > 0 ? -1 : undefined), a: zc[0], b: zc[1] });
    if (Lb > 0) zones.push({ id: 'basse', nom: 'Cerces partie basse', ty: C.partie_basse.type, phi: fb, esp: eb, xs: xr(zb[0], zb[1], eb), a: zb[0], b: xPointe });

    /* Cerces de montage, crochets */
    const xm = []; { const n = Math.max(2, Math.round(Lt / (+M.esp_m || 2.5)) + 1); for (let i = 0; i < n; i++) xm.push(xTop + 0.40 + (Lt - 0.80) * i / (n - 1)); }
    const nh = H.actif ? Math.max(0, Math.round(+H.n || 0)) : 0;
    const xh = Array.from({ length: nh }, (_, i) => xArase + 0.60 + i * Math.min(1.0, Math.max(0.5, (Lh || 2) / Math.max(1, nh))));

    /* Tubes d'auscultation */
    const T = E.tubes_auscultation, rTub = rm - fm / 2000 - 0.01;
    const tubes = T.liste.map((t, i) => { const d = t.diametre_mm / 1000, th = Math.PI / 2 + Math.PI / Math.max(1, T.n) + 2 * Math.PI * i / Math.max(1, T.n), rr = rTub - d / 2; return { id: t.id, d: t.diametre_mm, th, c: [rr * Math.cos(th), rr * Math.sin(th)] }; });
    const lTube = RG.tube_depassement_m + xPointe - RG.tube_pied_m;

    /* ───── Nomenclature ───── */
    const reps = [];
    const add = (b) => { b.rep = reps.length + 1; b.kg = b.nb * b.lu * kgm(b.phi); if (b.parElt == null) { b.parElt = b.nb; b.nElt = 1; } reps.push(b); return b; };
    const lab = (n, phi, extra) => n + ' HA' + phi + (extra || '');
    // verticales : un repère par longueur distincte
    const vert = [];
    const pushT = (tr, nPos, g) => tr.forEach((t, j) => {
      const l = r2(t.l), ex = vert.find((v) => Math.abs(v.lu - l) < 0.005 && v.j === j);
      const nb = nPos * k;
      if (ex) { ex.nb += nb; ex.gs.add(g); t.v = ex; } else { t.v = { j, lu: l, nb, g, gs: new Set([g]) }; vert.push(t.v); }
    });
    pushT(tronA, nA, 'A'); if (tronB) pushT(tronB, nB, 'B');
    vert.sort((a, b) => a.j - b.j || a.g.localeCompare(b.g));
    const repV = vert.map((v) => v.b = add({ role: 'verticales', des: 'Verticales' + (nt > 1 ? ' — tronçon ' + (v.j + 1) + (tronB && v.gs.size === 1 ? ' (' + v.g + ')' : '') : '') + (k > 1 ? ' — fagots de ' + k : ''), phi: fv, nb: v.nb, lu: v.lu, forme: 'droite', ty: V.type, j: v.j, g: v.g, esp: 2 * Math.PI * rv / np }));
    const devC = (phi) => r2(Math.PI * 2 * rcOf(phi) + RG.recouvrement_cerces_phi * phi / 1000);
    const repZ = {};
    zones.forEach((z) => { repZ[z.id] = add({ role: 'cerces', des: z.nom + (z.esp ? ' e=' + fr(z.esp) : ''), phi: z.phi, nb: z.xs.length, lu: devC(z.phi), forme: 'cerce', ty: z.ty, zone: z.id, esp: z.esp || (z.xs.length > 1 ? (z.xs[z.xs.length - 1] - z.xs[0]) / (z.xs.length - 1) : null), ray: rcOf(z.phi), rec: RG.recouvrement_cerces_phi * z.phi / 1000 }); });
    const devM = r2(Math.PI * 2 * rm + RG.recouvrement_cerces_phi * fm / 1000);
    const repM = add({ role: 'montage', des: 'Cerces de montage e=' + fr(+M.esp_m) + ' m', phi: fm, nb: xm.length, lu: devM, forme: 'cerce', ty: M.type, esp: +M.esp_m, ray: rm, rec: RG.recouvrement_cerces_phi * fm / 1000 });
    const repH = nh ? add({ role: 'crochets', des: 'Crochets de levage', phi: +H.phi, nb: nh, lu: r2(+H.longueur_dev || 2.25), forme: 'crochet', ty: H.type, base: 0.25 }) : null;

    const EC = E.ecarteurs, xe = [];
    if (EC.actif) { const n = Math.max(1, Math.round((xBot - xArase - 1.2) / (+EC.esp_m || 3)) + 1); for (let i = 0; i < n; i++) xe.push(xArase + 0.6 + (xBot - xArase - 1.2) * (n === 1 ? 0.5 : i / (n - 1))); }
    const repE = (EC.actif && xe.length) ? add({ role: 'ecarteurs', des: 'Écarteurs', phi: +EC.phi, nb: xe.length * Math.round(+EC.par_niveau || 4), lu: 0.61, forme: 'chevron', ty: EC.type, parElt: Math.round(+EC.par_niveau || 4), nElt: xe.length, esp: +EC.esp_m }) : null;
    reps.forEach((b) => { b.ty = b.ty === 'DX' ? 'DX' : 'HA'; });
    const recap = {}; reps.forEach((b) => { const kk = b.ty + b.phi; recap[kk] = recap[kk] || { ty: b.ty, phi: b.phi, ml: 0, kg: 0 }; recap[kk].ml += b.nb * b.lu; recap[kk].kg += b.kg; });
    const kgTot = reps.reduce((s, b) => s + b.kg, 0), Vb = Math.PI * D * D / 4 * L, ratio = kgTot / Vb;
    const tubesRecap = {}; tubes.forEach((t) => { tubesRecap[t.d] = tubesRecap[t.d] || { d: t.d, n: 0, ml: 0 }; tubesRecap[t.d].n++; tubesRecap[t.d].ml += lTube; });

    /* ───── Vérifications ───── */
    const Ac = Math.PI * D * D / 4, As = np * k * Math.PI * fv * fv / 4e6;
    const AsMin = Ac <= 0.5 ? 0.005 * Ac : Ac <= 1.0 ? 0.0025 : 0.0025 * Ac;
    (As >= AsMin ? oks : warns).push('Section des verticales ' + fr(As * 1e4, 1) + ' cm² ' + (As >= AsMin ? '≥' : '<') + ' minimum NF EN 1536 ' + fr(AsMin * 1e4, 1) + ' cm² (' + fr(100 * As / Ac, 2) + ' % de Ac).');
    const larg = k === 1 ? fv / 1000 : 2 * fv / 1000, lib = 2 * Math.PI * rv / np - larg;
    (lib >= 0.10 ? oks : warns).push('Espacement libre entre ' + (k > 1 ? 'fagots' : 'barres') + ' ' + fr(lib * 100, 1) + ' cm ' + (lib >= 0.10 ? '≥' : '<') + ' 10 cm (NF EN 1536).');
    if (np * k < 6 && D >= 0.6) warns.push('Moins de 6 barres verticales.');
    const nTmin = D <= 0.60 ? 2 : D <= 1.20 ? 3 : 4;
    (T.n >= nTmin ? oks : warns).push(T.n + ' tube(s) d\'auscultation ' + (T.n >= nTmin ? '≥' : '<') + ' ' + nTmin + ' recommandés pour D = ' + fr(D) + ' m (NF P94-160-1).');
    if (c < 0.07 - 1e-6) warns.push('Enrobage < 7 cm : inhabituel pour un pieu foré.');
    oks.push('Recouvrement des verticales ' + RG.recouvrement_long_phi + 'φ = ' + fr(lr) + ' m ; ' + nt + ' tronçon(s)' + (tronB ? ', jonctions décalées de ' + fr(s) + ' m (1,3 l0)' : '') + '.');
    if (alt && nt === 1) oks.push('Barres d\'un seul tenant : pas de recouvrement à alterner.');
    if (k > 1) oks.push('Fagots de ' + k + ' HA' + fv + ' : diamètre équivalent ' + fr(fv * Math.sqrt(k), 0) + ' mm' + (fv * Math.sqrt(k) > 55 ? ' > 55 mm, à éviter' : '') + '.');
    if (fv > 32) warns.push('Diamètre supérieur à HA32.');
    const nGal = Math.ceil(L / 3) * 4;

    const res = { rcOf, tv: V.type === 'DX' ? 'DX' : 'HA', E, D, L, ep, c, R, rc, rv, rm, k, np, fv, nt, lr, s, tronA, tronB, pos, zones, xm, xh, xe, repE, tubes, lTube, reps, repV, repZ, repM, repH, recap, kgTot, Vb, ratio, tubesRecap, errs, warns, oks, nGal, xArase, xPointe, xTop, xBot, Lt };
    res.scenes = errs.length ? [] : [elevation(res), coupe(res), barre(res)];
    res.json = toJSON(res);
    return res;
  }

  /* ───────── Élévation (pieu couché, tête à gauche) ───────── */
  function elevation(r) {
    /* Pieu vertical, tête en haut : x horizontal (0 = axe), y = −s (s : profondeur depuis le dessus de semelle) */
    const th = Math.max(0.20, Math.min(0.50, (r.ep + r.L) / 45));
    const S = Scene('ÉLÉVATION DU PIEU', th), R = r.R, ep = r.ep, sP = r.xPointe, hs = R + Math.max(0.8, R), Y = (s) => -s;
    const RG = r.E.regles;
    // semelle (partielle, coupée par des traits) et pieu
    S.line([[-hs, Y(ep)], [-hs, 0], [hs, 0], [hs, Y(ep)]]).line([[-hs, Y(ep)], [-R, Y(ep)]]).line([[R, Y(ep)], [hs, Y(ep)]]);
    S.text([-hs - th * 0.3, Y(ep / 2) - th * 0.35], 'Semelle', { it: true, a: 'end' });
    S.line([[-R, Y(ep)], [-R, Y(sP)], [R, Y(sP)], [R, Y(ep)]]);
    S.line([[0, 0.6], [0, Y(sP) - 0.6]], 'AXES', 'axis');
    S.line([[R, Y(ep)], [hs + th * 0.5, Y(ep)]], 'COTATION', 'thin').text([hs + th * 0.7, Y(ep) - th * 0.35], 'Arase', { it: true });
    S.text([R + th * 0.6, Y(sP) - th * 0.35], 'Pointe', { it: true });
    // verticales : projection des positions, tronçons avec recouvrements
    const seen = new Map();
    r.pos.forEach((p) => { const x = Math.round(r.rv * Math.cos(p.th) * 1000) / 1000; if (!seen.has(x) || p.grp === 'A') seen.set(x, p); });
    const bars = [...seen.entries()].sort((a, b) => a[0] - b[0]);
    bars.forEach(([x, p]) => {
      const tr = p.grp === 'B' ? r.tronB : r.tronA;
      tr.forEach((t, j) => { const dx = j % 2 ? Math.min(0.025, r.fv / 1000) * Math.sign(x || 1) * -1 : 0; S.line([[x + dx, Y(r.xTop + t.a)], [x + dx, Y(r.xTop + t.a + t.l)]], 'HA' + r.fv, 'bar'); });
    });
    // cerces, cerces de montage
    r.zones.forEach((z) => { const step = z.xs.length > 140 ? 2 : 1; z.xs.forEach((s, i) => { if (i % step === 0) S.line([[-r.rc, Y(s)], [r.rc, Y(s)]], 'HA' + z.phi, 'bar'); }); });
    r.xm.forEach((s) => S.line([[-r.rm, Y(s)], [r.rm, Y(s)]], 'HA' + r.E.cerces_montage.phi, 'barm'));
    // crochets de levage (en saillie sur la génératrice droite)
    r.xh.forEach((s) => { const a = 0.18; S.line([[R - 0.04, Y(s - a)], [R + 0.25, Y(s - a)], [R + 0.25, Y(s + a)], [R - 0.04, Y(s + a)]], 'HA' + r.E.crochets_levage.phi, 'bar'); });
    // tubes d'auscultation
    r.tubes.forEach((t) => S.line([[t.c[0], RG.tube_depassement_m], [t.c[0], Y(sP - RG.tube_pied_m)]], 'TUBES', 'tube'));
    if (r.tubes.length) S.text([r.tubes[0].c[0], RG.tube_depassement_m + th * 0.5], 'Tubes', { a: 'middle', it: true });
    // cotes à gauche : zones de cerces puis longueur L
    const x1 = -hs - th * 1.2, x2 = x1 - th * 3.2;
    r.zones.forEach((z) => {
      const a = z.id === 'semelle' ? 0 : z.a, b = z.id === 'semelle' ? ep : z.b, rp = r.repZ[z.id];
      S.dimV(Y(a), Y(b), x1, fr(b - a));
      const lab = z.id === 'semelle' ? z.xs.length + ' cerces' : z.xs.length + ' HA' + z.phi + ' e=' + fr(z.esp);
      S.text([x1 + th * 0.6, (Y(a) + Y(b)) / 2 - th * 0.3], lab + (rp ? '  (' + rp.rep + ')' : ''), { h: th * 0.8, ly: 'COTATION', a: 'middle', rot: 90 });
    });
    r.zones.forEach((z) => { if (z.id !== 'semelle') { S.line([[-R, Y(z.a)], [x1 - th * 0.3, Y(z.a)]], 'COTATION', 'thin'); } });
    S.dimV(Y(ep), Y(sP), x2, 'L = ' + fr(r.L));
    // cotes à droite : tronçons
    const xa = hs + th * 3.2;
    r.tronA.forEach((t, j) => { const xx = xa + (j % 2) * th * 1.8; S.dimV(Y(r.xTop + t.a), Y(r.xTop + t.a + t.l), xx, fr(t.l) + (r.nt > 1 ? ' (' + t.v.b.rep + ')' : '')); });
    if (r.tronB) {
      const xb = xa + th * 4.6;
      S.text([xb, th * 0.6], 'Alternées', { it: true, h: th * 0.8, a: 'middle' });
      r.tronB.forEach((t, j) => { const xx = xb + (j % 2) * th * 1.8; S.dimV(Y(r.xTop + t.a), Y(r.xTop + t.a + t.l), xx, fr(t.l) + ' (' + t.v.b.rep + ')'); });
    }
    if (r.nt > 1) r.tronA.slice(1).forEach((t) => { const s0 = r.xTop + t.a; S.text([R + th * 0.4, (Y(s0) + Y(s0 + r.lr)) / 2], 'l0=' + fr(r.lr), { h: th * 0.7, ly: 'COTATION', it: true }); });
    // repères (bulles à gauche et à droite du pieu)
    const sv = ep + r.L * 0.42, xv = bars[bars.length - 1][0];
    S.bubble([xv, Y(sv)], [hs + th * 1.2, Y(sv) + 0.6], r.repV[0].rep, (r.np * r.k) + ' HA' + r.fv + (r.k > 1 ? ' (fagots de ' + r.k + ')' : ''));
    const zc = r.zones.find((z) => z.id === 'courante') || r.zones[0];
    if (zc) { const s0 = zc.xs[Math.floor(zc.xs.length * 0.6)]; S.bubble([-r.rc * 0.4, Y(s0)], [-hs + th * 0.2, Y(s0) - 0.8], r.repZ[zc.id].rep, ''); }
    if (r.xm.length > 1) { const s0 = r.xm[Math.min(1, r.xm.length - 1)]; S.bubble([r.rm * 0.4, Y(s0)], [hs + th * 1.2, Y(s0) - 0.5], r.repM.rep, r.repM.nb + ' cerces HA' + r.repM.phi); }
    if (r.repH && r.xh.length) { const s0 = r.xh[r.xh.length - 1]; S.bubble([R + 0.25, Y(s0)], [hs + th * 1.2, Y(s0) - 0.7], r.repH.rep, r.repH.nb + ' crochets HA' + r.repH.phi); }
    // traits de coupe A-A
    const sa = ep + Math.min(r.L * 0.3, 4);
    [[-R - 0.25, -R - 0.6], [R + 0.25, R + 0.6]].forEach(([a, b]) => S.line([[a, Y(sa)], [b, Y(sa)]], 'COUPE'));
    S.text([-R - 0.45, Y(sa) + 0.08], 'A', { bold: true, a: 'middle' }).text([R + 0.45, Y(sa) + 0.08], 'A', { bold: true, a: 'middle' });
    return S;
  }

  /* ───────── Barre verticale seule (détail) ───────── */
  function barre(r) {
    const th = Math.max(0.20, Math.min(0.50, (r.ep + r.L) / 45));
    const S = Scene('BARRE VERTICALE', th), Y = (s) => -s, off = Math.max(0.06, th * 0.35);
    const cols = r.tronB ? [['A', r.tronA, 0], ['B', r.tronB, th * 9]] : [['', r.tronA, 0]];
    cols.forEach(([g, tr, x0]) => {
      tr.forEach((t, j) => {
        const x = x0 + (j % 2 ? off : 0), sa = r.xTop + t.a, sb = sa + t.l;
        S.line([[x, Y(sa)], [x, Y(sb)]], 'HA' + r.fv, 'bar');
        S.dimV(Y(sa), Y(sb), x0 + off + th * 2.2 + (j % 2) * th * 1.8, fr(t.l));
        S.bubble([x, Y(sa + t.l * 0.5)], [x0 - th * 2.2, Y(sa + t.l * 0.5) + th], t.v.b.rep, 'HA' + r.fv, 'L');
        if (j > 0) S.text([x0 + off + th * 0.4, Y(sa + r.lr / 2) - th * 0.3], 'l0=' + fr(r.lr), { h: th * 0.7, ly: 'COTATION', it: true });
      });
      if (g) S.text([x0, th * 1.2], 'Barres ' + g, { a: 'middle', it: true, h: th * 0.85 });
      // niveaux de repère
      [[0, 'Dessus semelle'], [r.ep, 'Arase'], [r.xPointe, 'Pointe']].forEach(([s0, l]) => {
        S.line([[x0 - th * 0.8, Y(s0)], [x0 + off + th * 0.8, Y(s0)]], 'COTATION', 'thin');
        if (!g || g === 'A') S.text([x0 - th * 1.0, Y(s0) - th * 0.35], l, { a: 'end', h: th * 0.75, it: true });
      });
    });
    S.dimV(Y(r.xTop), Y(r.xBot), (r.tronB ? th * 9 : 0) + off + th * 6, 'Lt = ' + fr(r.Lt));
    return S;
  }

  /* ───────── Coupe A-A ───────── */
  function coupe(r) {
    const th = Math.max(0.035, Math.min(0.08, r.D / 22)), S = Scene('COUPE A-A', th), R = r.R;
    S.circ([0, 0], R, 'COUPE', 'fill');
    S.line([[-R - 0.15, 0], [R + 0.15, 0]], 'AXES', 'axis').line([[0, -R - 0.15], [0, R + 0.15]], 'AXES', 'axis');
    const zc = r.zones.find((z) => z.id === 'courante') || r.zones[0];
    const fcz = zc ? zc.phi : 12;
    S.circ([0, 0], R - r.c - fcz / 2000, 'HA' + fcz, 'bar');
    S.circ([0, 0], r.rm, 'HA' + r.E.cerces_montage.phi, 'barm');
    const fv = r.fv / 1000, dots = [];
    r.pos.forEach((p) => {
      const tx = -Math.sin(p.th), ty = Math.cos(p.th), cx = r.rv * Math.cos(p.th), cy = r.rv * Math.sin(p.th);
      let pts = [[cx, cy]];
      if (r.k === 2) pts = [[cx + tx * fv / 2, cy + ty * fv / 2], [cx - tx * fv / 2, cy - ty * fv / 2]];
      if (r.k === 3) { const ix = -Math.cos(p.th) * fv * 0.866, iy = -Math.sin(p.th) * fv * 0.866; pts = [[cx + tx * fv / 2, cy + ty * fv / 2], [cx - tx * fv / 2, cy - ty * fv / 2], [cx + ix, cy + iy]]; }
      pts.forEach((q) => { S.circ(q, fv / 2, 'HA' + r.fv, p.grp === 'B' ? 'dotB' : 'dot'); dots.push(q); });
    });
    r.tubes.forEach((t) => { S.circ(t.c, t.d / 2000, 'TUBES', 'tubeS'); const dd = Math.hypot(t.c[0], t.c[1]) || 1, f = (dd - t.d / 2000 - th * 1.5) / dd; S.text([t.c[0] * f, t.c[1] * f - th * 0.35], t.id + ' Ø' + t.d, { a: 'middle', h: th * 0.8, ly: 'TUBES' }); });
    S.dimH(-R, R, -R - th * 2.4, 'D = ' + fr(r.D), 0);
    const pv = dots[Math.floor(dots.length * 0.12)] || [0, R];
    S.bubble(pv, [R + th * 2.5, R * 0.95], r.repV[0].rep, (r.np * r.k) + ' HA' + r.fv);
    const ang = -Math.PI / 4, rcz = R - r.c - fcz / 2000;
    if (zc) S.bubble([rcz * Math.cos(ang), rcz * Math.sin(ang)], [R + th * 2.5, -R * 0.75], r.repZ[zc.id].rep, 'Cerces HA' + fcz);
    S.bubble([r.rm * Math.cos(Math.PI * 1.25), r.rm * Math.sin(Math.PI * 1.25)], [-R - th * 2.5, -R * 0.8], r.repM.rep, 'HA' + r.repM.phi + ' montage', 'L');
    S.text([0, R + th * 1.2], 'Enrobage ' + fr(r.c * 100, 1) + ' cm', { a: 'middle', h: th * 0.8, it: true });
    return S;
  }

  /* ───────── Rendu SVG ───────── */
  const COL = { COUPE: '#14171f', COTATION: '#1d4ed8', REPERAGE: '#c81e1e', TEXTE: '#14171f', AXES: '#b3261e', TUBES: '#2f6f8f' };
  const colBar = (ly) => ly.startsWith('HA') ? '#c0262d' : (COL[ly] || '#14171f');
  function bbox(S) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const ex = (x, y) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); };
    S.it.forEach((e) => {
      if (e.t === 'line') e.pts.forEach((p) => ex(p[0], p[1]));
      else if (e.t === 'circ') { ex(e.c[0] - e.r, e.c[1] - e.r); ex(e.c[0] + e.r, e.c[1] + e.r); }
      else { const w = e.s.length * e.h * 0.6; const x = e.a === 'middle' ? e.p[0] - w / 2 : e.a === 'end' ? e.p[0] - w : e.p[0]; if (e.rot) { ex(e.p[0] - e.h, e.p[1] - w / 2); ex(e.p[0], e.p[1] + w / 2); } else { ex(x, e.p[1]); ex(x + w, e.p[1] + e.h); } }
    });
    return [x0, y0, x1, y1];
  }
  function svg(S, opt) {
    opt = opt || {};
    const [x0, y0, x1, y1] = bbox(S), m = S.th * 2, W = x1 - x0 + 2 * m, Hh = y1 - y0 + 2 * m;
    const X = (x) => +(x - x0 + m).toFixed(4), Y = (y) => +(y1 - y + m).toFixed(4);
    const sw = { bar: 2.1, barm: 1.6, thin: 0.7, axis: 0.7, tube: 1, tubeS: 1.1, dot: 1, dotB: 1, fill: 1.4 };
    let o = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(3)} ${Hh.toFixed(3)}" ${opt.attrs || ''} style="background:#fff">`;
    o += `<defs><pattern id="hb${opt.id || ''}" patternUnits="userSpaceOnUse" width="${S.th * 0.9}" height="${S.th * 0.9}" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="${S.th * 0.9}" stroke="#b8bcc6" stroke-width="${S.th * 0.04}"/></pattern></defs>`;
    S.it.forEach((e) => {
      const st = e.st || '', w = sw[st] || 1.2, col = e.t === 'text' ? (e.ly.startsWith('HA') ? '#c0262d' : (COL[e.ly] || '#14171f')) : colBar(e.ly);
      const dash = st === 'axis' ? ' stroke-dasharray="12 3 2 3"' : st === 'tube' ? ' stroke-dasharray="6 3"' : st === 'barm' ? ' stroke-dasharray="5 2"' : '';
      const ve = ' vector-effect="non-scaling-stroke"';
      if (e.t === 'line') o += `<polyline points="${e.pts.map((p) => X(p[0]) + ',' + Y(p[1])).join(' ')}" fill="none" stroke="${col}" stroke-width="${w}"${dash}${ve} stroke-linejoin="round"/>`;
      else if (e.t === 'circ') {
        if (st === 'fill') o += `<circle cx="${X(e.c[0])}" cy="${Y(e.c[1])}" r="${e.r}" fill="url(#hb${opt.id || ''})" stroke="${col}" stroke-width="${w}"${ve}/>`;
        else if (st === 'dot' || st === 'dotB') o += `<circle cx="${X(e.c[0])}" cy="${Y(e.c[1])}" r="${e.r}" fill="${st === 'dotB' ? '#7a1018' : '#c0262d'}"/>`;
        else if (st === 'tubeS') o += `<circle cx="${X(e.c[0])}" cy="${Y(e.c[1])}" r="${e.r}" fill="#fff" stroke="${col}" stroke-width="${w}"${ve}/>`;
        else o += `<circle cx="${X(e.c[0])}" cy="${Y(e.c[1])}" r="${e.r}" fill="${e.ly === 'REPERAGE' ? '#fff' : 'none'}" stroke="${col}" stroke-width="${w}"${dash}${ve}/>`;
      } else {
        const tr = e.rot ? ` transform="rotate(${-e.rot} ${X(e.p[0])} ${Y(e.p[1])})"` : '';
        o += `<text x="${X(e.p[0])}" y="${Y(e.p[1])}" font-size="${e.h.toFixed(4)}" text-anchor="${e.a || 'start'}" fill="${col}" font-family="Arial,sans-serif"${e.bold ? ' font-weight="700"' : ''}${e.it ? ' font-style="italic"' : ''}${tr}>${esc(e.s)}</text>`;
      }
    });
    if (opt.title !== false) o += '';
    return o + '</svg>';
  }
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  /* Croquis de façonnage pour la nomenclature */
  function forme(b) {
    if (b.forme === 'cerce') return `<svg width="58" height="30" viewBox="0 0 58 30"><ellipse cx="29" cy="15" rx="24" ry="11" fill="none" stroke="#c0262d" stroke-width="1.8"/><line x1="40" y1="5" x2="50" y2="9" stroke="#c0262d" stroke-width="1.8"/></svg>`;
    if (b.forme === 'crochet') return `<svg width="58" height="30" viewBox="0 0 58 30"><path d="M10 26V8Q10 4 14 4H44Q48 4 48 8V26" fill="none" stroke="#c0262d" stroke-width="1.8"/></svg>`;
    return `<svg width="70" height="30" viewBox="0 0 70 30"><line x1="4" y1="15" x2="66" y2="15" stroke="#c0262d" stroke-width="1.8"/><text x="35" y="11" font-size="9" text-anchor="middle" fill="#14171f" font-family="Arial">${fr(b.lu)}</text></svg>`;
  }

  /* ───────── Export JSON (contrat KLE-PIEU) ───────── */
  function toJSON(r) {
    return {
      meta: { schema: SCHEMA, element: 'pieu foré béton armé', unites: { longueurs: 'm', diametres_barres: 'mm', espacements_cerces: 'cm' } },
      entrees: r.E,
      calcul: r.errs.length ? null : {
        longueur_cage: r2(r.Lt), recouvrement_vertical_m: r2(r.lr), decalage_alterne_m: r.tronB ? r2(r.s) : 0,
        troncons_A: r.tronA.map((t) => r2(t.l)), troncons_B: r.tronB ? r.tronB.map((t) => r2(t.l)) : null,
        zones_cerces: r.zones.map((z) => ({ zone: z.id, phi: z.phi, esp_cm: z.esp ? Math.round(z.esp * 100) : null, nombre: z.xs.length })),
        cerces_montage: { nombre: r.xm.length, diametre_moyen_m: r2(2 * r.rm) },
        tubes: r.tubes.map((t) => ({ id: t.id, diametre_mm: t.d, longueur_m: r2(r.lTube) })),
        galets: { nombre: r.nGal, regle: '4 par niveau, un niveau tous les 3 m' },
        nomenclature: r.reps.map((b) => ({ rep: b.rep, designation: b.des, type: b.ty, phi: b.phi, forme: b.forme, nombre: b.nb, longueur_m: b.lu, poids_kg: Math.round(b.kg * 10) / 10 })),
        recap: Object.values(r.recap).sort((a, b) => a.ty.localeCompare(b.ty) || a.phi - b.phi).map((x) => ({ type: x.ty, phi: x.phi, ml: Math.round(x.ml * 10) / 10, kg: Math.round(x.kg * 10) / 10 })),
        poids_total_kg: Math.round(r.kgTot * 10) / 10, volume_beton_m3: Math.round(r.Vb * 100) / 100, ratio_kg_m3: Math.round(r.ratio),
        verifications: { avertissements: r.warns, conformes: r.oks },
      },
    };
  }

  /* ───────── Export DXF R12 (calques ADFER par diamètre) ───────── */
  const ACI = { 6: 1, 8: 2, 10: 3, 12: 4, 14: 5, 16: 6, 20: 7, 25: 8, 32: 9, 40: 10 };
  // couleurs AutoCAD sans jaune (2) : 6→1 rouge, 8→3 vert, … ; jaune remplacé
  const ACI_OK = { 6: 1, 8: 3, 10: 4, 12: 5, 14: 6, 16: 30, 20: 140, 25: 1, 32: 210, 40: 230 };
  function dxf(r) {
    const L = [], p = (c, v) => { L.push(String(c)); L.push(String(v)); };
    const lay = (ly) => ly.startsWith('HA') ? 'ADFER-ACIERS__' + ly : ({ COUPE: '1-COUPE', COTATION: '1-COTATION', REPERAGE: 'ADFER-REPERAGE', TEXTE: '1-TEXTE', AXES: '1-AXES', TUBES: '1-TUBES', NOMENC: 'ADFER-NOMENC' }[ly] || '1-TEXTE');
    const layers = [['1-COUPE', 7], ['1-COTATION', 1], ['ADFER-REPERAGE', 7], ['1-TEXTE', 7], ['1-AXES', 1], ['1-TUBES', 4], ['ADFER-NOMENC', 7]].concat(DIAMS.map((d) => ['ADFER-ACIERS__HA' + d, ACI_OK[d]]));
    p(0, 'SECTION'); p(2, 'HEADER'); p(9, '$ACADVER'); p(1, 'AC1009'); p(9, '$INSUNITS'); p(70, 6); p(0, 'ENDSEC');
    p(0, 'SECTION'); p(2, 'TABLES'); p(0, 'TABLE'); p(2, 'LAYER'); p(70, layers.length);
    layers.forEach(([n, c]) => { p(0, 'LAYER'); p(2, n); p(70, 0); p(62, c); p(6, 'CONTINUOUS'); });
    p(0, 'ENDTAB'); p(0, 'ENDSEC');
    p(0, 'SECTION'); p(2, 'ENTITIES');
    const ent = (S, ox, oy, sc) => S.it.forEach((e) => {
      const ly = lay(e.ly), X = (x) => (ox + x * sc).toFixed(4), Y = (y) => (oy + y * sc).toFixed(4);
      if (e.t === 'line') for (let i = 0; i < e.pts.length - 1; i++) { p(0, 'LINE'); p(8, ly); p(10, X(e.pts[i][0])); p(20, Y(e.pts[i][1])); p(11, X(e.pts[i + 1][0])); p(21, Y(e.pts[i + 1][1])); }
      else if (e.t === 'circ') { p(0, 'CIRCLE'); p(8, ly); p(10, X(e.c[0])); p(20, Y(e.c[1])); p(40, (e.r * sc).toFixed(5)); }
      else { const h = e.h * sc; p(0, 'TEXT'); p(8, ly); p(10, X(e.p[0])); p(20, Y(e.p[1])); p(40, h.toFixed(4)); p(1, uni(e.s)); if (e.rot) p(50, e.rot); const al = e.a === 'middle' ? 1 : e.a === 'end' ? 2 : 0; if (al) { p(72, al); p(11, X(e.p[0])); p(21, Y(e.p[1])); } }
    });
    const [ex0, ey0, ex1, ey1] = bbox(r.scenes[0]);
    ent(r.scenes[0], 0, 0, 1);
    const [bx0, , bx1] = bbox(r.scenes[2]), oxB = ex1 + 2 - bx0;   // barre verticale seule, à droite de l'élévation
    ent(r.scenes[2], oxB, 0, 1);
    const [cx0, cy0, cx1, cy1] = bbox(r.scenes[1]), sc = 2.5;   // coupe A-A agrandie ×2,5, à droite
    const oxC = oxB + bx1 + 2 - cx0 * sc, oyC = ey1 - 1 - cy1 * sc;
    ent(r.scenes[1], oxC, oyC, sc);
    // titres
    const T = (x, y, s, h) => { p(0, 'TEXT'); p(8, '1-TEXTE'); p(10, x.toFixed(3)); p(20, y.toFixed(3)); p(40, h); p(1, uni(s)); };
    T(ex0, ey1 + 0.8, 'ELEVATION DU PIEU', 0.35); T(oxB + bx0, ey1 + 0.8, 'BARRE VERTICALE', 0.35); T(oxC + cx0 * sc, oyC + cy1 * sc + 0.5, 'COUPE A-A', 0.35);
    // nomenclature
    let y = 0, x0 = oxC + cx1 * sc + 3;
    const h = 0.18, col = [0, 0.8, 5.6, 6.6, 7.6, 8.9, 10.4, 11.9];
    T(x0, oyC + cy1 * sc + 0.5, 'NOMENCLATURE DES ACIERS', 0.3);
    y = oyC + cy1 * sc - 0.1;
    const row = (cells) => { cells.forEach((s, i) => T(x0 + col[i], y, s, h)); y -= h * 2; };
    row(['REP', 'DESIGNATION', 'HA', 'NB', 'L (m)', 'L tot (m)', 'POIDS (kg)']);
    r.reps.forEach((b) => row([String(b.rep), b.des, String(b.phi), String(b.nb), fr(b.lu), fr(b.nb * b.lu), fr(b.kg, 1)]));
    y -= h;
    row(['', 'RECAPITULATIF', 'HA', '', '', 'ml', 'kg']);
    Object.values(r.recap).sort((a, b) => a.phi - b.phi).forEach((x) => row(['', '', x.ty + x.phi, '', '', fr(x.ml, 1), fr(x.kg, 1)]));
    row(['', 'TOTAL', '', '', '', '', fr(r.kgTot, 1)]);
    row(['', 'Volume beton ' + fr(r.Vb) + ' m3 - ratio ' + Math.round(r.ratio) + ' kg/m3', '', '', '', '', '']);
    y -= h;
    row(['', 'TUBES D\'AUSCULTATION', 'Ø mm', 'NB', 'L (m)', 'ml', '']);
    Object.values(r.tubesRecap).forEach((t) => row(['', 'Tubes acier', String(t.d), String(t.n), fr(r.lTube), fr(t.ml, 1), '']));
    p(0, 'ENDSEC'); p(0, 'EOF');
    return L.join('\r\n');
  }
  const uni = (s) => String(s).replace(/[^\x20-\x7e]/g, (ch) => '\\U+' + ch.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0'));

  const API = { SCHEMA, DEFAUT, normalise, calc, svg, forme, dxf, fr, kgm, DIAMS };
  if (typeof module === 'object' && module.exports) module.exports = API; else root.PIEUX = API;
})(typeof self !== 'undefined' ? self : this);
