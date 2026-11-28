/* HADÈS — tests du moteur (node tools/test-outils-hades.js) : cas analytiques, exemple du manuel HADÈS (§7.7),
 * et valeurs des listings du logiciel HADÈS 5.5 (pile P1, 4 pieux Ø1,20 m — seules les valeurs numériques sont reprises). */
const H = require('../outils/js/hades.js');
let f = 0; const ok = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) f++; };
/* écart rapporté à la précision d'impression de HADÈS (3 chiffres significatifs) */
const prt = (a, b, ref) => Math.max(0, Math.abs(a - b) - (b ? 0.5 * Math.pow(10, Math.floor(Math.log10(Math.abs(b))) - 2) : 0)) / Math.max(Math.abs(b), ref || 0, 1e-12);

/* ── cas analytiques : pieu long dans un sol élastique homogène (Hetényi) ── */
{
  const cmd = `cr geo circ 1\ncr mat spec 3e7 3e7 1.5e7 1.5e7\ncr depsol nul\ncr pieu 1 coorxy 0 0\ncr p 1 longu 40\ncr limitx 1 sartic\n` +
    `cr geosol topo o 1 60\ncr geosol decoupe 1 0.5\ncr mecsol_ltx 1 module 20000 20000\ncr mecsol_ltx 1 plim 0 1e9\n` +
    `cr efdiff 100 0 0 0 0 0\ncr efinst 0 100 0 0 0 0\nex dif 1 plans\nex ins 1 plans\nsa res\nt.res\n`;
  const P = H.parse(cmd), R = H.run(P.model, P.script).files[0].R;
  const EI = 3e7 * Math.PI / 64, l = (k) => Math.pow(k / 4 / EI, 0.25);
  ok(Math.abs(R.dif.piles[0].dep[0] / (2 * 100 * l(20000) / 20000) - 1) < 1e-4 && Math.abs(R.dif.piles[0].eff[4]) < 1e-6, 'tête articulée (SARTIC) : y0 = 2Hλ/kB, moment nul en tête');
  ok(Math.abs(R.ins.piles[0].dep[1] / (2 * 100 * l(40000) / 40000) - 1) < 1e-4, 'liaison CT = 2 × LT par défaut (CTLT) : module courte durée doublé');
  ok(Math.abs(R.dif.piles[0].dep[2]) < 1e-12 && R.cum.piles[0].dep[0] === R.dif.piles[0].dep[0] + R.ins.piles[0].dep[0], 'cumul = différé + instantané');
}
/* ── loi de réaction à deux paliers et déplacement libre du sol ── */
{
  const L = { k1: 2e4, k2: 1e4, p1: 100, p2: 300, s1: 0.005, s2: 0.025 };
  ok(H.phi(L, 0.004) === 80 && H.phi(L, 0.015) === 200 && H.phi(L, -0.1) === -300 && H.zoneOf(L, 0.004) === 1 && H.zoneOf(L, 0.01) === 2 && H.zoneOf(L, 0.03) === 3, 'loi à deux paliers : zones 1, 2, 3');
  const g = H.gFun({ type: 'REGL', courbe: 2, z1: 0, z2: 13, gamma: 0.18, ds: 0.5, gmax0: 0 });
  ok(Math.abs(g(0) - 0.045) < 1e-12 && Math.abs(g(6.5) - 0.09) < 1e-12 && g(13) === 0 && g(14) === 0, 'déplacement réglementaire du sol (courbe 2) : G(0) = 0,5, G(½) = 1, G(1) = 0');
  ok(Math.abs(H.kfPressio(1500, 0.5, 1.1) - 7781) < 1, 'module de réaction pressiométrique kf (fascicule 62-V, annexe C5) : 7 781 kN/m³ (manuel, B = 1,10 m)');
}
/* ── exemple du manuel HADÈS (§7.7) : profilé HP incliné, articulation, plastification, déplacement du sol ── */
{
  const EX1 = `cr geo circ 1.1\ncr geo ph '220x57'\ncr mat beton 24 o\ncr mat acier\ncr depsol nul\ncr depsol regl 2 0 13 .18 .5 0\ncr geosol topo o 3 6 8 4\ncr geosol decoupe 1 1\ncr p 1 typgeo 2\ncr p 1 typmat 2\n` +
    `cr pieu 1 coorxy 4 0\ncr pieu 2 coorxy -4 3\ncr p 3 coorxy -4 -3\ncr pieu 1 longu 15\ncr p 2 l 17\ncr p 3 l 18\ncr p 1 phi 20\ncr limitx 1 encas\ncr limity 1 encas\ncr limitx 2 artic\ncr pieu 1 typgzx 2\ncr pieu 2 typgzx 2\ncr p 3 typgzx 2\n` +
    `cr mecsol_regl 1 coef 1500 .5 400 30\ncr mecsol_regl 2 coef 3200 .5 700 50\ncr mecsol_regl 3 coef 10000 .5 1500 100\ncr efinst 1000 3000 1000 0 0 0\ncr efdiff 500 0 0 0 0 0\nex dif 1 plans\nsa res\nex1.res\n`;
  const P = H.parse(EX1); P.model.opts.torsion51 = true; /* le manuel a été tiré avec la version 5.1 (torsion GJ) */
  const D = H.run(P.model, P.script).files[0].R.dif;
  const ref = { Q: [0.0773, 0.0000263, -0.0128, 0, 0.00315, 0], eff: [[169, 0, 251, 0, 109], [131, 0, -89.1, 0, 671], [125, 0, -88.6, 0, 642]] };
  let e = Math.max(...[0, 2, 4].map((k) => prt(D.Q[k], ref.Q[k])));
  D.piles.forEach((p, i) => [0, 2, 4].forEach((k) => { e = Math.max(e, prt(p.eff[k], ref.eff[i][k])); }));
  ok(e < 0.03, `manuel §7.7, part différée : déplacement de la semelle et efforts en tête des 3 pieux à ${(100 * e).toFixed(1)} % (version 5.1)`);
  ok(D.piles[0].planes.X[0].zOut === 3 && D.piles[1].planes.X[17].M === 0 || Math.abs(D.piles[1].planes.X[17].M) < 1e-6, 'pieu HP en zone 3 en tête ; moment nul au pied articulé du pieu 2');
  ok(D.piles[0].planes.X.map((r) => r.s.toFixed(2)).join(' ') === '0.00 1.06 2.13 3.19 4.26 5.32 6.39 7.45 8.51 9.58 10.64 11.71 12.77 13.83 14.90 15.00', 'points de calcul du pieu incliné (sous-couches équidistantes sur l’axe)');
}
/* ── listings du logiciel HADÈS 5.5 : pile P1, 4 pieux Ø1,20 m de 15 m, deux couches (0,64 m et 20 m) ── */
{
  const base = (lt1, ct1, lt2, ct2) => `CR GEO CIRC 1.2\nCR MAT BETON 20.84 O\nCR DEPSOL NUL\n` + [[2.5, -2.5], [2.5, 2.5], [-2.5, -2.5], [-2.5, 2.5]].map(([x, y], i) => `CR PIEU ${i + 1} COORXY ${x} ${y}\nCR PIEU ${i + 1} LONGU 15\n`).join('') +
    `CR GEOSOL TOPO O 2 0.64 20\nCR GEOSOL DECOUPE 1 1\n` + [[1, lt1, ct1, 850], [2, lt2, ct2, 2000]].map(([c, l, k, p]) => ['X', 'Y'].map((d) => `CR MECSOL_LT${d} ${c} MODULE ${l} ${l}\nCR MECSOL_LT${d} ${c} PLIM 0 ${p}\nCR MECSOL_CT${d} ${c} MODULE ${k} ${k}\nCR MECSOL_CT${d} ${c} PLIM 0 ${p}\n`).join('')).join('');
  const ser = base(50145, 100290, 122863, 245726) + `CR EFDIFF 190 117 26801.27584 809 -2275 0\nCR EFINST 260 531 3978.253384 5978 -4804 0\nex dif 1 plans\nex ins 1 plans\nsa res\nelu_max.res\n`;
  const sis = base(50145, 76050, 122863, 594880) + `CR EFDIFF 140.4314715 86.8032697 19852.79841 600 -1685 0\nCR EFINST 1618 485 640.5047588 4583 -15277 0\nex dif 1 plans\nex ins 1 plans\nsa res\nSL_max.res\n`;
  const REF = {
    'elu_max.res': { Q: [0.000548, 0.000528, 0.00916, 0.000156, -0.000206, 0], eff: [[113, 162, 7690, -92, 16.1], [113, 162, 9120, -92, 16.1], [113, 162, 6270, -92, 16.1], [113, 162, 7700, -92, 16.1]],
      M: [16.1, -47.2, -80.4, -97, -101, -97.5, -88.3, -76.1, -62.9, -49.8, -37.8, -27.2, -18.4, -11.3, -5.76, -1.73, 1.06, 2.83, 3.8, 4.16, 4.1, 3.76, 3.24, 2.64, 2.03, 1.45, 0.934, 0.517, 0.214, 0.0386, 0] },
    'SL_max.res': { Q: [0.000914, 0.000306, 0.00654, 0.000118, -0.000369, 0], eff: [[440, 143, 6350, -64.6, 182], [440, 143, 7440, -64.6, 182], [440, 143, 2810, -64.6, 182], [440, 143, 3900, -64.6, 182]],
      M: [182, -85.2, -234, -303, -316, -293, -252, -202, -153, -108, -70.7, -41.1, -19.2, -3.99, 5.64, 11, 13.2, 13.3, 12.1, 10.2, 8.09, 6.05, 4.26, 2.8, 1.69, 0.909, 0.41, 0.136, 0.0207, -0.00225, 0] },
  };
  for (const cmd of [ser, sis]) {
    const P = H.parse(cmd), F = H.run(P.model, P.script).files[0], r = REF[F.name], C = F.R.cum;
    let e = 0, n = 0;
    r.Q.forEach((v, k) => { e = Math.max(e, prt(C.Q[k], v, Math.max(...r.Q.slice(k < 3 ? 0 : 3, k < 3 ? 3 : 6).map(Math.abs)) * 0.02)); n++; });
    C.piles.forEach((p, i) => r.eff[i].forEach((v, k) => { e = Math.max(e, prt(p.eff[k], v)); n++; }));
    const mx = Math.max(...r.M.map(Math.abs));
    C.piles[0].planes.X.forEach((q, k) => { e = Math.max(e, prt(q.M, r.M[k], 0.02 * mx)); n++; });
    ok(C.piles[0].planes.X.length === 31 && e < 0.01, `listing HADÈS ${F.name} (cumul) : ${n} valeurs à moins de 1 % (écart max ${(100 * e).toFixed(2)} %) ; pas réduit à 0,50 m (couche de 0,64 m)`);
  }
}
/* ── lecture / écriture des fichiers de commandes ── */
{
  const P = H.parse(`%commentaire\nCR GEO CIRC % diamètre\n1.2\nCR MAT BETON\n25\nO\nCR DEPSOL NUL\nCR PIEU 0 LONGU\n12\nCR PIEU 1 COORXY\n1 0\nCR PIEU 2 COORXY\n-1 0\nCR P 0 L 14\n` +
    `CR GEOSOL TOPO\nO\n1\n30\nCR GEOSOL DECOUPE\n1\n1\nCR MECSOL_LTX 1 MODULE\n1e4\n1e4\nCR MECSOL_LTX 1 PLIM\n0\n500\nCR EFDIFF\n100\n0\n2000\n0\n0\n0\nCR EFINST\n50 0 0 0 0 0\nex dif 1 plans\nex ins 1 plans\nsa res\ncas1.res\n\nq\nn\nn\n`);
  const C = H.combosFromScript(P.model, P.script), M2 = JSON.parse(JSON.stringify(P.model)), cmd = H.toCommands(M2, H.applyCombos(M2, C));
  const Q = H.parse(cmd), a = H.run(P.model, P.script).files[0].R.cum, b = H.run(Q.model, Q.script).files[0].R.cum;
  ok(P.model.piles.every((p) => p.L === 14) && P.model.sol.direct[0].CTY.k1 === 2e4 && C.length === 1 && C[0].nom === 'cas1', 'lecture : abréviations, pieu 0 = tous, liaisons XY et CTLT, script « ex / sa res »');
  ok(a.piles.every((p, i) => p.eff.every((v, k) => Math.abs(v - b.piles[i].eff[k]) < 1e-9)) && !Q.warn.length, 'écriture du fichier de commandes puis relecture : résultats identiques');
  const T = H.resText(H.run(P.model, P.script).files[0].R, { file: 'cas1.res' }), B = H.parseRes(T);
  ok(B.length === 3 && B[2].kind === 'CUM' && Math.abs(B[2].piles[1].eff[2] - +a.piles[0].eff[2].toPrecision(3)) < 1e-6, 'listing .res au format HADÈS relu par le lecteur de listings');
}
console.log(f ? `\n${f} échec(s)` : '\nTous les tests HADÈS passent.');
process.exit(f ? 1 : 0);
