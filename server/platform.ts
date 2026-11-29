import { randomBytes } from 'node:crypto';
import { Store, type Profile } from './db.ts';
import { Capacity } from './capacity.ts';
import { Room, type Conn, type Hub, PERM_LABELS, ALL_PERMS } from './room.ts';
import type { Game, Result } from './games/types.ts';
import { TwitchChat, type TwitchEvent, type TwitchBadge } from './chat/twitch.ts';
import { TwitchApi, type TwitchAuth } from './chat/twitch-api.ts';
import { Bandwidth } from './bandwidth.ts';
import { IceProvider } from './turn.ts';
import { ACHIEVEMENTS, CATALOG, levelOf, sanitizeLook, xpForLevel, MAX_LEVEL, CREATOR_LOOK, titleLabel } from './progress.ts';
import { DEFAULT_STREAMER_SETTINGS, type StreamerSettings, type Account, checkPassword, validUsername } from './db.ts';
import { YouTubeChat } from './chat/youtube.ts';
import { allow, filterText } from './moderation.ts';

export interface PlatformConfig {
  maxConnections: number; maxQueue: number; dbFile: string; voiceEnabled: boolean; twitchChat: boolean; youtubeApiKey: string;
  graceMs: number; stunServers: string[]; turn?: { meteredApp?: string; meteredKey?: string; urls?: string[]; user?: string; pass?: string }; adminToken: string; roomIdleMs: number;
  twitchClientId?: string; twitchClientSecret?: string; publicUrl?: string; frontUrl?: string; creatorTwitch?: string; bandwidthBudgetGb?: number; adsenseClient?: string; adsenseSlot?: string; adsenseH5?: boolean;
}

// XP offerte pour les soutiens Twitch (abonnement, abonnement offert, bits)
export const SUPPORT_XP = { sub: 150, resub: 150, subgift: 75, bitsPer100: 50, raid: 0 };
const CONTENT_GAMES = ['quiz', 'oracle', 'royaume'];

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export class Platform implements Hub {
  store: Store;
  capacity: Capacity;
  rooms = new Map<string, Room>();
  games: Map<string, Game>;
  config: PlatformConfig;
  currentRoom = new Map<string, string>(); // profileId -> code
  obsConns = new Map<string, Set<Conn>>(); // profileId -> conns publiques
  conns = new Set<Conn>();
  twitch?: TwitchChat;
  youtube = new Map<string, YouTubeChat>(); // profileId -> client
  voiceSent = new WeakMap<Conn, string>();
  ice: IceProvider;
  timers: ReturnType<typeof setInterval>[] = [];
  persistence: () => 'local' | 'supabase' | 'degraded' = () => 'local';
  twitchApi?: TwitchApi;
  bandwidth: Bandwidth;
  chatBadges = new Map<string, TwitchBadge[]>(); // "chaîne:login" -> badges vus dans le chat
  fetcher: (url: string, init?: any) => Promise<any> = fetch as any;
  private joinHintAt = new Map<string, number>();
  private loginCodes = new Map<string, { token: string; exp: number }>(); // connexion Twitch : code à usage unique
  private loginFails = new Map<string, { n: number; until: number }>();

  constructor(games: Game[], config: PlatformConfig) {
    this.ice = new IceProvider({ stun: config.stunServers, meteredApp: config.turn?.meteredApp, meteredKey: config.turn?.meteredKey, turnUrls: config.turn?.urls, turnUser: config.turn?.user, turnPass: config.turn?.pass });
    this.config = config;
    this.games = new Map(games.map((g) => [g.meta.id, g]));
    this.store = new Store(config.dbFile);
    this.capacity = new Capacity(config.maxConnections, config.maxQueue);
    this.bandwidth = new Bandwidth(this.store, config.bandwidthBudgetGb ?? 0);
    if (config.twitchChat) this.twitch = new TwitchChat((l) => this.onTwitch(l.channel, l.user, l.display, l.text, l.badges, l.emote), (e) => this.onTwitchEvent(e));
    if (config.twitchClientId && config.twitchClientSecret && config.publicUrl) this.twitchApi = new TwitchApi(config.twitchClientId, config.twitchClientSecret, config.publicUrl);
    this.timers.push(setInterval(() => { try { this.bandwidth.commit(); } catch (e) { console.error(e); } }, 15_000));
    this.timers.push(setInterval(() => this.housekeeping(), 30_000));
    if (config.voiceEnabled) this.timers.push(setInterval(() => this.voiceLoop(), 500));
  }
  shutdown() { this.timers.forEach(clearInterval); for (const r of this.rooms.values()) r.stopLoop(); this.twitch?.stop(); for (const y of this.youtube.values()) y.stop(); }

  capacityStats() { return this.capacity.stats(); }

  // ---------- Connexions (avec contrôle de capacité) ----------
  open(conn: Conn, onAdmit: () => void, onClose: (reason: string) => void) {
    this.capacity.request({
      id: conn.id,
      admit: () => { this.conns.add(conn); conn.send({ t: 'admitted', capacity: this.capacity.stats() }); onAdmit(); },
      queued: (pos) => conn.send({ t: 'queued', position: pos, capacity: this.capacity.stats() }),
      reject: (reason) => { conn.send({ t: 'rejected', reason }); onClose(reason); },
    });
  }
  close(conn: Conn) {
    this.capacity.release(conn.id);
    this.conns.delete(conn);
    conn.room?.detach(conn);
    for (const set of this.obsConns.values()) set.delete(conn);
  }
  isAdmitted(conn: Conn) { return this.conns.has(conn); }

  // ---------- Messages ----------
  handle(conn: Conn, msg: any) {
    if (!msg || typeof msg.t !== 'string') return;
    if (!this.conns.has(conn)) return; // en file d'attente : rien n'est traité
    if (!allow(conn, 40, 1000)) return conn.send({ t: 'reply', rid: msg.rid, error: 'Trop de messages, ralentis.' });
    const reply = (r: { ok?: any; error?: string | null }) => conn.send({ t: 'reply', rid: msg.rid, ...r });
    try {
      switch (msg.t) {
        case 'hello': {
          conn.token = typeof msg.token === 'string' && /^[A-Za-z0-9_-]{16,64}$/.test(msg.token) ? msg.token : randomBytes(16).toString('base64url');
          conn.profile = this.store.bySecret(String(msg.secret || ''));
          const v = this.store.viewer(conn.token);
          return reply({ ok: { token: conn.token, profile: conn.profile ? this.publicProfile(conn.profile, true) : null, viewer: { name: v.name, xp: v.xp, games: v.games, wins: v.wins, seen: v.seen }, account: this.accountView(conn.token), capacity: this.capacity.stats(), features: this.features() } });
        }
        case 'profile.create': {
          const name = filterText(String(msg.name || '').trim()).slice(0, 32);
          if (name.length < 2) return reply({ error: 'Nom de streamer trop court.' });
          const p = this.store.createProfile(name, String(msg.twitch || ''), String(msg.youtube || ''));
          conn.profile = p; this.refreshChats();
          return reply({ ok: this.publicProfile(p, true) });
        }
        case 'profile.update': {
          if (!conn.profile) return reply({ error: 'Profil requis.' });
          this.store.updateProfile(conn.profile.id, { name: msg.name ? filterText(String(msg.name)).slice(0, 32) : undefined, twitch: msg.twitch, youtube: msg.youtube, tutorialDone: msg.tutorialDone ? 1 : undefined });
          conn.profile = this.store.bySecret(conn.profile.secret)!;
          for (const r of this.rooms.values()) { if (r.host.id === conn.profile.id) r.host = conn.profile; const co = r.cohosts.get(conn.profile.id); if (co) co.profile = conn.profile; }
          this.refreshChats();
          return reply({ ok: this.publicProfile(conn.profile, true) });
        }
        case 'profile.rotateObs': {
          if (!conn.profile) return reply({ error: 'Profil requis.' });
          this.store.rotateObsKey(conn.profile.id); conn.profile = this.store.bySecret(conn.profile.secret)!;
          for (const c of this.obsConns.get(conn.profile.id) ?? []) c.send({ t: 'kicked', reason: 'Lien OBS renouvelé : mets à jour la source dans OBS.' });
          this.obsConns.delete(conn.profile.id);
          return reply({ ok: this.publicProfile(conn.profile, true) });
        }
        case 'profile.stats': {
          if (!conn.profile) return reply({ error: 'Profil requis.' });
          const rooms = [...this.rooms.values()].filter((r) => r.host.id === conn.profile!.id || r.cohosts.has(conn.profile!.id)).map((r) => ({ code: r.code, gameId: r.gameId, status: r.status, host: r.host.name, isHost: r.host.id === conn.profile!.id, members: [...r.members.values()].filter((m) => m.conns > 0).length }));
          return reply({ ok: { stats: this.store.streamerStats(conn.profile.slug), rooms } });
        }
        case 'room.create': {
          if (!conn.profile) return reply({ error: 'Crée d’abord ton profil streamer.' });
          if (!this.games.has(msg.gameId)) return reply({ error: 'Jeu inconnu.' });
          const room = this.createRoom(conn.profile, msg.gameId);
          return reply({ ok: { code: room.code } });
        }
        case 'room.close': {
          const r = this.rooms.get(String(msg.code)); if (!r) return reply({ error: 'Salle inconnue.' });
          if (!conn.profile || r.host.id !== conn.profile.id) return reply({ error: 'Seul le streamer principal ferme la salle.' });
          this.closeRoom(r, 'La salle a été fermée par le streamer.'); return reply({ ok: true });
        }
        case 'join': return reply(this.join(conn, msg));
        case 'leave': conn.room?.detach(conn); conn.room = undefined; return reply({ ok: true });
        case 'away': {
          // le viewer consulte une autre page du site : il garde sa place (file d'attente, partie) sans recevoir le jeu
          if (!conn.room) return reply({ ok: true });
          conn.away = !!msg.on;
          if (!conn.away) { conn.lastView = undefined; conn.bgSent = undefined; conn.room.sendRoom(conn); conn.room.sendView(conn); }
          return reply({ ok: true });
        }
        case 'invite.info': {
          const found = this.findInvite(String(msg.code)); if (!found) return reply({ error: 'Invitation introuvable.' });
          const { room, inv } = found;
          return reply({ ok: { kind: inv.kind, status: inv.status, perms: inv.perms.map((p) => PERM_LABELS[p]), target: inv.target, room: room.code, game: room.game.meta.name, gameId: room.gameId, host: room.host.name } });
        }
        case 'invite.accept': {
          const found = this.findInvite(String(msg.code)); if (!found) return reply({ error: 'Invitation introuvable.' });
          const r = found.room.acceptInvite(found.inv.code, conn.profile, String(msg.name || ''));
          if (r.ok?.kind === 'cohost' && conn.profile) { this.currentRoom.set(conn.profile.id, found.room.code); this.rebindObs(conn.profile.id); this.refreshChats(); }
          return reply(r);
        }
        case 'invite.refuse': {
          const found = this.findInvite(String(msg.code)); if (!found) return reply({ error: 'Invitation introuvable.' });
          return reply({ error: found.room.refuseInvite(found.inv.code) ?? undefined, ok: true });
        }
        case 'tutorial.seen': if (conn.token) this.store.markTutorialSeen(conn.token, String(msg.game).slice(0, 40)); return reply({ ok: true });
        case 'voice.on': {
          if (!this.config.voiceEnabled || !conn.room?.roomSettings.voice) return reply({ error: 'Vocal désactivé sur ce serveur ou dans cette salle.' });
          const mem = conn.memberId ? conn.room.members.get(conn.memberId) : undefined; if (!mem) return reply({ error: 'Rejoins d’abord la salle.' });
          mem.voiceOn = !!msg.on;
          if (!msg.on) return reply({ ok: true });
          this.ice.get().then((ice) => reply({ ok: { ice } }), () => reply({ ok: { ice: [] } }));
          return;
        }
        case 'rtc': {
          const r = conn.room; if (!this.config.voiceEnabled || !r || !conn.memberId) return;
          const to = String(msg.to);
          const mine = r.voicePeersOf(conn.memberId).peers.some((p) => p.id === to);
          const theirs = r.voicePeersOf(to).peers.some((p) => p.id === conn.memberId);
          if (!mine || !theirs) return; // signalisation refusée hors des canaux autorisés
          for (const c of r.conns) if (c.memberId === to && c.role !== 'public') c.send({ t: 'rtc', from: conn.memberId, data: msg.data });
          return;
        }
        // ---------- Progression du viewer ----------
        case 'viewer.progress': {
          if (!conn.token) return reply({ error: 'Session invalide.' });
          return reply({ ok: this.progressOf(conn.token) });
        }
        case 'viewer.look': {
          if (!conn.token) return reply({ error: 'Session invalide.' });
          const v = this.store.viewer(conn.token);
          const look = sanitizeLook(msg.look || {}, levelOf(v.xp), this.badgesWithCreator(v));
          this.store.setLook(conn.token, look);
          for (const r of this.rooms.values()) { const mem = r.members.get('v:' + conn.token); if (mem) { mem.look = look; r.markRoom(); } }
          return reply({ ok: this.progressOf(conn.token) });
        }
        // ---------- Comptes viewers ----------
        case 'account.register': {
          if (!conn.token) return reply({ error: 'Session invalide.' });
          if (this.store.accountByToken(conn.token)) return reply({ error: 'Tu es déjà connecté à un compte.' });
          const u = String(msg.username || '').trim(); const pw = String(msg.password || '');
          if (!validUsername(u)) return reply({ error: 'Pseudo : 3 à 20 caractères (lettres, chiffres, . _ -).' });
          if (filterText(u) !== u) return reply({ error: 'Ce pseudo n’est pas autorisé.' });
          if (pw.length < 8 || pw.length > 200) return reply({ error: 'Mot de passe : 8 caractères minimum.' });
          if (this.store.accountByName(u)) return reply({ error: 'Ce pseudo est déjà pris.' });
          const a = this.store.createAccount(conn.token, { username: u, password: pw }); // la progression actuelle devient celle du compte
          this.store.setViewerName(conn.token, u);
          return reply({ ok: { token: conn.token, account: this.accountView(conn.token) } });
        }
        case 'account.login': {
          if (!conn.token) return reply({ error: 'Session invalide.' });
          const u = String(msg.username || '').trim().toLowerCase(); const pw = String(msg.password || '');
          const f = this.loginFails.get(u);
          if (f && f.until > Date.now()) return reply({ error: `Trop d’essais. Réessaie dans ${Math.ceil((f.until - Date.now()) / 60000)} min.` });
          const a = this.store.accountByName(u);
          if (!a || !a.passHash || !checkPassword(pw, a.passHash)) {
            const n = (f && f.until <= Date.now() && f.n >= 8 ? 0 : f?.n ?? 0) + 1;
            this.loginFails.set(u, { n, until: n >= 8 ? Date.now() + 10 * 60_000 : 0 });
            return reply({ error: a && !a.passHash ? 'Ce compte se connecte avec Twitch.' : 'Pseudo ou mot de passe incorrect.' });
          }
          this.loginFails.delete(u);
          return reply({ ok: this.signIn(conn, a) });
        }
        case 'account.claim': {
          const c = this.loginCodes.get(String(msg.code || '')); this.loginCodes.delete(String(msg.code || ''));
          if (!c || c.exp < Date.now()) return reply({ error: 'Lien de connexion expiré, recommence.' });
          const a = this.store.accountByToken(c.token); if (!a) return reply({ error: 'Compte introuvable.' });
          return reply({ ok: this.signIn(conn, a) });
        }
        case 'account.rename': {
          const a = conn.token ? this.store.accountByToken(conn.token) : undefined; if (!a) return reply({ error: 'Connecte-toi d’abord.' });
          const u = String(msg.username || '').trim();
          if (!validUsername(u)) return reply({ error: 'Pseudo : 3 à 20 caractères (lettres, chiffres, . _ -).' });
          if (filterText(u) !== u) return reply({ error: 'Ce pseudo n’est pas autorisé.' });
          const taken = this.store.accountByName(u); if (taken && taken.id !== a.id) return reply({ error: 'Ce pseudo est déjà pris.' });
          this.store.renameAccount(a.id, a.token, u);
          for (const r of this.rooms.values()) { const m = r.members.get('v:' + a.token); if (m) { m.name = u; r.markRoom(); } }
          return reply({ ok: this.accountView(a.token) });
        }
        case 'account.password': {
          const a = conn.token ? this.store.accountByToken(conn.token) : undefined; if (!a) return reply({ error: 'Connecte-toi d’abord.' });
          if (a.passHash && !checkPassword(String(msg.current || ''), a.passHash)) return reply({ error: 'Mot de passe actuel incorrect.' });
          const pw = String(msg.next || ''); if (pw.length < 8 || pw.length > 200) return reply({ error: 'Mot de passe : 8 caractères minimum.' });
          this.store.setPassword(a.id, pw); return reply({ ok: this.accountView(conn.token!) });
        }
        case 'account.logout': {
          const t = randomBytes(16).toString('base64url'); conn.room?.detach(conn); conn.room = undefined; conn.token = t; this.store.viewer(t);
          return reply({ ok: { token: t } });
        }
        case 'account.delete': {
          const a = conn.token ? this.store.accountByToken(conn.token) : undefined; if (!a) return reply({ error: 'Aucun compte.' });
          if (a.passHash && !checkPassword(String(msg.password || ''), a.passHash)) return reply({ error: 'Mot de passe incorrect.' });
          if (!a.passHash && msg.confirm !== a.username) return reply({ error: 'Tape ton pseudo pour confirmer.' });
          this.store.deleteAccount(a); const t = randomBytes(16).toString('base64url'); conn.token = t; this.store.viewer(t);
          return reply({ ok: { token: t } });
        }
        // ---------- Connexion Twitch (application gratuite) ----------
        case 'twitch.begin': {
          if (!this.twitchApi) return reply({ error: 'Connexion Twitch non configurée sur ce serveur (TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET, PUBLIC_URL).' });
          const mode = msg.mode === 'streamer' ? 'streamer' : msg.mode === 'login' ? 'login' : 'viewer';
          if (mode === 'streamer' && !conn.profile) return reply({ error: 'Profil streamer requis.' });
          if (mode !== 'streamer' && !conn.token) return reply({ error: 'Session invalide.' });
          const back = this.safeBack(String(msg.back || ''));
          return reply({ ok: { url: this.twitchApi.begin(mode, mode === 'streamer' ? conn.profile!.id : conn.token!, back) } });
        }
        case 'twitch.unlink': {
          if (msg.mode === 'streamer') { if (!conn.profile) return reply({ error: 'Profil requis.' }); this.store.setTwitchAuth(conn.profile.id, null); conn.profile = this.store.profileById(conn.profile.id)!; this.syncProfile(conn.profile); return reply({ ok: this.publicProfile(conn.profile, true) }); }
          if (!conn.token) return reply({ error: 'Session invalide.' });
          this.store.unlinkTwitch(conn.token); return reply({ ok: this.progressOf(conn.token) });
        }
        case 'twitch.test': {
          if (!conn.profile) return reply({ error: 'Profil requis.' });
          const auth = this.store.twitchAuth(conn.profile); if (!auth || !this.twitchApi) return reply({ error: 'Connecte d’abord ton compte Twitch.' });
          const st = this.store.streamerSettings(conn.profile); const bot = st.useBot ? this.twitchBot() : null;
          this.twitchApi.announce(auth, this.saver(conn.profile.id), '✅ Brouhaha est bien connecté : les gagnants seront annoncés ici à chaque fin de partie.', bot?.id)
            .then((sent) => reply(sent ? { ok: true } : { error: `Twitch a refusé le message. Reconnecte ton compte Twitch${bot ? `, ou nomme le bot modérateur dans ton chat : /mod ${bot.login}` : ''}.` }));
          return;
        }
        case 'profile.settings': {
          if (!conn.profile) return reply({ error: 'Profil requis.' });
          if (msg.settings) {
            const cur = this.store.streamerSettings(conn.profile); const x = msg.settings;
            const next: StreamerSettings = { ...cur };
            for (const k of ['announceStart', 'announceWinners', 'twitchEvents', 'useBot'] as const) if (k in x) next[k] = !!x[k];
            if (['banner', 'endgame', 'none'].includes(x.ads)) next.ads = x.ads;
            if ('discordWebhook' in x) {
              const w = String(x.discordWebhook || '').trim();
              if (w && !/^https:\/\/(discord|discordapp)\.com\/api\/webhooks\/\d+\/[\w-]+$/.test(w)) return reply({ error: 'Lien de webhook Discord invalide (il commence par https://discord.com/api/webhooks/…).' });
              next.discordWebhook = w;
            }
            if (x.content && typeof x.content === 'object') {
              next.content = { ...cur.content };
              for (const g of CONTENT_GAMES) if (g in x.content) next.content[g] = (Array.isArray(x.content[g]) ? x.content[g] : String(x.content[g]).split('\n')).map((l: any) => filterText(String(l)).trim().slice(0, 200)).filter(Boolean).slice(0, 200);
            }
            this.store.setStreamerSettings(conn.profile.id, next);
            conn.profile = this.store.profileById(conn.profile.id)!; this.syncProfile(conn.profile);
          }
          return reply({ ok: this.settingsView(conn.profile) });
        }
        case 'discord.test': {
          if (!conn.profile) return reply({ error: 'Profil requis.' });
          const st = this.store.streamerSettings(conn.profile); if (!st.discordWebhook) return reply({ error: 'Aucun webhook Discord enregistré.' });
          this.discord(st.discordWebhook, '✅ Brouhaha est bien relié à ce salon : les parties et les gagnants seront annoncés ici.');
          return reply({ ok: true });
        }
        case 'admin.capacity': {
          if (!this.config.adminToken || msg.token !== this.config.adminToken) return reply({ error: 'Jeton admin invalide.' });
          this.capacity.setLimit(Number(msg.limit)); return reply({ ok: this.capacity.stats() });
        }
        default: {
          if (!conn.room) return reply({ error: 'Rejoins d’abord une salle.' });
          const r = conn.room.handle(conn, msg);
          if (r && typeof r === 'object') return reply(r);
          return reply(r ? { error: r } : { ok: true });
        }
      }
    } catch (e: any) { console.error(e); reply({ error: 'Erreur serveur.' }); }
  }

  publicProfile(p: Profile, withSecret: boolean) {
    const auth = this.store.twitchAuth(p);
    return { id: p.id, name: p.name, slug: p.slug, twitch: p.twitch, youtube: p.youtube, tutorialDone: !!p.tutorialDone, ...(withSecret ? { secret: p.secret, obsKey: p.obsKey, twitchConnected: auth ? { login: auth.login, display: auth.display, canWrite: auth.scopes.includes('user:write:chat'), canCheck: auth.scopes.includes('channel:read:subscriptions'), canBot: auth.scopes.includes('channel:bot') } : null, creator: this.isCreator(auth?.login) } : {}), currentRoom: this.currentRoom.get(p.id) && this.rooms.has(this.currentRoom.get(p.id)!) ? this.currentRoom.get(p.id) : null };
  }
  features() {
    return { persistence: this.persistence(), twitchConnect: !!this.twitchApi, twitchBot: this.twitchApi ? this.twitchBot()?.login ?? null : null, ads: this.config.adsenseClient ? { client: this.config.adsenseClient, slot: this.config.adsenseSlot || '', h5: !!this.config.adsenseH5 } : null, bandwidth: this.bandwidth.stats(), voice: this.config.voiceEnabled ? { turn: this.ice.mode, error: this.ice.lastError || undefined } : false, twitchChat: !!this.twitch, youtubeChat: !!this.config.youtubeApiKey, maxConnections: this.capacity.limit, permissions: ALL_PERMS.map((p) => ({ id: p, label: PERM_LABELS[p] })) };
  }

  // ---------- Progression, identités, annonces ----------
  accountView(token?: string) {
    const a = token ? this.store.accountByToken(token) : undefined; if (!a) return null;
    return { username: a.username, twitch: a.twitchLogin || '', hasPassword: !!a.passHash, createdAt: a.createdAt };
  }
  /** Connexion à un compte : la progression invitée du navigateur est fusionnée, puis la session prend le jeton du compte. */
  signIn(conn: Conn, a: Account) {
    if (conn.token && conn.token !== a.token && !this.store.accountByToken(conn.token)) this.store.mergeViewer(conn.token, a.token);
    conn.room?.detach(conn); conn.room = undefined; conn.token = a.token;
    return { token: a.token, account: this.accountView(a.token) };
  }
  twitchBot(): { id: string; login: string; display: string } | null { return this.store.getMeta('twitchBot'); }
  isCreator(login?: string) { return !!login && !!this.config.creatorTwitch && login.toLowerCase() === this.config.creatorTwitch.toLowerCase(); }
  safeBack(back: string) {
    const front = (this.config.frontUrl || '').replace(/\/+$/, '');
    try { const u = new URL(back); if (front && u.origin === new URL(front).origin) return u.toString(); if (this.config.publicUrl && u.origin === new URL(this.config.publicUrl).origin) return u.toString(); } catch {}
    return front ? front + '/parametres' : '/parametres';
  }
  saver(profileId: string) { return (a: TwitchAuth | null) => { this.store.setTwitchAuth(profileId, a); const p = this.store.profileById(profileId); if (p) this.syncProfile(p); }; }
  syncProfile(p: Profile) { for (const r of this.rooms.values()) { if (r.host.id === p.id) r.host = p; const co = r.cohosts.get(p.id); if (co) co.profile = p; } }
  settingsView(p: Profile) { const st = this.store.streamerSettings(p); return { ...st, discordWebhook: st.discordWebhook ? st.discordWebhook.replace(/\/[\w-]+$/, '/••••••') : '', hasDiscord: !!st.discordWebhook, contentGames: CONTENT_GAMES }; }
  /** Badges d'un viewer, plus « createur » si son compte Twitch vérifié est celui du créateur. */
  badgesWithCreator(v: { badges: string[]; twitchLogin?: string }) { return this.isCreator(v.twitchLogin) ? [...v.badges, 'createur'] : v.badges; }
  progressOf(token: string) {
    const pr = this.store.progress(token);
    if (this.isCreator(pr.twitch)) pr.badges = [...pr.badges, 'createur'];
    const cat = Object.fromEntries(Object.entries(CATALOG).map(([k, items]) => [k, items.map((it) => ({ ...it, unlocked: it.badge ? pr.badges.includes(it.badge) : pr.level >= (it.lvl ?? 1) }))]));
    const ach = ACHIEVEMENTS.map(({ test, ...a }) => ({ ...a, got: pr.badges.includes(a.id) }));
    return { ...pr, catalog: cat, achievements: ach, maxLevel: MAX_LEVEL, nextLevels: [pr.level + 1, pr.level + 2].filter((l) => l <= MAX_LEVEL).map((l) => ({ level: l, xp: xpForLevel(l) })), creator: this.isCreator(pr.twitch), twitchConnect: !!this.twitchApi };
  }
  lookOf(memberId: string) {
    const t = memberId.startsWith('v:') ? memberId.slice(2) : memberId.startsWith('tw:') ? memberId : '';
    if (!t) return undefined;
    const v = this.store.viewer(t);
    if (memberId.startsWith('tw:') && this.isCreator(memberId.slice(3)) && !v.look.color.startsWith('fx:')) return CREATOR_LOOK; // créateur jouant depuis le chat
    return sanitizeLook(v.look, levelOf(v.xp), this.badgesWithCreator(v)); // revérifié : un élément réservé n'est jamais affiché sans le droit
  }
  levelUp(_id: string, before: number, after: number) { const a = levelOf(before), b = levelOf(after); return b > a ? { from: a, to: b } : null; }
  achievementLabel(id: string) { const a = ACHIEVEMENTS.find((x) => x.id === id); return a ? `${a.icon} ${a.label}` : id; }
  adsMode(room: Room) { return this.config.adsenseClient ? this.store.streamerSettings(room.host).ads : 'none'; }
  contentFor(room: Room) { if (!CONTENT_GAMES.includes(room.gameId)) return undefined; const c = this.store.streamerSettings(room.host).content[room.gameId]; return c?.length ? c : undefined; }
  tokenOf(memberId: string) { return memberId.startsWith('v:') ? memberId.slice(2) : memberId.startsWith('tw:') ? memberId : ''; }
  crowdXp(_room: Room, ids: string[]) { for (const id of ids) { const t = this.tokenOf(id); if (t) this.store.addXp(t, 5); } }
  seriesPodium(room: Room, ids: string[]) {
    for (const id of ids) { const t = this.tokenOf(id); if (!t) continue; for (const b of this.store.addPodium(t)) room.toastTo(id, `🏅 Succès débloqué : ${this.achievementLabel(b)}`); }
  }
  /** Identité d'un membre : niveau, apparence, compte Twitch lié, statut (abonné, VIP, modo), créateur. */
  enrich(room: Room, memberId: string, token?: string, profile?: Profile) {
    const mem = room.members.get(memberId); if (!mem) return;
    if (memberId.startsWith('p:') && profile) {
      const auth = this.store.twitchAuth(profile);
      mem.badges = ['broadcaster']; mem.creator = this.isCreator(auth?.login); mem.twitchLogin = auth?.login;
      return;
    }
    if (!token) return;
    const v = this.store.viewer(token);
    mem.look = v.look; mem.level = levelOf(v.xp);
    mem.twitchLogin = v.twitchLogin || undefined;
    mem.creator = this.isCreator(v.twitchLogin);
    if (!v.twitchLogin) return;
    const seen = new Set<string>();
    for (const p of room.streamerProfiles()) for (const b of this.chatBadges.get(`${p.twitch}:${v.twitchLogin}`) ?? []) seen.add(b);
    mem.badges = [...seen];
    const auth = this.store.twitchAuth(room.host);
    if (auth && this.twitchApi && v.twitchId) {
      this.twitchApi.badgesOf(auth, this.saver(room.host.id), v.twitchId).then((b) => { mem.badges = [...new Set([...mem.badges, ...b])]; room.markRoom(); }).catch(() => {});
    }
  }
  frontUrl() { return (this.config.frontUrl || '').replace(/\/+$/, ''); }
  announce(room: Room, kind: 'open' | 'start' | 'winners' | 'series' | 'raid' | 'support', text: string) {
    const front = this.frontUrl();
    const link = front ? ` ${front}/salle/${room.code}` : '';
    for (const p of room.streamerProfiles()) {
      const st = this.store.streamerSettings(p);
      const wanted = kind === 'start' || kind === 'raid' || kind === 'open' ? st.announceStart : st.announceWinners;
      if (!wanted) continue;
      const msg = kind === 'raid' ? text + link : text; // « open » contient déjà le lien ; « start » n'en a plus besoin
      const auth = this.store.twitchAuth(p);
      if (auth && this.twitchApi) this.twitchApi.announce(auth, this.saver(p.id), msg, st.useBot ? this.twitchBot()?.id : undefined);
      if (st.discordWebhook && kind !== 'raid' && kind !== 'support') this.discord(st.discordWebhook, msg);
    }
  }
  discord(url: string, content: string) {
    this.fetcher(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'Brouhaha', content: content.slice(0, 1900), allowed_mentions: { parse: [] } }) }).then((r: any) => { if (!r.ok) console.error('[discord] HTTP', r.status); }).catch((e: any) => console.error('[discord]', e.message));
  }
  chatJoinHint(room: Room, user: string) {
    const k = room.code; if (Date.now() - (this.joinHintAt.get(k) ?? 0) < 20_000) return; this.joinHintAt.set(k, Date.now());
    const front = (this.config.frontUrl || '').replace(/\/+$/, '');
    const auth = this.store.twitchAuth(room.host);
    if (auth && this.twitchApi) this.twitchApi.announce(auth, this.saver(room.host.id), `@${user} pour jouer, ouvre ${front ? `${front}/salle/${room.code}` : `le site avec le code ${room.code}`} et clique « Je veux jouer » 🎮`, this.store.streamerSettings(room.host).useBot ? this.twitchBot()?.id : undefined);
  }
  async twitchCallback(code: string, state: string): Promise<string> {
    const api = this.twitchApi; if (!api) return '/';
    const st = api.takeState(state); if (!st) return this.safeBack('') + '?twitch=expire';
    const sep = st.back.includes('?') ? '&' : '?';
    try {
      const auth = await api.exchange(code);
      if (st.mode === 'bot') {
        this.store.setMeta('twitchBot', { id: auth.userId, login: auth.login, display: auth.display });
        console.log(`[twitch] compte bot connecté : ${auth.login}`);
        return st.back + sep + 'twitch=bot';
      }
      if (st.mode === 'streamer') {
        this.store.setTwitchAuth(st.who, auth);
        const p = this.store.profileById(st.who);
        if (p) { if (!p.twitch) this.store.updateProfile(p.id, { twitch: auth.login }); const np = this.store.profileById(p.id)!; this.syncProfile(np); for (const r of this.rooms.values()) if (r.streamerProfiles().some((x) => x.id === np.id)) this.enrich(r, 'p:' + np.id, undefined, np); }
        this.refreshChats();
      } else {
        // connexion ou liaison d'un viewer : le compte Twitch identifie le compte Brouhaha
        const mine = this.store.accountByToken(st.who);
        const owner = this.store.accountByTwitch(auth.userId);
        if (st.mode === 'viewer' && mine && owner && owner.id !== mine.id) return st.back + sep + 'twitch=deja';
        let account = owner ?? mine;
        if (!account) account = this.store.createAccount(st.who, { username: validUsername(auth.login) ? auth.login : 'viewer' + auth.userId.slice(-6), twitchId: auth.userId, twitchLogin: auth.login });
        else if (!account.twitchId) this.store.setAccountTwitch(account.id, auth.userId, auth.login);
        this.store.linkTwitch(account.token, auth.userId, auth.login);
        if (account.token !== st.who) { this.store.mergeViewer(st.who, account.token); }
        for (const r of this.rooms.values()) if (r.members.has('v:' + account.token)) { this.enrich(r, 'v:' + account.token, account.token); r.markRoom(); }
        // le navigateur récupère le jeton du compte avec un code à usage unique (le site et le serveur sont sur deux domaines)
        const code = randomBytes(18).toString('base64url'); this.loginCodes.set(code, { token: account.token, exp: Date.now() + 120_000 });
        for (const [k, v] of this.loginCodes) if (v.exp < Date.now()) this.loginCodes.delete(k);
        return st.back + sep + 'twitch=ok&login=' + code;
      }
      return st.back + sep + 'twitch=ok';
    } catch (e: any) { console.error('[twitch] connexion échouée :', e.message); return st.back + sep + 'twitch=erreur'; }
  }

  newCode() { let c = ''; do { c = Array.from(randomBytes(6), (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join(''); } while (this.rooms.has(c)); return c; }

  createRoom(profile: Profile, gameId: string) {
    const room = new Room(this, this.newCode(), profile, gameId);
    this.rooms.set(room.code, room);
    room.start();
    this.currentRoom.set(profile.id, room.code);
    this.rebindObs(profile.id);
    this.refreshChats();
    room.announceOpen();
    return room;
  }
  closeRoom(r: Room, reason: string) {
    r.stopLoop();
    for (const c of [...r.conns]) { c.send({ t: 'kicked', reason }); r.detach(c); c.room = undefined; }
    this.rooms.delete(r.code);
    for (const p of r.streamerProfiles()) if (this.currentRoom.get(p.id) === r.code) { this.currentRoom.delete(p.id); this.rebindObs(p.id); }
    this.refreshChats();
  }

  join(conn: Conn, msg: any): { ok?: any; error?: string } {
    if (msg.as === 'public') {
      const p = this.store.bySlug(String(msg.slug || ''));
      if (!p || p.obsKey !== msg.obsKey) return { error: 'Lien OBS invalide.' };
      conn.room?.detach(conn); conn.room = undefined;
      let set = this.obsConns.get(p.id); if (!set) this.obsConns.set(p.id, (set = new Set()));
      set.add(conn);
      (conn as any).obsFor = p.id;
      this.bindObs(conn, p);
      return { ok: { streamer: p.name } };
    }
    const room = this.rooms.get(String(msg.code || '').toUpperCase());
    if (!room) return { error: 'Salle introuvable. Vérifie le code.' };
    const as = ['viewer', 'manage', 'streamer'].includes(msg.as) ? msg.as : 'viewer';
    if (as === 'viewer' && !room.roomSettings.allowGuests && !conn.profile) return { error: 'Salle réservée.' };
    conn.room?.detach(conn);
    const err = room.attach(conn, as, { name: msg.name, community: msg.community, modKey: msg.modKey });
    if (err) { conn.room = undefined; return { error: err }; }
    if (as === 'viewer' && conn.token && msg.name) this.store.setViewerName(conn.token, String(msg.name).slice(0, 20));
    if (conn.memberId) { this.enrich(room, conn.memberId, conn.token, conn.profile); room.markRoom(); }
    const v = conn.token ? this.store.viewer(conn.token) : null;
    return { ok: { code: room.code, gameId: room.gameId, tutorialSeen: !!v?.seen[room.gameId] } };
  }

  bindObs(conn: Conn, p: Profile) {
    const code = this.currentRoom.get(p.id);
    const room = code ? this.rooms.get(code) : undefined;
    if (conn.room && conn.room !== room) conn.room.detach(conn);
    if (!room) { conn.room = undefined; conn.send({ t: 'obs.idle', streamer: p.name }); return; }
    if (conn.room !== room) room.attach(conn, 'public');
  }
  rebindObs(profileId: string) {
    const p = this.store.profileById(profileId);
    if (!p) return;
    for (const c of this.obsConns.get(profileId) ?? []) this.bindObs(c, p);
  }

  findInvite(code: string) {
    for (const room of this.rooms.values()) { const inv = room.invites.get(code); if (inv) return { room, inv }; }
    return null;
  }

  onRoomChanged(_room: Room) { /* point d'extension (journal, métriques) */ }

  recordMatch(room: Room, r: Result) {
    const m = room.match!;
    return this.store.recordMatch({
      room: room.code, game: room.gameId, host: room.host.slug, communities: room.communities(), label: r.label,
      // les bots ne figurent ni dans les classements ni dans l'XP
      players: m.participants.filter((p) => !p.id.startsWith('b:')).map((p) => ({ key: p.id, name: p.name, community: p.community, score: r.scores[p.id] ?? 0, won: r.winners.includes(p.id), isStreamer: p.isStreamer })),
    }, this.games.size);
  }

  // ---------- Chats Twitch / YouTube ----------
  refreshChats() {
    if (this.twitch) {
      const chans = new Set<string>();
      for (const r of this.rooms.values()) if (r.roomSettings.chatCommands) for (const p of r.streamerProfiles()) if (p.twitch) chans.add(p.twitch);
      this.twitch.setChannels([...chans]);
    }
    if (this.config.youtubeApiKey) {
      const wanted = new Map<string, Profile>();
      for (const r of this.rooms.values()) for (const p of r.streamerProfiles()) if (p.youtube) wanted.set(p.id, p);
      for (const [id, yt] of this.youtube) if (!wanted.has(id) || wanted.get(id)!.youtube !== yt.videoId) { yt.stop(); this.youtube.delete(id); }
      for (const [id, p] of wanted) if (!this.youtube.has(id)) {
        const yt = new YouTubeChat(this.config.youtubeApiKey, p.youtube, (l) => this.onYouTube(id, l.user, l.display, l.text));
        this.youtube.set(id, yt); yt.start();
      }
    }
  }
  onTwitch(channel: string, user: string, display: string, text: string, badges: TwitchBadge[] = [], emote?: string) {
    this.chatBadges.set(`${channel}:${user}`, badges);
    if (this.chatBadges.size > 20_000) this.chatBadges.delete(this.chatBadges.keys().next().value!);
    for (const r of this.rooms.values()) {
      const owner = r.streamerProfiles().find((p) => p.twitch === channel);
      if (!owner) continue;
      r.onPlatformChat({ id: 'tw:' + user, name: display, community: owner.slug }, text);
      const mem = r.members.get('tw:' + user);
      if (mem) { mem.badges = badges; mem.creator = this.isCreator(user); }
      for (const m of r.members.values()) if (m.twitchLogin === user && m.id.startsWith('v:')) { const before = m.badges.join(); m.badges = [...new Set([...m.badges, ...badges])]; if (m.badges.join() !== before) r.markRoom(); }
      // réactions : un message composé uniquement d'une émote ou d'un émoji s'envole sur l'écran OBS
      const t = text.trim();
      if (emote) r.react(undefined, t.split(/\s+/)[0].slice(0, 25), `https://static-cdn.jtvnw.net/emoticons/v2/${emote}/default/dark/2.0`);
      else if (/^\p{Extended_Pictographic}[\uFE0F\u200D\p{Extended_Pictographic}]*$/u.test(t)) r.react(undefined, t);
    }
  }
  /** Abonnements, abonnements offerts, bits et raids lus dans le chat (sans compte développeur). */
  onTwitchEvent(e: TwitchEvent) {
    const xp = e.kind === 'bits' ? Math.min(500, Math.floor(e.count / 100 * SUPPORT_XP.bitsPer100)) : e.kind === 'subgift' ? SUPPORT_XP.subgift * Math.min(e.count, 20) : e.kind === 'raid' ? 0 : SUPPORT_XP[e.kind];
    let credited = false;
    for (const r of this.rooms.values()) {
      const owner = r.streamerProfiles().find((p) => p.twitch === e.channel); if (!owner) continue;
      if (!this.store.streamerSettings(r.host).twitchEvents) continue;
      if (xp && e.user && !credited) { credited = true; for (const t of this.store.tokensForTwitch(e.user)) this.store.addXp(t, xp); }
      for (const m of r.members.values()) if ((m.twitchLogin === e.user || m.id === 'tw:' + e.user) && e.user) {
        if (e.kind === 'sub' || e.kind === 'resub') m.badges = [...new Set([...m.badges, 'subscriber'])];
        const t = this.tokenOf(m.id); if (t) m.level = levelOf(this.store.viewer(t).xp);
      }
      r.onSupport(e, e.user ? xp : 0);
      if (e.kind === 'raid') this.announce(r, 'raid', `🚀 Bienvenue aux ${e.count} raiders de ${e.display} ! On joue ensemble sur Brouhaha, rejoignez la partie :`);
    }
  }
  onYouTube(profileId: string, user: string, display: string, text: string) {
    for (const r of this.rooms.values()) {
      const owner = r.streamerProfiles().find((p) => p.id === profileId);
      if (owner) r.onPlatformChat({ id: 'yt:' + user, name: display, community: owner.slug }, text);
    }
  }

  // ---------- Vocal ----------
  voiceLoop() {
    for (const r of this.rooms.values()) {
      if (!r.roomSettings.voice) continue;
      r.voiceMemo = { spec: new Map(), raw: new Map() };
      try { for (const c of r.conns) {
        if (!c.memberId || c.role === 'public' || c.role === 'manage') continue;
        const v = r.voicePeersOf(c.memberId);
        const key = JSON.stringify(v);
        if (this.voiceSent.get(c) !== key) { this.voiceSent.set(c, key); c.send({ t: 'voice', ...v }); }
      } } finally { r.voiceMemo = null; }
    }
  }

  housekeeping() {
    for (const r of [...this.rooms.values()]) {
      const online = [...r.conns].length;
      if (online === 0 && r.status !== 'playing' && Date.now() - r.lastActivity > this.config.roomIdleMs) this.closeRoom(r, 'Salle fermée pour inactivité.');
    }
  }
}
