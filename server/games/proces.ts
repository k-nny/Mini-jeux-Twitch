import type { Game, Ctx, Widget } from './types.ts';
import { defineMeta, shuffle, nameOf, secondsLeft, scoreRows, info, viewersOf, streamers } from './lib.ts';

const CASES = [
  { charge: 'avoir mangé la dernière part de pizza du stream', guilty: 'Tu l’as mangée pendant une pub, en cachette.', innocent: 'Tu étais aux toilettes à ce moment-là.', proofG: 'Une trace de sauce tomate sur la manette de l’accusé.', proofW: 'L’accusé a déjà été vu près du frigo ce jour-là.' },
  { charge: 'avoir débranché la box en pleine partie classée', guilty: 'Tu as trébuché sur le câble… puis tu l’as caché.', innocent: 'C’était une coupure du quartier entier.', proofG: 'Le câble a été retrouvé dans le sac de l’accusé.', proofW: 'L’accusé avait parié contre l’équipe ce soir-là.' },
  { charge: 'avoir spoilé la fin d’une série dans le chat', guilty: 'Tu l’as fait exprès pour te venger d’un ban.', innocent: 'Ton compte a été utilisé par ton petit frère.', proofG: 'Le message a été envoyé depuis l’ordinateur de l’accusé à 21 h 02.', proofW: 'L’accusé avait regardé la série en avance.' },
  { charge: 'avoir volé le trophée du tournoi de belote', guilty: 'Il trône sur ton étagère depuis mardi.', innocent: 'Le trophée a été prêté à un musée.', proofG: 'Une photo de l’étagère de l’accusé montre une coupe dorée.', proofW: 'L’accusé a perdu ce tournoi et l’a mal vécu.' },
  { charge: 'avoir remplacé le sucre par du sel au café du staff', guilty: 'C’était une blague… qui a mal tourné.', innocent: 'Le pot était mal étiqueté par le fournisseur.', proofG: 'Un sachet de sel vide dans la poche de l’accusé.', proofW: 'L’accusé ne boit jamais de café.' },
  { charge: 'avoir hurlé « JUMPSCARE » dans un stream d’horreur', guilty: 'Tu l’as fait trois fois, pour les clips.', innocent: 'C’était le perroquet du voisin.', proofG: 'L’enregistrement audio correspond à la voix de l’accusé.', proofW: 'L’accusé adore les clips d’horreur.' },
  { charge: 'avoir caché la télécommande pendant la finale', guilty: 'Elle est sous ton coussin, tu voulais voir l’autre match.', innocent: 'Le chien l’a enterrée dans le jardin.', proofG: 'L’accusé connaissait l’emplacement exact sans hésiter.', proofW: 'L’accusé préférait l’autre match.' },
  { charge: 'avoir renommé tout le serveur Discord en « patate »', guilty: 'Tu avais les droits d’admin et beaucoup d’ennui.', innocent: 'Un bot mal configuré a tout renommé.', proofG: 'Le journal d’audit indique le pseudo de l’accusé.', proofW: 'L’accusé a déjà proposé le mot « patate » en sondage.' },
  { charge: 'avoir mis la musique à fond à 3 h du matin', guilty: 'Ton album préféré venait de sortir.', innocent: 'Ton enceinte s’est connectée toute seule au téléphone du voisin.', proofG: 'L’historique de l’enceinte montre ton téléphone à 3 h 01.', proofW: 'L’accusé est connu pour écouter de la musique fort.' },
  { charge: 'avoir mangé la plante verte du bureau', guilty: 'Tu pensais que c’était du basilic.', innocent: 'C’est la chèvre de la mascotte qui l’a broutée.', proofG: 'Des feuilles retrouvées entre les dents de l’accusé.', proofW: 'L’accusé a parlé de régime végétal la veille.' },
];

interface Stmt { id: number; by: string; role: string; text: string; struck: boolean; }
interface S {
  round: number; rounds: number; phase: 'lecture' | 'plaidoiries' | 'deliberation' | 'verdict'; phaseEnd: number;
  caseIdx: number; truth: boolean; roles: { accuse: string; avocat: string; procureur: string }; judge: string;
  stmts: Stmt[]; seq: number; objections: number; votes: Map<string, boolean>; crowdVotes: Map<string, boolean>;
  scores: Record<string, number>; lastVerdict?: string; order: string[];
}

const meta = defineMeta({
  id: 'proces', name: 'Le Procès', icon: '⚖️', color: '#e0a526', genre: 'Bluff, déduction, vote',
  tagline: 'Un viewer est accusé, deux autres plaident. Le streamer juge, le chat est le jury.',
  minPlayers: 4, maxPlayers: 16, duration: '6 à 8 min', tickMs: 250, streamerRole: 'Juge et maître du jeu',
  settings: [{ key: 'rounds', label: 'Nombre de procès', type: 'number', default: 3, min: 1, max: 8 }, { key: 'plaidoirie', label: 'Durée des plaidoiries (s)', type: 'number', default: 75, min: 30, max: 180 }],
  events: [{ id: 'temoin', label: 'Témoin surprise', description: 'Une preuve supplémentaire (vraie) est versée au dossier pour tous.', crowd: true }, { id: 'prolongation', label: 'Prolongation', description: '+30 s de plaidoiries.', crowd: true }],
  controls: ['Accusé, avocat, procureur : écrire jusqu’à 3 arguments', 'Juge : objection (retire un argument, 2 par procès), question au tribunal', 'Jurés : voter coupable ou innocent'],
  chatCommands: ['!coupable / !innocent : voter au jury pendant la délibération'],
  quickMessages: ['Objection !', 'Mensonge !', 'Je suis convaincu', 'Preuve ?'],
  docs: {
    principe: 'Un tribunal improvisé et absurde. L’accusé reçoit un dossier secret : il sait s’il est coupable ou innocent. Avocat et procureur plaident, le juge mène les débats, et le jury tranche.',
    streamer: 'Diriger le procès : poser des questions, accepter ou retirer des arguments (objection), et faire rire. Le juge marque un point quand le jury trouve la vérité.',
    viewers: 'Selon le rôle tiré : convaincre le jury (accusé, avocat, procureur) ou trouver la vérité (juré).',
    deroulement: ['Lecture de l’acte d’accusation (15 s) : chaque rôle reçoit ses informations secrètes.', 'Plaidoiries : chacun publie jusqu’à 3 arguments.', 'Délibération (25 s) : le jury vote.', 'Verdict : la vérité est révélée, les points sont distribués, les rôles tournent.'],
    regles: ['L’accusé et son avocat connaissent la vérité ; le procureur dispose d’une preuve.', 'Si l’accusé est innocent, la preuve du procureur n’est qu’un indice trompeur.', 'Le juge a 2 objections par procès : l’argument barré n’est plus visible du jury.', 'Les joueurs sans rôle, la foule du site et le chat forment le jury.'],
    victoire: 'Après tous les procès, le meilleur score gagne. Accusé et avocat : +3 si acquittement. Procureur : +3 si condamnation. Juré : +1 si son vote correspond à la vérité. Juge : +1 si le verdict est juste.',
    collaboration: 'Les co-streamers jouent comme avocats ou procureurs, ou co-juges s’ils ne jouent pas. Leurs communautés votent ensemble au jury.',
    astuces: ['Lisez les arguments à voix haute avec emphase.', 'Posez une question piège à l’accusé.', 'Gardez une objection pour la fin.'],
    technique: 'La vérité du dossier n’est envoyée qu’à l’accusé et à l’avocat ; la preuve, qu’au procureur. L’écran public ne la révèle qu’au verdict.',
  },
  tutorial: [
    { icon: '📁', title: 'Lis ton dossier', text: 'Ton rôle et tes informations secrètes s’affichent en haut.' },
    { icon: '🗣️', title: 'Plaide', text: 'Écris tes arguments : 3 maximum, sois convaincant et drôle.' },
    { icon: '🗳️', title: 'Vote', text: 'Juré ? Vote coupable ou innocent pendant la délibération.' },
  ],
});

function assign(s: S, ctx: Ctx) {
  const pool = s.order;
  const k = (s.round - 1) * 3;
  const pickAt = (i: number) => pool[(k + i) % pool.length];
  s.roles = { accuse: pickAt(0), avocat: pickAt(1), procureur: pickAt(2) };
  s.caseIdx = Math.floor(ctx.rng() * CASES.length);
  s.truth = ctx.rng() < 0.5;
  s.stmts = []; s.objections = 2; s.votes = new Map(); s.crowdVotes = new Map();
  s.phase = 'lecture'; s.phaseEnd = ctx.now + 15_000;
}
const roleOf = (s: S, id: string) => id === s.roles.accuse ? 'Accusé' : id === s.roles.avocat ? 'Avocat' : id === s.roles.procureur ? 'Procureur' : id === s.judge ? 'Juge' : 'Juré';

const game: Game<S> = {
  meta,
  setup(ctx) {
    const judge = streamers(ctx)[0]?.id ?? ctx.participants[0].id;
    const others = ctx.participants.filter((p) => p.id !== judge).map((p) => p.id);
    const s: S = { round: 1, rounds: ctx.settings.rounds, phase: 'lecture', phaseEnd: 0, caseIdx: 0, truth: true, roles: { accuse: '', avocat: '', procureur: '' }, judge, stmts: [], seq: 0, objections: 2, votes: new Map(), crowdVotes: new Map(), scores: Object.fromEntries(ctx.participants.map((p) => [p.id, 0])), order: shuffle(ctx.rng, others) };
    assign(s, ctx); return s;
  },
  action(s, ctx, id, a) {
    if (a.type === 'argue') {
      if (s.phase !== 'plaidoiries') return;
      const role = roleOf(s, id);
      if (!['Accusé', 'Avocat', 'Procureur'].includes(role)) return;
      if (s.stmts.filter((x) => x.by === id).length >= 3) return ctx.toast(id, 'Tu as déjà publié 3 arguments.');
      const text = String(a.text || '').trim().slice(0, 160); if (text.length < 3) return;
      s.stmts.push({ id: ++s.seq, by: id, role, text, struck: false });
    } else if (a.type === 'question' && id === s.judge && s.phase === 'plaidoiries') {
      const text = String(a.text || '').trim().slice(0, 160); if (text) s.stmts.push({ id: ++s.seq, by: id, role: 'Juge', text, struck: false });
    } else if (a.type === 'objection' && id === s.judge && s.objections > 0) {
      const st = s.stmts.find((x) => x.id === a.stmt && !x.struck && x.role !== 'Juge'); if (st) { st.struck = true; s.objections--; ctx.toast(null, '⚖️ Objection retenue !'); }
    } else if (a.type === 'vote' && s.phase === 'deliberation' && roleOf(s, id) === 'Juré') s.votes.set(id, !!a.guilty);
    else if (a.type === 'next' && id === s.judge) s.phaseEnd = ctx.now;
  },
  chat(s, ctx, user, cmd) {
    if (s.phase !== 'deliberation') return;
    if (cmd === 'coupable' || cmd === 'innocent') s.crowdVotes.set(user.id, cmd === 'coupable');
  },
  tick(s, ctx) {
    if (ctx.now < s.phaseEnd) return;
    if (s.phase === 'lecture') { s.phase = 'plaidoiries'; s.phaseEnd = ctx.now + ctx.settings.plaidoirie * 1000; }
    else if (s.phase === 'plaidoiries') { s.phase = 'deliberation'; s.phaseEnd = ctx.now + 25_000; }
    else if (s.phase === 'deliberation') {
      const all = [...s.votes.values(), ...s.crowdVotes.values()];
      const g = all.filter(Boolean).length, i = all.length - g;
      const guilty = g > i; // égalité : le doute profite à l'accusé
      s.lastVerdict = `${guilty ? 'COUPABLE' : 'ACQUITTÉ'} (${g} contre ${i}). La vérité : ${s.truth ? 'coupable' : 'innocent'}.`;
      if (!guilty) { s.scores[s.roles.accuse] += 3; s.scores[s.roles.avocat] += 3; } else s.scores[s.roles.procureur] += 3;
      for (const [id, v] of s.votes) if (v === s.truth) s.scores[id] = (s.scores[id] ?? 0) + 1;
      if (guilty === s.truth) s.scores[s.judge] += 1;
      s.phase = 'verdict'; s.phaseEnd = ctx.now + 12_000;
      ctx.log(`Procès ${s.round} : ${s.lastVerdict}`);
    } else {
      if (s.round >= s.rounds) {
        const max = Math.max(...Object.values(s.scores));
        const winners = Object.keys(s.scores).filter((k) => s.scores[k] === max);
        return ctx.end({ winners, scores: s.scores, label: `Fin des procès : ${winners.map((w) => nameOf(ctx, w)).join(', ')} remporte(nt) l’audience avec ${max} points.` });
      }
      s.round++; assign(s, ctx);
    }
  },
  view(s, ctx, v) {
    const c = CASES[s.caseIdx];
    const role = v.kind === 'player' || v.kind === 'streamer' ? roleOf(s, v.id) : 'Public';
    const w: Widget[] = [];
    w.push(info([`${nameOf(ctx, s.roles.accuse)} est accusé(e) d’${c.charge}.`, `Avocat : ${nameOf(ctx, s.roles.avocat)} · Procureur : ${nameOf(ctx, s.roles.procureur)} · Juge : ${nameOf(ctx, s.judge)}`], `Procès ${s.round}/${s.rounds}`));
    if (role === 'Accusé' || role === 'Avocat') w.push(info([s.truth ? `La vérité : COUPABLE. ${c.guilty}` : `La vérité : INNOCENT. ${c.innocent}`], 'Dossier secret', 'secret'));
    if (role === 'Procureur') w.push(info([s.truth ? c.proofG : c.proofW, 'Attention : si l’accusé est innocent, cette preuve n’est qu’un indice trompeur.'], 'Ta preuve', 'secret'));
    if (s.phase === 'verdict') w.push(info([s.lastVerdict!], 'Verdict', 'good'));
    w.push({ t: 'cards', title: 'Arguments', items: s.stmts.map((x) => ({ title: `${x.role} · ${nameOf(ctx, x.by)}`, text: x.struck ? '— retiré par objection —' : x.text, tag: x.struck ? 'objection' : undefined, action: role === 'Juge' && !x.struck && x.role !== 'Juge' && s.objections > 0 ? { type: 'objection', stmt: x.id } : undefined })) });
    if (s.phase === 'plaidoiries' && ['Accusé', 'Avocat', 'Procureur'].includes(role)) w.push({ t: 'input', label: `Ton argument (${3 - s.stmts.filter((x) => x.by === v.id).length} restant)`, placeholder: 'Mesdames et messieurs les jurés…', action: 'argue', maxLength: 160 });
    if (role === 'Juge') {
      if (s.phase === 'plaidoiries') w.push({ t: 'input', label: 'Question au tribunal', action: 'question', maxLength: 160 });
      w.push({ t: 'buttons', actions: [{ label: s.phase === 'deliberation' ? 'Clore la délibération' : s.phase === 'verdict' ? 'Procès suivant' : 'Passer à la phase suivante', action: { type: 'next' }, style: 'ghost' }], title: `Objections restantes : ${s.objections} (clique un argument)` });
    }
    if (s.phase === 'deliberation') {
      if (role === 'Juré') w.push({ t: 'buttons', title: 'Ton vote', actions: [{ label: 'Coupable', action: { type: 'vote', guilty: true }, style: s.votes.get(v.id) === true ? 'primary' : undefined }, { label: 'Innocent', action: { type: 'vote', guilty: false }, style: s.votes.get(v.id) === false ? 'primary' : undefined }] });
      if (v.kind === 'crowd') w.push({ t: 'buttons', title: 'Vote du jury (foule)', actions: [{ label: 'Coupable', action: { type: 'crowd', cmd: 'coupable' } }, { label: 'Innocent', action: { type: 'crowd', cmd: 'innocent' } }] });
      const all = [...s.votes.values(), ...s.crowdVotes.values()];
      w.push({ t: 'bar', label: `Votes : ${all.filter(Boolean).length} coupable · ${all.filter((x) => !x).length} innocent`, value: all.filter(Boolean).length, max: Math.max(1, all.length), color: '#ef4444' });
    }
    w.push({ t: 'scores', title: 'Points', rows: scoreRows(ctx, s.scores, v.id) });
    const label = { lecture: 'Lecture de l’acte', plaidoiries: 'Plaidoiries', deliberation: 'Délibération du jury', verdict: 'Verdict' }[s.phase];
    return { phase: s.phase, title: `${label} — tu es ${role}`, timer: secondsLeft(s.phaseEnd, ctx.now), widgets: w };
  },
  event(s, ctx, id) {
    if (id === 'prolongation' && s.phase === 'plaidoiries') s.phaseEnd += 30_000;
    if (id === 'temoin') { const c = CASES[s.caseIdx]; s.stmts.push({ id: ++s.seq, by: s.judge, role: 'Témoin', text: s.truth ? c.proofG : c.innocent, struck: false }); }
  },
  leave(s, ctx, id) { s.order = s.order.filter((x) => x !== id); if (Object.values(s.roles).includes(id) && s.order.length >= 3 && s.phase !== 'verdict') { s.round = Math.max(1, s.round); assign(s, ctx); } },
  secrets(s) { const c = CASES[s.caseIdx]; return [s.truth ? c.guilty : c.innocent]; },
};
export default game;
