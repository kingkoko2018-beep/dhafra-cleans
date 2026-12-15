/* DhafraCleans: impact.html logic (outcome KPIs, habitat coverage, hotspots, proof gallery, open-data export) */
(function () {
  "use strict";

  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const toast = (m, t) => DhafraDB.showToast(m, t);
  const Geo = window.DhafraGeo;
  const fmtDate = (t) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

  let reports = [], user = null;

  function median(a) {
    if (!a.length) return null;
    const s = a.slice().sort((x, y) => x - y), m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }

  function renderKpis() {
    const valid = reports.filter((r) => r.status !== "Rejected");
    const cleaned = valid.filter((r) => r.status === "Cleaned");
    const kgAll = valid.reduce((s, r) => s + (Number(r.weight) || 0), 0);
    const kgOut = cleaned.reduce((s, r) => s + (Number(r.weight) || 0), 0);
    const days = cleaned.map((r) => (Geo.cleanedTime(r) - r.createdAt) / 864e5).filter((d) => d >= 0);
    const ver = cleaned.filter((r) => r.verified === true).length;
    $("#k-removed").textContent = Math.round(kgOut).toLocaleString();
    $("#k-removed-n").textContent = "of " + Math.round(kgAll).toLocaleString() + " kg reported";
    $("#k-resolved").textContent = valid.length ? Math.round((cleaned.length / valid.length) * 100) + "%" : "0%";
    $("#k-resolved-n").textContent = cleaned.length + " of " + valid.length + " reports";
    const md = median(days);
    $("#k-time").textContent = md == null ? "-" : md.toFixed(1);
    $("#k-verified").textContent = cleaned.length ? Math.round((ver / cleaned.length) * 100) + "%" : "0%";
    $("#k-verified-n").textContent = ver + " of " + cleaned.length + " cleanups confirmed";
  }

  function renderHabitats() {
    $("#hab-body").innerHTML = Geo.HABITATS.map((h) => {
      const inH = reports.filter((r) => r.status !== "Rejected" && Geo.habitatFor(r.lat, r.lng) === h);
      const open = inH.filter(Geo.isOpen).length;
      const kg = inH.filter((r) => r.status === "Cleaned").reduce((s, r) => s + (Number(r.weight) || 0), 0);
      return "<tr><td><b>" + esc(h.name) + '</b><div class="muted">' + esc(h.type) + "</div></td><td>" + esc(h.protects) + "</td><td>" + inH.length +
        "</td><td>" + (open ? '<span class="zone-pill zone-red">' + open + " open</span>" : '<span class="muted">0</span>') + "</td><td>" + kg + "</td></tr>";
    }).join("");
  }

  function renderHotspots() {
    const hs = Geo.hotspots(reports);
    $("#hotspots").innerHTML = hs.length ? hs.map((h) =>
      '<div class="card" style="border-left:5px solid #7c3aed;margin-bottom:.75rem;padding:1rem">' +
      '<div style="display:flex;flex-wrap:wrap;gap:.4rem;align-items:center"><b>' + esc(h.name) + "</b>" +
      (h.habitat ? ' <span class="habitat-pill">🌿 ' + esc(h.habitat) + "</span>" : "") +
      ' <span class="repeat-pill">' + h.reports + " reports &middot; " + h.cleanups + " cleanup" + (h.cleanups === 1 ? "" : "s") + " &middot; " + h.kg + " kg</span></div>" +
      '<div style="margin-top:.4rem"><b>Recommended prevention:</b> ' + esc(h.action) + "</div></div>"
    ).join("") : '<div class="card"><p class="muted" style="margin:0">No recurring hotspots yet. A hotspot appears when a spot is reported again after Tadweer cleaned it.</p></div>';
  }

  function renderProof() {
    const cleaned = reports.filter((r) => r.status === "Cleaned").sort((a, b) => Geo.cleanedTime(b) - Geo.cleanedTime(a)).slice(0, 8);
    if (!cleaned.length) { $("#proof-grid").innerHTML = '<p class="muted">No cleanups yet.</p>'; return; }
    $("#proof-grid").innerHTML = cleaned.map((r) => {
      const ph = (src, label) => src ? '<img src="' + esc(src) + '" alt="' + label + ' photo">' : '<div class="ba-ph">No ' + label.toLowerCase() + " photo" + (String(r.id).indexOf("seed") === 0 ? " (demo record)" : "") + "</div>";
      const check = r.verified === true
        ? '<span class="verify-pill ok">✔ Verified by ' + esc(r.verifiedBy || "a citizen") + "</span>"
        : '<span class="verify-pill">Awaiting citizen check</span>' +
          (user ? ' <button type="button" class="btn btn-primary btn-sm" data-action="verify-ok" data-id="' + esc(r.id) + '">Confirm clean</button>' +
            ' <button type="button" class="btn btn-danger btn-sm" data-action="verify-no" data-id="' + esc(r.id) + '">Still dirty</button>'
            : ' <button type="button" class="btn btn-outline btn-sm" style="color:var(--green-d)" data-action="open-login">Sign in to verify</button>');
      return '<div class="card" style="padding:1rem"><b>' + esc(r.locationName || "Pinned location") + "</b>" +
        '<div class="muted">' + esc(r.category) + " &middot; " + esc(r.weight) + " kg &middot; cleaned " + esc(fmtDate(Geo.cleanedTime(r))) + "</div>" +
        '<div class="ba-row"><figure>' + ph(r.photo, "Before") + "<figcaption>Before</figcaption></figure><figure>" + ph(r.afterPhoto, "After") +
        "<figcaption>After</figcaption></figure></div>" + '<div style="margin-top:.6rem">' + check + "</div></div>";
    }).join("");
  }

  /* ---------- Export (no photos, no names) ---------- */
  function rows() {
    return reports.map((r) => {
      const h = Geo.habitatFor(r.lat, r.lng);
      return {
        id: r.id, category: r.category, weight_kg: Number(r.weight) || 0, lat: Number(r.lat), lng: Number(r.lng),
        area: Geo.nearestPlace(Number(r.lat), Number(r.lng)), habitat: h ? h.name : "", zone: r.zone || "", status: r.status,
        reported_at: new Date(r.createdAt).toISOString(), cleaned_at: Geo.cleanedTime(r) ? new Date(Geo.cleanedTime(r)).toISOString() : "",
        citizen_verified: r.verified === true, recurring_spot: Geo.isRepeat(r, reports)
      };
    });
  }
  function download(name, text, type) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: type }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function exportGeoJSON() {
    const fc = { type: "FeatureCollection", features: rows().filter((r) => Number.isFinite(r.lat)).map((r) => ({
      type: "Feature", geometry: { type: "Point", coordinates: [r.lng, r.lat] }, properties: r })) };
    download("dhafra-cleans-reports.geojson", JSON.stringify(fc, null, 2), "application/geo+json");
  }
  function exportCSV() {
    const rs = rows();
    if (!rs.length) return;
    const keys = Object.keys(rs[0]);
    const cell = (v) => { const s = String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    download("dhafra-cleans-reports.csv", [keys.join(",")].concat(rs.map((r) => keys.map((k) => cell(r[k])).join(","))).join("\n"), "text/csv");
  }

  async function refresh() {
    [reports, user] = await Promise.all([DhafraDB.getReports(), DhafraDB.getCurrentUser()]);
    renderKpis();
    renderHabitats();
    renderHotspots();
    renderProof();
  }

  document.addEventListener("click", async (e) => {
    const act = e.target.closest("[data-action]");
    if (!act) return;
    const a = act.dataset.action;
    if (a === "export-geojson") exportGeoJSON();
    else if (a === "export-csv") exportCSV();
    else if ((a === "verify-ok" || a === "verify-no") && user) {
      try {
        const res = await DhafraDB.verifyCleanup(act.dataset.id, user.name, a === "verify-ok");
        toast(a === "verify-ok" ? "Cleanup verified" + (res.pointsAwardedNow ? " · +" + res.pointsAwardedNow + " pts" : "") : "Job reopened for Tadweer", a === "verify-ok" ? "success" : "warning");
        if (window.DhafraApp) await window.DhafraApp.refreshUser();
        await refresh();
      } catch (err) { toast(err.message || "Could not save", "error"); }
    }
  });

  window.addEventListener("dhafra:userChanged", () => refresh().catch(console.error));

  (async function init() {
    await DhafraDB.ready;
    try { await refresh(); } catch (e) { console.error("[impact] init failed", e); }
  })();
})();
