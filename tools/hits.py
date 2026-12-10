import asyncio, sys, importlib.util
from playwright.async_api import async_playwright
spec=importlib.util.spec_from_file_location('play','/home/claude/darbha/tools/play.py')
src=open('/home/claude/darbha/tools/play.py').read().replace('asyncio.run(main())','')
exec(src)
JS_HIT="""([zone,power,kind])=>{const s=window.__darbha.stage;const [x,y]=s.def.zones[zone]||[300,800];
const p=s.app.stage.toLocal({x,y},zone in s.def.zones?s.headGroup:s.torso);return !!s.strike(p.x,p.y,power,kind||'punch',1)}"""
async def run(char):
    async with async_playwright() as p:
        b,pg,logs=await boot(p)
        await pg.goto('http://127.0.0.1:8765/')
        await pg.wait_for_timeout(1500)
        await pg.fill('#nameInput','حسام')
        await pg.click(f'[data-character="{char}"]')
        await pg.click('#startBtn'); await pg.wait_for_timeout(1200)
        arena=pg.locator('#arena')
        async def shot(n): await arena.screenshot(path=f'/tmp/{char}_{n}.png')
        await shot('0')
        print('hit', await pg.evaluate(JS_HIT,['cheekL',1,None])); await pg.wait_for_timeout(90); await shot('1_first')
        await pg.wait_for_timeout(700)
        for i,z in enumerate(['eyeL','nose','mouth','cheekR','forehead','eyeR','mouth','chin']*2):
            await pg.evaluate(JS_HIT,[z,1,None]); await pg.wait_for_timeout(110)
        await pg.wait_for_timeout(900); await shot('2_some')
        await pg.evaluate(JS_HIT,['mouth',3,None]); await pg.wait_for_timeout(260); await shot('3_teeth')
        await pg.wait_for_timeout(300)
        await pg.evaluate("window.__darbha.stage.startDizzy()"); await pg.wait_for_timeout(900); await shot('4_dizzy')
        await pg.wait_for_timeout(5000)
        for i in range(140):
            z=['eyeL','nose','mouth','cheekR','forehead','eyeR','cheekL','chin','crown','earR'][i%10]
            await pg.evaluate(JS_HIT,[z,2 if i%9==0 else 1,None])
            if i%5==0: await pg.evaluate(JS_HIT,['belly',1,None])
            await pg.wait_for_timeout(20)
        await pg.wait_for_timeout(7000); await shot('5_wreck')
        dis=await pg.is_disabled('#curseBtn'); print('curse disabled',dis)
        await pg.click('#curseBtn'); await pg.wait_for_timeout(2200); await shot('6_fire')
        await pg.wait_for_timeout(5000); await shot('7_after')
        await pg.click('#healBtn'); await pg.wait_for_timeout(2200); await shot('8_clean')
        print(await pg.evaluate("JSON.stringify(window.__darbha.stage.damage)"))
        print(await pg.inner_text('#myHits'), await pg.inner_text('#teethCount'))
        await pg.reload(); await pg.wait_for_timeout(2500); await shot('9_reload')
        await pg.click('[data-tab="stats"]'); await pg.wait_for_timeout(700); await pg.screenshot(path=f'/tmp/{char}_stats.png')
        print('\n'.join(l for l in logs if 'GPU stall' not in l) or 'no console errors')
        await b.close()
serve(8765)
asyncio.run(run(sys.argv[1]))
