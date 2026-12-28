// Visionneuse 3D de ferraillage. Lien : /vue3d/#<id>.<cle> — la maquette est chiffree (AES-GCM), la cle ne quitte pas le navigateur.
import * as THREE from 'three';
import { OrbitControls } from '/vendor/three/OrbitControls.js';
const $ = i => document.getElementById(i);
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const COUL = { HA10: '#16a04a', HA12: '#0aa3c2', HA14: '#2b49e0', HA16: '#c421b4', HA20: '#23272e', HA25: '#8a929e', HA32: '#51606f', DX10: '#a3161c', DX20: '#c2255c', DX25: '#7a1f3d', Tube: '#e8590c' };
const KG = { 10: .617, 12: .888, 14: 1.208, 16: 1.578, 20: 2.466, 25: 3.854, 32: 6.313 };
const fr = (v, n = 2) => v.toLocaleString('fr-FR', { minimumFractionDigits: n, maximumFractionDigits: n });
addEventListener('hashchange', () => location.reload());

async function ouvrir() {
  const m = /^#([a-z0-9]{8,})\.([A-Za-z0-9]{16,})$/.exec(location.hash);
  if (!m) throw 'Ce lien est incomplet. Demande le lien entier à la personne qui te l’a transmis.';
  const r = await fetch(`d/${m[1]}.bin`, { cache: 'no-cache' });
  if (!r.ok) throw 'Cette maquette n’est plus disponible.';
  const b = await r.arrayBuffer();
  const k = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', new TextEncoder().encode(m[2])), 'AES-GCM', false, ['decrypt']);
  let c;
  try { c = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, k, b.slice(12)); } catch { throw 'La clé du lien n’est pas la bonne. Vérifie que le lien a été copié en entier.'; }
  return new Response(new Blob([c]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
}

function demarrer(D) {
  document.title = D.titre + ' — Maquette 3D'; $('titre').textContent = D.titre; $('sous').textContent = D.sous;
  // repere du modele : X vers le remblai, Y en travers, Z vers le haut -> three : (Y, Z, -X)
  const cv = $('vue'); let ren; try { ren = new THREE.WebGLRenderer({ canvas: cv, antialias: true }); } catch { throw 'L’affichage 3D est désactivé dans ce navigateur. Active l’accélération graphique, ou ouvre le lien sur un autre appareil.'; }
  ren.setPixelRatio(Math.min(devicePixelRatio, 2)); ren.setClearColor('#eceff3');
  const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, .1, 200), ctl = new OrbitControls(cam, cv);
  ctl.enableDamping = true; ctl.dampingFactor = .12; ctl.zoomToCursor = true; ctl.minDistance = .3; ctl.maxDistance = 4000;
  sc.add(new THREE.HemisphereLight('#ffffff', '#8c96a5', 2.1));
  const s1 = new THREE.DirectionalLight('#fff', 2.2); cam.add(s1); s1.position.set(-3, 5, 4); sc.add(cam);

  // ------------------------------------------------------------ barres
  const N = 8, C = [], S = []; for (let i = 0; i < N; i++) { C.push(Math.cos(2 * Math.PI * i / N)); S.push(Math.sin(2 * Math.PI * i / N)); }
  const a = new THREE.Vector3(), t = new THREE.Vector3(), t0 = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3(), q = new THREE.Quaternion();
  function tubes(L, r, creux) {
    let np = 0, ni = 0; for (const b of L) { const n = b.length / 3; np += n * N + 2; ni += (n - 1) * N * 6 + 2 * N * 3; }
    const P = new Float32Array(np * 3), M = new Float32Array(np * 3), I = new Uint32Array(ni); let p = 0, k = 0;
    const put = (x, y, z, nx, ny, nz) => { P[p * 3] = x; P[p * 3 + 1] = y; P[p * 3 + 2] = z; M[p * 3] = nx; M[p * 3 + 1] = ny; M[p * 3 + 2] = nz; return p++; };
    for (const b of L) {
      const n = b.length / 3, G = i => [b[i * 3 + 1] / 1e4, b[i * 3 + 2] / 1e4, -b[i * 3] / 1e4], d0 = p;
      for (let i = 0; i < n; i++) {
        const g = G(i), h = G(Math.min(i + 1, n - 1)), e = G(Math.max(i - 1, 0)); t.set(h[0] - e[0], h[1] - e[1], h[2] - e[2]).normalize();
        if (!i) { u.set(0, 1, 0); if (Math.abs(t.y) > .9) u.set(1, 0, 0); u.cross(t).normalize(); } else { q.setFromUnitVectors(t0, t); u.applyQuaternion(q); }
        t0.copy(t); v.crossVectors(t, u);
        for (let j = 0; j < N; j++) { const x = u.x * C[j] + v.x * S[j], y = u.y * C[j] + v.y * S[j], z = u.z * C[j] + v.z * S[j]; put(g[0] + x * r, g[1] + y * r, g[2] + z * r, x, y, z); }
        if (i) for (let j = 0; j < N; j++) { const A = d0 + (i - 1) * N + j, B = d0 + (i - 1) * N + (j + 1) % N; I[k++] = A; I[k++] = B; I[k++] = A + N; I[k++] = B; I[k++] = B + N; I[k++] = A + N; }
      }
      if (!creux) for (const [i, s] of [[0, -1], [n - 1, 1]]) {
        const g = G(i), w = G(i ? n - 2 : 1), c = put(...g, g[0] - w[0], g[1] - w[1], g[2] - w[2]), o = d0 + i * N;
        for (let j = 0; j < N; j++) { const A = o + j, B = o + (j + 1) % N; I[k++] = c; if (s > 0) { I[k++] = A; I[k++] = B; } else { I[k++] = B; I[k++] = A; } }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(M, 3)); g.setIndex(new THREE.BufferAttribute(I, 1));
    g.computeBoundingBox(); g.computeBoundingSphere(); return g;
  }
  const w = p => new THREE.Vector3(p[1], p[2], -p[0]);
  function prismes(S, traits, rond) {
    const P = [];
    for (const s of S) {
      const A = s.a.map(w), B = s.b.map(w), n = A.length, V = [...A, ...B], I = [];
      const nn = new THREE.Vector3(); for (let i = 0; i < n; i++) nn.add(new THREE.Vector3().crossVectors(A[i], A[(i + 1) % n])); nn.normalize();
      const e1 = A[1].clone().sub(A[0]).normalize(), e2 = nn.clone().cross(e1);
      for (const f of THREE.ShapeUtils.triangulateShape(A.map(x => new THREE.Vector2(x.dot(e1), x.dot(e2))), [])) I.push(...f, ...f.map(x => x + n));
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; I.push(i, j, i + n, j, j + n, i + n); traits.push(A[i], A[j], B[i], B[j]); if (!rond || i % 12 === 0) traits.push(A[i], B[i]); }
      for (const i of I) P.push(V[i]);
    }
    const g = new THREE.BufferGeometry().setFromPoints(P); g.computeVertexNormals(); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
  }
  const plan = new THREE.Plane(), R = []; let h = 0;
  for (const g of D.g) for (const i of g.i) {
    const teinte = [205, 340, 130, 265, 18, 175, 300, 95, 230, 0][h % 10] + (Math.floor(h / 10) * 7) % 21, r = { ...i, g, cd: i.c || COUL[i.t] || COUL.Tube, bb: null, cr: `hsl(${teinte}, 62%, ${36 + (h % 3) * 7}%)`, on: !i.off }; h++;
    const tr = []; r.m = new THREE.Mesh(i.s ? prismes(i.s, tr) : tubes(i.b, i.d / 2000), new THREE.MeshStandardMaterial({ color: r.cd, roughness: .55, metalness: .15 })); r.m.userData.r = r; sc.add(r.m);
    if (i.s) { r.m.material.side = THREE.DoubleSide; r.m.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(tr), new THREE.LineBasicMaterial({ color: '#2b313c' }))); r.p = r.m.geometry.boundingBox.getCenter(new THREE.Vector3()); r.kg = 0; R.push(r); continue; }
    if (i.di) { r.m.geometry = tubes(i.b, i.d / 2000, true); r.m.material.side = THREE.DoubleSide; }
    if (g.o) { // meme cage dans chaque pieu
      const M = geo => { const m = new THREE.InstancedMesh(geo, r.m.material, g.o.length); g.o.forEach(([x, y], j) => m.setMatrixAt(j, new THREE.Matrix4().makeTranslation(y, 0, -x))); m.computeBoundingSphere(); return m; };
      const c = M(r.m.geometry); if (i.di) c.add(M(tubes(i.b, i.di / 2000, true))); sc.remove(r.m); c.userData.r = r; r.m = c; sc.add(c);
      r.bb = new THREE.Box3(); for (const [x, y] of g.o) r.bb.union(c.geometry.boundingBox.clone().translate(new THREE.Vector3(y, 0, -x)));
    }
    const b = i.b[Math.floor(i.b.length / 2)], n = b.length / 3, c = Math.floor(n / 2), d = Math.max(c - 1, 0); r.p = new THREE.Vector3((b[c * 3 + 1] + b[d * 3 + 1]) / 2e4, (b[c * 3 + 2] + b[d * 3 + 2]) / 2e4, -(b[c * 3] + b[d * 3]) / 2e4);
    r.kg = i.di || i.nom ? 0 : i.nb * i.l * KG[i.d]; delete r.b; R.push(r);
  }
  // ------------------------------------------------------------ beton
  const beton = new THREE.Group(), mb = new THREE.MeshStandardMaterial({ color: '#b9b4a8', transparent: true, opacity: .14, side: THREE.DoubleSide, depthWrite: false, roughness: 1 }), ml = new THREE.LineBasicMaterial({ color: '#3b4352', transparent: true, opacity: .75 }), mp = ml.clone(); mp.opacity = .3; sc.add(beton);
  for (const s of D.s) {
    const L = [], pieu = 'PX'.includes(s.k), m = new THREE.Mesh(prismes([s], L, pieu), mb); m.renderOrder = 2;
    beton.add(m, new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(L), pieu ? mp : ml));
  }
  const bt = new THREE.Box3(); for (const r of R) bt.union(r.bb || r.m.geometry.boundingBox);

  // ------------------------------------------------------------ routes et remblai autour de la piece
  const CTX = {}; let large = false;
  if (D.ctx) {
    const gr = (l, o) => { const P = new Float32Array(l.length); for (let i = 0; i < l.length; i += 3) { P[i] = l[i + 1]; P[i + 1] = l[i + 2]; P[i + 2] = -l[i]; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1, depthWrite: !o.transparent, ...o })); m.renderOrder = o.transparent ? 3 : 0; return m; };
    CTX.routes = new THREE.Group(); CTX.routes.add(gr(D.ctx.r, { color: '#6a7079', transparent: true, opacity: .5 }), gr(D.ctx.m, { color: '#ffffff', emissive: '#777777' })); CTX.remblai = gr(D.ctx.t, { color: '#96a66c', transparent: true, opacity: .4 });
    $('ctx').hidden = false;
    for (const k of ['routes', 'remblai']) { CTX[k].visible = false; sc.add(CTX[k]); $(k).onclick = () => { const v = CTX[k].visible = !CTX[k].visible; $(k).classList.toggle('on', v); $(k).setAttribute('aria-pressed', v); large = CTX.routes.visible || CTX.remblai.visible; dessiner(); }; }
  }

  // ------------------------------------------------------------ rendu a la demande
  let sale = true; const dessiner = () => { sale = true; };
  const etq = $('etq'), pt = new THREE.Vector3(); let vol = null;
  const W = () => cv.parentElement.clientWidth, H = () => cv.parentElement.clientHeight;
  new ResizeObserver(() => { ren.setSize(W(), H(), false); cam.aspect = W() / H(); cam.updateProjectionMatrix(); dessiner(); }).observe(cv.parentElement);
  ctl.addEventListener('change', dessiner);
  function boucle(ts) {
    requestAnimationFrame(boucle);
    if (vol) { const k = Math.min((ts - (vol.t ??= ts)) / vol.d, 1), s = k * k * (3 - 2 * k); cam.position.lerpVectors(vol.p0, vol.p1, s); ctl.target.lerpVectors(vol.c0, vol.c1, s); if (k === 1) vol = null; sale = true; }
    ctl.update(); if (!sale) return; sale = false; const dd = cam.position.distanceTo(ctl.target); cam.near = Math.max(large ? .2 : .05, dd - (large ? 60 : 30)); cam.far = dd + (large ? 90 : 40); cam.updateProjectionMatrix(); ren.render(sc, cam);
    if (!etq.hidden) for (const r of R) if (r.e) { pt.copy(r.p).project(cam); const vis = r.on && pt.z < 1 && (!coupe() || plan.distanceToPoint(r.p) > 0); r.e.hidden = !vis; if (vis) r.e.style.transform = `translate(${(pt.x + 1) / 2 * W()}px,${(1 - pt.y) / 2 * H()}px) translate(-50%,-50%)`; }
  }
  const calme = matchMedia('(prefers-reduced-motion:reduce)').matches;
  function cadrer(dir, lent = true, plat, boite, tot) { // plat : projection sans perspective, comme sur un plan
    if (plat != null && cam.fov !== (plat ? 1 : 32)) { cam.fov = plat ? 1 : 32; lent = false; }
    const b = new THREE.Box3(); let k = 0; for (const r of R) if (r.on) { b.union(r.bb || r.m.geometry.boundingBox); k++; } if (!k) b.copy(bt); else if (!tot && R.some(r => r.on && r.g.k !== 'X')) b.min.y = Math.max(b.min.y, -4.5);
    if (boite) b.copy(boite);
    const hb = b.max.y - b.min.y, pt_ = matchMedia('(max-width:980px)').matches; b.max.y += hb * (pt_ ? .12 : .07); if (pt_) b.min.y -= Math.max(hb * .22, document.body.matches('.ouvert,.ouvert2') ? (b.max.x - b.min.x + b.max.z - b.min.z) * .07 : 0); // laisse la place aux boutons
    const c = b.getCenter(new THREE.Vector3()), d = (dir || cam.position.clone().sub(ctl.target)).clone().normalize();
    // distance telle que les 8 sommets tiennent dans l'ecran
    const z = d, x = new THREE.Vector3(0, 1, 0).cross(z); if (x.lengthSq() < 1e-6) x.set(1, 0, 0); x.normalize(); const y = z.clone().cross(x), ty = Math.tan(cam.fov * Math.PI / 360) * .88, tx = ty * cam.aspect; let D0 = .8;
    for (let i = 0; i < 8; i++) { const p = new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).sub(c), e = p.dot(z); D0 = Math.max(D0, e + Math.abs(p.dot(x)) / tx, e + Math.abs(p.dot(y)) / ty); }
    vol = { p0: cam.position.clone(), p1: c.clone().addScaledVector(d, D0), c0: ctl.target.clone(), c1: c, d: lent && !calme ? 550 : 1 };
  }
  const VUE = { tout: [-.62, .3, .78], iso: [-.62, .42, .78], oued: [0, .0001, 1], remb: [0, .0001, -1], cote: [-1, .0001, 0], haut: [0, 1, .0001] };
  if (D.vues) { // libelles et coupes propres a l'ouvrage
    if (D.ini) VUE.tout = VUE.iso = innerHeight > innerWidth ? D.port || [-.42, .8, .72] : D.ini; // portrait : vue plus plongeante, qui remplit la hauteur
    document.querySelectorAll('[data-v]').forEach(b => { const n = D.vues[b.dataset.v]; b.hidden = !n; if (n) b.textContent = n; });
    for (const o of $('axe').options) if (D.coupes?.[o.value]) o.textContent = D.coupes[o.value];
  }

  // ------------------------------------------------------------ panneau
  let sel = null, seul = null, avant = null, mode = 'd', cumul = -1;
  const col = r => mode === 'd' ? r.cd : r.cr;
  const dia = [...new Set(R.filter(r => !r.nom).map(r => r.di ? 'Tube' : r.t))].sort((x, y) => x.slice(0, 2) === y.slice(0, 2) ? x.slice(2) - y.slice(2) : x < y ? 1 : -1);
  for (const d of dia) { const s = el('span'), i = el('i'); i.style.background = COUL[d]; s.append(i, d === 'Tube' ? 'Tubes d’auscultation' : d); $('leg').append(s); }
  for (const g of D.g) {
    const G = R.filter(r => r.g === g), t = el('div', 'grp'), n = el('button', 'nom', g.t), k = el('small'), s = el('button', 'seul', 'Seul'); g.k_ = k; g.s_ = s; g.R = G;
    n.title = 'Afficher ou masquer tout le groupe'; n.onclick = () => { quitte(); const v = !G.every(r => r.on); G.forEach(r => r.on = v); maj(); };
    s.setAttribute('aria-label', g.t + ' seul'); s.onclick = () => isoler(G, g); t.append(n, k, s); const liste = $(g.k === 'X' ? 'liste2' : 'liste'); liste.append(t);
    for (const r of G) {
      const d = el('div', 'rep'), l = el('button', 'ligne'), x = el('div', 'tx'), s = el('button', 'seul', 'Seul'); r.d_ = d; r.l_ = l; r.s_ = s;
      l.append(el('span', 'num', r.n), x); if (r.nom) x.append(el('b', '', r.nom), el('span', '', r.det)); else x.append(el('b', '', r.di ? `Tube ${r.t.slice(5)}, ${r.par} par pieu` : r.par ? `${r.par} ${r.t} par pieu` : `${r.nb} ${r.t}`), el('span', '', `${r.e ? 'esp. ' + fr(r.e, Math.abs(r.e * 100 % 1) > .01 ? 3 : 2) + ' · ' : ''}L = ${fr(r.l)} m`));
      l.onclick = () => { quitte(); r.on = !r.on; if (!r.on && sel === r) choisir(null); maj(); }; s.setAttribute('aria-label', `Repère ${r.n} seul`); s.onclick = () => isoler([r], r); d.append(l, s); liste.append(d);
      r.e_ = r.e; r.e = el('i', '', r.n); etq.append(r.e);
    }
  }
  function maj() {
    let kg = 0; for (const r of R) { r.m.visible = r.on; const c = col(r); r.m.material.color.set(sel === r ? '#d4142a' : c); r.m.material.emissive.set(sel === r ? '#5a0610' : '#000'); r.d_.classList.toggle('on', r.on); r.d_.classList.toggle('sel', sel === r); r.d_.style.setProperty('--c', c); r.e.style.setProperty('--c', c); r.l_.setAttribute('aria-pressed', r.on); r.s_.classList.toggle('on', seul === r); if (r.on) kg += r.kg; }
    for (const g of D.g) { g.k_.textContent = `${g.R.filter(r => r.on).length}/${g.R.length}`; g.s_.classList.toggle('on', seul === g); }
    $('total').replaceChildren(el('b', '', fr(kg, 0) + ' kg')); $('leg').hidden = mode !== 'd'; etq.hidden = !$('num').checked; dessiner();
  }
  const finCumul = () => { cumul = -1; $('cumul').classList.remove('on'); $('cumul').setAttribute('aria-pressed', false); $('prec').setAttribute('aria-label', 'Repère précédent'); $('suiv').setAttribute('aria-label', 'Repère suivant'); };
  const quitte = () => { finCumul(); seul = avant = null; $('ou').textContent = $('ou2').textContent = 'Repère par repère'; };
  function isoler(L, q) {
    if (cumul >= 0) { finCumul(); R.forEach(r => r.on = true); }
    if (seul === q) { if (avant) R.forEach((r, i) => r.on = avant[i]); quitte(); choisir(null); }
    else { const ou = $(L[0].g.k === 'X' ? 'ou2' : 'ou'); $('ou').textContent = $('ou2').textContent = 'Repère par repère'; avant ??= R.map(r => r.on); seul = q; R.forEach(r => r.on = L.includes(r)); choisir(null, 1); if (L.length === 1) { fiche(L[0]); ou.textContent = q.nom || (q.di ? 'Tube ' + q.t.slice(5) : `Repère ${q.n}` + (q.g.k === 'X' ? '' : ' · ' + q.g.t)); L[0].d_.scrollIntoView({ block: 'nearest' }); } else ou.textContent = q.t; }
    maj(); cadrer();
  }
  // ajout un a un : les cumul premiers reperes sont affiches, le dernier ajoute est en rouge ; la vue ne bouge pas
  function ajouter(n) {
    cumul = Math.max(1, Math.min(n, RC.length)); seul = avant = null; R.forEach(r => r.on = false); RC.slice(0, cumul).forEach(r => r.on = true);
    const r = RC[cumul - 1]; $('ou').textContent = `Repère ${r.n} · ${cumul}/${RC.length}`; choisir(r); maj(); r.d_.scrollIntoView({ block: 'nearest' });
  }
  $('cumul').onclick = () => {
    if (cumul >= 0) { quitte(); R.forEach(r => r.on = true); choisir(null); maj(); cadrer(); return; }
    quitte(); $('cumul').classList.add('on'); $('cumul').setAttribute('aria-pressed', true); $('prec').setAttribute('aria-label', 'Retirer le dernier repère'); $('suiv').setAttribute('aria-label', 'Ajouter le repère suivant'); ajouter(1);
    const b = new THREE.Box3(); RC.forEach(r => b.union(r.bb || r.m.geometry.boundingBox)); cadrer(null, true, null, b);
  };
  function pas(s, L = R) {
    if (cumul >= 0 && L === RC) return ajouter(cumul + s);
    const i = L.indexOf(seul), j = i < 0 ? (s > 0 ? 0 : L.length - 1) : (i + s + L.length) % L.length; isoler([L[j]], L[j]); }
  const RC = R.filter(r => r.g.k !== 'X'), X = R.filter(r => r.g.k === 'X'); $('pan2').hidden = $('menu2').hidden = !X.length; document.body.classList.toggle('deux', !!X.length);
  $('prec2').onclick = () => pas(-1, X); $('suiv2').onclick = () => pas(1, X);
  $('prec').onclick = () => pas(-1, RC); $('suiv').onclick = () => pas(1, RC);
  function fiche(r) {
    const f = $('fiche'); f.hidden = !r; if (!r) return; f.style.setProperty('--c', r.cd);
    const x = el('button', 'x', '×'); x.setAttribute('aria-label', 'Fermer'); x.onclick = () => { choisir(null); maj(); };
    const dl = el('dl'), li = (k, v) => dl.append(el('dt', '', k), el('dd', '', v));
    if (r.f) for (const [k, v] of r.f) li(k, v);
    else { li(r.di ? 'Auscultation' : 'Acier', r.t); li('Nombre', r.nb); if (r.par) li('Par pieu', r.par); if (r.e_) li('Espacement', fr(r.e_) + ' m'); li('Longueur', fr(r.l) + ' m'); if (!r.di) li('Masse', fr(r.kg, 1) + ' kg'); }
    const b = el('div', 'lig'), m = el('button', 'bt', 'Masquer'), s = el('button', 'bt', seul === r ? 'Tout revoir' : 'Voir seul'); m.onclick = () => { quitte(); r.on = false; choisir(null); maj(); }; s.onclick = () => isoler([r], r); b.append(m, s);
    f.replaceChildren(x, el('h2', '', r.nom || (r.di ? 'Tube d’auscultation' : 'Repère ' + r.n)), el('p', '', r.g.t), dl, b);
  }
  function choisir(r, garde) { sel = r; if (r || !garde) fiche(r); else $('fiche').hidden = true; }
  $('reg').onclick = () => $('reg').setAttribute('aria-expanded', $('reg').parentElement.parentElement.classList.toggle('plus'));
  $('tout').onclick = () => { quitte(); R.forEach(r => r.on = true); choisir(null); maj(); cadrer(); }; $('rien').onclick = () => { quitte(); R.forEach(r => r.on = false); choisir(null); maj(); };
  document.querySelectorAll('[data-coul]').forEach(b => b.onclick = () => { mode = b.dataset.coul; document.querySelectorAll('[data-coul]').forEach(c => { c.classList.toggle('on', c === b); c.setAttribute('aria-pressed', c === b); }); maj(); });
  document.querySelectorAll('[data-v]').forEach(b => b.onclick = () => cadrer(new THREE.Vector3(...VUE[b.dataset.v]), true, !/iso|tout/.test(b.dataset.v), null, b.dataset.v === 'tout')); $('cadrer').onclick = () => cadrer();
  $('tete').hidden = !X.length;
  $('tete').onclick = () => { const g = D.g.find(g => g.k === 'X'); if (seul !== g) isoler(X, g); const b = new THREE.Box3(); X.forEach(r => b.union(r.bb)); b.min.y = b.max.y - 3.4; b.max.x = b.min.x + 5.6; cadrer(new THREE.Vector3(-.45, .5, .85), true, false, b); };
  $('num').onchange = maj;
  $('beton').oninput = e => { const o = e.target.value / 100; mb.opacity = o; mb.depthWrite = o > .97; beton.visible = o > 0; dessiner(); };
  // coupes : A-A (plan en travers fixe, on regarde vers le mur gauche), B-B (depuis l'oued), en plan (depuis le haut)
  const coupe = () => $('axe').value;
  function couper() {
    const k = coupe(), p = $('pos').value / 1000; $('pos').disabled = !k;
    if (k) { const [e, s] = { y: ['x', 1], x: ['z', -1], z: ['y', -1] }[k], c = bt.min[e] + (bt.max[e] - bt.min[e]) * (k === 'x' ? 1 - p : p); plan.normal.set(0, 0, 0); plan.normal[e] = s; plan.constant = -s * c; }
    ren.clippingPlanes = k ? [plan] : []; dessiner();
  }
  $('axe').onchange = () => { $('pos').value = D.vues ? 500 : { x: 1000 * (1 - (-3 - bt.min.z) / (bt.max.z - bt.min.z)), y: 1000 * (5 - bt.min.x) / (bt.max.x - bt.min.x), z: 1000 * (4.3 - bt.min.y) / (bt.max.y - bt.min.y) }[coupe()] ?? 500; couper(); const k = coupe(); if (k) cadrer(new THREE.Vector3(...{ y: [-1, .0001, 0], x: [0, .0001, 1], z: [0, 1, .0001] }[k]), true, true); else cadrer(new THREE.Vector3(...VUE.iso), true, false); }; $('pos').oninput = couper;
  // choix d'une barre au clic
  const ray = new THREE.Raycaster(), xy = new THREE.Vector2(); let bas = null;
  cv.addEventListener('pointerdown', e => { vol = null; bas = [e.clientX, e.clientY]; });
  cv.addEventListener('pointerup', e => {
    if (!bas || Math.hypot(e.clientX - bas[0], e.clientY - bas[1]) > 5) return; const b = cv.getBoundingClientRect(); let r = null;
    for (const [dx, dy] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]]) { xy.set((e.clientX + dx - b.left) / b.width * 2 - 1, 1 - (e.clientY + dy - b.top) / b.height * 2); ray.setFromCamera(xy, cam); const i = ray.intersectObjects(R.filter(r => r.on).map(r => r.m), false).find(i => !coupe() || plan.distanceToPoint(i.point) >= 0); if (i) { r = i.object.userData.r; break; } }
    choisir(r); maj(); if (r) r.d_.scrollIntoView({ block: 'nearest' });
  });
  // main : deplacer au lieu de tourner (bouton, touche H, ou Espace maintenu)
  let main = false; const outil = (m, garde) => {
    if (!garde) main = m; ctl.mouseButtons.LEFT = m ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE; ctl.mouseButtons.RIGHT = m ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN; ctl.touches.ONE = m ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE; cv.classList.toggle('main', m);
    for (const [i, v] of [['main', m], ['tourner', !m]]) { $(i).classList.toggle('on', v); $(i).setAttribute('aria-pressed', v); }
  };
  $('main').onclick = () => outil(true); $('tourner').onclick = () => outil(false);
  addEventListener('keydown', e => { if (/INPUT|SELECT|BUTTON/.test(e.target.tagName) && e.code === 'Space' || /INPUT|SELECT/.test(e.target.tagName)) return; if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) outil(true, 1); } else if (e.key === 'h' || e.key === 'H') outil(!main); });
  addEventListener('keyup', e => { if (e.code === 'Space') outil(main); });
  cv.addEventListener('wheel', () => { vol = null; }, { passive: true });
  addEventListener('keydown', e => { if (/INPUT|SELECT/.test(e.target.tagName)) return; if (/^Arrow(Right|Left)$/.test(e.key)) pas(e.key === 'ArrowRight' ? 1 : -1, X.includes(seul) ? X : RC); else if (e.key === 'Escape') { if (seul) isoler([], seul); else { choisir(null); maj(); } } });
  // telephone : volet ouvert = ecran partage, la maquette se recadre dans la place qui reste
  const VOLET = [['menu', 'ouvert', $('menu').textContent], ['menu2', 'ouvert2', $('menu2').textContent]];
  for (const [m, c] of VOLET) $(m).onclick = () => {
    const o = !document.body.classList.contains(c);
    for (const [n, d, t] of VOLET) { const x = o && d === c; document.body.classList.toggle(d, x); $(n).setAttribute('aria-expanded', x); $(n).textContent = x ? 'Fermer' : t; }
    setTimeout(cadrer, 60);
  };
  ren.setSize(W(), H(), false); cam.aspect = W() / H(); cam.updateProjectionMatrix(); cam.position.set(...VUE.iso.map(x => x * 30)); ctl.target.copy(bt.getCenter(new THREE.Vector3())); maj(); cadrer(new THREE.Vector3(...VUE.tout), false, false, null, true);
  requestAnimationFrame(boucle); $('voile').hidden = true;
}
ouvrir().then(demarrer).catch(e => { console.error(e); $('etat').textContent = typeof e === 'string' ? e : 'La maquette ne peut pas s’ouvrir dans ce navigateur. Essaie avec une version récente de Chrome, Edge ou Safari.'; });
