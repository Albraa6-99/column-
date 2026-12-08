import { fetchFullQuranForOffline, SurahData, SurahMeta } from './quranUtils';
import { getAllReciters } from '../data/reciters';
import { LiteOfflineConfig, OfflineEdition } from '../types';

export const AUTO_LITE_CONFIG: LiteOfflineConfig = {
  visualMode: 'fast_mobile',
  includeMemorize: true,
  includeWird: true,
  searchMode: 'surah_only',
  historyMode: 'compact_10',
  correctionAlertMode: 'visual_chime',
  includeQuickGuide: true,
  includeOnlineReciterStream: false,
};

const FULL_OFFLINE_CONFIG: LiteOfflineConfig = {
  visualMode: 'full_glass',
  includeMemorize: true,
  includeWird: true,
  searchMode: 'full_ayahs',
  historyMode: 'full',
  correctionAlertMode: 'visual_chime',
  includeQuickGuide: true,
  includeOnlineReciterStream: true,
};

export async function downloadOfflineHtmlApp(
  edition: OfflineEdition = 'full',
  customLiteConfig?: LiteOfflineConfig
): Promise<void> {
  const isLite = edition === 'lite';
  const cfg: LiteOfflineConfig = isLite
    ? { ...AUTO_LITE_CONFIG, ...(customLiteConfig || {}) }
    : FULL_OFFLINE_CONFIG;

  // BOTH Full and Lite embed the ENTIRE 114-Surah Holy Quran completely offline!
  const allSurahs: SurahData[] = await fetchFullQuranForOffline();
  const metaList: SurahMeta[] = allSurahs.map((s) => ({
    number: s.number,
    name: s.name,
    englishName: s.englishName,
    revelationType: s.revelationType,
    numberOfAyahs: s.numberOfAyahs || s.ayahs.length,
  }));

  // Compact tuple packing in Lite shrinks DOM/JSON memory on mobile while keeping all 114 Surahs & 6,236 Ayahs!
  const packedSurahs = isLite
    ? allSurahs.map((s) => [
        s.number,
        s.ayahs.map((a) => [a.number, a.numberInSurah, a.text, a.page, a.juz]),
      ])
    : allSurahs.map((s) => ({
        number: s.number,
        name: s.name,
        englishName: s.englishName,
        revelationType: s.revelationType,
        numberOfAyahs: s.numberOfAyahs || s.ayahs.length,
        ayahs: s.ayahs.map((a) => ({
          number: a.number,
          numberInSurah: a.numberInSurah,
          text: a.text,
          page: a.page,
          juz: a.juz,
        })),
      }));

  const recitersList = cfg.includeOnlineReciterStream
    ? getAllReciters().map((r) => ({
        id: r.id,
        nameAr: r.nameAr,
        nameEn: r.nameEn,
        countryAr: r.countryAr,
        countryEn: r.countryEn,
        audioType: r.audioType,
        baseUrl: r.baseUrl,
        availableSurahs: r.availableSurahs,
      }))
    : [];

  const safeQuranJson = JSON.stringify(packedSurahs).replace(/<\//g, '<\\/');
  const safeMetaJson = JSON.stringify(metaList).replace(/<\//g, '<\\/');
  const safeRecitersJson = JSON.stringify(recitersList).replace(/<\//g, '<\\/');
  const safeCfgJson = JSON.stringify(cfg).replace(/<\//g, '<\\/');

  const isFastMobile = cfg.visualMode === 'fast_mobile';
  const glassBackdrop = isFastMobile ? 'none' : 'blur(26px)';
  const surfaceBgDark = isFastMobile ? '#0e1e17' : 'rgba(14, 30, 23, 0.68)';
  const surfaceInnerDark = isFastMobile ? '#152b21' : 'rgba(20, 44, 34, 0.62)';
  const surfaceBgLight = isFastMobile ? '#ffffff' : 'rgba(255, 255, 255, 0.72)';
  const surfaceInnerLight = isFastMobile ? '#f4f9f6' : 'rgba(255, 255, 255, 0.64)';

  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl" class="dark">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
<title>Rattil Offline · رتِّل (${isLite ? 'النسخة الخفيفة المخصّصة' : 'النسخة الكاملة المتطورة'})</title>
<style>
  :root, .dark {
    --bg: #08120e;
    --bg-grad: ${
      isFastMobile
        ? '#08120e'
        : 'radial-gradient(circle at 15% 15%, rgba(6, 78, 59, 0.36) 0%, transparent 48%), radial-gradient(circle at 85% 20%, rgba(212, 175, 55, 0.16) 0%, transparent 45%), #08120e'
    };
    --surface: ${surfaceBgDark};
    --surface-inner: ${surfaceInnerDark};
    --border: rgba(110, 255, 192, 0.24);
    --text: #eef6f1;
    --muted: #a6b7ad;
    --primary: #6effc0;
    --primary-dim: rgba(0, 82, 54, 0.8);
    --secondary: #e9c349;
    --error: #ffb4ab;
    --error-dim: rgba(122, 0, 9, 0.82);
  }
  .light {
    --bg: #eef7f2;
    --bg-grad: ${
      isFastMobile
        ? '#eef7f2'
        : 'radial-gradient(circle at 18% 12%, rgba(0, 108, 74, 0.16) 0%, transparent 48%), radial-gradient(circle at 85% 18%, rgba(200, 155, 30, 0.14) 0%, transparent 45%), #eef7f2'
    };
    --surface: ${surfaceBgLight};
    --surface-inner: ${surfaceInnerLight};
    --border: rgba(0, 108, 74, 0.22);
    --text: #102019;
    --muted: #455c51;
    --primary: #006c4a;
    --primary-dim: rgba(210, 246, 229, 0.92);
    --secondary: #8a6500;
    --error: #ba1a1a;
    --error-dim: rgba(255, 218, 214, 0.92);
  }
  * { box-sizing: border-box; -ms-overflow-style: none; scrollbar-width: none; }
  *::-webkit-scrollbar { display: none; width: 0; height: 0; }
  html, body {
    margin: 0; padding: 0; min-height: 100dvh; overflow-x: clip;
    -webkit-text-size-adjust: 100%; text-size-adjust: 100%;
    background: var(--bg-grad); background-attachment: fixed; color: var(--text);
    font-family: system-ui, -apple-system, 'Segoe UI', Tahoma, Arial, sans-serif;
  }
  .font-quran {
    font-family: 'Amiri Quran', 'Scheherazade New', 'Traditional Arabic', 'Geeza Pro', Georgia, serif;
    line-height: 2.35;
  }
  .container { max-width: 1080px; margin: 0 auto; padding: calc(14px + env(safe-area-inset-top, 0px)) 14px calc(134px + env(safe-area-inset-bottom, 0px)); }
  .topbar {
    position: sticky; top: max(8px, env(safe-area-inset-top, 0px)); z-index: 30;
    margin: 8px auto 0; width: calc(100% - 20px); max-width: 1052px;
    background: var(--surface);
    backdrop-filter: ${glassBackdrop}; -webkit-backdrop-filter: ${glassBackdrop};
    border: 1px solid var(--border);
    border-radius: 24px;
    padding: 10px 14px;
    box-shadow: 0 10px 28px rgba(0,0,0,0.2);
    display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
  }
  .btn {
    min-height: 40px; padding: 7px 14px; border-radius: 9999px;
    border: 1px solid var(--border); background: var(--surface-inner); color: var(--text);
    backdrop-filter: ${glassBackdrop}; -webkit-backdrop-filter: ${glassBackdrop};
    font-weight: 700; font-size: 13px; cursor: pointer;
    display: inline-flex; align-items: center; justify-content: center; gap: 6px; max-width: 100%;
    transition: border-color 0.2s ease, opacity 0.2s ease;
  }
  .btn:hover { border-color: var(--primary); }
  .btn-primary { background: var(--primary); color: #062117; border-color: var(--primary); }
  .light .btn-primary { color: #ffffff; }
  .btn-secondary { background: color-mix(in srgb, var(--secondary) 18%, transparent); color: var(--secondary); border-color: color-mix(in srgb, var(--secondary) 55%, transparent); }
  .btn-danger { border-color: var(--error); color: var(--error); }
  .card {
    background: var(--surface); border: 1px solid var(--border);
    backdrop-filter: ${glassBackdrop}; -webkit-backdrop-filter: ${glassBackdrop};
    border-radius: 26px; padding: 16px;
    box-shadow: 0 10px 28px rgba(0,0,0,0.16);
  }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(240px, 100%), 1fr)); gap: 12px; }
  .surah-btn {
    display: flex; align-items: center; justify-content: space-between;
    padding: 13px 15px; border-radius: 24px; border: 1px solid var(--border);
    background: var(--surface); color: var(--text); cursor: pointer; text-align: start;
    transition: border-color 0.2s ease;
  }
  .surah-btn:hover { border-color: var(--primary); }
  .num-badge {
    width: 40px; height: 40px; border-radius: 9999px;
    background: color-mix(in srgb, var(--primary) 18%, transparent);
    color: var(--primary); font-weight: 800;
    display: flex; align-items: center; justify-content: center; flex-shrink: 0;
  }
  .input, select.btn {
    min-height: 42px; padding: 8px 16px; border-radius: 9999px;
    border: 1px solid var(--border); background: var(--surface-inner); color: var(--text);
    font-size: 13px; outline: none;
  }
  .input { width: 100%; }
  .input:focus { border-color: var(--primary); }
  .mushaf-madani {
    background: ${isFastMobile ? '#0f1e18' : 'linear-gradient(180deg, rgba(16, 30, 24, 0.9) 0%, rgba(12, 22, 18, 0.94) 100%)'};
    border: 3px double rgba(72, 168, 128, 0.62); color: #eef5f0; border-radius: 28px; padding: 20px;
  }
  .light .mushaf-madani {
    background: ${isFastMobile ? '#fbf8ee' : 'linear-gradient(180deg, rgba(252, 250, 242, 0.94) 0%, rgba(245, 239, 224, 0.95) 100%)'};
    border: 3px double #1d6b4d; color: #17231c;
  }
  .mushaf-makki {
    background: ${isFastMobile ? '#17140f' : 'linear-gradient(180deg, rgba(26, 22, 16, 0.92) 0%, rgba(18, 15, 11, 0.95) 100%)'};
    border: 3px double rgba(182, 138, 45, 0.65); color: #f3ead7; border-radius: 28px; padding: 20px;
  }
  .light .mushaf-makki {
    background: ${isFastMobile ? '#fdf9ee' : 'linear-gradient(180deg, rgba(255, 253, 247, 0.95) 0%, rgba(247, 240, 222, 0.95) 100%)'};
    border: 3px double #b68a2d; color: #1f1a12;
  }
  .mushaf-classic { background: #1e1a13; border: 4px double #8a6f3c; color: #eae0ca; border-radius: 26px; padding: 20px; }
  .light .mushaf-classic { background: #fbf4e4; border: 4px double #9e7e46; color: #1c160c; }
  .mushaf-modern { background: var(--surface); border: 1px solid var(--border); border-radius: 28px; padding: 20px; }
  .ayah-word { display: inline; border-radius: 6px; padding: 0 2px; }
  .word-current { color: var(--secondary); text-decoration: underline; text-underline-offset: 6px; }
  .word-passed { color: var(--primary); }
  .word-error { color: var(--error); background: color-mix(in srgb, var(--error-dim) 60%, transparent); border-bottom: 2px solid var(--error); }
  .word-hidden { color: transparent; background: color-mix(in srgb, var(--text) 16%, transparent); border-radius: 8px; user-select: none; }
  .ayah-num {
    display: inline-flex; align-items: center; justify-content: center;
    min-width: 34px; height: 34px; padding: 0 6px; border-radius: 9999px;
    border: 1px solid color-mix(in srgb, var(--secondary) 60%, transparent);
    color: var(--secondary); font-size: 11px; font-weight: 800; margin: 0 5px;
    background: transparent; cursor: pointer; vertical-align: middle;
  }
  .bottom-nav {
    position: fixed; bottom: max(8px, env(safe-area-inset-bottom, 0px)); left: 50%; transform: translateX(-50%);
    width: calc(100% - 16px); max-width: 520px; z-index: 40;
    background: var(--surface);
    backdrop-filter: ${glassBackdrop}; -webkit-backdrop-filter: ${glassBackdrop}; border: 1px solid var(--border);
    border-radius: 9999px; display: grid;
    padding: 5px; box-shadow: 0 10px 28px rgba(0,0,0,0.28);
  }
  .nav-btn {
    border: none; background: transparent; color: var(--muted);
    min-height: 40px; font-weight: 700; font-size: 11px; cursor: pointer;
    border-radius: 9999px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 0 4px;
  }
  .nav-btn.active { color: var(--primary); background: color-mix(in srgb, var(--primary) 14%, transparent); }
  .floating-chip {
    position: fixed; bottom: calc(82px + env(safe-area-inset-bottom, 0px)); left: 12px; z-index: 45;
    max-width: calc(100vw - 24px);
    background: var(--surface); border: 1px solid var(--primary);
    border-radius: 9999px; padding: 6px 12px; display: flex; align-items: center; gap: 8px;
    box-shadow: 0 10px 26px rgba(0,0,0,0.3);
  }
  .restore-pill {
    position: fixed; top: max(10px, env(safe-area-inset-top, 0px)); right: 12px; z-index: 45;
    border-radius: 9999px; padding: 7px 14px; background: var(--surface);
    border: 1px solid var(--border); color: var(--primary);
    font-weight: 700; font-size: 12px; cursor: pointer;
  }
  .modal-bg {
    position: fixed; inset: 0; background: rgba(0,0,0,0.72); z-index: 60;
    display: flex; align-items: center; justify-content: center; padding: 12px;
  }
  .mic-fab {
    position: fixed; bottom: calc(74px + env(safe-area-inset-bottom, 0px)); left: 50%; transform: translateX(-50%); z-index: 35;
    min-width: 72px; height: 56px; padding: 0 20px; border-radius: 9999px;
    border: 2px solid var(--primary); background: var(--primary-dim); color: var(--primary);
    font-size: 13px; font-weight: 800; cursor: pointer; box-shadow: 0 10px 26px rgba(0,0,0,0.35);
  }
  .mic-fab.session-clean { bottom: max(16px, env(safe-area-inset-bottom, 0px)); }
  .mic-fab.listening { border-color: var(--error); background: var(--error-dim); color: var(--error); }
  .mic-live-bar {
    position: fixed; bottom: calc(138px + env(safe-area-inset-bottom, 0px)); left: 50%; transform: translateX(-50%); z-index: 34;
    width: min(94vw, 440px); background: var(--surface); border: 1px solid var(--border);
    border-radius: 20px; padding: 9px 12px; display: flex; flex-direction: column; gap: 6px;
    box-shadow: 0 10px 28px rgba(0,0,0,0.28);
  }
  .mic-live-bar.session-clean { bottom: calc(80px + env(safe-area-inset-bottom, 0px)); }
  .mic-meter-track { width: 100%; height: 6px; border-radius: 9999px; background: color-mix(in srgb, var(--text) 12%, transparent); overflow: hidden; }
  .mic-meter-fill { height: 100%; width: 6%; border-radius: 9999px; background: var(--primary); transition: width 0.08s linear; }
  .toast {
    position: fixed; top: 72px; left: 50%; transform: translateX(-50%); z-index: 70;
    max-width: calc(100vw - 24px);
    background: var(--surface); border: 1px solid var(--secondary);
    border-radius: 9999px; padding: 10px 18px; font-size: 13px; box-shadow: 0 10px 28px rgba(0,0,0,0.35);
  }
  @media (max-width: 340px) {
    html { font-size: 13px; }
    .container { padding: 10px 10px 110px; }
    .mushaf-madani, .mushaf-makki, .mushaf-classic, .mushaf-modern { padding: 14px; }
    .font-quran { font-size: 20px !important; }
  }
  @media (min-width: 341px) and (max-width: 480px) {
    .container { padding: 12px 12px 118px; }
    .mushaf-madani, .mushaf-makki, .mushaf-classic, .mushaf-modern { padding: 16px; }
  }
</style>
</head>
<body>
<div id="app"></div>
<script>
(function(){
  var EDITION = '${edition}';
  var LITE_CFG = ${safeCfgJson};
  var META = ${safeMetaJson};
  var RAW_QURAN = ${safeQuranJson};
  var QURAN_MAP = {};

  function detectLang() {
    var raw = String((navigator.language || (navigator.languages && navigator.languages[0]) || 'ar')).toLowerCase();
    return raw.indexOf('ar') === 0 ? 'ar' : 'en';
  }
  function detectTheme() {
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark';
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) return 'light';
    return 'dark';
  }

  // Hydrate all 114 Surahs immediately (works for BOTH Full objects and Lite compact tuples)
  if (Array.isArray(RAW_QURAN)) {
    RAW_QURAN.forEach(function(item){
      if (Array.isArray(item)) {
        var sNum = item[0];
        var m = META[sNum - 1] || { number: sNum, name: 'سورة ' + sNum, englishName: 'Surah ' + sNum, revelationType: 'Meccan', numberOfAyahs: item[1].length };
        QURAN_MAP[sNum] = {
          number: sNum,
          name: m.name,
          englishName: m.englishName,
          revelationType: m.revelationType,
          numberOfAyahs: m.numberOfAyahs || item[1].length,
          ayahs: item[1].map(function(t){ return { number: t[0], numberInSurah: t[1], text: t[2], page: t[3], juz: t[4] }; })
        };
      } else if (item && item.number) {
        QURAN_MAP[item.number] = item;
      }
    });
  }

  function getSurahSync(num) { return QURAN_MAP[num] || null; }

  var RECITERS = ${safeRecitersJson};
  var STORAGE_KEY = EDITION === 'lite' ? 'rattil_offline_lite_state_v3' : 'rattil_offline_full_state_v3';

  var defaultState = {
    langMode: 'auto',
    lang: detectLang(),
    themeMode: 'auto',
    theme: detectTheme(),
    tab: 'home',
    surahNum: 1,
    pageIdx: 0,
    layout: 'book',
    mushafStyle: 'madani',
    mode: 'read',
    tolerance: 'flexible',
    jumpMode: 'floating',
    reciterId: RECITERS[0] ? RECITERS[0].id : 'yasser',
    hideTopBar: false,
    autoHideSessionUi: true,
    autoCloseSadaqallah: true,
    autoOpenBasmala: false,
    ayahRepeat: 1,
    surahRepeat: 1,
    fromAyah: null,
    toAyah: null,
    wirdEnabled: true,
    wirdTarget: 4,
    wirdDoneToday: 0,
    wirdTotalPages: 0,
    wirdDate: new Date().toISOString().slice(0,10),
    history: []
  };

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return Object.assign({}, defaultState);
      var parsed = JSON.parse(raw);
      var st = Object.assign({}, defaultState, parsed);
      if (st.langMode === 'auto') st.lang = detectLang();
      if (st.themeMode === 'auto') st.theme = detectTheme();
      var today = new Date().toISOString().slice(0,10);
      if (st.wirdDate !== today) { st.wirdDate = today; st.wirdDoneToday = 0; }
      return st;
    } catch(e) { return Object.assign({}, defaultState); }
  }

  var state = loadState();
  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch(e) {}
  }

  if (window.matchMedia) {
    var mqlTheme = window.matchMedia('(prefers-color-scheme: dark)');
    var onThemeSys = function(){ if(state.themeMode === 'auto'){ state.theme = detectTheme(); render(); } };
    if (mqlTheme.addEventListener) mqlTheme.addEventListener('change', onThemeSys);
    else if (mqlTheme.addListener) mqlTheme.addListener(onThemeSys);
  }
  window.addEventListener('languagechange', function(){
    if (state.langMode === 'auto') { state.lang = detectLang(); render(); }
  });

  var searchQ = '';
  var isListening = false;
  var isHomeListening = false;
  var micEngineMode = 'idle';
  var lastHeardSnippet = '';
  var showMicHelp = false;
  var micHelpReason = '';
  var activeAyahIdx = 0;
  var activeWordIdx = 0;
  var errorWordIdx = -1;
  var revealedSet = {};
  var pendingJump = null;
  var showSettings = false;
  var showAbout = false;
  var showQuickGuide = false;
  var toastText = '';
  var audioEl = new Audio();
  var isPlayingListen = false;
  var ayahLoopCount = 0;
  var surahLoopCount = 0;
  var recognition = null;
  var homeRecognition = null;
  var wakeRecognition = null;
  var sessionMistakes = [];
  var directStream = null;
  var directCtx = null;
  var directAnalyser = null;
  var directRafId = 0;
  var lastVoiceAdvanceMs = 0;
  var autoPaceVoice = true;
  var imitateTimer = 0;
  var imitateTurn = 'pause';
  var userForceShowUi = false;

  function isSessionUiHidden() {
    return Boolean(state.tab === 'mushaf' && state.autoHideSessionUi && !userForceShowUi && (isListening || isPlayingListen));
  }

  var T = {
    ar: {
      title: EDITION === 'lite' ? 'رتِّل الخفيفة (١١٤ سورة)' : 'رتِّل الكاملة (١١٤ سورة)',
      sub: EDITION === 'lite'
        ? 'القرآن الكريم كاملاً (١١٤ سورة) بإعداد مخصّص خفيف للجوال ويعمل بالكامل بدون إنترنت'
        : 'النسخة الكاملة المتطورة: القرآن الكريم كاملاً (١١٤ سورة)، تتبع صوتي، بحث بالآيات، ومؤثرات كاملة دون إنترنت',
      home: 'الرئيسية', mushaf: 'المصحف', wird: 'الورد', history: 'السجل',
      search: LITE_CFG.searchMode === 'full_ayahs' ? 'ابحث باسم السورة أو بأي كلمة من آيات القرآن...' : 'ابحث عن سورة أو قل اسمها بالميكروفون...',
      voiceBtn: 'بحث صوتي', voiceListeningBtn: 'يستمع...',
      read: 'قراءة وتصحيح', listen: 'استماع', memorize: 'تسميع', imitate: 'محاكاة',
      book: 'كتاب (تقليب)', scroll: 'تمرير', prev: 'السابقة', next: 'التالية',
      prevSurah: 'السورة السابقة', nextSurah: 'السورة التالية',
      page: 'صفحة', of: 'من', juz: 'الجزء', startMic: 'تلاوة', stopMic: 'إيقاف',
      startListen: 'استماع', stopListen: 'إيقاف', startImitate: 'بدء المحاكاة', stopImitate: 'إيقاف المحاكاة',
      wirdTitle: 'الورد اليومي', completed: 'المنجز اليوم', remaining: 'المتبقي',
      addPage: '+ صفحة منجزة', total: 'إجمالي الصفحات', historyTitle: 'السجل',
      clearAll: 'مسح الكل', del: 'حذف', emptyHist: 'لا توجد أخطاء مسجلة بعد',
      offlineAudio: 'التشغيل الصوتي للقراء يتطلب اتصالاً بالإنترنت، بينما القرآن والتتبع والميكروفون والتسميع والورد يعملون أوفلاين بالكامل.',
      jumpTo: 'الانتقال إلى:', stay: 'إغلاق', settings: 'الإعدادات',
      langModeLbl: 'اللغة', langAuto: 'تلقائي (حسب الجهاز)', langAr: 'العربية', langEn: 'English',
      themeModeLbl: 'المظهر', themeAuto: 'تلقائي (حسب الجهاز)', themeDark: 'داكن', themeLight: 'فاتح',
      jumpMode: 'الانتقال بين السور/الصفحات', jmFloat: 'زر عائم', jmPop: 'نافذة', jmAuto: 'تلقائي', jmOff: 'إيقاف',
      styleLabel: 'نمط المصحف', madani: 'المدني', makki: 'المكي', classic: 'كلاسيكي', modern: 'عصري',
      reciterLabel: 'القارئ', ayahRepeatLabel: 'تكرار الآية', surahRepeatLabel: 'تكرار السورة',
      fromAyahLabel: 'من آية', toAyahLabel: 'إلى آية', autoPh: 'تلقائي',
      voiceCloseLbl: 'إغلاق تلقائي عند «صدق الله العظيم»',
      voiceOpenLbl: 'فتح تلقائي عند «بسم الله الرحمن الرحيم»',
      hideBar: 'إخفاء الشريط', showBar: 'إظهار الشريط',
      restoreUi: 'إظهار الأشرطة والأزرار',
      autoHideLbl: 'إخفاء الأشرطة وأزرار الصفحات تلقائياً أثناء التلاوة/التسميع/الاستماع',
      voiceClosedMsg: 'تم إغلاق الميكروفون عند قول: صدق الله العظيم',
      voiceOpenedMsg: 'تم فتح الميكروفون بعد البسملة',
      aboutBtn: 'حول', aboutTitle: 'معلومات عن البرنامج',
      aboutCreatorLbl: 'منشئ البرنامج: البراء حسن · الشركة: تيك',
      guideBtn: '؟ دليل', guideTitle: 'دليل الاستخدام السريع بدون نت',
      guideBody: '• اضغط «تلاوة» للتتبع بالميكروفون تلقائياً.\\n• بعد إتمام آخر آية في أي سورة واقرأ السورة التالية سينتقل المصحف لها تلقائياً.\\n• تتزامن اللغة والمظهر تلقائياً مع متصفحك وجهازك ويمكنك التعديل من الإعدادات.',
      micListeningLbl: 'الميكروفون يستمع لتلاوتك...',
      micDirectModeLbl: 'الميكروفون المحلي نشط (بدون نت)',
      micDirectHint: 'الميكروفون متصل محلياً؛ يمكنك تفعيل التقدّم الصوتي التلقائي أو استخدام الأزرار.',
      micNetworkFallbackMsg: 'تم تفعيل الميكروفون محلياً دون إنترنت بنجاح.',
      micNoHardwareMsg: 'لم يتم العثور على ميكروفون متصل أو أن تطبيقاً آخر يستخدمه.',
      micAutoPaceLbl: 'تقدّم تلقائي مع الصوت',
      micNextWordBtn: '+ كلمة',
      micNextAyahBtn: 'الآية التالية',
      micHelpTitle: 'تفعيل الميكروفون على الهاتف',
      micHelpReasonInsecure: 'تم فتح الملف عبر رابط محتوى (content://) أو عارض ملفات يمنع الوصول للميكروفون.',
      micHelpReasonUnsupported: 'عارض HTML الحالي لا يتيح واجهة الميكروفون.',
      micHelpReasonDenied: 'تم رفض إذن الميكروفون من المتصفح.',
      micHelpTip1: '١. افتح الملف عبر متصفح Chrome أو Samsung Internet وليس عارض الملفات الافتراضي.',
      micHelpTip2: '٢. تأكد من منح صلاحية الميكروفون للمتصفح في إعدادات الجهاز.',
      micHelpRetry: 'فحص وإعادة المحاولة',
      micHelpClose: 'إغلاق',
      ayahMatchesTitle: 'نتائج البحث في الآيات:',
      revealWordBtn: 'إظهار كلمة', hideAyahsBtn: 'إعادة الإخفاء',
      imitateTurnReciter: 'استمع لقراءة الآية أو استعد...',
      imitateTurnYou: 'دورك الآن — اقرأ الآية'
    },
    en: {
      title: EDITION === 'lite' ? 'Rattil Lite (114 Surahs)' : 'Rattil Full (114 Surahs)',
      sub: EDITION === 'lite'
        ? 'All 114 Surahs embedded in a custom lightweight mobile build · 100% offline'
        : 'Complete 114-Surah edition with full Ayah search, audio chimes, and live tracking offline',
      home: 'Home', mushaf: 'Mushaf', wird: 'Wird', history: 'History',
      search: LITE_CFG.searchMode === 'full_ayahs' ? 'Search Surah name or any Quran verse words...' : 'Search Surah or tap Voice...',
      voiceBtn: 'Voice', voiceListeningBtn: 'Listening...',
      read: 'Read & Check', listen: 'Listen', memorize: 'Memorize', imitate: 'Imitate',
      book: 'Book Flip', scroll: 'Scroll', prev: 'Prev', next: 'Next',
      prevSurah: 'Prev Surah', nextSurah: 'Next Surah',
      page: 'Page', of: 'of', juz: 'Juz', startMic: 'Recite', stopMic: 'Stop',
      startListen: 'Play Listen', stopListen: 'Stop Audio', startImitate: 'Start Practice', stopImitate: 'Stop Practice',
      wirdTitle: 'Daily Wird', completed: 'Completed Today', remaining: 'Remaining',
      addPage: '+1 Page Done', total: 'Total Pages', historyTitle: 'History',
      clearAll: 'Clear All', del: 'Delete', emptyHist: 'No sessions recorded yet',
      offlineAudio: 'Online reciter audio needs internet; all 114 Surahs, live mic, memorize & Wird work 100% offline.',
      jumpTo: 'Go to:', stay: 'Close', settings: 'Settings',
      langModeLbl: 'Language', langAuto: 'Auto (Device)', langAr: 'العربية', langEn: 'English',
      themeModeLbl: 'Theme', themeAuto: 'Auto (Device)', themeDark: 'Dark', themeLight: 'Light',
      jumpMode: 'Cross-Surah Jump', jmFloat: 'Chip', jmPop: 'Popup', jmAuto: 'Auto', jmOff: 'Off',
      styleLabel: 'Mushaf Style', madani: 'Madani', makki: 'Makki', classic: 'Classic', modern: 'Modern',
      reciterLabel: 'Reciter', ayahRepeatLabel: 'Ayah Repeat', surahRepeatLabel: 'Surah Repeat',
      fromAyahLabel: 'From Ayah', toAyahLabel: 'To Ayah', autoPh: 'Auto',
      voiceCloseLbl: 'Auto-Close on Sadaqallah', voiceOpenLbl: 'Auto-Open on Basmala',
      hideBar: 'Hide Bar', showBar: 'Show Bar',
      restoreUi: 'Show Bars & Buttons',
      autoHideLbl: 'Auto-hide top bar, page nav & bottom tabs during active session',
      voiceClosedMsg: 'Mic closed on Sadaqallah', voiceOpenedMsg: 'Mic opened on Basmala',
      aboutBtn: 'About', aboutTitle: 'About Program',
      aboutCreatorLbl: 'Creator: البراء حسن · Company: تيك',
      guideBtn: '? Guide', guideTitle: 'Quick Offline Guide',
      guideBody: '• Tap Recite to engage live tracking.\\n• Finishing the final Ayah and reading Surah N+1 automatically advances to the next Surah.\\n• Language and Dark/Light themes automatically match your browser & device.',
      micListeningLbl: 'Microphone listening...',
      micDirectModeLbl: 'Local Mic Active (Offline)',
      micDirectHint: 'Hardware microphone connected offline; use auto voice cadence or step buttons.',
      micNetworkFallbackMsg: 'Microphone connected locally offline.',
      micNoHardwareMsg: 'No microphone found or another app is using it.',
      micAutoPaceLbl: 'Auto-advance with voice',
      micNextWordBtn: '+ Word',
      micNextAyahBtn: 'Next Ayah',
      micHelpTitle: 'Enable Microphone on Mobile',
      micHelpReasonInsecure: 'Opened inside a restricted content:// URI or file viewer that blocks microphone permission.',
      micHelpReasonUnsupported: 'This built-in viewer does not expose Microphone APIs.',
      micHelpReasonDenied: 'Microphone permission was denied in browser settings.',
      micHelpTip1: '1. Open this file in Chrome or Samsung Internet instead of the file viewer.',
      micHelpTip2: '2. Allow Microphone access in browser/device permissions.',
      micHelpRetry: 'Check & Retry',
      micHelpClose: 'Close',
      ayahMatchesTitle: 'Matching Verses:',
      revealWordBtn: 'Reveal Word', hideAyahsBtn: 'Re-Hide',
      imitateTurnReciter: 'Listen or prepare...',
      imitateTurnYou: 'Your turn — recite Ayah'
    }
  };

  function tr(k){ return (T[state.lang] || T.ar)[k] || k; }
  function strip(t){
    return (t||'').replace(/\\uFEFF/g,'').replace(/[\\u0610-\\u061A\\u064B-\\u065F\\u0670\\u06D6-\\u06ED]/g,'')
      .replace(/[ٱأإآ]/g,'ا').replace(/ى/g,'ي').replace(/ؤ/g,'و').replace(/ئ/g,'ي').replace(/ة/g,'ه').trim();
  }
  function isSadaqallah(t){
    var n = strip(t).replace(/\\s+/g,' ');
    return /(?:صدق|صدقه)\\s+الله(?:\\s+العلي)?\\s+العظيم/.test(n);
  }
  function isBasmala(t){
    var n = strip(t).replace(/\\s+/g,' ');
    return /(?:بسم|باسم)\\s+الله\\s+الرحمن\\s+الرحيم/.test(n);
  }
  function notify(msg){ toastText = msg; render(); setTimeout(function(){ if(toastText===msg){ toastText=''; render(); } }, 4500); }

  function playGentleErrorChime() {
    if (LITE_CFG.correctionAlertMode !== 'visual_chime') return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      var ctx = new AC();
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(360, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(240, ctx.currentTime + 0.18);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(); osc.stop(ctx.currentTime + 0.23);
      setTimeout(function(){ try { ctx.close(); } catch(e){} }, 350);
    } catch(e){}
  }

  function applyOpenSurah(s, pageOffset, ayahIdxOverride) {
    activeAyahIdx = typeof ayahIdxOverride === 'number' ? ayahIdxOverride : 0;
    activeWordIdx = 0; errorWordIdx = -1; revealedSet = {};
    if (s && typeof ayahIdxOverride === 'number' && s.ayahs[ayahIdxOverride]) {
      var pages0 = []; s.ayahs.forEach(function(a){ if(pages0.indexOf(a.page)===-1) pages0.push(a.page); });
      state.pageIdx = Math.max(0, pages0.indexOf(s.ayahs[ayahIdxOverride].page));
    } else if (s && pageOffset && pageOffset > 1) {
      var pages = []; s.ayahs.forEach(function(a){ if(pages.indexOf(a.page)===-1) pages.push(a.page); });
      var targetPage = pages[Math.min(pageOffset - 1, pages.length - 1)];
      state.pageIdx = Math.max(0, pages.indexOf(targetPage));
      var firstA = s.ayahs.findIndex(function(a){ return a.page === targetPage; });
      if (firstA >= 0) activeAyahIdx = firstA;
    } else {
      state.pageIdx = 0;
    }
    saveState();
    render();
  }

  function openSurah(num, pageOffset, ayahIdxOverride) {
    state.surahNum = num;
    state.tab = 'mushaf';
    var cachedS = getSurahSync(num);
    if (cachedS) applyOpenSurah(cachedS, pageOffset, ayahIdxOverride);
  }

  function openMicDiagnostic(reasonKey) {
    var proto = '';
    try { proto = String(window.location && window.location.protocol || ''); } catch(e){}
    if (reasonKey) micHelpReason = tr(reasonKey);
    else if (proto === 'content:' || window.isSecureContext === false) micHelpReason = tr('micHelpReasonInsecure');
    else if (!(window.SpeechRecognition || window.webkitSpeechRecognition) && !(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) micHelpReason = tr('micHelpReasonUnsupported');
    else micHelpReason = tr('micHelpReasonDenied');
    showMicHelp = true;
    render();
  }

  function stopDirectMicMonitor() {
    if (directRafId) { try { cancelAnimationFrame(directRafId); } catch(e){} directRafId = 0; }
    if (directCtx) { try { directCtx.close(); } catch(e){} directCtx = null; }
    directAnalyser = null;
    if (directStream) { try { directStream.getTracks().forEach(function(tk){ tk.stop(); }); } catch(e){} directStream = null; }
  }

  function startDirectMicMonitor(fallbackMsg, preGrantedStream) {
    var launchWithStream = function(stream) {
      if (!isListening) { try { stream.getTracks().forEach(function(tk){ tk.stop(); }); } catch(e){} return; }
      directStream = stream;
      micEngineMode = 'direct';
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        try {
          directCtx = new AC();
          if (directCtx.state === 'suspended') directCtx.resume().catch(function(){});
          var src = directCtx.createMediaStreamSource(stream);
          directAnalyser = directCtx.createAnalyser();
          directAnalyser.fftSize = 256;
          src.connect(directAnalyser);
          var data = new Uint8Array(directAnalyser.frequencyBinCount);
          var tick = function(){
            if (!isListening || micEngineMode !== 'direct' || !directAnalyser) return;
            directAnalyser.getByteTimeDomainData(data);
            var sum = 0;
            for (var k = 0; k < data.length; k++) { var v = (data[k] - 128) / 128; sum += v * v; }
            var rms = Math.sqrt(sum / data.length);
            var pct = Math.max(6, Math.min(100, Math.round(rms * 420)));
            var bar = document.getElementById('mic-meter-fill');
            if (bar) bar.style.width = pct + '%';
            if (autoPaceVoice && rms > 0.045) {
              var nowMs = Date.now();
              if (nowMs - lastVoiceAdvanceMs > 540) {
                lastVoiceAdvanceMs = nowMs;
                stepManualWord(true);
              }
            }
            directRafId = requestAnimationFrame(tick);
          };
          directRafId = requestAnimationFrame(tick);
        } catch(e){}
      }
      if (fallbackMsg) notify(fallbackMsg);
      render();
    };

    if (preGrantedStream) { launchWithStream(preGrantedStream); return; }
    if (!(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function')) {
      isListening = false; micEngineMode = 'idle';
      openMicDiagnostic(window.isSecureContext === false ? 'micHelpReasonInsecure' : 'micHelpReasonUnsupported');
      return;
    }
    stopDirectMicMonitor();
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      .then(launchWithStream)
      .catch(function(err){
        isListening = false; micEngineMode = 'idle';
        var errName = err && err.name ? String(err.name) : '';
        if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') { notify(tr('micNoHardwareMsg')); render(); return; }
        openMicDiagnostic(window.isSecureContext === false ? 'micHelpReasonInsecure' : 'micHelpReasonDenied');
      });
  }

  function startHomeVoice() {
    if (isHomeListening && homeRecognition) {
      try { homeRecognition.stop(); } catch(e){} homeRecognition = null; isHomeListening = false; render(); return;
    }
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { openMicDiagnostic(window.isSecureContext === false ? 'micHelpReasonInsecure' : 'micHelpReasonUnsupported'); return; }
    var hLang = 'ar-SA';
    var launchHome = function(){
      try {
        var r = new SR(); homeRecognition = r; r.lang = hLang; r.interimResults = false; r.maxAlternatives = 3;
        isHomeListening = true; render();
        r.onresult = function(ev){
          isHomeListening = false; homeRecognition = null;
          var txt = strip((ev.results[0] && ev.results[0][0] && ev.results[0][0].transcript) || '');
          var numMatch = txt.match(/(\\d+)/);
          var pageOff = numMatch ? parseInt(numMatch[1], 10) : 1;
          var found = META.find(function(s){
            var shortN = strip(s.name).replace(/^سوره\\s+/, '');
            return txt.indexOf(shortN) !== -1;
          });
          if (found) openSurah(found.number, pageOff);
          else { notify(txt || tr('micNoHardwareMsg')); render(); }
        };
        r.onerror = function(ev){
          var code = ev && ev.error ? String(ev.error) : '';
          if (code === 'language-not-supported' && hLang === 'ar-SA') { hLang = 'ar'; setTimeout(launchHome, 100); return; }
          isHomeListening = false; homeRecognition = null;
          if (code === 'not-allowed' || code === 'service-not-allowed') openMicDiagnostic('micHelpReasonDenied');
          else { notify(tr('micNetworkFallbackMsg')); render(); }
        };
        r.onend = function(){ if (isHomeListening) { isHomeListening = false; homeRecognition = null; render(); } };
        r.start();
      } catch(e) {
        isHomeListening = false; homeRecognition = null; openMicDiagnostic('micHelpReasonDenied');
      }
    };
    launchHome();
  }

  var speechLang = 'ar-SA';
  var recSessionId = 0;
  var consumedMap = {};
  var processedFinals = {};
  var isMobileSpeech = /Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(navigator.userAgent);
  var receivedSpeechInSession = false;
  var rapidAbortCount = 0;
  var sessionStartMs = 0;
  var recUseContinuous = true;
  var surahAwaitingNext = false;

  function stopWakeListener() {
    if (wakeRecognition) {
      try { wakeRecognition.onresult = null; wakeRecognition.onerror = null; wakeRecognition.onend = null; wakeRecognition.stop(); } catch(e){}
      wakeRecognition = null;
    }
  }

  function syncWakeListener() {
    var should = state.autoOpenBasmala && state.tab === 'mushaf' && state.mode !== 'listen' && !isListening && !showSettings;
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!should || !SR) { stopWakeListener(); return; }
    if (wakeRecognition) return;
    try {
      wakeRecognition = new SR();
      wakeRecognition.lang = speechLang;
      wakeRecognition.continuous = !isMobileSpeech;
      wakeRecognition.interimResults = true;
      wakeRecognition.onresult = function(ev){
        for (var i = ev.resultIndex; i < ev.results.length; i++) {
          var txt = (ev.results[i] && ev.results[i][0] && ev.results[i][0].transcript) || '';
          if (txt && isBasmala(txt)) { stopWakeListener(); notify(tr('voiceOpenedMsg')); setTimeout(startRecitation, 140); return; }
        }
      };
      wakeRecognition.onerror = function(e){
        var c = e && e.error ? String(e.error) : '';
        if (c === 'not-allowed' || c === 'service-not-allowed') { state.autoOpenBasmala = false; saveState(); stopWakeListener(); render(); }
      };
      wakeRecognition.onend = function(){
        wakeRecognition = null;
        if (state.autoOpenBasmala && state.tab === 'mushaf' && state.mode !== 'listen' && !isListening && !showSettings) setTimeout(syncWakeListener, 450);
      };
      wakeRecognition.start();
    } catch(e){ wakeRecognition = null; }
  }

  function stopRecitation() {
    isListening = false;
    surahAwaitingNext = false;
    micEngineMode = 'idle';
    lastHeardSnippet = '';
    recSessionId++;
    stopDirectMicMonitor();
    if (imitateTimer) { clearTimeout(imitateTimer); imitateTimer = 0; }
    try {
      if (recognition) {
        recognition.onresult = null; recognition.onerror = null; recognition.onend = null; recognition.stop();
      }
    } catch(e){}
    recognition = null;
    if (sessionMistakes.length > 0 && LITE_CFG.historyMode !== 'off') {
      var s = getSurahSync(state.surahNum);
      state.history.unshift({
        id: String(Date.now()), date: new Date().toISOString(),
        surahName: s ? s.name : ('Surah ' + state.surahNum), mistakes: sessionMistakes.slice()
      });
      if (LITE_CFG.historyMode === 'compact_10' && state.history.length > 10) {
        state.history = state.history.slice(0, 10);
      }
      sessionMistakes = [];
      saveState();
    }
    syncWakeListener();
    render();
  }

  function launchOfflineRec(preGrantedStream) {
    if (!isListening) return;
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      startDirectMicMonitor(tr('micNetworkFallbackMsg'), preGrantedStream);
      return;
    }
    if (preGrantedStream) {
      // Keep audio permission unlocked cleanly, release stream when SpeechRecognition takes over unless fallback needed
      try { preGrantedStream.getTracks().forEach(function(tk){ tk.stop(); }); } catch(e){}
    }
    if (recognition) {
      try { recognition.onresult = null; recognition.onerror = null; recognition.onend = null; recognition.stop(); } catch(e){}
      recognition = null;
    }
    var sid = ++recSessionId;
    processedFinals = {};
    receivedSpeechInSession = false;
    sessionStartMs = Date.now();
    recognition = new SR();
    if (speechLang) recognition.lang = speechLang;
    recognition.continuous = recUseContinuous;
    recognition.interimResults = true;
    recognition.maxAlternatives = 3;
    micEngineMode = 'speech';

    recognition.onresult = function(ev){
      if (!isListening || sid !== recSessionId) return;
      for (var i = ev.resultIndex; i < ev.results.length; i++) {
        var r = ev.results[i];
        if (!r || !r[0]) continue;
        if (r.isFinal && processedFinals[i]) continue;
        var alts = [];
        for (var a = 0; a < r.length; a++) {
          var altTxt = (r[a] && r[a].transcript ? r[a].transcript : '').trim();
          if (altTxt && alts.indexOf(altTxt) === -1) alts.push(altTxt);
        }
        var txt = alts[0] || '';
        if (!txt) continue;

        if (isMobileSpeech && i > 0) {
          var prevRaw = (ev.results[i - 1] && ev.results[i - 1][0] && ev.results[i - 1][0].transcript ? ev.results[i - 1][0].transcript : '').trim();
          var prevNorm = strip(prevRaw).replace(/\\s+/g, ' ').trim();
          var curNorm = strip(txt).replace(/\\s+/g, ' ').trim();
          if (prevNorm && curNorm === prevNorm) { if (r.isFinal) processedFinals[i] = true; continue; }
          if (prevNorm.length >= 4 && curNorm.indexOf(prevNorm + ' ') === 0) {
            var prevCount = prevNorm.split(/\\s+/).length;
            var curWords = txt.split(/\\s+/);
            if (strip(curWords.slice(0, prevCount).join(' ')).replace(/\\s+/g, ' ').trim() === prevNorm) {
              txt = curWords.slice(prevCount).join(' ').trim();
              alts = alts.map(function(at){ return at.split(/\\s+/).slice(prevCount).join(' ').trim(); }).filter(Boolean);
              if (!txt) continue;
            }
          }
        }

        receivedSpeechInSession = true;
        rapidAbortCount = 0;
        lastHeardSnippet = txt;
        var heardEl = document.getElementById('mic-heard-txt');
        if (heardEl) heardEl.textContent = txt;
        if (r.isFinal) processedFinals[i] = true;
        processSpeech(txt, sid + ':' + i, Boolean(r.isFinal), alts);
      }
    };

    recognition.onerror = function(e){
      if (sid !== recSessionId) return;
      var code = e && e.error ? String(e.error) : '';
      if (code === 'language-not-supported') {
        if (speechLang === 'ar-SA') { speechLang = 'ar'; setTimeout(launchOfflineRec, 120); return; }
        if (speechLang === 'ar') { speechLang = ''; setTimeout(launchOfflineRec, 120); return; }
      }
      if (code === 'network' || code === 'service-not-allowed') {
        try { recognition.onend = null; recognition.stop(); } catch(err){}
        recognition = null;
        startDirectMicMonitor(tr('micNetworkFallbackMsg'));
        return;
      }
      if (code === 'audio-capture') { notify(tr('micNoHardwareMsg')); stopRecitation(); return; }
      if (code === 'not-allowed') {
        stopRecitation();
        openMicDiagnostic(window.isSecureContext === false ? 'micHelpReasonInsecure' : 'micHelpReasonDenied');
        return;
      }
      if (code === 'aborted' && recUseContinuous && isMobileSpeech) {
        recUseContinuous = false;
        setTimeout(launchOfflineRec, 160);
      }
    };

    recognition.onend = function(){
      if (sid === recSessionId && isListening && micEngineMode === 'speech') {
        if (isMobileSpeech) {
          var elapsed = Date.now() - sessionStartMs;
          if (!receivedSpeechInSession && elapsed < 450) {
            rapidAbortCount++;
            if (recUseContinuous && rapidAbortCount === 1) { recUseContinuous = false; setTimeout(launchOfflineRec, 180); return; }
            if (rapidAbortCount >= 2) { startDirectMicMonitor(tr('micNetworkFallbackMsg')); return; }
          } else { rapidAbortCount = 0; }
          setTimeout(launchOfflineRec, receivedSpeechInSession ? 240 : 400);
          return;
        }
        setTimeout(launchOfflineRec, 180);
      }
    };

    try { recognition.start(); }
    catch(e) { startDirectMicMonitor(tr('micNetworkFallbackMsg')); }
  }

  function startRecitation() {
    var s = getSurahSync(state.surahNum);
    if (!s) return;
    stopWakeListener();
    stopDirectMicMonitor();
    isListening = true;
    surahAwaitingNext = false;
    consumedMap = {};
    rapidAbortCount = 0;
    lastHeardSnippet = '';
    lastVoiceAdvanceMs = Date.now();
    render();

    // Always acquire permission via getUserMedia first so mobile & offline HTML reliably wake hardware mic!
    if (navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function') {
      navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
        .then(function(stream){
          if (!isListening) { try { stream.getTracks().forEach(function(tk){ tk.stop(); }); } catch(e){} return; }
          var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
          if (SR) launchOfflineRec(stream);
          else startDirectMicMonitor(tr('micNetworkFallbackMsg'), stream);
        })
        .catch(function(){
          var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
          if (SR) launchOfflineRec();
          else {
            isListening = false; micEngineMode = 'idle';
            openMicDiagnostic(window.isSecureContext === false ? 'micHelpReasonInsecure' : 'micHelpReasonDenied');
          }
        });
    } else {
      var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (SR) launchOfflineRec();
      else { isListening = false; micEngineMode = 'idle'; openMicDiagnostic('micHelpReasonUnsupported'); }
    }
  }

  function stepManualWord(quiet) {
    var s = getSurahSync(state.surahNum); if(!s) return;
    var ay = s.ayahs[activeAyahIdx]; if(!ay) return;
    var words = ay.text.split(/\\s+/).filter(function(w){ return !/^[\\u06D6-\\u06ED\\u06DE\\u06E9]+$/.test(w); });
    errorWordIdx = -1;
    surahAwaitingNext = false;
    if (activeWordIdx + 1 < words.length) {
      activeWordIdx++;
      render();
    } else {
      stepManualAyah();
    }
  }

  function stepManualAyah() {
    var s = getSurahSync(state.surahNum); if(!s) return;
    errorWordIdx = -1;
    surahAwaitingNext = false;
    if (activeAyahIdx + 1 < s.ayahs.length) {
      activeAyahIdx++; activeWordIdx = 0;
      var nextPage = s.ayahs[activeAyahIdx].page;
      var pages = []; s.ayahs.forEach(function(a){ if(pages.indexOf(a.page)===-1) pages.push(a.page); });
      var newPIdx = Math.max(0, pages.indexOf(nextPage));
      if (newPIdx !== state.pageIdx && LITE_CFG.includeWird && state.wirdEnabled) {
        state.wirdDoneToday++; state.wirdTotalPages++;
      }
      state.pageIdx = newPIdx;
      saveState(); render();
      setTimeout(function(){ var el = document.getElementById('active-ayah'); if(el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 60);
    } else if (s.number < 114) {
      surahAwaitingNext = true;
      render();
    } else {
      stopRecitation();
    }
  }

  function offlineTokenMatch(sp, ex) {
    if (!sp || !ex) return false;
    if (sp === ex) return true;
    if (sp.length >= 2 && ex.length >= 2) {
      if (ex.indexOf(sp) !== -1 && sp.length >= Math.floor(ex.length * 0.65)) return true;
      if (sp.indexOf(ex) !== -1 && ex.length >= Math.floor(sp.length * 0.65)) return true;
    }
    return false;
  }

  function findOfflineAyahInSurah(sur, qWords, curIdx) {
    if (!sur || !sur.ayahs || qWords.length < 2) return null;
    var best = null;
    var maxOff = Math.min(2, qWords.length - 2);
    for (var qStart = 0; qStart <= maxOff; qStart++) {
      var sub = qWords.slice(qStart, qStart + 4);
      for (var i = 0; i < sur.ayahs.length; i++) {
        if (i === curIdx) continue;
        var toks = sur.ayahs[i].text.split(/\\s+/).filter(function(w){ return !/^[\\u06D6-\\u06ED\\u06DE\\u06E9]+$/.test(w); });
        if (toks.length < 2) continue;
        for (var tIdx = 0; tIdx <= toks.length - 2; tIdx++) {
          var m = 0, lim = Math.min(sub.length, toks.length - tIdx);
          for (var q = 0; q < lim; q++) {
            if (offlineTokenMatch(sub[q], strip(toks[tIdx + q]))) m++;
            else break;
          }
          var charLen = sub.slice(0, m).join('').length;
          if (m >= 3 || (m === 2 && ((tIdx === 0 && charLen >= 6) || (toks.length <= 3 && charLen >= 5)))) {
            var sc = m * 100 + (tIdx === 0 ? 30 : 0) + (qStart === 0 ? 20 : 0);
            if (!best || sc > best.score) best = { idx: i, nextWord: Math.min(tIdx + m, toks.length), matched: m, qOff: qStart, total: toks.length, score: sc };
          }
        }
      }
    }
    return best;
  }

  function advanceOfflineToSurah(nextNum, startAyahIdx, startWordIdx) {
    surahAwaitingNext = false;
    openSurah(nextNum, 1, startAyahIdx || 0);
    activeWordIdx = startWordIdx || 0;
    errorWordIdx = -1;
    render();
    setTimeout(function(){ var el = document.getElementById('active-ayah'); if(el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 60);
  }

  function processSpeech(text, rKey, isFinal, alternatives) {
    if (state.autoCloseSadaqallah && isSadaqallah(text)) { stopRecitation(); notify(tr('voiceClosedMsg')); return; }
    var s = getSurahSync(state.surahNum); if(!s) return;
    var spokenAll = strip(text).split(/\\s+/).filter(Boolean);
    if (!spokenAll.length) return;
    var altStreams = (alternatives && alternatives.length ? alternatives : [text]).map(function(at){ return strip(at).split(/\\s+/).filter(Boolean); });
    var key = rKey || 'k';
    var prev = Math.min(consumedMap[key] || 0, spokenAll.length);
    var tail = spokenAll.slice(prev);
    if (!tail.length) return;

    var BASMALA_SET = { 'بسم':1, 'باسم':1, 'الله':1, 'الرحمن':1, 'الرحيم':1 };
    var advancedAny = false;
    for (var idx = 0; idx < tail.length; idx++) {
      var absPos = prev + idx;

      if (surahAwaitingNext && s.number < 114) {
        if (tail[idx] === 'امين') { consumedMap[key] = absPos + 1; continue; }
        var ns = getSurahSync(s.number + 1);
        var bCount = 0;
        while (idx + bCount < tail.length && BASMALA_SET[tail[idx + bCount]]) bCount++;
        if (s.number + 1 !== 9 && bCount >= 2) { consumedMap[key] = spokenAll.length; advanceOfflineToSurah(s.number + 1, 0, 0); return; }
        if (ns && ns.ayahs.length > 0) {
          var nsFirstToks = ns.ayahs[0].text.split(/\\s+/).filter(function(w){ return !/^[\\u06D6-\\u06ED\\u06DE\\u06E9]+$/.test(w); });
          var matchedNs = (nsFirstToks.length === 1 && offlineTokenMatch(tail[idx], strip(nsFirstToks[0]))) ||
            (tail.slice(idx).join(' ').indexOf('الف لام ميم') === 0 && strip(nsFirstToks[0] || '') === 'الم');
          if (matchedNs) { consumedMap[key] = spokenAll.length; advanceOfflineToSurah(s.number + 1, 0, nsFirstToks.length === 1 ? 1 : 0); return; }
          var nsHit = findOfflineAyahInSurah(ns, tail.slice(idx), -1);
          if (nsHit && nsHit.idx <= 2) { consumedMap[key] = spokenAll.length; advanceOfflineToSurah(s.number + 1, nsHit.idx, nsHit.nextWord); return; }
        }
        if (state.mode === 'read' && tail.length - idx >= 2) {
          var revHit = findOfflineAyahInSurah(s, tail.slice(idx, idx + 5), s.ayahs.length);
          if (revHit && !(s.number === 1 && revHit.idx === 0)) {
            errorWordIdx = -1; surahAwaitingNext = false;
            var revUsed = Math.max(1, revHit.qOff + revHit.matched);
            consumedMap[key] = Math.min(spokenAll.length, absPos + revUsed);
            activeAyahIdx = revHit.idx; activeWordIdx = revHit.nextWord < revHit.total ? revHit.nextWord : 0;
            var rPgs = []; s.ayahs.forEach(function(a){ if(rPgs.indexOf(a.page)===-1) rPgs.push(a.page); });
            state.pageIdx = Math.max(0, rPgs.indexOf(s.ayahs[activeAyahIdx].page));
            saveState(); advancedAny = true; idx += revUsed - 1; continue;
          }
        }
        if (!isFinal && idx === tail.length - 1) break;
        if (isFinal) consumedMap[key] = absPos + 1;
        continue;
      }

      var ay = s.ayahs[activeAyahIdx]; if(!ay) break;
      var words = ay.text.split(/\\s+/).filter(function(w){ return !/^[\\u06D6-\\u06ED\\u06DE\\u06E9]+$/.test(w); });
      var exp = strip(words[activeWordIdx] || '');
      var matched = false;
      for (var ai = 0; ai < altStreams.length; ai++) {
        var cw = altStreams[ai][absPos] || (ai === 0 ? tail[idx] : '');
        if (exp && cw && offlineTokenMatch(cw, exp)) { matched = true; break; }
      }
      if (matched) {
        errorWordIdx = -1; consumedMap[key] = absPos + 1; advancedAny = true;
        if (activeWordIdx + 1 < words.length) { activeWordIdx++; }
        else if (activeAyahIdx + 1 < s.ayahs.length) {
          activeAyahIdx++; activeWordIdx = 0;
          var pages = []; s.ayahs.forEach(function(a){ if(pages.indexOf(a.page)===-1) pages.push(a.page); });
          var np = Math.max(0, pages.indexOf(s.ayahs[activeAyahIdx].page));
          if (np !== state.pageIdx && LITE_CFG.includeWird && state.wirdEnabled) { state.wirdDoneToday++; state.wirdTotalPages++; }
          state.pageIdx = np; saveState();
        } else if (s.number < 114) {
          activeWordIdx = words.length; surahAwaitingNext = true; render(); continue;
        } else { stopRecitation(); return; }
        continue;
      }

      if (state.mode === 'read' && tail.length - idx >= 2) {
        var localHit = findOfflineAyahInSurah(s, tail.slice(idx, idx + 5), activeAyahIdx);
        if (localHit) {
          errorWordIdx = -1; surahAwaitingNext = false;
          var usedCount = Math.max(1, localHit.qOff + localHit.matched);
          consumedMap[key] = Math.min(spokenAll.length, absPos + usedCount);
          activeAyahIdx = localHit.idx;
          activeWordIdx = localHit.nextWord < localHit.total ? localHit.nextWord : 0;
          if (localHit.nextWord >= localHit.total) {
            if (localHit.idx + 1 < s.ayahs.length) { activeAyahIdx = localHit.idx + 1; activeWordIdx = 0; }
            else if (s.number < 114) { activeWordIdx = localHit.total; surahAwaitingNext = true; }
          }
          var pArr = []; s.ayahs.forEach(function(a){ if(pArr.indexOf(a.page)===-1) pArr.push(a.page); });
          state.pageIdx = Math.max(0, pArr.indexOf(s.ayahs[activeAyahIdx].page));
          saveState(); advancedAny = true; idx += usedCount - 1; continue;
        }
      }

      if (!isFinal) { if (idx === tail.length - 1) break; continue; }
      break;
    }

    if (advancedAny) {
      render();
      setTimeout(function(){ var el = document.getElementById('active-ayah'); if(el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 60);
      return;
    }

    if (!isFinal) return;
    var curAy = s.ayahs[activeAyahIdx]; if(!curAy) return;
    var spoken = spokenAll;
    if (spoken.length >= 3 && (state.jumpMode !== 'off' || surahAwaitingNext)) {
      var phrase = spoken.slice(-3).join(' ');
      var matches = [];
      Object.keys(QURAN_MAP).forEach(function(kNum){
        var sur = QURAN_MAP[kNum];
        if (!sur || !sur.ayahs) return;
        if (state.mode === 'memorize' && sur.number !== s.number) return;
        sur.ayahs.forEach(function(a, ix){
          if (strip(a.text).indexOf(phrase) !== -1) {
            if (sur.number === s.number && ix === activeAyahIdx) return;
            matches.push({ surah: sur.number, name: sur.name, ayahIdx: ix, ayahInSurah: a.numberInSurah, page: a.page });
          }
        });
      });
      if (surahAwaitingNext && s.number < 114) {
        var nextMatch = matches.find(function(m){ return m.surah === s.number + 1; });
        if (nextMatch) { advanceOfflineToSurah(nextMatch.surah, nextMatch.ayahIdx, 0); return; }
      }
      if (state.jumpMode !== 'off' && matches.length > 0) {
        if (state.jumpMode === 'auto' && matches.length === 1 && state.mode !== 'memorize') {
          openSurah(matches[0].surah, 1, matches[0].ayahIdx); return;
        } else { pendingJump = { items: matches.slice(0, 5) }; render(); return; }
      }
    }

    if (!surahAwaitingNext && state.tolerance !== 'tracking_only' && errorWordIdx !== activeWordIdx) {
      errorWordIdx = activeWordIdx;
      playGentleErrorChime();
      var ayWords = curAy.text.split(/\\s+/).filter(function(w){ return !/^[\\u06D6-\\u06ED\\u06DE\\u06E9]+$/.test(w); });
      sessionMistakes.push({ ayah: curAy.numberInSurah, word: ayWords[activeWordIdx] || '' });
      render();
    }
  }

  function getBounds(s) {
    var f = state.fromAyah ? Math.max(1, Math.min(state.fromAyah, s.ayahs.length)) : 1;
    var t = state.toAyah ? Math.max(f, Math.min(state.toAyah, s.ayahs.length)) : s.ayahs.length;
    return { startIdx: f - 1, endIdx: t - 1 };
  }

  function playAyahOnline(sNum, aInSurah) {
    if (!LITE_CFG.includeOnlineReciterStream || !RECITERS.length) { notify(tr('offlineAudio')); return; }
    if (!navigator.onLine) { notify(tr('offlineAudio')); return; }
    var rec = RECITERS.find(function(r){ return r.id === state.reciterId; }) || RECITERS[0];
    var s = String(sNum).padStart(3,'0'), a = String(aInSurah).padStart(3,'0');
    audioEl.src = rec.audioType === 'ayah' ? (rec.baseUrl + '/' + s + a + '.mp3') : (rec.baseUrl + '/' + s + '.mp3');
    isPlayingListen = true;
    audioEl.play().catch(function(){ isPlayingListen = false; notify(tr('offlineAudio')); render(); });
    render();
  }

  audioEl.onended = function() {
    var s = getSurahSync(state.surahNum);
    if (!s || state.mode !== 'listen' || !isPlayingListen) { isPlayingListen = false; render(); return; }
    var bounds = getBounds(s);
    var rec = RECITERS.find(function(r){ return r.id === state.reciterId; }) || RECITERS[0];
    var ayahRep = Math.max(1, Number(state.ayahRepeat || 1));
    var surahRep = Math.max(1, Number(state.surahRepeat || 1));

    if (rec && rec.audioType === 'ayah') {
      if (ayahLoopCount + 1 < ayahRep) { ayahLoopCount++; playAyahOnline(s.number, s.ayahs[activeAyahIdx].numberInSurah); return; }
      ayahLoopCount = 0;
      if (activeAyahIdx + 1 <= bounds.endIdx) { activeAyahIdx++; playAyahOnline(s.number, s.ayahs[activeAyahIdx].numberInSurah); return; }
      if (surahLoopCount + 1 < surahRep) { surahLoopCount++; activeAyahIdx = bounds.startIdx; playAyahOnline(s.number, s.ayahs[activeAyahIdx].numberInSurah); return; }
    } else if (surahLoopCount + 1 < surahRep) {
      surahLoopCount++; playAyahOnline(s.number, s.ayahs[bounds.startIdx].numberInSurah); return;
    }
    isPlayingListen = false; ayahLoopCount = 0; surahLoopCount = 0; render();
  };

  function toggleListenPlay() {
    if (isPlayingListen) { audioEl.pause(); isPlayingListen = false; render(); return; }
    var s = getSurahSync(state.surahNum); if (!s) return;
    var bounds = getBounds(s);
    ayahLoopCount = 0; surahLoopCount = 0; activeAyahIdx = bounds.startIdx;
    playAyahOnline(s.number, s.ayahs[bounds.startIdx].numberInSurah);
  }

  function render() {
    document.documentElement.className = state.theme;
    document.documentElement.dir = state.lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = state.lang;

    var hideSessionUi = isSessionUiHidden();
    var root = document.getElementById('app');
    var html = '';

    if (state.tab === 'mushaf' && (state.hideTopBar || hideSessionUi)) {
      html += '<button class="restore-pill" onclick="window.__restoreSessionUi()">' + (hideSessionUi ? tr('restoreUi') : tr('showBar')) + '</button>';
    } else {
      html += '<div class="topbar">' +
        '<strong style="font-size:16px;color:var(--secondary)">' + tr('title') + '</strong>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
          (state.tab === 'mushaf' ? '<button class="btn" onclick="window.__toggleTopBar()">' + tr('hideBar') + '</button>' : '') +
          (LITE_CFG.includeQuickGuide ? '<button class="btn btn-secondary" onclick="window.__toggleGuide()">' + tr('guideBtn') + '</button>' : '') +
          '<button class="btn" onclick="window.__toggleAbout()">' + tr('aboutBtn') + '</button>' +
          '<button class="btn" onclick="window.__toggleLang()">' + (state.lang==='ar'?'EN':'عربي') + (state.langMode==='auto'?' · Auto':'') + '</button>' +
          '<button class="btn" onclick="window.__toggleTheme()">' + (state.theme==='dark'?'🌙':'☀') + (state.themeMode==='auto'?' · Auto':'') + '</button>' +
        '</div></div>';
    }

    if (showAbout) {
      html += '<div class="modal-bg" onclick="window.__toggleAbout()"><div class="card" style="max-width:460px;width:100%" onclick="event.stopPropagation()">' +
        '<h3 style="margin:0 0 8px;color:var(--primary)">' + tr('aboutTitle') + ' · v1.0.0</h3>' +
        '<p style="font-size:13px;line-height:1.7;color:var(--muted)">' + tr('sub') + '</p>' +
        '<p style="font-size:13px;line-height:1.7;color:var(--text);margin:10px 0">' + tr('aboutCreatorLbl') + '</p>' +
        '<button class="btn btn-primary" style="width:100%" onclick="window.__toggleAbout()">' + tr('stay') + '</button></div></div>';
    }

    if (showQuickGuide && LITE_CFG.includeQuickGuide) {
      html += '<div class="modal-bg" onclick="window.__toggleGuide()"><div class="card" style="max-width:480px;width:100%" onclick="event.stopPropagation()">' +
        '<h3 style="margin:0 0 8px;color:var(--secondary)">' + tr('guideTitle') + '</h3>' +
        '<p style="font-size:13px;line-height:1.85;white-space:pre-line;color:var(--text)">' + tr('guideBody') + '</p>' +
        '<button class="btn btn-primary" style="width:100%;margin-top:10px" onclick="window.__toggleGuide()">' + tr('stay') + '</button></div></div>';
    }

    if (showMicHelp) {
      html += '<div class="modal-bg" onclick="window.__closeMicHelp()"><div class="card" style="max-width:460px;width:100%" onclick="event.stopPropagation()">' +
        '<h3 style="margin:0 0 8px;color:var(--error)">' + tr('micHelpTitle') + '</h3>' +
        '<p style="font-size:13px;line-height:1.7;color:var(--text);margin:0 0 10px">' + micHelpReason + '</p>' +
        '<div style="font-size:12px;line-height:1.75;color:var(--muted);margin-bottom:14px">' +
          '<div>' + tr('micHelpTip1') + '</div>' +
          '<div>' + tr('micHelpTip2') + '</div>' +
        '</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
          '<button class="btn btn-primary" style="flex:1" onclick="window.__retryMicHelp()">' + tr('micHelpRetry') + '</button>' +
          '<button class="btn" onclick="window.__closeMicHelp()">' + tr('micHelpClose') + '</button>' +
        '</div></div></div>';
    }

    if (toastText) html += '<div class="toast">' + toastText + '</div>';

    html += '<div class="container">';
    if (state.tab === 'home') {
      html += '<p style="color:var(--muted);margin-bottom:12px;font-size:13px">' + tr('sub') + '</p>';
      if (LITE_CFG.searchMode !== 'off') {
        html += '<div style="display:flex;gap:8px;margin-bottom:14px">' +
          '<input class="input" placeholder="' + tr('search') + '" value="' + searchQ.replace(/"/g,'&quot;') + '" oninput="window.__setSearch(this.value)" />' +
          '<button class="btn ' + (isHomeListening ? 'btn-danger' : 'btn-primary') + '" onclick="window.__voiceHome()">' + (isHomeListening ? tr('voiceListeningBtn') : tr('voiceBtn')) + '</button>' +
        '</div>';
      }

      var nq = strip(searchQ).toLowerCase();
      if (nq && nq.length >= 2 && LITE_CFG.searchMode === 'full_ayahs') {
        var ayahHits = [];
        for (var si = 1; si <= 114 && ayahHits.length < 18; si++) {
          var su = QURAN_MAP[si]; if (!su) continue;
          for (var ai = 0; ai < su.ayahs.length && ayahHits.length < 18; ai++) {
            if (strip(su.ayahs[ai].text).indexOf(nq) !== -1) {
              ayahHits.push({ surah: si, name: su.name, ayahIdx: ai, numInSurah: su.ayahs[ai].numberInSurah, text: su.ayahs[ai].text });
            }
          }
        }
        if (ayahHits.length) {
          html += '<div class="card" style="margin-bottom:14px"><strong style="color:var(--primary);font-size:13px">' + tr('ayahMatchesTitle') + '</strong><div style="display:flex;flex-direction:column;gap:8px;margin-top:8px">';
          ayahHits.forEach(function(h){
            html += '<button class="surah-btn" onclick="window.__openSurahAt(' + h.surah + ',' + h.ayahIdx + ')">' +
              '<div style="min-width:0"><div style="font-size:12px;color:var(--secondary);font-weight:700">' + h.name + ' · ' + h.numInSurah + '</div>' +
              '<div class="font-quran" style="font-size:16px" dir="rtl">' + h.text.slice(0, 95) + '</div></div></button>';
          });
          html += '</div></div>';
        }
      }

      html += '<div class="grid">';
      META.filter(function(s){
        return !nq || strip(s.name).indexOf(nq)!==-1 || s.englishName.toLowerCase().indexOf(nq)!==-1 || String(s.number)===nq;
      }).forEach(function(s){
        html += '<button class="surah-btn" onclick="window.__openSurah(' + s.number + ')">' +
          '<div style="display:flex;align-items:center;gap:12px"><div class="num-badge">' + s.number + '</div>' +
          '<div><div class="font-quran" style="font-size:20px" dir="rtl">' + s.name + '</div>' +
          '<div style="font-size:12px;color:var(--muted)">' + s.numberOfAyahs + '</div></div></div></button>';
      });
      html += '</div>';
    } else if (state.tab === 'mushaf') {
      var s = getSurahSync(state.surahNum) || getSurahSync(1);
      var pages = []; s.ayahs.forEach(function(a){ if(pages.indexOf(a.page)===-1) pages.push(a.page); });
      var curPage = pages[Math.min(state.pageIdx, pages.length - 1)];
      var shownPages = state.layout === 'book' ? [curPage] : pages;

      if (!hideSessionUi && !state.hideTopBar) {
        html += '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">' +
          '<select class="btn" onchange="window.__openSurah(Number(this.value))">';
        META.forEach(function(su){
          html += '<option value="' + su.number + '"' + (su.number===s.number?' selected':'') + '>' + su.number + '. ' + su.name + '</option>';
        });
        html += '</select>' +
          '<button class="btn' + (state.mode==='read'?' btn-primary':'') + '" onclick="window.__setMode(&#39;read&#39;)">' + tr('read') + '</button>' +
          (LITE_CFG.includeMemorize ? '<button class="btn' + (state.mode==='memorize'?' btn-primary':'') + '" onclick="window.__setMode(&#39;memorize&#39;)">' + tr('memorize') + '</button>' : '') +
          (LITE_CFG.includeOnlineReciterStream && RECITERS.length ? '<button class="btn' + (state.mode==='listen'?' btn-primary':'') + '" onclick="window.__setMode(&#39;listen&#39;)">' + tr('listen') + '</button>' : '') +
          '<button class="btn' + (showSettings?' btn-primary':'') + '" onclick="window.__toggleSettings()">' + tr('settings') + '</button></div>';
      }

      if (showSettings && !hideSessionUi) {
        html += '<div class="card" style="margin-bottom:14px;display:flex;flex-direction:column;gap:12px">' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><span>' + tr('langModeLbl') + ':</span>' +
          '<button class="btn' + (state.langMode==='auto'?' btn-primary':'') + '" onclick="window.__setLangPref(&#39;auto&#39;)">' + tr('langAuto') + '</button>' +
          '<button class="btn' + (state.langMode==='manual'&&state.lang==='ar'?' btn-primary':'') + '" onclick="window.__setLangPref(&#39;ar&#39;)">' + tr('langAr') + '</button>' +
          '<button class="btn' + (state.langMode==='manual'&&state.lang==='en'?' btn-primary':'') + '" onclick="window.__setLangPref(&#39;en&#39;)">' + tr('langEn') + '</button></div>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><span>' + tr('themeModeLbl') + ':</span>' +
          '<button class="btn' + (state.themeMode==='auto'?' btn-primary':'') + '" onclick="window.__setThemePref(&#39;auto&#39;)">' + tr('themeAuto') + '</button>' +
          '<button class="btn' + (state.themeMode==='manual'&&state.theme==='dark'?' btn-primary':'') + '" onclick="window.__setThemePref(&#39;dark&#39;)">' + tr('themeDark') + '</button>' +
          '<button class="btn' + (state.themeMode==='manual'&&state.theme==='light'?' btn-primary':'') + '" onclick="window.__setThemePref(&#39;light&#39;)">' + tr('themeLight') + '</button></div>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><span>' + tr('styleLabel') + ':</span>' +
          ['madani','makki','classic','modern'].map(function(st){
            return '<button class="btn' + (state.mushafStyle===st?' btn-primary':'') + '" onclick="window.__setStyle(&#39;' + st + '&#39;)">' + tr(st) + '</button>';
          }).join('') + '</div>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
          '<button class="btn' + (state.layout==='book'?' btn-primary':'') + '" onclick="window.__setLayout(&#39;book&#39;)">' + tr('book') + '</button>' +
          '<button class="btn' + (state.layout==='scroll'?' btn-primary':'') + '" onclick="window.__setLayout(&#39;scroll&#39;)">' + tr('scroll') + '</button></div>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><span>' + tr('jumpMode') + ':</span>' +
          [['floating','jmFloat'],['popup','jmPop'],['auto','jmAuto'],['off','jmOff']].map(function(p){
            return '<button class="btn' + (state.jumpMode===p[0]?' btn-primary':'') + '" onclick="window.__setJumpMode(&#39;' + p[0] + '&#39;)">' + tr(p[1]) + '</button>';
          }).join('') + '</div>' +
          (LITE_CFG.includeOnlineReciterStream && RECITERS.length ?
            '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><span>' + tr('reciterLabel') + ':</span>' +
            '<select class="btn" onchange="window.__setReciter(this.value)">' +
            RECITERS.map(function(rc){ return '<option value="' + rc.id + '"' + (rc.id===state.reciterId?' selected':'') + '>' + (state.lang==='ar'?rc.nameAr:rc.nameEn) + '</option>'; }).join('') +
            '</select></div>' : '') +
          '<div style="display:flex;gap:12px;flex-wrap:wrap">' +
          '<label style="display:flex;align-items:center;gap:6px;cursor:pointer"><input type="checkbox" ' + (state.autoHideSessionUi?'checked':'') + ' onchange="window.__toggleAutoHideSessionUi(this.checked)" /><span>' + tr('autoHideLbl') + '</span></label>' +
          '<label style="display:flex;align-items:center;gap:6px;cursor:pointer"><input type="checkbox" ' + (state.autoCloseSadaqallah?'checked':'') + ' onchange="window.__toggleVoiceClose(this.checked)" /><span>' + tr('voiceCloseLbl') + '</span></label>' +
          '<label style="display:flex;align-items:center;gap:6px;cursor:pointer"><input type="checkbox" ' + (state.autoOpenBasmala?'checked':'') + ' onchange="window.__toggleVoiceOpen(this.checked)" /><span>' + tr('voiceOpenLbl') + '</span></label>' +
          '</div></div>';
      }

      if (state.mode === 'memorize' && LITE_CFG.includeMemorize) {
        html += '<div style="display:flex;gap:8px;margin-bottom:10px">' +
          '<button class="btn btn-secondary" onclick="window.__revealOneWord()">' + tr('revealWordBtn') + '</button>' +
          '<button class="btn" onclick="window.__rehideMemorize()">' + tr('hideAyahsBtn') + '</button></div>';
      }

      shownPages.forEach(function(pNum){
        var pAyahs = s.ayahs.filter(function(a){ return a.page === pNum; });
        var firstJuz = pAyahs[0] && pAyahs[0].juz ? pAyahs[0].juz : '';
        html += '<div class="mushaf-' + state.mushafStyle + '" style="margin-bottom:16px" dir="rtl" lang="ar">';
        if (pAyahs.some(function(a){ return a.numberInSurah === 1; })) {
          html += '<h2 class="font-quran" style="text-align:center;margin:0 0 12px">' + s.name + '</h2>';
          if (s.number !== 1 && s.number !== 9) html += '<div class="font-quran" style="text-align:center;font-size:24px;margin-bottom:14px">بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ</div>';
        }
        html += '<div style="font-size:28px;line-height:2.4">';
        pAyahs.forEach(function(a){
          var idx = s.ayahs.findIndex(function(x){ return x.number === a.number; });
          var isAct = idx === activeAyahIdx && (isListening || state.mode === 'memorize');
          var words = a.text.split(/\\s+/).filter(Boolean);
          html += '<span ' + (idx===activeAyahIdx?'id="active-ayah" ':'') + 'class="font-quran" onclick="window.__clickAyah(' + idx + ')">';
          var wC = 0;
          words.forEach(function(w){
            var isOrn = /^[\\u06D6-\\u06ED\\u06DE\\u06E9]+$/.test(w);
            if (isOrn) { html += w + ' '; return; }
            var cls = 'ayah-word';
            var obs = state.mode === 'memorize' && !revealedSet[idx] && (idx > activeAyahIdx || (idx === activeAyahIdx && wC >= activeWordIdx));
            if (isAct && wC === errorWordIdx) cls += ' word-error';
            else if (isAct && wC === activeWordIdx && state.mode !== 'memorize') cls += ' word-current';
            else if (isAct && wC < activeWordIdx) cls += ' word-passed';
            else if (obs) cls += ' word-hidden';
            html += '<span class="' + cls + '">' + w + '</span> ';
            wC++;
          });
          html += '<button class="ayah-num" onclick="event.stopPropagation();window.__playAyah(' + s.number + ',' + a.numberInSurah + ')">' + a.numberInSurah + '</button></span>';
        });
        html += '</div>';
        if (!hideSessionUi) {
          html += '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:16px;padding-top:12px;border-top:1px solid rgba(128,128,128,0.25);font-size:12px">' +
            '<span>' + tr('page') + ' ' + pNum + (firstJuz ? ' · ' + tr('juz') + ' ' + firstJuz : '') + '</span>';
          if (state.layout === 'book') {
            var isAtFirstPage = state.pageIdx <= 0;
            var isAtLastPage = state.pageIdx + 1 >= pages.length;
            var canGoPrev = !isAtFirstPage || s.number > 1;
            var canGoNext = !isAtLastPage || s.number < 114;
            html += '<div style="display:flex;gap:8px;align-items:center">' +
              '<button class="btn" onclick="window.__prevPage()"' + (canGoPrev ? '' : ' disabled style="opacity:0.4;cursor:not-allowed"') + '>' + (isAtFirstPage && s.number > 1 ? tr('prevSurah') : tr('prev')) + '</button>' +
              '<span>' + (state.pageIdx+1) + ' ' + tr('of') + ' ' + pages.length + '</span>' +
              '<button class="btn" onclick="window.__nextPage()"' + (canGoNext ? '' : ' disabled style="opacity:0.4;cursor:not-allowed"') + '>' + (isAtLastPage && s.number < 114 ? tr('nextSurah') : tr('next')) + '</button></div>';
          }
          html += '</div>';
        }
        html += '</div>';
      });

      if (state.mode !== 'listen') {
        if (isListening) {
          html += '<div class="mic-live-bar' + (hideSessionUi ? ' session-clean' : '') + '">';
          if (micEngineMode === 'direct') {
            html += '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:12px;flex-wrap:wrap">' +
              '<strong style="color:var(--primary)">' + tr('micDirectModeLbl') + '</strong>' +
              '<div style="display:flex;gap:4px">' +
                '<button class="btn' + (autoPaceVoice?' btn-primary':'') + '" style="min-height:28px;padding:3px 9px;font-size:10px" onclick="window.__toggleAutoPace()">' + tr('micAutoPaceLbl') + '</button>' +
                '<button class="btn" style="min-height:28px;padding:3px 9px;font-size:11px" onclick="window.__stepWord()">' + tr('micNextWordBtn') + '</button>' +
                '<button class="btn btn-primary" style="min-height:28px;padding:3px 9px;font-size:11px" onclick="window.__stepAyah()">' + tr('micNextAyahBtn') + '</button>' +
              '</div></div>' +
              '<div class="mic-meter-track"><div id="mic-meter-fill" class="mic-meter-fill"></div></div>' +
              '<div style="font-size:11px;color:var(--muted)">' + tr('micDirectHint') + '</div>';
          } else {
            html += '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px">' +
              '<strong style="color:var(--primary)">' + tr('micListeningLbl') + '</strong>' +
              '<div style="display:flex;gap:4px"><button class="btn" style="min-height:28px;padding:2px 8px;font-size:10px" onclick="window.__stepWord()">' + tr('micNextWordBtn') + '</button></div></div>' +
              '<div id="mic-heard-txt" style="font-size:12px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + (lastHeardSnippet || '...') + '</div>';
          }
          html += '</div>';
        }
        html += '<button class="mic-fab' + (isListening?' listening':'') + (hideSessionUi?' session-clean':'') + '" onclick="window.__toggleMic()">' + (isListening?tr('stopMic'):tr('startMic')) + '</button>';
      } else {
        html += '<button class="mic-fab' + (isPlayingListen?' listening':'') + (hideSessionUi?' session-clean':'') + '" onclick="window.__toggleListen()">' + (isPlayingListen?tr('stopListen'):tr('startListen')) + '</button>';
      }
      if (pendingJump && state.jumpMode === 'floating') {
        var first = pendingJump.items[0];
        html += '<div class="floating-chip"><button class="btn btn-primary" onclick="window.__confirmJump(0)">' + tr('jumpTo') + ' ' + first.name + ' (' + first.page + ')</button>' +
          '<button class="btn" onclick="window.__dismissJump()">×</button></div>';
      }
      if (pendingJump && state.jumpMode === 'popup') {
        html += '<div class="modal-bg"><div class="card" style="max-width:420px;width:100%"><h3>' + tr('jumpTo') + '</h3>';
        pendingJump.items.forEach(function(it, i){
          html += '<button class="surah-btn" style="width:100%;margin-bottom:8px" onclick="window.__confirmJump(' + i + ')">' + it.name + ' · ' + tr('page') + ' ' + it.page + '</button>';
        });
        html += '<button class="btn" style="width:100%" onclick="window.__dismissJump()">' + tr('stay') + '</button></div></div>';
      }
    } else if (state.tab === 'wird' && LITE_CFG.includeWird) {
      var rem = Math.max(0, state.wirdTarget - state.wirdDoneToday);
      html += '<div class="card"><h2>' + tr('wirdTitle') + '</h2>' +
        '<p>' + tr('completed') + ': <strong>' + state.wirdDoneToday + '</strong> / ' + state.wirdTarget + ' (' + tr('remaining') + ': ' + rem + ')</p>' +
        '<p>' + tr('total') + ': <strong>' + state.wirdTotalPages + '</strong></p>' +
        '<div style="display:flex;gap:8px;margin-top:12px"><button class="btn btn-primary" onclick="window.__addWirdPage()">' + tr('addPage') + '</button>' +
        '<button class="btn" onclick="window.__openSurah(state.surahNum)">' + tr('mushaf') + '</button></div></div>';
    } else if (state.tab === 'history' && LITE_CFG.historyMode !== 'off') {
      html += '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px"><h2>' + tr('historyTitle') + '</h2>' +
        (state.history.length ? '<button class="btn btn-danger" onclick="window.__clearHist()">' + tr('clearAll') + '</button>' : '') + '</div>';
      if (!state.history.length) html += '<div class="card"><p>' + tr('emptyHist') + '</p></div>';
      state.history.forEach(function(h){
        html += '<div class="card" style="margin-bottom:12px"><div style="display:flex;justify-content:space-between"><strong>' + h.surahName + '</strong>' +
          '<button class="btn btn-danger" onclick="window.__delHist(&#39;' + String(h.id).replace(/[^a-zA-Z0-9_-]/g,'') + '&#39;)">' + tr('del') + '</button></div>' +
          '<div>' + (h.mistakes||[]).map(function(m){ return '<span style="margin-inline-end:10px">' + m.word + ' (' + m.ayah + ')</span>'; }).join('') + '</div></div>';
      });
    }
    html += '</div>';

    if (!hideSessionUi) {
      var navTabs = ['home','mushaf'];
      if (LITE_CFG.includeWird) navTabs.push('wird');
      if (LITE_CFG.historyMode !== 'off') navTabs.push('history');
      html += '<nav class="bottom-nav" style="grid-template-columns:repeat(' + navTabs.length + ',1fr)">' +
        navTabs.map(function(tb){
          return '<button class="nav-btn' + (state.tab===tb?' active':'') + '" onclick="window.__setTab(&#39;' + tb + '&#39;)">' + tr(tb) + '</button>';
        }).join('') + '</nav>';
    }

    root.innerHTML = html;
    syncWakeListener();
  }

  window.__toggleAbout = function(){ showAbout = !showAbout; render(); };
  window.__toggleGuide = function(){ showQuickGuide = !showQuickGuide; render(); };
  window.__toggleLang = function(){
    state.langMode = 'manual';
    state.lang = state.lang==='ar'?'en':'ar';
    saveState(); render();
  };
  window.__toggleTheme = function(){
    state.themeMode = 'manual';
    state.theme = state.theme==='dark'?'light':'dark';
    saveState(); render();
  };
  window.__setLangPref = function(v){
    if(v==='auto'){ state.langMode='auto'; state.lang=detectLang(); }
    else { state.langMode='manual'; state.lang=v; }
    saveState(); render();
  };
  window.__setThemePref = function(v){
    if(v==='auto'){ state.themeMode='auto'; state.theme=detectTheme(); }
    else { state.themeMode='manual'; state.theme=v; }
    saveState(); render();
  };
  window.__toggleTopBar = function(){ state.hideTopBar = !state.hideTopBar; saveState(); render(); };
  window.__restoreSessionUi = function(){
    if (isSessionUiHidden()) { userForceShowUi = true; state.hideTopBar = false; saveState(); render(); }
    else { state.hideTopBar = false; saveState(); render(); }
  };
  window.__toggleAutoHideSessionUi = function(c){ state.autoHideSessionUi = c; if(!c) userForceShowUi = false; saveState(); render(); };
  window.__setTab = function(t){ state.tab = t; saveState(); render(); };
  window.__setSearch = function(v){ searchQ = v; render(); };
  window.__openSurah = function(n){ openSurah(n, 1); };
  window.__openSurahAt = function(n, aIdx){ openSurah(n, 1, aIdx); };
  window.__voiceHome = startHomeVoice;
  window.__setMode = function(m){ state.mode = m; if(m==='listen') stopRecitation(); else { audioEl.pause(); isPlayingListen = false; } saveState(); render(); };
  window.__toggleSettings = function(){ showSettings = !showSettings; render(); };
  window.__setStyle = function(st){ state.mushafStyle = st; saveState(); render(); };
  window.__setLayout = function(l){ state.layout = l; saveState(); render(); };
  window.__setJumpMode = function(j){ state.jumpMode = j; saveState(); render(); };
  window.__setReciter = function(id){ state.reciterId = id; saveState(); render(); };
  window.__toggleVoiceClose = function(c){ state.autoCloseSadaqallah = c; saveState(); };
  window.__toggleVoiceOpen = function(c){ state.autoOpenBasmala = c; saveState(); render(); };
  window.__toggleAutoPace = function(){ autoPaceVoice = !autoPaceVoice; render(); };
  window.__revealOneWord = function(){ stepManualWord(true); };
  window.__rehideMemorize = function(){ activeWordIdx = 0; revealedSet = {}; errorWordIdx = -1; render(); };
  window.__prevPage = function(){
    if(state.pageIdx > 0){ state.pageIdx--; saveState(); render(); return; }
    if(state.surahNum > 1){ openSurah(state.surahNum - 1, 999); }
  };
  window.__nextPage = function(){
    var s = getSurahSync(state.surahNum); if(!s) return;
    var pages = []; s.ayahs.forEach(function(a){ if(pages.indexOf(a.page)===-1) pages.push(a.page); });
    if(state.pageIdx + 1 < pages.length){
      state.pageIdx++;
      if(LITE_CFG.includeWird && state.wirdEnabled){ state.wirdDoneToday++; state.wirdTotalPages++; }
      saveState(); render(); return;
    }
    if(state.surahNum < 114){ openSurah(state.surahNum + 1, 1); }
  };
  window.__clickAyah = function(idx){
    if(state.mode==='memorize') revealedSet[idx] = true;
    activeAyahIdx = idx; activeWordIdx = 0; errorWordIdx = -1; render();
  };
  window.__playAyah = function(sNum, aInSurah){ userForceShowUi = false; ayahLoopCount = 0; surahLoopCount = 0; playAyahOnline(sNum, aInSurah); };
  window.__toggleListen = function(){ if(!isPlayingListen) userForceShowUi = false; toggleListenPlay(); };
  window.__toggleMic = function(){ if(isListening) { userForceShowUi = false; stopRecitation(); } else { userForceShowUi = false; startRecitation(); } };
  window.__stepWord = function(){ stepManualWord(false); };
  window.__stepAyah = stepManualAyah;
  window.__closeMicHelp = function(){ showMicHelp = false; render(); };
  window.__retryMicHelp = function(){ showMicHelp = false; if(state.tab==='mushaf') startRecitation(); else startHomeVoice(); };
  window.__confirmJump = function(i){
    var item = pendingJump && pendingJump.items[i]; if(!item) return;
    openSurah(item.surah, 1, item.ayahIdx);
    pendingJump = null; saveState(); render();
  };
  window.__dismissJump = function(){ pendingJump = null; render(); };
  window.__addWirdPage = function(){ state.wirdDoneToday++; state.wirdTotalPages++; saveState(); render(); };
  window.__clearHist = function(){ state.history = []; saveState(); render(); };
  window.__delHist = function(id){ state.history = state.history.filter(function(h){ return h.id !== id; }); saveState(); render(); };

  var touchStartX = null, touchStartY = null;
  document.addEventListener('touchstart', function(e){
    if(state.tab !== 'mushaf' || state.layout !== 'book' || showSettings || showAbout || showQuickGuide || showMicHelp || pendingJump) return;
    if(!e.touches || !e.touches[0]) return;
    touchStartX = e.touches[0].clientX; touchStartY = e.touches[0].clientY;
  }, { passive: true });
  document.addEventListener('touchend', function(e){
    if(touchStartX === null || touchStartY === null) return;
    var sx = touchStartX, sy = touchStartY; touchStartX = null; touchStartY = null;
    if(state.tab !== 'mushaf' || state.layout !== 'book' || showSettings || showAbout || showQuickGuide || showMicHelp || pendingJump) return;
    if(!e.changedTouches || !e.changedTouches[0]) return;
    var dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if(Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.2){
      if(state.lang === 'ar'){ if(dx > 0) window.__nextPage(); else window.__prevPage(); }
      else { if(dx < 0) window.__nextPage(); else window.__prevPage(); }
    }
  }, { passive: true });
  window.addEventListener('keydown', function(e){
    if(state.tab !== 'mushaf' || state.layout !== 'book' || showSettings || showAbout || showQuickGuide || showMicHelp || pendingJump) return;
    if(e.altKey || e.ctrlKey || e.metaKey) return;
    var tgt = e.target, tag = tgt && tgt.tagName ? String(tgt.tagName).toUpperCase() : '';
    if(tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (tgt && tgt.isContentEditable)) return;
    if(e.key === 'ArrowLeft'){ e.preventDefault(); if(state.lang === 'ar') window.__nextPage(); else window.__prevPage(); }
    else if(e.key === 'ArrowRight'){ e.preventDefault(); if(state.lang === 'ar') window.__prevPage(); else window.__nextPage(); }
    else if(e.key === 'PageDown'){ e.preventDefault(); window.__nextPage(); }
    else if(e.key === 'PageUp'){ e.preventDefault(); window.__prevPage(); }
  });

  render();
})();
</script>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = isLite ? 'Rattil-Offline-Lite.html' : 'Rattil-Offline-Full.html';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
