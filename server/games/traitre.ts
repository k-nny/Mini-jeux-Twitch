import type { Game, Widget } from './types.ts';
import { defineMeta, shuffle, nameOf, secondsLeft, info, streamers } from './lib.ts';

const ROOMS = ['Hall des statues', 'Crypte humide', 'Bibliothèque oubliée', 'Pont suspendu', 'Salle des miroirs', 'Forge éteinte', 'Jardin pétrifié', 'Salle du trône', 'Observatoire', 'Cuisines hantées'];
interface S { room: number; rooms: number; phase: 'conseil' | 'choix' | 'resultat'; phaseEnd: number; safe: number; visions: Map<string, number>; advice: Map<string, { door: number; text: string }>; advisors: string[]; traitors: Set<string>; silenced: Map<string, number>; removed: Set<string>; lives: number; explorer: string; lastAccuse: number; log: string[]; last: string; }

const meta = defineMeta({
  id: 'traitre', name: 'Le Traître du Chat', icon: '🐍', color: '#4d7c0f', genre: 'Méta-bluff',
  tagline: 'Des conseillers guident le streamer porte après porte. Certains mentent.',
  minPlayers: 3, maxPlayers: 20, duration: '6 min', streamerRole: 'Explorateur qui doit démasquer les traîtres',
  adaptation: 'Version autonome : l’étude prévoyait une couche par-dessus n’importe quel jeu. Sans connexion aux autres jeux, le streamer explore ici un donjon de portes intégré.',
  settings: [{ key: 'rooms', label: 'Salles à traverser', type: 'number', default: 8, min: 4, max: 15 }, { key: 'lives', label: 'Vies de l’explorateur', type: 'number', default: 3, min: 1, max: 6 }, { key: 'accuracy', label: 'Fiabilité des visions loyales (%)', type: 'number', default: 75, min: 50, max: 100 }],
  events: [{ id: 'eclaircie', label: 'Éclaircie', description: 'Une mauvaise porte est révélée à tous.', crowd: true }, { id: 'confusion', label: 'Confusion', description: 'Les conseils déjà donnés sont effacés.', crowd: true }],
  controls: ['Conseillers : recommander une porte, ajouter un argument', 'Explorateur : choisir une porte, accuser un conseiller (toutes les 3 salles)'],
  docs: {
    principe: 'Le streamer traverse un donjon : à chaque salle, trois portes, une seule est sûre. Les conseillers (viewers) ont des visions. Les loyaux se trompent parfois ; les traîtres savent toujours… et mentent.',
    streamer: 'Arriver au bout avec au moins une vie, en démasquant les traîtres.', viewers: 'Loyal : guider l’explorateur. Traître (secret) : le perdre sans se faire repérer.',
    deroulement: ['Conseil (20 s) : chaque conseiller recommande une porte et peut argumenter.', 'Choix (15 s) : l’explorateur ouvre une porte.', 'Résultat : porte sûre, ou piège (−1 vie).', 'Toutes les 3 salles, l’explorateur peut accuser un conseiller.'],
    regles: ['Vision loyale : juste 3 fois sur 4 (réglable).', 'Accusation juste : le traître est retiré et l’explorateur regagne une vie.', 'Accusation fausse : le conseiller loyal est réduit au silence pour 2 salles.'],
    victoire: 'Explorateur et loyaux : sortir du donjon avec au moins une vie. Traîtres : l’explorateur perd toutes ses vies.', collaboration: 'Les co-streamers peuvent être conseillers… ou traîtres potentiels.',
    astuces: ['Lisez les arguments à voix haute, avec le pseudo.', 'Notez qui s’est trompé avant d’accuser.'], technique: 'Les visions et les rôles sont privés ; l’écran public ne montre que les recommandations.',
  },
  tutorial: [{ icon: '👁️', title: 'Ta vision', text: 'Tu vois quelle porte semble sûre.' }, { icon: '🗣️', title: 'Conseille', text: 'Recommande une porte au streamer.' }, { icon: '🐍', title: 'Traîtres', text: 'Certains conseillers mentent. Peut-être toi ?' }],
});

function newRoom(s: S, ctx: any) {
  s.safe = Math.floor(ctx.rng() * 3); s.advice.clear(); s.phase = 'conseil'; s.phaseEnd = ctx.now + 20_000;
  for (const a of s.advisors) { if (s.traitors.has(a)) s.visions.set(a, s.safe); else s.visions.set(a, ctx.rng() < ctx.settings.accuracy / 100 ? s.safe : (s.safe + 1 + Math.floor(ctx.rng() * 2)) % 3); }
  for (const [id, n] of s.silenced) if (n > 0) s.silenced.set(id, n - 1);
  (s as any).revealed = undefined;
}

const game: Game<S> = {
  meta,
  setup(ctx) {
    const explorer = streamers(ctx)[0]?.id ?? ctx.participants[0].id;
    const advisors = shuffle(ctx.rng, ctx.participants.filter((p) => p.id !== explorer).map((p) => p.id));
    const s: S = { room: 1, rooms: ctx.settings.rooms, phase: 'conseil', phaseEnd: 0, safe: 0, visions: new Map(), advice: new Map(), advisors, traitors: new Set(advisors.slice(0, Math.max(1, Math.floor(advisors.length / 4)))), silenced: new Map(), removed: new Set(), lives: ctx.settings.lives, explorer, lastAccuse: -10, log: [], last: '' };
    newRoom(s, ctx); return s;
  },
  action(s, ctx, id, a) {
    const adv = s.advisors.includes(id) && !s.removed.has(id) && !(s.silenced.get(id) ?? 0);
    if (adv && a.type === 'advise' && s.phase !== 'resultat' && a.door >= 0 && a.door < 3) s.advice.set(id, { door: a.door, text: s.advice.get(id)?.text ?? '' });
    if (adv && a.type === 'argue' && s.phase !== 'resultat') { const prev = s.advice.get(id); if (prev) prev.text = String(a.text).slice(0, 100); else ctx.toast(id, 'Choisis d’abord une porte.'); }
    if (id !== s.explorer) return;
    if (a.type === 'open' && s.phase !== 'resultat' && a.door >= 0 && a.door < 3) {
      const ok = a.door === s.safe; if (!ok) s.lives--;
      s.last = ok ? `Porte ${a.door + 1} : sûre !` : `Porte ${a.door + 1} : PIÈGE ! (la bonne était la ${s.safe + 1})`;
      s.log.unshift(`${ROOMS[(s.room - 1) % ROOMS.length]} — ${s.last}`);
      s.phase = 'resultat'; s.phaseEnd = ctx.now + 5000;
    }
    if (a.type === 'accuse' && s.room - s.lastAccuse >= 3 && s.advisors.includes(a.target) && !s.removed.has(a.target)) {
      s.lastAccuse = s.room;
      if (s.traitors.has(a.target)) { s.removed.add(a.target); s.lives++; ctx.toast(null, `🐍 ${nameOf(ctx, a.target)} était un traître ! +1 vie.`); s.log.unshift(`Traître démasqué : ${nameOf(ctx, a.target)}`); }
      else { s.silenced.set(a.target, 2); ctx.toast(null, `😶 ${nameOf(ctx, a.target)} était loyal… réduit au silence 2 salles.`); s.log.unshift(`Fausse accusation contre ${nameOf(ctx, a.target)}`); }
    }
  },
  tick(s, ctx) {
    if (ctx.now < s.phaseEnd) return;
    const done = (win: boolean) => { const w = win ? [s.explorer, ...s.advisors.filter((a) => !s.traitors.has(a))] : [...s.traitors]; ctx.end({ winners: w, scores: Object.fromEntries(ctx.participants.map((p) => [p.id, w.includes(p.id) ? 10 + s.lives : 0])), label: `${win ? `L’explorateur sort du donjon avec ${s.lives} vie(s) !` : 'L’explorateur succombe dans le donjon.'} Traîtres : ${[...s.traitors].map((x) => nameOf(ctx, x)).join(', ')}.` }); };
    if (s.phase === 'conseil') { s.phase = 'choix'; s.phaseEnd = ctx.now + 15_000; return; }
    if (s.phase === 'choix') { this.action!(s, ctx, s.explorer, { type: 'open', door: Math.floor(ctx.rng() * 3) }); return; }
    if (s.lives <= 0) return done(false);
    if (s.room >= s.rooms) return done(true);
    s.room++; newRoom(s, ctx);
  },
  view(s, ctx, v) {
    const isExp = v.id === s.explorer; const isAdv = s.advisors.includes(v.id);
    const w: Widget[] = [{ t: 'track', cells: s.rooms, marks: [{ pos: s.room - 1, label: '🧭' }] }, info([`❤️ ${s.lives} vie(s) · Salle ${s.room}/${s.rooms} : ${ROOMS[(s.room - 1) % ROOMS.length]}`])];
    const counts = [0, 0, 0]; for (const a of s.advice.values()) counts[a.door]++;
    w.push({ t: 'cards', title: 'Trois portes', items: [0, 1, 2].map((d) => ({ title: `Porte ${d + 1}`, text: `${counts[d]} conseil(s)${(s as any).revealed === d ? ' — révélée : piège' : ''}`, tag: s.phase === 'resultat' && d === s.safe ? 'sûre' : undefined, action: isExp && s.phase !== 'resultat' ? { type: 'open', door: d } : isAdv && s.phase !== 'resultat' ? { type: 'advise', door: d } : undefined })) });
    if (isAdv) {
      if (s.removed.has(v.id)) w.push(info(['Tu as été démasqué et retiré.'], undefined, 'bad'));
      else {
        w.push(info([`Ta vision : la porte ${s.visions.get(v.id)! + 1} semble sûre.`, s.traitors.has(v.id) ? 'Tu es TRAÎTRE : ta vision est exacte. Fais choisir une autre porte.' : 'Tu es loyal. Ta vision peut se tromper.'], 'Secret', 'secret'));
        if (s.silenced.get(v.id)) w.push(info([`Réduit au silence encore ${s.silenced.get(v.id)} salle(s).`], undefined, 'warn'));
        else if (s.phase !== 'resultat') w.push({ t: 'input', label: 'Ton argument (après avoir choisi une porte)', action: 'argue', maxLength: 100 });
      }
    }
    w.push({ t: 'cards', title: 'Conseils', items: [...s.advice].map(([id, a]) => ({ title: `${nameOf(ctx, id)} → porte ${a.door + 1}`, text: a.text || '—' })) });
    if (isExp) w.push({ t: 'buttons', title: s.room - s.lastAccuse >= 3 ? 'Accuser un conseiller' : `Prochaine accusation à la salle ${s.lastAccuse + 3}`, actions: s.advisors.filter((a) => !s.removed.has(a)).map((a) => ({ label: nameOf(ctx, a), action: { type: 'accuse', target: a }, disabled: s.room - s.lastAccuse < 3, style: 'danger' as const })) });
    if (s.phase === 'resultat') w.push(info([s.last], undefined, s.last.includes('PIÈGE') ? 'bad' : 'good'));
    w.push({ t: 'log', lines: s.log.slice(0, 6) });
    return { phase: s.phase, title: { conseil: 'Les conseillers parlent', choix: 'L’explorateur choisit', resultat: 'Résultat' }[s.phase], timer: secondsLeft(s.phaseEnd, ctx.now), widgets: w };
  },
  event(s, ctx, id) { if (id === 'eclaircie') (s as any).revealed = (s.safe + 1 + Math.floor(ctx.rng() * 2)) % 3; if (id === 'confusion') s.advice.clear(); },
  leave(s, ctx, id) { s.removed.add(id); },
  secrets() { return ['Ta vision', 'TRAÎTRE']; },
};
export default game;
