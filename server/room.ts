import { randomBytes } from 'node:crypto';
import type { Game, Ctx, Participant, Result, Viewer, View, Action } from './games/types.ts';
import { seededRng, shuffle } from './games/lib.ts';
import type { Profile } from './db.ts';
import { filterText } from './moderation.ts';
import { winQuip, startLine, openLine } from './messages.ts';
import { policyVoice, voiceModeOf, MAX_PEERS, type VoiceSpec } from './voice-policy.ts';
import { COSMETIC_GAMES, titleLabel, type Look } from './progress.ts';
import { newBrain, think, endChat, BOT_NAMES, BOT_LEVELS, type BotBrain, type BotLevel } from './bots.ts';

export type Perm = 'start' | 'settings' | 'players' | 'moderate' | 'events' | 'private' | 'voice';
export const ALL_PERMS: Perm[] = ['start', 'settings', 'players', 'moderate', 'events', 'private', 'voice'];
export const PERM_LABELS: Record<Perm, string> = {
  start: 'Lancer, mettre en pause et arrêter les parties',
  settings: 'Modifier le jeu et ses paramètres',
  players: 'Gérer les joueurs (sélection, équipes)',
  moderate: 'Modérer (exclure, bannir, rendre muet)',
  events: 'Déclencher des événements',
  private: 'Voir les informations privées du streamer principal',
  voice: 'Modérer le vocal',
};

/** Jeux où l'identité des joueurs est cachée : aucune marque visuelle ajoutée, même pour le streamer. */
export const HIDDEN_IDENTITY = new Set(['balmasque', 'prophunt', 'possession', 'effraction', 'traitre', 'mutinerie', 'convoi']);
export const REACTIONS = ['😂', '🔥', '😱', '👏', '❤️', '💀', '🎉', '😮'];

export type ConnRole = 'viewer' | 'manage' | 'streamer' | 'public';
export interface Conn {
  id: string;
  send(msg: any): void;
  room?: Room;
  role?: ConnRole;
  memberId?: string; // membre représenté
  profile?: Profile; // si streamer authentifié
  modId?: string;
  token?: string; // jeton de session viewer
  rate?: { t: number; n: number };
  sendRaw?(json: string): void; // envoi d'un message déjà sérialisé
  lastView?: string;
  bgSent?: Set<string>;
  away?: boolean; // navigue ailleurs sur le site : reste dans la salle, mais ne reçoit plus les images du jeu
}

// Arrondit les décimales (positions, jauges) pour alléger les messages
const round = (_k: string, v: any) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 10) / 10 : v);

export interface Member {
  id: string;
  name: string;
  kind: 'viewer' | 'streamer' | 'chat';
  community: string;
  conns: number;
  lastSeen: number;
  mutedText: boolean;
  mutedVoice: boolean;
  wantsToPlay: boolean;
  priority: boolean;
  points: number;
  voiceOn: boolean;
  badges: string[]; // statuts Twitch : broadcaster, moderator, vip, subscriber, founder
  creator: boolean; // créateur de la plateforme (compte Twitch vérifié)
  twitchLogin?: string;
  look?: Look;
  level: number;
  reactAt?: number;
}

/** Icônes affichées à côté d'un pseudo (créateur, streamer, modérateur, VIP, abonné). */
export function iconsOf(m: Pick<Member, 'kind' | 'badges' | 'creator'>) {
  let s = '';
  if (m.creator) s += '🛠️';
  if (m.kind === 'streamer' || m.badges.includes('broadcaster')) s += '👑';
  if (m.badges.includes('moderator')) s += '⚔️';
  if (m.badges.includes('vip')) s += '💎';
  if (m.badges.includes('subscriber') || m.badges.includes('founder')) s += '💜';
  return s;
}
export const isSupporter = (m: Pick<Member, 'badges'>) => m.badges.some((b) => b === 'subscriber' || b === 'founder' || b === 'vip');

export interface Cohost { profile: Profile; perms: Set<Perm>; playing: boolean; joinedAt: number; }
export interface Invite { code: string; kind: 'cohost' | 'mod'; perms: Perm[]; status: 'pending' | 'accepted' | 'refused' | 'revoked'; target: string; acceptedBy?: string; createdAt: number; }
export interface Mod { id: string; name: string; perms: Set<Perm>; key: string; }
export interface ChatMsg { id: number; from: string; name: string; community: string; text: string; at: number; scope: 'all' | 'team' | 'system'; quick?: boolean; icons?: string; }

export interface Hub {
  games: Map<string, Game>;
  config: { voiceEnabled: boolean; graceMs: number; stunServers: string[] };
  recordMatch(room: Room, r: Result): { xp: Record<string, { gained: number; before: number; after: number }>; fresh: Record<string, string[]> } | void;
  onRoomChanged(room: Room): void;
  capacityStats(): any;
  lookOf?(memberId: string): Look | undefined;
  announce?(room: Room, kind: 'open' | 'start' | 'winners' | 'series' | 'raid' | 'support', text: string): void;
  frontUrl?(): string;
  contentFor?(room: Room): string[] | undefined;
  bandwidth?: { eco(): boolean; blockRealtime(): boolean };
  seriesPodium?(room: Room, ids: string[]): void;
  levelUp?(memberId: string, before: number, after: number): { from: number; to: number } | null;
  achievementLabel?(id: string): string;
  crowdXp?(room: Room, memberIds: string[]): void;
  adsMode?(room: Room): string;
  chatJoinHint?(room: Room, user: string): void;
}
export interface SeriesState { games: string[]; idx: number; scores: Map<string, { name: string; community: string; points: number; wins: number; icons: string }>; done: boolean; autoAt?: number; }

export interface Match {
  game: Game;
  state: any;
  ctx: Ctx;
  participants: Participant[];
  left: Set<string>;
  elapsed: number;
  result?: Result;
  toasts: { to: string | null; msg: string }[];
  log: string[];
  startedAt: number;
  publicBuffer: { at: number; view: View }[];
  lastPublic?: View;
  decor: Map<string, { prefix: string; color?: string; shape?: string; ring?: string; acc?: string; pattern?: string; eyes?: string; mode: 'full' | 'accent' | 'streamer' }>;
  clip: { at: number; view: View }[];
}

export class Room {
  code: string;
  hub: Hub;
  host: Profile;
  gameId: string;
  settings: Record<string, any> = {};
  roomSettings = { selectMode: 'first' as 'first' | 'random', crowdVotes: true, crowdVoteEvery: 60, bets: true, chatCommands: true, voice: false, allowGuests: true, slowChat: 1, supporterPriority: true, supportEvents: true, reactions: true, autoNext: true, bots: 0, botLevel: 'moyen' as BotLevel };
  bots = new Map<string, BotBrain>(); // bots de la partie en cours
  series?: SeriesState;
  nextAt = 0; // compte à rebours « prochaine partie » (affiché sur les widgets OBS)
  reactBuf: { e: string; img?: string }[] = [];
  banner?: { text: string; until: number; kind: string };
  lastXp?: { name: string; gained: number; level?: string; icons: string }[];
  crowdActive = new Set<string>(); // membres de la foule (site ou chat) ayant participé pendant la partie
  status: 'lobby' | 'playing' | 'ended' = 'lobby';
  paused = false;
  pausedReason = '';
  cohosts = new Map<string, Cohost>();
  invites = new Map<string, Invite>();
  mods = new Map<string, Mod>();
  members = new Map<string, Member>();
  bans = new Set<string>();
  kicked = new Map<string, number>();
  conns = new Set<Conn>();
  chat: ChatMsg[] = [];
  chatSeq = 0;
  match?: Match;
  history: { game: string; label: string; at: number }[] = [];
  crowd: { vote?: { options: { id: string; label: string }[]; votes: Map<string, number>; endsAt: number }; nextVoteAt: number; bets: Map<string, { side: 'streamer' | 'viewers'; amount: number }>; betsOpen: boolean; lastPayout?: string } = { nextVoteAt: 0, bets: new Map(), betsOpen: false };
  timer?: ReturnType<typeof setInterval>;
  lastTick = Date.now();
  createdAt = Date.now();
  lastActivity = Date.now();
  hostAwaySince = 0;
  dirtyRoom = true;
  seq = 0;

  constructor(hub: Hub, code: string, host: Profile, gameId: string) {
    this.hub = hub; this.code = code; this.host = host;
    this.gameId = gameId;
    this.resetSettings();
    this.ensureMember('p:' + host.id, host.name, 'streamer', host.slug);
  }

  get game(): Game { return this.hub.games.get(this.gameId)!; }
  resetSettings() { this.settings = Object.fromEntries(this.game.meta.settings.map((s) => [s.key, s.default])); }

  // ---------- Identités & permissions ----------
  ensureMember(id: string, name: string, kind: Member['kind'], community: string): Member {
    let m = this.members.get(id);
    if (!m) { m = { id, name, kind, community, conns: 0, lastSeen: Date.now(), mutedText: false, mutedVoice: false, wantsToPlay: false, priority: false, points: 100, voiceOn: false, badges: [], creator: false, level: 1 }; this.members.set(id, m); }
    else { m.name = name || m.name; if (kind === 'streamer') m.kind = 'streamer'; m.community = community || m.community; }
    return m;
  }
  isHost(c: Conn) { return !!c.profile && c.profile.id === this.host.id; }
  permsOf(c: Conn): Set<Perm> {
    if (this.isHost(c)) return new Set(ALL_PERMS);
    if (c.profile && this.cohosts.has(c.profile.id)) return this.cohosts.get(c.profile.id)!.perms;
    if (c.modId && this.mods.has(c.modId)) return this.mods.get(c.modId)!.perms;
    return new Set();
  }
  can(c: Conn, p: Perm) { return this.permsOf(c).has(p); }
  streamerProfiles(): Profile[] { return [this.host, ...[...this.cohosts.values()].map((x) => x.profile)]; }
  communities() { return this.streamerProfiles().map((p) => p.slug); }

  // ---------- Connexions ----------
  attach(c: Conn, role: ConnRole, opts: { name?: string; community?: string; modKey?: string } = {}): string | null {
    let wasAway = false;
    if (role === 'manage' || role === 'streamer') {
      const isCo = !!c.profile && this.cohosts.has(c.profile.id);
      if (role === 'streamer' && !(this.isHost(c) || isCo)) return 'Accès réservé aux streamers de la salle.';
      if (role === 'manage') {
        if (opts.modKey) {
          const mod = [...this.mods.values()].find((m) => m.key === opts.modKey);
          if (!mod) return 'Lien modérateur invalide ou retiré.';
          c.modId = mod.id;
        } else if (!(this.isHost(c) || isCo)) return 'Accès réservé au streamer, aux co-streamers et aux modérateurs.';
      }
      if (c.profile && (this.isHost(c) || isCo)) {
        const m = this.ensureMember('p:' + c.profile.id, c.profile.name, 'streamer', c.profile.slug);
        wasAway = m.conns === 0 && Date.now() - m.lastSeen > 3000; c.memberId = m.id; m.conns++; m.lastSeen = Date.now();
      }
    } else if (role === 'viewer') {
      if (!c.token) return 'Session invalide.';
      const id = c.profile && (this.isHost(c) || this.cohosts.has(c.profile.id)) ? 'p:' + c.profile.id : 'v:' + c.token;
      const name = filterText((opts.name || '').trim()).slice(0, 20);
      if (!name && !id.startsWith('p:')) return 'Choisis un pseudo.';
      if (this.bans.has(id) || this.bans.has(name.toLowerCase())) return 'Tu as été banni de cette salle.';
      const k = this.kicked.get(id);
      if (k && k > Date.now()) return `Tu as été exclu de cette salle. Réessaie dans ${Math.ceil((k - Date.now()) / 60000)} min.`;
      const comm = this.communities().includes(opts.community || '') ? opts.community! : this.host.slug;
      const existing = this.members.get(id);
      const m = this.ensureMember(id, existing && !name ? existing.name : name, id.startsWith('p:') ? 'streamer' : 'viewer', existing?.community || comm);
      wasAway = !!existing && m.conns === 0 && Date.now() - m.lastSeen > 3000; c.memberId = m.id; m.conns++; m.lastSeen = Date.now();
    }
    c.room = this; c.role = role; c.lastView = undefined; c.bgSent = undefined; c.away = false;
    this.conns.add(c);
    this.lastActivity = Date.now();
    if (wasAway && c.memberId && this.status === 'playing' && this.match && this.match.participants.some((p) => p.id === c.memberId)) this.toastTo(c.memberId, 'Reconnecté : tu reprends ta place.');
    this.markRoom();
    this.sendRoom(c); this.sendView(c);
    return null;
  }

  detach(c: Conn) {
    if (!this.conns.delete(c)) return;
    if (c.memberId) {
      const m = this.members.get(c.memberId);
      if (m) { m.conns = Math.max(0, m.conns - 1); m.lastSeen = Date.now(); }
    }
    this.markRoom();
  }

  // ---------- Diffusion ----------
  markRoom() { this.dirtyRoom = true; }
  viewerFor(c: Conn): Viewer {
    const m = this.match;
    if (c.role === 'public') return { kind: 'public', id: '' };
    if (!m) return c.role === 'manage' ? { kind: 'mod', id: c.memberId ?? '' } : { kind: 'crowd', id: c.memberId ?? '' };
    const isPart = !!c.memberId && m.participants.some((p) => p.id === c.memberId) && !m.left.has(c.memberId);
    // un streamer qui joue peut le faire depuis la page de gestion (son écran privé y est intégré)
    if (c.role === 'manage') return isPart && c.profile ? { kind: 'streamer', id: c.memberId! } : { kind: 'mod', id: c.memberId ?? '' };
    if (c.role === 'streamer') {
      if (isPart) return { kind: 'streamer', id: c.memberId! };
      // co-streamer spectateur : vue privée du principal seulement avec la permission
      if (this.can(c, 'private')) return { kind: 'streamer', id: 'p:' + this.host.id };
      return { kind: 'public', id: '' };
    }
    if (isPart) return { kind: 'player', id: c.memberId! };
    return { kind: 'crowd', id: c.memberId ?? '' };
  }

  computeView(v: Viewer): View | null {
    const m = this.match; if (!m) return null;
    try { return m.game.view(m.state, m.ctx, v); } catch (e) { console.error('view error', this.gameId, e); return { phase: 'erreur', widgets: [{ t: 'info', lines: ['Erreur d’affichage du jeu.'], tone: 'bad' }] }; }
  }

  sendView(c: Conn) {
    if (c.away) return;
    if (!this.match) { c.send({ t: 'view', view: null }); return; }
    let view: View | null;
    if (c.role === 'public') view = this.match.lastPublic ?? null;
    else {
      const v = this.viewerFor(c);
      const delayed = (this.match.game.meta.publicDelayMs ?? 0) > 0 && this.status === 'playing';
      view = v.kind === 'public' || v.kind === 'mod' || (v.kind === 'crowd' && delayed) ? this.match.lastPublic ?? this.computeView({ kind: 'public', id: '' }) : this.computeView(v);
    }
    view = this.decorate(view);
    // décors fixes (bgEnts) envoyés une seule fois par connexion
    let out: any = view;
    if (view?.widgets?.some((w: any) => w.bgKey)) {
      c.bgSent ??= new Set();
      out = { ...view, widgets: view.widgets.map((w: any) => { if (!w.bgKey) return w; if (c.bgSent!.has(w.bgKey)) { const { bgEnts, ...rest } = w; return rest; } c.bgSent!.add(w.bgKey); return w; }) };
    }
    const json = JSON.stringify({ t: 'view', view: out, me: c.memberId }, round);
    if (json === c.lastView) return; // rien n'a changé : on n'envoie rien
    c.lastView = json;
    if (c.sendRaw) c.sendRaw(json); else c.send(JSON.parse(json));
  }

  /** Applique l'apparence des joueurs (niveau, accessoires) et met le streamer en avant, dans les jeux qui s'y prêtent. */
  decorate(view: View | null): View | null {
    const d = this.match?.decor;
    if (!view || !d?.size) return view;
    const fix = (e: any) => {
      const x = e.id && d.get(e.id); if (!x) return e;
      const out = { ...e };
      if (x.prefix && out.label) out.label = `${x.prefix} ${out.label}`;
      // l'accessoire et le regard sont dessinés sur le personnage (plus d'émoji au-dessus du pseudo)
      if (x.acc && x.mode !== 'streamer') out.acc = x.acc;
      if (x.mode === 'full') { if (x.color) out.c = x.color; if (x.shape && x.shape !== 'circle') out.shape = x.shape; if (x.ring) out.ring = x.ring; if (x.pattern) out.pattern = x.pattern; if (x.eyes) out.eyes = x.eyes; }
      else if ((x.mode === 'accent' || x.mode === 'streamer') && x.ring && !out.ring) out.ring = x.ring;
      return out;
    };
    let changed = false;
    const widgets = view.widgets.map((w: any) => {
      if (w.t === 'arena' && w.ents?.some((e: any) => e.id && d.has(e.id))) { changed = true; return { ...w, ents: w.ents.map(fix) }; }
      if (w.t === 'track' && w.marks?.some((m: any) => m.id && d.has(m.id))) { changed = true; return { ...w, marks: w.marks.map(fix) }; }
      return w;
    });
    return changed ? { ...view, widgets } : view;
  }
  buildDecor(participants: Participant[]) {
    const decor: Match['decor'] = new Map();
    const mode = COSMETIC_GAMES[this.gameId];
    for (const p of participants) {
      const mem = this.members.get(p.id); if (!mem) continue;
      const icons = iconsOf(mem);
      if (p.isStreamer) { decor.set(p.id, { prefix: mem.creator ? `${icons}🔱` : icons || '👑', ring: mem.creator ? 'fx:rainbow' : '#fbbf24', mode: 'streamer' }); continue; }
      if (p.id.startsWith('b:')) continue;
      if (!mode) continue; // jeux à rôles cachés : aucune apparence ajoutée (elle trahirait les joueurs)
      const look = this.hub.lookOf?.(p.id);
      const supporterRing = isSupporter(mem) ? '#a78bfa' : undefined;
      decor.set(p.id, { prefix: icons, acc: look?.acc || undefined, pattern: look?.pattern || undefined, eyes: look?.eyes || undefined, color: look?.color, shape: look?.shape, ring: look?.ring || supporterRing || (mem.creator ? '#fbbf24' : undefined), mode });
    }
    // jeux à rôles cachés : on n'ajoute que la couronne du streamer s'il est visible de tous… sauf si le jeu cache des identités
    if (!mode && HIDDEN_IDENTITY.has(this.gameId)) decor.clear();
    return decor;
  }

  broadcastViews() {
    if (!this.match) return;
    const pub = this.computeView({ kind: 'public', id: '' });
    const delay = this.match.game.meta.publicDelayMs ?? 0;
    if (pub) {
      if (delay > 0 && this.status === 'playing') {
        this.match.publicBuffer.push({ at: Date.now(), view: pub });
        while (this.match.publicBuffer.length > 1 && Date.now() - this.match.publicBuffer[1].at >= delay) this.match.publicBuffer.shift();
        const head = this.match.publicBuffer[0];
        this.match.lastPublic = Date.now() - head.at >= delay ? head.view : { phase: 'différé', title: this.match.game.meta.name, banner: `Écran public en différé de ${Math.round(delay / 1000)} s (anti-triche)`, widgets: [] };
      } else this.match.lastPublic = pub;
      // clip : 15 dernières secondes de l'écran public (jeux avec arène), à ~7 images/s
      if (this.status === 'playing' && this.match.game.meta.realtime && pub.widgets.some((w) => w.t === 'arena')) {
        const cl = this.match.clip; const now = Date.now();
        if (!cl.length || now - cl[cl.length - 1].at >= 140) { cl.push({ at: now, view: this.decorate(this.match.lastPublic ?? pub)! }); while (cl.length && now - cl[0].at > 15_000) cl.shift(); }
      }
    }
    for (const c of this.conns) this.sendView(c);
  }

  roomFor(c: Conn) {
    const perms = [...this.permsOf(c)];
    const manage = c.role === 'manage' || (c.role === 'streamer' && perms.length > 0);
    const me = c.memberId ? this.members.get(c.memberId) : undefined;
    const meta = this.game.meta;
    const part = this.match?.participants.find((p) => p.id === c.memberId);
    const members = [...this.members.values()].filter((m) => m.kind !== 'chat');
    const visibleChat = this.chat.filter((x) => x.scope !== 'team' || !this.match || !c.memberId || this.sameTeam(x.from, c.memberId)).slice(-60);
    return {
      code: this.code, gameId: this.gameId, status: this.status, paused: this.paused, pausedReason: this.pausedReason,
      settings: this.settings, roomSettings: this.roomSettings,
      host: { name: this.host.name, slug: this.host.slug, twitch: this.host.twitch },
      cohosts: [...this.cohosts.values()].map((x) => ({ name: x.profile.name, slug: x.profile.slug, id: x.profile.id, playing: x.playing, perms: manage ? [...x.perms] : undefined })),
      communities: this.communities(),
      counts: { members: members.filter((m) => m.conns > 0).length, players: members.filter((m) => m.wantsToPlay && m.conns > 0).length, max: meta.maxPlayers },
      me: { memberId: c.memberId, name: me?.name, icons: me ? iconsOf(me) : '', level: me?.level ?? 1, role: c.role, perms, isHost: this.isHost(c), isCohost: !!c.profile && this.cohosts.has(c.profile.id), playing: !!part, wantsToPlay: !!me?.wantsToPlay, community: me?.community, points: me?.points ?? 0, mutedText: !!me?.mutedText, modName: c.modId ? this.mods.get(c.modId)?.name : undefined },
      members: manage ? members.map((m) => ({ id: m.id, name: m.name, kind: m.kind, community: m.community, online: m.conns > 0, wantsToPlay: m.wantsToPlay, priority: m.priority, mutedText: m.mutedText, mutedVoice: m.mutedVoice, playing: !!this.match?.participants.some((p) => p.id === m.id) && !this.match?.left.has(m.id), icons: iconsOf(m), level: m.level, supporter: isSupporter(m) })) : undefined,
      lobby: members.filter((m) => m.conns > 0 && (m.wantsToPlay || m.kind === 'streamer')).sort((a, b) => (b.kind === 'streamer' ? 1 : 0) - (a.kind === 'streamer' ? 1 : 0) || +b.creator - +a.creator || +isSupporter(b) - +isSupporter(a) || b.level - a.level).slice(0, 40).map((m) => ({ name: m.name, icons: iconsOf(m), level: m.level, title: m.creator ? 'Créateur de Brouhaha' : m.look ? titleLabel(m.look.title) : '', acc: m.creator ? '🔱' : m.look?.acc ?? '', color: m.creator ? 'fx:holo' : m.look?.color, streamer: m.kind === 'streamer', creator: m.creator, supporter: isSupporter(m) })),
      series: this.series ? { games: this.series.games, idx: this.series.idx, done: this.series.done, autoIn: this.series.autoAt ? Math.max(0, Math.ceil((this.series.autoAt - Date.now()) / 1000)) : 0, standings: [...this.series.scores.entries()].sort((a, b) => b[1].points - a[1].points).slice(0, 20).map(([, v]) => v) } : null,
      nextIn: this.nextAt > Date.now() ? Math.ceil((this.nextAt - Date.now()) / 1000) : 0,
      banner: this.banner && this.banner.until > Date.now() ? this.banner : null,
      lastXp: this.status !== 'playing' ? this.lastXp : undefined,
      clipAvailable: !!this.match?.clip.length,
      ads: c.role === 'viewer' ? this.hub.adsMode?.(this) ?? 'none' : 'none', // jamais sur OBS, l'écran privé ni la gestion
      participants: this.match?.participants.map((p) => ({ id: p.id, name: p.name, community: p.community, isStreamer: p.isStreamer, left: this.match!.left.has(p.id) })),
      invites: this.isHost(c) || this.can(c, 'moderate') ? [...this.invites.values()].filter((i) => this.isHost(c) || i.kind === 'mod') : undefined,
      mods: manage ? [...this.mods.values()].map((m) => ({ id: m.id, name: m.name, perms: [...m.perms] })) : undefined,
      bans: manage ? [...this.bans] : undefined,
      chat: visibleChat,
      crowd: { vote: this.crowd.vote ? { options: this.crowd.vote.options.map((o, i) => ({ ...o, count: [...this.crowd.vote!.votes.values()].filter((x) => x === i).length })), endsIn: Math.max(0, Math.ceil((this.crowd.vote.endsAt - Date.now()) / 1000)), mine: c.memberId ? this.crowd.vote.votes.get(c.memberId) : undefined } : null, betsOpen: this.crowd.betsOpen, myBet: c.memberId ? this.crowd.bets.get(c.memberId) : undefined, betTotals: this.betTotals(), lastPayout: this.crowd.lastPayout },
      result: this.match?.result ? { quip: (this.match.result as any).quip, label: this.match.result.label, winners: this.match.result.winners.map((id) => this.match!.participants.find((p) => p.id === id)?.name ?? id), scores: Object.entries(this.match.result.scores).sort((a, b) => b[1] - a[1]).slice(0, 20).map(([id, s]) => ({ name: this.match!.participants.find((p) => p.id === id)?.name ?? id, community: this.match!.participants.find((p) => p.id === id)?.community, score: s })) } : null,
      history: this.history.slice(-10),
      voice: { enabled: this.hub.config.voiceEnabled && this.roomSettings.voice, mode: voiceModeOf(this.gameId, !!this.game.voice) },
      capacity: manage ? this.hub.capacityStats() : undefined,
    };
  }
  sendRoom(c: Conn) { c.send({ t: 'room', room: this.roomFor(c) }); }
  flushRoom() { if (!this.dirtyRoom) return; this.dirtyRoom = false; for (const c of this.conns) this.sendRoom(c); this.hub.onRoomChanged(this); }

  sameTeam(a: string, b: string) {
    const m = this.match; if (!m?.game.voice) return true;
    try { return m.game.voice(m.state, m.ctx, a).channel === m.game.voice(m.state, m.ctx, b).channel; } catch { return true; }
  }

  toastTo(to: string | null, msg: string) {
    for (const c of this.conns) if (to === null || c.memberId === to) c.send({ t: 'toast', msg });
  }
  system(text: string) { this.pushChat({ id: ++this.chatSeq, from: 'system', name: 'Salle', community: '', text, at: Date.now(), scope: 'system' }); }
  pushChat(m: ChatMsg) { const mem = this.members.get(m.from); if (mem && !m.icons) m.icons = iconsOf(mem) || undefined; this.chat.push(m); if (this.chat.length > 150) this.chat.shift(); this.markRoom(); }

  // ---------- Boucle ----------
  start() {
    if (this.timer) clearInterval(this.timer);
    this.lastTick = Date.now();
    this.timer = setInterval(() => this.loop(), 50);
  }
  stopLoop() { if (this.timer) clearInterval(this.timer); this.timer = undefined; }
  private acc = 0;
  private lastBroadcast = 0;
  loop() {
    const now = Date.now();
    const dt = now - this.lastTick; this.lastTick = now;
    const m = this.match;
    if (m && this.status === 'playing') {
      this.checkPresence();
      if (!this.paused) {
        const step = m.game.meta.tickMs;
        this.acc += dt;
        let guard = 0;
        while (this.acc >= step && guard++ < 5) {
          this.acc -= step; m.elapsed += step; m.ctx.now = m.elapsed;
          try { m.game.tick?.(m.state, m.ctx, step / 1000); } catch (e) { console.error('tick error', this.gameId, e); }
          if (this.status !== 'playing') break;
        }
        if (guard >= 5) this.acc = 0;
        if (this.bots.size && this.status === 'playing') this.botsThink();
        this.crowdLoop();
      }
      this.flushToasts();
      const eco = !!this.hub.bandwidth?.eco();
      const every = m.game.meta.realtime ? Math.max(eco ? 133 : 66, m.game.meta.tickMs) : 250; // 15 images/s au maximum (7,5 en mode économie)
      if (now - this.lastBroadcast >= every) { this.lastBroadcast = now; this.broadcastViews(); }
    }
    if (this.series?.autoAt && now >= this.series.autoAt && this.status === 'ended') { this.series.autoAt = undefined; const err = this.seriesNext(); if (err) { this.system(`Soirée : ${err}`); } }
    if (this.reactBuf.length && now - this.lastReact >= 250) { this.lastReact = now; const items = this.reactBuf.splice(0, 12); this.reactBuf.length = 0; for (const c of this.conns) c.send({ t: 'react', items }); }
    if (this.banner && this.banner.until <= now) { this.banner = undefined; this.markRoom(); }
    if (this.nextAt && this.nextAt <= now) { this.nextAt = 0; this.markRoom(); }
    if (this.series?.autoAt || this.nextAt) { if (now - this.lastTickRoom >= 1000) { this.lastTickRoom = now; this.markRoom(); } }
    this.flushRoom();
  }
  private lastReact = 0;
  botsThink() {
    const m = this.match!;
    for (const b of this.bots.values()) {
      if (m.left.has(b.id)) continue;
      let acts: any[] = [];
      try { const v = m.game.view(m.state, m.ctx, { kind: 'player', id: b.id }); acts = think(b, m.game, m.state, m.ctx, v); } catch (e) { console.error('bot', this.gameId, e); }
      for (const a of acts) { try { m.game.action(m.state, m.ctx, b.id, a); } catch (e) { console.error('bot action', this.gameId, e); } if (this.status !== 'playing') return; }
    }
  }
  private lastTickRoom = 0;

  checkPresence() {
    const m = this.match!; const grace = this.hub.config.graceMs;
    for (const p of m.participants) {
      if (m.left.has(p.id)) continue;
      const mem = this.members.get(p.id);
      if (!mem || mem.conns > 0) continue;
      if (p.id === 'p:' + this.host.id) continue; // l'hôte : pause plutôt qu'abandon
      if (Date.now() - mem.lastSeen > grace) {
        m.left.add(p.id);
        try { m.game.leave?.(m.state, m.ctx, p.id); } catch (e) { console.error(e); }
        this.system(`${p.name} n’est pas revenu à temps : retiré de la partie.`);
      }
    }
    const host = this.members.get('p:' + this.host.id)!;
    const hostPlays = m.participants.some((p) => p.id === host.id);
    if (hostPlays && host.conns === 0) {
      if (!this.paused) { this.paused = true; this.pausedReason = 'Le streamer principal s’est déconnecté : partie en pause.'; this.hostAwaySince = Date.now(); this.markRoom(); }
      else if (this.hostAwaySince && Date.now() - this.hostAwaySince > 120_000) { this.abort('Partie annulée : le streamer principal n’est pas revenu.'); }
    } else if (this.paused && this.hostAwaySince && host.conns > 0) { this.paused = false; this.pausedReason = ''; this.hostAwaySince = 0; this.markRoom(); }
  }

  flushToasts() {
    const m = this.match; if (!m || !m.toasts.length) return;
    for (const t of m.toasts.splice(0)) this.toastTo(t.to, t.msg);
  }

  // ---------- Partie ----------
  startMatch(): string | null {
    if (this.status === 'playing') return 'Une partie est déjà en cours.';
    const meta = this.game.meta;
    const streamerParts: Participant[] = [];
    const hostMem = this.members.get('p:' + this.host.id)!;
    streamerParts.push({ id: hostMem.id, name: this.host.name, isStreamer: true, community: this.host.slug });
    for (const co of this.cohosts.values()) if (co.playing) streamerParts.push({ id: 'p:' + co.profile.id, name: co.profile.name, isStreamer: true, community: co.profile.slug });
    let pool = [...this.members.values()].filter((m) => m.kind === 'viewer' && m.wantsToPlay && m.conns > 0);
    if (meta.realtime && this.hub.bandwidth?.blockRealtime()) return 'Budget de bande passante du mois presque épuisé : les jeux temps réel sont suspendus jusqu’au mois prochain (les jeux par phases restent disponibles).';
    const isPrio = (m: Member) => m.priority || (this.roomSettings.supporterPriority && (isSupporter(m) || m.creator));
    const prio = pool.filter(isPrio);
    let rest = pool.filter((m) => !isPrio(m));
    if (this.roomSettings.selectMode === 'random') rest = shuffle(Math.random, rest);
    pool = [...prio, ...rest];
    const room = Math.max(0, meta.maxPlayers - streamerParts.length);
    const viewers = pool.slice(0, room).map((m) => ({ id: m.id, name: m.name, isStreamer: false, community: m.community }));
    const participants = [...streamerParts, ...viewers];
    // bots : complètent les places libres (jamais à la place d'un humain)
    const nBots = Math.max(0, Math.min(this.roomSettings.bots, meta.maxPlayers - participants.length, BOT_NAMES.length));
    const botParts = Array.from({ length: nBots }, (_, i) => ({ id: `b:${i + 1}`, name: `${BOT_NAMES[i]} 🤖`, isStreamer: false, community: this.host.slug }));
    participants.push(...botParts);
    if (participants.length < meta.minPlayers) return `Il faut au moins ${meta.minPlayers} participants (actuellement ${participants.length}). Les viewers doivent cliquer « Je veux jouer ».`;
    const rng = seededRng(Math.floor(Math.random() * 2 ** 31));
    const match: Match = { game: this.game, state: null, participants, left: new Set(), elapsed: 0, toasts: [], log: [], startedAt: Date.now(), publicBuffer: [], ctx: null as any, decor: new Map(), clip: [] };
    const ctx: Ctx = {
      now: 0, rng, settings: { ...this.settings, cohostSide: this.settings.cohostSide ?? 'with' }, participants,
      log: (msg) => { match.log.push(msg); if (match.log.length > 50) match.log.shift(); },
      toast: (to, msg) => match.toasts.push({ to, msg }),
      end: (r) => this.finish(r),
      crowdSize: () => [...this.members.values()].filter((x) => x.conns > 0 && !participants.some((p) => p.id === x.id)).length,
      content: this.hub.contentFor?.(this),
    };
    match.ctx = ctx;
    this.match = match;
    this.status = 'playing'; this.paused = false; this.pausedReason = '';
    try { match.state = this.game.setup(ctx); } catch (e: any) { this.match = undefined; this.status = 'lobby'; console.error(e); return 'Erreur au lancement : ' + e.message; }
    this.crowd.bets.clear(); this.crowd.betsOpen = this.roomSettings.bets; this.crowd.vote = undefined; this.crowd.lastPayout = undefined;
    this.crowd.nextVoteAt = Date.now() + this.roomSettings.crowdVoteEvery * 1000;
    setTimeout(() => { if (this.match === match) { this.crowd.betsOpen = false; this.markRoom(); } }, 30_000);
    this.acc = 0;
    this.bots = new Map(botParts.map((b) => [b.id, newBrain(b.id, this.roomSettings.botLevel, seededRng(Math.floor(Math.random() * 2 ** 31)))]));
    match.decor = this.buildDecor(participants);
    this.nextAt = 0; this.lastXp = undefined; this.crowdActive.clear();
    if (this.series) this.series.autoAt = undefined;
    this.system(`Partie de ${meta.name} lancée avec ${participants.length} participants${botParts.length ? ` (dont ${botParts.length} bot${botParts.length > 1 ? 's' : ''}, niveau ${this.roomSettings.botLevel})` : ''}.`);
    this.hub.announce?.(this, 'start', startLine(meta.icon, meta.name, participants.length, meta.chatCommands ?? [], this.series ? `soirée : jeu ${this.series.idx + 1}/${this.series.games.length}` : undefined));
    this.markRoom(); this.flushRoom(); this.broadcastViews(); // l'état de la salle part avant la première vue
    return null;
  }

  finish(r: Result) {
    const m = this.match; if (!m || m.result) return;
    m.result = r; this.status = 'ended'; this.paused = false;
    this.crowd.vote = undefined;
    // paris : la foule a parié sur « un streamer gagne » ou « un viewer gagne »
    const streamerWon = r.winners.some((id) => m.participants.find((p) => p.id === id)?.isStreamer);
    const viewerWon = r.winners.some((id) => !m.participants.find((p) => p.id === id)?.isStreamer);
    let winners = 0;
    for (const [id, b] of this.crowd.bets) {
      const mem = this.members.get(id); if (!mem) continue;
      if ((b.side === 'streamer' && streamerWon) || (b.side === 'viewers' && viewerWon)) { mem.points += b.amount * 2; winners++; }
    }
    if (this.crowd.bets.size) this.crowd.lastPayout = `${winners} parieur(s) sur ${this.crowd.bets.size} ont doublé leur mise.`;
    this.crowd.bets.clear(); this.crowd.betsOpen = false;
    this.history.push({ game: this.gameId, label: r.label, at: Date.now() });
    this.system(`Fin de partie : ${r.label}`);
    let rec: any;
    try { rec = this.hub.recordMatch(this, r); } catch (e) { console.error('record error', e); }
    // XP, niveaux et succès : un message à chaque joueur, et un récapitulatif dans la salle
    this.lastXp = [];
    if (rec?.xp) for (const [id, x] of Object.entries(rec.xp) as [string, any][]) {
      const mem = this.members.get(id); const p = m.participants.find((q) => q.id === id); if (!p) continue;
      const lv = this.hub.levelUp?.(id, x.before, x.after);
      if (mem && lv) mem.level = lv.to;
      this.toastTo(id, `+${x.gained} XP${lv ? ` · niveau ${lv.to} atteint ! De nouveaux éléments sont débloqués pour ton personnage.` : ''}`);
      for (const a of rec.fresh?.[id] ?? []) this.toastTo(id, `🏅 Succès débloqué : ${this.hub.achievementLabel?.(a) ?? a}`);
      this.lastXp.push({ name: p.name, gained: x.gained, level: lv ? `niveau ${lv.to}` : undefined, icons: mem ? iconsOf(mem) : '' });
    }
    this.lastXp.sort((a, b) => b.gained - a.gained);
    const crowd = [...this.crowdActive].filter((id) => !m.participants.some((p) => p.id === id));
    if (crowd.length) { this.hub.crowdXp?.(this, crowd); for (const id of crowd) this.toastTo(id, '+5 XP de participation (foule)'); }
    const winnerNames = r.winners.map((id) => { const mem = this.members.get(id); const p = m.participants.find((q) => q.id === id); return `${mem ? iconsOf(mem) : ''}${p?.name ?? id}`; });
    const plain = r.winners.map((id) => m.participants.find((q) => q.id === id)?.name ?? id);
    (r as any).quip = winQuip(this.gameId, plain, this.host.name);
    this.system((r as any).quip);
    this.hub.announce?.(this, 'winners', `${m.game.meta.icon} ${m.game.meta.name} — ${winQuip(this.gameId, winnerNames, this.host.name)} (${r.label})`.slice(0, 480));
    if (this.series && !this.series.done) this.seriesScore(r);
    for (const b of this.bots.values()) { const t = endChat(b.level, r.winners.includes(b.id), b.rng); const p = m.participants.find((q) => q.id === b.id); if (t && p) this.pushChat({ id: ++this.chatSeq, from: b.id, name: p.name, community: p.community, text: t, at: Date.now(), scope: 'all' }); }
    this.markRoom(); this.flushRoom(); this.broadcastViews();
  }

  // ---------- Mode soirée : plusieurs jeux à la suite, score cumulé, podium ----------
  startSeries(games: string[]): string | null {
    if (this.status === 'playing') return 'Arrête d’abord la partie en cours.';
    const list = games.filter((g) => this.hub.games.has(g)).slice(0, 10);
    if (list.length < 2) return 'Choisis au moins 2 jeux pour une soirée.';
    this.series = { games: list, idx: 0, scores: new Map(), done: false };
    this.gameId = list[0]; this.match = undefined; this.status = 'lobby'; this.resetSettings();
    this.system(`🎉 Soirée Brouhaha : ${list.length} jeux au programme. Le classement se cumule d’un jeu à l’autre.`);
    this.markRoom(); for (const x of this.conns) this.sendView(x);
    return null;
  }
  seriesScore(r: Result) {
    const s = this.series!; const m = this.match!;
    // barème : 10 points au vainqueur, puis selon le classement de la partie, 2 points de participation
    const ranked = Object.entries(r.scores).sort((a, b) => b[1] - a[1]).map(([id]) => id);
    const order = [...new Set([...r.winners, ...ranked, ...m.participants.map((p) => p.id)])];
    order.forEach((id, i) => {
      const p = m.participants.find((q) => q.id === id); if (!p) return;
      const mem = this.members.get(id);
      const pts = r.winners.includes(id) ? 10 : Math.max(2, 7 - i);
      const cur = s.scores.get(id) ?? { name: p.name, community: p.community, points: 0, wins: 0, icons: mem ? iconsOf(mem) : '' };
      cur.points += pts; if (r.winners.includes(id)) cur.wins++;
      s.scores.set(id, cur);
    });
    if (s.idx >= s.games.length - 1) {
      s.done = true;
      const podium = [...s.scores.entries()].sort((a, b) => b[1].points - a[1].points).slice(0, 3);
      this.system(`🎉 Fin de la soirée ! Podium : ${podium.map(([, v], i) => `${['🥇', '🥈', '🥉'][i]} ${v.name} (${v.points} pts)`).join(' · ')}`);
      this.banner = { text: `🎉 Podium de la soirée : ${podium.map(([, v], i) => `${['🥇', '🥈', '🥉'][i]} ${v.name}`).join('  ')}`, until: Date.now() + 30_000, kind: 'series' };
      this.hub.seriesPodium?.(this, podium.map(([id]) => id));
      this.hub.announce?.(this, 'series', `🎉 Fin de la soirée Brouhaha ! ${podium.map(([, v], i) => `${['🥇', '🥈', '🥉'][i]} ${v.name} (${v.points} pts)`).join(' ')}`);
    } else if (this.roomSettings.autoNext) s.autoAt = Date.now() + 20_000;
  }
  seriesNext(): string | null {
    const s = this.series; if (!s || s.done) return 'Aucune soirée en cours.';
    if (this.status === 'playing') return 'La partie n’est pas terminée.';
    s.autoAt = undefined;
    if (this.status === 'ended' || this.match) { s.idx++; }
    if (s.idx >= s.games.length) { s.done = true; return 'La soirée est terminée.'; }
    this.gameId = s.games[s.idx]; this.match = undefined; this.status = 'lobby'; this.resetSettings();
    this.markRoom(); for (const x of this.conns) this.sendView(x);
    return this.startMatch();
  }

  // ---------- Soutiens Twitch (abonnements, bits, raids) ----------
  onSupport(e: { kind: string; user: string; display: string; count: number; months?: number }, xp: number) {
    const what = e.kind === 'bits' ? `${e.count} bits` : e.kind === 'subgift' ? `${e.count} abonnement${e.count > 1 ? 's' : ''} offert${e.count > 1 ? 's' : ''}` : e.kind === 'resub' ? `se réabonne (${e.months} mois)` : e.kind === 'raid' ? `raid avec ${e.count} viewers` : 's’abonne';
    const text = e.kind === 'raid' ? `🚀 Raid de ${e.display} avec ${e.count} viewers ! Bienvenue, rejoignez la partie avec le code ${this.code}` : `💜 Merci ${e.display} : ${what}${xp ? ` (+${xp} XP)` : ''} !`;
    this.banner = { text, until: Date.now() + 12_000, kind: e.kind };
    this.system(text); this.toastTo(null, text);
    for (let i = 0; i < Math.min(15, 3 + Math.floor((e.kind === 'bits' ? e.count / 100 : e.count))); i++) this.reactBuf.push({ e: e.kind === 'raid' ? '🚀' : '💜' });
    // pendant une partie : le soutien déclenche un événement du jeu, offert par la personne
    const m = this.match;
    if (e.kind !== 'raid' && this.roomSettings.supportEvents && m && this.status === 'playing' && !this.paused) {
      const evs = m.game.meta.events.filter((x) => x.crowd);
      if (evs.length && (e.kind !== 'bits' || e.count >= 100)) this.triggerEvent(evs[Math.floor(Math.random() * evs.length)].id, `offert par ${e.display}`);
    }
    this.markRoom();
  }
  react(memberId: string | undefined, emoji: string, img?: string) {
    if (!this.roomSettings.reactions) return;
    if (memberId) { const mem = this.members.get(memberId); if (!mem || mem.mutedText) return; if (mem.reactAt && Date.now() - mem.reactAt < 700) return; mem.reactAt = Date.now(); }
    if (this.reactBuf.length < 40) this.reactBuf.push(img ? { e: emoji, img } : { e: emoji });
  }

  abort(reason: string) {
    if (!this.match || this.status !== 'playing') return;
    this.match.result = { winners: [], label: reason, scores: {} };
    this.status = 'ended'; this.paused = false; this.hostAwaySince = 0; this.pausedReason = '';
    for (const [id, b] of this.crowd.bets) { const mem = this.members.get(id); if (mem) mem.points += b.amount; }
    this.crowd.bets.clear(); this.crowd.betsOpen = false; this.crowd.vote = undefined;
    this.system(reason); this.markRoom(); this.broadcastViews();
  }

  backToLobby() {
    if (this.status === 'playing') return 'Arrête d’abord la partie en cours.';
    this.match = undefined; this.status = 'lobby'; this.markRoom(); for (const c of this.conns) this.sendView(c); return null;
  }

  // ---------- Foule ----------
  crowdLoop() {
    const m = this.match; if (!m) return;
    const crowdEvents = m.game.meta.events.filter((e) => e.crowd);
    const v = this.crowd.vote;
    if (v && Date.now() >= v.endsAt) {
      const counts = v.options.map((_, i) => [...v.votes.values()].filter((x) => x === i).length);
      const best = counts.indexOf(Math.max(...counts));
      this.crowd.vote = undefined;
      if (counts[best] > 0) this.triggerEvent(v.options[best].id, `vote de la foule (${counts[best]} voix)`);
      this.markRoom();
    } else if (!v && this.roomSettings.crowdVotes && crowdEvents.length && Date.now() >= this.crowd.nextVoteAt) {
      const opts = shuffle(Math.random, crowdEvents).slice(0, 3).map((e) => ({ id: e.id, label: e.label }));
      this.crowd.vote = { options: opts, votes: new Map(), endsAt: Date.now() + 20_000 };
      this.crowd.nextVoteAt = Date.now() + this.roomSettings.crowdVoteEvery * 1000;
      this.markRoom();
    }
  }
  betTotals() { let s = 0, v = 0; for (const b of this.crowd.bets.values()) b.side === 'streamer' ? (s += b.amount) : (v += b.amount); return { streamer: s, viewers: v }; }

  triggerEvent(id: string, by: string): string | null {
    const m = this.match; if (!m || this.status !== 'playing') return 'Aucune partie en cours.';
    const ev = m.game.meta.events.find((e) => e.id === id); if (!ev) return 'Événement inconnu.';
    try { m.game.event?.(m.state, m.ctx, id); } catch (e) { console.error(e); return 'Erreur pendant l’événement.'; }
    this.system(`Événement « ${ev.label} » (${by}).`);
    this.toastTo(null, `⚡ ${ev.label}`);
    return null;
  }

  crowdVote(memberId: string, option: number) {
    const v = this.crowd.vote; if (!v || option < 0 || option >= v.options.length) return 'Pas de vote en cours.';
    if (this.match?.participants.some((p) => p.id === memberId) && !this.match.left.has(memberId)) return 'Les joueurs actifs ne votent pas : c’est le rôle de la foule.';
    v.votes.set(memberId, option); this.markRoom(); return null;
  }
  crowdBet(memberId: string, side: 'streamer' | 'viewers', amount: number) {
    if (!this.crowd.betsOpen) return 'Les paris sont fermés.';
    const mem = this.members.get(memberId); if (!mem) return 'Inconnu.';
    if (this.match?.participants.some((p) => p.id === memberId)) return 'Les joueurs ne peuvent pas parier sur leur propre partie.';
    if (this.crowd.bets.has(memberId)) return 'Tu as déjà parié.';
    amount = Math.floor(amount);
    if (!(amount > 0) || amount > mem.points) return 'Mise invalide.';
    mem.points -= amount; this.crowd.bets.set(memberId, { side, amount }); this.markRoom(); return null;
  }

  // ---------- Chat de plateforme (Twitch / YouTube) ----------
  onPlatformChat(user: { id: string; name: string; community: string }, text: string) {
    if (!this.roomSettings.chatCommands) return;
    const t = text.trim(); if (!t) return;
    const mem = this.ensureMember(user.id, user.name, 'chat', user.community);
    if (this.bans.has(user.id) || this.bans.has(user.name.toLowerCase())) return;
    const [cmdRaw, ...args] = t.startsWith('!') ? t.slice(1).split(/\s+/) : ['', ...t.split(/\s+/)];
    const cmd = cmdRaw.toLowerCase();
    if (cmd === 'vote') { const n = parseInt(args[0]) - 1; if (!this.crowdVote(mem.id, n)) this.crowdActive.add(mem.id); return; }
    if (cmd === 'joue' && !(this.match && this.status === 'playing' && this.gameId === 'billes')) { this.hub.chatJoinHint?.(this, user.name); return; }
    if (cmd === 'parie' || cmd === 'bet') { const side = /^str/i.test(args[0] || '') ? 'streamer' : 'viewers'; if (!this.crowdBet(mem.id, side, parseInt(args[1]) || 10)) this.crowdActive.add(mem.id); return; }
    const m = this.match;
    if (m && this.status === 'playing' && m.game.chat) {
      try { m.game.chat(m.state, m.ctx, user, cmd, args); if (cmd) this.crowdActive.add(mem.id); } catch (e) { console.error(e); }
    }
  }

  // ---------- Messages clients ----------
  handle(c: Conn, msg: any): string | null | { ok: any } {
    this.lastActivity = Date.now();
    const meta = this.game.meta;
    const need = (p: Perm) => { if (!this.can(c, p)) throw new Error('Permission refusée.'); };
    try {
      switch (msg.t) {
        case 'room.start': need('start'); return this.startMatch();
        case 'room.stop': need('start'); this.abort('Partie arrêtée par l’organisation.'); return null;
        case 'room.pause': need('start'); if (this.status !== 'playing') return 'Aucune partie en cours.'; this.paused = !!msg.paused; this.pausedReason = this.paused ? 'Pause demandée par l’organisation.' : ''; this.hostAwaySince = 0; this.markRoom(); return null;
        case 'room.lobby': need('start'); return this.backToLobby();
        case 'room.game': {
          need('settings'); if (this.status === 'playing') return 'Impossible pendant une partie.';
          if (!this.hub.games.has(msg.gameId)) return 'Jeu inconnu.';
          this.gameId = msg.gameId; this.match = undefined; this.status = 'lobby'; this.resetSettings(); this.markRoom(); for (const x of this.conns) this.sendView(x); this.announceOpen(); return null;
        }
        case 'room.settings': {
          need('settings');
          for (const def of meta.settings) {
            if (!(def.key in (msg.settings || {}))) continue;
            let v = msg.settings[def.key];
            if (def.type === 'number') { v = Number(v); if (!Number.isFinite(v)) continue; v = Math.max(def.min ?? -1e9, Math.min(def.max ?? 1e9, v)); }
            else if (def.type === 'boolean') v = !!v;
            else if (!def.options?.some((o) => o.value === v)) continue;
            this.settings[def.key] = v;
          }
          if (msg.roomSettings) {
            const r = msg.roomSettings;
            if (r.selectMode === 'first' || r.selectMode === 'random') this.roomSettings.selectMode = r.selectMode;
            for (const k of ['crowdVotes', 'bets', 'chatCommands', 'voice', 'allowGuests', 'supporterPriority', 'supportEvents', 'reactions', 'autoNext'] as const) if (k in r) (this.roomSettings as any)[k] = !!r[k];
            if ('crowdVoteEvery' in r) this.roomSettings.crowdVoteEvery = Math.max(20, Math.min(600, Number(r.crowdVoteEvery) || 60));
            if ('slowChat' in r) this.roomSettings.slowChat = Math.max(0, Math.min(30, Number(r.slowChat) || 0));
            if ('bots' in r) this.roomSettings.bots = Math.max(0, Math.min(20, Math.floor(Number(r.bots) || 0)));
            if (BOT_LEVELS.includes(r.botLevel)) this.roomSettings.botLevel = r.botLevel;
          }
          this.markRoom(); return null;
        }
        case 'room.event': need('events'); return this.triggerEvent(String(msg.id), 'organisation');
        case 'room.invite': {
          const kind = msg.kind === 'mod' ? 'mod' : 'cohost';
          if (kind === 'cohost' && !this.isHost(c)) return 'Seul le streamer principal invite des co-streamers.';
          if (kind === 'mod' && !this.can(c, 'moderate')) return 'Permission refusée.';
          const allowed = kind === 'mod' ? (['moderate', 'players', 'events', 'voice'] as Perm[]) : ALL_PERMS;
          let perms = (Array.isArray(msg.perms) ? msg.perms : []).filter((p: Perm) => allowed.includes(p));
          if (!this.isHost(c)) perms = perms.filter((p: Perm) => this.can(c, p));
          const code = randomBytes(6).toString('base64url');
          const inv: Invite = { code, kind, perms, status: 'pending', target: String(msg.target || '').slice(0, 32), createdAt: Date.now() };
          this.invites.set(code, inv); this.markRoom(); return { ok: inv };
        }
        case 'room.revokeInvite': {
          const inv = this.invites.get(msg.code); if (!inv) return 'Invitation inconnue.';
          if (inv.kind === 'cohost' ? !this.isHost(c) : !this.can(c, 'moderate')) return 'Permission refusée.';
          inv.status = 'revoked'; this.markRoom(); return null;
        }
        case 'cohost.perms': {
          if (!this.isHost(c)) return 'Seul le streamer principal gère les permissions.';
          const co = this.cohosts.get(msg.profileId); if (!co) return 'Co-streamer inconnu.';
          co.perms = new Set((msg.perms || []).filter((p: Perm) => ALL_PERMS.includes(p))); this.markRoom(); return null;
        }
        case 'cohost.play': {
          const co = this.cohosts.get(msg.profileId); if (!co) return 'Co-streamer inconnu.';
          if (!this.isHost(c) && c.profile?.id !== co.profile.id) return 'Permission refusée.';
          if (this.status === 'playing') return 'Change ce réglage entre deux parties.';
          co.playing = !!msg.playing; this.markRoom(); return null;
        }
        case 'cohost.remove': {
          const co = this.cohosts.get(msg.profileId); if (!co) return 'Co-streamer inconnu.';
          if (!this.isHost(c) && c.profile?.id !== co.profile.id) return 'Seul le streamer principal peut retirer un co-streamer.';
          this.cohosts.delete(co.profile.id);
          for (const x of this.conns) if (x.profile?.id === co.profile.id && (x.role === 'manage' || x.role === 'streamer')) { x.send({ t: 'kicked', reason: 'Tu as été retiré de la collaboration.' }); }
          this.system(`${co.profile.name} a quitté la collaboration.`);
          this.hub.onRoomChanged(this); this.markRoom(); return null;
        }
        case 'mod.remove': {
          if (!this.isHost(c)) return 'Seul le streamer principal retire un modérateur.';
          const mod = this.mods.get(msg.modId); if (!mod) return 'Modérateur inconnu.';
          this.mods.delete(mod.id);
          for (const x of this.conns) if (x.modId === mod.id) x.send({ t: 'kicked', reason: 'Ton accès modérateur a été retiré.' });
          this.markRoom(); return null;
        }
        case 'member.kick': case 'member.ban': {
          need('moderate');
          const mem = this.members.get(msg.id); if (!mem) return 'Membre inconnu.';
          if (mem.kind === 'streamer') return 'Impossible d’exclure un streamer de la salle (retire-le de la collaboration).';
          if (msg.t === 'member.ban') { this.bans.add(mem.id); this.bans.add(mem.name.toLowerCase()); } else this.kicked.set(mem.id, Date.now() + 5 * 60_000);
          mem.wantsToPlay = false;
          for (const x of [...this.conns]) if (x.memberId === mem.id) { x.send({ t: 'kicked', reason: msg.t === 'member.ban' ? 'Tu as été banni de cette salle.' : 'Tu as été exclu de cette salle pour 5 minutes.' }); this.detach(x); }
          if (this.match?.participants.some((p) => p.id === mem.id) && !this.match.left.has(mem.id)) { this.match.left.add(mem.id); try { this.match.game.leave?.(this.match.state, this.match.ctx, mem.id); } catch {} }
          this.system(`${mem.name} a été ${msg.t === 'member.ban' ? 'banni' : 'exclu'}.`);
          this.markRoom(); return null;
        }
        case 'member.unban': need('moderate'); this.bans.delete(String(msg.id)); this.markRoom(); return null;
        case 'member.mute': {
          const mem = this.members.get(msg.id); if (!mem) return 'Membre inconnu.';
          if ('text' in msg) { need('moderate'); mem.mutedText = !!msg.text; }
          if ('voice' in msg) { if (!this.can(c, 'voice') && !this.can(c, 'moderate')) return 'Permission refusée.'; mem.mutedVoice = !!msg.voice; }
          this.markRoom(); return null;
        }
        case 'member.priority': { need('players'); const mem = this.members.get(msg.id); if (!mem) return 'Membre inconnu.'; mem.priority = !!msg.priority; if (msg.priority) mem.wantsToPlay = true; this.markRoom(); return null; }
        case 'member.bench': { need('players'); const mem = this.members.get(msg.id); if (!mem) return 'Membre inconnu.'; mem.wantsToPlay = false; mem.priority = false; this.markRoom(); return null; }
        case 'lobby.play': {
          const mem = c.memberId ? this.members.get(c.memberId) : undefined; if (!mem || mem.kind !== 'viewer') return 'Réservé aux viewers.';
          mem.wantsToPlay = !!msg.want; this.markRoom(); return null;
        }
        case 'game': {
          const m = this.match; if (!m || this.status !== 'playing' || this.paused) return null;
          if (!c.memberId || !m.participants.some((p) => p.id === c.memberId) || m.left.has(c.memberId)) return null;
          if (c.role === 'manage' && !c.profile) return null; // modérateurs : jamais d'action de jeu
          const a = msg.action as Action; if (!a || typeof a.type !== 'string') return null;
          try { m.game.action(m.state, m.ctx, c.memberId, a); } catch (e) { console.error('action error', this.gameId, e); }
          this.flushToasts();
          if (!m.game.meta.realtime) this.broadcastViews();
          return null;
        }
        case 'chat': {
          const mem = c.memberId ? this.members.get(c.memberId) : undefined;
          if (!mem) { if (c.modId) { const mod = this.mods.get(c.modId)!; this.pushChat({ id: ++this.chatSeq, from: 'm:' + mod.id, name: mod.name + ' (modo)', community: '', text: filterText(String(msg.text || '')).slice(0, 200), at: Date.now(), scope: 'all' }); } return null; }
          if (mem.mutedText) return 'Tu es en sourdine dans cette salle.';
          const quick = typeof msg.quick === 'number';
          let text = quick ? (meta.quickMessages[msg.quick] ?? '') : filterText(String(msg.text || '')).slice(0, 200);
          if (!text.trim()) return null;
          const m = this.match;
          const isPart = !!m && m.participants.some((p) => p.id === mem.id) && !m.left.has(mem.id);
          // Dans certains jeux, les messages rapides des joueurs sont « parlés » dans le jeu (proximité, micros...)
          if (isPart && m && this.status === 'playing') {
            try { m.game.action(m.state, m.ctx, mem.id, { type: 'say', text, quick }); } catch {}
            this.flushToasts();
            // jeux où la parole des joueurs passe par le jeu (proximité, micros, fréquences) : pas de diffusion globale
            if ((m.game as any).privateChat) return null;
          }
          const scope = msg.scope === 'team' && isPart ? 'team' : 'all';
          this.pushChat({ id: ++this.chatSeq, from: mem.id, name: mem.name, community: mem.community, text, at: Date.now(), scope, quick });
          return null;
        }
        case 'crowd.act': {
          // actions de la foule sur le site (équivalent des commandes de chat), ex. voter au jury, deviner un mot
          const m = this.match; const mem = c.memberId ? this.members.get(c.memberId) : undefined;
          if (!m || this.status !== 'playing' || this.paused || !mem || !m.game.chat) return null;
          if (m.participants.some((p) => p.id === mem.id) && !m.left.has(mem.id)) return null;
          const cmd = String(msg.cmd || '').toLowerCase().slice(0, 20); const args = (Array.isArray(msg.args) ? msg.args : []).map((x: any) => filterText(String(x)).slice(0, 60)).slice(0, 4);
          try { m.game.chat(m.state, m.ctx, { id: mem.id, name: mem.name, community: mem.community }, cmd, args); this.crowdActive.add(mem.id); } catch (e) { console.error(e); }
          this.flushToasts(); return null;
        }
        case 'react': { const e = String(msg.e || ''); if (REACTIONS.includes(e)) this.react(c.memberId, e); return null; }
        case 'series.start': need('start'); return this.startSeries(Array.isArray(msg.games) ? msg.games.map(String) : []);
        case 'series.next': need('start'); return this.seriesNext();
        case 'series.stop': need('start'); this.series = undefined; this.system('Soirée arrêtée.'); this.markRoom(); return null;
        case 'room.countdown': { need('start'); const min = Math.max(0, Math.min(60, Number(msg.minutes) || 0)); this.nextAt = min ? Date.now() + min * 60_000 : 0; this.markRoom(); return null; }
        case 'room.clip': {
          if (!this.permsOf(c).size) return 'Permission refusée.';
          const cl = this.match?.clip ?? []; if (!cl.length) return 'Aucun clip : le clip enregistre les 15 dernières secondes des jeux avec arène.';
          return { ok: { frames: cl.map((f) => ({ t: f.at - cl[0].at, view: f.view })), game: this.gameId } };
        }
        case 'crowd.vote': { if (!c.memberId) return 'Inconnu.'; const e = this.crowdVote(c.memberId, Number(msg.option)); if (!e) this.crowdActive.add(c.memberId); return e; }
        case 'crowd.bet': { if (!c.memberId) return 'Inconnu.'; const e = this.crowdBet(c.memberId, msg.side === 'streamer' ? 'streamer' : 'viewers', Number(msg.amount)); if (!e) this.crowdActive.add(c.memberId); return e; }
        default: return 'Message inconnu.';
      }
    } catch (e: any) { return e.message || 'Erreur.'; }
  }

  acceptInvite(code: string, profile: Profile | undefined, name: string): { ok?: any; error?: string } {
    const inv = this.invites.get(code);
    if (!inv || inv.status === 'revoked') return { error: 'Invitation invalide ou retirée.' };
    if (inv.status !== 'pending') return { error: 'Invitation déjà utilisée.' };
    if (inv.kind === 'cohost') {
      if (!profile) return { error: 'Crée ou ouvre ton profil streamer pour accepter.' };
      if (profile.id === this.host.id) return { error: 'Tu es déjà le streamer principal de cette salle.' };
      if (this.cohosts.size >= 7) return { error: 'Maximum 7 co-streamers par salle.' };
      this.cohosts.set(profile.id, { profile, perms: new Set(inv.perms), playing: true, joinedAt: Date.now() });
      inv.status = 'accepted'; inv.acceptedBy = profile.name;
      this.ensureMember('p:' + profile.id, profile.name, 'streamer', profile.slug);
      this.system(`${profile.name} rejoint la collaboration.`);
      this.markRoom(); this.hub.onRoomChanged(this);
      return { ok: { kind: 'cohost', code: this.code } };
    }
    const modName = filterText(name || '').slice(0, 20) || 'Modérateur';
    const mod: Mod = { id: randomBytes(5).toString('hex'), name: modName, perms: new Set(inv.perms), key: randomBytes(18).toString('base64url') };
    this.mods.set(mod.id, mod); inv.status = 'accepted'; inv.acceptedBy = modName;
    this.system(`${modName} rejoint l’équipe de modération.`); this.markRoom();
    return { ok: { kind: 'mod', code: this.code, modKey: mod.key } };
  }
  refuseInvite(code: string) { const inv = this.invites.get(code); if (!inv || inv.status !== 'pending') return 'Invitation invalide.'; inv.status = 'refused'; this.markRoom(); return null; }

  // ---------- Vocal (signalisation WebRTC pair-à-pair) ----------
  /** Canal d'un membre (et voisins éventuels) selon l'état de la salle et les règles vocales du jeu. */
  /** Cache le temps d'un passage de la boucle vocale (évite de recalculer les canaux n² fois). */
  voiceMemo: { spec: Map<string, VoiceSpec>; raw: Map<string, { channel: string; peers: { id: string; gain: number }[] }> } | null = null;
  voiceSpec(mid: string): VoiceSpec {
    const hit = this.voiceMemo?.spec.get(mid); if (hit) return hit;
    const v = this.voiceSpecRaw(mid); this.voiceMemo?.spec.set(mid, v); return v;
  }
  private voiceSpecRaw(mid: string): VoiceSpec {
    const m = this.match;
    if (!m || this.status !== 'playing') return { channel: 'general' };
    if (!m.participants.some((p) => p.id === mid) || m.left.has(mid)) return { channel: 'spectateurs' };
    try { return m.game.voice ? m.game.voice(m.state, m.ctx, mid) : policyVoice(this.gameId, m.state, m.participants, mid); } catch { return { channel: 'jeu' }; }
  }
  private voiceReady(o: Member | undefined, except: string) { return !!o && o.id !== except && o.voiceOn && !o.mutedVoice && o.conns > 0; }
  /** Voisins proposés avant vérification de réciprocité (au plus MAX_PEERS, les plus proches d'abord). */
  private voiceRaw(id: string): { channel: string; peers: { id: string; gain: number }[] } {
    const hit = this.voiceMemo?.raw.get(id); if (hit) return hit;
    const v = this.voiceRawCompute(id); this.voiceMemo?.raw.set(id, v); return v;
  }
  private voiceRawCompute(id: string): { channel: string; peers: { id: string; gain: number }[] } {
    const spec = this.voiceSpec(id);
    if (spec.peers) return { channel: spec.channel, peers: spec.peers.filter((p) => this.voiceReady(this.members.get(p.id), id)).sort((a, b) => b.gain - a.gain || (a.id < b.id ? -1 : 1)).slice(0, MAX_PEERS) };
    // canal partagé : tables fixes de MAX_PEERS+1 personnes (ordre d'arrivée), donc symétriques
    const same = [...this.members.values()].filter((o) => (o.id === id || this.voiceReady(o, '')) && this.voiceSpec(o.id).channel === spec.channel && !this.voiceSpec(o.id).peers).map((o) => o.id);
    const i = same.indexOf(id); if (i < 0) return { channel: spec.channel, peers: [] };
    const size = MAX_PEERS + 1, t = Math.floor(i / size);
    const table = same.slice(t * size, t * size + size).filter((x) => x !== id);
    return { channel: same.length > size ? `${spec.channel}#${t + 1}` : spec.channel, peers: table.map((x) => ({ id: x, gain: 1 })) };
  }
  /** Annonce « salle ouverte, venez jouer » dans le chat (création de la salle, changement de jeu). */
  announceOpen() {
    const now = Date.now(); if (now - this.openAnnouncedAt < 45_000) return; this.openAnnouncedAt = now;
    const meta = this.game.meta; const front = this.hub.frontUrl?.() ?? '';
    this.hub.announce?.(this, 'open', openLine(meta.icon, meta.name, this.host.name, meta.tagline, front ? `${front}/salle/${this.code}` : '', this.code));
  }
  openAnnouncedAt = 0;
  voicePeersOf(id: string): { channel: string; peers: { id: string; gain: number; name: string }[] } {
    const me = this.members.get(id);
    if (!me || !me.voiceOn || me.mutedVoice) return { channel: 'off', peers: [] };
    const mine = this.voiceRaw(id);
    // réciprocité : A n'appelle B que si B accepte aussi A (sinon la connexion échouerait d'un côté)
    const peers = mine.peers.filter((p) => this.voiceRaw(p.id).peers.some((q) => q.id === id)).map((p) => ({ id: p.id, gain: Math.round(p.gain * 10) / 10, name: this.members.get(p.id)?.name ?? '?' }));
    return { channel: mine.channel, peers };
  }
}
