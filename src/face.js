// تعابير الوجه: تُرسم فوق الرسم الأصلي بنفس أسلوب الخط
import { polyPath, TAU, clamp } from './util.js';

// ترتيب خلع الأسنان (0-7 علوية، 8-15 سفلية) ثم 16 ضرساً مخفياً
export const TOOTH_ORDER = [3, 4, 11, 2, 12, 5, 10, 13, 1, 6, 9, 14, 0, 7, 8, 15];
export const MAX_TEETH = 32;

export const swellOf = (n) => Math.log1p((n || 0) / 7);

function patch(ctx, layer, pts, color) {
  ctx.save();
  polyPath(ctx, pts);
  ctx.clip();
  ctx.fillStyle = color;
  ctx.fill();
  // نعيد آثار الضرب والدم فوق رقعة الجلد حتى لا تختفي
  ctx.drawImage(layer.marks, layer.ox, layer.oy);
  ctx.drawImage(layer.blood, layer.ox, layer.oy);
  ctx.restore();
}

function ink(ctx, color, w) {
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
}

function drawBrow(ctx, rig, eye, side, mood, t) {
  const [a, b, c] = eye.brow.map((p) => [...p]);
  const inner = side === 0 ? c : a;
  const outer = side === 0 ? a : c;
  if (mood === 'pain') { inner[1] -= 15; outer[1] += 6; }
  if (mood === 'shock') { a[1] -= 18; b[1] -= 24; c[1] -= 18; }
  if (mood === 'fear') { const q = Math.sin(t * 31 + side) * 2.2; a[1] += q; b[1] += q; c[1] += q; inner[1] -= 24; outer[1] -= 4; }
  if (mood === 'mad') { // حاجب غاضب منخفض وآخر مرفوع يرتجف
    const q = Math.sin(t * 13 + side * 3) * 5;
    if (side === 0) { inner[1] += 13; b[1] += 6; } else { a[1] -= 20 + q; b[1] -= 26 + q; c[1] -= 12 + q; }
  }
  if (mood === 'dizzy') { const s = Math.sin(t * 7 + side * 2) * 6; a[1] += s - 8; c[1] -= s + 8; b[1] -= 8; }
  ink(ctx, rig.ink, 11);
  ctx.beginPath(); ctx.moveTo(...a); ctx.quadraticCurveTo(...b, ...c); ctx.stroke();
  ink(ctx, rig.brow, 6);
  ctx.beginPath(); ctx.moveTo(...a); ctx.quadraticCurveTo(...b, ...c); ctx.stroke();
}

export function drawEyes(ctx, rig, layer, st, t) {
  rig.eyes.forEach((eye, side) => {
    const [cx, cy] = eye.c;
    const [rx, ry] = eye.r;
    const level = swellOf(side === 0 ? st.zones.eyeL : st.zones.eyeR);
    const mode = st.eyes;

    if (mode !== 'idle') {
      patch(ctx, layer, eye.patch, rig.skin);
      if (mode === 'squint') {
        const dir = side === 0 ? 1 : -1; // > <
        ink(ctx, rig.ink, 7);
        ctx.beginPath();
        ctx.moveTo(cx - rx * 0.8 * dir, cy - ry * 0.9);
        ctx.lineTo(cx + rx * 0.55 * dir, cy);
        ctx.lineTo(cx - rx * 0.8 * dir, cy + ry * 0.75);
        ctx.stroke();
        drawBrow(ctx, rig, eye, side, 'pain', t);
      } else if (mode === 'laugh') { // نظرة أهبل: عينان مفتوحتان بحدقتين تائهتين ودموع لا تتوقف
        const R = rx * 0.98;
        ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fillStyle = '#fffdf6'; ctx.fill(); ctx.stroke();
        const dx = side === 0 ? 1 : -1;                         // تحويل (حول) خفيف نحو الأنف
        const px = cx + dx * R * 0.38 + Math.sin(t * 2.3 + side) * R * 0.12, py = cy - R * 0.1 + Math.cos(t * 1.7 + side * 2) * R * 0.1;
        ctx.fillStyle = '#190b07'; ctx.beginPath(); ctx.arc(px, py, R * 0.36, 0, TAU); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(px - R * 0.1, py - R * 0.12, R * 0.1, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(190,228,255,.95)'; ink(ctx, rig.ink, 2.2);
        for (let k = 0; k < 3; k++) { // دموع متتالية دائماً
          const ph = (t * 1.6 + k / 3 + side * 0.2) % 1;
          const ex = cx + (side === 0 ? -1 : 1) * (R * 0.55 + ph * 10), ey = cy + R * 0.7 + ph * 46;
          ctx.beginPath(); ctx.ellipse(ex, ey, 6 * (1 - ph * 0.3), 9 * (1 - ph * 0.3), 0, 0, TAU); ctx.fill(); ctx.stroke();
        }
        drawBrow(ctx, rig, eye, side, 'calm', t);
      } else if (mode === 'closed') {
        ink(ctx, rig.ink, 6);
        ctx.beginPath(); ctx.moveTo(cx - rx, cy - 2); ctx.quadraticCurveTo(cx, cy + ry * 0.9, cx + rx, cy - 2); ctx.stroke();
        drawBrow(ctx, rig, eye, side, 'calm', t);
      } else {
        const R = rx * (mode === 'wide' ? 1.08 : 0.98) * (side === 1 ? 1.08 : 0.95);
        ctx.fillStyle = '#fffdf6';
        ink(ctx, rig.ink, 5);
        ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill(); ctx.stroke();
        if (mode === 'spiral') {
          ink(ctx, rig.ink, 3.6);
          ctx.beginPath();
          const dir = side === 0 ? 1 : -1;
          for (let i = 0; i <= 70; i++) {
            const a = i * 0.27 * dir + t * 11 * dir;
            const r = (i / 70) * R * 0.86;
            const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
            i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
          }
          ctx.stroke();
          drawBrow(ctx, rig, eye, side, 'dizzy', t);
        } else if (mode === 'fear' || mode === 'mad') {
          const mad = mode === 'mad';
          const m = st.madness || 0;
          // عين مجنونة: الأولى أكبر والثانية أصغر، والبؤبؤ نقطة صغيرة ترتجف
          const R2 = R * (mad ? (side === 0 ? 1.12 : 0.86) : 1.1);
          ctx.beginPath(); ctx.arc(cx, cy, R2, 0, TAU); ctx.fillStyle = '#fffdf6'; ctx.fill(); ctx.stroke();
          ink(ctx, 'rgba(200,25,40,.85)', 1.8);
          const veins = mad ? 11 : 7;
          for (let i = 0; i < veins; i++) {
            const a = i * (TAU / veins) + side * 0.6;
            ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * R2 * 0.95, cy + Math.sin(a) * R2 * 0.95);
            ctx.lineTo(cx + Math.cos(a + 0.12) * R2 * 0.45, cy + Math.sin(a + 0.12) * R2 * 0.45); ctx.stroke();
          }
          const amp = mad ? 5 + m * 5 : 3.2;
          const px = cx + Math.sin(t * (mad ? 23 : 61) + side * 2) * amp, py = cy + Math.cos(t * (mad ? 19 : 67) + side) * amp;
          ctx.fillStyle = '#190b07';
          ctx.beginPath(); ctx.arc(px, py, R2 * (mad ? 0.1 : 0.15), 0, TAU); ctx.fill();
          if (mad && m > 0.45) { // العين الأخرى تدور من فرط الجنون
            ink(ctx, rig.ink, 2.6);
            ctx.beginPath();
            const dir = side === 0 ? -1 : 1;
            for (let i = 0; i <= 40; i++) {
              const a = i * 0.34 * dir + t * 9 * dir, r = (i / 40) * R2 * 0.55;
              const x = px + Math.cos(a) * r, y = py + Math.sin(a) * r;
              i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
            }
            ctx.stroke();
          }
          drawBrow(ctx, rig, eye, side, mode, t);
          if (!mad) { // دمعة خوف
            ctx.fillStyle = 'rgba(170,225,255,.9)'; ink(ctx, rig.ink, 2);
            const ty = cy + R2 + 6 + ((t * 40 + side * 17) % 30);
            ctx.beginPath(); ctx.ellipse(cx + (side === 0 ? -rx * 0.55 : rx * 0.55), ty, 4, 6.5, 0, 0, TAU); ctx.fill(); ctx.stroke();
          }
        } else {
          const jx = Math.sin(t * 47 + side) * 2, jy = Math.cos(t * 53 + side) * 2;
          ctx.fillStyle = '#190b07';
          ctx.beginPath(); ctx.arc(cx + jx, cy + jy, R * 0.2, 0, TAU); ctx.fill();
          ink(ctx, 'rgba(190,30,40,.8)', 1.4);
          for (let i = 0; i < 6; i++) {
            const a = i * 1.07 + side;
            ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * R * 0.9, cy + Math.sin(a) * R * 0.9);
            ctx.lineTo(cx + Math.cos(a + 0.18) * R * 0.5, cy + Math.sin(a + 0.18) * R * 0.5); ctx.stroke();
          }
          drawBrow(ctx, rig, eye, side, 'shock', t);
        }
      }
    }

    // جفن متورم وعين سوداء: يزداد مع كل ضربة (منحنى لوغاريتمي بلا سقف)
    if (level > 0.2 && mode !== 'spiral' && mode !== 'wide' && mode !== 'fear' && mode !== 'mad') {
      const closure = clamp(1 - 1 / (1 + level * 0.8), 0, 0.88);
      const puff = 1 + level * 0.15;
      const w = rx * 1.12 * puff;
      const top = cy - ry * 1.35 * puff;
      const edge = cy - ry + ry * 2 * closure;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx - w, cy - 3);
      ctx.bezierCurveTo(cx - w * 0.7, top, cx + w * 0.7, top, cx + w, cy - 3);
      ctx.quadraticCurveTo(cx, edge + ry * 0.45, cx - w, cy - 3);
      const g = ctx.createLinearGradient(0, top, 0, edge);
      g.addColorStop(0, rig.lid);
      g.addColorStop(0.45, level > 1.4 ? '#5d2c5c' : level > 0.7 ? '#8d4a72' : '#bd7474');
      g.addColorStop(1, level > 1.4 ? '#7c3558' : '#b96a70');
      ctx.fillStyle = g;
      ctx.fill();
      ink(ctx, rig.ink, 4);
      ctx.beginPath(); ctx.moveTo(cx - w, cy - 3); ctx.quadraticCurveTo(cx, edge + ry * 0.45, cx + w, cy - 3); ctx.stroke();
      ink(ctx, 'rgba(255,220,215,.55)', 3);
      ctx.beginPath(); ctx.moveTo(cx - w * 0.4, top + ry * 0.7); ctx.quadraticCurveTo(cx, top + ry * 0.35, cx + w * 0.25, top + ry * 0.65); ctx.stroke();
      // انتفاخ تحت العين
      ink(ctx, `rgba(70,22,70,${clamp(0.25 + level * 0.2, 0, 0.75)})`, 4 + level * 1.5);
      ctx.beginPath(); ctx.moveTo(cx - rx, cy + ry * 0.75); ctx.quadraticCurveTo(cx, cy + ry * (1.55 + level * 0.2), cx + rx, cy + ry * 0.7); ctx.stroke();
      ctx.restore();
    }
  });
}

function teethRow(ctx, rig, missing, from, x0, x1, yAt, h, dir) {
  const n = 8;
  const tw = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const x = x0 + i * tw;
    const y = yAt((i + 0.5) / n);
    const idx = from + i;
    if (missing.has(idx)) {
      // فراغ دامٍ مكان السن
      ctx.fillStyle = '#7e0d1c';
      ctx.beginPath(); ctx.ellipse(x + tw / 2, y + dir * 2, tw * 0.45, 3.4, 0, 0, TAU); ctx.fill();
      continue;
    }
    const hh = h * (i === 3 || i === 4 ? 1.12 : i === 0 || i === 7 ? 0.7 : 0.95);
    ctx.fillStyle = idx % 5 === 2 ? '#efe2b8' : '#fbf4dc';
    ink(ctx, rig.ink, 1.5);
    ctx.beginPath();
    ctx.moveTo(x + 0.6, y);
    ctx.lineTo(x + tw - 0.6, y);
    ctx.quadraticCurveTo(x + tw - 0.8, y + dir * hh, x + tw / 2, y + dir * hh);
    ctx.quadraticCurveTo(x + 0.8, y + dir * hh, x + 0.6, y);
    ctx.fill(); ctx.stroke();
  }
}

export function drawMouth(ctx, rig, layer, st, t) {
  const mode = st.mouth;
  const sw = swellOf(st.zones.mouth);
  const lost = st.teethLost;
  if (mode === 'idle' && sw < 0.25 && lost === 0) return;

  const m = rig.mouth;
  patch(ctx, layer, m.patch, rig.mouthSkin);
  const missing = new Set(TOOTH_ORDER.slice(0, Math.min(lost, TOOTH_ORDER.length)));

  const puff = 1 + sw * 0.16;
  let w = m.w * puff;
  let h = 22;
  if (mode === 'idle') h = 8 + Math.min(lost, 8) * 0.9 + sw * 3;
  if (mode === 'ouch') { h = 46; w *= 1.04; }
  if (mode === 'oof') { h = 42; w *= 0.62; }
  if (mode === 'grit') h = 30;
  if (mode === 'dizzy') h = 24 + Math.sin(t * 6) * 3;
  if (mode === 'laugh') { h = 30 + Math.sin(t * 5) * 3; w *= 1.22; }
  if (mode === 'chew') { h = 8 + Math.abs(Math.sin(t * 9)) * 18; w *= 0.92; } // مضغ
  if (mode === 'cold') { h = 11 + Math.abs(Math.sin(t * 36)) * 9; w *= 0.88; }
  if (mode === 'fear') { h = 26 + Math.abs(Math.sin(t * 29)) * 18; w *= 0.8; } // فك يصطك من الرعب
  if (mode === 'mad') { h = 38 + Math.sin(t * 11) * 7; w *= 1.2; }

  ctx.save();
  ctx.translate(m.c[0], m.c[1] + (mode === 'ouch' || mode === 'oof' ? 6 : 0));
  ctx.rotate(m.tilt + (mode === 'dizzy' ? Math.sin(t * 5) * 0.06 : mode === 'mad' ? Math.sin(t * 17) * 0.05 : mode === 'laugh' ? Math.sin(t * 4) * 0.04 : mode === 'fear' ? Math.sin(t * 40) * 0.025 : 0));
  const x0 = -w / 2, x1 = w / 2;
  const topY = (u) => -h * 0.36 - Math.sin(u * Math.PI) * h * 0.12;
  const botY = (u) => h * 0.3 + Math.sin(u * Math.PI) * h * 0.34;

  const shape = () => {
    ctx.beginPath();
    if (mode === 'oof') { ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, TAU); return; }
    ctx.moveTo(x0, 0);
    ctx.bezierCurveTo(x0 * 0.62, -h * 0.66, x1 * 0.62, -h * 0.66, x1, 0);
    ctx.bezierCurveTo(x1 * 0.65, h * 0.86, x0 * 0.65, h * 0.86, x0, 0);
    ctx.closePath();
  };

  // شفاه متورمة: تكبر مع كل ضربة على الفم
  const lip = 4 + sw * 6.5;
  shape();
  ink(ctx, rig.ink, lip + 6); ctx.stroke();
  ink(ctx, sw > 1.5 ? '#8e2f52' : sw > 0.7 ? '#b4485a' : '#b86f66', lip); ctx.stroke();
  if (sw > 0.4) {
    // الشفة السفلى المنتفخة
    ctx.fillStyle = sw > 1.5 ? '#9a3358' : '#bf5662';
    ink(ctx, rig.ink, 3.4);
    ctx.beginPath();
    ctx.ellipse(w * 0.12, (mode === 'oof' ? h / 2 : h * 0.52) + lip * 0.35, w * (0.22 + sw * 0.07), 5 + sw * 7, 0.08, 0, TAU);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,215,215,.7)';
    ctx.beginPath(); ctx.ellipse(w * 0.05, (mode === 'oof' ? h / 2 : h * 0.52) - sw * 2, w * 0.08, 2.2 + sw, -0.3, 0, TAU); ctx.fill();
  }

  shape();
  ctx.fillStyle = '#3d0b12'; ctx.fill();
  ctx.save();
  shape(); ctx.clip();
  if (mode !== 'grit') {
    ctx.fillStyle = '#c63c4a';
    ctx.beginPath(); ctx.ellipse(0, h * 0.5, w * 0.32, h * 0.3, 0, 0, TAU); ctx.fill();
  }
  const th = mode === 'grit' ? h * 0.42 : mode === 'idle' ? Math.max(6, h * 0.5) : 13;
  teethRow(ctx, rig, missing, 0, x0 * 0.8, x1 * 0.8, topY, th, 1);
  if (mode === 'ouch' || mode === 'grit' || mode === 'idle' || mode === 'fear' || mode === 'mad' || mode === 'laugh' || mode === 'cold' || mode === 'chew') {
    teethRow(ctx, rig, missing, 8, x0 * 0.68, x1 * 0.68, mode === 'grit' ? () => h * 0.38 : botY, th * (mode === 'idle' ? 0.6 : 0.8), -1);
  }
  ctx.restore();
  shape(); ink(ctx, rig.ink, 3.4); ctx.stroke();

  if (mode === 'dizzy' || mode === 'mad' || mode === 'laugh') {
    const s = Math.sin(t * (mode === 'mad' ? 14 : 6)) * 5;
    ctx.fillStyle = '#d4525c'; ink(ctx, rig.ink, 3.4);
    ctx.beginPath();
    ctx.moveTo(-w * 0.02, h * 0.28);
    ctx.bezierCurveTo(-w * 0.04 + s, h + 30, w * 0.4 + s, h + 28, w * 0.34, h * 0.2);
    ctx.fill(); ctx.stroke();
    ink(ctx, 'rgba(110,20,30,.8)', 2.4);
    ctx.beginPath(); ctx.moveTo(w * 0.16, h * 0.38); ctx.lineTo(w * 0.18 + s * 0.5, h + 5); ctx.stroke();
  }

  // خيط دم من زاوية الفم
  if (lost > 0 || sw > 0.9) {
    ink(ctx, 'rgba(165,10,28,.95)', 4.5);
    const len = 14 + Math.min(34, lost * 2.2);
    ctx.beginPath(); ctx.moveTo(x1 * 0.78, h * 0.18); ctx.quadraticCurveTo(x1 * 0.9, h * 0.5 + len * 0.4, x1 * 0.8, h * 0.4 + len); ctx.stroke();
    ctx.fillStyle = '#a50a1c';
    ctx.beginPath(); ctx.arc(x1 * 0.8, h * 0.4 + len + 2, 4, 0, TAU); ctx.fill();
  }
  ctx.restore();
}
