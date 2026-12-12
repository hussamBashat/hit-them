// طبقات الضرر: علامات دائمة + دم (يمكن تنظيفه) + جمر متوهج (يخبو)
// كل ضربة ترسم فوق ما سبقها، فلا يوجد "مرحلة أخيرة" تتجمد عندها الآثار.
import { makeCanvas, blot, rand, irand, pick, TAU } from './util.js';

const RED = '170,35,45';
const PURPLE = '86,35,98';
const NAVY = '38,28,70';
const DEEP = '30,8,28';
const GREEN = '128,130,45';

export class DamageLayer {
  constructor(width, height, ox, oy) {
    this.w = width; this.h = height; this.ox = ox; this.oy = oy;
    this.marks = makeCanvas(width, height);
    this.blood = makeCanvas(width, height);
    this.glow = makeCanvas(width, height);
    this.m = this.marks.getContext('2d');
    this.b = this.blood.getContext('2d');
    this.g = this.glow.getContext('2d');
    // الرسم بإحداثيات الصورة الأصلية
    for (const c of [this.m, this.b, this.g]) c.translate(-ox, -oy);
    this.drips = [];
    this.glowLife = 0;
    this.dirty = true;
    this.mask = null; // دالة تتحقق أن النقطة داخل الشخصية
  }

  clearAll() {
    for (const c of [this.m, this.b, this.g]) {
      c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.w, this.h); c.restore();
    }
    this.drips = []; this.glowLife = 0; this.dirty = true;
  }

  // تخفيف جزئي للكدمات والدم (الشفاء بالملوخية)
  fade(marksK, bloodK) {
    for (const [c, k] of [[this.m, marksK], [this.b, bloodK]]) {
      c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = 'destination-out'; c.fillStyle = `rgba(0,0,0,${k})`;
      c.fillRect(0, 0, this.w, this.h); c.restore();
    }
    this.dirty = true;
  }

  cleanBlood() {
    this.b.save(); this.b.setTransform(1, 0, 0, 1, 0, 0); this.b.clearRect(0, 0, this.w, this.h); this.b.restore();
    this.drips = []; this.dirty = true;
  }

  // ───────── علامات الضرب ─────────
  redness(x, y, power) {
    blot(this.m, x + rand(-6, 6), y + rand(-6, 6), rand(24, 38) * (0.8 + power * 0.2), RED, 0.13 + 0.05 * power, rand(0.6, 0.95), rand(-0.7, 0.7));
  }

  bruise(x, y, count) {
    const m = this.m;
    const bx = x + rand(-14, 14), by = y + rand(-12, 12);
    const grow = Math.min(2, 1 + Math.log1p(count / 20) * 0.4);
    if (Math.random() < 0.45) blot(m, bx + rand(-5, 5), by + rand(-5, 5), rand(24, 34) * grow, GREEN, 0.10, rand(0.55, 0.85), rand(-1, 1));
    blot(m, bx, by, rand(15, 25) * grow, PURPLE, 0.2, rand(0.55, 0.85), rand(-1, 1));
    if (count > 6) blot(m, bx + rand(-8, 8), by + rand(-8, 8), rand(9, 17), NAVY, 0.2, rand(0.5, 0.9), rand(-1, 1));
    if (count > 18 && Math.random() < 0.4) blot(m, bx + rand(-12, 12), by + rand(-12, 12), rand(6, 13), DEEP, 0.33, rand(0.5, 1), rand(-1, 1));
    // نمش دموي تحت الجلد
    for (let i = 0; i < Math.min(14, 2 + count / 4); i++) {
      m.fillStyle = `rgba(120,18,45,${rand(0.2, 0.5)})`;
      m.beginPath(); m.arc(bx + rand(-22, 22), by + rand(-17, 17), rand(0.7, 2.1), 0, TAU); m.fill();
    }
  }

  cut(x, y, len = rand(16, 34)) {
    const m = this.m;
    const a = rand(-1.1, 1.1);
    const pts = [];
    for (let i = 0; i <= 4; i++) {
      const t = i / 4 - 0.5;
      pts.push([x + Math.cos(a) * len * t + rand(-2.5, 2.5), y + Math.sin(a) * len * t + rand(-2.5, 2.5)]);
    }
    const stroke = (color, width, dy) => {
      m.strokeStyle = color; m.lineWidth = width; m.lineCap = 'round'; m.lineJoin = 'round';
      m.beginPath(); pts.forEach(([px, py], i) => (i ? m.lineTo(px, py + dy) : m.moveTo(px, py + dy))); m.stroke();
    };
    stroke('rgba(255,200,190,.55)', 6, 1.6);
    stroke('rgba(150,18,30,.95)', 4, 0);
    stroke('rgba(60,5,10,.9)', 1.5, 0);
    // خدوش جانبية
    if (Math.random() < 0.35) {
      m.strokeStyle = 'rgba(140,20,30,.6)'; m.lineWidth = 1.4;
      for (let i = -1; i <= 1; i++) {
        const sx = x + i * 7 + rand(-3, 3);
        m.beginPath(); m.moveTo(sx - 5, y + 8); m.lineTo(sx + 6, y - 9); m.stroke();
      }
    }
  }

  /** غرزة طبية فوق الجروح القديمة */
  stitches(x, y) {
    const m = this.m;
    const a = rand(-0.5, 0.5);
    m.save(); m.translate(x, y); m.rotate(a);
    m.strokeStyle = 'rgba(30,12,14,.9)'; m.lineWidth = 2.4; m.lineCap = 'round';
    m.beginPath(); m.moveTo(-18, 0); m.quadraticCurveTo(0, rand(-3, 3), 18, 0); m.stroke();
    for (let i = -12; i <= 12; i += 8) { m.beginPath(); m.moveTo(i - 2, -6); m.lineTo(i + 2, 6); m.stroke(); }
    m.restore();
  }

  /** كدمة منتفخة (ظل ولمعة) */
  lump(x, y, r) {
    blot(this.m, x, y + r * 0.25, r * 1.15, '120,25,60', 0.2, 0.8);
    blot(this.m, x - r * 0.28, y - r * 0.35, r * 0.45, '255,225,215', 0.4, 0.7, -0.5);
  }

  // ───────── الدم ─────────
  splatter(x, y, r) {
    const b = this.b;
    b.fillStyle = 'rgba(168,12,28,.93)';
    b.beginPath();
    const n = 11;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * TAU;
      const rr = r * (i % 2 ? rand(0.45, 0.75) : rand(0.85, 1.25));
      const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr * 0.85;
      i ? b.quadraticCurveTo(x + Math.cos(a - 0.28) * rr * 1.1, y + Math.sin(a - 0.28) * rr, px, py) : b.moveTo(px, py);
    }
    b.fill();
    for (let i = 0; i < irand(3, 7); i++) {
      const a = rand(0, TAU), d = rand(r * 1.2, r * 2.8);
      b.beginPath(); b.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, rand(0.8, 2.8), 0, TAU); b.fill();
    }
    b.fillStyle = 'rgba(255,170,170,.55)';
    b.beginPath(); b.ellipse(x - r * 0.25, y - r * 0.3, r * 0.28, r * 0.16, -0.6, 0, TAU); b.fill();
    this.dirty = true;
  }

  /** قطرة تسيل وتترك أثراً دائماً حتى التنظيف */
  drip(x, y, size = rand(1.9, 3.4)) {
    if (this.drips.length > 36) this.drips.shift();
    this.drips.push({ x, y, r: size, v: rand(16, 34), left: rand(25, 115), wob: rand(0, TAU) });
  }

  // ───────── الحروق ─────────
  soot(x, y, r) {
    blot(this.m, x, y, r, '28,16,12', rand(0.2, 0.38), rand(0.6, 1), rand(-1, 1));
    blot(this.m, x + rand(-r, r) * 0.5, y + rand(-r, r) * 0.5, r * 0.55, '12,6,4', rand(0.22, 0.45), rand(0.5, 1), rand(-1, 1));
    this.m.fillStyle = 'rgba(15,8,5,.55)';
    for (let i = 0; i < 12; i++) {
      this.m.beginPath(); this.m.arc(x + rand(-r, r), y + rand(-r, r), rand(0.6, 2), 0, TAU); this.m.fill();
    }
    this.dirty = true;
  }

  /** حرق جلدي: هالة وردية + قلب متفحم + فقاعات */
  burn(x, y, r) {
    const m = this.m;
    blot(m, x, y, r * 1.35, '196,62,55', 0.38, 0.8, rand(-1, 1));
    m.save();
    m.fillStyle = 'rgba(92,34,24,.62)';
    m.beginPath();
    for (let i = 0; i <= 12; i++) {
      const a = (i / 12) * TAU, rr = r * rand(0.45, 0.85);
      const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr * 0.75;
      i ? m.lineTo(px, py) : m.moveTo(px, py);
    }
    m.fill(); m.restore();
    blot(m, x + rand(-4, 4), y + rand(-4, 4), r * 0.55, '20,8,4', 0.7, 0.7);
    for (let i = 0; i < irand(2, 5); i++) {
      const px = x + rand(-r, r), py = y + rand(-r, r) * 0.8, pr = rand(2.5, 5.5);
      m.fillStyle = 'rgba(236,142,128,.9)'; m.beginPath(); m.arc(px, py, pr, 0, TAU); m.fill();
      m.strokeStyle = 'rgba(100,30,22,.75)'; m.lineWidth = 1; m.stroke();
      m.fillStyle = 'rgba(255,240,225,.9)'; m.beginPath(); m.arc(px - pr * 0.3, py - pr * 0.35, pr * 0.28, 0, TAU); m.fill();
    }
    this.ember(x, y, r);
    this.dirty = true;
  }

  ember(x, y, r) {
    const g = this.g;
    let px = x + rand(-r, r) * 0.6, py = y + rand(-r, r) * 0.6;
    const pts = [[px, py]];
    for (let i = 0; i < 4; i++) { px += rand(-r, r) * 0.5; py += rand(-r, r) * 0.45; pts.push([px, py]); }
    const line = (ctx, color, w) => {
      ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); pts.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b))); ctx.stroke();
    };
    line(this.m, 'rgba(30,8,3,.85)', 3.4);
    line(g, 'rgba(255,90,0,.7)', 5);
    line(g, 'rgba(255,225,120,.95)', 1.8);
    this.glowLife = 1;
  }

  // ───────── ملابس ─────────
  dirtPrint(x, y, rot) {
    const m = this.m;
    m.save(); m.translate(x, y); m.rotate(rot);
    m.fillStyle = 'rgba(48,32,28,.2)';
    for (let i = 0; i < 4; i++) { m.beginPath(); m.ellipse(-21 + i * 14, -9 + Math.abs(i - 1.5) * 2, 7, 10, 0, 0, TAU); m.fill(); }
    m.beginPath(); m.ellipse(0, 10, 27, 12, 0, 0, TAU); m.fill();
    m.restore();
    blot(m, x, y, 44, '55,38,30', 0.14, 0.75, rot);
    this.dirty = true;
  }

  tear(x, y, size = rand(16, 34)) {
    const m = this.m;
    const a = rand(-1.4, 1.4);
    m.save(); m.translate(x, y); m.rotate(a);
    const path = (s) => {
      m.beginPath(); m.moveTo(-size * s, 0);
      m.lineTo(-size * 0.45 * s, -size * 0.16 * s); m.lineTo(-size * 0.15 * s, -size * 0.38 * s);
      m.lineTo(size * 0.2 * s, -size * 0.12 * s); m.lineTo(size * s, rand(-2, 2));
      m.lineTo(size * 0.3 * s, size * 0.2 * s); m.lineTo(size * 0.05 * s, size * 0.42 * s);
      m.lineTo(-size * 0.4 * s, size * 0.14 * s); m.closePath();
    };
    path(1); m.fillStyle = pick(['#c48f72', '#e9e2d2', '#b57f63']); m.fill();
    m.strokeStyle = 'rgba(25,12,16,.95)'; m.lineWidth = 3; m.lineJoin = 'round'; m.stroke();
    m.strokeStyle = 'rgba(60,30,35,.8)'; m.lineWidth = 1.2;
    for (let i = 0; i < 4; i++) { m.beginPath(); const t = rand(-size, size) * 0.6; m.moveTo(t, -size * 0.2); m.lineTo(t + rand(-4, 4), size * 0.2); m.stroke(); }
    m.restore();
    this.dirty = true;
  }

  update(dt) {
    if (this.drips.length) {
      const b = this.b;
      for (let i = this.drips.length - 1; i >= 0; i--) {
        const d = this.drips[i];
        const step = d.v * dt;
        d.wob += dt * 7;
        const nx = d.x + Math.sin(d.wob) * step * 0.18;
        const ny = d.y + step;
        d.left -= step;
        if (this.mask && !this.mask(nx, ny + d.r)) d.left = 0;
        b.strokeStyle = 'rgba(145,10,26,.86)'; b.lineCap = 'round'; b.lineWidth = d.r * 1.5;
        b.beginPath(); b.moveTo(d.x, d.y); b.lineTo(nx, ny); b.stroke();
        d.x = nx; d.y = ny;
        d.v *= 1 - dt * 0.25;
        d.r *= 1 - dt * 0.12;
        if (d.left <= 0) {
          b.fillStyle = 'rgba(150,8,24,.96)'; b.beginPath(); b.ellipse(d.x, d.y, d.r * 1.15, d.r * 1.45, 0, 0, TAU); b.fill();
          b.fillStyle = 'rgba(255,180,180,.7)'; b.beginPath(); b.arc(d.x - d.r * 0.35, d.y - d.r * 0.4, d.r * 0.3, 0, TAU); b.fill();
          this.drips.splice(i, 1);
        }
      }
      this.dirty = true;
    }
    if (this.glowLife > 0) {
      this.glowLife = Math.max(0, this.glowLife - dt / 11);
      if (this.glowLife === 0) {
        this.g.save(); this.g.setTransform(1, 0, 0, 1, 0, 0); this.g.clearRect(0, 0, this.w, this.h); this.g.restore();
      }
      this.dirty = true;
    }
  }

  serialize() {
    const url = (c) => c.toDataURL('image/webp', 0.85);
    return { marks: url(this.marks), blood: url(this.blood) };
  }

  restore(data, loadImage) {
    if (!data) return Promise.resolve();
    const put = async (ctx, url) => {
      if (!url) return;
      const img = await loadImage(url);
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(img, 0, 0); ctx.restore();
      this.dirty = true;
    };
    return Promise.all([put(this.m, data.marks), put(this.b, data.blood)]).catch(() => {});
  }
}
