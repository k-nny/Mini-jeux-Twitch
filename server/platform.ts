import { randomBytes } from 'node:crypto';
import { Store, type Profile } from './db.ts';
import { Capacity } from './capacity.ts';
import { Room, type Conn, type Hub, PERM_LABELS, ALL_PERMS } from './room.ts';
import type { Game, Result } from './games/types.ts';
import { TwitchChat } from './chat/twitch.ts';
import { YouTubeChat } from './chat/youtube.ts';
import { allow, filterText } from './moderation.ts';

export interface PlatformConfig {
  maxConnections: number; maxQueue: number; dbFile: string; voiceEnabled: boolean; twitchChat: boolean; youtubeApiKey: string;
  graceMs: number; stunServers: string[]; adminToken: string; roomIdleMs: number;
}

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
  timers: ReturnType<typeof setInterval>[] = [];
  persistence: () => 'local' | 'supabase' | 'degraded' = () => 'local';

  constructor(games: Game[], config: PlatformConfig) {
    this.config = config;
    this.games = new Map(games.map((g) => [g.meta.id, g]));
    this.store = new Store(config.dbFile);
    this.capacity = new Capacity(config.maxConnections, config.maxQueue);
    if (config.twitchChat) this.twitch = new TwitchChat((l) => this.onTwitch(l.channel, l.user, l.display, l.text));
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
          return reply({ ok: { token: conn.token, profile: conn.profile ? this.publicProfile(conn.profile, true) : null, viewer: { name: v.name, xp: v.xp, games: v.games, wins: v.wins, seen: v.seen }, capacity: this.capacity.stats(), features: this.features() } });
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
          mem.voiceOn = !!msg.on; return reply({ ok: true });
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
    return { id: p.id, name: p.name, slug: p.slug, twitch: p.twitch, youtube: p.youtube, tutorialDone: !!p.tutorialDone, ...(withSecret ? { secret: p.secret, obsKey: p.obsKey } : {}), currentRoom: this.currentRoom.get(p.id) && this.rooms.has(this.currentRoom.get(p.id)!) ? this.currentRoom.get(p.id) : null };
  }
  features() {
    return { persistence: this.persistence(), voice: this.config.voiceEnabled, twitchChat: !!this.twitch, youtubeChat: !!this.config.youtubeApiKey, maxConnections: this.capacity.limit, permissions: ALL_PERMS.map((p) => ({ id: p, label: PERM_LABELS[p] })) };
  }

  newCode() { let c = ''; do { c = Array.from(randomBytes(6), (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join(''); } while (this.rooms.has(c)); return c; }

  createRoom(profile: Profile, gameId: string) {
    const room = new Room(this, this.newCode(), profile, gameId);
    this.rooms.set(room.code, room);
    room.start();
    this.currentRoom.set(profile.id, room.code);
    this.rebindObs(profile.id);
    this.refreshChats();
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
    this.store.recordMatch({
      room: room.code, game: room.gameId, host: room.host.slug, communities: room.communities(), label: r.label,
      players: m.participants.map((p) => ({ key: p.id, name: p.name, community: p.community, score: r.scores[p.id] ?? 0, won: r.winners.includes(p.id), isStreamer: p.isStreamer })),
    });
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
  onTwitch(channel: string, user: string, display: string, text: string) {
    for (const r of this.rooms.values()) {
      const owner = r.streamerProfiles().find((p) => p.twitch === channel);
      if (owner) r.onPlatformChat({ id: 'tw:' + user, name: display, community: owner.slug }, text);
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
      for (const c of r.conns) {
        if (!c.memberId || c.role === 'public' || c.role === 'manage') continue;
        const v = r.voicePeersOf(c.memberId);
        const key = JSON.stringify(v);
        if (this.voiceSent.get(c) !== key) { this.voiceSent.set(c, key); c.send({ t: 'voice', ...v }); }
      }
    }
  }

  housekeeping() {
    for (const r of [...this.rooms.values()]) {
      const online = [...r.conns].length;
      if (online === 0 && r.status !== 'playing' && Date.now() - r.lastActivity > this.config.roomIdleMs) this.closeRoom(r, 'Salle fermée pour inactivité.');
    }
  }
}
