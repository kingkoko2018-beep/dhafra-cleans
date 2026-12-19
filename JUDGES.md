# Dhafra Cleans: Notes for Judges

**Track 1: Environment.** Protecting Al Dhafra's coast, islands, mangroves and desert from litter by getting reported waste **removed, proven clean, and prevented from coming back**.

Everything here can be checked in the code. Each claim links to the file and function that implements it.

---

## 1. Run it in 1 minute

No install, no build step, no npm.

1. Clone or download this repository.
2. Open `index.html` in Chrome, Edge or Safari (or serve the folder with VS Code Live Server).
3. Sign in with a demo account from the **Sign In** button: **Osama** (citizen), **Fatima** (volunteer) or **Dhafra Cleans Admin** (admin).

### Suggested 5-minute test path

| Step | Page | What to do | What you should see |
|---|---|---|---|
| 1 | `report.html` | Sign in as Osama, click **Use Sample Al Dhafra Pin** until it lands on *Mirfa Beach* | A green banner: the pin is inside *Mirfa Coast & Mangroves* and will be **auto-flagged Red** |
| 2 | `report.html` | Choose a category and weight, then **Submit Report** | The report appears under *My Recent Reports*, already in the Red zone |
| 3 | `admin.html` | Sign in as **Dhafra Cleans Admin** | Map with protected-habitat circles (green dashed), recurring hotspots (purple), and a queue **sorted by priority score**. Open **Why priority …?** on any card to see the reasons |
| 4 | `admin.html` | In **Tadweer Run Planner**, click **Plan Tadweer run** | An ordered truck route from the depot is drawn on the map, with total km and kg |
| 5 | `admin.html` | On your new report, click **Mark Cleaned** | A proof dialog asks for the crew's **after photo** |
| 6 | `report.html` | Sign back in as Osama | Before/after photos, plus **Yes, it's clean (+10 pts)** or **Still dirty, reopen** |
| 7 | `impact.html` | Open the page | Outcome KPIs, habitat table, recurring hotspots with prevention actions, proof gallery, GeoJSON/CSV export |

---

## 2. Hardware

**Dhafra Cleans has no hardware component.** It is a web app that runs on any phone or laptop browser. It uses the device's own camera (photo upload) and GPS (`navigator.geolocation`).

<!-- TEAM: if you have screenshots or a screen recording of the app working, add them here, e.g. ![Admin map](docs/admin.png) -->

---

## 3. How it works

### Data flow

```mermaid
flowchart LR
    C["Citizen<br/>report.html"] -->|"photo + GPS + category + kg"| T{"Habitat auto-triage<br/>geo.js habitatFor()"}
    T -->|"inside a protected habitat"| R["Report saved<br/>zone = Red"]
    T -->|"outside"| P["Report saved<br/>status = Pending"]
    R --> DB[("Firestore<br/>reports / users / cleanupEvents<br/>(localStorage fallback)")]
    P --> DB
    DB --> A["Admin dashboard<br/>admin.html"]
    A -->|"priority score 0-100<br/>geo.js priority()"| Q["Sorted queue + map"]
    Q -->|"Plan Tadweer run<br/>geo.js planRoute()"| RUN["Ordered truck route"]
    RUN -->|"Mark Cleaned + after photo"| DB
    DB -->|"cleaned job"| V["Reporter verifies<br/>firebase.js verifyCleanup()"]
    V -->|"clean: +10 pts"| DB
    V -->|"still dirty: reopen"| Q
    DB --> H["Recurrence detection<br/>geo.js hotspots()"]
    H -->|"prevention action"| I["Impact page<br/>impact.html"]
    DB --> I
    I -->|"GeoJSON / CSV<br/>no names or photos"| EXT["Researchers, e.g. EAD"]
```

### Report lifecycle

```mermaid
stateDiagram-v2
    [*] --> Pending: citizen submits
    Pending --> Approved: admin approves (+5 / +15 first report)
    Pending --> Rejected
    Approved --> Scheduled: added to Tadweer run
    Scheduled --> InProgress
    InProgress --> Cleaned: after photo uploaded (+25)
    Approved --> Cleaned
    Cleaned --> Cleaned: citizen confirms clean (+10, verified)
    Cleaned --> Approved: citizen says still dirty (reopenCount + 1)
```

### Data structure (Firestore collections)

| Collection | Key fields |
|---|---|
| `users` | `id` (slug of name), `name`, `role` (Citizen / Volunteer / Admin), `points`, `createdAt` |
| `reports` | `userId`, `category`, `weight`, `lat`, `lng`, `locationName`, `description`, `photo` (base64 JPEG under 120 KB), `status`, `zone` (Red / Yellow), `habitat`, `afterPhoto`, `cleanedAt`, `verified`, `verifiedBy`, `reopenCount`, `pointsApproved`, `pointsCleaned`, `pointsVerified`, `createdAt`, `updatedAt` |
| `cleanupEvents` | `title`, `location`, `lat`, `lng`, `date`, `status`, `volunteers[]`, `pointsAwarded` |
| `collectionRequests` | `userName`, `reportId`, `note`, `status` |

The `points*` flags make every reward idempotent: points can't be paid twice for the same action.

---

## 4. Technical notes

**Stack:** HTML5, CSS3, vanilla JavaScript (no frameworks, no build step), Leaflet with Esri World Street Map tiles, Firebase Firestore (compat SDK v10).

| File | Role |
|---|---|
| `js/firebase.js` | Data layer, exposed as `window.DhafraDB`. One API works on **Firestore** or, if Firebase is unreachable, **localStorage**, so the demo never breaks offline. Handles seeding, points rules, image compression and `verifyCleanup()`. |
| `js/geo.js` | Decision engine, exposed as `window.DhafraGeo`. Pure functions with no data calls: `habitatFor`, `priority`, `isRepeat`, `hotspots`, `planRoute`. |
| `js/app.js` | Shared navbar, sign-in modal, home-page stats and leaderboard preview. |
| `js/reports.js` | Report form: GPS, photo compression, live habitat preview, *My reports*, citizen verification. |
| `js/admin.js` | Leaflet map, habitat and hotspot layers, Yellow-cluster detection (5+ pins within 5 km), priority-sorted queue, Tadweer run planner, after-photo proof dialog. |
| `js/impact.js` | Outcome KPIs, habitat table, hotspots, proof gallery, GeoJSON/CSV export. |
| `js/rewards.js`, `js/volunteers.js` | Public leaderboard and badges; volunteer cleanup events (create, join, confirm Tadweer bag pickup). |

**Notes**
- Photos are compressed in the browser with canvas, down to under 120 KB as base64 JPEG, and stored inside the report document. No separate file storage is needed.
- Distances use the haversine formula (`geo.js km()`).
- All user text is HTML-escaped before rendering. Clicks are handled with one delegated listener per page.
- Script order on every page: Firebase SDK → `firebase.js` → `geo.js` → `app.js` → page script.

---

## 5. What's new

Abu Dhabi already has citizen-science reporting: EAD's **Sahim** app records where waste is so researchers get data. Our work starts **after** the report.

| Novel part | What it does | Where to see it |
|---|---|---|
| **Habitat-aware auto-triage** | A pin inside Marawah, Al Yasat, Sir Bani Yas, the Mirfa mangroves or the Liwa oasis is flagged Red the moment it's submitted. The citizen sees which habitat and what it protects. | `js/geo.js` `habitatFor()`; `js/firebase.js` `addReport()`; `js/reports.js` `showHabitat()` |
| **Explainable priority score (0-100)** | Combines habitat sensitivity, hazard (plastic near marine life scores higher), weight, days open, cluster membership, repeat spot and citizen reopen. Every score lists its reasons. | `js/geo.js` `priority()`; **Why priority?** on each admin card |
| **Tadweer run planner** | Takes the highest-priority approved jobs and orders them into one truck run from the depot (nearest-neighbour). Draws it on the map with km and kg, and schedules all stops in one click. | `js/geo.js` `planRoute()`; `js/admin.js` `planRun()`, `renderRoute()` |
| **Proof of cleanup, closed loop** | Marking a job cleaned asks for the crew's after photo. The citizen who reported it confirms it's clean or reopens the job, which raises its priority. | `js/admin.js` `askAfterPhoto()`; `js/firebase.js` `verifyCleanup()`; `js/reports.js` `proofBlock()` |
| **Recurring hotspots → prevention** | If a spot is reported again within 500 m after it was cleaned, it becomes a hotspot with a specific action: lidded bins on marine coasts, Liwa camping-season skips and signage, anti-dumping signage. | `js/geo.js` `isRepeat()`, `hotspots()`, `recommend()`; `impact.html` |
| **Outcome metrics, not just sightings** | Kg removed out of kg reported, % of reports resolved, median days from report to clean, % of cleanups verified by citizens. | `js/impact.js` `renderKpis()` |
| **Open-data export** | GeoJSON/CSV of outcomes (status, habitat, cleaned time, verified, recurring), with no names or photos. | `js/impact.js` `exportGeoJSON()`, `exportCSV()` |
| **Offline-safe data layer** | The same API runs on Firestore or localStorage, chosen automatically. | `js/firebase.js` `store` |

---

## 6. What's live and what's sample data

| Part | Status |
|---|---|
| Report form, photo capture and compression, browser GPS | **Live**: works on a real phone |
| Firestore database (`dhafraclean` project) | **Live**: reports, users and events are saved to Firestore. If Firebase can't be reached, it falls back to the browser's localStorage. |
| Map, zones, Yellow-cluster detection, priority scoring, route planning, hotspot detection, verification, points, leaderboard, Impact KPIs, export | **Live code**: computed in real time from whatever is in the database |
| Demo users and reports (Osama, Fatima, Zayed, Mariam, Khalid; reports with ids starting `seed_`) | **Sample data**, created automatically on first load so the dashboards aren't empty. Most sample reports have no photos. |
| Habitat boundaries in `js/geo.js` | **Approximate circles** around each named area, not official GIS boundaries |
| Tadweer depot location (Madinat Zayed) | **Assumed** for the route demo |
| Route distances | **Straight-line estimates**, not road routing |
| Tadweer dispatch | **Concept**: the admin plays the Tadweer coordinator. There is no live connection to Tadweer's systems. |
| Sign-in | **Demo sign-in by name and role**, with no passwords |
| Sponsor vouchers on `rewards.html` | **Proposed**, and labelled as a prototype preview in the app |
| Waste weight | **Estimated by the citizen** |

---

## 7. Team and AI use

5-member team. AI tools used are listed in [README.md](README.md#ai-tools-used).
