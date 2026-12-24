# WebRTC Voice Call Plugin v4 (Tự động nhận mã phòng thi đấu)

## Cách dùng mã phòng động (thay vì `data-room="cotuong-ban-demo"`)
Nhúng plugin không cần gán cứng `data-room`:
```html
<script src="https://voice-api.tenmiencuaban.com/voice-plugin.js"></script>
```

Plugin tự động lấy mã phòng theo thứ tự ưu tiên:
1. Tham số URL `?room=MA_PHONG` hoặc `?roomId=MA_PHONG`.
2. Thuộc tính `data-room` (nếu bạn vẫn muốn truyền).
3. Biến toàn cục `window.CURRENT_ROOM_ID`.
4. Đường dẫn trang (`window.location.pathname`).

Ngoài ra, khi 2 người vào bàn thi đấu mới (SPA không reload trang), hãy gọi:
```javascript
window.VoicePlugin.setRoom(roomIdHienTai);
```
