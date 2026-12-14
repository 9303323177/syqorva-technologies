/**
 * SYQORVA TECHNOLOGIES — Client Dashboard Controller (/client/dashboard/)
 * Enforces Supabase Auth and Row Level Security so clients only view their own projects.
 */

import { initSharedPageChrome } from "./shared-page.js?v=20261213b";
import {
  createSignedDownloadUrl,
  fetchProjectDetails,
  fetchProjects,
  getCurrentProfile,
  getStoredSession,
  initBackendDetection,
  insertProjectUpdate,
  isSupabaseConfigured,
  signInWithEmail,
  signOut,
  signUpWithEmail,
} from "./supabase-client.js?v=20261213b";

function textEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  el.textContent = text ?? "";
  return el;
}

document.addEventListener("DOMContentLoaded", async () => {
  initSharedPageChrome();
  await initBackendDetection();

  const configNotice = document.getElementById("client-config-notice");
  const authCard = document.getElementById("client-auth-card");
  const tabLogin = document.getElementById("client-tab-login");
  const tabSignup = document.getElementById("client-tab-signup");
  const loginForm = document.getElementById("client-login-form");
  const signupForm = document.getElementById("client-signup-form");
  const authStatus = document.getElementById("client-auth-status");

  const workspace = document.getElementById("client-workspace");
  const userBadge = document.getElementById("client-user-badge");
  const signOutBtn = document.getElementById("client-signout-btn");
  const projectsContainer = document.getElementById("client-projects-container");

  if (configNotice) configNotice.hidden = isSupabaseConfigured();

  const switchTab = (mode) => {
    const isLogin = mode === "login";
    if (loginForm) loginForm.hidden = !isLogin;
    if (signupForm) signupForm.hidden = isLogin;
    if (tabLogin) tabLogin.classList.toggle("is-active", isLogin);
    if (tabSignup) tabSignup.classList.toggle("is-active", !isLogin);
    if (authStatus) authStatus.textContent = "";
  };

  if (tabLogin) tabLogin.addEventListener("click", () => switchTab("login"));
  if (tabSignup) tabSignup.addEventListener("click", () => switchTab("signup"));

  async function refreshClientDashboard() {
    if (!isSupabaseConfigured() || !getStoredSession()) {
      if (authCard) authCard.hidden = false;
      if (workspace) workspace.hidden = true;
      return;
    }

    try {
      const profile = await getCurrentProfile();
      const displayName = (profile && profile.full_name) || getStoredSession().user?.email || "Client";
      if (userBadge) userBadge.textContent = `Welcome, ${displayName}`;
      if (authCard) authCard.hidden = true;
      if (workspace) workspace.hidden = false;

      const projects = await fetchProjects();
      if (!projectsContainer) return;
      projectsContainer.replaceChildren();

      if (!projects.length) {
        projectsContainer.appendChild(
          textEl("p", "portal-empty", "No projects are assigned to your account yet.")
        );
        return;
      }

      for (const proj of projects) {
        const details = await fetchProjectDetails(proj.id);

        const card = document.createElement("article");
        card.className = "glass-card admin-panel-box";

        const head = document.createElement("div");
        head.className = "portal-item-head";
        head.appendChild(textEl("h2", "", proj.project_name));
        head.appendChild(textEl("span", "portal-badge", `${proj.status} (${proj.progress_percent}%)`));
        card.appendChild(head);

        card.appendChild(
          textEl(
            "p",
            "portal-item-meta",
            `Code: ${proj.project_code || "Pending"} • Service: ${proj.service_category} • Expected Delivery: ${proj.expected_delivery_date || "TBD"}`
          )
        );

        const progBar = document.createElement("progress");
        progBar.max = 100;
        progBar.value = Number(proj.progress_percent || 0);
        progBar.className = "client-progress-bar";
        card.appendChild(progBar);

        // Milestones
        card.appendChild(textEl("h3", "case-study-subheading", "Milestones"));
        const msList = document.createElement("ul");
        msList.className = "service-items";
        if (!details.milestones.length) {
          msList.appendChild(textEl("li", "", "Milestones will appear once added by the team."));
        } else {
          details.milestones.forEach((m) => {
            msList.appendChild(
              textEl("li", "", `${m.is_completed ? "[Done] " : ""}${m.title}${m.due_date ? " (" + m.due_date + ")" : ""}`)
            );
          });
        }
        card.appendChild(msList);

        // Documents (signed download URLs from private storage)
        card.appendChild(textEl("h3", "case-study-subheading", "Shared Documents"));
        const docWrap = document.createElement("div");
        docWrap.className = "portal-list";
        if (!details.documents.length) {
          docWrap.appendChild(textEl("p", "portal-empty", "No shared documents yet."));
        } else {
          details.documents.forEach((doc) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "btn-preview";
            btn.textContent = `Download ${doc.file_name}`;
            btn.addEventListener("click", async () => {
              const url = await createSignedDownloadUrl("project-documents", doc.storage_path);
              if (url) window.open(url, "_blank", "noopener,noreferrer");
            });
            docWrap.appendChild(btn);
          });
        }
        card.appendChild(docWrap);

        // Updates & Client Messages
        card.appendChild(textEl("h3", "case-study-subheading", "Updates & Messages"));
        const updList = document.createElement("div");
        updList.className = "portal-list";
        if (!details.updates.length) {
          updList.appendChild(textEl("p", "portal-empty", "No project updates yet."));
        } else {
          details.updates.forEach((u) => {
            updList.appendChild(
              textEl("p", "portal-item-note", `[${u.author_role.toUpperCase()}] ${u.author_name}: ${u.message}`)
            );
          });
        }
        card.appendChild(updList);

        const msgForm = document.createElement("form");
        msgForm.className = "admin-inline-controls";
        const msgInput = document.createElement("input");
        msgInput.type = "text";
        msgInput.placeholder = "Submit a requirement or project message...";
        msgInput.required = true;
        const msgBtn = document.createElement("button");
        msgBtn.type = "submit";
        msgBtn.className = "btn-3d btn-visit";
        msgBtn.textContent = "Send Message";
        msgForm.append(msgInput, msgBtn);

        msgForm.addEventListener("submit", async (e) => {
          e.preventDefault();
          if (!msgInput.value.trim()) return;
          await insertProjectUpdate({
            project_id: proj.id,
            author_role: "client",
            author_name: displayName,
            message: msgInput.value.trim(),
            is_client_visible: true,
          });
          msgInput.value = "";
          refreshClientDashboard();
        });
        card.appendChild(msgForm);

        projectsContainer.appendChild(card);
      }
    } catch (err) {
      if (authStatus) authStatus.textContent = err.message;
    }
  }

  loginForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!isSupabaseConfigured()) {
      const email = String(new FormData(loginForm).get("email") || "").trim();
      authStatus.textContent =
        "Cloud portal sign-in is currently activating. Contact +91 9303323177 on WhatsApp or sakshiydv788@gmail.com for instant project updates.";
      if (email) {
        window.open(
          `https://wa.me/919303323177?text=${encodeURIComponent(`Hello SYQORVA TECHNOLOGIES, I want Client Portal access for ${email}.`)}`,
          "_blank",
          "noopener,noreferrer"
        );
      }
      return;
    }
    const d = new FormData(loginForm);
    try {
      await signInWithEmail(String(d.get("email") || "").trim(), String(d.get("password") || ""));
      loginForm.reset();
      await refreshClientDashboard();
    } catch (err) {
      authStatus.textContent = err.message;
    }
  });

  signupForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!isSupabaseConfigured()) {
      const d = new FormData(signupForm);
      const name = String(d.get("fullName") || "").trim();
      const company = String(d.get("companyName") || "").trim();
      const email = String(d.get("email") || "").trim();
      authStatus.textContent =
        "Client registration received! Opening WhatsApp to finalize your Client Portal account directly with SYQORVA TECHNOLOGIES.";
      window.open(
        `https://wa.me/919303323177?text=${encodeURIComponent(`Hello SYQORVA TECHNOLOGIES, please create my Client Portal account.\nName: ${name}\nCompany: ${company}\nEmail: ${email}`)}`,
        "_blank",
        "noopener,noreferrer"
      );
      return;
    }
    const d = new FormData(signupForm);
    try {
      await signUpWithEmail(
        String(d.get("email") || "").trim(),
        String(d.get("password") || ""),
        {
          full_name: String(d.get("fullName") || "").trim(),
          company_name: String(d.get("companyName") || "").trim(),
        }
      );
      signupForm.reset();
      authStatus.textContent = "Client account created. Check your email or sign in.";
      await refreshClientDashboard();
    } catch (err) {
      authStatus.textContent = err.message;
    }
  });

  signOutBtn?.addEventListener("click", async () => {
    await signOut();
    await refreshClientDashboard();
  });

  refreshClientDashboard();
});
