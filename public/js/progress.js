// Page « Mon personnage » : niveau, XP, succès, personnalisation, liaison du compte Twitch.
import { h, toast, errToast, setTitle, fxFill, fxCss } from './ui.js';
import { request, session, whenReady, useToken } from './net.js';
import { drawEnt } from './sprites.js';

// Aperçu animé du personnage, dessiné avec exactement le même moteur que dans les jeux.
const previews = new Set();
function charEnt(look, x, y, r, label) {
  return { id: 'preview', x, y, r, c: look.color, shape: look.shape === 'circle' ? undefined : look.shape, acc: look.acc || undefined, pattern: look.pattern || undefined, eyes: look.eyes || undefined, ring: look.ring || undefined, label };
}
function preview(look, name, icons, title) {
  const W = 300, H = 230; const dpr = Math.min(2, devicePixelRatio || 1);
  const cv = h('canvas', { width: W * dpr, height: H * dpr, class: 'perso-preview', style: `width:${W}px;height:${H}px`, role: 'img', 'aria-label': 'Aperçu de ton personnage' });
  const ctx = cv.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const frame = (t) => {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.__k = 1;
    ctx.clearRect(0, 0, W, H);
    const g = ctx.createRadialGradient(W / 2, H * 0.95, 10, W / 2, H * 0.9, W * 0.7); g.addColorStop(0, 'rgba(255,201,40,.22)'); g.addColorStop(1, 'rgba(255,201,40,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,243,223,.07)'; ctx.beginPath(); ctx.ellipse(W / 2, H * 0.8, 90, 20, 0, 0, Math.PI * 2); ctx.fill();
    const dir = reduce ? { x: 0.3, y: 0.2 } : { x: Math.sin(t / 1300) * 0.8, y: 0.15 + Math.sin(t / 1700) * 0.3 };
    drawEnt(ctx, charEnt(look, W / 2, H * 0.6, 50, `${icons || ''}${name || 'Toi'}`), reduce ? 1000 : t, 1, dir);
    ctx.font = '700 13px Atkinson, system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,243,223,.7)'; ctx.fillText(title || '', W / 2, H - 12);
    if (cv.isConnected && !reduce) requestAnimationFrame(frame); else previews.delete(cv);
  };
  previews.add(cv); requestAnimationFrame((t) => { if (!cv.isConnected) { setTimeout(() => requestAnimationFrame(frame), 50); return; } frame(t); });
  return cv;
}
/** Vignette d'un élément du catalogue, posé sur le personnage actuel. */
function thumb(look, kind, id) {
  const S = 46, dpr = Math.min(2, devicePixelRatio || 1);
  const cv = h('canvas', { width: S * dpr, height: S * dpr, class: 'pick-thumb', style: `width:${S}px;height:${S}px`, 'aria-hidden': 'true' });
  const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.__k = 1;
  const l = { ...look, [kind]: id };
  if (kind !== 'ring') l.ring = '';
  drawEnt(ctx, charEnt(l, S / 2, S / 2 + (kind === 'acc' ? 6 : 3), kind === 'acc' ? 13 : 15), 1000, 1, { x: 0.3, y: 0.2 });
  return cv;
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
      h('div', { class: 'row', style: 'gap:18px;align-items:center' }, preview(look, pr.name, icons, pr.catalog.title.find((t) => t.id === look.title)?.label),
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
      const content = kind === 'color' ? [h('i', { class: 'swatch', style: `background:${fxCss(it.id)}` }), it.label] : kind === 'title' ? it.label : [thumb(look, kind, it.id), h('span', {}, it.label)];
      return h('button', { class: `btn small ${on ? 'primary' : 'ghost'}${it.badge === 'createur' ? ' creator-item' : ''}`, disabled: !it.unlocked, title: it.unlocked ? '' : `Débloqué au ${lockTxt}`, onclick: () => { look[kind] = it.id; draw(); } }, content, it.unlocked ? null : h('small', { class: 'dim' }, ` 🔒 ${lockTxt}`));
    })));
    const custom = h('div', { class: 'card grid' }, h('h3', { style: 'margin:0' }, '🎨 Apparence'), h('p', { class: 'small muted' }, 'Ton apparence s’affiche dans les jeux où elle ne trahit aucun rôle caché (Arène, Sumo, Ascension, Billes, Jeu de l’Oie ; accessoire seul dans Tempête et Contagion), et à côté de ton pseudo dans les salles.'),
      pick('color', 'Couleur'), pick('shape', 'Forme'), pick('pattern', 'Motif'), pick('eyes', 'Regard'), pick('acc', 'Accessoire'), pick('ring', 'Aura'), pick('title', 'Titre'),
      h('button', { class: 'btn primary', onclick: async () => { try { pr = await request('viewer.look', { look }); Object.assign(look, pr.look); toast('Personnage enregistré.'); draw(); } catch (e) { errToast(e); } } }, 'Enregistrer mon personnage'));
    const ach = h('div', { class: 'card grid' }, h('h3', { style: 'margin:0' }, `🏅 Succès (${pr.achievements.filter((a) => a.got).length}/${pr.achievements.length})`), h('div', { class: 'ach-grid' }, pr.achievements.map((a) => h('div', { class: 'ach' + (a.got ? ' got' : '') }, h('span', { class: 'ic' }, a.icon), h('b', {}, a.label), h('span', { class: 'small muted' }, a.desc)))));
    const tw = h('div', { class: 'card grid' }, h('h3', { style: 'margin:0' }, '🟣 Compte Twitch'));
    if (!pr.twitchConnect) tw.append(h('p', { class: 'small muted' }, 'La liaison Twitch n’est pas activée sur ce serveur.'));
    else if (pr.twitch) tw.append(h('p', {}, `Lié à ${pr.twitch}${pr.creator ? ' · 🛠️ Créateur de Brouhaha' : ''}. Ton badge d’abonné ou de VIP s’affiche dans les salles des streamers que tu soutiens, et tes abonnements ou bits te rapportent de l’XP.`), h('button', { class: 'btn small ghost', onclick: async () => { try { pr = await request('twitch.unlink', { mode: 'viewer' }); toast('Compte Twitch délié.'); draw(); } catch (e) { errToast(e); } } }, 'Délier'));
    else tw.append(h('p', { class: 'small muted' }, 'Lie ton compte Twitch pour afficher tes badges (abonné 💜, VIP 💎, modérateur ⚔️), gagner de l’XP avec tes abonnements et bits, et récupérer l’XP gagnée en jouant depuis le chat. Aucune permission n’est demandée : Twitch confirme juste ton pseudo.'), h('button', { class: 'btn primary', onclick: async () => { try { const r = await request('twitch.begin', { mode: 'viewer', back: location.origin + '/personnage' }); location.href = r.url; } catch (e) { errToast(e); } } }, 'Lier mon compte Twitch'));
    box.append(accountCard(pr), card, h('div', { class: 'grid cols-2', style: 'margin-top:14px' }, custom, h('div', { class: 'grid', style: 'align-content:start' }, tw, ach)));
  };
  draw();
}
