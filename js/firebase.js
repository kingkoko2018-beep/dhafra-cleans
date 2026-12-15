// ====== EDIT THIS: paste your Firebase web config ======
const firebaseConfig = {
  apiKey: "AIzaSyDsMbUsWBqJnwOxieQRePQioayCOjt5im4",
  authDomain: "dhafraclean.firebaseapp.com",
  projectId: "dhafraclean",
  storageBucket: "dhafraclean.firebasestorage.app",
  messagingSenderId: "405837154526",
  appId: "1:405837154526:web:ae741b30bcabfcf53f9a4f"
};
// ======================================================================================================

(function () {
  "use strict";

  let useFB = firebaseConfig.apiKey !== "YOUR_API_KEY" && typeof window.firebase !== "undefined";
  let fdb = null;
  if (useFB) {
    try {
      if (!firebase.apps.length) firebase.initializeApp(firebaseConfig);
      fdb = firebase.firestore();
    } catch (e) {
      console.warn("[DhafraDB] Firebase init failed, using localStorage.", e);
      useFB = false;
    }
  }

  const LS = (c) => "dhafra_" + c;
  const CUR = "dhafra_current";
  const slug = (s) => String(s).trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
  const uid = (p) => p + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const readLS = (c) => { try { return JSON.parse(localStorage.getItem(LS(c))) || []; } catch (e) { return []; } };

  /* ---------- Storage abstraction ---------- */
  const store = {
    async all(c) {
      if (useFB) {
        const s = await fdb.collection(c).get();
        return s.docs.map((d) => Object.assign({}, d.data(), { id: d.id }));
      }
      return readLS(c);
    },
    async get(c, id) {
      if (useFB) {
        const d = await fdb.collection(c).doc(id).get();
        return d.exists ? Object.assign({}, d.data(), { id: d.id }) : null;
      }
      return readLS(c).find((x) => x.id === id) || null;
    },
    async put(c, o) {
      if (useFB) {
        await fdb.collection(c).doc(o.id).set(o);
      } else {
        const a = readLS(c), i = a.findIndex((x) => x.id === o.id);
        if (i < 0) a.push(o); else a[i] = o;
        localStorage.setItem(LS(c), JSON.stringify(a));
      }
      return o;
    }
  };

  /* ---------- Toasts ---------- */
  function showToast(message, type) {
    let w = document.getElementById("toast-wrap");
    if (!w) {
      w = document.createElement("div");
      w.id = "toast-wrap";
      document.body.appendChild(w);
    }
    const t = document.createElement("div");
    t.className = "toast toast-" + (type || "info");
    t.textContent = message;
    w.appendChild(t);
    setTimeout(() => {
      t.classList.add("out");
      setTimeout(() => t.remove(), 320);
    }, 3200);
  }

  /* ---------- Seed data ---------- */
  async function seed() {
    const existing = await store.all("users");
    if (existing.length) return;
    const now = Date.now(), day = 864e5;
    const U = (name, role, points) => ({ id: slug(name), name, role, points, createdAt: now - 30 * day });
    const users = [
      U("Osama Al Mansoori", "Citizen", 45),
      U("Fatima Al Mazrouei", "Volunteer", 30),
      U("Zayed Al Dhaheri", "Citizen", 15),
      U("Mariam Al Suwaidi", "Citizen", 15),
      U("Khalid Al Qubaisi", "Citizen", 5),
      { id: "tadweer_admin", name: "Dhafra Cleans Admin", role: "Admin", points: 0, createdAt: now - 60 * day }
    ];
    const R = (n, user, category, weight, lat, lng, locationName, description, status, zone, pa, pc, ago) => ({
      id: "seed_r" + n, userId: slug(user), userName: user, category, weight, lat, lng, locationName,
      description, photo: "", status, zone, pointsApproved: pa, pointsCleaned: pc,
      createdAt: now - ago * day, updatedAt: now - (ago - 1) * day
    });
    // 5-pin YELLOW cluster within ~1 km of Madinat Zayed (all < 5 km) + 1 RED coastal pin at Mirfa
    const reports = [
      R(1, "Osama Al Mansoori", "Plastic", 12, 23.6612, 53.7011, "Madinat Zayed, near souq roundabout", "Plastic bottles and bags piling up beside the roundabout.", "Cleaned", "Yellow", true, true, 12),
      R(2, "Osama Al Mansoori", "General waste", 30, 23.6549, 53.7098, "Madinat Zayed, east service road", "Mixed household waste dumped on the roadside.", "Approved", "Yellow", true, false, 9),
      R(3, "Fatima Al Mazrouei", "Paper", 8, 23.6590, 53.7120, "Madinat Zayed, public park edge", "Cardboard and paper scattered across the park perimeter.", "Approved", "Yellow", true, false, 7),
      R(4, "Zayed Al Dhaheri", "Metal", 25, 23.6531, 53.7019, "Madinat Zayed, industrial lane", "Scrap metal and cans left behind an empty lot.", "Approved", "Yellow", true, false, 5),
      R(5, "Mariam Al Suwaidi", "Glass", 6, 23.6640, 53.7085, "Madinat Zayed, north community garden", "Broken glass bottles near children's play area.", "Pending", null, false, false, 2),
      R(6, "Khalid Al Qubaisi", "Plastic", 18, 24.1121, 53.4430, "Mirfa Beach, turtle nesting shoreline", "Fishing nets and plastic debris on a sensitive nesting coast.", "Approved", "Red", true, false, 3)
    ];
    const E = (n, title, location, lat, lng, d, volunteers) => ({
      id: "seed_e" + n, title, location, lat, lng, date: new Date(now + d * day).toISOString().slice(0, 10),
      status: "Scheduled", volunteers, pointsAwarded: false, createdBy: "Dhafra Cleans Admin", createdAt: now - 2 * day
    });
    const events = [
      E(1, "Mirfa Beach Shoreline Cleanup", "Mirfa Beach, Al Dhafra", 24.1117, 53.4478, 6, ["Fatima Al Mazrouei", "Khalid Al Qubaisi"]),
      E(2, "Liwa Oasis Dune Cleanup", "Liwa Oasis, Al Dhafra", 23.1297, 53.7903, 13, ["Osama Al Mansoori"]),
      E(3, "Ruwais Community Clean Day", "Ruwais, Al Dhafra", 24.1103, 52.7306, 20, [])
    ];
    await Promise.all([].concat(
      users.map((x) => store.put("users", x)),
      reports.map((x) => store.put("reports", x)),
      events.map((x) => store.put("cleanupEvents", x))
    ));
  }

  /* Seed v2 (idempotent, fixed ids): cleanup history + recurring hotspots so the
     Impact page, proof-of-cleanup and recurrence features have demo data even on an
     already-seeded database. Only adds docs that are missing. */
  async function seedV2() {
    const now = Date.now(), day = 864e5;
    const R = (n, user, category, weight, lat, lng, locationName, description, status, zone, createdAgo, cleanedAgo, extra) =>
      Object.assign({
        id: "seed2_r" + n, userId: slug(user), userName: user, category, weight, lat, lng, locationName, description,
        photo: "", status, zone, pointsApproved: status !== "Pending", pointsCleaned: cleanedAgo != null,
        createdAt: now - createdAgo * day, updatedAt: now - (cleanedAgo != null ? cleanedAgo : createdAgo) * day,
        cleanedAt: cleanedAgo != null ? now - cleanedAgo * day : null, afterPhoto: "", verified: null, reopenCount: 0
      }, extra || {});
    const reports = [
      R(1, "Khalid Al Qubaisi", "Plastic", 15, 24.1105, 53.4441, "Mirfa Beach, turtle nesting shoreline", "Plastic bottles and nets tangled in the high-tide line.", "Cleaned", "Red", 24, 21,
        { verified: true, verifiedBy: "Khalid Al Qubaisi", habitat: "Mirfa Coast & Mangroves" }),
      R(2, "Mariam Al Suwaidi", "Plastic", 9, 24.1112, 53.4452, "Mirfa Beach, turtle nesting shoreline", "Plastic is back on the same stretch, near the nesting markers.", "Approved", "Red", 2, null,
        { habitat: "Mirfa Coast & Mangroves" }),
      R(3, "Osama Al Mansoori", "General waste", 40, 23.1285, 53.7731, "Liwa, Moreeb dune camping area", "Leftover camp waste: food packaging, coal bags, bottles.", "Cleaned", "Red", 16, 13,
        { verified: true, verifiedBy: "Osama Al Mansoori", habitat: "Liwa Oasis Farms & Dunes" }),
      R(4, "Zayed Al Dhaheri", "General waste", 22, 23.1301, 53.7745, "Liwa, Moreeb dune camping area", "New pile after the weekend campers left.", "Approved", "Red", 4, null,
        { habitat: "Liwa Oasis Farms & Dunes" }),
      R(5, "Fatima Al Mazrouei", "Metal", 10, 24.1915, 52.6120, "Jebel Dhanna public beach", "Cans and a rusted barbecue grill.", "Cleaned", "Yellow", 10, 8,
        { verified: null }),
      R(6, "Zayed Al Dhaheri", "Glass", 5, 24.1095, 52.7330, "Ruwais Coastal Road lay-by", "Broken bottles at the lay-by.", "Cleaned", "Yellow", 6, 5,
        { verified: true, verifiedBy: "Zayed Al Dhaheri" })
    ];
    for (const r of reports) {
      if (!(await store.get("reports", r.id))) await store.put("reports", r);
    }
  }

  const ready = seed().then(seedV2).catch((e) => console.error("[DhafraDB] seed error", e));

  /* ---------- Points helper ---------- */
  async function addPoints(userId, n) {
    const u = await store.get("users", userId);
    if (!u) return null;
    u.points = (u.points || 0) + n;
    await store.put("users", u);
    return u;
  }

  /* ---------- Public API ---------- */
  const DhafraDB = {
    ready,
    mode: useFB ? "firebase" : "local",
    showToast,

    async getCurrentUser() {
      await ready;
      let c;
      try { c = JSON.parse(localStorage.getItem(CUR)); } catch (e) { c = null; }
      if (!c) return null;
      const fresh = await store.get("users", c.id);
      if (fresh) { localStorage.setItem(CUR, JSON.stringify(fresh)); return fresh; }
      return c;
    },

    async loginUser(name, role) {
      await ready;
      name = String(name || "").trim();
      if (!name) throw new Error("Name required");
      role = role || "Citizen";
      const id = slug(name);
      let u = await store.get("users", id);
      if (!u) u = { id, name, role, points: 0, createdAt: Date.now() };
      else if (u.role !== role) u.role = role;
      await store.put("users", u);
      localStorage.setItem(CUR, JSON.stringify(u));
      return u;
    },

    async logoutUser() { localStorage.removeItem(CUR); },

    async getUsers() {
      await ready;
      return (await store.all("users")).sort((a, b) => (b.points || 0) - (a.points || 0));
    },

    async getReports() {
      await ready;
      return (await store.all("reports")).sort((a, b) => b.createdAt - a.createdAt);
    },

    async addReport(d) {
      await ready;
      if (d.photo && d.photo.length > 900000) throw new Error("Photo too large");
      const r = {
        id: uid("r"),
        userId: slug(d.userName),
        userName: d.userName,
        category: d.category,
        weight: Number(d.weight) || 0,
        lat: Number(d.lat),
        lng: Number(d.lng),
        locationName: d.locationName || "",
        description: d.description || "",
        photo: d.photo || "",
        status: "Pending",
        zone: null,
        habitat: null,
        afterPhoto: "",
        cleanedAt: null,
        verified: null,
        reopenCount: 0,
        pointsApproved: false,
        pointsCleaned: false,
        createdAt: Date.now(),
        updatedAt: Date.now()
      };
      /* Habitat-aware auto-triage: pins inside a sensitive habitat are fast-tracked as Red. */
      const hab = window.DhafraGeo ? window.DhafraGeo.habitatFor(r.lat, r.lng) : null;
      if (hab) { r.habitat = hab.name; r.zone = "Red"; }
      return store.put("reports", r);
    },

    /* extra (optional): { afterPhoto } used as proof when status === "Cleaned" */
    async updateReportStatus(reportId, status, zone, extra) {
      await ready;
      const r = await store.get("reports", reportId);
      if (!r) throw new Error("Report not found");
      r.status = status;
      if (zone === "Red" || zone === "Yellow") r.zone = zone;
      r.updatedAt = Date.now();
      let pts = 0;
      if (status === "Approved" && !r.pointsApproved) {
        pts = 5;
        const all = await store.all("reports");
        const hadFirst = all.some((x) => x.id !== r.id && x.userId === r.userId && x.pointsApproved);
        if (!hadFirst) pts += 10; // first-report bonus
        r.pointsApproved = true;
      }
      if (status === "Cleaned") {
        r.cleanedAt = r.cleanedAt && r.status === "Cleaned" ? r.cleanedAt : Date.now();
        if (extra && extra.afterPhoto) r.afterPhoto = extra.afterPhoto;
        r.verified = null;
      }
      if (status === "Cleaned" && !r.pointsCleaned) {
        pts += 25;
        r.pointsCleaned = true;
      }
      await store.put("reports", r);
      if (pts) await addPoints(r.userId, pts);
      r.pointsAwardedNow = pts; // transient, not persisted
      return r;
    },

    /* Proof-of-cleanup: a citizen confirms the spot is clean (+10, once per report)
       or says it is still dirty, which reopens the job for Tadweer. */
    async verifyCleanup(reportId, userName, ok, note) {
      await ready;
      const r = await store.get("reports", reportId);
      if (!r) throw new Error("Report not found");
      if (r.status !== "Cleaned") throw new Error("Only cleaned reports can be verified");
      r.updatedAt = Date.now();
      let pts = 0;
      if (ok) {
        r.verified = true;
        r.verifiedBy = userName;
        r.verifiedAt = Date.now();
        if (!r.pointsVerified) { pts = 10; r.pointsVerified = true; }
      } else {
        r.verified = false;
        r.status = "Approved";
        r.reopenCount = (r.reopenCount || 0) + 1;
        r.reopenNote = note || "Citizen reported the spot is still dirty";
        r.reopenedBy = userName;
      }
      await store.put("reports", r);
      if (pts) await addPoints(slug(userName), pts);
      r.pointsAwardedNow = pts;
      return r;
    },

    async getEvents() {
      await ready;
      return (await store.all("cleanupEvents")).sort((a, b) => String(a.date).localeCompare(String(b.date)));
    },

    async addEvent(d) {
      await ready;
      const e = {
        id: uid("e"),
        title: d.title,
        location: d.location || "",
        lat: d.lat != null ? Number(d.lat) : null,
        lng: d.lng != null ? Number(d.lng) : null,
        date: d.date,
        status: "Scheduled",
        volunteers: [],
        pointsAwarded: false,
        createdBy: d.createdBy || "",
        createdAt: Date.now()
      };
      return store.put("cleanupEvents", e);
    },

    async joinEvent(eventId, userName) {
      await ready;
      const e = await store.get("cleanupEvents", eventId);
      if (!e) throw new Error("Event not found");
      e.volunteers = e.volunteers || [];
      if (!e.volunteers.includes(userName)) e.volunteers.push(userName);
      return store.put("cleanupEvents", e);
    },

    async completeEvent(eventId) {
      await ready;
      const e = await store.get("cleanupEvents", eventId);
      if (!e) throw new Error("Event not found");
      if (e.pointsAwarded) return e;
      e.status = "Completed";
      e.pointsAwarded = true;
      await store.put("cleanupEvents", e);
      await Promise.all((e.volunteers || []).map((n) => addPoints(slug(n), 50)));
      return e;
    },

    async getRequests() {
      await ready;
      return (await store.all("collectionRequests")).sort((a, b) => b.createdAt - a.createdAt);
    },

    async addRequest(d) {
      await ready;
      return store.put("collectionRequests", {
        id: uid("q"), userName: d.userName, reportId: d.reportId || "", note: d.note || "",
        status: "Pending", createdAt: Date.now()
      });
    },

    async getStats() {
      await ready;
      const [reports, events] = await Promise.all([store.all("reports"), store.all("cleanupEvents")]);
      const vols = new Set();
      events.forEach((e) => (e.volunteers || []).forEach((v) => vols.add(v)));
      return {
        totalReports: reports.length,
        completedCleanups: reports.filter((r) => r.status === "Cleaned").length + events.filter((e) => e.status === "Completed").length,
        totalWeight: reports.reduce((s, r) => s + (Number(r.weight) || 0), 0),
        totalRemoved: reports.filter((r) => r.status === "Cleaned").reduce((s, r) => s + (Number(r.weight) || 0), 0),
        verifiedCleanups: reports.filter((r) => r.status === "Cleaned" && r.verified === true).length,
        totalVolunteers: vols.size
      };
    },

    /* Canvas JPEG compression; shrinks until base64 < ~120 KB */
    compressImage(file, maxWidth = 800, quality = 0.7) {
      const LIMIT = 120 * 1024;
      return new Promise((resolve, reject) => {
        if (!file || !/^image\//.test(file.type)) return reject(new Error("Not an image"));
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
          URL.revokeObjectURL(url);
          let w = Math.min(maxWidth, img.width);
          let q = quality, out = "";
          const cv = document.createElement("canvas");
          const ctx = cv.getContext("2d");
          for (let i = 0; i < 8; i++) {
            cv.width = w;
            cv.height = Math.round(img.height * (w / img.width));
            ctx.fillStyle = "#fff";
            ctx.fillRect(0, 0, cv.width, cv.height);
            ctx.drawImage(img, 0, 0, cv.width, cv.height);
            out = cv.toDataURL("image/jpeg", q);
            if (out.length <= LIMIT) break;
            if (q > 0.4) q -= 0.1; else w = Math.round(w * 0.8);
          }
          resolve(out);
        };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Image load failed")); };
        img.src = url;
      });
    }
  };

  window.DhafraDB = DhafraDB;
})();