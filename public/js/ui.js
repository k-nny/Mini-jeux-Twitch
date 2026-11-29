// Petits utilitaires d'interface : création d'éléments, toasts, fenêtres modales.
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
}
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export function toast(msg, err = false) {
  const box = document.getElementById('toasts');
  const t = h('div', { class: 'toast' + (err ? ' err' : '') }, msg);
  box.append(t);
  while (box.children.length > 5) box.firstChild.remove();
  setTimeout(() => t.remove(), err ? 6000 : 4200);
}
export const errToast = (e) => toast(e?.message || String(e), true);

export function modal(content, { onClose } = {}) {
  const ov = h('div', { class: 'overlay' });
  const box = h('div', { class: 'modal', role: 'dialog' });
  box.append(content);
  ov.append(box);
  const close = () => { ov.remove(); onClose?.(); };
  ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
  document.addEventListener('keydown', function k(e) { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', k); } });
  document.body.append(ov);
  return close;
}

export function copyField(value, label = 'Copier') {
  const input = h('input', { value, readonly: true, onclick: (e) => e.target.select() });
  const btn = h('button', { class: 'btn small', type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(value); toast('Copié dans le presse-papiers.'); } catch { input.select(); document.execCommand('copy'); toast('Copié.'); } } }, label);
  return h('div', { class: 'copy' }, input, btn);
}

export const COMM_COLORS = ['#7c5cff', '#22d3ee', '#f472b6', '#f59e0b', '#22c55e', '#ef4444', '#a855f7', '#14b8a6'];
export function commColor(slug, list) { const i = Math.max(0, (list || []).indexOf(slug)); return COMM_COLORS[i % COMM_COLORS.length]; }

export function fmtDate(ms) { return new Date(ms).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }); }
export function setTitle(t) { document.title = t ? `${t} · Brouhaha` : 'Brouhaha — jeux pour streamers et leurs communautés'; }

// append/prepend ignorent null, undefined et false (rendu conditionnel plus simple)
for (const m of ['append', 'prepend']) {
  const orig = Element.prototype[m];
  Element.prototype[m] = function (...nodes) { return orig.apply(this, nodes.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false)); };
}

// ---------- Effets réservés au créateur : couleur holographique, aura arc-en-ciel ----------
/** Couleur de remplissage d'un canevas : « fx:holo » donne un dégradé qui tourne avec le temps. */
export function fxFill(ctx, c, x, y, r) {
  if (c === 'fx:holo') { const t = performance.now() / 900; const g = ctx.createLinearGradient(x - r, y - r, x + r, y + r); for (let i = 0; i <= 4; i++) g.addColorStop(i / 4, `hsl(${(t * 60 + i * 72) % 360} 90% 62%)`); return g; }
  if (c === 'fx:rainbow') { const t = performance.now() / 600; return `hsl(${(t * 60) % 360} 95% 60%)`; }
  return c;
}
export const fxCss = (c) => (c === 'fx:holo' ? 'linear-gradient(135deg,#f472b6,#a78bfa,#22d3ee,#a3e635,#fbbf24)' : c === 'fx:rainbow' ? 'conic-gradient(#f43f5e,#f59e0b,#84cc16,#22d3ee,#8b5cf6,#f43f5e)' : c);

// ---------- Accessibilité : mode daltonien (rouge/vert → orange/bleu) ----------
const cbCache = new Map();
export function cbColor(c) {
  if (!document.documentElement.classList.contains('cb') || typeof c !== 'string' || c[0] !== '#') return c;
  if (cbCache.has(c)) return cbCache.get(c);
  let hex = c.slice(1); let alpha = '';
  if (hex.length === 3 || hex.length === 4) { alpha = hex.length === 4 ? hex[3] + hex[3] : ''; hex = hex.slice(0, 3).split('').map((x) => x + x).join(''); }
  else if (hex.length === 8) { alpha = hex.slice(6); hex = hex.slice(0, 6); }
  const r = parseInt(hex.slice(0, 2), 16) / 255, g = parseInt(hex.slice(2, 4), 16) / 255, b = parseInt(hex.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  let hh = 0; const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (d) { hh = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4; hh = (hh * 60 + 360) % 360; }
  let nh = hh;
  if (s > 0.25) { if (hh >= 70 && hh <= 170) nh = 205; else if (hh >= 330 || hh <= 15) nh = 28; }
  if (nh === hh) { cbCache.set(c, c); return c; }
  const C = (1 - Math.abs(2 * l - 1)) * s, X = C * (1 - Math.abs(((nh / 60) % 2) - 1)), m = l - C / 2;
  const [rr, gg, bb] = nh < 60 ? [C, X, 0] : nh < 120 ? [X, C, 0] : nh < 180 ? [0, C, X] : nh < 240 ? [0, X, C] : [X, 0, C];
  const out = '#' + [rr, gg, bb].map((v) => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join('') + alpha;
  cbCache.set(c, out); return out;
}
// Une seule promesse par script : un second appel attend la fin du même chargement (sinon la bibliothèque n'est pas encore prête).
const scripts = new Map();
export function loadScript(src) {
  if (!scripts.has(src)) scripts.set(src, new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.async = true; s.onload = res; s.onerror = () => { scripts.delete(src); rej(new Error('Chargement impossible : ' + src)); }; document.head.append(s); }));
  return scripts.get(src);
}

/** Re-rend un bloc sans faire perdre la saisie en cours : retrouve le champ actif (même type, même
 * nom/placeholder/libellé, même rang), lui rend son texte, son curseur et le focus. */
export function keepFocus(container, render) {
  const a = document.activeElement;
  const inside = a && container.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName);
  if (!inside) return render();
  const sig = (el) => `${el.tagName}|${el.type || ''}|${el.name || ''}|${el.placeholder || ''}|${el.getAttribute('aria-label') || ''}`;
  const mine = sig(a); const rank = [...container.querySelectorAll('input,textarea,select')].filter((el) => sig(el) === mine).indexOf(a);
  const value = a.value; let sel = null; try { sel = [a.selectionStart, a.selectionEnd]; } catch {}
  render();
  const b = [...container.querySelectorAll('input,textarea,select')].filter((el) => sig(el) === mine)[rank];
  if (!b) return;
  if (b.type !== 'checkbox' && b.type !== 'radio' && b.value !== value) { b.value = value; b.dispatchEvent(new Event('input', { bubbles: true })); }
  b.focus({ preventScroll: true });
  try { if (sel && sel[0] != null) b.setSelectionRange(sel[0], sel[1]); } catch {}
}
