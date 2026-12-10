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
  function renderForm() {
    const open = {}; $$('#form details').forEach((el) => { open[el.dataset.g] = el.open; });
    $('#form').innerHTML = GROUPS.map((g, i) => {
      const fs = typeof g.f === 'function' ? g.f() : g.f, op = open[i] != null ? open[i] : g.open;
      return `<details data-g="${i}"${op ? ' open' : ''}><summary>${g.t}${g.sum ? `<i>${g.sum()}</i>` : ''}</summary><div class="fg">${fs.map(field).join('')}</div></details>`;
    }).join('');
  }
  function onChange(el, val) {
    const p = el.dataset.p, t = el.dataset.t;
    let v = t === 'bool' ? val === '1' : t === 'int' ? Math.round(+val) : +val;
    if (t !== 'bool' && !isFinite(v)) return;
    set(p, v);
    E = P.normalise(E);
    save();
    const structural = /tubes_auscultation\.n$|fagot$|actif$/.test(p);
    if (structural || el.closest('.seg')) renderForm(); else updateSums();
    run();
  }
  function updateSums() { GROUPS.forEach((g, i) => { if (g.sum) { const s = $(`#form details[data-g="${i}"] summary i`); if (s) s.textContent = g.sum(); } }); }
  $('#form').addEventListener('input', (e) => { if (e.target.matches('input,select')) onChange(e.target, e.target.value); });
  $('#form').addEventListener('click', (e) => { const b = e.target.closest('.seg button'); if (b) onChange(b.parentElement, b.dataset.v); });
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(E)); } catch (e) { /* stockage indisponible */ } };

  /* Onglets */
  $('#tabs').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    $$('#tabs button').forEach((x) => x.classList.toggle('on', x === b));
    $$('.pane').forEach((p) => { p.hidden = p.id !== b.dataset.p; });
  });

  let RES = null;
  const fr = P.fr;
  function run() {
    const r = RES = P.calc(E);
    $('#sub').textContent = 'D ' + fr(r.D) + ' m · L ' + fr(r.L) + ' m';
    $('#msgs').innerHTML = r.errs.map((m) => `<div class="e">✕ ${m}</div>`).join('') + r.warns.map((m) => `<div class="w">⚠ ${m}</div>`).join('') + r.oks.map((m) => `<div class="o">✓ ${m}</div>`).join('');
    if (r.errs.length) { $('#dElev').innerHTML = $('#dCoupe').innerHTML = ''; $('#kpis').innerHTML = ''; $('#tNom').innerHTML = ''; $('#tJson').textContent = JSON.stringify(r.json, null, 2); return; }
    $('#dElev').innerHTML = P.svg(r.scenes[0], { id: 'e' });
    $('#dCoupe').innerHTML = P.svg(r.scenes[1], { id: 'c' });
    $('#kpis').innerHTML = [['Aciers', fr(r.kgTot, 0), 'kg'], ['Béton', fr(r.Vb, 2), 'm³'], ['Ratio', fr(r.ratio, 0), 'kg/m³'], ['Cage', fr(r.Lt, 2), 'm · ' + r.nt + ' tronçon' + (r.nt > 1 ? 's' : '')], ['Galets', r.nGal, 'u']].map(([a, b, c]) => `<div class="kpi"><small>${a}</small><b>${b}<i>${c}</i></b></div>`).join('');
    const rc = Object.values(r.recap).sort((a, b) => a.phi - b.phi);
    $('#tNom').innerHTML = `<table class="nom"><thead><tr><th class="t" colspan="8">NOMENCLATURE DES ACIERS — PIEU Ø${fr(r.D)} L=${fr(r.L)}</th></tr><tr><th>Rep</th><th>Désignation</th><th>Façonnage</th><th>HA</th><th>Nombre</th><th>Long. unit. (m)</th><th>Long. totale (m)</th><th>Poids (kg)</th></tr></thead><tbody>`
      + r.reps.map((b) => `<tr><td class="r"><b>${b.rep}</b></td><td class="d">${b.des}</td><td>${P.forme(b)}</td><td>${b.phi}</td><td>${b.nb}</td><td>${fr(b.lu)}</td><td>${fr(b.nb * b.lu)}</td><td>${fr(b.kg, 1)}</td></tr>`).join('')
      + `</tbody><tfoot><tr><td colspan="7" style="text-align:right">Poids total</td><td>${fr(r.kgTot, 1)}</td></tr></tfoot></table>`
      + `<table class="nom"><thead><tr><th class="t" colspan="${rc.length + 2}">RÉCAPITULATIF</th></tr><tr><th></th>${rc.map((x) => `<th>HA${x.phi}</th>`).join('')}<th>Total</th></tr></thead><tbody>`
      + `<tr><td>Longueur (m)</td>${rc.map((x) => `<td>${fr(x.ml, 1)}</td>`).join('')}<td></td></tr><tr><td>Poids (kg)</td>${rc.map((x) => `<td>${fr(x.kg, 1)}</td>`).join('')}<td>${fr(r.kgTot, 1)}</td></tr>`
      + `<tr><td>Béton (m³)</td><td colspan="${rc.length}">${fr(r.Vb)}</td><td>${fr(r.ratio, 0)} kg/m³</td></tr></tbody></table>`
      + `<table class="nom"><thead><tr><th class="t" colspan="4">TUBES D'AUSCULTATION</th></tr><tr><th>Diamètre (mm)</th><th>Nombre</th><th>Long. unit. (m)</th><th>Long. totale (m)</th></tr></thead><tbody>`
      + Object.values(r.tubesRecap).map((t) => `<tr><td>${t.d}</td><td>${t.n}</td><td>${fr(r.lTube)}</td><td>${fr(t.ml, 1)}</td></tr>`).join('')
      + `</tbody></table><p style="font-size:11.5px;color:#5f6778">Galets d'écartement : ${r.nGal} (4 par niveau, un niveau tous les 3 m).</p>`;
    $('#tJson').textContent = JSON.stringify(r.json, null, 2);
  }

  /* Exports */
  const dl = (name, text, type) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); };
  const nom = () => 'PIEU_D' + fr(E.D).replace(',', '') + '_L' + fr(E.L).replace(',', '');
  $('#bJson').addEventListener('click', () => dl(nom() + '.json', JSON.stringify(RES.json, null, 2), 'application/json'));
  $('#bDxf').addEventListener('click', () => { if (RES && !RES.errs.length) dl(nom() + '.dxf', P.dxf(RES), 'application/dxf'); });
  $('#bPrint').addEventListener('click', () => window.print());
  $('#bImport').addEventListener('click', () => $('#fImport').click());
  $('#fImport').addEventListener('change', (e) => {
    const f = e.target.files[0]; if (!f) return;
    f.text().then((t) => { const j = JSON.parse(t); E = P.normalise(j.entrees || j); save(); renderForm(); run(); }).catch(() => alert('Fichier JSON illisible.'));
    e.target.value = '';
  });
  $('#bReset').addEventListener('click', () => { E = P.normalise(); save(); renderForm(); run(); });

  renderForm(); run();
})();
