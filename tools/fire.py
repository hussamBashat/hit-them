import asyncio, sys
exec(open('/home/claude/darbha/tools/play.py').read().replace('asyncio.run(main())',''))
async def run():
    async with async_playwright() as p:
        b,pg,logs=await boot(p)
        await pg.goto('http://127.0.0.1:8765/'); await pg.wait_for_timeout(1500)
        await pg.fill('#nameInput','test'); await pg.click('#startBtn'); await pg.wait_for_timeout(1200)
        await pg.evaluate("window.__darbha.stage.startFire()"); await pg.wait_for_timeout(1800)
        await pg.locator('#arena').screenshot(path='/tmp/f1.png')
        await pg.wait_for_timeout(500); await pg.locator('#arena').screenshot(path='/tmp/f2.png')
        await pg.wait_for_timeout(5000)
        # كلمة الضربة + نقر وسحب وضغط مطوّل حقيقي بالفأرة
        box=await pg.locator('#arena').bounding_box()
        cx,cy=box['x']+box['width']*.45, box['y']+box['height']*.33
        before=await pg.evaluate("window.__darbha.stage.damage.total")
        await pg.mouse.move(cx,cy); await pg.mouse.down(); await pg.mouse.up(); await pg.wait_for_timeout(160)
        await pg.locator('#arena').screenshot(path='/tmp/w.png'); await pg.wait_for_timeout(900)
        t1=await pg.evaluate("window.__darbha.stage.damage.total")
        await pg.mouse.move(cx-60,cy); await pg.mouse.down(); await pg.mouse.move(cx+60,cy,steps=3); await pg.mouse.up(); await pg.wait_for_timeout(900)
        t2=await pg.evaluate("window.__darbha.stage.damage.total")
        await pg.mouse.move(cx,cy); await pg.mouse.down(); await pg.wait_for_timeout(1500)
        await pg.locator('#arena').screenshot(path='/tmp/charge.png'); await pg.mouse.up(); await pg.wait_for_timeout(120)
        await pg.locator('#arena').screenshot(path='/tmp/power.png')
        t3=await pg.evaluate("window.__darbha.stage.damage.total")
        print('tap',t1-before,'swipe',t2-t1,'hold',t3-t2)
        audio=await pg.evaluate("(async()=>{const a=window.__darbha; return 1})()")
        print('\n'.join(l for l in logs if 'GL Driver' not in l) or 'no console errors')
        await b.close()
serve(8765); asyncio.run(run())
