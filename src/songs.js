// مشغّل الأغاني: الأغاني تحددها أنت في config.js. افتراضياً تعمل كل الأغاني لكل المدن والشخصيات،
// ويمكنك تخصيص أغنية بمدن/شخصيات معيّنة. لكل أغنية درجات وتأثيرات خاصة (تُشتق تلقائياً من اسمها إن لم تحددها).
const base = (u) => decodeURIComponent(String(u).split(/[?#]/)[0].split('/').pop() || '').replace(/\.[a-z0-9]+$/i, '');

export const STYLES = ['tremble', 'rage', 'laugh', 'cry', 'dizzy', 'burn'];

function hash(str) {
  let h = 2166136261;
  for (const ch of String(str)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** درجات مختلفة لكل أغنية، ثابتة لنفس الاسم */
function derive(title) {
  const h = hash(title);
  const r = (n) => ((h >>> n) & 255) / 255;
  return {
    style: STYLES[h % STYLES.length],
    fear: +(0.7 + r(3) * 0.9).toFixed(2),    // سرعة وشدة الرعب
    fire: +(0.6 + r(11) * 1.0).toFixed(2),   // قوة النار التحضيرية / احتراق القبر
    mad: +(0.7 + r(19) * 1.1).toFixed(2),    // مقدار الجنون الذي تضيفه
    charge: +(0.8 + r(5) * 0.8).toFixed(2),  // تسريع شحن كرت اللعنة
    reactAfter: 3,                           // يبدأ التفاعل بعد كم ثانية
  };
}

/** يقبل نصاً (مسار الملف) أو كائناً {src, title, characters, cities, style, fear, fire, mad, charge, reactAfter} */
export function normalizeSongs(list) {
  return (Array.isArray(list) ? list : [])
    .map((s) => {
      const o = typeof s === 'string' ? { src: s } : s;
      if (!o || !o.src) return null;
      const title = o.title || base(o.src);
      return { ...derive(title), ...o, title };
    })
    .filter(Boolean);
}

export class SongPlayer {
  /** hooks: onStart(song), onEnd(song, playedSeconds), onError(song) */
  constructor(hooks) {
    this.hooks = hooks;
    this.list = [];
    this.index = -1;
    this.el = null;
    this.current = null;
    this.muted = false;
    this.blobUrl = null;
  }

  get playing() { return !!this.current; }
  get has() { return this.list.length > 0; }
  get time() { return this.el?.currentTime || 0; }

  /** تُصفّى الأغاني حسب الشخصية والمدينة: بدون تخصيص = تعمل للجميع */
  setList(list, ctx = {}) {
    this.stop();
    const ok = (arr, v) => !Array.isArray(arr) || !arr.length || arr.includes(v);
    this.list = normalizeSongs(list).filter((s) => ok(s.characters, ctx.character) && ok(s.cities, ctx.city));
    this.index = -1;
  }

  setMuted(m) { this.muted = m; if (this.el) this.el.muted = m; }

  play(song) {
    this.finish(false);
    const el = new Audio();
    el.preload = 'auto';
    el.volume = 0.9;
    el.muted = this.muted;
    el.src = song.src;
    this.el = el;
    this.current = song;
    const fail = () => { if (this.el !== el) return; const s = this.current; this.finish(false, true); if (s) this.hooks.onError(s); };
    el.addEventListener('ended', () => { if (this.el !== el) return; this.finish(true); if (this.list.includes(song)) this.next(); });
    el.addEventListener('error', fail);
    this.hooks.onStart(song);
    el.play().catch(fail);
  }

  /** التالي من القائمة (يعيد من البداية بعد الأخيرة) */
  next() {
    if (!this.list.length) return false;
    this.index = (this.index + 1) % this.list.length;
    this.play(this.list[this.index]);
    return true;
  }

  playFile(file) {
    if (this.blobUrl) URL.revokeObjectURL(this.blobUrl);
    this.blobUrl = URL.createObjectURL(file);
    const title = file.name.replace(/\.[a-z0-9]+$/i, '');
    this.play({ ...derive(title), title, src: this.blobUrl, local: true });
  }

  stop() { this.finish(false); }

  finish(natural, failed = false) {
    const el = this.el, song = this.current;
    if (!el || !song) return;
    this.el = null; this.current = null;
    const played = failed ? 0 : natural ? el.duration || 0 : el.currentTime || 0;
    el.pause();
    el.removeAttribute('src');
    el.load();
    this.hooks.onEnd(song, played);
  }
}
