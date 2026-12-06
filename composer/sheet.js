/* BridgeAI Studios — Bridge Composer : PLAN D'ENSEMBLE (feuille A0 paysage, 1189 × 841 mm, cartouche A4)
 * La feuille est l'interface : chaque vue est dessinée à une échelle normalisée (la plus grande qui tient dans son cadre)
 * et porte un repère (data-tag) qui ouvre l'éditeur correspondant.
 *   Élévation (coupe longitudinale, guitare, sondages) · Vue en plan · Coupe courante du tablier ·
 *   Coupe du tablier sur pile · Coupe du tablier sur culée · NOTA · Cartouche A4 (dessiné, ou image importée).
 * Rendu : scènes de draw.js en mètres → toSVG à l'échelle fixe K px/mm, imbriquées dans la feuille en mm. */
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const C = isNode ? Object.assign({}, require('./calc.js'), require('./draw.js'), require('./cadre.js')) : root.COMP;
  const api = factory(C);
  if (isNode) module.exports = api;
  else root.COMP = Object.assign(root.COMP || {}, api);
})(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';
  const fr = C.fr, esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  /* Formats de papier (mm, paysage). Les planches s'impriment à leur format (A0 en A0…), et les hauteurs d'écriture suivent la
     NF EN ISO 3098-0 : [cotes et notes, titres, en-têtes] en hauteur de majuscules ; corps de police = hauteur / 0,716 (Arial). */
  const FORMATS = { A0: [1189, 841], A1: [841, 594], A2: [594, 420] };
  const ISO3098 = { A0: [3.5, 5, 7], A1: [2.5, 3.5, 5], A2: [2.5, 3.5, 5] };
  const K = 4;                                             // K px de dessin par mm de papier
  let SW = 1189, SH = 841, FMT = 'A0', TXC = null;
  const FX0 = 20, FY0 = 10; let FX1 = SW - 10, FY1 = SH - 10; // cadre (marge de reliure à gauche)
  function setFmt(f) {
    FMT = FORMATS[f] ? f : 'A0'; [SW, SH] = FORMATS[FMT]; FX1 = SW - 10; FY1 = SH - 10;
    const [N, T_, H] = ISO3098[FMT]; TXC = { N, T: T_, H, n: N / 0.716, t: T_ / 0.716, h: H / 0.716 };
  }
  setFmt('A0');
  const GAP = 4;
  const ECH = {
    // élévation et vue en plan : la plus grande échelle qui tient, plafonnée à 1/50
    long: [50, 60, 75, 80, 100, 120, 125, 150, 175, 200, 250, 300, 400, 500, 600, 750, 1000, 1250, 1500, 2000, 2500, 5000],
    sec: [20, 25, 30, 40, 50],   // coupes transversales : jamais en dessous de 1/50
  };

  /* cadres (mm) selon l'orientation du cartouche A4 */
  function layout(orient) {
    const cw = orient === 'h' ? 297 : 210, chh = orient === 'h' ? 210 : 297;
    const xr = FX1 - cw, cart = [xr, FY1 - chh, cw, chh];
    const mw = xr - GAP - FX0;                              // largeur de la zone principale
    const yS = FY0 + 0.68 * (FY1 - FY0);                    // bas des vues longitudinales
    const long = [FX0, FY0, mw, 0.43 * (FY1 - FY0)];
    const plan = [FX0, long[1] + long[3] + GAP, mw, yS - (long[1] + long[3] + GAP)];
    const hs = FY1 - yS - GAP, ws = (mw - GAP) / 2;
    return {
      long, plan,
      secT: [FX0, yS + GAP, ws, hs],
      secP: [FX0 + ws + GAP, yS + GAP, ws, hs],
      secC: [xr, FY0, cw, 0],                               // hauteur fixée selon le NOTA
      cart,
    };
  }

  /* dessine une scène à la plus grande échelle normalisée qui tient dans le cadre */
  /* mise en page libre : déplacement (dx, dy en mm) et échelle imposée par l'utilisateur, vue par vue */
  /* rotation d'une vue autour de son centre (angle en degrés, sens trigonométrique à l'écran) */
  /* le titre de la vue reste horizontal : il est ramené au-dessus de l'emprise de la vue tournée, centré, et contre-tourné */
  function rot(svg, r, x, y, w, h, vb) {
    if (!r) return svg;
    const cx = x + w / 2, cy = y + h / 2, a = r * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
    const Hr = Math.abs(w * sa) + Math.abs(h * ca), k = w / vb[2];   // hauteur de l'emprise tournée ; mm de planche par unité de la vue
    let i = 0;
    svg = svg.replace(/<g class="vtitle" data-a="([-\d.]+) ([-\d.]+)">/g, (m, ax, ay) => {
      const dx = 0, dy = -(Hr / 2 + 16 + 16 * i++);                               // point voulu sur la planche, au-dessus de la vue (comme les vues non tournées)
      const px = cx + dx * ca - dy * sa, py = cy + dx * sa + dy * ca;          // même point avant la rotation de la vue
      const ux = vb[0] + (px - x) / k, uy = vb[1] + (py - y) / k;              // dans le repère de la vue
      return `<g class="vtitle" transform="rotate(${r} ${ux.toFixed(2)} ${uy.toFixed(2)}) translate(${(ux - ax).toFixed(2)} ${(uy - ay).toFixed(2)})">`;
    });
    return `<g class="vrot" transform="rotate(${-r} ${cx.toFixed(2)} ${cy.toFixed(2)})">${svg}</g>`;
  }
  const retitle = (sc, e) => (sc && sc.P ? Object.assign({}, sc, { P: sc.P.map((q) => (q.k === 'title' && q.sub ? Object.assign({}, q, { sub: q.sub.replace(/1\/\d+/, '1/' + e) }) : q)) }) : sc);
  /* quart de tour d'une scène (sens horaire à l'écran) : l'axe vertical passe à l'horizontale ; textes gardés lisibles, titre replacé au-dessus */
  function quarter(sc) {
    if (!sc) return sc;
    const R_ = (q) => [q[1], -q[0]];
    const P = sc.P.map((q) => {
      q = Object.assign({}, q);
      if (q.k === 'poly') q.pts = q.pts.map(R_);
      else if (q.k === 'dim') { q.a = R_(q.a); q.b = R_(q.b); if (q.dir === 'h') q.dir = 'v'; else { q.dir = 'h'; q.off = -q.off; } }
      else if (q.k === 'brk') { q.a = R_(q.a); q.b = R_(q.b); }
      else if (q.k === 'circ' || q.k === 'line') { if (q.c) q.c = R_(q.c); if (q.a) q.a = R_(q.a); if (q.b) q.b = R_(q.b); }
      else if (q.k === 'text') {
        q.p = R_(q.p); let r = (q.rot || 0) + 90;
        if (r > 90) { r -= 180; q.anchor = q.anchor === 'start' ? 'end' : q.anchor === 'end' ? 'start' : q.anchor; }
        q.rot = r || undefined;
      } else if (q.k === 'title') q.p = R_(q.p);
      return q;
    });
    let x0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    P.forEach((q) => { if (q.k === 'poly') q.pts.forEach((v) => { x0 = Math.min(x0, v[0]); x1 = Math.max(x1, v[0]); y1 = Math.max(y1, v[1]); }); });
    const off = 14 * (sc.ech || 100) / 1000;
    P.forEach((q) => { if (q.k === 'title') q.p = [(x0 + x1) / 2, y1 + off]; });
    return Object.assign({}, sc, { P });
  }
  function place(make, box, scales, id, opt, tag) {
    const [bx, by, bw, bh] = box;
    const ov = (opt && opt.mise && opt.mise[id]) || {};
    if (ov.e) scales = [ov.e];
    let best = null;
    for (const e of scales) {
      const sc = ov.e ? retitle(make(e), e) : make(e);
      const svg = C.toSVG(sc, { scale: K * 1000 / e, kp: K, pad: 2 * K, id, dims: opt.dims !== false, txt: TXC, tgap: opt.tgap });
      const vb = svg.match(/viewBox="([^"]+)"/)[1].split(/\s+/).map(Number);
      best = { svg, vb, e };
      if (vb[2] / K <= bw - 2 && vb[3] / K <= bh - 2) break;
    }
    const wmm = best.vb[2] / K, hmm = best.vb[3] / K, fit = ov.e || (wmm <= bw && hmm <= bh);
    const w = fit ? wmm : bw, h = fit ? hmm : bh;
    const x = bx + (bw - w) / 2 + (ov.dx || 0), y = by + (bh - h) / 2 + (ov.dy || 0);
    const svg = best.svg.replace(/^<svg[^>]*>/, `<svg x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" viewBox="${best.vb.join(' ')}" preserveAspectRatio="xMidYMid meet" overflow="visible" class="zone" data-tag="${tag}" data-vid="${id}" data-ech="${best.e}"><rect x="${best.vb[0]}" y="${best.vb[1]}" width="${best.vb[2]}" height="${best.vb[3]}" style="fill:transparent;stroke:none"/>`);
    if (REC) REC.push({ id, e: best.e, fit, user: !!ov.e });
    return { svg: rot(svg, ov.r, x, y, w, h, best.vb), ech: best.e };
  }

  /* élévation et vue en plan : même échelle, abscisses alignées (axe de C0 sur la même verticale) */
  function placePair(mk1, box1, mk2, box2, scales, opt, ids) {
    const [[V1, G1], [V2, G2]] = ids || [['zl', 'travees'], ['zp', 'trace']];
    const mise = (opt && opt.mise) || {}, eo = (mise[V1] && mise[V1].e) || (mise[V2] && mise[V2].e);
    if (eo) { scales = [eo]; const m1 = mk1, m2 = mk2; mk1 = (e) => retitle(m1(e), e); mk2 = (e) => retitle(m2(e), e); }
    const bx = box1[0], bw = Math.min(box1[2], box2[2]), Y0 = box1[1], Htot = box2[1] + box2[3] - box1[1];
    let r = null;
    for (const e of scales) {
      const R2 = [[mk1(e), box1, V1, G1], [mk2(e), box2, V2, G2]].map(([sc, box, id, tag]) => {
        const svg = C.toSVG(sc, { scale: K * 1000 / e, kp: K, pad: 2 * K, id, dims: opt.dims !== false, txt: TXC, tgap: opt.tgap });
        const vb = svg.match(/viewBox="([^"]+)"/)[1].split(/\s+/).map(Number), ox = +(svg.match(/data-ox="([^"]+)"/) || [0, 0])[1];
        return { svg, vb, off: (ox - vb[0]) / K, w: vb[2] / K, h: vb[3] / K, box, tag, vid: id };
      });
      const A = Math.max(R2[0].off, R2[1].off), U = Math.max(...R2.map((q) => A - q.off + q.w));
      r = { R2, A, U, e };
      // les deux vues se partagent la hauteur disponible selon leurs besoins
      if (U <= bw - 2 && R2[0].h + R2[1].h + GAP <= Htot - 2) break;
    }
    const k = eo ? 1 : Math.min(1, r.U > bw ? bw / r.U : 1, (Htot - GAP) / (r.R2[0].h + r.R2[1].h)), X0 = bx + (bw - r.U * k) / 2;
    const slack = Math.max(0, Htot - GAP - (r.R2[0].h + r.R2[1].h) * k) / 3;
    let yc = Y0 + slack;
    const out = r.R2.map((q) => {
      const vid = q.vid, o = mise[vid] || {};
      const w = q.w * k, h = q.h * k, x = X0 + (r.A - q.off) * k + (o.dx || 0), y = yc + (o.dy || 0); yc += h + GAP + slack;
      return rot(q.svg.replace(/^<svg[^>]*>/, `<svg x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" viewBox="${q.vb.join(' ')}" preserveAspectRatio="xMidYMid meet" overflow="visible" class="zone" data-tag="${q.tag}" data-vid="${vid}" data-ech="${r.e}"><rect x="${q.vb[0]}" y="${q.vb[1]}" width="${q.vb[2]}" height="${q.vb[3]}" style="fill:transparent;stroke:none"/>`), o.r, x, y, w, h, q.vb);
    }).join('');
    if (REC) [V1, V2].forEach((id) => REC.push({ id, e: r.e, fit: k >= 0.999, user: !!eo }));
    return { svg: out, ech: r.e };
  }
  /* Format automatique : le plus petit format où chaque vue garde une échelle lisible (≤ 1/100 pour les élévations et vues en plan,
     ≤ 1/50 pour les coupes et détails, ou l'échelle qu'elle aurait en A0 si celle-ci est déjà plus petite), sans réduction forcée
     et sans planche supplémentaire. opt.format : 'A0' | 'A1' | 'A2' impose le format. */
  let REC = null;
  const LONGV = /^(zl|zp|kl|kv|ke|cv|cl|cp|cs|ce|zt|cb|eR|eV)$/;
  function withFmt(opt, draw, count) {
    const f = opt && FORMATS[opt.format] ? opt.format : null;
    if (f) { setFmt(f); return draw(); }
    const run = (g) => { setFmt(g); REC = []; const out = draw(), rec = REC; REC = null; return { out, rec, n: count ? count() : 1 }; };
    const ref = run('A0'), eA0 = {}; ref.rec.forEach((q) => { eA0[q.id] = Math.max(eA0[q.id] || 0, q.e); });
    for (const g of ['A2', 'A1']) {
      const t = run(g);
      const ok = t.n <= ref.n && t.rec.every((q) => q.user || (q.fit && q.e <= Math.max(eA0[q.id] || 0, LONGV.test(q.id) ? 100 : /^(ap\d|dj|db)$/.test(q.id) ? 10 : /^(t[LTIS]|r[IEACR]|h[AVRP]|jc)$/.test(q.id) ? 25 : 50)));
      if (ok) return t.out;
    }
    setFmt('A0'); return ref.out;
  }
  /* format retenu pour un projet (même règle), pour l'afficher ou l'enregistrer */
  function sheetFormat(M, opt, which) {
    const o = Object.assign({}, opt || {});
    if (FORMATS[o.format]) return o.format;
    if (which === 'cadre') cadreSVG(M, o); else if (which && which !== 'plan') coffrageSVG(M, which, o); else sheetSVG(M, o);
    return FMT;
  }

  const trvTxt = (tr) => { const o = []; tr.forEach((L) => { const l = o[o.length - 1]; if (l && Math.abs(l[1] - L) < 1e-9) l[0]++; else o.push([1, L]); }); return o.map(([k, L]) => (k > 1 ? k + ' × ' : '') + fr(L, 2)).join(' + '); };
  const T = (x, y, s, o) => {
    o = o || {};
    let fs = o.keep ? (o.fs || 3) : Math.max(o.fs || 3, TXC.n);   // NF EN ISO 3098-0 : hauteur minimale du format
    { const mw = o.maxw || (o.a === 'middle' && o.fs >= 5 ? 196 : 0); const kw = String(s) === String(s).toUpperCase() ? 0.68 : 0.56; if (mw && String(s).length * fs * kw > mw) fs = Math.max(TXC.n, mw / (String(s).length * kw)); }   // texte de cartouche : réduit pour tenir dans le cadre
    return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${+fs.toFixed(2)}"${o.a ? ` text-anchor="${o.a}"` : ''}${o.b ? ' font-weight="700"' : ''}${o.i ? ' font-style="italic"' : ''}${o.c ? ` fill="${o.c}"` : ''}${o.ls ? ` letter-spacing="${o.ls}"` : ''}${o.tag ? ` data-tag="${o.tag}"` : ''}>${esc(s)}</text>`;
  };
  const R = (x, y, w, h, st) => `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" style="${st || 'fill:none;stroke:#1e1e1e;stroke-width:.35'}"/>`;
  const L = (x1, y1, x2, y2, w) => `<path d="M${x1.toFixed(2)} ${y1.toFixed(2)}L${x2.toFixed(2)} ${y2.toFixed(2)}" style="stroke:#1e1e1e;stroke-width:${w || 0.3}"/>`;
  const fit = (s, w, fs) => { s = String(s || ''); const n = Math.floor(w / (fs * 0.52)); return s.length > n ? s.slice(0, Math.max(1, n - 1)) + '…' : s; };
  function wrap(str, w, fs) {
    const n = Math.max(8, Math.floor(w / (fs * 0.5))), out = [];
    String(str).split(/\s+/).forEach((wd) => { const l = out.length ? out[out.length - 1] + ' ' + wd : wd; if (out.length && l.length <= n) out[out.length - 1] = l; else out.push(wd); });
    return out;
  }

  /* NOTA : points saisis par l'utilisateur, numérotés */
  function notaBlock(txt, x, w, fs) {
    const pts = String(txt || '').split(/\n/).map((l) => l.trim()).filter(Boolean);
    if (!pts.length) return null;
    const lines = [];
    pts.forEach((p, i) => wrap(p.replace(/^\d+[.)-]\s*/, ''), w - 16, fs).forEach((l, k) => lines.push([k ? '' : (i + 1) + '.', l])));
    const lh = fs * 1.45, h = 14 + lines.length * lh + 4;
    return { h, draw: (y) => {
      let s = `<g data-tag="nota">` + R(x, y, w, h, 'fill:#fff;stroke:none') + T(x + 5, y + 8, 'NOTA', { fs: 4.5, b: true, ls: '.06em' }) + `<path d="M${x + 5} ${y + 9.4}h${(4.5 * 2.6).toFixed(1)}" style="stroke:#14171f;stroke-width:.4"/>`;
      lines.forEach(([n, l], k) => { const yy = y + 15.5 + k * lh; if (n) s += T(x + 5, yy, n, { fs }); s += T(x + 11, yy, l, { fs }); });
      return s + '</g>';
    } };
  }

  /* cartouche A4 dessiné d'après les champs du projet */
  /* cartouche A4 laissé vierge (à compléter par le bureau d'études) : seul le titre du plan au milieu */
  function cartouche(M, box) {
    const [x, y, w, h] = box;
    return `<g data-tag="projet">` + R(x, y, w, h, 'fill:#fff;stroke:#1e1e1e;stroke-width:.7')
      + T(x + w / 2, y + h / 2 + 4, 'PLAN D’ENSEMBLE', { fs: 11, a: 'middle', b: true, ls: '.04em' }) + '</g>';
  }

  function reserveA4(box, img) {
    const [x, y, w, h] = box;
    return `<g data-tag="projet">` + R(x, y, w, h, 'fill:#fff;stroke:#1e1e1e;stroke-width:.7') + `<image x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet" href="${img}"/></g>`;
  }
  /* format de papier retenu, en bas à droite du cartouche */
  const fmtTag = (box) => { const [x, y, w, h] = box; return `<g data-tag="format">` + R(x + w - 34, y + h - 11, 34, 11, 'fill:#fff;stroke:#1e1e1e;stroke-width:.35') + T(x + w - 17, y + h - 3.2, 'FORMAT ' + FMT, { fs: TXC.n, a: 'middle', b: true }) + '</g>'; };
  const okImg = (img) => img && /^data:image\/(svg\+xml|png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/.test(img);

  /* cartouche A4 vertical, vierge : titre du plan et numéro de planche au milieu */
  function cartoucheA4(box, k, n) {
    const [x, y, w, h] = box;
    return `<g data-tag="projet">` + R(x, y, w, h, 'fill:#fff;stroke:#1e1e1e;stroke-width:.7')
      + T(x + w / 2, y + h / 2, 'PLAN D’ENSEMBLE', { fs: 11, a: 'middle', ls: '.04em' })
      + (n > 1 ? T(x + w / 2, y + h / 2 + 12, 'PLANCHE ' + k + ' / ' + n, { fs: 7, a: 'middle', ls: '.06em' }) : '') + '</g>';
  }

  /* PLAN D'ENSEMBLE — disposition des plans KLE (PRO2334), cartouche A4 vertical en bas à droite, NOTA au-dessus :
   *   planche 1 : coupe longitudinale en tête ; coupes types du tablier en travée et sur piles (1/50) ; coupes types des poutres (1/20) ;
   *               coupes types sur culées à droite si la place le permet ;
   *   planche 2 (si besoin) : coupes types du tablier sur les culées. */
  function plan(M, opt) {
    opt = opt || {};
    const S = M.S;
    const piles = M.supports.filter((x) => x.kind === 'pile'), cul = M.supports.filter((x) => x.kind === 'culee');
    const pid = piles.length ? piles.map((p) => [p, piles.filter((q) => Math.abs(q.H - p.H) < 0.01).length]).sort((a, b) => b[1] - a[1] || b[0].H - a[0].H)[0][0].id : null;
    const size = (mk, id, e) => { const sc = mk(e); if (!sc) return [0, 0]; const svg = C.toSVG(sc, { scale: K * 1000 / e, kp: K, pad: 2 * K, id, dims: opt.dims !== false, txt: TXC, tgap: opt.tgap }); const vb = svg.match(/viewBox="([^"]+)"/)[1].split(/\s+/).map(Number); return [vb[2] / K, vb[3] / K]; };
    const c0 = cul[0], c1 = cul[cul.length - 1];
    const ttl = (sp) => sp ? 'COUPE TYPE DU TABLIER SUR ' + (sp.kind === 'pile' ? 'PILES' : 'CULEE ' + sp.id) : '';
    const L = [['zt', (e) => C.secScene(M, { ech: e, part: 'tablier', titre: 'COUPE TYPE DU TABLIER EN TRAVEE' }), 'tablier'],
      pid ? ['zs', (e) => C.secScene(M, { ech: e, part: 'pile', id: pid, titre: ttl(piles[0]) }), pid] : null].filter(Boolean);
    const Rr = [c0 && ['zc0', (e) => C.secScene(M, { ech: e, part: 'culee', id: c0.id, titre: ttl(c0) }), c0.id],
      c1 && c1 !== c0 && ['zc1', (e) => C.secScene(M, { ech: e, part: 'culee', id: c1.id, titre: ttl(c1) }), c1.id]].filter(Boolean);
    const hasB = !!(C.poutreScene && C.poutreScene(M, {}));
    const Mid = hasB ? [['zb1', (e) => C.poutreScene(M, { ech: e, where: 'appui' }), 'section'], ['zb2', (e) => C.poutreScene(M, { ech: e, where: 'travee' }), 'section']] : [];
    const cart = [FX1 - 210, FY1 - 297, 210, 297], mw = cart[0] - GAP - FX0;
    const sL = L.map(([id, mk]) => size(mk, id, 50)), sR = Rr.map(([id, mk]) => size(mk, id, 50)), sM = Mid.map(([id, mk]) => size(mk, id, 20));
    const wLn = Math.max(0, ...sL.map((q) => q[0])), wRn = Math.max(0, ...sR.map((q) => q[0])), wMn = Math.max(0, ...sM.map((q) => q[0]));
    const hL = sL.reduce((a, q) => a + q[1] + GAP, 0), hR = sR.reduce((a, q) => a + q[1] + GAP, 0);
    const hLongMin = 0.17 * (FY1 - FY0);
    const one = wLn + wRn + wMn + 3 * GAP <= mw && Math.max(hL, hR) <= FY1 - FY0 - hLongMin - GAP;
    const nB = one || !Rr.length ? 1 : 2, vp = !!C.planScene;   // + planche « vue en plan et coupe longitudinale » (plans d'ensemble KLE)
    return { L, Rr, Mid, cart, mw, one, n: nB + (vp ? 1 : 0), nB, vp, size, hL, hR };
  }
  function sheetCount(M, opt) { setFmt(opt && FORMATS[opt.format] ? opt.format : 'A0'); return plan(M, opt || {}).n; }

  function sheetSVG(M, opt) { opt = opt || {}; return withFmt(opt, () => sheetSVG_(M, opt), () => plan(M, opt).n); }
  function sheetSVG_(M, opt) {
    opt = opt || {};
    const S = M.S, ct = S.cartouche || {}, P_ = plan(M, opt), n = P_.n, k = Math.min(n, Math.max(1, opt.planche || 1));
    const { L, Rr, Mid, cart, mw, size } = P_;
    let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SW} ${SH}" width="${SW}mm" height="${SH}mm" role="img" class="sheet">`
      + `<style>.sheet text{font-family:'Arial Narrow','Segoe UI',Arial,sans-serif;fill:#14171f}</style>`
      + `<rect x="0" y="0" width="${SW}" height="${SH}" style="fill:#fff;stroke:none"/>`
      + R(FX0, FY0, FX1 - FX0, FY1 - FY0, 'fill:none;stroke:#1e1e1e;stroke-width:1');
    // NOTA au-dessus du cartouche, dans son cadre
    const top = cart[1] - GAP, nb = notaBlock(S.nota, cart[0], cart[2], TXC.n);
    const nh = nb ? Math.min(nb.h, top - FY0) : 0;
    if (nb) s += `<clipPath id="nclip"><rect x="${cart[0]}" y="${top - nh}" width="${cart[2]}" height="${nh}"/></clipPath><g clip-path="url(#nclip)">${nb.draw(top - nh)}</g>` + R(cart[0], top - nh, cart[2], nh, 'fill:none;stroke:#1e1e1e;stroke-width:.5');
    s += (okImg(ct.img) ? reserveA4(cart, ct.img) : cartoucheA4(cart, k, n)) + fmtTag(cart);
    // mise en page : les blocs sont calculés à leur échelle, puis centrés entre le cadre et le cartouche, espaces répartis
    const X0 = FX0 + 4, X1 = cart[0] - GAP - 4, Y0 = FY0 + 4, Y1 = FY1 - 4, AW = X1 - X0, AH = Y1 - Y0;
    const put = (mk, id, tag, e, x, y, w, h) => { s += place(mk, [x, y, w, h], [e], id, opt, tag).svg; };
    const colSize = (arr, e) => { const q = arr.map(([id, mk]) => size(mk, id, e)); return [Math.max(0, ...q.map((v) => v[0])), q.reduce((a, v) => a + v[1], 0) + GAP * Math.max(0, arr.length - 1), q]; };
    const drawCol = (arr, e, x, w, y, h) => {   // pile verticale centrée dans [x, x+w] × [y, y+h], espaces égaux
      const q = arr.map(([id, mk]) => size(mk, id, e)), tot = q.reduce((a, v) => a + v[1], 0), g = Math.max(GAP, (h - tot) / (arr.length + 1));
      let yy = y + Math.max(0, (h - tot - g * (arr.length - 1)) / 2);
      arr.forEach(([id, mk, tag], k_) => { put(mk, id, tag, e, x, yy, w, q[k_][1]); yy += q[k_][1] + g; });
    };
    if (P_.vp && k === n) {
      // planche : vue en plan et coupe longitudinale de l'ouvrage, l'une sous l'autre, à la même échelle
      const mkE = (e) => C.elevScene(M, { ech: e }), mkP = (e) => C.planScene(M, { ech: e });
      const e = ECH.long.find((v) => { const a = size(mkE, 'zl', v), b = size(mkP, 'zv', v); return Math.max(a[0], b[0]) <= AW && a[1] + b[1] + 3 * GAP <= AH; }) || ECH.long[ECH.long.length - 1];
      const a = size(mkE, 'zl', e), b = size(mkP, 'zv', e), g = Math.max(GAP, (AH - a[1] - b[1]) / 3);
      put(mkP, 'zv', 'trace', e, X0 + (AW - b[0]) / 2, Y0 + g, b[0], b[1]);
      put(mkE, 'zl', 'travees', e, X0 + (AW - a[0]) / 2, Y0 + 2 * g + b[1], a[0], a[1]);
    } else if (k === 1) {
      const cols = [[L, ECH.sec], [Mid, [20, 25, 30, 40, 50]]].concat(P_.one ? [[Rr, ECH.sec]] : []).filter((c) => c[0].length);
      // échelles des coupes : la plus grande qui tient en largeur, puis en hauteur avec la coupe longitudinale au minimum
      const longH = (e) => size((e_) => C.elevScene(M, { ech: e_ }), 'zl', e);
      const eLong = ECH.long.find((e) => { const [w, h] = longH(e); return w <= AW && h <= 0.36 * AH; }) || ECH.long[ECH.long.length - 1];
      const [wLo, hLo] = longH(eLong);
      const choose = () => {
        for (const eS of ECH.sec) for (const eB of [20, 25, 30, 40, 50]) {
          const sz = cols.map(([arr, sc]) => colSize(arr, sc === ECH.sec ? eS : eB));
          const w = sz.reduce((a, v) => a + v[0], 0) + 3 * GAP * (sz.length - 1), h = Math.max(...sz.map((v) => v[1]));
          if (w <= AW && h + hLo + 3 * GAP <= AH) return { eS, eB, sz, w, h };
        }
        const sz = cols.map(([arr, sc]) => colSize(arr, sc === ECH.sec ? 50 : 50));
        return { eS: 50, eB: 50, sz, w: sz.reduce((a, v) => a + v[0], 0) + 3 * GAP * (sz.length - 1), h: Math.max(...sz.map((v) => v[1])) };
      };
      const ch = choose(), free = Math.max(0, AH - hLo - ch.h), gv = free / 3;
      put((e) => C.elevScene(M, { ech: e }), 'zl', 'travees', eLong, X0 + (AW - wLo) / 2, Y0 + gv, wLo, hLo);
      const yR = Y0 + gv + hLo + gv, gh = cols.length > 1 ? Math.max(3 * GAP, (AW - ch.sz.reduce((a, v) => a + v[0], 0)) / (cols.length + 1)) : 0;
      let x = X0 + (AW - ch.sz.reduce((a, v) => a + v[0], 0) - gh * (cols.length - 1)) / 2;
      cols.forEach(([arr, sc], q) => { drawCol(arr, sc === ECH.sec ? ch.eS : ch.eB, x, ch.sz[q][0], yR, ch.h); x += ch.sz[q][0] + gh; });
    } else {
      // planche 2 : coupes sur culées, centrées
      const eS = [...new Set(ECH.sec.concat([75, 100, 125, 150, 200, 250]))].sort((a, b) => a - b).find((e) => { const q = Rr.map(([id, mk]) => size(mk, id, e)); return q.reduce((a, v) => a + v[0], 0) + 4 * GAP <= AW && Math.max(...q.map((v) => v[1])) <= AH; });   // échelle qui tient dans le cadre (sinon format supérieur)
      if (eS) {
        const q = Rr.map(([id, mk]) => size(mk, id, eS)), tw = q.reduce((a, v) => a + v[0], 0), g = (AW - tw) / (Rr.length + 1);
        const hM = Math.max(...q.map((v) => v[1])), yT = Y0 + (AH - hM) / 2;   // titres alignés
        let x = X0 + g; Rr.forEach(([id, mk, tag], k_) => { put(mk, id, tag, eS, x, yT, q[k_][0], q[k_][1]); x += q[k_][0] + g; });
      } else { const e3 = [50, 75, 100, 125, 150, 200, 250].find((e) => colSize(Rr, e)[1] <= AH) || 250, [w] = colSize(Rr, e3); drawCol(Rr, e3, X0 + (AW - w) / 2, w, Y0, AH); }
    }
    return s + '</svg>';
  }

  /* ───────── PLANS DE COFFRAGE (tablier, piles, culées) — disposition des plans KLE PRO2334 (0003, 0004 pl1/pl2) :
       colonne de gauche : coupe transversale, coupe sur fûts / pieux, vue en plan du sommier ;
       colonne de droite : coupe longitudinale, mur en retour (élévation et coupe type) ; cartouche A4 et NOTA à droite. ───────── */
  /* planche « tablier des travées de rive / centrales » comme les plans KLE 0007a8 / 0008 */
  function tablierKLE(M, KT, centr, G) {
    const { X0, X1, Y0, Y1, cart, topN, opt, put, size } = G, AW = X1 - X0;
    let out = '';
    const sc = (v) => () => v;
    const fit = (v, box, scales, id) => { if (!v) return [0, 0]; for (const e of scales) { const [w, h] = size(sc(v), id, e); if (w <= box[2] && h <= box[3]) return [w, h, e]; } const e = scales[scales.length - 1]; const [w, h] = size(sc(v), id, e); return [w, h, e]; };
    const draw = (v, id, tag, x, y, wh) => { if (!v) return; const v2 = Object.assign({}, v, { P: v.P.map((q) => (q.k === 'title' && q.sub ? Object.assign({}, q, { sub: q.sub.replace(/1\/\d+/, '1/' + wh[2]) }) : q)) }); put(sc(v2), id, tag, wh[2], x, y, wh[0], wh[1]); };
    // colonne droite au-dessus du NOTA : coupe type des poutres, prédalles
    const RX = cart[0], RW = cart[2], RH = topN - Y0 - 8;
    const a1 = fit(KT.ctp, [0, 0, RW - 4, RH], [20, 25, 50], 'ktc'), a2 = [0, 0, 20];
    draw(KT.ctp, 'ktc', 'section', RX + (RW - a1[0]) / 2, Y0 + Math.max(4, (RH - a1[1]) / 2), a1);
    // zone principale : vue en plan ; coupes sur appuis / mi-travée et détails ; poutre élévation et vue en plan
    const vp = fit(KT.vp, [0, 0, AW, 300], [100, 200, 250, 500], 'ktp');   // tablier long : échelle réduite pour tenir dans le cadre
    const ca = (e) => C.secScene(M, { ech: e, part: 'tablier', appui: true, titre: 'COUPE BIAISE SUR APPUIS' }), cm = (e) => C.secScene(M, { ech: e, part: 'tablier', titre: 'COUPE DROITE A MI TRAVEE' });
    const sA = size(ca, 'kta', 50), sM = size(cm, 'ktm', 50);
    const cc = fit(KT.cc, [0, 0, 140, 120], [20, 25, 50], 'ktx'), lg = fit(KT.lg, [0, 0, 140, 120], [20, 25, 50], 'kty');
    const lev = KT.lev ? fit(KT.lev, [0, 0, 330, 160], [20, 25, 50], 'ktl') : null;
    
    const wPE = centr ? AW : AW - 230 - 40, pe = fit(KT.pe, [0, 0, wPE, 200], [50, 75, 100, 125], 'kte'), pp = fit(KT.pp, [0, 0, wPE, 200], [50, 75, 100, 125], 'ktq');   // place réservée à la nomenclature
    // rangée 2 : coupe sur appuis | coupe à mi-travée ; rangée 3 : contre corniche, longrine, prédalles, levage ; puis la poutre
    const W3 = AW - cc[0] - lg[0] - (lev ? lev[0] : 0) - 50;
    a2.splice(0, 3, ...fit(KT.pr, [0, 0, W3, 150], [20, 25, 50], 'ktr'));
    const r2h = Math.max(sA[1], sM[1]), r3h = Math.max(cc[1], lg[1], a2[1], lev ? lev[1] : 0);
    const used = vp[1] + r2h + r3h + pe[1] + pp[1], g = Math.max(3, (Y1 - Y0 - used) / 6);
    let y = Y0 + g;
    draw(KT.vp, 'ktp', 'trace', X0 + (AW - vp[0]) / 2, y, vp); y += vp[1] + g;
    const g2 = Math.max(2, (AW - sA[0] - sM[0]) / 3);
    put(ca, 'kta', 'tablier', 50, X0 + g2, y, sA[0], sA[1]); put(cm, 'ktm', 'tablier', 50, X0 + 2 * g2 + sA[0], y, sM[0], sM[1]);
    y += r2h + g;
    const ws = [cc, lg, a2].concat(lev ? [lev] : []), g3 = Math.max(4, (AW - ws.reduce((a, v) => a + v[0], 0)) / (ws.length + 1));
    let x = X0 + g3;
    [[KT.cc, 'ktx', cc], [KT.lg, 'kty', lg], [KT.pr, 'ktr', a2]].concat(lev ? [[KT.lev, 'ktl', lev]] : []).forEach(([v, id, wh]) => { draw(v, id, 'section', x, y, wh); x += wh[0] + g3; });
    y += r3h + g;
    const tw = 230, room = AW - Math.max(pe[0], pp[0]), xP = centr || room < tw + 20 ? X0 + (AW - Math.max(pe[0], pp[0])) / 2 : X0 + (room - tw) / 3;
    draw(KT.pe, 'kte', 'section', xP + (Math.max(pe[0], pp[0]) - pe[0]) / 2, y, pe);
    draw(KT.pp, 'ktq', 'section', xP + (Math.max(pe[0], pp[0]) - pp[0]) / 2, y + pe[1] + g, pp);
    if (!centr) out += nomenclature(X1 - (room - tw) / 3 - tw, y + (pe[1] + g + pp[1] - tw * 114 / 270) / 2, tw);
    if (centr) out += `<g>${R(RX + 4, topN - 22, RW - 8, 16, 'fill:#fff;stroke:#1e1e1e;stroke-width:.4')}${T(RX + 7, topN - 16, 'DETAIL DE LEVAGE :', { fs: 3 })}${T(RX + 7, topN - 10, 'Identique aux poutres de rive', { fs: 3 })}</g>`;
    return out;
  }
  /* planche « tablier — coffrage » des ponts-dalles, comme le plan KLE OA26 (PSI-DA) :
     vue en plan et coupe longitudinale ; coupe transversale et contre-flèche ; détails (trottoirs, avaloir, goutte d'eau) */
  function dalleKLE(M, KD, G) {
    const { X0, X1, Y0, Y1, put, size } = G, AW = X1 - X0, AH = Y1 - Y0;
    const sc = (v) => () => v;
    const fit = (mk, id, box, scales) => { for (const e of scales) { const [w, h] = size(mk, id, e); if (w <= box[0] && h <= box[1]) return [w, h, e]; } const e = scales[scales.length - 1]; const [w, h] = size(mk, id, e); return [w, h, e]; };
    const ren = (v) => (e) => Object.assign({}, v, { P: v.P.map((q) => (q.k === 'title' && q.sub ? Object.assign({}, q, { sub: q.sub.replace(/1\/\d+/, '1/' + e) }) : q)) });
    const ct = (e) => C.secScene(M, { ech: e, part: 'tablier', titre: 'TABLIER : COUPE TRANSVERSALE' });
    const long_ = size(ren(KD.vp), 'kdp', 100)[0] > 0.55 * AW;   // ouvrage long : vue en plan et coupe longitudinale l'une sous l'autre
    const AB = KD.ab ? [[ren(KD.ab), 'kdb', [20, 25, 50], 0.36]] : [];
    const rows = (long_ ? [[[ren(KD.vp), 'kdp', [100, 200, 250, 500], 1]], [[ren(KD.cl), 'kdl', [100, 200, 250, 500], 1]], [[ct, 'kdt', [50, 75, 100], 0.36]].concat(AB, [[ren(KD.cf), 'kdf', [100, 200], 0.28]])] : [
      [[ren(KD.vp), 'kdp', [100, 200], 0.62]].concat(AB), [[ren(KD.cl), 'kdl', [100, 200], 1]], [[ct, 'kdt', [50, 75, 100], 0.6], [ren(KD.cf), 'kdf', [100, 200], 0.4]]]).concat([
      [[ren(KD.tr), 'kdr', [20, 25], 0.34], [ren(KD.ac), 'kda', [10, 20], 0.24], [ren(KD.ap), 'kdv', [10, 20], 0.2], [ren(KD.gd), 'kdg', [1, 2], 0.22]],
    ]);
    const hs = (long_ ? [0.24, 0.13, 0.35, 0.28] : [0.30, 0.12, 0.32, 0.26]).map((f) => f * AH);
    let y = Y0, out = '';
    rows.forEach((row, r) => {
      const sz = row.map(([mk, id, sc_, f]) => fit(mk, id, [AW * f - 12, hs[r] - 10], sc_));
      const tw = sz.reduce((a, q) => a + q[0], 0), g = Math.max(6, (AW - tw) / (row.length + 1)), rh = Math.max(...sz.map((q) => q[1]));
      let x = X0 + g;
      row.forEach(([mk, id], k) => { put(mk, id, 'section', sz[k][2], x, y + (hs[r] - rh) / 2 + (rh - sz[k][1]) / 2, sz[k][0], sz[k][1]); x += sz[k][0] + g; });
      y += hs[r];
    });
    void sc;
    return out;
  }
  /* nomenclature générale des aciers (trous de levage), comme le tableau KLE */
  function nomenclature(x, y, w) {
    const k = w / 270, X = [0, 16, 32, 48, 72, 96, 120, 145, 168, 220, 237, 262, 270].map((v) => x + v * k);
    const Y = [0, 18, 46, 80, 100, 114].map((v) => y + v * k), ym = Y[1] + 14 * k;
    let s = `<g data-tag="nomenclature">` + R(x, y, w, Y[5] - y, 'fill:#fff;stroke:#1e1e1e;stroke-width:.7');
    const L = (x1, y1, x2, y2) => { s += `<path d="M${x1.toFixed(2)} ${y1.toFixed(2)}L${x2.toFixed(2)} ${y2.toFixed(2)}" style="fill:none;stroke:#1e1e1e;stroke-width:.45"/>`; };
    [1, 2, 3, 4].forEach((n) => L(x, Y[n], x + w, Y[n])); L(X[3], ym, X[6], ym);
    for (let n = 1; n < 12; n++) L(X[n], n === 4 || n === 5 ? ym : Y[1], X[n], Y[4]);
    const t = (xx, yy, str, fs, a) => { s += T(xx, yy, str, { fs: fs * k * 2.2, a: a || 'middle' }); };
    const cx = (n) => (X[n] + X[n + 1]) / 2, yc = (a, b) => (a + b) / 2 + 1.6 * k;
    t(x + w / 2, Y[0] + 12 * k, 'Nomenclature générale des aciers .', 4.2);
    t(cx(0), yc(Y[1], Y[2]) + 1.5 * k, 'N°', 3.2); t(cx(1), yc(Y[1], Y[2]), 'TYPE', 2.0); t(cx(2), yc(Y[1], Y[2]) + 1.5 * k, 'Ø', 3.2);
    t((X[3] + X[6]) / 2, Y[1] + 9 * k, 'Nombre', 2.6); t(cx(3), Y[2] - 4 * k, 'Par Elément', 1.4); t(cx(4), Y[2] - 4 * k, "d'éléments", 1.4); t(cx(5), Y[2] - 4 * k, 'Total', 1.4);
    t(cx(6), yc(Y[1], Y[2]), 'Esp', 2.6); t(cx(7), Y[1] + 12 * k, 'Long.', 2.4); t(cx(7), Y[1] + 22 * k, 'Unitaire', 2.4); t(cx(8), yc(Y[1], Y[2]), 'Façonnage', 3.0);
    t(cx(9), Y[1] + 10 * k, 'Mandrin', 1.4); t(cx(9), Y[1] + 17 * k, '(cm)', 1.4); t(cx(10), Y[1] + 12 * k, 'Long.', 2.4); t(cx(10), Y[1] + 22 * k, 'TOTALE', 2.4);
    [[Y[2], Y[3], ['1', 'DX', '10', '7', '1', '7', '', '0.885', '', '3.0', '6.195']], [Y[3], Y[4], ['2', 'DX', '10', '9', '1', '9', '', '0.340', '', '', '3.060']]].forEach(([a, b, v]) => {
      v.forEach((txt, n) => { if (txt) t(cx(n), yc(a, b) + 1.5 * k, txt, n === 9 ? 2.0 : 3.6); });
    });
    const fx = X[8] + 6 * k, fw = X[9] - X[8] - 12 * k, m1 = (Y[2] + Y[3]) / 2;
    s += `<path d="M${(fx + 10 * k).toFixed(2)} ${(m1 - 10 * k).toFixed(2)}H${(fx + fw).toFixed(2)}M${(fx + 10 * k).toFixed(2)} ${(m1 + 10 * k).toFixed(2)}H${(fx + fw).toFixed(2)}M${(fx + 10 * k).toFixed(2)} ${(m1 - 10 * k).toFixed(2)}A${10 * k} ${10 * k} 0 0 0 ${(fx + 10 * k).toFixed(2)} ${(m1 + 10 * k).toFixed(2)}" style="fill:none;stroke:#1e1e1e;stroke-width:.45"/>`;
    t(fx + fw / 2 + 5 * k, m1 - 12 * k, '0.300', 1.4); t(fx + fw / 2 + 5 * k, m1 + 16 * k, '0.295', 1.4);
    const m2 = (Y[3] + Y[4]) / 2; L(fx + 6 * k, m2 + 3 * k, fx + fw - 4 * k, m2 + 3 * k); t(fx + fw / 2, m2, '0.340', 1.4);
    t(x + 6 * k, Y[5] - 4 * k, '* : LONGUEUR MOYENNE', 2.0, 'start'); t(x + w * 0.62, Y[5] - 4 * k, 'Diamètre moyen : 10.0', 3.0);
    return s + '</g>';
  }

  /* Moteur de ferraillage (FERR) : navigateur (window.FERR) ou Node (modules du dossier ferraillage). */
  /* Enrobages et recouvrement choisis par l'ingénieur (S.ferrPar = { c : élévations, cf : fondations, recouv : Ø }) : appliqués à tous les calculs */
  const C_ELEV = ['cTab', 'cPoutre', 'cDT', 'cMR', 'cFut', 'cChev', 'cGG', 'cCorn', 'cTete', 'cAutre'], C_FOND = ['cSem', 'cTerre', 'cPieu'];
  const fpApply = (f, p) => { if (!f) return p; const q = Object.assign({}, p); if (f.c > 0) C_ELEV.forEach((k) => { q[k] = f.c; }); if (f.cf > 0) C_FOND.forEach((k) => { q[k] = f.cf; }); if (f.recouv > 0) q.recouv = f.recouv; return q; };
  const FERRbase = () => {
    if (typeof self !== 'undefined' && self.FERR && self.FERR.nomenKLE) return self.FERR;
    try { return Object.assign({}, require('../ferraillage/calc.js'), require('../ferraillage/draw.js')); } catch (e) { return null; }
  };
  const FERRmod = (M) => {
    const B = FERRbase(), f = M && M.S && M.S.ferrPar; if (!B || !f) return B;
    return Object.assign({}, B, { compute: (st, g, p, ov) => B.compute(st, g, fpApply(f, p), ov), DEFAULT_PARAMS: fpApply(f, B.DEFAULT_PARAMS) });
  };
  /* Repères ajoutés par l'utilisateur (S.ferrAdd[planche]) : armatures complémentaires, reprises dans la nomenclature et le récapitulatif.
     forme : droite · L · U · cadre ; nombre direct ou espacement × longueur de répartition. */
  const ADD_SEGS = (x) => {
    const L = x.L, b = x.b || 0;
    if (x.forme === 'L') return { segs: [{ l: L, a: 0 }, { l: b, a: 90 }], closed: false, hooks: [0, 0] };
    if (x.forme === 'U') return { segs: [{ l: b, a: -90 }, { l: L, a: 0 }, { l: b, a: 90 }], closed: false, hooks: [0, 0] };
    if (x.forme === 'cadre') return { segs: [{ l: L, a: 0 }, { l: b, a: 90 }, { l: L, a: 180 }, { l: b, a: -90 }], closed: true, hooks: [135, 135] };
    return { segs: [{ l: L, a: 0 }], closed: false, hooks: [0, 0] };
  };
  function withAdd(F, R, list) {
    if (!list || !list.length) return R;
    let n0 = R.bars.reduce((m, b) => Math.max(m, parseInt(b.id, 10) || 0), 0);
    const extra = list.map((x, i) => { const sh = ADD_SEGS(x), byEsp = !(x.n > 0) && x.esp > 0 && x.rep > 0;
      return Object.assign({ id: String(++n0), grp: x.grp || 'ARMATURES COMPLÉMENTAIRES', role: x.role || 'Repère ajouté', d: x.d, type: 'HA', sides: [1, -1], place: {}, user: i },
        byEsp ? { kind: 'reparti', esp: x.esp, distLen: x.rep, mult: x.mult || 1 } : { kind: 'unite', count: Math.max(1, Math.round(x.n || 1)), mult: x.mult || 1, esp: x.esp > 0 ? x.esp : undefined }, sh); });
    const bars = R.bars.concat(extra), rows = F.computeRows(bars, R.params);
    return Object.assign({}, R, { bars, rows, recap: F.recap(rows) });
  }
  /* Tablier en dalle : géométrie de la coupe, appuis et enveloppe ELU des moments → ferraillage proposé (repères, nomenclature). */
  function ferrDalle(M) {
    const F = FERRmod(M); if (!F || !F.STRUCTURES || !F.STRUCTURES.dalle || M.T.famille !== 'dalle' || !M.sec.info || M.sec.info.Bn == null) return null;
    const i = M.sec.info, PO = M.S.tablier.p || {}, dbt = PO.dbt > 0 ? PO.dbt : 0.50, sups = M.supports.slice().sort((a, b) => a.x - b.x), x0 = sups[0].x - dbt, x1 = sups[sups.length - 1].x + dbt;
    let an = M.an; if (!an && C.analyse) { try { an = C.analyse(M); } catch (e) { an = null; } }
    const d = (an && an.des && an.des.d) || 0.9 * M.h, zl = 0.9 * d, fyd = 435e3;
    const PREC = M.S.tablier.type === 'PSIDP';   // dalle précontrainte : flexion longitudinale reprise par les câbles, aciers passifs de peau et de chapeaux minimaux
    const env = an && an.pts && !PREC ? an.pts.map((q) => ({ z: q.x - x0, inf: Math.max(0, q.MeluMax || 0) / (zl * fyd), sup: Math.max(0, -(q.MeluMin || 0)) / (zl * fyd) })) : [];
    const g = { zl, W: M.W, h: M.h, lc: i.lc, et: i.et, er: i.er, dn: i.dn, L: Math.round((x1 - x0) * 1000) / 1000, env, sups: sups.map((sp) => ({ id: sp.id, z: Math.round((sp.x - x0) * 1000) / 1000 })), nApp: (M.lines || sups).length * M.sec.bear.length };
    g.prec = PREC;
    const R = F.compute('dalle', g, { cTab: 0.04, norme: M.S.normeBA }, (M.S.ferrOver && M.S.ferrOver.dalle) || {}); R.struct = 'dalle';
    { // bossages d'appui ferraillés (plans KLE OA30, BC Voie Express) : frettes en deux nappes, diffusion, attentes — à la place des frettes forfaitaires
      const ln = M.supports.flatMap((sp) => sp.lines || []).find((l) => l.app && l.app.a), nB = M.supports.reduce((a, sp) => a + (sp.lines || []).reduce((b, l) => b + (l.nb || M.sec.bear.length), 0), 0);
      if (ln && F.STRUCTURES.boss && nB > 0) {
        const Rb = F.compute('boss', { a: ln.app.a / 1000, b: ln.app.b / 1000, n: nB }, R.params, {}), keep = R.bars.filter((b) => !/Frettes des bossages/.test(b.role || '')), ovD = (M.S.ferrOver && M.S.ferrOver.dalle) || {};
        let n0 = Math.max(0, ...keep.map((b) => +b.id || 0));
        const add = Rb.bars.map((b) => { const q = Object.assign({}, b, { id: String(++n0), grp: 'BOSSAGES' }); return ovD[q.id] && F.applyOverride ? F.applyOverride(q, ovD[q.id]) : q; });
        R.bars = keep.concat(add); R.rows = F.computeRows(R.bars, R.params); R.recap = F.recap(R.rows); g.boss = Object.assign({}, Rb.geom, { ids: add.map((b) => b.id) }); R.geom = Object.assign({}, R.geom, { boss: g.boss });
      }
    } { const R2 = withAdd(F, R, (M.S.ferrAdd || {}).dalle); R2.struct = 'dalle'; return { F, R: R2 }; }
    return { F, R };
  }
  /* Poutres préfabriquées : géométrie de la poutre de la plus grande travée, efforts ELU par poutre → ferraillage passif proposé. */
  function ferrPoutre(M) {
    const F = FERRmod(M), i = M.sec.info || {}; if (!F || !F.STRUCTURES || !F.STRUCTURES.poutre || M.T.famille !== 'poutres' || !i.btab) return null;
    const S = M.S, sups = M.supports.slice().sort((a, b) => a.x - b.x), dab = S.tablier.dab > 0 ? S.tablier.dab : 0.6, gap = i.jt || 0.10;
    let best = null;
    for (let k = 0; k < sups.length - 1; k++) { const a = sups[k], b = sups[k + 1], e0 = a.kind === 'culee' ? a.x - dab : a.x + gap / 2, e1 = b.kind === 'culee' ? b.x + dab : b.x - gap / 2; if (!best || e1 - e0 > best.L) best = { L: e1 - e0, ap: a.kind === 'culee' ? dab : (b.kind === 'culee' ? dab : 0.45), k }; }
    let an = M.an; if (!an && C.analyse) { try { an = C.analyse(M); } catch (e) { an = null; } }
    const n = Math.max(1, M.sec.bear.length), kR = 1.25 / n;
    const sp = an && an.spans ? an.spans[best.k] || an.spans[0] : null, Med = sp ? Math.abs(sp.Melu || 0) * kR : 0;
    const Ved = an && an.pts ? an.pts.reduce((m, q) => Math.max(m, Math.abs(q.VeluMax || 0), Math.abs(q.VeluMin || 0)), 0) * kR : 0;
    const g = { kind: S.tablier.type === 'PPBA' ? 'PPBA' : S.tablier.type, btab: i.btab, etab: i.etab, gtab: i.gtab, b0: i.b0, bt: i.bt, ht: i.ht, gs: i.gs, hb: i.hb, eh: i.eh, Lp: Math.round(best.L * 1000) / 1000, ap: best.ap, Med, Ved, nP: n, nT: sups.length - 1 };
    if (g.kind === 'VIPP') {   // câbles VIPP : nombre d'après le métré de précontrainte (12T15 ≈ 13,2 kg/m), ancrages répartis sur la hauteur d'about, regroupés dans le talon à mi-portée
      const pk = (M.metres || []).find((m) => m.key === 'prec'), nPt = Math.max(1, (g.nP || 1) * (g.nT || 1)), kgm = pk ? pk.q / nPt / Math.max(1, g.Lp) : 0;
      const n = Math.max(2, Math.min(8, Math.round(kgm / 13.2) || 3)), hb = g.hb, yA = [], yM = [];
      for (let i = 0; i < n; i++) { yA.push(Math.round((0.30 * hb + (hb - 0.25 - 0.30 * hb) * (n === 1 ? 0.5 : i / (n - 1))) * 1000) / 1000); yM.push(Math.round((0.11 + 0.10 * Math.floor(i / 2)) * 1000) / 1000); }
      g.cab = { n, yA, yM, dg: 0.08, unit: '12T15' };
    }
    const R = F.compute('poutre', g, { cPoutre: 0.03, lmax: 40, norme: M.S.normeBA }, (M.S.ferrOver && M.S.ferrOver.poutre) || {}); R.struct = 'poutre'; { const R2 = withAdd(F, R, (M.S.ferrAdd || {}).poutre); R2.struct = 'poutre'; return { F, R: R2 }; }   // barres de poutre livrées sur commande, sans recouvrement
    return { F, R };
  }
  /* Hourdis des ponts à poutres : largeur, épaisseur, axes des poutres, appuis → ferraillage de l'hourdis et de la dallette de continuité. */
  function ferrHourdis(M) {
    const F = FERRmod(M), i = M.sec.info || {}; if (!F || !F.STRUCTURES || !F.STRUCTURES.hourdis || M.T.famille !== 'poutres' || !i.btab) return null;
    const S = M.S, sups = M.supports.slice().sort((a, b) => a.x - b.x), dab = S.tablier.dab > 0 ? S.tablier.dab : 0.6, x0 = sups[0].x - dab, x1 = sups[sups.length - 1].x + dab;
    const g = { W: M.W, eh: i.eh, L: Math.round((x1 - x0) * 1000) / 1000, xb: M.sec.bear.map((x) => x + M.W / 2), btab: i.btab, hb: i.hb, b0: i.b0, sups: sups.map((sp) => ({ id: sp.id, z: Math.round((sp.x - x0) * 1000) / 1000 })) };
    const R = F.compute('hourdis', g, { cTab: 0.03, norme: M.S.normeBA }, (M.S.ferrOver && M.S.ferrOver.hourdis) || {}); R.struct = 'hourdis'; { const R2 = withAdd(F, R, (M.S.ferrAdd || {}).hourdis); R2.struct = 'hourdis'; return { F, R: R2 }; }
    return { F, R };
  }
  /* Entretoises d'about des ponts à poutres : entre les poutres de rive, vérinage sous l'entretoise. */
  function ferrEntretoise(M) {
    const F = FERRmod(M), i = M.sec.info || {}; if (!F || !F.STRUCTURES || !F.STRUCTURES.entretoise || M.T.famille !== 'poutres' || !i.btab) return null;
    const xs = M.sec.bear.slice().sort((a, b) => a - b), x0 = xs[0] - (i.bt || 0.6) / 2, Le = Math.round((xs[xs.length - 1] - xs[0] + (i.bt || 0.6)) * 1000) / 1000;
    const qP = ferrPoutre(M), Rv = qP ? qP.R.geom.Ved : 1000;
    const g = { ee: i.ee || 0.40, he: Math.max(0.6, (i.hb || 1.5) - 0.25), Le, xb: xs.map((x) => Math.round((x - x0) * 1000) / 1000), b0: i.bA || i.b0 || 0.4, ent: i.ent || 3, Rv, nE: 2 * (M.supports.length - 1) };
    const R = F.compute('entretoise', g, { cPoutre: 0.03, lmax: 40, norme: M.S.normeBA }, (M.S.ferrOver && M.S.ferrOver.entretoise) || {}); R.struct = 'entretoise'; { const R2 = withAdd(F, R, (M.S.ferrAdd || {}).entretoise); R2.struct = 'entretoise'; return { F, R: R2 }; }
    return { F, R };
  }
  /* Dalles de transition : géométrie de la culée (geo.dt), remblai 0,60 m → ferraillage de la DT (plans KLE « DT — ferraillage »). */
  function ferrDT(M) {
    const F = FERRmod(M); if (!F || !F.STRUCTURES || !F.STRUCTURES.dt) return null;
    const cul = M.supports.filter((x) => x.kind === 'culee' && x.geo && x.geo.dt && x.geo.dt.L > 0); if (!cul.length) return null;
    const D = cul[0].geo.dt, g = { Ld: D.L, B: D.B || M.W, e: D.e || 0.30, hr: 0.60, nDT: cul.length };
    const R = F.compute('dt', g, { cDT: 0.05, norme: M.S.normeBA }, (M.S.ferrOver && M.S.ferrOver.dt) || {}); R.struct = 'dt';
    { const R2 = withAdd(F, R, (M.S.ferrAdd || {}).dt); R2.struct = 'dt'; return { F, R: R2 }; }
  }
  /* Murs en retour suspendus : géométrie de la culée (geo.retours) → ferraillage du mur (plans KLE « MR — ferraillage »). */
  function ferrMR(M) {
    const F = FERRmod(M); if (!F || !F.STRUCTURES || !F.STRUCTURES.mr) return null;
    const cul = M.supports.filter((x) => x.kind === 'culee' && x.geo && x.geo.retours && x.geo.retours.mode && x.geo.retours.mode !== 'aucun' && x.geo.retours.L > 0.5); if (!cul.length) return null;
    const Rt = cul[0].geo.retours, g = { L: Rt.L, h: Rt.h, h2: Math.min(Rt.h, Rt.h2 || 0.6), e: Math.max(0.20, Rt.e || 0.30), nMR: 2 * cul.length, mode: Rt.mode };
    const R = F.compute('mr', g, { cMR: 0.04, norme: M.S.normeBA }, (M.S.ferrOver && M.S.ferrOver.mr) || {}); R.struct = 'mr';
    { const R2 = withAdd(F, R, (M.S.ferrAdd || {}).mr); R2.struct = 'mr'; return { F, R: R2 }; }
  }
  /* ───────── Appuis : planches « PILES — FERRAILLAGE », « CULÉES — FERRAILLAGE », « PIEUX — FERRAILLAGE » (plans KLE Lahdar 13 / 14 / 17, PK395 16 / 17) ─────────
     Chaque planche réunit plusieurs éléments (chevêtre ou sommier, garde-grève, fûts ou colonnes, semelle, pieux), calculés séparément puis
     numérotés à la suite dans une seule nomenclature KLE, groupée par élément. */
  function multiR(F, key, comps, M, blocs) {
    const p = Object.assign({}, F.DEFAULT_PARAMS, { norme: M.S.normeBA, blocs: blocs || 1 }), ov = (M.S.ferrOver && M.S.ferrOver[key]) || {};
    let n0 = 0; const all = [];
    comps.forEach((c) => {
      const R = F.compute(c.struct, c.g, Object.assign({ norme: M.S.normeBA }, c.params || {}), {});
      const map = {}; R.bars.forEach((b) => { map[b.id] = String(++n0); });
      c.bars = R.bars.map((b) => { const q = F.applyOverride(Object.assign({}, b, { id: map[b.id], grp: c.grpOf ? c.grpOf(b) : c.grp, role: (b.grp ? b.grp.charAt(0) + b.grp.slice(1).toLowerCase() + ' — ' : '') + b.role, mult: (b.mult || 1) * (c.mult || 1) }), ov[map[b.id]]); return q; });
      c.geom = R.geom; c.params = R.params; all.push(...c.bars);
    });
    const R = { bars: all, params: p, geom: { comps }, struct: 'multi', key, comps };
    R.rows = F.computeRows(all, p); R.recap = F.recap(R.rows);
    const R2 = withAdd(F, R, (M.S.ferrAdd || {})[key]); return Object.assign(R2, { struct: 'multi', key, comps, geom: { comps } });
  }
  const reacApp = (sp) => { const L = sp.lines || []; let R = 0; L.forEach((ln) => { R += (ln.elu || 0) / Math.max(1, ln.nb || 1); }); return R; };
  const pileRef = (M) => { const P = M.supports.filter((x) => x.kind === 'pile'); if (!P.length) return null; return P.slice().sort((a, b) => (b.elu || 0) - (a.elu || 0))[0]; };
  function semComp(F, sp, D, xs) {
    const f = sp.fo || {}; if (f.mode === 'pieux' && !(f.e > 0.3)) return null;   // sommier / chevêtre directement sur pieux : pas de semelle
    if (f.mode === 'pieux') return { grp: 'SEMELLE SUR PIEUX', struct: 'sem', g: { B: f.Lx || 4, L: f.Ly || 10, e: f.e || 1.2, Ned: 1.35 * (f.Npieu || 0) * (f.n || 4), D, s: f.sy || 3, cols: xs }, mult: 1, params: { cSem: 0.05 } };
    if (!(f.B > 0)) return null;
    return { grp: 'SEMELLE', struct: 'sem', g: { B: f.B, L: f.L, e: f.e, Ned: (sp.elu || 0) * 1.1, D, s: 2.7, cols: xs }, mult: 1, params: { cSem: 0.05 } };
  }
  /* Équipements — détails : remblai technique, étanchéité et chaussée, gargouille ; voie ballastée pour les ponts-rails */
  function ferrEquip(M) {
    const F = FERRmod(M); if (!F || !F.remblaiScene) return null;
    const S = M.S, cul = M.supports.find((x) => x.kind === 'culee') || {}, g = cul.geo || {}, H = Math.max(3, Math.min(12, (cul.H || (g.fut && g.fut.H) || 6) + 1.5)), dt = (g.dt || {}), rail = S.usage === 'rail', e = M.T.famille === 'poutres' ? ((M.sec.info || {}).eh || 0.25) : M.h;
    const table = [{ c: ['Étanchéité', 'Feuille préfabriquée monocouche soudée en plein, relevés en rive', '5 mm'] }, { c: [rail ? 'Protection' : 'Couche de roulement', rail ? 'Béton de protection de l’étanchéité' : 'Béton bitumineux', rail ? '5 cm' : '8 cm'] }].concat(rail ? [{ c: ['Ballast', 'Ballast 31,5/50, épaisseur sous traverse', '≥ 35 cm'] }] : []).concat([{ c: ['Évacuation', 'Gargouilles Ø100, tous les 12 m environ', 'Ø 100'] }, { c: ['Remblai technique', 'Matériaux sélectionnés D ≤ 80 mm, q3, talus 3/2', '1,00 m en pied'] }, { c: ['Drainage', 'Drain PVC Ø150 sous géotextile, écran drainant', 'Ø 150'] }, { c: ['Dalle de transition', 'Béton armé sur corbeau du garde-grève', fr(dt.L || 5, 2) + ' m'] }]);
    const R = { struct: 'cote', equ: true, rail, geom: { H, eDT: 0.30, Ld: dt.L || 5, e: Math.max(0.2, Math.min(0.5, e)), rail }, params: Object.assign({}, F.DEFAULT_PARAMS), bars: [], rows: [], recap: [], table,
      tabTitle: 'Tableau des équipements .', tabCols: [['Élément', 30], ['Matériau / spécification', 86], ['Dimension', 24]], title: 'ÉQUIPEMENTS — DÉTAILS',
      nota: ['Les cotes sont exprimées en mètres, sauf indication contraire.', 'Étanchéité mise en œuvre sur béton sec, surfacé et sablé ; contrôle d’adhérence avant la couche de ' + (rail ? 'protection' : 'roulement') + '.', 'Remblais techniques compactés avant la pose des dalles de transition.', 'Étanchéité : feuille préfabriquée monocouche (FPM) soudée, relevé de 0,12 m le long des bordures ; ' + (rail ? 'protection en béton de 5 cm sous le ballast.' : 'couche de roulement en béton bitumineux (BB).'), 'Gargouilles : tube Ø100 en fonte ou PVC, débord de 0,10 m sous l’intrados, au point bas du dévers et hors des zones d’appui ; crapaudine amovible et platine de raccordement de l’étanchéité.', 'Fournitures conformes aux normes en vigueur et soumises au visa du maître d’œuvre.'] };
    return { F, R };
  }
  /* Plan de câblage VIPP : tracé parabolique par câble, ordonnées aux sections L/10, pertes de précontrainte (EC2 5.10) */
  function ferrCab(M) {
    const q = ferrPoutre(M); if (!q || !q.R.geom.cab || !q.F.cabScene) return null;
    const F = q.F, g0 = q.R.geom, C_ = g0.cab, L = g0.Lp, L2 = L / 2, xs = [0, 1, 2, 3, 4, 5].map((j) => Math.round(L * j / 10 * 1000) / 1000), f3 = (v) => fr(v, 3);
    const Ap1 = 12 * 150, fpk = 1860, Ep = 195000, mu = 0.19, kk = 0.005, ga = 0.006, s0 = Math.min(0.8 * fpk, 0.9 * 1640), Ecm = 22000 * Math.pow((35 + 8) / 10, 0.3);
    const nb = Math.max(1, (M.sec.nbPoutres || M.sec.bear.length || 1)), A = (M.sec.Aprefa > 0 ? M.sec.Aprefa / nb : 0.85), table = []; let Pm = 0, sDif = 0, nota = [];
    for (let i = 0; i < C_.n; i++) {
      const yA = C_.yA[i], yM = C_.yM[i], al = 2 * (yA - yM) / L2, Lc = L + 2 * 0.40 + (8 / 3) * (yA - yM) * (yA - yM) / L;   // longueur entre ancrages + surlongueurs de mise en tension
      const sM = s0 * Math.exp(-mu * (al + kk * L2)), ds = (s0 - sM) / L2, lam = Math.min(L2, Math.sqrt(ga * Ep / Math.max(1e-6, ds))), sA = s0 - 2 * ds * lam + ds * 0, sMg = lam < L2 ? sM : sM - (ga * Ep - ds * L2 * L2) / L2;
      const sc0 = C_.n * Ap1 * sMg / 1e6 / A, dEl = 0.5 * Ep / Ecm * sc0, sPi = sMg - dEl, dPr = sPi * 0.66 * 2.5 * Math.exp(9.1 * sPi / fpk) * Math.pow(500, 0.75 * (1 - sPi / fpk)) * 1e-5, dDf = (3e-4 * Ep + 0.8 * dPr + Ep / Ecm * 2 * sc0 * 0.7) / (1 + Ep / Ecm * C_.n * Ap1 / 1e6 / A * 1.2), sInf = sPi - dDf;
      Pm += Ap1 * sInf / 1000; sDif = dDf;
      table.push({ c: ['C' + (i + 1)].concat(xs.map((x) => { const t = 1 - x / L2; return f3(yM + (yA - yM) * t * t); })).concat([fr(Lc, 2), fr(sMg, 0), fr(sInf, 0), fr(Ap1 * sInf / 1000, 0)]) });
      if (i === 0) nota.push('Pertes (câble C1) : frottement σ = σ<sub>p0</sub> e<sup>−μ(α + kx)</sup>, μ = 0,19, k = 0,005 rad/m, α = ' + fr(al, 3) + ' rad → σ(L/2) = ' + fr(sM, 0) + ' MPa ; recul d’ancrage g = 6 mm, longueur d’influence λ = ' + fr(lam, 2) + ' m ; raccourcissement élastique ' + fr(dEl, 0) + ' MPa ; pertes différées (retrait, fluage, relaxation classe 2) ' + fr(dDf, 0) + ' MPa.');
    }
    const g = { L, hb: g0.hb, cab: C_, k: 5, xs };
    const R = { struct: 'cote', cab: true, geom: g, poutre: g0, bars: q.R.bars, params: Object.assign({}, F.DEFAULT_PARAMS), rows: [], recap: [], table,
      tabTitle: 'Tableau des câbles — ordonnées (m) aux sections S0 à S5 .', tabCols: [['Câble', 12]].concat(xs.map((x, j) => ['S' + j, 15])).concat([['L (m)', 15], ['σ<sub>pm0</sub> (MPa)', 20], ['σ<sub>p∞</sub> (MPa)', 20], ['P<sub>∞</sub> (kN)', 18]]),
      title: 'POUTRES — PLAN DE CÂBLAGE',
      nota: ['Câbles ' + C_.n + ' × ' + C_.unit + ' par poutre, acier T15S Y1860 (f<sub>pk</sub> = 1860 MPa, f<sub>p0,1k</sub> = 1640 MPa) ; A<sub>p</sub> = 12 × 150 = ' + Ap1 + ' mm² par câble, soit ' + (C_.n * Ap1) + ' mm² par poutre.', 'Gaines feuillard Ø' + Math.round(C_.dg * 1000) + ' ; injection au coulis de ciment après mise en tension.', 'Tension à l’ancrage σ<sub>p0</sub> = min(0,8 f<sub>pk</sub> ; 0,9 f<sub>p0,1k</sub>) = ' + fr(s0, 0) + ' MPa, soit P<sub>0</sub> = ' + fr(Ap1 * s0 / 1000, 0) + ' kN par câble ; mise en tension par les deux extrémités.', 'Tracé parabolique symétrique : y(x) = y<sub>M</sub> + (y<sub>A</sub> − y<sub>M</sub>)(1 − 2x/L)² ; L = ' + fr(L, 2) + ' m (longueur de la poutre).'].concat(nota).concat(['Force utile à mi-portée après toutes pertes : P<sub>∞</sub> = ' + fr(Pm, 0) + ' kN par poutre.', 'Ordre de mise en tension : câbles bas d’abord, symétriquement ; 50 % des câbles à 3 jours (f<sub>cm</sub> ≥ 25 MPa), solde à 7 jours.']).map((t) => t.replace(/<\/?su[bp]>/g, '')) };
    R.tabCols = R.tabCols.map(([t, w]) => [t.replace(/<\/?su[bp]>/g, ''), w]);
    return { F, R };
  }
  /* Plan de piquetage : axes d'appui (intersection avec l'axe du tracé) et axes des pieux, en coordonnées du tracé */
  function ferrPiq(M) {
    const F = FERRmod(M); if (!F || !F.piqScene || !C.xyAt) return null;
    const S = M.S, t = Object.assign({ pk0: 0, X0: 0, Y0: 0, G0: 100, R: 0 }, S.trace || {}), act = !!(S.trace && S.trace.actif), W = M.W || 10, bia = (S.biais || 100) * Math.PI / 200;
    const f3 = (v) => (Math.round(v * 1000) / 1000).toFixed(3), sup = [], table = []; let np = 0;
    M.supports.forEach((s) => {
      const pk = t.pk0 + s.x, A = C.xyAt(t, pk), th = A.G * Math.PI / 200, tx = [Math.sin(th), Math.cos(th)], nx = [Math.cos(th), -Math.sin(th)];
      const ax = [nx[0] * Math.sin(bia) + tx[0] * Math.cos(bia), nx[1] * Math.sin(bia) + tx[1] * Math.cos(bia)];   // axe de l'appui : normale tournée du biais (100 gr = droit)
      const at = (u, v) => [A.X + tx[0] * u + ax[0] * v, A.Y + tx[1] * u + ax[1] * v], hw = W / 2 + 1.5, q = { id: s.id, P: [A.X, A.Y], a1: at(0, -hw), a2: at(0, hw), nP: 'A' + s.id, pieux: [] };
      table.push({ c: ['A' + s.id, 'Axe de l’appui ' + s.id, f3(pk), f3(A.X), f3(A.Y), (Math.round(A.G * 10000) / 10000).toFixed(4)] });
      const fo = s.fo || {};
      if (fo.mode === 'pieux' && fo.n > 0) {
        const nr = fo.nr || 1, m = fo.m || Math.max(1, Math.round(fo.n / nr)), su = fo.s || 3, sv = fo.sy || 3;
        for (let i = 0; i < nr; i++) for (let j = 0; j < m; j++) { const u = (i - (nr - 1) / 2) * su, v = (j - (m - 1) / 2) * sv, P = at(u, v); np++;
          q.pieux.push({ P, D: fo.D || 1, n: String(np) }); table.push({ c: [String(np), 'Pieu Ø' + Math.round((fo.D || 1) * 100) + ' — appui ' + s.id, f3(pk + u), f3(P[0]), f3(P[1]), ''] }); }
      }
      sup.push(q);
    });
    const P0 = C.xyAt(t, t.pk0 - 12), P1 = C.xyAt(t, t.pk0 + M.Ltot + 12), axe = []; for (let k = 0; k <= 40; k++) { const Q = C.xyAt(t, t.pk0 - 12 + (M.Ltot + 24) * k / 40); axe.push([Q.X, Q.Y]); }
    const xs = axe.map((a) => a[0]).concat(sup.flatMap((q) => [q.a1[0], q.a2[0]])), ys = axe.map((a) => a[1]).concat(sup.flatMap((q) => [q.a1[1], q.a2[1]]));
    const ox = Math.min(...xs) - 5, oy = Math.min(...ys) - 5, g = { axe, sup, ox, oy, nord: [Math.max(...xs) - ox + 4, Math.max(...ys) - oy - 4], Ln: Math.max(4, M.Ltot / 40), Bext: Math.max(...xs) - ox, Hext: Math.max(...ys) - oy };
    const R = { struct: 'cote', piq: true, geom: g, params: Object.assign({}, F.DEFAULT_PARAMS), bars: [], rows: [], recap: [], table,
      tabTitle: 'Tableau de piquetage .', tabCols: [['Point', 12], ['Désignation', 44], ['PK', 18], ['X (m)', 22], ['Y (m)', 22], ['Gisement (gr)', 18]],
      title: 'PLAN DE PIQUETAGE', nota: [act ? 'Coordonnées en mètres dans le système du tracé (origine X0 = ' + f3(t.X0) + ', Y0 = ' + f3(t.Y0) + ', gisement ' + t.G0 + ' gr au PK ' + f3(t.pk0) + ').' : 'Repère local : origine à l’axe de C0, gisement de l’axe 100 gr ; à rattacher au système général par le géomètre.',
        'Points A : intersection de l’axe de chaque appui avec l’axe de l’ouvrage ; points 1, 2, … : axes des pieux.', 'Biais des appuis : ' + fr(S.biais || 100, 1) + ' gr.', 'Tolérances d’implantation : ± 2 cm en plan, ± 1 cm en altitude.', 'Implantation à contrôler contradictoirement avant exécution.'] };
    return { F, R };
  }
  const appComps = (sp, M) => {   // bossages (un par appareil) et butées transversales (2 par appui)
    const L = (sp.lines || []).find((ln) => ln.app && ln.app.a), nb = (sp.lines || []).reduce((a, ln) => a + (ln.nb || M.sec.bear.length), 0);
    const out = [{ grp: 'BUTÉES', struct: 'butee', g: { lb: 0.80, bb: 0.60, hb: 0.60, n: 2 }, mult: 1 }];
    if (L) out.push({ grp: 'BOSSAGES ET DIFFUSION', struct: 'boss', g: { a: L.app.a / 1000, b: L.app.b / 1000, n: nb }, mult: 1 });
    out.push({ grp: 'BOSSAGES DE VÉRINAGE', struct: 'boss', verin: true, g: { a: 0.20, b: 0.20, n: Math.max(2, nb) }, mult: 1 });
    return out;
  };
  function ferrPiles(M) {
    const F = FERRmod(M), sp = pileRef(M); if (!F || !F.STRUCTURES || !F.STRUCTURES.chev || !sp || !sp.geo) return null;
    const G = sp.geo, ch = G.ch, fu = G.fut; if (!ch || !fu || !(ch.L > 0)) return null;
    const L = ch.L, xs = (fu.pos || fu.xl || [0]).map((x) => Math.round((x + L / 2) * 1000) / 1000), xa = M.sec.bear.map((x) => Math.round((x + L / 2) * 1000) / 1000), R = reacApp(sp);
    const circ = fu.D > 0 && fu.sec !== 'rect', nF = fu.n || 1;   // colonnes circulaires ; sinon fût rectangulaire (voile, marteau, V / Y) : D = épaisseur, b = longueur
    const gF = circ ? { D: fu.D, H: fu.H || G.H } : { D: fu.e || fu.a || fu.D || fu.b || 1, b: fu.L || fu.bb || fu.b || fu.bw || 1, rect: true, H: fu.H || G.H };
    const comps = [];
    const sc = semComp(F, sp, circ ? fu.D : 1.2, xs); if (sc) comps.push(sc);   // ordre des plans KLE : semelle, fût, chevêtre, butées, bossages
    comps.push({ grp: circ ? 'FÛTS' : 'FÛT', struct: 'fut', g: Object.assign(gF, { Ned: (sp.elu || 0) / Math.max(1, nF) }), mult: nF },
      { grp: 'CHEVÊTRE', struct: 'chev', g: { b: ch.b, h: ch.h, L, xs, xa, R }, mult: 1 });
    appComps(sp, M).forEach((q) => comps.push(q));
    const nP = M.supports.filter((x) => x.kind === 'pile').length;
    const Rr = multiR(F, 'piles', comps, M, nP); Rr.title = 'PILES — FERRAILLAGE'; Rr.sp = sp; return { F, R: Rr };
  }
  function ferrCulees(M) {
    const F = FERRmod(M), sp = M.supports.find((x) => x.kind === 'culee'); if (!F || !F.STRUCTURES || !F.STRUCTURES.gg || !sp || !sp.geo) return null;
    const G = sp.geo, so = G.sommier, co = G.colonnes; if (!so || !(so.L > 0)) return null;
    const L = so.L, xs = co && co.pos ? co.pos.map((x) => Math.round((x + L / 2) * 1000) / 1000) : [L / 2], xa = M.sec.bear.map((x) => Math.round((x + L / 2) * 1000) / 1000), R = reacApp(sp);
    const comps = [];
    { const sc0 = semComp(F, sp, (co && co.D) || 1.2, xs); if (sc0) comps.push(sc0); }   // ordre des plans KLE : semelle, fût, sommier, garde-grève, corbeau, butées, bossages
    const comps2 = [{ grp: 'SOMMIER', struct: 'chev', g: { b: so.b, h: so.h, L, xs, xa, R }, mult: 1 },
      { grp: 'GARDE-GRÈVE', grpOf: (b) => (b.grp === 'CORBEAU' ? 'CORBEAU' : 'GARDE-GRÈVE'), struct: 'gg', g: { egg: G.egg || 0.30, hgg: G.hgg || 1.5, Lgg: L, dDT: (G.dt && G.dt.e) || 0.30 }, mult: 1 }];
    if (co && co.n) comps.push({ grp: 'COLONNES', struct: 'fut', g: co.section === 'rect' ? { D: co.b || co.D, b: co.D || co.b, rect: true, H: co.H || 4, Ned: (sp.elu || 0) / co.n } : { D: co.D || co.b, H: co.H || 4, Ned: (sp.elu || 0) / co.n }, mult: co.n });
    else if (G.mur && G.mur.H > 0.3) comps.push({ grp: 'MUR DE FRONT', struct: 'fut', g: { D: G.mur.e, b: G.mur.L || L, rect: true, H: G.mur.H, Ned: sp.elu || 0 }, mult: 1 });
    comps2.forEach((q) => comps.push(q)); appComps(sp, M).forEach((q) => comps.push(q));
    const nC = M.supports.filter((x) => x.kind === 'culee').length;
    const Rr = multiR(F, 'culees', comps, M, nC); Rr.title = 'CULÉES — FERRAILLAGE'; Rr.sp = sp; return { F, R: Rr };
  }
  function ferrPieux(M) {
    const F = FERRmod(M), Ps = M.supports.filter((x) => x.fo && x.fo.mode === 'pieux'); if (!F || !F.STRUCTURES || !F.STRUCTURES.pieu || !Ps.length) return null;
    const f = Ps.slice().sort((a, b) => (b.fo.Npieu || 0) - (a.fo.Npieu || 0))[0].fo, nTot = Ps.reduce((a, x) => a + (x.fo.n || 0), 0);
    const comps = [{ grp: 'PIEU Ø' + Math.round(f.D * 100), struct: 'pieu', g: { D: f.D, Lp: f.Lp, Ned: 1.35 * (f.Npieu || 0) }, mult: 1, params: { cPieu: 0.07 } }];
    const Rr = multiR(F, 'pieux', comps, M, nTot); Rr.title = 'PIEUX — FERRAILLAGE'; Rr.nTot = nTot; return { F, R: Rr };
  }
  /* Têtes de dalots / cadres en U (plan KLE « TÊTE — FERRAILLAGE ») : radier de tête, voiles, parafouille. M : modèle cadre (cadreCompute). */
  function ferrTete(M) {
    const F0 = FERRmod(M), S0 = M.S, c0 = S0.cadre, t0 = c0 && c0.tete;
    if (F0 && F0.STRUCTURES && F0.STRUCTURES.murT && t0 && t0.type === 'aile') {   // murs en aile : murs de soutènement en T (hauteur côté ouvrage), 4 murs
      const G = M.geo || {}, H1 = Math.max(1, (G.H1 || 3)), g = { H: Math.round((H1 + (t0.es || 0.6)) * 100) / 100, hs: t0.es || 0.6, e0: t0.e || 0.30, fa: 0.05, fv: 0, p: Math.min(0.8, (t0.B || 3) * 0.2), B: t0.B || 3, L: Math.min(12, t0.La || 6), beta: 0, tn: 0.5, q: 1, beche: false, biseau: false };
      const R = F0.compute('murT', g, { norme: S0.normeBA || 'EC2', blocs: 4 }, (S0.ferrOver && S0.ferrOver.tete) || {}); R.struct = 'aile'; R.La = t0.La; R.H2 = t0.H2;
      R.bars.forEach((b) => { b.grp = /^Voile|Filants voile|Fourchette|Étriers voile|Renfort de pied/.test(b.role) ? 'VOILE' : 'SEMELLE'; });
      const R2 = withAdd(F0, R, (S0.ferrAdd || {}).tete); R2.struct = 'aile'; R2.La = t0.La; R2.H2 = t0.H2; return { F: F0, R: R2 };
    }
    const F = F0, S = S0, c = c0, t = t0; if (!F || !F.STRUCTURES || !F.STRUCTURES.tete || !t || t.type !== 'U' || c.type === 'portique') return null;
    const G = M.geo || {}, er = c.er || 0.25, H1 = Math.max(0.5, (G.H1 || (c.H + c.et + er)) - er), H2 = Math.max(0.3, Math.min(H1, t.H2 || 1.0));
    const g = { Wi: Math.round((G.Wt || 4) * 1000) / 1000, e: t.e || 0.25, er, H1: Math.round(H1 * 1000) / 1000, H2, La: t.La || 3, hp: t.para ? (t.hp || 0.8) : 0, ret: t.ret || 0 };
    const R = F.compute('tete', g, { cTete: 0.04, norme: S.normeBA || 'EC2', blocs: 2 }, (S.ferrOver && S.ferrOver.tete) || {}); R.struct = 'tete';
    { const R2 = withAdd(F, R, (S.ferrAdd || {}).tete); R2.struct = 'tete'; return { F, R: R2 }; }
  }
  /* Appareils d'appui & joints de chaussée (plan KLE « APP & JOINTS ») : tableau des appareils par appui, détails des types, bossages, joints. */
  function ferrApp(M) {
    const F = FERRmod(M); if (!F || !F.appScene) return null;
    const T = [], types = {};
    M.supports.forEach((sp) => (sp.lines || []).forEach((ln) => { const ap = ln.app; if (!ap || !ap.a) return; T.push({ id: sp.id, side: ln.side, nb: ln.nb || M.sec.bear.length, des: ap.des, R: ln.Rb || 0, sig: ap.sigma || 0, dm: ap.dm3 }); const k = ap.des; if (!types[k]) types[k] = { a: ap.a, b: ap.b, nf: ap.nf, t: 10, des: ap.des, n: 0 }; types[k].n += ln.nb || M.sec.bear.length; }));
    if (!T.length) return null;
    const Lt = M.Ltot || M.supports[M.supports.length - 1].x, mods = (M.S.tablier && M.S.tablier.modules) || null;
    const Ld = Lt / 2, u = Math.round(Ld * 1000 * (1e-5 * 70 + 3e-4)), souffle = Math.max(20, Math.ceil(u / 10) * 10);
    const jtype = souffle <= 50 ? 'Joint à hiatus (revêtement amélioré)' : souffle <= 100 ? 'Joint à peigne en porte-à-faux' : 'Joint à peigne / à lamelles';
    const R = { struct: 'app', rows: [], recap: F.recap([]), bars: [], params: Object.assign({}, F.DEFAULT_PARAMS, { norme: M.S.normeBA }), geom: {}, table: T, types: Object.values(types), joint: { souffle, type: jtype, u, Ld: Math.round(Ld * 100) / 100 } };
    return { F, R };
  }
  /* Corniche & garde-corps (plan KLE « CORNICHE & GC ») : corniche préfabriquée (éléments de 1,00 m), ferraillage ; garde-corps type. */
  function ferrCorniche(M) {
    const F = FERRmod(M); if (!F || !F.STRUCTURES || !F.STRUCTURES.corn || M.S.usage === 'rail') return null;
    const Lt = (M.Ltot || 30) + 2 * (M.dab || 0.6), n = 2 * Math.ceil(Lt / 1.0);
    const R = F.compute('corn', { Le: 1.0 }, { cCorn: 0.025, norme: M.S.normeBA, blocs: n }, (M.S.ferrOver && M.S.ferrOver.corn) || {}); R.struct = 'corn'; R.nEl = n;
    { const R2 = withAdd(F, R, (M.S.ferrAdd || {}).corn); R2.struct = 'corn'; R2.nEl = n; return { F, R: R2 }; }
  }
  /* Dalots : plan de détails (joint entre éléments, barbacanes, protection aval) et plan coté (points d'implantation), comme les plans KLE PK7 08 et 09. */
  function cadreDetails(M, kind) {
    const F = FERRmod(M); if (!F || !F.detJointScene) return null;
    const S = M.S, c = S.cadre, G = M.geo || {}, t = c.tete || {}, W = Math.round((G.Wt || 4) * 100) / 100, L = Math.round(((c.Lo || 10)) * 100) / 100, La = t.type === 'aucune' ? 0 : (t.La || 3);
    const R = { struct: kind, rows: [], recap: F.recap([]), bars: [], params: Object.assign({}, F.DEFAULT_PARAMS), geom: {} };
    if (kind === 'cote') {
      const ev = t.type === 'U' ? Math.tan((t.ev || 0) * Math.PI / 200) * La : t.type === 'aile' ? Math.tan((t.ang || 15) * Math.PI / 200) * La : 0, r2 = (v) => Math.round(v * 100) / 100;
      const P = [['A', 0, 0], ['B', L, 0], ['C', L, W], ['D', 0, W]].concat(La > 0 ? [['E', -La, -ev], ['F', -La, W + ev], ['G', L + La, -ev], ['H', L + La, W + ev]] : []).map(([id, x, y]) => ({ id, x: r2(x), y: r2(y) }));
      R.geom = { W, L, La, pts: P, tetes: La > 0 ? [[[0, 0], [-La, -ev], [-La, W + ev], [0, W]], [[L, 0], [L + La, -ev], [L + La, W + ev], [L, W]]] : [] };
      R.table = P.map((q) => ({ c: [q.id, fr(q.x, 2), fr(q.y, 2), q.id <= 'D' ? 'Angle du cadre' : 'Extrémité de tête'] }));
      R.tabCols = [['Point', 14], ['X (m)', 20], ['Y (m)', 20], ['Désignation', 46]]; R.tabTitle = 'Tableau d’implantation (repère local) .';
    }
    return { F, R };
  }
  function coffrageList(M) {
    const L = [['cof:tablier', C.cofTablier && C.cofTablier(M, 'centr') ? 'Coffrage tablier — travées de rive' : 'Coffrage tablier']];
    if (C.cofTablier && C.cofTablier(M, 'centr')) L.push(['cof:tablier2', 'Coffrage tablier — travées centrales']);
    if (M.supports.some((x) => x.kind === 'pile')) L.push(['cof:piles', 'Coffrage piles']);
    M.supports.filter((x) => x.kind === 'culee').forEach((c) => L.push(['cof:' + c.id, 'Coffrage culée ' + c.id]));
    if (M.T.famille === 'dalle' && FERRmod(M)) L.push(['cof:ferdalle', 'Ferraillage tablier']);
    if (M.T.famille === 'poutres' && M.sec.info && M.sec.info.btab && FERRmod(M)) L.push(['cof:ferpoutre', 'Ferraillage poutres'], ...(M.S.tablier.type === 'VIPP' ? [['cof:cablage', 'Plan de câblage']] : []), ['cof:ferhourdis', 'Ferraillage hourdis'], ['cof:ferentretoise', 'Ferraillage entretoises']);
    if (FERRmod(M) && M.supports.some((x) => x.kind === 'culee' && x.geo && x.geo.dt && x.geo.dt.L > 0)) { if (M.supports.some((x) => (x.lines || []).some((ln) => ln.app && ln.app.a))) L.push(['cof:app', 'Appareils d’appui & joints']); if (M.S.usage !== 'rail') L.push(['cof:corniche', 'Corniche & GC']); } { if (pileRef(M)) L.push(['cof:ferpiles', 'Ferraillage piles']); L.push(['cof:ferculees', 'Ferraillage culées']); } L.push(['cof:ferdt', 'Ferraillage DT']);
    if (FERRmod(M) && M.supports.some((x) => x.kind === 'culee' && x.geo && x.geo.retours && x.geo.retours.mode && x.geo.retours.mode !== 'aucun' && x.geo.retours.L > 0.5)) L.push(['cof:fermr', 'Ferraillage MR']);
    if (FERRmod(M) && M.supports.some((x) => x.fo && x.fo.mode === 'pieux')) L.push(['cof:ferpieux', 'Ferraillage pieux']);
    if (FERRmod(M) && ['poutres', 'dalle'].includes(M.T.famille)) L.push(['cof:equip', 'Équipements — détails']);
    if (FERRmod(M) && C.xyAt) L.push(['cof:piquetage', 'Plan de piquetage']);
    return L;
  }
  function coffrageSVG(M, which, opt) {
    opt = opt || {};
    if (which === 'ferdalle') { const q = ferrDalle(M); return q ? ferrSheetSVG(M, q.F, q.R, opt) : ''; }
    if (which === 'ferentretoise') { const q = ferrEntretoise(M); return q ? ferrSheetSVG(M, q.F, q.R, opt) : ''; }
    if (which === 'ferdt') { const q = ferrDT(M); return q ? ferrSheetSVG(M, q.F, q.R, opt) : ''; }
    if (which === 'fermr') { const q = ferrMR(M); return q ? ferrSheetSVG(M, q.F, q.R, opt) : ''; }
    if (which === 'ferpiles') { const q = ferrPiles(M); return q ? ferrSheetSVG(M, q.F, q.R, opt) : ''; }
    if (which === 'ferculees') { const q = ferrCulees(M); return q ? ferrSheetSVG(M, q.F, q.R, opt) : ''; }
    if (which === 'corniche') { const q = ferrCorniche(M); return q ? ferrSheetSVG(M, q.F, q.R, opt) : ''; }
    if (which === 'app') { const q = ferrApp(M); return q ? ferrSheetSVG(M, q.F, q.R, opt) : ''; }
    if (which === 'equip') { const q = ferrEquip(M); return q ? ferrSheetSVG(M, q.F, q.R, opt) : ''; }
    if (which === 'cablage') { const q = ferrCab(M); return q ? ferrSheetSVG(M, q.F, q.R, opt) : ''; }
    if (which === 'piquetage') { const q = ferrPiq(M); return q ? ferrSheetSVG(M, q.F, q.R, opt) : ''; }
    if (which === 'ferpieux') { const q = ferrPieux(M); return q ? ferrSheetSVG(M, q.F, q.R, opt) : ''; }
    if (which === 'ferhourdis') { const q = ferrHourdis(M); return q ? ferrSheetSVG(M, q.F, q.R, opt) : ''; }
    if (which === 'ferpoutre') { const q = ferrPoutre(M); return q ? ferrSheetSVG(M, q.F, q.R, opt) : ''; }
    return withFmt(opt, () => coffrageSVG_(M, which, opt));
  }
  function coffrageSVG_(M, which, opt) {
    opt = opt || {};
    const S = M.S, ct = S.cartouche || {}, cart = [FX1 - 210, FY1 - 297, 210, 297];
    const piles = M.supports.filter((x) => x.kind === 'pile');
    const pid = piles.length ? piles.map((p) => [p, piles.filter((q) => Math.abs(q.H - p.H) < 0.01).length]).sort((a, b) => b[1] - a[1] || b[0].H - a[0].H)[0][0].id : null;
    /* vue en plan dessinée avec l'axe transversal vertical → tournée d'un quart de tour pour être alignée sous la coupe transversale (comme sur les plans) */
    const rot = (sc) => {
      if (!sc) return sc;
      const R_ = (q) => [q[1], -q[0]];
      const P = sc.P.map((q) => {
        q = Object.assign({}, q);
        if (q.k === 'poly') q.pts = q.pts.map(R_);
        else if (q.k === 'dim') { q.a = R_(q.a); q.b = R_(q.b); if (q.dir === 'h') q.dir = 'v'; else { q.dir = 'h'; q.off = -q.off; } }
        else if (q.k === 'brk') { q.a = R_(q.a); q.b = R_(q.b); }
        else if (q.k === 'text' || q.k === 'title') q.p = R_(q.p);
        return q;
      });
      let x0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      P.forEach((q) => { if (q.k === 'poly') q.pts.forEach((v) => { x0 = Math.min(x0, v[0]); x1 = Math.max(x1, v[0]); y1 = Math.max(y1, v[1]); }); });
      P.forEach((q) => { if (q.k === 'title') q.p = [(x0 + x1) / 2, y1 + 2.4]; });
      return Object.assign({}, sc, { P });
    };
    const fixed = (sc, t) => sc ? () => (t ? Object.assign({}, sc, { P: sc.P.map((q) => (q.k === 'title' ? Object.assign({}, q, { s: t, sub: q.sub && q.sub.replace(/1\/\d+/, '1/50') }) : q)) }) : sc) : null;
    let Lc = [], Rc = [], top = null, titre = '', sous = '', kle = false;
    if (which === 'tablier' || which === 'tablier2') {
      titre = 'TABLIER — COFFRAGE';
      if (C.cofTablier && C.cofTablier(M, 'centr')) titre = which === 'tablier2' ? 'TABLIER DES TRAVÉES CENTRALES' : 'TABLIER DES TRAVÉES DE RIVE'; sous = S.tablier.type + (S.tablier.jumeaux ? ' — 2 tabliers jumelés' : '');
      top = ['cv', (e) => C.planScene(M, { ech: e }), 'trace'];
      Lc = [['ct', (e) => C.secScene(M, { ech: e, part: 'tablier', titre: 'COUPE TRANSVERSALE EN TRAVEE' }), 'tablier']];
      if (C.poutreScene && C.poutreScene(M, {})) Rc = [['cb1', (e) => C.poutreScene(M, { ech: e, where: 'appui' }), 'section'], ['cb2', (e) => C.poutreScene(M, { ech: e, where: 'travee' }), 'section']];
    } else {
      const id = which === 'piles' ? pid : which, sp = M.supports.find((x) => x.id === id); if (!sp) return '';
      const D = C.supScenes(M, id) || {}, isC = sp.kind === 'culee', fo = sp.fo || {};
      titre = isC ? 'CULÉES — COFFRAGE' : 'PILES — COFFRAGE';
      sous = isC ? 'Culée ' + id : (piles.length > 1 ? 'Piles ' + piles.map((p) => p.id).join(', ') : 'Pile ' + id);
      const KP = !isC && C.cofPile ? C.cofPile(M, id) : null, KC = isC && C.cofCulee ? C.cofCulee(M, id) : null;
      if (KC) { kle = true;   // planche des culées : disposition et vues des plans KLE 0004 pl1 / pl2
        Lc = [['ct', (e) => C.secScene(M, { ech: e, part: 'culee', id, titre: 'COUPE TRANSVERSALE' }), id]].concat(KC.cp ? [['cp', () => KC.cp, id]] : [], [['cs', () => KC.som, id]]);
        Rc = [['cl', () => KC.cl, id]].concat(KC.mre ? [['cm', () => KC.mre, id]] : []).concat(D.mrt ? [['cn', () => D.mrt, id]] : []);
      } else if (KP) {   // planche des piles : disposition et vues du plan KLE 0003
        Lc = [['ct', (e) => C.secScene(M, { ech: e, part: 'pile', id, titre: 'COUPE TRANSVERSALE' }), id], ['cp', () => KP.cf, id], ['cs', () => KP.som, id]];
        Rc = [['cl', () => KP.cl, id]];
      } else {
      Lc = [['ct', (e) => C.secScene(M, { ech: e, part: isC ? 'culee' : 'pile', id, titre: 'COUPE TRANSVERSALE' }), id],
        D.pl && ['cp', fixed(rot(D.pl), isC ? (fo.mode === 'pieux' && !(fo.e > 0) ? 'COUPE SUR PIEUX' : 'COUPE SUR FUTS') : 'COUPE SUR FUTS'), id],
        D.top && ['cs', fixed(rot(D.top), (isC ? 'SOMMIER' : 'CHEVETRE') + ' : VUE EN PLAN'), id]].filter(Boolean);
      Rc = [D.lo && ['cl', fixed(D.lo, 'COUPE LONGITUDINALE'), id], isC && D.mr && ['cm', fixed(D.mr), id]].filter(Boolean);
      }
    }
    let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SW} ${SH}" width="${SW}mm" height="${SH}mm" role="img" class="sheet">`
      + `<style>.sheet text{font-family:'Arial Narrow','Segoe UI',Arial,sans-serif;fill:#14171f}</style>`
      + `<rect x="0" y="0" width="${SW}" height="${SH}" style="fill:#fff;stroke:none"/>` + R(FX0, FY0, FX1 - FX0, FY1 - FY0, 'fill:none;stroke:#1e1e1e;stroke-width:1');
    const topN = cart[1] - GAP, nb = notaBlock(S.nota, cart[0], cart[2], TXC.n), nh = nb ? Math.min(nb.h, topN - FY0) : 0;
    if (nb) s += `<clipPath id="nclipc"><rect x="${cart[0]}" y="${topN - nh}" width="${cart[2]}" height="${nh}"/></clipPath><g clip-path="url(#nclipc)">${nb.draw(topN - nh)}</g>` + R(cart[0], topN - nh, cart[2], nh, 'fill:none;stroke:#1e1e1e;stroke-width:.5');
    s += okImg(ct.img) ? reserveA4(cart, ct.img) : `<g data-tag="projet">` + R(cart[0], cart[1], 210, 297, 'fill:#fff;stroke:#1e1e1e;stroke-width:.7')
      + T(cart[0] + 105, cart[1] + 148, titre, { fs: 10, a: 'middle', ls: '.04em' }) + T(cart[0] + 105, cart[1] + 160, sous, { fs: 6.5, a: 'middle' }) + '</g>';
    s += fmtTag(cart);
    const X0 = FX0 + 4, X1 = cart[0] - GAP - 4, Y0 = FY0 + 4, Y1 = FY1 - 4, AW = X1 - X0;
    const size = (mk, id, e) => { const sc = mk(e); if (!sc) return [0, 0]; const svg = C.toSVG(sc, { scale: K * 1000 / e, kp: K, pad: 2 * K, id, dims: opt.dims !== false, txt: TXC, tgap: opt.tgap }); const vb = svg.match(/viewBox="([^"]+)"/)[1].split(/\s+/).map(Number); return [vb[2] / K, vb[3] / K]; };
    const put = (mk, id, tag, e, x, y, w, h) => { s += place(mk, [x, y, w, h], [e], id, opt, tag).svg; };
    const KT = (which === 'tablier' || which === 'tablier2') && C.cofTablier ? C.cofTablier(M, which === 'tablier2' ? 'centr' : 'rive') : null;
    const KD = which === 'tablier' && C.cofDalle ? C.cofDalle(M) : null;
    if (KD) { const ex = dalleKLE(M, KD, { X0, X1, Y0, Y1, put, size }); return s + ex + '</svg>'; }
    if (KT) { const ex = tablierKLE(M, KT, which === 'tablier2', { X0, X1, Y0, Y1, cart, topN: topN - nh, opt, put, size }); return s + ex + '</svg>'; }
    let yTop = Y0;
    if (top) {   // vue en plan du tablier sur toute la largeur
      const eT = ECH.long.find((e) => { const [w, h] = size(top[1], top[0], e); return w <= AW && h <= 0.3 * (Y1 - Y0); }) || 500;
      const [w, h] = size(top[1], top[0], eT); put(top[1], top[0], top[2], eT, X0 + (AW - w) / 2, Y0 + 6, w, h); yTop = Y0 + 6 + h + 3 * GAP;
    }
    const AH = Y1 - yTop;
    const col = (arr, e) => { const q = arr.map(([id, mk]) => size(mk, id, e)); return [Math.max(0, ...q.map((v) => v[0])), q.reduce((a, v) => a + v[1], 0), q]; };
    // rangement en colonnes : les vues sont empilées dans l'ordre (coupe transversale, coupes en plan, coupe longitudinale, murs en retour),
    // une nouvelle colonne commence quand la hauteur est atteinte ; échelle la plus grande qui tient, jamais en dessous du 1/50
    const pack = (items, e) => {
      const cols = []; let cur = null;
      items.forEach((it) => { const [w, h] = size(it[1], it[0], e); if (!cur || cur.h + (cur.items.length ? GAP * 3 : 0) + h > AH) { cur = { w: 0, h: 0, items: [] }; cols.push(cur); } cur.h += (cur.items.length ? GAP * 3 : 0) + h; cur.w = Math.max(cur.w, w); cur.items.push([it, w, h]); });
      return cols;
    };
    const all = Lc.concat(Rc), ok = (cols) => cols.reduce((a, c) => a + c.w, 0) + 4 * GAP * (cols.length - 1) <= AW && cols.every((c) => c.h <= AH);
    let e = 50, cols = pack(all, 50);
    for (const e_ of (which === 'tablier' ? [] : [20, 25, 30, 40])) { const c_ = pack(all, e_); if (ok(c_)) { e = e_; cols = c_; break; } }
    if (REC && which !== 'tablier' && !kle && !ok(cols)) REC.push({ id: 'ovf', e: 9999, fit: false });   // le contenu déborde : format supérieur
    if (which === 'tablier') {   // coupe du tablier et poutres : chacune à son échelle (poutres au 1/20)
      const eL = ECH.sec.find((e_) => { const a = col(Lc, e_), b = col(Rc, 20); return a[0] + b[0] + 6 * GAP <= AW && a[1] <= AH; }) || 50;
      const a = col(Lc, eL), b = col(Rc, 20), gh = Rc.length ? (AW - a[0] - b[0]) / 3 : (AW - a[0]) / 2;
      const stack = (arr, e_, x, w, q) => { const tot = q.reduce((t, v) => t + v[1], 0), g = Math.max(GAP, (AH - tot) / (arr.length + 1)); let y = yTop + Math.max(0, (AH - tot - g * (arr.length - 1)) / 2); arr.forEach(([id, mk, tag], k) => { put(mk, id, tag, e_, x + (w - q[k][0]) / 2, y, q[k][0], q[k][1]); y += q[k][1] + g; }); };
      stack(Lc, eL, X0 + gh, a[0], a[2]); if (Rc.length) stack(Rc, 20, X0 + 2 * gh + a[0], b[0], b[2]);
      return s + '</svg>';
    }
    if (kle) {   // culées KLE : colonne gauche (coupe transversale, coupe sur pieux/fûts, sommier) ; à droite, en rangée en haut : coupe longitudinale, mur en retour
      const a = col(Lc, 50), q = Rc.map(([id, mk]) => size(mk, id, 50));
      const g0 = Math.max(1.5 * GAP, Math.min(3 * GAP, (AH - a[1]) / (Lc.length - 1)), (AH - a[1]) / (Lc.length + 1));
      let y = yTop + Math.max(0, (AH - a[1] - g0 * (Lc.length - 1)) / 2);
      const RW = AW - a[0] - 4 * GAP, rows = []; let cur = null;
      Rc.forEach((it, k) => { const [w, h] = q[k]; if (!cur || cur.w + 4 * GAP + w > RW) { cur = { w: 0, h: 0, items: [] }; rows.push(cur); } cur.w += (cur.items.length ? 4 * GAP : 0) + w; cur.h = Math.max(cur.h, h); cur.items.push([it, w, h]); });
      const gx = Math.max(4 * GAP, (AW - a[0] - Math.max(0, ...rows.map((r) => r.w))) / 3);
      if (REC && (a[0] + Math.max(0, ...rows.map((r) => r.w)) + 8 * GAP > AW || a[1] + g0 * (Lc.length - 1) > AH || rows.reduce((t, r) => t + r.h + 6 * GAP, 6) > AH)) REC.push({ id: 'ovf', e: 9999, fit: false });
      const xL = X0 + gx; Lc.forEach(([id, mk, tag], k) => { put(mk, id, tag, 50, xL + (a[0] - a[2][k][0]) / 2, y, a[2][k][0], a[2][k][1]); y += a[2][k][1] + g0; });
      let yr = yTop + 6; const xR0 = xL + a[0] + gx;
      rows.forEach((r) => { const gi = r.items.length > 1 ? Math.max(4 * GAP, (X1 - xR0 - (r.w - 4 * GAP * (r.items.length - 1)) - gx / 2) / (r.items.length - 1)) : 0; let x = xR0;
        r.items.forEach(([it, w, h]) => { put(it[1], it[0], it[2], 50, x, yr, w, h); x += w + gi; }); yr += r.h + 6 * GAP; });
      return s + '</svg>';
    }
    const tw = cols.reduce((a, c) => a + c.w, 0), gx = Math.max(4 * GAP, (AW - tw) / (cols.length + 1));
    let x = X0 + Math.max(0, (AW - tw - gx * (cols.length - 1)) / 2);
    cols.forEach((c) => {
      const g = c.items.length > 1 ? Math.max(3 * GAP, (AH - c.items.reduce((a, v) => a + v[2], 0)) / (c.items.length + 1)) : 0;
      let y = yTop + Math.max(0, (AH - c.items.reduce((a, v) => a + v[2], 0) - g * (c.items.length - 1)) / 2);
      c.items.forEach(([it, w, h]) => { put(it[1], it[0], it[2], e, x + (c.w - w) / 2, y, w, h); y += h + g; });
      x += c.w + gx;
    });
    return s + '</svg>';
  }

  /* ───────── CADRES, PORTIQUES, DALOTS : plan de coffrage d'ensemble (disposition du plan KLE PI RN1, PL2I Zenata) ─────────
     vue en plan à gauche, coupe longitudinale A-A en haut à droite, coupe transversale B-B en bas à droite,
     élévation du mur de tête, coupe type des murs et détail du corbeau dans la colonne du cartouche, NOTA, cartouche A4. */
  function cadreSVG(M, opt) { opt = opt || {}; return withFmt(opt, () => cadreSVG_(M, opt)); }
  function cadreSVG_(M, opt) {
    opt = opt || {};
    const S = M.S, ct = S.cartouche || {}, cart = [FX1 - 210, FY1 - 297, 210, 297], V = C.cadreScenes(M);
    const nota = S.nota || ['Les cotes sont exprimées en mètres, sauf indication contraire.', 'Béton : ' + (S.hyp.beton || 'C30/37') + ' ; aciers ' + (S.hyp.acier || 'HA FeE500') + '.',
      'Toute paroi en contact avec le sol est à badigeonner.', 'Les arêtes vues seront chanfreinées à 2 cm × 2 cm.', 'Fonds de fouille à réceptionner par le laboratoire.'].concat(M.S.cadre.nL > 1 ? ['Joints de dilatation équipés de waterstop.'] : []).join('\n');
    let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SW} ${SH}" width="${SW}mm" height="${SH}mm" role="img" class="sheet">`
      + `<style>.sheet text{font-family:'Arial Narrow','Segoe UI',Arial,sans-serif;fill:#14171f}</style>`
      + `<rect x="0" y="0" width="${SW}" height="${SH}" style="fill:#fff;stroke:none"/>` + R(FX0, FY0, FX1 - FX0, FY1 - FY0, 'fill:none;stroke:#1e1e1e;stroke-width:1');
    const topN = cart[1] - GAP, nb = notaBlock(nota, cart[0], cart[2], TXC.n), nh = nb ? Math.min(nb.h, topN - FY0) : 0;
    if (nb) s += `<clipPath id="nclipk"><rect x="${cart[0]}" y="${topN - nh}" width="${cart[2]}" height="${nh}"/></clipPath><g clip-path="url(#nclipk)">${nb.draw(topN - nh)}</g>` + R(cart[0], topN - nh, cart[2], nh, 'fill:none;stroke:#1e1e1e;stroke-width:.5');
    s += okImg(ct.img) ? reserveA4(cart, ct.img) : `<g data-tag="projet">` + R(cart[0], cart[1], 210, 297, 'fill:#fff;stroke:#1e1e1e;stroke-width:.7')
      + T(cart[0] + 105, cart[1] + 140, 'PLAN DE COFFRAGE', { fs: 10, a: 'middle', ls: '.04em' }) + T(cart[0] + 105, cart[1] + 152, M.T.nom + ' — ' + fr(S.cadre.O, 2) + ' × ' + fr(S.cadre.H, 2) + ' m', { fs: 6.5, a: 'middle' })
      + T(cart[0] + 105, cart[1] + 162, S.projet.ouvrage || S.projet.nom || '', { fs: 5, a: 'middle' }) + '</g>';
    s += fmtTag(cart);
    const X0 = FX0 + 4, X1 = cart[0] - GAP - 4, Y0 = FY0 + 4, Y1 = FY1 - 4, AW = X1 - X0, AH = Y1 - Y0;
    const SL = [20, 25, 50, 75, 100, 125, 150, 200, 250, 300, 400, 500, 750, 1000, 1250, 1500, 2000, 2500];
    const from = (e0) => SL.filter((e) => e >= e0);
    const go = (make, box, scales, id, tag) => { if (!make(scales[0])) return 0; const r = place((e) => make(e), box, scales, id, opt, tag); s += r.svg; return r.ech; };
    /* première mise en page, comme sur les plans : coupe longitudinale en haut, vue en plan dessous (même échelle, axes alignés),
       coupe transversale à droite ; chaque vue à la plus grande échelle normalisée qui tient, pour remplir la planche */
    const wl = 0.55 * AW, xr = X0 + wl + 3 * GAP, wr = X1 - xr;
    const pr = placePair((e) => V.cl(M, { ech: e }), [X0, Y0, wl, 0.40 * AH], (e) => quarter(V.vp(M, { ech: e })), [X0, Y0 + 0.40 * AH + GAP, wl, 0.60 * AH - GAP], from(20), opt, [['kl', 'cl'], ['kv', 'vp']]);
    s += pr.svg;
    go((e) => V.ct(M, { ech: e }), [xr, Y0, wr, AH], from(20), 'kt', 'ct');
    const small = [[V.el, from(20), 'ke'], [V.cm, from(20), 'km'], [V.dt, from(20), 'kd']].filter(([f]) => f(M, { ech: 50 }));
    if (small.length) { const y0 = Y0, hh = (topN - nh - GAP - y0) / small.length; small.forEach(([f, sc, id], k) => go((e) => f(M, { ech: e }), [cart[0], y0 + k * hh, 210, hh - GAP], sc, id, id)); }
    return s + '</svg>';
  }

  /* ───────── PLAN DE FERRAILLAGE (dalots, cadres fermés) — mêmes principes que le plan de coffrage :
     format automatique A0/A1/A2 (ou imposé), écritures NF EN ISO 3098-0, titres au-dessus des vues, vues déplaçables (mise en page),
     NOTA et cartouche A4 en bas à droite, format en bas à droite du cartouche.
     F : moteur de ferraillage (window.FERR / ferraillage/*.js), R : résultat F.compute('dalot', …). */
  function ferrSheetSVG(M, F, R, opt) { opt = opt || {}; return withFmt(opt, () => ferrSheetSVG_(M, F, R, opt)); }
  function ferrSheetSVG_(M, F, R, opt) {
    const S = M.S, ct = S.cartouche || {}, cart = [FX1 - 210, FY1 - 297, 210, 297], g = R.geom, p = R.params, POU = R.struct === 'poutre', HOU = R.struct === 'hourdis', ENT = R.struct === 'entretoise', DTS = R.struct === 'dt', MRS = R.struct === 'mr', MUL = R.struct === 'multi', TET = R.struct === 'tete', APP = R.struct === 'app', COR = R.struct === 'corn', AIL = R.struct === 'aile', DET = R.struct === 'det', COT = R.struct === 'cote', DAL = R.struct === 'dalle' || POU || HOU || ENT || DTS || MRS || MUL || APP || COR;
    const nota = DET ? ['Les cotes sont exprimées en mètres, sauf indication contraire.', 'Joints de dilatation entre éléments : waterstop PVC, polystyrène 2 cm, mastic élastomère en parement.', 'Barbacanes PVC Ø 100 dans les voiles des têtes, maille 2 × 2 m, filtre en gravier sous géotextile.', 'Protection aval : enrochements sur géotextile anti-contaminant, longueur ≥ 3 m.', 'Toute paroi en contact avec le sol est à badigeonner (2 couches de bitume).'].join('\n') : COT && R.nota ? R.nota.join('\n') : COT ? ['Coordonnées dans le repère local de l’ouvrage : origine au point A, X le long de l’axe hydraulique, Y transversal.', 'Les coordonnées générales (Lambert) et les altitudes du fil d’eau sont reportées du plan topographique et du profil en long.', 'Tolérances d’implantation : ± 2 cm en plan, ± 1 cm en altitude.'].join('\n') : AIL ? ['Les cotes sont exprimées en mètres, sauf indication contraire.', 'Aciers HA FeE500 ; règlement ' + (p.norme === 'BAEL' ? 'BAEL 91 révisé 99' : 'Eurocode 2') + ' (mandrins, crochets).', 'Murs en aile calculés comme murs de soutènement en T, à la hauteur côté ouvrage (' + fr(g.H - g.hs, 2) + ' m) ; ferraillage conservé jusqu’à l’about (' + fr(R.H2 || 0, 2) + ' m).', 'Nomenclature pour un mur en aile ; 4 murs pour l’ouvrage (2 têtes).', 'Longueur d’un mur : ' + fr(R.La || g.L, 2) + ' m' + ((R.La || 0) > g.L ? ' (plots de ' + fr(g.L, 2) + ' m)' : '') + '.', 'Ferraillage à justifier par la note de calcul.'].join('\n') : COR ? ['Les cotes sont exprimées en mètres, sauf indication contraire.', 'Corniche préfabriquée en béton C35/45, éléments de 1,00 m ; ' + R.nEl + ' éléments pour l’ouvrage (deux rives).', 'Aciers HA FeE500 ; enrobage 2,5 cm.', 'Attentes de liaison scellées dans la contre-corniche coulée en place.', 'Joints entre éléments : 1 cm, mastic élastomère.', 'Garde-corps métallique galvanisé, montants tous les 1,50 m, platines scellées.'].join('\n') : APP ? ['Appareils d’appui en élastomère fretté de type B (NF EN 1337-3), G = 0,9 MPa ; frettes acier S235 de 3 mm.', 'Désignation : a × b (mm) ; n feuillets × (t + ts) mm.', 'Bossages inférieurs et supérieurs en béton frettés (2 nappes de frettes HA12) ; débord ≥ 5 cm autour de l’appareil.', 'Joints de chaussée aux abouts : longueur dilatable ' + fr(R.joint.Ld, 2) + ' m ; variation d’ouverture ≈ ' + R.joint.u + ' mm (ΔT ± 35 °C, retrait et fluage) ; souffle retenu ' + R.joint.souffle + ' mm.', 'Type : ' + R.joint.type + ' ; pose après réglage des appareils, selon la notice du fournisseur.', 'Réactions : valeurs ELU de la descente de charges (Composer).'].join('\n') : TET ? ['Les cotes sont exprimées en mètres, sauf indication contraire.', 'Aciers HA FeE500 ; règlement ' + (p.norme === 'BAEL' ? 'BAEL 91 révisé 99' : 'Eurocode 2') + ' (mandrins, crochets).', 'Enrobage : 4 cm.', 'Nomenclature pour une tête ; 2 têtes (amont et aval) pour l’ouvrage.', 'Voiles en console sur le radier : poussée des terres (Ka = 0,33) + surcharge 10 kN/m².', '* : longueur moyenne (voiles de hauteur variable).', 'Ferraillage à justifier par la note de calcul.'].join('\n') : MUL ? ['Les cotes sont exprimées en mètres, sauf indication contraire.', 'Aciers HA FeE500 ; règlement ' + (p.norme === 'BAEL' ? 'BAEL 91 révisé 99' : 'Eurocode 2') + ' (mandrins, crochets).', 'Enrobages : 4 cm (élévations), 5 cm (semelles), 7 cm (pieux).', 'Nomenclature pour un appui ; « d’éléments » : nombre d’appuis de l’ouvrage.', R.key === 'pieux' ? 'Cerces renforcées sur 2 D en tête ; ' + ((R.bars[0] && R.bars[0].nTu) || 3) + ' tubes d’auscultation sonique par pieu (Ø 50/60) fixés à la cage.' : 'Chevêtre / sommier : réactions ELU des appareils d’appui ; consoles au-delà des fûts de rive.', 'Les attentes des fûts sont ancrées dans la semelle (retour 0,40) et dans le chevêtre.', 'Ferraillage à justifier par la note de calcul.'].join('\n') : MRS ? ['Les cotes sont exprimées en mètres, sauf indication contraire.', 'Aciers HA FeE500 ; règlement ' + (p.norme === 'BAEL' ? 'BAEL 91 révisé 99' : 'Eurocode 2') + ' (mandrins, crochets).', 'Enrobage : 4 cm.', 'Nomenclature pour un mur en retour ; ' + (g.nMR || 4) + ' murs pour l’ouvrage.', 'Mur en retour suspendu : poussée des terres (Ka = 0,33) + surcharge 10 kN/m² + 20 kN en bout ; Mh = ' + fr(1.35 * 0.33 * (20 * (g.A / g.L) / 2 + 10) * (g.A / g.L) * g.L * g.L / 2 + 1.5 * 20 * g.L, 1) + ' kN·m (ELU).', 'Les aciers horizontaux sont ancrés au-delà de la reprise de bétonnage (RB) dans le garde-grève / sommier.', '* : longueur moyenne (arase biaise).'].join('\n') : DTS ? ['Les cotes sont exprimées en mètres, sauf indication contraire.', 'Aciers HA FeE500 ; règlement ' + (p.norme === 'BAEL' ? 'BAEL 91 révisé 99' : 'Eurocode 2') + ' (mandrins, crochets).', 'Enrobage : 5 cm.', 'Nomenclature pour une dalle de transition ; ' + (g.nDT || 2) + ' dalles pour l’ouvrage.', 'DT sur appuis simples (corbeau du garde-grève / remblai) ; aciers porteurs d’après M ELU = (1,35 g + 1,5 q) L² / 8 = ' + fr((1.35 * (25 * g.e + 20 * (g.hr || 0)) + 1.5 * 70) * g.Ld * g.Ld / 8, 1) + ' kN·m/m (q = 70 kN/m², remblai ' + fr(g.hr || 0, 2) + ' m).', 'Goujons DX32 scellés dans le corbeau.'].join('\n') : ENT ? ['Les cotes sont exprimées en mètres, sauf indication contraire.', 'Aciers HA FeE500 ; règlement ' + (p.norme === 'BAEL' ? 'BAEL 91 révisé 99' : 'Eurocode 2') + ' (mandrins, crochets).', 'Enrobage : 3 cm.', 'Nomenclature pour une entretoise ; ' + g.nE + ' entretoises d’about pour l’ouvrage.',
      'Aciers inférieurs dimensionnés pour le vérinage du tablier (réaction ELU d’une poutre).', 'Ferraillage à justifier par la note de calcul.'].join('\n') : HOU ? ['Les cotes sont exprimées en mètres, sauf indication contraire.', 'Aciers HA FeE500 ; règlement ' + (p.norme === 'BAEL' ? 'BAEL 91 révisé 99' : 'Eurocode 2') + ' (mandrins, crochets).', 'Enrobage : 3 cm.', 'Recouvrements : ' + p.recouv + ' Ø ; barres de ' + p.lmax + ' m au plus (coupures alternées).',
      'Hourdis coulé en place sur prédalles participantes ; dallette de continuité sur les piles.', 'Les abscisses X sont mesurées depuis l’about gauche du tablier.', 'Ferraillage à justifier par la note de calcul (flexion locale de l’hourdis).'].join('\n') : POU ? ['Les cotes sont exprimées en mètres, sauf indication contraire.', 'Aciers HA FeE500 ; règlement ' + (p.norme === 'BAEL' ? 'BAEL 91 révisé 99' : 'Eurocode 2') + ' (mandrins, crochets).', 'Enrobage : ' + Math.round((p.cPoutre || 0.03) * 100) + ' cm.',
      'Recouvrements : ' + p.recouv + ' Ø.', 'Nomenclature pour une poutre de ' + fr(g.Lp, 2) + ' m (' + g.nP + ' poutres par travée, ' + g.nT + ' travée(s)).', 'Étriers d’après l’effort tranchant ELU par poutre ; ' + (g.kind === 'PPBA' ? 'aciers principaux d’après le moment ELU par poutre (lits arrêtés sur l’épure).' : 'flexion reprise par la précontrainte (plan de câblage).'), 'Ferraillage à justifier par la note de calcul.'].join('\n') : DAL ? ['Les cotes sont exprimées en mètres, sauf indication contraire.', 'Aciers HA FeE500 ; règlement ' + (p.norme === 'BAEL' ? 'BAEL 91 révisé 99' : 'Eurocode 2') + ' (mandrins, crochets).', 'Enrobage : ' + Math.round((p.cTab || 0.04) * 100) + ' cm.',
      'Recouvrements : ' + p.recouv + ' Ø ; barres de ' + p.lmax + ' m au plus (coupures alternées).', 'Les abscisses X sont mesurées depuis l’about gauche du tablier.', g.prec ? 'Dalle précontrainte : flexion longitudinale reprise par la précontrainte (plan de câblage) ; aciers passifs longitudinaux minimaux (peau, chapeaux sur appuis), à vérifier avec la note de calcul.' : 'Aciers dimensionnés sur l’enveloppe ELU des moments (Composer) ; ferraillage à justifier par la note de calcul.'].join('\n') : ['Les cotes sont exprimées en mètres, sauf indication contraire.', 'Aciers HA FeE500 ; règlement ' + (p.norme === 'BAEL' ? 'BAEL 91 révisé 99' : 'Eurocode 2') + ' (mandrins, crochets).', 'Enrobages : ' + Math.round(p.cTerre * 100) + ' cm au contact des terres, ' + Math.round(p.cAutre * 100) + ' cm ailleurs.',
      'Recouvrements : ' + p.recouv + ' Ø.'].concat(g.biaisReel && g.biaisReel < 70 ? ['Biais prononcé (' + fr(g.biaisReel, 1) + ' gr < 70 gr) : ferraillage droit (perpendiculaire à l’axe) ; triangles d’extrémité ferraillés en droit ; bords libres renforcés sur une bande de 1,00 m selon le biais, section doublée (groupe RENFORTS DE BIAIS).'] : []).concat(R.bars.some((b) => b.grp === 'MURETTES') ? ['Murettes d’extrémité : retenue du remblai au-dessus de l’ouverture et fixation du garde-corps ; cadres HA12 au pas des filants.'] : []).concat(g.biais && g.biais < 99.99 ? ['Ouvrage biais (' + fr(g.biais, 1) + ' gr) : aciers transversaux parallèles aux têtes, espacements mesurés le long de l’axe ; largeurs de la coupe B-B mesurées suivant les têtes.'] : [], [ 'Ferraillage à justifier par la note de calcul.', p.blocs > 1 ? 'Nomenclature pour ' + p.blocs + ' plots identiques.' : 'Nomenclature pour un plot.']).join('\n');
    let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SW} ${SH}" width="${SW}mm" height="${SH}mm" role="img" class="sheet">`
      + `<style>.sheet text{font-family:'Arial Narrow','Segoe UI',Arial,sans-serif;fill:#14171f}</style>`
      + `<rect x="0" y="0" width="${SW}" height="${SH}" style="fill:#fff;stroke:none"/>` + R_(FX0, FY0, FX1 - FX0, FY1 - FY0, 'fill:none;stroke:#1e1e1e;stroke-width:1');
    const FPn = M.S.ferrPar, fm = (v) => String(Math.round(v * 1000) / 10).replace('.', ',') + ' cm';
    const nota0 = !FPn || DET || COT ? nota : nota.split('\n').map((l) => (/^Enrobages? :/i.test(l) ? 'Enrobages : ' + fm(FPn.c) + ' (élévations), ' + fm(FPn.cf) + ' (fondations, parements au contact des terres).' : /^Recouvrements?/i.test(l) && FPn.recouv ? 'Recouvrements et scellements : ' + FPn.recouv + ' Ø, sauf indication contraire.' : l)).join('\n');
    const notaF = /recouvrement|scellement/i.test(nota0) || DET || COT ? nota0 : (() => { const A = nota0.split('\n'), k = A.findIndex((x) => /enrobage/i.test(x)); if (k < 0 && FPn) A.splice(1, 0, 'Enrobages : ' + fm(FPn.c) + ' (élévations), ' + fm(FPn.cf) + ' (fondations).'); const k2 = A.findIndex((x) => /enrobage/i.test(x)); A.splice(k2 >= 0 ? k2 + 1 : A.length, 0, 'Recouvrements et scellements : ' + ((FPn && FPn.recouv) || 50) + ' Ø, sauf indication contraire.'); return A.join('\n'); })();   // KLE : toujours préciser enrobage et recouvrement
    const phi = S.biais || 100, sB = Math.sin(phi * Math.PI / 200), notaB = phi < 99.5 && (R.struct === 'dalle' || POU || HOU || ENT || DTS || R.cab) ? notaF + '\n' + (R.struct === 'dalle' || HOU || DTS ? (phi >= 70 ? 'Ouvrage biais (φ = ' + fr(phi, 1) + ' gr) : aciers longitudinaux parallèles à l’axe, aciers transversaux parallèles aux lignes d’appui ; longueurs des aciers transversaux mesurées le long des têtes (× 1/sin φ = ' + fr(1 / sB, 3) + ').' : 'Biais prononcé (φ = ' + fr(phi, 1) + ' gr < 70 gr) : aciers transversaux perpendiculaires à l’axe, renforts de bord libre et des angles obtus.') : POU || R.cab ? 'Abouts biais (φ = ' + fr(phi, 1) + ' gr) : about coupé parallèlement à la ligne d’appui ; longueurs mesurées sur l’axe de la poutre, décalage d’about entre poutres de rive ' + fr((M.W - 1) / Math.tan(phi * Math.PI / 200), 2) + ' m.' : 'Entretoises biaises : longueurs mesurées le long des lignes d’appui (× 1/sin φ = ' + fr(1 / sB, 3) + ').') : notaF;
    const topN = cart[1] - GAP, nb = notaBlock(notaB, cart[0], cart[2], TXC.n), nh = nb ? Math.min(nb.h, topN - FY0) : 0;
    if (nb) s += `<clipPath id="nclipf"><rect x="${cart[0]}" y="${topN - nh}" width="${cart[2]}" height="${nh}"/></clipPath><g clip-path="url(#nclipf)">${nb.draw(topN - nh)}</g>` + R_(cart[0], topN - nh, cart[2], nh, 'fill:none;stroke:#1e1e1e;stroke-width:.5');
    s += (okImg(ct.img) ? reserveA4(cart, ct.img) : `<g data-tag="projet">` + R_(cart[0], cart[1], 210, 297, 'fill:#fff;stroke:#1e1e1e;stroke-width:.7')
      + T(cart[0] + 105, cart[1] + 140, DET ? 'PLAN DE DÉTAILS' : COT ? (R.title || 'PLAN COTÉ — IMPLANTATION') : AIL ? 'TÊTES — MURS EN AILE — FERRAILLAGE' : COR ? 'CORNICHE & GARDE-CORPS' : APP ? 'APPAREILS D’APPUI & JOINTS' : TET ? 'TÊTE — FERRAILLAGE' : MUL ? R.title : MRS ? 'MURS EN RETOUR — FERRAILLAGE' : DTS ? 'DALLES DE TRANSITION — FERRAILLAGE' : ENT ? 'ENTRETOISES — FERRAILLAGE' : HOU ? 'HOURDIS — FERRAILLAGE' : POU ? 'POUTRES — FERRAILLAGE' : DAL ? 'TABLIER — FERRAILLAGE' : 'PLAN DE FERRAILLAGE', { fs: 10, a: 'middle', ls: '.04em' }) + T(cart[0] + 105, cart[1] + 152, DAL || R.piq || R.cab || R.equ ? S.tablier.type + ' — travées ' + trvTxt(S.travees) + ' m' : M.T.nom + ' — ' + fr(S.cadre.O, 2) + ' × ' + fr(S.cadre.H, 2) + ' m', { fs: 6.5, a: 'middle' })
      + T(cart[0] + 105, cart[1] + 162, S.projet.ouvrage || S.projet.nom || '', { fs: 5, a: 'middle' }) + '</g>') + fmtTag(cart);
    const X0 = FX0 + 4, X1 = cart[0] - GAP - 4, Y0 = FY0 + 4, Y1 = FY1 - 4, AW = X1 - X0, AH = Y1 - Y0;
    // ── nomenclature et récapitulatif (tableaux en mm papier), colonne de droite ──
    const n_ = TXC.n;
    const grpOf = (r) => { if (DAL || TET || AIL) { const b = R.bars.find((q) => q.id === r.barId); return b ? b.grp : ''; } const k = parseInt(r.barId, 10); return k < 10 || k >= 30 ? (g.sems ? 'Semelles' : 'Radier') : k < 20 ? 'Piédroits' : 'Traverse'; };
    const appTab = () => {   // tableau des appareils d'appui / d'implantation (à la place de la nomenclature)
      const n = TXC.n, rh = n * 1.9, cols = R.tabCols || [['Appui', 16], ['Côté', 11], ['Nombre', 14], ['Désignation (a × b ; n(t + ts))', 58], ['R ELU / app. (kN)', 26], ['σm (MPa)', 18]], W = cols.reduce((a, c) => a + c[1], 0) * n / 2.5;
      const k = W / cols.reduce((a, c) => a + c[1], 0); let x = 0, out = `<text x="${W / 2}" y="${n * 1.4}" font-size="${n * 1.25}" text-anchor="middle">${R.tabTitle || 'Tableau des appareils d’appui .'}</text>`, y = n * 2.2;
      out += `<rect x="0" y="${y}" width="${W}" height="${rh * (R.table.length + 1)}" fill="none" stroke="#1e1e1e" stroke-width=".5"/>`;
      cols.forEach(([t, w]) => { out += `<text x="${x + w * k / 2}" y="${y + rh * 0.65}" font-size="${n * 0.8}" text-anchor="middle">${t}</text>`; x += w * k; if (x < W - 0.1) out += `<line x1="${x}" y1="${y}" x2="${x}" y2="${y + rh * (R.table.length + 1)}" stroke="#1e1e1e" stroke-width=".3"/>`; });
      R.table.forEach((r, i) => { const yy = y + rh * (i + 1); out += `<line x1="0" y1="${yy}" x2="${W}" y2="${yy}" stroke="#1e1e1e" stroke-width=".3"/>`; let xx = 0; (r.c || [r.id, r.side === 'G' ? 'gauche' : r.side === 'D' ? 'droit' : '—', r.nb, r.des, fr(r.R, 0), fr(r.sig, 1)]).forEach((v, j) => { out += `<text x="${xx + cols[j][1] * k / 2}" y="${yy + rh * 0.65}" font-size="${n * 0.85}" text-anchor="middle">${String(v).replace(/&/g, '&amp;')}</text>`; xx += cols[j][1] * k; }); });
      const H = y + rh * (R.table.length + 1) + n;
      return { svg: out, w: W, h: H };
    };
    const tab = (x0, y0) => { if (DET) return { svg: '', h: 0, w: 0 }; if (APP || COT) { const K_ = appTab(); return { svg: `<g data-tag="nomenclature" transform="translate(${x0.toFixed(2)} ${y0.toFixed(2)})">${K_.svg}</g>`, h: K_.h, w: K_.w }; } const K_ = F.nomenKLE(R.rows, R.recap, { n: n_, t: TXC.t, grp: grpOf, blocs: p.blocs, unit: AIL ? 'murs' : COR ? 'éléments' : TET ? 'têtes' : MUL ? (R.key === 'pieux' ? 'pieux' : R.key === 'piles' ? 'piles' : 'culées') : 'plots' }); return { svg: `<g data-tag="nomenclature" transform="translate(${x0.toFixed(2)} ${y0.toFixed(2)})">${K_.svg}</g>`, h: K_.h, w: K_.w }; };
    const tb0 = tab(0, 0), xt = X1 - tb0.w;
    s += tab(xt, Y0).svg;
    // ── vues ferraillées (moteur FERR) : rendues en unités du moteur, texte au corps normalisé, placées comme les vues du coffrage ──
    const kmm = TXC.n / 11;   // mm papier par unité du moteur (texte nominal du moteur : 11)
    const view = (build, titre) => (e) => {
      const sp = (1000 / e) / kmm, sc = build(1 / sp); if (!sc) return null;
      const inner = F.toSVG(sc, sp, { pad: 4 }), vb = inner.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/), W = +vb[1], H = +vb[2];
      const tbh = (TXC.t + TXC.n * 1.6) / kmm + (opt.tgap != null ? opt.tgap : 8) / kmm;   // bande du titre, au-dessus du dessin
      const body = inner.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
      const ttl = `<g class="vtitle" data-a="${(W / 2).toFixed(2)} ${(-tbh + TXC.t / kmm).toFixed(2)}"><text x="${(W / 2).toFixed(2)}" y="${(-tbh + TXC.t / kmm).toFixed(2)}" font-size="${(TXC.t / kmm).toFixed(2)}" text-anchor="middle" data-l="titre">${esc(titre)}</text><text x="${(W / 2).toFixed(2)}" y="${(-tbh + (TXC.t + TXC.n * 1.35) / kmm).toFixed(2)}" font-size="${(TXC.n / kmm).toFixed(2)}" text-anchor="middle" data-l="echelle">Ech:1/${e}</text></g>`;
      return { vb: [0, -tbh, W, H + tbh], body: ttl + `<g font-family="Arial, sans-serif">${body}</g>`, wmm: W * kmm, hmm: (H + tbh) * kmm };
    };
    const putV = (mk, box, scales, id, tag) => {
      const [bx, by, bw, bh] = box, ov = (opt.mise && opt.mise[id]) || {};
      if (ov.e) scales = [ov.e];
      let best = null;
      for (const e of scales) { const q = mk(e); if (!q) return; best = Object.assign({ e }, q); if (q.wmm <= bw && q.hmm <= bh) break; }
      const fit_ = !!ov.e || (best.wmm <= bw && best.hmm <= bh), w = fit_ ? best.wmm : bw, h = fit_ ? best.hmm : bh;
      const x = bx + (bw - w) / 2 + (ov.dx || 0), y = by + (bh - h) / 2 + (ov.dy || 0);
      if (REC) REC.push({ id, e: best.e, fit: fit_, user: !!ov.e });
      const svg = `<svg x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" viewBox="${best.vb.map((v) => v.toFixed(2)).join(' ')}" preserveAspectRatio="xMidYMid meet" overflow="visible" class="zone" data-tag="${tag}" data-vid="${id}" data-ech="${best.e}"><rect x="${best.vb[0]}" y="${best.vb[1]}" width="${best.vb[2]}" height="${best.vb[3]}" style="fill:transparent;stroke:none"/>${best.body}</svg>`;
      s += rot(svg, ov.r, x, y, w, h, best.vb);
    };
    const SC = [10, 20, 25, 50, 75, 100, 125, 150, 200];
    const wv = Math.max(80, xt - X0 - 3 * GAP);
    // DT et MR : vues à gauche de la nomenclature (bande haute), puis sur toute la largeur libre sous la nomenclature, jusqu'au NOTA / cartouche
    const yN = Y0 + Math.min(tb0.h, 0.6 * AH) + GAP, wB = cart[0] - GAP - X0, hB = Y1 - yN;
    if (DET) {   // trois détails, en grille
      const c = S.cadre, t = c.tete || {}, w3 = (X1 - X0) / 2;
      putV(view((u) => F.detJointScene({ e: c.er }, u), 'JOINT ENTRE ÉLÉMENTS : COUPE'), [X0, Y0, w3 - GAP, AH * 0.48], [5, 10, 20], 'dj', 'ferrT');
      putV(view((u) => F.detBarbacaneScene({ e: t.e || 0.25 }, u), 'BARBACANE DANS LES VOILES : COUPE'), [X0 + w3, Y0, w3, AH * 0.48], [5, 10, 20], 'db', 'ferrT');
      putV(view((u) => F.detProtectionScene({ er: c.er, hp: t.hp || 0.8, Lp: 3 }, u), 'PROTECTION AVAL (ENROCHEMENTS) : COUPE'), [X0, Y0 + AH * 0.5, wB, AH * 0.5], [10, 20, 25, 50], 'dp', 'ferrT');
      return s + '</svg>';
    }
    if (COT) {
      if (R.equ) {   // remblai technique | étanchéité, gargouille (et voie ballastée)
        const hA = (Y1 - Y0) * (R.rail ? 0.55 : 1); putV(view((u) => F.remblaiScene(g, u), 'REMBLAI TECHNIQUE — COUPE TYPE'), [X0, Y0, wv * 0.5 - GAP, hA], [50, 75, 100, 150, 200], 'eR', 'ferrT');
        putV(view((u) => F.etanchScene(g, u), 'ÉTANCHÉITÉ ET ' + (R.rail ? 'PROTECTION' : 'CHAUSSÉE') + ' — COUPE'), [X0 + wv * 0.5, Y0, wv * 0.5, hA * 0.5 - GAP], [5, 10, 20, 25, 50], 'eE', 'ferrT');
        putV(view((u) => F.gargouilleScene(g, u), 'GARGOUILLE — COUPE'), [X0 + wv * 0.5, Y0 + hA * 0.5, wv * 0.5, hA * 0.5], [5, 10, 20, 25], 'eG', 'ferrT');
        if (R.rail) putV(view((u) => F.voieBallastScene({ e: g.e, B: 4.5 }, u), 'VOIE BALLASTÉE — DEMI-COUPE TRANSVERSALE'), [X0, Y0 + hA + GAP, wv, Y1 - Y0 - hA - GAP], [20, 25, 50, 75], 'eV', 'ferrT');
      }
      else if (R.cab) {   // demi-élévation dilatée, puis about (ancrages)
        const H1 = (Y1 - Y0) * 0.55; putV(view((u) => F.cabScene(g, u), 'POUTRE — DEMI-ÉLÉVATION : TRACÉ DES CÂBLES'), [X0, Y0, wv, H1], [25, 50, 75, 100, 125, 200], 'cb', 'ferrL');
        putV(view((u) => F.poutreAboutScene(R.poutre, R.bars, u), 'ABOUT : ANCRAGES ET FRETTAGE'), [X0, Y0 + H1 + GAP, wv * 0.5, Y1 - Y0 - H1 - GAP], [20, 25, 50], 'ca', 'ferrL');
      }
      else if (R.piq) {   // vue d'ensemble, puis détail d'une culée et d'une pile (numéros des pieux lisibles)
        const H1 = (Y1 - Y0) * (g.sup.some((q) => q.pieux.length) ? 0.42 : 1); putV(view((u) => F.piqScene(g, u), 'VUE EN PLAN — POINTS DE PIQUETAGE'), [X0, Y0, wv, H1], [200, 250, 500, 750, 1000, 1500, 2000, 2500], 'pq', 'ferrP');
        const det = [g.sup.find((q) => /^C/.test(q.id) && q.pieux.length), g.sup.find((q) => /^P/.test(q.id) && q.pieux.length)].filter(Boolean);   // détails cotés des appuis sur pieux
        det.forEach((q, i) => { const pts = [q.a1, q.a2].concat(q.pieux.map((k) => k.P)), xs = pts.map((a) => a[0]), ys = pts.map((a) => a[1]), ox = Math.min(...xs) - 4, oy = Math.min(...ys) - 4;
          const gd = { axe: [[Math.min(...xs) - 3, q.P[1] + (Math.min(...xs) - 3 - q.P[0]) * (g.axe[1][1] - g.axe[0][1]) / ((g.axe[1][0] - g.axe[0][0]) || 1)], [Math.max(...xs) + 3, q.P[1] + (Math.max(...xs) + 3 - q.P[0]) * (g.axe[1][1] - g.axe[0][1]) / ((g.axe[1][0] - g.axe[0][0]) || 1)]], sup: [q], ox, oy, det: true };
          putV(view((u) => F.piqScene(gd, u), 'DÉTAIL — ' + (/^C/.test(q.id) ? 'CULÉE ' : 'PILE ') + q.id), [X0 + i * wv / det.length, Y0 + H1 + GAP, wv / det.length - GAP, Y1 - Y0 - H1 - GAP], [50, 75, 100, 125, 200], 'pd' + i, 'ferrP'); });
      }
      else putV(view((u) => F.planCoteScene(g, u), 'VUE EN PLAN — POINTS D’IMPLANTATION'), [X0, yN, wB, hB], [50, 75, 100, 125, 150, 200], 'pc', 'ferrP');
      return s + '</svg>';
    }
    if (AIL) {   // mur en aile : coupe type ferraillée, coupe longitudinale de la semelle, vue en plan (moteur « mur en T »)
      putV(view((u) => F.ferraillageScene('murT', g, R.bars, p, u), 'MUR EN AILE : COUPE TYPE'), [X0, Y0, wv * 0.55, Math.max(yN - Y0 - GAP, 0.5 * AH)], [10, 20, 25, 50], 'hA', 'ferrT');
      const y1 = Math.max(yN, Y0 + 0.5 * AH + GAP);
      try { putV(view((u) => F.longiScene('murT', g, R.bars, p, u), 'COUPE LONGITUDINALE A-A'), [X0, y1, wB, Y1 - y1], [20, 25, 50, 75], 'hV', 'ferrL'); } catch (e) { /* vue facultative */ }
      return s + '</svg>';
    }
    if (COR) {   // corniche : coupe ferraillée, élévation d'un élément ; garde-corps type en élévation
      putV(view((u) => F.ferraillageScene('corn', g, R.bars, p, u), 'CORNICHE PRÉFABRIQUÉE : COUPE'), [X0, Y0, wv * 0.4, Math.max(yN - Y0 - GAP, 0.35 * AH)], [2.5, 5, 10], 'kc', 'ferrT');
      putV(view((u) => F.memberElevScene([[0, 0], [g.Le, 0], [g.Le, 0.72], [0, 0.72]], R.bars, u, { bbox: [0, 0, g.Le, 0.72] }), 'CORNICHE : ÉLÉVATION D’UN ÉLÉMENT'), [X0 + wv * 0.4, Y0, wv * 0.6, Math.max(yN - Y0 - GAP, 0.35 * AH)], [5, 10, 20], 'ke2', 'ferrL');
      const y1 = Math.max(yN, Y0 + 0.35 * AH + GAP);
      putV(view((u) => F.gcScene({ type: 'S8', H: 1.0 }, u), 'GARDE-CORPS : ÉLÉVATION TYPE'), [X0, y1, wB, Y1 - y1], [10, 20, 25], 'kg', 'ferrP');
      return s + '</svg>';
    }
    if (APP) {   // joint de chaussée à gauche du tableau ; types d'appareils (vue en plan, coupe, bossages) sur une rangée sous le tableau
      const ty = R.types.slice(0, 4), w1 = wB / Math.max(1, ty.length);
      putV(view((u) => F.jointScene({ souffle: R.joint.souffle, type: R.joint.type, h: 0.6 }, u), 'JOINT DE CHAUSSÉE : COUPE AU DROIT DE L’ABOUT'), [X0, Y0, wv, Math.max(yN - Y0 - GAP, 0.3 * AH)], [5, 10, 20, 25], 'jc', 'ferrT');
      const y1 = Math.max(yN, Y0 + 0.3 * AH + GAP);
      ty.forEach((t, k) => putV(view((u) => F.appScene(t, u), 'APPAREIL ' + t.des + ' (' + t.n + ' u.)'), [X0 + k * w1, y1, w1 - GAP, Y1 - y1], [2, 2.5, 5, 10, 20], 'ap' + k, 'ferrT'));
      return s + '</svg>';
    }
    if (TET) {   // tête en U : coupe transversale A-A, radier (vue en plan), voile (élévation), parafouille (élévation) — plan KLE PK7+130
      const W = g.W, er = g.er, La = g.La, H1 = er + g.H1, H2 = er + g.H2;
      putV(view((u) => F.ferraillageScene('tete', g, R.bars, p, u), 'COUPE TRANSVERSALE A-A'), [X0, Y0, wv * 0.5 - GAP, yN - Y0 - GAP], [10, 20, 25, 50], 'hA', 'ferrT');
      putV(view((u) => F.memberElevScene([[0, 0], [La, 0], [La, H2], [0, H1]], R.bars.filter((b) => b.grp === 'VOILES'), u, { bbox: [0, 0, La, H1], top: [[0, H1], [La, H2]], ghost: [[[-0.5, 0], [0, 0], [0, H1 + 0.2], [-0.5, H1 + 0.2]]] }), 'VOILE — ÉLÉVATION'), [X0 + wv * 0.5, Y0, wv * 0.5, yN - Y0 - GAP], [20, 25, 50], 'hV', 'ferrL');
      putV(view((u) => F.semPlanScene({ B: W, L: La, cols: [] }, R.bars, u), 'RADIER — NAPPES SUPÉRIEURE ET INFÉRIEURE (VUE EN PLAN)'), [X0, yN, wB * 0.5 - GAP, hB], [20, 25, 50], 'hR', 'ferrP');
      if (g.hp > 0) putV(view((u) => F.memberElevScene([[0, -g.hp], [W, -g.hp], [W, er], [0, er]], R.bars.filter((b) => b.elP).map((b) => Object.assign({}, b, { el: b.elP })), u, { bbox: [0, -g.hp, W, er] }), 'PARAFOUILLE — ÉLÉVATION'), [X0 + wB * 0.5, yN, wB * 0.5, hB], [20, 25, 50], 'hP', 'ferrL');
      if (REC && tb0.h > AH) REC.push({ id: 'tab', e: 9999, fit: false });
      return s + '</svg>';
    }
    if (MUL && (R.key === 'piles' || R.key === 'culees')) {   // plans KLE : coupes d'ensemble transversale et longitudinale, fût, semelle, bossages, butées
      const by = (st) => R.comps.find((c) => c.struct === st && !c.verin), cS = by('sem'), cF = by('fut'), cC = by('chev'), cG = by('gg'), cB = by('boss'), cT = by('butee'), cV = R.comps.find((c) => c.verin);
      const e = cS ? cS.geom.e : 0, H = cF ? cF.geom.H : 0, Lc = cC.geom.L, hC = cC.geom.h, bC = cC.geom.b, D = cF ? cF.geom.D : 0, nm = R.key === 'piles' ? 'PILE' : 'CULÉE';
      const rect = (w, h) => [[0, 0], [w, 0], [w, h], [0, h]];
      const trans = (u) => {
        const parts = [{ ol: rect(Lc, hC), bars: cC.bars.map((b) => Object.assign({}, b, { noTag: true })), dx: 0, dy: e + H }];
        if (cF) (cC.geom.xs || [Lc / 2]).forEach((x, i) => parts.push({ ol: rect(D, H), bars: cF.bars.map((b) => Object.assign({}, b, { noTag: i > 0 })), dx: x - D / 2, dy: e }));
        if (cS) parts.push({ ol: rect(cS.geom.L, e), bars: cS.bars.map((b) => Object.assign({}, b, { noTag: true })), dx: (Lc - cS.geom.L) / 2, dy: 0 });
        if (cG) parts.push({ ol: rect(Lc, cG.geom.hgg), bars: [], dx: 0, dy: e + H + hC });
        return F.assembleElev(parts, u, { axes: (cC.geom.xa || []).map((x) => [[x, e + H + hC + 0.3], [x, e + H + hC - 0.3]]) });
      };
      const longi = (u) => {
        const B = cS ? cS.geom.B : Math.max(bC, D) + 1, sc = cS ? F.ferraillageScene('sem', cS.geom, cS.bars, cS.params, u) : new F.Scene(u);
        if (cF) F.sceneMerge(sc, F.memberElevScene(rect(D, H), cF.bars, u, { bbox: [0, 0, D, H], vertical: true }), B / 2 - D / 2, e);
        F.sceneMerge(sc, F.ferraillageScene('chev', cC.geom, cC.bars, cC.params, u), B / 2 - bC / 2, e + H);
        if (cG) F.sceneMerge(sc, F.ferraillageScene('gg', cG.geom, cG.bars, cG.params, u), B / 2 + bC / 2 - cG.geom.egg, e + H + hC);
        return sc;
      };
      const vT = view(trans, nm + ' — COUPE TRANSVERSALE'), q50 = vT(50), hT = Math.max(0.28 * AH, Math.min(yN - Y0 - GAP, q50 ? q50.hmm + 6 : yN - Y0));   // hauteur juste nécessaire au 1/50 : le reste aux autres vues
      putV(vT, [X0, Y0, wv, hT], [25, 50, 75, 100], 'mv0', 'ferrL');
      const yN2 = Y0 + hT + GAP, hB2 = Y1 - yN2;
      const VB = [[longi, nm + ' — COUPE LONGITUDINALE', [20, 25, 50], 'ferrT']];   // pas au-delà du 1/50 : textes ≥ 1,8 mm au tirage
      if (cF) VB.push([(u) => F.ferraillageScene('fut', cF.geom, cF.bars, cF.params, u), (R.key === 'piles' ? 'FÛT' : (cF.geom.rect ? 'MUR DE FRONT' : 'COLONNES')) + ' — COUPE TYPE', [10, 20, 25, 50, 75], 'ferrT']);
      if (cS) VB.push([(u) => F.semPlanScene(Object.assign({}, cS.geom, { cols: cS.g.cols, D: cS.g.D }), cS.bars, u), 'SEMELLE — VUE EN PLAN', [50, 75, 100], 'ferrP']);
      VB.push([(u) => F.chevPlanScene(Object.assign({}, cC.geom, { D, rect: cF && cF.geom.rect, bf: cF && cF.geom.b, aa: cB ? cB.geom.a : 0.3, ab: cB ? cB.geom.b : 0.4 }), cC.bars, u), (R.key === 'piles' ? 'CHEVÊTRE' : 'SOMMIER') + ' — VUE EN PLAN', [25, 50, 75, 100], 'ferrP']);
      if (cB) VB.push([(u) => F.ferraillageScene('boss', cB.geom, cB.bars, cB.params, u), 'DÉTAILS DES BOSSAGES — VUE EN PLAN', [5, 10, 20], 'ferrT']);
      if (cB) VB.push([(u) => F.bossCoupeScene(cB.geom, cB.bars, u, 'a'), 'BOSSAGE — COUPE a-a', [5, 10, 20], 'ferrT']);
      if (cB) VB.push([(u) => F.bossCoupeScene(cB.geom, cB.bars, u, 'b'), 'BOSSAGE — COUPE b-b', [5, 10, 20], 'ferrT']);
      if (cV) VB.push([(u) => F.ferraillageScene('boss', cV.geom, cV.bars, cV.params, u), 'BOSSAGE DE VÉRINAGE — VUE EN PLAN', [5, 10, 20], 'ferrT']);
      if (cT) VB.push([(u) => F.ferraillageScene('butee', cT.geom, cT.bars, cT.params, u), 'BUTÉE — COUPE', [10, 20, 25], 'ferrT']);
      const rows = [VB.slice(0, 2)]; for (let i = 2; i < VB.length; i += i < 5 ? 3 : 4) rows.push(VB.slice(i, i + (i < 5 ? 3 : 4)));   // coupe longitudinale et fût en tête, puis vues en plan, puis détails
      const hw = rows.map((r, i) => (i === 0 ? 1.7 : i === 1 ? 1.1 : 0.8)), ht = hw.reduce((a, b) => a + b, 0); let yy = yN2;
      rows.forEach((r, ri) => {
        const hR = hB2 * hw[ri] / ht, wts = ri === 0 ? [0.62, 0.38].slice(0, r.length) : r.map(() => 1), tw = wts.reduce((a, b) => a + b, 0), wR = yy < Y0 + tb0.h + GAP ? wv : wB; let xx = X0;   // à gauche de la nomenclature tant qu'elle descend
        r.forEach((v, i) => { const w = wR * wts[i] / tw; putV(view(v[0], v[1]), [xx, yy, w - GAP, hR - GAP], v[2], 'mv' + (ri * 3 + i + 1), v[3]); xx += w; });
        yy += hR;
      });
      if (REC && tb0.h > AH) REC.push({ id: 'tab', e: 9999, fit: false });
      return s + '</svg>';
    }
    if (MUL) {   // appuis : une colonne de vues par élément (coupe, élévation), à gauche de la nomenclature puis sous elle
      const VV = [];
      R.comps.forEach((c) => {
        const g2 = c.geom, bs = c.bars;
        if (c.struct === 'chev') {
          VV.push([c.grp + ' : COUPE TRANSVERSALE', (u) => F.ferraillageScene('chev', g2, bs, c.params, u), [10, 20, 25, 50], 'ferrT']);
          VV.push([c.grp + ' : ÉLÉVATION', (u) => F.memberElevScene([[0, 0], [g2.L, 0], [g2.L, g2.h], [0, g2.h]], bs, u, { bbox: [0, 0, g2.L, g2.h], ghost: (g2.xs || []).map((x) => [[x - 0.6, -0.6], [x + 0.6, -0.6], [x + 0.6, 0], [x - 0.6, 0]]), axes: (g2.xa || []).map((x) => [[x, g2.h + 0.3], [x, -0.3]]) }), [20, 25, 50, 75, 100], 'ferrL']);
        } else if (c.struct === 'fut') {
          VV.push([c.grp + ' : COUPE A-A', (u) => F.ferraillageScene('fut', g2, bs, c.params, u), [10, 20, 25], 'ferrT']);
          VV.push([c.grp + ' : ÉLÉVATION', (u) => F.memberElevScene([[0, 0], [g2.D, 0], [g2.D, g2.H], [0, g2.H]], bs, u, { bbox: [0, 0, g2.D, g2.H], vertical: true, ghost: [[[-0.6, -1.0], [g2.D + 0.6, -1.0], [g2.D + 0.6, 0], [-0.6, 0]], [[-0.4, g2.H], [g2.D + 0.4, g2.H], [g2.D + 0.4, g2.H + 0.8], [-0.4, g2.H + 0.8]]] }), [25, 50, 75, 100], 'ferrL']);
        } else if (c.struct === 'sem') {
          VV.push([c.grp + ' : COUPE TRANSVERSALE', (u) => F.ferraillageScene('sem', g2, bs, c.params, u), [20, 25, 50], 'ferrT']);
          VV.push([c.grp + ' : NAPPE INFÉRIEURE (VUE EN PLAN)', (u) => F.semPlanScene(Object.assign({}, g2, { cols: c.g.cols, D: c.g.D }), bs, u), [50, 75, 100], 'ferrP']);
        } else if (c.struct === 'gg') {
          VV.push([c.grp + ' ET CORBEAU : COUPE', (u) => F.ferraillageScene('gg', g2, bs, c.params, u), [10, 20, 25], 'ferrT']);
        } else if (c.struct === 'pieu') {
          VV.push(['COUPE A-A', (u) => { const sc = F.ferraillageScene('pieu', g2, bs, c.params, u), nT = (bs[0] && bs[0].nTu) || 3, r = g2.D / 2 - 0.16; for (let i = 0; i < nT; i++) { const a = Math.PI / 2 + 2 * Math.PI * i / nT, q = [g2.D / 2 + r * Math.cos(a), g2.D / 2 + r * Math.sin(a)]; sc.circle(q, 0.03, { color: '#1f5fd1', w: 1.2 }); if (!i) sc.text([q[0] + 0.05, q[1] - 0.08], 'Tube d’auscultation Ø 50/60 (' + nT + ')', { h: 8, anchor: 'start', color: '#1f5fd1' }); } return sc; }, [10, 20, 25], 'ferrT']);
          VV.push(['ÉLÉVATION DU PIEU', (u) => F.memberElevScene([[0, 0], [g2.D, 0], [g2.D, g2.Lp], [0, g2.Lp]], bs, u, { bbox: [0, 0, g2.D, g2.Lp], vertical: true, ghost: [[[-0.8, g2.Lp], [g2.D + 0.8, g2.Lp], [g2.D + 0.8, g2.Lp + 1.2], [-0.8, g2.Lp + 1.2]]] }), [50, 75, 100, 125, 150], 'ferrL']);
        }
      });
      // disposition : élévations longues (chevêtre, pieu) pleine largeur ; les autres en grille de 3 colonnes
      if (R.key === 'pieux') {   // coupe à gauche de la nomenclature, élévation du pieu sur toute la hauteur libre
        putV(view(VV[0][1], VV[0][0]), [X0, Y0, wv, yN - Y0 - GAP], VV[0][2], 'mv0', VV[0][3]);
        putV(view(VV[1][1], VV[1][0]), [X0, yN, wB, hB], [25, 50, 75, 100, 125, 150], 'mv1', VV[1][3]);
        if (REC && tb0.h > AH) REC.push({ id: 'tab', e: 9999, fit: false });
        return s + '</svg>';
      }
      const top = [], rest = [];
      VV.forEach((v) => ((/ÉLÉVATION/.test(v[0]) && /CHEV|SOMM/.test(v[0])) ? top : rest).push(v));
      const zoneA = [X0, Y0, wv, yN - Y0 - GAP], zoneB = [X0, yN, wB, hB];
      let y = zoneA[1];
      const putRow = (row, zone, yy, hh) => { const w = zone[2] / row.length; row.forEach((v, i) => putV(view(v[1], v[0]), [zone[0] + i * w, yy, w - GAP, hh], v[2], 'mv' + VV.indexOf(v), v[3])); };
      if (top.length) { putRow(top, zoneA, y, (zoneA[3]) * 0.40); y += zoneA[3] * 0.42; }
      const ra = rest.slice(0, top.length ? 2 : 4), rb = rest.slice(ra.length);
      if (ra.length) { const rowsA = top.length ? [ra] : [ra.slice(0, 2), ra.slice(2)].filter((x) => x.length), hA = (zoneA[1] + zoneA[3] - y) / rowsA.length; rowsA.forEach((r, i) => putRow(r, zoneA, y + i * hA, hA - GAP)); }
      if (rb.length) { const rowsB = []; for (let i = 0; i < rb.length; i += 3) rowsB.push(rb.slice(i, i + 3)); const hR = hB / rowsB.length; rowsB.forEach((r, i) => putRow(r, zoneB, yN + i * hR, hR - GAP)); }
      if (REC && tb0.h > AH) REC.push({ id: 'tab', e: 9999, fit: false });
      return s + '</svg>';
    }
    if (MRS) {   // mur en retour : nappes intérieure et extérieure (élévations), coupes A-A et C-C, répartition des étriers (plans KLE Lahdar 15, PK395 18)
      const bV = R.bars.filter((b) => b.placeV).map((b) => Object.assign({}, b, { place: b.placeV }));
      putV(view((u) => F.mrElevScene(g, R.bars, 'int', u), 'NAPPE INTÉRIEURE'), [X0, Y0, wv * 0.5 - GAP, yN - Y0 - GAP], [20, 25, 50], 'rI', 'ferrL');
      putV(view((u) => F.mrElevScene(g, R.bars, 'ext', u), 'NAPPE EXTÉRIEURE'), [X0 + wv * 0.5, Y0, wv * 0.5, yN - Y0 - GAP], [20, 25, 50], 'rE', 'ferrL');
      putV(view((u) => F.ferraillageScene('mr', g, R.bars, p, u), 'COUPE A-A'), [X0, yN, wB * 0.45, hB * 0.45], [20, 25, 50], 'rA', 'ferrT');
      putV(view((u) => F.ferraillageScene('mrV', g, bV, p, u), 'COUPE C-C'), [X0, yN + hB * 0.45, wB * 0.45, hB * 0.55], [20, 25, 50], 'rC', 'ferrT');
      putV(view((u) => F.mrEpinglesScene(g, R.bars, u), 'RÉPARTITION DES ÉTRIERS'), [X0 + wB * 0.46, yN, wB * 0.54, hB], [20, 25, 50], 'rR', 'ferrP');
      if (REC && tb0.h > AH) REC.push({ id: 'tab', e: 9999, fit: false });
      return s + '</svg>';
    }
    if (DTS) {   // dalle de transition : coupe longitudinale, coupe transversale, vues en plan des nappes (plans KLE Lahdar 16, PK395 19)
      const gD = Object.assign({}, g, { sups: [] });
      putV(view((u) => { const sc = F.dalleLongiScene(gD, R.bars, p, u); sc.poly([[-0.30, -1.20], [0, -1.20], [0, 0], [0.30, 0], [0.30, -0.25], [0, -0.55], [0, -1.20]], { closed: true, fill: '#e6e6e6', w: 0.8 }); sc.text([-0.15, -0.6], 'GARDE-GRÈVE', { h: 7, rot: 90, color: '#666' }); const G = R.bars.find((b) => b.type === 'DX'); if (G) sc.line([0.15, -0.25], [0.15, 0.15], { color: F.barColor(G), w: 2.4, barId: G.id }); return sc; }, 'COUPE LONGITUDINALE'), [X0, Y0, wv, (yN - Y0) * 0.55 - GAP], [20, 25, 50], 'tL', 'ferrL');
      putV(view((u) => F.ferraillageScene('dt', g, R.bars, p, u), 'COUPE TRANSVERSALE'), [X0, Y0 + (yN - Y0) * 0.55, wv, (yN - Y0) * 0.45 - GAP], [20, 25, 50, 75], 'tT', 'ferrT');
      putV(view((u) => F.dallePlanScene(gD, R.bars, 'inf', p, u), 'VUE EN PLAN — NAPPE INFÉRIEURE'), [X0, yN, wB * 0.5 - GAP, hB], [20, 25, 50, 75], 'tI', 'ferrP');
      putV(view((u) => F.dallePlanScene(gD, R.bars, 'sup', p, u), 'VUE EN PLAN — NAPPE SUPÉRIEURE'), [X0 + wB * 0.5, yN, wB * 0.5, hB], [20, 25, 50, 75], 'tS', 'ferrP');
      if (REC && tb0.h > AH) REC.push({ id: 'tab', e: 9999, fit: false });
      return s + '</svg>';
    }
    if (ENT) {   // entretoise d'about : coupe type, élévation entre poutres
      putV(view((u) => F.ferraillageScene('entretoise', g, R.bars, p, u), 'COUPE TYPE DE L’ENTRETOISE — FERRAILLAGE'), [X0, Y0, wv * 0.35, 0.55 * AH], [10, 20, 25], 'eC', 'ferrT');
      putV(view((u) => F.entretoiseElevScene(g, R.bars, u), 'ENTRETOISE — ÉLÉVATION'), [X0 + wv * 0.36, Y0, wv * 0.64, 0.55 * AH], [20, 25, 50, 75, 100], 'eE', 'ferrL');
      if (REC && tb0.h > AH) REC.push({ id: 'tab', e: 9999, fit: false });
      return s + '</svg>';
    }
    if (HOU) {   // hourdis : coupe transversale (avec les poutres), coupe longitudinale (dallettes), vues en plan des nappes
      const SCL = [50, 75, 100, 125, 150, 200, 250, 300, 400, 500], gi = M.sec.info;
      const withBeams = (u) => { const sc = F.ferraillageScene('hourdis', g, R.bars, p, u); (g.xb || []).forEach((x) => { const b2 = gi.btab / 2, e2 = gi.b0 / 2; sc.poly([[x - b2, 0], [x - b2, -gi.etab], [x - e2, -gi.etab - gi.gtab], [x - e2, -0.6]], { color: '#6b7280', w: 0.9 }); sc.poly([[x + b2, 0], [x + b2, -gi.etab], [x + e2, -gi.etab - gi.gtab], [x + e2, -0.6]], { color: '#6b7280', w: 0.9 }); }); return sc; };
      putV(view(withBeams, 'COUPE TRANSVERSALE A-A — FERRAILLAGE DE L’HOURDIS'), [X0, Y0, wv, 0.22 * AH], [20, 25, 50, 75], 'hA', 'ferrT');
      putV(view((u) => F.dalleLongiScene(Object.assign({}, g, { h: g.eh, er: 0, lc: 0 }), R.bars, p, u), 'COUPE LONGITUDINALE — DALLETTES DE CONTINUITÉ'), [X0, Y0 + 0.23 * AH, wv, 0.13 * AH], SCL, 'hL', 'ferrL');
      putV(view((u) => F.dallePlanScene(Object.assign({}, g, { lc: 0, dn: 0 }), R.bars, 'sup', p, u), 'VUE EN PLAN — NAPPE SUPÉRIEURE (1/2 LONGITUDINALE · 1/2 TRANSVERSALE)'), [X0, Y0 + 0.37 * AH + GAP, wv, 0.31 * AH - GAP], SCL, 'hS', 'ferrP');
      putV(view((u) => F.dallePlanScene(Object.assign({}, g, { lc: 0, dn: 0 }), R.bars, 'inf', p, u), 'VUE EN PLAN — NAPPE INFÉRIEURE (1/2 LONGITUDINALE · 1/2 TRANSVERSALE)'), [X0, Y0 + 0.69 * AH + GAP, wv, 0.31 * AH - GAP], SCL, 'hI', 'ferrP');
      if (REC && tb0.h > AH) REC.push({ id: 'tab', e: 9999, fit: false });
      return s + '</svg>';
    }
    if (POU) {   // poutre préfabriquée : coupe type, élévation (cadres par zones), vue éclatée des lits
      const SCL = [50, 75, 100, 125, 150, 200, 250];
      const drawn = R.bars.filter((b) => b.place && (b.place.items || b.place.dots)), Z = R.bars.filter((b) => b.zone), hZ = 0.40 * AH;
      putV(view((u) => F.ferraillageScene('poutre', g, drawn, p, u), 'COUPE TYPE DE LA POUTRE — FERRAILLAGE'), [X0, Y0, wv * 0.32, hZ], [10, 20, 25], 'pC', 'ferrT');
      Z.forEach((z, i) => { const w = wv * 0.68 / Z.length;   // coupes par zone : étriers de la zone, autres aciers communs (plans KLE : zones 0, A, B, C…)
        putV(view((u) => F.ferraillageScene('poutre', g, drawn.filter((b) => !b.zone || b.id === z.id), p, u), 'COUPE ZONE ' + z.zone.nm + ' — e=' + F.fmtCote(z.zone.s)), [X0 + wv * 0.32 + i * w, Y0, w - GAP, hZ], [20, 25, 50], 'pZ' + i, 'ferrT'); });
      const ab = F.poutreAboutScene && g.cab ? 0.26 : 0;
      putV(view((u) => F.poutreElevScene(g, R.bars, u), 'POUTRE — ÉLÉVATION : CADRES, ACIERS LONGITUDINAUX' + (g.cab ? ' ET GAINES' : '')), [X0, Y0 + hZ + GAP, wv * (1 - ab), 0.32 * AH], SCL, 'pE', 'ferrL');
      if (ab) putV(view((u) => F.poutreAboutScene(g, R.bars, u), 'ABOUT — BARRE BOUCLÉE ET FRETTES D’ANCRAGE'), [X0 + wv * (1 - ab) + GAP, Y0 + hZ + GAP, wv * ab - GAP, 0.32 * AH], [20, 25, 50], 'pA', 'ferrT');
      if (R.bars.some((b) => b.lit)) putV(view((u) => F.poutreLitsScene(g, R.bars, u), 'ACIERS PRINCIPAUX — VUE ÉCLATÉE DES LITS'), [X0, Y0 + hZ + 0.32 * AH + 2 * GAP, wv, AH - hZ - 0.32 * AH - 2 * GAP], SCL, 'pL', 'ferrL');
      if (REC && tb0.h > AH) REC.push({ id: 'tab', e: 9999, fit: false });
      return s + '</svg>';
    }
    if (DAL) {   // tablier en dalle : coupes A-A (travée) et B-B (appui), coupe longitudinale, vues en plan des nappes inf. et sup.
      const nB_ = (b) => !(g.boss && g.boss.ids.includes(b.id)), bT = R.bars.filter((b) => !b.chap && !b.about && nB_(b)), bA = R.bars.filter((b) => !b.ren && !b.about && nB_(b)), wh2 = (wv - 2 * GAP) / 2, SCL = [50, 75, 100, 125, 150, 200, 250, 300, 400, 500];
      const k0 = 0.86;   // la dernière rangée reçoit la coupe C-C d'about et les bossages
      putV(view((u) => F.ferraillageScene('dalle', g, bT, p, u), 'COUPE EN TRAVÉE A-A — FERRAILLAGE'), [X0, Y0, wv / 2 - GAP, 0.17 * AH], [20, 25, 50, 75, 100], 'dA', 'ferrT');
      putV(view((u) => F.ferraillageScene('dalle', g, bA, p, u), 'COUPE SUR APPUIS B-B — FERRAILLAGE'), [X0 + wv / 2, Y0, wv / 2, 0.17 * AH], [20, 25, 50, 75, 100], 'dB', 'ferrT');
      putV(view((u) => F.dalleLongiScene(g, R.bars.filter(nB_), p, u), 'COUPE LONGITUDINALE — FERRAILLAGE'), [X0, Y0 + 0.17 * AH + GAP, wv, 0.12 * AH], SCL, 'dL', 'ferrL');
      if (F.dalleEpureScene) putV(view((u) => F.dalleEpureScene(g, R.bars.filter(nB_), u), 'ÉPURE D’ARRÊT DES BARRES (MOMENTS ELU, MN·m)'), [X0, Y0 + 0.29 * AH + 2 * GAP, wv, 0.14 * AH], SCL, 'dE', 'ferrL');
      putV(view((u) => F.dallePlanScene(g, R.bars.filter(nB_), 'inf', p, u), 'VUE EN PLAN — NAPPE INFÉRIEURE (1/2 LONGITUDINALE · 1/2 TRANSVERSALE)'), [X0, Y0 + 0.43 * AH + 3 * GAP, wv, 0.215 * AH - 2 * GAP], SCL, 'dI', 'ferrP');
      putV(view((u) => F.dallePlanScene(g, R.bars.filter(nB_), 'sup', p, u), 'VUE EN PLAN — NAPPE SUPÉRIEURE (1/2 LONGITUDINALE · 1/2 TRANSVERSALE)'), [X0, Y0 + 0.645 * AH + 2 * GAP, wv, 0.215 * AH - 2 * GAP], SCL, 'dS', 'ferrP');
      const rB = [[(u) => F.dalleAboutScene(g, R.bars, u), 'COUPE C-C — ABOUT (ARMATURES DE FERMETURE)', [10, 20, 25]]];
      if (g.boss) { const bb = R.bars.filter((b) => g.boss.ids.includes(b.id));
        rB.push([(u) => F.ferraillageScene('boss', g.boss, bb, p, u), 'BOSSAGES D’APPUI — VUE EN PLAN', [5, 10, 20]], [(u) => F.bossCoupeScene(g.boss, bb, u, 'a'), 'BOSSAGE — COUPE a-a', [5, 10, 20]], [(u) => F.bossCoupeScene(g.boss, bb, u, 'b'), 'BOSSAGE — COUPE b-b', [5, 10, 20]]); }
      if (F.dalleAboutScene) rB.forEach((v, i) => putV(view(v[0], v[1]), [X0 + i * wv / rB.length, Y0 + k0 * AH + GAP, wv / rB.length - GAP, (1 - k0) * AH - GAP], v[2], 'dX' + i, 'ferrT'));
      if (REC && tb0.h > AH) REC.push({ id: 'tab', e: 9999, fit: false });
      return s + '</svg>';
    }
    putV(view((u) => F.ferraillageScene('dalot', g, R.bars, p, u), (g.biais && g.biais < 99.99 ? 'COUPE B-B SUIVANT LES TÊTES (BIAIS ' + fr(g.biais, 1) + ' gr) — FERRAILLAGE' : 'COUPE TRANSVERSALE B-B — FERRAILLAGE')), [X0, Y0, wv, 0.5 * AH], SC, 'fT', 'ferrT');
    const wh = (wv - 2 * GAP) / 2;
    putV(view((u) => F.longiScene('dalot', g, R.bars, p, u), (g.sems ? 'COUPE LONGITUDINALE A-A (TRAVERSE) — FERRAILLAGE' : 'COUPE LONGITUDINALE A-A — FERRAILLAGE')), [X0, Y0 + 0.5 * AH + GAP, wh, 0.5 * AH - GAP], SC, 'fL', 'ferrL');
    if (F.planFerrScene) putV(view((u) => F.planFerrScene('dalot', g, R.bars, R.rows, u), 'VUE EN PLAN — FERRAILLAGE'), [X0 + wh + 2 * GAP, Y0 + 0.5 * AH + GAP, wh, 0.5 * AH - GAP], SC, 'fP', 'ferrP');
    if (REC && tb0.h > AH) REC.push({ id: 'tab', e: 9999, fit: false });   // nomenclature trop haute pour ce format
    return s + '</svg>';
  }
  const R_ = (x, y, w, h, st) => R(x, y, w, h, st);

  return { sheetSVG, sheetCount, coffrageSVG, coffrageList, cadreSVG, ferrSheetSVG, ferrDalle, ferrPoutre, ferrHourdis, ferrEntretoise, ferrDT, ferrMR, ferrPiles, ferrCulees, ferrPieux, ferrTete, ferrApp, ferrCorniche, cadreDetails, sheetFormat, SHEET_FORMATS: Object.keys(FORMATS), SHEET: { W: 1189, H: 841, layout } };
});
