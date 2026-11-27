// Compteur de bande passante sortante, pour ne pas dépasser le quota mensuel de l'hébergeur gratuit
// (Render : 5 Go par mois inclus ; au-delà, sans carte bancaire, le service est suspendu jusqu'au mois suivant).
// À 80 % du budget : mode économie (jeux temps réel diffusés 2 fois moins souvent).
// À 95 % : on refuse de lancer de nouvelles parties temps réel ; les jeux par phases restent jouables.
import type { Store } from './db.ts';
import { currentSeason } from './db.ts';

export class Bandwidth {
  budget: number; // octets, 0 = illimité
  store: Store;
  private pending = 0;
  private month = currentSeason();
  private base = 0;
  constructor(store: Store, budgetGb: number) {
    this.store = store; this.budget = Math.max(0, budgetGb) * 1e9;
    this.base = store.bytesOf(this.month);
  }
  add(n: number) { this.pending += n; }
  /** Appelé régulièrement : enregistre les octets (persistés, donc conservés après un redémarrage). */
  commit() {
    const m = currentSeason();
    if (m !== this.month) { this.flush(); this.month = m; this.base = this.store.bytesOf(m); }
    this.flush();
  }
  private flush() { if (!this.pending) return; this.store.addBytes(this.month, this.pending); this.base += this.pending; this.pending = 0; }
  used() { return this.base + this.pending; }
  ratio() { return this.budget ? this.used() / this.budget : 0; }
  eco() { return this.ratio() >= 0.8; }
  blockRealtime() { return this.ratio() >= 0.95; }
  stats() { return { month: this.month, usedMb: Math.round(this.used() / 1e6), budgetMb: Math.round(this.budget / 1e6), ratio: Math.round(this.ratio() * 1000) / 1000, eco: this.eco(), blocked: this.blockRealtime() }; }
}
