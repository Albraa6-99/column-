import { TafsirBook } from '../types';
import { safeStorage } from '../lib/safeStorage';
import { stripTashkeel } from '../lib/quranUtils';
import { get, set } from 'idb-keyval';

export const builtInTafsirs: TafsirBook[] = [
  {
    id: 'ar-tafseer-al-saddi',
    slug: 'ar-tafseer-al-saddi',
    nameAr: 'تفسير السعدي (تيسير الكريم الرحمن)',
    nameEn: 'Tafsir Al-Sa’di',
    authorAr: 'الشيخ عبد الرحمن بن ناصر السعدي',
    authorEn: 'Sheikh Abdur-Rahman Al-Sa’di',
    language: 'ar',
    source: 'spa5k',
  },
  {
    id: 'ar-tafsir-muyassar',
    slug: 'ar-tafsir-muyassar',
    nameAr: 'التفسير الميسّر',
    nameEn: 'Al-Tafsir Al-Muyassar',
    authorAr: 'مجمع الملك فهد لطباعة المصحف الشريف',
    authorEn: 'King Fahad Quran Complex',
    language: 'ar',
    source: 'spa5k',
  },
  {
    id: 'ar-tafsir-ibn-kathir',
    slug: 'ar-tafsir-ibn-kathir',
    nameAr: 'تفسير ابن كثير',
    nameEn: 'Tafsir Ibn Kathir',
    authorAr: 'الحافظ عماد الدين بن كثير',
    authorEn: 'Hafiz Ibn Kathir',
    language: 'ar',
    source: 'spa5k',
  },
  {
    id: 'ar-tafsir-al-tabari',
    slug: 'ar-tafsir-al-tabari',
    nameAr: 'تفسير الطبري (جامع البيان)',
    nameEn: 'Tafsir Al-Tabari',
    authorAr: 'الإمام محمد بن جرير الطبري',
    authorEn: 'Imam Al-Tabari',
    language: 'ar',
    source: 'spa5k',
  },
  {
    id: 'ar-tafseer-al-qurtubi',
    slug: 'ar-tafseer-al-qurtubi',
    nameAr: 'تفسير القرطبي (الجامع لأحكام القرآن)',
    nameEn: 'Tafsir Al-Qurtubi',
    authorAr: 'الإمام أبو عبد الله القرطبي',
    authorEn: 'Imam Al-Qurtubi',
    language: 'ar',
    source: 'spa5k',
  },
  {
    id: 'ar-tafsir-al-baghawi',
    slug: 'ar-tafsir-al-baghawi',
    nameAr: 'تفسير البغوي (معالم التنزيل)',
    nameEn: 'Tafsir Al-Baghawi',
    authorAr: 'الإمام الحسين بن مسعود البغوي',
    authorEn: 'Imam Al-Baghawi',
    language: 'ar',
    source: 'spa5k',
  },
  {
    id: 'ar-tafsir-al-jalalayn',
    slug: 'ar-tafsir-al-jalalayn',
    nameAr: 'تفسير الجلالين',
    nameEn: 'Tafsir Al-Jalalayn',
    authorAr: 'جلال الدين المحلي وجلال الدين السيوطي',
    authorEn: 'Al-Mahalli & Al-Suyuti',
    language: 'ar',
    source: 'spa5k',
  },
  {
    id: 'ar-tafsir-al-wasit',
    slug: 'ar-tafsir-al-wasit',
    nameAr: 'التفسير الوسيط للقرآن الكريم',
    nameEn: 'Al-Tafsir Al-Wasit (Tantawi)',
    authorAr: 'د. محمد سيد طنطاوي',
    authorEn: 'Dr. Muhammad Sayyid Tantawi',
    language: 'ar',
    source: 'spa5k',
  },
  {
    id: 'tafsir-ibn-uthaymeen',
    slug: 'tafsir-ibn-uthaymeen',
    nameAr: 'تفسير القرآن الكريم لابن عثيمين',
    nameEn: 'Tafsir Ibn Uthaymeen',
    authorAr: 'الشيخ محمد بن صالح العثيمين',
    authorEn: 'Sheikh Ibn Uthaymeen',
    language: 'ar',
    source: 'spa5k',
  },
  {
    id: 'adwa-al-bayan',
    slug: 'adwa-al-bayan',
    nameAr: 'أضواء البيان في إيضاح القرآن بالقرآن',
    nameEn: 'Adwa Al-Bayan',
    authorAr: 'الشيخ محمد الأمين الشنقيطي',
    authorEn: 'Sheikh Al-Shanqiti',
    language: 'ar',
    source: 'spa5k',
  },
  {
    id: 'fath-al-qadir-al-shawkani',
    slug: 'fath-al-qadir-al-shawkani',
    nameAr: 'فتح القدير للشوكاني',
    nameEn: 'Fath Al-Qadir (Al-Shawkani)',
    authorAr: 'الإمام محمد بن علي الشوكاني',
    authorEn: 'Imam Al-Shawkani',
    language: 'ar',
    source: 'spa5k',
  },
  {
    id: 'en-tafisr-ibn-kathir',
    slug: 'en-tafisr-ibn-kathir',
    nameAr: 'تفسير ابن كثير (بالإنجليزية)',
    nameEn: 'Tafsir Ibn Kathir (English)',
    authorAr: 'الحافظ ابن كثير',
    authorEn: 'Hafiz Ibn Kathir',
    language: 'en',
    source: 'spa5k',
  },
];

// Full Arabic/English metadata registry for all 40+ classical & modern tafsir books
// discovered when searching globally so no book or scholar is ever missed!
const KNOWN_TAFSIR_LOCALIZATION: Record<
  string,
  { nameAr: string; nameEn: string; authorAr: string; authorEn: string }
> = {
  'ar-tafseer-tanwir-al-miqbas': {
    nameAr: 'تنوير المقباس من تفسير ابن عباس',
    nameEn: 'Tanwir Al-Miqbas (Ibn Abbas)',
    authorAr: 'عبد الله بن عباس / الفيروزآبادي',
    authorEn: 'Ibn Abbas / Al-Firuzabadi',
  },
  'al-muharrar-al-wajiz-ibn-atiyyah': {
    nameAr: 'المحرر الوجيز في تفسير الكتاب العزيز',
    nameEn: 'Al-Muharrar Al-Wajiz (Ibn Atiyyah)',
    authorAr: 'الإمام ابن عطية الأندلسي',
    authorEn: 'Ibn Atiyyah Al-Andalusi',
  },
  'al-basit': {
    nameAr: 'التفسير البسيط للواحدي',
    nameEn: 'Al-Basit (Al-Wahidi)',
    authorAr: 'الإمام أبو الحسن الواحدي',
    authorEn: 'Imam Al-Wahidi',
  },
  'al-wajiz-wahidi': {
    nameAr: 'الوجيز في تفسير الكتاب العزيز',
    nameEn: 'Al-Wajiz (Al-Wahidi)',
    authorAr: 'الإمام أبو الحسن الواحدي',
    authorEn: 'Imam Al-Wahidi',
  },
  'alrab-al-quran-li-da-as': {
    nameAr: 'إعراب القرآن وبيانه للدعاس',
    nameEn: 'I’rab Al-Quran (Al-Da’as)',
    authorAr: 'أحمد عبيد الدعاس',
    authorEn: 'Ahmad Al-Da’as',
  },
  'tafsir-al-nasafi': {
    nameAr: 'تفسير النسفي (مدارك التنزيل)',
    nameEn: 'Tafsir Al-Nasafi',
    authorAr: 'الإمام أبو البركات النسفي',
    authorEn: 'Imam Al-Nasafi',
  },
  'al-muyassar-fi-al-gharib': {
    nameAr: 'الميسّر في غريب القرآن الكريم',
    nameEn: 'Al-Muyassar fi Gharib Al-Quran',
    authorAr: 'مركز الدراسات والمعلومات القرآنية',
    authorEn: 'Quranic Studies Center',
  },
  'al-lubab-fi-ulum-al-kitab': {
    nameAr: 'اللباب في علوم الكتاب لابن عادل',
    nameEn: 'Al-Lubab fi Ulum Al-Kitab',
    authorAr: 'أبو حفص سراج الدين ابن عادل الحنبلي',
    authorEn: 'Ibn Adil Al-Hanbali',
  },
  'tafsir-al-baydawi': {
    nameAr: 'تفسير البيضاوي (أنوار التنزيل)',
    nameEn: 'Tafsir Al-Baydawi',
    authorAr: 'القاضي ناصر الدين البيضاوي',
    authorEn: 'Qadi Al-Baydawi',
  },
  'al-jadwal-fi-i-rab-al-quran': {
    nameAr: 'الجدول في إعراب القرآن وصرفه',
    nameEn: 'Al-Jadwal fi I’rab Al-Quran',
    authorAr: 'محمود بن عبد الرحيم صافي',
    authorEn: 'Mahmud Safi',
  },
  'tafsir-al-razi': {
    nameAr: 'التفسير الكبير للرازي (مفاتيح الغيب)',
    nameEn: 'Tafsir Al-Razi (Mafatih Al-Ghayb)',
    authorAr: 'الإمام فخر الدين الرازي',
    authorEn: 'Imam Fakhr Al-Din Al-Razi',
  },
  'tafsir-ibn-juzay': {
    nameAr: 'التسهيل لعلوم التنزيل لابن جزي',
    nameEn: 'Tafsir Ibn Juzay',
    authorAr: 'الإمام محمد بن أحمد ابن جزي الكلبي',
    authorEn: 'Imam Ibn Juzay Al-Kalbi',
  },
  'mawsoo-at-al-tafsir-al-ma-thoor': {
    nameAr: 'موسوعة التفسير المأثور',
    nameEn: 'Encyclopedia of Al-Tafsir Al-Ma’thur',
    authorAr: 'مركز الدراسات والمعلومات القرآنية',
    authorEn: 'Quranic Studies Center',
  },
  'tahlil-kalimat-al-qur-an': {
    nameAr: 'معاني وتحليل كلمات القرآن',
    nameEn: 'Quran Word Analysis',
    authorAr: 'معجم ألفاظ القرآن',
    authorEn: 'Quranic Lexicon',
  },
  'tafsir-makhi': {
    nameAr: 'الوسيط في تفسير القرآن لمكي بن أبي طالب',
    nameEn: 'Tafsir Makki ibn Abi Talib (Al-Hidayah)',
    authorAr: 'الإمام مكي بن أبي طالب القيسي',
    authorEn: 'Imam Makki ibn Abi Talib',
  },
  'mahasin-al-ta-wil-al-qasimi': {
    nameAr: 'محاسن التأويل للقاسمي',
    nameEn: 'Mahasin Al-Ta’wil (Al-Qasimi)',
    authorAr: 'الشيخ جمال الدين القاسمي',
    authorEn: 'Jamal Al-Din Al-Qasimi',
  },
  'tafsir-al-sam-ani': {
    nameAr: 'تفسير السمعاني',
    nameEn: 'Tafsir Al-Sam’ani',
    authorAr: 'الإمام أبو المظفر السمعاني',
    authorEn: 'Imam Al-Sam’ani',
  },
  'al-bahr-al-muhit': {
    nameAr: 'البحر المحيط لأبي حيان الأندلسي',
    nameEn: 'Al-Bahr Al-Muhit (Abu Hayyan)',
    authorAr: 'الإمام أبو حيان الأندلسي',
    authorEn: 'Abu Hayyan Al-Andalusi',
  },
  'ar-tafsir-al-tha-alibi': {
    nameAr: 'الجواهر الحسان للثعالبي',
    nameEn: 'Tafsir Al-Tha’alibi',
    authorAr: 'عبد الرحمن الثعالبي',
    authorEn: 'Imam Al-Tha’alibi',
  },
  'ar-tafsir-al-tha-alibi-527': {
    nameAr: 'الكشف والبيان للثعلبي',
    nameEn: 'Tafsir Al-Tha’labi',
    authorAr: 'الإمام أبو إسحاق الثعلبي',
    authorEn: 'Imam Al-Tha’labi',
  },
  'tafsir-ibn-al-jawzi': {
    nameAr: 'زاد المسير في علم التفسير لابن الجوزي',
    nameEn: 'Zad Al-Masir (Ibn Al-Jawzi)',
    authorAr: 'الإمام ابن الجوزي',
    authorEn: 'Imam Ibn Al-Jawzi',
  },
  'tafsir-ibn-al-qayyim': {
    nameAr: 'التفسير القيم لابن قيم الجوزية',
    nameEn: 'Tafsir Ibn Al-Qayyim',
    authorAr: 'الإمام ابن قيم الجوزية',
    authorEn: 'Imam Ibn Al-Qayyim',
  },
  'al-durr-al-manthur': {
    nameAr: 'الدر المنثور في التفسير بالمأثور للسيوطي',
    nameEn: 'Al-Durr Al-Manthur (Al-Suyuti)',
    authorAr: 'الإمام جلال الدين السيوطي',
    authorEn: 'Imam Al-Suyuti',
  },
  'jamia-al-bayan-aliji': {
    nameAr: 'جامع البيان في تفسير القرآن للإيجي',
    nameEn: 'Jami Al-Bayan (Al-Iji)',
    authorAr: 'محمد بن عبد الرحمن الإيجي',
    authorEn: 'Imam Al-Iji',
  },
  'tafsir-al-samarqandi': {
    nameAr: 'بحر العلوم للسمرقندي',
    nameEn: 'Bahr Al-Ulum (Al-Samarqandi)',
    authorAr: 'الإمام أبو الليث السمرقندي',
    authorEn: 'Imam Al-Samarqandi',
  },
  'tafsir-ibn-abi-hatim': {
    nameAr: 'تفسير القرآن العظيم لابن أبي حاتم',
    nameEn: 'Tafsir Ibn Abi Hatim',
    authorAr: 'الإمام ابن أبي حاتم الرازي',
    authorEn: 'Ibn Abi Hatim Al-Razi',
  },
  'tafsir-al-alusi': {
    nameAr: 'روح المعاني للآلوسي',
    nameEn: 'Ruh Al-Ma’ani (Al-Alusi)',
    authorAr: 'العلامة شهاب الدين الآلوسي',
    authorEn: 'Imam Al-Alusi',
  },
  'al-dur-al-masun-lil-samin-al-halabi': {
    nameAr: 'الدر المصون في علوم الكتاب المكنون',
    nameEn: 'Al-Durr Al-Masun (Al-Samin Al-Halabi)',
    authorAr: 'السمين الحلبي',
    authorEn: 'Al-Samin Al-Halabi',
  },
  'tadabbur-wa-amal': {
    nameAr: 'المصحف وتفسير تدبّر وعمل',
    nameEn: 'Tadabbur wa Amal',
    authorAr: 'مركز المنهاج للتدبر',
    authorEn: 'Al-Minhaj Center',
  },
  'fath-al-bayan-li-al-qanuji': {
    nameAr: 'فتح البيان في مقاصد القرآن للقنوجي',
    nameEn: 'Fath Al-Bayan (Al-Qinnawji)',
    authorAr: 'صديق حسن خان القنوجي',
    authorEn: 'Siddiqi Hasan Khan',
  },
  'tafsir-abi-al-su-ood': {
    nameAr: 'إرشاد العقل السليم لأبي السعود',
    nameEn: 'Tafsir Abi Al-Su’ud',
    authorAr: 'أبو السعود العمادي',
    authorEn: 'Abu Al-Su’ud Al-Imadi',
  },
  'tafsir-al-mawardi': {
    nameAr: 'النكت والعيون للماوردي',
    nameEn: 'Al-Nukat wal-Uyun (Al-Mawardi)',
    authorAr: 'الإمام أبو الحسن الماوردي',
    authorEn: 'Imam Al-Mawardi',
  },
  'al-kashshaf-al-zamakhshari': {
    nameAr: 'الكشاف عن حقائق غوامض التنزيل للزمخشري',
    nameEn: 'Al-Kashshaf (Al-Zamakhshari)',
    authorAr: 'الإمام محمود بن عمر الزمخشري',
    authorEn: 'Imam Al-Zamakhshari',
  },
  'ar-tafsir-al-jami-al-wajiz': {
    nameAr: 'التفسير الجامع الوجيز',
    nameEn: 'Tafsir Al-Jami Al-Wajiz',
    authorAr: 'د. أيمن فاتح العامر',
    authorEn: 'Dr. Ayman Al-Amer',
  },
  'en-tafsir-maarif-ul-quran': {
    nameAr: 'معارف القرآن (بالإنجليزية)',
    nameEn: 'Maarif-ul-Quran (English)',
    authorAr: 'المفتي محمد شفيع',
    authorEn: 'Mufti Muhammad Shafi',
  },
  'tazkirul-quran-en': {
    nameAr: 'تذكير القرآن (بالإنجليزية)',
    nameEn: 'Tazkirul Quran (English)',
    authorAr: 'وحيد الدين خان',
    authorEn: 'Maulana Wahiduddin Khan',
  },
  'tafsir-al-jalalayn': {
    nameAr: 'تفسير الجلالين (بالإنجليزية)',
    nameEn: 'Tafsir Al-Jalalayn (English)',
    authorAr: 'المحلي والسيوطي',
    authorEn: 'Al-Mahalli & Al-Suyuti',
  },
};

const CUSTOM_TAFSIRS_KEY = 'rattil_custom_tafsirs_v1';
const GLOBAL_TAFSIR_CATALOG_IDB_KEY = 'rattil_global_tafsirs_catalog_v1';

export const loadSavedCustomTafsirs = (): TafsirBook[] => {
  try {
    const raw = safeStorage.getItem(CUSTOM_TAFSIRS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const getAllTafsirs = (): TafsirBook[] => {
  const custom = loadSavedCustomTafsirs();
  const seen = new Set(builtInTafsirs.map((t) => t.id));
  return [...builtInTafsirs, ...custom.filter((c) => !seen.has(c.id))];
};

export const saveCustomTafsir = (item: TafsirBook): TafsirBook[] => {
  const existing = loadSavedCustomTafsirs();
  if (!builtInTafsirs.some((b) => b.id === item.id) && !existing.some((e) => e.id === item.id)) {
    const next = [...existing, { ...item, isCustom: true }];
    safeStorage.setItem(CUSTOM_TAFSIRS_KEY, JSON.stringify(next));
  }
  return getAllTafsirs();
};

export const removeCustomTafsir = (tafsirId: string): TafsirBook[] => {
  const next = loadSavedCustomTafsirs().filter((t) => t.id !== tafsirId);
  safeStorage.setItem(CUSTOM_TAFSIRS_KEY, JSON.stringify(next));
  return getAllTafsirs();
};

export const getTafsirById = (id: string, pool?: TafsirBook[]): TafsirBook => {
  const list = pool || getAllTafsirs();
  return list.find((t) => t.id === id) || builtInTafsirs[0];
};

const normalizeTafsirQuery = (raw: string): string => {
  return stripTashkeel(raw)
    .toLowerCase()
    .replace(/[^\u0600-\u06FFa-z0-9\s]/g, ' ')
    .replace(/\bتفسير\b/g, ' ')
    .replace(/\bكتاب\b/g, ' ')
    .replace(/\btafsir\b/g, ' ')
    .replace(/\btafseer\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

export const scoreTafsirMatch = (book: TafsirBook, rawQuery: string): number => {
  const normQ = normalizeTafsirQuery(rawQuery);
  if (!normQ) return 1;

  const haystack = stripTashkeel(
    `${book.nameAr} ${book.nameEn} ${book.authorAr} ${book.authorEn} ${book.slug}`
  ).toLowerCase();

  if (haystack.includes(normQ)) return 150;

  const tokens = normQ.split(' ').filter(Boolean);
  if (tokens.length === 0) return 1;

  let hits = 0;
  for (const tok of tokens) {
    const bare = tok.length > 3 && tok.startsWith('ال') ? tok.slice(2) : tok;
    if (haystack.includes(tok) || (bare.length >= 2 && haystack.includes(bare))) {
      hits += 1;
    } else {
      return 0;
    }
  }
  return 60 + hits * 20;
};

let memoryGlobalTafsirs: TafsirBook[] | null = null;
let tafsirCatalogPromise: Promise<TafsirBook[]> | null = null;

export const preloadGlobalTafsirCatalog = async (): Promise<TafsirBook[]> => {
  if (memoryGlobalTafsirs && memoryGlobalTafsirs.length > 0) {
    return memoryGlobalTafsirs;
  }

  try {
    const cached = await get<TafsirBook[]>(GLOBAL_TAFSIR_CATALOG_IDB_KEY);
    if (Array.isArray(cached) && cached.length > 10) {
      memoryGlobalTafsirs = cached;
      return cached;
    }
  } catch {
    // ignore idb errors
  }

  if (tafsirCatalogPromise) return tafsirCatalogPromise;

  tafsirCatalogPromise = (async () => {
    const collected: TafsirBook[] = [];
    const seenIds = new Set<string>();

    // Populate known localization library immediately
    for (const [slug, meta] of Object.entries(KNOWN_TAFSIR_LOCALIZATION)) {
      if (!seenIds.has(slug)) {
        seenIds.add(slug);
        collected.push({
          id: slug,
          slug,
          nameAr: meta.nameAr,
          nameEn: meta.nameEn,
          authorAr: meta.authorAr,
          authorEn: meta.authorEn,
          language: slug.includes('-en') || slug.startsWith('en-') ? 'en' : 'ar',
          source: 'spa5k',
          isCustom: true,
        });
      }
    }

    try {
      const [spaRes, alqRes] = await Promise.all([
        fetch('https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/tafsir/editions.json')
          .then((r) => (r.ok ? r.json() : []))
          .catch(() => []),
        fetch('https://api.alquran.cloud/v1/edition?type=tafsir')
          .then((r) => (r.ok ? r.json() : { data: [] }))
          .catch(() => ({ data: [] })),
      ]);

      if (Array.isArray(spaRes)) {
        for (const item of spaRes) {
          const slug = String(item?.slug || '').trim();
          if (!slug) continue;
          const langRaw = String(item?.language_name || '').toLowerCase();
          if (langRaw !== 'arabic' && langRaw !== 'english') continue;
          if (seenIds.has(slug)) continue;
          seenIds.add(slug);
          const loc = KNOWN_TAFSIR_LOCALIZATION[slug];
          collected.push({
            id: slug,
            slug,
            nameAr: loc?.nameAr || String(item.name || slug),
            nameEn: loc?.nameEn || String(item.name || slug),
            authorAr: loc?.authorAr || String(item.author_name || item.name || ''),
            authorEn: loc?.authorEn || String(item.author_name || item.name || ''),
            language: langRaw === 'english' ? 'en' : 'ar',
            source: 'spa5k',
            isCustom: true,
          });
        }
      }

      const alqList = Array.isArray(alqRes?.data) ? alqRes.data : [];
      for (const ed of alqList) {
        const id = `alq:${String(ed?.identifier || '')}`;
        if (!ed?.identifier || seenIds.has(id)) continue;
        seenIds.add(id);
        collected.push({
          id,
          slug: String(ed.identifier),
          nameAr: String(ed.name || ed.englishName),
          nameEn: String(ed.englishName || ed.name),
          authorAr: String(ed.englishName || ed.name),
          authorEn: String(ed.englishName || ed.name),
          language: ed.language === 'en' ? 'en' : 'ar',
          source: 'alquran',
          isCustom: true,
        });
      }
    } catch {
      // keep pre-populated registry
    }

    memoryGlobalTafsirs = collected;
    try {
      await set(GLOBAL_TAFSIR_CATALOG_IDB_KEY, collected);
    } catch {
      // ignore idb errors
    }
    tafsirCatalogPromise = null;
    return collected;
  })();

  return tafsirCatalogPromise;
};

export const fetchGlobalTafsirMatches = async (rawQuery: string): Promise<TafsirBook[]> => {
  const q = rawQuery.trim();
  if (q.length < 2) return [];
  const catalog = await preloadGlobalTafsirCatalog();
  return catalog
    .map((book) => ({ book, score: scoreTafsirMatch(book, q) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.book)
    .slice(0, 24);
};

// Clean manuscript footnotes & HTML tags from classical Tafsir editions
const cleanTafsirRawText = (raw: string): string => {
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/\[\[[\s\S]*?\]\]/g, '') // remove manuscript variant footnotes like [[في أ: "..."]]
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
};

// Authentic Concise Exegesis derived directly from the SAME selected Tafsir book
export const buildConciseTafsir = (fullText: string): string => {
  const cleaned = cleanTafsirRawText(fullText);
  if (!cleaned) return '';

  // Split into meaningful clauses/sentences
  const sentences = cleaned
    .split(/(?<=[.!؟])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 12);

  if (sentences.length <= 2 && cleaned.length <= 360) {
    return cleaned;
  }

  // Filter out introductory Hadith chains / isnad lines when direct explanation follows
  const directMeanings = sentences.filter((s) => {
    if (/^(حدثنا|أخبرنا|حدثني|قال حدثنا|وروى|في [أب]:)/.test(s) && s.length < 180) {
      return false;
    }
    return true;
  });

  const pool = directMeanings.length > 0 ? directMeanings : sentences;

  // Prefer sentences containing direct exegetical markers (أي:, يعني, يقول تعالى, قوله)
  const sortedPriority = [
    ...pool.filter((s) => /(أي:|يعني|المعنى|قوله|يقول تعالى|معناه|\{[^}]+\})/.test(s)),
    ...pool.filter((s) => !/(أي:|يعني|المعنى|قوله|يقول تعالى|معناه|\{[^}]+\})/.test(s)),
  ];

  // Deduplicate keeping natural order where helpful, capping around ~380 chars
  const selected: string[] = [];
  const seen = new Set<string>();
  let totalChars = 0;

  for (const s of sortedPriority) {
    if (seen.has(s)) continue;
    seen.add(s);
    if (selected.length >= 4 || (selected.length >= 1 && totalChars + s.length > 420)) {
      break;
    }
    selected.push(s);
    totalChars += s.length;
  }

  if (selected.length === 0) {
    return cleaned.slice(0, 380).trim() + (cleaned.length > 380 ? '…' : '');
  }

  const joined = selected.join(' ');
  return joined.length < cleaned.length ? joined : cleaned;
};

export interface AyahTafsirResult {
  book: TafsirBook;
  fullText: string;
  conciseText: string;
  englishTranslation?: string;
}

export const fetchAyahTafsir = async (
  book: TafsirBook,
  surahNumber: number,
  ayahNumberInSurah: number
): Promise<AyahTafsirResult | null> => {
  const cacheKey = `rattil_tafsir_v1:${book.id}:${surahNumber}:${ayahNumberInSurah}`;
  try {
    const cached = await get<AyahTafsirResult>(cacheKey);
    if (cached && cached.fullText) {
      return cached;
    }
  } catch {
    // ignore idb errors
  }

  let rawText = '';
  let englishTranslation = '';

  try {
    if (book.source === 'alquran') {
      const res = await fetch(
        `https://api.alquran.cloud/v1/ayah/${surahNumber}:${ayahNumberInSurah}/editions/${book.slug},en.sahih`
      );
      if (res.ok) {
        const json = await res.json();
        const eds = Array.isArray(json?.data) ? json.data : [];
        rawText = String(eds[0]?.text || '');
        englishTranslation = String(eds[1]?.text || '');
      }
    } else {
      const [tafsirRes, enRes] = await Promise.all([
        fetch(
          `https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/tafsir/${book.slug}/${surahNumber}/${ayahNumberInSurah}.json`
        )
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        fetch(
          `https://api.alquran.cloud/v1/ayah/${surahNumber}:${ayahNumberInSurah}/en.sahih`
        )
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ]);

      rawText = String(tafsirRes?.text || '');
      englishTranslation = String(enRes?.data?.text || '');

      // Reliable fallback if an edition doesn't have an entry for a verse
      if (!rawText) {
        const fallbackMap: Record<string, string> = {
          'ar-tafsir-muyassar': 'ar.muyassar',
          'ar-tafsir-al-jalalayn': 'ar.jalalayn',
          'ar-tafseer-al-qurtubi': 'ar.qurtubi',
          'ar-tafsir-al-baghawi': 'ar.baghawi',
          'ar-tafsir-al-wasit': 'ar.waseet',
          'ar-tafseer-tanwir-al-miqbas': 'ar.miqbas',
        };
        const fbEd = fallbackMap[book.slug];
        if (fbEd) {
          const fbRes = await fetch(
            `https://api.alquran.cloud/v1/ayah/${surahNumber}:${ayahNumberInSurah}/${fbEd}`
          );
          if (fbRes.ok) {
            const fbJson = await fbRes.json();
            rawText = String(fbJson?.data?.text || '');
          }
        }
      }
    }
  } catch {
    return null;
  }

  const fullText = cleanTafsirRawText(rawText);
  if (!fullText) return null;

  const conciseText = buildConciseTafsir(fullText);
  const result: AyahTafsirResult = {
    book,
    fullText,
    conciseText,
    englishTranslation: englishTranslation.trim() || undefined,
  };

  try {
    await set(cacheKey, result);
  } catch {
    // ignore idb errors
  }

  return result;
};
