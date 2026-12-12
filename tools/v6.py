import asyncio, http.server, threading, functools, json
from playwright.async_api import async_playwright
ROOT='/home/claude/gh/hit-them/dist'
def serve(port):
    h=functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT); h.log_message=lambda *a:None
    s=http.server.ThreadingHTTPServer(('127.0.0.1',port),h); threading.Thread(target=s.serve_forever,daemon=True).start()
async def main():
    serve(8793); logs=[]
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        ctx=await b.new_context(viewport={'width':420,'height':900}, accept_downloads=True)
        pg=await ctx.new_page()
        pg.on('pageerror', lambda e: logs.append('PAGEERR '+str(e))); pg.on('console', lambda m: logs.append(m.text) if m.type=='error' else None)
        await pg.goto('http://127.0.0.1:8793/'); await pg.wait_for_timeout(2500)
        await pg.fill('#nameInput','Hussam'); await pg.click('.character-choice:nth-child(2)'); await pg.click('#startBtn'); await pg.wait_for_timeout(1500)
        ev=pg.evaluate
        box=await pg.locator('#stageHost canvas').bounding_box()
        click=lambda fx,fy: pg.mouse.click(box['x']+box['width']*fx, box['y']+box['height']*fy)
        # --- achievements
        await ev("window.__darbha.stage.damage.hits=99")
        await click(0.5,0.3); await pg.wait_for_timeout(500)
        print('ach after 100th:', await ev("window.__darbha.stage.damage.ach"), '| toast:', await pg.inner_text('#toast'))
        await pg.click('#menuBtn'); await pg.click('#achBtn'); await pg.wait_for_timeout(200)
        print('ach dialog:', (await pg.inner_text('#achTitle')), '| items', await ev("document.querySelectorAll('#achList li').length"), 'done', await ev("document.querySelectorAll('#achList li.done').length"))
        await pg.screenshot(path='/home/claude/tmp/ach.png'); await pg.click('#achCloseBtn')
        print('haptic btn hidden (headless chromium has vibrate):', await ev("document.getElementById('hapticBtn').hidden"))
        # --- golden molokhia
        await pg.wait_for_timeout(2500)
        await ev("(()=>{const d=window.__darbha.stage.damage; d.gold=1; d.mol=0; d.zones.cheekR=20; d.total=40; window.__darbha.stage.idleT=0})()")
        await click(0.5,0.3); await pg.wait_for_timeout(2600)
        print('gold btn class:', await ev("document.getElementById('eatBtn').className"), 'badge', await pg.inner_text('#eatCount'), 'disabled', await ev("document.getElementById('eatBtn').disabled"))
        z0=await ev("window.__darbha.stage.damage.zones.cheekR")
        await pg.click('#eatBtn'); await pg.wait_for_timeout(2300); await pg.screenshot(path='/home/claude/tmp/gold_mid.png'); await pg.wait_for_timeout(2600)
        print('gold eaten:', await ev("window.__darbha.stage.damage.goldEaten"), 'cheekR', z0,'->', await ev("window.__darbha.stage.damage.zones.cheekR"), '| ach', await ev("window.__darbha.stage.damage.ach.join(',')"))
        # --- hunger
        await ev("(()=>{const d=window.__darbha.stage.damage; d.mol=1; window.__darbha.stage.idleT=89.5})()")
        await pg.wait_for_timeout(2600)
        print('hungry:', await ev("window.__darbha.stage.hungry"), 'btn class:', await ev("document.getElementById('eatBtn').className"))
        await pg.screenshot(path='/home/claude/tmp/hungry.png')
        # --- weekly stats + share image
        await pg.click('[data-tab=stats]'); await pg.wait_for_timeout(1200)
        await pg.click('#segWeek'); await pg.wait_for_timeout(600)
        print('week note:', await pg.inner_text('#weekNote'))
        print('week board:', (await pg.inner_text('#cityBoard')).replace('\n',' ')[:90])
        async with pg.expect_download() as dl: await pg.click('#shareRankBtn')
        d=await dl.value; await d.save_as('/home/claude/tmp/rank.png'); print('download:', d.suggested_filename)
        await pg.click('#segAll'); await pg.wait_for_timeout(400); print('all view selected:', await pg.get_attribute('#segAll','aria-selected'))
        # --- PWA
        man=await pg.evaluate("fetch('manifest.webmanifest').then(r=>r.json())"); print('manifest:', man['name'], len(man['icons']),'icons')
        for f in ['robots.txt','sitemap.xml','sw.js','icon-192.png']:
            r=await pg.evaluate(f"fetch('{f}').then(r=>r.status)"); print(f, r)
        print('robots:', (await pg.evaluate("fetch('robots.txt').then(r=>r.text())")).replace('\n',' | '))
        await pg.evaluate("navigator.serviceWorker.ready.then(()=>1)"); await pg.reload(); await pg.wait_for_timeout(2500)
        print('SW controlling:', await pg.evaluate("!!navigator.serviceWorker.controller"))
        await ctx.set_offline(True); await pg.reload(); await pg.wait_for_timeout(3000)
        print('offline title:', await pg.title(), '| canvas', await pg.locator('#stageHost canvas').count())
        await ctx.set_offline(False)
        print('errors:', [l for l in logs if 'ERR_INTERNET_DISCONNECTED' not in l and 'Failed to load resource' not in l] or 'none'); await b.close()
asyncio.run(main())
