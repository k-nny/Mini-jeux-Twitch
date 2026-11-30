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

// ---------- Motifs du corps (dessinés dans la silhouette) ----------
function starPath(ctx, x, y, r, n = 5) { ctx.beginPath(); for (let i = 0; i < n * 2; i++) { const a = -Math.PI / 2 + (i * Math.PI) / n; const rr = i % 2 ? r * 0.45 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } ctx.closePath(); }
function heartPath(ctx, x, y, r) { ctx.beginPath(); ctx.moveTo(x, y + r * 0.9); ctx.bezierCurveTo(x - r * 1.3, y - r * 0.1, x - r * 0.6, y - r * 1.1, x, y - r * 0.35); ctx.bezierCurveTo(x + r * 0.6, y - r * 1.1, x + r * 1.3, y - r * 0.1, x, y + r * 0.9); ctx.closePath(); }
const PATTERNS = {
  rayures(ctx, x, y, r, c) { ctx.strokeStyle = shade(c, -0.3); ctx.globalAlpha *= 0.55; ctx.lineWidth = r * 0.2; for (let k = -3; k <= 3; k++) { ctx.beginPath(); ctx.moveTo(x - r * 1.4 + k * r * 0.45, y + r * 1.2); ctx.lineTo(x + r * 0.4 + k * r * 0.45, y - r * 1.2); ctx.stroke(); } },
  pois(ctx, x, y, r, c) { ctx.fillStyle = shade(c, 0.55); ctx.globalAlpha *= 0.7; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const px = x + i * r * 0.5 + (j % 2 ? r * 0.25 : 0), py = y + j * r * 0.45; ctx.beginPath(); ctx.arc(px, py, r * 0.11, 0, 7); ctx.fill(); } },
  degrade(ctx, x, y, r) { const g = ctx.createLinearGradient(x, y - r, x, y + r); g.addColorStop(0, 'rgba(255,201,40,.75)'); g.addColorStop(0.55, 'rgba(255,79,139,.55)'); g.addColorStop(1, 'rgba(91,33,182,.7)'); ctx.fillStyle = g; ctx.fillRect(x - r * 1.3, y - r * 1.3, r * 2.6, r * 2.6); },
  carreaux(ctx, x, y, r, c) { ctx.fillStyle = shade(c, -0.35); ctx.globalAlpha *= 0.5; const q = r * 0.42; for (let i = -4; i < 4; i++) for (let j = -4; j < 4; j++) if ((i + j) % 2 === 0) ctx.fillRect(x + i * q, y + j * q, q, q); },
  etoiles(ctx, x, y, r) { ctx.fillStyle = '#fff8d6'; ctx.globalAlpha *= 0.9; for (const [dx, dy, k] of [[-0.45, -0.1, 0.16], [0.35, 0.35, 0.12], [0.1, -0.55, 0.1], [-0.15, 0.55, 0.09], [0.6, -0.2, 0.08]]) { starPath(ctx, x + dx * r, y + dy * r, r * k); ctx.fill(); } },
  zebre(ctx, x, y, r) { ctx.fillStyle = 'rgba(17,12,30,.75)'; for (let k = -3; k <= 3; k++) { ctx.beginPath(); const yy = y + k * r * 0.38; ctx.moveTo(x - r * 1.2, yy); ctx.quadraticCurveTo(x - r * 0.3, yy - r * 0.22, x + r * 0.2, yy + r * 0.05); ctx.quadraticCurveTo(x + r * 0.7, yy + r * 0.2, x + r * 1.2, yy - r * 0.05); ctx.lineTo(x + r * 1.2, yy + r * 0.09); ctx.quadraticCurveTo(x + r * 0.6, yy + r * 0.3, x + r * 0.1, yy + r * 0.15); ctx.quadraticCurveTo(x - r * 0.4, yy - r * 0.05, x - r * 1.2, yy + r * 0.12); ctx.fill(); } },
  galaxie(ctx, x, y, r, c, t) { const g = ctx.createRadialGradient(x + r * 0.2, y + r * 0.1, r * 0.1, x, y, r * 1.2); g.addColorStop(0, 'rgba(236,72,153,.75)'); g.addColorStop(0.5, 'rgba(76,29,149,.85)'); g.addColorStop(1, 'rgba(10,8,40,.95)'); ctx.fillStyle = g; ctx.fillRect(x - r * 1.3, y - r * 1.3, r * 2.6, r * 2.6); ctx.fillStyle = '#fff'; for (let i = 0; i < 9; i++) { const a = i * 2.39 + t / 4000, d = r * (0.15 + ((i * 37) % 10) / 12); ctx.globalAlpha = 0.5 + 0.5 * Math.abs(Math.sin(t / 500 + i)); ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r * 0.04 + (i % 3) * r * 0.015, 0, 7); ctx.fill(); } },
  flammes(ctx, x, y, r, c, t) { for (const [col, k, h] of [['rgba(239,68,68,.85)', 1, 1], ['rgba(251,146,60,.9)', 0.75, 0.8], ['rgba(253,224,71,.9)', 0.5, 0.55]]) { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x - r * 1.2, y + r * 1.2); for (let i = 0; i <= 6; i++) { const px = x - r * 1.2 + (i / 6) * r * 2.4; const py = y + r * (1 - h * (0.9 + 0.35 * Math.sin(t / 120 + i * 1.7 + k * 3))) * (i % 2 ? 1 : 0.55 + 0.45 * h); ctx.lineTo(px, py); } ctx.lineTo(x + r * 1.2, y + r * 1.2); ctx.closePath(); ctx.fill(); } },
  dore(ctx, x, y, r, c, t) { const g = ctx.createLinearGradient(x - r, y - r, x + r, y + r); g.addColorStop(0, 'rgba(255,247,200,.95)'); g.addColorStop(0.35, 'rgba(251,191,36,.9)'); g.addColorStop(0.6, 'rgba(180,83,9,.85)'); g.addColorStop(1, 'rgba(253,230,138,.9)'); ctx.fillStyle = g; ctx.fillRect(x - r * 1.3, y - r * 1.3, r * 2.6, r * 2.6); const sx = x - r * 1.5 + ((t / 9) % (r * 4)); ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.beginPath(); ctx.moveTo(sx, y - r * 1.3); ctx.lineTo(sx + r * 0.35, y - r * 1.3); ctx.lineTo(sx - r * 0.25, y + r * 1.3); ctx.lineTo(sx - r * 0.6, y + r * 1.3); ctx.fill(); },
};

// ---------- Regards ----------
function drawEyes(ctx, style, x, yy, r, dir, t, seed, kind) {
  const dx = Math.max(-1, Math.min(1, dir.x)), dy = Math.max(-1, Math.min(1, dir.y));
  const ex = x + dx * r * 0.18, ey = yy - r * 0.12 + dy * r * 0.12; const sp = r * 0.3, er = r * (style === 'mignon' ? 0.26 : 0.2);
  const blink = ((t / 1000 + seed * 9) % 4.2) < 0.12;
  const pupil = (cx, k = 0.55) => { ctx.fillStyle = '#120f24'; ctx.beginPath(); ctx.arc(cx + dx * er * 0.45, ey + dy * er * 0.45, er * k, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx + dx * er * 0.45 - er * 0.2, ey + dy * er * 0.45 - er * 0.25, er * 0.18, 0, 7); ctx.fill(); };
  const white = (cx, flat = 1) => { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(cx, ey, er, er * 1.15 * flat, 0, 0, 7); ctx.fill(); };
  ctx.lineCap = 'round';
  if (kind === 'zombie') { ctx.strokeStyle = '#1a2e05'; ctx.lineWidth = r * 0.08; for (const s of [-1, 1]) { const cx = ex + s * sp; ctx.beginPath(); ctx.moveTo(cx - er * 0.7, ey - er * 0.7); ctx.lineTo(cx + er * 0.7, ey + er * 0.7); ctx.moveTo(cx + er * 0.7, ey - er * 0.7); ctx.lineTo(cx - er * 0.7, ey + er * 0.7); ctx.stroke(); } return; }
  if (style === 'robot') { const w = r * 1.15, hh = r * 0.34; ctx.fillStyle = '#0b1020'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - w / 2, ey - hh / 2, w, hh, hh / 2) : ctx.rect(x - w / 2, ey - hh / 2, w, hh); ctx.fill(); const sx = x - w / 2 + hh / 2 + ((Math.sin(t / 400) + 1) / 2) * (w - hh); const g = ctx.createRadialGradient(sx, ey, 0, sx, ey, hh); g.addColorStop(0, '#67e8f9'); g.addColorStop(1, 'rgba(103,232,249,0)'); ctx.fillStyle = g; ctx.fillRect(x - w / 2, ey - hh / 2, w, hh); ctx.strokeStyle = '#22d3ee'; ctx.lineWidth = r * 0.05; ctx.stroke(); return; }
  for (const s of [-1, 1]) {
    const cx = ex + s * sp;
    if (style === 'joyeux' || (style === 'malin' && s === 1)) { ctx.strokeStyle = '#120f24'; ctx.lineWidth = r * 0.09; ctx.beginPath(); ctx.arc(cx, ey + er * 0.35, er * 0.85, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); continue; }
    if (blink && style !== 'etoiles' && style !== 'coeur') { ctx.strokeStyle = '#120f24'; ctx.lineWidth = r * 0.07; ctx.beginPath(); ctx.moveTo(cx - er, ey); ctx.lineTo(cx + er, ey); ctx.stroke(); continue; }
    if (style === 'etoiles') { white(cx); ctx.fillStyle = '#f59e0b'; starPath(ctx, cx + dx * er * 0.3, ey + dy * er * 0.3, er * (0.8 + 0.12 * Math.sin(t / 200)), 5); ctx.fill(); continue; }
    if (style === 'coeur') { white(cx); ctx.fillStyle = '#ff4f8b'; heartPath(ctx, cx + dx * er * 0.3, ey + dy * er * 0.3, er * (0.62 + 0.08 * Math.sin(t / 180))); ctx.fill(); continue; }
    white(cx); pupil(cx, style === 'mignon' ? 0.68 : 0.55);
    if (style === 'mignon') { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx + er * 0.25, ey + er * 0.3, er * 0.12, 0, 7); ctx.fill(); }
    if (style === 'endormi') { ctx.fillStyle = 'rgba(18,15,36,.85)'; ctx.beginPath(); ctx.ellipse(cx, ey - er * 0.35, er * 1.08, er * 0.85, 0, Math.PI, 0); ctx.fill(); }
    if (style === 'determine' || kind === 'mob' || kind === 'hunter' || kind === 'guard') { ctx.strokeStyle = '#120f24'; ctx.lineWidth = r * 0.09; ctx.beginPath(); ctx.moveTo(cx - er * 1.1 * s, ey - er * 1.5); ctx.lineTo(cx + er * 0.9 * s, ey - er * 0.9); ctx.stroke(); }
  }
  if (style === 'joyeux' || style === 'mignon') { ctx.fillStyle = 'rgba(255,79,139,.35)'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(ex + s * sp * 1.55, ey + er * 1.3, er * 0.55, er * 0.3, 0, 0, 7); ctx.fill(); } }
}

// ---------- Accessoires dessinés (identifiants = émojis du catalogue, pour rester compatibles) ----------
const GOLD = (ctx, x0, y0, x1, y1) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, '#fff3b0'); g.addColorStop(0.5, '#fbbf24'); g.addColorStop(1, '#b45309'); return g; };
const ACCS = {
  '🧢'(ctx, x, y, r) { ctx.fillStyle = '#ff4f8b'; ctx.beginPath(); ctx.arc(x, y - r * 0.55, r * 0.7, Math.PI, 0); ctx.fill(); ctx.fillStyle = '#c0145a'; ctx.beginPath(); ctx.ellipse(x + r * 0.55, y - r * 0.55, r * 0.6, r * 0.13, 0.05, 0, 7); ctx.fill(); ctx.fillStyle = '#fff3df'; ctx.beginPath(); ctx.arc(x, y - r * 1.22, r * 0.1, 0, 7); ctx.fill(); return 0.35; },
  '🎩'(ctx, x, y, r) { ctx.fillStyle = '#17121f'; ctx.beginPath(); ctx.ellipse(x, y - r * 0.78, r * 0.9, r * 0.2, 0, 0, 7); ctx.fill(); ctx.fillRect(x - r * 0.5, y - r * 1.65, r, r * 0.9); ctx.fillStyle = '#ff4f8b'; ctx.fillRect(x - r * 0.5, y - r * 1.02, r, r * 0.16); ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.fillRect(x - r * 0.42, y - r * 1.6, r * 0.12, r * 0.5); return 0.95; },
  '🕶️'(ctx, x, y, r) { ctx.fillStyle = '#0b0b14'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x + s * r * 0.32 - r * 0.27, y - r * 0.3, r * 0.54, r * 0.34, r * 0.12) : ctx.rect(x + s * r * 0.32 - r * 0.27, y - r * 0.3, r * 0.54, r * 0.34); ctx.fill(); } ctx.fillRect(x - r * 0.1, y - r * 0.22, r * 0.2, r * 0.07); ctx.fillStyle = 'rgba(125,211,252,.55)'; for (const s of [-1, 1]) ctx.fillRect(x + s * r * 0.32 - r * 0.18, y - r * 0.25, r * 0.12, r * 0.08); return 0; },
  '🎧'(ctx, x, y, r) { ctx.strokeStyle = '#1f1b2e'; ctx.lineWidth = r * 0.14; ctx.beginPath(); ctx.arc(x, y - r * 0.1, r * 0.95, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke(); for (const s of [-1, 1]) { ctx.fillStyle = '#ff4f8b'; ctx.beginPath(); ctx.ellipse(x + s * r * 0.92, y - r * 0.05, r * 0.2, r * 0.32, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#1f1b2e'; ctx.beginPath(); ctx.ellipse(x + s * r * 0.98, y - r * 0.05, r * 0.08, r * 0.2, 0, 0, 7); ctx.fill(); } return 0.25; },
  '🐱'(ctx, x, y, r, c) { for (const s of [-1, 1]) { ctx.fillStyle = shade(c, -0.15); ctx.beginPath(); ctx.moveTo(x + s * r * 0.2, y - r * 0.85); ctx.lineTo(x + s * r * 0.72, y - r * 1.4); ctx.lineTo(x + s * r * 0.8, y - r * 0.6); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#ffb3cf'; ctx.beginPath(); ctx.moveTo(x + s * r * 0.36, y - r * 0.85); ctx.lineTo(x + s * r * 0.68, y - r * 1.2); ctx.lineTo(x + s * r * 0.7, y - r * 0.75); ctx.closePath(); ctx.fill(); } ctx.strokeStyle = 'rgba(18,15,36,.5)'; ctx.lineWidth = r * 0.03; for (const s of [-1, 1]) for (const k of [-0.08, 0.06]) { ctx.beginPath(); ctx.moveTo(x + s * r * 0.35, y + r * 0.28 + k * r); ctx.lineTo(x + s * r * 0.85, y + r * 0.22 + k * r * 2); ctx.stroke(); } return 0.45; },
  '⭐'(ctx, x, y, r, c, t) { ctx.fillStyle = GOLD(ctx, x, y - r, x + r, y); starPath(ctx, x + r * 0.55, y - r * 0.75, r * (0.32 + 0.03 * Math.sin(t / 250))); ctx.fill(); ctx.strokeStyle = '#92400e'; ctx.lineWidth = r * 0.04; ctx.stroke(); return 0.15; },
  '💎'(ctx, x, y, r) { ctx.strokeStyle = '#e5e7eb'; ctx.lineWidth = r * 0.08; ctx.beginPath(); ctx.arc(x, y + r * 0.05, r * 0.85, Math.PI * 1.2, Math.PI * 1.8); ctx.stroke(); ctx.fillStyle = '#67e8f9'; ctx.beginPath(); ctx.moveTo(x, y - r * 1.25); ctx.lineTo(x + r * 0.2, y - r * 1.0); ctx.lineTo(x, y - r * 0.75); ctx.lineTo(x - r * 0.2, y - r * 1.0); ctx.closePath(); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.beginPath(); ctx.moveTo(x, y - r * 1.25); ctx.lineTo(x - r * 0.08, y - r * 1.02); ctx.lineTo(x, y - r * 0.98); ctx.fill(); return 0.35; },
  '🐉'(ctx, x, y, r, c, t) { const flap = Math.sin(t / 180) * 0.15; for (const s of [-1, 1]) { ctx.fillStyle = '#7c3aed'; ctx.beginPath(); ctx.moveTo(x + s * r * 0.8, y); ctx.lineTo(x + s * r * (1.7 + flap), y - r * (0.9 - flap)); ctx.lineTo(x + s * r * 1.5, y - r * 0.2); ctx.lineTo(x + s * r * 1.75, y + r * 0.1); ctx.lineTo(x + s * r * 1.2, y + r * 0.25); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#fef3c7'; ctx.beginPath(); ctx.moveTo(x + s * r * 0.35, y - r * 0.78); ctx.quadraticCurveTo(x + s * r * 0.55, y - r * 1.5, x + s * r * 0.95, y - r * 1.45); ctx.quadraticCurveTo(x + s * r * 0.7, y - r * 1.2, x + s * r * 0.65, y - r * 0.68); ctx.closePath(); ctx.fill(); } return 0.55; },
  '🔥'(ctx, x, y, r, c, t) { for (const [col, k] of [['#ef4444', 1], ['#fb923c', 0.72], ['#fde047', 0.45]]) { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x - r * 0.45 * k, y - r * 0.8); for (let i = 0; i <= 4; i++) { const px = x - r * 0.45 * k + (i / 4) * r * 0.9 * k; const py = y - r * 0.8 - r * k * (i % 2 ? 0.55 : 0.85 + 0.15 * Math.sin(t / 90 + i)); ctx.lineTo(px, py); } ctx.lineTo(x + r * 0.45 * k, y - r * 0.8); ctx.closePath(); ctx.fill(); } return 0.8; },
  '🏆'(ctx, x, y, r) { // couronne de lauriers : deux branches qui se rejoignent au-dessus de la tête
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const a = s === -1 ? Math.PI * (1.08 + i * 0.07) : Math.PI * (1.92 - i * 0.07); ctx.save(); ctx.translate(x + Math.cos(a) * r * 0.98, y + Math.sin(a) * r * 0.98); ctx.rotate(a + (s === -1 ? 0.5 : -0.5)); ctx.fillStyle = i % 2 ? '#d97706' : '#fcd34d'; ctx.strokeStyle = '#92400e'; ctx.lineWidth = r * 0.02; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.08, r * 0.2, 0, 0, 7); ctx.fill(); ctx.stroke(); ctx.restore(); }
    ctx.fillStyle = GOLD(ctx, x, y - r * 1.1, x, y - r * 0.85); ctx.beginPath(); ctx.arc(x, y - r * 1.02, r * 0.1, 0, 7); ctx.fill(); return 0.3; },
  '🧭'(ctx, x, y, r) { ctx.fillStyle = '#d6b37a'; ctx.beginPath(); ctx.ellipse(x, y - r * 0.68, r * 1.05, r * 0.22, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(x, y - r * 0.72, r * 0.62, Math.PI, 0); ctx.fill(); ctx.fillStyle = '#7c5a2a'; ctx.fillRect(x - r * 0.62, y - r * 0.82, r * 1.24, r * 0.12); return 0.6; },
  '🎉'(ctx, x, y, r, c, t) { ctx.save(); ctx.translate(x + r * 0.15, y - r * 0.8); ctx.rotate(0.25); ctx.beginPath(); ctx.moveTo(-r * 0.4, 0); ctx.lineTo(0, -r * 1.05); ctx.lineTo(r * 0.4, 0); ctx.closePath(); ctx.fillStyle = '#ffc928'; ctx.fill(); ctx.clip(); ctx.strokeStyle = '#ff4f8b'; ctx.lineWidth = r * 0.12; for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.moveTo(-r * 0.6, -k * r * 0.3); ctx.lineTo(r * 0.6, -k * r * 0.3 - r * 0.25); ctx.stroke(); } ctx.restore(); ctx.fillStyle = '#3ce0b0'; ctx.beginPath(); ctx.arc(x + r * 0.42, y - r * 1.82, r * 0.12, 0, 7); ctx.fill(); for (let i = 0; i < 5; i++) { ctx.fillStyle = ['#ff4f8b', '#ffc928', '#3ce0b0', '#7dd3fc', '#c4b5fd'][i]; const a = i * 1.26 + t / 600; ctx.fillRect(x + Math.cos(a) * r * 1.2, y - r * 0.6 + Math.sin(a) * r * 0.4, r * 0.09, r * 0.09); } return 1.1; },
  '🔱'(ctx, x, y, r, c, t) { ctx.fillStyle = GOLD(ctx, x - r, y - r * 1.5, x + r, y - r * 0.7); ctx.beginPath(); ctx.moveTo(x - r * 0.62, y - r * 0.72); for (const [px, py] of [[-0.62, -1.15], [-0.4, -0.95], [-0.22, -1.25], [0, -1.6], [0.22, -1.25], [0.4, -0.95], [0.62, -1.15], [0.62, -0.72]]) ctx.lineTo(x + px * r, y + py * r); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#92400e'; ctx.lineWidth = r * 0.04; ctx.stroke(); ctx.fillStyle = `hsl(${(t / 10) % 360},90%,65%)`; ctx.beginPath(); ctx.arc(x, y - r * 0.95, r * 0.1, 0, 7); ctx.fill(); return 0.75; },
  '🐰'(ctx, x, y, r, c) { for (const s of [-1, 1]) { ctx.save(); ctx.translate(x + s * r * 0.35, y - r * 0.8); ctx.rotate(s * 0.18); ctx.fillStyle = shade(c, 0.2); ctx.beginPath(); ctx.ellipse(0, -r * 0.55, r * 0.2, r * 0.62, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#ffb3cf'; ctx.beginPath(); ctx.ellipse(0, -r * 0.55, r * 0.09, r * 0.45, 0, 0, 7); ctx.fill(); ctx.restore(); } return 1.15; },
  '🥷'(ctx, x, y, r, c, t) { ctx.fillStyle = '#17121f'; ctx.fillRect(x - r * 0.98, y - r * 0.62, r * 1.96, r * 0.24); ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.arc(x, y - r * 0.5, r * 0.07, 0, 7); ctx.fill(); ctx.strokeStyle = '#17121f'; ctx.lineWidth = r * 0.12; const w = Math.sin(t / 150) * r * 0.12; ctx.beginPath(); ctx.moveTo(x + r * 0.95, y - r * 0.5); ctx.quadraticCurveTo(x + r * 1.3, y - r * 0.45 + w, x + r * 1.55, y - r * 0.2 + w); ctx.moveTo(x + r * 0.95, y - r * 0.5); ctx.quadraticCurveTo(x + r * 1.25, y - r * 0.2 - w, x + r * 1.4, y + r * 0.05 - w); ctx.stroke(); return 0; },
  '😇'(ctx, x, y, r, c, t) { const b = Math.sin(t / 400) * r * 0.06; ctx.strokeStyle = '#fde68a'; ctx.lineWidth = r * 0.12; ctx.shadowColor = '#fde047'; ctx.shadowBlur = r * 0.6; ctx.beginPath(); ctx.ellipse(x, y - r * 1.2 + b, r * 0.6, r * 0.16, 0, 0, 7); ctx.stroke(); ctx.shadowBlur = 0; return 0.5; },
  '🤠'(ctx, x, y, r) { ctx.fillStyle = '#92400e'; ctx.beginPath(); ctx.moveTo(x - r * 1.25, y - r * 0.8); ctx.quadraticCurveTo(x, y - r * 0.45, x + r * 1.25, y - r * 0.8); ctx.quadraticCurveTo(x, y - r * 0.6, x - r * 1.25, y - r * 0.8); ctx.fill(); ctx.beginPath(); ctx.moveTo(x - r * 0.55, y - r * 0.72); ctx.quadraticCurveTo(x - r * 0.6, y - r * 1.5, x - r * 0.15, y - r * 1.35); ctx.quadraticCurveTo(x, y - r * 1.2, x + r * 0.15, y - r * 1.35); ctx.quadraticCurveTo(x + r * 0.6, y - r * 1.5, x + r * 0.55, y - r * 0.72); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#3b1a06'; ctx.fillRect(x - r * 0.55, y - r * 0.9, r * 1.1, r * 0.12); return 0.7; },
  '👑'(ctx, x, y, r, c, t) { ctx.fillStyle = GOLD(ctx, x - r, y - r * 1.4, x + r, y - r * 0.7); ctx.beginPath(); ctx.moveTo(x - r * 0.6, y - r * 0.72); ctx.lineTo(x - r * 0.68, y - r * 1.3); ctx.lineTo(x - r * 0.32, y - r * 1.0); ctx.lineTo(x, y - r * 1.42); ctx.lineTo(x + r * 0.32, y - r * 1.0); ctx.lineTo(x + r * 0.68, y - r * 1.3); ctx.lineTo(x + r * 0.6, y - r * 0.72); ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#92400e'; ctx.lineWidth = r * 0.04; ctx.stroke(); for (const [px, col] of [[-0.35, '#ef4444'], [0, '#3b82f6'], [0.35, '#22c55e']]) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x + px * r, y - r * 0.86, r * 0.08, 0, 7); ctx.fill(); } ctx.fillStyle = 'rgba(255,255,255,.7)'; const k = (t / 1200) % 1; ctx.globalAlpha *= Math.max(0, 1 - Math.abs(k - 0.5) * 4); starPath(ctx, x + r * 0.5, y - r * 1.25, r * 0.12, 4); ctx.fill(); ctx.globalAlpha = 1; return 0.7; },
};
const ACC_TOP = (acc) => ({ '🎩': 0.95, '🎉': 1.1, '🐰': 1.15, '🔥': 0.8, '🔱': 0.75, '👑': 0.7, '🤠': 0.7, '🧭': 0.6, '🐉': 0.55, '😇': 0.5, '🐱': 0.45 })[acc] ?? 0.3;

function drawCharacter(ctx, e, t, dir, kind) {
  const r = e.r, x = e.x, y = e.y; const c = e.c?.startsWith?.('fx:') ? e.c : cbColor(e.c) || '#94a3b8';
  const seed = hash(e.id || e.label || '');
  const moving = Math.hypot(dir.x, dir.y) > 0.2;
  const bob = moving ? Math.sin(t / 90 + seed * 6) * r * 0.06 : Math.sin(t / 600 + seed * 6) * r * 0.025;
  // aura : halo lumineux + étincelles en orbite (cosmétique)
  if (e.ring && r >= 6 && !ACCENT[kind]) {
    const fx = e.ring.startsWith?.('fx:'); const rc = fx ? `hsl(${(t / 8) % 360},90%,65%)` : cbColor(e.ring);
    const g = ctx.createRadialGradient(x, y, r * 0.8, x, y, r * 1.7); g.addColorStop(0, alphaOf(rc.startsWith('#') ? rc : '#ffffff', 0.35)); g.addColorStop(1, 'rgba(0,0,0,0)');
    if (!fx && rc.startsWith('#')) { ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 1.7, 0, 7); ctx.fill(); }
    ctx.fillStyle = rc; for (let i = 0; i < 3; i++) { const a = t / 700 + (i * Math.PI * 2) / 3; const ox = x + Math.cos(a) * r * 1.35, oy = y + Math.sin(a) * r * 0.55 + r * 0.1; ctx.globalAlpha = 0.85; starPath(ctx, ox, oy, r * 0.14, 4); ctx.fill(); } ctx.globalAlpha = e.alpha ?? 1;
  }
  // ombre au sol
  ctx.fillStyle = 'rgba(0,0,0,.32)'; ctx.beginPath(); ctx.ellipse(x, y + r * 0.85, r * 0.85, r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
  const yy = y + bob;
  if (kind === 'ghost') { ctx.globalAlpha *= 0.75; }
  // derrière la tête : ailes de dragon
  if (e.acc === '🐉' && !ACCENT[kind]) ACCS['🐉'](ctx, x, yy, r, c, t);
  shapePath(ctx, e.shape, x, yy, r);
  if (c.startsWith?.('fx:')) ctx.fillStyle = fxFill(ctx, c, x, yy, r);
  else { const g = ctx.createRadialGradient(x - r * 0.35, yy - r * 0.45, r * 0.1, x, yy, r * 1.15); g.addColorStop(0, shade(c, 0.45)); g.addColorStop(0.55, c); g.addColorStop(1, shade(c, -0.4)); ctx.fillStyle = g; }
  ctx.fill();
  // motif, découpé dans la silhouette
  const pat = e.pattern && PATTERNS[e.pattern];
  if (pat && r >= 6) { ctx.save(); shapePath(ctx, e.shape, x, yy, r); ctx.clip(); const a0 = ctx.globalAlpha; pat(ctx, x, yy, r, c.startsWith?.('fx:') ? '#a78bfa' : c, t); ctx.globalAlpha = a0; ctx.restore(); }
  shapePath(ctx, e.shape, x, yy, r);
  ctx.lineWidth = Math.max(1.5, r * 0.1); ctx.strokeStyle = c.startsWith?.('fx:') ? 'rgba(0,0,0,.5)' : shade(c, -0.55); ctx.lineJoin = 'round'; ctx.stroke();
  // reflet
  ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.ellipse(x - r * 0.38, yy - r * 0.5, r * 0.26, r * 0.15, -0.6, 0, Math.PI * 2); ctx.fill();
  if (r >= 5) drawEyes(ctx, e.eyes || '', x, yy, r, dir, t, seed, kind);
  // accessoire de rôle (jeux à rôles) ou accessoire choisi par le joueur
  const acc = ACCENT[kind];
  if (!acc && e.acc && r >= 6) { const f = ACCS[e.acc]; if (f) { if (e.acc !== '🐉') f(ctx, x, yy, r, c, t); } else { ctx.font = `${r * 0.9}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(e.acc, x + r * 0.55, yy - r * 0.9); ctx.textBaseline = 'alphabetic'; } }
  if (e.acc === '🐉' && !acc && r >= 6) { for (const s of [-1, 1]) { ctx.fillStyle = '#fef3c7'; ctx.beginPath(); ctx.moveTo(x + s * r * 0.35, yy - r * 0.78); ctx.quadraticCurveTo(x + s * r * 0.55, yy - r * 1.5, x + s * r * 0.95, yy - r * 1.45); ctx.quadraticCurveTo(x + s * r * 0.7, yy - r * 1.2, x + s * r * 0.65, yy - r * 0.68); ctx.closePath(); ctx.fill(); } }
  if (acc === 'hat') { ctx.fillStyle = '#1f2937'; ctx.beginPath(); ctx.ellipse(x, yy - r * 0.78, r * 0.95, r * 0.22, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(x - r * 0.5, yy - r * 1.35, r, r * 0.6); ctx.fillStyle = '#b91c1c'; ctx.fillRect(x - r * 0.5, yy - r * 0.95, r, r * 0.14); }
  else if (acc === 'cap') { ctx.fillStyle = '#1e3a8a'; ctx.beginPath(); ctx.arc(x, yy - r * 0.6, r * 0.62, Math.PI, 0); ctx.fill(); ctx.fillRect(x - r * 0.1, yy - r * 0.65, r * 0.95, r * 0.16); ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.arc(x, yy - r * 0.85, r * 0.12, 0, Math.PI * 2); ctx.fill(); }
  else if (acc === 'horns') { ctx.fillStyle = '#fef3c7'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x + s * r * 0.45, yy - r * 0.7); ctx.lineTo(x + s * r * 0.85, yy - r * 1.3); ctx.lineTo(x + s * r * 0.2, yy - r * 0.85); ctx.closePath(); ctx.fill(); } }
  else if (acc === 'mask') { ctx.fillStyle = kind === 'guest' ? '#fbbf24' : 'rgba(17,24,39,.92)'; ctx.beginPath(); ctx.ellipse(x, yy - r * 0.12, r * 0.8, r * 0.3, 0, 0, Math.PI * 2); for (const s of [-1, 1]) { ctx.moveTo(x + s * r * 0.3 + r * 0.2, yy - r * 0.12); ctx.ellipse(x + s * r * 0.3, yy - r * 0.12, r * 0.2, r * 0.15, 0, 0, Math.PI * 2); } ctx.fill('evenodd'); if (kind === 'guest') { ctx.strokeStyle = '#f472b6'; ctx.lineWidth = r * 0.08; ctx.beginPath(); ctx.moveTo(x + r * 0.7, yy - r * 0.3); ctx.quadraticCurveTo(x + r * 1.1, yy - r * 1, x + r * 0.6, yy - r * 1.2); ctx.stroke(); } }
  else if (acc === 'crown') ACCS['👑'](ctx, x, yy, r, c, t);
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
  if (e.me || (e.ring && kindOf(e) !== 'char')) {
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
    const k0 = kindOf(e); const isChar = k0 === 'char' || !!ACCENT[k0]; const topK = ACCENT[k0] === 'hat' || ACCENT[k0] === 'crown' ? 0.55 : isChar && e.acc ? ACC_TOP(e.acc) : 0;
    const ly = e.y - e.r - (isChar ? 10 : 6) * fk - e.r * topK;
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
