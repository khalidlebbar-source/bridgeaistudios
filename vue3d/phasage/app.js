// Chantier explique etape par etape. Lien : /vue3d/phasage/#<id>.<cle> — donnees chiffrees (AES-GCM), la cle ne quitte pas le navigateur.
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
  document.title = D.titre; $('titre').textContent = D.titre; $('sous').textContent = D.sous;
  const cv = $('vue'), calme = matchMedia('(prefers-reduced-motion:reduce)').matches; let ren;
  try { ren = new THREE.WebGLRenderer({ canvas: cv, antialias: true, logarithmicDepthBuffer: true }); } catch { throw 'L’affichage 3D est désactivé dans ce navigateur. Ouvrez le lien sur un autre appareil.'; }
  ren.setPixelRatio(Math.min(devicePixelRatio, 2)); ren.setClearColor('#e6ebf1');
  const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(35, 1, .5, 2000), ctl = new OrbitControls(cam, cv);
  ctl.enableDamping = true; ctl.dampingFactor = .12; ctl.minDistance = 8; ctl.maxDistance = 420; ctl.maxPolarAngle = 1.52;
  sc.add(new THREE.HemisphereLight('#ffffff', '#9aa2ae', 2.0)); const s1 = new THREE.DirectionalLight('#fff', 1.7); s1.position.set(60, 120, 50); sc.add(s1);
  // un doigt ou clic gauche : tourner ou deplacer (pan)
  const geste = p => { ctl.mouseButtons.LEFT = p ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE; ctl.mouseButtons.RIGHT = p ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN; ctl.touches.ONE = p ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE; ctl.touches.TWO = p ? THREE.TOUCH.DOLLY_ROTATE : THREE.TOUCH.DOLLY_PAN; $('deplacer').setAttribute('aria-pressed', p); $('tourner').setAttribute('aria-pressed', !p); cv.style.cursor = p ? 'move' : 'grab'; };
  $('tourner').onclick = () => geste(false); $('deplacer').onclick = () => geste(true); geste(false);
  const G = {}, trait = new THREE.LineBasicMaterial({ color: '#23272e' }), joint = new THREE.LineBasicMaterial({ color: '#a39b8a' }), gc = new THREE.LineBasicMaterial({ color: '#134a8c' });
  for (const [k, f] of Object.entries(D.faces)) {
    const g = geometrie(f), o = new THREE.Group(), sol = D.lisse.includes(k), pe = D.peint.includes(k);
    o.add(new THREE.Mesh(g, pe ? new THREE.MeshBasicMaterial({ color: D.coul[k], side: 2, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }) : new THREE.MeshLambertMaterial({ color: D.coul[k], side: 2, polygonOffset: true, polygonOffsetFactor: sol ? 2 : 1, polygonOffsetUnits: 1 })));
    if (!sol && !pe) o.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 20), (D.joint || []).includes(k) || /^[vw](f|[oe][02])$/.test(k) ? joint : /^g[cxd]$/.test(k) ? gc : trait)); o.visible = false; G[k] = o; sc.add(o);
  }
  const P = p => new THREE.Vector3(p[0], p[2], -p[1]);
  // circulation : camions et voitures qui suivent les voies
  const boite = (l, h, b, x, y, c) => { const m = new THREE.Mesh(new THREE.BoxGeometry(l, h, b), new THREE.MeshLambertMaterial({ color: c })); m.position.set(x, y, 0); return m; };
  const camion = () => { const o = new THREE.Group(); o.add(boite(2.2, 2.6, 2.4, -1.1, 2, '#3c5f96'), boite(13.6, 2.9, 2.5, -9.6, 2.55, '#f4f6fa'), boite(14, .8, 2.2, -8.6, .7, '#2d2f34')); return o; };
  const auto = c => { const o = new THREE.Group(); o.add(boite(4.3, .8, 1.8, -2.1, .75, c), boite(2.3, .6, 1.6, -2.3, 1.4, '#2d3440')); return o; };
  const TE = ['#b8423a', '#e9ecf0', '#3f6f8f', '#8b9099', '#f0c9a8'];
  const flotte = (chemins, vit) => {
    const o = new THREE.Group(), V = [];
    chemins.forEach((c, i) => {
      const p = c.map(P), s = [0]; for (let j = 1; j < p.length; j++) s.push(s[j - 1] + p[j].distanceTo(p[j - 1])); const L = s.at(-1), n = Math.max(3, Math.round(L / 30));
      for (let j = 0; j < n; j++) { const m = (j + i) % 5 < 2 ? camion() : auto(TE[(j * 2 + i) % TE.length]); o.add(m); V.push({ m, p, s, L, d: L * j / n + (i * 9) % 20, v: vit }); }
    });
    o.visible = false; sc.add(o); return { o, V };
  };
  const A = new THREE.Vector3(), B = new THREE.Vector3();
  const sur = (q, d, r) => { d = Math.max(0, Math.min(q.L, d)); let j = 1; while (j < q.s.length - 1 && q.s[j] < d) j++; return r.lerpVectors(q.p[j - 1], q.p[j], (d - q.s[j - 1]) / (q.s[j] - q.s[j - 1])); };
  const roule = (F, dt) => { for (const q of F.V) { q.d = (q.d + q.v * dt) % q.L; const lo = q.m.children.length > 2 ? 14 : 4; sur(q, q.d, A); sur(q, q.d - lo, B); q.m.visible = q.d > lo + 1; q.m.position.copy(A); q.m.rotation.set(0, Math.atan2(-(A.z - B.z), A.x - B.x), 0); q.m.rotation.z = 0; } };
  $('pav').hidden = !D.faces.vf;
  let remblai = true, paves = null; const terre = g => /^h|^g2$|^t0r$|^z.*[rx]$/.test(g) || (D.terre || []).includes(g), pave = g => /^[vwldk](f|[oe][02])$/.test(g), voir = g => D.etapes[k].g.includes(g) && (remblai || !terre(g)) && (pavage() || !pave(g)), pavage = () => paves ?? k === D.etapes.length - 1, dire = () => { const o = pavage(); $('pav').setAttribute('aria-pressed', o); $('pav').textContent = o ? 'Masquer les pavés' : 'Afficher les pavés'; };
  $('rem').onclick = () => { remblai = !remblai; $('rem').setAttribute('aria-pressed', remblai); $('rem').textContent = remblai ? 'Masquer le remblai' : 'Afficher le remblai'; for (const g in G) G[g].visible = voir(g); };
  $('pav').onclick = () => { paves = !pavage(); dire(); for (const g in G) G[g].visible = voir(g); };
  const FL = D.chemins.map((c, i) => flotte(c, i === 1 || i === 2 ? 9 : 14)), FA = flotte(D.auto, 22); FA.o.visible = true;
  // etapes
  const N = D.etapes.length, pts = D.etapes.map((e, i) => { const b = document.createElement('button'); b.setAttribute('aria-label', `Étape ${i + 1} : ${e.t}`); b.onclick = () => { stop(); va(i); }; $('points').append(b); return b; });
  let k = -1, vol = null, chute = null, minuteur = 0, noms = [];
  const oeil = n => { const [e, c] = D.vues[n].map(P), r = cam.aspect < 1 ? 1 + (1 / cam.aspect - 1) * .75 : cam.aspect < 1.5 ? 1.12 : 1; return [c.clone().add(e.sub(c).multiplyScalar(r)), c]; };
  const va = (i, direct) => {
    if (i < 0 || i >= N) return; const avant = i === k + 1 && k >= 0; k = i; const e = D.etapes[i]; if (k === N - 1 && paves === false) paves = null; dire();
    for (const g in G) { G[g].visible = voir(g); G[g].position.y = 0; }
    FL.forEach((f, j) => { f.o.visible = j === e.c; });
    chute = avant && !calme && !direct ? { t: 0, g: e.n.filter(g => G[g] && !(pave(g) && paves)) } : null; if (chute) for (const g of chute.g) G[g].visible = false;
    $('num').textContent = `Étape ${i + 1} sur ${N}`; $('nom').textContent = e.t; $('txt').textContent = e.d; $('prec').disabled = i === 0; $('suiv').disabled = i === N - 1;
    pts.forEach((b, j) => { b.className = j === i ? 'on' : j < i ? 'fait' : ''; if (j === i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); });
    $('noms').replaceChildren(); noms = e.l.map(([t, ...p]) => { const s = document.createElement('span'); s.textContent = t; $('noms').append(s); return { s, p: P(p) }; });
    const [o, c] = oeil(e.v); if (direct || calme) { cam.position.copy(o); ctl.target.copy(c); vol = null; } else vol = { t: 0, e0: cam.position.clone(), c0: ctl.target.clone(), e: o, c };
  };
  const stop = () => { clearInterval(minuteur); minuteur = 0; $('lire').textContent = 'Lecture'; $('lire').setAttribute('aria-pressed', false); };
  $('lire').onclick = () => { if (minuteur) return stop(); $('lire').textContent = 'Pause'; $('lire').setAttribute('aria-pressed', true); va(k === N - 1 ? 0 : k + 1); minuteur = setInterval(() => { if (k === N - 1) stop(); else va(k + 1); }, 9000); };
  $('prec').onclick = () => { stop(); va(k - 1); }; $('suiv').onclick = () => { stop(); va(k + 1); };
  addEventListener('keydown', e => { if (e.key === 'ArrowRight') { stop(); va(k + 1); } if (e.key === 'ArrowLeft') { stop(); va(k - 1); } });
  ctl.addEventListener('start', () => { vol = null; $('aide').style.display = 'none'; });
  const taille = () => { const w = cv.parentElement.clientWidth, h = cv.parentElement.clientHeight; ren.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  new ResizeObserver(taille).observe(cv.parentElement); taille(); va(0, true);
  let t0 = performance.now(); const v = new THREE.Vector3();
  const boucle = t => {
    requestAnimationFrame(boucle); const dt = Math.min(.1, (t - t0) / 1000) || 0; t0 = t; const m = calme ? 0 : dt;
    roule(FL[D.etapes[k].c], m); roule(FA, m);
    if (vol) { vol.t = Math.min(1, vol.t + dt / 1.4); const s = vol.t * vol.t * (3 - 2 * vol.t); cam.position.lerpVectors(vol.e0, vol.e, s); ctl.target.lerpVectors(vol.c0, vol.c, s); if (vol.t === 1) vol = null; }
    if (chute) { chute.t += dt; const n = chute.g.length; chute.g.forEach((g, i) => { const q = Math.max(0, Math.min(1, (chute.t - .9 - i * .25) / .7)); G[g].visible = q > 0; G[g].position.y = 14 * (1 - q) ** 3; }); if (chute.t > 1.7 + n * .25) chute = null; }
    ctl.update(); ren.render(sc, cam);
    const w = cv.clientWidth, h = cv.clientHeight, pose = [];
    for (const { s, p } of noms) { v.copy(p).project(cam); const x = (v.x + 1) / 2 * w, b = s.offsetWidth, a = s.offsetHeight; let y = (1 - v.y) / 2 * h - a - 24; const x0 = Math.max(6, Math.min(w - b - 6, x - b / 2)); for (const q of pose) if (x0 < q[0] + q[2] && x0 + b > q[0] && Math.abs(y - q[1]) < a + 6) y = q[1] - a - 8; pose.push([x0, y, b]); s.style.transform = `translate(${x0}px,${y}px)`; s.style.visibility = v.z < 1 && y > -a ? '' : 'hidden'; }
  };
  requestAnimationFrame(boucle); $('voile').hidden = true;
}
ouvrir().then(demarrer).catch(e => { $('etat').textContent = typeof e === 'string' ? e : 'La maquette n’a pas pu s’ouvrir. Rechargez la page.'; if (typeof e !== 'string') console.error(e); });
