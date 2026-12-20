/* BridgeAI Studios — assistant vocal (fonction serveur Vercel)
 *
 * GET  /api/assistant  → { ok, ready, session }   (ready : clé configurée ; session : connecté à l'espace privé)
 * POST /api/assistant  { text, page:{path,title,h1,texte}, champs:[{id,label,type,value,options}], history:[{q,a}] }
 *                      → { message, oral, remplir:[{champ,valeur}], aller_a }
 *
 * Accès réservé au propriétaire du site : session de l'espace privé (connexion GitHub) OU code d'accès
 * envoyé dans l'en-tête X-Assistant-Code.
 *
 * Variables d'environnement Vercel (jamais dans ce dépôt public) :
 *   ANTHROPIC_API_KEY     clé de l'API Claude (console.anthropic.com)
 *   ASSISTANT_CODE        code d'accès, 8 caractères au moins
 *   facultatives : ASSISTANT_MODEL (défaut : ANTHROPIC_MODEL ou claude-sonnet-5-5), ASSISTANT_RATE_HOUR (60)
 */
'use strict';
const crypto = require('crypto');

const MODEL = process.env.ASSISTANT_MODEL || process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';
const RATE_HOUR = +process.env.ASSISTANT_RATE_HOUR || 60;
const hits = new Map();

let readSession = () => null;
try { readSession = require('./espace.js')._test.readSession; } catch (e) { /* espace absent : code seul */ }

function codeOk(req) {
  const code = String(process.env.ASSISTANT_CODE || '');
  const got = String(req.headers['x-assistant-code'] || '');
  if (code.length < 8 || !got) return false;
  const a = crypto.createHash('sha256').update(code).digest(), b = crypto.createHash('sha256').update(got).digest();
  return crypto.timingSafeEqual(a, b);
}
const authorized = (req) => !!readSession(req) || codeOk(req);

function sameOrigin(req) {
  const o = req.headers.origin;
  if (!o) return false;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  return o === 'https://' + host || o === 'https://www.bridgeaistudios.com' || o === 'https://bridgeaistudios.com' || /^http:\/\/localhost(:\d+)?$/.test(o);
}

function limited(key) {
  const now = Date.now();
  const a = (hits.get(key) || []).filter((t) => now - t < 3600e3);
  if (a.length >= RATE_HOUR) return true;
  a.push(now); hits.set(key, a);
  return false;
}

/* Plan du site : l'assistant ne peut proposer que ces adresses. */
const PAGES = [
  ['/', 'Accueil'],
  ['/composer.html', 'Bridge Composer : conception préliminaire d’un pont (profil, travées, tablier, appuis, fondations, tracé), avec son propre assistant IA'],
  ['/ponts-types.html', 'Ponts types : calculs automatiques de tabliers d’ouvrages types SETRA'],
  ['/vipp.html', 'VIPP-EL : viaducs à travées indépendantes à poutres précontraintes (vérification et dimensionnement)'],
  ['/ppba.html', 'PPBA : ponts à poutres en béton armé'],
  ['/psida.html', 'PSIDA-EL : pont-dalle continu en béton armé'],
  ['/psidp.html', 'PSIDP-EL : pont-dalle précontraint'],
  ['/picf.html', 'PICF-EL : cadre fermé'],
  ['/pipo.html', 'PIPO-EL : portique ouvert'],
  ['/cadres.html', 'Cadres, portiques et dalots'],
  ['/handbag.html', 'HandBag : feuilles de calcul usuelles d’ouvrages d’art'],
  ['/outils-ponts.html', 'Outils de calculs des ponts (sommaire des outils ci-dessous)'],
  ['/outils/appareils-appui.html', 'ÉLASTOMÈRES : appareils d’appui en élastomère fretté'],
  ['/outils/efforts-horizontaux.html', 'HORIZONTAL : efforts horizontaux et répartition sur les appareils d’appui'],
  ['/outils/piles-culees.html', 'PILES-CULÉES : piles, palées et culées'],
  ['/outils/fondations.html', 'FONDATIONS : fondations superficielles et profondes'],
  ['/outils/hades.html', 'HADÈS : groupe de pieux (fondation profonde spatiale)'],
  ['/outils/sondages-pressio.html', 'PRESSIO : sondages pressiométriques'],
  ['/outils/sections-ba.html', 'SECTIONS : sections en béton armé'],
  ['/outils/poutres-continues.html', 'TRAVÉES : poutres continues'],
  ['/outils/repartition-transversale.html', 'RÉPARTITION : répartition et flexion transversales (Guyon-Massonnet)'],
  ['/outils/tablier-route.html', 'TABLIER ROUTE : tabliers de ponts-routes BA et poutrelles enrobées'],
  ['/outils/tablier-rail.html', 'TABLIER RAIL : tabliers de ponts-rails BA et poutrelles enrobées'],
  ['/outils/poutrelles-enrobees.html', 'ENROBÉES : inerties des poutrelles enrobées'],
  ['/outils/cadres-portiques.html', 'CADRES : cadres et portiques ponts-rails'],
  ['/outils/dynamique-rail.html', 'DYNAMIQUE : dynamique des ponts-rails'],
  ['/outils/modele-rail.html', 'MODÈLE RAIL : modélisation des ponts-rails'],
  ['/outils/murs-soutenement.html', 'SOUTÈNEMENT : mur de soutènement en béton armé'],
  ['/outils/murs-u.html', 'MUR EN U : mur en U sur radier'],
  ['/outils/epreuves-chargement.html', 'ÉPREUVES : épreuves de chargement des ponts'],
  ['/outils/ouvrages-types.html', 'OUVRAGES TYPES : calcul et dessin des ouvrages types'],
  ['/plans-ferraillage.html', 'Plans de coffrage et de ferraillage'],
  ['/pieux.html', 'Ferraillage des pieux'],
  ['/hades.html', 'Groupe de pieux (Bridge Composer)'],
  ['/beton.html', 'Calculs béton (BAEL 91 / Eurocode 2)'],
  ['/bibliotheque.html', 'Bibliothèque : guides SETRA, normes, cours et logiciels, avec recherche'],
  ['/liens-utiles.html', 'Liens utiles : bibliothèques de génie civil, sites de ponts, maîtres d’ouvrage'],
  ['/etudiants.html', 'Espace étudiants : cours de ponts en 12 chapitres'],
  ['/espace', 'Espace privé (atelier IA, missions)'],
];
const PATHS = new Set(PAGES.map((p) => p[0]));

const TOOL = {
  name: 'repondre',
  description: 'Répond à l’ingénieur ; remplit au besoin des champs de la page ouverte ; propose au besoin d’ouvrir une autre page du site.',
  input_schema: {
    type: 'object',
    required: ['message', 'oral'],
    properties: {
      message: { type: 'string', description: 'Réponse écrite affichée, en français. Pour un calcul : étapes courtes, une formule par ligne.' },
      oral: { type: 'string', description: 'La même réponse pour la lecture à voix haute : 1 à 3 phrases, sans symbole, sans formule, nombres et unités écrits comme on les dit (« 25 mégapascals »).' },
      remplir: {
        type: 'array',
        description: 'Champs de la page à renseigner. Uniquement des identifiants présents dans la liste fournie.',
        items: { type: 'object', required: ['champ', 'valeur'], properties: { champ: { type: 'string' }, valeur: { type: 'string', description: 'Nombre avec point décimal, texte de l’option à choisir, ou « oui »/« non » pour une case à cocher' } } },
      },
      aller_a: { type: 'string', enum: [...PATHS], description: 'Page à ouvrir, seulement si l’ingénieur demande d’y aller ou si sa demande se traite ailleurs.' },
    },
  },
};

const SYSTEM = `Tu es l’assistant vocal de BridgeAI Studios (www.bridgeaistudios.com), le site de calcul d’ouvrages d’art de Khalid Lebbar, directeur de KLE Ingénierie (bureau d’études techniques, Maroc). Tu parles à Khalid lui-même : tutoie-le, va droit au but, pas de formule de politesse.

Tes trois rôles :
1. Guide du site : dire quel module utiliser et l’ouvrir (champ aller_a) quand il le demande.
2. Aide à la saisie : il dicte des données (« portée 32 mètres, béton C35/45, biais 100 grades ») ; tu les places dans les champs de la page ouverte (champ remplir), en convertissant les unités vers celles du champ (1 bar = 0,1 MPa ; 1 t = 10 kN). Si une valeur dictée ne correspond à aucun champ, ou si elle est ambiguë, dis-le au lieu de deviner. Confirme brièvement ce que tu as rempli.
3. Expert ouvrages d’art : questions techniques sur la conception et le calcul des ponts routiers et ferroviaires (guides et programmes SETRA, Fascicules 61 et 62, BAEL 91, BPEL 91, Eurocodes, UIC, RPOA/RPS au Maroc). Réponds en ingénieur : hypothèses, formule, ordre de grandeur. Cite la référence quand tu la connais avec certitude (document, article) ; sinon ne l’invente pas et dis que c’est à vérifier dans le texte. N’invente jamais un résultat de calcul du site : appuie-toi sur le texte de la page fourni.

Les réponses sont lues à voix haute : le champ « oral » doit rester court (1 à 3 phrases) ; les détails vont dans « message ». Section d’acier de précontrainte en mm². Réponds toujours par l’outil repondre.

Pages du site :
${PAGES.map(([p, d]) => p + ' — ' + d).join('\n')}`;

function clip(s, n) { return String(s == null ? '' : s).slice(0, n); }

function context(page, champs) {
  const p = page && typeof page === 'object' ? page : {};
  const fields = (Array.isArray(champs) ? champs : []).slice(0, 200).map((c) => {
    const o = { id: clip(c.id, 60), label: clip(c.label, 120), type: clip(c.type, 20), value: clip(c.value, 80) };
    if (Array.isArray(c.options) && c.options.length) o.options = c.options.slice(0, 40).map((x) => clip(x, 60));
    return o;
  });
  return `Page ouverte : ${clip(p.path, 200)} — ${clip(p.title, 200)}${p.h1 ? ' — ' + clip(p.h1, 200) : ''}
Champs de saisie visibles (JSON) : ${fields.length ? JSON.stringify(fields) : 'aucun'}
Texte visible de la page (extrait) :
${clip(p.texte, 5000)}`;
}

async function callClaude(body) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error((j.error && j.error.message) || ('HTTP ' + r.status)); e.status = r.status; throw e; }
  return j;
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, private');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  if (req.method === 'GET') return res.status(200).json({ ok: true, ready: !!process.env.ANTHROPIC_API_KEY, session: !!readSession(req) });
  if (req.method !== 'POST') return res.status(405).json({ error: 'Méthode non autorisée' });
  if (!sameOrigin(req)) return res.status(403).json({ error: 'Origine refusée' });
  if (!authorized(req)) return res.status(401).json({ error: 'Accès réservé : code d’accès requis', code: 'auth' });
  if (!process.env.ANTHROPIC_API_KEY) return res.status(503).json({ error: 'Clé ANTHROPIC_API_KEY absente sur Vercel', code: 'nokey' });

  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = null; } }
  if (!b || typeof b.text !== 'string') return res.status(400).json({ error: 'Requête invalide' });
  const text = b.text.trim().slice(0, 2000);
  if (!text) return res.status(400).json({ error: 'Texte vide' });
  if (JSON.stringify(b).length > 80000) return res.status(413).json({ error: 'Requête trop volumineuse' });
  if (limited('owner')) return res.status(429).json({ error: 'Trop de demandes en une heure.' });

  const hist = (Array.isArray(b.history) ? b.history : []).slice(-8)
    .filter((h) => h && typeof h.q === 'string' && typeof h.a === 'string')
    .flatMap((h) => [{ role: 'user', content: h.q.slice(0, 1500) }, { role: 'assistant', content: h.a.slice(0, 2000) }]);
  const messages = hist.concat([{ role: 'user', content: context(b.page, b.champs) + '\n\nKhalid dit :\n' + text }]);

  try {
    const j = await callClaude({
      model: MODEL, max_tokens: 1500,
      system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
      messages, tools: [TOOL], tool_choice: { type: 'tool', name: TOOL.name },
    });
    const tu = (j.content || []).find((c) => c.type === 'tool_use');
    if (!tu) return res.status(502).json({ error: 'Réponse inattendue de l’assistant' });
    const inp = tu.input || {};
    const ids = new Set((Array.isArray(b.champs) ? b.champs : []).map((c) => String(c && c.id)));
    const remplir = (Array.isArray(inp.remplir) ? inp.remplir : [])
      .filter((f) => f && ids.has(String(f.champ))).slice(0, 100)
      .map((f) => ({ champ: String(f.champ), valeur: clip(f.valeur, 200) }));
    return res.status(200).json({
      message: clip(inp.message, 6000),
      oral: clip(inp.oral || inp.message, 1200),
      remplir,
      aller_a: PATHS.has(inp.aller_a) ? inp.aller_a : null,
      model: MODEL,
    });
  } catch (e) {
    console.error('assistant', e.status, e.message);
    return res.status(e.status === 429 ? 429 : 502).json({ error: e.status === 429 ? 'Assistant momentanément saturé, réessaie.' : e.status === 401 ? 'Clé API refusée par Anthropic' : 'Assistant indisponible' });
  }
};
module.exports._test = { TOOL, SYSTEM, context, codeOk, sameOrigin };
