export type CoachShape = 'circle' | 'rounded';

export interface CoachGuideEntry {
  id: string;
  shape: CoachShape;
  group:
    | 'nav'
    | 'home'
    | 'home-settings'
    | 'mushaf'
    | 'mushaf-settings'
    | 'mushaf-modals'
    | 'wird'
    | 'history'
    | 'tube'
    | 'radio'
    | 'guide';
  ar: {
    badge: string;
    title: string;
    desc: string;
  };
  en: {
    badge: string;
    title: string;
    desc: string;
  };
}

export const COACH_GUIDES: Record<string, CoachGuideEntry> = {
  // === NAVIGATION & GLOBAL ===
  'global-lang': {
    id: 'global-lang',
    shape: 'rounded',
    group: 'nav',
    ar: {
      badge: 'الشريط العام',
      title: 'تبديل لغة التطبيق',
      desc: 'اضغط هنا للتبديل الفوري بين الواجهة العربية والإنجليزية دون التأثير على النص القرآني.',
    },
    en: {
      badge: 'Global Bar',
      title: 'Switch App Language',
      desc: 'Tap here to toggle the app interface between Arabic and English instantly.',
    },
  },
  'global-theme': {
    id: 'global-theme',
    shape: 'circle',
    group: 'nav',
    ar: {
      badge: 'الشريط العام',
      title: 'الوضع الفاتح / الداكن',
      desc: 'اضغط هنا لتغيير إضاءة التطبيق بين الوضع الليلي المريح للعين والوضع النهاري الفاتح.',
    },
    en: {
      badge: 'Global Bar',
      title: 'Dark / Light Mode',
      desc: 'Tap here to switch between eye-friendly dark mode and crisp daylight theme.',
    },
  },
  'nav-home': {
    id: 'nav-home',
    shape: 'rounded',
    group: 'nav',
    ar: {
      badge: 'التنقل السفلي',
      title: 'الصفحة الرئيسية',
      desc: 'اضغط هنا للرجوع لقائمة السور الـ 114، البحث الصوتي والكتابي، التنقل السريع للأجزاء، ونسخ العمل بدون إنترنت.',
    },
    en: {
      badge: 'Bottom Navigation',
      title: 'Home Screen',
      desc: 'Tap to browse all 114 Surahs, use voice search, jump by Juz, or download offline editions.',
    },
  },
  'nav-mushaf': {
    id: 'nav-mushaf',
    shape: 'rounded',
    group: 'nav',
    ar: {
      badge: 'التنقل السفلي',
      title: 'شاشة المصحف',
      desc: 'اضغط هنا لفتح المصحف للتلاوة بالميكروفون، الاستماع للقراء، التسميع والتحفيظ، أو محاكاة القارئ.',
    },
    en: {
      badge: 'Bottom Navigation',
      title: 'Mushaf Reader',
      desc: 'Tap to open the Mushaf for mic-tracked recitation, listening, memorization, or reciter imitation.',
    },
  },
  'nav-wird': {
    id: 'nav-wird',
    shape: 'rounded',
    group: 'nav',
    ar: {
      badge: 'التنقل السفلي',
      title: 'الورد اليومي والمنجزات',
      desc: 'اضغط هنا لتحديد وردك اليومي من الصفحات أو الآيات، تقسيم الورد بين أكثر من شخص، وتفعيل التنبيهات.',
    },
    en: {
      badge: 'Bottom Navigation',
      title: 'Daily Wird & Milestones',
      desc: 'Tap to plan your daily pages/Ayahs, split goals with family profiles, and configure reminders.',
    },
  },
  'nav-history': {
    id: 'nav-history',
    shape: 'rounded',
    group: 'nav',
    ar: {
      badge: 'التنقل السفلي',
      title: 'السجل والتسجيلات',
      desc: 'اضغط هنا لمراجعة أخطاء التلاوة السابقة والاستماع لتلاواتك المسجّلة ومشاركتها أو إضافتها لقائمة القراء.',
    },
    en: {
      badge: 'Bottom Navigation',
      title: 'History & Recordings',
      desc: 'Tap to review past recitation mistakes and listen, crop, share, or publish your recorded takes.',
    },
  },

  // === HOME SCREEN ===
  'home-about': {
    id: 'home-about',
    shape: 'rounded',
    group: 'home',
    ar: {
      badge: 'الرئيسية',
      title: 'معلومات ودليل البرنامج',
      desc: 'اضغط هنا لعرض اسم البرنامج، رقم الإصدار، شرح كامل لطريقة الاستعمال، وبيانات المنشئ.',
    },
    en: {
      badge: 'Home',
      title: 'Program Info & Guide',
      desc: 'Tap to view app version, full how-to-use guide, and creator details.',
    },
  },
  'home-settings-toggle': {
    id: 'home-settings-toggle',
    shape: 'rounded',
    group: 'home',
    ar: {
      badge: 'الرئيسية',
      title: 'لوحة الإعدادات والتخصيص',
      desc: 'اضغط هنا لفتح أو إغلاق خيارات تخصيص المظهر، ألوان التطبيق، شكل المصحف، ونظام التنقل بين السور.',
    },
    en: {
      badge: 'Home',
      title: 'Settings & Customization',
      desc: 'Tap to expand or collapse theme, palette, Mushaf style, and cross-Surah jump preferences.',
    },
  },
  'home-search-input': {
    id: 'home-search-input',
    shape: 'rounded',
    group: 'home',
    ar: {
      badge: 'الرئيسية',
      title: 'البحث عن السور',
      desc: 'اكتب اسم السورة أو رقمها هنا (مثل: يس أو 36) للوصول إليها فوراً في القائمة أدناه.',
    },
    en: {
      badge: 'Home',
      title: 'Search Surahs',
      desc: 'Type a Surah name or number (e.g. Yasin or 36) to filter the list immediately.',
    },
  },
  'home-voice-mic': {
    id: 'home-voice-mic',
    shape: 'circle',
    group: 'home',
    ar: {
      badge: 'الرئيسية',
      title: 'البحث والفتح بالصوت',
      desc: 'اضغط هنا ثم قل مثلاً: "سورة يونس صفحة 5" أو "سورة الكهف" ليفتح لك المصحف عند الصفحة المطلوبة تلقائياً.',
    },
    en: {
      badge: 'Home',
      title: 'Voice Surah Opener',
      desc: 'Tap and speak a command like "Surah Yunus page 5" to open that Surah and page hands-free.',
    },
  },
  'home-offline-full': {
    id: 'home-offline-full',
    shape: 'rounded',
    group: 'home',
    ar: {
      badge: 'نسخ الأوفلاين',
      title: 'تنزيل النسخة الكاملة بدون نت',
      desc: 'اضغط هنا لتحميل ملف واحد يحوي جميع سور القرآن الـ 114 للعمل التام بدون إنترنت على أندرويد وويندوز.',
    },
    en: {
      badge: 'Offline App',
      title: 'Download Full Offline Bundle',
      desc: 'Tap to export a single standalone file containing all 114 Surahs for full offline use.',
    },
  },
  'home-offline-lite': {
    id: 'home-offline-lite',
    shape: 'rounded',
    group: 'home',
    ar: {
      badge: 'نسخ الأوفلاين',
      title: 'تخصيص وتنزيل النسخة الخفيفة للجوال',
      desc: 'تضم المصحف كاملاً (114 سورة) والميكروفون بدون نت بأداء مخفف للجوال، مع نافذة لاختيار المزايا أو الضبط التلقائي قبل التنزيل.',
    },
    en: {
      badge: 'Offline App',
      title: 'Customize & Download Lite Mobile Edition',
      desc: 'Bundles all 114 Surahs and working Mic offline in a fast mobile build, with a quick customizer or one-tap Auto Recommended preset.',
    },
  },
  'home-juz-nav': {
    id: 'home-juz-nav',
    shape: 'rounded',
    group: 'home',
    ar: {
      badge: 'الرئيسية',
      title: 'الانتقال السريع للأجزاء (30 جزءاً)',
      desc: 'اسحب الشريط يميناً أو يساراً واضغط على أي جزء للانتقال فوراً إلى بداية ذلك الجزء داخل المصحف.',
    },
    en: {
      badge: 'Home',
      title: 'Quick 30-Juz Navigator',
      desc: 'Scroll horizontally and tap any Juz pill to jump directly to the start of that Juz in the Mushaf.',
    },
  },
  'home-surah-list': {
    id: 'home-surah-list',
    shape: 'rounded',
    group: 'home',
    ar: {
      badge: 'الرئيسية',
      title: 'قائمة سور القرآن الكريم',
      desc: 'اضغط على بطاقة أي سورة لفتحها في المصحف وبدء التلاوة أو الاستماع أو الحفظ.',
    },
    en: {
      badge: 'Home',
      title: 'Surahs Directory',
      desc: 'Tap any Surah card to open it in the Mushaf reader immediately.',
    },
  },

  // === HOME QUICK SETTINGS ===
  'hs-theme': {
    id: 'hs-theme',
    shape: 'rounded',
    group: 'home-settings',
    ar: { badge: 'إعدادات الواجهة', title: 'المظهر', desc: 'يتزامن تلقائياً مع وضع جهازك ومتصفحك (داكن/فاتح)، أو اختر المظهر يدوياً.' },
    en: { badge: 'Appearance', title: 'Theme Mode', desc: 'Auto-syncs with your device/browser color scheme, or pick Dark/Light manually.' },
  },
  'hs-language': {
    id: 'hs-language',
    shape: 'rounded',
    group: 'home-settings',
    ar: { badge: 'إعدادات الواجهة', title: 'اللغة', desc: 'تتزامن تلقائياً مع لغة جهازك ومتصفحك، أو بدّل يدوياً بين العربية والإنجليزية.' },
    en: { badge: 'Appearance', title: 'Interface Language', desc: 'Auto-syncs with your device/browser language, or switch manually between Arabic and English.' },
  },
  'hs-palette': {
    id: 'hs-palette',
    shape: 'rounded',
    group: 'home-settings',
    ar: { badge: 'إعدادات الواجهة', title: 'لوحة الألوان', desc: 'اختر اللون الأساسي المفضل للأزرار والتمييز (الزمردي، الأزرق، أو البنفسجي).' },
    en: { badge: 'Appearance', title: 'Color Palette', desc: 'Pick your preferred accent theme: Emerald, Blue, or Purple.' },
  },
  'hs-appstyle': {
    id: 'hs-appstyle',
    shape: 'rounded',
    group: 'home-settings',
    ar: { badge: 'إعدادات الواجهة', title: 'نمط التصميم', desc: 'اختر نمط البطاقات والأشرطة: الزجاج السائل، الزجاجي، الافتراضي، أو البسيط.' },
    en: { badge: 'Appearance', title: 'UI Style', desc: 'Switch between Liquid Glass, Frosted Glass, Classic, or Minimal surfaces.' },
  },
  'hs-mushafstyle': {
    id: 'hs-mushafstyle',
    shape: 'rounded',
    group: 'home-settings',
    ar: { badge: 'إعدادات المصحف', title: 'شكل المصحف', desc: 'اختر تصميم ورق المصحف وزخرفته: المدني، المكي، التراثي، أو الحديث.' },
    en: { badge: 'Mushaf Look', title: 'Mushaf Paper Style', desc: 'Choose Madani, Makki, Classic, or Modern Mushaf page styling.' },
  },
  'hs-layout': {
    id: 'hs-layout',
    shape: 'rounded',
    group: 'home-settings',
    ar: { badge: 'إعدادات المصحف', title: 'طريقة عرض الصفحات', desc: 'اختر «صفحات كتاب» للتقليب صفحة بصفحة، أو «تمرير متصل» لقراءة السورة كاملة بالتمرير.' },
    en: { badge: 'Mushaf Look', title: 'Page Layout', desc: 'Select Book mode to flip pages one by one, or Continuous Scroll for uninterrupted reading.' },
  },
  'hs-micstyle': {
    id: 'hs-micstyle',
    shape: 'rounded',
    group: 'home-settings',
    ar: { badge: 'إعدادات المصحف', title: 'شكل زر الميكروفون', desc: 'اختر بين الزر الدائري المتوهج أو الزر الدائري الهادئ أثناء التلاوة.' },
    en: { badge: 'Mushaf Look', title: 'Mic Button Style', desc: 'Toggle between glowing highlight ring or minimal circular mic button.' },
  },
  'hs-crosssurah': {
    id: 'hs-crosssurah',
    shape: 'rounded',
    group: 'home-settings',
    ar: {
      badge: 'التنقل الذكي',
      title: 'التنقل عند قراءة سورة أخرى',
      desc: 'يحدد كيف يتصرف التطبيق إذا قرأت سورة غير المفتوحة (باستثناء إتمام آخر آية والانتقال للسورة التالية مباشرة فيدخل تلقائياً): زر عائم صغير، نافذة اختيار، انتقال تلقائي، أو إيقاف.',
    },
    en: {
      badge: 'Smart Jump',
      title: 'Cross-Surah Behavior',
      desc: 'Controls how jumping to another Surah behaves (after finishing the last Ayah of a Surah and continuing into the immediate next Surah, it auto-advances automatically). Choose Floating Chip, Confirmation Popup, Auto Jump, or Off.',
    },
  },

  // === MUSHAF MAIN WORKSPACE ===
  'mushaf-surah-btn': {
    id: 'mushaf-surah-btn',
    shape: 'rounded',
    group: 'mushaf',
    ar: {
      badge: 'شريط المصحف',
      title: 'اختيار السورة أو الجزء',
      desc: 'اضغط هنا لفتح قائمة الـ 114 سورة والـ 30 جزءاً والانتقال فوراً إلى أي سورة أو جزء.',
    },
    en: {
      badge: 'Mushaf Header',
      title: 'Surah & Juz Picker',
      desc: 'Tap here to pick any of the 114 Surahs or 30 Juz sections.',
    },
  },
  'mushaf-mode-read': {
    id: 'mushaf-mode-read',
    shape: 'rounded',
    group: 'mushaf',
    ar: {
      badge: 'أوضاع التلاوة',
      title: 'وضع القراءة والمتابعة',
      desc: 'اضغط هنا لقراءة المصحف مع متابعة الميكروفون كلمة بكلمة والقفز الحي لأي آية تقرؤها في السورة.',
    },
    en: {
      badge: 'Modes',
      title: 'Read Mode',
      desc: 'Tap to read with live word tracking and instant intra-Surah Ayah following.',
    },
  },
  'mushaf-mode-listen': {
    id: 'mushaf-mode-listen',
    shape: 'rounded',
    group: 'mushaf',
    ar: {
      badge: 'أوضاع التلاوة',
      title: 'وضع الاستماع والتكرار',
      desc: 'اضغط هنا للاستماع إلى تلاوة القارئ المختار مع أزرار تكرار الآية والسورة وتحديد نطاق السماع.',
    },
    en: {
      badge: 'Modes',
      title: 'Listen Mode',
      desc: 'Tap to listen to your chosen reciter with Ayah/Surah repeat loops and custom range controls.',
    },
  },
  'mushaf-mode-memorize': {
    id: 'mushaf-mode-memorize',
    shape: 'rounded',
    group: 'mushaf',
    ar: {
      badge: 'أوضاع التلاوة',
      title: 'وضع التحفيظ والتسميع',
      desc: 'اضغط هنا لإخفاء كلمات الآيات فتتدرج بالظهور كلمة بكلمة كلما قرأتها غيباً، مع أزرار التلميح وإعادة الإخفاء.',
    },
    en: {
      badge: 'Modes',
      title: 'Memorize Mode',
      desc: 'Tap to hide Ayah words so each word reveals as you recite from memory, with word-hint tools.',
    },
  },
  'mushaf-mode-imitate': {
    id: 'mushaf-mode-imitate',
    shape: 'rounded',
    group: 'mushaf',
    ar: {
      badge: 'أوضاع التلاوة',
      title: 'وضع محاكاة القارئ',
      desc: 'اضغط هنا ليتلو القارئ الآية أولاً ثم يفتح لك الميكروفون تلقائياً لترددها بعده مع حفظ تسجيلك في السجل.',
    },
    en: {
      badge: 'Modes',
      title: 'Imitate Reciter Mode',
      desc: 'Tap to have the reciter chant an Ayah first, then automatically open your mic to repeat after them.',
    },
  },
  'mushaf-mode-exam': {
    id: 'mushaf-mode-exam',
    shape: 'rounded',
    group: 'mushaf',
    ar: {
      badge: 'أوضاع التلاوة',
      title: 'وضع الاختبار القرآني',
      desc: 'اضغط هنا لاختبار حفظك في أجزاء محددة، أو القرآن الكريم كاملاً، أو مجموعة آيات مع التصحيح بالصوت أو المراجعة.',
    },
    en: {
      badge: 'Modes',
      title: 'Quran Exam Mode',
      desc: 'Tap to test your memorization on specific Juz sections, the entire Quran, or a custom Ayah range.',
    },
  },
  'mushaf-focus': {
    id: 'mushaf-focus',
    shape: 'circle',
    group: 'mushaf',
    ar: {
      badge: 'شريط المصحف',
      title: 'وضع التركيز',
      desc: 'اضغط هنا لتكبير النص القرآني وتخفيف المشتتات أثناء القراءة.',
    },
    en: {
      badge: 'Mushaf Header',
      title: 'Focus Mode',
      desc: 'Tap to enlarge the Quran text and minimize distractions while reading.',
    },
  },
  'mushaf-reciter': {
    id: 'mushaf-reciter',
    shape: 'rounded',
    group: 'mushaf',
    ar: {
      badge: 'شريط المصحف',
      title: 'اختيار القارئ وتنزيل التلاوة',
      desc: 'اضغط هنا لفتح قائمة القراء، البحث بالكتابة أو الصوت، اختيار قارئ للتصحيح والاستماع، أو تنزيل السورة MP3.',
    },
    en: {
      badge: 'Mushaf Header',
      title: 'Reciter Picker & Audio',
      desc: 'Tap to browse and search global reciters, select your reciter, or save Surah audio offline/MP3.',
    },
  },
  'mushaf-lang': {
    id: 'mushaf-lang',
    shape: 'circle',
    group: 'mushaf',
    ar: {
      badge: 'شريط المصحف',
      title: 'تغيير اللغة',
      desc: 'اضغط هنا لتبديل لغة الواجهة بسرعة بين العربية والإنجليزية.',
    },
    en: {
      badge: 'Mushaf Header',
      title: 'Language Switch',
      desc: 'Tap to quickly switch UI language between Arabic and English.',
    },
  },
  'mushaf-theme': {
    id: 'mushaf-theme',
    shape: 'circle',
    group: 'mushaf',
    ar: {
      badge: 'شريط المصحف',
      title: 'تبديل الوضع الليلي والنهاري',
      desc: 'اضغط هنا لتغيير إضاءة المصحف بين الداكن والفاتح.',
    },
    en: {
      badge: 'Mushaf Header',
      title: 'Theme Toggle',
      desc: 'Tap to toggle between Dark and Light reading themes.',
    },
  },
  'mushaf-settings': {
    id: 'mushaf-settings',
    shape: 'circle',
    group: 'mushaf',
    ar: {
      badge: 'شريط المصحف',
      title: 'إعدادات المصحف الكاملة',
      desc: 'اضغط هنا لفتح جميع إعدادات الخط، التصحيح التلقائي، استوديو التسجيل، المحاكاة، القراء، التفاسير، والتنزيلات.',
    },
    en: {
      badge: 'Mushaf Header',
      title: 'Mushaf Settings',
      desc: 'Tap to open Display, Recitation, Auto-Correction, Studio Recorder, Audio, and Downloads.',
    },
  },
  'mushaf-hidebar': {
    id: 'mushaf-hidebar',
    shape: 'circle',
    group: 'mushaf',
    ar: {
      badge: 'شريط المصحف',
      title: 'إخفاء الشريط العلوي',
      desc: 'اضغط هنا لطي الشريط العلوي وتوسيع مساحة القراءة، ويمكنك إظهاره متى شئت من الزر العائم.',
    },
    en: {
      badge: 'Mushaf Header',
      title: 'Hide Top Bar',
      desc: 'Tap to collapse the top bar for more reading space; bring it back anytime via the floating pill.',
    },
  },
  'mushaf-prev-page': {
    id: 'mushaf-prev-page',
    shape: 'rounded',
    group: 'mushaf',
    ar: {
      badge: 'تصفح الصفحات',
      title: 'الصفحة أو السورة السابقة',
      desc: 'اضغط هنا (أو اسحب على الشاشة أو استخدم أسهم لوحة المفاتيح) للانتقال للصفحة السابقة أو آخر صفحة في السورة السابقة.',
    },
    en: {
      badge: 'Pagination',
      title: 'Previous Page / Surah',
      desc: 'Tap (or swipe / use keyboard arrows) to flip to the previous page or the previous Surah.',
    },
  },
  'mushaf-next-page': {
    id: 'mushaf-next-page',
    shape: 'rounded',
    group: 'mushaf',
    ar: {
      badge: 'تصفح الصفحات',
      title: 'الصفحة أو السورة التالية',
      desc: 'اضغط هنا (أو اسحب أو اضغط سهم لوحة المفاتيح) للتقليب للصفحة التالية أو بداية السورة التالية.',
    },
    en: {
      badge: 'Pagination',
      title: 'Next Page / Surah',
      desc: 'Tap (or swipe / use keyboard arrows) to turn to the next page or seamlessly enter the next Surah.',
    },
  },
  'mushaf-tafsir-btn': {
    id: 'mushaf-tafsir-btn',
    shape: 'rounded',
    group: 'mushaf',
    ar: {
      badge: 'أدوات الآية',
      title: 'التفسير المختصر والكامل',
      desc: 'اضغط هنا لعرض تفسير الآية الحالية (مختصر أو كامل) من مكتبة التفاسير المعتمدة مع إمكانية القراءة الصوتية.',
    },
    en: {
      badge: 'Ayah Tools',
      title: 'Tafsir Commentary',
      desc: 'Tap to read concise or full scholarly Tafsir for the active Ayah with optional audio playback.',
    },
  },
  'mushaf-translate-btn': {
    id: 'mushaf-translate-btn',
    shape: 'rounded',
    group: 'mushaf',
    ar: {
      badge: 'أدوات الآية',
      title: 'ترجمة المعاني',
      desc: 'اضغط هنا لفتح الترجمة الموثوقة لمعاني الآية أو السورة كاملة مع النطق الصوتي.',
    },
    en: {
      badge: 'Ayah Tools',
      title: 'Ayah Meaning Translation',
      desc: 'Tap to view authentic Sahih International meanings for an Ayah or full Surah with voice playback.',
    },
  },
  'mushaf-share-btn': {
    id: 'mushaf-share-btn',
    shape: 'rounded',
    group: 'mushaf',
    ar: {
      badge: 'أدوات الآية',
      title: 'تصميم بطاقة للآية',
      desc: 'اضغط هنا لحفظ صورة بطاقة أنيقة عالية الجودة للآية الحالية لمشاركتها مع من تحب.',
    },
    en: {
      badge: 'Ayah Tools',
      title: 'Save Ayah Share Card',
      desc: 'Tap to generate and save a crisp calligraphic PNG card for the active Ayah.',
    },
  },
  'mushaf-mem-nextword': {
    id: 'mushaf-mem-nextword',
    shape: 'rounded',
    group: 'mushaf',
    ar: {
      badge: 'شريط التحفيظ',
      title: 'تلميح: إظهار كلمة تالية',
      desc: 'اضغط هنا إذا تعثرت أثناء التسميع غيباً ليُظهر لك التطبيق الكلمة التالية فقط.',
    },
    en: {
      badge: 'Memorize Bar',
      title: 'Reveal Next Word',
      desc: 'Tap whenever stuck during recitation from memory to uncover just the next hidden word.',
    },
  },
  'mushaf-mem-hideword': {
    id: 'mushaf-mem-hideword',
    shape: 'rounded',
    group: 'mushaf',
    ar: {
      badge: 'شريط التحفيظ',
      title: 'إعادة إخفاء كلمة',
      desc: 'اضغط هنا للتراجع خطوة وإخفاء آخر كلمة ظهرت لتختبر حفظك عليها من جديد.',
    },
    en: {
      badge: 'Memorize Bar',
      title: 'Hide Last Word',
      desc: 'Tap to step back and conceal the last revealed word so you can test yourself again.',
    },
  },
  'mushaf-mem-reset': {
    id: 'mushaf-mem-reset',
    shape: 'rounded',
    group: 'mushaf',
    ar: {
      badge: 'شريط التحفيظ',
      title: 'تصفير وإخفاء الآية',
      desc: 'اضغط هنا لإعادة إخفاء جميع كلمات الآية الحالية والبدء في تسميعها من أول كلمة.',
    },
    en: {
      badge: 'Memorize Bar',
      title: 'Reset & Re-Hide Ayah',
      desc: 'Tap to conceal all words of the current Ayah again and recite it from the beginning.',
    },
  },
  'mushaf-main-mic': {
    id: 'mushaf-main-mic',
    shape: 'circle',
    group: 'mushaf',
    ar: {
      badge: 'زر التلاوة الرئيسي',
      title: 'تشغيل / إيقاف الميكروفون',
      desc: 'اضغط هنا لبدء المتابعة الصوتية والتصحيح والتسجيل، واضغط مرة أخرى لإيقاف الميكروفون وحفظ الجلسة.',
    },
    en: {
      badge: 'Primary Action',
      title: 'Start / Stop Recitation Mic',
      desc: 'Tap to begin live voice tracking, error detection, and recording; tap again to finish and save.',
    },
  },
  'mushaf-main-play': {
    id: 'mushaf-main-play',
    shape: 'circle',
    group: 'mushaf',
    ar: {
      badge: 'زر الاستماع الرئيسي',
      title: 'تشغيل / إيقاف تلاوة القارئ',
      desc: 'اضغط هنا لبدء الاستماع من الآية الحالية بصوت القارئ المختار مع التمرير والتكرار التلقائي.',
    },
    en: {
      badge: 'Primary Action',
      title: 'Play / Pause Reciter',
      desc: 'Tap to play Quran audio from the current Ayah with auto-scroll and repeat settings.',
    },
  },

  // === MUSHAF SETTINGS GROUPS & OPTIONS ===
  'ms-cat-display': {
    id: 'ms-cat-display',
    shape: 'rounded',
    group: 'mushaf-settings',
    ar: { badge: 'أقسام الإعدادات', title: 'العرض والخط واللغة', desc: 'اضغط لتكبير هذا القسم وتعديل حجم الخط، شكل الصفحات، وإظهار المعاني.' },
    en: { badge: 'Settings Section', title: 'Display, Layout & Font', desc: 'Tap to expand font size, book/scroll layout, Mushaf theme, and translation display.' },
  },
  'ms-fontsize': {
    id: 'ms-fontsize',
    shape: 'rounded',
    group: 'mushaf-settings',
    ar: { badge: 'قسم العرض', title: 'حجم خط المصحف', desc: 'اختر حجم الخط القرآني (صغير، متوسط، كبير، كبير جداً) بما يريح عينيك.' },
    en: { badge: 'Display', title: 'Quran Font Size', desc: 'Choose Small, Medium, Large, or Extra Large Arabic Quran script.' },
  },
  'ms-layout': {
    id: 'ms-layout',
    shape: 'rounded',
    group: 'mushaf-settings',
    ar: { badge: 'قسم العرض', title: 'طريقة عرض الصفحات', desc: 'اختر «صفحات كتاب» للتقليب أو «تمرير متصل» للقراءة المستمرة لأسفل.' },
    en: { badge: 'Display', title: 'Page Layout', desc: 'Pick Book mode (page flips) or Continuous Scroll.' },
  },
  'ms-mushafstyle': {
    id: 'ms-mushafstyle',
    shape: 'rounded',
    group: 'mushaf-settings',
    ar: { badge: 'قسم العرض', title: 'تصميم المصحف', desc: 'اختر لون وخلفية ورق المصحف: المدني، المكي، التراثي، أو الحديث.' },
    en: { badge: 'Display', title: 'Mushaf Paper Theme', desc: 'Pick Madani, Makki, Classic, or Modern page styling.' },
  },
  'ms-displaylang': {
    id: 'ms-displaylang',
    shape: 'rounded',
    group: 'mushaf-settings',
    ar: { badge: 'قسم العرض', title: 'لغة عرض الآيات', desc: 'اختر عرض النص العربي فقط أو إضافة ترجمة صحيح إنترناشونال والنطق اللاتيني أسفل كل آية.' },
    en: { badge: 'Display', title: 'Mushaf Study Language', desc: 'Show Arabic only or include Sahih International meanings & transliteration.' },
  },
  'ms-translit': {
    id: 'ms-translit',
    shape: 'rounded',
    group: 'mushaf-settings',
    ar: { badge: 'قسم العرض', title: 'إظهار النطق الإنجليزي', desc: 'فعّل هذا الخيار لعرض نطق الكلمات العربية بالحروف اللاتينية تحت الآية عند تفعيل الدراسة الإنجليزية.' },
    en: { badge: 'Display', title: 'Latin Transliteration', desc: 'Toggle pronunciation guide alongside English translation.' },
  },
  'ms-autohide': {
    id: 'ms-autohide',
    shape: 'rounded',
    group: 'mushaf-settings',
    ar: { badge: 'قسم العرض', title: 'إخفاء الأشرطة أثناء التلاوة/الاستماع', desc: 'يخفي تلقائياً الأشرطة الزائدة عند تشغيل الميكروفون أو الصوت لتقرأ بتركيز تام.' },
    en: { badge: 'Display', title: 'Auto-Hide Toolbars', desc: 'Automatically hides extra bars during active recitation or listening.' },
  },

  'ms-cat-recitation': {
    id: 'ms-cat-recitation',
    shape: 'rounded',
    group: 'mushaf-settings',
    ar: { badge: 'أقسام الإعدادات', title: 'التلاوة والتصحيح والميكروفون', desc: 'اضغط لضبط حساسية الأخطاء، التصحيح التلقائي بالصوت، استوديو التسجيل، المحاكاة، والأوامر الصوتية.' },
    en: { badge: 'Settings Section', title: 'Recitation, Mic & Studio', desc: 'Tap to customize error sensitivity, voice auto-correction, studio recording, imitation, and voice commands.' },
  },
  'ms-tolerance': {
    id: 'ms-tolerance',
    shape: 'rounded',
    group: 'mushaf-settings',
    ar: { badge: 'قسم التلاوة', title: 'حساسية تصحيح التلاوة', desc: 'صارم: يقف عند أول خطأ. متسامح: يكمل معك ويسجل الكلمات المخطوءة. متابعة فقط: يظلل قراءتك بدون أخطاء.' },
    en: { badge: 'Recitation', title: 'Recitation Tolerance', desc: 'Strict stops on errors; Flexible marks missed words and keeps going; Tracking Only follows with no errors.' },
  },
  'ms-level': {
    id: 'ms-level',
    shape: 'rounded',
    group: 'mushaf-settings',
    ar: { badge: 'قسم التلاوة', title: 'مستوى التدقيق', desc: 'اضبط دقة مطابقة الكلمات: القراءة العامة، الحركات والتشكيل، أو التجويد المتشدد.' },
    en: { badge: 'Recitation', title: 'Verification Level', desc: 'Choose General Reading, Diacritics focus, or Strict accuracy matching.' },
  },
  'ms-crosssurah': {
    id: 'ms-crosssurah',
    shape: 'rounded',
    group: 'mushaf-settings',
    ar: {
      badge: 'قسم التلاوة',
      title: 'طريقة التنقل بين السور',
      desc: 'عند إنهاء آخر آية والانتقال للسورة التالية مباشرة يدخل الميكروفون تلقائياً دائماً؛ أما لغيرها فهذا الخيار يحدد هل يظهر زر صغير، نافذة اختيار، انتقال تلقائي، أو إيقاف.',
    },
    en: {
      badge: 'Recitation',
      title: 'Cross-Surah Jump Mode',
      desc: 'Continuing directly from the finished last Ayah into the next Surah always advances automatically; for any other Surah jump, pick Floating Chip, Popup, Auto, or Off.',
    },
  },
  'ms-autocorrect': {
    id: 'ms-autocorrect',
    shape: 'rounded',
    group: 'mushaf-settings',
    ar: { badge: 'قسم التلاوة', title: 'التصحيح التلقائي بصوت القارئ', desc: 'عند الخطأ يوقف الميكروفون لحظة، يُسمعك الصواب بصوت القارئ الذي اخترته، ثم يعيد الميكروفون تلقائياً.' },
    en: { badge: 'Recitation', title: 'Voice Auto-Correction', desc: 'On mistake, plays the correct passage in your chosen reciter’s voice and automatically resumes the mic.' },
  },
  'ms-autocorrect-levels': {
    id: 'ms-autocorrect-levels',
    shape: 'rounded',
    group: 'mushaf-settings',
    ar: { badge: 'قسم التلاوة', title: 'مستويات التصحيح بالصوت', desc: 'اختر مقدار ما يقرؤه القارئ عند التصحيح: الآية كاملة (مُوصى به)، من أول الصفحة إلى مكانك، أو موضع الخطأ فقط.' },
    en: { badge: 'Recitation', title: 'Correction Playback Scope', desc: 'Choose whether correction plays the full Ayah, from start of page, or around the mistaken spot.' },
  },
  'ms-recordmistakes': {
    id: 'ms-recordmistakes',
    shape: 'rounded',
    group: 'mushaf-settings',
    ar: { badge: 'قسم التلاوة', title: 'تسجيل صوت الأخطاء للسجل', desc: 'يحفظ مقطعاً صوتياً قصيراً عند الخطأ لتقارن نطقك بنطق القارئ في صفحة السجل.' },
    en: { badge: 'Recitation', title: 'Save Mistake Audio Clips', desc: 'Records a brief voice clip when a mistake happens so you can review it in History.' },
  },
  'ms-recstudio-enable': {
    id: 'ms-recstudio-enable',
    shape: 'rounded',
    group: 'mushaf-settings',
    ar: { badge: 'استوديو التسجيل', title: 'تفعيل استوديو تسجيل التلاوة', desc: 'يسجل تلاوتك آية بآية مع إمكانية دمج القراءة الصحيحة فقط، أو التنبيه عند الخطأ، ثم مشاركتها أو تنزيلها.' },
    en: { badge: 'Recording Studio', title: 'Enable Recitation Studio', desc: 'Records Ayah-by-Ayah cleanly with auto-retake filtering and instant sharing or WAV download.' },
  },
  'ms-recstudio-modes': {
    id: 'ms-recstudio-modes',
    shape: 'rounded',
    group: 'mushaf-settings',
    ar: { badge: 'استوديو التسجيل', title: 'أنماط التسجيل الأربعة', desc: 'اختر: دمج القراءة الصحيحة فقط، أو التنبيه مع الإعادة، أو تصحيح القارئ ثم إعادة القراءة، أو التسجيل المتواصل.' },
    en: { badge: 'Recording Studio', title: 'Studio Recording Mode', desc: 'Choose Clean Correct-Only Merge, Alert & Retry, Reciter-Correct & Retry, or Continuous Take.' },
  },
  'ms-recstudio-scope': {
    id: 'ms-recstudio-scope',
    shape: 'rounded',
    group: 'mushaf-settings',
    ar: { badge: 'استوديو التسجيل', title: 'حدود التوقف في التسجيل', desc: 'اختر التسجيل المفتوح، أو التوقف بعد كل آية، أو تحديد نطاق (من آية إلى آية) فيتوقف تلقائياً بعدها.' },
    en: { badge: 'Recording Studio', title: 'Recording Scope', desc: 'Choose Open recording, Stop after each Ayah, or a fixed From–To Ayah range.' },
  },
  'ms-recstudio-pickrange': {
    id: 'ms-recstudio-pickrange',
    shape: 'rounded',
    group: 'mushaf-settings',
    ar: { badge: 'استوديو التسجيل', title: 'تحديد الآيات باللمس (مثل الورد)', desc: 'اضغط هنا لفتح آيات السورة والنقر على آية البداية وآية النهاية لاختيار مقطع التسجيل.' },
    en: { badge: 'Recording Studio', title: 'Pick Range by Tapping', desc: 'Tap to pick start and end Ayahs visually from the Surah list.' },
  },
  'ms-imitate-speed': {
    id: 'ms-imitate-speed',
    shape: 'rounded',
    group: 'mushaf-settings',
    ar: { badge: 'إعدادات المحاكاة', title: 'سرعة تلاوة القارئ في المحاكاة', desc: 'اضبط سرعة صوت القارئ أثناء المحاكاة (أبطأ للتجويد الدقيق أو سرعة طبيعية 1×).' },
    en: { badge: 'Imitation Mode', title: 'Reciter Speed', desc: 'Slow down reciter playback (0.75× / 0.85×) or keep normal speed (1×).' },
  },
  'ms-imitate-scope': {
    id: 'ms-imitate-scope',
    shape: 'rounded',
    group: 'mushaf-settings',
    ar: { badge: 'إعدادات المحاكاة', title: 'نطاق آيات المحاكاة', desc: 'اختر المحاكاة من مكانك لنهاية السورة أو حدد آيات معينة لتكرارها ومحاكاتها.' },
    en: { badge: 'Imitation Mode', title: 'Imitation Range', desc: 'Choose full Surah from current Ayah or a custom Ayah range.' },
  },
  'ms-imitate-segment': {
    id: 'ms-imitate-segment',
    shape: 'rounded',
    group: 'mushaf-settings',
    ar: { badge: 'إعدادات المحاكاة', title: 'تقطيع الآيات الطويلة عند الوقف', desc: 'يقسم الآيات الطويلة تلقائياً عند علامات الوقف حتى تسهل محاكاتها والترديد بعد القارئ.' },
    en: { badge: 'Imitation Mode', title: 'Split Long Ayahs at Waqf', desc: 'Breaks long Ayahs into natural pause phrases for easier imitation.' },
  },
  'ms-mic-engine': {
    id: 'ms-mic-engine',
    shape: 'rounded',
    group: 'mushaf-settings',
    ar: { badge: 'محرك الميكروفون', title: 'اختيار محرك التعرف على الصوت', desc: '«محرك المتصفح» هو الأسرع، بينما «الميكروفون الصامت المباشر» لا يُصدر صفارة في الهاتف ويعمل أوفلاين بعد أول تحميل.' },
    en: { badge: 'Mic Engine', title: 'Speech Recognition Engine', desc: 'Browser speech is ultra-fast; Direct Silent Mic avoids Android beep and runs locally after initial load.' },
  },
  'ms-voice-sadaqallah': {
    id: 'ms-voice-sadaqallah',
    shape: 'rounded',
    group: 'mushaf-settings',
    ar: { badge: 'الأوامر الصوتية', title: 'إغلاق الميكروفون عند قول: صدق الله العظيم', desc: 'عند تفعيله يتوقف الميكروفون تلقائياً بمجرد نطقك «صدق الله العظيم» في نهاية تلاوتك.' },
    en: { badge: 'Voice Commands', title: 'Auto-Stop on Sadaqallah', desc: 'Automatically stops the mic when you finish reciting and say "Sadaqallah al-Azim".' },
  },
  'ms-voice-basmala': {
    id: 'ms-voice-basmala',
    shape: 'rounded',
    group: 'mushaf-settings',
    ar: { badge: 'الأوامر الصوتية', title: 'فتح الميكروفون بالبسملة', desc: 'عند تفعيله يبدأ الميكروفون المتابعة تلقائياً عندما تبدأ بقول «بسم الله الرحمن الرحيم».' },
    en: { badge: 'Voice Commands', title: 'Auto-Start on Basmala', desc: 'Automatically engages live tracking when it hears you begin reciting the Basmala.' },
  },

  'ms-cat-audio': {
    id: 'ms-cat-audio',
    shape: 'rounded',
    group: 'mushaf-settings',
    ar: { badge: 'أقسام الإعدادات', title: 'القراء والتفسير والتكرار', desc: 'اضغط للبحث عن القراء وتنزيل التلاوات، اختيار كتاب التفسير، وضبط نطاق وتكرار الاستماع.' },
    en: { badge: 'Settings Section', title: 'Reciters, Tafsir & Repeats', desc: 'Tap to search reciters, choose your Tafsir book, set AI reader voice, and configure listening loops.' },
  },
  'ms-ai-gender': {
    id: 'ms-ai-gender',
    shape: 'rounded',
    group: 'mushaf-settings',
    ar: { badge: 'الصوتيات', title: 'نوع الصوت لقراءة التفسير والترجمة', desc: 'اختر صوت رجل أو امرأة عند الضغط على زر الاستماع داخل نوافذ التفسير والترجمة.' },
    en: { badge: 'Audio', title: 'AI Reader Voice Gender', desc: 'Select male or female reading voice inside Tafsir and Translation modals.' },
  },
  'ms-reciter-search': {
    id: 'ms-reciter-search',
    shape: 'rounded',
    group: 'mushaf-settings',
    ar: { badge: 'الصوتيات', title: 'اختيار والبحث عن القراء', desc: 'ابحث عن أي قارئ من عشرات القراء حول العالم، واختره للاستماع والتصحيح والمحاكاة وتنزيل السورة.' },
    en: { badge: 'Audio', title: 'Reciter Search & Selection', desc: 'Search global reciters and select one for listening, voice correction, and imitation.' },
  },
  'ms-tafsir-search': {
    id: 'ms-tafsir-search',
    shape: 'rounded',
    group: 'mushaf-settings',
    ar: { badge: 'المكتبة', title: 'اختيار كتاب التفسير', desc: 'ابحث واختر كتاب التفسير المفضل (السعدي، ابن كثير، الميسر، إلخ) ليُستخدم عند طلب تفسير أي آية.' },
    en: { badge: 'Library', title: 'Tafsir Book Picker', desc: 'Search and pick your default Tafsir source used whenever you open Ayah commentary.' },
  },
  'ms-listen-range': {
    id: 'ms-listen-range',
    shape: 'rounded',
    group: 'mushaf-settings',
    ar: { badge: 'الاستماع المتقدم', title: 'تحديد السورة والنطاق وعدد التكرار', desc: 'اختر السورة، نطاق الآيات (من - إلى)، وعدد مرات تكرار كل آية وكل سورة ثم اضغط «ابدأ الاستماع الآن».' },
    en: { badge: 'Advanced Listen', title: 'Listen Range & Loops', desc: 'Set target Surah, From–To Ayah bounds, and Ayah/Surah repeat counts, then tap Start Listening.' },
  },

  'ms-cat-downloads': {
    id: 'ms-cat-downloads',
    shape: 'rounded',
    group: 'mushaf-settings',
    ar: { badge: 'أقسام الإعدادات', title: 'التنزيلات وحول البرنامج', desc: 'اضغط لتصدير السورة أو المصحف PDF وصور، تنزيل صوت القارئ أوفلاين، نسخ الأوفلاين، ومعلومات البرنامج.' },
    en: { badge: 'Settings Section', title: 'Downloads & About App', desc: 'Tap to export PDFs/ZIPs, cache full reciter audio offline, download offline HTML bundles, or view About App.' },
  },
  'ms-downloads-grid': {
    id: 'ms-downloads-grid',
    shape: 'rounded',
    group: 'mushaf-settings',
    ar: { badge: 'مركز التنزيلات', title: 'تصدير PDF وصور وصوتيات MP3', desc: 'اختر تنزيل السورة الحالية أو المصحف كامل كملف PDF أو صور أو ملف صوتيات للقارئ للعمل بدون نت.' },
    en: { badge: 'Downloads', title: 'Export PDF, Images & MP3', desc: 'Save the active Surah or entire Mushaf as PDF, ZIP images, or offline reciter MP3 archives.' },
  },
  'ms-about-btn': {
    id: 'ms-about-btn',
    shape: 'rounded',
    group: 'mushaf-settings',
    ar: { badge: 'معلومات', title: 'معلومات عن البرنامج وطريقة الاستخدام', desc: 'اضغط لعرض دليل استعمال كل وضع في التطبيق، رقم الإصدار، واسم الشركة والمنشئ.' },
    en: { badge: 'Info', title: 'About App & Full Guide', desc: 'Tap to open program details, version number, and creator information.' },
  },
  'ms-access-code': {
    id: 'ms-access-code',
    shape: 'rounded',
    group: 'mushaf-settings',
    ar: { badge: 'إدارة', title: 'رمز الوصول السري', desc: 'مخصص لإدخال أكواد التفعيل الخاصة إذا طُلب منك ذلك، ثم الضغط على «تفعيل».' },
    en: { badge: 'Access', title: 'Access Code Field', desc: 'Enter a special activation key if provided and tap Apply.' },
  },

  // === MUSHAF MODALS ===
  'modal-reciter-search': {
    id: 'modal-reciter-search',
    shape: 'rounded',
    group: 'mushaf-modals',
    ar: { badge: 'متصفح القراء', title: 'ابحث عن أي قارئ', desc: 'اكتب اسم القارئ واضغط بحث لجلب قراء جدد من القائمة العالمية أو تصفية القائمة الموجودة.' },
    en: { badge: 'Reciter Browser', title: 'Search Global Reciters', desc: 'Type a reciter’s name and fetch from the global library or filter saved reciters.' },
  },
  'modal-tafsir-mode': {
    id: 'modal-tafsir-mode',
    shape: 'rounded',
    group: 'mushaf-modals',
    ar: { badge: 'التفسير', title: 'تفسير مختصر أم كامل', desc: 'بدّل هنا بين الخلاصة السريعة للآية أو النص الكامل لتفسير العالم الذي اخترته.' },
    en: { badge: 'Tafsir', title: 'Concise vs Full Tafsir', desc: 'Toggle between a quick summary or the complete scholarly commentary text.' },
  },
  'modal-trans-lang': {
    id: 'modal-trans-lang',
    shape: 'rounded',
    group: 'mushaf-modals',
    ar: { badge: 'الترجمة', title: 'لغة ونطاق الترجمة', desc: 'اختر ترجمة المعاني باللغة العربية أو الإنجليزية، ولآية واحدة فقط أو للسورة كاملة مع القراءة الصوتية.' },
    en: { badge: 'Translation', title: 'Language & Scope', desc: 'Pick Arabic or English authentic meanings for one Ayah or the whole Surah, with voice playback.' },
  },

  // === WIRD VIEW ===
  'wird-add-person': {
    id: 'wird-add-person',
    shape: 'rounded',
    group: 'wird',
    ar: { badge: 'ملفات الورد', title: 'إضافة شخص جديد على الجهاز', desc: 'اضغط هنا لإضافة ملف ورد مستقل لابنك أو أخيك أو صديقك على نفس الجهاز دون تداخل.' },
    en: { badge: 'Profiles', title: 'Add Person Profile', desc: 'Tap to create a separate daily Wird tracker on this same device.' },
  },
  'wird-split': {
    id: 'wird-split',
    shape: 'rounded',
    group: 'wird',
    ar: { badge: 'ملفات الورد', title: 'تقسيم السورة بالتساوي بين الأشخاص', desc: 'اضغط هنا لاختيار سورة أو نطاق آيات وتوزيعها تلقائياً بالتساوي على الأشخاص المسجلين.' },
    en: { badge: 'Profiles', title: 'Split Wird Across People', desc: 'Tap to divide a Surah or Ayah range evenly across multiple profiles.' },
  },
  'wird-profiles': {
    id: 'wird-profiles',
    shape: 'rounded',
    group: 'wird',
    ar: { badge: 'ملفات الورد', title: 'التبديل بين الأشخاص', desc: 'اضغط على اسم أي شخص لمتابعة ورده اليومي أو إعادة تسميته أو حذفه.' },
    en: { badge: 'Profiles', title: 'Switch Active Profile', desc: 'Tap a profile chip to switch trackers, rename, or remove it.' },
  },
  'wird-mode-switch': {
    id: 'wird-mode-switch',
    shape: 'rounded',
    group: 'wird',
    ar: { badge: 'نمط الورد', title: 'خطة ورد يومي أم قراءة حرة', desc: 'اختر «خطة ورد يومي» لتحديد هدف ومتابعة التزامك، أو «قراءة حرة» للمطالعة دون التزام جدول.' },
    en: { badge: 'Wird Mode', title: 'Daily Plan vs Free Study', desc: 'Switch between a tracked daily goal or schedule-free reading.' },
  },
  'wird-autocomplete': {
    id: 'wird-autocomplete',
    shape: 'rounded',
    group: 'wird',
    ar: { badge: 'تقدم اليوم', title: 'إتمام الورد تلقائياً أثناء القراءة', desc: 'عند تفعيله يحسب التطبيق الصفحات والآيات التي تقرؤها داخل المصحف ويكمل وردك تلقائياً!' },
    en: { badge: 'Daily Progress', title: 'Auto-Complete While Reading', desc: 'Automatically marks daily progress as you recite or turn pages in the Mushaf.' },
  },
  'wird-continue': {
    id: 'wird-continue',
    shape: 'rounded',
    group: 'wird',
    ar: { badge: 'تقدم اليوم', title: 'متابعة وردك في المصحف', desc: 'اضغط هنا لفتح المصحف مباشرة عند آخر موضع توقفت عنده في وردك.' },
    en: { badge: 'Daily Progress', title: 'Continue in Mushaf', desc: 'Tap to jump straight back to your last read page in the Mushaf.' },
  },
  'wird-manual-btns': {
    id: 'wird-manual-btns',
    shape: 'rounded',
    group: 'wird',
    ar: { badge: 'تقدم اليوم', title: 'تسجيل الإنجاز يدوياً أو تصفيره', desc: 'استخدم هذه الأزرار لإضافة صفحة أو 5 آيات، أو إعلان إتمام ورد اليوم، أو تصفير العداد.' },
    en: { badge: 'Daily Progress', title: 'Manual Progress Controls', desc: 'Use these buttons to add pages/Ayahs manually, mark today complete, or reset the counter.' },
  },
  'wird-add-target': {
    id: 'wird-add-target',
    shape: 'rounded',
    group: 'wird',
    ar: { badge: 'أهداف السور', title: 'تحديد سورة أو آيات للورد', desc: 'اضغط هنا لاختيار سورة معينة أو نطاق من آية إلى آية كورد مخصص تتابعه يومياً.' },
    en: { badge: 'Custom Targets', title: 'Pick Surah / Ayah Range', desc: 'Tap to select any Surah or From–To Ayah span as a dedicated Wird target.' },
  },
  'wird-reminder-toggle': {
    id: 'wird-reminder-toggle',
    shape: 'rounded',
    group: 'wird',
    ar: { badge: 'التنبيهات', title: 'تفعيل أو إيقاف التذكير اليومي', desc: 'اضغط هنا لمنح الإذن وإرسال تنبيه يومي في الوقت الذي تحدده لتذكيرك بقراءة وردك.' },
    en: { badge: 'Reminders', title: 'Enable Daily Reminder', desc: 'Tap to turn scheduled browser/in-app Wird reminders on or off.' },
  },
  'wird-config-fields': {
    id: 'wird-config-fields',
    shape: 'rounded',
    group: 'wird',
    ar: { badge: 'التنبيهات', title: 'وحدة القياس والهدف والوقت', desc: 'اختر الحساب بالصفحات أو الآيات، اكتب مقدار هدفك اليومي، وحدد ساعة التنبيه اليومي.' },
    en: { badge: 'Reminders', title: 'Unit, Target & Time', desc: 'Choose pages or Ayahs, enter your daily amount, and pick your reminder time.' },
  },
  'wird-islamic-toggle': {
    id: 'wird-islamic-toggle',
    shape: 'rounded',
    group: 'wird',
    ar: { badge: 'التنبيهات', title: 'رسائل التذكير الإيمانية', desc: 'يرسل لك تذكيرات لطيفة ومواعظ محفزة عند الانقطاع لتجدد همتك مع القرآن.' },
    en: { badge: 'Reminders', title: 'Faith & Motivation Nudges', desc: 'Sends gentle Islamic reminders if you miss a day or stay away for a while.' },
  },
  'wird-test-btns': {
    id: 'wird-test-btns',
    shape: 'rounded',
    group: 'wird',
    ar: { badge: 'التنبيهات', title: 'تجربة التنبيه الآن', desc: 'اضغط هنا لرؤية شكل التنبيه اليومي أو التذكير الإيماني والتأكد من عمل الإشعارات على جهازك.' },
    en: { badge: 'Reminders', title: 'Test Notification Now', desc: 'Tap to preview a scheduled or motivational reminder immediately.' },
  },

  // === HISTORY VIEW ===
  'hist-tab-mistakes': {
    id: 'hist-tab-mistakes',
    shape: 'rounded',
    group: 'history',
    ar: { badge: 'تبويبات السجل', title: 'سجل الأخطاء والتلاوات', desc: 'اضغط هنا لعرض جلسات تلاوتك السابقة والكلمات التي أخطأت فيها مع زر سماع صوتك وتصحيح القارئ.' },
    en: { badge: 'History Tabs', title: 'Mistakes & Sessions', desc: 'Tap to review past sessions, missed words, your voice clip, and reciter correction.' },
  },
  'hist-tab-recordings': {
    id: 'hist-tab-recordings',
    shape: 'rounded',
    group: 'history',
    ar: { badge: 'تبويبات السجل', title: 'أرشيف تسجيلاتي الصوتية', desc: 'اضغط هنا لتشغيل تلاواتك المسجّلة آية بآية مع التلوين، قص ومشاركة نطاق آيات، أو إضافة صوتك للقراء.' },
    en: { badge: 'History Tabs', title: 'My Recordings Archive', desc: 'Tap to play back your recorded recitations, crop & share clean clips, or add your voice to Reciters.' },
  },
  'hist-reciter-select': {
    id: 'hist-reciter-select',
    shape: 'rounded',
    group: 'history',
    ar: { badge: 'سجل الأخطاء', title: 'اختيار قارئ التصحيح', desc: 'اختر القارئ الذي تريد سماع النطق الصحيح بصوته عند مراجعة أخطائك في السجل.' },
    en: { badge: 'Mistakes', title: 'Correction Reciter', desc: 'Pick which reciter voice plays the correct Ayah for comparison.' },
  },
  'hist-clear-all': {
    id: 'hist-clear-all',
    shape: 'rounded',
    group: 'history',
    ar: { badge: 'سجل الأخطاء', title: 'مسح جميع السجلات', desc: 'اضغط هنا لتنظيف وحذف كافة جلسات الأخطاء المسجلة من الجهاز.' },
    en: { badge: 'Mistakes', title: 'Clear All History', desc: 'Tap to delete all saved mistake sessions from this device.' },
  },
  'hist-mistake-actions': {
    id: 'hist-mistake-actions',
    shape: 'rounded',
    group: 'history',
    ar: { badge: 'مقارنة التلاوة', title: 'تسجيلك وتصحيح القارئ', desc: 'اضغط «تسجيلك» لسماع صوتك وقت الخطأ، واضغط «تصحيح القارئ» لسماع القراءة الصحيحة ومقارنتها.' },
    en: { badge: 'Comparison', title: 'Your Voice vs Reciter', desc: 'Tap Your Recording to hear your mistake clip, and Reciter Correction to hear the proper pronunciation.' },
  },
  'hist-play-all': {
    id: 'hist-play-all',
    shape: 'rounded',
    group: 'history',
    ar: { badge: 'تسجيلاتي الصوتية', title: 'استماع متسلسل بصوتك', desc: 'اضغط هنا لتشغيل آيات تسجيلك بالترتيب مع التمرير التلقائي وعرض الكلمات الصحيحة باللون الأخضر والمخطوءة بالأحمر.' },
    en: { badge: 'My Recordings', title: 'Play Full Recitation', desc: 'Tap to play all recorded Ayahs in order with auto-scroll and color-coded word accuracy.' },
  },
  'hist-crop-box': {
    id: 'hist-crop-box',
    shape: 'rounded',
    group: 'history',
    ar: { badge: 'القص والمشاركة', title: 'قص وتجهيز مقطع من تلاوتك', desc: 'اختر من آية إلى آية، وحدد إن كنت تريد دمج الآيات الصحيحة فقط، ثم اضغط تجهيز للمشاركة أو التنزيل.' },
    en: { badge: 'Crop & Share', title: 'Crop & Export Clean Clip', desc: 'Choose an Ayah range, toggle clean-only filtering, and prepare an audio file to share or download.' },
  },
  'hist-user-reciter': {
    id: 'hist-user-reciter',
    shape: 'rounded',
    group: 'history',
    ar: { badge: 'اعتماد الصوت', title: 'إضافة صوتك لقائمة القراء', desc: 'إذا حقق تسجيلك معايير الدقة والنظافة والمدة، اضغط هنا ليصبح صوتك متاحاً ضمن قائمة قراء التطبيق!' },
    en: { badge: 'Self Reciter', title: 'Add Your Voice to Reciters', desc: 'When your recording passes accuracy and duration checks, tap to register your voice as a selectable reciter!' },
  },

  // === NAVIGATION & HOME GUIDE + RESTORE SETTINGS ===
  'nav-tube': {
    id: 'nav-tube',
    shape: 'rounded',
    group: 'nav',
    ar: {
      badge: 'التنقل السفلي',
      title: 'صفحة يوتيوب القرآن المفلتر',
      desc: 'مساحة اختيارية تتيح لك البحث في القرآن الكريم والبث المباشر للحرمين والشورتس القرآنية فقط. يمكنك إخفاؤها في أي وقت من الإعدادات.',
    },
    en: {
      badge: 'Bottom Navigation',
      title: 'Filtered Quran Tube',
      desc: 'Optional space for Holy Quran videos, Haramain Live, and filtered Shorts. You can turn it off anytime in Settings.',
    },
  },
  'home-guide-btn': {
    id: 'home-guide-btn',
    shape: 'rounded',
    group: 'home',
    ar: {
      badge: 'الدليل الشامل',
      title: 'صفحة دليل التطبيق والتعلّم الصوتي',
      desc: 'اضغط هنا لفتح الصفحة المخصصة لشرح كل ميزة في البرنامج بالصوت الذكوري، أو لاسترجاع علامات الاستفهام (?) المخفية.',
    },
    en: {
      badge: 'App Guide',
      title: 'Complete Interactive Guide',
      desc: 'Tap to open the dedicated Guide Center with Male voice walkthroughs and controls to restore hidden (?) badges.',
    },
  },
  'hs-guides-restore': {
    id: 'hs-guides-restore',
    shape: 'rounded',
    group: 'home-settings',
    ar: {
      badge: 'إعدادات الدليل',
      title: 'استرجاع علامات (؟) وصوت الشرح',
      desc: 'تحكم هنا في إظهار أو إخفاء علامات الاستفهام، تشغيل القراءة التلقائية بالصوت الذكوري، أو استرجاع أي علامة ضغطت عليها «فهمت».',
    },
    en: {
      badge: 'Guide Settings',
      title: 'Restore (?) Badges & Narration',
      desc: 'Toggle (?) badges on buttons, control Male voice auto-narration, or restore any tips you already dismissed.',
    },
  },
  'hs-tube-toggle': {
    id: 'hs-tube-toggle',
    shape: 'rounded',
    group: 'home-settings',
    ar: {
      badge: 'ميزة اختيارية',
      title: 'إظهار أو إخفاء صفحة يوتيوب القرآن',
      desc: 'شغّل أو أوقف تبويب «يوتيوب القرآن» في أي وقت حسب رغبتك ليبقى التطبيق مركزاً على المصحف فقط أو يضم المحتوى القرآني المرئي.',
    },
    en: {
      badge: 'Optional Tab',
      title: 'Show or Hide Quran Tube',
      desc: 'Enable or disable the filtered Quran YouTube tab anytime so your workspace stays strictly as simple as you prefer.',
    },
  },
  'ms-guides-restore': {
    id: 'ms-guides-restore',
    shape: 'rounded',
    group: 'mushaf-settings',
    ar: {
      badge: 'إعدادات الدليل',
      title: 'إدارة علامات (؟) والشرح الصوتي',
      desc: 'أعد إظهار جميع علامات الاستفهام المخفية أو افتح صفحة الدليل الشامل أو أعد تفعيل نافذة الترحيب من هنا.',
    },
    en: {
      badge: 'Guide Controls',
      title: 'Restore (?) Tips & Voice Guide',
      desc: 'Restore dismissed (?) icons, toggle Male narration, or jump straight to the full Guide Center.',
    },
  },
  'ms-tube-toggle': {
    id: 'ms-tube-toggle',
    shape: 'rounded',
    group: 'mushaf-settings',
    ar: {
      badge: 'ميزة اختيارية',
      title: 'إظهار/إخفاء تبويب يوتيوب القرآن',
      desc: 'خيار مرن لإخفاء أو إظهار صفحة يوتيوب القرآن المفلتر دون التأثير على أي ميزة في المصحف.',
    },
    en: {
      badge: 'Optional Tab',
      title: 'Quran Tube Visibility',
      desc: 'Toggle the optional Quranic YouTube tab on or off cleanly anytime.',
    },
  },

  // === FILTERED QURANIC YOUTUBE ===
  'tube-search': {
    id: 'tube-search',
    shape: 'rounded',
    group: 'tube',
    ar: {
      badge: 'بحث مفلتر',
      title: 'شريط البحث القرآني المفلتر',
      desc: 'ابحث عن أي سورة أو قارئ أو تفسير أو درس إسلامي موثوق. يرفض النظام تلقائياً البحث عن الأغاني أو الألعاب أو أي محتوى غير إسلامي.',
    },
    en: {
      badge: 'Filtered Search',
      title: 'Quran & Islamic Search Only',
      desc: 'Search Surahs, reciters, Tafsir, or authentic Islamic topics. Non-Islamic or entertainment searches are automatically blocked.',
    },
  },
  'tube-tabs': {
    id: 'tube-tabs',
    shape: 'rounded',
    group: 'tube',
    ar: {
      badge: 'الأقسام',
      title: 'الرئيسية، شورتس، بودكاست، ومنشورات إسلامية',
      desc: 'تنقّل بين الرئيسية المختلطة، الشورتس القرآنية بالتقليب التلقائي، بودكاست القرآن والسيرة، المنشورات الإيمانية، البث المباشر للحرمين، واشتراكاتك.',
    },
    en: {
      badge: 'Feed Tabs',
      title: 'Home, Shorts, Podcasts & Islamic Posts',
      desc: 'Browse the mixed Home feed, vertical Shorts with Auto-Flip, Quranic Podcasts, Islamic Community Posts, Haramain Live, and Subscriptions.',
    },
  },
  'tube-gender': {
    id: 'tube-gender',
    shape: 'rounded',
    group: 'tube',
    ar: {
      badge: 'الفلتر الشخصي',
      title: 'اختيار تفضيل المتحدث (ذكر / أنثى)',
      desc: 'إذا اخترتِ «ذكر» فلن يظهر سوى القراء والشيوخ. وإذا اخترتِ «أنثى» فستُعرض القارئات والمعلمات أولاً ولا يظهر الشيوخ إلا عند عدم توفر مقطع نسائي لنفس الموضوع.',
    },
    en: {
      badge: 'Gender Preference',
      title: 'Filter by Reciter Gender',
      desc: 'Choose Male for men only, or Female to prioritize female educators and fall back to trusted scholars only when no female match exists.',
    },
  },
  'tube-notifications': {
    id: 'tube-notifications',
    shape: 'rounded',
    group: 'tube',
    ar: {
      badge: 'التنبيهات',
      title: 'إشعارات اشتراكاتك بدون حساب',
      desc: 'يعرض تنبيهات محلية بأحدث التلاوات والدروس من القنوات التي اشتركت فيها داخل التطبيق دون ربط حساب جوجل.',
    },
    en: {
      badge: 'Local Alerts',
      title: 'Subscription Updates (No Account)',
      desc: 'Shows local alerts when new curated videos match your subscribed channels without needing Google sign-in.',
    },
  },
  'tube-visibility': {
    id: 'tube-visibility',
    shape: 'rounded',
    group: 'tube',
    ar: {
      badge: 'تحكم سريع',
      title: 'إخفاء صفحة يوتيوب القرآن فوراً',
      desc: 'إذا فضّلت أن يظل التطبيق للقرآن والمصحف فقط، اضغط هنا لإخفاء هذا القسم ويمكنك إرجاعه لاحقاً من الإعدادات.',
    },
    en: {
      badge: 'Quick Toggle',
      title: 'Hide This Section Anytime',
      desc: 'Tap here to hide Quran Tube immediately and keep Rattil strictly focused on the Mushaf. Restore anytime in Settings.',
    },
  },
  'tube-subscribe': {
    id: 'tube-subscribe',
    shape: 'rounded',
    group: 'tube',
    ar: {
      badge: 'الاشتراك الذكي',
      title: 'اشتراك محلي بدون تسجيل دخول',
      desc: 'اشترك في أي قارئ أو قناة ليحفظ اشتراكك على جهازك ويقترح لك التطبيق التلاوات والمنشورات الأقرب لذائقتك.',
    },
    en: {
      badge: 'Local Subscribe',
      title: 'Subscribe Without Google Login',
      desc: 'Saves your favorite channels locally on your device to personalize rankings and alerts inside Subscriptions.',
    },
  },
  'tube-shorts-next': {
    id: 'tube-shorts-next',
    shape: 'rounded',
    group: 'tube',
    ar: {
      badge: 'شورتس قرآنية',
      title: 'تبديل وتقليب بين المقاطع القرآنية فقط',
      desc: 'تنتقل بالتقليب من أعلى لأسفل أو بالسهم أو تلقائياً فقط بين مقاطع القرآن والمواعظ المفلترة وتتجاوز أي محتوى غير إسلامي.',
    },
    en: {
      badge: 'Quran Shorts',
      title: 'Flip to Next Filtered Short',
      desc: 'Moves smoothly across verified Quranic and Islamic short clips via swipe, buttons, or Auto-Flip.',
    },
  },
  'tube-shorts-auto': {
    id: 'tube-shorts-auto',
    shape: 'rounded',
    group: 'tube',
    ar: {
      badge: 'تقليب تلقائي',
      title: 'تشغيل أو إيقاف التقليب التلقائي للشورتس',
      desc: 'عند تفعيله ينتقل المشغل تلقائياً إلى المقطع القرآني القصير التالي فور انتهاء المقطع الحالي دون لمس الشاشة.',
    },
    en: {
      badge: 'Auto-Flip',
      title: 'Toggle Shorts Auto-Flip',
      desc: 'When enabled, automatically advances to the next filtered Quranic Short when the current clip finishes.',
    },
  },
  'tube-publish': {
    id: 'tube-publish',
    shape: 'rounded',
    group: 'tube',
    ar: {
      badge: 'نشر إسلامي',
      title: 'نشر فيديو طويل أو شورتس أو منشور',
      desc: 'انشر تلاوتك أو درسك الديني أو منشورك الإيماني ليظهر في يوتيوب الإسلامي بعد التحقق منه تلقائياً عبر المشرف الآلي الإسلامي.',
    },
    en: {
      badge: 'Publish',
      title: 'Publish Long Video, Short, or Post',
      desc: 'Publish Quran recitations, Islamic lessons, or faith posts after automatic screening by the Islamic AI Supervisor.',
    },
  },

  // === MUSHAF ORDER & RADIO ===
  'hs-mushaf-order': {
    id: 'hs-mushaf-order',
    shape: 'rounded',
    group: 'home-settings',
    ar: {
      badge: 'نظام الصفحات',
      title: 'ترتيب الحفظ من الفاتحة أو من السور القصيرة',
      desc: 'اختر بدء ترقيم الصفحات والأجزاء من الفاتحة (١ ← ٦٠٤) أو البدء من السور القصيرة وسورة الناس بحيث تكون صفحة ١ من بدايتك.',
    },
    en: {
      badge: 'Mushaf Order',
      title: 'Start from Al-Fatiha or Short Surahs',
      desc: 'Pick standard numbering (Page 1 at Al-Fatiha) or reversed numbering starting Page 1 from An-Nas and short Surahs.',
    },
  },
  'ms-mushaf-order': {
    id: 'ms-mushaf-order',
    shape: 'rounded',
    group: 'mushaf-settings',
    ar: {
      badge: 'قسم العرض',
      title: 'ترتيب المصحف وأرقام الصفحات',
      desc: 'اختر ترقيم الصفحات والأجزاء من الفاتحة أم من السور القصيرة (الناس ١ ← الفاتحة ٦٠٤).',
    },
    en: {
      badge: 'Display',
      title: 'Mushaf Page & Juz Order',
      desc: 'Switch between standard order (Al-Fatiha page 1) or short Surahs first (An-Nas page 1).',
    },
  },
  'hs-radio-toggle': {
    id: 'hs-radio-toggle',
    shape: 'rounded',
    group: 'home-settings',
    ar: {
      badge: 'ميزة اختيارية',
      title: 'إظهار أو إخفاء قسم الراديو الإسلامي',
      desc: 'تحكم في ظهور تبويب الراديو الإسلامي في الشريط السفلي ويمكنك إخفاؤه في أي وقت.',
    },
    en: {
      badge: 'Optional Tab',
      title: 'Show or Hide Islamic Radio',
      desc: 'Enable or hide the Radio tab in the bottom navigation anytime.',
    },
  },
  'ms-radio-toggle': {
    id: 'ms-radio-toggle',
    shape: 'rounded',
    group: 'mushaf-settings',
    ar: {
      badge: 'ميزة اختيارية',
      title: 'إظهار/إخفاء تبويب الراديو',
      desc: 'أظهر أو أخفِ قسم الراديو الإسلامي بضغطة واحدة مع استمرار كافة ميزات المصحف.',
    },
    en: {
      badge: 'Optional Tab',
      title: 'Radio Tab Visibility',
      desc: 'Toggle the Islamic Radio tab on or off anytime.',
    },
  },
  'nav-radio': {
    id: 'nav-radio',
    shape: 'rounded',
    group: 'radio',
    ar: {
      badge: 'الراديو الإسلامي',
      title: 'تبويب الراديو الإسلامي الشامل',
      desc: 'استمع لإذاعات القرآن في الدول، والبث المحاكى ٢٤/٧ مع المذيع الصوتي والأذكار، وغرف القراء والبودكاست المباشرة.',
    },
    en: {
      badge: 'Islamic Radio',
      title: 'Islamic Radio Hub',
      desc: 'Tune into global Quran country stations, 24/7 simulated broadcasts, and real-user live recitation & podcast rooms.',
    },
  },
  'radio-countries': {
    id: 'radio-countries',
    shape: 'rounded',
    group: 'radio',
    ar: {
      badge: 'راديو الدول',
      title: 'إذاعات القرآن من مختلف الدول',
      desc: 'تصفح عشرات الإذاعات القرآنية المباشرة من السعودية ومصر والكويت وغيرها، مع استمرار الصوت في الخلفية عند تصفح التطبيق.',
    },
    en: {
      badge: 'World Radios',
      title: 'Global Quran Radio Stations',
      desc: 'Listen to live Quran broadcasts from Saudi Arabia, Egypt, Kuwait, and more with seamless background audio.',
    },
  },
  'radio-simulated': {
    id: 'radio-simulated',
    shape: 'rounded',
    group: 'radio',
    ar: {
      badge: 'البث المحاكى ٢٤/٧',
      title: 'إذاعة متواصلة بمذيع صوتي وأذكار',
      desc: 'بث متزامن يعمل ٢٤ ساعة ينقلك بين تلاوات القراء ووقفات الأذكار الصباحية والمسائية مع تقديم المذيع الصوتي.',
    },
    en: {
      badge: '24/7 Simulated',
      title: 'Continuous Synced Quran & Azkar Broadcast',
      desc: 'Always-on clock-synced channels blending recitations, authentic Azkar, and male announcer transitions.',
    },
  },
  'radio-community': {
    id: 'radio-community',
    shape: 'rounded',
    group: 'radio',
    ar: {
      badge: 'بث مباشر حقيقي',
      title: 'غرفة القُرّاء وبودكاست المستخدمين المباشر',
      desc: 'اجتز اختبار تلاوة سريع بالمايك لتبث بصوتك في طابور القراء، أو ادخل غرفة البودكاست للربط المباشر مع مستخدم حقيقي آخر.',
    },
    en: {
      badge: 'Real Live Rooms',
      title: 'Live Quran Readers & Podcast Duet Rooms',
      desc: 'Pass a quick mic fluency test to recite live to real listeners, or pair with another real user for guided Islamic Q&A.',
    },
  },
  'nav-adhan': {
    id: 'nav-adhan',
    shape: 'rounded',
    group: 'nav',
    ar: {
      badge: 'التنقل السفلي',
      title: 'مواقيت الصلاة والأذان',
      desc: 'اضغط هنا لمتابعة مواقيت الصلاة الخمس لأي دولة، تعديل التوقيت يدوياً، واختيار صوت المؤذن مع الإشعارات.',
    },
    en: {
      badge: 'Bottom Navigation',
      title: 'Prayer Times & Adhan',
      desc: 'Open daily prayer timings for any country, edit schedules manually, and pick global Muezzin voices.',
    },
  },
  'hs-adhan-toggle': {
    id: 'hs-adhan-toggle',
    shape: 'rounded',
    group: 'home-settings',
    ar: {
      badge: 'ميزة اختيارية',
      title: 'إظهار/إخفاء ميزة الأذان',
      desc: 'فعّل تبويب الأذان في الشريط السفلي مع تنبيهات الصلاة وإشعارات النظام، أو أخفهِ في أي وقت.',
    },
    en: {
      badge: 'Optional Tab',
      title: 'Adhan Tab Visibility',
      desc: 'Toggle the Adhan & Prayer Times tab on or off anytime.',
    },
  },
};
