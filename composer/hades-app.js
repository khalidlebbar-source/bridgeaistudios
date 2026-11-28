/* BridgeAI Studios — Bridge Composer : groupe de pieux sous semelle rigide (méthode HADÈS) — interface.
 * Données : appui importé du Composer (géométrie des fondations, descente de charges estimée) ou exemple KLE Tensift P1.
 * Sorties : efforts et déplacements en tête, profils, justifications, fichier de commandes HADÈS, note Excel. */
(function () {
  'use strict';
  const C = window.COMP, $ = (q) => document.querySelector(q), KEY = 'bas.hades.v1', IMP = 'bas.hades.import';
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const fx = (v, d) => (Number.isFinite(+v) ? (+v).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—');
  const f0 = (v) => fx(Math.round(v), 0), show = (v) => (v === 0 || v ? String(v).replace('.', ',') : '');
  const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
  const setPath = (o, p, v) => { const k = p.split('.'); let a = o; k.slice(0, -1).forEach((x) => { if (a[x] == null || typeof a[x] !== 'object') a[x] = {}; a = a[x]; }); a[k[k.length - 1]] = v; };
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const CATS = [['ELU', 'ELU fondamental'], ['ELA', 'ELA (séisme)'], ['RARE', 'ELS rare'], ['QP', 'ELS quasi permanent']];

  let imp = null;
  try { const q = new URLSearchParams(location.search); if (q.get('import')) imp = JSON.parse(localStorage.getItem(IMP) || 'null'); } catch (e) { imp = null; }
  let S = null;
  if (imp && imp.appuis && imp.appuis.length) S = clone(imp.appuis[Math.max(0, imp.sel || 0)].P);
  if (!S) { try { const t = localStorage.getItem(KEY); S = t ? JSON.parse(t) : null; } catch (e) { S = null; } }
  if (!S) S = C.hadesDefaults();
  let R = null, view = 'donnees', pc = { combo: 0, pile: 0 };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* stockage indisponible */ } };
  const slug = () => (S.nom || 'appui').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'appui';
  function download(name, data, type) { const u = URL.createObjectURL(new Blob([data], { type })), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(u); a.remove(); }, 500); }

  function compute() {
    try { R = C.hadesSolve(S); } catch (e) { R = { err: e.message }; }
    save();
  }

  /* ───────── Panneau de contrôle ───────── */
  const num = (label, path, unit, note) => `<tr><td>${label}</td><td class="v"><input type="text" inputmode="decimal" data-k="${path}" value="${esc(show(getPath(S, path)))}" aria-label="${esc(label)}"></td><td class="u">${unit || ''}</td></tr>` + (note ? `<tr class="note"><td colspan="3">${note}</td></tr>` : '');
  const sel = (label, path, opts) => { const v = String(getPath(S, path)); return `<tr><td>${label}</td><td class="v" colspan="2"><select data-k="${path}" data-sel="1" aria-label="${esc(label)}">${opts.map(([a, t]) => `<option value="${a}"${String(a) === v ? ' selected' : ''}>${t}</option>`).join('')}</select></td></tr>`; };
  const chk = (label, path) => `<tr><td>${label}</td><td class="v" colspan="2"><input type="checkbox" data-k="${path}" data-chk="1"${getPath(S, path) ? ' checked' : ''}></td></tr>`;
  const txt = (label, path) => `<tr><td>${label}</td><td class="v" colspan="2"><input type="text" data-k="${path}" data-txt="1" value="${esc(getPath(S, path) || '')}"></td></tr>`;
  const sec = (t, body, open) => `<details class="pcs"${open === false ? '' : ' open'}><summary>${t}</summary><table class="pg"><tbody>${body}</tbody></table></details>`;
  function renderPC() {
    const np = C.hadesPiles(S).length, mat = { Ei: 11000 * Math.cbrt(S.fc), Ev: 3700 * Math.cbrt(S.fc) };
    let h = `<div class="pch"><b>GROUPE DE PIEUX — HADÈS</b><small>${esc(S.nom)} · ${np} pieux Ø ${fx(S.D, 2)} m, L ${fx(S.L, 2)} m</small></div>`;
    if (imp && imp.appuis && imp.appuis.length > 1) {
      h += `<details class="pcs" open><summary>Appuis importés du Composer</summary><div class="mods">` + imp.appuis.map((a, i) => `<button type="button" data-imp="${i}"${(imp.sel || 0) === i ? ' style="border-color:var(--acc)"' : ''}>${esc(a.id)}<small>${a.P.grille.nx * a.P.grille.ny} pieux Ø ${fx(a.P.D, 2)}</small></button>`).join('') + '</div></details>';
    }
    if (R && R.warn) h += R.warn.map((w) => `<div class="warn">${esc(w)}</div>`).join('');
    if (S.avert) h += S.avert.map((w) => `<div class="warn">${esc(w)}</div>`).join('');
    h += sec('Appui', txt('Désignation', 'nom'));
    h += sec('Pieux', num('Diamètre B', 'D', 'm') + num('Longueur', 'L', 'm')
      + num('Pieux sens X', 'grille.nx', 'u') + num('Entraxe sens X', 'grille.ex', 'm') + num('Pieux sens Y', 'grille.ny', 'u') + num('Entraxe sens Y', 'grille.ey', 'm')
      + num('Semelle sens X', 'grille.Lx', 'm') + num('Semelle sens Y', 'grille.Ly', 'm', 'Origine au centre de la sous-face de la semelle ; Z descendant (convention HADÈS).'));
    h += sec('Liaisons et discrétisation', sel('Tête', 'tete', [['encastre', 'Encastrée dans la semelle'], ['articule', 'Articulée']]) + sel('Pied', 'pied', [['libre', 'Libre'], ['articule', 'Articulé'], ['encastre', 'Encastré']])
      + num('Pas de discrétisation', 'pas', 'm') + num('Sous-éléments par pas', 'nsub', '', 'Chaque pas HADÈS est subdivisé en éléments de poutre (solution quasi exacte du tronçon).'));
    h += sec('Béton des pieux', num('fc (après rabattement)', 'fc', 'MPa') + chk('Béton fissuré', 'fissure') + num('fe', 'fe', 'MPa') + num('Enrobage', 'enrob', 'm')
      + `<tr class="note"><td colspan="3">Ei = 11 000·fc<sup>1/3</sup> = ${f0(mat.Ei)} MPa ; Ev = 3 700·fc<sup>1/3</sup> = ${f0(mat.Ev)} MPa.</td></tr>`);
    h += sec('Capacité du sol (par pieu)', num('Qu (charge limite)', 'cap.Qu', 'kN') + num('Qtu (traction limite)', 'cap.Qtu', 'kN') + num('Qc (fluage)', 'cap.Qc', 'kN') + num('Qtc (fluage, traction)', 'cap.Qtc', 'kN')
      + num('Frottement négatif Gsn', 'Gsn', 'kN', 'Fascicule 62-V : Qu = Qpu + Qsu ; Qc = 0,5 Qpu + 0,7 Qsu ; Qtu = Qsu ; Qtc = 0,7 Qsu.'));
    h += sec('Critères', num('Flèche limite en tête (ELS rare)', 'flecheLim', 'mm') + num('Pourcentage minimal d’acier', 'pctMin', '%', 'KLE / RPOA en zone sismique : 1 % ; fascicule 62-V : 0,5 %.'), false);
    $('#pc').innerHTML = h;
  }

  /* ───────── Barre ───────── */
  function renderBar() {
    const T = [['donnees', 'Sol et combinaisons'], ['res', 'Résultats'], ['prof', 'Profils le long des pieux'], ['just', 'Justifications']];
    $('#bar').innerHTML = T.map(([k, l]) => `<button type="button" class="mtab${view === k ? ' on' : ''}" data-view="${k}">${l}</button>`).join('')
      + '<span class="sp"></span><button type="button" class="btn" data-cmd="tensift" title="Pile P1 du viaduc sur l’oued Tensift (KLE / UNIVERSBAT)">Exemple Tensift P1</button> '
      + '<button type="button" class="btn" data-cmd="open">Ouvrir</button> <button type="button" class="btn" data-cmd="save">Enregistrer</button> '
      + '<button type="button" class="btn" data-cmd="cmdN" title="Fichier de commandes HADÈS (ELU, ELS)">HADÈS ELU/ELS</button> <button type="button" class="btn" data-cmd="cmdS" title="Fichier de commandes HADÈS (séisme)">HADÈS séisme</button> '
      + '<button type="button" class="btn p" data-cmd="xls">Note Excel</button>';
  }

  /* ───────── Onglet données ───────── */
  function planSVG() {
    const ps = C.hadesPiles(S), g = S.grille, W = 300, Hh = 300;
    const ext = Math.max(g.Lx || 1, g.Ly || 1, ...ps.map((p) => 2 * Math.abs(p.x) + S.D), ...ps.map((p) => 2 * Math.abs(p.y) + S.D)) * 1.25;
    const k = (W - 40) / ext, cx = W / 2, cy = Hh / 2, X = (x) => cx + x * k, Y = (y) => cy - y * k;
    const res = R && R.res && R.res[pc.combo];
    let s = `<svg viewBox="0 0 ${W} ${Hh}" width="${W}" height="${Hh}" role="img" aria-label="Vue en plan du groupe de pieux">`;
    s += `<rect x="${X(-g.Lx / 2)}" y="${Y(g.Ly / 2)}" width="${g.Lx * k}" height="${g.Ly * k}" fill="#eef1f5" stroke="#5d6676"/>`;
    s += `<line x1="${X(-ext / 2)}" y1="${cy}" x2="${X(ext / 2) - 4}" y2="${cy}" stroke="#1f5fd1" stroke-dasharray="6 3 1 3"/><text x="${X(ext / 2) - 2}" y="${cy - 4}" font-size="11" fill="#1f5fd1" text-anchor="end">X</text>`;
    s += `<line x1="${cx}" y1="${Y(-ext / 2)}" x2="${cx}" y2="${Y(ext / 2) + 4}" stroke="#1f5fd1" stroke-dasharray="6 3 1 3"/><text x="${cx + 5}" y="${Y(ext / 2) + 12}" font-size="11" fill="#1f5fd1">Y</text>`;
    ps.forEach((p, i) => {
      const h = res && res.heads[i];
      s += `<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="${S.D / 2 * k}" fill="#fff" stroke="#1b2230" stroke-width="1.3"/><text x="${X(p.x)}" y="${Y(p.y) + 4}" font-size="11" text-anchor="middle" font-weight="700">${i + 1}</text>`;
      if (h) s += `<text x="${X(p.x)}" y="${Y(p.y) + S.D / 2 * k + 12}" font-size="10" text-anchor="middle" fill="#174aa6">${f0(h.N)} kN</text>`;
    });
    return s + '</svg>';
  }
  function donneesHTML() {
    let h = '<div class="doc"><h3>Données de calcul</h3><p class="hint">Convention HADÈS : Z vertical descendant, origine au centre de la sous-face de la semelle ; Fx &gt; 0 produit My &lt; 0, Fy &gt; 0 produit Mx &gt; 0. Efforts à la base de la semelle, en kN et kN·m.</p>';
    h += '<div class="flex2"><div><h4>Stratigraphie et lois de réaction <small>modules en kN/m³ (HADÈS fait le produit par B), palier Pl en kPa</small></h4>'
      + '<table class="t sol"><thead><tr><th>Couche</th><th>Épaisseur (m)</th><th>K différé</th><th>K instantané</th><th>K sismique</th><th>Pl (kPa)</th><th>EM (MPa)</th><th>α</th><th></th></tr></thead><tbody>';
    S.sol.forEach((c, i) => {
      h += `<tr><td class="l"><input class="nm" data-k="sol.${i}.nom" data-txt="1" value="${esc(c.nom || 'Couche ' + (i + 1))}"></td>` + ['e', 'kv', 'ki', 'ks', 'pl'].map((k) => `<td><input data-k="sol.${i}.${k}" value="${esc(show(c[k]))}"></td>`).join('')
        + `<td><input data-k="sol.${i}.EM" value="${esc(show(c.EM))}" title="Module pressiométrique : remplit K différé (fascicule 62-V, annexe C5), K instantané = 2 × K différé"></td><td><input data-k="sol.${i}.alpha" value="${esc(show(c.alpha))}" style="width:46px"></td>`
        + `<td><button type="button" class="mini" data-cmd="kpress" data-arg="${i}" title="Calculer les modules à partir de EM et α">EM→K</button> <button type="button" class="mini" data-cmd="delSol" data-arg="${i}" title="Supprimer la couche">×</button></td></tr>`;
    });
    h += '</tbody></table><button type="button" class="mini" data-cmd="addSol">+ couche</button> <span class="hint">B·kf = 12 EM / [4/3 · B0/B · (2,65 B/B0)<sup>α</sup> + α], B0 = 0,60 m ; K instantané = 2 K différé (AFFV = 2).</span></div>'
      + '<div style="flex:0 0 300px;min-width:300px"><h4>Vue en plan <small>N en tête, combinaison affichée</small></h4>' + planSVG() + '</div></div>';
    h += '<h4>Combinaisons à la base de la semelle <small>part différée (modules de longue durée, Ev) + part instantanée ou sismique (incrément, modules de courte durée, Ei)</small></h4>'
      + '<table class="t"><thead><tr><th class="l" rowspan="2">Combinaison</th><th rowspan="2">État</th><th colspan="5">Part différée</th><th colspan="5">Part instantanée ou sismique</th><th rowspan="2"></th></tr><tr>'
      + ['Fx', 'Fy', 'N', 'Mx', 'My', 'Fx', 'Fy', 'N', 'Mx', 'My'].map((t) => `<th>${t}</th>`).join('') + '</tr></thead><tbody>';
    S.combos.forEach((c, i) => {
      h += `<tr><td class="l"><input class="nm" data-k="combos.${i}.nom" data-txt="1" value="${esc(c.nom)}"></td><td><select data-k="combos.${i}.cat" data-sel="1">${CATS.map(([k, l]) => `<option value="${k}"${c.cat === k ? ' selected' : ''}>${l}</option>`).join('')}</select></td>`
        + [0, 1, 2, 3, 4].map((j) => `<td><input data-k="combos.${i}.d.${j}" value="${esc(show(c.d[j]))}"></td>`).join('')
        + [0, 1, 2, 3, 4].map((j) => `<td><input data-k="combos.${i}.i.${j}" value="${esc(show(c.i[j]))}"></td>`).join('')
        + `<td><button type="button" class="mini" data-cmd="dupC" data-arg="${i}" title="Dupliquer">⧉</button> <button type="button" class="mini" data-cmd="delC" data-arg="${i}" title="Supprimer">×</button></td></tr>`;
    });
    h += '</tbody></table><button type="button" class="mini" data-cmd="addC">+ combinaison</button></div>';
    return h;
  }

  /* ───────── Résultats ───────── */
  function resHTML() {
    if (!R || R.err) return `<div class="doc"><p class="warn">${esc(R ? R.err : 'Calcul indisponible')}</p></div>`;
    const np = R.piles.length, ref = S.ref || null;
    let h = `<div class="doc"><h3>Résultats — ${esc(S.nom)}</h3><p class="hint">Efforts en tête des pieux (N), moments maximaux le long du fût dans chaque plan, efforts tranchants et déplacements en tête. Semelle infiniment rigide, sol élastoplastique, superposition différé + instantané.</p>`;
    h += '<h4>1. Efforts normaux en tête des pieux <small>kN, compression positive</small></h4><table class="t"><thead><tr><th class="l">Combinaison</th>' + R.piles.map((_, i) => `<th>N${i + 1}</th>`).join('') + '<th>Nmin</th><th>Nmax</th><th>Itérations</th></tr></thead><tbody>';
    let cat = '';
    R.res.forEach((r) => {
      if (r.cat !== cat) { cat = r.cat; h += `<tr class="cat"><td colspan="${np + 4}">${(CATS.find((c) => c[0] === cat) || [0, cat])[1]}</td></tr>`; }
      const N = r.heads.map((x) => x.N);
      h += `<tr><td class="l">${esc(r.nom)}</td>${N.map((v) => `<td>${f0(v)}</td>`).join('')}<td>${f0(Math.min(...N))}</td><td><b>${f0(Math.max(...N))}</b></td><td class="ec">${r.it[0]} + ${r.it[1]}${r.plast[0] + r.plast[1] ? ' · plastif.' : ''}</td></tr>`;
    });
    h += '</tbody></table><h4>2. Moments, efforts tranchants et déplacements <small>maximum sur les pieux</small></h4><table class="t"><thead><tr><th class="l">Combinaison</th><th>Mx (kN·m)</th><th>My (kN·m)</th><th>Tx (kN)</th><th>Ty (kN)</th><th>Dx (mm)</th><th>Dy (mm)</th><th>Profondeur Mmax (m)</th><th>Semelle : u, v (mm) · ωx, ωy (mrad)</th></tr></thead><tbody>';
    cat = '';
    R.res.forEach((r) => {
      if (r.cat !== cat) { cat = r.cat; h += `<tr class="cat"><td colspan="9">${(CATS.find((c) => c[0] === cat) || [0, cat])[1]}</td></tr>`; }
      const mx = (k) => Math.max(...r.heads.map((x) => Math.abs(x[k])));
      const hz = r.heads.reduce((a, b) => (Math.hypot(b.Mx, b.My) > Math.hypot(a.Mx, a.My) ? b : a));
      h += `<tr><td class="l">${esc(r.nom)}</td><td>${f0(mx('Mx'))}</td><td>${f0(mx('My'))}</td><td>${f0(mx('Tx'))}</td><td>${f0(mx('Ty'))}</td><td>${fx(mx('Dx'), 2)}</td><td>${fx(mx('Dy'), 2)}</td><td>${fx(hz.zMx, 1)} / ${fx(hz.zMy, 1)}</td>`
        + `<td class="ec">${fx(r.cap[0] * 1000, 2)} ; ${fx(r.cap[1] * 1000, 2)} · ${fx(r.cap[3] * 1000, 3)} ; ${fx(r.cap[4] * 1000, 3)}</td></tr>`;
    });
    h += '</tbody></table>';
    if (ref && R.res.some((r) => ref[r.nom])) {
      h += '<h4>Comparaison avec le logiciel HADÈS <small>résultats de la note KLE (fichier HADES-TENSIFT-P1.xls)</small></h4><table class="t"><thead><tr><th class="l">Combinaison</th><th>Nmin</th><th>Nmax</th><th>Mx</th><th>My</th><th>Tx</th><th>Ty</th><th>Dx</th><th>Dy</th><th>Écart max</th></tr></thead><tbody>';
      let gmax = 0;
      R.res.forEach((r) => {
        const f = ref[r.nom]; if (!f) return;
        const N = r.heads.map((x) => x.N), mx = (k) => Math.max(...r.heads.map((x) => Math.abs(x[k])));
        const a = [Math.min(...N), Math.max(...N), mx('Mx'), mx('My'), mx('Tx'), mx('Ty'), mx('Dx'), mx('Dy')];
        const b = [Math.min(...f.N), Math.max(...f.N), f.M[0], f.M[1], f.T[0], f.T[1], f.D[0], f.D[1]];
        let e = 0;
        a.forEach((v, i) => { if (i < 6) e = Math.max(e, Math.abs(v - b[i]) / Math.max(Math.abs(b[i]), 50)); });
        gmax = Math.max(gmax, e);
        h += `<tr><td class="l">${esc(r.nom)}</td>` + a.map((v, i) => `<td>${i >= 6 ? fx(v, 2) : f0(v)}<br><span class="ec">${i >= 6 ? fx(b[i], 1) : f0(b[i])}</span></td>`).join('') + `<td class="${e < 0.03 ? 'ok' : 'ko'}">${fx(100 * e, 1)} %</td></tr>`;
      });
      h += `</tbody></table><p class="hint">En petit : valeurs HADÈS. Écart max rapporté à la valeur HADÈS (efforts ; plancher 50 kN pour les petites valeurs) : <b>${fx(100 * gmax, 1)} %</b>. Les déplacements HADÈS sont arrondis au dixième de mm.</p>`;
    }
    return h + '</div>';
  }

  /* ───────── Profils ───────── */
  function chart(title, unit, z, series, L, lim) {
    const W = 250, H = 360, ml = 38, mr = 10, mt = 26, mb = 26;
    const vs = Math.max(1e-9, ...series.flatMap((s) => s.v.map((v) => Math.abs(v))));
    if (lim && Math.abs(lim) > 2.5 * vs) lim = 0; /* palier hors d'échelle : non tracé */
    const vmax = Math.max(vs, lim ? Math.abs(lim) : 0) * 1.1;
    const X = (v) => ml + (W - ml - mr) / 2 + v / vmax * (W - ml - mr) / 2, Y = (zz) => mt + zz / L * (H - mt - mb);
    let s = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(title)}"><text x="${W / 2}" y="15" text-anchor="middle" font-size="12" font-weight="600">${esc(title)}</text>`;
    for (let k = 0; k <= L; k += Math.max(1, Math.round(L / 10))) s += `<line x1="${ml}" x2="${W - mr}" y1="${Y(k)}" y2="${Y(k)}" stroke="#eceef2"/><text x="${ml - 4}" y="${Y(k) + 3}" font-size="9" text-anchor="end" fill="#5d6676">${k}</text>`;
    s += `<line x1="${X(0)}" x2="${X(0)}" y1="${mt}" y2="${H - mb}" stroke="#9aa3b2"/>`;
    [-vmax / 1.1, vmax / 1.1].forEach((v) => { s += `<text x="${X(v)}" y="${H - 10}" font-size="9" text-anchor="middle" fill="#5d6676">${fx(v, Math.abs(v) < 10 ? 2 : 0)}</text>`; });
    if (lim) [-lim, lim].forEach((v) => { s += `<line x1="${X(v)}" x2="${X(v)}" y1="${mt}" y2="${H - mb}" stroke="#c5221f" stroke-dasharray="3 3" opacity=".6"/>`; });
    series.forEach((se) => { s += `<polyline fill="none" stroke="${se.c}" stroke-width="1.6" points="${z.map((zz, i) => X(se.v[i]).toFixed(1) + ',' + Y(zz).toFixed(1)).join(' ')}"/>`; });
    s += `<text x="${W - mr}" y="15" font-size="9" text-anchor="end" fill="#5d6676">${unit}</text>`;
    s += series.map((se, i) => `<text x="${ml + 4 + i * 70}" y="${mt + 10}" font-size="10" fill="${se.c}" font-weight="600">${se.n}</text>`).join('');
    return s + '</svg>';
  }
  function profHTML() {
    if (!R || R.err) return `<div class="doc"><p class="warn">${esc(R ? R.err : '')}</p></div>`;
    const r = R.res[Math.min(pc.combo, R.res.length - 1)], h0 = r.heads[Math.min(pc.pile, r.heads.length - 1)], pr = h0.prof, z = pr.map((p) => p.z), L = R.piles[h0.n - 1].L;
    const plB = (zz) => { let t = 0; for (const c of S.sol) { t += c.e; if (zz < t) return c.pl * S.D; } return S.sol[S.sol.length - 1].pl * S.D; };
    let h = `<div class="doc"><h3>Profils le long du pieu</h3><div class="row"><label>Combinaison <select data-pc="combo">${R.res.map((x, i) => `<option value="${i}"${i === pc.combo ? ' selected' : ''}>${esc(x.nom)}</option>`).join('')}</select></label>`
      + `<label>Pieu <select data-pc="pile">${r.heads.map((x, i) => `<option value="${i}"${i === pc.pile ? ' selected' : ''}>Pieu ${i + 1} (${fx(x.x, 2)} ; ${fx(x.y, 2)})</option>`).join('')}</select></label>`
      + `<span class="hint">N = ${f0(h0.N)} kN · Mmax = ${f0(h0.Mmax)} kN·m · déplacement en tête ${fx(h0.Dx, 2)} / ${fx(h0.Dy, 2)} mm</span></div><div class="charts">`;
    h += chart('Déplacement', 'mm', z, [{ n: 'dx', c: '#1f5fd1', v: pr.map((p) => p.dx * 1000) }, { n: 'dy', c: '#d97706', v: pr.map((p) => p.dy * 1000) }], L);
    h += chart('Moment fléchissant', 'kN·m', z, [{ n: 'My', c: '#1f5fd1', v: pr.map((p) => p.My) }, { n: 'Mx', c: '#d97706', v: pr.map((p) => p.Mx) }], L);
    h += chart('Effort tranchant', 'kN', z, [{ n: 'Tx', c: '#1f5fd1', v: pr.map((p) => p.Tx) }, { n: 'Ty', c: '#d97706', v: pr.map((p) => p.Ty) }], L);
    h += chart('Réaction du sol', 'kN/m', z, [{ n: 'px', c: '#1f5fd1', v: pr.map((p) => p.px) }, { n: 'py', c: '#d97706', v: pr.map((p) => p.py) }], L, Math.max(...z.map(plB)));
    return h + '</div><p class="hint">Profondeur depuis la tête du pieu (m). En pointillé rouge : palier plastique Pl·B (tracé lorsqu’il est à l’échelle des réactions). Profils = différé + incrément instantané.</p></div>';
  }

  /* ───────── Justifications ───────── */
  const okc = (b) => `<td class="${b ? 'ok' : 'ko'}">${b ? 'OK' : 'NON'}</td>`;
  function justHTML() {
    if (!R || R.err) return `<div class="doc"><p class="warn">${esc(R ? R.err : '')}</p></div>`;
    const J = R.just, cap = S.cap;
    let h = `<div class="doc"><div class="row" style="justify-content:space-between"><h3>Justifications des pieux — ${esc(S.nom)}</h3><span class="verdict ${J.ok ? 'ok' : 'ko'}">${J.ok ? 'Toutes les vérifications sont satisfaites' : 'Vérification non satisfaite'}</span></div>`;
    h += '<h4>A. Capacité du sol <small>par pieu, fascicule 62-V</small></h4><table class="t"><thead><tr><th class="l">État</th><th>Traction : Qmin</th><th></th><th>Compression : Qmax</th><th></th></tr></thead><tbody>'
      + Object.entries(C.HADES_LIM).map(([k, L]) => `<tr><td class="l">${L.lab}</td><td class="l">${L.ftmin}</td><td>${f0(L.tmin(cap))}</td><td class="l">${L.fcmax}</td><td>${f0(L.cmax(cap))}</td></tr>`).join('') + '</tbody></table>';
    h += '<h4>B. Vérification de la portance <small>kN</small></h4><table class="t"><thead><tr><th class="l">Combinaison</th><th>Nmin</th><th>Limite</th><th>Traction</th><th>Nmax</th><th>Limite</th><th>Compression</th></tr></thead><tbody>'
      + J.port.map((p) => `<tr><td class="l">${esc(p.nom)}</td><td>${f0(p.Nmin)}</td><td>${f0(p.tl)}</td>${okc(p.okT)}<td>${f0(p.Nmax)}</td><td>${f0(p.cl)}</td>${okc(p.okC)}</tr>`).join('') + '</tbody></table>';
    h += '<h4>C. Compression moyenne du béton <small>≤ 0,3 fc</small></h4><table class="t"><thead><tr><th class="l">Cas</th><th>Nmax (kN)</th><th>Aire (m²)</th><th>σ moy (MPa)</th><th>Limite (MPa)</th><th></th></tr></thead><tbody>'
      + J.compr.map((c) => `<tr><td class="l">${c.lab}</td><td>${f0(c.N)}</td><td>${fx(c.A, 3)}</td><td>${fx(c.s, 2)}</td><td>${fx(c.lim, 2)}</td>${okc(c.ok)}</tr>`).join('') + '</tbody></table>';
    h += '<h4>D. Flexion composée <small>tenseur N, M = √(Mx² + My²) — moments maximaux le long du fût</small></h4><table class="t"><thead><tr><th class="l">Combinaison</th><th>Nmax (kN)</th><th>Nmin (kN)</th><th>Mx (kN·m)</th><th>My (kN·m)</th><th>M (kN·m)</th></tr></thead><tbody>'
      + J.flex.map((f) => `<tr><td class="l">${esc(f.nom)}</td><td>${f0(f.Nmax)}</td><td>${f0(f.Nmin)}</td><td>${f0(f.Mx)}</td><td>${f0(f.My)}</td><td><b>${f0(f.M)}</b></td></tr>`).join('') + '</tbody></table>';
    const F = J.ferr;
    h += `<div class="kp"><div><span>Acier requis (ELU, ELA)</span><b>${Number.isFinite(F.Areq) ? fx(F.Areq, 1) + ' cm²' : 'section insuffisante'}</b><span>${F.crit ? 'combinaison ' + esc(F.crit) : 'section non armée suffisante'}</span></div>`
      + `<div><span>Minimum (${fx(S.pctMin, 1)} % de la section)</span><b>${fx(F.Amin, 1)} cm²</b></div><div><span>Retenu</span><b>${F.retenu}</b><span>${fx(F.Aret, 1)} cm² · ${fx(F.pct, 2)} %</span></div></div>`
      + '<p class="hint">Section circulaire, diagramme rectangulaire (0,8 y ; 0,85 fc/γb), aciers en couronne 500/γs, εbu = 3,5 ‰ ; γb = 1,5 / γs = 1,15 (ELU), γb = 1,15 / γs = 1,0 (ELA).</p>';
    h += `<h4>E. Cisaillement <small>τu = T / (b0·d), b0·d = 0,7·B·d, d = ${fx(J.d, 2)} m ; ft = ${fx(J.ft, 2)} MPa</small></h4><table class="t"><thead><tr><th class="l">Combinaison</th><th>T (kN)</th><th>τu (MPa)</th><th>τu lim (MPa)</th><th></th><th>At/St calculé (cm²/m)</th><th>At/St retenu (cm²/m)</th></tr></thead><tbody>`
      + J.cis.map((c) => `<tr><td class="l">${esc(c.nom)}</td><td>${f0(c.T)}</td><td>${fx(c.tu, 2)}</td><td>${fx(c.lim, 2)}</td>${okc(c.ok)}<td>${fx(c.atst, 2)}</td><td>${fx(c.at, 2)}</td></tr>`).join('') + '</tbody></table>'
      + '<p class="hint">τu lim = 0,15 fc/γb (ELU, fissuration préjudiciable) ; 0,20 fc/1,30 (ELA). Minimum 0,4·b0/fe. Les minima sismiques (cerces de la zone critique) restent à vérifier selon le RPOA.</p>';
    h += '<h4>F. Flèche en tête des pieux <small>ELS rare</small></h4><table class="t"><thead><tr><th class="l">Combinaison</th><th>Dx (mm)</th><th>Dy (mm)</th><th>D (mm)</th><th>Limite (mm)</th><th></th></tr></thead><tbody>'
      + J.fle.map((f) => `<tr><td class="l">${esc(f.nom)}</td><td>${fx(f.Dx, 2)}</td><td>${fx(f.Dy, 2)}</td><td>${fx(f.D, 2)}</td><td>${fx(f.lim, 0)}</td>${okc(f.ok)}</tr>`).join('') + '</tbody></table></div>';
    return h;
  }

  /* ───────── Note Excel ───────── */
  function excel() {
    const T = (v) => ({ v, s: 5 }), n0 = (v) => ({ v: Math.round(v), s: 3 }), n2 = (v) => ({ v: +(+v).toFixed(2), s: 2 }), ti = (v) => ({ v, s: 8 });
    const J = R.just, np = R.piles.length;
    const don = [[ti('GROUPE DE PIEUX — ' + S.nom)], [], [T('Paramètre'), T('Valeur'), T('Unité')],
      ['Diamètre', n2(S.D), 'm'], ['Longueur', n2(S.L), 'm'], ['Nombre de pieux', n0(np), 'u'], ['fc (béton des pieux)', n2(S.fc), 'MPa'], ['Béton fissuré', S.fissure ? 'O' : 'N', ''],
      ['Tête', S.tete === 'articule' ? 'articulée' : 'encastrée', ''], ['Pied', S.pied, ''], ['Pas de discrétisation', n2(S.pas), 'm'],
      ['Qu', n0(S.cap.Qu), 'kN'], ['Qtu', n0(S.cap.Qtu), 'kN'], ['Qc', n0(S.cap.Qc), 'kN'], ['Qtc', n0(S.cap.Qtc), 'kN'], [],
      [T('Pieu'), T('x (m)'), T('y (m)'), T('L (m)')]].concat(R.piles.map((p, i) => [n0(i + 1), n2(p.x), n2(p.y), n2(p.L)]))
      .concat([[], [T('Couche'), T('Épaisseur (m)'), T('K différé (kN/m³)'), T('K instantané'), T('K sismique'), T('Pl (kPa)')]])
      .concat(S.sol.map((c, i) => [c.nom || 'Couche ' + (i + 1), n2(c.e), n0(c.kv), n0(c.ki), n0(c.ks), n0(c.pl)]))
      .concat([[], [T('Combinaison'), T('État'), T('Fx diff'), T('Fy diff'), T('N diff'), T('Mx diff'), T('My diff'), T('Fx inst'), T('Fy inst'), T('N inst'), T('Mx inst'), T('My inst')]])
      .concat(S.combos.map((c) => [c.nom, c.cat].concat(c.d.slice(0, 5).map(n2), c.i.slice(0, 5).map(n2))));
    const res = [[ti('RÉSULTATS — EFFORTS EN TÊTE DES PIEUX')], [], [T('Combinaison')].concat(R.piles.map((_, i) => T('N' + (i + 1))), [T('Nmin'), T('Nmax'), T('Mx'), T('My'), T('Tx'), T('Ty'), T('Dx (mm)'), T('Dy (mm)')])]
      .concat(R.res.map((r) => { const N = r.heads.map((x) => x.N), mx = (k) => Math.max(...r.heads.map((x) => Math.abs(x[k]))); return [r.nom].concat(N.map(n0), [n0(Math.min(...N)), n0(Math.max(...N)), n0(mx('Mx')), n0(mx('My')), n0(mx('Tx')), n0(mx('Ty')), n2(mx('Dx')), n2(mx('Dy'))]); }));
    const por = [[ti('PORTANCE ET COMPRESSION MOYENNE')], [], [T('Combinaison'), T('Nmin'), T('Limite'), T('Test'), T('Nmax'), T('Limite'), T('Test')]]
      .concat(J.port.map((p) => [p.nom, n0(p.Nmin), n0(p.tl), p.okT ? 'OK' : 'NO', n0(p.Nmax), n0(p.cl), p.okC ? 'OK' : 'NO']))
      .concat([[], [T('Cas'), T('Nmax (kN)'), T('Aire (m²)'), T('σ (MPa)'), T('0,3 fc (MPa)'), T('Test')]], J.compr.map((c) => [c.lab, n0(c.N), n2(c.A), n2(c.s), n2(c.lim), c.ok ? 'OK' : 'NO']));
    const fle = [[ti('FLEXION COMPOSÉE, CISAILLEMENT, FLÈCHE')], [], [T('Combinaison'), T('Nmax'), T('Nmin'), T('Mx'), T('My'), T('M')]]
      .concat(J.flex.map((f) => [f.nom, n0(f.Nmax), n0(f.Nmin), n0(f.Mx), n0(f.My), n0(f.M)]))
      .concat([[], ['Acier requis (cm²)', n2(Number.isFinite(J.ferr.Areq) ? J.ferr.Areq : 0)], ['Minimum (cm²)', n2(J.ferr.Amin)], ['Retenu', J.ferr.retenu], ['Pourcentage (%)', n2(J.ferr.pct)], [],
        [T('Combinaison'), T('T (kN)'), T('τu (MPa)'), T('τu lim (MPa)'), T('Test'), T('At/St (cm²/m)')]], J.cis.map((c) => [c.nom, n0(c.T), n2(c.tu), n2(c.lim), c.ok ? 'OK' : 'NO', n2(c.at)]),
      [[], [T('Combinaison'), T('Dx (mm)'), T('Dy (mm)'), T('D (mm)'), T('Limite (mm)'), T('Test')]], J.fle.map((f) => [f.nom, n2(f.Dx), n2(f.Dy), n2(f.D), n0(f.lim), f.ok ? 'OK' : 'NO']));
    const sh = [{ name: 'Données', rows: don, cols: [30, 12, 14, 14, 14, 12, 12, 12, 12, 12, 12, 12], active: true }, { name: 'Résultats', rows: res, cols: [18].concat(Array(np + 8).fill(10)) },
      { name: 'Portance', rows: por, cols: [34, 12, 12, 10, 12, 12, 10] }, { name: 'Flexion-cisaillement', rows: fle, cols: [24, 12, 12, 12, 12, 12] }];
    download('pieux-' + slug() + '.xlsx', C.xlsxWorkbook(sh), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }

  /* ───────── Rendu, événements ───────── */
  function render() {
    renderPC(); renderBar();
    $('#main').innerHTML = view === 'res' ? resHTML() : view === 'prof' ? profHTML() : view === 'just' ? justHTML() : donneesHTML();
  }
  function parse(v) { const t = String(v).trim().replace(/\s/g, '').replace(',', '.'); return t === '' ? '' : (isFinite(+t) ? +t : null); }
  function onInput(el) {
    const k = el.dataset.k; if (!k) return;
    if (el.dataset.chk) setPath(S, k, el.checked);
    else if (el.dataset.txt || el.dataset.sel) setPath(S, k, el.value);
    else { const v = parse(el.value); if (v === null || v === '') return; setPath(S, k, v); }
    if (/^grille\.(nx|ny)$/.test(k)) setPath(S, k, Math.max(1, Math.round(getPath(S, k))));
    compute(); render();
  }
  document.addEventListener('change', (ev) => {
    const el = ev.target;
    if (el.dataset && el.dataset.pc) { pc[el.dataset.pc] = +el.value; if (el.dataset.pc === 'combo') pc.pile = Math.min(pc.pile, R.piles.length - 1); render(); return; }
    if (el.id === 'fOpen') {
      const f = el.files[0]; if (!f) return;
      f.text().then((t) => { try { S = Object.assign(C.hadesDefaults(), JSON.parse(t)); compute(); render(); } catch (e) { alert('Fichier illisible : ' + e.message); } });
      el.value = ''; return;
    }
    if (el.dataset && el.dataset.k) onInput(el);
  });
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-view],[data-cmd],[data-imp]'); if (!b) return;
    if (b.dataset.view) { view = b.dataset.view; render(); return; }
    if (b.dataset.imp != null) { imp.sel = +b.dataset.imp; S = clone(imp.appuis[imp.sel].P); compute(); render(); return; }
    const a = b.dataset.arg;
    switch (b.dataset.cmd) {
      case 'tensift': S = C.hadesDefaults(); imp = null; break;
      case 'open': $('#fOpen').click(); return;
      case 'save': download('pieux-' + slug() + '.json', JSON.stringify(S, null, 1), 'application/json'); return;
      case 'cmdN': download('hades-' + slug() + '.txt', C.hadesCmd(S, false), 'text/plain'); return;
      case 'cmdS': download('hades-' + slug() + '-seisme.txt', C.hadesCmd(S, true), 'text/plain'); return;
      case 'xls': if (R && !R.err) excel(); return;
      case 'addSol': S.sol.push(Object.assign({}, S.sol[S.sol.length - 1] || { e: 5, kv: 50000, ki: 100000, ks: 100000, pl: 1000 }, { nom: 'Couche ' + (S.sol.length + 1) })); break;
      case 'delSol': if (S.sol.length > 1) S.sol.splice(+a, 1); break;
      case 'kpress': {
        const c = S.sol[+a], EM = +c.EM, al = +c.alpha || 0.5;
        if (!(EM > 0)) { alert('Saisir le module pressiométrique EM (MPa) et le coefficient rhéologique α de la couche.'); return; }
        c.kv = Math.round(C.hadesKf(EM * 1000, S.D, al)); c.ki = 2 * c.kv; if (!(c.ks > 0)) c.ks = c.ki; break;
      }
      case 'addC': S.combos.push({ nom: 'Combinaison ' + (S.combos.length + 1), cat: 'ELU', d: [0, 0, 0, 0, 0, 0], i: [0, 0, 0, 0, 0, 0] }); break;
      case 'dupC': S.combos.splice(+a + 1, 0, Object.assign(clone(S.combos[+a]), { nom: S.combos[+a].nom + ' (2)' })); break;
      case 'delC': if (S.combos.length > 1) S.combos.splice(+a, 1); break;
      default: return;
    }
    compute(); render();
  });
  compute(); render();
})();
