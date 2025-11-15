// script.js — ClearSky Weather App (Open-Meteo: geocoding + forecast)
// No API key required.

const $ = sel => document.querySelector(sel);
const $all = sel => document.querySelectorAll(sel);

const searchForm = $('#searchForm');
const cityInput = $('#cityInput');
const card = $('#card');
const loading = $('#loading');
const errorBox = $('#error');

const placeEl = $('#place');
const timeEl = $('#time');
const tempValEl = $('#tempVal');
const descEl = $('#desc');
const windEl = $('#wind');
const pressureEl = $('#pressure');
const humidityEl = $('#humidity');
const forecastEl = $('#forecast');

const CACHE_KEY = 'clearsky_cache_v1';
const CACHE_TTL = 1000 * 60 * 10; // 10 minutes

// helper: show/hide
function show(el){ el.classList.remove('hidden'); }
function hide(el){ el.classList.add('hidden'); }

// weather code mapping (simple)
const weatherCodeMap = {
  0: ['Clear', 'Sunny'],
  1: ['Mainly clear', 'Mostly clear'],
  2: ['Partly cloudy', 'Partly cloudy'],
  3: ['Overcast', 'Overcast'],
  45: ['Fog', 'Fog'],
  48: ['Depositing rime fog', 'Fog'],
  51: ['Light drizzle', 'Drizzle'],
  53: ['Moderate drizzle', 'Drizzle'],
  55: ['Dense drizzle', 'Drizzle'],
  61: ['Slight rain', 'Rain'],
  63: ['Moderate rain', 'Rain'],
  65: ['Heavy rain', 'Rain'],
  71: ['Light snow', 'Snow'],
  73: ['Moderate snow', 'Snow'],
  75: ['Heavy snow', 'Snow'],
  80: ['Rain showers', 'Showers'],
  95: ['Thunderstorm', 'Thunder'],
  // add more as needed
};

function codeToDesc(code){
  return (weatherCodeMap[code] && weatherCodeMap[code][0]) || 'Unknown';
}

// caching wrapper
function setCache(key, data){
  const payload = { ts: Date.now(), data };
  localStorage.setItem(key, JSON.stringify(payload));
}
function getCache(key){
  try {
    const raw = localStorage.getItem(key);
    if(!raw) return null;
    const obj = JSON.parse(raw);
    if(Date.now() - obj.ts > CACHE_TTL) {
      localStorage.removeItem(key);
      return null;
    }
    return obj.data;
  } catch(e){ return null; }
}

// geocode: get first result for city name
async function geocodeCity(city){
  const q = encodeURIComponent(city);
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${q}&count=1&language=en&format=json`;
  const res = await fetch(url);
  if(!res.ok) throw new Error('Failed geocoding');
  const json = await res.json();
  if(!json.results || json.results.length === 0) throw new Error('City not found');
  return json.results[0]; // {name, latitude, longitude, country, timezone}
}

// fetch weather from open-meteo
async function fetchWeather(lat, lon, timezone='auto'){
  // Request current weather + 7-day daily forecast (max/min + weathercode)
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      `&current_weather=true&daily=temperature_2m_max,temperature_2m_min,weathercode&timezone=${encodeURIComponent(timezone)}`;
  const res = await fetch(url);
  if(!res.ok) throw new Error('Failed fetching weather');
  return res.json();
}

function renderWeather(place, geo, weather){
  placeEl.textContent = `${geo.name}, ${geo.country || geo.country_code || ''}`.trim();
  const cw = weather.current_weather;
  const now = new Date(cw.time);
  timeEl.textContent = now.toLocaleString();

  tempValEl.textContent = `${Math.round(cw.temperature)}°C`;
  descEl.textContent = codeToDesc(cw.weathercode);
  windEl.textContent = `${(cw.windspeed ?? '—')} km/h`;
  pressureEl.textContent = '— hPa'; // Open-meteo current_weather doesn't include pressure; left as placeholder
  humidityEl.textContent = '—'; // humidity not provided in current_weather endpoint

  // daily forecast
  forecastEl.innerHTML = '';
  const days = weather.daily.time || [];
  for(let i=0;i<days.length;i++){
    const d = days[i];
    const max = weather.daily.temperature_2m_max[i];
    const min = weather.daily.temperature_2m_min[i];
    const code = weather.daily.weathercode[i];
    const date = new Date(d);
    const dayName = date.toLocaleDateString(undefined,{weekday:'short'});
    const html = `
      <div class="day" role="article" aria-label="Forecast for ${d}">
        <div class="d">${dayName}</div>
        <div class="t">${Math.round(max)}° / ${Math.round(min)}°</div>
        <div class="s">${codeToDesc(code)}</div>
      </div>`;
    forecastEl.insertAdjacentHTML('beforeend', html);
  }
}

// main search handler
async function doSearch(city){
  try{
    hide(errorBox);
    show(loading);
    hide(card);

    const cacheKey = `${CACHE_KEY}_${city.toLowerCase()}`;
    const cached = getCache(cacheKey);
    if(cached){
      renderWeather(city, cached.geo, cached.weather);
      hide(loading);
      show(card);
      return;
    }

    const geo = await geocodeCity(city);
    const weather = await fetchWeather(geo.latitude, geo.longitude, geo.timezone || 'auto');

    // store some trimmed data in cache
    setCache(cacheKey, { geo, weather });

    renderWeather(city, geo, weather);
    hide(loading);
    show(card);
  } catch(err){
    hide(loading);
    hide(card);
    errorBox.textContent = err.message || 'Something went wrong';
    show(errorBox);
  }
}

// form submit
searchForm.addEventListener('submit', e=>{
  e.preventDefault();
  const city = cityInput.value.trim();
  if(!city) return;
  doSearch(city);
});

// optional: prefill with user's city via geolocation (best-effort)
(async function tryDefault(){
  const last = getCache(CACHE_KEY + '_last_city');
  if(last){
    cityInput.value = last;
    doSearch(last);
    return;
  }
  // no default; show a friendly placeholder
  hide(loading);
})();
