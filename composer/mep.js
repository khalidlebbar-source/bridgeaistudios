/* BridgeAI Studios — Bridge Composer : MISE EN PAGE DES PLANCHES (commune à tous les types d'ouvrages).
 * Sur une planche, chaque vue (svg.zone[data-vid]) peut être déplacée à la souris, recevoir une échelle imposée, et être
 * alignée sur une autre (hauts, centres sur une horizontale ou une verticale, bords gauches, même échelle).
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
    st.textContent = `.mepbar{position:absolute;right:10px;top:8px;z-index:5;display:flex;align-items:center;gap:6px;flex-wrap:wrap;max-width:calc(100% - 20px);background:rgba(255,255,255,.96);border:1px solid #d5dbe4;border-radius:8px;padding:5px 8px;box-shadow:0 4px 14px rgba(0,0,0,.08);font:12px system-ui,sans-serif;color:#1b2230}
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
      if (!o.isSheet() || !rt) { b.hidden = true; return; }
      b.hidden = false;
      const ids = zones().map((z) => z.dataset.vid); sel = sel.filter((v) => ids.includes(v));
      zones().forEach((z) => z.classList.toggle('mepsel', sel.includes(z.dataset.vid)));
      if (rt.parentNode) rt.parentNode.classList.toggle('mep', on);
      if (!on) { b.innerHTML = '<button type="button" data-mep="on" title="Déplacer les vues, choisir leur échelle, les aligner">✥ Mise en page</button>'; return; }
      const z0 = sel.length ? zoneOf(sel[0]) : null, ech = z0 ? +z0.dataset.ech : 0;
      let h = '<b>Mise en page</b>';
      if (!sel.length) h += '<span>Glissez une vue pour la déplacer · cliquez-la pour la sélectionner (Maj : plusieurs)</span>';
      else {
        h += `<button type="button" data-mep="ech:-1" title="Réduire : échelle inférieure (touche −)">−</button><label>Échelle 1/<select data-mep="ech">${(ECHS.includes(ech) ? ECHS : ECHS.concat(ech).sort((a, c) => a - c)).map((e) => `<option value="${e}"${e === ech ? ' selected' : ''}>${e}</option>`).join('')}</select></label><button type="button" data-mep="ech:1" title="Agrandir : échelle supérieure (touche +)">+</button>`;
        const r0 = cur(sel[0]).r || 0;
        h += `<span class="sep"></span><button type="button" data-mep="rot:90" title="Tourner de 90° (sens trigonométrique)">⟲ 90°</button><button type="button" data-mep="rot:-90" title="Tourner de 90° (sens horaire)">⟳ 90°</button><label>Angle <input type="number" data-mep="ang" value="${r0}" step="1" style="width:58px"> °</label>`;
        if (sel.length > 1) h += '<span class="sep"></span><button type="button" data-mep="al:top" title="Aligner les hauts sur la première vue choisie">⤒ Hauts</button><button type="button" data-mep="al:cy" title="Centres sur une même horizontale (première vue)">⇹ Horizontale</button><button type="button" data-mep="al:cx" title="Centres sur une même verticale (première vue)">⇅ Verticale</button><button type="button" data-mep="al:left" title="Aligner les bords gauches">⇤ Gauches</button><button type="button" data-mep="al:ech" title="Même échelle que la première vue">= Échelle</button><button type="button" data-mep="al:rot" title="Même angle que la première vue">= Angle</button>';
        h += '<span class="sep"></span><button type="button" data-mep="reset" title="Position et échelle automatiques">Réinitialiser</button>';
      }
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
        const z0 = zoneOf(sel[0]); if (!z0) return;
        const ref = zBox(z0), how = c.slice(3), e0 = +z0.dataset.ech;
        sel.slice(1).forEach((v) => {
          const z = zoneOf(v); if (!z) return;
          if (how === 'ech') { set(v, { e: e0 }); return; }
          if (how === 'rot') { set(v, { r: cur(sel[0]).r || 0 }); return; }
          const q = zBox(z), p = cur(v);
          const ddx = how === 'cx' ? (ref.x + ref.w / 2) - (q.x + q.w / 2) : how === 'left' ? ref.x - q.x : 0;
          const ddy = how === 'cy' ? (ref.y + ref.h / 2) - (q.y + q.h / 2) : how === 'top' ? ref.y - q.y : 0;
          set(v, { dx: +((p.dx || 0) + ddx).toFixed(2), dy: +((p.dy || 0) + ddy).toFixed(2) });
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
    o.cont.addEventListener('change', (ev) => { const sl = ev.target.closest('.mepbar select[data-mep="ech"]'); if (!sl) return; sel.forEach((v) => set(v, { e: +sl.value })); o.redraw(); });
    o.cont.addEventListener('pointerdown', (ev) => {
      if (ev.target.closest('.mepbar')) { ev.stopImmediatePropagation(); return; }   // la barre garde ses clics
      if (!on || !o.isSheet() || ev.button !== 0) return;
      const z = ev.target.closest('svg.zone[data-vid]'), rt = o.root(); if (!z || !rt) return;
      ev.stopImmediatePropagation(); ev.preventDefault();
      const m = rt.getScreenCTM();
      const g = z.parentNode && z.parentNode.classList && z.parentNode.classList.contains('vrot') ? z.parentNode : null;
      mv = { z, g, t0: g ? g.getAttribute('transform') : '', vid: z.dataset.vid, x: ev.clientX, y: ev.clientY, k: 1 / Math.hypot(m.a, m.b), x0: +z.getAttribute('x'), y0: +z.getAttribute('y'), moved: false, shift: ev.shiftKey, dx: 0, dy: 0 };
      o.cont.setPointerCapture(ev.pointerId);
    }, true);
    o.cont.addEventListener('pointermove', (ev) => {
      if (!mv) return;
      ev.stopImmediatePropagation();
      if (!mv.moved && Math.hypot(ev.clientX - mv.x, ev.clientY - mv.y) < 4) return;
      mv.moved = true;
      mv.dx = (ev.clientX - mv.x) * mv.k; mv.dy = (ev.clientY - mv.y) * mv.k;
      if (mv.g) mv.g.setAttribute('transform', `translate(${mv.dx.toFixed(2)} ${mv.dy.toFixed(2)}) ${mv.t0}`);
      else { mv.z.setAttribute('x', (mv.x0 + mv.dx).toFixed(2)); mv.z.setAttribute('y', (mv.y0 + mv.dy).toFixed(2)); }
    }, true);
    o.cont.addEventListener('pointerup', (ev) => {
      if (!mv) return; const d = mv; mv = null; ev.stopImmediatePropagation();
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
