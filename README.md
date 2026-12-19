# Dhafra Cleans
**Al Dhafra Environmental Waste Reporting, Cleanup Coordination & Gamification Platform**

- **Track:** Track 1 — Environment (Al Dhafra, Abu Dhabi, UAE)
- **Team Size:** 5 Members
- **Stack:** HTML5, CSS3, Vanilla JavaScript, Leaflet + Esri World Street Map, Firebase Firestore (with automatic local browser fallback)

## How It Works
1. **Report Waste (`report.html`):** Citizens snap/upload a litter photo, capture GPS coordinates, select waste category & estimated weight, and earn points.
2. **Admin & Tadweer Coordination (`admin.html`):** Dhafra Cleans administrators review pins on an interactive Al Dhafra map, assign Red (sensitive habitat) or Yellow (public area, 5-pin within 5 km cluster) priority zones, and dispatch/confirm **Tadweer** direct cleanups.
3. **Public Leaderboard (`rewards.html`):** Real-time rankings, achievement badges, and proposed future sponsor rewards.
4. **Community Volunteer Hub (`volunteers.html`):** Optional volunteer organization cleanups where volunteers bag scattered litter for Tadweer collection.

> **Judges:** start with [JUDGES.md](JUDGES.md): a 5-minute test path, data-flow diagram, technical notes, what's new, and what's live vs. sample data.

## What Makes Us Different (vs. reporting-only apps like EAD's Sahim)
Sahim is a citizen-science tool: residents record waste so EAD researchers get data. Dhafra Cleans covers what happens **after** the report:

| | Reporting-only app | **Dhafra Cleans** |
|---|---|---|
| Photo + GPS + category report | Yes | Yes |
| **Habitat-aware auto-triage** (Marawah, Al Yasat, Sir Bani Yas, Mirfa mangroves, Liwa oasis) | No | Pins inside a habitat are auto-flagged Red |
| **Priority score 0-100 with reasons** (habitat, hazard, weight, age, cluster, repeat spot) | No | Admin queue is sorted by it |
| **Tadweer run planner** (ordered truck route from the depot, km + kg) | No | One click, drawn on the map |
| **Proof of cleanup** (after photo + reporter confirms or reopens) | No | Yes, +10 pts for verifying |
| **Recurring hotspots -> prevention actions** (bins, signage, Liwa camping-season skips) | No | Yes |
| **Outcome dashboard** (kg removed, % resolved, median days to clean, % verified) | No | `impact.html` |
| Open-data export (GeoJSON / CSV, no names or photos) for EAD researchers | n/a | Yes |

5. **Impact & Evidence (`impact.html`):** outcome KPIs, habitat coverage table, recurring hotspots with prevention actions, before/after proof gallery, open-data export.

> Habitat boundaries in `js/geo.js` are approximate circles for the prototype, not official GIS boundaries. The Tadweer depot location is an assumption. Seed data is sample demo data.

## How to Run Locally
Open `index.html` directly in any modern browser (Chrome, Edge, Safari) or serve this folder with VS Code Live Server.

## AI Tools Used
- **Microsoft Copilot:** Initial project planning and architecture
- **Gemini:** Specification review, technical management, and debugging
- **Claude:** Core HTML/CSS/JS frontend and hybrid data layer implementation
- **Qwen:** Volunteer hub components and refinements