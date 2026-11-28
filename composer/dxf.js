/* BridgeAI Studios — Bridge Composer : export DXF du plan de coffrage d'ensemble.
 *
 * DXF ASCII R12 (AC1009), unité le mètre, dessin en vraie grandeur dans l'espace objet :
 *   - élévation longitudinale (hauteur de texte calée sur son échelle) ;
 *   - coupe transversale du tablier et coupe sur la pile la plus haute, sous l'élévation ;
 *   - cartouche et notes.
 * Calques : 1-COUPE, 1-PREFA, 1-CHARPENTE, 1-VU, 1-AXES, 1-TN, 1-REMBLAI, 1-PIEUX, 1-APPUIS,
 * 1-EQUIPEMENTS, 1-COTATION, 1-TEXTE, 1-TITRE, 1-CARTOUCHE. Cotes éclatées (lignes + texte).
 * Les caractères accentués sont écrits en \U+XXXX.
 */
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const C = isNode ? Object.assign({}, require('./calc.js'), require('./draw.js')) : root.COMP;
  const api = factory(C);
  if (isNode) module.exports = api;
  else root.COMP = Object.assign(root.COMP || {}, api);
})(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';

  const LAYERS = [
    ['1-COUPE', 7], ['1-PREFA', 8], ['1-CHARPENTE', 5], ['1-VU', 8, 'TIRETS'], ['1-AXES', 6, 'AXES'], ['1-TN', 3],
    ['1-REMBLAI', 42], ['1-PIEUX', 7, 'TIRETS'], ['1-APPUIS', 6], ['1-EQUIPEMENTS', 30], ['1-COTATION', 1],
    ['1-TEXTE', 7], ['1-TITRE', 7], ['1-CARTOUCHE', 7], ['1-CORNICHES', 8], ['1-REVETEMENT', 9], ['1-RETENUE', 5],
    ['1-HYDRAULIQUE', 5], ['1-GEOTECHNIQUE', 30], ['1-GUITARE', 7],
  ];
  const LAY = {
    beton: '1-COUPE', prefa: '1-PREFA', acier: '1-CHARPENTE', acierL: '1-CHARPENTE', vu: '1-VU', axe: '1-AXES', tn: '1-TN',
    remblai: '1-REMBLAI', pieu: '1-PIEUX', app: '1-APPUIS', equip: '1-EQUIPEMENTS', trottoir: '1-EQUIPEMENTS',
    ballast: '1-EQUIPEMENTS', texte: '1-TEXTE', titre: '1-TITRE', note: '1-TEXTE', lead: '1-TEXTE',
    vuB: '1-VU', vuL: '1-VU', vuT: '1-VU', col: '1-COUPE', pred: '1-PREFA', perre: '1-REMBLAI', prop: '1-COUPE',
    corn: '1-CORNICHES', cornE: '1-CORNICHES', gcF: '1-RETENUE', rev: '1-REVETEMENT', etan: '1-REVETEMENT', four: '1-EQUIPEMENTS', gc: '1-RETENUE', gcR: '1-RETENUE',
    eau: '1-HYDRAULIQUE', eauF: '1-HYDRAULIQUE', eauP: '1-HYDRAULIQUE', routeP: '1-EQUIPEMENTS', ballastP: '1-EQUIPEMENTS', aff: '1-HYDRAULIQUE', sond: '1-GEOTECHNIQUE', pieuP: '1-FONDATIONS', guit: '1-GUITARE', guitF: '1-GUITARE',
  };

  function enc(s) {
    let o = '';
    for (const ch of String(s)) {
      const c = ch.codePointAt(0);
      o += c < 128 ? ch : '\\U+' + c.toString(16).toUpperCase().padStart(4, '0');
    }
    return o;
  }
  const num = (v) => (Math.abs(v) < 1e-9 ? 0 : v).toFixed(4);

  function Writer() { this.o = []; this.ext = [Infinity, Infinity, -Infinity, -Infinity]; }
  Writer.prototype.p = function () { for (let i = 0; i < arguments.length; i += 2) this.o.push(String(arguments[i]), String(arguments[i + 1])); };
  Writer.prototype.grow = function (x, y) { const e = this.ext; e[0] = Math.min(e[0], x); e[1] = Math.min(e[1], y); e[2] = Math.max(e[2], x); e[3] = Math.max(e[3], y); };
  Writer.prototype.line = function (a, b, layer) {
    this.p(0, 'LINE', 8, layer, 10, num(a[0]), 20, num(a[1]), 30, 0, 11, num(b[0]), 21, num(b[1]), 31, 0);
    this.grow(a[0], a[1]); this.grow(b[0], b[1]);
  };
  Writer.prototype.poly = function (pts, layer, closed) {
    if (pts.length === 2 && !closed) return this.line(pts[0], pts[1], layer);
    this.p(0, 'POLYLINE', 8, layer, 66, 1, 10, 0, 20, 0, 30, 0, 70, closed ? 1 : 0);
    pts.forEach((q) => { this.p(0, 'VERTEX', 8, layer, 10, num(q[0]), 20, num(q[1]), 30, 0); this.grow(q[0], q[1]); });
    this.p(0, 'SEQEND', 8, layer);
  };
  /* hj : 0 gauche, 1 centre, 2 droite ; vj : 0 ligne de base, 2 milieu */
  Writer.prototype.text = function (p, h, s, layer, hj, vj, rot) {
    this.p(0, 'TEXT', 8, layer, 10, num(p[0]), 20, num(p[1]), 30, 0, 40, num(h), 1, enc(s));
    if (rot) this.p(50, num(rot));
    this.p(7, 'STANDARD');
    if (hj || vj) this.p(72, hj || 0, 11, num(p[0]), 21, num(p[1]), 31, 0);
    if (vj) this.p(73, vj);
    this.grow(p[0], p[1]);
  };

  /* Écrit une scène décalée de (dx, dy) ; textes et cotes à l'échelle de la scène */
  function writeScene(Wr, sc, dx, dy) {
    const k = sc.ech / 1000, T = (q) => [q[0] + dx, q[1] + dy];
    sc.P.forEach((p) => {
      if (p.k === 'poly') {
        if (p.lay === 'sol') return;
        Wr.poly(p.pts.map(T), LAY[p.lay] || '1-VU', p.closed && p.pts.length > 2);
      } else if (p.k === 'text') {
        const hj = p.anchor === 'middle' ? 1 : p.anchor === 'end' ? 2 : 0;
        Wr.text(T([p.p[0], p.p[1] + p.dy * k]), p.ht * k, p.s, LAY[p.lay] || '1-TEXTE', hj, 0);
      } else if (p.k === 'title') {
        Wr.text(T(p.p), 3.5 * k, p.s, '1-TITRE', 1, 0);
        const w = p.s.length * 3.5 * k * 0.62;
        Wr.line(T([p.p[0] - w / 2, p.p[1] - 0.8 * k]), T([p.p[0] + w / 2, p.p[1] - 0.8 * k]), '1-TITRE');
        Wr.text(T([p.p[0], p.p[1] - 4.5 * k]), 2.2 * k, p.sub, '1-TITRE', 1, 0);
      } else if (p.k === 'dim') {
        const L = '1-COTATION', tk = 1.2 * k, ht = 2.0 * k, ext = 1.5 * k;
        if (p.dir === 'h') {
          const y = Math.max(p.a[1], p.b[1]) + p.off * k, x1 = p.a[0], x2 = p.b[0], sg = p.off >= 0 ? 1 : -1;
          Wr.line(T([x1, p.a[1] + sg * 0.5 * k]), T([x1, y + sg * ext]), L);
          Wr.line(T([x2, p.b[1] + sg * 0.5 * k]), T([x2, y + sg * ext]), L);
          Wr.line(T([x1 - 2 * k, y]), T([x2 + 2 * k, y]), L);
          [x1, x2].forEach((x) => Wr.line(T([x - tk, y - tk]), T([x + tk, y + tk]), L));
          Wr.text(T([(x1 + x2) / 2, y + 0.8 * k]), ht, p.s, L, 1, 0);
        } else {
          const x = p.a[0] + p.off * k, y1 = p.a[1], y2 = p.b[1], sg = p.off >= 0 ? 1 : -1;
          Wr.line(T([p.a[0] + sg * 0.5 * k, y1]), T([x + sg * ext, y1]), L);
          Wr.line(T([p.b[0] + sg * 0.5 * k, y2]), T([x + sg * ext, y2]), L);
          Wr.line(T([x, Math.min(y1, y2) - 2 * k]), T([x, Math.max(y1, y2) + 2 * k]), L);
          [y1, y2].forEach((y) => Wr.line(T([x - tk, y - tk]), T([x + tk, y + tk]), L));
          Wr.text(T([x - 0.8 * k, (y1 + y2) / 2]), ht, p.s, L, 1, 0, 90);
        }
      } else if (p.k === 'brk') {
        const m = (p.a[0] + p.b[0]) / 2, y = p.a[1], z = 1.5 * k;
        Wr.poly([[p.a[0], y], [m - z, y], [m - z / 2, y + z], [m + z / 2, y - z], [m + z, y], [p.b[0], y]].map(T), '1-COUPE', false);
      }
    });
  }

  function bounds(sc) {
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    const g = (x, y) => { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); };
    const k = sc.ech / 1000;
    sc.P.forEach((p) => {
      if (p.k === 'poly' && p.lay !== 'sol') p.pts.forEach((q) => g(q[0], q[1]));
      else if (p.k === 'dim') { g(p.a[0], p.a[1] + (p.dir === 'h' ? p.off * k : 0)); g(p.b[0] + (p.dir === 'v' ? p.off * k : 0), p.b[1]); }
      else if (p.k === 'text') g(p.p[0], p.p[1] + p.dy * k);
      else if (p.k === 'title') { g(p.p[0], p.p[1] + 4 * k); g(p.p[0], p.p[1] - 5 * k); }
    });
    return b;
  }

  function buildDXF(M, meta) {
    meta = meta || {};
    const W = new Writer();
    const E = C.elevScene(M), S = C.secScene(M);
    const bE = bounds(E), bS = bounds(S);
    const kE = E.ech / 1000, kS = S.ech / 1000;
    writeScene(W, E, 0, 0);
    // coupe sous l'élévation, calée à gauche
    const dyS = bE[1] - 16 * kE - bS[3], dxS = bE[0] - bS[0];
    writeScene(W, S, dxS, dyS);
    // vue en plan sous la coupe transversale
    const Pl = C.planScene ? C.planScene(M) : null;
    if (Pl) { const bP = bounds(Pl); writeScene(W, Pl, bE[0] - bP[0], bS[1] + dyS - 20 * kE - bP[3]); }

    // cartouche à droite de la coupe (à l'échelle de l'élévation)
    const P = M.S.projet, k = kE;
    const x0 = Math.max(bS[2] + dxS + 20 * kS, (bE[0] + bE[2]) / 2), yT = bE[1] - 20 * kE;
    const cw = 180 * k, rows = [
      ['BridgeAI Studios — Bridge Composer', 4],
      [(P.nom || 'Ouvrage') + (P.ouvrage ? ' — ' + P.ouvrage : ''), 3.5],
      [(P.moa ? 'Maître d’ouvrage : ' + P.moa + '   ' : '') + (P.lieu ? 'Lieu : ' + P.lieu : ''), 2.5],
      ['PLAN D’ENSEMBLE — ' + String(P.phase || 'Avant-projet').toUpperCase() + ' — indice ' + (P.indice || '00'), 3],
      [M.T.nom + ' — ' + M.S.travees.map((v) => C.fr(v, 2)).join(' + ') + ' = ' + C.fr(M.Ltot, 2) + ' m — largeur ' + C.fr(M.W, 2) + ' m — h = ' + C.fr(M.h, 2) + ' m', 2.5],
      ['Unité : mètre. Élévation 1/' + E.ech + ', coupe 1/' + S.ech + '. ' + (P.ref ? 'Réf. ' + P.ref + '. ' : '') + 'Date : ' + (meta.date || ''), 2.5],
      ['NOTA : béton tablier ' + M.S.hyp.betonTab + ', appuis ' + M.S.hyp.betonApp + ', fondations ' + M.S.hyp.betonFond + ' — aciers ' + M.S.hyp.acier + ' — arêtes vues chanfreinées 2 × 2 cm.', 2.5],
      ['Prédimensionnement indicatif : à justifier par une note de calcul.', 2.5],
    ];
    const rh = 8 * k;
    W.poly([[x0, yT], [x0 + cw, yT], [x0 + cw, yT - rows.length * rh], [x0, yT - rows.length * rh]], '1-CARTOUCHE', true);
    rows.forEach((r, i) => {
      if (i) W.line([x0, yT - i * rh], [x0 + cw, yT - i * rh], '1-CARTOUCHE');
      W.text([x0 + 3 * k, yT - i * rh - rh / 2], r[1] * k, r[0], i === 0 ? '1-TITRE' : '1-TEXTE', 0, 2);
    });

    const e = W.ext, H = [];
    const hp = function () { for (let i = 0; i < arguments.length; i += 2) H.push(String(arguments[i]), String(arguments[i + 1])); };
    const sAx = E.ech / 1000;
    hp(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 9, '$DWGCODEPAGE', 3, 'ANSI_1252',
      9, '$INSBASE', 10, 0, 20, 0, 30, 0,
      9, '$EXTMIN', 10, num(e[0]), 20, num(e[1]), 30, 0, 9, '$EXTMAX', 10, num(e[2]), 20, num(e[3]), 30, 0,
      9, '$LIMMIN', 10, num(e[0]), 20, num(e[1]), 9, '$LIMMAX', 10, num(e[2]), 20, num(e[3]),
      9, '$LTSCALE', 40, 1, 9, '$TEXTSTYLE', 7, 'STANDARD', 9, '$CLAYER', 8, '1-COUPE', 0, 'ENDSEC');
    hp(0, 'SECTION', 2, 'TABLES');
    hp(0, 'TABLE', 2, 'LTYPE', 70, 3,
      0, 'LTYPE', 2, 'CONTINUOUS', 70, 0, 3, 'Solid line', 72, 65, 73, 0, 40, '0.0',
      0, 'LTYPE', 2, 'TIRETS', 70, 0, 3, '__ __ __', 72, 65, 73, 2, 40, num(5 * sAx), 49, num(3.5 * sAx), 49, num(-1.5 * sAx),
      0, 'LTYPE', 2, 'AXES', 70, 0, 3, '____ _ ____', 72, 65, 73, 4, 40, num(20 * sAx), 49, num(14 * sAx), 49, num(-2.5 * sAx), 49, num(1 * sAx), 49, num(-2.5 * sAx),
      0, 'ENDTAB');
    hp(0, 'TABLE', 2, 'LAYER', 70, LAYERS.length + 1, 0, 'LAYER', 2, '0', 70, 0, 62, 7, 6, 'CONTINUOUS');
    LAYERS.forEach(([nm, c, lt]) => hp(0, 'LAYER', 2, nm, 70, 0, 62, c, 6, lt || 'CONTINUOUS'));
    hp(0, 'ENDTAB');
    hp(0, 'TABLE', 2, 'STYLE', 70, 1, 0, 'STYLE', 2, 'STANDARD', 70, 0, 40, '0.0', 41, '0.9', 50, '0.0', 71, 0, 42, '0.2', 3, 'arial.ttf', 4, '', 0, 'ENDTAB');
    hp(0, 'ENDSEC', 0, 'SECTION', 2, 'BLOCKS', 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES');
    return H.concat(W.o, ['0', 'ENDSEC', '0', 'EOF']).join('\r\n') + '\r\n';
  }

  /* ───────── Export DXF des planches telles qu'affichées (SVG de la planche → DXF), calques KLE ─────────
     Calques relevés sur les plans KLE (PDF AutoCAD, viaduc de Bata) ; unité : le millimètre papier (planche à l'échelle 1),
     chaque planche placée à droite de la précédente. Hachures du béton recréées en lignes, flèches de cote en SOLID. */
  const KLE = [
    ['KLE-Ligne section', 7], ['KLE-Ligne Vue', 8], ['KLE-ligne-Cache', 8, 'TIRETS'], ['KLE-Ligne-axe', 6, 'AXES'], ['KLE-Hachure', 8],
    ['KLE-Hach-legere', 9], ['KLE-Hatch', 9], ['KLE-Cotation', 1], ['KLE-Indication', 7], ['KLE-Titre', 7], ['KLE-Echelle', 7], ['KLE-Eqpt', 30],
    ['KLE-Pente', 1], ['KLE-ligne Rouge', 1], ['KLE-Ligne-amorce', 6], ['KLE-Reprise bétonnage', 1], ['KLE-Divers', 7], ['CARTOUCHE', 7],
  ];
  const KLAY = {
    beton: 'KLE-Ligne section', col: 'KLE-Ligne section', prefa: 'KLE-Ligne section', pred: 'KLE-Ligne section', grisF: 'KLE-Ligne section', orH: 'KLE-Ligne section',
    gros: 'KLE-Ligne section', butee: 'KLE-Ligne section', hachP: 'KLE-Ligne section', hachD: 'KLE-Ligne section', lr: 'KLE-Ligne section', prop: 'KLE-Ligne section',
    acier: 'KLE-Ligne section', epais: 'KLE-Ligne section', pieu: 'KLE-ligne-Cache', acierL: 'KLE-ligne-Cache',
    vu: 'KLE-ligne-Cache', vuB: 'KLE-Ligne Vue', vuL: 'KLE-Ligne Vue', vuT: 'KLE-Ligne Vue', bn4: 'KLE-Eqpt', gcN: 'KLE-Eqpt', cornE: 'KLE-Eqpt', corn: 'KLE-Eqpt',
    gcF: 'KLE-Eqpt', gc: 'KLE-Eqpt', gcR: 'KLE-Eqpt', ble: 'KLE-Eqpt', rev: 'KLE-Eqpt', etan: 'KLE-Eqpt', trottoir: 'KLE-Eqpt', equip: 'KLE-Eqpt', app: 'KLE-Eqpt',
    four: 'KLE-Eqpt', ballast: 'KLE-Eqpt', routeP: 'KLE-Eqpt', ballastP: 'KLE-Eqpt', lilas: 'KLE-Hatch',
    axe: 'KLE-Ligne-axe', axeC: 'KLE-Ligne-axe', cote: 'KLE-Cotation', cercR: 'KLE-Cotation', rep: 'KLE-Indication', orL: 'KLE-ligne Rouge', brkO: 'KLE-Ligne-amorce',
    pente: 'KLE-Pente', rain: 'KLE-Divers', tn: 'KLE-Divers', sol: 'KLE-Divers', remblai: 'KLE-Divers', perre: 'KLE-Divers', eau: 'KLE-Divers', eauF: 'KLE-Divers',
    eauP: 'KLE-Divers', aff: 'KLE-Divers', sond: 'KLE-Divers', guit: 'KLE-Divers', guitF: 'KLE-Divers', arrowF: 'KLE-Cotation',
    texte: 'KLE-Indication', note: 'KLE-Indication', lead: 'KLE-Indication', titre: 'KLE-Titre', echelle: 'KLE-Echelle',
  };
  const ACI = [[1, 255, 0, 0], [2, 255, 255, 0], [3, 0, 255, 0], [4, 0, 255, 255], [5, 0, 0, 255], [6, 255, 0, 255], [7, 0, 0, 0], [8, 128, 128, 128], [9, 192, 192, 192],
    [30, 255, 127, 0], [40, 255, 191, 0], [94, 0, 129, 0], [96, 0, 165, 0], [140, 0, 127, 255], [150, 0, 63, 255], [200, 191, 0, 255], [210, 255, 0, 191], [14, 165, 41, 0],
    [32, 165, 82, 0], [250, 51, 51, 51], [251, 80, 80, 80], [252, 105, 105, 105], [253, 130, 130, 130], [254, 190, 190, 190], [21, 255, 159, 127], [41, 255, 223, 127]];
  const LCOL = {}; KLE.forEach(([n, c]) => { LCOL[n] = c; });
  function hex(c) {
    if (!c) return null; c = c.trim().toLowerCase();
    if (c === 'none' || c === 'transparent' || c.startsWith('url')) return null;
    const N = { black: '#000000', white: '#ffffff', red: '#ff0000', blue: '#0000ff', green: '#008000', magenta: '#ff00ff' }; c = N[c] || c;
    let m = /^#([0-9a-f]{3})$/.exec(c); if (m) return m[1].split('').map((h) => parseInt(h + h, 16));
    m = /^#([0-9a-f]{6})$/.exec(c); if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
    m = /^rgb\((\d+),\s*(\d+),\s*(\d+)/.exec(c); return m ? [+m[1], +m[2], +m[3]] : null;
  }
  const aci = (rgb) => { let b = 7, d = Infinity; ACI.forEach(([n, r, g, bb]) => { const e = (r - rgb[0]) ** 2 + (g - rgb[1]) ** 2 + (bb - rgb[2]) ** 2; if (e < d) { d = e; b = n; } }); return b; };
  const attrs = (t) => { const o = {}; t.replace(/([\w:-]+)="([^"]*)"/g, (m, k, v) => { o[k] = v; }); return o; };
  const sty = (a) => { const o = {}; (a.style || '').split(';').forEach((d) => { const i = d.indexOf(':'); if (i > 0) o[d.slice(0, i).trim()] = d.slice(i + 1).trim(); }); ['fill', 'stroke', 'stroke-dasharray', 'stroke-width'].forEach((k) => { if (a[k] != null && o[k] == null) o[k] = a[k]; }); return o; };
  const ent = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&');
  const mul = (A, B) => [A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1], A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3], A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]];
  function tf(str) {
    let M_ = [1, 0, 0, 1, 0, 0];
    (str || '').replace(/(\w+)\(([^)]*)\)/g, (m, f, v) => {
      const a = v.split(/[\s,]+/).filter(Boolean).map(Number);
      if (f === 'translate') M_ = mul(M_, [1, 0, 0, 1, a[0], a[1] || 0]);
      else if (f === 'scale') M_ = mul(M_, [a[0], 0, 0, a[1] == null ? a[0] : a[1], 0, 0]);
      else if (f === 'matrix') M_ = mul(M_, a);
      else if (f === 'rotate') { const r = a[0] * Math.PI / 180, c = Math.cos(r), s_ = Math.sin(r), cx = a[1] || 0, cy = a[2] || 0; M_ = mul(M_, [1, 0, 0, 1, cx, cy]); M_ = mul(M_, [c, s_, -s_, c, 0, 0]); M_ = mul(M_, [1, 0, 0, 1, -cx, -cy]); }
    });
    return M_;
  }
  function pathPolys(d) {
    const out = []; let cur = null, x = 0, y = 0, sx = 0, sy = 0;
    const tk = d.match(/[A-Za-z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) || []; let i = 0, cmd = '';
    const nb = () => +tk[i++];
    while (i < tk.length) {
      if (/[A-Za-z]/.test(tk[i])) cmd = tk[i++];
      const rel = cmd === cmd.toLowerCase(), C_ = cmd.toUpperCase();
      if (C_ === 'Z') { if (cur) { cur.closed = true; x = sx; y = sy; } cur = null; continue; }
      if (C_ === 'M') { x = (rel ? x : 0) + nb(); y = (rel ? y : 0) + nb(); sx = x; sy = y; cur = { pts: [[x, y]], closed: false }; out.push(cur); cmd = rel ? 'l' : 'L'; continue; }
      if (!cur) { cur = { pts: [[x, y]], closed: false }; out.push(cur); }
      if (C_ === 'L') { x = (rel ? x : 0) + nb(); y = (rel ? y : 0) + nb(); }
      else if (C_ === 'H') x = (rel ? x : 0) + nb();
      else if (C_ === 'V') y = (rel ? y : 0) + nb();
      else if (C_ === 'A') { i += 5; x = (rel ? x : 0) + nb(); y = (rel ? y : 0) + nb(); }
      else if (C_ === 'C') { i += 4; x = (rel ? x : 0) + nb(); y = (rel ? y : 0) + nb(); }
      else if (C_ === 'Q' || C_ === 'S') { i += 2; x = (rel ? x : 0) + nb(); y = (rel ? y : 0) + nb(); }
      else if (C_ === 'T') { x = (rel ? x : 0) + nb(); y = (rel ? y : 0) + nb(); }
      else { i++; continue; }
      cur.pts.push([x, y]);
    }
    return out.filter((p) => p.pts.length >= 2);
  }
  /* lignes de hachure d'angle a (degrés, repère DXF) et de pas e, découpées par les polygones (pair-impair) */
  function hatch(polys, a, e) {
    const r = a * Math.PI / 180, ux = Math.cos(r), uy = Math.sin(r), nx = -uy, ny = ux, segs = [];
    let lo = Infinity, hi = -Infinity; polys.forEach((P) => P.forEach((q) => { const t = q[0] * nx + q[1] * ny; lo = Math.min(lo, t); hi = Math.max(hi, t); }));
    if (!(hi - lo < 4000 * e)) return segs;
    for (let t = Math.ceil(lo / e) * e; t <= hi; t += e) {
      const xs = [];
      polys.forEach((P) => { for (let k = 0; k < P.length; k++) { const A = P[k], B = P[(k + 1) % P.length], da = A[0] * nx + A[1] * ny - t, db = B[0] * nx + B[1] * ny - t; if ((da > 0) !== (db > 0)) { const f = da / (da - db); xs.push((A[0] + (B[0] - A[0]) * f) * ux + (A[1] + (B[1] - A[1]) * f) * uy); } } });
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) if (xs[k + 1] - xs[k] > 1e-6) segs.push([[xs[k] * ux + t * nx, xs[k] * uy + t * ny], [xs[k + 1] * ux + t * nx, xs[k + 1] * uy + t * ny]]);
    }
    return segs;
  }
  Writer.prototype.ent = function (type, layer, col, lt) { this.p(0, type, 8, layer); if (lt) this.p(6, lt); if (col != null && col !== LCOL[layer]) this.p(62, col); };
  /* Une planche SVG → entités, décalée de (ox, oy) */
  function svgSheet(Wr, svg, ox, oy) {
    const re = /<(\/?)([a-zA-Z]+)([^>]*?)(\/?)>|([^<]+)/g; let m;
    const st = [{ M: [1, 0, 0, 1, 0, 0], skip: 0, zone: 0 }], pats = {}; let H = 841, txt = null, patCur = null, root = true;
    const top = () => st[st.length - 1];
    const P = (M_, x, y) => [ox + M_[0] * x + M_[2] * y + M_[4], oy + H - (M_[1] * x + M_[3] * y + M_[5])];
    const scl = (M_) => Math.sqrt(Math.abs(M_[0] * M_[3] - M_[1] * M_[2])) || 1;
    const layerOf = (a, def) => (a['data-l'] && KLAY[a['data-l']]) || def;
    const strokeOf = (a, s_) => { const c = a.class || ''; if (/\bd[xl]\b/.test(c)) return [255, 0, 0]; if (/\bda\b/.test(c)) return null; return hex(s_.stroke); };
    const lin = (layer, rgb, dash, pts, closed) => {
      if (pts.length < 2) return; const col = rgb ? aci(rgb) : null, dl = layer === 'KLE-Ligne-axe' || layer === 'KLE-ligne-Cache';
      const lt = dash ? (layer === 'KLE-Ligne-axe' || layer === 'KLE-ligne-Cache' ? null : 'TIRETS') : dl ? 'CONTINUOUS' : null;
      if (pts.length === 2 && !closed) { Wr.ent('LINE', layer, col, lt); Wr.p(10, num(pts[0][0]), 20, num(pts[0][1]), 30, 0, 11, num(pts[1][0]), 21, num(pts[1][1]), 31, 0); }
      else { Wr.ent('POLYLINE', layer, col, lt); Wr.p(66, 1, 10, 0, 20, 0, 30, 0, 70, closed ? 1 : 0); pts.forEach((q) => Wr.p(0, 'VERTEX', 8, layer, 10, num(q[0]), 20, num(q[1]), 30, 0)); Wr.p(0, 'SEQEND', 8, layer); }
      pts.forEach((q) => Wr.grow(q[0], q[1]));
    };
    const shape = (a, polys, Mx) => {     // polys : [{pts (repère local), closed}]
      const s_ = sty(a), rgb = strokeOf(a, s_), fill = s_.fill, W_ = polys.map((p) => ({ pts: p.pts.map((q) => P(Mx, q[0], q[1])), closed: p.closed }));
      const zoneDef = top().zone ? 'KLE-Ligne section' : 'CARTOUCHE', layer = /\bd[xla]\b/.test(a.class || '') ? 'KLE-Cotation' : layerOf(a, zoneDef);
      const fu = /url\(#([^)]+)\)/.exec(fill || '');
      if (fu && pats[fu[1]]) {                                      // hachure du motif
        const pt = pats[fu[1]], e = Math.max(0.6, pt.w * scl(Mx)), cl = W_.filter((p) => p.pts.length > 2).map((p) => p.pts);
        if (cl.length && pt.ang != null) { const hl = pt.light ? 'KLE-Hach-legere' : 'KLE-Hachure', c = pt.rgb ? aci(pt.rgb) : null; hatch(cl, pt.ang, e).forEach((sg) => lin(hl, pt.rgb, false, sg, false)); void c; }
      } else {
        const frgb = hex(fill);
        const area = (q) => Math.abs(q.reduce((s2, A, k) => { const B = q[(k + 1) % q.length]; return s2 + A[0] * B[1] - B[0] * A[1]; }, 0)) / 2;
        if (frgb && !(frgb[0] > 235 && frgb[1] > 235 && frgb[2] > 235) && W_.length && W_.every((p) => area(p.pts) < 30) && (!rgb || /\bda\b/.test(a.class || '') || s_.stroke === s_.fill || layer === 'KLE-Cotation') && W_.every((p) => p.pts.length <= 5)) {
          W_.forEach((p) => { const q = p.pts.slice(0, 4); if (q.length < 3) return; if (q.length === 3) q.push(q[2]); Wr.ent('SOLID', a.class && /\bda\b/.test(a.class) ? 'KLE-Cotation' : layer, aci(frgb)); Wr.p(10, num(q[0][0]), 20, num(q[0][1]), 30, 0, 11, num(q[1][0]), 21, num(q[1][1]), 31, 0, 12, num(q[3][0]), 22, num(q[3][1]), 32, 0, 13, num(q[2][0]), 23, num(q[2][1]), 33, 0); });
          if (!rgb) return;
        }
      }
      if (!rgb || (rgb[0] > 250 && rgb[1] > 250 && rgb[2] > 250)) return;
      const dash = s_['stroke-dasharray'] && s_['stroke-dasharray'] !== 'none';
      W_.forEach((p) => lin(layer, rgb, dash, p.pts, p.closed && p.pts.length > 2));
    };
    while ((m = re.exec(svg))) {
      if (m[5] != null) { if (txt) txt.s += m[5]; continue; }
      const close = m[1] === '/', tag = m[2], self = m[4] === '/' || /\/$/.test(m[3]), a = attrs(m[3]);
      if (close) {
        if (tag === 'text' && txt) { emitText(txt); txt = null; }
        if (tag === 'pattern') patCur = null;
        if (tag === 'svg' || tag === 'g' || tag === 'defs' || tag === 'clipPath' || tag === 'style' || tag === 'linearGradient' || tag === 'pattern') st.pop();
        continue;
      }
      const T_ = top();
      if (tag === 'pattern') {
        const r = /rotate\(([-\d.]+)/.exec(a.patternTransform || ''); patCur = pats[a.id] = { w: +a.width || 5, ang: null, rot: r ? +r[1] : 0, light: /-(d|s|sr|sa|ss|sc|h|k)$/.test(a.id) };
        if (!self) st.push({ M: T_.M, skip: 1, zone: T_.zone }); continue;
      }
      if (patCur && (tag === 'line' || tag === 'path')) {      // trait du motif : vertical (x = 0) tourné de rot → angle DXF
        if (patCur.ang == null) { patCur.ang = (-(90 + patCur.rot) % 180 + 180) % 180; patCur.rgb = hex(a.stroke || sty(a).stroke); if (tag === 'path' && /h/.test(a.d || '') && !/v/.test(a.d || '')) patCur.ang = (-patCur.rot % 180 + 180) % 180; }
        continue;
      }
      if (tag === 'defs' || tag === 'clipPath' || tag === 'style' || tag === 'linearGradient') { if (!self) st.push({ M: T_.M, skip: 1, zone: T_.zone }); continue; }
      if (T_.skip) { if (!self && (tag === 'svg' || tag === 'g')) st.push({ M: T_.M, skip: 1, zone: T_.zone }); continue; }
      if (tag === 'svg') {
        const vb = (a.viewBox || '0 0 1 1').split(/[\s,]+/).map(Number);
        if (root) { root = false; H = vb[3]; st.push({ M: [1, 0, 0, 1, -vb[0], -vb[1]], skip: 0, zone: 0 }); continue; }
        const w = +a.width, h = +a.height, sc_ = Math.min(w / vb[2], h / vb[3]), tx = +a.x + (w - vb[2] * sc_) / 2 - vb[0] * sc_, ty = +a.y + (h - vb[3] * sc_) / 2 - vb[1] * sc_;
        st.push({ M: mul(T_.M, [sc_, 0, 0, sc_, tx, ty]), skip: 0, zone: 1 }); continue;
      }
      if (tag === 'g') { if (!self) st.push({ M: mul(T_.M, tf(a.transform)), skip: 0, zone: T_.zone }); continue; }
      const Mx = a.transform ? mul(T_.M, tf(a.transform)) : T_.M;
      if (tag === 'path') shape(a, pathPolys(a.d || ''), Mx);
      else if (tag === 'rect') { const x = +a.x || 0, y = +a.y || 0, w = +a.width, h = +a.height; if (w > 0 && h > 0) shape(a, [{ pts: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], closed: true }], Mx); }
      else if (tag === 'line') shape(a, [{ pts: [[+a.x1 || 0, +a.y1 || 0], [+a.x2 || 0, +a.y2 || 0]], closed: false }], Mx);
      else if (tag === 'polyline' || tag === 'polygon') { const v = (a.points || '').trim().split(/[\s,]+/).map(Number), pts = []; for (let k = 0; k + 1 < v.length; k += 2) pts.push([v[k], v[k + 1]]); shape(a, [{ pts, closed: tag === 'polygon' }], Mx); }
      else if (tag === 'circle' || tag === 'ellipse') {
        const s_ = sty(a), rgb = hex(s_.stroke) || hex(s_.fill), r = (+a.r || +a.rx || 0) * scl(Mx), c = P(Mx, +a.cx || 0, +a.cy || 0);
        if (!rgb || r <= 0 || (rgb[0] > 250 && rgb[1] > 250 && rgb[2] > 250)) continue;
        const layer = layerOf(a, T_.zone ? (/#(e0|ff)0000/i.test(s_.stroke || '') ? 'KLE-Cotation' : 'KLE-Ligne section') : 'CARTOUCHE');
        Wr.ent('CIRCLE', layer, aci(rgb)); Wr.p(10, num(c[0]), 20, num(c[1]), 30, 0, 40, num(r)); Wr.grow(c[0] - r, c[1] - r); Wr.grow(c[0] + r, c[1] + r);
      } else if (tag === 'text') { txt = { a, M: Mx, s: '', zone: T_.zone }; if (self) txt = null; }
    }
    function emitText(t) {
      const s_ = ent(t.s).replace(/\s+/g, ' ').trim(); if (!s_) return;
      const a = t.a, fs = +a['font-size'] || 3, k = scl(t.M), x = +a.x || 0, y = +a.y || 0, p = P(t.M, x, y), h = 0.716 * fs * k;
      const ang = -Math.atan2(t.M[1], t.M[0]) * 180 / Math.PI, anc = a['text-anchor'], hj = anc === 'middle' ? 1 : anc === 'end' ? 2 : 0;
      const cls = a.class || '', layer = /\bdt\b/.test(cls) ? 'KLE-Cotation' : a['data-l'] ? (KLAY[a['data-l']] || 'KLE-Indication') : !t.zone ? 'CARTOUCHE' : /^Ech\s*:/.test(s_) ? 'KLE-Echelle' : fs * k >= 4.5 ? 'KLE-Titre' : 'KLE-Indication';
      const rgb = hex(a.fill || sty(a).fill) || [0, 0, 0];
      Wr.ent('TEXT', layer, aci(rgb)); Wr.p(10, num(p[0]), 20, num(p[1]), 30, 0, 40, num(h), 1, enc(s_));
      if (Math.abs(ang) > 0.01) Wr.p(50, num(ang));
      Wr.p(41, '0.85', 7, 'KLE');
      if (hj) Wr.p(72, hj, 11, num(p[0]), 21, num(p[1]), 31, 0);
      Wr.grow(p[0], p[1]);
    }
    return { W: H * 0 + (/viewBox="0 0 ([\d.]+)/.exec(svg) || [0, 1189])[1] * 1, H };
  }
  /* sheets : [{ name, svg }] → DXF (toutes les planches côte à côte, 50 mm d'intervalle) */
  function sheetsDXF(sheets) {
    const W = new Writer(); let ox = 0;
    sheets.forEach((sh) => {
      const r = svgSheet(W, sh.svg, ox, 0);
      W.ent('TEXT', 'KLE-Divers', 7); W.p(10, num(ox), 20, num(r.H + 8), 30, 0, 40, 6, 1, enc(sh.name), 7, 'KLE');
      ox += r.W + 60;
    });
    const e = W.ext, Hd = [];
    const hp = function () { for (let i = 0; i < arguments.length; i += 2) Hd.push(String(arguments[i]), String(arguments[i + 1])); };
    hp(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 9, '$DWGCODEPAGE', 3, 'ANSI_1252', 9, '$INSBASE', 10, 0, 20, 0, 30, 0,
      9, '$EXTMIN', 10, num(e[0]), 20, num(e[1]), 30, 0, 9, '$EXTMAX', 10, num(e[2]), 20, num(e[3]), 30, 0,
      9, '$LIMMIN', 10, num(e[0]), 20, num(e[1]), 9, '$LIMMAX', 10, num(e[2]), 20, num(e[3]),
      9, '$LTSCALE', 40, 1, 9, '$TEXTSTYLE', 7, 'KLE', 9, '$CLAYER', 8, 'KLE-Ligne section', 0, 'ENDSEC');
    hp(0, 'SECTION', 2, 'TABLES');
    hp(0, 'TABLE', 2, 'LTYPE', 70, 3,
      0, 'LTYPE', 2, 'CONTINUOUS', 70, 0, 3, 'Solid line', 72, 65, 73, 0, 40, '0.0',
      0, 'LTYPE', 2, 'TIRETS', 70, 0, 3, '__ __ __', 72, 65, 73, 2, 40, num(4), 49, num(2.8), 49, num(-1.2),
      0, 'LTYPE', 2, 'AXES', 70, 0, 3, '____ _ ____', 72, 65, 73, 4, 40, num(16), 49, num(11), 49, num(-2), 49, num(1), 49, num(-2),
      0, 'ENDTAB');
    hp(0, 'TABLE', 2, 'LAYER', 70, KLE.length + 1, 0, 'LAYER', 2, '0', 70, 0, 62, 7, 6, 'CONTINUOUS');
    KLE.forEach(([nm, c, lt]) => hp(0, 'LAYER', 2, enc(nm), 70, 0, 62, c, 6, lt || 'CONTINUOUS'));
    hp(0, 'ENDTAB');
    hp(0, 'TABLE', 2, 'STYLE', 70, 2, 0, 'STYLE', 2, 'STANDARD', 70, 0, 40, '0.0', 41, '1.0', 50, '0.0', 71, 0, 42, '2.5', 3, 'arial.ttf', 4, '',
      0, 'STYLE', 2, 'KLE', 70, 0, 40, '0.0', 41, '0.85', 50, '0.0', 71, 0, 42, '2.5', 3, 'arialn.ttf', 4, '', 0, 'ENDTAB');
    hp(0, 'ENDSEC', 0, 'SECTION', 2, 'BLOCKS', 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES');
    return Hd.concat(W.o, ['0', 'ENDSEC', '0', 'EOF']).join('\r\n') + '\r\n';
  }

  return { buildDXF, sheetsDXF, DXF_LAYERS: LAYERS.map((l) => l[0]), DXF_KLE_LAYERS: KLE.map((l) => l[0]) };
});
