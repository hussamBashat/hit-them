import asyncio, http.server, threading, functools
from playwright.async_api import async_playwright
ROOT='/home/claude/darbha/dist'
def serve(port):
    h=functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT); h.log_message=lambda *a:None
    s=http.server.ThreadingHTTPServer(('127.0.0.1',port),h); threading.Thread(target=s.serve_forever,daemon=True).start()
async def main():
    serve(8767)
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required'])
        pg=await b.new_page(viewport={'width':420,'height':900}); logs=[]
        pg.on('pageerror', lambda e: logs.append('PAGEERROR '+str(e)))
        await pg.goto('http://127.0.0.1:8767/'); await pg.wait_for_timeout(2500)
        await pg.fill('#nameInput','حسام'); await pg.click('#startBtn'); await pg.wait_for_timeout(1200)
        await pg.click('#reviveBtn'); await pg.wait_for_timeout(3300)
        await pg.evaluate("window.__darbha.stage.startFire()")
        for i,t in enumerate([700,700,800]):
            await pg.wait_for_timeout(t); await pg.screenshot(path=f'/tmp/gh{i}.png')
        # alive listening faces
        await pg.wait_for_timeout(5000)
        await pg.evaluate("window.__darbha.stage.setListening(true,{style:'rage',fear:1.4,fire:1.2,mad:1.5,charge:1})")
        await pg.evaluate("window.__darbha.stage.damage.madPts=6")
        await pg.wait_for_timeout(5000)
        for i in range(3):
            await pg.screenshot(path=f'/tmp/lf{i}.png'); await pg.wait_for_timeout(900)
        print(logs or 'ok')
        await b.close()
asyncio.run(main())
