// طبقة البيانات: واجهة واحدة بوضعين — محلي (localStorage) أو Supabase
import { createClient } from '@supabase/supabase-js';
import { CITIES_FALLBACK, RIG } from './rigdata.js';

const LOCAL_KEY = 'darbha_v3_stats';
const LEGACY_KEY = 'darbha_game_v2';
const QUEUE_KEY = 'darbha_v3_queue';
const CACHE_KEY = 'darbha_v3_cache';

export const readJSON = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};
export const writeJSON = (key, value) => {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
};

export const playerKey = (p) => `${(p.name || '').trim().toLocaleLowerCase('ar')}|${p.city}`;

const defaultCharacters = () => Object.entries(RIG).map(([id, r]) => ({ id, name: r.name, description: r.desc }));

const uuid = () => crypto.randomUUID?.() ?? '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) =>
  (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16));

/** بداية الأسبوع الحالي (الاثنين 00:00 UTC) بصيغة YYYY-MM-DD، مطابقة لـ date_trunc('week') في القاعدة */
export function weekStart(now = new Date()) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

// ───────────────────────── الوضع المحلي ─────────────────────────
class LocalBackend {
  constructor() {
    this.mode = 'local';
    this.status = 'local';
    this.data = readJSON(LOCAL_KEY, null) || this.migrate();
  }

  /** استيراد إحصائيات النسخة القديمة من اللعبة */
  migrate() {
    const old = readJSON(LEGACY_KEY, null);
    const data = { players: {}, cities: {}, characters: {} };
    if (old?.playerStats) {
      for (const p of Object.values(old.playerStats)) {
        data.players[playerKey(p)] = { name: p.name, city: p.city, hits: p.hits || 0, teeth: 0, curses: 0 };
      }
    }
    if (old?.cityHits) for (const [id, n] of Object.entries(old.cityHits)) data.cities[id] = n || 0;
    return data;
  }

  async init() { return { cities: CITIES_FALLBACK, characters: defaultCharacters() }; }

  record(player, character, delta) {
    const k = playerKey(player);
    const p = (this.data.players[k] ??= { name: player.name, city: player.city, hits: 0, teeth: 0, curses: 0 });
    const c = (this.data.characters[character] ??= { hits: 0, teeth: 0, curses: 0 });
    for (const f of ['hits', 'teeth', 'curses']) { p[f] += delta[f] || 0; c[f] += delta[f] || 0; }
    this.data.cities[player.city] = (this.data.cities[player.city] || 0) + (delta.hits || 0);
    const w = this.week();
    w.cities[player.city] = (w.cities[player.city] || 0) + (delta.hits || 0);
    writeJSON(LOCAL_KEY, this.data);
  }

  /** عدّادات الأسبوع الحالي؛ تبدأ من الصفر تلقائياً عند بداية أسبوع جديد */
  week() {
    const start = weekStart();
    if (this.data.weekly?.start !== start) this.data.weekly = { start, cities: {} };
    return this.data.weekly;
  }

  counts(player) {
    return { mine: this.data.players[playerKey(player)]?.hits || 0, city: this.data.cities[player.city] || 0 };
  }

  async dashboard(player) {
    const all = Object.values(this.data.players);
    const sum = (f) => all.reduce((a, p) => a + (p[f] || 0), 0);
    const cities = CITIES_FALLBACK.map((c) => ({ ...c, hits: this.data.cities[c.id] || 0 })).sort((a, b) => b.hits - a.hits);
    const players = all.filter((p) => p.hits > 0).sort((a, b) => b.hits - a.hits)
      .map((p) => ({ ...p, mine: playerKey(p) === playerKey(player) }));
    const meIndex = players.findIndex((p) => p.mine);
    return {
      totals: { hits: cities.reduce((a, c) => a + c.hits, 0), teeth: sum('teeth'), curses: sum('curses'), players: players.length },
      cities,
      weekly: {
        week_start: this.week().start,
        cities: CITIES_FALLBACK.map((c) => ({ ...c, hits: this.week().cities[c.id] || 0 })).sort((a, b) => b.hits - a.hits),
      },
      characters: defaultCharacters().map((c) => ({ ...c, ...(this.data.characters[c.id] || { hits: 0, teeth: 0, curses: 0 }) })),
      players: players.slice(0, 50),
      me: meIndex >= 0 ? { ...players[meIndex], rank: meIndex + 1 } : null,
    };
  }

  async loadDamage() { return null; }
  async setPlayer() {}
  subscribe() {}
  async flush() {}
}

// ───────────────────────── وضع Supabase ─────────────────────────
class SupabaseBackend {
  constructor(url, key, sync = {}) {
    this.mode = 'supabase';
    this.status = 'connecting';
    // إعدادات الاقتصاد في الطلبات (مناسبة للخطة المجانية)
    this.sync = {
      flushMs: Math.max(5, Number(sync.flushSeconds) || 20) * 1000, // أقصى تكرار لإرسال الدفعات
      idleMs: 5000,                                                  // نرسل مبكراً إذا توقف اللعب
      realtime: !!sync.realtime,
      dashMs: Math.max(15, Number(sync.dashboardSeconds) || 45) * 1000,
      earlyHits: 240,                                                // نرسل فوراً قبل بلوغ حد الدفعة (300)
    };
    this.failures = 0;
    this.dashCache = null;
    this.db = createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'darbha_v3_auth' } });
    // pending: ضربات لم تُغلّف بعد — outbox: دفعات بمعرّف ثابت تنتظر الإرسال
    const q = readJSON(QUEUE_KEY, {});
    this.pending = q.pending || {};
    this.outbox = q.outbox || [];
    this.cache = readJSON(CACHE_KEY, { ids: {}, mine: {}, city: {} });
    this.flushing = null;
    this.backoff = 0;
    this.onStatus = () => {};
  }

  setStatus(s) { if (this.status !== s) { this.status = s; this.onStatus(s); } }

  persist() { writeJSON(QUEUE_KEY, { pending: this.pending, outbox: this.outbox }); }

  async session() {
    const { data } = await this.db.auth.getSession();
    if (data.session) return data.session;
    const { data: signed, error } = await this.db.auth.signInAnonymously();
    if (error) throw error;
    return signed.session;
  }

  async init() {
    let cities = CITIES_FALLBACK;
    let characters = defaultCharacters();
    try {
      await this.session();
      const [c, ch] = await Promise.all([
        this.db.from('cities').select('id,name,flag').order('sort'),
        this.db.from('characters').select('id,name,description').order('sort'),
      ]);
      if (c.error) throw c.error;
      if (ch.error) throw ch.error;
      if (c.data.length) cities = c.data;
      // الرسومات جزء من التطبيق، لذا نعرض فقط الشخصيات التي نملك رسمها
      const known = ch.data.filter((x) => RIG[x.id]);
      if (known.length) characters = known;
      this.setStatus('online');
    } catch (e) {
      console.warn('تعذر الاتصال بـ Supabase:', e.message);
      this.setStatus('offline');
    }
    // شبكة أمان: إعادة محاولة الدفعات العالقة بتباعد متصاعد (بلا ضغط على الخادم)
    this.timer = setInterval(() => { if (this.outbox.length) this.flush(); }, 15000);
    window.addEventListener('online', () => { this.backoff = 0; this.failures = 0; this.flush(); });
    if (this.outbox.length || Object.keys(this.pending).length) this.kick(3000 + Math.random() * 4000);
    return { cities, characters };
  }

  async playerId(player) {
    const k = playerKey(player);
    if (this.cache.ids[k]) return this.cache.ids[k];
    await this.session();
    const { data, error } = await this.db.rpc('register_player', { p_name: player.name, p_city: player.city });
    if (error) throw error;
    this.cache.ids[k] = data;
    writeJSON(CACHE_KEY, this.cache);
    return data;
  }

  async setPlayer(player) {
    try {
      await this.playerId(player);
      await this.dashboard(player);
    } catch (e) {
      console.warn('تعذر تسجيل اللاعب:', e.message);
      this.setStatus('offline');
    }
  }

  record(player, character, delta, damage) {
    const k = `${playerKey(player)}|${character}`;
    const e = (this.pending[k] ??= { player: { name: player.name, city: player.city }, character, hits: 0, teeth: 0, curses: 0 });
    e.hits += delta.hits || 0;
    e.teeth += delta.teeth || 0;
    e.curses += delta.curses || 0;
    e.damage = damage;
    this.persist();
    this.schedule(e.hits);
  }

  /** تجميع الضربات: لا نرسل لكل ضربة، بل دفعة كل ~20 ثانية، أو بعد توقف اللعب بخمس ثوانٍ، أو قبل حد الدفعة */
  schedule(hits) {
    const now = Date.now();
    this.lastHit = now;
    if (hits >= this.sync.earlyHits) { this.kick(0); return; }
    if (!this.nextAt) this.nextAt = now + this.sync.flushMs * (0.85 + Math.random() * 0.3);
    this.kick(Math.min(this.nextAt - now, this.sync.idleMs));
  }

  kick(ms) {
    clearTimeout(this.flushTimer);
    this.flushTimer = setTimeout(() => {
      // أثناء اللعب المتواصل ننتظر موعد الدفعة؛ بعد التوقف نرسل مباشرة
      const idle = Date.now() - (this.lastHit || 0) >= this.sync.idleMs - 50;
      if (!idle && this.nextAt && Date.now() < this.nextAt - 50) { this.kick(this.nextAt - Date.now()); return; }
      this.nextAt = 0;
      this.flush();
    }, Math.max(0, ms));
  }

  unsent(filter) {
    return [...Object.values(this.pending), ...this.outbox].filter(filter).reduce((a, e) => a + e.hits, 0);
  }

  counts(player) {
    const k = playerKey(player);
    return {
      mine: (this.cache.mine[k] || 0) + this.unsent((e) => playerKey(e.player) === k),
      city: (this.cache.city[player.city] || 0) + this.unsent((e) => e.player.city === player.city),
    };
  }

  /** يحوّل الضربات المتراكمة إلى دفعات ضمن حدود الخادم */
  seal() {
    for (const [k, e] of Object.entries(this.pending)) {
      while (e.hits > 0) {
        const hits = Math.min(300, e.hits);
        const teeth = Math.min(e.teeth, 32, hits * 3);
        const curses = Math.min(e.curses, Math.floor(hits / 10));
        this.outbox.push({ player: e.player, character: e.character, hits, teeth, curses, damage: e.damage, batch: uuid() });
        e.hits -= hits; e.teeth -= teeth; e.curses -= curses;
      }
      delete this.pending[k];
    }
    this.persist();
  }

  flush() {
    if (this.flushing) return this.flushing;
    if (Date.now() < this.backoff) return Promise.resolve();
    if (!this.outbox.length && !Object.keys(this.pending).length) return Promise.resolve();
    this.flushing = this.send().finally(() => { this.flushing = null; });
    return this.flushing;
  }

  async send() {
    this.seal();
    while (this.outbox.length) {
      const b = this.outbox[0];
      try {
        const id = await this.playerId(b.player);
        const { error } = await this.db.rpc('record_hits', {
          p_player: id, p_character: b.character, p_hits: b.hits, p_teeth: b.teeth,
          p_curses: b.curses, p_batch: b.batch, p_damage: b.damage ?? null,
        });
        if (error) throw error;
        this.outbox.shift();
        this.failures = 0;
        const k = playerKey(b.player);
        this.cache.mine[k] = (this.cache.mine[k] || 0) + b.hits;
        this.cache.city[b.player.city] = (this.cache.city[b.player.city] || 0) + b.hits;
        writeJSON(CACHE_KEY, this.cache);
        this.persist();
        this.setStatus('online');
      } catch (e) {
        const msg = e.message || '';
        if (/unknown_player/.test(msg)) { delete this.cache.ids[playerKey(b.player)]; this.backoff = Date.now() + 3000; }
        else if (/invalid_(batch|character|city|name)|too_many_players/.test(msg)) {
          console.warn('رُفضت دفعة غير صالحة:', msg);
          this.outbox.shift(); this.persist(); continue;
        } else if (/rate_limited/.test(msg)) this.backoff = Date.now() + 8000 + Math.random() * 4000;
        else { this.setStatus('offline'); }
        if (!/unknown_player|rate_limited/.test(msg)) {
          // تباعد متصاعد مع اهتزاز عشوائي: 10ث، 20ث، 40ث... حتى 5 دقائق
          this.failures++;
          this.backoff = Date.now() + Math.min(300000, 10000 * 2 ** (this.failures - 1)) * (0.8 + Math.random() * 0.4);
        }
        return;
      }
    }
  }

  async dashboard(player, force = false) {
    const k0 = playerKey(player);
    const c0 = this.dashCache;
    if (!force && c0 && c0.key === k0 && Date.now() - c0.at < this.sync.dashMs) return c0.data;
    const id = await this.playerId(player);
    const { data, error } = await this.db.rpc('get_dashboard', { p_player: id });
    if (error) throw error;
    const k = playerKey(player);
    if (data.me) this.cache.mine[k] = data.me.hits;
    for (const c of data.cities) this.cache.city[c.id] = c.hits;
    writeJSON(CACHE_KEY, this.cache);
    this.setStatus('online');
    data.players = data.players.map((p) => ({ ...p, mine: p.id === id }));
    this.dashCache = { key: k0, at: Date.now(), data };
    return data;
  }

  async loadDamage(player, character) {
    try {
      const id = await this.playerId(player);
      const { data, error } = await this.db.from('damage_states').select('state')
        .eq('player_id', id).eq('character_id', character).maybeSingle();
      if (error) throw error;
      return data?.state ?? null;
    } catch {
      return null;
    }
  }

  /** تحديث لحظي لأرقام المدن */
  subscribe(callback) {
    if (!this.sync.realtime) {
      // بدون Realtime (أوفر للخطة المجانية): استعلام خفيف لست صفوف فقط، أثناء ظهور الصفحة
      const poll = async () => {
        if (document.visibilityState !== 'visible') return;
        const { data, error } = await this.db.from('city_stats').select('city_id,hits');
        if (error || !data) return;
        for (const r of data) this.cache.city[r.city_id] = r.hits;
        writeJSON(CACHE_KEY, this.cache);
        callback();
      };
      setInterval(poll, Math.max(30000, this.sync.dashMs));
      return;
    }
    let t = null;
    this.db.channel('city-stats')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'city_stats' }, ({ new: row }) => {
        if (row?.city_id) { this.cache.city[row.city_id] = row.hits; }
        clearTimeout(t);
        t = setTimeout(callback, 900);
      })
      .subscribe();
  }
}

export function createBackend(config = {}) {
  // تصحيح تلقائي للعنوان: جذر المشروع فقط (بدون /rest/v1 أو /auth/v1 أو شرطة أخيرة)
  const url = (config.supabaseUrl || '').trim().replace(/\/+$/, '').replace(/\/(rest|auth|realtime|storage|functions)\/v1.*$/i, '').replace(/\/+$/, '');
  const key = (config.supabaseAnonKey || '').trim();
  if (/^sb_secret_/.test(key)) { console.error('مفتاح سري (secret) في config.js! استخدم مفتاح anon/publishable فقط.'); return new LocalBackend(); }
  if (url && key) {
    try { return new SupabaseBackend(url, key, config.sync); } catch (e) { console.error('إعدادات Supabase غير صالحة:', e.message); }
  }
  return new LocalBackend();
}
