// ===== SchoolPlus connection settings =====
// Paste your own values from Supabase (Project Settings > API, or the "Connect" button)
const SUPABASE_URL = "https://oigotobjtzwcgsxcttjq.supabase.co";
const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9pZ290b2JqdHp3Y2dzeGN0dGpxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTY5MjU4NzUsImV4cCI6MjExMjUwMTg3NX0.Wu7dhrdUYUS_xTwB6J7S6-AdSPd7AxLG1FkfODE0MXo";

// Creates the connection used by every page
const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { global: { fetch: (u, o) => retryFetch(u, o) } });

// Loads the school name into any element with class="school-name"
async function loadSchoolName() {
  const { data } = await db.from("school_settings").select("school_name, motto").single();
  if (data) {
    document.querySelectorAll(".school-name").forEach(el => el.textContent = data.school_name);
    document.querySelectorAll(".school-motto").forEach(el => el.textContent = data.motto || "");
    document.title = data.school_name + " · SchoolPlus";
  }
}

// ===== Shared helpers used by every page =====

// Protects the page from odd characters in names
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, c =>
    ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
}

// Reads a text box by its id
function val(id) { return document.getElementById(id).value.trim(); }

// Shows a green (ok) or red message
function showMsg(text, ok, boxId = "msg") {
  const m = document.getElementById(boxId);
  if (!m) return;
  m.textContent = text;
  m.className = ok ? "success" : "error";
}

// Gets the logged-in session, renewing the pass if it has expired
async function freshSession() {
  let { data: { session } } = await db.auth.getSession();
  if (!session) return null;
  const { error } = await db.from("profiles").select("id").eq("id", session.user.id).maybeSingle();
  if (error && /jwt/i.test(error.message)) {
    const { data, error: refreshError } = await db.auth.refreshSession();
    if (refreshError || !data.session) { await db.auth.signOut(); return null; }
    session = data.session;
  }
  return session;
}

// Sends people away unless they are logged in with an allowed role
async function requireRole(allowed) {
  const session = await freshSession();
  if (!session) { location.href = "index.html"; return null; }
  const { data: me } = await db.from("profiles")
    .select("role, full_name").eq("id", session.user.id).single();
  if (!me || !allowed.includes(me.role)) { location.href = "dashboard.html"; return null; }
  return { id: session.user.id, role: me.role, name: me.full_name };
}

// ===== Class levels (Nursery to Grade 12) =====
const GRADE_LEVELS = [
  { value: -2, label: "Nursery" },
  { value: -1, label: "K-I" },
  { value: 0,  label: "K-II" },
  { value: 1,  label: "Grade 1" },  { value: 2,  label: "Grade 2" },  { value: 3,  label: "Grade 3" },
  { value: 4,  label: "Grade 4" },  { value: 5,  label: "Grade 5" },  { value: 6,  label: "Grade 6" },
  { value: 7,  label: "Grade 7" },  { value: 8,  label: "Grade 8" },  { value: 9,  label: "Grade 9" },
  { value: 10, label: "Grade 10" }, { value: 11, label: "Grade 11" }, { value: 12, label: "Grade 12" }
];

function gradeLabel(value) {
  const g = GRADE_LEVELS.find(x => x.value === Number(value));
  return g ? g.label : "Grade " + value;
}

function gradeOptions() {
  return GRADE_LEVELS.map(g => `<option value="${g.value}">${g.label}</option>`).join("");
}

// ===== Money =====
// Change "US$" to "L$" if your school bills in Liberian dollars
const CURRENCY = "US$";
function formatMoney(n) {
  return CURRENCY + " " + Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// ===== Loads the school's details (name, motto, contact, logo) into the page =====
let SCHOOL = {};
async function loadSchoolName() {
  const { data } = await db.from("school_settings")
    .select("school_name, motto, address, phone, email, logo_url").single();
  if (!data) return;
  SCHOOL = data;
  document.querySelectorAll(".school-name").forEach(el => el.textContent = data.school_name);
  document.querySelectorAll(".school-motto").forEach(el => el.textContent = data.motto || "");
  const contact = [data.address, data.phone, data.email].filter(Boolean).join(" · ");
  document.querySelectorAll(".school-contact").forEach(el => el.textContent = contact);
  const initials = data.school_name.split(/\s+/).map(w => w[0]).join("").slice(0, 3).toUpperCase();
  document.querySelectorAll(".school-logo").forEach(el => {
    el.textContent = "";
    if (data.logo_url) {
      const img = document.createElement("img");
      img.src = data.logo_url; img.alt = "";
      el.appendChild(img);
    } else {
      el.textContent = initials;
    }
  });
  document.title = data.school_name + " · SchoolPlus";
}

// ===== Menus: used by the sidebar and the dashboard =====
const MENUS = {
  admin:          ["Users","Students","Parents","Staff","Classes","Subjects","Timetable","Attendance","Grades","Report Cards","Finance","Payments","Expenses","Library","Health","Announcements","Reports","Settings"],
  principal:      ["Students","Staff","Attendance","Grades","Report Cards","Approvals","Finance","Timetable","Discipline","Announcements","Events","Reports","Settings"],
  vice_principal: ["Students","Attendance","Grades","Discipline","Timetable","Announcements","Events","Reports"],
  registrar:      ["Admissions","Students","Parents","Classes","Announcements"],
  accountant:     ["Fees","Invoices","Payments","Scholarships","Expenses","Payroll","Balances","Reports"],
  teacher:        ["My Classes","Attendance","Grades","Report Comments","Discipline","Timetable","Messages"],
  librarian:      ["Books","Loans","Overdue"],
  nurse:          ["Health Records","Clinic Visits"],
  staff:          ["Announcements"],
  student:        ["My Grades","My Attendance","Timetable","Fees","Library","Announcements"],
  parent:         ["My Children","Grades","Attendance","Fees & Payments","Messages","Announcements"]
};
const ICONS = { Users:"👥", Students:"🧑‍🎓", Parents:"👨‍👩‍👧", Staff:"🧑‍🏫", Classes:"🏫", Subjects:"📚",
  Attendance:"✅", Grades:"📝", Finance:"💰", Library:"📖", Health:"🩺", Announcements:"📢", Reports:"📊",
  Settings:"⚙️", "Report Cards":"📄", Approvals:"✔️", Discipline:"⚖️", Events:"📅", Timetable:"🗓️",
  Admissions:"📥", Fees:"💵", Invoices:"🧾", Payments:"💳", Scholarships:"🎓", Expenses:"📤", Payroll:"🏦",
  Balances:"⚖️", "My Classes":"🏫", "Report Comments":"💬", Messages:"✉️", Books:"📚", Loans:"🔁",
  Overdue:"⏰", "Health Records":"🩺", "Clinic Visits":"🏥", "My Grades":"📝", "My Attendance":"✅",
  "My Children":"👨‍👩‍👧", "Fees & Payments":"💵" };

// Pages that are finished (anything not listed here shows "soon")
const PAGES = {
  Users: "users.html", Subjects: "subjects.html", Classes: "classes.html",
  Students: "students.html", Admissions: "students.html", Parents: "parents.html",
  Attendance: "attendance.html", "My Classes": "attendance.html", "My Children": "children.html",
  Grades: "grades.html", "Report Cards": "reportcard.html", "Report Comments": "reportcard.html",
  "My Grades": "reportcard.html",
  Finance: "fees.html", Fees: "fees.html", Invoices: "fees.html",
  Payments: "payments.html", Balances: "payments.html",
  Expenses: "expenses.html", Approvals: "expenses.html",
  Settings: "settings.html", Announcements: "announcements.html", Reports: "reports.html",
  Staff: "staff.html", Payroll: "staff.html",
  Health: "health.html", "Health Records": "health.html", "Clinic Visits": "health.html",
  Library: "library.html", Books: "library.html", Loans: "library.html", Overdue: "library.html",
  Timetable: "timetable.html"
};
// Some tiles open a different page depending on the role
const ROLE_PAGES = {
  parent:  { Attendance: "children.html", Grades: "reportcard.html", "Fees & Payments": "children.html" },
  student: { "My Attendance": "children.html", Fees: "children.html" }
};
function pageFor(role, name) { return (ROLE_PAGES[role] || {})[name] || PAGES[name]; }

// ===== Sidebar layout, added automatically to every page =====
function renderNav(role, name) {
  const nav = document.getElementById("sideNav");
  if (!nav) return;
  const here = (location.pathname.split("/").pop() || "index.html").toLowerCase();
  let marked = false;
  const link = (page, icon, label) => {
    const active = !marked && page.toLowerCase() === here;
    if (active) marked = true;
    return `<a href="${page}" class="${active ? "active" : ""}"><i>${icon}</i>${esc(label)}</a>`;
  };
  nav.innerHTML = link("dashboard.html", "🏠", "Dashboard") + (MENUS[role] || []).map(label => {
    const page = pageFor(role, label);
    const icon = ICONS[label] || "📁";
    return page ? link(page, icon, label)
                : `<span class="soon"><i>${icon}</i>${esc(label)}<em>soon</em></span>`;
  }).join("");
  const u = document.getElementById("sideUser");
  if (u) u.innerHTML = `<b>${esc(name || "")}</b><span>${esc((role || "").replace("_", " "))}</span>`;
}

async function buildShell() {
  const header = document.querySelector("header"), main = document.querySelector("main");
  if (!header || !main || document.querySelector(".app")) return;   // e.g. the login page
  document.body.classList.add("has-shell");

  const app = document.createElement("div");
  app.className = "app";
  app.innerHTML = `
    <aside class="sidebar">
      <div class="side-brand">
        <div class="ph-logo school-logo"></div>
        <h2 class="school-name">SchoolPlus</h2>
        <div class="school-motto side-motto"></div>
      </div>
      <nav class="side-nav" id="sideNav"><span class="soon" style="margin-left:26px">Loading…</span></nav>
      <div class="side-foot">
        <div class="side-user" id="sideUser"></div>
        <button class="side-logout" id="sideLogout">Log out</button>
      </div>
    </aside>
    <div class="scrim"></div>
    <div class="content"></div>`;
  document.body.insertBefore(app, header);
  app.querySelector(".content").append(header, main);

  const menuBtn = document.createElement("button");
  menuBtn.className = "menu-btn";
  menuBtn.textContent = "☰";
  menuBtn.onclick = () => document.body.classList.toggle("nav-open");
  header.prepend(menuBtn);
  app.querySelector(".scrim").onclick = () => document.body.classList.remove("nav-open");
  document.getElementById("sideLogout").onclick = async () => { await db.auth.signOut(); location.href = "index.html"; };

  const session = await freshSession();
  if (!session) return;
  const { data } = await db.from("profiles").select("role, full_name").eq("id", session.user.id).maybeSingle();
  if (data) renderNav(data.role, data.full_name);
  loadSchoolName();   // fills the logo and school name in the sidebar
}
document.addEventListener("DOMContentLoaded", buildShell);

// ===== Assignments =====
MENUS.admin.splice(9, 0, "Assignments");
MENUS.teacher.splice(3, 0, "Assignments");
MENUS.student.splice(1, 0, "Assignments");
MENUS.parent.splice(2, 0, "Assignments");
ICONS.Assignments = "📬";
PAGES.Assignments = "assignments.html";
ROLE_PAGES.student.Assignments = "myassignments.html";
ROLE_PAGES.parent.Assignments = "myassignments.html";

// ===== Discipline and Messages =====
["admin","principal","vice_principal","registrar","accountant","librarian","nurse","staff","student"]
  .forEach(r => { if (!MENUS[r].includes("Messages")) MENUS[r].push("Messages"); });
if (!MENUS.admin.includes("Discipline")) MENUS.admin.push("Discipline");
PAGES.Discipline = "discipline.html";
PAGES.Messages = "messages.html";

// ===== Activity log: who logged in and out =====
async function logEvent(event) {
  try {
    await Promise.race([
      db.rpc("log_login_event", { p_event: event, p_agent: navigator.userAgent.slice(0, 200) }),
      new Promise(resolve => setTimeout(resolve, 2500))
    ]);
  } catch (e) { /* logging must never block anyone */ }
}

const _signIn = db.auth.signInWithPassword.bind(db.auth);
db.auth.signInWithPassword = async (creds) => {
  const res = await _signIn(creds);
  try {
    if (res.error) {
      await db.rpc("log_failed_login", { p_email: creds.email, p_agent: navigator.userAgent.slice(0, 200) });
    } else {
      await logEvent("login");
    }
  } catch (e) { /* ignore */ }
  return res;
};

let _loggingOut = false;
const _signOut = db.auth.signOut.bind(db.auth);
db.auth.signOut = async (...args) => {
  if (!_loggingOut) {
    _loggingOut = true;
    try { await logEvent("logout"); } finally { _loggingOut = false; }
  }
  return _signOut(...args);
};

// ===== Audit Trail menu item (admin and principal) =====
["admin", "principal"].forEach(r => { if (!MENUS[r].includes("Audit Trail")) MENUS[r].push("Audit Trail"); });
ICONS["Audit Trail"] = "🔍";
PAGES["Audit Trail"] = "audit.html";

// ===== Mobile, low-bandwidth, search =====

// Retries reads on a weak connection (never repeats writes, so nothing is saved twice)
async function retryFetch(url, opts = {}) {
  const method = (opts.method || "GET").toUpperCase();
  const tries = (method === "GET" || method === "HEAD") ? 3 : 1;
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try { return await fetch(url, opts); }
    catch (e) {
      if (e && e.name === "AbortError") throw e;
      lastErr = e;
      if (i < tries - 1) await new Promise(r => setTimeout(r, 800 * (i + 1)));
    }
  }
  throw lastErr;
}

// Remembers your profile for 3 minutes so every page doesn't ask again
async function myProfile(uid) {
  try {
    const c = JSON.parse(sessionStorage.getItem("sp_me") || "null");
    if (c && c.id === uid && Date.now() - c.t < 180000) return c.p;
  } catch (e) {}
  const { data } = await db.from("profiles").select("role, full_name, is_active").eq("id", uid).maybeSingle();
  if (data) { try { sessionStorage.setItem("sp_me", JSON.stringify({ id: uid, t: Date.now(), p: data })); } catch (e) {} }
  return data;
}

// Lighter session check: no extra request unless the pass is about to expire
async function freshSession() {
  const { data: { session } } = await db.auth.getSession();
  if (!session) return null;
  if (session.expires_at && session.expires_at * 1000 < Date.now() + 30000) {
    const { data, error } = await db.auth.refreshSession();
    if (error || !data.session) { await db.auth.signOut(); return null; }
    return data.session;
  }
  return session;
}

async function requireRole(allowed) {
  const session = await freshSession();
  if (!session) { location.href = "index.html"; return null; }
  const me = await myProfile(session.user.id);
  if (!me || !allowed.includes(me.role)) { location.href = "dashboard.html"; return null; }
  return { id: session.user.id, role: me.role, name: me.full_name };
}

// School name, logo and motto: shown instantly from memory, refreshed every 5 minutes
function applySchool(data) {
  document.querySelectorAll(".school-name").forEach(el => el.textContent = data.school_name);
  document.querySelectorAll(".school-motto").forEach(el => el.textContent = data.motto || "");
  const contact = [data.address, data.phone, data.email].filter(Boolean).join(" · ");
  document.querySelectorAll(".school-contact").forEach(el => el.textContent = contact);
  const initials = data.school_name.split(/\s+/).map(w => w[0]).join("").slice(0, 3).toUpperCase();
  document.querySelectorAll(".school-logo").forEach(el => {
    el.textContent = "";
    if (data.logo_url) {
      const img = document.createElement("img");
      img.src = data.logo_url; img.alt = "";
      el.appendChild(img);
    } else {
      el.textContent = initials;
    }
  });
  document.title = data.school_name + " · SchoolPlus";
}
async function loadSchoolName() {
  const onSettings = /settings\.html$/i.test(location.pathname);
  if (!onSettings) {
    try {
      const c = JSON.parse(localStorage.getItem("sp_school") || "null");
      if (c && c.d) { SCHOOL = c.d; applySchool(c.d); if (Date.now() - c.t < 300000) return; }
    } catch (e) {}
  }
  const { data } = await db.from("school_settings")
    .select("school_name, motto, address, phone, email, logo_url").single();
  if (!data) return;
  SCHOOL = data;
  applySchool(data);
  try { localStorage.setItem("sp_school", JSON.stringify({ t: Date.now(), d: data })); } catch (e) {}
}

// Forget the remembered profile when someone logs out
const _signOut2 = db.auth.signOut;
db.auth.signOut = async (...args) => {
  try { sessionStorage.removeItem("sp_me"); } catch (e) {}
  return _signOut2(...args);
};

// ----- Lite mode -----
function liteOn() { try { return localStorage.getItem("sp_lite") === "1"; } catch (e) { return false; } }
function setLite(on) {
  try { localStorage.setItem("sp_lite", on ? "1" : "0"); } catch (e) {}
  document.documentElement.classList.toggle("lite", on);
}
(function () {
  try {
    const c = navigator.connection || {};
    if (localStorage.getItem("sp_lite") === null && (c.saveData || /2g$/.test(c.effectiveType || ""))) {
      localStorage.setItem("sp_lite", "1");
    }
  } catch (e) {}
  document.documentElement.classList.toggle("lite", liteOn());
})();
document.addEventListener("DOMContentLoaded", () => {
  const foot = document.querySelector(".side-foot");
  if (!foot || document.getElementById("liteBox")) return;
  const label = document.createElement("label");
  label.id = "liteBox"; label.className = "lite-toggle";
  label.innerHTML = `<input type="checkbox" ${liteOn() ? "checked" : ""}> Lite mode <span>(saves data)</span>`;
  label.querySelector("input").onchange = e => setLite(e.target.checked);
  foot.prepend(label);
});

// ----- Tables become cards on phones (labels are added automatically) -----
function stackTables() {
  document.querySelectorAll("table").forEach(t => {
    if (t.classList.contains("rc") || t.classList.contains("tt")) return;
    const heads = [...t.querySelectorAll("thead th")].map(th => th.textContent.trim());
    if (!heads.length) return;
    t.classList.add("stack");
    t.querySelectorAll("tbody tr").forEach(tr => {
      [...tr.children].forEach((td, i) => {
        if (!td.hasAttribute("data-label") && !td.hasAttribute("colspan")) td.setAttribute("data-label", heads[i] || "");
      });
    });
  });
}
let _stackTimer;
new MutationObserver(() => { clearTimeout(_stackTimer); _stackTimer = setTimeout(stackTables, 60); })
  .observe(document.documentElement, { childList: true, subtree: true });

// ----- Installable app and offline help -----
(function () {
  const add = (tag, attrs) => { const el = document.createElement(tag); Object.assign(el, attrs); document.head.appendChild(el); };
  add("link", { rel: "manifest", href: "manifest.json" });
  add("meta", { name: "theme-color", content: "#4c1d95" });
  add("link", { rel: "apple-touch-icon", href: "icon-192.png" });
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  }
})();
function netBanner() {
  let bar = document.getElementById("netBar");
  if (!navigator.onLine && !bar) {
    bar = document.createElement("div");
    bar.id = "netBar";
    bar.textContent = "You are offline. Changes can't be saved until you reconnect.";
    document.body.prepend(bar);
  } else if (navigator.onLine && bar) {
    bar.remove();
  }
}
window.addEventListener("online", netBanner);
window.addEventListener("offline", netBanner);
document.addEventListener("DOMContentLoaded", netBanner);

// ----- Search: top-bar box, "/" shortcut, and ?q= links -----
const SEARCH_ROLES = ["admin", "principal", "vice_principal", "registrar", "accountant", "teacher", "librarian", "nurse"];
async function addSearchBox() {
  const header = document.querySelector("header");
  if (!header || document.getElementById("topSearch") || /search\.html$/i.test(location.pathname)) return;
  const session = await freshSession();
  if (!session) return;
  const me = await myProfile(session.user.id);
  if (!me || !SEARCH_ROLES.includes(me.role)) return;

  const form = document.createElement("form");
  form.className = "top-search";
  form.innerHTML = '<input id="topSearch" type="search" placeholder="Search students, parents, receipts…  ( / )" autocomplete="off">';
  form.onsubmit = e => {
    e.preventDefault();
    const q = form.querySelector("input").value.trim();
    if (q.length >= 2) location.href = "search.html?q=" + encodeURIComponent(q);
  };
  header.querySelector("h1").after(form);
  document.addEventListener("keydown", e => {
    if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
      e.preventDefault();
      form.querySelector("input").focus();
    }
  });
}
document.addEventListener("DOMContentLoaded", addSearchBox);

document.addEventListener("DOMContentLoaded", () => {
  const q = new URLSearchParams(location.search).get("q");
  const box = document.getElementById("search") || document.getElementById("bSearch") || document.getElementById("find");
  if (!q || !box) return;
  box.value = q;
  const fire = () => box.dispatchEvent(new Event("input", { bubbles: true }));
  setTimeout(fire, 1200);
  setTimeout(fire, 3000);
});

SEARCH_ROLES.forEach(r => { if (MENUS[r] && !MENUS[r].includes("Search")) MENUS[r].push("Search"); });
ICONS.Search = "🔎";
PAGES.Search = "search.html";

// ===== Transport =====
MENUS.admin.push("Transport", "Routes", "Bus Roll");
MENUS.principal.push("Transport", "Routes");
MENUS.vice_principal.push("Transport", "Routes");
MENUS.accountant.push("Transport Fees");
MENUS.parent.push("My Bus");
MENUS.student.push("My Bus");
MENUS.transport = ["Transport", "Routes", "Bus Roll", "Announcements", "Messages"];
ICONS.Transport = "🚌"; ICONS.Routes = "🛣️"; ICONS["Bus Roll"] = "📋"; ICONS["Transport Fees"] = "🚌"; ICONS["My Bus"] = "🚌";
PAGES.Transport = "transport.html"; PAGES.Routes = "routes.html"; PAGES["Bus Roll"] = "busroll.html";
PAGES["Transport Fees"] = "routes.html"; PAGES["My Bus"] = "mybus.html";

// ===== Events =====
["admin","registrar","accountant","teacher","librarian","nurse","staff","transport","student","parent"]
  .forEach(r => { if (MENUS[r] && !MENUS[r].includes("Events")) MENUS[r].push("Events"); });
PAGES.Events = "events.html";