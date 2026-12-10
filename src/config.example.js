// إعدادات اللعبة. اترك القيم فارغة لتعمل محلياً (الإحصائيات على الجهاز فقط).
// ضع هنا المفتاح العام فقط (anon أو publishable). لا تضع مفتاح service_role أو secret إطلاقاً.
window.DARBHA_CONFIG = {
  supabaseUrl: '',      // جذر المشروع فقط: https://abcdefgh.supabase.co  (بدون /rest/v1)
  supabaseAnonKey: '',  // مثال: sb_publishable_... أو eyJhbGciOi...

  // الأغاني: ضع ملفاتك (mp3/ogg/m4a) في مجلد songs بجانب index.html ثم اذكرها هنا.
  // افتراضياً كل أغنية تعمل لكل المدن وكل الشخصيات. للتخصيص أضف characters و/أو cities.
  // الدرجات اختيارية (تُشتق من اسم الأغنية تلقائياً فتختلف كل أغنية عن الأخرى):
  //   style: tremble | rage | laugh | cry | dizzy | burn   — نمط العذاب
  //   fear, fire, mad, charge: من 0.5 إلى 2 — الرعب، النار/حرق القبر، الجنون المضاف، تسريع شحن اللعنة
  //   (النار وكرت اللعنة للمقبور فقط؛ «أبو رقبة» يصرخ ويجن بلا نار)
  //   reactAfter: كم ثانية قبل أن يبدأ يتفاعل (الافتراضي 3)
  songs: [
    // 'songs/اغنية1.mp3',
    // { src: 'songs/اغنية2.mp3', title: 'اسم يظهر', characters: ['maqbor'], cities: ['homs', 'hama'], style: 'rage', fear: 1.6, mad: 1.8 },
  ],

  // معلومات «حول اللعبة» (تُخفى الحقول الفارغة). للرابط استخدم https://...
  credits: {
    developer: { name: '', url: '' },    // المطوّر وموقعه
    characters: { name: '', url: '' },   // مصدر الشخصيات
    repo: '',                            // رابط المشروع على GitHub (اختياري)
    community: '',                       // رابط مجموعة فيسبوك «مجتمع اللعبة على فيسبوك» (اختياري)
  },
  shareUrl: '',  // رابط اللعبة عند المشاركة (الافتراضي: رابط الصفحة الحالية)

  // إعدادات الاتصال بالخادم (الافتراضات مناسبة للخطة المجانية)
  sync: { flushSeconds: 20, realtime: false, dashboardSeconds: 45 },
};
