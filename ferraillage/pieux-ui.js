/* BridgeAI Studios — Ferraillage des pieux : interface (saisie du bloc « entrees », vues, nomenclature, exports). */
(function () {
  'use strict';
  const P = window.PIEUX, $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
  const KEY = 'bai-pieux-entrees';
  let E;
  try { E = P.normalise(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch (e) { E = P.normalise(); }

  const get = (path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), E);
  const set = (path, v) => { const ks = path.split('.'), last = ks.pop(); const o = ks.reduce((a, k) => a[k], E); o[last] = v; };
  const HA = P.DIAMS.filter((d) => d >= 8);

  /* f(chemin, libellé, unité, type, options) — types : num, int, ha, bool, choix */
  const F = (p, l, u, t, o) => Object.assign({ p, l, u: u || '', t: t || 'num' }, o || {});
  const GROUPS = [
    { t: 'Pieu', open: true, f: [F('D', 'Diamètre D', 'm', 'num', { step: 0.05 }), F('L', 'Longueur L (sous semelle)', 'm', 'num', { step: 0.5 }), F('ep_semelle', 'Épaisseur semelle', 'm', 'num', { step: 0.05 }), F('enrobage_cm', 'Enrobage', 'cm', 'num', { step: 0.5 })] },
    { t: 'Tubes d\'auscultation', open: true, sum: () => E.tubes_auscultation.n + ' tube(s)', f: () => [F('tubes_auscultation.n', 'Nombre de tubes', '', 'int', { w: true })].concat(E.tubes_auscultation.liste.map((t, i) => F('tubes_auscultation.liste.' + i + '.diametre_mm', 'Diamètre ' + t.id, 'mm', 'int'))) },
    { t: 'Ferraillage vertical', open: true, sum: () => E.ferraillage_vertical.n_barres * (E.ferraillage_vertical.fagot ? E.ferraillage_vertical.barres_par_fagot : 1) + ' HA' + E.ferraillage_vertical.phi, f: () => [
      F('ferraillage_vertical.phi', 'Diamètre', '', 'ha'), F('ferraillage_vertical.n_barres', E.ferraillage_vertical.fagot ? 'Nombre de fagots' : 'Nombre de barres', '', 'int'),
      F('ferraillage_vertical.fagot', 'Fagots', '', 'bool'), F('ferraillage_vertical.barres_par_fagot', 'Barres par fagot', '', 'choix', { ch: [2, 3], off: !E.ferraillage_vertical.fagot }),
      F('ferraillage_vertical.recouvrement_alterne', 'Recouvrement alterné', '', 'bool')] },
    { t: 'Cerces', open: true, f: () => [
      F('cerces.dans_semelle.actif', 'Cerces dans la semelle', '', 'bool'),
      F('cerces.dans_semelle.phi', 'Semelle : diamètre', '', 'ha', { off: !E.cerces.dans_semelle.actif }), F('cerces.dans_semelle.n_cerces', 'Semelle : nombre', '', 'int', { off: !E.cerces.dans_semelle.actif }),
      F('cerces.partie_haute.phi', 'Haute : diamètre', '', 'ha'), F('cerces.partie_haute.esp_cm', 'Haute : espacement', 'cm', 'num', { step: 1 }), F('cerces.partie_haute.longueur_zone', 'Haute : longueur de zone', 'm', 'num', { step: 0.25, w: true }),
      F('cerces.partie_courante.phi', 'Courante : diamètre', '', 'ha'), F('cerces.partie_courante.esp_cm', 'Courante : espacement', 'cm', 'num', { step: 1 }),
      F('cerces.partie_basse.phi', 'Basse : diamètre', '', 'ha'), F('cerces.partie_basse.esp_cm', 'Basse : espacement', 'cm', 'num', { step: 1 }), F('cerces.partie_basse.longueur_zone', 'Basse : longueur de zone', 'm', 'num', { step: 0.25, w: true })] },
    { t: 'Cerces de montage', open: true, f: [F('cerces_montage.phi', 'Diamètre', '', 'ha'), F('cerces_montage.esp_m', 'Espacement', 'm', 'num', { step: 0.25 })] },
    { t: 'Crochets de levage', open: true, f: () => [F('crochets_levage.actif', 'Crochets de levage', '', 'bool'), F('crochets_levage.phi', 'Diamètre', '', 'ha', { off: !E.crochets_levage.actif }), F('crochets_levage.n', 'Nombre', '', 'int', { off: !E.crochets_levage.actif }), F('crochets_levage.longueur_dev', 'Longueur développée', 'm', 'num', { step: 0.05, off: !E.crochets_levage.actif, w: true })] },
    { t: 'Règles', open: false, f: [F('regles.recouvrement_long_phi', 'Recouvrement verticales', 'φ', 'int'), F('regles.recouvrement_cerces_phi', 'Recouvrement cerces', 'φ', 'int'), F('regles.L_max_barre_m', 'Longueur max. des barres', 'm', 'num', { step: 0.5 }), F('regles.tube_depassement_m', 'Tubes : dépassement', 'm', 'num', { step: 0.05 }), F('regles.tube_pied_m', 'Tubes : arrêt au-dessus pointe', 'm', 'num', { step: 0.05, w: true })] },
  ];

  function field(d) {
    const v = get(d.p), cls = 'f' + (d.w || d.t === 'bool' ? ' w' : '') + (d.off ? ' off' : '');
    if (d.t === 'bool') return `<div class="sw${d.off ? ' f off' : ''}"><span class="lbl">${d.l}</span><span class="seg" data-p="${d.p}" data-t="bool"><button type="button" data-v="0" class="${v ? '' : 'on'}">Non</button><button type="button" data-v="1" class="${v ? 'on' : ''}">Oui</button></span></div>`;
    if (d.t === 'choix') return `<div class="${cls}"><label>${d.l}</label><span class="seg" data-p="${d.p}" data-t="int">${d.ch.map((c) => `<button type="button" data-v="${c}" class="${+v === c ? 'on' : ''}">${c}</button>`).join('')}</span></div>`;
    if (d.t === 'ha') return `<div class="${cls}"><label>${d.l}</label><span class="num"><select data-p="${d.p}" data-t="int">${HA.map((h) => `<option value="${h}"${+v === h ? ' selected' : ''}>HA${h}</option>`).join('')}</select></span></div>`;
    return `<div class="${cls}"><label title="${d.l}">${d.l}</label><span class="num"><input type="number" data-p="${d.p}" data-t="${d.t}" value="${v}" step="${d.step || 1}" min="0"><span>${d.u}</span></span></div>`;
  }
  /* Saisie compacte : tout tient sans défilement */
  const inp = (p, u, step, off) => `<span class="num${off ? ' off' : ''}"><input type="number" data-p="${p}" data-t="${/n_cerces|\.n$|n_barres|diametre_mm|_phi$/.test(p) ? 'int' : 'num'}" value="${get(p)}" step="${step || 1}" min="0">${u ? `<span>${u}</span>` : ''}</span>`;
  const ha = (p, off) => { const tp = p.replace(/phi$/, 'type'), ty = get(tp) === 'DX' ? 'DX' : 'HA', cur = ty + get(p);
    return `<span class="num${off ? ' off' : ''}"><select data-p="${p}" data-t="hadx">${['HA', 'DX'].map((t) => `<optgroup label="${t === 'HA' ? 'Haute adhérence' : 'Acier doux'}">` + (t === 'HA' ? HA : HA.concat([30]).sort((a, b) => a - b)).map((h) => `<option value="${t}${h}"${cur === t + h ? ' selected' : ''}>${t}${h}</option>`).join('') + '</optgroup>').join('')}</select></span>`; };
  const seg = (p, opts, cur, t) => `<span class="seg" data-p="${p}" data-t="${t || 'int'}">${opts.map(([v, l]) => `<button type="button" data-v="${v}" class="${String(cur) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</span>`;
  const cell = (l, html, cls) => `<div class="f${cls ? ' ' + cls : ''}"><label>${l}</label>${html}</div>`;
  function renderForm() {
    const V = E.ferraillage_vertical, C = E.cerces, T = E.tubes_auscultation, H = E.crochets_levage, sO = !C.dans_semelle.actif, hO = !H.actif, zhO = C.partie_haute.actif === false, zbO = C.partie_basse.actif === false;
    const fag = V.fagot ? V.barres_par_fagot : 0;
    $('#form').innerHTML =
      `<div class="gt">Pieu</div><div class="g4">${cell('Diamètre D', inp('D', 'm', 0.05))}${cell('Longueur L', inp('L', 'm', 0.5))}${cell('Ép. semelle', inp('ep_semelle', 'm', 0.05))}${cell('Enrobage', inp('enrobage_cm', 'cm', 0.5))}</div>`
      + `<div class="gt">Tubes d'auscultation</div><div class="g4">${cell('Nombre', inp('tubes_auscultation.n', ''))}${T.liste.map((t, i) => cell('Ø ' + t.id, inp('tubes_auscultation.liste.' + i + '.diametre_mm', 'mm'))).join('')}</div>`
      + `<div class="gt">Ferraillage vertical</div><div class="g4">${cell('Diamètre', ha('ferraillage_vertical.phi'))}${cell(V.fagot ? 'Nb de fagots' : 'Nb de barres', inp('ferraillage_vertical.n_barres', ''))}${cell('Fagots', seg('fagot', [[0, 'Non'], [2, '2'], [3, '3']], fag, 'fagot'))}${cell('Recouv. alterné', seg('ferraillage_vertical.recouvrement_alterne', [[0, 'Non'], [1, 'Oui']], V.recouvrement_alterne ? 1 : 0, 'bool'))}</div>`
      + `<div class="gt">Cerces</div><table class="ct"><colgroup><col style="width:28%"><col style="width:22%"><col style="width:25%"><col style="width:25%"></colgroup><thead><tr><th>Zone</th><th>Diamètre</th><th>Espacement</th><th>Longueur / nombre</th></tr></thead><tbody>`
      + `<tr><td>Semelle ${seg('cerces.dans_semelle.actif', [[0, 'Non'], [1, 'Oui']], C.dans_semelle.actif ? 1 : 0, 'bool')}</td><td>${ha('cerces.dans_semelle.phi', sO)}</td><td></td><td>${inp('cerces.dans_semelle.n_cerces', 'u', 1, sO)}</td></tr>`
      + `<tr><td>Haute ${seg('cerces.partie_haute.actif', [[0, 'Non'], [1, 'Oui']], zhO ? 0 : 1, 'bool')}</td><td>${ha('cerces.partie_haute.phi', zhO)}</td><td>${inp('cerces.partie_haute.esp_cm', 'cm', 1, zhO)}</td><td>${inp('cerces.partie_haute.longueur_zone', 'm', 0.25, zhO)}</td></tr>`
      + `<tr><td>Courante</td><td>${ha('cerces.partie_courante.phi')}</td><td>${inp('cerces.partie_courante.esp_cm', 'cm')}</td><td class="auto">le reste</td></tr>`
      + `<tr><td>Basse ${seg('cerces.partie_basse.actif', [[0, 'Non'], [1, 'Oui']], zbO ? 0 : 1, 'bool')}</td><td>${ha('cerces.partie_basse.phi', zbO)}</td><td>${inp('cerces.partie_basse.esp_cm', 'cm', 1, zbO)}</td><td>${inp('cerces.partie_basse.longueur_zone', 'm', 0.25, zbO)}</td></tr></tbody></table>`
      + `<div class="g2c"><div><div class="gt">Cerces de montage</div><div class="g2">${cell('Diamètre', ha('cerces_montage.phi'))}${cell('Espacement', inp('cerces_montage.esp_m', 'm', 0.25))}</div></div>`
      + `<div><div class="gt">Crochets de levage ${seg('crochets_levage.actif', [[0, 'Non'], [1, 'Oui']], H.actif ? 1 : 0, 'bool')}</div><div class="g3">${cell('Diamètre', ha('crochets_levage.phi', hO))}${cell('Nombre', inp('crochets_levage.n', '', 1, hO))}${cell('L dév.', inp('crochets_levage.longueur_dev', 'm', 0.05, hO))}</div></div></div>`
      + `<details class="rg"><summary>Règles : recouvrements ${E.regles.recouvrement_long_phi}φ / ${E.regles.recouvrement_cerces_phi}φ · barres ≤ ${String(E.regles.L_max_barre_m).replace('.', ',')} m</summary><div class="g4">${cell('Recouv. vert.', inp('regles.recouvrement_long_phi', 'φ'))}${cell('Recouv. cerces', inp('regles.recouvrement_cerces_phi', 'φ'))}${cell('L max barre', inp('regles.L_max_barre_m', 'm', 0.5))}${cell('Tubes : dépass.', inp('regles.tube_depassement_m', 'm', 0.05))}${cell('Tubes : arrêt pointe', inp('regles.tube_pied_m', 'm', 0.05))}</div></details>`;
    const rg = $('#form details.rg'); if (rg && renderForm.rgOpen) rg.open = true;
    if (rg) rg.addEventListener('toggle', () => { renderForm.rgOpen = rg.open; });
  }
  function onChange(el, val) {
    const p = el.dataset.p, t = el.dataset.t;
    if (t === 'hadx') { set(p, +val.slice(2)); set(p.replace(/phi$/, 'type'), val.slice(0, 2)); E = P.normalise(E); save(); run(); return; }
    if (t === 'fagot') { E.ferraillage_vertical.fagot = +val > 0; if (+val > 0) E.ferraillage_vertical.barres_par_fagot = +val; save(); renderForm(); run(); return; }
    let v = t === 'bool' ? val === '1' : t === 'int' ? Math.round(+val) : +val;
    if (t !== 'bool' && !isFinite(v)) return;
    set(p, v);
    E = P.normalise(E);
    save();
    const structural = /tubes_auscultation\.n$|fagot$|actif$/.test(p);
    if (structural || el.closest('.seg')) renderForm();
    run();
  }
  $('#form').addEventListener('input', (e) => { if (e.target.matches('input,select')) onChange(e.target, e.target.value); });
  $('#form').addEventListener('click', (e) => { const b = e.target.closest('.seg button'); if (b) onChange(b.parentElement, b.dataset.v); });
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(E)); } catch (e) { /* stockage indisponible */ } };

  /* Onglets : planche entière ou une partie (élévation, coupes, nomenclature) */
  let VIEW = 'sheet';
  $('#tabs').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    VIEW = b.dataset.v; $$('#tabs button').forEach((x) => x.classList.toggle('on', x === b));
    $('#pJson').hidden = VIEW !== 'json'; $('#pSheet').hidden = VIEW === 'json'; drawSheet();
  });
  /* Options de planche et cartouche (champs communs aux plans du site) */
  const LS = { get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* stockage indisponible */ } } };
  const today = () => { const d = new Date(); return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + d.getFullYear(); };
  const OPT = LS.get('pieux.opt', { format: '', scale: '' });
  const META = Object.assign({ titre: 'PIEUX — FERRAILLAGE', nota: '' }, LS.get('pieux.meta', {}));
  const LOGOS = LS.get('coff.logos', {});
  $('#oFmt').value = OPT.format || ''; $('#oEch').value = OPT.scale || '';
  $('#oFmt').addEventListener('change', (e) => { OPT.format = e.target.value; LS.set('pieux.opt', OPT); run(); });
  $('#oEch').addEventListener('change', (e) => { OPT.scale = e.target.value; LS.set('pieux.opt', OPT); run(); });
  $('#bCart').addEventListener('click', () => {
    $('#cartF').innerHTML = `<label class="w3">Titre (au centre du cartouche)<textarea data-m="titre" rows="2">${META.titre || 'PIEUX — FERRAILLAGE'}</textarea></label>`
      + `<label class="w3">NOTA (5 lignes au plus ; vide = nota par défaut)<textarea data-m="nota" rows="5">${META.nota || ''}</textarea></label>`;
    $('#dlgCart').showModal();
  });
  $('#cartX').addEventListener('click', () => $('#dlgCart').close());
  $('#cartF').addEventListener('input', (e) => { const el = e.target; if (el.dataset.m) { META[el.dataset.m] = el.value; LS.set('pieux.meta', META); run(); } });
  const PIEUXNOTA = () => '';
  let PLAN = null;
  /* Mise en page (module commun du Composer) : déplacer les vues, leur échelle, les aligner, les tourner */
  const MST = { mise: { pieux: LS.get('pieux.mise', {}) }, get format() { return OPT.format || undefined; }, set format(v) { OPT.format = v || ''; } };
  let MEP = null;
  function drawSheet() {
    if (VIEW === 'json') return;
    if (!PLAN) { $('#dSheet').innerHTML = ''; if (MEP) MEP.bar(); return; }
    const reg = VIEW === 'sheet' ? null : PLAN.regions[VIEW];
    $('#dSheet').innerHTML = window.PIEUXPLAN.svg(PLAN, reg, 'preserveAspectRatio="xMidYMid meet"', VIEW === 'sheet');
    if (window.COMP && window.COMP.mepAttach && !MEP) MEP = window.COMP.mepAttach({ cont: $('#pSheet'), root: () => $('#dSheet > svg'), isSheet: () => VIEW === 'sheet', key: () => 'pieux', getS: () => MST, redraw: () => { LS.set('pieux.mise', MST.mise.pieux || {}); LS.set('pieux.opt', OPT); $('#oFmt').value = OPT.format || ''; run(); } });
    if (MEP) MEP.bar();
  }

  let RES = null;
  const fr = P.fr;
  function run() {
    const r = RES = P.calc(E);
    $('#sub').textContent = 'D ' + fr(r.D) + ' m · L ' + fr(r.L) + ' m';
    $('#msgs').innerHTML = r.errs.map((m) => `<div class="e">✕ ${m}</div>`).join('') + r.warns.map((m) => `<div class="w">⚠ ${m}</div>`).join('') + r.oks.map((m) => `<div class="o">✓ ${m}</div>`).join('');
    if (r.errs.length) { PLAN = null; drawSheet(); $('#kpis').innerHTML = ''; $('#tJson').textContent = JSON.stringify(r.json, null, 2); return; }
    PLAN = window.PIEUXPLAN.planche(r, META, OPT, LOGOS, (MST.mise && MST.mise.pieux) || {});
    drawSheet();
    $('#kpis').innerHTML = [['Aciers', fr(r.kgTot, 0), 'kg'], ['Béton', fr(r.Vb, 2), 'm³'], ['Ratio', fr(r.ratio, 0), 'kg/m³'], ['Cage', fr(r.Lt, 2), 'm · ' + r.nt + ' tronçon' + (r.nt > 1 ? 's' : '')], ['Planche', PLAN.f, '1/' + PLAN.s + ' – 1/' + PLAN.s2]].map(([a, b, c]) => `<div class="kpi"><small>${a}</small><b>${b}<i>${c}</i></b></div>`).join('');
    $('#tJson').textContent = JSON.stringify(r.json, null, 2);
  }

  /* Exports */
  const dl = (name, text, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); };
  const nom = () => 'PIEU_D' + fr(E.D).replace(',', '') + '_L' + fr(E.L).replace(',', '');
  $('#bJson').addEventListener('click', () => dl(nom() + '.json', JSON.stringify(RES.json, null, 2), 'application/json'));
  $('#bDxf').addEventListener('click', () => { if (PLAN) dl(nom() + '.dxf', window.PIEUXPLAN.dxf(PLAN), 'application/dxf'); });
  $('#bPrint').addEventListener('click', () => {
    if (!PLAN) return;
    const w = window.open('', '_blank'); if (!w) return;
    w.document.write(`<!DOCTYPE html><html><head><title>${nom()}</title><style>@page{size:${PLAN.FW}mm ${PLAN.FH}mm;margin:0}html,body{margin:0}svg{display:block;width:${PLAN.FW}mm;height:${PLAN.FH}mm}</style></head><body>${window.PIEUXPLAN.svg(PLAN, null, `width="${PLAN.FW}mm" height="${PLAN.FH}mm"`)}<script>onload=()=>setTimeout(()=>print(),300)<\/script></body></html>`);
    w.document.close();
  });
  $('#bImport').addEventListener('click', () => $('#fImport').click());
  $('#fImport').addEventListener('change', (e) => {
    const f = e.target.files[0]; if (!f) return;
    f.text().then((t) => { const j = JSON.parse(t); E = P.normalise(j.entrees || j); save(); renderForm(); run(); }).catch(() => alert('Fichier JSON illisible.'));
    e.target.value = '';
  });
  $('#bReset').addEventListener('click', () => { E = P.normalise(); save(); renderForm(); run(); });

  renderForm(); run();
})();
