import type { Game, Ent } from './types.ts';
import { defineMeta, readInput, moveBody, secondsLeft, nameOf, dist, inRect, shuffle, durationSetting, splitAsym } from './lib.ts';

const W = 1000, H = 700;
const STATUES = [{ x: 90, y: 90, w: 80, h: 80 }, { x: 460, y: 60, w: 80, h: 80 }, { x: 830, y: 90, w: 80, h: 80 }, { x: 90, y: 530, w: 80, h: 80 }, { x: 460, y: 560, w: 80, h: 80 }, { x: 830, y: 530, w: 80, h: 80 }];
interface Guest { id: string; npc: boolean; x: number; y: number; r: number; dx: number; dy: number; tx: number; ty: number; alive: boolean; tasks: number[]; done: number; stay: number; }
interface S { guests: Guest[]; hunters: string[]; shots: number; recharge: number; endAt: number; panicUntil: number; log: string[]; misses: number; }

const meta = defineMeta({
  id: 'balmasque', name: 'Bal Masqué', icon: '🎭', color: '#ec4899', genre: 'Cache-cache social, déduction',
  tagline: 'Les viewers se fondent parmi 45 invités. Le streamer a trois balles pour les démasquer.',
  minPlayers: 2, maxPlayers: 30, duration: '4 min', tickMs: 100, realtime: true, streamerRole: 'Chasseur',
  settings: [durationSetting(240, 90, 600), { key: 'npcs', label: 'Nombre d’invités (PNJ)', type: 'number', default: 45, min: 15, max: 90 }],
  events: [{ id: 'valse', label: 'Valse', description: 'Tous les invités se mettent à courir 6 s.', crowd: true }, { id: 'munition', label: 'Munition', description: 'Le chasseur récupère une balle.', crowd: true }],
  controls: ['Invités : se déplacer, toucher ses 3 statues dans l’ordre (rester 1,5 s dessus)', 'Chasseur : cliquer sur un invité pour tirer'],
  docs: {
    principe: 'Un bal où tout le monde porte le même masque. Les joueurs doivent accomplir une tournée de statues sans se faire remarquer parmi des invités contrôlés par l’ordinateur. Le chasseur observe et tire.',
    streamer: 'Repérer les comportements humains (trop direct, trop pressé) et tirer juste : chaque erreur coûte une balle.', viewers: 'Toucher ses 3 statues dans l’ordre en imitant les invités.',
    deroulement: ['Chaque joueur reçoit 3 statues dans un ordre secret.', 'Il faut rester 1,5 s sur une statue pour la valider.', 'Le chasseur a 3 balles, il en récupère une toutes les 40 s.'],
    regles: ['Tirer sur un invité ordinaire gâche la balle et provoque une panique de 3 s.', 'Un joueur touché est éliminé.', 'Les invités ordinaires se promènent aussi vers les statues.'],
    victoire: 'Joueurs : ceux qui terminent leur tournée gagnent. Chasseur : il gagne si moins de la moitié des joueurs termine.', collaboration: 'Plusieurs chasseurs (balles partagées) ou co-streamers cachés parmi les invités.',
    astuces: ['Commentez vos soupçons à voix haute pour mettre la pression.', 'Les joueurs : ne marchez jamais en ligne droite.'], technique: 'Le chasseur et l’écran public ne reçoivent aucune information qui distingue un joueur d’un invité.',
  },
  tutorial: [{ icon: '🎭', title: 'Fonds-toi', text: 'Tu ressembles aux invités. Bouge comme eux.' }, { icon: '🗿', title: 'Tes statues', text: 'Touche tes 3 statues dans l’ordre (1,5 s sur chacune).' }, { icon: '🎯', title: 'Le chasseur tire', text: 'S’il te touche, tu es éliminé.' }],
});

function newTarget(g: Guest, rng: () => number) { if (rng() < 0.4) { const st = STATUES[Math.floor(rng() * 6)]; g.tx = st.x + st.w / 2; g.ty = st.y + st.h / 2; } else { g.tx = 40 + rng() * (W - 80); g.ty = 40 + rng() * (H - 80); } }

const game: Game<S> = {
  meta,
  setup(ctx) {
    const { boss, others } = splitAsym(ctx, 'with');
    const guests: Guest[] = [];
    for (let i = 0; i < ctx.settings.npcs; i++) { const g: Guest = { id: 'npc' + i, npc: true, x: 60 + ctx.rng() * (W - 120), y: 60 + ctx.rng() * (H - 120), r: 11, dx: 0, dy: 0, tx: 0, ty: 0, alive: true, tasks: [], done: 0, stay: 0 }; newTarget(g, ctx.rng); guests.push(g); }
    for (const p of others) guests.push({ id: p.id, npc: false, x: 60 + ctx.rng() * (W - 120), y: 60 + ctx.rng() * (H - 120), r: 11, dx: 0, dy: 0, tx: 0, ty: 0, alive: true, tasks: shuffle(ctx.rng, [0, 1, 2, 3, 4, 5]).slice(0, 3), done: 0, stay: 0 });
    return { guests: shuffle(ctx.rng, guests), hunters: boss.map((b) => b.id), shots: 3, recharge: 40_000, endAt: ctx.settings.duration * 1000, panicUntil: 0, log: [], misses: 0 };
  },
  action(s, ctx, id, a) {
    const g = s.guests.find((x) => x.id === id && !x.npc);
    if (g && g.alive && a.type === 'input') { const i = readInput(a); g.dx = i.dx; g.dy = i.dy; return; }
    if (s.hunters.includes(id) && a.type === 'click' && s.shots > 0) {
      const target = s.guests.filter((x) => x.alive && dist(x, { x: a.x, y: a.y }) < 30).sort((p, q) => dist(p, a as any) - dist(q, a as any))[0];
      if (!target) return;
      s.shots--;
      if (target.npc) { target.alive = false; s.misses++; s.panicUntil = ctx.now + 3000; s.log.unshift('🎯 Raté : un invité innocent…'); ctx.toast(null, '😱 Un invité innocent est touché ! Panique !'); }
      else { target.alive = false; s.log.unshift(`🎯 ${nameOf(ctx, target.id)} est démasqué !`); ctx.toast(null, `🎯 ${nameOf(ctx, target.id)} est démasqué !`); }
    }
  },
  tick(s, ctx, dt) {
    if (ctx.now >= s.recharge) { s.shots = Math.min(3, s.shots + 1); s.recharge = ctx.now + 40_000; }
    const panic = s.panicUntil > ctx.now;
    for (const g of s.guests) {
      if (!g.alive) continue;
      if (g.npc) {
        if (dist(g, { x: g.tx, y: g.ty }) < 12 || ctx.rng() < 0.004) newTarget(g, ctx.rng);
        const dx = g.tx - g.x, dy = g.ty - g.y; const l = Math.hypot(dx, dy) || 1;
        const sp = panic ? 140 : 55 + (g.id.length % 3) * 8;
        moveBody(g, dx / l, dy / l, sp, dt, [], W, H);
      } else {
        moveBody(g, g.dx, g.dy, panic ? 140 : 66, dt, [], W, H);
        if (g.done < 3 && inRect(g, STATUES[g.tasks[g.done]])) { g.stay += dt; if (g.stay >= 1.5) { g.done++; g.stay = 0; ctx.toast(g.id, g.done === 3 ? '✅ Tournée terminée : reste discret jusqu’à la fin !' : `✅ Statue ${g.done}/3 validée`); } }
        else g.stay = 0;
      }
    }
    const players = s.guests.filter((g) => !g.npc);
    const alive = players.filter((g) => g.alive);
    const unfinished = alive.filter((g) => g.done < 3);
    if (ctx.now >= s.endAt || !unfinished.length) {
      const done = players.filter((g) => g.done >= 3 && g.alive);
      const hunterWins = done.length < Math.ceil(players.length / 2);
      const scores = Object.fromEntries([...players.map((g) => [g.id, g.done * 10 + (g.alive ? 10 : 0)]), ...s.hunters.map((h) => [h, (players.length - done.length) * 10 - s.misses * 5])]);
      ctx.end({ winners: hunterWins ? s.hunters : done.map((g) => g.id), scores, label: hunterWins ? `Le chasseur l’emporte : seuls ${done.length}/${players.length} joueurs ont fini leur tournée.` : `${done.length}/${players.length} joueurs ont terminé leur tournée sans être démasqués !` });
    }
  },
  view(s, ctx, v) {
    const me = s.guests.find((g) => g.id === v.id);
    const hunter = s.hunters.includes(v.id);
    const ents: Ent[] = s.guests.map((g, i) => ({ g, i })).filter(({ g }) => g.alive).map(({ g, i }) => ({ id: 'g' + i, x: g.x, y: g.y, r: g.r, c: '#f9a8d4', sprite: 'guest', me: g.id === v.id, ring: g.id === v.id ? '#fff' : undefined }));
    for (const st of STATUES) ents.push({ x: st.x + st.w / 2, y: st.y + st.h / 2, r: 16, c: '#d6d3d1', sprite: 'statue' });
    const zones = STATUES.map((st, i) => ({ ...st, c: me && me.done < 3 && me.tasks[me.done] === i ? '#facc1566' : '#ffffff12', label: `statue ${i + 1}` }));
    const players = s.guests.filter((g) => !g.npc);
    const w: any[] = [{ t: 'arena', w: W, h: H, ents, zones, bg: '#1f1020', theme: 'ballroom', move: !!me?.alive, click: hunter ? 'click' : undefined }];
    if (me) w.push({ t: 'info', title: 'Ta tournée secrète', tone: 'secret', lines: [me.alive ? me.done >= 3 ? 'Tournée terminée ! Reste discret.' : `Prochaine statue : ${me.tasks[me.done] + 1} (en jaune). Progression ${me.done}/3.` : 'Tu as été démasqué.'] });
    if (hunter) w.push({ t: 'info', title: 'Chasseur', lines: [`Balles : ${'🔴'.repeat(s.shots)}${'⚪'.repeat(3 - s.shots)} — recharge dans ${Math.ceil((s.recharge - ctx.now) / 1000)} s`, 'Clique sur un invité pour tirer.'] });
    w.push({ t: 'scores', title: 'Bal', rows: [{ name: 'Joueurs encore masqués', value: players.filter((g) => g.alive).length }, { name: 'Joueurs démasqués', value: players.filter((g) => !g.alive).length }, { name: 'Invités innocents touchés', value: s.misses }] });
    w.push({ t: 'log', lines: s.log.slice(0, 6) });
    return { phase: 'bal', title: hunter ? 'Démasque les joueurs' : me ? 'Fonds-toi dans la foule' : 'Bal Masqué', timer: secondsLeft(s.endAt, ctx.now), banner: s.panicUntil > ctx.now ? '😱 PANIQUE' : undefined, widgets: w };
  },
  event(s, ctx, id) { if (id === 'valse') s.panicUntil = ctx.now + 6000; if (id === 'munition') s.shots = Math.min(3, s.shots + 1); },
  leave(s, ctx, id) { const g = s.guests.find((x) => x.id === id); if (g) { g.npc = true; newTarget(g, ctx.rng); } },
  secrets() { return ['Ta tournée secrète']; },
};
export default game;
