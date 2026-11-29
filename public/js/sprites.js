// Bibliothèque graphique des jeux en arène : fonds texturés par thème, murs en relief,
// personnages (corps brillant, ombre, yeux qui suivent le mouvement, clignements) et objets dessinés
// (tonneau, caisse, plante, pièce, gemme, tour…). Tout est vectoriel, sans image à télécharger.
// Les objets fixes sont pré-rendus dans un cache (drawImage) : rapide même avec des centaines d'éléments.
import { cbColor, fxFill } from './ui.js';

// ---------- Couleurs ----------
const rgbCache = new Map();
function rgb(c) {
  if (rgbCache.has(c)) return rgbCache.get(c);
  let out = null;
  if (typeof c === 'string' && c[0] === '#') {
    let hx = c.slice(1); if (hx.length <= 4) hx = hx.slice(0, 3).split('').map((x) => x + x).join(''); hx = hx.slice(0, 6);
    const n = parseInt(hx, 16); if (!Number.isNaN(n)) out = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  rgbCache.set(c, out); return out;
}
export function shade(c, k) { // k > 0 éclaircit, k < 0 assombrit
  const v = rgb(c); if (!v) return c;
  const f = (x) => Math.round(k >= 0 ? x + (255 - x) * k : x * (1 + k));
  return `rgb(${f(v[0])},${f(v[1])},${f(v[2])})`;
}
const alphaOf = (c, a) => { const v = rgb(c); return v ? `rgba(${v[0]},${v[1]},${v[2]},${a})` : c; };
const hash = (s) => { let x = 2166136261; for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619); return (x >>> 0) / 4294967296; };

// ---------- Fonds par thème (motif tuilé, dessiné une fois) ----------
const THEMES = {
  grass: { base: '#1d3b22', draw(g, n) { for (let i = 0; i < 140; i++) { g.fillStyle = `rgba(${90 + n() * 60},${150 + n() * 70},${80 + n() * 40},${0.12 + n() * 0.15})`; const x = n() * 256, y = n() * 256; g.fillRect(x, y, 2, 5 + n() * 6); } for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(255,255,255,.05)'; g.beginPath(); g.arc(n() * 256, n() * 256, 20 + n() * 30, 0, 7); g.fill(); } } },
  lab: { base: '#0f1a14', draw(g) { g.strokeStyle = 'rgba(134,239,172,.07)'; g.lineWidth = 2; for (let i = 0; i <= 256; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); } g.fillStyle = 'rgba(134,239,172,.05)'; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(32 + i * 64, 32 + (i % 2) * 128, 5, 0, 7); g.fill(); } } },
  wood: { base: '#3b2a1a', draw(g, n) { for (let r = 0; r < 8; r++) { const y = r * 32; const off = (r % 2) * 64; for (let c = -1; c < 3; c++) { const x = c * 128 + off; g.fillStyle = `rgba(${120 + n() * 40},${80 + n() * 25},${45 + n() * 15},.35)`; g.fillRect(x + 1, y + 1, 126, 30); g.strokeStyle = 'rgba(0,0,0,.35)'; g.strokeRect(x + 0.5, y + 0.5, 127, 31); g.strokeStyle = 'rgba(255,220,170,.05)'; for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(x + 4, y + 8 + k * 8 + n() * 3); g.bezierCurveTo(x + 40, y + 6 + k * 8, x + 80, y + 12 + k * 8, x + 124, y + 8 + k * 8); g.stroke(); } } } } },
  stone: { base: '#24222b', draw(g, n) { for (let r = 0; r < 8; r++) for (let c = 0; c < 5; c++) { const x = c * 64 - (r % 2) * 32, y = r * 32; g.fillStyle = `rgba(${70 + n() * 30},${68 + n() * 25},${80 + n() * 30},.5)`; g.fillRect(x + 2, y + 2, 60, 28); g.fillStyle = 'rgba(255,255,255,.04)'; g.fillRect(x + 2, y + 2, 60, 4); } } },
  dungeon: { base: '#1a1320', draw(g, n) { for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { const x = c * 64, y = r * 64; g.fillStyle = `rgba(${55 + n() * 25},${40 + n() * 20},${65 + n() * 25},.6)`; g.fillRect(x + 2, y + 2, 60, 60); g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 3; g.strokeRect(x + 1.5, y + 1.5, 61, 61); if (n() < 0.3) { g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x + 10 + n() * 20, y + 10); g.lineTo(x + 30 + n() * 20, y + 40 + n() * 15); g.stroke(); } } } },
  ballroom: { base: '#2a1028', draw(g, n) { for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { const x = c * 64, y = r * 64; const light = (r + c) % 2; const gr = g.createLinearGradient(x, y, x + 64, y + 64); gr.addColorStop(0, light ? 'rgba(255,235,250,.13)' : 'rgba(10,0,12,.30)'); gr.addColorStop(1, light ? 'rgba(255,235,250,.07)' : 'rgba(10,0,12,.18)'); g.fillStyle = gr; g.fillRect(x, y, 64, 64); g.strokeStyle = 'rgba(0,0,0,.12)'; g.lineWidth = 1; for (let k = 0; k < 2; k++) { g.beginPath(); g.moveTo(x + n() * 64, y); g.bezierCurveTo(x + n() * 64, y + 20, x + n() * 64, y + 44, x + n() * 64, y + 64); g.stroke(); } } g.strokeStyle = 'rgba(251,191,36,.18)'; g.lineWidth = 1.5; for (let i = 0; i <= 256; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); } } },
  sand: { base: '#4a3220', draw(g, n) { for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(255,${200 + n() * 40},${140 + n() * 40},${0.04 + n() * 0.08})`; g.fillRect(n() * 256, n() * 256, 2, 2); } g.strokeStyle = 'rgba(0,0,0,.08)'; g.lineWidth = 3; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(0, 30 + i * 50); g.bezierCurveTo(80, 10 + i * 50, 170, 60 + i * 50, 256, 30 + i * 50); g.stroke(); } } },
  ice: { base: '#10263a', draw(g, n) { for (let i = 0; i < 18; i++) { g.strokeStyle = `rgba(200,235,255,${0.05 + n() * 0.08})`; g.lineWidth = 1 + n(); g.beginPath(); const x = n() * 256, y = n() * 256; g.moveTo(x, y); g.lineTo(x + (n() - 0.5) * 90, y + (n() - 0.5) * 90); g.stroke(); } g.fillStyle = 'rgba(255,255,255,.05)'; for (let i = 0; i < 10; i++) { g.beginPath(); g.arc(n() * 256, n() * 256, 1.5, 0, 7); g.fill(); } } },
  space: { base: '#070b1a', draw(g, n) { for (let i = 0; i < 70; i++) { const a = 0.2 + n() * 0.7; g.fillStyle = `rgba(255,255,255,${a})`; g.beginPath(); g.arc(n() * 256, n() * 256, n() < 0.1 ? 1.6 : 0.8, 0, 7); g.fill(); } } },
  night: { base: '#0f1730', draw(g, n) { for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(147,197,253,${0.04 + n() * 0.08})`; g.fillRect(n() * 256, n() * 256, 2, 2); } } },
  rock: { base: '#2a1d16', draw(g, n) { for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${90 + n() * 50},${65 + n() * 30},${50 + n() * 20},${0.15 + n() * 0.2})`; g.beginPath(); const x = n() * 256, y = n() * 256, r = 8 + n() * 22; g.ellipse(x, y, r, r * (0.5 + n() * 0.4), n() * 3, 0, 7); g.fill(); } } },
  blood: { base: '#1c0b10', draw(g, n) { for (let i = 0; i < 12; i++) { g.fillStyle = `rgba(190,18,60,${0.04 + n() * 0.06})`; g.beginPath(); g.arc(n() * 256, n() * 256, 10 + n() * 40, 0, 7); g.fill(); } } },
};
const patCache = new Map();
function themePattern(ctx, theme) {
  if (patCache.has(theme)) return patCache.get(theme);
  const th = THEMES[theme]; if (!th) return null;
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = th.base; g.fillRect(0, 0, 256, 256);
  let seed = hash(theme) * 1e9; const n = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
  th.draw(g, n);
  const p = ctx.createPattern(c, 'repeat'); patCache.set(theme, p); return p;
}
export function drawBackground(ctx, w, bg) {
  ctx.fillStyle = cbColor(bg) || '#0f1220'; ctx.fillRect(0, 0, w.w, w.h);
  const p = w.theme && themePattern(ctx, w.theme);
  if (p) { ctx.globalAlpha = 0.9; ctx.fillStyle = p; ctx.fillRect(0, 0, w.w, w.h); ctx.globalAlpha = 1; }
  else { ctx.strokeStyle = 'rgba(255,255,255,0.035)'; ctx.lineWidth = 1; for (let x = 0; x <= w.w; x += 100) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, w.h); ctx.stroke(); } for (let y = 0; y <= w.h; y += 100) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w.w, y); ctx.stroke(); } }
  // vignette douce sur les bords de la carte
  const g = ctx.createRadialGradient(w.w / 2, w.h / 2, Math.min(w.w, w.h) * 0.35, w.w / 2, w.h / 2, Math.max(w.w, w.h) * 0.75);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.35)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w.w, w.h);
}
const WALL = { grass: ['#3f6212', '#1a2e05'], sand: ['#a16207', '#713f12'], space: ['#334155', '#0f172a'], blood: ['#7f1d1d', '#3b0a0a'], ice: ['#7dd3fc', '#0c4a6e'], wood: ['#6b4423', '#3d2611'], stone: ['#55505f', '#2b2731'], dungeon: ['#4c3a5a', '#231a2b'], ballroom: ['#7c2d6b', '#3b0f33'], lab: ['#275a3a', '#11261a'], rock: ['#6b4a35', '#2e1f15'], night: ['#334155', '#0f172a'] };
export function drawWalls(ctx, walls, theme) {
  if (!walls?.length) return;
  const [top, side] = WALL[theme] || ['#475174', '#232a45'];
  ctx.fillStyle = 'rgba(0,0,0,.35)'; for (const r of walls) ctx.fillRect(r[0] + 5, r[1] + 6, r[2], r[3]); // ombre portée
  for (const r of walls) {
    const g = ctx.createLinearGradient(r[0], r[1], r[0], r[1] + r[3]); g.addColorStop(0, top); g.addColorStop(1, side);
    ctx.fillStyle = g; ctx.fillRect(r[0], r[1], r[2], r[3]);
    ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(r[0], r[1], r[2], Math.min(3, r[3])); ctx.fillRect(r[0], r[1], Math.min(3, r[2]), r[3]);
    ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 1.5; ctx.strokeRect(r[0] + 0.75, r[1] + 0.75, r[2] - 1.5, r[3] - 1.5);
  }
}
export function drawZone(ctx, z, t) {
  const c = cbColor(z.c);
  if (z.circle) {
    ctx.fillStyle = c; ctx.beginPath(); ctx.arc(z.x, z.y, z.w, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.setLineDash([18, 12]); ctx.lineDashOffset = -t / 40; ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = 4; ctx.stroke(); ctx.restore();
  } else {
    ctx.fillStyle = c; ctx.fillRect(z.x, z.y, z.w, z.h);
    ctx.save(); ctx.setLineDash([10, 8]); ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.lineWidth = 2; ctx.strokeRect(z.x + 1, z.y + 1, z.w - 2, z.h - 2); ctx.restore();
  }
  if (z.label) { const fk = ctx.__k || 1; ctx.font = `700 ${14 * fk}px system-ui`; ctx.textAlign = 'center'; ctx.lineWidth = 4 * fk; ctx.strokeStyle = 'rgba(0,0,0,.55)'; const lx = z.circle ? z.x : z.x + z.w / 2, ly = z.circle ? z.y - z.w + 20 * fk : z.y + 18 * fk; ctx.strokeText(z.label, lx, ly); ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fillText(z.label, lx, ly); }
}

// ---------- Silhouettes ----------
function shapePath(ctx, shape, x, y, r) {
  ctx.beginPath();
  if (shape === 'square') { const k = r * 0.28; ctx.roundRect ? ctx.roundRect(x - r, y - r, r * 2, r * 2, k) : ctx.rect(x - r, y - r, r * 2, r * 2); }
  else if (shape === 'diamond') { ctx.moveTo(x, y - r * 1.1); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r * 1.1); ctx.lineTo(x - r, y); ctx.closePath(); }
  else if (shape === 'tri') { ctx.moveTo(x, y - r * 1.05); ctx.lineTo(x + r * 1.05, y + r * 0.8); ctx.lineTo(x - r * 1.05, y + r * 0.8); ctx.closePath(); }
  else if (shape === 'hex') { for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + (i * Math.PI) / 3; ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } ctx.closePath(); }
  else if (shape === 'star') { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5; const rr = i % 2 ? r * 0.5 : r * 1.1; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } ctx.closePath(); }
  else ctx.arc(x, y, r, 0, Math.PI * 2);
}

// ---------- Objets pré-rendus (cache) ----------
const spriteCache = new Map();
const PAD = 1.35; // marge autour du rayon (reflets, ombres internes)
function cached(kind, color, r, s, draw) {
  const px = Math.max(4, Math.min(512, Math.round(r * s * PAD * 2 / 2) * 2));
  const key = `${kind}|${color}|${px}`;
  let c = spriteCache.get(key);
  if (!c) {
    if (spriteCache.size > 600) spriteCache.delete(spriteCache.keys().next().value);
    c = document.createElement('canvas'); c.width = c.height = px; const g = c.getContext('2d');
    const k = px / (r * PAD * 2); g.setTransform(k, 0, 0, k, px / 2, px / 2);
    draw(g, r, color); spriteCache.set(key, c);
  }
  return c;
}
const OBJ = {
  pellet(g, r, c) { const gr = g.createRadialGradient(-r * 0.3, -r * 0.3, 0, 0, 0, r * 1.3); gr.addColorStop(0, '#fff'); gr.addColorStop(0.35, c); gr.addColorStop(1, alphaOf(c, 0)); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r * 1.3, 0, 7); g.fill(); },
  coin(g, r) { const gr = g.createLinearGradient(-r, -r, r, r); gr.addColorStop(0, '#fff3b0'); gr.addColorStop(0.5, '#fbbf24'); gr.addColorStop(1, '#b45309'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.strokeStyle = '#92400e'; g.lineWidth = r * 0.14; g.stroke(); g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = r * 0.1; g.beginPath(); g.arc(0, 0, r * 0.62, 0, 7); g.stroke(); g.fillStyle = '#92400e'; g.font = `900 ${r * 1.1}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('★', 0, r * 0.05); },
  gem(g, r, c) { g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.9, -r * 0.3); g.lineTo(0, r); g.lineTo(-r * 0.9, -r * 0.3); g.closePath(); const gr = g.createLinearGradient(-r, -r, r, r); gr.addColorStop(0, shade(c, 0.6)); gr.addColorStop(1, shade(c, -0.35)); g.fillStyle = gr; g.fill(); g.strokeStyle = shade(c, -0.5); g.lineWidth = r * 0.1; g.stroke(); g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.moveTo(0, -r); g.lineTo(-r * 0.45, -r * 0.3); g.lineTo(0, -r * 0.05); g.closePath(); g.fill(); },
  star(g, r, c) { shapePath(g, 'star', 0, 0, r * 0.9); const gr = g.createRadialGradient(-r * 0.2, -r * 0.3, 0, 0, 0, r); gr.addColorStop(0, '#fffbe0'); gr.addColorStop(1, c); g.fillStyle = gr; g.fill(); g.strokeStyle = shade(c, -0.45); g.lineWidth = r * 0.1; g.lineJoin = 'round'; g.stroke(); },
  barrel(g, r) { const w = r * 0.85, hh = r; const gr = g.createLinearGradient(-w, 0, w, 0); gr.addColorStop(0, '#5b2c0f'); gr.addColorStop(0.45, '#b45f22'); gr.addColorStop(1, '#4a230b'); g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, w, hh, 0, 0, 7); g.fill(); g.fillStyle = '#7c3a12'; g.beginPath(); g.ellipse(0, -hh * 0.72, w * 0.68, hh * 0.24, 0, 0, 7); g.fill(); g.strokeStyle = '#3b1a06'; g.lineWidth = r * 0.08; g.stroke(); g.strokeStyle = '#9ca3af'; g.lineWidth = r * 0.12; for (const y of [-0.38, 0.38]) { g.beginPath(); g.ellipse(0, y * hh, w * 0.97, hh * 0.18, 0, 0, Math.PI); g.stroke(); } },
  crate(g, r) { const k = r * 0.92; g.fillStyle = '#a16207'; g.fillRect(-k, -k, k * 2, k * 2); g.strokeStyle = '#5c3a06'; g.lineWidth = r * 0.16; g.strokeRect(-k, -k, k * 2, k * 2); g.lineWidth = r * 0.07; for (const y of [-0.33, 0.33]) { g.beginPath(); g.moveTo(-k, y * k); g.lineTo(k, y * k); g.stroke(); } g.lineWidth = r * 0.16; g.beginPath(); g.moveTo(-k, k); g.lineTo(k, -k); g.stroke(); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(-k, -k, k * 2, k * 0.25); },
  plant(g, r) { g.fillStyle = '#b45309'; g.beginPath(); g.moveTo(-r * 0.5, r * 0.25); g.lineTo(r * 0.5, r * 0.25); g.lineTo(r * 0.38, r); g.lineTo(-r * 0.38, r); g.closePath(); g.fill(); g.fillStyle = '#7c2d12'; g.fillRect(-r * 0.55, r * 0.18, r * 1.1, r * 0.18); for (let i = 0; i < 6; i++) { const a = -Math.PI / 2 + (i - 2.5) * 0.45; g.save(); g.rotate(a + Math.PI / 2); g.fillStyle = i % 2 ? '#16a34a' : '#22c55e'; g.beginPath(); g.ellipse(0, -r * 0.55, r * 0.22, r * 0.6, 0, 0, 7); g.fill(); g.strokeStyle = '#14532d'; g.lineWidth = r * 0.05; g.beginPath(); g.moveTo(0, -r * 0.05); g.lineTo(0, -r * 1); g.stroke(); g.restore(); } },
  lamp(g, r) { const gl = g.createRadialGradient(0, -r * 0.3, 0, 0, -r * 0.3, r * 1.3); gl.addColorStop(0, 'rgba(253,224,71,.45)'); gl.addColorStop(1, 'rgba(253,224,71,0)'); g.fillStyle = gl; g.beginPath(); g.arc(0, -r * 0.3, r * 1.3, 0, 7); g.fill(); g.fillStyle = '#374151'; g.fillRect(-r * 0.07, -r * 0.2, r * 0.14, r * 1.05); g.beginPath(); g.ellipse(0, r * 0.85, r * 0.45, r * 0.14, 0, 0, 7); g.fill(); g.fillStyle = '#fde047'; g.beginPath(); g.moveTo(-r * 0.35, -r * 0.9); g.lineTo(r * 0.35, -r * 0.9); g.lineTo(r * 0.62, -r * 0.2); g.lineTo(-r * 0.62, -r * 0.2); g.closePath(); g.fill(); g.strokeStyle = '#a16207'; g.lineWidth = r * 0.07; g.stroke(); },
  chair(g, r) { g.fillStyle = '#7c4a1e'; g.fillRect(-r * 0.7, -r * 0.95, r * 1.4, r * 0.55); g.fillStyle = '#a0632a'; g.fillRect(-r * 0.75, -r * 0.2, r * 1.5, r * 0.5); g.fillStyle = '#5c3613'; for (const x of [-0.65, 0.5]) g.fillRect(x * r, r * 0.3, r * 0.15, r * 0.65); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(-r * 0.7, -r * 0.95, r * 1.4, r * 0.1); },
  vase(g, r) { const gr = g.createLinearGradient(-r, 0, r, 0); gr.addColorStop(0, '#1e3a8a'); gr.addColorStop(0.5, '#60a5fa'); gr.addColorStop(1, '#1e3a8a'); g.fillStyle = gr; g.beginPath(); g.moveTo(-r * 0.3, -r); g.lineTo(r * 0.3, -r); g.quadraticCurveTo(r * 0.2, -r * 0.55, r * 0.75, -r * 0.05); g.quadraticCurveTo(r * 0.85, r * 0.75, r * 0.35, r); g.lineTo(-r * 0.35, r); g.quadraticCurveTo(-r * 0.85, r * 0.75, -r * 0.75, -r * 0.05); g.quadraticCurveTo(-r * 0.2, -r * 0.55, -r * 0.3, -r); g.fill(); g.strokeStyle = '#fef3c7'; g.lineWidth = r * 0.08; g.beginPath(); g.moveTo(-r * 0.7, r * 0.1); g.quadraticCurveTo(0, r * 0.35, r * 0.7, r * 0.1); g.stroke(); },
  wood(g, r) { g.save(); g.rotate(-0.5); g.fillStyle = '#92400e'; g.fillRect(-r * 1.1, -r * 0.45, r * 2.2, r * 0.9); g.fillStyle = '#d6a36a'; g.beginPath(); g.ellipse(r * 1.1, 0, r * 0.25, r * 0.45, 0, 0, 7); g.fill(); g.strokeStyle = '#92400e'; g.lineWidth = r * 0.07; g.beginPath(); g.ellipse(r * 1.1, 0, r * 0.12, r * 0.22, 0, 0, 7); g.stroke(); g.strokeStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.moveTo(-r, -r * 0.1); g.lineTo(r * 0.8, -r * 0.15); g.stroke(); g.restore(); },
  tower(g, r, c) { g.fillStyle = shade(c, -0.45); g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); const gr = g.createRadialGradient(-r * 0.3, -r * 0.3, 0, 0, 0, r); gr.addColorStop(0, shade(c, 0.35)); gr.addColorStop(1, c); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r * 0.78, 0, 7); g.fill(); g.fillStyle = shade(c, -0.3); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; g.fillRect(Math.cos(a) * r * 0.82 - r * 0.12, Math.sin(a) * r * 0.82 - r * 0.12, r * 0.24, r * 0.24); } g.fillStyle = '#111827'; g.beginPath(); g.arc(0, 0, r * 0.25, 0, 7); g.fill(); },
  slot(g, r) { g.setLineDash([r * 0.35, r * 0.25]); g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = r * 0.12; g.beginPath(); g.arc(0, 0, r * 0.9, 0, 7); g.stroke(); g.fillStyle = 'rgba(255,255,255,.06)'; g.fill(); },
  peg(g, r) { const gr = g.createRadialGradient(-r * 0.35, -r * 0.35, 0, 0, 0, r); gr.addColorStop(0, '#cbd5e1'); gr.addColorStop(1, '#334155'); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); },
  marble(g, r, c) { const gr = g.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.05, 0, 0, r); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.25, shade(c, 0.4)); gr.addColorStop(1, shade(c, -0.45)); g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.strokeStyle = alphaOf('#ffffff', 0.55); g.lineWidth = r * 0.16; g.beginPath(); g.arc(0, 0, r * 0.55, 0.6, 2.4); g.stroke(); g.strokeStyle = shade(c, -0.55); g.lineWidth = r * 0.08; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); },
  spikes(g, r) { g.fillStyle = 'rgba(244,63,94,.18)'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.fillStyle = '#9ca3af'; for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, d = r * (i % 3 === 0 ? 0.15 : 0.55); const x = Math.cos(a) * d, y = Math.sin(a) * d; g.beginPath(); g.moveTo(x - r * 0.12, y + r * 0.1); g.lineTo(x, y - r * 0.25); g.lineTo(x + r * 0.12, y + r * 0.1); g.closePath(); g.fill(); } },
  syringe(g, r) { g.save(); g.rotate(-0.8); g.fillStyle = '#e0f2fe'; g.fillRect(-r * 0.25, -r, r * 0.5, r * 1.4); g.fillStyle = '#38bdf8'; g.fillRect(-r * 0.2, -r * 0.3, r * 0.4, r * 0.65); g.fillStyle = '#94a3b8'; g.fillRect(-r * 0.04, r * 0.4, r * 0.08, r * 0.6); g.fillRect(-r * 0.4, -r * 1.05, r * 0.8, r * 0.14); g.restore(); },
  statue(g, r, c) { g.fillStyle = '#57534e'; g.fillRect(-r * 0.7, r * 0.35, r * 1.4, r * 0.55); g.fillStyle = shade(c, 0.1); g.beginPath(); g.arc(0, -r * 0.55, r * 0.32, 0, 7); g.fill(); g.beginPath(); g.moveTo(-r * 0.45, r * 0.38); g.quadraticCurveTo(0, -r * 0.6, r * 0.45, r * 0.38); g.fill(); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = r * 0.06; g.stroke(); },
  shelter(g, r) { g.fillStyle = '#78350f'; g.fillRect(-r * 0.8, -r * 0.1, r * 1.6, r * 0.9); g.fillStyle = '#b91c1c'; g.beginPath(); g.moveTo(-r, -r * 0.05); g.lineTo(0, -r); g.lineTo(r, -r * 0.05); g.closePath(); g.fill(); g.fillStyle = '#fbbf24'; g.fillRect(-r * 0.18, r * 0.25, r * 0.36, r * 0.55); },
  mic(g, r) { g.fillStyle = '#f472b6'; g.beginPath(); g.ellipse(0, -r * 0.25, r * 0.35, r * 0.55, 0, 0, 7); g.fill(); g.strokeStyle = '#831843'; g.lineWidth = r * 0.12; g.beginPath(); g.arc(0, -r * 0.1, r * 0.55, 0.2, Math.PI - 0.2); g.moveTo(0, r * 0.45); g.lineTo(0, r * 0.85); g.stroke(); },
};
const OBJ_KINDS = new Set(Object.keys(OBJ));

// ---------- Personnages ----------
const ACCENT = { hunter: 'hat', guard: 'cap', zombie: 'zombie', mob: 'horns', thief: 'mask', guest: 'mask', hero: 'crown', ghost: 'ghost', sumo: 'band', climber: 'band' };
function drawCharacter(ctx, e, t, dir, kind) {
  const r = e.r, x = e.x, y = e.y; const c = e.c?.startsWith?.('fx:') ? e.c : cbColor(e.c) || '#94a3b8';
  const moving = Math.hypot(dir.x, dir.y) > 0.2;
  const bob = moving ? Math.sin(t / 90 + hash(e.id || '') * 6) * r * 0.06 : Math.sin(t / 600 + hash(e.id || '') * 6) * r * 0.025;
  // ombre au sol
  ctx.fillStyle = 'rgba(0,0,0,.32)'; ctx.beginPath(); ctx.ellipse(x, y + r * 0.85, r * 0.85, r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
  const yy = y + bob;
  if (kind === 'ghost') { ctx.globalAlpha *= 0.75; }
  shapePath(ctx, e.shape, x, yy, r);
  if (c.startsWith?.('fx:')) ctx.fillStyle = fxFill(ctx, c, x, yy, r);
  else { const g = ctx.createRadialGradient(x - r * 0.35, yy - r * 0.45, r * 0.1, x, yy, r * 1.15); g.addColorStop(0, shade(c, 0.45)); g.addColorStop(0.55, c); g.addColorStop(1, shade(c, -0.4)); ctx.fillStyle = g; }
  ctx.fill();
  ctx.lineWidth = Math.max(1.5, r * 0.1); ctx.strokeStyle = c.startsWith?.('fx:') ? 'rgba(0,0,0,.5)' : shade(c, -0.55); ctx.lineJoin = 'round'; ctx.stroke();
  // reflet
  ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.ellipse(x - r * 0.38, yy - r * 0.5, r * 0.26, r * 0.15, -0.6, 0, Math.PI * 2); ctx.fill();
  // yeux
  if (r >= 5) {
    const dx = Math.max(-1, Math.min(1, dir.x)), dy = Math.max(-1, Math.min(1, dir.y));
    const ex = x + dx * r * 0.18, ey = yy - r * 0.12 + dy * r * 0.12; const sp = r * 0.3, er = r * 0.2;
    const blink = ((t / 1000 + hash(e.id || e.label || '') * 9) % 4.2) < 0.12;
    for (const s of [-1, 1]) {
      const cx = ex + s * sp;
      if (kind === 'zombie') { ctx.strokeStyle = '#1a2e05'; ctx.lineWidth = r * 0.08; ctx.beginPath(); ctx.moveTo(cx - er * 0.7, ey - er * 0.7); ctx.lineTo(cx + er * 0.7, ey + er * 0.7); ctx.moveTo(cx + er * 0.7, ey - er * 0.7); ctx.lineTo(cx - er * 0.7, ey + er * 0.7); ctx.stroke(); continue; }
      ctx.fillStyle = '#fff';
      ctx.beginPath(); if (blink) ctx.ellipse(cx, ey, er, er * 0.18, 0, 0, Math.PI * 2); else ctx.ellipse(cx, ey, er, er * 1.15, 0, 0, Math.PI * 2); ctx.fill();
      if (!blink) { ctx.fillStyle = '#111827'; ctx.beginPath(); ctx.arc(cx + dx * er * 0.45, ey + dy * er * 0.45, er * 0.55, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx + dx * er * 0.45 - er * 0.2, ey + dy * er * 0.45 - er * 0.25, er * 0.18, 0, Math.PI * 2); ctx.fill(); }
      if (kind === 'mob' || kind === 'hunter' || kind === 'guard') { ctx.strokeStyle = '#111827'; ctx.lineWidth = r * 0.09; ctx.beginPath(); ctx.moveTo(cx - er * 1.1 * s, ey - er * 1.5); ctx.lineTo(cx + er * 0.9 * s, ey - er * 0.9); ctx.stroke(); }
    }
  }
  // accessoire de rôle
  const acc = ACCENT[kind];
  if (acc === 'hat') { ctx.fillStyle = '#1f2937'; ctx.beginPath(); ctx.ellipse(x, yy - r * 0.78, r * 0.95, r * 0.22, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(x - r * 0.5, yy - r * 1.35, r, r * 0.6); ctx.fillStyle = '#b91c1c'; ctx.fillRect(x - r * 0.5, yy - r * 0.95, r, r * 0.14); }
  else if (acc === 'cap') { ctx.fillStyle = '#1e3a8a'; ctx.beginPath(); ctx.arc(x, yy - r * 0.6, r * 0.62, Math.PI, 0); ctx.fill(); ctx.fillRect(x - r * 0.1, yy - r * 0.65, r * 0.95, r * 0.16); ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.arc(x, yy - r * 0.85, r * 0.12, 0, Math.PI * 2); ctx.fill(); }
  else if (acc === 'horns') { ctx.fillStyle = '#fef3c7'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x + s * r * 0.45, yy - r * 0.7); ctx.lineTo(x + s * r * 0.85, yy - r * 1.3); ctx.lineTo(x + s * r * 0.2, yy - r * 0.85); ctx.closePath(); ctx.fill(); } }
  else if (acc === 'mask') { ctx.fillStyle = kind === 'guest' ? '#fbbf24' : 'rgba(17,24,39,.92)'; ctx.beginPath(); ctx.ellipse(x, yy - r * 0.12, r * 0.8, r * 0.3, 0, 0, Math.PI * 2); for (const s of [-1, 1]) { ctx.moveTo(x + s * r * 0.3 + r * 0.2, yy - r * 0.12); ctx.ellipse(x + s * r * 0.3, yy - r * 0.12, r * 0.2, r * 0.15, 0, 0, Math.PI * 2); } ctx.fill('evenodd'); if (kind === 'guest') { ctx.strokeStyle = '#f472b6'; ctx.lineWidth = r * 0.08; ctx.beginPath(); ctx.moveTo(x + r * 0.7, yy - r * 0.3); ctx.quadraticCurveTo(x + r * 1.1, yy - r * 1, x + r * 0.6, yy - r * 1.2); ctx.stroke(); } }
  else if (acc === 'crown') { ctx.fillStyle = '#facc15'; ctx.beginPath(); ctx.moveTo(x - r * 0.5, yy - r * 0.75); ctx.lineTo(x - r * 0.5, yy - r * 1.2); ctx.lineTo(x - r * 0.22, yy - r * 0.95); ctx.lineTo(x, yy - r * 1.3); ctx.lineTo(x + r * 0.22, yy - r * 0.95); ctx.lineTo(x + r * 0.5, yy - r * 1.2); ctx.lineTo(x + r * 0.5, yy - r * 0.75); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#a16207'; ctx.lineWidth = r * 0.06; ctx.stroke(); }
  else if (acc === 'band') { ctx.fillStyle = '#ef4444'; ctx.fillRect(x - r * 0.85, yy - r * 0.62, r * 1.7, r * 0.18); }
  if (kind === 'ghost') ctx.globalAlpha /= 0.75;
}

// ---------- Point d'entrée ----------
/** Sprite à utiliser : explicite (e.sprite), sinon personnage pour les joueurs, sinon forme brillante. */
function kindOf(e) { if (e.sprite) return e.sprite; if (e.id || e.me || (e.label && e.r >= 10 && !e.alpha)) return 'char'; return 'glossy'; }

export function drawEnt(ctx, e, t, s, dir) {
  const kind = kindOf(e);
  ctx.globalAlpha = e.alpha ?? 1;
  if (OBJ_KINDS.has(kind)) {
    const c = cbColor(e.c) || '#94a3b8';
    const img = cached(kind, c, e.r, s, OBJ[kind]);
    const sz = e.r * PAD * 2;
    if (kind !== 'pellet' && kind !== 'slot' && kind !== 'spikes') { ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(e.x + e.r * 0.15, e.y + e.r * 0.9, e.r * 0.8, e.r * 0.25, 0, 0, Math.PI * 2); ctx.fill(); }
    const pulse = kind === 'coin' || kind === 'gem' || kind === 'star' ? 1 + Math.sin(t / 260 + e.x) * 0.06 : 1;
    ctx.drawImage(img, e.x - (sz * pulse) / 2, e.y - (sz * pulse) / 2, sz * pulse, sz * pulse);
  } else if (kind === 'glossy') {
    const c = cbColor(e.c) || '#94a3b8';
    shapePath(ctx, e.shape, e.x, e.y, e.r);
    if (e.alpha != null && e.alpha < 0.6) { const g = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, e.r); g.addColorStop(0, alphaOf(c, 0.75)); g.addColorStop(1, alphaOf(c, 0.05)); ctx.fillStyle = g; ctx.fill(); }
    else { const g = ctx.createRadialGradient(e.x - e.r * 0.35, e.y - e.r * 0.4, e.r * 0.05, e.x, e.y, e.r * 1.1); g.addColorStop(0, shade(c, 0.5)); g.addColorStop(1, shade(c, -0.3)); ctx.fillStyle = g; ctx.fill(); ctx.lineWidth = Math.max(1, e.r * 0.09); ctx.strokeStyle = shade(c, -0.55); ctx.stroke(); }
  } else if (kind === 'bolt') {
    const g = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, e.r); g.addColorStop(0, 'rgba(250,204,21,.55)'); g.addColorStop(1, 'rgba(250,204,21,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 4; ctx.shadowColor = '#facc15'; ctx.shadowBlur = 16; ctx.beginPath(); let px = e.x + (Math.sin(t / 50) * 8), py = e.y - e.r; ctx.moveTo(px, py); for (let i = 1; i <= 6; i++) { px = e.x + Math.sin(t / 37 + i * 2.1) * e.r * 0.25; py = e.y - e.r + (i / 6) * e.r; ctx.lineTo(px, py); } ctx.stroke(); ctx.shadowBlur = 0;
  } else if (kind === 'ping') {
    const k = (t / 900) % 1; ctx.strokeStyle = cbColor(e.c) || '#fde68a'; ctx.lineWidth = 3; ctx.globalAlpha = (e.alpha ?? 0.8) * (1 - k); ctx.beginPath(); ctx.arc(e.x, e.y, e.r * (0.4 + k * 0.8), 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = (e.alpha ?? 0.6); ctx.beginPath(); ctx.arc(e.x, e.y, e.r * 0.25, 0, Math.PI * 2); ctx.fillStyle = alphaOf(cbColor(e.c) || '#fde68a', 0.5); ctx.fill();
  } else drawCharacter(ctx, e, t, dir || { x: 0, y: 0.3 }, kind === 'char' ? '' : kind);
  // anneau (soi-même, cosmétique, rôle)
  if (e.ring || e.me) {
    const fx = e.ring?.startsWith?.('fx:');
    ctx.strokeStyle = fx ? fxFill(ctx, e.ring) : cbColor(e.ring) || '#fff'; ctx.lineWidth = fx ? 4 : e.me ? 3 : 2.5;
    if (fx) { ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = 12; }
    ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 4, 0, Math.PI * 2);
    if (e.me && !e.ring) { ctx.setLineDash([6, 5]); ctx.lineDashOffset = -t / 60; }
    ctx.stroke(); ctx.setLineDash([]); ctx.shadowBlur = 0;
  }
  ctx.globalAlpha = 1;
  if (e.label) {
    const big = e.me; const fk = ctx.__k || 1; ctx.font = `700 ${(big ? 14 : 12) * fk}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    const ly = e.y - e.r - (kindOf(e) === 'char' || ACCENT[kindOf(e)] ? 10 : 6) * fk - (ACCENT[kindOf(e)] === 'hat' || ACCENT[kindOf(e)] === 'crown' ? e.r * 0.45 : 0);
    ctx.lineWidth = 3.5 * fk; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.strokeText(e.label, e.x, ly); ctx.fillStyle = big ? '#fff' : 'rgba(255,255,255,.9)'; ctx.fillText(e.label, e.x, ly);
  }
}

/** Brouillard de vision : halo doux plutôt qu'un bord net. */
export function drawFog(ctx, fog, vp) {
  const g = ctx.createRadialGradient(fog.x, fog.y, fog.r * 0.72, fog.x, fog.y, fog.r * 1.04);
  g.addColorStop(0, 'rgba(3,4,8,0)'); g.addColorStop(1, 'rgba(3,4,8,.88)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(fog.x, fog.y, fog.r * 1.04, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(3,4,8,.88)'; ctx.beginPath(); ctx.rect(vp.x - 10, vp.y - 10, vp.w + 20, vp.h + 20); ctx.arc(fog.x, fog.y, fog.r * 1.04, 0, Math.PI * 2, true); ctx.fill('evenodd');
}
