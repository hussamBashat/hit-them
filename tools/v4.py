import asyncio, sys
sys.path.insert(0,'/home/claude/darbha/tools')
from playwright.async_api import async_playwright
import http.server, threading, functools
ROOT='/home/claude/darbha/dist'
def serve(port):
    h=functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT); h.log_message=lambda *a:None
    s=http.server.ThreadingHTTPServer(('127.0.0.1',port),h); threading.Thread(target=s.serve_forever,daemon=True).start()
async def main():
    serve(8766)
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required'])
        pg=await b.new_page(viewport={'width':420,'height':900})
        logs=[]
        pg.on('console', lambda m: logs.append(f'{m.type}: {m.text}') if m.type in ('error','warning') else None)
        pg.on('pageerror', lambda e: logs.append('PAGEERROR '+str(e)+'\n'+(e.stack or '')))
        await pg.goto('http://127.0.0.1:8766/'); await pg.wait_for_timeout(2500)
        await pg.fill('#nameInput','حسام'); await pg.click('#startBtn'); await pg.wait_for_timeout(1500)
        await pg.screenshot(path='/tmp/v4_1_grave.png')
        print('dead', await pg.evaluate('window.__darbha.stage.dead'), 'songbtn', await pg.inner_text('#songBtn'))
        await pg.click('#songBtn'); await pg.wait_for_timeout(1500)
        print('listening@1.5s', await pg.evaluate('window.__darbha.stage.listening'))
        await pg.wait_for_timeout(4500)
        print('listening@6s', await pg.evaluate('window.__darbha.stage.listening'), await pg.inner_text('#songInfo'))
        await pg.screenshot(path='/tmp/v4_2_graveburn.png')
        await pg.wait_for_timeout(5000)
        await pg.screenshot(path='/tmp/v4_2b_graveburn.png')
        await pg.click('#peeBtn'); await pg.wait_for_timeout(1800)
        await pg.screenshot(path='/tmp/v4_3_pee.png')
        await pg.wait_for_timeout(4500)
        await pg.click('#reviveBtn'); await pg.wait_for_timeout(900)
        await pg.screenshot(path='/tmp/v4_4_rise.png')
        await pg.wait_for_timeout(2600)
        await pg.screenshot(path='/tmp/v4_5_alive_listen.png')
        print('after revive dead', await pg.evaluate('window.__darbha.stage.dead'), 'fear', await pg.evaluate('window.__darbha.stage.fearLevel'))
        # neck hits
        await pg.evaluate('''()=>{const s=window.__darbha.stage;const n=s.def.neck;
          for(let i=0;i<14;i++){const g=s.torso.toGlobal({x:(n.baseL[0]+n.baseR[0])/2+(Math.random()-.5)*50,y:s.def.pivot[1]+40+Math.random()*70});s.strike(g.x,g.y,i%4==0?2:1,'punch')}}''')
        await pg.wait_for_timeout(2200)
        print('neck count', await pg.evaluate('window.__darbha.stage.damage.neck'))
        await pg.screenshot(path='/tmp/v4_6_neck.png')
        # curse
        await pg.evaluate("window.__darbha.stage.startFire()"); await pg.wait_for_timeout(1300)
        await pg.screenshot(path='/tmp/v4_7_ghost.png')
        await pg.wait_for_timeout(5500)
        await pg.click('#songStopBtn'); await pg.wait_for_timeout(500)
        await pg.click('#laughBtn'); await pg.wait_for_timeout(1500)
        await pg.screenshot(path='/tmp/v4_8_laugh.png')
        await pg.wait_for_timeout(4500)
        await pg.click('#freezeBtn'); await pg.wait_for_timeout(2800)
        await pg.screenshot(path='/tmp/v4_9_freeze.png')
        await pg.wait_for_timeout(5500)
        await pg.click('#healBtn'); await pg.wait_for_timeout(700)
        await pg.screenshot(path='/tmp/v4_10_bucket.png')
        await pg.wait_for_timeout(1200)
        await pg.screenshot(path='/tmp/v4_11_wet.png')
        print('\n'.join(logs[:30]) or 'no console errors')
        await b.close()
asyncio.run(main())
