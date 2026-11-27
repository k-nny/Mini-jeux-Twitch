// Vocal pair-à-pair (WebRTC maillé, sans serveur média). Le serveur décide qui peut parler à qui
// (canal général, équipe, morts, proximité avec atténuation) et relaie uniquement la signalisation.
// Limites : 6 pairs maximum par personne, pas de serveur TURN (certains réseaux bloquent la connexion).
import { send, on, request } from './net.js';

export class Voice {
  constructor(me, stun, onChange) {
    this.me = me; this.stun = stun; this.onChange = onChange;
    this.stream = null; this.peers = new Map(); this.allowed = []; this.channel = 'off'; this.muted = false; this.volumes = new Map();
    this.offs = [on('voice', (m) => this.update(m)), on('rtc', (m) => this.signal(m.from, m.data))];
  }
  async enable() {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
    try { await request('voice.on', { on: true }); } catch (e) { this.stream.getTracks().forEach((t) => t.stop()); this.stream = null; throw e; }
    this.onChange();
  }
  disable() { request('voice.on', { on: false }).catch(() => {}); for (const id of [...this.peers.keys()]) this.drop(id); this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null; this.onChange(); }
  setMuted(m) { this.muted = m; this.stream?.getAudioTracks().forEach((t) => (t.enabled = !m)); this.onChange(); }
  setVolume(id, v) { this.volumes.set(id, v); this.applyGain(id); }
  applyGain(id) { const p = this.peers.get(id); if (!p) return; const g = this.allowed.find((x) => x.id === id)?.gain ?? 1; p.audio.volume = Math.max(0, Math.min(1, g * (this.volumes.get(id) ?? 1))); }
  update(m) {
    this.channel = m.channel; this.allowed = m.peers || [];
    const want = new Set(this.allowed.map((p) => p.id));
    for (const id of [...this.peers.keys()]) if (!want.has(id)) this.drop(id);
    if (this.stream) for (const p of this.allowed) { if (!this.peers.has(p.id) && this.me < p.id) this.call(p.id); this.applyGain(p.id); }
    this.onChange();
  }
  makePc(id) {
    const pc = new RTCPeerConnection({ iceServers: this.stun.map((u) => ({ urls: u })) });
    const audio = new Audio(); audio.autoplay = true;
    pc.ontrack = (e) => { audio.srcObject = e.streams[0]; this.applyGain(id); };
    pc.onicecandidate = (e) => { if (e.candidate) send({ t: 'rtc', to: id, data: { candidate: e.candidate } }); };
    pc.onconnectionstatechange = () => { if (['failed', 'closed'].includes(pc.connectionState)) this.drop(id); this.onChange(); };
    this.stream?.getTracks().forEach((t) => pc.addTrack(t, this.stream));
    const peer = { pc, audio }; this.peers.set(id, peer); return peer;
  }
  async call(id) { const { pc } = this.makePc(id); const offer = await pc.createOffer(); await pc.setLocalDescription(offer); send({ t: 'rtc', to: id, data: { sdp: pc.localDescription } }); }
  async signal(from, data) {
    if (!this.stream || !this.allowed.some((p) => p.id === from)) return;
    let peer = this.peers.get(from);
    if (data.sdp) {
      if (data.sdp.type === 'offer') { if (!peer) peer = this.makePc(from); await peer.pc.setRemoteDescription(data.sdp); const ans = await peer.pc.createAnswer(); await peer.pc.setLocalDescription(ans); send({ t: 'rtc', to: from, data: { sdp: peer.pc.localDescription } }); }
      else if (peer) await peer.pc.setRemoteDescription(data.sdp);
    } else if (data.candidate && peer) { try { await peer.pc.addIceCandidate(data.candidate); } catch {} }
  }
  drop(id) { const p = this.peers.get(id); if (!p) return; try { p.pc.close(); } catch {} p.audio.srcObject = null; this.peers.delete(id); }
  destroy() { this.disable(); this.offs.forEach((f) => f()); }
}
