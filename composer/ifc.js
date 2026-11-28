/* BridgeAI Studios — Bridge Composer : export BIM au format IFC 4.3 (IFC4X3_ADD2, ISO 16739-1:2024).
 *
 * La maquette est produite à partir du même objet de conception que les plans, la 3D et le métré :
 *   IfcProject → IfcSite → IfcBridge (GIRDER / USERDEFINED)
 *     → IfcBridgePart SUPERSTRUCTURE (une par module : tablier) ; PIER (piles) ; ABUTMENT (culées)
 *       → éléments : IfcBeam (poutres GIRDER_SEGMENT, entretoises DIAPHRAGM, chevêtres et sommiers PIERCAP),
 *         IfcSlab (hourdis, dalle, dalles de transition APPROACH_SLAB), IfcPlate (prédalles), IfcColumn (fûts PIERSTEM),
 *         IfcWall (garde-grève, murs de front et en retour), IfcFooting (semelles PILE_CAP / PAD_FOOTING), IfcPile (pieux BORED),
 *         IfcBearing (appareils d'appui ELASTOMERIC).
 *   Géométrie : surfaces facettées (IfcShellBasedSurfaceModel) issues de la vue 3D ; matériaux (classes de béton) ;
 *   jeu de propriétés « BridgeComposer_Element » (appui, module, partie d'ouvrage) ; quantité NetVolume par élément. */
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const C = isNode ? Object.assign({}, require('./calc.js'), require('./view3d.js')) : root.COMP;
  const api = factory(C);
  if (isNode) module.exports = api;
  else root.COMP = Object.assign(root.COMP || {}, api);
})(typeof self !== 'undefined' ? self : this, function (C) {
  'use strict';
  const B64 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$';
  let seed = 1;
  /* GUID IFC (22 caractères, base 64 IFC) — pseudo-aléatoire, reproductible pour un même ouvrage */
  function guid() {
    let n = '';
    for (let i = 0; i < 22; i++) { seed = (Math.imul(seed, 1103515245) + 12345 + i * 7919) >>> 0; n += B64[(seed >>> 13) & (i === 0 ? 3 : 63)]; }
    return n;
  }
  /* chaîne STEP : apostrophes doublées, caractères non ASCII en \X2\hhhh\X0\ */
  const str = (s) => "'" + String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/'/g, "''").replace(/[^\x20-\x7e]+/g, (m) => '\\X2\\' + Array.from(m).map((c) => c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')).join('') + '\\X0\\') + "'";
  const real = (v) => { const s = (Math.abs(v) < 1e-9 ? 0 : v).toFixed(4); return s.indexOf('.') < 0 ? s + '.' : s.replace(/0+$/, '').replace(/\.$/, '.'); };

  function classify(fc, sup) {
    const ph = fc.ph, isC = sup && sup.kind === 'culee', mat = fc.mat;
    if (fc.tag === 'tablier' || ['poutres', 'entretoises', 'predalles', 'hourdis', 'hourdisB'].includes(ph)) {
      if (ph === 'poutres') return ['IFCBEAM', 'GIRDER_SEGMENT', 'Poutres', 'deck'];
      if (ph === 'entretoises') return ['IFCBEAM', 'DIAPHRAGM', 'Entretoises', 'deck'];
      if (ph === 'predalles') return ['IFCPLATE', 'USERDEFINED', 'Prédalles', 'deck'];
      return ['IFCSLAB', 'USERDEFINED', ph === 'hourdisB' ? 'Hourdis — bande de continuité' : 'Hourdis / dalle', 'deck'];
    }
    if (ph === 'app') return mat === 'app' ? ['IFCBEARING', 'ELASTOMERIC', 'Appareils d’appui', 'app'] : ['IFCBUILDINGELEMENTPROXY', 'USERDEFINED', 'Bossages', 'app'];
    if (ph === 'pieux') return ['IFCPILE', 'BORED', 'Pieux', 'fond'];
    if (ph === 'semelles') return ['IFCFOOTING', sup && sup.fo && sup.fo.mode === 'pieux' ? 'PILE_CAP' : 'PAD_FOOTING', 'Semelle', 'fond'];
    if (ph === 'gros') return ['IFCFOOTING', 'USERDEFINED', 'Gros béton', 'fond'];
    if (ph === 'dt') return ['IFCSLAB', 'APPROACH_SLAB', 'Dalle de transition', 'app2'];
    if (ph === 'chev') return ['IFCBEAM', 'PIERCAP', isC ? 'Sommier' : 'Chevêtre', 'app2'];
    if (ph === 'gg') return ['IFCWALL', 'RETAININGWALL', 'Garde-grève et murs', 'app2'];
    if (isC) return ['IFCWALL', 'USERDEFINED', 'Mur de front / colonnes', 'app2'];
    return ['IFCCOLUMN', 'PIERSTEM', 'Fûts', 'app2'];
  }
  const volume = (faces) => Math.abs(faces.reduce((a, f) => { const p = f.p, o = p[0]; for (let i = 1; i + 1 < p.length; i++) { const b = p[i], c = p[i + 1]; a += (o[0] * (b[1] * c[2] - b[2] * c[1]) - o[1] * (b[0] * c[2] - b[2] * c[0]) + o[2] * (b[0] * c[1] - b[1] * c[0])) / 6; } return a; }, 0));

  function buildIFC(M, meta) {
    meta = meta || {}; seed = 7 + Math.round((M.Ltot || 0) * 100) + Math.round((M.W || 0) * 1000);
    const S = M.S, model = (C.build3DH || C.build3D)(M), L = []; let id = 0;
    const E = (txt) => { L.push('#' + (++id) + '=' + txt + ';'); return '#' + id; };
    const ref = (a) => '(' + a.join(',') + ')';
    // en-tête, unités, contexte
    const org = E('IFCORGANIZATION($,' + str(S.projet && S.projet.bet ? S.projet.bet : 'KLE Ingénierie') + ',$,$,$)');
    const pers = E('IFCPERSON($,$,' + str('Bridge Composer') + ',$,$,$,$,$)');
    const po = E('IFCPERSONANDORGANIZATION(' + pers + ',' + org + ',$)');
    const app = E('IFCAPPLICATION(' + org + ',' + str('1.0') + ',' + str('BridgeAI Studios — Bridge Composer') + ',' + str('BridgeComposer') + ')');
    const oh = E('IFCOWNERHISTORY(' + po + ',' + app + ',$,.ADDED.,$,$,$,' + Math.floor(Date.now() / 1000) + ')');
    const u = [E('IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.)'), E('IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.)'), E('IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.)'), E('IFCSIUNIT(*,.PLANEANGLEUNIT.,$,.RADIAN.)')];
    const units = E('IFCUNITASSIGNMENT(' + ref(u) + ')');
    const o0 = E('IFCCARTESIANPOINT((0.,0.,0.))'), ax = E('IFCAXIS2PLACEMENT3D(' + o0 + ',$,$)');
    const ctx = E('IFCGEOMETRICREPRESENTATIONCONTEXT($,' + str('Model') + ',3,1.E-05,' + ax + ',$)');
    const body = E('IFCGEOMETRICREPRESENTATIONSUBCONTEXT(' + str('Body') + ',' + str('Model') + ',*,*,*,*,' + ctx + ',$,.MODEL_VIEW.,$)');
    const nom = (S.projet && (S.projet.nom || S.projet.ouvrage)) || 'Ouvrage';
    const proj = E('IFCPROJECT(' + str(guid()) + ',' + oh + ',' + str(nom) + ',' + str(S.projet && S.projet.ouvrage || '') + ',$,$,' + str(S.projet && S.projet.phase || '') + ',(' + ctx + '),' + units + ')');
    const plSite = E('IFCLOCALPLACEMENT($,' + ax + ')');
    const site = E('IFCSITE(' + str(guid()) + ',' + oh + ',' + str(S.projet && S.projet.lieu || 'Site') + ',$,$,' + plSite + ',$,$,.ELEMENT.,$,$,$,$,$)');
    const plBr = E('IFCLOCALPLACEMENT(' + plSite + ',' + ax + ')');
    const fam = M.T.famille, brType = fam === 'poutres' || fam === 'mixte' ? '.GIRDER.' : '.USERDEFINED.';
    const bridge = E('IFCBRIDGE(' + str(guid()) + ',' + oh + ',' + str(nom) + ',' + str(M.T.titre || M.T.nom) + ',' + str(M.hyb ? 'Pont hybride' : M.T.nom) + ',' + plBr + ',$,$,.ELEMENT.,' + brType + ')');
    E('IFCRELAGGREGATES(' + str(guid()) + ',' + oh + ',$,$,' + proj + ',(' + site + '))');
    E('IFCRELAGGREGATES(' + str(guid()) + ',' + oh + ',$,$,' + site + ',(' + bridge + '))');
    // parties d'ouvrage
    const mods = M.hyb || (M.modules && M.modules.length > 1 ? M.modules.map((m, k) => Object.assign({ k, T: M.T }, m)) : [{ k: 0, a: 0, b: M.xs.length - 1, x0: 0, x1: M.Ltot, T: M.T }]);
    const part = (name, type, desc) => { const pl = E('IFCLOCALPLACEMENT(' + plBr + ',' + ax + ')'); return { pl, id: E('IFCBRIDGEPART(' + str(guid()) + ',' + oh + ',' + str(name) + ',' + str(desc || '') + ',$,' + pl + ',$,$,.ELEMENT.,.LONGITUDINAL.,.' + type + '.)'), els: [] }; };
    const parts = {};
    mods.forEach((m) => { parts['deck' + m.k] = part(mods.length > 1 ? 'Tablier — module ' + (m.k + 1) : 'Tablier', mods.length > 1 ? 'DECK_SEGMENT' : 'SUPERSTRUCTURE', m.T.nom + ' — ' + (m.T.titre || '')); });
    M.supports.forEach((s) => { parts[s.id] = part(s.kind === 'culee' ? 'Culée ' + s.id : 'Pile ' + s.id, s.kind === 'culee' ? 'ABUTMENT' : 'PIER', 'H = ' + s.H.toFixed(2) + ' m'); });
    E('IFCRELAGGREGATES(' + str(guid()) + ',' + oh + ',$,$,' + bridge + ',' + ref(Object.keys(parts).map((k) => parts[k].id)) + ')');
    // matériaux
    const hyp = S.hyp || {}, mats = {};
    const matOf = (grp, cls) => { const nm = cls === 'IFCBEARING' ? 'Élastomère fretté' : grp === 'deck' ? (hyp.betonTab || 'C35/45') : grp === 'fond' ? (hyp.betonFond || hyp.betonApp || 'C30/37') : (hyp.betonApp || 'C30/37');
      if (!mats[nm]) mats[nm] = { id: E('IFCMATERIAL(' + str(nm) + ',$,' + str(cls === 'IFCBEARING' ? 'Elastomer' : 'Concrete') + ')'), els: [] }; return mats[nm]; };
    // regroupement des faces en éléments
    const supById = {}; M.supports.forEach((s) => { supById[s.id] = s; });
    const nearest = (x) => M.supports.reduce((a, s) => (Math.abs(s.x - x) < Math.abs(a.x - x) ? s : a), M.supports[0]);
    const modAt = (x) => mods.find((m) => x >= m.x0 - 1e-6 && x <= m.x1 + 1e-6) || (x < 0 ? mods[0] : mods[mods.length - 1]);
    const groups = new Map();
    model.faces.forEach((fc) => {
      const cx = fc.p.reduce((a, q) => a + q[0], 0) / fc.p.length;
      let sup = supById[fc.tag] || null;
      const cl = classify(fc, sup);
      if (cl[3] === 'app' && !sup) sup = nearest(cx);
      const host = cl[3] === 'deck' ? 'deck' + modAt(cx).k : sup ? sup.id : 'deck' + modAt(cx).k;
      const key = host + '|' + cl[0] + '|' + cl[1] + '|' + cl[2];
      if (!groups.has(key)) groups.set(key, { host, cl, sup, faces: [] });
      groups.get(key).faces.push(fc);
    });
    const pset = [];
    groups.forEach((g) => {
      const pts = new Map(), pid = (q) => { const k = q.map((v) => v.toFixed(4)).join(','); if (!pts.has(k)) pts.set(k, E('IFCCARTESIANPOINT((' + q.map(real).join(',') + '))')); return pts.get(k); };
      const faces = g.faces.filter((f) => f.p.length >= 3).map((f) => { const loop = E('IFCPOLYLOOP(' + ref(f.p.map(pid)) + ')'), bd = E('IFCFACEOUTERBOUND(' + loop + ',.T.)'); return E('IFCFACE((' + bd + '))'); });
      if (!faces.length) return;
      const sh = E('IFCOPENSHELL(' + ref(faces) + ')'), sm = E('IFCSHELLBASEDSURFACEMODEL((' + sh + '))');
      const rep = E('IFCSHAPEREPRESENTATION(' + body + ',' + str('Body') + ',' + str('SurfaceModel') + ',(' + sm + '))');
      const pds = E('IFCPRODUCTDEFINITIONSHAPE($,$,(' + rep + '))');
      const pl = E('IFCLOCALPLACEMENT(' + parts[g.host].pl + ',' + ax + ')');
      const [cls, pre, lab] = g.cl, name = (g.host.startsWith('deck') ? (mods.length > 1 ? 'M' + (+g.host.slice(4) + 1) + ' — ' : '') : g.host + ' — ') + lab;
      const extra = cls === 'IFCPILE' ? ',$' : '';
      const el = E(cls + '(' + str(guid()) + ',' + oh + ',' + str(name) + ',$,$,' + pl + ',' + pds + ',' + str(g.host) + ',.' + pre + '.' + extra + ')');
      parts[g.host].els.push(el); matOf(g.cl[3], cls).els.push(el);
      const v = volume(g.faces);
      const q = E('IFCQUANTITYVOLUME(' + str('NetVolume') + ',$,$,' + real(v) + ',$)');
      const qs = E('IFCELEMENTQUANTITY(' + str(guid()) + ',' + oh + ',' + str('Qto_BridgeComposer') + ',$,' + str('Volume calculé sur la géométrie facettée') + ',(' + q + '))');
      E('IFCRELDEFINESBYPROPERTIES(' + str(guid()) + ',' + oh + ',$,$,(' + el + '),' + qs + ')');
      pset.push([el, g.host]);
    });
    Object.keys(parts).forEach((k) => { if (parts[k].els.length) E('IFCRELCONTAINEDINSPATIALSTRUCTURE(' + str(guid()) + ',' + oh + ',$,$,' + ref(parts[k].els) + ',' + parts[k].id + ')'); });
    Object.keys(mats).forEach((k) => { if (mats[k].els.length) E('IFCRELASSOCIATESMATERIAL(' + str(guid()) + ',' + oh + ',$,$,' + ref(mats[k].els) + ',' + mats[k].id + ')'); });
    // propriétés de l'ouvrage (sur le pont)
    const pv = (n, v) => E('IFCPROPERTYSINGLEVALUE(' + str(n) + ',$,' + (typeof v === 'number' ? 'IFCLENGTHMEASURE(' + real(v) + ')' : 'IFCLABEL(' + str(v) + ')') + ',$)');
    const props = [pv('Type de tablier', M.hyb ? M.hyb.map((h) => h.T.nom).join(' + ') : M.T.nom), pv('Travées', M.S.travees.map((x) => x.toFixed(2)).join(' + ')),
      pv('Longueur entre culées', M.Ltot), pv('Largeur du tablier', M.W), pv('Modules', String((M.modules || []).length || 1)), pv('Logiciel', 'BridgeAI Studios — Bridge Composer')];
    const ps = E('IFCPROPERTYSET(' + str(guid()) + ',' + oh + ',' + str('BridgeComposer_Ouvrage') + ',$,' + ref(props) + ')');
    E('IFCRELDEFINESBYPROPERTIES(' + str(guid()) + ',' + oh + ',$,$,(' + bridge + '),' + ps + ')');
    const now = new Date().toISOString().slice(0, 19);
    const head = ['ISO-10303-21;', 'HEADER;', "FILE_DESCRIPTION(('ViewDefinition [ReferenceView]'),'2;1');",
      'FILE_NAME(' + str((meta.file || 'ouvrage') + '.ifc') + ",'" + now + "',(" + str('Bridge Composer') + '),(' + str('BridgeAI Studios') + "),'BridgeComposer IFC','BridgeAI Studios — Bridge Composer','');",
      "FILE_SCHEMA(('IFC4X3_ADD2'));", 'ENDSEC;', 'DATA;'];
    return head.concat(L, ['ENDSEC;', 'END-ISO-10303-21;']).join('\n') + '\n';
  }
  return { buildIFC };
});
