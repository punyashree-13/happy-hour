# Happy Hour Right Now

A calm, single-page site that tells you which bars are running their happy hour **right now** (or starting soon, or any of the next 5 days), sorted by walking distance from wherever you are.

No backend, no accounts, no build step. Just open `index.html` through a local server.

## Run locally

```powershell
# from C:\Project
python -m http.server 8000
```

Then open http://localhost:8000.

> **Why a server, not double-clicking the file?** Browsers block `fetch("./bars.json")` over `file://`. Any local server works — `python -m http.server`, `npx serve`, the VS Code "Live Server" extension, etc.

## Layout

- **Top (sticky):** centered digital clock, search bar + location chooser, horizontally-scrolling filter pills (Active now, Starting soon, Anytime today, Anytime tomorrow, plus 4 named upcoming days).
- **Body (scrolls):** soft-card rows. Left: place icon, name (bold), distance below in parentheses. Right: status text (e.g. "Active now / until 7:00 PM" or "Starts 5:00 PM / for 3h") and a 🗺️ button that opens Google Maps.
- Active rows are highlighted with a pale-green tint; the **Active now** pill is highlighted by default.

## Filters

- **Active now** — bars whose happy hour is running right this minute.
- **Starting soon** — bars whose happy hour begins within the next 60 minutes.
- **Anytime today** — every bar with a window today (active, upcoming, or already ended).
- **Anytime tomorrow / Anytime on May 9 / …** — bars with any window scheduled for that future day.

The pill row scrolls horizontally on small screens and auto-regenerates daily.

## Location & distance

Click **📍 Choose a location** in the top-right.

- **Use current location** — calls your browser's geolocation API (you'll see a permission prompt).
- **Enter address or city** — geocoded via the free [OpenStreetMap Nominatim](https://nominatim.org/) service.

Distance is shown as walking minutes (assuming ~80 m/min ≈ 4.8 km/h). Without a location set, distances show as "distance unknown" and rows sort by status then name.

## Configuration

Open `app.js` and edit the `CONFIG` block:

```js
const CONFIG = {
  soonWindowMinutes: 60,         // "Starting soon" threshold
  refreshIntervalMs: 60 * 1000,  // re-render cadence
  clockTickMs: 1000,             // clock update cadence
  futureDaysToShow: 4,           // additional named-date pills after "tomorrow"
  walkingMetersPerMinute: 80,    // for distance → minutes
  nominatimUrl: "https://nominatim.openstreetmap.org/search",
};
```

## Adding or editing a bar

Bars live in `bars.json`. Each entry:

```json
{
  "id": "the-foundry",
  "name": "The Foundry",
  "category": "cocktail",
  "neighborhood": "Downtown",
  "address": "123 Main St",
  "lat": 40.7150,
  "lng": -74.0050,
  "website": "https://thefoundry.example",
  "happyHours": [
    {
      "days": [1, 2, 3, 4, 5],
      "start": "16:00",
      "end": "19:00",
      "deals": ["$5 wells", "$3 drafts", "Half-off apps"]
    }
  ]
}
```

| Field | Notes |
|---|---|
| `id` | Unique kebab-case string. |
| `category` | One of `cocktail`, `beer`, `brewery`, `wine`, `sports`, `brunch`, `gastropub`, `lounge`, `dive`, `music`, `rooftop`. Drives the icon next to the name. |
| `lat` / `lng` | Required for distance sort. Leave both at `0` to opt out. |
| `days` | JS day numbers — **0 = Sunday**, 1 = Monday, …, 6 = Saturday. |
| `start` / `end` | 24-hour `HH:MM` strings, **local time**. |
| Cross-midnight | If `end < start` (e.g. `"22:00"` → `"01:00"`), the window is treated as crossing midnight. |
| `deals` | Short human-readable strings. |

A bar can have multiple `happyHours` entries — useful for separate weekend brunch and late-night windows.

## Time-travel mode

Append `?now=ISO-DATETIME` to the URL to pretend it's a different time:

```
http://localhost:8000/?now=2026-05-07T17:30   # Thu 5:30 PM
http://localhost:8000/?now=2026-05-09T00:30   # Sat 12:30 AM (cross-midnight test)
```

## Deploying

Pure static — drop the folder onto **Netlify** ([app.netlify.com/drop](https://app.netlify.com/drop)), enable **GitHub Pages** on a repo, run `vercel`, or use **Cloudflare Pages**. All free.

## File map

```
index.html   # Sticky header (clock, search, location, pills) + scrollable list
style.css    # Cream/beige + pastel theme, soft white cards, brown text
app.js       # ES module: time + geo + filter logic + render loop
bars.json    # Hand-curated dataset
```

## Verification

1. **Logic** — DevTools console:
   ```js
   _app.isWindowActive(
     { days: [1,2,3,4,5], start: "16:00", end: "19:00" },
     new Date("2026-05-07T17:00")
   )  // → true
   ```
2. **Cross-midnight** — `?now=2026-05-09T00:30` (Saturday 12:30 AM): The Corner Pub's Friday 23:00–01:30 window should still be Active.
3. **Day pills** — click "Anytime on May 9": Brunch Club, Neon Lounge, Rooftop Vista, Back Porch, Thirsty Thursdays should appear (Saturday windows).
4. **Distance sort** — set location, confirm rows reorder ascending by minutes-away.
5. **Search** — type "wine" in the search bar; only The Olive Bar remains.
6. **Refresh** — leave the tab open across a window-end boundary; the bar should drop out automatically.
