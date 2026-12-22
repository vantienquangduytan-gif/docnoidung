# News TTS Plugin (Node.js + Render)

API và Plugin nhúng đọc tin tức tiếng Việt sử dụng giọng đọc Google (server-side proxy) chạy trên Render.

## Cấu trúc thư mục
- `package.json`: Khai báo dependencies (`express`, `cors`) và script khởi động.
- `server.js`: Backend API xử lý tách đoạn văn bản (`/api/prepare`), proxy stream audio (`/api/tts`), endpoint giữ server thức (`/health`) và trang demo (`/`).
- `public/plugin.js`: Widget nhúng tự động vào bất kỳ trang web nào.

## Triển khai trên Render
1. Đẩy thư mục này lên GitHub repository.
2. Tạo **New Web Service** trên Render, kết nối repo.
3. Build Command: `npm install`
4. Start Command: `npm start`

## Nhúng vào trang web khác
Thêm thẻ sau trước `</body>`:
```html
<script src="https://ten-app-cua-ban.onrender.com/plugin.js" data-selector="article"></script>
```
