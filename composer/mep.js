/* BridgeAI Studios — Bridge Composer : MISE EN PAGE DES PLANCHES (commune à tous les types d'ouvrages).
 * Sur une planche, chaque vue (svg.zone[data-vid]) peut être déplacée à la souris, recevoir une échelle imposée, et être
 * alignée sur une autre (hauts, centres sur une horizontale ou une verticale, bords gauches, même échelle).
 * Alignement comme PowerPoint (gauche, centre, droite, haut, milieu, bas, distribuer) et repères magnétiques au déplacement.
 * Échelle : liste, ou boutons − / + (touches − / +). Rotation : le titre de la vue reste horizontal, au-dessus de la vue.
 * Les réglages sont rangés dans le projet : S.mise[clé de planche][id de vue] = { dx, dy (mm), e (échelle 1/e), r (angle) },
 * et repris par sheet.js (place / placePair) pour l'affichage comme pour les exports SVG, DXF et PDF. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.COMP = Object.assign(root.COMP || {}, api);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const ECHS = [10, 20, 25, 50, 75, 100, 125, 150, 200, 250, 300, 400, 500, 750, 1000];
  let css = false;
  function addCSS() {
    if (css || typeof document === 'undefined') return; css = true;
    const st = document.createElement('style');
    st.textContent = `.mepbar{position:absolute;left:10px;top:8px;z-index:5;display:flex;align-items:center;gap:6px;flex-wrap:wrap;max-width:calc(100% - 150px);background:rgba(255,255,255,.96);border:1px solid #d5dbe4;border-radius:8px;padding:5px 8px;box-shadow:0 4px 14px rgba(0,0,0,.08);font:12px system-ui,sans-serif;color:#1b2230}
.mepbar button{border:1px solid #d5dbe4;background:#fff;border-radius:5px;padding:3px 8px;cursor:pointer;font:inherit;color:inherit}.mepbar button:hover{border-color:#1f5fd1}.mepbar button.on{background:#1f5fd1;color:#fff;border-color:#1f5fd1}
.mepbar .sep{width:1px;height:18px;background:#d5dbe4}.mepbar .sp{flex:1}.mepbar span{color:#6b7383}.mepbar select{font:inherit}
.mep svg.zone{cursor:move}.mep svg.zone>rect:first-child{stroke:#9db7e6!important;stroke-width:1px!important;stroke-dasharray:6 4;vector-effect:non-scaling-stroke}
.mep svg.zone.mepsel>rect:first-child{stroke:#1f5fd1!important;stroke-width:2px!important;stroke-dasharray:none;fill:rgba(31,95,209,.05)!important}`;
    document.head.appendChild(st);
  }

  /* o : { cont (élément conteneur, position relative), root () → svg de la planche, isSheet () → bool, key () → clé de planche,
   *       getS () → projet, redraw () → recalcule et réaffiche } */
  function mepAttach(o) {
    addCSS();
    let on = false, sel = [], mv = null;
    const S = () => o.getS();
    const zones = () => { const r = o.root(); return r ? [...r.querySelectorAll('svg.zone[data-vid]')] : []; };
    const zoneOf = (vid) => zones().find((z) => z.dataset.vid === vid);
    const zBox = (z) => {   // emprise réelle dans le repère de la planche (rotation comprise)
      const g = z.parentNode && z.parentNode.classList && z.parentNode.classList.contains('vrot') ? z.parentNode : z, rt = o.root();
      try { const b = g.getBBox(), m = rt.getScreenCTM().inverse().multiply(g.getScreenCTM()); const P = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]].map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]);
        const xs = P.map((q) => q[0]), ys = P.map((q) => q[1]); return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
      } catch (e) { return { x: +z.getAttribute('x'), y: +z.getAttribute('y'), w: +z.getAttribute('width'), h: +z.getAttribute('height') }; }
    };
    function guides(gl) {
      const rt = o.root(); if (!rt) return;
      rt.querySelectorAll('.mepguide').forEach((n) => n.remove());
      const vb = (rt.getAttribute('viewBox') || '0 0 1189 841').split(/\s+/).map(Number);
      gl.forEach(([d, t]) => {
        const l = document.createElementNS('http://www.w3.org/2000/svg', 'line'); l.setAttribute('class', 'mepguide');
        if (d === 'v') { l.setAttribute('x1', t); l.setAttribute('x2', t); l.setAttribute('y1', vb[1]); l.setAttribute('y2', vb[1] + vb[3]); }
        else { l.setAttribute('y1', t); l.setAttribute('y2', t); l.setAttribute('x1', vb[0]); l.setAttribute('x2', vb[0] + vb[2]); }
        l.setAttribute('style', 'stroke:#e0387a;stroke-width:1px;stroke-dasharray:6 4;vector-effect:non-scaling-stroke;pointer-events:none');
        rt.appendChild(l);
      });
    }
    const cur = (vid) => { const m = S().mise && S().mise[o.key()]; return (m && m[vid]) || {}; };
    function set(vid, v) {
      const s = S(), k = o.key(); s.mise = s.mise || {}; s.mise[k] = s.mise[k] || {};
      const c = Object.assign({}, s.mise[k][vid], v);
      Object.keys(c).forEach((q) => { if (!c[q]) delete c[q]; });
      if (Object.keys(c).length) s.mise[k][vid] = c; else delete s.mise[k][vid];
      if (!Object.keys(s.mise[k]).length) delete s.mise[k];
    }
    function bar() {
      let b = o.cont.querySelector(':scope > .mepbar');
      if (!b) { b = document.createElement('div'); b.className = 'mepbar'; o.cont.prepend(b); }
      const rt = o.root();
      if (!o.isSheet() || !rt) { b.hidden = true; b.style.display = 'none'; return; }
      b.hidden = false; b.style.display = '';
      const ids = zones().map((z) => z.dataset.vid); sel = sel.filter((v) => ids.includes(v));
      zones().forEach((z) => z.classList.toggle('mepsel', sel.includes(z.dataset.vid)));
      if (rt.parentNode) rt.parentNode.classList.toggle('mep', on);
      if (!on) { b.innerHTML = '<button type="button" data-mep="on" title="Déplacer les vues, choisir leur échelle, les aligner">✥ Mise en page</button>'; return; }
      const z0 = sel.length ? zoneOf(sel[0]) : null, ech = z0 ? +z0.dataset.ech : 0;
      let h = '<b>Mise en page</b>';
      if (!sel.length) h += '<span>Glissez une vue pour la déplacer (repères d’alignement magnétiques) · cliquez-la pour la sélectionner (Maj ou Ctrl : plusieurs)</span>';
      else {
        h += `<button type="button" data-mep="ech:-1" title="Réduire : échelle inférieure (touche −)">−</button><label>Échelle 1/<select data-mep="ech">${(ECHS.includes(ech) ? ECHS : ECHS.concat(ech).sort((a, c) => a - c)).map((e) => `<option value="${e}"${e === ech ? ' selected' : ''}>${e}</option>`).join('')}</select></label><button type="button" data-mep="ech:1" title="Agrandir : échelle supérieure (touche +)">+</button>`;
        const r0 = cur(sel[0]).r || 0;
        h += `<span class="sep"></span><button type="button" data-mep="rot:90" title="Tourner de 90° (sens trigonométrique)">⟲ 90°</button><button type="button" data-mep="rot:-90" title="Tourner de 90° (sens horaire)">⟳ 90°</button><label>Angle <input type="number" data-mep="ang" value="${r0}" step="1" style="width:58px"> °</label>`;
        if (sel.length === 1) h += '<span class="sep"></span><span>Maj ou Ctrl + clic sur une autre vue pour aligner</span>';
        if (sel.length > 1) h += '<span class="sep"></span><span>Aligner</span>'
          + '<button type="button" data-mep="al:left" title="Aligner à gauche">⇤ Gauche</button><button type="button" data-mep="al:cx" title="Centrer (sur une même verticale)">⇅ Centre</button><button type="button" data-mep="al:right" title="Aligner à droite">⇥ Droite</button>'
          + '<button type="button" data-mep="al:top" title="Aligner en haut">⤒ Haut</button><button type="button" data-mep="al:cy" title="Aligner au milieu (sur une même horizontale)">⇹ Milieu</button><button type="button" data-mep="al:bottom" title="Aligner en bas">⤓ Bas</button>'
          + (sel.length > 2 ? '<button type="button" data-mep="al:dh" title="Distribuer horizontalement (espaces égaux)">↔ Distribuer</button><button type="button" data-mep="al:dv" title="Distribuer verticalement (espaces égaux)">↕ Distribuer</button>' : '')
          + '<button type="button" data-mep="al:ech" title="Même échelle que la première vue choisie">= Échelle</button><button type="button" data-mep="al:rot" title="Même angle que la première vue choisie">= Angle</button>';
        h += '<span class="sep"></span><button type="button" data-mep="reset" title="Position et échelle automatiques">Réinitialiser</button>';
      }
      const S0 = S(), fm = S0.format || '', tg = S0.tgap != null ? S0.tgap : 8;
      const vw = +((rt.getAttribute('viewBox') || '').split(/\s+/)[2] || 0), fNow = { 1189: 'A0', 841: 'A1', 594: 'A2', 420: 'A3' }[Math.round(vw)] || '';   // format de la planche affichée
      h += '<span class="sep"></span><label title="Format de la planche : automatique selon le contenu, ou imposé">Format <select data-mep="fmt">'
        + [['', 'Auto' + (fNow ? ' (' + fNow + ')' : '')], ['A0', 'A0'], ['A1', 'A1'], ['A2', 'A2']].map(([v, l]) => `<option value="${v}"${v === fm ? ' selected' : ''}>${l}</option>`).join('') + '</select></label>'
        + `<label title="Distance entre le titre de chaque vue et son dessin (cotes comprises), en mm sur le papier">Titre ↕ <input type="number" data-mep="tgap" value="${tg}" min="2" max="40" step="1" style="width:46px"> mm</label>`;
      h += '<span class="sp"></span><button type="button" data-mep="resetAll" title="Mise en page automatique de toute la planche">Tout réinitialiser</button><button type="button" data-mep="off" class="on">Terminer</button>';
      b.innerHTML = h;
    }
    o.cont.addEventListener('click', (ev) => {
      const b = ev.target.closest('.mepbar [data-mep]'); if (!b || b.tagName === 'SELECT') return;
      const c = b.dataset.mep;
      if (c === 'on') { on = true; sel = []; bar(); return; }
      if (c === 'off') { on = false; sel = []; bar(); return; }
      if (c.startsWith('ech:')) { step(+c.slice(4)); return; }
      if (c === 'reset') { sel.forEach((v) => set(v, { dx: 0, dy: 0, e: 0, r: 0 })); o.redraw(); return; }
      if (c.startsWith('rot:')) { const d = +c.slice(4); sel.forEach((v) => { let r = ((cur(v).r || 0) + d) % 360; if (r > 180) r -= 360; if (r <= -180) r += 360; set(v, { r }); }); o.redraw(); return; }
      if (c === 'resetAll') { if (S().mise) delete S().mise[o.key()]; sel = []; o.redraw(); return; }
      if (c.startsWith('al:') && sel.length > 1) {
        const how = c.slice(3), z0 = zoneOf(sel[0]); if (!z0) return;
        if (how === 'ech') { const e0 = +z0.dataset.ech; sel.slice(1).forEach((v) => set(v, { e: e0 })); o.redraw(); return; }
        if (how === 'rot') { sel.slice(1).forEach((v) => set(v, { r: cur(sel[0]).r || 0 })); o.redraw(); return; }
        /* comme PowerPoint : alignement sur l'emprise de la sélection (bord le plus à gauche, le plus haut…, centre de l'ensemble) */
        const B = sel.map((v) => { const z = zoneOf(v); return z ? { v, b: zBox(z) } : null; }).filter(Boolean);
        const L = Math.min(...B.map((q) => q.b.x)), R = Math.max(...B.map((q) => q.b.x + q.b.w)), T = Math.min(...B.map((q) => q.b.y)), Bo = Math.max(...B.map((q) => q.b.y + q.b.h));
        const mv_ = (q, ddx, ddy) => { const p = cur(q.v); set(q.v, { dx: +((p.dx || 0) + ddx).toFixed(2), dy: +((p.dy || 0) + ddy).toFixed(2) }); };
        if (how === 'dh' || how === 'dv') {
          const H = how === 'dh', S_ = B.slice().sort((a, b) => (H ? a.b.x - b.b.x : a.b.y - b.b.y));
          const tot = S_.reduce((a, q) => a + (H ? q.b.w : q.b.h), 0), gap = ((H ? R - L : Bo - T) - tot) / (S_.length - 1);
          let pos = H ? L : T;
          S_.forEach((q) => { if (H) mv_(q, pos - q.b.x, 0); else mv_(q, 0, pos - q.b.y); pos += (H ? q.b.w : q.b.h) + gap; });
        } else B.forEach((q) => {
          const b = q.b;
          const ddx = how === 'left' ? L - b.x : how === 'right' ? R - (b.x + b.w) : how === 'cx' ? (L + R) / 2 - (b.x + b.w / 2) : 0;
          const ddy = how === 'top' ? T - b.y : how === 'bottom' ? Bo - (b.y + b.h) : how === 'cy' ? (T + Bo) / 2 - (b.y + b.h / 2) : 0;
          if (ddx || ddy) mv_(q, ddx, ddy);
        });
        o.redraw();
      }
    });
    /* + : agrandir (1/50 → 1/25 …) ; − : réduire (1/50 → 1/75 …), pour chaque vue sélectionnée */
    function step(d) {
      if (!sel.length) return;
      sel.forEach((v) => {
        const z = zoneOf(v); if (!z) return;
        const e = +z.dataset.ech, L = ECHS.includes(e) ? ECHS : ECHS.concat(e).sort((a, c) => a - c), i = L.indexOf(e);
        const n = L[Math.min(L.length - 1, Math.max(0, i - d))]; if (n !== e) set(v, { e: n });
      });
      o.redraw();
    }
    if (typeof document !== 'undefined') document.addEventListener('keydown', (ev) => {
      if (!on || !sel.length || !o.isSheet() || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (ev.target.closest && ev.target.closest('input,select,textarea,[contenteditable="true"]')) return;
      const d = ev.key === '+' || ev.key === 'Add' ? 1 : ev.key === '-' || ev.key === 'Subtract' ? -1 : 0;
      if (d) { ev.preventDefault(); step(d); }
    });
    o.cont.addEventListener('change', (ev) => { const ip = ev.target.closest('.mepbar input[data-mep="ang"]'); if (!ip) return; let r = (+ip.value || 0) % 360; if (r > 180) r -= 360; if (r <= -180) r += 360; sel.forEach((v) => set(v, { r: +r.toFixed(2) })); o.redraw(); });
    o.cont.addEventListener('change', (ev) => {
      const f = ev.target.closest('.mepbar select[data-mep="fmt"]'), g = ev.target.closest('.mepbar input[data-mep="tgap"]');
      if (f) { const s0 = S(); if (f.value) s0.format = f.value; else delete s0.format; o.redraw(); }
      else if (g) { const s0 = S(), v = Math.max(2, Math.min(40, +g.value || 8)); if (v === 8) delete s0.tgap; else s0.tgap = v; o.redraw(); }
    });
    o.cont.addEventListener('change', (ev) => { const sl = ev.target.closest('.mepbar select[data-mep="ech"]'); if (!sl) return; sel.forEach((v) => set(v, { e: +sl.value })); o.redraw(); });
    o.cont.addEventListener('pointerdown', (ev) => {
      if (ev.target.closest('.mepbar')) { ev.stopImmediatePropagation(); return; }   // la barre garde ses clics
      if (!on || !o.isSheet() || ev.button !== 0) return;
      const z = ev.target.closest('svg.zone[data-vid]'), rt = o.root(); if (!z || !rt) return;
      ev.stopImmediatePropagation(); ev.preventDefault();
      const m = rt.getScreenCTM();
      const g = z.parentNode && z.parentNode.classList && z.parentNode.classList.contains('vrot') ? z.parentNode : null;
      mv = { z, g, t0: g ? g.getAttribute('transform') : '', vid: z.dataset.vid, x: ev.clientX, y: ev.clientY, k: 1 / Math.hypot(m.a, m.b), x0: +z.getAttribute('x'), y0: +z.getAttribute('y'), moved: false, shift: ev.shiftKey || ev.ctrlKey || ev.metaKey, dx: 0, dy: 0,
        others: zones().filter((q) => q !== z).map(zBox), me: zBox(z) };
      o.cont.setPointerCapture(ev.pointerId);
    }, true);
    o.cont.addEventListener('pointermove', (ev) => {
      if (!mv) return;
      ev.stopImmediatePropagation();
      if (!mv.moved && Math.hypot(ev.clientX - mv.x, ev.clientY - mv.y) < 4) return;
      mv.moved = true;
      mv.dx = (ev.clientX - mv.x) * mv.k; mv.dy = (ev.clientY - mv.y) * mv.k;
      /* repères magnétiques : bords et centres alignés sur ceux des autres vues (Alt : sans aimantation) */
      const gl = [], tol = 8 * mv.k;
      if (!ev.altKey) {
        const b = mv.me, xs = (q) => [q.x, q.x + q.w / 2, q.x + q.w], ys = (q) => [q.y, q.y + q.h / 2, q.y + q.h];
        let bx = null, by = null;
        mv.others.forEach((q) => {
          xs({ x: b.x + mv.dx, w: b.w }).forEach((a) => xs(q).forEach((t) => { const d = t - a; if (Math.abs(d) <= tol && (!bx || Math.abs(d) < Math.abs(bx.d))) bx = { d, t }; }));
          ys({ y: b.y + mv.dy, h: b.h }).forEach((a) => ys(q).forEach((t) => { const d = t - a; if (Math.abs(d) <= tol && (!by || Math.abs(d) < Math.abs(by.d))) by = { d, t }; }));
        });
        if (bx) { mv.dx += bx.d; gl.push(['v', bx.t]); }
        if (by) { mv.dy += by.d; gl.push(['h', by.t]); }
      }
      guides(gl);
      if (mv.g) mv.g.setAttribute('transform', `translate(${mv.dx.toFixed(2)} ${mv.dy.toFixed(2)}) ${mv.t0}`);
      else { mv.z.setAttribute('x', (mv.x0 + mv.dx).toFixed(2)); mv.z.setAttribute('y', (mv.y0 + mv.dy).toFixed(2)); }
    }, true);
    o.cont.addEventListener('pointerup', (ev) => {
      if (!mv) return; const d = mv; mv = null; ev.stopImmediatePropagation(); guides([]);
      if (d.moved) {
        const p = cur(d.vid);
        set(d.vid, { dx: +((p.dx || 0) + d.dx).toFixed(2), dy: +((p.dy || 0) + d.dy).toFixed(2) });
        if (!sel.includes(d.vid)) sel = d.shift ? sel.concat(d.vid) : [d.vid];
        o.redraw(); return;
      }
      if (d.shift) sel = sel.includes(d.vid) ? sel.filter((v) => v !== d.vid) : sel.concat(d.vid); else sel = [d.vid];
      bar();
    }, true);
    return { bar, active: () => on };
  }
  return { mepAttach };
});
