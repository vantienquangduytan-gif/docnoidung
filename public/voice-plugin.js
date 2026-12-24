(function () {
    const scriptTag = document.currentScript;
    const serverUrl = new URL(scriptTag.src).origin;

    // Tự động lấy mã phòng hiện tại mà 2 người đang thi đấu
    function detectCurrentRoom() {
        const urlParams = new URLSearchParams(window.location.search);
        return (
            urlParams.get('room') ||
            urlParams.get('roomId') ||
            scriptTag.getAttribute('data-room') ||
            window.CURRENT_ROOM_ID ||
            window.location.pathname.replace(/^\/+|\/+$/g, '') ||
            window.location.hostname
        );
    }

    let currentRoomId = detectCurrentRoom();

    const ioScript = document.createElement('script');
    ioScript.src = `${serverUrl}/socket.io/socket.io.js`;
    ioScript.onload = initVoicePlugin;
    document.head.appendChild(ioScript);

    function initVoicePlugin() {
        const socket = io(serverUrl);
        let localStream = null;
        let peerConnection = null;
        let isMuted = false;
        let isConnected = false;

        const rtcConfig = {
            iceServers: [
                { urls: 'stun:stun.l.google.com:19302' },
                { urls: 'stun:stun1.l.google.com:19302' }
            ]
        };

        // API công khai để trang cờ tướng cập nhật mã phòng khi vào bàn mới
        window.VoicePlugin = {
            setRoom: function (newRoomId) {
                if (!newRoomId) return;
                const cleanId = String(newRoomId).trim();
                if (!cleanId || cleanId === currentRoomId) return;
                currentRoomId = cleanId;
                setStatus(`Phòng thoại: ${currentRoomId}`);
                if (isConnected) {
                    stopVoice();
                    startVoice();
                }
            },
            getRoom: function () {
                return currentRoomId;
            }
        };

        const ICON_MIC_ON = `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>`;
        const ICON_MIC_OFF = `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="2" y1="2" x2="22" y2="22"/><path d="M18.89 13.23A7.12 7.12 0 0 0 19 12v-2"/><path d="M5 10v2a7 7 0 0 0 12 5"/><path d="M15 9.34V5a3 3 0 0 0-5.68-1.33"/><path d="M9 9v3a3 3 0 0 0 5.12 2.12"/><line x1="12" y1="19" x2="12" y2="22"/></svg>`;
        const ICON_PHONE = `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>`;
        const ICON_HANGUP = `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7 2 2 0 0 1 1.72 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-3.33-2.67m-2.67-3.34a19.79 19.79 0 0 1-3.07-8.63A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91"/><line x1="23" y1="1" x2="1" y2="23"/></svg>`;

        const container = document.createElement('div');
        container.id = 'webrtc-voice-plugin-root';
        const shadow = container.attachShadow({ mode: 'open' });

        shadow.innerHTML = `
            <style>
                .vp-wrap {
                    position: fixed;
                    bottom: calc(20px + env(safe-area-inset-bottom, 0px));
                    right: calc(20px + env(safe-area-inset-right, 0px));
                    display: flex;
                    flex-direction: column;
                    align-items: flex-end;
                    gap: 8px;
                    z-index: 2147483647;
                    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
                    touch-action: manipulation;
                }
                .vp-status {
                    background: rgba(15, 23, 42, 0.9);
                    color: #fff;
                    padding: 6px 12px;
                    border-radius: 8px;
                    font-size: 12px;
                    max-width: 70vw;
                    white-space: normal;
                    text-align: right;
                    box-shadow: 0 2px 8px rgba(0,0,0,0.25);
                }
                .vp-controls {
                    display: flex;
                    gap: 10px;
                    align-items: center;
                }
                .vp-btn {
                    width: 54px;
                    height: 54px;
                    border-radius: 50%;
                    border: none;
                    color: #fff;
                    cursor: pointer;
                    box-shadow: 0 4px 12px rgba(0,0,0,0.28);
                    transition: transform 0.15s, background 0.2s, opacity 0.2s;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    padding: 0;
                    -webkit-tap-highlight-color: transparent;
                }
                .vp-btn:hover:not(:disabled) { transform: scale(1.06); }
                .vp-btn:active:not(:disabled) { transform: scale(0.95); }
                .vp-call { background: #16a34a; }
                .vp-call.active { background: #dc2626; }
                .vp-mute { background: #2563eb; }
                .vp-mute.muted { background: #64748b; }
                .vp-mute:disabled {
                    background: #475569;
                    opacity: 0.55;
                    cursor: not-allowed;
                }
                @media (max-width: 600px) {
                    .vp-wrap {
                        bottom: calc(16px + env(safe-area-inset-bottom, 0px));
                        right: calc(16px + env(safe-area-inset-right, 0px));
                    }
                    .vp-btn {
                        width: 48px;
                        height: 48px;
                    }
                    .vp-btn svg {
                        width: 22px;
                        height: 22px;
                    }
                }
            </style>
            <div class="vp-wrap">
                <div class="vp-status" id="vp-status">Voice: Sẵn sàng (${currentRoomId})</div>
                <div class="vp-controls">
                    <button class="vp-btn vp-mute" id="vp-mute" title="Bật/Tắt Micro" disabled>${ICON_MIC_ON}</button>
                    <button class="vp-btn vp-call" id="vp-call" title="Tham gia Voice Call">${ICON_PHONE}</button>
                </div>
                <audio id="vp-remote-audio" autoplay playsinline></audio>
            </div>
        `;
        document.body.appendChild(container);

        const statusEl = shadow.getElementById('vp-status');
        const callBtn = shadow.getElementById('vp-call');
        const muteBtn = shadow.getElementById('vp-mute');
        const remoteAudio = shadow.getElementById('vp-remote-audio');

        function setStatus(text) {
            statusEl.textContent = text;
        }

        async function startVoice() {
            currentRoomId = window.VoicePlugin.getRoom() || detectCurrentRoom();
            try {
                localStream = await navigator.mediaDevices.getUserMedia({
                    audio: {
                        echoCancellation: true,
                        noiseSuppression: true,
                        autoGainControl: true
                    }
                });
                isConnected = true;
                callBtn.classList.add('active');
                callBtn.innerHTML = ICON_HANGUP;
                muteBtn.disabled = false;
                muteBtn.classList.remove('muted');
                muteBtn.innerHTML = ICON_MIC_ON;
                setStatus(`Đang vào phòng: ${currentRoomId}...`);
                socket.emit('join-room', currentRoomId);
            } catch (err) {
                console.error('Lỗi micro:', err);
                setStatus('Không có quyền Micro (cần HTTPS)');
            }
        }

        function stopVoice() {
            if (peerConnection) {
                peerConnection.close();
                peerConnection = null;
            }
            if (localStream) {
                localStream.getTracks().forEach(t => t.stop());
                localStream = null;
            }
            remoteAudio.srcObject = null;
            isConnected = false;
            isMuted = false;
            callBtn.classList.remove('active');
            callBtn.innerHTML = ICON_PHONE;
            muteBtn.disabled = true;
            muteBtn.classList.remove('muted');
            muteBtn.innerHTML = ICON_MIC_ON;
            setStatus('Đã tắt Voice');
            socket.disconnect();
            socket.connect();
        }

        function createPeerConnection() {
            if (peerConnection) peerConnection.close();
            peerConnection = new RTCPeerConnection(rtcConfig);

            if (localStream) {
                localStream.getTracks().forEach(track => {
                    peerConnection.addTrack(track, localStream);
                });
            }

            peerConnection.ontrack = (event) => {
                remoteAudio.srcObject = event.streams[0];
                remoteAudio.play().catch(() => {});
                setStatus('Đang đàm thoại với đối thủ');
            };

            peerConnection.onicecandidate = (event) => {
                if (event.candidate) {
                    socket.emit('webrtc-ice-candidate', {
                        roomId: currentRoomId,
                        candidate: event.candidate
                    });
                }
            };

            peerConnection.onconnectionstatechange = () => {
                if (peerConnection.connectionState === 'disconnected' || peerConnection.connectionState === 'failed') {
                    setStatus('Mất kết nối thoại...');
                }
            };
        }

        callBtn.addEventListener('click', () => {
            if (!isConnected) startVoice();
            else stopVoice();
        });

        muteBtn.addEventListener('click', () => {
            if (!localStream || !isConnected) return;
            isMuted = !isMuted;
            localStream.getAudioTracks().forEach(track => {
                track.enabled = !isMuted;
            });
            muteBtn.classList.toggle('muted', isMuted);
            muteBtn.innerHTML = isMuted ? ICON_MIC_OFF : ICON_MIC_ON;
            setStatus(isMuted ? 'Bạn đang tắt mic' : 'Đang đàm thoại với đối thủ');
        });

        socket.on('waiting-opponent', () => setStatus('Chờ đối thủ bật mic...'));
        socket.on('opponent-joined', () => setStatus('Đối thủ đã vào, đang kết nối...'));
        socket.on('room-full', () => {
            setStatus('Phòng thoại đã đủ 2 người!');
            stopVoice();
        });

        socket.on('ready-to-call', async () => {
            createPeerConnection();
            const offer = await peerConnection.createOffer();
            await peerConnection.setLocalDescription(offer);
            socket.emit('webrtc-offer', { roomId: currentRoomId, offer });
        });

        socket.on('webrtc-offer', async ({ offer }) => {
            if (!localStream) return;
            createPeerConnection();
            await peerConnection.setRemoteDescription(new RTCSessionDescription(offer));
            const answer = await peerConnection.createAnswer();
            await peerConnection.setLocalDescription(answer);
            socket.emit('webrtc-answer', { roomId: currentRoomId, answer });
        });

        socket.on('webrtc-answer', async ({ answer }) => {
            if (peerConnection) {
                await peerConnection.setRemoteDescription(new RTCSessionDescription(answer));
            }
        });

        socket.on('webrtc-ice-candidate', async ({ candidate }) => {
            if (peerConnection && candidate) {
                try {
                    await peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
                } catch (err) {
                    console.error('Lỗi ICE candidate:', err);
                }
            }
        });

        socket.on('opponent-left', () => {
            if (peerConnection) {
                peerConnection.close();
                peerConnection = null;
            }
            remoteAudio.srcObject = null;
            setStatus('Đối thủ đã tắt mic / rời phòng');
        });
    }
})();
