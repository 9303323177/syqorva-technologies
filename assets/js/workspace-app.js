/**
 * SYQORVA TECHNOLOGIES — Zoho-Style Business Workspace App (/app/)
 * Modules: Attendance & Leaves, User & Employee Management,
 *          Team Groups (Tasks & Chat), Quotations + PDF Export, CRM.
 */

import {
  addTeamGroupMember,
  clockInAttendance,
  clockOutAttendance,
  createNotificationEntry,
  createTeamGroup,
  createUserAccountWithoutSession,
  deleteQuotation,
  fetchAllProfiles,
  fetchAttendanceLogs,
  fetchEnquiries,
  fetchLeaveRequests,
  fetchNotificationsLog,
  fetchOrders,
  fetchPaymentConfig,
  fetchProjects,
  fetchQuotations,
  fetchSalesProspects,
  fetchTeamGroupMembers,
  fetchTeamGroups,
  fetchTeamMessages,
  fetchTeamTasks,
  getCheckoutOrder,
  getCurrentProfile,
  getStoredSession,
  initBackendDetection,
  insertEnquiry,
  markNotificationRead,
  postTeamMessage,
  removeTeamGroupMember,
  reviewLeaveRequest,
  savePaymentConfig,
  signInWithEmail,
  signOut,
  submitLeaveRequest,
  updateEnquiry,
  updateOrderStatus,
  updateOwnPassword,
  updateProfileById,
  updateSalesProspect,
  upsertProject,
  upsertQuotation,
  upsertTeamTask,
} from "./supabase-client.js?v=20261227f";

const OFFICIAL_WHATSAPP_DISPLAY = "+91 9303323177";

function buildOutreachPitch(rawPitch) {
  const base = String(rawPitch || "").trim();
  if (!base) return `Hello from SYQORVA TECHNOLOGIES — reach us on WhatsApp: ${OFFICIAL_WHATSAPP_DISPLAY}`;
  return base.includes("9303323177")
    ? base
    : `${base}\n\nWhatsApp / Call: ${OFFICIAL_WHATSAPP_DISPLAY} | SYQORVA TECHNOLOGIES`;
}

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
  orders: [],
  prospects: [],
  notifications: [],
  paymentConfig: null,
  pendingQrImageData: "",
  activeGroupId: "",
  activeTab: "dashboard",
  tabHistory: [],
  crmLeadFilter: "All",
  prospectFilter: "All",
  waSendMode: localStorage.getItem("syqorva_wa_mode") || "wa",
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

function isNativeAndroidApp() {
  return Boolean(window.Capacitor?.isNativePlatform?.()) ||
    (/Android/i.test(navigator.userAgent) && /\bwv\b/i.test(navigator.userAgent));
}

const WORKSPACE_TABS = new Set(["dashboard", "attendance", "groups", "quotations", "users", "crm"]);

function openAuthScreen() {
  closeAllModals();
  const authScreen = document.getElementById("ws-auth-screen");
  const clientNotice = document.getElementById("ws-client-notice");
  const appShell = document.getElementById("ws-app-shell");
  if (authScreen) authScreen.hidden = false;
  if (clientNotice) clientNotice.hidden = true;
  if (appShell) appShell.hidden = true;
}

function enterGuestApp(initialTab = "services") {
  closeAllModals();
  document.getElementById("ws-auth-screen").hidden = true;
  document.getElementById("ws-client-notice").hidden = true;
  document.getElementById("ws-app-shell").hidden = false;
  updateHeaderIdentity();
  renderClientTracker();
  renderSupportHub();
  setActiveTab(initialTab, { pushHistory: false });
}

function setActiveTab(tabName, { pushHistory = true } = {}) {
  if (WORKSPACE_TABS.has(tabName) && (!state.profile || (state.profile.role !== "admin" && state.profile.role !== "employee"))) {
    toast("Sign in with a Staff or Admin account to open Workspace Tools.");
    openAuthScreen();
    return;
  }

  const prevTab = state.activeTab || "services";
  if (pushHistory && tabName !== prevTab) {
    state.tabHistory.push(prevTab);
    if (state.tabHistory.length > 15) state.tabHistory.shift();
    try {
      if (isNativeAndroidApp()) {
        window.history.replaceState({ wsTab: tabName }, "", `#${tabName}`);
      } else {
        window.history.pushState({ wsTab: tabName }, "", `#${tabName}`);
      }
    } catch {
      // Ignore history restriction
    }
  }
  state.activeTab = tabName;
  const inWorkspace = WORKSPACE_TABS.has(tabName);
  document.querySelectorAll("[data-ws-tab]").forEach((btn) => {
    const matchesDirect = btn.dataset.wsTab === tabName || (tabName === "packages" && btn.dataset.wsTab === "services");
    const matchesGroup = inWorkspace && btn.dataset.wsGroup === "workspace";
    btn.classList.toggle("is-active", matchesDirect || matchesGroup);
  });
  const subnav = document.getElementById("ws-workspace-subnav");
  if (subnav) {
    subnav.hidden = !inWorkspace;
    subnav.querySelectorAll("[data-jump-tab]").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.jumpTab === tabName);
    });
  }
  document.querySelectorAll("[data-ws-view]").forEach((view) => {
    view.hidden = view.dataset.wsView !== tabName;
  });
  window.scrollTo({ top: 0, behavior: "instant" });
}

function setAttPanel(target, { pushHistory = true } = {}) {
  document.querySelectorAll("[data-att-panel]").forEach((b) =>
    b.classList.toggle("is-active", b.dataset.attPanel === target)
  );
  const logsEl = document.getElementById("att-panel-logs");
  const leavesEl = document.getElementById("att-panel-leaves");
  if (logsEl) logsEl.hidden = target !== "logs";
  if (leavesEl) leavesEl.hidden = target !== "leaves";
  if (pushHistory && target !== "logs" && !isNativeAndroidApp()) {
    try {
      window.history.pushState({ wsTab: "attendance", wsSub: target }, "", `#attendance-${target}`);
    } catch {
      // Ignore
    }
  }
}

function setCrmPanel(target, { pushHistory = true } = {}) {
  document.querySelectorAll("[data-crm-panel]").forEach((b) =>
    b.classList.toggle("is-active", b.dataset.crmPanel === target)
  );
  const leadsEl = document.getElementById("crm-panel-leads");
  const ordersEl = document.getElementById("crm-panel-orders");
  const prospectsEl = document.getElementById("crm-panel-prospects");
  const alertsEl = document.getElementById("crm-panel-alerts");
  if (leadsEl) leadsEl.hidden = target !== "leads";
  if (ordersEl) ordersEl.hidden = target !== "orders";
  if (prospectsEl) prospectsEl.hidden = target !== "prospects";
  if (alertsEl) alertsEl.hidden = target !== "alerts";
  if (pushHistory && target !== "leads" && !isNativeAndroidApp()) {
    try {
      window.history.pushState({ wsTab: "crm", wsSub: target }, "", `#crm-${target}`);
    } catch {
      // Ignore
    }
  }
}

window.__syqorvaHandleBack = function handleInAppBack() {
  const modalIds = ["ws-service-detail-modal", "ws-notif-modal", "ws-free-tool-modal", "ws-free-quote-modal", "ws-quote-modal", "ws-idcard-modal", "ws-profile-modal"];
  for (const id of modalIds) {
    const m = document.getElementById(id);
    if (m && !m.hidden) {
      m.hidden = true;
      document.body.classList.remove("ws-print-active");
      return true;
    }
  }

  if (state.activeTab === "crm") {
    const leadsPanel = document.getElementById("crm-panel-leads");
    if (leadsPanel && leadsPanel.hidden) {
      setCrmPanel("leads", { pushHistory: false });
      return true;
    }
  }

  if (state.activeTab === "attendance") {
    const logsPanel = document.getElementById("att-panel-logs");
    if (logsPanel && logsPanel.hidden) {
      setAttPanel("logs", { pushHistory: false });
      return true;
    }
  }

  if (state.activeTab === "packages") {
    setActiveTab("services", { pushHistory: false });
    return true;
  }

  if (state.activeTab && state.activeTab !== "dashboard") {
    const prev = state.tabHistory.pop() || "dashboard";
    setActiveTab(prev, { pushHistory: false });
    return true;
  }

  return false;
};

window.addEventListener("popstate", () => {
  if (document.getElementById("ws-app-shell")?.hidden) return;
  window.__syqorvaHandleBack?.();
});

function initTheme() {
  document.documentElement.dataset.theme = "light";
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute("content", "#ffffff");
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
  if (!u) {
    openAuthScreen();
    return;
  }
  if (!modal) return;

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

function formatInr(num) {
  return `Rs.${Number(num || 0).toLocaleString("en-IN")}`;
}

function renderRevenueAndOrders() {
  const verifiedTotal = state.orders
    .filter((o) => ["VERIFIED_PAID", "IN_PROGRESS", "COMPLETED"].includes(o.status))
    .reduce((acc, o) => acc + Number(o.amount_inr || 0), 0);
  const pendingUtrTotal = state.orders
    .filter((o) => o.status === "PENDING_VERIFICATION")
    .reduce((acc, o) => acc + Number(o.amount_inr || 0), 0);
  const pendingOrdersTotal = state.orders
    .filter((o) => ["PENDING_PAYMENT", "PENDING_VERIFICATION"].includes(o.status))
    .reduce((acc, o) => acc + Number(o.amount_inr || 0), 0);
  const prospectsTotal = state.prospects
    .filter((p) => p.outreach_status !== "Lost" && p.outreach_status !== "Won")
    .reduce((acc, p) => acc + Number(p.potential_inr || 0), 0);

  const actualEl = document.getElementById("rev-kpi-actual");
  const pendingEl = document.getElementById("rev-kpi-pending");
  const pipeEl = document.getElementById("rev-kpi-pipeline");
  const countsEl = document.getElementById("rev-kpi-counts");
  if (actualEl) actualEl.textContent = formatInr(verifiedTotal);
  if (pendingEl) pendingEl.textContent = formatInr(pendingUtrTotal);
  if (pipeEl) pipeEl.textContent = formatInr(pendingOrdersTotal + prospectsTotal);
  if (countsEl) countsEl.textContent = `${state.orders.length} / ${state.prospects.length}`;

  const q = (document.getElementById("ws-crm-search")?.value || "").trim().toLowerCase();
  const filteredOrders = state.orders.filter((o) => {
    if (!q) return true;
    return [o.order_code, o.customer_name, o.business_name, o.customer_email, o.utr_reference, o.status]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .includes(q);
  });

  const ordCountEl = document.getElementById("ws-orders-count");
  if (ordCountEl) ordCountEl.textContent = String(filteredOrders.length);

  const ordList = document.getElementById("ws-orders-list");
  if (ordList) {
    ordList.replaceChildren();
    if (!filteredOrders.length) {
      ordList.appendChild(
        el("p", "ws-muted", "No orders placed yet. Share https://syqorva-technologies.vercel.app/offer/ to receive genuine UPI orders.")
      );
    } else {
      filteredOrders.forEach((o) => {
        const card = el("div", "ws-list-item");
        const top = el("div", "ws-item-top");
        const badgeCls = ["VERIFIED_PAID", "IN_PROGRESS", "COMPLETED"].includes(o.status)
          ? "ws-badge is-ok"
          : "ws-badge";
        top.append(el("strong", "", `${o.order_code} • ${formatInr(o.amount_inr)}`), el("span", badgeCls, o.status));
        card.append(
          top,
          el("p", "ws-muted", `${o.customer_name}${o.business_name ? ` (${o.business_name})` : ""} • ${o.package_title}`),
          el("p", "ws-muted", `${o.customer_email} • ${o.customer_phone}${o.utr_reference ? ` • UTR: ${o.utr_reference}` : ""}`)
        );
        if (o.payment_notes) card.appendChild(el("p", "ws-muted", `Notes: ${o.payment_notes}`));

        if (state.isAdmin) {
          const actions = el("div", "ws-row-actions");
          if (["PENDING_PAYMENT", "PENDING_VERIFICATION"].includes(o.status)) {
            const verifyBtn = el("button", "ws-btn ws-btn-primary ws-btn-sm", "Verify Payment (Bank Confirmed)");
            verifyBtn.type = "button";
            verifyBtn.addEventListener("click", async () => {
              try {
                await updateOrderStatus(o.id, {
                  status: "VERIFIED_PAID",
                  verified_by: state.profile.id,
                  verified_at: new Date().toISOString(),
                });
                await createNotificationEntry({
                  event_type: "PAYMENT_VERIFIED",
                  title: `Payment Verified: ${o.order_code} (${formatInr(o.amount_inr)})`,
                  body: `Verified by ${getDisplayName(state.profile)} for ${o.customer_name}`,
                  metadata: { order_code: o.order_code, amount_inr: o.amount_inr },
                }).catch(() => {});
                toast(`Verified ${o.order_code} as PAID.`);
                await reloadAll();
              } catch (err) {
                toast(err.message);
              }
            });
            actions.appendChild(verifyBtn);
          }
          if (o.status === "VERIFIED_PAID") {
            const startBtn = el("button", "ws-btn ws-btn-ghost ws-btn-sm", "Start Delivery");
            startBtn.type = "button";
            startBtn.addEventListener("click", async () => {
              await updateOrderStatus(o.id, { status: "IN_PROGRESS" });
              toast("Order marked IN_PROGRESS.");
              await reloadAll();
            });
            actions.appendChild(startBtn);
          }
          if (o.status === "IN_PROGRESS") {
            const doneBtn = el("button", "ws-btn ws-btn-primary ws-btn-sm", "Mark Completed");
            doneBtn.type = "button";
            doneBtn.addEventListener("click", async () => {
              await updateOrderStatus(o.id, { status: "COMPLETED" });
              toast("Order marked COMPLETED.");
              await reloadAll();
            });
            actions.appendChild(doneBtn);
          }
          if (o.status !== "CANCELLED" && o.status !== "COMPLETED") {
            const cancelBtn = el("button", "ws-btn ws-btn-danger ws-btn-sm", "Cancel");
            cancelBtn.type = "button";
            cancelBtn.addEventListener("click", async () => {
              await updateOrderStatus(o.id, { status: "CANCELLED" });
              toast("Order cancelled.");
              await reloadAll();
            });
            actions.appendChild(cancelBtn);
          }
          card.appendChild(actions);
        }
        ordList.appendChild(card);
      });
    }
  }

  // Hydrate Admin Payment QR Form Preview
  if (state.paymentConfig) {
    const labelEl = document.getElementById("ws-qr-label");
    const instEl = document.getElementById("ws-qr-instructions");
    const actEl = document.getElementById("ws-qr-active");
    const prevEl = document.getElementById("ws-qr-admin-preview");
    if (labelEl && !labelEl.dataset.dirty) labelEl.value = state.paymentConfig.qr_label || labelEl.value;
    if (instEl && !instEl.dataset.dirty) instEl.value = state.paymentConfig.instructions || instEl.value;
    if (actEl) actEl.checked = Boolean(state.paymentConfig.is_active);
    const activeSrc = state.pendingQrImageData || state.paymentConfig.qr_image_data;
    if (prevEl && activeSrc) {
      prevEl.src = activeSrc;
      prevEl.hidden = false;
    }
  }
}

function buildHumanNoLinkOpener(p) {
  const name = p.business_name || "Team";
  const city = p.city ? ` (${p.city})` : "";
  const angle = String(p.pitch_angle || "").toLowerCase();
  if (angle.includes("ssl") || angle.includes("cert_has_expired") || angle.includes("not secure") || angle.includes("http")) {
    return `Namaste ${name}${city}, main Sakshi bol rahi hu (SYQORVA TECHNOLOGIES). Google par aapka business check kiya toh website par "Not Secure / SSL Error" aa raha hai jisse mobile customers khol nahi paa rahe. Kya main aapko iska screenshot bhej du?`;
  }
  if (angle.includes("enotfound") || angle.includes("dns") || angle.includes("offline") || angle.includes("failed")) {
    return `Namaste ${name}${city}, main Sakshi (SYQORVA TECHNOLOGIES). Aapki website ${p.website || ""} abhi browser mein open nahi ho rahi hai — customers wapas chale jaate hain. Kya main aapko screenshot aur 2-min fix bata du?`;
  }
  if (angle.includes("whatsapp") || angle.includes("wa.me")) {
    return `Namaste ${name}${city}, main Sakshi (SYQORVA TECHNOLOGIES). Maine aapki website dekhi — design achha hai, bas mobile par direct 1-tap WhatsApp enquiry button missing hai jisse leads miss ho rahi hain. Kya ek chhota demo screenshot bhej du?`;
  }
  return `Namaste ${name}${city}, main Sakshi bol rahi hu (SYQORVA TECHNOLOGIES, Orai). Google par aapka listing dekha — kya aap apne business ke liye direct WhatsApp enquiries laane wala fast mobile website/digital card sample dekhna chahenge?`;
}

function buildFollowUpMessage(p) {
  const name = p.business_name || "Sir/Ma'am";
  return `Namaste ${name}, main Sakshi (SYQORVA TECHNOLOGIES, Orai) se. Pichhla message shayad miss ho gaya — kya main aapko aapke business ka ek 2-minute WhatsApp enquiry demo dikha sakti hu? (No charges just to see)`;
}

function getMobileWhatsAppDigits(rawPhone) {
  const digits = String(rawPhone || "").replace(/\D+/g, "");
  if (!digits) return "";
  if (digits.startsWith("91") && digits.length === 12 && /^[6-9]/.test(digits.slice(2))) return digits;
  if (digits.length === 10 && /^[6-9]/.test(digits)) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith("0") && /^[6-9]/.test(digits.slice(1))) return `91${digits.slice(1)}`;
  return "";
}

function buildWaHref(digits, text) {
  return state.waSendMode === "web"
    ? `https://web.whatsapp.com/send?phone=${digits}&text=${encodeURIComponent(text)}`
    : `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

function renderProspects() {
  const list = document.getElementById("ws-prospects-list");
  if (!list) return;
  const q = (document.getElementById("ws-crm-search")?.value || "").trim().toLowerCase();
  const isFreshStatus = (st) => st === "Draft Ready" || st === "Researched";
  const filtered = state.prospects
    .filter((p) => {
      if (state.prospectFilter === "Fresh" && !isFreshStatus(p.outreach_status)) return false;
      if (state.prospectFilter === "Contacted" && p.outreach_status !== "Contacted") return false;
      if (state.prospectFilter === "High" && p.priority !== "High") return false;
      if (state.prospectFilter === "Email" && !p.public_email) return false;
      if (state.prospectFilter === "Orai" && !String(p.city || "").toLowerCase().includes("orai")) return false;
      if (!q) return true;
      return [p.business_name, p.category, p.city, p.public_email, p.public_phone, p.requirement]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(q);
    })
    .sort((a, b) => {
      const af = isFreshStatus(a.outreach_status) ? 0 : 1;
      const bf = isFreshStatus(b.outreach_status) ? 0 : 1;
      if (af !== bf) return af - bf;
      return String(b.created_at || "").localeCompare(String(a.created_at || ""));
    });

  const waModeSel = document.getElementById("ws-wa-send-mode");
  if (waModeSel && waModeSel.value !== state.waSendMode) {
    waModeSel.value = state.waSendMode;
  }

  const countEl = document.getElementById("ws-prospects-count");
  if (countEl) countEl.textContent = String(filtered.length);

  list.replaceChildren();
  if (!filtered.length) {
    list.appendChild(el("p", "ws-muted", "No matching prospects found."));
    return;
  }

  filtered.forEach((p) => {
    const card = el("div", "ws-list-item");
    const top = el("div", "ws-item-top");
    top.append(
      el("strong", "", `${p.business_name} (${p.city})`),
      el("span", p.priority === "High" ? "ws-badge is-ok" : "ws-badge", `${p.priority} • ${p.outreach_status} • ${formatInr(p.potential_inr)}`)
    );
    card.append(
      top,
      el("p", "ws-muted", `${p.category} • ${p.requirement}`),
      el("p", "ws-muted", [p.public_phone, p.public_email, p.website || `Source: ${p.source_url}`].filter(Boolean).join(" • "))
    );
    const fullPitch = buildOutreachPitch(p.personalized_pitch);
    const openerMsg = buildHumanNoLinkOpener(p);
    const followUpMsg = buildFollowUpMessage(p);
    card.appendChild(el("p", "ws-muted", `No-Link Opener #1: ${openerMsg}`));

    const actions = el("div", "ws-row-actions");
    const copyBtn = el("button", "ws-btn ws-btn-ghost ws-btn-sm", "Copy Full Pitch");
    copyBtn.type = "button";
    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(fullPitch);
        toast(`Copied full pitch (+91 9303323177) for ${p.business_name}`);
      } catch {
        toast("Copy manually from card text.");
      }
    });
    actions.appendChild(copyBtn);

    const autoMarkContacted = async () => {
      if (p.outreach_status === "Draft Ready" || p.outreach_status === "Researched") {
        try {
          await updateSalesProspect(p.id, { outreach_status: "Contacted" });
          await reloadAll();
        } catch {
          // Non-blocking status sync
        }
      }
    };

    if (p.public_email) {
      const mailA = el("a", "ws-btn ws-btn-ghost ws-btn-sm", "Email Draft");
      mailA.href = `mailto:${p.public_email}?subject=${encodeURIComponent(
        `Quick check on ${p.business_name} website — SYQORVA`
      )}&body=${encodeURIComponent(fullPitch)}`;
      mailA.addEventListener("click", autoMarkContacted);
      actions.appendChild(mailA);
    }

    const mobileDigits = getMobileWhatsAppDigits(p.public_phone);
    if (mobileDigits) {
      const waA = el("a", "ws-btn ws-btn-whatsapp ws-btn-sm", "WA #1 (No-Link)");
      waA.href = buildWaHref(mobileDigits, openerMsg);
      waA.target = "_blank";
      waA.rel = "noopener noreferrer";
      waA.addEventListener("click", autoMarkContacted);
      actions.appendChild(waA);

      const fuA = el("a", "ws-btn ws-btn-primary ws-btn-sm", "WA Follow-Up #2");
      fuA.href = buildWaHref(mobileDigits, followUpMsg);
      fuA.target = "_blank";
      fuA.rel = "noopener noreferrer";
      actions.appendChild(fuA);
    } else if (p.public_phone) {
      const callA = el("a", "ws-btn ws-btn-ghost ws-btn-sm", "Call Landline");
      callA.href = `tel:${String(p.public_phone).replace(/\s+/g, "")}`;
      actions.appendChild(callA);
    }

    const stSel = document.createElement("select");
    ["Researched", "Draft Ready", "Contacted", "Replied", "Interested", "Proposal Sent", "Won", "Lost"].forEach((s) => {
      const opt = document.createElement("option");
      opt.value = s;
      opt.textContent = s;
      if (p.outreach_status === s) opt.selected = true;
      stSel.appendChild(opt);
    });
    stSel.addEventListener("change", async () => {
      try {
        await updateSalesProspect(p.id, { outreach_status: stSel.value });
        toast(`${p.business_name} -> ${stSel.value}`);
        await reloadAll();
      } catch (err) {
        toast(err.message);
      }
    });
    actions.appendChild(stSel);
    card.appendChild(actions);
    list.appendChild(card);
  });
}

function buildNotificationItems(targetList) {
  if (!targetList) return;
  targetList.replaceChildren();
  if (!state.profile) {
    const emptyCard = el("div", "ws-list-item");
    emptyCard.append(
      el("strong", "", "Staff Sign-In Required for Live Alerts"),
      el("p", "ws-muted", "Sign in with your SYQORVA Admin / Staff account to view incoming quote enquiries, Paytm QR orders, and daily summaries.")
    );
    const loginBtn = el("button", "ws-btn ws-btn-ocean ws-btn-sm", "Sign In to View Alerts");
    loginBtn.type = "button";
    loginBtn.addEventListener("click", () => {
      const m = document.getElementById("ws-notif-modal");
      if (m) m.hidden = true;
      openAuthScreen();
    });
    emptyCard.appendChild(loginBtn);
    targetList.appendChild(emptyCard);
    return;
  }

  if (!state.notifications.length) {
    targetList.appendChild(el("p", "ws-muted", "No notifications logged yet."));
    return;
  }

  state.notifications.forEach((n) => {
    const card = el("div", "ws-list-item");
    const top = el("div", "ws-item-top");
    top.append(
      el("strong", "", `${n.event_type}: ${n.title}`),
      el("span", n.is_read ? "ws-badge" : "ws-badge is-ok", n.is_read ? "Read" : "New")
    );
    const when = n.created_at ? new Date(n.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "";
    card.append(top, el("p", "ws-muted", n.body || ""));
    if (when) card.append(el("small", "ws-muted", when));
    if (!n.is_read) {
      const markBtn = el("button", "ws-btn ws-btn-ghost ws-btn-sm", "Mark Read");
      markBtn.type = "button";
      markBtn.addEventListener("click", async () => {
        await markNotificationRead(n.id);
        await reloadAll();
      });
      card.appendChild(markBtn);
    }
    targetList.appendChild(card);
  });
}

function renderNotifications() {
  const unread = state.notifications.filter((n) => !n.is_read).length;
  const unreadEl = document.getElementById("ws-alert-unread");
  if (unreadEl) unreadEl.textContent = String(unread);
  const modalCountEl = document.getElementById("ws-notif-modal-count");
  if (modalCountEl) modalCountEl.textContent = String(unread);

  buildNotificationItems(document.getElementById("ws-alerts-list"));
  buildNotificationItems(document.getElementById("ws-notif-modal-list"));
}

/* --- Load All Live Workspace Data --- */
async function reloadAll() {
  let authFailed = false;
  const trackAuth = (fallback) => (err) => {
    if (err && (err.status === 401 || err.code === "SESSION_EXPIRED")) authFailed = true;
    return fallback;
  };
  const [profiles, attendance, leaves, groups, members, tasks, quotations, orders, prospects, notifications] =
    await Promise.all([
      fetchAllProfiles().catch(trackAuth([state.profile].filter(Boolean))),
      fetchAttendanceLogs().catch(trackAuth([])),
      fetchLeaveRequests().catch(trackAuth([])),
      fetchTeamGroups().catch(trackAuth([])),
      fetchTeamGroupMembers().catch(trackAuth([])),
      fetchTeamTasks().catch(trackAuth([])),
      fetchQuotations().catch(trackAuth([])),
      fetchOrders().catch(trackAuth([])),
      fetchSalesProspects().catch(trackAuth([])),
      fetchNotificationsLog().catch(trackAuth([])),
    ]);

  if (authFailed) {
    state.profile = null;
    state.isAdmin = false;
    updateHeaderIdentity();
    toast("Session expired — please sign in again to load CRM & Orders.");
    openAuthScreen();
    return;
  }

  let enquiries = [];
  let projects = [];
  let paymentConfig = null;
  if (state.isAdmin) {
    [enquiries, projects, paymentConfig] = await Promise.all([
      fetchEnquiries().catch(() => []),
      fetchProjects().catch(() => []),
      fetchPaymentConfig().catch(() => null),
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
  state.orders = orders || [];
  state.prospects = prospects || [];
  state.notifications = notifications || [];
  state.paymentConfig = paymentConfig;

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
  renderRevenueAndOrders();
  renderProspects();
  renderNotifications();
  updateHeaderIdentity();
  renderClientTracker();
  renderSupportHub();
}

function getTrackerItems() {
  const realItems = [];
  (state.projects || []).forEach((p) => {
    const pct = p.status === "Completed" ? 100 : p.status === "Testing" ? 80 : p.status === "In Progress" ? 55 : 25;
    realItems.push({
      id: `proj-${p.id}`,
      title: p.project_name || "Active Client Project",
      pct,
      statusText: `${p.status || "In Progress"} • Managed by SYQORVA`,
    });
  });
  (state.orders || []).forEach((o) => {
    const pct =
      o.status === "COMPLETED" ? 100 : o.status === "IN_PROGRESS" ? 80 : o.status === "VERIFIED_PAID" ? 55 : 25;
    realItems.push({
      id: `ord-${o.id}`,
      title: `${o.package_title || "Package Order"} (${o.order_code})`,
      pct,
      statusText: `Order Status: ${o.status || "PENDING"}`,
    });
  });
  if (!realItems.length) {
    realItems.push({
      id: "demo-ecommerce",
      title: "E-Commerce Platform",
      pct: 80,
      statusText: "In Final QA & Testing • Delivery in 2 Days",
    });
  }
  return realItems;
}

function renderClientTracker() {
  const sel = document.getElementById("ws-tracker-project-select");
  const titleEl = document.getElementById("ws-tracker-project-title");
  const donut = document.getElementById("ws-tracker-donut");
  const pctEl = document.getElementById("ws-tracker-pct");
  const statusEl = document.getElementById("ws-tracker-status-text");
  const msList = document.getElementById("ws-tracker-milestones");
  if (!sel || !donut || !msList) return;

  const items = getTrackerItems();
  const prevVal = sel.value;
  sel.replaceChildren();
  items.forEach((it) => {
    const opt = document.createElement("option");
    opt.value = it.id;
    opt.textContent = it.title;
    sel.appendChild(opt);
  });
  if (items.some((i) => i.id === prevVal)) sel.value = prevVal;

  const active = items.find((i) => i.id === sel.value) || items[0];
  if (titleEl) titleEl.textContent = active.title;
  donut.style.setProperty("--pct", String(active.pct));
  if (pctEl) pctEl.textContent = `${active.pct}%`;
  if (statusEl) statusEl.textContent = active.statusText;

  const milestones = [
    { name: "UI/UX Design & Prototyping", threshold: 25 },
    { name: "Core Mobile & Web Development", threshold: 55 },
    { name: `Quality Assurance & Bug Fixes (${active.pct}%)`, threshold: 80 },
    { name: "App Store & Cloud Launch", threshold: 100 },
  ];
  msList.replaceChildren();
  milestones.forEach((m, idx) => {
    const prevThreshold = idx === 0 ? 0 : milestones[idx - 1].threshold;
    const isDone = active.pct >= m.threshold && !(active.pct < 100 && m.threshold === active.pct && idx === 2);
    const isCurrent = !isDone && active.pct >= prevThreshold && active.pct <= m.threshold;
    const row = el("div", `ws-milestone${isDone ? " is-done" : isCurrent ? " is-current" : ""}`);
    const dot = el("span", "ws-ms-icon", isDone ? "\u2713" : "");
    const info = document.createElement("div");
    info.appendChild(el("strong", "", m.name));
    if (isCurrent) info.appendChild(el("small", "", "Active Stage"));
    row.append(dot, info);
    msList.appendChild(row);
  });
}

function renderSupportHub() {
  const list = document.getElementById("ws-support-leads-list");
  const authBtn = document.getElementById("ws-support-auth-action");
  const crmBtn = document.getElementById("ws-support-crm-jump");
  const isStaff = Boolean(state.profile && (state.profile.role === "admin" || state.profile.role === "employee"));
  if (authBtn) authBtn.textContent = isStaff ? "Open Workspace" : "Staff Login";
  if (crmBtn) crmBtn.hidden = !isStaff;
  if (!list) return;

  list.replaceChildren();
  if (!isStaff) {
    const c1 = el("div", "ws-list-item");
    c1.append(
      el("strong", "", "Fast Quote & Project Onboarding"),
      el("p", "ws-muted", "Tap 'Get Free Quote' on Home or message directly on WhatsApp (+91 9303323177) — reply in under 5 mins.")
    );
    list.appendChild(c1);
    return;
  }

  const combined = [
    ...(state.enquiries || []).slice(0, 2).map((e) => ({
      title: `${e.service_type || "Enquiry"} — ${e.name}`,
      badge: e.status || "In Review",
      sub: `${e.business_name || e.email || ""} • ${formatTime(e.created_at)}`,
    })),
    ...(state.prospects || []).filter((p) => p.outreach_status === "Draft Ready").slice(0, 2).map((p) => ({
      title: `${p.business_name} (${p.city})`,
      badge: "Ready",
      sub: `${p.category} • ${formatInr(p.potential_inr)}`,
    })),
  ];

  if (!combined.length) {
    list.appendChild(el("p", "ws-muted", "No recent enquiries yet — check Sales Prospects in CRM."));
    return;
  }

  combined.forEach((item) => {
    const row = el("div", "ws-list-item");
    const top = el("div", "ws-item-top");
    top.append(el("strong", "", item.title), el("span", "ws-badge is-ok", item.badge));
    row.append(top, el("p", "ws-muted", item.sub));
    list.appendChild(row);
  });
}

function updateHeaderIdentity() {
  const pill = document.getElementById("ws-top-punch-pill");
  const metaEl = document.getElementById("ws-user-meta");
  const chipLabel = document.getElementById("ws-header-chip-label");
  const chipIni = document.getElementById("ws-avatar-mini-initials");
  const bellDot = document.getElementById("ws-bell-dot");

  if (!state.profile) {
    if (metaEl) metaEl.textContent = "TECHNOLOGIES";
    if (chipLabel) chipLabel.textContent = "Sign In";
    if (chipIni) chipIni.textContent = "SY";
    if (pill) pill.hidden = true;
    if (bellDot) bellDot.hidden = true;
    return;
  }

  const displayName = getDisplayName(state.profile);
  const firstName = displayName.split(" ")[0] || displayName;
  if (metaEl) metaEl.textContent = `${displayName} • ${state.profile.role.toUpperCase()}`;
  const greetEl = document.getElementById("ws-greet-name");
  if (greetEl) greetEl.textContent = firstName;
  if (chipLabel) chipLabel.textContent = displayName;
  if (chipIni) chipIni.textContent = getInitials(displayName);
  if (pill) pill.hidden = false;
  if (bellDot) bellDot.hidden = state.notifications.filter((n) => !n.is_read).length === 0;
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
    updateHeaderIdentity();
    openAuthScreen();
    return;
  }

  try {
    const profile = await getCurrentProfile();
    if (!profile) {
      await signOut();
      updateHeaderIdentity();
      openAuthScreen();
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
    const todayEl = document.getElementById("ws-today-date");
    if (todayEl) {
      todayEl.textContent = new Date().toLocaleDateString(undefined, {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      });
    }

    authScreen.hidden = true;
    clientNotice.hidden = true;
    appShell.hidden = false;
    state.tabHistory = [];

    const hashTab = String(window.location.hash || "").replace(/^#/, "").split("-")[0];
    const validTabs = new Set(["services", "projects", "support", "dashboard", "attendance", "groups", "quotations", "users", "crm"]);
    const initialTab = validTabs.has(hashTab) ? hashTab : "services";
    setActiveTab(initialTab, { pushHistory: false });
    if (!isNativeAndroidApp()) {
      try {
        window.history.replaceState({ wsTab: initialTab }, "", `#${initialTab}`);
      } catch {
        // Ignore
      }
    }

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
      setAttPanel(btn.dataset.attPanel || "logs");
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

  // CRM Search, Panels, Prospects, Payment QR & Daily Summary
  document.getElementById("ws-crm-search")?.addEventListener("input", () => {
    renderCrm();
    renderRevenueAndOrders();
    renderProspects();
  });
  document.querySelectorAll("[data-lead-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.crmLeadFilter = btn.dataset.leadFilter || "All";
      document.querySelectorAll("[data-lead-filter]").forEach((b) =>
        b.classList.toggle("is-active", b === btn)
      );
      renderCrm();
    });
  });

  document.querySelectorAll("[data-crm-panel]").forEach((btn) => {
    btn.addEventListener("click", () => {
      setCrmPanel(btn.dataset.crmPanel || "leads");
    });
  });

  document.querySelectorAll("[data-prospect-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.prospectFilter = btn.dataset.prospectFilter || "All";
      document.querySelectorAll("[data-prospect-filter]").forEach((b) =>
        b.classList.toggle("is-active", b === btn)
      );
      renderProspects();
    });
  });

  document.getElementById("ws-wa-send-mode")?.addEventListener("change", (e) => {
    state.waSendMode = e.target.value === "web" ? "web" : "wa";
    localStorage.setItem("syqorva_wa_mode", state.waSendMode);
    renderProspects();
    toast(state.waSendMode === "web" ? "WhatsApp Web (PC) mode enabled for +91 9303323177" : "WhatsApp App mode enabled for +91 9303323177");
  });

  const BID_TEMPLATES = {
    bio: [
      "Need a fast, mobile-ready business website or custom lead CRM that actually brings enquiries — not a slow template?",
      "",
      "I am Sakshi Yadav, Founder of SYQORVA TECHNOLOGIES (Registered Indian IT MSME: UDYAM-UP-37-0038248). I build lightweight, high-converting websites, landing pages, and custom Supabase CRM portals.",
      "",
      "Live Client Work:",
      "- Prakash Engineering Group: https://prakash-engineering-pe-erp.vercel.app",
      "- White Lotus Engineering & Hydraulic Works: https://whitelotusengineeringandhydraulicwork.netlify.app/",
      "- SYQORVA Platform & Estimator: https://syqorva-technologies.vercel.app/",
    ].join("\n"),
    website: [
      "Hi [Client Name],",
      "",
      "I reviewed your brief and can build a fast, mobile-first business website/landing page within 48 hours with WhatsApp/email lead capture, clean SEO tags, and SSL cloud hosting.",
      "",
      "Live client examples you can inspect right now:",
      "- Prakash Engineering Group: https://prakash-engineering-pe-erp.vercel.app",
      "- White Lotus Engineering & Hydraulic Works: https://whitelotusengineeringandhydraulicwork.netlify.app/",
      "",
      "Fixed-price launch packages start at $45 USD (Rs.2,500 INR). Share your business details or site link and I can share a live preview within 24 hours.",
      "",
      "Best regards,",
      "Sakshi Yadav — SYQORVA TECHNOLOGIES",
      "https://syqorva-technologies.vercel.app/offer/",
    ].join("\n"),
    crm: [
      "Hi [Client Name],",
      "",
      "I saw your requirement for a website + custom CRM / lead tracking system. We built and deployed a live production portal with role-based Admin CRM & Client Portal, automated enquiry capture, quotations, and status tracking.",
      "",
      "Live demo platform: https://syqorva-technologies.vercel.app/",
      "",
      "I can deliver your responsive site + PostgreSQL/Supabase CRM + quotation workflow in 3-5 days. Happy to discuss your exact fields in chat!",
      "",
      "Best regards,",
      "Sakshi Yadav — SYQORVA TECHNOLOGIES",
    ].join("\n"),
  };

  document.querySelectorAll("[data-copy-bid]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const text = BID_TEMPLATES[btn.dataset.copyBid] || "";
      if (!text) return;
      try {
        await navigator.clipboard.writeText(text);
        toast("Copied Upwork/Freelance template!");
      } catch {
        toast("Could not copy automatically — see FREELANCING_UPWORK_KIT.md.");
      }
    });
  });

  document.getElementById("ws-qr-file-input")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      let dataUrl = "";
      if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
        toast("Converting Paytm PDF to crisp QR image...");
        const pdfjsLib = await import("https://cdn.jsdelivr.net/npm/pdfjs-dist@4.8.69/build/pdf.min.mjs");
        pdfjsLib.GlobalWorkerOptions.workerSrc =
          "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.8.69/build/pdf.worker.min.mjs";
        const buf = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
        const page = await pdf.getPage(1);
        const viewport = page.getViewport({ scale: 2.0 });
        const canvas = document.createElement("canvas");
        canvas.width = Math.min(1200, viewport.width);
        canvas.height = Math.min(1600, viewport.height);
        const ctx = canvas.getContext("2d");
        await page.render({ canvasContext: ctx, viewport }).promise;
        dataUrl = canvas.toDataURL("image/png");
      } else {
        const imgUrl = URL.createObjectURL(file);
        const img = await new Promise((resolve, reject) => {
          const i = new Image();
          i.onload = () => resolve(i);
          i.onerror = reject;
          i.src = imgUrl;
        });
        const maxSide = 900;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(imgUrl);
        dataUrl = canvas.toDataURL("image/png");
      }
      state.pendingQrImageData = dataUrl;
      const prevEl = document.getElementById("ws-qr-admin-preview");
      if (prevEl) {
        prevEl.src = dataUrl;
        prevEl.hidden = false;
      }
      toast("QR rendered! Click Save Paytm QR to Checkout.");
    } catch (err) {
      toast(`Could not render QR file: ${err.message}`);
    }
  });

  document.getElementById("ws-qr-config-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!state.isAdmin) return;
    const qrData = state.pendingQrImageData || state.paymentConfig?.qr_image_data;
    if (!qrData) {
      toast("Select your Paytm UPI QR PDF or PNG/JPG file first.");
      return;
    }
    try {
      await savePaymentConfig({
        qr_image_data: qrData,
        qr_label: document.getElementById("ws-qr-label").value.trim() || "SYQORVA TECHNOLOGIES • Paytm Business UPI",
        instructions: document.getElementById("ws-qr-instructions").value.trim(),
        is_active: Boolean(document.getElementById("ws-qr-active").checked),
        updated_by: state.profile.id,
      });
      state.pendingQrImageData = "";
      toast("Paytm UPI QR saved cleanly to secure checkout!");
      await reloadAll();
    } catch (err) {
      toast(err.message);
    }
  });

  document.getElementById("ws-daily-summary-btn")?.addEventListener("click", async () => {
    const verified = state.orders
      .filter((o) => ["VERIFIED_PAID", "IN_PROGRESS", "COMPLETED"].includes(o.status))
      .reduce((s, o) => s + Number(o.amount_inr || 0), 0);
    const pendingUtr = state.orders.filter((o) => o.status === "PENDING_VERIFICATION").length;
    const summaryText = `Verified Revenue: ${formatInr(verified)} | Orders: ${state.orders.length} (Pending UTR check: ${pendingUtr}) | Enquiries: ${state.enquiries.length} | Researched Prospects: ${state.prospects.length}`;
    try {
      await createNotificationEntry({
        event_type: "DAILY_SUMMARY",
        title: `Daily Business Summary (${todayIso()})`,
        body: summaryText,
        metadata: { verified_revenue_inr: verified, orders: state.orders.length, enquiries: state.enquiries.length },
      });
      toast("Daily business summary logged!");
      await reloadAll();
    } catch (err) {
      toast(err.message);
    }
  });

  await enterAppIfSignedIn();

  // Guest / Client / Support App Listeners (Screens 1-4)
  document.getElementById("ws-explore-guest-btn")?.addEventListener("click", () => enterGuestApp("services"));
  document.getElementById("ws-client-continue-app")?.addEventListener("click", () => enterGuestApp("services"));
  document.getElementById("ws-bell-btn")?.addEventListener("click", async () => {
    const modal = document.getElementById("ws-notif-modal");
    renderNotifications();
    if (modal) modal.hidden = false;
    if (state.profile) {
      try {
        await reloadAll();
      } catch {
        // Keep cached alerts visible if offline
      }
    }
  });
  document.getElementById("ws-close-notif-modal")?.addEventListener("click", () => {
    const m = document.getElementById("ws-notif-modal");
    if (m) m.hidden = true;
  });
  document.getElementById("ws-notif-modal")?.addEventListener("click", (e) => {
    if (e.target && e.target.id === "ws-notif-modal") {
      e.target.hidden = true;
    }
  });
  document.getElementById("ws-notif-refresh-btn")?.addEventListener("click", async () => {
    if (!state.profile) {
      const m = document.getElementById("ws-notif-modal");
      if (m) m.hidden = true;
      openAuthScreen();
      return;
    }
    await reloadAll();
    toast("Notifications refreshed.");
  });
  document.getElementById("ws-notif-open-crm-btn")?.addEventListener("click", () => {
    const m = document.getElementById("ws-notif-modal");
    if (m) m.hidden = true;
    setActiveTab("crm");
    setCrmPanel("alerts");
  });

  // Core Services Selection -> Open Service Details Modal + Get Free Quote Modal
  const SERVICE_DETAILS = {
    "48-Hr Websites": {
      badge: "Fast Delivery • 48 Hours",
      subtitle: "Starting ₹2,500 • Live Mobile-Responsive Website",
      desc: "High-converting business website or landing page launched in 48 hours with WhatsApp lead capture, Google-ready SEO, and free cloud hosting setup.",
      features: [
        "Mobile-first responsive design (5 sections / pages)",
        "Direct WhatsApp button (+91) & lead enquiry form",
        "Google SEO meta tags, fast load & SSL cloud hosting",
        "UPI QR / payment inquiry & Google Business alignment",
      ],
    },
    "Mobile Apps": {
      badge: "Android APK & PWA",
      subtitle: "Starting ₹5,000+ • Live Cloud Sync & Installable App",
      desc: "Custom Android & PWA business app for client portals, staff attendance, quotations, billing, and real-time Supabase database sync.",
      features: [
        "Custom Android APK + mobile-ready Progressive Web App",
        "Live data sync without needing constant Play Store updates",
        "Customer login, role-based access & digital ID / portal",
        "Push alerts, WhatsApp integration & PDF invoice export",
      ],
    },
    "Custom CRM": {
      badge: "Leads, Orders & Billing",
      subtitle: "Starting ₹5,000 • Complete Business Control Panel",
      desc: "All-in-one CRM built for Indian SMEs to manage incoming enquiries, prospects, team tasks, branded quotations PDF, and Paytm UPI order tracking.",
      features: [
        "Lead pipeline with WhatsApp 1-click follow-up templates",
        "Branded Quotation & Invoice PDF generator",
        "Team groups, employee attendance & digital ID cards",
        "Order & manual Paytm UPI UTR verification dashboard",
      ],
    },
    "AI Tools": {
      badge: "Smart Business Automation",
      subtitle: "Starting ₹1,250+ • Daily Lead & Workflow Automation",
      desc: "Practical AI chatbots, automated lead research lists, daily reporting tools, and WhatsApp/email workflow automation built with zero recurring bloat.",
      features: [
        "Custom AI assistant / customer FAQ reply bot",
        "Automated daily prospect & lead discovery pipelines",
        "WhatsApp message generators & quote drafting helpers",
        "Scheduled notifications & business summary reports",
      ],
    },
  };

  let selectedServiceName = "48-Hr Websites (Rs.2,500)";
  function openServiceDetailModal(serviceName, servicePrice) {
    const info = SERVICE_DETAILS[serviceName] || SERVICE_DETAILS["48-Hr Websites"];
    const modal = document.getElementById("ws-service-detail-modal");
    const badgeEl = document.getElementById("ws-sd-badge");
    const titleEl = document.getElementById("ws-sd-title");
    const subEl = document.getElementById("ws-sd-subtitle");
    const descEl = document.getElementById("ws-sd-desc");
    const featEl = document.getElementById("ws-sd-features");
    const waBtn = document.getElementById("ws-sd-wa-btn");

    if (badgeEl) badgeEl.textContent = info.badge;
    if (titleEl) titleEl.textContent = serviceName;
    if (subEl) subEl.textContent = info.subtitle || `${servicePrice || ""}`;
    if (descEl) descEl.textContent = info.desc;
    if (featEl) {
      featEl.replaceChildren(...info.features.map((f) => el("li", "", f)));
    }
    if (waBtn) {
      waBtn.href = `https://wa.me/919303323177?text=${encodeURIComponent(
        `Hello SYQORVA TECHNOLOGIES, I want details & pricing for: ${serviceName} (${info.subtitle}).`
      )}`;
    }
    if (modal) modal.hidden = false;
  }

  document.querySelectorAll("[data-service-pkg]").forEach((card) => {
    card.addEventListener("click", () => {
      document.querySelectorAll("[data-service-pkg]").forEach((c) => c.classList.remove("is-selected"));
      card.classList.add("is-selected");
      const sName = card.dataset.serviceName || "48-Hr Websites";
      const sPrice = card.dataset.servicePrice || "Rs.2,500";
      selectedServiceName = `${sName} (${sPrice})`;
      const fqSel = document.getElementById("ws-fq-service");
      if (fqSel) {
        const match = [...fqSel.options].find((o) =>
          o.value.toLowerCase().includes(String(sName).toLowerCase().split(" ")[0])
        );
        if (match) fqSel.value = match.value;
      }
      openServiceDetailModal(sName, sPrice);
    });
  });

  document.getElementById("ws-close-service-detail")?.addEventListener("click", () => {
    const m = document.getElementById("ws-service-detail-modal");
    if (m) m.hidden = true;
  });
  document.getElementById("ws-service-detail-modal")?.addEventListener("click", (e) => {
    if (e.target && e.target.id === "ws-service-detail-modal") {
      e.target.hidden = true;
    }
  });
  document.getElementById("ws-sd-quote-btn")?.addEventListener("click", () => {
    const sdModal = document.getElementById("ws-service-detail-modal");
    if (sdModal) sdModal.hidden = true;
    const fqModal = document.getElementById("ws-free-quote-modal");
    const fb = document.getElementById("ws-fq-feedback");
    if (fb) {
      fb.textContent = "";
      fb.classList.remove("is-ok");
    }
    if (fqModal) fqModal.hidden = false;
  });
  document.getElementById("ws-sd-packages-btn")?.addEventListener("click", () => {
    const sdModal = document.getElementById("ws-service-detail-modal");
    if (sdModal) sdModal.hidden = true;
    setActiveTab("packages");
  });

  document.getElementById("ws-open-quote-modal-btn")?.addEventListener("click", () => {
    const m = document.getElementById("ws-free-quote-modal");
    const fb = document.getElementById("ws-fq-feedback");
    if (fb) {
      fb.textContent = "";
      fb.classList.remove("is-ok");
    }
    if (m) m.hidden = false;
  });

  document.getElementById("ws-close-free-quote")?.addEventListener("click", () => {
    document.getElementById("ws-free-quote-modal").hidden = true;
  });

  document.getElementById("ws-free-quote-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fb = document.getElementById("ws-fq-feedback");
    if (fb) {
      fb.textContent = "Submitting...";
      fb.classList.remove("is-ok");
    }
    const fd = new FormData(e.target);
    const cleanName = String(fd.get("name") || "").trim();
    if (cleanName.length < 2) {
      if (fb) fb.textContent = "Please enter your full name (at least 2 characters).";
      return;
    }
    const chosenService = String(fd.get("projectType") || selectedServiceName).trim();
    const rawDetails = String(fd.get("details") || "").trim();
    const safeDetails = rawDetails.length >= 5 ? rawDetails : `${rawDetails || "Quote"} — ${chosenService}`;
    const payload = {
      name: cleanName,
      business_name: String(fd.get("businessName") || "").trim() || "Individual / Direct",
      email: String(fd.get("email") || "").trim(),
      phone: String(fd.get("phone") || "").trim(),
      service_type: chosenService,
      estimated_budget: "Starter / Custom Quote",
      details: safeDetails,
    };
    try {
      await insertEnquiry(payload);
      if (fb) {
        fb.classList.add("is-ok");
        fb.replaceChildren(
          document.createTextNode(`Quote request saved for ${payload.name}! `),
        );
        const waA = el("a", "", "Continue on WhatsApp (+91 9303323177)");
        waA.href = `https://wa.me/919303323177?text=${encodeURIComponent(
          `Hello SYQORVA TECHNOLOGIES,\nName: ${payload.name}\nBusiness: ${payload.business_name || "-"}\nPhone: ${payload.phone}\nService: ${payload.service_type}\nDetails: ${payload.details}`
        )}`;
        waA.target = "_blank";
        waA.rel = "noopener noreferrer";
        waA.style.fontWeight = "700";
        waA.style.textDecoration = "underline";
        waA.style.color = "#0077c8";
        fb.appendChild(waA);
      }
      e.target.reset();
      if (state.isAdmin) {
        await reloadAll().catch(() => {});
      }
    } catch (err) {
      if (fb) {
        fb.classList.remove("is-ok");
        fb.textContent = err.message || "Could not submit right now — message us on WhatsApp +91 9303323177.";
      }
    }
  });

  // Free Business Tools (QR Generator, Digital Card, WhatsApp Link)
  document.querySelectorAll("[data-open-free-tool]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const kind = btn.dataset.openFreeTool;
      const modal = document.getElementById("ws-free-tool-modal");
      const titleEl = document.getElementById("ws-ft-title");
      const bodyEl = document.getElementById("ws-ft-body");
      if (!modal || !titleEl || !bodyEl) return;
      bodyEl.replaceChildren();

      if (kind === "qr") {
        titleEl.textContent = "Free QR Code Generator";
        const inp = el("input", "ws-input");
        inp.placeholder = "Enter website URL, phone, or UPI text";
        inp.value = "https://syqorva-technologies.vercel.app/";
        const box = el("div", "ws-qr-box");
        const img = document.createElement("img");
        img.width = 180;
        img.height = 180;
        img.alt = "Generated QR Code";
        const updateQr = () => {
          img.src = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(inp.value.trim() || "https://syqorva-technologies.vercel.app/")}`;
        };
        updateQr();
        inp.addEventListener("input", updateQr);
        box.append(img, el("span", "ws-muted", "Long-press or right-click QR image to save"));
        bodyEl.append(inp, box);
      } else if (kind === "walink") {
        titleEl.textContent = "Free WhatsApp Link Maker";
        const num = el("input", "ws-input");
        num.placeholder = "Mobile number (e.g. 9303323177)";
        num.value = "9303323177";
        const msg = el("input", "ws-input");
        msg.placeholder = "Pre-filled greeting message";
        msg.value = "Hello! I would like to enquire about your services.";
        const out = el("input", "ws-input");
        out.readOnly = true;
        const copyBtn = el("button", "ws-btn ws-btn-ocean ws-btn-sm", "Copy WhatsApp Link");
        copyBtn.type = "button";
        const openA = el("a", "ws-btn ws-btn-whatsapp ws-btn-sm", "Test Link");
        openA.target = "_blank";
        openA.rel = "noopener noreferrer";
        const updateLink = () => {
          const digits = num.value.replace(/\D+/g, "");
          const norm = digits.length === 10 ? `91${digits}` : digits;
          const url = `https://wa.me/${norm}?text=${encodeURIComponent(msg.value.trim())}`;
          out.value = url;
          openA.href = url;
        };
        updateLink();
        num.addEventListener("input", updateLink);
        msg.addEventListener("input", updateLink);
        copyBtn.addEventListener("click", async () => {
          await navigator.clipboard.writeText(out.value).catch(() => null);
          toast("WhatsApp link copied!");
        });
        const row = el("div", "ws-row-actions");
        row.append(copyBtn, openA);
        bodyEl.append(num, msg, out, row);
      } else {
        titleEl.textContent = "Free Digital Business Card";
        const bName = el("input", "ws-input");
        bName.placeholder = "Your Name";
        bName.value = state.profile ? getDisplayName(state.profile) : "Sakshi Yadav";
        const bBiz = el("input", "ws-input");
        bBiz.placeholder = "Business Name";
        bBiz.value = "SYQORVA TECHNOLOGIES";
        const bPhone = el("input", "ws-input");
        bPhone.placeholder = "WhatsApp Number";
        bPhone.value = "+91 9303323177";
        const preview = el("div", "ws-section-box");
        const shareBtn = el("a", "ws-btn ws-btn-whatsapp ws-btn-sm", "Share Card on WhatsApp");
        shareBtn.target = "_blank";
        shareBtn.rel = "noopener noreferrer";
        const refreshCard = () => {
          preview.replaceChildren(
            el("strong", "", bBiz.value || "Your Business"),
            el("p", "ws-muted", `${bName.value} • Phone: ${bPhone.value}`),
            el("p", "ws-muted", "Verified Digital Card powered by SYQORVA TECHNOLOGIES")
          );
          shareBtn.href = `https://wa.me/?text=${encodeURIComponent(
            `*${bBiz.value}*\n${bName.value}\nCall / WhatsApp: ${bPhone.value}\nhttps://syqorva-technologies.vercel.app/`
          )}`;
        };
        refreshCard();
        [bName, bBiz, bPhone].forEach((i) => i.addEventListener("input", refreshCard));
        bodyEl.append(bName, bBiz, bPhone, preview, shareBtn);
      }
      modal.hidden = false;
    });
  });

  document.getElementById("ws-close-free-tool")?.addEventListener("click", () => {
    document.getElementById("ws-free-tool-modal").hidden = true;
  });

  // Client Project Tracker Select, Invoice PDF & Order Tracking
  document.getElementById("ws-tracker-project-select")?.addEventListener("change", renderClientTracker);

  document.getElementById("ws-tracker-pdf-btn")?.addEventListener("click", () => {
    if (state.quotations && state.quotations[0]) {
      openPrintableQuote(state.quotations[0]);
      return;
    }
    const sel = document.getElementById("ws-tracker-project-title")?.textContent || "Active Project";
    openPrintableQuote({
      quote_number: `SYQ-TRK-${todayIso().replace(/-/g, "")}`,
      issue_date: todayIso(),
      client_name: state.profile ? getDisplayName(state.profile) : "SYQORVA Client",
      company_name: "SYQORVA TECHNOLOGIES",
      status: "Milestone Summary",
      currency: "INR",
      items: [{ title: `${sel} — Milestone & Delivery Report`, qty: 1, rate: 2500 }],
      subtotal: 2500,
      tax_percent: 0,
      discount_amount: 0,
      total_amount: 2500,
      notes: "Generated from SYQORVA Client Portal Tracker • WhatsApp Support: +91 9303323177",
    });
  });

  document.getElementById("ws-track-order-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const out = document.getElementById("ws-track-order-result");
    const code = document.getElementById("ws-track-code").value.trim();
    const email = document.getElementById("ws-track-email").value.trim();
    if (out) out.textContent = "Checking order...";
    try {
      const ord = await getCheckoutOrder(code, email);
      if (!ord || (Array.isArray(ord) && !ord.length)) {
        if (out) out.textContent = "Order not found. Double-check your Order Code and Email.";
        return;
      }
      const row = Array.isArray(ord) ? ord[0] : ord;
      if (out) {
        out.textContent = `${row.package_title || "Order"} (${row.order_code}) — Status: ${row.status} • Amount: ${formatInr(row.amount_inr)}`;
      }
    } catch (err) {
      if (out) out.textContent = err.message;
    }
  });

  // Profile & Support Hub Actions
  document.getElementById("ws-support-crm-jump")?.addEventListener("click", () => {
    setActiveTab("crm");
    setCrmPanel("prospects");
  });
  document.getElementById("ws-support-auth-action")?.addEventListener("click", () => {
    setActiveTab("dashboard");
  });
  document.getElementById("ws-support-open-profile")?.addEventListener("click", openProfileModal);

  // In-app Starter Packages Back + Select Plan
  document.getElementById("ws-packages-back-btn")?.addEventListener("click", () => {
    setActiveTab("services");
  });
  document.querySelectorAll("[data-select-pkg]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const fqSel = document.getElementById("ws-fq-service");
      if (fqSel && btn.dataset.selectPkg) fqSel.value = btn.dataset.selectPkg;
      const m = document.getElementById("ws-free-quote-modal");
      const fb = document.getElementById("ws-fq-feedback");
      if (fb) {
        fb.textContent = "";
        fb.classList.remove("is-ok");
      }
      if (m) m.hidden = false;
    });
  });
});
