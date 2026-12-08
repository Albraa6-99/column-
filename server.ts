import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import {
  CURATED_ISLAMIC_TUBE_POSTS,
  CURATED_ISLAMIC_TUBE_VIDEOS,
  VERIFIED_ISLAMIC_CHANNELS,
  isNasheedText,
  isQueryClearlyDisallowed,
  isTextQuranOrIslamic,
  inferSpeakerGender,
  isSafeYouTubeChannelId,
  isSafeYouTubeId,
  isSafeYouTubePlaylistId,
  parseDurationSeconds,
  sanitizeYouTubeImageUrl,
  sanitizeYouTubePostUrl,
} from './src/data/islamicTubeCatalog.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Server-side scrypt verifier (plaintext secret is never embedded in client or source)
const SERVER_SALT = 'rattil_studio_v1_salt_9a4f';
const DEFAULT_PASS_HASH_HEX =
  '9d8352e07795ff5fdb8589453c8c62f48d7933b99cabe280930521f9dff181714362a3af686edaec204f6b1c2fcf287a868dd95af4a7270d9ab856b70793699b';

const verifyStudioPasscode = (candidate: string): boolean => {
  if (typeof candidate !== 'string' || !candidate) return false;
  const expectedEnv = process.env.ADMIN_STUDIO_PASSWORD;
  const expectedHashBuf = expectedEnv
    ? crypto.scryptSync(expectedEnv, SERVER_SALT, 64)
    : Buffer.from(DEFAULT_PASS_HASH_HEX, 'hex');
  const actualHashBuf = crypto.scryptSync(candidate, SERVER_SALT, 64);
  if (expectedHashBuf.length !== actualHashBuf.length) return false;
  return crypto.timingSafeEqual(expectedHashBuf, actualHashBuf);
};

// Ephemeral in-memory Bearer token store (2 hour TTL)
const adminSessions = new Map<string, number>();
const SESSION_TTL_MS = 2 * 60 * 60 * 1000;

const createAdminToken = (): string => {
  const now = Date.now();
  for (const [k, exp] of adminSessions.entries()) {
    if (exp < now) adminSessions.delete(k);
  }
  const token = crypto.randomBytes(32).toString('hex');
  adminSessions.set(token, now + SESSION_TTL_MS);
  return token;
};

const requireAdminAuth = (req: Request, res: Response, next: NextFunction) => {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  const token = auth.slice(7).trim();
  const exp = adminSessions.get(token);
  if (!exp || exp < Date.now()) {
    adminSessions.delete(token);
    res.status(401).json({ error: 'Session expired' });
    return;
  }
  next();
};

const getAiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
};

const getTtsAiClient = () => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
};

// Convert raw 24kHz 16-bit mono PCM bytes to a standard RIFF WAV buffer if not already WAV
const ensureWavBuffer = (rawBuffer: Buffer, mimeType = ''): { buffer: Buffer; mimeType: string } => {
  if (
    rawBuffer.length >= 4 &&
    rawBuffer[0] === 0x52 && // R
    rawBuffer[1] === 0x49 && // I
    rawBuffer[2] === 0x46 && // F
    rawBuffer[3] === 0x46 // F
  ) {
    return { buffer: rawBuffer, mimeType: 'audio/wav' };
  }
  if (mimeType.includes('mpeg') || mimeType.includes('mp3') || mimeType.includes('ogg')) {
    return { buffer: rawBuffer, mimeType };
  }

  const sampleRate = 24000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = rawBuffer.length;

  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataSize, 40);

  return { buffer: Buffer.concat([header, rawBuffer]), mimeType: 'audio/wav' };
};

const pickVoiceName = (gender?: string): string => {
  return gender === 'female' ? 'Kore' : 'Charon';
};

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // ==========================================
  // SECURE LOCAL COMMUNITY TUBE STORAGE (/uploads & .data/community-tube.json)
  // ==========================================
  const DATA_DIR = path.resolve(__dirname, '.data');
  const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
  const COMMUNITY_STORE_PATH = path.resolve(DATA_DIR, 'community-tube.json');
  fsSync.mkdirSync(UPLOADS_DIR, { recursive: true });

  const ALLOWED_UPLOAD_MIMES: Record<string, { ext: string; kind: 'video' | 'image' }> = {
    'video/mp4': { ext: 'mp4', kind: 'video' },
    'video/webm': { ext: 'webm', kind: 'video' },
    'image/jpeg': { ext: 'jpg', kind: 'image' },
    'image/jpg': { ext: 'jpg', kind: 'image' },
    'image/png': { ext: 'png', kind: 'image' },
    'image/webp': { ext: 'webp', kind: 'image' },
  };

  interface CommunityStoreData {
    videos: any[];
    posts: any[];
  }

  let communityStore: CommunityStoreData = { videos: [], posts: [] };
  try {
    if (fsSync.existsSync(COMMUNITY_STORE_PATH)) {
      const raw = fsSync.readFileSync(COMMUNITY_STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.videos) && Array.isArray(parsed.posts)) {
        communityStore = { videos: parsed.videos, posts: parsed.posts };
      }
    }
  } catch {
    communityStore = { videos: [], posts: [] };
  }

  const persistCommunityStore = async () => {
    try {
      await fs.mkdir(DATA_DIR, { recursive: true });
      await fs.writeFile(
        COMMUNITY_STORE_PATH,
        JSON.stringify(
          {
            videos: communityStore.videos.slice(0, 120),
            posts: communityStore.posts.slice(0, 120),
          },
          null,
          2
        ),
        'utf8'
      );
    } catch {
      // ignore disk write failures
    }
  };

  // Serve strictly allowlisted UUID uploads with nosniff & path confinement
  app.get('/uploads/:filename', (req, res) => {
    const filename = String(req.params.filename || '').trim();
    if (!/^[0-9a-f-]{8,64}\.(mp4|webm|jpg|jpeg|png|webp)$/i.test(filename)) {
      res.status(404).end();
      return;
    }
    const resolved = path.resolve(UPLOADS_DIR, filename);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fsSync.existsSync(resolved)) {
      res.status(404).end();
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000');
    res.sendFile(resolved);
  });

  const inspectIslamicSubmission = async (
    title: string,
    body: string,
    kind: string
  ): Promise<{ allowed: boolean; reasonAr: string; reasonEn: string }> => {
    const combined = `${title} ${body}`.trim();
    if (!combined || combined.length < 3) {
      return {
        allowed: false,
        reasonAr: 'يرجى كتابة عنوان أو وصف قرآني أو إسلامي واضح قبل النشر.',
        reasonEn: 'Please provide a clear Quranic or Islamic title/description before publishing.',
      };
    }

    if (isQueryClearlyDisallowed(combined)) {
      return {
        allowed: false,
        reasonAr: 'تم رفض المحتوى من المشرف الآلي: المنصة مخصصة للقرآن الكريم والعلم الشرعي والمحتوى الإسلامي فقط.',
        reasonEn: 'Rejected by Islamic Supervisor: strictly reserved for Quran and authentic Islamic content.',
      };
    }

    const baseIslamicMatch = isTextQuranOrIslamic(combined);
    const apiKey = process.env.GEMINI_API_KEY;
    if (apiKey && apiKey !== 'MY_GEMINI_API_KEY') {
      try {
        const ai = getAiClient();
        const modResp = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `You are a strict Islamic content supervisor for a Quran companion app.\nClassify if this user submission (${kind}) is strictly authentic Islamic / Holy Quran / Tafsir / Tajweed / Seerah / Azkar / Dua content with NO music, NO entertainment gossip, NO spam, NO inappropriate speech.\nTitle: "${title}"\nBody: "${body}"`,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                allowed: { type: Type.BOOLEAN },
                reasonAr: { type: Type.STRING },
              },
              required: ['allowed', 'reasonAr'],
            },
          },
        });
        const cls = JSON.parse(modResp.text || '{}');
        if (!cls.allowed) {
          return {
            allowed: false,
            reasonAr:
              cls.reasonAr ||
              'تم رفض النشر لعدم مطابقة المحتوى لمعايير القرآن والمحتوى الإسلامي.',
            reasonEn: 'Content rejected by Islamic AI Supervisor.',
          };
        }
        return { allowed: true, reasonAr: '', reasonEn: '' };
      } catch {
        // Fallback to deterministic Islamic validator when Gemini quota/network unavailable
      }
    }

    if (!baseIslamicMatch) {
      return {
        allowed: false,
        reasonAr:
          'لم يتعرف المشرف الآلي على طابع قرآني أو إسلامي صريح في العنوان أو النص. أضف اسم السورة أو الآية أو الموضوع الشرعي بوضوح.',
        reasonEn:
          'Islamic Supervisor could not verify clear Quranic or Islamic context. Mention the Surah, Ayah, or Islamic topic clearly.',
      };
    }

    return { allowed: true, reasonAr: '', reasonEn: '' };
  };

  app.get('/api/islamic-tube/community', (_req, res) => {
    res.json({
      videos: communityStore.videos,
      posts: communityStore.posts,
    });
  });

  app.post('/api/islamic-tube/publish', express.json({ limit: '22mb' }), async (req, res) => {
    try {
      const rawType = String(req.body?.type || 'post').trim();
      const pubType: 'long' | 'short' | 'post' =
        rawType === 'long' || rawType === 'short' ? rawType : 'post';
      const title = String(req.body?.title || '').trim().slice(0, 140);
      const body = String(req.body?.body || '').trim().slice(0, 2000);
      const authorName = String(req.body?.authorName || '').trim().slice(0, 60) || 'مستخدم رتِّل';
      const speakerGender = req.body?.speakerGender === 'female' ? 'female' : 'male';
      const mediaBase64 = typeof req.body?.mediaBase64 === 'string' ? req.body.mediaBase64 : '';
      const mediaMime = String(req.body?.mediaMime || '').trim().toLowerCase().split(';')[0];

      const check = await inspectIslamicSubmission(title, body, pubType);
      if (!check.allowed) {
        res.status(400).json({
          approved: false,
          reason: req.body?.lang === 'en' ? check.reasonEn : check.reasonAr,
        });
        return;
      }

      let savedMediaUrl: string | undefined;
      let savedMediaKind: 'video' | 'image' | undefined;

      if (mediaBase64) {
        const mimeInfo = ALLOWED_UPLOAD_MIMES[mediaMime];
        if (!mimeInfo) {
          res.status(400).json({
            approved: false,
            reason:
              req.body?.lang === 'en'
                ? 'Unsupported file type. Only MP4/WebM videos or JPG/PNG/WebP images are accepted.'
                : 'صيغة الملف غير مدعومة. المسموح فقط فيديو MP4/WebM أو صور PNG/JPG/WebP.',
          });
          return;
        }
        const rawPayload = mediaBase64.includes(',') ? mediaBase64.split(',')[1] : mediaBase64;
        const buf = Buffer.from(rawPayload, 'base64');
        if (buf.length === 0 || buf.length > 15 * 1024 * 1024) {
          res.status(413).json({
            approved: false,
            reason:
              req.body?.lang === 'en'
                ? 'Uploaded file exceeds the 15 MB limit.'
                : 'حجم الملف يتجاوز الحد الأقصى (١٥ ميجابايت).',
          });
          return;
        }
        const safeFileName = `${crypto.randomUUID()}.${mimeInfo.ext}`;
        await fs.mkdir(UPLOADS_DIR, { recursive: true });
        await fs.writeFile(path.join(UPLOADS_DIR, safeFileName), buf);
        savedMediaUrl = `/uploads/${safeFileName}`;
        savedMediaKind = mimeInfo.kind;
      }

      if ((pubType === 'long' || pubType === 'short') && savedMediaKind !== 'video') {
        res.status(400).json({
          approved: false,
          reason:
            req.body?.lang === 'en'
              ? 'Please upload or record an MP4/WebM video for Video or Short submissions.'
              : 'يرجى رفع أو تسجيل مقطع فيديو MP4 أو WebM لنشر فيديو أو شورتس.',
        });
        return;
      }

      const id = `comm_${crypto.randomBytes(8).toString('hex')}`;
      const channelId = `community_${speakerGender}`;

      if (pubType === 'post') {
        const postItem = {
          id,
          channelId,
          channelTitle: authorName,
          speakerGender,
          title,
          body: body || title,
          imageUrl: savedMediaKind === 'image' ? savedMediaUrl : undefined,
          publishedLabel: 'نُشر الآن',
          likesCount: 1,
          isNew: true,
        };
        communityStore.posts.unshift(postItem);
        await persistCommunityStore();
        res.json({ approved: true, type: 'post', item: postItem });
        return;
      }

      const videoItem = {
        id,
        title,
        channelId,
        channelTitle: authorName,
        speakerGender,
        category: pubType === 'short' ? 'shorts' : 'quran',
        durationLabel: pubType === 'short' ? '0:45' : '5:00',
        viewsLabel: 'مشاركة مجتمعية',
        publishedLabel: 'نُشر الآن',
        description: body || title,
        isShort: pubType === 'short',
        isLive: false,
        isNew: true,
        likesCount: 1,
        isCommunityUpload: true,
        mediaUrl: savedMediaUrl,
      };
      communityStore.videos.unshift(videoItem);
      await persistCommunityStore();
      res.json({ approved: true, type: pubType, item: videoItem });
    } catch {
      res.status(500).json({
        approved: false,
        reason: 'Failed to verify or store submission.',
      });
    }
  });

  const surahTranslationCache = new Map<string, Map<number, string>>();

  const stripHtmlTags = (raw: string): string =>
    String(raw || '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const fetchScholarlySurahMap = async (
    surahNumber: number,
    targetLang: 'ar' | 'en'
  ): Promise<Map<number, string>> => {
    const cacheKey = `${surahNumber}:${targetLang}`;
    const cached = surahTranslationCache.get(cacheKey);
    if (cached && cached.size > 0) return cached;

    const editionCandidates =
      targetLang === 'ar' ? ['ar.muyassar', 'ar.jalalayn'] : ['en.sahih', 'en.hilali'];

    for (const edition of editionCandidates) {
      try {
        const resp = await fetch(
          `https://api.alquran.cloud/v1/surah/${surahNumber}/${edition}`,
          { signal: AbortSignal.timeout(10000) }
        );
        if (resp.ok) {
          const json: any = await resp.json();
          const list = json?.data?.ayahs;
          if (Array.isArray(list) && list.length > 0) {
            const map = new Map<number, string>();
            for (const item of list) {
              const num = Number(item?.numberInSurah);
              const txt = stripHtmlTags(item?.text || '');
              if (num > 0 && txt) map.set(num, txt);
            }
            if (map.size > 0) {
              surahTranslationCache.set(cacheKey, map);
              return map;
            }
          }
        }
      } catch {
        // try next source
      }
    }

    const tafsirSlug = targetLang === 'ar' ? 'ar-tafseer-al-saddi' : 'en-tafisr-ibn-kathir';
    try {
      const resp = await fetch(
        `https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/tafsir/${tafsirSlug}/${surahNumber}.json`,
        { signal: AbortSignal.timeout(10000) }
      );
      if (resp.ok) {
        const json: any = await resp.json();
        const ayahsArr = Array.isArray(json?.ayahs) ? json.ayahs : [];
        const map = new Map<number, string>();
        for (const item of ayahsArr) {
          const num = Number(item?.ayah);
          const txt = stripHtmlTags(item?.text || '');
          if (num > 0 && txt) map.set(num, txt);
        }
        if (map.size > 0) {
          surahTranslationCache.set(cacheKey, map);
          return map;
        }
      }
    } catch {
      // ignore
    }

    return new Map();
  };

  // Authentic contextual Islamic Quran translation (Arabic or English ONLY)
  app.post('/api/quran/translate', async (req, res) => {
    try {
      const { targetLang, surahName, surahNumber, ayahs } = req.body || {};
      if (targetLang !== 'ar' && targetLang !== 'en') {
        res.status(400).json({ error: 'Only Arabic (ar) and English (en) are supported.' });
        return;
      }
      if (!Array.isArray(ayahs) || ayahs.length === 0 || ayahs.length > 300) {
        res.status(400).json({ error: 'Provide 1 to 300 ayahs per request.' });
        return;
      }

      const cleanAyahs = ayahs
        .map((a: any) => ({
          numberInSurah: Number(a?.numberInSurah) || 0,
          text: String(a?.text || '').slice(0, 1200).trim(),
        }))
        .filter((a) => a.numberInSurah > 0 && a.text.length > 0);

      if (cleanAyahs.length === 0) {
        res.status(400).json({ error: 'No valid ayahs supplied.' });
        return;
      }

      const sNum = Math.max(1, Math.min(114, Number(surahNumber) || 1));
      const scholarlyMap = await fetchScholarlySurahMap(sNum, targetLang);
      if (scholarlyMap.size > 0) {
        const items = cleanAyahs
          .map((a) => ({
            numberInSurah: a.numberInSurah,
            translation: scholarlyMap.get(a.numberInSurah) || '',
          }))
          .filter((item) => item.translation.length > 0);

        if (items.length > 0) {
          res.json({ items });
          return;
        }
      }

      // Secondary fallback using Gemini if configured
      const ai = getAiClient();
      const langInstruction =
        targetLang === 'ar'
          ? 'قدم بياناً وتوضيحاً شرعياً عربياً ميسراً وأصيلاً لمعنى كل آية في سياقها القرآني وفق تفاسير أهل السنة المعتبرة (مثل السعدي وابن كثير والتفسير الميسر)، وتجنب الترجمة الحرفية الجامدة أو المختلة.'
          : 'Provide an authentic, scholarly Sunni Islamic translation/explanation of the contextual meaning of each Quranic verse in dignified, clear English (faithful to classical Tafsir such as Al-Sa’di and Ibn Kathir). Avoid broken word-for-word literalism.';

      const prompt = `${langInstruction}

Surah: ${String(surahName || '')} (#${sNum})
Verses JSON:
${JSON.stringify(cleanAyahs.slice(0, 35))}`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    numberInSurah: { type: Type.INTEGER },
                    translation: { type: Type.STRING },
                  },
                  required: ['numberInSurah', 'translation'],
                },
              },
            },
            required: ['items'],
          },
        },
      });

      const rawText = response.text || '{}';
      const parsed = JSON.parse(rawText);
      const items = Array.isArray(parsed?.items) ? parsed.items : [];
      res.json({ items });
    } catch (err: any) {
      const msg = String(err?.message || err || 'Translation failed');
      if (msg === 'GEMINI_API_KEY_MISSING') {
        res.status(503).json({ error: 'Translation sources temporarily unavailable.' });
        return;
      }
      res.status(500).json({ error: 'Failed to generate authentic Quran translation.' });
    }
  });

  // In-memory LRU cache for Gemini TTS WAV audio so guide/radio/adhan lines respond instantaneously
  const ttsServerCache = new Map<string, { audioBase64: string; mimeType: string; voiceName: string }>();
  const sanitizeTextForTts = (raw: string): string =>
    raw
      .replace(/[*_`#]+/g, ' ')
      .replace(/\s*[·•—–]+\s*/g, '، ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 3200);

  // Gemini TTS voice playback for Tafsir, Translation & Guided Onboarding (Male or Female)
  app.post('/api/gemini/tts', async (req, res) => {
    try {
      const { text, voiceGender, mode } = req.body || {};
      const cleanText = sanitizeTextForTts(String(text || ''));
      if (!cleanText) {
        res.status(400).json({ error: 'Text is required for speech synthesis.' });
        return;
      }

      const effectiveGender = mode === 'guide' && !voiceGender ? 'male' : voiceGender;
      const voiceName = pickVoiceName(effectiveGender);
      const cacheKey = `${voiceName}:${cleanText}`;
      const cachedAudio = ttsServerCache.get(cacheKey);
      if (cachedAudio) {
        res.json(cachedAudio);
        return;
      }

      const ttsAi = getTtsAiClient();
      // Pass strictly the target text (NO instructions) so the TTS model speaks ONLY the requested content
      const response = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: cleanText,
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      });

      const part = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      if (!part?.data) {
        res.status(502).json({ error: 'No audio returned by TTS model.' });
        return;
      }

      const rawBuf = Buffer.from(part.data, 'base64');
      const { buffer: wavBuf, mimeType } = ensureWavBuffer(rawBuf, part.mimeType || '');
      const payload = {
        audioBase64: wavBuf.toString('base64'),
        mimeType,
        voiceName,
      };
      if (ttsServerCache.size >= 140) {
        const oldest = ttsServerCache.keys().next().value;
        if (oldest) ttsServerCache.delete(oldest);
      }
      ttsServerCache.set(cacheKey, payload);
      res.json(payload);
    } catch (err: any) {
      const msg = String(err?.message || err || 'TTS failed');
      if (msg === 'GEMINI_API_KEY_MISSING') {
        res.status(503).json({ error: 'AI service key is not configured.' });
        return;
      }
      res.status(500).json({ error: 'Speech synthesis failed.' });
    }
  });

  // Hidden Creator Ad Studio Authentication
  app.post('/api/admin/auth', (req, res) => {
    const password = String(req.body?.password || '');
    if (!verifyStudioPasscode(password)) {
      res.status(401).json({ error: 'Invalid password' });
      return;
    }
    const token = createAdminToken();
    res.json({ token, expiresInSec: Math.floor(SESSION_TTL_MS / 1000) });
  });

  // Protected Creator Ad Studio Generator (Audio Ad, Visual Poster Ad Spec, Motion Video Ad + Audio)
  app.post('/api/admin/generate-ad', requireAdminAuth, async (req, res) => {
    try {
      const { kind, lang, topic, tone, voiceGender, aspectRatio } = req.body || {};
      const adLang: 'ar' | 'en' = lang === 'en' ? 'en' : 'ar';
      const adKind: 'audio' | 'image_spec' | 'video_spec' =
        kind === 'audio' || kind === 'image_spec' || kind === 'video_spec' ? kind : 'audio';
      const cleanTopic = String(topic || '').trim().slice(0, 400) ||
        (adLang === 'ar'
          ? 'تطبيق رتِّل للقرآن الكريم: تلاوة بالتتبع الصوتي، تفسير موثوق، وورد يومي'
          : 'Rattil Quran Companion: live recitation tracking, authentic tafsir, and daily Wird');
      const cleanTone = String(tone || '').trim().slice(0, 120) || 'inspiring';
      const ai = getAiClient();

      if (adKind === 'audio') {
        const scriptPrompt =
          adLang === 'ar'
            ? `اكتب نص إعلان صوتي احترافي قصير (20 إلى 30 ثانية) لتطبيق "رتِّل" للقرآن الكريم بالتركيز على: "${cleanTopic}". النبرة: ${cleanTone}. اجعل النص مؤثراً وواضحاً ومناسباً للإلقاء الصوتي مع عنوان رئيسي وعبارة دعوة لاتخاذ إجراء (CTA).`
            : `Write a concise, captivating 20-30 second voiceover ad script promoting the "Rattil" Quran companion app focusing on: "${cleanTopic}". Tone: ${cleanTone}. Include a punchy headline, voiceover script ready to speak aloud, and a CTA.`;

        const scriptResp = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: scriptPrompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                headline: { type: Type.STRING },
                script: { type: Type.STRING },
                cta: { type: Type.STRING },
              },
              required: ['headline', 'script', 'cta'],
            },
          },
        });

        const parsed = JSON.parse(scriptResp.text || '{}');
        const voiceoverText = String(parsed.script || '').trim();
        if (!voiceoverText) {
          res.status(502).json({ error: 'Empty script generated' });
          return;
        }

        const ttsAi = getTtsAiClient();
        const voiceName = pickVoiceName(voiceGender);
        const ttsResp = await ttsAi.models.generateContent({
          model: 'gemini-3.8-flash-lite-tts',
          contents: sanitizeTextForTts(voiceoverText),
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName } },
            },
          },
        });

        const part = ttsResp.candidates?.[0]?.content?.parts?.[0]?.inlineData;
        if (!part?.data) {
          res.status(502).json({ error: 'TTS audio generation returned no audio.' });
          return;
        }
        const { buffer: wavBuf, mimeType } = ensureWavBuffer(
          Buffer.from(part.data, 'base64'),
          part.mimeType || ''
        );

        res.json({
          kind: 'audio',
          headline: parsed.headline,
          script: voiceoverText,
          cta: parsed.cta,
          audioBase64: wavBuf.toString('base64'),
          mimeType,
          voiceName,
        });
        return;
      }

      if (adKind === 'image_spec') {
        const posterPrompt =
          adLang === 'ar'
            ? `صمم محتوى إعلان بصري احترافي (ملصق/بوستر) لتطبيق "رتِّل" للقرآن الكريم. الموضوع: "${cleanTopic}". النبرة: ${cleanTone}. المقاس: ${aspectRatio || '1:1'}. اقترح عنواناً قوياً، عنواناً فرعياً، 3 نقاط ميزات قصيرة، نص زر CTA، ولوحة ألوان متناسقة.`
            : `Create a high-converting social media poster copy & visual theme for the "Rattil" Quran companion app. Focus: "${cleanTopic}". Tone: ${cleanTone}. Aspect ratio: ${aspectRatio || '1:1'}. Return strong headline, subheadline, 3 concise feature badges, CTA text, and hex palette.`;

        const posterResp = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: posterPrompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                headline: { type: Type.STRING },
                subheadline: { type: Type.STRING },
                featureBadges: { type: Type.ARRAY, items: { type: Type.STRING } },
                cta: { type: Type.STRING },
                bgStart: { type: Type.STRING },
                bgEnd: { type: Type.STRING },
                accent: { type: Type.STRING },
              },
              required: ['headline', 'subheadline', 'featureBadges', 'cta', 'bgStart', 'bgEnd', 'accent'],
            },
          },
        });

        const parsed = JSON.parse(posterResp.text || '{}');
        res.json({
          kind: 'image_spec',
          ...parsed,
        });
        return;
      }

      // video_spec: Multi-scene storyboard + synchronized Gemini TTS voiceover
      const videoPrompt =
        adLang === 'ar'
          ? `أنت مخرج إعلانات رقمية. أنشئ سيناريو إعلان فيديو موشن من 4 مشاهد لتطبيق "رتِّل" للقرآن الكريم. الموضوع: "${cleanTopic}". النبرة: ${cleanTone}. لكل مشهد حدد المدة (3 إلى 5 ثوانٍ) وعنواناً قصيراً ونصاً ملهماً، بالإضافة إلى نص التعليق الصوتي الكامل المتزامن.`
          : `You are a creative director. Create a 4-scene promotional motion video storyboard for the "Rattil" Quran app. Focus: "${cleanTopic}". Tone: ${cleanTone}. Provide 4 scenes (3-5 seconds each) with short headline & caption, plus a cohesive full voiceover narration script.`;

      const videoResp = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: videoPrompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              voiceoverScript: { type: Type.STRING },
              cta: { type: Type.STRING },
              scenes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    durationSec: { type: Type.INTEGER },
                    headline: { type: Type.STRING },
                    caption: { type: Type.STRING },
                    accentHex: { type: Type.STRING },
                  },
                  required: ['durationSec', 'headline', 'caption', 'accentHex'],
                },
              },
            },
            required: ['title', 'voiceoverScript', 'cta', 'scenes'],
          },
        },
      });

      const parsedVideo = JSON.parse(videoResp.text || '{}');
      const narration = String(parsedVideo.voiceoverScript || '').trim();
      let audioBase64 = '';
      let mimeType = 'audio/wav';
      if (narration) {
        const ttsAi = getTtsAiClient();
        const voiceName = pickVoiceName(voiceGender);
        const ttsResp = await ttsAi.models.generateContent({
          model: 'gemini-3.8-flash-lite-tts',
          contents: sanitizeTextForTts(narration),
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName } },
            },
          },
        });
        const part = ttsResp.candidates?.[0]?.content?.parts?.[0]?.inlineData;
        if (part?.data) {
          const wav = ensureWavBuffer(Buffer.from(part.data, 'base64'), part.mimeType || '');
          audioBase64 = wav.buffer.toString('base64');
          mimeType = wav.mimeType;
        }
      }

      res.json({
        kind: 'video_spec',
        title: parsedVideo.title,
        voiceoverScript: narration,
        cta: parsedVideo.cta,
        scenes: Array.isArray(parsedVideo.scenes) ? parsedVideo.scenes.slice(0, 5) : [],
        audioBase64,
        mimeType,
      });
    } catch (err: any) {
      const msg = String(err?.message || err || 'Ad generation failed');
      if (msg === 'GEMINI_API_KEY_MISSING') {
        res.status(503).json({ error: 'AI service key is not configured.' });
        return;
      }
      res.status(500).json({ error: 'Failed to generate promotional campaign.' });
    }
  });

  // =========================================================================
  // Real YouTube Innertube Quran & Islamic Companion Engine (No Google Sign-in)
  // =========================================================================
  type NormalizedGenderFilter = 'male' | 'female' | 'all';

  const YT_HEADERS = {
    'Content-Type': 'application/json',
    'Accept-Language': 'ar,en-US;q=0.9,en;q=0.8',
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
  };
  const YT_CONTEXT = {
    client: {
      clientName: 'WEB',
      clientVersion: '2.20241120.01.00',
      hl: 'ar',
      gl: 'SA',
    },
  };

  // In-memory TTL cache for fast tab switches & resilient fallbacks
  const ytTtlCache = new Map<string, { exp: number; data: any }>();
  const CACHE_TTL_MS = 8 * 60 * 1000;

  const getCached = <T>(key: string): T | null => {
    const entry = ytTtlCache.get(key);
    if (!entry) return null;
    if (entry.exp < Date.now()) {
      ytTtlCache.delete(key);
      return null;
    }
    return entry.data as T;
  };

  const setCached = (key: string, data: any, ttlMs = CACHE_TTL_MS) => {
    if (ytTtlCache.size > 160) {
      const oldest = ytTtlCache.keys().next().value;
      if (oldest) ytTtlCache.delete(oldest);
    }
    ytTtlCache.set(key, { exp: Date.now() + ttlMs, data });
  };

  const innertubePost = async (
    endpoint: 'search' | 'browse' | 'navigation/resolve_url',
    bodyPayload: Record<string, any>
  ) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    try {
      const res = await fetch(`https://www.youtube.com/youtubei/v1/${endpoint}?prettyPrint=false`, {
        method: 'POST',
        signal: controller.signal,
        headers: YT_HEADERS,
        body: JSON.stringify({ context: YT_CONTEXT, ...bodyPayload }),
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };

  const VERIFIED_CHANNEL_ID_SET = new Set(VERIFIED_ISLAMIC_CHANNELS.map((c) => c.channelId));

  const resolveChannelIdentity = async (opts: {
    channelId?: string;
    titleHint?: string;
    videoId?: string;
  }): Promise<{ channelId: string; channelTitle: string } | null> => {
    const rawCid = String(opts.channelId || '').trim();
    const titleHint = String(opts.titleHint || '').trim();
    if (isSafeYouTubeChannelId(rawCid)) {
      return { channelId: rawCid, channelTitle: titleHint };
    }

    const vid = String(opts.videoId || '').trim();
    if (isSafeYouTubeId(vid)) {
      const cacheKey = `resolve_vid_ch:${vid}`;
      const cached = getCached<{ channelId: string; channelTitle: string }>(cacheKey);
      if (cached) return cached;
      try {
        const oe = await fetch(
          `https://www.youtube.com/oembed?url=${encodeURIComponent(
            `https://www.youtube.com/watch?v=${vid}`
          )}&format=json`,
          { signal: AbortSignal.timeout(4500) }
        );
        if (oe.ok) {
          const oj: any = await oe.json();
          const authorUrl = String(oj?.author_url || '').trim();
          const authorName = String(oj?.author_name || titleHint || '').trim();
          if (authorUrl.startsWith('https://www.youtube.com/')) {
            const resolved = await innertubePost('navigation/resolve_url', { url: authorUrl });
            const resolvedId = String(resolved?.endpoint?.browseEndpoint?.browseId || '').trim();
            if (isSafeYouTubeChannelId(resolvedId)) {
              const result = { channelId: resolvedId, channelTitle: authorName };
              setCached(cacheKey, result, 30 * 60 * 1000);
              return result;
            }
          }
        }
      } catch {
        // ignore and try channel title search
      }
    }

    if (titleHint && isTextQuranOrIslamic(titleHint) && !isQueryClearlyDisallowed(titleHint)) {
      const cacheKey = `resolve_title_ch:${titleHint.toLowerCase()}`;
      const cached = getCached<{ channelId: string; channelTitle: string }>(cacheKey);
      if (cached) return cached;
      const searchRes = await innertubePost('search', { query: titleHint, params: 'EgIQAg%3D%3D' });
      const sections =
        searchRes?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer
          ?.contents || [];
      for (const sec of sections) {
        for (const it of sec?.itemSectionRenderer?.contents || []) {
          const cr = it?.channelRenderer;
          const cid = String(cr?.channelId || '').trim();
          const cTitle = String(cr?.title?.simpleText || '').trim();
          if (
            isSafeYouTubeChannelId(cid) &&
            (cTitle.toLowerCase().includes(titleHint.toLowerCase()) ||
              titleHint.toLowerCase().includes(cTitle.toLowerCase()))
          ) {
            const result = { channelId: cid, channelTitle: cTitle || titleHint };
            setCached(cacheKey, result, 30 * 60 * 1000);
            return result;
          }
        }
      }
    }

    return null;
  };

  const applyViewerFilters = <
    T extends { speakerGender: 'male' | 'female'; category?: string; isNasheed?: boolean; title?: string; channelTitle?: string }
  >(
    list: T[],
    viewerGender: NormalizedGenderFilter,
    includeNasheeds = true
  ): { items: T[]; femaleFallbackToMale: boolean } => {
    const nasheedFiltered = includeNasheeds
      ? list
      : list.filter(
          (v) =>
            !v.isNasheed &&
            v.category !== 'nasheed' &&
            !isNasheedText(`${v.title || ''} ${v.channelTitle || ''}`)
        );
    if (viewerGender === 'male') {
      return {
        items: nasheedFiltered.filter((v) => v.speakerGender === 'male'),
        femaleFallbackToMale: false,
      };
    }
    if (viewerGender === 'female') {
      const femaleOnly = nasheedFiltered.filter((v) => v.speakerGender === 'female');
      if (femaleOnly.length > 0) {
        return { items: femaleOnly, femaleFallbackToMale: false };
      }
      return { items: nasheedFiltered, femaleFallbackToMale: nasheedFiltered.length > 0 };
    }
    return { items: nasheedFiltered, femaleFallbackToMale: false };
  };

  const applyGenderFilter = <T extends { speakerGender: 'male' | 'female' }>(
    list: T[],
    viewerGender: NormalizedGenderFilter
  ): { items: T[]; femaleFallbackToMale: boolean } =>
    applyViewerFilters(list, viewerGender, true);

  const parseLikesNumber = (rawText: unknown): number => {
    const clean = String(rawText || '').trim();
    if (!clean) return 120;
    const digitsNorm = clean.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/,/g, '');
    const m = digitsNorm.match(/(\d+(?:\.\d+)?)/);
    if (!m) return 120;
    const base = Number(m[1]) || 0;
    if (/ألف|K/i.test(clean)) return Math.round(base * 1000);
    if (/مليون|M/i.test(clean)) return Math.round(base * 1_000_000);
    return Math.round(base);
  };

  const inferTubeCategory = (
    combined: string,
    isLive: boolean,
    isShort: boolean,
    hintMode?: 'podcast' | 'live' | 'shorts' | 'quran'
  ) => {
    if (isLive || hintMode === 'live') return 'live';
    if (isShort || hintMode === 'shorts') return 'shorts';
    if (isNasheedText(combined)) return 'nasheed';
    if (/بودكاست|podcast/i.test(combined) || hintMode === 'podcast') return 'podcast';
    if (/أذكار|اذكار|حصن المسلم|أدعية|دعاء|azkar|adhkar|dua/i.test(combined)) return 'azkar';
    if (/حديث|أحاديث|البخاري|مسلم|الأربعين النووية|hadith|hadeeth|sunnah|bukhari/i.test(combined)) return 'hadith';
    if (/تفسير|tafsir|السعدي|ابن كثير|الشعراوي/i.test(combined)) return 'tafsir';
    if (/تجويد|tajweed|مخارج|المصحف المعلم|تلقين/i.test(combined)) return 'tajweed';
    if (/قرآن|قران|سورة|تلاوة|قارئ|القارئ|العفاسي|الدوسري|المعيقلي|الحصري|المنشاوي|صبحي|quran|surah|recitation/i.test(combined)) {
      return 'quran';
    }
    return 'islamic';
  };

  const extractReciterHintFromTitle = (title: string): string => {
    const known = [
      'ياسر الدوسري',
      'ماهر المعيقلي',
      'إسلام صبحي',
      'اسلام صبحي',
      'مشاري العفاسي',
      'ناصر القطامي',
      'محمد صديق المنشاوي',
      'محمود خليل الحصري',
      'عبدالرحمن مسعد',
      'عبد الباسط',
      'سعد الغامدي',
      'خالد الجليل',
      'أحمد النفيس',
      'بدر المشاري',
      'عثمان الخميس',
      'نوال العيد',
    ];
    for (const k of known) {
      if (title.includes(k)) return k;
    }
    return 'مقاطع قرآنية وإسلامية';
  };

  const buildVideoFromRenderer = (
    vr: any,
    opts?: { forceShort?: boolean; forcePodcast?: boolean; channelCtx?: { channelId: string; channelTitle: string; channelAvatar?: string } }
  ) => {
    const videoId = String(vr?.videoId || '').trim();
    if (!isSafeYouTubeId(videoId)) return null;

    const title =
      vr?.title?.runs?.map((r: any) => r?.text || '').join('') ||
      vr?.title?.simpleText ||
      vr?.headline?.simpleText ||
      '';
    if (!title.trim()) return null;

    const channelTitle =
      vr?.ownerText?.runs?.[0]?.text ||
      vr?.longBylineText?.runs?.[0]?.text ||
      opts?.channelCtx?.channelTitle ||
      'قناة قرآنية موثوقة';

    const rawChanId =
      vr?.ownerText?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId ||
      vr?.longBylineText?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId ||
      opts?.channelCtx?.channelId ||
      '';
    const channelId = isSafeYouTubeChannelId(rawChanId)
      ? rawChanId
      : `ch_${channelTitle.slice(0, 14)}`;

    const channelAvatar = sanitizeYouTubeImageUrl(
      vr?.channelThumbnailSupportedRenderers?.channelThumbnailWithLinkRenderer?.thumbnail?.thumbnails?.[0]?.url ||
        opts?.channelCtx?.channelAvatar
    );

    const isLive =
      Boolean(vr?.badges?.some((b: any) => String(b?.metadataBadgeRenderer?.style || '').includes('LIVE'))) ||
      Boolean(vr?.thumbnailOverlays?.some((o: any) => o?.thumbnailOverlayTimeStatusRenderer?.style === 'LIVE')) ||
      /بث مباشر|مباشر.*مكة|مباشر.*المدينة|makkah live|madinah live|madina live/i.test(title);

    const rawDur =
      vr?.lengthText?.simpleText ||
      vr?.thumbnailOverlays?.find((o: any) => o?.thumbnailOverlayTimeStatusRenderer?.text?.simpleText)
        ?.thumbnailOverlayTimeStatusRenderer?.text?.simpleText ||
      '';
    const durationLabel = rawDur || (opts?.forceShort ? '0:52' : isLive ? 'مباشر' : 'تلاوة');

    const hasReelEndpoint =
      Boolean(vr?.navigationEndpoint?.reelWatchEndpoint) ||
      String(vr?.navigationEndpoint?.commandMetadata?.webCommandMetadata?.url || '').includes('/shorts/');
    const durSecs = /^\d+:\d{2}$/.test(durationLabel.trim()) ? parseDurationSeconds(durationLabel) : 999;

    const isShort = Boolean(
      opts?.forceShort ||
        hasReelEndpoint ||
        /shorts|#short|شورتس/i.test(title) ||
        (!isLive && durSecs > 0 && durSecs <= 62)
    );

    const combined = `${title} ${channelTitle}`;
    if (!isTextQuranOrIslamic(combined)) return null;

    const category = inferTubeCategory(
      combined,
      isLive,
      isShort,
      opts?.forcePodcast ? 'podcast' : isLive ? 'live' : isShort ? 'shorts' : 'quran'
    );

    const description = vr?.detailedMetadataSnippets?.[0]?.snippetText?.runs
      ?.map((r: any) => r?.text || '')
      .join('')
      .trim();

    return {
      id: videoId,
      title: title.slice(0, 140),
      channelId: String(channelId),
      channelTitle: String(channelTitle).slice(0, 80),
      channelAvatar,
      category,
      speakerGender: inferSpeakerGender(combined),
      isShort,
      isLive,
      isNasheed: category === 'nasheed' || isNasheedText(combined),
      durationLabel,
      viewsLabel: vr?.shortViewCountText?.simpleText || vr?.viewCountText?.simpleText || 'محتوى إسلامي',
      publishedLabel: vr?.publishedTimeText?.simpleText || (isLive ? 'بث مباشر الآن' : 'مختارة إسلامية'),
      likesCount: 1500,
      isNew: /ساعة|ساعات|يوم|أيام|جديد|الآن|أسبوع|hour|day|week|live/i.test(
        `${vr?.publishedTimeText?.simpleText || ''} ${title}`
      ),
      description: description || undefined,
    };
  };

  const buildShortFromLockup = (
    sh: any,
    channelCtx?: { channelId: string; channelTitle: string; channelAvatar?: string }
  ) => {
    if (!sh) return null;
    const endpointId = sh?.onTap?.innertubeCommand?.reelWatchEndpoint?.videoId;
    const urlPath = String(sh?.onTap?.innertubeCommand?.commandMetadata?.webCommandMetadata?.url || '');
    const matchId = urlPath.match(/\/shorts\/([A-Za-z0-9_-]{11})/)?.[1];
    const videoId = String(endpointId || matchId || '').trim();
    if (!isSafeYouTubeId(videoId)) return null;

    const title = String(
      sh?.overlayMetadata?.primaryText?.content ||
        sh?.accessibilityText?.split(',')[0] ||
        ''
    ).trim();
    if (!title) return null;

    const channelTitle = channelCtx?.channelTitle || extractReciterHintFromTitle(title);
    const combined = `${title} ${channelTitle}`;
    if (!isTextQuranOrIslamic(combined)) return null;

    return {
      id: videoId,
      title: title.slice(0, 140),
      channelId: channelCtx?.channelId || `ch_short_${videoId.slice(0, 6)}`,
      channelTitle: String(channelTitle).slice(0, 80),
      channelAvatar: channelCtx?.channelAvatar,
      category: isNasheedText(combined) ? ('nasheed' as const) : ('shorts' as const),
      speakerGender: inferSpeakerGender(combined),
      isShort: true,
      isLive: false,
      isNasheed: isNasheedText(combined),
      durationLabel: '0:52',
      viewsLabel: String(sh?.overlayMetadata?.secondaryText?.content || 'شورتس إسلامية'),
      publishedLabel: 'مقطع قصير',
      likesCount: 2400,
      isNew: true,
    };
  };

  const buildVideoFromLockup = (
    lu: any,
    channelCtx?: { channelId: string; channelTitle: string; channelAvatar?: string },
    forcePodcast = false,
    requireTitleIslamic = false
  ) => {
    const videoId = String(lu?.contentId || '').trim();
    if (!isSafeYouTubeId(videoId)) return null;
    const meta = lu?.metadata?.lockupMetadataViewModel;
    const title = String(meta?.title?.content || '').trim();
    if (!title) return null;

    const rows = meta?.metadata?.contentMetadataViewModel?.metadataRows || [];
    const parts = rows.flatMap((r: any) =>
      (r?.metadataParts || []).map((p: any) => p?.text?.content || '').filter(Boolean)
    );
    const channelTitle = channelCtx?.channelTitle || 'قناة إسلامية موثوقة';
    const combined = `${title} ${channelTitle}`;
    if (isQueryClearlyDisallowed(combined)) return null;
    if (requireTitleIslamic ? !isTextQuranOrIslamic(title) : !isTextQuranOrIslamic(combined)) {
      return null;
    }

    const durBadge =
      lu?.contentImage?.thumbnailViewModel?.overlays?.[0]?.thumbnailOverlayBadgeViewModel?.thumbnailBadges?.[0]
        ?.thumbnailBadgeViewModel?.text || 'فيديو';
    const isLive = /مباشر|LIVE/i.test(String(durBadge));
    const cat = inferTubeCategory(combined, isLive, false, forcePodcast ? 'podcast' : 'quran');

    return {
      id: videoId,
      title: title.slice(0, 140),
      channelId: channelCtx?.channelId || `ch_${channelTitle.slice(0, 14)}`,
      channelTitle: String(channelTitle).slice(0, 80),
      channelAvatar: channelCtx?.channelAvatar,
      category: cat,
      speakerGender: inferSpeakerGender(combined),
      isShort: false,
      isLive,
      isNasheed: cat === 'nasheed' || isNasheedText(combined),
      durationLabel: String(durBadge),
      viewsLabel: String(parts[0] || 'محتوى إسلامي'),
      publishedLabel: String(parts[1] || 'مختارة إسلامية'),
      likesCount: 1600,
      isNew: /ساعة|يوم|أسبوع|أيام|hour|day|week/i.test(String(parts[1] || '')),
    };
  };

  const buildPlaylistFromLockup = (
    lu: any,
    channelCtx: { channelId: string; channelTitle: string }
  ) => {
    const plId = String(lu?.contentId || '').trim();
    if (!isSafeYouTubePlaylistId(plId)) return null;
    const meta = lu?.metadata?.lockupMetadataViewModel;
    const title = String(meta?.title?.content || '').trim();
    if (!title || isQueryClearlyDisallowed(title)) return null;
    if (!isTextQuranOrIslamic(`${title} ${channelCtx.channelTitle}`) && !VERIFIED_CHANNEL_ID_SET.has(channelCtx.channelId)) {
      return null;
    }
    if (VERIFIED_CHANNEL_ID_SET.has(channelCtx.channelId) && isQueryClearlyDisallowed(title)) return null;

    const thumbSources =
      lu?.contentImage?.collectionThumbnailViewModel?.primaryThumbnail?.thumbnailViewModel?.image?.sources ||
      lu?.contentImage?.thumbnailViewModel?.image?.sources ||
      [];
    const thumbnailUrl = sanitizeYouTubeImageUrl(thumbSources[thumbSources.length - 1]?.url);
    const badgeText =
      lu?.contentImage?.collectionThumbnailViewModel?.primaryThumbnail?.thumbnailViewModel?.overlays?.[0]
        ?.thumbnailOverlayBadgeViewModel?.thumbnailBadges?.[0]?.thumbnailBadgeViewModel?.text || '';

    return {
      id: plId,
      title: title.slice(0, 120),
      channelId: channelCtx.channelId,
      channelTitle: channelCtx.channelTitle,
      thumbnailUrl,
      videoCountLabel: badgeText ? String(badgeText) : undefined,
    };
  };

  const extractVideosFromInnertubePayload = (
    data: any,
    opts?: {
      forcePodcast?: boolean;
      requireTitleIslamic?: boolean;
      channelCtx?: { channelId: string; channelTitle: string; channelAvatar?: string };
    }
  ) => {
    const collected: any[] = [];
    const seen = new Set<string>();
    const add = (v: any) => {
      if (v && isSafeYouTubeId(v.id) && !seen.has(v.id)) {
        seen.add(v.id);
        collected.push(v);
      }
    };

    const visit = (node: any) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) {
        for (const el of node) visit(el);
        return;
      }
      if (node.videoRenderer) {
        const built = buildVideoFromRenderer(node.videoRenderer, {
          forcePodcast: opts?.forcePodcast,
          channelCtx: opts?.channelCtx,
        });
        if (built && (!opts?.requireTitleIslamic || isTextQuranOrIslamic(built.title))) {
          add(built);
        }
        return;
      }
      if (node.playlistVideoRenderer) {
        const built = buildVideoFromRenderer(node.playlistVideoRenderer, {
          forcePodcast: opts?.forcePodcast,
          channelCtx: opts?.channelCtx,
        });
        if (built && (!opts?.requireTitleIslamic || isTextQuranOrIslamic(built.title))) {
          add(built);
        }
        return;
      }
      if (node.shortsLockupViewModel) {
        const built = buildShortFromLockup(node.shortsLockupViewModel, opts?.channelCtx);
        if (built && (!opts?.requireTitleIslamic || isTextQuranOrIslamic(built.title))) {
          add(built);
        }
        return;
      }
      if (node.reelItemRenderer) {
        const built = buildVideoFromRenderer(node.reelItemRenderer, {
          forceShort: true,
          channelCtx: opts?.channelCtx,
        });
        if (built && (!opts?.requireTitleIslamic || isTextQuranOrIslamic(built.title))) {
          add(built);
        }
        return;
      }
      if (node.lockupViewModel && node.lockupViewModel.contentType === 'LOCKUP_CONTENT_TYPE_VIDEO') {
        add(
          buildVideoFromLockup(
            node.lockupViewModel,
            opts?.channelCtx,
            opts?.forcePodcast,
            opts?.requireTitleIslamic
          )
        );
        return;
      }
      for (const val of Object.values(node)) {
        if (val && typeof val === 'object') visit(val);
      }
    };

    visit(data?.contents || data);
    return collected;
  };

  const countRawChannelVideoNodes = (node: any): number => {
    let count = 0;
    const visit = (n: any) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) {
        for (const el of n) visit(el);
        return;
      }
      if (
        n.videoRenderer ||
        n.shortsLockupViewModel ||
        n.reelItemRenderer ||
        (n.lockupViewModel && n.lockupViewModel.contentType === 'LOCKUP_CONTENT_TYPE_VIDEO')
      ) {
        count += 1;
        return;
      }
      for (const val of Object.values(n)) {
        if (val && typeof val === 'object') visit(val);
      }
    };
    visit(node);
    return count;
  };

  const extractContinuationToken = (node: any): string | null => {
    let found: string | null = null;
    const visit = (n: any) => {
      if (found || !n || typeof n !== 'object') return;
      if (Array.isArray(n)) {
        for (const el of n) visit(el);
        return;
      }
      const token = n?.continuationItemRenderer?.continuationEndpoint?.continuationCommand?.token;
      if (typeof token === 'string' && token.length > 10) {
        found = token;
        return;
      }
      for (const val of Object.values(n)) {
        if (val && typeof val === 'object') visit(val);
      }
    };
    visit(node);
    return found;
  };

  const fetchChannelTabWithContinuations = async (
    channelId: string,
    tabParams: string,
    channelCtx: { channelId: string; channelTitle: string; channelAvatar?: string },
    maxPages = 2,
    opts?: { forceShort?: boolean; forcePodcast?: boolean; requireTitleIslamic?: boolean }
  ) => {
    const initial = await innertubePost('browse', { browseId: channelId, params: tabParams });
    if (!initial) {
      return {
        items: [],
        playlists: [],
        rawCount: 0,
        nextContinuation: null as string | null,
        metadata: null as any,
      };
    }

    const tabs = initial?.contents?.twoColumnBrowseResultsRenderer?.tabs || [];
    const activeTab = tabs.find((t: any) => t?.tabRenderer?.selected);
    const tabRoot = activeTab?.tabRenderer?.content;

    const allExtracted: any[] = [];
    const playlists: any[] = [];
    let rawCount = 0;

    const collectPlaylists = (n: any) => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) {
        for (const el of n) collectPlaylists(el);
        return;
      }
      if (
        n.lockupViewModel &&
        (n.lockupViewModel.contentType === 'LOCKUP_CONTENT_TYPE_PLAYLIST' ||
          n.lockupViewModel.contentType === 'LOCKUP_CONTENT_TYPE_PODCAST')
      ) {
        const pl = buildPlaylistFromLockup(n.lockupViewModel, channelCtx);
        if (pl) playlists.push(pl);
        return;
      }
      for (const v of Object.values(n)) {
        if (v && typeof v === 'object') collectPlaylists(v);
      }
    };

    if (tabRoot) {
      rawCount += countRawChannelVideoNodes(tabRoot);
      collectPlaylists(tabRoot);
      const firstPage = extractVideosFromInnertubePayload(tabRoot, {
        forcePodcast: opts?.forcePodcast,
        requireTitleIslamic: opts?.requireTitleIslamic,
        channelCtx,
      }).map((v) => (opts?.forceShort ? { ...v, isShort: true, category: 'shorts' } : v));
      allExtracted.push(...firstPage);
    }

    let nextCont = tabRoot ? extractContinuationToken(tabRoot) : null;
    for (let page = 1; page < maxPages && nextCont; page += 1) {
      const contData = await innertubePost('browse', { continuation: nextCont });
      const contItems =
        contData?.onResponseReceivedActions?.[0]?.appendContinuationItemsAction?.continuationItems;
      if (!Array.isArray(contItems) || contItems.length === 0) {
        nextCont = null;
        break;
      }
      rawCount += countRawChannelVideoNodes(contItems);
      const pageItems = extractVideosFromInnertubePayload(contItems, {
        forcePodcast: opts?.forcePodcast,
        requireTitleIslamic: opts?.requireTitleIslamic,
        channelCtx,
      }).map((v) => (opts?.forceShort ? { ...v, isShort: true, category: 'shorts' } : v));
      allExtracted.push(...pageItems);
      nextCont = extractContinuationToken(contItems);
    }

    return {
      items: dedupeVideos(allExtracted),
      playlists,
      rawCount,
      nextContinuation: nextCont,
      metadata: initial?.metadata?.channelMetadataRenderer || null,
    };
  };

  const fetchInnertubeQuranSearch = async (
    rawQuery: string,
    isShortsMode: boolean,
    isLiveMode: boolean,
    isPodcastMode = false
  ) => {
    const cacheKey = `search:${rawQuery.trim().toLowerCase()}:${isShortsMode ? 1 : 0}:${isLiveMode ? 1 : 0}:${isPodcastMode ? 1 : 0}`;
    const cached = getCached<any[]>(cacheKey);
    if (cached) return cached;

    const cleanRaw = rawQuery.trim();
    const hasHashShorts = /#shorts/i.test(cleanRaw);
    const contextSuffix = isLiveMode
      ? ' بث مباشر قران مكة المدينة'
      : isShortsMode
      ? hasHashShorts
        ? ''
        : ' تلاوة قران كريم قصير #shorts'
      : isPodcastMode
      ? ' بودكاست إسلامي تدبر القرآن السيرة'
      : '';
    const searchQuery = `${cleanRaw}${contextSuffix}`.trim();

    const data = await innertubePost('search', { query: searchQuery });
    if (!data) return [];
    const results = extractVideosFromInnertubePayload(data, { forcePodcast: isPodcastMode }).slice(0, 24);
    if (results.length > 0) setCached(cacheKey, results);
    return results;
  };

  const fetchChannelCommunityPosts = async (channelId: string, fallbackChannelTitle?: string) => {
    if (!isSafeYouTubeChannelId(channelId)) return [];
    const cacheKey = `posts:${channelId}`;
    const cached = getCached<any[]>(cacheKey);
    if (cached) return cached;

    const data = await innertubePost('browse', {
      browseId: channelId,
      params: 'EgVwb3N0c_IGBAoCSgA%3D',
    });
    if (!data) return [];

    const channelTitleFallback =
      data?.metadata?.channelMetadataRenderer?.title || fallbackChannelTitle || 'قناة قرآنية موثوقة';
    const tabs = data?.contents?.twoColumnBrowseResultsRenderer?.tabs || [];
    const activeTab = tabs.find((t: any) => t?.tabRenderer?.selected) || tabs.find((t: any) => /posts|المنشورات/i.test(String(t?.tabRenderer?.title || '')));
    const items =
      activeTab?.tabRenderer?.content?.sectionListRenderer?.contents?.[0]?.itemSectionRenderer?.contents || [];

    const collected: any[] = [];
    for (const item of items) {
      const threadPost = item?.backstagePostThreadRenderer?.post;
      const bp = threadPost?.backstagePostRenderer || threadPost?.sharedPostRenderer?.originalPost?.backstagePostRenderer;
      if (!bp) continue;

      const postId = String(bp?.postId || '').trim();
      if (!postId) continue;

      const authorTitle =
        bp?.authorText?.runs?.[0]?.text ||
        threadPost?.sharedPostRenderer?.displayName?.runs?.[0]?.text ||
        channelTitleFallback;
      const authorChanId =
        bp?.authorText?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId || channelId;
      const authorThumbs = bp?.authorThumbnail?.thumbnails || [];
      const channelAvatar = sanitizeYouTubeImageUrl(authorThumbs[authorThumbs.length - 1]?.url);

      const rawText = (bp?.contentText?.runs || []).map((r: any) => r?.text || '').join('').trim();
      const publishedLabel = String(bp?.publishedTimeText?.runs?.[0]?.text || 'منشور قناة يوتيوب');
      const rawPostPath = bp?.publishedTimeText?.runs?.[0]?.navigationEndpoint?.commandMetadata?.webCommandMetadata?.url;
      const postUrl = sanitizeYouTubePostUrl(rawPostPath);
      const likesCount = parseLikesNumber(bp?.voteCount?.simpleText || bp?.voteCount?.accessibility?.accessibilityData?.label);

      // Attachments: image, multi-image, attached video, or poll
      const attach = bp?.backstageAttachment || {};
      const singleThumbs = attach?.backstageImageRenderer?.image?.thumbnails || [];
      const multiThumbs = attach?.postMultiImageRenderer?.images?.[0]?.backstageImageRenderer?.image?.thumbnails || [];
      const chosenThumbList = singleThumbs.length > 0 ? singleThumbs : multiThumbs;
      const imageUrl = sanitizeYouTubeImageUrl(chosenThumbList[chosenThumbList.length - 1]?.url);

      const attachedVideo = attach?.videoRenderer
        ? buildVideoFromRenderer(attach.videoRenderer, {
            channelCtx: { channelId: authorChanId, channelTitle: authorTitle, channelAvatar },
          })
        : undefined;

      const pollChoices = Array.isArray(attach?.pollRenderer?.choices)
        ? attach.pollRenderer.choices
            .map((c: any) => c?.text?.runs?.map((r: any) => r?.text || '').join('').trim())
            .filter(Boolean)
            .slice(0, 5)
        : undefined;

      const combinedForFilter = `${rawText} ${authorTitle} ${attachedVideo?.title || ''} ${(pollChoices || []).join(' ')}`;
      if (DISALLOWED_TUBE_PATTERNS_SERVER_CHECK(combinedForFilter)) continue;

      // Require authentic text, attached Islamic video, or poll — skip silent empty promo cards unless explicitly Quranic
      const hasMeaningfulContent = rawText.length >= 6 || Boolean(attachedVideo) || Boolean(pollChoices?.length);
      if (!hasMeaningfulContent) continue;
      if (!isTextQuranOrIslamic(combinedForFilter)) continue;

      const firstLine = rawText.split('\n')[0]?.trim() || attachedVideo?.title || authorTitle;
      const restText = rawText.includes('\n')
        ? rawText.slice(firstLine.length).trim()
        : rawText;

      const category = /حديث|رواه|ﷺ|نبي/i.test(rawText)
        ? 'hadith'
        : /تفسير|تدبر|معنى/i.test(rawText)
        ? 'tafsir'
        : /سورة|قرآن|آية|تلاوة/i.test(rawText)
        ? 'quran'
        : 'reminder';

      collected.push({
        id: postId,
        channelId: isSafeYouTubeChannelId(authorChanId) ? authorChanId : channelId,
        channelTitle: String(authorTitle).slice(0, 80),
        channelAvatar,
        speakerGender: inferSpeakerGender(`${authorTitle} ${rawText}`),
        category,
        title: firstLine.slice(0, 120),
        body: (restText || rawText || attachedVideo?.title || '').slice(0, 800),
        imageUrl,
        attachedVideo: attachedVideo || undefined,
        pollOptions: pollChoices,
        postUrl,
        publishedLabel,
        likesCount,
        isNew: /ساعة|ساعات|يوم|أيام|hour|day/i.test(publishedLabel),
      });
    }

    setCached(cacheKey, collected, 10 * 60 * 1000);
    return collected;
  };

  const DISALLOWED_TUBE_PATTERNS_SERVER_CHECK = (txt: string) => isQueryClearlyDisallowed(txt);

  const sanitizeSafeTopics = (rawList: any[]): string[] => {
    const out: string[] = [];
    for (const item of rawList) {
      const s = String(item || '').trim().slice(0, 80);
      if (s && isTextQuranOrIslamic(s) && !isQueryClearlyDisallowed(s)) {
        out.push(s);
      }
    }
    return out.slice(0, 6);
  };

  const dedupeVideos = (list: any[]) => {
    const map = new Map<string, any>();
    for (const v of list) {
      if (v && isSafeYouTubeId(v.id) && !map.has(v.id)) {
        map.set(v.id, v);
      }
    }
    return Array.from(map.values());
  };

  const rankPersonalizedVideos = (
    list: any[],
    subIds: Set<string>,
    subTitles: Set<string>,
    recentTopics: string[],
    likedCategories: Record<string, number> = {}
  ) => {
    const priorityRank = (cat: string) =>
      cat === 'quran'
        ? 11
        : cat === 'hadith'
        ? 10
        : cat === 'azkar'
        ? 10
        : cat === 'tafsir'
        ? 9
        : cat === 'tajweed'
        ? 9
        : cat === 'podcast'
        ? 7
        : cat === 'nasheed'
        ? 6
        : cat === 'live'
        ? 5
        : 6;

    return [...list].sort((a, b) => {
      const scoreItem = (v: any) => {
        let s = priorityRank(v.category) + Math.min(12, (likedCategories[v.category] || 0) * 2);
        if (subIds.has(v.channelId) || subTitles.has(String(v.channelTitle || '').toLowerCase())) {
          s += 18;
        }
        const hay = `${v.title} ${v.channelTitle}`.toLowerCase();
        for (const topic of recentTopics) {
          const words = topic.toLowerCase().split(/\s+/).filter((w) => w.length >= 3);
          if (words.some((w) => hay.includes(w))) s += 7;
        }
        if (v.isNew) s += 3;
        return s;
      };
      return scoreItem(b) - scoreItem(a);
    });
  };

  // Rotating broad Islamic content query pools for infinite scroll (Quran + Hadith + Azkar + Seerah + Tafsir + Optional Vocal Nasheeds)
  const HOME_ISLAMIC_QUERY_POOLS: string[][] = [
    [
      'تلاوة القرآن الكريم خاشعة ياسر الدوسري إسلام صبحي',
      'أحاديث نبوية صحيحة وشرحها البخاري ومسلم',
      'أذكار الصباح والمساء والأدعية النبوية الصحيحة',
      'مواعظ إسلامية مؤثرة السيرة النبوية تفسير القرآن',
    ],
    [
      'سورة البقرة والكهف ويوسف تلاوة هادئة',
      'شرح الأربعين النووية أحاديث الرسول ﷺ',
      'الرقية الشرعية وآيات السكينة والطمأنينة',
      'قصص الأنبياء والصحابة دروس إسلامية نافعة',
    ],
    [
      'تعليم تجويد القرآن الكريم ومخارج الحروف',
      'بودكاست إسلامي تدبر القرآن وتزكية النفس',
      'فضائل الذكر والاستغفار والصلاة على النبي',
      'أحكام الصلاة والفقه الإسلامي الميسر',
    ],
    [
      'تلاوات نادرة الحصري المنشاوي عبد الباسط',
      'فوائد من السيرة النبوية وغزوات الرسول ﷺ',
      'أذكار النوم والتحصين اليومي للمسلم',
      'تفسير السعدي تدبر آيات القرآن الكريم',
    ],
  ];

  const SHORTS_ISLAMIC_QUERY_POOLS: string[][] = [
    [
      'تلاوة قران كريم خاشعة #shorts',
      'حديث نبوي قصير موعظة إسلامية #shorts',
      'أذكار الصباح والمساء أدعية قصيرة #shorts',
    ],
    [
      'تدبر آية قرآنية مؤثرة #shorts',
      'قصص الصحابة والسيرة النبوية قصير #shorts',
      'استغفار وتذكير بالله مقطع إسلامي #shorts',
    ],
    [
      'أجمل تلاوات الحرم المكي والمدني #shorts',
      'فقه ميسر وسنة نبوية قصير #shorts',
      'أدعية مستجابة ومواعظ دينية #shorts',
    ],
  ];

  const handleFeedRequest = async (req: Request, res: Response) => {
    try {
      const src = req.method === 'POST' ? req.body || {} : req.query || {};
      const tab = String(src.tab || 'quran');
      const rawGender = String(src.gender || 'male');
      const viewerGender: NormalizedGenderFilter =
        rawGender === 'female' || rawGender === 'all' ? rawGender : 'male';
      const page = Math.max(0, Math.min(30, Number(src.page || 0) || 0));
      const includeNasheeds = src.includeNasheeds !== false && src.includeNasheeds !== 'false';

      const subscriptionsRaw = Array.isArray(src.subscriptions) ? src.subscriptions : [];
      const recentWatchesRaw = Array.isArray(src.recentWatches) ? src.recentWatches : [];
      const likedItemsRaw = Array.isArray(src.likedItems) ? src.likedItems : [];

      const subChannelIds = new Set<string>(
        subscriptionsRaw
          .map((s: any) => String(s?.channelId || '').trim())
          .filter((id: string) => isSafeYouTubeChannelId(id))
      );
      const subChannelTitles = new Set<string>(
        subscriptionsRaw
          .map((s: any) => String(s?.channelTitle || '').trim().toLowerCase())
          .filter(Boolean)
      );

      const safeSubTopics = sanitizeSafeTopics(
        subscriptionsRaw.map((s: any) => s?.channelTitle || '')
      );
      const safeRecentTopics = sanitizeSafeTopics(
        recentWatchesRaw.map((w: any) => w?.title || w?.channelTitle || '')
      );
      const safeLikedTopics = sanitizeSafeTopics(
        likedItemsRaw.map((l: any) => l?.title || l?.channelTitle || '')
      );
      const likedCategories: Record<string, number> = {};
      for (const item of [...recentWatchesRaw, ...likedItemsRaw]) {
        const cat = String(item?.category || '').trim();
        if (cat) likedCategories[cat] = (likedCategories[cat] || 0) + 1;
      }
      const combinedTopics = Array.from(
        new Set([...safeSubTopics, ...safeLikedTopics, ...safeRecentTopics])
      );

      // 1. REAL YOUTUBE COMMUNITY POSTS TAB
      if (tab === 'posts') {
        const channelPool = [
          ...Array.from(subChannelIds).map((cid) => ({
            channelId: cid,
            channelTitle: '',
          })),
          ...VERIFIED_ISLAMIC_CHANNELS,
        ];
        const uniqueIds = Array.from(new Set(channelPool.map((c) => c.channelId)));
        const sliceStart = (page * 6) % Math.max(1, uniqueIds.length);
        const batchChannelIds = uniqueIds.slice(sliceStart, sliceStart + 8);
        const targetIds = batchChannelIds.length > 0 ? batchChannelIds : uniqueIds.slice(0, 8);

        const settled = await Promise.all(
          targetIds.map((cid) =>
            fetchChannelCommunityPosts(
              cid,
              channelPool.find((c) => c.channelId === cid)?.channelTitle
            )
          )
        );
        const allPosts = settled.flat();
        const dedupedPostsMap = new Map<string, any>();
        for (const p of allPosts) {
          if (!dedupedPostsMap.has(p.id)) dedupedPostsMap.set(p.id, p);
        }
        const commPosts = page === 0 ? communityStore.posts || [] : [];
        const sortedPosts = [...commPosts, ...Array.from(dedupedPostsMap.values())].sort((a, b) => {
          const aComm = String(a.id || '').startsWith('comm_') ? 50 : 0;
          const bComm = String(b.id || '').startsWith('comm_') ? 50 : 0;
          const aScore = aComm + (subChannelIds.has(a.channelId) ? 20 : 0) + (a.isNew ? 5 : 0) + (a.attachedVideo ? 3 : 0);
          const bScore = bComm + (subChannelIds.has(b.channelId) ? 20 : 0) + (b.isNew ? 5 : 0) + (b.attachedVideo ? 3 : 0);
          return bScore - aScore;
        });

        const { items, femaleFallbackToMale } = applyViewerFilters(
          sortedPosts,
          viewerGender,
          includeNasheeds
        );
        res.json({
          items,
          hasMore: page < 2 && uniqueIds.length > 6,
          femaleFallbackToMale,
          source: items.length > 0 ? 'youtube_posts' : 'empty',
        });
        return;
      }

      // 2. REAL YOUTUBE SHORTS TAB (Infinite Pagination across diverse Islamic topics)
      if (tab === 'shorts') {
        const basePool = [...SHORTS_ISLAMIC_QUERY_POOLS[page % SHORTS_ISLAMIC_QUERY_POOLS.length]];
        if (includeNasheeds) {
          basePool.push('نشيد إسلامي بدون موسيقى #shorts');
        }
        if (viewerGender === 'female') {
          basePool.unshift('تعليم تجويد القرآن وموعظة للنساء #shorts');
        }
        if (page === 0 && combinedTopics[0]) {
          basePool.unshift(`${combinedTopics[0].split(/\s+/).slice(0, 4).join(' ')} #shorts`);
        } else if (page > 0 && combinedTopics[page % Math.max(1, combinedTopics.length)]) {
          const tPick = combinedTopics[page % combinedTopics.length];
          basePool.unshift(`${tPick.split(/\s+/).slice(0, 4).join(' ')} #shorts`);
        }

        const batches = await Promise.all(
          basePool.slice(0, 4).map((q) => fetchInnertubeQuranSearch(q, true, false, false))
        );
        const commShorts = page === 0 ? (communityStore.videos || []).filter((v) => v.isShort) : [];
        const liveShorts = dedupeVideos(batches.flat()).filter((v) => v.isShort);
        const fallbackShorts = page === 0 ? CURATED_ISLAMIC_TUBE_VIDEOS.filter((v) => v.isShort) : [];
        const rankedRest = rankPersonalizedVideos(
          dedupeVideos([...liveShorts, ...fallbackShorts]),
          subChannelIds,
          subChannelTitles,
          combinedTopics,
          likedCategories
        );
        const mergedShorts = [...commShorts, ...rankedRest];

        const { items, femaleFallbackToMale } = applyViewerFilters(
          mergedShorts,
          viewerGender,
          includeNasheeds
        );
        res.json({
          items,
          hasMore: true,
          femaleFallbackToMale,
          source: liveShorts.length > 0 ? 'youtube_shorts' : 'curated_verified',
        });
        return;
      }

      // 3. REAL YOUTUBE PODCASTS TAB
      if (tab === 'podcasts') {
        const podPools = [
          ['بودكاست تدبر القرآن إسلامي', 'بودكاست السيرة النبوية فقه بدون موسيقى'],
          ['بودكاست إيماني تطوير النفس في الإسلام', 'مجالس العلم والتفسير بودكاست'],
        ];
        const podQueries = [...podPools[page % podPools.length]];
        if (viewerGender === 'female') {
          podQueries.unshift('د نوال العيد تدبر القرآن بودكاست');
        }
        const batches = await Promise.all(
          podQueries.slice(0, 3).map((q) => fetchInnertubeQuranSearch(q, false, false, true))
        );
        const livePods = dedupeVideos(batches.flat()).filter((v) => !v.isShort);
        const fallbackPods =
          page === 0
            ? CURATED_ISLAMIC_TUBE_VIDEOS.filter((v) => v.category === 'podcast' && !v.isShort)
            : [];
        const mergedPods = rankPersonalizedVideos(
          dedupeVideos([...livePods, ...fallbackPods]),
          subChannelIds,
          subChannelTitles,
          combinedTopics,
          likedCategories
        );
        const { items, femaleFallbackToMale } = applyViewerFilters(
          mergedPods,
          viewerGender,
          includeNasheeds
        );
        res.json({
          items,
          hasMore: true,
          femaleFallbackToMale,
          source: livePods.length > 0 ? 'youtube_podcasts' : 'curated_verified',
        });
        return;
      }

      // 4. REAL HARAMAIN LIVE TAB
      if (tab === 'live') {
        const batches = await Promise.all([
          fetchInnertubeQuranSearch('بث مباشر قناة القرآن الكريم مكة المكرمة', false, true, false),
          fetchInnertubeQuranSearch('بث مباشر المسجد النبوي المدينة المنورة', false, true, false),
        ]);
        const liveResults = dedupeVideos(batches.flat()).filter((v) => !v.isShort);
        const fallbackLive = CURATED_ISLAMIC_TUBE_VIDEOS.filter((v) => v.isLive);
        const merged = dedupeVideos([...liveResults, ...fallbackLive]).sort(
          (a, b) => Number(b.isLive) - Number(a.isLive)
        );
        const { items, femaleFallbackToMale } = applyViewerFilters(
          merged,
          viewerGender,
          includeNasheeds
        );
        res.json({
          items,
          hasMore: false,
          femaleFallbackToMale,
          source: liveResults.length > 0 ? 'youtube_live' : 'curated_verified',
        });
        return;
      }

      // 5. SUBSCRIPTIONS TAB (Direct subscribed channels + related Islamic recommendations)
      if (tab === 'subscriptions') {
        const subChannelFetchers = Array.from(subChannelIds)
          .slice(0, 5)
          .map(async (cid) => {
            const data = await innertubePost('browse', {
              browseId: cid,
              params: 'EgZ2aWRlb3PyBgQKAjoA',
            });
            if (!data) return [];
            const title = data?.metadata?.channelMetadataRenderer?.title || '';
            return extractVideosFromInnertubePayload(data, {
              requireTitleIslamic: !VERIFIED_CHANNEL_ID_SET.has(cid),
              channelCtx: { channelId: cid, channelTitle: title },
            });
          });
        const topicQueries = combinedTopics
          .slice(0, 2)
          .map((t) => fetchInnertubeQuranSearch(t, false, false, false));

        const settled = await Promise.all([...subChannelFetchers, ...topicQueries]);
        const liveSubVids = dedupeVideos(settled.flat());
        const fallbackVids = page === 0 ? CURATED_ISLAMIC_TUBE_VIDEOS : [];
        const ranked = rankPersonalizedVideos(
          dedupeVideos([...liveSubVids, ...fallbackVids]),
          subChannelIds,
          subChannelTitles,
          combinedTopics,
          likedCategories
        );
        const { items, femaleFallbackToMale } = applyViewerFilters(
          ranked,
          viewerGender,
          includeNasheeds
        );
        res.json({
          items,
          shorts: items.filter((v) => v.isShort),
          hasMore: false,
          femaleFallbackToMale,
          source: liveSubVids.length > 0 ? 'youtube_subscriptions' : 'curated_verified',
        });
        return;
      }

      // 6. HOME ('quran') TAB: Diverse Islamic Feed (Quran + Hadith + Azkar + Tafsir + Podcasts + Optional Vocal Nasheeds) + Endless Pagination
      const homeLongQueries = [
        ...HOME_ISLAMIC_QUERY_POOLS[page % HOME_ISLAMIC_QUERY_POOLS.length],
      ];
      if (includeNasheeds) {
        homeLongQueries.push(
          page % 2 === 0
            ? 'أناشيد إسلامية بدون موسيقى بدون إيقاع'
            : 'نشيد إسلامي هادف مؤثر بدون موسيقى'
        );
      }
      if (viewerGender === 'female') {
        homeLongQueries.unshift('نوال العيد تدبر القرآن تعليم التجويد وأحكام للنساء');
      }
      if (combinedTopics.length > 0) {
        const topicPick = combinedTopics[page % combinedTopics.length];
        homeLongQueries.unshift(topicPick.split(/\s+/).slice(0, 5).join(' '));
      }

      const shortPoolForHome = SHORTS_ISLAMIC_QUERY_POOLS[page % SHORTS_ISLAMIC_QUERY_POOLS.length];
      const homeShortQuery =
        page === 0 && combinedTopics[0]
          ? `${combinedTopics[0].split(/\s+/).slice(0, 4).join(' ')} #shorts`
          : shortPoolForHome[0];

      const [longBatches, shortBatch, extraShortBatch] = await Promise.all([
        Promise.all(homeLongQueries.slice(0, 5).map((q) => fetchInnertubeQuranSearch(q, false, false, false))),
        fetchInnertubeQuranSearch(homeShortQuery, true, false, false),
        fetchInnertubeQuranSearch(shortPoolForHome[1] || 'حديث نبوي قصير #shorts', true, false, false),
      ]);

      const rawCombined = dedupeVideos([...longBatches.flat(), ...shortBatch, ...extraShortBatch]);
      const longPool = dedupeVideos([
        ...rawCombined.filter((v) => !v.isShort),
        ...(page === 0 ? CURATED_ISLAMIC_TUBE_VIDEOS.filter((v) => !v.isShort) : []),
      ]);
      const shortsPool = dedupeVideos([
        ...rawCombined.filter((v) => v.isShort),
        ...(page === 0 ? CURATED_ISLAMIC_TUBE_VIDEOS.filter((v) => v.isShort) : []),
      ]);

      const commLong = page === 0 ? (communityStore.videos || []).filter((v) => !v.isShort) : [];
      const commShorts = page === 0 ? (communityStore.videos || []).filter((v) => v.isShort) : [];

      const rankedLong = rankPersonalizedVideos(
        longPool,
        subChannelIds,
        subChannelTitles,
        combinedTopics,
        likedCategories
      );
      const rankedShorts = rankPersonalizedVideos(
        shortsPool,
        subChannelIds,
        subChannelTitles,
        combinedTopics,
        likedCategories
      );

      const filteredLong = applyViewerFilters(
        [...commLong, ...rankedLong],
        viewerGender,
        includeNasheeds
      );
      const filteredShorts = applyViewerFilters(
        [...commShorts, ...rankedShorts],
        viewerGender,
        includeNasheeds
      );

      res.json({
        items: filteredLong.items,
        shorts: filteredShorts.items,
        hasMore: true,
        femaleFallbackToMale: filteredLong.femaleFallbackToMale,
        source: rawCombined.length > 0 ? 'youtube_personalized' : 'curated_verified',
      });
    } catch {
      res.status(500).json({ error: 'Failed to load YouTube Islamic feed.' });
    }
  };

  app.get('/api/islamic-tube/feed', handleFeedRequest);
  app.post('/api/islamic-tube/feed', handleFeedRequest);

  app.get('/api/islamic-tube/channel/:channelId', async (req, res) => {
    try {
      const rawChannelId = String(req.params.channelId || '').trim();
      const titleHint = String(req.query.title || '').trim().slice(0, 80);
      const sampleVideoId = String(req.query.videoId || '').trim();

      const resolved = await resolveChannelIdentity({
        channelId: rawChannelId,
        titleHint,
        videoId: sampleVideoId,
      });

      if (!resolved) {
        res.json({
          channelId: rawChannelId,
          channelTitle: titleHint || 'قناة قرآنية موثوقة',
          speakerGender: inferSpeakerGender(titleHint),
          longVideos: [],
          shorts: [],
          liveStreams: [],
          podcasts: [],
          playlists: [],
          posts: [],
          nextVideosToken: null,
          hasHiddenNonIslamic: false,
        });
        return;
      }

      const channelId = resolved.channelId;
      const cacheKey = `channel_v2:${channelId}`;
      const cached = getCached<any>(cacheKey);
      if (cached) {
        res.json(cached);
        return;
      }

      const prelimTitle = resolved.channelTitle || titleHint || 'قناة قرآنية موثوقة';
      const prelimCtx = { channelId, channelTitle: prelimTitle };
      const requireTitleStrict = !VERIFIED_CHANNEL_ID_SET.has(channelId);

      // Fetch ALL real sections of THIS specific channel strictly (Videos x2 pages, Shorts x2 pages, Live streams, Podcasts, Playlists, Community Posts)
      const [videosRes, shortsRes, streamsRes, podcastsTabRes, playlistsTabRes, postsList] =
        await Promise.all([
          fetchChannelTabWithContinuations(channelId, 'EgZ2aWRlb3PyBgQKAjoA', prelimCtx, 2, {
            requireTitleIslamic: requireTitleStrict,
          }),
          fetchChannelTabWithContinuations(channelId, 'EgZzaG9ydHPyBgUKA5oBAA%3D%3D', prelimCtx, 2, {
            forceShort: true,
            requireTitleIslamic: requireTitleStrict,
          }),
          fetchChannelTabWithContinuations(channelId, 'EgdzdHJlYW1z8gYECgJ6AA%3D%3D', prelimCtx, 1, {
            requireTitleIslamic: requireTitleStrict,
          }),
          fetchChannelTabWithContinuations(channelId, 'Eghwb2RjYXN0c_IGBQoDugEA', prelimCtx, 1, {
            forcePodcast: true,
            requireTitleIslamic: requireTitleStrict,
          }),
          fetchChannelTabWithContinuations(channelId, 'EglwbGF5bGlzdHPyBgoKCEIGCgIQaCIA', prelimCtx, 1, {
            requireTitleIslamic: requireTitleStrict,
          }),
          fetchChannelCommunityPosts(channelId, prelimTitle),
        ]);

      const meta = videosRes.metadata || shortsRes.metadata || streamsRes.metadata;
      const finalTitle = String(meta?.title || prelimTitle).trim();
      const avatarRaw =
        meta?.avatar?.thumbnails?.[meta?.avatar?.thumbnails?.length - 1]?.url ||
        postsList[0]?.channelAvatar;
      const channelAvatar = sanitizeYouTubeImageUrl(avatarRaw);
      const finalCtx = { channelId, channelTitle: finalTitle, channelAvatar };

      // Also fetch videos from top 2 podcast playlists if the channel has podcast collections
      const podcastPlaylists = playlistsTabRes.playlists.length > 0
        ? podcastsTabRes.playlists
        : podcastsTabRes.playlists;
      let podcastEpisodeVideos: any[] = [];
      if (podcastsTabRes.playlists.length > 0) {
        const podPlBatches = await Promise.all(
          podcastsTabRes.playlists.slice(0, 2).map(async (pl: any) => {
            const plData = await innertubePost('browse', { browseId: `VL${pl.id}` });
            if (!plData) return [];
            return extractVideosFromInnertubePayload(plData, {
              forcePodcast: true,
              requireTitleIslamic: requireTitleStrict,
              channelCtx: finalCtx,
            });
          })
        );
        podcastEpisodeVideos = podPlBatches.flat();
      }

      const patchOwner = (list: any[]) =>
        list.map((v) => ({
          ...v,
          channelId,
          channelTitle: finalTitle,
          channelAvatar: channelAvatar || v.channelAvatar,
        }));

      const allTabVideos = patchOwner(videosRes.items);
      const allLive = patchOwner(streamsRes.items).map((v) => ({
        ...v,
        isLive: v.isLive || /بث|مباشر|live/i.test(v.title),
      }));
      const allShorts = patchOwner(
        dedupeVideos([...shortsRes.items, ...allTabVideos.filter((v) => v.isShort)])
      );
      const allPodcasts = patchOwner(
        dedupeVideos([
          ...podcastsTabRes.items,
          ...podcastEpisodeVideos,
          ...allTabVideos.filter((v) => v.category === 'podcast'),
        ])
      );
      const longVideos = allTabVideos.filter((v) => !v.isShort && v.category !== 'podcast');

      const mergedPlaylists = [
        ...playlistsTabRes.playlists,
        ...podcastsTabRes.playlists,
      ].filter((pl, idx, arr) => arr.findIndex((x) => x.id === pl.id) === idx);

      const rawSeenTotal = videosRes.rawCount + shortsRes.rawCount;
      const islamicFoundTotal = longVideos.length + allShorts.length + allPodcasts.length + allLive.length;
      const hasHiddenNonIslamic = rawSeenTotal > islamicFoundTotal;

      const payload = {
        channelId,
        channelTitle: finalTitle,
        channelAvatar,
        speakerGender: inferSpeakerGender(finalTitle),
        longVideos,
        shorts: allShorts,
        liveStreams: allLive,
        podcasts: allPodcasts,
        playlists: mergedPlaylists,
        posts: postsList.map((p) => ({
          ...p,
          channelId,
          channelTitle: finalTitle,
          channelAvatar: channelAvatar || p.channelAvatar,
        })),
        nextVideosToken: videosRes.nextContinuation,
        hasHiddenNonIslamic,
      };

      setCached(cacheKey, payload);
      res.json(payload);
    } catch {
      res.status(500).json({ error: 'Failed to load channel profile.' });
    }
  });

  // Load more videos inside a specific channel (continuation pagination)
  const handleChannelMore = async (req: Request, res: Response) => {
    try {
      const channelId = String(req.params.channelId || '').trim();
      const src = req.method === 'POST' ? req.body || {} : req.query || {};
      const continuation = String(src.continuation || '').trim();
      const channelTitle = String(src.title || '').trim().slice(0, 80);
      if (
        !isSafeYouTubeChannelId(channelId) ||
        !continuation ||
        continuation.length > 16000 ||
        !/^[A-Za-z0-9%+/=_-]+$/.test(continuation)
      ) {
        res.status(400).json({ items: [], nextVideosToken: null });
        return;
      }

      const contData = await innertubePost('browse', { continuation });
      const contItems =
        contData?.onResponseReceivedActions?.[0]?.appendContinuationItemsAction?.continuationItems ||
        [];
      const requireTitleStrict = !VERIFIED_CHANNEL_ID_SET.has(channelId);
      const extracted = extractVideosFromInnertubePayload(contItems, {
        requireTitleIslamic: requireTitleStrict,
        channelCtx: { channelId, channelTitle: channelTitle || 'قناة قرآنية موثوقة' },
      });
      const nextToken = extractContinuationToken(contItems);
      res.json({
        items: extracted,
        nextVideosToken: nextToken,
      });
    } catch {
      res.json({ items: [], nextVideosToken: null });
    }
  };
  app.get('/api/islamic-tube/channel/:channelId/more', handleChannelMore);
  app.post('/api/islamic-tube/channel/:channelId/more', handleChannelMore);

  // Fetch videos inside a specific channel playlist (strictly Islamic filtered)
  app.get('/api/islamic-tube/playlist/:playlistId', async (req, res) => {
    try {
      const playlistId = String(req.params.playlistId || '').trim();
      const channelId = String(req.query.channelId || '').trim();
      const channelTitle = String(req.query.channelTitle || '').trim().slice(0, 80);
      if (!isSafeYouTubePlaylistId(playlistId)) {
        res.status(400).json({ items: [] });
        return;
      }
      const cacheKey = `playlist:${playlistId}`;
      const cached = getCached<any[]>(cacheKey);
      if (cached) {
        res.json({ items: cached });
        return;
      }

      const plData = await innertubePost('browse', { browseId: `VL${playlistId}` });
      if (!plData) {
        res.json({ items: [] });
        return;
      }
      const tabRoot = plData?.contents?.twoColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content;
      const items = extractVideosFromInnertubePayload(tabRoot || plData, {
        requireTitleIslamic: !VERIFIED_CHANNEL_ID_SET.has(channelId),
        channelCtx: isSafeYouTubeChannelId(channelId)
          ? { channelId, channelTitle: channelTitle || 'قناة قرآنية موثوقة' }
          : undefined,
      });
      setCached(cacheKey, items);
      res.json({ items });
    } catch {
      res.json({ items: [] });
    }
  });

  // Real Subscription Notifications: strictly notifies ONLY on NEW Islamic/Quranic videos
  app.post('/api/islamic-tube/notifications', async (req, res) => {
    try {
      const subscriptionsRaw = Array.isArray(req.body?.subscriptions) ? req.body.subscriptions : [];
      const seenSet = new Set<string>(
        (Array.isArray(req.body?.seenVideoIds) ? req.body.seenVideoIds : [])
          .map((id: any) => String(id || '').trim())
          .filter((id: string) => isSafeYouTubeId(id))
      );
      const rawGender = String(req.body?.gender || 'male');
      const viewerGender: NormalizedGenderFilter =
        rawGender === 'female' || rawGender === 'all' ? rawGender : 'male';

      const limitedSubs = subscriptionsRaw.slice(0, 10);
      const resolvedMappings: Array<{ oldChannelId: string; newChannelId: string; channelTitle: string }> = [];

      const perSubResults = await Promise.all(
        limitedSubs.map(async (sub: any) => {
          const oldCid = String(sub?.channelId || '').trim();
          const titleHint = String(sub?.channelTitle || '').trim();
          const sampleVid = String(sub?.sampleVideoId || sub?.lastSeenVideoId || '').trim();

          const resolved = await resolveChannelIdentity({
            channelId: oldCid,
            titleHint,
            videoId: sampleVid,
          });
          if (!resolved) return [];

          const realCid = resolved.channelId;
          if (realCid !== oldCid) {
            resolvedMappings.push({
              oldChannelId: oldCid,
              newChannelId: realCid,
              channelTitle: resolved.channelTitle || titleHint,
            });
          }

          const cacheKey = `notif_ch:${realCid}`;
          let channelLatest = getCached<any[]>(cacheKey);
          if (!channelLatest) {
            const ctx = { channelId: realCid, channelTitle: resolved.channelTitle || titleHint || 'قناة إسلامية' };
            const [vidTab, shortTab] = await Promise.all([
              fetchChannelTabWithContinuations(realCid, 'EgZ2aWRlb3PyBgQKAjoA', ctx, 1, {
                // ALWAYS strictly verify title itself is Islamic for notifications so mixed channels NEVER alert on non-Islamic uploads!
                requireTitleIslamic: true,
              }),
              fetchChannelTabWithContinuations(realCid, 'EgZzaG9ydHPyBgUKA5oBAA%3D%3D', ctx, 1, {
                forceShort: true,
                requireTitleIslamic: true,
              }),
            ]);
            const finalName = String(
              vidTab.metadata?.title || shortTab.metadata?.title || ctx.channelTitle
            ).trim();
            channelLatest = dedupeVideos([...vidTab.items.slice(0, 5), ...shortTab.items.slice(0, 3)]).map(
              (v) => ({
                ...v,
                channelId: realCid,
                channelTitle: finalName,
              })
            );
            setCached(cacheKey, channelLatest, 5 * 60 * 1000);
          }

          return channelLatest
            .filter((v) => !seenSet.has(v.id) && v.id !== sub?.lastSeenVideoId)
            .slice(0, 3);
        })
      );

      const allNotifs = dedupeVideos(perSubResults.flat());
      const { items } = applyGenderFilter(allNotifs, viewerGender);
      res.json({
        items: items.slice(0, 20),
        resolvedMappings,
      });
    } catch {
      res.json({ items: [], resolvedMappings: [] });
    }
  });

  app.get('/api/islamic-tube/related', async (req, res) => {
    try {
      const videoId = String(req.query.videoId || '').trim();
      const title = String(req.query.title || '').trim().slice(0, 100);
      const channelTitle = String(req.query.channelTitle || '').trim().slice(0, 60);
      const rawGender = String(req.query.gender || 'male');
      const viewerGender: NormalizedGenderFilter =
        rawGender === 'female' || rawGender === 'all' ? rawGender : 'male';

      const baseQuery = isTextQuranOrIslamic(`${title} ${channelTitle}`)
        ? `${channelTitle} ${title}`.split(/\s+/).slice(0, 6).join(' ')
        : 'تلاوة القرآن الكريم';

      const liveRelated = await fetchInnertubeQuranSearch(baseQuery, false, false, false);
      const pool = dedupeVideos([
        ...liveRelated,
        ...CURATED_ISLAMIC_TUBE_VIDEOS.filter((v) => !v.isShort),
      ]).filter((v) => v.id !== videoId && !v.isShort);

      const { items } = applyGenderFilter(pool, viewerGender);
      res.json({ items: items.slice(0, 12) });
    } catch {
      res.json({ items: CURATED_ISLAMIC_TUBE_VIDEOS.filter((v) => !v.isShort).slice(0, 10) });
    }
  });

  // Search YouTube Channels matching query and extract strictly their Islamic videos (filtering mixed channels)
  const searchIslamicChannelsWithFilter = async (cleanQuery: string) => {
    const chanRes = await innertubePost('search', { query: cleanQuery, params: 'EgIQAg%3D%3D' });
    const sections =
      chanRes?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer
        ?.contents || [];

    const candidates: Array<{
      channelId: string;
      channelTitle: string;
      channelAvatar?: string;
      subscriberCount?: string;
    }> = [];

    for (const sec of sections) {
      for (const it of sec?.itemSectionRenderer?.contents || []) {
        const cr = it?.channelRenderer;
        const cid = String(cr?.channelId || '').trim();
        const cTitle = String(cr?.title?.simpleText || '').trim();
        if (!isSafeYouTubeChannelId(cid) || !cTitle) continue;
        if (isQueryClearlyDisallowed(cTitle)) continue;
        const thumbs = cr?.thumbnail?.thumbnails || [];
        candidates.push({
          channelId: cid,
          channelTitle: cTitle.slice(0, 80),
          channelAvatar: sanitizeYouTubeImageUrl(thumbs[thumbs.length - 1]?.url),
          subscriberCount: String(cr?.videoCountText?.simpleText || cr?.subscriberCountText?.simpleText || '').trim(),
        });
      }
    }

    const verifiedChannels: any[] = [];
    const islamicChannelVideos: any[] = [];

    await Promise.all(
      candidates.slice(0, 3).map(async (cand) => {
        const isOfficialIslamic = VERIFIED_CHANNEL_ID_SET.has(cand.channelId);
        const tabData = await fetchChannelTabWithContinuations(
          cand.channelId,
          'EgZ2aWRlb3PyBgQKAjoA',
          { channelId: cand.channelId, channelTitle: cand.channelTitle, channelAvatar: cand.channelAvatar },
          1,
          { requireTitleIslamic: !isOfficialIslamic }
        );
        if (tabData.items.length > 0) {
          verifiedChannels.push({
            channelId: cand.channelId,
            channelTitle: cand.channelTitle,
            channelAvatar: cand.channelAvatar,
            subscriberCount: cand.subscriberCount,
            speakerGender: inferSpeakerGender(cand.channelTitle),
            islamicCount: tabData.items.length,
            hasMixedFiltered: tabData.rawCount > tabData.items.length,
          });
          islamicChannelVideos.push(...tabData.items.slice(0, 8));
        }
      })
    );

    return {
      channels: verifiedChannels,
      channelVideos: dedupeVideos(islamicChannelVideos),
    };
  };

  app.post('/api/islamic-tube/search', async (req, res) => {
    try {
      const { query, viewerGender: rawGender, tab, lang, includeNasheeds: rawNasheed } = req.body || {};
      const cleanQuery = String(query || '').trim().slice(0, 140);
      const viewerGender: NormalizedGenderFilter =
        rawGender === 'female' || rawGender === 'all' ? rawGender : 'male';
      const uiLang = lang === 'en' ? 'en' : 'ar';
      const includeNasheeds = rawNasheed !== false && rawNasheed !== 'false';

      if (!cleanQuery) {
        const { items, femaleFallbackToMale } = applyViewerFilters(
          CURATED_ISLAMIC_TUBE_VIDEOS,
          viewerGender,
          includeNasheeds
        );
        res.json({
          rejected: false,
          items,
          shorts: items.filter((v) => v.isShort),
          channels: [],
          femaleFallbackToMale,
          source: 'curated_verified',
        });
        return;
      }

      // Step 1: Deterministic fast reject of clearly disallowed non-Islamic queries (songs, music, gaming, films)
      if (isQueryClearlyDisallowed(cleanQuery)) {
        res.json({
          rejected: true,
          reason:
            uiLang === 'en'
              ? 'Search here is strictly dedicated to the Holy Quran and authentic Islamic content.'
              : 'البحث في هذه الصفحة مخصّص للقرآن الكريم والمحتوى الإسلامي الموثوق فقط.',
          items: [],
          shorts: [],
          channels: [],
          femaleFallbackToMale: false,
        });
        return;
      }

      // Step 2: Check Islamic allowlist or classify via Gemini (keeping creator names open to mixed-channel inspection unless explicitly disallowed)
      let allowedByTerm = isTextQuranOrIslamic(cleanQuery);
      let geminiDefinitelyEntertainment = false;

      if (!allowedByTerm) {
        const apiKey = process.env.GEMINI_API_KEY;
        if (apiKey && apiKey !== 'MY_GEMINI_API_KEY') {
          try {
            const ai = getAiClient();
            const clsResp = await ai.models.generateContent({
              model: 'gemini-4-hydrogen',
              contents: `Determine if this search query is about the Holy Quran, authentic Islamic knowledge (Hadith, Azkar, Tafsir, Seerah, Fiqh, Scholars, Duas, vocal-only Nasheeds), OR a creator/speaker known to have Islamic videos (even if mixed). Reject pure music singers, gamers, movies, football/sports, pranks, or non-Islamic entertainment.\nQuery: "${cleanQuery}"`,
              config: {
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    allowed: { type: Type.BOOLEAN },
                    definitelyNonIslamicEntertainment: { type: Type.BOOLEAN },
                    reasonAr: { type: Type.STRING },
                  },
                  required: ['allowed', 'definitelyNonIslamicEntertainment', 'reasonAr'],
                },
              },
            });
            const cls = JSON.parse(clsResp.text || '{}');
            allowedByTerm = Boolean(cls.allowed);
            geminiDefinitelyEntertainment = Boolean(cls.definitelyNonIslamicEntertainment);
            if (geminiDefinitelyEntertainment && !allowedByTerm) {
              res.json({
                rejected: true,
                reason:
                  uiLang === 'en'
                    ? 'This channel or query does not belong to Quranic or Islamic content.'
                    : cls.reasonAr ||
                      'هذا المحتوى أو القناة غير إسلامية — يُعرض هنا المحتوى الإسلامي الموثوق فقط.',
                items: [],
                shorts: [],
                channels: [],
                femaleFallbackToMale: false,
              });
              return;
            }
          } catch {
            // Continue to live YouTube channel/video verification
          }
        }
      }

      const isShorts = tab === 'shorts';
      const isLive = tab === 'live';
      const isPodcast = tab === 'podcasts';

      const [liveMain, liveShorts, channelScan] = await Promise.all([
        fetchInnertubeQuranSearch(cleanQuery, isShorts, isLive, isPodcast),
        isShorts ? Promise.resolve([]) : fetchInnertubeQuranSearch(cleanQuery, true, false, false),
        searchIslamicChannelsWithFilter(cleanQuery),
      ]);

      const combinedLive = dedupeVideos([
        ...(channelScan.channelVideos || []),
        ...(liveMain || []),
      ]);

      // If user searched for a creator/topic that isn't inherently Islamic AND has ZERO genuine Islamic videos or channels -> Reject cleanly!
      if (!allowedByTerm && combinedLive.length === 0 && (channelScan.channels || []).length === 0) {
        res.json({
          rejected: true,
          reason:
            uiLang === 'en'
              ? 'No authentic Islamic content or Islamic channel was found for this search.'
              : 'لم يتم العثور على قناة أو مقاطع إسلامية لهذا البحث (غير إسلامي).',
          items: [],
          shorts: [],
          channels: [],
          femaleFallbackToMale: false,
        });
        return;
      }

      const mergedList = dedupeVideos(
        combinedLive.length > 0
          ? isShorts
            ? combinedLive.filter((v) => v.isShort)
            : combinedLive
          : CURATED_ISLAMIC_TUBE_VIDEOS.filter((v) =>
              isShorts ? v.isShort : isLive ? v.isLive : isPodcast ? v.category === 'podcast' : true
            )
      );

      const shortsFromSearch = dedupeVideos([
        ...mergedList.filter((v) => v.isShort),
        ...liveShorts.filter((v) => v.isShort),
      ]);

      const effectiveNasheeds = includeNasheeds || isNasheedText(cleanQuery);
      const { items, femaleFallbackToMale } = applyViewerFilters(
        mergedList,
        viewerGender,
        effectiveNasheeds
      );
      const filteredShorts = applyViewerFilters(
        shortsFromSearch,
        viewerGender,
        effectiveNasheeds
      ).items;

      res.json({
        rejected: false,
        items,
        shorts: filteredShorts,
        channels: channelScan.channels || [],
        femaleFallbackToMale,
        source: combinedLive.length > 0 ? 'youtube_filtered' : 'curated_verified',
      });
    } catch {
      res.status(500).json({ error: 'Failed to search Islamic videos.' });
    }
  });

  // Check / Proxy downloadable progressive audio/video stream for in-app Offline Downloads
  app.get('/api/islamic-tube/offline-media/:videoId', async (req, res) => {
    try {
      const videoId = String(req.params.videoId || '').trim();
      if (!isSafeYouTubeId(videoId)) {
        res.status(400).json({ available: false, error: 'Invalid video ID' });
        return;
      }

      const playerResp = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
        method: 'POST',
        signal: AbortSignal.timeout(7000),
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'com.google.ios.youtube/19.29.1 (iPhone16,2; U; CPU iOS 17_5_1 like Mac OS X)',
        },
        body: JSON.stringify({
          context: {
            client: {
              clientName: 'IOS',
              clientVersion: '19.29.1',
              deviceMake: 'Apple',
              deviceModel: 'iPhone16,2',
              hl: 'ar',
              gl: 'SA',
            },
          },
          videoId,
        }),
      });

      if (!playerResp.ok) {
        res.status(422).json({ available: false, reason: 'youtube_stream_restricted' });
        return;
      }

      const pData: any = await playerResp.json();
      const formats: any[] = [
        ...(pData?.streamingData?.formats || []),
        ...(pData?.streamingData?.adaptiveFormats || []),
      ];
      const progressiveMp4 = formats.find(
        (f) => f?.url && typeof f?.mimeType === 'string' && f.mimeType.startsWith('video/mp4') && f.audioQuality
      );
      const audioOnly = formats.find(
        (f) => f?.url && typeof f?.mimeType === 'string' && (f.mimeType.startsWith('audio/mp4') || f.mimeType.startsWith('audio/webm'))
      );
      const chosen = progressiveMp4 || audioOnly;
      if (!chosen?.url) {
        res.status(422).json({ available: false, reason: 'youtube_stream_restricted' });
        return;
      }

      const upstream = await fetch(String(chosen.url), {
        signal: AbortSignal.timeout(25000),
        headers: { 'User-Agent': 'com.google.ios.youtube/19.29.1' },
      });
      if (!upstream.ok || !upstream.body) {
        res.status(422).json({ available: false, reason: 'youtube_stream_restricted' });
        return;
      }

      const mime = String(chosen.mimeType || 'video/mp4').split(';')[0].trim();
      res.setHeader('Content-Type', mime);
      res.setHeader('X-Offline-Media-Kind', progressiveMp4 ? 'video' : 'audio');
      const arrBuf = await upstream.arrayBuffer();
      res.send(Buffer.from(arrBuf));
    } catch {
      res.status(422).json({ available: false, reason: 'youtube_stream_restricted' });
    }
  });

  // ==========================================
  // ISLAMIC RADIO HUB APIs (Free Public Stations, 24/7 UTC Simulated, Admission & Podcast)
  // ==========================================
  const FALLBACK_RADIO_STATIONS = [
    {
      id: 'st_makkah',
      nameAr: 'إذاعة القرآن الكريم — مكة المكرمة',
      nameEn: 'Holy Quran Radio — Makkah',
      url: 'https://qurango.net/radio/tarateel',
      fallbackUrl: 'https://qurango.net/radio/abdulrahman_alsudaes',
      countryAr: 'السعودية',
      countryEn: 'Saudi Arabia',
      category: 'haramain',
      isRealLive: true,
      stationKind: 'live_radio',
    },
    {
      id: 'st_knowledge_tafsir',
      nameAr: 'الإذاعة العلمية والتفسير والفتاوى الشرعية',
      nameEn: 'Scientific Knowledge, Tafsir & Fatwa Radio',
      url: 'https://qurango.net/radio/tafseer',
      fallbackUrl: 'https://qurango.net/radio/tarateel',
      countryAr: 'الإذاعة العلمية والتفسير',
      countryEn: 'Scientific & Tafsir Radio',
      category: 'scientific',
      isRealLive: true,
      stationKind: 'live_radio',
    },
    {
      id: 'st_knowledge_sakinah',
      nameAr: 'الإذاعة العلمية — آيات السكينة والتدبر والرقية',
      nameEn: 'Scientific & Spiritual Serenity Quran Radio',
      url: 'https://qurango.net/radio/sakeenah',
      fallbackUrl: 'https://qurango.net/radio/tafseer',
      countryAr: 'الإذاعة العلمية والتفسير',
      countryEn: 'Scientific & Tafsir Radio',
      category: 'scientific',
      isRealLive: true,
      stationKind: 'live_radio',
    },
    {
      id: 'st_alafasy',
      nameAr: 'إذاعة الشيخ مشاري راشد العفاسي — الكويت',
      nameEn: 'Mishary Alafasy Radio — Kuwait',
      url: 'https://qurango.net/radio/mishary_alafasi',
      fallbackUrl: 'https://server8.mp3quran.net/afs/001.mp3',
      countryAr: 'الكويت',
      countryEn: 'Kuwait',
      category: 'gulf',
      isRealLive: true,
      stationKind: 'live_radio',
    },
    {
      id: 'st_abdulbasit',
      nameAr: 'إذاعة الشيخ عبد الباسط عبد الصمد — مصر',
      nameEn: 'Abdul Basit Radio — Egypt',
      url: 'https://qurango.net/radio/abdulbasit_abdulsamad',
      fallbackUrl: 'https://server7.mp3quran.net/basit/001.mp3',
      countryAr: 'مصر',
      countryEn: 'Egypt',
      category: 'egypt',
      isRealLive: true,
      stationKind: 'live_radio',
    },
    {
      id: 'st_sudais',
      nameAr: 'إذاعة الشيخ عبد الرحمن السديس — السعودية',
      nameEn: 'Abdul Rahman Al-Sudais Radio — Saudi Arabia',
      url: 'https://qurango.net/radio/abdulrahman_alsudaes',
      fallbackUrl: 'https://qurango.net/radio/tarateel',
      countryAr: 'السعودية',
      countryEn: 'Saudi Arabia',
      category: 'haramain',
      isRealLive: true,
      stationKind: 'live_radio',
    },
    {
      id: 'st_husary',
      nameAr: 'إذاعة الشيخ محمود خليل الحصري — مصر',
      nameEn: 'Mahmoud Khalil Al-Husary Radio — Egypt',
      url: 'https://qurango.net/radio/mahmoud_khalil_alhussary',
      fallbackUrl: 'https://server13.mp3quran.net/husr/001.mp3',
      countryAr: 'مصر',
      countryEn: 'Egypt',
      category: 'egypt',
      isRealLive: true,
      stationKind: 'live_radio',
    },
  ];

  // Dedicated verified working country broadcasts ensuring ALL major Muslim & world countries are covered
  const WORLD_COUNTRY_ISLAMIC_RADIOS = [
    { id: 'wc_sa', nameAr: 'إذاعة الحرمين الشريفين — مكة والمدينة', nameEn: 'Haramain Quran Radio — Saudi Arabia', url: 'https://qurango.net/radio/tarateel', countryAr: 'السعودية', countryEn: 'Saudi Arabia', isRealLive: true, stationKind: 'live_radio' },
    { id: 'wc_eg', nameAr: 'إذاعة القاهرة والأزهر الشريف — مصر', nameEn: 'Cairo & Al-Azhar Quran Radio — Egypt', url: 'https://qurango.net/radio/mahmoud_khalil_alhussary', countryAr: 'مصر', countryEn: 'Egypt', isRealLive: true, stationKind: 'live_radio' },
    { id: 'wc_ae', nameAr: 'إذاعة القرآن الكريم — الإمارات (خليفة الطنيجي)', nameEn: 'UAE Quran Radio — Khalifa Al-Tunaiji', url: 'https://qurango.net/radio/khalifa_altunaiji', countryAr: 'الإمارات', countryEn: 'UAE', isRealLive: true, stationKind: 'live_radio' },
    { id: 'wc_kw', nameAr: 'إذاعة دولة الكويت للقرآن الكريم', nameEn: 'Kuwait Holy Quran Radio', url: 'https://qurango.net/radio/mishary_alafasi', countryAr: 'الكويت', countryEn: 'Kuwait', isRealLive: true, stationKind: 'live_radio' },
    { id: 'wc_qa', nameAr: 'إذاعة قطر للقرآن والسيرة', nameEn: 'Qatar Quran & Seerah Radio', url: 'https://qurango.net/radio/ahmad_alajmy', countryAr: 'قطر', countryEn: 'Qatar', isRealLive: true, stationKind: 'live_radio' },
    { id: 'wc_bh_om', nameAr: 'إذاعة البحرين وعُمان — تلاوات خليجية', nameEn: 'Bahrain & Oman Quran Radio', url: 'https://qurango.net/radio/hazza_albalushi', countryAr: 'البحرين وعُمان', countryEn: 'Bahrain & Oman', isRealLive: true, stationKind: 'live_radio' },
    { id: 'wc_ma', nameAr: 'إذاعة محمد السادس للقرآن (رواية ورش) — المغرب', nameEn: 'Morocco Quran Radio (Warsh)', url: 'https://qurango.net/radio/aloyoon_alkoshi', countryAr: 'المغرب', countryEn: 'Morocco', isRealLive: true, stationKind: 'live_radio' },
    { id: 'wc_dz', nameAr: 'إذاعة القرآن الكريم — الجزائر (القارئ ياسين)', nameEn: 'Algeria Quran Radio — Yassine', url: 'https://qurango.net/radio/alqaria_yassen', countryAr: 'الجزائر', countryEn: 'Algeria', isRealLive: true, stationKind: 'live_radio' },
    { id: 'wc_tn', nameAr: 'إذاعة الزيتونة للقرآن — تونس (رواية قالون)', nameEn: 'Tunisia Zitouna Quran Radio (Qalun)', url: 'https://server11.mp3quran.net/koshi/001.mp3', reciterBaseUrl: 'https://server11.mp3quran.net/koshi/', countryAr: 'تونس', countryEn: 'Tunisia', isRealLive: false, stationKind: 'reciter_radio', surahCount: 114 },
    { id: 'wc_ly_mr', nameAr: 'إذاعة ليبيا وموريتانيا — الدوكالي محمد العالم', nameEn: 'Libya & Mauritania Quran Radio', url: 'https://qurango.net/radio/addokali_mohammad_alalim', countryAr: 'ليبيا وموريتانيا', countryEn: 'Libya & Mauritania', isRealLive: true, stationKind: 'live_radio' },
    { id: 'wc_sd', nameAr: 'إذاعة القرآن الكريم — السودان (الزين محمد أحمد)', nameEn: 'Sudan Quran Radio — Al-Zain', url: 'https://qurango.net/radio/alzain_mohammad_ahmad', countryAr: 'السودان', countryEn: 'Sudan', isRealLive: true, stationKind: 'live_radio' },
    { id: 'wc_ps_jo', nameAr: 'إذاعة المسجد الأقصى والأردن — فلسطين والأردن', nameEn: 'Al-Aqsa & Jordan Quran Radio', url: 'https://qurango.net/radio/tawfeeq_assayegh', countryAr: 'فلسطين والأردن', countryEn: 'Palestine & Jordan', isRealLive: true, stationKind: 'live_radio' },
    { id: 'wc_sy_lb', nameAr: 'إذاعة بلاد الشام للقرآن — سوريا ولبنان', nameEn: 'Syria & Lebanon Quran Radio', url: 'https://qurango.net/radio/albaqarah', countryAr: 'سوريا ولبنان', countryEn: 'Syria & Lebanon', isRealLive: true, stationKind: 'live_radio' },
    { id: 'wc_iq', nameAr: 'إذاعة بغداد والرافدين — مصطفى رعد العزاوي (العراق)', nameEn: 'Iraq Quran & Maqamat Radio — Al-Azzawi', url: 'https://qurango.net/radio/mustafa_raad_alazawy', countryAr: 'العراق', countryEn: 'Iraq', isRealLive: true, stationKind: 'live_radio' },
    { id: 'wc_ye', nameAr: 'إذاعة الإيمان — اليمن (فارس عباد)', nameEn: 'Yemen Quran Radio — Fares Abbad', url: 'https://qurango.net/radio/fares_abbad', countryAr: 'اليمن', countryEn: 'Yemen', isRealLive: true, stationKind: 'live_radio' },
    { id: 'wc_tr', nameAr: 'إذاعة إسطنبول للقرآن الكريم ومعانيه — تركيا', nameEn: 'Istanbul Quran & Turkish Translation Radio — Turkey', url: 'https://qurango.net/radio/translation_quran_turkish', countryAr: 'تركيا', countryEn: 'Turkey', isRealLive: true, stationKind: 'live_radio' },
    { id: 'wc_id_my', nameAr: 'إذاعة جنوب شرق آسيا — إندونيسيا وماليزيا', nameEn: 'Indonesia & Malaysia Quran Stream', url: 'https://qurango.net/radio/sahl_yassin', countryAr: 'إندونيسيا وماليزيا', countryEn: 'Indonesia & Malaysia', isRealLive: true, stationKind: 'live_radio' },
    { id: 'wc_pk_in', nameAr: 'إذاعة شبه القارة الهندية (بالأوردية) — باكستان والهند', nameEn: 'Pakistan & India Urdu Quran Radio', url: 'https://qurango.net/radio/translation_quran_urdu_basit', countryAr: 'باكستان والهند', countryEn: 'Pakistan & India', isRealLive: true, stationKind: 'live_radio' },
    { id: 'wc_af', nameAr: 'إذاعة غرب وشرق أفريقيا — الصومال ونيجيريا (عبدالرشيد صوفي)', nameEn: 'Muslim Africa Quran Radio (Somalia, Nigeria, Senegal)', url: 'https://qurango.net/radio/abdulrasheed_soufi_assosi', countryAr: 'أفريقيا الإسلامية', countryEn: 'Muslim Africa', isRealLive: true, stationKind: 'live_radio' },
    { id: 'wc_west', nameAr: 'الإذاعة الإسلامية العالمية بالإنجليزية — أمريكا وأوروبا', nameEn: 'Global English & European Islamic Radio (USA, UK, EU)', url: 'https://qurango.net/radio/translation_quran_english_basit', countryAr: 'أمريكا وأوروبا', countryEn: 'USA & Europe', isRealLive: true, stationKind: 'live_radio' },
    { id: 'wc_sci_tafsir', nameAr: 'الإذاعة العلمية — المختصر في تفسير القرآن الكريم وتفسير الطبري', nameEn: 'Scientific Radio — Quran Tafsir & Al-Tabari Exegesis', url: 'https://qurango.net/radio/mukhtasartafsir', countryAr: 'الإذاعة العلمية والتفسير', countryEn: 'Scientific & Tafsir Radio', isRealLive: true, stationKind: 'live_radio' },
    { id: 'wc_sci_fiqh', nameAr: 'الإذاعة العلمية — في ظلال السيرة النبوية والعلوم الشرعية', nameEn: 'Scientific Radio — Prophetic Seerah & Islamic Sciences', url: 'https://qurango.net/radio/fi_zilal_alsiyra', countryAr: 'الإذاعة العلمية والتفسير', countryEn: 'Scientific & Tafsir Radio', isRealLive: true, stationKind: 'live_radio' },
  ].map((s) => ({
    ...s,
    fallbackUrl: 'https://qurango.net/radio/tarateel',
    category: s.stationKind === 'reciter_radio' ? 'reciter' : 'live',
  }));

  const COUNTRY_PODCAST_BROADCASTS = [
    {
      id: 'pod_saudi_tadabbur',
      nameAr: 'بودكاست مجالس التدبر القرآني — السعودية',
      nameEn: 'Quranic Tadabbur Podcast — Saudi Arabia',
      url: 'https://everyayah.com/data/Yasser_Ad-Dussary_128kbps/018010.mp3',
      fallbackUrl: 'https://qurango.net/radio/tafseer',
      reciterBaseUrl: 'https://everyayah.com/data/Yasser_Ad-Dussary_128kbps',
      countryAr: 'السعودية',
      countryEn: 'Saudi Arabia',
      category: 'podcast',
      isRealLive: false,
      stationKind: 'podcast_radio',
    },
    {
      id: 'pod_egypt_azhar',
      nameAr: 'بودكاست لطائف التفسير والأزهر — مصر',
      nameEn: 'Al-Azhar Tafsir & Faith Podcast — Egypt',
      url: 'https://everyayah.com/data/Husary_128kbps/002255.mp3',
      fallbackUrl: 'https://qurango.net/radio/mahmoud_khalil_alhussary',
      reciterBaseUrl: 'https://everyayah.com/data/Husary_128kbps',
      countryAr: 'مصر',
      countryEn: 'Egypt',
      category: 'podcast',
      isRealLive: false,
      stationKind: 'podcast_radio',
    },
    {
      id: 'pod_gulf_khawatir',
      nameAr: 'بودكاست خواطر إيمانية وسيرة نبوية — الكويت',
      nameEn: 'Imani Reflections & Seerah Podcast — Kuwait',
      url: 'https://everyayah.com/data/Alafasy_128kbps/036001.mp3',
      fallbackUrl: 'https://qurango.net/radio/mishary_alafasi',
      reciterBaseUrl: 'https://everyayah.com/data/Alafasy_128kbps',
      countryAr: 'الكويت',
      countryEn: 'Kuwait',
      category: 'podcast',
      isRealLive: false,
      stationKind: 'podcast_radio',
    },
    {
      id: 'pod_maghreb_warsh',
      nameAr: 'بودكاست القراءات المغاربية والتزكية — المغرب',
      nameEn: 'Maghrebi Qiraat & Tazkiyah Podcast — Morocco',
      url: 'https://everyayah.com/data/warsh/warsh_ibrahim_aldosary_128kbps/001001.mp3',
      fallbackUrl: 'https://qurango.net/radio/aloyoon_alkoshi',
      reciterBaseUrl: 'https://everyayah.com/data/warsh/warsh_ibrahim_aldosary_128kbps',
      countryAr: 'المغرب',
      countryEn: 'Morocco',
      category: 'podcast',
      isRealLive: false,
      stationKind: 'podcast_radio',
    },
    {
      id: 'pod_levant_sham',
      nameAr: 'بودكاست مجالس القدس والشام في تزكية النفس',
      nameEn: 'Palestine & Levant Spiritual Reflections Podcast',
      url: 'https://everyayah.com/data/Minshawy_Murattal_128kbps/055001.mp3',
      fallbackUrl: 'https://qurango.net/radio/tarateel',
      reciterBaseUrl: 'https://everyayah.com/data/Minshawy_Murattal_128kbps',
      countryAr: 'فلسطين والأردن',
      countryEn: 'Palestine & Jordan',
      category: 'podcast',
      isRealLive: false,
      stationKind: 'podcast_radio',
    },
    {
      id: 'pod_scientific_fiqh',
      nameAr: 'البودكاست العلمي — قواعد التفسير والتجويد وعلوم القرآن',
      nameEn: 'Scientific Podcast — Rules of Tafsir, Tajweed & Quran Sciences',
      url: 'https://qurango.net/radio/tafseer',
      fallbackUrl: 'https://qurango.net/radio/tarateel',
      countryAr: 'الإذاعة العلمية والتفسير',
      countryEn: 'Scientific & Tafsir Radio',
      category: 'podcast',
      isRealLive: true,
      stationKind: 'podcast_radio',
    },
    {
      id: 'pod_global_seerah',
      nameAr: 'بودكاست السيرة النبوية والرقائق — إذاعات عالمية',
      nameEn: 'Global Seerah & Heart Softeners Podcast',
      url: 'https://everyayah.com/data/MaherAlMuaiqly128kbps/094001.mp3',
      fallbackUrl: 'https://qurango.net/radio/tarateel',
      reciterBaseUrl: 'https://everyayah.com/data/MaherAlMuaiqly128kbps',
      countryAr: 'إذاعات عالمية',
      countryEn: 'Global Radio',
      category: 'podcast',
      isRealLive: false,
      stationKind: 'podcast_radio',
    },
  ];

  const EXTRA_EVERYAYAH_RECITER_STATIONS = [
    { id: 'rec_afasy', nameAr: 'بث المصحف الكامل — مشاري راشد العفاسي', nameEn: 'Full Quran Stream — Mishary Alafasy', countryAr: 'الكويت', countryEn: 'Kuwait', server: 'https://server8.mp3quran.net/afs/' },
    { id: 'rec_dosari', nameAr: 'بث المصحف الكامل — ياسر الدوسري', nameEn: 'Full Quran Stream — Yasser Al-Dosari', countryAr: 'السعودية', countryEn: 'Saudi Arabia', server: 'https://server11.mp3quran.net/yasser/' },
    { id: 'rec_qatami', nameAr: 'بث المصحف الكامل — ناصر القطامي', nameEn: 'Full Quran Stream — Nasser Al-Qatami', countryAr: 'السعودية', countryEn: 'Saudi Arabia', server: 'https://server6.mp3quran.net/qtm/' },
    { id: 'rec_minshawi', nameAr: 'بث المصحف الكامل — محمد صديق المنشاوي', nameEn: 'Full Quran Stream — Al-Minshawi', countryAr: 'مصر', countryEn: 'Egypt', server: 'https://server10.mp3quran.net/minsh/' },
    { id: 'rec_maher', nameAr: 'بث المصحف الكامل — ماهر المعيقلي', nameEn: 'Full Quran Stream — Maher Al-Muaiqly', countryAr: 'السعودية', countryEn: 'Saudi Arabia', server: 'https://server12.mp3quran.net/maher/' },
    { id: 'rec_ghamdi', nameAr: 'بث المصحف الكامل — سعد الغامدي', nameEn: 'Full Quran Stream — Saad Al-Ghamdi', countryAr: 'السعودية', countryEn: 'Saudi Arabia', server: 'https://server7.mp3quran.net/s_gmd/' },
    { id: 'rec_shatri', nameAr: 'بث المصحف الكامل — أبو بكر الشاطري', nameEn: 'Full Quran Stream — Abu Bakr Al-Shatri', countryAr: 'السعودية', countryEn: 'Saudi Arabia', server: 'https://server11.mp3quran.net/shatri/' },
    { id: 'rec_ajmi', nameAr: 'بث المصحف الكامل — أحمد بن علي العجمي', nameEn: 'Full Quran Stream — Ahmed Al-Ajmi', countryAr: 'قطر', countryEn: 'Qatar', server: 'https://server10.mp3quran.net/ajm/' },
    { id: 'rec_banna', nameAr: 'بث المصحف الكامل — محمود علي البنا', nameEn: 'Full Quran Stream — Mahmoud Ali Al-Banna', countryAr: 'مصر', countryEn: 'Egypt', server: 'https://server8.mp3quran.net/bna/' },
    { id: 'rec_kouchi', nameAr: 'بث المصحف الكامل — العيون الكوشي', nameEn: 'Full Quran Stream — Laayoun El Kouchi', countryAr: 'المغرب', countryEn: 'Morocco', server: 'https://server11.mp3quran.net/koshi/' },
  ].map((r) => ({
    id: r.id,
    nameAr: r.nameAr,
    nameEn: r.nameEn,
    url: `${r.server}001.mp3`,
    fallbackUrl: 'https://qurango.net/radio/tarateel',
    reciterBaseUrl: r.server,
    countryAr: r.countryAr,
    countryEn: r.countryEn,
    category: 'reciter',
    isRealLive: false,
    stationKind: 'reciter_radio',
    surahCount: 114,
  }));

  const KNOWN_STREAM_REPAIRS: Record<string, string> = {
    'https://qurango.net/radio/saad_alghamdi': 'https://server7.mp3quran.net/s_gmd/001.mp3',
    'https://qurango.net/radio/mohammed_ayyub': 'https://server8.mp3quran.net/ayyub/001.mp3',
    'https://qurango.net/radio/mahmoud_khalil_alhussary_warsh': 'https://qurango.net/radio/mahmoud_khalil_alhussary',
    'https://qurango.net/radio/muftah_alsaltany': 'https://qurango.net/radio/tarateel',
    'https://qurango.net/radio/eid': 'https://qurango.net/radio/tarateel',
    'https://qurango.net/radio/nourin_siddig': 'https://qurango.net/radio/alzain_mohammad_ahmad',
  };

  const normalizeLiveRadioUrl = (rawUrl: string): string => {
    const clean = rawUrl.trim().replace('https://backup.qurango.net/', 'https://qurango.net/');
    return KNOWN_STREAM_REPAIRS[clean] || clean;
  };

  const inferStationCountry = (name: string): { countryAr: string; countryEn: string } => {
    if (/(تفسير|أذكار|فتاوى|سيرة|آيات السكينة|الرقية|صحيح البخاري|مختصر|علمي|معاني|ترجمة|tafsir|fatwa|azkar|seerah|sahih|scientific)/i.test(name)) {
      return { countryAr: 'الإذاعة العلمية والتفسير', countryEn: 'Scientific & Tafsir Radio' };
    }
    if (/(السديس|الشريم|الدوسري|المعيقلي|الحرم|مكة|المدينة|السعودية|الغامدي|القطامي|الحذيفي|الجهني|بندر بليلة|الشاطري|الحواشي|علي جابر|الأخضر|البدير|القحطاني|sudais|shuraim|makkah|madinah|dosari|muaiqly|saudi|ghamdi|qatami|shatri|baleela|jaber|budair|hudhaify)/i.test(name)) {
      return { countryAr: 'السعودية', countryEn: 'Saudi Arabia' };
    }
    if (/(الحصري|المنشاوي|عبد الباسط|عبدالباسط|مصطفى إسماعيل|البنا|الطبلاوي|رفعت|شعشاعي|مصر|أحمد نعينع|عبدالله كامل|محمد جبريل|البراوي|husary|minshawi|basit|egypt|tablawi|banna|rifat|jibril|kamel|naena)/i.test(name)) {
      return { countryAr: 'مصر', countryEn: 'Egypt' };
    }
    if (/(العفاسي|الكويت|سعدون|الهاشم|مشاري|خالد المهنا|kuwait|alafasy|hashim)/i.test(name)) {
      return { countryAr: 'الكويت', countryEn: 'Kuwait' };
    }
    if (/(الإمارات|خليفة الطنيجي|إدريس أبكر|أبوظبي|دبي|الشارقة|uae|tunaiji|idrees|abkar)/i.test(name)) {
      return { countryAr: 'الإمارات', countryEn: 'UAE' };
    }
    if (/(قطر|أحمد العجمي|يوسف كالو|qatar|ajmi)/i.test(name)) {
      return { countryAr: 'قطر', countryEn: 'Qatar' };
    }
    if (/(البحرين|عمان|عُمان|هزاع البلوشي|العرفج|bahrain|oman|balushi)/i.test(name)) {
      return { countryAr: 'البحرين وعُمان', countryEn: 'Bahrain & Oman' };
    }
    if (/(العيون الكوشي|عمر القزابري|المغرب|توفيق النوري|morocco|kouchi|qazabri)/i.test(name)) {
      return { countryAr: 'المغرب', countryEn: 'Morocco' };
    }
    if (/(الجزائر|ياسين الجزائري|أكرم العلاقمي|algeria|yassin|jazairi)/i.test(name)) {
      return { countryAr: 'الجزائر', countryEn: 'Algeria' };
    }
    if (/(تونس|الزيتونة|قالون|tunisia|qalun|zitouna)/i.test(name)) {
      return { countryAr: 'تونس', countryEn: 'Tunisia' };
    }
    if (/(ليبيا|الدوكالي|موريتانيا|شنقيط|libya|mauritania|dokali)/i.test(name)) {
      return { countryAr: 'ليبيا وموريتانيا', countryEn: 'Libya & Mauritania' };
    }
    if (/(السودان|الزين|نورين|الفاتح الزبير|sudan|alzain|noreen|zubeir)/i.test(name)) {
      return { countryAr: 'السودان', countryEn: 'Sudan' };
    }
    if (/(فلسطين|الأردن|القدس|الأقصى|palestine|jordan|aqsa)/i.test(name)) {
      return { countryAr: 'فلسطين والأردن', countryEn: 'Palestine & Jordan' };
    }
    if (/(سوريا|لبنان|الشام|دمشق|الحموي|syria|lebanon|sham)/i.test(name)) {
      return { countryAr: 'سوريا ولبنان', countryEn: 'Syria & Lebanon' };
    }
    if (/(العراق|بغداد|العزاوي|اللاهو|ميثم التمار|iraq|baghdad|azzawi)/i.test(name)) {
      return { countryAr: 'العراق', countryEn: 'Iraq' };
    }
    if (/(اليمن|فارس عباد|وديع اليمني|يحيى حوى|yemen|fares|abbad|wadi)/i.test(name)) {
      return { countryAr: 'اليمن', countryEn: 'Yemen' };
    }
    if (/(تركيا|إسطنبول|turkey|istanbul)/i.test(name)) {
      return { countryAr: 'تركيا', countryEn: 'Turkey' };
    }
    if (/(إندونيسيا|ماليزيا|indonesia|malaysia)/i.test(name)) {
      return { countryAr: 'إندونيسيا وماليزيا', countryEn: 'Indonesia & Malaysia' };
    }
    if (/(باكستان|الهند|بنغلاديش|أردو|pakistan|india|bangladesh|urdu)/i.test(name)) {
      return { countryAr: 'باكستان والهند', countryEn: 'Pakistan & India' };
    }
    if (/(نيجيريا|الصومال|أفريقيا|السوسي|صوفي|nigeria|somalia|africa|soufi|susi)/i.test(name)) {
      return { countryAr: 'أفريقيا الإسلامية', countryEn: 'Muslim Africa' };
    }
    if (/(english|french|german|spanish|russian|أمريكا|أوروبا|فرنسية|إنجليزية|ألمانية|إسبانية)/i.test(name)) {
      return { countryAr: 'أمريكا وأوروبا', countryEn: 'USA & Europe' };
    }
    return { countryAr: 'إذاعات عالمية', countryEn: 'Global Radio' };
  };

  app.get('/api/radio/stations', async (req, res) => {
    try {
      const lang = req.query.lang === 'en' ? 'en' : 'ar';
      const cacheKey = `radio_stations_v3:${lang}`;
      const cached = getCached<any[]>(cacheKey);
      if (cached && cached.length > 0) {
        res.json({ stations: cached, source: 'mp3quran_cached' });
        return;
      }

      const [arResp, enResp, recArResp, recEnResp] = await Promise.all([
        fetch('https://www.mp3quran.net/api/v3/radios?language=ar', {
          signal: AbortSignal.timeout(9000),
        }).catch(() => null),
        fetch('https://www.mp3quran.net/api/v3/radios?language=eng', {
          signal: AbortSignal.timeout(9000),
        }).catch(() => null),
        fetch('https://www.mp3quran.net/api/v3/reciters?language=ar', {
          signal: AbortSignal.timeout(9000),
        }).catch(() => null),
        fetch('https://www.mp3quran.net/api/v3/reciters?language=eng', {
          signal: AbortSignal.timeout(9000),
        }).catch(() => null),
      ]);

      const arJson: any = arResp && arResp.ok ? await arResp.json().catch(() => null) : null;
      const enJson: any = enResp && enResp.ok ? await enResp.json().catch(() => null) : null;
      const arList: any[] = Array.isArray(arJson?.radios) ? arJson.radios : [];
      const enList: any[] = Array.isArray(enJson?.radios) ? enJson.radios : [];
      const enMap = new Map<number, string>();
      for (const item of enList) {
        if (item?.id && item?.name) enMap.set(Number(item.id), String(item.name).trim());
      }

      const parsedLive = arList
        .map((r: any) => {
          const idNum = Number(r?.id);
          const rawUrl = String(r?.url || '').trim();
          const nameAr = String(r?.name || '').trim();
          if (!rawUrl.startsWith('https://') || !nameAr) return null;
          const url = normalizeLiveRadioUrl(rawUrl);
          const nameEn = enMap.get(idNum) || nameAr;
          const region = inferStationCountry(`${nameAr} ${nameEn}`);
          return {
            id: `mp3q_${idNum || crypto.randomBytes(4).toString('hex')}`,
            nameAr,
            nameEn,
            url,
            fallbackUrl: 'https://qurango.net/radio/tarateel',
            countryAr: region.countryAr,
            countryEn: region.countryEn,
            category: 'live',
            isRealLive: true,
            stationKind: 'live_radio',
          };
        })
        .filter(Boolean);

      // Parse ALL global MP3Quran Reciters into continuous Surah radio broadcasts
      const recArJson: any = recArResp && recArResp.ok ? await recArResp.json().catch(() => null) : null;
      const recEnJson: any = recEnResp && recEnResp.ok ? await recEnResp.json().catch(() => null) : null;
      const recArList: any[] = Array.isArray(recArJson?.reciters) ? recArJson.reciters : [];
      const recEnList: any[] = Array.isArray(recEnJson?.reciters) ? recEnJson.reciters : [];
      const recEnMap = new Map<number, string>();
      for (const rec of recEnList) {
        if (rec?.id && rec?.name) recEnMap.set(Number(rec.id), String(rec.name).trim());
      }

      const parsedReciters = recArList
        .map((rec: any) => {
          const recId = Number(rec?.id);
          const nameAr = String(rec?.name || '').trim();
          const moshaf = Array.isArray(rec?.moshaf) ? rec.moshaf[0] : null;
          const serverRaw = String(moshaf?.server || '').trim();
          if (!nameAr || !serverRaw.startsWith('https://')) return null;
          const server = serverRaw.endsWith('/') ? serverRaw : `${serverRaw}/`;
          const nameEn = recEnMap.get(recId) || nameAr;
          const region = inferStationCountry(`${nameAr} ${nameEn}`);
          const surahTotal = Number(moshaf?.surah_total || 114);
          return {
            id: `rec_${recId}`,
            nameAr: `تلاوة متواصلة — ${nameAr}`,
            nameEn: `Quran Reciter Stream — ${nameEn}`,
            url: `${server}001.mp3`,
            fallbackUrl: 'https://qurango.net/radio/tarateel',
            reciterBaseUrl: server,
            surahCount: surahTotal,
            countryAr: region.countryAr,
            countryEn: region.countryEn,
            category: 'reciter',
            isRealLive: false,
            stationKind: 'reciter_radio',
          };
        })
        .filter(Boolean);

      const livePart = parsedLive.length > 0 ? parsedLive : FALLBACK_RADIO_STATIONS;
      const reciterPart = parsedReciters.length > 0 ? parsedReciters : EXTRA_EVERYAYAH_RECITER_STATIONS;
      const finalStations = [
        ...WORLD_COUNTRY_ISLAMIC_RADIOS,
        ...COUNTRY_PODCAST_BROADCASTS,
        ...livePart,
        ...reciterPart,
      ];

      setCached(cacheKey, finalStations, 15 * 60 * 1000);
      res.json({ stations: finalStations, source: parsedLive.length > 0 ? 'mp3quran_live' : 'fallback' });
    } catch {
      res.json({
        stations: [
          ...WORLD_COUNTRY_ISLAMIC_RADIOS,
          ...COUNTRY_PODCAST_BROADCASTS,
          ...FALLBACK_RADIO_STATIONS,
          ...EXTRA_EVERYAYAH_RECITER_STATIONS,
        ],
        source: 'fallback',
      });
    }
  });

  const SIMULATED_RADIO_SEGMENTS = [
    {
      channel: 'khatma',
      surahNumber: 1,
      surahNameAr: 'سورة الفاتحة',
      surahNameEn: 'Al-Fatiha',
      ayahNumber: 1,
      globalAyah: 1,
      durationSec: 45,
      reciterBase: 'https://everyayah.com/data/Alafasy_128kbps',
      reciterNameAr: 'مشاري راشد العفاسي',
      reciterNameEn: 'Mishary Alafasy',
      ayahTextAr: 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ ۝ الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ',
      announcerScriptAr: 'أهلاً بكم في إذاعة الختمة المتواصلة على رتِّل، نبدأ الآن بتلاوة عطرة بصوت الشيخ مشاري راشد العفاسي من سورة الفاتحة.',
      announcerScriptEn: 'Welcome to Rattil Continuous Khatma Radio. Up next, Surah Al-Fatiha recited by Sheikh Mishary Alafasy.',
      zikrTextAr: 'اللهم اجعل القرآن العظيم ربيع قلوبنا ونور صدورنا وجلاء أحزاننا.',
      zikrTextEn: 'O Allah, make the Great Quran the spring of our hearts and light of our chests.',
    },
    {
      channel: 'khatma',
      surahNumber: 18,
      surahNameAr: 'سورة الكهف',
      surahNameEn: 'Al-Kahf',
      ayahNumber: 10,
      globalAyah: 2150,
      durationSec: 50,
      reciterBase: 'https://everyayah.com/data/Yasser_Ad-Dussary_128kbps',
      reciterNameAr: 'ياسر الدوسري',
      reciterNameEn: 'Yasser Al-Dosari',
      ayahTextAr: 'رَبَّنَا آتِنَا مِن لَّدُنكَ رَحْمَةً وَهَيِّئْ لَنَا مِنْ أَمْرِنَا رَشَدًا',
      announcerScriptAr: 'نتابع رحلتنا في إذاعة الختمة المباركة مع آيات من سورة الكهف بصوت الشيخ ياسر الدوسري.',
      announcerScriptEn: 'Continuing our blessed Khatma broadcast with verses from Surah Al-Kahf by Sheikh Yasser Al-Dosari.',
      zikrTextAr: 'رَبَّنَا آتِنَا فِي الدُّنْيَا حَسَنَةً وَفِي الْآخِرَةِ حَسَنَةً وَقِنَا عَذَابَ النَّارِ.',
      zikrTextEn: 'Our Lord, grant us good in this world and good in the Hereafter, and protect us from the Fire.',
    },
    {
      channel: 'morning',
      surahNumber: 112,
      surahNameAr: 'سورة الإخلاص',
      surahNameEn: 'Al-Ikhlas',
      ayahNumber: 1,
      globalAyah: 6222,
      durationSec: 35,
      reciterBase: 'https://everyayah.com/data/Husary_128kbps',
      reciterNameAr: 'محمود خليل الحصري',
      reciterNameEn: 'Mahmoud Khalil Al-Husary',
      ayahTextAr: 'قُلْ هُوَ ٱللَّهُ أَحَدٌ ۝ ٱللَّهُ ٱلصَّمَدُ',
      announcerScriptAr: 'مرحباً بكم في إذاعة الأذكار والتلاوة الصباحية، نستمع الآن لسورة الإخلاص بصوت الشيخ محمود خليل الحصري مع ترديد المعوذات.',
      announcerScriptEn: 'Welcome to Morning Azkar & Tilawah Radio. Listening now to Surah Al-Ikhlas recited by Sheikh Al-Husary.',
      zikrTextAr: 'أصبحنا وأصبح الملك لله، والحمد لله، لا إله إلا الله وحده لا شريك له.',
      zikrTextEn: 'We have entered a new morning and with it all dominion belongs to Allah.',
    },
    {
      channel: 'morning',
      surahNumber: 2,
      surahNameAr: 'آية الكرسي (البقرة ٢٥٥)',
      surahNameEn: 'Ayat Al-Kursi',
      ayahNumber: 255,
      globalAyah: 262,
      durationSec: 65,
      reciterBase: 'https://everyayah.com/data/Abdurrahmaan_As-Sudais_192kbps',
      reciterNameAr: 'عبد الرحمن السديس',
      reciterNameEn: 'Abdul Rahman Al-Sudais',
      ayahTextAr: 'ٱللَّهُ لَآ إِلَٰهَ إِلَّا هُوَ ٱلْحَىُّ ٱلْقَيُّومُ ۚ لَا تَأْخُذُهُۥ سِنَةٌ وَلَا نَوْمٌ',
      announcerScriptAr: 'أعظم آية في كتاب الله، آية الكرسي حفظاً وحصناً للمسلم بصوت إمام الحرم المكي الشيخ عبد الرحمن السديس.',
      announcerScriptEn: 'The greatest verse in the Quran, Ayat Al-Kursi, recited by Imam Abdul Rahman Al-Sudais.',
      zikrTextAr: 'حسبي الله لا إله إلا هو عليه توكلت وهو رب العرش العظيم.',
      zikrTextEn: 'Sufficient for me is Allah; there is no deity except Him. Upon Him I have relied.',
    },
    {
      channel: 'tadabbur',
      surahNumber: 94,
      surahNameAr: 'سورة الشرح',
      surahNameEn: 'Ash-Sharh',
      ayahNumber: 5,
      globalAyah: 6095,
      durationSec: 40,
      reciterBase: 'https://everyayah.com/data/Minshawy_Murattal_128kbps',
      reciterNameAr: 'محمد صديق المنشاوي',
      reciterNameEn: 'Mohamed Siddiq Al-Minshawi',
      ayahTextAr: 'فَإِنَّ مَعَ ٱلْعُسْرِ يُسْرًا ۝ إِنَّ مَعَ ٱلْعُسْرِ يُسْرًا',
      announcerScriptAr: 'أهلاً بكم في إذاعة قصار السور والتدبر: وقفة طمأنينة مع سورة الشرح بصوت الشيخ محمد صديق المنشاوي.',
      announcerScriptEn: 'Welcome to Short Surahs & Reflection Radio: a moment of serenity with Surah Ash-Sharh by Sheikh Al-Minshawi.',
      zikrTextAr: 'سبحان الله وبحمده، سبحان الله العظيم.',
      zikrTextEn: 'Glory be to Allah and praise Him; Glory be to Allah, the Supreme.',
    },
    {
      channel: 'tadabbur',
      surahNumber: 103,
      surahNameAr: 'سورة العصر',
      surahNameEn: 'Al-Asr',
      ayahNumber: 1,
      globalAyah: 6177,
      durationSec: 35,
      reciterBase: 'https://everyayah.com/data/MaherAlMuaiqly128kbps',
      reciterNameAr: 'ماهر المعيقلي',
      reciterNameEn: 'Maher Al-Muaiqly',
      ayahTextAr: 'وَٱلْعَصْرِ ۝ إِنَّ ٱلْإِنسَٰنَ لَفِى خُسْرٍ',
      announcerScriptAr: 'نستمع بتدبر إلى سورة العصر بصوت الشيخ ماهر المعيقلي — تذكرة بقيمة الوقت والعمل الصالح والتواصي بالحق.',
      announcerScriptEn: 'Reflective recitation of Surah Al-Asr by Sheikh Maher Al-Muaiqly.',
      zikrTextAr: 'رب اغفر لي وتب علي إنك أنت التواب الرحيم.',
      zikrTextEn: 'My Lord, forgive me and accept my repentance, for You are the Ever-Accepting of Repentance.',
      segmentKind: 'azkar' as const,
      countryLabelAr: 'السعودية · مكة المكرمة',
      countryLabelEn: 'Saudi Arabia · Makkah',
    },
    {
      channel: 'unified',
      surahNumber: 55,
      surahNameAr: 'سورة الرحمن · فقرة البودكاست والتدبر',
      surahNameEn: 'Surah Ar-Rahman · Tadabbur Podcast',
      ayahNumber: 1,
      globalAyah: 4902,
      durationSec: 45,
      reciterBase: 'https://everyayah.com/data/Alafasy_128kbps',
      reciterNameAr: 'بودكاست رتِّل الإيماني (مشاري العفاسي)',
      reciterNameEn: 'Rattil Faith Podcast (Mishary Alafasy)',
      ayahTextAr: 'ٱلرَّحْمَٰنُ ۝ عَلَّمَ ٱلْقُرْءَانَ ۝ خَلَقَ ٱلْإِنسَٰنَ ۝ عَلَّمَهُ ٱلْبَيَانَ',
      announcerScriptAr: 'أهلاً بكم في البث المدموج الشامل على رتِّل: فقرة البودكاست الإيماني وتدبر نعم الله في سورة الرحمن — تذكر أن تجعل لقرآنك حصة ثابتة اليوم.',
      announcerScriptEn: 'Welcome to Rattil Unified Live Broadcast: Faith Podcast & Reflection segment with Surah Ar-Rahman.',
      zikrTextAr: 'اللهم أعنا على ذكرك وشكرك وحسن عبادتك.',
      zikrTextEn: 'O Allah, help us to remember You, thank You, and worship You well.',
      segmentKind: 'podcast' as const,
      countryLabelAr: 'الكويت والخليج',
      countryLabelEn: 'Kuwait & Gulf',
    },
    {
      channel: 'unified',
      surahNumber: 24,
      surahNameAr: 'سورة النور · تنبيه أذان وذكر',
      surahNameEn: 'Surah An-Nur · Prayer Reminder & Adhan Cue',
      ayahNumber: 35,
      globalAyah: 2826,
      durationSec: 50,
      reciterBase: 'https://everyayah.com/data/Abdurrahmaan_As-Sudais_192kbps',
      reciterNameAr: 'البث الموحّد · الشيخ عبد الرحمن السديس',
      reciterNameEn: 'Unified Broadcast · Sheikh Al-Sudais',
      ayahTextAr: '۞ ٱللَّهُ نُورُ ٱلسَّمَٰوَٰتِ وَٱلْأَرْضِ ۚ مَثَلُ نُورِهِۦ كَمِشْكَوٰةٍ فِيهَا مِصْبَاحٌ',
      announcerScriptAr: 'مستمعينا في البث المدموج الشامل: نستمع الآن لآية النور مع التذكير بمواقيت الصلاة وإمكانية تفعيل الأذان التلقائي في التطبيق.',
      announcerScriptEn: 'Unified Live Listeners: enjoy Ayat An-Nur with a gentle reminder to keep up with prayer timings.',
      zikrTextAr: 'حيّ على الصلاة، حيّ على الفلاح، لا حول ولا قوة إلا بالله.',
      zikrTextEn: 'Come to prayer, come to success; there is no power except with Allah.',
      segmentKind: 'adhan_alert' as const,
      countryLabelAr: 'الحرم المكي · عالمي',
      countryLabelEn: 'Makkah Haram · Global',
    },
  ];

  const formatEveryAyahFile = (surahNum: number, ayahNum: number): string =>
    `${String(surahNum).padStart(3, '0')}${String(ayahNum).padStart(3, '0')}.mp3`;

  app.get('/api/radio/simulated-now', (req, res) => {
    const channel = String(req.query.channel || 'unified').trim();
    const list =
      channel === 'unified'
        ? SIMULATED_RADIO_SEGMENTS
        : SIMULATED_RADIO_SEGMENTS.filter((s) =>
            channel === 'morning' || channel === 'tadabbur' ? s.channel === channel : s.channel === 'khatma' || s.channel === 'morning'
          );
    const activePool = list.length > 0 ? list : SIMULATED_RADIO_SEGMENTS;
    const totalCycleSec = activePool.reduce((sum, s) => sum + s.durationSec, 0);
    const nowSec = Math.floor(Date.now() / 1000);
    let posInCycle = nowSec % totalCycleSec;
    let segIdx = 0;
    while (segIdx < activePool.length - 1 && posInCycle >= activePool[segIdx].durationSec) {
      posInCycle -= activePool[segIdx].durationSec;
      segIdx += 1;
    }
    const cur: any = activePool[segIdx];
    const next: any = activePool[(segIdx + 1) % activePool.length];
    const audioUrl = `${cur.reciterBase}/${formatEveryAyahFile(cur.surahNumber, cur.ayahNumber)}`;
    const nextAudioUrl = `${next.reciterBase}/${formatEveryAyahFile(next.surahNumber, next.ayahNumber)}`;

    res.json({
      channel: channel === 'unified' ? 'unified' : cur.channel,
      channelTitleAr:
        channel === 'unified'
          ? 'البث المدموج الشامل (قرآن + بودكاست + أذكار + أذان)'
          : channel === 'morning'
          ? 'إذاعة الأذكار والتلاوة الصباحية'
          : channel === 'tadabbur'
          ? 'إذاعة قصار السور والتدبر'
          : 'إذاعة الختمة القرآنية المتواصلة',
      channelTitleEn:
        channel === 'unified'
          ? 'Unified Live Broadcast (Quran + Podcast + Azkar + Adhan)'
          : channel === 'morning'
          ? 'Morning Azkar & Tilawah Radio'
          : channel === 'tadabbur'
          ? 'Short Surahs & Reflection Radio'
          : 'Continuous Quran Khatma Radio',
      reciterNameAr: cur.reciterNameAr,
      reciterNameEn: cur.reciterNameEn,
      surahNumber: cur.surahNumber,
      surahNameAr: cur.surahNameAr,
      ayahNumber: cur.ayahNumber,
      ayahTextAr: cur.ayahTextAr,
      audioUrl,
      nextAudioUrl,
      announcerScriptAr: cur.announcerScriptAr,
      announcerScriptEn: cur.announcerScriptEn,
      zikrTextAr: cur.zikrTextAr,
      zikrTextEn: cur.zikrTextEn,
      segmentKind: cur.segmentKind || 'quran',
      countryLabelAr: cur.countryLabelAr || 'البث العام',
      countryLabelEn: cur.countryLabelEn || 'Global Broadcast',
      offsetSeconds: posInCycle,
      remainingSeconds: Math.max(5, cur.durationSec - posInCycle),
      serverTimeMs: Date.now(),
    });
  });

  const ADMISSION_PROMPTS = [
    {
      id: 'adm_fatiha_1',
      surahNameAr: 'سورة الفاتحة',
      ayahNum: 2,
      text: 'الحمد لله رب العالمين الرحمن الرحيم مالك يوم الدين',
    },
    {
      id: 'adm_ikhlas',
      surahNameAr: 'سورة الإخلاص',
      ayahNum: 1,
      text: 'قل هو الله أحد الله الصمد لم يلد ولم يولد',
    },
    {
      id: 'adm_asr',
      surahNameAr: 'سورة العصر',
      ayahNum: 1,
      text: 'والعصر إن الإنسان لفي خسر إلا الذين آمنوا وعملوا الصالحات',
    },
    {
      id: 'adm_kawthar',
      surahNameAr: 'سورة الكوثر',
      ayahNum: 1,
      text: 'إنا أعطيناك الكوثر فصل لربك وانحر إن شانئك هو الأبتر',
    },
  ];

  const normalizeArabicForServerVerify = (txt: string): string =>
    String(txt || '')
      .replace(/[\uFEFF\u200B-\u200F\u0640]/g, '')
      .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
      .replace(/[ٱأإآ]/g, 'ا')
      .replace(/[ىئ]/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/[^\u0600-\u06FF\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  app.get('/api/radio/admission-test', (_req, res) => {
    const prompt = ADMISSION_PROMPTS[Math.floor(Math.random() * ADMISSION_PROMPTS.length)];
    res.json({
      prompt,
      minAccuracy: 0.65,
    });
  });

  app.post('/api/radio/verify-recitation', (req, res) => {
    const expectedRaw = String(req.body?.expectedText || '');
    const spokenRaw = String(req.body?.spokenText || '');
    const expWords = normalizeArabicForServerVerify(expectedRaw).split(/\s+/).filter(Boolean);
    const spkWords = normalizeArabicForServerVerify(spokenRaw).split(/\s+/).filter(Boolean);
    if (expWords.length === 0 || spkWords.length === 0) {
      res.json({ passed: false, score: 0, matchedCount: 0, totalCount: expWords.length });
      return;
    }

    let matched = 0;
    const spkPool = [...spkWords];
    for (const ew of expWords) {
      const idx = spkPool.findIndex((sw) => sw === ew || sw.includes(ew) || ew.includes(sw));
      if (idx >= 0) {
        matched += 1;
        spkPool.splice(idx, 1);
      }
    }
    const score = Number((matched / expWords.length).toFixed(2));
    res.json({
      passed: score >= 0.65,
      score,
      matchedCount: matched,
      totalCount: expWords.length,
    });
  });

  const CURATED_DUET_PODCAST_SCRIPTS = [
    {
      topicAr: 'فضل المداومة على الورد اليومي من القرآن الكريم',
      topicEn: 'The Virtue of a Consistent Daily Quran Wird',
      lines: [
        {
          role: 'host',
          ar: 'السلام عليكم ورحمة الله وبركاته، أهلاً بك أخي الحبيب في هذا اللقاء المباشر على رتِّل، كيف نبدأ بتثبيت ورد قرآني يومي لا ينقطع؟',
          en: 'Assalamu Alaikum! Welcome to this live Rattil dialogue. How do we build a consistent daily Quran Wird?',
        },
        {
          role: 'guest',
          ar: 'وعليكم السلام ورحمة الله، أفضل بداية هي القليل الدائم ولو صفحة واحدة بعد صلاة الفجر مع تخصيص وقت ثابت كل يوم.',
          en: 'Wa Alaikum Assalam! Starting with a steady small portion—even one page after Fajr at a fixed hour—is best.',
        },
        {
          role: 'host',
          ar: 'جميل جداً، وما نصيحتك لمن ينسى الآيات المتشابهة أثناء المراجعة؟',
          en: 'Wonderful advice! And what helps most when confusing similar-sounding verses during review?',
        },
        {
          role: 'guest',
          ar: 'التكرار بالاستماع للقارئ المتقن مع التسميع في وضع التحفيظ ومقارنة الأخطاء في السجل يثبت الحفظ بإذن الله.',
          en: 'Repeating with a master reciter, testing in Memorize mode, and reviewing recorded mistakes anchors memorization.',
        },
      ],
    },
    {
      topicAr: 'أثر أذكار الصباح والمساء وتدبر قصار السور',
      topicEn: 'The Serenity of Daily Azkar & Reflecting on Short Surahs',
      lines: [
        {
          role: 'host',
          ar: 'حياكم الله في حلقة التدبر اليوم: لماذا يُوصى دائماً بتدبر المعاني إلى جانب جودة التلاوة؟',
          en: 'Welcome to today’s Tadabbur session! Why is reflecting on meanings essential alongside smooth recitation?',
        },
        {
          role: 'guest',
          ar: 'لأن القرآن نزل ليتدبر الناس آياته ويعملوا بها، فآية واحدة بتدبر وخشوع قد تحيي القلب وتُذهب الهم.',
          en: 'Because the Quran was revealed for reflection and action—one verse pondered deeply brings tranquility to the heart.',
        },
        {
          role: 'host',
          ar: 'وما أثر سورة العصر والإخلاص والمعوذات في يوم المسلم؟',
          en: 'And how do Surahs Al-Asr, Al-Ikhlas, and the Mu’awwidhat shape a Muslim’s daily routine?',
        },
        {
          role: 'guest',
          ar: 'هي حصن يومي للمؤمن وميزان لقيمة الوقت والتوكل على الله وحده صباحاً ومساءً وعند النوم.',
          en: 'They serve as daily spiritual protection and a constant reminder of time, tawakkul, and sincere devotion.',
        },
      ],
    },
  ];

  app.post('/api/radio/podcast-script', async (_req, res) => {
    const pick =
      CURATED_DUET_PODCAST_SCRIPTS[
        Math.floor(Math.random() * CURATED_DUET_PODCAST_SCRIPTS.length)
      ];
    res.json(pick);
  });

  app.post('/api/radio/validate-topic', (req, res) => {
    const topic = String(req.body?.topic || '').trim().slice(0, 140);
    if (!topic) {
      res.json({ allowed: false });
      return;
    }
    const allowed = !isQueryClearlyDisallowed(topic) && isTextQuranOrIslamic(topic);
    res.json({ allowed, topic });
  });

  const httpServer = http.createServer(app);

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: {
          server: httpServer,
          path: '/__vite_hmr',
        },
        ...(process.env.DISABLE_HMR === 'true' ? { watch: null } : {}),
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Rattil server listening on http://0.0.0.0:${PORT}`);
  });

  // ==========================================
  // REAL MULTI-USER WEBSOCKET SERVER (/ws/radio)
  // ==========================================
  const wss = new WebSocketServer({ noServer: true });
  httpServer.on('upgrade', (req, socket, head) => {
    try {
      const pathname = new URL(req.url || '/', 'http://localhost').pathname;
      if (pathname === '/ws/radio') {
        wss.handleUpgrade(req, socket, head, (wsClient) => {
          wss.emit('connection', wsClient, req);
        });
      }
    } catch {
      socket.destroy();
    }
  });

  interface LiveRoomClient {
    ws: WebSocket;
    clientId: string;
    displayName: string;
    room: 'quran_live' | 'podcast_duet';
    admitted: boolean;
    moderationPaused: boolean;
    activeTopic?: string;
  }

  const clientsMeta = new Map<WebSocket, LiveRoomClient>();
  const quranQueue: Array<{ clientId: string; displayName: string; verifiedAyah: string }> = [];
  let quranSpeaker: { clientId: string; displayName: string; verifiedAyah: string } | null = null;

  let duetWaitingClient: LiveRoomClient | null = null;
  const activeDuetSessions = new Map<
    string,
    {
      sessionId: string;
      host: LiveRoomClient;
      guest: LiveRoomClient;
      script: (typeof CURATED_DUET_PODCAST_SCRIPTS)[number];
      turnIndex: number;
    }
  >();
  const clientToDuetId = new Map<string, string>();

  const sendJson = (ws: WebSocket, payload: Record<string, any>) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  };

  const broadcastQuranRoomState = (announceAr = '', announceEn = '') => {
    const quranClients = Array.from(clientsMeta.values()).filter((c) => c.room === 'quran_live');
    const statePayload = {
      type: 'room_state',
      room: 'quran_live',
      listenersCount: quranClients.length,
      currentSpeaker: quranSpeaker,
      queue: quranQueue,
      announceAr,
      announceEn,
    };
    for (const c of quranClients) {
      sendJson(c.ws, statePayload);
    }
  };

  const notifyTurnStarted = (speaker: { clientId: string; displayName: string }) => {
    for (const c of clientsMeta.values()) {
      if (c.clientId === speaker.clientId) {
        sendJson(c.ws, {
          type: 'turn_started',
          clientId: speaker.clientId,
          displayName: speaker.displayName,
        });
        break;
      }
    }
  };

  const promoteNextQuranSpeaker = () => {
    if (quranQueue.length > 0) {
      quranSpeaker = quranQueue.shift() || null;
      if (quranSpeaker) {
        notifyTurnStarted(quranSpeaker);
        broadcastQuranRoomState(
          `نستمع الآن لتلاوة مباشرة بصوت: ${quranSpeaker.displayName}`,
          `Now reciting live on air: ${quranSpeaker.displayName}`
        );
        return;
      }
    }
    quranSpeaker = null;
    broadcastQuranRoomState('', '');
  };

  wss.on('connection', (ws) => {
    const clientId = crypto.randomBytes(6).toString('hex');
    const meta: LiveRoomClient = {
      ws,
      clientId,
      displayName: `مستمع-${clientId.slice(0, 4)}`,
      room: 'quran_live',
      admitted: false,
      moderationPaused: false,
    };
    clientsMeta.set(ws, meta);
    sendJson(ws, { type: 'welcome', clientId });
    broadcastQuranRoomState();

    ws.on('message', (rawBuf) => {
      let msg: any;
      try {
        msg = JSON.parse(String(rawBuf || ''));
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'switch_room') {
        const nextRoom = msg.room === 'podcast_duet' ? 'podcast_duet' : 'quran_live';
        meta.room = nextRoom;
        if (msg.displayName) {
          meta.displayName = String(msg.displayName).trim().slice(0, 40) || meta.displayName;
        }
        broadcastQuranRoomState();
        return;
      }

      if (msg.type === 'join_queue') {
        const score = Number(msg.admissionScore || 0);
        if (score < 0.65) {
          sendJson(ws, { type: 'error', reason: 'ADMISSION_REQUIRED' });
          return;
        }
        meta.room = 'quran_live';
        meta.admitted = true;
        if (msg.displayName) {
          meta.displayName = String(msg.displayName).trim().slice(0, 40) || meta.displayName;
        }
        const entry = {
          clientId: meta.clientId,
          displayName: meta.displayName,
          verifiedAyah: String(msg.verifiedAyah || '').slice(0, 80),
        };
        if (!quranSpeaker) {
          quranSpeaker = entry;
          notifyTurnStarted(entry);
          broadcastQuranRoomState(
            `نبدأ الآن البث المباشر مع القارئ: ${entry.displayName}`,
            `Starting live recitation with ${entry.displayName}`
          );
        } else if (
          quranSpeaker.clientId !== entry.clientId &&
          !quranQueue.some((q) => q.clientId === entry.clientId)
        ) {
          quranQueue.push(entry);
          broadcastQuranRoomState();
        }
        return;
      }

      if (msg.type === 'finish_turn' || msg.type === 'leave_queue') {
        const idx = quranQueue.findIndex((q) => q.clientId === meta.clientId);
        if (idx >= 0) quranQueue.splice(idx, 1);
        if (quranSpeaker?.clientId === meta.clientId) {
          promoteNextQuranSpeaker();
        } else {
          broadcastQuranRoomState();
        }
        return;
      }

      if (msg.type === 'moderation_pause') {
        meta.moderationPaused = true;
        if (meta.room === 'quran_live' && quranSpeaker?.clientId === meta.clientId) {
          broadcastQuranRoomState(
            `تم إيقاف ميكروفون (${meta.displayName}) مؤقتاً للالتزام بموضوع التلاوة المطلوب.`,
            `(${meta.displayName}) microphone temporarily paused to keep the broadcast strictly on topic.`
          );
        } else {
          const duetId = clientToDuetId.get(meta.clientId);
          if (duetId) {
            const sess = activeDuetSessions.get(duetId);
            if (sess) {
              const target = sess.host.clientId === meta.clientId ? sess.guest : sess.host;
              sendJson(target.ws, {
                type: 'partner_moderation_pause',
                displayName: meta.displayName,
              });
            }
          }
        }
        return;
      }

      if (msg.type === 'moderation_resume') {
        meta.moderationPaused = false;
        if (meta.room === 'quran_live' && quranSpeaker?.clientId === meta.clientId) {
          broadcastQuranRoomState(
            `عاد القارئ (${meta.displayName}) لاستكمال التلاوة المباشرة.`,
            `(${meta.displayName}) resumed live on-topic recitation.`
          );
        }
        return;
      }

      if (msg.type === 'set_room_topic') {
        const cleanTopic = String(msg.topic || '').trim().slice(0, 90);
        if (cleanTopic && !isQueryClearlyDisallowed(cleanTopic) && isTextQuranOrIslamic(cleanTopic)) {
          meta.activeTopic = cleanTopic;
          if (quranSpeaker?.clientId === meta.clientId) {
            quranSpeaker.verifiedAyah = cleanTopic;
            broadcastQuranRoomState(
              `الموضوع المحدد الآن مع (${meta.displayName}): ${cleanTopic}`,
              `Current topic with (${meta.displayName}): ${cleanTopic}`
            );
          }
        }
        return;
      }

      if (msg.type === 'audio_chunk') {
        if (meta.moderationPaused) return; // Never relay off-topic paused audio to listeners
        const b64 = typeof msg.base64 === 'string' ? msg.base64 : '';
        if (!b64 || b64.length > 350000) return;
        const mimeType = String(msg.mimeType || 'audio/webm').slice(0, 40);
        const seq = Number(msg.seq || 0);

        if (meta.room === 'quran_live' && quranSpeaker?.clientId === meta.clientId) {
          for (const c of clientsMeta.values()) {
            if (c.room === 'quran_live' && c.clientId !== meta.clientId) {
              sendJson(c.ws, {
                type: 'audio_chunk',
                room: 'quran_live',
                fromClientId: meta.clientId,
                displayName: meta.displayName,
                mimeType,
                seq,
                base64: b64,
              });
            }
          }
          return;
        }

        const duetId = clientToDuetId.get(meta.clientId);
        if (duetId) {
          const sess = activeDuetSessions.get(duetId);
          if (sess) {
            const target = sess.host.clientId === meta.clientId ? sess.guest : sess.host;
            if (target.clientId !== meta.clientId) {
              sendJson(target.ws, {
                type: 'audio_chunk',
                room: 'podcast_duet',
                fromClientId: meta.clientId,
                displayName: meta.displayName,
                mimeType,
                seq,
                base64: b64,
              });
            }
          }
        }
        return;
      }

      if (msg.type === 'live_caption' && quranSpeaker?.clientId === meta.clientId) {
        const captionText = String(msg.text || '').trim().slice(0, 220);
        if (!captionText) return;
        for (const c of clientsMeta.values()) {
          if (c.room === 'quran_live') {
            sendJson(c.ws, {
              type: 'live_caption',
              displayName: meta.displayName,
              text: captionText,
            });
          }
        }
        return;
      }

      if (msg.type === 'find_duet_partner') {
        meta.room = 'podcast_duet';
        if (msg.displayName) {
          meta.displayName = String(msg.displayName).trim().slice(0, 40) || meta.displayName;
        }
        if (duetWaitingClient && duetWaitingClient.clientId === meta.clientId) {
          sendJson(ws, { type: 'duet_waiting', waitingCount: 1 });
          return;
        }
        if (duetWaitingClient && duetWaitingClient.ws.readyState === WebSocket.OPEN) {
          const partner = duetWaitingClient;
          duetWaitingClient = null;
          const sessionId = `duet_${crypto.randomBytes(6).toString('hex')}`;
          const script =
            CURATED_DUET_PODCAST_SCRIPTS[
              Math.floor(Math.random() * CURATED_DUET_PODCAST_SCRIPTS.length)
            ];
          const session = {
            sessionId,
            host: partner,
            guest: meta,
            script,
            turnIndex: 0,
          };
          activeDuetSessions.set(sessionId, session);
          clientToDuetId.set(partner.clientId, sessionId);
          clientToDuetId.set(meta.clientId, sessionId);

          sendJson(partner.ws, {
            type: 'duet_matched',
            sessionId,
            role: 'host',
            partnerName: meta.displayName,
            script,
            turnIndex: 0,
          });
          sendJson(meta.ws, {
            type: 'duet_matched',
            sessionId,
            role: 'guest',
            partnerName: partner.displayName,
            script,
            turnIndex: 0,
          });
        } else {
          duetWaitingClient = meta;
          sendJson(ws, { type: 'duet_waiting', waitingCount: 1 });
        }
        return;
      }

      if (msg.type === 'next_turn') {
        const duetId = clientToDuetId.get(meta.clientId);
        if (!duetId) return;
        const sess = activeDuetSessions.get(duetId);
        if (!sess) return;
        sess.turnIndex = (sess.turnIndex + 1) % sess.script.lines.length;
        const turnMsg = {
          type: 'duet_turn',
          sessionId: duetId,
          turnIndex: sess.turnIndex,
        };
        sendJson(sess.host.ws, turnMsg);
        sendJson(sess.guest.ws, turnMsg);
        return;
      }

      if (msg.type === 'leave_duet') {
        if (duetWaitingClient?.clientId === meta.clientId) {
          duetWaitingClient = null;
        }
        const duetId = clientToDuetId.get(meta.clientId);
        if (duetId) {
          const sess = activeDuetSessions.get(duetId);
          activeDuetSessions.delete(duetId);
          if (sess) {
            clientToDuetId.delete(sess.host.clientId);
            clientToDuetId.delete(sess.guest.clientId);
            const other = sess.host.clientId === meta.clientId ? sess.guest : sess.host;
            sendJson(other.ws, { type: 'duet_ended', partnerName: meta.displayName });
          }
        }
      }
    });

    ws.on('close', () => {
      clientsMeta.delete(ws);
      const qIdx = quranQueue.findIndex((q) => q.clientId === meta.clientId);
      if (qIdx >= 0) quranQueue.splice(qIdx, 1);
      if (quranSpeaker?.clientId === meta.clientId) {
        promoteNextQuranSpeaker();
      } else {
        broadcastQuranRoomState();
      }

      if (duetWaitingClient?.clientId === meta.clientId) {
        duetWaitingClient = null;
      }
      const duetId = clientToDuetId.get(meta.clientId);
      if (duetId) {
        const sess = activeDuetSessions.get(duetId);
        activeDuetSessions.delete(duetId);
        if (sess) {
          clientToDuetId.delete(sess.host.clientId);
          clientToDuetId.delete(sess.guest.clientId);
          const other = sess.host.clientId === meta.clientId ? sess.guest : sess.host;
          sendJson(other.ws, { type: 'duet_ended', partnerName: meta.displayName });
        }
      }
    });
  });
}

void createServer();
