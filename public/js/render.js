// Rendu générique des vues de jeu envoyées par le serveur, avec mise à jour en place (pas de reconstruction à chaque image).
import { h, esc, cbColor, fxFill, fxCss } from './ui.js';
import { clock } from './net.js';
import { drawBackground, drawWalls, drawZone, drawEnt, drawFog } from './sprites.js';

const bgCache = new Map(); // décors fixes envoyés une seule fois par le serveur (partagé entre instances)
const isTouch = () => matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const typing = () => { const a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT'); };

export function createGameView(container, opts) {
  // opts: { send(action), crowd(cmd, args), compact, obs }
  const root = h('div', { class: 'gview' });
  const head = h('div', { class: 'ghead' });
  const title = h('div', { class: 'title' });
  const timer = h('div', { class: 'timer hidden' });
  head.append(title, timer);
  // plein écran (vrai plein écran du navigateur, ou plein écran « fenêtre » sur iPhone qui ne le permet pas)
  // Téléphone + jeu où l'on se déplace : on propose plein écran ET paysage (verrouillé quand le
  // navigateur le permet : Android ; sur iPhone, une invite demande de tourner le téléphone).
  let setFs = null, needsLand = false, landPrompt = null, rotateHint = null, portraitOk = false, promptDismissed = false;
  const portrait = matchMedia('(orientation: portrait)');
  if (!opts.obs && !opts.compact) {
    const fsBtn = h('button', { class: 'btn small ghost fs-btn', type: 'button', title: 'Plein écran (F)', 'aria-label': 'Plein écran' }, isTouch() ? '⛶ Plein écran' : '⛶');
    const isFs = () => root.classList.contains('fs');
    setFs = async (on) => {
      if (on) {
        root.classList.add('fs'); document.body.classList.add('has-fs');
        try { const de = document.documentElement; if (de.requestFullscreen && !document.fullscreenElement) await de.requestFullscreen({ navigationUI: 'hide' }); } catch {} /* tout le document : les notifications restent visibles */
        if (needsLand && isPhone()) { try { await screen.orientation?.lock?.('landscape'); } catch {} }
      } else {
        root.classList.remove('fs'); document.body.classList.remove('has-fs');
        try { screen.orientation?.unlock?.(); } catch {}
        try { if (document.fullscreenElement) await document.exitFullscreen(); } catch {}
      }
      fsBtn.textContent = on ? '✕' : isTouch() ? '⛶ Plein écran' : '⛶'; fsBtn.title = on ? 'Quitter le plein écran (Échap)' : 'Plein écran (F)';
      syncLand();
    };
    fsBtn.onclick = () => setFs(!isFs());
    const onFsChange = () => { if (!document.fullscreenElement && isFs() && document.fullscreenEnabled) setFs(false); };
    const onKey = (e) => { if (e.code === 'KeyF' && !typing() && !e.repeat && !e.ctrlKey && !e.metaKey) { e.preventDefault(); setFs(!isFs()); } else if (e.code === 'Escape' && isFs()) setFs(false); };
    const onOrient = () => syncLand();
    document.addEventListener('fullscreenchange', onFsChange); window.addEventListener('keydown', onKey); portrait.addEventListener?.('change', onOrient);
    root._fsOff = () => { document.removeEventListener('fullscreenchange', onFsChange); window.removeEventListener('keydown', onKey); portrait.removeEventListener?.('change', onOrient); if (isFs()) setFs(false); };
    head.append(fsBtn);
    // invite « plein écran paysage » posée sur le jeu (il faut un toucher pour l'autoriser)
    landPrompt = h('div', { class: 'land-prompt hidden', role: 'dialog', 'aria-label': 'Jouer en plein écran' },
      h('div', { class: 'land-card' }, h('div', { class: 'land-phone', 'aria-hidden': 'true' }), h('b', {}, 'Ce jeu se joue en paysage'), h('span', {}, 'Plein écran, joystick sous le pouce gauche, actions sous le droit.'),
        h('button', { class: 'btn primary big', type: 'button', onclick: () => { promptDismissed = true; setFs(true); } }, 'Jouer en plein écran'),
        h('button', { class: 'btn ghost small', type: 'button', onclick: () => { promptDismissed = true; syncLand(); } }, 'Rester comme ça')));
    rotateHint = h('div', { class: 'rotate-hint hidden', role: 'status' },
      h('div', { class: 'land-card' }, h('div', { class: 'land-phone turn', 'aria-hidden': 'true' }), h('b', {}, 'Tourne ton téléphone'), h('span', {}, 'Le jeu passe en paysage automatiquement.'),
        h('button', { class: 'btn ghost small', type: 'button', onclick: () => { portraitOk = true; syncLand(); } }, 'Jouer en portrait')));
  }
  const isPhone = () => isTouch() && Math.min(screen.width || innerWidth, screen.height || innerHeight) < 600;
  function syncLand() {
    if (!landPrompt) return;
    const fs = root.classList.contains('fs');
    landPrompt.classList.toggle('hidden', !(isPhone() && needsLand && !fs && !promptDismissed));
    rotateHint.classList.toggle('hidden', !(isPhone() && needsLand && fs && portrait.matches && !portraitOk));
    root.classList.toggle('land', isPhone() && fs && !portrait.matches);
  }
  const banner = h('div', { class: 'banner hidden' });
  const grid = h('div', { class: 'widgets' });
  root.append(head, banner, grid);
  if (landPrompt) root.append(landPrompt, rotateHint);
  container.append(root);
  let inst = []; let sig = ''; let lastTimer;
  const act = (a) => { if (!a) return; if (a.type === 'crowd') opts.crowd?.(a.cmd, a.args || []); else opts.send(a); };

  function update(view) {
    if (!view) { grid.innerHTML = ''; inst = []; sig = ''; title.textContent = ''; timer.classList.add('hidden'); banner.classList.add('hidden'); return; }
    title.textContent = view.title || '';
    if (typeof view.timer === 'number' && view.timer !== lastTimer && view.timer <= 5 && view.timer > 0) opts.onTick?.(view.timer);
    lastTimer = view.timer;
    if (typeof view.timer === 'number') { timer.classList.remove('hidden'); const m = Math.floor(view.timer / 60), s = view.timer % 60; timer.textContent = `${m}:${String(s).padStart(2, '0')}`; timer.classList.toggle('low', view.timer <= 10); } else timer.classList.add('hidden');
    if (view.banner) { banner.textContent = view.banner; banner.classList.remove('hidden'); } else banner.classList.add('hidden');
    const nsig = view.widgets.map((w) => w.t + (w.t === 'input' ? ':' + w.action : '')).join('|');
    if (nsig !== sig) { for (const i of inst) i.destroy?.(); grid.innerHTML = ''; inst = view.widgets.map((w) => makeWidget(w, act, opts)); for (const i of inst) grid.append(i.el); sig = nsig; }
    view.widgets.forEach((w, i) => inst[i].update(w));
    const nl = view.widgets.some((w) => w.t === 'arena' && w.move);
    if (nl !== needsLand) { needsLand = nl; if (nl && root.classList.contains('fs') && isPhone()) { try { screen.orientation?.lock?.('landscape').catch(() => {}); } catch {} } syncLand(); }
    // le premier bloc d'information (question, consigne, situation) est mis en avant
    inst.forEach((x, i) => x.el.classList.toggle('lead', i === 0 && view.widgets[0].t === 'info' && !view.widgets[0].tone));
  }
  return { update, canvas: () => inst.find((i) => i.canvas)?.canvas, destroy() { root._fsOff?.(); for (const i of inst) i.destroy?.(); root.remove(); } };
}

function cache() { let last = ''; return (w, fn) => { const k = JSON.stringify(w); if (k === last) return; last = k; fn(); }; }

function makeWidget(w, act, opts) {
  switch (w.t) {
    case 'info': { const el = h('div', { class: 'w' }); const c = cache(); return { el, update: (w) => c(w, () => { el.className = 'w' + (w.tone ? ' ' + w.tone : '') + (el.classList.contains('lead') ? ' lead' : ''); el.innerHTML = (w.title ? `<h4>${esc(w.title)}</h4>` : '') + `<div class="lines">${w.lines.map((l) => `<p>${esc(l)}</p>`).join('')}</div>`; }) }; }
    case 'scores': { const el = h('div', { class: 'w' }); const c = cache(); return { el, update: (w) => c(w, () => {
      // classement (valeurs numériques décroissantes) : médailles + barre de progression
      const nums = w.rows.map((r) => (typeof r.value === 'number' ? r.value : /^-?\d+(\.\d+)?$/.test(String(r.value).trim()) ? Number(r.value) : NaN));
      const ranked = w.rows.length >= 2 && nums.every((n) => !Number.isNaN(n)) && nums.every((n, i) => i === 0 || n <= nums[i - 1]);
      const max = ranked ? Math.max(1, ...nums.map(Math.abs)) : 0;
      const medal = (i) => (ranked && nums[i] > 0 ? ['🥇', '🥈', '🥉'][i] ?? '' : '');
      el.innerHTML = `<h4>${esc(w.title)}</h4><div class="scores${ranked ? ' ranked' : ''}">${w.rows.map((r, i) => `<div class="r${r.me ? ' me' : ''}${r.dim ? ' dim' : ''}"${ranked ? ` style="--p:${Math.round((Math.max(0, nums[i]) / max) * 100)}%"` : ''}><span>${medal(i) ? `<i class="medal">${medal(i)}</i>` : ranked ? `<i class="rank">${i + 1}</i>` : ''}${esc(r.name)}${r.tag ? ` <span class="dim small">· ${esc(r.tag)}</span>` : ''}</span><b>${esc(r.value)}</b></div>`).join('') || '<div class="dim small">—</div>'}</div>`; }) }; }
    case 'log': { const el = h('div', { class: 'w' }); const c = cache(); return { el, update: (w) => c(w, () => { el.innerHTML = (w.title ? `<h4>${esc(w.title)}</h4>` : '<h4>Journal</h4>') + `<div class="log">${w.lines.map((l) => `<div>${esc(l)}</div>`).join('') || '<div class="dim">—</div>'}</div>`; }) }; }
    case 'bar': { const el = h('div', { class: 'w barw' }); const lbl = h('div', { class: 'lbl' }); const i = h('i'); el.append(lbl, h('div', { class: 'bar' }, i)); return { el, update: (w) => { lbl.textContent = w.label; i.style.width = `${Math.max(0, Math.min(100, (w.value / (w.max || 1)) * 100))}%`; i.style.background = w.color || 'var(--gc)'; } }; }
    case 'buttons': {
      const el = h('div', { class: 'w' }); const c = cache();
      return { el, update: (w) => c(w, () => {
        el.innerHTML = ''; if (w.title) el.append(h('h4', {}, w.title));
        const box = h('div', { class: 'btns' });
        for (const b of w.actions) box.append(h('button', { class: `btn ${b.style || ''}`, disabled: b.disabled, title: b.hint, onclick: () => act(b.action) }, b.label));
        el.append(box);
        const hints = w.actions.filter((b) => b.hint).map((b) => b.hint); if (hints.length) el.append(h('div', { class: 'hint' }, hints.join(' ')));
      }) };
    }
    case 'cards': {
      const el = h('div', { class: 'w full' }); const c = cache();
      return { el, update: (w) => c(w, () => {
        el.innerHTML = ''; if (w.title) el.append(h('h4', {}, w.title));
        const box = h('div', { class: 'cards' });
        const answers = w.items.length >= 2 && w.items.length <= 6 && w.items.every((it) => /^[A-F1-6]$/.test(String(it.title).trim()));
        box.classList.toggle('answers', answers);
        w.items.forEach((it, i) => { const tag = it.action ? 'button' : 'div'; box.append(h(tag, { class: 'citem' + (answers ? ` ans a${i % 6}` : ''), disabled: it.disabled, onclick: it.action ? () => act(it.action) : undefined }, answers ? h('span', { class: 'ans-k' }, it.title) : h('span', { class: 'ct' }, it.title), h('span', { class: 'cx' }, it.text), it.tag ? h('span', { class: 'tag' }, it.tag) : null)); });
        if (!w.items.length) box.append(h('div', { class: 'dim small' }, '—'));
        el.append(box);
      }) };
    }
    case 'input': {
      const el = h('div', { class: 'w input-w' }); const lbl = h('h4'); const inp = h('input', { type: 'text', autocomplete: 'off' });
      const form = h('form', { onsubmit: (e) => { e.preventDefault(); const text = inp.value.trim(); if (!text) return; const a = el.dataset.action; if (a.startsWith('crowd:')) opts.crowd?.(a.slice(6), [text]); else act({ type: a, text }); inp.value = ''; } }, inp, h('button', { class: 'btn primary', type: 'submit' }, 'Envoyer'));
      el.append(lbl, form);
      return { el, update: (w) => { lbl.textContent = w.label; inp.placeholder = w.placeholder || ''; if (w.maxLength) inp.maxLength = w.maxLength; el.dataset.action = w.action; } };
    }
    case 'track': {
      const el = h('div', { class: 'w full' }); const c = cache();
      return { el, update: (w) => c(w, () => {
        const sp = new Map((w.special || []).map((s) => [s.pos, s])); const marks = new Map();
        for (const m of w.marks) { if (!marks.has(m.pos)) marks.set(m.pos, []); marks.get(m.pos).push(m); }
        el.innerHTML = `<div class="track">${Array.from({ length: w.cells }, (_, i) => { const s = sp.get(i); const ms = marks.get(i) || []; const last = w.cells >= 10 && i === w.cells - 1; return `<div class="c${s ? ' sp' : ''}${last ? ' goal' : ''}${ms.length ? ' occ' : ''}" style="${s ? `--sc:${cbColor(s.c)}` : ''}" title="${s ? esc(s.label) : `Case ${i}`}"><span class="n">${last ? '🏁' : i}</span>${s ? `<span class="sl">${esc(s.label)}</span>` : ''}<div class="m">${ms.slice(0, 4).map((m) => `<span class="pawn${m.me ? ' me' : ''}" style="background:${fxCss(cbColor(m.c)) || 'var(--gc)'}" title="${esc(m.label)}">${esc(String(m.label).slice(0, 2))}</span>`).join('')}${ms.length > 4 ? `<span class="pawn more">+${ms.length - 4}</span>` : ''}</div></div>`; }).join('')}</div>`;
      }) };
    }
    case 'grid': return gridWidget(w, act);
    case 'arena': return arenaWidget(w, act, opts);
    case 'rhythm': return rhythmWidget(w, act);
    default: return { el: h('div', { class: 'w' }, 'Widget inconnu'), update() {} };
  }
}

function keyHandler(getKeys, act) {
  const onKey = (e) => { if (typing() || e.repeat) return; const k = getKeys()?.find((x) => x.key === e.code); if (k) { e.preventDefault(); act(k.action); } };
  window.addEventListener('keydown', onKey);
  return () => window.removeEventListener('keydown', onKey);
}

function gridWidget(w0, act) {
  const el = h('div', { class: 'w full' }); const g = h('div', { class: 'gridw' }); el.append(g);
  let cells = []; let dims = ''; let cur = w0;
  const off = keyHandler(() => cur.keys, act);
  g.addEventListener('click', (e) => { const d = e.target.closest('[data-i]'); if (d && cur.click) act({ type: cur.click, i: Number(d.dataset.i) }); });
  return { el, destroy: off, update: (w) => {
    cur = w;
    const nd = `${w.w}x${w.h}x${w.size}`;
    if (nd !== dims) { dims = nd; g.innerHTML = ''; g.style.gridTemplateColumns = `repeat(${w.w}, 1fr)`; g.style.width = `min(100%, ${w.w * (w.size || 24)}px)`; cells = Array.from({ length: w.w * w.h }, (_, i) => { const d = h('div', { 'data-i': i }); g.append(d); return d; }); }
    g.classList.toggle('click', !!w.click);
    for (let i = 0; i < cells.length; i++) { const c = w.cells[i]; if (cells[i]._c !== c) { cells[i].style.background = cbColor(c); cells[i]._c = c; } const t = w.text?.[i] ?? ''; if (cells[i]._t !== t) { cells[i].textContent = t; cells[i]._t = t; } }
  } };
}

function arenaWidget(w0, act, opts) {
  const el = h('div', { class: 'w full' });
  const wrap = h('div', { class: 'arena-wrap' + (isTouch() ? ' touch' : '') });
  const cv = h('canvas'); const joy = h('div', { class: 'joy' }, h('i'));
  wrap.append(cv, joy);
  const keysBox = h('div', { class: 'keys' });
  el.append(wrap, keysBox);
  const ctx = cv.getContext('2d');
  let cur = w0; let vp = { x: 0, y: 0, w: 1, h: 1 };
  const pressed = new Set(); let lastSent = { dx: 0, dy: 0 }; let joyVec = { dx: 0, dy: 0 };
  const sendMove = () => {
    if (!cur.move) return;
    let dx = joyVec.dx, dy = joyVec.dy;
    if (pressed.size) { dx = (pressed.has('r') ? 1 : 0) - (pressed.has('l') ? 1 : 0); dy = (pressed.has('d') ? 1 : 0) - (pressed.has('u') ? 1 : 0); }
    if (Math.abs(dx - lastSent.dx) > 0.05 || Math.abs(dy - lastSent.dy) > 0.05) { lastSent = { dx, dy }; act({ type: 'input', dx: +dx.toFixed(2), dy: +dy.toFixed(2) }); }
  };
  const MAP = { KeyW: 'u', KeyZ: 'u', ArrowUp: 'u', KeyS: 'd', ArrowDown: 'd', KeyA: 'l', KeyQ: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' };
  const kd = (e) => { if (typing()) return; const k = MAP[e.code]; if (k && cur.move) { e.preventDefault(); pressed.add(k); sendMove(); return; } if (e.repeat) return; const kk = cur.keys?.find((x) => x.key === e.code); if (kk) { e.preventDefault(); act(kk.action); } };
  const ku = (e) => { const k = MAP[e.code]; if (k) { pressed.delete(k); sendMove(); } };
  const blur = () => { pressed.clear(); sendMove(); };
  window.addEventListener('keydown', kd); window.addEventListener('keyup', ku); window.addEventListener('blur', blur);
  // ---- tactile : joystick flottant SUR le jeu + gros boutons d'action par-dessus ----
  // Le pouce gauche pose le joystick où il veut (moitié gauche si le jeu se joue aussi au toucher,
  // tout l'écran sinon). Les autres touchers restent des « clics » (tir, sélection…).
  let jid = null, jorigin = null;
  const JR = 56; // rayon du joystick en px
  const inJoyZone = (t) => { if (!cur.move) return false; if (!cur.click) return true; const r = wrap.getBoundingClientRect(); return t.clientX - r.left < r.width * 0.5; };
  const jplace = (x, y) => { const r = wrap.getBoundingClientRect(); joy.style.left = `${x - r.left - JR}px`; joy.style.top = `${y - r.top - JR}px`; joy.style.bottom = 'auto'; };
  const jmove = (t) => { let dx = (t.clientX - jorigin.x) / JR, dy = (t.clientY - jorigin.y) / JR; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } if (l < 0.18) { dx = 0; dy = 0; } joy.firstChild.style.transform = `translate(${dx * JR * 0.6}px, ${dy * JR * 0.6}px)`; joyVec = { dx, dy }; sendMove(); };
  const jreset = () => { jid = null; jorigin = null; joyVec = { dx: 0, dy: 0 }; joy.firstChild.style.transform = ''; joy.classList.remove('on'); joy.style.left = ''; joy.style.top = ''; joy.style.bottom = ''; sendMove(); };
  wrap.addEventListener('touchstart', (e) => {
    if (e.target.closest('.tkeys')) return;
    for (const t of e.changedTouches) if (jid === null && inJoyZone(t)) { e.preventDefault(); jid = t.identifier; jorigin = { x: t.clientX, y: t.clientY }; jplace(t.clientX, t.clientY); joy.classList.add('on'); jmove(t); }
  }, { passive: false });
  wrap.addEventListener('touchmove', (e) => { for (const t of e.changedTouches) if (t.identifier === jid) { e.preventDefault(); jmove(t); } }, { passive: false });
  const jend = (e) => { for (const t of e.changedTouches) if (t.identifier === jid) jreset(); };
  wrap.addEventListener('touchend', jend); wrap.addEventListener('touchcancel', jend);
  const tkeys = h('div', { class: 'tkeys' }); wrap.append(tkeys);
  const buzz = () => { try { navigator.vibrate?.(12); } catch {} };
  cv.addEventListener('click', (e) => { if (!cur.click) return; const r = cv.getBoundingClientRect(); const x = vp.x + ((e.clientX - r.left) / r.width) * vp.w; const y = vp.y + ((e.clientY - r.top) / r.height) * vp.h; act({ type: cur.click, x: Math.round(x), y: Math.round(y) }); });
  const ro = new ResizeObserver(() => { sized = false; }); ro.observe(wrap);
  let keysSig = '';
  // --- interpolation : on dessine entre les deux derniers états reçus (60 images/s au lieu de 7 à 15) ---
  let prevSnap = null, curSnap = null; const dirs = new Map(); const puffs = [];
  let sized = false, cssW = 0, cssH = 0, raf = 0, alive = true, camPrev = null;
  function snap(w) {
    const now = performance.now(); const map = new Map();
    for (const e of w.ents) if (e.id) map.set(e.id, e);
    if (curSnap) {
      // disparition au milieu de l'écran (mangé, éliminé, attrapé) : petit nuage
      for (const [id, e] of curSnap.map) if (!map.has(id) && e.x > vp.x + vp.w * 0.12 && e.x < vp.x + vp.w * 0.88 && e.y > vp.y + vp.h * 0.12 && e.y < vp.y + vp.h * 0.88) puffs.push({ x: e.x, y: e.y, r: e.r, c: e.c, t0: now });
    }
    camPrev = curSnap?.cam ?? null;
    prevSnap = curSnap; curSnap = { t: now, map, cam: w.cam ? { ...w.cam } : null, dt: prevSnap ? Math.max(30, Math.min(260, now - prevSnap.t)) : 66 };
  }
  function lerpEnt(e, k) {
    if (!e.id || !prevSnap) return e;
    const p = prevSnap.map.get(e.id); if (!p) return e;
    const dx = e.x - p.x, dy = e.y - p.y;
    if (dx * dx + dy * dy > 250 * 250) return e; // téléportation : pas d'interpolation
    // direction du regard (lissée), conservée à l'arrêt
    const l = Math.hypot(dx, dy); const d = dirs.get(e.id) || { x: 0, y: 0.3 };
    if (l > 0.5) { d.x += (dx / l - d.x) * 0.25; d.y += (dy / l - d.y) * 0.25; } dirs.set(e.id, d);
    return { ...e, x: p.x + dx * k, y: p.y + dy * k, r: p.r + (e.r - p.r) * k };
  }
  function frame() {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    if (document.hidden || !cur) return;
    draw();
  }
  function draw() {
    const w = cur; const t = performance.now();
    const k = curSnap ? Math.min(1, (t - curSnap.t) / curSnap.dt) : 1;
    const availW = wrap.clientWidth || 600;
    let viewW, viewH, cx, cy;
    let cam = w.cam;
    if (cam && camPrev && curSnap?.cam) cam = { ...cam, x: camPrev.x + (curSnap.cam.x - camPrev.x) * k, y: camPrev.y + (curSnap.cam.y - camPrev.y) * k, zoom: (camPrev.zoom || 1) + ((curSnap.cam.zoom || 1) - (camPrev.zoom || 1)) * k };
    if (cam) { const z = cam.zoom || 1; const phone = isTouch() && Math.min(innerWidth, innerHeight) < 700; viewW = Math.min(w.w, (wrap.closest('.gview.fs.land') ? 900 : phone ? 640 : 1000) / z); /* téléphone : caméra plus proche, personnages plus gros */ viewH = Math.min(w.h, viewW * (wrap.closest('.gview.fs.land') ? innerHeight / innerWidth : isTouch() && innerWidth < 700 ? 0.95 : 0.62)); cx = Math.max(viewW / 2, Math.min(w.w - viewW / 2, cam.x)); cy = Math.max(viewH / 2, Math.min(w.h - viewH / 2, cam.y)); }
    else { viewW = w.w; viewH = w.h; cx = w.w / 2; cy = w.h / 2; }
    vp = { x: cx - viewW / 2, y: cy - viewH / 2, w: viewW, h: viewH };
    // hauteur disponible : tout ce qui reste sous le canevas en plein écran et sur OBS, 70 % de l'écran sinon
    const fs = !!wrap.closest('.gview.fs');
    const top = wrap.getBoundingClientRect().top;
    const land = !!wrap.closest('.gview.fs.land');
    const maxH = land ? innerHeight - 4 : Math.max(220, fs || opts.obs ? innerHeight - Math.max(0, top) - (fs ? 70 : 16) : innerHeight * 0.7);
    let ch = availW * (viewH / viewW); let cw = availW; if (ch > maxH) { ch = maxH; cw = ch * (viewW / viewH); }
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (!sized || Math.abs(cw - cssW) > 0.5 || Math.abs(ch - cssH) > 0.5) { cssW = cw; cssH = ch; sized = true; cv.style.width = cw + 'px'; cv.style.height = ch + 'px'; cv.style.margin = '0 auto'; }
    if (cv.width !== Math.round(cw * dpr) || cv.height !== Math.round(ch * dpr)) { cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); }
    const s = cv.width / viewW;
    ctx.__k = Math.max(0.6, Math.min(3, dpr / s)); // textes à taille constante à l'écran, quel que soit le zoom
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#05060c'; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.setTransform(s, 0, 0, s, -vp.x * s, -vp.y * s);
    drawBackground(ctx, w, w.bg);
    for (const z of w.zones || []) drawZone(ctx, z, t);
    if (!w.fog) drawWalls(ctx, w.walls, w.theme);
    if (w.bgKey && w.bgEnts) bgCache.set(w.bgKey, w.bgEnts);
    const margin = 80;
    const inView = (e) => e.x + e.r > vp.x - margin && e.x - e.r < vp.x + vp.w + margin && e.y + e.r > vp.y - margin && e.y - e.r < vp.y + vp.h + margin;
    const bgE = w.bgKey ? bgCache.get(w.bgKey) || [] : [];
    for (const e of bgE) if (inView(e)) drawEnt(ctx, e, t, s);
    // ordre de dessin : effets au sol, objets, puis personnages (du haut vers le bas pour la profondeur)
    const list = w.ents.map((e) => lerpEnt(e, k)).filter(inView);
    const layer = (e) => (e.alpha != null && e.alpha < 0.6 ? 0 : e.id || e.me ? 2 : 1);
    list.sort((a, b) => layer(a) - layer(b) || (layer(a) === 2 ? a.y - b.y : 0) || (a.me ? 1 : 0) - (b.me ? 1 : 0));
    for (const e of list) drawEnt(ctx, e, t, s, e.id ? dirs.get(e.id) : undefined);
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i]; const a = (t - p.t0) / 450; if (a >= 1) { puffs.splice(i, 1); continue; }
      ctx.globalAlpha = 1 - a; ctx.strokeStyle = cbColor(p.c) || '#fff'; ctx.lineWidth = 3;
      for (let j = 0; j < 6; j++) { const an = (j / 6) * Math.PI * 2; const d = p.r * (0.6 + a * 1.4); ctx.beginPath(); ctx.arc(p.x + Math.cos(an) * d, p.y + Math.sin(an) * d, p.r * 0.22 * (1 - a), 0, Math.PI * 2); ctx.stroke(); }
      ctx.globalAlpha = 1;
    }
    if (w.fog) {
      // le halo de vision suit la position interpolée du joueur qu'il entoure
      let f = w.fog; const src = w.ents.find((e) => e.id && Math.abs(e.x - w.fog.x) < 3 && Math.abs(e.y - w.fog.y) < 3);
      if (src) { const l = lerpEnt(src, k); f = { x: l.x, y: l.y, r: w.fog.r }; }
      drawFog(ctx, f, vp);
      ctx.globalAlpha = 0.55; drawWalls(ctx, w.walls, w.theme); ctx.globalAlpha = 1; // le plan reste lisible dans le noir
    }
  }
  raf = requestAnimationFrame(frame);
  return { el, canvas: cv, destroy() { alive = false; cancelAnimationFrame(raf); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); window.removeEventListener('blur', blur); ro.disconnect(); }, update(w) {
    snap(w);
    const wasMove = cur.move; cur = w; if (wasMove && !w.move) { pressed.clear(); joyVec = { dx: 0, dy: 0 }; lastSent = { dx: 0, dy: 0 }; }
    joy.style.display = w.move && isTouch() ? 'block' : 'none';
    wrap.classList.toggle('can-click', !!w.click);
    const ks = JSON.stringify(w.keys || []);
    if (ks !== keysSig) { keysSig = ks; keysBox.innerHTML = ''; tkeys.innerHTML = '';
      if (isTouch()) { for (const k of w.keys || []) tkeys.append(h('button', { class: 'tkey', type: 'button', onpointerdown: (e) => { e.preventDefault(); buzz(); act(k.action); } }, k.label.replace(/\s*\(\d+ s\)$/, ''), /\(\d+ s\)$/.test(k.label) ? h('small', {}, k.label.match(/\((\d+) s\)$/)[1] + ' s') : null)); if (w.click) keysBox.append(h('span', { class: 'dim small' }, w.move ? 'Pouce gauche : se déplacer · touche la carte à droite pour agir' : 'Touche la carte pour agir')); else if (w.move) keysBox.append(h('span', { class: 'dim small' }, 'Pose le pouce n’importe où sur le jeu pour te déplacer')); return void (document.hidden && draw()); } for (const k of w.keys || []) keysBox.append(h('button', { class: 'btn small', onclick: () => act(k.action) }, h('span', { class: 'kbd' }, k.key.replace('Key', '').replace('ShiftLeft', 'Maj').replace('Space', 'Espace')), ' ', k.label)); if (w.move && !isTouch()) keysBox.append(h('span', { class: 'dim small' }, 'Déplacement : ZQSD / WASD / flèches')); if (w.click) keysBox.append(h('span', { class: 'dim small' }, 'Clic sur la carte pour agir')); }
    if (document.hidden) draw();
  } };
}

function rhythmWidget(w0, act) {
  const el = h('div', { class: 'w full rhythm' });
  const beats = h('div', { class: 'beats' });
  const btn = h('button', { class: 'btn primary big hit-btn' }, isTouch() ? '🥁 Frapper' : '🥁 Frapper (Espace)');
  const fb = h('div', { class: 'small muted' }, 'Frappe sur les cases pleines quand le cadre blanc passe dessus.');
  el.append(beats, h('div', { class: 'row' }, btn, fb));
  let cur = w0; let cells = []; let pat = ''; let raf = 0; let base = 0; const mine = new Map();
  const gameNow = () => cur.now + (performance.now() - base);
  const hit = () => { const t = gameNow(); act({ ...cur.action, at: Math.round(t) }); const bm = 60000 / cur.bpm; const b = Math.round((t - cur.start) / bm); const off = Math.abs(t - (cur.start + b * bm)); if (b >= 0 && b < 16) mine.set(b, cur.pattern[b] === 'x' && off <= 160 ? 'hit' : 'miss'); };
  // pointerdown : réagit dès que le doigt touche (le « click » arrive ~100 ms trop tard sur téléphone)
  btn.addEventListener('pointerdown', (e) => { e.preventDefault(); try { navigator.vibrate?.(8); } catch {} hit(); });
  btn.addEventListener('keydown', (e) => { if (e.key === 'Enter') hit(); });
  const kd = (e) => { if (e.code === 'Space' && !typing()) { e.preventDefault(); if (!e.repeat) hit(); } };
  window.addEventListener('keydown', kd);
  const loop = () => { const bm = 60000 / cur.bpm; const b = Math.floor((gameNow() - cur.start + bm / 2) / bm); cells.forEach((c, i) => { c.classList.toggle('now', i === b); c.classList.toggle('hit', mine.get(i) === 'hit'); c.classList.toggle('miss', mine.get(i) === 'miss'); }); raf = requestAnimationFrame(loop); };
  raf = requestAnimationFrame(loop);
  return { el, destroy() { cancelAnimationFrame(raf); window.removeEventListener('keydown', kd); }, update(w) {
    base = clock.recvAt || performance.now();
    if (w.pattern !== pat || w.start !== cur.start) { pat = w.pattern; mine.clear(); beats.innerHTML = ''; cells = [...w.pattern].map((c) => { const d = h('div', { class: 'b' + (c === 'x' ? ' x' : '') }, c === 'x' ? '●' : '·'); beats.append(d); return d; }); }
    cur = w;
  } };
}
