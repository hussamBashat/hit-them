// يبني dist/index.html كملف واحد مكتفٍ بذاته (صور + أصوات + خطوط + مكتبات)
import * as esbuild from 'esbuild';
import { readFileSync, writeFileSync, readdirSync, copyFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(root, p));
const dataURL = (p, mime) => `data:${mime};base64,${read(p).toString('base64')}`;

const IMG = {};
for (const id of ['maqbor', 'abu']) {
  const file = id === 'maqbor' ? 'maq' : 'abu';
  for (const part of ['head', 'body']) IMG[`${id}_${part}`] = dataURL(`assets/img/${file}_${part}.webp`, 'image/webp');
}
const SFX = {};
// المؤثرات الصوتية اختيارية: إن لم يوجد المجلد يُبنى المشروع بدون أصوات
const sfxDir = join(root, 'assets/sfx');
if (existsSync(sfxDir)) {
  for (const f of readdirSync(sfxDir).sort()) {
    if (f.endsWith('.mp3')) SFX[f.slice(0, -4)] = dataURL(`assets/sfx/${f}`, 'audio/mpeg');
  }
} else console.warn('تنبيه: assets/sfx غير موجود، سيُبنى المشروع بدون مؤثرات صوتية');

const assets = {
  name: 'virtual-assets',
  setup(b) {
    b.onResolve({ filter: /^virtual:assets$/ }, () => ({ path: 'assets', namespace: 'va' }));
    b.onLoad({ filter: /.*/, namespace: 'va' }, () => ({
      contents: `export const IMG=${JSON.stringify(IMG)};export const SFX=${JSON.stringify(SFX)};`,
      loader: 'js',
    }));
  },
};

const out = await esbuild.build({
  entryPoints: [join(root, 'src/main.js')],
  bundle: true, minify: true, format: 'iife', target: ['es2020', 'safari15'],
  write: false, plugins: [assets], define: { __APP_VERSION__: JSON.stringify(JSON.parse(read('package.json')).version) }, legalComments: 'none', logLevel: 'warning',
});
const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');

const font = (family, pkg, file, weight, range) =>
  `@font-face{font-family:${family};font-weight:${weight};font-display:swap;unicode-range:${range};src:url(${dataURL(`node_modules/@fontsource/${pkg}/files/${file}`, 'font/woff2')}) format("woff2")}`;
const AR = 'U+0600-06FF,U+0750-077F,U+08A0-08FF,U+200C-200E,U+2010-2011,U+204F,U+2E41,U+FB50-FDFF,U+FE70-FEFC';
const LA = 'U+0000-00FF,U+2000-206F';
const fonts = [
  font('Lalezar', 'lalezar', 'lalezar-arabic-400-normal.woff2', 400, AR),
  font('Lalezar', 'lalezar', 'lalezar-latin-400-normal.woff2', 400, LA),
  font('Cairo', 'cairo', 'cairo-arabic-600-normal.woff2', '400 600', AR),
  font('Cairo', 'cairo', 'cairo-arabic-800-normal.woff2', '700 900', AR),
  font('Cairo', 'cairo', 'cairo-latin-600-normal.woff2', '400 900', LA),
].join('');

const css = (await esbuild.transform(read('src/styles.css').toString(), { loader: 'css', minify: true })).code;
// رابط الموقع النهائي (لـ canonical و og:url و og:image). غيّره عبر: SITE_URL=https://example.com npm run build
const SITE_URL = (process.env.SITE_URL || 'https://example.com').replace(/\/+$/, '');
const html = read('src/index.html').toString()
  .replace('/*__CSS__*/', () => fonts + css)
  .replace('/*__JS__*/', () => js)
  .replaceAll('__SITE_URL__', SITE_URL);

mkdirSync(join(root, 'dist'), { recursive: true });
writeFileSync(join(root, 'dist/index.html'), html);
// ملفات ثابتة تُنسخ كما هي بجانب index.html (مثل صورة المشاركة og-image.png)
if (existsSync(join(root, 'public'))) {
  const VERSION = JSON.parse(read('package.json')).version;
  for (const f of readdirSync(join(root, 'public'))) {
    if (/\.(txt|xml|js|webmanifest)$/.test(f)) { // ملفات نصية: نعوّض رابط الموقع ورقم الإصدار
      writeFileSync(join(root, 'dist', f), readFileSync(join(root, 'public', f), 'utf8').replaceAll('__SITE_URL__', SITE_URL).replaceAll('__APP_VERSION__', VERSION));
    } else copyFileSync(join(root, 'public', f), join(root, 'dist', f));
  }
}
// لا نمسح إعدادات المستخدم إن وُجدت
if (!existsSync(join(root, 'dist/config.js'))) copyFileSync(join(root, 'src/config.example.js'), join(root, 'dist/config.js'));
console.log(`dist/index.html ${(html.length / 1024).toFixed(0)} KB`);
