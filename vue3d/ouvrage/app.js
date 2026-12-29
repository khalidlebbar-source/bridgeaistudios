// Visionneuse 3D d'un ouvrage (volumes). Lien : /vue3d/ouvrage/#<id>.<cle> — donnees chiffrees (AES-GCM), la cle ne quitte pas le navigateur.
import * as THREE from 'three';
import { OrbitControls } from '/vendor/three/OrbitControls.js';
const $ = i => document.getElementById(i);
addEventListener('hashchange', () => location.reload());

async function ouvrir() {
  const m = /^#([a-z0-9]{8,})\.([A-Za-z0-9]{16,})$/.exec(location.hash);
  if (!m) throw 'Ce lien est incomplet. Demandez le lien entier à la personne qui vous l’a transmis.';
  const r = await fetch(`d/${m[1]}.bin`, { cache: 'no-cache' });
  if (!r.ok) throw 'Cette maquette n’est plus disponible.';
  const b = await r.arrayBuffer();
  const k = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', new TextEncoder().encode(m[2])), 'AES-GCM', false, ['decrypt']);
  let c;
  try { c = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, k, b.slice(12)); } catch { throw 'La clé du lien n’est pas la bonne. Vérifiez que le lien a été copié en entier.'; }
  return new Response(new Blob([c]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
}

// faces planes -> triangles ; modele (x, y, z haut) -> three (x, z, -y)
function geometrie(faces) {
  const P = [];
  for (const f of faces) {
    const v = []; for (let i = 0; i < f.length; i += 3) v.push(new THREE.Vector3(f[i], f[i + 2], -f[i + 1]));
    const n = new THREE.Vector3();
    for (let i = 0; i < v.length; i++) { const a = v[i], b = v[(i + 1) % v.length]; n.x += (a.y - b.y) * (a.z + b.z); n.y += (a.z - b.z) * (a.x + b.x); n.z += (a.x - b.x) * (a.y + b.y); }
    const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    const q = v.map(p => ax >= ay && ax >= az ? new THREE.Vector2(p.y, p.z) : ay >= az ? new THREE.Vector2(p.z, p.x) : new THREE.Vector2(p.x, p.y));
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(q, [])) {
      const t = new THREE.Vector3().subVectors(v[j], v[i]).cross(new THREE.Vector3().subVectors(v[k], v[i])).dot(n) >= 0 ? [i, j, k] : [i, k, j];
      for (const h of t) P.push(v[h].x, v[h].y, v[h].z);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g;
}

function demarrer(D) {
  document.title = D.titre + ' — Maquette 3D'; $('titre').textContent = D.titre; $('sous').textContent = D.sous;
  const cv = $('vue'); let ren;
  try { ren = new THREE.WebGLRenderer({ canvas: cv, antialias: true, logarithmicDepthBuffer: true }); } catch { throw 'L’affichage 3D est désactivé dans ce navigateur. Ouvrez le lien sur un autre appareil.'; }
  ren.setPixelRatio(Math.min(devicePixelRatio, 2)); ren.setClearColor('#eceff3');
  const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(35, 1, .2, 2000), ctl = new OrbitControls(cam, cv);
  ctl.enableDamping = true; ctl.dampingFactor = .12; ctl.minDistance = 2; ctl.maxDistance = 500;
  sc.add(new THREE.HemisphereLight('#ffffff', '#9aa2ae', 2.0));
  const s1 = new THREE.DirectionalLight('#fff', 1.7); s1.position.set(60, 120, -80); sc.add(s1);
  // un doigt ou clic gauche : tourner ou deplacer (pan)
  const geste = p => { ctl.mouseButtons.LEFT = p ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE; ctl.mouseButtons.RIGHT = p ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN; ctl.touches.ONE = p ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE; ctl.touches.TWO = p ? THREE.TOUCH.DOLLY_ROTATE : THREE.TOUCH.DOLLY_PAN; $('deplacer').setAttribute('aria-pressed', p); $('tourner').setAttribute('aria-pressed', !p); cv.style.cursor = p ? 'move' : 'grab'; };
  $('tourner').onclick = () => geste(false); $('deplacer').onclick = () => geste(true); geste(false);
  const G = {}, trait = new THREE.LineBasicMaterial({ color: '#23272e' }), joint = new THREE.LineBasicMaterial({ color: '#a39b8a' }), gc = new THREE.LineBasicMaterial({ color: '#134a8c' });
  for (const [k, f] of Object.entries(D.faces)) {
    const g = geometrie(f), o = new THREE.Group(), tr = k === 'r2';
    if (k[0] === 'l' || k[0] === 'h') { // marquages au sol et hachures de talus : teinte unie, sans aretes
      o.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: D.coul[k], side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))); G[k] = o; sc.add(o); continue;
    }
    o.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: D.coul[k], side: THREE.DoubleSide, transparent: tr, opacity: tr ? .55 : 1, depthWrite: !tr, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })));
    if (k[0] !== 't' || k === 'te' || k === 'to') o.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 12), /^p[vw]$/.test(k) ? joint : k === 'gc' ? gc : trait)); G[k] = o; sc.add(o);
  }
  // D.liens : autres maquettes du meme ouvrage, ouvertes sous le meme angle de vue
  if (D.liens) {
    const n = document.createElement('nav'); n.id = 'solutions'; n.setAttribute('aria-label', 'Solutions'); $('liste').before(n);
    for (const l of D.liens) { const b = document.createElement('button'); b.textContent = l.nom; b.setAttribute('aria-pressed', !!l.ici); b.onclick = () => { if (l.ici) return; try { sessionStorage.setItem('angle', JSON.stringify([cam.position.toArray(), ctl.target.toArray()])); } catch {} location.hash = l.ref; }; n.append(b); }
  }
  let vif = true; const dessine = () => { vif = true; };
  // structures
  const B = {}; const vu = {};
  const maj = () => { for (const p of D.parts) for (const g of p.g) G[g].visible = vu[p.id] && (!D.dep || !D.dep[g] || vu[D.dep[g]]); for (const p of D.parts) { B[p.id].setAttribute('aria-pressed', vu[p.id]); } if (G.r2) { const m = G.r2.children[0].material, o = !!vu.tf; m.transparent = !o; m.opacity = o ? 1 : .55; m.depthWrite = o; m.needsUpdate = true; } dessine(); };
  let rt = false;
  for (const p of D.parts) {
    if (p.route && !rt) { rt = true; const h = document.createElement('p'); h.className = 'grp'; h.textContent = 'Routes'; $('liste').append(h); }
    vu[p.id] = !p.off; const b = document.createElement('button'); b.className = 'part'; const i = document.createElement('i'); i.style.background = D.coul[p.g.includes(p.id) ? p.id : p.g[0]];
    b.append(i, p.nom); b.onclick = () => { vu[p.id] = !vu[p.id]; maj(); }; B[p.id] = b; $('liste').append(b);
  }
  // vues : [oeil, cible] en coordonnees du modele
  const O = D.org, M = (x, y, z) => new THREE.Vector3(x + O[0], z, -(y + O[1]));
  const V = D.vues ? Object.fromEntries(Object.entries(D.vues).map(([n, [e, c]]) => [n, [M(...e), M(...c)]])) : {
    'Ensemble': [M(82, 78, 66), M(20, -18, 1)], 'Dalot': [M(52, 44, 30), M(-2, 6, 3)], 'Tête ouest': [M(-68, 28, 20), M(-14, 5, 3)],
    'Culée C0': [M(24, -52, 30), M(2, -4, 3)], 'Autoroute': [M(...D.vauto[0]), M(...D.vauto[1])], 'Dans le dalot': [M(38, 5, 3.4), M(-40, 5, 3.2)], 'Dessus': [M(17, -13, 150), M(17, -12.9, 0)]
  };
  let vol = null, caches = []; // D.masque : structures masquees par une vue, rendues a la vue suivante
  const masque = n => { if (!D.masque) return; for (const i of caches) vu[i] = true; caches = (D.masque[n] || []).filter(i => vu[i]); for (const i of caches) vu[i] = false; maj(); };
  const aller = n => {
    masque(n);
    const [e, c] = V[n]; const et = cam.aspect < 1 && !n.startsWith('Dans le') ? 1 + (1 / cam.aspect - 1) * 1.15 : 1;
    vol = { t: 0, e0: cam.position.clone(), c0: ctl.target.clone(), e: c.clone().add(e.clone().sub(c).multiplyScalar(et)), c: c.clone() }; dessine();
  };
  for (const n of Object.keys(V)) { const b = document.createElement('button'); b.textContent = n; b.onclick = () => aller(n); $('vues').append(b); }
  ctl.addEventListener('change', dessine); ctl.addEventListener('start', () => { vol = null; $('aide').style.display = 'none'; });
  if (matchMedia('(hover:hover)').matches) $('aide').textContent = 'Glisser : tourner ou déplacer. Molette : zoomer.';
  const taille = () => { const w = cv.parentElement.clientWidth, h = cv.parentElement.clientHeight; ren.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); dessine(); };
  new ResizeObserver(taille).observe(cv.parentElement); taille(); maj();
  aller(Object.keys(V)[0]); cam.position.copy(vol.e); ctl.target.copy(vol.c); vol = null;
  if (D.liens) try { const a = JSON.parse(sessionStorage.getItem('angle')); sessionStorage.removeItem('angle'); if (a) { cam.position.fromArray(a[0]); ctl.target.fromArray(a[1]); } } catch {}
  ctl.update();
  const boucle = () => {
    requestAnimationFrame(boucle);
    if (vol) { vol.t = Math.min(1, vol.t + .035); const s = vol.t * vol.t * (3 - 2 * vol.t); cam.position.lerpVectors(vol.e0, vol.e, s); ctl.target.lerpVectors(vol.c0, vol.c, s); vif = true; if (vol.t === 1) vol = null; }
    ctl.update(); if (vif) { vif = false; ren.render(sc, cam); }
  };
  boucle(); $('voile').hidden = true;
}
ouvrir().then(demarrer).catch(e => { $('etat').textContent = typeof e === 'string' ? e : 'La maquette n’a pas pu s’ouvrir. Rechargez la page.'; if (typeof e !== 'string') console.error(e); });
