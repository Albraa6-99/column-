import { AyahTiming, Reciter } from '../types';
import { safeStorage } from '../lib/safeStorage';
import { stripTashkeel } from '../lib/quranUtils';
import { get, set } from 'idb-keyval';

export const builtInReciters: Reciter[] = [
  // Featured Ayah-by-Ayah Reciters (EveryAyah verified HTTP 200)
  {
    id: 'yasser',
    nameAr: 'ياسر الدوسري',
    nameEn: 'Yasser Al-Dosari',
    countryAr: 'السعودية',
    countryEn: 'Saudi Arabia',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Yasser_Ad-Dussary_128kbps',
  },
  {
    id: 'alafasy',
    nameAr: 'مشاري راشد العفاسي',
    nameEn: 'Mishary Rashid Alafasy',
    countryAr: 'الكويت',
    countryEn: 'Kuwait',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Alafasy_128kbps',
  },
  // Featured MP3Quran Reciters (with exact Ayah timing or smart Ayah seek)
  {
    id: 'islam_sobhi',
    nameAr: 'إسلام صبحي',
    nameEn: 'Islam Sobhi',
    countryAr: 'مصر',
    countryEn: 'Egypt',
    audioType: 'surah',
    baseUrl: 'https://cdn.mp3quran.net/audio/islam-sobhi/r1',
    availableSurahs: [
      1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,
      31,32,33,34,35,36,38,41,42,43,44,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,
      62,63,64,66,67,68,69,70,71,72,73,74,75,76,77,78,79,80,81,82,83,84,85,86,87,88,89,
      90,91,92,93,94,95,96,97,98,99,100,101,102,103,104,105,106,107,108,109,110,111,112,113,114
    ],
  },
  {
    id: 'khalid_jalil',
    nameAr: 'خالد الجليل',
    nameEn: 'Khalid Al-Jalil',
    countryAr: 'السعودية',
    countryEn: 'Saudi Arabia',
    audioType: 'surah',
    mp3ReadId: 20,
    baseUrl: 'https://cdn.mp3quran.net/audio/khalid-jalil/r1',
  },
  {
    id: 'idrees_abkar',
    nameAr: 'إدريس أبكر',
    nameEn: 'Idris Abkar',
    countryAr: 'السعودية',
    countryEn: 'Saudi Arabia',
    audioType: 'surah',
    mp3ReadId: 12,
    baseUrl: 'https://cdn.mp3quran.net/audio/idrees-abkar/r1',
  },
  {
    id: 'hazza_balushi',
    nameAr: 'هزاع البلوشي',
    nameEn: 'Hazza Al Balushi',
    countryAr: 'عُمان',
    countryEn: 'Oman',
    audioType: 'surah',
    baseUrl: 'https://cdn.mp3quran.net/audio/hazza-balushi/r1',
    availableSurahs: [
      1,6,8,12,13,14,15,17,18,19,20,21,22,25,29,30,31,32,34,35,36,37,38,39,40,41,42,43,
      44,45,46,47,49,50,51,52,53,54,55,56,57,61,63,67,68,69,70,71,72,73,74,75,76,77,78,
      79,80,81,82,83,84,85,86,87,88,89,90,91,92,93,94,95,96,97,98,99,100,101,102,103,104,
      105,106,107,108,109,110,111,112,113,114
    ],
  },
  {
    id: 'wadee_yamani',
    nameAr: 'وديع اليمني',
    nameEn: 'Wadee Al-Yamani',
    countryAr: 'اليمن',
    countryEn: 'Yemen',
    audioType: 'surah',
    mp3ReadId: 219,
    baseUrl: 'https://cdn.mp3quran.net/audio/wadee-yamani/r1',
  },
  // Complete 114-Surah Ayah-by-Ayah Featured Reciters
  {
    id: 'sudais',
    nameAr: 'عبد الرحمن السديس',
    nameEn: 'Abdul Rahman Al-Sudais',
    countryAr: 'السعودية',
    countryEn: 'Saudi Arabia',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Abdurrahmaan_As-Sudais_192kbps',
  },
  {
    id: 'shuraim',
    nameAr: 'سعود الشريم',
    nameEn: 'Saud Al-Shuraim',
    countryAr: 'السعودية',
    countryEn: 'Saudi Arabia',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Saood_ash-Shuraym_128kbps',
  },
  {
    id: 'maher',
    nameAr: 'ماهر المعيقلي',
    nameEn: 'Maher Al-Muaiqly',
    countryAr: 'السعودية',
    countryEn: 'Saudi Arabia',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/MaherAlMuaiqly128kbps',
  },
  {
    id: 'husary',
    nameAr: 'محمود خليل الحصري',
    nameEn: 'Mahmoud Khalil Al-Husary',
    countryAr: 'مصر',
    countryEn: 'Egypt',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Husary_128kbps',
  },
  {
    id: 'minshawi',
    nameAr: 'محمد صديق المنشاوي',
    nameEn: 'Mohamed Siddiq Al-Minshawi',
    countryAr: 'مصر',
    countryEn: 'Egypt',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Minshawy_Murattal_128kbps',
  },
  {
    id: 'abdulbasit',
    nameAr: 'عبد الباسط عبد الصمد',
    nameEn: 'Abdul Basit Abdul Samad',
    countryAr: 'مصر',
    countryEn: 'Egypt',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Abdul_Basit_Murattal_192kbps',
  },
  {
    id: 'qatami',
    nameAr: 'ناصر القطامي',
    nameEn: 'Nasser Al-Qatami',
    countryAr: 'السعودية',
    countryEn: 'Saudi Arabia',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Nasser_Alqatami_128kbps',
  },
  {
    id: 'ghamdi',
    nameAr: 'سعد الغامدي',
    nameEn: 'Saad Al-Ghamdi',
    countryAr: 'السعودية',
    countryEn: 'Saudi Arabia',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Ghamadi_40kbps',
  },
  {
    id: 'ajmi',
    nameAr: 'أحمد بن علي العجمي',
    nameEn: 'Ahmed Al-Ajmi',
    countryAr: 'السعودية',
    countryEn: 'Saudi Arabia',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/ahmed_ibn_ali_al_ajamy_128kbps',
  },
];

export const getCompleteFallbackReciter = (): Reciter => builtInReciters[1] || builtInReciters[0];

export const isReciterSurahAvailable = (reciter: Reciter, surahNumber: number): boolean => {
  if (!reciter.availableSurahs || reciter.availableSurahs.length === 0) return true;
  return reciter.availableSurahs.includes(surahNumber);
};

// Additional verified reciters discovered ONLY when the user searches by name
const searchableFeaturedReciters: Reciter[] = [
  {
    id: 'raad_kurdi',
    nameAr: 'رعد محمد الكردي',
    nameEn: 'Raad Al-Kurdi',
    countryAr: 'العراق',
    countryEn: 'Iraq',
    audioType: 'surah',
    mp3ReadId: 221,
    baseUrl: 'https://cdn.mp3quran.net/audio/raad-kurdi/r1',
    isCustom: true,
  },

  // Saudi Arabia (Ayah-by-Ayah)
  {
    id: 'shuraim',
    nameAr: 'سعود الشريم',
    nameEn: 'Saud Al-Shuraim',
    countryAr: 'السعودية',
    countryEn: 'Saudi Arabia',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Saood_ash-Shuraym_128kbps',
    isCustom: true,
  },
  {
    id: 'sudais',
    nameAr: 'عبد الرحمن السديس',
    nameEn: 'Abdul Rahman Al-Sudais',
    countryAr: 'السعودية',
    countryEn: 'Saudi Arabia',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Abdurrahmaan_As-Sudais_192kbps',
    isCustom: true,
  },
  {
    id: 'maher',
    nameAr: 'ماهر المعيقلي',
    nameEn: 'Maher Al-Muaiqly',
    countryAr: 'السعودية',
    countryEn: 'Saudi Arabia',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/MaherAlMuaiqly128kbps',
    isCustom: true,
  },
  {
    id: 'hudhaify',
    nameAr: 'علي الحذيفي',
    nameEn: 'Ali Al-Hudhaify',
    countryAr: 'السعودية',
    countryEn: 'Saudi Arabia',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Hudhaify_128kbps',
    isCustom: true,
  },
  {
    id: 'ayyub',
    nameAr: 'محمد أيوب',
    nameEn: 'Muhammad Ayyub',
    countryAr: 'السعودية',
    countryEn: 'Saudi Arabia',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Muhammad_Ayyoub_128kbps',
    isCustom: true,
  },
  {
    id: 'ajmi',
    nameAr: 'أحمد بن علي العجمي',
    nameEn: 'Ahmed Al-Ajmi',
    countryAr: 'السعودية',
    countryEn: 'Saudi Arabia',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/ahmed_ibn_ali_al_ajamy_128kbps',
    isCustom: true,
  },
  {
    id: 'ghamdi',
    nameAr: 'سعد الغامدي',
    nameEn: 'Saad Al-Ghamdi',
    countryAr: 'السعودية',
    countryEn: 'Saudi Arabia',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Ghamadi_40kbps',
    isCustom: true,
  },
  {
    id: 'qatami',
    nameAr: 'ناصر القطامي',
    nameEn: 'Nasser Al-Qatami',
    countryAr: 'السعودية',
    countryEn: 'Saudi Arabia',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Nasser_Alqatami_128kbps',
    isCustom: true,
  },
  {
    id: 'hani_rifai',
    nameAr: 'هاني الرفاعي',
    nameEn: 'Hani Ar-Rifai',
    countryAr: 'السعودية',
    countryEn: 'Saudi Arabia',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Hani_Rifai_192kbps',
    isCustom: true,
  },
  {
    id: 'juhayni',
    nameAr: 'عبد الله عواد الجهني',
    nameEn: 'Abdullah Al-Juhany',
    countryAr: 'السعودية',
    countryEn: 'Saudi Arabia',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Abdullaah_3awwaad_Al-Juhaynee_128kbps',
    isCustom: true,
  },
  {
    id: 'ali_jaber',
    nameAr: 'علي جابر',
    nameEn: 'Ali Jaber',
    countryAr: 'السعودية',
    countryEn: 'Saudi Arabia',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Ali_Jaber_64kbps',
    isCustom: true,
  },
  {
    id: 'budair',
    nameAr: 'صلاح البدير',
    nameEn: 'Salah Al-Budair',
    countryAr: 'السعودية',
    countryEn: 'Saudi Arabia',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Salah_Al_Budair_128kbps',
    isCustom: true,
  },
  {
    id: 'muhsin_qasim',
    nameAr: 'عبد المحسن القاسم',
    nameEn: 'Abdulmohsen Al-Qasim',
    countryAr: 'السعودية',
    countryEn: 'Saudi Arabia',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Muhsin_Al_Qasim_192kbps',
    isCustom: true,
  },
  {
    id: 'basfar',
    nameAr: 'عبد الله بصفر',
    nameEn: 'Abdullah Basfar',
    countryAr: 'السعودية',
    countryEn: 'Saudi Arabia',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Abdullah_Basfar_192kbps',
    isCustom: true,
  },
  {
    id: 'matroud',
    nameAr: 'عبد الله مطرود',
    nameEn: 'Abdullah Matroud',
    countryAr: 'السعودية',
    countryEn: 'Saudi Arabia',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Abdullah_Matroud_128kbps',
    isCustom: true,
  },
  {
    id: 'akhdar',
    nameAr: 'إبراهيم الأخضر',
    nameEn: 'Ibrahim Al-Akhdar',
    countryAr: 'السعودية',
    countryEn: 'Saudi Arabia',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Ibrahim_Akhdar_32kbps',
    isCustom: true,
  },
  {
    id: 'sahl_yassin',
    nameAr: 'سهل ياسين',
    nameEn: 'Sahl Yassin',
    countryAr: 'السعودية',
    countryEn: 'Saudi Arabia',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Sahl_Yassin_128kbps',
    isCustom: true,
  },

  // Egypt (Ayah-by-Ayah)
  {
    id: 'husary',
    nameAr: 'محمود خليل الحصري (مرتل)',
    nameEn: 'Mahmoud Khalil Al-Husary (Murattal)',
    countryAr: 'مصر',
    countryEn: 'Egypt',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Husary_128kbps',
    isCustom: true,
  },
  {
    id: 'husary_mujawwad',
    nameAr: 'محمود خليل الحصري (مجود)',
    nameEn: 'Mahmoud Khalil Al-Husary (Mujawwad)',
    countryAr: 'مصر',
    countryEn: 'Egypt',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Husary_128kbps_Mujawwad',
    isCustom: true,
  },
  {
    id: 'husary_muallim',
    nameAr: 'محمود خليل الحصري (المعلم)',
    nameEn: 'Mahmoud Khalil Al-Husary (Teacher)',
    countryAr: 'مصر',
    countryEn: 'Egypt',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Husary_Muallim_128kbps',
    isCustom: true,
  },
  {
    id: 'minshawi',
    nameAr: 'محمد صديق المنشاوي (مرتل)',
    nameEn: 'Mohamed Siddiq Al-Minshawi (Murattal)',
    countryAr: 'مصر',
    countryEn: 'Egypt',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Minshawy_Murattal_128kbps',
    isCustom: true,
  },
  {
    id: 'minshawi_mujawwad',
    nameAr: 'محمد صديق المنشاوي (مجود)',
    nameEn: 'Mohamed Siddiq Al-Minshawi (Mujawwad)',
    countryAr: 'مصر',
    countryEn: 'Egypt',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Minshawy_Mujawwad_192kbps',
    isCustom: true,
  },
  {
    id: 'abdulbasit',
    nameAr: 'عبد الباسط عبد الصمد (مرتل)',
    nameEn: 'Abdul Basit Abdul Samad (Murattal)',
    countryAr: 'مصر',
    countryEn: 'Egypt',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Abdul_Basit_Murattal_192kbps',
    isCustom: true,
  },
  {
    id: 'abdulbasit_mujawwad',
    nameAr: 'عبد الباسط عبد الصمد (مجود)',
    nameEn: 'Abdul Basit Abdul Samad (Mujawwad)',
    countryAr: 'مصر',
    countryEn: 'Egypt',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Abdul_Basit_Mujawwad_128kbps',
    isCustom: true,
  },
  {
    id: 'mustafa_ismail',
    nameAr: 'مصطفى إسماعيل',
    nameEn: 'Mustafa Ismail',
    countryAr: 'مصر',
    countryEn: 'Egypt',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Mustafa_Ismail_48kbps',
    isCustom: true,
  },
  {
    id: 'banna',
    nameAr: 'محمود علي البنا',
    nameEn: 'Mahmoud Ali Al-Banna',
    countryAr: 'مصر',
    countryEn: 'Egypt',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/mahmoud_ali_al_banna_32kbps',
    isCustom: true,
  },
  {
    id: 'tablawi',
    nameAr: 'محمد محمود الطبلاوي',
    nameEn: 'Mohamed Mahmoud Al-Tablawi',
    countryAr: 'مصر',
    countryEn: 'Egypt',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Mohammad_al_Tablaway_128kbps',
    isCustom: true,
  },
  {
    id: 'jibreel',
    nameAr: 'محمد جبريل',
    nameEn: 'Muhammad Jibreel',
    countryAr: 'مصر',
    countryEn: 'Egypt',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Muhammad_Jibreel_128kbps',
    isCustom: true,
  },

  // Syria, Yemen, UAE, Bosnia
  {
    id: 'ayman_sowaid',
    nameAr: 'أيمن سويد',
    nameEn: 'Ayman Sowaid',
    countryAr: 'سوريا',
    countryEn: 'Syria',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Ayman_Sowaid_64kbps',
    isCustom: true,
  },
  {
    id: 'fares',
    nameAr: 'فارس عباد',
    nameEn: 'Fares Abbad',
    countryAr: 'اليمن',
    countryEn: 'Yemen',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Fares_Abbad_64kbps',
    isCustom: true,
  },
  {
    id: 'shatri',
    nameAr: 'أبو بكر الشاطري',
    nameEn: 'Abu Bakr Al-Shatri',
    countryAr: 'السعودية',
    countryEn: 'Saudi Arabia',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Abu_Bakr_Ash-Shaatree_128kbps',
    isCustom: true,
  },
  {
    id: 'bukhatir',
    nameAr: 'صلاح بوخاطر',
    nameEn: 'Salah Bukhatir',
    countryAr: 'الإمارات',
    countryEn: 'UAE',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Salaah_AbdulRahman_Bukhatir_128kbps',
    isCustom: true,
  },
  {
    id: 'tunaiji',
    nameAr: 'خليفة الطنيجي',
    nameEn: 'Khalifa Al-Tunaiji',
    countryAr: 'الإمارات',
    countryEn: 'UAE',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/khalefa_al_tunaiji_64kbps',
    isCustom: true,
  },
  {
    id: 'aziz_alili',
    nameAr: 'عزيز عليلي',
    nameEn: 'Aziz Alili',
    countryAr: 'البوسنة',
    countryEn: 'Bosnia',
    audioType: 'ayah',
    baseUrl: 'https://everyayah.com/data/Aziz_Alili_128kbps',
    isCustom: true,
  },
];

const CUSTOM_RECITERS_KEY = 'rattil_custom_reciters_v2';
const GLOBAL_CATALOG_IDB_KEY = 'rattil_global_reciters_catalog_v2';

export const loadSavedCustomReciters = (): Reciter[] => {
  try {
    const raw = safeStorage.getItem(CUSTOM_RECITERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const getAllReciters = (): Reciter[] => {
  const custom = loadSavedCustomReciters();
  const seen = new Set(builtInReciters.map((r) => r.id));
  return [...builtInReciters, ...custom.filter((c) => !seen.has(c.id))];
};

export const saveCustomReciters = (newItems: Reciter[]): Reciter[] => {
  const existing = loadSavedCustomReciters();
  const map = new Map<string, Reciter>();
  for (const r of existing) map.set(r.id, r);
  for (const r of newItems) {
    if (!builtInReciters.some((b) => b.id === r.id)) {
      map.set(r.id, { ...r, isCustom: true });
    }
  }
  const merged = Array.from(map.values());
  safeStorage.setItem(CUSTOM_RECITERS_KEY, JSON.stringify(merged));
  return getAllReciters();
};

export const removeCustomReciter = (reciterId: string): Reciter[] => {
  const existing = loadSavedCustomReciters().filter((r) => r.id !== reciterId);
  safeStorage.setItem(CUSTOM_RECITERS_KEY, JSON.stringify(existing));
  return getAllReciters();
};

export const reciters = builtInReciters;

export const getReciterById = (id: string, pool?: Reciter[]): Reciter => {
  const list = pool || getAllReciters();
  return list.find((r) => r.id === id) || builtInReciters[0];
};

export const getAyahAudioUrl = (
  reciter: Reciter,
  surahNumber: number,
  ayahNumberInSurah: number,
  globalAyahNumber?: number
): string => {
  const effectiveReciter = reciter.audioType === 'ayah' ? reciter : builtInReciters[0];
  if (effectiveReciter.audioFormat === 'alquran_global' && globalAyahNumber) {
    return `${effectiveReciter.baseUrl}/${globalAyahNumber}.mp3`;
  }
  const s = String(surahNumber).padStart(3, '0');
  const a = String(ayahNumberInSurah).padStart(3, '0');
  return `${effectiveReciter.baseUrl}/${s}${a}.mp3`;
};

export const getSurahAudioUrl = (reciter: Reciter, surahNumber: number): string | null => {
  if (reciter.availableSurahs && !reciter.availableSurahs.includes(surahNumber)) {
    return null;
  }
  const cleanBase = reciter.baseUrl.endsWith('/') ? reciter.baseUrl.slice(0, -1) : reciter.baseUrl;
  // AlQuran Cloud surah-by-surah uses unpadded surah number (1.mp3), whereas MP3Quran uses 001.mp3
  if (reciter.audioFormat === 'alquran_global') {
    return `${cleanBase}/${surahNumber}.mp3`;
  }
  const s = String(surahNumber).padStart(3, '0');
  return `${cleanBase}/${s}.mp3`;
};

// --- Smart Arabic / English Reciter Name Normalization & Fuzzy Search ---

const HONORIFIC_WORDS = new Set([
  'الشيخ',
  'شيخ',
  'القارئ',
  'قارئ',
  'الامام',
  'امام',
  'الدكتور',
  'دكتور',
  'المقرئ',
  'مقرئ',
  'سوره',
  'sheikh',
  'qari',
  'imam',
  'dr',
  'al',
]);

export const normalizeReciterText = (raw: string): string => {
  return stripTashkeel(raw)
    .toLowerCase()
    .replace(/[^\u0600-\u06FFa-z0-9\s]/g, ' ')
    .replace(/\bعبد\s+/g, 'عبد')
    .replace(/\bابو\s+/g, 'ابو')
    .replace(/\s+/g, ' ')
    .trim();
};

const stripAlPrefix = (w: string) => (w.length > 3 && w.startsWith('ال') ? w.slice(2) : w);

const smallEditDistance = (a: string, b: string): number => {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 2) return 3;
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = i - 1;
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = a[i - 1] === b[j - 1] ? prev : 1 + Math.min(prev, dp[j], dp[j - 1]);
      prev = tmp;
    }
  }
  return dp[b.length];
};

export const scoreReciterMatch = (reciter: Reciter, rawQuery: string): number => {
  const normQuery = normalizeReciterText(rawQuery);
  if (!normQuery) return 1;

  const queryTokens = normQuery
    .split(' ')
    .filter((w) => w.length > 0 && !HONORIFIC_WORDS.has(w));
  if (queryTokens.length === 0) return 0;

  const targetFull = normalizeReciterText(
    `${reciter.nameAr} ${reciter.nameEn} ${reciter.countryAr} ${reciter.countryEn}`
  );
  const targetTokens = targetFull.split(' ').filter(Boolean);

  const cleanJoinedQuery = queryTokens.join(' ');
  const normAr = normalizeReciterText(reciter.nameAr);
  const normEn = normalizeReciterText(reciter.nameEn);

  if (normAr === cleanJoinedQuery || normEn === cleanJoinedQuery) return 200;
  if (normAr.includes(cleanJoinedQuery) || normEn.includes(cleanJoinedQuery)) return 140;

  // Token-by-token match: EVERY query token must match some token in target
  let totalTokenScore = 0;
  for (const qt of queryTokens) {
    const qtBare = stripAlPrefix(qt);
    let bestForToken = 0;

    for (const tt of targetTokens) {
      const ttBare = stripAlPrefix(tt);
      if (qt === tt || qtBare === ttBare) {
        bestForToken = Math.max(bestForToken, 40);
      } else if (tt.startsWith(qt) || ttBare.startsWith(qtBare)) {
        bestForToken = Math.max(bestForToken, 30);
      } else if (qt.length >= 2 && (tt.includes(qt) || ttBare.includes(qtBare))) {
        bestForToken = Math.max(bestForToken, 22);
      } else if (qtBare.length >= 4 && smallEditDistance(qtBare, ttBare) <= 1) {
        bestForToken = Math.max(bestForToken, 14);
      }
    }

    if (bestForToken === 0) return 0;
    totalTokenScore += bestForToken;
  }

  return 50 + totalTokenScore;
};

// Cached Global Catalog (MP3Quran reciters + recent_reads + all moshafs)
let memoryGlobalCatalog: Reciter[] | null = null;
let catalogLoadPromise: Promise<Reciter[]> | null = null;
let alQuranEditionsCache: any[] | null = null;
const timingCache = new Map<string, AyahTiming[]>();

const buildMp3QuranMoshafReciters = (
  arEntries: any[],
  enMap: Map<number, string>,
  timedIds: Set<number>
): Reciter[] => {
  const list: Reciter[] = [];
  const seenServer = new Set<string>();

  for (const r of arEntries) {
    const moshafs = Array.isArray(r?.moshaf) ? r.moshaf : [];
    for (let mIdx = 0; mIdx < moshafs.length; mIdx++) {
      const m = moshafs[mIdx];
      if (!m?.server) continue;
      const serverUrl = String(m.server).replace(/\/+$/, '');
      if (seenServer.has(serverUrl)) continue;
      seenServer.add(serverUrl);

      const surahList = m.surah_list
        ? String(m.surah_list)
            .split(',')
            .map((n: string) => parseInt(n.trim(), 10))
            .filter((n: number) => Number.isFinite(n))
        : undefined;

      const rewayaTag = m.name ? String(m.name).trim() : '';
      const hasMultiple = moshafs.length > 1 && rewayaTag;
      const displayAr = hasMultiple ? `${r.name} (${rewayaTag})` : String(r.name);
      const enBase = enMap.get(r.id) || r.name;
      const displayEn = hasMultiple ? `${enBase} (${rewayaTag})` : enBase;

      list.push({
        id: mIdx === 0 ? `mp3q_${r.id}` : `mp3q_${r.id}_m${m.id || mIdx}`,
        nameAr: displayAr,
        nameEn: displayEn,
        countryAr: rewayaTag || 'تلاوة صوتية',
        countryEn: 'MP3Quran',
        audioType: 'surah',
        baseUrl: serverUrl,
        availableSurahs: surahList && surahList.length < 114 ? surahList : undefined,
        mp3ReadId: timedIds.has(Number(r.id)) && mIdx === 0 ? Number(r.id) : undefined,
        isCustom: true,
      });
    }
  }
  return list;
};

export const preloadGlobalReciterCatalog = async (): Promise<Reciter[]> => {
  if (memoryGlobalCatalog && memoryGlobalCatalog.length > 0) {
    return memoryGlobalCatalog;
  }
  if (catalogLoadPromise) return catalogLoadPromise;

  catalogLoadPromise = (async () => {
    // Check IndexedDB cache first (refreshes cleanly if empty)
    try {
      const cached = await get<Reciter[]>(GLOBAL_CATALOG_IDB_KEY);
      if (Array.isArray(cached) && cached.length > 200) {
        memoryGlobalCatalog = cached;
        return cached;
      }
    } catch {
      // ignore idb errors
    }

    try {
      const [arRes, enRes, recentArRes, recentEnRes, timingRes] = await Promise.all([
        fetch('https://www.mp3quran.net/api/v3/reciters?language=ar').then((r) => r.json()),
        fetch('https://www.mp3quran.net/api/v3/reciters?language=en')
          .then((r) => r.json())
          .catch(() => ({ reciters: [] })),
        fetch('https://www.mp3quran.net/api/v3/recent_reads?language=ar')
          .then((r) => r.json())
          .catch(() => ({ reads: [] })),
        fetch('https://www.mp3quran.net/api/v3/recent_reads?language=en')
          .then((r) => r.json())
          .catch(() => ({ reads: [] })),
        fetch('https://www.mp3quran.net/api/v3/ayat_timing/reads')
          .then((r) => r.json())
          .catch(() => []),
      ]);

      const enMap = new Map<number, string>();
      for (const er of [...(enRes?.reciters || []), ...(recentEnRes?.reads || [])]) {
        if (er?.id && er?.name) enMap.set(Number(er.id), String(er.name));
      }

      const timedIds = new Set<number>(
        Array.isArray(timingRes) ? timingRes.map((t: any) => Number(t.id)) : []
      );

      const combinedEntries = [
        ...(Array.isArray(arRes?.reciters) ? arRes.reciters : []),
        ...(Array.isArray(recentArRes?.reads) ? recentArRes.reads : []),
      ];

      const catalog = buildMp3QuranMoshafReciters(combinedEntries, enMap, timedIds);
      if (catalog.length > 0) {
        memoryGlobalCatalog = catalog;
        try {
          await set(GLOBAL_CATALOG_IDB_KEY, catalog);
        } catch {
          // ignore idb quota errors
        }
      }
      return catalog;
    } catch {
      return [];
    } finally {
      catalogLoadPromise = null;
    }
  })();

  return catalogLoadPromise;
};

// Secondary live-verified AlQuran Cloud fallback when not matched in MP3Quran
async function verifyAudioUrlPlayable(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { method: 'HEAD' });
    if (res.ok) return true;
  } catch {
    // Some CDNs disallow HEAD or fail CORS preflight; fallback to minimal byte range check
  }
  try {
    const res = await fetch(url, { headers: { Range: 'bytes=0-1' } });
    return res.ok || res.status === 206;
  } catch {
    return false;
  }
}

async function searchVerifiedAlQuranCloudFallback(query: string): Promise<Reciter[]> {
  try {
    if (!alQuranEditionsCache) {
      const res = await fetch('https://api.alquran.cloud/v1/edition?format=audio');
      const json = await res.json();
      alQuranEditionsCache = (json?.data || []).filter((e: any) => e.language === 'ar');
    }

    const candidates: Reciter[] = [];
    for (const ed of alQuranEditionsCache || []) {
      const isAyah = ed.type === 'versebyverse';
      const candidate: Reciter = {
        id: `alq_${ed.identifier}`,
        nameAr: ed.name || ed.englishName,
        nameEn: ed.englishName || ed.name,
        countryAr: isAyah ? 'آية بآية (مكتبة عالمية)' : 'تلاوة صوتية (مكتبة عالمية)',
        countryEn: 'AlQuran Cloud',
        audioType: isAyah ? 'ayah' : 'surah',
        audioFormat: 'alquran_global',
        baseUrl: isAyah
          ? `https://cdn.islamic.network/quran/audio/128/${ed.identifier}`
          : `https://cdn.islamic.network/quran/audio-surah/128/${ed.identifier}`,
        isCustom: true,
      };
      const score = scoreReciterMatch(candidate, query);
      if (score > 0) {
        candidates.push(candidate);
      }
    }

    const verified: Reciter[] = [];
    // Verify top candidates live so we never add a 403 broken audio source
    await Promise.all(
      candidates.slice(0, 6).map(async (c) => {
        const probeUrl = `${c.baseUrl}/1.mp3`;
        const ok = await verifyAudioUrlPlayable(probeUrl);
        if (ok) verified.push(c);
      })
    );
    return verified;
  } catch {
    return [];
  }
}

export const fetchGlobalReciterMatches = async (query: string): Promise<Reciter[]> => {
  const norm = normalizeReciterText(query);
  if (norm.length < 2) return [];

  const featuredScored = searchableFeaturedReciters
    .map((r) => ({ reciter: r, score: scoreReciterMatch(r, query) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((item) => item.reciter);

  const catalog = await preloadGlobalReciterCatalog();
  const catalogScored = catalog
    .map((r) => ({ reciter: r, score: scoreReciterMatch(r, query) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 20)
    .map((item) => item.reciter);

  const combined: Reciter[] = [];
  const seenIds = new Set<string>();
  for (const r of [...featuredScored, ...catalogScored]) {
    if (!seenIds.has(r.id)) {
      seenIds.add(r.id);
      combined.push(r);
    }
    if (combined.length >= 24) break;
  }

  if (combined.length > 0) {
    return combined;
  }

  // Fallback to secondary global catalog with live HTTP 200 verification
  return await searchVerifiedAlQuranCloudFallback(query);
};

export const fetchAyahTimingsForSurah = async (
  mp3ReadId: number,
  surahNumber: number
): Promise<AyahTiming[] | null> => {
  const key = `${mp3ReadId}_${surahNumber}`;
  if (timingCache.has(key)) {
    return timingCache.get(key) || null;
  }
  try {
    const res = await fetch(
      `https://www.mp3quran.net/api/v3/ayat_timing?surah=${surahNumber}&read=${mp3ReadId}`
    );
    if (!res.ok) return null;
    const data = await res.json();
    if (Array.isArray(data) && data.length > 0) {
      const parsed: AyahTiming[] = data.map((d: any) => ({
        ayah: Number(d.ayah),
        start_time: Number(d.start_time),
        end_time: Number(d.end_time),
      }));
      timingCache.set(key, parsed);
      return parsed;
    }
  } catch {
    // fallback to proportional seeking
  }
  return null;
};

// Proportional timestamp estimator for non-timed surah reciters (e.g. Islam Sobhi)
export const estimateAyahTimeRange = (
  ayahTexts: string[],
  targetIndex: number,
  durationSecs: number,
  surahNumber: number
): { startSec: number; endSec: number } => {
  if (!Number.isFinite(durationSecs) || durationSecs <= 0 || ayahTexts.length === 0) {
    return { startSec: 0, endSec: 0 };
  }
  const bismillahOffset =
    surahNumber !== 1 && surahNumber !== 9 && durationSecs > 12 ? 4.5 : 0;
  const usableDuration = Math.max(1, durationSecs - bismillahOffset);

  const weights = ayahTexts.map((txt) => Math.max(8, stripTashkeel(txt).length));
  const totalWeight = weights.reduce((acc, w) => acc + w, 0);

  let prefixWeight = 0;
  for (let i = 0; i < targetIndex; i++) {
    prefixWeight += weights[i];
  }
  const targetWeight = weights[targetIndex] || 8;

  const startSec =
    targetIndex === 0 && surahNumber !== 1 && surahNumber !== 9
      ? 0
      : bismillahOffset + (prefixWeight / totalWeight) * usableDuration;
  const endSec =
    bismillahOffset + ((prefixWeight + targetWeight) / totalWeight) * usableDuration;

  return { startSec, endSec };
};
