import { Session, Level, MushafOrderMode } from '../types';
import { set, get } from 'idb-keyval';
import { safeStorage } from './safeStorage';

export const TOTAL_MUSHAF_PAGES = 604;

export interface SurahMeta {
  number: number;
  name: string;
  englishName: string;
  englishNameTranslation?: string;
  revelationType: string;
  numberOfAyahs: number;
}

export interface Ayah {
  number: number;
  numberInSurah: number;
  text: string;
  page: number;
  juz?: number;
  hizbQuarter?: number;
  surah?: {
    number: number;
    name: string;
    englishName?: string;
  };
}

export interface SurahData extends SurahMeta {
  ayahs: Ayah[];
}

export interface AyahToken {
  raw: string;
  isOrnament: boolean;
  wordIndex: number; // -1 if ornament
}

const BISMILLAH_UTHMANI = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';
const ORNAMENT_REGEX = /^[\u06D6-\u06ED\u06DE\u06E9\s]+$/;

// Clean BOM and separate opening Bismillah ONLY on Ayah 1 of surahs 2..114 (except 9)
export const sanitizeSurahData = (data: SurahData): SurahData => {
  const cleanedAyahs = data.ayahs.map((ayah) => {
    let text = ayah.text.replace(/^\uFEFF/, '').trim();
    if (data.number !== 1 && data.number !== 9 && ayah.numberInSurah === 1) {
      if (text.startsWith(BISMILLAH_UTHMANI + ' ')) {
        text = text.slice(BISMILLAH_UTHMANI.length).trim();
      } else if (text.startsWith('بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ ')) {
        text = text.slice('بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ '.length).trim();
      }
    }
    return { ...ayah, text };
  });
  return { ...data, ayahs: cleanedAyahs };
};

export const tokenizeAyah = (text: string): AyahToken[] => {
  const parts = text.split(/\s+/).filter(Boolean);
  let wIdx = 0;
  return parts.map((raw) => {
    const isOrnament = ORNAMENT_REGEX.test(raw);
    if (isOrnament) {
      return { raw, isOrnament: true, wordIndex: -1 };
    }
    return { raw, isOrnament: false, wordIndex: wIdx++ };
  });
};

export const fetchSurahsList = async (): Promise<SurahMeta[]> => {
  const cacheKey = 'rattil_surahs_meta_v1';
  try {
    const cached = await get<SurahMeta[]>(cacheKey);
    if (cached && cached.length === 114) {
      return cached;
    }
  } catch {
    // ignore idb errors
  }

  const res = await fetch('https://api.alquran.cloud/v1/surah');
  if (!res.ok) throw new Error('Failed to fetch surah list');
  const data = await res.json();
  const list: SurahMeta[] = data.data;
  try {
    await set(cacheKey, list);
  } catch {
    // ignore idb errors
  }
  return list;
};

export const fetchSurah = async (number: number): Promise<SurahData> => {
  const cacheKey = `rattil_surah_uthmani_v2_${number}`;
  try {
    const cached = await get<SurahData>(cacheKey);
    if (cached && cached.ayahs && cached.ayahs.length > 0) {
      return cached;
    }
  } catch {
    // ignore idb errors
  }

  const res = await fetch(`https://api.alquran.cloud/v1/surah/${number}/quran-uthmani`);
  if (!res.ok) throw new Error(`Failed to fetch surah ${number}`);
  const data = await res.json();
  const sanitized = sanitizeSurahData(data.data);
  try {
    await set(cacheKey, sanitized);
  } catch {
    // ignore idb errors
  }
  return sanitized;
};

// Fetches & caches the entire 114-Surah Quran in one call for offline export & instant local search
export const fetchFullQuranForOffline = async (): Promise<SurahData[]> => {
  const cacheKey = 'rattil_full_quran_uthmani_v1';
  try {
    const cached = await get<SurahData[]>(cacheKey);
    if (cached && cached.length === 114) {
      return cached;
    }
  } catch {
    // ignore
  }

  const res = await fetch('https://api.alquran.cloud/v1/quran/quran-uthmani');
  if (!res.ok) throw new Error('Failed to fetch full Quran');
  const json = await res.json();
  const rawSurahs: SurahData[] = json?.data?.surahs || [];
  const compactSurahs: SurahData[] = rawSurahs.map((s) => {
    const clean = sanitizeSurahData(s);
    return {
      number: clean.number,
      name: clean.name,
      englishName: clean.englishName,
      revelationType: clean.revelationType,
      numberOfAyahs: clean.numberOfAyahs || clean.ayahs.length,
      ayahs: clean.ayahs.map((a) => ({
        number: a.number,
        numberInSurah: a.numberInSurah,
        text: a.text,
        page: a.page,
        juz: a.juz,
      })),
    };
  });

  try {
    await set(cacheKey, compactSurahs);
  } catch {
    // ignore
  }
  return compactSurahs;
};

let cachedSearchIndexPromise: Promise<SurahData[]> | null = null;

export const preloadQuranSearchIndex = (): void => {
  if (!cachedSearchIndexPromise) {
    cachedSearchIndexPromise = fetchFullQuranForOffline().catch(() => {
      cachedSearchIndexPromise = null;
      return [];
    });
  }
};

export const searchQuran = async (textOrWords: string | string[]): Promise<Ayah[]> => {
  const queryWords = (
    Array.isArray(textOrWords)
      ? textOrWords.map((w) => stripTashkeel(w).trim())
      : stripTashkeel(textOrWords).trim().split(/\s+/)
  ).filter((w) => w.length > 0);

  if (queryWords.length < 2) return [];

  // Prefer fast full-Quran local search using Uthmani-aware Quran word matching
  try {
    preloadQuranSearchIndex();
    const allSurahs = cachedSearchIndexPromise ? await cachedSearchIndexPromise : [];
    if (allSurahs.length === 114) {
      const scored: Array<{ ayah: Ayah; score: number }> = [];
      const minNeeded = queryWords.length >= 3 ? Math.min(3, queryWords.length) : 2;

      for (const s of allSurahs) {
        for (const a of s.ayahs) {
          const tokens = tokenizeAyah(a.text).filter((t) => !t.isOrnament);
          if (tokens.length < minNeeded) continue;

          let bestMatched = 0;
          let bestIsStart = false;
          for (let tIdx = 0; tIdx <= tokens.length - minNeeded; tIdx++) {
            let matched = 0;
            const limit = Math.min(queryWords.length, tokens.length - tIdx);
            for (let q = 0; q < limit; q++) {
              if (isQuranWordMatch(queryWords[q], tokens[tIdx + q].raw, 'reading')) {
                matched++;
              } else {
                break;
              }
            }
            if (matched >= minNeeded && matched > bestMatched) {
              bestMatched = matched;
              bestIsStart = tIdx === 0;
            }
          }

          if (bestMatched >= minNeeded) {
            const isFullShortAyah = bestIsStart && tokens.length <= 3 && bestMatched === tokens.length;
            if (bestMatched >= 3 || isFullShortAyah) {
              const score =
                bestMatched * 100 + (bestIsStart ? 30 : 0) + (isFullShortAyah ? 20 : 0);
              scored.push({
                ayah: {
                  ...a,
                  surah: {
                    number: s.number,
                    name: s.name,
                    englishName: s.englishName,
                  },
                },
                score,
              });
            }
          }
        }
      }

      if (scored.length > 0) {
        scored.sort((a, b) => b.score - a.score);
        return scored.slice(0, 10).map((item) => item.ayah);
      }
    }
  } catch {
    // fall through to API fallback
  }

  // Fallback remote API search if local index isn't downloaded yet
  const cleaned = queryWords.join(' ').trim();
  if (cleaned.length < 4) return [];
  try {
    const res = await fetch(
      `https://api.alquran.cloud/v1/search/${encodeURIComponent(cleaned)}/all/quran-simple-clean`
    );
    if (!res.ok) return [];
    const data = await res.json();
    return data?.data?.matches || [];
  } catch {
    return [];
  }
};

export const stripTashkeel = (text: string): string => {
  return text
    .replace(/[\uFEFF\u200B-\u200F\u0640]/g, '')
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u06DF-\u06E8\u06EA-\u06ED]/g, '')
    .replace(/[،؛؟.,!:"'()[\]{}\-ـ]/g, ' ')
    .replace(/[ٱأإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ');
};

// Expand Uthmani superscript alef (\u0670) and classical orthography so speech recognition matches accurately
export const normalizeUthmaniForSpeech = (text: string): string[] => {
  const base = stripTashkeel(text).trim();
  const expanded = text
    .replace(/[\uFEFF\u200B-\u200F\u0640]/g, '')
    .replace(/\u0648\u0670/g, 'ا')
    .replace(/\u0670/g, 'ا')
    .replace(/[\u0610-\u061A\u064B-\u065F\u06D6-\u06ED\u06DF-\u06E8\u06EA-\u06ED]/g, '')
    .replace(/[،؛؟.,!:"'()[\]{}\-ـ]/g, ' ')
    .replace(/[ٱأإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim();

  const variants = new Set<string>([base, expanded]);
  if (expanded.endsWith('اه') || base.endsWith('وه')) {
    variants.add(base.replace(/وه$/, 'اه'));
  }
  return Array.from(variants).filter(Boolean);
};

const levenshtein = (a: string, b: string): number => {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = i - 1;
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev;
      } else {
        dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1]);
      }
      prev = temp;
    }
  }
  return dp[b.length];
};

const MUQATTAAT_SINGLE_ALIASES: Record<string, string[]> = {
  ص: ['صاد'],
  ق: ['قاف'],
  ن: ['نون'],
  طه: ['طاها', 'طه'],
  يس: ['ياسين', 'يس'],
};

const MUQATTAAT_MULTI_ALIASES: Record<string, string[][]> = {
  الم: [['الف', 'لام', 'ميم']],
  المص: [['الف', 'لام', 'ميم', 'صاد']],
  الر: [['الف', 'لام', 'را'], ['الف', 'لام', 'راء']],
  المر: [['الف', 'لام', 'ميم', 'را'], ['الف', 'لام', 'ميم', 'راء']],
  كهيعص: [['كاف', 'ها', 'يا', 'عين', 'صاد'], ['كاف', 'هاء', 'ياء', 'عين', 'صاد']],
  طه: [['طا', 'ها'], ['طاء', 'هاء']],
  طسم: [['طا', 'سين', 'ميم'], ['طاء', 'سين', 'ميم']],
  طس: [['طا', 'سين'], ['طاء', 'سين']],
  يس: [['يا', 'سين'], ['ياء', 'سين']],
  حم: [['حا', 'ميم'], ['حاء', 'ميم']],
  عسق: [['عين', 'سين', 'قاف']],
};

export const isQuranWordMatch = (
  spokenRaw: string,
  expectedUthmaniRaw: string,
  level: Level
): boolean => {
  const spoken = stripTashkeel(spokenRaw).trim();
  if (!spoken) return false;
  const expectedVariants = normalizeUthmaniForSpeech(expectedUthmaniRaw);
  if (expectedVariants.length === 0) return true;

  for (const exp of expectedVariants) {
    if (spoken === exp) return true;
    const muqSingle = MUQATTAAT_SINGLE_ALIASES[exp];
    if (muqSingle && muqSingle.includes(spoken)) return true;
    if (spoken.length >= 2 && exp.length >= 2) {
      if (exp.includes(spoken) && spoken.length >= Math.floor(exp.length * 0.65)) return true;
      if (spoken.includes(exp) && exp.length >= Math.floor(spoken.length * 0.65)) return true;
    }
    const dist = levenshtein(spoken, exp);
    const maxLen = Math.max(spoken.length, exp.length);
    if (level === 'reading') {
      if (maxLen <= 3 && dist <= 1) return true;
      if (maxLen > 3 && dist <= Math.max(1, Math.floor(maxLen * 0.34))) return true;
    } else if (level === 'tashkeel') {
      if (maxLen <= 4 && dist <= 1) return true;
      if (maxLen > 4 && dist <= Math.floor(maxLen * 0.25)) return true;
    } else {
      if (maxLen >= 4 && dist <= 1) return true;
    }
  }
  return false;
};

export const matchMuqattaatPhrase = (
  expectedUthmaniRaw: string,
  spokenWords: string[]
): number => {
  const expBase = stripTashkeel(expectedUthmaniRaw).trim();
  const multiList = MUQATTAAT_MULTI_ALIASES[expBase];
  if (!multiList) return 0;
  const normSpoken = spokenWords.map((w) => stripTashkeel(w).trim()).filter(Boolean);
  for (const seq of multiList) {
    if (normSpoken.length >= seq.length) {
      let ok = true;
      for (let i = 0; i < seq.length; i++) {
        if (normSpoken[i] !== seq[i]) {
          ok = false;
          break;
        }
      }
      if (ok) return seq.length;
    }
  }
  return 0;
};

export const findAyahInCurrentSurah = (
  ayahs: Ayah[],
  spokenPhraseWords: string[],
  currentIndex: number
): {
  index: number;
  page: number;
  nextWordIndex: number;
  matchedCount: number;
  queryOffset: number;
} | null => {
  const cleanedWords = spokenPhraseWords.map((w) => stripTashkeel(w).trim()).filter(Boolean);
  if (cleanedWords.length < 2) return null;

  const currentPage = ayahs[currentIndex]?.page;
  let best: {
    index: number;
    page: number;
    nextWordIndex: number;
    matchedCount: number;
    queryOffset: number;
    score: number;
  } | null = null;

  // Scan sliding offsets in cleanedWords (so leading filler/noise words do not hide a clear match)
  const maxOffset = Math.min(3, cleanedWords.length - 2);
  for (let qStart = 0; qStart <= maxOffset; qStart++) {
    const queryWords = cleanedWords.slice(qStart, qStart + 5);
    if (queryWords.length < 2) continue;

    for (let idx = 0; idx < ayahs.length; idx++) {
      if (idx === currentIndex) continue;
      const tokens = tokenizeAyah(ayahs[idx].text).filter((t) => !t.isOrnament);
      if (tokens.length < 2) continue;

      for (let tIdx = 0; tIdx <= tokens.length - 2; tIdx++) {
        let matched = 0;
        const limit = Math.min(queryWords.length, tokens.length - tIdx);
        for (let q = 0; q < limit; q++) {
          if (isQuranWordMatch(queryWords[q], tokens[tIdx + q].raw, 'reading')) {
            matched++;
          } else {
            break;
          }
        }

        const charLen = queryWords
          .slice(0, matched)
          .reduce((acc, w) => acc + w.length, 0);
        const isValidMatch =
          matched >= 3 ||
          (matched === 2 &&
            ((tIdx === 0 && charLen >= 6) || (tokens.length <= 3 && charLen >= 5)));

        if (isValidMatch) {
          const samePageBonus =
            currentPage !== undefined && ayahs[idx].page === currentPage ? 20 : 0;
          const startBonus = tIdx === 0 ? 35 : 0;
          const exactPrefixBonus = qStart === 0 ? 25 : Math.max(0, 10 - qStart * 4);
          const proximityBonus = Math.max(0, 10 - Math.abs(idx - currentIndex));
          const score =
            matched * 100 + startBonus + exactPrefixBonus + samePageBonus + proximityBonus;

          if (!best || score > best.score) {
            best = {
              index: idx,
              page: ayahs[idx].page,
              nextWordIndex: Math.min(tIdx + matched, tokens.length),
              matchedCount: matched,
              queryOffset: qStart,
              score,
            };
          }
        }
      }
    }
  }

  if (!best) return null;
  return {
    index: best.index,
    page: best.page,
    nextWordIndex: best.nextWordIndex,
    matchedCount: best.matchedCount,
    queryOffset: best.queryOffset,
  };
};

const OPENING_BASMALA_WORDS = new Set(['بسم', 'باسم', 'الله', 'الرحمن', 'الرحيم']);

export const matchSurahOpeningWords = (
  nextSurah: SurahData,
  spokenPhraseWords: string[]
): {
  targetAyahIndex: number;
  nextWordIndex: number;
  consumedCount: number;
  matchedBasmala: boolean;
} | null => {
  const cleaned = spokenPhraseWords.map((w) => stripTashkeel(w).trim()).filter(Boolean);
  if (cleaned.length === 0) return null;

  // 1. Opening Basmala before Surahs 2..114 (except 9)
  if (nextSurah.number !== 1 && nextSurah.number !== 9) {
    let basmalaLen = 0;
    while (basmalaLen < cleaned.length && OPENING_BASMALA_WORDS.has(cleaned[basmalaLen])) {
      basmalaLen++;
    }
    if (basmalaLen >= 2) {
      return {
        targetAyahIndex: 0,
        nextWordIndex: 0,
        consumedCount: basmalaLen,
        matchedBasmala: true,
      };
    }
  }

  // 2. Direct opening Ayahs of nextSurah (Ayah 1..3), including Muqattaat
  const maxInspectAyahs = Math.min(3, nextSurah.ayahs.length);
  for (let aIdx = 0; aIdx < maxInspectAyahs; aIdx++) {
    const tokens = tokenizeAyah(nextSurah.ayahs[aIdx].text).filter((t) => !t.isOrnament);
    if (tokens.length === 0) continue;

    if (aIdx === 0) {
      const muqMultiConsumed = matchMuqattaatPhrase(tokens[0].raw, cleaned);
      if (muqMultiConsumed > 0) {
        return {
          targetAyahIndex: 0,
          nextWordIndex: Math.min(1, tokens.length),
          consumedCount: muqMultiConsumed,
          matchedBasmala: false,
        };
      }
      if (tokens.length === 1 && isQuranWordMatch(cleaned[0], tokens[0].raw, 'reading')) {
        return {
          targetAyahIndex: 0,
          nextWordIndex: 1,
          consumedCount: 1,
          matchedBasmala: false,
        };
      }
    }

    if (cleaned.length >= 2 && tokens.length >= 2) {
      for (let tIdx = 0; tIdx <= tokens.length - 2; tIdx++) {
        let matched = 0;
        const limit = Math.min(cleaned.length, tokens.length - tIdx);
        for (let q = 0; q < limit; q++) {
          if (isQuranWordMatch(cleaned[q], tokens[tIdx + q].raw, 'reading')) {
            matched++;
          } else {
            break;
          }
        }
        const charLen = cleaned.slice(0, matched).reduce((acc, w) => acc + w.length, 0);
        if (matched >= 3 || (matched === 2 && tIdx === 0 && charLen >= 5)) {
          return {
            targetAyahIndex: aIdx,
            nextWordIndex: Math.min(tIdx + matched, tokens.length),
            consumedCount: matched,
            matchedBasmala: false,
          };
        }
      }
    }
  }

  return null;
};

// Parse Arabic/English spoken navigation command e.g. "سورة يونس" or "سورة إبراهيم صفحة 5"
const ARABIC_SPOKEN_NUMBERS: Record<string, number> = {
  واحد: 1, واحده: 1, الاولي: 1, الاول: 1,
  اثنين: 2, اثنان: 2, الثانيه: 2, الثاني: 2, ثنتين: 2,
  ثلاثه: 3, ثلاث: 3, الثالثه: 3, الثالث: 3,
  اربعه: 4, اربع: 4, الرابعه: 4, الرابع: 4,
  خمسه: 5, خمس: 5, الخامسه: 5, الخامس: 5,
  سته: 6, ست: 6, السادسه: 6, السادس: 6,
  سبعه: 7, سبع: 7, السابعه: 7, السابع: 7,
  ثمانيه: 8, ثمان: 8, الثامنه: 8, الثامن: 8,
  تسعه: 9, تسع: 9, التاسعه: 9, التاسع: 9,
  عشره: 10, عشر: 10, العاشره: 10, العاشر: 10,
  احد: 11, احداشر: 11, اثناشر: 12,
  عشرين: 20, عشرون: 20,
  ثلاثين: 30, ثلاثون: 30,
  اربعين: 40, اربعون: 40,
  خمسين: 50, خمسون: 50,
  ستين: 60, سبعين: 70, ثمانين: 80, تسعين: 90,
  مائه: 100, ميه: 100, مئتان: 200,
};

const SURAH_PHONETIC_ALIASES: Record<number, string[]> = {
  3: ['ال عمران', 'العمران'],
  20: ['طه', 'طاها'],
  36: ['يس', 'ياسين'],
  38: ['ص', 'صاد'],
  50: ['ق', 'قاف'],
  68: ['ن', 'نون'],
  71: ['نوح'],
  111: ['المسد', 'تبت'],
};

const toWesternDigits = (s: string) =>
  s.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));

export const parseVoiceNavigationCommand = (
  rawTranscript: string,
  surahs: SurahMeta[]
): { surahNumber: number; pageWithinSurah?: number } | null => {
  if (!rawTranscript.trim() || surahs.length === 0) return null;

  const normalized = stripTashkeel(toWesternDigits(rawTranscript))
    .replace(/[^\u0600-\u06FFa-zA-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

  // Extract page number if spoken after "صفحه" / "الصفحه" / "رقم" / "page" or as trailing number
  let pageWithinSurah: number | undefined;

  const digitMatch = normalized.match(/(?:صفحه|الصفحه|رقم|page)\s*(\d+)/i) || normalized.match(/\b(\d+)\b/);
  if (digitMatch) {
    const val = parseInt(digitMatch[1], 10);
    if (Number.isFinite(val) && val > 0) pageWithinSurah = val;
  } else {
    // Check spoken Arabic number words
    const tokens = normalized.split(' ');
    let total = 0;
    let foundNum = false;
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (tok === 'و' && foundNum) continue;
      if (tok.startsWith('و') && ARABIC_SPOKEN_NUMBERS[tok.slice(1)] !== undefined) {
        total += ARABIC_SPOKEN_NUMBERS[tok.slice(1)];
        foundNum = true;
      } else if (ARABIC_SPOKEN_NUMBERS[tok] !== undefined) {
        total += ARABIC_SPOKEN_NUMBERS[tok];
        foundNum = true;
      }
    }
    if (foundNum && total > 0) {
      pageWithinSurah = total;
    }
  }

  // Strip command helper words & numbers to isolate Surah name
  const cleanedForSurah = normalized
    .replace(/\b(افتح|شغل|اقرا|سوره|صوره|السوره|صفحه|الصفحه|رقم|الرقم|الي|علي|من|في|open|surah|page|number)\b/gi, ' ')
    .replace(/\b\d+\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const words = cleanedForSurah.split(' ').filter((w) => !ARABIC_SPOKEN_NUMBERS[w] && w.length > 0);
  const candidatePhrase = words.join(' ').trim();
  if (!candidatePhrase) return null;

  let bestMatch: { number: number; score: number } | null = null;

  for (const s of surahs) {
    const cleanArFull = stripTashkeel(s.name).toLowerCase(); // e.g. "سوره البقره"
    const cleanArShort = cleanArFull.replace(/^سوره\s+/, '').trim(); // e.g. "البقره"
    const cleanArNoAl = cleanArShort.replace(/^ال/, '').trim();
    const enLower = s.englishName.toLowerCase();

    const candidates = [
      cleanArShort,
      cleanArNoAl,
      enLower,
      ...(SURAH_PHONETIC_ALIASES[s.number] || []),
    ];

    for (const target of candidates) {
      if (!target) continue;
      const isExactOrLongMatch =
        target.length <= 2
          ? candidatePhrase === target || words.includes(target)
          : candidatePhrase === target || candidatePhrase.includes(target);
      if (isExactOrLongMatch) {
        const score = (candidatePhrase === target ? 120 : 100) + target.length;
        if (!bestMatch || score > bestMatch.score) {
          bestMatch = { number: s.number, score };
        }
      } else if (target.includes(candidatePhrase) && candidatePhrase.length >= 3) {
        const score = 70 + candidatePhrase.length;
        if (!bestMatch || score > bestMatch.score) {
          bestMatch = { number: s.number, score };
        }
      } else {
        const dist = levenshtein(candidatePhrase, target);
        if (target.length >= 4 && dist <= 2) {
          const score = 60 - dist * 10;
          if (!bestMatch || score > bestMatch.score) {
            bestMatch = { number: s.number, score };
          }
        }
      }
    }
  }

  if (!bestMatch) return null;
  return { surahNumber: bestMatch.number, pageWithinSurah };
};

export const getHistory = (): Session[] => {
  try {
    return JSON.parse(safeStorage.getItem('rattil_history') || '[]');
  } catch {
    return [];
  }
};

export const saveSession = (session: Session) => {
  const history = getHistory();
  history.unshift(session);
  safeStorage.setItem('rattil_history', JSON.stringify(history.slice(0, 100)));
};

export const deleteSession = (sessionId: string): Session[] => {
  const next = getHistory().filter((s) => s.id !== sessionId);
  safeStorage.setItem('rattil_history', JSON.stringify(next));
  return next;
};

export const clearHistory = () => {
  safeStorage.removeItem('rattil_history');
};

export const saveAudioBlob = async (key: string, blob: Blob) => {
  try {
    await set(`audio_${key}`, blob);
  } catch {
    // ignore idb failure
  }
};

export const getAudioBlob = async (key: string): Promise<Blob | undefined> => {
  try {
    return await get(`audio_${key}`);
  } catch {
    return undefined;
  }
};

export const JUZ_START_POSITIONS: Array<{ juz: number; surah: number; ayah: number; nameAr: string }> = [
  { juz: 1, surah: 1, ayah: 1, nameAr: 'الجزء ١ · الفاتحة' },
  { juz: 2, surah: 2, ayah: 142, nameAr: 'الجزء ٢ · سيقول' },
  { juz: 3, surah: 2, ayah: 253, nameAr: 'الجزء ٣ · تلك الرسل' },
  { juz: 4, surah: 3, ayah: 93, nameAr: 'الجزء ٤ · لن تنالوا' },
  { juz: 5, surah: 4, ayah: 24, nameAr: 'الجزء ٥ · والمحصنات' },
  { juz: 6, surah: 4, ayah: 148, nameAr: 'الجزء ٦ · لا يحب الله' },
  { juz: 7, surah: 5, ayah: 82, nameAr: 'الجزء ٧ · وإذا سمعوا' },
  { juz: 8, surah: 6, ayah: 111, nameAr: 'الجزء ٨ · ولو أننا' },
  { juz: 9, surah: 7, ayah: 88, nameAr: 'الجزء ٩ · قال الملأ' },
  { juz: 10, surah: 8, ayah: 41, nameAr: 'الجزء ١٠ · واعلموا' },
  { juz: 11, surah: 9, ayah: 93, nameAr: 'الجزء ١١ · يعتذرون' },
  { juz: 12, surah: 11, ayah: 6, nameAr: 'الجزء ١٢ · وما من دابة' },
  { juz: 13, surah: 12, ayah: 53, nameAr: 'الجزء ١٣ · وما أبرئ' },
  { juz: 14, surah: 15, ayah: 1, nameAr: 'الجزء ١٤ · ربما' },
  { juz: 15, surah: 17, ayah: 1, nameAr: 'الجزء ١٥ · سبحان الذي' },
  { juz: 16, surah: 18, ayah: 75, nameAr: 'الجزء ١٦ · قال ألم' },
  { juz: 17, surah: 21, ayah: 1, nameAr: 'الجزء ١٧ · اقترب' },
  { juz: 18, surah: 23, ayah: 1, nameAr: 'الجزء ١٨ · قد أفلح' },
  { juz: 19, surah: 25, ayah: 21, nameAr: 'الجزء ١٩ · وقال الذين' },
  { juz: 20, surah: 27, ayah: 56, nameAr: 'الجزء ٢٠ · أمن خلق' },
  { juz: 21, surah: 29, ayah: 46, nameAr: 'الجزء ٢١ · اتل ما أوحي' },
  { juz: 22, surah: 33, ayah: 31, nameAr: 'الجزء ٢٢ · ومن يقنت' },
  { juz: 23, surah: 36, ayah: 28, nameAr: 'الجزء ٢٣ · وما أنزلنا' },
  { juz: 24, surah: 39, ayah: 32, nameAr: 'الجزء ٢٤ · فمن أظلم' },
  { juz: 25, surah: 41, ayah: 47, nameAr: 'الجزء ٢٥ · إليه يرد' },
  { juz: 26, surah: 46, ayah: 1, nameAr: 'الجزء ٢٦ · حم' },
  { juz: 27, surah: 51, ayah: 31, nameAr: 'الجزء ٢٧ · قال فما خطبكم' },
  { juz: 28, surah: 58, ayah: 1, nameAr: 'الجزء ٢٨ · قد سمع الله' },
  { juz: 29, surah: 67, ayah: 1, nameAr: 'الجزء ٢٩ · تبارك الذي' },
  { juz: 30, surah: 78, ayah: 1, nameAr: 'الجزء ٣٠ · عمّ' },
];

export const getDisplayPageNumber = (
  standardMadaniPage: number,
  orderMode: MushafOrderMode = 'standard'
): number => {
  const clamped = Math.max(1, Math.min(TOTAL_MUSHAF_PAGES, Math.round(standardMadaniPage || 1)));
  return orderMode === 'reversed' ? TOTAL_MUSHAF_PAGES + 1 - clamped : clamped;
};

export const getDisplayJuzNumber = (
  standardJuz: number,
  orderMode: MushafOrderMode = 'standard'
): number => {
  const clamped = Math.max(1, Math.min(30, Math.round(standardJuz || 1)));
  return orderMode === 'reversed' ? 31 - clamped : clamped;
};

export const getOrderedJuzList = (orderMode: MushafOrderMode = 'standard') => {
  const list =
    orderMode === 'reversed' ? [...JUZ_START_POSITIONS].reverse() : [...JUZ_START_POSITIONS];
  return list.map((item, idx) => {
    const displayJuz = orderMode === 'reversed' ? idx + 1 : item.juz;
    const topicPart = item.nameAr.includes('·') ? item.nameAr.split('·')[1].trim() : item.nameAr;
    return {
      ...item,
      displayJuz,
      displayNameAr:
        orderMode === 'reversed'
          ? `الجزء ${displayJuz} · ${topicPart} (المصحف ${item.juz})`
          : item.nameAr,
      displayShortAr: `الجزء ${displayJuz} · ${topicPart}`,
    };
  });
};

export const isVoiceCloseSadaqallahCommand = (rawText: string): boolean => {
  const norm = stripTashkeel(rawText).replace(/\s+/g, ' ').trim();
  return /(?:صدق|صدقه)\s+الله(?:\s+العلي)?\s+العظيم/.test(norm);
};

export const isVoiceOpenBasmalaCommand = (rawText: string): boolean => {
  const norm = stripTashkeel(rawText).replace(/\s+/g, ' ').trim();
  return /(?:بسم|باسم)\s+الله\s+الرحمن\s+الرحيم/.test(norm);
};

