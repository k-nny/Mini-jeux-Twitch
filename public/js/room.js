// Pages de salle : viewer, écran de jeu privé du streamer (interface 2), gestion/modération (interface 1), écran public OBS (interface 3).
import { h, esc, toast, errToast, copyField, setTitle, commColor, modal, loadScript, fxCss, keepFocus } from './ui.js';
import { on, request, send, session, whenReady, join, leave, goAway, clock } from './net.js';
import { createGameView } from './render.js';
import { showTutorial, tutorialSeen } from './tutorial.js';
import { Voice, levelMeter } from './voice.js';
import { GAMES, gameById, prefs, navigate } from './app.js';
import { play } from './sfx.js';
import { clipButton } from './clip.js';
import { syncBanner, removeBanner, endOfGameAd } from './ads.js';

const REACTIONS = ['😂', '🔥', '😱', '👏', '❤️', '💀', '🎉', '😮'];
const nameTag = (icons, name) => (icons ? `${icons} ${name}` : name);

/** Réactions qui s'envolent (émojis du site, émotes du chat Twitch). */
function floatReactions(items, layer) {
  for (const it of items.slice(0, 12)) {
    const el = it.img ? h('img', { src: it.img, alt: it.e, class: 'react-fly', referrerpolicy: 'no-referrer' }) : h('span', { class: 'react-fly' }, it.e);
    el.style.left = `${8 + Math.random() * 84}%`; el.style.animationDuration = `${2.6 + Math.random() * 1.6}s`;
    layer.append(el); setTimeout(() => el.remove(), 4500);
  }
}
function bannerEl(room) { return room.banner ? h('div', { class: 'live-banner ' + room.banner.kind }, room.banner.text) : null; }
function countdownEl(room) { if (!room.nextIn) return null; const m = Math.floor(room.nextIn / 60), s = room.nextIn % 60; return h('div', { class: 'notice' }, `⏳ Prochaine partie dans ${m}:${String(s).padStart(2, '0')}`); }
function seriesCard(room) {
  const s = room.series; if (!s) return null;
  return h('div', { class: 'card grid series' }, h('div', { class: 'row spread' }, h('h3', { style: 'margin:0' }, s.done ? '🎉 Soirée terminée' : `🎉 Soirée : jeu ${Math.min(s.idx + 1, s.games.length)}/${s.games.length}`), s.autoIn ? h('span', { class: 'tag' }, `jeu suivant dans ${s.autoIn} s`) : null),
    h('div', { class: 'small muted' }, s.games.map((id, i) => `${i < s.idx || s.done ? '✅' : i === s.idx ? '▶️' : '⏳'} ${gameById(id)?.name ?? id}`).join(' · ')),
    s.standings.length ? h('table', { class: 'tbl' }, s.standings.slice(0, 10).map((v, i) => h('tr', {}, h('td', {}, ['🥇', '🥈', '🥉'][i] || i + 1), h('td', {}, nameTag(v.icons, v.name)), h('td', { class: 'small muted' }, `${v.wins} victoire(s)`), h('td', { style: 'text-align:right' }, h('b', {}, `${v.points} pts`))))) : h('p', { class: 'small muted' }, 'Le classement apparaît après le premier jeu.'));
}
function lobbyList(room) {
  if (!room.lobby?.length) return null;
  return h('div', { class: 'lobby-list' }, room.lobby.map((m) => h('span', { class: 'lobby-p' + (m.streamer ? ' streamer' : '') + (m.creator ? ' creator' : '') + (m.supporter ? ' supporter' : ''), title: m.title ? `${m.title} · niveau ${m.level}` : '' }, h('i', { style: `background:${fxCss(m.color) || 'var(--accent)'}` }), m.acc ? m.acc + ' ' : '', m.creator ? h('b', { class: 'creator-name' }, nameTag(m.icons, m.name)) : nameTag(m.icons, m.name), m.creator ? h('small', { class: 'creator-title' }, ' · Créateur de Brouhaha') : m.streamer ? null : h('small', {}, ` niv. ${m.level}`))));
}

const PERM_LABELS = { start: 'Lancer / pause / arrêt', settings: 'Jeu et paramètres', players: 'Gérer les joueurs', moderate: 'Modérer', events: 'Déclencher des événements', private: 'Voir les infos privées du principal', voice: 'Modérer le vocal' };
const MOD_PERMS = ['moderate', 'players', 'events', 'voice'];
const lastInvite = { cohost: '', mod: '' }; // dernier lien généré (survit aux mises à jour de l’onglet)

function gameAction(a) { send({ t: 'game', action: a }); }
function crowdAct(cmd, args) { send({ t: 'crowd.act', cmd, args }); }
const act = (t, payload = {}) => request(t, payload).catch(errToast);

// ---------- Blocs communs ----------
function roomHead(room, mode) {
  const g = gameById(room.gameId);
  const all = [{ name: room.host.name, slug: room.host.slug, host: true }, ...room.cohosts.map((c) => ({ name: c.name, slug: c.slug }))];
  const status = { lobby: h('span', { class: 'tag' }, 'Salle d’attente'), playing: h('span', { class: 'tag live' }, room.paused ? '⏸ En pause' : '● En jeu'), ended: h('span', { class: 'tag ok' }, 'Partie terminée') }[room.status];
  const links = h('div', { class: 'row' });
  const isStreamer = room.me.isHost || room.me.isCohost;
  if (mode !== 'viewer') links.append(h('a', { class: 'btn small ghost', href: `/salle/${room.code}`, 'data-link': true }, '👀 Vue viewer'));
  if (isStreamer && mode !== 'streamer') links.append(h('a', { class: 'btn small', href: `/salle/${room.code}/streamer`, 'data-link': true }, '🎮 Mon écran de jeu'));
  if ((isStreamer || room.me.modName) && mode !== 'manage') links.append(h('a', { class: 'btn small', href: `/salle/${room.code}/gestion${room.me.modName ? '?mod=' + encodeURIComponent(localStorage.getItem('sa.mod.' + room.code) || '') : ''}`, 'data-link': true }, '⚙️ Gestion'));
  links.append(h('a', { class: 'btn small ghost', href: `/jeux/${g.id}`, target: '_blank' }, '📖 Règles'));
  return h('div', { class: 'room-head', style: `--gc:${g.color}` }, h('span', { class: 'gi' }, g.icon), h('div', {}, h('b', {}, g.name), h('div', { class: 'small muted' }, { viewer: 'Vue viewer', streamer: 'Écran de jeu privé du streamer', manage: 'Gestion et modération' }[mode])), h('span', { class: 'code', title: 'Code de la salle' }, room.code), status,
    h('div', { class: 'collab-list' }, all.map((c) => h('span', { class: 'collab', title: c.host ? 'Streamer principal' : 'Co-streamer' }, h('span', { class: 'av', style: `background:${commColor(c.slug, room.communities)}` }, c.name[0]?.toUpperCase()), c.name, c.host ? ' 👑' : ''))),
    h('div', { style: 'flex:1' }), links);
}

// Chat de la salle : construit une seule fois puis mis à jour sur place, pour ne jamais faire perdre
// la saisie (focus, texte, curseur) ni la position de lecture quand un message arrive.
function msgEl(m, room) {
  if (m.scope === 'system') return h('div', { class: 'msg system' }, m.text);
  const creator = m.icons?.includes('🛠️');
  return h('div', { class: 'msg ' + (m.scope === 'team' ? 'team' : '') }, h('b', { class: creator ? 'creator-name' : '', style: creator ? '' : `color:${commColor(m.community, room.communities)}` }, nameTag(m.icons, m.name)), ' ', m.quick ? h('i', {}, m.text) : m.text);
}
function createChat(state) {
  const msgs = h('div', { class: 'msgs', 'aria-live': 'polite' });
  const inp = h('input', { maxlength: 200, 'aria-label': 'Message pour le chat de la salle' });
  inp.oninput = () => (state.draft = inp.value);
  const team = h('input', { type: 'checkbox', onchange: (e) => (state.team = e.target.checked) });
  const teamLbl = h('label', { class: 'check small' }, team, 'Équipe');
  const form = h('form', { onsubmit: (e) => { e.preventDefault(); if (!inp.value.trim()) return; request('chat', { text: inp.value, scope: state.team ? 'team' : 'all' }).catch(errToast); inp.value = ''; state.draft = ''; inp.focus(); } }, inp, h('button', { class: 'btn primary', type: 'submit', 'aria-label': 'Envoyer' }, '➤'));
  const quick = h('div', { class: 'quick' }); const reacts = h('div', { class: 'reacts' });
  const el = h('div', { class: 'card chat' }, h('div', { class: 'row spread' }, h('h3', { style: 'margin:0' }, '💬 Chat de la salle'), teamLbl), msgs, form, quick, reacts);
  let sigQuick = '', sigReacts = '', shown = [], fresh = true;
  return {
    el,
    update(room) {
      const g = gameById(room.gameId);
      // messages : on n'ajoute que les nouveaux (le serveur garde les derniers)
      const atBottom = fresh || msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 40;
      const key = (m) => `${m.id ?? ''}|${m.at ?? ''}|${m.text}`;
      const keys = room.chat.map(key);
      let common = 0; // plus long recouvrement entre la fin affichée et le début reçu
      for (let k = Math.min(shown.length, keys.length); k > 0; k--) { let ok = true; for (let i = 0; i < k; i++) if (shown[shown.length - k + i] !== keys[i]) { ok = false; break; } if (ok) { common = k; break; } }
      if (!common && shown.length) msgs.innerHTML = '';
      else for (let i = 0; i < shown.length - common; i++) msgs.firstChild?.remove();
      for (const m of room.chat.slice(common)) msgs.append(msgEl(m, room));
      shown = keys;
      if (atBottom) requestAnimationFrame(() => (msgs.scrollTop = msgs.scrollHeight));
      fresh = false;
      // saisie : jamais recréée
      const ph = room.me.mutedText ? 'Tu es en sourdine' : room.me.playing && g.realtime ? 'Écrire (parlé dans le jeu pour certains jeux)…' : 'Écrire un message…';
      if (inp.placeholder !== ph) inp.placeholder = ph;
      inp.disabled = !!room.me.mutedText;
      if (document.activeElement !== inp && inp.value !== (state.draft || '')) inp.value = state.draft || '';
      teamLbl.style.display = room.me.playing ? '' : 'none'; team.checked = !!state.team;
      const sq = room.me.memberId ? g.id : '';
      if (sq !== sigQuick) { sigQuick = sq; quick.replaceChildren(...(sq ? g.quickMessages.map((q, i) => h('button', { class: 'btn small ghost', type: 'button', onclick: () => request('chat', { quick: i }).catch(errToast) }, q)) : [])); }
      const sr = room.me.memberId && room.roomSettings.reactions ? '1' : '';
      if (sr !== sigReacts) { sigReacts = sr; reacts.replaceChildren(...(sr ? REACTIONS.map((e) => h('button', { class: 'btn small ghost', type: 'button', title: 'Réaction (affichée sur le stream)', onclick: () => send({ t: 'react', e }) }, e)) : [])); }
    },
  };
}

function crowdPanel(room) {
  const c = room.crowd; const box = h('div', { class: 'card crowd' }, h('div', { class: 'row spread' }, h('h3', { style: 'margin:0' }, '🎟️ La foule'), h('span', { class: 'tag' }, `${room.me.points} points`)));
  if (c.vote) {
    const total = c.vote.options.reduce((a, o) => a + o.count, 0) || 1;
    box.append(h('div', { class: 'small muted' }, `Vote d’événement — ${c.vote.endsIn} s · chat : !vote 1-3`));
    c.vote.options.forEach((o, i) => box.append(h('div', { class: 'vote-opt' }, h('button', { class: 'btn small ' + (c.vote.mine === i ? 'primary' : ''), disabled: room.me.playing, onclick: () => act('crowd.vote', { option: i }) }, `${i + 1}. ${o.label}`), h('b', {}, o.count), h('div', { class: 'bar' }, h('i', { style: `width:${(o.count / total) * 100}%;background:var(--accent)` })))));
    if (room.me.playing) box.append(h('div', { class: 'small dim' }, 'Les joueurs actifs ne votent pas.'));
  } else if (room.status === 'playing') box.append(h('div', { class: 'small muted' }, 'Prochain vote d’événement bientôt.'));
  if (c.betsOpen) {
    if (c.myBet) box.append(h('div', { class: 'notice' }, `Ton pari : ${c.myBet.amount} sur ${c.myBet.side === 'streamer' ? 'un streamer gagne' : 'un viewer gagne'}.`));
    else if (!room.me.playing) { const amt = h('input', { type: 'number', value: 20, min: 1, max: room.me.points, style: 'width:90px' }); box.append(h('div', { class: 'small muted' }, `Paris ouverts (cagnotte : ${c.betTotals.streamer} streamer · ${c.betTotals.viewers} viewers)`), h('div', { class: 'row' }, amt, h('button', { class: 'btn small', onclick: () => act('crowd.bet', { side: 'streamer', amount: Number(amt.value) }) }, 'Un streamer gagne'), h('button', { class: 'btn small', onclick: () => act('crowd.bet', { side: 'viewers', amount: Number(amt.value) }) }, 'Un viewer gagne'))); }
  }
  if (c.lastPayout) box.append(h('div', { class: 'small dim' }, c.lastPayout));
  if (room.status !== 'lobby' && room.me.memberId?.startsWith('v:') && !room.me.playing) box.append(h('button', { class: 'btn small ' + (room.me.wantsToPlay ? '' : 'primary'), onclick: () => act('lobby.play', { want: !room.me.wantsToPlay }) }, room.me.wantsToPlay ? '✅ Inscrit pour la prochaine partie' : '🙋 Je veux jouer la prochaine partie'));
  box.append(h('div', { class: 'small dim' }, 'Points virtuels, sans valeur réelle.'));
  return box;
}

function resultCard(room) {
  const g = gameById(room.gameId); const r = room.result; if (!r) return null;
  return h('div', { class: 'result-card', style: `--gc:${g.color}` }, h('div', { style: 'font-size:44px' }, r.winners.length ? '🏆' : '🏁'), r.quip ? h('div', { class: 'big' }, r.quip) : null, h('div', { class: r.quip ? 'muted' : 'big' }, r.label), r.winners.length ? h('p', {}, `Gagnant(s) : ${r.winners.join(', ')}`) : null,
    r.scores.length ? h('table', { class: 'tbl', style: 'max-width:520px;margin:10px auto 0' }, r.scores.slice(0, 10).map((s, i) => h('tr', {}, h('td', {}, i + 1), h('td', {}, h('span', { class: 'pill-comm', style: `background:${commColor(s.community, room.communities)}` }), s.name), h('td', { style: 'text-align:right' }, Math.round(s.score))))) : null,
    room.lastXp?.length ? h('div', { class: 'xp-list' }, h('b', { class: 'small' }, '✨ XP gagnée'), room.lastXp.slice(0, 12).map((x) => h('span', { class: 'tag' }, `${nameTag(x.icons, x.name)} +${x.gained}${x.level ? ` · ${x.level} !` : ''}`))) : null);
}

const VOICE_MODES = { prox: 'Proximité : tu entends les joueurs proches de toi, plus fort quand ils sont près.', team: 'Par équipe : tu entends ton équipe.', split: 'Les viewers se parlent entre eux, le streamer est à part.', general: 'Tout le monde se parle (par groupes de 9).', custom: 'Règles propres à ce jeu (fréquences, équipes, proximité…).' };
const CHANNELS = { general: 'Salle d’attente', jeu: 'Partie', proximite: 'Proximité', morts: 'Éliminés', spectateurs: 'Spectateurs', streamers: 'Streamers', viewers: 'Viewers', gardiens: 'Gardiens', station: 'Station', off: 'Coupé' };
function channelLabel(c) {
  if (!c) return '—'; const [base, table] = String(c).split('#');
  const name = CHANNELS[base] ?? (base.startsWith('equipe-') ? `Équipe ${Number(base.slice(7)) + 1 || base.slice(7)}` : base.startsWith('freq') ? `Fréquence ${base.slice(4)}` : base);
  return table ? `${name} · groupe ${table}` : name;
}
function meterBar(getLevel) {
  const fill = h('div', { class: 'vu-fill' }); const bar = h('div', { class: 'vu', title: 'Niveau de ton micro' }, fill);
  let wait = 0; const tick = () => { if (!bar.isConnected) { if (bar.dataset.seen || ++wait > 120) return; } else bar.dataset.seen = '1'; fill.style.width = `${Math.round(getLevel() * 100)}%`; requestAnimationFrame(tick); };
  requestAnimationFrame(tick); return bar;
}
async function micTest(box) {
  let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: false }); } catch (e) { return errToast(e.name === 'NotAllowedError' ? new Error('Micro refusé par le navigateur.') : new Error('Aucun micro détecté.')); }
  const m = levelMeter(stream); const note = h('div', { class: 'small muted' }, 'Parle : la barre doit bouger. (8 s)');
  const wrap = h('div', { class: 'grid' }, meterBar(() => m.level()), note); box.append(wrap);
  setTimeout(() => { m.stop(); stream.getTracks().forEach((t) => t.stop()); wrap.remove(); toast('Test du micro terminé.'); }, 8000);
}
function voicePanel(room, state, rerender) {
  if (!room.voice.enabled) return h('div', { class: 'card small muted' }, '🎙️ Vocal désactivé dans cette salle (le streamer peut l’activer). Messages rapides et chat écrit disponibles.');
  const v = state.voice;
  const box = h('div', { class: 'card grid' }, h('h3', { style: 'margin:0' }, '🎙️ Vocal'), h('div', { class: 'small muted' }, VOICE_MODES[room.voice.mode] ?? VOICE_MODES.general));
  if (!v?.stream) {
    box.append(h('div', { class: 'row' }, h('button', { class: 'btn', onclick: async () => { try { state.voice ??= new Voice(room.me.memberId, rerender); await state.voice.enable(); } catch (e) { errToast(e.name === 'NotAllowedError' ? new Error('Micro refusé par le navigateur.') : e); } } }, 'Activer mon micro'), h('button', { class: 'btn ghost', onclick: () => micTest(box) }, 'Tester mon micro')), h('div', { class: 'small dim' }, '🎧 Mets un casque pour éviter l’écho. Le vocal n’est jamais diffusé sur l’écran OBS.'));
  } else {
    const live = v.allowed.filter((p) => v.stateOf(p.id) === 'connected').length;
    box.append(
      h('div', { class: 'small' }, h('b', {}, channelLabel(v.channel)), ` · ${live}/${v.allowed.length} connecté(s)`),
      meterBar(() => (v.muted ? 0 : v.meter?.level() ?? 0)),
      h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: () => v.setMuted(!v.muted) }, v.muted ? '🔇 Réactiver mon micro' : '🎤 Couper mon micro'), h('button', { class: 'btn small ghost', onclick: () => v.disable() }, 'Quitter le vocal')));
    if (!v.allowed.length) box.append(h('div', { class: 'small dim' }, v.channel === 'proximite' ? 'Personne à portée : approche-toi des autres joueurs.' : 'Personne d’autre n’a activé son micro dans ce canal.'));
    for (const p of v.allowed) {
      const st = v.stateOf(p.id); const dot = st === 'connected' ? '🟢' : st === 'failed' ? '🔴' : '🟡';
      box.append(h('label', { class: 'field small' }, `${dot} ${p.name ?? p.id.slice(0, 10)}${p.gain < 1 ? ` · ${Math.round(p.gain * 100)} %` : ''}`, h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: v.volumes.get(p.id) ?? 1, 'aria-label': `Volume de ${p.name ?? 'ce joueur'}`, oninput: (e) => v.setVolume(p.id, Number(e.target.value)) })));
    }
  }
  return box;
}

function lobbyPanel(room) {
  const g = gameById(room.gameId); const me = room.me;
  const box = h('div', { class: 'card grid', style: `--gc:${g.color}` }, h('h2', { style: 'margin:0' }, `${g.icon} ${g.name}`), h('p', { class: 'muted' }, g.tagline));
  box.append(h('div', { class: 'row' }, room.roomSettings.bots ? h('span', { class: 'tag' }, `+ jusqu’à ${room.roomSettings.bots} bot(s) 🤖 (${room.roomSettings.botLevel})`) : null, h('span', { class: 'tag' }, `${room.counts.players} viewer(s) prêt(s) à jouer`), h('span', { class: 'tag' }, `${room.counts.members} connecté(s)`), h('span', { class: 'tag' }, `jusqu’à ${g.maxPlayers} joueurs`)));
  if (me.memberId?.startsWith('v:')) box.append(h('div', { class: 'row' }, h('button', { class: 'btn big ' + (me.wantsToPlay ? '' : 'primary'), onclick: () => act('lobby.play', { want: !me.wantsToPlay }) }, me.wantsToPlay ? '✅ Inscrit — se désinscrire' : '🙋 Je veux jouer'), h('button', { class: 'btn', onclick: () => showTutorial(g, { force: true }) }, '▶ Tutoriel')), h('p', { class: 'small muted' }, me.wantsToPlay ? 'Tu seras dans la prochaine partie si une place est libre. Sinon, tu participes depuis la foule.' : 'Pas envie de jouer ? Reste dans la foule : votes et paris pendant la partie.'));
  else if (me.isHost || me.isCohost) box.append(h('p', { class: 'small muted' }, 'Tu joues en tant que streamer. Lance la partie depuis la gestion.'));
  const cd = countdownEl(room); if (cd) box.append(cd);
  const ll = lobbyList(room); if (ll) box.append(h('div', { class: 'small muted' }, 'Prêts à jouer :'), ll);
  if (me.memberId?.startsWith('v:')) box.append(h('p', { class: 'small' }, h('a', { href: '/personnage', 'data-link': true }, `✨ Niveau ${me.level} : personnalise ton personnage`)));
  box.append(h('details', {}, h('summary', {}, 'Comment jouer ?'), h('p', {}, g.docs.principe), h('ul', {}, g.docs.regles.map((r) => h('li', { class: 'small' }, r))), h('p', { class: 'small' }, h('b', {}, 'Victoire : '), g.docs.victoire)));
  return box;
}

// ---------- Page de salle ----------
export async function roomPage(app, code, mode, q) {
  await whenReady();
  const state = { room: null, view: null, team: false, draft: '', voice: null, tutoShown: false };
  const offs = [];
  const head = h('div'); const main = h('div', { class: 'gview-host' }); const side = h('div', { class: 'side' });
  // la colonne latérale a des emplacements fixes : le chat (et l'aperçu public) ne sont jamais retirés du DOM
  const sideTop = h('div', { style: 'display:contents' }); const sideChat = h('div', { style: 'display:contents' }); const sideBottom = h('div', { style: 'display:contents' });
  side.append(sideTop, sideChat, sideBottom);
  const chat = createChat(state); sideChat.append(chat.el);
  const layout = h('div', { class: 'room-layout' }, h('div', { class: 'grid' }, main), side);
  let gv = null; let gvGame = '';
  const mountGame = () => { if (!state.room) return; if (gvGame !== state.room.gameId || !gv) { gv?.destroy(); main.innerHTML = ''; gv = createGameView(main, { send: gameAction, crowd: crowdAct, onTick: () => play('tick') }); gvGame = state.room.gameId; if (state.view) gv.update(state.view); } };

  const doJoin = async (payload) => {
    try { const r = await join(payload); return r; } catch (e) { app.innerHTML = ''; app.append(h('div', { class: 'card', style: 'max-width:520px;margin:40px auto' }, h('h2', {}, 'Impossible d’entrer'), h('p', { class: 'muted' }, e.message), h('a', { class: 'btn', href: '/', 'data-link': true }, 'Accueil'))); return null; }
  };
  let payload;
  if (mode === 'viewer') {
    if (session.account && !localStorage.getItem('sa.name')) localStorage.setItem('sa.name', session.account.username);
    const saved = localStorage.getItem('sa.name') || session.viewer?.name || '';
    const isStreamer = !!session.profile;
    if (!saved && !isStreamer) {
      await new Promise((resolve) => {
        const inp = h('input', { placeholder: 'Ton pseudo', maxlength: 20 });
        app.append(h('form', { class: 'card grid', style: 'max-width:440px;margin:40px auto;text-align:center', onsubmit: (e) => { e.preventDefault(); if (inp.value.trim().length < 2) return toast('Pseudo trop court.', true); localStorage.setItem('sa.name', inp.value.trim()); app.innerHTML = ''; resolve(); } }, h('h1', {}, '🎟️ Salle ' + code), h('p', { class: 'muted' }, 'Choisis ton pseudo pour entrer.'), inp, h('button', { class: 'btn primary big', type: 'submit' }, 'Entrer')));
        inp.focus();
      });
    }
    payload = { code, as: 'viewer', name: localStorage.getItem('sa.name') || session.viewer?.name || session.profile?.name, community: q.get('c') || undefined };
  } else if (mode === 'streamer') payload = { code, as: 'streamer' };
  else { const mk = q.get('mod') || localStorage.getItem('sa.mod.' + code) || undefined; if (q.get('mod')) localStorage.setItem('sa.mod.' + code, q.get('mod')); payload = { code, as: 'manage', modKey: session.profile && !q.get('mod') ? undefined : mk }; }
  // écoute dès maintenant : la salle et la première vue arrivent avant la réponse à « join »
  const early = [on('room', (m) => (state.room = m.room)), on('view', (m) => { clock.recvAt = performance.now(); state.view = m.view; })];
  const joined = await doJoin(payload);
  early.forEach((f) => f());
  if (!joined) return () => {};
  app.append(head, layout);

  let manageUI = null;
  // gestion : si le streamer joue la partie, son écran de jeu privé est intégré en haut (il peut jouer d'ici)
  const playHost = h('div', { class: 'play-host' });
  const syncPlay = () => {
    const r = state.room; const playing = mode === 'manage' && r && r.status === 'playing' && r.me.playing && !!session.profile;
    if (playing && !state.playGv) {
      const g = gameById(r.gameId);
      const body = h('div');
      playHost.replaceChildren(h('div', { class: 'card grid play-card', style: `--gc:${g.color}` }, h('div', { class: 'row spread' }, h('h3', { style: 'margin:0' }, `🎮 Tu joues — ${g.icon} ${g.name}`), h('span', { class: 'small muted' }, 'Écran privé : ne le capture pas dans OBS (utilise ton lien OBS).')), body));
      state.playGv = createGameView(body, { send: gameAction, crowd: crowdAct, onTick: () => play('tick') });
      if (state.view) state.playGv.update(state.view);
      sideTop.style.display = 'none';
    } else if (!playing && state.playGv) { state.playGv.destroy(); state.playGv = null; playHost.replaceChildren(); sideTop.style.display = 'contents'; }
  };
  if (mode === 'manage') { manageUI = manageView(main, state); main.prepend(playHost); }

  const renderRoom = () => {
    const room = state.room; if (!room) return;
    const g = gameById(room.gameId);
    setTitle(`${g.name} · ${room.code}`);
    head.innerHTML = ''; head.append(roomHead(room, mode));
    const bn = bannerEl(room); if (bn) head.append(bn);
    if (mode === 'viewer') syncBanner(room.ads); else removeBanner();
    if (room.paused) head.append(h('div', { class: 'notice warn', style: 'margin-bottom:12px' }, `⏸ ${room.pausedReason || 'Partie en pause.'}`));
    chat.update(room);
    if (mode === 'manage') { manageUI.render(room); if (!state.preview) sideTop.append(publicPreview(state)); syncPlay(); return; }
    keepFocus(sideTop, () => sideTop.replaceChildren(...[room.series ? seriesCard(room) : null, mode === 'viewer' && !room.me.playing ? crowdPanel(room) : null].filter(Boolean)));
    keepFocus(sideBottom, () => sideBottom.replaceChildren(voicePanel(room, state, renderRoom)));
    // zone principale
    main.querySelectorAll('.lobby-extra').forEach((x) => x.remove());
    if (room.status === 'lobby') { gv?.destroy(); gv = null; keepFocus(main, () => main.replaceChildren(mode === 'streamer' ? streamerLobby(room) : lobbyPanel(room))); }
    else {
      if (!gv) { main.innerHTML = ''; mountGame(); }
      if (room.status === 'ended') { const rc = resultCard(room); if (rc) { rc.classList.add('lobby-extra'); main.prepend(rc); } }
      if (mode === 'viewer' && room.status === 'playing' && room.me.playing && !state.tutoShown && prefs.tutorials && !tutorialSeen(g.id)) { state.tutoShown = true; showTutorial(g); }
      if (mode === 'streamer' && room.status !== 'lobby') { const bar = streamerBar(room); bar.classList.add('lobby-extra'); main.prepend(bar); }
    }
  };

  renderRoom(); if (state.view && mode === 'manage') state.preview?.update(state.view); else if (state.view && state.room?.status !== 'lobby') { mountGame(); }
  offs.push(on('room', (m) => {
    const prev = state.room; state.room = m.room;
    if (prev && prev.status !== m.room.status) {
      if (m.room.status === 'playing') { state.tutoShown = false; play('start'); }
      if (m.room.status === 'ended') { play('win'); if (mode === 'viewer') endOfGameAd(m.room.ads); }
    }
    if (m.room.banner && (!prev?.banner || prev.banner.text !== m.room.banner.text)) play(m.room.banner.kind === 'series' ? 'win' : 'support');
    renderRoom();
  }));
  const reactLayer = h('div', { class: 'react-layer' }); document.body.append(reactLayer);
  offs.push(on('react', (m) => { if (mode === 'manage') return; floatReactions(m.items, reactLayer); play('react'); }));
  offs.push(() => reactLayer.remove());
  offs.push(on('toast', (m) => { if (/^\+\d+ XP|🏅/.test(m.msg)) play('xp'); else if (/^⚡/.test(m.msg)) play('event'); }));
  offs.push(on('view', (m) => { clock.recvAt = performance.now(); state.view = m.view; if (mode === 'manage') { if (state.playGv) state.playGv.update(m.view); else state.preview?.update(m.view); return; } if (state.room?.status !== 'lobby' && m.view) { mountGame(); gv.update(m.view); } }));
  offs.push(on('kicked', (m) => { leave(); app.innerHTML = ''; app.append(h('div', { class: 'card', style: 'max-width:520px;margin:40px auto' }, h('h2', {}, 'Déconnecté de la salle'), h('p', { class: 'muted' }, m.reason), h('a', { class: 'btn', href: '/', 'data-link': true }, 'Accueil'))); }));
  offs.push(on('joinError', (e) => toast('Reconnexion à la salle impossible : ' + e.message, true)));
  offs.push(on('state', (s) => { document.querySelector('.conn-lost')?.remove(); if (s !== 'open') document.body.append(h('div', { class: 'notice warn conn-lost' }, '⚡ Connexion perdue, reconnexion…')); }));
  return () => { offs.forEach((f) => f()); state.voice?.destroy(); gv?.destroy(); state.preview?.destroy(); state.playGv?.destroy(); goAway(); removeBanner(); document.querySelector('.conn-lost')?.remove(); };
}

function streamerLobby(room) {
  const g = gameById(room.gameId); const can = (p) => room.me.perms.includes(p);
  const box = h('div', { class: 'card grid', style: `--gc:${g.color}` }, h('h2', { style: 'margin:0' }, `🎮 Ton écran de jeu — ${g.name}`), h('p', { class: 'muted' }, `Rôle du streamer : ${g.streamerRole}. Tes informations secrètes apparaîtront ici pendant la partie. Ne capture pas cette fenêtre dans OBS.`),
    h('div', { class: 'row' }, h('span', { class: 'tag' }, `${room.counts.players} viewer(s) inscrit(s)`), h('span', { class: 'tag' }, `${room.counts.members} connecté(s)`)));
  if (can('start')) box.append(h('div', { class: 'row' }, h('button', { class: 'btn primary big', onclick: () => act('room.start') }, '▶ Lancer la partie')));
  if (room.me.isCohost && !room.cohosts.find((c) => c.slug === room.me.community)?.playing) box.append(h('div', { class: 'notice' }, 'Tu ne joues pas cette partie (réglage de collaboration). Tu verras la vue privée du principal seulement si tu en as la permission.'));
  return box;
}
function streamerBar(room) {
  const can = (p) => room.me.perms.includes(p);
  const bar = h('div', { class: 'row card tight' }, h('span', { class: 'small muted', style: 'flex:1' }, 'Écran privé : ne pas capturer dans OBS.'));
  if (can('start')) {
    if (room.status === 'playing') bar.append(h('button', { class: 'btn small', onclick: () => act('room.pause', { paused: !room.paused }) }, room.paused ? '▶ Reprendre' : '⏸ Pause'), h('button', { class: 'btn small danger', onclick: () => { if (confirm('Arrêter la partie ?')) act('room.stop'); } }, '⏹ Arrêter'));
    else bar.append(h('button', { class: 'btn small primary', onclick: () => act('room.start') }, '🔁 Rejouer'), h('button', { class: 'btn small', onclick: () => act('room.lobby') }, 'Retour à la salle d’attente'));
  }
  return bar;
}

function publicPreview(state) {
  const box = h('div', { class: 'card' }, h('h3', {}, '📺 Aperçu de l’écran public'));
  const host = h('div', { style: 'transform-origin:top left;font-size:12px' });
  box.append(host);
  state.preview?.destroy();
  state.preview = createGameView(host, { send() {}, crowd() {}, compact: true });
  if (state.view) state.preview.update(state.view); else host.append(h('div', { class: 'small dim' }, 'Visible pendant les parties.'));
  return box;
}

// ---------- Interface de gestion (interface 1) ----------
function manageView(main, state) {
  let tab = 'partie'; let lastSig = '';
  const tabs = h('div', { class: 'tabs' }); const body = h('div');
  main.append(tabs, body);
  const TABS = [['partie', '🎲 Partie'], ['joueurs', '👥 Joueurs'], ['collab', '🤝 Collaboration'], ['ecrans', '🖥️ Écrans et liens'], ['stats', '📊 Statistiques']];
  const drawTabs = () => { tabs.innerHTML = ''; for (const [k, l] of TABS) tabs.append(h('button', { class: tab === k ? 'on' : '', onclick: () => { tab = k; lastSig = ''; drawTabs(); render(state.room); } }, l)); };
  drawTabs();
  function render(room) {
    if (!room) return;
    const sig = JSON.stringify([tab, { ...room, chat: undefined, crowd: tab === 'partie' ? room.crowd.vote?.options : undefined }]);
    if (sig === lastSig) return;
    if (body.contains(document.activeElement) && ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName) && document.activeElement.type !== 'checkbox') return; // ne pas écraser une saisie
    lastSig = sig; body.innerHTML = '';
    const can = (p) => room.me.perms.includes(p);
    if (!room.me.perms.length && !room.me.isHost) body.append(h('div', { class: 'notice warn' }, 'Tu n’as aucune permission de gestion dans cette salle : affichage seul.'));
    ({ partie: tabPartie, joueurs: tabJoueurs, collab: tabCollab, ecrans: tabEcrans, stats: tabStats })[tab](body, room, can);
  }
  return { render };
}

function tabPartie(body, room, can) {
  const g = gameById(room.gameId);
  const ctl = h('div', { class: 'card grid', style: `--gc:${g.color}` }, h('div', { class: 'row spread' }, h('h3', { style: 'margin:0' }, `${g.icon} ${g.name}`), h('a', { class: 'btn small ghost', href: `/jeux/${g.id}`, target: '_blank' }, '📖 Comment jouer ?')));
  const row = h('div', { class: 'row' });
  if (room.status === 'playing') row.append(h('button', { class: 'btn', disabled: !can('start'), onclick: () => act('room.pause', { paused: !room.paused }) }, room.paused ? '▶ Reprendre' : '⏸ Pause'), h('button', { class: 'btn danger', disabled: !can('start'), onclick: () => { if (confirm('Arrêter la partie en cours ?')) act('room.stop'); } }, '⏹ Arrêter'));
  else row.append(h('button', { class: 'btn primary big', disabled: !can('start'), onclick: () => act('room.start') }, room.status === 'ended' ? '🔁 Rejouer' : '▶ Lancer la partie'), room.status === 'ended' ? h('button', { class: 'btn', disabled: !can('start'), onclick: () => act('room.lobby') }, 'Retour à la salle d’attente') : null);
  ctl.append(row, h('div', { class: 'small muted' }, `${room.counts.players} viewer(s) inscrit(s) · ${room.counts.members} connecté(s) · ${g.minPlayers}–${g.maxPlayers} participants (streamers compris).`));
  if (room.result) ctl.append(h('div', { class: 'notice' }, `Dernier résultat : ${room.result.label}`));
  // compte à rebours (affiché aux viewers et sur les widgets OBS) et clip
  ctl.append(h('div', { class: 'row' }, h('span', { class: 'small muted' }, '⏳ Annoncer la prochaine partie dans :'), [2, 5, 10].map((n) => h('button', { class: 'btn small ghost', disabled: !can('start'), onclick: () => act('room.countdown', { minutes: n }) }, `${n} min`)), room.nextIn ? h('button', { class: 'btn small ghost', onclick: () => act('room.countdown', { minutes: 0 }) }, 'Annuler') : null, room.clipAvailable ? clipButton() : null));
  body.append(ctl);
  body.append(seriesManager(room, can));
  // événements
  if (g.events.length) body.append(h('div', { class: 'card grid' }, h('h3', { style: 'margin:0' }, '⚡ Événements'), h('div', { class: 'row' }, g.events.map((e) => h('button', { class: 'btn small', title: e.description, disabled: !can('events') || room.status !== 'playing', onclick: () => act('room.event', { id: e.id }) }, e.label))), h('div', { class: 'small dim' }, g.events.map((e) => `${e.label} : ${e.description}`).join(' · '))));
  // choix du jeu
  const sel = h('select', { disabled: !can('settings') || room.status === 'playing' }, GAMES.map((x) => h('option', { value: x.id, selected: x.id === room.gameId }, `${x.icon} ${x.name}`)));
  sel.onchange = () => act('room.game', { gameId: sel.value });
  // paramètres du jeu
  const inputs = {};
  const fields = g.settings.map((s) => {
    let el;
    if (s.type === 'boolean') el = h('input', { type: 'checkbox', checked: !!room.settings[s.key] });
    else if (s.type === 'select') el = h('select', {}, s.options.map((o) => h('option', { value: o.value, selected: room.settings[s.key] === o.value }, o.label)));
    else el = h('input', { type: 'number', value: room.settings[s.key], min: s.min, max: s.max, step: 'any' });
    inputs[s.key] = { el, s };
    return s.type === 'boolean' ? h('label', { class: 'check' }, el, s.label) : h('label', { class: 'field' }, s.label, el);
  });
  const rs = room.roomSettings;
  const r = { selectMode: h('select', {}, h('option', { value: 'first', selected: rs.selectMode === 'first' }, 'Premiers inscrits'), h('option', { value: 'random', selected: rs.selectMode === 'random' }, 'Tirage au sort')), crowdVotes: h('input', { type: 'checkbox', checked: rs.crowdVotes }), supporterPriority: h('input', { type: 'checkbox', checked: rs.supporterPriority }), supportEvents: h('input', { type: 'checkbox', checked: rs.supportEvents }), reactions: h('input', { type: 'checkbox', checked: rs.reactions }), autoNext: h('input', { type: 'checkbox', checked: rs.autoNext }), bots: h('input', { type: 'number', value: rs.bots ?? 0, min: 0, max: 20, style: 'width:90px' }), botLevel: h('select', {}, [['facile', 'Facile : lents, maladroits, font des fautes'], ['moyen', 'Moyen : réactions correctes'], ['difficile', 'Difficile : rapides, précis, répondent juste']].map(([v, l]) => h('option', { value: v, selected: (rs.botLevel || 'moyen') === v }, l))), crowdVoteEvery: h('input', { type: 'number', value: rs.crowdVoteEvery, min: 20, max: 600 }), bets: h('input', { type: 'checkbox', checked: rs.bets }), chatCommands: h('input', { type: 'checkbox', checked: rs.chatCommands }), allowGuests: h('input', { type: 'checkbox', checked: rs.allowGuests }), voice: h('input', { type: 'checkbox', checked: rs.voice, disabled: !room.voice || !session.features.voice }) };
  const save = h('button', { class: 'btn primary', disabled: !can('settings'), onclick: () => { const settings = {}; for (const [k, { el, s }] of Object.entries(inputs)) settings[k] = s.type === 'boolean' ? el.checked : s.type === 'number' ? Number(el.value) : el.value; act('room.settings', { settings, roomSettings: { selectMode: r.selectMode.value, crowdVotes: r.crowdVotes.checked, crowdVoteEvery: Number(r.crowdVoteEvery.value), bets: r.bets.checked, chatCommands: r.chatCommands.checked, allowGuests: r.allowGuests.checked, voice: r.voice.checked, supporterPriority: r.supporterPriority.checked, supportEvents: r.supportEvents.checked, reactions: r.reactions.checked, autoNext: r.autoNext.checked, bots: Number(r.bots.value), botLevel: r.botLevel.value } }).then(() => toast('Paramètres enregistrés.')); } }, 'Enregistrer les paramètres');
  body.append(h('div', { class: 'grid cols-2', style: 'margin-top:14px' },
    h('div', { class: 'card grid' }, h('h3', { style: 'margin:0' }, '🎲 Jeu et règles'), h('label', { class: 'field' }, 'Jeu de la salle', sel), ...fields, fields.length ? null : h('p', { class: 'muted small' }, 'Ce jeu n’a pas de paramètre.'), room.status === 'playing' ? h('p', { class: 'small dim' }, 'Les nouveaux paramètres s’appliquent à la prochaine partie.') : null),
    h('div', { class: 'card grid' }, h('h3', { style: 'margin:0' }, '🏠 Salle'), h('label', { class: 'field' }, 'Sélection des joueurs', r.selectMode), h('label', { class: 'check' }, r.crowdVotes, 'Votes d’événements de la foule'), h('label', { class: 'field' }, 'Intervalle entre deux votes (s)', r.crowdVoteEvery), h('label', { class: 'check' }, r.bets, 'Paris de la foule (points virtuels)'), h('label', { class: 'check' }, r.chatCommands, 'Commandes du chat Twitch/YouTube'), h('label', { class: 'check' }, r.allowGuests, 'Viewers invités (sans profil) autorisés'), h('label', { class: 'check' }, r.supporterPriority, '💜 Abonnés et VIP prioritaires pour jouer'), h('label', { class: 'check' }, r.supportEvents, '💜 Abonnements et bits déclenchent un événement en jeu'), h('label', { class: 'check' }, r.reactions, 'Réactions émojis sur le stream'), h('label', { class: 'check' }, r.autoNext, 'Soirée : jeu suivant automatique (20 s)'), h('label', { class: 'field' }, '🤖 Bots pour compléter la partie (0 à 20, seulement sur les places libres)', r.bots), h('label', { class: 'field' }, 'Niveau des bots', r.botLevel), h('p', { class: 'small dim' }, 'Les bots tournent sur le serveur : ils n’utilisent aucune connexion. Toujours signalés par 🤖, sans XP ni classement.'), h('label', { class: 'check' }, r.voice, session.features.voice ? '🎙️ Vocal des viewers (proximité, équipe ou général selon le jeu)' : 'Vocal (désactivé sur ce serveur)'), save)));
}

function seriesManager(room, can) {
  const box = h('div', { class: 'card grid', style: 'margin-top:14px' }, h('h3', { style: 'margin:0' }, '🎉 Mode soirée'));
  if (room.series && !room.series.done) {
    box.append(seriesCard(room), h('div', { class: 'row' }, h('button', { class: 'btn primary', disabled: !can('start') || room.status === 'playing', onclick: () => act('series.next') }, room.status === 'lobby' && room.series.idx === 0 ? '▶ Lancer le premier jeu' : '⏭ Jeu suivant'), h('button', { class: 'btn ghost', disabled: !can('start'), onclick: () => { if (confirm('Arrêter la soirée ? Le classement cumulé sera perdu.')) act('series.stop'); } }, 'Arrêter la soirée')));
    return box;
  }
  if (room.series?.done) box.append(seriesCard(room));
  const picked = [];
  const list = h('div', { class: 'small muted' }, 'Aucun jeu choisi.');
  const redraw = () => { list.textContent = picked.length ? picked.map((id, i) => `${i + 1}. ${gameById(id).name}`).join(' → ') : 'Aucun jeu choisi.'; };
  const grid = h('div', { class: 'pick-grid' }, GAMES.map((g) => h('button', { class: 'btn small ghost', onclick: (e) => { const i = picked.indexOf(g.id); if (i >= 0) picked.splice(i, 1); else if (picked.length < 10) picked.push(g.id); e.currentTarget.classList.toggle('primary', picked.includes(g.id)); redraw(); } }, `${g.icon} ${g.name}`)));
  box.append(h('p', { class: 'small muted' }, 'Enchaîne 2 à 10 jeux : 10 points pour le vainqueur de chaque jeu, puis selon le classement, 2 points de participation. Podium final annoncé sur le stream (et dans le chat Twitch si connecté).'), grid, list,
    h('button', { class: 'btn primary', disabled: !can('start'), onclick: () => act('series.start', { games: picked }) }, 'Préparer la soirée'));
  return box;
}

function memberActions(m, room, can) {
  const btn = (label, t, payload, style = 'ghost', perm = 'moderate') => h('button', { class: `btn small ${style}`, disabled: !can(perm), onclick: () => act(t, { id: m.id, ...payload }) }, label);
  if (m.kind === 'streamer') return h('span', { class: 'tag' }, 'streamer');
  return h('div', { class: 'row' }, btn(m.priority ? '★ Prioritaire' : '☆ Priorité', 'member.priority', { priority: !m.priority }, m.priority ? 'primary' : 'ghost', 'players'), m.wantsToPlay ? btn('Retirer de la file', 'member.bench', {}, 'ghost', 'players') : null, btn(m.mutedText ? '🔈 Réactiver' : '🔇 Muet', 'member.mute', { text: !m.mutedText }), session.features?.voice ? btn(m.mutedVoice ? '🎙 Micro ok' : '🎙✕ Couper micro', 'member.mute', { voice: !m.mutedVoice }, 'ghost', 'voice') : null, h('button', { class: 'btn small danger', disabled: !can('moderate'), onclick: () => { if (confirm(`Exclure ${m.name} pendant 5 minutes ?`)) act('member.kick', { id: m.id }); } }, 'Exclure'), h('button', { class: 'btn small danger', disabled: !can('moderate'), onclick: () => { if (confirm(`Bannir ${m.name} de cette salle ?`)) act('member.ban', { id: m.id }); } }, 'Bannir'));
}
function tabJoueurs(body, room, can) {
  const members = (room.members || []).filter((m) => m.online || m.playing);
  const queue = members.filter((m) => m.wantsToPlay && m.kind === 'viewer');
  const list = (arr) => arr.length ? h('div', {}, arr.map((m) => h('div', { class: 'member' }, h('span', { class: 'dot ' + (m.online ? 'on' : '') }), h('span', { class: 'pill-comm', style: `background:${commColor(m.community, room.communities)}`, title: m.community }), h('span', { class: 'name' }, nameTag(m.icons, m.name), m.playing ? ' 🎮' : '', m.kind === 'viewer' ? h('small', { class: 'dim' }, ` niv. ${m.level}`) : null), memberActions(m, room, can)))) : h('div', { class: 'empty' }, 'Personne.');
  body.append(h('div', { class: 'card' }, h('h3', {}, `🙋 File des joueurs (${queue.length})`), h('p', { class: 'small muted' }, 'Les prioritaires passent en premier, puis selon le mode de sélection (premiers inscrits ou tirage).'), list(queue)),
    h('div', { class: 'card', style: 'margin-top:14px' }, h('h3', {}, `👥 Connectés (${members.length})`), list(members)),
    room.participants ? h('div', { class: 'card', style: 'margin-top:14px' }, h('h3', {}, '🎮 Participants de la partie'), h('div', {}, room.participants.map((p) => h('div', { class: 'member' }, h('span', { class: 'pill-comm', style: `background:${commColor(p.community, room.communities)}` }), h('span', { class: 'name' }, p.name, p.isStreamer ? ' (streamer)' : ''), p.left ? h('span', { class: 'tag off' }, 'parti') : null)))) : null,
    room.bans?.length ? h('div', { class: 'card', style: 'margin-top:14px' }, h('h3', {}, '⛔ Bannis'), room.bans.filter((b) => !b.includes(':')).map((b) => h('div', { class: 'member' }, h('span', { class: 'name' }, b), h('button', { class: 'btn small', disabled: !can('moderate'), onclick: () => { act('member.unban', { id: b }); for (const x of room.bans) if (x.includes(':')) act('member.unban', { id: x }); } }, 'Lever')))) : null);
}

function permBoxes(selected, allowed) { const boxes = {}; const el = h('div', { class: 'grid', style: 'gap:6px' }, allowed.map((p) => { const cb = h('input', { type: 'checkbox', checked: selected.includes(p) }); boxes[p] = cb; return h('label', { class: 'check small' }, cb, PERM_LABELS[p]); })); return { el, get: () => allowed.filter((p) => boxes[p].checked) }; }
function tabCollab(body, room, can) {
  const isHost = room.me.isHost;
  const co = h('div', { class: 'card grid' }, h('h3', { style: 'margin:0' }, '🤝 Co-streamers'));
  if (!room.cohosts.length) co.append(h('p', { class: 'muted small' }, 'Aucun co-streamer pour l’instant.'));
  for (const c of room.cohosts) {
    const pb = permBoxes(c.perms || [], Object.keys(PERM_LABELS));
    co.append(h('div', { class: 'card tight grid' }, h('div', { class: 'row spread' }, h('b', {}, h('span', { class: 'pill-comm', style: `background:${commColor(c.slug, room.communities)}` }), c.name), h('label', { class: 'check small' }, h('input', { type: 'checkbox', checked: c.playing, disabled: !isHost && c.slug !== room.me.community, onchange: (e) => act('cohost.play', { profileId: c.id, playing: e.target.checked }) }), 'Joue la partie')),
      isHost ? pb.el : h('div', { class: 'small muted' }, `Permissions : ${(c.perms || []).map((p) => PERM_LABELS[p]).join(', ') || 'joueur uniquement'}`),
      h('div', { class: 'row' }, isHost ? h('button', { class: 'btn small', onclick: () => act('cohost.perms', { profileId: c.id, perms: pb.get() }).then(() => toast('Permissions mises à jour.')) }, 'Enregistrer les permissions') : null, (isHost || c.slug === room.me.community) ? h('button', { class: 'btn small danger', onclick: () => { if (confirm(isHost ? `Retirer ${c.name} de la collaboration ?` : 'Quitter la collaboration ?')) act('cohost.remove', { profileId: c.id }); } }, isHost ? 'Retirer' : 'Quitter') : null)));
  }
  body.append(co);
  const side = g => g;
  // invitations
  const inv = h('div', { class: 'grid cols-2', style: 'margin-top:14px' });
  if (isHost) {
    const pb = permBoxes(['events'], Object.keys(PERM_LABELS)); const target = h('input', { placeholder: 'Nom du streamer invité (facultatif)' }); const out = h('div'); if (lastInvite.cohost) out.append(h('p', { class: 'small' }, 'Lien à envoyer :'), copyField(lastInvite.cohost));
    inv.append(h('div', { class: 'card grid' }, h('h3', { style: 'margin:0' }, '✉️ Inviter un co-streamer'), h('p', { class: 'small muted' }, 'Sans aucune case cochée, il participe uniquement comme joueur. Tu gardes toujours le contrôle de la salle.'), target, pb.el, h('button', { class: 'btn primary', onclick: async () => { try { const r = await request('room.invite', { kind: 'cohost', perms: pb.get(), target: target.value }); lastInvite.cohost = `${location.origin}/invitation/${r.code}`; out.innerHTML = ''; out.append(h('p', { class: 'small' }, 'Lien à envoyer :'), copyField(lastInvite.cohost)); } catch (e) { errToast(e); } } }, 'Créer le lien d’invitation'), out));
  }
  if (can('moderate')) {
    const pb = permBoxes(['moderate', 'players'], MOD_PERMS.filter((p) => isHost || room.me.perms.includes(p))); const out = h('div'); if (lastInvite.mod) out.append(copyField(lastInvite.mod));
    inv.append(h('div', { class: 'card grid' }, h('h3', { style: 'margin:0' }, '🛡️ Inviter un modérateur'), h('p', { class: 'small muted' }, 'Un modérateur n’accède jamais à ton écran de jeu privé.'), pb.el, h('button', { class: 'btn', onclick: async () => { try { const r = await request('room.invite', { kind: 'mod', perms: pb.get() }); lastInvite.mod = `${location.origin}/invitation/${r.code}`; out.innerHTML = ''; out.append(copyField(lastInvite.mod)); } catch (e) { errToast(e); } } }, 'Créer le lien modérateur'), out));
  }
  body.append(inv);
  if (room.invites?.length) body.append(h('div', { class: 'card', style: 'margin-top:14px' }, h('h3', {}, 'Invitations'), h('table', { class: 'tbl' }, h('tr', {}, h('th', {}, 'Type'), h('th', {}, 'Pour'), h('th', {}, 'État'), h('th', {}, '')), room.invites.slice().reverse().map((i) => h('tr', {}, h('td', {}, i.kind === 'cohost' ? 'Co-streamer' : 'Modérateur'), h('td', {}, i.acceptedBy || i.target || '—'), h('td', {}, { pending: '⏳ en attente', accepted: '✅ acceptée', refused: '❌ refusée', revoked: '🚫 retirée' }[i.status]), h('td', {}, i.status === 'pending' ? h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: () => navigator.clipboard?.writeText(`${location.origin}/invitation/${i.code}`).then(() => toast('Lien copié.'), () => toast(`${location.origin}/invitation/${i.code}`)) }, 'Copier le lien'), h('button', { class: 'btn small ghost', onclick: () => act('room.revokeInvite', { code: i.code }) }, 'Retirer')) : null))))));
  if (room.mods?.length) body.append(h('div', { class: 'card', style: 'margin-top:14px' }, h('h3', {}, '🛡️ Modérateurs'), room.mods.map((m) => h('div', { class: 'member' }, h('span', { class: 'name' }, m.name), h('span', { class: 'small muted' }, m.perms.map((p) => PERM_LABELS[p]).join(', ')), isHost ? h('button', { class: 'btn small danger', onclick: () => act('mod.remove', { modId: m.id }) }, 'Retirer') : null))));
  body.append(h('div', { class: 'card grid', style: 'margin-top:14px' }, h('h3', { style: 'margin:0' }, '🔗 Liens viewer par communauté'), h('p', { class: 'small muted' }, 'Chaque streamer partage son lien : ses viewers sont rattachés à sa communauté dans les classements et les équipes (Guerre des Chats).'), room.communities.map((c) => h('div', { class: 'grid', style: 'gap:4px' }, h('span', { class: 'small' }, h('span', { class: 'pill-comm', style: `background:${commColor(c, room.communities)}` }), c), copyField(`${location.origin}/salle/${room.code}?c=${c}`)))));
  void side;
}

function tabEcrans(body, room) {
  const p = session.profile; const mine = p && room.communities.includes(p.slug);
  body.append(h('div', { class: 'grid cols-2' },
    h('div', { class: 'card grid' }, h('h3', { style: 'margin:0' }, '1. Gestion (cet écran)'), h('p', { class: 'small muted' }, 'Privé : streamer, co-streamers, modérateurs.'), copyField(`${location.origin}/salle/${room.code}/gestion`)),
    h('div', { class: 'card grid' }, h('h3', { style: 'margin:0' }, '2. Mon écran de jeu'), h('p', { class: 'small muted' }, 'Privé : là où le streamer joue, avec ses informations secrètes. Ne pas capturer.'), h('a', { class: 'btn primary', href: `/salle/${room.code}/streamer`, target: '_blank' }, 'Ouvrir dans un nouvel onglet')),
    h('div', { class: 'card grid' }, h('h3', { style: 'margin:0' }, '3. Écran public pour OBS'), mine ? [h('p', { class: 'small muted' }, 'Source navigateur 1920 × 1080. Lien stable : il suit automatiquement ta salle en cours.'), copyField(`${location.origin}/obs/${p.slug}?k=${p.obsKey}`), h('a', { class: 'btn small ghost', href: `/obs/${p.slug}?k=${p.obsKey}`, target: '_blank' }, 'Prévisualiser')] : h('p', { class: 'small muted' }, 'Chaque streamer trouve son lien OBS dans son tableau de bord.')),
    h('div', { class: 'card grid' }, h('h3', { style: 'margin:0' }, '🎟️ Lien des viewers'), h('p', { class: 'small muted' }, `Code à annoncer : ${room.code}`), copyField(`${location.origin}/salle/${room.code}`)),
    mine ? h('div', { class: 'card grid' }, h('h3', { style: 'margin:0' }, '🧩 Widgets OBS séparés'), h('p', { class: 'small muted' }, 'Sources navigateur à placer où tu veux (fond transparent). Mêmes liens stables que l’écran public.'),
      h('b', { class: 'small' }, 'Classement en direct (partie ou soirée) — 500 × 700'), copyField(`${location.origin}/obs/${p.slug}/classement?k=${p.obsKey}`),
      h('b', { class: 'small' }, 'Rejoindre : QR code, code et compte à rebours — 500 × 600'), copyField(`${location.origin}/obs/${p.slug}/rejoindre?k=${p.obsKey}`),
      h('p', { class: 'small dim' }, 'Ajoute &son=1 à la fin d’un lien pour que l’écran joue les sons (OBS : coche « Contrôler l’audio via OBS »).')) : null));
}

function tabStats(body, room) {
  body.append(h('div', { class: 'grid cols-2' },
    h('div', { class: 'card' }, h('h3', {}, 'Parties de cette salle'), room.history.length ? h('table', { class: 'tbl' }, room.history.slice().reverse().map((x) => h('tr', {}, h('td', {}, gameById(x.game)?.icon + ' ' + gameById(x.game)?.name), h('td', { class: 'small' }, x.label)))) : h('p', { class: 'muted' }, 'Aucune pour l’instant.')),
    h('div', { class: 'card grid' }, h('h3', { style: 'margin:0' }, 'Capacité de la plateforme'), room.capacity ? [h('div', { class: 'bar' }, h('i', { style: `width:${(room.capacity.connected / room.capacity.limit) * 100}%;background:var(--accent)` })), h('p', { class: 'small' }, `${room.capacity.connected}/${room.capacity.limit} connexions · ${room.capacity.waiting} en attente`)] : null, h('p', { class: 'small muted' }, `${room.counts.members} connecté(s) dans cette salle.`), h('a', { class: 'btn small', href: `/classements`, 'data-link': true }, 'Classements généraux et par communauté'))));
}

// ---------- Écran public OBS (interface 3) et widgets séparés ----------
export async function obsPage(app, slug, key, widget = '', sound = false) {
  document.body.classList.add('obs');
  if (widget) { document.body.classList.add('obs-widget'); document.documentElement.classList.add('obs-widget'); }
  await whenReady();
  const wrap = h('div', { class: 'obs-wrap' + (widget ? ' widget ' + widget : '') }); app.append(wrap);
  const reactLayer = h('div', { class: 'react-layer' });
  const headBox = h('div'); const bannerBox = h('div'); const result = h('div'); const gvHost = h('div'); const crowdBox = h('div'); const seriesBox = h('div');
  if (!widget) wrap.append(headBox, bannerBox, result, gvHost, crowdBox, seriesBox, reactLayer);
  let gv = null; let gameId = ''; let room = null; let lastView = null; let streamerName = '';
  const joinUrl = (code) => `${location.origin}/salle/${code}`;
  const idle = (name) => {
    streamerName = name; room = null;
    if (widget) return drawWidget();
    gv?.destroy(); gv = null; gameId = ''; headBox.innerHTML = ''; bannerBox.innerHTML = ''; result.innerHTML = ''; crowdBox.innerHTML = ''; seriesBox.innerHTML = ''; gvHost.innerHTML = '';
    gvHost.append(h('div', { class: 'obs-idle' }, h('div', {}, h('img', { src: '/favicon.svg', alt: '', width: 96, height: 96, style: 'margin:0 auto 12px' }), h('h1', {}, `${name} prépare une partie…`), h('p', { class: 'muted' }, 'Brouhaha'))));
  };
  // ----- widgets -----
  let lastScores = null; let qrFor = '';
  async function qrSvg(text) {
    await loadScript('/vendor/qrcode.js');
    const q = window.qrcode(0, 'M'); q.addData(text); q.make();
    return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
  }
  async function drawWidget() {
    wrap.innerHTML = '';
    if (widget === 'rejoindre') {
      if (!room) { wrap.append(h('div', { class: 'wcard' }, h('img', { src: '/favicon.svg', width: 64, height: 64 }), h('h2', {}, `${streamerName || 'Le streamer'} prépare une partie`), h('p', { class: 'muted' }, 'Brouhaha'))); return; }
      const url = joinUrl(room.code); const qr = h('div', { class: 'qr' });
      if (qrFor !== url) qrFor = url;
      qrSvg(url).then((svg) => { qr.innerHTML = svg; }).catch(() => qr.append(h('p', { class: 'small' }, url)));
      const g = gameById(room.gameId);
      const cd = room.nextIn ? `${Math.floor(room.nextIn / 60)}:${String(room.nextIn % 60).padStart(2, '0')}` : '';
      wrap.append(h('div', { class: 'wcard', style: `--gc:${g.color}` }, h('div', { class: 'wtitle' }, `${g.icon} ${g.name}`), qr, h('div', { class: 'wcode' }, room.code), h('div', { class: 'small' }, url.replace(/^https?:\/\//, '')),
        cd ? h('div', { class: 'wcount' }, `Prochaine partie dans ${cd}`) : room.status === 'playing' ? h('div', { class: 'wcount live' }, '● Partie en cours : inscris-toi pour la suivante') : h('div', { class: 'wcount' }, `${room.counts.players} joueur(s) prêt(s)`)));
      return;
    }
    if (widget === 'classement') {
      const box = h('div', { class: 'wcard rank' });
      if (room?.series) { box.append(h('div', { class: 'wtitle' }, `🎉 Soirée · jeu ${Math.min(room.series.idx + 1, room.series.games.length)}/${room.series.games.length}`)); room.series.standings.slice(0, 10).forEach((v, i) => box.append(h('div', { class: 'wrow' }, h('span', {}, ['🥇', '🥈', '🥉'][i] || i + 1), h('span', { class: 'n' }, nameTag(v.icons, v.name)), h('b', {}, v.points)))); }
      else if (room?.result) { box.append(h('div', { class: 'wtitle' }, '🏆 ' + room.result.label)); room.result.scores.slice(0, 10).forEach((v, i) => box.append(h('div', { class: 'wrow' }, h('span', {}, i + 1), h('span', { class: 'n' }, v.name), h('b', {}, Math.round(v.score))))); }
      else if (lastScores) { box.append(h('div', { class: 'wtitle' }, lastScores.title)); lastScores.rows.slice(0, 10).forEach((r, i) => box.append(h('div', { class: 'wrow' }, h('span', {}, i + 1), h('span', { class: 'n' }, r.name), h('b', {}, r.value)))); }
      else box.append(h('div', { class: 'wtitle' }, room ? `${gameById(room.gameId).icon} ${gameById(room.gameId).name}` : 'Classement'), h('p', { class: 'muted small' }, 'Le classement s’affiche pendant la partie.'));
      wrap.append(box);
    }
  }
  const offs = [
    on('obs.idle', (m) => idle(m.streamer)),
    on('react', (m) => { if (!widget) { floatReactions(m.items, reactLayer); if (sound) play('react', true); } }),
    on('room', (m) => {
      const prev = room; room = m.room; const g = gameById(room.gameId);
      setTitle(`OBS · ${g.name}`);
      if (sound && prev && prev.status !== room.status) play(room.status === 'playing' ? 'start' : room.status === 'ended' ? 'win' : 'tick', true);
      if (sound && room.banner && prev?.banner?.text !== room.banner.text) play('support', true);
      if (widget) return drawWidget();
      headBox.innerHTML = '';
      headBox.append(h('div', { class: 'obs-head', style: `--gc:${g.color}` }, h('span', { class: 'gi' }, g.icon), h('span', { class: 't' }, g.name), h('span', { class: 'obs-join' }, `Rejoins sur ${location.host} · code `, h('b', {}, room.code)), room.cohosts.length ? h('span', { class: 'tag' }, `🤝 ${[room.host.name, ...room.cohosts.map((c) => c.name)].join(' × ')}`) : null));
      bannerBox.innerHTML = ''; const bn = bannerEl(room); if (bn) bannerBox.append(bn);
      result.innerHTML = ''; if (room.status === 'ended') { const rc = resultCard(room); if (rc) result.append(rc); }
      seriesBox.innerHTML = ''; if (room.series && room.status !== 'playing') seriesBox.append(seriesCard(room));
      crowdBox.innerHTML = '';
      if (room.crowd.vote) { const total = room.crowd.vote.options.reduce((a, o) => a + o.count, 0) || 1; crowdBox.append(h('div', { class: 'card' }, h('h3', {}, `🗳️ Vote du chat — ${room.crowd.vote.endsIn} s (tape !vote 1, 2 ou 3)`), room.crowd.vote.options.map((o, i) => h('div', { class: 'vote-opt' }, h('b', {}, `${i + 1}. ${o.label}`), h('b', {}, o.count), h('div', { class: 'bar' }, h('i', { style: `width:${(o.count / total) * 100}%;background:${g.color}` })))))); }
      if (room.crowd.betsOpen) crowdBox.append(h('div', { class: 'card small' }, `💰 Paris ouverts : !parie streamer 20 ou !parie viewers 20 — cagnotte ${room.crowd.betTotals.streamer} / ${room.crowd.betTotals.viewers}`));
      if (room.status !== 'lobby' && !gv && lastView) { gvHost.innerHTML = ''; gv = createGameView(gvHost, { send() {}, crowd() {}, obs: true, onTick: () => sound && play('tick', true) }); gameId = room.gameId; gv.update(lastView); }
      if (room.status === 'lobby') {
        lastView = null; gv?.destroy(); gv = null; gameId = ''; gvHost.innerHTML = '';
        const cd = room.nextIn ? `${Math.floor(room.nextIn / 60)}:${String(room.nextIn % 60).padStart(2, '0')}` : '';
        gvHost.append(h('div', { class: 'obs-idle' }, h('div', {}, h('div', { style: 'font-size:64px' }, g.icon), h('h1', {}, g.name), h('p', { class: 'muted', style: 'font-size:20px' }, g.tagline), h('p', { style: 'font-size:22px' }, `👉 ${location.host}/salle/${room.code}`), cd ? h('p', { style: 'font-size:26px' }, `⏳ Début dans ${cd}`) : null, h('p', { class: 'muted' }, `${room.counts.players} joueur(s) inscrit(s)`), lobbyList(room))));
      }
    }),
    on('view', (m) => {
      clock.recvAt = performance.now(); if (m.view) lastView = m.view;
      if (widget) { const sc = m.view?.widgets?.find((w) => w.t === 'scores'); if (sc && widget === 'classement') { const sig = JSON.stringify(sc); if (sig !== JSON.stringify(lastScores)) { lastScores = sc; drawWidget(); } } return; }
      if (!room || room.status === 'lobby' || !m.view) return;
      if (!gv || gameId !== room.gameId) { gv?.destroy(); gvHost.innerHTML = ''; gv = createGameView(gvHost, { send() {}, crowd() {}, obs: true, onTick: () => sound && play('tick', true) }); gameId = room.gameId; }
      gv.update(m.view); lastView = m.view;
    }),
  ];
  try { await join({ as: 'public', slug, obsKey: key }); } catch (e) { offs.forEach((f) => f()); wrap.innerHTML = ''; wrap.append(h('div', { class: 'obs-idle' }, h('div', {}, h('h1', {}, 'Lien OBS invalide'), h('p', { class: 'muted' }, e.message)))); return () => {}; }
  if (widget && !room) drawWidget();
  return () => { offs.forEach((f) => f()); gv?.destroy(); leave(); document.body.classList.remove('obs', 'obs-widget'); document.documentElement.classList.remove('obs-widget'); };
}
