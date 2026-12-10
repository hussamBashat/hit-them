import asyncio, http.server, threading, functools
from playwright.async_api import async_playwright
ROOT='/home/claude/darbha/dist'
def serve(port):
    h=functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT); h.log_message=lambda *a:None
    s=http.server.ThreadingHTTPServer(('127.0.0.1',port),h); threading.Thread(target=s.serve_forever,daemon=True).start()
async def main():
    serve(8771)
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        pg=await b.new_page(viewport={'width':420,'height':900}); logs=[]
        pg.on('pageerror', lambda e: logs.append(str(e)))
        await pg.goto('http://127.0.0.1:8771/'); await pg.wait_for_timeout(2500)
        await pg.fill('#nameInput','t'); await pg.click('.character-choice:nth-child(2)'); await pg.click('#startBtn'); await pg.wait_for_timeout(1500)
        print('char', await pg.evaluate('window.__darbha.stage.character'), 'dead', await pg.evaluate('window.__darbha.stage.dead'), 'curse btn hidden', await pg.evaluate("document.getElementById('curseBtn').hidden"))
        await pg.evaluate("window.__darbha.stage.setListening(true,{style:'burn',fear:1.6,fire:2,mad:1.5,charge:1})"); await pg.wait_for_timeout(6000)
        print('ambient', await pg.evaluate('window.__darbha.stage.ambient'), 'fear', await pg.evaluate('window.__darbha.stage.fearLevel'))
        await pg.screenshot(path='/tmp/abu.png'); print(logs or 'no errors'); await b.close()
asyncio.run(main())
