const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());

const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});

app.use(express.static(path.join(__dirname, 'public')));

// Route kiểm tra trạng thái server (hữu ích khi deploy trên Render)
app.get('/ping', (req, res) => res.send('OK'));

io.on('connection', (socket) => {
    console.log('Kết nối mới:', socket.id);

    socket.on('join-room', (roomId) => {
        const room = io.sockets.adapter.rooms.get(roomId);
        const numClients = room ? room.size : 0;

        // Chỉ cho phép tối đa 2 kỳ thủ trong 1 phòng voice
        if (numClients >= 2) {
            socket.emit('room-full');
            return;
        }

        socket.join(roomId);
        socket.data.roomId = roomId;

        if (numClients === 0) {
            socket.emit('waiting-opponent');
        } else if (numClients === 1) {
            // Đã đủ 2 người -> báo cho người mới vào tạo kết nối (Offer)
            socket.emit('ready-to-call');
            socket.to(roomId).emit('opponent-joined');
        }
    });

    // Chuyển tiếp tín hiệu WebRTC giữa 2 người
    socket.on('webrtc-offer', ({ roomId, offer }) => {
        socket.to(roomId).emit('webrtc-offer', { offer });
    });

    socket.on('webrtc-answer', ({ roomId, answer }) => {
        socket.to(roomId).emit('webrtc-answer', { answer });
    });

    socket.on('webrtc-ice-candidate', ({ roomId, candidate }) => {
        socket.to(roomId).emit('webrtc-ice-candidate', { candidate });
    });

    socket.on('disconnect', () => {
        const roomId = socket.data.roomId;
        if (roomId) {
            socket.to(roomId).emit('opponent-left');
        }
        console.log('Ngắt kết nối:', socket.id);
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`WebRTC Voice Server đang chạy tại: http://localhost:${PORT}`);
});
