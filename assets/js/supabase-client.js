/**
 * SYQORVA TECHNOLOGIES — Full Supabase REST, Auth & Private Storage Client
 * Supports all 14+ tables, role verification, and private resume/document uploads.
 */

import { APP_CONFIG } from "./config.js?v=20261213b";

const SESSION_STORAGE_KEY = "syqorva_supabase_session";

let localBackendAvailable = false;
let backendDetectionPromise = null;

function hasCloudConfig() {
  return Boolean(
    (APP_CONFIG.SUPABASE_URL || "").trim() &&
      (APP_CONFIG.SUPABASE_ANON_KEY || "").trim()
  );
}

export async function initBackendDetection() {
  if (hasCloudConfig()) return true;
  if (backendDetectionPromise) return backendDetectionPromise;

  backendDetectionPromise = fetch("/api/health", { cache: "no-store" })
    .then(async (res) => {
      if (!res.ok) return false;
      const data = await res.json();
      localBackendAvailable = Boolean(data && data.localBackend);
      return localBackendAvailable;
    })
    .catch(() => {
      localBackendAvailable = false;
      return false;
    });

  return backendDetectionPromise;
}

function getBaseUrl() {
  if (hasCloudConfig()) {
    return (APP_CONFIG.SUPABASE_URL || "").trim().replace(/\/+$/, "");
  }
  return localBackendAvailable ? window.location.origin : "";
}

function getAnonKey() {
  if (hasCloudConfig()) {
    return (APP_CONFIG.SUPABASE_ANON_KEY || "").trim();
  }
  return localBackendAvailable ? "local-anon" : "";
}

export function isSupabaseConfigured() {
  return Boolean(getBaseUrl() && getAnonKey());
}

let refreshInFlight = null;

function readRawStoredSession() {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.access_token) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function getStoredSession() {
  const parsed = readRawStoredSession();
  if (!parsed) return null;
  if (parsed.expires_at && Date.now() > parsed.expires_at * 1000 && !parsed.refresh_token) {
    localStorage.removeItem(SESSION_STORAGE_KEY);
    return null;
  }
  return parsed;
}

function saveSession(session) {
  if (!session) {
    localStorage.removeItem(SESSION_STORAGE_KEY);
    return;
  }
  const expiresAt =
    session.expires_at ||
    Math.floor(Date.now() / 1000) + Number(session.expires_in || 3600);
  localStorage.setItem(
    SESSION_STORAGE_KEY,
    JSON.stringify({ ...session, expires_at: expiresAt })
  );
}

async function refreshStoredSession() {
  if (refreshInFlight) return refreshInFlight;
  const current = readRawStoredSession();
  if (!current || !current.refresh_token || !isSupabaseConfigured()) return null;

  refreshInFlight = fetch(`${getBaseUrl()}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: {
      apikey: getAnonKey(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ refresh_token: current.refresh_token }),
  })
    .then(async (res) => {
      if (!res.ok) {
        saveSession(null);
        return null;
      }
      const fresh = await res.json();
      if (fresh && fresh.access_token) {
        const nextExpires = Math.floor(Date.now() / 1000) + Number(fresh.expires_in || 3600);
        const merged = { ...fresh, expires_at: nextExpires };
        saveSession(merged);
        return merged;
      }
      return null;
    })
    .catch(() => null)
    .finally(() => {
      refreshInFlight = null;
    });

  return refreshInFlight;
}

async function sbFetch(path, options = {}) {
  if (!isSupabaseConfigured()) {
    throw new Error("SUPABASE_NOT_CONFIGURED");
  }

  let session = readRawStoredSession();
  if (options.useUserToken && session) {
    const expiresMs = Number(session.expires_at || 0) * 1000;
    if (expiresMs && Date.now() > expiresMs - 45_000) {
      session = await refreshStoredSession();
    }
  }

  if (options.useUserToken && (!session || !session.access_token)) {
    const err = new Error("Session expired — please sign in again.");
    err.status = 401;
    err.code = "SESSION_EXPIRED";
    throw err;
  }

  const token =
    options.useUserToken && session ? session.access_token : getAnonKey();

  const headers = {
    apikey: getAnonKey(),
    ...(token && !token.startsWith("sb_publishable_")
      ? { Authorization: `Bearer ${token}` }
      : {}),
    ...(options.isBinary ? {} : { "Content-Type": "application/json" }),
    ...(options.headers || {}),
  };

  let response = await fetch(`${getBaseUrl()}${path}`, {
    method: options.method || "GET",
    headers,
    body: options.isBinary
      ? options.body
      : options.body
        ? JSON.stringify(options.body)
        : undefined,
  });

  if (response.status === 401 && options.useUserToken) {
    const refreshed = await refreshStoredSession();
    if (refreshed && refreshed.access_token) {
      headers.Authorization = `Bearer ${refreshed.access_token}`;
      response = await fetch(`${getBaseUrl()}${path}`, {
        method: options.method || "GET",
        headers,
        body: options.isBinary
          ? options.body
          : options.body
            ? JSON.stringify(options.body)
            : undefined,
      });
    } else {
      saveSession(null);
    }
  }

  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (!response.ok) {
    const message =
      (data && (data.msg || data.message || data.error_description || data.error)) ||
      `Request failed (${response.status})`;
    const err = new Error(message);
    err.status = response.status;
    err.code = data && data.code;
    throw err;
  }

  return data;
}

/* --- Auth --- */
export async function signInWithEmail(email, password) {
  const data = await sbFetch("/auth/v1/token?grant_type=password", {
    method: "POST",
    body: { email, password },
  });
  saveSession(data);
  return data;
}

export async function signUpWithEmail(email, password, metadata = {}) {
  const data = await sbFetch("/auth/v1/signup", {
    method: "POST",
    body: { email, password, data: metadata },
  });
  if (data && data.access_token) saveSession(data);
  return data;
}

export async function signOut() {
  const session = getStoredSession();
  if (session && isSupabaseConfigured()) {
    try {
      await sbFetch("/auth/v1/logout", { method: "POST", useUserToken: true });
    } catch {
      // Ignore remote logout errors
    }
  }
  saveSession(null);
}

export async function updateOwnPassword(password) {
  return sbFetch("/auth/v1/user", {
    method: "POST",
    useUserToken: true,
    body: { password },
  });
}

export async function getCurrentProfile() {
  const session = getStoredSession();
  if (!session || !session.user) return null;
  const rows = await sbFetch(
    `/rest/v1/profiles?id=eq.${encodeURIComponent(session.user.id)}&select=*`,
    { useUserToken: true }
  );
  return Array.isArray(rows) && rows[0] ? rows[0] : null;
}

/* --- Public Read Endpoints --- */
export async function fetchPublishedServices() {
  return sbFetch("/rest/v1/services?select=*&order=sort_order.asc");
}

export async function fetchPortfolioProjects(includeUnpublished = false) {
  const query = includeUnpublished
    ? "/rest/v1/portfolio_projects?select=*&order=sort_order.asc"
    : "/rest/v1/portfolio_projects?is_published=eq.true&select=*&order=sort_order.asc";
  return sbFetch(query, { useUserToken: includeUnpublished });
}

export async function fetchPricingData() {
  const [settings, features] = await Promise.all([
    sbFetch("/rest/v1/pricing_settings?select=*"),
    sbFetch("/rest/v1/pricing_features?select=*&order=sort_order.asc"),
  ]);
  return { settings: settings || [], features: features || [] };
}

export async function fetchCareerOpenings(includeInactive = false) {
  const query = includeInactive
    ? "/rest/v1/career_openings?select=*&order=created_at.desc"
    : "/rest/v1/career_openings?is_active=eq.true&select=*&order=created_at.desc";
  return sbFetch(query, { useUserToken: includeInactive });
}

export async function fetchChatbotFaqs() {
  return sbFetch("/rest/v1/chatbot_faq?is_active=eq.true&select=*&order=sort_order.asc");
}

export async function fetchSiteSettings() {
  return sbFetch("/rest/v1/site_settings?select=*");
}

/* --- Public Write Endpoints --- */
export async function insertEnquiry(payload) {
  return sbFetch("/rest/v1/enquiries", {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: payload,
  });
}

export async function insertContactMessage(payload) {
  return sbFetch("/rest/v1/contact_messages", {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: payload,
  });
}

export async function insertNewsletterSubscriber(email, language = "en") {
  return sbFetch("/rest/v1/newsletter_subscribers", {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: { email, language },
  });
}

export async function uploadPrivateFile(bucket, path, file, useUserToken = false) {
  return sbFetch(`/storage/v1/object/${bucket}/${encodeURIComponent(path).replace(/%2F/g, "/")}`, {
    method: "POST",
    useUserToken,
    isBinary: true,
    headers: {
      "Content-Type": file.type || "application/octet-stream",
      "x-upsert": "true",
    },
    body: file,
  });
}

export async function createSignedDownloadUrl(bucket, path, expiresIn = 300) {
  const data = await sbFetch(
    `/storage/v1/object/sign/${bucket}/${encodeURIComponent(path).replace(/%2F/g, "/")}`,
    {
      method: "POST",
      useUserToken: true,
      body: { expiresIn },
    }
  );
  return data?.signedURL ? `${getBaseUrl()}/storage/v1${data.signedURL}` : null;
}

export async function insertCareerApplication(payload) {
  return sbFetch("/rest/v1/career_applications", {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: payload,
  });
}

/* --- Client & Admin Authenticated Endpoints --- */
export async function fetchProjects() {
  return sbFetch("/rest/v1/projects?select=*&order=updated_at.desc", {
    useUserToken: true,
  });
}

export async function fetchProjectDetails(projectId) {
  const id = encodeURIComponent(projectId);
  const [milestones, updates, documents] = await Promise.all([
    sbFetch(`/rest/v1/project_milestones?project_id=eq.${id}&order=sort_order.asc`, {
      useUserToken: true,
    }),
    sbFetch(`/rest/v1/project_updates?project_id=eq.${id}&order=created_at.desc`, {
      useUserToken: true,
    }),
    sbFetch(`/rest/v1/project_documents?project_id=eq.${id}&order=created_at.desc`, {
      useUserToken: true,
    }),
  ]);
  return { milestones, updates, documents };
}

export async function insertProjectUpdate(payload) {
  return sbFetch("/rest/v1/project_updates", {
    method: "POST",
    useUserToken: true,
    headers: { Prefer: "return=representation" },
    body: payload,
  });
}

export async function insertProjectMilestone(payload) {
  return sbFetch("/rest/v1/project_milestones", {
    method: "POST",
    useUserToken: true,
    headers: { Prefer: "return=representation" },
    body: payload,
  });
}

export async function insertProjectDocumentRecord(payload) {
  return sbFetch("/rest/v1/project_documents", {
    method: "POST",
    useUserToken: true,
    headers: { Prefer: "return=representation" },
    body: payload,
  });
}

export async function fetchAllProfiles() {
  return sbFetch("/rest/v1/profiles?select=*&order=created_at.desc", {
    useUserToken: true,
  });
}

export async function fetchEnquiries() {
  return sbFetch("/rest/v1/enquiries?select=*&order=created_at.desc", {
    useUserToken: true,
  });
}

export async function updateEnquiry(id, fields) {
  return sbFetch(`/rest/v1/enquiries?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH",
    useUserToken: true,
    headers: { Prefer: "return=representation" },
    body: fields,
  });
}

export async function upsertProject(project) {
  if (project.id) {
    return sbFetch(`/rest/v1/projects?id=eq.${encodeURIComponent(project.id)}`, {
      method: "PATCH",
      useUserToken: true,
      headers: { Prefer: "return=representation" },
      body: { ...project, updated_at: new Date().toISOString() },
    });
  }
  return sbFetch("/rest/v1/projects", {
    method: "POST",
    useUserToken: true,
    headers: { Prefer: "return=representation" },
    body: project,
  });
}

export async function fetchCareerApplications() {
  return sbFetch("/rest/v1/career_applications?select=*&order=created_at.desc", {
    useUserToken: true,
  });
}

export async function updateCareerApplication(id, fields) {
  return sbFetch(`/rest/v1/career_applications?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH",
    useUserToken: true,
    headers: { Prefer: "return=representation" },
    body: fields,
  });
}

export async function upsertCareerOpening(opening) {
  return sbFetch("/rest/v1/career_openings", {
    method: "POST",
    useUserToken: true,
    headers: { Prefer: "resolution=merge-duplicates,return=representation" },
    body: opening,
  });
}

export async function upsertPricingSetting(setting) {
  return sbFetch("/rest/v1/pricing_settings", {
    method: "POST",
    useUserToken: true,
    headers: { Prefer: "resolution=merge-duplicates,return=representation" },
    body: { ...setting, updated_at: new Date().toISOString() },
  });
}

export async function upsertPricingFeature(feature) {
  return sbFetch("/rest/v1/pricing_features", {
    method: "POST",
    useUserToken: true,
    headers: { Prefer: "resolution=merge-duplicates,return=representation" },
    body: feature,
  });
}

export async function upsertPortfolioProject(proj) {
  return sbFetch("/rest/v1/portfolio_projects", {
    method: "POST",
    useUserToken: true,
    headers: { Prefer: "resolution=merge-duplicates,return=representation" },
    body: proj,
  });
}

export async function upsertService(svc) {
  return sbFetch("/rest/v1/services", {
    method: "POST",
    useUserToken: true,
    headers: { Prefer: "resolution=merge-duplicates,return=representation" },
    body: svc,
  });
}

export async function upsertChatbotFaq(faq) {
  return sbFetch("/rest/v1/chatbot_faq", {
    method: "POST",
    useUserToken: true,
    headers: { Prefer: "resolution=merge-duplicates,return=representation" },
    body: faq,
  });
}

export async function upsertSiteSetting(key, value) {
  return sbFetch("/rest/v1/site_settings", {
    method: "POST",
    useUserToken: true,
    headers: { Prefer: "resolution=merge-duplicates,return=representation" },
    body: { key, value, updated_at: new Date().toISOString() },
  });
}

/* --- SYQORVA Business Workspace Endpoints --- */
export async function createUserAccountWithoutSession(email, password, metadata = {}) {
  return sbFetch("/auth/v1/signup", {
    method: "POST",
    body: { email, password, data: metadata },
  });
}

export async function updateProfileById(id, fields) {
  return sbFetch(`/rest/v1/profiles?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH",
    useUserToken: true,
    headers: { Prefer: "return=representation" },
    body: fields,
  });
}

export async function fetchAttendanceLogs(workDate = "") {
  const filter = workDate ? `&work_date=eq.${encodeURIComponent(workDate)}` : "";
  return sbFetch(`/rest/v1/attendance_logs?select=*${filter}&order=check_in_at.desc`, {
    useUserToken: true,
  });
}

export async function clockInAttendance(payload) {
  return sbFetch("/rest/v1/attendance_logs", {
    method: "POST",
    useUserToken: true,
    headers: { Prefer: "resolution=merge-duplicates,return=representation" },
    body: payload,
  });
}

export async function clockOutAttendance(id, fields) {
  return sbFetch(`/rest/v1/attendance_logs?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH",
    useUserToken: true,
    headers: { Prefer: "return=representation" },
    body: fields,
  });
}

export async function fetchLeaveRequests() {
  return sbFetch("/rest/v1/leave_requests?select=*&order=created_at.desc", {
    useUserToken: true,
  });
}

export async function submitLeaveRequest(payload) {
  return sbFetch("/rest/v1/leave_requests", {
    method: "POST",
    useUserToken: true,
    headers: { Prefer: "return=representation" },
    body: payload,
  });
}

export async function reviewLeaveRequest(id, fields) {
  return sbFetch(`/rest/v1/leave_requests?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH",
    useUserToken: true,
    headers: { Prefer: "return=representation" },
    body: fields,
  });
}

export async function fetchTeamGroups() {
  return sbFetch("/rest/v1/team_groups?select=*&order=created_at.asc", {
    useUserToken: true,
  });
}

export async function createTeamGroup(payload) {
  return sbFetch("/rest/v1/team_groups", {
    method: "POST",
    useUserToken: true,
    headers: { Prefer: "return=representation" },
    body: payload,
  });
}

export async function fetchTeamGroupMembers(groupId = "") {
  const filter = groupId ? `&group_id=eq.${encodeURIComponent(groupId)}` : "";
  return sbFetch(`/rest/v1/team_group_members?select=*${filter}&order=joined_at.asc`, {
    useUserToken: true,
  });
}

export async function addTeamGroupMember(payload) {
  return sbFetch("/rest/v1/team_group_members", {
    method: "POST",
    useUserToken: true,
    headers: { Prefer: "resolution=merge-duplicates,return=representation" },
    body: payload,
  });
}

export async function removeTeamGroupMember(id) {
  return sbFetch(`/rest/v1/team_group_members?id=eq.${encodeURIComponent(id)}`, {
    method: "DELETE",
    useUserToken: true,
  });
}

export async function fetchTeamTasks(groupId = "") {
  const filter = groupId ? `&group_id=eq.${encodeURIComponent(groupId)}` : "";
  return sbFetch(`/rest/v1/team_tasks?select=*${filter}&order=created_at.desc`, {
    useUserToken: true,
  });
}

export async function upsertTeamTask(task) {
  if (task.id) {
    return sbFetch(`/rest/v1/team_tasks?id=eq.${encodeURIComponent(task.id)}`, {
      method: "PATCH",
      useUserToken: true,
      headers: { Prefer: "return=representation" },
      body: task,
    });
  }
  return sbFetch("/rest/v1/team_tasks", {
    method: "POST",
    useUserToken: true,
    headers: { Prefer: "return=representation" },
    body: task,
  });
}

export async function fetchTeamMessages(groupId) {
  return sbFetch(
    `/rest/v1/team_messages?group_id=eq.${encodeURIComponent(groupId)}&select=*&order=created_at.asc`,
    { useUserToken: true }
  );
}

export async function postTeamMessage(payload) {
  return sbFetch("/rest/v1/team_messages", {
    method: "POST",
    useUserToken: true,
    headers: { Prefer: "return=representation" },
    body: payload,
  });
}

export async function fetchQuotations() {
  return sbFetch("/rest/v1/quotations?select=*&order=created_at.desc", {
    useUserToken: true,
  });
}

export async function upsertQuotation(quote) {
  if (quote.id) {
    return sbFetch(`/rest/v1/quotations?id=eq.${encodeURIComponent(quote.id)}`, {
      method: "PATCH",
      useUserToken: true,
      headers: { Prefer: "return=representation" },
      body: { ...quote, updated_at: new Date().toISOString() },
    });
  }
  return sbFetch("/rest/v1/quotations", {
    method: "POST",
    useUserToken: true,
    headers: { Prefer: "return=representation" },
    body: quote,
  });
}

export async function deleteQuotation(id) {
  return sbFetch(`/rest/v1/quotations?id=eq.${encodeURIComponent(id)}`, {
    method: "DELETE",
    useUserToken: true,
  });
}


/* --- Revenue Operations, Checkout, Paytm QR Config, Prospects & Notifications --- */
export async function createOrder(payload) {
  await sbFetch("/rest/v1/orders", {
    method: "POST",
    headers: { Prefer: "return=minimal" },
    body: {
      order_code: payload.order_code,
      customer_name: payload.customer_name,
      business_name: payload.business_name || null,
      customer_email: payload.customer_email,
      customer_phone: payload.customer_phone,
      package_slug: payload.package_slug,
      package_title: payload.package_title,
      amount_inr: payload.amount_inr,
      payment_method: "PAYTM_UPI_QR",
      payment_notes: payload.payment_notes || null,
      status: "PENDING_PAYMENT",
    },
  });
  return getCheckoutOrder(payload.order_code, payload.customer_email);
}

export async function getCheckoutOrder(orderCode, email) {
  return sbFetch("/rest/v1/rpc/get_checkout_order", {
    method: "POST",
    body: {
      p_order_code: orderCode,
      p_email: email,
    },
  });
}

export async function submitOrderUtr(orderCode, email, utr, note = "") {
  return sbFetch("/rest/v1/rpc/submit_order_utr", {
    method: "POST",
    body: {
      p_order_code: orderCode,
      p_email: email,
      p_utr: utr,
      p_note: note,
    },
  });
}

export async function fetchOrders() {
  return sbFetch("/rest/v1/orders?select=*&order=created_at.desc", {
    useUserToken: true,
  });
}

export async function updateOrderStatus(id, updates) {
  return sbFetch(`/rest/v1/orders?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH",
    useUserToken: true,
    headers: { Prefer: "return=representation" },
    body: updates,
  });
}

export async function fetchPaymentConfig() {
  const rows = await sbFetch("/rest/v1/store_payment_config?id=eq.default&select=*", {
    useUserToken: true,
  });
  return rows?.[0] || null;
}

export async function savePaymentConfig(payload) {
  return sbFetch("/rest/v1/store_payment_config", {
    method: "POST",
    useUserToken: true,
    headers: { Prefer: "resolution=merge-duplicates,return=representation" },
    body: {
      id: "default",
      ...payload,
      updated_at: new Date().toISOString(),
    },
  });
}

export async function fetchSalesProspects() {
  return sbFetch("/rest/v1/sales_prospects?select=*&order=priority.asc,potential_inr.desc", {
    useUserToken: true,
  });
}

export async function updateSalesProspect(id, updates) {
  return sbFetch(`/rest/v1/sales_prospects?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH",
    useUserToken: true,
    headers: { Prefer: "return=representation" },
    body: updates,
  });
}

export async function fetchNotificationsLog(limit = 50) {
  return sbFetch(
    `/rest/v1/notifications_log?select=*&order=created_at.desc&limit=${Number(limit) || 50}`,
    { useUserToken: true }
  );
}

export async function createNotificationEntry(entry) {
  return sbFetch("/rest/v1/notifications_log", {
    method: "POST",
    useUserToken: true,
    headers: { Prefer: "return=representation" },
    body: entry,
  });
}

export async function markNotificationRead(id) {
  return sbFetch(`/rest/v1/notifications_log?id=eq.${encodeURIComponent(id)}`, {
    method: "PATCH",
    useUserToken: true,
    body: { is_read: true },
  });
}
