// مشغّل التسجيلات الحقيقية (CC0) عبر Web Audio
import { SFX } from 'virtual:assets';
import { pick, rand } from './util.js';

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.buffers = {};
    this.enabled = true;
    this.voiceUntil = 0;
    this.loading = null;
  }

  /** يجب استدعاؤها من حدث لمس/نقر (سياسة المتصفحات) */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createDynamicsCompressor();
      this.master.threshold.value = -12;
      this.master.ratio.value = 5;
      this.out = this.ctx.createGain();
      this.out.gain.value = 0.9;
      this.master.connect(this.out);
      this.out.connect(this.ctx.destination);
      this.loading = this.load();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  async load() {
    await Promise.all(Object.entries(SFX).map(async ([name, url]) => {
      try {
        const bin = atob(url.slice(url.indexOf(',') + 1));
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        this.buffers[name] = await this.ctx.decodeAudioData(bytes.buffer);
      } catch (e) {
        console.warn('تعذر فك ملف الصوت', name, e);
      }
    }));
  }

  play(name, { vol = 1, rate = 1, delay = 0, loop = false } = {}) {
    if (!this.enabled || !this.ctx || !this.buffers[name]) return null;
    const src = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    src.buffer = this.buffers[name];
    src.playbackRate.value = rate;
    src.loop = loop;
    gain.gain.value = vol;
    src.connect(gain);
    gain.connect(this.master);
    src.start(this.ctx.currentTime + delay);
    return { src, gain };
  }

  any(names, opts = {}) {
    return this.play(pick(names), { ...opts, rate: (opts.rate ?? 1) * rand(0.93, 1.08) });
  }

  /** صوت الشخصية: لا تتداخل الصرخات إلا للضربات القوية */
  voice(names, rate, { vol = 0.8, force = false, delay = 0.02 } = {}) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (!force && now < this.voiceUntil) return;
    const name = pick(names);
    const r = rate * rand(0.94, 1.07);
    if (this.play(name, { vol, rate: r, delay })) this.voiceUntil = now + this.buffers[name].duration / r * 0.8;
  }

  punch(power) {
    if (power >= 2) {
      this.any(['heavy0', 'heavy1', 'heavy2'], { vol: 1 });
      this.any(['body0', 'body1', 'body2'], { vol: 0.9, rate: 0.8 });
    } else {
      this.any(['punch0', 'punch1', 'punch2', 'punch3'], { vol: 0.95 });
    }
  }

  slap() {
    this.any(['slap0', 'slap1', 'slap2'], { vol: 1 });
    this.any(['punch0', 'punch1'], { vol: 0.35, rate: 1.4 });
  }

  tooth() {
    this.any(['crack0', 'crack1', 'crack2'], { vol: 1, rate: 1.15 });
    this.any(['tink0', 'tink1', 'tink2'], { vol: 0.55, rate: 1.5, delay: 0.55 });
    this.any(['tink0', 'tink1', 'tink2'], { vol: 0.3, rate: 1.7, delay: 0.8 });
  }

  startFire() {
    this.stopFire();
    this.play('fire0', { vol: 1 });
    this.play('fire1', { vol: 0.8, delay: 0.5, rate: 0.85 });
    const bed = this.play('crackle', { vol: 0.9, loop: true, rate: 0.8 });
    if (bed) {
      // هدير النار: ضجيج مفلتر تحت الفرقعة
      const len = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.2; }
      const roar = this.ctx.createBufferSource();
      const g = this.ctx.createGain();
      roar.buffer = buf; roar.loop = true; g.gain.value = 0.5;
      roar.connect(g); g.connect(this.master); roar.start();
      this.fire = [bed, { src: roar, gain: g }];
    }
  }

  stopFire() {
    if (!this.fire) return;
    const t = this.ctx.currentTime;
    for (const { src, gain } of this.fire) {
      gain.gain.setValueAtTime(gain.gain.value, t);
      gain.gain.linearRampToValueAtTime(0, t + 0.8);
      src.stop(t + 0.85);
    }
    this.fire = null;
  }

  /** هسهسة نار خفيفة تزيد بالتدريج أثناء الأغنية (0..1) */
  setAmbient(v) {
    if (!this.ctx) return;
    if (!this.enabled) v = 0;
    if (v > 0.02 && !this.amb && this.buffers.crackle) {
      const bed = this.play('crackle', { vol: 0.0001, loop: true, rate: 0.7 });
      if (bed) this.amb = bed;
    }
    if (!this.amb) return;
    this.amb.gain.gain.setTargetAtTime(v * 0.42, this.ctx.currentTime, 0.25);
    if (v <= 0.02) {
      const a = this.amb; this.amb = null;
      a.src.stop(this.ctx.currentTime + 0.8);
    }
  }

  // ───── أصوات مولّدة برمجياً (ماء، ضحك، رياح، اصطكاك) ─────
  noiseBuf() {
    if (!this.noise) {
      const len = this.ctx.sampleRate * 2;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    return this.noise;
  }

  /** دفقة ماء قوية على الوجه: انفجار ضجيج + فقاعات */
  splash() {
    if (!this.enabled || !this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const burst = (type, f0, f1, q, vol, dur, delay = 0) => {
      const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      src.buffer = this.noiseBuf(); src.loop = true;
      f.type = type; f.Q.value = q;
      f.frequency.setValueAtTime(f0, t + delay);
      f.frequency.exponentialRampToValueAtTime(f1, t + delay + dur);
      g.gain.setValueAtTime(0.0001, t + delay);
      g.gain.exponentialRampToValueAtTime(vol, t + delay + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t + delay + dur);
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(t + delay, Math.random()); src.stop(t + delay + dur + 0.05);
    };
    burst('bandpass', 2600, 700, 0.7, 0.9, 1.3);
    burst('lowpass', 900, 200, 0.5, 0.8, 1.0, 0.02);
    burst('highpass', 4200, 2200, 0.7, 0.25, 0.7, 0.12);
    for (let i = 0; i < 14; i++) {
      const s = t + 0.25 + Math.random() * 1.1, o = c.createOscillator(), g = c.createGain();
      const f = rand(280, 700);
      o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(f * 2.2, s + 0.07);
      g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.09, s + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.09);
      o.connect(g); g.connect(this.master); o.start(s); o.stop(s + 0.1);
    }
    this.play('wipe', { vol: 0.5, rate: 0.7, delay: 0.1 });
  }

  /** مضغة واحدة: خشخشة قصيرة + نقرة منخفضة */
  chew() {
    if (!this.enabled || !this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = this.noiseBuf();
    f.type = 'bandpass'; f.frequency.value = rand(500, 900); f.Q.value = 1.2;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.55, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    src.connect(f); f.connect(g); g.connect(this.master); src.start(t, Math.random()); src.stop(t + 0.15);
    const o = c.createOscillator(), og = c.createGain();
    o.frequency.setValueAtTime(170, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.1);
    og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.25, t + 0.01); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(og); og.connect(this.master); o.start(t); o.stop(t + 0.14);
  }

  /** خرير ماء متواصل لمدة محددة */
  stream(sec) {
    if (!this.enabled || !this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const src = c.createBufferSource(), hp = c.createBiquadFilter(), bp = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    src.buffer = this.noiseBuf(); src.loop = true;
    hp.type = 'highpass'; hp.frequency.value = 900;
    bp.type = 'bandpass'; bp.frequency.value = 3200; bp.Q.value = 0.6;
    lfo.frequency.value = 9; lg.gain.value = 0.12;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.5, t + 0.25);
    g.gain.setValueAtTime(0.5, t + sec - 0.4);
    g.gain.linearRampToValueAtTime(0.0001, t + sec);
    lfo.connect(lg); lg.connect(g.gain);
    src.connect(hp); hp.connect(bp); bp.connect(g); g.connect(this.master);
    src.start(t); lfo.start(t); src.stop(t + sec + 0.1); lfo.stop(t + sec + 0.1);
    for (let i = 0; i < sec * 5; i++) this.any(['splat0', 'splat1'], { vol: 0.12, rate: rand(1.4, 2), delay: 0.3 + Math.random() * (sec - 0.5) });
  }

  /** ضحك هستيري: مقاطع «ها» بمُشكّلات صوتية */
  laugh(sec, rate = 1) {
    if (!this.enabled || !this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    const n = Math.max(1, Math.floor(sec / 0.17));
    for (let i = 0; i < n; i++) {
      const s = t + i * 0.17 + rand(-0.012, 0.012);
      const f0 = 190 * rate * (1 + 0.18 * Math.sin(i * 0.8)) * (i % 4 === 3 ? 1.25 : 1);
      const o = c.createOscillator(), env = c.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f0, s); o.frequency.exponentialRampToValueAtTime(f0 * 0.8, s + 0.13);
      env.gain.setValueAtTime(0.0001, s); env.gain.exponentialRampToValueAtTime(0.16, s + 0.015); env.gain.exponentialRampToValueAtTime(0.0001, s + 0.14);
      for (const [fr, q, gv] of [[760, 6, 1], [1250, 8, 0.7], [2600, 10, 0.25]]) {
        const bp = c.createBiquadFilter(), gg = c.createGain();
        bp.type = 'bandpass'; bp.frequency.value = fr; bp.Q.value = q; gg.gain.value = gv;
        o.connect(bp); bp.connect(gg); gg.connect(env);
      }
      env.connect(this.master);
      o.start(s); o.stop(s + 0.16);
      const nz = c.createBufferSource(), nf = c.createBiquadFilter(), ng = c.createGain();
      nz.buffer = this.noiseBuf(); nf.type = 'bandpass'; nf.frequency.value = 2200; nf.Q.value = 1;
      ng.gain.setValueAtTime(0.0001, s); ng.gain.exponentialRampToValueAtTime(0.07, s + 0.01); ng.gain.exponentialRampToValueAtTime(0.0001, s + 0.07);
      nz.connect(nf); nf.connect(ng); ng.connect(this.master); nz.start(s, Math.random()); nz.stop(s + 0.08);
    }
  }

  /** رياح باردة تتصاعد وتخفت */
  startWind() {
    if (!this.enabled || !this.ctx || this.wind) return;
    const c = this.ctx, t = c.currentTime;
    const src = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    src.buffer = this.noiseBuf(); src.loop = true;
    bp.type = 'bandpass'; bp.frequency.value = 520; bp.Q.value = 0.9;
    lfo.frequency.value = 0.35; lg.gain.value = 180;
    lfo.connect(lg); lg.connect(bp.frequency);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.55, t + 1.2);
    src.connect(bp); bp.connect(g); g.connect(this.master);
    src.start(t); lfo.start(t);
    this.wind = { src, g, lfo };
  }

  stopWind() {
    if (!this.wind) return;
    const { src, g, lfo } = this.wind, t = this.ctx.currentTime;
    this.wind = null;
    g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0.0001, t + 1);
    src.stop(t + 1.05); lfo.stop(t + 1.05);
  }

  /** اصطكاك الأسنان من البرد */
  chatter() {
    for (let i = 0; i < 3; i++) this.any(['tink0', 'tink1', 'tink2'], { vol: 0.3, rate: 2.3, delay: i * 0.055 });
  }

  /** زقزقة عصافير الدوار */
  tweet() {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      const s = t + i * 0.09;
      o.frequency.setValueAtTime(rand(2400, 3000), s);
      o.frequency.exponentialRampToValueAtTime(rand(3600, 4400), s + 0.05);
      g.gain.setValueAtTime(0.0001, s);
      g.gain.exponentialRampToValueAtTime(0.06, s + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, s + 0.075);
      o.connect(g); g.connect(this.master); o.start(s); o.stop(s + 0.09);
    }
  }
}
