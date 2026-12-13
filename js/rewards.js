/* DhafraCleans: rewards.html logic (public leaderboard, progress, badges) */
(function () {
  "use strict";

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const initial = (n) => (String(n).trim().charAt(0) || "?").toUpperCase();
  const APPROVED = ["Approved", "Scheduled", "In Progress", "Cleaned"];
  const isApproved = (r) => !!r.pointsApproved || APPROVED.indexOf(r.status) > -1;
  const MEDALS = ["\uD83E\uDD47", "\uD83E\uDD48", "\uD83E\uDD49"];

  const BADGES = {
    "first-step": { key: "approved", goal: 1 },
    "eco-explorer": { key: "approved", goal: 5 },
    "desert-guardian": { key: "approved", goal: 20 },
    "cleanup-champion": { key: "cleanups", goal: 1 },
    "dhafra-hero": { key: "points", goal: 1000 }
  };

  const last = {};
  function setHtml(el, html, key) {
    if (last[key] === html) return;
    last[key] = html;
    el.innerHTML = html;
  }

  function rankOf(list, i) {
    let j = i;
    while (j > 0 && (list[j - 1].points || 0) === (list[i].points || 0)) j--;
    return j + 1;
  }

  async function render() {
    const [users, reports, events, me] = await Promise.all([
      DhafraDB.getUsers(),
      DhafraDB.getReports(),
      DhafraDB.getEvents(),
      DhafraDB.getCurrentUser()
    ]);
    const meId = me ? me.id : null;

    const reportCount = {}, approvedCount = {};
    reports.forEach((r) => {
      reportCount[r.userId] = (reportCount[r.userId] || 0) + 1;
      if (isApproved(r)) approvedCount[r.userId] = (approvedCount[r.userId] || 0) + 1;
    });

    /* Podium (top 3 non-admin) */
    const champs = users.filter((u) => u.role !== "Admin").slice(0, 3);
    setHtml($("#podium"), champs.map((u, i) =>
      '<div class="podium-place p' + (i + 1) + '">' +
      '<div style="font-size:1.4rem">' + MEDALS[i] + "</div>" +
      '<div class="avatar">' + esc(initial(u.name)) + "</div>" +
      "<b>" + esc(u.name) + (u.id === meId ? " (you)" : "") + "</b>" +
      '<div class="muted">' + esc(u.role) + "</div>" +
      '<div class="pts">' + (u.points || 0) + " pts</div></div>"
    ).join(""), "podium");

    /* Full table */
    setHtml($("#leaderboard-body"), users.map((u, i) => {
      const rk = rankOf(users, i);
      return '<tr class="' + (u.id === meId ? "me" : "") + '">' +
        "<td>" + (rk <= 3 ? MEDALS[rk - 1] + " " : "") + rk + "</td>" +
        "<td>" + esc(u.name) + (u.id === meId ? ' <span class="status-badge status-approved">You</span>' : "") + "</td>" +
        "<td>" + esc(u.role) + "</td>" +
        "<td>" + (reportCount[u.id] || 0) + "</td>" +
        "<td><b>" + (u.points || 0) + "</b></td></tr>";
    }).join("") || '<tr><td colspan="5" class="muted">No participants yet.</td></tr>', "table");

    /* Progress + badges */
    const mine = me ? (users.find((u) => u.id === me.id) || me) : null;
    const stats = { approved: 0, cleanups: 0, points: 0 };
    if (mine) {
      stats.approved = approvedCount[mine.id] || 0;
      stats.points = mine.points || 0;
      stats.cleanups = events.filter((ev) => ev.status === "Completed" && (ev.volunteers || []).indexOf(mine.name) > -1).length;
    }

    let unlocked = 0;
    $$("#badge-grid .badge-card").forEach((card) => {
      const b = BADGES[card.dataset.badge];
      if (!b) return;
      const cur = stats[b.key];
      const got = !!mine && cur >= b.goal;
      if (got) unlocked++;
      card.classList.toggle("locked", !got);
      const st = $(".badge-state", card);
      st.textContent = !mine ? "Sign in to track" : got ? "\u2705 Unlocked" : Math.min(cur, b.goal) + " / " + b.goal;
    });

    const prog = $("#my-progress");
    if (!mine) {
      setHtml(prog,
        '<p style="margin:0 0 .75rem">Sign in to track your points and unlock achievement badges.</p>' +
        '<button type="button" class="btn btn-primary btn-sm" data-action="open-login">Sign In</button>', "prog");
    } else {
      const rk = rankOf(users, Math.max(0, users.findIndex((u) => u.id === mine.id)));
      const pct = Math.min(100, (stats.points / 1000) * 100);
      const left = Math.max(0, 1000 - stats.points);
      setHtml(prog,
        '<div style="display:flex;align-items:center;gap:1rem;flex-wrap:wrap">' +
        '<div class="avatar" style="margin:0">' + esc(initial(mine.name)) + "</div>" +
        '<div style="flex:1;min-width:180px"><b>' + esc(mine.name) + '</b> <span class="muted">' + esc(mine.role) + "</span>" +
        '<div class="muted">Rank #' + rk + " of " + users.length + " &middot; " + unlocked + " of 5 badges unlocked</div></div>" +
        '<div class="text-center"><div class="stat-num">' + stats.points + '</div><div class="stat-label">points</div></div></div>' +
        '<div style="height:10px;background:var(--sand-d);border-radius:999px;overflow:hidden;margin-top:.9rem">' +
        '<div style="height:100%;width:' + pct.toFixed(1) + '%;background:linear-gradient(90deg,var(--green),var(--gold))"></div></div>' +
        '<div class="hint">' + (left ? left + " pts to Dhafra Hero" : "You are a Dhafra Hero!") + "</div>", "prog");
    }
  }

  function safeRender() {
    render().catch((e) => console.error("[rewards] render failed", e));
  }

  window.addEventListener("dhafra:userChanged", safeRender);

  (async function init() {
    await DhafraDB.ready;
    safeRender();
    setInterval(() => { if (!document.hidden) safeRender(); }, 20000);
  })();
})();