import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import { randomBytes } from 'node:crypto';
import { WebSocketServer } from 'ws';
import { Platform } from './platform.ts';
import { SupabaseSync } from './supabase.ts';
import { currentSeason } from './db.ts';
import { GAMES } from './games/index.ts';
import type { Conn } from './room.ts';

const env = process.env;
export const config = {
  port: Number(env.PORT ?? 3000),
  host: env.HOST ?? '0.0.0.0',
  maxConnections: Number(env.MAX_CONNECTIONS ?? 50),
  maxQueue: Number(env.MAX_QUEUE ?? 50),
  dbFile: env.DB_FILE ?? 'data/brouhaha.db',
  voiceEnabled: env.VOICE_ENABLED !== 'false',
  twitchChat: env.TWITCH_CHAT !== 'false',
  youtubeApiKey: env.YOUTUBE_API_KEY ?? '',
  graceMs: Number(env.RECONNECT_GRACE_MS ?? 30_000),
  stunServers: (env.STUN_SERVERS ?? 'stun:stun.l.google.com:19302').split(',').filter(Boolean),
  turn: { meteredApp: env.METERED_TURN_APP || '', meteredKey: env.METERED_TURN_KEY || '', urls: (env.TURN_URLS || '').split(',').map((x) => x.trim()).filter(Boolean), user: env.TURN_USERNAME || '', pass: env.TURN_CREDENTIAL || '' },
  adminToken: env.ADMIN_TOKEN ?? '',
  roomIdleMs: Number(env.ROOM_IDLE_MS ?? 30 * 60_000),
  // Supabase (facultatif) : la base de travail passe en mémoire et Supabase garde les données.
  supabaseUrl: env.SUPABASE_URL ?? '',
  supabaseKey: env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY || '',
  // Origines autorisées (front Vercel), séparées par des virgules. Vide = toutes.
  // Connexion Twitch (facultative, application gratuite sur dev.twitch.tv) : écrire dans le chat, lier les viewers
  twitchClientId: env.TWITCH_CLIENT_ID ?? '',
  twitchClientSecret: env.TWITCH_CLIENT_SECRET ?? '',
  publicUrl: (env.PUBLIC_URL || env.RENDER_EXTERNAL_URL || '').replace(/\/+$/, ''), // Render fournit RENDER_EXTERNAL_URL automatiquement // adresse publique de CE serveur (ex. https://brouhaha.onrender.com)
  frontUrl: (env.FRONT_URL ?? (env.ALLOWED_ORIGINS ?? '').split(',')[0] ?? '').trim().replace(/\/+$/, ''), // adresse du site (Vercel)
  creatorTwitch: (env.CREATOR_TWITCH ?? '').trim().toLowerCase(), // pseudo Twitch du créateur de la plateforme (badge 🛠️)
  bandwidthBudgetGb: Number(env.BANDWIDTH_BUDGET_GB ?? 0),
  // Publicité (facultative) : compte Google AdSense validé. Vide = aucune pub.
  // Compression des messages WebSocket (divise le trafic par 2,5 à 7 ; coûte un peu de processeur)
  wsCompression: env.WS_COMPRESSION !== 'false',
  adsenseClient: (env.ADSENSE_CLIENT ?? '').trim(), adsenseSlot: (env.ADSENSE_SLOT ?? '').trim(), adsenseH5: env.ADSENSE_H5 === 'true', // 0 = pas de limite (Render gratuit : mettre 4.5)
  allowedOrigins: (env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean),
};

const PUBLIC = join(import.meta.dirname, '..', 'public');
const MIME: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.wav': 'audio/wav' };

export async function startServer(cfg = config) {
  const useSupabase = !!(cfg.supabaseUrl && cfg.supabaseKey);
  const platform = new Platform(GAMES, useSupabase ? { ...cfg, dbFile: ':memory:' } : cfg);
  let sync: SupabaseSync | undefined;
  if (useSupabase) {
    sync = new SupabaseSync(cfg.supabaseUrl, cfg.supabaseKey);
    const counts = await sync.hydrate(platform.store);
    if (counts) console.log(`[supabase] données chargées : ${Object.entries(counts).map(([t, n]) => `${t} ${n}`).join(', ')}`);
    platform.persistence = () => sync!.state;
  }
  // Origine autorisée : liste vide, même domaine que le serveur, ou présente dans ALLOWED_ORIGINS.
  const originOk = (o?: string, host?: string) => {
    if (!cfg.allowedOrigins.length || !o) return true;
    try { if (host && new URL(o).host === host) return true; } catch { return false; }
    return cfg.allowedOrigins.includes(o.replace(/\/+$/, ''));
  };
  const json = (res: ServerResponse, code: number, body: any) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };

  const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url || '/', 'http://x');
    const p = url.pathname;
    if (p.startsWith('/api/')) {
      // CORS : le front peut être servi par un autre domaine (Vercel)
      const o = req.headers.origin;
      if (o && originOk(o, req.headers.host)) { res.setHeader('access-control-allow-origin', o); res.setHeader('vary', 'origin'); }
      else if (!cfg.allowedOrigins.length) res.setHeader('access-control-allow-origin', '*');
      if (req.method === 'OPTIONS') { res.writeHead(204, { 'access-control-allow-methods': 'GET', 'access-control-max-age': '600' }); return res.end(); }
    }
    try {
      if (p === '/api/games') return json(res, 200, GAMES.map((g) => g.meta));
      if (p.startsWith('/api/games/')) { const g = GAMES.find((x) => x.meta.id === p.slice(11)); return g ? json(res, 200, g.meta) : json(res, 404, { error: 'not found' }); }
      if (p === '/api/leaderboard') {
        const season = url.searchParams.get('season') || undefined;
        return json(res, 200, { season: season ?? 'all', players: platform.store.leaderboard({ game: url.searchParams.get('game') || undefined, community: url.searchParams.get('community') || undefined, season }), communities: platform.store.communityBoard(url.searchParams.get('game') || undefined, season) });
      }
      if (p === '/api/seasons') return json(res, 200, { current: currentSeason(), seasons: platform.store.seasons() });
      if (p === '/admin/bot') {
        // Page d'administration : connecter le compte bot Twitch de la plateforme (protégée par ADMIN_TOKEN).
        const page = (msg: string) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); res.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Brouhaha · compte bot</title><body style="font:16px system-ui;background:#0b0d14;color:#e8eaf2;max-width:560px;margin:40px auto;padding:0 16px"><h1>🤖 Compte bot Twitch</h1>${msg}</body>`); };
        const esc = (x: string) => x.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
        if (!platform.twitchApi) return page('<p>Connexion Twitch non configurée : renseigne d’abord TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET et PUBLIC_URL.</p>');
        if (!cfg.adminToken) return page('<p>Définis la variable ADMIN_TOKEN pour protéger cette page.</p>');
        if (req.method === 'POST') {
          const body = await new Promise<string>((r) => { let d = ''; req.on('data', (c) => { d += c; if (d.length > 2000) req.destroy(); }); req.on('end', () => r(d)); });
          const f = new URLSearchParams(body);
          if (f.get('token') !== cfg.adminToken) return page('<p style="color:#f87171">Jeton administrateur incorrect.</p><p><a style="color:#a78bfa" href="/admin/bot">Réessayer</a></p>');
          if (f.get('action') === 'forget') { platform.store.setMeta('twitchBot', null); return page('<p>Compte bot oublié : les messages partiront de nouveau du compte de chaque streamer.</p>'); }
          res.writeHead(302, { location: platform.twitchApi.begin('bot', 'admin', (cfg.frontUrl || cfg.publicUrl) + '/parametres'), 'cache-control': 'no-store' }); return res.end();
        }
        const bot = platform.twitchBot();
        return page(`<p>${bot ? `Compte bot actuel : <b>${esc(bot.display)}</b> (${esc(bot.login)}).` : 'Aucun compte bot connecté.'}</p>
<p style="color:#9aa3bb">Ouvre d’abord une session Twitch avec le compte bot (par exemple dans une fenêtre de navigation privée), puis clique ci-dessous : Twitch te demandera d’autoriser l’application pour ce compte.</p>
<form method="post"><p><input name="token" type="password" placeholder="ADMIN_TOKEN" required style="width:100%;padding:10px;border-radius:8px;border:1px solid #333;background:#161a28;color:#fff"></p>
<p><button name="action" value="connect" style="padding:10px 16px;border-radius:8px;border:0;background:#7c5cff;color:#fff;font-weight:700">Connecter le compte bot</button>
${bot ? ' <button name="action" value="forget" style="padding:10px 16px;border-radius:8px;border:1px solid #444;background:none;color:#fff">Oublier le compte bot</button>' : ''}</p></form>`);
      }
      if (p === '/auth/twitch/callback') {
        const to = await platform.twitchCallback(url.searchParams.get('code') || '', url.searchParams.get('state') || '');
        res.writeHead(302, { location: to, 'cache-control': 'no-store' }); return res.end();
      }
      if (p === '/api/stats') return json(res, 200, { ...platform.store.globalStats(), capacity: platform.capacity.stats(), rooms: platform.rooms.size });
      if (p === '/api/status') return json(res, 200, { ok: true, capacity: platform.capacity.stats(), features: platform.features(), persistence: sync ? { state: sync.state, pending: sync.pending(), error: sync.state === 'degraded' ? sync.lastError : '', hint: sync.migrationHint } : { state: 'local' }, twitchConnect: !!platform.twitchApi, bandwidth: platform.bandwidth.stats() });
      if (p.startsWith('/api/')) return json(res, 404, { error: 'not found' });
      // fichiers statiques, sinon application monopage
      let file = normalize(join(PUBLIC, p));
      if (!file.startsWith(PUBLIC)) { res.writeHead(403); return res.end(); }
      let st = await stat(file).catch(() => null);
      if (!st || st.isDirectory()) file = join(PUBLIC, 'index.html');
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream', 'cache-control': extname(file) === '.html' ? 'no-cache' : 'public, max-age=300' });
      res.end(body);
    } catch (e) { console.error(e); res.writeHead(500); res.end('Erreur'); }
  });

  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 64 * 1024, verifyClient: (info: any) => originOk(info.origin || info.req.headers.origin, info.req.headers.host),
    perMessageDeflate: cfg.wsCompression ? { threshold: 400, zlibDeflateOptions: { level: 1, memLevel: 7 }, concurrencyLimit: 4 } : false });
  // Bande passante réelle : octets effectivement écrits sur le réseau (HTTP + WebSocket, après compression)
  const sockets = new Map<any, number>();
  server.on('connection', (sock) => { sockets.set(sock, 0); sock.on('close', () => { platform.bandwidth.add(sock.bytesWritten - (sockets.get(sock) ?? 0)); sockets.delete(sock); }); });
  const meter = setInterval(() => { for (const [sock, prev] of sockets) { const now = sock.bytesWritten; platform.bandwidth.add(now - prev); sockets.set(sock, now); } }, 5000);
  meter.unref();
  wss.on('connection', (ws) => {
    const conn: Conn = { id: randomBytes(8).toString('hex'), send: (m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); }, sendRaw: (j) => { if (ws.readyState === 1 && ws.bufferedAmount < 512 * 1024) ws.send(j); } };
    let alive = true;
    platform.open(conn, () => {}, () => setTimeout(() => ws.close(4001, 'full'), 100));
    ws.on('message', (data) => { let msg: any; try { msg = JSON.parse(data.toString()); } catch { return; } platform.handle(conn, msg); });
    ws.on('pong', () => (alive = true));
    const hb = setInterval(() => { if (!alive) { ws.terminate(); return; } alive = false; try { ws.ping(); } catch {} }, 20_000);
    ws.on('close', () => { clearInterval(hb); platform.close(conn); });
  });

  server.listen(cfg.port, cfg.host, () => console.log(`Brouhaha prêt sur http://localhost:${cfg.port} — limite ${cfg.maxConnections} connexions, vocal ${cfg.voiceEnabled ? (cfg.turn.meteredKey ? 'activé (TURN Metered)' : cfg.turn.urls.length ? 'activé (TURN perso)' : 'activé (STUN seul, sans relais)') : 'désactivé'}, données ${sync ? `Supabase (${sync.state})` : 'SQLite locale'}, ${GAMES.length} jeux.`));
  // Render envoie SIGTERM avant la mise en veille : on vide la file Supabase avant de quitter.
  let stopping = false;
  const stop = async () => { if (stopping) return; stopping = true; try { for (const [sock, prev] of sockets) platform.bandwidth.add(sock.bytesWritten - prev); platform.bandwidth.commit(); } catch {} await sync?.close().catch(() => {}); process.exit(0); };
  process.once('SIGTERM', stop); process.once('SIGINT', stop);
  return { server, platform, wss, sync };
}

if (import.meta.main ?? process.argv[1]?.endsWith('index.ts')) startServer();
