import JSZip from 'jszip';
import { jsPDF } from 'jspdf';
import { get, set } from 'idb-keyval';
import { AiVoiceGender, Theme } from '../types';
import { Ayah, fetchFullQuranForOffline, SurahData } from './quranUtils';
import { triggerBlobDownload, type AudioDownloadProgress } from './reciterAudioCache';

export interface TranslatedAyahEntry {
  numberInSurah: number;
  translation: string;
}

const TRANSLATION_CACHE_PREFIX = 'rattil_auth_trans_v2:';

const stripMarkup = (raw: string): string =>
  String(raw || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const fetchScholarlyFallbackMap = async (
  surahNumber: number,
  targetLang: 'ar' | 'en',
  signal?: AbortSignal
): Promise<Map<number, string>> => {
  const editions = targetLang === 'ar' ? ['ar.muyassar', 'ar.jalalayn'] : ['en.sahih', 'en.hilali'];
  for (const ed of editions) {
    try {
      const resp = await fetch(`https://api.alquran.cloud/v1/surah/${surahNumber}/${ed}`, {
        signal,
      });
      if (!resp.ok) continue;
      const json = await resp.json();
      const list = json?.data?.ayahs;
      if (Array.isArray(list) && list.length > 0) {
        const map = new Map<number, string>();
        for (const item of list) {
          const num = Number(item?.numberInSurah);
          const txt = stripMarkup(item?.text || '');
          if (num > 0 && txt) map.set(num, txt);
        }
        if (map.size > 0) return map;
      }
    } catch (e: any) {
      if (e?.name === 'AbortError') throw e;
    }
  }
  return new Map();
};

export const fetchAuthenticTranslationForAyahs = async (
  surahNumber: number,
  surahName: string,
  ayahs: Array<{ numberInSurah: number; text: string }>,
  targetLang: 'ar' | 'en',
  onChunkProgress?: (completed: number, total: number) => void,
  signal?: AbortSignal
): Promise<TranslatedAyahEntry[]> => {
  const results = new Map<number, string>();
  const missing: Array<{ numberInSurah: number; text: string }> = [];

  for (const a of ayahs) {
    const cacheKey = `${TRANSLATION_CACHE_PREFIX}${surahNumber}:${a.numberInSurah}:${targetLang}`;
    try {
      const cached = await get<string>(cacheKey);
      if (cached && cached.trim().length > 0) {
        results.set(a.numberInSurah, cached);
        continue;
      }
    } catch {
      // ignore idb errors
    }
    missing.push(a);
  }

  const total = ayahs.length;
  onChunkProgress?.(results.size, total);

  if (missing.length > 0) {
    let serverSucceeded = false;
    try {
      const CHUNK_SIZE = 300;
      for (let i = 0; i < missing.length; i += CHUNK_SIZE) {
        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
        const batch = missing.slice(i, i + CHUNK_SIZE);
        const res = await fetch('/api/quran/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            targetLang,
            surahNumber,
            surahName,
            ayahs: batch,
          }),
          signal,
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const json = await res.json();
        const items: TranslatedAyahEntry[] = Array.isArray(json?.items) ? json.items : [];
        for (const item of items) {
          const num = Number(item.numberInSurah);
          const txt = String(item.translation || '').trim();
          if (num > 0 && txt) {
            results.set(num, txt);
            try {
              await set(`${TRANSLATION_CACHE_PREFIX}${surahNumber}:${num}:${targetLang}`, txt);
            } catch {
              // ignore idb failure
            }
          }
        }
        onChunkProgress?.(results.size, total);
      }
      serverSucceeded = results.size > 0;
    } catch (e: any) {
      if (e?.name === 'AbortError') throw e;
    }

    if (!serverSucceeded || results.size < ayahs.length) {
      const directMap = await fetchScholarlyFallbackMap(surahNumber, targetLang, signal);
      for (const a of missing) {
        if (!results.has(a.numberInSurah)) {
          const txt = directMap.get(a.numberInSurah);
          if (txt) {
            results.set(a.numberInSurah, txt);
            try {
              await set(`${TRANSLATION_CACHE_PREFIX}${surahNumber}:${a.numberInSurah}:${targetLang}`, txt);
            } catch {
              // ignore
            }
          }
        }
      }
      onChunkProgress?.(results.size, total);
    }
  }

  const output = ayahs.map((a) => ({
    numberInSurah: a.numberInSurah,
    translation: results.get(a.numberInSurah) || '',
  }));
  if (output.every((o) => !o.translation)) {
    throw new Error('Translation unavailable');
  }
  return output;
};

export const synthesizeGeminiTtsUrl = async (
  text: string,
  lang: 'ar' | 'en',
  voiceGender: AiVoiceGender,
  signal?: AbortSignal
): Promise<string> => {
  const res = await fetch('/api/gemini/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, lang, voiceGender }),
    signal,
  });
  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    throw new Error(errJson?.error || `HTTP ${res.status}`);
  }
  const { audioBase64, mimeType } = await res.json();
  const binary = atob(audioBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType || 'audio/wav' });
  return URL.createObjectURL(blob);
};

// Render an individual Mushaf page card to a crisp Canvas (used for both PNG ZIP & PDF bundles)
export const renderMushafPageCanvas = (
  surahName: string,
  surahNumber: number,
  pageNumber: number,
  ayahs: Ayah[],
  theme: Theme,
  width = 1080,
  height = 1520
): HTMLCanvasElement => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const isDark = theme === 'dark';
  const grad = ctx.createLinearGradient(0, 0, width, height);
  if (isDark) {
    grad.addColorStop(0, '#091611');
    grad.addColorStop(1, '#10241b');
  } else {
    grad.addColorStop(0, '#fcf8ec');
    grad.addColorStop(1, '#f3ebd4');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Ornamental Double Frame
  ctx.strokeStyle = isDark ? 'rgba(233, 195, 73, 0.72)' : 'rgba(138, 101, 0, 0.78)';
  ctx.lineWidth = 4;
  ctx.strokeRect(36, 36, width - 72, height - 72);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(50, 50, width - 100, height - 100);

  // Top Banner
  ctx.fillStyle = isDark ? 'rgba(110, 255, 192, 0.12)' : 'rgba(0, 108, 74, 0.08)';
  ctx.beginPath();
  ctx.roundRect(80, 74, width - 160, 76, 38);
  ctx.fill();
  ctx.strokeStyle = isDark ? 'rgba(110, 255, 192, 0.4)' : 'rgba(0, 108, 74, 0.35)';
  ctx.stroke();

  ctx.fillStyle = isDark ? '#e9c349' : '#006c4a';
  ctx.font = 'bold 34px "Amiri Quran", "Amiri", serif';
  ctx.textAlign = 'center';
  ctx.direction = 'rtl';
  ctx.fillText(surahName, width / 2, 124);

  let cursorY = 195;

  // Opening Basmala when page starts with Ayah 1 (Surahs 2..114 except 9)
  if (surahNumber !== 1 && surahNumber !== 9 && ayahs.some((a) => a.numberInSurah === 1)) {
    ctx.fillStyle = isDark ? '#6effc0' : '#006c4a';
    ctx.font = '32px "Amiri Quran", "Amiri", serif';
    ctx.fillText('بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ', width / 2, cursorY);
    cursorY += 62;
  }

  // Joined RTL Ayah Paragraph wrapping cleanly inside frame
  const joinedVerses = ayahs.map((a) => `${a.text} ﴿${a.numberInSurah}﴾`).join(' ');
  const tokens = joinedVerses.split(/\s+/).filter(Boolean);
  const maxWidth = width - 170;

  let fontSize = tokens.length > 210 ? 25 : tokens.length > 140 ? 29 : 34;
  ctx.font = `${fontSize}px "Amiri Quran", "Scheherazade New", "Amiri", serif`;
  let lineHeight = Math.round(fontSize * 1.95);

  const buildLines = () => {
    const out: string[] = [];
    let current = '';
    for (const w of tokens) {
      const test = current ? `${current} ${w}` : w;
      if (ctx.measureText(test).width > maxWidth && current) {
        out.push(current);
        current = w;
      } else {
        current = test;
      }
    }
    if (current) out.push(current);
    return out;
  };

  let lines = buildLines();
  const maxContentBottom = height - 135;
  while (cursorY + lines.length * lineHeight > maxContentBottom && fontSize > 17) {
    fontSize -= 2;
    ctx.font = `${fontSize}px "Amiri Quran", "Scheherazade New", "Amiri", serif`;
    lineHeight = Math.round(fontSize * 1.85);
    lines = buildLines();
  }

  ctx.fillStyle = isDark ? '#f2efe4' : '#18241d';
  ctx.textAlign = 'right';
  const rightEdge = width - 85;
  for (const line of lines) {
    if (cursorY > maxContentBottom) break;
    ctx.fillText(line, rightEdge, cursorY);
    cursorY += lineHeight;
  }

  // Page Footer
  ctx.textAlign = 'center';
  ctx.fillStyle = isDark ? '#b4c7bd' : '#415249';
  ctx.font = 'bold 22px "Cairo", "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`صفحة ${pageNumber}  ·  رتِّل · Rattil`, width / 2, height - 74);

  return canvas;
};

const groupSurahPages = (surah: SurahData): Array<{ page: number; ayahs: Ayah[] }> => {
  const map = new Map<number, Ayah[]>();
  for (const ay of surah.ayahs) {
    const list = map.get(ay.page) || [];
    list.push(ay);
    map.set(ay.page, list);
  }
  return Array.from(map.entries()).map(([page, ayahs]) => ({ page, ayahs }));
};

const canvasToBlob = (canvas: HTMLCanvasElement, mime = 'image/png', quality = 0.92): Promise<Blob> =>
  new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Canvas encode failed'))),
      mime,
      quality
    );
  });

export const exportSurahImagesZip = async (
  surah: SurahData,
  theme: Theme,
  onProgress?: (p: AudioDownloadProgress) => void,
  signal?: AbortSignal
): Promise<void> => {
  const pages = groupSurahPages(surah);
  const zip = new JSZip();
  const folder = zip.folder(`Rattil-Surah-${String(surah.number).padStart(3, '0')}-Pages`);

  for (let i = 0; i < pages.length; i++) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const p = pages[i];
    const canvas = renderMushafPageCanvas(surah.name, surah.number, p.page, p.ayahs, theme);
    const pngBlob = await canvasToBlob(canvas, 'image/png', 0.94);
    folder?.file(`Page-${String(p.page).padStart(3, '0')}.png`, pngBlob);
    onProgress?.({
      percent: Math.round(((i + 1) / pages.length) * 95),
      completedUnits: i + 1,
      totalUnits: pages.length,
    });
    await new Promise((r) => setTimeout(r, 0));
  }

  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
  onProgress?.({ percent: 100, completedUnits: pages.length, totalUnits: pages.length });
  triggerBlobDownload(zipBlob, `Rattil-Surah-${String(surah.number).padStart(3, '0')}-Images.zip`);
};

export const exportSurahPdf = async (
  surah: SurahData,
  theme: Theme,
  onProgress?: (p: AudioDownloadProgress) => void,
  signal?: AbortSignal
): Promise<void> => {
  const pages = groupSurahPages(surah);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'px', format: [792, 1114] });

  for (let i = 0; i < pages.length; i++) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const p = pages[i];
    const canvas = renderMushafPageCanvas(surah.name, surah.number, p.page, p.ayahs, theme, 990, 1392);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    if (i > 0) doc.addPage([792, 1114], 'portrait');
    doc.addImage(dataUrl, 'JPEG', 0, 0, 792, 1114, undefined, 'FAST');
    onProgress?.({
      percent: Math.round(((i + 1) / pages.length) * 100),
      completedUnits: i + 1,
      totalUnits: pages.length,
    });
    await new Promise((r) => setTimeout(r, 0));
  }

  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const pdfBlob = doc.output('blob');
  triggerBlobDownload(pdfBlob, `Rattil-Surah-${String(surah.number).padStart(3, '0')}.pdf`);
};

const buildAllMushafPages = (allSurahs: SurahData[]) => {
  const pages: Array<{ surahName: string; surahNumber: number; page: number; ayahs: Ayah[] }> = [];
  for (const s of allSurahs) {
    const grouped = groupSurahPages(s);
    for (const g of grouped) {
      pages.push({
        surahName: s.name,
        surahNumber: s.number,
        page: g.page,
        ayahs: g.ayahs,
      });
    }
  }
  return pages;
};

export const exportFullQuranImagesZip = async (
  theme: Theme,
  onProgress?: (p: AudioDownloadProgress) => void,
  signal?: AbortSignal
): Promise<void> => {
  const allSurahs = await fetchFullQuranForOffline();
  const entries = buildAllMushafPages(allSurahs);
  const zip = new JSZip();
  const folder = zip.folder('Rattil-Full-Quran-Images');

  for (let i = 0; i < entries.length; i++) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const e = entries[i];
    const canvas = renderMushafPageCanvas(e.surahName, e.surahNumber, e.page, e.ayahs, theme, 900, 1266);
    const imgBlob = await canvasToBlob(canvas, 'image/jpeg', 0.88);
    folder?.file(
      `S${String(e.surahNumber).padStart(3, '0')}-P${String(e.page).padStart(3, '0')}-${String(i + 1).padStart(4, '0')}.jpg`,
      imgBlob
    );
    if (i % 4 === 0 || i === entries.length - 1) {
      onProgress?.({
        percent: Math.round(((i + 1) / entries.length) * 95),
        completedUnits: i + 1,
        totalUnits: entries.length,
      });
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
  onProgress?.({ percent: 100, completedUnits: entries.length, totalUnits: entries.length });
  triggerBlobDownload(zipBlob, 'Rattil-Full-Quran-Mushaf-Images.zip');
};

export const exportFullQuranPdf = async (
  theme: Theme,
  onProgress?: (p: AudioDownloadProgress) => void,
  signal?: AbortSignal
): Promise<void> => {
  const allSurahs = await fetchFullQuranForOffline();
  const entries = buildAllMushafPages(allSurahs);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'px', format: [660, 928], compress: true });

  for (let i = 0; i < entries.length; i++) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const e = entries[i];
    const canvas = renderMushafPageCanvas(e.surahName, e.surahNumber, e.page, e.ayahs, theme, 760, 1068);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
    if (i > 0) doc.addPage([660, 928], 'portrait');
    doc.addImage(dataUrl, 'JPEG', 0, 0, 660, 928, undefined, 'FAST');
    if (i % 4 === 0 || i === entries.length - 1) {
      onProgress?.({
        percent: Math.round(((i + 1) / entries.length) * 100),
        completedUnits: i + 1,
        totalUnits: entries.length,
      });
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const pdfBlob = doc.output('blob');
  triggerBlobDownload(pdfBlob, 'Rattil-Full-Quran-Mushaf.pdf');
};
