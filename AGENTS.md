# AGENTS.md: DhafraCleans (AI reference for Claude & Qwen)

Al Dhafra (Abu Dhabi) waste reporting + Tadweer cleanup + gamification prototype.
**Stack:** plain HTML5 / CSS3 / vanilla ES6+. Plain `<script>` tags only. No npm, no bundlers, no ES modules. Must work from `file://`.

## File Map

index.html landing: hero + stat cards + login (name/role) + top-3 preview
report.html citizen form: photo, GPS, category, weight
rewards.html PUBLIC leaderboard (podium + table) + badges
volunteers.html cleanup events: list, join, create
admin.html Leaflet map review: Approve/Reject, set zone, mark Cleaned (after-photo proof), priority queue, Tadweer run planner, habitat + hotspot layers
impact.html outcome KPIs, habitat table, recurring hotspots, before/after proof gallery + citizen verify, GeoJSON/CSV export
css/style.css all styles (single file, CSS variables)
js/firebase.js data layer -> window.DhafraDB (load FIRST, after Firebase compat CDN scripts)
js/geo.js window.DhafraGeo: habitats, habitatFor, priority, isRepeat, hotspots, planRoute (pure, no data calls)
js/impact.js impact.html logic
js/app.js shared: navbar render, user pill, login modal, hero stats, toasts bootstrap
js/reports.js report.html logic (GPS, compress, submit)
js/rewards.js leaderboard render + badges
js/admin.js Leaflet map, status/zone actions
js/volunteers.js events UI

Script order per page: Firebase compat CDN (app + firestore, v10 `-compat.js`) -> `js/firebase.js` -> `js/geo.js` -> `js/app.js` -> page script.
Leaflet via CDN (CSS+JS) on `report.html` (optional pin picker) and `admin.html`.

## Backend Mode
`firebaseConfig.apiKey === "YOUR_API_KEY"` -> **localStorage** (`dhafra_<collection>`, `dhafra_current`).
Otherwise Firestore (compat SDK). Same API either way. `DhafraDB.mode` = `"local"` | `"firebase"`.
Photos are stored as base64 JPEG (< 120 KB) **inside the report doc** (no Firebase Storage).
Seed is idempotent (fixed ids) and runs once if `users` is empty.

## Firestore Collections
- `users`: `{id, name, role, points, createdAt}` (id = slug of name; role: `Citizen|Volunteer|Admin`)
- `reports`: `{id, userId, userName, category, weight, lat, lng, locationName, description, photo, status, zone, pointsApproved, pointsCleaned, createdAt, updatedAt, habitat, afterPhoto, cleanedAt, verified(null|true|false), verifiedBy, verifiedAt, pointsVerified, reopenCount, reopenNote, reopenedBy}` (new fields optional; old docs still work)
  - category: `Plastic|Metal|Glass|Paper|General waste|Other`
  - status: `Pending|Approved|Scheduled|In Progress|Cleaned|Rejected`
  - zone: `null|"Red"|"Yellow"` (Red = sensitive habitat; Yellow = public area, 5 pins within 5 km cluster)
- `cleanupEvents`: `{id, title, location, lat, lng, date, status("Scheduled"|"Completed"), volunteers[names], pointsAwarded, createdBy, createdAt}`
- `collectionRequests`: `{id, userName, reportId, note, status, createdAt}`

## window.DhafraDB API (all async unless noted)
| Method | Returns |
|---|---|
| `ready` (Promise) | resolves after init + seed |
| `mode` (string, sync) | `"local"` / `"firebase"` |
| `getCurrentUser()` | user or `null` (points refreshed) |
| `loginUser(name, role)` | user (creates if new) |
| `logoutUser()` | void |
| `getUsers()` | users sorted by points desc |
| `getReports()` | reports, newest first |
| `addReport(data)` | saved report (status `Pending`) |
| `updateReportStatus(id, status, zone, extra?)` | updated report; awards points once; `extra.afterPhoto` stored when Cleaned |
| `verifyCleanup(id, userName, ok, note?)` | ok: verified + 10 pts once; not ok: reopens (status Approved, reopenCount++) |
| `getEvents()` / `addEvent(data)` | events / saved event |
| `joinEvent(eventId, userName)` | updated event (no duplicates) |
| `completeEvent(eventId)` | updated event; +50 to each volunteer once |
| `getRequests()` / `addRequest(data)` | collectionRequests |
| `getStats()` | `{totalReports, completedCleanups, totalWeight, totalVolunteers}` |
| `compressImage(file, maxWidth=800, quality=0.7)` | base64 JPEG data URL (< ~120 KB) |
| `showToast(message, type)` (sync) | `type`: `success|error|info|warning` |

## Point Rules (enforced in `updateReportStatus` / `completeEvent`)
- Approved: **+5**; user's first approved report: **+10** bonus (= **15** total)
- Cleaned (Tadweer): **+25**
- Volunteer event completed: **+50** per joined volunteer
- Cleanup verified by a citizen: **+10** (once per report)
- Duplicate payout is blocked by `pointsApproved`, `pointsCleaned`, `pointsAwarded` flags.

## UI Class Conventions (css/style.css)
- Layout: `.container` `.section` `.grid` `.grid-2` `.grid-3` `.card` `.hidden` `.text-center` `.muted`
- Nav: `.navbar` `.nav-inner` `.brand` `.nav-toggle` `.nav-links` (`a.active`, `.open`) `.user-pill`
- Hero/stats: `.hero` `.hero-actions` `.stats-grid` `.stat-card` (`.stat-num`, `.stat-label`)
- Buttons: `.btn` + `.btn-primary|.btn-gold|.btn-outline|.btn-danger|.btn-sm`
- Forms: `.form-group` `.form-row` `label` `input|select|textarea` `.gps-pill` (`.ok|.err|.wait`) `.photo-box` (`img` inside) `.hint`
- Leaderboard: `.podium` `.podium-place` (`.p1|.p2|.p3`) `.avatar` `.table-wrap` `table.table` `tr.me` `.badge-grid` `.badge-card` (`.locked`)
- Map: `#map` (`.map-lg` for admin) + `.map-legend`
- Badges: `.status-badge.status-<lowercase-no-space>` -> `status-pending|approved|scheduled|inprogress|cleaned|rejected`; zones `.zone-pill.zone-red|.zone-yellow`
- Toasts: `#toast-wrap > .toast.toast-<type>`
- Modal: `.modal` (`.open`) > `.modal-box`
- Breakpoint: `@media (max-width: 768px)`

## Rules for AI Edits
1. Never add frameworks/modules. Keep CSS single-file; reuse classes above before adding new.
2. Use event delegation (`document.addEventListener('click', ...)` + `closest('[data-action]')`).
3. Escape user text before `innerHTML` (name/description are user input).
4. Animate only `transform`/`opacity`.
5. Always `await DhafraDB.ready` before first data call.