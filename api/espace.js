/* BridgeAI Studios — espace privé (fonction serveur Vercel unique)
 *
 * Accès réservé à UN compte GitHub (identifiant numérique ESPACE_GITHUB_ID). Chaque route vérifie la session
 * côté serveur ; sans configuration complète, l'espace reste fermé (503).
 *
 * Variables d'environnement Vercel (jamais dans ce dépôt public) :
 *   ESPACE_SECRET                 chaîne aléatoire ≥ 32 caractères (signature des sessions)
 *   ESPACE_GITHUB_CLIENT_ID       application OAuth GitHub (identité seulement, aucun droit demandé)
 *   ESPACE_GITHUB_CLIENT_SECRET
 *   ESPACE_GITHUB_ID              (facultatif) identifiant numérique du seul compte autorisé
 *   ATELIER_GITHUB_TOKEN          jeton fine-grained limité au dépôt privé de l'atelier (Contents + Actions : RW)
 *   facultatives : ATELIER_REPO, ATELIER_DATA_BRANCH (donnees), ATELIER_WORKFLOW (mission-espace.yml),
 *                  ESPACE_BASE_URL (https://www.bridgeaistudios.com), ESPACE_SESSION_DAYS (7),
 *                  ESPACE_SESSION_VERSION (changer la valeur déconnecte toutes les sessions)
 *
 * Routes (toutes via /api/espace?a=…) :
 *   page (GET /espace) · login · callback · logout (POST) · moi
 *   missions · mission&id= · fichier&id=&chemin= · creer · consigne · arret · accepter · refuser (POST)
 */
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const env = process.env;
const CFG = {
  secret: env.ESPACE_SECRET || '',
  clientId: env.ESPACE_GITHUB_CLIENT_ID || '',
  clientSecret: env.ESPACE_GITHUB_CLIENT_SECRET || '',
  allowedId: String(env.ESPACE_GITHUB_ID || '277296009'),   // compte GitHub khalidlebbar-source
  token: env.ATELIER_GITHUB_TOKEN || '',
  repo: env.ATELIER_REPO || 'khalidlebbar-source/atelier-ia-gc',
  branch: env.ATELIER_DATA_BRANCH || 'donnees',
  workflow: env.ATELIER_WORKFLOW || 'mission-espace.yml',
  base: (env.ESPACE_BASE_URL || 'https://www.bridgeaistudios.com').replace(/\/$/, ''),
  days: +env.ESPACE_SESSION_DAYS || 7,
  version: env.ESPACE_SESSION_VERSION || '1',
};
const COOKIE = '__Host-espace';
const STATE_COOKIE = '__Host-espace-etat';
const TYPES = ['dessin', 'document', 'calcul', 'autre'];
const POUR = ['claude', 'codex', 'les_deux'];
const MAX_UPLOAD = 3.2e6;           // octets décodés par requête (limite Vercel : 4,5 Mo encodés)

const configured = () => CFG.secret.length >= 32 && CFG.clientId && CFG.clientSecret && /^\d+$/.test(CFG.allowedId);

/* ───────────── utilitaires HTTP ───────────── */
const SEC_HEADERS = {
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Cache-Control': 'no-store, private',
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
};
function head(res, status, type, extra) {
  res.statusCode = status;
  for (const [k, v] of Object.entries({ ...SEC_HEADERS, ...(type ? { 'Content-Type': type } : {}), ...(extra || {}) })) res.setHeader(k, v);
}
function json(res, status, obj) { head(res, status, 'application/json; charset=utf-8'); res.end(JSON.stringify(obj)); }
function redirect(res, url, cookies) { head(res, 302, null, { Location: url }); if (cookies) res.setHeader('Set-Cookie', cookies); res.end(); }
function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
const cookie = (name, value, maxAge) => `${name}=${encodeURIComponent(value)}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;
async function readBody(req, limit) {
  if (req.body !== undefined && req.body !== null) {           // déjà lu par Vercel
    return typeof req.body === 'string' ? JSON.parse(req.body || '{}') : Buffer.isBuffer(req.body) ? JSON.parse(req.body.toString('utf8') || '{}') : req.body;
  }
  const chunks = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > limit) throw Object.assign(new Error('Requête trop volumineuse'), { status: 413 }); chunks.push(c); }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

/* ───────────── sessions signées ───────────── */
const b64u = (b) => Buffer.from(b).toString('base64url');
const sign = (s) => crypto.createHmac('sha256', CFG.secret).update(s).digest('base64url');
function makeSession(user) {
  const payload = b64u(JSON.stringify({ u: String(user.id), l: user.login, v: CFG.version, exp: Date.now() + CFG.days * 864e5 }));
  return payload + '.' + sign(payload);
}
function safeEqual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}
function readSession(req) {
  if (!configured()) return null;
  const raw = parseCookies(req)[COOKIE];
  if (!raw || raw.length > 1000) return null;
  const [payload, sig] = raw.split('.');
  if (!payload || !sig || !safeEqual(sig, sign(payload))) return null;
  try {
    const s = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (s.v !== CFG.version || !(s.exp > Date.now()) || !safeEqual(s.u, CFG.allowedId)) return null;
    return s;
  } catch (e) { return null; }
}
/* Requêtes de modification : même origine + en-tête personnalisé (protège contre les requêtes intersites). */
function sameOrigin(req) {
  const o = req.headers.origin;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  return req.headers['x-espace'] === '1' && !!o && (o === CFG.base || o === 'https://' + host);
}

/* ───────────── GitHub (dépôt privé de l'atelier) ───────────── */
async function gh(method, p, body, opts) {
  opts = opts || {};
  const r = await fetch((env.ESPACE_GITHUB_API || 'https://api.github.com') + p, {
    method,
    headers: {
      Authorization: 'Bearer ' + (opts.token || CFG.token),
      Accept: opts.raw ? 'application/vnd.github.raw' : 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'bridgeaistudios-espace',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (r.status === 204) return null;
  if (!r.ok) {
    const t = await r.text().catch(() => '');
    throw Object.assign(new Error(`GitHub ${r.status}`), { status: r.status, gh: true, detail: t.slice(0, 300) });
  }
  return opts.raw ? Buffer.from(await r.arrayBuffer()) : r.json();
}
const R = () => '/repos/' + CFG.repo;
const enc = (p) => p.split('/').map(encodeURIComponent).join('/');

async function ensureBranch() {
  try { return (await gh('GET', `${R()}/git/ref/heads/${CFG.branch}`)).object.sha; } catch (e) { if (e.status !== 404) throw e; }
  const readme = '# Données de l’espace privé BridgeAI Studios\n\nBranche écrite par le site (demandes, consignes, décisions) et par la boucle GitHub Actions (journal, livrables). Ne pas fusionner dans main.\n';
  const tree = await gh('POST', `${R()}/git/trees`, { tree: [{ path: 'README.md', mode: '100644', type: 'blob', content: readme }] });
  const commit = await gh('POST', `${R()}/git/commits`, { message: 'Création de la branche de données', tree: tree.sha, parents: [] });
  await gh('POST', `${R()}/git/refs`, { ref: `refs/heads/${CFG.branch}`, sha: commit.sha });
  return commit.sha;
}

/* Écrit plusieurs fichiers en UN commit ; `files` : [{ path, text } | { path, base64 }] ou une fonction async(lire) → files. */
async function commitFiles(message, build) {
  for (let essai = 0; essai < 4; essai++) {
    const head = await ensureBranch();
    const commit = await gh('GET', `${R()}/git/commits/${head}`);
    const files = typeof build === 'function' ? await build() : build;
    const tree = [];
    for (const f of files) {
      if (f.base64 !== undefined) {
        const blob = await gh('POST', `${R()}/git/blobs`, { content: f.base64, encoding: 'base64' });
        tree.push({ path: f.path, mode: '100644', type: 'blob', sha: blob.sha });
      } else if (f.supprimer) tree.push({ path: f.path, mode: '100644', type: 'blob', sha: null });
      else tree.push({ path: f.path, mode: '100644', type: 'blob', content: f.text });
    }
    const t = await gh('POST', `${R()}/git/trees`, { base_tree: commit.tree.sha, tree });
    const c = await gh('POST', `${R()}/git/commits`, { message, tree: t.sha, parents: [head] });
    try { await gh('PATCH', `${R()}/git/refs/heads/${CFG.branch}`, { sha: c.sha, force: false }); return c.sha; }
    catch (e) { if (e.status !== 422 || essai === 3) throw e; /* la boucle a publié entre-temps : on recommence */ }
  }
}
async function readText(p) {
  try { return (await gh('GET', `${R()}/contents/${enc(p)}?ref=${CFG.branch}`, null, { raw: true })).toString('utf8'); }
  catch (e) { if (e.status === 404) return null; throw e; }
}
async function readJson(p) { const t = await readText(p); return t ? JSON.parse(t) : null; }
async function listDir(p) {
  try { const r = await gh('GET', `${R()}/contents/${enc(p)}?ref=${CFG.branch}`); return Array.isArray(r) ? r : []; }
  catch (e) { if (e.status === 404) return []; throw e; }
}
const parseLines = (t) => (t || '').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean);

async function dispatch(m) {
  await gh('POST', `${R()}/actions/workflows/${encodeURIComponent(CFG.workflow)}/dispatches`,
    { ref: 'main', inputs: { mission: m.id, projet: m.projet, type: m.type || 'autre' } });
}

/* ───────────── validation ───────────── */
const ID_RE = /^\d{8}-\d{6}-[a-z0-9]{4}$/;
const bad = (msg) => Object.assign(new Error(msg), { status: 400, public: true });
function newId() {
  const d = new Date(), p = (n) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}-${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}-${crypto.randomBytes(2).toString('hex')}`;
}
const now = () => new Date().toISOString().replace(/\.\d+Z$/, 'Z');
function checkId(id) { if (!ID_RE.test(String(id || ''))) throw bad('Mission inconnue'); return id; }
function slug(s) {
  const v = String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  if (v.length < 2) throw bad('Nom de projet trop court');
  return v;
}
function text(s, max, nom) {
  const v = String(s || '').trim();
  if (!v) throw bad(`${nom} vide`);
  if (v.length > max) throw bad(`${nom} trop long (${max} caractères au plus)`);
  return v;
}
function cleanName(n) {
  const v = String(n || '').normalize('NFC').replace(/[\\/:*?"<>|\x00-\x1f]+/g, '_').replace(/^\.+/, '').trim().slice(0, 120);
  if (!v) throw bad('Nom de fichier invalide');
  return v;
}
function pieces(list, id) {
  const out = []; let total = 0;
  for (const f of (Array.isArray(list) ? list : []).slice(0, 10)) {
    const b64 = String(f.data || '');
    if (!/^[A-Za-z0-9+/=]*$/.test(b64)) throw bad('Fichier mal encodé');
    total += Math.floor(b64.length * 3 / 4);
    if (total > MAX_UPLOAD) throw bad('Pièces trop volumineuses pour un seul envoi : rechargez la page (envoi par morceaux).');
    out.push({ path: `missions/${id}/entrees/${cleanName(f.nom)}`, base64: b64, nom: cleanName(f.nom) });
  }
  return out;
}

/* ───────────── actions de l'espace ───────────── */
async function listMissions() {
  const ref = await ensureBranch();
  const tree = await gh('GET', `${R()}/git/trees/${ref}?recursive=1`);
  const ids = tree.tree.map((e) => (e.path.match(/^missions\/([^/]+)\/mission\.json$/) || [])[1]).filter((x) => x && ID_RE.test(x)).sort().reverse().slice(0, 40);
  const ms = await Promise.all(ids.map((id) => readJson(`missions/${id}/mission.json`).catch(() => null)));
  return ms.filter(Boolean).map((m) => ({ id: m.id, projet: m.projet, type: m.type, statut: m.statut, cycles: m.cycles || 0, cree_le: m.cree_le, maj_le: m.maj_le, parent: m.parent || null, archivee: !!m.archivee, resume: String(m.demande || '').slice(0, 140) }));
}

/* Classer / supprimer : seulement une mission terminée (jamais en attente ni en cours). */
const TERMINEE = (st) => !['en_attente', 'en_cours'].includes(st);
async function supprimerMission(id) {
  await commitFiles(`Mission ${id} supprimée`, async () => {
    const m = await readJson(`missions/${id}/mission.json`);
    if (!m) throw bad('Mission inconnue');
    if (!TERMINEE(m.statut)) throw bad('Arrêtez d’abord la mission : une mission en cours ne peut pas être supprimée.');
    const ref = await ensureBranch();
    const tree = await gh('GET', `${R()}/git/trees/${ref}?recursive=1`);
    return tree.tree.filter((e) => e.type === 'blob' && e.path.startsWith(`missions/${id}/`))
      .map((e) => ({ path: e.path, supprimer: true }));
  });
}

/* Consommation : uniquement des MESURES (API GitHub Actions, sorties JSON des CLI Claude et Codex).
   Les quotas Claude Max et ChatGPT ne sont pas exposés par une API : le site renvoie vers les pages officielles. */
let consoCache = null;
async function consommation() {
  if (consoCache && Date.now() - consoCache.t < 60000) return consoCache.v;
  const d = new Date();
  const mois = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  const runs = [];
  let erreurActions = null;
  try {
    for (let page = 1; page <= 3; page++) {
      const r = await gh('GET', `${R()}/actions/runs?per_page=100&page=${page}&created=${encodeURIComponent('>=' + mois + '-01')}`);
      runs.push(...(r.workflow_runs || []));
      if (!r.workflow_runs || r.workflow_runs.length < 100) break;
    }
  } catch (e) {
    erreurActions = e.status === 403 || e.status === 404 ? 'Le jeton ATELIER_GITHUB_TOKEN ne peut pas lire GitHub Actions : ajoutez la permission « Actions : Read-only ».' : `GitHub ${e.status || ''}`.trim();
  }
  // Règle de facturation GitHub : chaque tâche (job) est arrondie à la minute supérieure.
  const jobs = await Promise.all(runs.map((r) => gh('GET', `${R()}/actions/runs/${r.id}/jobs?per_page=100`).then((j) => j.jobs || []).catch(() => [])));
  let minutes = 0, enCours = 0;
  const parRun = {};
  runs.forEach((r, i) => {
    let m = 0;
    for (const j of jobs[i]) {
      if (!j.started_at) continue;
      const fin = j.completed_at ? Date.parse(j.completed_at) : Date.now();
      const ms = fin - Date.parse(j.started_at);
      if (ms > 0) m += Math.ceil(ms / 60000);
      if (!j.completed_at) enCours++;
    }
    minutes += m;
    parRun[r.id] = m;
  });
  const ref = await ensureBranch();
  const tree = await gh('GET', `${R()}/git/trees/${ref}?recursive=1`);
  const ids = tree.tree.map((e) => (e.path.match(/^missions\/([^/]+)\/mission\.json$/) || [])[1]).filter((x) => x && ID_RE.test(x)).sort().reverse().slice(0, 30);
  const ms = (await Promise.all(ids.map((id) => readJson(`missions/${id}/mission.json`).catch(() => null)))).filter(Boolean);
  const tot = { claude: {}, codex: {} };
  const missions = ms.map((m) => {
    const c = m.consommation || null;
    const deb = Date.parse(m.demarree_le || ''), fin = Date.parse(m.terminee_le || '');
    const duree = c && c.duree_s != null ? c.duree_s : (deb && fin && fin > deb ? Math.round((fin - deb) / 1000) : (deb && m.statut === 'en_cours' ? Math.round((Date.now() - deb) / 1000) : null));
    if (c && String(m.cree_le || '').startsWith(mois)) for (const k of ['claude', 'codex']) for (const [x, v] of Object.entries(c[k] || {})) if (typeof v === 'number') tot[k][x] = (tot[k][x] || 0) + v;
    return { id: m.id, projet: m.projet, statut: m.statut, cycles: m.cycles || 0, cree_le: m.cree_le, duree_s: duree, en_cours: m.statut === 'en_cours', consommation: c };
  });
  const v = {
    mois,
    actions: { erreur: erreurActions, minutes, limite: Number(env.ESPACE_ACTIONS_LIMITE || 2000), executions: runs.length, en_cours: enCours,
      source: `Durées des tâches GitHub Actions du dépôt ${CFG.repo} ce mois-ci, chacune arrondie à la minute supérieure (règle de facturation GitHub).` },
    jetons_mois: tot,
    missions,
    liens: { claude: 'https://claude.ai/settings/usage', codex: 'https://chatgpt.com/codex/settings/usage', github: 'https://github.com/settings/billing/usage' },
  };
  consoCache = { t: Date.now(), v };
  return v;
}

async function missionDetail(id, known) {
  const dir = `missions/${id}`;
  const entries = await listDir(dir);
  if (!entries.length) throw Object.assign(new Error('Mission introuvable'), { status: 404, public: true });
  const by = Object.fromEntries(entries.map((e) => [e.name, e]));
  const sub = async (name) => (by[name] && by[name].type === 'dir' ? (await gh('GET', `${R()}/git/trees/${by[name].sha}`)).tree.filter((e) => e.type === 'blob').map((e) => ({ nom: e.path, taille: e.size })) : []);
  const blob = async (name) => (by[name] ? (await gh('GET', `${R()}/git/blobs/${by[name].sha}`, null, { raw: true })).toString('utf8') : null);
  const jsha = by['journal.jsonl'] ? by['journal.jsonl'].sha : null;
  const [mission, journal, consignes, livrables, entrees] = await Promise.all([
    blob('mission.json').then((t) => JSON.parse(t || 'null')),
    jsha && jsha === known ? Promise.resolve(undefined) : blob('journal.jsonl').then(parseLines),
    blob('consignes.jsonl').then(parseLines),
    sub('livrables'), sub('entrees').then(groupParts),
  ]);
  // Version des livrables produite à chaque cycle : iterations/cycle-N/<fichier> (écrit par la boucle).
  let iterations = [];
  if (by.iterations && by.iterations.type === 'dir') {
    const t = await gh('GET', `${R()}/git/trees/${by.iterations.sha}?recursive=1`);
    const cycles = new Map();
    for (const e of t.tree) {
      const mm = e.type === 'blob' && e.path.match(/^cycle-(\d+)\/([^/]+)$/);
      if (!mm) continue;
      if (!cycles.has(+mm[1])) cycles.set(+mm[1], []);
      cycles.get(+mm[1]).push({ nom: mm[2], taille: e.size });
    }
    iterations = [...cycles].sort((x, y) => y[0] - x[0]).map(([cycle, fichiers]) => ({ cycle, fichiers }));
  }
  // Mission relancée après un refus : les documents de la mission précédente restent accessibles ici.
  let precedente = null;
  if (mission && mission.parent && /^[0-9]{8}-[0-9]{6}-[0-9a-f]{4}$/.test(mission.parent)) {
    const pe = await listDir(`missions/${mission.parent}`).catch(() => []);
    const pl = pe.find((e) => e.name === 'livrables' && e.type === 'dir');
    if (pl) {
      const t = await gh('GET', `${R()}/git/trees/${pl.sha}`);
      precedente = { id: mission.parent, livrables: t.tree.filter((e) => e.type === 'blob').map((e) => ({ nom: e.path, taille: e.size })) };
    }
  }
  return { mission, journal, journal_sha: jsha, consignes, livrables, entrees, iterations, precedente, arret: !!by['arret.json'], decision: by['decision.json'] ? JSON.parse(await blob('decision.json')) : null };
}

async function createMission(b, parent, modifications) {
  const id = newId();
  const m = {
    id, projet: slug(b.projet), type: TYPES.includes(b.type) ? b.type : 'autre',
    demande: text(b.demande, 20000, 'Demande'), statut: 'en_attente', cycles: 0, cree_le: now(), parent: parent || null,
    voix: !!b.voix, ...(modifications ? { modifications } : {}),
  };
  const files = pieces(b.pieces, id);
  m.pieces = files.map((f) => f.nom).concat((Array.isArray(b.gros) ? b.gros : []).map(cleanName));
  await commitFiles(`Nouvelle mission ${id} (${m.projet})`, [{ path: `missions/${id}/mission.json`, text: JSON.stringify(m, null, 2) + '\n' }, ...files]);
  if (b.differer) return { id, lancement: null, differee: true };   // gros fichiers envoyés par morceaux, puis « lancer »
  return { id, lancement: await launch(m) };
}

async function launch(m) {
  let lancement = null;
  try { await dispatch(m); } catch (e) { lancement = e.status === 404 ? 'Mission enregistrée, mais le programme de la boucle (mission-espace.yml) n’est pas encore installé dans le dépôt de l’atelier.' : `Lancement impossible (GitHub ${e.status || ''}).`; }
  return lancement;
}

/* Gros fichiers : envoyés par morceaux de 2 Mo (limite Vercel 4,5 Mo par requête), chacun dans son propre fichier
 * « nom.morceau-001-sur-005 ». La boucle (GitHub Actions) les rassemble avant de les donner à Claude et Codex. */
const PART_RE = /^(.+)\.morceau-(\d{3})-sur-(\d{3})$/;
async function uploadPart(b) {
  const cible = b.cible === 'bibliotheque' ? 'bibliotheque' : 'entrees';
  const dir = cible === 'bibliotheque' ? 'bibliotheque' : `missions/${checkId(b.id)}/entrees`;
  const nom = cleanName(b.nom), partie = +b.partie, total = +b.total;
  if (!(total >= 1 && total <= 60 && partie >= 1 && partie <= total)) throw bad('Morceau invalide (60 morceaux de 2 Mo au plus, soit 120 Mo)');
  const b64 = String(b.data || '');
  if (!/^[A-Za-z0-9+/=]*$/.test(b64) || b64.length > 3.4e6) throw bad('Morceau mal encodé ou trop gros');
  const p3 = (n) => String(n).padStart(3, '0');
  const path = total === 1 ? `${dir}/${nom}` : `${dir}/${nom}.morceau-${p3(partie)}-sur-${p3(total)}`;
  await commitFiles(`Fichier ${nom} (${partie}/${total})`, [{ path, base64: b64 }]);
  return { ok: true };
}
/* Regroupe les morceaux dans une liste de fichiers pour l'affichage. */
function groupParts(list) {
  const out = [], parts = new Map();
  for (const f of list) {
    const m = f.nom.match(PART_RE);
    if (!m) { out.push(f); continue; }
    const g = parts.get(m[1]) || { nom: m[1], taille: 0, morceaux: 0, total: +m[3] };
    g.taille += f.taille || 0; g.morceaux++; parts.set(m[1], g);
  }
  return out.concat([...parts.values()].map((g) => ({ nom: g.nom, taille: g.taille, morceaux: g.total, complet: g.morceaux === g.total })));
}

async function updateMission(id, fn, message, extra) {
  return commitFiles(message, async () => {
    const m = await readJson(`missions/${id}/mission.json`);
    if (!m) throw Object.assign(new Error('Mission introuvable'), { status: 404, public: true });
    fn(m); m.maj_le = now();
    return [{ path: `missions/${id}/mission.json`, text: JSON.stringify(m, null, 2) + '\n' }, ...(extra || [])];
  });
}

async function handleAction(a, req, res, sess) {
  if (a === 'moi') {
    // Diagnostic du jeton du dépôt : accès et droit d'écriture (sans jamais renvoyer le jeton).
    let jeton = 'absent', detail = '';
    if (CFG.token) {
      try {
        await gh('GET', R());
        // « permissions.push » décrit le compte, pas le jeton : on teste l'écriture réelle avec un blob
        // isolé (rattaché à aucun commit, sans effet sur le dépôt).
        jeton = 'ok';
        try { await gh('POST', `${R()}/git/blobs`, { content: 'test', encoding: 'utf-8' }); } catch (w) { if (w.status !== 403 && w.status !== 404) throw w; jeton = 'lecture_seule'; }
        if (jeton !== 'ok') {
          // Quel jeton est dans Vercel ? Celui du site lit le code ; celui des secrets lit les secrets mais pas le code.
          let code = false, secrets = false;
          try { await gh('GET', `${R()}/contents/README.md`); code = true; } catch (x) { /* pas d'accès au code */ }
          try { await gh('GET', `${R()}/actions/secrets/public-key`); secrets = true; } catch (x) { /* pas d'accès aux secrets */ }
          if (!code) jeton = secrets ? 'mauvais_jeton_secrets' : 'mauvais_jeton';
        }
        if (jeton === 'mauvais_jeton_secrets') detail = 'Vercel contient le jeton des SECRETS (celui utilisé par GitHub Actions), pas celui du site. Dans Vercel, remplacez la valeur de ATELIER_GITHUB_TOKEN par le jeton « site bridgeaistudios espace », puis redéployez.';
        else if (jeton === 'mauvais_jeton') detail = 'Le jeton enregistré dans Vercel (ATELIER_GITHUB_TOKEN) n’a pas accès au code du dépôt : ce n’est pas le jeton « site bridgeaistudios espace ». Remplacez sa valeur dans Vercel puis redéployez.';
        else if (jeton !== 'ok') detail = 'Le jeton ATELIER_GITHUB_TOKEN peut lire le dépôt mais pas y écrire. Dans GitHub, modifiez le jeton : « Contents » doit être en « Read and write » (pas « Read-only »), ainsi que « Actions ».';
      } catch (e) {
        jeton = 'refuse';
        detail = e.status === 401 ? 'Le jeton ATELIER_GITHUB_TOKEN est invalide ou expiré.'
          : e.status === 404 ? `Le jeton ATELIER_GITHUB_TOKEN ne voit pas le dépôt ${CFG.repo} : choisissez ce dépôt dans « Repository access ».`
          : `GitHub refuse le jeton (${e.status}).`;
      }
    }
    return json(res, 200, { login: sess.l, depot: CFG.repo, pret: jeton === 'ok', jeton, detail });
  }
  if (!CFG.token) throw Object.assign(new Error('Jeton du dépôt de l’atelier non configuré (ATELIER_GITHUB_TOKEN).'), { status: 503, public: true });
  const q = req.query || {};
  if (req.method === 'GET') {
    if (a === 'biblio') {
      const list = (await listDir('bibliotheque')).filter((e) => e.type === 'file' && e.name !== 'regles.md' && e.name !== 'README.md');
      return json(res, 200, { regles: (await readText('bibliotheque/regles.md')) || '', fichiers: groupParts(list.map((e) => ({ nom: e.name, taille: e.size }))) });
    }
    if (a === 'missions') return json(res, 200, { missions: await listMissions() });
    if (a === 'conso') return json(res, 200, await consommation());
    if (a === 'mission') return json(res, 200, await missionDetail(checkId(q.id), String(q.j || '')));
    if (a === 'fichier') {
      const chemin = String(q.chemin || '');
      let p;
      if (/^bibliotheque\/[^/]+$/.test(chemin) && !chemin.includes('..')) p = chemin;
      else {
        const id = checkId(q.id);
        if (!/^((livrables|entrees)|iterations\/cycle-\d+)\/[^/]+$/.test(chemin) || chemin.includes('..')) throw bad('Fichier invalide');
        p = `missions/${id}/${chemin}`;
      }
      const meta = await gh('GET', `${R()}/contents/${enc(p)}?ref=${CFG.branch}`);
      const name = chemin.split('/').pop();
      if (meta.size > 4e6 && meta.download_url) return redirect(res, meta.download_url);   // lien GitHub temporaire
      const buf = await gh('GET', `${R()}/contents/${enc(p)}?ref=${CFG.branch}`, null, { raw: true });
      head(res, 200, 'application/octet-stream', { 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(name)}`, 'Content-Length': buf.length });
      return res.end(buf);
    }
    throw bad('Action inconnue');
  }
  if (req.method !== 'POST') throw bad('Méthode non autorisée');
  const b = await readBody(req, 4.5e6);
  if (a === 'creer') return json(res, 200, await createMission(b));
  if (a === 'morceau') return json(res, 200, await uploadPart(b));
  if (a === 'lancer') {
    const m = await readJson(`missions/${checkId(b.id)}/mission.json`);
    if (!m || m.statut !== 'en_attente') throw bad('Mission déjà lancée ou inconnue');
    return json(res, 200, { lancement: await launch(m) });
  }
  if (a === 'biblio-regles') {
    const t = String(b.texte || '').slice(0, 30000);
    await commitFiles('Bibliothèque : règles communes', [{ path: 'bibliotheque/regles.md', text: t.trim() ? t.trim() + '\n' : '' }]);
    return json(res, 200, { ok: true });
  }
  if (a === 'biblio-fichiers') {
    const files = pieces(b.pieces, 'x').map((f) => ({ path: 'bibliotheque/' + f.nom, base64: f.base64 }))
      .filter((f) => !/^bibliotheque\/(regles|README)\.md$/i.test(f.path));
    if (!files.length) throw bad('Aucun fichier');
    await commitFiles('Bibliothèque : documents ajoutés', files);
    return json(res, 200, { ok: true });
  }
  const id = checkId(b.id);
  if (a === 'consigne') {
    const pour = POUR.includes(b.pour) ? b.pour : 'les_deux';
    const files = pieces(b.pieces, id);
    const texte = String(b.texte || '').trim().slice(0, 8000);
    const gros = (Array.isArray(b.gros) ? b.gros : []).map(cleanName);
    if (!texte && !files.length && !gros.length) throw bad('Consigne vide');
    const c = { ts: now(), pour, texte, voix: !!b.voix, fichiers: files.map((f) => f.nom).concat(gros) };
    await commitFiles(`Consigne pour la mission ${id}`, async () => {
      const old = (await readText(`missions/${id}/consignes.jsonl`)) || '';
      return [{ path: `missions/${id}/consignes.jsonl`, text: old + JSON.stringify(c) + '\n' }, ...files];
    });
    return json(res, 200, { ok: true });
  }
  if (a === 'classer') {
    const archivee = b.archivee !== false;
    await updateMission(id, (x) => {
      if (!TERMINEE(x.statut)) throw bad('Seule une mission terminée peut être classée.');
      x.archivee = archivee;
    }, `Mission ${id} ${archivee ? 'classée' : 'sortie du classement'}`);
    return json(res, 200, { ok: true });
  }
  if (a === 'supprimer') {
    if (String(b.confirmation || '') !== 'SUPPRIMER') throw bad('Confirmation manquante');
    await supprimerMission(id);
    return json(res, 200, { ok: true });
  }
  if (a === 'arret') {
    await commitFiles(`Arrêt demandé pour la mission ${id}`, [{ path: `missions/${id}/arret.json`, text: JSON.stringify({ ts: now() }) + '\n' }]);
    return json(res, 200, { ok: true });
  }
  if (a === 'accepter' || a === 'refuser') {
    const m = await readJson(`missions/${id}/mission.json`);
    if (!m) throw bad('Mission inconnue');
    const ok = a === 'accepter' ? m.statut === 'a_valider' : ['a_valider', 'arretee'].includes(m.statut);
    if (!ok) throw bad(a === 'accepter' ? 'Seule une mission validée par le contrôleur peut être acceptée.' : 'Seule une mission terminée peut être refusée.');
    const commentaire = String(b.commentaire || '').trim().slice(0, 8000);
    if (a === 'refuser' && !commentaire) throw bad('Indiquez les modifications demandées');
    const decision = { ts: now(), decision: a === 'accepter' ? 'acceptee' : 'refusee', commentaire };
    await updateMission(id, (x) => { x.statut = decision.decision; }, `Mission ${id} ${decision.decision}`,
      [{ path: `missions/${id}/decision.json`, text: JSON.stringify(decision) + '\n' }]);
    if (a === 'accepter') return json(res, 200, { ok: true });
    const suite = await createMission({
      projet: m.projet, type: m.type,
      demande: `Demande initiale :\n${m.demande}\n\nModifications demandées par le maître d'ouvrage après examen de la mission ${id} :\n${commentaire}`,
      pieces: b.pieces, gros: b.gros, differer: !!b.differer,
    }, id, commentaire);
    return json(res, 200, { ok: true, ...suite });
  }
  throw bad('Action inconnue');
}

/* ───────────── pages ───────────── */
let PAGE = null;
const page = () => (PAGE = PAGE || fs.readFileSync(path.join(__dirname, '_espace', 'page.html'), 'utf8'));
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self' https://github.com";

function loginPage(res, status, msg) {
  head(res, status, 'text/html; charset=utf-8', { 'Content-Security-Policy': CSP });
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  res.end(`<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Espace privé — BridgeAI Studios</title><link rel="icon" href="/favicon.svg">
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0c0e14;color:#fff;font-family:system-ui,sans-serif}
.b{max-width:380px;padding:36px 28px;border:1px solid rgba(201,168,76,.25);border-radius:14px;background:#1a1e2e;text-align:center}
h1{font-weight:400;font-size:22px;margin:0 0 8px}h1 span{color:#c9a84c}p{color:#8892a4;font-size:14px;line-height:1.6}
a.btn{display:inline-block;margin-top:14px;padding:12px 22px;border-radius:8px;background:#c9a84c;color:#0c0e14;text-decoration:none;font-weight:600}
.m{color:#e88;font-size:14px}</style></head><body><div class="b"><h1>BridgeAI <span>Studios</span></h1><p>Espace privé</p>
${msg ? `<p class="m">${esc(msg)}</p>` : ''}${configured() ? '<a class="btn" href="/api/espace?a=login">Se connecter avec GitHub</a><p>Accès réservé au titulaire du site.</p>' : '<p>Espace non configuré.</p>'}
<p><a href="/" style="color:#8892a4">← Retour au site</a></p></div></body></html>`);
}

/* ───────────── point d'entrée ───────────── */
module.exports = async function handler(req, res) {
  const url = new URL(req.url, 'https://local');
  req.query = req.query || Object.fromEntries(url.searchParams);
  const a = String(req.query.a || 'page');
  try {
    if (a === 'page') {
      if (!readSession(req)) return loginPage(res, configured() ? 200 : 503);
      head(res, 200, 'text/html; charset=utf-8', { 'Content-Security-Policy': CSP });
      return res.end(page());
    }
    if (!configured()) return json(res, 503, { erreur: 'Espace non configuré' });

    if (a === 'login') {
      const state = crypto.randomBytes(24).toString('base64url');
      const u = new URL('https://github.com/login/oauth/authorize');
      u.searchParams.set('client_id', CFG.clientId);
      u.searchParams.set('redirect_uri', CFG.base + '/api/espace?a=callback');
      u.searchParams.set('state', state);
      u.searchParams.set('scope', '');                 // identité seulement : aucun accès aux dépôts
      u.searchParams.set('allow_signup', 'false');
      return redirect(res, u.toString(), [cookie(STATE_COOKIE, state, 600)]);
    }
    if (a === 'callback') {
      const st = parseCookies(req)[STATE_COOKIE];
      const clear = cookie(STATE_COOKIE, '', 0);
      if (!st || !req.query.state || !safeEqual(st, req.query.state) || !req.query.code) { res.setHeader('Set-Cookie', clear); return loginPage(res, 400, 'Connexion expirée, recommencez.'); }
      const tr = await fetch((env.ESPACE_GITHUB_WEB || 'https://github.com') + '/login/oauth/access_token', {
        method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'User-Agent': 'bridgeaistudios-espace' },
        body: JSON.stringify({ client_id: CFG.clientId, client_secret: CFG.clientSecret, code: String(req.query.code), redirect_uri: CFG.base + '/api/espace?a=callback' }),
      }).then((r) => r.json());
      if (!tr.access_token) { res.setHeader('Set-Cookie', clear); return loginPage(res, 401, 'Connexion GitHub refusée.'); }
      const user = await gh('GET', '/user', null, { token: tr.access_token });
      // Le jeton GitHub de connexion ne sert qu'à lire l'identité : il est révoqué aussitôt.
      fetch(`https://api.github.com/applications/${CFG.clientId}/token`, {
        method: 'DELETE', headers: { Authorization: 'Basic ' + Buffer.from(CFG.clientId + ':' + CFG.clientSecret).toString('base64'), Accept: 'application/vnd.github+json', 'User-Agent': 'bridgeaistudios-espace', 'Content-Type': 'application/json' },
        body: JSON.stringify({ access_token: tr.access_token }),
      }).catch(() => {});
      if (!safeEqual(String(user.id), CFG.allowedId)) {
        console.warn('[espace] connexion refusée pour le compte GitHub', user.login, user.id);
        res.setHeader('Set-Cookie', clear);
        return loginPage(res, 403, 'Ce compte n’a pas accès à cet espace.');
      }
      return redirect(res, '/espace', [clear, cookie(COOKIE, makeSession(user), CFG.days * 86400)]);
    }
    if (a === 'logout') {
      if (req.method !== 'POST' || !sameOrigin(req)) return json(res, 403, { erreur: 'Refusé' });
      head(res, 200, 'application/json; charset=utf-8'); res.setHeader('Set-Cookie', cookie(COOKIE, '', 0));
      return res.end('{"ok":true}');
    }

    const sess = readSession(req);
    if (!sess) return json(res, 401, { erreur: 'Non connecté' });
    if (req.method !== 'GET' && !sameOrigin(req)) return json(res, 403, { erreur: 'Origine refusée' });
    return await handleAction(a, req, res, sess);
  } catch (e) {
    if (!e.public) console.error('[espace]', a, e.message, e.detail || '');
    const status = e.status && e.status >= 400 && e.status < 600 ? e.status : 500;
    let ghmsg = '';
    if (e.gh) { try { ghmsg = JSON.parse(e.detail || '{}').message || ''; } catch (x) { ghmsg = ''; } }
    const hint = e.status === 403 && /personal access token/i.test(ghmsg) ? ' Le jeton ATELIER_GITHUB_TOKEN n’a pas toutes les permissions : « Contents » et « Actions » doivent être en « Read and write ».' : '';
    return json(res, e.public ? status : (e.gh ? 502 : 500), { erreur: e.public ? e.message : (e.gh ? `Erreur du dépôt GitHub (${e.status}${ghmsg ? ' : ' + ghmsg.slice(0, 160) : ''}).${hint}` : 'Erreur interne') });
  }
};
module.exports._test = { makeSession, readSession, sameOrigin, slug, pieces, CFG };
