import asyncio
exec(open('/home/claude/darbha/tools/play.py').read().replace('asyncio.run(main())',''))
async def run():
    async with async_playwright() as p:
        b,pg,logs=await boot(p)
        await pg.goto('http://127.0.0.1:8765/'); await pg.wait_for_timeout(3000)
        await pg.fill('#nameInput','test'); await pg.click('#startBtn'); await pg.wait_for_timeout(1500)
        for i in range(5):
            await pg.evaluate("(()=>{const s=window.__darbha.stage;const [x,y]=s.def.zones.nose;const p=s.app.stage.toLocal({x,y},s.headGroup);s.strike(p.x,p.y,1,'punch',1)})()"); await pg.wait_for_timeout(120)
        print('hits shown:', await pg.inner_text('#myHits'), '| queue:', await pg.evaluate("localStorage.getItem('darbha_v3_queue')"))
        await pg.click('[data-tab="stats"]'); await pg.wait_for_timeout(1500)
        print('conn:', await pg.inner_text('#connState'))
        print('\n'.join(l[:140] for l in logs if 'GL Driver' not in l)[:700])
        await b.close()
serve(8765); asyncio.run(run())
