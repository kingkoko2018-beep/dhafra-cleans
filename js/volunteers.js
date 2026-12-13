/* DhafraCleans: volunteers.html logic (create/join/complete cleanup events, invite links) */
(function () {
  "use strict";

  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const toast = (m, t) => DhafraDB.showToast(m, t);

  const state = { user: null, reports: [], events: [], sites: [] };
  let busy = false;
  let highlightId = new URLSearchParams(location.search).get("event");
  let highlighted = false;

  /* ---------- Helpers ---------- */
  function inviteUrl(id) {
    const base = location.href.split("#")[0].split("?")[0];
    return base + "?event=" + encodeURIComponent(id);
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) { /* fall through */ }
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.cssText = "position:fixed;opacity:0;top:0;left:0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch (e) {
      return false;
    }
  }

  const fmtDate = (d) => {
    const t = new Date(d);
    return isNaN(t) ? String(d) : t.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  };

  const findEvent = (id) => state.events.find((e) => e.id === id);

  function needLogin() {
    toast("Please sign in first", "warning");
    if (window.DhafraApp) window.DhafraApp.openLogin();
  }

  /* ---------- Sites ---------- */
  function computeSites() {
    state.sites = state.reports
      .filter((r) => r.status === "Approved" || r.status === "Pending" || r.status === "Scheduled" || r.status === "In Progress")
      .sort((a, b) => (a.zone === "Red" ? 0 : a.zone === "Yellow" ? 1 : 2) - (b.zone === "Red" ? 0 : b.zone === "Yellow" ? 1 : 2) || b.createdAt - a.createdAt);
  }

  const siteLabel = (r) => r.locationName || ("Pinned site (" + Number(r.lat).toFixed(3) + ", " + Number(r.lng).toFixed(3) + ")");

  function renderSites() {
    const el = $("#sites-list");
    const sel = $("#event-location");
    const prev = sel.value;

    sel.innerHTML = '<option value="">Select a site</option>' +
      state.sites.map((r) => '<option value="' + esc(r.id) + '">' + esc(siteLabel(r)) + " (" + esc(r.category) + ", " + esc(r.weight) + " kg)</option>").join("") +
      '<option value="__custom">Custom location&hellip;</option>';
    if (prev && Array.prototype.some.call(sel.options, (o) => o.value === prev)) sel.value = prev;

    if (!state.sites.length) {
      el.innerHTML = '<p class="muted">No open waste sites right now. Use a custom location instead.</p>';
      return;
    }
    el.innerHTML = '<div style="max-height:420px;overflow-y:auto;padding-right:.25rem">' + state.sites.map((r) => {
      const zone = r.zone ? ' <span class="zone-pill zone-' + esc(String(r.zone).toLowerCase()) + '">' + esc(r.zone) + "</span>" : "";
      return '<div style="display:flex;gap:.75rem;align-items:center;justify-content:space-between;border-bottom:1px solid var(--sand-d);padding:.6rem 0">' +
        '<div style="min-width:0"><b>' + esc(siteLabel(r)) + "</b>" + zone +
        '<div class="muted">' + esc(r.category) + " &middot; " + esc(r.weight) + " kg &middot; " +
        '<span class="status-badge status-' + esc(String(r.status).toLowerCase().replace(/\s+/g, "")) + '">' + esc(r.status) + "</span></div></div>" +
        '<button type="button" class="btn btn-outline btn-sm" style="color:var(--green-d);flex:none" data-action="use-site" data-id="' + esc(r.id) + '">Use This Site</button></div>';
    }).join("") + "</div>";
  }

  function useSite(id) {
    const r = state.sites.find((x) => x.id === id);
    if (!r) return;
    $("#event-location").value = r.id;
    $("#custom-loc-group").classList.add("hidden");
    const t = $("#event-title");
    if (!t.value.trim()) t.value = siteLabel(r) + " Cleanup";
    $("#create-card").scrollIntoView({ behavior: "smooth", block: "center" });
    toast("Site selected: " + siteLabel(r), "info");
  }

  /* ---------- Events ---------- */
  function actionButtons(ev) {
    const u = state.user;
    const done = ev.status === "Completed";
    const vols = ev.volunteers || [];
    const joined = !!u && vols.indexOf(u.name) > -1;
    let html = "";

    if (done) {
      html += '<button type="button" class="btn btn-sm btn-outline" style="color:var(--green-d)" disabled>&#9989; Completed</button>';
    } else {
      html += joined
        ? '<button type="button" class="btn btn-sm btn-primary" disabled>Joined &#10003;</button>'
        : '<button type="button" class="btn btn-sm btn-primary" data-action="join" data-id="' + esc(ev.id) + '">Join Cleanup (+50 pts when done)</button>';
    }
    html += '<button type="button" class="btn btn-sm btn-outline" style="color:var(--green-d)" data-action="copy-link" data-id="' + esc(ev.id) + '">Copy Link</button>';

    if (!done) {
      const can = vols.length > 0;
      html += '<button type="button" class="btn btn-sm btn-gold" data-action="finish" data-id="' + esc(ev.id) + '"' +
        (can ? "" : ' disabled title="At least one volunteer must join first"') + ">Finish &amp; Request Tadweer Bag Pickup</button>";
    }
    return html;
  }

  function renderEvents() {
    const el = $("#volunteer-events-list");
    const list = state.events.slice().sort((a, b) =>
      (a.status === "Completed") - (b.status === "Completed") ||
      (a.status === "Completed" ? String(b.date).localeCompare(String(a.date)) : String(a.date).localeCompare(String(b.date))));

    if (!list.length) {
      el.innerHTML = '<div class="card"><p class="muted" style="margin:0">No cleanups scheduled yet. Create the first one above!</p></div>';
      return;
    }

    el.innerHTML = '<div class="grid grid-2" style="align-items:start">' + list.map((ev) => {
      const vols = ev.volunteers || [];
      const done = ev.status === "Completed";
      return '<div class="card" data-eid="' + esc(ev.id) + '" style="transition:box-shadow .3s">' +
        '<div style="display:flex;flex-wrap:wrap;gap:.4rem;align-items:center;justify-content:space-between">' +
        "<h3 style=\"margin:0\">" + esc(ev.title) + "</h3>" +
        '<span class="status-badge ' + (done ? "status-cleaned" : "status-scheduled") + '">' + esc(ev.status) + "</span></div>" +
        '<div class="muted" style="margin-top:.4rem">&#127970; ' + esc(ev.createdBy || "Community") + "</div>" +
        '<div class="muted">&#128205; ' + esc(ev.location || "Al Dhafra") + "</div>" +
        '<div class="muted">&#128197; ' + esc(fmtDate(ev.date)) + "</div>" +
        '<div style="margin:.5rem 0"><b>&#128101; ' + vols.length + " volunteer" + (vols.length === 1 ? "" : "s") + "</b>" +
        (vols.length ? '<div class="muted">' + vols.map(esc).join(", ") + "</div>" : '<div class="muted">Be the first to join!</div>') + "</div>" +
        '<div style="display:flex;flex-wrap:wrap;gap:.4rem">' + actionButtons(ev) + "</div></div>";
    }).join("") + "</div>";

    applyHighlight();
  }

  function applyHighlight() {
    if (!highlightId || highlighted) return;
    const el = Array.prototype.find.call(document.querySelectorAll("[data-eid]"), (x) => x.dataset.eid === highlightId);
    if (!el) return;
    highlighted = true;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.style.boxShadow = "0 0 0 4px var(--gold)";
    setTimeout(() => { el.style.boxShadow = ""; }, 3500);
  }

  /* ---------- Data ---------- */
  async function refresh() {
    const [user, reports, events] = await Promise.all([
      DhafraDB.getCurrentUser(), DhafraDB.getReports(), DhafraDB.getEvents()
    ]);
    state.user = user;
    state.reports = reports;
    state.events = events;
    computeSites();
    renderSites();
    renderEvents();
    const org = $("#org-name");
    if (user && !org.value.trim()) org.value = user.name;
  }

  const safeRefresh = () => refresh().catch((e) => console.error("[volunteers] refresh failed", e));

  /* ---------- Actions ---------- */
  async function join(id) {
    if (!state.user) return needLogin();
    if (busy) return;
    busy = true;
    try {
      await DhafraDB.joinEvent(id, state.user.name);
      toast("You joined the cleanup! +50 pts once it is completed", "success");
      await refresh();
    } catch (err) {
      toast(err.message || "Could not join", "error");
    } finally { busy = false; }
  }

  async function finish(id) {
    if (!state.user) return needLogin();
    const ev = findEvent(id);
    if (!ev) return;
    if (!(ev.volunteers || []).length) { toast("At least one volunteer must join first", "warning"); return; }
    if (busy) return;
    busy = true;
    try {
      await DhafraDB.completeEvent(id);
      const n = (ev.volunteers || []).length;
      toast("Cleanup complete. Tadweer bag pickup requested \u00B7 +50 pts to " + n + " volunteer" + (n === 1 ? "" : "s"), "success");
      await refresh();
      if (window.DhafraApp) await window.DhafraApp.refreshUser();
    } catch (err) {
      toast(err.message || "Could not complete event", "error");
    } finally { busy = false; }
  }

  async function copyLink(id, btnEl) {
    const ok = await copyText(inviteUrl(id));
    toast(ok ? "Invite link copied" : "Copy failed. Select the link and copy manually.", ok ? "success" : "error");
    if (ok && btnEl) {
      const t = btnEl.textContent;
      btnEl.textContent = "Copied \u2713";
      setTimeout(() => { btnEl.textContent = t; }, 1500);
    }
  }

  /* ---------- Events (delegated) ---------- */
  document.addEventListener("click", (e) => {
    const act = e.target.closest("[data-action]");
    if (!act || act.disabled) return;
    const a = act.dataset.action, id = act.dataset.id;

    if (a === "use-site") useSite(id);
    else if (a === "join") join(id);
    else if (a === "finish") finish(id);
    else if (a === "copy-link") copyLink(id, act);
    else if (a === "copy-invite") {
      const v = $("#invite-link").value;
      if (v) copyText(v).then((ok) => toast(ok ? "Invite link copied" : "Copy failed", ok ? "success" : "error"));
    }
  });

  document.addEventListener("change", (e) => {
    if (e.target.id === "event-location") {
      const custom = e.target.value === "__custom";
      $("#custom-loc-group").classList.toggle("hidden", !custom);
      if (custom) $("#custom-location").focus();
    }
  });

  document.addEventListener("focusin", (e) => {
    if (e.target.id === "invite-link") e.target.select();
  });

  document.addEventListener("submit", async (e) => {
    if (e.target.id !== "event-form") return;
    e.preventDefault();
    if (busy) return;
    if (!state.user) return needLogin();

    const org = $("#org-name").value.trim();
    const title = $("#event-title").value.trim();
    const date = $("#event-date").value;
    const sel = $("#event-location").value;
    if (!org || !title) { toast("Organization and event title are required", "warning"); return; }
    if (!date) { toast("Please choose a date", "warning"); return; }
    if (!sel) { toast("Please choose a cleanup site", "warning"); return; }

    let location = "", lat = null, lng = null;
    if (sel === "__custom") {
      location = $("#custom-location").value.trim();
      if (!location) { toast("Please enter a custom location", "warning"); return; }
    } else {
      const site = state.sites.find((r) => r.id === sel);
      if (!site) { toast("Selected site not found", "error"); return; }
      location = siteLabel(site);
      lat = site.lat;
      lng = site.lng;
    }

    const btnEl = $("#event-submit");
    busy = true;
    btnEl.disabled = true;
    btnEl.textContent = "Creating\u2026";
    try {
      const ev = await DhafraDB.addEvent({ title: title, location: location, lat: lat, lng: lng, date: date, createdBy: org });
      e.target.reset();
      $("#custom-loc-group").classList.add("hidden");
      $("#org-name").value = org;
      $("#invite-link").value = inviteUrl(ev.id);
      $("#invite-box").classList.remove("hidden");
      toast("Cleanup event created!", "success");
      highlightId = ev.id;
      highlighted = false;
      await refresh();
    } catch (err) {
      toast(err.message || "Could not create event", "error");
    } finally {
      busy = false;
      btnEl.disabled = false;
      btnEl.textContent = "Create Cleanup Event";
    }
  });

  window.addEventListener("dhafra:userChanged", safeRefresh);

  /* ---------- Boot ---------- */
  (async function init() {
    const d = $("#event-date");
    const today = new Date();
    d.min = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    await DhafraDB.ready;
    await safeRefresh();
    if (highlightId && !findEvent(highlightId)) toast("That invite link points to an event that no longer exists", "warning");
  })();
})();