(() => {
  const scriptEl = document.currentScript;
  const API_BASE = (scriptEl?.dataset.apiBase || "").replace(/\/+$/, "");
  const PROVIDER = scriptEl?.dataset.provider || "";
  const VOICE = scriptEl?.dataset.voice || "";
  const RATE = 1;
  const FETCH_TIMEOUT_MS = 18000;

  const audio = new Audio();
  let currentBlobUrl = null;
  let toastTimer = null;

  const ensureToastEl = () => {
    let el = document.getElementById("chess-tts-toast");
    if (el) return el;
    el = document.createElement("div");
    el.id = "chess-tts-toast";
    Object.assign(el.style, {
      position: "fixed",
      right: "16px",
      bottom: "16px",
      zIndex: "99999",
      maxWidth: "360px",
      padding: "10px 14px",
      borderRadius: "8px",
      background: "rgba(15, 23, 42, 0.92)",
      color: "#fff",
      font: "14px/1.4 Arial, sans-serif",
      boxShadow: "0 8px 24px rgba(0,0,0,0.25)",
      opacity: "0",
      transition: "opacity 0.2s ease",
      pointerEvents: "none",
    });
    document.body.appendChild(el);
    return el;
  };

  const buildTtsUrl = (text, provider = PROVIDER, voice = VOICE) => {
    const params = new URLSearchParams({ text });
    if (provider) params.set("provider", provider);
    if (voice) params.set("voice", voice);
    return `${API_BASE}/api/tts?${params.toString()}`;
  };

  const fetchWithTimeout = async (url, timeoutMs) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { method: "GET", signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  };

  const cleanupAudioUrl = () => {
    if (currentBlobUrl) {
      URL.revokeObjectURL(currentBlobUrl);
      currentBlobUrl = null;
    }
  };

  window.showToast = async (message, options = {}) => {
    const text = String(message || "").trim();
    if (!text) return;

    const {
      duration = 3000,
      speak = true,
      provider = PROVIDER,
      voice = VOICE,
    } = options;

    const toastEl = ensureToastEl();
    toastEl.textContent = text;
    toastEl.style.opacity = "1";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.style.opacity = "0";
    }, duration);

    if (!speak) return;

    try {
      const res = await fetchWithTimeout(buildTtsUrl(text, provider, voice), FETCH_TIMEOUT_MS);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blobUrl = URL.createObjectURL(await res.blob());

      audio.pause();
      cleanupAudioUrl();
      currentBlobUrl = blobUrl;

      audio.src = blobUrl;
      audio.playbackRate = RATE;
      audio.onended = cleanupAudioUrl;
      await audio.play();
    } catch {
      if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = "vi-VN";
        utter.rate = RATE;
        window.speechSynthesis.speak(utter);
      }
    }
  };
})();
