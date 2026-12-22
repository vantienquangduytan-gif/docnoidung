(function () {
  if (window.__NEWS_TTS_PLUGIN_LOADED__) return;
  window.__NEWS_TTS_PLUGIN_LOADED__ = true;

  // Tự động xác định URL của server Render từ chính thẻ <script>
  const currentScript = document.currentScript || (function () {
    const scripts = document.getElementsByTagName('script');
    return scripts[scripts.length - 1];
  })();

  const scriptSrc = new URL(currentScript.src);
  const API_BASE = scriptSrc.origin;
  const TARGET_SELECTOR = currentScript.getAttribute('data-selector') || 'article, main, .post-content, .article-content, body';

  let audioUrls = [];
  let currentIndex = 0;
  let isPlaying = false;
  let currentAudio = new Audio();
  let playbackRate = 1.0;

  // Tạo CSS nội tuyến để không xung đột với trang chủ
  const style = document.createElement('style');
  style.textContent = `
    #nts-widget {
      position: fixed;
      right: 20px;
      bottom: 20px;
      z-index: 999999;
      font-family: system-ui, -apple-system, sans-serif;
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 8px;
    }
    #nts-bar {
      display: flex;
      align-items: center;
      gap: 8px;
      background: #111827;
      color: #ffffff;
      padding: 8px 14px;
      border-radius: 999px;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.28);
      border: 1px solid rgba(255, 255, 255, 0.15);
    }
    #nts-bar button {
      background: #2563eb;
      color: #fff;
      border: none;
      border-radius: 999px;
      padding: 6px 14px;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      transition: opacity 0.2s;
    }
    #nts-bar button:hover { opacity: 0.9; }
    #nts-bar button.nts-sec {
      background: #374151;
      padding: 6px 10px;
      font-size: 12px;
    }
    #nts-status {
      font-size: 12px;
      color: #d1d5db;
      max-width: 140px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
  `;
  document.head.appendChild(style);

  // Tạo giao diện điều khiển
  const widget = document.createElement('div');
  widget.id = 'nts-widget';
  widget.innerHTML = `
    <div id="nts-bar">
      <button id="nts-toggle">▶ Nghe tin</button>
      <button id="nts-speed" class="nts-sec" title="Đổi tốc độ đọc">1x</button>
      <button id="nts-stop" class="nts-sec" title="Dừng hẳn" style="display:none;">⏹</button>
      <span id="nts-status" style="display:none;"></span>
    </div>
  `;
  document.body.appendChild(widget);

  const btnToggle = document.getElementById('nts-toggle');
  const btnSpeed = document.getElementById('nts-speed');
  const btnStop = document.getElementById('nts-stop');
  const statusEl = document.getElementById('nts-status');

  // Hàm trích xuất văn bản sạch từ bài báo
  function extractContent() {
    const selectedText = window.getSelection().toString().trim();
    if (selectedText.length > 10) return selectedText;

    const el = document.querySelector(TARGET_SELECTOR) || document.body;
    const clone = el.cloneNode(true);
    clone.querySelectorAll('script, style, nav, footer, header, #nts-widget, button, iframe, noscript').forEach(n => n.remove());
    return (clone.innerText || clone.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function setUIPlaying(playing, label) {
    isPlaying = playing;
    btnToggle.textContent = playing ? '⏸ Tạm dừng' : '▶ Nghe tin';
    btnStop.style.display = (playing || audioUrls.length > 0) ? 'inline-block' : 'none';
    if (label) {
      statusEl.style.display = 'inline-block';
      statusEl.textContent = label;
    } else if (!playing && audioUrls.length === 0) {
      statusEl.style.display = 'none';
    }
  }

  function playCurrentChunk() {
    if (currentIndex >= audioUrls.length) {
      stopPlayback();
      return;
    }

    currentAudio.src = audioUrls[currentIndex];
    currentAudio.playbackRate = playbackRate;
    setUIPlaying(true, `Đoạn ${currentIndex + 1}/${audioUrls.length}`);

    currentAudio.play().catch((err) => {
      console.error('Lỗi phát audio:', err);
      setUIPlaying(false, 'Lỗi phát âm');
    });
  }

  currentAudio.addEventListener('ended', () => {
    if (!isPlaying) return;
    currentIndex++;
    playCurrentChunk();
  });

  currentAudio.addEventListener('error', () => {
    if (!isPlaying) return;
    currentIndex++;
    playCurrentChunk();
  });

  function stopPlayback() {
    currentAudio.pause();
    currentAudio.currentTime = 0;
    audioUrls = [];
    currentIndex = 0;
    setUIPlaying(false, '');
  }

  btnToggle.addEventListener('click', async () => {
    if (isPlaying) {
      currentAudio.pause();
      setUIPlaying(false, 'Đã tạm dừng');
      return;
    }

    if (audioUrls.length > 0 && currentIndex < audioUrls.length) {
      currentAudio.playbackRate = playbackRate;
      currentAudio.play();
      setUIPlaying(true, `Đoạn ${currentIndex + 1}/${audioUrls.length}`);
      return;
    }

    const text = extractContent();
    if (!text) {
      alert('Không tìm thấy nội dung văn bản để đọc.');
      return;
    }

    btnToggle.textContent = 'Đang tải...';
    try {
      const res = await fetch(`${API_BASE}/api/prepare`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text })
      });
      const data = await res.json();
      if (!data.audioUrls || !data.audioUrls.length) {
        throw new Error('Không tạo được dữ liệu âm thanh');
      }
      audioUrls = data.audioUrls;
      currentIndex = 0;
      playCurrentChunk();
    } catch (err) {
      console.error(err);
      setUIPlaying(false, 'Lỗi kết nối API');
    }
  });

  btnStop.addEventListener('click', stopPlayback);

  btnSpeed.addEventListener('click', () => {
    const speeds = [1.0, 1.25, 1.5, 0.85];
    const nextIdx = (speeds.indexOf(playbackRate) + 1) % speeds.length;
    playbackRate = speeds[nextIdx];
    btnSpeed.textContent = `${playbackRate}x`;
    currentAudio.playbackRate = playbackRate;
  });
})();
