// Lecture du chat YouTube Live via l'API Data v3 (gratuite avec une clé, quota limité : 10 000 unités/jour par défaut).
// Désactivée tant que YOUTUBE_API_KEY n'est pas fournie. Aucun paiement n'est requis.
// Coût : liveChatMessages.list = 5 unités par appel. L'intervalle respecte pollingIntervalMillis (min 6 s ici)
// pour tenir environ 2 h 45 de direct par jour avec le quota gratuit par défaut.

export interface YtLine { videoId: string; user: string; display: string; text: string; }

export class YouTubeChat {
  key: string;
  videoId: string;
  chatId = '';
  pageToken = '';
  timer?: ReturnType<typeof setTimeout>;
  stopped = false;
  status: 'off' | 'on' | 'error' = 'off';
  lastError = '';
  onLine: (l: YtLine) => void;
  fetcher: typeof fetch;
  constructor(key: string, videoId: string, onLine: (l: YtLine) => void, fetcher: typeof fetch = fetch) { this.key = key; this.videoId = videoId; this.onLine = onLine; this.fetcher = fetcher; }

  async start() {
    try {
      const r = await this.fetcher(`https://www.googleapis.com/youtube/v3/videos?part=liveStreamingDetails&id=${encodeURIComponent(this.videoId)}&key=${this.key}`);
      const j: any = await r.json();
      this.chatId = j.items?.[0]?.liveStreamingDetails?.activeLiveChatId || '';
      if (!this.chatId) { this.status = 'error'; this.lastError = 'Aucun chat en direct actif pour cette vidéo.'; return; }
      this.status = 'on'; this.poll();
    } catch (e: any) { this.status = 'error'; this.lastError = e.message; }
  }
  async poll() {
    if (this.stopped) return;
    let wait = 8000;
    try {
      const r = await this.fetcher(`https://www.googleapis.com/youtube/v3/liveChat/messages?liveChatId=${this.chatId}&part=snippet,authorDetails&key=${this.key}${this.pageToken ? '&pageToken=' + this.pageToken : ''}`);
      const j: any = await r.json();
      if (j.error) { this.status = 'error'; this.lastError = j.error.message; wait = 60_000; }
      else {
        const first = !this.pageToken;
        this.pageToken = j.nextPageToken || '';
        if (!first) for (const it of j.items || []) this.onLine({ videoId: this.videoId, user: it.authorDetails?.channelId || '', display: it.authorDetails?.displayName || 'viewer', text: it.snippet?.displayMessage || '' });
        wait = Math.max(6000, j.pollingIntervalMillis || 8000);
      }
    } catch (e: any) { this.lastError = e.message; wait = 30_000; }
    this.timer = setTimeout(() => this.poll(), wait);
  }
  stop() { this.stopped = true; if (this.timer) clearTimeout(this.timer); }
}
