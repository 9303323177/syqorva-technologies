/**
 * SYQORVA TECHNOLOGIES — Homepage Controller
 * Renders 12 service cards & real portfolio cards from catalog-data (or Supabase),
 * orchestrates Three.js 3D globe, ambient particles, scroll reveals, 3D tilt,
 * 5-step cost calculator, SYQORVA AI, careers portal, and PWA registration.
 */

import { PORTFOLIO_CATALOG, SERVICES_CATALOG } from "./catalog-data.js?v=20261213b";
import {
  initCareersPortal,
  initChatbot,
  initCostCalculator,
  initLanguageToggle,
  initPublicForms,
  initThemeToggle,
  prefersReducedMotion,
  safeViewTransition,
  showToast,
} from "./features.js?v=20261213b";
import {
  initCardTiltAndSpotlight,
  initNavigation,
  initScrollProgressBar,
  initScrollReveals,
  initUniverseBackgroundLazy,
  isLowEndEnvironment,
  setUniversePaused,
  supportsWebGL,
} from "./shared-page.js?v=20261213b";
import {
  fetchPortfolioProjects,
  fetchPublishedServices,
  initBackendDetection,
  isSupabaseConfigured,
} from "./supabase-client.js?v=20261213b";

const FILTER_LABELS = {
  all: "all",
  engineering: "Engineering",
  "beauty-lifestyle": "Beauty & Lifestyle",
};

function initHeroGlobeLazy() {
  const stage = document.getElementById("globe-stage");
  const canvas = document.getElementById("hero-globe-canvas");
  const pauseButton = document.getElementById("globe-pause-btn");
  const orbitItems = Array.from(document.querySelectorAll("[data-orbit-icon]"));

  orbitItems.forEach((chip) => {
    const slug = chip.dataset.serviceSlug;
    if (!slug) return;
    const go = () => {
      window.location.href = `/services/?service=${encodeURIComponent(slug)}`;
    };
    chip.addEventListener("click", go);
    chip.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        go();
      }
    });
  });

  if (!stage || !canvas) return;
  if (prefersReducedMotion() || !supportsWebGL() || isLowEndEnvironment()) {
    stage.dataset.globeState = "fallback";
    return;
  }

  const scheduleLoad = window.requestIdleCallback
    ? (cb) => window.requestIdleCallback(cb, { timeout: 600 })
    : (cb) => window.setTimeout(cb, 40);

  scheduleLoad(async () => {
    try {
      const { initHeroGlobe } = await import("./three-globe.js?v=20261212e");
      initHeroGlobe({
        stage,
        canvas,
        orbitItems,
        pauseButton,
        onReady: () => {
          stage.dataset.globeState = "ready";
        },
        onError: () => {
          stage.dataset.globeState = "fallback";
        },
      });
      if (pauseButton) {
        pauseButton.addEventListener("click", () => {
          setUniversePaused(stage.classList.contains("is-paused"));
        });
      }
    } catch {
      stage.dataset.globeState = "fallback";
    }
  });
}

function initOrbParallax() {
  if (prefersReducedMotion()) return;
  const orbs = Array.from(document.querySelectorAll("[data-parallax]"));
  if (!orbs.length) return;

  let scheduled = false;
  function update() {
    scheduled = false;
    const sy = window.scrollY;
    orbs.forEach((orb) => {
      const factor = Number(orb.dataset.parallax || 0);
      orb.style.transform = `translate3d(0, ${(sy * factor).toFixed(1)}px, 0)`;
    });
  }

  window.addEventListener(
    "scroll",
    () => {
      if (!scheduled) {
        scheduled = true;
        requestAnimationFrame(update);
      }
    },
    { passive: true }
  );
}

const SERVICE_CATEGORY_MAP = {
  "website-development": "web",
  "ecommerce-development": "web",
  "ui-ux-graphic-design": "web",
  "mobile-app-development": "software",
  "custom-software-development": "software",
  "crm-erp-development": "software",
  "saas-product-development": "software",
  "api-development-integration": "software",
  "ai-chatbot-automation": "growth",
  "seo-digital-marketing": "growth",
  "cloud-database-solutions": "growth",
  "it-support-maintenance": "growth",
};

function initServiceFilters() {
  const buttons = Array.from(document.querySelectorAll("[data-svc-filter]"));
  if (!buttons.length) return;

  const apply = (cat) => {
    buttons.forEach((b) => {
      const active = b.dataset.svcFilter === cat;
      b.classList.toggle("is-active", active);
      b.setAttribute("aria-pressed", String(active));
    });
    document.querySelectorAll("#home-services-grid .service-card").forEach((card) => {
      const match = cat === "all" || card.dataset.svcCategory === cat;
      card.hidden = !match;
      if (match) card.classList.add("is-revealed");
    });
  };

  buttons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const cat = btn.dataset.svcFilter || "all";
      safeViewTransition(() => apply(cat));
    });
  });
}

function initCompanyProfileDownload() {
  const btn = document.getElementById("download-profile-btn");
  if (!btn) return;
  btn.addEventListener("click", () => {
    const servicesHtml = SERVICES_CATALOG.map(
      (s) => `<li><strong>${s.num}. ${s.title}</strong> — ${s.summary}</li>`
    ).join("");
    const projectsHtml = PORTFOLIO_CATALOG.map(
      (p) =>
        `<li><strong>${p.title}</strong> (${p.industry}) — ${p.websiteUrl ? p.websiteUrl : p.location + " (Website URL Pending)"}</li>`
    ).join("");

    const profileHtml = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>SYQORVA TECHNOLOGIES — Company Profile</title>
<style>body{font-family:Inter,Arial,sans-serif;max-width:820px;margin:40px auto;padding:0 24px;color:#0a1936;line-height:1.6}
header{border-bottom:3px solid #0066ff;padding-bottom:16px;margin-bottom:24px}h1{margin:0;color:#071329}
.tag{color:#0052cc;font-weight:700}.meta{background:#f2f7fd;padding:16px;border-radius:10px;margin:16px 0}
h2{color:#0052cc;margin-top:26px}ul{padding-left:20px}li{margin-bottom:8px}
@media print{.no-print{display:none}}</style></head><body>
<header><h1>SYQORVA TECHNOLOGIES</h1><p class="tag">Shaping the Future Through Technology.</p></header>
<div class="meta"><strong>Founder:</strong> Sakshi Yadav (Founder &amp; Web Solutions Developer)<br>
<strong>Udyam Registration Number:</strong> UDYAM-UP-37-0038248<br>
<strong>Location:</strong> Orai, Uttar Pradesh, India<br>
<strong>Phone / WhatsApp:</strong> +91 9303323177 &bull; <strong>Email:</strong> sakshiydv788@gmail.com</div>
<h2>Core IT &amp; Software Services (12 Tracks)</h2><ul>${servicesHtml}</ul>
<h2>Completed Client Projects</h2><ul>${projectsHtml}</ul>
<p class="no-print" style="margin-top:28px"><button onclick="window.print()">Print / Save as PDF</button></p></body></html>`;

    const blob = new Blob([profileHtml], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "SYQORVA-TECHNOLOGIES-Company-Profile.html";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    showToast("Company profile downloaded! Open & press Print -> Save as PDF.", "success");
  });
}

async function renderServicesGrid() {
  const grid = document.getElementById("home-services-grid");
  if (!grid) return;

  let services = SERVICES_CATALOG;
  if (isSupabaseConfigured()) {
    try {
      const remote = await fetchPublishedServices();
      if (Array.isArray(remote) && remote.length) {
        services = remote.map((r, idx) => ({
          slug: r.slug,
          num: String(idx + 1).padStart(2, "0"),
          title: r.title,
          summary: r.summary,
          features: r.features || [],
        }));
      }
    } catch {
      // keep catalog fallback
    }
  }

  grid.replaceChildren();
  services.forEach((svc) => {
    const card = document.createElement("article");
    card.className = "service-card glass-card";
    card.dataset.svcCategory = SERVICE_CATEGORY_MAP[svc.slug] || "software";
    card.setAttribute("data-tilt", "");
    card.setAttribute("data-reveal", "");

    const top = document.createElement("div");
    top.className = "service-card-top";
    const num = document.createElement("span");
    num.className = "service-num";
    num.textContent = svc.num;
    const detailLink = document.createElement("a");
    detailLink.href = `/services/?service=${encodeURIComponent(svc.slug)}`;
    detailLink.className = "btn-preview";
    detailLink.textContent = "Service Details";
    top.appendChild(num);
    top.appendChild(detailLink);

    const h3 = document.createElement("h3");
    h3.textContent = svc.title;

    const summary = document.createElement("p");
    summary.className = "service-summary-text";
    summary.textContent = svc.summary;

    const ul = document.createElement("ul");
    ul.className = "service-items";
    (svc.features || []).slice(0, 3).forEach((feat) => {
      const li = document.createElement("li");
      li.textContent = feat;
      ul.appendChild(li);
    });

    card.appendChild(top);
    card.appendChild(h3);
    card.appendChild(summary);
    card.appendChild(ul);
    grid.appendChild(card);
  });
}

async function renderPortfolioSection() {
  const grid = document.getElementById("portfolio-grid");
  const statusEl = document.getElementById("portfolio-status");
  if (!grid) return;

  let projects = PORTFOLIO_CATALOG;
  if (isSupabaseConfigured()) {
    try {
      const remote = await fetchPortfolioProjects(false);
      if (Array.isArray(remote) && remote.length) {
        projects = remote.map((r) => ({
          slug: r.slug,
          title: r.title,
          industry: r.industry,
          category: r.category,
          projectType: r.project_type,
          location: r.location || "",
          websiteUrl: r.website_url || "",
          screenshotUrl: r.screenshot_url || "",
          description: r.description,
        }));
      }
    } catch {
      // keep catalog fallback
    }
  }

  grid.replaceChildren();
  projects.forEach((p) => {
    const card = document.createElement("article");
    card.className = "project-card glass-card";
    card.setAttribute("data-tilt", "");
    card.setAttribute("data-reveal", "");
    card.dataset.category = p.category;
    card.dataset.projectId = p.slug;

    const mediaWrap = document.createElement("div");
    mediaWrap.className = "project-media-wrap";
    const img = document.createElement("img");
    img.src = p.screenshotUrl;
    img.alt = `${p.title} website preview`;
    img.className = "project-media";
    img.loading = "lazy";
    const badge = document.createElement("span");
    badge.className = "project-status-badge";
    badge.textContent = "Completed Client Project";
    mediaWrap.appendChild(img);
    mediaWrap.appendChild(badge);

    const header = document.createElement("header");
    header.className = "project-header";
    const metaRow = document.createElement("div");
    metaRow.className = "project-meta-row";
    const typeTag = document.createElement("span");
    typeTag.className = "project-type-tag";
    typeTag.textContent = p.projectType;
    const indSpan = document.createElement("span");
    indSpan.className = "project-industry";
    indSpan.textContent = p.location
      ? `${p.industry} • ${p.location}`
      : p.industry;
    metaRow.appendChild(typeTag);
    metaRow.appendChild(indSpan);

    const h3 = document.createElement("h3");
    h3.className = "project-title";
    h3.textContent = p.title;
    header.appendChild(metaRow);
    header.appendChild(h3);

    const desc = document.createElement("p");
    desc.className = "project-description";
    desc.textContent = p.description;

    const footer = document.createElement("footer");
    footer.className = "project-footer";

    const hasUrl = Boolean(p.websiteUrl && /^https?:\/\//i.test(p.websiteUrl));
    if (hasUrl) {
      const visit = document.createElement("a");
      visit.href = p.websiteUrl;
      visit.target = "_blank";
      visit.rel = "noopener noreferrer";
      visit.className = "btn-3d btn-visit";
      visit.textContent = "Visit Website";
      footer.appendChild(visit);
    } else {
      const pending = document.createElement("span");
      pending.className = "status-pending";
      const dot = document.createElement("span");
      dot.className = "pending-dot";
      dot.setAttribute("aria-hidden", "true");
      pending.appendChild(dot);
      pending.append("Website URL Pending");
      footer.appendChild(pending);
    }

    const detailBtn = document.createElement("a");
    detailBtn.href = `/portfolio/?project=${encodeURIComponent(p.slug)}`;
    detailBtn.className = "btn-preview";
    detailBtn.textContent = "Project Details";
    footer.appendChild(detailBtn);

    card.appendChild(mediaWrap);
    card.appendChild(header);
    card.appendChild(desc);
    card.appendChild(footer);
    grid.appendChild(card);
  });

  const cards = Array.from(grid.querySelectorAll(".project-card"));
  const filterButtons = Array.from(document.querySelectorAll(".filter-btn"));

  const applyFilter = (selectedFilter) => {
    let visibleCount = 0;
    cards.forEach((c) => {
      const matches =
        selectedFilter === "all" || c.dataset.category === selectedFilter;
      c.classList.toggle("is-hidden", !matches);
      if (matches) visibleCount += 1;
    });

    filterButtons.forEach((btn) => {
      const isActive = btn.dataset.filter === selectedFilter;
      btn.classList.toggle("is-active", isActive);
      btn.setAttribute("aria-pressed", String(isActive));
    });

    if (statusEl) {
      const noun = visibleCount === 1 ? "project" : "projects";
      if (selectedFilter === "all") {
        statusEl.textContent = `Showing all ${visibleCount} completed client ${noun}`;
      } else {
        const label = FILTER_LABELS[selectedFilter] || selectedFilter;
        statusEl.textContent = `Showing ${visibleCount} completed client ${noun} in ${label}`;
      }
    }
  };

  filterButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const f = btn.dataset.filter || "all";
      safeViewTransition(() => applyFilter(f));
    });
  });

  applyFilter("all");
}

function registerServiceWorker() {
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Ignore SW registration failures on unsupported protocols
      });
    });
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  initThemeToggle();
  initLanguageToggle();
  initNavigation();

  await initBackendDetection();
  await Promise.all([renderServicesGrid(), renderPortfolioSection()]);

  initCostCalculator();
  initServiceFilters();
  initCompanyProfileDownload();
  initCareersPortal();
  initPublicForms();
  initChatbot();
  initScrollProgressBar();
  initScrollReveals();
  initOrbParallax();
  initCardTiltAndSpotlight();
  initUniverseBackgroundLazy();
  initHeroGlobeLazy();
  registerServiceWorker();

  const yearEl = document.getElementById("current-year");
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());
});
