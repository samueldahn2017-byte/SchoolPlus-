// SchoolPlus: Backup & export to Excel / CSV (admin only)
(function () {
  const $ = id => document.getElementById(id);
  const XLSX_URL = "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js";
  let memo = {};

  // ----- reading data 1000 rows at a time -----
  async function fetchAll(table, cols, order) {
    const key = table + "|" + cols;
    if (memo[key]) return memo[key];
    const out = [];
    for (let from = 0; ; from += 1000) {
      let q = db.from(table).select(cols).range(from, from + 999);
      [].concat(order || []).forEach(o => { q = q.order(o); });
      const { data, error } = await q;
      if (error) throw new Error(table + ": " + error.message);
      out.push(...data);
      if (data.length < 1000) break;
    }
    return (memo[key] = out);
  }
  const byId = arr => Object.fromEntries(arr.map(x => [x.id, x]));
  const num = v => (v === null || v === undefined || v === "") ? "" : Number(v);

  async function lookups() {
    const [stu, cls, sub, cs, per, prof, par, dep] = await Promise.all([
      fetchAll("students", "*", "id"), fetchAll("classes", "*", "id"), fetchAll("subjects", "*", "id"),
      fetchAll("class_subjects", "*", "id"), fetchAll("grading_periods", "*", "id"),
      fetchAll("profiles", "id, full_name, email, role, phone, is_active", "id"),
      fetchAll("parents", "*", "id"), fetchAll("departments", "*", "id")
    ]);
    return { stuArr: stu, parArr: par, profArr: prof, clsArr: cls, csArr: cs,
             stu: byId(stu), cls: byId(cls), sub: byId(sub), cs: byId(cs), per: byId(per),
             prof: byId(prof), par: byId(par), dep: byId(dep) };
  }
  const sName = (L, id) => { const s = L.stu[id]; return s ? s.first_name + " " + s.last_name : ""; };
  const sNo = (L, id) => (L.stu[id] || {}).student_number || "";
  const cName = (L, id) => (L.cls[id] || {}).name || "";
  const who = (L, uid) => (L.prof[uid] || {}).full_name || "";

  // ----- what can be exported -----
  const GROUPS = {
    people: "People: students, parents, staff, user accounts",
    academic: "Academics: classes, attendance, grades, report comments",
    finance: "Finance: fees, invoices, payments, balances, expenses, payroll, summaries",
    library: "Library: books and loans",
    welfare: "Welfare: health records, clinic visits, discipline",
    learning: "Assignments and scores",
    comms: "Announcements",
    security: "Audit trail and login history (can be large)"
  };

  const SETS = [
    { sheet: "Students", group: "people", run: L => L.stuArr.map(s => ({
        "Student No": s.student_number, "First name": s.first_name, "Middle name": s.middle_name || "", "Last name": s.last_name,
        Gender: s.gender || "", "Date of birth": s.date_of_birth || "", Class: cName(L, s.class_id), County: s.county || "",
        Address: s.address || "", "Admission date": s.admission_date || "", Status: s.status })) },
    { sheet: "Parents", group: "people", run: async L => {
        const links = await fetchAll("parent_students", "*", ["parent_id", "student_id"]);
        return L.parArr.map(p => ({ Name: p.full_name, Phone: p.phone, "Other phone": p.alt_phone || "", Email: p.email || "",
          Occupation: p.occupation || "", Address: p.address || "",
          Children: links.filter(l => l.parent_id === p.id).map(l => sName(L, l.student_id)).join(", ") })); } },
    { sheet: "Parent links", group: "people", run: async L =>
        (await fetchAll("parent_students", "*", ["parent_id", "student_id"])).map(l => ({
          Parent: (L.par[l.parent_id] || {}).full_name || "", Student: sName(L, l.student_id), "Student No": sNo(L, l.student_id),
          Relationship: l.relationship || "", "Main contact": l.is_primary_contact ? "Yes" : "No" })) },
    { sheet: "Staff", group: "people", run: async L => (await fetchAll("staff", "*", "id")).map(s => {
        const p = L.prof[s.profile_id] || {};
        return { "Staff No": s.staff_number, Name: p.full_name || "", Role: (p.role || "").replace("_", " "), Position: s.position || "",
          Department: (L.dep[s.department_id] || {}).name || "", Qualification: s.qualification || "",
          "Hire date": s.hire_date || "", Status: s.status, "Monthly salary": num(s.base_salary) }; }) },
    { sheet: "User accounts", group: "people", run: L => L.profArr.map(p => ({
        Name: p.full_name, Email: p.email || "", Role: p.role.replace("_", " "), Phone: p.phone || "", Active: p.is_active ? "Yes" : "No" })) },

    { sheet: "Classes", group: "academic", run: L => L.clsArr.map(c => ({
        Class: c.name, "Class teacher": who(L, c.class_teacher_id), Room: c.room || "", Capacity: c.capacity || "" })) },
    { sheet: "Class subjects", group: "academic", run: L => L.csArr.map(x => ({
        Class: cName(L, x.class_id), Subject: (L.sub[x.subject_id] || {}).name || "", Teacher: who(L, x.teacher_id) })) },
    { sheet: "Attendance", group: "academic", run: async L => (await fetchAll("attendance", "*", "id")).map(a => ({
        Date: a.date, "Student No": sNo(L, a.student_id), Student: sName(L, a.student_id),
        Class: cName(L, (L.stu[a.student_id] || {}).class_id), Status: a.status, Note: a.note || "" })) },
    { sheet: "Grades", group: "academic", run: async L => (await fetchAll("grades", "*", "id")).map(g => {
        const cs = L.cs[g.class_subject_id] || {};
        return { "Student No": sNo(L, g.student_id), Student: sName(L, g.student_id), Class: cName(L, cs.class_id),
          Subject: (L.sub[cs.subject_id] || {}).name || "", Period: (L.per[g.grading_period_id] || {}).name || "",
          Score: num(g.score), Remarks: g.remarks || "" }; }) },
    { sheet: "Report comments", group: "academic", run: async L => (await fetchAll("report_comments", "*", "id")).map(r => ({
        "Student No": sNo(L, r.student_id), Student: sName(L, r.student_id), Period: (L.per[r.grading_period_id] || {}).name || "",
        Conduct: r.conduct || "", "Class teacher comment": r.class_teacher_comment || "",
        "Principal comment": r.principal_comment || "", Approved: r.approved_at ? String(r.approved_at).slice(0, 10) : "" })) },

    { sheet: "Fee structure", group: "finance", run: async () => {
        const ft = byId(await fetchAll("fee_types", "*", "id"));
        return (await fetchAll("fee_structure", "*", "id")).map(f => ({
          "Class level": gradeLabel(f.grade_level), "Fee item": (ft[f.fee_type_id] || {}).name || "", Amount: num(f.amount), Currency: f.currency || "" })); } },
    { sheet: "Invoices", group: "finance", run: async L => (await fetchAll("invoices", "*", "id")).map(i => ({
        "Student No": sNo(L, i.student_id), Student: sName(L, i.student_id), Item: i.description || "", Amount: num(i.amount), "Due date": i.due_date || "" })) },
    { sheet: "Payments", group: "finance", run: async L => (await fetchAll("payments", "*", "id")).map(p => ({
        Receipt: p.receipt_number, Date: p.paid_on, "Student No": sNo(L, p.student_id), Student: sName(L, p.student_id),
        Amount: num(p.amount), Method: (p.method || "").replace("_", " "), Reference: p.reference || "", "Received by": who(L, p.received_by) })) },
    { sheet: "Student balances", group: "finance", run: async () => (await fetchAll("student_balances", "*", "student_id")).map(b => ({
        "Student No": b.student_number, Student: b.student_name, Billed: num(b.total_billed), Discounts: num(b.total_discounts),
        Paid: num(b.total_paid), Balance: num(b.balance) })) },
    { sheet: "Scholarships", group: "finance", run: async L => (await fetchAll("scholarships", "*", "id")).map(s => ({
        "Student No": sNo(L, s.student_id), Student: sName(L, s.student_id), Name: s.name || "", Discount: num(s.discount_amount) })) },
    { sheet: "Expenses", group: "finance", run: async () => (await fetchAll("expenses", "*", "id")).map(e => ({
        Date: e.spent_on, Category: e.category || "", Description: e.description || "", "Paid to": e.paid_to || "", Amount: num(e.amount), Status: e.status })) },
    { sheet: "Payroll", group: "finance", run: async L => {
        const staff = byId(await fetchAll("staff", "*", "id"));
        return (await fetchAll("payroll", "*", "id")).map(p => ({
          Month: String(p.pay_month).slice(0, 7), Staff: who(L, (staff[p.staff_id] || {}).profile_id),
          Gross: num(p.gross), Deductions: num(p.deductions), "Net pay": num(p.net), Status: p.status, "Paid on": p.paid_on || "" })); } },
    { sheet: "Finance summary", group: "finance", run: async () => {
        const [inv, sch, pay, exp] = await Promise.all([fetchAll("invoices", "*", "id"), fetchAll("scholarships", "*", "id"),
          fetchAll("payments", "*", "id"), fetchAll("expenses", "*", "id")]);
        const sum = (a, k) => a.reduce((t, x) => t + Number(x[k] || 0), 0);
        const billed = sum(inv, "amount"), disc = sum(sch, "discount_amount"), paid = sum(pay, "amount");
        const expected = billed - disc, spent = sum(exp.filter(e => e.status === "approved"), "amount");
        return [
          { Item: "Total billed", Amount: billed }, { Item: "Scholarships and discounts", Amount: disc },
          { Item: "Total expected", Amount: expected }, { Item: "Total collected", Amount: paid },
          { Item: "Outstanding", Amount: expected - paid },
          { Item: "Collection rate (%)", Amount: expected ? Math.round(paid / expected * 1000) / 10 : 0 },
          { Item: "Approved expenses", Amount: spent }, { Item: "Collected minus expenses", Amount: paid - spent }
        ]; } },
    { sheet: "Monthly finance", group: "finance", run: async () => {
        const [pay, exp] = await Promise.all([fetchAll("payments", "*", "id"), fetchAll("expenses", "*", "id")]);
        const m = {};
        pay.forEach(p => { const k = String(p.paid_on).slice(0, 7); (m[k] = m[k] || { c: 0, e: 0 }).c += Number(p.amount); });
        exp.filter(e => e.status === "approved").forEach(e => { const k = String(e.spent_on).slice(0, 7); (m[k] = m[k] || { c: 0, e: 0 }).e += Number(e.amount); });
        return Object.keys(m).sort().map(k => ({ Month: k, Collected: m[k].c, "Approved expenses": m[k].e, Net: m[k].c - m[k].e })); } },
    { sheet: "Collections by method", group: "finance", run: async () => {
        const pay = await fetchAll("payments", "*", "id"), m = {};
        pay.forEach(p => { const k = (p.method || "").replace("_", " "); (m[k] = m[k] || { n: 0, t: 0 }); m[k].n++; m[k].t += Number(p.amount); });
        return Object.keys(m).map(k => ({ Method: k, Payments: m[k].n, Total: m[k].t })); } },

    { sheet: "Books", group: "library", run: async () => (await fetchAll("books", "*", "id")).map(b => ({
        Title: b.title, Author: b.author || "", Category: b.category || "", ISBN: b.isbn || "", Copies: b.copies_total })) },
    { sheet: "Book loans", group: "library", run: async L => {
        const books = byId(await fetchAll("books", "*", "id"));
        return (await fetchAll("book_loans", "*", "id")).map(l => ({
          Book: (books[l.book_id] || {}).title || "", "Student No": sNo(L, l.student_id), Student: sName(L, l.student_id),
          Borrowed: l.borrowed_on, Due: l.due_on || "", Returned: l.returned_on || "" })); } },

    { sheet: "Health records", group: "welfare", run: async L => (await fetchAll("student_health", "*", "student_id")).map(h => ({
        "Student No": sNo(L, h.student_id), Student: sName(L, h.student_id), "Blood group": h.blood_group || "", Allergies: h.allergies || "",
        "Medical conditions": h.medical_conditions || "", "Emergency contact": h.emergency_contact_name || "", "Emergency phone": h.emergency_contact_phone || "" })) },
    { sheet: "Clinic visits", group: "welfare", run: async L => (await fetchAll("clinic_visits", "*", "id")).map(v => ({
        Date: String(v.visit_date).slice(0, 10), "Student No": sNo(L, v.student_id), Student: sName(L, v.student_id),
        Complaint: v.complaint || "", Treatment: v.treatment || "", "Sent home": v.sent_home ? "Yes" : "No" })) },
    { sheet: "Discipline", group: "welfare", run: async L => (await fetchAll("discipline_records", "*", "id")).map(d => ({
        Date: d.incident_date, "Student No": sNo(L, d.student_id), Student: sName(L, d.student_id), Incident: d.incident,
        "Action taken": d.action_taken || "", "Parent informed": d.parent_notified ? "Yes" : "No", "Reported by": who(L, d.reported_by) })) },

    { sheet: "Assignments", group: "learning", run: async L => {
        const subs = byId(await fetchAll("subjects", "*", "id"));
        return (await fetchAll("assignments", "*", "id")).map(a => {
          const cs = L.cs[a.class_subject_id] || {};
          return { Class: cName(L, cs.class_id), Subject: (subs[cs.subject_id] || {}).name || "", Title: a.title,
            Due: a.due_at ? new Date(a.due_at).toLocaleString() : "", "Max score": num(a.max_score), Attachment: a.file_name || "" }; }); } },
    { sheet: "Assignment scores", group: "learning", run: async L => {
        const asg = byId(await fetchAll("assignments", "*", "id"));
        return (await fetchAll("submissions", "*", "id")).map(s => ({
          Assignment: (asg[s.assignment_id] || {}).title || "", "Student No": sNo(L, s.student_id), Student: sName(L, s.student_id),
          Submitted: s.submitted_at ? new Date(s.submitted_at).toLocaleString() : "", File: s.file_name || "",
          Score: num(s.score), Feedback: s.feedback || "" })); } },

    { sheet: "Announcements", group: "comms", run: async () => (await fetchAll("announcements", "*", "id")).map(a => ({
        Date: String(a.created_at).slice(0, 10), Audience: a.audience, Title: a.title, Message: a.body })) },

    { sheet: "Audit trail", group: "security", run: async () => (await fetchAll("audit_log", "*", "id")).map(a => ({
        When: new Date(a.created_at).toLocaleString(), Who: a.actor_name || "", Role: a.actor_role || "", Action: a.action,
        Record: a.table_name, "Record ID": a.record_id || "", "Student ID": a.student_id || "",
        Details: a.changes ? Object.entries(a.changes).map(([k, v]) => k + ": " + v.old + " → " + v.new).join("; ") : "" })) },
    { sheet: "Login history", group: "security", run: async () => (await fetchAll("login_log", "*", "id")).map(l => ({
        When: new Date(l.created_at).toLocaleString(), Name: l.user_name || "", Email: l.email || "", Event: l.event, IP: l.ip || "" })) }
  ];

  // ----- building the files -----
  async function loadXLSX() {
    if (window.XLSX) return;
    await new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = XLSX_URL; s.onload = resolve;
      s.onerror = () => reject(new Error("Could not load the Excel tool. Check your internet connection and try again."));
      document.head.appendChild(s);
    });
  }
  function sheetFrom(rows) {
    const data = rows.length ? rows : [{ Info: "No records" }];
    const ws = XLSX.utils.json_to_sheet(data);
    ws["!cols"] = Object.keys(data[0]).map(k => ({
      wch: Math.min(45, Math.max(k.length, ...data.slice(0, 200).map(r => String(r[k] ?? "").length)) + 2) }));
    return ws;
  }
  // In CSV files, text that starts with = @ + - can run as a formula in Excel, so we make it plain text
  const csvSafe = rows => rows.map(r => Object.fromEntries(Object.entries(r).map(([k, v]) =>
    [k, (typeof v === "string" && /^[=@\t\r]/.test(v)) ? "'" + v : v])));

  const progress = html => { $("bkProgress").innerHTML = html; };
  const baseName = () => ((window.SCHOOL && SCHOOL.school_name) || "SchoolPlus").replace(/[^\w]+/g, "-").replace(/^-|-$/g, "");
  const stamp = () => new Date().toISOString().slice(0, 10);

  function busy(on) { ["bkAll", "bkCsv"].forEach(id => $(id).disabled = on); }

  async function exportExcel() {
    const groups = [...document.querySelectorAll("#bkGroups input:checked")].map(i => i.value);
    const sets = SETS.filter(s => groups.includes(s.group));
    if (!sets.length) { $("bkMsg").textContent = "Tick at least one group."; return; }
    busy(true); memo = []; memo = {}; $("bkMsg").textContent = "";
    try {
      progress("Loading the Excel tool…");
      await loadXLSX();
      const L = await lookups();
      const wb = XLSX.utils.book_new(), done = [];
      for (const s of sets) {
        progress(done.map(d => "✔ " + d).join("<br>") + "<br>⏳ " + s.sheet + "…");
        const rows = await s.run(L);
        XLSX.utils.book_append_sheet(wb, sheetFrom(rows), s.sheet.slice(0, 31));
        done.push(s.sheet + " (" + rows.length + ")");
      }
      XLSX.writeFile(wb, baseName() + "-backup-" + stamp() + ".xlsx");
      try { localStorage.setItem("sp_last_backup", new Date().toISOString()); } catch (e) {}
      progress(done.map(d => "✔ " + d).join("<br>"));
      $("bkMsg").textContent = "Backup downloaded ✔ Check your Downloads folder.";
      showLast();
    } catch (e) {
      progress("");
      $("bkMsg").textContent = "Could not finish the export: " + e.message;
    }
    busy(false);
  }

  async function exportCsv() {
    const s = SETS[Number($("bkOne").value)];
    busy(true); memo = {}; $("bkMsg").textContent = "";
    try {
      progress("Loading " + s.sheet + "…");
      await loadXLSX();
      const rows = csvSafe(await s.run(await lookups()));
      const csv = XLSX.utils.sheet_to_csv(sheetFrom(rows));
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv" }));
      a.download = baseName() + "-" + s.sheet.replace(/\s+/g, "-") + "-" + stamp() + ".csv";
      a.click();
      progress("");
      $("bkMsg").textContent = s.sheet + " downloaded ✔ (" + rows.length + " rows)";
    } catch (e) {
      progress("");
      $("bkMsg").textContent = "Could not finish the export: " + e.message;
    }
    busy(false);
  }

  function showLast() {
    let t = "";
    try { t = localStorage.getItem("sp_last_backup"); } catch (e) {}
    if (!t) { $("bkMsg").textContent = $("bkMsg").textContent || "No backup has been downloaded from this device yet."; return; }
    const days = Math.floor((Date.now() - new Date(t)) / 864e5);
    if (!$("bkMsg").textContent.startsWith("Backup downloaded"))
      $("bkMsg").textContent = "Last backup from this device: " + new Date(t).toLocaleDateString() +
        (days >= 30 ? " (" + days + " days ago: time for a new one)" : "");
  }

  // ----- show the card to the admin only -----
  async function init() {
    if (!$("backupCard")) return;
    const session = await freshSession();
    if (!session) return;
    const me = await myProfile(session.user.id);
    if (!me || me.role !== "admin") return;

    $("bkGroups").innerHTML = Object.entries(GROUPS).map(([k, label]) =>
      `<label style="font-weight:normal"><input type="checkbox" value="${k}" ${k === "security" ? "" : "checked"} style="width:auto"> ${label}</label>`).join("<br>");
    $("bkOne").innerHTML = SETS.map((s, i) => `<option value="${i}">${s.sheet}</option>`).join("");
    $("bkAll").addEventListener("click", exportExcel);
    $("bkCsv").addEventListener("click", exportCsv);
    $("backupCard").style.display = "block";
    showLast();
  }
  init();
})();