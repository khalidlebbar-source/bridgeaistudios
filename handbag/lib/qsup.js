/* ════════════════════════════════════════════════════════════════════
   HandBag — Superstructures (présentation des classeurs KLE « SUPER-VIPP »)
   Onglet « Global » : détail des superstructures, q_sup probable / min / max
   Onglet « VIPP »   : bordereau VIPP — charges concentrées de rive (PBA, DBA),
                       charges réparties par poutre, récapitulatifs
   ════════════════════════════════════════════════════════════════════ */
(function (root) {
"use strict";
const HB = root.HANDBAG, { fmt } = HB.DSL;
const { min, max, abs } = Math;
const nb = t => { const s = String(t ?? "").trim().replace(",", "."); if (s === "") return null; const v = Number(s); return isNaN(v) ? null : v; };
const f3 = v => v === null || v === undefined || v === "" ? "" : typeof v === "number" ? fmt(v, 3) : v;
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const E = (n, P, S, a, b, g, km, kM, extra = {}) => Object.assign({ n, P, S, a, b, g, km, kM }, extra);

const TYPES = { vipp: "VIPP", ppba: "PPBA", psid: "PSIDA / PSIDP" };
const RET = { bn4: ["BN4 + BLE", "0.165"], bn4a: ["BN4 + auvent", "0.165"], bn1: ["BN1 / BN2", "0.080"], gc: ["Garde-corps", "0.050"], gba: ["GBA (béton)", ""], none: ["Aucun", "0"] };
const SIDE = (o = {}) => Object.assign({ ret: "bn4", retP: "0.165", cor: "pre", corS: "0.22", corL: "0.24", corH: "0.80", morE: "0.02", ccH: "0.30", ccL: "0.41", tr: "1", bmE: "0.26", bmL: "1.21", bdH: "0.21", bdL: "0.14", mbE: "0.02" }, o);
const DEF = (type = "vipp") => {
  const base = { type, tab: "c", ouvrage: "", cr: {}, kk: {}, xg: [], xd: [], xc: [], xs: [],
    surf: { chE: "0.005", chG: "2.3", reMin: "0.06", reMax: "0.09", reG: "2.3" }, sep: "none", sepS: "0.18", sepL: "0.50", sepH: "0.80" };
  if (type === "ppba") return Object.assign(base, { deck: { B: "10.3", n: "1", e: "1", hh: "0.25", hp: "0.60" },
    g: SIDE({ ret: "bn4", ccH: "0.33", ccL: "0.26", bmE: "0", bmL: "0", bdH: "0.22", bdL: "0.15", mbE: "0.08" }), d: SIDE({ ccH: "0.31", ccL: "0.41", bmE: "0.29", bmL: "1.35", bdH: "0.22", bdL: "0.15", mbE: "0.05" }), sep: "pred", sepS: "0.129" });
  if (type === "psid") return Object.assign(base, { deck: { B: "11.8", n: "1", e: "1", hh: "0.80", hp: "0" },
    g: SIDE({ ret: "bn4a", ccH: "0.41", ccL: "0.31", bmE: "0.27", bmL: "1.35", bdH: "0.15", bdL: "0.22", mbE: "0.02" }), d: SIDE({ ret: "none", retP: "0", cor: "none", ccH: "0.24", ccL: "0.14", bmE: "0", bmL: "0", bdH: "0.22", bdL: "0.15", mbE: "0.02" }), sep: "mvl", sepS: "0.18" });
  return Object.assign(base, { deck: { B: "10.5", n: "4", e: "3", hh: "0.25", hp: "1.80" },
    g: SIDE(), d: SIDE({ ret: "none", retP: "0", cor: "none", ccH: "0.28", ccL: "0.29", bmE: "0", bmL: "0", bdH: "0.28", bdL: "0.21", mbE: "0.01" }) });
};
const SEP = { none: "Aucun", dba: "Séparateur DBA", gba: "Séparateur GBA", mvl: "Séparateur MVL", pred: "Débord inf. prédalle (3 cm)" };
/* coupe type → lignes du tableau (même forme que les classeurs) */
function expand(st) {
  const v = t => nb(t) ?? 0, D = st.deck, B = v(D.B), n = max(1, Math.round(v(D.n))), e = v(D.e);
  const side = (S, sd) => { const rows = [], key = k => sd + "_" + k, wc = S.cor === "none" ? 0 : v(S.corL), wcc = v(S.ccL), wbm = S.tr === "1" ? v(S.bmL) : 0, wbd = S.tr === "1" ? v(S.bdL) : 0;
    const R = (k, n, P, Sx, a, b, g, c, y) => { const kk = st.kk[key(k)] || {}; rows.push(Object.assign(E(n, P, Sx, a, b, g, kk.km ?? "0.95", kk.kM ?? "1.05", { c: st.cr[key(k)] ?? c, k: String(+y.toFixed(4)) }), { gen: key(k) })); };
    if (S.ret !== "none") R("ret", RET[S.ret][0], S.ret === "gba" ? "" : S.retP, S.ret === "gba" ? S.retP : "", "", "", S.ret === "gba" ? "2.5" : "", true, 0);
    if (S.cor !== "none") { R("cor", S.cor === "pre" ? "Corniche préfabriquée" : "Corniche coulée en place", "", S.corS, "", "", "2.5", true, 0); if (v(S.morE) > 0) R("mor", "Mortier de pose", "", "", S.morE, S.corL, "2.4", true, wc / 2); }
    if (wcc > 0) R("cc", S.cor === "none" ? "Contre corniche (longrine)" : "Contre corniche", "", "", S.ccH, S.ccL, "2.5", true, wc + wcc / 2);
    if (S.tr === "1") { if (wbd > 0) { R("bd", "Bordure de trottoir", "", "", S.bdH, S.bdL, "2.4", false, wc + wcc + wbm + wbd / 2); if (v(S.mbE) > 0) R("mb", "Mortier de pose", "", "", S.mbE, S.bdL, "2.4", false, wc + wcc + wbm + wbd / 2); }
      if (wbm > 0 && v(S.bmE) > 0) R("bm", "Béton maigre", "", "", S.bmE, S.bmL, "2.4", false, wc + wcc + wbm / 2); }
    return { rows, lc: wc + wcc + wbm + wbd, wc, wcc, wbm, wbd };
  };
  const G = side(st.g, "g"), Dd = side(st.d, "d"), Lc = B - G.lc - Dd.lc;
  const ce = st.sep === "none" ? [] : [Object.assign(E(SEP[st.sep], "", st.sepS, "", "", "2.5", (st.kk["c_sep"] || {}).km ?? "0.95", (st.kk["c_sep"] || {}).kM ?? "1.05", { x: String(B / 2) }), { gen: "c_sep" })];
  const sf = st.surf, kk = k => st.kk[k] || {};
  const su = [Object.assign(E("Chape d'étanchéité", "", "", String(B), sf.chE, sf.chG, kk("s_ch").km ?? "0.80", kk("s_ch").kM ?? "1.20", { x: "0" }), { gen: "s_ch" }),
    Object.assign(E("Revêtement + Rechargement", "min", "", String(+Lc.toFixed(4)), sf.reMin, sf.reG, kk("s_rm").km ?? "0.80", "", { x: String(G.lc) }), { gen: "s_rm" }),
    Object.assign(E("", "max", "", String(+Lc.toFixed(4)), sf.reMax, sf.reG, "", kk("s_rM").kM ?? "1.20", { x: String(G.lc) }), { gen: "s_rM" })];
  const dg = n > 1 ? (B - (n - 1) * e) / 2 : B / 2;
  return { geo: { B: String(B), n: String(n), e: String(e), dg: String(dg), lg: String(G.lc), ld: String(Dd.lc) }, Lc, G, D: Dd,
    rg: [...G.rows, ...st.xg], rd: [...Dd.rows, ...st.xd], ce: [...ce, ...st.xc], su: [...su, ...st.xs] };
}
/* coupes types (croquis du choix) */
const COUPE = {
  vipp: `<path d="M8 22H152" stroke="#3c3f4d" stroke-width="5"/>${[30, 63, 97, 130].map(x => `<path d="M${x - 9} 25h18M${x - 3} 25v30M${x + 3} 25v30M${x - 11} 55h22v8h-22z" stroke="#3c3f4d" stroke-width="1.4" fill="#e4e1da"/>`).join("")}`,
  ppba: `<path d="M8 20H152" stroke="#3c3f4d" stroke-width="4"/>${[18, 34, 50, 66, 82, 98, 114, 130, 146].map(x => `<rect x="${x - 6}" y="23" width="12" height="26" fill="#e4e1da" stroke="#3c3f4d" stroke-width="1.2"/>`).join("")}<path d="M12 49H148" stroke="#3c3f4d" stroke-width="1.2"/>`,
  psid: `<path d="M8 22H152l-4 6L124 40H36L12 28z" fill="#e4e1da" stroke="#3c3f4d" stroke-width="1.4"/>`
};
/* ── calcul ── */
function lineW(r) { const P = nb(r.P), S = nb(r.S), a = nb(r.a), b = nb(r.b), g = nb(r.g);
  if (P !== null && String(r.P) !== "min" && String(r.P) !== "max") return P; if (S !== null) return S * (g ?? 0); if (a !== null && b !== null) return a * b * (g ?? 0); return 0; }
function vals(r, w) { const km = nb(r.km), kM = nb(r.kM), onlyMax = km === null && kM !== null, onlyMin = kM === null && km !== null;
  return { p: onlyMax ? null : w, mn: onlyMax ? null : w * (km ?? 1), mx: onlyMin ? null : w * (kM ?? 1), pw: w }; }
const S3 = (l, f) => l.reduce((t, o) => t + (o[f] ?? 0), 0);
function compute(st) {
  const G = Object.fromEntries(Object.entries(st.geo).map(([k, v]) => [k, nb(v) ?? 0]));
  const n = max(1, Math.round(G.n)), xs = Array.from({ length: n }, (_, i) => G.dg + i * G.e), zb = [0, ...xs.slice(0, -1).map((x, i) => (x + xs[i + 1]) / 2), G.B];
  const mk = (rows, side) => rows.map((r, i) => Object.assign({ side, i, r }, vals(r, lineW(r))));
  const rg = mk(st.rg, "g"), rd = mk(st.rd, "d"), ce = mk(st.ce, "c"), su = mk(st.su, "s");
  const tot = l => ({ p: S3(l, "p"), mn: S3(l, "mn"), mx: S3(l, "mx") });
  const tA = tot([...rg, ...rd]), tB = tot(ce), tC = tot(su), tD = { p: tA.p + tB.p + tC.p, mn: tA.mn + tB.mn + tC.mn, mx: tA.mx + tB.mx + tC.mx };
  /* VIPP : charges concentrées */
  const conc = (l, lc) => { const c = l.filter(o => o.r.c); c.forEach(o => { o.kk = nb(o.r.k) ?? 0; o.lc = lc - o.kk; });
    const mn = S3(c, "mn"), mx = S3(c, "mx"), d = mn > 0 ? c.reduce((t, o) => t + (o.mn ?? 0) * o.lc, 0) / mn : 0; return { l: c, mn, mx, d }; };
  const CG = conc(rg, G.lg), CD = conc(rd, G.ld);
  /* VIPP : charges réparties par poutre */
  const zoneOf = y => { for (let i = 0; i < n; i++) if (y <= zb[i + 1] + 1e-9) return i; return n - 1; };
  const beams = xs.map((x, i) => ({ i, x, z0: zb[i], z1: zb[i + 1], lin: [], surf: [] }));
  rg.filter(o => !o.r.c).forEach(o => beams[0].lin.push(o)); rd.filter(o => !o.r.c).forEach(o => beams[n - 1].lin.push(o));
  ce.forEach(o => beams[zoneOf(nb(o.r.x) ?? G.B / 2)].lin.push(o));
  beams.forEach(b => { su.forEach(o => { const a = nb(o.r.a) ?? 0, x0 = nb(o.r.x) ?? 0, w = max(0, min(b.z1, x0 + a) - max(b.z0, x0)), q = (nb(o.r.b) ?? 0) * (nb(o.r.g) ?? 0) + (nb(o.r.S) !== null && a > 0 ? 0 : 0);
      const unit = a > 0 ? o.pw / a : 0; b.surf.push(Object.assign({ src: o, aw: w }, vals(o.r, unit * w))); });
    b.tl = { mn: S3(b.lin, "mn"), mx: S3(b.lin, "mx") }; b.ts = { mn: S3(b.surf, "mn"), mx: S3(b.surf, "mx") }; b.qmn = b.tl.mn + b.ts.mn; b.qmx = b.tl.mx + b.ts.mx; });
  /* regroupement des poutres identiques (comme « Poutres 2 & 3 ») */
  const groups = []; beams.forEach(b => { const g = groups.at(-1), same = g && b.i !== n - 1 && g.b[0].i !== 0 && abs(g.b[0].qmn - b.qmn) < 1e-9 && abs(g.b[0].qmx - b.qmx) < 1e-9 && g.b[0].surf.every((s, k) => abs(s.aw - b.surf[k].aw) < 1e-9) && !g.b[0].lin.length && !b.lin.length;
    if (same) g.b.push(b); else groups.push({ b: [b] }); });
  const totMn = CG.mn + CD.mn + S3(beams, "qmn"), totMx = CG.mx + CD.mx + S3(beams, "qmx");
  return { G, n, xs, zb, rg, rd, ce, su, tA, tB, tC, tD, CG, CD, beams, groups, totMn, totMx };
}

/* ── rendu ── */
const IN = (path, v, cls = "") => `<input class="qi ${cls}" data-p="${path}" value="${esc(v)}" spellcheck="false" autocomplete="off">`;
const TXT = v => `<span class="qgv">${esc(String(v ?? "").replace(/\./g, ","))}</span>`;
const OUT = v => `<td class="qo">${f3(v)}</td>`;
const HEADG = `<tr class="qh1"><th></th><th colspan="5">Poids et géométrie</th><th colspan="5">Valeurs caractéristiques</th><th></th></tr>
  <tr class="qh2"><th></th><th>Poids</th><th>S</th><th>a</th><th>b</th><th>γ</th><th>Probable</th><th colspan="2">minimale</th><th colspan="2">maximale</th><th></th></tr>
  <tr class="qh3"><th></th><th>t/ml</th><th>m²/ml</th><th>m</th><th>m</th><th>t/m³</th><th>t/ml</th><th>k</th><th>t/ml</th><th>k</th><th>t/ml</th><th></th></tr>`;
/* une ligne du tableau Global : éléments issus de la coupe en noir (non modifiables ici), lignes ajoutées en rouge */
function rowG(key, i, r, o, xkey, xi, surf) {
  const g = r.gen, f = c => g ? `<td>${TXT(r[c])}</td>` : c === "P" && surf ? `<td><select class="qi qs" data-p="${xkey}.${xi}.P"><option value="" ${!r.P ? "selected" : ""}></option><option value="min" ${r.P === "min" ? "selected" : ""}>min</option><option value="max" ${r.P === "max" ? "selected" : ""}>max</option></select></td>` : `<td>${IN(`${xkey}.${xi}.${c}`, r[c])}</td>`;
  const k = c => g ? (r[c] === "" ? "<td></td>" : `<td>${IN(`kk.${g}.${c}`, r[c], "qk")}</td>`) : `<td>${IN(`${xkey}.${xi}.${c}`, r[c], "qk")}</td>`;
  return `<tr class="${g ? "qgen" : ""}"><td class="qn">${g ? `<span class="qgn">${esc(r.n)}</span>` : IN(`${xkey}.${xi}.n`, r.n, "qt")}</td>${f("P")}${f("S")}${f("a")}${f("b")}${f("g")}
    <td class="qo" data-o="${key}.${i}.p">${f3(o.p)}</td>${k("km")}<td class="qo" data-o="${key}.${i}.mn">${f3(o.mn)}</td>${k("kM")}<td class="qo" data-o="${key}.${i}.mx">${f3(o.mx)}</td>
    <td>${g ? "" : `<button class="qx" data-del="${xkey}.${xi}" title="Supprimer la ligne">×</button>`}</td></tr>`;
}
const rowsG = (X, R, key, xkey, surf) => { const nGen = X[key].filter(r => r.gen).length; return X[key].map((r, i) => rowG(key, i, r, R[key][i], xkey, i - nGen, surf)).join(""); };
const addRow = (key, lbl = "+ élément supplémentaire") => `<tr class="qadd"><td colspan="12"><button data-add="${key}">${lbl}</button></td></tr>`;
const totRow = (t, k) => `<tr class="qtot"><td colspan="5"></td><td class="qr">TOTAL</td><td class="qo" data-o="${k}.p">${f3(t.p)}</td><td></td><td class="qo" data-o="${k}.mn">${f3(t.mn)}</td><td></td><td class="qo" data-o="${k}.mx">${f3(t.mx)}</td><td></td></tr>`;
const sec = t => `<tr class="qsec"><td colspan="12">${t}</td></tr>`, sub = t => `<tr class="qsub"><td colspan="12">${t}</td></tr>`;

function tabGlobal(X, R) {
  return `<table class="qtab qg"><colgroup><col style="width:26%"><col span="5" style="width:6.6%"><col style="width:8%"><col style="width:5.5%"><col style="width:8%"><col style="width:5.5%"><col style="width:8%"><col style="width:2%"></colgroup>
  <thead>${HEADG}</thead><tbody>
  ${sec("A/ ÉLÉMENTS LINÉAIRES DE RIVE")}${sub("Côté gauche")}${rowsG(X, R, "rg", "xg")}${addRow("xg")}
  ${sub("Côté droit")}${rowsG(X, R, "rd", "xd")}${addRow("xd")}${totRow(R.tA, "tA")}
  ${sec("B/ ÉLÉMENTS LINÉAIRES CENTRAUX")}${rowsG(X, R, "ce", "xc")}${addRow("xc")}
  ${sec("C/ ÉLÉMENTS DE SURFACE")}${rowsG(X, R, "su", "xs", true)}${addRow("xs")}${totRow(R.tC, "tC")}
  <tr class="qsec qd"><td colspan="6">D/ TOTAL SUPERSTRUCTURES</td><td class="qo" data-o="tD.p">${f3(R.tD.p)}</td><td></td><td class="qo" data-o="tD.mn">${f3(R.tD.mn)}</td><td></td><td class="qo" data-o="tD.mx">${f3(R.tD.mx)}</td><td></td></tr>
  <tr class="qkn"><td colspan="6">soit, en kN/ml (1 t = 10 kN)</td><td class="qo" data-o="tD.pk">${fmt(R.tD.p * 10, 2)}</td><td></td><td class="qo" data-o="tD.mnk">${fmt(R.tD.mn * 10, 2)}</td><td></td><td class="qo" data-o="tD.mxk">${fmt(R.tD.mx * 10, 2)}</td><td></td></tr>
  </tbody></table><p class="qnote">Les éléments en noir viennent de la coupe type (onglet « Coupe type ») ; seuls leurs coefficients k se modifient ici. Les éléments ajoutés se saisissent en rouge.</p>`;
}

function tabVipp(st, X, R) {
  const G = R.G;
  const geo = `<table class="qtab qgeo"><tbody>
    <tr><td>Largeur B</td><td class="qo">${f3(G.B)}</td><td>m</td><td>Poutres</td><td class="qo">${R.n}</td><td></td></tr>
    <tr><td>Entraxe</td><td class="qo">${f3(G.e)}</td><td>m</td><td>Bord G → axe P1</td><td class="qo">${f3(G.dg)}</td><td>m</td></tr>
    <tr><td>Bord G → Lc</td><td class="qo">${f3(G.lg)}</td><td>m</td><td>Bord D → Lc</td><td class="qo">${f3(G.ld)}</td><td>m</td></tr></tbody></table>
    <p class="qnote">Données de la coupe type. Zone d'influence : poutre de rive, du bord à mi-entraxe ; poutre centrale, un entraxe.</p>`;
  const concT = (key, xkey, C, side) => { const nGen = X[key].filter(r => r.gen).length;
    return `<table class="qtab qc"><colgroup><col style="width:5%"><col style="width:33%"><col span="4" style="width:10%"><col style="width:11%"><col style="width:11%"></colgroup>
    <thead><tr class="qh2"><th title="Cochée : charge concentrée (PBA) ; décochée : répartie sur la poutre de rive">C</th><th class="ql">Côté ${side}</th><th>k</th><th>minimale</th><th>k</th><th>maximale</th><th title="CDG / bord du tablier">CDG/bord</th><th title="CDG / bord de Lc">CDG/Lc</th></tr>
    <tr class="qh3"><th></th><th></th><th></th><th>t/ml</th><th></th><th>t/ml</th><th>m</th><th>m</th></tr></thead><tbody>
    ${X[key].map((r, i) => { const o = R[key][i], cp = r.gen ? `cr.${r.gen}` : `${xkey}.${i - nGen}.c`; return `<tr class="${r.c ? "" : "qoff"}"><td><input type="checkbox" class="qcb" data-c="${cp}" ${r.c ? "checked" : ""}></td><td class="qtx">${esc(r.n)}</td><td class="qo">${f3(nb(r.km))}</td><td class="qo">${r.c ? f3(o.mn) : ""}</td><td class="qo">${f3(nb(r.kM))}</td><td class="qo">${r.c ? f3(o.mx) : ""}</td>
      <td>${!r.c ? "" : r.gen ? `<span class="qgv">${f3(nb(r.k))}</span>` : IN(`${xkey}.${i - nGen}.k`, r.k)}</td><td class="qo">${r.c ? f3(o.lc) : ""}</td></tr>`; }).join("")}
    <tr class="qtot"><td></td><td class="qr">PBA${side === "gauche" ? "G" : "D"} min / max</td><td></td><td class="qo">${f3(C.mn)}</td><td></td><td class="qo">${f3(C.mx)}</td><td class="qr">DBA${side === "gauche" ? "G" : "D"}</td><td class="qo">${f3(C.d)}</td></tr></tbody></table>`; };
  const rep = R.groups.map(gp => { const b = gp.b[0], nm = gp.b.length > 1 ? `Poutres ${gp.b.map(x => x.i + 1).join(" & ")} (centrales)` : `Poutre ${b.i + 1}${b.i === 0 ? " (gauche)" : b.i === R.n - 1 ? " (droite)" : " (centrale)"}`;
    return `<table class="qtab qr2"><colgroup><col style="width:40%"><col span="2" style="width:12%"><col style="width:8%"><col style="width:10%"><col style="width:8%"><col style="width:10%"></colgroup>
      <thead><tr class="qh2"><th class="ql">${nm} <small>zone ${fmt(b.z0, 2)} → ${fmt(b.z1, 2)} m</small></th><th>a (zone)</th><th>b</th><th>k</th><th>min</th><th>k</th><th>max</th></tr></thead><tbody>
      ${b.lin.length ? `<tr class="qsub"><td colspan="7">Éléments linéaires non comptabilisés en poids concentrés</td></tr>` + b.lin.map(o => `<tr><td class="qtx">${esc(o.r.n)}</td><td class="qo">${f3(nb(o.r.a))}</td><td class="qo">${f3(nb(o.r.b))}</td><td class="qo">${f3(nb(o.r.km))}</td><td class="qo">${f3(o.mn)}</td><td class="qo">${f3(nb(o.r.kM))}</td><td class="qo">${f3(o.mx)}</td></tr>`).join("") : ""}
      <tr class="qsub"><td colspan="7">Éléments de surface</td></tr>
      ${b.surf.map(s => `<tr><td class="qtx">${esc((s.src.r.n || "").replace(" + Rechargement", " + rech."))}${s.src.r.P ? " " + s.src.r.P : ""}</td><td class="qo">${f3(s.aw)}</td><td class="qo">${f3(nb(s.src.r.b))}</td><td class="qo">${f3(nb(s.src.r.km))}</td><td class="qo">${f3(s.mn)}</td><td class="qo">${f3(nb(s.src.r.kM))}</td><td class="qo">${f3(s.mx)}</td></tr>`).join("")}
      <tr class="qtot"><td class="qr" colspan="3">QSUP-min / QSUP-max</td><td></td><td class="qo">${f3(b.qmn)}</td><td></td><td class="qo">${f3(b.qmx)}</td></tr></tbody></table>`; }).join("");
  const recap = `<table class="qtab qrec"><thead><tr class="qh2"><th class="ql">D/ RÉCAPITULATIF : TOTAL</th><th>Dens. min</th><th>Dens. max</th><th>Nombre</th><th>min</th><th>max</th></tr><tr class="qh3"><th></th><th>t/ml</th><th>t/ml</th><th>U</th><th>t/ml</th><th>t/ml</th></tr></thead><tbody>
    <tr><td>Charge concentrée de gauche</td>${OUT(R.CG.mn)}${OUT(R.CG.mx)}<td class="qo">1</td>${OUT(R.CG.mn)}${OUT(R.CG.mx)}</tr>
    <tr><td>Charge concentrée de droite</td>${OUT(R.CD.mn)}${OUT(R.CD.mx)}<td class="qo">1</td>${OUT(R.CD.mn)}${OUT(R.CD.mx)}</tr>
    ${R.groups.map(gp => `<tr><td>Charge répartie poutre ${gp.b.map(x => x.i + 1).join(" - ")}</td>${OUT(gp.b[0].qmn)}${OUT(gp.b[0].qmx)}<td class="qo">${gp.b.length}</td>${OUT(gp.b[0].qmn * gp.b.length)}${OUT(gp.b[0].qmx * gp.b.length)}</tr>`).join("")}
    <tr class="qtot"><td class="qr" colspan="4">TOTAL</td>${OUT(R.totMn)}${OUT(R.totMx)}</tr></tbody></table>`;
  const ok = abs(R.totMn - R.tD.mn) < 1e-3 && abs(R.totMx - R.tD.mx) < 1e-3;
  const parP = `<table class="qtab qrec"><thead><tr class="qh2"><th class="ql">E/ RÉCAPITULATIF / POUTRES</th><th>PBA min</th><th>PBA max</th><th>DBA</th><th>Qsup min</th><th>Qsup max</th></tr><tr class="qh3"><th></th><th>t/ml</th><th>t/ml</th><th>m</th><th>t/ml</th><th>t/ml</th></tr></thead><tbody>
    ${R.beams.map(b => { const C = b.i === 0 ? R.CG : b.i === R.n - 1 ? R.CD : null; return `<tr><td>Pout ${b.i + 1}${b.i === 0 ? " : G" : b.i === R.n - 1 ? " : D" : ""}</td>${C ? OUT(C.mn) + OUT(C.mx) + OUT(C.d) : "<td></td><td></td><td></td>"}${OUT(b.qmn)}${OUT(b.qmx)}</tr>`; }).join("")}
    <tr class="qtot ${ok ? "qok" : "qko"}"><td class="qr" colspan="4">Vérification total (Global ${f3(R.tD.mn)} / ${f3(R.tD.mx)}) ${ok ? "✓" : "✗"}</td>${OUT(R.totMn)}${OUT(R.totMx)}</tr></tbody></table>`;
  return `<div class="qv"><div class="qv1"><div class="qhd">A/ DONNÉES GÉOMÉTRIQUES ET DÉFINITIONS</div>${geo}<div class="qhd">B/ CHARGES CONCENTRÉES</div>${concT("rg", "xg", R.CG, "gauche")}${concT("rd", "xd", R.CD, "droit")}</div>
    <div class="qv2"><div class="qhd">C/ CHARGES RÉPARTIES</div>${rep}</div>
    <div class="qv3">${recap}${parP}</div></div>`;
}

/* ── coupe type : saisie et dessin en temps réel ── */
const PRM = [["ret", "Dispositif de retenue", "sel", RET], ["retP", "Poids du dispositif (t/ml) — GBA : section (m²)"], ["cor", "Corniche", "sel", { pre: ["Préfabriquée"], cip: ["Coulée en place"], none: ["Aucune"] }],
  ["corS", "Corniche : section S (m²)"], ["corL", "Corniche : largeur d'appui (m)"], ["corH", "Corniche : hauteur (m)"], ["morE", "Mortier de pose corniche : ép. (m)"],
  ["ccH", "Contre-corniche : hauteur (m)"], ["ccL", "Contre-corniche : largeur (m)"], ["tr", "Trottoir", "sel", { 1: ["Oui"], 0: ["Non"] }],
  ["bmE", "Béton maigre : épaisseur (m)"], ["bmL", "Béton maigre : largeur (m)"], ["bdH", "Bordure : hauteur (m)"], ["bdL", "Bordure : largeur (m)"], ["mbE", "Mortier sous bordure : ép. (m)"]];
const sel = (path, v, o) => `<select class="qi qs" data-p="${path}">${Object.entries(o).map(([k, l]) => `<option value="${k}" ${String(v) === k ? "selected" : ""}>${l[0]}</option>`).join("")}</select>`;
function formCoupe(st) {
  const off = (S, k) => (S.cor === "none" && /^cor[SLH]$|^morE$/.test(k)) || (S.tr !== "1" && /^(bm|bd|mb)/.test(k)) || (S.ret === "none" && k === "retP");
  const rows = PRM.map(([k, l, t, o]) => `<tr><td>${l}</td>${["g", "d"].map(sd => { const S = st[sd]; return `<td class="${off(S, k) ? "qdis" : ""}">${t === "sel" ? sel(`${sd}.${k}`, S[k], o) : IN(`${sd}.${k}`, S[k])}</td>`; }).join("")}</tr>`).join("");
  const D = st.deck, vipp = st.type === "vipp", sf = st.surf;
  return `<table class="qtab qform"><colgroup><col><col style="width:118px"><col style="width:118px"></colgroup><thead><tr class="qh2"><th class="ql">Équipements de rive</th><th>Gauche</th><th>Droite</th></tr></thead><tbody>${rows}</tbody></table>
    <table class="qtab qform"><colgroup><col><col style="width:150px"></colgroup><thead><tr class="qh2"><th class="ql" colspan="2">Tablier, chaussée et séparateur</th></tr></thead><tbody>
    <tr><td>Largeur totale B (m)</td><td>${IN("deck.B", D.B)}</td></tr>
    ${vipp ? `<tr><td>Nombre de poutres / entraxe (m)</td><td class="q2">${IN("deck.n", D.n)}${IN("deck.e", D.e)}</td></tr><tr><td>Hourdis / hauteur des poutres (m)</td><td class="q2">${IN("deck.hh", D.hh)}${IN("deck.hp", D.hp)}</td></tr>`
      : st.type === "ppba" ? `<tr><td>Dalle / hauteur des poutrelles (m)</td><td class="q2">${IN("deck.hh", D.hh)}${IN("deck.hp", D.hp)}</td></tr>` : `<tr><td>Épaisseur de la dalle (m)</td><td>${IN("deck.hh", D.hh)}</td></tr>`}
    <tr><td>Séparateur central</td><td>${sel("sep", st.sep, Object.fromEntries(Object.entries(SEP).map(([k, l]) => [k, [l]])))}</td></tr>
    <tr><td>Séparateur : section (m²)</td><td>${IN("sepS", st.sepS)}</td></tr>
    <tr><td>Chape : épaisseur (m) / γ (t/m³)</td><td class="q2">${IN("surf.chE", sf.chE)}${IN("surf.chG", sf.chG)}</td></tr>
    <tr><td>Revêtement : ép. min / max (m)</td><td class="q2">${IN("surf.reMin", sf.reMin)}${IN("surf.reMax", sf.reMax)}</td></tr>
    <tr><td>Revêtement : γ (t/m³)</td><td>${IN("surf.reG", sf.reG)}</td></tr></tbody></table>`;
}
function drawCoupe(st, X, R) {
  const v = t => nb(t) ?? 0, D = st.deck, B = max(v(D.B), 1), W = 820, pad = 34, sc = (W - 2 * pad) / B, hp = st.type === "psid" ? 0 : v(D.hp), hh = max(v(D.hh), 0.05);
  const top = 1.35, Hm = top + hh + hp + 0.75, H = Hm * sc + 40, X0 = x => pad + x * sc, Y = y => 26 + (top + y) * sc;  // y vers le bas, 0 = dessus du tablier
  const poly = (pts, f, c = "#3c3f4d", w = 0.9) => `<path d="M${pts.map(([x, y]) => `${X0(x).toFixed(1)} ${Y(y).toFixed(1)}`).join("L")}Z" fill="${f}" stroke="${c}" stroke-width="${w}"/>`;
  const rect = (x, y, w, h, f, c) => w > 0 && h > 0 ? poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], f, c) : "";
  const CON = "#e4e1da", EQ = "#cfd8e6", PRE = "#d9cfe2";
  let s = "";
  /* tablier */
  if (st.type === "psid") { const enc = min(1.6, B / 5), he = min(0.3, hh); s += poly([[0, 0], [B, 0], [B, he], [B - enc, hh], [enc, hh], [0, he]], CON); }
  else s += rect(0, 0, B, hh, CON);
  if (st.type === "vipp") { const n = max(1, Math.round(v(D.n))), e = v(D.e), dg = n > 1 ? (B - (n - 1) * e) / 2 : B / 2;
    for (let i = 0; i < n; i++) { const x = dg + i * e, ta = 0.6, ame = 0.2, tl = 0.6; s += poly([[x - ame / 2, hh], [x + ame / 2, hh], [x + ame / 2, hh + hp - 0.25], [x + tl / 2, hh + hp - 0.15], [x + tl / 2, hh + hp], [x - tl / 2, hh + hp], [x - tl / 2, hh + hp - 0.15], [x - ame / 2, hh + hp - 0.25]], CON); } }
  if (st.type === "ppba") { const nb_ = max(2, Math.round(B / 0.75)), w = B / nb_; for (let i = 0; i < nb_; i++) s += rect(i * w + 0.08, hh, w - 0.16, hp, CON); }
  /* chape et revêtement */
  const Lg = X.G.lc, Ld = X.D.lc, eM = v(st.surf.reMax), em = v(st.surf.reMin);
  s += `<path d="M${X0(0)} ${Y(0)}H${X0(B)}" stroke="#18191f" stroke-width="1.6"/>`;
  s += rect(Lg, -eM, B - Lg - Ld, eM, "#8a8d96", "#55585f") + `<path d="M${X0(Lg)} ${Y(-em)}H${X0(B - Ld)}" stroke="#fff" stroke-width=".8" stroke-dasharray="4 3"/>`;
  /* équipements de rive (le côté droit est dessiné en miroir) */
  const sideDraw = (S, m) => { const x = d => m ? B - d : d, R2 = (a, y, w, h, f) => { const x1 = x(a), x2 = x(a + w); return rect(min(x1, x2), y, abs(x2 - x1), h, f); };
    let t = "", wc = S.cor === "none" ? 0 : v(S.corL), wcc = v(S.ccL), hcc = v(S.ccH), tr = S.tr === "1", wbm = tr ? v(S.bmL) : 0, wbd = tr ? v(S.bdL) : 0;
    if (wc > 0) { const ch = v(S.corH) || 0.8, cw = v(S.corS) > 0 ? min(0.4, v(S.corS) / ch * 1.3) : 0.2; t += R2(-cw * 0.25, -hcc - 0.1, cw, ch, PRE) + R2(0, -v(S.morE), wc, v(S.morE), "#9a9daa"); }
    if (wcc > 0) t += R2(wc, -hcc, wcc, hcc, CON);
    if (tr) { const mb = v(S.mbE); if (wbm > 0) t += R2(wc + wcc, -v(S.bmE), wbm, v(S.bmE), "#d6d2c8"); if (wbd > 0) t += R2(wc + wcc + wbm, -v(S.bdH) - mb, wbd, v(S.bdH), EQ) + R2(wc + wcc + wbm, -mb, wbd, mb, "#9a9daa"); }
    if (S.ret !== "none") { const xr = x(max(0.08, wc * 0.55)), yb = -max(hcc, 0.1) - 0.1, hr = S.ret === "gc" ? 1.0 : S.ret === "gba" ? 0.8 : 0.75;
      if (S.ret === "gba") t += R2(0.02, yb - hr, 0.45, hr, CON); else t += `<path d="M${X0(xr)} ${Y(yb)}V${Y(yb - hr)}M${X0(xr) + (m ? -10 : 10)} ${Y(yb - hr + 0.08)}H${X0(xr)}M${X0(xr)} ${Y(yb - hr * 0.55)}H${X0(xr) + (m ? -9 : 9)}" stroke="#1a4fd6" stroke-width="2"/>`; }
    return t; };
  s += sideDraw(st.g, false) + sideDraw(st.d, true);
  if (st.sep !== "none" && st.sep !== "pred") { const w = 0.5, h = st.sep === "dba" ? 0.8 : st.sep === "gba" ? 0.8 : 0.6; s += rect(B / 2 - w / 2, -eM - h, w, h, CON); }
  /* cotes */
  const dimH = (a, b, y, l, c = "#55585f") => b - a > 1e-6 ? `<path d="M${X0(a)} ${y}H${X0(b)}M${X0(a)} ${y - 4}v8M${X0(b)} ${y - 4}v8" stroke="${c}" stroke-width=".8"/><text x="${((X0(a) + X0(b)) / 2).toFixed(1)}" y="${y - 3}" text-anchor="middle" font-size="10.5" fill="${c}">${l}</text>` : "";
  const yd = 14;
  s += dimH(0, Lg, yd, fmt(Lg, 2)) + dimH(Lg, B - Ld, yd, `Lc = ${fmt(B - Lg - Ld, 2)} m`, "#1a4fd6") + dimH(B - Ld, B, yd, fmt(Ld, 2));
  const yb = Y(hh + hp) + 22; s += dimH(0, B, yb, `B = ${fmt(B, 2)} m`);
  if (st.type === "vipp") R.beams.forEach(b => { s += `<text x="${X0(b.x).toFixed(1)}" y="${(Y(hh + hp) + 12).toFixed(1)}" text-anchor="middle" font-size="10" fill="#3c3f4d">P${b.i + 1}</text>`; });
  return `<svg viewBox="0 0 ${W} ${(yb + 8).toFixed(0)}" xmlns="http://www.w3.org/2000/svg" font-family="Outfit,Arial,sans-serif" fill="none">${s}</svg>`;
}
const sumCoupe = (st, R) => `<div class="qtiles"><div><small>q<sub>sup</sub> probable</small><b>${fmt(R.tD.p, 3)}</b> t/ml</div><div><small>q<sub>sup,min</sub></small><b>${fmt(R.tD.mn, 3)}</b> t/ml</div><div><small>q<sub>sup,max</sub></small><b>${fmt(R.tD.mx, 3)}</b> t/ml</div>
  ${st.type === "vipp" ? `<div><small>PBAG / PBAD max</small><b>${fmt(R.CG.mx, 3)} / ${fmt(R.CD.mx, 3)}</b> t/ml</div>` : ""}</div>
  <p class="qnote">Rive gauche ${fmt(R.G.lg, 2)} m · chaussée Lc ${fmt(R.G.B - R.G.lg - R.G.ld, 2)} m · rive droite ${fmt(R.G.ld, 2)} m. Gris foncé : revêtement (ép. max, tirets : ép. min) ; trait noir : chape ; bleu : dispositifs de retenue.</p>`;
const tabCoupe = (st, X, R) => `<div class="qcp"><div class="qcp1">${formCoupe(st)}</div><div class="qcp2"><div class="qdraw" id="qdraw">${drawCoupe(st, X, R)}</div><div id="qsum">${sumCoupe(st, R)}</div></div></div>`;

const CSS = `
#custom{display:none}#custom.on{display:block}
.qbar{display:flex;align-items:center;gap:8px;margin:0 0 8px}
.qbar button{border:1px solid var(--border);background:var(--white);border-radius:8px;padding:5px 14px;font:inherit;font-size:12.5px;color:var(--ink2);cursor:pointer}
.qbar button.on{background:var(--ink);color:#fff;border-color:var(--ink)}
.qbar .qtype{font-weight:600;font-size:13px;margin-right:4px}.qbar button.qlink{border:0;background:none;color:var(--ink3);text-decoration:underline;padding:0 4px}
.qcards{display:flex;gap:16px;justify-content:center;flex-wrap:wrap;margin:6px 0 10px}
.qcard{width:220px;border:1px solid var(--border);background:var(--bg);border-radius:12px;padding:14px;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:6px;font:inherit;color:var(--ink)}
.qcard:hover{border-color:var(--ink2);background:var(--white)}.qcard svg{width:170px}.qcard b{font-size:15px;font-weight:600}.qcard span{font-size:11.5px;color:var(--ink3)}
.qbar .qouv{margin-left:auto;font-size:12px;color:var(--ink3)}.qbar .qouv input{width:140px;margin-left:6px;border-bottom:1px solid var(--border)}
.qsheet{background:var(--white);border:1px solid var(--border);border-radius:12px;padding:10px 14px;box-shadow:var(--shadow)}
.qtitle{text-align:center;font-weight:500;font-size:13px;letter-spacing:.04em;margin:2px 0 6px;text-decoration:underline}
.qtab{width:100%;border-collapse:collapse;font-size:12px;font-variant-numeric:tabular-nums}
.qtab td,.qtab th{padding:0 4px;height:21px;border-bottom:1px solid #ece8e0}
.qtab th{font-weight:400;color:var(--ink3);font-size:11px;text-align:right}
.qtab .qh1 th{text-align:center;color:var(--ink2);border-bottom:1px solid var(--border)}
.qtab th.ql{text-align:left;color:var(--ink);font-weight:500}.qtab th.ql small{color:var(--ink3);font-weight:400;margin-left:6px}
.qtab td.qo{text-align:right;color:#18191f}.qgv{display:block;text-align:right;color:#18191f}.qgn{color:#18191f}
.qtab td.qtx{color:var(--ink)}.qtab td.qr{text-align:right;font-weight:500}
.qtab tr.qsec td{font-weight:600;padding-top:6px;color:var(--ink)}.qtab tr.qsub td{font-style:italic;color:var(--ink2);padding-left:8px}
.qtab tr.qtot td{font-weight:600;border-top:1px solid #c9c3b6}.qtab tr.qd td{border-top:2px solid var(--ink);font-size:12.5px}
.qtab tr.qkn td{color:var(--ink3);font-size:11px}.qtab tr.qkn td.qo{color:var(--ink3)}
.qtab tr.qoff td.qtx{color:var(--ink3)}
.qtab tr.qok td{color:#0a7a4a}.qtab tr.qko td{color:var(--in)}
.qi{width:100%;border:0;background:transparent;color:var(--in);font:inherit;font-weight:500;text-align:right;padding:0;height:20px;outline:none}
.qi:focus{background:#fbeee8;border-radius:3px}.qi.qt{text-align:left;font-weight:400}.qs{text-align:left;cursor:pointer}
.qx{border:0;background:none;color:#c9c3b6;cursor:pointer;font-size:13px;padding:0}.qx:hover{color:var(--in)}
.qadd td{border:0;height:16px}.qadd button{border:0;background:none;color:var(--ink3);font-size:11px;cursor:pointer;padding:0 0 0 8px}.qadd button:hover{color:var(--in)}
.qcb{accent-color:#18191f;margin:0}
.qnote{font-size:11px;color:var(--ink3);margin:3px 0 0;line-height:1.35}
.qv{display:grid;grid-template-columns:1.05fr 1fr 1fr;gap:14px;align-items:start}
.qhd{font-weight:600;font-size:12px;margin:2px 0 3px}.qv .qtab{margin-bottom:6px}.qv .qtab td,.qv .qtab th{height:19px}.qv .qtab th{white-space:nowrap}
.qgeo td{border:0}.qgeo td:nth-child(2),.qgeo td:nth-child(5){width:52px}.qgeo td:nth-child(3),.qgeo td:nth-child(6){color:var(--ink3);width:16px}
.qcp{display:grid;grid-template-columns:minmax(440px,480px) 1fr;gap:16px;align-items:start}
.qform{margin-bottom:8px}.qform td{height:22px}.qform td:first-child{white-space:nowrap}.qform td:not(:first-child){border-left:1px solid #f1ede6}.qform td.qdis .qi{color:#c9c3b6}
.qform td.q2{display:flex;gap:6px}
.qdraw{border:1px solid #ece8e0;border-radius:10px;padding:6px;background:#fcfbf8}.qdraw svg{width:100%;height:auto;max-height:430px}
.qtiles{display:flex;gap:10px;margin-top:10px;flex-wrap:wrap}.qtiles div{border:1px solid var(--border);border-radius:9px;padding:5px 12px;font-size:11px;color:var(--ink3);background:var(--white)}
.qtiles small{display:block;font-size:10.5px}.qtiles b{font-size:17px;color:var(--ink);font-weight:600;margin-right:3px}
@media(max-width:1200px){.qv,.qcp{grid-template-columns:1fr}}
@media(max-width:760px){.qsheet{padding:8px;overflow-x:auto}.qg{min-width:720px}}
@media print{#print .qtab{font-size:8.2pt}#print .qtab td,#print .qtab th{height:auto;padding:1pt 3pt}#print .qv{grid-template-columns:1fr 1fr;gap:8pt}#print .qv3{grid-column:1/-1}#print .qx,#print .qadd,#print .qnote{display:none}#print .qbreak{page-break-before:always}#print .qdraw{border:0;padding:0}#print .qdraw svg{max-height:62mm}}`;

const KEY = "hb:act-superstructures:v3";
const load = () => { try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && (s.choose || (s.deck && s.g))) return s; } catch (e) {} return { choose: true }; };
const save = st => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} };
const getP = (st, p) => p.split(".").reduce((o, k) => o?.[k], st);
const setP = (st, p, v) => { const ks = p.split("."), last = ks.pop(); ks.reduce((o, k) => (o[k] = o[k] ?? {}), st)[last] = v; };
const model = st => { const X = Object.assign({}, st, expand(st)); return { X, R: compute(X) }; };
const stripIn = h => h.replace(/<input type="checkbox"[^>]*>/g, m => /checked/.test(m) ? "C" : "R").replace(/<input[^>]*value="([^"]*)"[^>]*>/g, (m, v) => v.replace(/&quot;/g, '"')).replace(/<select[^>]*>.*?<\/select>/gs, m => ((m.match(/<option[^>]*selected[^>]*>([^<]*)</) || [0, ""])[1]));

const page = {
  css: CSS,
  reset() { try { localStorage.removeItem(KEY); } catch (e) {} },
  render(el) {
    let st = load();
    if (st.choose) {
      el.innerHTML = `<div class="qsheet qchoose"><div class="qtitle">TYPE D'OUVRAGE</div><p class="qnote" style="text-align:center;margin-bottom:12px">Choisis le type de tablier : chacun part de sa coupe type d'équipements (modifiable ensuite, dessin en temps réel). Seul le VIPP demande la répartition par poutre.</p>
        <div class="qcards">${Object.entries(TYPES).map(([k, l]) => `<button class="qcard" data-type="${k}"><svg viewBox="0 0 160 70" xmlns="http://www.w3.org/2000/svg" fill="none">${COUPE[k]}</svg><b>${l}</b><span>${k === "vipp" ? "q<sub>sup</sub> global + bordereau VIPP par poutre" : "q<sub>sup</sub> global"}</span></button>`).join("")}</div></div>`;
      el.onclick = e => { const b = e.target.closest("[data-type]"); if (!b) return; save(DEF(b.dataset.type)); this.render(el); }; el.oninput = el.onchange = null; return;
    }
    const vipp = st.type === "vipp"; if (!vipp && st.tab === "v") st.tab = "c";
    const { X, R } = model(st);
    const tabs = [["c", "Coupe type"], ["g", "Global"], ...(vipp ? [["v", "VIPP"]] : [])];
    el.innerHTML = `<div class="qbar"><span class="qtype">${TYPES[st.type]}</span>${tabs.map(([k, l]) => `<button data-tab="${k}" class="${st.tab === k ? "on" : ""}">${l}</button>`).join("")}
      <button data-retype="1" class="qlink">Changer de type</button><span class="qouv">Ouvrage :<input class="qi qt" data-p="ouvrage" value="${esc(st.ouvrage)}"></span></div>
      <div class="qsheet">${st.tab === "c" ? `<div class="qtitle">COUPE TYPE DU TABLIER — ÉQUIPEMENTS</div>${tabCoupe(st, X, R)}` : st.tab === "g" ? `<div class="qtitle">DÉTAIL DE CALCUL DES SUPERSTRUCTURES</div>${tabGlobal(X, R)}` : `<div class="qtitle">DÉTAIL DE CALCUL DES SUPERSTRUCTURES À RENTRER AU BORDEREAU VIPP</div>${tabVipp(st, X, R)}`}</div>`;
    const rerender = () => { save(st); const f = document.activeElement?.dataset?.p; this.render(el); if (f) { const n = el.querySelector(`[data-p="${f}"]`); if (n) { n.focus(); if (n.setSelectionRange) { const v = n.value; n.setSelectionRange(v.length, v.length); } } } };
    el.oninput = e => { const t = e.target; if (!t.dataset.p || t.tagName === "SELECT") return; setP(st, t.dataset.p, t.value); save(st); if (t.dataset.p === "ouvrage") return;
      const m = model(st);
      if (st.tab === "c") { el.querySelector("#qdraw").innerHTML = drawCoupe(st, m.X, m.R); el.querySelector("#qsum").innerHTML = sumCoupe(st, m.R); }
      else if (st.tab === "g") { el.querySelectorAll("[data-o]").forEach(c => { const [k, i, f] = c.dataset.o.split("."); let v;
          if (f) v = m.R[k][+i]?.[f]; else { const T = m.R[k]; v = i === "pk" ? fmt(T.p * 10, 2) : i === "mnk" ? fmt(T.mn * 10, 2) : i === "mxk" ? fmt(T.mx * 10, 2) : T[i]; }
          c.textContent = f3(v); }); }
      else { clearTimeout(this._t); this._t = setTimeout(rerender, 350); } };
    el.onchange = e => { const t = e.target;
      if (t.matches("select[data-p]")) { setP(st, t.dataset.p, t.value); const mt = t.dataset.p.match(/^([gd])\.ret$/); if (mt) st[mt[1]].retP = t.value === "gba" ? "0.25" : RET[t.value][1]; rerender(); }
      if (t.dataset.c) { setP(st, t.dataset.c, t.checked); rerender(); } };
    el.onclick = e => { const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.retype) { if (confirm("Changer de type d'ouvrage ? La saisie actuelle sera remplacée par la coupe type du nouveau type.")) { save({ choose: true }); this.render(el); } return; }
      if (b.dataset.tab) { st.tab = b.dataset.tab; rerender(); }
      else if (b.dataset.add) { const k = b.dataset.add; st[k].push(k === "xs" ? E("", "", "", "", "", "2.3", "0.80", "1.20", { x: "0" }) : E("", "", "", "", "", "2.5", "0.95", "1.05", k === "xc" ? { x: "" } : { c: false, k: "" })); rerender(); }
      else if (b.dataset.del) { const [k, i] = b.dataset.del.split("."); st[k].splice(+i, 1); rerender(); } };
  },
  print() { const st = load(); if (st.choose) return ""; const { X, R } = model(st);
    return `<div class="p-h">1. Coupe type du tablier — ${TYPES[st.type]}${st.ouvrage ? " — " + esc(st.ouvrage) : ""}</div><div class="qdraw">${drawCoupe(st, X, R)}</div>
      <div class="p-h">2. Détail de calcul des superstructures</div>${stripIn(tabGlobal(X, R))}` +
      (st.type === "vipp" ? `<div class="p-h qbreak">3. Superstructures à rentrer au bordereau VIPP</div>${stripIn(tabVipp(st, X, R))}` : ""); },
  clair() { const st = load(); if (st.choose) return ""; const { R } = model(st); return `Superstructures : ${fmt(R.tD.p, 3)} t/ml (min ${fmt(R.tD.mn, 3)}, max ${fmt(R.tD.mx, 3)}).`; },
  model, DEF, TYPES, expand
};

HB.add("Actions sur les ponts", [{ id: "act-superstructures", t: "Superstructures : q<sub>sup</sub> global et bordereau VIPP", ref: "Fascicule 61 titre II ; valeurs caractéristiques min / max ; programme VIPP du SETRA (QSUP, PBA, DBA)",
  desc: "Coupe type dessinée en temps réel, détail des superstructures (probable, min, max) et, pour un VIPP, bordereau par poutre.",
  inputs: [], calc: () => ({ steps: [] }), page }]);
})(typeof window !== "undefined" ? window : globalThis);
