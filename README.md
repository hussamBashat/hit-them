# اضربهم - لحتى ينالوا حسابهم

لعبة نقر وتحدٍّ بين المحافظات. PixiJS في الواجهة، وSupabase للإحصائيات (اختياري).

## التشغيل محلياً
```bash
npm ci
npm run build        # ينتج dist/index.html (ملف واحد) + dist/config.js
```
افتح `dist/index.html` عبر خادم محلي (مثلاً `npx serve dist`). بدون ضبط Supabase تعمل اللعبة محلياً.

## ربط Supabase (اختياري)
1. أنشئ مشروعاً مجانياً في supabase.com وفعّل **Anonymous sign-ins**.
2. نفّذ ملفات `supabase/migrations/` بالترتيب في SQL Editor.
3. انسخ `src/config.example.js` إلى `dist/config.js` وضع `supabaseUrl` (جذر المشروع فقط، بدون `/rest/v1`) و`supabaseAnonKey` (المفتاح العام فقط).

التفاصيل: `supabase/دليل-الربط-مع-Supabase.md`.

## المساهمة
اقرأ [CONTRIBUTING.md](CONTRIBUTING.md). كل التعديلات عبر Pull Request ولا تُدمج إلا بعد موافقة المالك.

## الترخيص
الكود: MIT (LICENSE). الصور والأصوات: انظر ASSETS.md.
