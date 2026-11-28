/* BridgeAI Studios — Bridge Composer : export Excel (.xlsx) du métré et de l'estimation.
 *
 * Classeur OOXML minimal écrit sans bibliothèque (archive ZIP « stockée » + CRC32) :
 *   - « Quantités » : détail du calcul de chaque quantité, prix par prix — partie d'ouvrage, désignation,
 *     mode de calcul, facteurs (Nbre, longueur, largeur, hauteur, ratio…) et quantité partielle = PRODUIT des facteurs,
 *     total du prix = SOMME des quantités partielles ; tout est en formules, vérifiable et modifiable ;
 *   - « BPDE » : le bordereau des prix — détail estimatif de l'onglet Métré (quantités liées à la feuille Quantités,
 *     prix unitaires modifiables, montants, rubriques, total HT, TVA, TTC, coût au m² de tablier) ;
 *   - « Paramètres » : données de l'ouvrage utilisées par le métré.
 */
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory();
  if (isNode) module.exports = api;
  else root.COMP = Object.assign(root.COMP || {}, api);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ───────── ZIP (méthode 0 : stockée) ───────── */
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (b) => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  const utf8 = (s) => (typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(s) : Uint8Array.from(Buffer.from(s, 'utf8')));
  function zip(files) {
    const parts = [], cen = []; let off = 0;
    const u16 = (v) => [v & 255, (v >>> 8) & 255], u32 = (v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];
    files.forEach(([name, txt]) => {
      const nb = utf8(name), d = utf8(txt), c = crc32(d);
      const common = [].concat(u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(c), u32(d.length), u32(d.length), u16(nb.length), u16(0));
      const lh = Uint8Array.from([].concat(u32(0x04034b50), common));
      parts.push(lh, nb, d);
      cen.push(Uint8Array.from([].concat(u32(0x02014b50), u16(20), common, u16(0), u16(0), u16(0), u32(0), u32(off))), nb);
      off += lh.length + nb.length + d.length;
    });
    const cl = cen.reduce((a, b) => a + b.length, 0);
    const end = Uint8Array.from([].concat(u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length), u32(cl), u32(off), u16(0)));
    const all = parts.concat(cen, [end]), out = new Uint8Array(all.reduce((a, b) => a + b.length, 0));
    let p = 0; all.forEach((b) => { out.set(b, p); p += b.length; });
    return out;
  }

  /* ───────── Styles ───────── */
  const ST = { txt: 0, b: 1, n2: 2, n0: 3, b0: 4, hd: 5, b2: 6, pu: 7, ti: 8, it: 9, rub: 10, rub0: 11, pct: 12, n3: 13, tot0: 14, tot: 15, sub: 16, f: 17 };
  const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2"><numFmt numFmtId="164" formatCode="0.000"/><numFmt numFmtId="165" formatCode="0.0%"/></numFmts>
<fonts count="5"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><name val="Arial"/></font><font><b/><sz val="13"/><name val="Arial"/></font><font><i/><sz val="9"/><color rgb="FF666666"/><name val="Arial"/></font><font><sz val="9"/><color rgb="FF444444"/><name val="Arial"/></font></fonts>
<fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFD9D9D9"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFFFF2CC"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFDDEBF7"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFFCE4D6"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFA6A6A6"/></left><right style="thin"><color rgb="FFA6A6A6"/></right><top style="thin"><color rgb="FFA6A6A6"/></top><bottom style="thin"><color rgb="FFA6A6A6"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="18">
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" applyBorder="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="1" fillId="0" borderId="1" applyFont="1" applyBorder="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="2" fontId="0" fillId="0" borderId="1" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="3" fontId="0" fillId="0" borderId="1" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="3" fontId="1" fillId="0" borderId="1" applyNumberFormat="1" applyFont="1" applyBorder="1"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="2" fontId="1" fillId="0" borderId="1" applyNumberFormat="1" applyFont="1" applyBorder="1"/>
<xf numFmtId="4" fontId="0" fillId="3" borderId="1" applyNumberFormat="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" applyFont="1"/>
<xf numFmtId="0" fontId="3" fillId="0" borderId="1" applyFont="1" applyBorder="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="1" fillId="4" borderId="1" applyFont="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="3" fontId="1" fillId="4" borderId="1" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="165" fontId="0" fillId="0" borderId="1" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="3" fontId="1" fillId="5" borderId="1" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="0" fontId="1" fillId="5" borderId="1" applyFont="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="0" fontId="4" fillId="0" borderId="0" applyFont="1"/>
<xf numFmtId="164" fontId="1" fillId="0" borderId="1" applyNumberFormat="1" applyFont="1" applyBorder="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

  /* ───────── Feuilles ───────── */
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  const col = (i) => { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  const num = (v) => (Math.abs(v) < 1e-12 ? '0' : String(+v.toPrecision(15)));
  function sheetXML(sh) {
    let x = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">';
    x += '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>';
    x += '<sheetViews><sheetView workbookViewId="0"' + (sh.active ? ' tabSelected="1"' : '') + '>' + (sh.freeze ? `<pane ySplit="${sh.freeze}" topLeftCell="A${sh.freeze + 1}" activePane="bottomLeft" state="frozen"/>` : '') + '</sheetView></sheetViews>';
    x += '<sheetFormatPr defaultRowHeight="13"/>';
    if (sh.cols) x += '<cols>' + sh.cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('') + '</cols>';
    x += '<sheetData>';
    sh.rows.forEach((row, r) => {
      if (!row || !row.length) { x += `<row r="${r + 1}"/>`; return; }
      x += `<row r="${r + 1}">`;
      row.forEach((c, k) => {
        if (c == null || c === '') return;
        const ref = col(k) + (r + 1), o = typeof c === 'object' ? c : { v: c }, s = o.s != null ? ` s="${o.s}"` : typeof o.v === 'number' ? ` s="${ST.n2}"` : '';
        if (o.f) x += `<c r="${ref}"${s}${typeof o.v === 'string' ? ' t="str"' : ''}><f>${esc(o.f)}</f>${o.v != null && (typeof o.v !== 'number' || isFinite(o.v)) ? '<v>' + (typeof o.v === 'number' ? num(o.v) : esc(o.v)) + '</v>' : ''}</c>`;
        else if (typeof o.v === 'number') { if (isFinite(o.v)) x += `<c r="${ref}"${s}><v>${num(o.v)}</v></c>`; }
        else if (o.v != null) x += `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${esc(o.v)}</t></is></c>`;
        else if (o.s != null) x += `<c r="${ref}"${s}/>`;
      });
      x += '</row>';
    });
    x += '</sheetData>';
    if (sh.merges && sh.merges.length) x += `<mergeCells count="${sh.merges.length}">` + sh.merges.map((m) => `<mergeCell ref="${m}"/>`).join('') + '</mergeCells>';
    x += '<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>';
    x += '<pageSetup paperSize="9" orientation="' + (sh.landscape ? 'landscape' : 'portrait') + '" fitToWidth="1" fitToHeight="0"/>';
    return x + '</worksheet>';
  }
  function workbook(sheets) {
    const n = sheets.length;
    const files = [
      ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
        + sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') + '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>'],
      ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>'],
      ['docProps/core.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>Métré et estimation</dc:title><dc:creator>BridgeAI Studios — Bridge Composer</dc:creator></cp:coreProperties>'],
      ['xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="' + Math.max(0, sheets.findIndex((s) => s.active)) + '"/></bookViews><sheets>'
        + sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>'],
      ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        + sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')
        + `<Relationship Id="rId${n + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', STYLES],
    ].concat(sheets.map((s, i) => ['xl/worksheets/sheet' + (i + 1) + '.xml', sheetXML(s)]));
    return zip(files);
  }

  /* ───────── Classeur du métré ─────────
     B = COMP.bpde(M) ; meta = { ouvrage, date, devise } */
  function metreXLSX(M, B, meta) {
    meta = meta || {};
    const dv = B.devise || 'MAD', pr = (f) => f.reduce((a, b) => a * b, 1), fr = (v, d) => Number(v).toFixed(d).replace('.', ',');
    const titre = meta.ouvrage || 'Ouvrage', QN = 'Quantités', QR = "'" + QN + "'!";
    /* Quantités */
    const q = [], mq = [];
    q.push([{ v: 'MÉTRÉ DÉTAILLÉ — CALCUL DES QUANTITÉS', s: ST.ti }]);
    q.push([{ v: titre, s: ST.sub }]);
    q.push([{ v: 'Chaque quantité partielle (colonne K) est le PRODUIT des facteurs E à J ; le total du prix est la SOMME des quantités partielles. Modifiez un facteur : la quantité, le BPDE et l’estimation se recalculent.', s: ST.sub }]);
    q.push([]);
    q.push(['N° PRIX', 'PARTIE', 'DÉSIGNATION', 'MODE DE CALCUL', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'QUANTITÉ', 'UNITÉ'].map((v) => ({ v, s: ST.hd })));
    const ref = {};
    B.rub.forEach((r) => {
      q.push([{ v: r.n, s: ST.rub }, { v: null, s: ST.rub }, { v: r.t, s: ST.rub }].concat(Array(9).fill({ v: null, s: ST.rub })));
      r.lignes.forEach((l, li) => {
        q.push([{ v: l.n, s: ST.b }, { v: null, s: ST.b }, { v: l.des, s: ST.b }, { v: null, s: ST.b }].concat(Array(6).fill({ v: null, s: ST.b }), [{ v: null, s: ST.b }, { v: l.u, s: ST.b }]));
        const a = q.length + 1;
        l.rows.forEach((w) => {
          const R = q.length + 1, f = w.f.slice(0, 6), extra = w.f.length > 6 ? pr(w.f.slice(5)) : null;
          if (extra != null) f[5] = extra;
          q.push([null, w.p || '', w.t || '', { v: w.o || '', s: ST.it }].concat(Array.from({ length: 6 }, (_, k) => (f[k] != null ? { v: f[k], s: ST.n3 } : { v: null, s: ST.txt })),
            [{ f: `PRODUCT(E${R}:J${R})`, v: pr(w.f), s: ST.n2 }, l.u]));
        });
        const b = q.length, T = q.length + 1;
        q.push([null, null, { v: 'Total du prix ' + l.n, s: ST.b }, null, null, null, null, null, null, null, { f: `SUM(K${a}:K${b})`, v: l.q, s: ST.b2 }, { v: l.u, s: ST.b }]);
        ref[r.n + '.' + li] = QR + 'K' + T;
        q.push([]);
      });
    });
    /* BPDE */
    const p = [];
    p.push([{ v: 'BORDEREAU DES PRIX — DÉTAIL ESTIMATIF', s: ST.ti }]);
    p.push([{ v: titre + (meta.date ? ' — ' + meta.date : ''), s: ST.sub }]);
    p.push([{ v: 'Quantités liées à la feuille « Quantités ». Prix unitaires HT (' + dv + ') en jaune : modifiables, le détail estimatif se recalcule.', s: ST.sub }]);
    p.push([]);
    p.push(['N° PRIX', 'DÉSIGNATION', 'UNITÉ', 'QUANTITÉ', 'PU HT (' + dv + ')', 'MONTANT HT (' + dv + ')', '%'].map((v) => ({ v, s: ST.hd })));
    const rubCells = [], H = { r: 0 };
    const pctRows = [];
    B.rub.forEach((r) => {
      const R0 = p.length + 1, a = R0 + 1, b = R0 + r.lignes.length;
      p.push([{ v: r.n, s: ST.rub }, { v: r.t, s: ST.rub }, { v: null, s: ST.rub }, { v: null, s: ST.rub }, { v: null, s: ST.rub }, { f: `SUM(F${a}:F${b})`, v: r.mt, s: ST.rub0 }, { v: null, s: ST.pct }]);
      rubCells.push('F' + R0); pctRows.push([R0, r.pct]);
      r.lignes.forEach((l, li) => {
        const R = p.length + 1;
        p.push([{ v: l.n, s: ST.txt }, l.des, l.u, { f: ref[r.n + '.' + li], v: l.q, s: ST.n2 }, { v: l.pu, s: ST.pu }, { f: `D${R}*E${R}`, v: l.mt, s: ST.n0 }, { v: null, s: ST.txt }]);
      });
    });
    const RH = p.length + 1; H.r = RH;
    p.push([null, { v: 'TOTAL HT', s: ST.tot }, { v: null, s: ST.tot }, { v: null, s: ST.tot }, { v: null, s: ST.tot }, { f: rubCells.join('+'), v: B.ht, s: ST.tot0 }, { v: 1, s: ST.pct }]);
    pctRows.forEach(([R, v]) => { p[R - 1][6] = { f: `F${R}/F${RH}`, v, s: ST.pct }; });
    p.push([null, 'TVA 20 %', null, null, { v: 0.2, s: ST.pct }, { f: `F${RH}*E${RH + 1}`, v: B.tva, s: ST.n0 }]);
    p.push([null, { v: 'TOTAL TTC', s: ST.b }, null, null, null, { f: `F${RH}+F${RH + 1}`, v: B.ht + B.tva, s: ST.b0 }]);
    p.push([null, { v: 'TOTAL TTC ARRONDI', s: ST.tot }, { v: null, s: ST.tot }, { v: null, s: ST.tot }, { v: null, s: ST.tot }, { f: `ROUND(F${RH + 2},-3)`, v: B.ttc, s: ST.tot0 }]);
    p.push([]);
    const RS = p.length + 1;
    p.push([null, { v: meta.labW || 'Largeur du tablier (m)', s: ST.txt }, 'm', { v: M.W, s: ST.n2 }]);
    p.push([null, { v: meta.labL || 'Longueur du tablier entre abouts (m)', s: ST.txt }, 'm', { v: M.Ldeck, s: ST.n2 }]);
    p.push([null, { v: meta.labS || 'Surface du tablier', s: ST.b }, 'm²', { f: `D${RS}*D${RS + 1}`, v: B.surf, s: ST.b2 }]);
    p.push([null, { v: meta.labC || 'COÛT HT AU m² DE TABLIER', s: ST.tot }, { v: dv + '/m²', s: ST.tot }, { v: null, s: ST.tot }, { v: null, s: ST.tot }, { f: `F${RH}/D${RS + 2}`, v: B.parM2, s: ST.tot0 }]);
    /* Paramètres */
    const P = (meta.params || []).map(([k, v, u]) => [k, typeof v === 'number' ? { v, s: ST.n3 } : v, u || '']);
    const par = [[{ v: 'DONNÉES DE L’OUVRAGE UTILISÉES PAR LE MÉTRÉ', s: ST.ti }], [{ v: titre, s: ST.sub }], [], ['Donnée', 'Valeur', 'Unité'].map((v) => ({ v, s: ST.hd }))].concat(P,
      [[], [{ v: 'Quantités calculées par Bridge Composer (BridgeAI Studios) sur l’ouvrage configuré ; prix unitaires du modèle KLE (BPDE PK145, déc. 2025) sauf prix saisis.', s: ST.sub }]]);
    return workbook([
      { name: QN, rows: q, cols: [8, 8, 58, 42, 9, 9, 9, 9, 8, 8, 13, 7], freeze: 5, active: true, landscape: true },
      { name: 'BPDE', rows: p, cols: [9, 52, 8, 13, 13, 16, 8], freeze: 5 },
      { name: 'Paramètres', rows: par, cols: [46, 16, 10] },
    ]);
  }

  return { metreXLSX, xlsxWorkbook: workbook };
});
