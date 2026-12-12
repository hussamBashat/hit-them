// الإنجازات: تُحفظ كمعرّفات قصيرة داخل حالة الشخصية (damage.ach) فتُزامَن مع القاعدة بلا أي جدول جديد.
// test(d): شرط يُفحص تلقائياً من حالة الضرر؛ وما بلا test يُمنح بحدث مباشر عبر unlock(id).
import { MAX_TEETH } from './face.js';

export const ACH = [
  { id: 'h100',   icon: '👊', title: 'سخّنت إيدك',      desc: '100 ضربة', test: (d) => d.hits >= 100 },
  { id: 'h1000',  icon: '🥊', title: 'ملاكم هاوي',      desc: '1,000 ضربة', test: (d) => d.hits >= 1000 },
  { id: 'h10000', icon: '🏆', title: 'بطل الحارة',      desc: '10,000 ضربة', test: (d) => d.hits >= 10000 },
  { id: 'tooth1', icon: '🦷', title: 'أول سنّ',         desc: 'أطِر أول سنّ', test: (d) => d.teethLost >= 1 },
  { id: 'toothAll', icon: '😬', title: 'بلا أسنان',     desc: 'أطِر كل الأسنان', test: (d) => d.teethLost >= MAX_TEETH },
  { id: 'song1',  icon: '🎵', title: 'سميع',            desc: 'خلّه يسمع أغنية كاملة', test: (d) => d.songs >= 1 },
  { id: 'song10', icon: '🤪', title: 'مجنون أغاني',     desc: 'عذّبه بعشر أغانٍ', test: (d) => d.songs >= 10 },
  { id: 'bucket', icon: '🪣', title: 'نضّف الدم',       desc: 'استخدم الدلو' },
  { id: 'laugh',  icon: '😂', title: 'اضحك ولاك',       desc: 'اضحكه بالإجبار' },
  { id: 'freeze', icon: '🧊', title: 'ثلّاجة بشرية',    desc: 'اتركه في غرفة التجميد حتى يتجمّد تقريباً' },
  { id: 'revive', icon: '⚰️', title: 'انهض يا أبو الفقراء', desc: 'أيقظ المقبور من قبره', chars: ['maqbor'] },
  { id: 'curse1', icon: '🔥', title: 'أول لعنة',        desc: 'فعّل كرت اللعنة', chars: ['maqbor'], test: (d) => d.burns >= 1 },
  { id: 'curse10', icon: '☄️', title: 'سيّد اللعنات',   desc: 'فعّل كرت اللعنة 10 مرات', chars: ['maqbor'], test: (d) => d.burns >= 10 },
  { id: 'mol1',   icon: '🌿', title: 'أول ملوخية',      desc: 'أطعمه ملوخية', chars: ['abu'], test: (d) => d.molEaten >= 1 },
  { id: 'mol10',  icon: '🍲', title: 'ملوخية على الريق', desc: 'أطعمه 10 ملوخيات', chars: ['abu'], test: (d) => d.molEaten >= 10 },
  { id: 'gold',   icon: '⭐', title: 'ملوخية ذهبية',    desc: 'اربح ملوخية ذهبية وكلها', chars: ['abu'], test: (d) => d.goldEaten >= 1 },
];

export const achFor = (character) => ACH.filter((a) => !a.chars || a.chars.includes(character));
