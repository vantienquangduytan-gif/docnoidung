# Cờ Tướng Google TTS Server (Chỉ dùng giọng Google tiếng Việt)

Phiên bản v2 đã loại bỏ hoàn toàn `speechSynthesis` (giọng đọc trên máy tính). Mọi thông báo `showToast` chỉ lấy âm thanh tiếng Việt từ Google qua server Node.js (mặc định tự dùng Google Translate TTS `tl=vi` miễn phí ngay cả khi không cấu hình API key, và tự động nâng lên Google Cloud TTS nếu có `GOOGLE_TTS_API_KEY`).

## 1. Cài đặt & chạy
```bash
npm install
npm start
```
Server chạy tại `http://localhost:3000` (có sẵn endpoint `/health` để cấu hình cron-job.org / UptimeRobot giữ Render thức).

## 2. Nhúng vào trang cờ tướng online
```html
<script
  src="https://<ten-service-cua-ban>.onrender.com/news-tts-embed.js"
  data-api-base="https://<ten-service-cua-ban>.onrender.com"
  defer
></script>
```

## 3. Gọi thông báo
```javascript
showToast("Đỏ đi Pháo 2 bình 5, chiếu tướng!");
```
