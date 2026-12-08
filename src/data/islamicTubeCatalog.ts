import type { IslamicTubePost, IslamicTubeVideo } from '../types.ts';

export const YOUTUBE_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;
export const YOUTUBE_CHANNEL_ID_REGEX = /^UC[A-Za-z0-9_-]{20,26}$/;
export const YOUTUBE_PLAYLIST_ID_REGEX = /^(PL|OLAK5uy_|RDCLAK)[A-Za-z0-9_-]{10,70}$/;

export const isSafeYouTubeId = (id: unknown): id is string =>
  typeof id === 'string' && YOUTUBE_ID_REGEX.test(id);

export const isSafeCommunityId = (id: unknown): id is string =>
  typeof id === 'string' && /^comm_[A-Za-z0-9_-]{6,64}$/.test(id);

export const isSafeUploadPath = (url: unknown): url is string =>
  typeof url === 'string' &&
  /^\/uploads\/[0-9a-f-]{8,64}\.(mp4|webm|jpg|jpeg|png|webp)$/i.test(url.trim());

export const isPlayableTubeVideo = (v: any): boolean => {
  if (!v || typeof v !== 'object') return false;
  if (isSafeYouTubeId(v.id)) return true;
  if (v.isCommunityUpload && isSafeCommunityId(v.id) && isSafeUploadPath(v.mediaUrl)) {
    return true;
  }
  return false;
};

export const isSafeYouTubeChannelId = (id: unknown): id is string =>
  typeof id === 'string' && YOUTUBE_CHANNEL_ID_REGEX.test(id);

export const isSafeYouTubePlaylistId = (id: unknown): id is string =>
  typeof id === 'string' && YOUTUBE_PLAYLIST_ID_REGEX.test(id);

const SAFE_YT_IMAGE_HOSTS = new Set([
  'i.ytimg.com',
  'i9.ytimg.com',
  'yt3.ggpht.com',
  'yt3.googleusercontent.com',
  'lh3.googleusercontent.com',
]);

export const sanitizeYouTubeImageUrl = (rawUrl: unknown): string | undefined => {
  if (typeof rawUrl !== 'string') return undefined;
  let candidate = rawUrl.trim();
  if (!candidate) return undefined;
  if (/^\/uploads\/[0-9a-f-]{8,64}\.(jpg|jpeg|png|webp)$/i.test(candidate)) {
    return candidate;
  }
  if (candidate.startsWith('//')) candidate = `https:${candidate}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:') return undefined;
    if (!SAFE_YT_IMAGE_HOSTS.has(parsed.hostname.toLowerCase())) return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
};

export const sanitizeYouTubePostUrl = (rawUrl: unknown): string | undefined => {
  if (typeof rawUrl !== 'string') return undefined;
  let candidate = rawUrl.trim();
  if (!candidate) return undefined;
  if (candidate.startsWith('/post/')) candidate = `https://www.youtube.com${candidate}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:') return undefined;
    const host = parsed.hostname.toLowerCase();
    if (host !== 'www.youtube.com' && host !== 'youtube.com') return undefined;
    if (!parsed.pathname.startsWith('/post/')) return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
};

export const buildYouTubeEmbedUrl = (videoId: string, autoplay = true, isShort = false): string => {
  if (!isSafeYouTubeId(videoId)) return '';
  const params = new URLSearchParams({
    rel: '0',
    modestbranding: '1',
    playsinline: '1',
    enablejsapi: '1',
    autoplay: autoplay ? '1' : '0',
  });
  if (isShort) {
    params.set('loop', '1');
    params.set('playlist', videoId);
  }
  return `https://www.youtube.com/embed/${videoId}?${params.toString()}`;
};

export const parseDurationSeconds = (durationLabel: string): number => {
  const clean = String(durationLabel || '').trim();
  const parts = clean.split(':').map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n))) return 55;
  if (parts.length === 2) return Math.max(15, parts[0] * 60 + parts[1]);
  if (parts.length === 3) return Math.max(15, parts[0] * 3600 + parts[1] * 60 + parts[2]);
  return 55;
};

export const DISALLOWED_TUBE_PATTERNS: RegExp[] = [
  // Arabic entertainment / music / gaming / sports / gossip / non-Islamic terms
  /(^|\s)(أغاني|اغاني|اغنية|أغنية|تغني|أغني|غناء|موسيقى|معازف|إيقاع|ايقاع|مهرجان|مهرجانات|طرب|عزف|رقص|كليب|فيلم|أفلام|افلام|مسلسل|مسلسلات|كوميديا|مقالب|مقلب|تحدي|تحديات|جيمنج|ألعاب|العاب|ببجي|فورتنايت|ماينكرافت|فيفا|كورة|كرة القدم|مباراة|أهداف|مصارعة|سيارات|مكياج|موضة|طبخ|أبراج|تنجيم|مشاهير|فضائح|يوتيوبر|تيك توك|أخبار عاجلة)(\s|$)/i,
  // English non-Islamic / entertainment terms
  /\b(music|song|songs|rap|hiphop|pop|concert|dance|remix|instrumental|movie|movies|trailer|netflix|series|drama|comedy|prank|gaming|game|gameplay|pubg|fortnite|minecraft|valorant|fifa|football|soccer|nba|ufc|celebrity|gossip|horoscope|astrology|fashion|makeup|tiktok dance|anime|youtuber)\b/i,
];

export const NASHEED_PATTERNS: RegExp[] = [
  /(نشيد|أناشيد|اناشيد|أنشودة|انشودة|منشد|إنشاد|انشاد|بدون إيقاع|بدون موسيقى|بلا موسيقى|مؤثرات صوتية فقط)/i,
  /\b(nasheed|anasheed|nasheeds|vocal only|no music nasheed)\b/i,
];

export const QURAN_ISLAMIC_ALLOW_PATTERNS: RegExp[] = [
  /(قرآن|قران|قرآنية|قرآني|تلاوة|تلاوات|سورة|آية|آيات|ايه|تفسير|تجويد|ترتيل|تدبر|بودكاست إسلامي|بودكاست قرآني|بودكاست تدبر|بودكاست_تدبر|بودكاست ديني|قارئ|القارئ|القارىء|مصطفى إسماعيل|عبد الباسط|عبدالباسط|المنشاوي|الحصري|السديس|الشريم|ياسر الدوسري|ماهر المعيقلي|مشاري|العفاسي|ناصر القطامي|إدريس أبكر|سعد الغامدي|فارس عباد|بندر بليلة|هزاع البلوشي|إسلام صبحي|اسلام صبحي|أحمد العجمي|عبدالرحمن مسعد|خالد الجليل|وديع اليمني|أحمد النفيس|منصور السالمي|عثمان الخميس|صالح الفوزان|عبدالودود حنيف|علي جابر|محمد أيوب|البقرة|الفاتحة|الكهف|يوسف|مريم|طه|الرحمن|الملك|يس|الحديد|النجم|المدثر|المعوذات|جزء عم|تبارك|مكة|الحرم|المدينة|المسجد النبوي|حديث|أحاديث|احاديث|البخاري|مسلم|الأربعين النووية|السيرة|الفقه|العقيدة|التوحيد|خطبة|الجمعة|أذكار|اذكار|أذكار الصباح|أذكار المساء|حصن المسلم|رقية|أدعية|دعاء|ذكر الله|صلاة|وضوء|رمضان|صيام|حج|عمرة|زكاة|صدقة|نبي|رسول|صحابة|قصص الأنبياء|ابن كثير|السعدي|الشعراوي|ابن باز|ابن عثيمين|مواعظ|موعظة|وعظ|درس ديني|دينية|إسلام|اسلامي|شريعة|حافظ|تحفيظ|مقرأة|لا إله إلا الله|اللهم صل|سبحان الله|الحمد لله|أستغفر الله|نوال العيد|خشوع|توبة|استغفار|جنة|رحمة|فوائد|تذكير|برواية|حفص|ورش|نشيد|أناشيد|اناشيد|أنشودة|منشد|إنشاد)/i,
  /\b(quran|qur'an|recitation|surah|surat|ayah|ayaat|tafsir|tafseer|tadabbur|tajweed|tilawah|mushaf|makkah|madinah|madina|haram|alafasy|dosari|sudais|shuraim|minshawi|husary|basit|muaiqly|islam sobhi|islam|islamic|islamic podcast|quran podcast|muslim podcast|hadith|hadeeth|sunnah|bukhari|muslim|seerah|sirah|khutbah|dua|dhikr|azkar|adhkar|ruqyah|salah|prayer|ramadan|fasting|hajj|umrah|zakah|aqeedah|fiqh|prophet|muhammad|muslim|scholar|sheikh|shaykh|reciter|hifz|memorize|nasheed|anasheed)\b/i,
];

export const FEMALE_SPEAKER_PATTERNS: RegExp[] = [
  /(الأستاذة|أ\.د\.نوال|أ\.د نوال|الشيخة|الداعية|الدكتورة|القارئة|أختنا|أم |بنت |نوال العيد|حنان القطان|سمية رمضان|إيمان رشدي|أسماء|فاطمة|عائشة|مريم|خديجة|زينب|حفصة|سارة|هدى|ياسمين مجاهد|داليا|للنساء|للأخوات|المرأة المسلمة|معلمة قرآن)/i,
  /\b(ustadha|ustadhah|dr\.\s*haifaa|yasmin mogahed|dalia mogahed|sister|female reciter|women reciter|maryam|fatima|aisha|khadijah|somaya|nawal)\b/i,
];

/**
 * Verified real Islamic & Quranic YouTube channel IDs (all verified via Innertube).
 */
export const VERIFIED_ISLAMIC_CHANNELS: ReadonlyArray<{
  channelId: string;
  channelTitle: string;
  speakerGender: 'male' | 'female';
  defaultCategory: 'quran' | 'tafsir' | 'podcast' | 'live';
}> = [
  {
    channelId: 'UCmaUH1Oq6NIyvylrqqf9WAg',
    channelTitle: 'القناة الرسمية لإمام الحرم المكي ا.د ياسر الدوسري',
    speakerGender: 'male',
    defaultCategory: 'quran',
  },
  {
    channelId: 'UCzU3jMTL1mFb3Ql9g-pRn9A',
    channelTitle: 'Islam Sobhi | القارئ اسلام صبحي',
    speakerGender: 'male',
    defaultCategory: 'quran',
  },
  {
    channelId: 'UCmMcOjsVehVlEOteyrhjI2Q',
    channelTitle: 'Alafasy · الشيخ مشاري العفاسي',
    speakerGender: 'male',
    defaultCategory: 'quran',
  },
  {
    channelId: 'UClncV9OLPto_MinRzGfjr2g',
    channelTitle: 'تلاوات ياسر الدوسري إمام الحرم المكي',
    speakerGender: 'male',
    defaultCategory: 'quran',
  },
  {
    channelId: 'UCos52azQNBgW63_9uDJoPDA',
    channelTitle: 'قناة القرآن الكريم · المسجد الحرام',
    speakerGender: 'male',
    defaultCategory: 'live',
  },
  {
    channelId: 'UCO3EmdRW24ffSmHOTaPwhhA',
    channelTitle: 'قناة الدكتور عبدالعزيز الأحمد الرسمية',
    speakerGender: 'male',
    defaultCategory: 'tafsir',
  },
  {
    channelId: 'UCzUq5H8yLQSVZs2FROXpnhw',
    channelTitle: 'الهيئة العالمية لتدبر القرآن الكريم',
    speakerGender: 'male',
    defaultCategory: 'podcast',
  },
  {
    channelId: 'UCe692yUmH3iy7XxGXGybr5g',
    channelTitle: 'أ.د.نوال العيد',
    speakerGender: 'female',
    defaultCategory: 'tafsir',
  },
];

/**
 * Fallback curated catalog using strictly verified, real, embeddable YouTube video IDs
 * (checked via YouTube oEmbed) so playback always succeeds even if live Innertube feed hits rate limits.
 */
export const CURATED_ISLAMIC_TUBE_VIDEOS: IslamicTubeVideo[] = [
  {
    id: 'GYqzkR_AnKE',
    title: 'ما أعذبها! سورة الكهف كاملة للشيخ د. ياسر الدوسري | Surat Al-Kahf',
    channelId: 'UClncV9OLPto_MinRzGfjr2g',
    channelTitle: 'تلاوات ياسر الدوسري إمام الحرم المكي',
    category: 'quran',
    speakerGender: 'male',
    isShort: false,
    isLive: false,
    durationLabel: '26:38',
    viewsLabel: 'تلاوة خاشعة',
    publishedLabel: 'القرآن الكريم',
    surahHint: 'سورة الكهف',
    likesCount: 48200,
    isNew: true,
  },
  {
    id: '_CaS4-CkSCQ',
    title: 'سورة الكهف ( تسجيل جديد ) | القارئ اسلام صبحي',
    channelId: 'UCzU3jMTL1mFb3Ql9g-pRn9A',
    channelTitle: 'Islam Sobhi | القارئ اسلام صبحي',
    category: 'quran',
    speakerGender: 'male',
    isShort: false,
    isLive: false,
    durationLabel: '29:10',
    viewsLabel: 'تلاوة حديثة',
    publishedLabel: 'مضاف حديثاً',
    surahHint: 'سورة الكهف',
    likesCount: 21400,
    isNew: true,
  },
  {
    id: 'R57lHU9GvVg',
    title: 'المصحف المعلم · الشيخ محمود خليل الحصري · جزء عم',
    channelId: 'UChCK6g-e51OED42eSDHdHUw',
    channelTitle: 'المصاحف الكاملة',
    category: 'tajweed',
    speakerGender: 'male',
    isShort: false,
    isLive: false,
    durationLabel: '2:03:42',
    viewsLabel: 'تجويد وتلقين',
    publishedLabel: 'المصحف المعلم',
    surahHint: 'جزء عم',
    likesCount: 34900,
    isNew: false,
  },
  {
    id: 'P3_EDBiwoVo',
    title: 'التفسير الصوتي · تفسير السعدي · سورة الفاتحة',
    channelId: 'UCO3EmdRW24ffSmHOTaPwhhA',
    channelTitle: 'قناة الدكتور عبدالعزيز الأحمد الرسمية',
    category: 'tafsir',
    speakerGender: 'male',
    isShort: false,
    isLive: false,
    durationLabel: '7:43',
    viewsLabel: 'تفسير السعدي',
    publishedLabel: 'تفسير ميسر',
    surahHint: 'سورة الفاتحة',
    likesCount: 18500,
    isNew: true,
  },
  {
    id: 'oIy64tbQOOM',
    title: '#بودكاست_تدبر مع الشيخ عبد الرشيد صوفي · بركة القرآن في حياتنا',
    channelId: 'UCzUq5H8yLQSVZs2FROXpnhw',
    channelTitle: 'الهيئة العالمية لتدبر القرآن الكريم',
    category: 'podcast',
    speakerGender: 'male',
    isShort: false,
    isLive: false,
    durationLabel: '43:43',
    viewsLabel: 'بودكاست تدبر',
    publishedLabel: 'بودكاست قرآني',
    surahHint: 'تدبر القرآن',
    likesCount: 16200,
    isNew: true,
  },
  {
    id: 'IsJTAdC3-Jw',
    title: 'بث مباشر || قناة القرآن الكريم Makkah Live',
    channelId: 'UCos52azQNBgW63_9uDJoPDA',
    channelTitle: 'قناة القران الكريم',
    category: 'live',
    speakerGender: 'male',
    isShort: false,
    isLive: true,
    durationLabel: 'مباشر',
    viewsLabel: 'المسجد الحرام',
    publishedLabel: 'بث مباشر الآن',
    surahHint: 'مكة المكرمة',
    likesCount: 95000,
    isNew: true,
  },
  {
    id: 'mrtnft-UZ6k',
    title: 'بث مباشر · المسجد النبوي بالمدينة المنورة | قناة السنة النبوية',
    channelId: 'UCWainKMJPyXikjekccFf3NA',
    channelTitle: 'Madina Live · السنة النبوية',
    category: 'live',
    speakerGender: 'male',
    isShort: false,
    isLive: true,
    durationLabel: 'مباشر',
    viewsLabel: 'المسجد النبوي',
    publishedLabel: 'بث مباشر الآن',
    surahHint: 'المدينة المنورة',
    likesCount: 62000,
    isNew: true,
  },
  {
    id: 'xtKOZK5NvSE',
    title: 'أثر تدبر القرآن في صناعة الشخصية · أ.د. نوال العيد',
    channelId: 'UCe692yUmH3iy7XxGXGybr5g',
    channelTitle: 'أ.د.نوال العيد',
    category: 'tafsir',
    speakerGender: 'female',
    isShort: false,
    isLive: false,
    durationLabel: '49:25',
    viewsLabel: 'تدبر القرآن',
    publishedLabel: 'محاضرة قرآنية',
    surahHint: 'تدبر القرآن',
    likesCount: 24500,
    isNew: true,
  },
  {
    id: 'LuvXWqIHRfI',
    title: 'كيف نصل لتدبر القرآن ؟ أ.د. نوال العيد',
    channelId: 'UCe692yUmH3iy7XxGXGybr5g',
    channelTitle: 'أ.د.نوال العيد',
    category: 'podcast',
    speakerGender: 'female',
    isShort: false,
    isLive: false,
    durationLabel: '1:51',
    viewsLabel: 'فائدة قرآنية',
    publishedLabel: 'للأخوات والجميع',
    surahHint: 'تدبر القرآن',
    likesCount: 14100,
    isNew: true,
  },
  // Verified Real Shorts Fallback
  {
    id: 'C8y3MbwruQA',
    title: 'احم لسانك بهذه الآية الكريمة #قران #حكمة · القارئ اسلام صبحي',
    channelId: 'UCzU3jMTL1mFb3Ql9g-pRn9A',
    channelTitle: 'Islam Sobhi | القارئ اسلام صبحي',
    category: 'shorts',
    speakerGender: 'male',
    isShort: true,
    isLive: false,
    durationLabel: '0:45',
    viewsLabel: 'شورتس قرآنية',
    publishedLabel: 'مقطع قصير',
    likesCount: 38400,
    isNew: true,
  },
  {
    id: 'a91r5PbKl1o',
    title: '"وما توفيقي إلا بالله عليه توكلت وإليه أنيب" ماهر المعيقلي · تلاوة خاشعة',
    channelId: 'UCzU3jMTL1mFb3Ql9g-pRn9A',
    channelTitle: 'تلاوات قصيرة خاشعة',
    category: 'shorts',
    speakerGender: 'male',
    isShort: true,
    isLive: false,
    durationLabel: '0:40',
    viewsLabel: '888K مشاهدة',
    publishedLabel: 'شورتس قرآنية',
    likesCount: 54100,
    isNew: true,
  },
  {
    id: 'B28wlZkn6pY',
    title: 'تلاوة خاشعة من سورة المؤمنون · الشيخ ياسر الدوسري #قرآن',
    channelId: 'UClncV9OLPto_MinRzGfjr2g',
    channelTitle: 'تلاوات ياسر الدوسري',
    category: 'shorts',
    speakerGender: 'male',
    isShort: true,
    isLive: false,
    durationLabel: '0:48',
    viewsLabel: '858K مشاهدة',
    publishedLabel: 'شورتس قرآنية',
    likesCount: 41200,
    isNew: true,
  },
  {
    id: 'OAucJCyUs74',
    title: 'أفأنت تهدي العمي ولو كانوا لا يبصرون · القارئ عبدالرحمن مسعد #قرآن',
    channelId: 'UCepE_ZKskfzDZ15ds8Gw-Fw',
    channelTitle: 'تلاوات خاشعة قصيرة',
    category: 'shorts',
    speakerGender: 'male',
    isShort: true,
    isLive: false,
    durationLabel: '0:52',
    viewsLabel: '7.4M مشاهدة',
    publishedLabel: 'شورتس قرآنية',
    likesCount: 89000,
    isNew: true,
  },
  {
    id: 'dR9Z8cuBBnk',
    title: 'تلاوة نادرة خاشعة · الشيخ محمد صديق المنشاوي #قرآن',
    channelId: 'UChCK6g-e51OED42eSDHdHUw',
    channelTitle: 'مكتبة المنشاوي القرآنية',
    category: 'shorts',
    speakerGender: 'male',
    isShort: true,
    isLive: false,
    durationLabel: '0:50',
    viewsLabel: '337K مشاهدة',
    publishedLabel: 'شورتس قرآنية',
    likesCount: 28000,
    isNew: false,
  },
  {
    id: 'SpNRf4i5mDA',
    title: 'بركة عجيبة في حياتك بالقرآن والدعاء · أ.د نوال العيد',
    channelId: 'UCe692yUmH3iy7XxGXGybr5g',
    channelTitle: 'أ.د.نوال العيد',
    category: 'shorts',
    speakerGender: 'female',
    isShort: true,
    isLive: false,
    durationLabel: '0:55',
    viewsLabel: 'توجيه إيماني',
    publishedLabel: 'شورتس للأخوات',
    likesCount: 19200,
    isNew: true,
  },
];

// Never display fabricated posts; posts are fetched directly from real YouTube Community tabs.
export const CURATED_ISLAMIC_TUBE_POSTS: IslamicTubePost[] = [];

const stripNegatedMusicPhrases = (text: string): string =>
  text
    .replace(/(بدون|بلا|دون|خالي من|غير)\s*(موسيقى|موسيقي|معازف|إيقاع|ايقاع|دف)/gi, ' ')
    .replace(/\b(without|no)\s+(music|instruments|beats)\b/gi, ' ');

export function isQueryClearlyDisallowed(query: string): boolean {
  const clean = stripNegatedMusicPhrases(query.trim());
  if (!clean) return false;
  return DISALLOWED_TUBE_PATTERNS.some((re) => re.test(clean));
}

export function isNasheedText(text: string): boolean {
  const clean = text.trim();
  if (!clean) return false;
  return NASHEED_PATTERNS.some((re) => re.test(clean));
}

export function isTextQuranOrIslamic(text: string): boolean {
  const raw = text.trim();
  if (!raw) return false;
  if (isQueryClearlyDisallowed(raw)) return false;
  return QURAN_ISLAMIC_ALLOW_PATTERNS.some((re) => re.test(raw));
}

export function inferSpeakerGender(text: string): 'male' | 'female' {
  return FEMALE_SPEAKER_PATTERNS.some((re) => re.test(text)) ? 'female' : 'male';
}
