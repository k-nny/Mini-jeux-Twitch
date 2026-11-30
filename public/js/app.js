import { mountCrowd } from './crowd.js';
import { h, esc, toast, errToast, modal, copyField, setTitle, fmtDate } from './ui.js';
import { connect, on, request, session, setSecret, whenReady, leave, apiUrl, useToken } from './net.js';
import { roomPage, obsPage } from './room.js';
import { showTutorial, streamerGuide } from './tutorial.js';
import { personnagePage, accountCard } from './progress.js';
import { streamerSections, widgetLinks } from './streamer.js';
import { applyAudioPrefs } from './sfx.js';

export let GAMES = [];
export const gameById = (id) => GAMES.find((g) => g.id === id);
const app = document.getElementById('app');
export const prefs = { tutorials: true, reduceMotion: false, colorblind: false, textSize: 100, sound: true, music: false, volume: 0.6, ...JSON.parse(localStorage.getItem('sa.prefs') || '{}') };
export function savePrefs() {
  localStorage.setItem('sa.prefs', JSON.stringify(prefs));
  const d = document.documentElement;
  d.classList.toggle('reduce-motion', !!prefs.reduceMotion); d.classList.toggle('cb', !!prefs.colorblind);
  d.style.fontSize = `${prefs.textSize || 100}%`;
}
// Vidéos de démonstration (générées par scripts/demos.py, servies comme fichiers statiques)
let DEMOS = null;
async function demos() { if (DEMOS) return DEMOS; try { DEMOS = await fetch('/demos/index.json').then((r) => (r.ok ? r.json() : {})); } catch { DEMOS = {}; } return DEMOS; }
export async function showDemo(g) {
  const d = (await demos())[g.id]; if (!d) return toast('Pas encore de vidéo pour ce jeu.', true);
  const v = h('video', { src: `/demos/${d.file}`, controls: true, autoplay: true, muted: true, playsinline: true, poster: d.poster ? `/demos/${d.poster}` : undefined, style: 'width:100%;border-radius:10px;background:#000' });
  modal(h('div', { class: 'grid' }, h('h2', { style: 'margin:0' }, `▶ ${g.icon} ${g.name} — démo`), v, h('p', { class: 'small muted' }, `Partie simulée avec des joueurs automatiques (${Math.round(d.seconds)} s, accélérée), vue telle qu’elle apparaît sur l’écran public du stream.`)));
}

// ---------- Routeur ----------
let cleanup = null;
export function navigate(path, replace = false) { if (replace) history.replaceState({}, '', path); else history.pushState({}, '', path); route(); }
document.addEventListener('click', (e) => { const a = e.target.closest('a[data-link]'); if (a && a.origin === location.origin && !e.metaKey && !e.ctrlKey) { e.preventDefault(); navigate(a.pathname + a.search); document.getElementById('nav').classList.remove('open'); } });
window.addEventListener('popstate', route);
document.getElementById('menuBtn').onclick = () => document.getElementById('nav').classList.toggle('open');

// ---------- Pastille « tu es toujours dans la salle » ----------
// Changer de page ne fait plus quitter la salle : on garde sa place dans la file et dans la partie.
const pill = { el: null, room: null };
function roomPath(j) { return `/salle/${j.code}${j.as === 'manage' ? '/gestion' : j.as === 'streamer' ? '/streamer' : ''}`; }
function updatePill() {
  const j = session.lastJoin; const here = j && location.pathname.replace(/\/+$/, '').toUpperCase() === roomPath(j).toUpperCase();
  if (!j || here || location.pathname.startsWith('/obs/')) { pill.el?.remove(); pill.el = null; return; }
  const r = pill.room?.code === j.code ? pill.room : null;
  const g = r ? GAMES.find((x) => x.id === r.gameId) : null;
  const myTurn = r && r.status === 'playing' && r.me?.playing;
  const status = !r ? 'connexion…' : myTurn ? 'c’est à toi de jouer !' : r.status === 'playing' ? 'partie en cours' : r.me?.wantsToPlay ? 'tu es dans la file' : 'salle d’attente';
  const el = h('div', { class: 'room-pill' + (myTurn ? ' hot' : ''), role: 'status' },
    h('a', { href: roomPath(j), 'data-link': true }, `${g?.icon ?? '🎮'} ${g?.name ?? 'Salle'} · ${j.code} — ${status}`, h('b', {}, ' Revenir')),
    h('button', { class: 'btn small ghost', title: 'Quitter la salle (tu perds ta place)', onclick: () => { leave(); updatePill(); toast('Tu as quitté la salle.'); } }, '✕'));
  if (pill.el) pill.el.replaceWith(el); else document.body.append(el);
  pill.el = el;
}
on('room', (m) => { const was = pill.room; pill.room = m.room; if (!pill.el && !session.lastJoin) return;
  if (pill.el && m.room.status === 'playing' && m.room.me?.playing && !(was?.status === 'playing' && was?.me?.playing)) toast('🎮 Ta partie commence : clique « Revenir » en bas de l’écran.');
  updatePill(); });
on('kicked', () => { session.lastJoin = null; updatePill(); });

async function route() {
  if (cleanup) { try { cleanup(); } catch {} cleanup = null; }
  queueMicrotask(updatePill);
  const p = location.pathname.replace(/\/+$/, '') || '/';
  const q = new URLSearchParams(location.search);
  document.body.classList.remove('obs'); app.className = '';
  for (const a of document.querySelectorAll('#nav a')) a.classList.toggle('active', p.startsWith(a.getAttribute('href')));
  app.innerHTML = '';
  let m;
  try {
    if (p === '/') { cleanup = await home(); return; }
    if (p === '/jeux') return library();
    if ((m = p.match(/^\/jeux\/([a-z0-9-]+)$/))) return gamePage(m[1]);
    if (p === '/creer') return createPage(q.get('jeu'));
    if (p === '/rejoindre') return joinPage();
    if (p === '/tableau-de-bord') return dashboard();
    if (p === '/classements') return leaderboards();
    if (p === '/docs') return docsPage();
    if ((m = p.match(/^\/docs\/(streamer|viewer|technique)$/))) return guidePage(m[1]);
    if (p === '/parametres') return settingsPage();
    if (p === '/personnage') return personnagePage(app);
    if ((m = p.match(/^\/invitation\/([A-Za-z0-9_-]+)$/))) return invitePage(m[1]);
    if ((m = p.match(/^\/obs\/([a-z0-9-]+)(?:\/(classement|rejoindre))?$/))) { cleanup = await obsPage(app, m[1], q.get('k') || '', m[2] || '', q.get('son') === '1'); return; }
    if ((m = p.match(/^\/salle\/([A-Z0-9]{6})(?:\/(gestion|streamer))?$/i))) { app.className = 'wide'; cleanup = await roomPage(app, m[1].toUpperCase(), m[2] === 'gestion' ? 'manage' : m[2] || 'viewer', q); return; }
    notFound();
  } catch (e) { console.error(e); app.innerHTML = ''; app.append(h('div', { class: 'notice bad' }, 'Erreur : ' + e.message)); }
}
function notFound() { setTitle('Page introuvable'); app.append(h('h1', {}, 'Page introuvable'), h('p', { class: 'muted' }, 'Ce lien ne mène nulle part.'), h('a', { class: 'btn primary', href: '/', 'data-link': true }, 'Accueil')); }

// ---------- Composants partagés ----------
export function gameCard(g) {
  return h('a', { class: 'gcard', href: `/jeux/${g.id}`, 'data-link': true, style: `--gc:${g.color}` },
    h('div', { class: 'row spread' }, h('div', { class: 'gi' }, g.icon), g.realtime ? h('span', { class: 'tag' }, '⚡ temps réel') : h('span', { class: 'tag' }, '⏱ par phases')),
    h('h3', {}, g.name), h('p', {}, g.tagline),
    h('div', { class: 'meta' }, h('span', { class: 'tag' }, g.genre.split(',')[0]), h('span', { class: 'tag' }, `${g.minPlayers}–${g.maxPlayers} joueurs`), h('span', { class: 'tag' }, g.duration), h('button', { class: 'tag demo', title: 'Voir la vidéo de démonstration', onclick: (e) => { e.preventDefault(); e.stopPropagation(); showDemo(g); } }, '🎬 démo')));
}

async function ensureProfile(container, onReady) {
  await whenReady();
  if (session.profile) return onReady(session.profile);
  const name = h('input', { placeholder: 'Ton nom de streamer', maxlength: 32 });
  const tw = h('input', { placeholder: 'Ex. : moncanal (facultatif)' });
  const yt = h('input', { placeholder: 'Identifiant de la vidéo en direct (facultatif)' });
  const form = h('form', { class: 'card grid', style: 'max-width:520px', onsubmit: async (e) => { e.preventDefault(); try { const p = await request('profile.create', { name: name.value, twitch: tw.value, youtube: yt.value }); setSecret(p.secret); session.profile = p; toast(`Profil créé : bienvenue ${p.name} !`); onReady(p); } catch (err) { errToast(err); } } },
    h('h2', { style: 'margin:0' }, 'Crée ton profil streamer'),
    h('p', { class: 'muted small' }, 'Aucun compte, aucun mot de passe : une clé secrète est gardée dans ce navigateur. Elle sert à retrouver tes salles et ton lien OBS. Garde ce navigateur, ou note ta clé dans les paramètres.'),
    h('label', { class: 'field' }, 'Nom affiché', name),
    h('label', { class: 'field' }, 'Chaîne Twitch (lecture du chat pour les commandes !vote, !parie…)', tw),
    h('label', { class: 'field' }, 'YouTube : identifiant de la vidéo en direct (nécessite une clé API côté serveur)', yt),
    h('button', { class: 'btn primary', type: 'submit' }, 'Créer mon profil'));
  container.append(form);
}

// ---------- Pages ----------
async function home() {
  setTitle('');
  const st = await fetch(apiUrl('/api/stats')).then((r) => r.json()).catch(() => ({}));
  const crowd = h('div', { class: 'crowd', role: 'img', 'aria-label': 'Des joueurs Brouhaha qui discutent dans une salle' });
  const rooms = st.rooms ?? st.openRooms ?? 0, online = st.capacity?.connected ?? 0;
  app.append(
    h('section', { class: 'hero' },
      h('div', {},
        h('h1', {}, 'Joue avec ta communauté, pas devant elle.'),
        h('p', {}, '32 jeux multijoueurs pensés pour le stream : casses, procès, bals masqués, quiz… Tes viewers rejoignent avec un code depuis leur téléphone, tu gardes tes secrets sur ton écran, et OBS capture une version publique propre.'),
        h('div', { class: 'row', style: 'margin-top:22px' }, h('a', { class: 'btn primary big', href: '/creer', 'data-link': true }, 'Créer une partie'), h('a', { class: 'btn big', href: '/rejoindre', 'data-link': true }, 'Rejoindre avec un code')),
        h('div', { class: 'hero-note' }, 'Gratuit, sans téléchargement, sans compte obligatoire.'),
        h('div', { class: 'live-line' }, online ? `${online} personne${online > 1 ? 's' : ''} connectée${online > 1 ? 's' : ''}${rooms ? `, ${rooms} salle${rooms > 1 ? 's' : ''} ouverte${rooms > 1 ? 's' : ''}` : ''} en ce moment` : `${st.matches ?? 0} partie${(st.matches ?? 0) > 1 ? 's' : ''} jouée${(st.matches ?? 0) > 1 ? 's' : ''} ici`)),
      crowd),
    h('div', { class: 'row spread', style: 'margin-top:34px' }, h('h2', { style: 'margin:0' }, 'Les plus joués'), h('a', { class: 'btn ghost', href: '/jeux', 'data-link': true }, 'Voir les 32 jeux')),
    h('div', { class: 'grid cols-3', style: 'margin-top:14px' }, GAMES.slice(0, 6).map(gameCard)),
    h('h2', {}, 'Pensé pour le streaming'),
    h('div', { class: 'features' },
      feature('🖥️', 'Trois écrans', 'Gestion, jeu privé du streamer, écran public pour OBS. Une information secrète n’est jamais envoyée à un écran qui n’y a pas droit.'),
      feature('🤝', 'Collaborations', 'Invite d’autres streamers comme co-hôtes, règle leurs permissions, et réunis plusieurs communautés dans la même partie.'),
      feature('💬', 'Chat Twitch intégré', 'Le chat vote les événements et parie avec !vote et !parie. Les gagnants sont annoncés dans ton chat.'),
      feature('📱', 'Mobile et sans micro', 'Joystick tactile, messages rapides et pings : tout se joue sans téléchargement. Vocal par proximité en option.'),
      feature('🎓', 'Tutoriels', 'Chaque jeu a sa page « Comment jouer ? », une vidéo de démo et un tutoriel viewer de 30 secondes.'),
      feature('🛡️', 'Modération', 'Modérateurs délégués, exclusion, bannissement, sourdine, filtre de pseudos, file d’attente.')),
    h('footer', { class: 'foot' }, 'Brouhaha, plateforme de jeux pour streamers. ', h('a', { href: '/docs', 'data-link': true }, 'Guides'), ' · ', h('a', { href: '/docs/technique', 'data-link': true }, 'Documentation technique')));
  return mountCrowd(crowd);
}
const feature = (ic, t, d) => h('div', { class: 'feature' }, h('span', { class: 'ic', 'aria-hidden': 'true' }, ic), h('h3', {}, t), h('p', { class: 'muted small' }, d));

function library() {
  setTitle('Jeux');
  const search = h('input', { placeholder: 'Rechercher un jeu…', type: 'text' });
  const mode = h('select', {}, h('option', { value: '' }, 'Tous les rythmes'), h('option', { value: 'rt' }, 'Temps réel'), h('option', { value: 'turn' }, 'Par phases'));
  const size = h('select', {}, h('option', { value: '' }, 'Toutes tailles'), h('option', { value: 'small' }, 'Petits groupes (≤ 16)'), h('option', { value: 'big' }, 'Grandes communautés (≥ 30)'));
  const grid = h('div', { class: 'grid cols-3' });
  const draw = () => { const s = search.value.toLowerCase(); grid.innerHTML = ''; const list = GAMES.filter((g) => (!s || (g.name + g.tagline + g.genre).toLowerCase().includes(s)) && (!mode.value || (mode.value === 'rt') === g.realtime) && (!size.value || (size.value === 'small' ? g.maxPlayers <= 16 : g.maxPlayers >= 30))); list.forEach((g) => grid.append(gameCard(g))); if (!list.length) grid.append(h('div', { class: 'empty' }, 'Aucun jeu ne correspond.')); };
  search.oninput = draw; mode.onchange = draw; size.onchange = draw;
  app.append(h('h1', {}, 'Bibliothèque de jeux'), h('p', { class: 'muted' }, `${GAMES.length} jeux, chacun avec ses règles, ses rôles et sa condition de victoire. Clique un jeu pour lire « Comment jouer ? ».`), h('div', { class: 'filters' }, search, mode, size), grid);
  draw();
}

export function gameDocs(g) {
  const d = g.docs;
  const sec = (t, ...c) => h('div', { class: 'card sec' }, h('h3', {}, t), ...c);
  const list = (arr, ordered) => h(ordered ? 'ol' : 'ul', {}, arr.map((x) => h('li', {}, x)));
  const settings = g.settings.length ? list(g.settings.map((s) => `${s.label} — par défaut : ${s.type === 'boolean' ? (s.default ? 'oui' : 'non') : s.type === 'select' ? s.options.find((o) => o.value === s.default)?.label : s.default}${s.min !== undefined ? ` (de ${s.min} à ${s.max})` : ''}`)) : h('p', { class: 'muted' }, 'Aucun paramètre spécifique.');
  return h('div', { class: 'doc grid cols-2', style: `--gc:${g.color}` },
    sec('1. Principe', h('p', {}, d.principe)),
    sec('2. Objectif du streamer', h('p', {}, d.streamer), h('p', { class: 'small muted' }, `Rôle : ${g.streamerRole}`)),
    sec('3. Objectif des viewers', h('p', {}, d.viewers)),
    sec('4. Déroulement d’une partie', list(d.deroulement, true)),
    sec('5. Règles', list(d.regles)),
    sec('6. Victoire et défaite', h('p', {}, d.victoire)),
    sec('7. Commandes', list(g.controls), g.chatCommands.length ? h('div', {}, h('p', { class: 'small muted' }, 'Commandes du chat Twitch/YouTube :'), list(g.chatCommands)) : null, h('p', { class: 'small muted' }, 'Toujours disponibles : !vote 1-3 (événements proposés), !parie streamer|viewers N.')),
    sec('8. Paramètres personnalisables', settings, h('p', { class: 'small muted' }, `Joueurs : ${g.minPlayers} à ${g.maxPlayers} (streamers compris). Durée : ${g.duration}.`)),
    sec('9. Collaboration entre streamers', h('p', {}, d.collaboration)),
    sec('10. Événements spéciaux', g.events.length ? list(g.events.map((e) => `${e.label} : ${e.description}${e.crowd ? ' (votable par la foule)' : ''}`)) : h('p', { class: 'muted' }, 'Aucun.')),
    sec('11. Astuces d’animation', list(d.astuces)),
    sec('12. Particularités techniques', h('p', {}, d.technique), g.adaptation ? h('p', { class: 'small muted' }, `Adaptation : ${g.adaptation}`) : null, g.publicDelayMs ? h('p', { class: 'small muted' }, `Écran public en différé de ${g.publicDelayMs / 1000} s.`) : null));
}

function gamePage(id) {
  const g = gameById(id); if (!g) return notFound();
  setTitle(g.name);
  app.append(
    h('div', { class: 'game-hero', style: `--gc:${g.color}` }, h('div', { class: 'gi' }, g.icon), h('div', { style: 'flex:1' }, h('h1', { style: 'margin:0' }, g.name), h('p', { class: 'muted', style: 'margin:4px 0 8px' }, g.tagline), h('div', { class: 'row' }, h('span', { class: 'tag' }, g.genre), h('span', { class: 'tag' }, `${g.minPlayers}–${g.maxPlayers} joueurs`), h('span', { class: 'tag' }, `⏱ ${g.duration}`), h('span', { class: 'tag' }, `🎙 ${g.streamerRole}`))),
      h('div', { class: 'grid' }, h('a', { class: 'btn primary big', href: `/creer?jeu=${g.id}`, 'data-link': true }, 'Créer une salle'), h('button', { class: 'btn', onclick: () => showTutorial(g, { force: true }) }, '▶ Tutoriel viewer'), h('button', { class: 'btn ghost demo-btn', onclick: () => showDemo(g) }, '🎬 Voir la démo'))),
    h('h2', {}, 'Comment jouer ?'), gameDocs(g));
}

function createPage(preset) {
  setTitle('Créer une partie');
  app.append(h('h1', {}, 'Créer une partie'));
  const box = h('div'); app.append(box);
  ensureProfile(box, (p) => {
    box.innerHTML = '';
    let chosen = gameById(preset) ? preset : GAMES[0].id;
    const grid = h('div', { class: 'grid cols-3' });
    const go = h('button', { class: 'btn primary big', onclick: async () => { try { go.disabled = true; const r = await request('room.create', { gameId: chosen }); if (!p.tutorialDone) streamerGuide(() => request('profile.update', { tutorialDone: true }).catch(() => {})); navigate(`/salle/${r.code}/gestion`); } catch (e) { errToast(e); go.disabled = false; } } }, 'Ouvrir la salle');
    const draw = () => { grid.innerHTML = ''; for (const g of GAMES) { const c = gameCard(g); c.removeAttribute('data-link'); c.href = '#'; c.onclick = (e) => { e.preventDefault(); chosen = g.id; draw(); }; if (g.id === chosen) c.style.outline = `3px solid ${g.color}`; grid.append(c); } };
    draw();
    box.append(h('p', { class: 'muted' }, `Connecté en tant que ${p.name}. Choisis un jeu (tu pourras en changer dans la salle), puis ouvre la salle.`), h('div', { class: 'row', style: 'margin:12px 0 18px' }, go, h('a', { class: 'btn ghost', href: '/tableau-de-bord', 'data-link': true }, 'Mes salles')), grid);
  });
}

function joinPage() {
  setTitle('Rejoindre');
  const code = h('input', { placeholder: 'ABC123', maxlength: 6, style: 'font-size:28px;letter-spacing:.2em;text-transform:uppercase;text-align:center;font-family:var(--display);font-weight:800' });
  app.append(h('div', { class: 'card grid', style: 'max-width:460px;margin:40px auto;text-align:center' }, h('h1', {}, 'Rejoindre une salle'), h('p', { class: 'muted' }, 'Entre le code affiché sur le stream.'),
    h('form', { class: 'grid', onsubmit: (e) => { e.preventDefault(); const c = code.value.trim().toUpperCase(); if (/^[A-Z0-9]{6}$/.test(c)) navigate(`/salle/${c}`); else toast('Le code fait 6 caractères.', true); } }, code, h('button', { class: 'btn primary big', type: 'submit' }, 'Entrer'))));
  code.focus();
}

function dashboard() {
  setTitle('Tableau de bord');
  app.append(h('h1', {}, 'Tableau de bord streamer'));
  const box = h('div'); app.append(box);
  ensureProfile(box, async (p) => {
    box.innerHTML = '';
    const data = await request('profile.stats').catch((e) => { errToast(e); return { stats: { total: 0, byGame: [], recent: [], top: [] }, rooms: [] }; });
    const obsUrl = `${location.origin}/obs/${p.slug}?k=${p.obsKey}`;
    const inviteIn = h('input', { placeholder: 'Colle un lien ou un code d’invitation' });
    box.append(
      h('div', { class: 'grid cols-2' },
        h('div', { class: 'card grid' }, h('h3', {}, `👤 ${p.name}`), h('p', { class: 'muted small' }, `Identifiant de communauté : ${p.slug}${p.twitch ? ` · Twitch : ${p.twitch}` : ' · Twitch non renseigné'}`), h('div', { class: 'row' }, h('a', { class: 'btn primary', href: '/creer', 'data-link': true }, '🎬 Nouvelle salle'), h('a', { class: 'btn', href: '/parametres', 'data-link': true }, 'Modifier le profil'))),
        h('div', { class: 'card grid' }, h('h3', {}, '📺 Ton lien OBS (stable)'), h('p', { class: 'muted small' }, 'Ajoute-le une seule fois dans OBS comme « Source navigateur » (1920 × 1080). Il affiche automatiquement ta salle en cours, sans aucune information secrète.'), copyField(obsUrl), h('button', { class: 'btn small ghost', onclick: async () => { if (!confirm('Le lien actuel cessera de fonctionner. Continuer ?')) return; const np = await request('profile.rotateObs'); session.profile = np; toast('Nouveau lien OBS généré.'); route(); } }, 'Renouveler le lien (si quelqu’un l’a vu)'))),
      h('div', { class: 'grid cols-2', style: 'margin-top:14px' }, widgetLinks(p)),
      h('h2', {}, 'Mes salles ouvertes'),
      data.rooms.length ? h('div', { class: 'grid cols-2' }, data.rooms.map((r) => { const g = gameById(r.gameId); return h('div', { class: 'card grid', style: `--gc:${g?.color}` }, h('div', { class: 'row spread' }, h('b', {}, `${g?.icon} ${g?.name}`), h('span', { class: 'tag ' + (r.status === 'playing' ? 'live' : '') }, r.status === 'playing' ? 'en jeu' : r.status === 'ended' ? 'terminée' : 'lobby')), h('div', { class: 'small muted' }, `Code ${r.code} · ${r.members} connecté(s) · ${r.isHost ? 'tu es l’hôte' : `co-streamer chez ${r.host}`}`), h('div', { class: 'row' }, h('a', { class: 'btn small primary', href: `/salle/${r.code}/gestion`, 'data-link': true }, '⚙️ Gestion'), h('a', { class: 'btn small', href: `/salle/${r.code}/streamer`, 'data-link': true }, '🎮 Mon écran de jeu'), h('a', { class: 'btn small ghost', href: `/salle/${r.code}`, 'data-link': true }, '👀 Vue viewer'))); })) : h('div', { class: 'empty card' }, 'Aucune salle ouverte.'),
      h('h2', {}, 'Rejoindre une collaboration'),
      h('form', { class: 'row', onsubmit: (e) => { e.preventDefault(); const m = inviteIn.value.trim().match(/([A-Za-z0-9_-]{6,})\/?$/); if (m) navigate(`/invitation/${m[1]}`); } }, h('div', { style: 'flex:1;min-width:240px' }, inviteIn), h('button', { class: 'btn', type: 'submit' }, 'Ouvrir l’invitation')),
      h('h2', {}, 'Statistiques'),
      h('div', { class: 'grid cols-2' },
        h('div', { class: 'card' }, h('h3', {}, `${data.stats.total} partie(s) jouée(s)`), data.stats.byGame.length ? h('table', { class: 'tbl' }, h('tr', {}, h('th', {}, 'Jeu'), h('th', {}, 'Parties')), data.stats.byGame.map((b) => h('tr', {}, h('td', {}, `${gameById(b.game)?.icon ?? ''} ${gameById(b.game)?.name ?? b.game}`), h('td', {}, b.n)))) : h('p', { class: 'muted' }, 'Pas encore de partie.')),
        h('div', { class: 'card' }, h('h3', {}, 'Meilleurs joueurs de ta communauté'), data.stats.top.length ? h('table', { class: 'tbl' }, h('tr', {}, h('th', {}, 'Joueur'), h('th', {}, 'Victoires'), h('th', {}, 'Parties')), data.stats.top.map((t) => h('tr', {}, h('td', {}, t.name), h('td', {}, t.wins), h('td', {}, t.games)))) : h('p', { class: 'muted' }, '—'))),
      h('h2', {}, 'Dernières parties'),
      h('div', { class: 'card' }, data.stats.recent.length ? h('table', { class: 'tbl' }, h('tr', {}, h('th', {}, 'Date'), h('th', {}, 'Jeu'), h('th', {}, 'Résultat'), h('th', {}, 'Joueurs')), data.stats.recent.map((r) => h('tr', {}, h('td', {}, fmtDate(r.endedAt)), h('td', {}, gameById(r.game)?.name ?? r.game), h('td', {}, r.label), h('td', {}, r.players)))) : h('p', { class: 'muted' }, '—')));
    const extra = h('div'); box.append(extra); streamerSections(extra, session.profile || p);
    const tq = new URLSearchParams(location.search).get('twitch');
    if (tq === 'ok') toast('✅ Compte Twitch connecté !'); else if (tq === 'erreur') toast('La connexion Twitch a échoué. Réessaie.', true);
  });
}

async function invitePage(code) {
  setTitle('Invitation');
  await whenReady();
  let info;
  try { info = await request('invite.info', { code }); } catch (e) { app.append(h('div', { class: 'notice bad' }, e.message)); return; }
  const card = h('div', { class: 'card grid', style: 'max-width:560px;margin:30px auto' });
  app.append(card);
  card.append(h('h1', {}, info.kind === 'cohost' ? '🤝 Invitation à co-streamer' : '🛡️ Invitation à modérer'), h('p', {}, `${info.host} t’invite dans sa salle ${info.room} (${info.game}).`), info.target ? h('p', { class: 'muted small' }, `Invitation destinée à : ${info.target}`) : null,
    h('div', {}, h('b', { class: 'small' }, 'Permissions accordées :'), info.perms.length ? h('ul', {}, info.perms.map((x) => h('li', { class: 'small' }, x))) : h('p', { class: 'small muted' }, info.kind === 'cohost' ? 'Aucune : tu participes uniquement comme joueur.' : 'Aucune permission particulière.')));
  if (info.status !== 'pending') { card.append(h('div', { class: 'notice warn' }, `Cette invitation est ${{ accepted: 'déjà acceptée', refused: 'refusée', revoked: 'retirée' }[info.status]}.`)); return; }
  const actions = h('div', { class: 'row' });
  const refuse = h('button', { class: 'btn ghost', onclick: async () => { try { await request('invite.refuse', { code }); card.append(h('div', { class: 'notice' }, 'Invitation refusée.')); actions.remove(); } catch (e) { errToast(e); } } }, 'Refuser');
  if (info.kind === 'cohost') {
    const box = h('div'); card.append(box);
    ensureProfile(box, () => { box.innerHTML = ''; actions.append(h('button', { class: 'btn primary', onclick: async () => { try { await request('invite.accept', { code }); toast('Tu es maintenant co-streamer !'); navigate(`/salle/${info.room}/gestion`); } catch (e) { errToast(e); } } }, `Accepter en tant que ${session.profile.name}`), refuse); card.append(actions); });
  } else {
    const name = h('input', { placeholder: 'Ton pseudo de modérateur', maxlength: 20 });
    actions.append(h('button', { class: 'btn primary', onclick: async () => { try { const r = await request('invite.accept', { code, name: name.value }); localStorage.setItem('sa.mod.' + r.code, r.modKey); navigate(`/salle/${r.code}/gestion?mod=${encodeURIComponent(r.modKey)}`); } catch (e) { errToast(e); } } }, 'Accepter'), refuse);
    card.append(h('label', { class: 'field' }, 'Pseudo', name), actions);
  }
}

async function leaderboards() {
  setTitle('Classements');
  app.append(h('h1', {}, 'Classements'));
  const sel = h('select', {}, h('option', { value: '' }, 'Tous les jeux'), GAMES.map((g) => h('option', { value: g.id }, `${g.icon} ${g.name}`)));
  const comm = h('input', { placeholder: 'Filtrer par communauté (identifiant)' });
  const seasons = await fetch(apiUrl('/api/seasons')).then((r) => r.json()).catch(() => ({ current: '', seasons: [] }));
  const monthName = (s) => { const [y, m] = s.split('-'); return new Date(Date.UTC(+y, +m - 1, 1)).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' }); };
  const season = h('select', {}, h('option', { value: seasons.current }, `Saison en cours (${monthName(seasons.current || '2026-01')})`), seasons.seasons.filter((x) => x.season !== seasons.current).map((x) => h('option', { value: x.season }, `Saison ${monthName(x.season)}`)), h('option', { value: '' }, 'Depuis le début'));
  const out = h('div', { class: 'grid cols-2' });
  const archive = h('div');
  const past = seasons.seasons.filter((x) => x.season !== seasons.current && x.podium.length);
  if (past.length) archive.append(h('h2', {}, '🗂️ Saisons passées'), h('div', { class: 'grid cols-3' }, past.map((x) => h('div', { class: 'card' }, h('h3', {}, monthName(x.season)), h('p', { class: 'small muted' }, `${x.matches} partie(s)`), x.podium.map((p, i) => h('div', {}, `${['🥇', '🥈', '🥉'][i]} ${p.name} — ${p.wins} victoire(s)`))))));
  const load = async () => {
    const d = await fetch(apiUrl(`/api/leaderboard?game=${sel.value}&community=${encodeURIComponent(comm.value.trim())}&season=${season.value}`)).then((r) => r.json());
    out.innerHTML = '';
    out.append(h('div', { class: 'card' }, h('h3', {}, '🏆 Joueurs'), d.players.length ? h('table', { class: 'tbl' }, h('tr', {}, h('th', {}, '#'), h('th', {}, 'Joueur'), h('th', {}, 'Communauté'), h('th', {}, 'Victoires'), h('th', {}, 'Parties'), h('th', {}, 'Score')), d.players.map((p, i) => h('tr', {}, h('td', {}, i + 1), h('td', {}, p.name), h('td', { class: 'muted' }, p.community), h('td', {}, p.wins), h('td', {}, p.games), h('td', {}, p.score)))) : h('p', { class: 'muted' }, 'Pas encore de résultats.')),
      h('div', { class: 'card' }, h('h3', {}, '🤝 Communautés'), d.communities.length ? h('table', { class: 'tbl' }, h('tr', {}, h('th', {}, 'Communauté'), h('th', {}, 'Victoires'), h('th', {}, 'Parties'), h('th', {}, 'Joueurs')), d.communities.map((c) => h('tr', {}, h('td', {}, c.community), h('td', {}, c.wins), h('td', {}, c.games), h('td', {}, c.players)))) : h('p', { class: 'muted' }, '—')));
  };
  sel.onchange = load; comm.onchange = load; season.onchange = load;
  app.append(h('p', { class: 'muted' }, 'Une saison dure un mois civil : le classement repart à zéro chaque mois, les saisons passées restent consultables.'), h('div', { class: 'filters' }, season, sel, comm), out, archive);
  load();
}

function docsPage() {
  setTitle('Guides');
  app.append(h('h1', {}, 'Guides et documentation'),
    h('div', { class: 'grid cols-3' },
      h('a', { class: 'card', href: '/docs/streamer', 'data-link': true, style: 'text-decoration:none' }, h('h3', {}, '🎬 Guide du streamer'), h('p', { class: 'muted small' }, 'Créer une salle, configurer OBS, gérer viewers, collaborations et modérateurs.')),
      h('a', { class: 'card', href: '/docs/viewer', 'data-link': true, style: 'text-decoration:none' }, h('h3', {}, '🎮 Guide du viewer'), h('p', { class: 'muted small' }, 'Rejoindre, jouer, voter, parier, communiquer sans micro.')),
      h('a', { class: 'card', href: '/docs/technique', 'data-link': true, style: 'text-decoration:none' }, h('h3', {}, '🛠️ Technique et limites'), h('p', { class: 'muted small' }, 'Fonctionnement, sécurité, fonctionnalités désactivées, capacité.'))),
    h('h2', {}, 'Guide de chaque jeu'), h('div', { class: 'grid cols-3' }, GAMES.map(gameCard)));
}

function guidePage(kind) {
  const sec = (t, ...c) => h('div', { class: 'card sec' }, h('h3', {}, t), ...c);
  const ul = (...items) => h('ul', {}, items.map((x) => h('li', {}, x)));
  const f = session.features || {};
  if (kind === 'streamer') {
    setTitle('Guide du streamer');
    app.append(h('h1', {}, 'Guide du streamer'), h('div', { class: 'doc grid cols-2' },
      sec('1. Créer son profil', h('p', {}, 'Page « Créer une partie » : choisis un nom. Une clé secrète est stockée dans ton navigateur (exportable dans Paramètres). Renseigne ta chaîne Twitch pour activer les commandes du chat.')),
      sec('2. Les trois écrans', ul('Gestion (/salle/CODE/gestion) : jeu, paramètres, joueurs, collaboration, modération, événements, statistiques.', 'Mon écran de jeu (/salle/CODE/streamer) : là où tu joues, avec tes informations secrètes. Ne le capture jamais dans OBS.', 'Écran public (/obs/ton-identifiant?k=…) : à capturer dans OBS. Lien stable d’une session à l’autre.'), h('p', { class: 'small muted' }, 'Un seul écran physique suffit : ouvre la gestion et ton écran de jeu dans deux onglets ou fenêtres.')),
      sec('3. Configurer OBS', ul('Sources → + → Navigateur.', 'Colle ton lien OBS depuis le tableau de bord.', 'Largeur 1920, hauteur 1080. Coche « Rafraîchir quand la scène devient active » si tu veux.', 'Le fond est transparent sur les bords : place-le au-dessus de ta caméra ou d’un fond.')),
      sec('4. Faire entrer les viewers', ul('Partage le lien /salle/CODE (ou le code à 6 caractères) dans ton chat.', 'Les viewers cliquent « Je veux jouer ». Au lancement, la plateforme prend les premiers inscrits (ou au hasard, réglable), dans la limite du jeu.', 'Les autres restent dans la foule : ils votent les événements et parient.', 'Priorité : dans l’onglet Joueurs, tu peux faire passer quelqu’un en priorité.')),
      sec('5. Collaborer avec d’autres streamers', ul('Onglet Collaboration → « Inviter un co-streamer » : choisis ses permissions, envoie-lui le lien.', 'Il accepte avec son propre profil : il garde son OBS et son lien public, qui affiche la même partie.', 'Chaque co-streamer a un lien viewer dédié (?c=son-identifiant) : ses viewers sont comptés dans sa communauté.', 'Tu peux modifier ses permissions ou le retirer à tout moment. Toi seul invites des co-streamers.')),
      sec('6. Modérateurs', ul('Onglet Collaboration → « Inviter un modérateur » : lien à usage unique.', 'Permissions possibles : modérer, gérer les joueurs, déclencher des événements, modérer le vocal.', 'Un modérateur n’a jamais accès à ton écran de jeu privé.')),
      sec('7. Pendant la partie', ul('Lancer, mettre en pause, arrêter : onglet Partie.', 'Événements : boutons d’événements (ou vote automatique de la foule toutes les 60 s, réglable).', 'Paris : ouverts 30 s au début de chaque partie, en points virtuels sans valeur.', 'Si tu te déconnectes en jouant, la partie se met en pause 2 minutes au maximum.')),
      sec('8. Commandes du chat', ul('!vote 1, !vote 2, !vote 3 : voter l’événement proposé.', '!parie streamer 20 / !parie viewers 20 : parier des points.', 'Commandes propres à chaque jeu : voir sa page « Comment jouer ? ».'), h('p', { class: 'small muted' }, `Lecture du chat Twitch : ${f.twitchChat ? 'active sur ce serveur' : 'désactivée sur ce serveur'}. YouTube : ${f.youtubeChat ? 'active' : 'désactivée (clé API non configurée)'}.`)),
      sec('9. Capacité', h('p', {}, `Ce serveur accepte ${f.maxConnections ?? 50} connexions simultanées au total (streamers, co-streamers, modérateurs, viewers, écrans OBS compris). Au-delà, les nouveaux arrivants attendent dans une file avec leur position.`)),
      sec('10. Soirées, compte à rebours, clips', ul('Mode soirée (onglet Partie) : enchaîne 2 à 10 jeux, score cumulé, podium final annoncé sur le stream.', 'Compte à rebours « prochaine partie dans 5 min », affiché aux viewers et sur les widgets OBS.', 'Clip des 15 dernières secondes de l’écran public (jeux avec arène), téléchargé en vidéo.')),
      sec('11. Twitch et Discord', ul('Tableau de bord → Connexion Twitch : annonces dans ton chat (début de partie avec le lien, gagnants, podium).', 'Les abonnements, bits et raids sont lus sans connexion : bandeau de remerciement, XP pour la personne, événement offert en jeu.', 'Badges visibles à côté des pseudos : 👑 streamer, ⚔️ modérateur, 💎 VIP, 💜 abonné. Abonnés et VIP prioritaires pour jouer (réglable).', 'Webhook Discord : mêmes annonces sur ton serveur.')),
      sec('12. Mon contenu', h('p', {}, 'Tableau de bord → Mon contenu : tes propres questions de Quiz, mots de l’Oracle et lois du Royaume.'))));
  } else if (kind === 'viewer') {
    setTitle('Guide du viewer');
    app.append(h('h1', {}, 'Guide du viewer'), h('div', { class: 'doc grid cols-2' },
      sec('Rejoindre', ul('Clique le lien partagé par le streamer, ou va sur « Rejoindre » et tape le code.', 'Choisis un pseudo (filtré automatiquement).', 'Aucun compte : ta progression est liée à ce navigateur.')),
      sec('Jouer', ul('Clique « Je veux jouer » dans la salle.', 'Au lancement, un tutoriel de 30 s s’affiche la première fois (passable).', 'Ordinateur : ZQSD, WASD ou flèches. Mobile : joystick en bas à gauche.', 'Tes informations secrètes (rôle, indices) sont encadrées en rose : ne les montre pas !')),
      sec('Sans micro', ul('Messages rapides sous le chat (un clic).', 'Chat écrit (en jeu, certains jeux le transforment en parole de proximité ou en propositions).', 'Le vocal est facultatif et désactivé par défaut.')),
      sec('La foule', ul('Si tu ne joues pas : vote les événements proposés et parie sur l’issue (points virtuels).', 'Dans certains jeux, la foule a son propre rôle : jury du Procès, propositions de l’Oracle, pièges de l’Oie…')),
      sec('Déconnexion', h('p', {}, 'Si ta connexion coupe, reviens sur la page dans les 30 secondes : tu reprends ta place automatiquement.')),
      sec('Respect', h('p', {}, 'Le streamer et ses modérateurs peuvent te rendre muet, t’exclure (5 minutes) ou te bannir de la salle.')),
      sec('Progression', ul('Chaque partie rapporte de l’XP : 10 pour jouer, 25 de plus en cas de victoire, plus ton score. Suivre une partie depuis la foule rapporte 5 XP.', 'Les niveaux débloquent couleurs, formes, accessoires, auras et titres pour ton personnage (page « Mon perso »).', '12 succès à débloquer, et un classement qui repart à zéro chaque mois (saisons).', 'Lie ton compte Twitch pour afficher ton badge d’abonné ou de VIP et gagner de l’XP avec tes abonnements et bits.')),
      sec('Réactions et accessibilité', ul('Boutons de réaction sous le chat : tes émojis s’envolent sur le stream.', 'Paramètres : mode daltonien, texte agrandi, animations réduites, sons et musique.'))));
  } else {
    setTitle('Documentation technique');
    app.append(h('h1', {}, 'Technique et limites'), h('div', { class: 'doc grid cols-2' },
      sec('Architecture', ul('Un seul serveur Node.js (TypeScript) : HTTP, WebSocket, simulation des jeux, base SQLite intégrée.', 'Le serveur fait autorité : il calcule l’état et envoie à chaque écran une vue filtrée par son rôle.', 'Client web sans framework ni étape de compilation.')),
      sec('Sécurité des informations privées', ul('Chaque écran reçoit uniquement la vue de son rôle (joueur, streamer, public, foule, modération).', 'Les écrans publics des jeux à risque (Effraction) sont en différé.', 'Les permissions sont vérifiées côté serveur à chaque action.')),
      sec('Fonctionnalités désactivées ou limitées', ul(`Vocal (WebRTC pair-à-pair, audio seul) : ${f.voice ? (f.voice.turn === 'stun' ? 'activé, sans relais TURN : il peut échouer en 4G ou sur un réseau d’entreprise' : 'activé avec relais TURN') : 'désactivé sur ce serveur'}. Chaque joueur entend au plus 8 personnes à la fois ; le streamer l’active salle par salle.`, 'Lecture du chat YouTube : nécessite une clé API Google gratuite à quotas (désactivée sans clé).', `Écriture dans le chat Twitch et liaison des comptes Twitch : ${f.twitchConnect ? 'activées sur ce serveur' : 'désactivées sur ce serveur (application Twitch gratuite à configurer)'}.`, 'Profils streamer par clé secrète (pas de mot de passe) ; la connexion Twitch sert à écrire dans le chat et à vérifier les badges, pas à se connecter.', `Publicité : ${f.ads ? 'configurée (jamais sur l’écran OBS ni l’écran privé du streamer)' : 'aucune'}.`)),
      sec('Capacité', h('p', {}, `Limite globale actuelle : ${f.maxConnections ?? 50} connexions WebSocket simultanées, réglable par la variable MAX_CONNECTIONS ou à chaud par l’API admin.`), f.bandwidth?.budgetMb ? h('p', { class: 'small muted' }, `Trafic du mois : ${f.bandwidth.usedMb} Mo sur ${f.bandwidth.budgetMb} Mo. Au-delà de 80 %, les jeux temps réel passent en mode économie ; à 95 %, ils sont suspendus jusqu’au mois suivant (les jeux par phases restent disponibles).`) : null)));
  }
}

function settingsPage() {
  setTitle('Paramètres');
  const tq = new URLSearchParams(location.search).get('twitch');
  if (tq === 'bot') toast('🤖 Compte bot Twitch connecté : les annonces partiront de ce compte.'); else if (tq === 'erreur') toast('La connexion Twitch a échoué.', true);
  app.append(h('h1', {}, 'Paramètres'));
  const box = h('div', { class: 'grid cols-2' }); app.append(box);
  const local = h('div', { class: 'card grid' }, h('h3', {}, 'Préférences de ce navigateur'),
    h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: prefs.tutorials, onchange: (e) => { prefs.tutorials = e.target.checked; savePrefs(); } }), 'Afficher les tutoriels des jeux'),
    h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: prefs.reduceMotion, onchange: (e) => { prefs.reduceMotion = e.target.checked; savePrefs(); } }), 'Réduire les animations'),
    h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: prefs.colorblind, onchange: (e) => { prefs.colorblind = e.target.checked; savePrefs(); } }), 'Mode daltonien (rouge et vert remplacés par orange et bleu dans les jeux)'),
    h('label', { class: 'field' }, 'Taille du texte', h('select', { onchange: (e) => { prefs.textSize = Number(e.target.value); savePrefs(); } }, [[100, 'Normale'], [115, 'Grande'], [130, 'Très grande']].map(([v, l]) => h('option', { value: v, selected: prefs.textSize === v }, l)))),
    h('h3', { style: 'margin:10px 0 0' }, '🔊 Sons'),
    h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: prefs.sound, onchange: (e) => { prefs.sound = e.target.checked; savePrefs(); } }), 'Effets sonores (début, fin, compte à rebours, réactions)'),
    h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: prefs.music, onchange: (e) => { prefs.music = e.target.checked; savePrefs(); applyAudioPrefs(); } }), 'Musique d’ambiance'),
    h('label', { class: 'field' }, 'Volume', h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: prefs.volume, oninput: (e) => { prefs.volume = Number(e.target.value); savePrefs(); applyAudioPrefs(); } })),
    h('button', { class: 'btn danger', onclick: () => { if (confirm('Effacer le profil et les préférences enregistrés dans ce navigateur ?')) { localStorage.clear(); location.href = '/'; } } }, 'Effacer mes données locales'));
  box.append(local);
  const acc = h('div', { style: 'grid-column:1/-1' }); app.insertBefore(acc, box);
  whenReady().then(async () => { try { acc.append(accountCard(await request('viewer.progress'))); } catch {} });
  whenReady().then(() => {
    const p = session.profile;
    if (!p) { box.append(h('div', { class: 'card' }, h('h3', {}, 'Profil streamer'), h('p', { class: 'muted' }, 'Aucun profil dans ce navigateur.'), h('div', { class: 'row' }, h('a', { class: 'btn primary', href: '/creer', 'data-link': true }, 'Créer un profil')), h('h3', { style: 'margin-top:16px' }, 'Restaurer avec ma clé'), restoreForm())); return; }
    const name = h('input', { value: p.name }); const tw = h('input', { value: p.twitch || '' }); const yt = h('input', { value: p.youtube || '' });
    box.append(h('form', { class: 'card grid', onsubmit: async (e) => { e.preventDefault(); try { session.profile = await request('profile.update', { name: name.value, twitch: tw.value, youtube: yt.value }); toast('Profil enregistré.'); } catch (err) { errToast(err); } } },
      h('h3', {}, 'Profil streamer'), h('label', { class: 'field' }, 'Nom affiché', name), h('label', { class: 'field' }, 'Chaîne Twitch', tw), h('label', { class: 'field' }, 'Vidéo YouTube en direct (identifiant)', yt), h('button', { class: 'btn primary', type: 'submit' }, 'Enregistrer'),
      h('details', {}, h('summary', { class: 'small muted' }, 'Ma clé secrète (pour utiliser ce profil sur un autre navigateur)'), copyField(p.secret), h('p', { class: 'small muted' }, 'Ne la partage jamais : elle donne le contrôle de tes salles.'))));
    box.append(h('div', { class: 'card' }, h('h3', {}, 'Utiliser un autre profil'), restoreForm()));
  });
}
function restoreForm() {
  const k = h('input', { placeholder: 'Clé secrète' });
  return h('form', { class: 'row', onsubmit: (e) => { e.preventDefault(); if (k.value.trim()) { setSecret(k.value.trim()); location.reload(); } } }, h('div', { style: 'flex:1' }, k), h('button', { class: 'btn', type: 'submit' }, 'Utiliser'));
}

// ---------- Démarrage ----------
on('state', (s) => { const cap = document.getElementById('cap'); cap.textContent = s === 'open' ? `● ${session.capacity?.connected ?? '?'}/${session.capacity?.limit ?? 50} connectés` : s === 'queued' ? 'File d’attente…' : 'Reconnexion…'; });
on('queued', (m) => { let q = document.getElementById('queue'); if (!q) { q = h('div', { class: 'queue-screen', id: 'queue' }); document.body.append(q); } q.innerHTML = `<div><h1>Plateforme complète</h1><p class="muted">${m.capacity.connected}/${m.capacity.limit} connexions. Tu es en position <b>${m.position}</b> dans la file d’attente.</p><p class="small dim">La page se connectera toute seule dès qu’une place se libère.</p></div>`; });
on('rejected', (m) => { let q = document.getElementById('queue'); if (!q) { q = h('div', { class: 'queue-screen', id: 'queue' }); document.body.append(q); } q.innerHTML = `<div><h1>Plateforme complète</h1><p class="muted">${esc(m.reason)}</p><p class="small dim">Nouvel essai automatique dans 15 secondes.</p></div>`; });
on('session', () => {
  document.getElementById('queue')?.remove(); document.getElementById('wake')?.remove();
  if (session.features?.persistence === 'degraded' && session.profile) toast('⚠️ La base de données est indisponible : les changements de cette session ne seront pas sauvegardés.');
});
on('toast', (m) => toast(m.msg));

// Hébergement gratuit : le serveur de jeu peut être en veille (réveil jusqu'à environ une minute).
function wakeScreen(show) {
  let w = document.getElementById('wake');
  if (!show) { w?.remove(); return; }
  if (w) return;
  w = h('div', { class: 'queue-screen', id: 'wake' }, h('div', {}, h('h1', {}, '⏳ Démarrage du serveur de jeu'), h('p', { class: 'muted' }, 'L’hébergement gratuit met le serveur en veille quand personne ne joue. Il se réveille, cela peut prendre jusqu’à une minute.'), h('p', { class: 'small dim' }, 'La page continue toute seule, inutile de recharger.')));
  document.body.append(w);
}
async function loadGames() {
  for (let i = 0; ; i++) {
    try { const r = await fetch(apiUrl('/api/games')); if (r.ok) return await r.json(); } catch {}
    wakeScreen(true);
    await new Promise((res) => setTimeout(res, Math.min(5000, 1000 + i * 1000)));
  }
}

(async () => {
  savePrefs();
  const slow = setTimeout(() => wakeScreen(true), 4000);
  GAMES = await loadGames();
  clearTimeout(slow);
  connect();
  // retour de la connexion Twitch : on récupère la session du compte avec le code à usage unique
  const lq = new URLSearchParams(location.search);
  if (lq.get('login')) {
    await whenReady();
    try { const r = await request('account.claim', { code: lq.get('login') }); lq.delete('login'); useToken(r.token, location.pathname + (lq.toString() ? '?' + lq : '')); return; }
    catch (e) { toast(e.message, true); history.replaceState({}, '', location.pathname); }
  }
  route();
})();
