// Vocal pair-à-pair (WebRTC maillé, audio seul, sans serveur média). Le serveur décide qui entend qui
// (salle d'attente, partie, équipe, éliminés, proximité avec volume selon la distance) et relaie
// uniquement la signalisation. Les serveurs STUN/TURN (relais pour 4G et réseaux d'entreprise)
// sont fournis par le serveur quand on active son micro.
import { send, on, request } from './net.js';

const AC = () => window.AudioContext || window.webkitAudioContext;

/** Niveau sonore d'un flux (0..1), lu à la demande. */
export function levelMeter(stream) {
  const Ctx = AC(); if (!Ctx) return { level: () => 0, stop() {} };
  const ctx = new Ctx(); const src = ctx.createMediaStreamSource(stream); const an = ctx.createAnalyser(); an.fftSize = 512; src.connect(an);
  const buf = new Uint8Array(an.fftSize);
  return {
    level() { an.getByteTimeDomainData(buf); let sum = 0; for (const v of buf) { const x = (v - 128) / 128; sum += x * x; } return Math.min(1, Math.sqrt(sum / buf.length) * 4); },
    stop() { try { src.disconnect(); ctx.close(); } catch {} },
  };
}

export class Voice {
  constructor(me, onChange) {
    this.me = me; this.onChange = onChange;
    this.stream = null; this.ice = []; this.peers = new Map(); this.allowed = []; this.channel = 'off'; this.muted = false; this.volumes = new Map();
    this.meter = null; this.retry = new Map();
    this.offs = [on('voice', (m) => this.update(m)), on('rtc', (m) => this.signal(m.from, m.data).catch(() => {}))];
  }
  async enable() {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
    try { const r = await request('voice.on', { on: true }); this.ice = Array.isArray(r?.ice) ? r.ice : []; } catch (e) { this.stream.getTracks().forEach((t) => t.stop()); this.stream = null; throw e; }
    this.stream.getAudioTracks().forEach((t) => (t.enabled = !this.muted));
    this.meter = levelMeter(this.stream);
    this.onChange();
  }
  disable() {
    request('voice.on', { on: false }).catch(() => {});
    for (const id of [...this.peers.keys()]) this.drop(id);
    for (const t of this.retry.values()) clearTimeout(t); this.retry.clear();
    this.meter?.stop(); this.meter = null;
    this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null; this.allowed = []; this.channel = 'off'; this.onChange();
  }
  setMuted(m) { this.muted = m; this.stream?.getAudioTracks().forEach((t) => (t.enabled = !m)); this.onChange(); }
  setVolume(id, v) { this.volumes.set(id, v); this.applyGain(id); }
  applyGain(id) { const p = this.peers.get(id); if (!p) return; const g = this.allowed.find((x) => x.id === id)?.gain ?? 1; p.audio.volume = Math.max(0, Math.min(1, g * (this.volumes.get(id) ?? 1))); }
  stateOf(id) { return this.peers.get(id)?.pc.connectionState ?? 'attente'; }
  update(m) {
    this.channel = m.channel; this.allowed = m.peers || [];
    const want = new Set(this.allowed.map((p) => p.id));
    for (const id of [...this.peers.keys()]) if (!want.has(id)) this.drop(id);
    if (this.stream) for (const p of this.allowed) { if (!this.peers.has(p.id) && this.me < p.id) this.call(p.id).catch(() => {}); this.applyGain(p.id); }
    this.onChange();
  }
  makePc(id) {
    const pc = new RTCPeerConnection({ iceServers: this.ice });
    const audio = new Audio(); audio.autoplay = true; audio.playsInline = true;
    pc.ontrack = (e) => { audio.srcObject = e.streams[0]; audio.play?.().catch(() => {}); this.applyGain(id); };
    pc.onicecandidate = (e) => { if (e.candidate) send({ t: 'rtc', to: id, data: { candidate: e.candidate } }); };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed') { this.drop(id); this.scheduleRetry(id); }
      else if (pc.connectionState === 'closed') this.drop(id);
      this.onChange();
    };
    this.stream?.getTracks().forEach((t) => pc.addTrack(t, this.stream));
    const peer = { pc, audio }; this.peers.set(id, peer); return peer;
  }
  // Une connexion ratée est retentée (le relais TURN prend parfois le relais au 2e essai).
  scheduleRetry(id) {
    if (this.me >= id || this.retry.has(id)) return;
    this.retry.set(id, setTimeout(() => { this.retry.delete(id); if (this.stream && !this.peers.has(id) && this.allowed.some((p) => p.id === id)) this.call(id).catch(() => {}); }, 3000));
  }
  async call(id) { const { pc } = this.makePc(id); const offer = await pc.createOffer(); await pc.setLocalDescription(offer); send({ t: 'rtc', to: id, data: { sdp: pc.localDescription } }); }
  async signal(from, data) {
    if (!this.stream || !this.allowed.some((p) => p.id === from)) return;
    let peer = this.peers.get(from);
    if (data.sdp) {
      if (data.sdp.type === 'offer') {
        if (peer) this.drop(from); // nouvelle offre (nouvel essai) : on repart de zéro
        peer = this.makePc(from); await peer.pc.setRemoteDescription(data.sdp);
        const ans = await peer.pc.createAnswer(); await peer.pc.setLocalDescription(ans);
        send({ t: 'rtc', to: from, data: { sdp: peer.pc.localDescription } });
      } else if (peer) await peer.pc.setRemoteDescription(data.sdp);
    } else if (data.candidate && peer) { try { await peer.pc.addIceCandidate(data.candidate); } catch {} }
  }
  drop(id) { const p = this.peers.get(id); if (!p) return; this.peers.delete(id); try { p.pc.close(); } catch {} p.audio.srcObject = null; }
  destroy() { this.disable(); this.offs.forEach((f) => f()); }
}
