/* BridgeAI Studios — Bridge Composer : interface façon logiciel de calcul de structures
 * (barre de titre, menus + ruban de commandes, arborescence de l'ouvrage, grille de propriétés,
 *  vue graphique zoomable, fenêtre de tableaux, barre d'état). */
(function () {
  'use strict';
  const C = window.COMP, $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const KEY = 'bas-composer-v1', UIKEY = 'bas-composer-ui';
  const fr = C.fr;
  const f0 = (v) => (Math.round(v) || 0).toLocaleString('fr-FR');
  const fx = (v, d) => ((Math.abs(+v) < 0.5 * 10 ** -d) ? 0 : +v).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const show = (v) => (v === 0 || v ? String(v).replace('.', ',') : '');

  /* à l'ouverture, le projet vitrine (PRO2334, KLE) s'affiche toujours en premier ; le dernier projet du visiteur reste disponible (« Reprendre ») */
  const PREVKEY = 'bas-composer-precedent';
  const VIT = C.vitrine ? C.normalize(C.vitrine) : null;
  const prevS = load();
  if (VIT && prevS && prevS.projet && prevS.projet.nom !== VIT.projet.nom) { try { localStorage.setItem(PREVKEY, JSON.stringify(prevS)); } catch (e) { /* stockage indisponible */ } }
  const keepPrev = /[?&]reprendre\b/.test(location.search);
  let S = (keepPrev && (prevS || loadPrev())) || VIT || prevS || C.normalize(C.defaults('route'));
  const vitShown = !!VIT && S === VIT;
  function loadPrev() { try { const t = localStorage.getItem(PREVKEY); return t ? C.normalize(JSON.parse(t)) : null; } catch (e) { return null; } }
  /* tabliers jumelés traités comme deux ouvrages : côté actif ('G' / 'D') et état brut de ce pont (valeurs affichées dans le panneau) */
  let side = 'G', SVc = null;
  const deux = () => C.deuxOuvrages(S);
  const SV = () => (deux() ? (SVc || (SVc = C.ouvrageRaw(S, side))) : S);
  const globalS = () => S;
  let M = null, view = 'plan', menu = 'resultats', selId = 'tablier', picked = false, showDims = true, wire = false, diagK = 'M';
  const openT = [];
  const expanded = new Set(['tablier', 'travees', 'appuis']);
  try { const u = JSON.parse(localStorage.getItem(UIKEY) || '{}'); if (u.tw && u.tw <= 300) document.documentElement.style.setProperty('--tree-w', u.tw + 'px'); if (u.pw) document.documentElement.style.setProperty('--prop-w', u.pw + 'px'); } catch (e) { /* préférences indisponibles */ }

  function load() { try { const t = localStorage.getItem(KEY); return t ? C.normalize(JSON.parse(t)) : null; } catch (e) { return null; } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* stockage indisponible */ } }
  function saveUI(k, v) { try { const u = JSON.parse(localStorage.getItem(UIKEY) || '{}'); u[k] = v; localStorage.setItem(UIKEY, JSON.stringify(u)); } catch (e) { /* idem */ } }
  try { if (JSON.parse(localStorage.getItem(UIKEY) || '{}').side === 'D') side = 'D'; } catch (e) { /* stockage indisponible */ }

  const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
  function setPath(o, p, v) {
    const ks = p.split('.');
    for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null) o[ks[i]] = /^\d+$/.test(ks[i + 1]) ? [] : {}; o = o[ks[i]]; }
    o[ks[ks.length - 1]] = v;
  }

  /* ───────── Icônes (24 × 24) ───────── */
  const I = {
    new: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M12 11v6M9 14h6"/>',
    open: '<path d="M3 6h6l2 2h10v11H3z"/><path d="M3 11h18"/>',
    save: '<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v5h8V3M8 21v-7h8v7"/>',
    saveAs: '<path d="M5 3h11l3 3v6M5 3v18h7"/><path d="M8 3v5h8V3M8 21v-6h4"/><path d="M14 20.5l1-3.4 5.2-5.2 2.4 2.4-5.2 5.2z"/>',
    cartV: '<path d="M4 3h16v18H4z"/><path d="M12 9h7v11h-7z" stroke-dasharray="1.6 1.2"/>',
    cartH: '<path d="M2 5h20v14H2z"/><path d="M10 12h11v6H10z" stroke-dasharray="1.6 1.2"/>',
    nota: '<path d="M5 3h14v18H5z"/><path d="M8 7h3M8 11h8M8 14h8M8 17h5"/>',
    cartImg: '<path d="M4 3h16v18H4z"/><path d="M8 17l3-4 2 2.5 2-3 3 4.5zM9 8.5a1.5 1.5 0 1 0 0 .1"/>',
    pdf: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 15h6M9 18h4"/>',
    dxf: '<path d="M3 20h18"/><path d="M4 17V8l5-4 5 4v9M14 11h6v6"/><path d="M7 17v-4h4v4"/>',
    home: '<path d="M3 11l9-7 9 7M6 9v11h12V9"/>',
    reset: '<path d="M4 12a8 8 0 1 0 3-6.2"/><path d="M4 3v4h4"/>',
    route: '<path d="M2 9h20M4 9v11M20 9v11"/><path d="M4 20q8-9 16 0"/><path d="M5 6h3M10.5 6h3M16 6h3"/>',
    rail: '<path d="M2 9h20M4 9v11M20 9v11"/><path d="M4 20q8-9 16 0"/><path d="M4 6h16M7 4v4M12 4v4M17 4v4"/>',
    addSpan: '<path d="M2 9h13M4 9v10M13 9v10"/><path d="M19 6v8M15 10h8"/>',
    delSpan: '<path d="M2 9h13M4 9v10M13 9v10"/><path d="M15 10h8"/>',
    continu: '<path d="M2 8h20M4 8v11M12 8v11M20 8v11"/><path d="M4 12q4 5 8 0q4 5 8 0" stroke-dasharray="2 2"/>',
    dalleC: '<path d="M2 7h20"/><path d="M5 9v9M10 9v9M14 9v9M19 9v9"/><path d="M10 7l2-2 2 2"/>',
    EN: '<rect x="3" y="4" width="18" height="16" rx="2"/><text x="12" y="15.3" font-size="8" text-anchor="middle" fill="currentColor" stroke="none" font-weight="700">EN</text>',
    F61: '<rect x="3" y="4" width="18" height="16" rx="2"/><text x="12" y="15.3" font-size="7.5" text-anchor="middle" fill="currentColor" stroke="none" font-weight="700">F61</text>',
    BN4: '<path d="M4 21V8M20 21V8M2 11h20M2 15h20"/>',
    GBA: '<path d="M6 21l2-4 1-9h6l1 9 2 4z"/>',
    GC: '<path d="M4 21V7M20 21V7M3 7h18M8 7v14M12 7v14M16 7v14"/>',
    corniche: '<path d="M3 9h14v3H3z"/><path d="M17 6h4v10h-4z"/>',
    etanch: '<path d="M3 14h18M3 18h18"/><path d="M12 3c3 4 4 6 4 7.5a4 4 0 0 1-8 0C8 9 9 7 12 3z"/>',
    garg: '<path d="M3 8h18M16 8v6l3 6"/><path d="M19 22v0"/>',
    semelle: '<path d="M10 3h4v11h-4z"/><path d="M4 14h16v4H4z"/>',
    pieux: '<path d="M10 3h4v7h-4z"/><path d="M4 10h16v3H4z"/><path d="M7 13v8M12 13v8M17 13v8" stroke-dasharray="2 1.5"/>',
    transition: '<path d="M3 7h7v13"/><path d="M10 10l11 3v2l-11-3"/>',
    predim: '<path d="M3 6h18v3l-5 2v6H8v-6L3 9z"/><path d="M21 13v6M19 13h4M19 19h4"/>',
    ddc: '<path d="M6 3v11M12 3v11M18 3v11"/><path d="M3 11l3 4 3-4M9 11l3 4 3-4M15 11l3 4 3-4"/><path d="M3 20h18"/>',
    appuis: '<path d="M3 4h18v3H3z"/><path d="M9 7v9h6V7"/><path d="M5 16h14v4H5z"/>',
    metre: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 11h2M12 11h2M16 11h0M8 15h2M12 15h2M16 15v3M8 18h2M12 18h2"/>',
    msg: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.4"/>',
    elev: '<path d="M2 8h20M4 8v12M12 8v12M20 8v12"/><path d="M2 20h20"/>',
    sec: '<path d="M3 5h18v2l-4 2v4H7V9L3 7z"/><path d="M9 13v8h6v-8"/>',
    fit: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/><rect x="8" y="8" width="8" height="8"/>',
    zin: '<circle cx="10" cy="10" r="6"/><path d="M15 15l6 6M7 10h6M10 7v6"/>',
    zout: '<circle cx="10" cy="10" r="6"/><path d="M15 15l6 6M7 10h6"/>',
    dims: '<path d="M3 7v10M21 7v10M3 12h18M6 9.5L3 12l3 2.5M18 9.5l3 2.5-3 2.5"/>',
    v3d: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>',
    pan: '<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>',
    wire: '<path d="M4 7l8-4 8 4v10l-8 4-8-4z"/><path d="M4 7l8 4 8-4M12 11v10" stroke-dasharray="2 2"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
    redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>',
    del: '<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14"/>',
    dup: '<rect x="8" y="8" width="12" height="12" rx="1"/><path d="M16 8V4H4v12h4"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
    diagM: '<path d="M2 6h20"/><path d="M3 6q4 13 9 0q5 13 9 0" fill="rgba(28,91,217,.15)"/>',
    diagV: '<path d="M2 12h20"/><path d="M3 12V5l9 7v7l9-7V5" />',
    diagS: '<path d="M4 3v18M20 3v18"/><path d="M4 7l16 10M4 7h6M14 17h6"/>',
    diagR: '<path d="M3 20h18"/><path d="M6 20V9M12 20V5M18 20V11"/><path d="M4 11l2-2 2 2M10 7l2-2 2 2M16 13l2-2 2 2"/>',
    planE: '<rect x="2" y="4" width="20" height="16" rx="1"/><path d="M4 9h11M4 9v4M9 9v4M15 9v4M4 16h11M17 6v12M17 13h5"/>',
    trace: '<path d="M2 18q6-12 10-6t10-8"/><path d="M2 21h20" stroke-dasharray="2 2"/>',
    geo: '<path d="M7 2v20M7 5h4M7 9h7M7 13h4M7 17h6"/><path d="M16 3l5 3-5 3z"/>',
    justif: '<path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z"/><path d="M8 12l3 3 5-6"/>',
    sps: '<path d="M6 2v20M6 6h4M6 10h6M6 14h3M6 18h5"/><path d="M14 4l6 3-6 3z"/>',
    efforts: '<path d="M2 6h20"/><path d="M3 6q4 13 9 0q5 13 9 0"/>',
    dock: '<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M3 14h18M6 17h6"/>',
    tree: '<path d="M4 4h6v4H4zM10 6h4M14 4h6v4h-6zM7 8v8h7M14 14h6v4h-6z"/>',
  };
  const DECK = {
    PSIDA: '<path d="M3 6h54v2l-9 3v7H12v-7l-9-3z"/>',
    PSIDP: '<path d="M3 6h54v2l-9 3v7H12v-7l-9-3z"/><path d="M14 10q16 9 32 0" stroke-dasharray="2 2"/>',
    VIPP: '<path d="M3 5h54v3H3z"/><path d="M12 8v8m-4 0h8v3H8zM30 8v8m-4 0h8v3h-8zM48 8v8m-4 0h8v3h-8z"/>',
    PPBA: '<path d="M3 5h54v3H3z"/><path d="M10 8v9m-3 0h6v2H7zM22 8v9m-3 0h6v2h-6zM34 8v9m-3 0h6v2h-6zM46 8v9m-3 0h6v2h-6z"/>',
    PRAD: '<path d="M3 5h54v3H3z"/><path d="M9 8v7h-3v3h6v-3h-3M21 8v7h-3v3h6v-3h-3M33 8v7h-3v3h6v-3h-3M45 8v7h-3v3h6v-3h-3"/>',
    PRP: '<path d="M4 5h52v13H4z"/><path d="M9 9h4M11 9v9M9 18h4M21 9h4M23 9v9M21 18h4M35 9h4M37 9v9M35 18h4M47 9h4M49 9v9M47 18h4"/>',
    MIXTE: '<path d="M3 5h54v2l-8 2H11l-8-2z"/><path d="M15 9h6M18 9v10M14 19h8M39 9h6M42 9v10M38 19h8"/>',
    voile: '<path d="M18 3h24v4H18zM24 7h12v14H24zM18 21h24v2H18z"/>',
    colonnes: '<path d="M14 3h32v5H14zM19 8h4v13h-4zM37 8h4v13h-4zM14 21h32v2H14z"/>',
    marteau: '<path d="M10 3h40v3l-12 4H22L10 6zM25 10h10v11H25zM18 21h24v2H18z"/>',
    vy: '<path d="M14 3h32v3H14zM16 6h7l7 9 7-9h7L34 21h-8zM18 21h24v2H18z"/>',
    enterree: '<path d="M8 4h20v4H8zM14 8h4v12h-4zM28 4h28M22 8l20 14"/><path d="M10 20h12v3H10z"/>',
    remblayee: '<path d="M8 3h4v18H8zM4 21h12v2H4zM12 3h44M12 6l40 0v8l-40 5" stroke-dasharray="2 2"/>',
  };
  const ico = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true">${I[k]}</svg>`;
  const icoW = (k) => `<svg class="w" viewBox="0 0 60 24" aria-hidden="true">${DECK[k]}</svg>`;

  /* ───────── Ruban ───────── */
  const rb = (cmd, label, icon, o) => {
    o = o || {};
    return `<button type="button" class="rb${o.on ? ' on' : ''}" data-cmd="${cmd}"${o.arg != null ? ` data-arg="${esc(o.arg)}"` : ''}${o.dis ? ' disabled' : ''} title="${esc(o.tip || label.replace(/<br>/g, ' '))}"${o.on != null ? ` aria-pressed="${!!o.on}"` : ''}>${o.wide ? icoW(icon) : ico(icon)}<span>${label}</span></button>`;
  };
  const rs = (cmd, label, icon, o) => {
    o = o || {};
    return `<button type="button" class="rs${o.on ? ' on' : ''}" data-cmd="${cmd}"${o.arg != null ? ` data-arg="${esc(o.arg)}"` : ''}${o.dis ? ' disabled' : ''}${o.on != null ? ` aria-pressed="${!!o.on}"` : ''}>${icon === 'box' ? '<span class="box"></span>' : ico(icon)}${label}</button>`;
  };
  const grp = (label, inner) => `<div class="rgroup"><div class="rbtns">${inner}</div><div class="rlabel">${label}</div></div>`;
  const col = (inner) => `<div class="rcol">${inner}</div>`;

  function ribbonHTML() {
    if (menu === 'fichier') {
      return grp('Projet', rb('new', 'Nouveau', 'new', { tip: 'Assistant de création d’un nouveau pont' }) + rb('open', 'Ouvrir', 'open') + rb('save', 'Enregistrer', 'save', { tip: 'Enregistrer le projet (.json) — Ctrl+S' })
        + rb('saveAs', 'Enregistrer<br>sous', 'saveAs', { tip: 'Enregistrer sous un autre nom ou dans un autre format : projet, plan (SVG), plan DXF, note PDF — Ctrl+Maj+S' }));
    }
    const lab = { predim: 'Prédimen-<br>sionnement', ddc: 'Descente<br>de charges', efforts: 'Efforts<br>longitudinaux', appuis: 'Appuis &amp;<br>fondations', metre: 'Métrés<br>&amp; coût', msg: 'Messages' };
    const ct = S.cartouche || {};
    return grp('Plan', rb('view', 'Plan<br>d’ensemble', 'planE', { arg: 'plan', on: view === 'plan', tip: 'Planche A0, A1 ou A2 selon le contenu (réglable dans la mise en page) : coupe longitudinale, vue en plan, coupe transversale et réserve A4 pour votre cartouche' })
        + rb('nota', 'Nota', 'nota', { on: !!(S.nota || '').trim(), tip: 'Rédiger le NOTA du plan d’ensemble (une ligne par point)' })
        + rb('cartOrient', 'Cartouche<br>vertical', 'cartV', { arg: 'v', on: ct.orient !== 'h', tip: 'Réserve A4 verticale (210 × 297 mm) en bas à droite de la feuille' })
        + rb('cartOrient', 'Cartouche<br>horizontal', 'cartH', { arg: 'h', on: ct.orient === 'h', tip: 'Réserve A4 horizontale (297 × 210 mm) en bas à droite de la feuille' })
        + rb('cartImg', ct.img ? 'Retirer le<br>cartouche' : 'Importer<br>cartouche', 'cartImg', { tip: ct.img ? 'Retirer le cartouche importé (' + (ct.nom || 'image') + ') et laisser la réserve A4 vide' : 'Placer votre propre cartouche (SVG, PNG ou JPG) dans la réserve A4' }))
      + grp('Données', rb('sel', 'Tracé<br>&amp; terrain', 'trace', { arg: 'trace', on: S.trace.actif, tip: 'Tracé en plan, profil en long, dévers, terrain naturel et obstacle franchi' })
        + rb('geoPdf', 'Rapport<br>géotechnique', 'geo', { on: !!(S.geo && S.geo.sondages && S.geo.sondages.length), tip: 'Importer le rapport géotechnique (PDF) : sondages et essais pressiométriques lus par l’assistant IA' }))
      + grp('Diagrammes', rb('diag', 'Moments<br>M', 'diagM', { arg: 'M', on: view === 'diag' && diagK === 'M', tip: 'Enveloppe des moments fléchissants le long de l’ouvrage' })
        + rb('diag', 'Tranchant<br>V', 'diagV', { arg: 'V', on: view === 'diag' && diagK === 'V' }) + rb('diag', 'Contraintes<br>ELS', 'diagS', { arg: 'S', on: view === 'diag' && diagK === 'S', tip: 'Contraintes normales en fibres extrêmes (section brute, sans précontrainte)' })
        + rb('diag', 'Réactions', 'diagR', { arg: 'R', on: view === 'diag' && diagK === 'R' }))
      + grp('Tableaux', Object.keys(lab).map((k) => rb('tab', lab[k], k === 'efforts' ? 'diagM' : k, { arg: k, on: view === 't:' + k, tip: 'Ouvrir le tableau ' + TABLES[k] })).join(''))
      + grp('Justification', rb('justif', 'Chaîne de<br>justification', 'justif', { on: view === 't:justif', tip: 'Tablier, réactions, efforts horizontaux, appareils d’appui, piles et culées, fondations — modules de calcul du site' })
        + rb('sps', 'Sondage<br>.sps', 'sps', { on: !!S.sps, tip: S.sps ? 'Sondage pressiométrique : ' + (S.spsNom || 'importé') + ' — cliquer pour en importer un autre' : 'Importer un sondage pressiométrique (.sps) pour les fondations' }));
  }
  function renderRibbon() { renderTop(); }
  /* barre du haut : les 4 étapes de l'étude et les commandes */
  const tb = (cmd, label, icon, o) => { o = o || {}; return `<button class="tbtn${o.on ? ' on' : ''}" data-cmd="${cmd}"${o.arg != null ? ` data-arg="${o.arg}"` : ''} title="${esc(o.tip || label.replace(/<[^>]+>/g, ''))}">${icon ? ico(icon) : ''}<span class="l">${label}</span>${o.bd ? `<span class="bd">${o.bd}</span>` : ''}</button>`; };
  const di = (cmd, label, icon, arg) => `<button data-cmd="${cmd}"${arg != null ? ` data-arg="${arg}"` : ''}>${icon ? ico(icon) : ''}${label}</button>`;
  const dd = (id, label, icon, items, o) => `<div class="dd" data-dd="${id}">${tb('dd', label + ' ▾', icon, Object.assign({ arg: id }, o || {}))}<div class="ddm" role="menu">${items}</div></div>`;
  function stepState() {
    const tz = JZ.sum && JZ.key === Skey();
    const cur = view === 't:justif' ? 2 : (view === 't:appuis' || view === 't:ddc') ? 3 : 1;
    return { cur, ok2: tz && JZ.sum.verdicts.some((v) => /tablier/i.test(v.lab || v.k || '')) };
  }
  function renderTop() {
    const st = stepState(), nW = M ? M.warn.length : 0, ct = S.cartouche || {};
    const step = (n, l, sub, cmd, arg) => `<button class="step${st.cur === n ? ' on' : ''}" data-cmd="${cmd}"${arg ? ` data-arg="${arg}"` : ''}><i>${n}</i><span>${l}<small>${sub}</small></span></button>`;
    let h = '<div class="steps">' + step(1, 'Géométrie', 'plan d’ensemble', 'view', 'plan') + '<span class="sarr"></span>'
      + step(2, 'Tablier', 'ponts types', 'justif') + '<span class="sarr"></span>'
      + step(3, 'Appuis', 'descente · fondations', 'tab', 'appuis') + '<span class="sarr"></span>'
      + `<div class="dd" data-dd="liv"><button class="step" data-cmd="dd" data-arg="liv"><i>4</i><span>Livrables ▾<small>notes · plans</small></span></button><div class="ddm" role="menu">`
      + di('consist', 'Consistance du dossier (pièces dessinées)', 'planE') + di('noteCalc', 'Note de calcul — justification du ferraillage (PDF)', 'pdf') + di('noteData', 'Données de la note (hydraulique, séisme, démolition)', 'edit') + di('ferrPar', 'Enrobages et recouvrement (questions du projeteur)', 'edit') + di('planXls', 'Planning des travaux et suivi de chantier (Excel)', 'dxf') + di('variantes', 'Variantes — enregistrer et comparer', 'justif') + di('optim', 'Optimiser le découpage en travées', 'justif') + di('memoire', 'Mémoire technique (PDF)', 'pdf') + di('cctp', 'CCTP (PDF)', 'pdf') + di('bpde', 'Bordereau des prix — détail estimatif (PDF)', 'pdf') + di('iqoa', 'Inspection détaillée IQOA (rapport)', 'edit') + di('visa', 'Fiche de visa d’un document', 'edit') + di('conv', 'Conventions KLE', 'justif') + di('voix', 'Dictée vocale des données', 'edit') + di('nomImport', 'Importer la nomenclature d’un ancien dossier (Excel, CSV)', 'open') + di('faconXls', 'Bordereau de façonnage et métré par élément (Excel)', 'dxf') + di('verif', 'Vérifier le dossier avant diffusion', 'justif') + di('zipAll', 'Dossier complet en un clic (ZIP : plans PDF, DXF, métré, note)', 'pdf') + di('pdf', 'Note de prédimensionnement (PDF)', 'pdf') + di('sheetSvg', 'Plan d’ensemble (SVG vectoriel)', 'planE') + di('dxf', 'Toutes les planches DXF (AutoCAD, calques KLE)', 'dxf') + di('ifc', 'Maquette BIM IFC 4.3 (IfcBridge)', 'planE')
      + '<hr>' + di('hades', 'Calcul des groupes de pieux (méthode HADÈS)', 'appuis') + di('otOpen', 'Chaîne OUVRAGES TYPES (module de calcul)', 'justif') + `<button onclick="location.href='plans-ferraillage.html'">${ico('appuis')}Plans de coffrage et de ferraillage</button>` + '</div></div></div>';
    h += '<div class="tgrp">' + tb('new', 'Nouveau', 'new', { tip: 'Nouveau pont (assistant de création)' }) + tb('open', 'Ouvrir', 'open', { tip: 'Ouvrir un projet (.json)' }) + tb('save', 'Enregistrer', 'save', { tip: 'Enregistrer le projet (.json) — Ctrl+S' }) + tb('saveAs', 'Enregistrer sous', 'save', { tip: 'Enregistrer sous un autre nom ou un autre format (projet, SVG, DXF, PDF) — Ctrl+Maj+S' }) + tb('undo', '', 'undo', { tip: 'Annuler (Ctrl+Z)' }) + tb('redo', '', 'redo', { tip: 'Rétablir (Ctrl+Y)' }) + '</div>';
    h += '<div class="tgrp">' + tb('pick', 'Tracé', 'trace', { arg: 'trace', on: S.trace.actif, tip: 'Tracé en plan, profil en long, dévers, terrain naturel et obstacle franchi' })
      + tb('geoPdf', 'Géotechnique', 'geo', { on: !!(S.geo && S.geo.sondages && S.geo.sondages.length), tip: 'Charger le rapport géotechnique (PDF) : sondages et essais pressiométriques' })
      + tb('nota', 'Nota', 'nota', { on: !!(S.nota || '').trim() })
      + dd('cart', 'Cartouche', 'cartV', di('pick', 'Renseigner le cartouche', 'edit', 'projet') + '<hr>'
        + di('cartImg', ct.img ? 'Retirer mon cartouche importé' : 'Importer mon cartouche (SVG, PNG, JPG)', 'cartImg')) + '</div>';
    const lab = { predim: 'Prédimensionnement', ddc: 'Descente de charges', efforts: 'Efforts longitudinaux', appuis: 'Appuis & fondations', metre: 'Métrés & coût', hyp: 'Hypothèses', justif: 'Justification', msg: 'Messages' + (nW ? ' (' + nW + ')' : '') };
    h += '<div class="tgrp r">' + dd('res', 'Résultats', 'metre', Object.keys(lab).map((k) => di('tab', lab[k], k === 'efforts' ? 'ddc' : k === 'hyp' ? 'edit' : k, k)).join(''), { bd: nW || '' })
      + tb('view', 'Vue 3D', 'wire', { arg: view === '3d' ? 'plan' : '3d', on: view === '3d' }) + tb('home', '', 'home', { tip: 'Accueil BridgeAI Studios' }) + '</div>';
    $('#topbar').innerHTML = h;
  }
  document.addEventListener('pointerdown', (ev) => { if (!ev.target.closest('.dd')) $$('.dd.open').forEach((d) => d.classList.remove('open')); }, true);
  /* fenêtre de propriétés flottante, ouverte au clic sur un élément de la feuille */
  const pop = $('#pop');
  const GAL_LAB = { PSIDA: 'PSI-DA', PSIDP: 'PSI-DP', VIPP: 'VIPP', PPBA: 'PPBA', PRAD: 'PRAD', PRP: 'PRP', MIXTE: 'Bipoutre' };
  function galleryHTML(id) {
    const g = (title, items, cls) => `<div class="gal${cls ? ' ' + cls : ''}"><div class="gal-t">${title}</div>${items}</div>`;
    const it = (cmd, arg, on, icon, l, sub) => `<button class="${on ? 'on' : ''}" data-cmd="${cmd}" data-arg="${arg}">${icon}<span>${l}</span>${sub ? `<small>${sub}</small>` : ''}</button>`;
    if (id === 'tablier' || id === 'section') {
      return g('Ouvrage', it('usage', 'route', S.usage !== 'rail', ico('route'), 'Pont-route') + it('usage', 'rail', S.usage === 'rail', ico('rail'), 'Pont-rail'), 'c2')
        + g('Type de tablier', C.TYPE_KEYS.map((k) => { const st = C.typeStatus(k, S.travees, S.usage); return it('deck', k, SV().tablier.type === k, icoW(k), GAL_LAB[k] || k, st.k === 'ok' ? '' : st.k === 'hors' ? 'hors domaine' : 'limite'); }).join(''));
    }
    if (/^P\d+$/.test(id) || id === 'appuis') {
      let h = g('Forme des piles (toutes)', Object.keys(C.PILES).map((k) => it('pile', k, SV().piles.type === k, icoW(k), C.PILES[k].nom)).join(''));
      if (SV().piles.type === 'voile') {   // les 9 modèles de base du PP73 (pièce 1.2.2) : groupe × type
        const vi = (gr, ty) => {
          const t = ty === 'A' ? 'M6 6H26V34H6Z' : ty === 'B' ? 'M4 6H28L24 34H8Z' : 'M8 6H24L28 34H4Z';
          const p = gr === 1 ? 'M34 6H38V34H34Z' : gr === 2 ? 'M33 6H39L37.5 34H34.5Z' : 'M34.5 6H37.5L39 34H33Z';
          return `<svg viewBox="0 0 44 40" aria-hidden="true"><path d="${t}" style="fill:#e9ecef;stroke:#2b2e36;stroke-width:1.2"/><path d="${p}" style="fill:#dee2e6;stroke:#2b2e36;stroke-width:1.2"/></svg>`;
        };
        let items = '';
        [1, 2, 3].forEach((gr) => ['A', 'B', 'C'].forEach((ty) => { items += it('voile', gr + ty, SV().piles.grp === gr && SV().piles.face === ty, vi(gr, ty), gr + ty); }));
        h += g('Modèles de voiles PP73 (groupe × type)', items, 'c3');
      }
      return h;
    }
    if (/^C\d+$/.test(id)) return g('Forme des culées (les deux)', Object.keys(C.CULEES).map((k) => it('culee', k, SV().culees.type === k, icoW(k), C.CULEES[k].nom)).join(''), 'c2');
    if (id === 'travees') return g('Travées', it('addSpan', '', false, ico('addSpan'), 'Ajouter') + it('delSpan', '', false, ico('delSpan'), 'Retirer') + it('continu', '', SV().tablier.continu, ico('continu'), 'Continues'));
    return '';
  }
  /* ───────── Grande fenêtre d'édition : saisie à gauche, l'élément se dessine en direct à droite ───────── */
  const ED = $('#ed');
  let edId = null;
  const isEdId = (id) => /^[CP]\d+$/.test(id) || ['tablier', 'section', 'profil', 'equip'].includes(id);
  function openEditor(id) { edId = /^(section|profil|equip)$/.test(id) ? 'tablier' : id; selId = edId; picked = true; closePop(); ED.hidden = false; renderEditor(); applySel(); }
  function closeEditor() { ED.hidden = true; edId = null; }
  /* détail d'élévation autour d'un appui : coupe longitudinale recadrée */
  function elevDetail(sp) {
    const sc = C.elevScene(M), xc = sp.kind === 'culee' ? sp.x + (sp.j === 0 ? -5 : 5) : sp.x;
    const half = Math.max(10, (sp.fo.B || sp.fo.Lx || 4) / 2 + 6, sp.kind === 'culee' ? 14 : 0), a = xc - half, b = xc + half;
    const inn = (x) => x >= a && x <= b, cl = (q) => [Math.max(a, Math.min(b, q[0])), q[1]];
    const P = [];
    sc.P.forEach((p) => {
      if (p.k === 'poly') { if (p.pts.some((q) => inn(q[0])) || (Math.min(...p.pts.map((q) => q[0])) < a && Math.max(...p.pts.map((q) => q[0])) > b)) P.push(Object.assign({}, p, { pts: p.pts.map(cl) })); }
      else if (p.k === 'dim' || p.k === 'brk') { if (inn(p.a[0]) && inn(p.b[0])) P.push(p); }
      else if (p.k === 'text') { if (inn(p.p[0])) P.push(p); }
    });
    return C.toSVG({ P, ech: sc.ech }, { width: 900, kp: 3.2, pad: 14, id: 'ed-l', dims: showDims });
  }
  function edView(title, svg) { return `<figure class="edf"><figcaption>${title}</figcaption><div class="edd">${svg.replace(/ width="\d+" height="\d+"/, '')}</div></figure>`; }
  function renderEditor() {
    if (!edId || ED.hidden || !M) return;
    const id = edId, sp = /^[CP]\d+$/.test(id) && M.supports.find((x) => x.id === id);
    if (/^[CP]\d+$/.test(id) && !sp) { closeEditor(); return; }
    let left = galleryHTML(id), right = '', title;
    const keep = selId; selId = id;
    if (sp) {
      title = sp.kind === 'culee' ? 'Culée ' + id + ' — ' + C.CULEES[sp.geo.type].nom.toLowerCase() : 'Pile ' + id + ' — ' + C.PILES[sp.geo.type].nom.toLowerCase();
      left += sketchHTML(sp) + `<table class="pg"><tbody>${supDims(sp)}</tbody></table>`;
      right = edView('Coupe transversale sur ' + (sp.kind === 'culee' ? 'culée ' : 'pile ') + id, C.toSVG(C.secScene(M, { part: sp.kind === 'culee' ? 'culee' : 'pile', id }), { width: 900, kp: 3.2, pad: 14, id: 'ed-t', dims: showDims }))
        + (() => { const D = C.supScenes(M, id), o = { width: 900, kp: 3.2, pad: 14, dims: showDims };
          return ['lo', 'lob', 'pl', 'top', 'mr', 'gg'].filter((k) => D[k]).map((k) => edView(D[k].titre, C.toSVG(D[k], Object.assign({ id: 'ed-' + k }, o)))).join(''); })()
        + edView('Élévation — détail', elevDetail(sp));
      if (sp.kind === 'culee' && sp.j !== 0) right = right.replace('Coupe transversale sur culée ' + id, 'Coupe transversale sur culée (type commun aux deux culées)');
    } else {
      title = 'Tablier — ' + C.TYPES[S.tablier.type].nom;
      const parts = ['tablier', 'section', 'profil', 'equip'].map((k) => { selId = k; const p = propsHTML(); return p.h; }).join('');
      left += parts;
      right = edView('Coupe transversale courante du tablier', C.toSVG(C.secScene(M, { part: 'tablier' }), { width: 900, kp: 3.2, pad: 14, id: 'ed-t', dims: showDims }))
        + edView('Coupe longitudinale', C.toSVG(C.elevScene(M), { width: 1200, kp: 3, pad: 12, id: 'ed-l', dims: showDims }));
    }
    selId = keep;
    $('#edT').textContent = title;
    const sc = $('#edIn').scrollTop;
    $('#edIn').innerHTML = left; $('#edIn').scrollTop = sc;
    $('#edView').innerHTML = right;
  }
  $('#edX').addEventListener('click', closeEditor);
  ED.addEventListener('pointerdown', (ev) => { if (ev.target === ED) closeEditor(); });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !ED.hidden && !document.querySelector('.wz,.dlg')) { ev.stopPropagation(); closeEditor(); } }, true);

  let popAt = null;
  function placePop() {
    if (pop.hidden) return;
    const st = $('.stage').getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
    let x = st.width - w - 12, y = 12;
    if (popAt) { x = popAt.x - st.left + 18; y = popAt.y - st.top - 40; if (x + w > st.width - 8) x = popAt.x - st.left - w - 18; }
    pop.style.left = Math.max(8, Math.min(x, st.width - w - 8)) + 'px';
    pop.style.top = Math.max(8, Math.min(y, st.height - h - 8)) + 'px';
  }
  function openPop(at) { popAt = at || popAt; pop.hidden = false; placePop(); }
  function closePop() { pop.hidden = true; popAt = null; }
  $('#popX').addEventListener('click', closePop);
  { // déplacer la fenêtre par son en-tête
    let d = null;
    $('.pop-h').addEventListener('pointerdown', (ev) => { if (ev.target.closest('button')) return; d = { x: ev.clientX - pop.offsetLeft, y: ev.clientY - pop.offsetTop }; $('.pop-h').setPointerCapture(ev.pointerId); });
    $('.pop-h').addEventListener('pointermove', (ev) => { if (!d) return; pop.style.left = (ev.clientX - d.x) + 'px'; pop.style.top = (ev.clientY - d.y) + 'px'; popAt = null; });
    $('.pop-h').addEventListener('pointerup', () => { d = null; });
  }
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !pop.hidden && !document.querySelector('.wz,.dlg')) closePop(); });
  /* assistant IA en fenêtre flottante */
  const aiShow = (on) => { $('#aiPane').hidden = !on; $('#aiFab').hidden = on; saveUI('ai', on); if (on) setTimeout(() => $('#cmd').focus(), 0); };
  $('#aiFab').addEventListener('click', () => aiShow(true));
  $('#aiClose').addEventListener('click', () => aiShow(false));

  /* ───────── Arborescence ───────── */
  const TI = {
    projet: ['#1f5fd1', '<path d="M3 2h7l3 3v9H3z"/><path d="M10 2v3h3"/>'],
    usage: ['#5d6676', '<circle cx="8" cy="8" r="2.5"/><path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M3.4 12.6l1.4-1.4M11.2 4.8l1.4-1.4"/>'],
    profil: ['#5d6676', '<path d="M1 5h14v2l-3 1.5v3H4v-3L1 7z"/>'],
    tablier: ['#1f5fd1', '<path d="M1 5h14v3H1z"/><path d="M4 8v5M12 8v5"/>'],
    section: ['#1f5fd1', '<path d="M1 4h14v2l-3 1.5v4H4v-4L1 6z"/>'],
    gperm: ['#1f5fd1', '<path d="M4 2v8M8 2v8M12 2v8M2 8l2 3 2-3M6 8l2 3 2-3M10 8l2 3 2-3"/><path d="M1 14h14"/>'],
    travees: ['#2f6f3e', '<path d="M1 6h14M2 6v7M8 6v7M14 6v7"/>'],
    travee: ['#2f6f3e', '<path d="M2 8h12M2 5v6M14 5v6"/>'],
    appuis: ['#7a4e12', '<path d="M3 3h10v2H3zM6 5v6h4V5M2 11h12v3H2z"/>'],
    culee: ['#7a4e12', '<path d="M3 2h3v11H3zM1 13h9v2H1zM6 4h9"/>'],
    pile: ['#7a4e12', '<path d="M3 2h10v2H3zM6 4v8h4V4M3 12h10v2H3z"/>'],
    fond: ['#6b4fa0', '<path d="M6 2h4v6H6zM2 8h12v3H2zM4 11v4M8 11v4M12 11v4"/>'],
    equip: ['#5d6676', '<path d="M2 14V4M14 14V4M1 7h14M1 10h14"/>'],
    prix: ['#5d6676', '<circle cx="8" cy="8" r="6"/><path d="M10 5.5H7a1.5 1.5 0 0 0 0 3h2a1.5 1.5 0 0 1 0 3H6M8 4v8"/>'],
    trace: ['#0b7285', '<path d="M1 12q4-7 7-4t7-5"/><path d="M1 14h14" stroke-dasharray="2 1.5"/>'],
    geo: ['#7a5b00', '<path d="M5 2v12M5 4h3M5 7h5M5 10h3M5 13h4"/><path d="M11 3l3 2-3 2z"/>'],
    hyp: ['#c2410c', '<path d="M3 2h10v12H3z"/><path d="M5.5 5h5M5.5 8h5M5.5 11h3"/>'],
    resultats: ['#c2410c', '<rect x="2" y="2" width="12" height="12"/><path d="M2 6h12M2 10h12M6 2v12"/>'],
    res: ['#c2410c', '<path d="M2 3h12M2 7h12M2 11h8"/>'],
  };
  const tico = (k) => `<span class="ti"><svg viewBox="0 0 16 16" stroke="${TI[k][0]}">${TI[k][1]}</svg></span>`;

  function regLabel() {
    const rail = S.usage === 'rail';
    return S.reglement === 'EC' ? (rail ? 'EN 1991-2 — LM71/SW2' : 'EN 1991-2 — LM1') : (rail ? 'UIC 71 — Livret 2.01' : 'Fascicule 61 titre II');
  }
  function treeModel() {
    const rail = S.usage === 'rail', T = C.TYPES[S.tablier.type], n = S.travees.length;
    return [
      { id: 'projet', ic: 'projet', l: S.projet.nom || 'Ouvrage', v: S.projet.ouvrage },
      { id: 'hyp', ic: 'hyp', l: 'Hypothèses', v: (S.reglement === 'EC' ? 'EC' : (rail ? 'UIC 71' : 'F61')) + ' · ' + S.hyp.betonTab + ' · σ ' + fr(S.fond.sigma, 2) },
      { id: 'profil', ic: 'profil', l: 'Profil en travers', v: (rail ? 'rail' : 'route') + ' · W = ' + fr(M.W, 2) + ' m' },
      { id: 'trace', ic: 'trace', l: 'Tracé & terrain', v: S.trace.actif ? 'PK ' + fr(S.trace.pk0, 2) + (M.trace && M.trace.checks.some((c) => !c.ok) ? ' · contrôle KO' : '') : 'non renseigné', warn: !!(M.trace && M.trace.checks.some((c) => !c.ok)) },
      { id: 'geo', ic: 'geo', l: 'Géotechnique', v: S.geo && S.geo.sondages && S.geo.sondages.length ? S.geo.sondages.length + ' sondage' + (S.geo.sondages.length > 1 ? 's' : '') : (S.sps ? S.spsNom || '.sps' : 'aucun rapport') },
      { id: 'tablier', ic: 'tablier', l: 'Tablier', v: T.nom + ' · h ' + fr(M.h, 2) + ' m', warn: M.st.k !== 'ok', kids: [
        { id: 'section', ic: 'section', l: 'Coupe transversale', v: fr(M.sec.Abet + M.sec.Aprefa, 2) + ' m²' },
        { id: 'gperm', ic: 'gperm', l: 'Charges permanentes', v: 'g = ' + fx(M.g, 1) + ' kN/m' },
      ] },
      { id: 'travees', ic: 'travees', l: 'Travées', v: n + ' · ' + fr(M.Ltot, 2) + ' m', kids: S.travees.map((L, i) => ({ id: 'T' + (i + 1), ic: 'travee', l: 'Travée ' + (i + 1), v: fr(L, 2) + ' m' })) },
      { id: 'appuis', ic: 'appuis', l: 'Appuis', v: (n > 1 ? C.PILES[S.piles.type].nom.toLowerCase() + ' · ' : '') + C.CULEES[S.culees.type].nom.toLowerCase(), kids: M.supports.map((s) => ({
        id: s.id, ic: s.kind === 'culee' ? 'culee' : 'pile', l: s.id, v: 'H ' + fr(s.H, 2) + ' · ' + (s.fo.mode === 'pieux' ? s.fo.n + ' pieux' : 'semelle'),
        warn: s.fo.mode === 'superficielle' ? s.fo.B > 10 : false,
      })) },
      { id: 'equip', ic: 'equip', l: 'Équipements', v: rail ? 'ballast' : ({ BN4: 'BN4', GBA: 'GBA', GC: 'garde-corps' }[S.equip.retenue]) },
    ];
  }
  const allIds = (nodes, out) => { nodes.forEach((x) => { out.push(x.id); if (x.kids) allIds(x.kids, out); }); return out; };
  function parentOf(id, nodes, p) {
    for (const x of nodes) { if (x.id === id) return p || null; if (x.kids) { const r = parentOf(id, x.kids, x.id); if (r !== undefined) return r; } }
    return undefined;
  }
  function renderTree() {
    const nodes = treeModel();
    if (!allIds(nodes, []).includes(selId)) selId = 'tablier';
    const li = (x) => {
      const hasK = x.kids && x.kids.length, open = hasK && expanded.has(x.id);
      return `<li role="treeitem"${hasK ? ` aria-expanded="${open}"` : ''} aria-selected="${x.id === selId}"><div class="tn${x.id === selId ? ' sel' : ''}" data-node="${x.id}" tabindex="${x.id === selId ? 0 : -1}">`
        + `<span class="tw${hasK ? (open ? ' o' : ' c') : ''}" data-tw="${hasK ? x.id : ''}"></span>${tico(x.ic)}<span class="tl">${esc(x.l)}${x.v ? `<span class="tv"> — ${esc(x.v)}</span>` : ''}</span>${x.warn ? '<span class="wb" title="Voir les messages">!</span>' : ''}</div>`
        + (open ? `<ul role="group">${x.kids.map(li).join('')}</ul>` : '') + '</li>';
    };
    $('#tree').innerHTML = `<ul>${nodes.map(li).join('')}</ul>`;
    $('#treeSub').textContent = '';
  }
  const visibleNodes = () => $$('#tree .tn');

  /* ───────── Grille de propriétés ───────── */
  const G = (t) => `<tr class="grp"><td colspan="2">${t}</td></tr>`;
  const pNum = (label, path, unit, o) => {
    o = o || {};
    const v = o.val !== undefined ? o.val : getPath(SV(), path);
    return `<tr><td title="${esc(label)}">${label}</td><td class="v"><div class="u"><input type="text" inputmode="decimal" data-k="${path}" value="${esc(show(v))}" placeholder="${esc(o.ph || '')}" aria-label="${esc(label)}"><span>${unit || ''}</span></div></td></tr>`;
  };
  const pTxt = (label, path) => `<tr><td>${label}</td><td class="v"><input type="text" class="txt" data-k="${path}" data-txt="1" value="${esc(getPath(SV(), path) || '')}" aria-label="${esc(label)}"></td></tr>`;
  const pSel = (label, path, opts) => {
    const v = String(getPath(SV(), path));
    return `<tr><td>${label}</td><td class="v"><select data-k="${path}" data-sel="1" aria-label="${esc(label)}">${opts.map(([val, t]) => `<option value="${esc(val)}"${String(val) === v ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></td></tr>`;
  };
  const pChk = (label, path, dis) => `<tr><td>${label}</td><td class="v"><input type="checkbox" data-k="${path}" data-chk="1"${getPath(SV(), path) ? ' checked' : ''}${dis ? ' disabled' : ''} aria-label="${esc(label)}"></td></tr>`;
  const pRO = (label, val) => `<tr class="ro"><td title="${esc(label)}">${label}</td><td>${val}</td></tr>`;
  const pNote = (t) => `<tr class="note"><td colspan="2">${t}</td></tr>`;
  const pBtns = (b) => `<tr class="btns"><td colspan="2">${b}</td></tr>`;
  const OUINON = (b) => (b ? 'oui' : 'non');

  /* appui : croquis cotés (vue de face = transversale, vue de côté = longitudinale) ; on saisit chaque dimension sur sa cote.
     Case vide : valeur automatique (en grisé). */
  function sketchHTML(s) {
    const isC = s.kind === 'culee', g = s.geo, f = s.fo, pie = f.mode === 'pieux', tr = M.trace && M.trace.sup[s.j].H != null;
    const P = isC ? 'culees' : 'piles', dp = P + '.dim.', fp = P + '.fdim.';
    const box = (x, y, inner, ro) => `<label class="ski${ro ? ' ro' : ''}" style="left:${x}%;top:${y}%">${inner}</label>`;
    const inp = (path, x, y, auto, pre, unit, d) => { const v = getPath(SV(), path); return box(x, y, `<b>${pre}</b><input type="text" inputmode="decimal" data-k="${path}" value="${v > 0 ? esc(show(v)) : ''}" placeholder="${esc(fr(auto, d == null ? 2 : d))}" aria-label="${pre}"><i>${unit == null ? 'm' : unit}</i>`); };
    const hIn = (x, y) => (tr ? box(x, y, `<b>H</b><span>${fr(s.H, 2)}</span><i>tracé</i>`, true)
      : box(x, y, `<b>H</b><input type="text" inputmode="decimal" data-k="${isC ? 'culees.hauteurs.' + (s.j === 0 ? 0 : 1) : 'piles.hauteurs.' + (s.j - 1)}" value="${esc(show(s.H))}" aria-label="Hauteur"><i>m</i>`));
    const C_ = 'fill:#e9ecef;stroke:#2b2e36;stroke-width:1.2', Cc = 'fill:#e3e6ea;stroke:#2b2e36;stroke-width:1.2', Dm = 'stroke:#e03131;stroke-width:.8;fill:none';
    const r = (x, y, w, h, st) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" style="${st || C_}"/>`;
    const ln = (x1, y1, x2, y2, st) => `<path d="M${x1} ${y1}L${x2} ${y2}" style="${st || Dm}"/>`;
    const dv = (x, y1, y2) => ln(x, y1, x, y2) + ln(x - 4, y1, x + 4, y1) + ln(x - 4, y2, x + 4, y2);
    const dh = (y, x1, x2) => ln(x1, y, x2, y) + ln(x1, y - 4, x1, y + 4) + ln(x2, y - 4, x2, y + 4);
    const sol = ln(0, 134, 320, 134, 'stroke:#2b2b2b;stroke-width:1') + '<path d="' + Array.from({ length: 40 }, (_, i) => `M${4 + i * 8} 134l-5 5`).join('') + '" style="stroke:#555;stroke-width:.6;fill:none"/>';
    /* fondation dans une vue : long = sens longitudinal (B, files nr, Lx) ou transversal (L, pieux par file m, Ly) */
    const fond = (x, w, longi) => {
      let o = r(x, 144, w, 16);
      if (pie) { const k = longi ? f.nr : f.m, nn = Math.min(k, 6); for (let i = 0; i < nn; i++) o += r(x + 10 + (w - 20) * (nn > 1 ? i / (nn - 1) : 0.5) - 5, 160, 10, 34, 'fill:#dee2e6;stroke:#2b2e36;stroke-width:1'); }
      return o + dh(pie ? 172 : 172, x, x + w) + dv(x + w + 10, 144, 160);
    };
    const fIn = (longi) => (pie
      ? (f.e > 0 ? inp(fp + (longi ? 'Lx' : 'Ly'), 50, 86, longi ? f.Lx : f.Ly, longi ? 'Lx' : 'Ly') + inp(fp + 'e', 91, 76, f.e, 'e') : '')
        + inp(fp + (longi ? 'nr' : 'm'), 18, 88, longi ? f.nr : f.m, longi ? 'files' : 'pieux', '', 0) + (longi ? inp(fp + 's', 82, 96, f.s, 'entraxe') : '')
      : inp(fp + (longi ? 'B' : 'L'), 50, 86, longi ? f.B : f.L, longi ? 'B' : 'L') + inp(fp + 'e', 91, 76, f.e, 'e'));
    const view = (title, svg, ins) => `<div class="skv"><div class="skt">${title}</div><div class="sk"><svg viewBox="0 0 320 200" aria-hidden="true">${sol}${svg}</svg>${ins}</div></div>`;
    let A = '', B = '';
    if (!isC) {
      const ch = g.ch, fut = g.fut, t = g.type;
      if (t === 'colonnes') {
        const xs = fut.paires ? [62, 98, 222, 258] : [80, 160, 240], wc = fut.sec === 'rect' || fut.sec === 'ellip' ? 32 : 24, cl = fut.sec === 'circ' || fut.sec === 'ellip' ? Cc : C_;
        A = view('Vue de face', fond(40, 240, false) + r(24, 22, 272, 24) + xs.map((x) => r(x - wc / 2, 46, wc, 98, cl)).join('') + dh(12, 24, 296) + dv(306, 22, 46) + dv(10, 22, 144),
          inp(dp + 'Lch', 50, 6, ch.L, 'L') + inp(dp + 'hch', 90, 17, ch.h, 'h') + inp(dp + 'D', 25, 45, fut.D, fut.sec === 'circ' ? 'Ø' : 'a') + inp(dp + 'n', 50, 45, fut.n, 'n', '', 0) + hIn(9, 58) + fIn(false));
        { const opt = (k, cur, L) => `<select data-sel="1" data-k="${k}">${L.map(([v, t]) => `<option value="${v}"${String(cur) === String(v) ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
          A += `<div class="skx"><label>Section ${opt('piles.col', fut.sec, [['circ', 'circulaire'], ['carre', 'carrée'], ['rect', 'rectangulaire'], ['octo', 'octogonale'], ['ellip', 'elliptique']])}</label>`
            + ((fut.sec === 'rect' || fut.sec === 'ellip') ? `<label>b (en travers) <input type="text" inputmode="decimal" data-k="piles.dim.bc" value="${SV().piles.dim.bc > 0 ? esc(show(SV().piles.dim.bc)) : ''}" placeholder="${esc(fr(fut.b, 2))}"><i>m</i></label>` : '')
            + `<label><input type="checkbox" data-chk="1" data-k="piles.paires"${fut.paires ? ' checked' : ''}> Fûts par paires (KLE LGV)</label>`
            + (fut.paires ? `<label>Entraxe de paire <input type="text" inputmode="decimal" data-k="piles.dim.sp" value="${SV().piles.dim.sp > 0 ? esc(show(SV().piles.dim.sp)) : ''}" placeholder="${esc(fr(fut.s, 2))}"><i>m</i></label>` : '')
            + '</div>'; }
        B = view('Vue de côté', fond(100, 120, true) + r(120, 22, 80, 24) + r(148, 46, 24, 98, Cc) + dh(12, 120, 200),
          inp(dp + 'bch', 50, 6, ch.b, 'b') + fIn(true));
      } else if (t === 'vy') {
        const Y = fut.form === 'Y', yn = Y ? 84 : 120;
        A = view('Vue de face', fond(40, 240, false) + r(56, 22, 208, 14) + (Y ? `<path d="M144 144H176V84L262 36H222L160 70L98 36H58L144 84Z" style="${C_}"/>` : `<path d="M132 144H188L262 36H222L160 ${yn}L98 36H58Z" style="${C_}"/>`) + dh(12, 56, 264) + dv(10, 22, 144),
          inp(dp + 'Lv', 50, 6, fut.Lt, 'L') + inp(dp + 'bf', 22, 30, fut.bw, 'bras') + inp(dp + 'a', 50, 60, fut.Lb, 'pied') + hIn(9, 58) + fIn(false));
        B = view('Vue de côté', fond(100, 120, true) + r(125, 22, 70, 14) + r(142, 36, 36, 108) + dh(92, 142, 178), inp(dp + 'e', 50, 46, fut.e, 'e') + fIn(true));
        A += `<div class="skx"><label>Forme <select data-sel="1" data-k="piles.vform"><option value="V"${Y ? '' : ' selected'}>en V</option><option value="Y"${Y ? ' selected' : ''}>en Y</option></select></label><span>Appui spécial PP73</span></div>`;
      } else if (t === 'voile') {
        const hd = !!ch;
        const y0 = hd ? 38 : 22, sl = fut.face === 'A' ? 0 : 14, tz = (x, w) => { const a = fut.face === 'B' ? sl : fut.face === 'C' ? -sl : 0, k = fut.n > 1 ? a / fut.n : a; return `<path d="M${x} ${y0}H${x + w}L${x + w - k} 144H${x + k}Z" style="${C_}"/>`; };
        const lam = fut.n === 3 ? tz(64, 52) + tz(134, 52) + tz(204, 52) + dh(12, 204, 256) : fut.n === 2 ? tz(72, 66) + tz(182, 66) + dh(12, 182, 248) : tz(60, 200) + dh(12, 60, 260);
        A = view('Vue de face', fond(40, 240, false) + (hd ? r(50, 22, 220, 16) : '') + lam + (hd ? dv(282, 22, 38) : '') + dv(10, 22, 144),
          inp(dp + 'Lv', 50, 6, fut.L, 'L') + (hd ? inp(dp + 'hch', 90, 15, ch.h, 'h') : '') + hIn(9, 58) + fIn(false));
        const pr = fut.grp === 1 ? r(142, y0, 36, 144 - y0) : fut.grp === 2 ? `<path d="M140 ${y0}H180L170 144H150Z" style="${C_}"/>` : `<path d="M150 ${y0}H170L180 144H140Z" style="${C_}"/>`;
        B = view('Vue de côté', fond(100, 120, true) + (hd ? r(125, 22, 70, 16) + dh(12, 125, 195) : '') + pr + dh(92, 142, 178),
          (hd ? inp(dp + 'bch', 50, 6, ch.b, 'b') : '') + inp(dp + 'e', 50, 46, fut.e, fut.grp === 1 ? 'e' : 'E₀') + fIn(true));
        { const opt = (k, cur, L) => `<select data-sel="1" data-k="${k}">${L.map(([v, t]) => `<option value="${v}"${String(cur) === String(v) ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
          A += `<div class="skx"><span><b>PP73 ${fut.grp}${fut.face}${fut.sect === 'arete' ? '1' : fut.sect === 'creuse' ? '2' : ''}</b></span>`
            + `<label>Lames ${opt('piles.dim.nl', fut.n, [[1, '1 voile'], [2, '2 lames'], [3, '3 lames']])}</label>`
            + `<label>Section ${opt('piles.sect', fut.sect, [['plane', 'plane'], ['arete', 'à arête (1A1)'], ['creuse', 'creuse (1A2)']])}</label>`
            + (fut.sect === 'plane' ? `<label>Extrémités ${opt('piles.bout', SV().piles.bout, [['droit', 'droites'], ['arrondi', 'arrondies'], ['pointu', 'pointues (avant-becs)']])}</label>` : '')
            + (fut.face !== 'A' ? `<label>Fruit F <input type="text" inputmode="decimal" data-k="piles.dim.fruit" value="${SV().piles.dim.fruit > 0 ? esc(show(SV().piles.dim.fruit)) : ''}" placeholder="${esc(fr(fut.fruit * 100, 1))}"><i>%</i></label>` : '')
            + (fut.grp !== 1 ? `<label>E₁ (pied) <input type="text" inputmode="decimal" data-k="piles.dim.e1" value="${SV().piles.dim.e1 > 0 ? esc(show(SV().piles.dim.e1)) : ''}" placeholder="${esc(fr(fut.e1, 2))}"><i>m</i></label>` : '')
            + '</div>'; }
      } else {
        A = view('Vue de face', fond(60, 200, false) + `<path d="M20 22H300V44L190 62H130L20 44Z" style="${C_}"/>` + r(130, 62, 60, 82) + dh(12, 20, 300) + dv(308, 22, 62) + dv(14, 22, 44) + dh(100, 130, 190) + dv(32, 62, 144),
          inp(dp + 'Lch', 50, 6, ch.L, 'L') + inp(dp + 'hch', 90, 21, ch.h, 'h') + inp(dp + 'h2', 11, 16, ch.h2, 'h₂') + inp(dp + 'bf', 50, 50, fut.b, 'b') + hIn(10, 52) + fIn(false));
        B = view('Vue de côté', fond(100, 120, true) + r(122, 22, 76, 40) + r(140, 62, 40, 82) + dh(12, 122, 198) + dh(100, 140, 180),
          inp(dp + 'bch', 50, 6, ch.b, 'b') + inp(dp + 'a', 50, 50, fut.a, 'ép.') + fIn(true));
        A += `<div class="skx"><label>Fruit du fût <input type="text" inputmode="decimal" data-k="piles.dim.fruit" value="${SV().piles.dim.fruit > 0 ? esc(show(SV().piles.dim.fruit)) : ''}" placeholder="0"><i>%</i></label></div>`;
      }
    } else {
      const so = g.sommier, rt = g.retours, en = g.type === 'enterree';
      if (!en) {   // culée remblayée (modèle KLE) : mur de front, sommier à gousset, semelle à patin et talon, murs en retour
        const U = rt.mode === 'U', R = C.culeeProfil(s);
        let sv = (U ? '<path d="M118 10H228L274 70V144H118Z" style="fill:#f8f9fa;stroke:#868e96;stroke-width:1;stroke-dasharray:5 3"/>' : '<path d="M160 10H262V40L160 80Z" style="fill:#f8f9fa;stroke:#868e96;stroke-width:1;stroke-dasharray:5 3"/>')
          + r(150, 10, 10, 30) + `<path d="M118 40H170V62L150 84V144H118Z" style="${C_}"/>` + ln(118, 62, 150, 62, 'stroke:#2b2e36;stroke-width:.8')
          + r(95, 144, 180, 16) + dh(4, 150, 160) + dv(178, 40, 62) + dh(100, 118, 150) + dh(172, 95, 118) + dh(172, 150, 275) + dv(10, 40, 144) + dh(4, 118, 274);
        let si = inp(dp + 'egg', 44, 12, g.egg, 'e<sub>gg</sub>') + inp(dp + 'hs', 62, 22, so.h, 'h<sub>s</sub>') + inp(dp + 'ef', 38, 44, g.mur.e, 'e') + hIn(9, 50)
          + inp(dp + 'a1', 22, 26, so.a1, 'avant') + inp(dp + 'Lmr', 78, 2, rt.L, 'L<sub>mr</sub>');
        if (f.mode === 'superficielle') si += inp(dp + 'pat', 16, 92, R.uf - R.u0, 'patin') + inp(fp + 'B', 66, 92, f.B, 'B') + inp(fp + 'e', 91, 76, f.e, 'e');
        else si += fIn(true);
        A = view('Vue de côté (coupe à l’axe)', sv, si);
        A += `<div class="skx"><label>Murs en retour <select data-sel="1" data-k="culees.retours"><option value="U"${U ? ' selected' : ''}>en U sur la semelle</option><option value="suspendus"${U ? '' : ' selected'}>suspendus</option></select></label>`
          + `<label>Gros béton <input type="text" inputmode="decimal" data-k="culees.dim.gb" value="${g.gros > 0 ? esc(show(g.gros)) : ''}" placeholder="0"><i>m</i></label></div>`;
        let fv = r(30, 40, 260, 22) + r(30, 62, 260, 82) + r(30, 10, 8, 134, 'fill:#f1f3f5;stroke:#495057;stroke-width:1') + r(282, 10, 8, 134, 'fill:#f1f3f5;stroke:#495057;stroke-width:1') + dh(4, 282, 290)
          + `<text x="160" y="104" font-size="10" text-anchor="middle" fill="#495057">mur de front L = ${fr(so.L, 2)} m</text>`;
        B = view('Vue de face', fv + fond(20, 280, false), inp(dp + 'em', 88, 2, rt.e, 'e<sub>mr</sub>') + fIn(false));
        return A + B;
      }
      // vue de côté : coupe longitudinale de la culée (remblai à droite)
      let sv = r(150, 10, 10, 30) + (so ? r(122, 40, 76, 22) : '') + `<path d="M198 10H314V${so ? 62 : 100}H198" style="fill:#f8f9fa;stroke:#868e96;stroke-width:1;stroke-dasharray:5 3"/>` + dh(4, 198, 314) + dh(28, 150, 160);
      let si = inp(dp + 'egg', 40, 13, g.egg, 'e<sub>gg</sub>') + inp(dp + 'Lmr', 80, 2, rt.L, 'L') + hIn(9, 56);
      if (so) { sv += dv(112, 40, 62) + dh(70, 122, 198); si += inp(dp + 'hs', 24, 25, so.h, 'h') + inp(dp + 'bs', 50, 35, so.b, 'b'); }
      if (en) {
        if (g.colonnes) { sv += r(147, 62, 26, 82, Cc) + dh(110, 147, 173); si += inp(dp + 'D', 70, 55, g.colonnes.D, 'Ø'); }
      } else { const m = g.mur; sv += r(144, so ? 62 : 40, 32, so ? 82 : 104) + dh(110, 144, 176); si += inp(dp + 'ef', 70, 55, m.e, 'e'); }
      sv += fond(100, 120, true) + dv(10, so ? 40 : 40, 144);
      A = view('Vue de côté', sv, si + fIn(true));
      {   // pile-culée PP73 : disposition de la partie supérieure, chevêtre, retours, section des appuis, nervure
        const opt = (k, cur, L) => `<select data-sel="1" data-k="${k}">${L.map(([v, t]) => `<option value="${v}"${String(cur) === String(v) ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
        A += `<div class="skx"><span><b>Disposition ${g.dispo}</b> (PP73)</span>`
          + `<label><input type="checkbox" data-chk="1" data-k="culees.gg"${SV().culees.gg !== false ? ' checked' : ''}> Mur garde-grève</label>`
          + `<label>Chevêtre ${opt('culees.chev', SV().culees.chev, [['L', 'long'], ['C', 'court']])}</label>`
          + `<label>Retours ${opt('culees.retours', rt.mode, [['AR', 'petits murs ≤ 1,50 m (AR)'], ['AV', 'murettes latérales (AV)'], ['suspendus', 'murs suspendus'], ['aucun', 'aucun']])}</label>`
          + `<label>Appuis ${opt('culees.section', SV().culees.section, [['circ', 'colonnes'], ['carre', 'poteaux carrés']])}</label>`
          + (f.mode === 'superficielle' ? `<label><input type="checkbox" data-chk="1" data-k="culees.nervure"${SV().culees.nervure !== false ? ' checked' : ''}> Nervure</label>` : '')
          + '</div>';
      }
      // vue de face : sommier sur toute la largeur, colonnes, murs en retour
      let fv = (so ? r(30, 40, 260, 22) : r(30, 40, 260, 104)) + r(22, 10, 8, 120, 'fill:#f1f3f5;stroke:#495057;stroke-width:1') + r(290, 10, 8, 120, 'fill:#f1f3f5;stroke:#495057;stroke-width:1') + dh(4, 290, 298)
        + `<text x="160" y="34" font-size="10" text-anchor="middle" fill="#495057">${so && so.court ? 'chevêtre court' : 'chevêtre'} L = ${fr(so ? so.L : g.ly, 2)} m</text>`;
      let fi = inp(dp + 'em', 88, 2, rt.e, 'e<sub>mr</sub>');
      if (en && g.colonnes) { fv += [80, 160, 240].map((x) => r(x - 12, 62, 24, 82, Cc)).join(''); fi += inp(dp + 'n', 50, 52, g.colonnes.n, 'n', '', 0); }
      B = view('Vue de face', fv + fond(40, 240, false), fi + fIn(false));
    }
    return A + B;
  }
  function supDims(s) {
    const f = s.fo, isC = s.kind === 'culee', k = isC ? 'fond.culees' : 'fond.piles';
    let h = G('Fondation') + pSel('Type', k, [['superficielle', 'Semelle superficielle'], ['pieux', 'Pieux forés']]);
    if (f.mode === 'pieux') h += pNum('Diamètre des pieux', 'fond.diam', 'm') + pNum('Longueur des pieux', 'fond.long', 'm');
    if (isC && S.usage !== 'rail') h += pChk('Dalle de transition', 'culees.dalleTransition');
    return h + pNote('Cases vides : dimension automatique (valeur en grisé). Fondation dimensionnée d’après la descente de charges.');
  }

  function propsHTML() {
    const rail = S.usage === 'rail', T = C.TYPES[S.tablier.type], n = S.travees.length, id = selId, m = M;
    let h = '', sub = '';
    if (id === 'projet') {
      sub = 'Projet';
      h = G('Identification') + pTxt('Nom de l’ouvrage', 'projet.nom') + pTxt('Repère', 'projet.ouvrage') + pTxt('Référence', 'projet.ref') + pTxt('Maître d’ouvrage', 'projet.moa') + pTxt('Lieu', 'projet.lieu')
        + G('Cartouche du plan d’ensemble') + pTxt('Phase', 'projet.phase') + pTxt('Indice', 'projet.indice') + pTxt('Date', 'projet.date') + pTxt('Bureau d’études', 'projet.bet')
        + pTxt('Dessiné par', 'projet.dessine') + pTxt('Vérifié par', 'projet.verifie') + pTxt('Validé par', 'projet.valide');
    } else if (id === 'hyp') {
      sub = 'Hypothèses';
      h = G('Hypothèses de calcul') + pRO('Règlement', esc(regLabel())) + pRO('Béton tablier / appuis', S.hyp.betonTab + ' / ' + S.hyp.betonApp) + pRO('σ sol admissible', fr(S.fond.sigma, 2) + ' MPa')
        + pNote('Toutes les hypothèses (règlement, matériaux, poids volumiques, déformations, sol, séisme, prix, hypothèses particulières) se saisissent dans l’onglet <b>Hypothèses</b> de la fenêtre principale.')
        + pBtns('<button class="mini" data-cmd="tab" data-arg="hyp">Ouvrir les hypothèses</button>');
    } else if (id === 'trace') {
      sub = 'Tracé & terrain';
      const t = S.trace, ob = t.obstacle, TR = M.trace;
      h = G('Tracé') + pChk('Caler l’ouvrage sur le tracé', 'trace.actif')
        + pNote('Saisie simple : un élément en plan, une pente (et un raccordement), le dévers, quelques points de TN et l’obstacle franchi. Les hauteurs d’appuis, les cotes et le biais en découlent.');
      if (t.actif) {
        h += G('Tracé en plan (TP)') + pNum('PK de la culée C0', 'trace.pk0', 'm') + pNum('Rayon en plan (0 : droite ; + : à droite)', 'trace.R', 'm')
          + pNum('Gisement de l’axe', 'trace.G0', 'gr') + pNum('X au PK de C0', 'trace.X0', 'm', { val: t.X0 || '', ph: 'facultatif' }) + pNum('Y au PK de C0', 'trace.Y0', 'm', { val: t.Y0 || '', ph: 'facultatif' })
          + pTxt('Direction côté C0', 'trace.versG') + pTxt('Direction côté C' + n, 'trace.versD')
          + G('Profil en long (PL)') + pNum('Ligne rouge au PK de C0', 'trace.z0', 'm') + pNum('Pente (− : descendante)', 'trace.p1', '%')
          + pNum('Rayon du raccordement', 'trace.Rv', 'm', { val: t.Rv || '', ph: 'aucun' })
          + (t.Rv > 0 ? pNum('PK du sommet', 'trace.pkS', 'm') + pNum('Pente après le sommet', 'trace.p2', '%') : '')
          + G('Profil en travers (PT)') + pSel('Dévers', 'trace.typeDevers', [['toit', 'En toit'], ['unique', 'Dévers unique']]) + pNum('Valeur du dévers', 'trace.devers', '%')
          + G('Terrain naturel') + pTxt('Points TN « PK;Z PK;Z … »', 'trace.tnTxt') + pRO('Points lus', String(t.tn.length)) + `<tr><td colspan="2"><button type="button" class="pbtn" data-cmd="tnImport" title="Profil en long du TN (DXF 2D : X = PK, Y = Z) ou semis de points X Y Z (DXF, XYZ, CSV), projetés sur l’axe du tracé">Importer le TN (DXF, XYZ, CSV)…</button></td></tr>` + pNum('Couverture des fondations', 'trace.couv', 'm')
          + G('Obstacle franchi') + pSel('Type', 'trace.obstacle.type', [['aucun', 'Aucun'], ['oued', 'Oued / cours d’eau'], ['voie', 'Voie ferrée'], ['route', 'Route']]);
        if (ob.type !== 'aucun') h += pTxt('Désignation', 'trace.obstacle.nom') + pNum('Gisement de l’obstacle', 'trace.obstacle.gis', 'gr', { val: ob.gis || '', ph: 'biais saisi' });
        if (ob.type === 'oued') h += pNum('Cote du fond du lit', 'trace.obstacle.zFond', 'm', { val: ob.zFond || '' }) + pNum('Plus hautes eaux (PHE)', 'trace.obstacle.phe', 'm', { val: ob.phe || '' })
          + pNum('Profondeur d’affouillement', 'trace.obstacle.aff', 'm') + pNum('Revanche minimale', 'trace.obstacle.revanche', 'm');
        if (ob.type === 'voie' || ob.type === 'route') h += pNum('PK de l’axe franchi', 'trace.obstacle.pk', 'm', { val: ob.pk || '' }) + pNum(ob.type === 'voie' ? 'Cote du rail' : 'Cote de la chaussée', 'trace.obstacle.zVoie', 'm', { val: ob.zVoie || '' })
          + pNum('Gabarit à respecter', 'trace.obstacle.gabarit', 'm', { val: ob.gabarit || '' });
        if (TR) {
          h += G('Cotes calculées');
          TR.sup.forEach((x) => { h += pRO(x.id + ' — PK ' + fr(x.pk, 2), 'LR ' + fr(x.LR, 2) + ' · appui ' + fr(x.zSeat, 2) + (x.TN != null ? ' · TN ' + fr(x.TN, 2) + ' · <b>H ' + fr(x.H, 2) + '</b>' + (x.limAff ? ' (affouillement)' : '') : ' · TN ?')); });
          if (TR.biais != null) h += pRO('Biais déduit', '<b>' + fr(TR.biais, 1) + ' gr</b>');
          TR.checks.forEach((c) => { h += pRO(esc(c.lab), `<span style="color:${c.ok ? 'var(--ok)' : 'var(--danger)'}">${fr(c.val, 2)} m ${c.ok ? '≥' : '<'} ${fr(c.lim, 2)} m</span>`); });
        }
      }
    } else if (id === 'geo') {
      sub = 'Géotechnique';
      const GE = S.geo, SD = GE && GE.sondages || [];
      h = G('Rapport géotechnique') + pRO('Source', esc(GE && GE.source || '—'))
        + pBtns(`<button class="mini" data-cmd="geoPdf">${SD.length ? 'Importer un autre rapport' : 'Importer le rapport (PDF)'}</button> <button class="mini" data-cmd="sps">Sondage .sps</button>${SD.length ? ' <button class="mini" data-cmd="geoDel">Retirer</button>' : ''}`)
        + (GEO.busy ? pNote('<b>Lecture du rapport en cours…</b> ' + esc(GEO.step || '')) : '') + (GEO.err ? pNote('<span style="color:var(--danger)">' + esc(GEO.err) + '</span>') : '');
      if (!SD.length && !GEO.busy) h += pNote('L’assistant lit le rapport (y compris les tableaux scannés) et en extrait les sondages : position, cote de tête, coupe lithologique, nappe, essais pressiométriques (EM, pf, pl) et recommandations. Vous vérifiez avant usage.');
      SD.forEach((d, i) => {
        const E = d.essais || [], L = d.lithologie || [], used = S.spsNom === 'rapport : ' + d.sondage;
        h += G(esc(d.sondage || 'Sondage ' + (i + 1)) + (d.appui ? ' — ' + esc(d.appui) : '') + (used ? ' ✓ fondations' : ''))
          + pNum('PK', 'geo.sondages.' + i + '.pk', 'm', { val: d.pk == null ? '' : d.pk, ph: 'à préciser' }) + pNum('Cote de tête', 'geo.sondages.' + i + '.z', 'm', { val: d.z || '' })
          + pNum('Nappe (profondeur)', 'geo.sondages.' + i + '.nappe', 'm', { val: d.nappe || '' }) + pRO('Profondeur', fr(+d.fin || 0, 2) + ' m')
          + pRO('Coupe', L.map((c) => fr(c.z, 1) + ' : ' + esc(c.desc)).join('<br>') || '—')
          + pRO('Essais pressiométriques', E.length ? E.length + ' essais · pl* ' + fr(Math.min(...E.map((e) => e.pl)), 2) + ' à ' + fr(Math.max(...E.map((e) => e.pl)), 2) + ' MPa' : 'aucun')
          + (E.length ? pBtns(`<button class="mini" data-cmd="geoUse" data-arg="${i}">${used ? 'Sondage retenu' : 'Utiliser pour les fondations'}</button>`) : '');
      });
      if (GE && GE.reco) h += G('Recommandations du rapport') + pNote(esc(GE.reco).replace(/\n/g, '<br>'));
      if (S.sps && /^rapport/.test(S.spsNom || '')) { const e = geoSigma(S.sps); if (e) h += G('Estimation (Fascicule 62)') + pRO('ple* sous semelle (≈ 1,5 B)', fr(e.ple, 2) + ' MPa') + pRO('σ ELS ≈ kp·ple*/3 (kp 0,8)', '<b>' + fr(e.sig, 2) + ' MPa</b>') + pBtns(`<button class="mini" data-cmd="geoSig" data-arg="${fr(e.sig, 3).replace(',', '.')}">Appliquer σ = ${fr(e.sig, 2)} MPa</button>`); }
    } else if (id === 'profil') {
      sub = 'Profil en travers';
      h = G('Usage') + pSel('Type d’ouvrage', 'usage', [['route', 'Pont-route'], ['rail', 'Pont-rail']]) + G('Profil en travers');
      if (rail) h += pNum('Nombre de voies', 'profil.nbVoiesFer', '') + pNum('Entraxe des voies', 'profil.entraxe', 'm') + pNum('Demi-largeur hors voie', 'profil.demiLarg', 'm');
      else h += pNum('Trottoir gauche', 'profil.trottoirG', 'm') + pNum('Chaussée (roulable)', 'profil.roulable', 'm') + pNum('Trottoir droit', 'profil.trottoirD', 'm');
      h += pNum('Largeur imposée', 'profil.largeurForcee', 'm', { val: S.profil.largeurForcee || '', ph: 'auto' }) + pRO('Largeur du tablier W', '<b>' + fr(m.W, 2) + ' m</b>');
    } else if (id === 'tablier') {
      sub = T.nom;
      h = G('Tablier') + pSel('Type', 'tablier.type', C.TYPE_KEYS.map((k) => { const st = C.typeStatus(k, S.travees, S.usage); return [k, C.TYPES[k].nom + ' — ' + C.TYPES[k].titre.toLowerCase() + (st.k === 'ok' ? '' : st.k === 'lim' ? ' (limite)' : ' (hors domaine)')]; }))
        + pRO('Domaine d’emploi', T.dom[S.usage].join(' – ') + ' m')
        + pNum('Hauteur imposée', 'tablier.h', 'm', { val: S.tablier.h || '', ph: fr(m.pd.h, 2) + ' (auto)' })
        + pChk('Travées continues', 'tablier.continu', !(T.iso && T.cont && n > 1))
        + (T.famille === 'poutres' ? pChk('Hourdis continu sur appuis', 'tablier.dalleContinuite', n <= 1) : '')
        + pChk('Deux tabliers jumelés (joint longitudinal)', 'tablier.jumeaux')
        + (S.tablier.jumeaux ? pNum('Largeur du joint', 'tablier.joint', 'm', { val: S.tablier.joint }) : '')
        + G('Prédimensionnement') + pNote('h = <b>' + fr(m.h, 2) + ' m</b>' + (m.hAuto ? ' — ' + esc(m.pd.regle) : ' (imposée ; prédimensionnement ' + fr(m.pd.h, 2) + ' m)') + '.<br>' + esc(T.ref));
    } else if (id === 'section') {
      sub = 'Coupe transversale';
      const tmp = document.createElement('div'); tmp.innerHTML = tPredim();
      const rows = [...tmp.querySelectorAll('table')[0].rows].slice(5);
      h = G('Coupe transversale') + rows.map((r) => pRO(r.cells[0].textContent, r.cells[1].innerHTML)).join('')
        + (M.an ? G('Caractéristiques de la section brute') + pRO('Aire B', fr(M.an.sec.A, 3) + ' m²') + pRO('Inertie I', fr(M.an.sec.I, 4) + ' m⁴') + pRO('v / v′', fr(M.an.sec.v, 3) + ' / ' + fr(M.an.sec.vp, 3) + ' m') + pRO('Rendement ρ', fr(M.an.sec.rho, 3)) : '');
    } else if (id === 'gperm') {
      sub = 'Charges permanentes';
      h = G('Par mètre de tablier (kN/m)') + pRO('Poids propre de la structure', fx(m.gStruct, 1)) + (m.gEnt > 0 ? pRO('Entretoises d’about', fx(m.gEnt, 1)) : '')
        + m.sup.rows.map((r) => pRO(esc(r[0]), fx(r[1], 1))).join('') + pRO('<b>Total g</b>', '<b>' + fx(m.g, 1) + '</b>');
    } else if (id === 'travees') {
      sub = n + ' travée' + (n > 1 ? 's' : '');
      h = G('Travées') + pRO('Nombre', String(n)) + pRO('Longueur entre culées', '<b>' + fr(m.Ltot, 2) + ' m</b>') + pRO('Fonctionnement', m.cont ? 'continu' : 'travées indépendantes')
        + pNum('Biais', 'biais', 'gr')
        + pNote('Sélectionnez une travée dans l’arborescence pour modifier sa portée.')
        + pBtns(`<button class="mini" data-cmd="addSpan"${n >= 12 ? ' disabled' : ''}>Ajouter une travée</button> <button class="mini" data-cmd="delSpan"${n <= 1 ? ' disabled' : ''}>Retirer la dernière</button>`);
    } else if (/^T\d+$/.test(id)) {
      const i = +id.slice(1) - 1;
      sub = 'Travée ' + (i + 1);
      h = G('Travée ' + (i + 1)) + pNum('Portée (entre axes d’appui)', 'travees.' + i, 'm') + pRO('Abscisses', fr(m.xs[i], 2) + ' → ' + fr(m.xs[i + 1], 2) + ' m')
        + pRO('Appuis', M.supports[i].id + ' → ' + M.supports[i + 1].id)
        + (M.an ? G('Efforts (analyse longitudinale)') + spanRO(i) : '')
        + pBtns(`<button class="mini" data-cmd="insSpan" data-arg="${i}"${n >= 12 ? ' disabled' : ''}>Dupliquer</button> <button class="mini" data-cmd="splitSpan" data-arg="${i}"${n >= 12 ? ' disabled' : ''}>Couper en deux</button> <button class="mini" data-cmd="rmSpan" data-arg="${i}"${n <= 1 ? ' disabled' : ''}>Supprimer</button>`);
    } else if (id === 'appuis') {
      sub = M.supports.length + ' lignes d’appui';
      h = G('Types d’appuis') + (n > 1 ? pSel('Piles', 'piles.type', Object.keys(C.PILES).map((k) => [k, C.PILES[k].nom + ' — ' + C.PILES[k].desc.toLowerCase()])) : '')
        + pSel('Culées', 'culees.type', Object.keys(C.CULEES).map((k) => [k, C.CULEES[k].nom + ' — ' + C.CULEES[k].desc.toLowerCase()]))
        + (rail ? '' : pChk('Dalles de transition', 'culees.dalleTransition'))
        + G('Fondations') + (n > 1 ? pSel('Piles', 'fond.piles', [['superficielle', 'Semelles'], ['pieux', 'Pieux forés']]) : '') + pSel('Culées', 'fond.culees', [['superficielle', 'Semelles'], ['pieux', 'Pieux forés']])
        + pNote('Sol et pieux : voir l’onglet Hypothèses. Sélectionnez un appui pour sa hauteur et ses résultats.');
    } else if (/^[CP]\d+$/.test(id)) {
      const s = M.supports.find((x) => x.id === id);
      if (s.kind === 'culee') {
        sub = 'Culée ' + id + ' — ' + C.CULEES[s.geo.type].nom.toLowerCase();
        h = supDims(s);
      } else {
        sub = 'Pile ' + id + ' — ' + C.PILES[s.geo.type].nom.toLowerCase();
        h = supDims(s);
      }
    } else if (id === 'equip') {
      sub = 'Équipements';
      h = G('Équipements');
      if (!rail) h += pSel('Dispositif de retenue', 'equip.retenue', [['BN4', 'Barrière BN4'], ['GBA', 'GBA (béton)'], ['GC', 'Garde-corps seul']]) + pNum('Épaisseur d’enrobés', 'equip.revetement', 'm');
      h += pChk('Corniches', 'equip.corniches') + pChk('Étanchéité', 'equip.etancheite') + (rail ? '' : pChk('Gargouilles', 'equip.gargouilles'));
      if (rail) h += pNote('Ballast 0,60 m, caniveaux à câbles et garde-corps comptés d’office.');
    }
    return { h: `<table class="pg"><tbody>${h}</tbody></table>`, sub };
  }
  function renderProps() { const p = propsHTML(); const sp = /^[CP]\d+$/.test(selId) && M.supports.find((x) => x.id === selId); $('#props').innerHTML = galleryHTML(selId) + (sp ? sketchHTML(sp) : '') + p.h; $('#propSub').textContent = p.sub; if (typeof placePop === 'function') placePop(); }

  /* ───────── Panneau de contrôle (à gauche du plan d'ensemble et des plans de coffrage) :
     on configure l'ouvrage ici, toutes les planches se mettent à jour ───────── */
  const pcOpen = new Set(), pcShut = new Set();
  let pcStep = 'gen';   // étape affichée dans la carte
  const pcGrp = {};   // groupe de cotes ouvert, par étape
  let pcMin = false, trvOpen = false;
  const isMob = () => window.matchMedia && matchMedia('(max-width:760px)').matches;   // téléphone : panneau en tiroir bas, replié au départ
  try { pcMin = !!JSON.parse(localStorage.getItem(UIKEY) || '{}').pcMin; } catch (e) { /* stockage indisponible */ }
  if (isMob()) pcMin = true;
  function pcMinSet(v) { pcMin = v; if (!isMob()) saveUI('pcMin', v); const pe = $('#pc'); pe.classList.toggle('min', v); const r = $('#pcRail'); if (r) r.hidden = !v || pe.hidden; pe.parentElement.classList.toggle('pcOn', !v && !pe.hidden); if (!v) renderPC(); if (vbBase && !isTable() && view !== '3d') fitView(); }
  const pcShown = () => view.startsWith('plan') || view.startsWith('cof:') || view === 'metre';
  /* familles d'ouvrages (carte du Composer) */
  const FAMS = {
    poutres: { nom: 'Ponts à poutres', sous: 'BA - BP', types: ['VIPP', 'PPBA'] },
    dalle: { nom: 'Ponts-dalles', sous: 'BA - BP', types: ['PSIDA', 'PSIDP'] },
    prp: { nom: 'Poutrelles enrobées', sous: 'poutrelles métalliques enrobées', types: ['PRP'] },
    mixte: { nom: 'Bipoutres mixtes', sous: 'bipoutres acier-béton', types: ['MIXTE'] },
    hybride: { nom: 'Ponts hybrides', sous: 'modules de types différents', types: ['VIPP', 'PPBA', 'PSIDA', 'PSIDP', 'PRP', 'MIXTE'] },
    cadre: { nom: 'Cadres', sous: 'une ou plusieurs ouvertures', types: [], page: 'cadre' },
    portique: { nom: 'Portiques', sous: 'portique simple ou multiple', types: [], page: 'portique' },
    dalot: { nom: 'Dalots hydrauliques', sous: 'dalots simples ou multiples', types: [], page: 'dalot' },
  };
  const isHyb = (S_) => { const h = (S_ || SV()).tablier.hyb || {}; return Object.keys(h).some((k) => h[k] && h[k] !== (S_ || SV()).tablier.type); };
  const famOf = (t) => { if (S && isHyb(SV())) return 'hybride'; const f = C.TYPES[t] && C.TYPES[t].famille; return f === 'dalle' ? 'dalle' : f === 'poutres' ? 'poutres' : f === 'prp' ? 'prp' : 'mixte'; };
  function setFamille(k) {
    if (FAMS[k] && FAMS[k].page) { location.href = 'cadres.html?modele=' + FAMS[k].page; return; }
    if (!FAMS[k]) return;
    S = familleDepart(k); side = 'G'; SVc = null; selId = 'tablier'; view = 'plan'; SIG = null; UPD.clear(); recompute(true);
  }
  /* ouvrage de départ de chaque famille : viaduc de l'oued Tensift (KLE) pour les ponts à poutres, gabarit KLE en dalle ou en mixte pour les autres */
  function familleDepart(k) {
    if (k === 'poutres') return C.normalize(C.tensift ? C.tensift() : JSON.parse(JSON.stringify(C.vitrine)));   // viaduc de l'oued Tensift : VIPP 9 travées en 3 modules
    if (k === 'hybride') {   // Tensift hybride : modules 1 et 2 en VIPP (3 × 41,50), module 3 en pont-dalle PSI-DA 15 + 15 + 15
      const H = C.tensift(); H.travees = [41.5, 41.5, 41.5, 41.5, 41.5, 41.5, 15, 15, 15]; H.tablier.modules = [3, 6]; H.tablier.hyb = { 2: 'PSIDA' };
      H.projet = Object.assign({}, H.projet, { nom: 'Pont hybride — modèle Tensift', ouvrage: 'Hybride : 2 modules VIPP 3 × 41,50 + 1 module PSI-DA 3 × 15,00' });
      return C.normalize(H);
    }
    const tr = k === 'dalle' ? [12, 15, 12] : k === 'prp' ? [15, 18, 15] : [30, 40, 30];
    let D = C.gabaritKLE ? C.normalize(C.gabaritKLE({ type: 'VIPP', travees: tr })) : C.normalize(C.defaults('route'));
    D.travees = tr.slice(); D.tablier.type = k === 'dalle' ? 'PSIDA' : k === 'prp' ? 'PRP' : 'MIXTE'; D.tablier.h = 0; D.tablier.continu = null; D.tablier.jumeaux = false; D.tablier.deux = false; delete D.gauche; delete D.droit;
    D.projet = Object.assign({}, D.projet, { nom: k === 'dalle' ? 'Pont-dalle' : k === 'prp' ? 'Pont à poutrelles enrobées' : 'Pont mixte', ouvrage: k === 'dalle' ? 'Pont-dalle PSI-DA 12 + 15 + 12 m (gabarit KLE)' : k === 'prp' ? 'Poutrelles enrobées PRP 15 + 18 + 15 m' : 'Bipoutre mixte 30 + 40 + 30 m' });
    return C.normalize(D);
  }
  function renderPC() {
    const el = $('#pc'); if (!el || el.hidden) return;
    const GS = globalS(), S = SV();   // le panneau lit le pont actif (deux ouvrages) ou l'ouvrage entier
    const rail = S.usage === 'rail', n = S.travees.length, tab = (x) => `<table class="pg"><tbody>${x}</tbody></table>`;
    const sec = (k, t, sub, body) => (k !== pcStep ? '' : `<div class="pcs pcsx" data-pc="${k}">${sub ? `<div class="pcsub">${sub}</div>` : ''}${body}</div>`);
    let h = `<div class="pch"><button type="button" class="pcx" data-cmd="pcMin" title="Replier le panneau (touche D) — le plan garde toute la largeur" aria-label="Replier le panneau">«</button><b>PANNEAU DE CONTRÔLE</b><small>${esc(S.projet.ouvrage || S.projet.nom || 'Ouvrage')} — ${n} travée${n > 1 ? 's' : ''} · ${fr(M.Ltot, 2)} m · W ${fr(M.W, 2)} m</small></div>`;
    if (GS.tablier.jumeaux) {
      const d2 = !!GS.tablier.deux;
      h += `<div class="pcj"><label><input type="checkbox" data-k="tablier.deux" data-chk="1"${d2 ? ' checked' : ''}> Tabliers jumelés : <b>deux ouvrages distincts</b></label>`
        + (d2 ? `<div class="pcseg"><button type="button" data-pcx="side:G" class="${side === 'G' ? 'on' : ''}">Pont gauche</button><button type="button" data-pcx="side:D" class="${side === 'D' ? 'on' : ''}">Pont droit</button></div>`
          + `<div class="pcdup"><button type="button" data-pcx="dup:G">Dupliquer gauche → droit</button><button type="button" data-pcx="dup:D">Dupliquer droit → gauche</button></div>`
          + `<small>Tablier, piles, culées et fondations se saisissent pour le pont ${side === 'G' ? 'gauche' : 'droit'} ; les planches et la 3D montrent ce pont.</small>`
          : '<small>Cochez pour saisir et dessiner séparément le pont gauche et le pont droit (sinon, les deux tabliers sont identiques).</small>') + '</div>';
    }
    /* la carte : une étape à la fois (ouvrage, tablier, piles, culées), choix visuel du type puis cotes principales */
    const STEPS = [['gen', 'Ouvrage', 'route'], ['tab', 'Tablier', S.tablier.type], ['pile', 'Piles', S.piles.type], ['culee', 'Culées', S.culees.type], ['sol', 'Sol', 'geo']].filter(([k]) => k !== 'pile' || M.supports.some((x) => x.kind === 'pile'));
    if (!STEPS.some(([k]) => k === pcStep)) pcStep = 'gen';
    h += '<div class="pcstep" style="grid-template-columns:repeat(' + STEPS.length + ',1fr)">' + STEPS.map(([k, l, ic], i) => `<button type="button" data-pcx="step:${k}" class="${k === pcStep ? 'on' : ''}"><i>${i + 1}</i>${l}</button>`).join('') + '</div>';
    if (pcStep === 'sol') {   // géotechnique : importer le rapport ou un sondage, ou saisir les valeurs
      const SD = (S.geo && S.geo.sondages) || [];
      h += '<div class="pcsol"><button type="button" data-cmd="geoPdf"><b>PDF</b><span>Importer le rapport géotechnique<small>PDF — sondages et essais lus par l’assistant</small></span></button>'
        + '<button type="button" data-cmd="sps"><b>.sps</b><span>Importer un sondage pressiométrique<small>fichier .sps</small></span></button></div>'
        + (SD.length || S.sps ? `<div class="pcsub">${SD.length ? SD.length + ' sondage' + (SD.length > 1 ? 's' : '') + ' importé' + (SD.length > 1 ? 's' : '') : ''}${S.sps ? (SD.length ? ' · ' : '') + 'sondage : ' + esc(S.spsNom || '.sps') : ''} — <a href="#" data-cmd="pick" data-arg="geo">voir le détail</a></div>` : '')
        + tab(G('Saisie directe') + pNum('σ admissible du sol (ELS)', 'fond.sigma', 'MPa') + pSel('Fondation des piles', 'fond.piles', [['superficielle', 'Semelles'], ['pieux', 'Pieux forés']]) + pSel('Fondation des culées', 'fond.culees', [['superficielle', 'Semelles'], ['pieux', 'Pieux forés']])
          + pNum('Diamètre des pieux', 'fond.diam', 'm') + pNum('Longueur des pieux', 'fond.long', 'm') + pNum('Charge admissible par pieu', 'fond.qadm', 'MN')
          + pNote('Valeurs du rapport géotechnique ; un sondage importé permet d’estimer σ (fascicule 62).'));
    }
    const tiles = (cmd, keys, cur, lab) => '<div class="pctile' + (keys.length > 4 ? ' sm' : '') + '">' + keys.map((k) => `<button type="button" data-cmd="${cmd}" data-arg="${k}" class="${k === cur ? 'on' : ''}">${icoW(k)}<span>${esc(lab(k))}</span></button>`).join('') + '</div>';
    if (pcStep === 'tab' && famOf(S.tablier.type) === 'hybride') h += '<div class="pcs pcsx"><div class="pcsub">Type de tablier de chaque module</div>' + tab((M.modules && M.modules.length > 1 && famOf(S.tablier.type) === 'hybride' ? M.modules.map((m, k) => pSel('Module ' + (k + 1) + ' (' + M.supports[m.a].id + ' → ' + M.supports[m.b].id + ')', 'tablier.hyb.' + k,
          [['', 'comme le tablier (' + C.TYPES[S.tablier.type].nom + ')']].concat(FAMS.hybride.types.filter((t) => C.TYPES[t] && t !== S.tablier.type).map((t) => [t, C.TYPES[t].nom + ' — ' + C.TYPES[t].titre])))).join('') : '')) + '</div>';
    if (pcStep === 'tab') { const ty = FAMS[famOf(S.tablier.type)].types.filter((k) => C.TYPES[k]); if (ty.length > 1) h += tiles('deck', ty, S.tablier.type, (k) => GAL_LAB[k] || C.TYPES[k].nom); }
    if (pcStep === 'pile') h += tiles('pile', Object.keys(C.PILES), S.piles.type, (k) => C.PILES[k].nom.replace(/^Piles? /i, ''));
    if (pcStep === 'culee') h += tiles('culee', Object.keys(C.CULEES), S.culees.type, (k) => C.CULEES[k].nom.replace(/^Culées? /i, ''));
    h += sec('gen', 'Général', '', tab(
      pSel('Type d’ouvrage', 'usage', [['route', 'Pont-route'], ['rail', 'Pont-rail']])
      + `<tr><td>Nombre de travées</td><td class="v"><div class="pcn"><button type="button" class="mini" data-cmd="delSpan"${n <= 1 ? ' disabled' : ''} title="Retirer la dernière travée">−</button><b>${n}</b><button type="button" class="mini" data-cmd="addSpan"${n >= 12 ? ' disabled' : ''} title="Ajouter une travée">+</button></div></td></tr>`
      + `<tr><td title="Saisie rapide : 30 + 35 + 30, 9×41,5 ou 30 3x35 30">Travées (m)</td><td class="v"><input type="text" class="txt" data-k="travees.all" data-txt="1" value="${esc(trvStr(S.travees))}" placeholder="ex. 30 + 3×35 + 30" aria-label="Travées, saisie rapide"></td></tr>`
      + `<tr class="btns"><td colspan="2"><button type="button" class="mini" data-cmd="trvAll">${trvOpen ? '▾' : '▸'} Détail par travée</button> <small class="mute">L = ${fr(S.travees.reduce((a, b) => a + b, 0), 2)} m</small></td></tr>`
      + (trvOpen ? S.travees.map((L, i) => pNum('Travée ' + (i + 1) + ' (' + M.supports[i].id + ' → ' + M.supports[i + 1].id + ')', 'travees.' + i, 'm')).join('') : '')
      + (n > 2 ? `<tr><td title="Tablier tronçonné : joints de chaussée intermédiaires sur des piles">Modules (joints intermédiaires)</td><td class="v"><input type="text" class="txt" data-k="tablier.modules" data-txt="1" value="${esc((S.tablier.modules || []).map((j) => 'P' + j).join(', '))}" placeholder="aucun — ex. P3, P6" aria-label="Piles de joint"></td></tr>`
        + `<tr class="btns"><td colspan="2"><span class="mute">Répartir en </span>${[1, 2, 3, 4].filter((k) => k <= n).map((k) => `<button type="button" class="mini" data-pcx="mod:${k}">${k} module${k > 1 ? 's' : ''}</button>`).join(' ')}${M.modules && M.modules.length > 1 ? ' <small>' + M.modules.map((m) => (m.b - m.a)).join(' + ') + ' travées</small>' : ''}</td></tr>`
 : '')
      + pNum('Biais', 'biais', 'gr')
      + (rail ? pNum('Nombre de voies', 'profil.nbVoiesFer', '') + pNum('Entraxe des voies', 'profil.entraxe', 'm')
        : pNum('Trottoir gauche', 'profil.trottoirG', 'm') + pNum('Chaussée (roulable)', 'profil.roulable', 'm') + pNum('Trottoir droit', 'profil.trottoirD', 'm'))
      + pRO('Largeur du tablier W', '<b>' + fr(M.W, 2) + ' m</b>')
      + (GS.tablier.deux ? '' : pChk('Deux tabliers jumelés', 'tablier.jumeaux') + (S.tablier.jumeaux ? pNum('Largeur du joint', 'tablier.joint', 'm', { val: S.tablier.joint }) : ''))
      + pNum('Hauteur du tablier', 'tablier.h', 'm', { val: S.tablier.h || '', ph: fr(M.pd.h, 2) + ' (auto)' })));
    if (M.T.famille === 'poutres' && M.sec.info && M.sec.info.btab) {   // tablier : toutes les cotes de la poutre, du hourdis et des prédalles (vide = modèle)
      const I = M.sec.info, pp = (l, k, d, u) => pNum(l, 'tablier.p.' + k, u == null ? 'm' : u, { val: S.tablier.p && S.tablier.p[k] > 0 ? S.tablier.p[k] : '', ph: fr(d, k === 'n' ? 0 : 3) });
      h += sec('tab', 'Tablier', I.n + ' poutres' + (S.tablier.jumeaux ? ' (2 × ' + I.n / 2 + ')' : '') + ' · h ' + fr(M.h, 2) + ' m', tab(
        `<tr class="btns"><td colspan="2"><button type="button" class="tgopen" data-cmd="tabGuide">Saisie guidée du tablier — schémas et cotes en direct</button></td></tr>`
        + G('Poutres') + pp('Nombre de poutres' + (S.tablier.jumeaux ? ' (par tablier)' : ''), 'n', S.tablier.jumeaux ? I.n / 2 : I.n, '') + pp('Entraxe des poutres', 'ent', I.ent) + pp('Débord de rive (axe poutre → bord)', 'rive', I.rive)
        + pNum('Hauteur de la poutre', 'tablier.hp', 'm', { val: S.tablier.hp || '', ph: fr(I.hb + 0.02, 2) })
        + G('Table') + pp('Largeur de la table', 'tab', I.btab) + pp('Épaisseur de la table (bord)', 'etab', I.etab) + pp('Goussets sous la table', 'gtab', I.gtab)
        + G('Âme et talon') + pp('Âme en travée', 'b0', I.b0) + pp('Âme sur appui', 'bA', I.bA) + pp('Longueur de transition de l’âme', 'TR', I.TR)
        + pp('Largeur du talon', 'bt', I.bt) + pp('Hauteur du talon', 'ht', I.ht) + pp('Gousset du talon en travée', 'gs', I.gs) + pp('Gousset du talon sur appui', 'gsA', I.gsA)
        + G('Abouts et entretoises') + pNum('Axe d’appui → bout de poutre (culée)', 'tablier.dab', 'm', { val: S.tablier.dab || '', ph: fr(0.6, 2) })
        + pp('Bout de poutre → entretoise', 'ea', I.ea) + pp('Épaisseur de l’entretoise d’about', 'ee', I.ee) + pp('Joint entre poutres sur pile', 'jt', I.jt)
        + G('Hourdis et prédalles') + pp('Épaisseur du hourdis', 'eh', I.eh) + pp('Épaisseur des prédalles', 'pre', I.pre) + pp('Largeur courante des prédalles', 'prA', I.prA) + pp('Appui des prédalles sur la table', 'prR', I.prR)
        + pNote('Cases vides : valeur du modèle PRO2334 (en grisé). Toute cote saisie remplace le modèle sur toutes les planches et la 3D.')));
    }
    if (M.T.famille === 'dalle' && M.sec.info && M.sec.info.Bn != null) {   // pont-dalle : nervure, encorbellements, appareils, abouts
      const I = M.sec.info, pp = (l, k, d, u) => pNum(l, 'tablier.p.' + k, u == null ? 'm' : u, { val: S.tablier.p && S.tablier.p[k] > 0 ? S.tablier.p[k] : '', ph: fr(d, k === 'nap' ? 0 : 3) });
      h += sec('tab', 'Tablier', M.T.nom + ' · h ' + fr(M.h, 2) + ' m', tab(
        G('Dalle') + pNum('Épaisseur de la dalle', 'tablier.h', 'm', { val: S.tablier.h || '', ph: fr(M.pd.h, 2) + ' (auto)' })
        + pp('Encorbellement (bord → nervure)', 'lc', I.lc) + pp('Épaisseur en bout d’encorbellement', 'et', I.et) + pp('Épaisseur à l’encastrement', 'er', I.er) + (I.dn != null ? pp('Fruit des flancs de la nervure (retrait au pied)', 'dn', I.dn) : '')
        + pRO('Largeur de la nervure', fr(I.Bn, 2) + ' m')
        + G('Appuis et abouts') + pp('Appareils par ligne d’appui', 'nap', I.nap, '') + pp('Entraxe des appareils', 'eap', I.eap) + pp('Débord de la dalle au-delà de l’axe d’appui', 'dbt', (S.tablier.p && S.tablier.p.dbt) || 0.5)
        + pNote('Cases vides : valeur du modèle (en grisé). Plan de coffrage du tablier sur le modèle KLE OA26.')));
    }
    // ── appuis : forme et toutes les cotes, valeurs du modèle en grisé (vocabulaire du module « Plans coffrage & ferraillage ») ──
    const selV = (label, path, val, opts) => `<tr><td>${label}</td><td class="v"><select data-k="${path}" data-sel="1" aria-label="${esc(label)}">${opts.map(([v_, t_]) => `<option value="${esc(v_)}"${String(v_) === String(val) ? ' selected' : ''}>${esc(t_)}</option>`).join('')}</select></td></tr>`;
    const chkV = (label, path, val) => `<tr><td>${label}</td><td class="v"><input type="checkbox" data-k="${path}" data-chk="1"${val ? ' checked' : ''} aria-label="${esc(label)}"></td></tr>`;
    const nv = (label, path, cur, auto, unit, d) => pNum(label, path, unit == null ? 'm' : unit, { val: cur > 0 ? cur : '', ph: auto == null || !isFinite(auto) ? 'auto' : fr(auto, d == null ? 2 : d) });
    const FND = [['superficielle', 'Semelle superficielle'], ['pieux', 'Pieux forés']];
    const fondRows = (base, fdim, f) => (f.mode === 'pieux'
      ? nv('Nombre de files de pieux', base + 'nr', fdim.nr, f.nr, '', 0) + nv('Pieux par file', base + 'm', fdim.m, f.m, '', 0) + nv('Entraxe des pieux', base + 's', fdim.s, f.s)
        + pNum('Diamètre des pieux', 'fond.diam', 'm') + pNum('Longueur des pieux', 'fond.long', 'm') + nv('Massif : longueur Lx', base + 'Lx', fdim.Lx, f.Lx) + nv('Massif : largeur Ly', base + 'Ly', fdim.Ly, f.Ly) + nv('Massif : épaisseur', base + 'e', fdim.e, f.e)
      : nv('Semelle : longueur B (sens du pont)', base + 'B', fdim.B, f.B) + nv('Semelle : largeur L', base + 'L', fdim.L, f.L) + nv('Semelle : épaisseur', base + 'e', fdim.e, f.e));
    // piles : une forme et des cotes communes à toutes les piles, hauteur propre à chaque pile
    const piles = M.supports.filter((x) => x.kind === 'pile');
    if (piles.length) {
      const g0 = piles[0].geo, fu = g0.fut || {}, ch = g0.ch || {}, dm = S.piles.dim || {}, fd = S.piles.fdim || {}, ty = S.piles.type, P_ = 'piles.dim.';
      let t = '';   // la forme se choisit sur les vignettes de l'étape
      if (ty === 'colonnes') {
        t += selV('Section des fûts', 'piles.col', S.piles.col, [['circ', 'Circulaire'], ['carre', 'Carrée'], ['rect', 'Rectangulaire'], ['octo', 'Octogonale'], ['ellip', 'Elliptique']]) + chkV('Fûts groupés par paires', 'piles.paires', S.piles.paires)
          + G('Fûts') + nv(S.piles.col === 'circ' ? 'Diamètre des fûts' : 'Épaisseur des fûts (sens du pont)', P_ + 'D', dm.D, fu.D) + (['rect', 'ellip'].includes(S.piles.col) ? nv('Largeur des fûts (transversale)', P_ + 'bc', dm.bc, fu.b) : '')
          + nv('Nombre de fûts', P_ + 'n', dm.n, fu.n, '', 0) + (S.piles.paires ? nv('Entraxe des fûts d’une paire', P_ + 'sp', dm.sp, fu.s) + nv('Entraxe des paires', P_ + 'cp', dm.cp, fu.pos && fu.pos.length > 2 ? fu.pos[2] - fu.pos[0] : null) : '')
          + nv('Rainures des fûts : pas', P_ + 'rain', dm.rain, g0.rain || null);
      } else if (ty === 'voile') {
        t += selV('Profil de l’épaisseur', 'piles.grp', S.piles.grp, [[1, '1 — constante'], [2, '2 — plus épaisse en tête'], [3, '3 — plus épaisse en pied']])
          + selV('Contour de face', 'piles.face', S.piles.face, [['A', 'A — faces verticales'], ['B', 'B — fruit négatif'], ['C', 'C — fruit positif']])
          + selV('Section courante', 'piles.sect', S.piles.sect, [['plane', 'Plane'], ['arete', 'À arête'], ['creuse', 'Creuse']]) + selV('Extrémités', 'piles.bout', S.piles.bout, [['droit', 'Droites'], ['arrondi', 'Arrondies'], ['pointu', 'Pointues']])
          + G('Voile') + nv('Nombre de lames', P_ + 'nl', dm.nl, fu.n, '', 0) + nv('Épaisseur en pied', P_ + 'e', dm.e, fu.e) + (S.piles.grp !== 1 ? nv('Épaisseur en tête', P_ + 'e1', dm.e1, fu.e1) : '')
          + nv('Longueur du voile', P_ + 'Lv', dm.Lv, fu.L) + (S.piles.face !== 'A' ? nv('Fruit des faces', P_ + 'fruit', dm.fruit, fu.fruit * 100, '%', 1) : '');
      } else if (ty === 'marteau') {
        t += G('Fût') + nv('Épaisseur du fût', P_ + 'a', dm.a, fu.a) + nv('Largeur du fût en tête', P_ + 'bf', dm.bf, fu.b) + nv('Fruit des faces', P_ + 'fruit', dm.fruit, (fu.fruit || 0) * 100, '%', 1)
          + nv('Hauteur du chevêtre en bout de console', P_ + 'h2', dm.h2, ch.h2);
      } else {
        t += selV('Forme', 'piles.vform', S.piles.vform, [['V', 'En V'], ['Y', 'En Y']]) + G('Voile') + nv('Épaisseur', P_ + 'e', dm.e, fu.e) + nv('Largeur en tête', P_ + 'Lv', dm.Lv, fu.Lt) + nv('Largeur d’un bras', P_ + 'bf', dm.bf, fu.bw) + nv('Largeur en pied', P_ + 'a', dm.a, fu.Lb);
      }
      t += G(ty === 'vy' ? 'Tête' : 'Chevêtre') + nv('Longueur', P_ + 'Lch', dm.Lch, ch.L) + nv('Largeur (sens du pont)', P_ + 'bch', dm.bch, ch.b) + nv('Hauteur', P_ + 'hch', dm.hch, ch.h)
        + (ty === 'colonnes' ? nv('Redans en sous-face : hauteur', P_ + 'rh', dm.rh, g0.redan ? g0.redan.h : null) + nv('Redans : retrait', P_ + 'rl', dm.rl, g0.redan ? g0.redan.l : null) : '');
      t += G('Fondation des piles') + selV('Type', 'fond.piles', S.fond.piles, FND) + fondRows('piles.fdim.', fd, piles[0].fo);
      h += sec('pile', 'Piles', piles.length + ' pile' + (piles.length > 1 ? 's' : ''), tab(t) + '<ul class="pcl">' + piles.map((x) => {
        const o = pcOpen.has(x.id);
        return `<li class="${selId === x.id ? 'sel' : ''}"><div class="pcr" data-pcs="${x.id}"><span class="tw ${o ? 'o' : 'c'}"></span><b>${x.id}</b><span>H ${fr(x.H, 2)} m · ${x.fo.mode === 'pieux' ? x.fo.n + ' pieux Ø' + fr(x.fo.D, 2) : 'semelle ' + fr(x.fo.B, 2) + ' × ' + fr(x.fo.L, 2)}</span></div>`
          + (o ? `<div class="pcd">${sketchHTML(x)}</div>` : '') + '</li>';
      }).join('') + '</ul>');
    }
    // culées : chaque culée a sa forme et ses cotes (C0 et dernière culée), comme sur les plans
    const cul = M.supports.filter((x) => x.kind === 'culee');
    if (cul.length) {
      let t = (rail ? '' : chkV('Dalles de transition', 'culees.dalleTransition', S.culees.dalleTransition));
      h += sec('culee', 'Culées', cul.length + ' culées', tab(t) + '<ul class="pcl">' + cul.map((x) => {
        const o = pcOpen.has(x.id), k = x.j === 0 ? 0 : 1, par = (S.culees.par || [])[k] || {}, pd = Object.assign({}, S.culees.dim, par.dim || {}), pf = Object.assign({}, S.culees.fdim, par.fdim || {});
        const g = x.geo, so = g.sommier || {}, co = g.colonnes, rt = g.retours || {}, B_ = 'culees.par.' + k + '.', D_ = B_ + 'dim.', ent = S.culees.type === 'enterree';
        let r = selV('Fondation', B_ + 'fond', x.fo.mode, FND);
        if (ent) r += selV('Section des colonnes', B_ + 'section', par.section || S.culees.section || 'circ', [['circ', 'Circulaires'], ['carre', 'Carrées'], ['rect', 'Rectangulaires']])
          + selV('Murs en retour', B_ + 'retours', par.retours || S.culees.retours || 'AR', [['suspendus', 'Suspendus'], ['AR', 'Petits murs arrière (AR)'], ['AV', 'Murettes latérales (AV)'], ['aucun', 'Aucun']]);
        else r += selV('Murs en retour', B_ + 'retours', par.retours || S.culees.retours || 'U', [['U', 'En U sur semelle'], ['suspendus', 'Suspendus']]);
        r += G(ent ? 'Sommier et garde-grève' : 'Mur de front, sommier et garde-grève');
        if (ent) r += nv('Largeur du sommier', D_ + 'bs', pd.bs, so.b) + nv('Hauteur du sommier', D_ + 'hs', pd.hs, so.h);
        else r += nv('Épaisseur du mur de front', D_ + 'ef', pd.ef, g.mur ? g.mur.e : null) + nv('Axe des appareils → parement avant', D_ + 'a1', pd.a1, so.a1) + nv('Hauteur du sommier', D_ + 'hs', pd.hs, so.h) + nv('Patin avant de la semelle', D_ + 'pat', pd.pat, g.pat || null);
        r += nv('Épaisseur du garde-grève', D_ + 'egg', pd.egg, g.egg) + nv('Nez du garde-grève', D_ + 'nez', pd.nez, g.nez || null) + (ent ? nv('Talon derrière le garde-grève (appui DT)', D_ + 'tal', pd.tal, g.tal || null) : '');
        if (ent && co) r += G('Colonnes') + nv(co.section === 'circ' ? 'Diamètre' : 'Épaisseur (sens du pont)', D_ + 'D', pd.D, co.D) + (co.section === 'rect' ? nv('Largeur (transversale)', D_ + 'bc', pd.bc, co.b) : '') + nv('Nombre', D_ + 'n', pd.n, co.n, '', 0)
          + chkV('Nervure sur semelle', B_ + 'nervure', par.nervure != null ? par.nervure : S.culees.nervure !== false);
        if (rt.mode && rt.mode !== 'aucun') r += G('Murs en retour') + nv('Longueur', D_ + 'Lmr', pd.Lmr, rt.L) + nv('Épaisseur', D_ + 'em', pd.em, rt.e) + (rt.mode === 'suspendus' ? nv('Hauteur en about', D_ + 'h2r', pd.h2r, rt.h2) : '');
        if (g.dt) r += G('Dalle de transition') + nv('Longueur', D_ + 'Ldt', pd.Ldt, g.dt.L);
        r += G('Fondation') + nv('Gros béton sous fondation', D_ + 'gb', pd.gb, g.gros || null) + fondRows(B_ + 'fdim.', pf, x.fo);
        return `<li class="${selId === x.id ? 'sel' : ''}"><div class="pcr" data-pcs="${x.id}"><span class="tw ${o ? 'o' : 'c'}"></span><b>${x.id}</b><span>H ${fr(x.H, 2)} m · ${x.fo.mode === 'pieux' ? x.fo.n + ' pieux Ø' + fr(x.fo.D, 2) : 'semelle ' + fr(x.fo.B, 2) + ' × ' + fr(x.fo.L, 2)}</span></div>`
          + (o ? `<div class="pcd">${tab(nv('Hauteur H', 'culees.hauteurs.' + k, S.culees.hauteurs && S.culees.hauteurs[k], x.H) + r)}</div>` : '') + '</li>';
      }).join('') + '</ul>');
    }
    const sc = el.scrollTop; el.innerHTML = h; el.scrollTop = sc;
    /* cotes en accordéon : un seul groupe ouvert à la fois dans l'étape (Fût, Chevêtre, Fondation…), pour tenir sans défiler */
    el.querySelectorAll('.pcsx > table.pg').forEach((tb) => {
      const rows = [...tb.rows], heads = rows.filter((r) => r.classList.contains('grp'));
      if (heads.length < 2) return;
      const open = Math.min(pcGrp[pcStep] || 0, heads.length - 1);
      let g = -1;
      rows.forEach((r) => {
        if (r.classList.contains('grp')) { g++; r.classList.add('acc'); r.classList.toggle('open', g === open); r.dataset.g = g; return; }
        if (g >= 0 && g !== open) r.style.display = 'none';
      });
    });
  }

  /* conserve la saisie en cours (focus, texte brut, curseur) pendant un rendu */
  let rendering = false;
  function keepFocus(fn) {
    const a = document.activeElement, k = a && a.dataset ? a.dataset.k : null;
    const isTxt = a && (a.type === 'text' || a.tagName === 'TEXTAREA');
    const raw = k ? a.value : null, pos = k && isTxt ? a.selectionStart : null, zone = k && a.closest ? a.closest('#ribbon,#props,#res,#edIn,#pc') : null;
    const scr = zone ? zone.scrollTop : 0;
    rendering = true;
    try { fn(); } finally { rendering = false; }
    if (!k || !zone) return;
    const z = document.getElementById(zone.id), el = z && z.querySelector(`[data-k="${k}"]`);
    if (!el) return;
    z.scrollTop = scr;
    el.focus({ preventScroll: true });
    if (el.type === 'text' || el.tagName === 'TEXTAREA') { el.value = raw; try { el.setSelectionRange(pos, pos); } catch (e) { /* champ non textuel */ } }
  }


  /* ───────── Tableaux de résultats ───────── */
  const kN = (v) => f0(v);

  function tPredim() {
    const T = M.T, s = M.sec, i = s.info, u = S.usage, st = M.st;
    const rows = [
      ['Type', T.nom + ' — ' + T.titre],
      ['Domaine d’emploi', T.dom[u].join(' – ') + ' m — ' + (st.k === 'ok' ? 'portées adaptées' : st.k === 'lim' ? 'en limite' : 'hors domaine')],
      ['Travées', S.travees.length + ' × (' + S.travees.map((v) => fr(v, 2)).join(' ; ') + ') m — ' + (M.cont ? 'continues' : 'indépendantes' + (T.famille === 'poutres' && S.travees.length > 1 && S.tablier.dalleContinuite ? ', hourdis continu' : ''))],
      ['Largeur W', fr(M.W, 2) + ' m'],
      ['Hauteur h', fr(M.h, 2) + ' m ' + (M.hAuto ? '(prédimensionnée)' : '(imposée ; prédim. ' + fr(M.pd.h, 2) + ' m)') + '<br><small>' + esc(M.pd.regle) + ' — ' + esc(T.ref) + '</small>'],
    ];
    if (T.famille === 'dalle') rows.push(['Coupe', i.lc > 0 ? 'Nervure ' + fr(i.Bn, 2) + ' m, encorbellements ' + fr(i.lc, 2) + ' m (ép. ' + fr(i.er, 2) + ' → ' + fr(i.et, 2) + ' m)' : 'Dalle rectangulaire']);
    if (T.famille === 'poutres') rows.push(['Coupe', s.nbPoutres + ' poutres, entraxe ' + fr(s.entraxe, 2) + ' m, âme ' + fr(i.b0, 2) + ' m, talon ' + fr(i.bt, 2) + ' m ; hourdis ' + fr(i.eh, 2) + ' m']);
    if (T.famille === 'prp') rows.push(['Coupe', i.nbProfils + ' × ' + i.profil + ' espacés de ' + fr(i.espacement, 2) + ' m ; enrobage supérieur ' + fr(M.h - parseInt(i.profil.slice(4), 10) / 1000, 2) + ' m']);
    if (T.famille === 'mixte') rows.push(['Coupe', '2 poutres de ' + fr(i.hp, 2) + ' m à ' + fr(i.a, 2) + ' m d’entraxe ; hourdis ' + fr(i.hs, 2) + ' m (rives ' + fr(i.te, 2) + ' m) ; charpente ≈ ' + i.kgm2 + ' kg/m²']);
    rows.push(['Section de béton', fr(s.Abet + s.Aprefa, 3) + ' m²/ml — épaisseur équivalente ' + fr(M.kpi.epEq, 2) + ' m']);
    let h = '<h4>Tablier</h4><div class="tw"><table class="t"><tbody>' + rows.map((r) => `<tr><td class="l" style="width:150px;color:var(--mute)">${r[0]}</td><td class="l">${r[1]}</td></tr>`).join('') + '</tbody></table></div>';
    const g = [['Poids propre de la structure', M.gStruct]];
    if (M.gEnt > 0) g.push(['Entretoises d’about (réparties)', M.gEnt]);
    M.sup.rows.forEach((r) => g.push([r[0], r[1]]));
    h += '<h4>Charges permanentes <small>par mètre de tablier</small></h4><div class="tw"><table class="t"><thead><tr><th>Désignation</th><th>kN/m</th></tr></thead><tbody>'
      + g.map((r) => `<tr><td class="l">${esc(r[0])}</td><td>${fx(r[1], 1)}</td></tr>`).join('') + `<tr class="tot"><td>Total g</td><td>${fx(M.g, 1)}</td></tr></tbody></table></div>`;
    return h;
  }

  function trafLabel() {
    if (S.usage === 'rail') {
      const l = M.lines[0].det;
      return (S.reglement === 'EC' ? 'EN 1991-2 : LM71' : 'UIC 71 (Livret 2.01)') + ' × α = ' + fr(S.alpha, 2) + ' et SW/2, ' + l.voies + ' voie(s) chargée(s), coefficient dynamique Φ₂ = ' + fr(l.Phi, 2) + ' (LΦ = ' + fr(M.LPhi, 1) + ' m).';
    }
    if (S.reglement === 'EC') return 'EN 1991-2 : LM1 (TS + UDL), classe ' + S.classe + ' de l’annexe nationale française, ' + M.lines[0].det.voies + ' voie(s) de 3 m ; trottoirs 3 kN/m².';
    return 'Fascicule 61 titre II : A(l) et Bc (δ), pont de ' + S.classe + (S.classe === 1 ? 're' : 'e') + ' classe, ' + M.lines[0].det.voies + ' voie(s) ; trottoirs 1,5 kN/m².';
  }

  function tDdc() {
    let h = `<p class="hint">${esc(trafLabel())}<br>Combinaisons : ${esc(M.cb.lab)}.</p>`;
    h += '<h4>Réactions par ligne d’appui <small>kN, toutes voies confondues</small></h4><div class="tw"><table class="t"><thead><tr><th>Appui</th><th class="tx">Ligne</th><th>Portées</th><th>G</th><th>Q</th><th class="tx">Modèle</th><th>ELS</th><th>ELU</th></tr></thead><tbody>';
    M.lines.forEach((l) => {
      const id = M.supports[l.j].id, side = l.side === 'C' ? 'unique' : l.side === 'G' ? 'côté gauche' : 'côté droit';
      h += `<tr class="pick" data-pick="${id}"><td>${id}</td><td class="mute">${side}</td><td class="mute">${[l.Lg, l.Ld].filter((v) => v > 0).map((v) => fr(v, 2)).join(' + ')} m</td><td>${kN(l.G)}</td><td>${kN(l.Q)}</td><td class="mute">${esc(l.det.mod)}</td><td>${kN(l.els)}</td><td>${kN(l.elu)}</td></tr>`;
    });
    h += '</tbody></table></div>';
    h += '<h4>Efforts en tête de fondation <small>kN</small></h4><div class="tw"><table class="t"><thead><tr><th>Appui</th><th>G tablier</th><th>Q</th><th>ELS</th><th>ELU</th><th>Poids de l’appui</th><th>N (ELS car.)</th></tr></thead><tbody>';
    M.supports.forEach((s) => { h += `<tr class="pick" data-pick="${s.id}"><td>${s.id}</td><td>${kN(s.G)}</td><td>${kN(s.Q)}</td><td>${kN(s.els)}</td><td>${kN(s.elu)}</td><td>${kN(s.Gapp)}</td><td><b>${kN(s.N)}</b></td></tr>`; });
    h += '</tbody></table></div>';
    h += '<ul class="notes">' + M.notes.map((n) => `<li>${esc(n)}</li>`).join('') + '</ul>';
    return h;
  }
  function tMetre() {
    const dv = S.devise || 'MAD';
    let h = '<div class="tw"><table class="t"><thead><tr><th>Code</th><th class="l">Désignation</th><th>U</th><th>Quantité</th><th>P.U. ' + esc(dv) + '</th><th>Montant ' + esc(dv) + '</th></tr></thead><tbody>';
    M.lots.forEach((L) => {
      h += `<tr class="lot"><td colspan="6">${esc(L.lot)}</td></tr>`;
      M.metres.filter((m) => m.lot === L.lot).forEach((m) => {
        const pct = m.u === '%';
        h += `<tr><td class="mute">${m.code}</td><td class="l">${esc(m.des)}</td><td class="mute">${m.u}</td><td>${pct ? fx(m.q, 1) : fx(m.q, m.u === 'kg' ? 0 : 1)}</td><td>${pct ? '' : f0(m.pu)}</td><td>${f0(m.mt)}</td></tr>`;
      });
      h += `<tr class="tot"><td></td><td class="l">Sous-total ${esc(L.lot.replace(/^\d+\.\s*/, ''))}</td><td></td><td></td><td></td><td>${f0(L.mt)}</td></tr>`;
    });
    h += `<tr class="grand"><td></td><td class="l">Total HT</td><td></td><td></td><td></td><td>${f0(M.total)}</td></tr></tbody></table></div>`;
    const k = M.kpi;
    h += `<p class="hint">Ratios : <b>${fr(k.beton / k.surf, 2)} m³</b> de béton et <b>${f0(k.acier / k.surf)} kg</b> d’aciers HA par m² de tablier ; tablier seul : épaisseur équivalente <b>${fr(k.epEq, 2)} m</b>. Coût <b>${f0(k.parM2)} ${esc(dv)}/m²</b> HT. Prix modifiables dans l’arborescence (Prix unitaires).</p>`;
    return h;
  }

  /* ───────── Métré & estimation : bordereau des prix — détail estimatif (présentation KLE), prix unitaires modifiables ───────── */
  const fq = (v, u) => (u === 'F' || u === 'U' ? f0(v) : u === 'Kg' ? f0(v) : fx(v, 2));
  function metreHTML() {
    const B = C.bpde(M), dv = B.devise, ouv = esc((S.projet.ouvrage || S.projet.nom || 'Ouvrage') + ' — ' + M.T.nom + ' ' + M.S.travees.map((x) => fr(x, 2)).join(' + ') + ' m');
    let h = `<div class="bpde"><div class="bph"><div><b>BORDEREAU DES PRIX — DÉTAIL ESTIMATIF</b><small>${ouv}</small></div>`
      + `<div class="bpb"><button type="button" class="mini" data-cmd="bpdeXls">Excel : détail des calculs + BPDE</button><button type="button" class="mini" data-cmd="bpdeReset">Prix du modèle</button></div></div>`
      + `<table class="t bp"><thead><tr><th>N° PRIX</th><th class="l">DÉSIGNATION</th><th>UNITÉ</th><th>QTÉ</th><th>PU HT (${esc(dv)})</th><th>MONTANT (${esc(dv)})</th><th>%</th></tr></thead><tbody>`;
    B.rub.forEach((r) => {
      h += `<tr class="lot"><td>${r.n}</td><td class="l">${esc(r.t)}</td><td></td><td></td><td></td><td>${f0(r.mt)}</td><td>${fx(100 * r.pct, 1)}</td></tr>`;
      r.lignes.forEach((l) => {
        const own = S.bpde && S.bpde[l.n] > 0;
        h += `<tr><td class="mute">${l.n}</td><td class="l">${esc(l.des)}</td><td class="mute">${esc(l.u)}</td><td>${fq(l.q, l.u)}</td>`
          + `<td class="pu"><input type="text" inputmode="decimal" data-k="bpde.${l.n}" value="${own ? esc(show(S.bpde[l.n])) : ''}" placeholder="${esc(f0(l.def))}" aria-label="Prix unitaire ${l.n}"${own ? ' class="own"' : ''}></td><td>${f0(l.mt)}</td><td></td></tr>`;
      });
    });
    h += `<tr class="grand"><td></td><td class="l">TOTAL HT</td><td></td><td></td><td></td><td>${f0(B.ht)}</td><td>100</td></tr>`
      + `<tr class="tot"><td></td><td class="l">TVA 20 %</td><td></td><td></td><td></td><td>${f0(B.tva)}</td><td></td></tr>`
      + `<tr class="grand"><td></td><td class="l">TOTAL TTC ARRONDI</td><td></td><td></td><td></td><td>${f0(B.ttc)}</td><td></td></tr></tbody></table>`
      + `<div class="bpk"><div><span>Coût du m² de tablier</span><b>${f0(B.parM2)} ${esc(dv)} HT/m²</b></div><div><span>Surface du tablier</span><b>${fx(B.surf, 0)} m²</b><small>${fr(M.W, 2)} m × ${fr(M.Ldeck, 2)} m</small></div><div><span>Total TTC</span><b>${f0(B.ttc)} ${esc(dv)}</b></div></div>`
      + '<p class="hint">Quantités calculées sur l’ouvrage configuré (elles suivent le panneau de contrôle). Prix unitaires du modèle KLE (BPDE PK145, déc. 2025) en grisé : saisissez un prix pour le remplacer, videz la case pour revenir au modèle.</p></div>';
    try { h += ratiosHTML(); } catch (e) { console.error(e); }
    return h;
  }
  function metreParams() {
    const i = M.sec.info || {}, T = M.T, u = S.usage === 'rail' ? 'rail' : 'route', P = [];
    P.push(['Type de tablier', T.nom + (T.titre ? ' — ' + T.titre : '')], ['Travées', M.S.travees.map((x) => fr(x, 2)).join(' + '), 'm'], ['Nombre de travées', M.S.travees.length]);
    P.push(['Largeur du tablier', M.W, 'm'], ['Longueur du tablier entre abouts', M.Ldeck, 'm'], ['Largeur roulable', M.S.profil.roulable, 'm']);
    if (T.famille === 'poutres') P.push(['Nombre de poutres par travée', M.sec.nbPoutres], ['Entraxe des poutres', M.sec.entraxe, 'm'], ['Section des poutres préfabriquées (toutes)', M.sec.Aprefa, 'm²'], ['Périmètre coffré des poutres (tous moules)', M.sec.coffPrefa, 'm²/m']);
    P.push(['Section de béton coulé en place (hourdis / dalle)', M.sec.Abet, 'm²'], ['Développé coffré du tablier', M.sec.coff, 'm²/m']);
    if (T.ratio) P.push(['Ratio d’aciers passifs (poutres / dalle)', T.ratio[u], 'kg/m³']);
    if (T.ratioH) P.push(['Ratio d’aciers passifs (hourdis)', T.ratioH[u], 'kg/m³']);
    if (T.prec && T.prec[u] > 0) P.push(['Ratio de précontrainte', T.prec[u], 'kg/m³']);
    P.push(['Béton des appuis', S.hyp.betonApp || 'C30/37'], ['Béton du tablier', S.hyp.betonTab || 'C35/45']);
    if (M.supports.some((x) => x.fo.mode === 'pieux')) P.push(['Diamètre des pieux', S.fond.diam, 'm'], ['Longueur des pieux', S.fond.long, 'm']);
    M.supports.forEach((x) => P.push(['Appui ' + x.id + ' — hauteur', x.H, 'm']));
    return P;
  }
  function bpdeXls() {
    const B = C.bpde(M), ouv = (S.projet.ouvrage || S.projet.nom || 'Ouvrage') + ' — ' + M.T.nom + ' ' + M.S.travees.map((x) => fr(x, 2)).join(' + ') + ' m';
    download('Metre-BPDE-' + slug() + '.xlsx', C.metreXLSX(M, B, { ouvrage: ouv, date: today(), params: metreParams() }), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }


  /* ───────── Fenêtre principale : onglets (vues graphiques et tableaux), rendu, sélection, navigation ───────── */
  const cv = $('#cv');
  /* ───────── Mise en page des planches (module commun composer/mep.js) ───────── */
  const miseKey = (v) => (/^plan\d*$/.test(v) ? 'plan' + (+(v.slice(4) || 1)) : v);
  function miseOf(v) { return (S.mise && S.mise[miseKey(v)]) || null; }
  let lastVB = null;
  const MEP = C.mepAttach({ cont: cv, root: () => $('#svgHost > svg'), isSheet: () => view.startsWith('plan') || view.startsWith('cof:'), key: () => miseKey(view), getS: () => S, redraw: () => recompute() });
  const mepBar = () => MEP.bar();
  const VIEWS = [['plan', 'Plan d’ensemble'], ['3d', 'Vue 3D']];
  const TABLES = { justif: 'Justification', hyp: 'Hypothèses', predim: 'Prédimensionnement', ddc: 'Descente de charges', efforts: 'Efforts longitudinaux', appuis: 'Appuis & fondations', metre: 'Métrés & coût', msg: 'Messages' };
  let vbBase = null, vb = null, scene = null, model3 = null;
  const hide3 = {};   // phases de construction masquées en 3D
  let pan3 = false;   // outil « déplacer » de la vue 3D
  const cam3 = { yaw: -0.62, pitch: 0.42, zoom: 1, panX: 0, panY: 0 };
  const isTable = () => view.startsWith('t:');
  const tagOf = (id) => (id === 'section' || id === 'gperm' ? 'tablier' : id);

  function renderTabs() {
    const nW = M ? M.warn.length : 0;
    const nP = M && C.sheetCount ? C.sheetCount(M, { format: S.format }) : 1;
    const V2 = [].concat(nP > 1 ? Array.from({ length: nP }, (_, i) => [i ? 'plan' + (i + 1) : 'plan', 'Plan d’ensemble — planche ' + (i + 1)]) : [['plan', 'Plan d’ensemble']], M && C.coffrageList ? C.coffrageList(M) : [], [['metre', 'Métré & estimation']], VIEWS.slice(1));
    NAV = V2;
    const gOf = (v, l) => (/^plan/.test(v) || v === 'cof:piquetage' ? 'ens' : v === 'metre' ? 'met' : v === '3d' ? '3d' : /^Ferraillage/i.test(l) ? 'fer' : /^Coffrage/i.test(l) ? 'cof' : 'equ');
    const GN = [['ens', 'Ensemble'], ['cof', 'Coffrage'], ['fer', 'Ferraillage'], ['equ', 'Équipements'], ['met', 'Métré'], ['3d', '3D']];
    const cur = V2.find((x) => x[0] === view), gc = cur ? gOf(cur[0], cur[1]) : (isTable() ? null : 'ens'), iC = V2.findIndex((x) => x[0] === view);
    const short = (l, g) => (g === 'ens' ? (/piquetage/i.test(l) ? 'Piquetage' : '') || l.replace(/^Plan d’ensemble(?: — planche )?/, 'Planche ') .replace(/^Planche $/, 'Planche 1') : l.replace(/^(Coffrage|Ferraillage)\s+/i, '').replace(/^./, (c) => c.toUpperCase()));
    let h = `<span class="nvb"><button class="nva" data-cmd="navStep" data-arg="-1" title="Planche précédente (Page préc.)" aria-label="Planche précédente"${iC <= 0 ? ' disabled' : ''}>‹</button><button class="nvc" data-cmd="navAll" title="Toutes les planches (Ctrl+K)">${iC >= 0 ? iC + 1 : '–'} / ${V2.length} ▾<span class="nvt">${cur ? esc(cur[1]) : ''}</span></button><button class="nva" data-cmd="navStep" data-arg="1" title="Planche suivante (Page suiv.)" aria-label="Planche suivante"${iC < 0 || iC >= V2.length - 1 ? ' disabled' : ''}>›</button></span>`;
    h += '<span class="nvg">' + GN.map(([g, l]) => { const its = V2.filter((x) => gOf(x[0], x[1]) === g); if (!its.length) return ''; return `<button class="gtab${g === gc ? ' on' : ''}${its.some((x) => UPD.has(x[0])) ? ' upd' : ''}" data-cmd="view" data-arg="${g === gc && cur ? cur[0] : its[0][0]}" title="${its.some((x) => UPD.has(x[0])) ? 'Pièces mises à jour depuis votre dernière modification' : ''}">${l}${its.length > 1 ? `<i>${its.length}</i>` : ''}</button>`; }).join('') + '</span>';
    h += V2.filter((x) => gOf(x[0], x[1]) === gc && V2.filter((y) => gOf(y[0], y[1]) === gc).length > 1).map(([v, l]) => `<button class="dtab${view === v ? ' on' : ''}${UPD.has(v) ? ' upd' : ''}" data-cmd="view" data-arg="${v}" title="${esc(l)}${UPD.has(v) ? ' — mise à jour' : ''}">${esc(short(l, gc))}</button>`).join('');
    h += openT.map((k) => `<span class="dtab tt${view === 't:' + k ? ' on' : ''}" data-cmd="tab" data-arg="${k}" role="button" tabindex="0">${ico(k)}${TABLES[k]}${k === 'msg' && nW ? `<span class="bd">${nW}</span>` : ''}<button class="dx" data-cmd="closeT" data-arg="${k}" title="Fermer" aria-label="Fermer ${TABLES[k]}">×</button></span>`).join('');
    $('#dtabsList').innerHTML = h;
    renderVtools();
  }

  let NAV = [];
  function navStep(d) { const i = NAV.findIndex((x) => x[0] === view), j = i < 0 ? 0 : Math.min(NAV.length - 1, Math.max(0, i + d)); if (NAV[j] && NAV[j][0] !== view) setView(NAV[j][0]); }
  function navAll() {   // sommaire des planches, par groupe — recherche au clavier
    let d = document.getElementById('navDlg'); if (d) { d.remove(); return; }
    d = document.createElement('div'); d.id = 'navDlg'; d.className = 'navdlg';
    const gOf = (v, l) => (/^plan/.test(v) || v === 'cof:piquetage' ? 'Plans d’ensemble' : v === 'metre' ? 'Métré & estimation' : v === '3d' ? 'Vue 3D' : /^Ferraillage/i.test(l) ? 'Plans de ferraillage' : /^Coffrage/i.test(l) ? 'Plans de coffrage' : 'Équipements & détails');
    const G = {}; NAV.forEach((x, i) => { (G[gOf(x[0], x[1])] = G[gOf(x[0], x[1])] || []).push([x[0], x[1], i]); });
    d.innerHTML = `<div class="navbox" role="dialog" aria-label="Planches"><div class="navh"><input type="search" placeholder="Rechercher une planche…  (↑ ↓ Entrée)" aria-label="Rechercher une planche"><button type="button" class="navx" aria-label="Fermer">×</button></div><div class="navl">${Object.keys(G).map((g) => `<section><h5>${g}</h5>${G[g].map(([v, l, i]) => `<button data-v="${v}" class="${v === view ? 'on' : ''}${UPD.has(v) ? ' upd' : ''}"><b>${i + 1}</b>${esc(l)}</button>`).join('')}</section>`).join('')}</div></div>`;
    document.body.appendChild(d);
    const inp = d.querySelector('input'), bts = () => [...d.querySelectorAll('.navl button')].filter((b) => !b.hidden);
    const go = (b) => { d.remove(); if (b) setView(b.dataset.v); };
    inp.addEventListener('input', () => { const q = inp.value.trim().toLowerCase(); d.querySelectorAll('.navl button').forEach((b) => { b.hidden = q && !b.textContent.toLowerCase().includes(q); }); d.querySelectorAll('.navl section').forEach((s) => { s.hidden = !s.querySelector('button:not([hidden])'); }); const L = bts(); L.forEach((b, k) => b.classList.toggle('hl', k === 0)); });
    d.addEventListener('keydown', (ev) => { const L = bts(), k = L.findIndex((b) => b.classList.contains('hl'));
      if (ev.key === 'Escape') { ev.stopPropagation(); go(null); } else if (ev.key === 'Enter') { ev.preventDefault(); go(L[k >= 0 ? k : 0]); }
      else if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); const j = Math.max(0, Math.min(L.length - 1, (k < 0 ? L.findIndex((b) => b.classList.contains('on')) : k) + (ev.key === 'ArrowDown' ? 1 : -1))); L.forEach((b, q) => b.classList.toggle('hl', q === j)); if (L[j]) L[j].scrollIntoView({ block: 'nearest' }); } });
    d.addEventListener('click', (ev) => { const b = ev.target.closest('.navl button'); if (b) go(b); else if (ev.target === d || ev.target.closest('.navx')) go(null); });
    inp.focus();
  }
  /* ───────── Annotations libres sur les planches : texte, flèche, repère, cote libre — noir ou rouge (jamais de jaune),
     hauteurs NF EN ISO 3098 (2,5 · 3,5 · 5 · 7 mm), coordonnées en mm de la planche ; reprises à l'écran, en SVG, PDF et DXF ───────── */
  const ANN = { on: false, tool: 'text', c: '#000000', h: 3.5, drag: null };
  const annList = (key) => ((S.annot || {})[key] || []);
  function withAnn(svg, key) {
    const L = annList(key); if (!L.length) return svg;
    const n = (v) => (+v).toFixed(2), out = L.map((a, i) => {
      const c = a.c === '#d00000' ? '#d00000' : '#000000', fs = n((a.h || 3.5) / 0.716), id = ` data-ann="${i}"`;
      if (a.t === 'text') return `<text x="${n(a.x)}" y="${n(a.y)}" font-size="${fs}" fill="${c}" text-anchor="start"${id}>${esc(a.s || '')}</text>`;
      const ang = Math.atan2(a.y2 - a.y, a.x2 - a.x), k = 2.6, hd = (x, y, t) => `M${n(x)} ${n(y)}L${n(x - k * Math.cos(t) + k * 0.35 * Math.sin(t))} ${n(y - k * Math.sin(t) - k * 0.35 * Math.cos(t))}L${n(x - k * Math.cos(t) - k * 0.35 * Math.sin(t))} ${n(y - k * Math.sin(t) + k * 0.35 * Math.cos(t))}Z`;
      if (a.t === 'arrow') return `<g${id}><line x1="${n(a.x)}" y1="${n(a.y)}" x2="${n(a.x2)}" y2="${n(a.y2)}" stroke="${c}" stroke-width="0.35"/><path d="${hd(a.x2, a.y2, ang)}" fill="${c}" stroke="${c}" stroke-width="0.2"/>${a.s ? `<text x="${n(a.x + (a.x <= a.x2 ? -1 : 1))}" y="${n(a.y + 1)}" font-size="${fs}" fill="${c}" text-anchor="${a.x <= a.x2 ? 'end' : 'start'}">${esc(a.s)}</text>` : ''}</g>`;
      if (a.t === 'rep') { const r = Math.max(3, (a.h || 3.5) * 1.1); return `<g${id}><line x1="${n(a.x)}" y1="${n(a.y)}" x2="${n(a.x2 - r * Math.cos(ang))}" y2="${n(a.y2 - r * Math.sin(ang))}" stroke="${c}" stroke-width="0.3"/><circle cx="${n(a.x)}" cy="${n(a.y)}" r="0.6" fill="${c}"/><circle cx="${n(a.x2)}" cy="${n(a.y2)}" r="${n(r)}" fill="#ffffff" stroke="${c}" stroke-width="0.35"/><text x="${n(a.x2)}" y="${n(a.y2 + (a.h || 3.5) / 2)}" font-size="${fs}" fill="${c}" text-anchor="middle">${esc(a.s || '')}</text></g>`; }
      if (a.t === 'cote') { const t = 1.6, px = -Math.sin(ang), py = Math.cos(ang), tk = (x, y) => `<line x1="${n(x - t * Math.cos(ang + Math.PI / 4))}" y1="${n(y - t * Math.sin(ang + Math.PI / 4))}" x2="${n(x + t * Math.cos(ang + Math.PI / 4))}" y2="${n(y + t * Math.sin(ang + Math.PI / 4))}" stroke="${c}" stroke-width="0.45"/>`;
        const mx = (a.x + a.x2) / 2 + px * 1.2, my = (a.y + a.y2) / 2 + py * 1.2, deg = ang * 180 / Math.PI, rot = deg > 90 || deg < -90 ? deg + 180 : deg;
        return `<g${id}><line x1="${n(a.x)}" y1="${n(a.y)}" x2="${n(a.x2)}" y2="${n(a.y2)}" stroke="${c}" stroke-width="0.25"/>${tk(a.x, a.y)}${tk(a.x2, a.y2)}<text x="${n(mx)}" y="${n(my)}" font-size="${fs}" fill="${c}" text-anchor="middle" transform="rotate(${n(rot)} ${n(mx)} ${n(my)})">${esc(a.s || '')}</text></g>`; }
      return '';
    }).join('');
    return svg.replace(/<\/svg>\s*$/, `<g class="annot">${out}</g></svg>`);
  }
  function annBar(on) {
    ANN.on = on; let bar = $('#annBar');
    if (!bar) {
      bar = document.createElement('div'); bar.id = 'annBar'; bar.className = 'annbar'; cv.appendChild(bar);
      ['pointerdown', 'mousedown', 'wheel', 'dblclick', 'touchstart'].forEach((e) => bar.addEventListener(e, (x) => x.stopPropagation(), { passive: true }));
      bar.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (!b) return;
        if (b.dataset.t) ANN.tool = b.dataset.t; if (b.dataset.c) ANN.c = b.dataset.c; if (b.dataset.h) ANN.h = +b.dataset.h; if (b.dataset.x) { annBar(false); return; } annBar(true); });
    }
    bar.hidden = !on || !(view.startsWith('plan') || view.startsWith('cof:')); cv.classList.toggle('annmode', on && !bar.hidden);
    const T = [['text', 'Texte'], ['arrow', 'Flèche'], ['rep', 'Repère'], ['cote', 'Cote libre']];
    bar.innerHTML = '<b>Annoter</b>' + T.map(([k, l]) => `<button type="button" data-t="${k}" class="${ANN.tool === k ? 'on' : ''}">${l}</button>`).join('')
      + '<span class="sep"></span>' + [['#000000', 'Noir'], ['#d00000', 'Rouge']].map(([c, l]) => `<button type="button" data-c="${c}" class="sw${ANN.c === c ? ' on' : ''}" title="${l}" aria-label="${l}"><i style="background:${c}"></i></button>`).join('')
      + '<span class="sep"></span>' + [2.5, 3.5, 5, 7].map((h) => `<button type="button" data-h="${h}" class="${ANN.h === h ? 'on' : ''}" title="Hauteur de texte ${String(h).replace('.', ',')} mm (NF EN ISO 3098)">${String(h).replace('.', ',')}</button>`).join('')
      + `<span class="hint">${({ text: 'Cliquez pour placer le texte', arrow: 'Glissez de la pointe… vers le texte', rep: 'Glissez du point repéré vers la bulle', cote: 'Glissez d’un point à l’autre' })[ANN.tool]} · cliquez une annotation pour la modifier</span><button type="button" data-x="1" class="done">Terminer</button>`;
    renderVtools();
  }
  const sheetPt = (ev) => { const el = $('#svgHost > svg'); if (!el) return null; const p = el.createSVGPoint(); p.x = ev.clientX; p.y = ev.clientY; const q = p.matrixTransform(el.getScreenCTM().inverse()); return [q.x, q.y]; };
  function annScale(P) {   // échelle de la vue sous le point (zone data-ech) : longueur réelle d'une cote libre
    const el = $('#svgHost > svg'); if (!el) return 0;
    for (const z of el.querySelectorAll('svg.zone[data-ech]')) { const x = +z.getAttribute('x'), y = +z.getAttribute('y'), w = +z.getAttribute('width'), h = +z.getAttribute('height'); if (P[0] >= x && P[0] <= x + w && P[1] >= y && P[1] <= y + h) return +z.dataset.ech; }
    return 0;
  }
  function annSave(key, L) { S.annot = S.annot || {}; if (L.length) S.annot[key] = L; else delete S.annot[key]; dosQuiet = true; recompute(true); }   // annotation : pas de recalcul du dossier à signaler
  function annAsk(at, title, val, onOk, onDel) {
    closeCote();
    const d = document.createElement('div'); d.className = 'cotep'; d.id = 'coteP';
    d.innerHTML = `<div class="cph"><b>${esc(title)}</b><button type="button" class="cpx" aria-label="Fermer">×</button></div><div class="cpi"><input type="text" value="${esc(val || '')}" style="width:100%;text-align:left" aria-label="${esc(title)}"><button type="button" class="cpok">OK</button></div>${onDel ? '<button type="button" class="cped" data-a="del">Supprimer l’annotation</button>' : ''}`;
    document.body.appendChild(d); d.style.left = Math.max(8, Math.min(innerWidth - d.offsetWidth - 8, at.x + 12)) + 'px'; d.style.top = Math.max(8, Math.min(innerHeight - d.offsetHeight - 8, at.y + 12)) + 'px';
    const inp = d.querySelector('input'), ok = () => { const v = inp.value; closeCote(); onOk(v); };
    d.addEventListener('click', (ev) => { if (ev.target.closest('.cpx')) closeCote(); else if (ev.target.closest('.cpok')) ok(); else if (ev.target.closest('[data-a=del]')) { closeCote(); onDel(); } });
    d.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); closeCote(); } else if (ev.key === 'Enter') { ev.preventDefault(); ok(); } });
    inp.focus(); inp.select();
  }
  cv.addEventListener('pointerdown', (ev) => {
    if (!ANN.on || ev.button !== 0 || !(view.startsWith('plan') || view.startsWith('cof:')) || ev.target.closest('.annbar,.mepbar,.ferrEd,.ferrEdBtn')) return;
    ev.stopPropagation(); ev.preventDefault();
    const key = miseKey(view), P = sheetPt(ev); if (!P) return;
    const hit = ev.target.closest && ev.target.closest('[data-ann]');
    if (hit) { const i = +hit.dataset.ann, L = annList(key).slice(), a = L[i]; if (!a) return;
      annAsk({ x: ev.clientX, y: ev.clientY }, { text: 'Texte', arrow: 'Texte de la flèche', rep: 'Numéro du repère', cote: 'Valeur de la cote' }[a.t] || 'Texte', a.s, (v) => { L[i] = Object.assign({}, a, { s: v, c: ANN.c, h: ANN.h }); annSave(key, L); }, () => { L.splice(i, 1); annSave(key, L); }); return; }
    if (ANN.tool === 'text') { annAsk({ x: ev.clientX, y: ev.clientY }, 'Texte', '', (v) => { if (!v.trim()) return; annSave(key, annList(key).concat([{ t: 'text', x: P[0], y: P[1], s: v, c: ANN.c, h: ANN.h }])); }); return; }
    ANN.drag = { P, key, at: { x: ev.clientX, y: ev.clientY } }; cv.setPointerCapture(ev.pointerId);
    const el = $('#svgHost > svg'), g = document.createElementNS('http://www.w3.org/2000/svg', 'line'); g.id = 'annPrev';
    ['x1', 'x2'].forEach((k) => g.setAttribute(k, P[0])); ['y1', 'y2'].forEach((k) => g.setAttribute(k, P[1])); g.setAttribute('stroke', ANN.c); g.setAttribute('stroke-width', '0.4'); g.setAttribute('stroke-dasharray', '2 1'); el.appendChild(g);
  }, true);
  cv.addEventListener('pointermove', (ev) => { if (!ANN.drag) return; ev.stopPropagation(); const Q = sheetPt(ev), g = $('#annPrev'); if (Q && g) { g.setAttribute('x2', Q[0]); g.setAttribute('y2', Q[1]); } }, true);
  cv.addEventListener('pointerup', (ev) => {
    if (!ANN.drag) return; ev.stopPropagation();
    const { P, key } = ANN.drag, Q = sheetPt(ev) || P; ANN.drag = null; const g = $('#annPrev'); if (g) g.remove();
    if (Math.hypot(Q[0] - P[0], Q[1] - P[1]) < 2) return;
    const a = { t: ANN.tool, x: P[0], y: P[1], x2: Q[0], y2: Q[1], c: ANN.c, h: ANN.h }, at = { x: ev.clientX, y: ev.clientY };
    if (ANN.tool === 'arrow') annAsk(at, 'Texte de la flèche (facultatif)', '', (v) => { a.s = v; annSave(key, annList(key).concat([a])); });
    else if (ANN.tool === 'rep') { const nx = annList(key).filter((x) => x.t === 'rep').length + 1; annAsk(at, 'Numéro du repère', String(nx), (v) => { a.s = v; annSave(key, annList(key).concat([a])); }); }
    else if (ANN.tool === 'cote') { const e = annScale(P), Lm = Math.hypot(Q[0] - P[0], Q[1] - P[1]) * (e || 0) / 1000; annAsk(at, 'Valeur de la cote' + (e ? ' (vue au 1/' + e + ')' : ''), e ? Lm.toFixed(2) : '', (v) => { a.s = v; annSave(key, annList(key).concat([a])); }); }
  }, true);
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && ANN.on && !document.getElementById('coteP')) annBar(false); });

  /* ───────── Correction d'une cote sur une vue : la cote cliquée modifie la donnée du modèle, et tout le dossier suit ───────── */
  const COTE_LAB = { Lch: 'longueur du chevêtre', hch: 'hauteur du chevêtre', h2ch: 'hauteur du chevêtre en rive', bch: 'largeur du chevêtre', D: 'diamètre / côté des fûts', n: 'nombre de fûts', Lv: 'longueur du voile', e: 'épaisseur', bf: 'bras', a: 'pied', s: 'entraxe des pieux', B: 'largeur de la semelle', L: 'longueur de la semelle', Lx: 'semelle, côté x', Ly: 'semelle, côté y', ep: 'épaisseur' };
  const numOf = (t) => { const m = String(t || '').replace(/\s/g, '').match(/-?\d+(?:[.,]\d+)?/); return m ? parseFloat(m[0].replace(',', '.')) : NaN; };
  function coteFields(id) {   // champs numériques éditables de l'élément (mêmes champs que l'éditeur), puis données générales
    const box = document.createElement('div'), keep = selId, out = [];
    const sp = id && /^[CP]\d+$/.test(id) && M.supports.find((x) => x.id === id);
    const nm = (sp) => (sp.kind === 'culee' ? 'culée ' : 'pile ') + sp.id;
    const grab = (html, who, tier) => {
      box.innerHTML = html;
      box.querySelectorAll('input[data-k]').forEach((i) => {
        if (i.type === 'checkbox' || i.dataset.sel || i.dataset.txt || i.disabled || i.readOnly) return;
        const v = numOf(i.value) || numOf(i.placeholder); if (!(v > 0)) return;
        const seg = i.dataset.k.split('.').pop(), td = i.closest('tr') && i.closest('tr').querySelector('td');
        const lab = (/\.(f?dim)\./.test(i.dataset.k) && COTE_LAB[seg]) || (td && td.textContent.trim()) || i.getAttribute('aria-label') || seg;
        if (!out.some((f) => f.k === i.dataset.k)) out.push({ k: i.dataset.k, lab: lab + (who ? ' — ' + who : ''), v, auto: !i.value, tier });
      });
    };
    try {
      if (sp) grab(sketchHTML(sp) + `<table><tbody>${supDims(sp)}</tbody></table>`, nm(sp), 0);
      else if (id === 'tablier' || /^(section|profil|equip|T\d+)$/.test(id || '')) grab(['tablier', 'section', 'profil', 'equip'].map((k) => { selId = k; return propsHTML().h; }).join(''), 'tablier', 0);
      let g = S.travees.map((L, i) => `<input data-k="travees.${i}" value="${L}" aria-label="Travée ${i + 1} (${M.supports[i].id} → ${M.supports[i + 1].id})">`).join('');
      M.supports.forEach((q) => { g += `<input data-k="${q.kind === 'culee' ? 'culees.hauteurs.' + (q.j === 0 ? 0 : 1) : 'piles.hauteurs.' + (q.j - 1)}" value="${q.H}" aria-label="Hauteur ${q.kind === 'culee' ? 'de la culée' : 'de la pile'} ${q.id}">`; });
      grab(g, '', 1);
      if (!sp) M.supports.forEach((q) => grab(sketchHTML(q), nm(q), 2));
      if (id !== 'tablier') grab(['tablier', 'section', 'profil', 'equip'].map((k) => { selId = k; return propsHTML().h; }).join(''), 'tablier', 2);
    } finally { selId = keep; }
    return out;
  }
  function coteEdit(tx, tag, at) {
    const v = numOf(tx.textContent); if (!(v > 0)) return false;
    const F = coteFields(tag), near = (a) => Math.abs(a - v) < 0.0051 + 1e-4 * v || Math.abs(a * 100 - v) < 0.051;
    let cand = []; for (let t = 0; t <= 2 && !cand.length; t++) cand = F.filter((f) => f.tier === t && near(f.v));
    cand = cand.slice(0, 6);
    let pre = 0;   // travées, hauteurs : la n-ième cote de même valeur (de gauche à droite) désigne la n-ième donnée
    if (cand.length > 1 && cand.every((f) => /^(travees|piles\.hauteurs|culees\.hauteurs)\./.test(f.k))) {
      const z = tx.closest('svg.zone') || tx.ownerSVGElement, same = [...z.querySelectorAll('text.dt')].filter((t) => Math.abs(numOf(t.textContent) - v) < 1e-6).sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);
      pre = Math.max(0, Math.min(cand.length - 1, same.indexOf(tx)));
    }
    if (!cand.length && !(tag && isEdId(tag))) return false;
    closeCote();
    const d = document.createElement('div'); d.className = 'cotep'; d.id = 'coteP';
    d.innerHTML = `<div class="cph"><b>Cote ${esc(tx.textContent.trim())}</b><button type="button" class="cpx" aria-label="Fermer">×</button></div>`
      + (cand.length ? `<div class="cps">${cand.length > 1 ? 'Plusieurs données ont cette valeur : choisissez celle à corriger.' : 'Donnée du projet correspondant à cette cote :'}</div>`
        + cand.map((f, i) => `<label class="cpr"><input type="radio" name="cpk" value="${i}"${i === pre ? ' checked' : ''}><span>${esc(f.lab.charAt(0).toUpperCase() + f.lab.slice(1))}${f.auto ? ' <i>auto</i>' : ''}</span></label>`).join('')
        + `<div class="cpi"><input type="text" inputmode="decimal" value="${esc(show(cand[pre].v))}" aria-label="Nouvelle valeur"><span>${Math.abs(cand[0].v * 100 - v) < 0.051 && Math.abs(cand[0].v - v) > 0.01 ? 'm (cote en cm)' : 'm'}</span><button type="button" class="cpok">Appliquer</button></div>`
        + `<div class="cpf">Toutes les pièces du dossier (plans, ferraillage, métré, note) sont recalculées.</div>`
        : '<div class="cps">Cette cote se déduit d’autres dimensions : elle n’est pas une donnée directe du projet.</div>')
      + (tag && isEdId(tag) ? `<button type="button" class="cped">Ouvrir l’éditeur de l’élément…</button>` : '');
    document.body.appendChild(d);
    const W = innerWidth, H = innerHeight; d.style.left = Math.max(8, Math.min(W - d.offsetWidth - 8, at.x + 12)) + 'px'; d.style.top = Math.max(8, Math.min(H - d.offsetHeight - 8, at.y + 12)) + 'px';
    tx.classList.add('dton');
    const inp = d.querySelector('.cpi input'), cur = () => cand[+(d.querySelector('input[name=cpk]:checked') || { value: 0 }).value];
    d.addEventListener('change', (ev) => { if (ev.target.name === 'cpk' && inp) { inp.value = show(cur().v); inp.focus(); inp.select(); } });
    const apply = () => { const f = cur(), nv = parseFloat(String(inp.value).replace(',', '.')); if (!(nv > 0)) { inp.classList.add('bad'); return; }
      closeCote(); if (Math.abs(nv - f.v) < 1e-9) return;
      dosNext = { lab: f.lab, a: f.v, b: nv }; setValue(f.k, nv); S = C.normalize(S); recompute(true); };
    d.addEventListener('click', (ev) => { if (ev.target.closest('.cpx')) closeCote(); else if (ev.target.closest('.cpok')) apply(); else if (ev.target.closest('.cped')) { closeCote(); select(tag, { keepView: true, at }); } });
    d.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); closeCote(); } else if (ev.key === 'Enter' && inp) { ev.preventDefault(); apply(); } });
    if (inp) { inp.focus(); inp.select(); }
    return true;
  }
  /* Repère de ferraillage cliqué (ligne de nomenclature ou barre d'une vue) : Ø, espacement, nombre — la planche et le dossier suivent */
  function barEdit(id, at) {
    const fv = FER_V[view]; if (!fv || !C[fv[1]] || id == null) return false;
    let q = null, q0 = null; const keep = M.S.ferrOver;
    try { q = C[fv[1]](M); M.S.ferrOver = {}; q0 = C[fv[1]](M); } catch (e) { return false; } finally { M.S.ferrOver = keep; }
    const b = q && q.R.bars.find((x) => String(x.id) === String(id)); if (!b || b.user != null) return false;
    const b0 = (q0.R.bars.find((x) => String(x.id) === String(id))) || b, k = fv[0], ov = ((S.ferrOver || {})[k] || {})[b.id] || {};
    const espOk = b.kind !== 'densite' && b.esp > 0 && !(b.kind === 'filant' && b.esp >= b.distLen - 1e-6), nOk = b.kind === 'unite';
    const cnt = q.R.rows.filter((r) => r.barId === b.id).reduce((a, r) => Math.max(a, r.parElem || 0), 0) || b.count || 0, cm = (v) => (Math.round(v * 1000) / 10).toString().replace('.', ',');
    closeCote();
    const d = document.createElement('div'); d.className = 'cotep'; d.id = 'coteP';
    d.innerHTML = `<div class="cph"><b>Repère ${esc(b.id)} · ${esc(b.type || 'HA')}${b.d}${espOk ? ' e=' + cm(b.esp) : ''}</b><button type="button" class="cpx" aria-label="Fermer">×</button></div>`
      + `<div class="cps">${esc(b.grp || '')} — ${esc(b.role || '')}</div>`
      + `<div class="cpg"><label>Diamètre<select data-f="d">${F_DIAMS.map((x) => `<option value="${x}"${x === b.d ? ' selected' : ''}>HA${x}</option>`).join('')}</select></label>`
      + (espOk ? `<label>Espacement<span><input data-f="esp" inputmode="decimal" value="${cm(b.esp)}"> cm</span></label>` : '')
      + (nOk ? `<label>Nombre par élément<input data-f="n" inputmode="numeric" value="${cnt}"></label>` : '') + '</div>'
      + `<div class="cpf">Proposé par le calcul : HA${b0.d}${b0.esp > 0 && espOk ? ' e=' + cm(b0.esp) + ' cm' : ''}${nOk ? ' · ' + (b0.count || '') + ' barres' : ''}</div>`
      + `<div class="cpi"><button type="button" class="cped" data-a="reset"${ov.d || ov.esp || ov.n ? '' : ' disabled'}>Revenir au calcul</button><button type="button" class="cpok">Appliquer</button></div>`;
    document.body.appendChild(d);
    d.style.left = Math.max(8, Math.min(innerWidth - d.offsetWidth - 8, at.x + 12)) + 'px'; d.style.top = Math.max(8, Math.min(innerHeight - d.offsetHeight - 8, at.y + 12)) + 'px';
    const val = (f) => { const e = d.querySelector(`[data-f="${f}"]`); return e ? parseFloat(String(e.value).replace(',', '.')) : NaN; };
    const apply = () => {
      S.ferrOver = S.ferrOver || {}; const m = S.ferrOver[k] = S.ferrOver[k] || {}, o = {};
      const nd = val('d'), ne = val('esp'), nn = val('n');
      if (nd && nd !== b0.d) o.d = nd;
      if (espOk && ne > 4 && ne <= 200 && Math.abs(ne / 100 - b0.esp) > 1e-4) o.esp = ne / 100;
      if (nOk && nn >= 1 && Math.round(nn) !== cnt && !(o.esp)) o.n = Math.round(nn);
      else if (nOk && ov.n && !(o.esp) && Math.round(nn) === cnt) o.n = ov.n;
      const was = 'HA' + b.d + (espOk ? ' e' + cm(b.esp) : '') + (nOk ? ' ×' + cnt : '');
      if (Object.keys(o).length) m[b.id] = o; else delete m[b.id];
      closeCote(); dosNext = { lab: 'Repère ' + b.id + ' (' + (b.grp || '').toLowerCase() + ')', txt: was + ' → HA' + (o.d || b0.d) + (espOk ? ' e' + cm(o.esp || b0.esp) : '') + (nOk && o.n ? ' ×' + o.n : '') };
      recompute(true);
    };
    d.addEventListener('click', (ev) => { if (ev.target.closest('.cpx')) closeCote(); else if (ev.target.closest('.cpok')) apply();
      else if (ev.target.closest('[data-a=reset]')) { const m = (S.ferrOver || {})[k]; if (m) delete m[b.id]; closeCote(); dosNext = { lab: 'Repère ' + b.id, txt: 'retour à la proposition du calcul' }; recompute(true); } });
    d.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); closeCote(); } else if (ev.key === 'Enter') { ev.preventDefault(); apply(); } });
    $$('#svgHost [data-nbar="' + b.id + '"], #svgHost [data-bar="' + b.id + '"]').forEach((e) => e.classList.add('dton'));
    const f0 = d.querySelector('select'); if (f0) f0.focus();
    return true;
  }
  function closeCote() { const d = document.getElementById('coteP'); if (d) d.remove(); $$('#svgHost .dton').forEach((t) => t.classList.remove('dton')); }
  document.addEventListener('pointerdown', (ev) => { const d = document.getElementById('coteP'); if (d && !d.contains(ev.target) && !(ev.target.closest && ev.target.closest('text.dt,[data-nbar],[data-bar]'))) closeCote(); }, true);

  /* ───────── Suivi du dossier : après chaque modification, les pièces dont le contenu a changé sont signalées ───────── */
  let SIG = null, sigTok = 0, sigTm = null, dosNext = null, dosRep = false, dosQuiet = false;
  const UPD = new Set();
  const hashS = (t) => { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + t.length; };
  function dosPieces() {
    const L = [], nP = C.sheetCount ? C.sheetCount(M, { format: S.format }) : 1, o = { dims: true, format: S.format, tgap: S.tgap };
    for (let k = 1; k <= nP; k++) L.push([k > 1 ? 'plan' + k : 'plan', 'Plan d’ensemble' + (nP > 1 ? ' — planche ' + k : ''), () => C.sheetSVG(M, Object.assign({ planche: k }, o))]);
    if (C.coffrageList) C.coffrageList(M).forEach(([v, l]) => L.push([v, l, () => C.coffrageSVG(M, v.slice(4), o)]));
    L.push(['metre', 'Métré & estimation', () => metreHTML()]);
    L.push(['note', 'Note de prédimensionnement', () => JSON.stringify([M.pd, M.W, M.Ltot, M.supports.map((q) => [q.id, q.H, q.fo, q.geo]), M.an && M.an.env ? Object.keys(M.an.env).length : 0])]);
    return L;
  }
  function dosWatch(report) {
    clearTimeout(sigTm); const tok = ++sigTok, sk = deux() ? side : '-';
    if (report && !dosQuiet) dosRep = true; dosQuiet = false;
    const fr0 = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    fr0.then(() => { if (tok === sigTok) sigTm = setTimeout(() => {
      let L; try { L = dosPieces(); } catch (e) { return; }
      const out = {}, lab = {}; let i = 0;
      const step = () => {
        if (tok !== sigTok) return;
        const t0 = Date.now();
        while (i < L.length && Date.now() - t0 < 40) { const [k, l, f] = L[i++]; lab[k] = l; try { out[k] = hashS(f()); } catch (e) { out[k] = 'x'; } }
        if (i < L.length) { setTimeout(step, 0); return; }
        const prev = SIG; SIG = { sk, out };
        if (!prev || prev.sk !== sk || !dosRep) { dosRep = false; dosNext = null; return; }
        dosRep = false;
        const ch = Object.keys(out).filter((k) => prev.out[k] !== out[k]);
        if (!ch.length) { dosNext = null; return; }
        ch.forEach((k) => { if (k !== view) UPD.add(k); });
        dosToast(ch.map((k) => [k, lab[k]]), dosNext); dosNext = null; renderTabs();
      };
      step();
    }, 450); });
  }
  function dosToast(list, chg) {
    let t = document.getElementById('dosT'); if (t) t.remove();
    t = document.createElement('div'); t.id = 'dosT'; t.className = 'dost'; t.setAttribute('role', 'status');
    const nav = list.filter(([k]) => k !== 'note');
    t.innerHTML = `<div class="dsh"><b>${chg ? esc(chg.lab.charAt(0).toUpperCase() + chg.lab.slice(1)) + ' : ' + (chg.txt ? esc(chg.txt) : esc(show(+chg.a.toFixed(3))) + ' → ' + esc(show(+chg.b.toFixed(3))) + ' m') : 'Modification appliquée'}</b><span>${list.length} pièce${list.length > 1 ? 's' : ''} du dossier mise${list.length > 1 ? 's' : ''} à jour</span><button type="button" class="dsu" data-cmd="undo">Annuler</button><button type="button" class="dsx" aria-label="Fermer">×</button></div>`
      + `<div class="dsl">${nav.map(([k, l]) => `<button type="button" data-v="${k}"${k === view ? ' class="on"' : ''}>${esc(l)}</button>`).join('')}${list.some(([k]) => k === 'note') ? '<span>Note de prédimensionnement</span>' : ''}</div>`;
    document.body.appendChild(t);
    t.addEventListener('click', (ev) => { const b = ev.target.closest('.dsl button'); if (b) { setView(b.dataset.v); t.querySelectorAll('.dsl button').forEach((x) => x.classList.toggle('on', x === b)); } else if (ev.target.closest('.dsx') || ev.target.closest('.dsu')) t.remove(); });
    clearTimeout(dosToast.tm); dosToast.tm = setTimeout(() => { if (t.isConnected && !t.matches(':hover')) t.remove(); }, 15000);
  }
  function renderView() {
    { const mb = cv.querySelector(':scope > .mepbar'); if (mb && !(view.startsWith('plan') || view.startsWith('cof:'))) mb.hidden = true; }   // mise en page : planches seulement
    if (isTable() || view === '3d') closePop();
    renderTabs();
    const tp = $('#tpane');
    if (isTable()) { cv.hidden = true; tp.hidden = false; renderTable(); return; }
    if (view === 'metre') {   // bordereau des prix — détail estimatif, à côté des plans
      cv.hidden = true; tp.hidden = false; { const sh = pcShown(), pe = $('#pc'), was = !pe.hidden; pe.hidden = !sh; pe.classList.toggle('min', pcMin); $('#pcRail').hidden = !sh || !pcMin; cv.parentElement.classList.toggle('pcOn', sh && !pcMin); cv.parentElement.classList.toggle('splitL', sh && view === 'metre' && !pcMin); if (sh && !was) renderPC(); }
      $('#ph3').hidden = true; cv.parentElement.classList.remove('split3'); $('#res').innerHTML = metreHTML(); return;
    }
    cv.hidden = false; tp.hidden = true; { const sh = pcShown(), pe = $('#pc'), was = !pe.hidden; pe.hidden = !sh; pe.classList.toggle('min', pcMin); $('#pcRail').hidden = !sh || !pcMin; cv.parentElement.classList.toggle('pcOn', sh && !pcMin); cv.parentElement.classList.toggle('splitL', sh && view === 'metre' && !pcMin); if (sh && !was) renderPC(); } $('#ph3').hidden = view !== '3d'; cv.parentElement.classList.toggle('split3', view === '3d'); if (view !== '3d') stopSeq();
    const cw = Math.max(260, cv.clientWidth), ch = Math.max(180, cv.clientHeight);
    if (view === 'diag') {
      $('#axes2d').style.display = 'none';
      $('#svgHost').innerHTML = C.diagSVG(M, diagK, { width: cw, height: ch, id: 'dg' }) + '<div class="xh" id="xh" hidden><div class="xl"></div><div class="xb"></div></div>';
      const el = $('#svgHost svg'); el.removeAttribute('width'); el.removeAttribute('height');
      $('#vinfo').textContent = diagK === 'R' ? 'Réactions — analyse longitudinale' : 'Survolez le diagramme pour lire les valeurs';
      return;
    }
    if (view === '3d') {
      model3 = build3Dx();
      draw3D();
      render3Panel();
      $('#vinfo').textContent = 'Vue 3D · glisser : rotation · Maj + glisser, bouton du milieu ou outil ✥ : déplacer · molette : zoom';
      $('#axes2d').style.display = 'none';
      return;
    }
    if (/^plan\d+$/.test(view) && C.sheetCount && +view.slice(4) > C.sheetCount(M, { format: S.format })) view = 'plan';
    $('#axes2d').style.display = view.startsWith('plan') || view.startsWith('cof:') ? 'none' : '';
    let svg;
    if (view.startsWith('cof:') && C.coffrageList && !C.coffrageList(M).some(([v]) => v === view)) view = 'plan';
    if (view.startsWith('cof:')) {
      scene = null;
      svg = withAnn(C.coffrageSVG(M, view.slice(4), { dims: showDims, format: S.format, tgap: S.tgap, mise: miseOf(view) }), miseKey(view));
    } else if (view.startsWith('plan')) {
      const nko = JZ.sum && JZ.key === Skey() ? JZ.sum.verdicts.filter((v) => v.statut !== 'ok').length : null;
      scene = null;
      svg = withAnn(C.sheetSVG(M, { dims: showDims, format: S.format, tgap: S.tgap, mise: miseOf('plan' + (+(view.slice(4) || 1))), planche: +(view.slice(4) || 1), justif: nko == null ? null : { ok: !nko, nko } }), miseKey(view));
    } else {
      scene = view === 'elev' ? C.elevScene(M) : view === 'vplan' ? C.planScene(M) : C.secScene(M);
      const opt = { width: cw, id: view === 'elev' ? 've' : view === 'vplan' ? 'vp' : 'vs', kp: 3.3, pad: 18, dims: showDims };
      svg = C.toSVG(scene, opt);
      const hh = +(svg.match(/height="(\d+)"/) || [0, ch])[1];
      if (hh > ch) { opt.width = Math.max(220, cw * ch / hh); svg = C.toSVG(scene, opt); }
    }
    $('#svgHost').innerHTML = svg;
    const el = $('#svgHost svg');
    el.removeAttribute('width'); el.removeAttribute('height');
    const nb = el.getAttribute('viewBox').split(/\s+/).map(Number), keep = vb && vbBase && lastVB === view && nb.every((v, i) => Math.abs(v - vbBase[i]) < 1e-6);
    vbBase = nb; lastVB = view;
    if (keep) applyVB(); else { vb = fitVB(); applyVB(); }
    applySel();
    mepBar(); ferrEdUI();
    $('#vinfo').textContent = view.startsWith('cof:') ? 'Plan de coffrage · cliquez une vue pour modifier l’élément' : view.startsWith('plan') ? 'Plan d’ensemble · cliquez une vue ou un élément pour le modifier'
      : ({ elev: 'Coupe longitudinale', vplan: 'Vue en plan', sec: 'Coupe transversale' })[view] + ' · plan DXF 1/' + scene.ech + ' · molette : zoom · glisser : déplacer';
  }
  /* ───────── Consistance du dossier : pièces dessinées d'un dossier KLE (PE / EXE) pour le type d'ouvrage, dans l'ordre des dossiers
     (Lahdar, PK395+300, Adroum OA145 pour les ponts à poutres ; OA30 Taounate, BC Voie Express pour les ponts-dalles),
     avec l'état de chaque pièce sur le site : disponible (ouvre la planche), partielle, à venir. ───────── */
  function consistList() {
    const cof = C.coffrageList ? C.coffrageList(M).map(([v]) => v) : [], has = (v) => cof.includes(v), nP = C.sheetCount ? C.sheetCount(M, { format: S.format }) : 1;
    const fam = M.T.famille, PO = fam === 'poutres', DA = fam === 'dalle';
    const L = [
      ['Plan de situation', 'sans', null, 'Fond de carte du projet (topographie, hors site)'],
      ['Tracé en plan', S.trace && S.trace.actif ? 'partiel' : 'sans', S.trace && S.trace.actif ? 'vplan' : null, S.trace && S.trace.actif ? 'Vue en plan de l’ouvrage sur l’axe du tracé' : 'Saisir le tracé (bouton « Tracé ») pour l’obtenir'],
      ['Profil en long', S.trace && S.trace.actif ? 'partiel' : 'sans', S.trace && S.trace.actif ? 'elev' : null, S.trace && S.trace.actif ? 'Coupe longitudinale avec TN et ligne rouge' : 'Saisir le tracé et le TN'],
      ['Cahier des profils en travers', 'sans', null, 'Issu du projet routier (hors site)'],
      ['Plan d’ensemble', 'ok', 'plan', nP + ' planche(s) : coupe longitudinale, vue en plan, coupes types'],
      [PO ? 'Tablier — coffrage (travées de rive / centrales)' : 'Tablier — coffrage', has('cof:tablier') ? 'ok' : 'avenir', has('cof:tablier') ? 'cof:tablier' : null, ''],
      ['Piles — coffrage', has('cof:piles') ? 'ok' : 'avenir', has('cof:piles') ? 'cof:piles' : null, ''],
      ['Culées — coffrage', cof.some((v) => /^cof:C\d/.test(v)) ? 'ok' : 'avenir', cof.find((v) => /^cof:C\d/.test(v)) || null, 'Sommier, garde-grève, murs en retour, dalles de transition'],
      ['Appareils d’appui & joints de chaussée', has('cof:app') ? 'ok' : 'avenir', has('cof:app') ? 'cof:app' : null, 'Tableau des appareils, détails et bossages, joints'],
      [DA ? 'Équipements & détails' : 'Corniche & garde-corps (GC)', has('cof:corniche') ? 'ok' : DA && has('cof:tablier') ? 'partiel' : 'avenir', has('cof:corniche') ? 'cof:corniche' : DA && has('cof:tablier') ? 'cof:tablier' : null, DA ? 'Corniche, garde-corps ; trottoirs, avaloirs et goutte d’eau sur le coffrage tablier' : 'Corniche préfabriquée (ferraillage), garde-corps type'],
    ];
    if (PO) L.push(['Poutres — ferraillage', has('cof:ferpoutre') ? 'ok' : 'avenir', 'cof:ferpoutre', ''], ['Entretoises — ferraillage', has('cof:ferentretoise') ? 'ok' : 'avenir', 'cof:ferentretoise', ''], ['Hourdis — ferraillage', has('cof:ferhourdis') ? 'ok' : 'avenir', 'cof:ferhourdis', '']);
    else L.push(['Tablier — ferraillage', has('cof:ferdalle') ? 'ok' : 'avenir', has('cof:ferdalle') ? 'cof:ferdalle' : null, '']);
    L.push(['Piles — ferraillage', has('cof:ferpiles') ? 'ok' : 'avenir', has('cof:ferpiles') ? 'cof:ferpiles' : null, 'Chevêtre, fûts, semelle'], ['Culées — ferraillage', has('cof:ferculees') ? 'ok' : 'avenir', has('cof:ferculees') ? 'cof:ferculees' : null, 'Sommier, garde-grève et corbeau, colonnes, semelle'],
      ['Murs en retour (MR) — ferraillage', has('cof:fermr') ? 'ok' : 'avenir', has('cof:fermr') ? 'cof:fermr' : null, ''],
      ['Dalles de transition (DT) — ferraillage', has('cof:ferdt') ? 'ok' : 'avenir', has('cof:ferdt') ? 'cof:ferdt' : null, ''],
      ['Pieux — ferraillage', has('cof:ferpieux') ? 'ok' : 'sans', has('cof:ferpieux') ? 'cof:ferpieux' : null, M.supports.some((x) => x.fo && x.fo.mode === 'pieux') ? '' : 'Fondations superficielles : sans objet'],
      ['Corniche & GC — ferraillage', has('cof:corniche') ? 'ok' : 'avenir', has('cof:corniche') ? 'cof:corniche' : null, 'Sur la planche Corniche & GC']);
    return L;
  }
  function consistUI() {
    let m = $('#consist');
    if (!m) {
      m = document.createElement('div'); m.id = 'consist'; m.className = 'consist'; document.body.append(m);
      m.onclick = (e) => { const b = e.target.closest('button'); if (e.target === m || (b && b.dataset.a === 'close')) { m.hidden = true; return; } if (b && b.dataset.v) { m.hidden = true; setView(b.dataset.v); } };
    }
    const L = consistList(), ST = { ok: ['✓', 'Disponible'], partiel: ['◐', 'Partielle'], avenir: ['○', 'À venir'], sans: ['—', 'Sans objet'] };
    const nOk = L.filter((q) => q[1] === 'ok').length, nTot = L.filter((q) => q[1] !== 'sans').length;
    m.innerHTML = `<div class="cbox" role="dialog" aria-label="Consistance du dossier"><div class="ch"><b>Consistance du dossier — pièces dessinées</b><span>${esc(M.T.nom)} · ${nOk} / ${nTot} disponibles</span><button type="button" data-a="close" aria-label="Fermer">✕</button></div>`
      + `<table><thead><tr><th>N°</th><th>Pièce</th><th>État</th><th>Contenu</th><th></th></tr></thead><tbody>`
      + L.map(([t, st, v, note], i) => `<tr class="${st}"><td class="n">${String(i + 1).padStart(2, '0')}</td><td>${esc(t)}</td><td class="st"><span>${ST[st][0]}</span> ${ST[st][1]}</td><td class="nt">${esc(note)}</td><td>${v && st !== 'avenir' ? `<button type="button" data-v="${esc(v)}">Ouvrir</button>` : ''}</td></tr>`).join('')
      + `</tbody></table><p>Ordre et intitulés des dossiers d’ouvrage KLE (projet d’exécution). Les pièces « à venir » sont développées une à une.</p></div>`;
    m.hidden = false;
  }
  /* ───────── Modifier les aciers des planches de ferraillage des tabliers : Ø et espacement, repère par repère ─────────
     les valeurs saisies sont rangées dans S.ferrOver[planche][repère] = { d, esp } et reprises par toutes les vues (planche, nomenclature, 3D) */
  const FER_V = { 'cof:ferdalle': ['dalle', 'ferrDalle'], 'cof:ferpoutre': ['poutre', 'ferrPoutre'], 'cof:ferhourdis': ['hourdis', 'ferrHourdis'], 'cof:ferentretoise': ['entretoise', 'ferrEntretoise'], 'cof:ferdt': ['dt', 'ferrDT'], 'cof:fermr': ['mr', 'ferrMR'], 'cof:ferpiles': ['piles', 'ferrPiles'], 'cof:ferculees': ['culees', 'ferrCulees'], 'cof:ferpieux': ['pieux', 'ferrPieux'], 'cof:corniche': ['corn', 'ferrCorniche'] };
  const F_DIAMS = [6, 8, 10, 12, 14, 16, 20, 25, 32];   // HA40 absent du marché marocain
  let ferrEdOpen = false;
  function ferrEdUI() {
    let btn = $('#ferrEdBtn'), pn = $('#ferrEd');
    if (!btn) {
      btn = document.createElement('button'); btn.id = 'ferrEdBtn'; btn.type = 'button'; btn.className = 'ferrEdBtn'; btn.textContent = '✎ Modifier les aciers (Ø, espacement)';
      pn = document.createElement('div'); pn.id = 'ferrEd'; pn.className = 'ferrEd'; pn.hidden = true;
      cv.append(btn, pn);
      [btn, pn].forEach((el) => ['pointerdown', 'mousedown', 'wheel', 'dblclick', 'touchstart'].forEach((ev) => el.addEventListener(ev, (e) => e.stopPropagation(), { passive: true })));
      pn.style.cursor = 'default'; pn.style.userSelect = 'text';
      btn.onclick = () => { ferrEdOpen = !ferrEdOpen; ferrEdUI(); };
      pn.onchange = (e) => {
        const fv = FER_V[view], t = e.target, id = t.dataset.id; if (!fv) return;
        if (t.dataset.x != null) {   // repère ajouté : Ø ou espacement modifiés
          const L = (S.ferrAdd || {})[fv[0]] || [], x = L[+t.dataset.x]; if (!x) return;
          if (t.dataset.f === 'd') x.d = +t.value;
          if (t.dataset.f === 'esp') { const v = parseFloat(String(t.value).replace(',', '.')); if (v > 4 && v <= 200) x.esp = v / 100; }
          recompute(); return;
        }
        if (!id) return;
        const k = fv[0]; S.ferrOver = S.ferrOver || {}; const m = S.ferrOver[k] = S.ferrOver[k] || {}, o = m[id] = Object.assign({}, m[id]);
        if (t.dataset.f === 'd') o.d = +t.value;
        if (t.dataset.f === 'esp') { const v = parseFloat(String(t.value).replace(',', '.')); if (v > 4 && v <= 200) o.esp = v / 100; else delete o.esp; }
        const p0 = (t.dataset.p0 || '').split('|');
        if (o.d && String(o.d) === p0[0]) delete o.d;
        if (o.esp && Math.abs(o.esp * 100 - +p0[1]) < 0.01) delete o.esp;
        if (!o.d && !o.esp) delete m[id];
        recompute();
      };
      pn.onclick = (e) => {
        const b = e.target.closest('button'); if (!b) return; const fv = FER_V[view];
        if (b.dataset.a === 'close') { ferrEdOpen = false; ferrEdUI(); }
        if (b.dataset.a === 'reset' && fv && S.ferrOver) { delete S.ferrOver[fv[0]]; recompute(); }
        if (b.dataset.a === 'del' && fv) { const L = (S.ferrAdd || {})[fv[0]] || []; L.splice(+b.dataset.x, 1); recompute(); }
        if (b.dataset.a === 'add' && fv) {
          const f = (k) => pn.querySelector('[data-n="' + k + '"]'), num = (k) => parseFloat(String(f(k).value || '').replace(',', '.'));
          const x = { grp: f('grp').value.trim() || 'ARMATURES COMPLÉMENTAIRES', role: f('role').value.trim() || 'Repère ajouté', forme: f('forme').value, d: +f('d').value, L: num('L'), b: num('b') || 0, n: num('n') || 0, esp: (num('esp') || 0) / 100, rep: num('rep') || 0, mult: num('mult') || 1 };
          const msg = pn.querySelector('.fa .err');
          if (!(x.L > 0)) { msg.textContent = 'Indiquez la longueur L.'; return; }
          if (x.forme !== 'droite' && !(x.b > 0)) { msg.textContent = 'Indiquez la cote b (retour, hauteur du U ou du cadre).'; return; }
          if (!(x.n > 0) && !(x.esp > 0 && x.rep > 0)) { msg.textContent = 'Indiquez le nombre, ou l’espacement et la longueur de répartition.'; return; }
          S.ferrAdd = S.ferrAdd || {}; (S.ferrAdd[fv[0]] = S.ferrAdd[fv[0]] || []).push(x); recompute();
        }
      };
    }
    const fv = FER_V[view];
    btn.hidden = !fv; btn.classList.toggle('on', ferrEdOpen);
    pn.hidden = !fv || !ferrEdOpen;
    if (!fv || !ferrEdOpen || !C[fv[1]]) return;
    let q = null, q0 = null; const keep = M.S.ferrOver, keepA = M.S.ferrAdd;
    try { q = C[fv[1]](M); M.S.ferrOver = {}; M.S.ferrAdd = {}; q0 = C[fv[1]](M); } catch (err) { console.error(err); } finally { M.S.ferrOver = keep; M.S.ferrAdd = keepA; }
    if (!q || !q0) { pn.innerHTML = '<p>Ferraillage indisponible pour ce tablier.</p>'; return; }
    const ov = (S.ferrOver || {})[fv[0]] || {}, cm = (v) => (Math.round(v * 1000) / 10).toString().replace('.', ',');
    const nOf = (id) => q.R.rows.filter((r) => r.barId === id).reduce((a, r) => Math.max(a, r.parElem), 0);
    const rowsH = q.R.bars.filter((b) => b.user == null).map((b) => {
      const b0 = q0.R.bars.find((x) => x.id === b.id) || b, mod = !!ov[b.id], espOk = b.kind !== 'densite' && b.esp > 0 && !(b.kind === 'filant' && b.esp >= b.distLen - 1e-6);
      const p0 = b0.d + '|' + (b0.esp > 0 ? Math.round(b0.esp * 1000) / 10 : '');
      return `<tr${mod ? ' class="mod"' : ''}><td class="n">${esc(b.id)}</td><td class="g" title="${esc(b.grp || '')}">${esc(b.grp || '')}</td><td class="r" title="${esc(b.role || '')}">${esc(b.role || '')}</td>`
        + `<td><select data-id="${esc(b.id)}" data-f="d" data-p0="${p0}" aria-label="Diamètre du repère ${esc(b.id)}">${F_DIAMS.map((d) => `<option value="${d}"${d === b.d ? ' selected' : ''}>HA${d}</option>`).join('')}</select></td>`
        + `<td>${espOk ? `<input data-id="${esc(b.id)}" data-f="esp" data-p0="${p0}" inputmode="decimal" value="${cm(b.esp)}" aria-label="Espacement du repère ${esc(b.id)} en cm">` : '<span class="na">—</span>'}</td>`
        + `<td class="nb">${nOf(b.id) || ''}</td><td class="pr">HA${b0.d}${b0.esp > 0 && espOk ? ' e' + cm(b0.esp) : ''}</td></tr>`;
    }).join('');
    const addH = q.R.bars.filter((b) => b.user != null).map((b) => { const x = ((S.ferrAdd || {})[fv[0]] || [])[b.user] || {};
      return `<tr class="add"><td class="n">${esc(b.id)}</td><td class="g" title="${esc(b.grp)}">${esc(b.grp)}</td><td class="r" title="${esc(b.role)}">${esc(b.role)} <span class="na">(${esc({ droite: 'droite', L: 'L', U: 'U', cadre: 'cadre' }[x.forme] || '')} L=${String(x.L).replace('.', ',')} m${x.b > 0 ? ', b=' + String(x.b).replace('.', ',') + ' m' : ''})</span></td>`
        + `<td><select data-x="${b.user}" data-f="d" aria-label="Diamètre du repère ${esc(b.id)}">${F_DIAMS.map((d) => `<option value="${d}"${d === b.d ? ' selected' : ''}>HA${d}</option>`).join('')}</select></td>`
        + `<td>${x.esp > 0 && !(x.n > 0) ? `<input data-x="${b.user}" data-f="esp" inputmode="decimal" value="${cm(x.esp)}" aria-label="Espacement du repère ${esc(b.id)} en cm">` : '<span class="na">—</span>'}</td>`
        + `<td class="nb">${nOf(b.id) || ''}</td><td class="pr"><button type="button" data-a="del" data-x="${b.user}" title="Supprimer ce repère">Supprimer</button></td></tr>`; }).join('');
    const tot = q.R.rows.reduce((a, r) => a + r.masse, 0), tot0 = q0.R.rows.reduce((a, r) => a + r.masse, 0);
    pn.innerHTML = `<div class="fh"><b>Aciers — ${esc({ dalle: 'tablier en dalle', poutre: 'poutre', hourdis: 'hourdis', entretoise: 'entretoise', dt: 'dalle de transition', mr: 'mur en retour', piles: 'piles', culees: 'culées', pieux: 'pieux', corn: 'corniche' }[fv[0]])}</b><span>Masse ${Math.round(tot).toLocaleString('fr-FR')} kg (proposée ${Math.round(tot0).toLocaleString('fr-FR')} kg)</span><button type="button" data-a="reset" title="Revenir au ferraillage proposé par le calcul">Rétablir la proposition</button><button type="button" data-a="close" aria-label="Fermer">✕</button></div>`
      + `<div class="fb"><table><thead><tr><th>N°</th><th>Groupe</th><th>Repère</th><th>Ø</th><th>Esp. (cm)</th><th>Nb</th><th>Proposé</th></tr></thead><tbody>${rowsH}${addH}</tbody></table></div>`
      + `<details class="fa"${addH ? ' open' : ''}><summary>＋ Ajouter un repère</summary><div class="fg">`
      + `<label>Groupe<input data-n="grp" placeholder="ARMATURES COMPLÉMENTAIRES"></label><label class="w">Désignation<input data-n="role" placeholder="ex. Renfort sous bossage"></label>`
      + `<label>Forme<select data-n="forme"><option value="droite">Droite</option><option value="L">L (retour b)</option><option value="U">U (branches b)</option><option value="cadre">Cadre L × b</option></select></label>`
      + `<label>Ø<select data-n="d">${F_DIAMS.map((d) => `<option value="${d}"${d === 12 ? ' selected' : ''}>HA${d}</option>`).join('')}</select></label>`
      + `<label>L (m)<input data-n="L" inputmode="decimal" placeholder="2,50"></label><label>b (m)<input data-n="b" inputmode="decimal" placeholder="0,40"></label>`
      + `<label>Nombre<input data-n="n" inputmode="numeric" placeholder="ou esp."></label><label>Esp. (cm)<input data-n="esp" inputmode="decimal" placeholder="15"></label><label>Répartie sur (m)<input data-n="rep" inputmode="decimal" placeholder="12,0"></label>`
      + `<label>Nb d’éléments<input data-n="mult" inputmode="numeric" value="1"></label>`
      + `<button type="button" data-a="add" class="pri">Ajouter à la nomenclature</button><span class="err"></span></div></details>`
      + `<p class="fn">Les modifications sont reprises par la planche, la nomenclature, le récapitulatif et la vue 3D. Le calcul reste à justifier avec les valeurs retenues.</p>`;
  }
  /* séquence animée de la construction : les phases apparaissent une à une, caméra fixe */
  let seq = null, seqSpeed = 1;
  const phList = () => { const have = new Set(model3.faces.map((f) => f.ph)); return C.PHASES.filter(([k]) => have.has(k)); };
  const stageOf = () => { const L = phList(); let k = 0; while (k < L.length && !hide3[L[k][0]]) k++; return L.slice(k).every(([q]) => hide3[q]) ? k : -1; };
  /* affiche l'ouvrage jusqu'à la phase k incluse (0 = rien) */
  function setStage(k) {
    phList().forEach(([q], i) => { hide3[q] = i >= k; });
    draw3D(); syncPanel();
  }
  function syncPanel() {
    const L = phList(), k = stageOf(), r = $('#ph3r'), st = $('#ph3s');
    if (r) r.value = k < 0 ? r.value : k;
    if (st) st.innerHTML = k < 0 ? '<span>Sélection personnalisée</span>' : k === 0 ? '<span>Terrain naturel — aucun ouvrage</span>' : `<em>Phase ${k} / ${L.length}</em>${esc(L[k - 1][1])}`;
    $$('#ph3 .ph3row').forEach((row, i) => { const on = !hide3[L[i][0]]; row.classList.toggle('off', !on); row.classList.toggle('cur', k > 0 && i === k - 1); row.querySelector('input').checked = on; });
    const pb = $('#ph3play'); if (pb) { pb.innerHTML = seq ? TRI.pause : TRI.play; pb.title = seq ? 'Pause' : 'Lire la séquence'; }
    $$('#ph3 [data-t="wire"]').forEach((b) => b.classList.toggle('on', wire)); $$('#ph3 [data-t="pan"]').forEach((b) => b.classList.toggle('on', pan3));
  }
  function stopSeq() { if (!seq) return; clearTimeout(seq.t); seq = null; syncPanel(); }
  function playSeq() {
    if (seq) { stopSeq(); return; }
    const n = phList().length; let k = stageOf(); if (k < 0 || k >= n) k = 0;
    seq = { t: 0 };
    const tick = () => { if (!seq || view !== '3d') { stopSeq(); return; } setStage(k); if (k >= n) { stopSeq(); return; } k++; seq.t = setTimeout(tick, 1600 / seqSpeed); };
    tick();
  }
  const tsv = (d) => `<svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true">${d}</svg>`;
  const TRI = { first: tsv('<rect x="2" y="3" width="2" height="10"/><path d="M14 3v10L5 8z"/>'), prev: tsv('<path d="M12 3v10L4 8z"/>'), next: tsv('<path d="M4 3v10l8-5z"/>'),
    last: tsv('<rect x="12" y="3" width="2" height="10"/><path d="M2 3v10l9-5z"/>'), play: tsv('<path d="M4 2.5v11l9.5-5.5z"/>'), pause: tsv('<rect x="3.5" y="3" width="3" height="10"/><rect x="9.5" y="3" width="3" height="10"/>') };
  const PH_ICO = { pieux: '⫴', gros: '▭', semelles: '▬', futs: '▮', chev: '┳', gg: '⊓', app: '▪', poutres: 'Ι', entretoises: '╫', predalles: '▤', hourdis: '▀', hourdisB: '▚', dt: '◩' };
  function render3Panel() {
    const ph = $('#ph3'), L = phList(), ouv = (S.projet && (S.projet.ouvrage || S.projet.nom)) || 'Ouvrage';
    const rgb = (k) => (C.PH_COLOR && C.PH_COLOR[k]) || [200, 205, 215];
    ph.innerHTML = `<div class="p3h"><b>Séquence de construction</b><small>${esc(ouv)} · ${L.length} phases</small></div>`
      + `<div class="p3c"><div class="p3st" id="ph3s"></div>`
      + `<input type="range" id="ph3r" min="0" max="${L.length}" step="1" value="${L.length}" aria-label="Avancement du chantier">`
      + `<div class="p3tr"><button type="button" data-a="first" title="Début (terrain naturel)">${TRI.first}</button><button type="button" data-a="prev" title="Phase précédente">${TRI.prev}</button>`
      + `<button type="button" data-a="play" id="ph3play" class="p3play">${TRI.play}</button><button type="button" data-a="next" title="Phase suivante">${TRI.next}</button><button type="button" data-a="last" title="Ouvrage terminé">${TRI.last}</button>`
      + `<select id="ph3v" title="Vitesse">${[[0.5, '× 0,5'], [1, '× 1'], [2, '× 2']].map(([v, t]) => `<option value="${v}"${v === seqSpeed ? ' selected' : ''}>${t}</option>`).join('')}</select></div></div>`
      + `<div class="p3sec"><div class="p3t">Phases<span><button type="button" data-a="all">Tout</button><button type="button" data-a="none">Rien</button></span></div><ol class="p3l">`
      + L.map(([k, l], i) => { const c = rgb(k); return `<li class="ph3row" data-i="${i}"><span class="n">${i + 1}</span><span class="sw" style="background:rgb(${c.join(',')})">${PH_ICO[k] || ''}</span><span class="lb" title="${esc(l)}">${esc(l)}</span><label class="tg"><input type="checkbox" data-ph="${k}"${hide3[k] ? '' : ' checked'} aria-label="${esc(l)}"><i></i></label></li>`; }).join('')
      + `</ol></div>`
      + f3Panel()
      + `<div class="p3sec"><div class="p3t">Affichage</div><div class="p3bt"><button type="button" data-t="fit">Ajuster la vue</button><button type="button" data-t="pan">✥ Déplacer</button><button type="button" data-t="wire">Fil de fer</button></div></div>`
      + `<div class="p3sec"><div class="p3t">Exporter</div><div class="p3bt"><button type="button" data-t="video" class="pri">⬇ Vidéo de la séquence</button><button type="button" data-t="png">Image de la vue</button></div><p class="p3n">Vidéo 1920 × 1080, vue courante, une phase toutes les 1,8 s.</p></div>`;
    ph.hidden = false;
    ph.oninput = (e) => { if (e.target.id === 'ph3r') { stopSeq(); setStage(+e.target.value); } };
    ph.onchange = (e) => {
      if (e.target.id === 'ph3v') { seqSpeed = +e.target.value; return; }
      if (e.target.dataset.fg != null) { hide3f['g:' + e.target.dataset.fg] = !e.target.checked; draw3D(); return; }
      const k = e.target.dataset.ph; if (!k) return; stopSeq(); hide3[k] = !e.target.checked; draw3D(); syncPanel();
    };
    ph.onclick = (e) => {
      const bf = e.target.closest('button[data-f]'); if (bf) { stopSeq(); v3f = bf.dataset.f; Object.keys(hide3f).forEach((k) => delete hide3f[k]); draw3D(); render3Panel(); return; }
      const b = e.target.closest('button'); if (!b) { const row = e.target.closest('.ph3row'); if (row && !e.target.closest('.tg')) { stopSeq(); setStage(+row.dataset.i + 1); } return; }
      const a = b.dataset.a, t = b.dataset.t, n = L.length, k = Math.max(0, stageOf());
      if (a === 'play') return playSeq();
      if (a) { stopSeq(); setStage(a === 'first' || a === 'none' ? 0 : a === 'last' || a === 'all' ? n : a === 'prev' ? Math.max(0, k - 1) : Math.min(n, k + 1)); return; }
      if (t === 'video') return recordSeq(b);
      if (t === 'png') return snap3();
      if (t) { run(t); syncPanel(); }
    };
    syncPanel();
  }
  /* image PNG de la vue 3D courante (1920 × 1080) */
  async function snap3() {
    const Wv = 1920, Hv = 1080, c = document.createElement('canvas'); c.width = Wv; c.height = Hv;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, Wv, Hv);
    let svg = C.render3D(model3, cam3, { width: Wv, height: Hv, wire, sel: null, hide: hide3 });
    svg = svg.replace('<svg ', '<svg width="' + Wv + '" height="' + Hv + '" ');
    const img = new Image(); await new Promise((r) => { img.onload = r; img.onerror = r; img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });
    g.drawImage(img, 0, 0);
    c.toBlob((bl) => { const a = document.createElement('a'); a.href = URL.createObjectURL(bl); a.download = 'vue-3d-' + (((S.projet && S.projet.ouvrage) || 'ouvrage').replace(/[^\w-]+/g, '_')) + '.png'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); }, 'image/png');
  }
  /* vidéo de la séquence de construction (1920 × 1080, caméra fixe = vue courante) : chaque phase est rendue en SVG,
     peinte sur un canevas avec un bandeau titre, et enregistrée par MediaRecorder (MP4 si le navigateur le permet, sinon WebM) */
  async function recordSeq(btn) {
    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) { const st = $('#ph3s'); if (st) st.textContent = 'Enregistrement vidéo non pris en charge par ce navigateur'; return; }
    stopSeq();
    const keys = phList().map((q) => q[0]), labels = phList().map((q) => q[1]);
    const Wv = 1920, Hv = 1080, HOLD = 1800, cv2 = document.createElement('canvas'); cv2.width = Wv; cv2.height = Hv;
    const g = cv2.getContext('2d');
    const old = btn.textContent; btn.disabled = true;
    // vues de chaque phase, pré-rendues en images
    const frames = [];
    for (let k = 0; k <= keys.length; k++) {
      btn.textContent = 'Préparation… ' + k + '/' + keys.length;
      const hide = {}; keys.forEach((key, i) => { hide[key] = i >= k; });
      let svg = C.render3D(model3, cam3, { width: Wv, height: Hv - 200, wire: false, sel: null, hide });
      svg = svg.replace('<svg ', '<svg width="' + Wv + '" height="' + (Hv - 200) + '" ');
      const img = new Image();
      await new Promise((res) => { img.onload = res; img.onerror = res; img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });
      frames.push(img);
    }
    const titre = (S.projet && (S.projet.nom || S.projet.ouvrage)) || 'Ouvrage', fic = (S.projet && S.projet.ouvrage) || 'ouvrage';
    const paint = (k) => {
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, Wv, Hv);
      g.drawImage(frames[k], 0, 120);
      g.fillStyle = '#1b2230'; g.font = '600 40px Arial, sans-serif'; g.fillText(k ? 'Phase ' + k + ' / ' + keys.length + ' — ' + labels[k - 1] : 'Séquence de construction', 60, 70);
      g.fillStyle = '#5d6676'; g.font = '24px Arial, sans-serif'; g.fillText(String(titre).slice(0, 110), 60, 104);
      // barre d'avancement
      g.fillStyle = '#e6eaf0'; g.fillRect(60, Hv - 50, Wv - 120, 10); g.fillStyle = '#1f5fd1'; g.fillRect(60, Hv - 50, (Wv - 120) * k / keys.length, 10);
      g.fillStyle = '#8a93a3'; g.font = '20px Arial, sans-serif'; g.fillText('BridgeAI Studios — Bridge Composer', 60, Hv - 64);
    };
    const mime = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m)) || '';
    const stream = cv2.captureStream(30), rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 6e6 } : undefined), chunks = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    const done = new Promise((res) => { rec.onstop = res; });
    paint(0); rec.start(250);
    const t0 = performance.now(), total = (keys.length + 1) * HOLD + 1200;
    await new Promise((res) => {
      const tick = () => {
        const e = performance.now() - t0, k = Math.min(keys.length, Math.floor(e / HOLD));
        paint(k); btn.textContent = 'Enregistrement… ' + Math.round(100 * Math.min(1, e / total)) + ' %';
        if (e < total) requestAnimationFrame(tick); else res();
      };
      requestAnimationFrame(tick);
    });
    rec.stop(); await done;
    const ext = (rec.mimeType || mime).includes('mp4') ? 'mp4' : 'webm';
    const blob = new Blob(chunks, { type: rec.mimeType || mime || 'video/webm' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = ('sequence-construction-' + String(fic).replace(/[^\w-]+/g, '_')).slice(0, 80) + '.' + ext;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    btn.disabled = false; btn.textContent = old;
  }
  /* vue 3D du ferraillage des tabliers (dalle, poutre, hourdis, entretoise) — même caméra que la vue 3D de l'ouvrage */
  let v3f = '', f3c = null; const hide3f = {};
  const F3_LIST = () => ((M && M.T && M.T.famille === 'dalle') ? [['dalle', 'Dalle']] : (M && M.T && M.T.famille === 'poutres') ? [['poutre', 'Poutre'], ['hourdis', 'Hourdis'], ['entretoise', 'Entretoise']] : []).concat(C.ferrDT && M && C.ferrDT(M) ? [['dt', 'DT']] : []).concat(M && M.supports && M.supports.some((x) => x.kind === 'pile') && C.ferrPiles ? [['piles', 'Pile']] : []).concat(C.ferrCulees ? [['culees', 'Culée']] : []);
  function ferr3() {
    if (!v3f || !window.FERR || !window.FERR.ferr3DSVG) return null;
    if (f3c && f3c.M === M && f3c.k === v3f) return f3c.q;
    const fn = { dalle: C.ferrDalle, poutre: C.ferrPoutre, hourdis: C.ferrHourdis, entretoise: C.ferrEntretoise, dt: C.ferrDT, mr: C.ferrMR, piles: C.ferrPiles, culees: C.ferrCulees }[v3f];
    let q = null; try { q = fn ? fn(M) : null; } catch (e) { q = null; }
    f3c = { M, k: v3f, q }; return q;
  }
  function draw3D() {
    const w = Math.max(260, cv.clientWidth), h = Math.max(180, cv.clientHeight), q = ferr3();
    if (q && q.R.comps && q.F.appui3DSVG) { $('#svgHost').innerHTML = q.F.appui3DSVG(q.R.comps, cam3, { width: w, height: h, hide: hide3f, c: (S.ferrPar || {}).c || 0.04 }); return; }
    if (q) { $('#svgHost').innerHTML = q.F.ferr3DSVG(q.R.struct, q.R.geom, q.R.bars, q.R.rows, cam3, { width: w, height: h, hide: hide3f }); return; }
    $('#svgHost').innerHTML = C.render3D(model3, cam3, { width: w, height: h, wire, sel: picked ? tagOf(selId) : null, hide: hide3 });
  }
  function f3Panel() {
    const L = F3_LIST(); if (!L.length || !window.FERR) return '';
    const q = ferr3(), grps = q ? [...new Set(q.R.bars.filter((b) => b.kind !== 'densite' && !b.about).map((b) => b.grp))] : [];
    return `<div class="p3sec" id="ph3f"><div class="p3t">Ferraillage du tablier et des appuis</div><div class="p3bt">`
      + [['', 'Béton']].concat(L).map(([k, l]) => `<button type="button" data-f="${k}"${k === v3f ? ' class="on"' : ''}>${esc(l)}</button>`).join('') + `</div>`
      + (grps.length ? `<ol class="p3l p3f">` + grps.map((g) => { const i0 = q.R.bars.findIndex((b) => b.grp === g), col = q.F.barColor ? q.F.barColor(q.R.bars[i0], i0) : '#888'; return `<li class="ph3frow"><span class="sw" style="background:${col}"></span><span class="lb" title="${esc(g)}">${esc(g)}</span><label class="tg"><input type="checkbox" data-fg="${esc(g)}"${hide3f['g:' + g] ? '' : ' checked'} aria-label="${esc(g)}"><i></i></label></li>`; }).join('') + `</ol><p class="p3n">Nappes affichées une à une : décocher pour masquer. Vue proposée d'après le calcul (plans de ferraillage).</p>` : '')
      + `</div>`;
  }
  function applyVB() { const el = $('#svgHost svg'); if (el && view !== '3d') el.setAttribute('viewBox', vb.map((v) => v.toFixed(2)).join(' ')); }
  function applySel() {
    if (view === 'diag') return;
    if (isTable()) { $$('#res [data-pick]').forEach((r) => r.classList.toggle('selr', r.dataset.pick === selId)); return; }
    if (view === '3d') { draw3D(); return; }
    $$('#svgHost .sel').forEach((e) => e.classList.remove('sel'));
    if (picked) $$(`#svgHost [data-tag="${tagOf(selId)}"]`).forEach((e) => e.classList.add('sel'));   // pas de surlignage tant que l'utilisateur n'a rien choisi : le plan garde ses couleurs
  }
  function fitView() {
    if (view === 'diag' || isTable()) return;
    if (view === '3d') { Object.assign(cam3, { zoom: 1, panX: 0, panY: 0 }); draw3D(); }
    else if (vbBase) { vb = fitVB(); applyVB(); }
  }
  /* cadrage : la planche se centre dans la zone libre à droite du panneau ouvert, sans être réduite (échelle du cadrage pleine largeur conservée au minimum) */
  function fitVB() {
    const w = cv.clientWidth, h = cv.clientHeight, p = !isMob() && cv.parentElement.classList.contains('pcOn') && (view.startsWith('plan') || view.startsWith('cof:')) ? $('#pc').offsetWidth : 0;
    if (!vbBase || !w || !h || !p) return vbBase.slice();
    const [X, Y, W, H] = vbBase, sF = Math.min(w / W, h / H), sV = Math.min((w - p) / W, h / H), sc = Math.max(sF, sV);
    const cx = sV >= sF * 0.999 ? p + (w - p) / 2 : Math.min(w / 2 + p / 2, p + W * sc / 2);
    return [X + W / 2 - cx / sc, Y + H / 2 - h / (2 * sc), w / sc, h / sc];
  }
  function zoomAt(f, cx, cy) {
    if (view === '3d') { cam3.zoom = Math.min(30, Math.max(0.2, cam3.zoom / f)); draw3D(); return; }
    const nw = Math.min(vbBase[2] * 4, Math.max(vbBase[2] / 40, vb[2] * f)), k = nw / vb[2];
    if (cx == null) { cx = vb[0] + vb[2] / 2; cy = vb[1] + vb[3] / 2; }
    vb = [cx - (cx - vb[0]) * k, cy - (cy - vb[1]) * k, vb[2] * k, vb[3] * k];
    applyVB();
  }
  function toSvgPt(ev) {
    const el = $('#svgHost svg'), p = el.createSVGPoint();
    p.x = ev.clientX; p.y = ev.clientY;
    return p.matrixTransform(el.getScreenCTM().inverse());
  }
  /* curseur de lecture des diagrammes */
  cv.addEventListener('mousemove', (ev) => {
    if (view !== 'diag' || diagK === 'R' || !M || !M.an) return;
    const el = $('#svgHost svg'), xh = $('#xh'); if (!el || !xh) return;
    const r = el.getBoundingClientRect(), sc = r.width / el.viewBox.baseVal.width;
    const x0 = +el.dataset.x0, kx = +el.dataset.kx, xm = ((ev.clientX - r.left) / sc - x0) / kx;
    if (xm < 0 || xm > M.Ltot) { xh.hidden = true; return; }
    const p = M.an.pts.reduce((a, q) => (Math.abs(q.x - xm) < Math.abs(a.x - xm) ? q : a));
    const rows = diagK === 'M' ? [['ELU max', p.MeluMax], ['ELU min', p.MeluMin], ['ELS max', p.MelsMax], ['ELS min', p.MelsMin], ['G', p.MG], ['Q max', p.MQmax], ['Q min', p.MQmin]]
      : diagK === 'V' ? [['ELU max', p.VeluMax], ['ELU min', p.VeluMin], ['G', p.VG], ['Q max', p.VQmax], ['Q min', p.VQmin]]
        : [['σ sup max', p.sSupMax], ['σ sup min', p.sSupMin], ['σ inf max', p.sInfMax], ['σ inf min', p.sInfMin]];
    const u = diagK === 'M' ? 'kN·m' : diagK === 'V' ? 'kN' : 'MPa', d = diagK === 'S' ? 2 : 0;
    xh.hidden = false;
    const cr = cv.getBoundingClientRect(), px = r.left - cr.left + (x0 + p.x * kx) * sc;
    xh.querySelector('.xl').style.left = px + 'px';
    const b = xh.querySelector('.xb');
    b.innerHTML = `<b>x = ${fx(p.x, 2)} m</b>` + rows.map(([k, v]) => `<div><span>${k}</span><span>${fx(v, d)} ${u}</span></div>`).join('');
    b.style.left = Math.min(px + 12, cr.width - 190) + 'px';
  });
  cv.addEventListener('mouseleave', () => { const xh = $('#xh'); if (xh) xh.hidden = true; });
  cv.addEventListener('wheel', (ev) => {
    if (view === 'diag') return;
    ev.preventDefault();
    if (view === '3d') { zoomAt(ev.deltaY > 0 ? 1.12 : 1 / 1.12); return; }
    const p = toSvgPt(ev);
    zoomAt(ev.deltaY > 0 ? 1.15 : 1 / 1.15, p.x, p.y);
  }, { passive: false });
  let drag = null, pinch = null;
  const ptrs = new Map();
  cv.addEventListener('pointerdown', (ev) => { ptrs.set(ev.pointerId, [ev.clientX, ev.clientY]); }, true);
  cv.addEventListener('pointermove', (ev) => {
    if (!ptrs.has(ev.pointerId)) return;
    ptrs.set(ev.pointerId, [ev.clientX, ev.clientY]);
    if (ptrs.size !== 2 || view === 'diag' || view === '3d' || !vb) return;
    const [a, b] = [...ptrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2;
    if (!pinch) { pinch = { d, vb: vb.slice() }; drag = null; return; }
    const el = $('#svgHost svg'); if (!el || d < 10) return;
    vb = pinch.vb.slice(); applyVB();
    const p = toSvgPt({ clientX: cx, clientY: cy });
    const nw = Math.min(vbBase[2] * 4, Math.max(vbBase[2] / 40, pinch.vb[2] * pinch.d / d)), k = nw / pinch.vb[2];
    vb = [p.x - (p.x - pinch.vb[0]) * k, p.y - (p.y - pinch.vb[1]) * k, pinch.vb[2] * k, pinch.vb[3] * k];
    applyVB();
  }, true);
  const unPtr = (ev) => { ptrs.delete(ev.pointerId); if (ptrs.size < 2) pinch = null; };
  cv.addEventListener('pointerup', unPtr, true); cv.addEventListener('pointercancel', unPtr, true);
  cv.addEventListener('pointerdown', (ev) => {
    const mid = view === '3d' && ev.button === 1;   // bouton du milieu : déplacement en 3D
    if ((ev.button !== 0 && !mid) || view === 'diag' || ptrs.size > 1) return;
    if (mid) ev.preventDefault();
    const el = $('#svgHost svg'); if (!el) return;
    const m = el.getScreenCTM();
    drag = { x: ev.clientX, y: ev.clientY, vb: vb ? vb.slice() : null, k: 1 / m.a, moved: false, tag: ev.target.closest && ev.target.closest('[data-tag]'),
      cam: Object.assign({}, cam3), pan: ev.shiftKey || mid || pan3, t0: Date.now(), touch: ev.pointerType === 'touch', dt: ev.target.closest && ev.target.closest('text.dt'), nb: ev.target.closest && ev.target.closest('[data-nbar],[data-bar]') };
    cv.setPointerCapture(ev.pointerId);
  });
  let raf = 0;
  cv.addEventListener('pointermove', (ev) => {
    if (!drag || pinch) return;
    const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true; cv.classList.add('drag');
    if (view === '3d') {
      if (drag.pan) { cam3.panX = drag.cam.panX + dx; cam3.panY = drag.cam.panY + dy; }
      else { cam3.yaw = drag.cam.yaw - dx * 0.008; cam3.pitch = Math.max(-1.45, Math.min(1.45, drag.cam.pitch + dy * 0.008)); }
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; draw3D(); });
      return;
    }
    vb = [drag.vb[0] - dx * drag.k, drag.vb[1] - dy * drag.k, drag.vb[2], drag.vb[3]];
    applyVB();
  });
  const endDrag = (ev) => {
    if (!drag) return;
    const d = drag; drag = null; cv.classList.remove('drag');
    if (d.moved && d.touch && ev && ev.clientX != null && (view.startsWith('plan') || view.startsWith('cof:')) && d.vb && vbBase) {   // glissement rapide sur la planche entière : planche suivante / précédente
      const dx = ev.clientX - d.x, dy = ev.clientY - d.y, f = fitVB();
      if (Date.now() - d.t0 < 600 && Math.abs(dx) > 70 && Math.abs(dx) > 2 * Math.abs(dy) && d.vb[2] >= f[2] * 0.97) { vb = f; applyVB(); navStep(dx < 0 ? 1 : -1); return; }
    }
    if (d.moved) return;
    if (d.tag && d.tag.dataset.tag === 'nota') { closePop(); notaDialog(); return; }
    if (d.nb && FER_V[view] && ev && ev.clientX != null && barEdit(d.nb.dataset.nbar || d.nb.dataset.bar, { x: ev.clientX, y: ev.clientY })) return;
    if (d.dt && (view.startsWith('plan') || view.startsWith('cof:')) && ev && ev.clientX != null && coteEdit(d.dt, d.tag ? d.tag.dataset.tag : null, { x: ev.clientX, y: ev.clientY })) return;
    if (d.tag) select(d.tag.dataset.tag, { reveal: true, keepView: true, at: ev && ev.clientX != null ? { x: ev.clientX, y: ev.clientY } : null });
    else closePop();
  };
  cv.addEventListener('pointerup', endDrag);
  cv.addEventListener('pointercancel', () => { drag = null; cv.classList.remove('drag'); });
  cv.addEventListener('dblclick', fitView);

  function openTable(k) {
    if (!TABLES[k]) return;
    if (!openT.includes(k)) openT.push(k);
    view = 't:' + k;
    renderView(); renderRibbon();
  }
  function closeTable(k) {
    const i = openT.indexOf(k); if (i < 0) return;
    openT.splice(i, 1);
    if (view === 't:' + k) view = openT.length ? 't:' + openT[Math.max(0, i - 1)] : lastGraphic;
    renderView(); renderRibbon();
  }
  let lastGraphic = 'plan';
  function setView(v) { if (FER_V[v] && !S.ferrPar && !ferrAsked) setTimeout(() => ferrParDialog(), 400);
    if (v !== view) picked = false; view = v; UPD.delete(v); closeCote(); if (ANN.on && !(v.startsWith('plan') || v.startsWith('cof:'))) annBar(false); else if (ANN.on) setTimeout(() => annBar(true), 0); if (!v.startsWith('t:')) lastGraphic = v; renderView(); renderRibbon(); }

  /* ───────── Justification : chaîne des modules du site (méthodologie KLE, parties B à F) ───────── */
  const JZ = { key: null, sum: null, err: null, busy: false, map: null, id: 0, worker: null, cb: {} };
  const base = location.pathname.replace(/[^/]*$/, '');
  const Mlite = () => ({ kpi: { W: M.kpi.W, h: M.kpi.h }, supports: (M.supports || []).map((x) => ({ kind: x.kind, geo: { n: x.geo && x.geo.n } })) });
  const Skey = () => JSON.stringify([S, Mlite()]);
  function worker() {
    if (JZ.worker) return JZ.worker;
    JZ.cb = {};
    JZ.worker = new Worker(base + 'composer/justif-worker.js?v=1');
    JZ.worker.onmessage = (ev) => { const d = ev.data, f = JZ.cb[d.id]; delete JZ.cb[d.id]; if (f) f(d); };
    JZ.worker.onerror = (e) => { Object.values(JZ.cb).forEach((f) => f({ error: 'Le calcul a échoué : ' + (e.message || 'erreur du module') })); JZ.cb = {}; };
    return JZ.worker;
  }
  function ask(op) {
    return new Promise((res) => { const id = ++JZ.id; JZ.cb[id] = res; worker().postMessage({ id, op, S: JSON.parse(JSON.stringify(S)), Ml: Mlite(), base: location.origin + base }); });
  }
  async function runJustif() {
    if (JZ.busy) return;
    if (!C.justifChainType(S)) { JZ.map = C.justifMap(S, Mlite(), null); JZ.sum = null; if (view === 't:justif') renderTable(); return; }
    JZ.busy = true; JZ.err = null; if (view === 't:justif') renderTable();
    const key = Skey(), d = await ask('run');
    JZ.busy = false;
    if (d.error) { JZ.err = d.error; } else { JZ.map = d.map; JZ.sum = d.sum || null; JZ.key = key; }
    renderRibbon(); if (view === 't:justif') renderTable();
  }
  async function pickSps() {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.sps,.SPS,.txt';
    inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return;
      try {
        if (!(window.BA && window.BA.sondages)) await new Promise((res, rej) => { const e = document.createElement('script'); e.src = base + 'outils/js/sondages.js?v=1'; e.onload = res; e.onerror = () => rej(new Error('lecteur de sondages indisponible')); document.head.appendChild(e); });
        const txt = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsText(f, 'windows-1252'); });
        const p = window.BA.sondages.parse(txt), sp = p.s || p;
        if (!sp.couches || !sp.couches.length) throw new Error('aucune couche de calcul ($$TVCC)');
        S.sps = sp; S.spsNom = f.name;
        recompute(true); openTable('justif'); runJustif();
      } catch (e) { alert('Sondage illisible : ' + e.message); }
    };
    inp.click();
  }
  /* ───────── Rapport géotechnique : lecture du PDF (texte + pages scannées) et extraction des sondages par l'assistant ───────── */
  const GEO = { busy: false, step: '', err: '' };
  const loadScript = (src, test) => (test() ? Promise.resolve() : new Promise((res, rej) => { const e = document.createElement('script'); e.src = src; e.onload = res; e.onerror = () => rej(new Error('module indisponible : ' + src)); document.head.appendChild(e); }));
  const loadSondages = () => loadScript(base + 'outils/js/sondages.js?v=1', () => window.BA && window.BA.sondages);
  const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
  function geoStep(t) { GEO.step = t; if (selId === 'geo') renderProps(); }
  async function pdfParts(file) {
    await loadScript(PDFJS + 'pdf.min.js', () => window.pdfjsLib);
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js';
    const doc = await window.pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    const parts = [], N = Math.min(doc.numPages, 80);
    const KW = /pressiom|sondage|forage|coupe|profondeur|EM\b|E\s*M|pl\*?|p\s*l|pf\b|nappe|lithol|recommand|fondation|ancrage/i;
    for (let i = 1; i <= N; i++) {
      geoStep('page ' + i + ' / ' + N);
      const pg = await doc.getPage(i);
      const tc = await pg.getTextContent();
      const txt = tc.items.map((it) => it.str + (it.hasEOL ? '\n' : ' ')).join('').replace(/[ \t]+/g, ' ').trim();
      if (txt.length > 40) parts.push({ type: 'text', page: i, text: txt.slice(0, 14000) });
      if (txt.length < 400 || (KW.test(txt) && /\d/.test(txt) && txt.length < 6000)) {
        const v = pg.getViewport({ scale: 1 }), k = Math.min(2.2, 1500 / Math.max(v.width, v.height)), vp = pg.getViewport({ scale: k });
        const cnv = document.createElement('canvas'); cnv.width = Math.round(vp.width); cnv.height = Math.round(vp.height);
        await pg.render({ canvasContext: cnv.getContext('2d'), viewport: vp }).promise;
        parts.push({ type: 'image', page: i, data: cnv.toDataURL('image/jpeg', 0.62).split(',')[1] });
      }
    }
    return { parts, pages: doc.numPages };
  }
  async function imageParts(file) {
    const url = URL.createObjectURL(file), img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
    const k = Math.min(1, 1600 / Math.max(img.width, img.height)), cnv = document.createElement('canvas');
    cnv.width = Math.round(img.width * k); cnv.height = Math.round(img.height * k);
    cnv.getContext('2d').drawImage(img, 0, 0, cnv.width, cnv.height); URL.revokeObjectURL(url);
    return { parts: [{ type: 'image', page: 1, data: cnv.toDataURL('image/jpeg', 0.7).split(',')[1] }], pages: 1 };
  }
  const normName = (s) => String(s || '').toUpperCase().replace(/[\s_\-–.]+/g, '');
  function mergeGeo(acc, r) {
    (r.sondages || []).forEach((d) => {
      if (!d || !d.sondage) return;
      let o = acc.sondages.find((x) => normName(x.sondage) === normName(d.sondage));
      if (!o) { o = { sondage: String(d.sondage), type: d.type || '', appui: d.appui || '', pk: null, z: 0, x: 0, y: 0, nappe: 0, fin: 0, lithologie: [], essais: [], plNet: !!d.plNet }; acc.sondages.push(o); }
      ['type', 'appui'].forEach((k) => { if (!o[k] && d[k]) o[k] = String(d[k]); });
      ['pk', 'z', 'x', 'y', 'nappe'].forEach((k) => { if ((o[k] == null || o[k] === 0) && Number.isFinite(+d[k]) && d[k] !== null && +d[k] !== 0) o[k] = +d[k]; });
      if (+d.fin > o.fin) o.fin = +d.fin;
      (d.lithologie || []).forEach((c) => { if (Number.isFinite(+c.z) && !o.lithologie.some((q) => Math.abs(q.z - c.z) < 0.05)) o.lithologie.push({ z: +c.z, desc: String(c.desc || '').slice(0, 80), nature: String(c.nature || '').slice(0, 1).toUpperCase() }); });
      (d.essais || []).forEach((e) => { if (Number.isFinite(+e.z) && +e.pl > 0 && +e.em > 0 && !o.essais.some((q) => Math.abs(q.z - e.z) < 0.05)) o.essais.push({ z: +e.z, pl: +e.pl, pf: +e.pf || 0, em: +e.em }); });
      if (d.plNet) o.plNet = true;
    });
    if (r.recommandations) acc.reco = (acc.reco ? acc.reco + '\n' : '') + String(r.recommandations).slice(0, 1500);
    acc.sondages.forEach((o) => { o.lithologie.sort((a, b) => a.z - b.z); o.essais.sort((a, b) => a.z - b.z); o.fin = Math.max(o.fin, ...o.essais.map((e) => e.z), ...o.lithologie.map((c) => c.z + 0.5)); });
    return acc;
  }
  async function pickGeoPdf() {
    if (GEO.busy) return;
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.pdf,application/pdf,image/*';
    inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return;
      GEO.busy = true; GEO.err = ''; geoStep('ouverture du document');
      try {
        await loadSondages();
        const { parts, pages } = /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name) ? await pdfParts(f) : await imageParts(f);
        if (!parts.length) throw new Error('document vide ou illisible');
        // lots de ≤ 3,5 Mo et ≤ 8 images par requête
        const lots = []; let cur = [], sz = 0, ni = 0;
        parts.forEach((p) => { const l = (p.data || p.text).length, im = p.type === 'image'; if (cur.length && (sz + l > 3.4e6 || (im && ni >= 8))) { lots.push(cur); cur = []; sz = 0; ni = 0; } cur.push(p); sz += l; if (im) ni++; });
        if (cur.length) lots.push(cur);
        const acc = { sondages: [], reco: '' };
        for (let k = 0; k < lots.length; k++) {
          geoStep('analyse par l’assistant ' + (k + 1) + ' / ' + lots.length + ' (' + pages + ' pages)');
          const r = await fetch(base + 'api/composer-geo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ nom: f.name, lot: k + 1, lots: lots.length, parts: lots[k], connus: acc.sondages.map((d) => d.sondage) }) });
          const j = await r.json().catch(() => ({}));
          if (!r.ok) throw new Error(j.error || (r.status === 404 || r.status === 501 ? 'lecture par l’assistant indisponible ici (fonction serveur absente)' : 'erreur ' + r.status));
          mergeGeo(acc, j);
        }
        if (!acc.sondages.length) throw new Error('aucun sondage reconnu dans ce document');
        // PK à partir de l'appui désigné
        acc.sondages.forEach((d) => {
          if (d.pk == null && d.appui) { const s = M.supports.find((x) => normName(x.id) === normName(d.appui)); if (s) d.pk = (S.trace.actif ? S.trace.pk0 : 0) + s.x; }
        });
        S.geo = { source: f.name, date: new Date().toISOString().slice(0, 10), sondages: acc.sondages, reco: acc.reco };
        const best = acc.sondages.find((d) => d.essais.length >= 3);
        if (best) { S.sps = geoToSps(best); S.spsNom = 'rapport : ' + best.sondage; }
        GEO.busy = false; GEO.step = '';
        S = C.normalize(S); selId = 'geo'; recompute(true);
      } catch (e) {
        GEO.busy = false; GEO.step = ''; GEO.err = 'Lecture du rapport : ' + e.message; renderProps();
      }
    };
    inp.click();
  }
  /* sondage extrait → format .sps (outils/js/sondages.js), couches de calcul par formation : pl, pf moyenne géométrique, EM harmonique */
  function geoToSps(d) {
    const B = window.BA && window.BA.sondages;
    const fin = +d.fin || 0, L = (d.lithologie || []).slice().sort((a, b) => a.z - b.z);
    if (!L.length || L[0].z > 0.01) L.unshift({ z: 0, desc: 'Terrain', nature: (L[0] && L[0].nature) || 'L' });
    const E = (d.essais || []).map((e) => ({ z: +e.z, ind: 0, pl: +e.pl, pf: +e.pf || +e.pl * 0.6, em: +e.em }));
    const st = (z1, z2) => { const X = E.filter((e) => e.z >= z1 - 1e-9 && e.z < z2 - 1e-9); if (!X.length) return null; const g = (k) => Math.exp(X.reduce((t, e) => t + Math.log(Math.max(e[k], 1e-6)), 0) / X.length); return { pl: g('pl'), pf: g('pf'), em: X.length / X.reduce((t, e) => t + 1 / e.em, 0) }; };
    const couches = [];
    L.forEach((c, k) => {
      const z2 = k + 1 < L.length ? L[k + 1].z : Math.max(fin, c.z + 0.5);
      const r = st(c.z, z2) || (couches.length ? null : st(c.z, Infinity));
      if (!r) return;
      const nat = 'ALSGCMRT'.includes(c.nature) && c.nature ? c.nature : 'L';
      const cat = B ? (B.categorieSuggeree(nat, r.pl) || {}).categorie || 'B' : 'B';
      const alpha = B && B.alphaSuggere ? B.alphaSuggere(nat, r.em / r.pl) : 0.5;
      couches.push({ z: couches.length ? c.z : 0, nom: String(c.desc || 'Couche').slice(0, 40), pl: +r.pl.toFixed(2), pf: +r.pf.toFixed(2), em: +r.em.toFixed(1), alpha: +(+alpha).toFixed(2), classe: nat + cat, gamma: NaN, phi: NaN, c: NaN });
    });
    return { entreprise: '', adresse: '', projet: S.projet.nom || '', ouvrage: d.appui || '', sondage: d.sondage, date: '', x: +d.x || 0, y: +d.y || 0, z: +d.z || 0, nappe: +d.nappe || 0, l9: [0, 0],
      lithologie: L.map((c) => ({ z: c.z, desc: c.desc })), fin, essais: E, remarques: ['Extrait automatiquement du rapport « ' + ((S.geo && S.geo.source) || '') + ' » — à vérifier.'], couches, finCouches: fin };
  }
  /* estimation de σ ELS d'une semelle : q'u = kp·ple* (kp = 0,8), σ = q'u / 3, ple* moyenne géométrique sur 1,5 B sous l'assise */
  function geoSigma(sp) {
    const E = (sp.essais || []).filter((e) => e.pl > 0); if (E.length < 2) return null;
    const Bm = (M.supports.find((x) => x.fo.mode === 'superficielle') || { fo: { B: 3 } }).fo.B || 3, D = Math.max(0.5, S.trace.couv || 1);
    const X = E.filter((e) => e.z >= D - 0.01 && e.z <= D + 1.5 * Bm + 0.01); const Y = X.length ? X : E.slice(0, 3);
    const ple = Math.exp(Y.reduce((t, e) => t + Math.log(e.pl), 0) / Y.length);
    return { ple, sig: Math.round(0.8 * ple / 3 * 100) / 100 };
  }
  async function openOT() {
    const w = window.open('about:blank', '_blank');
    const d = await ask('map');
    if (d.error || !d.map || !d.map.ok) { if (w) w.close(); alert(d.error || (d.map && d.map.why) || 'Transposition impossible'); return; }
    try { localStorage.setItem('ba-outils-ouvrages-types', JSON.stringify(d.map.s)); } catch (e) { /* stockage indisponible */ }
    if (w) w.location = base + 'outils/ouvrages-types.html'; else location.href = base + 'outils/ouvrages-types.html';
  }
  function tJustif() {
    const mp = JZ.map, sum = JZ.sum;
    const stale = sum && JZ.key !== Skey();
    const ST = (st) => st === 'ok' ? '<span class="jv ok">✓ vérifié</span>' : st === 'na' ? '<span class="jv na">—</span>' : '<span class="jv ko">✗ à reprendre</span>';
    const stepSt = (re) => { if (!sum) return ''; const v = sum.verdicts.filter((x) => re.test(x.partie)); return v.length ? (v.every((x) => x.statut === 'ok') ? 'ok' : 'ko') : ''; };
    const steps = [
      ['B', 'Tablier', 'flexion, sections, flèches', /^Tablier/],
      ['C', 'Réactions & efforts horizontaux', 'rigidités, retrait, ΔT, freinage', /Interaction|^Tablier/],
      ['C', 'Appareils d’appui', 'élastomère fretté', /Appareils/],
      ['D', 'Piles & culées', 'fûts, chevêtre, garde-grève, retours', /^(Pile|Culée)/],
      ['E', 'Stabilité & fondations', 'portance, décompression, glissement', /^Fondation/],
    ];
    let h = `<div class="jh"><div><h4>Justification de l’ouvrage <small>chaîne des modules de calcul — méthodologie KLE</small></h4>`;
    h += `<p class="jsub">${mp && mp.ok ? `Modèle de calcul : <b>${esc(mp.nom)}</b> · ${mp.s.regl === 'ec' ? 'Eurocodes (EN 1990, EN 1991-2, EN 1992)' : S.usage === 'rail' ? 'Livret 2.01 · BAEL 91' : 'Fascicule 61 titre II · BAEL 91 · Fasc. 62 titre V'}` : ''}</p></div>`;
    h += `<div class="jbt"><button type="button" class="pri" data-cmd="justifRun"${JZ.busy ? ' disabled' : ''}>${JZ.busy ? 'Calcul en cours…' : sum ? 'Relancer' : 'Lancer la justification'}</button>`
      + `<button type="button" data-cmd="sps">${S.sps ? 'Changer de sondage' : 'Importer un sondage .sps'}</button>`
      + (S.sps ? `<button type="button" data-cmd="spsDel" title="Revenir au sondage d’exemple">Retirer le sondage</button>` : '')
      + (mp && mp.ok ? `<button type="button" data-cmd="otOpen" title="Ouvrir l’ouvrage, pré-rempli, dans le module OUVRAGES TYPES (vues, plans, notes de chaque module)">Ouvrir dans OUVRAGES TYPES ↗</button>` : '') + '</div></div>';
    if (mp && !mp.ok) return h + `<div class="jmsg">${esc(mp.why)}</div>`;
    h += `<div class="jchain">${steps.map(([p, t, d, re], i) => `<div class="jst ${stepSt(re)}"><i>${p}</i><b>${t}</b><small>${d}</small></div>${i < steps.length - 1 ? '<span class="ja">→</span>' : ''}`).join('')}</div>`;
    if (JZ.busy) h += '<div class="jmsg"><span class="spin"></span> Calcul de la chaîne : tablier, efforts horizontaux, appareils d’appui, piles et culées, fondations…</div>';
    if (JZ.err) h += `<div class="jmsg ko">${esc(JZ.err)}</div>`;
    if (stale) h += '<div class="jmsg warn">L’ouvrage a changé depuis le dernier calcul. <button type="button" data-cmd="justifRun">Relancer</button></div>';
    if (mp && mp.notes.length) h += `<details class="jnotes" open><summary>Hypothèses de transposition (${mp.notes.length})</summary><ul>${mp.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></details>`;
    if (!sum) return h + (JZ.busy || JZ.err ? '' : '<div class="jmsg">Lancez la justification pour enchaîner les calculs sur l’ouvrage composé.</div>');
    h += `<h4>Verdicts <small>${sum.ok ? 'tout est vérifié' : sum.verdicts.filter((v) => v.statut !== 'ok').length + ' point(s) à reprendre'} · calcul ${fx(sum.ms / 1000, 1)} s${sum.sps ? ' · sondage ' + esc(S.sps ? S.spsNom || sum.sps : 'd’exemple') : ''}</small></h4>`;
    h += '<table class="t jt"><thead><tr><th class="l">Partie</th><th class="l">Statut</th><th class="l">Résultat</th></tr></thead><tbody>'
      + sum.verdicts.map((v) => `<tr class="${v.statut === 'ok' ? '' : 'kor'}"><td class="l">${esc(v.partie)}</td><td class="l">${ST(v.statut)}</td><td class="l">${esc(v.texte)}</td></tr>`).join('') + '</tbody></table>';
    if (sum.appareils.length) h += '<h4>Appareils d’appui <small>élastomère fretté, EN 1337-3 (module ÉLASTOMÈRES)</small></h4><table class="t"><thead><tr><th class="l">Ligne</th><th>Nombre</th><th class="l">Plaque a × b ; feuillets</th><th>Taux max</th><th class="l">Statut</th></tr></thead><tbody>'
      + sum.appareils.map((a) => `<tr><td class="l">${esc(a.nom)}</td><td>${a.n || ''}</td><td class="l">${a.plaque ? `${fx(a.plaque.a * 1000, 0)} × ${fx(a.plaque.b * 1000, 0)} mm ; ${a.plaque.n} × ${fx(a.plaque.ti * 1000, 0)} mm` : esc(a.app)}</td><td>${a.taux != null ? fx(a.taux, 2) : '—'}</td><td class="l">${ST(a.ok ? 'ok' : 'ko')}</td></tr>`).join('') + '</tbody></table>';
    if (sum.fond.length) h += '<h4>Fondations <small>Fascicule 62 titre V, sondage pressiométrique (module FONDATIONS)</small></h4><table class="t"><thead><tr><th class="l">Appui</th><th class="l">Type</th><th>B × L (m)</th><th>q’ref / q’adm ELS (MPa)</th><th>q’ref / q’adm ELU (MPa)</th><th>Décompression ELS</th><th class="l">Statut</th></tr></thead><tbody>'
      + sum.fond.map((f) => `<tr><td class="l">${esc(f.nom)}</td><td class="l">${f.type === 'pieux' ? 'pieux' : 'semelle'}</td><td>${fx(f.B, 2)} × ${fx(f.L, 2)}</td><td>${f.qref != null ? fx(f.qref, 3) + ' / ' + fx(f.qadm, 3) : '—'}</td><td>${f.qrefU != null ? fx(f.qrefU, 3) + ' / ' + fx(f.qadmU, 3) : '—'}</td><td>${f.decomp != null ? fx(f.decomp, 0) + ' %' : '—'}</td><td class="l">${f.err ? '<span class="jv ko">' + esc(f.err) + '</span>' : ST(f.ok ? 'ok' : 'ko')}</td></tr>`).join('') + '</tbody></table>';
    if (sum.joints.length) h += '<h4>Joints de chaussée <small>souffle (module HORIZONTAL)</small></h4><table class="t"><thead><tr><th class="l">Lieu</th><th>Ouverture max (mm)</th><th>Fermeture max (mm)</th></tr></thead><tbody>'
      + sum.joints.map((j) => `<tr><td class="l">${esc(j.lieu)}</td><td>${fx(j.ouv * 1000, 0)}</td><td>${fx(-j.ferm * 1000, 0)}</td></tr>`).join('') + '</tbody></table>';
    if (sum.metres) {
      const k = M.kpi, cb = sum.metres.beton, ca = sum.metres.aciers;
      const ec = (a, b) => (b > 0 ? (a / b - 1) * 100 : 0);
      h += '<h4>Quantités <small>avant-métré de la chaîne justifiée comparé à l’estimation du Composer</small></h4><table class="t"><thead><tr><th class="l">Poste</th><th>Composer (ratios)</th><th>Chaîne justifiée</th><th>Écart</th></tr></thead><tbody>'
        + `<tr><td class="l">Béton (m³)</td><td>${f0(k.beton)}</td><td>${f0(cb)}</td><td>${(ec(cb, k.beton) >= 0 ? '+' : '') + fx(ec(cb, k.beton), 0)} %</td></tr>`
        + `<tr><td class="l">Aciers passifs (t)</td><td>${fx(k.acier / 1000, 1)}</td><td>${fx(ca / 1000, 1)}</td><td>${(ec(ca, k.acier) >= 0 ? '+' : '') + fx(ec(ca, k.acier), 0)} %</td></tr>`
        + (sum.metres.poutrelles ? `<tr><td class="l">Poutrelles (t)</td><td>${fx((k.metal || 0) / 1000, 1)}</td><td>${fx(sum.metres.poutrelles / 1000, 1)}</td><td></td></tr>` : '')
        + '</tbody></table>';
    }
    if (sum.alertes.length) h += `<h4>Alertes des modules</h4><ul class="jal">${sum.alertes.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>`;
    return h;
  }

  /* ───────── Fenêtre de tableaux ───────── */
  function tAppuis() {
    let h = '<h4>Appuis <small>éléments et volumes</small></h4><table class="t"><thead><tr><th>Appui</th><th class="tx">Type</th><th>H (m)</th><th class="l">Éléments</th><th>Béton (m³)</th><th>N fondation (kN)</th></tr></thead><tbody>';
    M.supports.forEach((s) => {
      h += `<tr class="pick" data-pick="${s.id}"><td>${s.id}</td><td class="tx">${s.kind === 'culee' ? 'Culée ' + C.CULEES[s.geo.type].nom.toLowerCase() : 'Pile ' + C.PILES[s.geo.type].nom.toLowerCase()}</td><td>${fr(s.H, 2)}</td><td class="l">${s.geo.parts.map((p) => esc(p.des)).join(' ; ')}</td><td>${fx(s.geo.V, 1)}</td><td>${f0(s.N)}</td></tr>`;
    });
    h += '</tbody></table><h4>Fondations</h4><table class="t"><thead><tr><th>Appui</th><th class="tx">Mode</th><th class="l">Dimensions</th><th>Béton (m³)</th><th>Vérification (ELS)</th></tr></thead><tbody>';
    M.supports.forEach((s) => {
      const f = s.fo;
      const dims = f.mode === 'superficielle' ? 'Semelle ' + fr(f.B, 2) + ' × ' + fr(f.L, 2) + ' × ' + fr(f.e, 2) + ' m'
        : f.n + ' pieux Ø ' + fr(f.D, 2) + ' m (' + f.nr + ' × ' + f.m + '), L = ' + fr(f.Lp, 1) + ' m' + (f.e > 0 ? ' ; massif ' + fr(f.Lx, 2) + ' × ' + fr(f.Ly, 2) + ' × ' + fr(f.e, 2) + ' m' : ' ; pieux sous sommier');
      const ok = f.mode === 'superficielle' ? f.q / 1000 <= S.fond.sigma * 1.001 : f.Npieu <= f.Q * 1.001;
      const ver = f.mode === 'superficielle' ? 'q = ' + fr(f.q / 1000, 3) + ' ≤ ' + fr(S.fond.sigma, 2) + ' MPa' : fr(f.Npieu / 1000, 2) + ' ≤ ' + fr(f.Q / 1000, 2) + ' MN/pieu';
      h += `<tr class="pick" data-pick="${s.id}"><td>${s.id}</td><td class="tx">${f.mode === 'superficielle' ? 'Superficielle' : 'Pieux forés'}</td><td class="l">${dims}</td><td>${fx(f.V, 1)}</td><td class="${ok ? 'ok' : 'ko'}">${ver}</td></tr>`;
    });
    h += '</tbody></table><h4>Appareils d’appui <small>élastomère fretté, σ ≤ 15 MPa, T ≥ 2 ux</small></h4><table class="t"><thead><tr><th>Appui</th><th class="tx">Ligne</th><th>Nombre</th><th class="l">Appareil a × b ; n(t + e)</th><th>σ (MPa)</th><th>ux (mm)</th></tr></thead><tbody>';
    M.lines.forEach((l) => {
      const id = M.supports[l.j].id;
      h += `<tr class="pick" data-pick="${id}"><td>${id}</td><td class="mute">${l.side === 'C' ? 'unique' : l.side === 'G' ? 'gauche' : 'droite'}</td><td>${l.nb}</td><td class="l">${esc(l.app.des)}</td><td>${l.app.sigma ? fr(l.app.sigma, 1) : '—'}</td><td>${fr(l.ux, 0)}</td></tr>`;
    });
    h += '</tbody></table><h4>Joints de dilatation</h4><table class="t"><thead><tr><th>Appui</th><th class="l">Type</th><th>Souffle (mm)</th><th>Longueur (m)</th></tr></thead><tbody>'
      + M.joints.map((j) => `<tr><td>${j.lab}</td><td class="l">${esc(j.des)}</td><td>${j.W}</td><td>${fr(M.W, 2)}</td></tr>`).join('') + '</tbody></table>';
    return h;
  }
  function tMsg() {
    let h = '<h4>Messages <small>vérifications de cohérence et hypothèses</small></h4><ul class="msgl">';
    if (!M.warn.length) h += '<li class="o">Aucune alerte : composition dans les domaines d’emploi usuels.</li>';
    h += M.warn.map((w) => `<li class="w">${esc(w)}</li>`).join('') + M.notes.map((n) => `<li class="i">${esc(n)}</li>`).join('');
    return h + '</ul>';
  }
  /* ───────── Tableau « Efforts longitudinaux » (analyse EF) ───────── */
  function spanRO(i) {
    const an = M.an, sp = an.spans[i]; if (!sp) return '';
    let h = pRO('M ELU max (x = ' + fr(sp.xMax, 1) + ' m)', f0(sp.Melu) + ' kN·m') + pRO('M ELS car. max', f0(sp.Mels) + ' kN·m')
      + pRO('σ sup / σ inf (ELS, sans P)', fx(sp.sSup, 1) + ' / ' + fx(sp.sInf, 1) + ' MPa') + pRO('V ELU max', f0(sp.Vmax) + ' kN');
    if (an.des.kind === 'BA') h += pRO('Aciers inférieurs requis', fx(sp.As, 1) + ' cm²/m');
    if (an.des.kind === 'acier') h += pRO('σ acier inférieur (ELS)', f0(sp.sAcier) + ' MPa ≤ ' + an.des.fy);
    return h;
  }
  /* ───────── Groupes de pieux : transfert des appuis sur pieux vers le module HADÈS (hades.html) ─────────
   * géométrie des fondations, descente de charges estimée (G, Q), freinage réparti, sol tiré du sondage retenu. */
  function hadesOpen(id) {
    const sups = M.supports.filter((s) => s.fo && s.fo.mode === 'pieux' && s.fo.n > 0);
    if (!sups.length) { alert('Aucun appui fondé sur pieux : choisissez « Pieux forés » dans Appuis › Fondations.'); return; }
    const gB = (S.hyp && S.hyp.gammaB) || 25, cb = M.cb || { gG: 1.35, gQ: 1.6, els: 1.2 };
    const sd = S.geo && S.geo.sondages ? (S.geo.sondages.find((d) => S.spsNom === 'rapport : ' + d.sondage) || S.geo.sondages.find((d) => (d.essais || []).length >= 3)) : null;
    const appuis = sups.map((s) => {
      const fo = s.fo, D = fo.D, nb = fo.split ? fo.split.n : 1, nx = Math.max(1, fo.nr || 1), ny = Math.max(1, fo.m || Math.round(fo.n / nx / nb) || 1);
      const ex = nx > 1 ? Math.max(fo.s || 3 * D, ((fo.Lx || 0) - 2 * D) / (nx - 1)) : 0, ey = ny > 1 ? Math.max(fo.sy || fo.s || 3 * D, ((fo.Ly || 0) - 2 * D) / (ny - 1)) : 0;
      const e = fo.e || 1.5, Gb = (s.G + s.Gapp + gB * (fo.V || 0)) / nb, Q = s.Q / nb;
      const md = (M.modules || []).find((m) => s.j >= m.a && s.j <= m.b) || { a: 0, b: M.xs.length - 1, L: M.Ltot || 0 };
      const nSup = md.b - md.a + 1, Lm = md.L || 0;
      const Hfr = (S.reglement === 'EC' ? Math.min(900, Math.max(180, 0.6 * 2 * 300 + 0.10 * 9 * 3 * Lm)) : 300) / nSup / nb;
      const bras = (s.H || 0) + e;
      const G = [0, 0, Gb, 0, 0, 0], Qv = [0, 0, Q, 0, 0, 0], Qh = [Hfr, 0, 0, 0, -Hfr * bras, 0];
      const combos = C.hadesCombos({ G, Q: Qv, Qh, gG: cb.gG, gQ: cb.gQ, els: cb.els }).map((c) => Object.assign(c, { d: c.d.map((v) => Math.round(v * 10) / 10), i: c.i.map((v) => Math.round(v * 10) / 10) }));
      const qadm = ((S.fond && S.fond.qadm) || 2) * 1000, Qc = 1.4 * qadm, Qu = Qc / 0.6, Qtu = 0.4 * Qu;
      let sol = null;
      const avert = ['Descente de charges ESTIMÉE par le Composer (G, Q verticaux) et freinage ' + Math.round(Hfr) + ' kN appliqué en tête d’appui (bras ' + bras.toFixed(2).replace('.', ',') + ' m) : compléter les efforts horizontaux (vent, thermique, appareils d’appui) et les combinaisons sismiques.',
        'Capacités Qu, Qc, Qtu, Qtc déduites de Qadm = ' + (qadm / 1000).toFixed(2).replace('.', ',') + ' MN : à remplacer par la note de portance (fascicule 62-V).'];
      if (s.kind === 'culee') avert.push('Culée : ajouter la poussée des terres sur le mur de front et la semelle (efforts permanents horizontaux) et le poids des terres sur la semelle.');
      if (sd && (sd.essais || []).length) {
        const hf = e + 1.0, E = sd.essais.filter((t) => t.z > hf - 0.5).sort((a, b) => a.z - b.z);
        sol = E.map((t, i) => { const z0 = i ? (E[i - 1].z + t.z) / 2 - hf : 0, z1 = i < E.length - 1 ? (t.z + E[i + 1].z) / 2 - hf : Math.max(fo.Lp || 15, t.z - hf) + 5; const kv = Math.round(C.hadesKf(t.em * 1000, D, 0.5)); return { nom: 'z = ' + t.z.toFixed(1).replace('.', ',') + ' m', e: +Math.max(0.2, z1 - Math.max(0, z0)).toFixed(2), EM: t.em, alpha: 0.5, kv, ki: 2 * kv, ks: 2 * kv, pl: Math.round((t.pf || 0.6 * t.pl) * 1000) }; });
        avert.push('Sol tiré du sondage ' + sd.sondage + ' (EM, pf) avec α = 0,5 et tête des pieux à ' + hf.toFixed(1).replace('.', ',') + ' m sous le TN : ajuster α par couche et les modules sismiques.');
      }
      if (!sol || !sol.length) { sol = [{ nom: 'Couche 1', e: 3, kv: 20000, ki: 40000, ks: 40000, pl: 600 }, { nom: 'Couche 2', e: 30, kv: 80000, ki: 160000, ks: 160000, pl: 1500 }]; avert.push('Aucun essai pressiométrique retenu : stratigraphie par défaut à remplacer (rapport géotechnique).'); }
      return { id: s.id + (nb > 1 ? ' (massif 1/' + nb + ')' : ''), P: {
        nom: (S.projet && S.projet.ouvrage ? S.projet.ouvrage + ' — ' : '') + (s.kind === 'pile' ? 'Pile ' : 'Culée ') + s.id, D, L: fo.Lp || (S.fond && S.fond.long) || 15,
        fc: 20.84, fissure: true, fe: 500, enrob: 0.07, tete: 'encastre', pied: 'libre', pas: 1, nsub: 8,
        grille: { nx, ny, ex: +ex.toFixed(3), ey: +ey.toFixed(3), Lx: +(fo.Lx || ex * (nx - 1) + 2 * D).toFixed(2), Ly: +(fo.Ly || ey * (ny - 1) + 2 * D).toFixed(2) }, pieux: null,
        sol, cap: { Qu: Math.round(Qu), Qtu: Math.round(Qtu), Qc: Math.round(Qc), Qtc: Math.round(0.7 * Qtu) }, Gsn: 0, flecheLim: 25, pctMin: 1.0, combos, ref: null, avert,
      } };
    });
    const sel = Math.max(0, appuis.findIndex((a) => a.id.split(' ')[0] === id || a.id.split(' ')[0] === selId));
    try { localStorage.setItem('bas.hades.import', JSON.stringify({ ouvrage: slug(), appuis, sel })); } catch (e) { alert('Stockage local indisponible.'); return; }
    window.open('hades.html?import=1', '_blank');
  }

  function tEfforts() {
    const an = M.an;
    if (!an) return '<p class="hint">Analyse indisponible pour cette configuration.</p>';
    const sc = an.sec, d = an.des, idOf = (j) => M.supports[j].id;
    let h = `<p class="hint"><b>Modèle</b> : poutre ${M.cont ? 'continue sur ' + (M.xs.length) + ' appuis' : 'isostatique par travée'}, éléments finis de Bernoulli (maillage ${fx(an.hMax, 2)} m), lignes d’influence de M, V et R.<br>`
      + `<b>Trafic</b> : ${esc(an.TM.lab)}. <b>Combinaisons</b> : ${esc(M.cb.lab)}.<br>`
      + `<b>Section brute</b> (n = 6 pour l’acier) : B = ${fx(sc.A, 3)} m², I = ${fx(sc.I, 4)} m⁴, v = ${fx(sc.v, 3)} m, v′ = ${fx(sc.vp, 3)} m, ρ = ${fx(sc.rho, 3)}.</p>`;
    const extra = d.kind === 'BA' ? '<th>As inf (cm²/m)</th>' : d.kind === 'acier' ? '<th>σ acier (MPa)</th>' : '';
    h += '<h4>Travées <small>moments positifs (fibre inférieure tendue)</small></h4><table class="t"><thead><tr><th>Travée</th><th>L (m)</th><th>x Mmax (m)</th><th>M G</th><th>M Q</th><th>M ELS</th><th>M ELU</th><th>σ sup</th><th>σ inf</th>' + extra + '<th>V ELU max</th></tr></thead><tbody>';
    an.spans.forEach((sp) => {
      h += `<tr class="pick" data-pick="T${sp.i + 1}"><td>T${sp.i + 1}</td><td>${fx(sp.L, 2)}</td><td>${fx(sp.xMax, 2)}</td><td>${f0(sp.MG)}</td><td>${f0(sp.MQ)}</td><td>${f0(sp.Mels)}</td><td><b>${f0(sp.Melu)}</b></td><td>${fx(sp.sSup, 1)}</td><td class="${sp.sInf < 0 ? 'ko' : ''}">${fx(sp.sInf, 1)}</td>`
        + (d.kind === 'BA' ? `<td>${fx(sp.As, 1)}</td>` : d.kind === 'acier' ? `<td class="${sp.sAcier > d.fy ? 'ko' : 'ok'}">${f0(sp.sAcier)}</td>` : '') + `<td>${f0(sp.Vmax)}</td></tr>`;
    });
    h += '</tbody></table>';
    h += '<h4>Lignes d’appui <small>moments sur appuis et réactions — comparaison avec la descente de charges forfaitaire</small></h4><table class="t"><thead><tr><th>Appui</th><th>M G</th><th>M Q min</th><th>M ELS</th><th>M ELU</th>' + (d.kind === 'BA' ? '<th>As sup (cm²/m)</th>' : '') + '<th>R G</th><th>R Q</th><th>R ELU</th><th>R ELU forfait</th><th>Écart</th></tr></thead><tbody>';
    an.sups.forEach((s) => {
      const est = M.supports[s.j].elu, ec = (s.R.elu - est) / est * 100;
      h += `<tr class="pick" data-pick="${idOf(s.j)}"><td>${idOf(s.j)}</td><td>${f0(s.MG)}</td><td>${f0(s.MQ)}</td><td>${f0(s.Mels)}</td><td><b>${f0(s.Melu)}</b></td>` + (d.kind === 'BA' ? `<td>${fx(s.As, 1)}</td>` : '')
        + `<td>${f0(s.R.G)}</td><td>${f0(s.R.Qmax)}</td><td><b>${f0(s.R.elu)}</b></td><td class="mute">${f0(est)}</td><td class="mute">${ec >= 0 ? '+' : ''}${fx(ec, 1)} %</td></tr>`;
    });
    h += '</tbody></table>';
    if (an.prec) {
      const p = an.prec;
      h += `<h4>Précontrainte indicative</h4><p class="hint">Pour décomprimer la fibre inférieure sous ELS caractéristique dans la travée la plus sollicitée (T${p.span + 1}), avec une excentricité des câbles e = ${fx(p.e, 2)} m : `
        + `<b>P ≈ ${fx(p.P / 1000, 1)} MN</b>, soit environ <b>${p.nCables} câbles 12T15</b> (${fx(p.cable / 1000, 2)} MN par câble après pertes forfaitaires de 25 %). Valeur d’ordre de grandeur, à confirmer par le calcul de précontrainte (tracé, pertes, phasage).</p>`;
    }
    if (d.kind === 'BA') h += `<p class="hint">Aciers longitudinaux : As = M<sub>ELU</sub> / (0,9 d · f<sub>yd</sub>), d = ${fx(d.d, 2)} m, f<sub>yd</sub> = 435 MPa, répartis sur la largeur ${fx(M.W, 2)} m.</p>`;
    if (d.kind === 'acier') h += '<p class="hint">Contrainte dans l’acier inférieur ≈ n × contrainte de la section homogénéisée (n = 6, court terme), sans phasage de construction.</p>';
    return h;
  }

  /* ───────── Page « Hypothèses » (zone de saisie de toutes les hypothèses de calcul) ───────── */
  function tHyp() {
    const rail = S.usage === 'rail', H = S.hyp, cl = C.CLASSES_BETON.map((c) => [c, c]);
    const card = (t, rows, wide) => `<section class="hc${wide ? ' wide' : ''}"><h4>${t}</h4><table class="pg"><tbody>${rows}</tbody></table></section>`;
    const qAuto = S.reglement === 'EC' ? 3 : 1.5;
    let h = '<div class="hyp-head"><div><h3>Hypothèses de calcul</h3><p>Ces hypothèses alimentent le prédimensionnement, la descente de charges, l’analyse longitudinale, les métrés, la note PDF et le cartouche DXF.</p></div></div><div class="hgrid">';
    h += card('Règlement & trafic',
      pSel('Règlement de charges', 'reglement', rail ? [['EC', 'EN 1991-2 (LM71, SW/2)'], ['F61', 'UIC 71 / Livret 2.01']] : [['EC', 'Eurocodes — EN 1991-2 (LM1)'], ['F61', 'Fascicule 61 titre II (A, Bc)']])
      + (rail ? pNum('Coefficient α (LM71)', 'alpha', '') : pSel('Classe du pont', 'classe', [[1, '1re classe'], [2, '2e classe'], [3, '3e classe']]))
      + pNum('Charge sur trottoirs', 'hyp.qTrottoir', 'kN/m²', { val: H.qTrottoir || '', ph: fr(qAuto, 1) + ' (règl.)' })
      + pRO('Combinaisons', esc(M.cb.lab)) + pRO('Modèle retenu', esc(trafLabel()))
      + pSel('Béton armé (plans de ferraillage)', 'normeBA', [['EC2', 'Eurocode 2 — EN 1992'], ['BAEL', 'BAEL 91 révisé 99']]));
    h += card('Matériaux',
      pSel('Béton du tablier', 'hyp.betonTab', cl) + pSel('Béton des appuis', 'hyp.betonApp', cl) + pSel('Béton des fondations', 'hyp.betonFond', cl) + pSel('Béton des pieux', 'hyp.betonPieux', cl)
      + pTxt('Aciers passifs', 'hyp.acier') + pTxt('Précontrainte', 'hyp.precontrainte') + pSel('Acier de charpente', 'hyp.charpente', [['S355', 'S355'], ['S420', 'S420'], ['S460', 'S460']])
      + pNum('Enrobage tablier', 'hyp.enrobTab', 'cm') + pNum('Enrobage appuis', 'hyp.enrobApp', 'cm') + pNum('Enrobage fondations', 'hyp.enrobFond', 'cm'));
    h += card('Poids volumiques',
      pNum('Béton armé', 'hyp.gammaB', 'kN/m³') + pNum('Enrobés', 'hyp.gammaEnrobes', 'kN/m³') + pNum('Ballast', 'hyp.gammaBallast', 'kN/m³') + pNum('Remblai', 'hyp.gammaRemblai', 'kN/m³'));
    h += card('Déformations, appareils & durabilité',
      pNum('Variation de température ΔT', 'hyp.dT', '±°C') + pNum('Retrait + fluage', 'hyp.retrait', '‰×0,1')
      + pNum('Majoration excentrement appareils', 'hyp.kExc', '', { val: H.kExc || '', ph: 'auto (1,3 / 1,5)' })
      + pNum('Durée d’utilisation de projet', 'hyp.dureeVie', 'ans') + pTxt('Classes d’exposition', 'hyp.exposition'));
    h += card('Sol & fondations',
      pNum('σ admissible du sol (ELS)', 'fond.sigma', 'MPa') + pNum('Majoration semelles de culées', 'hyp.majCulees', '%')
      + pSel('Diamètre des pieux', 'fond.diam', [[0.6, 'Ø 0,60 m'], [0.8, 'Ø 0,80 m'], [1, 'Ø 1,00 m'], [1.2, 'Ø 1,20 m'], [1.5, 'Ø 1,50 m']])
      + pNum('Longueur des pieux', 'fond.long', 'm') + pNum('Charge admissible par pieu', 'fond.qadm', 'MN'));
    h += card('Séisme — RPOA 2005',
      pNum('Accélération de calcul a', 'hyp.seismeA', 'g') + pSel('Importance de l’ouvrage', 'hyp.seismeClasse', [['strategique', 'Stratégique'], ['important', 'Important'], ['courant', 'Courant']])
      + pNote('Enregistré dans la note ; non pris en compte dans ce prédimensionnement.'));
    h += card('Prix unitaires (' + esc(S.devise || 'MAD') + ' HT)', pTxt('Devise', 'devise') + Object.keys(C.PRIX).map((k) => pNum(esc(C.PRIX[k].des), 'prix.' + k, C.PRIX[k].u === '%' ? '%' : '/' + C.PRIX[k].u)).join(''), true);
    h += `<section class="hc wide"><h4>Hypothèses particulières</h4><textarea class="hnotes" data-k="hyp.notes" data-txt="1" rows="7" placeholder="Données du projet, contraintes de site, hypothèses du maître d’ouvrage, références géotechniques… Ce texte est repris tel quel dans la note PDF.">${esc(H.notes)}</textarea></section>`;
    return h + '</div>';
  }

  function renderTable() {
    const k = view.slice(2);
    const f = { justif: tJustif, hyp: tHyp, predim: tPredim, ddc: tDdc, efforts: tEfforts, appuis: tAppuis, metre: tMetre, msg: tMsg }[k];
    const box = $('#res'), st = box.scrollTop;
    box.innerHTML = f();
    box.scrollTop = st;
    $$('#res [data-pick]').forEach((r) => r.classList.toggle('selr', r.dataset.pick === selId));
  }

  /* ───────── Barre d'état ───────── */
  function renderStatus() {
    const k = M.kpi, rail = S.usage === 'rail', nW = M.warn.length;
    const reg = S.reglement === 'EC' ? (rail ? 'EN 1991-2 · LM71' : 'EN 1991-2 · LM1') : (rail ? 'UIC 71' : 'Fasc. 61 titre II');
    $('#status').innerHTML = `<span class="grow">${nW ? `<span class="w" data-cmd="tab" data-arg="msg" style="padding:0;border:none">⚠ ${nW} alerte${nW > 1 ? 's' : ''}</span>` : 'Prêt'}</span>`
      + `<span>Unités : <b>kN, m</b></span><span>${reg}</span><span>L <b>${fr(k.Ltot, 2)}</b> m</span><span>W <b>${fr(k.W, 2)}</b> m</span><span>h <b>${fr(k.h, 2)}</b> m</span>`
      + `<span>Béton <b>${f0(k.beton)}</b> m³</span><span>Aciers <b>${fx(k.acier / 1000, 1)}</b> t</span><span>Coût HT <b>${fx(k.total / 1e6, 2)}</b> M${esc(S.devise)} · ${f0(k.parM2)}/m²</span>`;
    $('#tbDoc').textContent = '— ' + (S.projet.nom || 'Ouvrage') + (S.projet.ouvrage ? ' (' + S.projet.ouvrage + ')' : '');
    document.title = (S.projet.nom ? S.projet.nom + ' — ' : '') + 'Bridge Composer — BridgeAI Studios';
  }

  /* ───────── Calcul et rendu d'ensemble ───────── */
  /* vue 3D : en tabliers jumelés traités comme deux ouvrages, les deux ponts côte à côte (chacun avec ses réglages) */
  function build3Dx() {
    if (!deux()) return C.build3DH ? C.build3DH(M) : C.build3D(M);
    const W = C.compute(S).W, j = S.tablier.joint || 0, Wh = (W - j) / 2, F = [], bx = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    ['G', 'D'].forEach((sd) => {
      let Mx; try { Mx = sd === side ? M : C.compute(C.ouvrageS(S, sd)); } catch (e) { return; }
      const m = C.build3D(Mx), dy = (sd === 'G' ? -1 : 1) * (Wh + j) / 2;
      m.faces.forEach((fc) => { fc.p = fc.p.map((q) => [q[0], q[1] + dy, q[2]]); if (sd !== side) fc.autre = true; F.push(fc); fc.p.forEach((q) => { for (let k = 0; k < 3; k++) { bx[k] = Math.min(bx[k], q[k]); bx[k + 3] = Math.max(bx[k + 3], q[k]); } }); });
    });
    return { faces: F, box: bx };
  }
  function recompute(full) {
    SVc = null;
    try { M = C.compute(deux() ? C.ouvrageS(S, side) : S); } catch (err) { console.error(err); return; }
    if (M.trace && !deux()) { S.piles.hauteurs = M.S.piles.hauteurs.slice(); S.culees.hauteurs = M.S.culees.hauteurs.slice(); S.biais = M.S.biais; }
    try { M.an = C.analyse(M); } catch (err) { console.error(err); M.an = null; }
    if (full !== 'nohist') pushHist();
    keepFocus(() => { renderTree(); renderProps(); renderRibbon(); renderView(); renderEditor(); renderPC(); });
    renderStatus();
    save();
    dosWatch(full !== 'nohist');
  }
  function select(id, o) {
    o = o || {};
    const v0 = view;
    selId = id; picked = true;
    if (id === 'hyp') { if (!openT.includes('hyp')) openT.push('hyp'); view = 't:hyp'; }
    const p = parentOf(id, treeModel());
    if (p) expanded.add(p);
    if (!o.keepView && id !== 'hyp' && view !== '3d' && view !== 'diag' && !view.startsWith('plan') && !view.startsWith('cof:')) {
      if (['section', 'profil', 'equip'].includes(id)) view = 'sec';
      else if (/^T\d+$/.test(id) || /^C\d+$/.test(id)) view = 'elev';
      else if (/^P\d+$/.test(id) && view === 'sec' && !$(`#svgHost [data-tag="${id}"]`)) view = 'elev';
      if (!isTable()) lastGraphic = view;
    }
    renderTree(); renderProps(); renderRibbon(); renderPC();
    if (o.pop !== false && !isTable()) { if (isEdId(id) && o.at !== undefined) openEditor(id); else openPop(o.at); }
    if (view !== v0) renderView(); else applySel();
    if (o.reveal) { const n = $(`#tree [data-node="${id}"]`); if (n) n.scrollIntoView({ block: 'nearest' }); }
  }

  /* ───────── Commandes ───────── */
  function setUsage(v) {
    if (v === S.usage) return;
    const D = C.defaults(v);
    S.usage = v; S.equip.retenue = D.equip.retenue; S.culees.dalleTransition = D.culees.dalleTransition; S.equip.gargouilles = D.equip.gargouilles;
    if (C.typeStatus(S.tablier.type, S.travees, v).k === 'hors') { S.tablier.type = D.tablier.type; S.tablier.continu = null; S.tablier.h = 0; }
    if (S.projet.nom === C.defaults(v === 'rail' ? 'route' : 'rail').projet.nom) S.projet.nom = D.projet.nom;
  }
  /* travées : « 30 + 35 + 30 », « 9×41,5 », « 30 3x35 30 » (virgule décimale admise) */
  function trvStr(tr) { const o = []; tr.forEach((L) => { const l = o[o.length - 1]; if (l && Math.abs(l[1] - L) < 1e-9) l[0]++; else o.push([1, L]); }); return o.map(([k, L]) => (k > 1 ? k + '×' : '') + fr(L, 2).replace(/,00$/, '')).join(' + '); }
  function trvParse(t) { const out = []; String(t || '').replace(/,/g, '.').split(/[+;\s]+/).filter(Boolean).forEach((x) => { const m = x.match(/^(\d+)\s*[x×*]\s*([\d.]+)$/i); if (m) for (let i = 0; i < Math.min(12, +m[1]); i++) out.push(+m[2]); else if (isFinite(+x) && +x > 0) out.push(+x); }); return out.slice(0, 12); }
  function setValue(k, v) {
    if (k === 'travees.all') { const tr = trvParse(v); if (!tr.length) return; const hp = S.piles.hauteurs; S.travees = tr; while (hp.length < tr.length - 1) hp.push(hp[hp.length - 1] || 6); hp.length = Math.max(0, tr.length - 1); SVc = null; return; }
    if (k === 'usage') return setUsage(v);
    if (k === 'tablier.modules' && !Array.isArray(v)) v = String(v || '').split(/[^0-9]+/).filter(Boolean).map(Number);
    SVc = null;
    if (deux() && /^(tablier|piles|culees|fond|profil)\./.test(k) && !['tablier.jumeaux', 'tablier.deux', 'tablier.joint'].includes(k)) {   // réglage propre au pont actif
      const key = side === 'G' ? 'gauche' : 'droit', o = S[key] = S[key] && typeof S[key] === 'object' ? S[key] : {};
      if (k === 'tablier.type') { setPath(o, 'tablier.type', v); setPath(o, 'tablier.h', 0); setPath(o, 'tablier.continu', null); return; }
      setPath(o, k, v); return;
    }
    if (k === 'tablier.type') { S.tablier.type = v; S.tablier.continu = null; S.tablier.h = 0; return; }
    setPath(S, k, v);
  }
  /* copie des réglages d'un pont sur l'autre (trottoirs permutés : le bord extérieur change de côté) */
  function dupliquer(from) {
    const a = from === 'G' ? 'gauche' : 'droit', b = from === 'G' ? 'droit' : 'gauche', c = JSON.parse(JSON.stringify(S[a] || {}));
    if (c.profil) { const t = c.profil.trottoirG; c.profil.trottoirG = c.profil.trottoirD; c.profil.trottoirD = t; Object.keys(c.profil).forEach((k) => c.profil[k] === undefined && delete c.profil[k]); }
    S[b] = c; SVc = null;
  }
  const slug = () => (S.projet.nom || 'ouvrage').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'ouvrage';
  function download(name, data, type) {
    const blob = new Blob([data], { type }), url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 500);
  }
  const today = () => new Date().toLocaleDateString('fr-FR');
  /* DXF de toutes les planches, telles qu'affichées (plan d'ensemble + plans de coffrage), calques KLE */
  function allDXF(each) {
    const sh = [], nP = C.sheetCount ? C.sheetCount(M, { format: S.format }) : 1;
    for (let k = 1; k <= nP; k++) sh.push({ name: 'Plan d’ensemble' + (nP > 1 ? ' — planche ' + k : ''), svg: withAnn(C.sheetSVG(M, { dims: showDims, format: S.format, tgap: S.tgap, planche: k, mise: miseOf('plan' + k) }), 'plan' + k) });
    if (C.coffrageList) C.coffrageList(M).forEach(([v, lab]) => sh.push({ name: lab, svg: withAnn(C.coffrageSVG(M, v.slice(4), { dims: showDims, format: S.format, tgap: S.tgap, mise: miseOf(v) }), v) }));
    return each ? sh.map((q) => ({ name: q.name, dxf: C.sheetsDXF([q]) })) : C.sheetsDXF(sh);
  }
  const saveJSON = () => download('composer-' + slug() + '.json', JSON.stringify({ app: 'BridgeAI Studios — Bridge Composer', version: 1, projet: S }, null, 2), 'application/json');

  function run(cmd, arg) {
    if (cmd === 'bpdeXls') return bpdeXls();
    if (cmd === 'bpdeReset') { S.bpde = {}; recompute(true); return; }
    const n = S.travees.length;
    switch (cmd) {
      case 'new':
        C.wizard(S, (ns) => {
          S = C.normalize(ns); SIG = null; UPD.clear(); selId = 'tablier'; expanded.clear(); ['tablier', 'travees', 'appuis'].forEach((k) => expanded.add(k));
          openT.length = 0; view = 'plan'; lastGraphic = 'plan';
          recompute(true); fitView();
        });
        return;
      case 'open': $('#fOpen').click(); return;
      case 'save': saveJSON(); return;
      case 'saveAs': saveAsDialog(); return;
      case 'nota': notaDialog(); return;
      case 'cartOrient': S.cartouche = Object.assign({}, S.cartouche, { orient: arg === 'h' ? 'h' : 'v' }); view = 'plan'; lastGraphic = 'plan'; break;
      case 'cartImg':
        if (S.cartouche && S.cartouche.img) { S.cartouche = Object.assign({}, S.cartouche, { img: '', nom: '' }); view = 'plan'; lastGraphic = 'plan'; break; }
        $('#fCart').click(); return;
      case 'pdf': buildPrint(); window.print(); return;
      case 'zipAll': dossierDialog(); return;
      case 'ferrPar': ferrParDialog(); return;
      case 'noteData': noteDataDialog(); return;
      case 'planXls': download((S.projet.code || codeDef()) + '-PLANNING-SUIVI-' + (S.projet.version || 'V01') + '.xlsx', planningXLSX(), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); return;
      case 'variantes': variantesDialog(); return;
      case 'optim': optimDialog(); return;
      case 'memoire': docWin('MÉMOIRE TECHNIQUE', memoireHTML(), true); return;
      case 'cctp': docWin('CAHIER DES CLAUSES TECHNIQUES PARTICULIÈRES', cctpHTML(), true); return;
      case 'bpde': docWin('BORDEREAU DES PRIX — DÉTAIL ESTIMATIF', bpdeHTML(), true); return;
      case 'iqoa': iqoaDialog(); return;
      case 'visa': visaDialog(); return;
      case 'conv': docWin('CONVENTIONS KLE', conventionsHTML(), false); return;
      case 'voix': voiceInput(); return;
      case 'tnImport': tnImport(); return;
      case 'tabGuide': tabGuide(); return;
      case 'nomImport': nomImport(); return;
      case 'noteCalc': { const w = window.open('', '_blank'); if (!w) { alert('Autorisez les fenêtres surgissantes pour ouvrir la note.'); return; } w.document.write(noteCalcHTML(true)); w.document.close(); return; }
      case 'faconXls': download((S.projet.code || codeDef()) + '-FACONNAGE-METRE-' + (S.projet.version || 'V01') + '.xlsx', faconXLSX(), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); return;
      case 'verif': verifDossier().then((r) => verifReport(r)); return;
      case 'consist': consistUI(); return;
      case 'sheetSvg': { const nP = C.sheetCount ? C.sheetCount(M, { format: S.format }) : 1; for (let k = 1; k <= nP; k++) setTimeout(() => download('plan-ensemble-' + slug() + (nP > 1 ? '-planche-' + k : '') + '.svg', '<?xml version="1.0" encoding="UTF-8"?>\n' + C.sheetSVG(M, { dims: showDims, format: S.format, tgap: S.tgap, planche: k, mise: miseOf('plan' + k) }), 'image/svg+xml'), 400 * (k - 1)); return; }
      case 'dxf': download('planches-' + slug() + '.dxf', allDXF(), 'application/dxf'); return;
      case 'ifc': download('maquette-' + slug() + '.ifc', C.buildIFC(M, { file: slug() }), 'application/x-step'); return;
      case 'hades': hadesOpen(arg); return;
      case 'home': location.href = 'index.html'; return;
      case 'usage': setUsage(arg); break;
      case 'deck': setValue('tablier.type', arg); break;
      case 'addSpan': if (n < 12) { S.travees.push(S.travees[n - 1] || 15); S.piles.hauteurs.push(S.piles.hauteurs[S.piles.hauteurs.length - 1] || 6); } break;
      case 'delSpan': if (n > 1) { S.travees.pop(); S.piles.hauteurs.pop(); } break;
      case 'insSpan': { const i = +arg; if (n < 12) { S.travees.splice(i + 1, 0, S.travees[i]); S.piles.hauteurs.splice(Math.min(i, S.piles.hauteurs.length), 0, S.piles.hauteurs[Math.min(i, S.piles.hauteurs.length - 1)] || 6); selId = 'T' + (i + 2); } break; }
      case 'rmSpan': { const i = +arg; if (n > 1) { S.travees.splice(i, 1); S.piles.hauteurs.splice(Math.min(i, S.piles.hauteurs.length - 1), 1); selId = 'travees'; } break; }
      case 'splitSpan': { const i = +arg; if (n < 12) { const L = S.travees[i]; S.travees.splice(i, 1, L / 2, L / 2); S.piles.hauteurs.splice(i, 0, S.piles.hauteurs[Math.min(i, S.piles.hauteurs.length - 1)] || S.culees.hauteurs[0] + 2); selId = 'P' + (i + 1); } break; }
      case 'rmPile': { const j = +arg; if (j >= 1 && j < n) { S.travees.splice(j - 1, 2, S.travees[j - 1] + S.travees[j]); S.piles.hauteurs.splice(j - 1, 1); selId = 'T' + j; } break; }
      case 'props': {
        if (arg && arg !== selId) select(arg, { keepView: true });
        const f = $('#props input[type=text]:not([disabled]), #props select'); if (f) { f.focus(); if (f.select) f.select(); }
        return;
      }
      case 'continu': setValue('tablier.continu', !SV().tablier.continu); break;
      case 'dalleC': setValue('tablier.dalleContinuite', !SV().tablier.dalleContinuite); break;
      case 'pile': setValue('piles.type', arg); break;
      case 'voile': setValue('piles.grp', +arg[0]); setValue('piles.face', arg[1]); break;
      case 'culee': setValue('culees.type', arg); break;
      case 'reg': S.reglement = arg; break;
      case 'retenue': S.equip.retenue = arg; break;
      case 'toggle': setValue(arg, !getPath(SV(), arg)); break;
      case 'fondP': setValue('fond.piles', arg); break;
      case 'fondC': setValue('fond.culees', arg); break;
      case 'tab': openTable(arg); return;
      case 'justif': openTable('justif'); if (!JZ.sum && !JZ.busy) runJustif(); return;
      case 'justifRun': runJustif(); return;
      case 'sps': pickSps(); return;
      case 'sel': select(arg, { reveal: true }); return;
      case 'pick': if (view !== 'plan') setView('plan'); select(arg, { keepView: true }); return;
      case 'dd': { const d = document.querySelector(`.dd[data-dd="${arg}"]`); const o = d && !d.classList.contains('open'); $$('.dd.open').forEach((x) => x.classList.remove('open')); if (o) { d.classList.add('open'); const r = d.firstElementChild.getBoundingClientRect(), m = d.querySelector('.ddm'); m.style.top = (r.bottom + 4) + 'px'; m.style.left = Math.max(6, Math.min(r.left, innerWidth - m.offsetWidth - 8)) + 'px'; } return; }
      case 'geoPdf': if (selId !== 'geo') select('geo', { reveal: true, keepView: true }); pickGeoPdf(); return;
      case 'geoDel': delete S.geo; if (/^rapport/.test(S.spsNom || '')) { delete S.sps; delete S.spsNom; } break;
      case 'geoUse': { const d = S.geo && S.geo.sondages[+arg]; if (!d) return; loadSondages().catch(() => null).then(() => { S.sps = geoToSps(d); S.spsNom = 'rapport : ' + d.sondage; S = C.normalize(S); recompute(true); }); return; }
      case 'geoSig': setValue('fond.sigma', +arg); break;
      case 'spsDel': delete S.sps; delete S.spsNom; break;
      case 'otOpen': openOT(); return;
      case 'diag': diagK = arg; setView('diag'); return;
      case 'closeT': closeTable(arg); return;
      case 'view': setView(arg); return;
      case 'navStep': navStep(+arg); return;
      case 'navAll': navAll(); return;
      case 'pcMin': pcMinSet(!pcMin); return;
      case 'trvAll': trvOpen = !trvOpen; renderPC(); return;
      case 'fit': fitView(); return;
      case 'pan': pan3 = !pan3; cv.classList.toggle('panmode', pan3); renderVtools(); if (view === '3d') syncPanel(); return;
      case 'wire': wire = !wire; if (view === '3d') { draw3D(); syncPanel(); } renderRibbon(); renderVtools(); return;
      case 'undo': undo(); return;
      case 'redo': redo(); return;
      case 'zin': zoomAt(1 / 1.25); return;
      case 'zout': zoomAt(1.25); return;
      case 'annBar': annBar(!ANN.on); return;
      case 'dims': showDims = !showDims; renderView(); renderRibbon(); renderVtools(); return;
      default: return;
    }
    S = C.normalize(S);
    recompute(true);
  }

  function renderVtools() {
    if (isTable()) { $('#vtools').innerHTML = ''; return; }
    if (view === 'diag') {
      $('#vtools').innerHTML = [['M', 'diagM', 'Moments'], ['V', 'diagV', 'Efforts tranchants'], ['S', 'diagS', 'Contraintes'], ['R', 'diagR', 'Réactions']]
        .map(([k, ic, t]) => `<button class="vt${diagK === k ? ' on' : ''}" data-cmd="diag" data-arg="${k}" title="${t}" aria-label="${t}">${ico(ic)}</button>`).join('');
      return;
    }
    const L = [['fit', 'Ajuster la vue (double-clic)'], ['zin', 'Zoom +'], ['zout', 'Zoom −']].concat(view === '3d' ? [['pan', 'Déplacer (pan) — sinon Maj + glisser ou bouton du milieu'], ['wire', 'Fil de fer']] : [['dims', 'Afficher les cotes']]);
    $('#vtools').innerHTML = L.map(([c, t]) => `<button class="vt${(c === 'dims' && showDims) || (c === 'wire' && wire) || (c === 'pan' && pan3) ? ' on' : ''}" data-cmd="${c}" title="${t}" aria-label="${t}">${ico(c)}</button>`).join('')
      + (view.startsWith('plan') || view.startsWith('cof:') ? `<button class="vt vta${ANN.on ? ' on' : ''}" data-cmd="annBar" title="Annoter la planche (texte, flèche, repère, cote libre)" aria-label="Annoter la planche">✎</button>` : '');
  }

  /* délégation des clics de commande (ruban, propriétés, outils de vue, barre d'état) */
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-cmd]');
    if (!b || b.disabled) return;
    if (b.dataset.cmd !== 'dd') $$('.dd.open').forEach((x) => x.classList.remove('open'));
    run(b.dataset.cmd, b.dataset.arg);
  });
  $('#menubar').addEventListener('click', (ev) => {
    const b = ev.target.closest('.mtab'); if (!b) return;
    menu = b.dataset.m;
    $$('#menubar .mtab').forEach((x) => x.classList.toggle('on', x === b));
    renderRibbon();
  });
  $('#res').addEventListener('click', (ev) => { const r = ev.target.closest('[data-pick]'); if (r) select(r.dataset.pick, { reveal: true }); });

  /* arborescence : clic, double-clic, clavier */
  const tree = $('#tree');
  tree.addEventListener('click', (ev) => {
    const tw = ev.target.closest('[data-tw]');
    if (tw && tw.dataset.tw) { const id = tw.dataset.tw; if (expanded.has(id)) expanded.delete(id); else expanded.add(id); renderTree(); return; }
    const n = ev.target.closest('[data-node]'); if (n) select(n.dataset.node);
  });
  tree.addEventListener('dblclick', (ev) => {
    const n = ev.target.closest('[data-node]'); if (!n) return;
    const id = n.dataset.node; if (expanded.has(id)) expanded.delete(id); else expanded.add(id); renderTree();
  });
  tree.addEventListener('keydown', (ev) => {
    const list = visibleNodes(), i = list.findIndex((x) => x.dataset.node === selId);
    const go = (j) => { if (list[j]) { select(list[j].dataset.node); const e = $(`#tree [data-node="${selId}"]`); if (e) e.focus(); } };
    if (ev.key === 'ArrowDown') { ev.preventDefault(); go(i + 1); }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); go(i - 1); }
    else if (ev.key === 'ArrowRight') { ev.preventDefault(); expanded.add(selId); renderTree(); const e = $(`#tree [data-node="${selId}"]`); if (e) e.focus(); }
    else if (ev.key === 'ArrowLeft') { ev.preventDefault(); if (expanded.has(selId)) { expanded.delete(selId); renderTree(); } else { const p = parentOf(selId, treeModel()); if (p) select(p); } const e = $(`#tree [data-node="${selId}"]`); if (e) e.focus(); }
  });

  /* saisie : propriétés et champs du ruban */
  let tm = null;
  const onInput = (ev) => {
    const el = ev.target;
    if (!el.dataset.k || el.dataset.sel || el.dataset.chk || el.dataset.k === 'travees.all') return;
    let v = el.value;
    if (!el.dataset.txt) { v = v.replace(',', '.').trim(); v = v === '' ? 0 : parseFloat(v); if (!Number.isFinite(v)) return; }
    setValue(el.dataset.k, v);
    clearTimeout(tm);
    tm = setTimeout(() => recompute(false), 250);
  };
  const onChange = (ev) => {
    const el = ev.target;
    if (!el.dataset.k) return;
    if (el.dataset.k === 'travees.all') { setValue('travees.all', el.value); S = C.normalize(S); recompute(true); return; }
    if (el.dataset.chk) setValue(el.dataset.k, el.checked);
    else if (el.dataset.sel) setValue(el.dataset.k, isNaN(+el.value) ? el.value : +el.value);
    else return;
    S = C.normalize(S);
    recompute(true);
  };
  const onBlur = (ev) => {
    if (rendering) return;
    const el = ev.target;
    if (!el.dataset || !el.dataset.k || el.dataset.txt || el.dataset.sel || el.dataset.chk) return;
    clearTimeout(tm);
    S = C.normalize(S);
    const v = getPath(SV(), el.dataset.k);
    el.value = ['tablier.h', 'profil.largeurForcee', 'hyp.kExc', 'hyp.qTrottoir'].includes(el.dataset.k) || /\.dim\./.test(el.dataset.k) ? (v ? show(v) : '') : show(v);
    recompute(false);
  };
  { const pc = $('#pc');
    pc.addEventListener('click', (ev) => { const gr = ev.target.closest('tr.grp.acc'); if (gr) { pcGrp[pcStep] = +gr.dataset.g; renderPC(); return; } const x = ev.target.closest('[data-pcx]'); if (!x) return; const [c, v] = x.dataset.pcx.split(':');
      if (c === 'fam') { setFamille(v); return; }
      if (c === 'step') { pcStep = v; renderPC(); pc.scrollTop = 0; return; }
      if (c === 'mod') {   // répartition en k modules de longueurs voisines
        const k = +v, tr = SV().travees, Lt = tr.reduce((a, b) => a + b, 0), cuts = []; let acc = 0;
        tr.forEach((L, i) => { acc += L; if (i < tr.length - 1 && cuts.length < k - 1 && acc >= Lt * (cuts.length + 1) / k - 1e-6) cuts.push(i + 1); });
        setValue('tablier.modules', cuts); recompute(true); return;
      }
      if (c === 'side') { side = v; saveUI('side', v); recompute('nohist'); } else if (c === 'dup') { dupliquer(v); recompute(true); } });
    pc.addEventListener('click', (ev) => { const r = ev.target.closest('[data-pcs]'); if (!r) return; const id = r.dataset.pcs; if (pcOpen.has(id)) pcOpen.delete(id); else pcOpen.add(id); select(id, { pop: false, keepView: true }); });
    pc.addEventListener('toggle', (ev) => { const d = ev.target; if (d.dataset && d.dataset.pc) { if (d.open) pcShut.delete(d.dataset.pc); else pcShut.add(d.dataset.pc); } }, true); }
  ['#props', '#ribbon', '#res', '#edIn', '#pc'].forEach((s) => {
    const r = $(s);
    r.addEventListener('input', onInput); r.addEventListener('change', onChange); r.addEventListener('focusout', onBlur);
    r.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.target.tagName === 'INPUT' && ev.target.dataset && ev.target.dataset.k) ev.target.blur(); });
  });
  $('#fOpen').addEventListener('change', (ev) => {
    const file = ev.target.files[0]; if (!file) return;
    const r = new FileReader();
    r.onload = () => {
      try { const o = JSON.parse(r.result); S = C.normalize(o.projet || o); SIG = null; UPD.clear(); selId = 'projet'; recompute(true); }
      catch (e) { alert('Fichier de projet illisible.'); }
      ev.target.value = '';
    };
    r.readAsText(file);
  });
  $('#fCart').addEventListener('change', (ev) => {
    const file = ev.target.files[0]; ev.target.value = ''; if (!file) return;
    if (!/^image\/(svg\+xml|png|jpeg|webp)$/.test(file.type)) { alert('Format non pris en charge : choisissez un fichier SVG, PNG ou JPG.'); return; }
    if (file.size > 2e6) { alert('Fichier trop lourd (2 Mo maximum) : allégez l’image du cartouche.'); return; }
    const r = new FileReader();
    r.onload = () => { S.cartouche = Object.assign({}, S.cartouche, { img: r.result, nom: file.name }); view = 'plan'; lastGraphic = 'plan'; recompute(true); };
    r.readAsDataURL(file);
  });

  /* ───────── Enregistrer sous : nom et format ───────── */
  const FORMATS = {
    json: { lab: 'Projet Bridge Composer', ext: '.json', mime: 'application/json', data: () => JSON.stringify({ app: 'BridgeAI Studios — Bridge Composer', version: 1, projet: S }, null, 2) },
    svg: { lab: 'Plan d’ensemble (vectoriel, au format de la planche)', ext: '.svg', mime: 'image/svg+xml', data: () => '<?xml version="1.0" encoding="UTF-8"?>\n' + C.sheetSVG(M, { dims: showDims, format: S.format, tgap: S.tgap, mise: miseOf('plan1') }) },
    dxf: { lab: 'Toutes les planches AutoCAD (calques KLE)', ext: '.dxf', mime: 'application/dxf', data: () => allDXF() },
    pdf: { lab: 'Note de prédimensionnement', ext: '.pdf', print: true },
  };
  async function saveAs(base, fmt) {
    const F = FORMATS[fmt], name = base + F.ext;
    if (F.print) { const t = document.title; document.title = base; buildPrint(); window.print(); setTimeout(() => { document.title = t; }, 1000); return; }
    const data = F.data();
    if (window.showSaveFilePicker) {
      try {
        const h = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: F.lab, accept: { [F.mime]: [F.ext] } }] });
        const w = await h.createWritable(); await w.write(new Blob([data], { type: F.mime })); await w.close(); return;
      } catch (e) { if (e && e.name === 'AbortError') return; }
    }
    download(name, data, F.mime);
  }
  function notaDialog() {
    if ($('.dlg-back')) return;
    const d = document.createElement('div'); d.className = 'dlg-back';
    d.innerHTML = `<form class="dlg" role="dialog" aria-modal="true" aria-label="Nota du plan"><h3>Nota du plan d’ensemble</h3>
      <label class="dl">Un point par ligne — numérotation automatique. Laissez vide pour ne pas afficher de nota.<textarea name="t" rows="8" spellcheck="true">${esc(S.nota || '')}</textarea></label>
      <footer><button type="button" data-x>Annuler</button><button type="submit" class="pri">Appliquer</button></footer></form>`;
    document.body.appendChild(d);
    const f = d.querySelector('form'), close = () => d.remove();
    f.t.focus();
    d.addEventListener('mousedown', (ev) => { if (ev.target === d) close(); });
    d.querySelector('[data-x]').addEventListener('click', close);
    f.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') close(); ev.stopPropagation(); });
    f.addEventListener('submit', (ev) => { ev.preventDefault(); S.nota = f.t.value.slice(0, 2000); close(); view = 'plan'; lastGraphic = 'plan'; recompute(true); });
  }
  function saveAsDialog() {
    if ($('.dlg-back')) return;
    const d = document.createElement('div'); d.className = 'dlg-back';
    d.innerHTML = `<form class="dlg" role="dialog" aria-modal="true" aria-label="Enregistrer sous"><h3>Enregistrer sous</h3>
      <label class="dl">Nom du fichier<input name="nom" value="${esc('composer-' + slug())}" spellcheck="false" required></label>
      <fieldset><legend>Format</legend>${Object.keys(FORMATS).map((k, i) => `<label class="dr"><input type="radio" name="fmt" value="${k}"${i ? '' : ' checked'}><span>${FORMATS[k].lab}<small>${FORMATS[k].ext}${FORMATS[k].print ? ' — via l’impression du navigateur' : ''}</small></span></label>`).join('')}</fieldset>
      <footer><button type="button" data-x>Annuler</button><button type="submit" class="pri">Enregistrer</button></footer></form>`;
    document.body.appendChild(d);
    const f = d.querySelector('form'), close = () => d.remove();
    f.nom.focus(); f.nom.select();
    d.addEventListener('mousedown', (ev) => { if (ev.target === d) close(); });
    d.querySelector('[data-x]').addEventListener('click', close);
    f.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') close(); ev.stopPropagation(); });
    f.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const base = (f.nom.value.trim() || 'composer-' + slug()).replace(/\.(json|svg|dxf|pdf)$/i, '').replace(/[\\/:*?"<>|]+/g, '-');
      const fmt = f.fmt.value; close(); saveAs(base, fmt);
    });
  }

  document.addEventListener('keydown', (ev) => {
    if ((ev.ctrlKey || ev.metaKey) && ev.shiftKey && ev.key.toLowerCase() === 's') { ev.preventDefault(); saveAsDialog(); return; }
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 's') { ev.preventDefault(); saveJSON(); }
  });

  /* séparateurs redimensionnables */
  function splitter(el, axis) {
    el.addEventListener('pointerdown', (ev) => {
      ev.preventDefault(); el.setPointerCapture(ev.pointerId);
      const r = document.documentElement, work = $('#work').getBoundingClientRect();
      const move = (e) => {
        if (axis === 'x') { const w = Math.min(560, Math.max(180, e.clientX - work.left)); r.style.setProperty('--tree-w', w + 'px'); }
        else { const w = Math.min(600, Math.max(220, work.right - e.clientX)); r.style.setProperty('--prop-w', w + 'px'); }
      };
      const up = () => {
        el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up);
        const cs = getComputedStyle(r);
        saveUI('tw', parseFloat(cs.getPropertyValue('--tree-w'))); saveUI('pw', parseFloat(cs.getPropertyValue('--prop-w')));
        renderView();
      };
      el.addEventListener('pointermove', move); el.addEventListener('pointerup', up);
    });
  }
  splitter($('#vsplit'), 'x'); splitter($('#psplit'), 'p');
  let rz = null;
  new ResizeObserver(() => { clearTimeout(rz); rz = setTimeout(() => { if (M && !isTable()) renderView(); }, 120); }).observe($('.stage'));


  /* ───────── Annuler / Rétablir ───────── */
  const undoS = [], redoS = [];
  let histCur = null, histT = 0;
  function pushHist() {
    const j = JSON.stringify(S);
    if (histCur === null) { histCur = j; return; }
    if (j === histCur) return;
    const now = Date.now();
    if (now - histT > 900 || !undoS.length) { undoS.push(histCur); if (undoS.length > 100) undoS.shift(); }
    histCur = j; histT = now; redoS.length = 0;
  }
  function undo() { if (!undoS.length) return; redoS.push(histCur); histCur = undoS.pop(); histT = 0; S = C.normalize(JSON.parse(histCur)); recompute('nohist'); }
  function redo() { if (!redoS.length) return; undoS.push(histCur); histCur = redoS.pop(); histT = 0; S = C.normalize(JSON.parse(histCur)); recompute('nohist'); }

  /* ───────── Menu contextuel (clic droit) ───────── */
  const cm = $('#cmenu');
  const H = (t) => ({ h: t });
  const it = (l, cmd, arg, o) => Object.assign({ l, cmd, arg }, o || {});
  function ctxItems(id) {
    const rail = S.usage === 'rail', T = C.TYPES[S.tablier.type], n = S.travees.length, L = [];
    const radio = (title, cmd, cur, opts) => { L.push(H(title)); opts.forEach(([v, l]) => L.push(it(l, cmd, v, { on: cur === v, radio: true }))); };
    const props = (x) => L.push(it('Propriétés', 'props', x, { ic: 'edit', kbd: 'Entrée' }));
    if (id === null && view === 'diag') {
      L.push(H('Diagramme'));
      [['M', 'Moments fléchissants', 'diagM'], ['V', 'Efforts tranchants', 'diagV'], ['S', 'Contraintes ELS', 'diagS'], ['R', 'Réactions', 'diagR']].forEach(([k, l, ic]) => L.push(it(l, 'diag', k, { on: diagK === k, radio: true, ic })));
      L.push('-'); L.push(it('Tableau des efforts', 'tab', 'efforts', { ic: 'efforts' }));
      return L;
    }
    if (id === null) {
      L.push(H('Vue')); L.push(it('Ajuster la vue', 'fit', null, { ic: 'fit' }));
      [['elev', 'Élévation', 'elev'], ['sec', 'Coupe transversale', 'sec'], ['3d', 'Vue 3D', 'v3d']].forEach(([v, l, ic]) => L.push(it(l, 'view', v, { on: view === v, radio: true, ic })));
      L.push('-'); if (view === '3d') L.push(it('Fil de fer', 'wire', null, { on: wire })); else L.push(it('Afficher les cotes', 'dims', null, { on: showDims }));
      L.push('-'); L.push(it('Exporter les planches DXF', 'dxf', null, { ic: 'dxf' }));
      return L;
    }
    if (/^T\d+$/.test(id)) {
      const i = +id.slice(1) - 1;
      L.push(H('Travée ' + (i + 1) + ' — ' + fr(S.travees[i], 2) + ' m'));
      L.push(it('Modifier la portée…', 'props', id, { ic: 'edit', kbd: 'Entrée' }));
      L.push(it('Diagramme des moments', 'diag', 'M', { ic: 'diagM' }));
      L.push(it('Dupliquer la travée', 'insSpan', i, { ic: 'dup', dis: n >= 12 }));
      L.push(it('Couper en deux (ajouter une pile)', 'splitSpan', i, { ic: 'addSpan', dis: n >= 12 }));
      L.push('-'); L.push(it('Supprimer la travée', 'rmSpan', i, { ic: 'del', dis: n <= 1, danger: true, kbd: 'Suppr' }));
      return L;
    }
    if (/^P\d+$/.test(id)) {
      const j = +id.slice(1);
      L.push(H('Pile ' + id)); props(id);
      radio('Type de pile (toutes)', 'pile', S.piles.type, Object.keys(C.PILES).map((k) => [k, C.PILES[k].nom]));
      radio('Fondation des piles', 'fondP', S.fond.piles, [['superficielle', 'Semelles'], ['pieux', 'Pieux forés']]);
      L.push('-'); L.push(it('Voir en coupe transversale', 'view', 'sec', { ic: 'sec' })); L.push(it('Réactions (diagramme)', 'diag', 'R', { ic: 'diagR' }));
      L.push(it('Supprimer la pile (fusionner les travées)', 'rmPile', j, { ic: 'del', danger: true, kbd: 'Suppr' }));
      return L;
    }
    if (/^C\d+$/.test(id)) {
      L.push(H('Culée ' + id)); props(id);
      radio('Type de culée (les deux)', 'culee', S.culees.type, Object.keys(C.CULEES).map((k) => [k, C.CULEES[k].nom]));
      radio('Fondation des culées', 'fondC', S.fond.culees, [['superficielle', 'Semelles'], ['pieux', 'Pieux forés']]);
      if (!rail) { L.push('-'); L.push(it('Dalles de transition', 'toggle', 'culees.dalleTransition', { on: S.culees.dalleTransition })); }
      return L;
    }
    if (['tablier', 'section', 'gperm'].includes(id)) {
      L.push(H('Tablier — ' + T.nom)); props(id);
      radio('Type de tablier', 'deck', S.tablier.type, C.TYPE_KEYS.map((k) => [k, C.TYPES[k].nom + ' — ' + C.TYPES[k].titre]));
      L.push('-'); L.push(it('Travées continues', 'continu', null, { on: M.cont, dis: !(T.iso && T.cont && n > 1) }));
      L.push(it('Voir la coupe transversale', 'view', 'sec', { ic: 'sec' })); L.push(it('Vue 3D', 'view', '3d', { ic: 'v3d' }));
      return L;
    }
    if (id === 'travees') {
      L.push(H('Travées')); props(id);
      L.push(it('Ajouter une travée', 'addSpan', null, { ic: 'addSpan', dis: n >= 12 })); L.push(it('Retirer la dernière travée', 'delSpan', null, { ic: 'delSpan', dis: n <= 1 }));
      return L;
    }
    if (id === 'appuis') {
      L.push(H('Appuis')); props(id);
      if (n > 1) radio('Type de piles', 'pile', S.piles.type, Object.keys(C.PILES).map((k) => [k, C.PILES[k].nom]));
      radio('Type de culées', 'culee', S.culees.type, Object.keys(C.CULEES).map((k) => [k, C.CULEES[k].nom]));
      if (n > 1) radio('Fondation des piles', 'fondP', S.fond.piles, [['superficielle', 'Semelles'], ['pieux', 'Pieux forés']]);
      radio('Fondation des culées', 'fondC', S.fond.culees, [['superficielle', 'Semelles'], ['pieux', 'Pieux forés']]);
      return L;
    }
    if (id === 'hyp') {
      L.push(H('Hypothèses')); L.push(it('Ouvrir les hypothèses', 'tab', 'hyp', { ic: 'predim' }));
      radio('Règlement', 'reg', S.reglement, rail ? [['EC', 'EN 1991-2'], ['F61', 'UIC 71 / Livret 2.01']] : [['EC', 'Eurocodes'], ['F61', 'Fascicule 61 titre II']]);
      return L;
    }
    if (id === 'profil') {
      L.push(H('Profil en travers')); props(id);
      radio('Usage', 'usage', S.usage, [['route', 'Pont-route'], ['rail', 'Pont-rail']]);
      return L;
    }
    if (/^r-/.test(id) || id === 'resultats') {
      L.push(H('Résultats'));
      Object.keys(TABLES).forEach((k) => L.push(it('Tableau : ' + TABLES[k], 'tab', k, { ic: k === 'hyp' ? 'predim' : k })));
      L.push('-'); L.push(it('Note de prédimensionnement (PDF)', 'pdf', null, { ic: 'pdf' }));
      return L;
    }
    if (id === 'projet') {
      L.push(H('Projet')); props(id);
      L.push(it('Enregistrer', 'save', null, { ic: 'save', kbd: 'Ctrl+S' })); L.push(it('Note PDF', 'pdf', null, { ic: 'pdf' })); L.push(it('Planches DXF', 'dxf', null, { ic: 'dxf' }));
      return L;
    }
    L.push(H({ equip: 'Équipements' }[id] || id)); props(id);
    return L;
  }
  function showMenu(id, x, y) {
    const L = ctxItems(id);
    cm.innerHTML = L.map((e) => {
      if (e === '-') return '<hr>';
      if (e.h) return `<div class="mh">${esc(e.h)}</div>`;
      const mark = e.on != null ? `<span class="ck">${e.on ? (e.radio ? '●' : '✓') : ''}</span>` : (e.ic ? ico(e.ic) : '<span class="ck"></span>');
      return `<button type="button" role="menuitem" class="${e.danger ? 'danger' : ''}" data-cmd="${e.cmd}"${e.arg != null ? ` data-arg="${esc(e.arg)}"` : ''}${e.dis ? ' disabled' : ''}>${mark}<span>${esc(e.l)}</span>${e.kbd ? `<kbd>${e.kbd}</kbd>` : ''}</button>`;
    }).join('');
    cm.hidden = false;
    const r = cm.getBoundingClientRect();
    cm.style.left = Math.max(4, Math.min(x, innerWidth - r.width - 4)) + 'px';
    cm.style.top = Math.max(4, Math.min(y, innerHeight - r.height - 4)) + 'px';
    const f = cm.querySelector('button:not(:disabled)'); if (f) f.focus();
  }
  const hideMenu = () => { cm.hidden = true; };
  document.addEventListener('pointerdown', (ev) => { if (!cm.hidden && !cm.contains(ev.target)) hideMenu(); }, true);
  cm.addEventListener('click', () => setTimeout(hideMenu, 0));
  cm.addEventListener('keydown', (ev) => {
    const bs = $$('#cmenu button:not(:disabled)'), i = bs.indexOf(document.activeElement);
    if (ev.key === 'ArrowDown') { ev.preventDefault(); (bs[i + 1] || bs[0]).focus(); }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); (bs[i - 1] || bs[bs.length - 1]).focus(); }
    else if (ev.key === 'Escape' || ev.key === 'Tab') { ev.preventDefault(); hideMenu(); }
  });
  window.addEventListener('blur', hideMenu);
  window.addEventListener('resize', hideMenu);

  $('#tree').addEventListener('contextmenu', (ev) => {
    const n = ev.target.closest('[data-node]'); if (!n) return;
    ev.preventDefault(); select(n.dataset.node); showMenu(n.dataset.node, ev.clientX, ev.clientY);
  });
  cv.addEventListener('contextmenu', (ev) => {
    ev.preventDefault(); drag = null;
    const t = ev.target.closest('[data-tag]');
    if (t) { select(t.dataset.tag, { reveal: true, keepView: true }); showMenu(t.dataset.tag, ev.clientX, ev.clientY); }
    else showMenu(null, ev.clientX, ev.clientY);
  });
  $('#res').addEventListener('contextmenu', (ev) => {
    const r = ev.target.closest('[data-pick]'); if (!r) return;
    ev.preventDefault(); select(r.dataset.pick, { keepView: true }); showMenu(r.dataset.pick, ev.clientX, ev.clientY);
  });
  /* clavier global : annuler, rétablir, supprimer, propriétés */
  document.addEventListener('keydown', (ev) => {
    const typing = /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName);
    const k = ev.key.toLowerCase();
    if ((ev.ctrlKey || ev.metaKey) && !typing && k === 'z' && !ev.shiftKey) { ev.preventDefault(); undo(); }
    else if ((ev.ctrlKey || ev.metaKey) && !typing && (k === 'y' || (k === 'z' && ev.shiftKey))) { ev.preventDefault(); redo(); }
    else if (!typing && cm.hidden && (ev.key === 'Delete' || ev.key === 'Suppr')) {
      if (/^T\d+$/.test(selId)) run('rmSpan', +selId.slice(1) - 1); else if (/^P\d+$/.test(selId)) run('rmPile', +selId.slice(1));
    } else if (!typing && cm.hidden && ev.key === 'Enter' && document.activeElement.closest && document.activeElement.closest('#tree')) { ev.preventDefault(); run('props', selId); }
    else if (ev.key === 'ContextMenu' || (ev.shiftKey && ev.key === 'F10')) {
      const n = $(`#tree [data-node="${selId}"]`); if (n) { ev.preventDefault(); const r = n.getBoundingClientRect(); showMenu(selId, r.left + 24, r.bottom); }
    }
  });

  /* ───────── Note de prédimensionnement (impression PDF) ───────── */
  /* ───────── Dossier complet en un clic : toutes les planches en PDF vectoriel (format A0 / A1 / A2 de chaque planche), DXF, métré, note, projet ───────── */
  const loadJS = (src) => new Promise((ok, ko) => { const e = document.createElement('script'); e.src = src; e.onload = ok; e.onerror = () => ko(new Error(src)); document.head.appendChild(e); });
  async function exportLibs() {
    if (!window.JSZip) await loadJS('vendor/jszip.min.js');
    if (!(window.jspdf && window.jspdf.jsPDF)) await loadJS('vendor/jspdf.umd.min.js');
    if (!window.svg2pdf) await loadJS('vendor/svg2pdf.umd.min.js');
  }
  const codeDef = () => { const o = (S.projet.code || S.projet.ouvrage || S.projet.nom || 'OA').normalize('NFD').replace(/[̀-ͯ]/g, ''); const m = o.match(/\b(?:OA|PS|PI|PK)\s*[\d+]+/i); return (m ? m[0] : o.split(/[^A-Za-z0-9]+/).filter(Boolean).slice(0, 2).map((w) => w.slice(0, 3)).join('')).toUpperCase().replace(/\s+/g, '').slice(0, 10) || 'OA'; };
  function dossierDialog() {
    if ($('.dlg-back')) return;
    const n = dosPieces().filter(([k]) => k !== 'note' && k !== 'metre').length;
    const d = document.createElement('div'); d.className = 'dlg-back';
    d.innerHTML = `<form class="dlg" role="dialog" aria-modal="true" aria-label="Dossier complet"><h3>Dossier complet</h3>
      <p class="dlgp">${n} planches en PDF vectoriel (chacune à son format), toutes les planches en DXF (calques KLE), le métré, la note de prédimensionnement et le projet, dans un seul fichier ZIP.</p>
      <label class="dl">Code de l’ouvrage (nom des fichiers)<input name="code" value="${esc(S.projet.code || codeDef())}" spellcheck="false" required></label>
      <label class="dl">Indice de version<input name="ver" value="${esc(S.projet.version || 'V01')}" spellcheck="false" required></label>
      <p class="dlgp ex">Exemple : <b>05-<span class="c"></span>-PILES-FERR-<span class="v"></span>.pdf</b></p>
      <footer><button type="button" data-x>Annuler</button><button type="submit" class="pri">Créer le ZIP</button></footer></form>`;
    document.body.appendChild(d);
    const f = d.querySelector('form'), close = () => d.remove(), ex = () => { d.querySelector('.ex .c').textContent = f.code.value.trim().toUpperCase(); d.querySelector('.ex .v').textContent = f.ver.value.trim().toUpperCase(); };
    ex(); f.addEventListener('input', ex); f.code.focus(); f.code.select();
    d.addEventListener('mousedown', (ev) => { if (ev.target === d) close(); }); d.querySelector('[data-x]').addEventListener('click', close);
    f.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') close(); ev.stopPropagation(); });
    f.addEventListener('submit', (ev) => { ev.preventDefault(); const code = f.code.value.trim().toUpperCase().replace(/[\\/:*?"<>|\s]+/g, '-'), ver = f.ver.value.trim().toUpperCase().replace(/[\\/:*?"<>|\s]+/g, '-'); S.projet.code = code; S.projet.version = ver; save(); close(); verifDossier().then((r) => { const nE = r.reduce((a, x) => a + x.items.filter((i) => i.k === 'err').length, 0); if (nE) verifReport(r, () => exportDossier(code, ver)); else exportDossier(code, ver); }); });
  }
  async function exportDossier(code, ver) {
    const ov = document.createElement('div'); ov.className = 'dlg-back'; ov.innerHTML = '<div class="dlg expb"><h3>Dossier complet</h3><p class="dlgp" id="expMsg">Chargement…</p><div class="expbar"><i id="expBar"></i></div></div>'; document.body.appendChild(ov);
    const msg = (t, k) => { ov.querySelector('#expMsg').textContent = t; if (k != null) ov.querySelector('#expBar').style.width = Math.round(k * 100) + '%'; };
    const pause = () => new Promise((r) => setTimeout(r, 0)), clean = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[’']/g, ' ').replace(/[^A-Za-z0-9+]+/g, ' ').trim().toUpperCase().replace(/\s+/g, ' ');
    try {
      await exportLibs();
      const zip = new window.JSZip(), J = window.jspdf.jsPDF, nP = C.sheetCount ? C.sheetCount(M, { format: S.format }) : 1, L = [], o = { dims: showDims, format: S.format, tgap: S.tgap };
      for (let k = 1; k <= nP; k++) L.push(['PLAN D ENSEMBLE' + (nP > 1 ? ' PL' + k : ''), () => withAnn(C.sheetSVG(M, Object.assign({ planche: k, mise: miseOf('plan' + k) }, o)), 'plan' + k)]);
      if (C.coffrageList) C.coffrageList(M).forEach(([v, l]) => L.push([clean(l.replace(/^Ferraillage\s+(.*)$/i, '$1 FERR').replace(/^Coffrage\s+(.*)$/i, '$1 COFF')), () => withAnn(C.coffrageSVG(M, v.slice(4), Object.assign({ mise: miseOf(v) }, o)), v)]));
      const host = document.createElement('div'); host.style.cssText = 'position:fixed;left:-99999px;top:0;width:10px;height:10px;overflow:hidden'; document.body.appendChild(host);
      for (let i = 0; i < L.length; i++) {
        const [t, mk] = L[i], nn = String(i + 1).padStart(2, '0'), name = `${nn}-${code}-${t.replace(/\s+/g, '-')}-${ver}`;
        msg('Planche ' + (i + 1) + ' / ' + L.length + ' : ' + t, i / (L.length + 3)); await pause();
        const svg = mk(); host.innerHTML = svg; const el = host.querySelector('svg'), vb = el.getAttribute('viewBox').split(/\s+/).map(Number), W = vb[2], H = vb[3];
        const doc = new J({ orientation: W >= H ? 'landscape' : 'portrait', unit: 'mm', format: [W, H], compress: true });
        await doc.svg(el, { x: 0, y: 0, width: W, height: H });
        doc.setProperties({ title: name, author: S.projet.bet || 'KLE Ingénierie', creator: 'BridgeAI Studios — Bridge Composer' });
        zip.file('Plans PDF/' + name + '.pdf', doc.output('arraybuffer'));
        zip.file('Plans SVG/' + name + '.svg', '<?xml version="1.0" encoding="UTF-8"?>\n' + svg);
      }
      host.remove();
      msg('Plans DXF…', L.length / (L.length + 3)); await pause();
      zip.file(`${code}-PLANS-${ver}.dxf`, allDXF()); allDXF(true).forEach((q) => zip.file('Plans DXF/' + q.name.replace(/[\\/:*?"<>|]/g, '-') + '.dxf', q.dxf));
      msg('Métré et note…', (L.length + 1) / (L.length + 3)); await pause();
      const css = [...document.querySelectorAll('style')].map((x) => x.textContent).join('\n');
      zip.file(`${code}-METRE-ESTIMATIF-${ver}.html`, `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${esc(code)} — Métré et estimation</title><style>${css}\nhtml,body{height:auto;overflow:auto;background:#fff}body{padding:20px}</style></head><body><div class="dock-b">${metreHTML()}</div></body></html>`);
      buildPrint();
      zip.file(`${code}-NOTE-PREDIMENSIONNEMENT-${ver}.html`, `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${esc(code)} — Note de prédimensionnement</title><style>${css}\n#print{display:block!important;max-width:190mm;margin:0 auto}html,body{height:auto;overflow:auto;background:#fff}</style></head><body><div id="print">${$('#print').innerHTML}</div><script>/* Imprimer en PDF : Ctrl+P */</script></body></html>`);
      try { zip.file(`${code}-FACONNAGE-METRE-${ver}.xlsx`, faconXLSX()); } catch (e) { console.error(e); }
      try { zip.file(`${code}-NOTE-CALCUL-FERRAILLAGE-${ver}.html`, noteCalcHTML(false)); } catch (e) { console.error(e); }
      try { zip.file(`${code}-PLANNING-SUIVI-${ver}.xlsx`, planningXLSX()); } catch (e) { console.error(e); }
      const docF = (t, b) => `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${esc(t)}</title><style>${DOC_CSS}</style></head><body><h1>${esc(t)}</h1><div class="sub">${esc(S.projet.ouvrage || S.projet.nom || '')} — ${esc(code)} ${esc(ver)} — ${today()}</div>${b}</body></html>`;
      try { zip.file(`Pièces écrites/${code}-MEMOIRE-TECHNIQUE-${ver}.html`, docF('MÉMOIRE TECHNIQUE', memoireHTML())); zip.file(`Pièces écrites/${code}-CCTP-${ver}.html`, docF('CAHIER DES CLAUSES TECHNIQUES PARTICULIÈRES', cctpHTML())); zip.file(`Pièces écrites/${code}-BPDE-${ver}.html`, docF('BORDEREAU DES PRIX — DÉTAIL ESTIMATIF', bpdeHTML())); } catch (e) { console.error(e); }
      zip.file(`${code}-PROJET-${ver}.json`, JSON.stringify({ app: 'BridgeAI Studios — Bridge Composer', version: 1, projet: S }, null, 2));
      msg('Compression…', (L.length + 2) / (L.length + 3)); await pause();
      const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
      const a = document.createElement('a'), url = URL.createObjectURL(blob); a.href = url; a.download = `${code}-DOSSIER-${ver}.zip`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1500);
      msg('Dossier prêt : ' + L.length + ' planches PDF, DXF, métré, note et projet.', 1); setTimeout(() => ov.remove(), 2200);
    } catch (err) { console.error(err); msg('Échec de la création du dossier : ' + (err && err.message || err)); ov.addEventListener('click', () => ov.remove()); }
  }
  /* ───────── Vérifications avant diffusion : chaque planche est rendue hors écran et contrôlée ───────── */
  const isYellow = (c) => { const m = /^#?([0-9a-f]{6})$/i.exec(c || ''); if (!m) return false; const v = parseInt(m[1], 16), r = (v >> 16) / 255, g = ((v >> 8) & 255) / 255, b = (v & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b); if (mx < 0.55 || mx - mn < 0.35 * mx) return false; let h = mx === r ? 60 * (((g - b) / (mx - mn)) % 6) : mx === g ? 60 * ((b - r) / (mx - mn) + 2) : 60 * ((r - g) / (mx - mn) + 4); if (h < 0) h += 360; return h >= 45 && h <= 68; };
  async function verifDossier() {
    const ov = document.createElement('div'); ov.className = 'dlg-back'; ov.innerHTML = '<div class="dlg expb"><h3>Vérification du dossier</h3><p class="dlgp" id="vMsg">…</p><div class="expbar"><i id="vBar"></i></div></div>'; document.body.appendChild(ov);
    const msg = (t, k) => { ov.querySelector('#vMsg').textContent = t; ov.querySelector('#vBar').style.width = Math.round(k * 100) + '%'; }, pause = () => new Promise((r) => setTimeout(r, 0));
    const host = document.createElement('div'); host.style.cssText = 'position:fixed;left:0;top:0;width:1189px;height:841px;visibility:hidden;pointer-events:none;z-index:-1'; document.body.appendChild(host);
    const nP = C.sheetCount ? C.sheetCount(M, { format: S.format }) : 1, o = { dims: true, format: S.format, tgap: S.tgap }, L = [];
    for (let k = 1; k <= nP; k++) L.push([k > 1 ? 'plan' + k : 'plan', 'Plan d’ensemble' + (nP > 1 ? ' — planche ' + k : ''), () => withAnn(C.sheetSVG(M, Object.assign({ planche: k, mise: miseOf('plan' + k) }, o)), 'plan' + k)]);
    if (C.coffrageList) C.coffrageList(M).forEach(([v, l]) => L.push([v, l, () => withAnn(C.coffrageSVG(M, v.slice(4), Object.assign({ mise: miseOf(v) }, o)), v)]));
    const out = [];
    try {
      for (let i = 0; i < L.length; i++) {
        const [v, lab, mk] = L[i], items = []; msg(lab, i / L.length); await pause();
        let svg; try { svg = mk(); } catch (e) { out.push({ v, lab, items: [{ k: 'err', t: 'La planche ne se calcule pas : ' + (e.message || e) }] }); continue; }
        host.innerHTML = svg; const root = host.querySelector('svg'); root.setAttribute('width', '1189'); root.setAttribute('height', '841');
        const vb = root.getAttribute('viewBox').split(/\s+/).map(Number), W = vb[2], H = vb[3], inv = root.getScreenCTM().inverse();
        const box = (el) => { let b; try { b = el.getBBox(); } catch (e) { return null; } if (!b || (!b.width && !b.height)) return null; const m = inv.multiply(el.getScreenCTM()), P = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]].map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]); return [Math.min(...P.map((p) => p[0])), Math.min(...P.map((p) => p[1])), Math.max(...P.map((p) => p[0])), Math.max(...P.map((p) => p[1]))]; };
        const FR = (() => { let f = [10, 10, W - 10, H - 10], ar = 0; root.querySelectorAll(':scope > rect, :scope > path').forEach((r) => { const b = box(r); if (b && (b[2] - b[0]) > 0.7 * W && (b[3] - b[1]) > 0.7 * H && (b[2] - b[0]) * (b[3] - b[1]) > ar && (b[2] - b[0]) < W - 1) { ar = (b[2] - b[0]) * (b[3] - b[1]); f = b; } }); return f; })();   // cadre de la planche
        const ovl = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
        const titleOf = (z, zb) => { let best = null, d0 = 1e9; TXT.forEach(([t, tb]) => { const dy = zb[1] - tb[3]; if (dy > -6 && dy < 18 && tb[0] < zb[2] && tb[2] > zb[0] && Math.abs(dy) < d0) { d0 = Math.abs(dy); best = t.textContent.trim(); } }); return best || ('vue ' + (z.dataset.vid || '')); };
        // 1. vues qui se chevauchent, ou qui empiètent sur la nomenclature, le NOTA, le cartouche ; vues hors du cadre
        const TXT = [...root.querySelectorAll('text')].filter((t) => !t.closest('svg.zone') && /[A-ZÉÈ]{4}/.test(t.textContent) && !/^ECH/i.test(t.textContent.trim())).map((t) => [t, box(t)]).filter((x) => x[1]);
        const Z = [...root.querySelectorAll('svg.zone')].map((z) => { const x = +z.getAttribute('x'), y = +z.getAttribute('y'), w = +z.getAttribute('width'), h = +z.getAttribute('height'); if (!(w > 0 && h > 0)) return null; const m = inv.multiply(z.parentNode.getScreenCTM()), P = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].map(([a, b]) => [m.a * a + m.c * b + m.e, m.b * a + m.d * b + m.f]), zb = [Math.min(...P.map((p) => p[0])), Math.min(...P.map((p) => p[1])), Math.max(...P.map((p) => p[0])), Math.max(...P.map((p) => p[1]))]; return { z, b: zb, t: titleOf(z, zb) }; }).filter(Boolean);   // cadre de la vue (zone réservée)
        const fixed = [['nomenclature', 'la nomenclature'], ['nota', 'le NOTA'], ['projet', 'le cartouche']].map(([t, l]) => { const g = root.querySelector(`[data-tag="${t}"]`); const b = g && box(g); return b && { b, t: l }; }).filter(Boolean);
        for (let a = 0; a < Z.length; a++) { for (let b2 = a + 1; b2 < Z.length; b2++) if (ovl(Z[a].b, Z[b2].b) > 40) items.push({ k: 'err', t: `« ${Z[a].t} » chevauche « ${Z[b2].t} »` });
          fixed.forEach((f) => { if (ovl(Z[a].b, f.b) > 40) items.push({ k: 'err', t: `« ${Z[a].t} » empiète sur ${f.t}` }); });
          const zb = Z[a].b; if (zb[0] < FR[0] - 1 || zb[1] < FR[1] - 1 || zb[2] > FR[2] + 1 || zb[3] > FR[3] + 1) items.push({ k: 'err', t: `« ${Z[a].t} » sort du cadre de la planche` }); }
        // 2. vues sans cote (plans de coffrage et d'ensemble)
        if (!FER_V[v]) Z.forEach((q) => { if (![...q.z.querySelectorAll('text')].some((t) => /^\s*[\d.,]+\s*$/.test(t.textContent) || /\d[.,]\d{2}/.test(t.textContent)) && !/3D|PERSPECTIVE|NOTA|DETAIL|DÉTAIL|SCHÉMA|SCHEMA/i.test(q.t)) items.push({ k: 'warn', t: `« ${q.t} » ne porte aucune cote` }); });
        // 3. cartouche : textes qui dépassent du cadre du cartouche
        { const g = root.querySelector('[data-tag="projet"]'); if (g) { let fr = null, ar = 0; g.querySelectorAll('rect').forEach((r) => { const b = box(r); if (b && (b[2] - b[0]) * (b[3] - b[1]) > ar) { ar = (b[2] - b[0]) * (b[3] - b[1]); fr = b; } });
          if (fr) g.querySelectorAll('text').forEach((t) => { const b = box(t); if (b && (b[0] < fr[0] - 0.5 || b[2] > fr[2] + 0.5)) items.push({ k: 'err', t: `Texte du cartouche qui dépasse : « ${t.textContent.trim().slice(0, 60)} »` }); }); } }
        // 4. hauteurs de texte (NF EN ISO 3098 : 1,8 mm au moins au tirage), hors croquis de façonnage
        { let nSmall = 0, hMin = 99; root.querySelectorAll('text').forEach((t) => { if (t.closest('[data-tag="nomenclature"] svg')) return; const fs = parseFloat(t.getAttribute('font-size')) || 0; if (!fs) return; const m = inv.multiply(t.getScreenCTM()), h = fs * Math.hypot(m.c, m.d) * 0.716; if (h > 0 && h < 1.7) { nSmall++; hMin = Math.min(hMin, h); } });
          if (nSmall) items.push({ k: 'warn', t: `${nSmall} texte${nSmall > 1 ? 's' : ''} de hauteur inférieure à 1,8 mm (mini ${hMin.toFixed(2).replace('.', ',')} mm) — illisible${nSmall > 1 ? 's' : ''} au tirage` }); }
        // 5. couleurs : jamais de jaune
        { const cols = new Set(); (svg.match(/(?:fill|stroke)(?:=|:)\s*"?#[0-9a-fA-F]{6}/g) || []).forEach((x) => cols.add(x.slice(-7))); const y = [...cols].filter(isYellow); if (y.length) items.push({ k: 'err', t: 'Couleur jaune utilisée (' + y.join(', ') + ')' }); }
        // 6. ferraillage : repères, diamètres, espacements, longueurs, enrobage au NOTA
        if (FER_V[v] && C[FER_V[v][1]]) { let q = null; try { q = C[FER_V[v][1]](M); } catch (e) { /* planche sans ferraillage */ }
          if (q && q.R) { const R = q.R, P = R.params || {}, drawn = new Set([...root.querySelectorAll('[data-bar]')].map((e) => e.dataset.bar));
            const tagT = new Set([...root.querySelectorAll('text')].map((t) => t.textContent.trim()));
            const miss = R.bars.filter((b) => b.user == null && !drawn.has(String(b.id)) && ![...tagT].some((t) => t === String(b.id))).map((b) => b.id);
            if (miss.length) items.push({ k: 'warn', t: 'Repères sans représentation ni bulle sur les vues : ' + miss.slice(0, 15).join(', ') + (miss.length > 15 ? '…' : '') });
            const rh = R.bars.filter((b) => b.rho > 0.03 + 1e-9).map((b) => b.id + ' (' + (b.rho * 100).toFixed(2).replace('.', ',') + ' %)'); if (rh.length) items.push({ k: 'err', t: 'Taux d’acier longitudinal des fûts supérieur à 3 % : ' + rh.join(', ') + ' — agrandir la section' });
            const h40 = R.bars.filter((b) => b.d >= 40).map((b) => b.id); if (h40.length) items.push({ k: 'err', t: 'HA40 (absent du marché marocain) : repères ' + h40.join(', ') });
            const espB = R.bars.filter((b) => b.kind === 'reparti' && b.esp > 0 && (b.esp < 0.07 - 1e-6 || b.esp > 0.30 + 1e-6)).map((b) => b.id + ' (e=' + b.esp.toFixed(3) + ')'); if (espB.length) items.push({ k: 'warn', t: 'Espacements hors 7 – 30 cm : ' + espB.join(', ') });
            conflits(R, FER_V[v][0]).forEach((t) => items.push({ k: 'warn', t }));
            const lmax = FER_V[v][0] === 'poutre' ? 40 : (P.lmax || 12), lng = (R.rows || []).filter((r) => r.L > lmax + 1e-6).map((r) => r.id + ' (' + r.L.toFixed(2) + ' m)'); if (lng.length) items.push({ k: 'warn', t: 'Barres plus longues que la longueur commerciale (' + lmax + ' m) : ' + lng.slice(0, 10).join(', ') });
            const nota = root.querySelector('[data-tag="nota"]'); if (!nota || !/enrobage/i.test(nota.textContent)) items.push({ k: 'err', t: 'Enrobage non précisé dans le NOTA' });
            if (!nota || !/(recouvrement|scellement|ancrage)/i.test(nota.textContent)) items.push({ k: 'warn', t: 'Longueur de recouvrement / scellement non précisée dans le NOTA (KLE : 50 Ø par défaut)' });
            const cs = ['cTab', 'cPoutre', 'cDT', 'cMR', 'cFut', 'cChev', 'cSem', 'cGG', 'cTerre'].filter((k) => P[k] > 0 && P[k] < 0.03 - 1e-6).map((k) => k + ' = ' + (P[k] * 100).toFixed(1) + ' cm'); if (cs.length) items.push({ k: 'warn', t: 'Enrobage inférieur à 3 cm : ' + cs.join(', ') });
          } }
        out.push({ v, lab, items });
      }
    } finally { host.remove(); ov.remove(); }
    return out;
  }
  /* Conflits d'armatures : espacement libre < max(1,5 Ø ; 2 cm), gaines / étriers dans l'âme et le talon, passage de l'aiguille vibrante */
  function conflits(R, key) {
    const out = [], c0 = ((S.ferrPar || {}).c || 0.03), Fb = window.FERR && window.FERR.barCount ? window.FERR.barCount : (b) => b.n || 0, lim = (d) => Math.max(1.5 * d, 20);
    const comps = R.comps && R.comps.length ? R.comps : [{ struct: R.struct, g: R.geom || {}, bars: R.bars }];
    comps.forEach((c) => { const g = c.g || {}, bs = c.bars || [];
      bs.filter((b) => b.kind === 'reparti' && b.esp > 0 && b.d).forEach((b) => { const de = b.d * Math.sqrt(b.kP || 1), cl = b.esp * 1000 - de; if (cl < lim(de) - 0.5) out.push('Repère ' + b.id + ' : espacement libre ' + Math.round(cl) + ' mm < ' + Math.round(lim(de)) + ' mm (HA' + b.d + ' e = ' + fr(b.esp, 3) + ')'); });
      if (c.struct === 'chev' && g.b) { const cad = bs.find((b) => /^Cadres|tri/.test(b.role || '')) || { d: 16 }; bs.filter((b) => /Aciers (supérieurs|inférieurs)/.test(b.role || '')).forEach((b) => { const n = b.perLit ? Math.max(...b.perLit) : Fb(b), cl = n > 1 ? ((g.b - 2 * c0) * 1000 - 2 * cad.d - n * b.d) / (n - 1) : 999; if (cl < lim(b.d) - 0.5) { const nl = Math.ceil(n * (b.d + lim(b.d)) / ((g.b - 2 * c0) * 1000 - 2 * cad.d + lim(b.d))); out.push('Repère ' + b.id + ' : ' + n + ' HA' + b.d + ' sur ' + fr(g.b, 2) + ' m → espacement libre ' + Math.round(Math.max(0, cl)) + ' mm en un lit ; à disposer en ' + nl + ' lits'); } }); }
      if (c.struct === 'fut' && g.D) { const L = bs.find((b) => /longitudinales/i.test(b.role || '')), ce = bs.find((b) => /Cerces|Cadres/.test(b.role || '')) || { d: 14 }; if (L) { const per = g.rect ? 2 * ((g.D - 2 * c0) + ((g.b || g.D) - 2 * c0)) : Math.PI * (g.D - 2 * c0 - 2 * ce.d / 1000), nb = Fb(L) / Math.max(1, L.kP || 1), de = L.d * Math.sqrt(L.kP || 1), cl = per * 1000 / Math.max(1, nb) - de; if (cl < lim(de) - 0.5) out.push('Fût — repère ' + L.id + ' : espacement libre des filants ' + Math.round(cl) + ' mm < ' + Math.round(lim(de)) + ' mm'); } }
      if (c.struct === 'dalle' || key === 'dalle') { const top = bs.filter((b) => /LIT[34]|supérieur/i.test(b.role || '') && b.esp > 0); top.forEach((b) => { if ((b.esp * 1000 - b.d) < 80) out.push('Repère ' + b.id + ' : maille supérieure trop serrée pour l’aiguille vibrante (vide < 80 mm) — prévoir des cheminées de vibration'); }); }
    });
    if (key === 'poutre' && R.geom && R.geom.cab) { const g = R.geom, et = (R.bars.find((b) => /tri/.test(b.role || '')) || { d: 12 }).d, cP = 0.03, dg = g.cab.dg * 1000;
      const ame = g.b0 * 1000 - 2 * cP * 1000 - 2 * et; if (ame < dg + 2 * 20) out.push('Poutre : âme de ' + Math.round(g.b0 * 1000) + ' mm — gaine Ø' + Math.round(dg) + ' + étriers HA' + et + ' : jeu ' + Math.round(ame - dg) + ' mm < 40 mm (passage du béton)');
      const nb = Math.max(...Object.values(g.cab.yM.reduce((a, y) => { a[y] = (a[y] || 0) + 1; return a; }, {}))), tal = g.bt * 1000 - 2 * cP * 1000 - 2 * et, need = nb * dg + (nb + 1) * Math.max(dg, 40); if (tal < need) out.push('Poutre : talon de ' + Math.round(g.bt * 1000) + ' mm — ' + nb + ' gaines Ø' + Math.round(dg) + ' côte à côte demandent ' + Math.round(need + 2 * cP * 1000 + 2 * et) + ' mm'); }
    return out;
  }
  function verifReport(res, onGo) {
    const nE = res.reduce((a, x) => a + x.items.filter((i) => i.k === 'err').length, 0), nW = res.reduce((a, x) => a + x.items.filter((i) => i.k === 'warn').length, 0);
    const d = document.createElement('div'); d.className = 'dlg-back';
    d.innerHTML = `<div class="dlg vrep" role="dialog" aria-modal="true" aria-label="Vérification du dossier"><h3>Vérification avant diffusion</h3>
      <p class="dlgp"><b>${res.length}</b> planches vérifiées — <span class="${nE ? 've' : 'vo'}">${nE} erreur${nE > 1 ? 's' : ''}</span>, <span class="${nW ? 'vw' : 'vo'}">${nW} avertissement${nW > 1 ? 's' : ''}</span>${onGo && nE ? ' — corrigez les erreurs ou exportez quand même.' : ''}</p>
      <div class="vlist">${res.map((x) => `<section><h5><span class="${x.items.some((i) => i.k === 'err') ? 've' : x.items.length ? 'vw' : 'vo'}">${x.items.some((i) => i.k === 'err') ? '✕' : x.items.length ? '!' : '✓'}</span>${esc(x.lab)}<button type="button" data-v="${x.v}">Ouvrir</button></h5>${x.items.map((i) => `<p class="${i.k === 'err' ? 've' : 'vw'}">${esc(i.t)}</p>`).join('')}</section>`).join('')}</div>
      <footer><button type="button" data-x>Fermer</button>${onGo ? '<button type="button" class="pri" data-go>Exporter quand même</button>' : ''}</footer></div>`;
    document.body.appendChild(d);
    d.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (ev.target === d || (b && b.dataset.x != null)) d.remove(); else if (b && b.dataset.v) { d.remove(); setView(b.dataset.v); } else if (b && b.dataset.go != null) { d.remove(); onGo(); } });
  }
  /* Questions du projeteur avant tout ferraillage : enrobages (élévations, fondations) et recouvrement — repris dans les calculs et le NOTA */
  let ferrAsked = false;
  function ferrParDialog(then) {
    if ($('.dlg-back')) return; ferrAsked = true;
    const f = S.ferrPar || { c: 0.03, cf: 0.05, recouv: 50 }, cm = (v) => String(Math.round(v * 1000) / 10).replace('.', ',');
    const d = document.createElement('div'); d.className = 'dlg-back';
    d.innerHTML = `<form class="dlg" role="dialog" aria-modal="true" aria-label="Enrobages et recouvrement"><h3>Avant le ferraillage</h3>
      <p class="dlgp">Comme pour votre projeteur : l’enrobage et la longueur de recouvrement à retenir. Ils sont appliqués à toutes les planches de ferraillage et écrits dans chaque NOTA.</p>
      <fieldset><legend>Enrobage des élévations</legend>${[[0.03, '3 cm (par défaut)'], [0.035, '3,5 cm'], [0.05, '5 cm (milieu très agressif, bord de mer)']].map(([v, l]) => `<label class="dr"><input type="radio" name="c" value="${v}"${Math.abs(f.c - v) < 1e-4 ? ' checked' : ''}><span>${l}</span></label>`).join('')}</fieldset>
      <label class="dl">Enrobage des fondations (cm)<input name="cf" inputmode="decimal" value="${cm(f.cf)}"></label>
      <fieldset><legend>Recouvrement / scellement</legend>${[[50, '50 Ø (par défaut)'], [40, '40 Ø'], [60, '60 Ø']].map(([v, l]) => `<label class="dr"><input type="radio" name="r" value="${v}"${f.recouv === v ? ' checked' : ''}><span>${l}</span></label>`).join('')}</fieldset>
      <footer><button type="button" data-x>Plus tard</button><button type="submit" class="pri">Appliquer au dossier</button></footer></form>`;
    document.body.appendChild(d);
    const fm = d.querySelector('form'), close = () => d.remove();
    d.querySelector('[data-x]').addEventListener('click', close);
    fm.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') close(); ev.stopPropagation(); });
    fm.addEventListener('submit', (ev) => { ev.preventDefault();
      const c = +(fm.querySelector('input[name=c]:checked') || { value: 0.03 }).value, cf = parseFloat(String(fm.cf.value).replace(',', '.')) / 100, r = +(fm.querySelector('input[name=r]:checked') || { value: 50 }).value;
      S.ferrPar = { c, cf: cf >= 0.02 && cf <= 0.12 ? cf : 0.05, recouv: r }; close();
      dosNext = { lab: 'Enrobages et recouvrement', txt: cm(c) + ' / ' + cm(S.ferrPar.cf) + ' cm, ' + r + ' Ø' }; S = C.normalize(S); recompute(true); if (then) then(); });
  }
  /* ───────── Quantités d'aciers et de béton tirées des planches de ferraillage ───────── */
  const ML_ = { 6: 0.222, 8: 0.395, 10: 0.617, 12: 0.888, 14: 1.208, 16: 1.578, 20: 2.466, 25: 3.854, 32: 6.313, 40: 9.864 };
  function ferrSets() {   // [{ v, lab, key, R }] pour chaque planche de ferraillage du dossier
    const out = []; if (!C.coffrageList) return out;
    C.coffrageList(M).forEach(([v, lab]) => { const fv = FER_V[v]; if (!fv || !C[fv[1]]) return; try { const q = C[fv[1]](M); if (q && q.R && q.R.rows) out.push({ v, lab, key: fv[0], R: q.R }); } catch (e) { /* planche indisponible */ } });
    return out;
  }
  const VOL = {   // volume (m³) et coffrage (m²) d'un élément, d'après la géométrie du calcul
    sem: (g) => [g.B * g.L * g.e, 2 * (g.B + g.L) * g.e],
    fut: (g) => (g.rect ? [g.D * (g.b || g.D) * g.H, 2 * (g.D + (g.b || g.D)) * g.H] : [Math.PI * g.D * g.D / 4 * g.H, Math.PI * g.D * g.H]),
    chev: (g) => [g.b * g.h * g.L, 2 * g.h * g.L + 2 * g.b * g.h + g.b * g.L],
    gg: (g) => [g.egg * g.hgg * g.Lgg + 0.3 * 0.3 * g.Lgg, 2 * g.hgg * g.Lgg],
    butee: (g) => [g.lb * g.bb * g.hb * (g.n || 1), 2 * (g.lb + g.bb) * g.hb * (g.n || 1)],
    boss: (g) => { const A = (g.Ab || g.a + 0.1) * (g.Bb || g.b + 0.1) * 0.15 * (g.n || 1); return [A, 2 * ((g.Ab || 0.4) + (g.Bb || 0.5)) * 0.15 * (g.n || 1)]; },
    pieu: (g) => [Math.PI * g.D * g.D / 4 * (g.Lp || 15), 0],
    dt: (g) => [g.Ld * g.B * g.e, 2 * (g.Ld + g.B) * g.e],
    mr: (g) => [g.L * (g.h + g.h2) / 2 * g.e, g.L * (g.h + g.h2)],
  };
  function elemQuant() {   // éléments : nombre, béton, coffrage, aciers, ratio
    const rows = [], sets = ferrSets();
    sets.forEach(({ lab, R, key }) => {
      const comps = R.comps || (R.struct && VOL[R.struct] ? [{ struct: R.struct, g: R.geom, bars: R.bars, grp: lab.replace(/^Ferraillage\s+/i, '') }] : null);
      if (!comps) return;
      comps.forEach((c) => { const f = VOL[c.struct]; if (!f || !c.g) return;
        const ids = new Set((c.bars || []).map((b) => String(b.id))), rr = R.rows.filter((r) => ids.has(String(r.barId))), kg = rr.reduce((a, r) => a + (r.masse || 0), 0);
        const nbE = rr.length ? Math.max(...rr.map((r) => r.nbElem || 1)) : 1, xN = !R.comps && nbE === 1 ? (c.g.nDT || c.g.nMR || 1) : 1, nb = nbE * xN, mu = c.mult || 1, [v, cf] = f(c.g);   // nomenclature d'un seul élément : × nombre d'éléments
        if (!(v > 0)) return;
        rows.push({ part: lab.replace(/^Ferraillage\s+/i, '').replace(/^./, (x) => x.toUpperCase()), el: c.grp || c.struct, nb: nb * mu, vol: v * nb * mu, coff: cf * nb * mu, kg: kg * xN }); });
    });
    // tablier : béton du métré, aciers des planches de ferraillage du tablier
    const tabV = (M.metres || []).filter((m) => m.u === 'm³' && /^1\./.test(m.code)).reduce((a, m) => a + m.q, 0), tabC = (M.metres || []).filter((m) => m.u === 'm²' && /^1\./.test(m.code) && /offrage/i.test(m.des)).reduce((a, m) => a + m.q, 0);
    const tabK = sets.filter((x) => ['dalle', 'poutre', 'hourdis', 'entretoise'].includes(x.key)).reduce((a, x) => { const g = x.R.geom || {}, k = x.key === 'poutre' ? (g.nP || 1) * (g.nT || 1) : x.key === 'entretoise' ? (g.nE || 1) : 1; return a + k * x.R.rows.reduce((b, r) => b + (r.masse || 0), 0); }, 0);   // nomenclature d'une poutre, d'une entretoise : × nombre
    if (tabV > 0 && tabK > 0) rows.unshift({ part: 'Tablier', el: M.T.famille === 'poutres' ? 'Poutres, hourdis, entretoises' : 'Dalle', nb: 1, vol: tabV, coff: tabC, kg: tabK });
    return rows;
  }
  function ratiosHTML() {
    const R = elemQuant(); if (!R.length) return '';
    const f = (v, d) => fx(v, d), tot = R.reduce((a, r) => [a[0] + r.vol, a[1] + r.coff, a[2] + r.kg], [0, 0, 0]);
    return `<h4 style="margin-top:18px">Béton, coffrage et aciers par élément <small>d’après les planches de ferraillage — ratio à comparer avec vos ratios habituels</small></h4><table class="t"><thead><tr><th class="l">Partie</th><th class="l">Élément</th><th>Nombre</th><th>Béton (m³)</th><th>Coffrage (m²)</th><th>Aciers (kg)</th><th>Ratio (kg/m³)</th></tr></thead><tbody>`
      + R.map((r) => `<tr><td class="l">${esc(r.part)}</td><td class="l">${esc(r.el)}</td><td>${r.nb}</td><td>${f(r.vol, 1)}</td><td>${f(r.coff, 0)}</td><td>${f(r.kg, 0)}</td><td><b>${f(r.kg / r.vol, 0)}</b></td></tr>`).join('')
      + `<tr><td class="l"><b>Total</b></td><td></td><td></td><td><b>${f(tot[0], 1)}</b></td><td><b>${f(tot[1], 0)}</b></td><td><b>${f(tot[2], 0)}</b></td><td><b>${f(tot[2] / tot[0], 0)}</b></td></tr></tbody></table>`;
  }
  /* commande en barres de 12 m : découpe par la méthode « première place, ordre décroissant » */
  function cutting(pieces, Lc) {
    const bins = []; pieces.slice().sort((a, b) => b - a).forEach((l) => { if (l > Lc + 1e-9) { bins.push(l); return; } let k = -1, best = Infinity; for (let i = 0; i < bins.length; i++) { const r = Lc - bins[i]; if (r >= l - 1e-9 && r - l < best) { best = r - l; k = i; } } if (k < 0) bins.push(l); else bins[k] += l; });
    const n = bins.reduce((a, u) => a + Math.max(1, Math.ceil(u / Lc - 1e-9)), 0), used = pieces.reduce((a, l) => a + l, 0);
    return { n, chute: Math.max(0, n * Lc - used) };
  }
  function faconXLSX() {
    const sets = ferrSets(), ST = { txt: 0, b: 1, n2: 2, n0: 3, b0: 4, hd: 5, b2: 6, ti: 8, it: 9, n3: 13, b3: 17 }, ouv = (S.projet.ouvrage || S.projet.nom || 'Ouvrage') + ' — ' + M.T.nom;
    const shp = (r) => (r.shape && r.shape.segs ? r.shape.segs.map((q) => String(q.l.toFixed(3)).replace(/0+$/, '').replace(/\.$/, '')).join(' / ') : '') + ((r.shape && r.shape.hooks || []).some((h) => h) ? ' (crochets ' + r.shape.hooks.join('° / ') + '°)' : '');
    // 1. façonnage
    const F1 = [[{ v: 'BORDEREAU DE FAÇONNAGE DES ACIERS', s: ST.ti }], [{ v: ouv, s: ST.it }], [], ['Planche', 'Repère', 'Type', 'Ø', 'Façonnage (m)', 'Mandrin (cm)', 'Nombre total', 'L unitaire (m)', 'L totale (m)', 'Masse (kg)'].map((v) => ({ v, s: ST.hd }))];
    const pieces = {}; let r0 = F1.length + 1;
    sets.forEach(({ lab, R }) => R.rows.forEach((r) => { const rr = F1.length + 1;
      F1.push([lab.replace(/^Ferraillage\s+/i, ''), String(r.id), r.type || 'HA', { v: r.d, s: ST.n0 }, shp(r), r.D ? { v: Math.round(r.D * 1000) / 10, s: ST.n2 } : '', { v: r.total, s: ST.n0 }, { v: r.L, s: ST.n3 }, { f: `G${rr}*H${rr}`, v: r.Ltot, s: ST.n2 }, { f: `I${rr}*${ML_[r.d] || 0}`, v: r.masse, s: ST.n2 }]);
      const k = (r.type || 'HA') + r.d; (pieces[k] = pieces[k] || { d: r.d, t: r.type || 'HA', L: [] }); for (let i = 0; i < Math.min(r.total, 20000); i++) pieces[k].L.push(r.L); }));
    const rN = F1.length; F1.push([{ v: 'TOTAL', s: ST.b }, '', '', '', '', '', '', '', { f: `SUM(I${r0}:I${rN})`, s: ST.b2 }, { f: `SUM(J${r0}:J${rN})`, s: ST.b2 }]);
    // 2. récapitulatif par Ø et commande en barres de 12 m
    const F2 = [[{ v: 'RÉCAPITULATIF PAR DIAMÈTRE ET COMMANDE EN BARRES DE 12 m', s: ST.ti }], [{ v: ouv + ' — découpe optimisée (méthode « première place, ordre décroissant »), sans chute réutilisée', s: ST.it }], [],
      ['Type', 'Ø', 'Masse linéique (kg/m)', 'L totale (m)', 'Masse (kg)', 'Barres de 12 m à commander', 'Masse commandée (kg)', 'Chute (m)', 'Taux de chute'].map((v) => ({ v, s: ST.hd }))];
    const q0 = F2.length + 1;
    Object.keys(pieces).sort((a, b) => pieces[a].d - pieces[b].d).forEach((k) => { const P = pieces[k], cu = cutting(P.L, 12), rr = F2.length + 1, Lt = P.L.reduce((a, l) => a + l, 0);
      F2.push([P.t, { v: P.d, s: ST.n0 }, { v: ML_[P.d] || 0, s: ST.n3 }, { f: `SUMIFS('Façonnage'!I:I,'Façonnage'!D:D,B${rr},'Façonnage'!C:C,A${rr})`, v: Lt, s: ST.n2 }, { f: `D${rr}*C${rr}`, v: Lt * (ML_[P.d] || 0), s: ST.n2 }, { v: cu.n, s: ST.n0 }, { f: `F${rr}*12*C${rr}`, v: cu.n * 12 * (ML_[P.d] || 0), s: ST.n2 }, { f: `F${rr}*12-D${rr}`, v: cu.chute, s: ST.n2 }, { f: `IF(F${rr}>0,H${rr}/(F${rr}*12),0)`, v: cu.chute / Math.max(1, cu.n * 12), s: 12 }]); });
    const qN = F2.length; F2.push([{ v: 'TOTAL', s: ST.b }, '', '', { f: `SUM(D${q0}:D${qN})`, s: ST.b2 }, { f: `SUM(E${q0}:E${qN})`, s: ST.b2 }, { f: `SUM(F${q0}:F${qN})`, s: ST.b0 }, { f: `SUM(G${q0}:G${qN})`, s: ST.b2 }, { f: `SUM(H${q0}:H${qN})`, s: ST.b2 }, '']);
    // 3. métré béton par élément
    const E = elemQuant(), F3 = [[{ v: 'BÉTON, COFFRAGE ET ACIERS PAR ÉLÉMENT', s: ST.ti }], [{ v: ouv, s: ST.it }], [], ['Partie', 'Élément', 'Nombre', 'Béton (m³)', 'Coffrage (m²)', 'Aciers (kg)', 'Ratio (kg/m³)', 'Ratio habituel KLE (à saisir)'].map((v) => ({ v, s: ST.hd }))];
    const e0 = F3.length + 1; E.forEach((r) => { const rr = F3.length + 1; F3.push([r.part, r.el, { v: r.nb, s: ST.n0 }, { v: r.vol, s: ST.n2 }, { v: r.coff, s: ST.n2 }, { v: r.kg, s: ST.n0 }, { f: `IF(D${rr}>0,F${rr}/D${rr},0)`, v: r.kg / r.vol, s: ST.n0 }, '']); });
    const eN = F3.length; F3.push([{ v: 'TOTAL', s: ST.b }, '', '', { f: `SUM(D${e0}:D${eN})`, s: ST.b2 }, { f: `SUM(E${e0}:E${eN})`, s: ST.b2 }, { f: `SUM(F${e0}:F${eN})`, s: ST.b0 }, { f: `IF(D${eN + 1}>0,F${eN + 1}/D${eN + 1},0)`, s: ST.b0 }, '']);
    return C.xlsxWorkbook([
      { name: 'Façonnage', rows: F1, cols: [20, 8, 6, 5, 34, 9, 10, 11, 12, 12], freeze: 4, landscape: true, active: true },
      { name: 'Commande 12 m', rows: F2, cols: [7, 6, 10, 12, 12, 14, 14, 10, 10], freeze: 4, landscape: true },
      { name: 'Béton par élément', rows: F3, cols: [14, 30, 9, 12, 12, 12, 12, 16], freeze: 4, landscape: true },
    ]);
  }
  /* ───────── Note de calcul — justification du ferraillage : présentation KLE (étapes, formules aérées, tirets, références SETRA / EC2),
     courbe enveloppe des moments sur tout l'ouvrage (sans remplissage), sections de précontrainte en mm² ───────── */
  function noteCalcHTML(autoPrint) {
    const n2 = (v, d) => (v == null || !isFinite(v) ? '—' : (+v).toFixed(d == null ? 2 : d).replace('.', ',')), H = S.hyp || {}, fyk = 500, gs = 1.15, fyd = fyk / gs;
    const fck = (t) => +((String(t || '').match(/C(\d+)/) || [0, 30])[1]), ec2 = S.normeBA !== 'BAEL';
    const eq = (l, r) => `<div class="eq"><span class="l">${l}</span> = <span class="r">${r}</span></div>`, fr_ = (a, b) => `<span class="fr"><span>${a}</span><span>${b}</span></span>`;
    const step = (t, body) => `<div class="st"><h4>${t}</h4>${body}</div>`, ul = (L) => '<ul>' + L.map((x) => '<li>' + x + '</li>').join('') + '</ul>';
    const sets = ferrSets(), get = (k) => sets.find((x) => x.key === k), asB = (b) => b ? (b.kind === 'reparti' || b.kind === 'filant') && b.esp > 0 ? Math.PI * b.d * b.d / 4 / b.esp / 100 : Math.PI * b.d * b.d / 4 * (b.count || 0) / 100 : 0;   // cm² (par m, ou total)
    const lab = (b) => b ? (b.kind === 'reparti' || b.kind === 'filant') && b.esp > 0 ? 'HA' + b.d + ' e = ' + n2(b.esp, 3) + ' m' : (b.count || '') + ' HA' + b.d : '—';
    const fp = S.ferrPar || { c: (H.enrobApp || 4) / 100, cf: (H.enrobFond || 5) / 100, recouv: 50 };
    let h = '', sec = 0;
    const T = (t) => `<h2>${++sec}. ${t}</h2>`;
    // 1. hypothèses
    h += T('Hypothèses') + ul(['Règlement : ' + (ec2 ? 'NF EN 1992-1-1 et NF EN 1992-2 (Eurocode 2) et annexes nationales' : 'BAEL 91 révisé 99 (Fascicule 62 titre I section I)') + ' ; conception des appuis selon le guide SETRA PP73 ; ponts-dalles selon le guide SETRA PSI-DA / PSI-DP.',
      'Béton du tablier : ' + (H.betonTab || 'C35/45') + ' ; appuis : ' + (H.betonApp || 'C30/37') + ' ; fondations : ' + (H.betonFond || 'C30/37') + '.',
      'Aciers passifs : ' + (H.acier || 'B500B') + ' — f<sub>yk</sub> = ' + fyk + ' MPa, γ<sub>s</sub> = ' + n2(gs) + ', f<sub>yd</sub> = ' + n2(fyd, 1) + ' MPa.',
      'Enrobages : ' + n2(fp.c * 100, 1) + ' cm (élévations), ' + n2(fp.cf * 100, 1) + ' cm (fondations) ; recouvrements et scellements : ' + fp.recouv + ' Ø.',
      'Bras de levier : z = 0,9 d (sections rectangulaires, flexion simple).']);
    // 2. courbe enveloppe des moments
    const an = M.an;
    if (an && an.pts && an.pts.length) {
      const P = an.pts, W = 900, Hh = 300, xs = P.map((q) => q.x), x0 = Math.min(...xs), x1 = Math.max(...xs), Mx = Math.max(...P.map((q) => Math.max(q.MeluMax, 0))), Mn = Math.min(...P.map((q) => Math.min(q.MeluMin, 0))), sy = (Hh - 40) / Math.max(1, Mx - Mn);
      const X = (x) => 40 + (x - x0) / Math.max(1e-6, x1 - x0) * (W - 60), Y = (m) => 26 + (m - Mn) * sy, pl = (k, c, dash) => `<polyline points="${P.map((q) => X(q.x).toFixed(1) + ',' + Y(q[k]).toFixed(1)).join(' ')}" fill="none" stroke="${c}" stroke-width="1.6"${dash ? ' stroke-dasharray="6 4"' : ''}/>`;   // convention française : moments positifs portés vers le bas (côté de la fibre tendue)
      const sup = M.supports.map((q) => `<line x1="${X(q.x)}" y1="16" x2="${X(q.x)}" y2="${Hh}" stroke="#999" stroke-dasharray="3 3"/><text x="${X(q.x)}" y="11" font-size="11" text-anchor="middle">${q.id}</text>`).join('');
      const iMax = P.reduce((a, q, i) => (q.MeluMax > P[a].MeluMax ? i : a), 0), iMin = P.reduce((a, q, i) => (q.MeluMin < P[a].MeluMin ? i : a), 0);
      h += T('Courbe enveloppe des moments fléchissants (ELU)') + `<p>Moments pour la largeur totale du tablier, en kN·m ; moments positifs portés vers le bas (côté de la fibre tendue). Traits seuls, sans remplissage.</p>`
        + `<svg viewBox="0 0 ${W} ${Hh + 6}" class="fig"><line x1="40" y1="${Y(0)}" x2="${W - 20}" y2="${Y(0)}" stroke="#000" stroke-width="1"/>${sup}${pl('MeluMax', '#c00000')}${pl('MeluMin', '#1f5fd1', true)}`
        + `<text x="${X(P[iMax].x)}" y="${Y(P[iMax].MeluMax) + 16}" font-size="12" text-anchor="middle" fill="#c00000">M<tspan font-size="9" dy="3">max</tspan><tspan dy="-3"> = ${n2(P[iMax].MeluMax, 0)}</tspan></text>`
        + (P[iMin].MeluMin > -1 ? '' : `<text x="${X(P[iMin].x) + 8}" y="${Y(P[iMin].MeluMin) - 6}" text-anchor="start" font-size="12" text-anchor="middle" fill="#1f5fd1">M<tspan font-size="9" dy="3">min</tspan><tspan dy="-3"> = ${n2(P[iMin].MeluMin, 0)}</tspan></text>`) + `</svg>`
        + ul(['Trait plein : enveloppe des moments maximaux M<sub>Ed,max</sub> ;', 'Tirets : enveloppe des moments minimaux M<sub>Ed,min</sub>.']);
    }
    // 3. tablier en dalle
    const D = get('dalle');
    if (D && an && an.pts) {
      const g = D.R.geom, hh = g.h || M.h, c = D.R.params.cTab || fp.c, P = an.pts, Mp = Math.max(...P.map((q) => q.MeluMax)) / Math.max(1, M.W), Mn = Math.max(0, -Math.min(...P.map((q) => q.MeluMin))) / Math.max(1, M.W);
      const d = hh - c - 0.016, z = 0.9 * d, AsI = Mp / (z * fyd * 1000) * 1e4, AsS = Mn / (z * fyd * 1000) * 1e4, I1 = D.R.bars.find((b) => /^LIT1/.test(b.role)), S1 = D.R.bars.find((b) => /^LST1/.test(b.role));
      const ren = D.R.bars.filter((b) => b.ren), chap = D.R.bars.filter((b) => b.chap), AsIr = asB(I1) + (ren[0] ? asB(ren[0]) : 0), AsSr = asB(S1) + (chap[0] ? asB(chap[0]) : 0);
      h += T('Tablier en dalle — flexion longitudinale')
        + step('Étape 1 — Moments de calcul par mètre de largeur', ul(['Largeur du tablier : B = ' + n2(M.W) + ' m ;', 'Moment maximal en travée : M<sub>Ed</sub><sup>+</sup> = ' + n2(Mp * M.W, 0) + ' / ' + n2(M.W) + ' = ' + n2(Mp, 1) + ' kN·m/m ;', 'Moment maximal sur appui : M<sub>Ed</sub><sup>−</sup> = ' + n2(Mn, 1) + ' kN·m/m.']))
        + step('Étape 2 — Hauteur utile et bras de levier', eq('d', 'h − c − Ø/2 = ' + n2(hh) + ' − ' + n2(c, 3) + ' − 0,016 = ' + n2(d, 3) + ' m') + eq('z', '0,9 · d = ' + n2(z, 3) + ' m'))
        + step('Étape 3 — Section d’acier inférieure (travée)', eq('A<sub>s,inf</sub>', fr_('M<sub>Ed</sub><sup>+</sup>', 'z · f<sub>yd</sub>') + ' = ' + fr_(n2(Mp, 1) + ' × 10<sup>−3</sup>', n2(z, 3) + ' × ' + n2(fyd, 1)) + ' = ' + n2(AsI, 1) + ' cm²/m') + ul(['Retenu : ' + lab(I1) + (ren[0] ? ' + renforts ' + lab(ren[0]) : '') + ' → A<sub>s</sub> = ' + n2(AsIr, 1) + ' cm²/m ' + (AsIr >= AsI - 1e-6 ? '≥' : '<') + ' ' + n2(AsI, 1) + ' cm²/m ' + (AsIr >= AsI - 1e-6 ? '— vérifié.' : '— <b>à renforcer</b>.')]))
        + step('Étape 4 — Section d’acier supérieure (appuis)', eq('A<sub>s,sup</sub>', fr_('M<sub>Ed</sub><sup>−</sup>', 'z · f<sub>yd</sub>') + ' = ' + n2(AsS, 1) + ' cm²/m') + ul(['Retenu : ' + lab(S1) + (chap[0] ? ' + chapeaux ' + lab(chap[0]) : '') + ' → A<sub>s</sub> = ' + n2(AsSr, 1) + ' cm²/m ' + (AsSr >= AsS - 1e-6 ? '— vérifié.' : '— <b>à renforcer</b>.')]))
        + (S.tablier.type === 'PSIDP' && an.prec ? step('Précontrainte', ul(['Section d’acier de précontrainte : A<sub>p</sub> = ' + n2((an.prec.Ap || 0) * 1e6, 0) + ' mm² ;', 'Les aciers passifs longitudinaux sont des aciers de peau et de chapeaux (flexion reprise par la précontrainte).'])) : '');
    }
    // 4. poutres VIPP / PPBA
    const Pt = get('poutre');
    if (Pt) { const g = Pt.R.geom;
      h += T('Poutres préfabriquées') + step('Données', ul(['Type : ' + g.kind + ' ; longueur ' + n2(g.Lp) + ' m ; ' + g.nP + ' poutres par travée ;', 'Moment ELU par poutre : M<sub>Ed</sub> = ' + n2(g.Med, 0) + ' kN·m ; effort tranchant ELU par poutre : V<sub>Ed</sub> = ' + n2(g.Ved, 0) + ' kN.']))
        + (g.cab ? step('Précontrainte', eq('A<sub>p</sub>', g.cab.n + ' câbles × 12 torons × 150 mm² = ' + (g.cab.n * 12 * 150) + ' mm²') + ul(['Tracé des câbles : paraboles des ancrages d’about au talon à mi-portée (plan de câblage) ;', 'Frettage des ancrages : 4 quadrillages HA12 derrière chaque plaque ; barre bouclée d’about par niveau d’ancrage.'])) : '')
        + step('Étriers d’âme', ul(Pt.R.bars.filter((b) => b.zone).map((b) => 'Zone ' + b.zone.nm + ' : ' + lab(b).replace(/^\d+ /, '') + ' e = ' + n2(b.zone.s, 2) + ' m (' + b.count + ' étriers par demi-poutre).'))) ;
    }
    // 5. appuis : semelle, fût, chevêtre (guide SETRA PP73)
    [['piles', 'Piles'], ['culees', 'Culées']].forEach(([k, t]) => { const A = get(k); if (!A || !A.R.comps) return;
      h += T(t + ' — ferraillage des éléments (guide SETRA PP73)');
      A.R.comps.forEach((c) => { const g = c.g || {}, bars = c.bars || [], b1 = bars[0];
        if (c.struct === 'sem') { const B = g.B, L = g.L, e = g.e, Ned = g.Ned || 0, q = Ned / (B * L), a = Math.max(0.3, (B - (g.D || 1.2)) / 2), Mq = q * a * a / 2, d = e - fp.cf - 0.03, z = 0.9 * d, As = Math.max(Mq / (z * fyd * 1000) * 1e4, 0.0025 * e * 1e4);
          h += step(c.grp + ' — ' + n2(B) + ' × ' + n2(L) + ' × ' + n2(e) + ' m', ul(['Effort normal ELU : N<sub>Ed</sub> = ' + n2(Ned, 0) + ' kN ;']) + eq('q', fr_('N<sub>Ed</sub>', 'B · L') + ' = ' + fr_(n2(Ned, 0), n2(B) + ' × ' + n2(L)) + ' = ' + n2(q, 1) + ' kPa') + eq('M<sub>Ed</sub>', fr_('q · a²', '2') + ' = ' + fr_(n2(q, 1) + ' × ' + n2(a) + '²', '2') + ' = ' + n2(Mq, 1) + ' kN·m/m') + eq('A<sub>s</sub>', 'max(' + fr_('M<sub>Ed</sub>', 'z · f<sub>yd</sub>') + ' ; 0,25 % · e) = ' + n2(As, 1) + ' cm²/m') + ul(['Retenu : ' + lab(b1) + ' dans les deux sens → ' + n2(asB(b1), 1) + ' cm²/m — ' + (asB(b1) >= As - 1e-6 ? 'vérifié.' : '<b>à renforcer</b>.')])); }
        if (c.struct === 'fut') { const rect = g.rect, Ac = rect ? g.D * (g.b || g.D) : Math.PI * g.D * g.D / 4, bL = bars[0], rho = bL && bL.rho != null ? bL.rho : 0;
          h += step(c.grp + (rect ? ' — ' + n2(g.D) + ' × ' + n2(g.b) + ' m' : ' — Ø ' + n2(g.D) + ' m'), eq('A<sub>c</sub>', n2(Ac, 3) + ' m²') + eq('A<sub>s,min</sub>', '0,8 % · A<sub>c</sub> = ' + n2(0.008 * Ac * 1e4, 1) + ' cm²') + ul(['Retenu : ' + lab(bL) + (bL && bL.paquet > 1 ? ' en paquets de ' + bL.paquet : '') + ' → ρ = ' + n2(rho * 100, 2) + ' % ' + (rho <= 0.03 + 1e-9 ? '≤ 3 % — vérifié.' : '> 3 % — <b>section du fût à augmenter</b>.'), 'Cerces / cadres : ' + lab(bars.find((b) => /Cerces|Cadres|horizontaux/.test(b.role || ''))) + ' sur toute la hauteur.'])); }
        if (c.struct === 'chev') { const bS = bars.find((b) => /supérieurs/.test(b.role || '')), bI = bars.find((b) => /inférieurs/.test(b.role || '')), Mm = (bS && bS.Mm) || 0, Mp = (bS && bS.Mp) || 0, d = g.h - fp.c - 0.05, z = 0.9 * d, AsS = Math.max(Mm / (z * fyd * 1000) * 1e4, 0.004 * g.b * g.h * 1e4), AsI = Math.max(Mp / (z * fyd * 1000) * 1e4, 0.0015 * g.b * g.h * 1e4);
          h += step(c.grp + ' — ' + n2(g.b) + ' × ' + n2(g.h) + ' × ' + n2(g.L) + ' m', ul(['Réaction ELU par appareil d’appui : R = ' + n2(g.R, 0) + ' kN ;', 'Console : M<sub>Ed</sub><sup>−</sup> = Σ R · a = ' + n2(Mm, 0) + ' kN·m ; travée : M<sub>Ed</sub><sup>+</sup> = ' + n2(Mp, 0) + ' kN·m.']) + eq('d', 'h − c − 0,05 = ' + n2(d, 3) + ' m') + eq('A<sub>s,sup</sub>', 'max(' + fr_('M<sub>Ed</sub><sup>−</sup>', 'z · f<sub>yd</sub>') + ' ; 0,40 % · b · h) = ' + n2(AsS, 1) + ' cm²') + eq('A<sub>s,inf</sub>', 'max(' + fr_('M<sub>Ed</sub><sup>+</sup>', 'z · f<sub>yd</sub>') + ' ; 0,15 % · b · h) = ' + n2(AsI, 1) + ' cm²')
            + ul(['Retenu en face supérieure : ' + lab(bS) + (bS && bS.lits > 1 ? ' en ' + bS.lits + ' lits (' + bS.perLit.join(' + ') + '), bras de levier pris au centre de gravité des lits' : '') + ' → ' + n2(asB(bS), 1) + ' cm² — ' + (asB(bS) >= AsS - 1e-6 ? 'vérifié.' : '<b>à renforcer</b>.'), 'Retenu en face inférieure : ' + lab(bI) + (bI && bI.lits > 1 ? ' en ' + bI.lits + ' lits (' + bI.perLit.join(' + ') + ')' : '') + ' → ' + n2(asB(bI), 1) + ' cm² — ' + (asB(bI) >= AsI - 1e-6 ? 'vérifié.' : '<b>à renforcer</b>.')])); }
      });
    });
    h += noteExtra({ n2, eq, fr_, step, ul, T, get, asB, lab, fp, fyd, fck, H });
    const css = `body{font-family:Arial,Helvetica,sans-serif;color:#111;font-size:10.5pt;line-height:1.45;max-width:180mm;margin:12mm auto}h1{font-size:16pt;margin:0 0 2mm}h2{font-size:12.5pt;margin:8mm 0 3mm;border-bottom:1px solid #222;padding-bottom:1mm}h4{font-size:10.5pt;margin:4mm 0 2mm}.sub{color:#444;margin-bottom:6mm}ul{margin:1mm 0 2mm;padding-left:0;list-style:none}li{margin:1.2mm 0}li::before{content:"– ";}.eq{margin:4.5mm 0 4.5mm 12mm;font-family:'Cambria Math','Times New Roman',serif;font-size:11.5pt}.eq .l{font-style:italic}.fr{display:inline-flex;flex-direction:column;vertical-align:middle;text-align:center;margin:0 2px}.fr span:first-child{border-bottom:1px solid #111;padding:0 3px}.fr span:last-child{padding:0 3px}.fig{width:100%;margin:3mm 0}.st{page-break-inside:avoid}@media print{body{margin:0 auto}}`;
    const t0 = esc((S.projet.ouvrage || S.projet.nom || 'Ouvrage') + ' — ' + M.T.nom + ' ' + M.S.travees.map((x) => fr(x, 2)).join(' + ') + ' m');
    const RC = ND().recalc; if (RC) h = T('Recalcul d’un ouvrage existant').replace(/<h2>\d+\. /, '<h2>0. ') + ul(['Armatures existantes relevées sur les plans de l’ouvrage et reportées repère par repère dans les planches de ferraillage ;', 'Charges actuelles : ' + (S.usage === 'rail' ? 'modèle de charge LM71 et SW/2 (α = ' + n2(S.alpha || 1, 2) + ')' : 'système de charges en vigueur, classe ' + esc(String(S.classe || 'I'))) + ' ;', 'Chaque vérification compare les sections requises aux sections existantes.']) + h.replace(/Retenu/g, 'Existant').replace(/— vérifié\./g, '— existant suffisant.');
    return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Note de calcul — ferraillage — ${t0}</title><style>${css}</style></head><body><h1>${RC ? 'NOTE DE RECALCUL — OUVRAGE EXISTANT' : 'NOTE DE CALCUL — JUSTIFICATION DU FERRAILLAGE'}</h1><div class="sub">${t0} — ${esc(S.projet.code || '')} ${esc(S.projet.version || '')} — ${today()}</div>${h}${autoPrint ? '<script>setTimeout(function(){window.print()},400)</' + 'script>' : ''}</body></html>`;
  }
  /* ═══════ Saisie guidée du tablier à poutres — inspirée du module VIPP : schéma de principe repéré, vue de l'ouvrage cotée en direct, bordereau par étapes ═══════
     Convention du module VIPP : valeurs saisies en rouge, valeurs du modèle (calculées) en noir ; cotes des dessins en bleu. */
  let tgStep = 0;
  const TG_STEPS = [['Profil en travers', 'largeurs · poutres · équipements'], ['Poutre', 'table · âme · talon'], ['Hourdis et prédalles', 'épaisseurs · prédalles'], ['Abouts et entretoises', 'about · entretoises · joint']];
  function tgFields(step) {
    const I = M.sec.info || {}, rail = S.usage === 'rail', P = S.tablier.p || {}, pv = (k) => (P[k] > 0 ? P[k] : null);
    const F = (code, lab, path, unit, user, model, o) => Object.assign({ code, lab, path, unit, user, model }, o || {});
    if (step === 0) return (rail ? [F('NVOIE', 'Nombre de voies ferrées', 'profil.nbVoiesFer', '', S.profil.nbVoiesFer, 2, { int: 1 }), F('EVOIE', 'Entraxe des voies', 'profil.entraxe', 'm', S.profil.entraxe, 4.5)]
      : [F('ETROTG', 'Trottoir gauche', 'profil.trottoirG', 'm', S.profil.trottoirG, 1), F('ESURCH', 'Chaussée (largeur roulable)', 'profil.roulable', 'm', S.profil.roulable, 7), F('ETROTD', 'Trottoir droit', 'profil.trottoirD', 'm', S.profil.trottoirD, 1)])
      .concat([F('NPOUT', 'Nombre de poutres' + (S.tablier.jumeaux ? ' (par tablier)' : ''), 'tablier.p.n', '', pv('n'), S.tablier.jumeaux ? I.n / 2 : I.n, { int: 1 }), F('ENTRAX', 'Entraxe des poutres', 'tablier.p.ent', 'm', pv('ent'), I.ent), F('EEXT', 'Encorbellement (axe poutre de rive → bord)', 'tablier.p.rive', 'm', pv('rive'), I.rive)]);
    if (step === 1) return [F('HPOUT', 'Hauteur de la poutre', 'tablier.hp', 'm', S.tablier.hp > 0 ? S.tablier.hp : null, (I.hb || 0) + 0.02), F('ETAB', 'Largeur de la table', 'tablier.p.tab', 'm', pv('tab'), I.btab), F('HTAB', 'Épaisseur de la table à son extrémité', 'tablier.p.etab', 'm', pv('etab'), I.etab), F('HGOUS', 'Hauteur des goussets sous la table', 'tablier.p.gtab', 'm', pv('gtab'), I.gtab),
      F('EAME', 'Épaisseur d’âme en travée', 'tablier.p.b0', 'm', pv('b0'), I.b0), F('EAMEA', 'Épaisseur d’âme sur appui', 'tablier.p.bA', 'm', pv('bA'), I.bA), F('LTRANS', 'Longueur de transition de l’âme', 'tablier.p.TR', 'm', pv('TR'), I.TR),
      F('ETALON', 'Largeur du talon', 'tablier.p.bt', 'm', pv('bt'), I.bt), F('HTALON', 'Hauteur du pied de talon', 'tablier.p.ht', 'm', pv('ht'), I.ht), F('HCHANF', 'Hauteur du chanfrein du talon (travée)', 'tablier.p.gs', 'm', pv('gs'), I.gs), F('HCHANFA', 'Hauteur du chanfrein du talon (appui)', 'tablier.p.gsA', 'm', pv('gsA'), I.gsA)];
    if (step === 2) return [F('HHOUR', 'Épaisseur du hourdis', 'tablier.p.eh', 'm', pv('eh'), I.eh), F('EPRED', 'Épaisseur des prédalles', 'tablier.p.pre', 'm', pv('pre'), I.pre), F('LPRED', 'Largeur courante des prédalles', 'tablier.p.prA', 'm', pv('prA'), I.prA), F('APRED', 'Appui des prédalles sur la table', 'tablier.p.prR', 'm', pv('prR'), I.prR)];
    return [F('ABOUT', 'Axe d’appui → bout de poutre (culée)', 'tablier.dab', 'm', S.tablier.dab > 0 ? S.tablier.dab : null, 0.6), F('DENT', 'Bout de poutre → entretoise d’about', 'tablier.p.ea', 'm', pv('ea'), I.ea), F('ENTAPP', 'Épaisseur de l’entretoise d’about', 'tablier.p.ee', 'm', pv('ee'), I.ee), F('JOINT', 'Joint entre poutres sur pile', 'tablier.p.jt', 'm', pv('jt'), I.jt)];
  }
  /* figure : primitives en coordonnées du modèle (m, y vers le haut), mise à l'échelle dans la boîte */
  function tgFig(prims, w, h) {
    const P = []; prims.forEach((q) => { (q.pts || []).forEach((p) => P.push(p)); if (q.a) { P.push(q.a, q.b); if (q.off != null) P.push(q.k === 'h' ? [q.a[0], q.off] : [q.off, q.a[1]]); } if (q.at) P.push(q.at); });
    const x0 = Math.min(...P.map((p) => p[0])), x1 = Math.max(...P.map((p) => p[0])), y0 = Math.min(...P.map((p) => p[1])), y1 = Math.max(...P.map((p) => p[1])), m = 46, k = Math.min((w - 2 * m) / Math.max(1e-6, x1 - x0), (h - 2 * m) / Math.max(1e-6, y1 - y0));
    const X = (x) => (m + (x - x0) * k + ((w - 2 * m) - (x1 - x0) * k) / 2).toFixed(1), Y = (y) => (h - m - (y - y0) * k - ((h - 2 * m) - (y1 - y0) * k) / 2).toFixed(1), BL = '#1f5fd1';
    let s = `<svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" class="tgsv">`;
    prims.forEach((q) => {
      if (q.pts) s += `<path d="M${q.pts.map((p) => X(p[0]) + ' ' + Y(p[1])).join('L')}${q.open ? '' : 'Z'}" fill="${q.fill || 'none'}" stroke="${q.stroke || '#3a3f4a'}" stroke-width="${q.w || 1.1}"${q.dash ? ` stroke-dasharray="${q.dash}"` : ''}/>`;
      else if (q.k === 'h' || q.k === 'v') { const H_ = q.k === 'h', A = H_ ? [q.a[0], q.off] : [q.off, q.a[1]], B = H_ ? [q.b[0], q.off] : [q.off, q.b[1]], c = q.col || BL;
        s += `<line x1="${X(q.a[0])}" y1="${Y(q.a[1])}" x2="${X(A[0])}" y2="${Y(A[1])}" stroke="#b8c1cf" stroke-width=".6"/><line x1="${X(q.b[0])}" y1="${Y(q.b[1])}" x2="${X(B[0])}" y2="${Y(B[1])}" stroke="#b8c1cf" stroke-width=".6"/>`;
        s += `<line x1="${X(A[0])}" y1="${Y(A[1])}" x2="${X(B[0])}" y2="${Y(B[1])}" stroke="${c}" stroke-width=".8"/>` + [A, B].map((p) => `<line x1="${+X(p[0]) - 3}" y1="${+Y(p[1]) + 3}" x2="${+X(p[0]) + 3}" y2="${+Y(p[1]) - 3}" stroke="${c}" stroke-width="1"/>`).join('');
        const mx = H_ ? (+X(A[0]) + +X(B[0])) / 2 : +X(A[0]), my = H_ ? +Y(A[1]) - 4 : (+Y(A[1]) + +Y(B[1])) / 2;
        s += H_ ? `<text x="${mx}" y="${my}" text-anchor="middle" font-size="11.5" fill="${c}"${q.code ? ' font-family="ui-monospace,monospace"' : ''}>${esc(q.t)}</text>` : `<text x="${mx - 4}" y="${my}" text-anchor="middle" font-size="11.5" fill="${c}" transform="rotate(-90 ${mx - 4} ${my})"${q.code ? ' font-family="ui-monospace,monospace"' : ''}>${esc(q.t)}</text>`; }
      else if (q.at) s += `<text x="${X(q.at[0])}" y="${Y(q.at[1])}" text-anchor="${q.anchor || 'middle'}" font-size="${q.fs || 11.5}" fill="${q.col || '#3a3f4a'}"${q.code ? ' font-family="ui-monospace,monospace"' : ''}>${esc(q.t)}</text>`;
      else if (q.c) s += `<circle cx="${X(q.c[0])}" cy="${Y(q.c[1])}" r="${q.r || 8}" fill="#fff" stroke="#3a3f4a"/><text x="${X(q.c[0])}" y="${+Y(q.c[1]) + 4}" text-anchor="middle" font-size="10.5">${esc(q.t)}</text>`;
    });
    return s + '</svg>';
  }
  const tgBeam = (xc, yTop, I, hb) => { const t = I.btab / 2, b0 = I.b0 / 2, bt = I.bt / 2, y = yTop; return [[xc - t, y], [xc + t, y], [xc + t, y - I.etab], [xc + b0, y - I.etab - I.gtab], [xc + b0, y - hb + I.ht + I.gs], [xc + bt, y - hb + I.ht], [xc + bt, y - hb], [xc - bt, y - hb], [xc - bt, y - hb + I.ht], [xc - b0, y - hb + I.ht + I.gs], [xc - b0, y - I.etab - I.gtab], [xc - t, y - I.etab]]; };
  const CON = '#ece8df';
  function tgSchema(step) {   // schéma de principe : repères seuls (proportions types)
    const I0 = { btab: 1.5, etab: 0.12, gtab: 0.18, b0: 0.24, bt: 0.8, ht: 0.22, gs: 0.35 }, pr = [];
    if (step === 0) { const W = 11, xs = [-3.9, -1.3, 1.3, 3.9]; pr.push({ pts: [[-W / 2, 0], [W / 2, 0], [W / 2, -0.25], [-W / 2, -0.25]], fill: CON }); xs.forEach((x, i) => { pr.push({ pts: tgBeam(x, -0.25, I0, 1.9), fill: CON }); pr.push({ c: [x, -2.65], t: String(i + 1) }); });
      pr.push({ k: 'h', a: [-W / 2, 0], b: [-W / 2 + 1, 0], off: 0.7, t: 'ETROTG', code: 1, col: '#c0392b' }, { k: 'h', a: [-W / 2 + 1, 0], b: [W / 2 - 1, 0], off: 0.7, t: 'ESURCH', code: 1, col: '#c0392b' }, { k: 'h', a: [W / 2 - 1, 0], b: [W / 2, 0], off: 0.7, t: 'ETROTD', code: 1, col: '#c0392b' });
      pr.push({ k: 'h', a: [-W / 2, -2.15], b: [xs[0], -2.15], off: -3.2, t: 'EEXT', code: 1, col: '#c0392b' }, { k: 'h', a: [xs[0], -2.15], b: [xs[1], -2.15], off: -3.2, t: 'ENTRAX', code: 1, col: '#c0392b' }, { k: 'h', a: [xs[3], -2.15], b: [W / 2, -2.15], off: -3.2, t: 'EEXT', code: 1, col: '#c0392b' });
      pr.push({ at: [0, -3.75], t: 'NPOUT poutres numérotées de gauche à droite', fs: 11, code: 1, col: '#c0392b' }); }
    else if (step === 1) { const hb = 2.0; pr.push({ pts: tgBeam(0, 0, I0, hb), fill: CON });
      pr.push({ k: 'h', a: [-0.75, 0], b: [0.75, 0], off: 0.35, t: 'ETAB', code: 1, col: '#c0392b' }, { k: 'v', a: [0.75, 0], b: [0.75, -0.12], off: 1.15, t: 'HTAB', code: 1, col: '#c0392b' }, { k: 'v', a: [0.12, -0.12], b: [0.12, -0.3], off: 1.55, t: 'HGOUS', code: 1, col: '#c0392b' },
        { k: 'h', a: [-0.12, -1.0], b: [0.12, -1.0], off: -1.0, t: 'EAME', code: 1, col: '#c0392b' }, { k: 'h', a: [-0.4, -hb], b: [0.4, -hb], off: -hb - 0.3, t: 'ETALON', code: 1, col: '#c0392b' },
        { k: 'v', a: [0.4, -hb], b: [0.4, -hb + 0.22], off: 0.85, t: 'HTALON', code: 1, col: '#c0392b' }, { k: 'v', a: [0.4, -hb + 0.22], b: [0.4, -hb + 0.57], off: 1.25, t: 'HCHANF', code: 1, col: '#c0392b' }, { k: 'v', a: [-0.75, 0], b: [-0.75, -hb], off: -1.2, t: 'HPOUT', code: 1, col: '#c0392b' });
      pr.push({ at: [0, -hb - 0.75], t: 'EAMEA : âme épaissie sur appui, raccordée sur LTRANS', fs: 11, col: '#c0392b' }); }
    else if (step === 2) { const hb = 1.0; [-1.3, 1.3].forEach((x) => pr.push({ pts: tgBeam(x, -0.24, I0, hb), fill: CON })); pr.push({ pts: [[-2.3, 0], [2.3, 0], [2.3, -0.24], [-2.3, -0.24]], fill: CON }); pr.push({ pts: [[-0.65, -0.24], [0.65, -0.24], [0.65, -0.32], [-0.65, -0.32]], fill: '#c9d3e3' });
      pr.push({ k: 'v', a: [2.3, 0], b: [2.3, -0.24], off: 2.7, t: 'HHOUR', code: 1, col: '#c0392b' }, { k: 'v', a: [0, -0.24], b: [0, -0.32], off: 0.25, t: 'EPRED', code: 1, col: '#c0392b' }, { k: 'h', a: [-0.65, -0.32], b: [-0.55, -0.32], off: -0.75, t: 'APRED', code: 1, col: '#c0392b' });
      pr.push({ at: [0, -1.65], t: 'Prédalles A de largeur LPRED, posées de APRED sur les tables', fs: 11, col: '#c0392b' }); }
    else { const hb = 1.6; pr.push({ pts: [[0, 0], [6, 0], [6, -hb], [0, -hb]], fill: CON }); pr.push({ pts: [[0.6, 0], [1.0, 0], [1.0, -hb + 0.25], [0.6, -hb + 0.25]], fill: '#d8d1c2' }); pr.push({ pts: [[0.6, -hb - 0.12], [1.0, -hb - 0.12], [1.0, -hb], [0.6, -hb]], fill: '#555' });
      pr.push({ pts: [[0.8, -hb - 0.5], [0.8, 0.5]], open: 1, stroke: '#d000d0', dash: '10 3 2 3' });
      pr.push({ k: 'h', a: [0, 0], b: [0.8, 0], off: 0.7, t: 'ABOUT', code: 1, col: '#c0392b' }, { k: 'h', a: [0, -hb], b: [0.6, -hb], off: -hb - 0.45, t: 'DENT', code: 1, col: '#c0392b' }, { k: 'h', a: [0.6, -hb + 0.25], b: [1.0, -hb + 0.25], off: -hb - 0.95, t: 'ENTAPP', code: 1, col: '#c0392b' });
      pr.push({ at: [3.6, -0.8], t: 'Sur pile : JOINT entre abouts', fs: 11, col: '#c0392b' }); }
    return tgFig(pr, isMob() ? 380 : 560, isMob() ? 260 : 300);
  }
  function tgLive(step) {   // votre ouvrage : géométrie calculée, cotes en bleu
    const I = M.sec.info || {}, hb = I.hb || 2, pr = [], f2 = (v) => fr(v, 2), f3 = (v) => fr(v, 3);
    if (step === 0) { (M.sec.polys || []).forEach((q) => pr.push({ pts: q.pts, fill: CON, w: 0.9 }));
      const W = M.W, xs = (M.sec.bear || []).slice().sort((a, b) => a - b), yb = -(hb + I.eh), tG = S.usage === 'rail' ? 0 : S.profil.trottoirG, tD = S.usage === 'rail' ? 0 : S.profil.trottoirD;
      pr.push({ k: 'h', a: [-W / 2, 0], b: [W / 2, 0], off: 1.05, t: f2(W) });
      if (S.usage !== 'rail') { const a = -W / 2, b = W / 2; pr.push({ k: 'h', a: [a, 0], b: [a + tG, 0], off: 0.5, t: f2(tG) }, { k: 'h', a: [a + tG, 0], b: [b - tD, 0], off: 0.5, t: f2(b - tD - a - tG) }, { k: 'h', a: [b - tD, 0], b: [b, 0], off: 0.5, t: f2(tD) });
        const ret = S.equip.retenue; [a + 0.25, b - 0.25].forEach((x) => pr.push(ret === 'GBA' ? { pts: [[x - 0.2, 0], [x + 0.2, 0], [x + 0.08, 0.8], [x - 0.08, 0.8]], fill: '#cfd6e0' } : { pts: [[x, 0], [x, ret === 'GC' ? 1.0 : 0.75]], open: 1, stroke: '#1f3a5f', w: 2.2 })); }
      xs.forEach((x, i) => pr.push({ c: [x, yb - 0.35], t: String(i + 1) }));
      const pts = [-W / 2].concat(xs).concat([W / 2]); for (let i = 0; i < pts.length - 1; i++) pr.push({ k: 'h', a: [pts[i], yb], b: [pts[i + 1], yb], off: yb - 0.9, t: f3(pts[i + 1] - pts[i]) });
      pr.push({ k: 'v', a: [W / 2, 0], b: [W / 2, yb], off: W / 2 + 0.6, t: f2(hb + I.eh) }); }
    else if (step === 1) { pr.push({ pts: tgBeam(0, 0, I, hb), fill: CON });
      pr.push({ k: 'h', a: [-I.btab / 2, 0], b: [I.btab / 2, 0], off: 0.18, t: f2(I.btab) }, { k: 'v', a: [I.btab / 2, 0], b: [I.btab / 2, -I.etab], off: I.btab / 2 + 0.22, t: f2(I.etab) }, { k: 'v', a: [I.b0 / 2, -I.etab], b: [I.b0 / 2, -I.etab - I.gtab], off: I.btab / 2 + 0.45, t: f2(I.gtab) },
        { k: 'h', a: [-I.b0 / 2, -hb / 2], b: [I.b0 / 2, -hb / 2], off: -hb / 2, t: f2(I.b0) }, { k: 'h', a: [-I.bt / 2, -hb], b: [I.bt / 2, -hb], off: -hb - 0.18, t: f2(I.bt) }, { k: 'v', a: [I.bt / 2, -hb], b: [I.bt / 2, -hb + I.ht], off: I.btab / 2 + 0.22, t: f2(I.ht) }, { k: 'v', a: [I.bt / 2, -hb + I.ht], b: [I.bt / 2, -hb + I.ht + I.gs], off: I.btab / 2 + 0.45, t: f2(I.gs) },
        { k: 'v', a: [-I.btab / 2, 0], b: [-I.btab / 2, -hb], off: -I.btab / 2 - 0.3, t: f2(hb) });
      pr.push({ at: [0, -hb - 0.5], t: 'Sur appui : âme ' + f2(I.bA) + ' m, transition sur ' + f2(I.TR) + ' m', fs: 11, col: '#1f5fd1' }); }
    else if (step === 2) { const e = I.ent || 3, y = 0; [-e / 2, e / 2].forEach((x) => pr.push({ pts: tgBeam(x, -I.eh, I, Math.min(hb, 1.2)), fill: CON })); pr.push({ pts: [[-e / 2 - 0.8, y], [e / 2 + 0.8, y], [e / 2 + 0.8, -I.eh], [-e / 2 - 0.8, -I.eh]], fill: CON });
      const a = -e / 2 + I.btab / 2 - I.prR, b = e / 2 - I.btab / 2 + I.prR; pr.push({ pts: [[a, -I.eh], [b, -I.eh], [b, -I.eh - I.pre], [a, -I.eh - I.pre]], fill: '#c9d3e3' });
      pr.push({ k: 'v', a: [e / 2 + 0.8, 0], b: [e / 2 + 0.8, -I.eh], off: e / 2 + 1.1, t: f2(I.eh) }, { k: 'v', a: [0, -I.eh], b: [0, -I.eh - I.pre], off: 0.25, t: f2(I.pre) }, { k: 'h', a: [a, -I.eh - I.pre], b: [b, -I.eh - I.pre], off: -I.eh - 0.55, t: f2(b - a) }, { k: 'h', a: [-e / 2, 0], b: [e / 2, 0], off: 0.3, t: f3(e) });
      pr.push({ at: [0, -Math.min(hb, 1.2) - 0.5], t: 'Prédalles courantes de ' + f2(I.prA) + ' m posées de ' + f2(I.prR) + ' m sur les tables', fs: 11, col: '#1f5fd1' }); }
    else { const dab = S.tablier.dab > 0 ? S.tablier.dab : 0.6, h = Math.min(hb, 1.8), L = 5; pr.push({ pts: [[0, 0], [L, 0], [L, -h], [0, -h]], fill: CON }); pr.push({ pts: [[I.ea, 0], [I.ea + I.ee, 0], [I.ea + I.ee, -h + 0.25], [I.ea, -h + 0.25]], fill: '#d8d1c2' });
      pr.push({ pts: [[dab, -h - 0.6], [dab, 0.6]], open: 1, stroke: '#d000d0', dash: '10 3 2 3' }); pr.push({ pts: [[dab - 0.2, -h - 0.1], [dab + 0.2, -h - 0.1], [dab + 0.2, -h], [dab - 0.2, -h]], fill: '#555' });
      pr.push({ k: 'h', a: [0, 0], b: [dab, 0], off: 0.35, t: f2(dab) }, { k: 'h', a: [0, -h], b: [I.ea, -h], off: -h - 0.4, t: f2(I.ea) }, { k: 'h', a: [I.ea, -h + 0.25], b: [I.ea + I.ee, -h + 0.25], off: -h - 0.8, t: f2(I.ee) });
      pr.push({ at: [L / 2 + 1, -h / 2], t: 'Joint sur pile : ' + f2(I.jt) + ' m', fs: 11, col: '#1f5fd1' }); }
    return tgFig(pr, isMob() ? 380 : 560, isMob() ? 280 : 300);
  }
  function tgInfo() {
    const I = M.sec.info || {}, Lm = Math.max(...M.S.travees), hb = (I.hb || 0) + (I.eh || 0), out = ['Largeur du tablier : <b>' + fr(M.W, 2) + ' m</b>', I.n + ' poutres, entraxe ' + fr(I.ent, 3) + ' m', 'Hauteur totale ' + fr(hb, 2) + ' m (L/' + fr(Lm / Math.max(0.1, hb), 1) + ')'];
    const w = []; if (I.rive < I.btab / 2 - 1e-6) w.push('Encorbellement EEXT inférieur à la demi-table : la table de la poutre de rive dépasse le bord du hourdis.');
    if (M.T.nom === 'VIPP' && hb < Lm / 18.5) w.push('Élancement faible pour une VIPP (guide SETRA : L/16 à L/18).');
    if (I.ent - I.btab > 2.5) w.push('Vide entre tables de ' + fr(I.ent - I.btab, 2) + ' m : prédalles longues, vérifier leur flexion.');
    return '<p class="tgi">' + out.join(' · ') + '</p>' + w.map((t) => '<p class="tgw">À vérifier — ' + esc(t) + '</p>').join('');
  }
  function tgRender(d) {
    const step = tgStep, Fs = tgFields(step), rail = S.usage === 'rail';
    d.querySelector('.tgsteps').innerHTML = TG_STEPS.map(([t, s], i) => `<button type="button" class="tgst${i === step ? ' on' : ''}" data-tgs="${i}"><i>${i}</i><span>${t}<small>${s}</small></span></button>`).join('');
    d.querySelector('.tgsch').innerHTML = tgSchema(step); d.querySelector('.tglive').innerHTML = tgLive(step);
    d.querySelector('.tgform').innerHTML = (step === 0 && !rail ? `<fieldset class="tgeq"><legend>Dispositif de retenue (deux rives)</legend>${[['BN4', 'Barrière BN4'], ['GBA', 'GBA béton'], ['GC', 'Garde-corps seul']].map(([k, l]) => `<button type="button" class="tgt${S.equip.retenue === k ? ' on' : ''}" data-tgeq="${k}">${l}</button>`).join('')}</fieldset>` : '')
      + `<div class="tgfs">${Fs.map((f) => `<label class="tgf"><span class="tgh"><code>${f.code}</code> ${esc(f.lab)}${f.unit ? ' <em>' + f.unit + '</em>' : ''}</span><input inputmode="decimal" data-tgk="${f.path}"${f.int ? ' data-int="1"' : ''} value="${f.user != null && f.user !== '' ? esc(String(f.user).replace('.', ',')) : ''}" placeholder="${f.model != null ? esc(fr(f.model, f.int ? 0 : 3)) : ''}" class="${f.user != null && f.user !== '' ? 'usr' : ''}"></label>`).join('')}</div>`;
    d.querySelector('.tginfo').innerHTML = tgInfo();
    d.querySelector('.tgpos').textContent = 'étape ' + step + ' / ' + (TG_STEPS.length - 1);
    d.querySelector('[data-tgn="-1"]').disabled = step === 0; d.querySelector('[data-tgn="1"]').textContent = step === TG_STEPS.length - 1 ? 'Terminer' : 'Suivant ›';
  }
  function tabGuide() {
    if (M.T.famille !== 'poutres' || $('.tgback')) return;
    const d = document.createElement('div'); d.className = 'dlg-back tgback';
    d.innerHTML = `<div class="tgd" role="dialog" aria-modal="true" aria-label="Saisie guidée du tablier"><header><b>Saisie guidée du tablier — ${esc(M.T.nom)}</b><span class="mute"> valeurs saisies en rouge · valeurs du modèle en noir · cotes en bleu</span><button type="button" class="tgx" data-tgx aria-label="Fermer">✕</button></header>
      <nav class="tgsteps" role="tablist"></nav><div class="tgpan"><section><h6>Schéma de principe</h6><div class="tgsch"></div></section><section><h6>Votre ouvrage</h6><div class="tglive"></div></section></div>
      <div class="tginfo"></div><div class="tgform"></div><footer><span class="tgpos mute"></span><button type="button" data-tgr title="Efface les valeurs saisies de cette étape : le modèle reprend la main">Revenir au modèle</button><button type="button" data-tgn="-1">‹ Précédent</button><button type="button" class="pri" data-tgn="1">Suivant ›</button></footer></div>`;
    document.body.appendChild(d); tgRender(d);
    const close = () => { d.remove(); renderPC && renderPC(); };
    const apply = (inp) => { const raw = inp.value.trim().replace(',', '.'), path = inp.dataset.tgk; let v = raw === '' ? 0 : parseFloat(raw); if (!isFinite(v)) return; if (inp.dataset.int) v = Math.round(v); setValue(path, v); S = C.normalize(S); recompute(true); save(); const k = path; tgRender(d); const n = d.querySelector(`[data-tgk="${k}"]`); if (n && document.activeElement === document.body) { /* garde la saisie fluide */ } };
    d.addEventListener('change', (ev) => { const i = ev.target.closest('[data-tgk]'); if (i) apply(i); });
    d.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { close(); return; } if (ev.key === 'Enter' && ev.target.dataset && ev.target.dataset.tgk) { const all = [...d.querySelectorAll('[data-tgk]')], i = all.indexOf(ev.target), nxt = all[i + 1] && all[i + 1].dataset.tgk; apply(ev.target); const n2 = nxt && d.querySelector(`[data-tgk="${nxt}"]`); if (n2) n2.focus(); } ev.stopPropagation(); });
    d.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (!b) { if (ev.target === d) close(); return; }
      if (b.hasAttribute('data-tgx')) return close();
      if (b.dataset.tgs != null) { tgStep = +b.dataset.tgs; tgRender(d); return; }
      if (b.dataset.tgeq) { setValue('equip.retenue', b.dataset.tgeq); S = C.normalize(S); recompute(true); save(); tgRender(d); return; }
      if (b.hasAttribute('data-tgr')) { tgFields(tgStep).forEach((f) => setValue(f.path, /^profil\./.test(f.path) ? f.model : 0)); S = C.normalize(S); recompute(true); save(); tgRender(d); return; }
      if (b.dataset.tgn) { const n = tgStep + +b.dataset.tgn; if (n >= TG_STEPS.length) return close(); tgStep = Math.max(0, n); tgRender(d); } });
  }
  /* ═══════ Pièces écrites et outils de projet : planning, variantes, optimisation, mémoire, CCTP / BPDE, IQOA, visa, conventions, dictée ═══════ */
  const DOC_CSS = `body{font-family:Arial,Helvetica,sans-serif;color:#111;font-size:10.5pt;line-height:1.45;max-width:180mm;margin:12mm auto}h1{font-size:16pt;margin:0 0 2mm}h2{font-size:12.5pt;margin:8mm 0 3mm;border-bottom:1px solid #222;padding-bottom:1mm}h3{font-size:11pt;margin:5mm 0 2mm}.sub{color:#444;margin-bottom:6mm}ul{margin:1mm 0 2mm;padding-left:0;list-style:none}li{margin:1.2mm 0}li::before{content:"– "}table{border-collapse:collapse;width:100%;margin:2mm 0 4mm;font-size:9.5pt}th,td{border:1px solid #444;padding:1.2mm 2mm;vertical-align:top}th{background:#eceff3;text-align:left}td.n{text-align:right;white-space:nowrap}.cl{font-weight:bold}.box{border:1px solid #444;padding:3mm;margin:3mm 0}.sig td{height:18mm}@media print{body{margin:0 auto}.noprint{display:none}}`;
  function docWin(title, body, print) {
    const w = window.open('', '_blank'); if (!w) { alert('Autorisez les fenêtres surgissantes pour ouvrir le document.'); return; }
    const t0 = esc((S.projet.ouvrage || S.projet.nom || 'Ouvrage') + ' — ' + M.T.nom + ' ' + trvStr(M.S.travees) + ' m');
    w.document.write(`<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${esc(title)} — ${t0}</title><style>${DOC_CSS}</style></head><body><h1>${esc(title)}</h1><div class="sub">${t0} — ${[S.projet.moa, ((S.projet.code || '') + ' ' + (S.projet.version || '')).trim(), today()].filter(Boolean).map(esc).join(' — ')}</div>${body}${print ? '<script>setTimeout(function(){window.print()},400)</' + 'script>' : ''}</body></html>`); w.document.close();
  }
  const n0_ = (v, d) => (v == null || !isFinite(v) ? '—' : (+v).toLocaleString('fr-FR', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }));
  const LI = (L) => '<ul>' + L.filter(Boolean).map((x) => '<li>' + x + '</li>').join('') + '</ul>';
  /* ── Planning des travaux (cadences KLE usuelles, en semaines) ── */
  function planning(MM) {
    MM = MM || M; const sp = MM.supports, piles = sp.filter((x) => x.kind === 'pile'), cul = sp.filter((x) => x.kind === 'culee'), nPieux = sp.reduce((a, x) => a + (x.fo && x.fo.mode === 'pieux' ? (x.fo.n || 0) : 0), 0);
    const nT = MM.S.travees.length, prefa = MM.T.famille === 'poutres', nPou = prefa ? Math.max(1, MM.sec.bear.length) * nT : 0, T = [], add = (t, d, after, lot) => { const s0 = after == null ? 0 : Math.max(...[].concat(after).map((i) => T[i].s + T[i].d)); T.push({ t, s: s0, d: Math.max(1, Math.ceil(d)), lot }); return T.length - 1; };
    const i0 = add('Installation de chantier, accès, implantation', 4, null, 'Préparation');
    const iF = nPieux ? add('Pieux forés (' + nPieux + ' u, 1 atelier, 1 pieu / jour)', nPieux / 5, i0, 'Fondations') : add('Fouilles et béton de propreté', Math.max(2, sp.length / 2), i0, 'Fondations');
    const iS = add('Semelles (' + sp.length + ' appuis, 2 ateliers)', Math.max(2, sp.length / 2) + 1, nPieux ? T.length > 1 ? (iF) : i0 : iF, 'Fondations'); T[iS].s = Math.max(T[iF].s + 2, T[iS].s - Math.ceil(T[iF].d * 0.6));
    const iP = piles.length ? add('Fûts et chevêtres (' + piles.length + ' piles, 2 ateliers)', piles.length * 1.5 + 2, iS, 'Appuis') : iS;
    const iC = add('Culées : murs de front, garde-grève, murs en retour', 6, iS, 'Appuis');
    let iT;
    if (prefa) { const iA = add('Aire de préfabrication, bancs et moules', 4, i0, 'Tablier'); const iPf = add('Préfabrication des poutres (' + nPou + ' u, 2 / semaine)', nPou / 2, iA, 'Tablier'); const iPo = add('Pose des poutres à la grue (' + nPou + ' u, 4 / semaine)', nPou / 4, [iP, iC], 'Tablier'); T[iPo].s = Math.max(T[iPo].s, T[iPf].s + 3); T[iPo].d = Math.max(T[iPo].d, T[iPf].s + T[iPf].d - T[iPo].s + 1);
      iT = add('Hourdis, entretoises et dallettes de continuité (' + nT + ' travées)', nT * 1.5 + 2, iPo, 'Tablier'); T[iT].s = T[iPo].s + 2; }
    else iT = add((MM.T.famille === 'dalle' ? 'Dalle coulée en place sur cintre' : 'Tablier') + ' (' + nT + ' travées, 3 semaines / travée)', nT * 3, [iP, iC], 'Tablier');
    if (MM.T.famille === 'poutres' && T[iT].s + T[iT].d < T[iT].s) T[iT].s = 0;
    const iQ = add('Équipements : étanchéité, corniches, dispositifs de retenue, joints, enrobés', 6, iT, 'Équipements');
    const iD = add('Dalles de transition, remblais techniques, perrés', 4, [iC, iT], 'Équipements');
    add('Épreuves de chargement, finitions et repli', 3, [iQ, iD], 'Réception');
    return T;
  }
  const delai = (MM) => { const T = planning(MM); return Math.max(...T.map((t) => t.s + t.d)); };
  function planningXLSX() {
    const ST = { txt: 0, b: 1, n2: 2, n0: 3, b0: 4, hd: 5, b2: 6, ti: 8, it: 9 }, T = planning(), W = delai(M), ouv = (S.projet.ouvrage || S.projet.nom || 'Ouvrage') + ' — ' + M.T.nom;
    const P = [[{ v: 'PLANNING PRÉVISIONNEL DES TRAVAUX', s: ST.ti }], [{ v: ouv + ' — délai global ' + W + ' semaines (≈ ' + Math.ceil(W / 4.33) + ' mois), cadences à ajuster par l’entreprise', s: ST.it }], [],
      ['N°', 'Lot', 'Tâche', 'Début (sem.)', 'Durée (sem.)', 'Fin (sem.)'].map((v) => ({ v, s: ST.hd })).concat(Array.from({ length: W }, (_, k) => ({ v: k + 1, s: ST.hd })))];
    T.forEach((t, i) => { const r = P.length + 1; P.push([{ v: i + 1, s: ST.n0 }, t.lot, t.t, { v: t.s + 1, s: ST.n0 }, { v: t.d, s: ST.n0 }, { f: `D${r}+E${r}-1`, v: t.s + t.d, s: ST.n0 }].concat(Array.from({ length: W }, (_, k) => (k >= t.s && k < t.s + t.d ? { v: '■', s: ST.hd } : '')))); });
    // suivi des livraisons d'aciers : quantités du dossier par planche et par Ø, livraisons à saisir
    const sets = ferrSets();
    const L = [[{ v: 'SUIVI DES LIVRAISONS D’ACIERS', s: ST.ti }], [{ v: ouv + ' — saisir les bons de livraison (kg) ; l’écart se calcule par rapport au dossier', s: ST.it }], [], ['Planche', 'Ø', 'Dossier (kg)', 'Livraison 1', 'Livraison 2', 'Livraison 3', 'Livraison 4', 'Livré cumulé (kg)', 'Écart (kg)', 'Avancement'].map((v) => ({ v, s: ST.hd }))];
    const l0 = L.length + 1;
    sets.forEach(({ lab, R }) => { const by = {}; R.rows.forEach((r) => { by[r.d] = (by[r.d] || 0) + (r.masse || 0); }); Object.keys(by).sort((a, b) => a - b).forEach((d) => { const rr = L.length + 1; L.push([lab, { v: +d, s: ST.n0 }, { v: by[d], s: ST.n0 }, '', '', '', '', { f: `SUM(D${rr}:G${rr})`, v: 0, s: ST.n0 }, { f: `H${rr}-C${rr}`, v: -by[d], s: ST.n0 }, { f: `IF(C${rr}>0,H${rr}/C${rr},0)`, v: 0, s: 12 }]); }); });
    const lN = L.length; L.push([{ v: 'TOTAL', s: ST.b }, '', { f: `SUM(C${l0}:C${lN})`, s: ST.b0 }, { f: `SUM(D${l0}:D${lN})`, s: ST.b0 }, { f: `SUM(E${l0}:E${lN})`, s: ST.b0 }, { f: `SUM(F${l0}:F${lN})`, s: ST.b0 }, { f: `SUM(G${l0}:G${lN})`, s: ST.b0 }, { f: `SUM(H${l0}:H${lN})`, s: ST.b0 }, { f: `H${lN + 1}-C${lN + 1}`, s: ST.b0 }, { f: `IF(C${lN + 1}>0,H${lN + 1}/C${lN + 1},0)`, s: 12 }]);
    // béton : quantités du métré, coulages à saisir
    const B = [[{ v: 'SUIVI DES BÉTONS ET DES QUANTITÉS', s: ST.ti }], [{ v: ouv + ' — quantités du métré ; saisir les quantités mises en œuvre', s: ST.it }], [], ['Code', 'Désignation', 'Unité', 'Dossier', 'Réalisé', 'Écart', 'Avancement'].map((v) => ({ v, s: ST.hd }))];
    M.metres.filter((m) => m.u !== '%').forEach((m) => { const rr = B.length + 1; B.push([m.code, m.des, m.u, { v: m.q, s: ST.n2 }, '', { f: `E${rr}-D${rr}`, v: -m.q, s: ST.n2 }, { f: `IF(D${rr}>0,E${rr}/D${rr},0)`, v: 0, s: 12 }]); });
    return C.xlsxWorkbook([
      { name: 'Planning', rows: P, cols: [5, 13, 56, 9, 9, 9].concat(Array.from({ length: W }, () => 3)), freeze: 4, landscape: true, active: true },
      { name: 'Suivi aciers', rows: L, cols: [30, 6, 12, 11, 11, 11, 11, 14, 12, 11], freeze: 4, landscape: true },
      { name: 'Suivi quantités', rows: B, cols: [8, 60, 7, 12, 12, 12, 11], freeze: 4, landscape: true },
    ]);
  }
  /* ── Variantes : enregistrement de l'état courant et comparaison (coût, aciers, béton, délai) ── */
  const varKpi = (MM) => ({ beton: MM.kpi.beton, acier: MM.kpi.acier, prec: MM.kpi.prec, metal: MM.kpi.metal, total: MM.total, parM2: MM.kpi.parM2, delai: delai(MM), trv: MM.S.travees.slice(), type: MM.T.nom, h: MM.h });
  function variantesDialog() {
    if ($('.dlg-back')) return; S.variantes = S.variantes || [];
    const cur = varKpi(M), V = S.variantes, row = (k, x, i) => `<tr><td><b>${esc(x.nom)}</b><br><small>${esc(x.k.type)} — ${trvStr(x.k.trv)} m — h = ${fr(x.k.h, 2)} m</small></td><td class="n">${n0_(x.k.beton)}</td><td class="n">${n0_(x.k.acier / 1000, 1)}</td><td class="n">${n0_(x.k.prec / 1000, 1)}</td><td class="n">${n0_(x.k.total / 1e6, 2)}</td><td class="n">${n0_(x.k.parM2)}</td><td class="n">${x.k.delai}</td><td>${i == null ? '<i>projet courant</i>' : `<button type="button" data-r="${i}">Rétablir</button> <button type="button" data-d="${i}" aria-label="Supprimer">✕</button>`}</td></tr>`;
    const best = (f) => Math.min(...[cur].concat(V.map((x) => x.k)).map((k) => k[f]));
    const d = document.createElement('div'); d.className = 'dlg-back';
    d.innerHTML = `<div class="dlg vrep" role="dialog" aria-modal="true" aria-label="Variantes"><h3>Variantes du projet</h3><p class="dlgp">Enregistrez l’état courant comme variante, modifiez le projet, puis comparez. Coût hors taxes (${esc(S.devise || 'MAD')}), délai en semaines (planning prévisionnel).</p>
      <div class="vlist"><table class="vtab"><thead><tr><th>Variante</th><th>Béton (m³)</th><th>Aciers (t)</th><th>Précontr. (t)</th><th>Coût (M)</th><th>Coût / m²</th><th>Délai (sem.)</th><th></th></tr></thead><tbody>${row(0, { nom: 'Projet courant', k: cur })}${V.map((x, i) => row(0, x, i)).join('')}</tbody></table>
      <p class="dlgp">Plus économique : ${n0_(best('total') / 1e6, 2)} M — plus court : ${best('delai')} semaines.</p></div>
      <footer><label class="dl" style="flex:1">Nom de la variante<input name="nv" value="Variante ${V.length + 1}"></label><button type="button" data-s class="pri">Enregistrer l’état courant</button><button type="button" data-x>Fermer</button></footer></div>`;
    document.body.appendChild(d); const close = () => d.remove();
    d.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-x')) return close();
      if (b.hasAttribute('data-s')) { const snap = JSON.parse(JSON.stringify(S)); delete snap.variantes; V.push({ nom: d.querySelector('[name=nv]').value || 'Variante', date: today(), k: cur, S: snap }); save(); close(); variantesDialog(); return; }
      if (b.dataset.d != null) { V.splice(+b.dataset.d, 1); save(); close(); variantesDialog(); return; }
      if (b.dataset.r != null) { const keep = V; S = C.normalize(Object.assign(JSON.parse(JSON.stringify(V[+b.dataset.r].S)), { variantes: keep })); SVc = null; recompute(true); save(); close(); } });
  }
  /* ── Optimisation : nombre de travées pour la longueur franchie, dans le domaine d'emploi du type ── */
  function optimDialog() {
    if ($('.dlg-back')) return;
    const Lt = M.S.travees.reduce((a, x) => a + x, 0), dom = (M.T.dom && (M.T.dom[S.usage] || M.T.dom.route)) || [10, 50], res = [];
    for (let n = 1; n <= 40; n++) { [1, 0.8].forEach((kr) => { if (n < 3 && kr !== 1) return; const Lc = Lt / (n - 2 + 2 * kr), tr = n === 1 ? [Lt] : Array.from({ length: n }, (_, i) => (i === 0 || i === n - 1 ? kr * Lc : Lc)).map((x) => Math.round(x * 100) / 100); if (Math.max(...tr) > dom[1] + 1e-6 || Lc < dom[0] - 1e-6 || Math.min(...tr) < 0.75 * dom[0]) return;
      try { const S2 = JSON.parse(JSON.stringify(S)); delete S2.variantes; S2.travees = tr; const hp = (S2.piles && S2.piles.hauteurs) || []; while (hp.length < n - 1) hp.push(hp[hp.length - 1] || 6); hp.length = Math.max(0, n - 1); S2.ferrOver = {}; S2.ferrAdd = {}; const M2 = C.compute(C.normalize(S2)); res.push({ tr, k: varKpi(M2) }); } catch (e) { /* configuration invalide */ } }); }
    res.sort((a, b) => a.k.total - b.k.total); const cur = M.total;
    const d = document.createElement('div'); d.className = 'dlg-back';
    d.innerHTML = `<div class="dlg vrep" role="dialog" aria-modal="true" aria-label="Optimisation"><h3>Optimisation du découpage en travées</h3><p class="dlgp">Longueur franchie conservée (${fr(Lt, 2)} m), type ${esc(M.T.nom)}, domaine d’emploi ${dom[0]} – ${dom[1]} m ; travées égales ou travées de rive à 0,8 L. Classement par coût total (métré et prix unitaires du projet).</p>
      <div class="vlist"><table class="vtab"><thead><tr><th>Travées (m)</th><th>Béton (m³)</th><th>Aciers (t)</th><th>Coût (M)</th><th>Écart</th><th>Délai (sem.)</th><th></th></tr></thead><tbody>${res.slice(0, 12).map((x, i) => `<tr${i === 0 ? ' class="best"' : ''}><td>${x.tr.length} : ${trvStr(x.tr)}</td><td class="n">${n0_(x.k.beton)}</td><td class="n">${n0_(x.k.acier / 1000, 1)}</td><td class="n">${n0_(x.k.total / 1e6, 2)}</td><td class="n">${(x.k.total >= cur ? '+' : '') + n0_((x.k.total / cur - 1) * 100, 1)} %</td><td class="n">${x.k.delai}</td><td><button type="button" data-i="${i}">Appliquer</button></td></tr>`).join('') || '<tr><td colspan="7">Aucune configuration dans le domaine d’emploi.</td></tr>'}</tbody></table></div>
      <p class="dlgp">À confirmer par les contraintes du site (lit de l’oued, voies franchies, gabarits) que l’optimisation ne connaît pas.</p><footer><button type="button" data-x>Fermer</button></footer></div>`;
    document.body.appendChild(d); const close = () => d.remove();
    d.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (!b) return; if (b.hasAttribute('data-x')) return close(); if (b.dataset.i != null) { setValue('travees.all', res[+b.dataset.i].tr.map((t) => fr(t, 2)).join(' + ')); S = C.normalize(S); recompute(true); save(); close(); } });
  }
  /* ── Mémoire technique / descriptif ── */
  function memoireHTML() {
    const H = S.hyp || {}, sp = M.supports, piles = sp.filter((x) => x.kind === 'pile'), fo = (sp.find((x) => x.fo) || {}).fo || {}, ob = (S.trace && S.trace.obstacle) || {}, prefa = M.T.famille === 'poutres', W = delai(M), k = M.kpi;
    let h = '<h2>1. Objet</h2>' + LI(['Le présent mémoire décrit l’ouvrage ' + esc(S.projet.ouvrage || S.projet.nom || '') + (S.projet.lieu ? ', situé ' + esc(S.projet.lieu) : '') + ', ses matériaux et les méthodes d’exécution retenues.', S.projet.moa ? 'Maître d’ouvrage : ' + esc(S.projet.moa) + '.' : '', 'Phase : ' + esc(S.projet.phase || 'Projet') + '.']);
    h += '<h2>2. Description de l’ouvrage</h2>' + LI(['Type : ' + esc(M.T.nom) + ' — ' + esc(M.T.titre || '') + ' ;', 'Travées : ' + trvStr(M.S.travees) + ' = ' + fr(M.Ltot, 2) + ' m ; ' + (M.T.cont || S.tablier.continu ? 'tablier continu' : 'travées indépendantes') + ' ;', 'Largeur utile ' + fr(M.W, 2) + ' m ; biais ' + fr(S.biais || 100, 1) + ' gr ; hauteur du tablier ' + fr(M.h, 2) + ' m (élancement L/' + Math.round(Math.max(...M.S.travees) / M.h) + ') ;', prefa ? M.sec.bear.length + ' poutres par travée, entraxe ' + fr(M.sec.entraxe || 0, 2) + ' m, hourdis général coulé en place sur prédalles ;' : '', 'Usage : ' + (S.usage === 'rail' ? 'pont-rail' : 'pont-route') + ' ; ' + (ob.type ? 'obstacle franchi : ' + esc(ob.nom || ob.type) + ' ;' : '')]);
    h += '<h2>3. Appuis et fondations</h2>' + LI([sp.filter((x) => x.kind === 'culee').length + ' culées et ' + piles.length + ' piles ;', fo.mode === 'pieux' ? 'Fondations profondes : pieux forés Ø' + fr(fo.D || 1, 2) + ' m, longueur ' + fr(fo.Lp || 15, 2) + ' m, groupes sous semelles de liaison ;' : 'Fondations superficielles sur semelles ;', 'Appareils d’appui en élastomère fretté ; butées transversales sur chaque ligne d’appui.']);
    h += '<h2>4. Matériaux</h2>' + LI(['Béton du tablier ' + esc(H.betonTab || 'C35/45') + ', des appuis ' + esc(H.betonApp || 'C30/37') + ', des fondations ' + esc(H.betonFond || 'C25/30') + ' ;', 'Aciers passifs HA FeE500 ; diamètre maximal HA32 ; paquets de trois barres disposés en triangle ;', (k.prec > 0 ? 'Précontrainte : ' + esc(H.precontrainte || 'T15S — Y1860') + ', procédé à agrément, gaines feuillard injectées au coulis ;' : ''), 'Enrobages : ' + fr(((S.ferrPar || {}).c || 0.03) * 100, 1) + ' cm (élévations), ' + fr(((S.ferrPar || {}).cf || 0.05) * 100, 1) + ' cm (fondations) ; recouvrements ' + ((S.ferrPar || {}).recouv || 50) + ' Ø.']);
    h += '<h2>5. Équipements</h2>' + LI(['Étanchéité par feuille préfabriquée monocouche soudée, couche de roulement en béton bitumineux ;', 'Corniches préfabriquées, dispositifs de retenue, garde-corps ;', 'Joints de chaussée aux abouts ; gargouilles et descentes d’eau ;', 'Dalles de transition aux deux extrémités.']);
    h += '<h2>6. Méthodes d’exécution</h2>' + LI([fo.mode === 'pieux' ? 'Pieux forés à la boue ou sous tubage, contrôle par auscultation sonique (tubes fixés aux cages) ;' : 'Fouilles blindées si nécessaire, béton de propreté ;', 'Fûts coffrés en coffrage métallique, chevêtres sur étaiement ;', prefa ? 'Préfabrication des poutres sur aire de chantier, mise en tension en deux phases, pose à la grue en tandem, contreventement provisoire jusqu’au coulage de l’hourdis ;' : 'Tablier coulé en place sur cintre, par travée, avec reprise sur le cinquième de portée ;', 'Équipements après coulage et décintrement ; épreuves de chargement avant mise en service.']);
    h += '<h2>7. Quantités principales et délai</h2><table><tr><th>Quantité</th><th>Valeur</th></tr><tr><td>Béton</td><td class="n">' + n0_(k.beton) + ' m³</td></tr><tr><td>Aciers passifs</td><td class="n">' + n0_(k.acier / 1000, 1) + ' t</td></tr>' + (k.prec > 0 ? '<tr><td>Aciers de précontrainte</td><td class="n">' + n0_(k.prec / 1000, 1) + ' t</td></tr>' : '') + '<tr><td>Surface du tablier</td><td class="n">' + n0_(k.surf) + ' m²</td></tr><tr><td>Montant estimé HT</td><td class="n">' + n0_(M.total) + ' ' + esc(S.devise || 'MAD') + '</td></tr><tr><td>Délai prévisionnel</td><td class="n">' + W + ' semaines</td></tr></table>';
    return h;
  }
  /* ── CCTP (prescriptions par nature d'ouvrage) et BPDE (bordereau des prix — détail estimatif) ── */
  const CCTP_ART = { betonPref: 'Béton des poutres préfabriquées : classe de résistance du tablier, ciment CEM I 52,5, étuvage éventuel soumis au maître d’œuvre ; tolérances de forme ± 5 mm.', betonTab: 'Béton coulé en place du tablier : classe indiquée aux plans, vibration interne, cure par produit de cure ou arrosage pendant 7 jours.', betonApp: 'Béton des appuis : classe indiquée aux plans, reprises de bétonnage traitées (repiquage et humidification).', betonFond: 'Béton des fondations : classe indiquée aux plans, ciment adapté à l’agressivité du sol (rapport géotechnique).', betonProp: 'Béton de propreté dosé à 150 kg/m³, épaisseur 10 cm.', coffSoigne: 'Coffrages soignés pour parements vus : contreplaqué bakélisé ou métal, joints étanches, huile de décoffrage non tachante.', coffOrd: 'Coffrages ordinaires pour parements cachés.', acierHA: 'Aciers HA FeE500 B500B certifiés ; façonnage à froid aux mandrins KLE ; ligatures à chaque croisement en zones d’about et une sur deux ailleurs ; cales béton.', prec: 'Précontrainte par post-tension, procédé titulaire d’un ATE ; mise en tension contrôlée (allongements ± 5 %) ; injection au coulis dans les 15 jours.', pieu: 'Pieux forés : tolérance d’implantation ± 5 cm, verticalité 1 %, recépage du béton pollué, auscultation sonique de 100 % des pieux.', fouilles: 'Fouilles en terrain de toute nature, blindage si nécessaire, épuisements à la charge de l’entreprise.', remblaiT: 'Remblais techniques en matériaux sélectionnés D ≤ 80 mm, compactés par couches de 30 cm (q3 / q4).', elasto: 'Appareils d’appui en élastomère fretté NF EN 1337-3, posés sur mortier de calage.', joint: 'Joints de chaussée à souffle adapté, pose selon la notice du fournisseur après réglage des appareils d’appui.', etanch: 'Étanchéité par feuille préfabriquée monocouche soudée en plein, relevés en rive, contrôle d’adhérence.', enrobe: 'Couche de roulement en béton bitumineux, épaisseur 8 cm, compacité contrôlée.', retenue: 'Dispositifs de retenue de niveau défini au marché, ancrages scellés dans la longrine.', gardeCorps: 'Garde-corps métalliques galvanisés, montants tous les 1,50 m.', corniche: 'Corniches préfabriquées, éléments de 1,00 m, joints mastic.', gargouille: 'Gargouilles en fonte ou PVC Ø100 avec crapaudine, tous les 12 m environ.' };
  function cctpHTML() {
    const used = [...new Set(M.metres.map((m) => m.key))].filter((k) => CCTP_ART[k]); let h = '<h2>1. Dispositions générales</h2>' + LI(['Travaux exécutés conformément aux Eurocodes et au Fascicule 65 (exécution des ouvrages en béton) ;', 'Documents d’exécution soumis au visa du maître d’œuvre avant tout commencement ;', 'Contrôle intérieur de l’entreprise selon un plan d’assurance qualité (PAQ).']);
    h += '<h2>2. Prescriptions par nature d’ouvrage</h2>' + used.map((k, i) => { const m = M.metres.find((x) => x.key === k); return '<h3>2.' + (i + 1) + ' ' + esc(m.des.replace(/\s*\(.*\)$/, '')) + '</h3>' + LI([CCTP_ART[k]]); }).join('');
    h += '<h2>3. Épreuves et réception</h2>' + LI(['Épreuves de chargement statiques (et dynamiques pour les ponts-rails) selon le Fascicule 61 ;', 'Levé contradictoire des profils et des cotes d’appui ;', 'Dossier des ouvrages exécutés (DOE) remis avant réception.']);
    return h;
  }
  function bpdeHTML() {
    const lots = {}; M.metres.forEach((m) => { (lots[m.lot] = lots[m.lot] || []).push(m); });
    let h = '<h2>Bordereau des prix</h2><table><tr><th>Prix n°</th><th>Désignation et mode de métré</th><th>Unité</th><th>Prix unitaire HT</th></tr>' + M.metres.filter((m) => m.u !== '%').map((m) => '<tr><td>' + esc(m.code) + '</td><td>' + esc(m.des) + (m.rows && m.rows[0] ? '<br><small>Métré : ' + esc(m.rows[0].o || m.rows[0].t || '') + '</small>' : '') + (CCTP_ART[m.key] ? '<br><small>Ce prix rémunère : ' + esc(CCTP_ART[m.key]) + '</small>' : '') + '</td><td>' + esc(m.u) + '</td><td class="n">' + n0_(m.pu, 2) + '</td></tr>').join('') + '</table>';
    h += '<h2>Détail estimatif</h2><table><tr><th>Prix n°</th><th>Désignation</th><th>Unité</th><th>Quantité</th><th>PU HT</th><th>Montant HT</th></tr>' + Object.keys(lots).map((l) => '<tr><th colspan="6">' + esc(l) + '</th></tr>' + lots[l].map((m) => '<tr><td>' + esc(m.code) + '</td><td>' + esc(m.des) + '</td><td>' + esc(m.u) + '</td><td class="n">' + n0_(m.q, 2) + '</td><td class="n">' + n0_(m.pu, 2) + '</td><td class="n">' + n0_(m.mt, 2) + '</td></tr>').join('')).join('') + '<tr><th colspan="5">TOTAL HT</th><th class="n">' + n0_(M.total, 2) + '</th></tr><tr><td colspan="5">TVA 20 %</td><td class="n">' + n0_(M.total * 0.2, 2) + '</td></tr><tr><th colspan="5">TOTAL TTC</th><th class="n">' + n0_(M.total * 1.2, 2) + '</th></tr></table>';
    return h;
  }
  /* ── Inspection IQOA : cotation par partie d'ouvrage, classe de l'ouvrage = la plus défavorable ── */
  const IQ_P = [['fond', 'Fondations et appuis — parties enterrées, affouillements'], ['app', 'Appuis — fûts, chevêtres, culées, murs'], ['aa', 'Appareils d’appui'], ['tab', 'Tablier — structure porteuse'], ['eq', 'Équipements — étanchéité, joints, corniches, retenue, évacuation des eaux'], ['abo', 'Abords — remblais, talus, protections']];
  const IQ_C = ['1', '2', '2E', '3', '3U', 'NE'], IQ_L = { 1: 'bon état apparent', 2: 'défauts des équipements ou désordres mineurs', '2E': 'désordres mineurs à traiter pour éviter une évolution', 3: 'structure altérée, travaux à programmer', '3U': 'structure gravement altérée, travaux urgents', NE: 'non évalué' };
  function iqoaDialog() {
    if ($('.dlg-back')) return; const Q = S.iqoa || { date: today(), insp: '', p: {} };
    const d = document.createElement('div'); d.className = 'dlg-back';
    d.innerHTML = `<form class="dlg vrep" role="dialog" aria-modal="true" aria-label="Inspection IQOA"><h3>Inspection détaillée — cotation IQOA</h3><p class="dlgp">Cotez chaque partie d’ouvrage et décrivez les désordres observés ; le rapport reprend la classe la plus défavorable.</p>
      <div class="vlist"><label class="dl">Date de la visite<input name="date" value="${esc(Q.date)}"></label><label class="dl">Inspecteur<input name="insp" value="${esc(Q.insp || '')}"></label>
      ${IQ_P.map(([k, l]) => { const p = Q.p[k] || { c: 'NE', o: '' }; return `<fieldset><legend>${l}</legend><label class="dl">Classe<select name="c_${k}">${IQ_C.map((c) => `<option${p.c === c ? ' selected' : ''}>${c}</option>`).join('')}</select></label><label class="dl">Désordres et observations<textarea name="o_${k}" rows="2">${esc(p.o)}</textarea></label></fieldset>`; }).join('')}
      <label class="dl">Recommandations<textarea name="rec" rows="3">${esc(Q.rec || '')}</textarea></label></div>
      <footer><button type="button" data-x>Fermer</button><button type="submit" class="pri">Enregistrer et éditer le rapport</button></footer></form>`;
    document.body.appendChild(d); const fm = d.querySelector('form'), close = () => d.remove();
    d.querySelector('[data-x]').addEventListener('click', close); fm.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') close(); ev.stopPropagation(); });
    fm.addEventListener('submit', (ev) => { ev.preventDefault(); const p = {}; IQ_P.forEach(([k]) => { p[k] = { c: fm['c_' + k].value, o: fm['o_' + k].value }; }); S.iqoa = { date: fm.date.value, insp: fm.insp.value, rec: fm.rec.value, p }; save(); close(); docWin('RAPPORT D’INSPECTION DÉTAILLÉE — IQOA', iqoaHTML(), false); });
  }
  function iqoaHTML() {
    const Q = S.iqoa || { p: {} }, rk = (c) => ['NE', '1', '2', '2E', '3', '3U'].indexOf(c), worst = IQ_P.map(([k]) => (Q.p[k] || {}).c || 'NE').reduce((a, c) => (rk(c) > rk(a) ? c : a), 'NE');
    return '<h2>1. Identification</h2>' + LI([esc(S.projet.ouvrage || S.projet.nom || ''), (S.projet.lieu ? esc(S.projet.lieu) + ' ;' : ''), 'Type : ' + esc(M.T.nom) + ', travées ' + trvStr(M.S.travees) + ' m ;', 'Visite du ' + esc(Q.date || '') + (Q.insp ? ' — inspecteur : ' + esc(Q.insp) : '') + '.'])
      + '<h2>2. Cotation par partie d’ouvrage</h2><table><tr><th>Partie</th><th>Classe</th><th>Désordres et observations</th></tr>' + IQ_P.map(([k, l]) => { const p = Q.p[k] || { c: 'NE', o: '' }; return '<tr><td>' + l + '</td><td class="cl">' + p.c + '</td><td>' + esc(p.o || '—').replace(/\n/g, '<br>') + '</td></tr>'; }).join('') + '</table>'
      + '<div class="box"><b>Classe de l’ouvrage : ' + worst + '</b> — ' + IQ_L[worst] + '.</div>' + '<h2>3. Recommandations</h2>' + LI(String(Q.rec || 'Néant.').split(/\n+/).map(esc)) + LI(['Classes : 1 bon état ; 2 défauts des équipements ou désordres mineurs ; 2E désordres à traiter (risque d’évolution) ; 3 structure altérée ; 3U travaux urgents.']);
  }
  /* ── Fiche de visa d'un document de l'entreprise ── */
  function visaDialog() {
    if ($('.dlg-back')) return; const d = document.createElement('div'); d.className = 'dlg-back';
    d.innerHTML = `<form class="dlg" role="dialog" aria-modal="true" aria-label="Fiche de visa"><h3>Fiche de visa — fiche d’observations</h3>
      <label class="dl">Document examiné (titre)<input name="doc" required></label><label class="dl">Référence et indice<input name="ref"></label><label class="dl">Émetteur (entreprise)<input name="emet"></label>
      <label class="dl">Observations (une par ligne)<textarea name="obs" rows="7"></textarea></label>
      <label class="dl">Avis<select name="avis"><option value="VSO">VSO — visa sans observation</option><option value="VAO" selected>VAO — visa avec observations</option><option value="VAO-R">VAO avec retour — à reprendre et à soumettre de nouveau</option><option value="REF">Refusé</option></select></label>
      <footer><button type="button" data-x>Annuler</button><button type="submit" class="pri">Éditer la fiche</button></footer></form>`;
    document.body.appendChild(d); const fm = d.querySelector('form'), close = () => d.remove();
    d.querySelector('[data-x]').addEventListener('click', close); fm.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') close(); ev.stopPropagation(); });
    fm.addEventListener('submit', (ev) => { ev.preventDefault(); const o = fm.obs.value.split(/\n+/).map((x) => x.trim()).filter(Boolean), av = { VSO: 'VSO — visa sans observation', VAO: 'VAO — visa avec observations', 'VAO-R': 'VAO avec retour — document à reprendre et à soumettre de nouveau', REF: 'Refusé' }[fm.avis.value];
      close(); docWin('FICHE DE VISA', '<table><tr><th>Document</th><td>' + esc(fm.doc.value) + '</td></tr><tr><th>Référence</th><td>' + esc(fm.ref.value) + '</td></tr><tr><th>Émetteur</th><td>' + esc(fm.emet.value) + '</td></tr><tr><th>Date d’examen</th><td>' + today() + '</td></tr></table><h2>Observations</h2>' + (o.length ? '<table><tr><th>N°</th><th>Observation</th><th>Réponse de l’émetteur</th></tr>' + o.map((x, i) => '<tr><td>' + (i + 1) + '</td><td>' + esc(x) + '</td><td></td></tr>').join('') + '</table>' : LI(['Néant.'])) + '<div class="box"><b>Avis : ' + esc(av) + '</b></div><table class="sig"><tr><th>Établi par</th><th>Vérifié par</th><th>Approuvé par</th></tr><tr><td>' + esc(S.projet.dessine || '') + '</td><td>' + esc(S.projet.verifie || '') + '</td><td>' + esc(S.projet.valide || '') + '</td></tr></table>', false); });
  }
  /* ── Conventions KLE ── */
  function conventionsHTML() {
    const F = window.FERR || {}, MD = F.MANDRIN_KLE || {};
    return '<h2>1. Dessin</h2>' + LI(['Jamais de jaune, ni pour les traits ni pour les textes ;', 'Hauteurs de texte NF EN ISO 3098 : 1,8 mm au moins au tirage (2,5 · 3,5 · 5 · 7 mm) ;', 'Format automatique A0 / A1 / A2 selon les vues ;', 'Nomenclature au format KLE (repère, Ø, croquis coté, nombre, longueur, masse) ;', 'Calques KLE : KLE-Contour, KLE-Axe, ACIERS, KLE-Gaines, KLE-Cables, cotations.'])
      + '<h2>2. Ferraillage</h2>' + LI(['Diamètre maximal HA32 (le HA40 n’est pas disponible au Maroc) ;', 'Paquets de trois barres toujours disposés en triangle ;', 'Fûts : taux d’acier longitudinal ≤ 3 % ;', 'Enrobages par défaut 3 cm, 5 cm en milieu agressif — toujours demandés au projeteur ;', 'Recouvrements 50 Ø par défaut — toujours demandés au projeteur ;', 'Espacement libre ≥ max(1,5 Ø ; 2 cm) ; maille supérieure laissant passer l’aiguille vibrante ;', 'Barres livrées en 12 m (découpe optimisée), sauf poutres préfabriquées (sur commande).'])
      + (Object.keys(MD).length ? '<h3>Mandrins KLE</h3><table><tr><th>Ø (mm)</th><th>Mandrin (cm)</th></tr>' + Object.keys(MD).map((k) => '<tr><td>HA' + k + '</td><td class="n">' + (typeof MD[k] === 'object' ? JSON.stringify(MD[k]) : MD[k]) + '</td></tr>').join('') + '</table>' : '')
      + '<h2>3. Notes de calcul</h2>' + LI(['Présentation en tirets ; raisonnements posés comme la résolution d’un problème (étapes, formules aérées) ;', 'Argumentation par les guides SETRA et les Eurocodes ;', 'Sections d’acier de précontrainte en mm² ;', 'Courbe enveloppe des moments sur tout l’ouvrage, sans remplissage ;', 'Répartition transversale des ponts-dalles par Guyon-Massonnet ;', 'Vocabulaire : « tabliers juxtaposés », « classe II ».'])
      + '<h2>4. Démolition au-dessus des voies</h2>' + LI(['Scier d’abord en long, en bandes solidaires des rives ; tendre la grue au poids de la bande ; scier ensuite en travers ;', 'Jamais une bande seule sur sa portée ; vérifier l’état « scié d’un côté, tenu par la grue, encastré de l’autre ».']);
  }
  /* ── Import du terrain naturel : DXF (profil en long 2D ou points 3D) ou fichier texte X Y Z / PK Z ── */
  function tnParse(txt, name) {
    const P = [];
    if (/\.dxf$/i.test(name) || /^\s*0\s*\r?\n\s*SECTION/.test(txt)) {
      const L = txt.split(/\r?\n/).map((x) => x.trim()); let cur = null, ent = '', elev = 0;
      for (let i = 0; i + 1 < L.length; i += 2) { const c = +L[i], v = L[i + 1];
        if (c === 0) { if (cur && cur.x != null && cur.y != null) P.push([cur.x, cur.y, cur.z != null ? cur.z : elev]); ent = v; cur = /^(POINT|VERTEX)$/.test(v) ? {} : null; if (v === 'LWPOLYLINE') elev = 0; continue; }
        if (ent === 'LWPOLYLINE') { if (c === 38) elev = +v; if (c === 10) { cur = { x: +v }; } if (c === 20 && cur) { cur.y = +v; P.push([cur.x, cur.y, elev]); cur = null; } continue; }
        if (ent === 'LINE') { if (c === 10) cur = { x: +v }; if (c === 20 && cur) cur.y = +v; if (c === 30 && cur) { cur.z = +v; P.push([cur.x, cur.y, cur.z]); cur = null; } if (c === 11) cur = { x: +v }; if (c === 21 && cur) cur.y = +v; if (c === 31 && cur) { cur.z = +v; P.push([cur.x, cur.y, cur.z]); cur = null; } continue; }
        if (cur) { if (c === 10) cur.x = +v; if (c === 20) cur.y = +v; if (c === 30) cur.z = +v; }
      }
    } else txt.split(/\r?\n/).forEach((l) => { const n = (l.replace(/(\d),(\d)/g, '$1.$2').match(/-?\d+(?:\.\d+)?/g) || []).map(Number); if (n.length >= 3) P.push([n[n.length - 3], n[n.length - 2], n[n.length - 1]]); else if (n.length === 2) P.push([n[0], n[1], null]); });
    return P.filter((p) => p.every((v) => v == null || isFinite(v)));
  }
  function tnImport() {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.dxf,.DXF,.xyz,.XYZ,.txt,.csv';
    inp.addEventListener('change', () => { const f = inp.files && inp.files[0]; if (!f) return; const rd = new FileReader();
      rd.onload = () => { const P = tnParse(String(rd.result), f.name), t = S.trace = S.trace || {}; if (!P.length) { alert('Aucun point lu dans ' + f.name + '.'); return; }
        let pz = [];
        const flat = P.every((p) => p[2] == null || Math.abs(p[2]) < 1e-9);
        if (flat) pz = P.map((p) => [p[0], p[1]]);   // profil en long : X = PK, Y = Z
        else { const T = C.normalize(S).trace, a = (T.pk0 || 0) - 60, b = (T.pk0 || 0) + M.Ltot + 60, ax = []; for (let pk = a; pk <= b; pk += 0.5) { const q = C.xyAt(T, pk); ax.push([pk, q.X, q.Y]); }
          P.forEach((p) => { let best = null, d0 = 1e18; for (const q of ax) { const d = (q[1] - p[0]) ** 2 + (q[2] - p[1]) ** 2; if (d < d0) { d0 = d; best = q; } } if (best && Math.sqrt(d0) <= 15) pz.push([best[0], p[2]]); }); }
        pz.sort((u, v) => u[0] - v[0]); const red = []; pz.forEach((p) => { const l = red[red.length - 1]; if (!l || p[0] - l[0] >= 0.5) red.push(p); });
        const step = Math.max(1, Math.ceil(red.length / 130)), K = red.filter((_, i) => i % step === 0 || i === red.length - 1);
        if (!K.length) { alert('Aucun point à moins de 15 m de l’axe du tracé : vérifier le système de coordonnées (X0, Y0, gisement).'); return; }
        setValue('trace.tnTxt', K.map((p) => (Math.round(p[0] * 100) / 100) + ';' + (Math.round(p[1] * 100) / 100)).join(' ').slice(0, 2000)); S = C.normalize(S); recompute(true); save();
        vToast('Terrain naturel importé', [f.name + ' : ' + P.length + ' points lus, ' + K.length + ' retenus (' + (flat ? 'profil en long X = PK, Y = Z' : 'points projetés sur l’axe, à 15 m au plus') + ').']); };
      rd.readAsText(f); });
    inp.click();
  }
  /* ── Import d'une nomenclature d'aciers d'un ancien dossier (Excel / CSV) et comparaison avec le dossier courant ── */
  function nomImport() {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.xlsx,.xls,.csv,.txt';
    inp.addEventListener('change', async () => { const f = inp.files && inp.files[0]; if (!f) return; let rows = [];
      try {
        if (/\.xlsx?$/i.test(f.name)) { if (!window.XLSX) await new Promise((ok, ko) => { const sc = document.createElement('script'); sc.src = 'vendor/xlsx.full.min.js'; sc.onload = ok; sc.onerror = ko; document.head.appendChild(sc); }); const wb = window.XLSX.read(await f.arrayBuffer(), { type: 'array' }); wb.SheetNames.forEach((n) => { rows = rows.concat(window.XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true })); }); }
        else rows = (await f.text()).split(/\r?\n/).map((l) => l.split(/[;\t]/));
      } catch (e) { alert('Lecture impossible : ' + (e.message || e)); return; }
      // repérage des colonnes : Ø (diamètre), nombre, longueur, masse
      let hi = -1, col = {}; rows.slice(0, 40).some((r, i) => { const c = {}; (r || []).forEach((v, j) => { const t = String(v || '').toLowerCase(); if (/^(ø|diam|Ø|phi|d\b)/i.test(t) || /diam/.test(t)) c.d = j; else if (/^(nb|nombre|nbre|qt)/.test(t)) c.n = j; else if (/long/.test(t)) c.L = j; else if (/(masse|poids|kg)/.test(t)) c.m = j; }); if (c.d != null && (c.m != null || (c.n != null && c.L != null))) { hi = i; col = c; return true; } return false; });
      if (hi < 0) { alert('Colonnes « Ø », « Nombre », « Longueur » ou « Masse » introuvables dans ' + f.name + '.'); return; }
      const ML_ = { 6: 0.222, 8: 0.395, 10: 0.617, 12: 0.888, 14: 1.208, 16: 1.578, 20: 2.466, 25: 3.854, 32: 6.313, 40: 9.865 }, old = {};
      rows.slice(hi + 1).forEach((r) => { const d = parseFloat(String(r[col.d] || '').replace(/[^\d.,]/g, '').replace(',', '.')); if (!ML_[d]) return; const nb = (j) => (j == null ? NaN : parseFloat(String(r[j] == null ? '' : r[j]).replace(',', '.'))); let m = nb(col.m); if (!isFinite(m) || m <= 0) m = nb(col.n) * nb(col.L) * ML_[d]; if (isFinite(m) && m > 0) old[d] = (old[d] || 0) + m; });
      const cur = {}; ferrSets().forEach(({ R }) => R.rows.forEach((r) => { cur[r.d] = (cur[r.d] || 0) + (r.masse || 0); }));
      S.imports = S.imports || []; S.imports.push({ nom: f.name, date: today(), kg: old }); save();
      const D = [...new Set(Object.keys(old).concat(Object.keys(cur)))].map(Number).sort((a, b) => a - b), tO = D.reduce((a, d) => a + (old[d] || 0), 0), tC = D.reduce((a, d) => a + (cur[d] || 0), 0);
      const d = document.createElement('div'); d.className = 'dlg-back';
      d.innerHTML = `<div class="dlg vrep" role="dialog" aria-modal="true" aria-label="Comparaison des nomenclatures"><h3>Ancien dossier — ${esc(f.name)}</h3><p class="dlgp">Masses d’aciers par diamètre : nomenclature importée et dossier courant.</p><div class="vlist"><table class="vtab"><thead><tr><th>Ø</th><th>Ancien dossier (kg)</th><th>Dossier courant (kg)</th><th>Écart</th></tr></thead><tbody>${D.map((x) => `<tr><td>HA${x}${x >= 40 ? ' <b>(non disponible au Maroc)</b>' : ''}</td><td class="n">${n0_(old[x] || 0)}</td><td class="n">${n0_(cur[x] || 0)}</td><td class="n">${old[x] ? ((cur[x] || 0) >= old[x] ? '+' : '') + n0_(((cur[x] || 0) / old[x] - 1) * 100, 1) + ' %' : '—'}</td></tr>`).join('')}<tr class="best"><td><b>Total</b></td><td class="n"><b>${n0_(tO)}</b></td><td class="n"><b>${n0_(tC)}</b></td><td class="n">${tO ? ((tC >= tO ? '+' : '') + n0_((tC / tO - 1) * 100, 1) + ' %') : '—'}</td></tr></tbody></table></div><footer><button type="button" data-x>Fermer</button></footer></div>`;
      document.body.appendChild(d); d.querySelector('[data-x]').addEventListener('click', () => d.remove()); });
    inp.click();
  }
  /* ── Dictée : commandes vocales simples en français ── */
  const NUMW = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16, vingt: 20, trente: 30, quarante: 40, cinquante: 50 };
  function vToast(title, lines) { let t = document.getElementById('vocT'); if (t) t.remove(); t = document.createElement('div'); t.id = 'vocT'; t.className = 'dost'; t.setAttribute('role', 'status'); t.innerHTML = '<div class="dsh"><b>' + esc(title) + '</b></div><div style="padding:0 12px 10px">' + lines.map(esc).join('<br>') + '</div>'; document.body.appendChild(t); setTimeout(() => t.remove(), 6000); }
  function voiceParse(t) {
    t = ' ' + String(t || '').toLowerCase().replace(/(\d)\s*virgule\s*(\d)/g, '$1.$2').replace(/(\d),(\d)/g, '$1.$2') + ' '; Object.keys(NUMW).forEach((w) => { t = t.replace(new RegExp('\\b' + w + '\\b', 'g'), String(NUMW[w])); });
    const out = [], num = '(\\d+(?:\\.\\d+)?)';
    let m = t.match(new RegExp(num + '\\s*(?:travées?)\\s*(?:de)?\\s*' + num)) || t.match(new RegExp('travées?\\s*' + num + '\\s*(?:fois|x|×)\\s*' + num));
    if (m) out.push(['travees.all', Array.from({ length: Math.min(40, +m[1]) }, () => m[2]).join(' + '), m[1] + ' travées de ' + m[2] + ' m']);
    else if ((m = t.match(/travées?\s*((?:\d+(?:\.\d+)?\s*(?:plus|\+|et)?\s*)+)/))) { const L = m[1].match(/\d+(?:\.\d+)?/g) || []; if (L.length) out.push(['travees.all', L.join(' + '), 'travées ' + L.join(' + ') + ' m']); }
    if ((m = t.match(new RegExp('biais\\s*(?:de)?\\s*' + num)))) out.push(['biais', +m[1], 'biais ' + m[1] + ' gr']);
    if ((m = t.match(new RegExp('(?:hauteur des piles|piles? de)\\s*' + num)))) out.push(['piles.all', +m[1], 'piles de ' + m[1] + ' m']);
    if ((m = t.match(/\b(vipp|ppba|psida|psidp|psi da|psi dp|prp|mixte)\b/))) out.push(['tablier.type', m[1].replace(' ', '').toUpperCase(), 'type ' + m[1].replace(' ', '').toUpperCase()]);
    if (/pont[- ]rail|ferroviaire/.test(t)) out.push(['usage', 'rail', 'pont-rail']); else if (/pont[- ]route|routier/.test(t)) out.push(['usage', 'route', 'pont-route']);
    if ((m = t.match(new RegExp('pieux?\\s*(?:de|diamètre)?\\s*' + num)))) out.push(['fond.diam', +m[1] > 5 ? +m[1] / 100 : +m[1], 'pieux Ø' + m[1]]);
    return out;
  }
  function voiceInput() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const apply = (txt) => { const A = voiceParse(txt); if (!A.length) { vToast('Dictée', ['« ' + txt + ' »', 'Aucune commande reconnue. Exemples : « 3 travées de 25 », « biais 80 », « piles de 7,5 », « PSIDA », « pont-rail ».']); return; }
      A.forEach(([k, v]) => { if (k === 'piles.all') { S.piles.hauteurs = S.piles.hauteurs.map(() => v); SVc = null; } else setValue(k, v); }); S = C.normalize(S); recompute(true); save();
      vToast('Dictée appliquée', ['« ' + txt + ' »'].concat(A.map((a) => '→ ' + a[2]))); };
    if (!SR) { const t = prompt('La dictée n’est pas disponible dans ce navigateur. Tapez la commande (ex. « 3 travées de 25, biais 80 ») :'); if (t) apply(t); return; }
    const r = new SR(); r.lang = 'fr-FR'; r.interimResults = false; r.maxAlternatives = 1;
    r.onresult = (ev) => apply(ev.results[0][0].transcript); r.onerror = (ev) => alert('Dictée interrompue : ' + ev.error); r.start();
    vToast('Dictée', ['Parlez : « 3 travées de 25 », « biais 80 », « piles de 7,5 »…']);
  }
  /* Données complémentaires de la note (hydraulique, séisme, levage, démolition) — S.noteD */
  const ND0 = { Q: 0, B: 0, Ks: 30, I: 0.5, d50: 2, A: 0.10, Sg: 1.2, Ii: 1.3, q: 1.5, dem: false, bd: 1.5, recalc: false, phi: 30 };
  const ND = () => Object.assign({}, ND0, S.noteD || {});
  function noteDataDialog() {
    if ($('.dlg-back')) return; const D = ND();
    const f = (k, l, u) => `<label class="dl"><span>${l}${u ? ' (' + u + ')' : ''}</span><input name="${k}" value="${String(D[k]).replace('.', ',')}" inputmode="decimal"></label>`;
    const d = document.createElement('div'); d.className = 'dlg-back';
    d.innerHTML = `<form class="dlg wide" role="dialog" aria-modal="true" aria-label="Données de la note"><h3>Données complémentaires de la note</h3><p class="dlgp">Laissez 0 pour ne pas traiter un chapitre.</p>
      <fieldset><legend>Hydraulique (ouvrage sur oued)</legend><div class="fs2">${f('Q', 'Débit de projet Q', 'm³/s')}${f('B', 'Largeur du lit mineur B (0 = 60 % de la longueur)', 'm')}${f('Ks', 'Strickler K<sub>s</sub>', 'm^1/3/s')}${f('I', 'Pente du lit', '%')}${f('d50', 'Diamètre médian d<sub>50</sub>', 'mm')}</div></fieldset>
      <fieldset><legend>Séisme (RPS 2000)</legend><div class="fs2">${f('A', 'Accélération de zone A', 'g')}${f('Sg', 'Coefficient de site S', '')}${f('Ii', 'Coefficient d’importance I', '')}${f('q', 'Coefficient de comportement q', '')}</div></fieldset>
      <fieldset><legend>Démolition d’un tablier existant</legend><label class="dr"><input type="checkbox" name="dem"${D.dem ? ' checked' : ''}><span>Traiter la démolition par phases</span></label>${f('bd', 'Largeur des bandes sciées', 'm')}</fieldset>
      <fieldset><legend>Sol des culées (stabilité)</legend>${f('phi', 'Angle de frottement du remblai et du sol φ', '°')}</fieldset>
      <fieldset><legend>Ouvrage existant</legend><label class="dr"><input type="checkbox" name="recalc"${D.recalc ? ' checked' : ''}><span>Note de recalcul : les armatures des plans (corrigées repère par repère) sont les armatures existantes</span></label></fieldset>
      <footer><button type="button" data-x>Annuler</button><button type="submit" class="pri">Enregistrer</button></footer></form>`;
    document.body.appendChild(d); const fm = d.querySelector('form'), close = () => d.remove();
    d.querySelector('[data-x]').addEventListener('click', close); fm.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') close(); ev.stopPropagation(); });
    fm.addEventListener('submit', (ev) => { ev.preventDefault(); const o = {}; Object.keys(ND0).forEach((k) => { if (k === 'recalc') o.recalc = fm.recalc.checked; else if (k === 'dem') o.dem = fm.dem.checked; else { const v = parseFloat(String(fm[k].value).replace(',', '.')); o[k] = isFinite(v) ? v : ND0[k]; } }); S.noteD = o; save(); close(); });
  }
  function noteExtra(K) {
    const { n2, eq, fr_, step, ul, T, get, asB, lab, fp, fyd, fck, H } = K, D = ND(), g9 = 9.81, an = M.an;
    let h = '';
    const fckA = fck(H.betonApp || 'C30/37'), fckT = fck(H.betonTab || 'C35/45'), fcdA = fckA / 1.5, fctm = (f) => 0.3 * Math.pow(f, 2 / 3);
    // ── effort tranchant ──
    const P = get('piles'), Pt = get('poutre'), Dl = get('dalle'); let tv = '';
    if (P && P.R.comps) { const c = P.R.comps.find((x) => x.struct === 'chev'); if (c) { const g = c.g, bS = c.bars.find((b) => /supérieurs/.test(b.role || '')), cad = c.bars.find((b) => /^(Cadres|Étriers)/.test(b.role || '')), xa = (g.xa || []).slice().sort((a, b) => a - b), xs = (g.xs || [g.L / 2]);
      const V = Math.max(g.R || 0, xa.filter((x) => x < xs[0]).length * (g.R || 0)), d = g.h - fp.c - 0.05, z = 0.9 * d, Asws = V / (z * fyd * 1000) * 1e4, nb = cad && /intérieurs/.test(cad.role || '') ? 4 : (g.b > 1.4 ? 4 : 2), Ar = cad ? nb * Math.PI * cad.d * cad.d / 4 / 100 / (cad.esp || 0.15) : 0;
      tv += step('Chevêtre des piles', ul(['Effort tranchant au nu du fût : V<sub>Ed</sub> = ' + n2(V, 0) + ' kN ;']) + eq('A<sub>sw</sub>/s', fr_('V<sub>Ed</sub>', 'z · f<sub>yd</sub> · cot θ') + ' = ' + fr_(n2(V, 0) + ' × 10<sup>−3</sup>', n2(z, 3) + ' × ' + n2(fyd, 1) + ' × 1') + ' = ' + n2(Asws, 1) + ' cm²/m') + eq('V<sub>Rd,max</sub>', '0,5 · ν · b · z · f<sub>cd</sub> = ' + n2(0.5 * 0.6 * (1 - fckA / 250) * g.b * z * fcdA * 1000, 0) + ' kN') + ul(['Retenu : ' + nb + ' branches ' + lab(cad).replace(/^\d+ /, '') + ' e = ' + n2(cad ? cad.esp : 0, 3) + ' m → ' + n2(Ar, 1) + ' cm²/m — ' + (Ar >= Asws - 1e-6 ? 'vérifié.' : '<b>à renforcer</b>.')])); } }
    if (Pt) { const g = Pt.R.geom, z0 = Pt.R.bars.find((b) => b.zone && b.zone.nm === '0'), d = (g.hb || 2) - 0.10, z = 0.9 * d, Asws = (g.Ved || 0) / (z * fyd * 1000) * 1e4, Ar = z0 ? 2 * Math.PI * z0.d * z0.d / 4 / 100 / z0.zone.s : 0;
      tv += step('Poutres — zone d’appui (zone 0)', eq('A<sub>sw</sub>/s', fr_('V<sub>Ed</sub>', 'z · f<sub>yd</sub>') + ' = ' + fr_(n2(g.Ved, 0) + ' × 10<sup>−3</sup>', n2(z, 3) + ' × ' + n2(fyd, 1)) + ' = ' + n2(Asws, 1) + ' cm²/m') + ul(['Retenu : étriers 2 branches HA' + (z0 ? z0.d : '') + ' e = ' + n2(z0 ? z0.zone.s : 0) + ' m → ' + n2(Ar, 1) + ' cm²/m' + (Ar >= Asws - 1e-6 ? ' — vérifié.' : ' — compléments par la précontrainte (effort tranchant réduit de la composante verticale des câbles relevés) à justifier sur le plan de câblage.')])); }
    if (Dl && an && an.pts) { const Vm = Math.max(...an.pts.map((q) => Math.max(Math.abs(q.VeluMax || 0), Math.abs(q.VeluMin || 0)))) / Math.max(1, M.W), d = (Dl.R.geom.h || M.h) - fp.c - 0.016, k = Math.min(2, 1 + Math.sqrt(0.2 / d)), I1 = Dl.R.bars.find((b) => /^LIT1/.test(b.role)), rho = Math.min(0.02, asB(I1) / 1e4 / d), vRd = Math.max(0.12 * k * Math.pow(100 * rho * fckT, 1 / 3), 0.035 * Math.pow(k, 1.5) * Math.sqrt(fckT)) * d * 1000;
      tv += step('Dalle — effort tranchant par mètre de largeur', ul(['V<sub>Ed</sub> = ' + n2(Vm, 0) + ' kN/m ;']) + eq('k', '1 + √(200 / d) = ' + n2(k, 2)) + eq('V<sub>Rd,c</sub>', '0,12 · k · (100 ρ<sub>l</sub> f<sub>ck</sub>)<sup>1/3</sup> · b · d = ' + n2(vRd, 0) + ' kN/m') + ul([Vm <= vRd ? 'V<sub>Ed</sub> ≤ V<sub>Rd,c</sub> : pas d’armatures d’effort tranchant requises (épingles de montage seulement).' : 'V<sub>Ed</sub> > V<sub>Rd,c</sub> : armatures d’effort tranchant requises sur les zones d’appui ;']) + (Vm > vRd ? (() => { const A = Vm / (0.9 * d * fyd * 1000) * 1e4, ep = Dl.R.bars.find((b) => /pingle/i.test(b.role || '')), sp = ep ? (ep.esp || 0.30) : 0.30, nm = A * sp * sp, dd = [10, 12, 14, 16, 20].find((x) => Math.PI * x * x / 400 >= nm) || 20; return eq('A<sub>sw</sub>/s', fr_('V<sub>Ed</sub>', '0,9 d · f<sub>yd</sub>') + ' = ' + n2(A, 1) + ' cm²/m par mètre de largeur') + ul(['Épingles HA' + dd + ' à maille ' + n2(sp) + ' × ' + n2(sp) + ' m (' + n2(Math.PI * dd * dd / 400, 2) + ' cm² ≥ ' + n2(nm, 2) + ' cm² par épingle) sur une bande de ' + n2(Math.max(1, 2 * d), 2) + ' m de part et d’autre des lignes d’appui.']); })() : '')); }
    if (tv) h += T('Effort tranchant (EC2 6.2, modèle bielles-tirants, θ = 45°)') + tv;
    // ── ELS ──
    if (Dl && an && an.pts) { const g = Dl.R.geom, d = (g.h || M.h) - fp.c - 0.016, z = 0.9 * d, Ms = Math.max(...an.pts.map((q) => q.MelsMax || 0)) / Math.max(1, M.W), I1 = Dl.R.bars.find((b) => /^LIT1/.test(b.role)), ren = Dl.R.bars.find((b) => b.ren), As = (asB(I1) + asB(ren)) / 1e4, ss = Ms / (z * As) / 1000;
      h += T('États limites de service — dalle') + eq('σ<sub>s</sub>', fr_('M<sub>Eds</sub>', 'z · A<sub>s</sub>') + ' = ' + fr_(n2(Ms, 1) + ' × 10<sup>−3</sup>', n2(z, 3) + ' × ' + n2(As * 1e4, 1) + ' × 10<sup>−4</sup>') + ' = ' + n2(ss, 0) + ' MPa') + ul(['Limite (EC2 7.2) : 0,8 f<sub>yk</sub> = 400 MPa — ' + (ss <= 400 ? 'vérifié.' : '<b>dépassée</b>.'), 'Maîtrise de la fissuration : ' + (ss <= 240 ? 'σ<sub>s</sub> ≤ 240 MPa, ouverture w<sub>k</sub> ≤ 0,3 mm avec Ø ≤ 25 mm (tableau 7.2N).' : 'contrainte élevée : réduire le diamètre ou l’espacement (tableaux 7.2N / 7.3N).')]); }
    // ── semelles sur pieux : bielles ──
    let bl = ''; [['piles', P], ['culees', get('culees')]].forEach(([k, A]) => { if (!A || !A.R.comps) return; const sp = k === 'piles' ? M.supports.find((x) => x.kind === 'pile' && x.fo && x.fo.mode === 'pieux') : M.supports.find((x) => x.kind === 'culee' && x.fo && x.fo.mode === 'pieux'); const c = A.R.comps.find((x) => x.struct === 'sem'); if (!sp || !c) return;
      const fo = sp.fo, N = sp.elu || 0, e = c.g.e, d = e - fp.cf - 0.05, s1 = fo.s || 3, bF = (P && P.R.comps.find((x) => x.struct === 'fut') || { g: { D: 1.2 } }).g.D || 1.2, nP = fo.n || 4, Np = N / nP, T1 = Np * (s1 / 2 - bF / 4) / d * ((fo.m || 2)), As = T1 / (fyd * 1000) * 1e4, b1 = c.bars[0], Ar = asB(b1) * (c.g.B || 1);
      bl += step((k === 'piles' ? 'Semelle des piles' : 'Semelle des culées') + ' — ' + nP + ' pieux Ø' + n2(fo.D) + ', entraxe ' + n2(s1) + ' m', ul(['N<sub>Ed</sub> = ' + n2(N, 0) + ' kN ; effort par pieu N<sub>p</sub> = ' + n2(Np, 0) + ' kN ;']) + eq('T', 'm · N<sub>p</sub> · ' + fr_('s/2 − b/4', 'd') + ' = ' + fr_(n2(fo.m || 2, 0) + ' × ' + n2(Np, 0) + ' × (' + n2(s1 / 2) + ' − ' + n2(bF / 4) + ')', n2(d, 3)) + ' = ' + n2(T1, 0) + ' kN') + eq('A<sub>s</sub>', fr_('T', 'f<sub>yd</sub>') + ' = ' + n2(As, 1) + ' cm²') + ul(['Aciers inférieurs dans la largeur de la semelle : ' + lab(b1) + ' → ' + n2(Ar, 1) + ' cm² — ' + (Ar >= As - 1e-6 ? 'vérifié (tirants concentrés sur les têtes de pieux, bandes de largeur 3 Ø pieu).' : '<b>à renforcer</b>.')])); });
    if (bl) h += T('Semelles sur pieux — méthode des bielles (guide SETRA PP73)') + bl;
    // ── pieux : portance (Fascicule 62 titre V, méthode pressiométrique) ──
    const sp = M.supports.find((x) => x.fo && x.fo.mode === 'pieux'), cs = S.sps && (S.sps.couches || S.sps.layers);
    if (sp) { const fo = sp.fo, Dp = fo.D || 1, Lp = fo.Lp || 15, Ap = Math.PI * Dp * Dp / 4, per = Math.PI * Dp;
      if (cs && cs.length) { let Qs = 0, z = 0; const rows = []; cs.forEach((c) => { const z1 = Math.max(0, c.z1 != null ? c.z1 : c.z || 0), z2 = Math.min(Lp, c.z2 != null ? c.z2 : z1 + 1), pl = (c.pl || c.ple || 1); if (z2 <= z1) return; const qs = Math.min(0.12, Math.max(0.02, pl * 0.04)); Qs += qs * 1000 * per * (z2 - z1); rows.push('Couche ' + n2(z1) + ' – ' + n2(z2) + ' m : p<sub>l</sub>* = ' + n2(pl, 2) + ' MPa → q<sub>s</sub> = ' + n2(qs * 1000, 0) + ' kPa'); });
        const last = cs.filter((c) => (c.z1 != null ? c.z1 : c.z || 0) < Lp).pop() || cs[cs.length - 1], ple = last.pl || last.ple || 1, Qp = 1.1 * ple * 1000 * Ap, Qu = Qp + Qs, Qc = 0.5 * Qp + 0.7 * Qs;
        h += T('Pieux — portance (Fascicule 62 titre V, méthode pressiométrique)') + ul(rows) + eq('Q<sub>pu</sub>', 'k<sub>p</sub> · p<sub>le</sub>* · A = 1,1 × ' + n2(ple, 2) + ' × ' + n2(Ap, 3) + ' = ' + n2(Qp, 0) + ' kN') + eq('Q<sub>su</sub>', 'Σ q<sub>s</sub> · π D · h = ' + n2(Qs, 0) + ' kN') + eq('Q<sub>c</sub>', '0,5 Q<sub>pu</sub> + 0,7 Q<sub>su</sub> = ' + n2(Qc, 0) + ' kN') + ul(['ELU fondamental : Q<sub>u</sub>/1,4 = ' + n2(Qu / 1.4, 0) + ' kN ≥ N<sub>pieu</sub> = ' + n2(fo.Npieu || 0, 0) + ' kN — ' + (Qu / 1.4 >= (fo.Npieu || 0) ? 'vérifié.' : '<b>insuffisant : allonger ou élargir les pieux</b>.'), 'ELS caractéristique : Q<sub>c</sub>/1,1 = ' + n2(Qc / 1.1, 0) + ' kN.', 'Frottement q<sub>s</sub> estimé d’après p<sub>l</sub>* (courbes Q1 à Q5, pieux forés) : à confirmer avec le rapport géotechnique.']);
      } else h += T('Pieux — portance') + ul(['Effort par pieu : N = ' + n2(fo.Npieu || 0, 0) + ' kN (Ø' + n2(Dp) + ', L = ' + n2(Lp) + ' m) ;', 'Importer un sondage pressiométrique (Géotechnique) pour la justification de la portance selon le Fascicule 62 titre V.']);
    }
    // ── appareils d'appui ──
    const apl = []; M.supports.forEach((x) => { const seen = {}; (x.lines || []).forEach((l) => { if (!l.app || !l.app.a) return; const k = l.app.des + '|' + Math.round(l.app.sigma * 100); if (seen[k]) return; seen[k] = 1; apl.push([x.id, l]); }); });
    if (apl.length) h += T('Appareils d’appui en élastomère fretté (guide SETRA)') + ul(apl.map(([id, l]) => id + ' : ' + l.app.des + ' — R<sub>ELU</sub> = ' + n2(l.Rb || l.elu / Math.max(1, l.nb || 1), 0) + ' kN ; σ<sub>m</sub> = ' + n2(l.app.sigma, 2) + ' MPa ' + (l.app.sigma <= 15 ? '≤ 15 MPa — vérifié.' : '> 15 MPa — <b>appareil à agrandir</b>.')));
    // ── stabilité des culées ──
    { const tg = Math.tan(D.phi * Math.PI / 180), Ka = Math.pow(Math.tan(Math.PI / 4 - D.phi * Math.PI / 360), 2), rows = [];
      M.supports.filter((x) => x.kind === 'culee').forEach((x) => { const fo = x.fo || {}, g = x.geo || {}, B = fo.Lx || 6, L = fo.Ly || M.W, Hm = (x.H || (g.fut && g.fut.H) || 6) + (fo.e || 1.5) + 1.2, N = (x.G || 0) + 0.4 * (x.Q || 0), Pq = Ka * 10 * Hm * L, Pa = 0.5 * Ka * 20 * Hm * Hm * L, Hh = Pa + Pq, Mr = Pa * Hm / 3 + Pq * Hm / 2, Ms = N * B / 2, e = Mr / Math.max(1, N), sup = fo.mode !== 'pieux';
        if (sup) { const Bp = Math.max(0.1, B - 2 * e), sg = N / (Bp * L) / 1000, qa = (S.fond && S.fond.sigma) || 0.25;
          rows.push(step('Culée ' + x.id + ' — semelle ' + n2(B) + ' × ' + n2(L) + ' m, hauteur de poussée ' + n2(Hm) + ' m', ul(['K<sub>a</sub> = tan²(π/4 − φ/2) = ' + n2(Ka, 3) + ' (φ = ' + n2(D.phi, 0) + '°) ; remblai γ = 20 kN/m³ ; surcharge q = 10 kPa ; N (G + 0,4 Q) = ' + n2(N, 0) + ' kN, poids propre de la culée et des terres sur le talon négligés (sécurité) ;']) + eq('H', '½ K<sub>a</sub> γ H² L + K<sub>a</sub> q H L = ' + n2(Pa, 0) + ' + ' + n2(Pq, 0) + ' = ' + n2(Hh, 0) + ' kN')
            + eq('F<sub>g</sub>', fr_('N · tan φ', 'H') + ' = ' + fr_(n2(N, 0) + ' × ' + n2(tg, 3), n2(Hh, 0)) + ' = ' + n2(N * tg / Hh, 2)) + ul(['Glissement : F<sub>g</sub> ' + (N * tg / Hh >= 1.5 ? '≥ 1,5 — vérifié.' : '< 1,5 — <b>bêche ou semelle à agrandir</b>.')])
            + eq('F<sub>r</sub>', fr_('M<sub>stab</sub>', 'M<sub>renv</sub>') + ' = ' + fr_(n2(Ms, 0), n2(Mr, 0)) + ' = ' + n2(Ms / Mr, 2)) + ul(['Renversement : F<sub>r</sub> ' + (Ms / Mr >= 1.5 ? '≥ 1,5 — vérifié.' : '< 1,5 — <b>à reprendre</b>.')])
            + eq('σ<sub>réf</sub>', fr_('N', '(B − 2e) · L') + ' = ' + fr_(n2(N, 0), n2(Bp, 2) + ' × ' + n2(L, 2)) + ' = ' + n2(sg, 3) + ' MPa') + ul(['Portance (Meyerhof, e = ' + n2(e, 2) + ' m) : σ<sub>réf</sub> ' + (sg <= qa ? '≤ ' : '> ') + n2(qa, 3) + ' MPa — ' + (sg <= qa ? 'vérifié.' : '<b>à reprendre</b>.')])));
        } else rows.push(step('Culée ' + x.id + ' — sur pieux', ul(['Poussée des terres et surcharge : H = ' + n2(Hh, 0) + ' kN ; M = ' + n2(Mr, 0) + ' kN·m à la base du mur ;', 'Effort horizontal par pieu ≈ ' + n2(Hh / Math.max(1, fo.n || 1), 0) + ' kN, flexion des pieux à justifier avec HADÈS (groupe de pieux, réactions latérales du sol).']))); });
      if (rows.length) h += T('Stabilité des culées (poussée des terres, guide SETRA PP73)') + rows.join(''); }
    // ── cintre des tabliers coulés en place ──
    if (M.T.famille === 'dalle') { const e = M.sec.Abet ? M.sec.Abet / M.W : M.h, q = 25 * e + 1.5 + 0.5, a = 1.5, Fe = 1.35 * q * a * a;
      h += T('Cintre du tablier coulé en place') + eq('q', '25 e<sub>moy</sub> + 1,5 (exécution) + 0,5 (coffrage) = 25 × ' + n2(e, 3) + ' + 2,0 = ' + n2(q, 1) + ' kPa') + eq('F<sub>étai</sub>', '1,35 · q · a² = 1,35 × ' + n2(q, 1) + ' × ' + n2(a) + '² = ' + n2(Fe, 0) + ' kN') + ul(['Maille d’étaiement ' + n2(a) + ' × ' + n2(a) + ' m à adapter à la capacité des tours d’étaiement ;', 'Appuis du cintre sur sol compacté ou longrines ; contre-flèche du cintre selon le plan de coffrage ;', 'Décintrement après obtention de 80 % de f<sub>ck</sub> (et mise en tension pour le PSI-DP), du milieu des travées vers les appuis.']); }
    // ── hydraulique ──
    if (D.Q > 0) { const ob = (S.trace && S.trace.obstacle) || {}, pil = M.supports.filter((x) => x.kind === 'pile'), bP = 1.2, B0 = Math.max(5, (D.B > 0 ? D.B : 0.6 * M.Ltot) - pil.length * bP), I = D.I / 100;
      let y = 1; for (let it = 0; it < 60; it++) { const Ar = B0 * y, R = Ar / (B0 + 2 * y), Qy = D.Ks * Ar * Math.pow(R, 2 / 3) * Math.sqrt(I); y *= Math.pow(D.Q / Math.max(1e-6, Qy), 0.6); }
      const V = D.Q / (B0 * y), Fr = V / Math.sqrt(g9 * y), al = pil.length * bP / (B0 + pil.length * bP), Dh = 0.9 * (0.9 + 5 * Fr * Fr - 0.6) * (al + 15 * Math.pow(al, 4)) * V * V / (2 * g9), f = 1.76 * Math.sqrt(D.d50), dl = 0.47 * Math.pow(D.Q / f, 1 / 3), ys = 2.0 * y * Math.pow(bP / y, 0.65) * Math.pow(Fr, 0.43);
      h += T('Hydraulique') + ul(['Débit de projet Q = ' + n2(D.Q, 1) + ' m³/s ; K<sub>s</sub> = ' + n2(D.Ks, 0) + ' ; pente I = ' + n2(D.I, 2) + ' % ; largeur mouillée nette (piles déduites) B = ' + n2(B0, 1) + ' m.']) + eq('Q', 'K<sub>s</sub> · B y · R<sub>h</sub><sup>2/3</sup> · I<sup>1/2</sup> → y<sub>n</sub> = ' + n2(y, 2) + ' m') + eq('V', 'Q / (B y) = ' + n2(V, 2) + ' m/s ; F<sub>r</sub> = ' + n2(Fr, 2)) + eq('Δh', 'remous des piles (Yarnell) = ' + n2(Dh, 2) + ' m') + eq('d<sub>g</sub>', 'affouillement général (Lacey) 0,47 (Q/f)<sup>1/3</sup> = ' + n2(dl, 2) + ' m') + eq('y<sub>s</sub>', 'affouillement local des piles (HEC-18) = ' + n2(ys, 2) + ' m') + ul(['PHE ≈ fond + y<sub>n</sub> + Δh' + (ob.zFond ? ' = ' + n2(ob.zFond + y + Dh, 2) + ' NGM' : '') + ' ; revanche à vérifier sous l’intrados (≥ ' + n2(ob.revanche || 1, 2) + ' m) ;', 'Fondations à descendre sous la cote d’affouillement ; protection des appuis en enrochements.']); }
    // ── séisme RPS 2000 ──
    if (D.A > 0) { const k = D.A * D.Sg * D.Ii * 2.5 / D.q, rows = M.supports.map((x) => { const W = x.G || 0, F = k * W; return x.id + ' : W = ' + n2(W, 0) + ' kN → F<sub>h</sub> = ' + n2(F, 0) + ' kN'; }), Wt = M.supports.reduce((a, x) => a + (x.G || 0), 0);
      h += T('Séisme (RPS 2000, méthode pseudo-statique)') + eq('k<sub>h</sub>', fr_('A · S · I · D', 'q') + ' = ' + fr_(n2(D.A, 2) + ' × ' + n2(D.Sg, 2) + ' × ' + n2(D.Ii, 2) + ' × 2,5', n2(D.q, 2)) + ' = ' + n2(k, 3)) + ul(rows.concat(['Butées transversales : chaque ligne d’appui doit reprendre F<sub>h</sub> du tablier qu’elle porte ; armatures des butées A<sub>s</sub> ≥ F<sub>h</sub> / f<sub>yd</sub> ;', 'Effort total : ' + n2(k * Wt, 0) + ' kN (plateau du spectre, D = 2,5).'])); }
    // ── levage des poutres ──
    if (Pt) { const g = Pt.R.geom, m3 = ((M.metres || []).find((m) => /^1\.1$/.test(m.code)) || {}).q || 0, nPt = Math.max(1, (g.nP || 1) * (g.nT || 1)), Pp = m3 / nPt * 25;
      if (Pp > 0) h += T('Pose des poutres préfabriquées') + eq('P', 'V · γ<sub>b</sub> = ' + n2(m3 / nPt, 2) + ' × 25 = ' + n2(Pp, 0) + ' kN (' + n2(Pp / g9, 1) + ' t)') + ul(['Levage en tandem à deux grues : charge par grue ≈ 0,5 · P × 1,10 (répartition) + accessoires = ' + n2(0.55 * Pp / g9 + 2, 1) + ' t, à comparer à la capacité de chaque grue à la portée de travail ;', 'Points de levage au droit des abouts (crosses de levage) ; poutre posée sur calages provisoires puis sur appareils d’appui ;', 'Stabilité au déversement pendant la pose : contreventement provisoire des poutres jusqu’au coulage de l’hourdis et des entretoises.']); }
    // ── démolition ──
    if (D.dem) { const Lm = Math.max(...M.S.travees), hh = M.h, q = D.bd * hh * 25, Pb = q * Lm, Me = q * Lm * Lm / 2 - Pb * Lm;
      h += T('Démolition d’une travée par phases') + ul(['Phase 1 : sciage en long en bandes de ' + n2(D.bd) + ' m solidaires des rives ;', 'Phase 2 : mise en tension de la grue au poids de la bande ;', 'Phase 3 : sciage en travers à une extrémité, bande tenue par la grue, puis sciage à l’autre extrémité et évacuation ;', 'Une bande n’est jamais laissée seule sur sa portée.'])
        + eq('q', 'b · h · γ<sub>b</sub> = ' + n2(D.bd) + ' × ' + n2(hh) + ' × 25 = ' + n2(q, 1) + ' kN/m') + eq('P', 'q · L = ' + n2(q, 1) + ' × ' + n2(Lm) + ' = ' + n2(Pb, 0) + ' kN (' + n2(Pb / g9, 1) + ' t) = tension de la grue T')
        + ul(['État vérifié : bande sciée d’un côté, tenue par la grue au droit de la coupe, encastrée de l’autre ;']) + eq('M<sub>enc</sub>', 'q L²/2 − T · L = ' + n2(q * Lm * Lm / 2, 0) + ' − ' + n2(Pb * Lm, 0) + ' = ' + n2(Me, 0) + ' kN·m') + eq('V<sub>enc</sub>', 'q L − T = 0 kN')
        + ul(['Le moment à l’encastrement change de signe (fibre inférieure tendue) : |M<sub>enc</sub>| = ' + n2(Math.abs(Me), 0) + ' kN·m à comparer au moment résistant de la bande avec les aciers inférieurs existants ;', 'Si la résistance est insuffisante : réduire la largeur des bandes.']);
    }
    // ── pont-rail ──
    if (S.usage === 'rail' && an && an.pts) { const Ms = Math.max(...an.pts.map((q) => q.MelsMax || 0)), Lm = Math.max(...M.S.travees), Ec = 11000 * Math.pow(fckT + 8, 1 / 3), Ig = M.W * Math.pow(M.h, 3) / 12, dl = 5 * Ms * Lm * Lm / (48 * Ec * 1000 * Ig);
      h += T('Pont-rail — contrôles de déformation (NF EN 1990 annexe A2)') + eq('δ', '5 M L² / (48 E I) ≈ ' + n2(dl * 1000, 1) + ' mm') + ul(['Limite de confort (vitesse ≤ 200 km/h) : L/600 = ' + n2(Lm / 600 * 1000, 1) + ' mm — ' + (dl <= Lm / 600 ? 'vérifié.' : '<b>à examiner</b>.'), 'Inertie brute de la section pleine (estimation) ; gauchissement et rotations d’about à vérifier sur le modèle détaillé.']); }
    return h;
  }
  function buildPrint() {
    const P = S.projet, T = M.T, dv = S.devise || 'MAD';
    const tab = (head, rows, cls) => `<table class="p-tab"><thead><tr>${head.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr${r.cls ? ` class="${r.cls}"` : ''}>${(r.c || r).map((x, i) => `<td${i === 1 && cls ? ' class="l"' : ''}>${x}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    const E = C.elevScene(M), Sx = C.secScene(M);
    const svgE = C.toSVG(E, { width: 1000, id: 'qe', kp: 3.2 }), svgS = C.toSVG(Sx, { width: 620, id: 'qs', kp: 3.2 });
    let h = `<div class="p-cart"><div class="p-bet">Bridge<i>AI</i> Studios<small>Bridge Composer — configurateur</small></div>
      <div class="p-title"><div class="p-k">Note de prédimensionnement</div><div class="p-n">${esc(P.nom || 'Ouvrage')}${P.ouvrage ? ' — ' + esc(P.ouvrage) : ''}</div></div>
      <div class="p-meta">${P.moa ? 'MOA : ' + esc(P.moa) + '<br>' : ''}${P.lieu ? 'Lieu : ' + esc(P.lieu) + '<br>' : ''}${P.ref ? 'Réf. : ' + esc(P.ref) + '<br>' : ''}Date : ${today()}</div></div>`;
    h += '<h2 class="p-h">1. Objet</h2><p>Cette note présente la composition retenue pour l’ouvrage, son prédimensionnement selon les guides SETRA, une descente de charges estimée, le dimensionnement indicatif des appareils d’appui et des fondations, ainsi que les métrés et l’estimation du coût. Elle prépare la note de calcul d’exécution, qu’elle ne remplace pas.</p>';
    if (M.warn.length) h += '<div class="p-warn">' + M.warn.map(esc).join('<br>') + '</div>';
    h += '<h2 class="p-h">2. Composition</h2>' + tab(['Élément', 'Choix'], [
      ['Usage, règlement', (S.usage === 'rail' ? 'Pont-rail' : 'Pont-route') + ' — ' + esc(trafLabel())],
      ['Tablier', T.nom + ' — ' + T.titre + ', h = ' + fr(M.h, 2) + ' m'],
      ['Travées', S.travees.map((v) => fr(v, 2)).join(' + ') + ' = ' + fr(M.Ltot, 2) + ' m, ' + (M.cont ? 'continues' : 'indépendantes') + (S.biais < 100 ? ', biais ' + fr(S.biais, 0) + ' gr' : '')],
      ['Profil en travers', 'W = ' + fr(M.W, 2) + ' m' + (S.usage === 'rail' ? ', ' + S.profil.nbVoiesFer + ' voie(s) à ' + fr(S.profil.entraxe, 2) + ' m' : ', chaussée ' + fr(S.profil.roulable, 2) + ' m, trottoirs ' + fr(S.profil.trottoirG, 2) + ' / ' + fr(S.profil.trottoirD, 2) + ' m')],
      ['Piles', S.travees.length > 1 ? (S.travees.length - 1) + ' × ' + C.PILES[S.piles.type].nom.toLowerCase() + ', H = ' + S.piles.hauteurs.map((v) => fr(v, 2)).join(' ; ') + ' m' : '—'],
      ['Culées', C.CULEES[S.culees.type].nom + ', H = ' + S.culees.hauteurs.map((v) => fr(v, 2)).join(' ; ') + ' m' + (S.culees.dalleTransition && S.usage !== 'rail' ? ', dalles de transition' : '')],
      ['Fondations', 'Piles : ' + (S.fond.piles === 'pieux' ? 'pieux' : 'semelles') + ' ; culées : ' + (S.fond.culees === 'pieux' ? 'pieux' : 'semelles') + (S.fond.piles === 'pieux' || S.fond.culees === 'pieux' ? ' (Ø ' + fr(S.fond.diam, 2) + ' m, L = ' + fr(S.fond.long, 1) + ' m, Qadm = ' + fr(S.fond.qadm, 2) + ' MN)' : '') + (S.fond.piles === 'superficielle' || S.fond.culees === 'superficielle' ? ' ; σ adm = ' + fr(S.fond.sigma, 2) + ' MPa' : '')],
    ], true);
    h += `<figure class="p-fig">${svgE}<figcaption>${esc(E.titre.replace(/ — échelle.*$/, ''))}</figcaption></figure>`;
    h += `<figure class="p-fig p-break">${svgS}<figcaption>${esc(Sx.titre.replace(/ — échelle.*$/, ''))}</figcaption></figure>`;
    // prédim
    const tmp = document.createElement('div'); tmp.innerHTML = tPredim();
    const rowsP = [...tmp.querySelectorAll('table')[0].rows].map((r) => [r.cells[0].textContent, r.cells[1].innerHTML]);
    const rowsG = [...tmp.querySelectorAll('table')[1].tBodies[0].rows].map((r) => ({ c: [r.cells[0].textContent, r.cells[1].textContent], cls: r.className }));
    // hypothèses de calcul
    const Hh = S.hyp, cls = { strategique: 'stratégique', important: 'important', courant: 'courant' };
    h += '<h2 class="p-h p-break">3. Hypothèses de calcul</h2>' + tab(['Thème', 'Hypothèses'], [
      ['Règlement', esc(regLabel()) + ' — ' + esc(trafLabel()) + '<br>' + esc(M.cb.lab)],
      ['Matériaux', 'Béton : tablier ' + Hh.betonTab + ', appuis ' + Hh.betonApp + ', fondations ' + Hh.betonFond + ', pieux ' + Hh.betonPieux + ' — aciers ' + esc(Hh.acier) + (['PSIDP', 'VIPP', 'PRAD'].includes(S.tablier.type) ? ' — précontrainte ' + esc(Hh.precontrainte) : '') + (['PRP', 'MIXTE'].includes(S.tablier.type) ? ' — charpente ' + Hh.charpente : '')],
      ['Enrobages', 'tablier ' + fr(Hh.enrobTab, 0) + ' cm, appuis ' + fr(Hh.enrobApp, 0) + ' cm, fondations ' + fr(Hh.enrobFond, 0) + ' cm — exposition ' + esc(Hh.exposition) + ' — durée d’utilisation ' + Hh.dureeVie + ' ans'],
      ['Poids volumiques', 'béton armé ' + fr(Hh.gammaB, 0) + ' kN/m³, enrobés ' + fr(Hh.gammaEnrobes, 0) + ', ballast ' + fr(Hh.gammaBallast, 0) + ', remblai ' + fr(Hh.gammaRemblai, 0) + ' kN/m³'],
      ['Déformations', 'ΔT = ±' + fr(Hh.dT, 0) + ' °C, retrait + fluage ' + fr(Hh.retrait, 1) + '×10⁻⁴ — majoration d’excentrement des appareils ' + (Hh.kExc ? fr(Hh.kExc, 2) : 'automatique')],
      ['Sol et fondations', 'σ adm = ' + fr(S.fond.sigma, 2) + ' MPa (ELS) — semelles de culées majorées de ' + fr(Hh.majCulees, 0) + ' % — pieux Ø ' + fr(S.fond.diam, 2) + ' m, L = ' + fr(S.fond.long, 1) + ' m, Q adm = ' + fr(S.fond.qadm, 2) + ' MN'],
      ['Séisme', 'RPOA 2005 : a = ' + fr(Hh.seismeA, 2) + ' g, ouvrage ' + cls[Hh.seismeClasse] + ' — non pris en compte dans le prédimensionnement'],
    ], true);
    if (Hh.notes.trim()) h += '<h3 class="p-h3">Hypothèses particulières</h3><p style="white-space:pre-wrap">' + esc(Hh.notes) + '</p>';
    h += '<h2 class="p-h">4. Prédimensionnement du tablier</h2>' + tab(['Paramètre', 'Valeur'], rowsP, true);
    h += '<h3 class="p-h3">Charges permanentes (kN/m)</h3>' + tab(['Désignation', 'kN/m'], rowsG);
    h += '<h2 class="p-h p-break">5. Descente de charges estimée</h2><p>' + esc(trafLabel()) + ' Combinaisons : ' + esc(M.cb.lab) + '.</p>';
    h += tab(['Appui', 'Ligne', 'Portées (m)', 'G (kN)', 'Q (kN)', 'Modèle', 'ELS (kN)', 'ELU (kN)'], M.lines.map((l) => [M.supports[l.j].id, l.side === 'C' ? 'unique' : l.side === 'G' ? 'gauche' : 'droite', [l.Lg, l.Ld].filter((v) => v > 0).map((v) => fr(v, 2)).join(' + '), f0(l.G), f0(l.Q), esc(l.det.mod), f0(l.els), f0(l.elu)]));
    h += tab(['Appui', 'G tablier', 'Q', 'ELS', 'ELU', 'Poids appui', 'N fondation (ELS)'], M.supports.map((s) => [s.id, f0(s.G), f0(s.Q), f0(s.els), f0(s.elu), f0(s.Gapp), f0(s.N)]));
    // appuis
    // analyse longitudinale
    if (M.an) {
      const an = M.an;
      h += '<h2 class="p-h p-break">6. Analyse longitudinale du tablier</h2><p>Poutre ' + (M.cont ? 'continue' : 'isostatique par travée') + ' modélisée par éléments finis (lignes d’influence de M, V et R). Trafic : ' + esc(an.TM.lab) + '. Section brute : B = ' + fr(an.sec.A, 3) + ' m², I = ' + fr(an.sec.I, 4) + ' m⁴, v = ' + fr(an.sec.v, 3) + ' m, v′ = ' + fr(an.sec.vp, 3) + ' m.</p>';
      h += `<figure class="p-fig">${C.diagSVG(M, 'M', { width: 1000, height: 330, id: 'qm' })}<figcaption>Enveloppe des moments fléchissants (kN·m)</figcaption></figure>`;
      h += tab(['Travée', 'L (m)', 'M G', 'M Q', 'M ELS', 'M ELU', 'σ sup / σ inf ELS (MPa)'].concat(an.des.kind === 'BA' ? ['As inf (cm²/m)'] : an.des.kind === 'acier' ? ['σ acier (MPa)'] : []),
        an.spans.map((sp) => ['T' + (sp.i + 1), fr(sp.L, 2), f0(sp.MG), f0(sp.MQ), f0(sp.Mels), f0(sp.Melu), fr(sp.sSup, 1) + ' / ' + fr(sp.sInf, 1)].concat(an.des.kind === 'BA' ? [fr(sp.As, 1)] : an.des.kind === 'acier' ? [f0(sp.sAcier)] : [])));
      h += tab(['Appui', 'M ELS', 'M ELU', 'R G', 'R Q', 'R ELU', 'R ELU forfait'], an.sups.map((s) => [M.supports[s.j].id, f0(s.Mels), f0(s.Melu), f0(s.R.G), f0(s.R.Qmax), f0(s.R.elu), f0(M.supports[s.j].elu)]));
      if (an.prec) h += `<p>Précontrainte indicative pour décomprimer la fibre inférieure sous ELS caractéristique (T${an.prec.span + 1}) : P ≈ ${fr(an.prec.P / 1000, 1)} MN, soit environ ${an.prec.nCables} câbles 12T15.</p>`;
    }
    h += '<h2 class="p-h">7. Appuis, appareils d’appui et fondations</h2>';
    h += tab(['Appui', 'Éléments', 'Fondation', 'Appareils d’appui'], M.supports.map((s) => {
      const f = s.fo;
      const fo = f.mode === 'superficielle' ? 'Semelle ' + fr(f.B, 2) + ' × ' + fr(f.L, 2) + ' × ' + fr(f.e, 2) + ' m ; q = ' + fr(f.q / 1000, 3) + ' MPa' : f.n + ' pieux Ø ' + fr(f.D, 2) + ' m, L = ' + fr(f.Lp, 1) + ' m ; ' + fr(f.Npieu / 1000, 2) + ' MN/pieu' + (f.e > 0 ? ' ; massif ' + fr(f.Lx, 2) + ' × ' + fr(f.Ly, 2) + ' × ' + fr(f.e, 2) + ' m' : '');
      return [s.id + ' (H = ' + fr(s.H, 2) + ' m)', s.geo.parts.map((p) => esc(p.des)).join('<br>'), fo, s.lines.map((l) => l.nb + ' × ' + esc(l.app.des)).join('<br>')];
    }), true);
    h += tab(['Joint', 'Type', 'Souffle'], M.joints.map((j) => [j.lab, esc(j.des), j.W + ' mm']), true);
    // métrés
    const rowsM = [];
    M.lots.forEach((L) => {
      rowsM.push({ c: [esc(L.lot), '', '', '', '', ''], cls: 'lot' });
      M.metres.filter((m) => m.lot === L.lot).forEach((m) => rowsM.push([m.code, esc(m.des), m.u, m.u === '%' ? fx(m.q, 1) : fx(m.q, m.u === 'kg' ? 0 : 1), m.u === '%' ? '' : f0(m.pu), f0(m.mt)]));
      rowsM.push({ c: ['', 'Sous-total', '', '', '', f0(L.mt)], cls: 'tot' });
    });
    rowsM.push({ c: ['', 'TOTAL HT', '', '', '', f0(M.total)], cls: 'tot' });
    h += '<h2 class="p-h p-break">8. Métrés et estimation</h2>' + tab(['Code', 'Désignation', 'U', 'Quantité', 'P.U. ' + esc(dv), 'Montant ' + esc(dv)], rowsM, true);
    h += `<p>Coût ${f0(M.kpi.parM2)} ${esc(dv)} HT/m² de tablier (${f0(M.surf)} m²) — béton ${fr(M.kpi.beton / M.surf, 2)} m³/m², aciers HA ${f0(M.kpi.acier / M.surf)} kg/m².</p>`;
    h += '<h2 class="p-h">9. Limites du prédimensionnement</h2><div class="p-small"><ul>' + M.notes.map((n) => `<li>${esc(n)}</li>`).join('')
      + '<li>Prédimensionnement par élancements usuels (guides SETRA) ; ratios d’aciers et de charpente statistiques.</li><li>Prix unitaires indicatifs, hors taxes, à ajuster au marché et au projet.</li><li>Document généré par BridgeAI Studios — Bridge Composer ; il ne constitue pas une note de calcul justificative.</li></ul></div>';
    $('#print').innerHTML = h;
  }
  window.addEventListener('beforeprint', buildPrint);

  /* ───────── Assistant IA : panneau de discussion (gauche) ───────── */
  const chat = $('#chat'), CHATKEY = 'bas-composer-chat2';
  const SPK = '<svg class="spk" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1.8l1.9 5.1 5.1 1.9-5.1 1.9L10 15.8l-1.9-5.1L3 8.8l5.1-1.9z"/><path d="M16 13.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/></svg>';
  let log = [];
  try { log = JSON.parse(localStorage.getItem(CHATKEY) || '[]').slice(-40); } catch (e) { log = []; }
  const saveLog = () => { try { localStorage.setItem(CHATKEY, JSON.stringify(log.slice(-40).map((m) => Object.assign({}, m, { prev: undefined })))); } catch (e) { /* idem */ } };
  function answerHTML(r) {
    if (r.error) return esc(r.error);
    const li = (a) => '<ul>' + a.map((o) => `<li>${esc(o)}</li>`).join('') + '</ul>';
    if (r.ai) return (r.message ? `<div>${esc(r.message)}</div>` : '') + (r.changes && r.changes.length ? li(r.changes) : '');
    const why = r.why ? `<div class="aiw">Mode simplifié (mots-clés) — ${esc(r.why)}${/configur/.test(r.why) ? ' : la clé ANTHROPIC_API_KEY n’est pas renseignée sur le serveur' : ''}.</div>` : '';
    return (r.ok.length ? `<div>C’est fait :</div>${li(r.ok)}` : '<div>Je n’ai pas compris. Pouvez-vous reformuler ?</div>') + why;
  }
  function renderChat(pending) {
    let h = '';
    if (!log.length) h = `<div class="welcome">${SPK}<p>Comment puis-je vous aider&nbsp;?</p>${V && V.supported ? '<p class="vhint">Écrivez, ou appuyez sur le micro et parlez.</p>' : ''}</div>`;
    let lastI = -1; log.forEach((m, i) => { if (m.prev && !m.undone) lastI = i; });
    log.forEach((m, i) => {
      h += `<div class="q">${esc(m.q)}</div>`;
      h += `<div class="a${m.err ? ' err' : ''}">${m.html}`;
      if (i === lastI) h += `<div class="ta"><button type="button" data-undo="${i}">Annuler</button></div>`;
      else if (m.undone) h += '<div class="done">Modification annulée.</div>';
      h += '</div>';
    });
    if (pending) h += `<div class="q">${esc(pending)}</div><div class="a"><span class="typing"><i></i><i></i><i></i></span></div>`;
    chat.innerHTML = h;
    chat.scrollTop = chat.scrollHeight;
  }
  let asking = false, viaVoix = false;
  async function sendAI(txt) {
    const parle = viaVoix; viaVoix = false;
    txt = String(txt || '').trim(); if (!txt || asking) return;
    asking = true; $('#cmdbar').classList.add('busy'); $('#cmd').value = ''; $('#cmd').style.height = '';
    renderChat(txt);
    let r;
    try { r = await C.ask(txt, S, C.aiContext(M, S)); } catch (e) { console.error(e); r = { error: 'Erreur de l’assistant.' }; }
    asking = false; $('#cmdbar').classList.remove('busy');
    const changed = r.S && JSON.stringify(r.S) !== JSON.stringify(S);
    const entry = { q: txt, html: answerHTML(r), err: !!r.error || (!r.ai && !r.ok.length) };
    if (changed) { entry.prev = JSON.stringify(S); histT = 0; S = r.S; recompute(true); histT = 0; }
    log.push(entry); saveLog(); renderChat();
    if (parle && V && V.pref()) { const d = document.createElement('div'); d.innerHTML = entry.html.replace(/<\/(li|div)>/g, '. </$1>'); V.speak(d.textContent.replace(/:\s*\./g, ' :').replace(/\.\s*\./g, '.')); }
    $('#cmd').focus();
  }
  /* ───────── commande vocale ───────── */
  const V = C.voice;
  const micOn = (on) => { $('#cmdbar .ai-box').classList.toggle('rec', on); $('#cmd').placeholder = on ? 'Je vous écoute…' : 'Écrivez à l’assistant…'; $('#aiMic').setAttribute('aria-pressed', on ? 'true' : 'false'); };
  function dictee() {
    if (!V) return;
    if (V.active()) { V.stop(); return; }
    if (asking) return;
    V.start($('#cmd'), {
      onState: micOn,
      onEnd: (t) => { viaVoix = true; sendAI(t); },
      onError: (m) => { log.push({ q: '🎤', html: esc(m), err: true }); saveLog(); renderChat(); },
    });
  }
  if (!V || !V.supported) { $('#cmdbar').classList.add('ai-novoice'); }
  else $('#aiMic').addEventListener('click', dictee);
  { const b = $('#aiVoice'); if (!V || !V.tts) b.style.display = 'none'; else { const upd = () => b.setAttribute('aria-pressed', V.pref() ? 'true' : 'false'); upd(); b.addEventListener('click', () => { V.pref(!V.pref()); if (!V.pref()) V.hush(); upd(); b.title = V.pref() ? 'Lire les réponses à voix haute' : 'Réponses vocales coupées'; }); } }
  document.addEventListener('keydown', (ev) => { if (ev.altKey && (ev.code === 'KeyV') && !document.querySelector('.wz')) { ev.preventDefault(); dictee(); } });
  $('#cmdbar').addEventListener('submit', (ev) => { ev.preventDefault(); sendAI($('#cmd').value); });
  $('#cmd').addEventListener('input', (ev) => { const t = ev.target; t.style.height = 'auto'; t.style.height = Math.min(160, t.scrollHeight) + 'px'; });
  $('#cmd').addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); if (V && V.active()) V.stop(); sendAI(ev.target.value); }
    else if (ev.key === 'Escape') ev.target.blur();
    ev.stopPropagation();
  });
  chat.addEventListener('click', (ev) => {
    const u = ev.target.closest('[data-undo]');
    if (u) { const m = log[+u.dataset.undo]; if (m && m.prev) { S = C.normalize(JSON.parse(m.prev)); m.undone = true; recompute(true); saveLog(); renderChat(); } }
  });
  $('#aiNew').addEventListener('click', () => { log = []; saveLog(); if (C.aiHistory) C.aiHistory.length = 0; renderChat(); $('#cmd').focus(); });
  document.addEventListener('keydown', (ev) => {   // navigation entre planches au clavier
    const typing = /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName) || document.activeElement.isContentEditable;
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') { ev.preventDefault(); navAll(); return; }
    if (typing || document.querySelector('.wz,.dlg,.navdlg') || !$('#ed').hidden) return;
    if (ev.key === 'PageDown' || (ev.altKey && ev.key === 'ArrowRight')) { ev.preventDefault(); navStep(1); }
    else if (ev.key === 'PageUp' || (ev.altKey && ev.key === 'ArrowLeft')) { ev.preventDefault(); navStep(-1); }
    else if (ev.key === 'Home' && ev.altKey) { ev.preventDefault(); navStep(-999); }
    else if (ev.key === 'End' && ev.altKey) { ev.preventDefault(); navStep(999); }
    else if (ev.key.toLowerCase() === 'd' && !ev.ctrlKey && !ev.metaKey && !ev.altKey) { ev.preventDefault(); pcMinSet(!pcMin); }
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === '/' && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName) && !document.querySelector('.wz')) { ev.preventDefault(); $('#cmd').focus(); }
  });
  renderChat();

  let firstVisit = false;
  try { firstVisit = !localStorage.getItem(KEY); } catch (e) { /* stockage indisponible */ }
  renderVtools();
  { const f = new URLSearchParams(location.search).get('famille'); if (f && FAMS[f] && !FAMS[f].page) S = familleDepart(f); }
  recompute(true);
  try { if (JSON.parse(localStorage.getItem(UIKEY) || '{}').ai) aiShow(true); } catch (e) { /* idem */ }
  window.addEventListener('resize', placePop);
  /* lien …?nouveau : assistant de création (la vitrine reste affichée à l'ouverture) */
  void firstVisit;
  if (/[?&]nouveau\b/.test(location.search)) setTimeout(() => run('new'), 150);
  /* écran d'accueil : choix de la famille d'ouvrage (la carte du Composer), seul affiché à l'ouverture */
  if (!/[?&](famille|nouveau)\b/.test(location.search)) {
    /* vignettes : vraies vues 3D du Composer (moteur render3D), ouvrages types courts */
    const strip = (svg, w, h) => svg.replace('<svg ', `<svg width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet" `).replace(/<g style="pointer-events:none[\s\S]*?<\/g><\/svg>/, '</svg>');
    /* modèles des vignettes : 3 travées, piles sur semelle et pieux, culées remblayées sur semelle et pieux */
    const gab = (type, tr, f) => {
      const D = C.gabaritKLE({ type: ['PSIDA', 'MIXTE', 'PRP'].includes(type) ? 'VIPP' : type, travees: tr, fondPiles: 'pieux', fondCulees: 'pieux', hPiles: tr.slice(1).map(() => 8), hCulees: [7, 7] });
      D.travees = tr.slice(); D.tablier.type = type; D.tablier.h = 0; D.tablier.continu = null; D.tablier.jumeaux = false; delete D.gauche; delete D.droit;
      if (type !== 'PSIDA') D.piles = { type: 'marteau', hauteurs: D.piles.hauteurs, dim: { a: 1.5, bf: 2.2, bch: 3.0, hch: 1.8, h2: 1.0 }, fdim: { Lx: 6.0, Ly: 6.0, e: 1.5, nr: 2, m: 2 } };
      D.culees = { type: 'remblayee', retours: 'suspendus', gg: true, dalleTransition: true, hauteurs: [7, 7], dim: { egg: 0.3, Ldt: 4.0 }, fdim: { Lx: 6.0, Ly: 11.0, e: 1.5, nr: 2, m: 3 } };
      D.fond = Object.assign({}, D.fond, { piles: 'pieux', culees: 'pieux', diam: 1.0, long: 8 });
      if (f) f(D); return C.normalize(D);
    };
    const cam = (yaw, pitch, zoom) => ({ yaw, pitch, zoom, panX: 0, panY: 0 });
    const v3 = (M_, c) => strip(C.render3D(C.build3DH(M_), c, { width: 420, height: 240 }), 420, 240);
    /* coupe type du tablier (dessin du Composer, sans cotes ni textes) */
    const coupe = (sc, id) => { sc.P = sc.P.filter((q) => q.k === 'poly' && !['lead', 'arrowF', 'pente', 'axe', 'axeC', 'cote', 'note'].includes(q.lay) && !(q.lay === 'vuT' && q.pts.length === 2));   /* sans cotes ni lignes de rappel */ return C.toSVG(sc, { width: 420, kp: 1.6, pad: 4, id, dims: false }); };
    const inner = (x) => x.slice(x.indexOf('>') + 1, x.lastIndexOf('</svg>')), vbx = (x) => (x.match(/viewBox="([^"]+)"/) || [0, '0 0 100 40'])[1];
    const pair = (a, b) => `<svg viewBox="0 0 420 120"><svg x="0" y="0" width="205" height="120" viewBox="${vbx(a)}">${inner(a)}</svg><svg x="215" y="0" width="205" height="120" viewBox="${vbx(b)}">${inner(b)}</svg></svg>`;
    const SK = {}, CT = {};
    const sk = (k, f) => { try { const r = f(); SK[k] = r[0]; CT[k] = r[1]; } catch (e) { SK[k] = SK[k] || ''; CT[k] = CT[k] || ''; } };
    const fam = (k, S_, c) => sk(k, () => { const M_ = C.compute(S_); return [v3(M_, c), coupe(C.secScene(M_, { part: 'tablier' }), 'acc-' + k)]; });
    fam('poutres', gab('VIPP', [33, 33, 33]), cam(-0.95, 0.2, 1.7));
    fam('dalle', gab('PSIDA', [14, 18, 14], (D) => { D.piles = { type: 'voile', hauteurs: D.piles.hauteurs, dim: { nl: 1, e: 0.9, bch: 0.9, Lv: 6.5 }, fdim: {} }; D.culees.fdim = {}; D.fond = Object.assign({}, D.fond, { piles: 'superficielle', culees: 'superficielle' }); }), cam(-0.85, 0.22, 1.45));   /* piles à voile unique sans chevêtre, fondations superficielles */
    fam('prp', gab('PRP', [15, 18, 15]), cam(-0.9, 0.22, 1.25));
    fam('mixte', gab('MIXTE', [35, 45, 35]), cam(-0.95, 0.2, 1.7));
    sk('hybride', () => {
      const M_ = C.compute(gab('VIPP', [33, 33, 16, 16], (D) => { D.tablier.modules = [2]; D.tablier.hyb = { 1: 'PSIDA' }; })), Md = C.compute(gab('PSIDA', [16, 16]));
      return [v3(M_, cam(-0.95, 0.2, 1.7)), pair(coupe(C.secScene(M_, { part: 'tablier' }), 'acc-hy1'), coupe(C.secScene(Md, { part: 'tablier' }), 'acc-hy2'))];
    });
    [['cadre', 'cadre', cam(-0.3, 0.25, 1.3)], ['portique', null, cam(-0.35, 0.28, 1.4)], ['dalot', 'dalot', cam(-0.55, 0.32, 1.25)]].forEach(([k, d, c]) => sk(k, () => {   // cadre fermé à goussets, PIPO, dalot multiple
      const K = C.cadreCompute(C.cadreNormalize(C.cadreDefaults(d)));
      return [strip(C.render3D(C.cadre3D(K), c, { width: 420, height: 240 }), 420, 240), coupe(C.cadreScenes(K).ct(K), 'acc-' + k)];
    }));
    const COL = { poutres: '150,205,70', dalle: '74,134,232', prp: '46,182,150', mixte: '206,86,110', hybride: '150,110,220', cadre: '214,128,72', portique: '226,170,70', dalot: '60,170,210' };
    const css = `#accueil{position:fixed;inset:0;z-index:9999;overflow:hidden;display:flex;flex-direction:column;padding:16px 20px 20px;font-family:'Outfit',system-ui,sans-serif;color:#e8e4da;
background:radial-gradient(1200px 600px at 50% -10%,rgba(201,168,76,.10),transparent 60%),#0c0e14}
#accueil .top{flex:none;width:100%;max-width:1500px;margin:0 auto 14px;display:flex;align-items:center;justify-content:space-between}
#accueil .brand{font-family:'Cormorant Garamond',serif;font-size:22px;color:#fff;text-decoration:none}#accueil .brand span{color:#c9a84c}
#accueil .slogan{margin:0 16px;flex:1;text-align:center;font-family:'Cormorant Garamond',serif;font-size:clamp(17px,1.7vw,24px);font-weight:400;color:#e8e4da;letter-spacing:.01em}#accueil .slogan em{font-style:italic;color:#e8c97a}@media (max-width:760px){#accueil .slogan{display:none}}
#accueil .back{font-size:13px;color:#8892a4;text-decoration:none;border:1px solid rgba(255,255,255,.08);border-radius:99px;padding:6px 14px}#accueil .back:hover{color:#e8c97a;border-color:rgba(201,168,76,.35)}
#accueil .grid{flex:1;min-height:0;display:grid;grid-template-columns:repeat(12,minmax(0,1fr));grid-template-rows:repeat(2,minmax(0,1fr));gap:14px;width:100%;max-width:1500px;margin:0 auto}
#accueil .grid button{--c:120,140,200;grid-column:span 3;min-width:0;min-height:0;overflow:hidden;display:flex;flex-direction:column;gap:8px;text-align:left;cursor:pointer;font:inherit;color:inherit;padding:12px 14px 14px;border-radius:16px;
border:1px solid rgba(var(--c),.32);background:linear-gradient(160deg,rgba(var(--c),.20) 0%,rgba(var(--c),.07) 55%,rgba(255,255,255,.015) 100%);transition:transform .25s,border-color .25s,background .25s,box-shadow .25s}
#accueil .grid button:hover,#accueil .grid button:focus-visible{outline:none;transform:translateY(-3px);border-color:rgba(var(--c),.7);box-shadow:0 14px 40px rgba(var(--c),.16);background:linear-gradient(160deg,rgba(var(--c),.30) 0%,rgba(var(--c),.10) 55%,rgba(255,255,255,.02) 100%)}
#accueil .v3{flex:1 1 0;min-height:0;border-radius:10px;background:radial-gradient(120% 90% at 50% 30%,rgba(var(--c),.14),rgba(0,0,0,.35));overflow:hidden}#accueil .v3 svg{width:100%;height:100%;display:block}
#accueil .ct{flex:0 0 24%;min-height:0;border-radius:8px;background:rgba(0,0,0,.25);overflow:hidden;padding:4px 6px}#accueil .ct>svg{width:100%;height:100%;display:block;filter:invert(1) hue-rotate(180deg) brightness(.92)}
#accueil .meta{flex:none;display:flex;flex-direction:column;gap:3px}#accueil .meta .ty{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#accueil .nm{font-family:'Cormorant Garamond',serif;font-size:clamp(19px,1.7vw,25px);line-height:1.1;color:#fff}#accueil .ty{font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:rgb(var(--c))}
@media (max-width:900px),(max-height:560px){#accueil{overflow:auto}#accueil .grid{flex:none;grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:none}#accueil .grid button
#accueil .v3{flex:none;aspect-ratio:420/240}#accueil .ct{flex:none;aspect-ratio:420/100}}
@media (max-width:560px){#accueil .grid{grid-template-columns:1fr}}`;
    const ov = document.createElement('div');
    ov.id = 'accueil'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Choisir le type d’ouvrage');
    ov.innerHTML = `<style>${css}</style><div class="top"><a class="brand" href="/">BridgeAI <span>Studios</span></a><p class="slogan">Configurez votre ouvrage d’art, <em>Bridge Composer</em> se chargera du reste</p><a class="back" href="/">← Accueil du site</a></div>`
      + '<div class="grid">'
      + Object.keys(FAMS).map((k) => `<button type="button" data-fam="${k}" style="--c:${COL[k]}"><div class="v3">${SK[k]}</div><div class="ct">${CT[k] || ''}</div><span class="meta"><span class="nm">${FAMS[k].nom}</span><span class="ty">${FAMS[k].sous}</span></span></button>`).join('') + '</div>';
    ov.addEventListener('click', (ev) => { const b = ev.target.closest('[data-fam]'); if (!b) return; const k = b.dataset.fam; if (!FAMS[k].page) ov.remove(); setFamille(k); });
    document.body.appendChild(ov);
  }
})();
