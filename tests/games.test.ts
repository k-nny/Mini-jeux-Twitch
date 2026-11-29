// Tests des 32 jeux : contrat commun (rôles, vues, fin de partie) + mécaniques essentielles de chacun.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { GAMES } from '../server/games/index.ts';
import { sim } from './harness.ts';
import { priceYes } from '../server/games/marche.ts';
import { DICT } from '../server/games/derniermot.ts';
import { pathLen } from '../server/games/labyrinthe.ts';

const WIDGETS = new Set(['info', 'scores', 'buttons', 'input', 'arena', 'grid', 'bar', 'log', 'cards', 'track', 'rhythm']);
const MAX_MS: Record<string, number> = { oracle: 900_000, marche: 500_000, menteur: 400_000, proces: 600_000, colonie: 400_000, convoi: 400_000, royaume: 400_000, mutinerie: 900_000, traitre: 600_000, encheres: 400_000, expedition: 900_000, synchro: 400_000, oie: 900_000, derniermot: 900_000 };

describe('Contrat commun des 32 jeux', () => {
  test('32 jeux distincts avec documentation complète et tutoriel', () => {
    assert.equal(GAMES.length, 32);
    assert.equal(new Set(GAMES.map((g) => g.meta.id)).size, 32);
    for (const g of GAMES) {
      const d = g.meta.docs;
      for (const k of ['principe', 'streamer', 'viewers', 'victoire', 'collaboration', 'technique'] as const) assert.ok(d[k].length > 20, `${g.meta.id}.${k}`);
      assert.ok(d.deroulement.length >= 2 && d.regles.length >= 2 && d.astuces.length >= 1, g.meta.id);
      assert.ok(g.meta.tutorial.length >= 2, g.meta.id + ' tutoriel');
      assert.ok(g.meta.controls.length >= 1, g.meta.id + ' commandes');
      assert.ok(g.meta.minPlayers <= g.meta.maxPlayers);
    }
  });
  for (const g of GAMES) {
    test(`${g.meta.id} : vues valides pour chaque rôle et partie qui se termine`, () => {
      const n = Math.max(g.meta.minPlayers, Math.min(6, g.meta.maxPlayers));
      const h = sim(g, { n });
      for (const id of h.ids) { const v = h.view(id === h.streamer ? 'streamer' : 'player', id); assert.ok(Array.isArray(v.widgets) && v.widgets.length > 0); for (const w of v.widgets) assert.ok(WIDGETS.has(w.t), `${g.meta.id} widget ${w.t}`); }
      for (const k of ['public', 'crowd', 'mod'] as const) assert.ok(h.view(k, k === 'crowd' ? 'v:999' : '').widgets.length > 0);
      const r = h.randomPlay(MAX_MS[g.meta.id] ?? (g.meta.settings.find((s) => s.key === 'duration')?.default as number ?? 300) * 1000 + 60_000);
      assert.ok(r, `${g.meta.id} doit se terminer`);
      for (const w of r!.winners) assert.ok(h.ids.includes(w), `${g.meta.id} gagnant inconnu ${w}`);
      assert.ok(r!.label.length > 5);
      for (const k of Object.keys(r!.scores)) assert.ok(h.ids.includes(k), `${g.meta.id} score inconnu ${k}`);
    });
    test(`${g.meta.id} : la vue publique ne contient aucune information secrète`, () => {
      const h = sim(g, { n: Math.max(g.meta.minPlayers, Math.min(8, g.meta.maxPlayers)) });
      for (let i = 0; i < 40; i++) {
        h.tick(500);
        if (h.result) break;
        const secrets = g.secrets?.(h.s) ?? [];
        for (const k of ['public', 'crowd'] as const) { const txt = JSON.stringify(h.view(k, 'v:999')); for (const sec of secrets) assert.ok(!txt.includes(sec), `${g.meta.id} fuite « ${sec} » dans la vue ${k}`); }
      }
    });
  }
});

describe('Mécaniques essentielles', () => {
  test('effraction : prendre, déposer, menotter, libérer, victoire au quota', () => {
    const h = sim('effraction', { n: 3 }); const s: any = h.s; const t = s.thieves.get('v:1'); const t2 = s.thieves.get('v:2'); const g = s.guards.get(h.streamer);
    g.x = 1100; g.y = 700;
    s.loot.push({ id: 999, x: t.x, y: t.y, v: 3 }); h.act('v:1', { type: 'take' }); assert.equal(t.carry, 3);
    t.x = 25; t.y = 400; h.tick(); assert.equal(s.banked, 3); assert.equal(t.carry, 0);
    g.x = t2.x; g.y = t2.y; h.tick(); assert.equal(t2.state, 'cuffed');
    g.x = 1100; g.y = 700; t.x = t2.x + 10; t.y = t2.y; h.tick(3200); assert.equal(t2.state, 'free', 'libéré après 3 s');
    s.banked = s.quota; h.tick(); assert.ok(h.result!.winners.includes('v:1'));
  });
  test('effraction : un cambrioleur hors de vue n’apparaît pas à l’écran public', () => {
    const h = sim('effraction', { n: 2 }); const s: any = h.s; const t = s.thieves.get('v:1'); const g = s.guards.get(h.streamer);
    g.x = 1100; g.y = 700; t.x = 200; t.y = 300; h.tick();
    const pub = h.view('public'); const arena: any = pub.widgets.find((w) => w.t === 'arena');
    assert.ok(!arena.ents.some((e: any) => e.label?.startsWith('Viewer1')));
    const priv: any = h.view('streamer', h.streamer).widgets.find((w) => w.t === 'arena');
    assert.ok(!priv.ents.some((e: any) => e.id === 'v:1'), 'le Gardien ne voit pas non plus un voleur caché');
  });
  test('proces : le jury décide et la vérité rapporte des points', () => {
    const h = sim('proces', { n: 6, settings: { rounds: 1 } }); const s: any = h.s;
    h.tick(15_100); assert.equal(s.phase, 'plaidoiries');
    h.act(s.roles.procureur, { type: 'argue', text: 'Il est coupable, regardez ses mains.' }); assert.equal(s.stmts.length, 1);
    h.act(h.streamer, { type: 'objection', stmt: s.stmts[0].id }); assert.ok(s.stmts[0].struck);
    h.act(h.streamer, { type: 'next' }); h.tick(); assert.equal(s.phase, 'deliberation');
    const jurors = h.ids.filter((id) => ![s.roles.accuse, s.roles.avocat, s.roles.procureur, s.judge].includes(id));
    for (const j of jurors) h.act(j, { type: 'vote', guilty: true }); h.chat('tw:a', 'coupable');
    h.tick(25_100); assert.equal(s.scores[s.roles.procureur], 3); for (const j of jurors) assert.equal(s.scores[j], s.truth ? 1 : 0);
  });
  test('siege : construire coûte de l’or, une unité au château retire des PV, château à 0 = victoire attaquants', () => {
    const h = sim('siege', { n: 3 }); const s: any = h.s; const gold = s.gold;
    h.act(h.streamer, { type: 'build', slot: 0, kind: 'canon' }); assert.equal(s.gold, gold - 100); assert.equal(s.towers.length, 1);
    h.act('v:1', { type: 'pick', kind: 'tank', lane: 2 }); h.tick(15_100); assert.equal(s.phase, 'assaut');
    s.hp = 1; s.units.push({ id: 1, kind: 'tank', lane: 2, x: 61, hp: 500, max: 500, owner: 'v:1', slowUntil: 0 }); h.tick(300);
    assert.ok(h.result!.winners.includes('v:1'));
  });
  test('labyrinthe : un mur qui fermerait le chemin est refusé ; atteindre la sortie fait gagner', () => {
    const h = sim('labyrinthe', { n: 2 }); const s: any = h.s; const W = 21;
    s.walls.fill(1); for (let x = 1; x < 20; x++) s.walls[W + x] = 0; for (let y = 1; y < 12; y++) s.walls[y * W + 19] = 0; s.exit = 11 * W + 19;
    h.act('v:1', { type: 'cell', i: W + 5 }); assert.equal(s.walls[W + 5], 0, 'mur refusé'); assert.ok(pathLen(s.walls, W + 1, s.exit) > 0);
    const r = s.runners[0]; r.x = 19; r.y = 10; h.act(h.streamer, { type: 'move', dir: 'down' }); assert.ok(h.result!.winners.includes(h.streamer));
  });
  test('traitre : le traître voit la bonne porte, accusation juste = +1 vie, mauvaise porte = −1 vie', () => {
    const h = sim('traitre', { n: 5 }); const s: any = h.s; const tr = [...s.traitors][0];
    assert.equal(s.visions.get(tr), s.safe);
    const lives = s.lives; h.act(h.streamer, { type: 'open', door: (s.safe + 1) % 3 }); assert.equal(s.lives, lives - 1);
    s.room = 4; s.lastAccuse = 0; h.act(h.streamer, { type: 'accuse', target: tr }); assert.ok(s.removed.has(tr)); assert.equal(s.lives, lives);
  });
  test('balmasque : tirer un invité gâche une balle, tirer un joueur l’élimine', () => {
    const h = sim('balmasque', { n: 3, settings: { npcs: 15 } }); const s: any = h.s;
    const npc = s.guests.find((g: any) => g.npc); const pl = s.guests.find((g: any) => g.id === 'v:1');
    for (const g of s.guests) if (g !== npc && g !== pl) { g.x = 5; g.y = 5; }
    npc.x = 300; npc.y = 300; pl.x = 700; pl.y = 500;
    h.act(h.streamer, { type: 'click', x: 300, y: 300 }); assert.equal(s.shots, 2); assert.equal(npc.alive, false);
    h.act(h.streamer, { type: 'click', x: 700, y: 500 }); assert.equal(pl.alive, false);
    const v: any = h.view('streamer', h.streamer).widgets[0]; const guests = v.ents.filter((e: any) => e.sprite === 'guest'); assert.ok(guests.length > 2 && guests.every((e: any) => /^g\d+$/.test(e.id) && e.c === '#f9a8d4' && !e.label), 'joueurs indiscernables pour le chasseur (identifiants anonymes)');
  });
  test('fresque : on peint seulement sa moitié, la majorité exclut', () => {
    const h = sim('fresque', { n: 7 }); const s: any = h.s; const left = [...s.teams].filter(([, t]: any) => t === 0).map(([id]: any) => id);
    h.act(left[0], { type: 'color', i: 4 }); h.act(left[0], { type: 'cell', i: 20 }); assert.notEqual(s.grid[20], 4, 'moitié droite interdite');
    h.act(left[0], { type: 'cell', i: 3 }); assert.equal(s.grid[3], 4);
    const target = left[1]; for (const id of left.filter((x: string) => x !== target)) h.act(id, { type: 'accuse', target }); assert.ok(s.out.has(target));
  });
  test('guerre : équipes par communauté, attaque adjacente seulement, capitale prise = équipe éliminée', () => {
    const h = sim('guerre', { n: 4, streamers: 2, communities: ['a', 'b', 'a', 'b'] }); const s: any = h.s;
    assert.equal(s.teams.length, 2); assert.equal(s.teamOf.get('v:2'), 0);
    const cap = s.teams[1].capital; h.act('v:2', { type: 'cell', i: cap }); assert.equal(s.power[cap], 5, 'non adjacent : refusé');
    s.owner[cap - 1] = 0; s.power[cap] = 1; s.cd.clear(); h.act('v:2', { type: 'cell', i: cap }); assert.equal(s.teams[1].alive, false);
    h.tick(); assert.ok(h.result!.winners.includes('v:2'));
  });
  test('ascension : la lave élimine, l’arrivée classe', () => {
    const h = sim('ascension', { n: 3 }); const s: any = h.s; const a = s.players.get('v:1'), b = s.players.get('v:2');
    s.players.get(h.streamer).y = 1500; a.y = 100; h.tick(); assert.equal(a.state, 'done'); s.lava = b.y; h.tick(); assert.equal(b.state, 'out');
    h.act('v:2', { type: 'trap', kind: 'ressort' }); assert.equal(s.traps.length, 1);
  });
  test('mutinerie : un sabotage fait échouer, la planche élimine', () => {
    const h = sim('mutinerie', { n: 7 }); const s: any = h.s; const mut = [...s.mutins][0];
    h.act(h.streamer, { type: 'island', i: 0 }); h.act(h.streamer, { type: 'toggle', target: mut }); h.act(h.streamer, { type: 'toggle', target: s.crew.find((c: string) => !s.mutins.has(c)) }); h.act(h.streamer, { type: 'launch' });
    h.act(mut, { type: 'play', help: false }); for (const t of s.team) if (t !== mut) h.act(t, { type: 'play', help: true }); h.tick(); assert.equal(s.fails, 1);
    for (const c of s.crew) h.act(c, { type: 'vote', target: c === mut ? s.crew.find((x: string) => x !== mut) : mut }); h.tick(25_100); assert.ok(s.overboard.has(mut));
  });
  test('possession : le possesseur pilote le personnage et peut être démasqué', () => {
    const h = sim('possession', { n: 4, settings: { every: 8, length: 3 } }); const s: any = h.s;
    h.tick(8100); const p = s.possessor; assert.ok(p);
    const x0 = s.body.x; h.act(p, { type: 'input', dx: 1, dy: 0 }); h.act(h.streamer, { type: 'input', dx: -1, dy: 0 }); h.tick(500); assert.ok(s.body.x > x0, 'le possesseur contrôle');
    h.tick(3000); h.act(h.streamer, { type: 'accuse', target: p }); assert.equal(s.guessed, 1);
  });
  test('royaume : la loi votée s’applique, le veto prend la suivante, peuple à 0 = révolution', () => {
    const h = sim('royaume', { n: 4 }); const s: any = h.s;
    s.nextEvent = 7; // complot déjoué (ordre +1)
    for (const c of [...s.factions.keys()]) h.act(c, { type: 'vote', i: 0 });
    const law = s.laws[0]; h.act(h.streamer, { type: 'veto' }); const second = s.laws[1];
    h.tick(20_100); assert.ok(s.log[0].includes('après veto'));
    void law; void second;
    s.stats.peuple = 0; s.phase = 'vote'; s.phaseEnd = h.ctx.now; s.stats.peuple = 0; s.laws = [7, 7, 7]; s.vetoUsed = false; s.nextEvent = 5; h.tick();
    assert.ok(h.result!.label.includes('Révolution') || h.result!.label.includes('Effondrement'));
  });
  test('oracle : indice contenant le mot refusé, bonne réponse = points', () => {
    const h = sim('oracle', { n: 3 }); const s: any = h.s; s.words[0] = 'dragon';
    h.act(h.streamer, { type: 'clue', text: 'dragonnet' }); assert.equal(s.phase, 'indice');
    h.act(h.streamer, { type: 'clue', text: 'feu' }); assert.equal(s.phase, 'devine');
    h.act('v:1', { type: 'guess', text: 'Dragon' }); assert.equal(s.scores['v:1'], 5); assert.equal(s.scores[h.streamer], 2);
  });
  test('sumo : sortir du ring élimine, le dernier gagne', () => {
    const h = sim('sumo', { n: 2 }); const s: any = h.s; const b = s.players.get('v:1'); b.x = 1000; h.tick(); assert.equal(b.alive, false); assert.ok(h.result!.winners.includes(h.streamer));
  });
  test('menteur : le mensonge inverse une affirmation et les bons paris doublent', () => {
    const h = sim('menteur', { n: 3 }); const s: any = h.s;
    h.act(h.streamer, { type: 'lie', i: 1 }); assert.equal(s.phase, 'paris');
    h.act('v:1', { type: 'bet', i: 1, amount: 50 }); h.act('v:2', { type: 'bet', i: 0, amount: 50 });
    h.tick(25_100); assert.equal(s.coins.get('v:1'), 150); assert.equal(s.coins.get('v:2'), 50);
  });
  test('tempete : l’éclair frappe après le délai, l’abri protège du froid', () => {
    const h = sim('tempete', { n: 3 }); const s: any = h.s; const a = s.surv.get('v:1'), b = s.surv.get('v:2');
    s.energy = 100; a.x = 500; a.y = 300; h.act(h.streamer, { type: 'click', x: 500, y: 300 }); assert.equal(a.hp, 100); h.tick(1600); assert.ok(a.hp <= 55);
    b.x = 190; b.y = 175; b.heat = 50; a.x = 600; a.y = 400; a.heat = 50; h.tick(2000); assert.ok(b.heat > 50 && a.heat < 50);
  });
  test('marche : acheter OUI fait monter le prix, la résolution paie 100 par action', () => {
    const h = sim('marche', { n: 3 }); const s: any = h.s;
    h.act(h.streamer, { type: 'propose', text: 'Je gagne la manche' }); const p = s.props[0];
    const before = priceYes(p.y, p.n); h.act('v:1', { type: 'buy', prop: p.id, yes: true, qty: 5 }); assert.ok(priceYes(p.y, p.n) > before);
    const cash = s.cash.get('v:1'); h.act(h.streamer, { type: 'resolve', prop: p.id, yes: true }); assert.equal(s.cash.get('v:1'), cash + 500);
  });
  test('quiz : élimination réelle', async () => {
    const { QUESTIONS } = await import('../server/games/quiz.ts');
    const h = sim('quiz', { n: 4 }); const s: any = h.s; const good = QUESTIONS[s.order[0]][5];
    h.act('v:1', { type: 'answer', i: good }); h.act('v:2', { type: 'answer', i: (good + 1) % 4 }); h.act('v:3', { type: 'answer', i: good });
    h.tick(12_100); assert.ok(!s.alive.has('v:2') && s.alive.has('v:1'));
    h.tick(4100); const good2 = QUESTIONS[s.order[1]][5]; h.act('v:1', { type: 'answer', i: (good2 + 1) % 4 }); h.act('v:3', { type: 'answer', i: (good2 + 1) % 4 });
    h.tick(12_100); assert.equal(s.alive.size, 2, 'tout le monde faux : personne ne sort');
  });
  test('prophunt : tirer un décor coûte 5 PV, tirer un joueur l’élimine', () => {
    const h = sim('prophunt', { n: 3 }); const s: any = h.s; const hu = s.hunters.get(h.streamer);
    const d = s.props.find((p: any) => !p.player); for (const p of s.props) if (p !== d) { p.x = 1080; p.y = 740; } d.x = hu.x + 50; d.y = hu.y;
    h.act(h.streamer, { type: 'click', x: d.x, y: d.y }); assert.equal(hu.hp, 95);
    const pl = s.props.find((p: any) => p.id === 'v:1'); pl.x = hu.x - 60; pl.y = hu.y; h.act(h.streamer, { type: 'click', x: pl.x, y: pl.y }); assert.equal(pl.alive, false);
  });
  test('contagion : le contact infecte, sauf immunité', () => {
    const h = sim('contagion', { n: 3 }); const s: any = h.s; const z = s.players.get(h.streamer), a = s.players.get('v:1'), b = s.players.get('v:2');
    h.tick(2100); a.x = z.x + 5; a.y = z.y; h.tick(); assert.ok(a.infected);
    b.immuneUntil = h.ctx.now + 5000; b.x = z.x; b.y = z.y + 5; h.tick(); assert.ok(!b.infected);
  });
  test('derniermot : mot valide passe la bombe, mot inventé refusé, explosion = −1 vie', () => {
    const h = sim('derniermot', { n: 3 }); const s: any = h.s; s.syl = 'ch'; const hold = s.order[s.turn];
    h.act(hold, { type: 'word', text: 'chxyz' }); assert.equal(s.order[s.turn], hold, 'mot inventé refusé');
    assert.ok(DICT.has('chocolat')); h.act(hold, { type: 'word', text: 'Chocolat' }); assert.notEqual(s.order[s.turn], hold);
    const next = s.order[s.turn]; const lives = s.lives.get(next); s.fuseEnd = h.ctx.now; h.tick(); assert.equal(s.lives.get(next), lives - 1);
  });
  test('arene : la grosse cellule mange la petite', () => {
    const h = sim('arene', { n: 2 }); const s: any = h.s; const a = s.blobs.get(h.streamer), b = s.blobs.get('v:1');
    a.mass = 100; b.mass = 20; b.x = a.x + 2; b.y = a.y; h.tick(); assert.equal(b.alive, false); assert.ok(h.result!.winners.includes(h.streamer));
  });
  test('expedition : un combat se gagne, le piège épargne un groupe avec voleur', () => {
    const h = sim('expedition', { n: 3 }); const s: any = h.s;
    h.act(h.streamer, { type: 'class', cls: 'voleur' }); h.act('v:1', { type: 'class', cls: 'mage' }); h.act('v:2', { type: 'class', cls: 'soigneur' });
    h.tick(20_100); s.doors = ['piege', 'piege']; const hp = [...s.heroes.values()].map((x: any) => x.hp); h.tick(15_100); assert.deepEqual([...s.heroes.values()].map((x: any) => x.hp), hp, 'voleur désamorce');
    h.tick(4100); s.doors = ['combat', 'combat']; h.tick(15_100); assert.equal(s.phase, 'combat');
    for (const e of s.enemies) e.hp = 1; for (const id of h.ids) h.act(id, { type: 'atk', target: 0 }); h.tick(); h.tick(12_100); assert.ok(s.enemies.every((e: any) => e.hp <= 0) || h.result);
  });
  test('convoi : tâche manquante et sabotage abîment la coque', () => {
    const h = sim('convoi', { n: 6 }); const s: any = h.s; s.upcoming[0] = 'raid'; const sab = [...s.saboteurs][0];
    for (const c of s.crew) h.act(c, { type: 'task', task: 'moteur' }); h.act(sab, { type: 'sabotage', on: true });
    h.tick(20_100); const need = Math.ceil(s.crew.length / 3); assert.equal(s.hull, 10 - need - 1);
  });
  test('donjon : une carte coûte de la mana et respecte le camp', () => {
    const h = sim('donjon', { n: 3 }); const s: any = h.s; s.side.set('v:1', 'ange'); s.side.set('v:2', 'bourreau'); s.mana.set('v:1', 10); s.mana.set('v:2', 10); s.hero.hp = 50;
    h.act('v:1', { type: 'card', card: 'soin' }); assert.equal(s.hero.hp, 65); assert.equal(s.mana.get('v:1'), 6);
    h.act('v:1', { type: 'card', card: 'gobelin' }); assert.equal(s.mobs.length, 0, 'un ange ne lance pas de gobelin');
    h.act('v:2', { type: 'card', card: 'gobelin' }); assert.equal(s.mobs.length, 1);
  });
  test('oie : 58 renvoie au départ, dépasser 63 fait reculer', () => {
    const h = sim('oie', { n: 2 }); const s: any = h.s;
    s.pos.set('v:1', 50); const orig = h.ctx.rng; h.ctx.rng = () => 0.5; // dés 5+5 = 8 → 58
    h.act('v:1', { type: 'roll' }); assert.equal(s.pos.get('v:1'), 0);
    h.ctx.rng = () => 0.7; s.pos.set(h.streamer, 60); h.act(h.streamer, { type: 'roll' }); assert.equal(s.pos.get(h.streamer), 56, '60 + 10 = 70 → 63 − 7');
    h.ctx.rng = orig;
  });
  test('billes : les billes tombent et la première arrivée gagne', () => {
    const h = sim('billes', { n: 3 }); const s: any = h.s; h.chat('tw:alice', 'play'); assert.equal(s.marbles.length, 4);
    h.tick(140_000); assert.ok(h.result); assert.ok(s.finish.length >= 1);
  });
  test('colonie : sans nourriture des colons meurent, survivre jusqu’au bout fait gagner', () => {
    const h = sim('colonie', { n: 5, settings: { days: 4 } }); const s: any = h.s; s.food = 0; s.raids.clear();
    h.tick(25_100); assert.ok(s.dead.length >= 1);
    s.food = 999; s.wood = 999; h.tick(4 * 31_000); assert.ok(h.result!.winners.includes(h.streamer));
  });
  test('encheres : la plus haute mise gagne et paie, égalité = la plus ancienne', () => {
    const h = sim('encheres', { n: 4 }); const s: any = h.s;
    h.act('v:1', { type: 'bid', text: '40' }); h.tick(100); h.act('v:2', { type: 'bid', text: '40' }); h.act('v:3', { type: 'bid', text: '10' });
    h.tick(18_100); assert.equal(s.lots[0].winner, 'v:1'); assert.equal(s.cash.get('v:1'), 160);
  });
  test('synchro : une frappe dans la fenêtre compte, hors fenêtre non', async () => {
    const { WINDOW } = await import('../server/games/synchro.ts');
    const h = sim('synchro', { n: 3 }); const s: any = h.s; const bm = 60000 / 80; h.tick(2000);
    h.act('v:1', { type: 'hit', at: s.start }); assert.equal(s.hits.get('v:1').size, 1);
    h.act('v:2', { type: 'hit', at: s.start + WINDOW + 40 }); assert.ok(!s.hits.get('v:2')?.size);
    void bm;
  });
  test('coffre : bon code ouvre, mauvais coûte du temps, séquence de couleurs', () => {
    const h = sim('coffre', { n: 3 }); const s: any = h.s; const end = s.endAt;
    h.act('v:1', { type: 'code', text: '0000' === s.code ? '1111' : '0000' }); assert.equal(s.endAt, end - 10_000);
    h.tick(3100); h.act('v:1', { type: 'code', text: s.code }); assert.equal(s.lock, 2);
    h.tick(3100); h.act('v:2', { type: 'word', text: s.word.toUpperCase() }); assert.equal(s.lock, 3);
    for (const c of s.seq) h.act('v:1', { type: 'color', i: c }); assert.ok(h.result!.winners.includes('v:1'));
  });
  test('radio : messages visibles seulement sur la même fréquence, bon code = victoire', () => {
    const h = sim('radio', { n: 5 }); const s: any = h.s; s.freq.set('v:1', 1); s.freq.set('v:2', 2);
    h.act('v:1', { type: 'say', text: 'mon chiffre est 4' });
    const v2 = JSON.stringify(h.view('player', 'v:2')); assert.ok(!v2.includes('mon chiffre est 4'));
    s.freq.set('v:2', 1); assert.ok(JSON.stringify(h.view('player', 'v:2')).includes('mon chiffre est 4'));
    const loyal = [...s.freq.keys()].find((x: string) => !s.traitors.has(x)); h.act(loyal, { type: 'submit', text: s.code }); assert.ok(h.result!.winners.includes(loyal));
  });
});

describe('Revue du gameplay (novembre 2026)', () => {
  test('tous les joueurs des jeux en arène peuvent se déplacer depuis leur point de départ', () => {
    for (const id of ['prophunt', 'arene', 'sumo', 'contagion', 'effraction', 'ascension']) {
      const x = sim(id, { n: 5 });
      for (const pid of x.ids) {
        const v0: any = x.view(pid === x.streamer ? 'streamer' : 'player', pid).widgets.find((w: any) => w.t === 'arena');
        if (!v0?.move) continue;
        const pos = () => { const a: any = x.view(pid === x.streamer ? 'streamer' : 'player', pid).widgets.find((w: any) => w.t === 'arena'); const e = a.ents.find((e: any) => e.me); return e ? `${Math.round(e.x)},${Math.round(e.y)}` : ''; };
        const p0 = pos(); let moved = false;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { x.act(pid, { type: 'input', dx, dy }); x.tick(300); if (pos() !== p0) moved = true; }
        x.act(pid, { type: 'input', dx: 0, dy: 0 });
        assert.ok(moved || !p0, `${id} : ${pid} ne bouge pas depuis ${p0}`);
      }
    }
  });
  test('Arène : jamais de nourriture hors de la zone', () => {
    const x = sim('arene', { n: 4 }); const s: any = x.s;
    for (let t = 0; t < 170_000 && !x.result; t += 2000) { x.tick(2000); for (const p of s.pellets) assert.ok(Math.hypot(p.x - 700, p.y - 700) <= s.zone + 0.01); }
  });
  test('Le Coffre : une seule pénalité toutes les 5 s, même si tout le monde se trompe', () => {
    const x = sim('coffre', { n: 8 }); const s: any = x.s; const end0 = s.endAt;
    for (const v of x.viewers) x.act(v, { type: 'code', text: '0000' === s.code ? '1111' : '0000' });
    assert.equal(end0 - s.endAt, 10_000);
  });
  test('Marché Noir : impossible de clôturer tant qu’une proposition est ouverte', () => {
    const x = sim('marche', { n: 3 }); const s: any = x.s; const end0 = s.endAt;
    x.act(x.streamer, { type: 'finish' }); assert.equal(s.endAt, end0);
    x.act(x.streamer, { type: 'propose', text: 'Le chat gagne' }); x.act(x.streamer, { type: 'finish' }); assert.equal(s.endAt, end0);
    x.act(x.streamer, { type: 'resolve', prop: s.props[0].id, yes: true }); x.act(x.streamer, { type: 'finish' }); assert.equal(s.endAt, x.ctx.now);
  });
  test('Prop Hunt : identifiants anonymes, joueurs et décor indiscernables', () => {
    const x = sim('prophunt', { n: 4 }); const v: any = x.view('public').widgets[0];
    const props = v.ents.filter((e: any) => ['barrel', 'crate', 'plant', 'lamp', 'chair', 'vase'].includes(e.sprite));
    assert.ok(props.every((e: any) => /^o\d+$/.test(e.id) && !e.label));
  });
});

describe('Messages de lancement et de victoire', () => {
  test('chaque jeu a sa phrase de victoire drôle (avec et sans gagnant)', async () => {
    const { winQuip, openLine, startLine } = await import('../server/messages.ts');
    const { GAMES } = await import('../server/games/index.ts');
    for (const g of GAMES) {
      const w = winQuip(g.meta.id, ['Luna', 'Tom', 'Zoé'], 'Kenny', () => 0.3);
      assert.ok(w.includes('Luna, Tom et Zoé') && !w.includes('{'), `${g.meta.id} : ${w}`);
      assert.ok(winQuip(g.meta.id, [], 'Kenny').length > 10 && !winQuip(g.meta.id, [], 'Kenny').includes('{'));
    }
    assert.match(winQuip('arene', ['Luna'], 'Kenny', () => 0), /Luna a la plus grosse/);
    assert.match(openLine('🟢', 'Arène .io', 'Kenny', 'Mange.', 'https://x.app/salle/ABCDEF', 'ABCDEF'), /Kenny ouvre une partie .*https:\/\/x\.app\/salle\/ABCDEF.*Je veux jouer/);
    assert.match(startLine('🟢', 'Arène .io', 5, ['!play : ajouter']), /C’est parti .*5 joueurs.*!play/);
  });
});
