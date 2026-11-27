// Lecture du chat Twitch en anonyme (gratuit, sans compte développeur, sans jeton).
// Connexion IRC sur WebSocket sécurisé, pseudo « justinfanXXXX » en lecture seule.
// On lit aussi les badges (abonné, VIP, modérateur…), les bits et les notifications
// (abonnements, abonnements offerts, raids), que Twitch envoie à tous les lecteurs du chat.
import WebSocket from 'ws';

export type TwitchBadge = 'broadcaster' | 'moderator' | 'vip' | 'subscriber' | 'founder';
export interface ChatLine { channel: string; user: string; display: string; text: string; badges: TwitchBadge[]; bits: number; emote?: string; }
export interface TwitchEvent { kind: 'sub' | 'resub' | 'subgift' | 'raid' | 'bits'; channel: string; user: string; display: string; count: number; months?: number; recipient?: string; text?: string; }

const KNOWN: TwitchBadge[] = ['broadcaster', 'moderator', 'vip', 'subscriber', 'founder'];
const unescape = (v: string) => v.replace(/\\s/g, ' ').replace(/\\:/g, ';').replace(/\\\\/g, '\\');

function splitTags(line: string): [Record<string, string>, string] {
  const tags: Record<string, string> = {};
  if (!line.startsWith('@')) return [tags, line];
  const sp = line.indexOf(' ');
  for (const kv of line.slice(1, sp).split(';')) { const i = kv.indexOf('='); if (i < 0) tags[kv] = ''; else tags[kv.slice(0, i)] = unescape(kv.slice(i + 1)); }
  return [tags, line.slice(sp + 1)];
}
export function parseBadges(v = ''): TwitchBadge[] {
  return [...new Set(v.split(',').map((b) => b.split('/')[0]).filter((b): b is TwitchBadge => (KNOWN as string[]).includes(b)))];
}

export function parseIrc(line: string): ChatLine | null {
  const [tags, rest] = splitTags(line);
  const m = /^:([^!]+)![^ ]+ PRIVMSG #([^ ]+) :(.*)$/.exec(rest);
  if (!m) return null;
  return { user: m[1].toLowerCase(), channel: m[2].toLowerCase(), display: tags['display-name'] || m[1], text: m[3], badges: parseBadges(tags.badges), bits: Math.max(0, parseInt(tags.bits || '0') || 0), emote: emoteOnly(m[3], tags.emotes) };
}

/** Si le message ne contient que des émotes Twitch, renvoie l'identifiant de la première (sinon undefined). */
export function emoteOnly(text: string, emotes = ''): string | undefined {
  if (!emotes) return undefined;
  const chars = [...text]; const keep = chars.map(() => true); let first = '';
  for (const part of emotes.split('/')) {
    const [id, ranges = ''] = part.split(':'); if (!id) continue;
    for (const r of ranges.split(',')) { const [a, b] = r.split('-').map(Number); if (!(b >= a)) continue; if (!first) first = id; for (let i = a; i <= b && i < keep.length; i++) keep[i] = false; }
  }
  const rest = chars.filter((_, i) => keep[i]).join('').trim();
  return first && !rest ? first : undefined;
}

/** Notifications : abonnement, réabonnement, abonnement offert, raid (USERNOTICE). */
export function parseUserNotice(line: string): TwitchEvent | null {
  const [tags, rest] = splitTags(line);
  const m = /^:tmi\.twitch\.tv USERNOTICE #([^ ]+)(?: :(.*))?$/.exec(rest);
  if (!m) return null;
  const id = tags['msg-id'];
  const base = { channel: m[1].toLowerCase(), user: (tags.login || '').toLowerCase(), display: tags['display-name'] || tags.login || '', text: m[2] };
  if (id === 'sub' || id === 'resub') return { ...base, kind: id, count: 1, months: parseInt(tags['msg-param-cumulative-months'] || '1') || 1 };
  if (id === 'subgift' || id === 'anonsubgift') return { ...base, kind: 'subgift', count: 1, recipient: tags['msg-param-recipient-display-name'] };
  if (id === 'submysterygift' || id === 'anonsubmysterygift') return { ...base, kind: 'subgift', count: Math.max(1, parseInt(tags['msg-param-mass-gift-count'] || '1') || 1), recipient: undefined };
  if (id === 'raid') return { ...base, kind: 'raid', user: (tags['msg-param-login'] || tags.login || '').toLowerCase(), display: tags['msg-param-displayName'] || base.display, count: parseInt(tags['msg-param-viewerCount'] || '0') || 0 };
  return null;
}

export class TwitchChat {
  ws?: WebSocket;
  channels = new Set<string>();
  onLine: (l: ChatLine) => void;
  onEvent: (e: TwitchEvent) => void;
  status: 'off' | 'connecting' | 'on' | 'error' = 'off';
  retry = 0;
  stopped = false;
  url: string;
  constructor(onLine: (l: ChatLine) => void, onEvent: (e: TwitchEvent) => void = () => {}, url = 'wss://irc-ws.chat.twitch.tv:443') { this.onLine = onLine; this.onEvent = onEvent; this.url = url; }

  handleLine(line: string) {
    const p = parseIrc(line);
    if (p) { this.onLine(p); if (p.bits > 0) this.onEvent({ kind: 'bits', channel: p.channel, user: p.user, display: p.display, count: p.bits, text: p.text }); return; }
    const e = parseUserNotice(line); if (e) this.onEvent(e);
  }

  connect() {
    if (this.stopped || this.ws) return;
    this.status = 'connecting';
    const ws = new WebSocket(this.url);
    this.ws = ws;
    ws.on('open', () => {
      this.status = 'on'; this.retry = 0;
      ws.send('CAP REQ :twitch.tv/tags twitch.tv/commands');
      ws.send('PASS SCHMOOPIIE');
      ws.send(`NICK justinfan${10000 + Math.floor(Math.random() * 80000)}`);
      for (const c of this.channels) ws.send(`JOIN #${c}`);
    });
    ws.on('message', (data) => {
      for (const line of data.toString().split('\r\n')) {
        if (!line) continue;
        if (line.startsWith('PING')) { ws.send('PONG :tmi.twitch.tv'); continue; }
        this.handleLine(line);
      }
    });
    const reconnect = () => {
      this.ws = undefined; if (this.stopped) return;
      this.status = 'error';
      const wait = Math.min(60_000, 2000 * 2 ** this.retry++);
      setTimeout(() => this.connect(), wait);
    };
    ws.on('close', reconnect);
    ws.on('error', () => { try { ws.close(); } catch {} });
  }

  setChannels(list: string[]) {
    const next = new Set(list.filter(Boolean));
    if (this.ws && this.status === 'on') {
      for (const c of this.channels) if (!next.has(c)) this.ws.send(`PART #${c}`);
      for (const c of next) if (!this.channels.has(c)) this.ws.send(`JOIN #${c}`);
    }
    this.channels = next;
    if (next.size && !this.ws) this.connect();
  }
  stop() { this.stopped = true; this.ws?.close(); }
}
