const canvas = document.getElementById("weather-canvas");
const ctx = canvas.getContext("2d");

const formEl = document.getElementById("weather-form");
const cityInputEl = document.getElementById("city-input");
const submitBtn = document.getElementById("submit-btn");
const geoBtn = document.getElementById("geo-btn");
const soundBtn = document.getElementById("sound-btn");
const soundVolumeEl = document.getElementById("sound-volume");
const suggestionsEl = document.getElementById("suggestions");

const cardEl = document.getElementById("weather-card");
const locationEl = document.getElementById("location");
const localTimeEl = document.getElementById("local-time");
const temperatureEl = document.getElementById("temperature");
const descriptionEl = document.getElementById("description");
const highLowEl = document.getElementById("high-low");
const emblemEl = document.getElementById("weather-emblem");
const detailsEl = document.getElementById("details");
const hourlyPanelEl = document.getElementById("hourly-panel");
const hourlyStripEl = document.getElementById("hourly-strip");
const dailyPanelEl = document.getElementById("daily-panel");
const dailyListEl = document.getElementById("daily-list");

const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const state = {
  unit: localStorage.getItem("weather3d-unit") || "C",
  moodOverride: "auto",
  detectedMood: "clear-day",
  lastPayload: null,
  pointerX: 0.5,
  pointerY: 0.5,
  particles: [],
  stars: [],
  clouds: [],
  lightningAlpha: 0,
  boltPath: null,
  nextBoltAt: 0,
  searchTimer: null,
  soundOn: false,
  audio: null,
};

const WMO_WEATHER = {
  0: { label: "Clear sky", dayIcon: "☀️", nightIcon: "🌙", mood: "clear" },
  1: { label: "Mainly clear", dayIcon: "🌤️", nightIcon: "🌙", mood: "clear" },
  2: { label: "Partly cloudy", dayIcon: "⛅", nightIcon: "☁️", mood: "cloudy" },
  3: { label: "Overcast", dayIcon: "☁️", nightIcon: "☁️", mood: "cloudy" },
  45: { label: "Fog", dayIcon: "🌫️", nightIcon: "🌫️", mood: "fog" },
  48: { label: "Rime fog", dayIcon: "🌫️", nightIcon: "🌫️", mood: "fog" },
  51: { label: "Light drizzle", dayIcon: "🌦️", nightIcon: "🌧️", mood: "rain" },
  53: { label: "Moderate drizzle", dayIcon: "🌦️", nightIcon: "🌧️", mood: "rain" },
  55: { label: "Dense drizzle", dayIcon: "🌧️", nightIcon: "🌧️", mood: "rain" },
  56: { label: "Freezing drizzle", dayIcon: "🌧️", nightIcon: "🌧️", mood: "rain" },
  57: { label: "Dense freezing drizzle", dayIcon: "🌧️", nightIcon: "🌧️", mood: "rain" },
  61: { label: "Slight rain", dayIcon: "🌦️", nightIcon: "🌧️", mood: "rain" },
  63: { label: "Moderate rain", dayIcon: "🌧️", nightIcon: "🌧️", mood: "rain" },
  65: { label: "Heavy rain", dayIcon: "🌧️", nightIcon: "🌧️", mood: "rain" },
  66: { label: "Freezing rain", dayIcon: "🌧️", nightIcon: "🌧️", mood: "rain" },
  67: { label: "Heavy freezing rain", dayIcon: "🌧️", nightIcon: "🌧️", mood: "rain" },
  71: { label: "Slight snowfall", dayIcon: "🌨️", nightIcon: "🌨️", mood: "snow" },
  73: { label: "Moderate snowfall", dayIcon: "🌨️", nightIcon: "🌨️", mood: "snow" },
  75: { label: "Heavy snowfall", dayIcon: "❄️", nightIcon: "❄️", mood: "snow" },
  77: { label: "Snow grains", dayIcon: "❄️", nightIcon: "❄️", mood: "snow" },
  80: { label: "Rain showers", dayIcon: "🌦️", nightIcon: "🌧️", mood: "rain" },
  81: { label: "Moderate showers", dayIcon: "🌧️", nightIcon: "🌧️", mood: "rain" },
  82: { label: "Violent showers", dayIcon: "⛈️", nightIcon: "⛈️", mood: "storm" },
  85: { label: "Snow showers", dayIcon: "🌨️", nightIcon: "🌨️", mood: "snow" },
  86: { label: "Heavy snow showers", dayIcon: "❄️", nightIcon: "❄️", mood: "snow" },
  95: { label: "Thunderstorm", dayIcon: "⛈️", nightIcon: "⛈️", mood: "storm" },
  96: { label: "Storm with hail", dayIcon: "⛈️", nightIcon: "⛈️", mood: "storm" },
  99: { label: "Severe hail storm", dayIcon: "⛈️", nightIcon: "⛈️", mood: "storm" },
};

const MOOD_EMBLEM = {
  "clear-day": "☀️",
  "clear-night": "🌙",
  cloudy: "⛅",
  rain: "🌧️",
  storm: "⛈️",
  snow: "❄️",
  fog: "🌫️",
};

const formatTemp = (celsius) => {
  const value = state.unit === "F" ? (celsius * 9) / 5 + 32 : celsius;
  return `${Math.round(value)}°`;
};

const windDirection = (deg = 0) => {
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return dirs[Math.round(deg / 45) % 8];
};

const resolveMood = (code, isDay) => {
  const entry = WMO_WEATHER[code] || { mood: "cloudy" };
  if (entry.mood === "clear") return isDay ? "clear-day" : "clear-night";
  return entry.mood;
};

const activeMood = () => (state.moodOverride === "auto" ? state.detectedMood : state.moodOverride);

const applyTheme = () => {
  const mood = activeMood();
  document.body.dataset.theme = mood;
  if (state.moodOverride !== "auto") {
    emblemEl.textContent = MOOD_EMBLEM[mood] || "⛅";
  } else if (state.lastPayload) {
    const c = state.lastPayload.weather.current;
    const info = WMO_WEATHER[c.weather_code] || { dayIcon: "⛅", nightIcon: "☁️" };
    emblemEl.textContent = c.is_day ? info.dayIcon : info.nightIcon;
  }
  initSceneEntities();
  updateAudioScene();
};

/* --- Web Audio Ambient Air & Weather Sound Engine --- */
const ensureAudio = () => {
  if (state.audio) return state.audio;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;

  const ac = new AudioCtx();
  const bufferSize = ac.sampleRate * 3;
  const pinkBuffer = ac.createBuffer(1, bufferSize, ac.sampleRate);
  const data = pinkBuffer.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < bufferSize; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.05;
    b6 = white * 0.115926;
  }

  const master = ac.createGain();
  master.gain.value = 0;
  master.connect(ac.destination);

  // Air / Wind layer (slowly sweeping bandpass noise)
  const windSrc = ac.createBufferSource();
  windSrc.buffer = pinkBuffer;
  windSrc.loop = true;

  const windFilter = ac.createBiquadFilter();
  windFilter.type = "bandpass";
  windFilter.frequency.value = 380;
  windFilter.Q.value = 1.4;

  const windLfo = ac.createOscillator();
  const windLfoGain = ac.createGain();
  windLfo.type = "sine";
  windLfo.frequency.value = 0.14;
  windLfoGain.gain.value = 180;
  windLfo.connect(windLfoGain);
  windLfoGain.connect(windFilter.frequency);

  const windGain = ac.createGain();
  windGain.gain.value = 0.6;

  windSrc.connect(windFilter);
  windFilter.connect(windGain);
  windGain.connect(master);

  // Rain layer (higher frequency filtered noise)
  const rainSrc = ac.createBufferSource();
  rainSrc.buffer = pinkBuffer;
  rainSrc.loop = true;

  const rainFilter = ac.createBiquadFilter();
  rainFilter.type = "highpass";
  rainFilter.frequency.value = 950;

  const rainGain = ac.createGain();
  rainGain.gain.value = 0;

  rainSrc.connect(rainFilter);
  rainFilter.connect(rainGain);
  rainGain.connect(master);

  windSrc.start();
  rainSrc.start();
  windLfo.start();

  state.audio = { ac, master, windFilter, windGain, windLfo, windLfoGain, rainGain, pinkBuffer };
  return state.audio;
};

const playThunder = () => {
  if (!state.soundOn || !state.audio) return;
  const { ac, master, pinkBuffer } = state.audio;
  const now = ac.currentTime;
  const src = ac.createBufferSource();
  src.buffer = pinkBuffer;

  const filter = ac.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(160, now);
  filter.frequency.exponentialRampToValueAtTime(48, now + 2.4);

  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.95, now + 0.18);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 2.8);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  src.start(now);
  src.stop(now + 2.9);
};

const updateAudioScene = () => {
  if (!state.audio) return;
  const { ac, master, windFilter, windGain, windLfo, windLfoGain, rainGain } = state.audio;
  const now = ac.currentTime;
  const mood = activeMood();
  const liveWind = state.lastPayload?.weather?.current?.wind_speed_10m ?? 3.5;
  const windFactor = Math.max(0.7, Math.min(1.6, liveWind / 4.5));
  const userVol = Number(soundVolumeEl?.value ?? 45) / 100;

  let wGain = 0.55 * windFactor;
  let wFreq = 320 + liveWind * 28;
  let wLfoRate = 0.12 + Math.min(liveWind, 12) * 0.012;
  let rGain = 0;

  if (mood === "rain") {
    wGain = 0.5 * windFactor;
    wFreq = 420;
    rGain = 0.55;
  } else if (mood === "storm") {
    wGain = 0.85 * windFactor;
    wFreq = 540;
    wLfoRate = 0.24;
    rGain = 0.8;
  } else if (mood === "snow") {
    wGain = 0.45;
    wFreq = 620;
    wLfoRate = 0.09;
    rGain = 0;
  } else if (mood === "clear-night") {
    wGain = 0.36;
    wFreq = 260;
    wLfoRate = 0.08;
    rGain = 0;
  }

  windGain.gain.setTargetAtTime(wGain, now, 0.35);
  windFilter.frequency.setTargetAtTime(Math.min(wFreq, 900), now, 0.4);
  windLfo.frequency.setTargetAtTime(wLfoRate, now, 0.4);
  windLfoGain.gain.setTargetAtTime(mood === "storm" ? 240 : 140, now, 0.4);
  rainGain.gain.setTargetAtTime(rGain, now, 0.35);
  master.gain.setTargetAtTime(state.soundOn ? userVol : 0, now, 0.25);
};

/* --- 3D Atmosphere Canvas Engine --- */
const resizeCanvas = () => {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
};

const initSceneEntities = () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const mood = activeMood();

  state.stars = Array.from({ length: 120 }, () => ({
    x: Math.random() * w,
    y: Math.random() * h * 0.78,
    r: Math.random() * 1.8 + 0.4,
    phase: Math.random() * Math.PI * 2,
    depth: Math.random() * 0.7 + 0.3,
  }));

  state.clouds = Array.from({ length: mood === "cloudy" || mood === "fog" ? 9 : 5 }, (_, i) => ({
    x: Math.random() * (w + 320) - 160,
    y: 40 + ((i * 75) % Math.max(h * 0.52, 180)),
    scale: 0.75 + Math.random() * 0.9,
    speed: (mood === "storm" ? 0.38 : 0.16) * (0.6 + Math.random() * 0.8),
    depth: 0.4 + Math.random() * 0.6,
    alpha: mood === "fog" ? 0.22 : mood === "storm" ? 0.28 : 0.16,
  }));

  let count = 28;
  if (mood === "rain") count = 135;
  else if (mood === "storm") count = 190;
  else if (mood === "snow") count = 95;
  else if (mood === "fog") count = 18;
  else if (mood === "clear-night") count = 22;

  state.particles = Array.from({ length: count }, () => {
    const depth = Math.random() * 0.75 + 0.25;
    return {
      x: Math.random() * w,
      y: Math.random() * h,
      depth,
      vx: mood === "rain" || mood === "storm" ? -2.2 * depth : (Math.random() - 0.5) * 0.7 * depth,
      vy:
        mood === "rain" || mood === "storm"
          ? (11 + Math.random() * 7) * depth
          : mood === "snow"
          ? (0.9 + Math.random() * 1.7) * depth
          : (Math.random() - 0.5) * 0.35 * depth,
      size: mood === "snow" ? 1.8 + depth * 3.8 : 1 + depth * 2.2,
      wobble: Math.random() * Math.PI * 2,
    };
  });

  state.nextBoltAt = performance.now() + 1800 + Math.random() * 2500;
};

const drawCloud = (x, y, scale, alpha) => {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = `rgba(226, 240, 255, ${alpha})`;
  ctx.beginPath();
  ctx.arc(0, 0, 42, 0, Math.PI * 2);
  ctx.arc(46, -12, 54, 0, Math.PI * 2);
  ctx.arc(102, 2, 44, 0, Math.PI * 2);
  ctx.arc(52, 18, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
};

const spawnBolt = (w, h) => {
  const startX = w * (0.2 + Math.random() * 0.6);
  const pts = [{ x: startX, y: 0 }];
  let x = startX;
  let y = 0;
  while (y < h * 0.65) {
    x += (Math.random() - 0.5) * 64;
    y += 28 + Math.random() * 34;
    pts.push({ x, y });
  }
  state.boltPath = pts;
  state.lightningAlpha = 0.85;
};

const renderFrame = (now) => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const mood = activeMood();
  const px = (state.pointerX - 0.5) * 34;
  const py = (state.pointerY - 0.5) * 20;
  const motionScale = prefersReducedMotion ? 0.15 : 1;

  ctx.clearRect(0, 0, w, h);

  // Stars & Moon on clear night / storm
  if (mood === "clear-night" || mood === "storm") {
    const starFade = mood === "storm" ? 0.25 : 0.9;
    for (const s of state.stars) {
      const twinkle = 0.45 + 0.55 * Math.sin(now * 0.002 + s.phase);
      ctx.fillStyle = `rgba(240, 248, 255, ${twinkle * starFade})`;
      ctx.beginPath();
      ctx.arc(s.x - px * s.depth * 0.5, s.y - py * s.depth * 0.4, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (mood === "clear-night") {
    const mx = w * 0.82 - px * 0.6;
    const my = h * 0.18 - py * 0.5;
    const halo = ctx.createRadialGradient(mx, my, 12, mx, my, 120);
    halo.addColorStop(0, "rgba(226, 232, 255, 0.95)");
    halo.addColorStop(0.25, "rgba(165, 180, 252, 0.45)");
    halo.addColorStop(1, "rgba(165, 180, 252, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(mx, my, 120, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sun volumetric rays on clear day
  if (mood === "clear-day") {
    const sx = w * 0.82 - px * 0.7;
    const sy = h * 0.16 - py * 0.6;
    const sunGrad = ctx.createRadialGradient(sx, sy, 10, sx, sy, 230);
    sunGrad.addColorStop(0, "rgba(255, 251, 200, 0.95)");
    sunGrad.addColorStop(0.22, "rgba(253, 224, 71, 0.45)");
    sunGrad.addColorStop(1, "rgba(253, 224, 71, 0)");
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(sx, sy, 230, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate((now * 0.00018) * motionScale);
    for (let i = 0; i < 10; i++) {
      ctx.rotate((Math.PI * 2) / 10);
      ctx.fillStyle = "rgba(254, 249, 195, 0.06)";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-18, 280);
      ctx.lineTo(18, 280);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // 3D depth-parallax clouds
  for (const c of state.clouds) {
    c.x += c.speed * motionScale;
    if (c.x > w + 240) c.x = -240;
    drawCloud(c.x - px * c.depth, c.y - py * c.depth * 0.5, c.scale, c.alpha);
  }

  // Particles (rain, snow, motes)
  for (const p of state.particles) {
    p.wobble += 0.025 * motionScale;
    p.x += (p.vx + (mood === "snow" ? Math.sin(p.wobble) * 0.5 : 0)) * motionScale;
    p.y += p.vy * motionScale;

    if (p.y > h + 20) {
      p.y = -20;
      p.x = Math.random() * w;
    }
    if (p.y < -20) p.y = h + 20;
    if (p.x < -20) p.x = w + 20;
    if (p.x > w + 20) p.x = -20;

    const dx = p.x - px * p.depth * 0.8;
    const dy = p.y - py * p.depth * 0.4;

    if (mood === "rain" || mood === "storm") {
      ctx.strokeStyle = `rgba(186, 230, 253, ${0.22 + p.depth * 0.4})`;
      ctx.lineWidth = p.depth * 1.4;
      ctx.beginPath();
      ctx.moveTo(dx, dy);
      ctx.lineTo(dx - 5 * p.depth, dy + 16 * p.depth);
      ctx.stroke();
    } else if (mood === "snow") {
      ctx.fillStyle = `rgba(240, 249, 255, ${0.35 + p.depth * 0.55})`;
      ctx.beginPath();
      ctx.arc(dx, dy, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = `rgba(255, 255, 255, ${0.12 + p.depth * 0.16})`;
      ctx.beginPath();
      ctx.arc(dx, dy, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Storm lightning
  if (mood === "storm" && !prefersReducedMotion) {
    if (now >= state.nextBoltAt) {
      spawnBolt(w, h);
      playThunder();
      state.nextBoltAt = now + 2600 + Math.random() * 4500;
    }
    if (state.lightningAlpha > 0.01) {
      ctx.fillStyle = `rgba(233, 213, 255, ${state.lightningAlpha * 0.2})`;
      ctx.fillRect(0, 0, w, h);
      if (state.boltPath) {
        ctx.strokeStyle = `rgba(250, 245, 255, ${state.lightningAlpha})`;
        ctx.lineWidth = 2.6;
        ctx.shadowColor = "#c084fc";
        ctx.shadowBlur = 18;
        ctx.beginPath();
        ctx.moveTo(state.boltPath[0].x, state.boltPath[0].y);
        for (let i = 1; i < state.boltPath.length; i++) {
          ctx.lineTo(state.boltPath[i].x, state.boltPath[i].y);
        }
        ctx.stroke();
        ctx.shadowBlur = 0;
      }
      state.lightningAlpha *= 0.88;
    }
  }

  requestAnimationFrame(renderFrame);
};

/* --- Interactive 3D Card Tilt --- */
const updateTilt = (clientX, clientY) => {
  state.pointerX = Math.max(0, Math.min(1, clientX / window.innerWidth));
  state.pointerY = Math.max(0, Math.min(1, clientY / window.innerHeight));

  if (prefersReducedMotion) return;
  const rect = cardEl.getBoundingClientRect();
  const cx = (clientX - rect.left) / rect.width;
  const cy = (clientY - rect.top) / rect.height;
  const clampedX = Math.max(0, Math.min(1, cx));
  const clampedY = Math.max(0, Math.min(1, cy));

  const ry = (clampedX - 0.5) * 14;
  const rx = (0.5 - clampedY) * 12;

  cardEl.style.setProperty("--rx", `${rx.toFixed(2)}deg`);
  cardEl.style.setProperty("--ry", `${ry.toFixed(2)}deg`);
  cardEl.style.setProperty("--mx", `${(clampedX * 100).toFixed(1)}%`);
  cardEl.style.setProperty("--my", `${(clampedY * 100).toFixed(1)}%`);
};

window.addEventListener("pointermove", (e) => updateTilt(e.clientX, e.clientY));
cardEl.addEventListener("pointerleave", () => {
  cardEl.style.setProperty("--rx", "0deg");
  cardEl.style.setProperty("--ry", "0deg");
});

/* --- Rendering --- */
const showMessage = (message, isError = false) => {
  locationEl.textContent = isError ? "Oops" : "Weather 3D";
  localTimeEl.textContent = "";
  temperatureEl.textContent = "--°";
  descriptionEl.textContent = message;
  descriptionEl.classList.toggle("is-error", isError);
  highLowEl.textContent = "";
  detailsEl.replaceChildren();
  hourlyPanelEl.hidden = true;
  dailyPanelEl.hidden = true;
};

const renderAll = () => {
  if (!state.lastPayload) return;
  const { placeLabel, weather } = state.lastPayload;
  const c = weather.current;
  const d = weather.daily;
  const h = weather.hourly;
  const info = WMO_WEATHER[c.weather_code] || { label: "Current conditions", dayIcon: "⛅", nightIcon: "☁️" };

  state.detectedMood = resolveMood(c.weather_code, Boolean(c.is_day));
  applyTheme();

  locationEl.textContent = placeLabel;
  try {
    localTimeEl.textContent = `Local time: ${new Intl.DateTimeFormat("en-IN", {
      timeZone: weather.timezone,
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date())}`;
  } catch {
    localTimeEl.textContent = "";
  }

  temperatureEl.textContent = formatTemp(c.temperature_2m);
  descriptionEl.classList.remove("is-error");
  descriptionEl.textContent = info.label;
  highLowEl.textContent = `High ${formatTemp(d.temperature_2m_max[0])}  ·  Low ${formatTemp(d.temperature_2m_min[0])}`;

  if (state.moodOverride === "auto") {
    emblemEl.textContent = c.is_day ? info.dayIcon : info.nightIcon;
  }

  const detailItems = [
    { label: "Feels like", value: formatTemp(c.apparent_temperature), sub: c.apparent_temperature > c.temperature_2m ? "Warmer than actual" : "Cooler breeze" },
    { label: "Humidity", value: `${c.relative_humidity_2m}%`, sub: c.relative_humidity_2m > 70 ? "Humid air" : "Comfortable" },
    { label: "Wind", value: `${c.wind_speed_10m.toFixed(1)} m/s`, sub: `Direction ${windDirection(c.wind_direction_10m)}` },
    { label: "Pressure", value: `${Math.round(c.pressure_msl)} hPa`, sub: c.pressure_msl >= 1013 ? "High pressure" : "Low pressure" },
  ];

  detailsEl.replaceChildren(
    ...detailItems.map(({ label, value, sub }) => {
      const tile = document.createElement("div");
      tile.className = "detail-tile";
      const l = document.createElement("span");
      l.className = "detail-tile__label";
      l.textContent = label;
      const v = document.createElement("strong");
      v.className = "detail-tile__value";
      v.textContent = value;
      const s = document.createElement("span");
      s.className = "detail-tile__sub";
      s.textContent = sub;
      tile.append(l, v, s);
      return tile;
    })
  );

  // Hourly 24h strip
  const currentIsoHour = c.time?.slice(0, 13);
  let startIdx = h.time.findIndex((t) => t.startsWith(currentIsoHour));
  if (startIdx < 0) startIdx = 0;

  const hours = [];
  for (let i = startIdx; i < Math.min(startIdx + 24, h.time.length); i++) {
    const hCode = h.weather_code[i];
    const hDay = Boolean(h.is_day[i]);
    const hInfo = WMO_WEATHER[hCode] || { dayIcon: "⛅", nightIcon: "☁️" };
    const card = document.createElement("div");
    card.className = "hour-card";

    const timeEl = document.createElement("span");
    timeEl.className = "hour-card__time";
    timeEl.textContent = i === startIdx ? "Now" : h.time[i].slice(11, 16);

    const ico = document.createElement("span");
    ico.className = "hour-card__icon";
    ico.textContent = hDay ? hInfo.dayIcon : hInfo.nightIcon;

    const temp = document.createElement("strong");
    temp.className = "hour-card__temp";
    temp.textContent = formatTemp(h.temperature_2m[i]);

    const rain = document.createElement("span");
    rain.className = "hour-card__rain";
    rain.textContent = `${h.precipitation_probability[i] ?? 0}% 💧`;

    card.append(timeEl, ico, temp, rain);
    hours.push(card);
  }
  hourlyStripEl.replaceChildren(...hours);
  hourlyPanelEl.hidden = hours.length === 0;

  // 5-day forecast
  const dayCount = Math.min(5, d.time.length);
  const globalMin = Math.min(...d.temperature_2m_min.slice(0, dayCount));
  const globalMax = Math.max(...d.temperature_2m_max.slice(0, dayCount));
  const span = Math.max(globalMax - globalMin, 1);

  const dayRows = [];
  for (let i = 0; i < dayCount; i++) {
    const dInfo = WMO_WEATHER[d.weather_code[i]] || { dayIcon: "⛅" };
    const row = document.createElement("div");
    row.className = "day-row";

    const name = document.createElement("span");
    name.className = "day-row__name";
    if (i === 0) {
      name.textContent = "Today";
    } else {
      const dt = new Date(`${d.time[i]}T12:00:00`);
      name.textContent = dt.toLocaleDateString("en-IN", { weekday: "short" });
    }

    const ico = document.createElement("span");
    ico.className = "day-row__icon";
    ico.textContent = dInfo.dayIcon;

    const rain = document.createElement("span");
    rain.className = "day-row__rain";
    rain.textContent = `${d.precipitation_probability_max[i] ?? 0}% 💧`;

    const track = document.createElement("div");
    track.className = "range-track";
    const fill = document.createElement("div");
    fill.className = "range-fill";
    const leftPct = ((d.temperature_2m_min[i] - globalMin) / span) * 100;
    const widthPct = Math.max(((d.temperature_2m_max[i] - d.temperature_2m_min[i]) / span) * 100, 8);
    fill.style.left = `${leftPct}%`;
    fill.style.width = `${widthPct}%`;
    track.append(fill);

    const minEl = document.createElement("span");
    minEl.className = "day-row__min";
    minEl.textContent = formatTemp(d.temperature_2m_min[i]);

    const maxEl = document.createElement("strong");
    maxEl.className = "day-row__max";
    maxEl.textContent = formatTemp(d.temperature_2m_max[i]);

    row.append(name, ico, rain, track, minEl, maxEl);
    dayRows.push(row);
  }
  dailyListEl.replaceChildren(...dayRows);
  dailyPanelEl.hidden = dayRows.length === 0;
};

/* --- API Fetching --- */
const fetchByCoords = async (lat, lon, placeLabel) => {
  submitBtn.disabled = true;
  submitBtn.textContent = "...";
  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m,wind_direction_10m,pressure_msl` +
      `&hourly=temperature_2m,weather_code,precipitation_probability,is_day` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max` +
      `&wind_speed_unit=ms&timezone=auto&forecast_days=5`;

    const res = await fetch(url);
    if (!res.ok) throw new Error("Weather service unavailable. Please try again.");
    const weather = await res.json();
    if (!weather.current) throw new Error("Incomplete weather data received.");

    state.lastPayload = { placeLabel, weather };
    localStorage.setItem("weather3d-last-city", placeLabel.split(",")[0]);
    renderAll();
  } catch (error) {
    showMessage(error.message || "Could not load weather right now.", true);
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "Search";
  }
};

const searchCity = async (query) => {
  const city = query.trim();
  if (!city) {
    showMessage("Please enter a city name.", true);
    cityInputEl.focus();
    return;
  }
  hideSuggestions();
  submitBtn.disabled = true;
  submitBtn.textContent = "...";
  try {
    const geoRes = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`
    );
    if (!geoRes.ok) throw new Error("City lookup failed. Please try again.");
    const geo = await geoRes.json();
    const place = geo.results?.[0];
    if (!place) {
      showMessage(`City "${city}" not found. Try another spelling.`, true);
      return;
    }
    const label = [place.name, place.admin1, place.country].filter(Boolean).join(", ");
    cityInputEl.value = place.name;
    await fetchByCoords(place.latitude, place.longitude, label);
  } catch (error) {
    showMessage(error.message || "Could not look up city.", true);
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "Search";
  }
};

/* --- Search Suggestions --- */
const hideSuggestions = () => {
  suggestionsEl.hidden = true;
  suggestionsEl.replaceChildren();
  cityInputEl.setAttribute("aria-expanded", "false");
};

const loadSuggestions = async (query) => {
  if (query.trim().length < 2) {
    hideSuggestions();
    return;
  }
  try {
    const res = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query.trim())}&count=5&language=en&format=json`
    );
    if (!res.ok) return;
    const data = await res.json();
    const results = data.results || [];
    if (!results.length) {
      hideSuggestions();
      return;
    }
    const items = results.map((place) => {
      const li = document.createElement("li");
      li.setAttribute("role", "option");
      li.tabIndex = 0;
      const main = document.createElement("span");
      main.textContent = place.name;
      const sub = document.createElement("small");
      sub.textContent = [place.admin1, place.country].filter(Boolean).join(", ");
      li.append(main, sub);
      const pick = () => {
        const label = [place.name, place.admin1, place.country].filter(Boolean).join(", ");
        cityInputEl.value = place.name;
        hideSuggestions();
        fetchByCoords(place.latitude, place.longitude, label);
      };
      li.addEventListener("click", pick);
      li.addEventListener("keydown", (e) => {
        if (e.key === "Enter") pick();
      });
      return li;
    });
    suggestionsEl.replaceChildren(...items);
    suggestionsEl.hidden = false;
    cityInputEl.setAttribute("aria-expanded", "true");
  } catch {
    hideSuggestions();
  }
};

/* --- Events --- */
formEl.addEventListener("submit", (e) => {
  e.preventDefault();
  searchCity(cityInputEl.value);
});

cityInputEl.addEventListener("input", () => {
  clearTimeout(state.searchTimer);
  state.searchTimer = setTimeout(() => loadSuggestions(cityInputEl.value), 250);
});

document.addEventListener("click", (e) => {
  if (!formEl.contains(e.target)) hideSuggestions();
});

document.querySelectorAll(".city-pill").forEach((btn) => {
  btn.addEventListener("click", () => searchCity(btn.dataset.city));
});

document.querySelectorAll(".unit-btn").forEach((btn) => {
  btn.classList.toggle("is-active", btn.dataset.unit === state.unit);
  btn.addEventListener("click", () => {
    state.unit = btn.dataset.unit;
    localStorage.setItem("weather3d-unit", state.unit);
    document.querySelectorAll(".unit-btn").forEach((b) => b.classList.toggle("is-active", b === btn));
    renderAll();
  });
});

document.querySelectorAll(".mood-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.moodOverride = btn.dataset.mood;
    document.querySelectorAll(".mood-btn").forEach((b) => b.classList.toggle("is-active", b === btn));
    applyTheme();
  });
});

soundBtn.addEventListener("click", async () => {
  const audio = ensureAudio();
  if (!audio) {
    soundBtn.textContent = "No Audio";
    return;
  }
  if (audio.ac.state === "suspended") {
    await audio.ac.resume().catch(() => {});
  }
  state.soundOn = !state.soundOn;
  soundBtn.classList.toggle("is-active", state.soundOn);
  soundBtn.setAttribute("aria-pressed", String(state.soundOn));
  soundBtn.textContent = state.soundOn ? "🔊 Air On" : "🔇 Air Sound";
  soundVolumeEl.hidden = !state.soundOn;
  updateAudioScene();
});

soundVolumeEl.addEventListener("input", () => {
  updateAudioScene();
});

geoBtn.addEventListener("click", () => {
  if (!navigator.geolocation) {
    showMessage("Geolocation is not supported in this browser.", true);
    return;
  }
  geoBtn.textContent = "📍 Locating...";
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      geoBtn.textContent = "📍 My Location";
      fetchByCoords(pos.coords.latitude, pos.coords.longitude, "Your Current Location");
    },
    () => {
      geoBtn.textContent = "📍 My Location";
      showMessage("Location permission denied. Search a city instead.", true);
    },
    { timeout: 8000 }
  );
});

/* --- Boot --- */
window.addEventListener("resize", () => {
  resizeCanvas();
  initSceneEntities();
});

try {
  resizeCanvas();
  initSceneEntities();
  requestAnimationFrame(renderFrame);
} catch (error) {
  console.error("3D canvas init failed:", error);
}

searchCity(localStorage.getItem("weather3d-last-city") || "New Delhi").catch((error) => {
  showMessage(error?.message || "Could not load weather right now.", true);
});
