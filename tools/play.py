import asyncio, sys, json, http.server, threading, functools
from playwright.async_api import async_playwright
ROOT='/home/claude/darbha/dist'
def serve(port):
    h=functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
    h.log_message=lambda *a:None
    s=http.server.ThreadingHTTPServer(('127.0.0.1',port),h)
    threading.Thread(target=s.serve_forever,daemon=True).start()
async def boot(p, w=420, h=860):
    b=await p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required'])
    pg=await b.new_page(viewport={'width':w,'height':h})
    logs=[]
    pg.on('console', lambda m: logs.append(f'{m.type}: {m.text}') if m.type in ('error','warning') else None)
    pg.on('pageerror', lambda e: logs.append('PAGEERROR '+str(e)+'\n'+(e.stack or '')))
    return b,pg,logs
async def main():
    serve(8765)
    async with async_playwright() as p:
        b,pg,logs=await boot(p)
        await pg.goto('http://127.0.0.1:8765/')
        await pg.wait_for_timeout(2500)
        await pg.screenshot(path='/tmp/s0_setup.png')
        await pg.fill('#nameInput','حسام')
        await pg.click('#startBtn')
        await pg.wait_for_timeout(1500)
        await pg.screenshot(path='/tmp/s1_clean.png')
        print('\n'.join(logs[:30]) or 'no console errors')
        await b.close()
asyncio.run(main())
