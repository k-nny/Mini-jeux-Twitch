// Lecture du chat Twitch en anonyme (gratuit, sans compte développeur, sans jeton).
// Connexion IRC sur WebSocket sécurisé, pseudo « justinfanXXXX » en lecture seule.
import WebSocket from 'ws';

export interface ChatLine { channel: string; user: string; display: string; text: string; }

export function parseIrc(line: string): ChatLine | null {
  // @tags :user!user@user.tmi.twitch.tv PRIVMSG #channel :message
  let rest = line;
  let tags: Record<string, string> = {};
  if (rest.startsWith('@')) {
    const sp = rest.indexOf(' ');
    for (const kv of rest.slice(1, sp).split(';')) { const [k, v = ''] = kv.split('='); tags[k] = v; }
    rest = rest.slice(sp + 1);
  }
  const m = /^:([^!]+)![^ ]+ PRIVMSG #([^ ]+) :(.*)$/.exec(rest);
  if (!m) return null;
  return { user: m[1].toLowerCase(), channel: m[2].toLowerCase(), display: tags['display-name'] || m[1], text: m[3] };
}

export class TwitchChat {
  ws?: WebSocket;
  channels = new Set<string>();
  onLine: (l: ChatLine) => void;
  status: 'off' | 'connecting' | 'on' | 'error' = 'off';
  retry = 0;
  stopped = false;
  url: string;
  constructor(onLine: (l: ChatLine) => void, url = 'wss://irc-ws.chat.twitch.tv:443') { this.onLine = onLine; this.url = url; }

  connect() {
    if (this.stopped || this.ws) return;
    this.status = 'connecting';
    const ws = new WebSocket(this.url);
    this.ws = ws;
    ws.on('open', () => {
      this.status = 'on'; this.retry = 0;
      ws.send('CAP REQ :twitch.tv/tags');
      ws.send('PASS SCHMOOPIIE');
      ws.send(`NICK justinfan${10000 + Math.floor(Math.random() * 80000)}`);
      for (const c of this.channels) ws.send(`JOIN #${c}`);
    });
    ws.on('message', (data) => {
      for (const line of data.toString().split('\r\n')) {
        if (!line) continue;
        if (line.startsWith('PING')) { ws.send('PONG :tmi.twitch.tv'); continue; }
        const p = parseIrc(line); if (p) this.onLine(p);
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
