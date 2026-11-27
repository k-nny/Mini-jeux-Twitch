// Performance : 50 connexions simultanées (limite de lancement) sur des jeux temps réel.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { makePlatform } from './harness.ts';

const P = makePlatform();
after(() => P.p.shutdown());

for (const gameId of ['arene', 'effraction', 'siege', 'billes']) {
  test(`${gameId} : 1 streamer + 48 joueurs + 1 OBS, coût d’une simulation + diffusion`, () => {
    const host = P.streamer('Perf ' + gameId);
    const code = host.c.req('room.create', { gameId }).ok.code; const room = P.p.rooms.get(code)!;
    const hm = P.hello(undefined, host.profile.secret); hm.req('join', { code, as: 'manage' });
    const vs = Array.from({ length: 47 }, (_, i) => { const c = P.hello(); c.req('join', { code, as: 'viewer', name: 'J' + i }); c.req('lobby.play', { want: true }); return c; });
    const obs = P.hello(); obs.req('join', { as: 'public', slug: host.profile.slug, obsKey: host.profile.obsKey });
    assert.equal(hm.req('room.start').error, undefined);
    const m = room.match!;
    for (const v of vs) v.req('game', { action: { type: 'input', dx: Math.random() * 2 - 1, dy: Math.random() * 2 - 1 } });
    const N = 60; const t0 = performance.now();
    for (let i = 0; i < N; i++) { m.elapsed += m.game.meta.tickMs; m.ctx.now = m.elapsed; m.game.tick?.(m.state, m.ctx, m.game.meta.tickMs / 1000); room.broadcastViews(); }
    const per = (performance.now() - t0) / N;
    const bytes = JSON.stringify(vs[0].last('view')).length;
    console.log(`  ${gameId} : ${per.toFixed(2)} ms par image pour ${room.conns.size} connexions, ~${(bytes / 1024).toFixed(1)} Ko par vue joueur`);
    assert.ok(per < m.game.meta.tickMs, `doit tenir dans l’intervalle de simulation (${m.game.meta.tickMs} ms)`);
    for (const c of [hm, obs, ...vs]) P.close(c); P.p.closeRoom(room, 'fin');
  });
}
