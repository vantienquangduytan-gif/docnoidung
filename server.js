import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const app = express();
const PORT = Number(process.env.PORT || 3000);
const CACHE_DIR = path.resolve(process.cwd(), '.tts-cache');
const PUBLIC_DIR = path.resolve(process.cwd(), 'public');

fs.mkdirSync(CACHE_DIR, { recursive: true });
fs.mkdirSync(PUBLIC_DIR, { recursive: true });

// 1. CORS (cho phép localhost, file:// và các domain trong ALLOWED_ORIGINS)
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || 'https://cotuong-6b5u.onrender.com,https://covua-sa0d.onrender.com')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

app.use((req, res, next) => {
  const origin = req.headers.origin;
  const isLocal =
    !origin ||
    origin === 'null' ||
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);

  if (isLocal || ALLOWED_ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin || '*');
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

// Phục vụ file tĩnh (bao gồm news-tts-embed.js)
app.use(express.static(PUBLIC_DIR));

// 2. Danh sách giọng Google tiếng Việt (dùng khi có GOOGLE_TTS_API_KEY)
const GOOGLE_VOICES = [
  { id: 'vi-VN-Standard-D', name: 'Google Standard D (Nam - Miền Nam)', region: 'south' },
  { id: 'vi-VN-Wavenet-D', name: 'Google WaveNet D (Nam - Miền Nam)', region: 'south' },
  { id: 'vi-VN-Standard-C', name: 'Google Standard C (Nữ - Miền Nam)', region: 'south' },
  { id: 'vi-VN-Standard-A', name: 'Google Standard A (Nữ - Miền Bắc)', region: 'north' },
  { id: 'vi-VN-Wavenet-A', name: 'Google WaveNet A (Nữ - Miền Bắc)', region: 'north' },
  { id: 'vi-VN-Standard-B', name: 'Google Standard B (Nam - Miền Bắc)', region: 'north' }
];

function resolveVoice(rawVoice) {
  const candidate = String(rawVoice || process.env.GOOGLE_TTS_VOICE || '').trim();
  if (candidate && GOOGLE_VOICES.some((v) => v.id === candidate)) {
    return candidate;
  }
  return 'vi-VN-Standard-D';
}

function getCacheFile(mode, voice, text) {
  const key = crypto
    .createHash('sha256')
    .update(`${mode}|${voice}|${text}`)
    .digest('hex');
  return path.join(CACHE_DIR, `${key}.mp3`);
}

// 3. Tách câu nếu text dài hơn 180 ký tự (giới hạn an toàn cho Google Translate TTS)
function splitText(text, maxLen = 180) {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return [clean];

  const parts = clean.match(/[^.!?,;\n]+[.!?,;\n]*/g) || [clean];
  const chunks = [];
  let buf = '';

  for (const p of parts) {
    const s = p.trim();
    if (!s) continue;
    if ((buf + ' ' + s).trim().length <= maxLen) {
      buf = buf ? `${buf} ${s}` : s;
    } else {
      if (buf) chunks.push(buf);
      if (s.length <= maxLen) {
        buf = s;
      } else {
        for (let i = 0; i < s.length; i += maxLen) {
          chunks.push(s.slice(i, i + maxLen));
        }
        buf = '';
      }
    }
  }
  if (buf) chunks.push(buf);
  return chunks;
}

// 4. Google Translate TTS miễn phí (mặc định, ép buộc tl=vi)
async function synthGoogleFree(text) {
  const chunks = splitText(text, 180);
  const buffers = [];

  for (const chunk of chunks) {
    const url =
      'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=vi&q=' +
      encodeURIComponent(chunk);
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    });
    if (!res.ok) {
      throw new Error(`Google Translate TTS HTTP ${res.status}`);
    }
    buffers.push(Buffer.from(await res.arrayBuffer()));
  }

  return Buffer.concat(buffers);
}

// 5. Google Cloud TTS (nếu có GOOGLE_TTS_API_KEY)
async function synthGoogleCloud(text, voice) {
  const apiKey = process.env.GOOGLE_TTS_API_KEY;
  if (!apiKey) return synthGoogleFree(text);

  const res = await fetch(
    `https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        input: { text },
        voice: { languageCode: 'vi-VN', name: voice },
        audioConfig: { audioEncoding: 'MP3', speakingRate: 1.0 }
      })
    }
  );
  const data = await res.json();
  if (!data?.audioContent) {
    throw new Error(`Google Cloud TTS lỗi: ${data?.error?.message || 'no audioContent'}`);
  }
  return Buffer.from(data.audioContent, 'base64');
}

// 6. Routes
app.get('/health', (req, res) => {
  res.status(200).json({ ok: true, time: new Date().toISOString() });
});

app.get('/api/voices', (req, res) => {
  res.json({
    provider: 'google',
    mode: process.env.GOOGLE_TTS_API_KEY ? 'cloud' : 'free-translate',
    voices: GOOGLE_VOICES
  });
});

app.get('/api/tts', async (req, res) => {
  try {
    const text = String(req.query.text || '').trim();
    if (!text) {
      return res.status(400).json({ error: 'Thiếu tham số text' });
    }

    const useCloud = Boolean(process.env.GOOGLE_TTS_API_KEY);
    const mode = useCloud ? 'google-cloud' : 'google-free';
    const voice = useCloud ? resolveVoice(req.query.voice) : 'vi-translate';
    const cacheFile = getCacheFile(mode, voice, text);

    let buffer;
    if (fs.existsSync(cacheFile)) {
      buffer = fs.readFileSync(cacheFile);
      res.setHeader('X-TTS-Cache', 'HIT');
    } else {
      buffer = useCloud ? await synthGoogleCloud(text, voice) : await synthGoogleFree(text);
      fs.writeFileSync(cacheFile, buffer);
      res.setHeader('X-TTS-Cache', 'MISS');
    }

    res.setHeader('X-TTS-Provider', mode);
    res.setHeader('X-TTS-Voice', voice);
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'no-store');
    return res.send(buffer);
  } catch (err) {
    console.error('[GET /api/tts]', err);
    return res.status(500).json({ error: err.message || 'Lỗi tổng hợp giọng nói Google' });
  }
});

app.listen(PORT, () => {
  console.log(`Google TTS server (vi-VN) đang chạy tại http://localhost:${PORT}`);
});
