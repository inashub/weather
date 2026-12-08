const CITIES = {
  cairo: {
    id: 'cairo',
    name: 'القاهرة',
    subtitle: 'وسط البلد · 30.04° شمال، 31.24° شرق',
    lat: 30.0444,
    lon: 31.2357
  },
  giza: {
    id: 'giza',
    name: 'الجيزة',
    subtitle: 'الأهرامات والدقي · 30.01° شمال، 31.21° شرق',
    lat: 30.0131,
    lon: 31.2089
  }
};

const STORAGE_KEY = 'cairo_giza_weather_cache_ar_v1';
const UNIT_KEY = 'cairo_giza_weather_unit';

const state = {
  view: new URLSearchParams(window.location.search).get('city') === 'giza' ? 'giza' : 'cairo',
  unit: localStorage.getItem(UNIT_KEY) || 'C',
  data: null,
  updatedAt: null,
  deferredPrompt: null
};

const WMO_CODES = {
  0: { label: 'سماء صافية', icon: 'clear' },
  1: { label: 'صافٍ غالباً', icon: 'mostly-clear' },
  2: { label: 'غائم جزئياً', icon: 'partly-cloudy' },
  3: { label: 'غائم كلياً', icon: 'cloudy' },
  45: { label: 'ضباب خفيف', icon: 'fog' },
  48: { label: 'شبورة مائية', icon: 'fog' },
  51: { label: 'رذاذ خفيف', icon: 'rain' },
  53: { label: 'رذاذ متوسط', icon: 'rain' },
  55: { label: 'رذاذ كثيف', icon: 'rain' },
  61: { label: 'أمطار خفيفة', icon: 'rain' },
  63: { label: 'أمطار متوسطة', icon: 'rain' },
  65: { label: 'أمطار غزيرة', icon: 'rain' },
  80: { label: 'زخات مطر خفيفة', icon: 'rain' },
  81: { label: 'زخات مطر متوسطة', icon: 'rain' },
  82: { label: 'زخات مطر غزيرة', icon: 'rain' },
  95: { label: 'عاصفة رعدية', icon: 'storm' },
  96: { label: 'عاصفة رعدية', icon: 'storm' },
  99: { label: 'عاصفة رعدية شديدة', icon: 'storm' }
};

function getWeatherMeta(code) {
  return WMO_CODES[code] || { label: 'طقس معتدل', icon: 'mostly-clear' };
}

function fmtTemp(celsius) {
  if (celsius == null || Number.isNaN(celsius)) return '--°';
  const value = state.unit === 'F' ? (celsius * 9) / 5 + 32 : celsius;
  return `${Math.round(value)}°`;
}

function windCompass(deg) {
  const dirs = ['شمالية', 'شمالية شرقية', 'شرقية', 'جنوبية شرقية', 'جنوبية', 'جنوبية غربية', 'غربية', 'شمالية غربية'];
  return dirs[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}

function uvCategory(uv) {
  if (uv < 3) return 'منخفض';
  if (uv < 6) return 'متوسط';
  if (uv < 8) return 'مرتفع';
  if (uv < 11) return 'مرتفع جداً';
  return 'شديد الخطورة';
}

function humidityNote(h) {
  if (h < 30) return 'هواء جاف نسبياً';
  if (h <= 60) return 'رطوبة معتدلة ومريحة';
  return 'رطوبة مرتفعة نسبياً';
}

function getDailyTip(current, todayDaily) {
  const maxC = todayDaily.max;
  const minC = todayDaily.min;
  const uv = todayDaily.uvMax;
  const rain = todayDaily.rainProb;
  const wind = current.wind;

  if (rain >= 40) {
    return 'احتمال سقوط أمطار اليوم — يُنصح باصطحاب جاكيت خفيف مقاوم للمطر.';
  }
  if (wind >= 32) {
    return 'رياح نشطة قد تثير بعض الأتربة — النظارة الشمسية مفيدة بالخارج.';
  }
  if (maxC >= 36) {
    return 'طقس شديد الحرارة في القاهرة اليوم — أكثر من شرب المياه وتجنب الشمس وقت الذروة.';
  }
  if (maxC >= 30 && uv >= 7) {
    return 'طقس دافئ ومشمس مع أشعة شمس قوية — يُفضل ارتداء نظارة شمسية وواقي شمس.';
  }
  if (maxC - minC >= 10) {
    return 'أجواء معتدلة نهاراً ومائلة للبرودة ليلاً — خذ معك جاكيت خفيف بعد الغروب.';
  }
  if (minC <= 12) {
    return 'طقس مائل للبرودة في الصباح والليل — يُفضل ارتداء ملابس دافئة.';
  }
  return 'أجواء لطيفة ومعتدلة في القاهرة والجيزة — طقس مناسب جداً للخروج.';
}

function weatherSvg(iconType, isDay = true, size = 48) {
  const sun = `
    <circle cx="24" cy="24" r="9" fill="#FFD166"/>
    <g stroke="#FFD166" stroke-width="2.4" stroke-linecap="round">
      <line x1="24" y1="6" x2="24" y2="10"/>
      <line x1="24" y1="38" x2="24" y2="42"/>
      <line x1="6" y1="24" x2="10" y2="24"/>
      <line x1="38" y1="24" x2="42" y2="24"/>
      <line x1="11.3" y1="11.3" x2="14.1" y2="14.1"/>
      <line x1="33.9" y1="33.9" x2="36.7" y2="36.7"/>
      <line x1="36.7" y1="11.3" x2="33.9" y2="14.1"/>
      <line x1="14.1" y1="33.9" x2="11.3" y2="36.7"/>
    </g>`;

  const moon = `
    <path d="M31.5 29.8A12 12 0 0 1 18.2 16.5a12 12 0 1 0 13.3 13.3Z" fill="#FDE68A"/>
    <circle cx="34" cy="14" r="1.6" fill="#FEF3C7"/>
    <circle cx="38" cy="20" r="1.1" fill="#FEF3C7"/>`;

  const cloud = `
    <path d="M15 35h19a7 7 0 0 0 1.4-13.85A10 10 0 0 0 16 18.5 7.5 7.5 0 0 0 15 35Z" fill="#E2E8F0"/>`;

  let inner = isDay ? sun : moon;
  if (iconType === 'mostly-clear' || iconType === 'partly-cloudy') {
    inner = isDay
      ? `<circle cx="19" cy="18" r="7" fill="#FFD166"/>${cloud}`
      : `<path d="M24 12a7.5 7.5 0 1 0 7.5 9.5A6.5 6.5 0 0 1 24 12Z" fill="#FDE68A"/>${cloud}`;
  } else if (iconType === 'cloudy') {
    inner = cloud;
  } else if (iconType === 'fog') {
    inner = `
      ${cloud}
      <line x1="11" y1="39" x2="37" y2="39" stroke="#CBD5E1" stroke-width="2.6" stroke-linecap="round"/>
      <line x1="15" y1="43" x2="33" y2="43" stroke="#CBD5E1" stroke-width="2.4" stroke-linecap="round"/>`;
  } else if (iconType === 'rain') {
    inner = `
      ${cloud}
      <g stroke="#60A5FA" stroke-width="2.4" stroke-linecap="round">
        <line x1="17" y1="38" x2="15" y2="43"/>
        <line x1="24" y1="38" x2="22" y2="43"/>
        <line x1="31" y1="38" x2="29" y2="43"/>
      </g>`;
  } else if (iconType === 'storm') {
    inner = `
      ${cloud}
      <polygon points="24,33 19,41 24,41 22,46 30,38 25,38" fill="#FBBF24"/>`;
  }

  return `<svg viewBox="0 0 48 48" width="${size}" height="${size}" fill="none" aria-hidden="true">${inner}</svg>`;
}

function getCairoHour() {
  const str = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Cairo',
    hour: '2-digit',
    hour12: false
  }).format(new Date());
  return parseInt(str, 10);
}

function updateCairoClock() {
  const now = new Date();
  const formatted = new Intl.DateTimeFormat('ar-EG', {
    timeZone: 'Africa/Cairo',
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  }).format(now);
  document.getElementById('cairo-clock').textContent = `${formatted} · بتوقيت القاهرة`;
}

function skyClassForHour(hour, isDay) {
  if (!isDay) return 'sky-night';
  if (hour >= 5 && hour < 9) return 'sky-morning';
  if (hour >= 17 && hour < 20) return 'sky-dusk';
  return 'sky-day';
}

function parseCityApi(json) {
  const current = {
    temp: json.current.temperature_2m,
    feelsLike: json.current.apparent_temperature,
    humidity: json.current.relative_humidity_2m,
    wind: json.current.wind_speed_10m,
    windDir: json.current.wind_direction_10m,
    code: json.current.weather_code,
    isDay: json.current.is_day === 1,
    time: json.current.time
  };

  const hourly = json.hourly.time.map((t, i) => ({
    time: t,
    temp: json.hourly.temperature_2m[i],
    rainProb: json.hourly.precipitation_probability[i] ?? 0,
    code: json.hourly.weather_code[i],
    isDay: json.hourly.is_day[i] === 1
  }));

  const daily = json.daily.time.map((dateStr, i) => ({
    date: dateStr,
    code: json.daily.weather_code[i],
    max: json.daily.temperature_2m_max[i],
    min: json.daily.temperature_2m_min[i],
    uvMax: json.daily.uv_index_max[i] ?? 0,
    rainProb: json.daily.precipitation_probability_max[i] ?? 0,
    sunrise: json.daily.sunrise[i],
    sunset: json.daily.sunset[i]
  }));

  return { current, hourly, daily };
}

async function fetchWeatherForCity(city) {
  const url =
    `https://api.open-meteo.com/v1/forecast` +
    `?latitude=${city.lat}&longitude=${city.lon}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m,wind_direction_10m` +
    `&hourly=temperature_2m,precipitation_probability,weather_code,is_day` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max` +
    `&timezone=Africa%2FCairo&forecast_days=7`;

  const res = await fetch(url);
  if (!res.ok) throw new Error(`Weather API error (${res.status})`);
  return parseCityApi(await res.json());
}

function showBanner(message) {
  const banner = document.getElementById('status-banner');
  if (!message) {
    banner.classList.add('hidden');
    banner.textContent = '';
    return;
  }
  banner.textContent = message;
  banner.classList.remove('hidden');
}

function formatHourLabel(isoStr, isFirst) {
  if (isFirst) return 'الآن';
  const hour = parseInt(isoStr.slice(11, 13), 10);
  const period = hour >= 12 ? 'م' : 'ص';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12} ${period}`;
}

function formatClockHM(isoStr) {
  const hour = parseInt(isoStr.slice(11, 13), 10);
  const min = isoStr.slice(14, 16);
  const period = hour >= 12 ? 'م' : 'ص';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:${min} ${period}`;
}

function formatDayName(dateStr, index) {
  if (index === 0) return 'اليوم';
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12));
  return new Intl.DateTimeFormat('ar-EG', { weekday: 'long', timeZone: 'UTC' }).format(dt);
}

function renderSunProgress(sunriseIso, sunsetIso, currentIso) {
  const toMins = (iso) => parseInt(iso.slice(11, 13), 10) * 60 + parseInt(iso.slice(14, 16), 10);
  const riseM = toMins(sunriseIso);
  const setM = toMins(sunsetIso);
  const nowM = toMins(currentIso);

  const total = Math.max(1, setM - riseM);
  const pct = Math.max(0, Math.min(100, ((nowM - riseM) / total) * 100));
  const durH = Math.floor(total / 60);
  const durM = total % 60;

  document.getElementById('daylight-duration').textContent = `${durH} س ${durM} د`;
  document.getElementById('sunrise-time').textContent = formatClockHM(sunriseIso);
  document.getElementById('sunset-time').textContent = formatClockHM(sunsetIso);
  document.getElementById('sun-bar-fill').style.width = `${pct}%`;
  document.getElementById('sun-dot').style.insetInlineStart = `${pct}%`;
}

function renderSingleCity(cityKey) {
  const cityMeta = CITIES[cityKey];
  const cityData = state.data[cityKey];
  const { current, hourly, daily } = cityData;
  const today = daily[0];
  const wMeta = getWeatherMeta(current.code);

  const hero = document.getElementById('hero-card');
  const skyClass = skyClassForHour(getCairoHour(), current.isDay);
  hero.className = `hero-card ${skyClass}`;

  document.getElementById('hero-location').textContent = `${cityMeta.name}، مصر`;
  document.getElementById('hero-coords').textContent = cityMeta.subtitle;
  document.getElementById('hero-icon').innerHTML = weatherSvg(wMeta.icon, current.isDay, 58);
  document.getElementById('hero-temp').textContent = fmtTemp(current.temp);
  document.getElementById('hero-condition').textContent = wMeta.label;
  document.getElementById('hero-range').textContent =
    `العظمى: ${fmtTemp(today.max)} · الصغرى: ${fmtTemp(today.min)} · المحسوسة: ${fmtTemp(current.feelsLike)}`;
  document.getElementById('daily-tip-text').textContent = getDailyTip(current, today);

  // Hourly strip starting from current Cairo hour
  const currentPrefix = current.time.slice(0, 13);
  let startIdx = hourly.findIndex((h) => h.time.slice(0, 13) >= currentPrefix);
  if (startIdx < 0) startIdx = 0;
  const next24 = hourly.slice(startIdx, startIdx + 24);

  const hourlyEl = document.getElementById('hourly-strip');
  hourlyEl.innerHTML = next24
    .map((h, i) => {
      const hm = getWeatherMeta(h.code);
      return `
        <div class="hour-item ${i === 0 ? 'is-now' : ''}" role="listitem">
          <span class="hour-time">${formatHourLabel(h.time, i === 0)}</span>
          <span class="hour-icon">${weatherSvg(hm.icon, h.isDay, 26)}</span>
          <span class="hour-temp" dir="ltr">${fmtTemp(h.temp)}</span>
          <span class="hour-rain">${h.rainProb >= 10 ? `${h.rainProb}%` : ''}</span>
        </div>`;
    })
    .join('');

  // Metrics
  document.getElementById('metric-humidity').textContent = `${Math.round(current.humidity)}%`;
  document.getElementById('metric-dew').textContent = humidityNote(current.humidity);
  document.getElementById('metric-wind').textContent = `${Math.round(current.wind)} كم/س`;
  document.getElementById('metric-wind-dir').textContent = `رياح ${windCompass(current.windDir)}`;
  document.getElementById('metric-uv').textContent = today.uvMax.toFixed(1);
  document.getElementById('metric-uv-label').textContent = uvCategory(today.uvMax);
  document.getElementById('metric-rain').textContent = `${Math.round(today.rainProb)}%`;
  document.getElementById('metric-rain-sub').textContent =
    today.rainProb >= 30 ? 'احتمال أمطار اليوم' : 'طقس جاف غالباً';

  // Daylight bar
  renderSunProgress(today.sunrise, today.sunset, current.time);

  // 7-day forecast
  const weekMin = Math.min(...daily.map((d) => d.min));
  const weekMax = Math.max(...daily.map((d) => d.max));
  const span = Math.max(1, weekMax - weekMin);

  const dailyEl = document.getElementById('daily-list');
  dailyEl.innerHTML = daily
    .map((d, idx) => {
      const dm = getWeatherMeta(d.code);
      const leftPct = ((d.min - weekMin) / span) * 100;
      const widthPct = Math.max(8, ((d.max - d.min) / span) * 100);
      return `
        <div class="day-row" role="listitem">
          <span class="day-name">${formatDayName(d.date, idx)}</span>
          <span class="day-icon">${weatherSvg(dm.icon, true, 24)}</span>
          <span class="day-rain">${d.rainProb >= 10 ? `${d.rainProb}%` : ''}</span>
          <span class="day-min" dir="ltr">${fmtTemp(d.min)}</span>
          <div class="range-track" aria-hidden="true">
            <div class="range-fill" style="left:${leftPct.toFixed(1)}%;width:${widthPct.toFixed(1)}%"></div>
          </div>
          <span class="day-max" dir="ltr">${fmtTemp(d.max)}</span>
        </div>`;
    })
    .join('');
}

function renderCompareView() {
  const cardsEl = document.getElementById('compare-cards');
  cardsEl.innerHTML = ['cairo', 'giza']
    .map((key) => {
      const meta = CITIES[key];
      const { current, daily } = state.data[key];
      const today = daily[0];
      const wm = getWeatherMeta(current.code);
      return `
        <article class="compare-card">
          <div class="compare-head">
            <h2 class="compare-city">${meta.name}</h2>
            ${weatherSvg(wm.icon, current.isDay, 32)}
          </div>
          <div class="compare-temp" dir="ltr">${fmtTemp(current.temp)}</div>
          <p class="compare-cond">${wm.label}</p>
          <div class="compare-stats">
            <div class="compare-stat-row"><span>العظمى / الصغرى</span><strong dir="ltr">${fmtTemp(today.max)} / ${fmtTemp(today.min)}</strong></div>
            <div class="compare-stat-row"><span>المحسوسة</span><strong dir="ltr">${fmtTemp(current.feelsLike)}</strong></div>
            <div class="compare-stat-row"><span>الرطوبة</span><strong>${Math.round(current.humidity)}%</strong></div>
            <div class="compare-stat-row"><span>الرياح</span><strong>${Math.round(current.wind)} كم/س</strong></div>
            <div class="compare-stat-row"><span>الأشعة UV</span><strong>${today.uvMax.toFixed(1)}</strong></div>
          </div>
        </article>`;
    })
    .join('');

  const cDaily = state.data.cairo.daily;
  const gDaily = state.data.giza.daily;
  const tableEl = document.getElementById('compare-table');
  tableEl.innerHTML = `
    <div class="compare-day-row head">
      <span>اليوم</span>
      <span class="compare-cell">القاهرة</span>
      <span class="compare-cell">الجيزة</span>
    </div>
    ${cDaily
      .map((cd, i) => {
        const gd = gDaily[i];
        return `
          <div class="compare-day-row">
            <span class="day-name">${formatDayName(cd.date, i)}</span>
            <span class="compare-cell">${weatherSvg(getWeatherMeta(cd.code).icon, true, 18)} <span dir="ltr"><strong>${fmtTemp(cd.max)}</strong> / ${fmtTemp(cd.min)}</span></span>
            <span class="compare-cell">${weatherSvg(getWeatherMeta(gd.code).icon, true, 18)} <span dir="ltr"><strong>${fmtTemp(gd.max)}</strong> / ${fmtTemp(gd.min)}</span></span>
          </div>`;
      })
      .join('')}`;
}

function render() {
  if (!state.data) return;

  document.getElementById('unit-toggle').textContent = state.unit === 'C' ? '°م' : '°ف';
  document.getElementById('tab-temp-cairo').textContent = fmtTemp(state.data.cairo.current.temp);
  document.getElementById('tab-temp-giza').textContent = fmtTemp(state.data.giza.current.temp);

  document.querySelectorAll('.city-tab').forEach((btn) => {
    const active = btn.dataset.view === state.view;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  const singleView = document.getElementById('single-city-view');
  const compareView = document.getElementById('compare-view');

  if (state.view === 'compare') {
    singleView.classList.add('hidden');
    compareView.classList.remove('hidden');
    renderCompareView();
  } else {
    compareView.classList.add('hidden');
    singleView.classList.remove('hidden');
    renderSingleCity(state.view);
  }

  if (state.updatedAt) {
    const t = new Intl.DateTimeFormat('ar-EG', {
      hour: 'numeric',
      minute: '2-digit'
    }).format(new Date(state.updatedAt));
    document.getElementById('last-updated').textContent = `آخر تحديث ${t} · Open-Meteo`;
  }
}

async function refreshWeather(isManual = false) {
  const btn = document.getElementById('refresh-btn');
  btn.classList.add('spinning');
  try {
    const [cairo, giza] = await Promise.all([
      fetchWeatherForCity(CITIES.cairo),
      fetchWeatherForCity(CITIES.giza)
    ]);
    state.data = { cairo, giza };
    state.updatedAt = Date.now();
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ data: state.data, updatedAt: state.updatedAt }));
    showBanner('');
    render();
  } catch (err) {
    if (state.data) {
      showBanner('لا يوجد اتصال بالإنترنت حالياً — يتم عرض آخر توقعات محفوظة.');
    } else {
      showBanner('تعذر تحميل بيانات الطقس الآن. تأكد من الاتصال بالإنترنت واضغط على زر التحديث.');
    }
    if (isManual) console.error(err);
  } finally {
    btn.classList.remove('spinning');
  }
}

function hydrateFromCache() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.data && parsed.data.cairo && parsed.data.giza) {
      state.data = parsed.data;
      state.updatedAt = parsed.updatedAt;
      render();
    }
  } catch {
    // ignore corrupt cache
  }
}

function bindEvents() {
  document.querySelectorAll('.city-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.view = btn.dataset.view;
      render();
    });
  });

  document.getElementById('unit-toggle').addEventListener('click', () => {
    state.unit = state.unit === 'C' ? 'F' : 'C';
    localStorage.setItem(UNIT_KEY, state.unit);
    render();
  });

  document.getElementById('refresh-btn').addEventListener('click', () => {
    refreshWeather(true);
  });

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredPrompt = e;
    document.getElementById('install-btn').classList.remove('hidden');
  });

  document.getElementById('install-btn').addEventListener('click', async () => {
    if (!state.deferredPrompt) return;
    state.deferredPrompt.prompt();
    await state.deferredPrompt.userChoice;
    state.deferredPrompt = null;
    document.getElementById('install-btn').classList.add('hidden');
  });
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
}

updateCairoClock();
setInterval(updateCairoClock, 30000);
bindEvents();
hydrateFromCache();
refreshWeather(false);
registerServiceWorker();
