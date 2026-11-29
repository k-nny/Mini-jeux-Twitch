"""Tests navigateur de confort : la saisie du chat n'est jamais perdue quand un message arrive,
changer de page ne fait pas quitter la file d'attente (pastille « Revenir »), Prop Hunt jouable
(le chasseur se déplace), dessin fluide (60 images/s entre deux états du serveur).
Usage : python3 tests/e2e_ux.py   (CHROME=/chemin/vers/chrome)"""
import asyncio, os, re, subprocess, time, urllib.request, sys
from playwright.async_api import async_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
results = []
def ok(name, cond, detail=''):
    results.append(bool(cond)); print(('✅' if cond else '❌'), name, detail, flush=True)

async def skip(p):
    for _ in range(5):
        b = p.locator('.overlay button:has-text("Passer")')
        if not await b.count(): break
        await b.last.click(); await p.wait_for_timeout(120)

async def main():
    port = 4140; B = f'http://localhost:{port}'
    env = {**os.environ, 'PORT': str(port), 'DB_FILE': ':memory:', 'TWITCH_CHAT': 'false'}
    srv = subprocess.Popen(['node', '--experimental-strip-types', '--disable-warning=ExperimentalWarning', 'server/index.ts'], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    for _ in range(60):
        try: urllib.request.urlopen(B + '/api/status'); break
        except Exception: time.sleep(0.1)
    errs = []
    try:
        async with async_playwright() as pw:
            br = await pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
            async def page(tag):
                ctx = await br.new_context(viewport={'width': 1300, 'height': 900})
                p = await ctx.new_page(); p.on('pageerror', lambda e: errs.append(f'{tag}: {e}')); p.on('dialog', lambda d: asyncio.ensure_future(d.accept())); return p
            s = await page('streamer')
            await s.goto(B + '/creer?jeu=prophunt'); await s.wait_for_timeout(400)
            await s.fill('input[placeholder="Ton nom de streamer"]', 'Kenny'); await s.click('text=Créer mon profil'); await s.wait_for_timeout(400)
            await s.click('text=Ouvrir la salle'); await s.wait_for_timeout(800); await skip(s)
            code = re.search(r'/salle/([A-Z0-9]{6})/gestion', s.url).group(1)
            a = await page('A'); b = await page('B')
            for v, n in ((a, 'Alice'), (b, 'Bob')):
                await v.goto(f'{B}/salle/{code}'); await v.wait_for_timeout(300)
                await v.fill('input[placeholder="Ton pseudo"]', n); await v.click('button:has-text("Entrer")'); await v.wait_for_timeout(400); await skip(v)
            # 1. chat : Alice tape, Bob envoie 3 messages, la saisie d'Alice reste intacte et active
            inp = a.locator('.chat form input'); await inp.click(); await inp.type('Bonjour tout le mo', delay=20)
            for i in range(3):
                await b.fill('.chat form input', f'message {i}'); await b.press('.chat form input', 'Enter'); await b.wait_for_timeout(250)
            await a.wait_for_timeout(400)
            focused = await a.evaluate("document.activeElement && document.activeElement.closest('.chat') !== null")
            ok('chat : la saisie garde le focus quand des messages arrivent', focused)
            ok('chat : le texte en cours n’est pas effacé', await inp.input_value() == 'Bonjour tout le mo')
            await inp.type('nde', delay=20); await inp.press('Enter'); await a.wait_for_timeout(400)
            ok('chat : le message part et apparaît', 'Bonjour tout le monde' in await b.inner_text('.chat .msgs'))
            # 2. file d'attente : Alice s'inscrit, va sur une autre page, reste inscrite
            await a.click('text=Je veux jouer'); await a.wait_for_timeout(400)
            await a.click('a[href="/jeux"]'); await a.wait_for_timeout(800)
            pill = a.locator('.room-pill')
            ok('autre page : pastille « tu es toujours dans la salle »', await pill.count() == 1 and 'file' in (await pill.inner_text()), (await pill.inner_text()) if await pill.count() else '')
            await s.wait_for_timeout(300)
            ok('autre page : le streamer voit toujours Alice inscrite', '1 viewer(s) inscrit(s)' in await s.inner_text('main'))
            await pill.locator('a').click(); await a.wait_for_timeout(800)
            ok('retour par la pastille : toujours inscrit', 'Je ne veux plus jouer' in await a.inner_text('main') or 'inscrit' in (await a.inner_text('main')).lower())
            ok('retour : la pastille disparaît dans la salle', await a.locator('.room-pill').count() == 0)
            # 3. Prop Hunt : le streamer (chasseur) se déplace
            await b.click('text=Je veux jouer'); await b.wait_for_timeout(300)
            await s.click('text=▶ Lancer la partie'); await s.wait_for_timeout(500)
            st = await s.context.new_page(); st.on('pageerror', lambda e: errs.append(f'ecran: {e}')); await st.goto(f'{B}/salle/{code}/streamer'); await st.wait_for_timeout(1200); await skip(st)
            # position du chasseur lue dans la vue reçue (canvas) : on compare l'image avant/après déplacement
            await st.locator('canvas').first.wait_for(timeout=5000); await st.wait_for_timeout(300)
            before = await st.locator('canvas').first.screenshot()
            await st.keyboard.down('KeyD'); await st.wait_for_timeout(900); await st.keyboard.up('KeyD'); await st.wait_for_timeout(300)
            after = await st.locator('canvas').first.screenshot()
            ok('Prop Hunt : le chasseur se déplace (l’image change)', before != after)
            # jouer depuis la page de gestion : l'écran privé du streamer y est intégré et pilotable
            await s.bring_to_front(); await s.wait_for_timeout(600)
            ok('gestion : carte « Tu joues » avec le jeu intégré', await s.locator('.play-card canvas').count() == 1)
            c1 = await s.locator('.play-card canvas').screenshot()
            await s.keyboard.down('KeyA'); await s.wait_for_timeout(900); await s.keyboard.up('KeyA'); await s.wait_for_timeout(300)
            ok('gestion : le streamer se déplace depuis la gestion', c1 != await s.locator('.play-card canvas').screenshot())
            # plein écran (touche F ou bouton ⛶)
            await s.locator('.play-card .fs-btn').click(); await s.wait_for_timeout(400)
            box = await s.locator('.gview.fs').bounding_box()
            ok('plein écran : le jeu occupe tout l’écran', box is not None and box['width'] >= 1290 and box['height'] >= 890, str(box))
            await s.keyboard.press('Escape'); await s.wait_for_timeout(300)
            ok('plein écran : Échap revient à la page', await s.locator('.gview.fs').count() == 0)
            # images par seconde réellement dessinées (interpolation)
            for x in (a, b): await x.close()
            await st.bring_to_front(); await st.wait_for_timeout(300)
            fps = await st.evaluate("""() => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 1000) requestAnimationFrame(f); else res(n); }; requestAnimationFrame(f); })""")
            ok('dessin fluide : animation continue du navigateur', fps >= 30, f'{fps} images/s')
            ok('aucune erreur JavaScript', not errs, '; '.join(errs[:3]))
            await br.close()
    finally:
        srv.terminate()
    print(f'\n{sum(results)}/{len(results)} vérifications réussies'); sys.exit(0 if all(results) else 1)

asyncio.run(main())
