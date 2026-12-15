/* DhafraCleans: report.html logic (photo, GPS, submit, my reports) */
(function () {
  "use strict";

  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const toast = (m, t) => DhafraDB.showToast(m, t);

  const PINS = [
    { lat: 24.1108, lng: 53.4447, name: "Mirfa Beach, turtle nesting shoreline" },
    { lat: 23.6585, lng: 53.7052, name: "Madinat Zayed Desert Trail" },
    { lat: 23.1310, lng: 53.7870, name: "Liwa Oasis Dune Track" },
    { lat: 24.1100, lng: 53.4460, name: "Mirfa Beach Shoreline" },
    { lat: 24.1090, lng: 52.7320, name: "Ruwais Coastal Road" }
  ];

  let user = null;
  let photo = "";
  let pos = null;
  let busy = false;
  let lastPin = -1;
  let defaultBox = "";

  /* ---------- GPS ---------- */
  function setGps(state, text) {
    const p = $("#gps-pill");
    p.className = "gps-pill" + (state ? " " + state : "");
    p.textContent = text;
  }

  function setPos(lat, lng) {
    pos = { lat: lat, lng: lng };
    setGps("ok", "\uD83D\uDCCD " + lat.toFixed(5) + ", " + lng.toFixed(5));
    showHabitat(lat, lng);
  }

  /* Habitat-aware auto-triage preview */
  function showHabitat(lat, lng) {
    const el = $("#habitat-alert");
    const h = window.DhafraGeo && lat != null ? DhafraGeo.habitatFor(lat, lng) : null;
    el.classList.toggle("hidden", !h);
    if (h) el.innerHTML = "\uD83C\uDF3F This pin is inside <b>" + esc(h.name) + "</b> (" + esc(h.type) + "). " +
      "It protects " + esc(h.protects) + ". Your report will be <b>auto-flagged Red</b> and fast-tracked for Tadweer.";
  }

  function useMyLocation() {
    if (!navigator.geolocation) {
      setGps("err", "\u26A0\uFE0F GPS not supported. Try the sample pin.");
      return;
    }
    setGps("wait", "\u23F3 Locating\u2026");
    navigator.geolocation.getCurrentPosition(
      (p) => { setPos(p.coords.latitude, p.coords.longitude); toast("Location captured", "success"); },
      () => { pos = null; setGps("err", "\u26A0\uFE0F Location blocked. Try the sample pin."); toast("Could not get GPS. Use the sample pin instead.", "warning"); },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
    );
  }

  function useSamplePin() {
    let i;
    do { i = Math.floor(Math.random() * PINS.length); } while (i === lastPin && PINS.length > 1);
    lastPin = i;
    const p = PINS[i];
    const jitter = () => (Math.random() - 0.5) * 0.004;
    setPos(p.lat + jitter(), p.lng + jitter());
    $("#location-name").value = p.name;
    toast("Sample pin set: " + p.name, "info");
  }

  /* ---------- Photo ---------- */
  function resetBox() {
    $("#photo-box").innerHTML = defaultBox;
    $("#photo-hint").textContent = "Tap the preview again to replace the photo.";
  }

  async function onPhoto(input) {
    const f = input.files && input.files[0];
    if (!f) return;
    const box = $("#photo-box");
    box.textContent = "Compressing photo\u2026";
    try {
      photo = await DhafraDB.compressImage(f);
      box.textContent = "";
      const img = new Image();
      img.src = photo;
      img.alt = "Waste photo preview";
      box.appendChild(img);
      $("#photo-hint").textContent = "Compressed to about " + Math.round(photo.length / 1024) + " KB. Tap the preview to replace it.";
    } catch (e) {
      photo = "";
      resetBox();
      toast(e.message || "Could not process photo", "error");
    }
    input.value = "";
  }

  /* ---------- Auth UI ---------- */
  function updateAuthUI() {
    $("#signin-banner").classList.toggle("hidden", !!user);
    $("#reporter-name").textContent = user ? user.name + " (" + user.role + ")" : "not signed in";
  }

  /* ---------- My reports ---------- */
  const fmtDate = (t) => new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const statusClass = (s) => "status-" + String(s).toLowerCase().replace(/\s+/g, "");

  async function loadMine() {
    const box = $("#my-reports");
    if (!user) {
      box.innerHTML = '<p class="muted">Sign in to see your reports and points.</p>';
      return;
    }
    const all = await DhafraDB.getReports();
    const mine = all.filter((r) => r.userId === user.id);
    if (!mine.length) {
      box.innerHTML = '<div class="card"><p class="muted" style="margin:0">No reports yet. Submit your first one above to earn up to <b>+15 pts</b>.</p></div>';
      return;
    }
    const hasApproved = mine.some((r) => r.pointsApproved);
    let firstId = null;
    if (!hasApproved) {
      const cands = mine.filter((r) => !r.pointsApproved && r.status !== "Rejected");
      if (cands.length) firstId = cands.reduce((a, b) => (a.createdAt <= b.createdAt ? a : b)).id;
    }
    const potential = (r) => {
      if (r.status === "Rejected") return '<span class="muted">No points (rejected)</span>';
      const x = (r.pointsApproved ? 0 : 5 + (r.id === firstId ? 10 : 0)) + (r.pointsCleaned ? 0 : 25);
      return x ? '<span class="muted">Points potential: <b>+' + x + " pts</b></span>" : '<span class="muted">&#9989; All points earned</span>';
    };
    box.innerHTML = mine.slice(0, 10).map((r) => {
      const thumb = r.photo
        ? '<img src="' + esc(r.photo) + '" alt="" style="width:64px;height:64px;object-fit:cover;border-radius:10px;flex:none">'
        : '<div class="avatar" style="margin:0;flex:none;width:64px;height:64px;border-radius:10px">&#9851;</div>';
      const zone = r.zone ? ' <span class="zone-pill zone-' + esc(String(r.zone).toLowerCase()) + '">' + esc(r.zone) + "</span>" : "";
      return '<div class="card" style="display:flex;gap:.9rem;align-items:center;padding:.9rem;margin-bottom:.75rem">' +
        thumb +
        '<div style="flex:1;min-width:0">' +
        '<div style="display:flex;flex-wrap:wrap;gap:.4rem;align-items:center"><b>' + esc(r.category) + '</b> <span class="status-badge ' + statusClass(r.status) + '">' + esc(r.status) + "</span>" + zone + "</div>" +
        '<div class="muted">' + esc(r.weight) + " kg &middot; " + esc(r.locationName || "Pinned location") + " &middot; " + esc(fmtDate(r.createdAt)) + "</div>" +
        "<div>" + potential(r) + "</div>" + proofBlock(r) + "</div></div>";
    }).join("");
  }

  function proofBlock(r) {
    if (r.status !== "Cleaned") {
      return r.reopenCount ? '<div class="muted" style="color:#842029">You reopened this job. Tadweer has been asked to return.</div>' : "";
    }
    const imgs = '<div class="ba-row">' +
      (r.photo ? '<figure><img src="' + esc(r.photo) + '" alt=""><figcaption>Before (yours)</figcaption></figure>' : "") +
      '<figure>' + (r.afterPhoto ? '<img src="' + esc(r.afterPhoto) + '" alt="">' : '<div class="ba-ph">No after photo uploaded</div>') +
      "<figcaption>After (Tadweer)</figcaption></figure></div>";
    if (r.verified === true) return imgs + '<span class="verify-pill ok">\u2714 You confirmed this spot is clean</span>';
    return imgs + '<div style="margin-top:.5rem"><b>Is the spot really clean now?</b> ' +
      '<div style="display:flex;gap:.4rem;flex-wrap:wrap;margin-top:.35rem">' +
      '<button type="button" class="btn btn-primary btn-sm" data-action="verify-ok" data-id="' + esc(r.id) + '">\u2714 Yes, it\'s clean (+10 pts)</button>' +
      '<button type="button" class="btn btn-danger btn-sm" data-action="verify-no" data-id="' + esc(r.id) + '">Still dirty, reopen</button></div></div>';
  }

  async function refresh() {
    try {
      user = await DhafraDB.getCurrentUser();
      updateAuthUI();
      await loadMine();
    } catch (e) {
      console.error("[reports] refresh failed", e);
    }
  }

  /* ---------- Events (delegated) ---------- */
  document.addEventListener("click", async (e) => {
    const act = e.target.closest("[data-action]");
    if (!act) return;
    const a = act.dataset.action;
    if (a === "verify-ok" || a === "verify-no") {
      if (!user) return;
      try {
        const res = await DhafraDB.verifyCleanup(act.dataset.id, user.name, a === "verify-ok");
        toast(a === "verify-ok" ? "Thanks! Cleanup verified" + (res.pointsAwardedNow ? " \u00B7 +" + res.pointsAwardedNow + " pts" : "") : "Job reopened. Tadweer will return to this spot.", a === "verify-ok" ? "success" : "warning");
        if (window.DhafraApp) await window.DhafraApp.refreshUser();
        await loadMine();
      } catch (err) { toast(err.message || "Could not save", "error"); }
      return;
    }
    if (a === "use-gps") useMyLocation();
    else if (a === "sample-pin") useSamplePin();
    else if (a === "demo-login") {
      try {
        const u = await DhafraDB.loginUser("Osama Al Mansoori", "Citizen");
        if (window.DhafraApp) await window.DhafraApp.refreshUser();
        window.dispatchEvent(new CustomEvent("dhafra:userChanged", { detail: { user: u } }));
        toast("Signed in as " + u.name, "success");
      } catch (err) {
        toast(err.message || "Login failed", "error");
      }
    }
  });

  document.addEventListener("change", (e) => {
    if (e.target.id === "photo-input") onPhoto(e.target);
  });

  document.addEventListener("submit", async (e) => {
    if (e.target.id !== "report-form") return;
    e.preventDefault();
    if (busy) return;
    if (!user) {
      toast("Please sign in before submitting", "warning");
      if (window.DhafraApp) window.DhafraApp.openLogin();
      return;
    }
    const cat = $("#category").value;
    const w = parseFloat($("#weight").value);
    if (!cat) { toast("Please choose a waste category", "warning"); return; }
    if (!(w >= 0.5)) { toast("Estimated weight must be at least 0.5 kg", "warning"); return; }
    if (!pos) { toast("Please set a location (GPS or sample pin)", "warning"); return; }

    const btn = $("#submit-btn");
    busy = true;
    btn.disabled = true;
    btn.textContent = "Submitting\u2026";
    $("#report-success").classList.add("hidden");
    try {
      await DhafraDB.addReport({
        userName: user.name,
        category: cat,
        weight: w,
        lat: pos.lat,
        lng: pos.lng,
        locationName: $("#location-name").value.trim() || "Al Dhafra pin (" + pos.lat.toFixed(3) + ", " + pos.lng.toFixed(3) + ")",
        description: $("#description").value.trim(),
        photo: photo
      });
      e.target.reset();
      photo = "";
      pos = null;
      resetBox();
      setGps("", "\uD83D\uDCCD Location not set");
      showHabitat(null);
      const ok = $("#report-success");
      ok.classList.remove("hidden");
      ok.scrollIntoView({ behavior: "smooth", block: "center" });
      toast("Report submitted!", "success");
      await loadMine();
    } catch (err) {
      toast(err.message || "Could not submit report", "error");
    } finally {
      busy = false;
      btn.disabled = false;
      btn.textContent = "Submit Report";
    }
  });

  window.addEventListener("dhafra:userChanged", refresh);

  /* ---------- Boot ---------- */
  (async function init() {
    defaultBox = $("#photo-box").innerHTML;
    await DhafraDB.ready;
    await refresh();
  })();
})();