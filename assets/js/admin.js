/**
 * SYQORVA TECHNOLOGIES — Admin Management Portal Controller (/admin/)
 * Strictly verifies Supabase authentication and server-side profiles.role === 'admin'.
 */

import { CALCULATOR_CONFIG, CAREER_CATEGORIES } from "./catalog-data.js?v=20261213b";
import { showToast } from "./features.js?v=20261213b";
import { initSharedPageChrome } from "./shared-page.js?v=20261213b";
import {
  createSignedDownloadUrl,
  fetchAllProfiles,
  fetchCareerApplications,
  fetchCareerOpenings,
  fetchChatbotFaqs,
  fetchEnquiries,
  fetchPortfolioProjects,
  fetchPricingData,
  fetchProjects,
  fetchPublishedServices,
  getCurrentProfile,
  getStoredSession,
  initBackendDetection,
  insertProjectDocumentRecord,
  insertProjectMilestone,
  insertProjectUpdate,
  isSupabaseConfigured,
  signInWithEmail,
  signOut,
  updateCareerApplication,
  updateEnquiry,
  updateOwnPassword,
  uploadPrivateFile,
  upsertCareerOpening,
  upsertChatbotFaq,
  upsertPortfolioProject,
  upsertPricingFeature,
  upsertPricingSetting,
  upsertProject,
  upsertService,
  upsertSiteSetting,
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

  const configNotice = document.getElementById("admin-config-notice");
  const authCard = document.getElementById("admin-auth-card");
  const authForm = document.getElementById("admin-login-form");
  const authStatus = document.getElementById("admin-auth-status");
  const workspace = document.getElementById("admin-workspace");
  const adminBadge = document.getElementById("admin-user-badge");
  const signOutBtn = document.getElementById("admin-signout-btn");

  if (configNotice) configNotice.hidden = isSupabaseConfigured();

  // Tab switching
  const tabBtns = Array.from(document.querySelectorAll("[data-admin-tab]"));
  const tabPanels = Array.from(document.querySelectorAll("[data-admin-panel]"));
  tabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.adminTab;
      tabBtns.forEach((b) => b.classList.toggle("is-active", b === btn));
      tabPanels.forEach((p) => {
        p.hidden = p.dataset.adminPanel !== target;
      });
    });
  });

  async function refreshAdminData() {
    if (!isSupabaseConfigured() || !getStoredSession()) {
      if (authCard) authCard.hidden = false;
      if (workspace) workspace.hidden = true;
      return;
    }

    try {
      const profile = await getCurrentProfile();
      if (!profile || profile.role !== "admin") {
        if (authStatus) {
          authStatus.textContent =
            "Access denied: this account does not have server-side admin privileges.";
        }
        await signOut();
        if (authCard) authCard.hidden = false;
        if (workspace) workspace.hidden = true;
        return;
      }

      if (authCard) authCard.hidden = true;
      if (workspace) workspace.hidden = false;
      if (adminBadge) {
        adminBadge.textContent = `${profile.full_name || profile.email} (ADMIN)`;
      }

      const [
        enquiries,
        projects,
        profiles,
        services,
        portfolio,
        pricing,
        openings,
        applications,
        faqs,
      ] = await Promise.all([
        fetchEnquiries(),
        fetchProjects(),
        fetchAllProfiles(),
        fetchPublishedServices(),
        fetchPortfolioProjects(true),
        fetchPricingData(),
        fetchCareerOpenings(true),
        fetchCareerApplications(),
        fetchChatbotFaqs(),
      ]);

      // Overview Counts (live from DB, never hardcoded)
      document.getElementById("stat-total-enquiries").textContent = String(enquiries.length);
      document.getElementById("stat-new-enquiries").textContent = String(
        enquiries.filter((e) => e.status === "New").length
      );
      document.getElementById("stat-active-projects").textContent = String(
        projects.filter((p) => !p.is_completed && p.status !== "Completed").length
      );
      document.getElementById("stat-completed-projects").textContent = String(
        projects.filter((p) => p.is_completed || p.status === "Completed").length
      );
      document.getElementById("stat-pending-apps").textContent = String(
        applications.filter((a) => a.status === "New" || a.status === "Under Review").length
      );

      renderEnquiries(enquiries);
      renderProjects(projects);
      renderClients(profiles);
      renderServices(services);
      renderPortfolio(portfolio);
      renderPricing(pricing);
      renderCareers(openings, applications);
      renderFaqs(faqs);
      renderDeployStatus();
    } catch (err) {
      if (authStatus) authStatus.textContent = err.message;
    }
  }

  function renderEnquiries(enquiries) {
    const list = document.getElementById("admin-enquiries-list");
    if (!list) return;
    list.replaceChildren();
    if (!enquiries.length) {
      list.appendChild(textEl("p", "portal-empty", "No enquiries recorded yet."));
      return;
    }

    enquiries.forEach((eq) => {
      const card = document.createElement("div");
      card.className = "portal-item";
      const head = document.createElement("div");
      head.className = "portal-item-head";
      head.appendChild(textEl("strong", "", `${eq.name} — ${eq.business_name}`));
      head.appendChild(textEl("span", "portal-badge", eq.status));
      card.appendChild(head);

      card.appendChild(
        textEl(
          "p",
          "portal-item-meta",
          `${eq.service_type} • ${eq.email} ${eq.phone ? "• " + eq.phone : ""} • Budget: ${eq.estimated_budget || "Custom"}`
        )
      );
      card.appendChild(textEl("p", "portal-item-note", eq.details));

      const controls = document.createElement("div");
      controls.className = "admin-inline-controls";

      const statusSel = document.createElement("select");
      ["New", "Contacted", "Discussion", "Quotation Sent", "Approved", "Rejected"].forEach(
        (st) => {
          const opt = document.createElement("option");
          opt.value = st;
          opt.textContent = st;
          opt.selected = eq.status === st;
          statusSel.appendChild(opt);
        }
      );

      const noteInput = document.createElement("input");
      noteInput.type = "text";
      noteInput.placeholder = "Internal note";
      noteInput.value = eq.internal_notes || "";

      const codeInput = document.createElement("input");
      codeInput.type = "text";
      codeInput.placeholder = "Project ID (e.g. SYQ-001)";
      codeInput.value = eq.assigned_project_code || "";

      const saveBtn = document.createElement("button");
      saveBtn.type = "button";
      saveBtn.className = "btn-preview";
      saveBtn.textContent = "Save";
      saveBtn.addEventListener("click", async () => {
        await updateEnquiry(eq.id, {
          status: statusSel.value,
          internal_notes: noteInput.value.trim(),
          assigned_project_code: codeInput.value.trim(),
        });
        refreshAdminData();
      });

      const convertBtn = document.createElement("button");
      convertBtn.type = "button";
      convertBtn.className = "btn-3d btn-visit";
      convertBtn.textContent = "Convert to Project";
      convertBtn.addEventListener("click", async () => {
        await upsertProject({
          project_code: codeInput.value.trim() || `SYQ-${Date.now().toString().slice(-4)}`,
          client_email: eq.email,
          project_name: `${eq.business_name} (${eq.service_type})`,
          service_category: eq.service_type,
          status: "Discovery",
          progress_percent: 10,
        });
        await updateEnquiry(eq.id, { status: "Approved" });
        refreshAdminData();
      });

      controls.append(statusSel, noteInput, codeInput, saveBtn, convertBtn);
      card.appendChild(controls);
      list.appendChild(card);
    });
  }

  function renderProjects(projects) {
    const list = document.getElementById("admin-projects-list");
    if (!list) return;
    list.replaceChildren();
    if (!projects.length) {
      list.appendChild(textEl("p", "portal-empty", "No projects created yet."));
      return;
    }

    projects.forEach((p) => {
      const card = document.createElement("div");
      card.className = "portal-item";
      const head = document.createElement("div");
      head.className = "portal-item-head";
      head.appendChild(textEl("strong", "", `${p.project_name} ${p.project_code ? "(" + p.project_code + ")" : ""}`));
      head.appendChild(textEl("span", "portal-badge", `${p.status} (${p.progress_percent}%)`));
      card.appendChild(head);
      card.appendChild(
        textEl(
          "p",
          "portal-item-meta",
          `Client: ${p.client_email} • ${p.service_category} • Delivery: ${p.expected_delivery_date || "TBD"}`
        )
      );

      const controls = document.createElement("div");
      controls.className = "admin-inline-controls";

      const progInput = document.createElement("input");
      progInput.type = "number";
      progInput.min = "0";
      progInput.max = "100";
      progInput.value = String(p.progress_percent ?? 0);

      const statusSel = document.createElement("select");
      ["Discovery", "UI/UX Design", "Development", "Testing & QA", "Launched", "Maintenance", "Completed"].forEach(
        (st) => {
          const opt = document.createElement("option");
          opt.value = st;
          opt.textContent = st;
          opt.selected = p.status === st;
          statusSel.appendChild(opt);
        }
      );

      const updateInput = document.createElement("input");
      updateInput.type = "text";
      updateInput.placeholder = "Client-visible update";

      const milestoneInput = document.createElement("input");
      milestoneInput.type = "text";
      milestoneInput.placeholder = "New milestone title";

      const docInput = document.createElement("input");
      docInput.type = "file";

      const saveBtn = document.createElement("button");
      saveBtn.type = "button";
      saveBtn.className = "btn-3d btn-visit";
      saveBtn.textContent = "Update Project";
      saveBtn.addEventListener("click", async () => {
        const isComp = statusSel.value === "Completed" || Number(progInput.value) === 100;
        await upsertProject({
          id: p.id,
          status: statusSel.value,
          progress_percent: Number(progInput.value || 0),
          is_completed: isComp,
        });
        if (updateInput.value.trim()) {
          await insertProjectUpdate({
            project_id: p.id,
            author_role: "admin",
            author_name: "SYQORVA Team",
            message: updateInput.value.trim(),
            is_client_visible: true,
          });
        }
        if (milestoneInput.value.trim()) {
          await insertProjectMilestone({
            project_id: p.id,
            title: milestoneInput.value.trim(),
          });
        }
        if (docInput.files?.[0]) {
          const file = docInput.files[0];
          const path = `${p.id}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
          await uploadPrivateFile("project-documents", path, file, true);
          await insertProjectDocumentRecord({
            project_id: p.id,
            file_name: file.name,
            storage_path: path,
          });
        }
        refreshAdminData();
      });

      controls.append(statusSel, progInput, updateInput, milestoneInput, docInput, saveBtn);
      card.appendChild(controls);
      list.appendChild(card);
    });
  }

  function renderClients(profiles) {
    const list = document.getElementById("admin-clients-list");
    if (!list) return;
    list.replaceChildren();
    profiles.forEach((c) => {
      const card = document.createElement("div");
      card.className = "portal-item";
      card.appendChild(textEl("strong", "", `${c.full_name || "Unnamed"} (${c.role})`));
      card.appendChild(textEl("p", "portal-item-meta", `${c.email} ${c.company_name ? "• " + c.company_name : ""}`));
      list.appendChild(card);
    });
  }

  function renderServices(services) {
    const list = document.getElementById("admin-services-list");
    if (!list) return;
    list.replaceChildren();
    services.forEach((s) => {
      const card = document.createElement("div");
      card.className = "portal-item";
      card.appendChild(textEl("strong", "", `${s.title} (${s.slug})`));
      card.appendChild(textEl("p", "portal-item-meta", s.summary));
      list.appendChild(card);
    });
  }

  function renderPortfolio(items) {
    const list = document.getElementById("admin-portfolio-list");
    if (!list) return;
    list.replaceChildren();
    items.forEach((item) => {
      const card = document.createElement("div");
      card.className = "portal-item";
      const head = document.createElement("div");
      head.className = "portal-item-head";
      head.appendChild(textEl("strong", "", item.title));
      head.appendChild(textEl("span", "portal-badge", item.is_published ? "Published" : "Hidden"));
      card.appendChild(head);
      card.appendChild(textEl("p", "portal-item-meta", `${item.industry} • ${item.website_url || "URL Pending"}`));
      const toggleBtn = document.createElement("button");
      toggleBtn.type = "button";
      toggleBtn.className = "btn-preview";
      toggleBtn.textContent = item.is_published ? "Unpublish" : "Publish";
      toggleBtn.addEventListener("click", async () => {
        await upsertPortfolioProject({ ...item, is_published: !item.is_published });
        refreshAdminData();
      });
      card.appendChild(toggleBtn);
      list.appendChild(card);
    });
  }

  function renderPricing(pricing) {
    const typeSelect = document.getElementById("pricing-project-type");
    const featSelect = document.getElementById("pricing-feature-key");
    if (typeSelect && !typeSelect.options.length) {
      CALCULATOR_CONFIG.projectTypes.forEach((pt) => {
        const opt = document.createElement("option");
        opt.value = pt.label;
        opt.textContent = pt.label;
        typeSelect.appendChild(opt);
      });
    }
    if (featSelect && !featSelect.options.length) {
      [
        ...CALCULATOR_CONFIG.featureGroups.Website.map((x) => ({ ...x, g: "Website" })),
        ...CALCULATOR_CONFIG.featureGroups["Mobile Application"].map((x) => ({ ...x, g: "Mobile Application" })),
        ...CALCULATOR_CONFIG.featureGroups.Software.map((x) => ({ ...x, g: "Software" })),
        ...CALCULATOR_CONFIG.additionalRequirements.map((x) => ({ ...x, g: "Additional" })),
      ].forEach((f) => {
        const opt = document.createElement("option");
        opt.value = f.key;
        opt.dataset.group = f.g;
        opt.dataset.label = f.label;
        opt.textContent = `${f.g}: ${f.label}`;
        featSelect.appendChild(opt);
      });
    }

    const list = document.getElementById("admin-pricing-list");
    if (!list) return;
    list.replaceChildren();
    (pricing.settings || []).forEach((s) => {
      const card = document.createElement("div");
      card.className = "portal-item";
      card.appendChild(
        textEl(
          "strong",
          "",
          `${s.project_type}: ${s.is_configured ? "₹" + s.base_price : "Not Configured (Custom Quote)"}`
        )
      );
      card.appendChild(
        textEl(
          "p",
          "portal-item-meta",
          `Per page: ₹${s.per_page_price || 0} • Discount: ${s.discount_percent || 0}% • Maint: ₹${s.maintenance_charge || 0}${s.estimated_days ? " • Duration: " + s.estimated_days : ""}`
        )
      );
      const editBtn = textEl("button", "btn-preview", "Load into Form");
      editBtn.type = "button";
      editBtn.addEventListener("click", () => {
        const form = document.getElementById("admin-pricing-form");
        if (!form) return;
        form.projectType.value = s.project_type;
        form.basePrice.value = String(s.base_price || 0);
        form.perPagePrice.value = String(s.per_page_price || 0);
        form.discountPercent.value = String(s.discount_percent || 0);
        form.maintenanceCharge.value = String(s.maintenance_charge || 0);
        form.estimatedDays.value = s.estimated_days || "";
        form.scrollIntoView({ behavior: "smooth", block: "nearest" });
      });
      card.appendChild(editBtn);
      list.appendChild(card);
    });

    const activeFeatures = (pricing.features || []).filter((f) => f.is_active);
    if (activeFeatures.length) {
      const featCard = document.createElement("div");
      featCard.className = "portal-item";
      featCard.appendChild(textEl("strong", "", `Configured Feature Add-ons (${activeFeatures.length})`));
      activeFeatures.forEach((f) => {
        featCard.appendChild(
          textEl("p", "portal-item-meta", `${f.group_name} — ${f.label}: ₹${f.price}`)
        );
      });
      list.appendChild(featCard);
    }
  }

  async function renderDeployStatus() {
    const box = document.getElementById("admin-deploy-status");
    if (!box) return;
    box.replaceChildren();
    let health = null;
    try {
      const r = await fetch("/api/health");
      if (r.ok) health = await r.json();
    } catch {
      // static host without local Python health endpoint
    }

    const modeItem = document.createElement("div");
    modeItem.className = "portal-item";
    modeItem.appendChild(
      textEl(
        "strong",
        "",
        health
          ? `Local Python + SQLite Backend Active (${health.mode || "local-sqlite"})`
          : isSupabaseConfigured()
            ? "Cloud Supabase Backend Connected"
            : "Static Mode (Configure Supabase URL & Anon Key in assets/js/config.js)"
      )
    );
    modeItem.appendChild(
      textEl(
        "p",
        "portal-item-meta",
        health
          ? `SYQORVA AI Provider: ${health.aiConfigured ? "Live API Connected" : "Built-in Predefined FAQ Mode (set GEMINI_API_KEY or OPENAI_API_KEY on server for live LLM)"}`
          : "Deployment config files ready: vercel.json, netlify.toml, api/chat.js, .env.example, supabase/schema.sql"
      )
    );
    box.appendChild(modeItem);
  }

  function renderCareers(openings, applications) {
    const openSelect = document.getElementById("opening-title");
    if (openSelect && !openSelect.options.length) {
      CAREER_CATEGORIES.forEach((c) => {
        const opt = document.createElement("option");
        opt.value = c;
        opt.textContent = c;
        openSelect.appendChild(opt);
      });
    }

    const openList = document.getElementById("admin-openings-list");
    if (openList) {
      openList.replaceChildren();
      openings.forEach((o) => {
        const row = document.createElement("div");
        row.className = "portal-item";
        row.appendChild(textEl("strong", "", `${o.title} — ${o.is_active ? "Active" : "Inactive"}`));
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn-preview";
        btn.textContent = o.is_active ? "Deactivate" : "Activate";
        btn.addEventListener("click", async () => {
          await upsertCareerOpening({ ...o, is_active: !o.is_active });
          refreshAdminData();
        });
        row.appendChild(btn);
        openList.appendChild(row);
      });
    }

    const appList = document.getElementById("admin-applications-list");
    if (appList) {
      appList.replaceChildren();
      applications.forEach((a) => {
        const card = document.createElement("div");
        card.className = "portal-item";
        const head = document.createElement("div");
        head.className = "portal-item-head";
        head.appendChild(textEl("strong", "", `${a.applicant_name} — ${a.position_applied}`));
        head.appendChild(textEl("span", "portal-badge", a.status));
        card.appendChild(head);
        card.appendChild(
          textEl("p", "portal-item-meta", `${a.email} • ${a.phone} • ${a.location} • ${a.education}`)
        );
        card.appendChild(textEl("p", "portal-item-note", `Skills: ${a.skills} | ${a.cover_message}`));

        const controls = document.createElement("div");
        controls.className = "admin-inline-controls";
        const sel = document.createElement("select");
        ["New", "Under Review", "Shortlisted", "Interview", "Selected", "Rejected"].forEach(
          (st) => {
            const opt = document.createElement("option");
            opt.value = st;
            opt.textContent = st;
            opt.selected = a.status === st;
            sel.appendChild(opt);
          }
        );
        const note = document.createElement("input");
        note.type = "text";
        note.placeholder = "Internal note";
        note.value = a.internal_notes || "";
        const saveBtn = document.createElement("button");
        saveBtn.type = "button";
        saveBtn.className = "btn-preview";
        saveBtn.textContent = "Update";
        saveBtn.addEventListener("click", async () => {
          await updateCareerApplication(a.id, {
            status: sel.value,
            internal_notes: note.value.trim(),
          });
          refreshAdminData();
        });
        controls.append(sel, note, saveBtn);

        if (a.resume_path) {
          const dlBtn = document.createElement("button");
          dlBtn.type = "button";
          dlBtn.className = "btn-preview";
          dlBtn.textContent = "Download Resume";
          dlBtn.addEventListener("click", async () => {
            const url = await createSignedDownloadUrl("resumes", a.resume_path);
            if (url) window.open(url, "_blank", "noopener,noreferrer");
          });
          controls.appendChild(dlBtn);
        }

        card.appendChild(controls);
        appList.appendChild(card);
      });
    }
  }

  function renderFaqs(faqs) {
    const list = document.getElementById("admin-faq-list");
    if (!list) return;
    list.replaceChildren();
    faqs.forEach((f) => {
      const card = document.createElement("div");
      card.className = "portal-item";
      card.appendChild(textEl("strong", "", f.question));
      card.appendChild(textEl("p", "portal-item-note", f.answer));
      list.appendChild(card);
    });
  }

  // Form Event Handlers
  if (authForm) {
    authForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!isSupabaseConfigured()) {
        authStatus.textContent =
          "Configure SUPABASE_URL and SUPABASE_ANON_KEY in assets/js/config.js first.";
        return;
      }
      const data = new FormData(authForm);
      try {
        await signInWithEmail(
          String(data.get("email") || "").trim(),
          String(data.get("password") || "")
        );
        authForm.reset();
        await refreshAdminData();
      } catch (err) {
        authStatus.textContent = err.message;
      }
    });
  }

  if (signOutBtn) {
    signOutBtn.addEventListener("click", async () => {
      await signOut();
      await refreshAdminData();
    });
  }

  document.getElementById("admin-new-project-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    await upsertProject({
      project_code: String(d.get("projectCode") || "").trim(),
      project_name: String(d.get("projectName") || "").trim(),
      client_email: String(d.get("clientEmail") || "").trim(),
      service_category: String(d.get("serviceCategory") || "").trim(),
      expected_delivery_date: String(d.get("deliveryDate") || "") || null,
      status: "Discovery",
      progress_percent: 10,
    });
    e.target.reset();
    refreshAdminData();
  });

  document.getElementById("admin-pricing-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    await upsertPricingSetting({
      project_type: String(d.get("projectType")),
      base_price: Number(d.get("basePrice")),
      per_page_price: Number(d.get("perPagePrice") || 0),
      discount_percent: Number(d.get("discountPercent") || 0),
      maintenance_charge: Number(d.get("maintenanceCharge") || 0),
      estimated_days: String(d.get("estimatedDays") || "").trim(),
      is_configured: true,
    });
    const fb = document.getElementById("admin-pricing-feedback");
    if (fb) fb.textContent = `Saved pricing for ${d.get("projectType")}.`;
    showToast(`Saved pricing for ${d.get("projectType")}`, "success");
    refreshAdminData();
  });

  document.getElementById("admin-feature-price-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const sel = document.getElementById("pricing-feature-key");
    const opt = sel.options[sel.selectedIndex];
    const d = new FormData(e.target);
    await upsertPricingFeature({
      feature_key: sel.value,
      group_name: opt.dataset.group,
      label: opt.dataset.label,
      price: Number(d.get("featurePrice") || 0),
      is_active: true,
    });
    const fb = document.getElementById("admin-pricing-feedback");
    if (fb) fb.textContent = `Saved add-on rate for ${opt.dataset.label}.`;
    showToast(`Saved add-on rate for ${opt.dataset.label}`, "success");
    refreshAdminData();
  });

  document.getElementById("admin-opening-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    const title = String(d.get("title") || "").trim();
    await upsertCareerOpening({
      slug: title.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      title,
      category: title,
      location: String(d.get("location") || "Remote / Hybrid").trim(),
      type: String(d.get("type") || "Internship").trim(),
      description: String(d.get("description") || "").trim(),
      is_active: true,
    });
    e.target.reset();
    refreshAdminData();
  });

  document.getElementById("admin-portfolio-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    const title = String(d.get("title") || "").trim();
    const file = document.getElementById("admin-portfolio-file")?.files?.[0];
    let screenshotUrl = String(d.get("screenshotUrl") || "").trim();
    if (file) {
      const path = `screenshots/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      await uploadPrivateFile("portfolio-assets", path, file, true);
      screenshotUrl = path;
    }
    await upsertPortfolioProject({
      slug: title.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      title,
      industry: String(d.get("industry") || "").trim(),
      category: String(d.get("category") || "engineering"),
      project_type: String(d.get("projectType") || "Business Website"),
      website_url: String(d.get("websiteUrl") || "").trim() || null,
      screenshot_url: screenshotUrl || null,
      description: String(d.get("description") || "").trim(),
      is_published: true,
    });
    e.target.reset();
    refreshAdminData();
  });

  document.getElementById("admin-service-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    const title = String(d.get("title") || "").trim();
    await upsertService({
      slug: title.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      title,
      summary: String(d.get("summary") || "").trim(),
      description: String(d.get("description") || "").trim(),
      is_published: true,
    });
    e.target.reset();
    refreshAdminData();
  });

  document.getElementById("admin-faq-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    await upsertChatbotFaq({
      keywords: String(d.get("keywords") || "").trim(),
      question: String(d.get("question") || "").trim(),
      answer: String(d.get("answer") || "").trim(),
      is_active: true,
    });
    e.target.reset();
    refreshAdminData();
  });

  document.getElementById("admin-contact-settings-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    await upsertSiteSetting("contact", {
      phone: String(d.get("phone") || "").trim(),
      whatsapp: String(d.get("whatsapp") || "").trim(),
      email: String(d.get("email") || "").trim(),
      udyam: String(d.get("udyam") || "").trim(),
    });
    alert("Site contact details saved.");
  });

  document.getElementById("admin-change-password-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fb = document.getElementById("admin-password-feedback");
    const d = new FormData(e.target);
    try {
      await updateOwnPassword(String(d.get("newPassword") || ""));
      if (fb) {
        fb.className = "form-feedback is-success";
        fb.textContent = "Admin password updated successfully.";
      }
      e.target.reset();
    } catch (err) {
      if (fb) {
        fb.className = "form-feedback is-error";
        fb.textContent = err.message;
      }
    }
  });

  refreshAdminData();
});
