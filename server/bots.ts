// Bots : des joueurs automatiques pour compléter une partie quand il manque du monde.
// Ils jouent à partir de LEUR vue de joueur (comme un humain), avec trois niveaux :
// - facile : réagit lentement, se trompe souvent, vise mal, écrit avec des fautes ;
// - moyen : réactions correctes, joue juste une fois sur deux ou trois ;
// - difficile : réagit vite, vise précisément, répond juste le plus souvent, écrit sans faute.
// Pour quelques jeux de connaissances (Quiz, Dernier Mot, Oracle), le niveau règle la probabilité de bonne réponse.
import type { Game, Ctx, View } from './games/types.ts';
import { DICT } from './games/derniermot.ts';
import { WORDS } from './games/oracle.ts';

export type BotLevel = 'facile' | 'moyen' | 'difficile';
export const BOT_LEVELS: BotLevel[] = ['facile', 'moyen', 'difficile'];
const P = {
  facile: { think: 900, noise: 0.5, aim: 140, correct: 0.35, act: 0.35, cps: 4, typo: 0.35, delay: [5000, 9000] },
  moyen: { think: 450, noise: 0.2, aim: 55, correct: 0.6, act: 0.6, cps: 7, typo: 0.08, delay: [2500, 5000] },
  difficile: { think: 200, noise: 0.05, aim: 14, correct: 0.88, act: 0.9, cps: 12, typo: 0, delay: [1000, 2500] },
} as const;
export const BOT_NAMES = ['Léa', 'Hugo', 'Chloé', 'Nathan', 'Manon', 'Lucas', 'Camille', 'Enzo', 'Sarah', 'Louis', 'Emma', 'Théo', 'Alice', 'Jules', 'Lina', 'Gabriel', 'Rose', 'Adam', 'Nina', 'Paul'];
const PHRASES = ['Je suis sûr de moi', 'Faites-moi confiance !', 'C’est pas moi, promis', 'Allez on se concentre', 'Bien vu !', 'Hmm… je réfléchis', 'Je vote comme la majorité', 'Le chat a raison', 'Qui a fait ça ?', 'On y est presque !'];
const ARGUMENTS = ['J’étais en live ce soir-là, tout le chat peut le confirmer !', 'Objection, c’est une preuve fabriquée.', 'Regardez son historique, c’est un récidiviste.', 'Mon client est innocent !', 'Il y avait des miettes sur son clavier…', 'Le témoin était AFK à ce moment-là.'];
const RADIO = ['Ici base, vous me recevez ?', 'Passez sur la fréquence 2', 'Le code commence par 4 je crois', 'Attention, brouilleur sur la 3', 'Message reçu, à vous', 'Qui a le deuxième chiffre ?'];
const dict = [...DICT];

export interface BotBrain { id: string; level: BotLevel; nextThink: number; dir: { dx: number; dy: number }; typing?: { at: number; action: any }; lastText: number; rng: () => number; }
export const newBrain = (id: string, level: BotLevel, rng: () => number): BotBrain => ({ id, level, nextThink: 500 + rng() * 1500, dir: { dx: 0, dy: 0 }, lastText: -1e9, rng });

/** Fautes de frappe humaines (lettres inversées ou oubliées) selon le niveau. */
export function humanize(text: string, level: BotLevel, rng: () => number) {
  if (rng() >= P[level].typo || text.length < 4) return level === 'facile' && rng() < 0.5 ? text.toLowerCase() : text;
  const i = 1 + Math.floor(rng() * (text.length - 2));
  return rng() < 0.5 ? text.slice(0, i) + text[i + 1] + text[i] + text.slice(i + 2) : text.slice(0, i) + text.slice(i + 1);
}

/** Une décision du bot. Renvoie les actions à envoyer au jeu (déjà sans tricher : à partir de sa vue). */
export function think(b: BotBrain, g: Game, s: any, ctx: Ctx, view: View): any[] {
  const lv = P[b.level]; const rng = b.rng; const now = ctx.now; const out: any[] = [];
  if (now < b.nextThink) return out;
  b.nextThink = now + lv.think * (0.7 + rng() * 0.6);
  // texte en cours de « frappe » : envoyé quand le temps d'écriture est écoulé
  if (b.typing) { if (now >= b.typing.at) { out.push(b.typing.action); b.typing = undefined; } return out; }
  const id = g.meta.id;
  // ---- jeux de connaissances : le niveau règle la justesse ----
  if (id === 'quiz' && s.phase === 'question' && s.alive?.has(b.id)) {
    if (s.answers?.has(b.id)) return out; // un humain ne change pas sa réponse au hasard
    if (rng() < lv.act * 0.5) { // répond après un temps de réflexion d'autant plus court que le niveau est élevé
      const good = s.qs[s.order[s.qi]][5];
      out.push({ type: 'answer', i: rng() < lv.correct ? good : (good + 1 + Math.floor(rng() * 3)) % 4 });
    }
    return out;
  }
  if (id === 'derniermot' && s.order?.[s.turn] === b.id && s.syl) {
    const ok = dict.filter((w) => w.includes(s.syl) && !s.used?.has(w));
    const word = rng() < lv.correct && ok.length ? ok[Math.floor(rng() * ok.length)] : s.syl + 'xa';
    b.typing = { at: now + delayFor(b, word), action: { type: 'word', text: humanize(word, b.level, rng) } };
    return out;
  }
  if (id === 'oracle' && s.phase === 'devine' && !s.oracle?.includes(b.id) && !s.found?.has(b.id)) {
    const guess = rng() < lv.correct * 0.3 ? s.words[s.wi] : WORDS[Math.floor(rng() * WORDS.length)];
    b.typing = { at: now + delayFor(b, guess), action: { type: 'guess', text: humanize(guess, b.level, rng) } };
    return out;
  }
  // ---- déplacements dans une arène ----
  const arena: any = view.widgets.find((w: any) => w.t === 'arena');
  if (arena?.move) {
    const dir = steer(id, arena, b, rng);
    const nx = dir.dx + (rng() * 2 - 1) * lv.noise, ny = dir.dy + (rng() * 2 - 1) * lv.noise; const l = Math.hypot(nx, ny) || 1;
    const d = { dx: +(nx / l).toFixed(2), dy: +(ny / l).toFixed(2) };
    if (Math.abs(d.dx - b.dir.dx) > 0.15 || Math.abs(d.dy - b.dir.dy) > 0.15) { b.dir = d; out.push({ type: 'input', ...d }); }
    for (const k of arena.keys ?? []) if (rng() < lv.act * 0.08) out.push(k.action);
  }
  if (rng() > lv.act) return out;
  // ---- tir / clic sur la carte : vise une cible avec une précision qui dépend du niveau ----
  if (arena?.click) {
    const targets = (arena.ents ?? []).filter((e: any) => !e.me && e.r >= 6);
    const t = targets.length ? targets[Math.floor(rng() * targets.length)] : null;
    const gauss = () => (rng() + rng() + rng() - 1.5) * lv.aim;
    if (t && rng() < 0.6) out.push({ type: arena.click, x: Math.round(t.x + gauss()), y: Math.round(t.y + gauss()) });
    else out.push({ type: arena.click, x: Math.round(rng() * arena.w), y: Math.round(rng() * arena.h) });
    return out;
  }
  // ---- boutons, cartes, grilles, champs de texte ----
  const acts: { a: any; w: number }[] = [];
  for (const w of view.widgets as any[]) {
    if (w.t === 'buttons') for (const x of w.actions) if (!x.disabled && x.action?.type !== 'crowd') acts.push({ a: x.action, w: x.style === 'primary' ? 1 + lv.correct * 2 : x.style === 'danger' ? 0.4 : 1 });
    if (w.t === 'cards') for (const it of w.items) if (it.action && !it.disabled) acts.push({ a: it.action, w: 1 });
    if (w.t === 'grid' && w.click) acts.push({ a: { type: w.click, i: Math.floor(rng() * w.w * w.h) }, w: 1 });
    if (w.t === 'rhythm') { const bm = 60000 / w.bpm; const beat = Math.round((now - w.start) / bm); const at = w.start + beat * bm + (rng() * 2 - 1) * (b.level === 'difficile' ? 40 : b.level === 'moyen' ? 110 : 260); if (w.pattern[beat] === 'x') acts.push({ a: { ...w.action, at: Math.round(at) }, w: 3 }); }
    if (w.t === 'input' && !String(w.action).startsWith('crowd:') && now - b.lastText > 8000) {
      const bank = id === 'proces' ? ARGUMENTS : id === 'radio' ? RADIO : id === 'coffre' ? [String(Math.floor(rng() * 10000)).padStart(4, '0'), WORDS[Math.floor(rng() * WORDS.length)]] : PHRASES;
      const text = bank[Math.floor(rng() * bank.length)];
      acts.push({ a: { __text: true, type: w.action, text }, w: 1.2 });
    }
  }
  if (!acts.length) return out;
  let r = rng() * acts.reduce((a, x) => a + x.w, 0); let pick = acts[0].a;
  for (const x of acts) { r -= x.w; if (r <= 0) { pick = x.a; break; } }
  if (pick.__text) { const { __text, ...a } = pick; b.lastText = now; b.typing = { at: now + delayFor(b, a.text), action: { ...a, text: humanize(a.text, b.level, rng) } }; }
  else out.push(pick);
  return out;
}

const delayFor = (b: BotBrain, text: string) => { const lv = P[b.level]; return lv.delay[0] + b.rng() * (lv.delay[1] - lv.delay[0]) * 0.5 + (text.length / lv.cps) * 1000; };

/** Direction souhaitée selon le jeu, à partir de ce que le bot voit. */
function steer(id: string, w: any, b: BotBrain, rng: () => number): { dx: number; dy: number } {
  const ents: any[] = w.ents ?? []; const me = ents.find((e) => e.me); if (!me) return b.dir;
  const toward = (t: any) => ({ dx: t.x - me.x, dy: t.y - me.y });
  const away = (t: any) => ({ dx: me.x - t.x, dy: me.y - t.y });
  const near = (list: any[]) => list.reduce((best: any, e: any) => (!best || Math.hypot(e.x - me.x, e.y - me.y) < Math.hypot(best.x - me.x, best.y - me.y) ? e : best), null);
  const others = ents.filter((e) => !e.me);
  if (id === 'arene') {
    const threat = near(others.filter((e) => e.id && e.r > me.r * 1.12 && Math.hypot(e.x - me.x, e.y - me.y) < 260));
    if (threat && b.level !== 'facile') return away(threat);
    const food = near(others.filter((e) => e.r < me.r * 0.9)); return food ? toward(food) : wander(b, rng);
  }
  if (id === 'sumo') {
    const ring = (w.zones ?? []).find((z: any) => z.circle);
    if (ring && Math.hypot(me.x - ring.x, me.y - ring.y) > ring.w * (b.level === 'facile' ? 0.95 : 0.7)) return toward(ring);
    const foe = near(others.filter((e) => e.id)); return foe ? toward(foe) : wander(b, rng);
  }
  if (id === 'contagion') {
    const sick = (e: any) => e.c === '#84cc16';
    if (sick(me)) { const prey = near(others.filter((e) => e.id && !sick(e))); return prey ? toward(prey) : wander(b, rng); }
    const danger = near(others.filter((e) => e.id && sick(e) && Math.hypot(e.x - me.x, e.y - me.y) < 300)); if (danger) return away(danger);
    const item = near(others.filter((e) => !e.id)); return item ? toward(item) : wander(b, rng);
  }
  if (id === 'ascension') return { dx: (rng() - 0.5) * 0.8, dy: -1 };
  if (id === 'tempete') {
    const shelter = (w.zones ?? []).filter((z: any) => !z.circle).reduce((best: any, z: any) => { const d = Math.hypot(z.x + z.w / 2 - me.x, z.y + z.h / 2 - me.y); return !best || d < best.d ? { z, d } : best; }, null);
    const wood = near(others.filter((e) => e.sprite === 'wood' || e.shape === 'square'));
    if (wood && b.level !== 'facile' && rng() < 0.4) return toward(wood);
    return shelter ? { dx: shelter.z.x + shelter.z.w / 2 - me.x, dy: shelter.z.y + shelter.z.h / 2 - me.y } : wander(b, rng);
  }
  if (id === 'donjon') { // le héros fuit monstres et pics, puis va chercher l'or
    const danger = near(others.filter((e) => (e.sprite === 'mob' && Math.hypot(e.x - me.x, e.y - me.y) < 160) || (e.sprite === 'spikes' && Math.hypot(e.x - me.x, e.y - me.y) < 75)));
    if (danger && b.level !== 'facile') return away(danger);
  }
  if (id === 'balmasque' || id === 'prophunt' || id === 'possession') return wander(b, rng, 0.35); // se fondre dans la foule
  const goal = near(others.filter((e) => !e.id && e.r >= 5)); // objets à ramasser (étoiles, pièces…)
  return goal && rng() < 0.7 ? toward(goal) : wander(b, rng);
}
function wander(b: BotBrain, rng: () => number, speed = 1) {
  if (rng() < 0.15 || (!b.dir.dx && !b.dir.dy)) { const a = rng() * Math.PI * 2; return { dx: Math.cos(a) * speed, dy: Math.sin(a) * speed }; }
  return { dx: b.dir.dx * speed, dy: b.dir.dy * speed };
}

/** Message de fin de partie, pour un comportement plus humain. */
export function endChat(level: BotLevel, won: boolean, rng: () => number) {
  if (rng() > (level === 'facile' ? 0.25 : 0.45)) return '';
  const list = won ? ['gg !', 'trop facile 😎', 'gg wp', 'ouf, gagné'] : ['gg', 'bien joué', 'la prochaine est pour moi', 'gg tout le monde'];
  return humanize(list[Math.floor(rng() * list.length)], level, rng);
}
