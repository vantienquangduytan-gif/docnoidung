# WebRTC Voice Call Plugin v5

## Các cải tiến chính
- **ICE Queue (`pendingCandidates`):** Lưu tạm ICE candidate khi `remoteDescription` chưa sẵn sàng và tự động thêm lại ngay sau khi `setRemoteDescription` hoàn tất.
- **Xử lý Offer an toàn:** Không bỏ rơi `webrtc-offer` nếu `localStream` chưa kịp khởi tạo xong.
- **`leave-room` ổn định:** Rời phòng sạch sẽ ở cả client và server mà không cần `socket.disconnect()` / `socket.connect()`.
- **Hỗ trợ `iceServers` tùy chọn (STUN/TURN):** Cấu hình qua `window.VOICE_ICE_SERVERS` hoặc thuộc tính `data-turn-url`, `data-turn-username`, `data-turn-credential`.
- **Chạm để mở khóa âm thanh:** Nếu trình duyệt chặn autoplay, người dùng có thể chạm trực tiếp vào thanh trạng thái để bật tiếng đối thủ.

## Cách cài đặt & chạy
1. Cài đặt thư viện:
   ```bash
   npm install
   ```
2. Khởi động server:
   ```bash
   npm start
   ```
