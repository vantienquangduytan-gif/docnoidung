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

// 1. CORS (ho tro test file://, localhost va domain cau hinh san)
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || 'https://tamnhinmoi.net')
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

// Serve static files (bao gom news-tts-embed.js)
app.use(express.static(PUBLIC_DIR));

// 2. Danh sach giong doc (uu tien mien Nam len dau)
const VOICE_CATALOGS = {
  fpt: [
    { id: 'leminh', name: 'Lê Minh (Nam - Miền Nam)', provider: 'fpt', region: 'south' },
    { id: 'myan', name: 'Mỹ An (Nữ - Miền Nam)', provider: 'fpt', region: 'south' },
    { id: 'linhsan', name: 'Linh San (Nữ - Miền Nam)', provider: 'fpt', region: 'south' },
    { id: 'banmai', name: 'Ban Mai (Nữ - Miền Bắc)', provider: 'fpt', region: 'north' },
    { id: 'thuminh', name: 'Thu Minh (Nữ - Miền Bắc)', provider: 'fpt', region: 'north' },
    { id: 'minhquang', name: 'Minh Quang (Nam - Miền Bắc)', provider: 'fpt', region: 'north' },
    { id: 'ngoclam', name: 'Ngọc Lam (Nữ - Miền Trung)', provider: 'fpt', region: 'central' }
  ],
  viettel: [
    { id: 'hcm-diemmy', name: 'Diễm My (Nữ - Miền Nam)', provider: 'viettel', region: 'south' },
    { id: 'hn-quynhanh', name: 'Quỳnh Anh (Nữ - Miền Bắc)', provider: 'viettel', region: 'north' },
    { id: 'hue-maingoc', name: 'Mai Ngọc (Nữ - Miền Trung)', provider: 'viettel', region: 'central' }
  ],
  google: [
    { id: 'vi-VN-Standard-D', name: 'Standard D (Nam - Miền Nam)', provider: 'google', region: 'south' },
    { id: 'vi-VN-Wavenet-D', name: 'WaveNet D (Nam - Miền Nam)', provider: 'google', region: 'south' },
    { id: 'vi-VN-Standard-C', name: 'Standard C (Nữ - Miền Nam)', provider: 'google', region: 'south' },
    { id: 'vi-VN-Standard-A', name: 'Standard A (Nữ - Miền Bắc)', provider: 'google', region: 'north' },
    { id: 'vi-VN-Wavenet-A', name: 'WaveNet A (Nữ - Miền Bắc)', provider: 'google', region: 'north' },
    { id: 'vi-VN-Standard-B', name: 'Standard B (Nam - Miền Bắc)', provider: 'google', region: 'north' }
  ]
};

function resolveProvider(raw) {
  const p = String(raw || process.env.TTS_PROVIDER || 'google').toLowerCase().trim();
  return VOICE_CATALOGS[p] ? p : 'google';
}

function resolveVoice(provider, rawVoice) {
  const list = VOICE_CATALOGS[provider] || VOICE_CATALOGS.google;
  const candidate = String(rawVoice || '').trim();
  if (candidate && list.some((v) => v.id === candidate)) {
    return candidate;
  }
  const southDefault = list.find((v) => v.region === 'south');
  return (southDefault || list[0]).id;
}

function getCacheFile(provider, voice, text) {
  const key = crypto
    .createHash('sha256')
    .update(`${provider}|${voice}|${text}`)
    .digest('hex');
  return path.join(CACHE_DIR, `${key}.mp3`);
}

// 3. Tong hop am thanh theo provider + voice
async function synthFreeGoogleTranslate(text) {
  const url =
    'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=vi&q=' +
    encodeURIComponent(text.slice(0, 200));
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0' }
  });
  if (!res.ok) throw new Error(`Google Translate TTS HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

async function synthFpt(text, voice) {
  const apiKey = process.env.FPT_TTS_API_KEY;
  if (!apiKey) throw new Error('Thiếu FPT_TTS_API_KEY');

  const res = await fetch('https://api.fpt.ai/hmi/tts/v5', {
    method: 'POST',
    headers: {
      'api-key': apiKey,
      voice,
      speed: ''
    },
    body: text
  });
  const data = await res.json();
  if (!data?.async) throw new Error(`FPT TTS lỗi: ${JSON.stringify(data)}`);

  // Doi file async san sang (toi da ~6s)
  for (let i = 0; i < 12; i++) {
    await new Promise((r) => setTimeout(r, 500));
    const audioRes = await fetch(data.async);
    if (audioRes.ok && audioRes.headers.get('content-type')?.includes('audio')) {
      return Buffer.from(await audioRes.arrayBuffer());
    }
  }
  throw new Error('FPT TTS timeout khi tải audio');
}

async function synthViettel(text, voice) {
  const token = process.env.VIETTEL_TTS_TOKEN;
  if (!token) throw new Error('Thiếu VIETTEL_TTS_TOKEN');

  const res = await fetch('https://viettelai.vn/tts/speech_synthesis', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      token
    },
    body: JSON.stringify({
      text,
      voice,
      speed: 1.0,
      tts_return_option: 3
    })
  });
  if (!res.ok) throw new Error(`Viettel TTS HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

async function synthGoogleCloud(text, voice) {
  const apiKey = process.env.GOOGLE_TTS_API_KEY;
  if (!apiKey) {
    if (process.env.ALLOW_FREE_GOOGLE_FALLBACK === 'true') {
      return synthFreeGoogleTranslate(text);
    }
    throw new Error('Thiếu GOOGLE_TTS_API_KEY');
  }

  const res = await fetch(
    `https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        input: { text },
        voice: { languageCode: 'vi-VN', name: voice },
        audioConfig: { audioEncoding: 'MP3' }
      })
    }
  );
  const data = await res.json();
  if (!data?.audioContent) {
    throw new Error(`Google TTS lỗi: ${data?.error?.message || 'no audioContent'}`);
  }
  return Buffer.from(data.audioContent, 'base64');
}

async function synthesizeAudio({ provider, voice, text }) {
  if (provider === 'fpt') return synthFpt(text, voice);
  if (provider === 'viettel') return synthViettel(text, voice);
  return synthGoogleCloud(text, voice);
}

// 4. Routes
app.get('/api/voices', (req, res) => {
  const provider = resolveProvider(req.query.provider);
  res.json({
    provider,
    voices: VOICE_CATALOGS[provider]
  });
});

app.get('/api/tts', async (req, res) => {
  try {
    const text = String(req.query.text || '').trim();
    if (!text) {
      return res.status(400).json({ error: 'Thiếu tham số text' });
    }

    const provider = resolveProvider(req.query.provider);
    const voice = resolveVoice(provider, req.query.voice);
    const cacheFile = getCacheFile(provider, voice, text);

    let buffer;
    if (fs.existsSync(cacheFile)) {
      buffer = fs.readFileSync(cacheFile);
      res.setHeader('X-TTS-Cache', 'HIT');
    } else {
      buffer = await synthesizeAudio({ provider, voice, text });
      fs.writeFileSync(cacheFile, buffer);
      res.setHeader('X-TTS-Cache', 'MISS');
    }

    res.setHeader('X-TTS-Provider', provider);
    res.setHeader('X-TTS-Voice', voice);
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'no-store');
    return res.send(buffer);
  } catch (err) {
    console.error('[GET /api/tts]', err);
    return res.status(500).json({ error: err.message || 'Lỗi tổng hợp giọng nói' });
  }
});
app.get('/health', (req, res) => {
  res.status(200).json({ ok: true, time: new Date().toISOString() });
});
app.listen(PORT, () => {
  console.log(`TTS server đang chạy tại http://localhost:${PORT}`);
});
