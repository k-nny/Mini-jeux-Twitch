// La foule de l'accueil : des personnages Brouhaha qui se baladent et papotent (bulles de chat).
// Dessinés avec les mêmes sprites que les jeux. Arrêtée hors écran, figée si « réduire les animations ».
import { drawEnt } from './sprites.js';

const NAMES = ['Luna', 'Tom', 'Zoé', 'Nino', 'Inès', 'Malo', 'Jade', 'Sacha', 'Lila', 'Noé', 'Rayan', 'Eva', 'Kenji', 'Mila'];
const COLORS = ['#ff4f8b', '#ffc928', '#3ce0b0', '#7dd3fc', '#c4b5fd', '#fb923c', '#f472b6', '#86efac', '#fde047', '#a78bfa'];
const SHAPES = [undefined, undefined, undefined, 'square', 'hex', 'diamond', 'star'];
const SPRITES = [undefined, undefined, undefined, undefined, 'hero', 'guest', 'climber', 'sumo', 'thief', 'hunter'];
const SAYS = ['GG !', 'Ici !', '!vote 2', '😂', 'Trop fort', 'Attention !', 'C’est qui le traître ?', 'Je veux jouer !', '🍿', 'Encore une !', 'Pas moi !', '!parie 50', 'Revanche ?', '👀', 'Il ment !', 'Allez !'];

export function mountCrowd(host) {
  const cv = document.createElement('canvas'); host.append(cv);
  const ctx = cv.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W = 600, H = 360, raf = 0, visible = true, alive = true, last = performance.now();
  const rnd = (a, b) => a + Math.random() * (b - a);
  const folks = NAMES.map((name, i) => ({ id: 'c' + i, label: name, x: rnd(40, 560), y: rnd(50, 330), r0: rnd(20, 30), r: 24, c: COLORS[i % COLORS.length], shape: SHAPES[i % SHAPES.length], sprite: SPRITES[(i * 7) % SPRITES.length], tx: 0, ty: 0, wait: rnd(0, 2), dir: { x: 0, y: 0.3 }, say: null, sayUntil: 0 }));
  folks[0].me = true;
  const resize = () => { const r = host.getBoundingClientRect(); const dpr = Math.min(2, devicePixelRatio || 1); W = Math.max(200, r.width); H = Math.max(180, r.height); cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.__k = 1; const k = Math.max(0.6, Math.min(1, W / 560)); for (const f of folks) { f.r = f.r0 * k; f.x = Math.min(W - 30, f.x); f.y = Math.min(H - 30, f.y); } };
  const ro = new ResizeObserver(resize); ro.observe(host); resize();
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }); io.observe(host);
  let nextSay = 0;
  function step(t, dt) {
    for (const f of folks) {
      f.wait -= dt;
      if (f.wait <= 0 && !f.tx) { f.tx = rnd(40, W - 40); f.ty = rnd(56, H - 30); }
      if (f.tx) {
        const dx = f.tx - f.x, dy = f.ty - f.y, d = Math.hypot(dx, dy);
        if (d < 4) { f.tx = 0; f.wait = rnd(0.6, 3); }
        else { const v = 46 * dt; f.x += (dx / d) * v; f.y += (dy / d) * v; f.dir.x += (dx / d - f.dir.x) * 0.1; f.dir.y += (dy / d - f.dir.y) * 0.1; }
      }
    }
    if (t > nextSay) { const f = folks[Math.floor(Math.random() * folks.length)]; f.say = SAYS[Math.floor(Math.random() * SAYS.length)]; f.sayUntil = t + 2200; nextSay = t + rnd(500, 1100); }
  }
  function bubble(f, t) {
    if (!f.say || t > f.sayUntil) return;
    const a = Math.min(1, (f.sayUntil - t) / 300, (t - (f.sayUntil - 2200)) / 160);
    ctx.save(); ctx.globalAlpha = Math.max(0, a);
    ctx.font = '700 13px Atkinson, system-ui'; const w = ctx.measureText(f.say).width + 18, h = 26;
    const bx = Math.min(W - w - 6, Math.max(6, f.x - w / 2)), by = f.y - f.r - h - 26;
    ctx.fillStyle = '#fff3df'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(bx, by, w, h, 12) : ctx.rect(bx, by, w, h); ctx.fill();
    ctx.beginPath(); ctx.moveTo(f.x - 6, by + h - 1); ctx.lineTo(f.x + 2, by + h + 8); ctx.lineTo(f.x + 8, by + h - 1); ctx.fill();
    ctx.fillStyle = '#1d1033'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillText(f.say, bx + 9, by + h / 2 + 1);
    ctx.restore();
  }
  function draw(t) {
    ctx.clearRect(0, 0, W, H);
    // sol du plateau : quelques projecteurs
    for (const [x, c] of [[0.2, 'rgba(255,79,139,.16)'], [0.8, 'rgba(255,201,40,.12)']]) { const g = ctx.createRadialGradient(W * x, H * 1.05, 10, W * x, H * 1.05, H * 0.95); g.addColorStop(0, c); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
    const list = [...folks].sort((a, b) => a.y - b.y);
    for (const f of list) drawEnt(ctx, f, t, 1, f.dir);
    for (const f of list) bubble(f, t);
  }
  function frame(t) {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (t - last) / 1000); last = t;
    if (!visible || document.hidden) return;
    step(t, dt); draw(t);
  }
  if (reduce) { folks[3].say = 'GG !'; folks[3].sayUntil = 1e12; folks[8].say = 'Je veux jouer !'; folks[8].sayUntil = 1e12; requestAnimationFrame(() => draw(1000)); }
  else raf = requestAnimationFrame(frame);
  return () => { alive = false; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); cv.remove(); };
}
