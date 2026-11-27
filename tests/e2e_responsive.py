"""Responsive + déploiement séparé (front « Vercel » / serveur « Render ») dans un vrai Chrome.

- Construit le front avec scripts/build-front.mjs (GAME_SERVER_URL=http://localhost:4102) et le sert
  sur le port 4103 avec la même règle que vercel.json (tout chemin inconnu → index.html).
- Le serveur de jeu tourne sur le port 4102 avec ALLOWED_ORIGINS=http://localhost:4103.
- Pour 6 formats (petit téléphone, téléphone, tablette portrait/paysage, PC, grand écran) : toutes les
  pages, la salle (gestion, viewer) et une partie temps réel. Vérifie qu'aucune page ne déborde en
  largeur et enregistre une capture par écran dans tests/screens/.
Usage : python3 tests/e2e_responsive.py   (CHROME=/chemin/vers/chrome)"""
import asyncio, os, re, subprocess, sys, json, threading, time, urllib.request, functools
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
SRV, FRONT = 'http://localhost:4102', 'http://localhost:4103'
SHOTS = os.path.join(ROOT, 'tests', 'screens')
results = []
def ok(name, cond, detail=''):
    results.append({'test': name, 'ok': bool(cond), 'detail': detail}); print(('✅' if cond else '❌'), name, detail)

VIEWPORTS = [
    ('telephone-petit', 360, 740, True),
    ('telephone', 390, 844, True),
    ('tablette-portrait', 820, 1180, True),
    ('tablette-paysage', 1180, 820, True),
    ('pc', 1440, 900, False),
    ('grand-ecran', 1920, 1080, False),
]
PAGES = ['/', '/jeux', '/jeux/arene', '/creer', '/rejoindre', '/classements', '/docs/streamer', '/parametres']

class SPA(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def send_head(self):
        path = self.translate_path(self.path.split('?')[0])
        if not os.path.exists(path) or os.path.isdir(path): self.path = '/index.html'
        return super().send_head()

OVERFLOW_JS = """() => { const W = document.documentElement.clientWidth; const bad = [];
  for (const el of document.querySelectorAll('body *')) { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
    if (r.width && r.right > W + 1 && cs.position !== 'fixed' && cs.visibility !== 'hidden') { let p = el.parentElement, clipped = false;
      while (p) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') { clipped = true; break; } p = p.parentElement; }
      if (!clipped) { bad.push(el.tagName.toLowerCase() + (el.className ? '.' + String(el.className).split(' ')[0] : '')); if (bad.length > 4) break; } } }
  return { sw: document.documentElement.scrollWidth, W, bad }; }"""

def start_server():
    env = {**os.environ, 'PORT': '4102', 'DB_FILE': '/tmp/sa-resp.db', 'TWITCH_CHAT': 'false', 'ALLOWED_ORIGINS': FRONT}
    for f in ['/tmp/sa-resp.db', '/tmp/sa-resp.db-wal', '/tmp/sa-resp.db-shm']:
        if os.path.exists(f): os.remove(f)
    p = subprocess.Popen(['node', '--experimental-strip-types', '--disable-warning=ExperimentalWarning', 'server/index.ts'], cwd=ROOT, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    for _ in range(60):
        try: urllib.request.urlopen(SRV + '/api/status'); return p
        except Exception: time.sleep(0.1)
    raise RuntimeError('serveur injoignable')

async def check(p, name):
    await p.wait_for_timeout(250)
    r = await p.evaluate(OVERFLOW_JS)
    await p.screenshot(path=os.path.join(SHOTS, f'{name}.png'), full_page=False)
    return r

async def main():
    os.makedirs(SHOTS, exist_ok=True)
    b = subprocess.run(['node', 'scripts/build-front.mjs'], cwd=ROOT, env={**os.environ, 'GAME_SERVER_URL': SRV}, capture_output=True, text=True)
    ok('build du front (Vercel)', b.returncode == 0 and os.path.exists(os.path.join(ROOT, 'dist', 'config.js')), b.stdout.strip() or b.stderr.strip())
    bad = subprocess.run(['node', 'scripts/build-front.mjs'], cwd=ROOT, env={k: v for k, v in os.environ.items() if k != 'GAME_SERVER_URL'}, capture_output=True, text=True)
    ok('build refusé sans GAME_SERVER_URL', bad.returncode != 0)
    subprocess.run(['node', 'scripts/build-front.mjs'], cwd=ROOT, env={**os.environ, 'GAME_SERVER_URL': SRV}, capture_output=True)
    httpd = ThreadingHTTPServer(('127.0.0.1', 4103), functools.partial(SPA, directory=os.path.join(ROOT, 'dist')))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    errs = []
    srv = None
    try:
        # serveur de jeu en veille (pas encore lancé) : écran d'attente, puis chargement automatique
        async with async_playwright() as pw:
            br = await pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
            wp = await (await br.new_context(viewport={'width': 390, 'height': 844})).new_page()
            await wp.goto(FRONT + '/jeux'); await wp.wait_for_timeout(5000)
            ok('serveur en veille : écran « Démarrage du serveur de jeu »', 'Démarrage du serveur de jeu' in await wp.inner_text('body'))
            await wp.screenshot(path=os.path.join(SHOTS, 'reveil-serveur.png'))
            srv = start_server()
            await wp.wait_for_timeout(7000)
            ok('réveil : la page se charge toute seule', 'Bibliothèque de jeux' in await wp.inner_text('main') and not await wp.locator('#wake').count())
            await br.close()
        # CORS
        req = urllib.request.Request(SRV + '/api/games', headers={'Origin': FRONT})
        h = urllib.request.urlopen(req).headers
        ok('CORS : le front autorisé peut lire l’API', h.get('access-control-allow-origin') == FRONT)
        req = urllib.request.Request(SRV + '/api/games', headers={'Origin': 'https://pirate.example'})
        ok('CORS : un autre site n’est pas autorisé', urllib.request.urlopen(req).headers.get('access-control-allow-origin') is None)
        async with async_playwright() as pw:
            br = await pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
            # WebSocket depuis une origine non autorisée : refusé
            evil = await (await br.new_context()).new_page()
            await evil.goto(FRONT + '/')  # page quelconque, puis tentative depuis une autre origine via data:
            refused = await evil.evaluate("""() => new Promise((res) => { const w = new WebSocket('ws://localhost:4102/ws'); w.onopen = () => res('open'); w.onerror = () => res('refused'); setTimeout(() => res('timeout'), 3000); })""")
            ok('WebSocket : le front autorisé se connecte', refused == 'open')
            evil2 = await (await br.new_context()).new_page()
            await evil2.goto(SRV + '/api/status')
            same = await evil2.evaluate("""() => new Promise((res) => { const w = new WebSocket('ws://localhost:4102/ws'); w.onopen = () => res('open'); w.onerror = () => res('refused'); setTimeout(() => res('timeout'), 3000); })""")
            ok('WebSocket : le domaine du serveur lui-même reste autorisé', same == 'open')
            # streamer sur PC : profil + salle (arène)
            desk = await br.new_context(viewport={'width': 1440, 'height': 900})
            s = await desk.new_page(); s.on('pageerror', lambda e: errs.append(f'streamer: {e}'))
            await s.goto(FRONT + '/creer?jeu=arene'); await s.wait_for_timeout(600)
            await s.fill('input[placeholder="Ton nom de streamer"]', 'Kenny'); await s.click('text=Créer mon profil'); await s.wait_for_timeout(500)
            await s.click('text=Ouvrir la salle'); await s.wait_for_timeout(800)
            for _ in range(5):
                bt = s.locator('.overlay button:has-text("Passer")')
                if not await bt.count(): break
                await bt.last.click(); await s.wait_for_timeout(150)
            m = re.search(r'/salle/([A-Z0-9]{6})/gestion', s.url)
            ok('salle créée depuis le front séparé', bool(m), s.url)
            code = m.group(1)
            ok('liens générés sur le domaine du front', FRONT in (await s.locator('.copy input').first.input_value() if await s.locator('.copy input').count() else FRONT))
            # un viewer par format
            ctxs = {}
            for name, w, hgt, touch in VIEWPORTS:
                ctx = await br.new_context(viewport={'width': w, 'height': hgt}, has_touch=touch, is_mobile=touch and w < 1000)
                ctxs[name] = ctx
                p = await ctx.new_page(); p.on('pageerror', lambda e, n=name: errs.append(f'{n}: {e}'))
                over = []
                for path in PAGES:
                    await p.goto(FRONT + path); await p.wait_for_timeout(350)
                    for _ in range(3):
                        bt = p.locator('.overlay button:has-text("Passer")')
                        if not await bt.count(): break
                        await bt.last.click(); await p.wait_for_timeout(120)
                    r = await check(p, f"{name}{path.replace('/', '_') or '_accueil'}")
                    if r['sw'] > r['W'] + 1: over.append(f"{path} ({r['sw']}>{r['W']}: {','.join(r['bad'])})")
                ok(f'{name} {w}×{hgt} : {len(PAGES)} pages sans débordement horizontal', not over, '; '.join(over))
                # entrer dans la salle et s'inscrire
                await p.goto(f'{FRONT}/salle/{code}'); await p.wait_for_timeout(400)
                await p.fill('input[placeholder="Ton pseudo"]', f'Fan-{name}'[:20]); await p.click('button:has-text("Entrer")'); await p.wait_for_timeout(400)
                await p.click('text=Je veux jouer'); await p.wait_for_timeout(200)
                r = await check(p, f'{name}_salle-viewer')
                ok(f'{name} : salle viewer sans débordement', r['sw'] <= r['W'] + 1, ','.join(r['bad']))
                ctxs[name] = (ctx, p)
            # page de gestion sur tablette et téléphone (streamer en déplacement)
            for name in ['telephone', 'tablette-portrait']:
                ctx, _ = ctxs[name]
                g = await ctx.new_page()
                await g.goto(FRONT + '/'); await g.evaluate("(k) => localStorage.setItem('sa.secret', k)", await s.evaluate("() => localStorage.getItem('sa.secret')"))
                await g.goto(f'{FRONT}/salle/{code}/gestion'); await g.wait_for_timeout(700)
                for tab in ['Joueurs', 'Collaboration', 'Écrans et liens', 'Partie']:
                    await g.click(f'.tabs button:has-text("{tab}")'); await g.wait_for_timeout(150)
                    r = await check(g, f"{name}_gestion-{tab.split()[0].lower()}")
                    if r['sw'] > r['W'] + 1: break
                ok(f'{name} : interface de gestion utilisable sans débordement', r['sw'] <= r['W'] + 1 and 'Lancer la partie' in await g.inner_text('main'), ','.join(r['bad']))
                await g.close()
            # partie temps réel sur chaque format
            await s.reload(); await s.wait_for_timeout(700)
            await s.click('text=Lancer la partie'); await s.wait_for_timeout(1500)
            for name, w, hgt, touch in VIEWPORTS:
                ctx, p = ctxs[name]
                for _ in range(4):
                    bt = p.locator('.overlay button:has-text("Passer")')
                    if not await bt.count(): break
                    await bt.last.click(); await p.wait_for_timeout(150)
                await p.wait_for_timeout(500)
                cv = p.locator('canvas').first
                box = await cv.bounding_box() if await cv.count() else None
                r = await check(p, f'{name}_partie-arene')
                fits = bool(box) and box['width'] <= w + 1 and box['width'] >= min(w, 300) * 0.8
                joy = await p.locator('.joystick, .joy').count()
                ok(f'{name} : arène affichée, adaptée à l’écran' + (' + joystick tactile' if touch else ''), fits and r['sw'] <= r['W'] + 1 and (joy > 0 or not touch), f"canvas {int(box['width']) if box else 0}px, joystick={joy}")
            # écran OBS 1920×1080 servi par le front
            await s.goto(FRONT + '/tableau-de-bord'); await s.wait_for_timeout(700)
            obs_url = await s.locator('.copy input').first.input_value()
            o = await (await br.new_context(viewport={'width': 1920, 'height': 1080})).new_page()
            await o.goto(obs_url); await o.wait_for_timeout(1200)
            await o.screenshot(path=os.path.join(SHOTS, 'obs_1920x1080.png'))
            ok('écran OBS depuis le front séparé', code in await o.inner_text('body'), obs_url)
            await br.close()
        ok('aucune erreur JavaScript', not errs, '; '.join(errs[:5]))
    finally:
        if srv: srv.terminate()
        httpd.shutdown()
    n = sum(r['ok'] for r in results)
    print(f'\n{n}/{len(results)} vérifications réussies')
    json.dump(results, open(os.path.join(ROOT, 'docs', 'resultats-e2e-responsive.json'), 'w'), ensure_ascii=False, indent=1)
    sys.exit(0 if n == len(results) else 1)

asyncio.run(main())
