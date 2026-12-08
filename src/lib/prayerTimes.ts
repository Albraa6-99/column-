import { AdhanConfig, PrayerKey } from '../types';
import { safeStorage } from './safeStorage';

export interface AdhanCityOption {
  id: string;
  countryCode: string;
  countryAr: string;
  countryEn: string;
  nameAr: string;
  nameEn: string;
  latitude: number;
  longitude: number;
  methodId: number;
}

export const ADHAN_CALC_METHODS: Array<{ id: number; nameAr: string; nameEn: string }> = [
  { id: 4, nameAr: 'أم القرى (مكة المكرمة)', nameEn: 'Umm Al-Qura University, Makkah' },
  { id: 5, nameAr: 'الهيئة المصرية العامة للمساحة', nameEn: 'Egyptian General Authority of Survey' },
  { id: 3, nameAr: 'رابطة العالم الإسلامي', nameEn: 'Muslim World League' },
  { id: 2, nameAr: 'الجمعية الإسلامية لأمريكا الشمالية (ISNA)', nameEn: 'Islamic Society of North America (ISNA)' },
  { id: 1, nameAr: 'جامعة العلوم الإسلامية بكراتشي', nameEn: 'University of Islamic Sciences, Karachi' },
  { id: 8, nameAr: 'منطقة الخليج', nameEn: 'Gulf Region' },
  { id: 9, nameAr: 'الكويت', nameEn: 'Kuwait' },
  { id: 10, nameAr: 'قطر', nameEn: 'Qatar' },
  { id: 11, nameAr: 'سنغافورة / ماليزيا', nameEn: 'Majlis Ugama Islam Singapura' },
  { id: 13, nameAr: 'رئاسة الشؤون الدينية التركية', nameEn: 'Diyanet İşleri Başkanlığı, Turkey' },
  { id: 16, nameAr: 'دبي', nameEn: 'Dubai' },
  { id: 21, nameAr: 'المغرب', nameEn: 'Morocco' },
];

export const ADHAN_CITIES: AdhanCityOption[] = [
  { id: 'makkah', countryCode: 'SA', countryAr: 'السعودية', countryEn: 'Saudi Arabia', nameAr: 'مكة المكرمة', nameEn: 'Makkah', latitude: 21.4225, longitude: 39.8262, methodId: 4 },
  { id: 'madinah', countryCode: 'SA', countryAr: 'السعودية', countryEn: 'Saudi Arabia', nameAr: 'المدينة المنورة', nameEn: 'Madinah', latitude: 24.4672, longitude: 39.6112, methodId: 4 },
  { id: 'riyadh', countryCode: 'SA', countryAr: 'السعودية', countryEn: 'Saudi Arabia', nameAr: 'الرياض', nameEn: 'Riyadh', latitude: 24.7136, longitude: 46.6753, methodId: 4 },
  { id: 'jeddah', countryCode: 'SA', countryAr: 'السعودية', countryEn: 'Saudi Arabia', nameAr: 'جدة', nameEn: 'Jeddah', latitude: 21.4858, longitude: 39.1925, methodId: 4 },
  { id: 'cairo', countryCode: 'EG', countryAr: 'مصر', countryEn: 'Egypt', nameAr: 'القاهرة', nameEn: 'Cairo', latitude: 30.0444, longitude: 31.2357, methodId: 5 },
  { id: 'alexandria', countryCode: 'EG', countryAr: 'مصر', countryEn: 'Egypt', nameAr: 'الإسكندرية', nameEn: 'Alexandria', latitude: 31.2001, longitude: 29.9187, methodId: 5 },
  { id: 'jerusalem', countryCode: 'PS', countryAr: 'فلسطين', countryEn: 'Palestine', nameAr: 'القدس', nameEn: 'Al-Quds', latitude: 31.7767, longitude: 35.2345, methodId: 3 },
  { id: 'amman', countryCode: 'JO', countryAr: 'الأردن', countryEn: 'Jordan', nameAr: 'عمّان', nameEn: 'Amman', latitude: 31.9454, longitude: 35.9284, methodId: 3 },
  { id: 'kuwait', countryCode: 'KW', countryAr: 'الكويت', countryEn: 'Kuwait', nameAr: 'مدينة الكويت', nameEn: 'Kuwait City', latitude: 29.3759, longitude: 47.9774, methodId: 9 },
  { id: 'dubai', countryCode: 'AE', countryAr: 'الإمارات', countryEn: 'UAE', nameAr: 'دبي', nameEn: 'Dubai', latitude: 25.2048, longitude: 55.2708, methodId: 16 },
  { id: 'abudhabi', countryCode: 'AE', countryAr: 'الإمارات', countryEn: 'UAE', nameAr: 'أبوظبي', nameEn: 'Abu Dhabi', latitude: 24.4539, longitude: 54.3773, methodId: 8 },
  { id: 'doha', countryCode: 'QA', countryAr: 'قطر', countryEn: 'Qatar', nameAr: 'الدوحة', nameEn: 'Doha', latitude: 25.2854, longitude: 51.531, methodId: 10 },
  { id: 'manama', countryCode: 'BH', countryAr: 'البحرين', countryEn: 'Bahrain', nameAr: 'المنامة', nameEn: 'Manama', latitude: 26.2285, longitude: 50.586, methodId: 8 },
  { id: 'muscat', countryCode: 'OM', countryAr: 'عُمان', countryEn: 'Oman', nameAr: 'مسقط', nameEn: 'Muscat', latitude: 23.588, longitude: 58.3829, methodId: 8 },
  { id: 'damascus', countryCode: 'SY', countryAr: 'سوريا', countryEn: 'Syria', nameAr: 'دمشق', nameEn: 'Damascus', latitude: 33.5138, longitude: 36.2765, methodId: 3 },
  { id: 'beirut', countryCode: 'LB', countryAr: 'لبنان', countryEn: 'Lebanon', nameAr: 'بيروت', nameEn: 'Beirut', latitude: 33.8938, longitude: 35.5018, methodId: 3 },
  { id: 'baghdad', countryCode: 'IQ', countryAr: 'العراق', countryEn: 'Iraq', nameAr: 'بغداد', nameEn: 'Baghdad', latitude: 33.3152, longitude: 44.3661, methodId: 3 },
  { id: 'sanaa', countryCode: 'YE', countryAr: 'اليمن', countryEn: 'Yemen', nameAr: 'صنعاء', nameEn: 'Sanaa', latitude: 15.3694, longitude: 44.191, methodId: 4 },
  { id: 'rabat', countryCode: 'MA', countryAr: 'المغرب', countryEn: 'Morocco', nameAr: 'الرباط', nameEn: 'Rabat', latitude: 34.0209, longitude: -6.8416, methodId: 21 },
  { id: 'casablanca', countryCode: 'MA', countryAr: 'المغرب', countryEn: 'Morocco', nameAr: 'الدار البيضاء', nameEn: 'Casablanca', latitude: 33.5731, longitude: -7.5898, methodId: 21 },
  { id: 'algiers', countryCode: 'DZ', countryAr: 'الجزائر', countryEn: 'Algeria', nameAr: 'الجزائر العاصمة', nameEn: 'Algiers', latitude: 36.7538, longitude: 3.0588, methodId: 3 },
  { id: 'tunis', countryCode: 'TN', countryAr: 'تونس', countryEn: 'Tunisia', nameAr: 'تونس العاصمة', nameEn: 'Tunis', latitude: 36.8065, longitude: 10.1815, methodId: 3 },
  { id: 'tripoli', countryCode: 'LY', countryAr: 'ليبيا', countryEn: 'Libya', nameAr: 'طرابلس', nameEn: 'Tripoli', latitude: 32.8872, longitude: 13.1913, methodId: 5 },
  { id: 'khartoum', countryCode: 'SD', countryAr: 'السودان', countryEn: 'Sudan', nameAr: 'الخرطوم', nameEn: 'Khartoum', latitude: 15.5007, longitude: 32.5599, methodId: 5 },
  { id: 'istanbul', countryCode: 'TR', countryAr: 'تركيا', countryEn: 'Turkey', nameAr: 'إسطنبول', nameEn: 'Istanbul', latitude: 41.0082, longitude: 28.9784, methodId: 13 },
  { id: 'jakarta', countryCode: 'ID', countryAr: 'إندونيسيا', countryEn: 'Indonesia', nameAr: 'جاكرتا', nameEn: 'Jakarta', latitude: -6.2088, longitude: 106.8456, methodId: 11 },
  { id: 'kualalumpur', countryCode: 'MY', countryAr: 'ماليزيا', countryEn: 'Malaysia', nameAr: 'كوالالمبور', nameEn: 'Kuala Lumpur', latitude: 3.139, longitude: 101.6869, methodId: 11 },
  { id: 'karachi', countryCode: 'PK', countryAr: 'باكستان', countryEn: 'Pakistan', nameAr: 'كراتشي', nameEn: 'Karachi', latitude: 24.8607, longitude: 67.0011, methodId: 1 },
  { id: 'london', countryCode: 'GB', countryAr: 'بريطانيا', countryEn: 'United Kingdom', nameAr: 'لندن', nameEn: 'London', latitude: 51.5072, longitude: -0.1276, methodId: 3 },
  { id: 'paris', countryCode: 'FR', countryAr: 'فرنسا', countryEn: 'France', nameAr: 'باريس', nameEn: 'Paris', latitude: 48.8566, longitude: 2.3522, methodId: 3 },
  { id: 'berlin', countryCode: 'DE', countryAr: 'ألمانيا', countryEn: 'Germany', nameAr: 'برلين', nameEn: 'Berlin', latitude: 52.52, longitude: 13.405, methodId: 3 },
  { id: 'newyork', countryCode: 'US', countryAr: 'أمريكا', countryEn: 'United States', nameAr: 'نيويورك', nameEn: 'New York', latitude: 40.7128, longitude: -74.006, methodId: 2 },
  { id: 'toronto', countryCode: 'CA', countryAr: 'كندا', countryEn: 'Canada', nameAr: 'تورونتو', nameEn: 'Toronto', latitude: 43.6532, longitude: -79.3832, methodId: 2 },
];

export type PrayerTimesMap = Record<PrayerKey, string>;

export interface PrayerScheduleResult {
  times: PrayerTimesMap;
  hijriDateAr?: string;
  hijriDateEn?: string;
  source: 'aladhan_api' | 'cached' | 'offline_solar';
}

const CACHE_PREFIX = 'rattil_prayer_times_v1:';

const pad2 = (n: number): string => String(Math.floor(n)).padStart(2, '0');

const normalizeHHMM = (raw: string): string => {
  const m = String(raw || '').match(/(\d{1,2}):(\d{2})/);
  if (!m) return '05:00';
  const h = Math.max(0, Math.min(23, Number(m[1])));
  const min = Math.max(0, Math.min(59, Number(m[2])));
  return `${pad2(h)}:${pad2(min)}`;
};

const formatHoursToHHMM = (decimalHours: number): string => {
  let h = decimalHours % 24;
  if (h < 0) h += 24;
  const hrs = Math.floor(h);
  const mins = Math.round((h - hrs) * 60);
  if (mins >= 60) {
    return `${pad2((hrs + 1) % 24)}:00`;
  }
  return `${pad2(hrs)}:${pad2(mins)}`;
};

/**
 * Lightweight zero-dependency astronomical prayer time approximation used strictly as offline fallback.
 */
export function computeOfflineSolarPrayerTimes(
  latitude: number,
  longitude: number,
  date: Date = new Date()
): PrayerTimesMap {
  const start = new Date(date.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((date.getTime() - start.getTime()) / 86400000);
  const gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1);
  const eqTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));
  const decl =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma);

  const tzOffsetHours = -date.getTimezoneOffset() / 60;
  const solarNoonMin = 720 - 4 * longitude - eqTime + tzOffsetHours * 60;
  const solarNoonH = solarNoonMin / 60;

  const latRad = (latitude * Math.PI) / 180;
  const hourAngleForElevation = (elevDeg: number): number => {
    const elevRad = (elevDeg * Math.PI) / 180;
    const cosHa =
      (Math.sin(elevRad) - Math.sin(latRad) * Math.sin(decl)) /
      (Math.cos(latRad) * Math.cos(decl));
    const clamped = Math.max(-0.98, Math.min(0.98, cosHa));
    return (Math.acos(clamped) * 180) / Math.PI / 15;
  };

  const fajrHa = hourAngleForElevation(-18);
  const sunsetHa = hourAngleForElevation(-0.833);
  const ishaHa = hourAngleForElevation(-17.5);
  // Standard Shafi/Jumhur Asr shadow factor = 1
  const asrShadowAngleRad = Math.atan(1 / (1 + Math.tan(Math.abs(latRad - decl))));
  const asrHa = hourAngleForElevation((asrShadowAngleRad * 180) / Math.PI);

  return {
    fajr: formatHoursToHHMM(solarNoonH - fajrHa),
    dhuhr: formatHoursToHHMM(solarNoonH + 0.05),
    asr: formatHoursToHHMM(solarNoonH + asrHa),
    maghrib: formatHoursToHHMM(solarNoonH + sunsetHa),
    isha: formatHoursToHHMM(solarNoonH + ishaHa),
  };
}

export function applyManualOverrides(
  base: PrayerTimesMap,
  manual: AdhanConfig['manualTimes']
): PrayerTimesMap {
  const out: PrayerTimesMap = { ...base };
  (['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as PrayerKey[]).forEach((key) => {
    const override = manual?.[key];
    if (override && /^\d{1,2}:\d{2}$/.test(override.trim())) {
      out[key] = normalizeHHMM(override.trim());
    }
  });
  return out;
}

export async function fetchPrayerTimesForConfig(
  config: AdhanConfig,
  date: Date = new Date()
): Promise<PrayerScheduleResult> {
  const y = date.getFullYear();
  const m = pad2(date.getMonth() + 1);
  const d = pad2(date.getDate());
  const dateKey = `${y}-${m}-${d}`;
  const cacheKey = `${CACHE_PREFIX}${dateKey}:${config.latitude.toFixed(2)}:${config.longitude.toFixed(
    2
  )}:${config.methodId}`;

  const rawCached = safeStorage.getItem(cacheKey);
  if (rawCached) {
    try {
      const parsed = JSON.parse(rawCached);
      if (parsed?.times?.fajr && parsed?.times?.isha) {
        return {
          times: applyManualOverrides(parsed.times, config.manualTimes),
          hijriDateAr: parsed.hijriDateAr,
          hijriDateEn: parsed.hijriDateEn,
          source: 'cached',
        };
      }
    } catch {
      // ignore corrupted cache
    }
  }

  try {
    const url = `https://api.aladhan.com/v1/timings/${d}-${m}-${y}?latitude=${encodeURIComponent(
      config.latitude
    )}&longitude=${encodeURIComponent(config.longitude)}&method=${encodeURIComponent(config.methodId)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (res.ok) {
      const json: any = await res.json();
      const timings = json?.data?.timings;
      const hijri = json?.data?.date?.hijri;
      if (timings?.Fajr && timings?.Dhuhr && timings?.Asr && timings?.Maghrib && timings?.Isha) {
        const fetchedTimes: PrayerTimesMap = {
          fajr: normalizeHHMM(timings.Fajr),
          dhuhr: normalizeHHMM(timings.Dhuhr),
          asr: normalizeHHMM(timings.Asr),
          maghrib: normalizeHHMM(timings.Maghrib),
          isha: normalizeHHMM(timings.Isha),
        };
        const hijriDateAr = hijri
          ? `${hijri.day} ${hijri.month?.ar || ''} ${hijri.year} هـ`.trim()
          : undefined;
        const hijriDateEn = hijri
          ? `${hijri.day} ${hijri.month?.en || ''} ${hijri.year} AH`.trim()
          : undefined;
        safeStorage.setItem(
          cacheKey,
          JSON.stringify({ times: fetchedTimes, hijriDateAr, hijriDateEn })
        );
        return {
          times: applyManualOverrides(fetchedTimes, config.manualTimes),
          hijriDateAr,
          hijriDateEn,
          source: 'aladhan_api',
        };
      }
    }
  } catch {
    // fallback below
  }

  const solar = computeOfflineSolarPrayerTimes(config.latitude, config.longitude, date);
  return {
    times: applyManualOverrides(solar, config.manualTimes),
    source: 'offline_solar',
  };
}

export interface NextPrayerInfo {
  key: PrayerKey;
  timeHHMM: string;
  remainingSec: number;
  remainingFormatted: string;
  isTomorrow: boolean;
}

export function getNextPrayerInfo(
  times: PrayerTimesMap,
  enabledPrayers: Record<PrayerKey, boolean>,
  now: Date = new Date()
): NextPrayerInfo {
  const order: PrayerKey[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
  const nowTotalSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();

  const activeOrder = order.filter((k) => enabledPrayers[k] !== false);
  const candidates = activeOrder.length > 0 ? activeOrder : order;

  for (const key of candidates) {
    const [hh, mm] = times[key].split(':').map((n) => parseInt(n, 10));
    if (!Number.isFinite(hh) || !Number.isFinite(mm)) continue;
    const targetSec = hh * 3600 + mm * 60;
    if (targetSec > nowTotalSec) {
      const diff = targetSec - nowTotalSec;
      const h = Math.floor(diff / 3600);
      const m = Math.floor((diff % 3600) / 60);
      const s = diff % 60;
      return {
        key,
        timeHHMM: times[key],
        remainingSec: diff,
        remainingFormatted: `${pad2(h)}:${pad2(m)}:${pad2(s)}`,
        isTomorrow: false,
      };
    }
  }

  const firstKey = candidates[0] || 'fajr';
  const [hh, mm] = times[firstKey].split(':').map((n) => parseInt(n, 10));
  const targetSec = (Number.isFinite(hh) ? hh : 5) * 3600 + (Number.isFinite(mm) ? mm : 0) * 60;
  const diff = 86400 - nowTotalSec + targetSec;
  const h = Math.floor(diff / 3600);
  const m = Math.floor((diff % 3600) / 60);
  const s = diff % 60;
  return {
    key: firstKey,
    timeHHMM: times[firstKey],
    remainingSec: diff,
    remainingFormatted: `${pad2(h)}:${pad2(m)}:${pad2(s)}`,
    isTomorrow: true,
  };
}
