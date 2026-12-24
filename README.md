# WebRTC Voice Call Plugin v6 (Khóa quyền chỉ 2 người đấu cờ)

## Cơ chế bảo mật mới trong v6
- **Khóa cứng 2 kỳ thủ trên Server (`roomPlayers`):** Server lưu danh sách `Set` tối đa 2 `socket.id` cho mỗi phòng.
- **Chặn tín hiệu của người ngoài:** Mọi sự kiện `webrtc-offer`, `webrtc-answer`, `webrtc-ice-candidate` đều bị kiểm tra `isAuthorizedPlayer(socket, roomId)` — người thứ 3 / khán giả không thể gửi hoặc nhận âm thanh.
- **Ẩn hoàn toàn nút mic với khán giả:** Khi vai trò là `spectator` (hoặc khác `player`/`red`/`black`/`white`), plugin tự ngắt kết nối và ẩn toàn bộ giao diện mic.

## Cách tích hợp với trang cờ tướng
Khi người chơi vào bàn cờ, gọi:
```javascript
window.VoicePlugin.setRoom(roomIdHienTai);
// Với 2 kỳ thủ:
window.VoicePlugin.setRole('red');   // hoặc 'black' / 'player'
// Với khán giả / người xem:
window.VoicePlugin.setRole('spectator');
```

## Cách cài đặt & chạy
```bash
npm install
npm start
```
