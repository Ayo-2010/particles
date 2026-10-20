const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const countInput = document.getElementById('count');
const speedInput = document.getElementById('speed');
const sizeInput = document.getElementById('size');
const hueInput = document.getElementById('hue');
const gravityInput = document.getElementById('gravity');
const connectToggle = document.getElementById('connectToggle');
const trailToggle = document.getElementById('trailToggle');
const pauseBtn = document.getElementById('pauseBtn');
const resetBtn = document.getElementById('resetBtn');
const fpsEl = document.getElementById('fps');
const countVal = document.getElementById('countVal');
const speedVal = document.getElementById('speedVal');
const sizeVal = document.getElementById('sizeVal');
const hueVal = document.getElementById('hueVal');
const gravityVal = document.getElementById('gravityVal');

const STORAGE_KEY = 'particle-field-settings';
const BASE_HUE = 190;
const MAX_PARTICLES = 600;

const defaults = {
  count: 140,
  speed: 1,
  size: 2.6,
  hue: 160,
  gravity: 0,
  connect: true,
  trail: true
};

let settings = Object.assign({}, defaults);
let particles = [];
let width = 0;
let height = 0;
let dpr = 1;
let paused = false;
let lastFrame = 0;
let fpsWindowStart = 0;
let fpsFrames = 0;
let rafId = null;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (!saved) return;
    if (typeof saved.count === 'number') settings.count = clamp(Math.round(saved.count), 20, 300);
    if (typeof saved.speed === 'number') settings.speed = clamp(saved.speed, 0.2, 3);
    if (typeof saved.size === 'number') settings.size = clamp(saved.size, 1, 6);
    if (typeof saved.hue === 'number') settings.hue = clamp(saved.hue, 0, 360);
    if (typeof saved.gravity === 'number') settings.gravity = clamp(saved.gravity, -0.5, 0.5);
    if (typeof saved.connect === 'boolean') settings.connect = saved.connect;
    if (typeof saved.trail === 'boolean') settings.trail = saved.trail;
  } catch (error) {
    return;
  }
}

function saveSettings() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch (error) {
    return;
  }
}

function syncOutputs() {
  countVal.textContent = String(settings.count);
  speedVal.textContent = settings.speed.toFixed(2) + '×';
  sizeVal.textContent = settings.size.toFixed(1);
  hueVal.textContent = Math.round(settings.hue) + '°';
  gravityVal.textContent = (settings.gravity > 0 ? '+' : '') + settings.gravity.toFixed(2);

  countInput.value = String(settings.count);
  speedInput.value = String(settings.speed);
  sizeInput.value = String(settings.size);
  hueInput.value = String(settings.hue);
  gravityInput.value = String(settings.gravity);
  connectToggle.checked = settings.connect;
  trailToggle.checked = settings.trail;
}

function createParticle(x, y, burst) {
  const angle = Math.random() * Math.PI * 2;
  const force = burst ? 1.6 + Math.random() * 3.8 : 0.25 + Math.random() * 1.1;
  return {
    x: typeof x === 'number' ? x : Math.random() * width,
    y: typeof y === 'number' ? y : Math.random() * height,
    vx: Math.cos(angle) * force,
    vy: Math.sin(angle) * force,
    scale: 0.45 + Math.random() * 0.95,
    hueOffset: Math.random(),
    r: settings.size
  };
}

function syncCount() {
  while (particles.length < settings.count) {
    particles.push(createParticle());
  }
  if (particles.length > settings.count) {
    particles.length = settings.count;
  }
}

function hueOf(particle) {
  return (BASE_HUE + particle.hueOffset * settings.hue) % 360;
}

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  particles.forEach((particle) => {
    particle.r = particle.scale * settings.size;
    particle.x = clamp(particle.x, particle.r, Math.max(particle.r, width - particle.r));
    particle.y = clamp(particle.y, particle.r, Math.max(particle.r, height - particle.r));
  });

  if (!settings.trail) {
    ctx.clearRect(0, 0, width, height);
  }
}

function spawnBurst(x, y) {
  const amount = 24;
  for (let i = 0; i < amount; i += 1) {
    if (particles.length >= MAX_PARTICLES) break;
    particles.push(createParticle(x, y, true));
  }
}

function updateParticles(delta) {
  const speed = settings.speed;
  const gravity = settings.gravity;

  particles.forEach((particle) => {
    particle.r = particle.scale * settings.size;
    particle.x += particle.vx * speed * delta;
    particle.y += particle.vy * speed * delta;
    particle.vy += gravity * 0.08 * delta;

    if (particle.x - particle.r < 0) {
      particle.x = particle.r;
      particle.vx = Math.abs(particle.vx);
    } else if (particle.x + particle.r > width) {
      particle.x = width - particle.r;
      particle.vx = -Math.abs(particle.vx);
    }

    if (particle.y - particle.r < 0) {
      particle.y = particle.r;
      particle.vy = Math.abs(particle.vy);
    } else if (particle.y + particle.r > height) {
      particle.y = height - particle.r;
      particle.vy = -Math.abs(particle.vy) * 0.985;
    }
  });
}

const spriteCache = new Map();

function glowSprite(hueBucket) {
  const cached = spriteCache.get(hueBucket);
  if (cached) return cached;

  const size = 64;
  const sprite = document.createElement('canvas');
  sprite.width = size;
  sprite.height = size;
  const sctx = sprite.getContext('2d');
  const half = size / 2;
  const gradient = sctx.createRadialGradient(half, half, 0, half, half, half);
  gradient.addColorStop(0, 'hsla(' + hueBucket + ', 100%, 92%, 1)');
  gradient.addColorStop(0.18, 'hsla(' + hueBucket + ', 100%, 74%, 0.95)');
  gradient.addColorStop(0.42, 'hsla(' + hueBucket + ', 100%, 58%, 0.42)');
  gradient.addColorStop(1, 'hsla(' + hueBucket + ', 100%, 52%, 0)');
  sctx.fillStyle = gradient;
  sctx.fillRect(0, 0, size, size);

  spriteCache.set(hueBucket, sprite);
  return sprite;
}

function drawParticles() {
  ctx.globalCompositeOperation = 'lighter';

  particles.forEach((particle) => {
    const hue = hueOf(particle);
    const bucket = Math.round(hue / 6) * 6;
    const sprite = glowSprite(bucket);
    const radius = Math.max(0.6, particle.r);
    const diameter = radius * 6;

    ctx.drawImage(sprite, particle.x - diameter / 2, particle.y - diameter / 2, diameter, diameter);
  });

  ctx.globalCompositeOperation = 'source-over';
}

function drawConnections() {
  if (!settings.connect) return;
  const limit = Math.min(particles.length, 300);
  const maxDistance = 110;
  const maxSquared = maxDistance * maxDistance;

  ctx.lineWidth = 0.65;

  for (let i = 0; i < limit; i += 1) {
    const a = particles[i];
    for (let j = i + 1; j < limit; j += 1) {
      const b = particles[j];
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const distanceSquared = dx * dx + dy * dy;
      if (distanceSquared > maxSquared) continue;
      const distance = Math.sqrt(distanceSquared);
      const alpha = (1 - distance / maxDistance) * 0.32;
      const hue = (hueOf(a) + hueOf(b)) / 2;
      ctx.strokeStyle = 'hsla(' + hue.toFixed(0) + ', 100%, 70%, ' + alpha.toFixed(3) + ')';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }
}

function renderFrame() {
  if (settings.trail) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(4, 5, 10, 0.14)';
    ctx.fillRect(0, 0, width, height);
  } else {
    ctx.clearRect(0, 0, width, height);
  }

  drawParticles();
  drawConnections();
}

function frame(now) {
  rafId = requestAnimationFrame(frame);

  if (paused) {
    lastFrame = now;
    fpsWindowStart = now;
    fpsFrames = 0;
    return;
  }

  if (!lastFrame) {
    lastFrame = now;
    fpsWindowStart = now;
  }

  const delta = clamp((now - lastFrame) / 16.667, 0.1, 3);
  lastFrame = now;

  updateParticles(delta);
  renderFrame();

  fpsFrames += 1;
  if (now - fpsWindowStart >= 450) {
    const value = Math.round((fpsFrames * 1000) / (now - fpsWindowStart));
    fpsEl.textContent = String(value);
    fpsWindowStart = now;
    fpsFrames = 0;
  }
}

function setPaused(value) {
  if (paused === value) return;
  paused = value;
  pauseBtn.textContent = paused ? 'Resume' : 'Pause';
  pauseBtn.classList.toggle('is-paused', paused);
  pauseBtn.setAttribute('aria-pressed', String(paused));
  if (paused) {
    fpsEl.textContent = '—';
  } else {
    lastFrame = performance.now();
    fpsWindowStart = lastFrame;
    fpsFrames = 0;
  }
}

function resetAll() {
  settings = Object.assign({}, defaults);
  particles = [];
  syncOutputs();
  syncCount();
  saveSettings();
  ctx.clearRect(0, 0, width, height);
  setPaused(false);
}

countInput.addEventListener('input', (event) => {
  settings.count = Number(event.target.value);
  countVal.textContent = String(settings.count);
  syncCount();
  saveSettings();
});

speedInput.addEventListener('input', (event) => {
  settings.speed = Number(event.target.value);
  speedVal.textContent = settings.speed.toFixed(2) + '×';
  saveSettings();
});

sizeInput.addEventListener('input', (event) => {
  settings.size = Number(event.target.value);
  sizeVal.textContent = settings.size.toFixed(1);
  saveSettings();
});

hueInput.addEventListener('input', (event) => {
  settings.hue = Number(event.target.value);
  hueVal.textContent = Math.round(settings.hue) + '°';
  saveSettings();
});

gravityInput.addEventListener('input', (event) => {
  settings.gravity = Number(event.target.value);
  gravityVal.textContent = (settings.gravity > 0 ? '+' : '') + settings.gravity.toFixed(2);
  saveSettings();
});

connectToggle.addEventListener('change', (event) => {
  settings.connect = event.target.checked;
  saveSettings();
});

trailToggle.addEventListener('change', (event) => {
  settings.trail = event.target.checked;
  if (!settings.trail) {
    ctx.clearRect(0, 0, width, height);
  }
  saveSettings();
});

pauseBtn.addEventListener('click', () => {
  setPaused(!paused);
});

resetBtn.addEventListener('click', resetAll);

canvas.addEventListener('pointerdown', (event) => {
  if (paused) {
    setPaused(false);
  }
  spawnBurst(event.clientX, event.clientY);
});

document.addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const tag = event.target.tagName;
  const typing = tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'BUTTON';

  if (event.code === 'Space' && !typing) {
    event.preventDefault();
    setPaused(!paused);
    return;
  }

  if (event.key.toLowerCase() === 'r' && !typing) {
    event.preventDefault();
    resetAll();
  }
});

window.addEventListener('resize', resize);

loadSettings();
syncOutputs();
resize();
syncCount();
lastFrame = performance.now();
fpsWindowStart = lastFrame;
rafId = requestAnimationFrame(frame);
