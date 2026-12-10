import asyncio, http.server, threading, functools, time
from playwright.async_api import async_playwright
ROOT='/home/claude/darbha/dist'
def serve(port):
    h=functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT); h.log_message=lambda *a:None
    s=http.server.ThreadingHTTPServer(('127.0.0.1',port),h); threading.Thread(target=s.serve_forever,daemon=True).start()
async def main():
    serve(8768)
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        pg=await b.new_page(viewport={'width':420,'height':900}); logs=[]; calls=[]
        pg.on('pageerror', lambda e: logs.append('PAGEERROR '+str(e)))
        t0=time.time()
        async def handler(route):
            calls.append((round(time.time()-t0,1), route.request.url.split('127.0.0.1:9')[1][:40]))
            await route.fulfill(status=503, body='{"message":"down"}', headers={'content-type':'application/json','access-control-allow-origin':'*'})
        await pg.route('http://127.0.0.1:9/**', handler)
        await pg.goto('http://127.0.0.1:8768/'); await pg.wait_for_timeout(2500)
        await pg.fill('#nameInput','test'); await pg.click('#startBtn'); await pg.wait_for_timeout(1200)
        await pg.click('#reviveBtn'); await pg.wait_for_timeout(3300)
        for i in range(60):   # ~8 ضربات/ثانية لمدة 60 ثانية تقريباً (تسريع: 40 ضربة كل 5 ثوانٍ)
            await pg.evaluate("(()=>{const s=window.__darbha.stage;const [x,y]=s.def.zones.nose;const p=s.app.stage.toLocal({x,y},s.headGroup);s.strike(p.x,p.y,1,'punch',1)})()")
            await pg.wait_for_timeout(700)
        print('hits shown:', await pg.inner_text('#myHits'))
        q=await pg.evaluate("JSON.parse(localStorage.getItem('darbha_v3_queue')||'{}')")
        print('pending', sum(e['hits'] for e in q.get('pending',{}).values()), 'outbox', sum(e['hits'] for e in q.get('outbox',[])))
        print('requests in ~45s of play:', len(calls)); print(calls[:12])
        print(logs or 'no page errors')
        await b.close()
asyncio.run(main())
