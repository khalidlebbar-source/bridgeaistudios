// Maquette 3D sequentielle d'un tablier. Donnees chiffrees (AES-GCM). Plan (x, y) -> three : (x, z, -y)
import * as THREE from 'three';
import { OrbitControls } from 'orbite';
const $ = i => document.getElementById(i);
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const COUL = { HA10: '#16a04a', HA12: '#0aa3c2', HA14: '#2b49e0', HA16: '#c421b4', HA20: '#23272e', HA25: '#8a929e', DX12: '#a3161c', Gaine: '#e8590c', Neuf: '#8a4b00' };
const KG = { 10: .617, 12: .888, 14: 1.208, 16: 1.578, 20: 2.466, 25: 3.854 };
const fr = (v, n = 2) => v.toLocaleString('fr-FR', { minimumFractionDigits: n, maximumFractionDigits: n });
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

async function lire() { // lien : #<id>.<cle> ; la cle ne quitte pas le navigateur
  const m = /^#([a-z0-9]{8,})\.([A-Za-z0-9]{16,})$/.exec(location.hash);
  if (!m) throw 'Ce lien est incomplet. Demande le lien entier à la personne qui te l’a transmis.';
  const r = await fetch(`d/${m[1]}.bin`); if (!r.ok) throw 'Cette maquette n’est plus disponible.';
  const b = await r.arrayBuffer(), k = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', new TextEncoder().encode(m[2])), 'AES-GCM', false, ['decrypt']);
  let c; try { c = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, k, b.slice(12)); } catch { throw 'La clé du lien n’est pas la bonne. Vérifie que le lien a été copié en entier.'; }
  return new Response(new Blob([c]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
}
addEventListener('hashchange', () => location.reload());

function demarrer(D) {
  document.title = D.titre + ', maquette 3D'; $('titre').textContent = D.titre; $('sous').textContent = D.sous; $('ctl').replaceChildren(el('b', '', D.ctl[0]), ' ' + D.ctl[1]);
  const cv = $('vue'), ren = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
  ren.setPixelRatio(Math.min(devicePixelRatio, 2)); ren.setClearColor('#eceff3');
  const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, .1, 400), ctl = new OrbitControls(cam, cv);
  ctl.enableDamping = true; ctl.dampingFactor = .12; ctl.zoomToCursor = true; ctl.minDistance = .3; ctl.maxDistance = 9000;
  sc.add(new THREE.HemisphereLight('#ffffff', '#8c96a5', 2.1)); const s1 = new THREE.DirectionalLight('#fff', 2.2); s1.position.set(-3, 5, 4); cam.add(s1); sc.add(cam);
  // ---------------------------------------------------------------- geometrie
  function tubes(L, r, N) { // L : lignes [y, x, z] x 1e4
    const C = [], S = []; for (let i = 0; i < N; i++) { C.push(Math.cos(2 * Math.PI * i / N)); S.push(Math.sin(2 * Math.PI * i / N)); }
    let np = 0, ni = 0; for (const b of L) { const n = b.length / 3; np += n * N; ni += (n - 1) * N * 6 + 2 * (N - 2) * 3; }
    const P = new Float32Array(np * 3), M = new Float32Array(np * 3), I = new Uint32Array(ni), t = V3(), t0 = V3(), u = V3(), v = V3(), q = new THREE.Quaternion(); let p = 0, k = 0;
    for (const b of L) {
      const n = b.length / 3, G = i => [b[i * 3 + 1] / 1e4, b[i * 3 + 2] / 1e4, -b[i * 3] / 1e4], d0 = p;
      for (let i = 0; i < n; i++) {
        const g = G(i), h = G(Math.min(i + 1, n - 1)), e = G(Math.max(i - 1, 0)); t.set(h[0] - e[0], h[1] - e[1], h[2] - e[2]).normalize();
        if (!i) { u.set(0, 1, 0); if (Math.abs(t.y) > .9) u.set(1, 0, 0); u.cross(t).normalize(); } else { q.setFromUnitVectors(t0, t); u.applyQuaternion(q); }
        t0.copy(t); v.crossVectors(t, u);
        for (let j = 0; j < N; j++) { const x = u.x * C[j] + v.x * S[j], y = u.y * C[j] + v.y * S[j], z = u.z * C[j] + v.z * S[j]; P.set([g[0] + x * r, g[1] + y * r, g[2] + z * r], p * 3); M.set([x, y, z], p * 3); p++; }
        if (i) for (let j = 0; j < N; j++) { const A = d0 + (i - 1) * N + j, B = d0 + (i - 1) * N + (j + 1) % N; I[k++] = A; I[k++] = B; I[k++] = A + N; I[k++] = B; I[k++] = B + N; I[k++] = A + N; }
      }
      for (const [o, s] of [[d0, 0], [d0 + (n - 1) * N, 1]]) for (let j = 1; j < N - 1; j++) { I[k++] = o; I[k++] = o + (s ? j : j + 1); I[k++] = o + (s ? j + 1 : j); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(M, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); return g;
  }
  const R = [], blanc = new THREE.Color('#fff'); let h = 0; const m4 = new THREE.Matrix4();
  for (const g of D.g) for (const i of g.g) {
    const teinte = [205, 340, 130, 265, 18, 175, 300, 95, 230, 0][h % 10] + (Math.floor(h / 10) * 7) % 21;
    i.b.sort((p, q) => q[1] + q[q.length - 2] - p[1] - p[p.length - 2]);
    const r = { ...i, g, cd: i.c || (+i.n >= 73 ? COUL.Neuf : COUL[i.t]), cr: i.c || `hsl(${teinte},62%,${36 + (h % 3) * 7}%)`, on: !g.off, ms: [], bb: new THREE.Box3() }; h++;
    r.mat = new THREE.MeshStandardMaterial({ color: r.cd, roughness: .55, metalness: .15, side: i.t === 'Gaine' ? THREE.DoubleSide : THREE.FrontSide }); r.mi = new THREE.MeshStandardMaterial({ color: '#fff', roughness: .55, metalness: .15 });
    const beaucoup = i.nb > 1500;
    for (const j of i.i) {
      const n = j.q.length / 3, m = new THREE.InstancedMesh(tubes([j.p], i.d / 2000, beaucoup ? 4 : 6), r.mi, n), ord = [...Array(n).keys()].sort((p, q) => j.q[q * 3] - j.q[p * 3]);
      for (let k = 0; k < n; k++) { const o = ord[k] * 3; m4.makeRotationY(j.q[o + 2]); m4.setPosition(j.q[o] / 1e4, 0, -j.q[o + 1] / 1e4); m.setMatrixAt(k, m4); m.setColorAt(k, blanc); }
      m.userData = { n, lo: 0, base: m.instanceMatrix.array.slice() };
      m.computeBoundingSphere(); m.computeBoundingBox(); r.bb.union(m.boundingBox); r.ms.push(m);
      if (!r.p) { m.getMatrixAt(n >> 1, m4); const c = Math.floor(j.p.length / 6) * 3; r.p = V3(j.p[c + 1] / 1e4, j.p[c + 2] / 1e4, -j.p[c] / 1e4).applyMatrix4(m4); }
    }
    if (i.b.length) { const m = new THREE.Mesh(tubes(i.b, i.d / 2000, i.t === 'Gaine' ? 16 : 6), r.mat); m.geometry.computeBoundingBox(); r.bb.union(m.geometry.boundingBox); r.ms.push(m); { const N = i.t === 'Gaine' ? 16 : 6, f = [0]; for (const b of i.b) f.push(f.at(-1) + (b.length / 3 - 1) * N * 6 + 2 * (N - 2) * 3); m.userData = { n: i.b.length, f };
      if (i.t === 'Gaine') { const I = m.geometry.index.array, J = new Uint32Array(I.length), S = i.b[0].length / 3 - 1, k = N * 6, nb = i.b.length, g = [0]; let o = 0; for (let s = 0; s < S; s++) { for (let q = 0; q < nb; q++) { J.set(I.subarray(f[q] + s * k, f[q] + s * k + k), o); o += k; } g.push(o); } for (let q = 0; q < nb; q++) { J.set(I.subarray(f[q] + S * k, f[q + 1]), o); o += 2 * (N - 2) * 3; } g[S] = o; m.geometry.setIndex(new THREE.BufferAttribute(J, 1)); m.userData = { n: S, f: g }; } } if (!r.p) { const b = i.b[i.b.length >> 1], c = Math.floor(b.length / 6) * 3; r.p = V3(b[c + 1] / 1e4, b[c + 2] / 1e4, -b[c] / 1e4); } }
    r.m = new THREE.Group(); for (const m of r.ms) { m.userData.r = r; r.m.add(m); } sc.add(r.m);
    r.kg = i.nom ? 0 : i.nb * i.l * KG[i.d]; delete r.i; delete r.b; R.push(r);
  }
  // beton
  const beton = new THREE.Group(), mb = new THREE.MeshStandardMaterial({ color: '#b9b4a8', transparent: true, opacity: .12, side: THREE.DoubleSide, depthWrite: false, roughness: 1 }), ml = new THREE.LineBasicMaterial({ color: '#3b4352', transparent: true, opacity: .8 }); sc.add(beton);
  { const n = D.ring.length, I = [], T = []; for (let k = 0; k < n - 1; k++) for (let j = 0; j < 8; j++) { const a = k * 8 + j, b = k * 8 + (j + 1) % 8; I.push(a, b, a + 8, b, b + 8, a + 8); }
    const g = new THREE.BufferGeometry(), P = D.ring.flat(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); const f = [[0, 1, 2], [0, 2, 7], [7, 2, 5], [7, 5, 6], [2, 3, 4], [2, 4, 5]]; for (const t of f) { I.push(...t); I.push(...t.map(x => x + (n - 1) * 8)); }
    g.setIndex(I); const g2 = g.toNonIndexed(); g2.computeVertexNormals(); const m = new THREE.Mesh(g2, mb); m.renderOrder = 2; const p = i => V3(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
    for (let j = 0; j < 8; j++) { for (let k = 0; k < n - 1; k++) T.push(p(k * 8 + j), p(k * 8 + 8 + j)); for (const k of [0, n - 1]) T.push(p(k * 8 + j), p(k * 8 + (j + 1) % 8)); }
    beton.add(m, new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(T), ml)); }
  const mA = new THREE.MeshStandardMaterial({ color: '#2a2e36', roughness: .9 }), mL = new THREE.LineBasicMaterial({ color: '#c21d1d' });
  for (const a of D.ap) {
    const G = new THREE.Group(); G.position.set(a.p[0], 0, a.p[1]); G.rotation.y = a.a;
    for (const t of a.aa) { const m = new THREE.Mesh(new THREE.BoxGeometry(.55, .09, .45), mA); m.position.set(t, -.1, 0); G.add(m); }
    G.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([V3(-7, -.15, 0), V3(7, -.15, 0)]), mL)); beton.add(G);
    a.i = el('i', '', a.n); $('ap').append(a.i); a.v = V3(a.e[0], 0, a.e[1]);
  }
  const bt = new THREE.Box3(); for (const r of R) if (!r.g.off) bt.union(r.bb);
  // ---------------------------------------------------------------- rendu a la demande
  let sale = true, vol = null, plans = []; const dessiner = () => { sale = true; }, etq = $('etq'), pt = V3();
  const W = () => cv.parentElement.clientWidth, H = () => cv.parentElement.clientHeight, dans = p => plans.every(q => q.distanceToPoint(p) >= 0);
  new ResizeObserver(() => { ren.setSize(W(), H(), false); cam.aspect = W() / H(); cam.updateProjectionMatrix(); dessiner(); }).observe(cv.parentElement);
  ctl.addEventListener('change', dessiner);
  const pose = (e, p, vis) => { pt.copy(p).project(cam); vis = vis && pt.z < 1 && Math.abs(pt.x) < 1.05; e.hidden = !vis; if (vis) e.style.transform = `translate(${(pt.x + 1) / 2 * W()}px,${(1 - pt.y) / 2 * H()}px) translate(-50%,-50%)`; };
  function boucle(ts) {
    requestAnimationFrame(boucle);
    if (vol) { const k = Math.min((ts - (vol.t ??= ts)) / vol.d, 1), s = k * k * (3 - 2 * k); cam.position.lerpVectors(vol.p0, vol.p1, s); ctl.target.lerpVectors(vol.c0, vol.c1, s); if (k === 1) vol = null; sale = true; }
    avancer(Math.min(.1, (ts - (boucle.t ?? ts)) / 1000)); boucle.t = ts; ctl.update(); if (!sale) return; sale = false; const dd = cam.position.distanceTo(ctl.target); cam.near = Math.max(.05, dd - 95); cam.far = dd + 110; cam.updateProjectionMatrix(); ren.render(sc, cam);
    for (const a of D.ap) pose(a.i, a.v, beton.visible && (!plans.length || $('axe').value === 'z' || dans(a.v)));
    if (!etq.hidden) for (const r of R) pose(r.e_, r.p, r.on && dans(r.p));
  }
  const calme = matchMedia('(prefers-reduced-motion:reduce)').matches;
  function cadrer(dir, lent = true, plat, boite) {
    if (plat != null && cam.fov !== (plat ? 2 : 32)) { cam.fov = plat ? 2 : 32; lent = false; }
    let b = new THREE.Box3(); if (boite) b.copy(boite); else { for (const r of R) if (r.on) b.union(r.bb); if (b.isEmpty()) b.copy(bt); }
    const c = b.getCenter(V3()), z = (dir || cam.position.clone().sub(ctl.target)).clone().normalize(), x = V3(0, 1, 0).cross(z); if (x.lengthSq() < 1e-6) x.set(1, 0, 0); x.normalize();
    const y = z.clone().cross(x), ty = Math.tan(cam.fov * Math.PI / 360) * .84, tx = ty * W() / H(); let D0 = .8;
    for (let i = 0; i < 8; i++) { const p = V3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).sub(c), e = p.dot(z); D0 = Math.max(D0, e + Math.abs(p.dot(x)) / tx, e + Math.abs(p.dot(y)) / ty); }
    if (W() > 980) c.addScaledVector(y, -D0 * ty * .2); else c.addScaledVector(y, -D0 * ty * .25);
    vol = { p0: cam.position.clone(), p1: c.clone().addScaledVector(z, D0), c0: ctl.target.clone(), c1: c, d: lent && !calme ? 550 : 1 };
  }
  // ---------------------------------------------------------------- panneau
  let sel = null, seul = null, avant = null, mode = 'd'; const col = r => mode === 'd' ? r.cd : r.cr;
  for (const [d, n] of Object.entries(COUL)) { const s = el('span'), i = el('i'); i.style.background = n; s.append(i, d === 'Neuf' ? 'Aciers neufs' : d); $('leg').append(s); }
  for (const g of D.g) {
    const G = g.R = R.filter(r => r.g === g), t = el('div', 'grp'), n = el('button', 'nom', g.t), s = g.s_ = el('button', 'seul', 'Seul'); g.k_ = el('small');
    n.title = 'Afficher ou masquer le groupe'; n.onclick = () => { quitte(); const v = !G.every(r => r.on); G.forEach(r => r.on = v); maj(); }; s.setAttribute('aria-label', g.t + ' seul'); s.onclick = () => isoler(G, g); t.append(n, g.k_, s); $('liste').append(t);
    for (const r of G) {
      const d = r.d_ = el('div', 'rep'), l = r.l_ = el('button', 'ligne'), x = el('div', 'tx'), s = r.s_ = el('button', 'seul', 'Seul');
      l.append(el('span', 'num', r.n), x); if (r.nom) x.append(el('b', '', r.nom), el('span', '', r.det)); else x.append(el('b', '', `${r.nb} ${r.t}`), el('span', '', `${r.e ? 'esp. ' + fr(r.e) + ' · ' : ''}L = ${fr(r.l)} m`));
      l.onclick = () => { quitte(); r.on = !r.on; if (!r.on && sel === r) choisir(null); maj(); }; s.setAttribute('aria-label', `Repère ${r.n} seul`); s.onclick = () => isoler([r], r); d.append(l, s); $('liste').append(d); r.e_ = el('i', '', r.n); etq.append(r.e_);
    }
  }
  const cN = new THREE.Color(), cR = new THREE.Color('#e0102a'), cG = new THREE.Color('#c3c9d2');
  function front(r, x) { // instances deja atteintes par le front x
    r.m.visible = true; for (const m of r.ms) { const u = m.userData; if (u.f) continue; let a = 0, b = u.fin ?? u.n; while (a < b) { const k = a + b >> 1; if (u.base[k * 16 + 12] >= x) a = k + 1; else b = k; } m.count = Math.max(0, a - u.lo); }
  }
  function montrer(r, lo, hi) { // fractions posees, de C0 vers C4
    r.m.visible = hi > lo;
    for (const m of r.ms) { const u = m.userData, a = Math.round(lo * u.n), b = Math.round(hi * u.n); if (u.f) { m.geometry.setDrawRange(u.f[a], u.f[b] - u.f[a]); continue; }
      if (u.lo !== a) { m.instanceMatrix.array.set(u.base.subarray(a * 16)); m.instanceMatrix.needsUpdate = true; u.lo = a; } m.count = Math.max(0, b - a); }
  }
  function teinter(r, c, lo = 2) { // au-dela de la fraction lo : en rouge, c'est ce qu'on pose
    r.mat.color.set(lo < 1 ? cR : c); if (lo >= 1 && seq.on) r.mat.color.lerp(cG, .5); r.mat.emissive.set(lo < 1 ? '#4a0008' : '#000');
    for (const m of r.ms) { const u = m.userData; if (u.f) continue; const k0 = Math.round(lo * u.n) - u.lo; cN.set(c); if (seq.on) cN.lerp(cG, E[seq.k][0].startsWith('Gaines') ? .72 : .5); for (let k = 0; k < u.n; k++) m.setColorAt(k, k >= k0 ? cR : cN); m.instanceColor.needsUpdate = true; }
  }
  function maj() {
    if (seq.on) return etape();
    let kg = 0; for (const r of R) { montrer(r, 0, r.on ? 1 : 0); teinter(r, col(r), sel === r ? 0 : 2); const c = col(r); r.d_.classList.toggle('on', r.on); r.d_.classList.toggle('sel', sel === r); r.d_.style.setProperty('--c', c); r.e_.style.setProperty('--c', c); r.l_.setAttribute('aria-pressed', r.on); r.s_.classList.toggle('on', seul === r); if (r.on) kg += r.kg; }
    for (const g of D.g) { g.k_.textContent = `${g.R.filter(r => r.on).length}/${g.R.length}`; g.s_.classList.toggle('on', seul === g); }
    $('total').replaceChildren(el('b', '', fr(kg / 1000, 1) + ' t')); $('leg').hidden = mode !== 'd'; etq.hidden = !$('num').checked; dessiner();
  }
  const quitte = () => { seul = avant = null; finSeq(); };
  function isoler(L, q) {
    finSeq();
    if (seul === q) { if (avant) R.forEach((r, i) => r.on = avant[i]); seul = avant = null; choisir(null); }
    else { avant ??= R.map(r => r.on); seul = q; R.forEach(r => r.on = L.includes(r)); choisir(null); if (q === L[0]) { fiche(L[0]); L[0].d_.scrollIntoView({ block: 'nearest' }); } }
    maj();
  }
  // ---------------------------------------------------------------- sequence de pose
  // [titre, consigne, [[repere, debut, fin]...]] ; fractions comptees de C0 vers C4
  const E = D.etapes;
  const parN = Object.fromEntries(R.map(r => [r.n, r]));
  const seq = { on: false, k: 0, f: 1, joue: false, v: 1, att: 0 };
  E.forEach((e, i) => { // ce qui est pose dans l'etape, et la boite a cadrer
    let nb = 0, d = new Set(), b = new THREE.Box3(); e.p = e[2].map(([n, a, z]) => { const r = parN[n]; nb += Math.round(r.nb * (z - a)); d.add(r.t); for (const m of r.ms) { const u = m.userData; if (u.f) b.union(m.geometry.boundingBox); else for (let k = Math.round(a * u.n), K = Math.round(z * u.n), s = Math.max(1, K - k >> 5); k < K; k += s) { const q = k * 16; b.expandByPoint(V3(u.base[q + 12], .1, u.base[q + 14])); } } return { r, a, z }; });
    if (b.isEmpty()) b.copy(bt); else { b.min.y = 0; b.max.y = .9; b.min.z -= 4; b.max.z += 4; const l = b.max.x - b.min.x; if (l < 15) { b.min.x -= (15 - l) / 2; b.max.x += (15 - l) / 2; } }
    e.long = b.max.x - b.min.x > 40 && e.p.length > 0 && !e[3]; e.b = b; e.t = e.p.length ? `${nb.toLocaleString('fr-FR')} ${e[2][0][0] === 'G' ? 'gaines Ø 86' : 'barres · ' + [...d].join(', ')}` : '';
    const o = el('option', '', `${i + 1}. ${e[0]}`); o.value = i; $('saut').append(o); });
  const axe0 = f => bt.max.x + .5 - f * (bt.max.x - bt.min.x + 1);
  function hausse(k) { if (beton.scale.y === k) return; beton.scale.y = k; for (const r of R) r.m.scale.y = k; }
  function etape() { // etat exact a l'instant (k, f)
    const V = E[seq.k][3], S = new Map(); hausse(V === 'elev' ? 4 : 1); if (!V && $('smode').value === 'plus') for (let i = 0; i < seq.k; i++) for (const { r, z } of E[i].p) S.set(r, [0, z, 2]);
    for (const { r, a, z } of E[seq.k].p) S.set(r, $('smode').value === 'plus' ? [0, a + (z - a) * seq.f, a] : [a, a + (z - a) * seq.f, a]);
    let kg = 0; for (const r of R) { const s = S.get(r) || [0, 0, 2]; montrer(r, s[0], s[1]); if (s[2] < 2 && seq.f < 1 && E[seq.k].long && r.t !== 'Gaine') { montrer(r, s[0], E[seq.k].p.find(p => p.r === r).z); for (const m of r.ms) m.userData.fin = m.count + m.userData.lo; front(r, axe0(seq.f)); for (const m of r.ms) delete m.userData.fin; } if (seq.neuf) teinter(r, col(r), s[2]); r.on = s[1] > s[0]; kg += r.kg * (s[1] - s[0]);
      if (seq.neuf) { const c = col(r); r.d_.classList.toggle('on', r.on || s[2] < 2); r.d_.classList.toggle('sel', s[2] < 2); r.d_.style.setProperty('--c', c); r.e_.style.setProperty('--c', c); r.s_.classList.remove('on'); } }
    if (seq.neuf) { for (const g of D.g) { g.k_.textContent = `${g.R.filter(r => r.on || r.d_.classList.contains('sel')).length}/${g.R.length}`; g.s_.classList.remove('on'); }
      const e = E[seq.k]; $('stitre').textContent = e[0]; $('scons').textContent = e[1]; $('snum').textContent = `${seq.k + 1}/${E.length}`; $('snb').textContent = e.t; $('avance').value = seq.k; $('saut').value = seq.k; if (e.p[0]) e.p[0].r.d_.scrollIntoView({ block: 'nearest' }); }
    $('total').replaceChildren(el('b', '', fr(kg / 1000, 1) + ' t')); $('leg').hidden = mode !== 'd'; etq.hidden = !$('num').checked; seq.neuf = false; dessiner();
  }
  function aller(k, f = 0, cam_ = true) {
    if (!seq.on) sansCoupe(); seq.on = true; document.body.classList.add('seq'); seul = avant = null; choisir(null); seq.k = Math.max(0, Math.min(E.length - 1, k)); seq.f = E[seq.k].p.length && !E[seq.k][3] ? f : 1; seq.att = 0; seq.neuf = true; etape();
    if (cam_ && $('suivre').checked) if (seq.f < 1 && E[seq.k].long && E[seq.k][2][0][0] === 'G') rail(0); else { const V = E[seq.k][3], h4 = bt.clone(); h4.max.y = 3.8; if (V === 'plan') cadrer(V3(0, 1, .0001), true, true, bt); else if (V) cadrer(V3(0, .0001, 1), true, true, h4); else cadrer(seq.k ? V3(-.12, 1, .95) : iso, true, false, E[seq.k].long && seq.f < 1 ? fen(0) : seq.k === 1 ? bt : E[seq.k].b); }
    seq.c = null;
  }
  function rail(f) { // la camera avance derriere le bout des gaines, dans l'axe du tablier
    const s = Math.max(4, Math.min(82, f * 85 - .5)), P = (s, z) => { const t = D.TH0 - s / D.R0; return V3(D.R0 * Math.sin(t), z, -(D.R0 * Math.cos(t) - D.R0)); };
    vol = null; if (cam.fov !== 32) cam.fov = 32; cam.position.copy(P(s - 7.5, 3)); ctl.target.copy(P(s - 1.2, .15)); dessiner();
  }
  const axe = f => { const s = -3 + f * 84, t = D.TH0 - s / D.R0; return V3(D.R0 * Math.sin(t), .45, -(D.R0 * Math.cos(t) - D.R0)); }, fen = f => new THREE.Box3().setFromCenterAndSize(axe(f), V3(17, .9, 13));
  function jouer(v) { seq.joue = v; $('lect').textContent = v ? 'Pause' : 'Lecture'; $('lect').setAttribute('aria-pressed', v); }
  function finSeq() { jouer(false); if (!seq.on) return; hausse(1); seq.on = false; document.body.classList.remove('seq'); }
  function avancer(dt) { // appele a chaque image
    if (!seq.on) return; const v = +$('vit').value;
    if (seq.f < 1) { const e = E[seq.k]; seq.f = Math.min(1, seq.f + dt * v / (e.long ? 9 : 3.2)); etape();
      if (e.long && e[2][0][0] === 'G') { if ($('suivre').checked) rail(seq.f); return; }
      if (e.long && $('suivre').checked && !vol) { const c = axe(seq.f); if (seq.c) { c.clone().sub(seq.c).toArray().forEach((d, i) => { const q = 'xyz'[i]; cam.position[q] += d; ctl.target[q] += d; }); } seq.c = c; } return; }
    if (!seq.joue) return; seq.att += dt * v; if (seq.att < (E[seq.k][3] ? 5 : 1.6)) return; if (seq.k === E.length - 1) jouer(false); else aller(seq.k + 1);
  }
  const pas = s => { jouer(false); if (!seq.on) return aller(seq.k, 1); if (s > 0 && seq.f < 1) { seq.f = 1; return etape(); } aller(seq.k + s, s > 0 ? 0 : 1); };
  $('prec').onclick = () => pas(-1); $('suiv').onclick = () => pas(1); $('debut').onclick = () => { jouer(false); aller(0); };
  $('lect').onclick = () => { if (seq.joue) return jouer(false); if (!seq.on) aller(seq.k, 1); else if (seq.k === E.length - 1) aller(0); jouer(true); };
  $('avance').max = E.length - 1; $('avance').oninput = e => { jouer(false); aller(+e.target.value, 1); }; $('saut').onchange = e => { jouer(false); aller(+e.target.value); };
  $('smode').onchange = () => { if (seq.on) { seq.neuf = true; etape(); } else aller(seq.k, 1); };
  function fiche(r) {
    const f = $('fiche'); f.hidden = !r; if (!r) return; f.style.setProperty('--c', r.cd); const x = el('button', 'x', '×'); x.setAttribute('aria-label', 'Fermer'); x.onclick = () => { choisir(null); maj(); };
    const dl = el('dl'), li = (k, v) => dl.append(el('dt', '', k), el('dd', '', v));
    if (r.f) for (const [k, v] of r.f) li(k, v); else { li('Acier', r.t); li('Nombre', r.nb); if (r.e) li('Espacement', fr(r.e) + ' m'); li('Longueur', fr(r.l) + ' m'); li('Masse', fr(r.kg, 0) + ' kg'); }
    const b = el('div', 'lig'), m = el('button', 'bt', 'Masquer'), s = el('button', 'bt', seul === r ? 'Tout revoir' : 'Voir seul'); m.onclick = () => { quitte(); r.on = false; choisir(null); maj(); }; s.onclick = () => isoler([r], r); b.append(m, s);
    f.replaceChildren(x, el('h2', '', r.nom || 'Repère ' + r.n), el('p', '', r.g.t), dl); if (r.no) f.append(el('p', 'no', r.no)); f.append(b);
  }
  const choisir = r => { sel = r; fiche(r); };
  const PRE = [['Nappe inf.', 'ti'], ['+ Cadres', 'ti ca'], ['+ Câbles', 'ti ca ga'], ['+ Nappe sup.', 'ti ca ga ts'], ['Tout', 'ti ca ga ts fi fs en ab']];
  for (const [n, k] of PRE) { const b = el('button', 'bt', n); b.onclick = () => { quitte(); const s = k.split(' '); R.forEach(r => r.on = s.includes(r.g.k)); choisir(null); maj(); }; $('pres').append(b); }
  $('rien').onclick = () => { quitte(); R.forEach(r => r.on = false); choisir(null); maj(); };
  document.querySelectorAll('[data-coul]').forEach(b => b.onclick = () => { mode = b.dataset.coul; document.querySelectorAll('[data-coul]').forEach(c => { c.classList.toggle('on', c === b); c.setAttribute('aria-pressed', c === b); }); seq.neuf = true; maj(); });
  // vues
  const iso = V3(-.1, 1, .75), zone = (a, r) => new THREE.Box3(V3(a.p[0] - r, 0, a.p[1] - 6), V3(a.p[0] + r, .9, a.p[1] + 6));
  const VU = [['Ensemble', () => cadrer(iso, true, false, bt)], ['Dessus', () => cadrer(V3(0, 1, .0001), true, true, bt)], ['Dessous', () => cadrer(V3(0, -1, .0001), true, true, bt)], ...[...D.ap].reverse().map(a => [a.n, () => { sansCoupe(); cadrer(V3(-.1, 1, .55), true, false, zone(a, a.n === 'C4' ? 4.6 : 4)); if (a.n === 'C4') { vol.c1.x += 2.4; vol.p1.x += 2.4; } if (a.n === 'C0') { vol.c1.x -= 2; vol.p1.x -= 2; } }])];
  for (const [n, f] of VU) { const b = el('button', 'bt', n); b.onclick = f; $('vues').append(b); }
  $('num').onchange = () => { seq.neuf = true; maj(); }; $('beton').oninput = e => { const o = e.target.value / 100; mb.opacity = o; mb.depthWrite = o > .97; beton.visible = o > 0; dessiner(); };
  // coupes : tranche de 0,50 m suivant les barres ou d'equerre ; en plan, on enleve le dessus
  function couper(cam_) {
    const k = $('axe').value, p = $('pos').value / 1000; $('pos').disabled = !k; plans = []; $('ps').textContent = '';
    if (k === 'z') { const z = p * .92; plans = [new THREE.Plane(V3(0, -1, 0), z)]; $('ps').textContent = `z = ${fr(z)} m`; if (cam_) cadrer(V3(0, 1, .0001), true, true, bt); }
    else if (k) {
      const s = 85 * (1 - p) - .4, t = D.TH0 - s / D.R0, c = V3(D.R0 * Math.sin(t), .45, -(D.R0 * Math.cos(t) - D.R0)), a = k === 'b' ? D.AL : 0, u = V3(Math.sin(t - a), 0, -Math.cos(t - a)), n = V3(-u.z, 0, u.x); // n : vers C0
      plans = [new THREE.Plane().setFromNormalAndCoplanarPoint(n.clone(), c.clone().addScaledVector(n, -.5)), new THREE.Plane().setFromNormalAndCoplanarPoint(n.clone().negate(), c)];
      const A = D.ap.map(x => x.s), q = A.reduce((m, v, i) => Math.abs(v - s) < Math.abs(A[m] - s) ? i : m, 0); $('ps').textContent = `à ${fr(Math.abs(s - A[q]), 1)} m de ${D.ap[q].n}`;
      const b = new THREE.Box3().setFromCenterAndSize(c, V3(Math.abs(u.x) * 12.6 + .1, 1, Math.abs(u.z) * 12.6 + .1));
      if (cam_) cadrer(n, true, true, b); else { const v = cam.position.clone().sub(ctl.target); ctl.target.copy(c); cam.position.copy(c).add(v); }
    }
    ren.clippingPlanes = plans; dessiner();
  }
  function sansCoupe() { if ($('axe').value) { $('axe').value = ''; couper(); } }
  $('axe').onchange = () => { $('pos').value = { b: 500, t: 40, z: 120 }[$('axe').value] ?? 500; couper(true); if (!$('axe').value) cadrer(iso, true, false, bt); }; $('pos').oninput = () => couper();
  // clic sur une barre
  const ray = new THREE.Raycaster(), xy = new THREE.Vector2(); let bas = null;
  cv.addEventListener('pointerdown', e => { vol = null; bas = [e.clientX, e.clientY]; document.body.classList.remove('ouvert'); });
  cv.addEventListener('pointerup', e => { if (!bas || Math.hypot(e.clientX - bas[0], e.clientY - bas[1]) > 5) return; const b = cv.getBoundingClientRect(); xy.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2); ray.setFromCamera(xy, cam); const i = ray.intersectObjects(R.filter(r => r.on).flatMap(r => r.ms), false).find(i => dans(i.point)), r = i ? i.object.userData.r : null; jouer(false); seq.neuf = true; choisir(r); maj(); if (r) r.d_.scrollIntoView({ block: 'nearest' }); });
  let main = false; const outil = (m, garde) => { if (!garde) main = m; ctl.mouseButtons.LEFT = m ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE; ctl.mouseButtons.RIGHT = m ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN; ctl.touches.ONE = m ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE; cv.classList.toggle('main', m); for (const [i, v] of [['main', m], ['tourner', !m]]) { $(i).classList.toggle('on', v); $(i).setAttribute('aria-pressed', v); } };
  $('main').onclick = () => outil(true); $('tourner').onclick = () => outil(false);
  addEventListener('keydown', e => { if (/INPUT|SELECT|BUTTON/.test(e.target.tagName) && e.code === 'Space' || /INPUT|SELECT/.test(e.target.tagName)) return; if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) outil(true, 1); } else if (/^Arrow(Right|Left)$/.test(e.key)) (e.preventDefault(), pas(e.key === 'ArrowRight' ? 1 : -1)); else if (e.key === 'Escape') { if (seul) isoler([], seul); else { choisir(null); maj(); } } });
  addEventListener('keyup', e => { if (e.code === 'Space') outil(main); }); cv.addEventListener('wheel', () => { vol = null; }, { passive: true });
  $('menu').onclick = () => $('menu').setAttribute('aria-expanded', document.body.classList.toggle('ouvert'));
  ren.setSize(W(), H(), false); cam.aspect = W() / H(); cam.updateProjectionMatrix(); cam.position.set(-20, 40, 50); ctl.target.copy(bt.getCenter(V3()));
  R.forEach(r => r.on = false); aller(0, 1); cadrer(iso, false, false, bt); addEventListener('blur', () => { boucle.t = undefined; }); requestAnimationFrame(boucle); $('voile').hidden = true;
}
lire().then(demarrer).catch(e => { console.error(e); $('etat').textContent = typeof e === 'string' ? e : 'La maquette ne peut pas s’ouvrir ici. Essaie dans une version récente de Chrome ou Edge, avec l’accélération graphique activée.'; });
