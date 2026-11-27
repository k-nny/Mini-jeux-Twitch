// Limite globale de connexions simultanées, contrôlée côté serveur.
// Toute connexion WebSocket (streamer, co-streamer, modérateur, joueur, spectateur, écran OBS) compte.
// Au-delà : file d'attente (position communiquée), puis refus si la file est pleine.

export interface Slot { id: string; admit(): void; queued(pos: number): void; reject(reason: string): void; }

export class Capacity {
  limit: number;
  maxQueue: number;
  admitted = new Set<string>();
  queue: Slot[] = [];
  constructor(limit: number, maxQueue: number) { this.limit = limit; this.maxQueue = maxQueue; }

  request(slot: Slot) {
    if (this.admitted.size < this.limit) { this.admitted.add(slot.id); slot.admit(); return 'admitted'; }
    if (this.queue.length >= this.maxQueue) { slot.reject('Plateforme complète : réessaie dans quelques minutes.'); return 'rejected'; }
    this.queue.push(slot);
    slot.queued(this.queue.length);
    return 'queued';
  }

  release(id: string) {
    if (this.admitted.delete(id)) this.drain();
    else {
      const i = this.queue.findIndex((s) => s.id === id);
      if (i >= 0) { this.queue.splice(i, 1); this.notifyQueue(); }
    }
  }

  setLimit(n: number) { this.limit = Math.max(1, Math.floor(n)); this.drain(); }

  private drain() {
    let changed = false;
    while (this.admitted.size < this.limit && this.queue.length) {
      const s = this.queue.shift()!;
      this.admitted.add(s.id); s.admit(); changed = true;
    }
    if (changed) this.notifyQueue();
  }
  private notifyQueue() { this.queue.forEach((s, i) => s.queued(i + 1)); }
  stats() { return { connected: this.admitted.size, limit: this.limit, waiting: this.queue.length }; }
}
