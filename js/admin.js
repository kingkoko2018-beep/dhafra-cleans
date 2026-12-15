/* DhafraCleans: admin.html logic (Leaflet map, zones, status workflow, clusters, events) */
(function () {
  "use strict";

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const toast = (m, t) => DhafraDB.showToast(m, t);

  const CLUSTER_KM = 5, CLUSTER_MIN = 5;
  const COLORS = { Red: "#dc3545", Yellow: "#f59e0b", Cleaned: "#198754", None: "#64748b", Rejected: "#9ca3af" };
  const STATUS_RANK = { "Pending": 0, "Approved": 1, "Scheduled": 2, "In Progress": 3, "Cleaned": 5, "Rejected": 6 };

  const state = { reports: [], events: [], user: null, filter: "all", sig: "" };
  let map = null, markerLayer = null, clusterLayer = null, markers = {};
  let clusterState = { clusters: [], best: null };
  let habitatLayer = null, routeLayer = null, hotspotLayer = null, route = null;
  const Geo = window.DhafraGeo;
  const clusterIds = () => { const s = new Set(); clusterState.clusters.forEach((c) => c.members.forEach((m) => s.add(m.id))); return s; };
  const prio = (r) => Geo.priority(r, state.reports, clusterIds());
  const PRIO_COLOR = { Critical: "#dc3545", High: "#f59e0b", Medium: "#0d6efd", Low: "#64748b" };
  let seq = 0, busy = false, ready = false;

  /* ---------- Helpers ---------- */
  function kmBetween(lat1, lng1, lat2, lng2) {
    const R = 6371, rad = Math.PI / 180;
    const dLat = (lat2 - lat1) * rad, dLng = (lng2 - lng1) * rad;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  }

  const isOpen = (r) => r.status !== "Cleaned" && r.status !== "Rejected";
  const isAdmin = () => !!state.user && state.user.role === "Admin";
  const statusClass = (s) => "status-" + String(s).toLowerCase().replace(/\s+/g, "");
  const fmtDate = (t) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const findReport = (id) => state.reports.find((r) => r.id === id);
  const pinColor = (r) =>
    r.status === "Cleaned" ? COLORS.Cleaned :
    r.status === "Rejected" ? COLORS.Rejected :
    r.zone === "Red" ? COLORS.Red :
    r.zone === "Yellow" ? COLORS.Yellow : COLORS.None;

  function matches(f, r) {
    switch (f) {
      case "pending": return r.status === "Pending";
      case "red": return r.zone === "Red";
      case "yellow": return r.zone === "Yellow";
      case "cleaned": return r.status === "Cleaned";
      case "habitat": return !!Geo.habitatFor(r.lat, r.lng);
      case "repeat": return Geo.isRepeat(r, state.reports) || !!r.reopenCount;
      default: return true;
    }
  }

  /* Yellow cluster rule: >= 5 open (non-cleaned, non-rejected) Yellow reports within 5 km of an anchor pin */
  function detectClusters(reports) {
    let pool = reports.filter((r) => r.zone === "Yellow" && isOpen(r) && Number.isFinite(r.lat) && Number.isFinite(r.lng));
    const clusters = [];
    let best = null;
    while (pool.length) {
      let top = null;
      pool.forEach((a) => {
        const members = pool.filter((b) => kmBetween(a.lat, a.lng, b.lat, b.lng) <= CLUSTER_KM);
        if (!top || members.length > top.members.length) top = { anchor: a, members: members };
      });
      if (top.members.length >= CLUSTER_MIN) {
        clusters.push(top);
        const ids = new Set(top.members.map((x) => x.id));
        pool = pool.filter((x) => !ids.has(x.id));
      } else {
        best = top;
        break;
      }
    }
    return { clusters: clusters, best: best };
  }

  /* ---------- Map ---------- */
  function initMap() {
    const el = $("#map");
    if (typeof L === "undefined") {
      el.innerHTML = '<p class="muted" style="padding:1rem">Map could not load (Leaflet CDN unreachable). The report queue below still works.</p>';
      return;
    }
    map = L.map(el).setView([23.65, 53.70], 8);
    L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}", {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap contributors"
    }).addTo(map);
    habitatLayer = L.layerGroup().addTo(map);
    Geo.HABITATS.forEach((h) => {
      L.circle([h.lat, h.lng], { radius: h.km * 1000, color: "#0f5132", weight: 1.5, dashArray: "3 6", fillColor: "#198754", fillOpacity: 0.06 })
        .bindTooltip("<b>" + esc(h.name) + "</b><br>" + esc(h.type) + " &middot; protects: " + esc(h.protects) + "<br><i>Approximate boundary (demo)</i>", { sticky: true })
        .addTo(habitatLayer);
    });
    clusterLayer = L.layerGroup().addTo(map);
    hotspotLayer = L.layerGroup().addTo(map);
    routeLayer = L.layerGroup().addTo(map);
    markerLayer = L.layerGroup().addTo(map);
    map.scrollWheelZoom.disable();
    map.on("click", () => map.scrollWheelZoom.enable());
    map.on("mouseout", () => map.scrollWheelZoom.disable());
    setTimeout(() => map.invalidateSize(), 250);
  }

  function popupHtml(r) {
    const zone = r.zone ? ' <span class="zone-pill zone-' + esc(String(r.zone).toLowerCase()) + '">' + esc(r.zone) + "</span>" : "";
    return '<div style="min-width:190px">' +
      (r.photo ? '<img src="' + esc(r.photo) + '" alt="" style="width:100%;max-height:120px;object-fit:cover;border-radius:8px;margin-bottom:.4rem">' : "") +
      "<b>" + esc(r.category) + "</b> &middot; " + esc(r.weight) + " kg<br>" +
      '<span class="muted">' + esc(r.locationName || "Pinned location") + "</span><br>" +
      "Reporter: " + esc(r.userName) + "<br>" +
      (function () { const p = prio(r); return '<b style="color:' + PRIO_COLOR[p.level] + '">Priority ' + p.score + " &middot; " + p.level + "</b>" +
        (p.habitat ? '<br><span class="muted">\uD83C\uDF3F ' + esc(p.habitat.name) + "</span>" : "") + "<br>"; })() +
      '<span class="status-badge ' + statusClass(r.status) + '">' + esc(r.status) + "</span>" + zone + "<br>" +
      '<button type="button" class="btn btn-primary btn-sm" style="margin-top:.5rem" data-action="jump" data-id="' + esc(r.id) + '">Open in queue</button></div>';
  }

  function renderMap() {
    if (!map) return;
    markerLayer.clearLayers();
    clusterLayer.clearLayers();
    hotspotLayer.clearLayers();
    Geo.hotspots(state.reports).forEach((h) => {
      L.circle([h.lat, h.lng], { radius: 600, color: "#7c3aed", weight: 3, fillColor: "#7c3aed", fillOpacity: 0.15 })
        .bindTooltip("\u267B\uFE0F Recurring hotspot: " + esc(h.name) + " &middot; " + h.reports + " reports after cleanup", { sticky: true })
        .addTo(hotspotLayer);
    });
    markers = {};
    clusterState.clusters.forEach((c) => {
      L.circle([c.anchor.lat, c.anchor.lng], {
        radius: CLUSTER_KM * 1000, color: COLORS.Yellow, weight: 2, dashArray: "8 6",
        fillColor: COLORS.Yellow, fillOpacity: 0.08
      }).bindTooltip("Yellow cluster: " + c.members.length + " open pins within 5 km", { sticky: true }).addTo(clusterLayer);
    });
    state.reports.forEach((r) => {
      if (!Number.isFinite(r.lat) || !Number.isFinite(r.lng) || !matches(state.filter, r)) return;
      markers[r.id] = L.circleMarker([r.lat, r.lng], {
        radius: r.zone === "Red" && isOpen(r) ? 11 : 9,
        color: "#fff", weight: 2, fillColor: pinColor(r),
        fillOpacity: r.status === "Rejected" ? 0.5 : 0.95
      }).bindPopup(popupHtml(r), { maxWidth: 240 }).addTo(markerLayer);
    });
  }

  function focusReport(id) {
    const r = findReport(id);
    if (!r) return;
    if (!map) { toast("Map unavailable (Leaflet failed to load)", "warning"); return; }
    if (!markers[id]) { state.filter = "all"; renderFilters(); renderMap(); renderList(); }
    const m = markers[id];
    if (!m) return;
    $("#map").scrollIntoView({ behavior: "smooth", block: "center" });
    map.setView([r.lat, r.lng], 14, { animate: false });
    m.openPopup();
  }

  function focusCluster(i) {
    const c = clusterState.clusters[i];
    if (!c || !map) return;
    $("#map").scrollIntoView({ behavior: "smooth", block: "center" });
    map.fitBounds(L.latLng(c.anchor.lat, c.anchor.lng).toBounds(11000));
  }

  function jumpToCard(id) {
    let el = $$("[data-rid]").find((x) => x.dataset.rid === id);
    if (!el) {
      state.filter = "all";
      renderFilters(); renderMap(); renderList();
      el = $$("[data-rid]").find((x) => x.dataset.rid === id);
    }
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.style.boxShadow = "0 0 0 3px var(--gold)";
    setTimeout(() => { el.style.boxShadow = ""; }, 1800);
  }

  /* ---------- Rendering ---------- */
  function renderGate() {
    const g = $("#admin-gate");
    g.classList.toggle("hidden", isAdmin());
    if (!isAdmin()) {
      $("#gate-text").textContent = state.user
        ? "You are signed in as " + state.user.name + " (" + state.user.role + "). Switch to the Admin role to approve, zone, schedule and clean reports. You can still browse the map and queue."
        : "Sign in with the Admin role to approve, zone, schedule and clean reports. You can still browse the map and queue.";
    }
  }

  function renderFilters() {
    const counts = {
      all: state.reports.length,
      pending: state.reports.filter((r) => matches("pending", r)).length,
      red: state.reports.filter((r) => matches("red", r)).length,
      yellow: state.reports.filter((r) => matches("yellow", r)).length,
      cleaned: state.reports.filter((r) => matches("cleaned", r)).length,
      habitat: state.reports.filter((r) => matches("habitat", r)).length,
      repeat: state.reports.filter((r) => matches("repeat", r)).length
    };
    $$("#filter-bar [data-filter]").forEach((b) => {
      const on = b.dataset.filter === state.filter;
      b.className = "btn btn-sm " + (on ? "btn-primary" : "btn-outline");
      b.style.color = on ? "" : "var(--green-d)";
      $(".fc", b).textContent = "(" + counts[b.dataset.filter] + ")";
    });
  }

  function renderSummary() {
    const R = state.reports;
    $("#sum-pending").textContent = R.filter((r) => r.status === "Pending").length;
    $("#sum-red").textContent = R.filter((r) => r.zone === "Red" && isOpen(r)).length;
    $("#sum-clusters").textContent = clusterState.clusters.length;
    $("#sum-cleaned").textContent = R.filter((r) => r.status === "Cleaned").length;
  }

  function renderCluster() {
    const el = $("#cluster-banner");
    const cs = clusterState.clusters, best = clusterState.best;
    if (cs.length) {
      el.style.borderLeft = "5px solid var(--amber)";
      el.style.background = "#fff8e6";
      el.innerHTML = cs.map((c, i) =>
        '<div style="display:flex;flex-wrap:wrap;gap:.6rem;align-items:center;justify-content:space-between' + (i ? ";margin-top:.6rem" : "") + '">' +
        "<div>\u26A0\uFE0F <b>Yellow Zone cluster detected:</b> " + c.members.length + " open Yellow pins within " + CLUSTER_KM +
        " km of <b>" + esc(c.anchor.locationName || "the pinned area") + "</b>. Bulk Tadweer collection recommended.</div>" +
        '<button type="button" class="btn btn-gold btn-sm" data-action="focus-cluster" data-i="' + i + '">Show on map</button></div>'
      ).join("");
      return;
    }
    el.style.borderLeft = "5px solid var(--sand-d)";
    el.style.background = "";
    if (best && best.members.length) {
      const n = best.members.length, left = CLUSTER_MIN - n;
      el.innerHTML = "<div><b>Yellow cluster watch:</b> " + n + " / " + CLUSTER_MIN + " open Yellow pins within " + CLUSTER_KM +
        " km of <b>" + esc(best.anchor.locationName || "the pinned area") + "</b>. " + left +
        " more Yellow " + (left === 1 ? "pin" : "pins") + " in that area will trigger a bulk-cleanup alert.</div>" +
        '<div style="height:10px;background:var(--sand-d);border-radius:999px;overflow:hidden;margin-top:.6rem">' +
        '<div style="height:100%;width:' + Math.min(100, (n / CLUSTER_MIN) * 100) + '%;background:var(--amber)"></div></div>';
    } else {
      el.innerHTML = '<div class="muted">No open Yellow pins yet. When ' + CLUSTER_MIN + "+ open Yellow Zone reports fall within " + CLUSTER_KM +
        " km of each other, a dashed cluster circle and alert appear here.</div>";
    }
  }

  const btn = (cls, act, id, label, dis, extra) =>
    '<button type="button" class="btn btn-sm ' + cls + '" data-action="' + act + '" data-id="' + esc(id) + '"' +
    (extra || "") + (dis ? " disabled" : "") + ">" + label + "</button>";

  function reportCard(r, admin, approvedBy) {
    const done = r.status === "Cleaned";
    const lock = !admin;
    const thumb = r.photo
      ? '<img src="' + esc(r.photo) + '" alt="" loading="lazy" decoding="async" style="width:72px;height:72px;object-fit:cover;border-radius:10px;flex:none">'
      : '<div class="avatar" style="margin:0;flex:none;width:72px;height:72px;border-radius:10px">\u267B</div>';
    const p = prio(r);
    const extraPills =
      (r.status !== "Cleaned" && r.status !== "Rejected" ? ' <span class="prio-pill" style="background:' + PRIO_COLOR[p.level] + '">P' + p.score + " " + p.level + "</span>" : "") +
      (p.habitat ? ' <span class="habitat-pill">\uD83C\uDF3F ' + esc(p.habitat.name) + "</span>" : "") +
      (Geo.isRepeat(r, state.reports) ? ' <span class="repeat-pill">\u267B Repeat spot</span>' : "") +
      (r.reopenCount ? ' <span class="repeat-pill">Reopened \u00D7' + r.reopenCount + "</span>" : "") +
      (r.status === "Cleaned" ? (r.verified === true ? ' <span class="verify-pill ok">\u2714 Verified by citizen</span>' : ' <span class="verify-pill">Awaiting citizen check</span>') : "");
    const proof = (r.photo || r.afterPhoto) && (r.status === "Cleaned" || r.afterPhoto)
      ? '<div class="ba-row">' + (r.photo ? '<figure><img src="' + esc(r.photo) + '" alt=""><figcaption>Before</figcaption></figure>' : "") +
        (r.afterPhoto ? '<figure><img src="' + esc(r.afterPhoto) + '" alt=""><figcaption>After (Tadweer proof)</figcaption></figure>' : "") + "</div>" : "";
    const why = r.status !== "Cleaned" && r.status !== "Rejected"
      ? '<details class="why"><summary>Why priority ' + p.score + "?</summary><ul>" + p.reasons.map((x) => "<li>" + esc(x) + "</li>").join("") + "</ul></details>" : "";
    const zonePill = r.zone ? ' <span class="zone-pill zone-' + esc(String(r.zone).toLowerCase()) + '">' + esc(r.zone) + " Zone</span>" : "";
    const coords = Number.isFinite(r.lat) && Number.isFinite(r.lng) ? Number(r.lat).toFixed(4) + ", " + Number(r.lng).toFixed(4) : "no GPS";
    const approveLbl = r.pointsApproved ? "Approve" : "Approve (+" + (approvedBy[r.userId] ? 5 : 15) + " pts)";
    const cleanLbl = r.pointsCleaned ? "Mark Cleaned" : "Mark Cleaned (+25 pts)";
    const sBtn = (status, label, cls) =>
      btn(cls, "status", r.id, label, lock || done || r.status === status, ' data-status="' + status + '"');
    const redOn = r.zone === "Red", yelOn = r.zone === "Yellow";
    const zRed = btn(redOn ? "btn-danger" : "btn-outline", "zone", r.id, "Set Red Zone", lock || done,
      ' data-zone="Red"' + (redOn ? "" : ' style="color:var(--red)"'));
    const zYel = btn("btn-outline", "zone", r.id, "Set Yellow Zone", lock || done,
      ' data-zone="Yellow" style="' + (yelOn ? "background:var(--amber);border-color:var(--amber);color:#fff" : "color:#b9770e") + '"');

    return '<div class="card" data-rid="' + esc(r.id) + '" style="padding:.9rem;margin-bottom:.75rem;transition:box-shadow .3s">' +
      '<div style="display:flex;gap:.9rem;align-items:flex-start">' + thumb +
      '<div style="flex:1;min-width:0">' +
      '<div style="display:flex;flex-wrap:wrap;gap:.4rem;align-items:center"><b>' + esc(r.category) + "</b> &middot; <b>" + esc(r.weight) + ' kg</b> ' +
      '<span class="status-badge ' + statusClass(r.status) + '">' + esc(r.status) + "</span>" + zonePill + extraPills + "</div>" +
      '<div class="muted">ID <code style="font-size:.78rem">' + esc(r.id) + "</code> &middot; " + esc(fmtDate(r.createdAt)) + "</div>" +
      '<div class="muted">\uD83D\uDCCD ' + esc(r.locationName || "Pinned location") + " (" + esc(coords) + ")</div>" +
      '<div class="muted">\uD83D\uDC64 ' + esc(r.userName) + "</div>" +
      (r.description ? '<div class="muted" style="font-style:italic">' + esc(r.description) + "</div>" : "") +
      (r.reopenCount && r.reopenNote ? '<div class="muted" style="color:#842029">\u26A0 Reopened by ' + esc(r.reopenedBy || "citizen") + ": " + esc(r.reopenNote) + "</div>" : "") +
      why + proof +
      "</div></div>" +
      '<div style="display:flex;flex-wrap:wrap;gap:.4rem;align-items:center;margin-top:.75rem">' +
      '<span class="muted" style="font-weight:700">Zone:</span>' + zRed + zYel + "</div>" +
      '<div style="display:flex;flex-wrap:wrap;gap:.4rem;align-items:center;margin-top:.5rem">' +
      sBtn("Approved", approveLbl, "btn-primary") +
      sBtn("Scheduled", "Schedule Tadweer", "btn-outline\" style=\"color:var(--green-d)") +
      sBtn("In Progress", "In Progress", "btn-outline\" style=\"color:var(--green-d)") +
      sBtn("Cleaned", cleanLbl, "btn-gold") +
      sBtn("Rejected", "Reject", "btn-danger") +
      btn("btn-outline", "focus", r.id, "\uD83D\uDDFA\uFE0F Focus on Map", false, ' style="color:var(--green-d)"') +
      "</div></div>";
  }

  function renderList() {
    const el = $("#admin-reports-list");
    const admin = isAdmin();
    const approvedBy = {};
    state.reports.forEach((r) => { if (r.pointsApproved) approvedBy[r.userId] = true; });
    const zr = (r) => (r.zone === "Red" ? 0 : r.zone === "Yellow" ? 1 : 2);
    const ids = clusterIds();
    const sc = {};
    state.reports.forEach((r) => { sc[r.id] = Geo.priority(r, state.reports, ids).score; });
    const open = (r) => (r.status === "Cleaned" ? 1 : r.status === "Rejected" ? 2 : 0);
    const list = state.reports.filter((r) => matches(state.filter, r)).sort((a, b) =>
      open(a) - open(b) || sc[b.id] - sc[a.id] || zr(a) - zr(b) || b.createdAt - a.createdAt);
    el.innerHTML = list.length
      ? list.map((r) => reportCard(r, admin, approvedBy)).join("")
      : '<div class="card"><p class="muted" style="margin:0">No reports match this filter.</p></div>';
  }

  function renderEvents() {
    const el = $("#admin-events-list");
    const admin = isAdmin();
    const list = state.events.slice().sort((a, b) =>
      (a.status === "Completed") - (b.status === "Completed") || String(a.date).localeCompare(String(b.date)));
    if (!list.length) {
      el.innerHTML = '<div class="card"><p class="muted" style="margin:0">No volunteer events yet.</p></div>';
      return;
    }
    el.innerHTML = list.map((e) => {
      const vols = e.volunteers || [];
      const done = e.status === "Completed";
      let action;
      if (done) action = '<button type="button" class="btn btn-sm btn-outline" style="color:var(--green-d)" disabled>\u2705 Pickup confirmed</button>';
      else if (!vols.length) action = '<button type="button" class="btn btn-sm btn-gold" disabled title="No volunteers have joined yet">Waiting for volunteers</button>';
      else action = '<button type="button" class="btn btn-sm btn-gold" data-action="complete-event" data-id="' + esc(e.id) + '"' +
        (admin ? "" : ' disabled title="Admin role required"') + ">Confirm Tadweer Bag Pickup (+50 pts)</button>";
      return '<div class="card" style="padding:.9rem;margin-bottom:.75rem">' +
        '<div style="display:flex;flex-wrap:wrap;gap:.4rem;align-items:center"><b>' + esc(e.title) + "</b> " +
        '<span class="status-badge ' + (done ? "status-cleaned" : "status-scheduled") + '">' + esc(e.status) + "</span></div>" +
        '<div class="muted">\uD83D\uDCCD ' + esc(e.location || "Al Dhafra") + " &middot; " + esc(e.date) + "</div>" +
        '<div class="muted">\uD83D\uDC65 ' + vols.length + " volunteer" + (vols.length === 1 ? "" : "s") +
        (vols.length ? ": " + vols.map(esc).join(", ") : "") + "</div>" +
        '<div style="margin-top:.6rem">' + action + "</div></div>";
    }).join("");
  }

  /* ---------- Tadweer run planner ---------- */
  const RUN_STATUSES = ["Approved", "Scheduled", "In Progress"];
  function renderRoute() {
    const el = $("#route-panel");
    if (!el) return;
    const cands = state.reports.filter((r) => RUN_STATUSES.indexOf(r.status) > -1 && Number.isFinite(r.lat));
    if (!route) {
      el.innerHTML = '<p class="muted" style="margin:0 0 .6rem">' + cands.length + " approved jobs waiting. The planner takes the highest-priority jobs (habitats first), " +
        "orders them into one truck run from the depot and draws it on the map.</p>" +
        '<div style="display:flex;flex-wrap:wrap;gap:.5rem;align-items:center"><label for="run-size" style="margin:0">Stops per run</label>' +
        '<select id="run-size" style="width:auto"><option>4</option><option selected>6</option><option>8</option><option>12</option></select>' +
        '<button type="button" class="btn btn-primary btn-sm" data-action="plan-run"' + (cands.length ? "" : " disabled") + ">\uD83D\uDE9A Plan Tadweer run</button></div>";
      return;
    }
    const kg = route.order.reduce((s, o) => s + (Number(o.stop.weight) || 0), 0);
    el.innerHTML = '<div style="display:flex;flex-wrap:wrap;gap:.6rem;align-items:center;justify-content:space-between">' +
      "<div><b>" + route.order.length + " stops</b> &middot; ~" + route.totalKm.toFixed(1) + " km round trip &middot; ~" + kg + " kg to collect" +
      '<div class="muted">Start/end: ' + esc(route.depot.name) + " &middot; straight-line estimate</div></div>" +
      '<div style="display:flex;gap:.5rem;flex-wrap:wrap"><button type="button" class="btn btn-gold btn-sm" data-action="schedule-run">Schedule all stops</button>' +
      '<button type="button" class="btn btn-outline btn-sm" style="color:var(--green-d)" data-action="clear-run">Clear</button></div></div>' +
      '<ol class="run-list">' + route.order.map((o) => {
        const p = prio(o.stop);
        return "<li><b>" + esc(o.stop.locationName || "Pinned location") + "</b> " +
          '<span class="prio-pill" style="background:' + PRIO_COLOR[p.level] + '">P' + p.score + "</span> " +
          '<span class="muted">' + esc(o.stop.category) + " &middot; " + esc(o.stop.weight) + " kg &middot; +" + o.legKm.toFixed(1) + " km</span> " +
          '<button type="button" class="btn btn-outline btn-sm" style="color:var(--green-d);padding:.15rem .6rem" data-action="jump" data-id="' + esc(o.stop.id) + '">Open</button></li>';
      }).join("") + "</ol>";
  }

  function drawRoute() {
    if (!map || !routeLayer) return;
    routeLayer.clearLayers();
    if (!route || !route.order.length) return;
    const pts = [[route.depot.lat, route.depot.lng]].concat(route.order.map((o) => [o.stop.lat, o.stop.lng]), [[route.depot.lat, route.depot.lng]]);
    L.polyline(pts, { color: "#0f5132", weight: 4, opacity: 0.8, dashArray: "10 8" }).addTo(routeLayer);
    L.marker([route.depot.lat, route.depot.lng], { icon: L.divIcon({ className: "run-num", html: "\uD83D\uDE9A", iconSize: [30, 30] }) }).bindTooltip("\uD83D\uDE9A " + esc(route.depot.name)).addTo(routeLayer);
    route.order.forEach((o, i) => {
      L.marker([o.stop.lat, o.stop.lng], { icon: L.divIcon({ className: "run-num", html: String(i + 1), iconSize: [24, 24] }) }).addTo(routeLayer);
    });
    map.fitBounds(L.latLngBounds(pts).pad(0.15));
  }

  function planRun() {
    const n = Number(($("#run-size") || {}).value) || 6;
    const ids = clusterIds();
    const top = state.reports.filter((r) => RUN_STATUSES.indexOf(r.status) > -1 && Number.isFinite(r.lat))
      .sort((a, b) => Geo.priority(b, state.reports, ids).score - Geo.priority(a, state.reports, ids).score).slice(0, n);
    route = Geo.planRoute(top);
    renderRoute();
    drawRoute();
    $("#map").scrollIntoView({ behavior: "smooth", block: "center" });
    toast("Run planned: " + route.order.length + " stops, ~" + route.totalKm.toFixed(0) + " km", "success");
  }

  /* ---------- After-photo (proof of cleanup) modal ---------- */
  function askAfterPhoto(r) {
    return new Promise((resolve) => {
      let m = $("#proof-modal");
      if (!m) {
        m = document.createElement("div");
        m.className = "modal";
        m.id = "proof-modal";
        document.body.appendChild(m);
      }
      m.innerHTML = '<div class="modal-box"><h3>Proof of cleanup</h3>' +
        '<p class="muted">Upload the Tadweer crew\'s <b>after</b> photo for <b>' + esc(r.locationName || "this spot") + "</b>. " +
        "It is shown next to the citizen's before photo, and the reporter is asked to confirm the spot is really clean.</p>" +
        '<label class="photo-box" for="proof-input" id="proof-box" style="font-weight:400;min-height:120px">\uD83D\uDCF7 Tap to add after photo</label>' +
        '<input type="file" id="proof-input" accept="image/*" capture="environment" class="hidden">' +
        '<div style="display:flex;gap:.5rem;flex-wrap:wrap;margin-top:1rem">' +
        '<button type="button" class="btn btn-gold" id="proof-ok" disabled>Mark Cleaned with proof</button>' +
        '<button type="button" class="btn btn-outline" style="color:var(--green-d)" id="proof-skip">Skip photo</button>' +
        '<button type="button" class="btn btn-outline" style="color:var(--muted)" id="proof-cancel">Cancel</button></div></div>';
      let photo = "";
      const close = (v) => { m.classList.remove("open"); setTimeout(() => resolve(v), 0); };
      $("#proof-input", m).addEventListener("change", async (ev) => {
        const f = ev.target.files && ev.target.files[0];
        if (!f) return;
        $("#proof-box", m).textContent = "Compressing\u2026";
        try {
          photo = await DhafraDB.compressImage(f);
          $("#proof-box", m).innerHTML = '<img src="' + photo + '" alt="After photo preview">';
          $("#proof-ok", m).disabled = false;
        } catch (err) { $("#proof-box", m).textContent = "Could not read photo. Try again."; }
      });
      $("#proof-ok", m).onclick = () => close({ afterPhoto: photo });
      $("#proof-skip", m).onclick = () => close({ afterPhoto: "" });
      $("#proof-cancel", m).onclick = () => close(null);
      requestAnimationFrame(() => m.classList.add("open"));
    });
  }

  function renderAll() {
    renderGate();
    renderFilters();
    renderSummary();
    renderCluster();
    renderMap();
    renderList();
    renderEvents();
    renderRoute();
  }

  /* ---------- Data ---------- */
  async function refresh(force) {
    const my = ++seq;
    const [reports, events, user] = await Promise.all([
      DhafraDB.getReports(), DhafraDB.getEvents(), DhafraDB.getCurrentUser()
    ]);
    if (my !== seq) return;
    const sig = reports.map((r) => r.id + r.status + r.zone + r.updatedAt).join("|") + "#" +
      events.map((e) => e.id + e.status + (e.volunteers || []).length).join("|") + "#" +
      (user ? user.id + user.role : "-");
    if (!force && sig === state.sig) return;
    state.sig = sig;
    state.reports = reports;
    state.events = events;
    state.user = user;
    clusterState = detectClusters(reports);
    renderAll();
  }

  const STATUS_MSG = {
    "Approved": ["Report approved", "success"],
    "Scheduled": ["Tadweer cleanup scheduled", "info"],
    "In Progress": ["Cleanup marked in progress", "info"],
    "Cleaned": ["Marked as cleaned", "success"],
    "Rejected": ["Report rejected", "warning"]
  };

  async function mutate(fn) {
    if (busy) return;
    if (!isAdmin()) { toast("Admin role required. Sign in as Dhafra Cleans Admin.", "warning"); return; }
    busy = true;
    const before = clusterState.clusters.length;
    try {
      await fn();
      await refresh(true);
      if (window.DhafraApp) await window.DhafraApp.refreshUser();
      if (clusterState.clusters.length > before) {
        toast("\u26A0\uFE0F Yellow cluster detected: 5+ pins within 5 km. Bulk Tadweer cleanup recommended.", "warning");
      }
    } catch (err) {
      toast(err.message || "Action failed", "error");
    } finally {
      busy = false;
    }
  }

  /* ---------- Events (delegated) ---------- */
  document.addEventListener("click", async (e) => {
    const act = e.target.closest("[data-action]");
    if (!act || act.disabled) return;
    const a = act.dataset.action, id = act.dataset.id;

    if (a === "filter") {
      state.filter = act.dataset.filter;
      renderFilters(); renderMap(); renderList();
    } else if (a === "focus") {
      focusReport(id);
    } else if (a === "jump") {
      jumpToCard(id);
    } else if (a === "focus-cluster") {
      focusCluster(Number(act.dataset.i));
    } else if (a === "admin-login") {
      try {
        const u = await DhafraDB.loginUser("Dhafra Cleans Admin", "Admin");
        if (window.DhafraApp) await window.DhafraApp.refreshUser();
        window.dispatchEvent(new CustomEvent("dhafra:userChanged", { detail: { user: u } }));
        toast("Signed in as " + u.name, "success");
      } catch (err) {
        toast(err.message || "Login failed", "error");
      }
    } else if (a === "zone") {
      const r = findReport(id), zone = act.dataset.zone;
      if (!r) return;
      mutate(async () => {
        await DhafraDB.updateReportStatus(id, r.status, zone);
        toast("Zone set to " + zone + (zone === "Red" ? " (sensitive habitat)" : " (public area)"), "success");
      });
    } else if (a === "status") {
      const r = findReport(id), status = act.dataset.status;
      if (!r) return;
      let extra = null;
      if (status === "Cleaned") {
        if (!isAdmin()) { toast("Admin role required. Sign in as Dhafra Cleans Admin.", "warning"); return; }
        extra = await askAfterPhoto(r);
        if (!extra) return;
      }
      mutate(async () => {
        const res = await DhafraDB.updateReportStatus(id, status, r.zone, extra);
        const n = res.pointsAwardedNow || 0;
        const m = STATUS_MSG[status] || [status, "info"];
        let msg = m[0] + (n ? " \u00B7 +" + n + " pts to " + r.userName : "");
        if (status === "Approved" && !r.zone) msg += " \u00B7 now set a Red or Yellow zone";
        toast(msg, n ? "success" : m[1]);
      });
    } else if (a === "plan-run") {
      planRun();
    } else if (a === "clear-run") {
      route = null; renderRoute(); drawRoute();
    } else if (a === "schedule-run") {
      if (!route) return;
      const stops = route.order.map((o) => o.stop).filter((s) => s.status === "Approved");
      mutate(async () => {
        for (const s of stops) await DhafraDB.updateReportStatus(s.id, "Scheduled", s.zone);
        toast(stops.length + " stops scheduled for the Tadweer run", "success");
      });
    } else if (a === "complete-event") {
      const ev = state.events.find((x) => x.id === id);
      mutate(async () => {
        await DhafraDB.completeEvent(id);
        const n = ev ? (ev.volunteers || []).length : 0;
        toast("Bag pickup confirmed \u00B7 +50 pts to " + n + " volunteer" + (n === 1 ? "" : "s"), "success");
      });
    }
  });

  window.addEventListener("dhafra:userChanged", () => {
    if (ready) refresh(true).catch((e) => console.error("[admin] refresh failed", e));
  });

  /* ---------- Boot ---------- */
  (async function init() {
    await DhafraDB.ready;
    initMap();
    ready = true;
    try { await refresh(true); } catch (e) { console.error("[admin] init failed", e); }
    setInterval(() => {
      if (!document.hidden && !busy) refresh(false).catch(() => {});
    }, 30000);
  })();
})();