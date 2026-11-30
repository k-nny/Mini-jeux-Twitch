"""Téléphone (écran tactile simulé) : joystick posé sur le jeu, boutons d’action sur le jeu, réponses tactiles.
Usage : python3 tests/e2e_mobile.py   (CHROME=/chemin/vers/chrome)"""
import asyncio, os, re, subprocess, time, urllib.request, sys, json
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
        await b.last.click(); await p.wait_for_timeout(100)
async def main():
    port=4171; B=f'http://localhost:{port}'
    env={**os.environ,'PORT':str(port),'DB_FILE':':memory:','TWITCH_CHAT':'false'}
    srv=subprocess.Popen(['node','--experimental-strip-types','--disable-warning=ExperimentalWarning','server/index.ts'],cwd=ROOT,env=env,stdout=subprocess.DEVNULL,stderr=subprocess.STDOUT)
    for _ in range(60):
        try: urllib.request.urlopen(B+'/api/status'); break
        except Exception: time.sleep(0.1)
    try:
        async with async_playwright() as pw:
            br=await pw.chromium.launch(executable_path=CHROME,args=['--no-sandbox'])
            sc=await br.new_context(viewport={'width':1300,'height':900}); s=await sc.new_page()
            await s.goto(B+'/creer'); await s.wait_for_timeout(300)
            await s.fill('input[placeholder="Ton nom de streamer"]','Kenny'); await s.click('text=Créer mon profil'); await s.wait_for_timeout(300)
            for gid in ['arene', 'prophunt', 'quiz', 'synchro']:
                code=await s.evaluate("async(g)=>{const n=await import('/js/net.js'); return (await n.request('room.create',{gameId:g})).code}", gid)
                mc=await br.new_context(viewport={'width':390,'height':844}, is_mobile=True, has_touch=True, device_scale_factor=2); m=await mc.new_page(); errs=[]; m.on('pageerror',lambda e: errs.append(str(e)))
                await m.goto(f'{B}/salle/{code}'); await m.wait_for_timeout(400)
                await m.fill('input[placeholder="Ton pseudo"]','Luna'); await m.tap('button:has-text("Entrer")'); await m.wait_for_timeout(500); await skip(m)
                await m.tap('text=Je veux jouer'); await m.wait_for_timeout(300)
                await s.evaluate("async(c)=>{const n=await import('/js/net.js'); }", code)
                sp=await sc.new_page(); await sp.goto(f'{B}/salle/{code}/gestion'); await sp.wait_for_timeout(500); await skip(sp)
                await sp.evaluate("async()=>{const n=await import('/js/net.js'); await n.request('room.settings',{roomSettings:{bots:3}}); await n.request('room.start')}")
                await m.wait_for_timeout(2500); await skip(m)
                cv=m.locator('.gview canvas')
                prompt_seen = await m.locator('.land-prompt:not(.hidden)').count() == 1
                if prompt_seen: await m.locator('.land-prompt button:has-text("Rester comme ça")').tap(); await m.wait_for_timeout(200)
                info={'game':gid,'canvas':await cv.count(),'joy':await m.locator('.arena-wrap .joy').count(),'tkeys':await m.locator('.tkey').all_inner_texts()}
                if info['canvas']:
                    box=await cv.first.bounding_box(); info['box']=[round(box['width']),round(box['height'])]
                    before=await cv.first.screenshot()
                    cdp=await mc.new_cdp_session(m)
                    x0=box['x']+box['width']*0.25; y0=box['y']+box['height']*0.6
                    await cdp.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x0,'y':y0,'id':1}]})
                    for k in range(1,12):
                        await cdp.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x0+k*5,'y':y0,'id':1}]}); await m.wait_for_timeout(60)
                    await m.wait_for_timeout(700)
                    await cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
                    info['moved']= before!=await cv.first.screenshot()
                if gid == 'prophunt':
                    ok('prophunt : invite paysage aussi pour les jeux où l’on se déplace', prompt_seen)
                if gid in ('arene', 'prophunt'):
                    ok(f'{gid} : joystick posé sur le jeu et déplacement au pouce', info['joy'] == 1 and info.get('moved'), json.dumps(info, ensure_ascii=False))
                    ok(f'{gid} : bouton d’action rond sur le jeu', len(info['tkeys']) >= 1, str(info['tkeys']))
                if gid == 'arene':
                    # invite plein écran + paysage, puis rotation du téléphone
                    ok('arene : invite « Jouer en plein écran » posée sur le jeu', prompt_seen)
                    await m.locator('.fs-btn').tap(); await m.wait_for_timeout(500)
                    ok('arene : en portrait, on demande de tourner le téléphone', await m.locator('.rotate-hint:not(.hidden)').count() == 1)
                    await m.set_viewport_size({'width': 844, 'height': 390}); await m.wait_for_timeout(700)
                    bb = await m.locator('.gview canvas').first.bounding_box()
                    ok('arene : en paysage, le jeu remplit l’écran', await m.locator('.rotate-hint:not(.hidden)').count() == 0 and await m.locator('.gview.fs.land').count() == 1 and bb['width'] >= 800 and bb['height'] >= 370, str(bb))
                    await m.screenshot(path='/tmp/mobile-paysage.png')
                    ok('arene : joystick et bouton d’action visibles en paysage', await m.locator('.tkey').count() >= 1)
                    await m.locator('.fs-btn').tap(); await m.wait_for_timeout(300); await m.set_viewport_size({'width': 390, 'height': 844}); await m.wait_for_timeout(300)
                if gid == 'quiz':
                    await m.locator('.citem.ans').first.tap(); await m.wait_for_timeout(400)
                    ok('quiz : réponse au doigt (tuile A)', 'ton choix' in (await m.inner_text('main')))
                if gid == 'synchro':
                    b = m.locator('.hit-btn'); bb = await b.bounding_box()
                    ok('synchro : gros bouton « Frapper » pleine largeur', bb and bb['width'] > 300 and bb['height'] >= 60 and 'Espace' not in await b.inner_text(), str(bb))
                ok(f'{gid} : aucune erreur JavaScript', not errs, '; '.join(errs[:2]))
                await sp.evaluate("async()=>{const n=await import('/js/net.js'); try{await n.request('room.stop')}catch(e){} }"); await sp.close(); await mc.close()
            await br.close()
    finally: srv.terminate()
    print(f'\n{sum(results)}/{len(results)} vérifications réussies'); sys.exit(0 if all(results) else 1)
asyncio.run(main())
