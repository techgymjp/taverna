/*
 * 15 言語の切り替え。文言は js/lang/<言語>.js に言語ごとに分けてある。
 * 言語は ?lang=xx → 前回選んだ言語 → 端末の言語 の順に決め、その言語のファイルだけを読み込む。
 */
const I18N = (() => {
  const KEY = 'taberuna.lang';
  // code: ファイル名 / name: 言語の名前（その言語で） / bcp: 音声合成の言語 / dir: 書く向き
  const LANGS = [
    { code: 'ja', name: '日本語', bcp: 'ja-JP' },
    { code: 'en', name: 'English', bcp: 'en-US' },
    { code: 'es', name: 'Español', bcp: 'es-ES' },
    { code: 'pt', name: 'Português', bcp: 'pt-BR' },
    { code: 'de', name: 'Deutsch', bcp: 'de-DE' },
    { code: 'fr', name: 'Français', bcp: 'fr-FR' },
    { code: 'it', name: 'Italiano', bcp: 'it-IT' },
    { code: 'ko', name: '한국어', bcp: 'ko-KR' },
    { code: 'zh-TW', name: '繁體中文', bcp: 'zh-TW' },
    { code: 'id', name: 'Bahasa Indonesia', bcp: 'id-ID' },
    { code: 'ru', name: 'Русский', bcp: 'ru-RU' },
    { code: 'vi', name: 'Tiếng Việt', bcp: 'vi-VN' },
    { code: 'tr', name: 'Türkçe', bcp: 'tr-TR' },
    { code: 'th', name: 'ไทย', bcp: 'th-TH' },
    { code: 'ar', name: 'العربية', bcp: 'ar-SA', dir: 'rtl' },
  ];
  const CODES = LANGS.map((l) => l.code);

  // en-US → en、zh-Hant / zh-HK → zh-TW のように、対応している言語に合わせる
  function match(tag) {
    if (!tag) return null;
    const t = String(tag).toLowerCase();
    if (t.startsWith('zh')) return 'zh-TW';
    if (t.startsWith('in')) return 'id';
    const base = t.split(/[-_]/)[0];
    return CODES.find((c) => c.toLowerCase() === base) || null;
  }

  function detect() {
    const q = match(new URLSearchParams(location.search).get('lang'));
    if (q) {
      try { localStorage.setItem(KEY, q); } catch { /* 保存できなくても動く */ }
      return q;
    }
    try {
      const saved = match(localStorage.getItem(KEY));
      if (saved) return saved;
    } catch { /* 保存できなくても動く */ }
    for (const tag of navigator.languages || [navigator.language]) {
      const m = match(tag);
      if (m) return m;
    }
    return 'en';
  }

  const lang = detect();
  const info = LANGS.find((l) => l.code === lang);
  const packs = {};

  // 言語ファイルから呼ばれる
  function register(code, pack) { packs[code] = pack; }

  // 選んだ言語のファイルを、この後のスクリプトより先に読み込む
  const me = document.currentScript;
  const ver = me && me.src.includes('?') ? me.src.slice(me.src.indexOf('?')) : '';
  document.write(`<script src="js/lang/${lang}.js${ver}"><\/script>`);

  // Web 版だけの文言（アプリには入れない：scripts/build-web.js が消す）
  // web-only:start
  const WEB = {
    ja: ['📱 Android アプリ版（Google Play）', 'Google Play および Google Play ロゴは Google LLC の商標です。'],
    en: ['📱 Get the Android app on Google Play', 'Google Play and the Google Play logo are trademarks of Google LLC.'],
    es: ['📱 Consigue la app para Android en Google Play', 'Google Play y el logotipo de Google Play son marcas de Google LLC.'],
    pt: ['📱 Baixe o app para Android no Google Play', 'Google Play e o logotipo do Google Play são marcas da Google LLC.'],
    de: ['📱 Die Android-App bei Google Play', 'Google Play und das Google Play-Logo sind Marken von Google LLC.'],
    fr: ['📱 L\'application Android sur Google Play', 'Google Play et le logo Google Play sont des marques de Google LLC.'],
    it: ['📱 Scarica l\'app Android su Google Play', 'Google Play e il logo Google Play sono marchi di Google LLC.'],
    ko: ['📱 Google Play에서 Android 앱 받기', 'Google Play 및 Google Play 로고는 Google LLC의 상표입니다.'],
    'zh-TW': ['📱 在 Google Play 下載 Android 版', 'Google Play 和 Google Play 標誌是 Google LLC 的商標。'],
    id: ['📱 Dapatkan aplikasi Android di Google Play', 'Google Play dan logo Google Play adalah merek dagang Google LLC.'],
    ru: ['📱 Приложение для Android в Google Play', 'Google Play и логотип Google Play являются товарными знаками Google LLC.'],
    vi: ['📱 Tải ứng dụng Android trên Google Play', 'Google Play và biểu trưng Google Play là nhãn hiệu của Google LLC.'],
    tr: ['📱 Android uygulamasını Google Play\'den indir', 'Google Play ve Google Play logosu Google LLC\'nin ticari markalarıdır.'],
    th: ['📱 ดาวน์โหลดแอป Android บน Google Play', 'Google Play และโลโก้ Google Play เป็นเครื่องหมายการค้าของ Google LLC'],
    ar: ['📱 احصل على تطبيق Android من Google Play', 'Google Play وشعار Google Play علامتان تجاريتان لشركة Google LLC.'],
  };
  const web = WEB[lang] || WEB.en;
  const webText = { playStoreLink: web[0], playStoreTm: web[1] };
  // web-only:end

  // 文言を取り出す。{name} の部分は vars で置きかえる
  function t(key, vars) {
    const ui = (packs[lang] || packs.en || {}).ui || {};
    let v = ui[key];
    // web-only:start
    if (v === undefined) v = webText[key];
    // web-only:end
    if (v === undefined) v = key;
    if (typeof v === 'string' && vars) v = v.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
    return v;
  }

  // 植物・きのこのデータ（js/data.js の日本語）を、いまの言語に置きかえる
  function localizeData(STAGES, KINDS, LEVELS, SPECIES) {
    const p = packs[lang];
    if (!p || !p.species) return;
    STAGES.forEach((s) => Object.assign(s, p.stages[s.id]));
    Object.entries(p.kinds).forEach(([k, label]) => { KINDS[k].label = label; });
    Object.entries(p.levels).forEach(([k, label]) => { LEVELS[k].label = label; });
    SPECIES.forEach((s) => {
      const d = p.species[s.id];
      if (!d) return;
      [s.name, s.point] = d;
      if (typeof s.like === 'string') s.like = d[2] || s.like;
    });
  }

  // 言語を切り替えてページを読み込み直す
  function setLang(next) {
    try { localStorage.setItem(KEY, next); } catch { /* 保存できなくても動く */ }
    const u = new URL(location.href);
    u.searchParams.set('lang', next);
    location.href = u.toString();
  }

  // HTML の data-i18n 属性がついた所を、いまの言語の文言にする
  function apply() {
    document.documentElement.lang = lang;
    document.documentElement.dir = info.dir || 'ltr';
    document.title = t('pageTitle');
    document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
    document.querySelectorAll('[data-i18n-html]').forEach((el) => { el.innerHTML = t(el.dataset.i18nHtml); });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => { el.placeholder = t(el.dataset.i18nPlaceholder); });
    document.querySelectorAll('[data-i18n-aria]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
    document.querySelectorAll('[data-i18n-title]').forEach((el) => { el.title = t(el.dataset.i18nTitle); });
    const logo = document.getElementById('logo');
    if (logo) {
      const { chars, danger } = t('logo');
      logo.innerHTML = chars.map((c, i) => `<span${danger.includes(i) ? ' class="danger"' : ''}>${c}</span>`).join('');
      // 1 文字ずつの札（日本語・中国語）か、単語ごとの札か
      logo.classList.toggle('words', chars.some((c) => [...c].length > 1));
    }
  }

  return { lang, info, LANGS, t, register, localizeData, setLang, apply };
})();

if (typeof module !== 'undefined') module.exports = I18N;
