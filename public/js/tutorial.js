// Tutoriels : rapide, visuel, passable. Un par jeu (viewers) + un guide de démarrage streamer.
import { h, modal } from './ui.js';
import { request } from './net.js';

const seenKey = (id) => 'sa.tuto.' + id;
export const tutorialSeen = (id) => !!localStorage.getItem(seenKey(id));

export function showTutorial(game, { force = false, onDone } = {}) {
  if (!force && tutorialSeen(game.id)) return onDone?.();
  if (document.querySelector('.overlay .tuto-step')) return; // un seul tutoriel à la fois
  const steps = [
    ...game.tutorial,
    { icon: '💬', title: 'Communiquer', text: game.quickMessages?.length ? `Pas de micro ? Utilise les messages rapides (« ${game.quickMessages[0]} »…) et le chat écrit.` : 'Utilise le chat écrit et les messages rapides.' },
    { icon: '🗳️', title: 'Votes et événements', text: 'Si tu ne joues pas, tu fais partie de la foule : vote les événements proposés et parie sur l’issue.' },
  ];
  let i = 0;
  const body = h('div');
  const finish = (remember) => { if (remember) { localStorage.setItem(seenKey(game.id), '1'); request('tutorial.seen', { game: game.id }).catch(() => {}); } close(); onDone?.(); };
  const draw = () => {
    const s = steps[i];
    body.innerHTML = '';
    body.append(
      h('div', { class: 'row spread' }, h('b', {}, `${game.icon} ${game.name}`), h('button', { class: 'btn small ghost', onclick: () => finish(true) }, 'Passer')),
      h('div', { class: 'tuto-step', style: `--gc:${game.color}` }, h('div', { class: 'ic' }, s.icon), h('h2', { style: 'margin:0 0 6px' }, s.title), h('p', { class: 'muted' }, s.text)),
      h('div', { class: 'tuto-dots' }, steps.map((_, k) => h('i', { class: k === i ? 'on' : '' }))),
      h('div', { class: 'row spread' }, h('button', { class: 'btn ghost', disabled: i === 0, onclick: () => { i--; draw(); } }, '← Précédent'), i < steps.length - 1 ? h('button', { class: 'btn primary', onclick: () => { i++; draw(); } }, 'Suivant →') : h('button', { class: 'btn primary', onclick: () => finish(true) }, 'C’est parti !')));
  };
  draw();
  const close = modal(body, { onClose: () => {} });
}

export function streamerGuide(onDone) {
  const steps = [
    { icon: '⚙️', title: 'L’écran de gestion', text: 'Ici, tu choisis le jeu, règles les paramètres, gères les joueurs, les co-streamers et les modérateurs. Les viewers ne le voient jamais.' },
    { icon: '🎮', title: 'Ton écran de jeu', text: 'Ouvre « Mon écran de jeu » dans un autre onglet : c’est là que tu joues, avec tes informations secrètes. Ne le capture pas dans OBS.' },
    { icon: '📺', title: 'L’écran public', text: 'Ton lien OBS (tableau de bord) est stable : ajoute-le une fois comme source navigateur 1920 × 1080. Il suit automatiquement ta salle.' },
    { icon: '🎟️', title: 'Les viewers', text: 'Partage le code ou le lien de la salle. Ils cliquent « Je veux jouer », puis tu lances la partie.' },
    { icon: '🤝', title: 'Collaborations', text: 'Invite d’autres streamers depuis l’onglet Collaboration et choisis leurs permissions.' },
  ];
  let i = 0; const body = h('div');
  const draw = () => { const s = steps[i]; body.innerHTML = ''; body.append(h('div', { class: 'row spread' }, h('b', {}, 'Démarrage rapide'), h('button', { class: 'btn small ghost', onclick: () => { close(); onDone?.(); } }, 'Passer')), h('div', { class: 'tuto-step' }, h('div', { class: 'ic' }, s.icon), h('h2', { style: 'margin:0 0 6px' }, s.title), h('p', { class: 'muted' }, s.text)), h('div', { class: 'tuto-dots' }, steps.map((_, k) => h('i', { class: k === i ? 'on' : '' }))), h('div', { class: 'row spread' }, h('button', { class: 'btn ghost', disabled: !i, onclick: () => { i--; draw(); } }, '←'), i < steps.length - 1 ? h('button', { class: 'btn primary', onclick: () => { i++; draw(); } }, 'Suivant →') : h('button', { class: 'btn primary', onclick: () => { close(); onDone?.(); } }, 'Compris'))); };
  draw();
  const close = modal(body);
}
