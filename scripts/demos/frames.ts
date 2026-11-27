// Génère, pour chaque jeu, une partie simulée avec des joueurs automatiques et enregistre la suite des vues
// publiques (ce que montre l'écran OBS). scripts/demos/record.py rejoue ensuite ces vues dans Chrome pour en
// faire une vidéo. Usage : node --experimental-strip-types scripts/demos/frames.ts [dossier] [jeu…]
import { mkdirSync, writeFileSync } from 'node:fs';
import { sim } from '../../tests/harness.ts';
import { GAMES } from '../../server/games/index.ts';
import { seededRng } from '../../server/games/lib.ts';
import { DICT } from '../../server/games/derniermot.ts';
import { WORDS } from '../../server/games/oracle.ts';

const out = process.argv[2] || '/tmp/brouhaha-demos';
const only = process.argv.slice(3);
mkdirSync(out, { recursive: true });
const NAMES = ['Kenny', 'Luna', 'Maxou', 'Zoé', 'Rayan', 'Inès', 'Tom', 'Jade', 'Noah', 'Lila', 'Sacha', 'Mia'];
const CHAT: Record<string, () => [string, string[]]> = {
  proces: () => [Math.random() < 0.5 ? 'coupable' : 'innocent', []], oie: () => ['piege', [String(1 + Math.floor(Math.random() * 3))]],
  expedition: () => ['porte', [String(1 + Math.floor(Math.random() * 2))]], royaume: () => ['loi', [String(1 + Math.floor(Math.random() * 3))]],
  menteur: () => [String(1 + Math.floor(Math.random() * 3)), []], quiz: () => ['abcd'[Math.floor(Math.random() * 4)], []],
  marche: () => [Math.random() < 0.6 ? 'oui' : 'non', ['1']], billes: () => ['play', []],
};
const dict = [...DICT];
const LINES = ['J’étais en live ce soir-là, tout le chat peut le confirmer !', 'Objection ! Le témoin a menti sur la pizza.', 'J’ai une preuve : la capture d’écran du stream !', 'Mon client est innocent, regardez son historique.', 'Il y avait des miettes sur son clavier…', 'Le chat a vu toute la scène en direct !', 'Je demande la clémence du jury.', 'Ce n’est pas moi, c’est le lag !'];
const RADIO = ['Ici base, vous me recevez ?', 'Le code commence par un chiffre pair', 'Passez sur la fréquence 3 !', 'Attention, des brouilleurs nous écoutent', 'Message reçu, à vous', 'Je crois que c’est 4-1-7…'];

for (const g of GAMES) {
  const id = g.meta.id; if (only.length && !only.includes(id)) continue;
  const n = Math.max(g.meta.minPlayers, Math.min(g.meta.realtime ? 8 : 6, g.meta.maxPlayers));
  const h = sim(g, { n, seed: 7, names: NAMES });
  const rng = seededRng(42);
  const step = g.meta.tickMs;
  const sampleEvery = g.meta.realtime ? 100 : ['marche', 'coffre', 'quiz', 'proces', 'traitre'].includes(id) ? 200 : 500; // temps réel : vitesse normale ; par phases : accéléré
  const maxFrames = g.meta.realtime ? 220 : 160;
  const dirs = new Map<string, { dx: number; dy: number; until: number }>();
  const frames: any[] = []; let nextSample = 0; let endAt = -1;
  for (let t = 0; frames.length < maxFrames; t += step) {
    for (const p of h.ctx.participants) {
      const v = g.view(h.s, h.ctx, { kind: p.isStreamer ? 'streamer' : 'player', id: p.id }) as any;
      if (g.meta.realtime) {
        let d = dirs.get(p.id);
        if (!d || h.ctx.now >= d.until) { const a = rng() * Math.PI * 2; d = { dx: Math.cos(a), dy: Math.sin(a), until: h.ctx.now + 700 + rng() * 900 }; dirs.set(p.id, d); g.action(h.s, h.ctx, p.id, { type: 'input', dx: d.dx, dy: d.dy }); }
      }
      // rythme des bots : plus lent pour le streamer de Marché Noir (il clôt les paris) et au Coffre (les erreurs coûtent du temps)
      const rate = id === 'marche' && p.isStreamer ? 0.04 : id === 'coffre' ? 0.15 : g.meta.realtime ? 0.6 : 0.9;
      if (rng() > (step / 1000) * rate) continue;
      const acts: any[] = [];
      for (const w of v.widgets) {
        if (w.t === 'buttons') acts.push(...w.actions.filter((a: any) => !a.disabled).map((a: any) => a.action));
        if (w.t === 'cards') acts.push(...w.items.filter((i: any) => i.action && !i.disabled).map((i: any) => i.action));
        if (w.t === 'grid' && w.click) acts.push({ type: w.click, i: Math.floor(rng() * w.w * w.h) });
        if (w.t === 'arena' && w.click) acts.push({ type: w.click, x: rng() * w.w, y: rng() * w.h });
        if (w.t === 'rhythm') acts.push({ ...w.action, at: h.ctx.now });
        if (w.t === 'input' && !w.action.startsWith('crowd:')) {
          const st: any = h.s;
          let text = id === 'radio' ? RADIO[Math.floor(rng() * RADIO.length)] : id === 'coffre' ? String(Math.floor(rng() * 10000)).padStart(4, '0') : LINES[Math.floor(rng() * LINES.length)];
          if (id === 'derniermot' && st.syl) { const ok = dict.filter((x) => x.includes(st.syl)); text = rng() < 0.75 && ok.length ? ok[Math.floor(rng() * ok.length)] : 'zzzz'; }
          else if (id === 'oracle' && st.words) text = rng() < 0.2 ? st.words[st.wi] : WORDS[Math.floor(rng() * WORDS.length)];
          acts.push({ type: w.action, text });
        }
      }
      const cand = acts.filter((x) => x && x.type !== 'crowd');
      const a = cand[Math.floor(rng() * cand.length)];
      if (a) try { g.action(h.s, h.ctx, p.id, a); } catch {}
    }
    if (CHAT[id] && rng() < step / 400) { const [cmd, args] = CHAT[id](); try { g.chat?.(h.s, h.ctx, { id: 'tw:fan' + Math.floor(rng() * 20), name: 'fan' + Math.floor(rng() * 20), community: 'chaine' }, cmd, args); } catch {} }
    if (h.ctx.now >= nextSample) { nextSample += sampleEvery; frames.push(g.view(h.s, h.ctx, { kind: 'public', id: '' })); }
    if (h.result && endAt < 0) endAt = frames.length;
    if (endAt >= 0 && frames.length > endAt + 15) break;
    h.ctx.now += step; if (!h.result) g.tick?.(h.s, h.ctx, step / 1000);
  }
  const meta = { id, name: g.meta.name, icon: g.meta.icon, color: g.meta.color, realtime: g.meta.realtime, fps: 10, speed: sampleEvery / 100, result: h.result?.label ?? null };
  writeFileSync(`${out}/${id}.json`, JSON.stringify({ meta, frames }));
  console.log(`${id}: ${frames.length} images${h.result ? ` · fin : ${h.result.label}` : ''}`);
}
