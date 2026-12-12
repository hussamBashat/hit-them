import asyncio, http.server, threading, functools, json
from playwright.async_api import async_playwright
ROOT='/home/claude/gh/hit-them/dist'
def serve(port):
    h=functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT); h.log_message=lambda *a:None
    s=http.server.ThreadingHTTPServer(('127.0.0.1',port),h); threading.Thread(target=s.serve_forever,daemon=True).start()
async def main():
    serve(8791); logs=[]
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        pg=await b.new_page(viewport={'width':420,'height':900})
        pg.on('pageerror', lambda e: logs.append(str(e))); pg.on('console', lambda m: logs.append(m.text) if m.type=='error' else None)
        await pg.goto('http://127.0.0.1:8791/'); await pg.wait_for_timeout(2500)
        await pg.fill('#nameInput','t'); await pg.click('.character-choice:nth-child(2)'); await pg.click('#startBtn'); await pg.wait_for_timeout(1500)
        ev=lambda s: pg.evaluate(s)
        print('eatBtn hidden:', await ev("document.getElementById('eatBtn').hidden"), 'disabled:', await ev("document.getElementById('eatBtn').disabled"))
        box=await pg.locator('#stageHost canvas').bounding_box()
        for i in range(40):
            await pg.mouse.click(box['x']+box['width']*(0.35+0.3*((i*7)%10)/10), box['y']+box['height']*(0.2+0.3*((i*3)%10)/10)); await pg.wait_for_timeout(90)
        await ev("window.__darbha.stage.damage.molHits=499")
        for _ in range(6):  # قد تخطئ النقرة الهدف أو تُتجاهل أثناء الدوخة: نعيد حتى تُحتسب الضربة
            await pg.mouse.click(box['x']+box['width']*0.5, box['y']+box['height']*0.3); await pg.wait_for_timeout(700)
            if await ev("window.__darbha.stage.damage.mol") >= 1: break
        await pg.wait_for_timeout(500)
        print('after 500th: mol', await ev("window.__darbha.stage.damage.mol"), 'badge', await ev("document.getElementById('eatCount').textContent"), 'disabled', await ev("document.getElementById('eatBtn').disabled"))
        await pg.wait_for_timeout(2500)
        before=await ev("JSON.stringify({z:window.__darbha.stage.damage.zones,t:window.__darbha.stage.damage.total})")
        await pg.screenshot(path='/home/claude/tmp/molo_before.png')
        await pg.click('#eatBtn'); await pg.wait_for_timeout(1700); await pg.screenshot(path='/home/claude/tmp/molo_mid.png')
        print('eating', await ev("window.__darbha.stage.eating"), 'mouth', await ev("window.__darbha.stage.expression.mouth"))
        await pg.wait_for_timeout(1800); await pg.screenshot(path='/home/claude/tmp/molo_heal.png')
        await pg.wait_for_timeout(2400)
        after=await ev("JSON.stringify({z:window.__darbha.stage.damage.zones,t:window.__darbha.stage.damage.total})")
        print('before',before); print('after ',after)
        print('mol', await ev("window.__darbha.stage.damage.mol"), 'eaten', await ev("window.__darbha.stage.damage.molEaten"), 'eating', await ev("window.__darbha.stage.eating"))
        await pg.click('#menuBtn'); await pg.click('#aboutBtn'); await pg.wait_for_timeout(300)
        print('version:', await pg.inner_text('#appVersion'))
        await pg.click('#aboutCloseBtn')
        await pg.click('[data-tab=stats]'); await pg.wait_for_timeout(1500)
        print('board:', (await pg.inner_text('#characterBoard')).replace('\n',' | '))
        print('errors:', logs or 'none'); await b.close()
asyncio.run(main())
