// Happy Hour Right Now — single-page app
// Pure frontend. No build step.

const CONFIG = {
  soonWindowMinutes: 60,
  refreshIntervalMs: 60 * 1000,
  clockTickMs: 1000,
  futureDaysToShow: 4,            // After tomorrow, this many additional named days
  walkingMetersPerMinute: 80,     // ≈ 4.8 km/h walking pace
  nominatimUrl: "https://nominatim.openstreetmap.org/search",
};

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const CATEGORY_ICONS = {
  cocktail: "🍸",
  beer: "🍺",
  brewery: "🍺",
  wine: "🍷",
  sports: "🏈",
  brunch: "🥞",
  gastropub: "🍴",
  lounge: "🎶",
  dive: "🎯",
  music: "🎵",
  rooftop: "🌇",
  default: "🍻",
};

const STATE = {
  filter: "active",      // "active" | "soon" | "today" | "day:YYYY-MM-DD"
  search: "",
  userLocation: null,    // { lat, lng, label }
  bars: [],
};

// =================== Time helpers ===================

let _timeAnchor = null;       // fake "now" in milliseconds
let _timeAnchorReal = null;   // real Date.now() captured when anchor was set

function initTimeTravel() {
  const params = new URLSearchParams(location.search);
  const fake = params.get("now");
  if (fake) {
    const d = new Date(fake);
    if (!Number.isNaN(d.getTime())) {
      _timeAnchor = d.getTime();
      _timeAnchorReal = Date.now();
    }
  }
}

function getNow() {
  if (_timeAnchor !== null) {
    return new Date(_timeAnchor + (Date.now() - _timeAnchorReal));
  }
  return new Date();
}

function isTimeTravelling() {
  return _timeAnchor !== null;
}

function parseTime(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function minutesOf(date) {
  return date.getHours() * 60 + date.getMinutes();
}

function fmtClockShort(date) {
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function fmtClockDigital(date) {
  return date.toLocaleTimeString([], {
    hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
  });
}

function fmtDuration(min) {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function addDays(date, n) {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}

function localDateKey(date) {
  // YYYY-MM-DD using local-time fields (avoids UTC drift)
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function dateFromKey(key) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

// =================== Geo helpers ===================

function haversineMeters(a, b) {
  const R = 6371000;
  const toRad = (x) => (x * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function distanceMinutes(bar, userLoc) {
  if (!userLoc || !bar.lat || !bar.lng) return null;
  const meters = haversineMeters(userLoc, bar);
  return Math.round(meters / CONFIG.walkingMetersPerMinute);
}

function fmtDistance(min) {
  if (min == null) return "distance unknown";
  if (min < 1) return "<1 min away";
  if (min === 1) return "1 min away";
  if (min < 60) return `${min} mins away`;
  const km = (min * CONFIG.walkingMetersPerMinute) / 1000;
  return `${km.toFixed(1)} km away`;
}

// Centroid of all bars with valid coordinates — used as a default "demo" location
// so distances render meaningfully on first load before the user sets their own.
function bareCentroid(bars) {
  const valid = bars.filter((b) => b.lat && b.lng);
  if (valid.length === 0) return null;
  const lat = valid.reduce((s, b) => s + b.lat, 0) / valid.length;
  const lng = valid.reduce((s, b) => s + b.lng, 0) / valid.length;
  return { lat, lng, label: "Demo location" };
}

// =================== Window logic ===================

export function isWindowActive(win, now) {
  const startMin = parseTime(win.start);
  const endMin = parseTime(win.end);
  const today = now.getDay();
  const yesterday = (today + 6) % 7;
  const nowMin = minutesOf(now);

  if (endMin > startMin) {
    return win.days.includes(today) && nowMin >= startMin && nowMin < endMin;
  }
  // Cross-midnight window
  const startedToday = win.days.includes(today) && nowMin >= startMin;
  const startedYesterday = win.days.includes(yesterday) && nowMin < endMin;
  return startedToday || startedYesterday;
}

export function minutesUntilEnd(win, now) {
  const startMin = parseTime(win.start);
  const endMin = parseTime(win.end);
  const nowMin = minutesOf(now);
  if (endMin > startMin) return endMin - nowMin;
  return nowMin >= startMin ? 24 * 60 - nowMin + endMin : endMin - nowMin;
}

export function windowDurationMin(win) {
  const s = parseTime(win.start);
  const e = parseTime(win.end);
  return e > s ? e - s : 24 * 60 - s + e;
}

export function activeWindow(bar, now) {
  return bar.happyHours.find((w) => isWindowActive(w, now)) || null;
}

// Returns { window, minutesAhead } for the soonest upcoming start, or null.
export function nextWindow(bar, now) {
  const today = now.getDay();
  const nowMin = minutesOf(now);
  let best = null;

  for (const win of bar.happyHours) {
    const startMin = parseTime(win.start);
    for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
      const targetDay = (today + dayOffset) % 7;
      if (!win.days.includes(targetDay)) continue;
      const minutesAhead = dayOffset * 24 * 60 + startMin - nowMin;
      if (minutesAhead < 0) continue;
      if (!best || minutesAhead < best.minutesAhead) {
        best = { window: win, minutesAhead };
      }
    }
  }
  return best;
}

// Earliest window happening on a specific date.
function firstWindowOnDate(bar, date) {
  const dow = date.getDay();
  const wins = bar.happyHours.filter((w) => w.days.includes(dow));
  if (wins.length === 0) return null;
  wins.sort((a, b) => parseTime(a.start) - parseTime(b.start));
  return wins[0];
}

// =================== Filter & status ===================

function categorize(bar, now) {
  if (activeWindow(bar, now)) return "active";
  const next = nextWindow(bar, now);
  if (next && next.minutesAhead <= CONFIG.soonWindowMinutes) return "soon";
  return "later";
}

function passesFilter(bar, now) {
  const f = STATE.filter;
  if (f === "active") return categorize(bar, now) === "active";
  if (f === "soon") return categorize(bar, now) === "soon";
  if (f === "today") {
    return bar.happyHours.some((w) => w.days.includes(now.getDay()));
  }
  if (f.startsWith("day:")) {
    const date = dateFromKey(f.slice(4));
    return bar.happyHours.some((w) => w.days.includes(date.getDay()));
  }
  return true;
}

function statusFor(bar, now) {
  const f = STATE.filter;

  if (f === "active") {
    const win = activeWindow(bar, now);
    if (!win) return null;
    const endsAt = new Date(now.getTime() + minutesUntilEnd(win, now) * 60000);
    return {
      cls: "is-active",
      text: "Active now",
      sub: `until ${fmtClockShort(endsAt)}`,
    };
  }

  if (f === "soon") {
    const next = nextWindow(bar, now);
    if (!next) return null;
    const startsAt = new Date(now.getTime() + next.minutesAhead * 60000);
    return {
      cls: "is-soon",
      text: `Starts ${fmtClockShort(startsAt)}`,
      sub: `for ${fmtDuration(windowDurationMin(next.window))}`,
    };
  }

  if (f === "today") {
    const aw = activeWindow(bar, now);
    if (aw) {
      const endsAt = new Date(now.getTime() + minutesUntilEnd(aw, now) * 60000);
      return {
        cls: "is-active",
        text: "Active now",
        sub: `until ${fmtClockShort(endsAt)}`,
      };
    }
    const win = firstWindowOnDate(bar, now);
    if (!win) return null;
    const startMin = parseTime(win.start);
    const startsAt = new Date(now);
    startsAt.setHours(0, 0, 0, 0);
    startsAt.setMinutes(startMin);

    if (minutesOf(now) >= parseTime(win.end) && parseTime(win.end) > startMin) {
      const endedAt = new Date(now);
      endedAt.setHours(0, 0, 0, 0);
      endedAt.setMinutes(parseTime(win.end));
      return {
        cls: "",
        text: `Ended ${fmtClockShort(endedAt)}`,
        sub: `was ${fmtDuration(windowDurationMin(win))}`,
      };
    }

    return {
      cls: minutesOf(now) >= startMin ? "is-active" : "",
      text: `Starts ${fmtClockShort(startsAt)}`,
      sub: `for ${fmtDuration(windowDurationMin(win))}`,
    };
  }

  if (f.startsWith("day:")) {
    const date = dateFromKey(f.slice(4));
    const win = firstWindowOnDate(bar, date);
    if (!win) return null;
    const startsAt = new Date(date);
    startsAt.setMinutes(parseTime(win.start));
    return {
      cls: "",
      text: `Starts ${fmtClockShort(startsAt)}`,
      sub: `for ${fmtDuration(windowDurationMin(win))}`,
    };
  }

  return null;
}

// =================== Pills ===================

function buildPills(now) {
  const today = startOfDay(now);
  const pills = [
    { id: "active", label: "Active now" },
    { id: "soon", label: "Starting soon" },
    { id: "today", label: "Anytime today" },
    { id: `day:${localDateKey(addDays(today, 1))}`, label: "Anytime tomorrow" },
  ];
  for (let i = 2; i <= 1 + CONFIG.futureDaysToShow; i++) {
    const d = addDays(today, i);
    pills.push({
      id: `day:${localDateKey(d)}`,
      label: `Anytime on ${MONTH_NAMES[d.getMonth()]} ${d.getDate()}`,
    });
  }
  return pills;
}

function renderPills(now) {
  const bar = document.getElementById("filter-bar");
  bar.innerHTML = "";
  for (const p of buildPills(now)) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "filter-pill";
    btn.dataset.filter = p.id;
    btn.textContent = p.label;
    if (p.id === STATE.filter) btn.classList.add("active");
    btn.addEventListener("click", () => {
      STATE.filter = p.id;
      renderPills(getNow());
      renderList(getNow());
    });
    bar.appendChild(btn);
  }
}

// =================== Rendering ===================

function gMapsUrl(bar) {
  const q = encodeURIComponent(`${bar.name}, ${bar.address}`);
  return `https://www.google.com/maps/search/?api=1&query=${q}`;
}

function iconFor(bar) {
  return CATEGORY_ICONS[bar.category] || CATEGORY_ICONS.default;
}

function matchesSearch(bar) {
  if (!STATE.search) return true;
  const q = STATE.search.toLowerCase();
  return (
    bar.name.toLowerCase().includes(q) ||
    (bar.neighborhood || "").toLowerCase().includes(q) ||
    (bar.category || "").toLowerCase().includes(q)
  );
}

function placeRow(bar, status, now) {
  const li = document.createElement("li");
  li.className = "place-row";
  if (status?.cls === "is-active") li.classList.add("is-active");
  if (status?.cls === "is-soon") li.classList.add("is-soon");

  // ----- Left column -----
  const info = document.createElement("div");
  info.className = "place-info";

  const nameEl = document.createElement("div");
  nameEl.className = "place-name";
  const iconSpan = document.createElement("span");
  iconSpan.className = "place-icon";
  iconSpan.setAttribute("aria-hidden", "true");
  iconSpan.textContent = iconFor(bar);
  const nameSpan = document.createElement("span");
  nameSpan.className = "name";
  nameSpan.textContent = bar.name;
  nameEl.append(iconSpan, nameSpan);

  const distEl = document.createElement("div");
  distEl.className = "place-distance";
  const distMin = distanceMinutes(bar, STATE.userLocation);
  distEl.textContent = `(${fmtDistance(distMin)})`;
  if (distMin == null) distEl.classList.add("no-distance");

  info.append(nameEl, distEl);

  // ----- Right column -----
  const right = document.createElement("div");
  right.className = "place-status";

  const wrap = document.createElement("div");
  wrap.className = "status-text-wrap";
  if (status) {
    const t = document.createElement("div");
    t.className = "status-text";
    t.textContent = status.text;
    const s = document.createElement("div");
    s.className = "status-sub";
    s.textContent = status.sub;
    wrap.append(t, s);
  } else {
    const empty = document.createElement("div");
    empty.className = "status-empty";
    empty.textContent = "—";
    wrap.append(empty);
  }

  const map = document.createElement("a");
  map.className = "map-icon";
  map.href = gMapsUrl(bar);
  map.target = "_blank";
  map.rel = "noopener";
  map.setAttribute("aria-label", `Open ${bar.name} in Google Maps`);
  map.title = "Open in Google Maps";
  map.textContent = "🗺️";

  right.append(wrap, map);

  li.append(info, right);
  return li;
}

function renderClock(now) {
  const el = document.getElementById("clock");
  el.textContent = fmtClockDigital(now);
  if (isTimeTravelling()) {
    el.classList.add("time-travelling");
    el.title = "Time-travel mode (?now=…)";
  }
}

function renderList(now) {
  const list = document.getElementById("place-list");
  const empty = document.getElementById("empty-state");
  list.innerHTML = "";

  const visible = STATE.bars
    .filter((b) => matchesSearch(b))
    .filter((b) => passesFilter(b, now))
    .map((b) => ({ bar: b, status: statusFor(b, now) }))
    .filter((entry) => entry.status !== null);

  // Sort: by distance asc (nulls last), then by status priority (active first), then name.
  const statusRank = (s) =>
    s?.cls === "is-active" ? 0 : s?.cls === "is-soon" ? 1 : 2;
  visible.sort((a, b) => {
    const da = distanceMinutes(a.bar, STATE.userLocation);
    const db = distanceMinutes(b.bar, STATE.userLocation);
    if (da == null && db == null) {
      const r = statusRank(a.status) - statusRank(b.status);
      if (r !== 0) return r;
      return a.bar.name.localeCompare(b.bar.name);
    }
    if (da == null) return 1;
    if (db == null) return -1;
    if (da !== db) return da - db;
    return a.bar.name.localeCompare(b.bar.name);
  });

  for (const { bar, status } of visible) {
    list.appendChild(placeRow(bar, status, now));
  }

  if (visible.length === 0) {
    empty.hidden = false;
    const msg = empty.querySelector(".empty-msg");
    if (STATE.search) {
      msg.textContent = `No bars match "${STATE.search}" for this filter.`;
    } else if (STATE.filter === "active") {
      msg.textContent =
        "Nothing's running right now. Try 'Starting soon' or 'Anytime today'.";
    } else {
      msg.textContent = "No happy hours match this filter.";
    }
  } else {
    empty.hidden = true;
  }

  document.getElementById("last-updated").textContent =
    `Updated ${fmtClockShort(now)}`;
}

// =================== Location ===================

function applyLocation(loc) {
  STATE.userLocation = loc;
  document.getElementById("location-label").textContent =
    loc ? loc.label : "Choose a location";
  const status = document.getElementById("location-status");
  if (status) status.textContent = "";
}

function setLocation(loc) {
  applyLocation(loc);
  const picker = document.getElementById("location-picker");
  if (picker) picker.removeAttribute("open");
  renderList(getNow());
}

function useCurrentLocation() {
  const status = document.getElementById("location-status");
  if (!navigator.geolocation) {
    status.textContent = "Geolocation isn't supported by this browser.";
    return;
  }
  status.textContent = "Locating…";
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      setLocation({
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        label: "Current location",
      });
    },
    (err) => {
      status.textContent = `Could not get location: ${err.message}`;
    },
    { enableHighAccuracy: false, timeout: 8000 }
  );
}

async function geocode(query) {
  const url = `${CONFIG.nominatimUrl}?q=${encodeURIComponent(query)}&format=json&limit=1`;
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`Geocoding failed (${res.status})`);
  const data = await res.json();
  if (!data || data.length === 0) throw new Error("No results found");
  const hit = data[0];
  return {
    lat: parseFloat(hit.lat),
    lng: parseFloat(hit.lon),
    label: hit.display_name.split(",").slice(0, 2).join(",").trim(),
  };
}

async function manualLocation(query) {
  const status = document.getElementById("location-status");
  if (!query.trim()) return;
  status.textContent = "Looking up address…";
  try {
    const loc = await geocode(query.trim());
    setLocation(loc);
  } catch (err) {
    status.textContent = err.message || "Could not find that address.";
  }
}

// =================== Bootstrap ===================

async function init() {
  initTimeTravel();
  const now0 = getNow();
  renderClock(now0);
  renderPills(now0);

  try {
    const res = await fetch("./bars.json");
    STATE.bars = await res.json();
  } catch (err) {
    console.error("Failed to load bars.json:", err);
    document.getElementById("empty-state").hidden = false;
    document.querySelector(".empty-msg").textContent =
      "Could not load bar data. Make sure bars.json is reachable (run a local server).";
    return;
  }

  // Auto-set a "Demo location" centered on the bar cluster so distances render
  // meaningfully out of the box. The user can override via the picker.
  if (!STATE.userLocation) {
    const demo = bareCentroid(STATE.bars);
    if (demo) applyLocation(demo);
  }

  // Search
  document.getElementById("search").addEventListener("input", (e) => {
    STATE.search = e.target.value;
    renderList(getNow());
  });

  // Location
  document
    .getElementById("use-current")
    .addEventListener("click", useCurrentLocation);
  document.getElementById("manual-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const v = document.getElementById("manual-input").value;
    manualLocation(v);
  });

  // Click outside the location picker to close it
  document.addEventListener("click", (e) => {
    const picker = document.getElementById("location-picker");
    if (picker && picker.hasAttribute("open") && !picker.contains(e.target)) {
      picker.removeAttribute("open");
    }
  });

  renderList(getNow());

  // Tickers
  setInterval(() => renderClock(getNow()), CONFIG.clockTickMs);
  setInterval(() => {
    const now = getNow();
    renderPills(now); // regenerates daily-anchored pills if the date rolls over
    renderList(now);
  }, CONFIG.refreshIntervalMs);

  // Console handle for testing
  window._app = {
    isWindowActive,
    minutesUntilEnd,
    nextWindow,
    activeWindow,
    windowDurationMin,
    STATE,
    getNow,
  };
}

init();
