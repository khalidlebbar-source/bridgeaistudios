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
const RET = { bn4: ["BN4", "0.065"], gc: ["Garde-corps", "0.050"], gba: ["GBA (béton)", ""], none: ["Aucun", "0"] };
const ECR_P = "0.100";   // écran grillagé (BLE) : poids par défaut, à ajuster dans « Global » (BN4 + écran = 0,165 t/ml comme PRO2334)
const BNG = r => r === "bn4" || r === "gc";
const SIDE = (o = {}) => Object.assign({ pc: "4", pt: "2", bdT: "T2", ret: "bn4", retP: "0.065", ecr: "1", ecrP: ECR_P, cor: "pre", corS: "0.22", corL: "0.24", corH: "0.80", morE: "0.02", ccH: "0.30", ccL: "0.41", tr: "1", bmE: "0.26", bmL: "1.21", bdH: "0.21", bdL: "0.14", mbE: "0.02" }, o);
const DEF = (type = "vipp") => {
  const base = { type, tab: "s", ouvrage: "", cr: {}, kk: {}, xg: [], xd: [], xc: [], xs: [],
    surf: { chE: "0.005", chG: "2.3", reMin: "0.06", reMax: "0.09", reG: "2.3" }, sep: "none", sepS: "0.18", sepL: "0.50", sepH: "0.80" };
  if (type === "ppba") return Object.assign(base, { deck: { B: "10.3", n: "1", e: "1", hh: "0.25", hp: "0.60" },
    g: SIDE({ bdT: "autre", ret: "bn4", ccH: "0.33", ccL: "0.26", bmE: "0", bmL: "0", bdH: "0.22", bdL: "0.15", mbE: "0.08" }), d: SIDE({ bdT: "autre", ccH: "0.31", ccL: "0.41", bmE: "0.29", bmL: "1.35", bdH: "0.22", bdL: "0.15", mbE: "0.05" }), sep: "none", sepS: "0.18", xc: [E("Débord inf. prédalle (3 cm)", "", "0.129", "", "", "2.5", "0.95", "1.05", { x: "" })] });
  if (type === "psid") return Object.assign(base, { deck: { B: "11.8", n: "1", e: "1", hh: "0.80", hp: "0" },
    g: SIDE({ bdT: "autre", ret: "bn4", ecr: "0", ccH: "0.41", ccL: "0.31", bmE: "0.27", bmL: "1.35", bdH: "0.15", bdL: "0.22", mbE: "0.02" }), d: SIDE({ bdT: "autre", ret: "none", retP: "0", cor: "none", ccH: "0.24", ccL: "0.14", bmE: "0", bmL: "0", bdH: "0.22", bdL: "0.15", mbE: "0.02" }), sep: "dba", sepS: "0.18" });
  return Object.assign(base, { deck: { B: "10.5", n: "4", eg: "0.75", ed: "0.75", hh: "0.25", hp: "1.80" },
    g: SIDE({ bdT: "autre" }), d: SIDE({ bdT: "autre", bdT: "autre", ret: "none", retP: "0", cor: "none", ccH: "0.28", ccL: "0.29", bmE: "0", bmL: "0", bdH: "0.28", bdL: "0.21", mbE: "0.01" }) });
};
const tlab = st => st.type === "draw" ? "Section dessinée" : st.type === "dxf" ? "Section DXF" : st.type === "psid" ? (st.sub === "p" ? "PSIDP" : st.sub === "a" ? "PSIDA" : "PSIDA / PSIDP") : TYPES[st.type];
const SEP = { none: "Aucun", dba: "Séparateur DBA", gba: "Séparateur GBA", mvl: "Séparateur MVL", pred: "Débord inf. prédalle (3 cm)" };
/* rive : largeur RIVE saisie ; le béton maigre comble RIVE − corniche − contre-corniche − bordure (sans trottoir : RIVE = corniche + contre-corniche) */
const GBA_B = 0.42;   // GBA de rive (profil VIPP-EL) : base 0,42, tête 0,19, hauteur 0,80, face extérieure verticale
const BORD = { T1: [0.20, 0.12], T2: [0.25, 0.15], T3: [0.28, 0.17], T4: [0.30, 0.20] };   // bordures T (NF EN 1340 / NF P98-340/CN) : hauteur, largeur
function sideW(S) { const v = t => nb(t) ?? 0, wc = S.cor === "none" ? 0 : v(S.corL), wcc = S.cc === "0" ? 0 : v(S.ccL), tr = S.tr === "1", wga = S.ret === "gba" ? GBA_B : 0;
  const bt = BORD[S.bdT], hbd = bt ? bt[0] : v(S.bdH), wbd = tr ? (bt ? bt[1] : v(S.bdL)) : 0, pc = (nb(S.pc) ?? 4) / 100, pt = (nb(S.pt) ?? 2) / 100;
  if (!tr) return { wc, wcc, wga, wbm: 0, wbd: 0, hbd, mb: 0, cal: false, pc, pt, bmIn: 0, rv: wc + wcc + wga, tr };
  const r0 = nb(S.rv), rv = r0 ?? (wc + wcc + wga + v(S.bmL) + wbd), wbm = max(rv - wc - wcc - wga - wbd, 0);
  const bmE = wcc > 0 ? max(v(S.ccH) - pc * wcc / 2 - pt * wbm / 2, 0) : v(S.bmE);   // le dessus du trottoir part du coin de la contre-corniche (pente PTR vers la chaussée)
  const bmIn = bmE - pt * wbm / 2, cal = wbm > 0 && bmE > 0, mb = cal ? max(bmIn - hbd, 0) : v(S.mbE);   // dessus de bordure au nu intérieur du trottoir : le mortier s'en déduit
  return { wc, wcc, wga, wbm, wbd, hbd, mb, cal, pc, pt, bmIn, bmE, rv: wc + wcc + wga + wbm + wbd, tr }; }
/* poutre (paramètres du bordereau VIPP-EL) : section courante + épaississement d'âme vers les abouts ; entretoises */
const BDEF = type => type === "ppba" ? { etab: "1.20", htab: "0.12", h3: "0.05", e1: "0.40", etal: "0.65", hpied: "0.20", h1: "0.10", epam: "0", longous: "0", lin: "1", about: "0.30" }
  : { etab: "1.50", htab: "0.12", h3: "0.17", e1: "0.23", etal: "0.80", hpied: "0.21", h1: "0.35", epam: "0.17", longous: "9.30", lin: "1", about: "0.40" };
const BM = st => Object.assign(BDEF(st.type), (st.beamP || {})[st.type] || {});
const EDEF = () => ({ ne: "2", entapp: "0.40", henta: "", entint: "0.25", henti: "" });
const EN = st => Object.assign(EDEF(), st.ent || {});
/* dalle réelle (modèle PSIDA) : valeurs courantes drTyp, géométrie et équivalents SETRA (HDALLE, EDALLE) */
const DR_TYP = (f, W) => { const enc = f <= 2, p = f === 1 || f === 3 ? 2.5 : 0;
  const t = enc ? { H1: 0.20, H2: 0.15, H3: 0.35, E1: 2.0, E2: 0.35 } : { H1: 0.30, H2: 0, H3: 0.35, E1: 0, E2: 1.5 };
  let N = W - 2 * (t.E1 + t.E2); if (N < 0.5 * W) { const k = 0.5 * W / (2 * (t.E1 + t.E2)); t.E1 = Math.round(t.E1 * k * 100) / 100; t.E2 = Math.round(t.E2 * k * 100) / 100; }
  return Object.assign(t, { FORME: f, PENTE: p }); };
const DRV = st => { const B = nb(st.deck.B) ?? 10, d = st.dr || {}, f = +d.FORME || 2; return Object.assign({}, DR_TYP(f, B), d, { FORME: f }); };
function drGeom(st) { const c = DRV(st), v = t => +(nb(String(t)) ?? 0), f = c.FORME, enc = f <= 2, B = nb(st.deck.B) ?? 10;
  const H1 = v(c.H1), H2 = enc ? v(c.H2) : 0, H3 = v(c.H3), p = f === 1 || f === 3 ? v(c.PENTE) / 100 : 0, E1 = enc ? v(c.E1) : 0, E2 = v(c.E2), N = B - 2 * (E1 + E2), bomb = p * B / 2;
  const Hd1 = H1 + H2 + H3 + bomb / 2, Hd3 = H3 + H2 / 2;
  return { f, enc, H1, H2, H3, p, E1, E2, N, bomb, H: H1 + H2 + H3 + bomb, A7: { HDALLE1: Hd1, HDALLE2: Hd1 - Hd3, HDALLE3: Hd3, EDALLE1: N, EDALLE2: 2 * (E1 + E2), EDALLE3: 2 * E2 } }; }
/* dalle : type et cotes (valeurs automatiques du Composer si non saisies) */
function slabOf(st) { const v = t => nb(t), D = st.deck, B = max(v(D.B) ?? 10, 1), h = max(v(D.hh) ?? 0.8, 0.1), S0 = st.slab || {};
  const kind = S0.kind && S0.kind !== "evid" ? S0.kind : (st.sub === "p" ? "nerv" : "enc"), lcA = h >= 0.5 ? Math.min(Math.max(0.15 * B, 0.5), Math.min(2.5, B * 0.25)) : 0, et = v(S0.et) ?? 0.20, erA = Math.min(Math.max(0.45 * h + 0.02, et + 0.10), h);
  const lc = v(S0.lc) ?? lcA, er = v(S0.er) ?? erA, dn = v(S0.dn) ?? (lc > 0 ? 0.25 * (h - er) + 0.02 : 0);
  return { kind, lc, et, er, dn, nev: Math.round(v(S0.nev) ?? 6), dev: v(S0.dev) ?? Math.round(0.6 * h * 20) / 20 }; }
/* profil transversal du hourdis : bombement (faîte), dévers unique ou horizontal — y(x) ≤ 0 */
const HD = st => Object.assign({ prof: "plat", p: "2.5", sens: "d", xf: "" }, st.hd || {});
function yoOf(st) { if (st.type === "psid") { const G = drGeom(st); return G.p > 0 ? { f: x => -G.p * Math.abs(x - (nb(st.deck.B) ?? 10) / 2), xf: (nb(st.deck.B) ?? 10) / 2, skip: "dalle" } : null; }
  const hd = HD(st), B = nb(st.deck.B) ?? 10, pc = (nb(hd.p) ?? 2.5) / 100, xf = nb(hd.xf) ?? B / 2;
  if (hd.prof === "bomb") return { f: x => -pc * Math.abs(x - xf), xf }; if (hd.prof === "dev") return { f: x => -pc * (hd.sens === "d" ? x : B - x), xf: null }; return null; }
function shearScene(P, yo) {   // le tablier et ses équipements suivent le profil (les cotes restent horizontales)
  if (!yo) return; const cut = (q, r, o) => { if (yo.xf != null && (q[0] - yo.xf) * (r[0] - yo.xf) < 0) { const t = (yo.xf - q[0]) / (r[0] - q[0]); o.push([yo.xf, q[1] + t * (r[1] - q[1])]); } };
  const sub = (pts, closed) => { if (yo.xf == null) return pts; const o = []; pts.forEach((q, k) => { o.push(q); if (k < pts.length - 1) cut(q, pts[k + 1], o); }); if (closed && pts.length > 2) cut(pts[pts.length - 1], pts[0], o); return o; };
  P.forEach(q => { if (q.k === "poly" && yo.skip && q.tag === yo.skip) return; if (q.k === "poly" && q.rx != null) { const fr = yo.f(q.rx); q.pts = q.pts.map(([x, y]) => [x, y + (y <= 0.002 ? yo.f(x) : fr)]); }   // rive : la face d'appui suit l'hourdis, le reste garde ses pentes (4 % et 2 % vers la chaussée)
    else if (q.k === "poly") { const pts = q.lay === "axe" ? q.pts : sub(q.pts, q.closed); q.pts = pts.map(([x, y]) => [x, y + yo.f(x)]); } else if (q.k === "text") q.p = [q.p[0], q.p[1] + yo.f(q.rx != null ? q.rx : q.p[0])]; }); }
/* section de la structure porteuse (repère : x de 0 à B, y = 0 au dessus du hourdis, vers le haut) ; ew : épaississement d'âme */
function deckPolys(st, ew = 0) {
  const v = t => nb(t) ?? 0, D = st.deck, B = max(v(D.B), 1), hh = max(v(D.hh), 0.05), hp = st.type === "psid" ? 0 : max(v(D.hp), 0), h = hh + hp, polys = [], holes = [];
  if (st.type === "dxf" && st.dxf && st.dxf.sec) { const S = st.dxf.sec; return { polys: S.polys, holes: S.holes, xs: [], h: S.h, B: S.B }; }
  if (st.type === "draw") { const S = drawSec(st); return { polys: S.polys, holes: S.holes, xs: [], h: S.h || 0.5, B: S.B || 1 }; }
  if (st.type === "psid") {        // dalle réelle de PSIDA (allure 1 à 4 : encorbellements larges / réduits, bombée / plate) — armée ou précontrainte
    const G = drGeom(st), xc = B / 2, b = G.bomb, yI = -G.H, top = x => -G.p * Math.abs(x - xc);
    const r = G.enc ? [[B, -b - G.H1], [B - G.E1, -b - G.H1 - G.H2], [B - G.E1 - G.E2, yI]] : [[B, -b - G.H1], [B - G.E2, yI]];
    const l = r.slice().reverse().map(([x, y]) => [B - x, y]);
    polys.push([[0, top(0)], ...(G.p > 0 ? [[xc, 0]] : []), [B, top(B)], ...r, ...l, [0, -b - G.H1]]);
    if (st.sub === "p") { const a = G.N > 0 ? xc - G.N / 2 + 0.35 : 0.5, bb = G.N > 0 ? xc + G.N / 2 - 0.35 : B - 0.5, n = max(2, Math.round((bb - a) / 0.45) + 1);
      for (let i = 0; i < n; i++) { const x = a + (bb - a) * i / (n - 1), pts = []; for (let k = 0; k < 16; k++) { const t = k * Math.PI / 8; pts.push([x + 0.055 * Math.cos(t), yI + 0.16 + 0.055 * Math.sin(t)]); } holes.push(pts); } }
    return { polys, holes, xs: [], h: G.H, B };
  }
  const vipp = st.type === "vipp";
  let xs;
  if (vipp) xs = beamsOf(D).xs;
  else { const n = max(2, Math.round((B - 1.2) / 2.2) + 1), e = (B - 1.2) / (n - 1); xs = Array.from({ length: n }, (_, i) => 0.6 + i * e); }
  const bp = BM(st), K = { tab: v(bp.etab), etab: v(bp.htab), gtab: v(bp.h3), b0: v(bp.e1) + ew, bt: max(v(bp.etal), v(bp.e1) + ew), ht: v(bp.hpied), gs: v(bp.h1) };
  const ent = xs.length > 1 ? xs[1] - xs[0] : B, sk = Math.min(1, hp / max(K.etab + K.gtab + K.ht + K.gs + 0.1, 1e-3)), btab = Math.min(K.tab, ent - 0.05);
  polys.push([[0, 0], [B, 0], [B, -hh], [0, -hh]]);
  xs.forEach(x => { const y0 = -hh, ya = y0 - K.etab * sk, yb = ya - K.gtab * sk, y1 = -(h - (K.ht + K.gs) * sk), y2 = -(h - K.ht * sk), y3 = -h;
    polys.push([[x - btab / 2, y0], [x + btab / 2, y0], [x + btab / 2, ya], [x + K.b0 / 2, yb], [x + K.b0 / 2, y1], [x + K.bt / 2, y2], [x + K.bt / 2, y3], [x - K.bt / 2, y3], [x - K.bt / 2, y2], [x - K.b0 / 2, y1], [x - K.b0 / 2, yb], [x - btab / 2, ya]]); });
  return { polys, holes, xs, h, B, K, hh, hp };
}
const areaOf = pts => abs(pts.reduce((t, p, i) => { const q = pts[(i + 1) % pts.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
/* charges de poids propre le long d'une travée (repère : appuis en 0 et L) — t et t/ml */
function ppLoads(st) {
  const beams = st.type === "vipp" || st.type === "ppba", gb = nb(st.deck.gb) ?? 2.5, v = t => nb(t) ?? 0;
  const DK0 = deckPolys(st), A0 = DK0.polys.reduce((t, p) => t + areaOf(p), 0) - DK0.holes.reduce((t, p) => t + areaOf(p), 0);
  if (!beams) return { q0: A0 * gb, A0, dA: 0, beams: false };
  const bp = BM(st), en = EN(st), ep = v(bp.epam), Ab = ep > 0 ? deckPolys(st, ep).polys.reduce((t, p) => t + areaOf(p), 0) : A0, dA = Ab - A0;
  const n = DK0.xs.length, ent = n > 1 ? DK0.xs[1] - DK0.xs[0] : 0, hp = DK0.hp;
  const hA = nb(en.henta) ?? max(hp - 0.25, 0), hI = nb(en.henti) ?? max(hp - 0.60, 0);
  const Wa = (n - 1) * max(ent - (v(bp.e1) + ep), 0) * hA * v(en.entapp) * gb, Wi = (n - 1) * max(ent - v(bp.e1), 0) * hI * v(en.entint) * gb;
  return { beams: true, q0: A0 * gb, A0, Ab, dA, dq: dA * gb, ep, Lg: v(bp.longous), lin: bp.lin === "1", about: v(bp.about), Wab: Ab * gb * v(bp.about), Wa, Wi, nInt: max(Math.round(v(en.ne)) - 2, 0), hA, hI };
}
/* charges d'une travée pour le moteur (kN, abscisses locales) */
function spanLoads(PL, L, x0) {
  const out = [{ type: "q", a: x0, b: x0 + L, q: PL.q0 * 10 }]; if (!PL.beams) return out;
  if (PL.dq > 0 && PL.Lg > 0) { const Lg = Math.min(PL.Lg, L / 2), Lf = PL.lin ? Math.min(PL.ep / 2, Lg) : Lg;
    [[x0, 1], [x0 + L, -1]].forEach(([e, s]) => { const a = e, b = e + s * Lf, c = e + s * Lg;
      out.push({ type: "q", a: Math.min(a, b), b: Math.max(a, b), q: PL.dq * 10 });
      if (PL.lin && Lg > Lf + 1e-6) out.push({ type: "t", a: Math.min(b, c), b: Math.max(b, c), q1: s > 0 ? PL.dq * 10 : 0, q2: s > 0 ? 0 : PL.dq * 10 }); }); }
  const P0 = (PL.Wab + PL.Wa) * 10; out.push({ type: "P", x: x0, P: P0 }, { type: "P", x: x0 + L, P: P0 });
  for (let k = 1; k <= PL.nInt; k++) out.push({ type: "P", x: x0 + L * k / (PL.nInt + 1), P: PL.Wi * 10 });
  return out;
}
const spanWeight = (PL, L) => { if (!PL.beams) return { g0L: PL.q0 * L, ame: 0, about: 0, ent: 0 };
  const Lg = Math.min(PL.Lg, L / 2), Lf = PL.lin ? Math.min(PL.ep / 2, Lg) : Lg, ame = PL.dq > 0 ? 2 * PL.dq * (Lf + (PL.lin ? (Lg - Lf) / 2 : 0)) : 0;
  return { g0L: PL.q0 * L, ame, about: 2 * PL.Wab, ent: 2 * PL.Wa + PL.nInt * PL.Wi }; };
function structOf(st) { const DK = deckPolys(st), A = DK.polys.reduce((t, p) => t + areaOf(p), 0) - DK.holes.reduce((t, p) => t + areaOf(p), 0), gb = nb(st.deck.gb) ?? 2.5, SP = sectProps(DK.polys, DK.holes);
  return { A, gb, g: A * gb, h: DK.h, n: DK.xs.length, v: SP.v, IG: SP.IG }; }
/* poutres : largeur, nombre et encorbellements (bord → axe de la poutre de rive) fixés, entraxe calculé — aucune poutre ne déborde */
function beamsOf(D) { const v = t => nb(t) ?? 0, B = max(v(D.B), 0), n = max(1, Math.round(v(D.n)));
  let eg = nb(D.eg), ed = nb(D.ed);
  if (eg === null || ed === null) { const e0 = v(D.e), d0 = n > 1 ? (B - (n - 1) * e0) / 2 : B / 2; eg = eg ?? d0; ed = ed ?? d0; }
  eg = Math.min(max(eg, 0), B); ed = Math.min(max(ed, 0), B - eg);
  const e = n > 1 ? max(B - eg - ed, 0) / (n - 1) : 0, x0 = n > 1 ? eg : (eg + B - ed) / 2;
  return { B, n, eg, ed, e, xs: Array.from({ length: n }, (_, i) => x0 + i * e) }; }
/* coupe type → lignes du tableau (même forme que les classeurs) */
function expand(st) {
  const v = t => nb(t) ?? 0, D = st.deck, B = v(D.B), BM = beamsOf(D), n = BM.n, e = BM.e;
  const side = (S, sd) => { const rows = [], key = k => sd + "_" + k, { wc, wcc, wga, wbm, wbd, hbd, mb, bmE } = sideW(S), x1 = wc + wcc + wga;
    const R = (k, n, P, Sx, a, b, g, c, y) => { const kk = st.kk[key(k)] || {}, gg = (st.gg || {})[key(k)], ex = { gen: key(k) };
      if (g !== "") ex.gp = "gg." + key(k); if (k === "ret") { if (S.ret === "gba") ex.Sp = sd + ".retP"; else ex.Pp = sd + ".retP"; }
      Object.assign(ex, { cor: { Sp: sd + ".corS" }, mor: { ap: sd + ".morE", bp: sd + ".corL" }, cc: { ap: sd + ".ccH", bp: sd + ".ccL" }, bm: wcc > 0 ? {} : { ap: sd + ".bmE" } }[k] || {});   // cotes saisies dans la fenêtre Q_sup
      rows.push(Object.assign(E(n, P, Sx, a, b, g === "" ? "" : gg ?? g, kk.km ?? "0.95", kk.kM ?? "1.05", { c: st.cr[key(k)] ?? c, k: String(+y.toFixed(4)) }), ex)); };
    if (S.ecr === "1" && BNG(S.ret)) { R("ecr", "Écran grillagé", S.ecrP ?? ECR_P, "", "", "", "", true, 0.14); rows[rows.length - 1].Pp = sd + ".ecrP"; }
    if (S.ret !== "none") R("ret", RET[S.ret][0], S.ret === "gba" ? "" : S.retP, S.ret === "gba" ? S.retP : "", "", "", S.ret === "gba" ? "2.5" : "", true, S.ret === "gba" ? wc + wcc + 0.18 : 0);
    if (S.cor !== "none") { R("cor", S.cor === "pre" ? "Corniche préfabriquée" : "Corniche coulée en place", "", S.corS, "", "", "2.5", true, 0); if (v(S.morE) > 0) R("mor", "Mortier de pose", "", "", S.morE, S.corL, "2.4", true, wc / 2); }
    if (wcc > 0) R("cc", S.cor === "none" ? "Contre corniche (longrine)" : "Contre corniche", "", "", S.ccH, S.ccL, "2.5", true, wc + wcc / 2);
    if (S.tr === "1") { if (wbd > 0) { R("bd", "Bordure de trottoir" + (BORD[S.bdT] ? " " + S.bdT : ""), "", "", String(+hbd.toFixed(4)), String(+wbd.toFixed(4)), "2.4", false, x1 + wbm + wbd / 2); if (mb > 0) R("mb", "Mortier de pose", "", "", String(+mb.toFixed(4)), String(+wbd.toFixed(4)), "2.4", false, x1 + wbm + wbd / 2); }
      if (wbm > 0 && bmE > 0) R("bm", "Béton maigre", "", "", String(+bmE.toFixed(4)), String(+wbm.toFixed(4)), "2.4", false, x1 + wbm / 2); }
    return { rows, lc: x1 + wbm + wbd, wc, wcc, wbm, wbd };
  };
  const G = side(st.g, "g"), Dd = side(st.d, "d"), Lc = B - G.lc - Dd.lc;
  const ce = st.sep === "none" ? [] : [Object.assign(E(SEP[st.sep], "", st.sepS, "", "", "2.5", (st.kk["c_sep"] || {}).km ?? "0.95", (st.kk["c_sep"] || {}).kM ?? "1.05", { x: String(B / 2) }), { gen: "c_sep", gp: "gg.c_sep", Sp: "sepS" }, (st.gg || {}).c_sep != null ? { g: st.gg.c_sep } : {})];
  const sf = st.surf, kk = k => st.kk[k] || {};
  const su = [Object.assign(E("Chape d'étanchéité", "", "", String(B), sf.chE, sf.chG, kk("s_ch").km ?? "0.80", kk("s_ch").kM ?? "1.20", { x: "0" }), { gen: "s_ch", gp: "surf.chG", bp: "surf.chE" }),
    Object.assign(E("Revêtement + Rechargement", "min", "", String(+Lc.toFixed(4)), sf.reMin, sf.reG, kk("s_rm").km ?? "0.80", "", { x: String(G.lc) }), { gen: "s_rm", gp: "surf.reG", bp: "surf.reMin" }),
    Object.assign(E("", "max", "", String(+Lc.toFixed(4)), sf.reMax, sf.reG, "", kk("s_rM").kM ?? "1.20", { x: String(G.lc) }), { gen: "s_rM", bp: "surf.reMax" })];
  const dg = BM.xs[0];
  return { geo: { B: String(B), n: String(n), e: String(e), dg: String(dg), lg: String(G.lc), ld: String(Dd.lc) }, Lc, G, D: Dd,
    rg: [...G.rows, ...st.xg], rd: [...Dd.rows, ...st.xd], ce: [...ce, ...st.xc], su: [...su, ...st.xs] };
}
/* croquis du choix : ceux des « Tabliers de ponts types » (même dessin, même teinte par type) */
const CARDS = [
  ["vipp", "", "VIPP", "74,134,232", `<svg viewBox="0 0 440 96" xmlns="http://www.w3.org/2000/svg"><rect x="22" y="28" width="396" height="7" fill="#ddd6c1" stroke="#5b5446" stroke-width="1.1"/><rect x="44" y="25.5" width="352" height="2.5" fill="#4a4d57"/><polygon points="22,22 40,22 42,25 42,30 25,30 22,26" fill="#c6bda4" stroke="#5b5446" stroke-width="1.1" stroke-linejoin="round"/><path d="M26 22V9" stroke="#8a8478" stroke-width="1.6"/><circle cx="26" cy="8" r="1.6" fill="#8a8478"/><polygon points="418,22 400,22 398,25 398,30 415,30 418,26" fill="#c6bda4" stroke="#5b5446" stroke-width="1.1" stroke-linejoin="round"/><path d="M414 22V9" stroke="#8a8478" stroke-width="1.6"/><circle cx="414" cy="8" r="1.6" fill="#8a8478"/><polygon points="55,35 115,35 115,39 92,44 89,45 89,70 99,77 99,86 71,86 71,77 81,70 81,45 78,44 55,39" fill="#ddd6c1" stroke="#5b5446" stroke-width="1.1" stroke-linejoin="round"/><polygon points="145,35 205,35 205,39 182,44 179,45 179,70 189,77 189,86 161,86 161,77 171,70 171,45 168,44 145,39" fill="#ddd6c1" stroke="#5b5446" stroke-width="1.1" stroke-linejoin="round"/><polygon points="235,35 295,35 295,39 272,44 269,45 269,70 279,77 279,86 251,86 251,77 261,70 261,45 258,44 235,39" fill="#ddd6c1" stroke="#5b5446" stroke-width="1.1" stroke-linejoin="round"/><polygon points="325,35 385,35 385,39 362,44 359,45 359,70 369,77 369,86 341,86 341,77 351,70 351,45 348,44 325,39" fill="#ddd6c1" stroke="#5b5446" stroke-width="1.1" stroke-linejoin="round"/></svg>`],
  ["ppba", "", "PPBA", "214,128,72", `<svg viewBox="0 0 300 96" xmlns="http://www.w3.org/2000/svg"><rect x="18" y="30" width="264" height="7" fill="#ddd6c1" stroke="#5b5446" stroke-width="1.1"/><rect x="40" y="27.5" width="220" height="2.5" fill="#4a4d57"/><polygon points="18,24 36,24 38,27 38,32 21,32 18,28" fill="#c6bda4" stroke="#5b5446" stroke-width="1.1" stroke-linejoin="round"/><path d="M22 24V11" stroke="#8a8478" stroke-width="1.6"/><circle cx="22" cy="10" r="1.6" fill="#8a8478"/><polygon points="282,24 264,24 262,27 262,32 279,32 282,28" fill="#c6bda4" stroke="#5b5446" stroke-width="1.1" stroke-linejoin="round"/><path d="M278 24V11" stroke="#8a8478" stroke-width="1.6"/><circle cx="278" cy="10" r="1.6" fill="#8a8478"/><polygon points="40,37 80,37 80,40 68,43 64.5,46 64.5,73 71,78 71,84 49,84 49,78 55.5,73 55.5,46 52,43 40,40" fill="#ddd6c1" stroke="#5b5446" stroke-width="1.1" stroke-linejoin="round"/><polygon points="100,37 140,37 140,40 128,43 124.5,46 124.5,73 131,78 131,84 109,84 109,78 115.5,73 115.5,46 112,43 100,40" fill="#ddd6c1" stroke="#5b5446" stroke-width="1.1" stroke-linejoin="round"/><polygon points="160,37 200,37 200,40 188,43 184.5,46 184.5,73 191,78 191,84 169,84 169,78 175.5,73 175.5,46 172,43 160,40" fill="#ddd6c1" stroke="#5b5446" stroke-width="1.1" stroke-linejoin="round"/><polygon points="220,37 260,37 260,40 248,43 244.5,46 244.5,73 251,78 251,84 229,84 229,78 235.5,73 235.5,46 232,43 220,40" fill="#ddd6c1" stroke="#5b5446" stroke-width="1.1" stroke-linejoin="round"/></svg>`],
  ["psid", "a", "PSIDA", "46,182,150", `<svg viewBox="0 0 300 96" xmlns="http://www.w3.org/2000/svg"><polygon points="14,34 286,34 286,39 238,42 228,56 72,56 62,42 14,39" fill="#ddd6c1" stroke="#5b5446" stroke-width="1.1" stroke-linejoin="round"/><rect x="40" y="31.5" width="220" height="2.5" fill="#4a4d57"/><polygon points="14,28 32,28 34,31 34,36 17,36 14,32" fill="#c6bda4" stroke="#5b5446" stroke-width="1.1" stroke-linejoin="round"/><path d="M18 28V15" stroke="#8a8478" stroke-width="1.6"/><circle cx="18" cy="14" r="1.6" fill="#8a8478"/><polygon points="286,28 268,28 266,31 266,36 283,36 286,32" fill="#c6bda4" stroke="#5b5446" stroke-width="1.1" stroke-linejoin="round"/><path d="M282 28V15" stroke="#8a8478" stroke-width="1.6"/><circle cx="282" cy="14" r="1.6" fill="#8a8478"/></svg>`],
  ["psid", "p", "PSIDP", "150,110,220", `<svg viewBox="0 0 300 96" xmlns="http://www.w3.org/2000/svg"><polygon points="14,34 286,34 286,40 224,46 208,66 92,66 76,46 14,40" fill="#ddd6c1" stroke="#5b5446" stroke-width="1.1" stroke-linejoin="round"/><rect x="40" y="31.5" width="220" height="2.5" fill="#4a4d57"/><polygon points="14,28 32,28 34,31 34,36 17,36 14,32" fill="#c6bda4" stroke="#5b5446" stroke-width="1.1" stroke-linejoin="round"/><path d="M18 28V15" stroke="#8a8478" stroke-width="1.6"/><circle cx="18" cy="14" r="1.6" fill="#8a8478"/><polygon points="286,28 268,28 266,31 266,36 283,36 286,32" fill="#c6bda4" stroke="#5b5446" stroke-width="1.1" stroke-linejoin="round"/><path d="M282 28V15" stroke="#8a8478" stroke-width="1.6"/><circle cx="282" cy="14" r="1.6" fill="#8a8478"/><circle cx="104" cy="58" r="2.7" fill="#f4f0e5" stroke="#5b5446" stroke-width="1"/><circle cx="117" cy="58" r="2.7" fill="#f4f0e5" stroke="#5b5446" stroke-width="1"/><circle cx="130" cy="58" r="2.7" fill="#f4f0e5" stroke="#5b5446" stroke-width="1"/><circle cx="143" cy="58" r="2.7" fill="#f4f0e5" stroke="#5b5446" stroke-width="1"/><circle cx="156" cy="58" r="2.7" fill="#f4f0e5" stroke="#5b5446" stroke-width="1"/><circle cx="169" cy="58" r="2.7" fill="#f4f0e5" stroke="#5b5446" stroke-width="1"/><circle cx="182" cy="58" r="2.7" fill="#f4f0e5" stroke="#5b5446" stroke-width="1"/><circle cx="195" cy="58" r="2.7" fill="#f4f0e5" stroke="#5b5446" stroke-width="1"/></svg>`]
];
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
  const g = r.gen, f = c => g ? (r[c + "p"] ? `<td>${IN(r[c + "p"], r[c], "qk")}</td>` : `<td>${TXT(r[c])}</td>`) : c === "P" && surf ? `<td><select class="qi qs" data-p="${xkey}.${xi}.P"><option value="" ${!r.P ? "selected" : ""}></option><option value="min" ${r.P === "min" ? "selected" : ""}>min</option><option value="max" ${r.P === "max" ? "selected" : ""}>max</option></select></td>` : `<td>${IN(`${xkey}.${xi}.${c}`, r[c])}</td>`;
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
  </tbody></table><p class="qnote">Les valeurs en rouge se saisissent ici (cotes, poids, poids volumiques γ, coefficients k, éléments ajoutés) et le dessin de la coupe suit ; celles en noir en sont déduites (bordure selon son type, mortier sous bordure, largeur du béton maigre selon la rive).</p>`;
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
/* ── saisie de la coupe type : comme la « Saisie guidée » du VIPP-EL (tuiles par rive, schéma de principe, votre ouvrage, saisie en ligne) ── */
const FR = [ // [clé, code, libellé, unité, élément (surbrillance), type, options]
  ["cor", "COR", "Type de corniche", "", "cor", "sel", { pre: ["Préfabriquée"], cip: ["Coulée en place"] }], ["corS", "CORS", "Corniche : section", "m²", "cor"],
  ["corL", "CORL", "Corniche : largeur", "m", "cor"], ["corH", "CORH", "Corniche : hauteur", "m", "cor"], ["morE", "EMOR", "Mortier de pose", "m", "cor"],
  ["ccH", "CCH", "Contre-corniche : haut. moy.", "m", "cc"], ["ccL", "CCL", "Contre-corniche : larg.", "m", "cc"], ["pc", "PCOR", "Pente dessus corniche / CC", "%", "cc"],
  ["bmE", "BME", "Béton maigre : ép. moy.", "m", "bm"], ["bmL", "BML", "Béton maigre : larg.", "m", "bm"], ["pt", "PTR", "Pente du trottoir", "%", "bm"],
  ["bdT", "BDT", "Type de bordure", "", "bd", "sel", { T1: ["T1 (12 × 20)"], T2: ["T2 (15 × 25)"], T3: ["T3 (17 × 28)"], T4: ["T4 (20 × 30)"], autre: ["Autre"] }], ["bdH", "BDH", "Bordure : hauteur", "m", "bd"], ["bdL", "BDL", "Bordure : largeur", "m", "bd"], ["mbE", "EMB", "Mortier sous bordure", "m", "bd"]];
const ICO = (k, d) => `<svg viewBox="0 0 74 48" aria-hidden="true"${d ? ' style="transform:scaleX(-1)"' : ""}><path class="i-slab" d="M10 30 H72 V38 H10 Z"/>${
  k === "COR" ? '<path class="i-cor" d="M18 24 H11 Q3 24 3 33 Q3 44 10 45 H12 V30 H18 Z"/><rect class="i-lon" x="18" y="24" width="10" height="6"/>'
  : k === "BN4" ? '<rect class="i-lon" x="10" y="25" width="16" height="5"/><path class="i-steel" d="M12 25 H19 V4 H16 Z"/><rect class="i-rail" x="19" y="17.5" width="5" height="3.2" rx=".8"/><rect class="i-rail" x="19" y="10.5" width="5" height="3.2" rx=".8"/><rect class="i-rail" x="19" y="3.4" width="5" height="3.2" rx=".8"/>'
  : k === "GC" ? '<rect class="i-lon" x="10" y="25" width="16" height="5"/><path class="i-gcl" d="M13 25 V9 M20 25 V9 M11 9 H24 M11 16 H24"/>'
  : k === "ECR" ? '<rect class="i-lon" x="10" y="25" width="16" height="5"/><path class="i-ecr" d="M12 25 V2 L17 -1"/><path class="i-ecrm" d="M12 6 H16 M12 11 H16 M12 16 H16 M12 21 H16"/>'
  : k === "CC" ? '<rect class="i-cc" x="10" y="21" width="16" height="9"/><path class="i-rev" d="M26 30 H72 V28.6 H26 Z"/>'
  : k === "TR" ? '<path class="i-tro" d="M10 30 V24 H46 L48 25 V30 Z"/><rect class="i-bord" x="42" y="24" width="6" height="6"/><path class="i-rev" d="M48 30 H72 V28.6 H48 Z"/>'
  : '<path class="i-gba" d="M10 30 V8 H17 L19 21 L28 28 V30 Z"/><path class="i-rev" d="M28 30 H72 V28.6 H28 Z"/>'}</svg>`;
const tilesOf = (S, sd, sym) => { const T = { CC: S.cc !== "0", COR: S.cor !== "none", BN4: S.ret === "bn4", GC: S.ret === "gc", ECR: S.ecr === "1" && BNG(S.ret), TR: S.tr === "1", GBA: S.ret === "gba" };
  const t = (k, l, dis, rad) => `<button type="button" class="qtile${T[k] ? " on" : ""}${dis ? " dis" : ""}${rad ? " qrad" : ""}" data-tile="${sd}:${k}" role="checkbox" aria-checked="${T[k]}">${ICO(k, sd === "d")}<span><i></i>${l}</span></button>`;
  return `<div class="qedge"><b>${sd === "g" ? "◀ Gauche" : "Droite ▶"}</b>${sd === "d" ? `<button type="button" class="qsymc qsyme${sym ? " on" : ""}" data-sym="1" role="checkbox" aria-checked="${!!sym}" title="Rive droite identique à la rive gauche"><i></i>= Gauche</button>` : `<span class="qsymc qsyme" style="visibility:hidden"><i></i>= Gauche</span>`}${t("COR", "Corniche")}${t("CC", "Contre-corn.")}${t("TR", "Trottoir")}${(() => { const v = (S.ret === "bn4" || S.ret === "gc") ? S.ret + (S.ecr === "1" ? "+g" : "") : "";
    const O = [["bn4", "BN4"], ["gc", "GC"], ["bn4+g", "BN4 + grillage"], ["gc+g", "GC + grillage"]];
    return `<div class="qtile qret${v ? " on" : ""}">${ICO(S.ret === "gc" ? "GC" : "BN4", sd === "d")}<em>Dispositif de retenue</em><select class="qretsel" data-retsel="${sd}">${v ? "" : `<option value="" selected>—</option>`}${O.map(([k, l]) => `<option value="${k}"${k === v ? " selected" : ""}>${l}</option>`).join("")}</select></div>`; })()}</div>`; };
const sepTile = st => { const on = st.sep !== "none";
  return `<div class="qsepw"><button type="button" class="qtile qsept${on ? " on" : ""}" data-sep="1" role="checkbox" aria-checked="${on}"><svg viewBox="0 0 74 30" aria-hidden="true"><path class="i-rev" d="M2 26 H72 V24.6 H2 Z"/><path class="i-slab" d="M2 26 H72 V30 H2 Z"/><path class="i-gba" d="M31 24.6 L43 24.6 L39.5 17 L38.6 5 L35.4 5 L34.5 17 Z"/></svg><span><i></i>Séparateur central DBA</span></button></div>`; };
const offF = (S, k) => (k === "cor" && S.cor === "none") || (k === "pc" && S.cor === "none" && S.cc === "0") || (k === "pt" && S.tr !== "1") || (k === "bdT" && S.tr !== "1") || (k === "ecr" && !BNG(S.ret)) || (S.cc === "0" && /^cc[HL]$/.test(k)) || (S.cor === "none" && /^cor[SLH]$|^morE$/.test(k)) || (S.tr !== "1" && /^(bm|bd|mb)/.test(k)) || (S.ret === "none" && k === "retP");
const sel = (path, v, o) => `<select class="qi qs" data-p="${path}">${Object.entries(o).map(([k, l]) => `<option value="${k}" ${String(v) === k ? "selected" : ""}>${l[0]}</option>`).join("")}</select>`;
const fbox = (path, code, lbl, u, inner, off) => `<label class="qf${off ? " off" : ""}" data-f="${path}"><span><code>${code}</code>${lbl}${u ? `<em>${u}</em>` : ""}</span>${inner}</label>`;
function fieldsCoupe(st) {
  const ct = st.ct || "t";
  if (ct === "g" || ct === "d") { const S = st[ct]; const sw = sideW(S), sfx = ct === "g" ? "G" : "D";
    const CV = { bmL: sw.tr ? sw.wbm : null, bdH: BORD[S.bdT] ? sw.hbd : null, bdL: BORD[S.bdT] ? sw.wbd : null, mbE: sw.cal ? sw.mb : null };
    const CL = { bmL: "Béton maigre : larg. (calculée)", bdH: "Bordure : hauteur", bdL: "Bordure : largeur", mbE: "Mortier sous bordure (déduit)" };
    if (ct === "d" && st.symD) return FR.filter(([k]) => !offF(S, k)).map(([k, c, l, u, , t, o]) => fbox("", c + sfx, l, u, `<input class="qi" value="${esc(t === "sel" ? (o[S[k]] || [""])[0] : CV[k] != null ? fmt(CV[k], 3) : S[k] ?? "")}" readonly tabindex="-1">`, true)).join("");
    return FR.filter(([k]) => !offF(S, k)).map(([k, c, l, u, , t, o]) => CV[k] != null ? fbox(k === "bmL" ? `${ct}.rv` : `${ct}.${k}`, c + sfx, CL[k], u, `<input class="qi qcalc" data-calc="${ct}.${k}" value="${fmt(CV[k], 3)}" readonly tabindex="-1">`, offF(S, k))
      : fbox(`${ct}.${k}`, c + sfx, l, u, t === "sel" ? sel(`${ct}.${k}`, S[k] ?? (k === "bdT" ? "autre" : ""), o) : IN(`${ct}.${k}`, S[k] ?? { pc: "4", pt: "2" }[k] ?? ""), offF(S, k))).join(""); }
  const D = st.deck, sf = st.surf, vipp = st.type === "vipp";
  const rv = sd => { const sw = sideW(st[sd]), c = "RIVE" + (sd === "g" ? "G" : "D"), l = "Rive " + (sd === "g" ? "gauche" : "droite");
    return sw.tr && !(sd === "d" && st.symD) ? fbox(`${sd}.rv`, c, l, "m", IN(`${sd}.rv`, String(+sw.rv.toFixed(3)))) : fbox(`${sd}.rv`, c, l + " (sans trottoir)", "m", `<input class="qi qcalc" data-calc="${sd}.rv" value="${fmt(sw.rv, 3)}" readonly tabindex="-1">`); };
  const lc = () => { const B = nb(D.B) ?? 0; return fbox("", "Lc", "Chaussée (calculée)", "m", `<input class="qi qcalc" data-calc="lc" value="${fmt(B - sideW(st.g).rv - sideW(st.d).rv, 3)}" readonly tabindex="-1">`); };
  return [fbox("", "B", "Largeur totale (étape 1)", "m", `<input class="qi qcalc" value="${fmt(nb(D.B) ?? 0, 2)}" readonly tabindex="-1">`), rv("g"), lc(), rv("d")].join("");
}
const hlOf = p => { if (!p) return null; const m = p.match(/^([gd])\.(\w+)$/); if (m && m[2] === "rv") return m[1] + ":bm"; if (m) { const f = FR.find(r => r[0] === m[2]); return f ? m[1] + ":" + f[4] : null; }
  return /^surf\.re/.test(p) ? "rev" : /^surf\.ch/.test(p) ? "ch" : /^sep/.test(p) ? "sep" : /^deck\./.test(p) ? "deck" : null; };
const schemaOf = (st, hl) => { const d = DEF(st.type === "dxf" || st.type === "draw" ? "vipp" : st.type); if (st.type === "dxf" || st.type === "draw") { d.type = st.type; d.dxf = st.dxf; d.draw = st.draw; d.deck.B = st.deck.B; } d.sub = st.sub; d.sep = st.sep; d.deck = Object.assign({}, d.deck, { n: st.deck.n });
  ["g", "d"].forEach(sd => { const S = st[sd]; d[sd] = SIDE({ cor: S.cor, ret: S.ret, tr: S.tr, cc: S.cc, ecr: S.ecr, retP: S.ret === "gba" ? "0.25" : RET[S.ret][1] }); });
  const m = model(d); return drawCoupe(d, m.X, m.R, { schema: true, hl }); };
/* coupe type : dessinée par le moteur du Bridge Composer (composer/draw.js : mêmes calques, hachures et formes que les plans KLE) */
function drawCoupe(st, X, R, opt = {}) {
  const C = root.COMP; if (!C || !C.toSVG) return ""; const SCH = !!opt.schema, HL = opt.hl || "";
  const mark = (k, pts) => { if (HL === k) P.push({ k: "poly", pts, lay: "rep", closed: true }); };
  const v = t => nb(t) ?? 0, D = st.deck, B = max(v(D.B), 1), hh = max(v(D.hh), 0.05), hp = st.type === "psid" ? 0 : max(v(D.hp), 0), h = st.type === "dxf" && st.dxf && st.dxf.sec ? st.dxf.sec.h : st.type === "draw" ? (drawSec(st).h || 0.5) : st.type === "psid" ? drGeom(st).H : hh + hp, P = [];
  const poly = (pts, lay, closed) => P.push({ k: "poly", pts, lay, closed: closed !== false });
  const rect = (x0, y0, x1, y1, lay) => abs(x1 - x0) > 1e-4 && abs(y1 - y0) > 1e-4 && poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], lay);
  const line = (a, b, lay) => P.push({ k: "poly", pts: [a, b], lay, closed: false });
  const text = (p, s_, o) => P.push(Object.assign({ k: "text", p, s: s_, ht: 2.0, anchor: "middle", lay: "texte", dy: 0 }, o || {}));
  const LDR = [], lead = (a, b, s_, anc) => LDR.push({ a, b: [b[0], b[1]], s: s_, anc: anc === "end" ? "end" : "start" });
  const dim = (a, b, dir, off, s_, side) => P.push({ k: "dim", a, b, dir, off, s: s_, side });
  const f2 = x => fmt(x, 2);
  /* ── tablier (structure porteuse) ── */
  const DK = deckPolys(st), bm_ = st.type === "vipp" || st.type === "ppba";
  DK.polys.forEach((pg, k) => P.push({ k: "poly", pts: pg, lay: "hachD", closed: true, tag: bm_ ? (k === 0 ? "hourdis" : "poutre") : st.type === "psid" ? "dalle" : "" })); DK.holes.forEach(pg => poly(pg, "four"));
  if (st.type === "vipp") { const xs = DK.xs; xs.forEach((x, i) => text([x, -h - 0.12], "P" + (i + 1), { dy: 3.2, ht: 2.0 }));
    const ch = [0, ...xs, B]; for (let k = 0; k < ch.length - 1; k++) dim([ch[k], -h], [ch[k + 1], -h], "h", -9, SCH ? (k === 0 ? "EEXTG" : k === ch.length - 2 ? "EEXTD" : "ENTRAPOUT") : f2(ch[k + 1] - ch[k]), k === 0 ? "l" : undefined); }
  if (opt.bare) { dim([0, 0.1], [B, 0.1], "h", 6, "B = " + f2(B)); if (st.type !== "vipp" && st.type !== "psid") DK.xs.forEach((x, i) => text([x, -h - 0.12], "P" + (i + 1), { dy: 3.2, ht: 2.0 }));
    const yo_ = yoOf(st); if (yo_) { shearScene(P, yo_); if (st.type !== "psid") { const hd = HD(st); text([yo_.xf ?? B / 2, 0.12], hd.prof === "bomb" ? `bombement ${fmt(nb(hd.p) ?? 2.5, 1)} %` : `dévers ${fmt(nb(hd.p) ?? 2.5, 1)} %`, { ht: 2.0, dy: 0 }); } }
    if (st.type === "psid") { const G = drGeom(st), b = G.bomb, yI = -G.H, yE = -b - G.H1, xc = B / 2, mm = B * 1.3 / 133, TH = 2.0;   // cotations de la dalle réelle (gauche et droite)
      const ch = G.enc ? [0, G.E1, G.E1 + G.E2] : [0, G.E2], lb = G.enc ? ["E1", "E2"] : ["E2"];
      for (let k = 0; k < ch.length - 1; k++) if (ch[k + 1] - ch[k] > 1e-3) { const t = `${lb[k]} = ${f2(ch[k + 1] - ch[k])}`; dim([ch[k], yI], [ch[k + 1], yI], "h", -6, t); dim([B - ch[k + 1], yI], [B - ch[k], yI], "h", -6, t, "l"); }   // cote trop courte : texte rejeté vers l'intérieur
      if (G.N > 1e-3) dim([G.E1 + G.E2, yI], [B - G.E1 - G.E2, yI], "h", -12, `N = ${f2(G.N)}`);
      const vv = [[-b, yE, "H1"], ...(G.enc && G.H2 > 1e-3 ? [[yE, yE - G.H2, "H2"]] : []), [yE - G.H2, yI, "H3"]].filter(r => abs(r[0] - r[1]) > 1e-3);
      const gap = 3.2 * mm; let yl = vv.map(r => (r[0] + r[1]) / 2);
      for (let k = 1; k < yl.length; k++) yl[k] = Math.min(yl[k], yl[k - 1] - gap); const sh_ = (vv.reduce((a, r) => a + (r[0] + r[1]) / 2, 0) - yl.reduce((a, y) => a + y, 0)) / yl.length; yl = yl.map(y => y + sh_);
      [[0, -1, "end"], [B, 1, "start"]].forEach(([x0, sg, an]) => { const xd = x0 + sg * 5 * mm;
        vv.forEach(([y1, y2, l], k) => { dim([x0, y2], [x0, y1], "v", sg * 5, ""); const ym = (y1 + y2) / 2; line([xd, ym], [xd + sg * 2 * mm, yl[k]], "lead"); line([xd + sg * 2 * mm, yl[k]], [xd + sg * 3 * mm, yl[k]], "lead"); text([xd + sg * 3.4 * mm, yl[k]], `${l} = ${f2(abs(y1 - y2))}`, { anchor: an, ht: TH, dy: -0.7 }); }); });
      dim([xc, yI], [xc, 0], "v", -6, `H = ${f2(G.H)}`);   // épaisseur au centre
      if (G.p > 0) { const pc = fmt(G.p * 100, 2) + " %", xl = B * 0.27, xr = B * 0.73, yt = x => -G.p * Math.abs(x - xc) + 0.9 * mm;
        text([xl, yt(xl)], "← " + pc, { ht: TH, dy: 0 }); text([xr, yt(xr)], pc + " →", { ht: TH, dy: 0 }); } }
    { const so = structOf(st), mm = B * 1.3 / 133;   // centre de gravité G, v et v'
      let Sa = 0, Sy = 0; const acc = (pts, sg) => { const n = pts.length; let a2 = 0, cx = 0; for (let i = 0; i < n; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % n], c = x1 * y2 - x2 * y1; a2 += c; cx += (x1 + x2) * c; } Sa += sg * Math.abs(a2 / 2); Sy += sg * Math.sign(a2) * cx / 6; };
      DK.polys.forEach(q => acc(q, 1)); DK.holes.forEach(q => acc(q, -1)); const xG = Sa ? Sy / Sa : B / 2;
      const ys = st.type !== "psid" && yo_ ? yo_.f(xG) : 0, yT = ys, yG = ys - so.v, yB = ys - so.h, r = 1.1 * mm, ci = [];
      for (let k = 0; k <= 24; k++) { const t = k * Math.PI / 12; ci.push([xG + r * Math.cos(t), yG + r * Math.sin(t)]); }
      poly(ci, "lead"); line([xG - 1.8 * r, yG], [xG + 1.8 * r, yG], "lead"); line([xG, yG - 1.8 * r], [xG, yG + 1.8 * r], "lead");
      text([xG - 2.2 * r, yG + 0.35 * r], "G", { ht: 2.0, anchor: "end", dy: 0 });
      const off = 6, xl = xG + (off + 1.5) * mm, th = st.type === "psid" ? 2.1 : 2.0; dim([xG, yG], [xG, yT], "v", off, ""); dim([xG, yB], [xG, yG], "v", off, "");
      text([xl, (yT + yG) / 2], `v = ${f2(so.v)}`, { ht: th, anchor: "start", dy: -0.8 }); text([xl, (yG + yB) / 2], `v' = ${f2(so.h - so.v)}`, { ht: th, anchor: "start", dy: -0.8 }); }
    return C.toSVG({ P }, Object.assign({ width: 1000, kp: opt.kp || 7.5, pad: 8, id: "qb", dims: true }, { txt: { n: st.type === "psid" ? 2.0 : 1.9, t: 5 } })); }
  mark("deck", [[0, 0], [B, 0], [B, -h], [0, -h]]);
  /* ── chape et revêtement (ép. max, trait pointillé : ép. min) ── */
  const Lg = X.G.lc, Ld = X.D.lc, eM = v(st.surf.reMax), em = v(st.surf.reMin);
  line([0, 0.003], [B, 0.003], "etan");
  rect(Lg, 0.006, B - Ld, eM, "rev"); if (em > 0 && em < eM) line([Lg, em], [B - Ld, em], "vu");
  mark("rev", [[Lg, 0], [B - Ld, 0], [B - Ld, eM], [Lg, eM]]); mark("ch", [[0, -0.03], [B, -0.03], [B, 0.04], [0, 0.04]]);
  /* ── équipements de rive : o = -1 rive gauche (x = 0), o = +1 rive droite (x = B) ── */
  let yTop = eM + 0.3;
  const side = (S, o) => {
    const xe = o < 0 ? 0 : B, xi = d => xe - o * d, an = o < 0 ? "end" : "start", sd = o < 0 ? "g" : "d", mk = (k, pts) => mark(sd + ":" + k, pts);
    const pente = (a, b, val, up = 0, dx = 0) => { return;   // pentes non indiquées (elles ne servent qu'à l'allure du dessin)
      if (SCH || !(val > 0)) return; const lo = a[1] < b[1] ? a : b, hi = lo === a ? b : a, xm = (a[0] + b[0]) / 2, ys = (a[1] + b[1]) / 2, ym = max(a[1], b[1]) + 0.07 + up, t = fmt(val * 100, 0) + " %";   // pente de la face supérieure, flèche vers le bas de pente
      if (up) line([xm, ys + 0.01], [xm + dx * 0.75, ym - 0.03], "lead"); text([xm + dx, ym], lo[0] < hi[0] ? "← " + t : t + " →", { ht: 1.9, dy: 0, lay: "texte" }); };
    const { wc, wcc, wga, wbm, wbd, hbd, tr } = sideW(S), hcc = S.cc === "0" ? 0 : v(S.ccH);
    const { pc, pt, hbd: hb_, mb: mb_, bmIn } = sideW(S), me = S.cor === "none" ? 0 : v(S.morE);
    const hIn = hcc - pc * wcc / 2, yT = wcc > 0 ? hIn + pc * wcc : 0.24 + me;   // dessus de contre-corniche : hauteur moyenne, pente pc vers la chaussée
    if (wc > 0) {                  // corniche préfabriquée : nez chanfreiné, larmier en sous-face, feuillure sur l'hourdis (calage au mortier en dessus, joint vertical vide)
      const H = max(v(S.corH), 0.3), cip = S.cor === "cip", jv = cip ? 0 : 0.03, X = u => xe + o * u, e = Math.min(0.30, max(0.16, 0.32 * H)), ch_ = 0.03;
      const yt = u => yT + pc * (wc + u), yb = yT - H, c = [[xi(wc), yT], [X(e - ch_), yt(e - ch_)], [X(e), yt(e) - ch_], [X(e - 0.025), yb + 0.05], [X(e - 0.06), yb]];
      if (!cip) c.push([X(e * 0.55), yb], [X(e * 0.55), yb + 0.025], [X(e * 0.45), yb + 0.025], [X(e * 0.45), yb]);   // larmier (goutte d'eau)
      c.push([X(jv), yb], [X(jv), me], [xi(wc), me]); poly(c, cip ? "hachD" : "cornP"); mk("cor", c); pente([xi(wc), yT], [X(e - ch_), yt(e - ch_)], pc);
      if (me > 0) rect(X(jv), 0, xi(wc), me, "grisF");   // calage au mortier entre la corniche et le dessus de l'hourdis
    }
    if (wcc > 0) { const q = [[xi(wc), 0], [xi(wc + wcc), 0], [xi(wc + wcc), hIn], [xi(wc), hIn + pc * wcc]]; poly(q, "orH"); mk("cc", q); pente(q[3], q[2], pc, 0.36, -o * 0.42); }   // contre-corniche / bloc d'ancrage (orange hachuré)
    if (tr) {
      const x1 = wc + wcc + wga, mb = mb_, eb = bmIn, hbd = hb_;
      if (wbm > 0 && eb > 0) { const q = [[xi(x1), 0], [xi(x1 + wbm), 0], [xi(x1 + wbm), eb], [xi(x1), eb + pt * wbm]]; poly(q, "vuB"); mk("bm", q); pente(q[3], q[2], pt);
        const nf = Math.max(0, Math.min(4, Math.floor((wbm - 0.25) / 0.22))); if (eb >= 0.16) for (let k = 0; k < nf; k++) { const cx = xi(x1 + 0.17 + k * 0.22), pts = []; for (let j = 0; j < 18; j++) { const t = j * Math.PI / 9; pts.push([cx + 0.065 * Math.cos(t), eb / 2 + 0.065 * Math.sin(t)]); } poly(pts, "four"); } }
      if (wbd > 0) { if (mb > 0) rect(xi(x1 + wbm), 0, xi(x1 + wbm + wbd), mb, "grisF"); rect(xi(x1 + wbm), mb, xi(x1 + wbm + wbd), mb + hbd, "lr"); mk("bd", [[xi(x1 + wbm), 0], [xi(x1 + wbm + wbd), 0], [xi(x1 + wbm + wbd), mb + hbd], [xi(x1 + wbm), mb + hbd]]);
        lead([xi(x1 + wbm + wbd / 2), mb + hbd * 0.7], [xi(x1 + wbm + wbd / 2 + 0.45), mb + hbd + 0.55], "Bordure", o < 0 ? "start" : "end"); }
    }
    const yb = wcc > 0 ? hIn + pc * wcc * 0.5 : yT;
    if (S.ret === "gba") mk("ret", [[xi(wc + wcc), 0], [xi(wc + wcc + GBA_B), 0], [xi(wc + wcc + GBA_B), 0.85], [xi(wc + wcc), 0.85]]);
    else if (S.ret !== "none") mk("ret", [[xi(wc), yb], [xi(wc + max(wcc, 0.6)), yb], [xi(wc + max(wcc, 0.6)), yb + 1.05], [xi(wc), yb + 1.05]]);
    /* chaîne des largeurs de la rive */
    { let x = 0; [[wc, "CORL"], [wcc, "CCL"], [wbm, "BML"], [wbd, "BDL"]].forEach(([w, c]) => { if (w > 1e-4) { ch.push([xi(x), xi(x + w), SCH ? c + (sd === "g" ? "G" : "D") : f2(w)]); x += w; } }); }
    if (S.ret === "bn4") {      // barrière BN4 : poteau sur le bloc d'ancrage, lisses côté chaussée
      const hr = 1.0, xb0 = xi(wc + max(wcc, 0.3) * 0.10), xp = xi(wc + max(wcc, 0.3) * 0.70), yt = yb + hr;
      poly([[xb0, yb], [xp, yb], [xp, yt], [xp + o * 0.12, yt]], "bn4");
      [0.30, 0.55, 0.80].forEach(z => rect(xp, yb + z - 0.035, xp - o * 0.07, yb + z + 0.035, "bn4"));
      rect(xp + o * 0.02, yt - 0.02, xp - o * 0.07, yt + 0.04, "bn4");
      lead([xp - o * 0.03, yb + 0.7 * hr], [xp - o * 0.65, yb + hr + 0.25], "BN4", an === "end" ? "start" : "end");
      yTop = max(yTop, yt + 0.4);
    } else if (S.ret === "gc") {       // garde-corps (coupe) : platine scellée, montant, main courante, lisse basse et barreaudage
      const dP = S.ecr === "1" ? 0.14 + 0.20 : wc + max(wcc, 0.3) * 0.5, X_ = d => xi(dP + d), H = 1.0, ep = 0.02, yg = dP + 0.10 <= wc ? yT : yb, yP = yg + ep;   // collé à l'écran grillagé s'il existe
      rect(X_(-0.10), yg, X_(0.10), yP, "gc");                                          // platine
      rect(X_(-0.03), yP, X_(0.03), yg + H - 0.05, "gc");                                // montant (tube 60)
      { const c = [X_(0), yg + H - 0.005], r = 0.045, pts = []; for (let k = 0; k < 20; k++) { const t = k * Math.PI / 10; pts.push([c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)]); } poly(pts, "gc"); }   // main courante Ø 90
      rect(X_(0.03), yg + 0.10, X_(0.09), yg + 0.16, "gc");                              // lisse basse
      rect(X_(0.03), yg + H - 0.16, X_(0.09), yg + H - 0.10, "gc");                     // lisse haute
      rect(X_(0.05), yg + 0.16, X_(0.07), yg + H - 0.16, "gc");                          // barreaudage (barreau Ø 20 vu en bout de lisse)
      lead([X_(0), yg + 0.72 * H], [X_(0) + o * 0.5, yg + H + 0.2], "Garde-corps", an); yTop = max(yTop, yg + H + 0.4); }
    else if (S.ret === "gba") { const J = wc + wcc, G_ = [[J, 0], [J, 0.80], [J + 0.19, 0.80], [J + 0.24, 0.33], [J + 0.42, 0.075], [J + GBA_B, 0]].map(([d, y]) => [xi(d), y]);
      poly(G_, "beton"); lead([xi(J + 0.10), 0.7], [xi(J - 0.35), 1.15], "GBA", an); yTop = max(yTop, 1.3); }
    if (S.ecr === "1" && BNG(S.ret)) { const xg = xi(0.14); [0, 0.035].forEach(d => poly([[xg - o * d, yT], [xg - o * d, yT + 1.95], [xg - o * (0.13 + d), yT + 2.18]], "ble", false)); lead([xg - o * 0.02, yT + 1.55], [xg + o * 0.55, yT + 1.95], "Écran grillagé", an); yTop = max(yTop, yT + 2.3); }
    if (wc > 0) lead([xe + o * 0.05, yT - max(v(S.corH), 0.3) * 0.45], [xe + o * 0.55, yT - max(v(S.corH), 0.3) - 0.15], S.cor === "cip" ? "Corniche C.I.P" : "Corniche", an);
  };
  const ch = []; { const n0 = P.length; side(st.g, -1); const n1 = P.length; side(st.d, 1); P.slice(n0, n1).forEach(q => { q.rx = sideW(st.g).rv; }); P.slice(n1).forEach(q => { q.rx = B - sideW(st.d).rv; }); }   // équipements de rive : pentes propres (vers la chaussée), assise sur l'hourdis
  if (["dba", "gba", "mvl"].includes(st.sep)) { const xp = B / 2, yb = eM; mark("sep", [[xp - 0.35, yb], [xp + 0.35, yb], [xp + 0.35, yb + 0.85], [xp - 0.35, yb + 0.85]]); poly(st.sep === "mvl" ? [[xp - 0.25, yb], [xp + 0.25, yb], [xp + 0.25, yb + 0.6], [xp - 0.25, yb + 0.6]] : [[xp - 0.30, yb], [xp + 0.30, yb], [xp + 0.12, yb + 0.25], [xp + 0.08, yb + 0.80], [xp - 0.08, yb + 0.80], [xp - 0.12, yb + 0.25]], "beton"); }
  lead([Lg + (B - Lg - Ld) * 0.30, eM], [Lg + (B - Lg - Ld) * 0.30 + 0.5, eM + 0.6], "Revêtement", "start");
  lead([Lg + (B - Lg - Ld) * 0.70, 0.003], [Lg + (B - Lg - Ld) * 0.70 + 0.5, eM + 0.4], "Chape", "start");
  /* ── cotes : rives, chaussée Lc, largeur totale ── */
  /* repères : étiquettes remontées tant qu'elles touchent une autre étiquette ou un équipement (aucun chevauchement) */
  const kp0 = opt.kp || 7.5, sc0 = (1000 - 16) / (B + 1.6), th = 1.9 * kp0 / sc0, tw = t => String(t).length * 1.9 * kp0 * 0.8 / sc0;
  const boxes = [], hit = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  P.forEach(q => { if (q.k === "poly" && ["beton", "bn4", "ble", "gc"].includes(q.lay) && q.pts.length > 2) { const xs_ = q.pts.map(p => p[0]), ys_ = q.pts.map(p => p[1]); if (max(...ys_) > 0.05) boxes.push([Math.min(...xs_), Math.min(...ys_), max(...xs_), max(...ys_)]); } });
  if (opt.lanes) LDR.length = 0;   // profil en travers des voies : pas de repères d'équipements
  LDR.sort((p, q) => p.b[1] - q.b[1]).forEach(L => { const w = tw(L.s), x0 = L.anc === "end" ? L.b[0] - 0.28 - w : L.b[0] + 0.28;
    let bx = [x0 - 0.05, L.b[1] - th * 0.1, x0 + w + 0.05, L.b[1] + th * 1.45];
    for (let k = 0; k < 30 && boxes.some(o => hit(o, bx)); k++) { L.b[1] += th * 0.6; bx = [bx[0], L.b[1] - th * 0.1, bx[2], L.b[1] + th * 1.45]; }
    boxes.push(bx); yTop = max(yTop, bx[3] + 0.05);
    line(L.a, L.b, "lead"); line(L.b, [L.b[0] + (L.anc === "end" ? -0.25 : 0.25), L.b[1]], "lead"); text([L.b[0] + (L.anc === "end" ? -0.28 : 0.28), L.b[1]], L.s, { anchor: L.anc, dy: 0.6, ht: 1.9 }); });
  const yd = max(yTop, eM + 1.2);   // cotes au-dessus des repères (revêtement, chape, bordures)
  if (opt.lanes) { const L_ = opt.lanes, x0 = L_.rg + L_.eg;
    for (let i = 0; i < L_.nv; i++) { const a = x0 + i * L_.V, b = a + L_.V; poly([[a, eM + 0.02], [b, eM + 0.02], [b, eM + 0.32], [a, eM + 0.32]], "lilas"); line([a, eM], [a, eM + 0.4], "vu"); line([b, eM], [b, eM + 0.4], "vu"); text([(a + b) / 2, eM + 0.12], "Voie " + (i + 1), { ht: 2.5 }); }
    const ch_ = [[0, L_.rg, "ETROTG"], [L_.rg, L_.rg + L_.eg, "EGAU"], [L_.rg + L_.eg, L_.rg + L_.eg + L_.Lch, "ESURCH"], [L_.rg + L_.eg + L_.Lch, B - L_.rd, "EDROI"], [B - L_.rd, B, "ETROTD"]];
    const two = L_.eg > 1e-4 || L_.ed > 1e-4;   // bandes EGAU / EDROI sur une 2e ligne, textes rejetés vers l'extérieur (aucun chevauchement)
    ch_.forEach(([a, b, c], k) => { if (b - a > 1e-4) { const bd = k === 1 || k === 3; dim([a, yd], [b, yd], "h", bd ? 8 : 3, c + " " + f2(b - a), k <= 1 ? "l" : undefined); } });
    dim([0, yd], [B, yd], "h", two ? 13 : 8, "B = " + f2(B)); line([B / 2, yd + 0.2], [B / 2, -h - 0.3], "axe");
    shearScene(P, yoOf(st)); return C.toSVG({ P }, { width: 1000, kp: opt.kp || 7.5, pad: 8, id: "ql", dims: true, txt: { n: 2.5, t: 5 } }); }
  dim([0, yd], [Lg, yd], "h", 3, SCH ? "RIVE G" : f2(Lg), "l"); dim([Lg, yd], [B - Ld, yd], "h", 3, SCH ? "Lc" : "Lc = " + f2(B - Lg - Ld)); dim([B - Ld, yd], [B, yd], "h", 3, SCH ? "RIVE D" : f2(Ld));
  dim([0, yd], [B, yd], "h", 10, SCH ? "largeur totale B" : "B = " + f2(B));
  line([B / 2, yd + 0.2], [B / 2, -h - 0.3], "axe");
  if (!SCH) shearScene(P, yoOf(st)); return C.toSVG({ P }, { width: 1000, kp: opt.kp || 7.5, pad: 8, id: SCH ? "qs" : "qc", dims: true, txt: { n: 1.9, t: 5 } });
}
const sumCoupe = (st, R) => `<div class="qtiles"><div><small>q<sub>sup</sub> probable</small><b>${fmt(R.tD.p, 3)}</b> t/ml</div><div><small>q<sub>sup,min</sub></small><b>${fmt(R.tD.mn, 3)}</b> t/ml</div><div><small>q<sub>sup,max</sub></small><b>${fmt(R.tD.mx, 3)}</b> t/ml</div>
  ${st.type === "vipp" ? `<div><small>PBAG / PBAD max</small><b>${fmt(R.CG.mx, 3)} / ${fmt(R.CD.mx, 3)}</b> t/ml</div>` : ""}</div><p class="qnote">Rive gauche ${fmt(R.G.lg, 2)} m · chaussée Lc ${fmt(R.G.B - R.G.lg - R.G.ld, 2)} m · rive droite ${fmt(R.G.ld, 2)} m</p>`;
const RTAB = [["t", "Chaussée"], ["g", "Rive gauche"], ["d", "Rive droite"]];
const tabCoupe = (st, X, R) => `<section class="qpan qsup1"><h4>Superstructures — habillage de la section du tablier</h4><div class="qsch">${tilesOf(st.g, "g")}<div class="qmid"><div class="qfig qown" id="qdraw">${drawCoupe(st, X, R, { hl: st._hl })}</div>${sepTile(st)}</div>${tilesOf(st.d, "d", st.symD)}</div></section>
  <div class="qqbar"><div class="qfields qqf">${fieldsCoupe(Object.assign({}, st, { ct: "t" }))}</div><button type="button" class="qqbtn" data-tab="g">Calcul de Q<sub>sup</sub> — ouvrir la fenêtre</button><span>Q<sub>sup</sub> probable <b data-qt="p">${f3(R.tD.p)}</b> t/ml</span><span>minimal <b data-qt="mn">${f3(R.tD.mn)}</b> t/ml</span><span>maximal <b data-qt="mx">${f3(R.tD.mx)}</b> t/ml</span></div>`;
const qWin = (st, X, R) => { const S = sd => st[sd], tr = sd => S(sd).tr === "1", ro = sd => sd === "d" && st.symD;
  const rv = sd => { const sw = sideW(S(sd)), c = "RIVE" + (sd === "g" ? "G" : "D"); return tr(sd) && !ro(sd) ? fbox(`${sd}.rv`, c, "Rive " + (sd === "g" ? "gauche" : "droite"), "m", IN(`${sd}.rv`, String(+sw.rv.toFixed(3)))) : fbox("", c, "Rive " + (sd === "g" ? "gauche" : "droite"), "m", `<input class="qi qcalc" value="${fmt(sw.rv, 3)}" readonly tabindex="-1">`); };
  const B = nb(st.deck.B) ?? 0, BT = FR.find(r => r[0] === "bdT")[6], CT = FR.find(r => r[0] === "cor")[6];
  const ty = (sd, k, c, l, o) => ro(sd) ? "" : fbox(`${sd}.${k}`, c, l, "", sel(`${sd}.${k}`, S(sd)[k] ?? "", o));
  const top = [...(S("g").cor !== "none" ? [ty("g", "cor", "CORG", "Corniche gauche", CT)] : []), ...(tr("g") ? [ty("g", "bdT", "BDTG", "Bordure gauche", BT)] : []),
    ...(S("d").cor !== "none" ? [ty("d", "cor", "CORD", "Corniche droite", CT)] : []), ...(tr("d") ? [ty("d", "bdT", "BDTD", "Bordure droite", BT)] : [])].join("");
  return `<div class="qmodal" data-qwin="1"><div class="qmbox" role="dialog" aria-label="Calcul de Qsup"><div class="qmh"><b>DÉTAIL DE CALCUL DES SUPERSTRUCTURES — Q<sub>sup</sub></b><button type="button" class="qmx" data-tab="c" title="Fermer (Échap)">×</button></div>
    <div class="qfields qmtop">${top}</div><div class="qmbody">${tabGlobal(X, R)}</div></div></div>`; };

const CSS = `
#custom{display:none;outline:none}#custom.on{display:block}
.qbar .qstp{display:inline-flex;align-items:center;gap:6px;padding:5px 12px 5px 6px}.qbar .qstp i{width:18px;height:18px;border-radius:50%;border:1px solid var(--border);display:grid;place-items:center;font-style:normal;font-size:10.5px;color:var(--ink3)}
.qbar .qstp.on i{background:var(--gold);border-color:var(--gold);color:#fff}.qbar .qstp.on{background:var(--ink);color:#fff;border-color:var(--ink)}
.qsub2{display:inline-flex;gap:4px;margin-left:8px;padding-left:10px;border-left:1px solid var(--border)}.qbar .qsub2 button{padding:3px 10px;font-size:12px}.qbar .qsub2 button.on{background:var(--gold-bg);color:var(--ink);border-color:var(--gold)}
.qs1{display:grid;grid-template-columns:1.6fr 1fr;gap:12px;margin-bottom:10px}.qs3{display:grid;grid-template-columns:1.25fr 1fr;gap:12px;margin-bottom:10px}.qs5{display:grid;grid-template-columns:1fr;gap:10px}.qrvw{position:relative;padding-bottom:4px}.qrvw svg{display:block;width:100%}.qrcs{position:relative;height:var(--qrh,330px)}
.qrc{position:absolute;top:2px;transform:translateX(-50%);border:1px solid #ece4cf;border-radius:8px;background:#fff;padding:3px 5px 4px;font-size:10.5px;box-shadow:0 1px 3px rgba(0,0,0,.04)}
.qrc>b{display:block;text-align:center;font-size:11.5px;color:var(--gold);margin-bottom:1px}.qrc table{width:100%;border-collapse:collapse}.qrc tr.qgov td{background:#fdecea}.qrc tr.qgov td:first-child{color:#c0392b;font-weight:700}.qnvb{display:inline-block;margin-left:8px;padding:1px 8px;border-radius:10px;background:#c0392b;color:#fff;font-size:11px;font-weight:600}.qldc{margin:0 0 2px;font-size:11.5px;color:var(--ink2);min-height:16px}.qldc b{color:var(--ink)}.qrc td.qld{cursor:pointer;border-radius:3px}.qrc td.qld:hover{background:#fbeee8;color:#c0392b}.qrc td.qld.on{background:#c0392b;color:#fff}.qrc th.qrs{text-align:center;font-size:9px;color:var(--gold);border-bottom:1px solid #ece4cf}.qrc th{font-weight:500;color:var(--ink3);font-size:9.5px;text-align:right;padding:0 2px}
.qrc td{padding:1px 2px;text-align:right;font-variant-numeric:tabular-nums;color:var(--ink2);white-space:nowrap}.qrc td:first-child{text-align:left;color:var(--ink);padding-right:5px}.qrc tr.qrt td{border-top:1px solid #d9cfb4;font-weight:700;color:var(--ink)}.qrc tr.qrt2 td{border-top:0;font-weight:600}
.qs1 .qfig svg,.qs3 .qfig svg{max-height:calc(100vh - 430px)}.qlong{min-height:170px}.qlong svg{max-height:calc(100vh - 330px);width:100%}
.qmath{font-size:13px;line-height:1.2}.qmath .katex-display{margin:6px 0;text-align:left}.qmath .katex-display>.katex{text-align:left}.qsm{font-size:12px}
.qres5 td,.qres5 th{text-align:right;white-space:nowrap}.qres5 th.ql,.qres5 td.qtx{text-align:left}.qres5 td.qmx{background:#fdf3dc}
.qhd .qh{fill:#1c7ed6;stroke:#fff;stroke-width:2;cursor:grab;opacity:.9}.qhd .qh:hover{fill:#1864ab;r:10}.qhd .qh-x{cursor:ew-resize}.qhd .qh-y{cursor:ns-resize}.qdxb{text-align:left;cursor:pointer;color:var(--ink2)!important;background:#fffdf7!important;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.qedt{display:flex;flex-wrap:wrap;gap:4px;margin:0 0 4px}.qedb{border:1px solid var(--border);background:#fff;border-radius:7px;padding:3px 10px;font:inherit;font-size:12px;color:var(--ink2);cursor:pointer}.qedb.on{background:var(--gold-bg);border-color:var(--gold);color:var(--ink)}
.qedg{margin-left:auto;font-size:12px;color:var(--ink3)}.qedg select{border:1px solid var(--border);border-radius:6px;font:inherit;font-size:12px}
.qedbox{padding:4px;border:1px solid #f0ebe0;border-radius:9px}.qedbox svg{width:100%;height:calc(100vh - 560px);min-height:180px;cursor:crosshair;touch-action:none}.qedh{margin-top:2px}
.qed .eg{stroke:#eceae4;stroke-width:calc(var(--u) * 1px * 1)}.qed .egm{stroke:#d8d3c8}.qed .eax{stroke:#ff00bf;stroke-width:calc(var(--u) * 1px);stroke-dasharray:calc(var(--u) * 8px) calc(var(--u) * 4px)}
.qed line{vector-effect:non-scaling-stroke;stroke-width:1px}.qed .eg{stroke-width:1px}.qed .ec{fill:url(#none);fill:#e9e6de;stroke:#1a1a1a;stroke-width:1.4px;vector-effect:non-scaling-stroke}.qed .eh{fill:#fff}.qed .es{stroke:#1c7ed6;stroke-width:2.2px}
.qed .ee{stroke:transparent;vector-effect:none;cursor:copy}.qed .ecur{fill:none;stroke:#1c7ed6;stroke-width:1.6px;stroke-dasharray:6 4;vector-effect:non-scaling-stroke}
.qed .ev{fill:#fff;stroke:#1c7ed6;stroke-width:1.6px;vector-effect:non-scaling-stroke;cursor:move}.qed .evs{fill:#1c7ed6}.qed .evc{fill:#1c7ed6}.qed .ecursor{fill:none;stroke:#e03131;stroke-width:1.2px;vector-effect:non-scaling-stroke;pointer-events:none}
.qsubt1{margin:0 0 8px;padding-bottom:6px}.qbeams{display:grid;grid-template-columns:1fr 1fr;gap:10px;width:100%;align-items:end}.qbeams svg{width:100%;height:auto;max-height:calc(100vh - 470px)}
.qents{display:grid;grid-template-rows:auto auto;gap:6px;width:100%}.qents svg{width:100%;height:auto;max-height:calc((100vh - 470px) / 2)}
.qclk path[data-tag]{cursor:pointer;transition:stroke .15s}.qclk path[data-tag]:hover{stroke:#1c7ed6!important;stroke-width:2.2!important}
.qclk.sel-hourdis path[data-tag="hourdis"],.qclk.sel-poutre path[data-tag="poutre"],.qclk.sel-dalle path[data-tag="dalle"]{stroke:#1c7ed6!important;stroke-width:2.6!important}
.qhint{font-size:12.5px;color:var(--ink2);background:#f3f8fe;border:1px dashed #9cc3ea;border-radius:8px;padding:8px 10px;margin:2px 0 8px}
.qedhd{display:flex;align-items:center;justify-content:space-between;margin:0 0 6px}.qedhd b{font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#1c7ed6}.qx{border:none;background:none;font-size:20px;line-height:1;cursor:pointer;color:var(--ink3)}
.qcards2{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:8px}.qcards2.q4{grid-template-columns:repeat(4,1fr)}
.qcardk{border:1px solid var(--border);background:#fff;border-radius:9px;padding:5px 4px 4px;cursor:pointer;font:inherit;display:flex;flex-direction:column;align-items:center;gap:2px}.qcardk:hover{border-color:#9cc3ea}
.qcardk.on{border-color:#1c7ed6;background:#f3f8fe}.qcardk svg{width:100%;max-height:30px}.qcardk span{font-size:11px;color:var(--ink2);text-align:center;line-height:1.15}
.qcardk .ih{fill:#e9e6de;stroke:#1a1a1a;stroke-width:.8}.qcardk .ic circle{fill:#555}.qcardk .iw circle{fill:#fff;stroke:#1a1a1a;stroke-width:.6}
.qfields.qfe4{grid-template-columns:repeat(4,minmax(0,1fr))!important;gap:5px 8px;margin-bottom:4px}.qfe{grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:5px 8px}.qsubp{margin:0 0 6px;padding-bottom:5px;flex-wrap:wrap}.qsubp button{padding:3px 10px;font-size:12px}
.qedfig{border:1px solid #f0ebe0;border-radius:8px;padding:4px;margin-bottom:6px;display:flex;justify-content:center}.qedfig svg{width:100%;height:auto;max-height:calc(100vh - 560px);min-height:120px}
.qsumc{margin-top:8px;padding-top:6px;border-top:1px solid #f0ebe0;font-size:11px}.qsumc .qnote{display:none}.qsumc .qmath{font-size:11.5px}
.qfields.qf3{grid-template-columns:minmax(300px,2fr) minmax(240px,1.4fr) minmax(200px,1.2fr);max-width:980px}
main:has(#custom.on){gap:6px;padding-top:8px}main:has(#custom.on) .head .desc{display:none}main:has(#custom.on) .head h1{font-size:22px}main:has(#custom.on) .head .btn{padding-top:6px;padding-bottom:6px}
.qbar{display:flex;align-items:center;gap:8px;margin:0 0 6px}
.qbar button{border:1px solid var(--border);background:var(--white);border-radius:8px;padding:5px 14px;font:inherit;font-size:12.5px;color:var(--ink2);cursor:pointer}
.qbar button.on{background:var(--ink);color:#fff;border-color:var(--ink)}
.qbar .qtysel{font-family:inherit;font-size:13px;font-weight:600;margin-right:6px;padding:5px 8px;border:1px solid #d8d2c4;border-radius:8px;background:#fff;cursor:pointer}.qbar .qtype{font-weight:600;font-size:13px;margin-right:4px}.qbar button.qlink{border:0;background:none;color:var(--ink3);text-decoration:underline;padding:0 4px}
.qchoose{background:radial-gradient(ellipse 80% 60% at 50% 0%,rgba(45,107,228,.14),transparent 70%),#0c0e14;border-radius:16px;padding:22px 24px 24px;color:#fff}
.qch-h{font-family:'Cormorant Garamond',Georgia,serif;font-size:30px;line-height:1.1}.qch-p{font-size:12.5px;color:#8892a4;margin:6px 0 16px;max-width:640px;line-height:1.55}
.qcards{display:grid;grid-template-columns:repeat(4,1fr);gap:14px}
.qcard{position:relative;display:flex;flex-direction:column;align-items:flex-start;gap:6px;padding:16px 18px 14px;border-radius:16px;cursor:pointer;font:inherit;text-align:left;color:#fff;min-height:210px;
  background:linear-gradient(160deg,rgba(var(--c),.20) 0%,rgba(var(--c),.07) 55%,rgba(255,255,255,.015) 100%);border:1px solid rgba(var(--c),.32);transition:border-color .25s,transform .25s,background .25s}
.qcard:hover{border-color:rgba(var(--c),.7);transform:translateY(-3px);background:linear-gradient(160deg,rgba(var(--c),.28) 0%,rgba(var(--c),.10) 55%,rgba(255,255,255,.02) 100%)}
.qcard b{font-family:'Cormorant Garamond',Georgia,serif;font-weight:400;font-size:40px;line-height:1}
.qc-st{font-size:9.5px;letter-spacing:.12em;text-transform:uppercase;color:rgb(var(--c))}.qc-st sub{text-transform:none}
.qc-sv{flex:1;width:100%;display:flex;align-items:center;justify-content:center}.qc-sv svg{width:100%;max-height:84px;overflow:visible}
.qc-go{font-size:13px;color:#c9a84c;letter-spacing:.04em}.qcard:hover .qc-go{letter-spacing:.1em}
.qcard [fill="#ddd6c1"]{fill:rgba(var(--c),.22)}.qcard [fill="#c6bda4"]{fill:rgba(var(--c),.42)}.qcard [fill="#8a8478"]{fill:rgba(var(--c),.5)}
.qcard [fill="#f4f0e5"]{fill:rgba(255,255,255,.06)}.qcard [fill="#4a4d57"]{fill:#c9ced8}.qcard [stroke="#5b5446"]{stroke:rgb(var(--c))}.qcard [stroke="#8a8478"]{stroke:rgba(var(--c),.8)}
.qbar .qouv{margin-left:auto;font-size:12px;color:var(--ink3)}.qbar .qouv input{width:140px;margin-left:6px;border-bottom:1px solid var(--border)}
.qsheet{background:var(--white);border:1px solid var(--border);border-radius:12px;padding:10px 14px;box-shadow:var(--shadow)}
.qtitle{text-align:center;font-weight:500;font-size:13px;letter-spacing:.04em;margin:2px 0 6px;text-decoration:underline}
.qtab{width:100%;border-collapse:collapse;font-size:12px;font-variant-numeric:tabular-nums}
.qtab td,.qtab th{padding:0 4px;height:19px;border-bottom:1px solid #ece8e0}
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
.qcp{display:grid;grid-template-columns:minmax(460px,500px) 1fr;gap:16px;align-items:start}
.qform{margin-bottom:6px}.qform td{height:20px}.qdeck td:nth-child(3){padding-left:10px;white-space:nowrap}.qform td:first-child{white-space:nowrap}.qform td:not(:first-child){border-left:1px solid #f1ede6}.qform td.qdis .qi{color:#c9c3b6}
.qform td.q2{display:flex;gap:6px}
.qdraw{border:1px solid #ece8e0;border-radius:10px;padding:6px;background:#fff;display:flex;justify-content:center}.qdraw svg{width:100%;height:auto;max-height:440px}
.qtiles{display:flex;gap:10px;margin-top:10px;flex-wrap:wrap}.qtiles div{border:1px solid var(--border);border-radius:9px;padding:5px 12px;font-size:11px;color:var(--ink3);background:var(--white)}
.qtiles small{display:block;font-size:10.5px}.qtiles b{font-size:17px;color:var(--ink);font-weight:600;margin-right:3px}

.qtop{display:grid;grid-template-columns:1.08fr 1fr;gap:12px}
.qpan{border:1px solid #ece4cf;border-radius:12px;padding:8px 10px 6px;background:#fff;min-width:0}
.qpan h4{font-size:10.5px;letter-spacing:.16em;color:var(--ink3);font-weight:500;margin:0 0 4px;text-transform:uppercase}
.qsch{display:flex;gap:8px;align-items:stretch}.qfig{flex:1 1 auto;min-width:0;display:flex;align-items:center;justify-content:center}
.qfig svg{width:100%;height:auto;max-height:calc(100vh - 390px);min-height:170px}.qown{border:1px solid #f0ebe0;border-radius:9px;height:calc(100% - 20px)}
.qsch .qfig{border:1px dashed #e4dccb;border-radius:9px}.qmid{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:5px}
.qsepw{display:flex;align-items:center;justify-content:center;gap:8px}.qsepw .qsept{flex-direction:row;align-items:center;gap:6px;padding:2px 10px 2px 4px}.qsepw .qsept svg{width:52px;max-height:22px}
.qsepw select.qi{width:auto;border:1px solid #e4dccb;border-radius:7px;height:26px;padding:0 6px;font-size:12px}
.qedge{flex:0 0 84px;display:flex;flex-direction:column;gap:4px;justify-content:center}
.qedge>b{font-size:12px;color:var(--gold);font-weight:700;text-align:center;background:var(--gold-bg);border:1px solid var(--gold-border);border-radius:6px;padding:3px 0;white-space:nowrap}
.qtile{display:flex;flex-direction:column;align-items:stretch;gap:1px;padding:3px 4px 4px;border:1px solid var(--border);border-radius:8px;background:#fff;cursor:pointer;font:inherit}
.qtile:hover{border-color:var(--gold-border)}.qtile svg{width:100%;height:auto;max-height:26px;display:block}
.qtile span{display:flex;align-items:center;gap:4px;font-size:10px;color:var(--ink2);justify-content:center;white-space:nowrap}
.qtile i{width:11px;height:11px;border:1.3px solid var(--ink3);border-radius:3px;flex:0 0 auto;display:inline-grid;place-items:center}
.qtile.on{border-color:var(--gold);background:var(--gold-bg)}.qtile.on i{background:var(--gold);border-color:var(--gold)}
.qret{cursor:default}.qret em{font-style:normal;font-size:8.5px;line-height:1.1;text-align:center;color:var(--gold);font-weight:700}.qretsel{width:100%;font:inherit;font-size:9.5px;padding:2px 0;border:1px solid var(--gold-border);border-radius:5px;background:#fff;cursor:pointer}.qtile.qrad i{border-radius:50%}.qtile.qrad.on i::after{width:5px;height:5px;border:0;border-radius:50%;background:#fff;transform:none}
.qtile.on i::after{content:'';width:5px;height:3px;border:solid #fff;border-width:0 0 1.6px 1.6px;transform:translateY(-1px) rotate(-45deg)}
.qtile:not(.on) svg{opacity:.5}.qtile.dis{opacity:.45;cursor:not-allowed}.qtile .i-gcl{stroke:#2020ff;stroke-width:1.6;fill:none}.qtile .i-ecr{stroke:#2020ff;stroke-width:1.6;fill:none}.qtile .i-ecrm{stroke:#8a91a0;stroke-width:.8}
.qtile .i-slab{fill:#f3eee4;stroke:#3d4250;stroke-width:.8}.qtile .i-lon{fill:#f6c27a;stroke:#7a4a10;stroke-width:.6}.qtile .i-steel{fill:#5d6474}.qtile .i-rail{fill:#8a91a0}
.qtile .i-tro{fill:#ebe5d8;stroke:#3d4250;stroke-width:.6}.qtile .i-bord{fill:#6e6e6e;stroke:#3d4250;stroke-width:.6}.qtile .i-gba{fill:#dcd5c7;stroke:#3d4250;stroke-width:.7}.qtile .i-rev{fill:#4a4e5a}.qtile .i-cc{fill:#f6c27a;stroke:#7a4a10;stroke-width:.7}.qtile .i-cor{fill:#6e6e6e;stroke:#1e1e1e;stroke-width:.6}
.qsubt{display:flex;align-items:center;gap:6px;margin:8px 0 6px;padding-bottom:6px;border-bottom:1px solid #ece8e0}
.qsubt button{display:flex;align-items:center;gap:7px;border:1px solid var(--border);background:#fff;border-radius:8px;padding:4px 12px 4px 6px;font:inherit;font-size:13px;color:var(--ink2);cursor:pointer}
.qsubt button i{width:20px;height:20px;border-radius:50%;border:1px solid var(--border);display:grid;place-items:center;font-style:normal;font-size:11px;color:var(--ink3)}
.qsubt button.on{border-color:var(--gold);background:var(--gold-bg);color:var(--ink)}.qsubt button.on i{background:var(--gold);border-color:var(--gold);color:#fff}
.qsubt span{margin-left:auto;font-size:12px;color:var(--ink3)}
.qfl3{display:flex;gap:14px;align-items:flex-end;flex-wrap:wrap}.qf3w{flex:0 0 auto;display:flex!important;gap:10px}.qf3w .qf{width:128px}.qchg{display:flex;gap:12px;flex-wrap:wrap}
.qgrp{border:1px solid #ece4cf;background:#fbf7ee;border-radius:9px;padding:4px 10px 6px}.qgrp>em{display:block;font-style:normal;font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--ink3);margin-bottom:3px}.qgrp>div{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.qchk{display:inline-flex;align-items:center;gap:5px;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12.5px;color:var(--ink);cursor:pointer;white-space:nowrap}.qchk input{position:absolute;opacity:0;pointer-events:none}.qchk i{width:15px;height:15px;border:1.4px solid var(--ink3);border-radius:3px;display:inline-grid;place-items:center;background:#fff}
.qchk input:checked+i{background:var(--gold);border-color:var(--gold)}.qchk input:checked+i::after{content:"";width:6px;height:3.5px;border:solid #fff;border-width:0 0 1.8px 1.8px;transform:translateY(-1px) rotate(-45deg)}.qchk input:focus-visible+i{outline:2px solid var(--gold-border)}
.qps{display:inline-flex;align-items:center;gap:6px;font-size:11px;color:var(--ink3)}.qps code{font-size:11.5px;color:var(--ink)}.qps .qi{width:70px;border:1px solid #e3dccb;border-radius:6px;padding:3px 6px;background:#fff}
.qwide{grid-column:1/-1}.qcts{display:flex;gap:10px;align-items:flex-start;margin:2px 0 0 26px;flex-wrap:nowrap}
.qct{border-collapse:collapse;font-size:10.5px;color:var(--ink2)}.qct caption{caption-side:top;text-align:left;font-family:"Times New Roman",serif;font-style:italic;font-size:15px;color:var(--ink);padding-bottom:2px}
.qct th,.qct td{border:1px solid #e6dfcc;padding:1px 5px;text-align:center;font-variant-numeric:tabular-nums}.qct thead th{background:#fbf7ee;font-weight:600;font-size:10.5px}.qct tbody th{background:#fbf7ee;font-weight:600}
.qct td.qsel{position:relative;font-weight:700;color:var(--ink)}.qct td.qsel::after{content:"";position:absolute;inset:0 2px;border:2px solid #c0392b;border-radius:50%}
.qair{display:grid;grid-template-columns:1fr 1fr;gap:6px 22px;padding:4px 2px}.qstep3{padding:6px 0 8px;border-bottom:1px dashed #ece4cf}.qstep3:nth-last-child(-n+1){border-bottom:0}
.qsl{display:flex;align-items:center;gap:8px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--gold);font-weight:700;margin-bottom:2px}.qsl i{font-style:normal;width:18px;height:18px;border-radius:50%;background:var(--gold);color:#fff;display:inline-grid;place-items:center;font-size:10.5px;letter-spacing:0}
.qair .katex-display{margin:.35em 0 .35em 26px;text-align:left}.qair .katex-display>.katex{text-align:left}.qair .katex{font-size:1.06em}
.qqf{flex:0 0 auto;display:flex!important;gap:10px}.qqf .qf{width:150px}.qqbar{display:flex;align-items:center;gap:18px;margin-top:10px;padding:8px 12px;border:1px solid #ece4cf;border-radius:12px;font-size:13px;color:var(--ink2)}.qqbar b{color:var(--ink);font-size:15px}
.qqbtn{border:1px solid var(--gold);background:var(--gold);color:#fff;border-radius:9px;padding:7px 14px;font:inherit;font-weight:600;cursor:pointer}.qqbtn:hover{filter:brightness(1.06)}
.qsheet{position:relative}.qmodal{position:absolute;inset:-6px -6px auto -6px;min-height:calc(100% + 12px);z-index:30;background:rgba(30,28,22,.28);display:flex;align-items:flex-start;justify-content:center;border-radius:14px}
.qmbox{background:#fff;border:1px solid var(--gold-border);border-radius:12px;box-shadow:0 18px 50px rgba(0,0,0,.25);width:calc(100% - 20px);margin-top:8px;max-height:calc(100vh - 185px);display:flex;flex-direction:column}.qmbody .qtab td,.qmbody .qtab th{padding-top:1px!important;padding-bottom:1px!important;font-size:11.5px}.qmbody .qtab .qi{font-size:11.5px;height:17px;padding-top:0;padding-bottom:0;line-height:17px}.qmbody .qtab tr{height:19px}.qmtop .qf .qi{padding-top:4px;padding-bottom:4px}
.qmh{display:flex;align-items:center;justify-content:space-between;padding:8px 14px;border-bottom:1px solid #ece4cf}.qmh b{font-size:13px;letter-spacing:.06em;color:var(--ink)}
.qmx{border:0;background:none;font-size:22px;line-height:1;cursor:pointer;color:var(--ink3)}.qmx:hover{color:var(--ink)}.qmtop{padding:6px 14px 2px}.qmbody{overflow:auto;padding:0 12px 10px}
.qbot{display:grid;grid-template-columns:1fr;gap:12px;align-items:stretch}
.qfs{border:1px solid #ece4cf;border-radius:12px;padding:4px 12px 10px;margin:0;min-width:0}.qsymc{margin-left:14px;border:1px solid var(--gold-border);background:#fff;border-radius:7px;padding:2px 10px 2px 6px;font:inherit;font-size:11px;letter-spacing:0;text-transform:none;color:var(--ink2);cursor:pointer;display:inline-flex;align-items:center;gap:6px;vertical-align:middle}
.qsymc.qsyme{margin:0 0 2px;justify-content:center;font-size:10.5px;padding:2px 4px}.qsymc i{width:12px;height:12px;border:1.3px solid var(--ink3);border-radius:3px;display:inline-grid;place-items:center}.qsymc.on{background:var(--gold-bg);border-color:var(--gold)}.qsymc.on i{background:var(--gold);border-color:var(--gold)}.qsymc.on i::after{content:"";width:5px;height:3px;border:solid #fff;border-width:0 0 1.6px 1.6px;transform:translateY(-1px) rotate(-45deg)}
.qfs legend{font-size:10.5px;letter-spacing:.16em;color:var(--gold);text-transform:uppercase;padding:0 6px;font-weight:600}
.qres{background:#fdf8ee}.qres .qtiles{margin-top:2px}.qres .qtiles div{padding:4px 10px}.qres .qtiles b{font-size:16px}
.qfields{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px 10px}
.qf{display:flex;flex-direction:column;gap:2px;min-width:0}.qf>span{font-size:11px;color:var(--ink3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.qf code{font-family:ui-monospace,Consolas,monospace;font-size:10.5px;color:var(--ink2);margin-right:5px;letter-spacing:.02em}.qf em{font-style:normal;margin-left:4px;color:#b3ad9f}
.qf .qi{border:1px solid #e4dccb;border-radius:7px;height:30px;padding:0 10px;text-align:left;font-size:14px;background:#fff}.qf .qi:focus{border-color:var(--gold);background:#fffdf7}
.qf.off .qi{color:#c9c3b6;background:#faf8f3}.qf .qi.qcalc{color:#18191f;background:#f7f5f0;border-style:dashed;cursor:default}
@media(max-width:1200px){.qtop,.qbot{grid-template-columns:1fr}.qv,.qcp{grid-template-columns:1fr}.qcards{grid-template-columns:1fr 1fr}}
@media(max-width:760px){.qsheet{padding:8px;overflow-x:auto}.qg{min-width:720px}}
@media print{#print .qtab{font-size:8.2pt}#print .qtab td,#print .qtab th{height:auto;padding:1pt 3pt}#print .qv{grid-template-columns:1fr 1fr;gap:8pt}#print .qv3{grid-column:1/-1}#print .qx,#print .qadd,#print .qnote{display:none}#print .qbreak{page-break-before:always}#print .qdraw{border:0;padding:0}#print .qdraw svg{max-height:62mm}}`;

/* ── coupe importée (DXF) : polylignes fermées (LWPOLYLINE, POLYLINE R12, arcs par bulge) et cercles ; évidements détectés par inclusion ── */
function readDXF(txt) {
  const L = txt.split(/\r?\n/), ents = []; let ins = 0, inEnt = false, e = null, poly = null;
  for (let i = 0; i + 1 < L.length; i += 2) {
    const c = +L[i].trim(), v = L[i + 1].trim();
    if (c === 9 && v === "$INSUNITS") { for (let k = i + 2; k + 1 < L.length && k < i + 8; k += 2) if (+L[k].trim() === 70) { ins = +L[k + 1]; break; } }
    if (c === 2 && v === "ENTITIES") inEnt = true;
    if (!inEnt) continue;
    if (c === 0) {
      if (e && e.t === "LWPOLYLINE") ents.push(e);
      if (e && e.t === "CIRCLE") ents.push(e);
      if (v === "VERTEX" && poly) { e = { t: "VERTEX", p: poly }; continue; }
      if (v === "SEQEND" && poly) { ents.push(poly); poly = null; e = null; continue; }
      e = { t: v, layer: "0", pts: [], closed: false };
      if (v === "POLYLINE") { poly = e; e = { t: "POLYHEAD", p: poly }; }
      if (v === "ENDSEC") inEnt = false;
      continue;
    }
    if (!e) continue;
    if (e.t === "LWPOLYLINE") { if (c === 8) e.layer = v; if (c === 70) e.closed = !!(+v & 1); if (c === 10) e.pts.push([+v, 0, 0]); if (c === 20 && e.pts.length) e.pts[e.pts.length - 1][1] = +v; if (c === 42 && e.pts.length) e.pts[e.pts.length - 1][2] = +v; }
    else if (e.t === "POLYHEAD") { if (c === 8) e.p.layer = v; if (c === 70) e.p.closed = !!(+v & 1); }
    else if (e.t === "VERTEX") { if (c === 10) e.p.pts.push([+v, 0, 0]); if (c === 20) e.p.pts[e.p.pts.length - 1][1] = +v; if (c === 42) e.p.pts[e.p.pts.length - 1][2] = +v; }
    else if (e.t === "CIRCLE") { if (c === 8) e.layer = v; if (c === 10) e.cx = +v; if (c === 20) e.cy = +v; if (c === 40) e.r = +v; }
  }
  const out = [];
  for (const en of ents) {
    if (en.t === "CIRCLE" && en.r > 0) { const p = []; for (let k = 0; k < 32; k++) { const a = k * Math.PI / 16; p.push([en.cx + en.r * Math.cos(a), en.cy + en.r * Math.sin(a)]); } out.push({ layer: en.layer, pts: p }); continue; }
    const P = en.pts; if (!P || P.length < 3) continue;
    const first = P[0], last = P[P.length - 1], closed = en.closed || Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-6;
    if (!closed) continue;
    const pts = [];
    P.forEach((a, k) => { const b = P[(k + 1) % P.length]; pts.push([a[0], a[1]]); const bu = a[2];
      if (bu && Math.hypot(b[0] - a[0], b[1] - a[1]) > 1e-9) { const th = 4 * Math.atan(bu), d = Math.hypot(b[0] - a[0], b[1] - a[1]), r = d / (2 * Math.sin(th / 2)), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, h = r * Math.cos(th / 2), nx = -(b[1] - a[1]) / d, ny = (b[0] - a[0]) / d, cx = mx + nx * h, cy = my + ny * h, a0 = Math.atan2(a[1] - cy, a[0] - cx), n = 12;
        for (let s = 1; s < n; s++) { const t = a0 + th * s / n; pts.push([cx + Math.abs(r) * Math.cos(t) * Math.sign(r) * Math.sign(r), cy + Math.abs(r) * Math.sin(t)]); } } });
    if (Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 1e-9) pts.pop();
    out.push({ layer: en.layer, pts });
  }
  return { polys: out, ins };
}
const inPoly = (p, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) c = !c; } return c; };
function dxfSection(raw, layer, unit) {
  const k = { m: 1, cm: 0.01, mm: 0.001 }[unit] || 1, ps = raw.polys.filter(p => !layer || layer === "*" || p.layer === layer).map(p => p.pts.map(([x, y]) => [x * k, y * k]));
  if (!ps.length) return null;
  ps.sort((a, b) => areaOf(b) - areaOf(a));
  const outer = [], holes = [];
  ps.forEach(p => { const host = outer.find(o => inPoly(p[0], o) && areaOf(o) > areaOf(p)); (host ? holes : outer).push(p); });
  const all = outer.flat(), x0 = Math.min(...all.map(p => p[0])), y1 = Math.max(...all.map(p => p[1]));
  const sh = p => p.map(([x, y]) => [x - x0, y - y1]);
  return { polys: outer.map(sh), holes: holes.map(sh), B: Math.max(...all.map(p => p[0])) - x0, h: y1 - Math.min(...all.map(p => p[1])) };
}
const guessUnit = (raw) => { const u = { 4: "mm", 5: "cm", 6: "m" }[raw.ins]; if (u) return u; const xs = raw.polys.flatMap(p => p.pts.map(q => q[0])), w = Math.max(...xs) - Math.min(...xs); return w > 2000 ? "mm" : w > 60 ? "cm" : "m"; };
/* caractéristiques de section (repère : y = 0 au dessus, vers le haut) */
function sectProps(polys, holes) {
  let A = 0, Sx = 0, Ix = 0;
  const acc = (pts, sg) => { for (let i = 0; i < pts.length; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length], c = x1 * y2 - x2 * y1, s = sg * Math.sign(areaSigned(pts)) ;
      A += s * c / 2; Sx += s * (y1 + y2) * c / 6; Ix += s * (y1 * y1 + y1 * y2 + y2 * y2) * c / 12; } };
  polys.forEach(p => acc(p, 1)); holes.forEach(p => acc(p, -1));
  const yG = A ? Sx / A : 0; return { A, v: -yG, IG: Ix - A * yG * yG };
}
const areaSigned = pts => pts.reduce((t, p, i) => { const q = pts[(i + 1) % pts.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
/* ── poignées de saisie sur le dessin de la structure porteuse ── */
function handlesOf(st) {
  const D = st.deck, v = t => nb(t) ?? 0, B = max(v(D.B), 1), hh = max(v(D.hh), 0.05), hp = max(v(D.hp), 0), h = hh + (st.type === "psid" ? 0 : hp), H = [];
  if (st.type === "dxf") return H;
  H.push({ k: "B", c: "B", x: B, y: -hh / 2, dir: "x", set: (x) => D.B = String(+max(x, 2).toFixed(2)) });
  if (st.type === "psid") { H.push({ k: "hh", c: "EDAL", x: B / 2, y: -h, dir: "y", set: (x, y) => D.hh = String(+max(-y, 0.2).toFixed(2)) }); return H; }
  const xs = deckPolys(st).xs, gx = xs.length > 1 ? (xs[0] + xs[1]) / 2 : B / 2;
  H.push({ k: "hh", c: "HHOUR", x: gx, y: -hh, dir: "y", set: (x, y) => D.hh = String(+Math.min(max(-y, 0.12), 0.6).toFixed(2)) });
  H.push({ k: "hp", c: "HPOUT", x: xs[0], y: -h, dir: "y", set: (x, y) => D.hp = String(+max(-y - v(D.hh), 0.3).toFixed(2)) });
  if (st.type === "vipp" && xs.length) {
    H.push({ k: "eg", c: "EEXTG", x: xs[0], y: -(hh + hp * 0.45), dir: "x", set: (x) => D.eg = String(+Math.min(max(x, 0.3), B / 2).toFixed(2)) });
    H.push({ k: "ed", c: "EEXTD", x: xs[xs.length - 1], y: -(hh + hp * 0.45), dir: "x", set: (x) => D.ed = String(+Math.min(max(B - x, 0.3), B / 2).toFixed(2)) }); }
  return H;
}
function attachHandles(box, st, onMove, onEnd) {
  const svg = box.querySelector("svg"); if (!svg) return;
  const p0 = svg.querySelector('path[data-l="hachD"]'); if (!p0) return;
  const n = (p0.getAttribute("d").match(/-?\d+(\.\d+)?/g) || []).map(Number); if (n.length < 4) return;
  const B = max(nb(st.deck.B) ?? 1, 1), ox = n[0], oy = n[1], sx = (n[2] - n[0]) / B;
  const g = document.createElementNS("http://www.w3.org/2000/svg", "g"); g.setAttribute("class", "qhd");
  handlesOf(st).forEach(hd => { const c = document.createElementNS("http://www.w3.org/2000/svg", "circle");
    c.setAttribute("cx", ox + hd.x * sx); c.setAttribute("cy", oy - hd.y * sx); c.setAttribute("r", 8); c.dataset.h = hd.k; c.setAttribute("class", "qh qh-" + hd.dir);
    const t = document.createElementNS("http://www.w3.org/2000/svg", "title"); t.textContent = hd.c + " — glisser pour modifier"; c.appendChild(t); g.appendChild(c); });
  svg.appendChild(g);
  g.addEventListener("pointerdown", e => { const c = e.target.closest("circle[data-h]"); if (!c) return; e.preventDefault(); const key = c.dataset.h;
    const mv = ev => { const s2 = box.querySelector("svg"), q = s2 && s2.querySelector('path[data-l="hachD"]'); if (!q) return;
        const m = (q.getAttribute("d").match(/-?\d+(\.\d+)?/g) || []).map(Number), B2 = max(nb(st.deck.B) ?? 1, 1), sx2 = (m[2] - m[0]) / B2, pt = s2.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
        const loc = pt.matrixTransform(s2.getScreenCTM().inverse()), x = (loc.x - m[0]) / sx2, y = -(loc.y - m[1]) / sx2, hd = handlesOf(st).find(h => h.k === key); if (!hd) return;
        hd.set(x, y); onMove(); },
      up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); onEnd(); };
    addEventListener("pointermove", mv); addEventListener("pointerup", up); });
}
/* ── section dessinée : éditeur de contours (sommets aimantés à la grille, évidements) ── */
const DRW = st => st.draw || (st.draw = { cs: [], grid: "0.05", sel: null, mode: "edit" });
function drawFromType(st) { const t = Object.assign({}, st, { type: st.type === "draw" || st.type === "dxf" ? "vipp" : st.type }), DK = deckPolys(t), r3 = q => [+q[0].toFixed(3), +q[1].toFixed(3)];
  if (DK.xs.length) {   // hourdis + poutres → un seul contour extérieur (parcours : dessus, rive droite, poutres de droite à gauche)
    const [H, ...bm] = DK.polys, B = DK.B, hh = -H[2][1], o = [[0, 0], [B, 0], [B, -hh]];
    bm.slice().reverse().forEach(q => { o.push([q[1][0], -hh]); for (let k = 2; k <= 11; k++) o.push(q[k]); o.push([q[0][0], -hh]); });
    o.push([0, -hh]); return [{ pts: o.filter((q, k) => !k || Math.hypot(q[0] - o[k - 1][0], q[1] - o[k - 1][1]) > 1e-6).map(r3), hole: false }].concat(DK.holes.map(p => ({ pts: p.map(r3), hole: true }))); }
  return DK.polys.map(p => ({ pts: p.map(q => [+q[0].toFixed(3), +q[1].toFixed(3)]), hole: false })).concat(DK.holes.map(p => ({ pts: p.map(q => [+q[0].toFixed(3), +q[1].toFixed(3)]), hole: true }))); }
function drawSec(st) { const d = DRW(st), sol = d.cs.filter(c => !c.hole && c.pts.length > 2), hol = d.cs.filter(c => c.hole && c.pts.length > 2);
  if (!sol.length) return { polys: [], holes: [], B: 0, h: 0 };
  const all = sol.flatMap(c => c.pts), x0 = Math.min(...all.map(p => p[0])), y1 = Math.max(...all.map(p => p[1])), sh = c => c.pts.map(([x, y]) => [x - x0, y - y1]);
  return { polys: sol.map(sh), holes: hol.map(sh), B: Math.max(...all.map(p => p[0])) - x0, h: y1 - Math.min(...all.map(p => p[1])) }; }
function editorSVG(st) {
  const d = DRW(st), g = nb(d.grid) || 0.05, pts = d.cs.flatMap(c => c.pts).concat(d.cur || []);
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), m = 0.6;
  const x0 = (pts.length ? Math.min(...xs) : 0) - m, x1 = (pts.length ? Math.max(...xs) : 10) + m, y0 = (pts.length ? Math.min(...ys) : -2) - m, y1 = (pts.length ? Math.max(...ys) : 0) + m;
  const W = x1 - x0, H = y1 - y0, u = W / 900, r = 5.5 * u;
  let s = "";
  const gs = W / g > 110 ? Math.ceil(W / 110 / g) * g : g;   // pas de grille affiché
  for (let x = Math.ceil(x0 / gs) * gs; x <= x1; x += gs) s += `<line x1="${x}" y1="${-y1}" x2="${x}" y2="${-y0}" class="eg${Math.abs(x / 1 - Math.round(x)) < 1e-6 ? " egm" : ""}"/>`;
  for (let y = Math.ceil(y0 / gs) * gs; y <= y1; y += gs) s += `<line x1="${x0}" y1="${-y}" x2="${x1}" y2="${-y}" class="eg${Math.abs(y - Math.round(y)) < 1e-6 ? " egm" : ""}"/>`;
  s += `<line x1="${x0}" y1="0" x2="${x1}" y2="0" class="eax"/><line x1="0" y1="${-y1}" x2="0" y2="${-y0}" class="eax"/>`;
  d.cs.forEach((c, ci) => { const P = c.pts.map(p => `${p[0]},${-p[1]}`).join(" ");
    s += `<polygon points="${P}" class="ec${c.hole ? " eh" : ""}${d.selC === ci ? " es" : ""}" data-c="${ci}"/>`;
    c.pts.forEach((p, k) => { const q = c.pts[(k + 1) % c.pts.length]; s += `<line x1="${p[0]}" y1="${-p[1]}" x2="${q[0]}" y2="${-q[1]}" class="ee" data-e="${ci}:${k}" style="stroke-width:${10 * u}"/>`; }); });
  if (d.cur && d.cur.length) s += `<polyline points="${d.cur.map(p => `${p[0]},${-p[1]}`).join(" ")}" class="ecur"/>`;
  d.cs.forEach((c, ci) => c.pts.forEach((p, k) => { const on = d.sel && d.sel[0] === ci && d.sel[1] === k; s += `<circle cx="${p[0]}" cy="${-p[1]}" r="${on ? r * 1.35 : r}" class="ev${on ? " evs" : ""}" data-v="${ci}:${k}"/>`; }));
  (d.cur || []).forEach((p, k) => s += `<circle cx="${p[0]}" cy="${-p[1]}" r="${r}" class="ev evc"${k === 0 ? ' data-first="1"' : ""}/>`);
  return `<svg class="qed" viewBox="${x0} ${-y1} ${W} ${H}" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg" style="--u:${u}">${s}<circle class="ecursor" r="${r * 0.8}" cx="-999" cy="-999"/></svg>`;
}
function tabDraw(st, X, R) {
  const d = DRW(st), sel = d.sel && d.cs[d.sel[0]] ? d.cs[d.sel[0]].pts[d.sel[1]] : null, so = structOf(st), sc = drawSec(st);
  const TY = { vipp: "Poutres VIPP", ppba: "Poutres PPBA", psida: "Dalle PSIDA", psidp: "Dalle PSIDP", draw: "Section dessinée" };
  const mode = d.mode || "edit", btn = (k, l, on) => `<button type="button" data-ed="${k}" class="qedb${on ? " on" : ""}">${l}</button>`;
  const tools = `<div class="qedt">${btn("edit", "Modifier", mode === "edit")}${btn("add", "+ Contour béton", mode === "add")}${btn("hole", "+ Évidement", mode === "hole")}${btn("delv", "Supprimer le sommet")}${btn("delc", "Supprimer le contour")}${btn("reset", "Repartir du type…")}
    <span class="qedg">Grille <select data-edg="1">${["0.01", "0.05", "0.10", "0.25"].map(v => `<option value="${v}"${d.grid === v ? " selected" : ""}>${fmt(+v, 2)} m</option>`).join("")}</select></span></div>`;
  const help = mode === "edit" ? "Glisse un sommet pour le déplacer · clique sur une arête pour ajouter un sommet · clic sur un sommet : le sélectionner (coordonnées ci-dessous, touche Suppr pour l'effacer)."
    : "Clique les sommets du contour" + (mode === "hole" ? " de l'évidement" : "") + " (aimantés à la grille) · clique sur le premier point ou appuie sur Entrée pour fermer · Échap pour annuler.";
  const f = [fbox("", "TYPE", "Type de tablier", "", `<select class="qi qs" data-ty="1">${Object.entries(TY).filter(([k]) => k !== "dxf" || st.dxf).map(([k, l]) => `<option value="${k}"${k === "draw" ? " selected" : ""}>${l}</option>`).join("")}</select>`),
    fbox("", "X", "Sommet sélectionné : x", "m", sel ? `<input class="qi" data-edx="0" value="${sel[0]}">` : `<input class="qi qcalc" value="—" readonly tabindex="-1">`),
    fbox("", "Y", "Sommet sélectionné : y", "m", sel ? `<input class="qi" data-edx="1" value="${sel[1]}">` : `<input class="qi qcalc" value="—" readonly tabindex="-1">`),
    fbox("", "B", "Largeur (du dessin)", "m", `<input class="qi qcalc" value="${fmt(sc.B, 3)}" readonly tabindex="-1">`), fbox("", "H", "Hauteur (du dessin)", "m", `<input class="qi qcalc" value="${fmt(sc.h, 3)}" readonly tabindex="-1">`),
    fbox("deck.gb", "γb", "Poids volumique du béton", "t/m³", IN("deck.gb", String(so.gb)))].join("");
  return `<div class="qs1"><section class="qpan"><h4>Structure porteuse — dessin de la section</h4>${tools}<div class="qfig qedbox" id="qed">${editorSVG(st)}</div><p class="qnote qedh">${help}</p></section>
    <section class="qpan qres1"><h4>Caractéristiques de la section</h4><div id="qsum">${sumStruct(st)}</div></section></div>
    <fieldset class="qfs"><legend>Section dessinée</legend><div class="qfields">${f}</div></fieldset>`;
}
function bindEditor(el, st, save_, rerender) {
  const box = el.querySelector("#qed"); if (!box) return; const d = DRW(st);
  const snap = v => { const g = nb(d.grid) || 0.05; return +(Math.round(v / g) * g).toFixed(4); };
  const loc = ev => { const sv = box.querySelector("svg"), pt = sv.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY; const q = pt.matrixTransform(sv.getScreenCTM().inverse()); return [q.x, -q.y]; };
  const redraw = (full) => { if (full) { save_(); rerender(); return; } box.innerHTML = editorSVG(st); el.querySelector("#qsum").innerHTML = sumStruct(st); };
  let drag = null;
  box.onpointerdown = ev => { const t = ev.target, [x, y] = loc(ev), p = [snap(x), snap(y)];
    if (d.mode === "add" || d.mode === "hole") { d.cur = d.cur || [];
      if (t.dataset.first && d.cur.length >= 3) { d.cs.push({ pts: d.cur, hole: d.mode === "hole" }); d.cur = null; d.mode = "edit"; redraw(true); return; }
      const l = d.cur[d.cur.length - 1]; if (!l || l[0] !== p[0] || l[1] !== p[1]) d.cur.push(p); redraw(); return; }
    if (t.dataset.v) { const [ci, k] = t.dataset.v.split(":").map(Number); d.sel = [ci, k]; d.selC = ci; drag = { ci, k, moved: false }; box.setPointerCapture(ev.pointerId); redraw(); return; }
    if (t.dataset.e) { const [ci, k] = t.dataset.e.split(":").map(Number); d.cs[ci].pts.splice(k + 1, 0, p); d.sel = [ci, k + 1]; d.selC = ci; drag = { ci, k: k + 1, moved: true }; box.setPointerCapture(ev.pointerId); redraw(); return; }
    if (t.dataset.c) { d.selC = +t.dataset.c; d.sel = null; redraw(true); return; }
    d.sel = null; d.selC = null; redraw(true); };
  box.onpointermove = ev => { const [x, y] = loc(ev), p = [snap(x), snap(y)], cu = box.querySelector(".ecursor"); if (cu) { cu.setAttribute("cx", p[0]); cu.setAttribute("cy", -p[1]); }
    if (!drag) return; const P = d.cs[drag.ci].pts[drag.k]; if (P[0] === p[0] && P[1] === p[1]) return; P[0] = p[0]; P[1] = p[1]; drag.moved = true;
    cancelAnimationFrame(box._raf); box._raf = requestAnimationFrame(() => redraw()); };
  box.onpointerup = () => { if (drag) { drag = null; redraw(true); } };
  el.onkeydown = ev => { if (st.tab !== "s" || st.type !== "draw" || /INPUT|SELECT/.test(document.activeElement.tagName)) return;
    if (ev.key === "Escape" && d.cur) { d.cur = null; d.mode = "edit"; redraw(true); }
    if (ev.key === "Enter" && d.cur && d.cur.length >= 3) { d.cs.push({ pts: d.cur, hole: d.mode === "hole" }); d.cur = null; d.mode = "edit"; redraw(true); }
    if ((ev.key === "Delete" || ev.key === "Backspace") && d.sel) { const c = d.cs[d.sel[0]]; if (c.pts.length > 3) { c.pts.splice(d.sel[1], 1); d.sel = null; redraw(true); } ev.preventDefault(); } };
  if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "-1");
}
/* ════════ Étapes 1, 3, 4, 5 : structure, largeurs et classe, schéma statique, résultats (Fascicule 61 titre II) ════════
   moteur : outils/js/poutres-continues.js (BA.poutre) et outils/js/charges.js (BA.charges) du site — kN, m */
const ENG = () => (root.BA && root.BA.poutre && root.BA.charges) ? { PT: root.BA.poutre, CH: root.BA.charges } : null;
const KX = (tex, d) => root.katex ? root.katex.renderToString(tex, { throwOnError: false, displayMode: !!d }) : tex;
const CHG = [["AL", "A(l)"], ["BC", "Bc"], ["BT", "Bt"], ["MC80", "Mc80"], ["MC120", "Mc120"], ["ME80", "Me80"], ["ME120", "Me120"], ["CD", "Convoi D"], ["CE", "Convoi E"]];
const LT = st => { const o = Object.assign({ eg: "", ed: "", cl: "auto", mc: "0", qtr: "1.5" }, st.lt || {});
  o.ch = Object.assign({ AL: "1", BC: "1", BT: "1", MC80: "0", MC120: o.mc === "1" ? "1" : "0", ME80: "0", ME120: "0", CD: "0", CE: "0" }, (st.lt || {}).ch || {});
  if (o.ps == null) o.ps = String(+((nb(o.qtr) ?? 1.5) / 10).toFixed(3)); if (o.tg == null) o.tg = "1"; if (o.td == null) o.td = "1"; return o; };
function classeOf(st, X) {
  const v = t => nb(t) ?? 0, lt = LT(st), B = v(st.deck.B), rg = X.G.lc, rd = X.D.lc, Lr = max(B - rg - rd, 0);
  const band = S => S.tr !== "1" && S.ret !== "none" ? 0.5 : 0;   // bande de 0,50 m le long d'un dispositif de retenue bordant la chaussée
  const eg = nb(lt.eg) ?? band(st.g), ed = nb(lt.ed) ?? band(st.d), Lch = max(Lr - eg - ed, 0);
  const clA = Lr >= 7 ? 1 : Lr > 5.5 ? 2 : 3, cl = lt.cl === "auto" ? clA : +lt.cl;
  const nv = Lch >= 5 && Lch < 6 ? 2 : max(1, Math.floor(Lch / 3)), V = nv ? Lch / nv : 0, V0 = { 1: 3.5, 2: 3.0, 3: 2.75 }[cl], a2 = V > 0 ? V0 / V : 1;
  const E_ = ENG(), a1 = E_ ? E_.CH.a1F61(cl, nv) : 1, bc = E_ ? E_.CH.bcF61(cl, nv) : 1, bt = E_ ? E_.CH.btF61(cl) : 0;
  const trW = (S, w, on) => S.tr === "1" && on !== "0" ? w : 0, wtr = trW(st.g, rg, lt.tg) + trW(st.d, rd, lt.td);
  return { B, rg, rd, Lr, eg, ed, Lch, clA, cl, nv, V, V0, a2, a1, bc, bt, wtr, egAuto: nb(lt.eg) === null, edAuto: nb(lt.ed) === null };
}
const STAT = st => Object.assign({ L: "20", mode: "iso", mods: "", biais: "100" }, st.stat || {});
function statOf(st) {
  const S0 = STAT(st), L = String(S0.L).split(/[\s;+/]+/).map(t => nb(t)).filter(x => x > 0);
  const n = L.length; let groups = [];
  if (S0.mode === "cont") groups = [n];
  else if (S0.mode === "mod") { const g = String(S0.mods).split(/[\s;+,/]+/).map(t => Math.round(nb(t) || 0)).filter(x => x > 0); let k = 0; for (const x of g) { if (k >= n) break; groups.push(Math.min(x, n - k)); k += x; } if (k < n) groups.push(n - k); }
  else groups = L.map(() => 1);
  return { L, n, groups, mode: S0.mode };
}
const apName = (k, n) => k === 0 ? "C0" : k === n ? "C1" : "P" + k;
function resultsOf(st, X, R) {
  const E_ = ENG(), so = structOf(st), CL = classeOf(st, X), SG = statOf(st), lt = LT(st);
  const PL = ppLoads(st), qs = { p: R.tD.p, mn: R.tD.mn, mx: R.tD.mx }, g0 = PL.q0, gP = g0 + qs.p;   // t/ml (section courante)
  if (!E_ || !SG.n) return { so, CL, SG, qs, err: !E_ ? "Moteur de calcul non chargé." : "Saisis au moins une portée." };
  const { PT } = E_, mods = CHG.map(c => c[0]).filter(k => lt.ch[k] === "1" && !(k === "BT" && !(CL.bt > 0)));
  const cfg = { classe: CL.cl, Lch: CL.Lch, g: gP * 10, nCamBc: 2, nmc: 1 };   // δ : G de chaque travée recalculé ci-dessous avec le poids réel
  const lines = [], spans = [], GR = []; let k0 = 0;
  for (const ng of SG.groups) {
    const Ls = SG.L.slice(k0, k0 + ng), S = PT.build({ E: 30000, ns: 10, travees: Ls.map(L => ({ L, Ig: 1 })), appuis: Ls.concat([0]).map(() => ({ type: "simple" })) });
    const fx = q => PT.fixe(S, [{ type: "q", a: S.x0, b: S.xn, q: q * 10 }]).appuis.map(a => a.R / 10);
    const RG = PT.fixe(S, Ls.flatMap((L, i) => spanLoads(PL, L, Ls.slice(0, i).reduce((a, b) => a + b, 0)))).appuis.map(a => a.R / 10), RQp = fx(qs.p), RQn = fx(qs.mn), RQx = fx(qs.mx), gm = Ls.reduce((t, L) => { const W = spanWeight(PL, L); return t + W.g0L + W.ame + W.about + W.ent + qs.p * L; }, 0) / Ls.reduce((a, b) => a + b, 0), MB = PT.mobile(S, Object.assign({}, cfg, { g: gm * 10 }), mods), LI = PT.lignes(S);
    const MBn = {}; ["AL", "BC", "BT"].filter(k => mods.includes(k)).forEach(k => { MBn[k] = []; for (let n = 1; n <= max(1, CL.nv); n++) MBn[k][n] = PT.mobile(S, Object.assign({}, cfg, { g: gm * 10, nv: n }), [k]).res[k]; });   // 1 à n voies chargées : on garde la plus défavorable
    const co = MB.co, wq = (+(nb(lt.ps) ?? 0.15)) * 10 * CL.wtr;
    S.app.forEach((a, j) => { const gk = k0 + j, side = SG.groups.length > 1 && gk > 0 && gk < SG.n ? (j === 0 ? " d" : j === Ls.length ? " g" : "") : "";
      const et = wq > 0 ? PT.envRepartie(LI.app[j].R, wq) : null, trv = et ? et.max.v / 10 : 0, trn = et ? Math.min(0, et.min.v / 10) : 0, q = {}, qn = {}, ar = {}, off = SG.L.slice(0, k0).reduce((a, b) => a + b, 0), Lg = Ls.reduce((a, b) => a + b, 0);
      const nvG = {}; mods.forEach(m => { let Rr = MB.res[m].app[j].R, nx = CL.nv, nn = CL.nv, Rx = Rr, Rn = Rr;
        if (MBn[m]) MBn[m].forEach((r, n) => { if (!r) return; const R_ = r.app[j].R; if (R_.max > Rx.max + 1e-9 || Rx === Rr && n === 1) { Rx = R_; nx = n; } if (R_.min < Rn.min - 1e-9 || Rn === Rr && n === 1) { Rn = R_; nn = n; } });
        q[m] = Rx.max / 10; qn[m] = Math.min(0, Rn.min / 10); ar[m] = [Rn.min < 0 ? Rn.aMin : null, Rx.aMax]; nvG[m] = [nn, nx]; });
      const LR = LI.app[j].R, il = []; for (let t = 0; t <= 240; t++) { const xx = Lg * t / 240; il.push([xx, LR.at(xx, 0)]); }
      const full = qq => ({ pts: [], ivs: [[0, Lg, qq]] }); ar.G = [full(gm * 10), full(gm * 10)]; ar.QS = [full(qs.mn * 10), full(qs.mx * 10)]; if (et) ar.TR = [et.min.v < 0 ? et.min.arr : null, et.max.arr];
      lines.push({ name: apName(gk, SG.n) + side, x: Ls.slice(0, j).reduce((a, b) => a + b, 0) + SG.L.slice(0, k0).reduce((a, b) => a + b, 0), side: side.trim(), off, ar, il, Lg, nvG, G: RG[j], Qp: RQp[j], Qn: RQn[j], Qx: RQx[j], q, qn, tr: trv, trn }); });
    Ls.forEach((L, i) => { const ax = [{ d: 0, P: 6 }, { d: 4.5, P: 12 }, { d: 6, P: 12 }, { d: 10.5, P: 6 }, { d: 15, P: 12 }, { d: 16.5, P: 12 }], mx = (a, L) => Math.max(...a.map(x => a.filter(y => y.d >= x.d - 1e-9 && y.d <= x.d + L + 1e-9).reduce((t, y) => t + y.P, 0)));
      const W = spanWeight(PL, L), G = W.g0L + W.ame + W.about + W.ent + qs.p * L, SBc = co.bc * co.nf * mx(ax, L), SBt = co.bt * co.nt * mx([{ d: 0, P: 16 }, { d: 1.35, P: 16 }], L);
      spans.push({ i: k0 + i, L, W, G, SBc, dBc: co.deltas.BC[i], SBt, dBt: co.deltas.BT[i], dMc: co.deltas.MC120[i], d: { MC80: co.deltas.MC80[i], MC120: co.deltas.MC120[i], ME80: co.deltas.ME80 ? co.deltas.ME80[i] : 1, ME120: co.deltas.ME120 ? co.deltas.ME120[i] : 1 } }); });
    GR.push({ S, LI, gm, Ls, k0, wq, Lg: Ls.reduce((a, b) => a + b, 0), off: SG.L.slice(0, k0).reduce((a, b) => a + b, 0) });
    cfg._co = co; k0 += ng;
  }
  /* appui à deux lignes d'appareils (travées indépendantes ou modules) : réaction globale g + d, les charges parcourant les deux travées voisines */
  for (let gi = 0; gi + 1 < GR.length; gi++) { const A = GR[gi], Bq = GR[gi + 1], jL = A.Ls.length, liA = A.LI.app[jL].R, liB = Bq.LI.app[0].R, Xs = [], YL = [], YR = [];
    const nA = 120 * A.Ls.length, nB = 120 * Bq.Ls.length;
    /* modèle : les deux abouts (longueur ab) séparés par le vide jt, reliés par un élément d'inertie quasi nulle : la ligne d'influence de la pile est celle de chaque travée prolongée sur son about, nulle dans le vide */
    const ab = ABT(st), jt = JNT(st), e = 2 * ab + jt, sA = (liA.at(A.Lg, 0) - liA.at(A.Lg - 0.05, 0)) / 0.05, sB = (liB.at(0.05, 0) - liB.at(0, 0)) / 0.05, push = (x, l, r) => { Xs.push(x); YL.push(l); YR.push(r); };
    for (let t = 0; t <= nA; t++) { const x = A.Lg * t / nA; push(x, liA.at(x, t === nA ? 1 : 0), liA.at(x, t === nA ? 1 : 0)); }
    const yA = liA.at(A.Lg, 1) + sA * ab, yB = liB.at(0, 1) - sB * ab;
    if (ab > 1e-6) push(A.Lg + ab, yA, jt > 1e-6 ? 0 : yB); if (jt > 1e-6) push(A.Lg + ab + jt, 0, yB);
    for (let t = 0; t <= nB; t++) { const x = Bq.Lg * t / nB; if (t === 0 && ab < 1e-6 && jt < 1e-6) continue; push(A.Lg + e + x, liB.at(x, t === 0 ? 1 : 0), liB.at(x, t === 0 ? 1 : 0)); }
    const li = PT.makeLI(Float64Array.from(Xs), Float64Array.from(YL), Float64Array.from(YR)), Lt2 = A.Lg + e + Bq.Lg;
    const lg = lines.find(l => l.name === apName(Bq.k0, SG.n) + " g"), ld = lines.find(l => l.name === apName(Bq.k0, SG.n) + " d"); if (!lg || !ld) continue;
    const q = {}, qn = {}, ar = {}, nvG = {}, gmx = (A.gm * A.Lg + Bq.gm * Bq.Lg) / Lt2;
    mods.forEach(m => { const ns = ["AL", "BC", "BT"].includes(m) ? Array.from({ length: max(1, CL.nv) }, (_, i) => i + 1) : [CL.nv]; let bx = null, bn = null;
      ns.forEach(n => { const cN = Object.assign({}, cfg, { g: gmx * 10, nv: n }), cA = PT.coefficients(A.S, cN), cB = PT.coefficients(Bq.S, cN), f = Math.max(cA.k[m] ? cA.k[m][A.Ls.length - 1] : 1, cB.k[m] ? cB.k[m][0] : 1);
        const e = PT.envModele(li, m, Object.assign({}, cN, { a1: cA.a1, a2: cA.a2, largAL: cA.largAL })), vx = f * e.max.v, vn = f * e.min.v;
        if (!bx || vx > bx.v) bx = { v: vx, a: e.max.arr, n }; if (!bn || vn < bn.v) bn = { v: vn, a: e.min.arr, n }; });
      q[m] = bx.v / 10; qn[m] = Math.min(0, bn.v / 10); ar[m] = [bn.v < 0 ? bn.a : null, bx.a]; nvG[m] = [bn.n, bx.n]; });
    const et = A.wq > 0 ? PT.envRepartie(li, A.wq) : null, il = []; for (let t = 0; t <= 300; t++) { const x = Lt2 * t / 300; il.push([x, li.at(x, 0)]); }
    const full = qq => ({ pts: [], ivs: [[0, Lt2, qq]] }); ar.G = [full(gmx * 10), full(gmx * 10)]; ar.QS = [full(qs.mn * 10), full(qs.mx * 10)]; if (et) ar.TR = [et.min.v < 0 ? et.min.arr : null, et.max.arr];
    lines.push({ name: apName(Bq.k0, SG.n), x: lg.x, side: "", tot: true, off: A.off, kx: (A.Lg + Bq.Lg) / Lt2, ar, il, Lg: Lt2, nvG, G: lg.G + ld.G, Qp: lg.Qp + ld.Qp, Qn: lg.Qn + ld.Qn, Qx: lg.Qx + ld.Qx, q, qn, tr: et ? et.max.v / 10 : 0, trn: et ? Math.min(0, et.min.v / 10) : 0 });
    lg.hid = ld.hid = true; }
  return { so, CL, SG, qs, g0, gP, mods, lines, spans, co: cfg._co };
}
/* ── rendu des étapes ── */
/* ── étape 1 : poutre (section courante / sur appui) et entretoises ── */
function drawBeam(st, ew, title) {
  const C = root.COMP; if (!C) return ""; const DK = deckPolys(st, ew); if (DK.polys.length < 2) return "";
  const q = DK.polys[1], x = DK.xs[0], K = DK.K, hh = DK.hh, P = [], f2 = v => fmt(v, 2), f3 = v => fmt(v, 3);
  const pts = q.map(([a, b]) => [a - x, b + hh]); P.push({ k: "poly", pts, lay: "hachD", closed: true });
  P.push({ k: "poly", pts: [[-K.tab / 2 - 0.25, 0], [K.tab / 2 + 0.25, 0]], lay: "vu", closed: false });
  const H = DK.hp, dim = (a, b, dir, off, s_) => P.push({ k: "dim", a, b, dir, off, s: s_ });
  const tb = Math.abs(q[1][0] - q[0][0]); dim([-tb / 2, 0], [tb / 2, 0], "h", 6, "ETAB " + f2(tb));
  dim([-K.bt / 2, -H], [K.bt / 2, -H], "h", -6, "ETALON " + f2(K.bt));
  const yW = pts[4][1]; dim([-K.b0 / 2, yW + 0.15], [K.b0 / 2, yW + 0.15], "h", 0, (ew ? "E1+EPAM " : "E1 ") + f2(K.b0));
  const xr = max(K.tab, K.bt) / 2 + 0.12, xl = -xr; dim([xr, 0], [xr, -H], "v", 6, "HPOUT " + f2(H));
  dim([xl, 0], [xl, pts[2][1]], "v", -4, "HTAB " + f2(-pts[2][1])); dim([xl, pts[2][1]], [xl, pts[3][1]], "v", -12, "H3 " + f2(pts[2][1] - pts[3][1]));
  dim([xl, pts[5][1]], [xl, -H], "v", -4, "HPIED " + f2(pts[5][1] + H)); dim([xl, pts[4][1]], [xl, pts[5][1]], "v", -12, "H1 " + f2(pts[4][1] - pts[5][1]));
  P.push({ k: "text", p: [0, -H], s: title, ht: 3, anchor: "middle", lay: "texte", dy: -12 });
  return C.toSVG({ P }, { width: 520, kp: 5.2, pad: 6, id: ew ? "qba" : "qbt", dims: true });
}
function drawEnt(st) {
  const C = root.COMP; if (!C) return ""; const PL = ppLoads(st), DK = deckPolys(st), DA = deckPolys(st, PL.ep || 0), P = [], hh = DK.hh, B = DK.B;
  DA.polys.forEach(pg => P.push({ k: "poly", pts: pg, lay: "hachD", closed: true }));
  for (let k = 0; k < DK.xs.length - 1; k++) { const a = DK.xs[k] + DA.K.b0 / 2, b = DK.xs[k + 1] - DA.K.b0 / 2;
    P.push({ k: "poly", pts: [[a, -hh], [b, -hh], [b, -hh - PL.hA], [a, -hh - PL.hA]], lay: "vuT", closed: true });
    if (k === 0) P.push({ k: "dim", a: [b + 0.05, -hh], b: [b + 0.05, -hh - PL.hA], dir: "v", off: 6, s: "HENTA " + fmt(PL.hA, 2) }); }
  P.push({ k: "dim", a: [0, 0.05], b: [B, 0.05], dir: "h", off: 6, s: "B = " + fmt(B, 2) });
  P.push({ k: "text", p: [B / 2, -DK.h], s: "Coupe sur appui : entretoise d'about (âme épaissie)", ht: 3, anchor: "middle", lay: "texte", dy: -12 });
  return C.toSVG({ P }, { width: 900, kp: 4.2, pad: 6, id: "qen", dims: true });
}
function drawElev(st) {
  const PL = ppLoads(st), SG = statOf(st), L = SG.L[0] || 20, ab = PL.about, Lb = L + 2 * ab, W = 900, pad = 30, sc = (W - 2 * pad) / Lb, X = x => pad + (x + ab) * sc, y = 40, hgt = 40;
  const Lg = Math.min(PL.Lg, L / 2), Lf = PL.lin ? Math.min(PL.ep / 2, Lg) : Lg;
  let s = `<rect x="${X(-ab)}" y="${y}" width="${Lb * sc}" height="${hgt}" fill="#fff" stroke="#1a1a1a"/>`;
  if (PL.ep > 0 && Lg > 0) [[0, 1], [L, -1]].forEach(([e, sg]) => { const a = X(e - sg * ab), b = X(e + sg * Lf), c = X(e + sg * Lg);
    s += `<path d="M${a} ${y}H${b}L${c} ${y + hgt / 2}L${b} ${y + hgt}H${a}Z" fill="#e9e6de" stroke="#888" stroke-width=".7"/>`; });
  const bar = (xx, w, lab) => { s += `<rect x="${X(xx) - max(w * sc, 3) / 2}" y="${y}" width="${max(w * sc, 3)}" height="${hgt}" fill="#6e6e6e"/>`; if (lab) s += `<text x="${X(xx)}" y="${y - 6}" text-anchor="middle" font-size="11">${lab}</text>`; };
  bar(0, +EN(st).entapp, "ENTAPP"); bar(L, +EN(st).entapp, ""); for (let k = 1; k <= PL.nInt; k++) bar(L * k / (PL.nInt + 1), +EN(st).entint, k === 1 ? "ENTINT" : "");
  [0, L].forEach(xx => s += `<path d="M${X(xx)} ${y + hgt}l-7 12h14z" fill="#fff" stroke="#1a1a1a"/>`);
  s += `<path d="M${X(0)} ${y + hgt + 26}H${X(L)}" stroke="#e00000" stroke-width=".8"/><text x="${X(L / 2)}" y="${y + hgt + 22}" text-anchor="middle" font-size="12">travée de ${fmt(L, 2)} m (1re travée de l'étape 4)</text>`;
  if (PL.ep > 0) s += `<text x="${X(Lg / 2)}" y="${y + hgt / 2 + 4}" text-anchor="middle" font-size="10" fill="#555">âme épaissie</text>`;
  s += `<text x="${X(-ab)}" y="${y + hgt + 40}" font-size="11" fill="#555">ABOUT ${fmt(ab, 2)} · LONGOUS ${fmt(PL.Lg, 2)} · ${PL.lin ? "transition linéaire" : "transition brusque"} · NE = ${PL.nInt + 2} entretoises (abouts compris)</text>`;
  return `<svg viewBox="0 0 ${W} ${y + hgt + 50}" xmlns="http://www.w3.org/2000/svg" font-family="Arial,sans-serif">${s}</svg>`;
}
function tabBeam(st, mode) {
  const t = st.type, bp = BM(st), en = EN(st), PL = ppLoads(st), P = k => `beamP.${t}.${k}`, I = (k, c, l, u) => fbox(P(k), c, l, u, IN(P(k), bp[k]));
  if (mode === "b") {
    const f = [I("etab", "ETAB", "Largeur de la table", "m"), I("htab", "HTAB", "Épaisseur de la table (bord)", "m"), I("h3", "H3", "Gousset sous table", "m"), I("e1", "E1", "Épaisseur de l'âme (travée)", "m"),
      I("etal", "ETALON", "Largeur du talon", "m"), I("hpied", "HPIED", "Hauteur du talon", "m"), I("h1", "H1", "Gousset du talon", "m"), fbox("deck.hp", "HPOUT", "Hauteur de la poutre", "m", IN("deck.hp", st.deck.hp)),
      I("epam", "EPAM", "Épaississement de l'âme à l'appui", "m"), I("longous", "LONGOUS", "Longueur de l'épaississement", "m"),
      fbox(P("lin"), "LIN", "Transition", "", `<select class="qi qs" data-p="${P("lin")}"><option value="1"${bp.lin === "1" ? " selected" : ""}>Linéaire</option><option value="0"${bp.lin !== "1" ? " selected" : ""}>Brusque</option></select>`),
      I("about", "ABOUT", "About (bout → axe d'appui)", "m")].join("");
    return { fig: `<div class="qbeams"><div>${drawBeam(st, 0, "SECTION COURANTE (TRAVÉE)")}</div><div>${drawBeam(st, nb(bp.epam) || 0, "SECTION SUR APPUI")}</div></div>`, f, leg: "Poutre — section courante et variation vers les abouts (paramètres du bordereau VIPP-EL)" };
  }
  const f = [fbox("ent.ne", "NE", "Entretoises par travée (abouts compris)", "", IN("ent.ne", en.ne)), fbox("ent.entapp", "ENTAPP", "Épaisseur entretoise d'about", "m", IN("ent.entapp", en.entapp)),
    fbox("ent.henta", "HENTA", "Hauteur entretoise d'about", "m", IN("ent.henta", en.henta === "" ? String(+PL.hA.toFixed(3)) : en.henta)),
    fbox("ent.entint", "ENTINT", "Épaisseur entretoise intermédiaire", "m", IN("ent.entint", en.entint)), fbox("ent.henti", "HENTI", "Hauteur entretoise intermédiaire", "m", IN("ent.henti", en.henti === "" ? String(+PL.hI.toFixed(3)) : en.henti))].join("");
  return { fig: `<div class="qents"><div>${drawEnt(st)}</div><div>${drawElev(st)}</div></div>`, f, leg: "Entretoises — d'about et intermédiaires" };
}
/* ── étape 1 : saisie par clic sur le dessin — hourdis, poutre, dalle ── */
const ICO_HD = { plat: '<path d="M4 14H60V20H4Z" class="ih"/>', bomb: '<path d="M4 18L32 12L60 18V24L32 18L4 24Z" class="ih"/>', dev: '<path d="M4 12L60 18V24L4 18Z" class="ih"/>' };
const ICO_SL = { rect: '<path d="M6 8H58V24H6Z" class="ih"/>', enc: '<path d="M2 8H62V12L50 15L46 24H18L14 15L2 12Z" class="ih"/>',
  nerv: '<path d="M2 8H62V12L50 15L46 24H18L14 15L2 12Z" class="ih"/><g class="ic">' + [22, 28, 34, 40].map(x => `<circle cx="${x}" cy="21" r="1.4"/>`).join("") + '</g>',
  evid: '<path d="M2 8H62V12L50 15L46 24H18L14 15L2 12Z" class="ih"/><g class="iw">' + [22, 32, 42].map(x => `<circle cx="${x}" cy="16.5" r="3.2"/>`).join("") + '</g>' };
function edPanel(st) {
  const sel = st.sel1, D = st.deck, card = (attr, k, ico, l, on) => `<button type="button" class="qcardk${on ? " on" : ""}" ${attr}="${k}"><svg viewBox="0 0 64 30">${ico}</svg><span>${l}</span></button>`;
  const head = (t) => `<div class="qedhd"><b>${t}</b><button type="button" class="qx" data-edclose="1" title="Fermer">×</button></div>`;
  if (sel === "hourdis") { const hd = HD(st), B = nb(D.B) ?? 10;
    const f = [fbox("deck.hh", "HHOUR", "Épaisseur du hourdis", "m", IN("deck.hh", D.hh)),
      ...(hd.prof !== "plat" ? [fbox("hd.p", "PENTE", hd.prof === "bomb" ? "Pente de chaque versant" : "Pente du dévers", "%", IN("hd.p", hd.p))] : []),
      ...(hd.prof === "dev" ? [fbox("hd.sens", "SENS", "Le dévers descend vers", "", `<select class="qi qs" data-p="hd.sens"><option value="d"${hd.sens === "d" ? " selected" : ""}>la droite</option><option value="g"${hd.sens === "g" ? " selected" : ""}>la gauche</option></select>`)] : []),
      ...(hd.prof === "bomb" ? [fbox("hd.xf", "XF", "Faîte depuis le bord gauche", "m", IN("hd.xf", hd.xf === "" ? String(+(B / 2).toFixed(3)) : hd.xf))] : [])].join("");
    return `${head("Hourdis")}<div class="qcards2">${[["plat", "Horizontal"], ["bomb", "Bombement"], ["dev", "Dévers unique"]].map(([k, l]) => card("data-hdp", k, ICO_HD[k], l, hd.prof === k)).join("")}</div><div class="qfields qfe">${f}</div>
      <p class="qnote">Le profil s'applique au tablier et à ses équipements (dessins des étapes 1 à 3) ; le poids propre ne change pas.</p>`; }
  if (sel === "poutre") { const pt = st.pt || "m", t = st.type, bp = BM(st), en = EN(st), PL = ppLoads(st), P = k => `beamP.${t}.${k}`, I = (k, c, l, u) => fbox(P(k), c, l, u, IN(P(k), bp[k]));
    const tabs = [["m", "Coupe mince"], ["e", "Coupe épaisse"], ["l", "Coupe longitudinale"], ["t", "Coupe type"]];
    const F = { m: [I("etab", "ETAB", "Largeur de la table", "m"), I("htab", "HTAB", "Épaisseur de la table", "m"), I("h3", "H3", "Gousset sous table", "m"), I("e1", "E1", "Épaisseur de l'âme", "m"), I("etal", "ETALON", "Largeur du talon", "m"), I("hpied", "HPIED", "Hauteur du talon", "m"), I("h1", "H1", "Gousset du talon", "m"), fbox("deck.hp", "HPOUT", "Hauteur de la poutre", "m", IN("deck.hp", D.hp))],
      e: [I("epam", "EPAM", "Épaississement de l'âme", "m"), fbox("", "E1+EPAM", "Âme sur appui", "m", `<input class="qi qcalc" data-calc="ame" value="${fmt((nb(bp.e1) ?? 0) + (nb(bp.epam) ?? 0), 3)}" readonly tabindex="-1">`)],
      l: [I("about", "ABOUT", "About (bout → axe d'appui)", "m"), I("longous", "LONGOUS", "Longueur de l'épaississement", "m"), fbox(P("lin"), "LIN", "Transition", "", `<select class="qi qs" data-p="${P("lin")}"><option value="1"${bp.lin === "1" ? " selected" : ""}>Linéaire</option><option value="0"${bp.lin !== "1" ? " selected" : ""}>Brusque</option></select>`), I("epam", "EPAM", "Épaississement de l'âme", "m")],
      t: [fbox("ent.ne", "NE", "Entretoises par travée (abouts compris)", "", IN("ent.ne", en.ne)), fbox("ent.entapp", "ENTAPP", "Épaisseur d'about", "m", IN("ent.entapp", en.entapp)), fbox("ent.henta", "HENTA", "Hauteur d'about", "m", IN("ent.henta", en.henta === "" ? String(+PL.hA.toFixed(3)) : en.henta)), fbox("ent.entint", "ENTINT", "Épaisseur intermédiaire", "m", IN("ent.entint", en.entint)), fbox("ent.henti", "HENTI", "Hauteur intermédiaire", "m", IN("ent.henti", en.henti === "" ? String(+PL.hI.toFixed(3)) : en.henti))] };
    return `${head("Poutre")}<div class="qsubt qsubp">${tabs.map(([k, l]) => `<button data-pt="${k}" class="${pt === k ? "on" : ""}">${l}</button>`).join("")}</div><div class="qedfig" id="qedfig">${edFig(st)}</div><div class="qfields qfe">${F[pt].join("")}</div>`; }
  if (sel === "dalle") { const c = DRV(st), G = drGeom(st), f = c.FORME, enc = f <= 2, bomb = f === 1 || f === 3;
    const TH = (e, b) => `<path d="${b ? "M2 6 L32 4.4 L62 6" : "M2 5 L62 5"} ${e ? "L62 9 L48 10 L44 17 L20 17 L16 10 L2 9" : "L62 9 L46 17 L18 17 L2 9"} Z" class="ih"/>`;
    const I = (k, code, l, u) => fbox("dr." + k, code, l, u, IN("dr." + k, String(c[k])));
    const fw = [fbox("deck.B", "B", "Largeur totale", "m", IN("deck.B", st.deck.B)), ...(enc ? [I("E1", "E1", "Largeur de l'encorbellement", "m")] : []), I("E2", "E2", "Projection du flanc", "m"),
      fbox("", "N", "Largeur de l'intrados (B − 2(E1+E2))", "m", `<input class="qi qcalc" data-calc="drN" value="${fmt(G.N, 3)}" readonly tabindex="-1">`)].join("");
    const fh = [...(bomb ? [I("PENTE", "Pente", "Dévers en toit de l'extrados", "%")] : []), I("H1", "H1", "Épaisseur au bord", "m"), ...(enc ? [I("H2", "H2", "Surépaisseur sous l'encorbellement", "m")] : []), I("H3", "H3", "Hauteur du flanc", "m")].join("");
    const fl = `<div class="qfields qfe4">${fw}</div><div class="qfields qfe4">${fh}</div>`;
    const A = G.A7, eq = `<div class="qmath qsm" id="qdreq">${KX(`\\text{HDALLE}_1 = ${fmt(A.HDALLE1, 3)} \\quad \\text{HDALLE}_2 = ${fmt(A.HDALLE2, 3)} \\quad \\text{HDALLE}_3 = ${fmt(A.HDALLE3, 3)}`, 1)}${KX(`\\text{EDALLE}_1 = ${fmt(A.EDALLE1, 3)} \\quad \\text{EDALLE}_2 = ${fmt(A.EDALLE2, 3)} \\quad \\text{EDALLE}_3 = ${fmt(A.EDALLE3, 3)}`, 1)}</div>`;
    return `${head("Dalle — " + (st.sub === "p" ? "précontrainte (PSIDP)" : "armée (PSIDA)"))}<div class="qcards2 q4">${[[1, "Encorb. larges, bombée", 1, 1], [2, "Encorb. larges, plate", 1, 0], [3, "Encorb. réduit, bombée", 0, 1], [4, "Encorb. réduit, plate", 0, 0]].map(([k, l, e, b]) => card("data-drf", k, TH(e, b), l, f === k)).join("")}</div>
      ${fl}`; }
  return "";
}
const edFig = st => { const pt = st.pt || "m", bp = BM(st); return pt === "m" ? drawBeam(st, 0, "COUPE MINCE (SECTION COURANTE)") : pt === "e" ? drawBeam(st, nb(bp.epam) || 0, "COUPE ÉPAISSE (SUR APPUI)") : pt === "l" ? drawElev(st) : drawEnt(st); };
const TYSEL = st => { const TY = { vipp: "Poutres VIPP", ppba: "Poutres PPBA", psida: "Dalle PSIDA", psidp: "Dalle PSIDP", draw: "Section dessinée" }, cur = st.type === "psid" ? (st.sub === "p" ? "psidp" : "psida") : st.type;
  return `<select class="qtysel" data-ty="1" title="Type de tablier">${Object.entries(TY).map(([k, l]) => `<option value="${k}"${k === cur ? " selected" : ""}>${l}</option>`).join("")}</select>`; };
const PD = st => { const P_ = st.pond || {}; return { sup: nb(P_.sup) ?? 1.02, inf: nb(P_.inf) ?? 0.98, s: P_.sup ?? "1.02", i: P_.inf ?? "0.98" }; };
function tabStruct(st, X, R) {
  const so = structOf(st), D = st.deck, vipp = st.type === "vipp", ppba = st.type === "ppba";
  const TY = { vipp: "Poutres VIPP", ppba: "Poutres PPBA", psida: "Dalle PSIDA", psidp: "Dalle PSIDP", draw: "Section dessinée" }, cur = st.type === "psid" ? (st.sub === "p" ? "psidp" : "psida") : st.type;
  const dx = st.dxf, layers = dx ? [...new Set(dx.raw.polys.map(q => q.layer))] : [];
  if (st.type === "draw") return tabDraw(st, X, R);
  if (st.type === "dxf" && dx) { const f2 = [fbox("", "TYPE", "Type de tablier", "", `<select class="qi qs" data-ty="1">${Object.entries(TY).map(([k, l]) => `<option value="${k}"${k === cur ? " selected" : ""}>${l}</option>`).join("")}</select>`),
      fbox("", "DXF", "Fichier", "", `<button type="button" class="qi qdxb" data-dxfbtn="1" title="Importer une autre coupe">${esc(dx.file)}</button>`),
      fbox("", "UNITÉ", "Unité du dessin", "", `<select class="qi qs" data-dxu="1">${["m", "cm", "mm"].map(u => `<option${u === dx.unit ? " selected" : ""}>${u}</option>`).join("")}</select>`),
      fbox("", "CALQUE", "Calque du béton", "", `<select class="qi qs" data-dxl="1"><option value="*"${dx.layer === "*" ? " selected" : ""}>Tous les calques</option>${layers.map(l => `<option${l === dx.layer ? " selected" : ""}>${esc(l)}</option>`).join("")}</select>`),
      fbox("", "B", "Largeur (du dessin)", "m", `<input class="qi qcalc" value="${fmt(dx.sec ? dx.sec.B : 0, 3)}" readonly tabindex="-1">`), fbox("", "H", "Hauteur (du dessin)", "m", `<input class="qi qcalc" value="${fmt(dx.sec ? dx.sec.h : 0, 3)}" readonly tabindex="-1">`),
      fbox("deck.gb", "γb", "Poids volumique du béton", "t/m³", IN("deck.gb", String(so.gb)))].join("");
    return `<div class="qs1"><section class="qpan"><h4>Structure porteuse — coupe importée</h4><div class="qfig qown" id="qdraw">${drawCoupe(st, X, R, { bare: true })}</div></section>
      <section class="qpan qres1"><h4>Caractéristiques de la section</h4><div id="qsum">${sumStruct(st)}</div></section></div>
      <fieldset class="qfs"><legend>Coupe DXF de la structure porteuse</legend><div class="qfields">${f2}</div></fieldset><input type="file" id="qdxf" accept=".dxf" hidden>`; }
  const pd = PD(st), f = [...(st.type === "psid" ? [] : [fbox("deck.B", "B", "Largeur totale", "m", IN("deck.B", D.B))]),
    ...(vipp ? [fbox("deck.n", "NPOUT", "Nombre de poutres", "", IN("deck.n", D.n)), fbox("deck.eg", "EEXTG", "Encorbellement gauche", "m", IN("deck.eg", String(+beamsOf(D).eg.toFixed(3)))), fbox("deck.ed", "EEXTD", "Encorbellement droit", "m", IN("deck.ed", String(+beamsOf(D).ed.toFixed(3)))), fbox("", "ENTRAPOUT", "Entraxe (calculé)", "m", `<input class="qi qcalc" id="qentr" value="${fmt(beamsOf(D).e, 3)}" readonly tabindex="-1">`)] : []),
    fbox("deck.gb", "γb", "Poids volumique du béton", "t/m³", IN("deck.gb", String(so.gb))),
    fbox("pond.sup", "PONDSUP", "Pondération supérieure du poids propre", "", IN("pond.sup", pd.s)), fbox("pond.inf", "PONDINF", "Pondération inférieure du poids propre", "", IN("pond.inf", pd.i))].join("");
  if (st.type === "psid" && st.sel1 === undefined) st.sel1 = "dalle";   // la dalle s'ouvre directement (B et cotes)
  const sel = st.sel1 && ((st.sel1 === "dalle") === (st.type === "psid")) ? st.sel1 : null; st.sel1 = sel;
  const hint = st.type === "psid" ? "Clique sur la dalle pour choisir son type et ses cotes." : "Clique sur l'hourdis (bombement, dévers) ou sur une poutre (coupes mince, épaisse, longitudinale, entretoises).";
  return `<div class="qs1"><section class="qpan"><h4>Structure porteuse — clique sur un élément du dessin</h4><div class="qfig qown qclk${sel ? " sel-" + sel : ""}" id="qdraw">${drawCoupe(st, X, R, { bare: true })}</div></section>
    <section class="qpan qres1">${sel ? `<div class="qinsp">${edPanel(st)}</div>` : `<h4>Poids propre de la structure</h4><p class="qhint">${hint}</p>`}<div id="qsum" class="${sel ? "qsumc" : ""}">${sumStruct(st)}</div></section></div>
    <fieldset class="qfs"><legend>${st.type === "psid" ? "Poids volumique et pondérations" : "Profil du tablier"}</legend><div class="qfields">${f}</div></fieldset>`;
}
const sumStruct = st => { const so = structOf(st), PL = ppLoads(st); return `<div class="qmath">${KX(`A = ${fmt(so.A, 3)}\\ \\text{m}^2 \\qquad v = ${fmt(so.v, 3)}\\ \\text{m} \\qquad v' = ${fmt(so.h - so.v, 3)}\\ \\text{m} \\qquad I_G = ${fmt(so.IG, 4)}\\ \\text{m}^4`, 1)}${KX(`g_0 = A \\cdot \\gamma_b = ${fmt(so.A, 3)} \\times ${fmt(so.gb, 2)} = \\mathbf{${fmt(so.g, 3)}}\\ \\text{t/ml}`, 1)}${(() => { const pd = PD(st); return KX(`g_{max} = ${fmt(pd.sup, 2)} \\times ${fmt(so.g, 3)} = \\mathbf{${fmt(pd.sup * so.g, 3)}}\\ \\text{t/ml} \\qquad g_{min} = ${fmt(pd.inf, 2)} \\times ${fmt(so.g, 3)} = \\mathbf{${fmt(pd.inf * so.g, 3)}}\\ \\text{t/ml}`, 1); })()}</div>
  <p class="qnote">v : distance du centre de gravité à la fibre supérieure ; I<sub>G</sub> : inertie de flexion. Section béton${st.type === "draw" ? " de la section dessinée (évidements déduits)." : st.type === "dxf" ? " de la coupe importée (évidements et conduits déduits)." : st.type === "vipp" || st.type === "ppba" ? " : hourdis + " + so.n + " poutres, section courante (prédalles non comprises)." : st.sub === "p" ? " : dalle, conduits déduits." : " : dalle."}</p>${PL.beams ? `<div class="qmath qsm">${KX(`A_{appui} = ${fmt(PL.Ab, 3)}\\ \\text{m}^2 \\Rightarrow \\Delta g = (A_{appui} - A)\\,\\gamma_b = ${fmt(PL.dq, 3)}\\ \\text{t/ml}`, 1)}${KX(`P_{about} = A_{appui}\\,\\gamma_b \\cdot \\text{ABOUT} = ${fmt(PL.Wab, 2)}\\ \\text{t} \\qquad P_{ent.\\,about} = ${fmt(PL.Wa, 2)}\\ \\text{t} \\qquad P_{ent.\\,int} = ${fmt(PL.Wi, 2)}\\ \\text{t}`, 1)}</div>
  <p class="qnote">Δg : sur LONGOUS depuis chaque appui (${PL.lin ? "plein sur EPAM/2 puis linéaire" : "brusque"}) ; P<sub>about</sub> et entretoises d'about : à l'aplomb des appuis ; ${PL.nInt} entretoise(s) intermédiaire(s) par travée, également réparties. Pris en compte à l'étape 5.</p>` : ""}`; };
/* tableaux du Fascicule 61 titre II (a1 art. 4.2, bc art. 5.2, bt art. 5.4) : la valeur retenue est entourée */
function coefTabs(CL) { const cl = CL.cl, n = Math.max(1, CL.nv), c2 = v => v == null ? "—" : fmt(v, 2), cls = ["1<sup>re</sup>", "2<sup>e</sup>", "3<sup>e</sup>"];
  const A1 = { 1: [1, 1, 0.9, 0.75, 0.7], 2: [1, 0.9], 3: [0.9, 0.8] }, BC = { 1: [1.2, 1.1, 0.95, 0.8, 0.7], 2: [1, 1], 3: [1, 0.8] }, BT = { 1: 1.0, 2: 0.9, 3: null };
  const pick = k => Math.min(n, k === 1 ? 5 : 2) - 1;
  const grid = (T, sym, head) => `<table class="qct"><caption>${sym}</caption><thead><tr><th>${head}</th>${[1, 2, 3, 4, "≥ 5"].map(h => `<th>${h}</th>`).join("")}</tr></thead><tbody>${[1, 2, 3].map(k => `<tr><th>${cls[k - 1]}</th>${[0, 1, 2, 3, 4].map(j => `<td${k === cl && j === pick(k) ? ' class="qsel"' : ""}>${c2(T[k][j])}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  const bt = `<table class="qct qct3"><caption>b<sub>t</sub></caption><thead><tr><th>Classe</th>${cls.map(h => `<th>${h}</th>`).join("")}</tr></thead><tbody><tr><th></th>${[1, 2, 3].map(k => `<td${k === cl ? ' class="qsel"' : ""}>${c2(BT[k])}</td>`).join("")}</tr></tbody></table>`;
  return `<div class="qcts">${grid(A1, "a<sub>1</sub>", "Voies")}${grid(BC, "b<sub>c</sub>", "Files Bc")}${bt}</div>`; }
function tabClasse(st, X, R) {
  const CL = classeOf(st, X), lt = LT(st), ag = s => s ? " (auto)" : "";
  const ro = v_ => `<input class="qi qcalc" value="${fmt(v_, 2)}" readonly tabindex="-1">`;
  const et = sd => { const S = st[sd], c = sd === "g" ? "ETROTG" : "ETROTD", l = "Trottoir / rive " + (sd === "g" ? "gauche" : "droite"); return S.tr === "1" && !(sd === "d" && st.symD) ? fbox(`${sd}.rv`, c, l, "m", IN(`${sd}.rv`, String(+(sd === "g" ? CL.rg : CL.rd).toFixed(3)))) : fbox("", c, l, "m", ro(sd === "g" ? CL.rg : CL.rd)); };
  const f = [fbox("", "B", "Largeur totale", "m", ro(CL.B)), et("g"), fbox("lt.eg", "EGAU", "Bande gauche" + ag(CL.egAuto), "m", IN("lt.eg", lt.eg === "" ? String(CL.eg) : lt.eg)),
    fbox("", "ESURCH", "Largeur chargeable", "m", ro(CL.Lch)), fbox("lt.ed", "EDROI", "Bande droite" + ag(CL.edAuto), "m", IN("lt.ed", lt.ed === "" ? String(CL.ed) : lt.ed)), et("d"),
    fbox("lt.cl", "CLASSE", "Classe du pont", "", `<select class="qi qs" data-p="lt.cl">${[["auto", "Automatique (" + CL.clA + ")"], ["1", "1re classe"], ["2", "2e classe"], ["3", "3e classe"]].map(([k, l]) => `<option value="${k}"${String(lt.cl) === k ? " selected" : ""}>${l}</option>`).join("")}</select>`)].join("");
  const ck = (path, on, l) => `<label class="qchk"><input type="checkbox" data-chk="${path}"${on ? " checked" : ""}><i></i>${l}</label>`;
  const chg = `<div class="qchg"><div class="qgrp"><em>Charges routières</em><div>${CHG.map(([k, l]) => ck("lt.ch." + k, lt.ch[k] === "1", l)).join("")}</div></div>
    <div class="qgrp"><em>Trottoirs</em><div><label class="qps"><code>PSTROT</code> t/m²${IN("lt.ps", lt.ps)}</label>${ck("lt.tg", lt.tg !== "0", "gauche")}${ck("lt.td", lt.td !== "0", "droit")}</div></div></div>`;
  const ex = CL.cl === 1 ? "re" : "e", clR = CL.Lr >= 7 ? "L_r \\ge 7{,}00\\ \\text{m}" : CL.Lr > 5.5 ? "5{,}50 < L_r < 7{,}00\\ \\text{m}" : "L_r \\le 5{,}50\\ \\text{m}";
  const S_ = [["Largeur roulable", [`L_r = B - \\mathrm{ETROT}_G - \\mathrm{ETROT}_D`, `L_r = ${fmt(CL.B, 2)} - ${fmt(CL.rg, 2)} - ${fmt(CL.rd, 2)} = \\mathbf{${fmt(CL.Lr, 2)}}\\ \\text{m}`]],
    ["Largeur chargeable", [`\\mathrm{ESURCH} = L_{ch} = L_r - \\mathrm{EGAU} - \\mathrm{EDROI}`, `L_{ch} = ${fmt(CL.Lr, 2)} - ${fmt(CL.eg, 2)} - ${fmt(CL.ed, 2)} = \\mathbf{${fmt(CL.Lch, 2)}}\\ \\text{m}`]],
    ["Classe du pont", [`${clR} \\;\\Longrightarrow\\; \\text{pont de } \\mathbf{${CL.cl}^{\\text{${ex}}}}\\ \\text{classe}${lt.cl !== "auto" ? "\\ (\\text{imposée})" : ""}`]],
    ["Nombre et largeur des voies", [CL.Lch >= 5 && CL.Lch < 6 ? `5{,}00 \\le L_{ch} < 6{,}00\\ \\text{m} \\;\\Longrightarrow\\; n_v = \\mathbf{2}\\ \\text{voies}` : `n_v = E\\!\\left(\\dfrac{L_{ch}}{3}\\right) = E\\!\\left(\\dfrac{${fmt(CL.Lch, 2)}}{3}\\right) = \\mathbf{${CL.nv}}\\ \\text{voies}`, `V = \\dfrac{L_{ch}}{n_v} = \\dfrac{${fmt(CL.Lch, 2)}}{${CL.nv}} = \\mathbf{${fmt(CL.V, 3)}}\\ \\text{m}`]],
    ["Coefficients de charge", [{ h: coefTabs(CL) }, `a_2 = \\dfrac{V_0}{V} = \\dfrac{${fmt(CL.V0, 2)}}{${fmt(CL.V, 3)}} = \\mathbf{${fmt(CL.a2, 3)}}`]]];
  const m = S_.map(([l, eqs], i) => `<div class="qstep3${i === 4 ? " qwide" : ""}"><div class="qsl"><i>${i + 1}</i>${l}</div>${eqs.map(t => t.h != null ? t.h : KX(t, 1)).join("")}</div>`).join("");
  return `<div class="qs3"><section class="qpan"><h4>Profil en travers — voies de circulation</h4><div class="qfig qown" id="qdraw">${drawCoupe(st, X, R, { lanes: CL })}</div></section>
    <section class="qpan"><h4>Largeurs et classe du pont — Fascicule 61 titre II</h4><div class="qmath qair" id="qsum">${m}</div>
    <p class="qnote">Bande de 0,50 m le long d'un dispositif de retenue bordant la chaussée (sans trottoir) ; valeurs modifiables ci-dessous.</p></section></div>
    <fieldset class="qfs"><legend>Largeurs, classe et charges</legend><div class="qfl3"><div class="qfields qf3w">${f}</div>${chg}</div></fieldset>`;
}
function tabStat(st) {
  const S0 = STAT(st), SG = statOf(st);
  const f = [fbox("stat.L", "PORTÉES", "Portées des travées (séparées par des espaces)", "m", IN("stat.L", S0.L, "qt")),
    fbox("stat.mode", "SCHÉMA", "Schéma statique", "", `<select class="qi qs" data-p="stat.mode">${[["iso", "Travées isostatiques"], ["cont", "Tablier continu (hyperstatique)"], ["mod", "Par modules continus"]].map(([k, l]) => `<option value="${k}"${S0.mode === k ? " selected" : ""}>${l}</option>`).join("")}</select>`),
    ...(S0.mode === "mod" ? [fbox("stat.mods", "MODULES", "Travées par module (ex. 3 2)", "", IN("stat.mods", S0.mods, "qt"))] : []),
    fbox("stat.biais", "BIAIS", "Biais des lignes d'appui (100 = droit)", "gr", IN("stat.biais", S0.biais)),
    fbox("stat.about", "ABOUT", "About : du bout du tablier à l'axe d'appui", "m", IN("stat.about", S0.about ?? String(ABT0(st)))),
    ...(SG.groups.length > 1 ? [fbox("stat.joint", "JOINT", "Vide entre les deux abouts (travées indépendantes / modules)", "m", IN("stat.joint", S0.joint ?? "0.05"))] : [])].join("");
  return `<section class="qpan"><h4>Schéma statique longitudinal</h4><div class="qfig qown qlong" id="qdraw">${drawLong(SG, st)}</div></section>
    <fieldset class="qfs"><legend>Travées et schéma statique</legend><div class="qfields qf3">${f}</div></fieldset>`;
}
const ABT0 = st => (st.type === "vipp" || st.type === "ppba") ? max(nb(BM(st).about) ?? 0.4, 0.1) : 0.5;
const ABT = st => max(nb((st.stat || {}).about) ?? ABT0(st), 0);   // longueur d'about (au-delà de l'axe d'appui)
const JNT = st => max(nb((st.stat || {}).joint) ?? 0.05, 0);       // vide entre les deux abouts (joint de chaussée)
function drawLong(SG, st) {
  if (!SG.n) return `<p class="qnote">Saisis les portées.</p>`;
  const Lt = SG.L.reduce((a, b) => a + b, 0), B = max(nb(st.deck.B) ?? 10, 1), gr = Math.min(max(nb(STAT(st).biais) ?? 100, 20), 100), ph = gr * Math.PI / 200, cot = Math.abs(Math.tan(ph)) > 1e3 ? 0 : 1 / Math.tan(ph);
  const W = 1000, pad = 60, dxB = B * cot, sc = (W - 2 * pad) / (Lt + Math.abs(dxB)), X0 = x => pad + (dxB < 0 ? -dxB * sc : 0) + x * sc, hP = B * sc, yP = 34, yE = yP + hP + 58;
  const ft = 'font-size="11"', joints = new Set(); { let a = 0; SG.groups.forEach(g => { a += g; if (a < SG.n) joints.add(a); }); }
  const sx = [0]; SG.L.forEach(L => sx.push(sx[sx.length - 1] + L));
  /* vue en plan : tablier, lignes d'appui biaises, axes des poutres */
  const P_ = (x, yb) => [X0(x) + yb * cot * sc, yP + hP - yb * sc];   // yb : distance au bord aval (m)
  let pl = "";
  SG.L.forEach((L, i) => { const ga = i === 0 || joints.has(i) ? 0.12 : 0, gb = i === SG.n - 1 || joints.has(i + 1) ? 0.12 : 0, a = sx[i] + ga, b = sx[i + 1] - gb;
    const q = [P_(a, 0), P_(b, 0), P_(b, B), P_(a, B)].map(p => p.map(v => v.toFixed(1)).join(",")).join(" ");
    pl += `<polygon points="${q}" fill="url(#qlh)" stroke="#1a1a1a" stroke-width=".9"/>`; });
  if (st.type === "vipp" || st.type === "ppba") { const bx = (deckPolys(st).xs || []); bx.forEach(xb => { const yb = B - xb, a = P_(0, yb), b = P_(Lt, yb); pl += `<path d="M${a[0]} ${a[1]}L${b[0]} ${b[1]}" stroke="#6b7280" stroke-width=".7" stroke-dasharray="6 3"/>`; }); }
  sx.forEach((x, k) => { const a = P_(x, -0.6), b = P_(x, B + 0.6); pl += `<path d="M${a[0]} ${a[1]}L${b[0]} ${b[1]}" stroke="#c0392b" stroke-width=".8" stroke-dasharray="10 3 2 3"/><text x="${b[0]}" y="${b[1] - 4}" text-anchor="middle" ${ft} font-weight="600">${apName(k, SG.n)}</text>`; });
  { const a = P_(-0.8, B / 2), b = P_(Lt + 0.8, B / 2); pl += `<path d="M${a[0]} ${a[1]}L${b[0]} ${b[1]}" stroke="#d63384" stroke-width=".7" stroke-dasharray="14 3 2 3"/>`; }
  { const a = P_(0, 0), b = P_(0, B), xd = Math.min(a[0], b[0]) - 16; pl += `<path d="M${xd} ${a[1]}V${b[1]}M${xd - 4} ${a[1]}h8M${xd - 4} ${b[1]}h8" stroke="#e00000" stroke-width=".7"/><text x="${xd - 5}" y="${(a[1] + b[1]) / 2}" text-anchor="middle" ${ft} transform="rotate(-90 ${xd - 5} ${(a[1] + b[1]) / 2})">B = ${fmt(B, 2)}</text>`; }
  if (gr < 100) { const c = P_(sx[SG.n], 0); pl += `<text x="${c[0] + 8}" y="${c[1] + 12}" ${ft} fill="#555">biais ${fmt(gr, 1)} gr</text>`; }
  /* élévation */
  let el = ""; const tri = (cx, c) => `<path d="M${cx} ${yE + 5}l-6 10h12z" fill="${c}" stroke="#1a1a1a" stroke-width=".7"/>`, XE = x => X0(x) + (dxB > 0 ? dxB * sc / 2 : -dxB * sc / 2) * 0;
  const abP = ABT(st) * sc, jg = max(1.5, JNT(st) * sc);
  SG.L.forEach((L, i) => { const a = XE(sx[i]), b = XE(sx[i + 1]), ga = joints.has(i) ? jg / 2 : i === 0 ? -abP : 0, gb = joints.has(i + 1) ? jg / 2 : i === SG.n - 1 ? -abP : 0;
    el += `<rect x="${a + ga}" y="${yE - 5}" width="${b - a - ga - gb}" height="10" fill="url(#qlh)" stroke="#1a1a1a" stroke-width=".9"/>`;
    el += `<path d="M${a} ${yE + 30}H${b}M${a} ${yE + 26}v8M${b} ${yE + 26}v8" stroke="#e00000" stroke-width=".7"/><text x="${(a + b) / 2}" y="${yE + 27}" text-anchor="middle" ${ft}>${fmt(L, 2)}</text>`; });
  sx.forEach((x, k) => { const cx = XE(x), dj = jg / 2 + abP; el += joints.has(k) ? tri(cx - dj, "#fff") + tri(cx + dj, "#fff") : tri(cx, "#fff"); });
  const lab = SG.mode === "iso" ? "Travées isostatiques indépendantes" : SG.mode === "cont" ? "Tablier continu sur " + SG.n + " travée" + (SG.n > 1 ? "s" : "") : "Modules : " + SG.groups.join(" + "), H = yE + 62;
  return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" font-family="Arial,sans-serif"><defs><pattern id="qlh" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#fff"/><line x1="0" y1="0" x2="0" y2="6" stroke="#b5b5b5" stroke-width=".7"/></pattern></defs>
    <text x="${pad - 40}" y="14" font-size="10" letter-spacing="1" fill="#8a8478">VUE EN PLAN</text>${pl}<text x="${pad - 40}" y="${yE - 22}" font-size="10" letter-spacing="1" fill="#8a8478">ÉLÉVATION</text>${el}
    <text x="${W / 2}" y="${H - 6}" text-anchor="middle" ${ft} fill="#555">${lab} — longueur totale ${fmt(Lt, 2)} m${gr < 100 ? ` — biais ${fmt(gr, 1)} gr` : ""}</text></svg>`;
}
function tabRes(st, X, R) {
  const RS = resultsOf(st, X, R);
  if (RS.err) return `<p class="qnote" style="padding:20px">${RS.err}</p>`;
  const f3_ = v => fmt(v, 3), f2_ = v => fmt(v, 2), mc = RS.mods.includes("MC120"), bt = RS.mods.includes("BT");
  const t1 = `<table class="qtab qres5"><thead><tr class="qh2"><th class="ql">Travée</th><th>L (m)</th><th>g<sub>0</sub> (t/ml)</th><th>q<sub>sup</sub> (t/ml)</th><th>Âme épaissie (t)</th><th>Abouts (t)</th><th>Entretoises (t)</th><th>G travée (t)</th><th>S<sub>Bc</sub> (t)</th><th>δ<sub>Bc</sub></th>${bt ? "<th>S<sub>Bt</sub> (t)</th><th>δ<sub>Bt</sub></th>" : ""}${RS.mods.filter(k => /^M[CE]/.test(k)).map(k => `<th>δ<sub>${CHG.find(c => c[0] === k)[1]}</sub></th>`).join("")}</tr></thead><tbody>
    ${RS.spans.map(t => `<tr><td class="qtx">T${t.i + 1}</td><td class="qo">${f2_(t.L)}</td><td class="qo">${f3_(RS.g0)}</td><td class="qo">${f3_(RS.qs.p)}</td><td class="qo">${f2_(t.W.ame)}</td><td class="qo">${f2_(t.W.about)}</td><td class="qo">${f2_(t.W.ent)}</td><td class="qo"><b>${f2_(t.G)}</b></td><td class="qo">${f2_(t.SBc)}</td><td class="qo"><b>${f3_(t.dBc)}</b></td>${bt ? `<td class="qo">${f2_(t.SBt)}</td><td class="qo"><b>${f3_(t.dBt)}</b></td>` : ""}${RS.mods.filter(k => /^M[CE]/.test(k)).map(k => `<td class="qo"><b>${f3_(t.d[k])}</b></td>`).join("")}</tr>`).join("")}</tbody></table>`;
  const cols = RS.mods.map(k => [k, CHG.find(c => c[0] === k)[1] + (["AL", "CD", "CE"].includes(k) ? "" : "×δ")]);
  const t2 = `<table class="qtab qres5"><thead><tr class="qh2"><th class="ql">Appui</th><th>G<sub>0</sub></th><th>Q<sub>sup</sub> min</th><th>Q<sub>sup</sub> max</th><th>G max</th>${cols.map(c => `<th>${c[1]}</th>`).join("")}<th>Trottoirs</th><th>Q max</th></tr></thead><tbody>
    ${RS.lines.map(l => { const qm = Math.max(...cols.map(c => l.q[c[0]])); return `<tr><td class="qtx"><b>${l.name}</b></td><td class="qo">${f2_(l.G)}</td><td class="qo">${f2_(l.Qn)}</td><td class="qo">${f2_(l.Qx)}</td><td class="qo"><b>${f2_(l.G + l.Qx)}</b></td>${cols.map(c => `<td class="qo${l.q[c[0]] === qm ? " qmx" : ""}">${f2_(l.q[c[0]])}</td>`).join("")}<td class="qo">${f2_(l.tr)}</td><td class="qo"><b>${f2_(qm + l.tr)}</b></td></tr>`; }).join("")}</tbody></table>`;
  const co = RS.co, pd = PD(st), Lt = RS.SG.L.reduce((a, b) => a + b, 0), W = 1000, pad = 70, sc = (W - 2 * pad) / Lt, X0 = x => pad + x * sc;
  const joints = new Set(); { let a = 0; RS.SG.groups.forEach(g => { a += g; if (a < RS.SG.n) joints.add(a); }); }
  const sx = [0]; RS.SG.L.forEach(L => sx.push(sx[sx.length - 1] + L));
  const abP = ABT(st) * sc, jg = max(1.5, JNT(st) * sc), dj = jg / 2 + abP;   // abouts : le tablier dépasse l'axe d'appui
  let ev = ""; RS.SG.L.forEach((L, i) => { const a = X0(sx[i]), b = X0(sx[i + 1]), ga = joints.has(i) ? jg / 2 : i === 0 ? -abP : 0, gb = joints.has(i + 1) ? jg / 2 : i === RS.SG.n - 1 ? -abP : 0;
    ev += `<path d="M${a + ga} 68.5H${b - gb}" stroke="#1f2430" stroke-width="3" stroke-linecap="butt"/><text x="${(a + b) / 2}" y="12" text-anchor="middle" font-size="10.5" fill="#777">T${i + 1} — ${fmt(L, 2)} m</text>`; });
  sx.forEach((x, k) => { const t = c => `<path d="M${c} 70.5l-5 9h10z" fill="#fff" stroke="#1a1a1a" stroke-width=".7"/>`; ev += joints.has(k) ? t(X0(x) - dj) + t(X0(x) + dj) : t(X0(x)); });
  const sp = Math.min(...RS.SG.L) * sc;
  const rows = [["G", l => l.G * pd.inf, l => l.G * pd.sup, "G"], ["Q<sub>sup</sub>", l => l.Qn, l => l.Qx, "QS"],
    ...RS.mods.map(k => [CHG.find(c => c[0] === k)[1] + (["AL", "CD", "CE"].includes(k) ? "" : "×δ"), l => l.qn[k], l => l.q[k], k]), ...(RS.lines.some(l => l.tr > 0) ? [["Trottoirs", l => l.trn, l => l.tr, "TR"]] : [])];
  /* combinaisons (BAEL / BPEL, Fascicule 61 titre II) : A, B et trottoirs ensemble ; charges militaires et convois exceptionnels à part */
  const AB = ["AL", "BC", "BT"], CMB = [["ELS-QP", 1, 0, 0], ["ELS-FREQ", 1, 0.6, 0], ["ELS-RARE", 1, 1.2, 1], ["ELU", 1.35, 1.605, 1.35]];
  const comb = (l, [n, gG, kA, kM]) => { const ab = RS.mods.filter(k => AB.includes(k)), mi = RS.mods.filter(k => !AB.includes(k));
    const aMx = ab.length ? Math.max(...ab.map(k => l.q[k])) + l.tr : l.tr, aMn = ab.length ? Math.min(...ab.map(k => l.qn[k])) + l.trn : l.trn, mMx = mi.length ? Math.max(...mi.map(k => l.q[k])) : 0, mMn = mi.length ? Math.min(...mi.map(k => l.qn[k])) : 0;
    const Gx = l.G * pd.sup + l.Qx, Gn = l.G * pd.inf + l.Qn; return [Gn + Math.min(kA * aMn, kM * mMn, 0), gG * Gx + max(kA * aMx, kM * mMx)]; };
  const tot = l => { const mx = RS.mods.length ? Math.max(...RS.mods.map(k => l.q[k])) : 0, mn = RS.mods.length ? Math.min(...RS.mods.map(k => l.qn[k])) : 0; return [l.G * pd.inf + l.Qn + mn + l.trn, l.G * pd.sup + l.Qx + mx + l.tr]; };
  /* clic sur une valeur : charge prépondérante (combinaisons), position de la charge dessinée (véhicules), ligne d'influence de la réaction en fond */
  const sel = String(st._ld || "").split("|"), sl = RS.lines[+sel[0]], sm = +sel[2]; let sk = sel[1], cap = "Clique sur une valeur d'un tableau : la charge qui la produit est dessinée sur l'élévation, avec en fond la ligne d'influence de la réaction de l'appui.", gov = "";
  const nmOf = k => k === "G" ? "Poids propre G" : k === "QS" ? "Superstructures Q<sub>sup</sub>" : k === "TR" ? "Trottoirs" : (CHG.find(c => c[0] === k) || [0, k])[1];
  const PX = x => X0(sl.off + x * (sl.kx || 1)), yD = 67;
  const truck = (xs, mil, cab) => { const a = PX(Math.min(...xs) - 1.1), b = PX(Math.max(...xs) + 1.1), w = b - a, hb = mil ? 11 : 13, fb = mil ? "#9aa57a" : "#dfe7f1", fc = mil ? "#6b7a4b" : "#b03a2e";
    let o = `<rect x="${a.toFixed(1)}" y="${yD - 5 - hb}" width="${w.toFixed(1)}" height="${hb}" rx="2" fill="${fb}" stroke="#2b3440" stroke-width=".7"/>`;
    if (cab) { const cw = Math.min(w * 0.28, 2.2 * sc); o += `<path d="M${(b - cw).toFixed(1)} ${yD - 5 - hb}h${(cw - 3).toFixed(1)}l3 5v${hb - 5}h${(-cw).toFixed(1)}z" fill="${fc}" stroke="#2b3440" stroke-width=".7"/><rect x="${(b - cw + 2).toFixed(1)}" y="${yD - 3 - hb}" width="${(cw * 0.45).toFixed(1)}" height="4" fill="#cfe3f5"/>`; }
    if (mil) o += `<rect x="${(a + w * 0.3).toFixed(1)}" y="${yD - 9 - hb}" width="${(w * 0.35).toFixed(1)}" height="4" rx="1.5" fill="#6b7a4b" stroke="#2b3440" stroke-width=".6"/>`;
    xs.forEach(x => { o += `<circle cx="${PX(x).toFixed(1)}" cy="${yD - 3.4}" r="3.3" fill="#2b2e36"/><circle cx="${PX(x).toFixed(1)}" cy="${yD - 3.4}" r="1.2" fill="#c9ced6"/>`; }); return o; };
  const tank = (a0, b0) => { const a = PX(a0), b = PX(b0), w = b - a; let o = `<rect x="${a.toFixed(1)}" y="${yD - 7}" width="${w.toFixed(1)}" height="7" rx="3.5" fill="#4b5436" stroke="#1f2418" stroke-width=".7"/>`;
    for (let k = 1; k < 6; k++) o += `<circle cx="${(a + w * k / 6).toFixed(1)}" cy="${yD - 3.5}" r="2" fill="#2b2e22"/>`;
    o += `<path d="M${(a + w * 0.08).toFixed(1)} ${yD - 7}l${(w * 0.08).toFixed(1)} -6h${(w * 0.7).toFixed(1)}l${(w * 0.06).toFixed(1)} 6z" fill="#6b7a4b" stroke="#1f2418" stroke-width=".7"/><rect x="${(a + w * 0.34).toFixed(1)}" y="${yD - 18}" width="${(w * 0.3).toFixed(1)}" height="5.5" rx="2" fill="#5a6640" stroke="#1f2418" stroke-width=".7"/><path d="M${(a + w * 0.64).toFixed(1)} ${yD - 15.5}h${(w * 0.42).toFixed(1)}" stroke="#1f2418" stroke-width="1.6"/>`; return o; };
  const trailer = (a0, b0) => { const a = PX(a0), b = PX(b0), w = b - a, n = max(3, Math.round((b0 - a0) / 1.6)); let o = `<rect x="${a.toFixed(1)}" y="${yD - 9}" width="${w.toFixed(1)}" height="3.5" fill="#8b95a5" stroke="#2b3440" stroke-width=".6"/><rect x="${(a + w * 0.1).toFixed(1)}" y="${yD - 21}" width="${(w * 0.8).toFixed(1)}" height="12" rx="1.5" fill="#cbd2dc" stroke="#2b3440" stroke-width=".7"/>`;
    for (let k = 0; k < n; k++) o += `<circle cx="${(a + w * (k + 0.5) / n).toFixed(1)}" cy="${yD - 3}" r="2.6" fill="#2b2e36"/>`; return o; };
  const band = (a0, b0, q, qm, lab) => { const a = PX(a0), b = PX(b0), h = 7 + 13 * Math.abs(q) / qm; return `<rect x="${a.toFixed(1)}" y="${(yD - 1 - h).toFixed(1)}" width="${max(b - a, 1).toFixed(1)}" height="${h.toFixed(1)}" fill="url(#qra)" stroke="#c0392b" stroke-width=".7"/>${lab ? `<text x="${((a + b) / 2).toFixed(1)}" y="${(yD - 4 - h).toFixed(1)}" text-anchor="middle" font-size="9.5" fill="#c0392b">${lab}</text>` : ""}`; };
  const drawLoad = (k, A) => { if (!A) return ""; let o = ""; const pts = A.pts.slice().sort((p, q) => p[0] - q[0]).map(p => p[0]), n = { BC: 3, BT: 2, ME80: 2, ME120: 2 }[k];
    if (pts.length && n) for (let i = 0; i < pts.length; i += n) o += truck(pts.slice(i, i + n), /^ME/.test(k), true);
    else if (pts.length) pts.forEach(x => { o += `<path d="M${PX(x).toFixed(1)} ${yD - 30}V${yD - 2}" stroke="#c0392b" stroke-width="1.3"/><path d="M${PX(x).toFixed(1)} ${yD - 1}l-3 -6h6z" fill="#c0392b"/>`; });
    const qm = Math.max(1e-6, ...A.ivs.map(v => Math.abs(v[2])));
    A.ivs.forEach(([a, b, q]) => { const a_ = Math.min(a, b), b_ = Math.max(a, b); o += /^MC/.test(k) ? tank(a_, b_) : /^C[DE]$/.test(k) ? trailer(a_, b_) : band(a_, b_, q, qm, ""); }); return o; };
  let il = "";
  if (sl) { const amp = 34, ys = sl.il.map(p => p[1]), ym = Math.max(1e-6, ...ys.map(Math.abs)), yb = 68.5, path = sl.il.map(([x, y], i) => `${i ? "L" : "M"}${PX(x).toFixed(1)} ${(yb - amp * y / ym).toFixed(1)}`).join("");
    const yn = Math.min(...ys), xn_ = sl.il[ys.indexOf(yn)][0];   // ligne d'influence par-dessus le tablier (partie négative visible)
    il = `<path d="M${PX(0).toFixed(1)} ${yb}H${PX(sl.Lg).toFixed(1)}" stroke="rgba(37,99,235,.5)" stroke-width=".6" stroke-dasharray="3 2"/><path d="${path}L${PX(sl.Lg).toFixed(1)} ${yb}L${PX(0).toFixed(1)} ${yb}Z" fill="rgba(37,99,235,.13)" stroke="rgba(37,99,235,.8)" stroke-width="1"/>${yn < -1e-3 ? `<text x="${PX(xn_).toFixed(1)}" y="${(yb - amp * yn / ym + 10).toFixed(1)}" text-anchor="middle" font-size="9" fill="rgba(37,99,235,.95)">${fmt(yn, 3)}</text>` : ""}<text x="${PX(sl.il[ys.indexOf(Math.max(...ys))][0]).toFixed(1)}" y="${(yb - amp - 2).toFixed(1)}" text-anchor="middle" font-size="9" fill="rgba(37,99,235,.95)">${fmt(Math.max(...ys), 3)}</text><text x="${PX(sl.Lg).toFixed(1)}" y="${(yb - amp - 3).toFixed(1)}" text-anchor="end" font-size="9.5" fill="rgba(37,99,235,.85)">ligne d'influence de R(${sl.name})</text>`;
    const xs_ = X0(sl.x) + (sl.side === "g" ? -dj : sl.side === "d" ? dj : 0); ev += `<circle cx="${xs_}" cy="86" r="3.2" fill="#c0392b"/>`;
    let ci = -1; if (/^C\d$/.test(sk)) { ci = +sk.slice(1); const c = CMB[ci], ab = RS.mods.filter(k => AB.includes(k)), mi = RS.mods.filter(k => !AB.includes(k));
      const pick = (ks, f, best) => ks.reduce((r, k) => (r === null || best(f(k), f(r)) ? k : r), null);
      const kA = sm ? pick(ab, k => sl.q[k], (a, b) => a > b) : pick(ab, k => sl.qn[k], (a, b) => a < b), kM = sm ? pick(mi, k => sl.q[k], (a, b) => a > b) : pick(mi, k => sl.qn[k], (a, b) => a < b);
      const vA = kA ? c[2] * ((sm ? sl.q[kA] + sl.tr : sl.qn[kA] + sl.trn)) : 0, vM = kM ? c[3] * (sm ? sl.q[kM] : sl.qn[kM]) : 0;
      gov = c[2] === 0 && c[3] === 0 ? "" : sm ? (vM > vA ? kM : kA) : (vM < vA ? kM : kA); const T = comb(sl, c);
      cap = `<b>${c[0]}</b> ${sm ? "max" : "min"} sur <b>${sl.name}</b> : <b>${fmt(T[sm], 2)} t</b> — ${gov ? `charge prépondérante : <b>${nmOf(gov)}</b>${AB.includes(gov) && sl.ar.TR ? " + trottoirs" : ""}` : "charges permanentes seules"}.`;
      if (gov) { ev += drawLoad(gov, sl.ar[gov] && sl.ar[gov][sm]); if (AB.includes(gov) && sl.ar.TR) ev += drawLoad("TR", sl.ar.TR[sm]); } }
    else if (sl.ar && sl.ar[sk] !== undefined) { const A = sl.ar[sk][sm]; gov = sk;
      const v_ = sk === "G" ? sl.G * (sm ? pd.sup : pd.inf) : sk === "QS" ? (sm ? sl.Qx : sl.Qn) : sk === "TR" ? (sm ? sl.tr : sl.trn) : (sm ? sl.q[sk] : sl.qn[sk]);
      if (!A || (!A.pts.length && !A.ivs.length)) cap = `${nmOf(sk)} — ${sm ? "max" : "min"} sur ${sl.name} : aucune position défavorable (pas de soulèvement).`;
      else { ev += drawLoad(sk, A); cap = `<b>${nmOf(sk)}</b> — réaction ${sm ? "maximale" : "minimale"} sur <b>${sl.name}</b> : <b>${fmt(v_, 2)} t</b>.`; } } }
  const grp = []; RS.lines.filter(l => !l.hid).forEach(l => { const g = grp.find(o => Math.abs(o.x - l.x) < 1e-6); if (g) g.ls.push(l); else grp.push({ x: l.x, ls: [l] }); });   // appui à deux lignes d'appareils (joint) : une seule étiquette, colonnes g / d
  const cards = grp.map(g => { const two = g.ls.length > 1, cw = Math.max(two ? 236 : 130, Math.min(two ? 270 : 170, sp - 10)), nm = g.ls[0].name.replace(/ [gd]$/, "");
    const cell = (l, f, k, m) => { const id = `${RS.lines.indexOf(l)}|${k}|${m}`; return `<td class="qld${st._ld === id ? " on" : ""}" data-ld="${id}">${f2_(f(l))}</td>`; }, hd = two ? `<tr><th></th>${g.ls.map(l => `<th colspan="2" class="qrs">${l.side === "g" ? "côté gauche" : "côté droit"}</th>`).join("")}</tr>` : "";
    return `<div class="qrc" style="left:${(X0(g.x) / W * 100).toFixed(3)}%;width:${cw}px"><b>${nm}</b><table><thead>${hd}<tr><th></th>${g.ls.map(() => "<th>min</th><th>max</th>").join("")}</tr></thead><tbody>
      ${rows.map(r => `<tr class="${gov && gov === r[3] && sl && g.ls.includes(sl) ? "qgov" : ""}"><td>${r[0]}</td>${g.ls.map(l => cell(l, r[1], r[3], 0) + cell(l, r[2], r[3], 1)).join("")}</tr>`).join("")}${CMB.map((c, ci) => `<tr class="qrt${ci ? " qrt2" : ""}"><td>${c[0]}</td>${g.ls.map(l => { const T = comb(l, c); return cell(l, () => T[0], "C" + ci, 0) + cell(l, () => T[1], "C" + ci, 1); }).join("")}</tr>`).join("")}</tbody></table></div>`; }).join("");
  if (sl && gov && sl.nvG && sl.nvG[gov]) { const nv_ = sl.nvG[gov][sm]; cap += ` <span class="qnvb">${nv_} voie${nv_ > 1 ? "s" : ""} chargée${nv_ > 1 ? "s" : ""}${gov === "BC" ? ` — ${nv_} file${nv_ > 1 ? "s" : ""} de camions` : gov === "BT" ? ` — ${Math.min(2, nv_)} tandem${Math.min(2, nv_) > 1 ? "s" : ""}` : ""}</span>`; }
  const vis = `<section class="qpan qrv"><h4>Réactions d'appui par ligne — valeurs caractéristiques (t)</h4><div class="qrvw"><p class="qldc">${cap}</p><svg viewBox="0 0 ${W} 92" xmlns="http://www.w3.org/2000/svg" font-family="Arial,sans-serif"><defs><pattern id="qrh" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#fff"/><line x1="0" y1="0" x2="0" y2="6" stroke="#b5b5b5" stroke-width=".7"/></pattern><pattern id="qra" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill="rgba(192,57,43,.08)"/><line x1="0" y1="0" x2="0" y2="5" stroke="rgba(192,57,43,.55)" stroke-width=".8"/></pattern></defs>${ev}${il}</svg><div class="qrcs" style="--qrh:${(rows.length + 5) * 17 + 64}px">${cards}</div></div>
    <p class="qnote">G : structure porteuse pondérée (${fmt(pd.inf, 2)} / ${fmt(pd.sup, 2)}), Q<sub>sup</sub> min / max ; charges par lignes d'influence, majorées par δ sauf A(l) et convois D, E ; min négatif : soulèvement. Combinaisons, avec G = structure + Q<sub>sup</sub> et Q = max(A, Bc, Bt) + trottoirs : ELS-QP = G ; ELS-FREQ = G + 0,6 Q ; ELS-RARE = G + 1,2 Q ou G + charge militaire / exceptionnelle ; ELU = 1,35 G<sub>max</sub> + 1,605 Q ou 1,35 G<sub>max</sub> + 1,35 charge militaire / exceptionnelle (min : G<sub>min</sub> + combinaison la plus défavorable).</p></section>`;
  return `<div class="qs5"><section class="qpan"><h4>Poids des travées et majoration dynamique (art. 5.5)</h4>${t1}
      <div class="qmath qsm">${KX(`\\delta = 1 + \\dfrac{0{,}4}{1 + 0{,}2\\,L} + \\dfrac{0{,}6}{1 + 4\\,G/S}`, 1)}</div>
      <p class="qnote">Pont de ${RS.CL.cl}${RS.CL.cl === 1 ? "re" : "e"} classe, ${co.nv} voie(s) de ${f3_(co.vlarg)} m : a<sub>1</sub> = ${f2_(co.a1)}, a<sub>2</sub> = ${f3_(co.a2)}, Bc : ${co.nf} file(s), b<sub>c</sub> = ${f2_(co.bc)}${bt ? `, Bt : ${co.nt} tandem(s), b<sub>t</sub> = ${f2_(co.bt)}` : ""}. S = charge B maximale placée sur la travée (b<sub>c</sub> ou b<sub>t</sub> compris).</p></section>
    ${vis}</div>`;
}
const KEY = "hb:act-superstructures:v3";
/* pas de défilement : la feuille est réduite pour tenir dans la hauteur de l'écran */
function fit(el) { const sh = el.querySelector(".qsheet, .qchoose"); if (!sh || matchMedia("print").matches || innerWidth < 900) { if (sh) sh.style.zoom = ""; return; }
  sh.style.zoom = ""; const top = sh.getBoundingClientRect().top, av = innerHeight - top - 12, h = sh.offsetHeight;
  let z = 1; for (let k = 0; k < 4 && sh.offsetHeight * z > av + 1; k++) { z = max(0.62, z * av / (sh.offsetHeight * z)); sh.style.zoom = String(z); } }
addEventListener("resize", () => { const el = document.getElementById("custom"); if (el && el.classList.contains("on")) fit(el); });
const load = () => { try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.deck && s.g) { ["g", "d"].forEach(sd => { const S = s[sd]; if (!S) return; if (S.ret === "bn4a" || S.ret === "bn1") { S.ret = "bn4"; if (S.ecr == null) S.ecr = "0"; }
          if (S.ecr == null) { S.ecr = S.ret === "bn4" ? "1" : "0"; if (S.ret === "bn4" && String(S.retP) === "0.165") S.retP = "0.065"; } if (S.ecrP == null) S.ecrP = ECR_P; });
        if (s.deck && s.type === "vipp" && s.deck.eg == null) { const b = beamsOf(s.deck); s.deck.eg = String(+b.eg.toFixed(3)); s.deck.ed = String(+b.ed.toFixed(3)); } return s; } } catch (e) {} return DEF("vipp"); };
const save = st => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} };
const getP = (st, p) => p.split(".").reduce((o, k) => o?.[k], st);
const setP = (st, p, v) => { const ks = p.split("."), last = ks.pop(); ks.reduce((o, k) => (o[k] = o[k] ?? {}), st)[last] = v; };
const SYMK = ["mor", "cc", "bd", "mb", "bm", "ret", "cor", "ecr"];
function syncD(st) { if (!st.symD || !st.g) return; st.d = JSON.parse(JSON.stringify(st.g));
  SYMK.forEach(k => { if (st.kk["g_" + k]) st.kk["d_" + k] = Object.assign({}, st.kk["g_" + k]); else delete st.kk["d_" + k];
    if (st.gg) { if (st.gg["g_" + k] != null) st.gg["d_" + k] = st.gg["g_" + k]; else delete st.gg["d_" + k]; }
    if (st.cr && st.cr["g_" + k] != null) st.cr["d_" + k] = st.cr["g_" + k]; }); }
const fixRv = st => ["g", "d"].forEach(sd => { const S = st[sd]; if (S && S.tr === "1" && nb(S.rv) === null) S.rv = String(+sideW(S).rv.toFixed(3)); });
const model = st => { fixRv(st); syncD(st); const X = Object.assign({}, st, expand(st)); return { X, R: compute(X) }; };
const stripIn = h => h.replace(/<input type="checkbox"[^>]*>/g, m => /checked/.test(m) ? "C" : "R").replace(/<input[^>]*value="([^"]*)"[^>]*>/g, (m, v) => v.replace(/&quot;/g, '"')).replace(/<select[^>]*>.*?<\/select>/gs, m => ((m.match(/<option[^>]*selected[^>]*>([^<]*)</) || [0, ""])[1]));

const page = {
  css: CSS,
  reset() { try { localStorage.removeItem(KEY); } catch (e) {} },
  render(el) {
    let st = load(); try { const tk = localStorage.getItem(KEY + ":tab"); if (tk) { localStorage.removeItem(KEY + ":tab"); if (!st.choose) st.tab = tk; } } catch (_) {}
    if (st.choose) {
      el.innerHTML = `<div class="qchoose"><div class="qch-h">Type de tablier</div><p class="qch-p">Choisis le type d'ouvrage : chacun part de sa coupe type d'équipements, modifiable ensuite et dessinée en temps réel. Seul le VIPP demande la répartition par poutre.</p>
        <div class="qcards">${CARDS.map(([k, sub, l, c, svg]) => `<button class="qcard" style="--c:${c}" data-type="${k}" data-sub="${sub}"><span class="qc-st">${k === "vipp" ? "q<sub>sup</sub> + bordereau par poutre" : "q<sub>sup</sub> global"}</span><b>${l}</b><span class="qc-sv">${svg}</span><span class="qc-go">Choisir →</span></button>`).join("")}</div></div>`;
      fit(el); el.onclick = e => { const b = e.target.closest("[data-type]"); if (!b) return; const d = DEF(b.dataset.type); if (b.dataset.sub) d.sub = b.dataset.sub; save(d); this.render(el); }; el.oninput = el.onchange = null; el._fi = null; return;
    }
    const vipp = st.type === "vipp"; if (!vipp && st.tab === "v") st.tab = "c"; if (!st.tab) st.tab = "s";
    const { X, R } = model(st), step = { s: 1, c: 2, g: 2, v: 2, l: 3, m: 4, r: 5 }[st.tab] || 1;
    const STEPS = [["s", "Structure porteuse"], ["c", "Superstructures"], ["l", "Largeurs et classe"], ["m", "Schéma statique"], ["r", "Résultats"]];
    const sub2 = step === 2 ? `<span class="qsub2">${[["c", "Coupe"], ["g", "Détail Q<sub>sup</sub>"], ...(vipp ? [["v", "Par poutre"]] : [])].map(([k, l]) => `<button data-tab="${k}" class="${st.tab === k ? "on" : ""}">${l}</button>`).join("")}</span>` : "";
    el.innerHTML = `<div class="qbar">${TYSEL(st)}${STEPS.map(([k, l], i) => `<button data-tab="${k}" class="qstp${step === i + 1 ? " on" : ""}"><i>${i + 1}</i>${l}</button>`).join("")}${sub2}<span class="qouv">Ouvrage :<input class="qi qt" data-p="ouvrage" value="${esc(st.ouvrage)}"></span></div>
      <div class="qsheet">${st.tab === "s" ? tabStruct(st, X, R) : st.tab === "c" ? tabCoupe(st, X, R) : st.tab === "g" ? tabCoupe(st, X, R) + qWin(st, X, R) : st.tab === "v" ? `<div class="qtitle">DÉTAIL DE CALCUL DES SUPERSTRUCTURES À RENTRER AU BORDEREAU VIPP</div>${tabVipp(st, X, R)}` : st.tab === "l" ? tabClasse(st, X, R) : st.tab === "m" ? tabStat(st) : tabRes(st, X, R)}</div>`;
    fit(el);
    if (st.tab === "s" && st.type === "draw") bindEditor(el, st, () => { const sc = drawSec(st); if (sc.B > 0) st.deck.B = String(+sc.B.toFixed(3)); save(st); }, () => rerender());
    const reH = () => { return; if (st.tab !== "s") return; const box = el.querySelector("#qdraw"); if (!box) return;
      attachHandles(box, st, () => { cancelAnimationFrame(this._raf); this._raf = requestAnimationFrame(() => { const m = model(st); box.innerHTML = drawCoupe(st, m.X, m.R, { bare: true }); el.querySelector("#qsum").innerHTML = sumStruct(st); reH(); }); }, () => rerender()); };
    reH();
    const rerender = () => { save(st); const f = document.activeElement?.dataset?.p; this.render(el); if (f) { const n = el.querySelector(`[data-p="${f}"]`); if (n) { n.focus(); if (n.setSelectionRange) { const v = n.value; n.setSelectionRange(v.length, v.length); } } } };
    el.oninput = e => { const t = e.target; if (!t.dataset.p || t.tagName === "SELECT") return; setP(st, t.dataset.p, t.value); save(st); if (t.dataset.p === "ouvrage") return;
      const m = model(st);
      if (st.tab === "s") { const qe = el.querySelector("#qentr"); if (qe) qe.value = fmt(beamsOf(st.deck).e, 3);
        const fg = el.querySelector("#qedfig"); if (fg) fg.innerHTML = edFig(st);
        if (st.sel1 === "dalle") { const nN = el.querySelector('[data-calc="drN"]'), eqd = el.querySelector("#qdreq"); if (nN || eqd) { const pn = document.createElement("div"); pn.innerHTML = edPanel(st); if (nN) nN.value = pn.querySelector('[data-calc="drN"]').value; if (eqd && pn.querySelector("#qdreq")) eqd.innerHTML = pn.querySelector("#qdreq").innerHTML; } } const am = el.querySelector('[data-calc="ame"]'); if (am) { const bp = BM(st); am.value = fmt((nb(bp.e1) ?? 0) + (nb(bp.epam) ?? 0), 3); } el.querySelector("#qdraw").innerHTML = drawCoupe(st, m.X, m.R, { bare: true }); el.querySelector("#qsum").innerHTML = sumStruct(st); reH(); return; }
      if (st.tab === "l" || st.tab === "m") { clearTimeout(this._t); this._t = setTimeout(rerender, 400); return; }
      if (st.tab === "c") { const qe = el.querySelector("#qentr"); if (qe) qe.value = fmt(beamsOf(st.deck).e, 3);
        el.querySelectorAll("[data-calc]").forEach(c => { const [a, b] = c.dataset.calc.split("."), sw = a === "lc" ? null : sideW(st[a]);
          c.value = a === "lc" ? fmt((nb(st.deck.B) ?? 0) - sideW(st.g).rv - sideW(st.d).rv, 3) : fmt({ bm: sw.wbm, bmL: sw.wbm, bdH: sw.hbd, bdL: sw.wbd, mbE: sw.mb, rv: sw.rv }[b] ?? 0, 3); }); el.querySelector("#qdraw").innerHTML = drawCoupe(st, m.X, m.R, { hl: st._hl }); el.querySelectorAll("[data-qt]").forEach(c => { c.textContent = f3(m.R.tD[c.dataset.qt]); }); }
      else if (st.tab === "g" && /^[gd]\./.test(t.dataset.p)) { if (t.dataset.p[0] === "d") st.symD = false; else syncD(st); save(st); clearTimeout(this._t); this._t = setTimeout(rerender, 450); }
      else if (st.tab === "g") { el.querySelectorAll("[data-o]").forEach(c => { const [k, i, f] = c.dataset.o.split("."); let v;
          if (f) v = m.R[k][+i]?.[f]; else { const T = m.R[k]; v = i === "pk" ? fmt(T.p * 10, 2) : i === "mnk" ? fmt(T.mn * 10, 2) : i === "mxk" ? fmt(T.mx * 10, 2) : T[i]; }
          c.textContent = f3(v); }); }
      else { clearTimeout(this._t); this._t = setTimeout(rerender, 350); } };
    el.onchange = e => { const t = e.target;
      if (t.dataset.chk) { setP(st, t.dataset.chk, t.checked ? "1" : "0"); save(st); rerender(); return; }
      if (t.dataset.retsel) { const sd = t.dataset.retsel, S = st[sd], [r, g] = t.value.split("+"); if (!r) return; if (sd === "d") st.symD = false; S.ret = r; S.ecr = g ? "1" : "0"; S.retP = RET[r][1]; syncD(st); save(st); rerender(); return; }
      if (t.id === "qdxf" && t.files && t.files[0]) { const fl = t.files[0]; fl.text().then(txt => { const raw = readDXF(txt);
          if (!raw.polys.length) { alert("Aucune polyligne fermée trouvée dans ce DXF. Dessine la section en polylignes fermées (contour béton, évidements)."); return; }
          const unit = guessUnit(raw); st.dxf = { raw, file: fl.name, unit, layer: "*", sec: dxfSection(raw, "*", unit) }; st.type = "dxf"; st.deck.B = String(+st.dxf.sec.B.toFixed(3)); rerender(); }); return; }
      if (t.dataset.dxu || t.dataset.dxl) { if (t.dataset.dxu) st.dxf.unit = t.value; else st.dxf.layer = t.value; st.dxf.sec = dxfSection(st.dxf.raw, st.dxf.layer, st.dxf.unit) || st.dxf.sec; st.deck.B = String(+st.dxf.sec.B.toFixed(3)); rerender(); return; }
      if (t.dataset.ty && t.value === "draw") { if (st.type !== "draw" && st.type !== "dxf") st._prevType = st.type === "psid" ? "psid" : st.type; const d = DRW(st); if (!d.cs.length) d.cs = drawFromType(st); st.type = "draw"; d.mode = "edit"; const sc = drawSec(st); st.deck.B = String(+sc.B.toFixed(3)); rerender(); return; }
      if (t.dataset.edg) { DRW(st).grid = t.value; rerender(); return; }
      if (t.dataset.edx != null && st.draw && st.draw.sel) { const v = nb(t.value); if (v !== null) { st.draw.cs[st.draw.sel[0]].pts[st.draw.sel[1]][+t.dataset.edx] = v; const sc = drawSec(st); st.deck.B = String(+sc.B.toFixed(3)); } rerender(); return; }
      if (t.dataset.ty && t.value === "dxf") { if (!st.dxf) { t.value = st.type === "psid" ? (st.sub === "p" ? "psidp" : "psida") : st.type; el.querySelector("#qdxf").click(); return; } st.type = "dxf"; st.deck.B = String(+st.dxf.sec.B.toFixed(3)); rerender(); return; }
      if (t.dataset.ty) { const ty = t.value.startsWith("psid") ? "psid" : t.value, n = DEF(ty);
        n.sub = ty === "psid" ? (t.value === "psidp" ? "p" : "a") : undefined; ["g", "d", "symD", "kk", "gg", "cr", "surf", "ouvrage", "sep", "sepS", "dxf"].forEach(k => { if (st[k] !== undefined) n[k] = st[k]; });
        n.deck.B = st.deck.B; n.tab = "s"; n.ct = "t"; ["lt", "stat"].forEach(k => { if (st[k]) n[k] = st[k]; }); st = n; rerender(); return; }
      if (t.matches("select[data-p]")) { setP(st, t.dataset.p, t.value); const mt = t.dataset.p.match(/^([gd])\.ret$/); if (mt) st[mt[1]].retP = t.value === "gba" ? "0.25" : RET[t.value][1]; rerender(); }
      if (t.dataset.c) { setP(st, t.dataset.c, t.checked); rerender(); } };
    if (!el._fiB) { el.addEventListener("focusin", e => el._fi && el._fi(e)); el._fiB = 1; }
    el._fi = e => { const p = e.target.dataset?.p; if (st.tab !== "c" || !p) return; const h = hlOf(p); if (h === st._hl) return; st._hl = h; const m = model(st);
      const qs_ = el.querySelector("#qschema"); if (qs_) qs_.innerHTML = schemaOf(st, h); el.querySelector("#qdraw").innerHTML = drawCoupe(st, m.X, m.R, { hl: h }); };
    if (!this._esc) { this._esc = 1; document.addEventListener("keydown", ev => { if (ev.key === "Escape" && document.querySelector(".qmodal")) { const c = document.querySelector('.qmx'); if (c) c.click(); } }); }
    el.onclick = e => { if (e.target.classList && e.target.classList.contains("qmodal")) { st.tab = "c"; rerender(); return; }
      const ld = e.target.closest && e.target.closest("[data-ld]"); if (ld) { st._ld = st._ld === ld.dataset.ld ? "" : ld.dataset.ld; rerender(); return; } const tg = e.target.closest && e.target.closest("#qdraw path[data-tag]");
      if (tg && st.tab === "s" && tg.dataset.tag) { st.sel1 = tg.dataset.tag; rerender(); return; }
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.edclose) { st.sel1 = null; rerender(); return; }
      if (b.dataset.hdp) { st.hd = Object.assign(HD(st), { prof: b.dataset.hdp }); rerender(); return; }
      if (b.dataset.pt) { st.pt = b.dataset.pt; rerender(); return; }
      if (b.dataset.drf) { const f = +b.dataset.drf; st.dr = Object.assign({}, DR_TYP(f, nb(st.deck.B) ?? 10)); rerender(); return; }
      if (b.dataset.sk) { st.slab = Object.assign({}, st.slab || {}, { kind: b.dataset.sk }); st.sub = b.dataset.sk === "nerv" ? "p" : "a"; rerender(); return; }
      if (b.dataset.s1) { st.s1 = b.dataset.s1; rerender(); return; }
      if (b.dataset.dxfbtn) { el.querySelector("#qdxf").click(); return; }
      if (b.dataset.ed) { const d = DRW(st), k = b.dataset.ed;
        if (k === "edit" || k === "add" || k === "hole") { d.mode = k; d.cur = null; }
        else if (k === "delv" && d.sel) { const c = d.cs[d.sel[0]]; if (c.pts.length > 3) { c.pts.splice(d.sel[1], 1); d.sel = null; } }
        else if (k === "delc" && d.selC != null && d.cs[d.selC]) { d.cs.splice(d.selC, 1); d.selC = null; d.sel = null; }
        else if (k === "reset") { if (!confirm("Remplacer le dessin par la section type VIPP / PPBA / PSID choisie précédemment ?")) return; d.cs = drawFromType(Object.assign({}, st, { type: st._prevType || "vipp" })); d.sel = null; }
        const sc = drawSec(st); if (sc.B > 0) st.deck.B = String(+sc.B.toFixed(3)); rerender(); return; }
      if (b.dataset.tile && b.dataset.tile[0] === "d") st.symD = false;
      if (b.dataset.tile) { const [sd, k] = b.dataset.tile.split(":"), S = st[sd], BN = ["bn4", "gc"], D0 = SIDE();
        const fill = ks => ks.forEach(x => { if (!(nb(S[x]) > 0)) S[x] = D0[x]; });
        if (k === "COR") { if (S.cor === "none") { S.cor = S._cor || "pre"; fill(["corS", "corL", "corH", "morE"]); } else { S._cor = S.cor; S.cor = "none"; } }
        else if (k === "CC") { S.cc = S.cc === "0" ? "1" : "0"; if (S.cc === "1") fill(["ccH", "ccL"]); }
        else if (k === "TR") { S.tr = S.tr === "1" ? "0" : "1"; if (S.tr === "1") { fill(["bmE", "bdH", "bdL", "mbE"]); if (!(sideW(S).wbm > 0)) S.rv = String(+(sideW(Object.assign({}, S, { rv: null, bmL: D0.bmL })).rv).toFixed(3)); } }
        else if (k === "BN4" || k === "GC") { const r = k === "BN4" ? "bn4" : "gc"; S.ret = S.ret === r ? "none" : r; S.retP = RET[S.ret][1]; }
        else if (k === "ECR") { if (!BNG(S.ret)) return; S.ecr = S.ecr === "1" ? "0" : "1"; if (S.ecrP == null) S.ecrP = ECR_P; }
        else if (k === "GBA") { S.ret = S.ret === "gba" ? "none" : "gba"; S.retP = S.ret === "gba" ? "0.25" : "0"; }
        st.ct = sd; rerender(); return; }
      if (b.dataset.sep) { if (st.sep === "none") st.sep = "dba"; else { st._sep = st.sep; st.sep = "none"; } st._hl = st.sep === "none" ? null : "sep"; rerender(); return; }
      if (b.dataset.sym) { st.symD = !st.symD; syncD(st); st._hl = null; rerender(); return; }
      if (b.dataset.ct) { st.ct = b.dataset.ct; st._hl = null; rerender(); return; }
      if (b.dataset.retype) { if (confirm("Changer de type d'ouvrage ? La saisie actuelle sera remplacée par la coupe type du nouveau type.")) { save({ choose: true }); this.render(el); } return; }
      if (b.dataset.tab) { st.tab = b.dataset.tab; rerender(); }
      else if (b.dataset.add) { const k = b.dataset.add; st[k].push(k === "xs" ? E("", "", "", "", "", "2.3", "0.80", "1.20", { x: "0" }) : E("", "", "", "", "", "2.5", "0.95", "1.05", k === "xc" ? { x: "" } : { c: false, k: "" })); rerender(); }
      else if (b.dataset.del) { const [k, i] = b.dataset.del.split("."); st[k].splice(+i, 1); rerender(); } };
  },
  print() { const st = load(); if (st.choose) return ""; const { X, R } = model(st), so = structOf(st), CL = classeOf(st, X), RS = resultsOf(st, X, R);
    const res = RS.err ? "" : tabRes(st, X, R).replace(/<section class="qpan"><h4>([^<]*)<\/h4>/g, '<div class="p-h">$1</div>').replace(/<\/section>/g, "");
    return `<div class="p-h">1. Structure porteuse — ${tlab(st)}${st.ouvrage ? " — " + esc(st.ouvrage) : ""}</div><div class="qdraw">${drawCoupe(st, X, R, { bare: true, kp: 4.6 })}</div><div class="qmath">${sumStruct(st)}</div>
      <div class="p-h">2. Superstructures — coupe type</div><div class="qdraw">${drawCoupe(st, X, R, { kp: 4.6 })}</div>
      <div class="p-h">Détail de calcul des superstructures</div>${stripIn(tabGlobal(X, R))}` +
      (st.type === "vipp" ? `<div class="p-h qbreak">Superstructures à rentrer au bordereau VIPP</div>${stripIn(tabVipp(st, X, R))}` : "") +
      `<div class="p-h qbreak">3. Largeurs et classe du pont</div><div class="qdraw">${drawCoupe(st, X, R, { lanes: CL, kp: 4.6 })}</div>${stripIn(tabClasse(st, X, R).replace(/^[\s\S]*?<div class="qmath" id="qsum">/, '<div class="qmath">').replace(/<fieldset[\s\S]*$/, ""))}
      <div class="p-h">4. Schéma statique</div><div class="qdraw">${drawLong(statOf(st), st)}</div>
      <div class="p-h">5. Résultats</div>${res}`; },
  clair() { const st = load(); if (st.choose) return ""; const { X, R } = model(st), so = structOf(st), CL = classeOf(st, X); return `Poids propre de la structure : ${fmt(so.g, 3)} t/ml ; superstructures : ${fmt(R.tD.p, 3)} t/ml (min ${fmt(R.tD.mn, 3)}, max ${fmt(R.tD.mx, 3)}) ; pont de ${CL.cl}${CL.cl === 1 ? "re" : "e"} classe, ${CL.nv} voie(s).`; },
  model, DEF, TYPES, expand
};

HB.add("Actions sur les ponts", [{ id: "act-superstructures", t: "Poids des superstructures sur un tablier de pont (Q<sub>sup</sub>)", ref: "", desc: "",
  inputs: [], calc: () => ({ steps: [] }), page }]);
})(typeof window !== "undefined" ? window : globalThis);
