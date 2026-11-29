// Sections du tableau de bord streamer : Twitch, annonces, Discord, contenu personnalisé, publicité, bande passante.
import { h, toast, errToast, copyField } from './ui.js';
import { request, session } from './net.js';

const CONTENT_HELP = {
  quiz: { title: '❓ Quiz Royale : mes questions', help: 'Une question par ligne : Question | bonne réponse | fausse | fausse | fausse. Elles sont posées en premier, puis le quiz continue avec les questions de base.', ph: 'Quel est le jeu préféré de la commu ? | Brouhaha | Tetris | Pong | Snake' },
  oracle: { title: '🔮 L’Oracle : mes mots', help: 'Un mot (ou une expression courte) par ligne. Parfait pour les mèmes et références de ta communauté.', ph: 'raclette\nle chat de la stream' },
  royaume: { title: '👑 Le Royaume : mes lois', help: 'Une loi par ligne : Nom | effets. Effets possibles : peuple, trésor, armée, ordre, de −3 à +3. Il faut au moins 6 lois pour remplacer complètement les lois de base.', ph: 'Pizza gratuite le vendredi | peuple+2, trésor-2' },
};

export async function streamerSections(box, p) {
  const f = session.features || {};
  let st;
  try { st = await request('profile.settings'); } catch (e) { errToast(e); return; }
  const save = async (patch, msg = 'Réglages enregistrés.') => { try { st = await request('profile.settings', { settings: patch }); toast(msg); } catch (e) { errToast(e); } };
  const tw = p.twitchConnected; const bot = f.twitchBot;
  const twCard = h('div', { class: 'card grid' }, h('h3', { style: 'margin:0' }, '🟣 Connexion Twitch'));
  if (!f.twitchConnect) twCard.append(h('p', { class: 'small muted' }, 'Non activée sur ce serveur : il faut créer une application Twitch gratuite (voir le guide de déploiement, section « Twitch »). La lecture du chat (!vote, !parie, abonnements, bits, raids) fonctionne déjà sans.'));
  else if (tw) twCard.append(h('p', {}, `Connecté en tant que ${tw.display}${p.creator ? ' · 🛠️ Créateur de Brouhaha' : ''}.`), h('ul', { class: 'small' }, h('li', {}, tw.canWrite ? '✅ Écriture dans ton chat (annonces des parties et des gagnants)' : '❌ Écriture dans le chat non autorisée'), h('li', {}, tw.canCheck ? '✅ Vérification des abonnés, VIP et modérateurs' : '❌ Vérification des abonnés non autorisée')),
    bot ? h('label', { class: 'check small' }, h('input', { type: 'checkbox', checked: st.useBot, onchange: (e) => save({ useBot: e.target.checked }) }), `Envoyer les messages avec le bot ${bot} (badge « Chat Bot »), sinon depuis mon compte`) : null,
    bot && !tw.canBot ? h('p', { class: 'small dim' }, `Pour que le bot puisse écrire : reconnecte ton compte (nouvelle permission « bot »), ou tape /mod ${bot} dans ton chat.`) : null,
    h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: () => request('twitch.test').then(() => toast('Message de test envoyé dans ton chat.'), errToast) }, 'Envoyer un message de test'), h('button', { class: 'btn small ghost', onclick: async () => { try { session.profile = await request('twitch.unlink', { mode: 'streamer' }); toast('Twitch déconnecté.'); location.reload(); } catch (e) { errToast(e); } } }, 'Déconnecter')));
  else twCard.append(h('p', { class: 'small muted' }, `Autorise Brouhaha à écrire dans ton chat (annonce du début de partie avec le lien, des gagnants et du podium des soirées) et à vérifier qui est abonné, VIP ou modérateur. ${bot ? `Les messages sont envoyés par le bot ${bot}.` : 'Les messages sont envoyés depuis ton compte.'}`), h('button', { class: 'btn primary', onclick: async () => { try { const r = await request('twitch.begin', { mode: 'streamer', back: location.origin + '/tableau-de-bord' }); location.href = r.url; } catch (e) { errToast(e); } } }, 'Connecter mon compte Twitch'));

  const chk = (k, label) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!st[k], onchange: (e) => save({ [k]: e.target.checked }) }), label);
  const ann = h('div', { class: 'card grid' }, h('h3', { style: 'margin:0' }, '📣 Annonces et soutiens'),
    chk('announceStart', 'Annoncer l’ouverture de la salle (avec le lien pour rejoindre) et le lancement des parties'), chk('announceWinners', 'Annoncer les gagnants à chaque fin de partie et le podium des soirées'),
    chk('twitchEvents', 'Abonnements, bits et raids : XP pour la personne, bandeau sur le stream et événement en jeu'),
    h('p', { class: 'small dim' }, 'Annonces envoyées dans le chat Twitch (si connecté) et sur Discord (si configuré). Barème : abonnement 150 XP, abonnement offert 75 XP chacun, 50 XP par tranche de 100 bits.'));
  const hook = h('input', { placeholder: st.hasDiscord ? st.discordWebhook : 'https://discord.com/api/webhooks/…' });
  const disc = h('div', { class: 'card grid' }, h('h3', { style: 'margin:0' }, '💬 Discord'), h('p', { class: 'small muted' }, 'Salon Discord → Modifier le salon → Intégrations → Webhooks → Nouveau webhook → Copier l’URL. Gratuit.'), hook,
    h('div', { class: 'row' }, h('button', { class: 'btn small primary', onclick: () => save({ discordWebhook: hook.value.trim() }, 'Webhook Discord enregistré.') }, 'Enregistrer'), st.hasDiscord ? h('button', { class: 'btn small', onclick: () => request('discord.test').then(() => toast('Message de test envoyé sur Discord.'), errToast) }, 'Tester') : null, st.hasDiscord ? h('button', { class: 'btn small ghost', onclick: () => save({ discordWebhook: '' }, 'Webhook retiré.') }, 'Retirer') : null));
  const content = h('div', { class: 'card grid' }, h('h3', { style: 'margin:0' }, '✍️ Mon contenu personnalisé'));
  for (const g of st.contentGames) {
    const c = CONTENT_HELP[g]; const ta = h('textarea', { rows: 5, placeholder: c.ph }); ta.value = (st.content[g] || []).join('\n');
    content.append(h('details', {}, h('summary', {}, `${c.title} (${(st.content[g] || []).length})`), h('p', { class: 'small muted' }, c.help), ta, h('button', { class: 'btn small', onclick: () => save({ content: { [g]: ta.value.split('\n') } }, 'Contenu enregistré : il servira à la prochaine partie.') }, 'Enregistrer')));
  }
  const cards = [twCard, ann, disc, content];
  if (f.ads) {
    const sel = h('select', { onchange: (e) => save({ ads: e.target.value }) }, [['banner', 'Bannière discrète en bas de l’écran des viewers'], ['endgame', 'Une pub à la fin de chaque partie'], ['none', 'Aucune pub']].map(([v, l]) => h('option', { value: v, selected: st.ads === v }, l)));
    cards.push(h('div', { class: 'card grid' }, h('h3', { style: 'margin:0' }, '📢 Publicité'), h('p', { class: 'small muted' }, 'Jamais affichée sur l’écran OBS ni sur ton écran de jeu : rien n’apparaît sur ton stream.'), sel));
  }
  if (f.bandwidth?.budgetMb) {
    const b = f.bandwidth;
    cards.push(h('div', { class: 'card grid' }, h('h3', { style: 'margin:0' }, '📶 Bande passante du serveur (mois en cours)'), h('div', { class: 'bar' }, h('i', { style: `width:${Math.min(100, b.ratio * 100)}%;background:${b.ratio > 0.8 ? 'var(--warn)' : 'var(--accent)'}` })), h('p', { class: 'small' }, `${b.usedMb} Mo utilisés sur ${b.budgetMb} Mo.${b.blocked ? ' Jeux temps réel suspendus jusqu’au mois prochain.' : b.eco ? ' Mode économie : les jeux temps réel sont diffusés moins souvent.' : ''}`), h('p', { class: 'small dim' }, 'Partagé par tous les streamers du serveur. Les jeux par phases consomment beaucoup moins que les jeux temps réel.')));
  }
  box.append(h('h2', {}, 'Intégrations et personnalisation'), h('div', { class: 'grid cols-2' }, ...cards));
}

export function widgetLinks(p) {
  return h('div', { class: 'card grid' }, h('h3', { style: 'margin:0' }, '🧩 Widgets OBS'), h('p', { class: 'small muted' }, 'Sources navigateur séparées, fond transparent.'), h('b', { class: 'small' }, 'Classement en direct (500 × 700)'), copyField(`${location.origin}/obs/${p.slug}/classement?k=${p.obsKey}`), h('b', { class: 'small' }, 'Rejoindre : QR code et compte à rebours (500 × 600)'), copyField(`${location.origin}/obs/${p.slug}/rejoindre?k=${p.obsKey}`), h('p', { class: 'small dim' }, 'Ajoute &son=1 pour activer les sons sur l’écran public.'));
}
