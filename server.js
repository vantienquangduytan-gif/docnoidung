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

function leaveCurrentRoom(socket) {
    const oldRoomId = socket.data.roomId;
    if (oldRoomId) {
        socket.leave(oldRoomId);
        socket.to(oldRoomId).emit('opponent-left');
        socket.data.roomId = null;
        console.log(`Socket ${socket.id} đã rời phòng: ${oldRoomId}`);
    }
}

io.on('connection', (socket) => {
    console.log('Kết nối mới:', socket.id);

    socket.on('join-room', (roomId) => {
        if (!roomId) return;
        const cleanRoomId = String(roomId).trim();
        if (!cleanRoomId) return;

        // Nếu đang ở phòng cũ khác phòng mới thì rời phòng cũ trước
        if (socket.data.roomId && socket.data.roomId !== cleanRoomId) {
            leaveCurrentRoom(socket);
        }

        // Nếu đã ở đúng phòng này rồi thì bỏ qua để tránh đếm trùng
        if (socket.data.roomId === cleanRoomId) {
            return;
        }

        const room = io.sockets.adapter.rooms.get(cleanRoomId);
        const numClients = room ? room.size : 0;

        // Chỉ cho phép tối đa 2 kỳ thủ trong 1 phòng voice
        if (numClients >= 2) {
            socket.emit('room-full');
            return;
        }

        socket.join(cleanRoomId);
        socket.data.roomId = cleanRoomId;
        console.log(`Socket ${socket.id} đã vào phòng: ${cleanRoomId} (${numClients + 1}/2)`);

        if (numClients === 0) {
            socket.emit('waiting-opponent');
        } else if (numClients === 1) {
            socket.emit('ready-to-call');
            socket.to(cleanRoomId).emit('opponent-joined');
        }
    });

    socket.on('leave-room', () => {
        leaveCurrentRoom(socket);
    });

    socket.on('webrtc-offer', ({ roomId, offer }) => {
        if (roomId && offer) {
            socket.to(roomId).emit('webrtc-offer', { offer });
        }
    });

    socket.on('webrtc-answer', ({ roomId, answer }) => {
        if (roomId && answer) {
            socket.to(roomId).emit('webrtc-answer', { answer });
        }
    });

    socket.on('webrtc-ice-candidate', ({ roomId, candidate }) => {
        if (roomId && candidate) {
            socket.to(roomId).emit('webrtc-ice-candidate', { candidate });
        }
    });

    socket.on('disconnect', () => {
        leaveCurrentRoom(socket);
        console.log('Ngắt kết nối:', socket.id);
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`WebRTC Voice Server đang chạy tại: http://localhost:${PORT}`);
});
