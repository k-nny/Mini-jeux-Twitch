// Page « Mon personnage » : niveau, XP, succès, personnalisation, liaison du compte Twitch.
import { h, toast, errToast, setTitle } from './ui.js';
import { request, session, whenReady } from './net.js';

function preview(look, name, icons) {
  const cv = h('canvas', { width: 220, height: 160, class: 'perso-preview' });
  const c = cv.getContext('2d'); const x = 110, y = 95, r = 34;
  c.fillStyle = '#0f1220'; c.fillRect(0, 0, 220, 160);
  c.fillStyle = look.color; c.beginPath();
  if (look.shape === 'square') c.rect(x - r, y - r, r * 2, r * 2);
  else if (look.shape === 'diamond') { c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath(); }
  else if (look.shape === 'tri') { c.moveTo(x, y - r); c.lineTo(x + r, y + r * 0.8); c.lineTo(x - r, y + r * 0.8); c.closePath(); }
  else if (look.shape === 'star') { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5; const rr = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); }
  else c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
  if (look.ring) { c.strokeStyle = look.ring; c.lineWidth = 4; c.stroke(); }
  c.font = '600 15px system-ui'; c.textAlign = 'center'; c.fillStyle = '#fff';
  c.fillText(`${icons || ''}${look.acc ? look.acc + ' ' : ''}${name || 'Toi'}`, x, y - r - 12);
  return cv;
}

export async function personnagePage(app) {
  setTitle('Mon personnage');
  await whenReady();
  const q = new URLSearchParams(location.search);
  if (q.get('twitch') === 'ok') toast('✅ Compte Twitch lié !'); else if (q.get('twitch') === 'erreur') toast('La liaison Twitch a échoué. Réessaie.', true); else if (q.get('twitch') === 'expire') toast('Lien Twitch expiré, recommence.', true);
  let pr;
  try { pr = await request('viewer.progress'); } catch (e) { app.append(h('div', { class: 'notice bad' }, e.message)); return; }
  const look = { ...pr.look };
  const box = h('div'); app.append(h('h1', {}, '✨ Mon personnage'), box);
  const draw = () => {
    box.innerHTML = '';
    const icons = (pr.creator ? '🛠️' : '');
    const pct = Math.round(pr.progress * 100);
    const card = h('div', { class: 'card grid' },
      h('div', { class: 'row', style: 'gap:18px;align-items:center' }, preview(look, pr.name, icons),
        h('div', { class: 'grid', style: 'flex:1;min-width:220px' },
          h('h2', { style: 'margin:0' }, `${icons}${pr.name || 'Viewer'} · niveau ${pr.level}`),
          h('div', { class: 'small muted' }, `${pr.catalog.title.find((t) => t.id === look.title)?.label ?? 'Recrue'} · ${pr.games} partie(s) · ${pr.wins} victoire(s) · meilleure série ${pr.stats.bestStreak}`),
          h('div', { class: 'bar xpbar' }, h('i', { style: `width:${pct}%` })),
          h('div', { class: 'small' }, pr.level >= pr.maxLevel ? `${pr.xp} XP · niveau maximum !` : `${pr.xp} / ${pr.to} XP pour le niveau ${pr.level + 1}`),
          h('div', { class: 'small dim' }, 'XP : 10 par partie jouée, +25 en cas de victoire, + ton score (200 max), 5 par partie suivie depuis la foule. Bonus pour les abonnements et les bits sur la chaîne du streamer (compte Twitch lié).'))));
    const pick = (kind, label) => h('div', { class: 'grid', style: 'gap:6px' }, h('b', { class: 'small' }, label), h('div', { class: 'pick-grid' }, pr.catalog[kind].map((it) => {
      const on = look[kind] === it.id;
      const lockTxt = it.badge ? `succès « ${pr.achievements.find((a) => a.id === it.badge)?.label ?? it.badge} »` : `niveau ${it.lvl}`;
      const content = kind === 'color' ? [h('i', { class: 'swatch', style: `background:${it.id}` }), it.label] : kind === 'ring' && it.id ? [h('i', { class: 'swatch ring', style: `border-color:${it.id}` }), it.label] : kind === 'acc' ? [it.id || '∅', ' ', it.label] : it.label;
      return h('button', { class: `btn small ${on ? 'primary' : 'ghost'}`, disabled: !it.unlocked, title: it.unlocked ? '' : `Débloqué au ${lockTxt}`, onclick: () => { look[kind] = it.id; draw(); } }, content, it.unlocked ? null : h('small', { class: 'dim' }, ` 🔒 ${lockTxt}`));
    })));
    const custom = h('div', { class: 'card grid' }, h('h3', { style: 'margin:0' }, '🎨 Apparence'), h('p', { class: 'small muted' }, 'Ton apparence s’affiche dans les jeux où elle ne trahit aucun rôle caché (Arène, Sumo, Ascension, Billes, Jeu de l’Oie ; accessoire seul dans Tempête et Contagion), et à côté de ton pseudo dans les salles.'),
      pick('color', 'Couleur'), pick('shape', 'Forme'), pick('acc', 'Accessoire'), pick('ring', 'Aura'), pick('title', 'Titre'),
      h('button', { class: 'btn primary', onclick: async () => { try { pr = await request('viewer.look', { look }); Object.assign(look, pr.look); toast('Personnage enregistré.'); draw(); } catch (e) { errToast(e); } } }, 'Enregistrer mon personnage'));
    const ach = h('div', { class: 'card grid' }, h('h3', { style: 'margin:0' }, `🏅 Succès (${pr.achievements.filter((a) => a.got).length}/${pr.achievements.length})`), h('div', { class: 'ach-grid' }, pr.achievements.map((a) => h('div', { class: 'ach' + (a.got ? ' got' : '') }, h('span', { class: 'ic' }, a.icon), h('b', {}, a.label), h('span', { class: 'small muted' }, a.desc)))));
    const tw = h('div', { class: 'card grid' }, h('h3', { style: 'margin:0' }, '🟣 Compte Twitch'));
    if (!pr.twitchConnect) tw.append(h('p', { class: 'small muted' }, 'La liaison Twitch n’est pas activée sur ce serveur.'));
    else if (pr.twitch) tw.append(h('p', {}, `Lié à ${pr.twitch}${pr.creator ? ' · 🛠️ Créateur de Brouhaha' : ''}. Ton badge d’abonné ou de VIP s’affiche dans les salles des streamers que tu soutiens, et tes abonnements ou bits te rapportent de l’XP.`), h('button', { class: 'btn small ghost', onclick: async () => { try { pr = await request('twitch.unlink', { mode: 'viewer' }); toast('Compte Twitch délié.'); draw(); } catch (e) { errToast(e); } } }, 'Délier'));
    else tw.append(h('p', { class: 'small muted' }, 'Lie ton compte Twitch pour afficher tes badges (abonné 💜, VIP 💎, modérateur ⚔️), gagner de l’XP avec tes abonnements et bits, et récupérer l’XP gagnée en jouant depuis le chat. Aucune permission n’est demandée : Twitch confirme juste ton pseudo.'), h('button', { class: 'btn primary', onclick: async () => { try { const r = await request('twitch.begin', { mode: 'viewer', back: location.origin + '/personnage' }); location.href = r.url; } catch (e) { errToast(e); } } }, 'Lier mon compte Twitch'));
    box.append(card, h('div', { class: 'grid cols-2', style: 'margin-top:14px' }, custom, h('div', { class: 'grid' }, tw, ach)));
  };
  draw();
}
