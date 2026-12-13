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

## How to Run Locally
Open `index.html` directly in any modern browser (Chrome, Edge, Safari) or serve the `dhafraclean/` folder with VS Code Live Server.

## AI Tools Used
- **Microsoft Copilot:** Initial project planning and architecture
- **Gemini:** Specification review, technical management, and debugging
- **Claude:** Core HTML/CSS/JS frontend and hybrid data layer implementation
- **Qwen:** Volunteer hub components and refinements