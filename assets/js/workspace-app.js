/**
 * SYQORVA TECHNOLOGIES — Zoho-Style Business Workspace App (/app/)
 * Modules: Attendance & Leaves, User & Employee Management,
 *          Team Groups (Tasks & Chat), Quotations + PDF Export, CRM.
 */

import {
  addTeamGroupMember,
  clockInAttendance,
  clockOutAttendance,
  createTeamGroup,
  createUserAccountWithoutSession,
  deleteQuotation,
  fetchAllProfiles,
  fetchAttendanceLogs,
  fetchEnquiries,
  fetchLeaveRequests,
  fetchProjects,
  fetchQuotations,
  fetchTeamGroupMembers,
  fetchTeamGroups,
  fetchTeamMessages,
  fetchTeamTasks,
  getCurrentProfile,
  getStoredSession,
  initBackendDetection,
  postTeamMessage,
  removeTeamGroupMember,
  reviewLeaveRequest,
  signInWithEmail,
  signOut,
  submitLeaveRequest,
  updateEnquiry,
  updateOwnPassword,
  updateProfileById,
  upsertProject,
  upsertQuotation,
  upsertTeamTask,
} from "./supabase-client.js?v=20261217a";

const state = {
  profile: null,
  isAdmin: false,
  profiles: [],
  attendance: [],
  leaves: [],
  groups: [],
  groupMembers: [],
  tasks: [],
  messages: [],
  quotations: [],
  enquiries: [],
  projects: [],
  activeGroupId: "",
  crmLeadFilter: "All",
  timerHandle: null,
};

function getDisplayName(profile) {
  if (!profile) return "Team Member";
  const raw = (profile.full_name || "").trim();
  if (raw) return raw;
  const local = String(profile.email || "").split("@")[0].replace(/[._-]+/g, " ").trim();
  return local ? local.replace(/\b\w/g, (c) => c.toUpperCase()) : "Team Member";
}

function getInitials(name) {
  const parts = String(name || "SY").trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return String(parts[0] || "SY").slice(0, 2).toUpperCase();
}

function el(tag, className = "", text = null) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== null && text !== undefined) node.textContent = String(text);
  return node;
}

function toast(msg) {
  const box = document.getElementById("ws-toast-box");
  if (!box) return;
  const item = el("div", "ws-toast", msg);
  box.appendChild(item);
  setTimeout(() => item.remove(), 3500);
}

function todayIso() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatTime(iso) {
  if (!iso) return "--";
  try {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "--";
  }
}

function formatDuration(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = String(Math.floor(totalSec / 3600)).padStart(2, "0");
  const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, "0");
  const s = String(totalSec % 60).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

function formatMoney(amount, currency = "INR") {
  const val = Number(amount || 0);
  const symbol = currency === "USD" ? "$" : "\u20B9";
  return `${symbol}${val.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function profileNameById(uid) {
  const found = state.profiles.find((p) => p.id === uid);
  return found ? found.full_name || found.email : "Unassigned";
}

function setActiveTab(tabName) {
  document.querySelectorAll("[data-ws-tab]").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.wsTab === tabName);
  });
  document.querySelectorAll("[data-ws-view]").forEach((view) => {
    view.hidden = view.dataset.wsView !== tabName;
  });
}

function initTheme() {
  const btn = document.getElementById("ws-theme-btn");
  const saved = localStorage.getItem("syqorva_ws_theme") || "dark";
  document.documentElement.dataset.theme = saved;
  if (btn) {
    btn.textContent = saved === "dark" ? "Light" : "Dark";
    btn.addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      localStorage.setItem("syqorva_ws_theme", next);
      btn.textContent = next === "dark" ? "Light" : "Dark";
    });
  }
}

/* --- Attendance & Punch Clock --- */
function updatePunchWidget() {
  if (state.timerHandle) {
    clearInterval(state.timerHandle);
    state.timerHandle = null;
  }

  const today = todayIso();
  const mine = state.attendance.find(
    (a) => a.user_id === state.profile.id && a.work_date === today
  );

  const headline = document.getElementById("ws-punch-headline");
  const sub = document.getElementById("ws-punch-subtext");
  const timerEl = document.getElementById("ws-punch-timer");
  const btn = document.getElementById("ws-punch-btn");
  const pill = document.getElementById("ws-top-punch-pill");
  const modeSel = document.getElementById("ws-work-mode");
  const noteInput = document.getElementById("ws-punch-note");

  if (!mine) {
    headline.textContent = "Ready to Check In";
    sub.textContent = "Select your work mode and record today's Check-In.";
    timerEl.textContent = "00:00:00";
    btn.textContent = "Check In";
    btn.disabled = false;
    pill.textContent = "Off Shift";
    pill.classList.remove("is-in");
    return;
  }

  if (!mine.check_out_at) {
    const startMs = new Date(mine.check_in_at).getTime();
    headline.textContent = `Checked In (${mine.work_mode})`;
    sub.textContent = `Started at ${formatTime(mine.check_in_at)}${mine.daily_note ? " • " + mine.daily_note : ""}`;
    if (modeSel) modeSel.value = mine.work_mode;
    if (noteInput && mine.daily_note) noteInput.value = mine.daily_note;
    btn.textContent = "Check Out";
    btn.disabled = false;
    pill.textContent = "On Shift";
    pill.classList.add("is-in");

    const tick = () => {
      timerEl.textContent = formatDuration(Date.now() - startMs);
    };
    tick();
    state.timerHandle = setInterval(tick, 1000);
    return;
  }

  const mins = Number(mine.worked_minutes || 0);
  const hh = String(Math.floor(mins / 60)).padStart(2, "0");
  const mm = String(mins % 60).padStart(2, "0");
  headline.textContent = "Shift Completed";
  sub.textContent = `In ${formatTime(mine.check_in_at)} • Out ${formatTime(mine.check_out_at)} (${mine.work_mode})`;
  timerEl.textContent = `${hh}:${mm}:00`;
  btn.textContent = "Checked Out Today";
  btn.disabled = true;
  pill.textContent = "Completed";
  pill.classList.remove("is-in");
}

function renderAttendanceRegister() {
  const list = document.getElementById("ws-attendance-list");
  if (!list) return;
  list.replaceChildren();
  const dateFilter = document.getElementById("att-filter-date")?.value || todayIso();
  const rows = state.attendance.filter((a) => !dateFilter || a.work_date === dateFilter);

  if (!rows.length) {
    list.appendChild(el("p", "ws-muted", `No attendance records for ${dateFilter}.`));
    return;
  }

  rows.forEach((row) => {
    const card = el("div", "ws-list-item");
    const top = el("div", "ws-item-top");
    top.append(
      el("strong", "", profileNameById(row.user_id)),
      el("span", `ws-badge ${row.check_out_at ? "is-ok" : "is-warn"}`, row.check_out_at ? row.status : "Checked In")
    );
    card.appendChild(top);
    card.appendChild(
      el(
        "p",
        "ws-muted",
        `${row.work_date} • ${row.work_mode} • In: ${formatTime(row.check_in_at)} • Out: ${formatTime(row.check_out_at)}${row.worked_minutes != null ? ` (${row.worked_minutes} min)` : ""}`
      )
    );
    if (row.daily_note) card.appendChild(el("p", "ws-muted", `Note: ${row.daily_note}`));
    list.appendChild(card);
  });
}

function renderLeaves() {
  const list = document.getElementById("ws-leaves-list");
  if (!list) return;
  list.replaceChildren();

  if (!state.leaves.length) {
    list.appendChild(el("p", "ws-muted", "No leave requests submitted yet."));
    return;
  }

  state.leaves.forEach((lv) => {
    const card = el("div", "ws-list-item");
    const top = el("div", "ws-item-top");
    const cls = lv.status === "Approved" ? "is-ok" : lv.status === "Rejected" ? "is-bad" : "is-warn";
    top.append(
      el("strong", "", `${profileNameById(lv.user_id)} — ${lv.leave_type}`),
      el("span", `ws-badge ${cls}`, lv.status)
    );
    card.appendChild(top);
    card.appendChild(el("p", "ws-muted", `${lv.start_date} to ${lv.end_date} • ${lv.reason}`));

    if (state.isAdmin && lv.status === "Pending") {
      const actions = el("div", "ws-row-actions");
      const appBtn = el("button", "ws-btn ws-btn-primary ws-btn-sm", "Approve");
      appBtn.type = "button";
      appBtn.addEventListener("click", async () => {
        await reviewLeaveRequest(lv.id, { status: "Approved", reviewed_by: state.profile.id });
        toast("Leave approved.");
        await reloadAll();
      });

      const rejBtn = el("button", "ws-btn ws-btn-ghost ws-btn-sm", "Reject");
      rejBtn.type = "button";
      rejBtn.addEventListener("click", async () => {
        await reviewLeaveRequest(lv.id, { status: "Rejected", reviewed_by: state.profile.id });
        toast("Leave rejected.");
        await reloadAll();
      });
      actions.append(appBtn, rejBtn);
      card.appendChild(actions);
    }
    list.appendChild(card);
  });
}

/* --- Team Groups, Tasks & Chat --- */
function renderGroups() {
  const list = document.getElementById("ws-groups-list");
  if (!list) return;
  list.replaceChildren();

  if (!state.groups.length) {
    list.appendChild(el("p", "ws-muted", "No team groups created yet."));
  } else {
    state.groups.forEach((grp) => {
      const item = el("div", `ws-list-item${state.activeGroupId === grp.id ? " is-selected" : ""}`);
      item.style.cursor = "pointer";
      const top = el("div", "ws-item-top");
      top.append(el("strong", "", grp.name), el("span", "ws-badge", grp.department));
      item.appendChild(top);
      if (grp.description) item.appendChild(el("p", "ws-muted", grp.description));
      item.addEventListener("click", () => selectGroup(grp.id));
      list.appendChild(item);
    });
  }

  // Populate staff dropdowns for member/task assignment
  const staff = state.profiles.filter((p) => p.role === "admin" || p.role === "employee");
  ["ws-member-select", "ws-task-assignee"].forEach((selId) => {
    const sel = document.getElementById(selId);
    if (!sel) return;
    sel.replaceChildren();
    if (selId === "ws-task-assignee") {
      const opt = document.createElement("option");
      opt.value = "";
      opt.textContent = "Assign to...";
      sel.appendChild(opt);
    }
    staff.forEach((u) => {
      const opt = document.createElement("option");
      opt.value = u.id;
      opt.textContent = `${u.full_name || u.email} (${u.role})`;
      sel.appendChild(opt);
    });
  });

  if (state.activeGroupId) {
    renderActiveGroupWorkspace();
  }
}

async function selectGroup(groupId) {
  state.activeGroupId = groupId;
  renderGroups();
  await renderActiveGroupWorkspace();
}

async function renderActiveGroupWorkspace() {
  const grp = state.groups.find((g) => g.id === state.activeGroupId);
  const body = document.getElementById("ws-group-workspace-body");
  if (!grp || !body) return;

  document.getElementById("ws-active-group-title").textContent = grp.name;
  document.getElementById("ws-active-group-desc").textContent =
    `${grp.department}${grp.description ? " • " + grp.description : ""}`;
  body.hidden = false;

  // Members
  const chips = document.getElementById("ws-group-members-chips");
  chips.replaceChildren();
  const members = state.groupMembers.filter((m) => m.group_id === grp.id);
  if (!members.length) {
    chips.appendChild(el("span", "ws-muted", "No members assigned yet."));
  } else {
    members.forEach((m) => {
      const chip = el("span", "ws-chip", `${profileNameById(m.user_id)} (${m.member_role})`);
      if (state.isAdmin) {
        const x = el("button", "", " \u00D7");
        x.type = "button";
        x.style.cssText = "border:0;background:transparent;color:inherit;cursor:pointer;font-weight:700;";
        x.addEventListener("click", async () => {
          await removeTeamGroupMember(m.id);
          await reloadAll();
        });
        chip.appendChild(x);
      }
      chips.appendChild(chip);
    });
  }

  // Group Tasks
  const taskList = document.getElementById("ws-group-tasks-list");
  taskList.replaceChildren();
  const gTasks = state.tasks.filter((t) => t.group_id === grp.id);
  if (!gTasks.length) {
    taskList.appendChild(el("p", "ws-muted", "No tasks in this group yet."));
  } else {
    gTasks.forEach((t) => {
      const row = el("div", "ws-list-item");
      const top = el("div", "ws-item-top");
      top.append(el("strong", "", t.title), el("span", "ws-badge", t.priority));
      row.appendChild(top);
      row.appendChild(
        el(
          "p",
          "ws-muted",
          `Assigned: ${profileNameById(t.assigned_to)}${t.due_date ? " • Due: " + t.due_date : ""}`
        )
      );

      const sel = document.createElement("select");
      ["To Do", "In Progress", "Review", "Done"].forEach((st) => {
        const opt = document.createElement("option");
        opt.value = st;
        opt.textContent = st;
        opt.selected = t.status === st;
        sel.appendChild(opt);
      });
      sel.addEventListener("change", async () => {
        try {
          await upsertTeamTask({ id: t.id, status: sel.value });
          toast("Task updated.");
          await reloadAll();
        } catch (err) {
          toast(err.message);
        }
      });
      row.appendChild(sel);
      taskList.appendChild(row);
    });
  }

  // Group Chat
  try {
    state.messages = await fetchTeamMessages(grp.id);
  } catch {
    state.messages = [];
  }
  const chatEl = document.getElementById("ws-group-chat-list");
  chatEl.replaceChildren();
  if (!state.messages.length) {
    chatEl.appendChild(el("p", "ws-muted", "No messages yet. Start the conversation!"));
  } else {
    state.messages.forEach((msg) => {
      const bubble = el("div", "ws-chat-msg");
      const meta = el("div", "ws-chat-meta");
      meta.append(el("strong", "", msg.sender_name), el("span", "", formatTime(msg.created_at)));
      bubble.append(meta, el("div", "", msg.message));
      chatEl.appendChild(bubble);
    });
    chatEl.scrollTop = chatEl.scrollHeight;
  }
}

/* --- User & Employee Management --- */
function renderUsers() {
  const list = document.getElementById("ws-users-list");
  const q = (document.getElementById("ws-user-search")?.value || "").trim().toLowerCase();
  if (!list) return;
  list.replaceChildren();

  const filtered = state.profiles.filter((u) => {
    if (!q) return true;
    return `${u.full_name || ""} ${u.email} ${u.department || ""} ${u.designation || ""} ${u.role}`
      .toLowerCase()
      .includes(q);
  });

  document.getElementById("ws-user-count").textContent = String(filtered.length);
  if (!filtered.length) {
    list.appendChild(el("p", "ws-muted", "No users found."));
    return;
  }

  filtered.forEach((u) => {
    const card = el("div", "ws-list-item");
    const top = el("div", "ws-item-top");
    top.append(
      el("strong", "", `${u.full_name || "Unnamed"} (${u.email})`),
      el("span", `ws-badge ${u.is_active !== false ? "is-ok" : "is-bad"}`, `${u.role}${u.is_active === false ? " • Inactive" : ""}`)
    );
    card.appendChild(top);
    card.appendChild(
      el(
        "p",
        "ws-muted",
        `${u.employee_code ? u.employee_code + " • " : ""}${u.designation || "No title"} • ${u.department || "No dept"}${u.phone ? " • " + u.phone : ""}`
      )
    );

    const cardTopActions = el("div", "ws-row-actions");
    const idBtn = el("button", "ws-btn ws-btn-ghost ws-btn-sm", "ID Card");
    idBtn.type = "button";
    idBtn.addEventListener("click", () => openEmployeeIdCardModal(u));
    cardTopActions.appendChild(idBtn);
    card.appendChild(cardTopActions);

    if (state.isAdmin) {
      const ctrl = el("div", "ws-inline-form");
      const roleSel = document.createElement("select");
      ["employee", "admin", "client"].forEach((r) => {
        const opt = document.createElement("option");
        opt.value = r;
        opt.textContent = r;
        opt.selected = u.role === r;
        roleSel.appendChild(opt);
      });
      const deptIn = document.createElement("input");
      deptIn.placeholder = "Department";
      deptIn.value = u.department || "";

      const desigIn = document.createElement("input");
      desigIn.placeholder = "Designation";
      desigIn.value = u.designation || "";

      const codeIn = document.createElement("input");
      codeIn.placeholder = "Emp Code";
      codeIn.value = u.employee_code || "";

      const activeSel = document.createElement("select");
      [
        { val: "true", label: "Active" },
        { val: "false", label: "Inactive" },
      ].forEach((o) => {
        const opt = document.createElement("option");
        opt.value = o.val;
        opt.textContent = o.label;
        opt.selected = String(u.is_active !== false) === o.val;
        activeSel.appendChild(opt);
      });

      const saveBtn = el("button", "ws-btn ws-btn-primary ws-btn-sm", "Save");
      saveBtn.type = "button";
      saveBtn.addEventListener("click", async () => {
        try {
          await updateProfileById(u.id, {
            role: roleSel.value,
            department: deptIn.value.trim() || null,
            designation: desigIn.value.trim() || null,
            employee_code: codeIn.value.trim() || null,
            is_active: activeSel.value === "true",
          });
          toast(`Updated ${u.email}`);
          await reloadAll();
        } catch (err) {
          toast(err.message);
        }
      });

      ctrl.append(roleSel, deptIn, desigIn, codeIn, activeSel, saveBtn);
      card.appendChild(ctrl);
    }

    list.appendChild(card);
  });
}

/* --- Quotation Builder & Printable PDF --- */
function defaultQuoteNumber() {
  const d = new Date();
  const yymm = `${String(d.getFullYear()).slice(-2)}${String(d.getMonth() + 1).padStart(2, "0")}`;
  return `SYQ-QT-${yymm}-${String(state.quotations.length + 1).padStart(3, "0")}`;
}

function addQuoteItemRow(item = { title: "", qty: 1, rate: 0 }) {
  const wrap = document.getElementById("ws-quote-items-wrap");
  if (!wrap) return;
  const row = el("div", "ws-quote-item-row");

  const titleIn = document.createElement("input");
  titleIn.type = "text";
  titleIn.placeholder = "Service / Deliverable";
  titleIn.value = item.title || "";
  titleIn.required = true;

  const qtyIn = document.createElement("input");
  qtyIn.type = "number";
  qtyIn.min = "1";
  qtyIn.value = String(item.qty || 1);

  const rateIn = document.createElement("input");
  rateIn.type = "number";
  rateIn.min = "0";
  rateIn.step = "1";
  rateIn.placeholder = "Rate";
  rateIn.value = String(item.rate || 0);

  const rmBtn = el("button", "ws-btn ws-btn-ghost ws-btn-sm", "Remove");
  rmBtn.type = "button";
  rmBtn.addEventListener("click", () => {
    row.remove();
    recalcQuoteTotals();
  });

  [titleIn, qtyIn, rateIn].forEach((inp) => inp.addEventListener("input", recalcQuoteTotals));
  row.append(titleIn, qtyIn, rateIn, rmBtn);
  wrap.appendChild(row);
  recalcQuoteTotals();
}

function readQuoteItems() {
  const rows = Array.from(document.querySelectorAll("#ws-quote-items-wrap .ws-quote-item-row"));
  return rows
    .map((r) => {
      const inputs = r.querySelectorAll("input");
      const title = inputs[0]?.value.trim() || "";
      const qty = Math.max(1, Number(inputs[1]?.value || 1));
      const rate = Math.max(0, Number(inputs[2]?.value || 0));
      return { title, qty, rate, amount: qty * rate };
    })
    .filter((it) => it.title);
}

function recalcQuoteTotals() {
  const items = readQuoteItems();
  const subtotal = items.reduce((sum, it) => sum + it.amount, 0);
  const taxPct = Math.max(0, Number(document.getElementById("ws-quote-tax")?.value || 0));
  const discount = Math.max(0, Number(document.getElementById("ws-quote-discount")?.value || 0));
  const currency = document.getElementById("ws-quote-currency")?.value || "INR";

  const afterDiscount = Math.max(0, subtotal - discount);
  const total = afterDiscount + (afterDiscount * taxPct) / 100;

  document.getElementById("ws-calc-subtotal").textContent = formatMoney(subtotal, currency);
  document.getElementById("ws-calc-total").textContent = formatMoney(total, currency);
  return { items, subtotal, taxPct, discount, total, currency };
}

function resetQuoteForm() {
  document.getElementById("ws-quote-form").reset();
  document.getElementById("ws-quote-id").value = "";
  document.getElementById("ws-quote-form-title").textContent = "New Quotation";
  document.getElementById("ws-quote-number").value = defaultQuoteNumber();
  document.getElementById("ws-quote-issue").value = todayIso();
  const wrap = document.getElementById("ws-quote-items-wrap");
  wrap.replaceChildren();
  addQuoteItemRow({ title: "Website Development & Deployment", qty: 1, rate: 0 });
}

function openQuotePreviewModal(q) {
  const modal = document.getElementById("ws-quote-modal");
  const sheet = document.getElementById("ws-printable-sheet");
  const waBtn = document.getElementById("ws-share-quote-wa");
  if (!modal || !sheet) return;

  document.getElementById("ws-idcard-sheet")?.classList.remove("ws-print-active");
  sheet.classList.add("ws-print-active");

  sheet.replaceChildren();

  const head = el("div", "ws-print-head");
  const left = el("div");
  left.append(
    el("h2", "", "SYQORVA TECHNOLOGIES"),
    el("p", "", "Shaping the Future Through Technology."),
    el("p", "", "Orai, Uttar Pradesh, India • UDYAM-UP-37-0038248"),
    el("p", "", "Phone: +91 9303323177 • Email: sakshiydv788@gmail.com")
  );
  const right = el("div");
  right.style.textAlign = "right";
  right.append(
    el("h3", "", "QUOTATION"),
    el("p", "", `Quote #: ${q.quote_number}`),
    el("p", "", `Date: ${q.issue_date}`),
    el("p", "", q.valid_until ? `Valid Until: ${q.valid_until}` : ""),
    el("p", "", `Status: ${q.status}`)
  );
  head.append(left, right);

  const bill = el("div");
  bill.append(
    el("strong", "", "Prepared For:"),
    el("p", "", `${q.client_name}${q.company_name ? " — " + q.company_name : ""}`),
    el("p", "", [q.client_phone, q.client_email].filter(Boolean).join(" • "))
  );

  const table = document.createElement("table");
  table.className = "ws-print-table";
  const thead = document.createElement("thead");
  const hr = document.createElement("tr");
  ["Item / Service", "Qty", "Rate", "Amount"].forEach((col) => {
    hr.appendChild(el("th", "", col));
  });
  thead.appendChild(hr);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");
  (Array.isArray(q.items) ? q.items : []).forEach((it) => {
    const tr = document.createElement("tr");
    tr.append(
      el("td", "", it.title),
      el("td", "", String(it.qty)),
      el("td", "", formatMoney(it.rate, q.currency)),
      el("td", "", formatMoney(it.amount, q.currency))
    );
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);

  const totals = el("div");
  totals.style.cssText = "text-align:right;display:grid;gap:0.25rem;";
  totals.append(
    el("p", "", `Subtotal: ${formatMoney(q.subtotal, q.currency)}`),
    el("p", "", `Discount: ${formatMoney(q.discount_amount, q.currency)}`),
    el("p", "", `Tax (${q.tax_percent}%): ${formatMoney(((q.subtotal - q.discount_amount) * q.tax_percent) / 100, q.currency)}`),
    el("h3", "", `Grand Total: ${formatMoney(q.total_amount, q.currency)}`)
  );

  const footer = el("div");
  footer.style.cssText = "border-top:1px solid #cbd5e1;padding-top:0.75rem;display:flex;justify-content:space-between;gap:1rem;flex-wrap:wrap;";
  footer.append(
    el("p", "", q.notes ? `Notes: ${q.notes}` : "Notes: Terms & delivery schedule confirmed upon approval."),
    el("p", "", "Authorized Signatory: Sakshi Yadav (Founder & Web Solutions Developer)")
  );

  sheet.append(head, bill, table, totals, footer);

  const digits = String(q.client_phone || "").replace(/\D/g, "");
  const waMsg = `Hello ${q.client_name}, please find Quotation ${q.quote_number} from SYQORVA TECHNOLOGIES for ${formatMoney(q.total_amount, q.currency)} (${(q.items || []).map((i) => i.title).join(", ")}).`;
  waBtn.href = digits
    ? `https://wa.me/${digits}?text=${encodeURIComponent(waMsg)}`
    : `https://wa.me/919303323177?text=${encodeURIComponent(waMsg)}`;

  modal.hidden = false;
}

function renderQuotations() {
  const list = document.getElementById("ws-quotes-list");
  if (!list) return;
  list.replaceChildren();
  if (!state.quotations.length) {
    list.appendChild(el("p", "ws-muted", "No quotations saved yet."));
    return;
  }

  state.quotations.forEach((q) => {
    const card = el("div", "ws-list-item");
    const top = el("div", "ws-item-top");
    top.append(
      el("strong", "", `${q.quote_number} • ${q.client_name}`),
      el("span", "ws-badge is-ok", `${q.status} • ${formatMoney(q.total_amount, q.currency)}`)
    );
    card.appendChild(top);
    card.appendChild(
      el(
        "p",
        "ws-muted",
        `${q.company_name || "Individual"} • Date: ${q.issue_date} • ${(q.items || []).length} items`
      )
    );

    const actions = el("div", "ws-row-actions");
    const viewBtn = el("button", "ws-btn ws-btn-primary ws-btn-sm", "Preview / PDF");
    viewBtn.type = "button";
    viewBtn.addEventListener("click", () => openQuotePreviewModal(q));

    const editBtn = el("button", "ws-btn ws-btn-ghost ws-btn-sm", "Edit");
    editBtn.type = "button";
    editBtn.addEventListener("click", () => {
      document.getElementById("ws-quote-id").value = q.id;
      document.getElementById("ws-quote-form-title").textContent = `Edit ${q.quote_number}`;
      document.getElementById("ws-quote-number").value = q.quote_number;
      document.getElementById("ws-quote-status").value = q.status;
      document.getElementById("ws-quote-client").value = q.client_name;
      document.getElementById("ws-quote-company").value = q.company_name || "";
      document.getElementById("ws-quote-phone").value = q.client_phone || "";
      document.getElementById("ws-quote-email").value = q.client_email || "";
      document.getElementById("ws-quote-issue").value = q.issue_date;
      document.getElementById("ws-quote-valid").value = q.valid_until || "";
      document.getElementById("ws-quote-currency").value = q.currency || "INR";
      document.getElementById("ws-quote-tax").value = String(q.tax_percent || 0);
      document.getElementById("ws-quote-discount").value = String(q.discount_amount || 0);
      document.getElementById("ws-quote-notes").value = q.notes || "";
      const wrap = document.getElementById("ws-quote-items-wrap");
      wrap.replaceChildren();
      (q.items && q.items.length ? q.items : [{ title: "", qty: 1, rate: 0 }]).forEach((it) =>
        addQuoteItemRow(it)
      );
      recalcQuoteTotals();
    });

    actions.append(viewBtn, editBtn);

    if (state.isAdmin) {
      const delBtn = el("button", "ws-btn ws-btn-ghost ws-btn-sm ws-btn-danger-soft", "Delete");
      delBtn.type = "button";
      delBtn.addEventListener("click", async () => {
        await deleteQuotation(q.id);
        toast("Quotation deleted.");
        await reloadAll();
      });
      actions.appendChild(delBtn);
    }

    card.appendChild(actions);
    list.appendChild(card);
  });
}

function openEmployeeIdCardModal(u) {
  const modal = document.getElementById("ws-idcard-modal");
  const sheet = document.getElementById("ws-idcard-sheet");
  if (!modal || !sheet || !u) return;

  document.getElementById("ws-printable-sheet")?.classList.remove("ws-print-active");
  sheet.classList.add("ws-print-active");
  sheet.replaceChildren();

  const name = getDisplayName(u);
  const head = el("div", "ws-idcard-head");
  const brand = el("div", "ws-idcard-brand");
  const logo = document.createElement("img");
  logo.src = "/assets/images/syqorva-mark.jpg";
  logo.alt = "SYQORVA TECHNOLOGIES";
  const bText = el("div");
  bText.append(
    el("strong", "", "SYQORVA TECHNOLOGIES"),
    el("div", "", "Official Digital ID Card")
  );
  bText.lastChild.style.fontSize = "0.72rem";
  brand.append(logo, bText);
  head.append(
    brand,
    el("span", "ws-badge", u.is_active !== false ? "ACTIVE" : "INACTIVE")
  );

  const body = el("div", "ws-idcard-body");
  const avatar = el("div", "ws-idcard-avatar", getInitials(name));
  const titleWrap = el("div");
  const titleH = el("h3", "", name);
  titleH.style.color = "#ffffff";
  const desigP = el("p", "", u.designation || (u.role === "admin" ? "Administrator" : "Team Member"));
  desigP.style.cssText = "margin:0.2rem 0 0;font-size:0.86rem;color:#7dd3fc;font-weight:600;";
  titleWrap.append(titleH, desigP);

  const grid = el("div", "ws-idcard-grid");
  const fields = [
    ["Employee ID", u.employee_code || "SYQ-STAFF"],
    ["Role", String(u.role || "employee").toUpperCase()],
    ["Department", u.department || "SYQORVA Operations"],
    ["Joined", u.joining_date || (u.created_at ? u.created_at.slice(0, 10) : "--")],
    ["Phone", u.phone || "+91 9303323177"],
    ["Work Email", u.email],
  ];
  fields.forEach(([label, val]) => {
    const f = el("div", "ws-idcard-field");
    f.append(el("span", "", label), el("strong", "", val));
    grid.appendChild(f);
  });

  body.append(avatar, titleWrap, grid);

  const foot = el("div", "ws-idcard-foot");
  foot.append(
    el("span", "", "Orai, Uttar Pradesh • UDYAM-UP-37-0038248"),
    el("strong", "", "Verified Staff")
  );

  sheet.append(head, body, foot);
  modal.hidden = false;
}

function openProfileModal() {
  const modal = document.getElementById("ws-profile-modal");
  const u = state.profile;
  if (!modal || !u) return;

  const name = getDisplayName(u);
  document.getElementById("ws-profile-avatar-lg").textContent = getInitials(name);
  document.getElementById("ws-profile-name-display").textContent = name;
  document.getElementById("ws-profile-role-line").textContent =
    `${u.designation || u.role.toUpperCase()}${u.department ? " • " + u.department : ""}${u.employee_code ? " • " + u.employee_code : ""}`;
  document.getElementById("ws-profile-email-display").textContent = u.email;

  document.getElementById("ws-prof-name").value = u.full_name || name;
  document.getElementById("ws-prof-phone").value = u.phone || "";
  document.getElementById("ws-prof-code").value = u.employee_code || "";
  document.getElementById("ws-prof-dept").value = u.department || "";
  document.getElementById("ws-prof-desig").value = u.designation || "";

  modal.hidden = false;
}

/* --- CRM View & Dashboard Leads --- */
function renderDashboardLeads() {
  const box = document.getElementById("ws-dash-leads-list");
  if (!box) return;
  box.replaceChildren();
  if (!state.isAdmin) {
    box.appendChild(el("p", "ws-muted", "Client enquiries & leads are visible to Founder / Admin accounts."));
    return;
  }
  if (!state.enquiries.length) {
    box.appendChild(el("p", "ws-muted", "No client enquiries received yet. Leads from your website appear here automatically."));
    return;
  }
  state.enquiries.slice(0, 4).forEach((eq) => {
    const card = el("div", "ws-list-item");
    const top = el("div", "ws-item-top");
    top.append(
      el("strong", "", `${eq.name} — ${eq.business_name}`),
      el("span", `ws-badge ${eq.status === "New" ? "is-warn" : eq.status === "Approved" ? "is-ok" : ""}`, eq.status)
    );
    card.append(
      top,
      el("p", "ws-muted", `${eq.service_type} • Budget: ${eq.estimated_budget || "Custom Quote"} • ${eq.phone || eq.email}`)
    );
    box.appendChild(card);
  });
}

function renderCrm() {
  const eqList = document.getElementById("ws-crm-enquiries");
  const projList = document.getElementById("ws-crm-projects");
  const search = (document.getElementById("ws-crm-search")?.value || "").trim().toLowerCase();

  if (eqList) {
    eqList.replaceChildren();
    const filtered = state.enquiries.filter((eq) => {
      const statusOk = state.crmLeadFilter === "All" || eq.status === state.crmLeadFilter;
      const textOk =
        !search ||
        `${eq.name} ${eq.business_name} ${eq.service_type} ${eq.email} ${eq.phone || ""} ${eq.details}`
          .toLowerCase()
          .includes(search);
      return statusOk && textOk;
    });

    const leadCountEl = document.getElementById("ws-crm-lead-count");
    if (leadCountEl) leadCountEl.textContent = String(filtered.length);

    if (!filtered.length) {
      eqList.appendChild(el("p", "ws-muted", state.isAdmin ? "No matching enquiries or leads." : "CRM leads are restricted to Admin role."));
    } else {
      filtered.forEach((eq) => {
        const card = el("div", "ws-list-item");
        const top = el("div", "ws-item-top");
        const badgeCls =
          eq.status === "New"
            ? "is-warn"
            : eq.status === "Approved"
              ? "is-ok"
              : eq.status === "Rejected"
                ? "is-bad"
                : "";
        top.append(
          el("strong", "", `${eq.name} — ${eq.business_name}`),
          el("span", `ws-badge ${badgeCls}`, eq.status)
        );
        card.appendChild(top);

        card.appendChild(
          el(
            "p",
            "ws-muted",
            `${eq.service_type}${eq.complexity ? " (" + eq.complexity + ")" : ""} • Budget: ${eq.estimated_budget || "Custom Quote"} • ${eq.created_at ? eq.created_at.slice(0, 10) : ""}`
          )
        );
        card.appendChild(el("p", "ws-muted", `Contact: ${eq.email}${eq.phone ? " • " + eq.phone : ""}`));
        card.appendChild(el("p", "", eq.details));

        const features = Array.isArray(eq.selected_features) ? eq.selected_features : [];
        if (features.length) {
          const chips = el("div", "ws-chips");
          features.forEach((f) => chips.appendChild(el("span", "ws-chip", f)));
          card.appendChild(chips);
        }

        // Quick contact + Quote + Convert actions
        const quickRow = el("div", "ws-row-actions");
        if (eq.phone) {
          const digits = String(eq.phone).replace(/\D/g, "");
          const callA = el("a", "ws-btn ws-btn-ghost ws-btn-sm", "Call");
          callA.href = `tel:${eq.phone}`;
          const waA = el("a", "ws-btn ws-btn-whatsapp ws-btn-sm", "WhatsApp");
          waA.href = `https://wa.me/${digits.length === 10 ? "91" + digits : digits}?text=${encodeURIComponent(`Hello ${eq.name}, thank you for contacting SYQORVA TECHNOLOGIES regarding ${eq.service_type}.`)}`;
          waA.target = "_blank";
          waA.rel = "noopener noreferrer";
          quickRow.append(callA, waA);
        }
        const mailA = el("a", "ws-btn ws-btn-ghost ws-btn-sm", "Email");
        mailA.href = `mailto:${eq.email}`;

        const mkQuote = el("button", "ws-btn ws-btn-primary ws-btn-sm", "Create Quote");
        mkQuote.type = "button";
        mkQuote.addEventListener("click", () => {
          setActiveTab("quotations");
          resetQuoteForm();
          document.getElementById("ws-quote-client").value = eq.name;
          document.getElementById("ws-quote-company").value = eq.business_name;
          document.getElementById("ws-quote-phone").value = eq.phone || "";
          document.getElementById("ws-quote-email").value = eq.email || "";
          const wrap = document.getElementById("ws-quote-items-wrap");
          wrap.replaceChildren();
          addQuoteItemRow({ title: eq.service_type, qty: 1, rate: 0 });
        });

        const convBtn = el("button", "ws-btn ws-btn-ghost ws-btn-sm", "Convert to Project");
        convBtn.type = "button";
        convBtn.addEventListener("click", async () => {
          try {
            const code = eq.assigned_project_code || `SYQ-${Date.now().toString().slice(-4)}`;
            await upsertProject({
              project_code: code,
              client_email: eq.email,
              project_name: `${eq.business_name} (${eq.service_type})`,
              service_category: eq.service_type,
              status: "Discovery",
              progress_percent: 10,
            });
            await updateEnquiry(eq.id, { status: "Approved", assigned_project_code: code });
            toast(`Converted to Project ${code}`);
            await reloadAll();
          } catch (err) {
            toast(err.message);
          }
        });

        quickRow.append(mailA, mkQuote, convBtn);
        card.appendChild(quickRow);

        // Inline Lead Status + Notes update
        const editRow = el("div", "ws-inline-form");
        const stSel = document.createElement("select");
        ["New", "Contacted", "Discussion", "Quotation Sent", "Approved", "Rejected"].forEach((st) => {
          const opt = document.createElement("option");
          opt.value = st;
          opt.textContent = st;
          opt.selected = eq.status === st;
          stSel.appendChild(opt);
        });
        const noteIn = document.createElement("input");
        noteIn.placeholder = "Internal follow-up note";
        noteIn.value = eq.internal_notes || "";
        const codeIn = document.createElement("input");
        codeIn.placeholder = "Ref Code (e.g. SYQ-101)";
        codeIn.value = eq.assigned_project_code || "";
        const saveLeadBtn = el("button", "ws-btn ws-btn-primary ws-btn-sm", "Update Lead");
        saveLeadBtn.type = "button";
        saveLeadBtn.addEventListener("click", async () => {
          try {
            await updateEnquiry(eq.id, {
              status: stSel.value,
              internal_notes: noteIn.value.trim() || null,
              assigned_project_code: codeIn.value.trim() || null,
            });
            toast("Lead updated.");
            await reloadAll();
          } catch (err) {
            toast(err.message);
          }
        });
        editRow.append(stSel, noteIn, codeIn, saveLeadBtn);
        card.appendChild(editRow);

        eqList.appendChild(card);
      });
    }
  }

  const projCountEl = document.getElementById("ws-crm-proj-count");
  if (projCountEl) projCountEl.textContent = String(state.projects.length);

  if (projList) {
    projList.replaceChildren();
    if (!state.projects.length) {
      projList.appendChild(el("p", "ws-muted", "No projects recorded yet."));
    } else {
      state.projects.forEach((p) => {
        const card = el("div", "ws-list-item");
        const top = el("div", "ws-item-top");
        top.append(el("strong", "", p.project_name), el("span", "ws-badge is-ok", `${p.status} (${p.progress_percent}%)`));
        card.append(top, el("p", "ws-muted", `${p.project_code || "No ID"} • ${p.client_email}`));
        projList.appendChild(card);
      });
    }
  }
}

/* --- Load All Live Workspace Data --- */
async function reloadAll() {
  const [profiles, attendance, leaves, groups, members, tasks, quotations] = await Promise.all([
    fetchAllProfiles().catch(() => [state.profile].filter(Boolean)),
    fetchAttendanceLogs().catch(() => []),
    fetchLeaveRequests().catch(() => []),
    fetchTeamGroups().catch(() => []),
    fetchTeamGroupMembers().catch(() => []),
    fetchTeamTasks().catch(() => []),
    fetchQuotations().catch(() => []),
  ]);

  let enquiries = [];
  let projects = [];
  if (state.isAdmin) {
    [enquiries, projects] = await Promise.all([
      fetchEnquiries().catch(() => []),
      fetchProjects().catch(() => []),
    ]);
  }

  state.profiles = profiles || [];
  const freshMe = state.profiles.find((p) => p.id === state.profile?.id);
  if (freshMe) {
    state.profile = freshMe;
    updateHeaderIdentity();
  }
  state.attendance = attendance || [];
  state.leaves = leaves || [];
  state.groups = groups || [];
  state.groupMembers = members || [];
  state.tasks = tasks || [];
  state.quotations = quotations || [];
  state.enquiries = enquiries || [];
  state.projects = projects || [];

  if (!state.activeGroupId && state.groups[0]) {
    state.activeGroupId = state.groups[0].id;
  }

  const today = todayIso();
  document.getElementById("kpi-present").textContent = String(
    state.attendance.filter((a) => a.work_date === today).length
  );
  document.getElementById("kpi-staff").textContent = String(
    state.profiles.filter((p) => (p.role === "admin" || p.role === "employee") && p.is_active !== false).length
  );
  document.getElementById("kpi-tasks").textContent = String(
    state.tasks.filter((t) => t.status !== "Done").length
  );
  document.getElementById("kpi-quotes").textContent = String(state.quotations.length);
  document.getElementById("kpi-leaves").textContent = String(
    state.leaves.filter((l) => l.status === "Pending").length
  );
  document.getElementById("kpi-enquiries").textContent = String(state.enquiries.length);

  updatePunchWidget();
  renderAttendanceRegister();
  renderLeaves();
  renderGroups();
  renderUsers();
  renderQuotations();
  renderDashboardLeads();
  renderCrm();
}

function updateHeaderIdentity() {
  if (!state.profile) return;
  const displayName = getDisplayName(state.profile);
  const firstName = displayName.split(" ")[0] || displayName;
  document.getElementById("ws-user-meta").textContent =
    `${displayName} • ${state.profile.role.toUpperCase()}`;
  document.getElementById("ws-greet-name").textContent = firstName;
  const avatarBtn = document.getElementById("ws-profile-btn");
  if (avatarBtn) avatarBtn.textContent = getInitials(displayName);
}

function getLoadedAssetVersion(selector, attr) {
  const node = document.querySelector(selector);
  const raw = node?.getAttribute(attr) || "";
  const match = raw.match(/\?v=([A-Za-z0-9_-]+)/);
  return match ? match[1] : "";
}

async function checkLiveAppUpdate({ reloadIfChanged = true } = {}) {
  if (!window.location.protocol.startsWith("http") || window.location.hostname === "localhost") {
    return false;
  }
  const currentJs = getLoadedAssetVersion('script[src*="workspace-app.js"]', "src");
  const currentCss = getLoadedAssetVersion('link[href*="workspace-app.css"]', "href");
  try {
    const res = await fetch(`/app/index.html?ts=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) return false;
    const html = await res.text();
    const remoteJs = html.match(/workspace-app\.js\?v=([A-Za-z0-9_-]+)/)?.[1] || "";
    const remoteCss = html.match(/workspace-app\.css\?v=([A-Za-z0-9_-]+)/)?.[1] || "";
    const changed = Boolean(
      (remoteJs && currentJs && remoteJs !== currentJs) ||
      (remoteCss && currentCss && remoteCss !== currentCss)
    );
    if (changed && reloadIfChanged) {
      toast("New app update ready. Refreshing...");
      setTimeout(() => window.location.reload(), 650);
    }
    return changed;
  } catch {
    return false;
  }
}

function closeAllModals() {
  document.body.classList.remove("ws-print-active");
  document.querySelectorAll(".ws-modal-backdrop").forEach((m) => {
    m.hidden = true;
  });
}

async function enterAppIfSignedIn() {
  const authScreen = document.getElementById("ws-auth-screen");
  const clientNotice = document.getElementById("ws-client-notice");
  const appShell = document.getElementById("ws-app-shell");
  const feedback = document.getElementById("ws-auth-feedback");

  if (!getStoredSession()) {
    closeAllModals();
    authScreen.hidden = false;
    clientNotice.hidden = true;
    appShell.hidden = true;
    return;
  }

  try {
    const profile = await getCurrentProfile();
    if (!profile) {
      await signOut();
      closeAllModals();
      authScreen.hidden = false;
      appShell.hidden = true;
      return;
    }

    if (profile.role !== "admin" && profile.role !== "employee") {
      closeAllModals();
      authScreen.hidden = true;
      clientNotice.hidden = false;
      appShell.hidden = true;
      return;
    }

    state.profile = profile;
    state.isAdmin = profile.role === "admin";

    document.querySelectorAll("[data-admin-only]").forEach((node) => {
      node.hidden = !state.isAdmin;
    });

    updateHeaderIdentity();
    document.getElementById("ws-today-date").textContent = new Date().toLocaleDateString(undefined, {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });

    authScreen.hidden = true;
    clientNotice.hidden = true;
    appShell.hidden = false;

    const dateFilter = document.getElementById("att-filter-date");
    if (dateFilter && !dateFilter.value) dateFilter.value = todayIso();

    await reloadAll();
    resetQuoteForm();
  } catch (err) {
    if (feedback) feedback.textContent = err.message;
  }
}

function ensureMobileSafeAreaFallback() {
  const root = document.documentElement;
  const isNativeWebView =
    Boolean(window.Capacitor?.isNativePlatform?.()) ||
    (/Android/i.test(navigator.userAgent) && /\bwv\b/i.test(navigator.userAgent));
  if (!isNativeWebView || !document.body) return;

  const probe = document.createElement("div");
  probe.style.cssText =
    "position:fixed;top:0;left:0;height:max(env(safe-area-inset-top,0px),var(--safe-area-inset-top,0px));padding-bottom:max(env(safe-area-inset-bottom,0px),var(--safe-area-inset-bottom,0px));visibility:hidden;pointer-events:none;";
  document.body.appendChild(probe);
  const rect = probe.getBoundingClientRect();
  const computedBottom = parseFloat(getComputedStyle(probe).paddingBottom) || 0;
  probe.remove();

  if (rect.height < 4) {
    root.style.setProperty("--ws-safe-top-fallback", "36px");
  } else {
    root.style.removeProperty("--ws-safe-top-fallback");
  }

  if (computedBottom < 4) {
    root.style.setProperty("--ws-safe-bottom-fallback", "12px");
  } else {
    root.style.removeProperty("--ws-safe-bottom-fallback");
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  ensureMobileSafeAreaFallback();
  window.addEventListener("resize", ensureMobileSafeAreaFallback);
  initTheme();
  await initBackendDetection();

  // Navigation tabs
  document.querySelectorAll("[data-ws-tab]").forEach((btn) => {
    btn.addEventListener("click", () => setActiveTab(btn.dataset.wsTab));
  });
  document.querySelectorAll("[data-jump-tab]").forEach((btn) => {
    btn.addEventListener("click", () => setActiveTab(btn.dataset.jumpTab));
  });

  // Attendance sub-tabs
  document.querySelectorAll("[data-att-panel]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.attPanel;
      document.querySelectorAll("[data-att-panel]").forEach((b) =>
        b.classList.toggle("is-active", b === btn)
      );
      document.getElementById("att-panel-logs").hidden = target !== "logs";
      document.getElementById("att-panel-leaves").hidden = target !== "leaves";
    });
  });

  // Login
  document.getElementById("ws-login-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fb = document.getElementById("ws-auth-feedback");
    fb.textContent = "";
    const email = document.getElementById("ws-login-email").value.trim();
    const pass = document.getElementById("ws-login-password").value;
    try {
      await signInWithEmail(email, pass);
      await enterAppIfSignedIn();
    } catch (err) {
      fb.textContent = err.message;
    }
  });

  // Sign out
  const handleSignOut = async () => {
    closeAllModals();
    await signOut();
    state.profile = null;
    await enterAppIfSignedIn();
  };
  document.getElementById("ws-signout-btn")?.addEventListener("click", handleSignOut);
  document.getElementById("ws-client-signout")?.addEventListener("click", handleSignOut);
  document.getElementById("ws-refresh-btn")?.addEventListener("click", async () => {
    await reloadAll();
    const updated = await checkLiveAppUpdate({ reloadIfChanged: true });
    if (!updated) toast("Workspace synced.");
  });

  let lastUpdateCheckAt = Date.now();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    const now = Date.now();
    if (now - lastUpdateCheckAt < 60_000) return;
    lastUpdateCheckAt = now;
    checkLiveAppUpdate({ reloadIfChanged: true });
  });

  // Punch In / Out
  document.getElementById("ws-punch-btn")?.addEventListener("click", async () => {
    if (!state.profile) return;
    const today = todayIso();
    const mine = state.attendance.find(
      (a) => a.user_id === state.profile.id && a.work_date === today
    );
    const workMode = document.getElementById("ws-work-mode").value;
    const dailyNote = document.getElementById("ws-punch-note").value.trim();

    try {
      if (!mine) {
        await clockInAttendance({
          user_id: state.profile.id,
          work_date: today,
          check_in_at: new Date().toISOString(),
          work_mode: workMode,
          status: "Present",
          daily_note: dailyNote || null,
        });
        toast("Checked in successfully.");
      } else if (!mine.check_out_at) {
        const outTime = new Date();
        const mins = Math.max(
          1,
          Math.round((outTime.getTime() - new Date(mine.check_in_at).getTime()) / 60000)
        );
        await clockOutAttendance(mine.id, {
          check_out_at: outTime.toISOString(),
          worked_minutes: mins,
          daily_note: dailyNote || mine.daily_note,
        });
        toast(`Checked out (${mins} mins logged).`);
      }
      await reloadAll();
    } catch (err) {
      toast(err.message);
    }
  });

  document.getElementById("att-filter-date")?.addEventListener("change", renderAttendanceRegister);

  // Leave Submit
  document.getElementById("ws-leave-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await submitLeaveRequest({
        user_id: state.profile.id,
        leave_type: fd.get("leaveType"),
        start_date: fd.get("startDate"),
        end_date: fd.get("endDate"),
        reason: String(fd.get("reason") || "").trim(),
      });
      e.target.reset();
      toast("Leave request submitted.");
      await reloadAll();
    } catch (err) {
      toast(err.message);
    }
  });

  // Create Group
  document.getElementById("ws-group-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const rows = await createTeamGroup({
        name: String(fd.get("name") || "").trim(),
        department: fd.get("department"),
        description: String(fd.get("description") || "").trim() || null,
        created_by: state.profile.id,
      });
      if (rows && rows[0]) state.activeGroupId = rows[0].id;
      e.target.reset();
      toast("Team group created.");
      await reloadAll();
    } catch (err) {
      toast(err.message);
    }
  });

  // Add Member to Active Group
  document.getElementById("ws-add-member-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!state.activeGroupId) return;
    const fd = new FormData(e.target);
    try {
      await addTeamGroupMember({
        group_id: state.activeGroupId,
        user_id: fd.get("userId"),
        member_role: fd.get("memberRole"),
      });
      toast("Member added to group.");
      await reloadAll();
    } catch (err) {
      toast(err.message);
    }
  });

  // Add Task
  document.getElementById("ws-task-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!state.activeGroupId) return;
    const fd = new FormData(e.target);
    try {
      await upsertTeamTask({
        group_id: state.activeGroupId,
        title: String(fd.get("title") || "").trim(),
        assigned_to: fd.get("assignedTo") || null,
        assigned_by: state.profile.id,
        priority: fd.get("priority"),
        due_date: fd.get("dueDate") || null,
      });
      e.target.reset();
      toast("Task added.");
      await reloadAll();
    } catch (err) {
      toast(err.message);
    }
  });

  // Group Chat Send
  document.getElementById("ws-chat-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!state.activeGroupId) return;
    const inp = document.getElementById("ws-chat-input");
    const msg = inp.value.trim();
    if (!msg) return;
    try {
      await postTeamMessage({
        group_id: state.activeGroupId,
        sender_id: state.profile.id,
        sender_name: state.profile.full_name || state.profile.email,
        message: msg,
      });
      inp.value = "";
      await renderActiveGroupWorkspace();
    } catch (err) {
      toast(err.message);
    }
  });

  // Create Staff / User
  document.getElementById("ws-create-user-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const email = String(fd.get("email") || "").trim();
    const password = String(fd.get("password") || "");
    const fullName = String(fd.get("fullName") || "").trim();
    const phone = String(fd.get("phone") || "").trim();
    try {
      const res = await createUserAccountWithoutSession(email, password, {
        full_name: fullName,
        company_name: "SYQORVA TECHNOLOGIES",
        phone,
      });
      const uid = res?.user?.id || res?.id;
      if (uid) {
        await updateProfileById(uid, {
          full_name: fullName,
          phone: phone || null,
          role: fd.get("role"),
          department: String(fd.get("department") || "").trim() || null,
          designation: String(fd.get("designation") || "").trim() || null,
          employee_code: String(fd.get("employeeCode") || "").trim() || null,
          joining_date: fd.get("joiningDate") || null,
          is_active: true,
        });
      }
      e.target.reset();
      toast(`Account created for ${email}`);
      await reloadAll();
    } catch (err) {
      toast(err.message);
    }
  });

  document.getElementById("ws-user-search")?.addEventListener("input", renderUsers);

  // Quotations
  document.getElementById("ws-add-item-btn")?.addEventListener("click", () => addQuoteItemRow());
  document.getElementById("ws-quote-tax")?.addEventListener("input", recalcQuoteTotals);
  document.getElementById("ws-quote-discount")?.addEventListener("input", recalcQuoteTotals);
  document.getElementById("ws-quote-currency")?.addEventListener("change", recalcQuoteTotals);
  document.getElementById("ws-quote-reset-btn")?.addEventListener("click", resetQuoteForm);

  document.getElementById("ws-quote-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const calc = recalcQuoteTotals();
    if (!calc.items.length) {
      toast("Add at least one quotation line item.");
      return;
    }
    const id = document.getElementById("ws-quote-id").value.trim();
    try {
      await upsertQuotation({
        ...(id ? { id } : {}),
        quote_number: document.getElementById("ws-quote-number").value.trim(),
        client_name: document.getElementById("ws-quote-client").value.trim(),
        company_name: document.getElementById("ws-quote-company").value.trim() || null,
        client_phone: document.getElementById("ws-quote-phone").value.trim() || null,
        client_email: document.getElementById("ws-quote-email").value.trim() || null,
        issue_date: document.getElementById("ws-quote-issue").value,
        valid_until: document.getElementById("ws-quote-valid").value || null,
        currency: calc.currency,
        items: calc.items,
        subtotal: calc.subtotal,
        tax_percent: calc.taxPct,
        discount_amount: calc.discount,
        total_amount: calc.total,
        notes: document.getElementById("ws-quote-notes").value.trim() || null,
        status: document.getElementById("ws-quote-status").value,
        created_by: state.profile.id,
      });
      toast("Quotation saved.");
      await reloadAll();
      resetQuoteForm();
    } catch (err) {
      toast(err.message);
    }
  });

  document.getElementById("ws-close-quote-modal")?.addEventListener("click", () => {
    document.getElementById("ws-quote-modal").hidden = true;
  });
  document.getElementById("ws-print-quote-btn")?.addEventListener("click", () => window.print());

  // Profile Modal & Digital Employee ID Card Listeners
  document.getElementById("ws-profile-btn")?.addEventListener("click", openProfileModal);
  document.getElementById("ws-topbar-profile-trigger")?.addEventListener("click", openProfileModal);
  document.getElementById("ws-close-profile-modal")?.addEventListener("click", () => {
    document.getElementById("ws-profile-modal").hidden = true;
  });
  document.getElementById("ws-open-my-idcard-btn")?.addEventListener("click", () => {
    document.getElementById("ws-profile-modal").hidden = true;
    openEmployeeIdCardModal(state.profile);
  });
  document.getElementById("ws-close-idcard-modal")?.addEventListener("click", () => {
    document.getElementById("ws-idcard-modal").hidden = true;
  });
  document.getElementById("ws-print-idcard-btn")?.addEventListener("click", () => window.print());

  document.getElementById("ws-profile-edit-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!state.profile) return;
    const payload = {
      full_name: document.getElementById("ws-prof-name").value.trim(),
      phone: document.getElementById("ws-prof-phone").value.trim() || null,
    };
    if (state.isAdmin) {
      payload.employee_code = document.getElementById("ws-prof-code").value.trim() || null;
      payload.department = document.getElementById("ws-prof-dept").value.trim() || null;
      payload.designation = document.getElementById("ws-prof-desig").value.trim() || null;
    }
    try {
      const updated = await updateProfileById(state.profile.id, payload);
      if (updated && updated[0]) state.profile = updated[0];
      updateHeaderIdentity();
      openProfileModal();
      await reloadAll();
      toast("Profile updated.");
    } catch (err) {
      toast(err.message);
    }
  });

  document.getElementById("ws-profile-pw-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const pw = document.getElementById("ws-prof-newpw").value;
    try {
      await updateOwnPassword(pw);
      e.target.reset();
      toast("Password updated.");
    } catch (err) {
      toast(err.message);
    }
  });

  // CRM Search & Lead Filters
  document.getElementById("ws-crm-search")?.addEventListener("input", renderCrm);
  document.querySelectorAll("[data-lead-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.crmLeadFilter = btn.dataset.leadFilter || "All";
      document.querySelectorAll("[data-lead-filter]").forEach((b) =>
        b.classList.toggle("is-active", b === btn)
      );
      renderCrm();
    });
  });

  await enterAppIfSignedIn();
});
