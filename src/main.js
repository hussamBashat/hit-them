import { IMG } from 'virtual:assets';
import { Stage, emptyDamage } from './stage.js';
import { AudioEngine } from './audio.js';
import { createBackend, readJSON, writeJSON, playerKey } from './backend.js';
import { RIG } from './rigdata.js';
import { SongPlayer } from './songs.js';
import { ACH, achFor } from './achievements.js';

const PROFILE_KEY = 'darbha_v3_profile';
const SAVE_PREFIX = 'darbha_v3_save:';
const CHARGE_PER_HIT = 2.2;
const GOLD_ODDS = 350; // فرصة الملوخية الذهبية لكل ضربة (≈ مرة كل 350 ضربة)
const MOLO_EVERY = 500; // كل 500 ضربة = ملوخية واحدة لأبو رقبة
const VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';
const CFG = window.DARBHA_CONFIG || {};

const $ = (id) => document.getElementById(id);
const fmt = (n) => Number(n || 0).toLocaleString('en-US');
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const legacy = readJSON('darbha_game_v2', null);
let profile = readJSON(PROFILE_KEY, null) || {
  name: legacy?.name || '',
  city: legacy?.city || 'homs',
  character: legacy?.character === 'rockstar' ? 'abu' : 'maqbor',
  sound: legacy?.sound ?? true,
  haptics: true,
};
let draft = { ...profile };
let save = { damage: emptyDamage(), charge: 0 };
let cities = [];
let characters = [];
let hitTimes = [];
let saveTimer = 0;
let loadedKey = '';
let statsToken = 0;
let statsView = 'all'; // all | week
let lastStats = null;

const audio = new AudioEngine();
audio.enabled = profile.sound;
const backend = createBackend(window.DARBHA_CONFIG);

const stage = new Stage($('stageHost'), audio, {
  onHit: () => {
    stage.damage.hits = (stage.damage.hits || 0) + 1;
    hitTimes.push(Date.now());
    // كرت اللعنة للمقبور فقط، ويشحن أسرع أثناء الأغنية
    if (stage.def?.curse && stage.fire <= 0) {
      const boost = stage.listening ? 2.4 * (stage.song?.charge ?? 1) : 1;
      save.charge = Math.min(100, save.charge + CHARGE_PER_HIT * boost);
    }
    // ملوخية أبو رقبة: كل 500 ضربة
    if (stage.def?.molokhia) {
      const d = stage.damage;
      d.molHits = (d.molHits || 0) + 1;
      if (d.molHits >= MOLO_EVERY) { d.molHits -= MOLO_EVERY; d.mol = (d.mol || 0) + 1; stage.molokhiaEarned(); }
      else if (Math.random() < 1 / GOLD_ODDS) { d.gold = (d.gold || 0) + 1; stage.molokhiaEarned(true); } // ملوخية ذهبية نادرة
    }
    // الأسنان تُحتسب في onTooth قبل هذا الاستدعاء
    record({ hits: 1, teeth: pendingTeeth });
    pendingTeeth = 0;
  },
  onTooth: (n) => { pendingTeeth += n; },
  onDizzy: () => updateUI(),
  onFireEnd: () => { updateUI(); scheduleSave(); },
  onRevive: () => { unlock('revive'); updateUI(); },
});
let pendingTeeth = 0;

const songs = new SongPlayer({
  onStart: () => updateSongUI(),
  onEnd: (song, played) => {
    if (stage.listening) {
      // أغنية كاملة تقريباً = يزداد جنوناً بشكل دائم
      if (played >= (song.reactAfter ?? 3) + 5) { stage.songHeard(song); scheduleSave(); }
      stage.setListening(false);
    }
    updateSongUI();
  },
  onError: (song) => { $('songInfo').textContent = `تعذر تشغيل «${song.title}»: تأكد من مسار الملف في config.js`; },
});
songs.muted = !profile.sound;

const slot = (p = profile) => `${SAVE_PREFIX}${playerKey(p)}|${p.character}`;
const damageData = () => {
  const d = stage.damage;
  return { zones: d.zones, teethLost: d.teethLost, burns: d.burns, total: d.total, body: d.body, neck: d.neck || 0, songs: d.songs || 0, madPts: d.madPts || 0, mol: d.mol || 0, molHits: d.molHits || 0, molEaten: d.molEaten || 0, gold: d.gold || 0, goldEaten: d.goldEaten || 0, hits: d.hits || 0, ach: d.ach || [] };
};

// ───────────── الإنجازات ─────────────
function unlock(id) {
  const a = ACH.find((x) => x.id === id);
  const d = stage.damage;
  if (!a || !d || (a.chars && !a.chars.includes(profile.character))) return;
  d.ach ||= [];
  if (d.ach.includes(id)) return;
  d.ach.push(id);
  audio.play('bell', { vol: 0.55, rate: 1.2 });
  stage.buzz?.([30, 30, 30]);
  toast(`🏆 إنجاز جديد: ${a.icon} ${a.title}`);
  scheduleSave();
}
function checkAch() {
  const d = stage.damage;
  if (!d || !stage.ready) return;
  for (const a of achFor(profile.character)) if (a.test && !d.ach?.includes(a.id) && a.test(d)) unlock(a.id);
}
function openAch() {
  const d = stage.damage || {}, list = achFor(profile.character), got = new Set(d.ach || []);
  $('achTitle').textContent = `🏆 الإنجازات (${fmt(list.filter((a) => got.has(a.id)).length)}/${fmt(list.length)})`;
  $('achList').innerHTML = list.map((a) => `
    <li class="${got.has(a.id) ? 'done' : ''}"><span class="ico">${got.has(a.id) ? a.icon : '🔒'}</span>
    <div><b>${esc(a.title)}</b><small>${esc(a.desc)}</small></div></li>`).join('');
  $('achOverlay').hidden = false;
}

function record(delta) {
  backend.record(profile, profile.character, delta, damageData());
  checkAch();
  updateUI();
  scheduleSave();
}

// ───────────── الحفظ ─────────────
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(persist, 1500);
}

function persist() {
  clearTimeout(saveTimer);
  if (!stage.ready || !loadedKey) return;
  const data = { damage: damageData(), charge: save.charge, layers: stage.snapshot(), at: Date.now() };
  if (writeJSON(loadedKey, data)) return;
  // امتلأت المساحة: نحذف أقدم صور الآثار (الأعداد تبقى ويعاد رسمها)
  Object.keys(localStorage)
    .filter((k) => k.startsWith(SAVE_PREFIX) && k !== loadedKey)
    .map((k) => [k, readJSON(k, {})])
    .sort((a, b) => (a[1].at || 0) - (b[1].at || 0))
    .some(([k, v]) => {
      delete v.layers;
      writeJSON(k, v);
      return writeJSON(loadedKey, data);
    });
}

async function loadCharacter() {
  songs.stop();
  const key = slot();
  loadedKey = '';
  $('arena').classList.add('loading');
  let data = readJSON(key, null);
  if (!data) {
    const remote = await backend.loadDamage(profile, profile.character);
    data = { damage: remote || emptyDamage(), charge: 0 };
  }
  if (data.damage.hits === undefined) data.damage.hits = (data.damage.total || 0) + (data.damage.body || 0) + (data.damage.neck || 0);
  if (RIG[profile.character]?.molokhia && data.damage.molHits === undefined) {
    // حفظ قديم: نحسب الملوخية من الضربات السابقة مرة واحدة
    const past = (data.damage.total || 0) + (data.damage.body || 0) + (data.damage.neck || 0);
    Object.assign(data.damage, { mol: Math.floor(past / MOLO_EVERY), molHits: past % MOLO_EVERY, molEaten: 0 });
  }
  save = { damage: data.damage, charge: data.charge || 0 };
  songs.setList(CFG.songs, { character: profile.character, city: profile.city });
  await stage.setCharacter(profile.character, data.damage, data.layers, { dead: !!RIG[profile.character]?.curse });
  loadedKey = key;
  $('arena').classList.remove('loading');
  updateUI();
  updateSongUI();
}

// ───────────── الواجهة ─────────────
function statusText() {
  if (stage.dead) return stage.listening ? 'قبره عم يحترق وهو عم يصرخ تحت 🔥🪦' : 'ميت ومدفون 🪦 — شغّل أغنية أو اسقِ قبره أو أيقظه';
  if (stage.fire > 0) return 'عم يحترق! 🔥';
  if (stage.laughT > 0) return 'عم يموت من الضحك 😂';
  if (stage.freezeOn) return stage.ice > 0.85 ? 'تجمّد تقريباً 🧊' : 'في غرفة التجميد… عم يتجمّد 🥶';
  if (stage.ice > 0.02) return 'عم يذوب الثلج عنه 💧';
  if (stage.listening) return stage.madLevel > 0.6 ? 'جنّ جنونه من الأغنية 🤪' : 'مرعوب ومتعذب من الأغنية 😱';
  if (stage.dizzy > 0) return 'داخ ومو شايف قدامه 😵‍💫';
  const d = stage.damage;
  const n = (d?.total || 0) + (d?.body || 0);
  if (n === 0) return 'جاهز للتحدي 💪';
  if (n < 12) return 'بدأ يتوجّع 😣';
  if (n < 35) return 'وجهه عم يورم! 🤕';
  if (n < 80) return 'ما عاد ينعرف شكله 🥴';
  if (n < 180) return 'تشوّه عالآخر وبعدك عم تزيد 😵';
  return 'صار لوحة فنية 🎨';
}

function updateUI() {
  const city = cities.find((c) => c.id === profile.city);
  const counts = backend.counts(profile);
  $('playerName').textContent = profile.name || '—';
  $('cityName').textContent = city ? `${city.flag} ${city.name}` : '📍 —';
  $('myHits').textContent = fmt(counts.mine);
  $('cityHits').textContent = fmt(counts.city);
  const d = stage.damage;
  $('teethCount').textContent = fmt(d?.teethLost);
  $('wreck').textContent = fmt((d?.total || 0) + (d?.body || 0) + (d?.burns || 0) * 10);
  $('status').textContent = statusText();

  const burning = stage.fire > 0;
  const ready = save.charge >= 100 && !burning && !stage.dead;
  const btn = $('curseBtn');
  btn.hidden = !stage.def?.curse || stage.dead;
  btn.disabled = !ready;
  updateButtons();
  btn.classList.toggle('ready', ready);
  $('curseFill').style.width = `${burning ? 100 : Math.min(100, save.charge)}%`;
  $('curseLabel').textContent = burning ? '🔥 اللعنة اشتعلت!' : ready ? '🔥 كرت اللعنة جاهز! +10 ضربات' : `🔥 كرت اللعنة — الشحن \u200E${fmt(Math.floor(save.charge))}%\u200E`;
  $('soundBtn').textContent = profile.sound ? '🔊' : '🔇';
  $('soundBtn').setAttribute('aria-label', profile.sound ? 'إيقاف الصوت' : 'تشغيل الصوت');
}

function toast(msg) {
  const t = $('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast.id);
  toast.id = setTimeout(() => { t.hidden = true; }, 2600);
}

/** مشاركة عبر ديالوج المشاركة الافتراضي للجهاز، وإلا نسخ الرابط */
async function shareGame() {
  const url = CFG.shareUrl || location.href.split('#')[0];
  const data = { title: 'اضربهم - لحتى ينالوا حسابهم', text: 'تعال العب «اضربهم - لحتى ينالوا حسابهم» وخلّي مدينتك تتصدّر! 🥊', url };
  try {
    if (navigator.share) { await navigator.share(data); return; }
  } catch (e) { if (e?.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); toast('تم نسخ الرابط 📋'); }
  catch { window.prompt('انسخ الرابط:', url); }
}

function openAbout() {
  const cr = CFG.credits || {};
  const link = (o) => (o?.name ? (o.url && /^https?:\/\//i.test(o.url) ? `<a href="${esc(o.url)}" target="_blank" rel="noopener noreferrer">${esc(o.name)}</a>` : esc(o.name)) : '');
  const rows = [['المطوّر', link(cr.developer)], ['مصدر الشخصيات', link(cr.characters)],
    ['المشروع (مفتوح المصدر)', cr.repo && /^https?:\/\//i.test(cr.repo) ? `<a href="${esc(cr.repo)}" target="_blank" rel="noopener noreferrer">GitHub</a>` : ''],
    ['المجتمع', cr.community && /^https?:\/\//i.test(cr.community) ? `<a href="${esc(cr.community)}" target="_blank" rel="noopener noreferrer">مجتمع اللعبة على فيسبوك</a>` : '']].filter((r) => r[1]);
  $('credits').innerHTML = rows.length ? rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('') : '<div><dd class="empty">لم تُضبط بيانات المطوّر بعد (credits في config.js)</dd></div>';
  $('appVersion').textContent = `الإصدار ${VERSION} — إطلاق تجريبي`;
  $('aboutOverlay').hidden = false;
}

function updateButtons() {
  const alive = stage.ready && !stage.dead;
  $('reviveBtn').hidden = !stage.dead;
  $('peeBtn').hidden = !stage.dead;
  $('peeBtn').disabled = !!stage.peeing;
  $('healBtn').disabled = !alive || !!stage.washing || stage.eating;
  const eb = $('eatBtn'), dm = stage.damage || {}, haveMol = (dm.mol || 0) + (dm.gold || 0);
  eb.hidden = !stage.def?.molokhia;
  eb.disabled = !alive || !(haveMol > 0) || stage.busy() || !!stage.washing;
  eb.classList.toggle('gold', (dm.gold || 0) > 0);
  eb.classList.toggle('hungry', haveMol > 0 && stage.hungry && !eb.disabled);
  $('eatCount').textContent = fmt(haveMol);
  $('eatBar').style.setProperty('--p', `${Math.min(100, ((dm.molHits || 0) / MOLO_EVERY) * 100)}%`);
  eb.title = eb.ariaLabel = `ملوخية (${fmt(dm.mol || 0)})${dm.gold ? ` + ذهبية (${fmt(dm.gold)}) ⭐` : ''} — بعد ${fmt(MOLO_EVERY - (dm.molHits || 0))} ضربة بتربح وحدة`;
  $('laughBtn').disabled = !alive || stage.laughT > 0 || stage.fire > 0;
  const fb = $('freezeBtn');
  fb.disabled = !alive || (!stage.freezeOn && stage.fire > 0);
  fb.textContent = stage.freezeOn ? '🚪' : '🥶';
  fb.title = fb.ariaLabel = stage.freezeOn ? 'اخرج من غرفة التجميد' : 'غرفة التجميد';
  fb.classList.toggle('on', !!stage.freezeOn);
}

function updateSongUI() {
  const has = songs.has;
  const b = $('songBtn');
  b.disabled = !has;
  b.textContent = songs.playing ? '⏭' : '🎵';
  b.title = b.ariaLabel = songs.playing ? 'الأغنية التالية' : has ? 'شغّل أغنية' : 'لا أغاني: أضفها في config.js';
  $('songStopBtn').hidden = !songs.playing;
  const heard = stage.damage?.songs || 0;
  const now = songs.current ? `🎶 ${songs.current.title} — ${stage.listening ? 'تفاعل وعم يتعذب!' : 'لسا ما تفاعل…'}  ·  ` : '';
  $('songInfo').textContent = `${now}🎧 أغاني سمعها: ${fmt(heard)}${heard ? ` · الجنون \u200E${fmt(Math.round(stage.madLevel * 100))}%\u200E` : ''}`;
}

function connectionLabel() {
  return { local: 'على هذا الجهاز فقط', online: 'مباشر 🟢', offline: 'بدون اتصال 🔴 — سترسل لاحقاً', connecting: 'جارٍ الاتصال…' }[backend.status];
}

async function renderStats() {
  const token = ++statsToken;
  $('connState').textContent = connectionLabel();
  let data;
  try {
    data = await backend.dashboard(profile);
  } catch (e) {
    console.warn('تعذر جلب الإحصائيات:', e.message);
    $('connState').textContent = 'تعذر جلب الإحصائيات، تحقق من الاتصال';
    return;
  }
  if (token !== statsToken) return;
  $('connState').textContent = connectionLabel();
  lastStats = data;
  const { totals, players, me } = data;
  const list = statsView === 'week' && data.weekly?.cities?.length ? data.weekly.cities : data.cities;
  $('segAll').setAttribute('aria-selected', String(statsView === 'all'));
  $('segWeek').setAttribute('aria-selected', String(statsView === 'week'));
  const wn = $('weekNote');
  wn.hidden = statsView !== 'week' || !data.weekly?.week_start;
  if (!wn.hidden) {
    const left = Date.parse(`${data.weekly.week_start}T00:00:00Z`) + 7 * 864e5 - Date.now();
    const days = Math.floor(left / 864e5), hrs = Math.floor((left % 864e5) / 36e5);
    wn.textContent = left > 0 ? `ينتهي هذا الأسبوع بعد ${fmt(days)} يوم و${fmt(hrs)} ساعة، ثم يبدأ تحدٍّ جديد من الصفر.` : 'بدأ أسبوع جديد، حدّث الصفحة.';
  }
  $('totalHits').textContent = fmt(totals.hits);
  $('totalPlayers').textContent = fmt(totals.players);
  $('totalTeeth').textContent = fmt(totals.teeth);
  $('totalCurses').textContent = fmt(totals.curses);
  $('myRank').textContent = me ? `ترتيبك: ${fmt(me.rank)}` : '';

  const medals = ['🥇', '🥈', '🥉'];
  const max = Math.max(1, ...list.map((c) => c.hits));
  const sum = Math.max(1, list.reduce((a, c) => a + c.hits, 0));
  $('cityBoard').innerHTML = list.map((c, i) => `
    <div class="city-row ${c.id === profile.city ? 'mine' : ''}">
      <div class="city-meta"><span>${medals[i] || `${fmt(i + 1)}.`} ${esc(c.flag)} <b>${esc(c.name)}</b></span>
      <span>${fmt(c.hits)} <small>\u200E${fmt(Math.round((c.hits / sum) * 100))}%\u200E</small></span></div>
      <div class="track"><div style="width:${(c.hits / max) * 100}%"></div></div>
    </div>`).join('');

  $('characterBoard').innerHTML = data.characters.map((c) => `
    <div class="versus">
      <img src="${IMG[`${c.id}_head`] || ''}" alt="">
      <b>${esc(c.name)}</b>
      <strong>${fmt(c.hits)}</strong>
      <small>🦷 ${fmt(c.teeth)}${RIG[c.id]?.curse ? ` · 🔥 ${fmt(c.curses)}` : ''}</small>
    </div>`).join('');

  $('playerBoard').innerHTML = players.length
    ? players.map((p, i) => `
      <div class="rank ${p.mine ? 'mine' : ''}">
        <span>${medals[i] || `${fmt(i + 1)}.`} <b>${esc(p.name)}</b> <small>${esc(cities.find((c) => c.id === p.city)?.name || '—')}</small></span>
        <span>${fmt(p.hits)} <small>🦷 ${fmt(p.teeth)}</small></span>
      </div>`).join('')
    : '<p class="note">لا توجد نتائج بعد. ابدأ اللعب ليظهر اسمك هنا.</p>';
}

// صورة ترتيب المحافظة للمشاركة (تُرسم على canvas ولا تحتاج خادماً)
async function shareRanking() {
  const data = lastStats;
  if (!data) return;
  const week = statsView === 'week' && data.weekly?.cities?.length;
  const list = week ? data.weekly.cities : data.cities;
  const idx = list.findIndex((c) => c.id === profile.city);
  if (idx < 0) return;
  const mine = list[idx];
  const W = 1080, H = 1350, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  try { await Promise.all([document.fonts.load('120px Lalezar'), document.fonts.load('700 40px Cairo')]); } catch { /* الخط الاحتياطي يكفي */ }
  const bg = c.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#3a1220'); bg.addColorStop(1, '#0e0709');
  c.fillStyle = bg; c.fillRect(0, 0, W, H);
  c.strokeStyle = 'rgba(255,255,255,.03)'; c.lineWidth = 2;
  for (let x = -H; x < W; x += 26) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x + H, H); c.stroke(); }
  c.direction = 'rtl'; c.textAlign = 'center'; c.textBaseline = 'middle';
  const text = (t, y, size, color, fam = 'Cairo', weight = 700) => { c.font = `${weight} ${size}px ${fam}, Tahoma, sans-serif`; c.fillStyle = color; c.fillText(t, W / 2, y); };
  text('اضربهم', 150, 150, '#f6e9cf', 'Lalezar', 400);
  text('حتى ينالوا حسابهم', 262, 56, '#ff8a96', 'Lalezar', 400);
  text(week ? 'ترتيب المحافظات هذا الأسبوع' : 'ترتيب المحافظات', 350, 42, '#c5aaa5');
  // بطاقة محافظتي
  c.fillStyle = '#3a1b2a'; c.strokeStyle = '#140a0d'; c.lineWidth = 6;
  c.beginPath(); c.roundRect(70, 400, W - 140, 400, 34); c.fill(); c.stroke();
  text(`${mine.flag} ${mine.name}`, 480, 96, '#f6e9cf', 'Lalezar', 400);
  text(`المركز ${fmt(idx + 1)} من ${fmt(list.length)}`, 620, 120, '#ffd23f', 'Lalezar', 400);
  text(`${fmt(mine.hits)} ضربة`, 735, 58, '#f6e9cf');
  // أعلى 5 محافظات
  const top = list.slice(0, 5), max = Math.max(1, top[0]?.hits || 1);
  top.forEach((t, i) => {
    const y = 880 + i * 74, isMine = t.id === profile.city;
    c.fillStyle = isMine ? '#ffd23f' : '#512639'; c.beginPath(); c.roundRect(80, y - 24, Math.max(40, ((W - 160) * t.hits) / max), 48, 14); c.fill();
    c.textAlign = 'right'; c.font = '700 34px Cairo, Tahoma, sans-serif'; c.fillStyle = isMine ? '#140a0d' : '#f6e9cf';
    c.fillText(`${fmt(i + 1)}. ${t.name}`, W - 100, y);
    c.textAlign = 'left'; c.fillText(fmt(t.hits), 100, y);
    c.textAlign = 'center';
  });
  if (data.me && profile.name) text(`اللاعب \u2068${profile.name}\u2069 — ${fmt(data.me.hits)} ضربة — المركز ${fmt(data.me.rank)}`, 1275, 36, '#c5aaa5');
  const url = CFG.shareUrl || location.origin;
  c.direction = 'ltr'; text(url.replace(/^https?:\/\//, ''), 1318, 30, '#8c7580', 'Cairo', 600);

  const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
  if (!blob) return toast('تعذر إنشاء الصورة');
  const file = new File([blob], 'darbha-rank.png', { type: 'image/png' });
  const msg = `${mine.name} في المركز ${fmt(idx + 1)} من ${fmt(list.length)} في «اضربهم — حتى ينالوا حسابهم». شاركنا الضرب! ${url}`;
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], text: msg, title: 'اضربهم' }); return; } catch (e) { if (e?.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'darbha-rank.png'; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 8000);
  toast('تم حفظ الصورة، شاركها من معرض الصور');
}

function showTab(tab) {
  document.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === `screen-${tab}`));
  stage.paused = tab !== 'game';
  if (tab === 'stats') renderStats();
}

function renderChoices() {
  $('characterOptions').innerHTML = characters.map((c) => `
    <button type="button" class="character-choice" data-character="${esc(c.id)}" aria-pressed="${c.id === draft.character}">
      <span class="portrait"><img src="${IMG[`${c.id}_head`]}" alt=""></span>
      <b>${esc(c.name)}</b><small>${esc(c.description)}</small>
    </button>`).join('');
  $('cityChoices').innerHTML = cities.map((c) => `
    <button type="button" class="city-choice" data-city="${esc(c.id)}" aria-pressed="${c.id === draft.city}">${esc(c.flag)} ${esc(c.name)}</button>`).join('');
}

function openSetup() {
  draft = { ...profile };
  $('nameInput').value = profile.name;
  renderChoices();
  $('closeSetup').hidden = !profile.name;
  $('setupOverlay').hidden = false;
  stage.paused = true;
}

function closeSetup() {
  $('setupOverlay').hidden = true;
  stage.paused = false;
}

async function startGame() {
  const name = $('nameInput').value.trim().slice(0, 18);
  if (!name) {
    $('nameInput').focus();
    $('nameInput').placeholder = 'اكتب اسمك أولاً 🙂';
    return;
  }
  audio.unlock();
  persist();
  profile = { ...draft, name, sound: profile.sound, haptics: profile.haptics };
  writeJSON(PROFILE_KEY, profile);
  closeSetup();
  showTab('game');
  backend.setPlayer(profile).then(updateUI);
  await loadCharacter();
}

function bind() {
  $('characterOptions').addEventListener('click', (e) => {
    const b = e.target.closest('[data-character]');
    if (b) { draft.character = b.dataset.character; renderChoices(); }
  });
  $('cityChoices').addEventListener('click', (e) => {
    const b = e.target.closest('[data-city]');
    if (b) { draft.city = b.dataset.city; renderChoices(); }
  });
  $('startBtn').addEventListener('click', startGame);
  $('nameInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') startGame(); });
  $('closeSetup').addEventListener('click', closeSetup);
  $('segAll').addEventListener('click', () => { statsView = 'all'; renderStats(); });
  $('segWeek').addEventListener('click', () => { statsView = 'week'; renderStats(); });
  $('shareRankBtn').addEventListener('click', () => shareRanking().catch((e) => { console.warn(e); toast('تعذرت المشاركة'); }));
  $('changePlayerBtn').addEventListener('click', openSetup);
  $('healBtn').addEventListener('click', () => { audio.unlock(); stage.cleanBlood(); unlock('bucket'); setTimeout(scheduleSave, 2600); });
  $('eatBtn').addEventListener('click', () => {
    audio.unlock();
    const d = stage.damage;
    const gold = (d.gold || 0) > 0;
    if (!(gold || d.mol > 0) || !stage.eatMolokhia(gold)) return;
    if (gold) { d.gold -= 1; d.goldEaten = (d.goldEaten || 0) + 1; } else { d.mol -= 1; d.molEaten = (d.molEaten || 0) + 1; }
    updateUI(); setTimeout(() => { checkAch(); updateUI(); scheduleSave(); }, 4400);
  });
  $('laughBtn').addEventListener('click', () => { audio.unlock(); stage.startLaugh(5); unlock('laugh'); updateUI(); });
  $('freezeBtn').addEventListener('click', () => { audio.unlock(); stage.toggleFreeze(); updateUI(); });
  $('peeBtn').addEventListener('click', () => { audio.unlock(); stage.pee(); updateUI(); });
  $('reviveBtn').addEventListener('click', () => { audio.unlock(); if (stage.revive()) updateUI(); });
  $('songBtn').addEventListener('click', () => { audio.unlock(); songs.next(); updateSongUI(); });
  $('songStopBtn').addEventListener('click', () => { songs.stop(); updateSongUI(); });
  $('songFileBtn').addEventListener('click', () => $('songFile').click());
  const menu = $('menu'), menuBtn = $('menuBtn');
  const setMenu = (open) => { menu.hidden = !open; menuBtn.setAttribute('aria-expanded', String(open)); };
  menuBtn.addEventListener('click', (e) => { e.stopPropagation(); setMenu(menu.hidden); });
  document.addEventListener('click', (e) => { if (!menu.hidden && !menu.contains(e.target)) setMenu(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });
  $('changePlayerBtn').addEventListener('click', () => setMenu(false));
  $('shareBtn').addEventListener('click', () => { setMenu(false); shareGame(); });
  $('achBtn').addEventListener('click', () => { setMenu(false); openAch(); });
  $('achCloseBtn').addEventListener('click', () => { $('achOverlay').hidden = true; });
  const hb = $('hapticBtn');
  hb.hidden = !('vibrate' in navigator);
  const showHaptics = () => { hb.textContent = profile.haptics !== false ? '📳 الاهتزاز: يعمل' : '📴 الاهتزاز: متوقف'; stage.haptics = profile.haptics !== false; };
  hb.addEventListener('click', () => { profile.haptics = profile.haptics === false; writeJSON(PROFILE_KEY, profile); showHaptics(); if (stage.haptics) navigator.vibrate?.(40); });
  showHaptics();
  $('aboutShareBtn').addEventListener('click', shareGame);
  $('aboutBtn').addEventListener('click', () => { setMenu(false); openAbout(); });
  $('aboutCloseBtn').addEventListener('click', () => { $('aboutOverlay').hidden = true; });
  $('aboutOverlay').addEventListener('click', (e) => { if (e.target === $('aboutOverlay')) $('aboutOverlay').hidden = true; });
  $('songFile').addEventListener('change', (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) { audio.unlock(); songs.playFile(f); updateSongUI(); }
  });
  $('curseBtn').addEventListener('click', () => {
    if (save.charge < 100) return;
    audio.unlock();
    if (!stage.startFire()) return;
    save.charge = 0;
    record({ hits: 10, curses: 1 });
  });
  $('soundBtn').addEventListener('click', () => {
    profile.sound = !profile.sound;
    audio.enabled = profile.sound;
    songs.setMuted(!profile.sound);
    if (profile.sound) audio.unlock(); else { audio.stopFire(); audio.setAmbient(0); audio.stopWind(); }
    writeJSON(PROFILE_KEY, profile);
    updateUI();
  });
  document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));

  // لوحة المفاتيح: مسافة = لكمة، Enter = ضربة قوية
  $('arena').addEventListener('keydown', (e) => {
    if ((e.code !== 'Space' && e.code !== 'Enter') || e.repeat || !stage.ready) return;
    e.preventDefault();
    audio.unlock();
    const z = stage.def.zones;
    const names = ['mouth', 'nose', 'cheekL', 'cheekR', 'forehead', 'eyeL', 'eyeR'];
    const [x, y] = z[names[Math.floor(Math.random() * names.length)]];
    const p = stage.app.stage.toLocal({ x, y }, stage.headGroup);
    stage.strike(p.x, p.y, e.code === 'Enter' ? 3 : 1, 'punch');
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { persist(); backend.flush(); audio.stopFire(); }
  });
  window.addEventListener('pagehide', persist);

  setInterval(() => {
    const now = Date.now();
    hitTimes = hitTimes.filter((t) => now - t < 2000);
    $('cps').textContent = (hitTimes.length / 2).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    if (stage.ready) $('status').textContent = statusText();
  }, 250);
  setInterval(() => {
    if (!stage.ready) return;
    const s = songs.current;
    // لا يتفاعل مع الأغنية إلا بعد مرور ثوانٍ من بدايتها (الافتراضي 3)
    if (s && !stage.listening && songs.time >= (s.reactAfter ?? 3)) { stage.setListening(true, s); updateSongUI(); }
    if (stage.listening && stage.def.curse && !stage.dead && stage.fire <= 0 && save.charge < 100) {
      save.charge = Math.min(100, save.charge + 0.2 * 3 * (stage.song?.charge ?? 1) * (0.5 + stage.fearLevel));
    }
    if (stage.ice >= 0.95) unlock('freeze');
    updateButtons();
    if (s) updateSongUI();
  }, 200);
  setInterval(() => {
    if (document.visibilityState === 'visible' && $('screen-stats').classList.contains('active')) renderStats();
  }, Math.max(15, Number(CFG.sync?.dashboardSeconds) || 45) * 1000);
}

// تثبيت اللعبة وعملها بدون إنترنت (يتطلب https أو localhost)
function registerWorker() {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  navigator.serviceWorker.register('sw.js').catch((e) => console.warn('تعذر تسجيل خدمة العمل:', e.message));
}

async function init() {
  // نحمّل الخط قبل رسم كلمات الضربات داخل القماش
  await Promise.allSettled([document.fonts.load('40px Lalezar', 'طاخ'), document.fonts.load('800 16px Cairo', 'اضرب')]);
  const refs = await backend.init();
  cities = refs.cities;
  characters = refs.characters;
  if (!cities.some((c) => c.id === profile.city)) profile.city = cities[0].id;
  if (!characters.some((c) => c.id === profile.character) || !RIG[profile.character]) profile.character = characters[0].id;
  backend.onStatus = () => { if ($('screen-stats').classList.contains('active')) $('connState').textContent = connectionLabel(); };

  await stage.init();
  bind();
  if (profile.name) {
    backend.setPlayer(profile).then(updateUI);
    await loadCharacter();
  } else {
    await loadCharacter();
    openSetup();
  }
  backend.subscribe(() => {
    updateUI();
    if ($('screen-stats').classList.contains('active')) renderStats();
  });
  window.__darbha = { stage, backend };
  registerWorker();
}

init().catch((e) => {
  console.error(e);
  $('bootError').hidden = false;
  $('bootError').textContent = 'تعذر تشغيل اللعبة. جرّب متصفحاً أحدث يدعم WebGL.';
});
