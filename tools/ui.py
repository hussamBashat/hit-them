import asyncio, http.server, threading, functools
from playwright.async_api import async_playwright
ROOT='/home/claude/darbha/dist'
def serve(port):
    h=functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT); h.log_message=lambda *a:None
    s=http.server.ThreadingHTTPServer(('127.0.0.1',port),h); threading.Thread(target=s.serve_forever,daemon=True).start()
async def main():
    serve(8769)
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        logs=[]
        for name,(w,h) in {'a':(420,900),'b':(390,680)}.items():
            pg=await b.new_page(viewport={'width':w,'height':h})
            pg.on('pageerror', lambda e: logs.append(str(e)))
            await pg.goto('http://127.0.0.1:8769/'); await pg.wait_for_timeout(2500)
            await pg.fill('#nameInput','Hussam'); await pg.click('#startBtn'); await pg.wait_for_timeout(1200)
            await pg.click('#reviveBtn'); await pg.wait_for_timeout(3300)
            await pg.evaluate("(()=>{const s=window.__darbha.stage;for(let i=0;i<12;i++){const [x,y]=s.def.zones.nose;const p=s.app.stage.toLocal({x,y},s.headGroup);s.strike(p.x,p.y,1,'punch',1)}})()"); await pg.wait_for_timeout(1500)
            await pg.screenshot(path=f'/tmp/ui_{name}.png')
            await pg.click('#menuBtn'); await pg.wait_for_timeout(300)
            await pg.screenshot(path=f'/tmp/ui_{name}_menu.png')
            r=await pg.evaluate("document.getElementById('stageHost').getBoundingClientRect().height")
            print(name,'arena h',r,'digits', await pg.evaluate("[...document.body.innerText.matchAll(/[٠-٩]/g)].length"))
            await pg.close()
        print(logs or 'ok'); await b.close()
asyncio.run(main())
