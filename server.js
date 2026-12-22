const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Cho phép mọi trang web khác nhúng plugin và gọi API
app.use(cors());
app.use(express.json({ limit: '2mb' }));

// Phục vụ file plugin.js tĩnh
app.use(express.static(path.join(__dirname, 'public')));

// Endpoint kiểm tra trạng thái (dùng cho UptimeRobot / Cron-job.org giữ server luôn thức)
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok', time: new Date().toISOString() });
});

// Hàm tách văn bản dài thành các câu/đoạn nhỏ <= 180 ký tự
function splitTextIntoChunks(text, maxLen = 180) {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];

  const sentences = cleaned.match(/[^.!?;:\n]+[.!?;:\n]*/g) || [cleaned];
  const chunks = [];
  let current = '';

  for (const sentence of sentences) {
    const s = sentence.trim();
    if (!s) continue;

    if ((current + ' ' + s).trim().length <= maxLen) {
      current = (current + ' ' + s).trim();
    } else {
      if (current) chunks.push(current);
      if (s.length <= maxLen) {
        current = s;
      } else {
        // Nếu một câu quá dài, cắt theo từ
        const words = s.split(' ');
        let temp = '';
        for (const w of words) {
          if ((temp + ' ' + w).trim().length <= maxLen) {
            temp = (temp + ' ' + w).trim();
          } else {
            if (temp) chunks.push(temp);
            temp = w;
          }
        }
        current = temp;
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

// API chia đoạn văn bản thành danh sách các URL audio cần phát tuần tự
app.post('/api/prepare', (req, res) => {
  const { text } = req.body || {};
  if (!text || typeof text !== 'string') {
    return res.status(400).json({ error: 'Vui lòng cung cấp nội dung text.' });
  }

  const chunks = splitTextIntoChunks(text, 180);
  const host = req.get('host');
  const protocol = req.headers['x-forwarded-proto'] || req.protocol;
  const baseUrl = `${protocol}://${host}`;

  const audioUrls = chunks.map(
    (chunk) => `${baseUrl}/api/tts?q=${encodeURIComponent(chunk)}`
  );

  res.json({
    totalChunks: chunks.length,
    chunks,
    audioUrls
  });
});

// API stream audio tiếng Việt (Proxy qua Google Translate TTS)
app.get('/api/tts', async (req, res) => {
  const text = (req.query.q || '').toString().trim();
  if (!text) {
    return res.status(400).send('Thiếu tham số q');
  }

  const truncated = text.slice(0, 200);
  const ttsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&tl=vi&client=tw-ob&q=${encodeURIComponent(truncated)}`;

  try {
    const response = await fetch(ttsUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    });

    if (!response.ok) {
      return res.status(502).send('Không thể lấy âm thanh từ nguồn TTS');
    }

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    res.set({
      'Content-Type': 'audio/mpeg',
      'Cache-Control': 'public, max-age=86400'
    });
    res.send(buffer);
  } catch (err) {
    console.error('Lỗi TTS:', err.message);
    res.status(500).send('Lỗi máy chủ TTS');
  }
});

// Trang demo kiểm tra nhanh
app.get('/', (req, res) => {
  res.send(`
    <!DOCTYPE html>
    <html lang="vi">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>Demo Plugin Đọc Tin Tức</title>     
    </head>
    <body style="font-family: sans-serif; max-width: 720px; margin: 40px auto; line-height: 1.6; padding: 0 16px;">
      <article>
        <h1>API & Plugin Đọc Tin Tức Tiếng Việt Chào mừng bạn !</h1>   
        <p> Đây là trang thử nghiệm plugin đọc nội dung tin tức. Bạn có thể nhúng plugin này vào bất kỳ trang web nào chỉ với một thẻ script duy nhất. </p>
       <p> Hãy nhấn nút <strong>( ▶ Nghe tin )</strong> ở góc dưới bên phải màn hình để trải nghiệm giọng đọc mượt mà ngay trên máy tính hoặc điện thoại.</p>
        <p>Copyright: Văn Tiến Quảng</p>
      </article>      
  </div>
      <script src="/plugin.js" data-selector="article"></script>
    </body>
    </html>
  `);
});

app.listen(PORT, () => {
  console.log(`Server đang chạy tại cổng ${PORT}`);
});
