# WebRTC Voice Call Plugin v3 (Hỗ trợ tốt Mobile & SVG Inline)

## Cập nhật mới trong v3
- Hiển thị sẵn nút Micro ở góc dưới bên phải (trạng thái mờ cho đến khi bấm gọi) để người dùng điện thoại dễ nhận biết.
- Thay thế hoàn toàn emoji bằng **SVG inline** để hiển thị sắc nét trên mọi thiết bị Android/iOS.
- Hỗ trợ `env(safe-area-inset-bottom)` / `env(safe-area-inset-right)` để không bị thanh điều hướng điện thoại che khuất.
- Nâng `z-index` lên `2147483647` để luôn nổi trên bàn cờ.

## Cách cài đặt & chạy
1. Cài đặt thư viện:
   ```bash
   npm install
   ```
2. Khởi động server:
   ```bash
   npm start
   ```
