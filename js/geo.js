/* DhafraCleans: geo + decision engine -> window.DhafraGeo
   Load AFTER js/firebase.js and BEFORE js/app.js. Pure functions, no data calls.
   This is what sets Dhafra Cleans apart from a reporting-only app (e.g. EAD Sahim):
   1. Habitat-aware auto-triage   (habitatFor)
   2. Priority scoring with reasons (priority)
   3. Recurrence / hotspot detection -> prevention actions (hotspots, isRepeat)
   4. Tadweer run planning          (planRoute)
*/
(function () {
  "use strict";

  /* Approximate circular boundaries for the prototype (NOT official GIS boundaries). */
  const HABITATS = [
    { id: "marawah", name: "Marawah Marine Biosphere Reserve", type: "Marine reserve", lat: 24.40, lng: 53.15, km: 40, weight: 40,
      protects: "Dugongs, green & hawksbill turtles, seagrass beds, mangroves" },
    { id: "yasat", name: "Al Yasat Marine Protected Area", type: "Marine reserve", lat: 24.20, lng: 52.00, km: 18, weight: 40,
      protects: "Coral reefs, dugongs, seabird nesting islands" },
    { id: "sirbaniyas", name: "Sir Bani Yas Island Wildlife Reserve", type: "Island reserve", lat: 24.32, lng: 52.60, km: 9, weight: 35,
      protects: "Arabian oryx, gazelles, coastal mangroves" },
    { id: "mirfa", name: "Mirfa Coast & Mangroves", type: "Coastal habitat", lat: 24.11, lng: 53.44, km: 6, weight: 30,
      protects: "Turtle nesting shoreline, mangrove nursery" },
    { id: "liwa", name: "Liwa Oasis Farms & Dunes", type: "Oasis / desert habitat", lat: 23.13, lng: 53.79, km: 10, weight: 20,
      protects: "Date-palm farms, groundwater, dune wildlife (camping-season pressure)" }
  ];

  const PLACES = [
    { name: "Madinat Zayed", lat: 23.66, lng: 53.70 },
    { name: "Liwa", lat: 23.13, lng: 53.79 },
    { name: "Mirfa", lat: 24.11, lng: 53.44 },
    { name: "Ruwais", lat: 24.11, lng: 52.73 },
    { name: "Ghayathi", lat: 23.84, lng: 52.81 },
    { name: "Sila", lat: 24.03, lng: 51.76 },
    { name: "Jebel Dhanna", lat: 24.19, lng: 52.61 }
  ];

  /* Assumed Tadweer depot for route planning (demo assumption). */
  const DEPOT = { name: "Tadweer depot, Madinat Zayed (assumed)", lat: 23.675, lng: 53.69 };

  const HAZARD = { Plastic: 10, Glass: 12, Metal: 8, "General waste": 8, Paper: 4, Other: 6 };
  const REPEAT_KM = 0.5;

  function km(lat1, lng1, lat2, lng2) {
    const R = 6371, rad = Math.PI / 180;
    const dLat = (lat2 - lat1) * rad, dLng = (lng2 - lng1) * rad;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  }
  const hasPos = (r) => r && Number.isFinite(Number(r.lat)) && Number.isFinite(Number(r.lng));

  /* 1. Habitat auto-triage: strongest habitat whose boundary contains the pin. */
  function habitatFor(lat, lng) {
    lat = Number(lat); lng = Number(lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    let best = null;
    HABITATS.forEach((h) => {
      if (km(lat, lng, h.lat, h.lng) <= h.km && (!best || h.weight > best.weight)) best = h;
    });
    return best;
  }

  function nearestPlace(lat, lng) {
    let best = null, bd = Infinity;
    PLACES.forEach((p) => { const d = km(lat, lng, p.lat, p.lng); if (d < bd) { bd = d; best = p; } });
    return best ? best.name : "Al Dhafra";
  }

  const cleanedTime = (r) => r.cleanedAt || (r.status === "Cleaned" ? r.updatedAt : null);
  const isOpen = (r) => r.status !== "Cleaned" && r.status !== "Rejected";

  /* 3a. A report is a "repeat" if the same spot was already cleaned before it was filed. */
  function isRepeat(r, all) {
    if (!hasPos(r)) return false;
    return all.some((c) => c.id !== r.id && hasPos(c) && cleanedTime(c) && cleanedTime(c) < r.createdAt &&
      km(r.lat, r.lng, c.lat, c.lng) <= REPEAT_KM);
  }

  /* 3b. Recurring hotspots: spots that got dirty again after a cleanup -> prevention, not just cleanup. */
  function hotspots(all) {
    const used = new Set(), out = [];
    all.filter((c) => cleanedTime(c) && hasPos(c)).sort((a, b) => cleanedTime(a) - cleanedTime(b)).forEach((c) => {
      if (used.has(c.id)) return;
      const group = all.filter((x) => hasPos(x) && x.status !== "Rejected" && km(c.lat, c.lng, x.lat, x.lng) <= REPEAT_KM);
      const after = group.filter((x) => x.createdAt > cleanedTime(c));
      if (!after.length) return;
      group.forEach((x) => used.add(x.id));
      const cats = {};
      group.forEach((x) => { cats[x.category] = (cats[x.category] || 0) + 1; });
      const topCat = Object.keys(cats).sort((a, b) => cats[b] - cats[a])[0];
      const hab = habitatFor(c.lat, c.lng);
      out.push({
        lat: c.lat, lng: c.lng, name: c.locationName || nearestPlace(c.lat, c.lng),
        reports: group.length, cleanups: group.filter((x) => cleanedTime(x)).length,
        kg: group.reduce((s, x) => s + (Number(x.weight) || 0), 0),
        topCategory: topCat, habitat: hab ? hab.name : null,
        action: recommend(topCat, hab, group.length)
      });
    });
    return out.sort((a, b) => b.reports - a.reports || b.kg - a.kg);
  }

  function recommend(cat, hab, n) {
    const where = hab ? " inside " + hab.name : "";
    if (hab && /Oasis|desert/i.test(hab.type)) return "Camping-season hotspot" + where + ": place temporary Tadweer skips + bilingual 'take your waste home' signage at camp entrances during Liwa Festival weeks.";
    if (cat === "Plastic" && hab) return "Marine plastic keeps returning" + where + ": install a sealed bin pair with lids (wind-proof) and add this spot to the weekly Tadweer coastal sweep.";
    if (cat === "General waste") return "Repeated dumping (" + n + " reports): request a permanent bin + DMT illegal-dumping signage; consider a camera-check by the municipality.";
    if (cat === "Glass") return "Broken glass recurring: safety hazard. Add a glass-recycling point and fortnightly sweep.";
    return "Recurring litter (" + n + " reports): add bins and schedule a recurring Tadweer pickup instead of one-off cleanups.";
  }

  /* 2. Priority score 0-100 with human-readable reasons. */
  function priority(r, all, clusterIds) {
    const reasons = [];
    let s = 0;
    const hab = r.habitat ? HABITATS.find((h) => h.name === r.habitat) || habitatFor(r.lat, r.lng) : habitatFor(r.lat, r.lng);
    if (hab) { s += hab.weight; reasons.push(hab.type + ": " + hab.name + " (+" + hab.weight + ")"); }
    else if (r.zone === "Red") { s += 30; reasons.push("Red zone set by admin (+30)"); }
    else if (r.zone === "Yellow") { s += 10; reasons.push("Yellow public area (+10)"); }

    let hz = HAZARD[r.category] || 6;
    if (r.category === "Plastic" && hab && /Marine|Coastal|Island/.test(hab.type)) { hz = 18; reasons.push("Plastic near marine life (+18)"); }
    else reasons.push(r.category + " hazard (+" + hz + ")");
    s += hz;

    const w = Math.min(15, Math.round((Number(r.weight) || 0) / 2));
    if (w) { s += w; reasons.push(r.weight + " kg (+" + w + ")"); }

    if (isOpen(r)) {
      const days = Math.floor((Date.now() - r.createdAt) / 864e5);
      const a = Math.min(15, days * 2);
      if (a) { s += a; reasons.push("Open " + days + " day" + (days === 1 ? "" : "s") + " (+" + a + ")"); }
    }
    if (clusterIds && clusterIds.has(r.id)) { s += 8; reasons.push("Part of a 5-pin cluster (+8)"); }
    if (all && isRepeat(r, all)) { s += 10; reasons.push("Spot was already cleaned before: recurring (+10)"); }
    if (r.reopenCount) { s += 10; reasons.push("Citizen said cleanup was incomplete (+10)"); }

    s = Math.min(100, s);
    return { score: s, level: s >= 60 ? "Critical" : s >= 35 ? "High" : s >= 20 ? "Medium" : "Low", reasons: reasons, habitat: hab };
  }

  /* 4. Tadweer run: nearest-neighbour ordering from the depot (straight-line km estimate). */
  function planRoute(stops, depot) {
    depot = depot || DEPOT;
    const left = stops.filter(hasPos).slice();
    const order = [];
    let cur = depot, total = 0;
    while (left.length) {
      let bi = 0, bd = Infinity;
      left.forEach((s, i) => { const d = km(cur.lat, cur.lng, s.lat, s.lng); if (d < bd) { bd = d; bi = i; } });
      const s = left.splice(bi, 1)[0];
      total += bd;
      order.push({ stop: s, legKm: bd });
      cur = s;
    }
    const back = order.length ? km(cur.lat, cur.lng, depot.lat, depot.lng) : 0;
    return { depot: depot, order: order, totalKm: total + back, returnKm: back };
  }

  window.DhafraGeo = {
    HABITATS, PLACES, DEPOT, REPEAT_KM,
    km, habitatFor, nearestPlace, priority, isRepeat, hotspots, planRoute, cleanedTime, isOpen
  };
})();
