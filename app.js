(function () {
  'use strict';

  /* ================= 元素 ================= */
  const intro = document.getElementById('intro');
  const startBtn = document.getElementById('startBtn');
  const bgm = document.getElementById('bgm');
  const musicBtn = document.getElementById('musicBtn');
  const musicIcon = document.getElementById('musicIcon');
  const canvas = document.getElementById('fx');
  const ctx = canvas.getContext('2d');

  /* ================= 状态 ================= */
  let W = 0, H = 0, DPR = 1;
  let particles = [];
  let stars = [];
  let sprites = [];
  let glowSprite = null;
  let mode = 'heart';
  let running = false;
  let N = 1600;
  let time0 = 0;

  /* ================= 小工具 ================= */
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];

  function pointInPoly(x, y, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i].x, yi = poly[i].y;
      const xj = poly[j].x, yj = poly[j].y;
      if (((yi > y) !== (yj > y)) &&
          (x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)) {
        inside = !inside;
      }
    }
    return inside;
  }

  function sampleN(pts, n) {
    if (pts.length <= n) return pts.slice();
    const copy = pts.slice();
    for (let i = 0; i < n; i++) {
      const j = i + ((Math.random() * (copy.length - i)) | 0);
      const tmp = copy[i]; copy[i] = copy[j]; copy[j] = tmp;
    }
    return copy.slice(0, n);
  }

  function fitPoints(pts, maxW, maxH, cx, cy) {
    let minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9;
    for (const p of pts) {
      if (p.x < minx) minx = p.x;
      if (p.x > maxx) maxx = p.x;
      if (p.y < miny) miny = p.y;
      if (p.y > maxy) maxy = p.y;
    }
    const w = Math.max(1, maxx - minx);
    const h = Math.max(1, maxy - miny);
    const s = Math.min(maxW / w, maxH / h);
    const ox = cx - ((minx + maxx) / 2) * s;
    const oy = cy - ((miny + maxy) / 2) * s;
    return pts.map((p) => ({ x: p.x * s + ox, y: p.y * s + oy }));
  }

  /* ================= 精灵 / 光晕 ================= */
  function makeSprite(rgb) {
    const s = 64;
    const c = document.createElement('canvas');
    c.width = s; c.height = s;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grad.addColorStop(0.00, 'rgba(' + rgb + ',1)');
    grad.addColorStop(0.22, 'rgba(' + rgb + ',0.70)');
    grad.addColorStop(0.55, 'rgba(' + rgb + ',0.15)');
    grad.addColorStop(1.00, 'rgba(' + rgb + ',0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
    return c;
  }

  const COLOR_DEFS = [
    { rgb: '255,208,120', w: 0.38 },
    { rgb: '255,168,205', w: 0.34 },
    { rgb: '255,242,214', w: 0.28 }
  ];

  function buildSprites() {
    sprites = COLOR_DEFS.map((c) => ({ sprite: makeSprite(c.rgb), w: c.w }));
  }

  function pickSprite() {
    const r = Math.random();
    let acc = 0;
    for (const s of sprites) { acc += s.w; if (r <= acc) return s.sprite; }
    return sprites[sprites.length - 1].sprite;
  }

  function buildGlow() {
    const s = 512;
    const c = document.createElement('canvas');
    c.width = s; c.height = s;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grad.addColorStop(0.00, 'rgba(255,175,150,0.55)');
    grad.addColorStop(0.40, 'rgba(255,130,175,0.20)');
    grad.addColorStop(1.00, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
    glowSprite = c;
  }

  /* ================= 尺寸 ================= */
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth || window.innerWidth;
    H = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.max(1, Math.round(W * DPR));
    canvas.height = Math.max(1, Math.round(H * DPR));
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.imageSmoothingEnabled = true;
    buildSprites();
    buildGlow();
    buildStars();
    if (running) setTargets(mode);
  }

  function buildStars() {
    stars = [];
    let count = Math.round((W * H) / 9000);
    count = Math.max(60, Math.min(170, count));
    for (let i = 0; i < count; i++) {
      stars.push({
        x: Math.random() * W,
        y: Math.random() * H * 0.92,
        s: Math.random() < 0.8 ? 1 : 2,
        a: rand(0.12, 0.55),
        sp: rand(0.3, 1.5),
        ph: rand(0, Math.PI * 2)
      });
    }
  }

  /* ================= 目标形状 ================= */
  function heartTargets(n) {
    const steps = 220;
    const poly = [];
    for (let i = 0; i < steps; i++) {
      const t = (i / steps) * Math.PI * 2;
      const x = 16 * Math.pow(Math.sin(t), 3);
      const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      poly.push({ x: x, y: -y });
    }
    let minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9;
    for (const p of poly) {
      if (p.x < minx) minx = p.x;
      if (p.x > maxx) maxx = p.x;
      if (p.y < miny) miny = p.y;
      if (p.y > maxy) maxy = p.y;
    }

    const pts = [];
    const nOut = Math.round(n * 0.62);
    for (let k = 0; k < nOut; k++) {
      const idx = (Math.random() * poly.length) | 0;
      const a = poly[idx];
      const b = poly[(idx + 1) % poly.length];
      const f = Math.random();
      pts.push({
        x: a.x + (b.x - a.x) * f + rand(-0.5, 0.5),
        y: a.y + (b.y - a.y) * f + rand(-0.5, 0.5)
      });
    }

    let guard = 0;
    while (pts.length < n && guard < n * 150) {
      guard++;
      const px = rand(minx, maxx);
      const py = rand(miny, maxy);
      if (pointInPoly(px, py, poly)) pts.push({ x: px, y: py });
    }
    while (pts.length < n) {
      const rp = poly[(Math.random() * poly.length) | 0];
      pts.push({ x: rp.x + rand(-0.4, 0.4), y: rp.y + rand(-0.4, 0.4) });
    }

    return fitPoints(
      pts,
      Math.min(W * 0.82, H * 0.95),
      Math.min(H * 0.42, W * 0.70),
      W / 2,
      H * 0.47
    );
  }

  function textTargets(n) {
    const text = '生日快乐宝宝';
    const fs = 200;
    const off = document.createElement('canvas');
    const probe = off.getContext('2d');
    const font = '700 ' + fs + 'px "PingFang SC","Microsoft YaHei","Noto Sans SC","Noto Serif SC",sans-serif';
    probe.font = font;
    const tw = Math.ceil(probe.measureText(text).width);
    off.width = tw + 140;
    off.height = Math.ceil(fs * 1.5) + 140;

    const c = off.getContext('2d');
    c.font = font;
    c.fillStyle = '#fff';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, off.width / 2, off.height / 2);

    const data = c.getImageData(0, 0, off.width, off.height).data;
    const raw = [];
    const stride = 2;
    for (let y = 0; y < off.height; y += stride) {
      for (let x = 0; x < off.width; x += stride) {
        if (data[(y * off.width + x) * 4 + 3] > 140) raw.push({ x: x, y: y });
      }
    }

    const fitted = fitPoints(raw, W * 0.92, H * 0.36, W / 2, H * 0.45);
    const chosen = sampleN(fitted, n);
    while (chosen.length < n) {
      const b = chosen[(Math.random() * chosen.length) | 0];
      chosen.push({ x: b.x + rand(-1.2, 1.2), y: b.y + rand(-1.2, 1.2) });
    }
    return chosen;
  }

  function setTargets(m) {
    const targets = (m === 'heart') ? heartTargets(N) : textTargets(N);
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const t = targets[i % targets.length];
      p.tx = t.x + rand(-0.7, 0.7);
      p.ty = t.y + rand(-0.7, 0.7);
    }
  }

  /* ================= 粒子 ================= */
  function makeParticles() {
    particles = [];
    for (let i = 0; i < N; i++) {
      particles.push({
        x: rand(0, W),
        y: rand(0, H),
        tx: W / 2,
        ty: H / 2,
        ease: rand(0.035, 0.08),
        r: rand(2.6, 5.4),
        a: rand(0.45, 0.92),
        wob: rand(0.4, 1.7),
        wf: rand(0.5, 1.8),
        wp: rand(0, Math.PI * 2),
        sprite: pickSprite()
      });
    }
  }

  /* ================= 主循环 ================= */
  let lastTs = 0;

  function loop(ts) {
    requestAnimationFrame(loop);
    if (!running) return;
    if (!time0) time0 = ts;
    const t = (ts - time0) / 1000;

    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';

    const cx = W / 2;
    const cy = (mode === 'heart') ? H * 0.47 : H * 0.45;

    /* 中心光晕 */
    const R = Math.min(W, H) * 0.78;
    const glowA = 0.32 + 0.22 * Math.sin(t * 1.6);
    ctx.globalAlpha = glowA;
    ctx.drawImage(glowSprite, cx - R, cy - R, R * 2, R * 2);
    ctx.globalAlpha = 1;

    /* 星点 */
    ctx.fillStyle = '#fff';
    for (const st of stars) {
      const tw = 0.3 + 0.7 * Math.abs(Math.sin(t * st.sp + st.ph));
      ctx.globalAlpha = st.a * tw;
      ctx.fillRect(st.x, st.y, st.s, st.s);
    }
    ctx.globalAlpha = 1;

    /* 心跳式缩放（仅爱心阶段） */
    ctx.save();
    if (mode === 'heart') {
      const sc = 1 + 0.022 * Math.sin(t * 2.2);
      const rot = 0.018 * Math.sin(t * 0.7);
      ctx.translate(W / 2, H * 0.47);
      ctx.rotate(rot);
      ctx.scale(sc, sc);
      ctx.translate(-W / 2, -H * 0.47);
    }

    for (const p of particles) {
      p.x += (p.tx - p.x) * p.ease;
      p.y += (p.ty - p.y) * p.ease;
      const ox = Math.sin(t * p.wf + p.wp) * p.wob;
      const oy = Math.cos(t * p.wf * 0.9 + p.wp) * p.wob;
      ctx.globalAlpha = p.a;
      const r = p.r;
      ctx.drawImage(p.sprite, p.x + ox - r, p.y + oy - r, r * 2, r * 2);
    }
    ctx.restore();

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    lastTs = ts;
  }

  /* ================= 音频 ================= */
  function fadeAudio(target, ms) {
    const startV = bgm.volume;
    const t0 = performance.now();
    function step(now) {
      const k = Math.min(1, (now - t0) / ms);
      bgm.volume = Math.max(0, Math.min(1, startV + (target - startV) * k));
      if (k < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function syncMusicUI() {
    const playing = !bgm.paused && !bgm.ended;
    musicBtn.classList.toggle('is-muted', !playing);
    musicBtn.classList.toggle('spinning', playing);
    musicBtn.setAttribute('aria-pressed', playing ? 'true' : 'false');
    musicIcon.textContent = playing ? '♪' : '♪';
  }

  function tryPlay() {
    const p = bgm.play();
    if (p && typeof p.then === 'function') {
      p.then(() => fadeAudio(0.6, 2200)).catch(() => { /* 被浏览器拦截 */ });
    } else {
      fadeAudio(0.6, 2200);
    }
  }

  /* ================= 开场 ================= */
  function start() {
    if (running) return;
    running = true;
    time0 = 0;

    document.body.classList.remove('no-scroll');
    document.body.classList.add('started');
    intro.classList.add('hide');

    tryPlay();

    makeParticles();
    setTargets('heart');
    requestAnimationFrame(loop);

    setTimeout(() => { mode = 'text'; setTargets('text'); }, 3200);
    setTimeout(() => { document.body.classList.add('revealed'); }, 4700);
  }

  /* ================= 倒计时 ================= */
  function updateCountdown() {
    const now = new Date();
    const y = now.getFullYear();
    const cdLabel = document.getElementById('cdLabel');
    const cdDays = document.getElementById('cdDays');
    const cdUnit = document.getElementById('cdUnit');
    const section = document.querySelector('.countdown');
    if (!cdDays) return;

    let target = new Date(y, 11, 7);
    const today = new Date(y, now.getMonth(), now.getDate());
    let days = Math.round((target - today) / 86400000);
    if (days < 0) {
      target = new Date(y + 1, 11, 7);
      days = Math.round((target - today) / 86400000);
    }

    if (days === 0) {
      cdLabel.textContent = '今天，就是你的生日 🎂';
      cdDays.textContent = '0';
      cdUnit.textContent = '天';
      section && section.classList.add('cd-today');
    } else {
      cdLabel.textContent = '距离 12 月 7 日 · 你的生日';
      cdDays.textContent = days;
      cdUnit.textContent = '天';
      section && section.classList.remove('cd-today');
    }
  }

  /* ================= 滚动出现 ================= */
  function setupReveal() {
    if (!('IntersectionObserver' in window)) {
      document.querySelectorAll('.reveal').forEach((el) => el.classList.add('in'));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add('in');
          io.unobserve(e.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
    document.querySelectorAll('.reveal').forEach((el) => io.observe(el));
  }

  /* ================= 照片区弹幕 / 留言 ================= */
  const DM_PRESET = [
    '好幸福啊', '有你在真好', '要一直一直在一起', '你笑起来真好看',
    '今天的主角最漂亮', '想和你过很多个生日', '爱你不止今天', '宝贝生日快乐'
  ];
  const DM_KEY = 'birthday_danmaku_v1';

  function getSavedDm() {
    try {
      const a = JSON.parse(localStorage.getItem(DM_KEY) || '[]');
      return Array.isArray(a) ? a.filter(function (x) { return typeof x === 'string'; }) : [];
    } catch (e) { return []; }
  }

  function saveDm(text) {
    try {
      const a = getSavedDm();
      if (a.indexOf(text) === -1) a.push(text);
      while (a.length > 20) a.shift();
      localStorage.setItem(DM_KEY, JSON.stringify(a));
    } catch (e) { /* ignore */ }
  }

  function initDanmaku() {
    const layer = document.getElementById('danmakuLayer');
    if (!layer) return;
    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let lane = 0;
    const LANES = 6;

    function spawn(text) {
      const el = document.createElement('span');
      el.className = 'dm';
      el.textContent = text;
      el.style.top = (8 + (lane % LANES) * 13) + '%';
      lane++;
      const cw = layer.clientWidth || 320;
      el.style.transform = 'translateX(' + cw + 'px)';
      layer.appendChild(el);
      const w = el.offsetWidth || 80;
      const duration = 9000 + Math.min(5000, w * 12);
      const anim = el.animate(
        [{ transform: 'translateX(' + cw + 'px)' }, { transform: 'translateX(' + (-w - 24) + 'px)' }],
        { duration: duration, easing: 'linear' }
      );
      anim.onfinish = function () { if (el.parentNode) el.remove(); };
    }

    window.__dmSpawn = spawn;
    if (reduced) return;

    const gal = document.querySelector('.gallery');
    let timer = null;
    function startLoop() {
      if (timer) return;
      spawn(getSavedDm()[0] || DM_PRESET[0]);
      timer = setInterval(function () {
        const pool = getSavedDm().concat(DM_PRESET);
        spawn(pool[Math.floor(Math.random() * pool.length)]);
      }, 2700);
    }

    if (gal && 'IntersectionObserver' in window) {
      const io = new IntersectionObserver(function (es) {
        if (es[0].isIntersecting) { io.disconnect(); startLoop(); }
      }, { threshold: 0.15 });
      io.observe(gal);
    } else {
      startLoop();
    }
  }

  function initDanmakuInput() {
    const input = document.getElementById('dmInput');
    const btn = document.getElementById('dmSend');
    const hint = document.getElementById('dmHint');
    if (!input || !btn) return;

    function send() {
      const v = (input.value || '').trim();
      if (!v) return;
      saveDm(v);
      if (window.__dmSpawn) window.__dmSpawn(v);
      input.value = '';
      if (hint) hint.textContent = '收到啦，已经飘过去啦 ♡';
    }
    btn.addEventListener('click', send);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') send();
    });
  }

  /* ================= 初始化 ================= */
  function debounce(fn, ms) {
    let t = null;
    return function () {
      clearTimeout(t);
      t = setTimeout(fn, ms);
    };
  }

  function init() {
    N = window.innerWidth < 560 ? 1400 : 2000;
    resize();
    updateCountdown();
    setupReveal();
    initDanmaku();
    initDanmakuInput();

    startBtn.addEventListener('click', start);

    musicBtn.addEventListener('click', () => {
      if (bgm.paused) {
        bgm.play().catch(() => {});
      } else {
        bgm.pause();
      }
    });
    bgm.addEventListener('play', syncMusicUI);
    bgm.addEventListener('pause', syncMusicUI);

    window.addEventListener('resize', debounce(() => {
      resize();
    }, 200));
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
