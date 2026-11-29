// Connexion temps réel unique (WebSocket) avec reconnexion automatique et reprise de la salle.
const listeners = new Map();
let ws = null, rid = 0, retry = 0, everOpen = false;
const pending = new Map();
let readyResolve; let ready = new Promise((r) => (readyResolve = r));

// Serveur de jeu : même domaine par défaut, ou adresse fournie par config.js (front sur Vercel).
const SERVER = String(window.SA_CONFIG?.server || '').replace(/\/+$/, '');
export const apiUrl = (path) => (SERVER || '') + path;
const wsUrl = () => { if (SERVER) return SERVER.replace(/^http/, 'ws') + '/ws'; return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`; };

export const session = { token: localStorage.getItem('sa.token') || '', secret: localStorage.getItem('sa.secret') || '', profile: null, viewer: null, features: {}, capacity: null, state: 'connecting', lastJoin: null };

export function on(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); return () => listeners.get(type).delete(fn); }
function emit(type, msg) { for (const fn of listeners.get(type) ?? []) try { fn(msg); } catch (e) { console.error(e); } }

export function send(msg) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg)); }
export function request(t, payload = {}) {
  return new Promise((resolve, reject) => {
    const id = ++rid;
    pending.set(id, { resolve, reject, t });
    const go = () => send({ t, rid: id, ...payload });
    if (session.state === 'open' || t === 'hello') go(); else ready.then(go);
    setTimeout(() => { if (pending.has(id)) { pending.delete(id); reject(new Error('Le serveur ne répond pas.')); } }, 10_000);
  });
}
export const whenReady = () => ready;

function setState(s) { session.state = s; emit('state', s); }

export function connect() {
  ws = new WebSocket(wsUrl());
  setState('connecting');
  ws.onmessage = async (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.t === 'admitted') { session.capacity = msg.capacity; await hello(); return; }
    if (msg.t === 'queued') { setState('queued'); emit('queued', msg); return; }
    if (msg.t === 'rejected') { setState('rejected'); emit('rejected', msg); return; }
    if (msg.t === 'reply') { const p = pending.get(msg.rid); if (p) { pending.delete(msg.rid); msg.error ? p.reject(new Error(msg.error)) : p.resolve(msg.ok); } return; }
    emit(msg.t, msg);
  };
  ws.onclose = () => {
    const wasOpen = session.state === 'open';
    for (const [id, p] of pending) { p.reject(new Error('Connexion perdue.')); pending.delete(id); }
    if (wasOpen) { ready = new Promise((r) => (readyResolve = r)); }
    setState(session.state === 'rejected' ? 'rejected' : 'closed');
    const wait = session.state === 'rejected' ? 15_000 : Math.min(10_000, 500 * 2 ** retry++);
    setTimeout(connect, wait);
  };
}

async function hello() {
  const id = ++rid;
  const res = await new Promise((resolve, reject) => { pending.set(id, { resolve, reject }); send({ t: 'hello', rid: id, token: session.token, secret: session.secret }); });
  session.token = res.token; localStorage.setItem('sa.token', res.token);
  session.profile = res.profile; session.viewer = res.viewer; session.features = res.features; session.capacity = res.capacity; session.account = res.account;
  // Clé inconnue : on ne l'efface que si la base du serveur est fiable (jamais en mode dégradé).
  if (!res.profile && session.secret && res.features?.persistence !== 'degraded') { localStorage.removeItem('sa.secret'); session.secret = ''; }
  retry = 0; setState('open'); readyResolve();
  emit('session', session);
  if (session.lastJoin) { try { const r = await request('join', session.lastJoin); emit('rejoined', r); } catch (e) { emit('joinError', e); } }
  everOpen = true;
}

/** Change de session viewer (connexion / déconnexion d'un compte) puis recharge la page. */
export function useToken(token, to) { localStorage.setItem('sa.token', token); if (to) location.href = to; else location.reload(); }

export function setSecret(secret) { session.secret = secret; if (secret) localStorage.setItem('sa.secret', secret); else localStorage.removeItem('sa.secret'); }

export async function join(payload) {
  session.lastJoin = payload;
  try { return await request('join', payload); } catch (e) { session.lastJoin = null; throw e; }
}
/** Quitte la page de la salle sans quitter la salle (on garde sa place dans la file et dans la partie). */
export function goAway() { if (session.lastJoin) request('away', { on: true }).catch(() => {}); }
export function leave() { if (session.lastJoin) { session.lastJoin = null; request('leave').catch(() => {}); } }

// horloge : temps de réception du dernier état
export const clock = { recvAt: 0 };
