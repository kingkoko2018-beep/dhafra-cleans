/* DhafraCleans shared bootstrapper: loaded on ALL pages after js/firebase.js */
(function () {
  "use strict";

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const initial = (n) => (String(n).trim().charAt(0) || "?").toUpperCase();

  let currentUser = null;

  /* ---------- Login modal (inject on subpages) ---------- */
  function ensureModal() {
    if ($("#login-modal")) return;
    const m = document.createElement("div");
    m.className = "modal";
    m.id = "login-modal";
    m.setAttribute("aria-hidden", "true");
    m.innerHTML =
      '<div class="modal-box"><h3>Sign In</h3>' +
      '<form id="login-form" autocomplete="off">' +
      '<div class="form-group"><label for="login-name">Your name</label>' +
      '<input type="text" id="login-name" placeholder="e.g. Osama Al Mansoori" required maxlength="60"></div>' +
      '<div class="form-group"><label for="login-role">Role</label>' +
      '<select id="login-role"><option value="Citizen">Citizen</option><option value="Volunteer">Volunteer</option><option value="Admin">Admin</option></select></div>' +
      '<div class="form-group"><label>Quick demo accounts</label><div style="display:flex;flex-wrap:wrap;gap:.5rem">' +
      '<button type="button" class="btn btn-outline btn-sm" style="color:var(--green-d)" data-action="preset" data-name="Osama Al Mansoori" data-role="Citizen">Osama</button>' +
      '<button type="button" class="btn btn-outline btn-sm" style="color:var(--green-d)" data-action="preset" data-name="Fatima Al Mazrouei" data-role="Volunteer">Fatima</button>' +
      '<button type="button" class="btn btn-outline btn-sm" style="color:var(--green-d)" data-action="preset" data-name="Dhafra Cleans Admin" data-role="Admin">Dhafra Cleans Admin</button>' +
      "</div></div>" +
      '<div style="display:flex;gap:.5rem;flex-wrap:wrap">' +
      '<button type="submit" class="btn btn-primary">Sign In</button>' +
      '<button type="button" class="btn btn-outline" style="color:var(--green-d)" data-action="close-login">Cancel</button>' +
      '<button type="button" class="btn btn-danger hidden" id="logout-btn" data-action="logout">Log Out</button>' +
      "</div></form></div>";
    document.body.appendChild(m);
  }

  function openModal() {
    const m = $("#login-modal");
    if (!m) return;
    if (currentUser) {
      $("#login-name").value = currentUser.name;
      $("#login-role").value = currentUser.role;
    }
    const lo = $("#logout-btn");
    if (lo) lo.classList.toggle("hidden", !currentUser);
    m.classList.add("open");
    m.setAttribute("aria-hidden", "false");
    setTimeout(() => { const i = $("#login-name"); if (i) i.focus(); }, 60);
  }

  function closeModal() {
    const m = $("#login-modal");
    if (!m) return;
    m.classList.remove("open");
    m.setAttribute("aria-hidden", "true");
  }

  /* ---------- Navbar ---------- */
  function highlightNav() {
    let file = location.pathname.split("/").pop() || "index.html";
    if (!file.includes(".")) file = "index.html";
    $$(".navbar .nav-links a").forEach((a) => {
      const href = (a.getAttribute("href") || "").split("#")[0].split("?")[0];
      a.classList.toggle("active", href === file);
    });
  }

  function renderPill() {
    $$(".user-pill").forEach((p) => {
      p.innerHTML = currentUser
        ? esc(currentUser.name.split(" ")[0]) + " &middot; " + esc(currentUser.role) + " <b>" + (currentUser.points || 0) + " pts</b>"
        : "Sign In";
      p.title = currentUser ? "Switch account / log out" : "Sign in";
    });
  }

  async function refreshUser(fire) {
    currentUser = await DhafraDB.getCurrentUser();
    renderPill();
    if (fire) window.dispatchEvent(new CustomEvent("dhafra:userChanged", { detail: { user: currentUser } }));
    return currentUser;
  }

  /* ---------- Home page ---------- */
  async function renderHome() {
    const top = $("#home-top-users");
    const hasStats = $("#stat-reports");
    if (!top && !hasStats) return;
    try {
      if (hasStats) {
        const s = await DhafraDB.getStats();
        $("#stat-reports").textContent = s.totalReports;
        $("#stat-cleanups").textContent = s.completedCleanups;
        const w = $("#stat-weight"); if (w) w.textContent = Math.round(s.totalWeight).toLocaleString();
        const rm = $("#stat-removed"); if (rm) rm.textContent = Math.round(s.totalRemoved || 0).toLocaleString();
        $("#stat-volunteers").textContent = s.totalVolunteers;
      }
      if (top) {
        const users = (await DhafraDB.getUsers()).filter((u) => u.role !== "Admin").slice(0, 3);
        if (!users.length) { top.innerHTML = '<p class="muted">No champions yet. Be the first!</p>'; return; }
        const medals = ["&#129351;", "&#129352;", "&#129353;"];
        const meId = currentUser && currentUser.id;
        top.innerHTML =
          '<div class="table-wrap"><table class="table"><thead><tr><th>#</th><th>Champion</th><th>Role</th><th>Points</th></tr></thead><tbody>' +
          users.map((u, i) =>
            '<tr class="' + (u.id === meId ? "me" : "") + '"><td>' + medals[i] + "</td><td>" + esc(u.name) +
            "</td><td>" + esc(u.role) + "</td><td><b>" + (u.points || 0) + "</b></td></tr>"
          ).join("") + "</tbody></table></div>";
      }
    } catch (e) {
      console.error("[app] home render failed", e);
    }
  }

  /* ---------- Events (delegated) ---------- */
  document.addEventListener("click", async (e) => {
    const t = e.target;

    if (t.closest(".nav-toggle")) {
      const links = $(".nav-links");
      const open = links.classList.toggle("open");
      t.closest(".nav-toggle").setAttribute("aria-expanded", open);
      return;
    }
    if (t.closest(".nav-links a")) {
      const l = $(".nav-links");
      if (l) l.classList.remove("open");
    }

    if (t.closest(".user-pill") || t.closest('[data-action="open-login"]')) {
      ensureModal();
      openModal();
      return;
    }

    if (t.classList && t.classList.contains("modal")) { closeModal(); return; }

    const act = t.closest("[data-action]");
    if (!act) return;
    const a = act.dataset.action;

    if (a === "close-login") closeModal();

    else if (a === "preset") {
      $("#login-name").value = act.dataset.name;
      $("#login-role").value = act.dataset.role;
      $("#login-form").requestSubmit ? $("#login-form").requestSubmit() : $("#login-form").dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
    }

    else if (a === "logout") {
      await DhafraDB.logoutUser();
      closeModal();
      await refreshUser(true);
      DhafraDB.showToast("Logged out", "info");
      renderHome();
    }
  });

  document.addEventListener("submit", async (e) => {
    if (e.target.id !== "login-form") return;
    e.preventDefault();
    const name = $("#login-name").value.trim();
    const role = $("#login-role").value;
    if (!name) { DhafraDB.showToast("Please enter your name", "warning"); return; }
    try {
      const u = await DhafraDB.loginUser(name, role);
      closeModal();
      await refreshUser(true);
      DhafraDB.showToast("Welcome, " + u.name + "!", "success");
      renderHome();
    } catch (err) {
      DhafraDB.showToast(err.message || "Login failed", "error");
    }
  });

  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });

  /* Keep pill/points fresh when other tabs change data (localStorage mode) */
  window.addEventListener("storage", (e) => {
    if (e.key && e.key.indexOf("dhafra_") === 0) refreshUser(true).then(renderHome);
  });

  /* Page scripts can call this after awarding points */
  window.DhafraApp = { refreshUser: () => refreshUser(false), openLogin: () => { ensureModal(); openModal(); } };

  /* ---------- Boot ---------- */
  (async function init() {
    highlightNav();
    ensureModal();
    try {
      await DhafraDB.ready;
      await refreshUser(false);
      await renderHome();
      window.dispatchEvent(new CustomEvent("dhafra:userChanged", { detail: { user: currentUser, initial: true } }));
    } catch (e) {
      console.error("[app] init failed", e);
    }
  })();
})();