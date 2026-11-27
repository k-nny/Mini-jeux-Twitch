// Page « Mon personnage » : niveau, XP, succès, personnalisation, liaison du compte Twitch.
import { h, toast, errToast, setTitle, fxFill, fxCss } from './ui.js';
import { request, session, whenReady, useToken } from './net.js';

let previewRaf = 0;
function preview(look, name, icons) {
  const cv = h('canvas', { width: 220, height: 160, class: 'perso-preview' });
  cancelAnimationFrame(previewRaf);
  const frame = () => { drawPreview(cv, look, name, icons); if (cv.isConnected && (look.color.startsWith('fx:') || look.ring.startsWith('fx:'))) previewRaf = requestAnimationFrame(frame); };
  previewRaf = requestAnimationFrame(frame);
  return cv;
}
function drawPreview(cv, look, name, icons) {
  const c = cv.getContext('2d'); const x = 110, y = 95, r = 34;
  c.fillStyle = '#0f1220'; c.fillRect(0, 0, 220, 160);
  c.fillStyle = fxFill(c, look.color, x, y, r); c.beginPath();
  if (look.shape === 'square') c.rect(x - r, y - r, r * 2, r * 2);
  else if (look.shape === 'diamond') { c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath(); }
  else if (look.shape === 'tri') { c.moveTo(x, y - r); c.lineTo(x + r, y + r * 0.8); c.lineTo(x - r, y + r * 0.8); c.closePath(); }
  else if (look.shape === 'hex') { for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + (i * Math.PI) / 3; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.closePath(); }
  else if (look.shape === 'star') { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5; const rr = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); }
  else c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
  if (look.ring) { c.strokeStyle = fxFill(c, look.ring); c.lineWidth = 4; if (look.ring.startsWith('fx:')) { c.shadowColor = c.strokeStyle; c.shadowBlur = 14; } c.stroke(); c.shadowBlur = 0; }
  c.font = '600 15px system-ui'; c.textAlign = 'center'; c.fillStyle = '#fff';
  c.fillText(`${icons || ''}${look.acc ? look.acc + ' ' : ''}${name || 'Toi'}`, x, y - r - 12);
}

/** Compte : garde la progression (XP, succès, apparence) sur tous les appareils. */
export function accountCard(pr) {
  const a = session.account; const f = session.features || {};
  const box = h('div', { class: 'card grid account-card', style: 'margin-bottom:14px' });
  const twitchBtn = (label) => h('button', { class: 'btn primary twitch-btn', onclick: async () => {
    if (!f.twitchConnect) return toast('La connexion avec Twitch n’est pas encore activée sur ce serveur. En attendant, utilise un pseudo et un mot de passe.', true);
    try { const r = await request('twitch.begin', { mode: 'login', back: location.origin + location.pathname }); location.href = r.url; } catch (e) { errToast(e); }
  } }, label);
  if (a) {
    const cur = h('input', { type: 'password', placeholder: 'Mot de passe actuel', autocomplete: 'current-password' }); const nx = h('input', { type: 'password', placeholder: 'Nouveau mot de passe (8 caractères min.)', autocomplete: 'new-password' });
    box.append(h('div', { class: 'row spread' }, h('h3', { style: 'margin:0' }, `🔐 Compte : ${a.username}`), h('span', { class: 'tag ok' }, 'progression sauvegardée')),
      h('p', { class: 'small muted' }, `${a.twitch ? `Connexion avec Twitch (${a.twitch})` : 'Connexion avec pseudo et mot de passe'}${a.twitch && a.hasPassword ? ' ou avec ton mot de passe' : ''}. Ta progression te suit sur tous tes appareils.`),
      h('div', { class: 'row' }, h('button', { class: 'btn small ghost', onclick: async () => { try { const r = await request('account.logout'); localStorage.removeItem('sa.name'); useToken(r.token); } catch (e) { errToast(e); } } }, 'Se déconnecter'), !a.twitch ? twitchBtn('Lier mon compte Twitch') : null),
      (() => { const nu = h('input', { value: a.username, maxlength: 20, autocomplete: 'username' }); return h('details', {}, h('summary', { class: 'small' }, 'Changer de pseudo'), h('form', { class: 'row', onsubmit: async (e) => { e.preventDefault(); try { session.account = await request('account.rename', { username: nu.value.trim() }); localStorage.setItem('sa.name', session.account.username); toast(`Pseudo changé : ${session.account.username}`); location.reload(); } catch (err) { errToast(err); } } }, h('div', { style: 'flex:1;min-width:180px' }, nu), h('button', { class: 'btn small', type: 'submit' }, 'Enregistrer'))); })(),
      h('details', {}, h('summary', { class: 'small' }, a.hasPassword ? 'Changer de mot de passe' : 'Ajouter un mot de passe (pour te connecter aussi sans Twitch)'),
        h('form', { class: 'grid', onsubmit: async (e) => { e.preventDefault(); try { session.account = await request('account.password', { current: cur.value, next: nx.value }); toast('Mot de passe enregistré.'); cur.value = nx.value = ''; } catch (err) { errToast(err); } } }, a.hasPassword ? cur : null, nx, h('button', { class: 'btn small', type: 'submit' }, 'Enregistrer'))),
      h('details', {}, h('summary', { class: 'small dim' }, 'Supprimer mon compte'), h('p', { class: 'small muted' }, 'Supprime ton compte, ton XP, tes succès et ton apparence. Irréversible.'),
        h('button', { class: 'btn small danger', onclick: async () => { const conf = a.hasPassword ? prompt('Tape ton mot de passe pour confirmer la suppression :') : prompt(`Tape « ${a.username} » pour confirmer la suppression :`); if (!conf) return; try { const r = await request('account.delete', a.hasPassword ? { password: conf } : { confirm: conf }); localStorage.removeItem('sa.name'); toast('Compte supprimé.'); useToken(r.token); } catch (e) { errToast(e); } } }, 'Supprimer définitivement')));
    return box;
  }
  const u = h('input', { placeholder: 'Pseudo', autocomplete: 'username', maxlength: 20 }); const pw = h('input', { type: 'password', placeholder: 'Mot de passe (8 caractères min.)', autocomplete: 'current-password' });
  const go = async (kind) => { try { const r = await request(kind === 'login' ? 'account.login' : 'account.register', { username: u.value.trim(), password: pw.value }); localStorage.setItem('sa.name', r.account.username); toast(kind === 'login' ? `Bon retour ${r.account.username} !` : 'Compte créé : ta progression est sauvegardée.'); useToken(r.token); } catch (e) { errToast(e); } };
  box.append(h('h3', { style: 'margin:0' }, '🔐 Sauvegarde ta progression'),
    h('p', { class: 'small muted' }, `Sans compte, ta progression (niveau ${pr.level}, ${pr.games} partie(s)) reste dans ce navigateur seulement. Avec un compte, elle te suit partout. Ce que tu as déjà gagné est gardé.`),
    h('div', { class: 'row' }, twitchBtn('🟣 Se connecter avec Twitch'), f.twitchConnect ? null : h('span', { class: 'small dim' }, 'Bientôt disponible sur ce serveur.')),
    h('form', { class: 'grid', style: 'max-width:420px', onsubmit: (e) => { e.preventDefault(); go('login'); } }, h('b', { class: 'small' }, 'ou avec un pseudo et un mot de passe'), u, pw,
      h('div', { class: 'row' }, h('button', { class: 'btn', type: 'submit' }, 'Se connecter'), h('button', { class: 'btn ghost', type: 'button', onclick: () => go('register') }, 'Créer un compte'))));
  return box;
}

export async function personnagePage(app) {
  setTitle('Mon personnage');
  await whenReady();
  const q = new URLSearchParams(location.search);
  if (q.get('twitch') === 'deja') toast('Ce compte Twitch est déjà lié à un autre compte Brouhaha.', true);
  if (q.get('twitch') === 'ok') toast(session.account ? `✅ Connecté : ${session.account.username}` : '✅ Compte Twitch lié !'); else if (q.get('twitch') === 'erreur') toast('La liaison Twitch a échoué. Réessaie.', true); else if (q.get('twitch') === 'expire') toast('Lien Twitch expiré, recommence.', true);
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
      if (it.badge === 'createur' && !it.unlocked) return null; // l'ensemble du créateur n'est même pas proposé aux autres
      const lockTxt = it.badge ? `succès « ${pr.achievements.find((a) => a.id === it.badge)?.label ?? it.badge} »` : `niveau ${it.lvl}`;
      const content = kind === 'color' ? [h('i', { class: 'swatch', style: `background:${fxCss(it.id)}` }), it.label] : kind === 'ring' && it.id ? [h('i', { class: 'swatch ring' + (it.id.startsWith('fx:') ? ' fx' : ''), style: it.id.startsWith('fx:') ? '' : `border-color:${it.id}` }), it.label] : kind === 'acc' ? [it.id || '∅', ' ', it.label] : it.label;
      return h('button', { class: `btn small ${on ? 'primary' : 'ghost'}${it.badge === 'createur' ? ' creator-item' : ''}`, disabled: !it.unlocked, title: it.unlocked ? '' : `Débloqué au ${lockTxt}`, onclick: () => { look[kind] = it.id; draw(); } }, content, it.unlocked ? null : h('small', { class: 'dim' }, ` 🔒 ${lockTxt}`));
    })));
    const custom = h('div', { class: 'card grid' }, h('h3', { style: 'margin:0' }, '🎨 Apparence'), h('p', { class: 'small muted' }, 'Ton apparence s’affiche dans les jeux où elle ne trahit aucun rôle caché (Arène, Sumo, Ascension, Billes, Jeu de l’Oie ; accessoire seul dans Tempête et Contagion), et à côté de ton pseudo dans les salles.'),
      pick('color', 'Couleur'), pick('shape', 'Forme'), pick('acc', 'Accessoire'), pick('ring', 'Aura'), pick('title', 'Titre'),
      h('button', { class: 'btn primary', onclick: async () => { try { pr = await request('viewer.look', { look }); Object.assign(look, pr.look); toast('Personnage enregistré.'); draw(); } catch (e) { errToast(e); } } }, 'Enregistrer mon personnage'));
    const ach = h('div', { class: 'card grid' }, h('h3', { style: 'margin:0' }, `🏅 Succès (${pr.achievements.filter((a) => a.got).length}/${pr.achievements.length})`), h('div', { class: 'ach-grid' }, pr.achievements.map((a) => h('div', { class: 'ach' + (a.got ? ' got' : '') }, h('span', { class: 'ic' }, a.icon), h('b', {}, a.label), h('span', { class: 'small muted' }, a.desc)))));
    const tw = h('div', { class: 'card grid' }, h('h3', { style: 'margin:0' }, '🟣 Compte Twitch'));
    if (!pr.twitchConnect) tw.append(h('p', { class: 'small muted' }, 'La liaison Twitch n’est pas activée sur ce serveur.'));
    else if (pr.twitch) tw.append(h('p', {}, `Lié à ${pr.twitch}${pr.creator ? ' · 🛠️ Créateur de Brouhaha' : ''}. Ton badge d’abonné ou de VIP s’affiche dans les salles des streamers que tu soutiens, et tes abonnements ou bits te rapportent de l’XP.`), h('button', { class: 'btn small ghost', onclick: async () => { try { pr = await request('twitch.unlink', { mode: 'viewer' }); toast('Compte Twitch délié.'); draw(); } catch (e) { errToast(e); } } }, 'Délier'));
    else tw.append(h('p', { class: 'small muted' }, 'Lie ton compte Twitch pour afficher tes badges (abonné 💜, VIP 💎, modérateur ⚔️), gagner de l’XP avec tes abonnements et bits, et récupérer l’XP gagnée en jouant depuis le chat. Aucune permission n’est demandée : Twitch confirme juste ton pseudo.'), h('button', { class: 'btn primary', onclick: async () => { try { const r = await request('twitch.begin', { mode: 'viewer', back: location.origin + '/personnage' }); location.href = r.url; } catch (e) { errToast(e); } } }, 'Lier mon compte Twitch'));
    box.append(accountCard(pr), card, h('div', { class: 'grid cols-2', style: 'margin-top:14px' }, custom, h('div', { class: 'grid' }, tw, ach)));
  };
  draw();
}
