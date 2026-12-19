(function () {
  const MEDIA_SOURCES = {
    pistol: {
      video: ["pistol.mp4", "pistol_2.mp4"],
      audio: ["pistol.mp3", "pistol_2.mp3"],
      flipX: false,
      spinOnThrow: false,
      holdThresholdMs: 4000,
      infiniteOnHold: false
    },
    ak47: {
      video: ["ak47.mp4", "ak47_2.mp4"],
      audio: ["ak47.mp3", "ak47_2.mp3"],
      flipX: true,
      spinOnThrow: false,
      holdThresholdMs: 4000,
      infiniteOnHold: true
    },
    cat: {
      video: ["oiia.mp4", "oiia_2.mp4"],
      audio: ["oiia.mp3", "oiia.mp3.mp3"],
      flipX: false,
      spinOnThrow: false,
      holdThresholdMs: 0,
      infiniteOnHold: false
    },
    happy_cat: {
      video: [
        "happy.mp4",
        "Happy Happy Happy Cat Green Screen 🐱 (viral meme cat dancing) #memes #memetemplate.mp4"
      ],
      audio: [
        "happy.mp3",
        "Happy Happy Happy Cat Green Screen 🐱 (viral meme cat dancing) #memes #memetemplate.mp3"
      ],
      flipX: false,
      spinOnThrow: false,
      holdThresholdMs: 0,
      infiniteOnHold: false
    }
  };

  const AudioCtxClass =
    typeof window !== "undefined" ? window.AudioContext || window.webkitAudioContext : null;
  let audioCtx = null;

  const audioBaseCache = {};
  const videoCache = {};

  const holdState = {
    pistol: { firingStart: 0, lastShot: 0, audio: null, unlocked4s: false, stopTimer: null, synthInterval: null },
    ak47: { firingStart: 0, lastShot: 0, audio: null, unlocked4s: false, stopTimer: null, synthInterval: null }
  };

  const activeCatAudios = { cat: null, happy_cat: null };

  function ensureAudioCtx() {
    if (!AudioCtxClass) return null;
    if (!audioCtx) audioCtx = new AudioCtxClass();
    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playEmbeddedGunShot(key, volumeScale = 1) {
    const ctx = ensureAudioCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const isAk = key === "ak47";
    const dur = isAk ? 0.095 : 0.08;
    const sampleCount = Math.floor(ctx.sampleRate * dur);

    const noiseBuffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const ch = noiseBuffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      const t = i / sampleCount;
      ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, isAk ? 1.8 : 2.3);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(isAk ? 860 : 1450, now);
    filter.Q.setValueAtTime(isAk ? 0.85 : 1.05, now);

    const punchOsc = ctx.createOscillator();
    punchOsc.type = isAk ? "sawtooth" : "triangle";
    punchOsc.frequency.setValueAtTime(isAk ? 150 : 230, now);
    punchOsc.frequency.exponentialRampToValueAtTime(42, now + dur);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime((isAk ? 0.42 : 0.34) * volumeScale, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter);
    filter.connect(gain);
    punchOsc.connect(gain);
    gain.connect(ctx.destination);

    noise.start(now);
    punchOsc.start(now);
    punchOsc.stop(now + dur);
  }

  function loadWorkingAudio(key, cb) {
    if (audioBaseCache[key] && audioBaseCache[key].readySrc) {
      cb(audioBaseCache[key].readySrc);
      return;
    }

    const list = (MEDIA_SOURCES[key] && MEDIA_SOURCES[key].audio) || [];
    if (!audioBaseCache[key]) {
      audioBaseCache[key] = { callbacks: [], readySrc: null, trying: false, failed: false };
    }
    const entry = audioBaseCache[key];
    if (entry.failed) { cb(null); return; }
    entry.callbacks.push(cb);
    if (entry.trying) return;
    entry.trying = true;

    let idx = 0;
    function tryNext() {
      if (idx >= list.length) {
        entry.trying = false;
        entry.failed = true;
        entry.callbacks.splice(0).forEach((fn) => fn(null));
        return;
      }
      const src = list[idx++];
      const probe = new Audio();
      probe.preload = "auto";
      probe.oncanplaythrough = () => {
        if (entry.readySrc) return;
        entry.readySrc = src;
        entry.trying = false;
        entry.callbacks.splice(0).forEach((fn) => fn(src));
      };
      probe.onerror = tryNext;
      probe.src = encodeURI(src);
      probe.load();
    }
    tryNext();
  }

  function stopGunHoldAudio(key) {
    const st = holdState[key];
    if (!st) return;
    if (st.stopTimer) { clearTimeout(st.stopTimer); st.stopTimer = null; }
    if (st.synthInterval) { clearInterval(st.synthInterval); st.synthInterval = null; }
    if (st.audio) {
      try { st.audio.loop = false; st.audio.pause(); st.audio.currentTime = 0; } catch {}
    }
    st.firingStart = 0;
    st.unlocked4s = false;
  }

  function stopOtherCatAudio(keepKey) {
    Object.keys(activeCatAudios).forEach((k) => {
      if (k === keepKey) return;
      const a = activeCatAudios[k];
      if (a) {
        try { a.pause(); a.currentTime = 0; } catch {}
        activeCatAudios[k] = null;
      }
    });
  }

  function playCatFullAudio(key) {
    stopOtherCatAudio(key);
    const current = activeCatAudios[key];
    if (current && !current.paused) return;

    loadWorkingAudio(key, (src) => {
      if (activeCatAudios[key] && !activeCatAudios[key].paused) return;
      if (!src) return;
      const a = new Audio(encodeURI(src));
      a.volume = 0.95;
      activeCatAudios[key] = a;
      a.onended = () => { if (activeCatAudios[key] === a) activeCatAudios[key] = null; };
      a.play().catch(() => {});
    });
  }

  function startHoldSound(key, cfg, st) {
    const stepMs = key === "ak47" ? 115 : 220;
    playEmbeddedGunShot(key, 1.15);
    if (cfg.infiniteOnHold && !st.synthInterval) {
      st.synthInterval = setInterval(() => playEmbeddedGunShot(key, 1.15), stepMs);
    }

    loadWorkingAudio(key, (src) => {
      if (!st.unlocked4s || !src) return;
      if (!st.audio) {
        st.audio = new Audio(encodeURI(src));
        st.audio.volume = 0.85;
      }
      st.audio.loop = !!cfg.infiniteOnHold;
      st.audio.currentTime = 0;
      st.audio.play().catch(() => {});
    });
  }

  function handleGunFire(key) {
    ensureAudioCtx();
    const cfg = MEDIA_SOURCES[key];
    const st = holdState[key];
    if (!cfg || !st) return;

    const otherKey = key === "pistol" ? "ak47" : "pistol";
    stopGunHoldAudio(otherKey);

    const now = Date.now();
    if (!st.firingStart || now - st.lastShot > 450) {
      st.firingStart = now;
      st.unlocked4s = false;
    }
    st.lastShot = now;
    playEmbeddedGunShot(key, 0.35);

    if (now - st.firingStart >= cfg.holdThresholdMs && !st.unlocked4s) {
      st.unlocked4s = true;
      startHoldSound(key, cfg, st);
    }

    if (st.stopTimer) clearTimeout(st.stopTimer);
    st.stopTimer = setTimeout(() => stopGunHoldAudio(key), 520);
  }

  function createKeyedVideo(key) {
    if (videoCache[key]) return videoCache[key];
    const list = (MEDIA_SOURCES[key] && MEDIA_SOURCES[key].video) || [];
    const vid = document.createElement("video");
    vid.preload = "auto";
    vid.playsInline = true;
    vid.muted = true;
    vid.loop = true;
    vid.style.display = "none";

    const off = document.createElement("canvas");
    off.width = 240;
    off.height = 180;
    const octx = off.getContext("2d", { willReadFrequently: true });

    const entry = {
      key, video: vid, canvas: off, ctx: octx, ready: false,
      lastKeyTime: 0, snapshotCanvas: null,
      bounds: { minX: 0, minY: 0, maxX: off.width, maxY: off.height, valid: false }
    };

    let idx = 0;
    function tryNext() {
      if (idx >= list.length) return;
      vid.src = encodeURI(list[idx++]);
      vid.load();
    }

    function captureSnapshot() {
      if (vid.readyState < 2) return;
      entry.ready = true;
      removeGreenScreenFrame(entry, true);
      if (!entry.snapshotCanvas) {
        const snap = document.createElement("canvas");
        snap.width = off.width;
        snap.height = off.height;
        snap.getContext("2d").drawImage(off, 0, 0);
        entry.snapshotCanvas = snap;
      }
    }

    vid.addEventListener("loadeddata", captureSnapshot);
    vid.addEventListener("canplay", captureSnapshot);
    vid.addEventListener("seeked", captureSnapshot);
    vid.addEventListener("error", tryNext);
    tryNext();

    document.body.appendChild(vid);
    videoCache[key] = entry;
    return entry;
  }

  function removeGreenScreenFrame(entry, force = false) {
    const now = performance.now();
    if (!force && now - entry.lastKeyTime < 75) return;
    entry.lastKeyTime = now;

    const { video, canvas, ctx } = entry;
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const vw = video.videoWidth || w;
    const vh = video.videoHeight || h;
    const scale = Math.min(w / vw, h / vh);
    const dw = vw * scale, dh = vh * scale;
    ctx.drawImage(video, (w - dw) / 2, (h - dh) / 2, dw, dh);

    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    let minX = w, minY = h, maxX = 0, maxY = 0, found = 0;

    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      if (g > 72 && g - r > 20 && g - b > 20) {
        d[i + 3] = 0;
      } else if (g > 58 && g - r > 10 && g - b > 10) {
        d[i + 1] = Math.min(r, b);
        d[i + 3] = Math.round(d[i + 3] * 0.3);
      } else if (d[i + 3] > 20) {
        const px = (i / 4) % w, py = Math.floor(i / 4 / w);
        found++;
        if (px < minX) minX = px;
        if (py < minY) minY = py;
        if (px > maxX) maxX = px;
        if (py > maxY) maxY = py;
      }
    }

    ctx.putImageData(img, 0, 0);
    if (found > 20 && maxX > minX && maxY > minY) {
      entry.bounds = {
        minX: Math.max(0, minX - 12), minY: Math.max(0, minY - 12),
        maxX: Math.min(w, maxX + 12), maxY: Math.min(h, maxY + 12), valid: true
      };
    }
  }

  function stopCatMedia(videoEl) {
    stopGunHoldAudio("pistol");
    stopGunHoldAudio("ak47");
    stopOtherCatAudio(null);

    const legacyAudio = document.getElementById("oiiaAudio");
    if (legacyAudio) { try { legacyAudio.pause(); legacyAudio.currentTime = 0; } catch {} }
    Object.keys(videoCache).forEach((k) => {
      const entry = videoCache[k];
      if (entry && entry.video) { try { entry.video.pause(); entry.video.currentTime = 0; } catch {} }
    });
    if (videoEl) { try { videoEl.pause(); videoEl.currentTime = 0; } catch {} }
  }

  function triggerWeaponMedia(weapon) {
    if (!weapon) return;
    const key = weapon.mediaKey || (weapon.isCatWeapon ? "cat" : "pistol");
    if (key === "cat" || key === "happy_cat") {
      stopGunHoldAudio("pistol");
      stopGunHoldAudio("ak47");
      playCatFullAudio(key);
      const entry = createKeyedVideo(key);
      if (entry && entry.ready && entry.video.paused) entry.video.play().catch(() => {});
      return;
    }
    handleGunFire(key);
  }

  function drawFallbackWeapon(ctx, key, size) {
    if (key === "happy_cat") {
      ctx.fillStyle = "#fef08a"; ctx.strokeStyle = "#f97316"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, size * 0.34, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#0f172a";
      ctx.beginPath(); ctx.arc(-size * 0.11, -size * 0.05, 3.2, 0, Math.PI * 2); ctx.arc(size * 0.11, -size * 0.05, 3.2, 0, Math.PI * 2); ctx.fill();
      return;
    }
    if (key === "cat") {
      ctx.fillStyle = "#1e293b"; ctx.strokeStyle = "#7cff6b"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, size * 0.34, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      return;
    }
    if (key === "ak47") {
      ctx.fillStyle = "#854d0e"; ctx.fillRect(-size * 0.45, -4, size * 0.25, 11);
      ctx.fillStyle = "#334155"; ctx.fillRect(-size * 0.22, -7, size * 0.56, 13);
      return;
    }
    ctx.fillStyle = "#475569"; ctx.fillRect(-size * 0.28, -9, size * 0.62, 14);
  }

  function drawKeyedWeaponSprite(ctx, weapon, x, y, size, angleOrSpin = 0, isSpin = false) {
    const key = weapon.mediaKey || (weapon.isCatWeapon ? "cat" : "pistol");
    const cfg = MEDIA_SOURCES[key] || {};
    const entry = createKeyedVideo(key);
    const allowSpin = isSpin && (weapon.spinOnThrow !== false) && cfg.spinOnThrow !== false;
    const shouldFlipX = !allowSpin && !!cfg.flipX;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(allowSpin ? angleOrSpin : 0);
    if (shouldFlipX) ctx.scale(-1, 1);

    if ((key === "cat" || key === "happy_cat") && entry && entry.ready && entry.video.readyState >= 2) {
      removeGreenScreenFrame(entry, false);
      const cw = entry.canvas.width, ch = entry.canvas.height;
      const boost = isSpin ? 1.25 : 1.48;
      const scale = Math.min((size * boost) / cw, (size * boost) / ch);
      ctx.drawImage(entry.canvas, 0, 0, cw, ch, (-cw * scale) / 2, (-ch * scale) / 2, cw * scale, ch * scale);
      ctx.restore();
      return;
    }

    if (entry && entry.snapshotCanvas) {
      const snap = entry.snapshotCanvas;
      const b = entry.bounds;
      const sx = b && b.valid ? b.minX : 0, sy = b && b.valid ? b.minY : 0;
      const sw = b && b.valid ? b.maxX - b.minX : snap.width;
      const sh = b && b.valid ? b.maxY - b.minY : snap.height;
      const scale = Math.min(size / sw, size / sh);
      ctx.drawImage(snap, sx, sy, sw, sh, (-sw * scale) / 2, (-sh * scale) / 2, sw * scale, sh * scale);
      ctx.restore();
      return;
    }

    drawFallbackWeapon(ctx, key, size);
    ctx.restore();
  }

  function renderThumbnailToCanvas(canvas, weapon) {
    if (!canvas || !weapon) return;
    const tctx = canvas.getContext("2d");
    const key = weapon.mediaKey || (weapon.isCatWeapon ? "cat" : "pistol");
    const entry = createKeyedVideo(key);

    tctx.clearRect(0, 0, canvas.width, canvas.height);
    tctx.fillStyle = "rgba(15, 23, 42, 0.9)";
    tctx.fillRect(0, 0, canvas.width, canvas.height);

    const snap = entry && entry.snapshotCanvas;
    if (snap && snap.width > 0 && snap.height > 0) {
      const scale = Math.min((canvas.width - 10) / snap.width, (canvas.height - 8) / snap.height);
      tctx.save();
      tctx.translate(canvas.width / 2, canvas.height / 2);
      if (MEDIA_SOURCES[key] && MEDIA_SOURCES[key].flipX) tctx.scale(-1, 1);
      tctx.drawImage(snap, (-snap.width * scale) / 2, (-snap.height * scale) / 2, snap.width * scale, snap.height * scale);
      tctx.restore();
    } else {
      tctx.save();
      tctx.translate(canvas.width / 2, canvas.height / 2);
      drawFallbackWeapon(tctx, key, 64);
      tctx.restore();
    }

    if (entry && entry.video && !entry.snapshotCanvas) {
      entry.video.addEventListener("loadeddata", () => renderThumbnailToCanvas(canvas, weapon), { once: true });
    }
  }

  const GAME_WEAPONS = [
    {
      id: "pistol_chroma", name: "مسدس كروما (Pistol VFX)", mediaKey: "pistol",
      isCatWeapon: false, spinOnThrow: false, price: 0, owned: true,
      cooldown: 150, maxAmmo: 24, bulletSpeed: 22, spriteSize: 132,
      bodyColor: "#f3c64f", accentColor: "#38bdf8", flashOuter: "#ff9f1c",
      flashCore: "#fff3b0", flashSize: 34, soulColor: "#fde047",
      effectLabel: "حجم طبيعي + صوت مدمج (4 ثوانٍ)"
    },
    {
      id: "ak47_chroma", name: "رشاش AK47 كروما", mediaKey: "ak47",
      isCatWeapon: false, spinOnThrow: false, price: 45, owned: false,
      cooldown: 120, maxAmmo: 36, bulletSpeed: 26, spriteSize: 158,
      bodyColor: "#b45309", accentColor: "#f59e0b", flashOuter: "#ff6b00",
      flashCore: "#fff07c", flashSize: 42, soulColor: "#fdba74",
      effectLabel: "حجم طبيعي + صوت لانهائي (4 ثوانٍ)"
    },
    {
      id: "cat_oiia_pro", name: "القطة OIIAOIIA", mediaKey: "cat",
      isCatWeapon: true, spinOnThrow: false, price: 0, owned: true,
      cooldown: 220, maxAmmo: 24, bulletSpeed: 13, catSize: 118, spriteSize: 148,
      bodyColor: "#7cff6b", accentColor: "#ffd166", flashOuter: "#7cff6b",
      flashCore: "#ffd166", flashSize: 48, soulColor: "#bbf7d0",
      effectLabel: "حجم طبيعي ثابت + صوت OIIAOIIA"
    },
    {
      id: "cat_happy_pro", name: "القطة السعيدة (Happy Cat) 🐱", mediaKey: "happy_cat",
      isCatWeapon: true, spinOnThrow: false, price: 60, owned: false,
      cooldown: 210, maxAmmo: 28, bulletSpeed: 14, catSize: 122, spriteSize: 152,
      bodyColor: "#fef08a", accentColor: "#f97316", flashOuter: "#f97316",
      flashCore: "#fef08a", flashSize: 48, soulColor: "#fed7aa",
      effectLabel: "حجم طبيعي ثابت + صوت Happy Cat"
    }
  ];

  Object.keys(MEDIA_SOURCES).forEach((k) => { createKeyedVideo(k); loadWorkingAudio(k, () => {}); });

  window.GameWeaponsAudio = {
    weapons: GAME_WEAPONS,
    triggerWeaponMedia,
    drawKeyedWeaponSprite,
    renderThumbnailToCanvas,
    stopCatMedia
  };
})();
