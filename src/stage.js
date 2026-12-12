// المشهد التفاعلي: الشخصية، الضربات، ردود الفعل، الدوار، الحريق
import 'pixi.js/unsafe-eval';
import { Application, Container, Graphics, Sprite, Texture, DisplacementFilter } from 'pixi.js';
import { IMG } from 'virtual:assets';
import { RIG } from './rigdata.js';
import { DamageLayer } from './damage.js';
import { SoftMesh } from './softmesh.js';
import { drawEyes, drawMouth, swellOf, MAX_TEETH } from './face.js';
import { buildTextures, Particles, comicWord } from './fx.js';
import { Spring, makeCanvas, loadImage, rand, irand, pick, clamp, TAU } from './util.js';

const PAD = 56;
const BODY_PAD = 24;
const FIRE_SECONDS = 5.2;
const WORDS = {
  1: ['طاخ!', 'طق!', 'بوم!', 'دب!', 'خذ!'],
  2: ['طاااخ!', 'بااام!', 'يا ساتر!', 'ضربة قاضية!', 'كراااك!'],
  slap: ['كف!', 'طراق!', 'سطل!', 'صفعة!'],
  body: ['أوف!', 'دبّ!', 'بف!', 'إخخ!'],
};

export const emptyDamage = () => ({ zones: {}, teethLost: 0, burns: 0, total: 0, body: 0, neck: 0, songs: 0, madPts: 0, mol: 0, molHits: 0, molEaten: 0, gold: 0, goldEaten: 0, hits: 0, ach: [] });
const WATER = 0xfff4cf, PEE = 0xfff29a;
const DEFAULT_SONG = { style: 'tremble', fear: 1, fire: 1, mad: 1, charge: 1 };
const easeOut = (u) => 1 - (1 - u) ** 3;
const rgb = (r, g, b) => (clamp(Math.round(r), 0, 255) << 16) | (clamp(Math.round(g), 0, 255) << 8) | clamp(Math.round(b), 0, 255);

function layerCanvas(img, pad) {
  const c = makeCanvas(img.width + pad * 2, img.height + pad * 2);
  return c;
}

/** يستخلص خطوط الحبر لتبقى حادة فوق الكدمات */
function extractInk(img, pad, w, h) {
  const c = makeCanvas(w, h);
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, pad, pad);
  const data = x.getImageData(0, 0, w, h);
  const d = data.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
    d[i + 3] = lum < 62 ? d[i + 3] : lum < 100 ? d[i + 3] * (1 - (lum - 62) / 38) : 0;
  }
  const alphaSrc = makeCanvas(w, h).getContext('2d', { willReadFrequently: true });
  alphaSrc.drawImage(img, pad, pad);
  const alpha = alphaSrc.getImageData(0, 0, w, h).data;
  x.putImageData(data, 0, 0);
  return { ink: c, alpha };
}

export class Stage {
  constructor(host, audio, hooks) {
    this.host = host;
    this.audio = audio;
    this.hooks = hooks; // {onHit, onTooth, onChange, onDizzy, onFireEnd}
    this.time = 0;
    this.images = {};
    this.dizzy = 0;
    this.stun = 0;
    this.fire = 0;
    this.smolder = 0;
    this.hitStop = 0;
    this.shake = 0;
    this.listening = false;   // يسمع أغنية الآن
    this.fearLevel = 0;       // خوف متصاعد 0..1
    this.listenT = 0;
    this.ambient = 0;         // نار تحضيرية صغيرة 0..1
    this.twitchIn = 1;
    this.wailIn = 2;
    this.lastAmb = 0;
    this.song = null;
    this.dead = false; this.rise = 0; this.peeing = false; this.fireOut = 0;
    this.laughT = 0; this.laughBeat = 0; this.eating = false; this.idleT = 0; this.nextWhine = 90; this.haptics = true;
    this.freezeOn = false; this.ice = 0; this.iceDrawn = 0; this.coldK = 0; this.chatterIn = 0; this.moanIn = 3;
    this.wet = 0; this.shiverT = 0;
    this.off = { hx: 0, hy: 0, ha: 0, bx: 0, ba: 0 };
    this.expression = { eyes: 'idle', mouth: 'idle', t: 0 };
    this.nextBlink = 2;
    this.combo = 0;
    this.comboT = 0;
    this.timers = [];
    this.character = null;
    this.damage = emptyDamage();
    this.ready = false;
    this.paused = false;
    this.calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  async init() {
    this.app = new Application();
    await this.app.init({
      resizeTo: this.host,
      backgroundAlpha: 0,
      antialias: true,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      preference: 'webgl',
    });
    this.host.appendChild(this.app.canvas);
    this.tex = buildTextures();

    this.world = new Container();
    this.app.stage.addChild(this.world);
    this.floorFx = new Container();
    this.glowBack = new Sprite(this.tex.soft);
    this.glowBack.anchor.set(0.5);
    this.glowBack.tint = 0xff6a00;
    this.glowBack.blendMode = 'add';
    this.glowBack.alpha = 0;
    this.backFire = new Particles();
    this.rig = new Container();
    // ألسنة لهب كرتونية خلف الشخصية وأمامها وفوق الشعر، وتعتيم للخلفية
    this.night = new Graphics();
    this.night.alpha = 0;
    this.flamesBack = new Graphics();
    this.flamesFront = new Graphics();
    this.frontFx = new Particles();
    this.flash = new Graphics();
    this.flash.alpha = 0;
    this.chargeRing = new Graphics();
    this.graveHost = new Container();
    this.riseMask = new Graphics();
    this.frost = new Graphics();
    this.frost.alpha = 0;
    this.hell = new Container();
    this.hellK = 0;
    this.world.addChild(this.hell, this.night, this.glowBack, this.flamesBack, this.backFire.view, this.floorFx, this.rig, this.graveHost, this.flamesFront, this.frontFx.view, this.frost, this.chargeRing, this.flash);

    // خريطة إزاحة لتأثير حرارة الهواء
    const nc = makeCanvas(256, 256);
    const nx = nc.getContext('2d');
    nx.fillStyle = 'rgb(128,128,128)'; nx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 260; i++) {
      const x = rand(20, 236), y = rand(20, 236), r = rand(8, 20);
      const g = nx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${irand(60, 200)},${irand(60, 200)},128,.8)`); g.addColorStop(1, 'rgba(128,128,128,0)');
      nx.fillStyle = g; nx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const noiseTex = Texture.from(nc);
    noiseTex.source.addressMode = 'repeat';
    this.noise = new Sprite(noiseTex);
    this.noise.renderable = false;
    this.world.addChild(this.noise);
    this.heat = new DisplacementFilter({ sprite: this.noise, scale: 12 });

    this.bindInput();
    this.app.ticker.add((t) => this.tick(Math.min(0.05, t.deltaMS / 1000)));
    this.app.renderer.on('resize', () => this.layout());
    new ResizeObserver(() => { this.app.resize(); this.layout(); }).observe(this.host);
  }

  async loadCharacterImages(id) {
    if (!this.images[id]) {
      const [head, body] = await Promise.all([loadImage(IMG[`${id}_head`]), loadImage(IMG[`${id}_body`])]);
      this.images[id] = { head, body };
    }
    return this.images[id];
  }

  /** يبني الشخصية ويستعيد آثار الضرب المحفوظة */
  async setCharacter(id, damage, saved, opts = {}) {
    const token = (this.buildToken = (this.buildToken || 0) + 1);
    this.ready = false;
    const rig = RIG[id];
    const img = await this.loadCharacterImages(id);
    if (token !== this.buildToken) return;
    this.stopEffects();
    for (const child of this.rig.removeChildren()) child.destroy({ children: true });
    this.floorFx.removeChildren().forEach((c) => c.destroy());

    this.character = id;
    this.def = rig;
    this.dead = !!(rig.curse && opts.dead);
    this.rise = 0;
    this.song = null;
    this.damage = { ...emptyDamage(), ...damage, zones: { ...(damage?.zones || {}) } };

    // الرأس
    this.headCanvas = layerCanvas(img.head, PAD);
    this.headCtx = this.headCanvas.getContext('2d');
    const hw = this.headCanvas.width, hh = this.headCanvas.height;
    this.headOrigin = [rig.head[0] - PAD, rig.head[1] - PAD];
    this.headImg = img.head;
    const hi = extractInk(img.head, PAD, hw, hh);
    this.headInk = hi.ink;
    this.headAlpha = hi.alpha;
    this.headLayer = new DamageLayer(hw, hh, ...this.headOrigin);
    this.headLayer.mask = (x, y) => this.alphaAt(this.headAlpha, this.headCanvas, this.headOrigin, x, y);

    // الجسم
    this.bodyCanvas = layerCanvas(img.body, BODY_PAD);
    const mkSpecs = (w, h, n) => Array.from({ length: n }, () => ({ x: rand(0, w), y: rand(0, h), a: rand(0, TAU), l: rand(10, 46) }));
    this.iceSpecsHead = mkSpecs(this.headCanvas.width, this.headCanvas.height, 320);
    this.iceSpecsBody = mkSpecs(this.bodyCanvas.width, this.bodyCanvas.height, 420);
    this.bodyCtx = this.bodyCanvas.getContext('2d');
    const bw = this.bodyCanvas.width, bh = this.bodyCanvas.height;
    this.bodyOrigin = [rig.body[0] - BODY_PAD, rig.body[1] - BODY_PAD];
    this.bodyImg = img.body;
    const bi = extractInk(img.body, BODY_PAD, bw, bh);
    this.bodyInk = bi.ink;
    this.bodyAlpha = bi.alpha;
    this.bodyLayer = new DamageLayer(bw, bh, ...this.bodyOrigin);
    this.bodyLayer.mask = (x, y) => this.alphaAt(this.bodyAlpha, this.bodyCanvas, this.bodyOrigin, x, y);

    // الرقبة: طبقة آثار خاصة تُقصّ على شكل الرقبة كل إطار
    const nk = rig.neck;
    const nx0 = Math.floor(Math.min(nk.baseL[0], nk.topL[0], nk.apple[0][0]) - 36);
    const nx1 = Math.ceil(Math.max(nk.baseR[0], nk.topR[0]) + 36);
    const ny0 = Math.floor(Math.min(nk.topL[1], nk.topR[1]) - 60);
    const ny1 = Math.ceil(Math.max(nk.baseL[1], nk.baseR[1]) + 4);
    this.neckOrigin = [nx0, ny0];
    this.neckCanvas = makeCanvas(nx1 - nx0, ny1 - ny0);
    this.neckCtx = this.neckCanvas.getContext('2d');
    this.neckLayer = new DamageLayer(nx1 - nx0, ny1 - ny0, nx0, ny0);
    this.neckLayer.mask = (x, y) => x >= nx0 && x < nx1 && y >= ny0 && y < ny1;

    if (saved?.head) {
      await Promise.all([
        this.headLayer.restore(saved.head, loadImage), this.bodyLayer.restore(saved.body, loadImage),
        this.neckLayer.restore(saved.neck, loadImage),
      ]);
    } else if (this.damage.total || this.damage.body || this.damage.burns) {
      this.replayDamage();
    }
    if (token !== this.buildToken) return;

    this.composeHead();
    this.composeBody();
    this.headMesh = new SoftMesh(this.headCanvas, 26, 26, { stiffness: 260, damping: 10 });
    this.bodyMesh = new SoftMesh(this.bodyCanvas, 24, 20, { stiffness: 220, damping: 11 });
    this.headMesh.mesh.position.set(...this.headOrigin);
    this.bodyMesh.mesh.position.set(...this.bodyOrigin);

    const [W, H] = rig.size;
    this.torso = new Container();
    this.torso.pivot.set(W / 2, H);
    this.torso.position.set(W / 2, H);
    this.neck = new Graphics();
    this.neckSprite = new Sprite(Texture.from(this.neckCanvas));
    this.neckSprite.position.set(...this.neckOrigin);
    this.neckSprite.visible = false;
    this.headGroup = new Container();
    this.headGroup.pivot.set(...rig.pivot);
    this.headGroup.position.set(...rig.pivot);
    this.orbitBack = new Container();
    this.orbitFront = new Container();
    this.iceGfx = new Graphics();
    this.headGroup.addChild(this.headMesh.mesh, this.iceGfx);
    this.torso.addChild(this.bodyMesh.mesh, this.orbitBack, this.neck, this.neckSprite, this.headGroup, this.orbitFront);
    this.rig.addChild(this.torso);

    this.orbiters = [];
    for (let i = 0; i < 7; i++) {
      const s = new Sprite(i % 3 === 0 ? this.tex.bird : this.tex.star);
      s.anchor.set(0.5);
      s.visible = false;
      this.orbitFront.addChild(s);
      this.orbiters.push({ s, a: (i / 7) * TAU, bird: i % 3 === 0 });
    }

    this.springs = {
      hx: new Spring(190, 11), hy: new Spring(230, 12), ha: new Spring(150, 8),
      hs: new Spring(420, 16), skew: new Spring(200, 10),
      ba: new Spring(120, 9), bx: new Spring(150, 11), bs: new Spring(300, 14),
    };

    this.points = this.samplePoints();
    this.applyBulges();
    for (let i = 0; i < Math.min(this.damage.teethLost, 10); i++) this.floorTooth();
    this.expression = { eyes: 'idle', mouth: 'idle', t: 0 };
    this.faceDirty = true;
    this.buildGrave();
    this.ready = true;
    this.layout();
  }

  /** إعادة رسم الآثار من الأعداد المحفوظة (عند فتح اللعبة من جهاز آخر) */
  replayDamage() {
    const z = this.def.zones;
    for (const [name, count] of Object.entries(this.damage.zones)) {
      if (!z[name]) continue;
      const [x, y] = z[name];
      for (let i = 1; i <= Math.min(count, 70); i++) this.paintHead(name, x + rand(-16, 16), y + rand(-14, 14), 1, i, true);
    }
    for (let i = 0; i < Math.min(this.damage.body, 90); i++) this.paintBody(rand(130, 520), rand(this.def.body[1] + 130, this.def.size[1] - 40), 1, i + 1);
    const nk = this.def.neck;
    for (let i = 0; i < Math.min(this.damage.neck || 0, 60); i++) this.paintNeck(rand(nk.baseL[0] + 8, nk.baseR[0] - 8), rand(this.def.pivot[1] + 20, nk.baseL[1] - 14), 1, i + 1);
    for (let i = 0; i < Math.min(this.damage.burns, 12); i++) this.scorch(0.8);
    for (let i = 0; i < 60; i++) { this.headLayer.update(0.2); this.bodyLayer.update(0.2); this.neckLayer.update(0.2); }
  }

  layout() {
    if (!this.def || !this.app) return;
    const { width, height } = this.app.screen;
    if (!width || !height) return;
    const [W, H] = this.def.size;
    const top = 62;
    const scale = Math.min((height - top) / H, width / (W * 0.98));
    this.scale = scale;
    this.rig.scale.set(scale);
    this.rig.position.set((width - W * scale) / 2, height - H * scale);
    this.rigY = height - H * scale;
    this.rigDrop = H * scale * 0.95;
    this.layoutGrave();
    this.layoutHell();
    this.layoutFrost(width, height);
    this.frontFx.floor = height - 16;
    this.glowBack.position.set(width / 2, height * 0.6);
    this.glowBack.width = width * 1.7;
    this.glowBack.height = height * 1.5;
    this.noise.position.set(0, 0);
    this.noise.width = 256; this.noise.height = 256;
    this.night.clear().rect(-40, -40, width + 80, height + 80).fill(0x1c0503);
    this.flash.clear().rect(-40, -40, width + 80, height + 80).fill(0xfff3d6);
    this.floorFx.children.forEach((t) => { t.x = clamp(t.x, 10, width - 10); t.y = height - t.floorOff; });
  }

  alphaAt(alpha, canvas, origin, x, y) {
    const px = Math.round(x - origin[0]), py = Math.round(y - origin[1]);
    if (px < 0 || py < 0 || px >= canvas.width || py >= canvas.height) return false;
    return alpha[(py * canvas.width + px) * 4 + 3] > 60;
  }

  samplePoints() {
    const take = (alpha, canvas, origin, n) => {
      const out = [];
      let guard = 0;
      while (out.length < n && guard++ < n * 30) {
        const x = origin[0] + rand(0, canvas.width), y = origin[1] + rand(0, canvas.height);
        if (this.alphaAt(alpha, canvas, origin, x, y)) out.push([x, y]);
      }
      return out;
    };
    return {
      head: take(this.headAlpha, this.headCanvas, this.headOrigin, 160),
      body: take(this.bodyAlpha, this.bodyCanvas, this.bodyOrigin, 220),
    };
  }

  // ───────────────────────── الإدخال ─────────────────────────
  bindInput() {
    const cv = this.app.canvas;
    cv.style.touchAction = 'none';
    const pos = (e) => {
      const r = cv.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    cv.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (!this.ready || this.paused) return;
      this.audio.unlock();
      cv.setPointerCapture?.(e.pointerId);
      const p = pos(e);
      // إصبع ثانٍ: تُنفّذ ضربة الإصبع الأول فوراً حتى لا تضيع عند النقر السريع بإصبعين
      if (this.press && !this.press.done && !this.press.moved) this.strike(this.press.x, this.press.y, 1, 'punch');
      this.press = { ...p, sx: p.x, sy: p.y, t: performance.now(), id: e.pointerId, charge: 0, done: false };
    });
    cv.addEventListener('pointermove', (e) => {
      const pr = this.press;
      if (!pr || pr.id !== e.pointerId) return;
      const p = pos(e);
      pr.x = p.x; pr.y = p.y;
      const dx = p.x - pr.sx, dy = p.y - pr.sy;
      // السحب السريع = كف
      if (!pr.done && Math.hypot(dx, dy) > 46 && performance.now() - pr.t < 320) {
        pr.done = true;
        this.strike(p.x - dx / 2, p.y - dy / 2, 1.4, 'slap', Math.sign(dx) || 1);
      } else if (Math.hypot(dx, dy) > 30) pr.moved = true;
    });
    const end = (e) => {
      const pr = this.press;
      if (!pr || pr.id !== e.pointerId) return;
      this.press = null;
      this.chargeRing.clear();
      // إيماءة واحدة = ضربة واحدة: نقرة = لكمة، ضغط مطوّل = ضربة قوية
      if (e.type !== 'pointerup' || pr.done) return;
      const power = pr.moved || pr.charge < 0.5 ? 1 : pr.charge >= 1 ? 3 : 2;
      this.strike(pr.x, pr.y, power, 'punch');
    };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** يحدد الجزء المصاب من إحداثيات الشاشة */
  locate(x, y) {
    const global = { x, y };
    const h = this.headGroup.toLocal(global, this.app.stage);
    if (this.alphaAt(this.headAlpha, this.headCanvas, this.headOrigin, h.x, h.y)) {
      let best = null, score = 1e9;
      for (const [name, [zx, zy, r]] of Object.entries(this.def.zones)) {
        const s = Math.hypot(h.x - zx, h.y - zy) / r;
        if (s < score) { score = s; best = name; }
      }
      return { part: 'head', zone: best, x: h.x, y: h.y };
    }
    const b = this.torso.toLocal(global, this.app.stage);
    const n = this.def.neck;
    if (b.x > n.baseL[0] - 12 && b.x < n.baseR[0] + 12 && b.y > this.def.pivot[1] - 20 && b.y <= n.baseL[1]) return { part: 'neck', zone: 'neck', x: b.x, y: b.y };
    if (this.alphaAt(this.bodyAlpha, this.bodyCanvas, this.bodyOrigin, b.x, b.y)) {
      const W = this.def.size[0];
      const zone = b.x < W * 0.17 ? 'armL' : b.x > W * 0.8 ? 'armR' : b.y < this.def.body[1] + 260 ? 'chest' : 'belly';
      return { part: 'body', zone, x: b.x, y: b.y };
    }
    return null;
  }

  // ───────────────────────── الضربة ─────────────────────────
  strike(x, y, power, kind, slapDir) {
    if (!this.ready) return null;
    if (this.dead) return this.hitGrave(x, y);
    const hit = this.locate(x, y);
    const width = this.app.screen.width;
    const dir = kind === 'slap' ? slapDir : x < width / 2 ? 1 : -1; // اتجاه دفع الرأس

    if (hit && this.ice > 0.3) { // الجليد يتكسّر عند الضرب
      this.audio.any(['crack0', 'crack1', 'crack2'], { vol: 0.5 + this.ice * 0.4, rate: 1.5 });
      for (let i = 0; i < 4 + Math.round(this.ice * 8); i++) this.frontFx.add(this.tex.star, { x, y, vx: rand(-260, 260), vy: rand(-320, -40), g: 1100, rot: rand(-3, 3), spin: rand(-9, 9), life: 0.8, from: rand(0.12, 0.28) * (this.scale || 1), to: 0.04, tint: 0xd6f0ff, alpha: 0.95 });
    }
    if (!hit) {
      this.audio.any(['whoosh0', 'whoosh1', 'whoosh2'], { vol: 0.8 });
      this.swing(x, y, dir, kind, 0.8, true);
      return null;
    }

    // سلسلة ضربات
    this.combo = this.comboT > 0 ? this.combo + 1 : 1;
    this.comboT = 0.85;
    let p = power;
    if (p < 2 && this.combo % 12 === 0) p = 2;

    this.swing(x, y, dir, kind, p);
    const strong = p >= 2;
    if (kind === 'slap') this.audio.slap(); else this.audio.punch(p);
    if (strong) this.audio.any(['whoosh0', 'whoosh1'], { vol: 0.7 });

    this.impactFx(x, y, p, kind, hit.part);
    const rate = this.def.voiceRate;

    if (hit.part === 'head') this.reactHead(hit, p, kind, dir);
    else this.reactBody(hit, p, kind, dir);

    if (this.fire > 0) this.audio.voice(['scream', 'pain3'], rate);
    else if (strong) this.audio.voice(['pain2', 'pain3', 'scream'], rate, { force: true, vol: 0.95 });
    else if (hit.part !== 'head') this.audio.voice(['oof', 'gasp'], rate);
    else if (this.combo > 1 || Math.random() < 0.8) this.audio.voice(['pain0', 'pain1', 'oof', 'pain2'], rate);

    this.hitStop = strong ? 0.085 : 0.025;
    this.shake = Math.max(this.shake, strong ? 16 : 4 + p * 2);
    if (strong) this.flash.alpha = 0.4;
    this.buzz(strong ? [30, 20, 50] : 15);
    this.idleT = 0; this.nextWhine = 90;

    this.hooks.onHit({ part: hit.part, zone: hit.zone, power: p, kind, combo: this.combo });
    return hit;
  }

  reactHead(hit, p, kind, dir) {
    const S = this.springs, d = this.damage, zone = hit.zone;
    d.zones[zone] = (d.zones[zone] || 0) + 1;
    d.total++;
    const k = kind === 'slap' ? 1.25 : p >= 2 ? 1.9 : 1;
    const [cx] = this.def.center;
    const side = hit.x < cx ? 1 : -1;
    const push = kind === 'slap' ? dir : side;

    if (zone === 'chin') { // ضربة صاعدة: الرقبة تتمطط
      S.hy.kick(-900 * k); S.ha.kick(push * 1.6 * k); S.hs.kick(-1.2);
    } else if (zone === 'forehead' || zone === 'crown') {
      S.hy.kick(520 * k); S.hs.kick(-2.2 * k); S.ha.kick(push * 1.4 * k);
    } else if (zone === 'nose' || zone === 'mouth') {
      S.hx.kick(push * 260 * k); S.hy.kick(-330 * k); S.hs.kick(-2.6 * k); S.ha.kick(push * 2 * k);
    } else {
      S.hx.kick(push * 620 * k); S.hy.kick(-90 * k); S.ha.kick(push * 3.6 * k); S.skew.kick(push * 1.5 * k);
    }
    S.ba.kick(push * 0.22 * k);
    S.bs.kick(-0.25 * k);

    // انبعاج الجلد مكان الضربة
    const [ox, oy] = this.headOrigin;
    const fx = (zone === 'chin' ? 0 : push) * 520 * k;
    const fy = zone === 'chin' ? -620 * k : zone === 'forehead' || zone === 'crown' ? 420 * k : 60;
    this.headMesh.poke(hit.x - ox, hit.y - oy, 150, fx, fy, 520 * k);

    this.paintHead(zone, hit.x, hit.y, p, d.zones[zone]);

    // سقوط الأسنان
    const mouthy = zone === 'mouth' || zone === 'chin';
    let knock = 0;
    if (p >= 3 && (mouthy || zone === 'nose')) knock = 2 + irand(0, 1);
    else if (p >= 2 && (mouthy || zone === 'nose' || zone === 'cheekL' || zone === 'cheekR')) knock = mouthy ? irand(1, 2) : 1;
    else if (mouthy && d.zones[zone] % 7 === 0) knock = 1;
    if (p >= 2 && mouthy) d.zones.mouth = (d.zones.mouth || 0) + 3;
    if (knock) this.knockTeeth(knock, push);

    this.applyBulges();
    const strong = p >= 2;
    if (!this.busy()) {
      this.setExpression(
        strong ? (Math.random() < 0.5 ? 'wide' : 'squint') : 'squint',
        strong || mouthy ? 'ouch' : pick(['ouch', 'oof', 'grit']),
        strong ? 0.75 : 0.38,
      );
    }
    this.stun += strong ? 40 : 7;
    if (this.stun >= 100 && !this.busy()) this.startDizzy();
    this.faceDirty = true;
  }

  paintHead(zone, x, y, p, count, silent) {
    const L = this.headLayer;
    L.redness(x, y, p);
    if (count >= 2) L.bruise(x, y, count);
    if (p >= 2) { L.bruise(x, y, count + 8); L.bruise(x, y, count + 4); }
    if (count % 4 === 0 || (p >= 2 && Math.random() < 0.8)) L.cut(x + rand(-12, 12), y + rand(-10, 10));
    if (count % 13 === 0) L.stitches(x + rand(-20, 20), y + rand(-16, 16));
    if (count % 6 === 0) L.lump(x + rand(-8, 8), y + rand(-8, 8), 14 + swellOf(count) * 6);
    if (p >= 2 || count % 5 === 0) {
      const bx = x + rand(-10, 10), by = y + rand(-8, 8);
      L.splatter(bx, by, rand(4, 8) * (p >= 2 ? 1.5 : 1));
      L.drip(bx, by + 3);
    }
    if (zone === 'nose' && count >= 2) {
      const [a, b] = this.def.nostril;
      L.drip(a[0], a[1], rand(3.4, 5));
      if (count >= 4 || p >= 2) L.drip(b[0], b[1], rand(3, 4.6));
    }
    if (zone === 'mouth' && (count >= 3 || p >= 2)) L.drip(this.def.mouth.c[0] + rand(-26, 26), this.def.mouth.c[1] + 14);
    if (!silent) this.faceDirty = true;
  }

  paintNeck(x, y, p, count) {
    const L = this.neckLayer;
    L.redness(x, y, p);
    L.bruise(x, y, count);
    if (count >= 3 || p >= 2) L.bruise(x + rand(-8, 8), y + rand(-8, 8), count + 6);
    if (count % 3 === 0 || p >= 2) L.cut(x + rand(-14, 14), y + rand(-10, 10), rand(10, 22));
    if (count % 9 === 0) L.stitches(x + rand(-12, 12), y + rand(-10, 10));
    if (count % 4 === 0 || p >= 2) {
      const bx = x + rand(-12, 12), by = y + rand(-8, 8);
      L.splatter(bx, by, rand(3, 6) * (p >= 2 ? 1.4 : 1));
      L.drip(bx, by + 2, rand(2, 3.4));
    }
    this.neckSprite.visible = true;
  }

  paintBody(x, y, p, count) {
    const L = this.bodyLayer;
    L.dirtPrint(x, y, rand(-0.9, 0.9));
    if (count % 6 === 0 || p >= 2) L.tear(x + rand(-24, 24), y + rand(-20, 20), rand(15, 26) * (p >= 2 ? 1.4 : 1));
    if (count % 9 === 0 || p >= 3) { L.splatter(x + rand(-30, 30), y + rand(-30, 10), rand(7, 13)); L.drip(x + rand(-20, 20), y, rand(3, 5)); }
    // دم ينزل من الوجه على القميص
    if (this.damage.total > 8 && count % 3 === 0) {
      const cx = (this.def.neck.baseL[0] + this.def.neck.baseR[0]) / 2;
      const cy = this.def.neck.baseL[1] + 45;
      L.splatter(cx + rand(-50, 50), cy + rand(0, 60), rand(3, 8));
      L.drip(cx + rand(-40, 40), cy + 20);
    }
  }

  reactBody(hit, p, kind, dir) {
    const S = this.springs, d = this.damage;
    d.body++;
    const k = p >= 2 ? 1.9 : 1;
    const side = hit.x < this.def.size[0] / 2 ? 1 : -1;
    const [ox, oy] = this.bodyOrigin;
    if (hit.part === 'neck') {
      S.hx.kick(side * 520 * k); S.ha.kick(-side * 2.4 * k); S.hy.kick(240 * k);
      d.neck = (d.neck || 0) + 1;
      this.paintNeck(hit.x, hit.y, p, d.neck);
    } else {
      this.bodyMesh.poke(hit.x - ox, hit.y - oy, 190, side * 430 * k, 120 * k, 760 * k);
      this.paintBody(hit.x, hit.y, p, d.body);
      if (hit.zone === 'belly') { S.hy.kick(880 * k); S.bs.kick(-0.9 * k); S.ha.kick(side * 1 * k); }
      else if (hit.zone === 'chest') { S.bs.kick(-0.55 * k); S.hy.kick(420 * k); S.hx.kick(-side * 200 * k); S.ba.kick(side * 0.35 * k); }
      else { S.ba.kick(side * 0.75 * k); S.bx.kick(side * 220 * k); S.ha.kick(-side * 1.6 * k); }
    }
    if (!this.busy()) {
      this.setExpression(hit.zone === 'belly' || p >= 2 ? 'wide' : 'squint', hit.part === 'neck' ? 'grit' : 'oof', 0.5);
    }
    this.stun += p >= 2 ? 18 : 2;
    if (this.stun >= 100 && !this.busy()) this.startDizzy();
    // دم يتطاير على القميص مع ضربات الرقبة
    if (hit.part === 'neck' && d.body % 4 === 0) this.bodyLayer.splatter(hit.x, this.def.body[1] + rand(80, 140), rand(5, 9));
  }

  applyBulges() {
    const [ox, oy] = this.headOrigin;
    const amps = { forehead: 8, eyeL: 5, eyeR: 5, nose: 7, cheekL: 10, cheekR: 10, mouth: 9, chin: 7, earL: 10, earR: 10, crown: 11 };
    const list = [];
    for (const [name, n] of Object.entries(this.damage.zones)) {
      const z = this.def.zones[name];
      if (!z || !n) continue;
      list.push({ x: z[0] - ox, y: z[1] - oy, r: z[2] * (0.95 + swellOf(n) * 0.06), amp: amps[name] * swellOf(n) });
    }
    this.headMesh?.setBulges(list);
  }

  setExpression(eyes, mouth, seconds) {
    this.expression = { eyes, mouth, t: seconds };
    this.faceDirty = true;
  }

  swing(x, y, dir, kind, power, miss) {
    const s = new Sprite(kind === 'slap' ? this.tex.palm : this.tex.glove);
    // مقدمة اليد عند اليسار داخل الصورة
    s.anchor.set(0.2, 0.5);
    const base = clamp(this.app.screen.width / 560, 0.55, 1.05) * (power >= 2 ? 1.3 : 0.95);
    const from = -dir; // الضربة القادمة من اليسار تدفع نحو اليمين
    s.scale.set(from < 0 ? -base : base, base);
    const sx = x + from * 220, sy = y + (kind === 'slap' ? -30 : 120);
    s.position.set(sx, sy);
    s.rotation = from * (kind === 'slap' ? -0.15 : 0.42);
    this.frontFx.view.addChild(s);
    this.timers.push({
      t: 0, dur: 0.24,
      step: (u) => {
        const k = u < 0.28 ? (u / 0.28) ** 2 : 1;
        const back = u < 0.28 ? 0 : (u - 0.28) / 0.72;
        const over = miss ? -from * 90 * back : from * 130 * back * back;
        s.position.set(sx + (x - sx) * k + over, sy + (y - sy) * k + (miss ? 0 : 50 * back * back));
        s.alpha = u < 0.55 ? 1 : 1 - (u - 0.55) / 0.45;
      },
      done: () => s.destroy(),
    });
  }

  impactFx(x, y, p, kind, part) {
    const fx = this.frontFx, T = this.tex;
    const strong = p >= 2;
    const unit = clamp(this.app.screen.width / 520, 0.65, 1.1);
    fx.add(T.burst, { x, y, rot: rand(0, TAU), life: 0.16, from: (strong ? 0.5 : 0.26) * unit, to: (strong ? 0.95 : 0.5) * unit, fade: 0.4 });
    fx.add(T.ring, { x, y, life: 0.3, from: 0.2 * unit, to: (strong ? 2.1 : 1.1) * unit, fade: 0.1 });
    const bloody = this.damage.total > 6 || strong;
    const n = strong ? 16 : 6;
    for (let i = 0; i < n; i++) {
      const a = rand(-Math.PI, 0.35), v = rand(170, strong ? 620 : 380);
      const blood = bloody && part === 'head' && i % 2 === 0;
      fx.add(blood ? T.drop : T.sweat, {
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80, g: 1250, rot: a - Math.PI / 2,
        life: rand(0.55, 1.1), from: rand(0.35, 0.75) * unit,
        onLand: blood ? (pt) => this.floorStain(pt.s.x) : undefined,
      });
    }
    if (strong) for (let i = 0; i < 6; i++) fx.add(T.star, { x, y, vx: rand(-340, 340), vy: rand(-420, -60), g: 800, spin: rand(-9, 9), life: 0.75, from: rand(0.3, 0.55) });

    // كلمة الضربة (لا نكدّسها مع النقر السريع)
    if (strong || this.time - (this.lastWord || 0) > 0.22) {
      this.lastWord = this.time;
      const set = kind === 'slap' ? WORDS.slap : part === 'body' ? WORDS.body : WORDS[strong ? 2 : 1];
      this.floatText(pick(set), x + rand(-50, 50), Math.max(70, y - rand(55, 95)), {
        size: (strong ? 54 : 34) * unit, fill: strong ? '#ff4b3e' : pick(['#ffd23f', '#fff3d6', '#ff9d3a']),
      });
    }
    if (this.combo >= 4 && this.combo % 4 === 0) this.floatText(`كومبو ×${this.combo}`, this.app.screen.width * 0.5, 92, { size: 38, fill: '#7fe3b1' });
  }

  floatText(text, x, y, style) {
    const t = comicWord(text, style);
    const half = t.width / 2;
    t.position.set(clamp(x, half, Math.max(half, this.app.screen.width - half)), y);
    t.rotation = rand(-0.18, 0.18);
    this.frontFx.view.addChild(t);
    this.timers.push({
      t: 0, dur: 0.75,
      step: (u) => {
        const pop = u < 0.18 ? 0.4 + (u / 0.18) * 0.95 : 1.35 - Math.min(0.35, (u - 0.18) * 2);
        t.scale.set(pop);
        t.y = y - u * 46;
        t.alpha = u < 0.65 ? 1 : 1 - (u - 0.65) / 0.35;
      },
      done: () => t.destroy(),
    });
  }

  floorStain(x) {
    if (this.floorFx.children.length > 70) this.floorFx.children[0].destroy();
    const s = new Sprite(this.tex.stain);
    s.anchor.set(0.5);
    s.floorOff = rand(5, 24);
    s.position.set(x, this.app.screen.height - s.floorOff);
    s.scale.set(rand(0.25, 0.65));
    this.floorFx.addChild(s);
  }

  floorTooth(x, off) {
    const s = new Sprite(this.tex.tooth);
    s.anchor.set(0.5);
    s.floorOff = off ?? rand(10, 26);
    s.position.set(x ?? rand(30, Math.max(40, this.app.screen.width - 30)), this.app.screen.height - s.floorOff);
    s.rotation = rand(0, TAU);
    s.scale.set(0.5);
    this.floorFx.addChild(s);
    const teeth = this.floorFx.children.filter((c) => c.texture === this.tex.tooth);
    if (teeth.length > 32) teeth[0].destroy();
  }

  knockTeeth(n, dir) {
    const d = this.damage;
    const real = Math.min(n, MAX_TEETH - d.teethLost);
    if (real <= 0) return;
    d.teethLost += real;
    const from = this.app.stage.toLocal({ x: this.def.mouth.c[0], y: this.def.mouth.c[1] }, this.headGroup);
    for (let i = 0; i < real; i++) {
      const off = rand(10, 26);
      this.frontFx.add(this.tex.tooth, {
        x: from.x, y: from.y, vx: dir * rand(90, 320), vy: rand(-560, -300), g: 1300, spin: rand(-16, 16),
        life: 6, from: 0.75, to: 0.75, floor: this.app.screen.height - off,
        onLand: (pt) => this.floorTooth(pt.s.x, off),
      });
      for (let j = 0; j < 5; j++) this.frontFx.add(this.tex.drop, { x: from.x, y: from.y, vx: dir * rand(40, 300), vy: rand(-420, -90), g: 1300, life: 1, from: rand(0.3, 0.6) });
    }
    this.audio.tooth();
    this.floatText(real > 1 ? 'طارت سنانه! 🦷' : 'طار سنّه! 🦷', this.app.screen.width / 2, 130, { size: 40, fill: '#fff8e8' });
    this.bodyLayer.splatter(this.def.mouth.c[0] + rand(-40, 60), this.def.body[1] + rand(90, 150), rand(6, 11));
    this.hooks.onTooth(real);
  }

  // ───────────────────────── الدوار ─────────────────────────
  startDizzy(seconds = 5) {
    this.dizzy = seconds;
    this.stun = 0;
    this.tweetIn = 0.2;
    this.audio.play('bell', { vol: 0.9 });
    this.audio.play('drunk', { vol: 0.75, rate: 0.9, delay: 0.15 });
    this.setExpression('spiral', 'dizzy', seconds);
    this.floatText('داخ! 😵‍💫', this.app.screen.width / 2, 100, { size: 52, fill: '#c9a5ff' });
    this.hooks.onDizzy(true);
  }

  // ───────────────────────── كرت اللعنة ─────────────────────────
  startFire() {
    if (!this.ready || this.fire > 0 || this.dead || !this.def.curse) return false;
    this.dizzy = 0;
    this.laughT = 0;
    this.freezeOn = false;
    this.hooks.onDizzy(false);
    this.fire = FIRE_SECONDS;
    this.damage.burns++;
    this.scorchIn = 0.5;
    this.screamIn = 0.15;
    this.audio.startFire();
    this.buzz([60, 40, 60, 40, 140]);
    this.setExpression('wide', 'ouch', FIRE_SECONDS);
    this.flash.tint = 0xff7a1a;
    this.flash.alpha = 0.75;
    this.shake = 22;
    this.floatText('🔥 اللعنة! 🔥', this.app.screen.width / 2, 110, { size: 62, fill: '#ffb21f' });
    this.world.filters = [this.heat];
    this.spawnGhost();
    return true;
  }

  scorch(strength = 1) {
    const H = this.points.head, B = this.points.body;
    for (let i = 0; i < Math.round(4 * strength); i++) {
      const [x, y] = pick(H);
      this.headLayer.soot(x, y, rand(24, 52));
    }
    const [bx, by] = pick(H.filter(([, y]) => y > this.def.size[1] * 0.1)) || pick(H);
    this.headLayer.burn(bx, by, rand(17, 30));
    for (let i = 0; i < Math.round(3 * strength); i++) {
      const [x, y] = pick(B);
      this.bodyLayer.soot(x, y, rand(30, 66));
    }
    this.bodyLayer.burn(...pick(B), rand(16, 30));
    const nk = this.def.neck;
    this.neckLayer.soot(rand(nk.baseL[0], nk.baseR[0]), rand(this.def.pivot[1] + 10, nk.baseL[1]), rand(22, 40));
    this.neckSprite.visible = true;
    // تفحّم الشعر
    const [cx, cy] = this.def.zones.crown;
    this.headLayer.soot(cx + rand(-130, 130), cy + rand(-10, 30), rand(30, 55));
    this.faceDirty = true;
  }

  emitFire(dt) {
    const T = this.tex;
    const sc = this.scale || 1;
    const strength = Math.min(1, this.fire / 0.8, (FIRE_SECONDS - this.fire) / 0.4 + 0.3);
    const toStage = (pt, group) => this.app.stage.toLocal({ x: pt[0], y: pt[1] }, group);
    this.fireAcc = (this.fireAcc || 0) + dt * 55 * strength;
    while (this.fireAcc >= 1) {
      this.fireAcc -= 1;
      const head = Math.random() < 0.38;
      const pool = head ? this.points.head : this.points.body;
      const p = toStage(pick(pool), head ? this.headGroup : this.torso);
      const front = Math.random() < (head ? 0.28 : 0.55);
      (front ? this.frontFx : this.backFire).add(T.flame, {
        x: p.x + rand(-8, 8), y: p.y, vx: rand(-25, 25), vy: rand(-230, -90), drag: 0.6, rot: rand(-0.22, 0.22),
        life: rand(0.38, 0.8), from: rand(0.4, 0.95) * sc * 1.2, to: 0.1 * sc, blend: 'add',
        alpha: front ? 0.5 : 0.9, fade: 0.45,
        colors: [0xffd23f, 0xff9a1a, 0xff5a0a, 0xd62a08, 0x7a1004],
      });
    }
    if (Math.random() < dt * 26) {
      const p = toStage(pick(this.points.head), this.headGroup);
      this.backFire.add(T.smoke, { x: p.x, y: p.y - 30, vx: rand(-30, 30), vy: rand(-140, -70), spin: rand(-1, 1), life: rand(1.2, 2.1), from: 0.8 * sc, to: 3.2 * sc, tint: 0x2b2222, alpha: 0.75, fade: 0.3 });
    }
    if (Math.random() < dt * 30) {
      const p = toStage(pick(this.points.body), this.torso);
      this.frontFx.add(T.soft, { x: p.x, y: p.y, vx: rand(-90, 90), vy: rand(-330, -120), g: -40, life: rand(0.7, 1.5), from: rand(0.06, 0.14), to: 0.02, tint: 0xffb52e, blend: 'add' });
    }
  }

  /** لسان لهب واحد بثلاث طبقات */
  tongue(g, x, y, w, h, phase, alpha = 1) {
    const t = this.time;
    const layers = [[1, 0xd92b12], [0.68, 0xff7a14], [0.38, 0xffd23f]];
    layers.forEach(([k, color], i) => {
      const lw = w * (0.35 + k * 0.65), lh = h * k;
      const sway = Math.sin(t * 7.3 + phase + i) * lw * 0.38;
      const bend = Math.cos(t * 5.9 + phase * 1.6 + i) * lw * 0.3;
      const tipY = y - lh * (1 + 0.16 * Math.sin(t * 12.7 + phase * 2 + i));
      // جانبان بانحناء على شكل S ليبدو اللهب متلوّياً لا مدبباً
      g.moveTo(x - lw / 2, y)
        .bezierCurveTo(x - lw * 0.85, y - lh * 0.42, x + bend + lw * 0.2, y - lh * 0.55, x + sway, tipY)
        .bezierCurveTo(x + sway + lw * 0.04, y - lh * 0.72, x + bend + lw * 0.92, y - lh * 0.4, x + lw / 2, y)
        .quadraticCurveTo(x, y + lw * 0.3, x - lw / 2, y)
        .fill({ color, alpha });
      if (i === 0) g.stroke({ width: 3, color: 0x3a0a05, alpha: alpha * 0.8 });
    });
  }

  drawFlames() {
    const back = this.flamesBack, front = this.flamesFront;
    back.clear(); front.clear();
    const amb = this.fire > 0 ? 0 : this.ambient;
    if (this.fire <= 0 && amb < 0.03) return;
    const { width, height } = this.app.screen;
    if (this.dead && this.graveBox) { // احتراق القبر
      const b = this.graveBox, gk = Math.min(1, amb * 0.95);
      const wv = (i) => 0.75 + 0.25 * Math.sin(this.time * 5.3 + i * 2.1);
      for (let i = 0; i < 9; i++) {
        const t = (i + 0.5) / 9, x = b.cx + (t - 0.5) * b.w * 0.9, top = b.base - b.h * 0.94 * (1 - ((t - 0.5) * 2) ** 2);
        this.tongue(back, x, top + 14, b.w / 6.5, (b.h * 0.9 + (i % 3) * 22) * wv(i) * gk * 1.4, i * 1.9, 0.95);
      }
      for (let i = 0; i < 6; i++) {
        const x = b.cx + ((i + 0.5) / 6 - 0.5) * b.w * 0.8;
        this.tongue(front, x, b.base - b.h * 0.12, b.w / 11, b.h * (0.35 + (i % 3) * 0.14) * wv(i + 3) * gk, i * 2.7, 0.9);
      }
      const sp = this.sign.position;
      this.tongue(front, sp.x, sp.y - 20, b.w / 9, b.h * 0.75 * wv(11) * gk, 4.4, 0.92);
      return;
    }
    const grow = this.fire > 0 ? Math.min(1, this.fire / 0.9, (FIRE_SECONDS - this.fire) / 0.45 + 0.15) : Math.min(0.5, amb * 0.38);
    const wave = (i) => 0.78 + 0.22 * Math.sin(this.time * 5.1 + i * 2.3);
    for (let i = 0; i < 9; i++) {
      const x = (i + 0.5) * (width / 9) + Math.sin(this.time * 2 + i) * 8;
      const edge = Math.abs(i - 4) / 4; // أعلى عند الجانبين ليبقى الوجه ظاهراً
      this.tongue(back, x, height + 10, width / 3.6, height * (0.28 + edge * 0.27 + (i % 2) * 0.09) * wave(i) * grow, i * 1.7, 0.95);
    }
    for (let i = 0; i < 8; i++) {
      const x = (i + 0.5) * (width / 8);
      this.tongue(front, x, height + 14, width / 8, height * (0.1 + (i % 3) * 0.045) * wave(i + 4) * grow, i * 2.9, 0.92);
    }
    // الشعر والكتفان يشتعلان
    const [cx, cy] = this.def.zones.crown;
    const sc = this.scale;
    [-105, -55, 0, 55, 105].forEach((dx, i) => {
      const p = this.app.stage.toLocal({ x: cx + dx, y: cy + Math.abs(dx) * 0.28 + 8 }, this.headGroup);
      this.tongue(front, p.x, p.y, 62 * sc, (150 - Math.abs(dx) * 0.55) * sc * wave(i) * grow, i * 4.1, 0.9);
    });
    const top = this.def.body[1];
    [[120, 125], [185, 80], [this.def.size[0] - 185, 80], [this.def.size[0] - 120, 125]].forEach(([x, dy], i) => {
      const p = this.app.stage.toLocal({ x, y: top + dy }, this.torso);
      this.tongue(front, p.x, p.y, (62 + (i % 3) * 16) * sc, (100 + ((i * 7) % 4) * 28) * sc * wave(i + 7) * grow, i * 3.3, 0.9);
    });
  }

  stopEffects() {
    const wasFiring = this.fire > 0;
    this.dizzy = 0;
    this.fire = 0;
    this.smolder = 0;
    this.listening = false; this.fearLevel = 0; this.ambient = 0; this.song = null; this.listenT = 0;
    this.laughT = 0; this.freezeOn = false; this.ice = 0; this.iceDrawn = 0; this.coldK = 0; this.wet = 0; this.shiverT = 0; this.peeing = false; this.fireOut = 0;
    if (this.frost) this.frost.alpha = 0;
    if (this.rig) { this.rig.mask = null; this.rig.visible = true; }
    if (this.riseMask?.parent) this.riseMask.parent.removeChild(this.riseMask);
    if (this.graveHost) { this.graveHost.alpha = 1; this.graveHost.visible = true; this.graveHost.x = 0; }
    this.audio.setAmbient(0); this.audio.stopWind();
    this.stun = 0;
    this.combo = 0;
    this.press = null;
    this.chargeRing?.clear();
    this.audio.stopFire();
    if (this.world) this.world.filters = [];
    if (this.rig) this.rig.tint = 0xffffff;
    if (this.glowBack) this.glowBack.alpha = 0;
    if (this.night) this.night.alpha = 0;
    this.flamesBack?.clear();
    this.flamesFront?.clear();
    if (this.flash) this.flash.tint = 0xffffff;
    this.timers.splice(0).forEach((t) => t.done());
    this.frontFx?.clear();
    this.backFire?.clear();
    if (wasFiring) this.hooks.onFireEnd();
  }

  snapshot() {
    return { head: this.headLayer.serialize(), body: this.bodyLayer.serialize(), neck: this.neckLayer.serialize() };
  }

  // ───────────────────────── الرسم ─────────────────────────
  composeHead() {
    const c = this.headCtx, L = this.headLayer;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, this.headCanvas.width, this.headCanvas.height);
    c.drawImage(this.headImg, PAD, PAD);
    c.globalCompositeOperation = 'source-atop';
    c.drawImage(L.marks, 0, 0);
    c.globalAlpha = 0.85;
    c.drawImage(this.headInk, 0, 0);
    c.globalAlpha = 1;
    c.drawImage(L.blood, 0, 0);
    c.globalCompositeOperation = 'source-over';
    this.paintIce(c, this.headCanvas.width, this.headCanvas.height, this.iceSpecsHead);
    c.translate(-this.headOrigin[0], -this.headOrigin[1]);
    const st = {
      zones: this.damage.zones, teethLost: this.damage.teethLost,
      eyes: this.expression.eyes, mouth: this.expression.mouth, madness: this.madLevel,
    };
    drawEyes(c, this.def, L, st, this.time);
    drawMouth(c, this.def, L, st, this.time);
    c.setTransform(1, 0, 0, 1, 0, 0);
    if (L.glowLife > 0) {
      c.globalCompositeOperation = 'source-atop';
      c.globalAlpha = L.glowLife * (0.65 + 0.35 * Math.sin(this.time * 9));
      c.drawImage(L.glow, 0, 0);
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'source-over';
    }
    L.dirty = false;
  }

  composeBody() {
    const c = this.bodyCtx, L = this.bodyLayer;
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, this.bodyCanvas.width, this.bodyCanvas.height);
    c.drawImage(this.bodyImg, BODY_PAD, BODY_PAD);
    c.globalCompositeOperation = 'source-atop';
    c.drawImage(L.marks, 0, 0);
    c.globalAlpha = 0.6;
    c.drawImage(this.bodyInk, 0, 0);
    c.globalAlpha = 1;
    c.drawImage(L.blood, 0, 0);
    c.globalCompositeOperation = 'source-over';
    this.paintIce(c, this.bodyCanvas.width, this.bodyCanvas.height, this.iceSpecsBody);
    c.globalCompositeOperation = 'source-atop';
    if (L.glowLife > 0) {
      c.globalAlpha = L.glowLife * (0.65 + 0.35 * Math.sin(this.time * 8));
      c.drawImage(L.glow, 0, 0);
      c.globalAlpha = 1;
    }
    c.globalCompositeOperation = 'source-over';
    L.dirty = false;
  }

  drawNeck() {
    const n = this.def.neck, g = this.neck;
    const top = (pt) => this.torso.toLocal({ x: pt[0], y: pt[1] }, this.headGroup);
    const tl = top(n.topL), tr = top(n.topR);
    const [blx, bly] = n.baseL, [brx, bry] = n.baseR;
    const c1 = (b, t) => [b[0], b[1] - (b[1] - t.y) * 0.45];
    const l1 = c1(n.baseL, tl), r1 = c1(n.baseR, tr);
    g.clear();
    g.moveTo(blx, bly)
      .bezierCurveTo(l1[0], l1[1], tl.x, tl.y + 40, tl.x, tl.y)
      .lineTo(tr.x, tr.y)
      .bezierCurveTo(tr.x, tr.y + 50, r1[0], r1[1], brx, bry)
      .closePath()
      .fill(n.fill);
    const ink = { width: 7, color: this.def.ink, cap: 'round' };
    g.moveTo(blx, bly - 8).bezierCurveTo(l1[0], l1[1], tl.x, tl.y + 40, tl.x, tl.y).stroke(ink);
    g.moveTo(brx, bry - 4).bezierCurveTo(r1[0], r1[1], tr.x, tr.y + 50, tr.x, tr.y).stroke(ink);
    const [a0, a1, a2, a3] = n.apple;
    const s = top(a0);
    const mx = (s.x - a0[0]) * 0.5, my = (s.y - a0[1]) * 0.5;
    g.moveTo(s.x, s.y).bezierCurveTo(a1[0] + mx, a1[1] + my, a2[0] + mx * 0.4, a2[1] + my * 0.4, a3[0], a3[1]).stroke({ width: 6, color: this.def.ink, cap: 'round' });

    // آثار الرقبة: تُقصّ على شكل الرقبة الحالي (تتبع حركة الرأس)
    const L = this.neckLayer;
    if (!this.neckSprite.visible && !(this.damage.neck > 0) && L.glowLife <= 0) return;
    this.neckSprite.visible = true;
    const c = this.neckCtx, [ox, oy] = this.neckOrigin;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.neckCanvas.width, this.neckCanvas.height);
    c.save();
    c.translate(-ox, -oy);
    c.beginPath();
    c.moveTo(blx, bly);
    c.bezierCurveTo(l1[0], l1[1], tl.x, tl.y + 40, tl.x, tl.y);
    c.lineTo(tr.x, tr.y);
    c.bezierCurveTo(tr.x, tr.y + 50, r1[0], r1[1], brx, bry);
    c.closePath();
    c.clip();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(L.marks, 0, 0);
    c.drawImage(L.blood, 0, 0);
    if (L.glowLife > 0) { c.globalAlpha = L.glowLife * (0.65 + 0.35 * Math.sin(this.time * 8)); c.drawImage(L.glow, 0, 0); }
    c.restore();
    this.neckSprite.texture.source.update();
  }

  // ───────────────────────── الحالات الجديدة ─────────────────────────
  busy() { return this.dizzy > 0 || this.fire > 0 || this.laughT > 0 || this.eating; }

  /** مستوى الجنون: يتراكم بلا سقف مع كل أغنية، ويزيد أثناء الأغنية الحالية */
  get madLevel() {
    const base = 1 - 1 / (1 + (this.damage.madPts || 0) * 0.55);
    const live = this.listening ? Math.min(0.35, this.listenT / 70) * (this.song?.mad ?? 1) : 0;
    return clamp(base + live, 0, 1);
  }

  /** تبدأ الشخصية بالتفاعل مع الأغنية (يُستدعى بعد مرور ثوانٍ من بدايتها) */
  setListening(on, song) {
    if (!this.ready || on === this.listening) return;
    this.listening = on;
    const W = this.app.screen.width;
    if (on) {
      this.song = { ...DEFAULT_SONG, ...(song || {}) };
      this.listenT = 0; this.twitchIn = 1.2; this.wailIn = 1.4; this.scorchLis = 2;
      if (this.dead) {
        this.audio.voice(['ohno', 'gasp'], this.def.voiceRate * 0.7, { force: true, vol: 0.6 });
        this.floatText(pick(['🪦 سمع الأغنية من قبره!', '😱 القبر ارتجّ!']), W / 2, 110, { size: 42, fill: '#ffd0a0' });
      } else {
        this.audio.voice(['gasp', 'ohno'], this.def.voiceRate * 1.1, { force: true });
        this.floatText(pick(['😨 يا ويلي… أغنية!', '😱 لااا! الأغنية!', '🥶 بلّشت الأغنية!']), W / 2, 110, { size: 42, fill: '#ffd0a0' });
      }
    }
    this.faceDirty = true;
  }

  songHeard(song) {
    const d = this.damage;
    d.songs = (d.songs || 0) + 1;
    d.madPts = Math.round(((d.madPts || 0) + (song?.mad ?? 1)) * 10) / 10;
    this.floatText(`🤪 جنّ أكتر! (${d.songs})`, this.app.screen.width / 2, 150, { size: 40, fill: '#ff9de2' });
    this.faceDirty = true;
  }

  // ── ضحك إجباري ──
  startLaugh(seconds = 5) {
    if (!this.ready || this.dead || this.fire > 0 || this.laughT > 0) return false;
    this.laughT = seconds; this.laughBeat = 0;
    this.dizzy = 0; this.hooks.onDizzy(false);
    this.setExpression('laugh', 'laugh', seconds);
    this.floatText('😂 اضحك ولاك', this.app.screen.width / 2, 110, { size: 56, fill: '#ffe066' });
    return true;
  }

  // ── غرفة التجميد: تبقى حتى يخرج اللاعب منها، والجليد يتراكم عليه مع الوقت ويذوب تدريجياً عند الخروج ──
  toggleFreeze() {
    if (!this.ready || this.dead) return this.freezeOn;
    const W = this.app.screen.width;
    if (!this.freezeOn) {
      if (this.fire > 0) return false;
      this.freezeOn = true;
      this.audio.startWind();
      this.floatText('❄️ غرفة التجميد', W / 2, 110, { size: 54, fill: '#9fdcff' });
      this.audio.voice(['ohno', 'gasp'], this.def.voiceRate * 1.05, { force: true });
    } else {
      this.freezeOn = false;
      this.floatText(this.ice > 0.3 ? '😮‍💨 يا الله… دفا!' : '😮‍💨 طلع من الغرفة', W / 2, 110, { size: 46, fill: '#ffe7b0' });
      this.audio.voice(['gasp', 'oof'], this.def.voiceRate, { force: true });
    }
    return this.freezeOn;
  }

  /** جليد على الرأس والجسم: طلاء فوق الصورة بحسب مستوى التجمّد */
  paintIce(c, w, h, specs) {
    const k = this.ice;
    if (k <= 0.01) return;
    c.save();
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = `rgba(150,208,255,${0.08 + 0.4 * k})`;
    c.fillRect(0, 0, w, h);
    const n = Math.floor(specs.length * k);
    c.strokeStyle = `rgba(255,255,255,${0.3 + 0.55 * k})`; c.lineWidth = 2 + k * 2; c.lineCap = 'round';
    c.beginPath();
    for (let i = 0; i < n; i++) { const q = specs[i]; c.moveTo(q.x, q.y); c.lineTo(q.x + Math.cos(q.a) * q.l, q.y + Math.sin(q.a) * q.l); }
    c.stroke();
    c.fillStyle = `rgba(255,255,255,${0.35 + 0.5 * k})`;
    for (let i = 0; i < n; i += 2) { const q = specs[i]; c.beginPath(); c.arc(q.x, q.y, 2 + q.l * 0.05, 0, TAU); c.fill(); }
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0.2, 'rgba(255,255,255,0)'); g.addColorStop(0.42, `rgba(255,255,255,${0.35 * k})`); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(0.72, `rgba(255,255,255,${0.22 * k})`); g.addColorStop(0.8, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.restore();
  }

  drawIcicles() {
    const g = this.iceGfx;
    g.clear();
    const k = this.ice;
    if (k < 0.15) return;
    const z = this.def.zones;
    const pts = [z.earL, z.earR, z.chin, z.cheekL, z.cheekR, z.crown, z.forehead];
    pts.forEach((p, i) => {
      if (!p) return;
      for (let j = 0; j < 3; j++) {
        const x = p[0] + (j - 1) * 16 + Math.sin(i * 3 + j) * 4, len = (14 + ((i * 7 + j * 11) % 22)) * k * 1.6;
        g.poly([x - 6, p[1], x + 6, p[1], x + Math.sin(i + j) * 2, p[1] + len]).fill({ color: 0xe6f6ff, alpha: 0.92 }).stroke({ width: 2, color: 0x7ab8e0, alpha: 0.9 });
      }
    });
  }

  layoutFrost(width, height) {
    const g = this.frost;
    g.clear();
    for (let i = 0; i < 14; i++) g.rect(-20 + i * 9, -20 + i * 9, width + 40 - i * 18, height + 40 - i * 18).stroke({ width: 18, color: 0xbfe6ff, alpha: 0.09 });
    const n = Math.max(8, Math.round(width / 38));
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n) * width + Math.sin(i * 7.3) * 8, h = 36 + ((i * 53) % 70);
      g.poly([x - 11, 0, x + 11, 0, x + Math.sin(i) * 3, h]).fill({ color: 0xdff4ff, alpha: 0.88 }).stroke({ width: 2, color: 0x7ab8e0, alpha: 0.9 });
    }
  }

  // ── دلو ماء بدل مسح الدم ──
  cleanBlood() {
    if (!this.ready || this.dead || this.washing) return;
    this.washing = true;
    const W = this.app.screen.width, Hh = this.app.screen.height, sc = this.scale || 1;
    const side = Math.random() < 0.5 ? 1 : -1;
    const cx = W / 2 + side * 20;
    const bucket = new Container();
    const b = new Graphics();
    b.poly([-46, -34, 46, -34, 36, 44, -36, 44]).fill(0x6c7a86).stroke({ width: 5, color: 0x1a0f12, join: 'round' });
    b.rect(-46, -40, 92, 12).fill(0x8d9ba8).stroke({ width: 4, color: 0x1a0f12 });
    b.moveTo(-40, -36).quadraticCurveTo(0, -100, 40, -36).stroke({ width: 5, color: 0x1a0f12 });
    b.rect(-30, -8, 60, 8).fill({ color: 0xffffff, alpha: 0.25 });
    bucket.addChild(b);
    bucket.scale.set(clamp(W / 420, 0.9, 1.5));
    this.frontFx.view.addChild(bucket);
    const sx = cx + side * (W * 0.55), sy = Hh * 0.18, ex = cx + side * 80, ey = Hh * 0.24;
    this.audio.play('whoosh0', { vol: 0.8, rate: 0.8 });
    let splashed = false;
    this.timers.push({
      t: 0, dur: 1.9,
      step: (u) => {
        const approach = easeOut(Math.min(1, u / 0.22));
        const tilt = easeOut(clamp((u - 0.16) / 0.2, 0, 1));
        bucket.position.set(sx + (ex - sx) * approach, sy + (ey - sy) * approach);
        bucket.rotation = -side * tilt * 1.9;
        bucket.alpha = u > 0.82 ? 1 - (u - 0.82) / 0.18 : 1;
        if (u > 0.2 && u < 0.62) { // سيل الماء
          const mouthX = bucket.x - side * 46 * bucket.scale.x, mouthY = bucket.y - 20;
          for (let i = 0; i < 9; i++) {
            this.frontFx.add(this.tex.water, {
              x: mouthX + rand(-12, 12), y: mouthY, vx: -side * rand(40, 170) + rand(-60, 60), vy: rand(60, 380), g: 1500, rot: rand(-0.3, 0.3),
              life: rand(0.6, 1.1), from: rand(0.35, 0.75) * sc * 1.2, tint: WATER, alpha: 0.95, floor: Hh - 8,
            });
          }
          this.shake = Math.max(this.shake, 6);
        }
        if (!splashed && u > 0.24) {
          splashed = true;
          this.audio.splash();
          this.audio.voice(['gasp', 'scream', 'ohno'], this.def.voiceRate * 1.12, { force: true, vol: 1 });
          if (!this.busy()) this.setExpression('closed', 'ouch', 1.4);
          const S = this.springs;
          S.hx.kick(-side * 700); S.ha.kick(-side * 3.4); S.hy.kick(300); S.bs.kick(-0.5); S.skew.kick(-side * 1.6);
          this.flash.tint = 0xcfeaff; this.flash.alpha = 0.35;
          this.wet = 9; this.shiverT = 3.5;
          this.floatText(pick(['شلااااخ! 💦', 'دش مي! 🪣', 'برررد! 💦']), W / 2, 130, { size: 56, fill: '#8fd8ff' });
        }
        if (u > 0.3 && u < 0.7 && Math.random() < 0.6) { // رذاذ على الوجه والجسم
          const pt = pick(Math.random() < 0.6 ? this.points.head : this.points.body);
          const p = this.app.stage.toLocal({ x: pt[0], y: pt[1] }, Math.random() < 0.6 ? this.headGroup : this.torso);
          this.frontFx.add(this.tex.ring, { x: p.x, y: p.y, life: 0.45, from: 0.05 * sc, to: 0.35 * sc, tint: WATER, alpha: 0.8 });
        }
        if (splashed && u > 0.42 && !this.rinsed) { // الدم يذوب مع الماء (الكدمات تبقى)
          this.rinsed = true;
          this.headLayer.cleanBlood(); this.bodyLayer.cleanBlood(); this.neckLayer.cleanBlood();
          this.floorFx.children.filter((c) => c.texture === this.tex.stain).forEach((c) => c.destroy());
          this.faceDirty = true;
          for (let i = 0; i < 16; i++) this.frontFx.add(this.tex.water, { x: rand(W * 0.2, W * 0.8), y: rand(Hh * 0.2, Hh * 0.6), vx: rand(-90, 90), vy: rand(-60, 200), g: 1300, life: 0.9, from: 0.4 * sc, tint: WATER, alpha: 0.9 });
        }
      },
      done: () => {
        bucket.destroy({ children: true });
        this.washing = false; this.rinsed = false;
        this.puddle();
      },
    });
  }

  buzz(pattern) { if (this.haptics) navigator.vibrate?.(pattern); }
  get hungry() { return !!this.def?.molokhia && this.idleT >= 90; }

  // ── ملوخية أبو رقبة: تشفي جزءاً من الجروح (ليس كلها) ──
  molokhiaEarned(gold = false) {
    this.audio.play('bell', { vol: 0.6, rate: gold ? 2 : 1.5 });
    this.floatText(gold ? '⭐ ملوخية ذهبية!' : '🌿 ربحت ملوخية!', this.app.screen.width / 2, 150, { size: 46, fill: gold ? '#ffd23f' : '#8fe3a0' });
    this.buzz(gold ? [40, 30, 40, 30, 90] : [30]);
  }

  healSome(k = 0.25) {
    const d = this.damage;
    for (const z of Object.keys(d.zones)) d.zones[z] = Math.max(0, Math.floor(d.zones[z] * (1 - k)));
    for (const f of ['total', 'body', 'neck']) d[f] = Math.max(0, Math.floor((d[f] || 0) * (1 - k)));
    for (const L of [this.headLayer, this.bodyLayer, this.neckLayer]) L.fade(Math.min(1, k * 1.2), Math.min(1, k * 2.4));
    this.faceDirty = true;
  }

  eatMolokhia(gold = false) {
    if (!this.ready || this.dead || this.busy() || this.washing || !this.def.molokhia) return false;
    this.eating = true;
    const wasHungry = this.hungry;
    this.idleT = 0; this.nextWhine = 90;
    const W = this.app.screen.width, Hh = this.app.screen.height, sc = this.scale || 1;
    const side = Math.random() < 0.5 ? 1 : -1;
    const k = clamp(W / 420, 0.9, 1.5);
    const bowl = new Container();
    const b = new Graphics();
    b.ellipse(0, 4, 58, 14).fill(0x2c5a2a).stroke({ width: 4, color: 0x1a0f12 });          // سطح الشوربة
    b.poly([-58, 4, 58, 4, 40, 50, -40, 50]).fill(0xd9c9a8).stroke({ width: 5, color: 0x1a0f12, join: 'round' });
    b.ellipse(0, 4, 50, 10).fill(gold ? 0xd9a82b : 0x3f8a3a);
    for (let i = 0; i < 9; i++) b.circle(-36 + i * 9, 2 + Math.sin(i * 2.1) * 3, 3.2).fill(gold ? 0xfff1a8 : 0x2a6a2c);
    bowl.addChild(b);
    const spoon = new Graphics();
    spoon.ellipse(0, 0, 13, 9).fill(0xc8ced4).stroke({ width: 3, color: 0x1a0f12 });
    spoon.circle(0, -1, 6).fill(gold ? 0xd9a82b : 0x3f8a3a);
    spoon.rect(-48, -3, 38, 6).fill(0xc8ced4).stroke({ width: 3, color: 0x1a0f12 });
    bowl.scale.set(k); spoon.scale.set(k);
    this.frontFx.view.addChild(bowl); this.frontFx.view.addChild(spoon);
    this.audio.play('whoosh2', { vol: 0.5, rate: 1.1 });
    const mouthPt = () => this.app.stage.toLocal({ x: this.def.mouth.c[0], y: this.def.mouth.c[1] }, this.headGroup);
    const S = this.springs;
    let healed = false;
    this.setExpression('closed', 'idle', 0.3);
    this.timers.push({
      t: 0, dur: 4.2,
      step: (u) => {
        const m = mouthPt();
        const arrive = easeOut(Math.min(1, u / 0.15)), leave = u > 0.9 ? (u - 0.9) / 0.1 : 0;
        const bx = m.x + side * (70 * k) + side * (1 - arrive) * W * 0.6 + side * leave * W * 0.6, by = Math.min(Hh - 30, m.y + 120 * k);
        bowl.position.set(bx, by);
        // الملعقة تروح وتجي بين الصحن والفم 3 مرات
        const q = clamp((u - 0.15) / 0.7, 0, 1) * 3, cyc = q % 1, going = cyc < 0.5 ? cyc * 2 : 2 - cyc * 2;
        const active = u > 0.15 && u < 0.85;
        spoon.visible = active || u <= 0.15;
        spoon.scale.x = -side * k; spoon.rotation = side * -0.25;
        spoon.position.set(bx + (m.x - bx) * (active ? going : 0) + side * 10, by - 6 + (m.y + 6 - by + 6) * (active ? going : 0));
        if (u > 0.15 && u < 0.88) {
          if (Math.floor(q * 4) !== this._chewPhase) { // كل مضغة
            this._chewPhase = Math.floor(q * 4);
            if (cyc > 0.45) { this.audio.chew(); S.hy.kick(90); S.bs.kick(0.12); }
          }
          if (cyc > 0.5 && !this.expression.mouth.startsWith('chew')) this.setExpression('closed', 'chew', 0.9);
        }
        if (Math.random() < 0.25) this.frontFx.add(this.tex.soft, { x: bx + rand(-30, 30) * k, y: by - 10, vx: rand(-15, 15), vy: rand(-70, -40), life: 1.1, from: 0.25 * sc, to: 0.6 * sc, tint: 0xdff5dd, alpha: 0.35 });
        if (!healed && u > 0.62) {
          healed = true;
          this.healSome(gold ? 0.6 : wasHungry ? 0.35 : 0.25);
          this.buzz([20, 40, 20]);
          this.audio.play('bell', { vol: 0.5, rate: 1.3 });
          this.floatText(pick(['ممممم ملوخية! 😋', 'يا سلاااام! 💚', 'الله الله! 🌿']), W / 2, 130, { size: 50, fill: '#8fe3a0' });
          this.floatText(gold ? 'شفى كتير 💛' : wasHungry ? 'كان جوعان! شفى أكتر 💚' : 'شفى شوي 💚', W / 2, 190, { size: 38, fill: '#ffffff' });
          for (let i = 0; i < 18; i++) this.frontFx.add(this.tex.ring, { x: m.x + rand(-60, 60), y: m.y + rand(-80, 60), vx: rand(-40, 40), vy: rand(-110, -30), life: rand(0.7, 1.2), from: 0.06 * sc, to: 0.3 * sc, tint: gold ? 0xffd23f : 0x7fe38a, alpha: 0.85 });
        }
      },
      done: () => {
        bowl.destroy({ children: true }); spoon.destroy({ children: true });
        this.eating = false; this._chewPhase = -1;
        this.faceDirty = true;
      },
    });
    return true;
  }

  puddle() {
    const s = new Sprite(this.tex.soft);
    s.anchor.set(0.5); s.tint = WATER; s.alpha = 0.5;
    s.floorOff = 10;
    s.position.set(this.app.screen.width / 2, this.app.screen.height - 10);
    s.scale.set(Math.max(2, this.app.screen.width / 90), 0.45);
    this.floorFx.addChild(s);
    this.timers.push({ t: 0, dur: 6, step: (u) => { s.alpha = 0.55 * (1 - u); }, done: () => s.destroy() });
  }

  // ── الشبح الخائف: يخرج من روحه ويهرب ──
  spawnGhost() {
    const W = this.app.screen.width, Hh = this.app.screen.height, sc = this.scale || 1;
    const [zx, zy] = this.def.center;
    const st = this.app.stage.toLocal({ x: zx, y: zy }, this.headGroup);
    const dir = st.x < W / 2 ? 1 : -1;
    const g = new Sprite(this.tex.ghost);
    g.anchor.set(0.5, 0.55); g.alpha = 0; g.scale.set(0.1);
    this.frontFx.view.addChild(g);
    const size = clamp(sc * 1.05, 0.5, 1.3);
    const S = this.springs;
    this.audio.play('whoosh2', { vol: 0.9, rate: 0.6 });
    this.audio.voice(['scream', 'ohno'], this.def.voiceRate * 1.28, { force: true, vol: 1 });
    this.floatText('👻 روحه طلعت!', W / 2, 175, { size: 46, fill: '#d8ecff' });
    this.floatText('وهربت منه! 😱', W / 2, 225, { size: 40, fill: '#ffffff' });
    this.setExpression('fear', 'fear', 1.8);
    // هو يتراجع خوفاً من روحه
    S.hx.kick(-dir * 900); S.ha.kick(-dir * 4); S.bs.kick(-0.6); S.ba.kick(-dir * 0.6);
    this.timers.push({ t: 0, dur: 1.8, step: () => {}, done: () => { if (this.fire > 0) this.setExpression('wide', 'ouch', this.fire); } });
    let trail = 0, screamed = false;
    this.timers.push({
      t: 0, dur: 3.4,
      step: (u) => {
        const emerge = u < 0.2 ? easeOut(u / 0.2) : 1;
        const k = u < 0.2 ? 0 : (u - 0.2) / 0.8;
        const fx = st.x + dir * (k ** 1.7) * W * 0.95;
        const fy = st.y - emerge * Hh * 0.05 + Math.sin(k * Math.PI * 1.3) * Hh * 0.07 + k * Hh * 0.2 + Math.sin(this.time * 24) * 4;
        g.position.set(fx + Math.sin(this.time * 31) * 3, fy);
        g.scale.set(dir * (0.12 + 0.88 * emerge) * size * 0.95, (0.12 + 0.88 * emerge) * size * 0.95);
        g.rotation = dir * (0.28 * k) + Math.sin(this.time * 26) * 0.07;
        g.alpha = Math.min(1, u / 0.12) * (u > 0.82 ? 1 - (u - 0.82) / 0.18 : 1) * 0.92;
        trail -= 1 / 60;
        if (trail <= 0 && k > 0) {
          trail = 0.035;
          this.frontFx.add(this.tex.soft, { x: fx, y: fy - 40 * size, vx: -dir * 30, vy: rand(-20, 20), life: 0.55, from: 0.2 * size, to: 0.04, tint: 0xbfe6ff, blend: 'add', alpha: 0.6 });
        }
        if (!screamed && k > 0.15) { screamed = true; this.audio.play('whoosh0', { vol: 0.7, rate: 1.3 }); }
      },
      done: () => g.destroy(),
    });
  }

  // ───────────────────────── القبر ─────────────────────────
  buildGrave() {
    const host = this.graveHost;
    for (const c of host.removeChildren()) c.destroy({ children: true });
    host.alpha = 1; host.visible = true; host.x = 0;
    for (const c of this.hell.removeChildren()) c.destroy({ children: true });
    this.hellBg = null; this.hellGhosts = []; this.hellDemons = []; this.hellFog = [];
    if (!this.def.curse) { this.graveBox = null; this.hellK = 0; this.hell.visible = false; return; }
    this.hellK = this.dead ? 1 : 0;
    this.graveWobble = new Spring(150, 6);
    this.sign = new Container();
    this.mound = new Graphics();
    this.moundWet = new Graphics();
    this.moundChar = new Graphics();
    this.moundWet.alpha = 0; this.moundChar.alpha = 0;
    this.signPhoto = new Sprite(Texture.from(this.images[this.character].head));
    this.signPhoto.anchor.set(0.5);
    host.addChild(this.sign, this.mound, this.moundWet, this.moundChar);
    this.moundWetK = 0; this.moundCharK = 0;
    this.buildHell();
  }

  /** خلفية جهنمية وهو ميت: ظلام، قمر أحمر، شياطين وأشباح */
  buildHell() {
    const h = this.hell, T = this.tex;
    this.hellBg = new Graphics();
    this.hellMoon = new Sprite(T.soft); this.hellMoon.anchor.set(0.5); this.hellMoon.tint = 0xff2a14; this.hellMoon.blendMode = 'add';
    this.hellDisc = new Graphics();
    this.hellGlow = new Sprite(T.soft); this.hellGlow.anchor.set(0.5); this.hellGlow.tint = 0xff4a10; this.hellGlow.blendMode = 'add';
    h.addChild(this.hellBg, this.hellMoon, this.hellDisc, this.hellGlow);
    this.hellGhosts = []; this.hellDemons = [];
    for (let i = 0; i < 8; i++) {
      const g = new Sprite(T.ghost); g.anchor.set(0.5); g.tint = 0x9fb4e6; g.alpha = 0.16 + (i % 3) * 0.07;
      g.seed = i * 1.7; h.addChild(g); this.hellGhosts.push(g);
    }
    const spots = [[0.1, 0.34, 0.55], [0.9, 0.3, 0.6], [0.2, 0.62, 0.42], [0.82, 0.58, 0.45], [0.5, 0.2, 0.5]];
    spots.forEach(([fx, fy, sz], i) => {
      const d = new Sprite(T.demon); d.anchor.set(0.5, 0.7); d.fx = fx; d.fy = fy; d.sz = sz; d.seed = i * 2.3; d.alpha = 0.9;
      h.addChild(d); this.hellDemons.push(d);
    });
    this.hellFog = [];
    for (let i = 0; i < 4; i++) { const f = new Sprite(T.smoke); f.anchor.set(0.5); f.tint = 0x2a0a18; f.alpha = 0.45; f.seed = i * 2.1; h.addChild(f); this.hellFog.push(f); }
    this.layoutHell();
  }

  layoutHell() {
    if (!this.hellBg) return;
    const { width: W, height: H } = this.app.screen;
    const bands = 10;
    this.hellBg.clear();
    for (let i = 0; i < bands; i++) {
      const k = i / (bands - 1);
      const r = Math.round(6 + 52 * k * k), g = Math.round(1 + 6 * k), b = Math.round(12 + 8 * (1 - k));
      this.hellBg.rect(-40, -40 + (H + 80) * (i / bands), W + 80, (H + 80) / bands + 2).fill((r << 16) | (g << 8) | b);
    }
    this.hellMoon.position.set(W * 0.78, H * 0.14); this.hellMoon.scale.set(W / 120);
    this.hellDisc.clear().circle(W * 0.78, H * 0.14, Math.min(W, H) * 0.075).fill(0xc2200f).stroke({ width: 4, color: 0x2a0508 });
    this.hellGlow.position.set(W / 2, H); this.hellGlow.scale.set(W / 40, H / 60);
    this.hellDemons.forEach((d) => { d.scale.set(Math.min(W, H) / 500 * d.sz * 1.6); d.scale.x *= d.fx > 0.5 ? -1 : 1; d.position.set(W * d.fx, H * d.fy); });
    this.hellGhosts.forEach((g) => g.scale.set(Math.min(W, H) / 700 * (0.7 + (g.seed % 1) * 0.6)));
    this.hellFog.forEach((f, i) => { f.scale.set(W / 70); f.position.set(W * (0.2 + i * 0.25), H * (0.55 + (i % 2) * 0.2)); });
  }

  updateHell(dt, amb) {
    const want = this.dead ? 1 : 0;
    this.hellK += (want - this.hellK) * Math.min(1, dt * 1.2);
    if (Math.abs(want - this.hellK) < 0.01) this.hellK = want;
    this.hell.visible = this.hellK > 0.005;
    if (!this.hell.visible) return;
    this.hell.alpha = this.hellK;
    const { width: W, height: H } = this.app.screen, t = this.time;
    this.hellMoon.alpha = 0.35 + 0.1 * Math.sin(t * 0.7);
    this.hellGlow.alpha = 0.22 + Math.min(1, amb) * 0.5 + 0.06 * Math.sin(t * 6);
    this.hellDemons.forEach((d) => {
      d.y = H * d.fy + Math.sin(t * 0.9 + d.seed) * 10;
      d.rotation = Math.sin(t * 0.6 + d.seed) * 0.05;
      d.alpha = 0.78 + 0.18 * Math.sin(t * 2 + d.seed) + (this.listening ? 0.05 : 0);
    });
    this.hellGhosts.forEach((g) => {
      g.seed += dt * 0.0; g.y = ((g.y || H * (0.3 + (g.seed % 1) * 0.6)) - dt * (14 + (g.seed % 3) * 8));
      if (g.y < -80) g.y = H + 60;
      g.x = W * (0.12 + ((g.seed * 0.137) % 0.76)) + Math.sin(t * 0.8 + g.seed) * 24;
      g.rotation = Math.sin(t * 0.9 + g.seed) * 0.12;
    });
    this.hellFog.forEach((f, i) => { f.x = W * (0.2 + i * 0.25) + Math.sin(t * 0.3 + f.seed) * 40; f.alpha = 0.35 + 0.1 * Math.sin(t * 0.5 + f.seed); });
  }

  layoutGrave() {
    if (!this.graveBox && !this.def?.curse) return;
    const { width, height } = this.app.screen;
    const mw = width * 0.98, mh = Math.min(mw * 0.26, height * 0.2), cx = width / 2, base = height + 2;
    this.graveBox = { cx, base, w: mw, h: mh };
    const path = (g) => g.moveTo(cx - mw / 2, base).bezierCurveTo(cx - mw * 0.3, base - mh * 1.3, cx + mw * 0.3, base - mh * 1.3, cx + mw / 2, base).closePath();
    this.mound.clear(); path(this.mound); this.mound.fill(0x6b4a30).stroke({ width: 6, color: 0x1a0f12, join: 'round' });
    for (let i = 0; i < 26; i++) { // كتل تراب
      const t = (i + 0.5) / 26, x = cx + (t - 0.5) * mw * 0.86, top = base - mh * 0.94 * (1 - ((t - 0.5) * 2) ** 2) * (0.35 + ((i * 37) % 60) / 100);
      this.mound.ellipse(x, top + 12 + (i % 4) * 7, 14 + (i % 5) * 6, 7 + (i % 3) * 3).fill({ color: i % 2 ? 0x57391f : 0x82603f, alpha: 0.9 });
    }
    this.moundWet.clear(); path(this.moundWet); this.moundWet.fill(0x23140c);
    this.moundChar.clear(); path(this.moundChar); this.moundChar.fill(0x0d0605);
    // اللافتة: لوح خشبي، صورته، وشريط أسود مائل
    const sg = new Graphics();
    const bw = Math.min(mw * 0.4, 230), bh = bw * 1.18, vis = bh * 0.2;
    sg.rect(-9, -vis - bh * 0.4, 18, bh * 0.4 + vis + 30).fill(0x5a3b22).stroke({ width: 4, color: 0x1a0f12 });
    sg.roundRect(-bw / 2, -bh - vis, bw, bh, 12).fill(0x8a5a33).stroke({ width: 6, color: 0x1a0f12 });
    sg.roundRect(-bw / 2 + 11, -bh - vis + 11, bw - 22, bh - 22, 7).fill(0xf3e6c8).stroke({ width: 3, color: 0x1a0f12 });
    for (const c of this.sign.removeChildren()) if (c !== this.signPhoto) c.destroy();
    const ph = this.signPhoto, tex = ph.texture;
    ph.scale.set(Math.min((bw - 30) / tex.width, (bh - 30) / tex.height));
    ph.position.set(0, -bh * 0.5 - vis);
    const rb = new Graphics();
    const top = -bh - vis, r = bw / 2;
    rb.poly([r - bw * 0.7, top - 2, r - bw * 0.36, top - 2, r + 2, top + bw * 0.36, r + 2, top + bw * 0.7]).fill(0x0b0b0b).stroke({ width: 3, color: 0x000000 });
    this.sign.addChild(sg, ph, rb);
    this.sign.position.set(cx + mw * 0.03, base - mh * 0.7);
    this.sign.rotation = -0.06;
    // قناع يكشف ما فوق منحنى التراب (لخروجه من القبر)
    this.riseMask.clear()
      .moveTo(0, -200).lineTo(width, -200).lineTo(width, base + 4).lineTo(cx + mw / 2, base)
      .bezierCurveTo(cx + mw * 0.3, base - mh * 1.3, cx - mw * 0.3, base - mh * 1.3, cx - mw / 2, base)
      .lineTo(0, base + 4).closePath().fill(0xffffff);
  }

  hitGrave(x, y) {
    this.audio.any(['body0', 'body1', 'body2'], { vol: 0.8, rate: 0.7 });
    this.audio.voice(['oof', 'pain0'], this.def.voiceRate * 0.7, { vol: 0.45 });
    this.graveWobble?.kick(rand(-5, 5));
    for (let i = 0; i < 8; i++) this.frontFx.add(this.tex.soft, { x, y, vx: rand(-160, 160), vy: rand(-260, -60), g: 900, life: 0.7, from: rand(0.1, 0.22), to: 0.04, tint: 0x6b4a30 });
    this.shake = Math.max(this.shake, 5);
    return null;
  }

  /** «انهض يا أبو الفقراء»: يخرج من القبر */
  revive() {
    if (!this.dead || !this.ready) return false;
    this.dead = false;
    this.peeing = false;
    this.rig.visible = true;
    this.world.addChild(this.riseMask);
    this.rig.mask = this.riseMask;
    this.rise = 1;
    const W = this.app.screen.width, b = this.graveBox;
    this.audio.play('whoosh2', { vol: 1, rate: 0.5 });
    this.audio.any(['body0', 'body1'], { vol: 1, rate: 0.5 });
    this.floatText('⚰️ انهض يا أبو الفقراء!', W / 2, 120, { size: 48, fill: '#ffd23f' });
    this.timers.push({
      t: 0, dur: 2.8,
      step: (u) => {
        this.rise = 1 - easeOut(Math.min(1, u / 0.72));
        this.graveHost.x = Math.sin(this.time * 55) * 7 * (u < 0.72 ? 1 : 0);
        this.graveHost.alpha = u < 0.75 ? 1 : 1 - (u - 0.75) / 0.25;
        this.sign.rotation = -0.06 + (u < 0.15 ? 0 : -(u - 0.15) * 1.1);
        this.sign.y += u > 0.3 ? 5 : 0;
        if (u < 0.75) for (let i = 0; i < 2; i++) this.frontFx.add(this.tex.soft, { x: b.cx + rand(-b.w * 0.4, b.w * 0.4), y: b.base - b.h * rand(0.3, 1), vx: rand(-120, 120), vy: rand(-380, -120), g: 1000, life: 0.8, from: rand(0.1, 0.24), to: 0.04, tint: 0x6b4a30 });
      },
      done: () => {
        this.rise = 0; this.rig.mask = null; this.world.removeChild(this.riseMask); this.graveHost.visible = false;
        this.audio.voice(['gasp', 'scream', 'ohno'], this.def.voiceRate, { force: true });
        this.setExpression('wide', 'ouch', 1.3);
        this.hooks.onRevive?.();
      },
    });
    return true;
  }

  /** شخص (من الخلف) يسقي القبر */
  pee() {
    if (!this.dead || this.peeing || !this.ready) return false;
    this.peeing = true;
    const { width: W, height: Hh } = this.app.screen, b = this.graveBox;
    const side = Math.random() < 0.5 ? 1 : -1;
    const ph = Hh * 0.52, px = side > 0 ? W * 0.85 : W * 0.15;
    const man = new Container();
    const g = new Graphics();
    const ln = { width: 4, color: 0x1a0f12, join: 'round' };
    g.roundRect(-ph * 0.14, -ph * 0.42, ph * 0.12, ph * 0.42, 6).fill(0x2f3b5a).stroke(ln);
    g.roundRect(ph * 0.02, -ph * 0.42, ph * 0.12, ph * 0.42, 6).fill(0x2f3b5a).stroke(ln);
    g.ellipse(-ph * 0.08, -2, ph * 0.09, ph * 0.03).fill(0x2a2018).stroke(ln);
    g.ellipse(ph * 0.08, -2, ph * 0.09, ph * 0.03).fill(0x2a2018).stroke(ln);
    g.roundRect(-ph * 0.19, -ph * 0.8, ph * 0.38, ph * 0.4, 16).fill(0xb85c38).stroke(ln);
    g.roundRect(-ph * 0.26, -ph * 0.78, ph * 0.09, ph * 0.3, 8).fill(0xa04e2e).stroke(ln);
    g.roundRect(ph * 0.17, -ph * 0.78, ph * 0.09, ph * 0.3, 8).fill(0xa04e2e).stroke(ln);
    g.rect(-ph * 0.04, -ph * 0.86, ph * 0.08, ph * 0.08).fill(0xc9a07a).stroke(ln);
    g.circle(0, -ph * 0.93, ph * 0.1).fill(0x2b1b14).stroke(ln);
    g.circle(-ph * 0.1, -ph * 0.92, ph * 0.025).fill(0xc9a07a);
    g.circle(ph * 0.1, -ph * 0.92, ph * 0.025).fill(0xc9a07a);
    man.addChild(g);
    man.position.set(px + side * W * 0.4, Hh + 6);
    this.frontFx.view.addChild(man);
    const ox = px - side * ph * 0.2, oy = Hh - ph * 0.5;
    const tx = b.cx + side * b.w * 0.16, ty = b.base - b.h * 0.7, T = 0.55, gg = 1100;
    this.audio.stream(4.2);
    this.floatText('💦 سقاية القبر!', W / 2, 120, { size: 46, fill: '#ffe45e' });
    this.fireOut = 4.5;
    let reacted = false, acc = 0;
    this.timers.push({
      t: 0, dur: 5.2,
      step: (u) => {
        const inn = easeOut(Math.min(1, u / 0.08)), out = u > 0.92 ? (u - 0.92) / 0.08 : 0;
        man.x = px + side * W * 0.4 * (1 - inn + out);
        man.y = Hh + 6 + Math.sin(this.time * 3) * 2;
        man.rotation = Math.sin(this.time * 2.2) * 0.012;
        if (u > 0.1 && u < 0.84) {
          acc += 80 / 60;
          while (acc >= 1) {
            acc -= 1;
            const vx = (tx - ox) / T + rand(-30, 30), vy = (ty - oy - 0.5 * gg * T * T) / T + rand(-30, 30);
            this.frontFx.add(this.tex.water, { x: ox, y: oy, vx, vy, g: gg, life: 1.2, from: rand(0.25, 0.4), tint: PEE, alpha: 0.95, floor: ty + rand(-8, 10), onLand: (pt) => {
              this.moundWetK = Math.min(1, this.moundWetK + 0.004);
              if (Math.random() < 0.3) this.frontFx.add(this.tex.soft, { x: pt.s.x, y: pt.s.y, vx: rand(-60, 60), vy: rand(-110, -30), g: 500, life: 0.4, from: 0.07, to: 0.02, tint: PEE });
              if (Math.random() < 0.1) this.frontFx.add(this.tex.smoke, { x: pt.s.x, y: pt.s.y, vx: rand(-14, 14), vy: rand(-70, -35), life: 1.2, from: 0.2, to: 0.9, tint: 0xffffff, alpha: 0.35, fade: 0.4 });
            } });
          }
          this.graveWobble?.kick(rand(-0.6, 0.6));
        }
        if (!reacted && u > 0.2) {
          reacted = true;
          this.audio.voice(['ohno', 'scream', 'pain3'], this.def.voiceRate * 0.72, { force: true, vol: 0.7 });
          this.floatText(pick(['عع! مين عم يبول؟! 🤢', 'غرقت يا ناس! 🤮']), W / 2, 190, { size: 40, fill: '#ffffff' });
        }
      },
      done: () => { man.destroy({ children: true }); this.peeing = false; },
    });
    return true;
  }

  /** لهب صغير يتصاعد قبل الاحتراق الكامل */
  emitAmbient(dt, a) {
    const T = this.tex, sc = this.scale || 1;
    this.ambAcc = (this.ambAcc || 0) + dt * (this.dead ? 46 : 16) * a;
    const cols = [0xffd23f, 0xff9a1a, 0xff5a0a, 0xd62a08, 0x7a1004];
    while (this.ambAcc >= 1) {
      this.ambAcc -= 1;
      let x, y;
      if (this.dead && this.graveBox) {
        const b = this.graveBox, t = Math.random();
        x = b.cx + (t - 0.5) * b.w * 0.9;
        y = b.base - b.h * 0.94 * (1 - ((t - 0.5) * 2) ** 2) * rand(0.2, 1);
      } else {
        const body = Math.random() < 0.7;
        const p = this.app.stage.toLocal({ x: 0, y: 0 }, this.torso); // مرجع فقط
        const pt = pick(body ? this.points.body : this.points.head);
        const q = this.app.stage.toLocal({ x: pt[0], y: pt[1] }, body ? this.torso : this.headGroup);
        x = q.x; y = q.y; void p;
      }
      (Math.random() < 0.7 ? this.backFire : this.frontFx).add(T.flame, {
        x: x + rand(-6, 6), y, vx: rand(-20, 20), vy: rand(-170, -70), drag: 0.6, rot: rand(-0.2, 0.2),
        life: rand(0.3, 0.65), from: rand(0.25, 0.6) * sc * (this.dead ? 1.5 : 1.1), to: 0.06 * sc, blend: 'add', alpha: 0.85, fade: 0.45, colors: cols,
      });
    }
  }

  pickIdleFace() {
    const prof = this.song || DEFAULT_SONG, m = this.madLevel;
    if (this.coldK > 0.3 && (this.fearLevel < 0.12 || Math.random() < 0.6)) { this.setExpression('squint', 'cold', rand(0.6, 1.2)); return; }
    if (prof.style === 'dizzy' && Math.random() < 0.35) { this.setExpression('spiral', 'dizzy', rand(0.8, 1.4)); return; }
    const mad = Math.random() < m * 0.85 * (prof.style === 'rage' ? 1.3 : 1);
    this.setExpression(mad ? 'mad' : 'fear', mad ? 'mad' : 'fear', rand(0.7, 1.7) * (mad ? 0.75 : 1));
  }

  /** تحديث الحالات: أغنية، ضحك، برد، ماء. يرجع إزاحات الحركة */
  updateStates(dt) {
    if (this.def?.molokhia && !this.eating) { // اشتياق أبو رقبة للملوخية بعد خمول طويل
      this.idleT += dt;
      if (this.idleT >= this.nextWhine) {
        this.nextWhine += 45;
        this.floatText(pick(['اشتقت للملوخية... 🥺', 'وين الملوخية؟ 😢', 'معدتي عم تصرخ 🍲']), this.app.screen.width / 2, 150, { size: 42, fill: '#8fe3a0' });
        this.audio.voice(['ohno', 'gasp'], this.def.voiceRate * 0.9, { vol: 0.45 });
        if (!this.busy()) this.setExpression('closed', 'oof', 1.3);
      }
    }
    const off = this.off = { hx: 0, hy: 0, ha: 0, bx: 0, ba: 0 };
    const S = this.springs, t = this.time, W = this.app.screen.width;
    const sc = this.scale || 1;
    const prof = this.song || DEFAULT_SONG;

    // خوف يتصاعد مع الأغنية
    const tgt = this.listening ? Math.min(1.4, (0.3 + this.listenT / 25) * prof.fear) : 0;
    this.fearLevel += (tgt - this.fearLevel) * Math.min(1, dt * (this.listening ? 0.9 : 0.6));
    if (this.fearLevel < 0.01 && !this.listening) this.fearLevel = 0;
    if (this.listening) this.listenT += dt;
    this.fireOut = Math.max(0, this.fireOut - dt);
    const f = this.fearLevel, mad = this.madLevel;
    this.ambient = this.fireOut > 0 || !this.def.curse ? 0 : Math.min(1.3, f * Math.min(1.6, prof.fire) * (0.55 + 0.45 * mad));

    if (this.dead) {
      if (this.listening && this.fireOut <= 0) {
        this.wailIn -= dt;
        if (this.wailIn <= 0) {
          this.wailIn = rand(1.8, 3.4) / (1 + mad);
          this.audio.voice(['scream', 'pain3', 'ohno'], this.def.voiceRate * rand(0.62, 0.8), { force: true, vol: 0.62 });
          this.graveWobble?.kick(rand(-6, 6));
        }
        this.moundCharK = Math.min(0.8, this.moundCharK + dt * 0.03 * f);
      }
      if (this.fearLevel > 0.1) this.graveHost.x = Math.sin(t * 44) * 2.5 * Math.min(1, f);
      return;
    }

    if (f > 0.02) {
      const k = f * (1 + mad * 0.6);
      off.hx += Math.sin(t * 41) * 3.2 * k; off.ha += Math.sin(t * 37 + 1) * 0.02 * k; off.bx += Math.sin(t * 33) * 1.6 * k;
      if (prof.style === 'cry') off.hy += 10 * f;
      if (prof.style === 'dizzy') { off.hx += Math.cos(t * 3) * 22 * f; off.ha += Math.sin(t * 2.6) * 0.14 * f; }
      if (Math.random() < dt * 8 * f * (prof.style === 'cry' ? 2.2 : 1)) { // عرق ودموع
        const pt = pick(this.points.head), p = this.app.stage.toLocal({ x: pt[0], y: pt[1] }, this.headGroup);
        this.frontFx.add(this.tex.sweat, { x: p.x, y: p.y, vx: rand(-70, 70), vy: rand(-220, -80), g: 1250, life: 0.8, from: rand(0.4, 0.7) * sc });
      }
    }
    if (this.listening && !this.busy()) {
      this.twitchIn -= dt;
      if (this.twitchIn <= 0) {
        this.twitchIn = rand(0.5, 1.4) / (1 + mad * 2.2);
        const d = Math.random() < 0.5 ? 1 : -1, m = 0.4 + mad;
        S.hx.kick(d * rand(300, 900) * m); S.ha.kick(d * rand(1.5, 4) * m); S.hy.kick(rand(-300, 300)); S.skew.kick(d * mad * 2);
      }
      this.wailIn -= dt;
      if (this.wailIn <= 0) {
        this.wailIn = rand(2.2, 4.2) / (1 + mad) * (prof.style === 'rage' || prof.style === 'cry' ? 0.65 : 1);
        this.audio.voice([mad > 0.4 || prof.style === 'rage' ? 'scream' : 'ohno', 'pain3', 'oof'], this.def.voiceRate * (1.05 + mad * 0.35), { force: true, vol: 0.8 });
      }
      if (prof.style === 'laugh' && Math.random() < dt * 0.22 * (0.5 + mad)) { // نوبة ضحك وسط العذاب
        this.setExpression('laugh', 'laugh', 1.5);
      }
      if (prof.style === 'burn' && this.def.curse) {
        this.scorchLis = (this.scorchLis || 0) - dt;
        if (this.scorchLis <= 0) { this.scorch(0.3); this.scorchLis = 2.4; }
      }
    }

    // ضحك إجباري
    if (this.laughT > 0) {
      this.laughT -= dt;
      this.laughBeat -= dt;
      if (this.laughBeat <= 0) {
        this.laughBeat = 0.55;
        S.hy.kick(-120); S.bs.kick(-0.1); S.ha.kick(rand(-0.6, 0.6));
        if (Math.random() < 0.4) this.frontFx.add(this.tex.water, { x: rand(W * 0.3, W * 0.7), y: this.app.screen.height * 0.25, vx: rand(-200, 200), vy: rand(-200, -60), g: 1200, life: 0.8, from: 0.4 * sc, tint: 0xd6efff, alpha: 0.9 });
      }
      off.hx += Math.sin(t * 4) * 6; off.ha += Math.sin(t * 3) * 0.05;
      if (this.laughT <= 0) { this.laughT = 0; this.setExpression('squint', 'oof', 1.3); this.audio.voice(['gasp', 'oof'], this.def.voiceRate, { force: true }); }
    }

    // غرفة التجميد
    this.coldK += ((this.freezeOn ? 1 : 0) - this.coldK) * Math.min(1, dt * (this.freezeOn ? 1.2 : 0.6));
    if (this.freezeOn) this.ice = Math.min(1, this.ice + dt / 40);
    else if (this.ice > 0) {
      this.ice = Math.max(0, this.ice - dt / (this.fire > 0 ? 3 : 14)); // يذوب تدريجياً
      if (Math.random() < dt * 16 * this.ice) { // تقطير الماء المذاب
        const body = Math.random() < 0.5, pt = pick(body ? this.points.body : this.points.head), p = this.app.stage.toLocal({ x: pt[0], y: pt[1] }, body ? this.torso : this.headGroup);
        this.frontFx.add(this.tex.water, { x: p.x, y: p.y, vx: rand(-15, 15), vy: rand(10, 90), g: 1300, life: 0.8, from: rand(0.25, 0.45) * sc, tint: WATER, alpha: 0.9 });
        if (Math.random() < 0.15) this.frontFx.add(this.tex.smoke, { x: p.x, y: p.y, vx: rand(-10, 10), vy: rand(-60, -30), life: 1.1, from: 0.12 * sc, to: 0.5 * sc, tint: 0xffffff, alpha: 0.35, fade: 0.4 });
      }
      if (this.ice <= 0) { this.ice = 0; this.wet = Math.max(this.wet, 6); this.shiverT = 3; this.puddle(); }
    }
    if (!this.freezeOn && this.coldK < 0.01 && this.ice <= 0) { this.coldK = 0; this.audio.stopWind(); }
    if (Math.abs(this.ice - this.iceDrawn) > 0.012 || (this.ice === 0 && this.iceDrawn !== 0)) {
      this.iceDrawn = this.ice; this.faceDirty = true; this.bodyLayer.dirty = true; this.bodyTimer = 0;
      this.drawIcicles();
    }
    const c = this.coldK, stiff = 1 - 0.75 * Math.max(0, (this.ice - 0.6) / 0.4); // كلما تجمّد قلّ ارتجافه
    this.frost.alpha = Math.min(1, c * 1.1);
    if (c > 0.02) {
      off.hx += Math.sin(t * 57) * 4.5 * c * stiff; off.bx += Math.sin(t * 49) * 2.6 * c * stiff; off.ha += Math.sin(t * 43) * 0.025 * c * stiff;
      if (Math.random() < dt * 34 * c) this.frontFx.add(this.tex.soft, { x: rand(-20, W + 20), y: -10, vx: rand(-60, 30), vy: rand(70, 190), life: rand(3, 5), from: rand(0.04, 0.1), tint: 0xffffff, alpha: 0.9 });
      this.breathIn = (this.breathIn || 0) - dt;
      if (this.breathIn <= 0 && c > 0.3) {
        this.breathIn = rand(0.5, 0.9) / Math.max(0.3, stiff);
        const [mx, my] = this.def.mouth.c, p = this.app.stage.toLocal({ x: mx - 10, y: my + 10 }, this.headGroup);
        this.frontFx.add(this.tex.smoke, { x: p.x, y: p.y, vx: rand(-60, -20), vy: rand(-40, -10), life: 1.3, from: 0.15 * sc, to: 0.7 * sc, tint: 0xdff3ff, alpha: 0.65, fade: 0.4 });
      }
      this.chatterIn -= dt;
      if (this.chatterIn <= 0 && c > 0.4 && stiff > 0.4) { this.chatterIn = rand(0.35, 0.8) / stiff; this.audio.chatter(); }
      this.moanIn -= dt;
      if (this.moanIn <= 0 && this.freezeOn) { this.moanIn = rand(3, 6); this.audio.voice(['oof', 'ohno', 'pain1'], this.def.voiceRate * 1.08, { force: true, vol: 0.55 }); }
    }

    // مبلّل: ارتجاف ثم تقطير
    if (this.wet > 0) {
      this.wet -= dt; this.shiverT = Math.max(0, this.shiverT - dt);
      if (this.shiverT > 0) { const k = Math.min(1, this.shiverT); off.hx += Math.sin(t * 52) * 3.4 * k; off.bx += Math.sin(t * 45) * 2 * k; }
      if (Math.random() < dt * 9 * Math.min(1, this.wet / 3)) {
        const body = Math.random() < 0.45, pt = pick(body ? this.points.body : this.points.head), p = this.app.stage.toLocal({ x: pt[0], y: pt[1] }, body ? this.torso : this.headGroup);
        this.frontFx.add(this.tex.water, { x: p.x, y: p.y, vx: rand(-20, 20), vy: rand(20, 120), g: 1300, life: 0.8, from: rand(0.25, 0.45) * sc, tint: WATER, alpha: 0.9 });
      }
    }
  }

  /** تلوين ولمعان الجو: نار تحضيرية، برد، ماء */
  applyAtmosphere() {
    if (this.fire > 0) return;
    const a = Math.min(1, this.ambient), c = this.coldK, w = Math.min(1, this.wet / 3);
    let r = 255, g = 255, b = 255;
    if (!this.dead) {
      if (a > 0.03) { g -= 26 * a; b -= 62 * a; }
      if (c > 0.02) { r -= 80 * c; g -= 28 * c; }
      if (w > 0) { r -= 28 * w; g -= 20 * w; b -= 6 * w; }
    }
    this.rig.tint = rgb(r, g, b);
    this.glowBack.tint = c > a ? 0x66aaff : 0xff6a00;
    this.glowBack.alpha = Math.max(a * 0.2 * (0.8 + 0.2 * Math.sin(this.time * 7)), c * 0.16);
    this.night.alpha = Math.max(a * 0.22, c * 0.12);
    if (Math.abs(a - this.lastAmb) > 0.03) { this.lastAmb = a; this.audio.setAmbient(a * (this.dead ? 1.3 : 1)); }
    if (a > 0.03) this.emitAmbient(this.lastDt || 0.016, a);
    if (this.dead && this.graveBox) {
      this.moundWetK = Math.max(0, this.moundWetK - (this.peeing ? 0 : 0.0006));
      this.moundWet.alpha = this.moundWetK * 0.55;
      this.moundChar.alpha = this.moundCharK * 0.7;
      this.sign.rotation = -0.06 + this.graveWobble.step(this.lastDt || 0.016) * 0.02 - this.moundCharK * 0.0;
      this.sign.tint = rgb(255 - 150 * this.moundCharK, 255 - 150 * this.moundCharK, 255 - 150 * this.moundCharK);
    }
  }

  tick(realDt) {
    if (!this.ready) return;
    let dt = realDt;
    if (this.hitStop > 0) { this.hitStop -= realDt; dt = realDt * 0.12; }
    this.time += dt;
    const S = this.springs;

    this.comboT -= realDt;
    this.stun = Math.max(0, this.stun - dt * 22);

    // الشحن بالضغط المطوّل
    const pr = this.press;
    if (pr && !pr.done && !pr.moved) {
      pr.charge = clamp((performance.now() - pr.t - 180) / 650, 0, 1);
      this.chargeRing.clear();
      if (pr.charge > 0.05) {
        const col = pr.charge >= 1 ? 0xff3b30 : 0xffd23f;
        this.chargeRing.circle(pr.x, pr.y, 46).stroke({ width: 9, color: 0x1a0f12, alpha: 0.6 });
        this.chargeRing.moveTo(pr.x, pr.y - 46).arc(pr.x, pr.y, 46, -Math.PI / 2, -Math.PI / 2 + TAU * pr.charge).stroke({ width: 7, color: col, cap: 'round' });
        S.hx.target = Math.sin(this.time * 60) * pr.charge * 4; // ارتجاف خوفاً
        if (!this.busy()) this.setExpression('wide', 'grit', 0.2);
      }
    } else S.hx.target = 0;
    this.lastDt = dt;
    this.updateStates(dt);

    // التعابير
    const facing = !this.dead && (this.fearLevel > 0.12 || this.coldK > 0.12);
    if (this.expression.t > 0) {
      this.expression.t -= dt;
      if (this.expression.t <= 0) {
        this.expression.eyes = 'idle';
        this.expression.mouth = 'idle';
        this.faceDirty = true;
        if (facing && !this.busy()) this.pickIdleFace();
      }
    } else if (facing && !this.busy()) {
      this.pickIdleFace();
    } else {
      this.nextBlink -= dt;
      if (this.nextBlink <= 0) {
        this.setExpression('closed', 'idle', 0.13);
        this.nextBlink = rand(1.8, 4.5);
      }
    }
    const live = ['fear', 'mad', 'cold', 'laugh', 'chew'];
    if (live.includes(this.expression.eyes) || live.includes(this.expression.mouth)) this.faceDirty = true;

    // تنفّس خفيف
    const breath = Math.sin(this.time * 2.1);
    let hx = S.hx.step(dt), hy = S.hy.step(dt) + breath * 3.5, ha = S.ha.step(dt) + Math.sin(this.time * 0.9) * 0.012;
    const hs = clamp(S.hs.step(dt), -0.22, 0.22), skew = clamp(S.skew.step(dt), -0.3, 0.3);
    let ba = S.ba.step(dt), bx = S.bx.step(dt);
    const bs = clamp(S.bs.step(dt), -0.09, 0.09);
    const off = this.off;
    hx += off.hx; hy += off.hy; ha += off.ha; bx += off.bx; ba += off.ba;

    if (this.dizzy > 0) {
      this.dizzy -= dt;
      const k = Math.min(1, this.dizzy);
      hx += Math.cos(this.time * 4.2) * 34 * k;
      hy += Math.sin(this.time * 4.2) * 15 * k + 10 * k;
      ha += Math.sin(this.time * 4.2 + 0.6) * 0.17 * k;
      ba += Math.sin(this.time * 2.1) * 0.045 * k;
      this.tweetIn -= dt;
      if (this.tweetIn <= 0) { this.audio.tweet(); this.tweetIn = rand(0.5, 0.9); }
      this.faceDirty = true;
      if (this.dizzy <= 0) { this.expression.t = 0.01; this.hooks.onDizzy(false); }
    }

    if (this.fire > 0) {
      this.fire -= dt;
      const k = Math.min(1, this.fire);
      bx += Math.sin(this.time * 9.5) * 34 * k;
      ba += Math.sin(this.time * 9.5 + 1) * 0.05 * k;
      hx += Math.sin(this.time * 27) * 13 * k;
      hy += Math.cos(this.time * 33) * 9 * k - 14 * k;
      ha += Math.sin(this.time * 19) * 0.1 * k;
      this.emitFire(dt);
      this.scorchIn -= dt;
      if (this.scorchIn <= 0) { this.scorch(0.7); this.scorchIn = 1.05; }
      this.screamIn -= dt;
      if (this.screamIn <= 0) { this.audio.voice(['scream', 'pain3', 'ohno', 'pain2'], this.def.voiceRate * 1.08, { force: true, vol: 1 }); this.screamIn = rand(0.9, 1.25); }
      const flick = 0.5 + 0.5 * Math.sin(this.time * 31) * Math.sin(this.time * 17);
      this.rig.tint = flick > 0.5 ? 0xffc59a : 0xffa978;
      this.glowBack.alpha = (0.34 + flick * 0.16) * k;
      this.night.alpha = 0.55 * k;
      this.noise.x = (this.noise.x + dt * 40) % 256;
      this.noise.y = (this.noise.y - dt * 150) % 256;
      this.heat.scale.x = this.heat.scale.y = 11 * k;
      this.shake = Math.max(this.shake, 4 * k);
      this.faceDirty = true;
      if (this.fire <= 0) {
        this.fire = 0;
        this.world.filters = [];
        this.rig.tint = 0xffffff;
        this.glowBack.alpha = 0;
        this.night.alpha = 0;
        this.audio.stopFire();
        this.audio.voice(['gasp'], this.def.voiceRate, { force: true });
        this.smolder = 9;
        this.setExpression('squint', 'oof', 1.4);
        this.hooks.onFireEnd();
      }
    } else if (this.smolder > 0) {
      this.smolder -= dt;
      if (Math.random() < dt * 9) {
        const pool = Math.random() < 0.65 ? [this.points.head, this.headGroup] : [this.points.body, this.torso];
        const pt = pick(pool[0]);
        const p = this.app.stage.toLocal({ x: pt[0], y: pt[1] }, pool[1]);
        this.frontFx.add(this.tex.smoke, { x: p.x, y: p.y, vx: rand(-14, 14), vy: rand(-80, -40), spin: rand(-0.8, 0.8), life: rand(1, 1.8), from: 0.25 * this.scale, to: 1.5 * this.scale, tint: 0x8a8285, alpha: 0.5 * Math.min(1, this.smolder / 3), fade: 0.35 });
      }
    }

    this.applyAtmosphere();
    this.updateHell(dt, this.ambient);
    this.rig.visible = !this.dead;
    if (this.rigY !== undefined) this.rig.y = this.rigY + this.rise * this.rigDrop;
    const [px, py] = this.def.pivot;
    const [W, H] = this.def.size;
    this.headGroup.position.set(px + clamp(hx, -85, 85), py + clamp(hy, -75, 70));
    this.headGroup.rotation = clamp(ha, -0.45, 0.45);
    this.headGroup.scale.set(1 - hs * 0.55, 1 + hs);
    this.headGroup.skew.set(skew * 0.28, 0);
    this.torso.position.set(W / 2 + clamp(bx, -60, 60), H);
    this.torso.rotation = clamp(ba, -0.12, 0.12);
    this.torso.scale.set(1 - bs * 0.5 - breath * 0.002, 1 + bs + breath * 0.004);

    // نجوم وعصافير الدوار: خلف الرأس ثم أمامه
    const [zx, zy] = this.def.zones.crown;
    const center = this.torso.toLocal({ x: zx, y: zy - 5 }, this.headGroup);
    for (const o of this.orbiters) {
      const on = this.dizzy > 0;
      o.s.visible = on;
      if (!on) continue;
      o.a += dt * 3.4;
      const depth = Math.sin(o.a);
      const layer = depth < 0 ? this.orbitBack : this.orbitFront;
      if (o.s.parent !== layer) layer.addChild(o.s);
      o.s.position.set(center.x + Math.cos(o.a) * 235, center.y + depth * 62 + (o.bird ? Math.sin(o.a * 5) * 8 : 0));
      const scale = (o.bird ? 1.15 : 0.95) * (1 + depth * 0.28);
      o.s.scale.set(o.bird && Math.sin(o.a) > 0 ? -scale : scale, scale);
      o.s.rotation = o.bird ? Math.sin(o.a * 3) * 0.2 : o.a * 2;
      o.s.alpha = Math.min(1, this.dizzy) * (depth < 0 ? 0.75 : 1);
    }

    this.headLayer.update(dt);
    this.bodyLayer.update(dt);
    this.neckLayer.update(dt);
    this.faceTimer = (this.faceTimer || 0) - realDt;
    if (this.faceDirty || (this.headLayer.dirty && this.faceTimer <= 0)) {
      this.composeHead();
      this.headMesh.refreshTexture();
      this.faceDirty = false;
      this.faceTimer = 1 / 24;
    }
    this.bodyTimer = (this.bodyTimer || 0) - realDt;
    if (this.bodyLayer.dirty && this.bodyTimer <= 0) {
      this.composeBody();
      this.bodyMesh.refreshTexture();
      this.bodyTimer = 1 / 20;
    }
    this.headMesh.update(dt);
    this.bodyMesh.update(dt);
    this.drawNeck();
    this.drawFlames();

    for (let i = this.timers.length - 1; i >= 0; i--) {
      const t = this.timers[i];
      t.t += realDt;
      if (t.t >= t.dur) { t.done(); this.timers.splice(i, 1); } else t.step(t.t / t.dur);
    }
    this.frontFx.update(dt);
    this.backFire.update(dt);

    this.shake *= Math.exp(-realDt * 11);
    if (this.shake < 0.3) this.shake = 0;
    const amp = this.calm ? this.shake * 0.2 : this.shake;
    this.world.position.set(rand(-1, 1) * amp, rand(-1, 1) * amp);
    if (this.calm) this.flash.alpha = 0;
    this.flash.alpha = Math.max(0, this.flash.alpha - realDt * 3.2);
    if (this.flash.alpha === 0) this.flash.tint = 0xffffff;
  }
}
