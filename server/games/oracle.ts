import type { Game, Widget } from './types.ts';
import { defineMeta, shuffle, nameOf, secondsLeft, info, streamers, normalize } from './lib.ts';

export const WORDS = ['éléphant', 'volcan', 'parapluie', 'bibliothèque', 'astronaute', 'pirate', 'chocolat', 'guitare', 'dragon', 'boussole', 'phare', 'cactus', 'fantôme', 'sous-marin', 'trampoline', 'pingouin', 'horloge', 'château', 'robot', 'tornade', 'sorcière', 'pyramide', 'kangourou', 'aquarium', 'téléphone', 'parachute', 'licorne', 'baguette', 'ninja', 'igloo', 'cirque', 'hélicoptère', 'champignon', 'momie', 'jungle', 'tapis', 'pizza', 'arc-en-ciel', 'dinosaure', 'microscope', 'violon', 'samouraï', 'désert', 'citrouille', 'aimant', 'dentiste', 'fusée', 'grenouille', 'vampire', 'chameau', 'lanterne', 'bonhomme de neige', 'perroquet', 'trésor', 'cerf-volant', 'tortue', 'ascenseur', 'moustache', 'labyrinthe', 'sirène', 'balançoire', 'ours polaire', 'éclipse', 'mammouth', 'clown', 'hamac', 'zèbre', 'escargot', 'boulangerie', 'satellite'];
interface S { words: string[]; wi: number; nWords: number; clueRound: number; phase: 'indice' | 'devine' | 'mot'; phaseEnd: number; clues: string[]; oracle: string[]; found: Map<string, number>; guesses: Map<string, number>; scores: Record<string, number>; crowdFound: Map<string, string>; recent: string[]; }

const meta = defineMeta({
  id: 'oracle', name: 'L’Oracle', icon: '🔮', color: '#6366f1', genre: 'Énigmes, déduction',
  tagline: 'Le streamer connaît le mot secret et ne donne qu’un mot-indice par tour.',
  minPlayers: 2, maxPlayers: 50, duration: '5 min', streamerRole: 'Oracle',
  settings: [{ key: 'words', label: 'Mots à faire deviner', type: 'number', default: 4, min: 1, max: 10 }, { key: 'guessTime', label: 'Temps pour deviner (s)', type: 'number', default: 25, min: 10, max: 60 }],
  events: [{ id: 'lettre', label: 'Première lettre', description: 'La première lettre du mot est révélée.', crowd: true }, { id: 'longueur', label: 'Longueur', description: 'Le nombre de lettres est révélé.', crowd: true }],
  controls: ['Oracle : écrire un indice d’un seul mot', 'Joueurs : écrire leurs propositions (3 par tour)'],
  chatCommands: ['Toute proposition écrite dans le chat compte pour le classement de la foule'],
  docs: {
    principe: 'Un jeu de déduction : l’Oracle (le streamer) connaît un mot secret et donne un indice d’un seul mot par tour. Les joueurs proposent des réponses. Plus on trouve tôt, plus on marque.',
    streamer: 'Faire trouver le mot en un minimum de tours avec des indices malins (le serveur refuse un indice qui contient le mot).', viewers: 'Trouver le mot le plus vite possible.',
    deroulement: ['L’Oracle écrit un indice (30 s).', 'Les joueurs proposent (3 essais par tour).', 'Jusqu’à 5 indices par mot, puis mot suivant.'],
    regles: ['Indice : un seul mot, qui ne contient pas le mot secret.', 'Trouver au tour 1 rapporte 5 points, au tour 5, 1 point.', 'L’Oracle gagne 2 points par joueur qui trouve.', 'Les propositions des joueurs ne sont pas affichées aux autres.'],
    victoire: 'Le meilleur total après tous les mots gagne.', collaboration: 'Les co-streamers sont co-Oracles : chacun peut donner l’indice du tour.',
    astuces: ['Un indice drôle vaut mieux qu’un indice évident.', 'Lisez les pires propositions du chat à voix haute.'], technique: 'Le mot n’est envoyé qu’aux Oracles ; les propositions passent par le serveur et ne sont pas diffusées.',
  },
  tutorial: [{ icon: '💡', title: 'Lis l’indice', text: 'L’Oracle donne un mot à la fois.' }, { icon: '⌨️', title: 'Propose', text: 'Écris ta réponse (3 essais par tour).' }],
});

const game: Game<S> & { privateChat: boolean } = {
  meta, privateChat: true,
  setup(ctx) {
    const oracle = streamers(ctx).map((p) => p.id); if (!oracle.length) oracle.push(ctx.participants[0].id);
    const custom = (ctx.content ?? []).map((w) => w.trim().toLowerCase()).filter((w) => w.length >= 2 && w.length <= 30);
    // mots perso du streamer en premier, complétés par la liste de base si besoin
    return { words: custom.length ? [...shuffle(ctx.rng, custom), ...shuffle(ctx.rng, WORDS.filter((w) => !custom.includes(w)))] : shuffle(ctx.rng, WORDS), wi: 0, nWords: ctx.settings.words, clueRound: 1, phase: 'indice', phaseEnd: 30_000, clues: [], oracle, found: new Map(), guesses: new Map(), scores: Object.fromEntries(ctx.participants.map((p) => [p.id, 0])), crowdFound: new Map(), recent: [] };
  },
  action(s, ctx, id, a) {
    if (s.oracle.includes(id) && a.type === 'clue' && s.phase === 'indice') {
      const c = String(a.text || '').trim().split(/\s+/)[0]?.slice(0, 30) ?? '';
      const word = normalize(s.words[s.wi]).replace(/\s/g, ''); const n = normalize(c);
      if (n.length < 2) return ctx.toast(id, 'Indice trop court.');
      if (word.includes(n) || n.includes(word) || (word.length > 4 && n.includes(word.slice(0, 4)))) return ctx.toast(id, 'Indice refusé : il contient (une partie du) mot secret.');
      s.clues.push(c); s.phase = 'devine'; s.phaseEnd = ctx.now + ctx.settings.guessTime * 1000; s.guesses.clear();
      return;
    }
    if ((a.type === 'guess' || a.type === 'say') && s.phase === 'devine' && !s.oracle.includes(id) && !s.found.has(id)) {
      const used = s.guesses.get(id) ?? 0; if (used >= 3) return ctx.toast(id, '3 essais par tour.');
      s.guesses.set(id, used + 1);
      if (normalize(String(a.text)).replace(/\s/g, '') === normalize(s.words[s.wi]).replace(/\s/g, '')) {
        const pts = Math.max(1, 6 - s.clueRound); s.found.set(id, pts); s.scores[id] += pts; for (const o of s.oracle) s.scores[o] += 2;
        ctx.toast(id, `✅ Trouvé ! +${pts}`); ctx.toast(null, `🔮 ${nameOf(ctx, id)} a trouvé !`);
      } else ctx.toast(id, `❌ « ${String(a.text).slice(0, 30)} » n’est pas le mot.`);
    }
  },
  chat(s, ctx, user, cmd, args) {
    if (s.phase !== 'devine' || s.crowdFound.has(user.id)) return;
    const text = cmd === 'guess' ? args.join(' ') : [cmd, ...args].join(' ');
    if (normalize(text).replace(/\s/g, '') === normalize(s.words[s.wi]).replace(/\s/g, '')) { s.crowdFound.set(user.id, user.name); ctx.toast(null, `💬 ${user.name} (foule) a trouvé !`); }
  },
  tick(s, ctx) {
    const finders = [...s.found.keys()].length; const guessers = ctx.participants.filter((p) => !s.oracle.includes(p.id)).length;
    if (s.phase === 'devine' && finders >= guessers) s.phaseEnd = Math.min(s.phaseEnd, ctx.now);
    if (ctx.now < s.phaseEnd) return;
    if (s.phase === 'indice') { s.clues.push('(pas d’indice)'); s.phase = 'devine'; s.phaseEnd = ctx.now + ctx.settings.guessTime * 1000; s.guesses.clear(); return; }
    if (s.phase === 'devine') {
      if (s.clueRound >= 5 || finders >= guessers) { s.recent.unshift(`Le mot était « ${s.words[s.wi]} » — trouvé par ${finders} joueur(s) et ${s.crowdFound.size} personne(s) de la foule.`); s.phase = 'mot'; s.phaseEnd = ctx.now + 6000; return; }
      s.clueRound++; s.phase = 'indice'; s.phaseEnd = ctx.now + 30_000; return;
    }
    if (s.wi + 1 >= s.nWords) { const max = Math.max(...Object.values(s.scores)); const w = max > 0 ? Object.keys(s.scores).filter((k) => s.scores[k] === max) : []; if (!w.length) return ctx.end({ winners: [], scores: s.scores, label: 'Aucun mot deviné : personne ne marque de point.' }); return ctx.end({ winners: w, scores: s.scores, label: `${w.map((x) => nameOf(ctx, x)).join(', ')} gagne(nt) avec ${max} points.` }); }
    s.wi++; s.clueRound = 1; s.clues = []; s.found.clear(); s.crowdFound.clear(); s.phase = 'indice'; s.phaseEnd = ctx.now + 30_000; (s as any).extra = [];
  },
  view(s, ctx, v) {
    const isOracle = s.oracle.includes(v.id);
    const w: Widget[] = [];
    if (isOracle) w.push(info([`Mot secret : ${s.words[s.wi].toUpperCase()}`], 'Pour l’Oracle seulement', 'secret'));
    w.push({ t: 'cards', title: `Mot ${s.wi + 1}/${s.nWords} — indices`, items: s.clues.map((c, i) => ({ title: `Indice ${i + 1}`, text: c })).concat(((s as any).extra ?? []).map((e: string) => ({ title: 'Révélation', text: e }))) });
    if (isOracle && s.phase === 'indice') w.push({ t: 'input', label: `Indice n°${s.clueRound} (un seul mot)`, action: 'clue', maxLength: 30 });
    if (!isOracle && v.kind === 'player' && s.phase === 'devine') w.push(s.found.has(v.id) ? info([`Trouvé ! +${s.found.get(v.id)}`], undefined, 'good') : { t: 'input', label: `Ta proposition (${3 - (s.guesses.get(v.id) ?? 0)} essai(s)) — ou écris dans le chat`, action: 'guess', maxLength: 40 });
    if (v.kind === 'crowd' && s.phase === 'devine') w.push({ t: 'input', label: 'Ta proposition (foule)', action: 'crowd:guess', maxLength: 40 });
    if (s.phase === 'mot') w.push(info([s.recent[0]], 'Mot terminé', 'good'));
    w.push(info([`Ont trouvé : ${[...s.found.keys()].map((x) => nameOf(ctx, x)).join(', ') || 'personne'}${s.crowdFound.size ? ` · foule : ${[...s.crowdFound.values()].slice(0, 6).join(', ')}` : ''}`]));
    w.push({ t: 'scores', title: 'Points', rows: Object.entries(s.scores).sort((a, b) => b[1] - a[1]).map(([id, p]) => ({ name: nameOf(ctx, id), value: p, me: id === v.id })) });
    return { phase: s.phase, title: s.phase === 'indice' ? (isOracle ? 'Donne un indice' : 'L’Oracle réfléchit…') : s.phase === 'devine' ? 'Devinez !' : 'Révélation', timer: secondsLeft(s.phaseEnd, ctx.now), widgets: w };
  },
  event(s, ctx, id) { const word = s.words[s.wi]; (s as any).extra = [...((s as any).extra ?? []), id === 'lettre' ? `Commence par « ${word[0].toUpperCase()} »` : `${word.replace(/[\s-]/g, '').length} lettres`]; },
  secrets(s) { return s.phase === 'mot' ? [] : [s.words[s.wi].toUpperCase()]; },
};
export default game;
