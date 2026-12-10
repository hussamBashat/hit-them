import asyncio, http.server, threading, functools
from playwright.async_api import async_playwright
ROOT='/home/claude/darbha/dist'
def serve(port):
    h=functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT); h.log_message=lambda *a:None
    s=http.server.ThreadingHTTPServer(('127.0.0.1',port),h); threading.Thread(target=s.serve_forever,daemon=True).start()
async def main():
    serve(8770)
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        pg=await b.new_page(viewport={'width':420,'height':900}); logs=[]; urls=[]
        pg.on('pageerror', lambda e: logs.append('PAGEERROR '+str(e)))
        async def h(route):
            urls.append(route.request.url); await route.fulfill(status=503, body='{}', headers={'access-control-allow-origin':'*','content-type':'application/json'})
        await pg.route('http://127.0.0.1:9/**', h)
        await pg.goto('http://127.0.0.1:8770/'); await pg.wait_for_timeout(2500)
        await pg.screenshot(path='/tmp/v5_setup.png')
        await pg.fill('#nameInput','Hussam'); await pg.click('#startBtn'); await pg.wait_for_timeout(1500)
        await pg.screenshot(path='/tmp/v5_hell.png')
        print('title', await pg.title())
        await pg.click('#reviveBtn'); await pg.wait_for_timeout(3300)
        await pg.click('#freezeBtn'); await pg.wait_for_timeout(1000)
        await pg.evaluate("window.__darbha.stage.ice=0.45"); await pg.wait_for_timeout(1500)
        await pg.screenshot(path='/tmp/v5_ice1.png')
        await pg.evaluate("window.__darbha.stage.ice=0.95"); await pg.wait_for_timeout(1500)
        await pg.screenshot(path='/tmp/v5_ice2.png')
        print('btn', await pg.inner_text('#freezeBtn'), 'on', await pg.evaluate('window.__darbha.stage.freezeOn'))
        await pg.click('#freezeBtn'); await pg.wait_for_timeout(5000)
        await pg.screenshot(path='/tmp/v5_melt.png')
        print('ice after 5s', await pg.evaluate('window.__darbha.stage.ice'))
        await pg.click('#laughBtn'); await pg.wait_for_timeout(1200)
        await pg.screenshot(path='/tmp/v5_laugh.png')
        await pg.click('#menuBtn'); await pg.click('#aboutBtn'); await pg.wait_for_timeout(300)
        await pg.screenshot(path='/tmp/v5_about.png')
        print([u.split('9')[-1][:30] for u in urls[:4]])
        print(logs or 'no errors'); await b.close()
asyncio.run(main())
