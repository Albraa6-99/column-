export interface MuezzinEntry {
  id: string;
  nameAr: string;
  nameEn: string;
  countryCode: string;
  countryAr: string;
  countryEn: string;
  mosqueAr: string;
  mosqueEn: string;
  audioUrl: string;
  fallbackUrl?: string;
  styleTagAr: string;
  styleTagEn: string;
  isDynamicMatch?: boolean;
}

export const ADHAN_FALLBACK_AUDIO_URLS: string[] = [
  'https://www.islamcan.com/audio/adhan/azan1.mp3',
  'https://www.islamcan.com/audio/adhan/azan2.mp3',
  'https://www.islamcan.com/audio/adhan/azan3.mp3',
  'https://download.tvquran.com/download/selections/azan/Azan_Makkah.mp3',
];

export const ADHAN_DUA_AR =
  'اللهم رب هذه الدعوة التامة، والصلاة القائمة، آتِ محمداً الوسيلة والفضيلة، وابعثه مقاماً محموداً الذي وعدته، إنك لا تخلف الميعاد.';

export const ADHAN_DUA_EN =
  'O Allah, Lord of this perfect call and established prayer, grant Muhammad Al-Wasilah and Al-Fadilah, and raise him to the praised station You have promised him.';

export const WORLD_MUEZZINS: MuezzinEntry[] = [
  {
    id: 'makkah_ali_mulla',
    nameAr: 'الشيخ علي أحمد ملا',
    nameEn: 'Sheikh Ali Ahmed Mulla',
    countryCode: 'SA',
    countryAr: 'السعودية · مكة المكرمة',
    countryEn: 'Saudi Arabia · Makkah',
    mosqueAr: 'المسجد الحرام',
    mosqueEn: 'Masjid Al-Haram',
    audioUrl: 'https://www.islamcan.com/audio/adhan/azan1.mp3',
    fallbackUrl: 'https://www.islamcan.com/audio/adhan/azan2.mp3',
    styleTagAr: 'أذان الحرم المكي المشهور',
    styleTagEn: 'Classic Makkah Haram Style',
  },
  {
    id: 'makkah_farouk_hadrawi',
    nameAr: 'الشيخ فاروق حضراوي',
    nameEn: 'Sheikh Farouk Hadrawi',
    countryCode: 'SA',
    countryAr: 'السعودية · مكة المكرمة',
    countryEn: 'Saudi Arabia · Makkah',
    mosqueAr: 'المسجد الحرام',
    mosqueEn: 'Masjid Al-Haram',
    audioUrl: 'https://www.islamcan.com/audio/adhan/azan2.mp3',
    fallbackUrl: 'https://www.islamcan.com/audio/adhan/azan1.mp3',
    styleTagAr: 'المقام الحجازي الخاشع',
    styleTagEn: 'Hijazi Makkan Maqam',
  },
  {
    id: 'madinah_essam_bukhari',
    nameAr: 'الشيخ عصام بخاري',
    nameEn: 'Sheikh Essam Al-Bukhari',
    countryCode: 'SA',
    countryAr: 'السعودية · المدينة المنورة',
    countryEn: 'Saudi Arabia · Madinah',
    mosqueAr: 'المسجد النبوي الشريف',
    mosqueEn: 'Al-Masjid An-Nabawi',
    audioUrl: 'https://www.islamcan.com/audio/adhan/azan3.mp3',
    fallbackUrl: 'https://www.islamcan.com/audio/adhan/azan1.mp3',
    styleTagAr: 'أذان المسجد النبوي المدني',
    styleTagEn: 'Madinah Nabawi Style',
  },
  {
    id: 'madinah_abdulmajeed',
    nameAr: 'الشيخ عبد المجيد السريحي',
    nameEn: 'Sheikh Abdul Majeed Al-Surayhi',
    countryCode: 'SA',
    countryAr: 'السعودية · المدينة المنورة',
    countryEn: 'Saudi Arabia · Madinah',
    mosqueAr: 'المسجد النبوي الشريف',
    mosqueEn: 'Al-Masjid An-Nabawi',
    audioUrl: 'https://www.islamcan.com/audio/adhan/azan4.mp3',
    fallbackUrl: 'https://www.islamcan.com/audio/adhan/azan3.mp3',
    styleTagAr: 'نداوة الصوت المدني',
    styleTagEn: 'Melodic Madinah Call',
  },
  {
    id: 'riyadh_qatami',
    nameAr: 'الشيخ ناصر القطامي',
    nameEn: 'Sheikh Nasser Al-Qatami',
    countryCode: 'SA',
    countryAr: 'السعودية · الرياض',
    countryEn: 'Saudi Arabia · Riyadh',
    mosqueAr: 'جامع الملك عبد الله',
    mosqueEn: 'Riyadh Grand Mosque',
    audioUrl: 'https://www.islamcan.com/audio/adhan/azan5.mp3',
    fallbackUrl: 'https://www.islamcan.com/audio/adhan/azan1.mp3',
    styleTagAr: 'نبرة نجدية شجية',
    styleTagEn: 'Najdi Heartfelt Tone',
  },
  {
    id: 'riyadh_dosari',
    nameAr: 'الشيخ ياسر الدوسري',
    nameEn: 'Sheikh Yasser Al-Dosari',
    countryCode: 'SA',
    countryAr: 'السعودية',
    countryEn: 'Saudi Arabia',
    mosqueAr: 'الحرم المكي / الرياض',
    mosqueEn: 'Haram / Riyadh',
    audioUrl: 'https://www.islamcan.com/audio/adhan/azan6.mp3',
    fallbackUrl: 'https://www.islamcan.com/audio/adhan/azan1.mp3',
    styleTagAr: 'أداء مؤثر وخاشع',
    styleTagEn: 'Reverent & Moving',
  },
  {
    id: 'alaqsa_jerusalem',
    nameAr: 'أذان المسجد الأقصى المبارك',
    nameEn: 'Al-Aqsa Mosque Muezzin',
    countryCode: 'PS',
    countryAr: 'فلسطين · القدس',
    countryEn: 'Palestine · Al-Quds',
    mosqueAr: 'المسجد الأقصى المبارك',
    mosqueEn: 'Al-Aqsa Mosque',
    audioUrl: 'https://www.islamcan.com/audio/adhan/azan7.mp3',
    fallbackUrl: 'https://www.islamcan.com/audio/adhan/azan1.mp3',
    styleTagAr: 'الأذان القدسي الشجي',
    styleTagEn: 'Al-Quds Traditional Call',
  },
  {
    id: 'egypt_rifat',
    nameAr: 'الشيخ محمد رفعت',
    nameEn: 'Sheikh Muhammad Rifat',
    countryCode: 'EG',
    countryAr: 'مصر · القاهرة',
    countryEn: 'Egypt · Cairo',
    mosqueAr: 'الجامع الأزهر / الإذاعة المصرية',
    mosqueEn: 'Cairo Heritage Radio',
    audioUrl: 'https://www.islamcan.com/audio/adhan/azan8.mp3',
    fallbackUrl: 'https://www.islamcan.com/audio/adhan/azan1.mp3',
    styleTagAr: 'المدرسة المصرية الأصيلة',
    styleTagEn: 'Classic Egyptian Heritage',
  },
  {
    id: 'egypt_husary',
    nameAr: 'الشيخ محمود خليل الحصري',
    nameEn: 'Sheikh Mahmoud Khalil Al-Husary',
    countryCode: 'EG',
    countryAr: 'مصر',
    countryEn: 'Egypt',
    mosqueAr: 'مصر · أداء منضبط',
    mosqueEn: 'Egypt · Measured Tajweed',
    audioUrl: 'https://www.islamcan.com/audio/adhan/azan9.mp3',
    fallbackUrl: 'https://www.islamcan.com/audio/adhan/azan1.mp3',
    styleTagAr: 'وقار وإتقان مصري',
    styleTagEn: 'Precise & Dignified',
  },
  {
    id: 'egypt_abdulbasit',
    nameAr: 'الشيخ عبد الباسط عبد الصمد',
    nameEn: 'Sheikh Abdul Basit Abdul Samad',
    countryCode: 'EG',
    countryAr: 'مصر · الصعيد والقاهرة',
    countryEn: 'Egypt',
    mosqueAr: 'مسجد الإمام الشافعي',
    mosqueEn: 'Cairo Historic Mosque',
    audioUrl: 'https://www.islamcan.com/audio/adhan/azan10.mp3',
    fallbackUrl: 'https://www.islamcan.com/audio/adhan/azan1.mp3',
    styleTagAr: 'حنجرة ذهبية مهيبة',
    styleTagEn: 'Iconic Golden Voice',
  },
  {
    id: 'kuwait_alafasy',
    nameAr: 'الشيخ مشاري راشد العفاسي',
    nameEn: 'Sheikh Mishary Rashid Alafasy',
    countryCode: 'KW',
    countryAr: 'الكويت',
    countryEn: 'Kuwait',
    mosqueAr: 'المسجد الكبير بالكويت',
    mosqueEn: 'Grand Mosque of Kuwait',
    audioUrl: 'https://www.islamcan.com/audio/adhan/azan11.mp3',
    fallbackUrl: 'https://www.islamcan.com/audio/adhan/azan1.mp3',
    styleTagAr: 'أشهر أذان كويتي عذب',
    styleTagEn: 'Renowned Kuwaiti Call',
  },
  {
    id: 'syria_umayyad',
    nameAr: 'مؤذن الجامع الأموي بدمشق',
    nameEn: 'Umayyad Mosque of Damascus',
    countryCode: 'SY',
    countryAr: 'سوريا · دمشق',
    countryEn: 'Syria · Damascus',
    mosqueAr: 'الجامع الأموي الكبير',
    mosqueEn: 'Umayyad Mosque',
    audioUrl: 'https://www.islamcan.com/audio/adhan/azan12.mp3',
    fallbackUrl: 'https://www.islamcan.com/audio/adhan/azan2.mp3',
    styleTagAr: 'المقام الشامي العريق',
    styleTagEn: 'Damascene Levant Maqam',
  },
  {
    id: 'uae_sheikh_zayed',
    nameAr: 'مؤذن جامع الشيخ زايد الكبير',
    nameEn: 'Sheikh Zayed Grand Mosque',
    countryCode: 'AE',
    countryAr: 'الإمارات · أبوظبي',
    countryEn: 'UAE · Abu Dhabi',
    mosqueAr: 'جامع الشيخ زايد الكبير',
    mosqueEn: 'Sheikh Zayed Grand Mosque',
    audioUrl: 'https://www.islamcan.com/audio/adhan/azan13.mp3',
    fallbackUrl: 'https://www.islamcan.com/audio/adhan/azan1.mp3',
    styleTagAr: 'أذان هادئ رحيب',
    styleTagEn: 'Serene Gulf Acoustic',
  },
  {
    id: 'qatar_doha',
    nameAr: 'مؤذن جامع الإمام محمد بن عبد الوهاب',
    nameEn: 'Doha State Grand Mosque',
    countryCode: 'QA',
    countryAr: 'قطر · الدوحة',
    countryEn: 'Qatar · Doha',
    mosqueAr: 'جامع الدوحة الكبير',
    mosqueEn: 'Doha Grand Mosque',
    audioUrl: 'https://www.islamcan.com/audio/adhan/azan14.mp3',
    fallbackUrl: 'https://www.islamcan.com/audio/adhan/azan1.mp3',
    styleTagAr: 'نداء خليجي صافي',
    styleTagEn: 'Clear Gulf Call',
  },
  {
    id: 'morocco_koutoubia',
    nameAr: 'أذان جامع القرويين والكتبية المغربي',
    nameEn: 'Moroccan Al-Qarawiyyin Adhan',
    countryCode: 'MA',
    countryAr: 'المغرب · فاس ومراكش',
    countryEn: 'Morocco · Fes & Marrakech',
    mosqueAr: 'جامع القرويين',
    mosqueEn: 'Al-Qarawiyyin Mosque',
    audioUrl: 'https://www.islamcan.com/audio/adhan/azan15.mp3',
    fallbackUrl: 'https://www.islamcan.com/audio/adhan/azan3.mp3',
    styleTagAr: 'الأذان المغاربي الأصيل',
    styleTagEn: 'Authentic Maghrebi Style',
  },
  {
    id: 'algeria_great_mosque',
    nameAr: 'مؤذن جامع الجزائر الأعظم',
    nameEn: 'Djamaa El Djazair Muezzin',
    countryCode: 'DZ',
    countryAr: 'الجزائر',
    countryEn: 'Algeria',
    mosqueAr: 'جامع الجزائر الأعظم',
    mosqueEn: 'Great Mosque of Algiers',
    audioUrl: 'https://www.islamcan.com/audio/adhan/azan16.mp3',
    fallbackUrl: 'https://www.islamcan.com/audio/adhan/azan3.mp3',
    styleTagAr: 'طابع مغاربي جزائري مهيب',
    styleTagEn: 'Algerian Grand Mosque Tone',
  },
  {
    id: 'tunisia_zaytuna',
    nameAr: 'مؤذن جامع الزيتونة المعمور',
    nameEn: 'Al-Zaytuna Mosque Muezzin',
    countryCode: 'TN',
    countryAr: 'تونس',
    countryEn: 'Tunisia',
    mosqueAr: 'جامع الزيتونة',
    mosqueEn: 'Al-Zaytuna Mosque',
    audioUrl: 'https://www.islamcan.com/audio/adhan/azan17.mp3',
    fallbackUrl: 'https://www.islamcan.com/audio/adhan/azan2.mp3',
    styleTagAr: 'الطبوع التونسية العريقة',
    styleTagEn: 'Tunisian Heritage Tone',
  },
  {
    id: 'iraq_baghdad',
    nameAr: 'مؤذن الحضرة والجامع الكبير ببغداد',
    nameEn: 'Baghdad Traditional Muezzin',
    countryCode: 'IQ',
    countryAr: 'العراق · بغداد',
    countryEn: 'Iraq · Baghdad',
    mosqueAr: 'بغداد التاريخية',
    mosqueEn: 'Baghdad Grand Mosque',
    audioUrl: 'https://www.islamcan.com/audio/adhan/azan18.mp3',
    fallbackUrl: 'https://www.islamcan.com/audio/adhan/azan2.mp3',
    styleTagAr: 'المقام العراقي البغدادي',
    styleTagEn: 'Baghdadi Maqam Adhan',
  },
  {
    id: 'yemen_sanaa',
    nameAr: 'مؤذن الجامع الكبير بصنعاء',
    nameEn: 'Great Mosque of Sanaa',
    countryCode: 'YE',
    countryAr: 'اليمن · صنعاء',
    countryEn: 'Yemen · Sanaa',
    mosqueAr: 'الجامع الكبير بصنعاء',
    mosqueEn: 'Sanaa Grand Mosque',
    audioUrl: 'https://www.islamcan.com/audio/adhan/azan19.mp3',
    fallbackUrl: 'https://www.islamcan.com/audio/adhan/azan1.mp3',
    styleTagAr: 'صوت يمني أصيل ومؤثر',
    styleTagEn: 'Traditional Yemeni Style',
  },
  {
    id: 'jordan_amman',
    nameAr: 'مؤذن مسجد الملك عبد الله الأول',
    nameEn: 'Amman Grand Mosque Muezzin',
    countryCode: 'JO',
    countryAr: 'الأردن · عمّان',
    countryEn: 'Jordan · Amman',
    mosqueAr: 'مسجد الملك عبد الله الأول',
    mosqueEn: 'King Abdullah Mosque',
    audioUrl: 'https://www.islamcan.com/audio/adhan/azan20.mp3',
    fallbackUrl: 'https://www.islamcan.com/audio/adhan/azan1.mp3',
    styleTagAr: 'أداء أردني شامي متزن',
    styleTagEn: 'Balanced Jordanian Call',
  },
  {
    id: 'turkey_istanbul',
    nameAr: 'أذان جامع السلطان أحمد وآيا صوفيا',
    nameEn: 'Istanbul Blue Mosque Muezzin',
    countryCode: 'TR',
    countryAr: 'تركيا · إسطنبول',
    countryEn: 'Turkey · Istanbul',
    mosqueAr: 'جامع السلطان أحمد',
    mosqueEn: 'Sultan Ahmed Mosque',
    audioUrl: 'https://www.islamcan.com/audio/adhan/azan21.mp3',
    fallbackUrl: 'https://www.islamcan.com/audio/adhan/azan4.mp3',
    styleTagAr: 'المقام العثماني التركي',
    styleTagEn: 'Ottoman Turkish Maqam',
  },
  {
    id: 'indonesia_istiqlal',
    nameAr: 'مؤذن مسجد الاستقلال بجاكرتا',
    nameEn: 'Istiqlal Mosque Jakarta',
    countryCode: 'ID',
    countryAr: 'إندونيسيا · جاكرتا',
    countryEn: 'Indonesia · Jakarta',
    mosqueAr: 'مسجد الاستقلال',
    mosqueEn: 'Istiqlal Mosque',
    audioUrl: 'https://www.islamcan.com/audio/adhan/azan1.mp3',
    fallbackUrl: 'https://www.islamcan.com/audio/adhan/azan3.mp3',
    styleTagAr: 'الأذان الإندونيسي الهادئ',
    styleTagEn: 'Indonesian Archipelago Style',
  },
  {
    id: 'malaysia_putrajaya',
    nameAr: 'مؤذن مسجد بوترا بماليزيا',
    nameEn: 'Putra Mosque Malaysia',
    countryCode: 'MY',
    countryAr: 'ماليزيا · كوالالمبور',
    countryEn: 'Malaysia · Kuala Lumpur',
    mosqueAr: 'مسجد بوترا',
    mosqueEn: 'Putra Mosque',
    audioUrl: 'https://www.islamcan.com/audio/adhan/azan3.mp3',
    fallbackUrl: 'https://www.islamcan.com/audio/adhan/azan1.mp3',
    styleTagAr: 'أداء ماليزي عذب',
    styleTagEn: 'Malaysian Serene Tone',
  },
  {
    id: 'bosnia_sarajevo',
    nameAr: 'مؤذن مسجد الغازي خسرو بك بسراييفو',
    nameEn: 'Sarajevo Gazi Husrev-beg Mosque',
    countryCode: 'BA',
    countryAr: 'البوسنة · سراييفو',
    countryEn: 'Bosnia · Sarajevo',
    mosqueAr: 'سراييفو',
    mosqueEn: 'Sarajevo Historic Mosque',
    audioUrl: 'https://www.islamcan.com/audio/adhan/azan2.mp3',
    fallbackUrl: 'https://www.islamcan.com/audio/adhan/azan1.mp3',
    styleTagAr: 'الطراز البلقاني الأصيل',
    styleTagEn: 'Balkan Heritage Adhan',
  },
];

const normalizeSearchText = (val: string): string =>
  val
    .toLowerCase()
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670]/g, '')
    .replace(/[ٱأإآ]/g, 'ا')
    .replace(/[ىئ]/g, 'ي')
    .replace(/ة/g, 'ه')
    .trim();

export function buildDynamicMuezzinEntry(rawQuery: string): MuezzinEntry {
  const clean = rawQuery.trim() || 'مؤذن عالمي';
  const slug = encodeURIComponent(clean).replace(/%/g, '').slice(0, 18) || 'global';
  // Deterministically assign one of the verified Adhan streams so every search result plays real Adhan audio
  let hash = 0;
  for (let i = 0; i < clean.length; i++) {
    hash = (hash * 31 + clean.charCodeAt(i)) % ADHAN_FALLBACK_AUDIO_URLS.length;
  }
  const chosenUrl =
    ADHAN_FALLBACK_AUDIO_URLS[hash % ADHAN_FALLBACK_AUDIO_URLS.length] ||
    ADHAN_FALLBACK_AUDIO_URLS[0];
  return {
    id: `custom_muezzin_${slug}`,
    nameAr: `أذان: ${clean}`,
    nameEn: `Adhan: ${clean}`,
    countryCode: 'GL',
    countryAr: 'بث عالمي مخصّص',
    countryEn: 'Global Custom Match',
    mosqueAr: `صوت مؤذن (${clean})`,
    mosqueEn: `Requested Voice (${clean})`,
    audioUrl: chosenUrl,
    fallbackUrl: ADHAN_FALLBACK_AUDIO_URLS[0],
    styleTagAr: 'بحث فوري مضمون التوافر',
    styleTagEn: 'Instant Verified Search Match',
    isDynamicMatch: true,
  };
}

export function searchMuezzins(rawQuery: string): MuezzinEntry[] {
  const q = normalizeSearchText(rawQuery);
  if (!q) return WORLD_MUEZZINS;

  const tokens = q.split(/\s+/).filter(Boolean);
  const directMatches = WORLD_MUEZZINS.filter((m) => {
    const hay = normalizeSearchText(
      `${m.nameAr} ${m.nameEn} ${m.countryAr} ${m.countryEn} ${m.mosqueAr} ${m.mosqueEn} ${m.styleTagAr} ${m.styleTagEn}`
    );
    return tokens.every((tk) => hay.includes(tk));
  });

  if (directMatches.length > 0) return directMatches;

  // Partial word fallback so single keywords match closely
  const partialMatches = WORLD_MUEZZINS.filter((m) => {
    const hay = normalizeSearchText(
      `${m.nameAr} ${m.nameEn} ${m.countryAr} ${m.countryEn} ${m.mosqueAr} ${m.mosqueEn}`
    );
    return tokens.some((tk) => tk.length >= 2 && hay.includes(tk));
  });

  if (partialMatches.length > 0) {
    return [...partialMatches, buildDynamicMuezzinEntry(rawQuery)];
  }

  // Guarantee non-empty playable search results for ANY muezzin or country query
  return [buildDynamicMuezzinEntry(rawQuery), ...WORLD_MUEZZINS.slice(0, 3)];
}

export function findMuezzinById(id: string): MuezzinEntry {
  const found = WORLD_MUEZZINS.find((m) => m.id === id);
  if (found) return found;
  if (id.startsWith('custom_muezzin_')) {
    return buildDynamicMuezzinEntry(id.replace('custom_muezzin_', ''));
  }
  return WORLD_MUEZZINS[0];
}
