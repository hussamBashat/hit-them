// الجسيمات ورسومات المؤثرات (تُولّد برمجياً مرة واحدة)
import { Container, Sprite, Texture, Text } from 'pixi.js';
import { makeCanvas, rand, TAU } from './util.js';

const INK = '#1a0f12';

function tex(w, h, draw) {
  const c = makeCanvas(w, h);
  draw(c.getContext('2d'), w, h);
  return Texture.from(c);
}

function star(ctx, x, y, outer, inner, points) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 ? inner : outer;
    const a = (i / (points * 2)) * TAU - Math.PI / 2;
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath();
}

function softCircle(ctx, w, stops) {
  const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
  stops.forEach(([o, c]) => g.addColorStop(o, c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, w);
}

function outlined(ctx, fill, lw = 6) {
  ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.fillStyle = fill; ctx.fill(); ctx.stroke();
}

function glove(ctx) {
  // قبضة تتجه نحو اليسار
  ctx.beginPath(); ctx.roundRect(150, 62, 78, 82, 14); outlined(ctx, '#e9dfc9', 7);
  ctx.beginPath(); ctx.moveTo(172, 66); ctx.lineTo(172, 140); ctx.lineWidth = 4; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(158, 44);
  ctx.bezierCurveTo(110, 8, 30, 20, 20, 82);
  ctx.bezierCurveTo(10, 146, 60, 184, 112, 172);
  ctx.bezierCurveTo(146, 166, 168, 140, 166, 108);
  ctx.closePath();
  outlined(ctx, '#d3263c', 8);
  ctx.beginPath(); ctx.moveTo(52, 112); ctx.bezierCurveTo(66, 82, 118, 86, 128, 112); ctx.bezierCurveTo(138, 142, 92, 152, 80, 134);
  outlined(ctx, '#b51d33', 6);
  ctx.beginPath(); ctx.ellipse(66, 52, 26, 13, -0.5, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fill();
}

function palm(ctx) {
  const skin = '#d9a27f';
  const finger = (x, y, len, a, w) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    ctx.beginPath(); ctx.roundRect(-len, -w / 2, len + 10, w, w / 2); outlined(ctx, skin, 6);
    ctx.restore();
  };
  finger(110, 60, 82, 0.16, 28); finger(106, 90, 94, 0.04, 30); finger(110, 120, 90, -0.06, 29); finger(118, 146, 70, -0.2, 26);
  finger(150, 62, 62, 0.98, 32);
  ctx.beginPath(); ctx.ellipse(132, 106, 52, 56, 0, 0, TAU); outlined(ctx, skin, 6);
  ctx.beginPath(); ctx.roundRect(166, 74, 64, 66, 10); outlined(ctx, '#5a2a40', 6);
  ctx.beginPath(); ctx.moveTo(112, 84); ctx.quadraticCurveTo(138, 108, 118, 140); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(80,35,25,.6)'; ctx.stroke();
}

export function buildTextures() {
  return {
    ghost: tex(240, 330, (c) => {
      // شبح خائف: جسم شفاف مموّج، عينان واسعتان، فم مصرّخ، ذراعان مرفوعتان
      const body = () => {
        c.beginPath();
        c.moveTo(38, 300);
        c.bezierCurveTo(26, 190, 24, 70, 120, 34);
        c.bezierCurveTo(216, 70, 214, 190, 202, 300);
        c.quadraticCurveTo(184, 280, 168, 306);
        c.quadraticCurveTo(150, 330, 134, 300);
        c.quadraticCurveTo(118, 276, 102, 304);
        c.quadraticCurveTo(84, 328, 68, 298);
        c.quadraticCurveTo(54, 278, 38, 300);
        c.closePath();
      };
      const g = c.createLinearGradient(0, 30, 0, 320);
      g.addColorStop(0, 'rgba(244,250,255,.96)'); g.addColorStop(1, 'rgba(160,196,236,.7)');
      c.lineJoin = 'round'; c.lineCap = 'round';
      // ذراعان
      c.fillStyle = 'rgba(226,240,255,.92)'; c.strokeStyle = INK; c.lineWidth = 6;
      for (const sx of [-1, 1]) {
        c.beginPath();
        c.moveTo(120 + sx * 82, 170);
        c.bezierCurveTo(120 + sx * 112, 150, 120 + sx * 112, 96, 120 + sx * 98, 78);
        c.bezierCurveTo(120 + sx * 90, 70, 120 + sx * 76, 82, 120 + sx * 82, 98);
        c.bezierCurveTo(120 + sx * 82, 120, 120 + sx * 70, 140, 120 + sx * 62, 170);
        c.closePath(); c.fill(); c.stroke();
      }
      body(); c.fillStyle = g; c.fill(); c.stroke();
      // العينان
      for (const x of [88, 152]) {
        c.fillStyle = '#fff'; c.lineWidth = 5;
        c.beginPath(); c.ellipse(x, 120, 21, 27, 0, 0, TAU); c.fill(); c.stroke();
        c.fillStyle = INK; c.beginPath(); c.arc(x + (x < 120 ? 4 : -4), 126, 5.5, 0, TAU); c.fill();
      }
      c.lineWidth = 6; c.strokeStyle = INK;
      c.beginPath(); c.moveTo(66, 84); c.quadraticCurveTo(84, 66, 108, 80); c.stroke();
      c.beginPath(); c.moveTo(174, 84); c.quadraticCurveTo(156, 66, 132, 80); c.stroke();
      // فم مصرّخ
      c.fillStyle = '#3a1020'; c.lineWidth = 5;
      c.beginPath(); c.ellipse(120, 188, 24, 34, 0, 0, TAU); c.fill(); c.stroke();
      c.fillStyle = '#d4525c'; c.beginPath(); c.ellipse(120, 208, 14, 12, 0, 0, TAU); c.fill();
      // عرق بارد
      c.fillStyle = 'rgba(170,225,255,.95)'; c.lineWidth = 3;
      for (const [x, y] of [[48, 96], [196, 110], [58, 150]]) {
        c.beginPath(); c.moveTo(x, y - 12); c.quadraticCurveTo(x + 9, y + 2, x, y + 8); c.quadraticCurveTo(x - 9, y + 2, x, y - 12); c.fill(); c.stroke();
      }
    }),
    soft: tex(64, 64, (c, w) => softCircle(c, w, [[0, 'rgba(255,255,255,1)'], [0.5, 'rgba(255,255,255,.55)'], [1, 'rgba(255,255,255,0)']])),
    smoke: tex(96, 96, (c, w) => {
      for (let i = 0; i < 9; i++) {
        const x = 48 + rand(-20, 20), y = 48 + rand(-20, 20), r = rand(14, 28);
        const g = c.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = g; c.fillRect(0, 0, w, w);
      }
    }),
    flame: tex(80, 128, (c) => {
      c.translate(40, 82);
      const g = c.createRadialGradient(0, 8, 2, 0, -6, 62);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,.8)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.filter = 'blur(3px)';
      c.beginPath(); c.moveTo(0, -76); c.bezierCurveTo(8, -40, 36, -20, 32, 10); c.bezierCurveTo(28, 44, -28, 44, -32, 10); c.bezierCurveTo(-36, -20, -6, -40, 0, -76); c.fill();
    }),
    burst: tex(256, 256, (c) => {
      star(c, 128, 128, 122, 58, 11); outlined(c, '#ffd23f', 7);
      star(c, 128, 128, 74, 34, 9); c.fillStyle = '#fffdf0'; c.fill();
    }),
    star: tex(64, 64, (c) => { star(c, 32, 33, 28, 12, 5); outlined(c, '#ffd23f', 5); }),
    bird: tex(80, 64, (c) => {
      c.beginPath(); c.ellipse(36, 36, 22, 18, 0, 0, TAU); outlined(c, '#ffd23f', 4);
      c.beginPath(); c.moveTo(56, 30); c.lineTo(74, 36); c.lineTo(56, 44); c.closePath(); outlined(c, '#f0762b', 3);
      c.beginPath(); c.moveTo(18, 34); c.quadraticCurveTo(26, 4, 44, 30); outlined(c, '#f4b52c', 4);
      c.beginPath(); c.arc(46, 29, 4, 0, TAU); c.fillStyle = INK; c.fill();
    }),
    ring: tex(128, 128, (c) => { c.lineWidth = 9; c.strokeStyle = '#fff4cf'; c.beginPath(); c.arc(64, 64, 56, 0, TAU); c.stroke(); }),
    drop: tex(24, 36, (c) => { c.beginPath(); c.moveTo(12, 2); c.bezierCurveTo(16, 14, 22, 18, 22, 25); c.arc(12, 25, 10, 0, Math.PI); c.bezierCurveTo(2, 18, 8, 14, 12, 2); c.fillStyle = '#b30f24'; c.fill(); c.fillStyle = 'rgba(255,190,190,.8)'; c.beginPath(); c.arc(8, 24, 3, 0, TAU); c.fill(); }),
    water: tex(24, 36, (c) => { c.beginPath(); c.moveTo(12, 2); c.bezierCurveTo(16, 14, 22, 18, 22, 25); c.arc(12, 25, 10, 0, Math.PI); c.bezierCurveTo(2, 18, 8, 14, 12, 2); c.fillStyle = '#ffffff'; c.fill(); c.strokeStyle = 'rgba(120,110,60,.55)'; c.lineWidth = 1.5; c.stroke(); c.fillStyle = 'rgba(255,255,255,.95)'; c.beginPath(); c.arc(8, 24, 3, 0, TAU); c.fill(); }),
    demon: tex(260, 300, (c) => {
      // شيطان بصورة ظلية: قرنان، عينان متوهجتان، ابتسامة مسنّنة
      c.lineJoin = 'round';
      c.fillStyle = '#0a0207'; c.strokeStyle = '#4a0f1c'; c.lineWidth = 5;
      c.beginPath(); c.moveTo(30, 300); c.bezierCurveTo(20, 230, 60, 200, 100, 196); c.lineTo(160, 196); c.bezierCurveTo(200, 200, 240, 230, 230, 300); c.closePath(); c.fill(); c.stroke();
      for (const sx of [-1, 1]) { // القرنان
        c.beginPath(); c.moveTo(130 + sx * 52, 92); c.bezierCurveTo(130 + sx * 84, 70, 130 + sx * 92, 30, 130 + sx * 70, 4); c.bezierCurveTo(130 + sx * 66, 40, 130 + sx * 44, 58, 130 + sx * 28, 66); c.closePath(); c.fill(); c.stroke();
      }
      c.beginPath(); c.ellipse(130, 140, 68, 74, 0, 0, TAU); c.fill(); c.stroke();
      c.fillStyle = '#ffcc33'; c.shadowColor = '#ff5a00'; c.shadowBlur = 16;
      for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(130 + sx * 14, 128); c.lineTo(130 + sx * 52, 112); c.lineTo(130 + sx * 44, 140); c.closePath(); c.fill(); }
      c.shadowBlur = 0;
      c.fillStyle = '#e8d7b0';
      c.beginPath(); c.moveTo(82, 170); c.quadraticCurveTo(130, 204, 178, 170); c.lineTo(170, 176); for (let i = 0; i < 7; i++) c.lineTo(166 - i * 12.4, i % 2 ? 176 : 190); c.closePath(); c.fill();
    }),
    sweat: tex(24, 36, (c) => { c.beginPath(); c.moveTo(12, 2); c.bezierCurveTo(16, 14, 21, 18, 21, 25); c.arc(12, 25, 9, 0, Math.PI); c.bezierCurveTo(3, 18, 8, 14, 12, 2); outlined(c, '#aee4ff', 2.5); }),
    tooth: tex(40, 48, (c) => {
      c.beginPath(); c.moveTo(6, 10); c.bezierCurveTo(10, 0, 30, 0, 34, 10); c.bezierCurveTo(36, 20, 30, 24, 30, 28); c.lineTo(27, 44); c.lineTo(21, 30); c.lineTo(14, 44); c.lineTo(10, 28); c.bezierCurveTo(10, 24, 4, 20, 6, 10); c.closePath();
      outlined(c, '#fbf3da', 3.5);
      c.fillStyle = '#a50a1c'; c.beginPath(); c.arc(14, 42, 3, 0, TAU); c.arc(27, 42, 3, 0, TAU); c.fill();
    }),
    stain: tex(64, 24, (c) => { c.fillStyle = 'rgba(130,8,22,.85)'; c.beginPath(); c.ellipse(32, 12, 22, 7, 0, 0, TAU); c.fill(); c.beginPath(); c.ellipse(9, 9, 5, 2.5, 0, 0, TAU); c.fill(); c.beginPath(); c.ellipse(55, 16, 6, 3, 0, 0, TAU); c.fill(); }),
    glove: tex(240, 200, glove),
    palm: tex(240, 200, palm),
  };
}

export class Particles {
  constructor() {
    this.view = new Container();
    this.list = [];
    this.floor = 1e9;
  }

  add(texture, o) {
    const s = new Sprite(texture);
    s.anchor.set(0.5);
    s.position.set(o.x, o.y);
    s.rotation = o.rot ?? 0;
    s.tint = o.tint ?? 0xffffff;
    s.blendMode = o.blend ?? 'normal';
    const p = {
      s, vx: o.vx ?? 0, vy: o.vy ?? 0, g: o.g ?? 0, drag: o.drag ?? 0, spin: o.spin ?? 0,
      life: 0, max: o.life ?? 1, from: o.from ?? 1, to: o.to ?? o.from ?? 1,
      alpha: o.alpha ?? 1, fade: o.fade ?? 0.6, bounce: o.bounce, floor: o.floor, colors: o.colors,
      onLand: o.onLand,
    };
    s.scale.set(p.from);
    s.alpha = p.alpha;
    this.view.addChild(s);
    this.list.push(p);
    // حد أقصى لحماية الأجهزة الضعيفة
    if (this.list.length > 520) this.remove(0);
    return p;
  }

  remove(i) {
    const [p] = this.list.splice(i, 1);
    p.s.destroy();
  }

  clear() { while (this.list.length) this.remove(0); }

  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.life += dt;
      const u = p.life / p.max;
      if (u >= 1) { this.remove(i); continue; }
      p.vy += p.g * dt;
      if (p.drag) { const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy *= d; }
      p.s.x += p.vx * dt;
      p.s.y += p.vy * dt;
      p.s.rotation += p.spin * dt;
      const floor = p.floor ?? this.floor;
      if (p.g > 0 && p.s.y > floor && p.vy > 0) {
        if (p.onLand) { p.onLand(p); this.remove(i); continue; }
        if (p.bounce) { p.s.y = floor; p.vy = -p.vy * p.bounce; p.vx *= 0.65; p.spin *= 0.6; if (Math.abs(p.vy) < 40) { p.vy = 0; p.g = 0; p.vx = 0; p.spin = 0; } }
      }
      p.s.scale.set(p.from + (p.to - p.from) * u);
      p.s.alpha = p.alpha * (u < p.fade ? 1 : 1 - (u - p.fade) / (1 - p.fade));
      if (p.colors) p.s.tint = p.colors[Math.min(p.colors.length - 1, Math.floor(u * p.colors.length))];
    }
  }
}

export function comicWord(text, { size = 46, fill = '#ffd23f' } = {}) {
  const t = new Text({
    // علامة RLM تبقي علامات الترقيم في مكانها الصحيح داخل القماش
    text: `\u200F${text}\u200F`,
    style: {
      fontFamily: 'Lalezar, Cairo, Tahoma, sans-serif',
      fontSize: size,
      fill,
      stroke: { color: INK, width: Math.max(5, size * 0.16), join: 'round' },
      padding: 18,
    },
  });
  t.anchor.set(0.5);
  return t;
}
