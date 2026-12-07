/* BridgeAI Studios — Plans de coffrage & ferraillage : dessins.
 *
 * Chaque vue est d'abord construite comme une « scène » (primitives en mètres,
 * y vers le haut), puis rendue en SVG (écran, impression) ou en DXF (dxf.js).
 * Les tailles de texte et de symboles sont exprimées en pixels ; u = mètres par pixel.
 */
(function (root, factory) {
  const calc = (typeof module === 'object' && module.exports) ? require('./calc.js') : root.FERR;
  const api = factory(calc);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FERR = Object.assign(root.FERR || {}, api);
})(typeof self !== 'undefined' ? self : this, function (F) {
  'use strict';

  const COLORS = ['#c0392b', '#2d6be4', '#0f8f7b', '#b07d12', '#8e44ad', '#d35400', '#1e8449', '#34495e', '#c2185b', '#5e35b1', '#00838f', '#6d4c41'];
  const INK = '#14171f', DIM = '#6b7280', CONCRETE = '#efebe0';
  /* Code couleur ADFER de KLE : la couleur dépend du diamètre (barres et points d'un repère). ACI dans le DXF ;
     à l'écran, RVB des ACI rendus lisibles sur fond clair (jaune, vert, cyan, magenta foncés ; ACI 7 en noir). */
  const RED = '#e0302a', ZIG = '#a3a01c';
  const ACI_WEB = { 1: '#ff0000', 2: '#c9a800', 3: '#1fb41f', 4: '#00a8c8', 5: '#0000ff', 6: '#d000d0', 7: '#1a1a1a', 8: '#808080', 9: '#9a9a9a', 10: '#e03030', 30: '#e07800' };   // HA8 : orange (ACI 30) — jamais de jaune sur les plans KLE
  const aciOf = (d) => F.COULEUR_ACI[d] || 7;
  function barColor(bar) { return ACI_WEB[aciOf(bar.d)]; }
  const vsub = (a, b) => [a[0] - b[0], a[1] - b[1]], vadd = (a, b) => [a[0] + b[0], a[1] + b[1]], vmul = (a, k) => [a[0] * k, a[1] * k];
  const vunit = (a) => { const l = Math.hypot(a[0], a[1]) || 1; return [a[0] / l, a[1] / l]; };
  const rad = (d) => d * Math.PI / 180;
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  /* ───────── Scène ───────── */
  function Scene(u) { this.u = u; this.items = []; }
  Scene.prototype.poly = function (pts, o) { this.items.push(Object.assign({ t: 'poly', pts, layer: 'KLE-Contour', color: INK, w: 1 }, o)); return this; };
  Scene.prototype.line = function (a, b, o) { return this.poly([a, b], o); };
  Scene.prototype.circle = function (c, r, o) { this.items.push(Object.assign({ t: 'circle', c, r, layer: 'KLE-Contour', color: INK, w: 1 }, o)); return this; };
  Scene.prototype.bar = function (path, wM, o) { this.items.push(Object.assign({ t: 'bar', path, wM, layer: 'ACIERS', color: INK }, o)); return this; };
  Scene.prototype.text = function (p, s, o) { this.items.push(Object.assign({ t: 'text', p, s: String(s), h: 11, anchor: 'middle', rot: 0, layer: 'KLE-Cotation', color: INK }, o)); return this; };

  function textBox(it, u) {
    const w = it.s.length * it.h * 0.56 * u, h = it.h * u;
    const ax = it.anchor === 'start' ? 0 : it.anchor === 'end' ? -w : -w / 2;
    let x0 = ax, x1 = ax + w, y0 = -h / 2, y1 = h / 2;
    if (Math.abs(it.rot) === 90) { [x0, x1, y0, y1] = [-h / 2, h / 2, ax, ax + w]; }
    return [it.p[0] + x0, it.p[1] + y0, it.p[0] + x1, it.p[1] + y1];
  }

  function bounds(scene) {
    let b = [Infinity, Infinity, -Infinity, -Infinity];
    const add = (x, y) => { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); };
    for (const it of scene.items) {
      if (it.t === 'poly') { it.pts.forEach((p) => add(p[0], p[1])); (it.holes || []).forEach((h) => h.forEach((p) => add(p[0], p[1]))); }
      else if (it.t === 'bar') samplePath(it.path, 6).forEach((p) => add(p[0], p[1]));
      else if (it.t === 'circle') { add(it.c[0] - it.r, it.c[1] - it.r); add(it.c[0] + it.r, it.c[1] + it.r); }
      else if (it.t === 'text') { const tb = textBox(it, scene.u); add(tb[0], tb[1]); add(tb[2], tb[3]); }
    }
    return b;
  }

  /* Rendu SVG d'une scène à l'échelle s (px/m). */
  function toSVG(scene, s, opts) {
    opts = opts || {};
    const pad = opts.pad == null ? 6 : opts.pad;
    const b = bounds(scene);
    const W = Math.ceil((b[2] - b[0]) * s + 2 * pad), H = Math.ceil((b[3] - b[1]) * s + 2 * pad);
    const X = (x) => ((x - b[0]) * s + pad).toFixed(1), Y = (y) => ((b[3] - y) * s + pad).toFixed(1);
    const pathOf = (pts, closed) => 'M' + pts.map((p) => X(p[0]) + ' ' + Y(p[1])).join('L') + (closed ? 'Z' : '');
    let out = '';
    for (const it of scene.items) {
      if (it.t === 'poly') {
        let d = pathOf(it.pts, it.closed);
        (it.holes || []).forEach((h) => { d += pathOf(h, true); });
        const cls = it.cls ? ` class="${it.cls}"` : '', db = it.barId ? ` data-bar="${it.barId}"` : '';
        if (it.hitW) out += `<path d="${d}" fill="none" stroke="transparent" stroke-width="${it.hitW}" pointer-events="stroke"${db}/>`;
        out += `<path d="${d}" fill="${it.fill || 'none'}"${it.holes ? ' fill-rule="evenodd"' : ''} stroke="${it.stroke === false ? 'none' : it.color}" stroke-width="${it.w}"${it.dash ? ` stroke-dasharray="${it.dash}"` : ''} stroke-linejoin="round" stroke-linecap="${it.cap || 'round'}"${cls}${db}/>`;
      } else if (it.t === 'bar') {
        // trajet cintré : arcs SVG (l'axe y est inversé à l'écran, donc un bulge positif
        // — sens trigonométrique — devient un arc horaire : sweep-flag 0) ; tracé transparent
        // plus large derrière pour la sélection
        let d = 'M' + X(it.path[0].p[0]) + ' ' + Y(it.path[0].p[1]);
        for (let i = 0; i < it.path.length - 1; i++) {
          const A = it.path[i].p, B = it.path[i + 1].p, bu = it.path[i].b;
          if (Math.abs(bu) < 1e-9) d += 'L' + X(B[0]) + ' ' + Y(B[1]);
          else {
            const th = Math.abs(4 * Math.atan(bu)), c = Math.hypot(B[0] - A[0], B[1] - A[1]), r = (c / (2 * Math.sin(th / 2)) * s).toFixed(2);
            d += `A${r} ${r} 0 ${th > Math.PI ? 1 : 0} ${bu > 0 ? 0 : 1} ${X(B[0])} ${Y(B[1])}`;
          }
        }
        const w = Math.max(it.minPx || 1, it.wM * s).toFixed(2);
        out += `<g data-bar="${it.barId}"><path d="${d}" fill="none" stroke="transparent" stroke-width="${Math.max(14, +w + 8)}" stroke-linecap="round" pointer-events="stroke"/><path class="bv" d="${d}" fill="none" stroke="${it.color}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="butt"/></g>`;
      } else if (it.t === 'circle') {
        if (it.hit) out += `<circle cx="${X(it.c[0])}" cy="${Y(it.c[1])}" r="${Math.max(9, it.r * s).toFixed(1)}" fill="transparent" data-bar="${it.barId}"/>`;
        out += `<circle cx="${X(it.c[0])}" cy="${Y(it.c[1])}" r="${Math.max(it.minPx || 0, it.r * s).toFixed(2)}" fill="${it.fill || 'none'}" stroke="${it.stroke === false ? 'none' : it.color}" stroke-width="${it.w}"${it.cls ? ` class="${it.cls}"` : ''}${it.barId ? ` data-bar="${it.barId}"` : ''}/>`;
      } else if (it.t === 'text') {
        const tr = it.rot ? ` transform="rotate(${-it.rot} ${X(it.p[0])} ${Y(it.p[1])})"` : '';
        out += `<text x="${X(it.p[0])}" y="${Y(it.p[1])}" font-size="${it.h}" text-anchor="${it.anchor}" dominant-baseline="central" fill="${it.color}"${it.halo ? ' stroke="#ffffff" stroke-width="3" paint-order="stroke"' : ''}${it.weight ? ` font-weight="${it.weight}"` : ''}${it.italic ? ' font-style="italic"' : ''}${it.cls ? ` class="${it.cls}"` : ''}${it.barId ? ` data-bar="${it.barId}"` : ''}${tr}>${esc(it.s)}</text>`;
      }
    }
    const label = opts.label ? ` role="img" aria-label="${esc(opts.label)}"` : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Outfit, Arial, sans-serif"${label}>${out}</svg>`;
  }

  /* Construit une scène (build(u)) et la rend au mieux dans une boîte W × H px. */
  function fitRender(build, W, H, opts) {
    let s = 100, sc;
    for (let k = 0; k < 4; k++) {
      sc = build(1 / s);
      const b = bounds(sc), w = (b[2] - b[0]) * s + 12, h = (b[3] - b[1]) * s + 12;
      const f = Math.min(W / w, H / h);
      if (Math.abs(f - 1) < 0.01) break;
      s = Math.max(20, Math.min(s * f, 1200));
    }
    return toSVG(build(1 / s), s, opts);
  }

  /* ───────── Cotation ───────── */
  function dim(sc, p1, p2, orient, at, txt, o) {
    o = o || {};
    const i0 = sc.items.length;
    dimDraw(sc, p1, p2, orient, at, txt, o);
    // export DXF : les traits ci-dessus sont remplacés par une vraie cote AutoCAD
    for (let i = i0; i < sc.items.length; i++) sc.items[i].dimPart = true;
    sc.items.push({ t: 'dim', p1: p1.slice(), p2: p2.slice(), orient, at, txt: String(txt), aci: o.aci });
  }
  function dimDraw(sc, p1, p2, orient, at, txt, o) {
    const u = sc.u, gap = 3 * u, tk = 4 * u, L = { layer: 'KLE-Cotation', color: o.color || DIM, w: o.color ? 0.7 : 0.8, aci: o.aci };
    const TX = { color: o.color || INK, aci: o.aci, h: o.h || 11 }, TK = Object.assign({}, L, { color: o.color || INK });
    if (orient === 'h') {
      const [x1, x2] = [Math.min(p1[0], p2[0]), Math.max(p1[0], p2[0])];
      const sgn = at < p1[1] ? -1 : 1;
      sc.line([p1[0], p1[1] + sgn * gap], [p1[0], at + sgn * 3 * u], L);
      sc.line([p2[0], p2[1] + sgn * gap], [p2[0], at + sgn * 3 * u], L);
      sc.line([x1, at], [x2, at], L);
      [x1, x2].forEach((x) => sc.line([x - tk, at - tk], [x + tk, at + tk], TK));
      const tw = txt.length * 11 * 0.56 * u;
      if (x2 - x1 > tw + 8 * u) sc.text([(x1 + x2) / 2, at + 8 * u], txt, TX);
      else sc.text([o.flip ? x1 - 5 * u : x2 + 5 * u, at + 8 * u], txt, Object.assign({}, TX, { anchor: o.flip ? 'end' : 'start' }));
    } else {
      const [y1, y2] = [Math.min(p1[1], p2[1]), Math.max(p1[1], p2[1])];
      const sgn = at < p1[0] ? -1 : 1;
      sc.line([p1[0] + sgn * gap, p1[1]], [at + sgn * 3 * u, p1[1]], L);
      sc.line([p2[0] + sgn * gap, p2[1]], [at + sgn * 3 * u, p2[1]], L);
      sc.line([at, y1], [at, y2], L);
      [y1, y2].forEach((y) => sc.line([at - tk, y - tk], [at + tk, y + tk], TK));
      const tw = txt.length * 11 * 0.56 * u;
      if (y2 - y1 > tw + 8 * u) sc.text([at + (o.out ? sgn : -1) * 8 * u, (y1 + y2) / 2], txt, Object.assign({}, TX, { rot: 90 }));
      else { // cote trop courte : texte horizontal, à l'extérieur de la ligne de cote
        const out = sgn < 0 ? -1 : 1;
        sc.text([at + out * 5 * u, (y1 + y2) / 2], txt, Object.assign({}, TX, { anchor: out < 0 ? 'end' : 'start' }));
      }
    }
  }

  function hatchRect(sc, x0, y0, x1, y1, step) {
    const L = { layer: 'KLE-Contour', color: '#9aa0ac', w: 0.6, hach: true };
    for (let k = x0 - (y1 - y0); k < x1; k += step) {
      // segment de pente 1 : x = k + (y − y0)
      let ya = y0, xa = k, yb = y1, xb = k + (y1 - y0);
      if (xa < x0) { ya = y0 + (x0 - xa); xa = x0; }
      if (xb > x1) { yb = y1 - (xb - x1); xb = x1; }
      if (ya < yb) sc.line([xa, ya], [xb, yb], L);
    }
  }

  /* ───────── Contours ───────── */
  function outline(struct, g) {
    if (struct === 'murT') return { outer: F.STRUCTURES.murT.outline(g).outer, holes: [] };
    if (struct === 'dalle') return { outer: F.STRUCTURES.dalle.outline(g), holes: [] };
    if (struct === 'poutre') return { outer: F.STRUCTURES.poutre.outline(g), holes: [] };
    if (struct === 'hourdis') return { outer: F.STRUCTURES.hourdis.outline(g), holes: [] };
    if (struct === 'entretoise') return { outer: F.STRUCTURES.entretoise.outline(g), holes: [] };
    if (struct === 'dt') return { outer: F.STRUCTURES.dt.outline(g), holes: [] };
    if (struct === 'mr') return { outer: F.STRUCTURES.mr.outline(g), holes: [] };
    if (struct === 'mrV') return { outer: F.STRUCTURES.mr.outlineV(g), holes: [] };
    if (['pieu', 'fut', 'chev', 'sem', 'gg', 'tete', 'corn', 'boss', 'butee'].includes(struct)) return { outer: F.STRUCTURES[struct].outline(g), holes: [] };
    const { Bext, Hext, er, et, O } = g, G = g.g, cells = g.cells || [g.ep];
    if (g.sems) {   // portique : contour unique — semelles, piédroits, traverse (goussets supérieurs seulement)
      const S = g.sems, out = [[S[0].x0, 0], [S[0].x1, 0], [S[0].x1, er]];
      cells.forEach((a, j) => {
        const b = a + O;
        out.push([a, er]);
        if (G > 0.001) out.push([a, Hext - et - G], [a + G, Hext - et], [b - G, Hext - et], [b, Hext - et - G]); else out.push([a, Hext - et], [b, Hext - et]);
        out.push([b, er]);
        const q = S[j + 1];
        if (j < cells.length - 1) out.push([q.x0, er], [q.x0, 0], [q.x1, 0], [q.x1, er]);
        else out.push([q.x0, er], [q.x0, 0], [q.x1, 0], [q.x1, er]);
      });
      out.push([Bext, er], [Bext, Hext], [0, Hext], [0, er], [S[0].x0, er]);
      return { outer: F.cleanPath(out), holes: [] };
    }
    const hole = (a) => { const b = a + O; return G > 0.001
      ? [[a, er + G], [a + G, er], [b - G, er], [b, er + G], [b, Hext - et - G], [b - G, Hext - et], [a + G, Hext - et], [a, Hext - et - G]]
      : [[a, er], [b, er], [b, Hext - et], [a, Hext - et]]; };
    return { outer: [[0, 0], [Bext, 0], [Bext, Hext], [0, Hext]], holes: cells.map(hole) };
  }

  function drawOutline(sc, struct, g, light) {
    const o = outline(struct, g);
    sc.poly(o.outer, { closed: true, holes: o.holes.length ? o.holes : undefined, fill: CONCRETE, w: light ? 1.1 : 1.6, layer: 'KLE-Contour', section: true, hatch: !light });
    if (struct === 'murT' && g.bp > 0) {
      const bp = g.bp, x0 = -0.05, x1 = g.B + 0.05, st = Math.max(0.04, 9 * sc.u), L = { closed: true, w: 1, layer: 'KLE-Contour' };
      if (g.beche) {
        const b0 = g.bx0, b1 = g.bx1, bh = g.bh, X0 = Math.min(x0, b0 - bp), X1 = Math.max(x1, b1 + bp);
        sc.poly(F.cleanPath([[X0, 0], [b0, 0], [b0, -bh], [b1, -bh], [b1, 0], [X1, 0], [X1, -bp], [b1 + bp, -bp], [b1 + bp, -bh - bp], [b0 - bp, -bh - bp], [b0 - bp, -bp], [X0, -bp]]), L);
        if (b0 - bp > x0) hatchRect(sc, x0, -bp, b0 - bp, 0, st);
        if (x1 > b1 + bp) hatchRect(sc, b1 + bp, -bp, x1, 0, st);
        hatchRect(sc, b0 - bp, -bh - bp, b0, 0, st);
        hatchRect(sc, b1, -bh - bp, b1 + bp, 0, st);
        hatchRect(sc, b0, -bh - bp, b1, -bh, st);
      } else {
        sc.poly([[x0, -bp], [x1, -bp], [x1, 0], [x0, 0]], L);
        hatchRect(sc, x0, -bp, x1, 0, st);
      }
    }
  }

  /* Échelle (px/m) pour faire tenir une emprise dans une largeur donnée. */
  function fitScale(extW, extH, width, marginX, maxH) {
    let s = (width - marginX) / extW;
    if (maxH) s = Math.min(s, maxH / extH);
    return Math.max(40, Math.min(s, 900));
  }

  /* Coupe de coffrage cotée du mur, façon feuille de stabilité : TN aval, talus amont,
     hauteur de poussée, fruits, bêche et biseau. */
  function murCoffrage(sc, g, u, f) {
    const { B, hs, p, H, bp, eb, talon, Hv, xAvT, xAmT, hbp, hbt, Hp } = g;
    const TER = { layer: 'KLE-Cotation', color: '#7b6a3a', w: 1.1 }, HID = { layer: 'KLE-Cotation', color: DIM, w: 0.8, dash: '5 4' };
    const yb = -(bp || 0) - (g.beche ? g.bh : 0);
    // terrain aval
    if (g.tn > 0) {
      const y = hs + g.tn, xf = p + g.fv * g.tn;
      sc.line([-0.12, y], [xf, y], TER);
      sc.text([-0.12, y + 9 * u], 'TN aval', { h: 10, color: '#7b6a3a', italic: true, anchor: 'start' });
      if (p > 0.18) dim(sc, [p * 0.55, hs], [p * 0.55, y], 'v', p * 0.55, f(g.tn));
    }
    // talus amont, horizontale de référence, poussée
    const tb = Math.tan(g.beta * Math.PI / 180), xE = B + Math.max(0.35, 0.12 * B), yE = H + (xE - xAmT) * tb;
    sc.line([xAmT, H], [xE, yE], TER);
    sc.text([xE, yE - 10 * u], g.beta > 0 ? 'TN amont' : 'Terre-plein', { h: 10, color: '#7b6a3a', italic: true, anchor: 'end', halo: true });
    if (g.beta > 0) {
      sc.line([xAmT, H], [xE, H], HID);
      const R = Math.min(0.9, 0.45 * (xE - xAmT)), a = [];
      for (let k = 0; k <= 10; k++) { const t = g.beta * Math.PI / 180 * k / 10; a.push([xAmT + R * Math.cos(t), H + R * Math.sin(t)]); }
      sc.poly(a, { layer: 'KLE-Cotation', color: DIM, w: 0.8 });
      sc.text([xAmT + R + 5 * u, H + R * tb / 2 + 2 * u], 'β = ' + g.beta.toFixed(2).replace('.', ',') + '°', { h: 10.5, anchor: 'start', halo: true });
    }
    if (g.q > 0) {
      const n = 4, x0 = xAmT + 0.35 * (xE - xAmT);
      for (let i = 0; i < n; i++) {
        const x = x0 + 0.62 * (xE - x0) * i / (n - 1), y = H + (x - xAmT) * tb + 3 * u;
        sc.line([x, y], [x, y + 16 * u], { layer: 'KLE-Cotation', color: '#2d6be4', w: 0.9 });
        sc.poly([[x - 3 * u, y + 5 * u], [x, y], [x + 3 * u, y + 5 * u]], { layer: 'KLE-Cotation', color: '#2d6be4', w: 0.9 });
      }
      const xq = x0 + 0.31 * (xE - x0), yq = H + (xq - xAmT) * tb + 32 * u;
      sc.text([xq, yq], 'q = ' + String(g.q.toFixed(2)).replace('.', ',') + ' t/m²', { h: 10, color: '#2d6be4', halo: true });
    }
    sc.line([B, hbt], [B, Hp], HID);
    sc.line([B, Hp], [xE + 6 * u, Hp], HID);
    dim(sc, [xE, 0], [xE, Hp], 'v', xE + 26 * u, f(Hp));
    sc.text([xE + 40 * u, Hp * 0.5], 'hauteur de poussée', { h: 9.5, color: DIM, italic: true, rot: 90 });
    // fruits
    const lab = (P, txt, anchor) => sc.text(P, txt, { h: 9.5, color: DIM, italic: true, anchor, halo: true });
    if (g.fa > 0) lab([(xAmT + p + eb) / 2 + 8 * u, hs + Hv * 0.42], 'fruit ' + String(g.fa).replace('.', ',') + ' m/m', 'start');
    if (g.fv > 0) lab([(xAvT + p) / 2 - 8 * u, hs + Hv * 0.6], 'fruit ' + String(g.fv).replace('.', ',') + ' m/m', 'end');
    sc.text([p + eb + Math.max(0.1, talon * 0.55), hs + Math.min(Hv * 0.25, 0.9) + 0.05], 'Remblai', { h: 10.5, color: DIM, italic: true });
    if (p > 0.3 && !(g.tn > 0)) sc.text([p * 0.5, hs + 14 * u], 'Aval', { h: 10.5, color: DIM, italic: true });
    // cotes horizontales
    const yc1 = yb - 20 * u, chain = g.beche ? yb - 44 * u : yc1;
    if (g.beche) {
      const xs = [0, g.bx0, g.bx1, B].filter((x, i, a) => i === 0 || x - a[i - 1] > 1e-6);
      for (let i = 1; i < xs.length; i++) dim(sc, [xs[i - 1], yb], [xs[i], yb], 'h', yc1, f(xs[i] - xs[i - 1]), { flip: i === 1 });
      dim(sc, [g.bx1, -g.bh], [g.bx1, 0], 'v', g.bx1 + 16 * u, f(g.bh), { flip: true });
    }
    if (p > 1e-6) dim(sc, [0, yb], [p, yb], 'h', chain, f(p), { flip: true });
    dim(sc, [p, yb], [p + eb, yb], 'h', chain, f(eb));
    if (talon > 1e-6) dim(sc, [p + eb, yb], [B, yb], 'h', chain, f(talon));
    dim(sc, [0, yb], [B, yb], 'h', chain - 24 * u, f(B));
    dim(sc, [xAvT, H], [xAmT, H], 'h', H + 20 * u, f(g.e0));
    // cotes verticales à gauche
    const xl = Math.min(-0.15, g.beche ? g.bx0 - bp : 0);
    let k = 1;
    if (g.biseau && hbp < hs - 1e-6) { dim(sc, [0, 0], [0, hbp], 'v', xl - 20 * u, f(hbp), { flip: true }); k = 2; }
    dim(sc, [0, 0], [0, hs], 'v', xl - (20 + 24 * (k - 1)) * u, f(hs), { flip: true });
    dim(sc, [xAvT, hs], [xAvT, H], 'v', xl - (20 + 24 * (k - 1)) * u, f(Hv));
    dim(sc, [0, 0], [xAvT, H], 'v', xl - (44 + 24 * (k - 1)) * u, f(H));
    if (g.biseau && hbt < hs - 1e-6) dim(sc, [B, 0], [B, hbt], 'v', B + 16 * u, f(hbt), { flip: true });
    if (bp > 0) sc.text([p + eb + talon * 0.5, -bp / 2], 'Béton de propreté ' + f(bp), { h: 9, color: DIM, italic: true, halo: true });
  }

  /* ───────── Vue 1 : coupe de coffrage cotée ───────── */
  function coffrageScene(struct, g, u) {
    const sc = new Scene(u), f = F.fmtCote;
    drawOutline(sc, struct, g);
    if (struct === 'murT') murCoffrage(sc, g, u, f);
    else {
      const { Bext, Hext, ep, er, et, O, Hi } = g, G = g.g, cells = g.cells || [ep];
      dim(sc, [0, Hext], [ep, Hext], 'h', Hext + 20 * u, f(ep), { flip: true });
      cells.forEach((x0, j) => {
        dim(sc, [x0, Hext - et], [x0 + O, Hext - et], 'h', Hext + 20 * u, f(O));
        if (j < cells.length - 1) dim(sc, [x0 + O, Hext], [cells[j + 1], Hext], 'h', Hext + 20 * u, f(g.ei));
      });
      dim(sc, [Bext - ep, Hext], [Bext, Hext], 'h', Hext + 20 * u, f(ep));
      dim(sc, [0, 0], [Bext, 0], 'h', -22 * u, f(Bext));
      dim(sc, [0, 0], [0, er], 'v', -20 * u, f(er), { flip: true });
      dim(sc, [ep, er], [ep, Hext - et], 'v', -20 * u, f(Hi));
      dim(sc, [0, Hext - et], [0, Hext], 'v', -20 * u, f(et));
      dim(sc, [Bext, 0], [Bext, Hext], 'v', Bext + 24 * u, f(Hext));
      if (G > 0.001) {
        const px = ep + G / 2, py = er + G / 2;
        sc.line([px, py], [px + 0.18 * Math.min(1, O), py + 0.18 * Math.min(1, Hi)], { layer: 'KLE-Cotation', color: DIM, w: 0.8 });
        sc.text([px + 0.18 * Math.min(1, O) + 4 * u, py + 0.18 * Math.min(1, Hi) + 2 * u], 'gousset ' + f(G) + ' × ' + f(G), { anchor: 'start', h: 10, color: INK });
      }
      cells.forEach((x0) => sc.text([x0 + O / 2, er + Hi / 2], 'O = ' + f(O) + ' · Hi = ' + f(Hi), { h: 10.5, color: DIM, italic: true }));
    }
    return sc;
  }

  /* ───────── Vue 2 : élévation (mur) ou vue en plan (dalot) ───────── */
  function secondScene(struct, g, u) {
    const sc = new Scene(u), f = F.fmtCote;
    if (struct === 'murT') {
      const { L, hs, H } = g, hb = g.beche ? g.bh : 0;
      sc.poly([[0, 0], [L, 0], [L, hs], [0, hs]], { closed: true, fill: CONCRETE, w: 1.4 });
      sc.poly([[0, hs], [L, hs], [L, H], [0, H]], { closed: true, fill: '#f6f3ea', w: 1.4 });
      if (hb) sc.poly([[0, -hb], [L, -hb], [L, 0], [0, 0]], { closed: true, dash: '6 4', w: 1, color: '#7b8191' });
      if (g.tn > 0) { sc.line([-0.3, hs + g.tn], [L + 0.3, hs + g.tn], { w: 1, color: '#7b6a3a', layer: 'KLE-Cotation' }); sc.text([L + 0.35, hs + g.tn], 'TN aval', { h: 10, color: DIM, italic: true, anchor: 'start' }); }
      dim(sc, [0, -hb], [L, -hb], 'h', -hb - 20 * u, f(L));
      dim(sc, [0, 0], [0, H], 'v', -20 * u, f(H));
      sc.text([L / 2, hs + (H - hs) * 0.6], 'Parement aval du voile', { h: 10, color: DIM, italic: true });
      sc.text([L / 2, H + 12 * u], 'Élévation du plot (joints aux extrémités)' + (hb ? ' — bêche en traits cachés' : ''), { h: 10, color: DIM });
    } else {
      const { L, Bext, ep } = g;
      sc.poly([[0, 0], [L, 0], [L, Bext], [0, Bext]], { closed: true, fill: CONCRETE, w: 1.4 });
      sc.line([0, ep], [L, ep], { dash: '6 4', w: 1, color: '#7b8191' });
      sc.line([0, Bext - ep], [L, Bext - ep], { dash: '6 4', w: 1, color: '#7b8191' });
      (g.cells || []).slice(1).forEach((x1) => [x1 - g.ei, x1].forEach((y) => sc.line([0, y], [L, y], { dash: '6 4', w: 1, color: '#7b8191' })));
      sc.line([-0.3, Bext / 2], [L + 0.3, Bext / 2], { dash: '14 3 2 3', w: 0.7, color: DIM, layer: 'KLE-Cotation' });
      const ax = L / 2, ay = Bext / 2;
      sc.poly([[ax - 0.6, ay + 0.12], [ax + 0.6, ay + 0.12]], { w: 1, color: '#2d6be4', layer: 'KLE-Cotation' });
      sc.poly([[ax + 0.45, ay + 0.2], [ax + 0.6, ay + 0.12], [ax + 0.45, ay + 0.04]], { w: 1, color: '#2d6be4', layer: 'KLE-Cotation' });
      sc.text([ax, ay - 0.16], 'écoulement', { h: 10, color: '#2d6be4', italic: true });
      dim(sc, [0, 0], [L, 0], 'h', -20 * u, f(L));
      dim(sc, [L, 0], [L, ep], 'v', L + 20 * u, f(ep), { flip: true });
      if ((g.n || 1) > 1) (g.cells || []).forEach((x0, j, A) => { dim(sc, [L, x0], [L, x0 + g.O], 'v', L + 20 * u, f(g.O)); if (j < A.length - 1) dim(sc, [L, x0 + g.O], [L, A[j + 1]], 'v', L + 20 * u, f(g.ei)); });
      else dim(sc, [L, ep], [L, Bext - ep], 'v', L + 20 * u, f(g.O));
      dim(sc, [L, Bext - ep], [L, Bext], 'v', L + 20 * u, f(ep));
      dim(sc, [0, 0], [0, Bext], 'v', -20 * u, f(Bext));
      sc.text([L / 2, Bext + 12 * u], 'Vue en plan (piédroits en traits cachés)', { h: 10, color: DIM });
    }
    return sc;
  }

  /* ───────── Vue en plan ferraillée (dalot) : plot vu de dessus, nombre de cours des nappes transversales et des filants,
     positions et orientation des coupes (A-A longitudinale dans l'axe de la 1re cellule, B-B transversale). x : le long du plot (0 → L),
     y : en travers (0 → Bext). ───────── */
  function planFerrScene(struct, g, bars, rows, u) {
    const sc = new Scene(u), f = F.fmtCote, { L, ep } = g, cells = g.cells || [ep];
    // biais φ (g.biais, gr) : la coupe B-B et les aciers transversaux suivent les têtes ; largeurs vraies = largeurs de la coupe × sin φ
    const phi = (g.biais || 100) * Math.PI / 200, sb = Math.sin(phi), cot = Math.abs((g.biais || 100) - 100) < 0.01 ? 0 : -Math.cos(phi) / sb;   // même sens de biais que la vue en plan du coffrage
    const Bext = g.Bext * sb, Y = (ys) => ys * sb, P = (z, y) => [z + y * cot, y];   // y vrai (perpendiculaire à l'axe), décalage des têtes
    sc.poly([P(0, 0), P(L, 0), P(L, Bext), P(0, Bext)], { closed: true, fill: CONCRETE, w: 1.4 });
    const hid = { dash: '6 4', w: 0.9, color: '#7b8191' };
    cells.forEach((x0) => [Y(x0), Y(x0 + g.O)].forEach((y) => sc.line(P(0, y), P(L, y), hid)));
    const row = (id) => rows.find((r) => r.id === id && !r.suffix) || rows.find((r) => r.barId === id);
    const bar = (id) => bars.find((b) => b.id === id);
    const col = (id) => { const i = bars.findIndex((b) => b.id === id); return i < 0 ? INK : barColor(bars[i], i); };
    // nappe supérieure de traverse (23) : cours transversaux, espacement e, sur la longueur du plot
    const rT = row('23'), bT = bar('23'), c = 0.05;
    if (rT && bT) {
      const n = rT.n, e = bT.esp, z0 = (L - (n - 1) * e) / 2, k = Math.min(n, 7);
      const ln = (z) => sc.line(P(z, c), P(z, Bext - c), { w: 1.6, color: col('23'), layer: 'ACIERS' });   // parallèles aux têtes
      for (let i = 0; i < k; i++) ln(z0 + i * e);
      if (n > k) ln(z0 + (n - 1) * e);
      const zL = z0 + (n - 1) * e;
      dim(sc, P(z0, 0), P(zL, 0), 'h', -32 * u, n + ' cours HA' + bT.d + ' e=' + f(e) + ' (rep. 23) = ' + f(zL - z0), { color: col('23') });
    }
    // filants supérieurs de traverse (24) : cours longitudinaux, espacement e, sur la largeur
    const rF = row('24'), bF = bar('24');
    if (rF && bF) {
      const n = rF.n, e = bF.esp * sb, y0 = (Bext - (n - 1) * e) / 2, k = Math.min(n, 4), zs = L * 0.62, ze = L - c;   // filants : espacement le long des têtes → e·sin φ en vrai
      const fl = (y) => sc.line(P(zs, y), P(ze, y), { w: 1.1, color: col('24'), layer: 'ACIERS' });
      for (let i = 0; i < k; i++) fl(y0 + i * e);
      const yL = y0 + (n - 1) * e; fl(yL);
      const xd = Math.max(L, L + Bext * cot) + 24 * u;
      dim(sc, [L + yL * cot, y0], [L + yL * cot, yL], 'v', xd, n + ' HA' + bF.d + ' e=' + f(bF.esp) + ' (rep. 24)', { color: col('24'), out: true });
    }
    // coupes : B-B transversale (au milieu du plot), A-A longitudinale (dans l'axe de la 1re cellule) — traits mixtes forts aux extrémités, flèches = sens de vue
    const cut = (a, b, lab, dir) => {
      const L1 = { w: 2.2, color: INK, layer: 'KLE-Cotation' }, d = [b[0] - a[0], b[1] - a[1]], len = Math.hypot(d[0], d[1]), ux = d[0] / len, uy = d[1] / len, tl = 10 * u;
      sc.line(a, b, { w: 0.8, color: INK, dash: '14 3 2 3', layer: 'KLE-Cotation' });
      [[a, 1], [b, -1]].forEach(([P, sg]) => {
        sc.line([P[0] - sg * ux * 4 * u, P[1] - sg * uy * 4 * u], [P[0] + sg * ux * tl, P[1] + sg * uy * tl], L1);
        const Q = [P[0] - sg * ux * 4 * u, P[1] - sg * uy * 4 * u], A = [Q[0] + dir[0] * 12 * u, Q[1] + dir[1] * 12 * u];
        sc.line(Q, A, L1);
        sc.poly([[A[0] + dir[0] * 5 * u, A[1] + dir[1] * 5 * u], [A[0] - dir[1] * 3 * u, A[1] + dir[0] * 3 * u], [A[0] + dir[1] * 3 * u, A[1] - dir[0] * 3 * u]], { closed: true, fill: INK, w: 0.5, color: INK, layer: 'KLE-Cotation' });
        sc.text([Q[0] - sg * ux * 9 * u + dir[0] * 6 * u, Q[1] - sg * uy * 9 * u + dir[1] * 6 * u], lab, { h: 13, weight: 700 });
      });
    };
    const ex = 10 * u / sb;
    cut(P(L / 2, -10 * u), P(L / 2, Bext + 10 * u), 'B', [-1, 0]);   // B-B : suivant les têtes (biais)
    if (g.xCut != null) { const yA = Y(g.xCut); cut(P(-ex, yA), P(L + ex, yA), 'A', [0, 1]); }
    void ex;
    dim(sc, [0, 0], [L, 0], 'h', -50 * u, f(L));
    dim(sc, [Math.min(0, Bext * cot) - 6 * u, 0], [Math.min(0, Bext * cot) - 6 * u, Bext], 'v', Math.min(0, Bext * cot) - 24 * u, f(Bext));
    sc.text([L / 2 + Bext * cot / 2, -68 * u], 'Nappe sup. de traverse ; piédroits en traits cachés', { h: 10, color: DIM, italic: true });
    if (cot) sc.text([L / 2 + Bext * cot / 2, -82 * u], 'Biais ' + String(+(+g.biais).toFixed(1)).replace('.', ',') + ' gr : aciers transversaux // aux têtes', { h: 10, color: DIM, italic: true });
    return sc;
  }

  /* ───────── Rendu 3D du ferraillage (dalot) ─────────
     Toutes les barres d'un plot, à leurs nombres réels : barres de la coupe transversale répétées à l'espacement le long du plot,
     filants (points de la coupe) prolongés sur la longueur, U de fermeture des joints répartis sur la largeur ; béton en fantôme
     (arêtes). Repère : x en travers (coupe), y le long du plot, z vertical. Biais : barres transversales parallèles aux têtes.
     cam = { yaw, pitch, zoom, panX, panY } (comme la vue 3D de l'ouvrage) ; opt = { width, height, hide: { id: true } }. */
  function ferr3DSVG(struct, g, bars, rows, cam, opt) {
    opt = opt || {};
    const L0 = g.L || g.Lp || g.Le, L = opt.zmax ? Math.min(L0, opt.zmax) : L0, Bext = g.Bext, c = 0.05, hide = opt.hide || {};   // zmax : tranche du plot (lisibilité)
    const grp = (id) => (+id < 10 || +id >= 30 ? 'radier' : +id < 20 ? 'piedroits' : 'traverse');   // radier ou semelles (portique : 1-7, 31-37)
    const phi = (g.biais || 100) * Math.PI / 200, sb = Math.sin(phi), cs = Math.abs((g.biais || 100) - 100) < 0.01 ? 0 : Math.cos(phi);   // même sens de biais que la vue 3D du béton (y' = y + x·cot φ)
    const W3 = (xs, ys, z) => [xs * sb, z + xs * cs, ys];   // coupe (xs le long des têtes, ys vertical) + position z le long de l'axe → monde
    // copies : ensemble de l'ouvrage — plots successifs (dz) et blocs juxtaposés (dxs, le long des têtes) ; [[0, 0]] = un plot
    const copies = opt.copies && opt.copies.length ? opt.copies : [[0, 0]], tab = ['dalle', 'poutre', 'hourdis', 'entretoise', 'dt', 'mr'].indexOf(struct) >= 0;
    const segs = [];   // { a, b, col, w }
    const add = (pts, col, w, id) => { for (let i = 1; i < pts.length; i++) segs.push({ a: pts[i - 1], b: pts[i], col, w, id }); };
    const shift = (q, cp) => [q[0] + cp[0] * sb, q[1] + cp[1] + cp[0] * cs, q[2]];
    const rowN = (id) => { const r = rows.find((q) => q.barId === id); return r ? r.n : 0; };
    bars.forEach((bar, i) => {
      if (hide[bar.id] || (!tab && hide[grp(bar.id)]) || bar.kind === 'densite' || bar.about) return;
      if (tab && (hide['n:' + (bar.trans ? 'trans' : bar.nappe || bar.grp)] || hide['g:' + bar.grp])) return;
      const col = barColor(bar, i), w = Math.max(1, F.encM(bar.d) * 120), pl = bar.place || {};
      if (bar.kind === 'unite' && pl.items && pl.items.length) {   // étriers / cadres (poutres) : par zone d'espacement, symétriques
        const zs = [];
        if (bar.zone) { const zn = bar.zone, s = Math.max(0.05, zn.s || 0.2); for (let z = zn.a + s / 2; z < zn.b + 1e-9; z += s) { zs.push(z); if ((bar.mult || 1) > 1) zs.push(L0 - z); } }
        else { const n = Math.max(1, (bar.count || 1) * (bar.mult || 1)); for (let k = 0; k < n; k++) zs.push(c + (L0 - 2 * c) * (n === 1 ? 0.5 : k / (n - 1))); }
        zs.filter((z) => z <= L + 1e-9).forEach((z) => pl.items.forEach((it) => add(it.pts.map((q) => W3(q[0], q[1], z)), col, w, bar.id)));
      } else if (bar.kind === 'filant' && pl.dots && bar.zon && bar.zon.length) {   // filants des tabliers : par zone [za, zb] (lits arrêtés, chapeaux, renforts)
        bar.zon.forEach((zn) => { const za = Math.max(0, zn[0]), zb = Math.min(L, zn[1]); if (zb <= za) return; dotPositions(bar).forEach((pts) => pts.forEach((q) => add([W3(q[0], q[1], za), W3(q[0], q[1], zb)], col, w, bar.id))); });
      } else if (bar.kind === 'reparti' && pl.items && pl.items.length) {   // barres de la coupe, répétées le long du plot
        const n = rowN(bar.id) || F.barCount(bar), e = bar.esp, z0 = (L0 - (n - 1) * e) / 2;
        for (let k = 0; k < n; k++) { const z = z0 + k * e; if (z > L + 1e-9) break; pl.items.forEach((it) => add(it.pts.map((q) => W3(q[0], q[1], z)), col, w, bar.id)); }
      } else if (bar.kind === 'filant' && pl.dots) {               // filants : le long du plot
        const it = bar.longi && bar.longi.items && bar.longi.items[0], zs = it ? it.pts.map((q) => q[0]) : [c, L - c];
        const za = Math.min(...zs), zb = Math.min(L, Math.max(...zs));
        dotPositions(bar).forEach((pts) => pts.forEach((q) => add([W3(q[0], q[1], za), W3(q[0], q[1], zb)], col, w, bar.id)));
      } else if (bar.longi && bar.longi.items && !pl.items) {      // U de fermeture des joints, répartis sur la largeur
        const n = rowN(bar.id) || F.barCount(bar), x0 = c, x1 = Bext - c;
        for (let k = 0; k < n; k++) { const x = n === 1 ? (x0 + x1) / 2 : x0 + (x1 - x0) * k / (n - 1); bar.longi.items.forEach((it2) => { if (it2.pts.every((q) => q[0] <= L + 1e-9)) add(it2.pts.map((q) => W3(x, q[1], q[0])), col, w, bar.id); }); }
      }
    });
    // béton en fantôme : contours de la coupe aux deux extrémités du plot et arêtes longitudinales
    const ol = outline(struct, g), ghost = [];
    [ol.outer].concat(ol.holes).forEach((poly) => {
      [0, L].forEach((z) => { const P = poly.concat([poly[0]]).map((q) => W3(q[0], q[1], z)); for (let i = 1; i < P.length; i++) ghost.push({ a: P[i - 1], b: P[i] }); });
      poly.forEach((q) => ghost.push({ a: W3(q[0], q[1], 0), b: W3(q[0], q[1], L) }));
    });
    if (copies.length > 1 || copies[0][0] || copies[0][1]) {   // duplication pour l'ensemble de l'ouvrage
      const s0 = segs.slice(), g0 = ghost.slice(); segs.length = 0; ghost.length = 0;
      copies.forEach((cp) => { s0.forEach((q) => segs.push(Object.assign({}, q, { a: shift(q.a, cp), b: shift(q.b, cp) }))); g0.forEach((q) => ghost.push({ a: shift(q.a, cp), b: shift(q.b, cp) })); });
    }
    // projection (même caméra que la vue 3D de l'ouvrage)
    const Wv = opt.width || 900, Hv = opt.height || 600;
    const all = segs.concat(ghost), bx = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    all.forEach((sg) => [sg.a, sg.b].forEach((q) => { for (let k = 0; k < 3; k++) { bx[k] = Math.min(bx[k], q[k]); bx[k + 3] = Math.max(bx[k + 3], q[k]); } }));
    const cx = (bx[0] + bx[3]) / 2, cy = (bx[1] + bx[4]) / 2, cz = (bx[2] + bx[5]) / 2;
    const cyw = Math.cos(cam.yaw), syw = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const diag = Math.hypot(bx[3] - bx[0], bx[4] - bx[1], bx[5] - bx[2]) || 1, k = Math.min(Wv, Hv * 1.6) / diag * 0.95 * (cam.zoom || 1);
    const Pj = (q) => { const X = q[0] - cx, Y = q[1] - cy, Z = q[2] - cz, x1 = X * cyw - Y * syw, y1 = X * syw + Y * cyw; return [Wv / 2 + (cam.panX || 0) + x1 * k, Hv / 2 + (cam.panY || 0) - (Z * cp + y1 * sp) * k, y1 * cp - Z * sp]; };
    const gl = ghost.map((sg) => { const a = Pj(sg.a), b = Pj(sg.b); return `M${a[0].toFixed(1)} ${a[1].toFixed(1)}L${b[0].toFixed(1)} ${b[1].toFixed(1)}`; }).join('');
    const pr = segs.map((sg) => { const a = Pj(sg.a), b = Pj(sg.b); return { a, b, d: (a[2] + b[2]) / 2, col: sg.col, w: sg.w, id: sg.id }; }).sort((p1, p2) => p2.d - p1.d);
    const kw = Math.max(0.6, Math.min(3, k / 120));
    const lines = pr.map((q) => `<path data-bar="${q.id}" d="M${q.a[0].toFixed(1)} ${q.a[1].toFixed(1)}L${q.b[0].toFixed(1)} ${q.b[1].toFixed(1)}" stroke="${q.col}" stroke-width="${(q.w * kw).toFixed(2)}" stroke-linecap="round"/>`).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Wv} ${Hv}" role="img" aria-label="Vue 3D du ferraillage"><rect width="${Wv}" height="${Hv}" fill="#fff"/>`
      + `<path d="${gl}" fill="none" stroke="#9aa3b2" stroke-width="0.8" stroke-dasharray="5 3"/><g fill="none">${lines}</g></svg>`;
  }

  /* Vue 3D du ferraillage d'un appui (semelle, fûts ou voile, chevêtre ou sommier, garde-grève), même caméra que la vue 3D de l'ouvrage */
  function appui3DSVG(comps, cam, opt) {
    opt = opt || {}; const hide = opt.hide || {}, segs = [], ghost = [], c = opt.c || 0.04;
    const add = (pts, b, i) => { if (hide[b.id] || hide['g:' + b.grp]) return; const col = barColor(b, i), w = Math.max(1, F.encM(b.d) * 120); for (let k = 1; k < pts.length; k++) segs.push({ a: pts[k - 1], b: pts[k], col, w, id: b.id }); };
    const box = (x0, y0, z0, x1, y1, z1) => { const P = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; [z0, z1].forEach((z) => P.forEach((p, k) => ghost.push({ a: [p[0], p[1], z], b: [P[(k + 1) % 4][0], P[(k + 1) % 4][1], z] }))); P.forEach((p) => ghost.push({ a: [p[0], p[1], z0], b: [p[0], p[1], z1] })); };
    const cyl = (x, y, R, z0, z1) => { for (let k = 0; k < 24; k++) { const a = 2 * Math.PI * k / 24, b2 = 2 * Math.PI * (k + 1) / 24; [z0, z1].forEach((z) => ghost.push({ a: [x + R * Math.cos(a), y + R * Math.sin(a), z], b: [x + R * Math.cos(b2), y + R * Math.sin(b2), z] })); if (k % 6 === 0) ghost.push({ a: [x + R * Math.cos(a), y + R * Math.sin(a), z0], b: [x + R * Math.cos(a), y + R * Math.sin(a), z1] }); } };
    const cnt = (b) => (F.barCount ? F.barCount(b) : b.count || 0), steps = (L, e, max) => { const n = Math.max(1, Math.min(max || 80, Math.floor(L / Math.max(0.05, e || 0.2)))); return Array.from({ length: n + 1 }, (_, k) => k * L / n); };
    const G = {}; comps.forEach((q) => { if (!G[q.struct]) G[q.struct] = q; });
    const sem = G.sem, fut = G.fut, chev = G.chev, gg = G.gg;
    const Lx = chev ? chev.g.L : sem ? sem.g.L : 10, eS = sem ? sem.g.e : 0, Hf = fut ? fut.g.H : 0, zC = eS + Hf, hC = chev ? chev.g.h : 0, x0 = -Lx / 2;
    let bi = 0;
    if (sem) { const g = sem.g, X = g.L / 2, Y = g.B / 2; box(-X, -Y, 0, X, Y, g.e);
      sem.bars.forEach((b) => { bi++; const r = b.role || '';
        if (/Nappe/.test(r)) { const sup = /supérieure/.test(r), tr = /transversale/.test(r), z = sup ? g.e - c - 0.02 : c + (tr ? 0 : 0.03); if (tr) steps(2 * Y - 2 * c, b.esp, 60).forEach((v) => add([[-X + c, -Y + c + v, z], [X - c, -Y + c + v, z]], b, bi)); else steps(2 * X - 2 * c, b.esp, 60).forEach((v) => add([[-X + c + v, -Y + c, z], [-X + c + v, Y - c, z]], b, bi)); }
        else if (/U de rive|Cadres de rive/.test(r)) { const sB = /côtés B/.test(r); steps((sB ? 2 * X : 2 * Y) - 2 * c, b.esp, 40).forEach((v) => { if (sB) { [-Y + c, Y - c].forEach((y) => add([[-X + c + v, y, c], [-X + c + v, y, g.e - c]], b, bi)); } else { [-X + c, X - c].forEach((x) => add([[x, -Y + c + v, c], [x, -Y + c + v, g.e - c]], b, bi)); } }); }
      }); }
    if (fut) { const g = fut.g, xs = chev ? (chev.g.xs || [Lx / 2]).map((x) => x0 + x) : [0], rect = g.rect || !(g.D > 0) || g.b > 0, D = g.D, bb = g.b || D;
      xs.forEach((xc) => { if (rect) box(xc - bb / 2, -D / 2, eS, xc + bb / 2, D / 2, zC); else cyl(xc, 0, D / 2, eS, zC);
        fut.bars.forEach((b) => { bi++; const r = b.role || '';
          if (/longitudinales/i.test(r)) { const n = Math.max(4, Math.round(cnt(b) / Math.max(1, fut.mult || 1) / (rect ? 1 : 1))); const pts = []; if (rect) { const a = bb - 2 * c, d = D - 2 * c, per = 2 * (a + d); for (let k = 0; k < n; k++) { let t = per * k / n; if (t < a) pts.push([xc - a / 2 + t, -d / 2]); else if ((t -= a) < d) pts.push([xc + a / 2, -d / 2 + t]); else if ((t -= d) < a) pts.push([xc + a / 2 - t, d / 2]); else { t -= a; pts.push([xc - a / 2, d / 2 - t]); } } } else for (let k = 0; k < n; k++) { const a = 2 * Math.PI * k / n; pts.push([xc + (D / 2 - c) * Math.cos(a), (D / 2 - c) * Math.sin(a)]); }
            pts.forEach((p) => add([[p[0], p[1], Math.max(c, eS - 1.25)], [p[0], p[1], zC + Math.min(hC - c, 1.0)]], b, bi)); }
          else if (/Cerces|Cadres/.test(r)) steps(Hf, b.esp || 0.15, 70).forEach((v) => { const z = eS + v; if (rect) { const a = bb / 2 - c, d = D / 2 - c; add([[xc - a, -d, z], [xc + a, -d, z], [xc + a, d, z], [xc - a, d, z], [xc - a, -d, z]], b, bi); } else { const P = []; for (let k = 0; k <= 20; k++) { const a = 2 * Math.PI * k / 20; P.push([xc + (D / 2 - c) * Math.cos(a), (D / 2 - c) * Math.sin(a), z]); } add(P, b, bi); } });
        }); }); }
    if (chev) { const g = chev.g, Y = g.b / 2; box(x0, -Y, zC, x0 + g.L, Y, zC + g.h);
      chev.bars.forEach((b) => { bi++; const r = b.role || '';
        if (/Aciers (supérieurs|inférieurs)/.test(r)) { const sup = /supérieurs/.test(r), dz = (b.d + Math.max(b.d, 25)) / 1000; (b.perLit || [cnt(b)]).forEach((nj, j) => { const z = sup ? zC + g.h - c - 0.02 - j * dz : zC + c + 0.02 + j * dz, n = Math.max(2, Math.min(60, nj)); for (let k = 0; k < n; k++) { const y = -Y + c + (2 * Y - 2 * c) * k / (n - 1); add([[x0 + c, y, z], [x0 + g.L - c, y, z]], b, bi); } }); }
        else if (/peau/i.test(r)) [0.35, 0.65].forEach((t) => [-Y + c, Y - c].forEach((y) => add([[x0 + c, y, zC + g.h * t], [x0 + g.L - c, y, zC + g.h * t]], b, bi)));
        else if (/Étriers en U|Cadres intérieurs|^Cadres/.test(r) || /Cadres et etriers/.test(r)) { if (/Chapeaux/.test(r)) return; steps(g.L - 2 * c, b.esp || 0.15, 80).forEach((v) => { const x = x0 + c + v; add([[x, -Y + c, zC + c], [x, Y - c, zC + c], [x, Y - c, zC + g.h - c], [x, -Y + c, zC + g.h - c], [x, -Y + c, zC + c]], b, bi); }); }
      }); }
    if (gg && chev) { const g = gg.g, Y = chev.g.b / 2, y1 = Y, y0 = Y - g.egg, z0 = zC + hC, z1 = z0 + g.hgg; box(x0, y0, z0, x0 + g.Lgg, y1, z1);
      gg.bars.forEach((b) => { bi++; if (b.esp > 0 && /vertic|Verticaux|attentes|Aciers/i.test(b.role || '')) steps(g.Lgg - 2 * c, b.esp, 70).forEach((v) => [y0 + c, y1 - c].forEach((y) => add([[x0 + c + v, y, z0 - 0.5], [x0 + c + v, y, z1 - c]], b, bi))); else if (b.esp > 0) steps(g.hgg - 2 * c, b.esp, 30).forEach((v) => [y0 + c, y1 - c].forEach((y) => add([[x0 + c, y, z0 + c + v], [x0 + g.Lgg - c, y, z0 + c + v]], b, bi))); }); }
    // projection (même caméra que la vue 3D de l'ouvrage)
    const Wv = opt.width || 900, Hv = opt.height || 600, all = segs.concat(ghost), bx = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    all.forEach((sg) => [sg.a, sg.b].forEach((q) => { for (let k = 0; k < 3; k++) { bx[k] = Math.min(bx[k], q[k]); bx[k + 3] = Math.max(bx[k + 3], q[k]); } }));
    const cx = (bx[0] + bx[3]) / 2, cy = (bx[1] + bx[4]) / 2, cz = (bx[2] + bx[5]) / 2, cyw = Math.cos(cam.yaw), syw = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const diag = Math.hypot(bx[3] - bx[0], bx[4] - bx[1], bx[5] - bx[2]) || 1, k = Math.min(Wv, Hv * 1.6) / diag * 0.95 * (cam.zoom || 1);
    const Pj = (q) => { const X = q[0] - cx, Y = q[1] - cy, Z = q[2] - cz, x1 = X * cyw - Y * syw, y1 = X * syw + Y * cyw; return [Wv / 2 + (cam.panX || 0) + x1 * k, Hv / 2 + (cam.panY || 0) - (Z * cp + y1 * sp) * k, y1 * cp - Z * sp]; };
    const gl = ghost.map((sg) => { const a = Pj(sg.a), b = Pj(sg.b); return `M${a[0].toFixed(1)} ${a[1].toFixed(1)}L${b[0].toFixed(1)} ${b[1].toFixed(1)}`; }).join('');
    const pr = segs.map((sg) => { const a = Pj(sg.a), b = Pj(sg.b); return { a, b, d: (a[2] + b[2]) / 2, col: sg.col, w: sg.w, id: sg.id }; }).sort((p1, p2) => p2.d - p1.d), kw = Math.max(0.6, Math.min(3, k / 120));
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Wv} ${Hv}" role="img" aria-label="Vue 3D du ferraillage de l’appui"><rect width="${Wv}" height="${Hv}" fill="#fff"/><path d="${gl}" fill="none" stroke="#9aa3b2" stroke-width="0.8" stroke-dasharray="5 3"/><g fill="none">`
      + pr.map((q) => `<path data-bar="${q.id}" d="M${q.a[0].toFixed(1)} ${q.a[1].toFixed(1)}L${q.b[0].toFixed(1)} ${q.b[1].toFixed(1)}" stroke="${q.col}" stroke-width="${(q.w * kw).toFixed(2)}" stroke-linecap="round"/>`).join('') + '</g></svg>';
  }

  /* ───────── Barres en coupe ───────── */
  /* ───────── Trajets cintrés ─────────
     Un trajet est une liste de sommets {p:[x,y], b} où b est le « bulge » DXF du segment
     qui part de ce sommet : b = tan(angle balayé / 4), positif dans le sens trigonométrique
     (repère y vers le haut). b = 0 : segment droit. */

  /* Arrondit les angles d'une polyligne avec un rayon R (rayon à l'axe). */
  function filletPath(pts, R) {
    const n = pts.length, out = [{ p: pts[0].slice(), b: 0 }];
    for (let i = 1; i < n - 1; i++) {
      const P = pts[i], A = pts[i - 1], C = pts[i + 1];
      const v1 = [P[0] - A[0], P[1] - A[1]], v2 = [C[0] - P[0], C[1] - P[1]];
      const l1 = Math.hypot(v1[0], v1[1]), l2 = Math.hypot(v2[0], v2[1]);
      if (l1 < 1e-9 || l2 < 1e-9) continue;
      const u1 = [v1[0] / l1, v1[1] / l1], u2 = [v2[0] / l2, v2[1] / l2];
      const cr = u1[0] * u2[1] - u1[1] * u2[0], th = Math.atan2(Math.abs(cr), u1[0] * u2[0] + u1[1] * u2[1]);
      if (th < 1e-4 || th > Math.PI - 1e-3) { out.push({ p: P.slice(), b: 0 }); continue; }
      // longueur de tangente bornée par les segments voisins (moitié, ou totalité aux extrémités)
      const tmax = Math.min(l1 * (i === 1 ? 0.98 : 0.5), l2 * (i === n - 2 ? 0.98 : 0.5));
      const t = Math.min(R * Math.tan(th / 2), tmax);
      out.push({ p: [P[0] - u1[0] * t, P[1] - u1[1] * t], b: Math.sign(cr) * Math.tan(th / 4) });
      out.push({ p: [P[0] + u2[0] * t, P[1] + u2[1] * t], b: 0 });
    }
    out.push({ p: pts[n - 1].slice(), b: 0 });
    return out;
  }

  /* Points d'un arc défini par sa corde A→B et son bulge. */
  function arcPts(A, B, b, k) {
    const th = 4 * Math.atan(b), cx = (A[0] + B[0]) / 2, cy = (A[1] + B[1]) / 2;
    const dx = B[0] - A[0], dy = B[1] - A[1], c = Math.hypot(dx, dy);
    const h = c / 2 / Math.tan(th / 2); // distance signée du milieu de corde au centre
    const O = [cx - dy / c * h, cy + dx / c * h], r = Math.hypot(A[0] - O[0], A[1] - O[1]);
    const a0 = Math.atan2(A[1] - O[1], A[0] - O[0]), out = [];
    for (let i = 1; i <= k; i++) { const t = a0 + th * i / k; out.push([O[0] + r * Math.cos(t), O[1] + r * Math.sin(t)]); }
    return out;
  }
  /* Échantillonne un trajet (pour les emprises, la longueur, les croquis DXF…). */
  function samplePath(path, k) {
    const pts = [path[0].p];
    for (let i = 0; i < path.length - 1; i++) {
      if (Math.abs(path[i].b) > 1e-9) arcPts(path[i].p, path[i + 1].p, path[i].b, k || 8).forEach((q) => pts.push(q));
      else pts.push(path[i + 1].p);
    }
    return pts;
  }
  /* Longueur exacte d'un trajet (arcs compris). */
  function pathLength(path) {
    let L = 0;
    for (let i = 0; i < path.length - 1; i++) {
      const A = path[i].p, B = path[i + 1].p, c = Math.hypot(B[0] - A[0], B[1] - A[1]), b = path[i].b;
      if (Math.abs(b) < 1e-9) L += c;
      else { const th = Math.abs(4 * Math.atan(b)); L += th * c / (2 * Math.sin(th / 2)); }
    }
    return L;
  }
  /* Crosse d'extrémité : arc de rayon R balayant alpha à partir de P (direction dirDeg), puis retour droit. */
  function hookArc(P, dirDeg, side, alpha, R, straight) {
    const ux = Math.cos(rad(dirDeg)), uy = Math.sin(rad(dirDeg));
    const nx = side > 0 ? -uy : uy, ny = side > 0 ? ux : -ux;
    const C = [P[0] + nx * R, P[1] + ny * R], sw = side * rad(alpha);
    const vx = P[0] - C[0], vy = P[1] - C[1];
    const Q = [C[0] + vx * Math.cos(sw) - vy * Math.sin(sw), C[1] + vx * Math.sin(sw) + vy * Math.cos(sw)];
    const fd = rad(dirDeg + side * alpha);
    return { b: Math.sign(side) * Math.tan(rad(alpha) / 4), Q, E: [Q[0] + straight * Math.cos(fd), Q[1] + straight * Math.sin(fd)] };
  }

  /* Trajet d'une barre (axe), angles cintrés au mandrin et crosses comprises. */
  function barPath(bar, item, params) {
    const dm = F.encM(bar.d), D = F.mandrin(bar.d, params.norme), R = D / 2 + dm / 2; // nu intérieur au mandrin, axe à Ø encombrement / 2
    const segs = bar.segs, n = segs.length, hooks = bar.hooks || [0, 0], sides = bar.sides || [1, -1];
    const tr = (a) => { if (item.mx) a = 180 - a; if (item.my) a = -a; return a; };
    const sideF = (item.mx ? -1 : 1) * (item.my ? -1 : 1);
    let main, dirS, dirE, sS = sides[0] * sideF, sE = sides[1] * sideF;
    if (item.pts) {
      // trajet donné à l'axe ; les extrémités à crosse sont raccourcies de (D/2 + Ø)
      main = item.pts.map((q) => q.slice());
      const cut = (P, Q, d) => { const v = [Q[0] - P[0], Q[1] - P[1]], l = Math.hypot(v[0], v[1]) || 1, k = Math.min(d, l * 0.9) / l; P[0] += v[0] * k; P[1] += v[1] * k; };
      if (hooks[0]) cut(main[0], main[1], D / 2 + dm);
      if (hooks[1]) cut(main[main.length - 1], main[main.length - 2], D / 2 + dm);
      const ang = (P, Q) => Math.atan2(Q[1] - P[1], Q[0] - P[0]) * 180 / Math.PI;
      dirS = ang(main[0], main[1]); dirE = ang(main[main.length - 2], main[main.length - 1]);
      if (item.hs) { sS = item.hs[0]; sE = item.hs[1]; }
    } else {
      const lens = segs.map((s, i) => {
        let l = s.l;
        if (i > 0 && F.deviation(segs[i - 1].a, s.a) > 1e-6) l -= dm / 2;
        if (i < n - 1 && F.deviation(s.a, segs[i + 1].a) > 1e-6) l -= dm / 2;
        if (i === 0 && hooks[0]) l -= D / 2 + dm;
        if (i === n - 1 && hooks[1]) l -= D / 2 + dm;
        if (item.shrink && item.shrink.seg === i) l -= item.shrink.by;
        return Math.max(l, 0.005);
      });
      let x = item.x0, y = item.y0;
      if (hooks[0]) { const a0 = rad(tr(segs[0].a)); x += (D / 2 + dm) * Math.cos(a0); y += (D / 2 + dm) * Math.sin(a0); }
      main = [[x, y]];
      segs.forEach((s, i) => { const a = rad(tr(s.a)); x += lens[i] * Math.cos(a); y += lens[i] * Math.sin(a); main.push([x, y]); });
      dirS = tr(segs[0].a); dirE = tr(segs[n - 1].a);
    }
    const path = filletPath(main, R);
    if (hooks[1]) {
      const h = hookArc(main[main.length - 1], dirE, sE, hooks[1], R, F.hookStraight(hooks[1], bar.d / 1000, params.norme));
      path[path.length - 1].b = h.b; path.push({ p: h.Q, b: 0 }, { p: h.E, b: 0 });
    }
    if (hooks[0]) {
      const h = hookArc(main[0], dirS + 180, sS, hooks[0], R, F.hookStraight(hooks[0], bar.d / 1000, params.norme));
      path.unshift({ p: h.E, b: 0 }, { p: h.Q, b: -h.b });
    }
    return { path, main, pts: samplePath(path), R };
  }

  function dotPositions(bar) {
    const n = F.barCount(bar), out = [];
    (bar.place.dots || []).forEach((ln) => {
      const pts = [];
      if (ln.mode === 'poly') {
        const P = ln.pts, cum = [0];
        for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
        const T = cum[cum.length - 1];
        for (let i = 0; i < n; i++) {
          const s = n === 1 ? T / 2 : T * i / (n - 1);
          let k = 1; while (k < P.length - 1 && cum[k] < s) k++;
          const t = (s - cum[k - 1]) / ((cum[k] - cum[k - 1]) || 1);
          pts.push([P[k - 1][0] + (P[k][0] - P[k - 1][0]) * t, P[k - 1][1] + (P[k][1] - P[k - 1][1]) * t]);
        }
      } else if (ln.mode === 'list') {   // positions données une à une (paquets de barres)
        ln.pts.slice(0, n).forEach((q) => pts.push(q.slice()));
      } else if (ln.mode === 'stepY') {
        const [A, B] = ln.line;
        for (let i = 0; i < n; i++) { const y = ln.y0 - bar.esp * i; pts.push([A[0] + (B[0] - A[0]) * (y - A[1]) / (B[1] - A[1]), y]); }
      } else if (ln.mode === 'step') {
        for (let i = 0; i < n; i++) pts.push([ln.a[0] + ln.dir[0] * bar.esp * i, ln.a[1] + ln.dir[1] * bar.esp * i]);
      } else {
        for (let i = 0; i < n; i++) {
          const t = n === 1 ? 0.5 : i / (n - 1);
          pts.push([ln.a[0] + (ln.b[0] - ln.a[0]) * t, ln.a[1] + (ln.b[1] - ln.a[1]) * t]);
        }
      }
      out.push(pts);
    });
    return out;
  }

  /* ───────── Repérage façon plans KLE ─────────
     Barres façonnées : bulle cerclée rangée en colonne à gauche ou à droite de la coupe, ligne d'attache
     orthogonale (horizontale depuis la bulle, coude à 90° si besoin) terminée par une flèche pleine posée
     sur la barre ; texte de quantité « 60HA10 » au-dessus du premier segment.
     Barres réparties (points) : pas de bulle ; marqueur rouge en équerre à chaque extrémité de rangée.
     Le côté d'approche est choisi en lançant des rayons depuis le point d'attache vers le contour du béton. */

  /* Distance t > 0 du premier bord de polygone rencontré par le rayon P + t·d (d unitaire). */
  function rayHit(P, d, polys) {
    let best = Infinity;
    polys.forEach((poly) => {
      for (let i = 0; i < poly.length; i++) {
        const A = poly[i], B = poly[(i + 1) % poly.length], ex = B[0] - A[0], ey = B[1] - A[1];
        const den = d[0] * ey - d[1] * ex;
        if (Math.abs(den) < 1e-12) continue;
        const ax = A[0] - P[0], ay = A[1] - P[1], t = (ax * ey - ay * ex) / den, q = (ax * d[1] - ay * d[0]) / den;
        if (t > 1e-7 && q >= -1e-9 && q <= 1 + 1e-9) best = Math.min(best, t);
      }
    });
    return best;
  }
  const segFree = (A, B, polys) => { const v = vsub(B, A), l = Math.hypot(v[0], v[1]); return l < 1e-9 || rayHit(A, vmul(v, 1 / l), polys) >= l - 1e-9; };

  /* Marqueurs aux extrémités des rangées de points : trait perpendiculaire vers le parement le plus
     proche (jusqu'au-delà du béton) puis petit retour vers l'intérieur de la rangée, numéro à côté.
     Convention ADFER : la première apparition d'un repère est le « vrai repère » (noir), les suivantes
     sont des « faux repères » (rouge). used : repères déjà apparus. */
  function rowMarkers(sc, rows, polys, used) {
    const u = sc.u, boxes = [];
    used = used || new Set();
    const seenHere = new Set();
    const boxOf = (T, txt, anchor) => { const w = txt.length * 9 * 0.56 * u, h = 9 * u, x0 = anchor === 'start' ? T[0] : anchor === 'end' ? T[0] - w : T[0] - w / 2; return [x0 - u, T[1] - h / 2, x0 + w + u, T[1] + h / 2]; };
    const hit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
    rows.forEach((rw) => {
      const P = rw.pts; if (!P.length) return;
      const faux = used.has(rw.id); seenHere.add(rw.id); // toutes les rangées d'une même répartition : même statut
      const MK = faux ? { color: RED, aci: 1, faux: true } : { color: INK };
      // direction nominale de la rangée (les points ont pu être légèrement poussés au contact des barres)
      const dn = rw.dir ? vunit(rw.dir) : null, sgn = (v) => (dn && (v[0] * dn[0] + v[1] * dn[1]) < 0 ? vmul(dn, -1) : dn);
      const ends = P.length === 1 ? [[P[0], rw.dir || [1, 0]]] : [[P[0], sgn(vsub(P[0], P[1])) || vunit(vsub(P[0], P[1]))], [P[P.length - 1], sgn(vsub(P[P.length - 1], P[P.length - 2])) || vunit(vsub(P[P.length - 1], P[P.length - 2]))]];
      ends.forEach(([E, d]) => {
        const n1 = [-d[1], d[0]], n2 = [d[1], -d[0]], t1 = rayHit(E, n1, polys), t2 = rayHit(E, n2, polys);
        const n = t1 <= t2 ? n1 : n2, t = Math.min(t1, t2, 0.6);
        const A = vadd(E, vmul(n, rw.r + 1.5 * u)), B = vadd(E, vmul(n, Math.max(t + 6 * u, rw.r + 9 * u))), C = vadd(B, vmul(d, -8 * u));
        sc.poly([A, B, C], Object.assign({ layer: 'REPERAGE', w: 0.9, barId: rw.id, cls: 'mk', hitW: 8, cap: 'butt' }, MK));
        const along = Math.abs(d[0]) > Math.abs(d[1]); // rangée plutôt horizontale : numéro au-dessus/au-dessous du retour
        let T = along ? vadd(C, vadd(vmul(d, -4 * u), vmul(n, 5 * u))) : vadd(C, vadd(vmul(d, -3 * u), vmul(n, 7 * u)));
        const anchor = along ? 'middle' : (n[0] < 0 ? 'end' : 'start');
        // numéro déjà occupé par un autre marqueur : on l'écarte le long de la rangée, vers l'intérieur
        for (let k = 0; k < 4 && boxes.some((b) => hit(b, boxOf(T, rw.id, anchor))); k++) T = vadd(T, vmul(d, -9 * u));
        boxes.push(boxOf(T, rw.id, anchor));
        sc.text(T, rw.id, Object.assign({ layer: 'REPERAGE', h: 9, barId: rw.id, cls: 'mkt', anchor }, MK));
      });
    });
    seenHere.forEach((id) => used.add(id));
  }

  /* Bulles, lignes d'attache orthogonales, flèches et quantités. tags : {id, p, dir, wM, qty}. */
  function placeReperes(sc, tags, polys, obst) {
    const u = sc.u, R = 10, G = (2 * R + 5) * u, LV = 22 * u;
    const bb = bounds(sc), cx = (bb[0] + bb[2]) / 2, W = bb[2] - bb[0];
    const colX = [bb[0] - (R + 46) * u, bb[2] + (R + 46) * u];
    // rayon libre : sortie du béton sans y rentrer plus loin (sinon la ligne traverserait un vide ou un autre élément)
    const ray = (P, d) => { const t = rayHit(P, d, polys); return { t, ok: isFinite(t) && !isFinite(rayHit(vadd(P, vmul(d, t + 1e-4)), d, polys)) }; };
    const pick = (A, B) => (A.ok && B.ok ? (A.t <= B.t ? 0 : 1) : A.ok ? 0 : B.ok ? 1 : (A.t <= B.t ? 0 : 1));
    const nearH = Math.max(0.35, 0.14 * W);
    const vertOf = (t, P) => { const D = ray(P, [0, -1]), U = ray(P, [0, 1]), k = pick(D, U); t.vert = k ? 1 : -1; t.reach = k ? P[1] + U.t : P[1] - D.t; return { D, U, k }; };
    const sideUp = (t, P) => { // côté d'où l'horizontale au-dessus de l'élément ne recoupe pas le béton
      const y = t.reach + 16 * u, f0 = segFree([P[0], y], [colX[0], y], polys), f1 = segFree([P[0], y], [colX[1], y], polys);
      return f0 && !f1 ? 0 : f1 && !f0 ? 1 : (P[0] - bb[0] <= bb[2] - P[0] ? 0 : 1);
    };
    const toHB = (t) => { t.kind = 'HB'; const r = vertOf(t, t.p); if (r.D.ok) { t.vert = -1; t.reach = t.p[1] - r.D.t; } /* par dessous de préférence */ t.side = t.vert < 0 ? (t.p[0] < cx ? 0 : 1) : sideUp(t, t.p); delete t.want; };
    // point d'attache dégagé : aucune autre barre ne croise ce point (sinon la flèche tomberait sur elle)
    const clear = (P, id, wM) => !(obst || []).some((o) => {
      if (o.id === id) return false; // une barre tangente (distance = somme des demi-épaisseurs) ne gêne pas
      const ab = vsub(o.b, o.a), L2 = ab[0] * ab[0] + ab[1] * ab[1], k = L2 ? Math.max(0, Math.min(1, ((P[0] - o.a[0]) * ab[0] + (P[1] - o.a[1]) * ab[1]) / L2)) : 0;
      return Math.hypot(P[0] - o.a[0] - ab[0] * k, P[1] - o.a[1] - ab[1] * k) < o.h + 0.25 * (wM || 0);
    });
    const orig = tags.map((t) => ({ p: t.p.slice(), dir: t.dir.slice() })), usedX = [];
    const freeX = (x) => usedX.every((v) => Math.abs(v - x) > 12 * u);
    const layout = () => {
      tags.forEach((t, i) => { t.p = orig[i].p.slice(); t.dir = orig[i].dir.slice(); ['kind', 'side', 'want', 'near', 'vert', 'reach', 'ub', 'lb', 'by'].forEach((k) => delete t[k]); });
      usedX.length = 0; // abscisses des tronçons verticaux déjà pris (deux attaches ne doivent pas se superposer)
      tags.forEach((t) => {
        const d = t.dir;
        if (Math.abs(d[1]) >= Math.abs(d[0])) { // barre verticale à cet endroit : arrivée horizontale
          if (!clear(t.p, t.id, t.wM)) {
            const alt = [0.6, 0.5, 0.7, 0.4, 0.8, 0.3, 0.85, 0.2].sort((x, y) => Math.abs(x - t.t0) - Math.abs(y - t.t0))
              .map((tt) => vadd(t.a, vmul(vsub(t.b, t.a), tt))).find((Q) => clear(Q, t.id, t.wM));
            if (alt) t.p = alt;
          }
          const P = t.p, Lr = ray(P, [-1, 0]), Rr = ray(P, [1, 0]), k = pick(Lr, Rr), near = k ? Rr : Lr;
          if (near.ok && near.t <= nearH && !t.forceHB) { t.kind = 'H'; t.side = k; t.want = P[1]; t.near = near.t; } else toHB(t);
          return;
        }
        // barre horizontale : bulle hors du béton si l'élément est mince, sinon attache locale (voile) ;
        // le point d'attache glisse le long du segment pour éviter un passage sous le voile
        const ts = [t.t0].concat([0.5, 0.3, 0.7, 0.2, 0.8, 0.12, 0.88].filter((x) => Math.abs(x - t.t0) > 0.02).sort((x, y) => Math.abs(x - t.t0) - Math.abs(y - t.t0)));
        // segment d'origine d'abord, puis les autres segments plutôt horizontaux de la barre, du plus proche au plus lointain
        const M = t.main || [t.a, t.b], s0 = t.seg || 0, segs = [];
        for (let k = 0; k < M.length - 1; k++) { const v = vsub(M[k + 1], M[k]); if (k === s0 || Math.abs(v[0]) > Math.abs(v[1])) segs.push([M[k], M[k + 1], Math.abs(k - s0)]); }
        (t.extra || []).forEach((q) => segs.push([q[0], q[1], 99])); // autres tronçons visibles de la barre (coupe A-A interrompue)
        segs.sort((x, y) => x[2] - y[2]);
        let best = null;
        for (const [A, B] of segs) for (const tt of ts) {
          const P = vadd(A, vmul(vsub(B, A), tt)), r = vertOf(t, P), c = r.k ? r.U : r.D;
          if (!(c.ok && c.t <= 0.6 && (r.D.t + r.U.t <= 1.2 || (!r.k && c.t <= 0.25) || c.t <= 0.12) && clear(P, t.id, t.wM))) continue;
          if ((t.avoid || []).some((q) => P[0] >= q[0] - 6 * u && P[0] <= q[1] + 6 * u)) continue; // hors de l'horizontale finale d'une autre attache
          const dmin = usedX.reduce((m, v) => Math.min(m, Math.abs(v - P[0])), Infinity);
          if (freeX(P[0])) { best = { P, A, B }; break; }
          if (!best || dmin > best.dmin) best = { P, A, B, dmin };
        }
        if (best) { const P = best.P; vertOf(t, P); usedX.push(P[0]); t.p = P; t.dir = vunit(vsub(best.B, best.A)); t.kind = 'V'; t.side = t.vert < 0 ? (P[0] < cx ? 0 : 1) : sideUp(t, P); return; }
        const Lr = ray(t.p, [-1, 0]), Rr = ray(t.p, [1, 0]);
        t.kind = 'VL'; t.side = pick(Lr, Rr); t.want = t.p[1] + (t.vlUp ? 30 : -30) * u; delete t.vert;
      });
      // deux arrivées horizontales à la même hauteur du même côté : la plus éloignée du parement passe par dessous
      tags.filter((t) => t.kind === 'H').sort((a, b) => a.near - b.near).forEach((t, i, arr) => {
        const busy = (y) => arr.slice(0, i).some((o) => o.kind === 'H' && o.side === t.side && Math.abs(o.p[1] - y) < G);
        if (!busy(t.p[1])) return;
        // d'abord glisser le long de la barre vers une hauteur libre, sinon passer par dessous
        const alt = [0.5, 0.35, 0.65, 0.25, 0.75, 0.15, 0.85].map((tt) => vadd(t.a, vmul(vsub(t.b, t.a), tt)))
          .filter((Q) => !busy(Q[1]) && clear(Q, t.id, t.wM)).sort((A, B) => Math.abs(A[1] - t.p[1]) - Math.abs(B[1] - t.p[1]))[0];
        if (alt) { t.p = alt; t.want = alt[1]; } else toHB(t);
      });
      const xv = (t) => (t.kind === 'HB' ? t.p[0] + (t.side ? 1 : -1) * (t.hbOff || 8 * u) : t.p[0]); // abscisse du tronçon vertical
      // niveaux des attaches passant sous (ou au-dessus de) la coupe : la plus proche de la colonne au niveau
      // le plus proche du béton, pour qu'aucune ligne n'en croise une autre
      [0, 1].forEach((sd) => [-1, 1].forEach((vt) => {
        const grp = tags.filter((t) => t.side === sd && t.vert === vt && (t.kind === 'V' || t.kind === 'HB'))
          .sort((a, b) => Math.abs(xv(a) - colX[sd]) - Math.abs(xv(b) - colX[sd]));
        let y = vt < 0 ? bb[1] - 16 * u + LV : -Infinity;
        grp.forEach((t) => {
          if (vt < 0) { y -= LV; t.want = y; t.ub = y; }
          else { y = Math.max(t.reach + 16 * u, y + LV); t.want = y; t.lb = y; }
        });
      }));
      // colonnes : espacement régulier sans chevauchement (descente puis remontée pour les bornes basses)
      [0, 1].forEach((sd) => {
        const list = tags.filter((t) => t.side === sd).sort((a, b) => b.want - a.want);
        list.forEach((t, i) => { t.by = i ? Math.min(t.want, list[i - 1].by - G) : t.want; if (t.ub != null) t.by = Math.min(t.by, t.ub); });
        for (let i = list.length - 1; i >= 0; i--) {
          const t = list[i]; let y = t.by;
          if (t.lb != null) y = Math.max(y, t.lb);
          if (i < list.length - 1) y = Math.max(y, list[i + 1].by + G);
          t.by = y;
        }
      });
      tags.forEach((t) => {
        const s = t.side ? 1 : -1, X = colX[t.side], E = [X - s * R * u, t.by], P = t.p, h = t.wM / 2;
        let path;
        if (t.kind === 'H' || t.kind === 'HB') {
          const T = [P[0] + s * h, P[1]];
          if (t.kind === 'H' && Math.abs(t.by - P[1]) < 0.5 * u) path = [E, T];
          else { const xk = t.kind === 'H' ? X - s * (R + 42) * u : P[0] + s * (t.hbOff || 8 * u); path = [E, [xk, t.by], [xk, P[1]], T]; }
        } else {
          const v = t.by < P[1] ? -1 : 1;
          path = [E, [P[0], t.by], [P[0], P[1] + v * h]];
        }

        t.path = path;
      });
    };
    // résolution des croisements : une arrivée horizontale qui croise une autre attache passe par dessous
    const segX = (a, b, c, d) => { const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); const d1 = o(c, d, a), d2 = o(c, d, b), d3 = o(a, b, c), d4 = o(a, b, d), e = 1e-12; return ((d1 > e && d2 < -e) || (d1 < -e && d2 > e)) && ((d3 > e && d4 < -e) || (d3 < -e && d4 > e)); };
    const ovC = (a, b, c, d) => { const vx = Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(c[0] - d[0]) < 1e-9 && Math.abs(a[0] - c[0]) < 1e-6, hy = Math.abs(a[1] - b[1]) < 1e-9 && Math.abs(c[1] - d[1]) < 1e-9 && Math.abs(a[1] - c[1]) < 1e-6;
      const ov = (p0, p1, q0, q1) => Math.min(Math.max(p0, p1), Math.max(q0, q1)) - Math.max(Math.min(p0, p1), Math.min(q0, q1)) > 1e-6;
      return (vx && ov(a[1], b[1], c[1], d[1])) || (hy && ov(a[0], b[0], c[0], d[0])); };
    const crossPair = () => { for (let i = 0; i < tags.length; i++) for (let j = i + 1; j < tags.length; j++) { const A = tags[i].path, B = tags[j].path; for (let a = 0; a < A.length - 1; a++) for (let b = 0; b < B.length - 1; b++) if (segX(A[a], A[a + 1], B[b], B[b + 1]) || ovC(A[a], A[a + 1], B[b], B[b + 1])) return [tags[i], tags[j]]; } return null; };
    layout();
    for (let it = 0; it < 12; it++) {
      const pr = crossPair(); if (!pr) break;
      const h = pr.filter((t) => t.kind === 'H').sort((a, b) => (b.path.length - a.path.length) || (b.near - a.near))[0];
      if (h) { h.forceHB = true; layout(); continue; }
      // deux arrivées par dessous voisines : le coude de celle qui s'attache le plus haut s'écarte de la barre
      if (pr.every((t) => t.kind === 'HB')) { const [lo, hi] = pr.slice().sort((a, b) => a.p[1] - b.p[1]); hi.hbOff = (lo.hbOff || 8 * u) + 10 * u; layout(); continue; }
      const vl = pr.find((t) => t.kind === 'VL' && !t.vlUp);
      if (vl) { vl.vlUp = true; layout(); continue; } // attache locale : par le dessus
      const v = pr.find((t) => t.kind === 'V'), o = pr.find((t) => t !== v && t.path.length === 4);
      if (v && o) { const a = o.path[2][0], b = o.path[3][0]; (v.avoid = v.avoid || []).push([Math.min(a, b), Math.max(a, b)]); layout(); continue; }
      break;
    }
    tags.forEach((t) => {
      const s = t.side ? 1 : -1, X = colX[t.side], E = [X - s * R * u, t.by], path = t.path;
      // export DXF : repère ADFER (bulle, numéro, flèche, quantité) reconstruit à partir de ces données
      sc.items.push({ t: 'rep', id: t.id, qty: t.qty, path: path.map((q) => q.slice()), c: [X, t.by], r: R * u, side: s });
      const o = { layer: 'REPERAGE', color: INK, barId: t.id, repPart: true };
      sc.poly(path, Object.assign({ w: 0.8, cls: 'rp', hitW: 8, cap: 'butt' }, o));
      const T = path[path.length - 1], v = vunit(vsub(T, path[path.length - 2])), n = [-v[1], v[0]], B0 = vsub(T, vmul(v, 7 * u));
      sc.poly([T, vadd(B0, vmul(n, 2.6 * u)), vsub(B0, vmul(n, 2.6 * u))], Object.assign({ closed: true, fill: INK, w: 0.4, cls: 'rpf', solid: true }, o));
      sc.circle([X, t.by], R * u, Object.assign({ fill: '#ffffff', w: 0.9, hit: true, cls: 'bub' }, o));
      sc.text([X, t.by], t.id, Object.assign({ h: 11, cls: 'bt' }, o));
      sc.text([E[0] - s * 3 * u, t.by + 6 * u], t.qty, Object.assign({ h: 8.5, cls: 'qt', anchor: s < 0 ? 'start' : 'end' }, o));
    });
    return tags;
  }

  /* Repérage « local » façon ADFER (plans KLE) : la bulle est posée près de la barre.
     Barre verticale au point d'attache : attache horizontale vers le parement le plus proche, bulle juste après.
     Barre horizontale (ou trop profonde dans le béton) : sortie verticale vers la face la plus proche, puis retour
     horizontal vers la bulle. Quantité « 67 HA10 » au-dessus du tronçon horizontal côté bulle. Les bulles, quantités
     et attaches ne se chevauchent pas : le point d'attache glisse le long de la barre, la bulle s'éloigne ou descend
     d'un cran ; à défaut on retient la position la moins encombrée. */
  function placeReperesLocal(sc, tags, polys, obst, used) {
    used = used || new Set();
    const u = sc.u, RB = 10 * u, LH = 34 * u, OUT = 19 * u, STEP = 25 * u, QH = 8.5, ray = (P, d) => rayHit(P, d, polys);
    const inside = (q) => polys.reduce((n, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[i], b = r[j]; if ((a[1] > q[1]) !== (b[1] > q[1]) && q[0] < (b[0] - a[0]) * (q[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return n + (c ? 1 : 0); }, 0) % 2 === 1;
    let bx = [Infinity, -Infinity]; polys.forEach((r) => r.forEach((q) => { bx = [Math.min(bx[0], q[0]), Math.max(bx[1], q[0])]; }));
    const cx = (bx[0] + bx[1]) / 2;
    const sceneB = [], repB = [], segs = [];
    const hitB = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
    const segX = (a, b, c, d) => { const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); const d1 = o(c, d, a), d2 = o(c, d, b), d3 = o(a, b, c), d4 = o(a, b, d), e = 1e-12; return ((d1 > e && d2 < -e) || (d1 < -e && d2 > e)) && ((d3 > e && d4 < -e) || (d3 < -e && d4 > e)); };
    const segBox = (a, b, m) => [Math.min(a[0], b[0]) - m, Math.min(a[1], b[1]) - m, Math.max(a[0], b[0]) + m, Math.max(a[1], b[1]) + m];
    // obstacles déjà dessinés : numéros et équerres des rangées de points, textes de la vue
    sc.items.forEach((it) => {
      if (it.t === 'text') { const b = textBox(it, u); sceneB.push([b[0] - u, b[1] - u, b[2] + u, b[3] + u]); }
      else if (it.t === 'poly' && it.cls === 'mk') for (let i = 0; i < it.pts.length - 1; i++) sceneB.push(segBox(it.pts[i], it.pts[i + 1], 0.5 * u));
    });
    const make = (t, o) => {
      const E = o.path[0], c = [E[0] + o.s * RB, E[1]], q = String(t.qty).length * QH * 0.56 * u + 4 * u;
      const n = o.path[1], seg = Math.abs(n[0] - E[0]), qx = seg > q + 4 * u ? (E[0] + n[0]) / 2 : E[0] - o.s * (q / 2 + 2 * u);
      return { t, path: o.path, c, side: o.s, pen: o.e, qp: [qx, E[1] + 6 * u],
        bub: [c[0] - RB - u, c[1] - RB - u, c[0] + RB + u, c[1] + RB + u], txt: [qx - q / 2, E[1] + 2 * u, qx + q / 2, E[1] + 10.5 * u] };
    };
    const variants = (t, P, d) => {
      const h = (t.wM || 0) / 2, vert = Math.abs(d[1]) >= Math.abs(d[0]), out = [];
      const vertExit = (Q, tip, s0, base) => [-1, 1].forEach((v) => {
        const f = ray(Q, [0, v]); if (!isFinite(f) || f > 1.5) return;
        [0, 1, 2, 3].forEach((lev) => [0, 1, 2].forEach((ext) => {
          const Y = Q[1] + v * (f + OUT + lev * STEP);
          (s0 ? [s0] : [P[0] >= cx ? 1 : -1, P[0] >= cx ? -1 : 1]).forEach((s, k) => {
            out.push(make(t, { s, e: base + f + lev * 2 * STEP + ext * STEP + k * 0.5, path: [[Q[0] + s * (LH + ext * STEP), Y], [Q[0], Y]].concat(tip) }));
          });
        }));
      });
      if (vert) {
        [-1, 1].forEach((s) => {
          const e = ray(P, [s, 0]); if (!isFinite(e)) return;
          if (e <= 0.7) [0, 1, 2, 3].forEach((ext) => out.push(make(t, { s, e: 4 * e + ext * STEP, path: [[P[0] + s * (e + LH + ext * STEP), P[1]], [P[0] + s * h, P[1]]] })));
          else { const Q = [P[0] + s * 12 * u, P[1]]; vertExit(Q, [Q, [P[0] + s * h, P[1]]], s, 1); }
        });
      } else vertExit(P, [[P[0], P[1]]], 0, 0);
      if (!out.length) [-1, 1].forEach((s) => { const e = ray(P, [s, 0]), L0 = (isFinite(e) ? e : 0) + LH; out.push(make(t, { s, e: 50 + L0, path: [[P[0] + s * L0, P[1]], [P[0] + s * h, P[1]]] })); }); // repli : attache horizontale directe
      out.forEach((r) => { const L = r.path, T = L[L.length - 1], Pv = L[L.length - 2]; if (Math.abs(T[0] - Pv[0]) < 1e-9 && Math.abs(T[1] - Pv[1]) > 1e-9) { const v = Math.sign(Pv[1] - T[1]); L[L.length - 1] = [T[0], T[1] + v * h]; } });
      return out;
    };
    const score = (r) => {
      let n = 0;
      if ([[r.bub[0], r.bub[1]], [r.bub[2], r.bub[3]], [r.bub[0], r.bub[3]], [r.bub[2], r.bub[1]], r.c].some(inside)) n += 10;
      n += sceneB.filter((b) => hitB(b, r.bub) || hitB(b, r.txt)).length * 3;
      n += repB.filter((b) => hitB(b, r.bub) || hitB(b, r.txt)).length * 5;
      const L = r.path;
      for (let i = 0; i < L.length - 1; i++) {
        n += segs.filter((sg) => segX(L[i], L[i + 1], sg[0], sg[1])).length * 2;
        const sb = segBox(L[i], L[i + 1], u);
        n += repB.filter((b) => hitB(b, sb)).length * 4;
      }
      n += segs.filter((sg) => hitB(segBox(sg[0], sg[1], 0), r.bub) || hitB(segBox(sg[0], sg[1], 0), r.txt)).length * 4;
      return n;
    };
    const res = [];
    tags.slice().sort((a, b) => b.p[1] - a.p[1]).forEach((t) => {
      const ts = [t.t0 == null ? 0.5 : t.t0].concat([0.5, 0.35, 0.65, 0.25, 0.75, 0.15, 0.85]);
      const M = t.main || [t.a, t.b], cand = [];
      for (let k = 0; k < M.length - 1; k++) cand.push([M[k], M[k + 1], k === (t.seg || 0) ? 0 : 1]);
      (t.extra || []).forEach((q) => cand.push([q[0], q[1], 2]));
      let best = null, bs = Infinity;
      for (const [A, Bq, pr] of cand) {
        const dv = vsub(Bq, A), l = Math.hypot(dv[0], dv[1]); if (l < 0.02) continue;
        const d = [dv[0] / l, dv[1] / l];
        ts.forEach((tt, j) => {
          const P = vadd(A, vmul(dv, tt));
          variants(t, P, d).forEach((r) => { const v = score(r) * 100 + r.pen + pr * 0.6 + j * 0.05; if (v < bs) { bs = v; best = r; } });
        });
      }
      if (!best) return;
      res.push(best); repB.push(best.bub, best.txt);
      for (let i = 0; i < best.path.length - 1; i++) segs.push([best.path[i], best.path[i + 1]]);
    });
    res.forEach((r) => {
      const t = r.t, path = r.path, faux = used.has(t.id); used.add(t.id); // vrai repère noir, faux repère rouge (ADFER)
      sc.items.push({ t: 'rep', id: t.id, qty: t.qty, path: path.map((q) => q.slice()), c: r.c.slice(), r: RB, side: r.side, faux });
      const o = { layer: 'REPERAGE', color: faux ? RED : INK, barId: t.id, repPart: true };
      sc.poly(path, Object.assign({ w: 0.8, cls: 'rp', hitW: 8, cap: 'butt' }, o));
      const T = path[path.length - 1], v = vunit(vsub(T, path[path.length - 2])), n = [-v[1], v[0]], B0 = vsub(T, vmul(v, 7 * u));
      sc.poly([T, vadd(B0, vmul(n, 2.6 * u)), vsub(B0, vmul(n, 2.6 * u))], Object.assign({ closed: true, fill: o.color, w: 0.4, cls: 'rpf', solid: true }, o));
      sc.circle(r.c, RB, Object.assign({ fill: '#ffffff', w: 0.9, hit: true, cls: 'bub' }, o));
      sc.text(r.c, t.id, Object.assign({ h: 11, cls: 'bt' }, o));
      sc.text(r.qp, String(t.qty).replace(/^(\d+)(HA|TS|RL)/, '$1 $2'), Object.assign({ h: QH, cls: 'qt' }, o));
    });
    return res;
  }

  /* Pastilles tangentes : chaque point qui empiète sur une barre façonnée (ou sur un point déjà placé d'un
     autre repère) est repoussé jusqu'au contact. Dans un coude, la poussée combinée de l'arc le place à
     l'intérieur du coude, tangent à la barre qui le porte. */
  function settleDot(c, r, obst, placed) {
    const q = c.slice(), cap = 4 * r + 0.03;
    for (let it = 0; it < 6; it++) {
      let moved = false;
      obst.forEach((o) => {
        const ab = vsub(o.b, o.a), L2 = ab[0] * ab[0] + ab[1] * ab[1], t = L2 ? Math.max(0, Math.min(1, ((q[0] - o.a[0]) * ab[0] + (q[1] - o.a[1]) * ab[1]) / L2)) : 0;
        const K = vadd(o.a, vmul(ab, t)), v = vsub(q, K), dist = Math.hypot(v[0], v[1]), need = o.h + r;
        if (dist < need - 1e-6) {
          // centre sur l'axe de la barre : poussée perpendiculaire, vers l'intérieur de la barre façonnée
          // centre dans l'épaisseur de la barre : on sort du côté intérieur de la forme (centroïde), sinon radialement
          const m = vunit([-ab[1], ab[0]]), side = (o.cen[0] - K[0]) * m[0] + (o.cen[1] - K[1]) * m[1];
          const n = (dist < o.h && Math.abs(side) > 1e-4) || dist <= 1e-7 ? (side >= 0 ? m : vmul(m, -1)) : vmul(v, 1 / dist);
          q[0] = K[0] + n[0] * need; q[1] = K[1] + n[1] * need; moved = true;
        }
      });
      placed.forEach((o) => {
        if (o.id === undefined) return;
        const v = vsub(q, o.c), dist = Math.hypot(v[0], v[1]), need = o.r + r;
        if (dist < need - 1e-6 && dist > 1e-9) { const k = (need - dist) / dist; q[0] += v[0] * k; q[1] += v[1] * k; moved = true; }
      });
      if (!moved) break;
    }
    return Math.hypot(q[0] - c[0], q[1] - c[1]) <= cap ? q : c;
  }
  const obstOf = (path, wM, id) => {
    const P = samplePath(path, 10), out = [], cen = vmul(P.reduce((a, q) => vadd(a, q), [0, 0]), 1 / P.length);
    for (let i = 0; i < P.length - 1; i++) out.push({ a: P[i], b: P[i + 1], h: wM / 2, cen, id });
    return out;
  };

  /* Symbole d'arrêt / de reprise : trait avec un zigzag au milieu. */
  function zigzag(sc, A, B) {
    const u = sc.u, d = vunit(vsub(B, A)), n = [-d[1], d[0]], M = vmul(vadd(A, B), 0.5), w = 5 * u, k = 6 * u;
    sc.poly([A, vsub(M, vmul(d, w)), vadd(vsub(M, vmul(d, w / 3)), vmul(n, k)), vsub(vadd(M, vmul(d, w / 3)), vmul(n, k)), vadd(M, vmul(d, w)), B],
      { layer: 'KLE-Cotation', color: ZIG, aci: 41, w: 0.9, cap: 'butt' });
  }

  /* Étiquettes de repérage d'une barre façonnée (une par position si la barre est présente à plusieurs endroits). */
  function tagsOf(bar, mains, params) {
    const tg = bar.place && bar.place.tag; if (!tg || typeof tg !== 'object') return [];
    const blocs = Math.max(1, Math.round((params && params.blocs) || 1));
    const qty = F.barCount(bar) * (bar.mult || 1) * blocs + (bar.type || 'HA') + bar.d;
    const all = mains.length > 1 && (bar.mult || 1) >= mains.length;
    return (all ? mains : mains.slice(0, 1)).map((m) => {
      let s = Math.min(tg.seg || 0, m.length - 2);
      if (tg.pick === 'v') { // segment le plus vertical (âme d'un U), à défaut le plus long
        let best = -1;
        for (let k = 0; k < m.length - 1; k++) { const v = vsub(m[k + 1], m[k]), l = Math.hypot(v[0], v[1]), sc = Math.abs(v[1]) / (l || 1) + l * 1e-3; if (sc > best) { best = sc; s = k; } }
      }
      const a = m[s], b = m[s + 1], t = tg.t == null ? 0.5 : tg.t;
      return { id: bar.id, qty, wM: F.encM(bar.d), p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], dir: vunit(vsub(b, a)), a, b, t0: t, main: m, seg: s };
    });
  }

  /* ───────── Vue 3 : coupe ferraillée ───────── */
  /* Pastilles des barres réparties : disques cyan au Ø réel (minimum lisible). */
  const dotOpt = (bar) => ({ layer: 'ACIERS', color: barColor(bar), aci: aciOf(bar.d), fill: barColor(bar), stroke: false, w: 0, minPx: 0.9, barId: bar.id, hit: true, cls: 'dv' });

  /* Cotes générales en rouge, à l'extérieur du repérage (bb = emprise après repérage).
     Règle KLE : on ne cote que les grandeurs saisies (B, hs, e0 en tête, patin p, bêche), au format 2 décimales,
     plus la hauteur du voile Hv au-dessus de la semelle, dans la même chaîne que l'épaisseur de semelle ;
     une grandeur variable s'écrit « a à b ». Jamais de valeur déduite à 3 décimales (talon, eb…). */
  const f2 = (v) => { const x = Math.round(v * 1000) / 1000; return Math.abs(x * 100 - Math.round(x * 100)) > 1e-6 ? x.toFixed(3) : x.toFixed(2); }; // 2 décimales (3 si la saisie l'exige, ex. 0.475)
  const var2 = (a, b) => (Math.abs(a - b) < 0.005 ? f2(a) : f2(Math.min(a, b)) + ' à ' + f2(Math.max(a, b)));
  function redDims(sc, struct, g, bb) {
    const u = sc.u, o = { color: RED, aci: 1, h: 11.5 };
    if (struct === 'murT') {
      const { B, H, hs, hbp, xAvT, xAmT, p } = g, xl = bb[0] - 16 * u;
      dim(sc, [0, 0], [p, hs], 'v', xl, g.biseau ? var2(hbp, hs) : f2(hs), Object.assign({ flip: true }, o));
      dim(sc, [p, hs], [xAvT, H], 'v', xl, f2(H - hs), o);
      dim(sc, [xAvT, H], [xAmT, H], 'h', Math.max(H, bb[3]) + 14 * u, f2(g.e0), o);
      let y = bb[1] - 14 * u;
      if (p > 1e-6) { dim(sc, [0, 0], [p, hs], 'h', y, f2(p), Object.assign({ flip: true }, o)); y -= 24 * u; }
      if (g.beche) {
        dim(sc, [g.bx0, -g.bh], [g.bx1, -g.bh], 'h', y, f2(g.bw), o); y -= 24 * u;
        dim(sc, [g.bx1, -g.bh], [g.bx1, 0], 'v', bb[2] + 16 * u, f2(g.bh), Object.assign({ out: true, flip: true }, o));
      }
      dim(sc, [0, 0], [B, 0], 'h', y, f2(B), o);
    } else {
      // dalot : grandeurs saisies — ep | O | ep en tête, er | Hi | et à gauche
      const yt = bb[3] + 14 * u, xl = bb[0] - 16 * u, { Bext, Hext, ep, er, et } = g;
      dim(sc, [0, Hext], [ep, Hext], 'h', yt, f2(ep), Object.assign({ flip: true }, o));
      (g.cells || [ep]).forEach((x0, j, A) => {
        dim(sc, [x0, Hext - et], [x0 + g.O, Hext - et], 'h', yt, f2(g.O), o);
        if (j < A.length - 1) dim(sc, [x0 + g.O, Hext], [A[j + 1], Hext], 'h', yt, f2(g.ei), o);
      });
      dim(sc, [Bext - ep, Hext], [Bext, Hext], 'h', yt, f2(ep), o);
      dim(sc, [0, 0], [0, er], 'v', xl, f2(er), Object.assign({ flip: true }, o));
      dim(sc, [ep, er], [ep, Hext - et], 'v', xl, f2(g.Hi), o);
      dim(sc, [0, Hext - et], [0, Hext], 'v', xl, f2(et), o);
    }
  }

  function ferraillageScene(struct, g, bars, params, u) {
    const sc = new Scene(u);
    drawOutline(sc, struct, g, true);
    const ol = outline(struct, g), polys = [ol.outer].concat(ol.holes);
    const tags = [], rows = [], obst = [], placed = [];
    bars.forEach((bar, i) => {
      const col = barColor(bar), pl = bar.place || {};
      if (pl.items) {
        const mains = pl.items.map((it) => {
          const bp = barPath(bar, it, params);
          sc.bar(bp.path, F.encM(bar.d), { color: col, aci: aciOf(bar.d), barId: bar.id, minPx: bar.maintien ? 1.8 : 1.5 }); // épaisseur = Ø d'encombrement à l'échelle
          obstOf(bp.path, F.encM(bar.d), bar.id).forEach((o) => obst.push(o));
          return bp.main;
        });
        tagsOf(bar, mains, params).forEach((t) => tags.push(t));
      }
    });
    bars.forEach((bar) => {
      const pl = bar.place || {};
      if (pl.dots) {
        const lines = dotPositions(bar), r0 = F.encM(bar.d) / 2;
        lines.forEach((pts0, k) => {
          const pts = pts0.map((q) => { const c = settleDot(q, r0, obst, placed.filter((o) => o.id !== bar.id)); placed.push({ id: bar.id, c, r: r0 }); return c; });
          pts.forEach((q) => sc.circle(q, r0, dotOpt(bar)));
          const ln = pl.dots[k], dir = ln && ln.a && ln.b ? vunit(vsub(ln.b, ln.a)) : ln && ln.pts ? vunit(vsub(ln.pts[ln.pts.length - 1], ln.pts[0])) : ln && ln.line ? vunit(vsub(ln.line[1], ln.line[0])) : ln && ln.dir ? ln.dir : (pts.length > 1 ? vunit(vsub(pts[pts.length - 1], pts[0])) : [1, 0]);
          rows.push({ id: bar.id, pts, r: Math.max(r0, 0.9 * u), dir });
        });
      }
    });
    // plans KLE (ADFER) : ni symbole de reprise ni arrêt dessiné sur la coupe ferraillée
    if (g.xCut != null) {
      const yb = -(g.bp || 0) - 0.08, yt = (struct === 'murT' ? g.hCut : g.Hext) + 0.12, L = { layer: 'KLE-Cotation', color: DIM, w: 0.9, dash: '10 3 2 3' };
      sc.line([g.xCut, yb], [g.xCut, yt], L);
      sc.text([g.xCut, yt + 7 * u], 'A', { h: 10.5, weight: 500 });
      sc.text([g.xCut, yb - 7 * u], 'A', { h: 10.5, weight: 500 });
    }
    const used = new Set();
    rowMarkers(sc, rows, polys, used);
    placeReperesLocal(sc, tags, polys, obst, used); // plans KLE : pas de cotes sur la coupe ferraillée…
    // … sauf les recouvrements attentes / barres courantes, cotés le long de chaque face (au-dessus de la reprise)
    bars.forEach((bar) => (bar.lapDim || []).forEach((q) => {
      const l = q.l != null ? q.l : q.y1 - q.y0, at = q.x + q.side * (q.l != null ? 36 : 16) * u;   // faces intérieures : plus loin, hors des repères
      dim(sc, [q.x, q.y1 - l], [q.x, q.y1], 'v', at, 'rec. ' + F.fmtCote(l), { color: RED, aci: 1, h: 10.5, flip: q.side < 0 });
    }));
    return sc;
  }

  /* ───────── Croquis de façonnage (nomenclature) ───────── */
  /* Renvoie une géométrie en pixels (y vers le bas) tenant dans w × h. */
  function croquisGeom(shape, w, h) {
    let segs = shape.segs.map((s) => ({ l: s.l, a: s.a }));
    const hooks = shape.hooks || [0, 0], sides = shape.sides || [1, -1];
    if (segs.length === 1) segs[0].a = 0;
    const lmax = Math.max.apply(null, segs.map((s) => s.l));
    const dl = segs.map((s) => 0.32 + 0.68 * Math.sqrt(s.l / lmax));
    let x = 0, y = 0;
    const main = [[0, 0]];
    segs.forEach((s, i) => { x += dl[i] * Math.cos(rad(s.a)); y += dl[i] * Math.sin(rad(s.a)); main.push([x, y]); });
    const hk = 0.26;
    const hookPts = (P, dir, side, alpha) => {
      if (!alpha) return [];
      if (alpha === 180) {
        const ux = Math.cos(rad(dir)), uy = Math.sin(rad(dir)), nx = side > 0 ? -uy : uy, ny = side > 0 ? ux : -ux, r = 0.07, pts = [];
        const cx = P[0] + nx * r, cy = P[1] + ny * r, a0 = Math.atan2(P[1] - cy, P[0] - cx);
        for (let k = 1; k <= 8; k++) { const t = a0 + side * Math.PI * k / 8; pts.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]); }
        const l = pts[pts.length - 1];
        pts.push([l[0] - ux * hk * 0.7, l[1] - uy * hk * 0.7]);
        return pts;
      }
      const fd = rad(dir + side * alpha);
      return [[P[0] + hk * Math.cos(fd), P[1] + hk * Math.sin(fd)]];
    };
    const endH = hookPts(main[main.length - 1], segs[segs.length - 1].a, sides[1], hooks[1]);
    const startH = hookPts(main[0], segs[0].a + 180, sides[0], hooks[0]).reverse();
    const all = startH.concat(main, endH);
    // centroïde (pour placer les cotes à l'extérieur)
    const cx = all.reduce((s, p) => s + p[0], 0) / all.length, cy = all.reduce((s, p) => s + p[1], 0) / all.length;
    const sideLabels = segs.some((s) => Math.abs(Math.sin(rad(s.a))) > 0.7);
    const padX = sideLabels ? 30 : 10, padY = 13;
    let b = [Infinity, Infinity, -Infinity, -Infinity];
    all.forEach((p) => { b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]); b[2] = Math.max(b[2], p[0]); b[3] = Math.max(b[3], p[1]); });
    const k = Math.min((w - 2 * padX) / Math.max(b[2] - b[0], 1e-6), (h - 2 * padY) / Math.max(b[3] - b[1], 1e-6));
    const ox = (w - (b[2] - b[0]) * k) / 2, oy = (h - (b[3] - b[1]) * k) / 2;
    const P = (p) => [ox + (p[0] - b[0]) * k, h - (oy + (p[1] - b[1]) * k)];
    const texts = segs.map((s, i) => {
      const a = main[i], c = main[i + 1], mx = (a[0] + c[0]) / 2, my = (a[1] + c[1]) / 2;
      let nx = -Math.sin(rad(s.a)), ny = Math.cos(rad(s.a));
      const dot = nx * (mx - cx) + ny * (my - cy);
      if (dot < -1e-9 || (Math.abs(dot) < 1e-9 && ny < 0)) { nx = -nx; ny = -ny; }
      const q = P([mx, my]), off = 7;
      const tx = q[0] + nx * off, ty = q[1] - ny * off;
      const anchor = Math.abs(nx) > 0.7 ? (nx > 0 ? 'start' : 'end') : 'middle';
      return { x: tx, y: ty + (Math.abs(nx) > 0.7 ? 0 : -ny * 2), s: F.fmtCote(shape.segs[i].l), anchor };
    });
    // évite le chevauchement des cotes : décale le long de la normale tant qu'il y a collision
    const box = (t) => { const tw = t.s.length * 5.4, x0 = t.anchor === 'start' ? t.x : t.anchor === 'end' ? t.x - tw : t.x - tw / 2; return [x0, t.y - 5.5, x0 + tw, t.y + 5.5]; };
    const hit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
    texts.forEach((t, i) => {
      for (let k = 0; k < 4 && texts.slice(0, i).some((o) => hit(box(t), box(o))); k++) {
        if (t.anchor === 'middle') t.y += (t.y < h / 2 ? -1 : 1) * 10; else t.x += t.anchor === 'start' ? 10 : -10;
      }
    });
    const ptsPx = all.map(P);
    // angles arrondis (croquis schématique : rayon d'affichage fixe, proportionné au dessin)
    const path = filletPath(ptsPx, Math.min(5, Math.max(2, 0.045 * k)));
    return { w, h, pts: ptsPx, path, texts };
  }

  function croquisSVG(shape, color, w, h) {
    w = w || 150; h = h || 56;
    const gm = croquisGeom(shape, w, h);
    let d = 'M' + gm.path[0].p[0].toFixed(1) + ' ' + gm.path[0].p[1].toFixed(1);
    for (let i = 0; i < gm.path.length - 1; i++) {
      const A = gm.path[i].p, B = gm.path[i + 1].p, bu = gm.path[i].b;
      if (Math.abs(bu) < 1e-9) d += 'L' + B[0].toFixed(1) + ' ' + B[1].toFixed(1);
      else { const th = Math.abs(4 * Math.atan(bu)), r = (Math.hypot(B[0] - A[0], B[1] - A[1]) / (2 * Math.sin(th / 2))).toFixed(2); d += `A${r} ${r} 0 0 ${bu > 0 ? 1 : 0} ${B[0].toFixed(1)} ${B[1].toFixed(1)}`; }
    }
    const t = gm.texts.map((x) => `<text x="${x.x.toFixed(1)}" y="${x.y.toFixed(1)}" font-size="9.5" text-anchor="${x.anchor}" dominant-baseline="central" fill="#14171f">${x.s}</text>`).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="Outfit, Arial, sans-serif" aria-hidden="true"><path d="${d}" fill="none" stroke="${color || '#c0392b'}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="butt"/>${t}</svg>`;
  }


  /* ───────── Nomenclature et récapitulatif au format des plans KLE (ADFER) ─────────
     rows : lignes de computeRows ; rec : recap(rows) ; o : { n (hauteur du texte, mm), t (titres), grp(row) → libellé du groupe,
     blocs } → { svg, w, h } en mm papier, origine en haut à gauche.
     Colonnes : N° · TYPE · Ø · Nombre (Par élément · d'éléments · Total) · Esp · Long. unitaire · Façonnage · Mandrin (cm) · Long. TOTALE · Indice ;
     libellé du groupe (radier, piédroits…) en colonne verticale à gauche ; pied « * : LONGUEUR MOYENNE · Diamètre moyen » ;
     récapitulatif DIAMETRE / MASSE (kg/ml) / LONG. (m) / MASSE (Kg) avec D.MOY(mm) et TOTAL(kg), puis « Diamètre moyen · Masse totale ». */
  /* Regroupe les morceaux identiques d'une même barre découpée (1a, 1b… de même longueur) : « 1 » pour les barres courantes, « 1a » pour l'appoint. */
  function mergePieces(rows) {
    const out = [], byBar = {};
    rows.forEach((r) => { (byBar[r.barId] = byBar[r.barId] || []).push(r); });
    Object.keys(byBar).sort((a, b) => rows.indexOf(byBar[a][0]) - rows.indexOf(byBar[b][0])).forEach((bid) => {
      const L = byBar[bid]; if (L.length < 2) { out.push(L[0]); return; }
      const grp = []; L.forEach((r) => { const key = r.L.toFixed(3) + '|' + JSON.stringify(r.shape.segs.map((q) => [q.l, q.a])); let g = grp.find((x) => x.key === key); if (!g) { g = { key, rs: [] }; grp.push(g); } g.rs.push(r); });
      grp.sort((a, b) => b.rs.length - a.rs.length || b.rs[0].L - a.rs[0].L);
      grp.forEach((g, k) => { const r0 = g.rs[0], m = g.rs.length; out.push(Object.assign({}, r0, { id: bid + (k ? String.fromCharCode(96 + k) : ''), n: r0.n * m, parElem: r0.parElem * m, total: r0.total * m, Ltot: r0.Ltot * m, masse: r0.masse * m })); });
    });
    return out;
  }
  function nomenKLE(rows, rec, o) {
    o = o || {}; rows = mergePieces(rows);
    const n = o.n || 3.5, t = o.t || n * 1.43, ink = '#1e1e1e', E = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const W_ = [['', 2.4], ['N°', 3.0], ['TYPE', 2.6], ['Ø', 2.4], ['Par Elément', 3.6], ["d'éléments", 3.6], ['Total', 3.6], ['Esp', 4.0], ['Long.|Unitaire', 4.6], ['Façonnage', 15], ['Mandrin|(cm)', 3.0], ['Long.|TOTALE', 6.0], ['Indice', 1.7]];
    const xs = []; let X = 0; W_.forEach((c) => { xs.push(X); X += c[1] * n; }); const W = X;
    const T = (x, y, s, fs, a, b, extra) => `<text x="${x.toFixed(2)}" y="${y.toFixed(2)}" font-size="${(fs / 0.716).toFixed(2)}" text-anchor="${a || 'middle'}"${b ? ' font-weight="bold"' : ''}${extra || ''} fill="${ink}">${E(s)}</text>`;
    const Ln = (x1, y1, x2, y2, w) => `<path d="M${x1.toFixed(2)} ${y1.toFixed(2)}H${x2.toFixed(2)}" stroke="${ink}" stroke-width="${w || 0.25}" fill="none"/>`.replace(`H${x2.toFixed(2)}`, Math.abs(y1 - y2) < 1e-9 ? `H${x2.toFixed(2)}` : `L${x2.toFixed(2)} ${y2.toFixed(2)}`);
    const Rc = (x, y, w, h, sw) => `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" fill="none" stroke="${ink}" stroke-width="${sw || 0.35}"/>`;
    const f3 = (v) => (Math.round(v * 1000) / 1000).toFixed(3);
    const dMoy = () => { let L = 0, D2 = 0; rec.lignes.forEach((l) => { L += l.longueur; D2 += l.d * l.d * l.longueur; }); return L > 0 ? Math.sqrt(D2 / L) : 0; };
    let s = '', y = 0;
    // titre
    const th = 2.6 * n; s += Rc(xs[1], y, W - xs[1], th, 0.5) + T((xs[1] + W) / 2, y + th / 2 + t * 0.36, 'Nomenclature générale des aciers .', t * 0.9); y += th;
    // en-tête sur deux niveaux
    const h1 = 1.6 * n, h2 = 1.4 * n, yH = y;
    s += Rc(xs[1], y, W - xs[1], h1 + h2, 0.5);
    W_.forEach((c, i) => {
      if (!i) return;
      const cx = xs[i] + c[1] * n / 2;
      if (i >= 4 && i <= 6) { s += T(cx, y + h1 + h2 * 0.62, c[0], n * 0.5); return; }
      if (i === 12) { s += T(0, 0, c[0], n * 0.55, 'middle', false, ` transform="translate(${(cx + n * 0.2).toFixed(2)} ${(y + (h1 + h2) / 2).toFixed(2)}) rotate(-90)"`); return; }
      const lab = c[0].split('|'), fs = lab.length > 1 ? n * 0.72 : (i === 9 ? n * 1.0 : n * 0.85);
      lab.forEach((q, k) => { s += T(cx, y + (h1 + h2) / 2 + (k - (lab.length - 1) / 2) * fs * 1.25 + fs * 0.36, q, i === 2 ? n * 0.55 : fs); });
    });
    s += T(xs[4] + 5.4 * n, y + h1 * 0.66, 'Nombre', n * 0.72) + Ln(xs[4], y + h1, xs[7], y + h1, 0.25);
    y += h1 + h2;
    // lignes
    const rowH0 = (r) => ((r.shape && r.shape.segs && r.shape.segs.length >= 3) ? 3.6 : 2.3) * n;
    // un groupe doit pouvoir porter son libellé vertical (corps ≥ 0,62 n) : sinon ses lignes sont agrandies
    const gx = {}; if (o.grp) { const G = {}; rows.forEach((r) => { const k = o.grp(r); (G[k] = G[k] || []).push(r); }); Object.keys(G).forEach((k) => { const need = String(k).length * 0.62 * n * 0.62 / 0.716 + 0.8 * n, have = G[k].reduce((s0, r) => s0 + rowH0(r), 0); if (need > have) G[k].forEach((r) => { gx[r.id] = (need - have) / G[k].length; }); }); }
    const rowH = (r) => rowH0(r) + (gx[r.id] || 0);
    const y0 = y; let g0 = y, gname = rows.length && o.grp ? o.grp(rows[0]) : '', out = '';
    const flush = (yy) => { if (!gname) return; const gl = String(gname).toUpperCase(), fsG = Math.min(n * 0.8, Math.max(n * 0.42, (yy - g0 - 0.6 * n) / (gl.length * 0.62 / 0.716))); out += Ln(xs[0], g0, xs[1], g0, 0.35) + T(0, 0, gl, fsG, 'middle', false, ` transform="translate(${(xs[0] + 1.25 * n).toFixed(2)} ${((g0 + yy) / 2).toFixed(2)}) rotate(-90)"`) + Ln(xs[0], yy, xs[1], yy, 0.35); };
    rows.forEach((r, k) => {
      const gn = o.grp ? o.grp(r) : '';
      if (gn !== gname) { flush(y); g0 = y; gname = gn; }
      const h = rowH(r), yc = y + h / 2 + n * 0.36, dens = r.kind === 'densite';
      const bends = (r.shape.segs || []).length > 1 || (r.shape.hooks || []).some((q) => q);
      const cells = [null, r.id, r.type || 'HA', r.d, r.n, (r.mult || 1) * (r.nbElem || 1), r.total, dens || !(r.esp > 0) || r.kind === 'unite' ? '' : f3(r.esp), f3(r.L) + (dens ? '*' : ''), null, bends ? (r.D * 100).toFixed(1) : '', f3(r.Ltot), ''];
      cells.forEach((c, i) => { if (c == null || c === '') return; const fs = i === 10 ? n * 0.6 : n * 0.9; s += T(xs[i] + W_[i][1] * n / 2, y + h / 2 + fs * 0.36, c, fs); });
      // croquis de façonnage (noir, cotes en mètres)
      const cw = W_[9][1] * n - 1.2 * n, ch = h - 0.5 * n, vw = 150, vh = 150 * ch / cw;
      const cq = croquisSVG(r.shape, ink, vw, Math.max(30, vh)).replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '').replace(/stroke-width="2\.2"/, 'stroke-width="1.3"');
      s += `<svg x="${(xs[9] + 0.6 * n).toFixed(2)}" y="${(y + 0.25 * n).toFixed(2)}" width="${cw.toFixed(2)}" height="${ch.toFixed(2)}" viewBox="0 0 ${vw} ${Math.max(30, vh).toFixed(1)}" preserveAspectRatio="xMidYMid meet">${cq}</svg>`;
      if (r.barId != null && r.user == null) s += `<rect class="nrow" data-nbar="${E(r.barId)}" x="${xs[1].toFixed(2)}" y="${y.toFixed(2)}" width="${(W - xs[1]).toFixed(2)}" height="${h.toFixed(2)}" fill="transparent"/>`;
      y += h;
      const sep = k === rows.length - 1 || (o.grp && o.grp(rows[k + 1]) !== gn) || (rows[k + 1] && rows[k + 1].barId !== r.barId);
      s += Ln(xs[1], y, W, y, sep ? 0.35 : 0.18);
    });
    flush(y); s += out;
    W_.forEach((c, i) => { if (i) s += Ln(xs[i], i >= 5 && i <= 6 ? yH + h1 : yH, xs[i], y, i === 1 || i === 12 ? 0.5 : 0.25); });
    s += Ln(W, yH - th, W, y, 0.5) + Ln(xs[0], y0, xs[0], y, 0.35);
    // pied
    const fh = 2.0 * n; s += Rc(xs[1], y, W - xs[1], fh, 0.5) + T(xs[1] + n, y + fh / 2 + n * 0.3, '*  : LONGUEUR MOYENNE', n * 0.75, 'start') + T(xs[9] + W_[9][1] * n / 2, y + fh / 2 + n * 0.36, 'Diamètre moyen : ' + dMoy().toFixed(1), n);
    y += fh + 1.2 * n;
    // récapitulatif
    const L_ = rec.lignes, nC = L_.length + 3, lw = 6.2 * n, cw = (W - xs[1] - lw) / (L_.length + 3), rx0 = xs[1];
    s += Rc(rx0, y, W - rx0, 2.6 * n, 0.5) + T((rx0 + W) / 2, y + 1.3 * n + t * 0.36, 'RECAPITULATIF DES ACIERS', t * 0.9); y += 3.0 * n;
    const rr = [['DIAMETRE', L_.map((l) => 'HA' + l.d).concat(['HA-', 'D.MOY(mm)'])],
      ['MASSE|(kg/ml)', L_.map((l) => l.ml.toFixed(3)).concat(['-', dMoy().toFixed(2)])],
      ['LONG. (m)', L_.map((l) => (l.masse ? l.longueur.toFixed(1) : '-')).concat(['-', 'TOTAL(kg)'])],
      ['MASSE (Kg)', L_.map((l) => (l.masse ? l.masse.toFixed(1) : '-')).concat(['-', rec.total.toFixed(1)])]];
    const ryy = y, rh = 2.2 * n;
    rr.forEach(([lab, vals], ri) => {
      const lb = lab.split('|'); lb.forEach((q, k) => { s += T(rx0 + lw / 2, y + rh / 2 + (k - (lb.length - 1) / 2) * n * 0.85 + n * 0.25, q, n * 0.7); });
      vals.forEach((v, j) => { const last = j === vals.length - 1; s += T(rx0 + lw + j * cw + (last ? cw : cw / 2), y + rh / 2 + n * 0.3, v, last ? n * 0.85 : n * 0.75); });
      y += rh; s += Ln(rx0, y, W, y, ri === rr.length - 1 ? 0.5 : 0.25);
    });
    s += Rc(rx0, ryy, W - rx0, y - ryy, 0.5);
    for (let j = 0; j <= L_.length + 1; j++) s += Ln(rx0 + lw + j * cw, ryy, rx0 + lw + j * cw, y, j === L_.length + 1 ? 0.5 : 0.25);
    void nC;
    const fh2 = 2.0 * n; s += Rc(rx0, y, W - rx0, fh2, 0.5) + Ln(rx0 + (W - rx0) * 0.55, y, rx0 + (W - rx0) * 0.55, y + fh2, 0.35)
      + T(rx0 + n, y + fh2 / 2 + n * 0.3, 'Diamètre moyen : ' + dMoy().toFixed(1) + ' mm', n * 0.8, 'start')
      + T(W - n, y + fh2 / 2 + n * 0.3, 'Masse totale : ' + rec.total.toFixed(1) + ' kg' + (o.blocs > 1 ? ' (' + o.blocs + ' ' + (o.unit || 'plots') + ')' : ''), n * 0.8, 'end');
    y += fh2;
    return { svg: `<g font-family="'Arial Narrow', Arial, sans-serif">${s}</g>`, w: W, h: y };
  }

  /* ───────── Tablier en dalle : coupe longitudinale ferraillée et vues en plan des nappes (plans KLE OA30 / BC Voie Express) ─────────
     z le long du tablier (0 → L), y vertical (coupe) ou transversal (plan). Repères : bulle + « n HAØ ». */
  function dalleTag(sc, at, to, bar, lab, u) {
    const col = barColor(bar), R = 9 * u;
    sc.line(at, to, { color: col, w: 0.7, layer: 'KLE-Repere' });
    sc.circle(to, R, { color: '#c00000', w: 0.9, layer: 'KLE-Repere' });
    sc.text(to, bar.id, { h: 10, color: '#c00000', layer: 'KLE-Repere' });
    if (lab) sc.text([to[0] + R + 2 * u, to[1] + 1.5 * u], lab, { h: 9.5, anchor: 'start', color: INK, layer: 'KLE-Repere' });
  }
  const nbLab = (bar) => { const n = F.barCount(bar) * (bar.mult || 1); return (bar.kind === 'densite' ? '' : n) + 'HA' + bar.d + (bar.kind === 'reparti' || bar.kind === 'filant' ? ' e=' + F.fmtCote(bar.esp) : ''); };
  function piecesOf(bar, params) {
    const p = Object.assign({}, F.DEFAULT_PARAMS, params), sh = { segs: bar.segs, hooks: [0, 0], sides: [1, -1] };
    const pcs = F.splitShape(sh, bar.d, p), l0 = p.recouv * bar.d / 1000;
    if (pcs.length < 2) return [[0, bar.segs[0].l]];
    let z = 0; return pcs.map((pc, k) => { const a = z, b = z + pc.dev.L; z = b - l0; return [a, Math.min(b, bar.segs[0].l)]; void k; });
  }

  /* Épure d'arrêt des barres du tablier en dalle : enveloppe ELU des moments (M+ en bas, M− en haut, sans remplissage)
     et moments résistants des aciers en place (escaliers), comme l'« épure d'arrêts des barres » des plans KLE. */
  function dalleEpureScene(g, bars, u) {
    const sc = new Scene(u), L = g.L, env = g.env || [], zl = g.zl || 0.9 * 0.9 * g.h, fyd = 435;   // MN·m = m² · m · MPa
    const A = (d) => Math.PI * d * d / 4e6;
    const prov = (nappe, z) => bars.reduce((s, b) => s + (b.nappe === nappe && !b.trans && b.zon && b.zon.some(([a, c]) => z >= a - 1e-6 && z <= c + 1e-6) ? F.barCount(b) * A(b.d) * (b.mult > 1 && b.zon.length === b.mult ? 1 : 1) : 0), 0);
    const Mi = env.map((q) => q.inf * zl * fyd), Ms = env.map((q) => q.sup * zl * fyd);
    const zs = []; for (let z = 0; z <= L + 1e-9; z += Math.max(0.05, L / 600)) zs.push(z);
    const Ri = zs.map((z) => prov('inf', z) * zl * fyd), Rs = zs.map((z) => prov('sup', z) * zl * fyd);
    const mx = Math.max(1e-6, ...Mi, ...Ms, ...Ri, ...Rs), k = 2.5 / mx;   // 2,5 m de dessin pour le moment maximal
    sc.line([0, 0], [L, 0], { color: INK, w: 1.1 });
    (g.sups || []).forEach((sp) => { sc.line([sp.z, -2.9], [sp.z, 2.9], { color: '#d000d0', w: 0.7, dash: '14 3 2 3', layer: 'KLE-Axe' }); sc.circle([sp.z, -3.1 - 10 * u], 10 * u, { color: '#e8590c', w: 1 }); sc.text([sp.z, -3.1 - 10 * u], sp.id, { h: 9.5, color: '#e8590c' }); });
    const curve = (vals, zz, sg, o) => sc.poly(zz.map((z, i) => [z, sg * vals[i] * k]), Object.assign({ closed: false, w: 1.3 }, o));
    curve(Mi, env.map((q) => q.z), -1, { color: '#c00000' }); curve(Ms, env.map((q) => q.z), 1, { color: '#c00000' });
    curve(Ri, zs, -1, { color: '#1f5fd1', dash: '7 3' }); curve(Rs, zs, 1, { color: '#1f5fd1', dash: '7 3' });
    // valeurs maximales
    const lab = (vals, zz, sg) => { let j = 0; vals.forEach((v, i) => { if (v > vals[j]) j = i; }); if (vals[j] > 0) sc.text([zz[j], sg * (vals[j] * k + 0.25)], (sg < 0 ? 'M+ = ' : 'M− = ') + vals[j].toFixed(2) + ' MN·m', { h: 9, color: '#c00000' }); };
    (g.sups || []).slice(0, -1).forEach((sp, i) => {
      const z0 = sp.z, z1 = g.sups[i + 1].z, sel = env.map((q, j) => j).filter((j) => env[j].z >= z0 && env[j].z <= z1);
      if (sel.length) lab(sel.map((j) => Mi[j]), sel.map((j) => env[j].z), -1);
    });
    (g.sups || []).slice(1, -1).forEach((sp) => { const sel = env.map((q, j) => j).filter((j) => Math.abs(env[j].z - sp.z) < 0.3); if (sel.length) lab(sel.map((j) => Ms[j]), sel.map((j) => env[j].z), 1); });
    // légende
    sc.line([0, -3.3], [1.2, -3.3], { color: '#c00000', w: 1.3 }); sc.text([1.4, -3.3], 'Enveloppe ELU des moments', { h: 9, anchor: 'start' });
    sc.line([L * 0.45, -3.3], [L * 0.45 + 1.2, -3.3], { color: '#1f5fd1', w: 1.3, dash: '7 3' }); sc.text([L * 0.45 + 1.4, -3.3], 'Moments résistants des aciers en place', { h: 9, anchor: 'start' });
    return sc;
  }

  /* Poutre préfabriquée : élévation (répartition des cadres par zones, aciers longitudinaux) et vue éclatée des lits (PPBA). */
  function poutreElevScene(g, bars, u) {
    const sc = new Scene(u), L = g.Lp, h = g.hb, ap = g.ap || 0.3;
    sc.poly([[0, 0], [L, 0], [L, h], [0, h]], { closed: true, fill: CONCRETE, w: 1.4, layer: 'KLE-Contour' });
    [[h - g.etab, '6 4'], [g.ht, '6 4'], [g.ht + g.gs, '3 3']].forEach(([y, dash]) => sc.line([0, y], [L, y], { color: DIM, w: 0.6, dash }));
    [ap, L - ap].forEach((x) => { sc.line([x, -0.25], [x, h + 0.25], { color: '#d000d0', w: 0.7, dash: '14 3 2 3', layer: 'KLE-Axe' }); sc.poly([[x - 0.25, 0], [x + 0.25, 0], [x + 0.25, -0.06], [x - 0.25, -0.06]], { closed: true, fill: '#222', w: 0.5 }); });
    sc.line([L / 2, -0.4], [L / 2, h + 0.4], { color: '#d000d0', w: 0.6, dash: '14 3 2 3' });
    // étriers par zones (symétriques)
    let row = 0;
    bars.filter((b) => b.zone).forEach((b) => {
      const zn = b.zone, col = barColor(b), n = b.count, zs = []; for (let i = 0; i < n; i++) zs.push(zn.a + zn.s * (i + 0.5));
      zs.concat(zs.map((z) => L - z)).forEach((z) => sc.line([z, 0.03], [z, h - 0.03], { color: col, w: 0.8, layer: 'ACIERS', barId: b.id }));
      const y = -0.30 - 0.22 * (row % 2), xm = (zn.a + zn.b) / 2;
      [[zn.a, zn.b], [L - zn.b, L - zn.a]].forEach(([a, c]) => { sc.line([a, y + 0.06], [a, y - 0.06], { color: '#c00000', w: 0.6 }); sc.line([c, y + 0.06], [c, y - 0.06], { color: '#c00000', w: 0.6 }); sc.line([a, y], [c, y], { color: '#c00000', w: 0.6 }); });
      sc.text([xm, y - 0.10], 'Zone ' + zn.nm + ' : ' + n + ' × ' + b.id + ' e=' + F.fmtCote(zn.s), { h: 8.5, color: INK });
      sc.text([L - xm, y - 0.10], 'Zone ' + zn.nm, { h: 8.5, color: INK });
      row++;
    });
    if (g.cab && g.cab.n > 0) {   // tracé des gaines VIPP (paraboles d'about à mi-portée)
      const C_ = g.cab, Lh = L / 2;
      for (let i = 0; i < C_.n; i++) { const pts = []; for (let k2 = 0; k2 <= 40; k2++) { const x = L * k2 / 40, t = Math.abs(x - Lh) / Lh; pts.push([x, C_.yM[i] + (C_.yA[i] - C_.yM[i]) * t * t]); }
        sc.poly(pts, { color: '#1f5fd1', w: 0.9, dash: '8 3', layer: 'KLE-Gaines' }); }
      sc.text([L * 0.5, h + 0.18], C_.n + ' câbles ' + C_.unit + ' — gaines Ø' + Math.round(C_.dg * 1000) + ' (tracé du plan de câblage)', { h: 8.5, color: '#1f5fd1' });
    }
    // aciers longitudinaux (lits, filants du talon)
    let k = 0;
    bars.filter((b) => b.zon && b.y != null).forEach((b) => {
      const col = barColor(b), y = b.y; b.zon.forEach(([za, zb]) => sc.line([za, y], [zb, y], { color: col, w: b.d >= 25 ? 2.0 : 1.5, cap: 'butt', layer: 'ACIERS', barId: b.id }));
      const [za, zb] = b.zon[0], to = [za + (zb - za) * (0.12 + 0.08 * k), h + 0.35 + 0.22 * (k % 3)];
      dalleTag(sc, [to[0], y], to, b, nbLab(b), u); k++;
    });
    return sc;
  }
  /* About de poutre VIPP — ÉLÉVATION : plaques d'ancrage, frettes d'ancrage, barre bouclée, étriers de la zone 0 */
  function poutreAboutScene(g, bars, u) {
    const sc = new Scene(u), h = g.hb, Lx = 1.8, C_ = g.cab; if (!C_ || !C_.n) return null;
    sc.poly([[0, 0], [Lx, 0], [Lx, h], [0, h]], { closed: true, fill: CONCRETE, w: 1.4, layer: 'KLE-Contour' });
    sc.line([Lx, -0.1], [Lx, h + 0.1], { color: DIM, w: 0.5, dash: '4 3' });
    const fr = bars.find((b) => b.frAnc), bo = bars.find((b) => b.boucle), z0 = bars.find((b) => b.zone && b.zone.nm === '0');
    if (z0) for (let x = z0.zone.a + z0.zone.s / 2; x < Lx - 0.05; x += z0.zone.s) sc.line([x, 0.03], [x, h - 0.03], { color: barColor(z0), w: 0.7, layer: 'ACIERS', barId: z0.id });
    C_.yA.forEach((y, i) => {
      sc.poly([[0, y - 0.13], [0.04, y - 0.13], [0.04, y + 0.13], [0, y + 0.13]], { closed: true, fill: '#555', color: '#333', w: 0.6 });
      const pts = []; for (let k = 0; k <= 12; k++) { const x = Lx * k / 12, t = 1 - x / (g.Lp / 2); pts.push([x, C_.yM[i] + (y - C_.yM[i]) * t * t]); }
      sc.poly(pts, { color: '#1f5fd1', w: 0.9, dash: '8 3' });
      if (fr) [0.08, 0.16, 0.24, 0.32].forEach((x) => sc.line([x, y - 0.15], [x, y + 0.15], { color: barColor(fr), w: 0.8, layer: 'ACIERS', barId: fr.id }));
    });
    if (bo) C_.yA.concat([h - 0.12]).slice(0, (bo.count || C_.n + 1)).forEach((y, i) => sc.line([0.05, y + (i < C_.n ? 0.18 : 0)], [0.05 + 0.85, y + (i < C_.n ? 0.18 : 0)], { color: barColor(bo), w: 1.1, layer: 'ACIERS', barId: bo.id }));
    if (fr) dalleTag(sc, [0.24, C_.yA[0] + 0.1], [0.9, -0.35], fr, nbLab(fr), u);
    if (bo) dalleTag(sc, [0.6, C_.yA[C_.n - 1] + 0.18], [1.2, h + 0.35], bo, nbLab(bo), u);
    if (z0) dalleTag(sc, [Lx - 0.2, h * 0.5], [Lx + 0.5, h * 0.7], z0, nbLab(z0), u);
    dim(sc, [0, h], [Lx, h], 'h', h + 0.15, Lx.toFixed(2), {});
    return sc;
  }
  function poutreLitsScene(g, bars, u) {
    const sc = new Scene(u), L = g.Lp, lits = bars.filter((b) => b.lit).sort((a, b) => b.lit - a.lit);
    if (!lits.length) return null;
    lits.forEach((b, i) => {
      const y = i * 0.55, [za, zb] = b.zon[0], col = barColor(b);
      sc.line([0, y], [L, y], { color: DIM, w: 0.4, dash: '4 3' });
      sc.line([za, y], [zb, y], { color: col, w: 2.0, cap: 'butt', layer: 'ACIERS', barId: b.id });
      sc.text([-0.4, y], 'Lit n°' + b.lit, { h: 9, anchor: 'end' });
      sc.text([(za + zb) / 2, y + 0.16], F.barCount(b) + 'HA' + b.d + ' — L = ' + F.fmtCote(zb - za), { h: 8.5 });
      if (za > 0.05) { sc.text([za, y - 0.16], 'X=' + F.fmtCote(za), { h: 8, color: '#c00000' }); sc.text([zb, y - 0.16], 'X=' + F.fmtCote(zb), { h: 8, color: '#c00000' }); }
      dalleTag(sc, [za + 0.6, y], [za + 0.6, y + 0.3], b, '', u);
    });
    return sc;
  }

  /* Entretoise : élévation entre les poutres (âmes coupées), aciers horizontaux et cadres. */
  function entretoiseElevScene(g, bars, u) {
    const sc = new Scene(u), L = g.Le, h = g.he, xb = g.xb || [];
    sc.poly([[0, 0], [L, 0], [L, h], [0, h]], { closed: true, fill: CONCRETE, w: 1.4, layer: 'KLE-Contour' });
    xb.forEach((x) => { sc.poly([[x - g.b0 / 2, -0.25], [x + g.b0 / 2, -0.25], [x + g.b0 / 2, h + 0.25], [x - g.b0 / 2, h + 0.25]], { closed: true, fill: '#d9d9d9', w: 0.8 }); sc.line([x, -0.5], [x, h + 0.5], { color: '#d000d0', w: 0.7, dash: '14 3 2 3' }); });
    for (let k = 0; k < xb.length - 1; k++) { const xm = (xb[k] + xb[k + 1]) / 2; sc.poly([[xm - 0.2, 0], [xm + 0.2, 0], [xm + 0.2, -0.2], [xm - 0.2, -0.2]], { closed: true, fill: '#222', w: 0.4 }); sc.text([xm, -0.35], 'vérin', { h: 8 }); }
    const cad = bars.find((b) => b.cad);
    if (cad) { const n = F.barCount(cad); for (let i = 0; i < n; i++) { const z = 0.03 + cad.esp * i; sc.line([z, 0.04], [z, h - 0.04], { color: barColor(cad), w: 0.7, barId: cad.id }); } dalleTag(sc, [L * 0.3, h * 0.5], [L * 0.3 + 0.6, h + 0.4], cad, nbLab(cad), u); }
    let k = 0;
    bars.filter((b) => b.zon).forEach((b) => { const y = b.y; sc.line([b.zon[0][0], y], [b.zon[0][1], y], { color: barColor(b), w: 1.8, barId: b.id }); dalleTag(sc, [L * (0.55 + 0.12 * k), y], [L * (0.55 + 0.12 * k) + 0.6, y < h / 2 ? -0.55 : h + 0.4], b, nbLab(b), u); k++; });
    return sc;
  }
  /* Mur en retour : élévation d'une nappe (intérieure : côté remblai ; extérieure), comme les plans KLE « NAPPE INTÉRIEURE / EXTÉRIEURE » :
     contour du mur, garde-grève / sommier en amorce, reprise de bétonnage (RB), aciers horizontaux (ancrés au-delà de la RB), verticaux, tirant, U de rive. */
  function mrElevScene(g, bars, face, u) {
    const sc = new Scene(u), { L, h, h2 } = g, xk = Math.max(0, L - Math.max(0, h - h2)), P = [[0, 0], [xk, 0], [L, h - h2], [L, h], [0, h]];
    sc.poly([[-0.9, -0.5], [0, -0.5], [0, h + 0.1], [-0.9, h + 0.1]], { closed: true, fill: '#e6e6e6', w: 0.8, layer: 'KLE-Contour' });
    sc.text([-0.45, h / 2], 'GARDE-GRÈVE / SOMMIER', { h: 7, rot: 90, color: '#666' });
    sc.poly(P, { closed: true, fill: CONCRETE, w: 1.4, layer: 'KLE-Contour' });
    sc.line([0, -0.7], [0, h + 0.35], { color: '#e00000', w: 0.8, dash: '8 4', layer: 'KLE-Cotation' });
    sc.text([0.08, -0.62], 'Reprise de bétonnage (RB)', { h: 7.5, anchor: 'start', color: '#e00000' });
    const c = g.c || 0.04, yAt = (x) => (x <= xk ? 0 : (h - h2) * (x - xk) / Math.max(1e-6, L - xk)), xAt = (y) => (y <= 0 ? xk : xk + (L - xk) * y / Math.max(1e-6, h - h2));
    let k = 0;
    const tag = (b, at, to) => { dalleTag(sc, at, to, b, nbLab(b), u); k++; };
    bars.forEach((b) => {
      const col = barColor(b), w = b.d >= 16 ? 1.6 : 1.1;
      if (b.face === face && (b.zone === 'haut' || b.zone === 'bas')) {
        const n = F.barCount(b), es = b.esp || 0.2, yTop = h - c - 0.03, ys = [];
        if (b.zone === 'haut') for (let i = 0; i < n; i++) ys.push(yTop - i * es);
        else { const y0 = yTop - (Math.floor((h2 - 2 * c) / es) + 1) * es; for (let i = 0; i < n; i++) ys.push(y0 - i * es); }
        ys.filter((y) => y > c).forEach((y) => sc.line([-(b.rb || 0.6), y], [Math.min(L, xAt(y)) - c, y], { color: col, w, layer: 'ACIERS', barId: b.id }));
        const yy = ys[Math.floor(ys.length / 2)]; if (yy > c) tag(b, [L * (b.zone === 'haut' ? 0.55 : 0.35), yy], [L + 0.6, b.zone === 'haut' ? h - h2 / 2 : (h - h2) * 0.35]);
      }
      if (b.grp === 'ACIERS VERTICAUX') {
        const n = F.barCount(b);
        for (let i = 0; i < n; i++) { const x = c + 0.05 + (L - 2 * c - 0.10) * (n === 1 ? 0.5 : i / (n - 1)); sc.line([x, yAt(x) + c], [x, h - c], { color: col, w: 0.8, layer: 'ACIERS', barId: b.id }); }
        tag(b, [L * 0.22, h * 0.25 + yAt(L * 0.22) / 2], [L * 0.22 - 0.5, -0.45]);
      }
      if (b.face === 'top') { sc.line([-(b.rb || 0.8), h - c - 0.04], [L - c, h - c - 0.04], { color: col, w: 2.0, layer: 'ACIERS', barId: b.id }); tag(b, [L * 0.75, h - c - 0.04], [L * 0.75 + 0.4, h + 0.45]); }
      if (b.face === 'arase') { sc.line([xk + c, c + 0.02], [L - c, h - h2 + c], { color: col, w: 1.6, layer: 'ACIERS', barId: b.id }); tag(b, [(xk + L) / 2, (h - h2) / 2 + c], [(xk + L) / 2 + 0.6, (h - h2) / 2 - 0.5]); }
      if (b.grp === 'RENFORTS' && /U de rive/.test(b.role) && face === 'ext') { const n = F.barCount(b); for (let i = 0; i < n; i++) { const y = h - c - 0.1 - i * (b.esp || 0.2); sc.line([L - c - 0.40, y], [L - c, y], { color: col, w: 1.0, layer: 'ACIERS', barId: b.id }); } tag(b, [L - c - 0.2, h - c - 0.1], [L + 0.6, h - 0.1]); }
    });
    return sc;
  }
  /* répartition des épingles en quinconce (4 / m² : maille 0,50 × 0,50 décalée) */
  function mrEpinglesScene(g, bars, u) {
    const sc = new Scene(u), { L, h, h2 } = g, xk = Math.max(0, L - Math.max(0, h - h2)), P = [[0, 0], [xk, 0], [L, h - h2], [L, h], [0, h]];
    sc.poly(P, { closed: true, fill: CONCRETE, w: 1.4, layer: 'KLE-Contour' });
    const b = bars.find((q) => q.maintien === 'epingle'), col = b ? barColor(b) : '#000', s = 0.50, yAt = (x) => (x <= xk ? 0 : (h - h2) * (x - xk) / Math.max(1e-6, L - xk));
    for (let y = 0.25, r = 0; y < h - 0.1; y += s / 2, r++) for (let x = 0.20 + (r % 2 ? s / 2 : 0); x < L - 0.1; x += s) if (y > yAt(x) + 0.1) sc.circle([x, y], 0.03, { color: col, fill: col, w: 0.6, barId: b && b.id });
    sc.line([0.20, -0.25], [0.70, -0.25], { color: DIM, w: 0.7 }); sc.text([0.45, -0.38], '0.50', { h: 8, color: '#e00000' });
    if (b) dalleTag(sc, [L * 0.5, h * 0.6], [L + 0.5, h * 0.8], b, nbLab(b), u);
    return sc;
  }
  /* Élévation d'un élément d'appui (pieu, fût, chevêtre / sommier) : contour (ol, en élévation), amorces grisées (ghost),
     barres d'après leur tracé el : lines (polylignes x0,y0,x1,y1,…) et rep (barres répétées, horizontales 'h' ou verticales 'v'). */
  /* Ajoute à la scène dst le contenu de la scène src décalé de (dx, dy) — vues d'ensemble composées (pile, culée). */
  function sceneMerge(dst, src, dx, dy) {
    const sh = (q) => [q[0] + dx, q[1] + dy];
    src.items.forEach((it) => {
      const c = Object.assign({}, it);
      if (it.pts) c.pts = it.pts.map(sh);
      if (it.holes) c.holes = it.holes.map((h) => h.map(sh));
      if (it.c) c.c = sh(it.c);
      if (it.p && it.t === 'text') c.p = sh(it.p);
      if (it.path) c.path = it.path.map((q) => Array.isArray(q) ? sh(q) : Object.assign({}, q, q.p ? { p: sh(q.p) } : {}));
      if (it.a && it.b && Array.isArray(it.a)) { c.a = sh(it.a); c.b = sh(it.b); }
      if (it.t === 'dim') { c.p1 = sh(it.p1); c.p2 = sh(it.p2); c.at = it.at + (it.orient === 'h' ? dy : dx); }
      dst.items.push(c);
    });
    return dst;
  }
  /* Élévation d'ensemble : parties [{ ol, bars, dx, dy }] — contours et tracés el décalés, puis dessinés ensemble. */
  function assembleElev(parts, u, o) {
    const all = [], sol = [];
    parts.forEach((pt, i) => {
      const sh = (P) => P.map((q) => [q[0] + pt.dx, q[1] + pt.dy]);
      if (i) sol.push(sh(pt.ol));
      (pt.bars || []).forEach((b) => { if (!b.el) return; const el = {};
        if (b.el.lines) el.lines = b.el.lines.map((L) => L.map((v, j) => v + (j % 2 ? pt.dy : pt.dx)));
        if (b.el.rep) el.rep = [].concat(b.el.rep).map((r) => Object.assign({}, r, { x0: r.x0 + pt.dx, x1: r.x1 + pt.dx, y0: r.y0 + pt.dy, y1: r.y1 + pt.dy }));
        all.push(Object.assign({}, b, { el })); });
    });
    const P0 = parts[0], ol0 = P0.ol.map((q) => [q[0] + P0.dx, q[1] + P0.dy]);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; [ol0].concat(sol).forEach((P) => P.forEach((q) => { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }));
    return memberElevScene(ol0, all, u, Object.assign({ solids: sol, bbox: [x0, y0, x1, y1] }, o || {}));
  }
  function memberElevScene(ol, bars, u, o) {
    o = o || {};
    const sc = new Scene(u);
    const T = o.top, topAt = (x) => { if (!T) return Infinity; for (let i = 1; i < T.length; i++) if (x <= T[i][0] + 1e-9) { const a = T[i - 1], b = T[i]; return a[1] + (b[1] - a[1]) * (x - a[0]) / ((b[0] - a[0]) || 1); } return T[T.length - 1][1]; };
    const xMaxAt = (y, x0, x1) => { if (!T) return x1; if (topAt(x1) >= y) return x1; let lo = x0, hi = x1; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (topAt(m) >= y) lo = m; else hi = m; } return lo; }, cT = o.cTop || 0.04;
    (o.ghost || []).forEach((P) => sc.poly(P, { closed: true, fill: '#e6e6e6', w: 0.8, layer: 'KLE-Contour' }));
    (o.solids || []).forEach((P) => sc.poly(P, { closed: true, fill: CONCRETE, w: 1.4, layer: 'KLE-Contour' }));
    sc.poly(ol, { closed: true, fill: CONCRETE, w: 1.4, layer: 'KLE-Contour' });
    (o.axes || []).forEach(([a, b]) => sc.line(a, b, { color: '#d000d0', w: 0.7, dash: '14 3 2 3', layer: 'KLE-Axe' }));
    let k = 0;
    bars.forEach((b) => {
      const el = b.el; if (!el) return;
      const col = barColor(b), w = b.d >= 20 ? 1.8 : b.d >= 14 ? 1.4 : 0.9;
      let at = null;
      (el.lines || []).forEach((L) => { let P = []; for (let i = 0; i + 1 < L.length; i += 2) P.push([L[i], L[i + 1]]); if (T && P.length === 2 && Math.abs(P[0][1] - P[1][1]) < 1e-9) { const xe = xMaxAt(P[0][1] + cT, Math.min(P[0][0], P[1][0]), Math.max(P[0][0], P[1][0])); if (xe <= Math.min(P[0][0], P[1][0])) return; P = [[Math.min(P[0][0], P[1][0]), P[0][1]], [xe, P[0][1]]]; } sc.poly(P, { color: col, w, layer: 'ACIERS', barId: b.id, closed: false }); if (!at) { const t = 0.15 + 0.14 * (k % 6), q = P.length > 2 ? [P[1], P[P.length - 2]] : [P[0], P[P.length - 1]]; at = [q[0][0] + (q[1][0] - q[0][0]) * t, q[0][1] + (q[1][1] - q[0][1]) * t]; } });
      [].concat(el.rep || []).forEach((r) => {
        const n = Math.max(1, Math.floor((r.dir === 'h' ? r.y1 - r.y0 : r.x1 - r.x0) / r.step + 1e-6) + 1);
        for (let i = 0; i < n; i++) { if (r.dir === 'h') { const y = r.y0 + i * r.step, xe = xMaxAt(y + cT, r.x0, r.x1); if (xe > r.x0) sc.line([r.x0, y], [xe, y], { color: col, w: 0.7, layer: 'ACIERS', barId: b.id }); } else { const x = r.x0 + i * r.step, ye = Math.min(r.y1, topAt(x) - cT); if (ye > r.y0) sc.line([x, r.y0], [x, ye], { color: col, w: 0.7, layer: 'ACIERS', barId: b.id }); } }
        if (!at) { const t = 0.15 + 0.14 * (k % 6); at = r.dir === 'h' ? [(r.x0 + r.x1) / 2, r.y0 + (r.y1 - r.y0) * t] : [r.x0 + (r.x1 - r.x0) * t, (r.y0 + r.y1) / 2]; }
      });
      if (at && !b.noTag) { const side = o.tagSide || 1, bx = o.bbox || [0, 0, 1, 1], to = o.vertical ? [side > 0 ? bx[2] + 0.5 : bx[0] - 0.5, at[1] + (k % 2 ? 0.15 : -0.15)] : [at[0] + 0.4, bx[3] + 0.45 + 0.25 * (k % 2)]; dalleTag(sc, at, to, b, nbLab(b), u); k++; }
    });
    return sc;
  }
  /* Vue en plan d'une semelle : nappe inférieure (moitié gauche : transversale ; moitié droite : longitudinale), fûts en traits fins. */
  function semPlanScene(g, bars, u) {
    const sc = new Scene(u), { B, L } = g, c = 0.05;
    sc.poly([[0, 0], [L, 0], [L, B], [0, B]], { closed: true, fill: CONCRETE, w: 1.4, layer: 'KLE-Contour' });
    (g.cols || []).forEach((x) => sc.circle([x, B / 2], (g.D || 1.2) / 2, { color: DIM, w: 0.7, dash: '5 4' }));
    sc.line([L / 2, -0.4], [L / 2, B + 0.4], { color: '#d000d0', w: 0.7, dash: '14 3 2 3', layer: 'KLE-Axe' });
    let k = 0;
    bars.forEach((b) => {
      if (!b.plan || b.plan.y !== 'inf') return;
      const col = barColor(b), n = F.barCount(b);
      if (b.plan.dir === 'T') { for (let i = 0; i < n; i++) { const x = c + b.esp * i; if (x > L / 2) break; sc.line([x, c], [x, B - c], { color: col, w: 0.8, layer: 'ACIERS', barId: b.id }); } dalleTag(sc, [L * 0.25, B * 0.5], [L * 0.25 + 0.6, B + 0.5], b, nbLab(b), u); }
      else { for (let i = 0; i < n; i++) { const y = c + b.esp * i; if (y > B - c) break; sc.line([L / 2, y], [L - c, y], { color: col, w: 0.8, layer: 'ACIERS', barId: b.id }); } dalleTag(sc, [L * 0.75, B * 0.3], [L * 0.75 + 0.6, -0.5], b, nbLab(b), u); }
      k++;
    });
    return sc;
  }
  /* Dalle — COUPE C-C à l'about : U de fermeture, LST / LIT ancrés, bossage d'appui sous l'about (coupe longitudinale locale). */
  function dalleAboutScene(g, bars, u) {
    const sc = new Scene(u), h = g.h || 0.6, Lx = 1.6, c = 0.04;
    sc.poly([[0, 0], [Lx, 0], [Lx, h], [0, h]], { closed: true, fill: CONCRETE, w: 1.4, layer: 'KLE-Contour' });
    sc.line([Lx, -0.1], [Lx, h + 0.1], { color: DIM, w: 0.5, dash: '4 3' });
    const xa = 0.45, Bb = (g.boss && g.boss.Bb) || 0.35; sc.poly([[xa - Bb / 2, -0.10], [xa + Bb / 2, -0.10], [xa + Bb / 2, 0], [xa - Bb / 2, 0]], { closed: true, fill: CONCRETE, w: 1, color: INK });
    sc.poly([[xa - Bb / 2 + 0.03, -0.16], [xa + Bb / 2 - 0.03, -0.16], [xa + Bb / 2 - 0.03, -0.10], [xa - Bb / 2 + 0.03, -0.10]], { closed: true, fill: '#cfcfcf', w: 0.8 });
    sc.line([xa, -0.35], [xa, h + 0.25], { color: '#d000d0', w: 0.6, dash: '14 3 2 3', layer: 'KLE-Axe' });
    const U = bars.find((b) => b.about), S1 = bars.find((b) => /^LST1/.test(b.role || '')), I1 = bars.find((b) => /^LIT1/.test(b.role || '')), E = bars.find((b) => /Épingles/.test(b.role || ''));
    if (S1) sc.line([c, h - c - 0.01], [Lx, h - c - 0.01], { color: barColor(S1), w: 1.4, layer: 'ACIERS', barId: S1.id });
    if (I1) sc.line([c, c + 0.016], [Lx, c + 0.016], { color: barColor(I1), w: 2.0, layer: 'ACIERS', barId: I1.id });
    if (U) { const l = (U.segs && U.segs[0] && U.segs[0].l) || 0.6; sc.poly([[c + l, h - c - 0.04], [c, h - c - 0.04], [c, c + 0.05], [c + l, c + 0.05]], { color: barColor(U), w: 1.2, layer: 'ACIERS', barId: U.id }); }
    if (E) for (let x = 0.25; x < Lx - 0.1; x += 0.4) sc.line([x, c], [x, h - c], { color: barColor(E), w: 0.7, layer: 'ACIERS', barId: E.id });
    if (U) dalleTag(sc, [c, h * 0.5], [-0.45, h * 0.7], U, nbLab(U), u);
    if (S1) dalleTag(sc, [Lx * 0.75, h - c - 0.01], [Lx * 0.75 + 0.2, h + 0.3], S1, nbLab(S1), u);
    if (I1) dalleTag(sc, [Lx * 0.8, c + 0.016], [Lx * 0.8 + 0.2, -0.35], I1, nbLab(I1), u);
    dim(sc, [Lx, 0], [Lx, h], 'v', Lx + 0.15, h.toFixed(2), {}); dim(sc, [0, h], [xa, h], 'h', h + 0.15, xa.toFixed(2), {});
    return sc;
  }
  /* Chevêtre / sommier — VUE EN PLAN (plans KLE) : moitié gauche, aciers supérieurs filants ; moitié droite, cadres et étriers au pas ;
     fûts (tirets) et appareils d'appui. x le long du chevêtre (0 … L), y en largeur (0 … b). */
  function chevPlanScene(g, bars, u) {
    const sc = new Scene(u), { L, b } = g, c = 0.05, xs = g.xs || [L / 2], xa = g.xa || [];
    sc.poly([[0, 0], [L, 0], [L, b], [0, b]], { closed: true, fill: CONCRETE, w: 1.4, layer: 'KLE-Contour' });
    const D = g.D || 1.2;
    xs.forEach((x) => (g.rect ? sc.poly([[x - D / 2, b / 2 - (g.bf || D) / 2], [x + D / 2, b / 2 - (g.bf || D) / 2], [x + D / 2, b / 2 + (g.bf || D) / 2], [x - D / 2, b / 2 + (g.bf || D) / 2]], { closed: true, color: DIM, w: 0.7, dash: '5 4' }) : sc.circle([x, b / 2], D / 2, { color: DIM, w: 0.7, dash: '5 4' })));
    const aa = g.aa || 0.30, ab = g.ab || 0.40;
    xa.forEach((x) => sc.poly([[x - ab / 2, b / 2 - aa / 2], [x + ab / 2, b / 2 - aa / 2], [x + ab / 2, b / 2 + aa / 2], [x - ab / 2, b / 2 + aa / 2]], { closed: true, fill: '#d9d9d9', w: 0.8 }));
    sc.line([L / 2, -0.4], [L / 2, b + 0.4], { color: '#d000d0', w: 0.7, dash: '14 3 2 3', layer: 'KLE-Axe' });
    sc.line([-0.4, b / 2], [L + 0.4, b / 2], { color: '#d000d0', w: 0.7, dash: '14 3 2 3', layer: 'KLE-Axe' });
    const top = bars.find((q) => /supérieurs/i.test(q.role || '')), cad = bars.filter((q) => /^(Cadres|Étriers)/.test(q.role || ''));
    if (top) { const n = F.barCount(top), col = barColor(top);
      for (let i = 0; i < n; i++) { const y = c + 0.03 + (b - 2 * c - 0.06) * (n === 1 ? 0.5 : i / (n - 1)); sc.line([c, y], [L / 2, y], { color: col, w: 0.8, layer: 'ACIERS', barId: top.id }); }
      dalleTag(sc, [L * 0.2, b * 0.62], [L * 0.2 + 0.4, b + 0.6], top, nbLab(top), u); }
    cad.slice(0, 1).forEach((q) => { const col = barColor(q), e = q.esp || 0.15;
      for (let x = L / 2 + e / 2; x < L - c; x += e) sc.line([x, c], [x, b - c], { color: col, w: 0.7, layer: 'ACIERS', barId: q.id });
      dalleTag(sc, [L * 0.8, b * 0.35], [L * 0.8 + 0.4, -0.6], q, nbLab(q), u); });
    dim(sc, [0, b], [L, b], 'h', b + 0.35, (+(L)).toFixed(2), {}); dim(sc, [L, 0], [L, b], 'v', L + 0.35, (+(b)).toFixed(2), {});
    for (let i = 1; i < xs.length; i++) dim(sc, [xs[i - 1], 0], [xs[i], 0], 'h', -0.35, (+(xs[i] - xs[i - 1])).toFixed(2), {});
    return sc;
  }
  /* Bossage d'appui — COUPE (a-a dans le sens a, b-b dans le sens b) : bossage sur l'arase de l'appui, deux nappes de frettes,
     armatures de diffusion en U descendant dans l'appui, attentes DX. */
  function bossCoupeScene(g, bars, u, sens) {
    const sc = new Scene(u), w = sens === 'b' ? (g.Bb || g.b + 0.10) : (g.Ab || g.a + 0.10), hb = g.hb || 0.15, c = 0.025, base = 0.55;
    sc.poly([[-0.25, -base], [w + 0.25, -base], [w + 0.25, 0], [-0.25, 0]], { closed: true, fill: '#eeeeee', w: 0.6, color: DIM });
    sc.poly([[0, 0], [w, 0], [w, hb], [0, hb]], { closed: true, fill: CONCRETE, w: 1.4, layer: 'KLE-Contour' });
    const fA = bars.find((q) => /sens a/.test(q.role || '')), fB = bars.find((q) => /sens b/.test(q.role || '')), cut = sens === 'b' ? fA : fB, run = sens === 'b' ? fB : fA;
    [0.045, hb - 0.035].forEach((y, k) => {
      if (run) sc.line([c, y + (k ? -0.012 : 0.012)], [w - c, y + (k ? -0.012 : 0.012)], { color: barColor(run), w: 0.9, layer: 'ACIERS', barId: run.id });
      if (cut) { const n = Math.max(2, Math.round((w - 2 * c) / 0.07) + 1); for (let i = 0; i < n; i++) sc.circle([c + (w - 2 * c) * i / (n - 1), y], 0.006, { color: barColor(cut), fill: barColor(cut), w: 0.5, barId: cut.id }); }
    });
    const U = bars.find((q) => /diffusion/i.test(q.role || ''));
    if (U) sc.line([0.04, -0.40], [0.04, 0.02], { color: barColor(U), w: 0.9, barId: U.id }), sc.line([0.04, 0.02], [w - 0.04, 0.02], { color: barColor(U), w: 0.9, barId: U.id }), sc.line([w - 0.04, 0.02], [w - 0.04, -0.40], { color: barColor(U), w: 0.9, barId: U.id });
    const X = bars.find((q) => /DX/.test(q.role || '') || q.type === 'DX');
    if (X) [w * 0.3, w * 0.7].forEach((x) => sc.line([x, -0.15], [x, hb - 0.03], { color: barColor(X), w: 0.9, barId: X.id }));
    if (run) dalleTag(sc, [w * 0.5, hb - 0.047], [w * 0.5 + 0.15, hb + 0.25], run, nbLab(run), u);
    if (cut) dalleTag(sc, [w * 0.3, 0.045], [w + 0.35, 0.0], cut, nbLab(cut), u);
    if (U) dalleTag(sc, [0.04, -0.25], [-0.45, -0.30], U, nbLab(U), u);
    if (X) dalleTag(sc, [w * 0.7, -0.10], [w + 0.35, -0.30], X, nbLab(X), u);
    dim(sc, [0, hb], [w, hb], 'h', hb + 0.12, (+(w)).toFixed(2), {}); dim(sc, [w, 0], [w, hb], 'v', w + 0.12, (+(hb)).toFixed(2), {});
    return sc;
  }
  /* ───────── Appareils d'appui en élastomère fretté et joints de chaussée (plan KLE « APP & JOINTS ») ───────── */
  // appareil a × b (mm), nf feuillets de t mm, frettes ts = 3 mm, enrobages 2,5 mm : vue en plan + coupe, bossages inférieur et supérieur
  function appScene(ap, u, o) {
    o = o || {};
    const sc = new Scene(u), a = ap.a / 1000, b = ap.b / 1000, t = (ap.t || 10) / 1000, ts = 0.003, nf = ap.nf || 3, e = 0.0025, T = nf * t + (nf + 1) * ts + 2 * e - t;
    // vue en plan
    sc.poly([[0, 0], [b, 0], [b, a], [0, a]], { closed: true, fill: '#dcdcdc', w: 1.2 }); sc.poly([[0.01, 0.01], [b - 0.01, 0.01], [b - 0.01, a - 0.01], [0.01, a - 0.01]], { closed: true, w: 0.5, dash: '4 3', color: DIM });
    dim(sc, [0, a], [b, a], 'h', a + 0.04, String(ap.b), {}); dim(sc, [b, 0], [b, a], 'v', b + 0.04, String(ap.a), {});
    sc.text([b / 2, -0.05], 'VUE EN PLAN', { h: 9 });
    // coupe (feuillets et frettes)
    const X = b + 0.20, Y0 = 0; let y = Y0;
    sc.poly([[X, Y0], [X + b, Y0], [X + b, Y0 + T], [X, Y0 + T]], { closed: true, fill: '#efefef', w: 1.2 });
    y = Y0 + e + t / 2; for (let i = 0; i < nf - 1; i++) { y += ts; sc.line([X + e, y], [X + b - e, y], { color: '#444', w: 1.4 }); y += t; }
    dim(sc, [X + b, Y0], [X + b, Y0 + T], 'v', X + b + 0.04, String(Math.round(T * 1000)), {}); dim(sc, [X, Y0 + T], [X + b, Y0 + T], 'h', Y0 + T + 0.03, String(ap.b), {});
    sc.text([X + b / 2, -0.05], 'COUPE : ' + nf + ' × (' + Math.round(t * 1000) + ' + 3) mm', { h: 9 });
    // bossages (coupe) : bossage inférieur sur l'appui, bossage supérieur sous le tablier
    const XB = X + b + 0.30, bb = b + 0.10, hb = 0.10, hs = 0.05;
    sc.poly([[XB - 0.10, -0.12], [XB + bb + 0.10, -0.12], [XB + bb + 0.10, 0], [XB - 0.10, 0]], { closed: true, fill: '#e6e6e6', w: 0.8 }); sc.text([XB + bb / 2, -0.07], 'APPUI', { h: 8, color: '#555' });
    sc.poly([[XB, 0], [XB + bb, 0], [XB + bb, hb], [XB, hb]], { closed: true, fill: CONCRETE, w: 1.2 });
    sc.poly([[XB + 0.05, hb], [XB + 0.05 + b, hb], [XB + 0.05 + b, hb + T], [XB + 0.05, hb + T]], { closed: true, fill: '#cfcfcf', w: 1.0 });
    sc.poly([[XB, hb + T], [XB + bb, hb + T], [XB + bb, hb + T + hs], [XB, hb + T + hs]], { closed: true, fill: CONCRETE, w: 1.2 });
    sc.poly([[XB - 0.10, hb + T + hs], [XB + bb + 0.10, hb + T + hs], [XB + bb + 0.10, hb + T + hs + 0.12], [XB - 0.10, hb + T + hs + 0.12]], { closed: true, fill: '#e6e6e6', w: 0.8 }); sc.text([XB + bb / 2, hb + T + hs + 0.07], 'TABLIER', { h: 8, color: '#555' });
    dim(sc, [XB, 0], [XB, hb], 'v', XB - 0.14, String(Math.round(hb * 100)), {}); dim(sc, [XB, hb], [XB + bb, hb], 'h', -0.16, String(Math.round(bb * 1000)), {});
    sc.text([XB + bb / 2, -0.24], 'BOSSAGES (BÉTON FRETTÉ)', { h: 9 });
    return sc;
  }
  // joint de chaussée : coupe type au droit de l'about (garde-grève, souffle, réservations, revêtement)
  function jointScene(o, u) {
    const sc = new Scene(u), w = Math.max(0.05, (o.souffle || 50) / 1000), hT = Math.min(0.6, o.h || 0.6);
    sc.poly([[-1.2, -hT], [0, -hT], [0, 0], [-1.2, 0]], { closed: true, fill: CONCRETE, w: 1.2 }); sc.text([-0.6, -hT / 2], 'TABLIER', { h: 9, color: '#555' });
    sc.poly([[w, -0.9], [w + 0.30, -0.9], [w + 0.30, 0], [w, 0]], { closed: true, fill: CONCRETE, w: 1.2 }); sc.text([w + 0.15, -0.5], 'GARDE-GRÈVE', { h: 8, rot: 90, color: '#555' });
    sc.poly([[-0.30, -0.12], [0, -0.12], [0, 0], [-0.30, 0]], { closed: true, fill: '#b8c4d6', w: 0.8 }); sc.poly([[w, -0.12], [w + 0.30, -0.12], [w + 0.30, 0], [w, 0]], { closed: true, fill: '#b8c4d6', w: 0.8 });
    sc.poly([[-0.30, 0], [w + 0.30, 0], [w + 0.30, 0.02], [-0.30, 0.02]], { closed: true, fill: '#7a7a7a', w: 0.6 });
    sc.line([-1.2, 0.08], [-0.30, 0.08], { color: '#333', w: 2 }); sc.line([w + 0.30, 0.08], [w + 1.0, 0.08], { color: '#333', w: 2 });
    sc.text([-0.75, 0.16], 'Revêtement 6 cm', { h: 8 }); sc.text([w / 2, 0.30], (o.type || 'Joint à hiatus') + ' — souffle ' + Math.round(w * 1000) + ' mm', { h: 9 });
    dim(sc, [0, -0.20], [w, -0.20], 'h', -0.30, String(Math.round(w * 1000)), {});
    sc.text([w / 2, -0.12 / 2], '', { h: 8 });
    return sc;
  }
  /* Garde-corps métallique (type S8 / BN4) : élévation type sur 3 m — montants tous les 1,50 m, main courante, lisse basse, barreaudage 0,11 m. */
  function gcScene(o, u) {
    const sc = new Scene(u), L = 3.0, H = o.H || 1.0, col = '#1f3a5f';
    sc.poly([[-0.2, -0.25], [L + 0.2, -0.25], [L + 0.2, 0], [-0.2, 0]], { closed: true, fill: CONCRETE, w: 1.0 }); sc.text([L / 2, -0.13], 'CONTRE-CORNICHE / TROTTOIR', { h: 8, color: '#555' });
    [0, 1.5, 3.0].forEach((x) => { sc.poly([[x - 0.03, 0], [x + 0.03, 0], [x + 0.03, H], [x - 0.03, H]], { closed: true, fill: '#c7d2e0', color: col, w: 1 }); sc.poly([[x - 0.08, 0], [x + 0.08, 0], [x + 0.08, 0.012], [x - 0.08, 0.012]], { closed: true, fill: col, color: col, w: 0.6 }); });
    sc.poly([[-0.05, H], [L + 0.05, H], [L + 0.05, H + 0.05], [-0.05, H + 0.05]], { closed: true, fill: '#c7d2e0', color: col, w: 1 });
    sc.line([0, 0.10], [L, 0.10], { color: col, w: 1.6 });
    for (let x = 0.11; x < L - 0.05; x += 0.11) if (Math.abs(x - 1.5) > 0.05) sc.line([x, 0.10], [x, H], { color: col, w: 0.7 });
    dim(sc, [0, H + 0.05], [1.5, H + 0.05], 'h', H + 0.2, '1.50', {}); dim(sc, [L, 0], [L, H + 0.05], 'v', L + 0.25, String((H + 0.05).toFixed(2)), {});
    sc.text([L / 2, H + 0.42], 'Garde-corps ' + (o.type || 'S8') + ' — barreaudage vertical e = 0,11 m, platines scellées (4 tiges M16)', { h: 8.5 });
    return sc;
  }
  /* ───────── Équipements du pont : remblai technique, étanchéité et chaussée, gargouille, voie ballastée ───────── */
  const SOIL = '#d9d1c3', BB = '#5f5f5f', ETA = '#1f3a5f';
  function remblaiScene(o, u) {
    const sc = new Scene(u), H = o.H || 6, e = o.eDT || 0.30, Ld = o.Ld || 5, t = 1.5;
    sc.poly([[-0.5, -0.4], [0, -0.4], [0, H], [-0.5, H]], { closed: true, fill: CONCRETE, w: 1.4, layer: 'KLE-Contour' }); sc.text([-0.25, H / 2], 'MUR DE FRONT / GARDE-GRÈVE', { h: 8, rot: 90, color: '#555' });
    sc.poly([[0, 0], [1.0, 0], [1.0 + t * (H - e - 0.1), H - e - 0.1], [0, H - e - 0.1]], { closed: true, fill: '#e6dfcf', w: 0.9 });
    sc.poly([[1.0, 0], [1.0 + t * (H - e - 0.1) + 1.5, 0], [1.0 + t * (H - e - 0.1) + 1.5, H - e - 0.1], [1.0 + t * (H - e - 0.1), H - e - 0.1]], { closed: true, fill: SOIL, w: 0.5 });
    sc.poly([[0, H - e], [Ld, H - e - 0.05 * Ld], [Ld, H - 0.05 * Ld], [0, H]], { closed: true, fill: CONCRETE, w: 1.2 }); sc.text([Ld / 2, H - e / 2 - 0.025 * Ld], 'DALLE DE TRANSITION', { h: 8, color: '#555' });
    sc.line([0.02, 0.05], [0.02, H - e - 0.12], { color: '#1a7f37', w: 1.1, dash: '6 3' }); sc.circle([0.25, 0.25], 0.075, { color: '#1f5fd1', w: 1 });
    sc.text([1.0 + t * (H - e) / 2 + 0.3, H * 0.45], 'Talus à 3/2', { h: 8, anchor: 'start' });
    sc.text([0.5, H * 0.35], 'REMBLAI TECHNIQUE', { h: 8, rot: 90, color: '#3d3526' });
    sc.text([1.0 + t * (H - e - 0.1) + 1.4, H * 0.2], 'Remblai courant', { h: 8, anchor: 'end', color: '#3d3526' });
    sc.text([0.35, 0.25], 'Drain PVC Ø150 sous géotextile', { h: 8, anchor: 'start', color: '#1f5fd1' });
    dim(sc, [0, 0], [1.0, 0], 'h', -0.6, '1.00', {}); dim(sc, [1.0, 0], [1.0 + t * (H - e - 0.1), 0], 'h', -0.6, (t * (H - e - 0.1)).toFixed(2), {}); dim(sc, [-0.5, 0], [-0.5, H], 'v', -1.1, H.toFixed(2), {});
    sc.text([(1 + t * H) / 2, -1.25], 'Matériaux sélectionnés D ≤ 80 mm, compactage q3', { h: 8 }); sc.text([(1 + t * H) / 2, -1.75], 'par couches de 0,30 m ; écran drainant le long du mur', { h: 8 });
    return sc;
  }
  function etanchScene(o, u) {
    const sc = new Scene(u), ep = o.e || 0.25, bb = o.rail ? 0.05 : (o.bb || 0.08), L = 2.4;
    sc.poly([[0, -ep], [L, -ep], [L, 0], [0, 0]], { closed: true, fill: CONCRETE, w: 1.4, layer: 'KLE-Contour' }); sc.text([L * 0.6, -ep / 2], 'HOURDIS / DALLE', { h: 8, color: '#555' });
    sc.poly([[0, 0], [0.30, 0], [0.30, 0.25], [0, 0.25]], { closed: true, fill: CONCRETE, w: 1.2 }); sc.text([0.15, 0.12], 'BORDURE', { h: 8, rot: 90, color: '#555' });
    sc.poly([[0.30, 0], [L, 0], [L, 0.006], [0.306, 0.006], [0.306, 0.12], [0.30, 0.12]], { closed: true, fill: ETA, color: ETA, w: 0.6 });
    sc.poly([[0.306, 0.006], [L, 0.006], [L, 0.006 + bb], [0.306, 0.006 + bb]], { closed: true, fill: '#8a8a8a', color: BB, w: 0.8 });
    const lab = (p, y, t, col) => { sc.line(p, [L + 0.15, y], { color: '#555', w: 0.5 }); sc.line([L + 0.15, y], [L + 0.25, y], { color: '#555', w: 0.5 }); sc.text([L + 0.28, y], t, { h: 8, anchor: 'start', color: col || '#14171f' }); };
    lab([L - 0.3, 0.006 + bb * 0.6], 0.30, (o.rail ? 'Protection béton ' : 'Roulement BB ') + Math.round(bb * 100) + ' cm');
    lab([L - 0.5, 0.003], 0.12, 'Étanchéité FPM 5 mm', ETA);
    lab([L - 0.7, -ep * 0.3], -0.10, 'Pente 2,5 %');
    dim(sc, [0, -ep], [0, 0], 'v', -0.12, ep.toFixed(2), {}); dim(sc, [1.2, 0.006], [1.2, 0.006 + bb], 'v', 1.12, bb.toFixed(2), {}); dim(sc, [0.30, 0.12], [0.30, 0], 'v', 0.55, '0.12', {});
    return sc;
  }
  function gargouilleScene(o, u) {
    const sc = new Scene(u), ep = o.e || 0.25, r = 0.055;
    sc.poly([[-0.8, -ep], [-r - 0.01, -ep], [-r - 0.01, 0], [-0.8, 0]], { closed: true, fill: CONCRETE, w: 1.4 }); sc.poly([[r + 0.01, -ep], [0.8, -ep], [0.8, 0], [r + 0.01, 0]], { closed: true, fill: CONCRETE, w: 1.4 });
    sc.poly([[-r, 0.02], [-r, -ep - 0.10], [-r + 0.006, -ep - 0.10], [-r + 0.006, 0.02]], { closed: true, fill: '#555', w: 0.5 }); sc.poly([[r - 0.006, 0.02], [r - 0.006, -ep - 0.10], [r, -ep - 0.10], [r, 0.02]], { closed: true, fill: '#555', w: 0.5 });
    sc.poly([[-0.16, 0.0], [0.16, 0.0], [0.16, 0.012], [-0.16, 0.012]], { closed: true, fill: '#555', w: 0.5 }); 
    for (let x = -0.05; x <= 0.05 + 1e-6; x += 0.025) sc.line([x, 0.012], [x, 0.07], { color: '#333', w: 0.6 }); 
    sc.line([-0.8, 0.012], [0.8, 0.012], { color: ETA, w: 1.2 }); sc.poly([[-0.8, 0.012], [-0.17, 0.012], [-0.17, 0.09], [-0.8, 0.09]], { closed: true, fill: '#8a8a8a', w: 0.6 }); sc.poly([[0.17, 0.012], [0.8, 0.012], [0.8, 0.09], [0.17, 0.09]], { closed: true, fill: '#8a8a8a', w: 0.6 });
    const lg = (p, y, t) => { sc.line(p, [0.95, y], { color: '#555', w: 0.5 }); sc.text([0.98, y], t, { h: 8, anchor: 'start' }); };
    lg([0.03, 0.06], 0.22, 'Crapaudine'); lg([0.14, 0.006], 0.10, 'Platine'); lg([r, -ep - 0.05], -ep - 0.12, 'Tube Ø100');
    dim(sc, [-r, -ep - 0.10], [r, -ep - 0.10], 'h', -ep - 0.2, '0.11', {}); dim(sc, [0.8, -ep], [0.8, 0], 'v', 0.9, ep.toFixed(2), {}); dim(sc, [-0.3, -ep], [-0.3, -ep - 0.10], 'v', -0.4, '0.10', {});
    return sc;
  }
  function voieBallastScene(o, u) {
    const sc = new Scene(u), ep = o.e || 0.30, B = o.B || 4.5, hb = 0.35, hm = 0.65;
    sc.poly([[0, -ep], [B, -ep], [B, 0], [0, 0]], { closed: true, fill: CONCRETE, w: 1.4 });
    sc.poly([[0, 0], [0.25, 0], [0.25, hm], [0, hm]], { closed: true, fill: CONCRETE, w: 1.2 }); sc.text([0.125, hm / 2], 'MURET GARDE-BALLAST', { h: 8, rot: 90, color: '#555' });
    sc.poly([[0.25, 0], [B, 0], [B, 0.06], [0.25, 0.06]], { closed: true, fill: '#cfcfcf', w: 0.6 }); sc.text([B + 0.05, 0.03], 'Étanchéité + protection béton 5 cm', { h: 8, anchor: 'start' });
    const xt = B * 0.62, top = 0.06 + hb + 0.22; sc.poly([[0.25, 0.06], [B, 0.06], [B, top - 0.05], [xt + 1.6, top - 0.05], [xt + 1.3, top], [0.25, top]], { closed: true, fill: '#b8b4aa', w: 0.7 });
    for (let x = 0.4; x < B - 0.1; x += 0.22) for (let y = 0.12; y < top - 0.06; y += 0.12) sc.circle([x + ((y * 10) % 2) * 0.08, y], 0.03, { color: '#7a7466', w: 0.4 });
    sc.poly([[xt - 1.3, top - 0.22], [xt + 1.3, top - 0.22], [xt + 1.3, top], [xt - 1.3, top]], { closed: true, fill: CONCRETE, w: 1 }); sc.text([xt, top - 0.11], 'TRAVERSE BÉTON', { h: 8, color: '#555' });
    [xt - 0.75, xt + 0.75].forEach((x) => sc.poly([[x - 0.07, top], [x + 0.07, top], [x + 0.02, top + 0.04], [x + 0.02, top + 0.13], [x + 0.035, top + 0.17], [x - 0.035, top + 0.17], [x - 0.02, top + 0.13], [x - 0.02, top + 0.04]], { closed: true, fill: '#333', w: 0.5 }));
    sc.poly([[B - 0.9, 0.06], [B - 0.2, 0.06], [B - 0.2, 0.36], [B - 0.9, 0.36]], { closed: true, fill: 'none', color: '#333', w: 0.8 }); sc.text([B - 0.55, 0.21], 'CANIVEAU À CÂBLES', { h: 8, color: '#333' });
    dim(sc, [xt - 1.3, 0.06], [xt - 1.3, top - 0.22], 'v', xt - 1.45, (top - 0.28).toFixed(2), {}); dim(sc, [0, hm], [0, 0], 'v', -0.15, hm.toFixed(2), {}); dim(sc, [xt - 0.75, top + 0.22], [xt + 0.75, top + 0.22], 'h', top + 0.3, '1.50', {});
    sc.text([B / 2, -ep - 0.25], 'Épaisseur de ballast sous traverse ≥ 0,35 m ; profil du ballast selon le référentiel de l’exploitant', { h: 8 });
    return sc;
  }

  /* ───────── Dalots : plan de détails (joint entre éléments, barbacane, protection aval) et plan coté ───────── */
  function detJointScene(o, u) {
    const sc = new Scene(u), e = o.e || 0.25, j = 0.02;
    sc.poly([[-0.8, 0], [0, 0], [0, e], [-0.8, e]], { closed: true, fill: CONCRETE, w: 1.2 }); sc.poly([[j, 0], [0.8 + j, 0], [0.8 + j, e], [j, e]], { closed: true, fill: CONCRETE, w: 1.2 });
    sc.poly([[0, 0.03], [j, 0.03], [j, e - 0.03], [0, e - 0.03]], { closed: true, fill: '#f2f2f2', w: 0.5 });
    const ym = e / 2; sc.poly([[-0.12, ym], [-0.06, ym + 0.015], [0, ym], [j, ym], [j + 0.06, ym + 0.015], [j + 0.12, ym]], { color: '#1f5fd1', w: 2.2 });
    sc.poly([[0, e - 0.03], [j, e - 0.03], [j, e], [0, e]], { closed: true, fill: '#333', w: 0.4 });
    sc.text([-0.45, e + 0.10], 'Joint de dilatation entre éléments (2 cm)', { h: 9, anchor: 'start' });
    sc.line([j / 2, ym], [0.35, -0.12], { color: DIM, w: 0.6 }); sc.text([0.37, -0.14], 'Waterstop PVC (largeur 240 mm)', { h: 8, anchor: 'start' });
    sc.line([j / 2, e - 0.015], [0.35, e + 0.06], { color: DIM, w: 0.6 }); sc.text([0.37, e + 0.06], 'Mastic élastomère sur fond de joint', { h: 8, anchor: 'start' });
    sc.line([j / 2, 0.08], [-0.35, -0.12], { color: DIM, w: 0.6 }); sc.text([-0.37, -0.14], 'Polystyrène expansé 2 cm', { h: 8, anchor: 'end' });
    return sc;
  }
  function detBarbacaneScene(o, u) {
    const sc = new Scene(u), e = o.e || 0.25, H = 1.2;
    sc.poly([[0, 0], [e, 0], [e, H], [0, H]], { closed: true, fill: CONCRETE, w: 1.2 });
    sc.poly([[e, 0], [e + 0.8, 0], [e + 0.8, H], [e, H]], { closed: true, fill: '#e3ddd3', w: 0.6, color: '#7a7268' }); sc.text([e + 0.45, H - 0.15], 'REMBLAI', { h: 8, color: '#555' });
    sc.poly([[e, 0.25], [e + 0.35, 0.25], [e + 0.35, 0.75], [e, 0.75]], { closed: true, fill: '#d9d4c4', w: 0.6, dash: '3 2' }); sc.text([e + 0.38, 0.5], 'Filtre (gravier 15/25) + géotextile', { h: 8, anchor: 'start' });
    sc.poly([[-0.05, 0.48], [e, 0.50], [e, 0.60], [-0.05, 0.58]], { closed: true, fill: '#9fb6d6', w: 0.6 }); sc.text([-0.08, 0.53], 'Barbacane PVC Ø 100, pente 2 %, maille 2 × 2 m', { h: 8, anchor: 'end' });
    return sc;
  }
  function detProtectionScene(o, u) {
    const sc = new Scene(u), er = o.er || 0.25, hp = o.hp || 0.8, Lp = o.Lp || 3;
    sc.poly([[-1.5, 0], [0, 0], [0, -hp], [0.30, -hp], [0.30, er], [-1.5, er]], { closed: true, fill: CONCRETE, w: 1.2 }); sc.text([-0.75, er / 2], 'RADIER DE TÊTE', { h: 8, color: '#555' });
    sc.text([0.15, -hp / 2], 'PARAFOUILLE', { h: 7, rot: 90, color: '#555' });
    const P = []; for (let x = 0.30; x <= 0.30 + Lp + 1e-6; x += 0.25) P.push([x, er - 0.02 * (x - 0.30)]);
    sc.poly([[0.30, er], [0.30 + Lp, er - 0.02 * Lp], [0.30 + Lp, er - 0.02 * Lp - 0.5], [0.30, er - 0.5]], { closed: true, fill: '#c9c2b0', w: 0.8 });
    for (let x = 0.42; x < 0.30 + Lp; x += 0.28) sc.circle([x, er - 0.25 - 0.02 * (x - 0.30)], 0.11, { color: '#6b6250', w: 0.6 });
    sc.line([0.30, er - 0.52], [0.30 + Lp, er - 0.52 - 0.02 * Lp], { color: '#1a7f37', w: 1.2, dash: '6 3' });
    sc.text([0.30 + Lp / 2, er + 0.22], 'Enrochements 50/150 kg, ép. 0,50 m, sur géotextile anti-contaminant', { h: 8.5 });
    dim(sc, [0.30, er + 0.05], [0.30 + Lp, er + 0.05], 'h', er + 0.12, Lp.toFixed(2), {});
    return sc;
  }
  /* plan coté : vue en plan du cadre et des têtes, points d'implantation repérés (coordonnées locales) */
  /* Plan de câblage VIPP — DEMI-ÉLÉVATION (hauteurs dilatées ×k) : tracé des câbles, ordonnées aux sections L/10 */
  function cabScene(g, u) {
    const sc = new Scene(u), C_ = g.cab, L2 = g.L / 2, k = g.k || 5, h = g.hb * k, AX = '#d000d0';
    sc.poly([[0, 0], [L2, 0], [L2, h], [0, h]], { closed: true, fill: CONCRETE, w: 1.2, layer: 'KLE-Contour' });
    sc.line([L2, -1.2], [L2, h + 1.2], { color: AX, w: 0.8, dash: '14 3 2 3', layer: 'KLE-Axe' }); sc.text([L2, h + 1.6], 'Axe de symétrie', { h: 8.5, color: AX });
    (g.xs || []).forEach((x, j) => { sc.line([x, -0.25], [x, h + 0.25], { color: DIM, w: 0.4, dash: '4 3' }); sc.text([x, -0.9], 'S' + j, { h: 8.5, color: '#000' }); sc.text([x, -1.6], 'x = ' + F.fmtCote(x), { h: 9, color: '#c00000' }); });
    const col = ['#1f5fd1', '#0a7d3b', '#a0399e', '#c0392b', '#2b7bb9', '#6d4c41', '#00838f', '#5e35b1'];
    for (let i = 0; i < C_.n; i++) { const pts = []; for (let q = 0; q <= 40; q++) { const x = L2 * q / 40, t = 1 - x / L2; pts.push([x, (C_.yM[i] + (C_.yA[i] - C_.yM[i]) * t * t) * k]); }
      sc.poly(pts, { color: col[i % col.length], w: 1.1, layer: 'KLE-Cables' }); sc.text([-0.3, C_.yA[i] * k], 'C' + (i + 1), { h: 9, anchor: 'end', color: col[i % col.length] }); }
    dim(sc, [L2, 0], [L2, h], 'v', L2 + 0.8, F.fmtCote(g.hb), {});
    sc.text([L2 * 0.5, h + 1.6], 'Hauteurs dilatées ×' + k + ' — ordonnées mesurées depuis la fibre inférieure de la poutre', { h: 9, color: '#555' });
    return sc;
  }
  /* Plan de piquetage d'un pont : axe du tracé, axes des appuis (biais), pieux numérotés ; coordonnées X (est), Y (nord) en m, origine retranchée (g.X0, g.Y0). */
  function piqScene(g, u) {
    const sc = new Scene(u), o = (P) => [P[0] - g.ox, P[1] - g.oy], AX = '#d000d0';
    if (g.axe && g.axe.length > 1) sc.poly(g.axe.map(o), { w: 0.9, color: AX, dash: '18 4 3 4', layer: 'KLE-Axe' });
    (g.sup || []).forEach((q) => {
      sc.line(o(q.a1), o(q.a2), { color: AX, w: 0.8, dash: '14 3 2 3', layer: 'KLE-Axe' });
      sc.circle(o(q.P), 0.25, { color: '#000', fill: '#000', w: 0.6 });
      const tp = o(q.a2); sc.text([tp[0], tp[1] + 1.2], q.id, { h: 11, color: '#000' });
      sc.text([o(q.P)[0] + 0.6, o(q.P)[1] - 0.9], q.nP, { h: g.det ? 11 : 8, color: '#e00000', anchor: 'start' });
      (q.pieux || []).forEach((k) => { sc.circle(o(k.P), (k.D || 1) / 2, { color: '#2b2b2b', w: 0.7 }); sc.line([o(k.P)[0] - 0.25, o(k.P)[1]], [o(k.P)[0] + 0.25, o(k.P)[1]], { color: '#2b2b2b', w: 0.5 }); sc.line([o(k.P)[0], o(k.P)[1] - 0.25], [o(k.P)[0], o(k.P)[1] + 0.25], { color: '#2b2b2b', w: 0.5 }); sc.text([o(k.P)[0] + (k.D || 1) * 0.45, o(k.P)[1] + (k.D || 1) * 0.45], k.n, { h: g.det ? 11 : 8, color: '#e00000', anchor: 'start' }); });
      if (g.det && q.pieux && q.pieux.length) {   // cotes d'implantation des pieux (axe de l'ouvrage horizontal)
        const U = [...new Set(q.pieux.map((k) => Math.round(o(k.P)[0] * 1000) / 1000))].sort((a, b) => a - b), V = [...new Set(q.pieux.map((k) => Math.round(o(k.P)[1] * 1000) / 1000))].sort((a, b) => a - b), P0 = o(q.P);
        const yd = Math.min(...V) - (q.pieux[0].D || 1) - 1, xd = Math.max(...U) + (q.pieux[0].D || 1) + 1;
        [P0[0]].concat(U).sort((a, b) => a - b).reduce((a, b) => { if (b - a > 0.05) dim(sc, [a, yd], [b, yd], 'h', yd - 0.6, (b - a).toFixed(2), {}); return b; });
        [P0[1]].concat(V).sort((a, b) => a - b).reduce((a, b) => { if (b - a > 0.05) dim(sc, [xd, a], [xd, b], 'v', xd + 0.6, (b - a).toFixed(2), {}); return b; });
      }
    });
    if (g.nord) { const [x, y] = o(g.nord), L = g.Ln || 6; sc.line([x, y - L / 2], [x, y + L / 2], { color: '#000', w: 1 }); sc.poly([[x, y + L / 2 + 1.5], [x - 0.7, y + L / 2 - 0.3], [x + 0.7, y + L / 2 - 0.3]], { closed: true, fill: '#000', color: '#000', w: 0.5 }); sc.text([x, y + L / 2 + 3], 'N', { h: 11, color: '#000' }); }
    return sc;
  }
  function planCoteScene(g, u) {
    const sc = new Scene(u), { W, L } = g, pts = g.pts || [];
    sc.poly([[0, 0], [L, 0], [L, W], [0, W]], { closed: true, fill: CONCRETE, w: 1.4 });
    (g.tetes || []).forEach((P) => sc.poly(P, { closed: true, fill: '#e9e4d6', w: 1.0 }));
    sc.line([-g.La - 1, W / 2], [L + g.La + 1, W / 2], { color: '#d000d0', w: 0.7, dash: '14 3 2 3', layer: 'KLE-Axe' });
    sc.text([L + g.La + 1.2, W / 2], 'Sens de l’écoulement →', { h: 9, anchor: 'start', color: '#1f5fd1' });
    pts.forEach((q) => { sc.circle([q.x, q.y], 0.12, { color: '#e8590c', w: 1 }); sc.text([q.x + 0.2, q.y + 0.2], q.id, { h: 10, anchor: 'start', color: '#c00000' }); });
    dim(sc, [0, W], [L, W], 'h', W + 0.8, L.toFixed(2), {}); dim(sc, [L, 0], [L, W], 'v', L + 0.8, W.toFixed(2), {});
    return sc;
  }
  function dalleLongiScene(g, bars, params, u) {
    const sc = new Scene(u), L = g.L, h = g.h, sups = g.sups || [];
    sc.poly([[0, 0], [L, 0], [L, h], [0, h]], { closed: true, fill: CONCRETE, w: 1.4, layer: 'KLE-Contour' });
    if (g.lc > 0) sc.line([0, h - g.er], [L, h - g.er], { color: DIM, w: 0.7, dash: '6 4', layer: 'KLE-Contour' });
    sups.forEach((sp) => {
      sc.line([sp.z, -1.0], [sp.z, h + 0.6], { color: '#d000d0', w: 0.7, dash: '14 3 2 3', layer: 'KLE-Axe' });
      sc.poly([[sp.z - 0.30, 0], [sp.z + 0.30, 0], [sp.z + 0.30, -0.10], [sp.z - 0.30, -0.10]], { closed: true, fill: '#c8c8c8', w: 0.7 });
      sc.circle([sp.z, -1.0 - 10 * u], 10 * u, { color: '#e8590c', w: 1 }); sc.text([sp.z, -1.0 - 10 * u], sp.id, { h: 9.5, color: '#e8590c' });
    });
    let k = 0;
    bars.forEach((bar) => {
      if (!bar.zon || !(bar.nappe === 'sup' || bar.nappe === 'inf')) return;
      const col = barColor(bar), w = bar.d >= 25 ? 2.2 : 1.6, dy = (bar.chap || bar.ren) ? (bar.nappe === 'sup' ? -1 : 1) * 2.2 * F.encM(bar.d) : 0;
      bar.zon.forEach(([za, zb], j) => {
        const sub = [[za, za + bar.segs[0].l]], pcs = piecesOf(bar, params);
        pcs.forEach(([a, b], q) => { const y = bar.y + dy + (pcs.length > 1 ? (q % 2 ? 1 : -1) * 0.6 * F.encM(bar.d) : 0); sc.line([za + a, y], [za + Math.min(b, zb - za), y], { color: col, w, cap: 'butt', layer: 'ACIERS', barId: bar.id, minPx: 1.4 }); });
        void sub;
        if (j === 0) {
          const zt = za + (zb - za) * (0.18 + 0.12 * (k % 4)), y = bar.y + dy, to = [zt + 0.8, bar.nappe === 'sup' ? h + 0.55 + 0.32 * (k % 3) : -0.55 - 0.32 * (k % 3)];
          dalleTag(sc, [zt, y], to, bar, nbLab(bar), u); k++;
        }
        if (bar.chap || bar.ren) [za, zb].forEach((zz) => sc.text([zz, bar.nappe === 'sup' ? h + 0.12 : -0.12], 'X=' + F.fmtCote(zz), { h: 8, rot: 90, anchor: bar.nappe === 'sup' ? 'start' : 'end', color: '#c00000' }));
      });
    });
    const U = bars.find((b) => b.about);
    if (U) {
      const c = 0.04, m = F.encM(U.d), lb = U.about, col = barColor(U);
      [[c + m / 2, 1], [L - c - m / 2, -1]].forEach(([z, sg], j) => {
        sc.poly([[z + sg * lb, h - c - m / 2 - 0.05], [z, h - c - m / 2 - 0.05], [z, c + m / 2 + 0.05], [z + sg * lb, c + m / 2 + 0.05]], { color: col, w: 1.6, layer: 'ACIERS', barId: U.id });
        if (!j) dalleTag(sc, [z, h / 2], [z - 1.2, h / 2], U, nbLab(U), u);
      });
    }
    return sc;
  }
  function dallePlanScene(g, bars, nappe, params, u) {
    const sc = new Scene(u), L = g.L, W = g.W, ym = W / 2, sups = g.sups || [];
    sc.poly([[0, 0], [L, 0], [L, W], [0, W]], { closed: true, fill: CONCRETE, w: 1.4, layer: 'KLE-Contour' });
    const edges = nappe === 'inf' ? [g.lc, g.lc + g.dn, W - g.lc - g.dn, W - g.lc] : [g.lc, W - g.lc];
    if (g.lc > 0) edges.forEach((y) => sc.line([0, y], [L, y], { color: DIM, w: 0.6, dash: '6 4', layer: 'KLE-Contour' }));
    sc.line([-0.8, ym], [L + 0.8, ym], { color: '#d000d0', w: 0.7, dash: '14 3 2 3', layer: 'KLE-Axe' });
    sups.forEach((sp) => {
      sc.line([sp.z, -0.8], [sp.z, W + 0.8], { color: '#d000d0', w: 0.7, dash: '14 3 2 3', layer: 'KLE-Axe' });
      sc.circle([sp.z, W + 0.8 + 10 * u], 10 * u, { color: '#e8590c', w: 1 }); sc.text([sp.z, W + 0.8 + 10 * u], sp.id, { h: 9.5, color: '#e8590c' });
    });
    // moitié haute : aciers longitudinaux de la nappe ; moitié basse : aciers transversaux
    let k = 0;
    bars.forEach((bar) => {
      if (!(bar.nappe === nappe || (nappe === 'inf' && bar.nappe === 'enc')) || bar.trans || !bar.zon) return;
      const col = barColor(bar), ys = dotPositions(bar).flat().map((q) => q[0]).filter((y) => y >= ym - 1e-6);
      bar.zon.forEach(([za, zb], j) => {
        ys.forEach((y) => sc.line([za, y], [zb, y], { color: col, w: bar.d >= 25 ? 1.3 : 1.0, cap: 'butt', layer: 'ACIERS', barId: bar.id, minPx: 0.8 }));
        if (j === 0 && ys.length) { const z = za + (zb - za) * (0.25 + 0.15 * (k % 4)), y = ys[Math.floor(ys.length / 2)]; dalleTag(sc, [z, y], [z + 1.0, W + 0.35 + 0.35 * (k % 2)], bar, nbLab(bar), u); k++; }
      });
    });
    bars.forEach((bar) => {
      if (bar.nappe !== nappe || !bar.trans) return;
      const col = barColor(bar), c = 0.04, n = F.barCount(bar);
      for (let i = 0; i < n; i++) { const z = c + bar.esp * i; if (z > L - c) break; sc.line([z, c], [z, ym], { color: col, w: 0.6, cap: 'butt', layer: 'ACIERS', barId: bar.id, minPx: 0.6 }); }
      const z = L * 0.38; dalleTag(sc, [z, ym * 0.45], [z + 1.0, -0.45], bar, nbLab(bar), u);
    });
    return sc;
  }

  /* ───────── Coupe longitudinale A-A de la semelle (mur) ─────────
     Plan vertical parallèle au mur, à l'abscisse g.xCut. Axe horizontal z le long du plot (0 → L),
     dessiné compact : les deux extrémités sur Ls ≈ 1,5 m, ligne de coupure au milieu. */
  function longiScene(struct, g, bars, params, u) {
    if (struct !== 'murT' && struct !== 'dalot') return null;
    const sc = new Scene(u), L = g.L, bp = struct === 'murT' ? (g.bp || 0) : 0;
    // tranches de béton coupées : semelle du mur, ou radier + traverse du dalot (coupe dans l'axe de la cellule)
    const slabs = struct === 'murT' ? [[0, g.hCut]] : g.sems ? [[g.Hext - g.et, g.Hext]] : [[0, g.er], [g.Hext - g.et, g.Hext]];
    const hc = slabs[slabs.length - 1][1];
    const Ls = Math.min(1.5, L / 2), brk = L > 2 * Ls + 0.05, gap = brk ? 0.3 : 0;
    const wins = brk ? [[0, Ls], [L - Ls, L]] : [[0, L]];
    const Z = (z) => (brk && z > Ls + 1e-9 ? z - (L - 2 * Ls) + gap : z);
    const inWin = (z) => wins.some(([a, b]) => z >= a - 1e-9 && z <= b + 1e-9);
    const P = (q) => [Z(q[0]), q[1]];
    // béton (deux tronçons), coupure, propreté
    wins.forEach(([a, b]) => {
      slabs.forEach(([y0, y1]) => {
        sc.poly([[Z(a), y0], [Z(b), y0], [Z(b), y1], [Z(a), y1]], { closed: true, fill: CONCRETE, stroke: false, w: 0 });
        sc.line([Z(a), y0], [Z(b), y0], { w: 1.1 }); sc.line([Z(a), y1], [Z(b), y1], { w: 1.1 });
      });
      if (bp > 0) { sc.poly([[Z(a), -bp], [Z(b), -bp]], { w: 0.8 }); hatchRect(sc, Z(a), -bp, Z(b), 0, Math.max(0.04, 9 * u)); }
    });
    slabs.forEach(([y0, y1]) => { sc.line([Z(0), y0], [Z(0), y1], { w: 1.1 }); sc.line([Z(L), y0], [Z(L), y1], { w: 1.1 }); });
    if (struct === 'dalot' && !g.sems) wins.forEach(([a, b]) => sc.poly([[Z(a), g.er], [Z(b), g.er], [Z(b), g.Hext - g.et], [Z(a), g.Hext - g.et]], { closed: true, stroke: false, w: 0, fill: 'none' }));
    if (brk) [Ls, Ls + gap].forEach((zd) => {
      const y0 = slabs[0][0] - bp - 0.06, y1 = hc + 0.06, k = 0.04;
      sc.poly([[zd, y0], [zd, (y0 + y1) / 2 - k], [zd + k * 0.8, (y0 + y1) / 2 - k / 3], [zd - k * 0.8, (y0 + y1) / 2 + k / 3], [zd, (y0 + y1) / 2 + k], [zd, y1]], { w: 0.8, color: DIM, layer: 'KLE-Cotation' });
    });
    // découpe d'une polyligne (en z réel) suivant les fenêtres visibles
    const clip = (pts) => {
      const pieces = [];
      wins.forEach(([a, b]) => {
        let cur = [];
        for (let i = 0; i < pts.length; i++) {
          const q = pts[i], inside = q[0] >= a - 1e-9 && q[0] <= b + 1e-9;
          if (i > 0) {
            const o = pts[i - 1];
            [a, b].forEach((zb) => {
              if ((o[0] - zb) * (q[0] - zb) < -1e-12) { const t = (zb - o[0]) / (q[0] - o[0]), m = [zb, o[1] + (q[1] - o[1]) * t]; cur.push(m); if (!inside) { pieces.push(cur); cur = []; } }
            });
          }
          if (inside) cur.push(q.slice());
        }
        if (cur.length > 1) pieces.push(cur);
      });
      return pieces.filter((pc) => pc.length > 1);
    };
    const tags = [], rows = [], obst = [], placed = [];
    bars.forEach((bar, i) => {
      const lg = bar.longi; if (!lg) return;
      const col = barColor(bar), mains = [], extra = [];
      (lg.items || []).forEach((it) => {
        const pcs = clip(it.pts);
        pcs.forEach((pc, k) => {
          const bp2 = barPath({ d: bar.d, hooks: [0, 0], segs: [{ l: 0, a: 0 }], sides: [1, -1] }, { pts: pc.map(P) }, params);
          sc.bar(bp2.path, F.encM(bar.d), { color: col, aci: aciOf(bar.d), barId: bar.id, minPx: bar.maintien ? 1.8 : 1.5 });
          obstOf(bp2.path, F.encM(bar.d), bar.id).forEach((o) => obst.push(o));
          if (k === 0) mains.push(bp2.main); else for (let j = 0; j < bp2.main.length - 1; j++) extra.push([bp2.main[j], bp2.main[j + 1]]);
        });
      });
      if (mains.length) tagsOf(Object.assign({}, bar, { place: { tag: lg.tag || { seg: 0, t: 0.5 } } }), mains, params).forEach((t) => { t.extra = extra; tags.push(t); });
    });
    bars.forEach((bar) => {
      const lg = bar.longi; if (!lg) return;
      const n = F.barCount(bar), r0 = F.encM(bar.d) / 2, r = Math.max(r0, 0.9 * u);
      const put = (pts0) => pts0.map((q) => { const c = settleDot(q, r0, obst, placed.filter((o) => o.id !== bar.id)); placed.push({ id: bar.id, c, r: r0 }); sc.circle(c, r0, dotOpt(bar)); return c; });
      (lg.dotsZ || []).forEach((ln) => {
        const zs = []; for (let j = 0; j < n; j++) zs.push(n === 1 ? (ln.z0 + ln.z1) / 2 : ln.z0 + (ln.z1 - ln.z0) * j / (n - 1));
        rows.push({ id: bar.id, pts: put(zs.filter(inWin).map((z) => P([z, ln.y]))), r, dir: [1, 0] });
      });
      (lg.dotsY || []).forEach((ln) => {
        const pts = []; for (let j = 0; j < n; j++) pts.push(P([ln.z, n === 1 ? (ln.y0 + ln.y1) / 2 : ln.y0 + (ln.y1 - ln.y0) * j / (n - 1)]));
        rows.push({ id: bar.id, pts: put(pts), r, dir: [0, 1] });
      });
    });
    const polys = []; wins.forEach(([a, b]) => slabs.forEach(([y0, y1]) => polys.push([[Z(a), y0], [Z(b), y0], [Z(b), y1], [Z(a), y1]])));
    // repères déjà définis sur la coupe transversale : ici ce sont des faux repères (rouge)
    const used = new Set(bars.filter((b) => b.place && ((b.place.items && b.place.tag) || b.place.dots)).map((b) => b.id));
    rowMarkers(sc, rows, polys, used);
    placeReperesLocal(sc, tags, polys, obst, used);
    const bb = bounds(sc);
    // cotes (épaisseur à la coupe, L du plot) et titre, à l'extérieur du repérage
    // plans KLE (ADFER) : pas de cotes sur les coupes ferraillées
    sc.text([(Z(0) + Z(L)) / 2, bb[1] - 12 * u], struct === 'murT' ? 'Coupe A-A — x = ' + F.fmtCote(g.xCut) + ' m depuis l’arête du patin' : (g.sems ? 'Coupe A-A — dans l’axe de la cellule (traverse)' : 'Coupe A-A — dans l’axe de la cellule (radier et traverse)'), { h: 10, color: DIM, italic: true });
    return sc;
  }

  return { COLORS, ACI_WEB, barColor, rayHit, Scene, bounds, longiScene, planFerrScene, ferr3DSVG, toSVG, fitScale, fitRender, filletPath, samplePath, pathLength, arcPts, coffrageScene, secondScene, ferraillageScene, croquisGeom, croquisSVG, nomenKLE, dalleLongiScene, dallePlanScene, dalleEpureScene, poutreElevScene, poutreAboutScene, poutreLitsScene, entretoiseElevScene, mrElevScene, mrEpinglesScene, memberElevScene, semPlanScene, dalleAboutScene, chevPlanScene, bossCoupeScene, sceneMerge, assembleElev, appScene, jointScene, gcScene, detJointScene, detBarbacaneScene, detProtectionScene, planCoteScene, piqScene, cabScene, appui3DSVG, remblaiScene, etanchScene, gargouilleScene, voieBallastScene, barPath, dotPositions, outline };
});
