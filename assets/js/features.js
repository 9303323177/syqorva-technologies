/**
 * SYQORVA TECHNOLOGIES — Core Agency Interactive Modules
 * Powers: Theme switcher, Bilingual EN/HI toggle, 5-Step Smart Cost Calculator
 * (admin-configured pricing or "Request a Custom Quote"), SYQORVA AI Chatbot
 * (/api/chat + transparent FAQ fallback), Careers + Private Resume Upload,
 * Newsletter, Contact, and WhatsApp integration.
 */

import {
  CALCULATOR_CONFIG,
  CAREER_CATEGORIES,
  PORTFOLIO_CATALOG,
  SERVICES_CATALOG,
} from "./catalog-data.js?v=20261213b";
import { APP_CONFIG } from "./config.js?v=20261213b";
import { applyLanguage, getSavedLanguage } from "./i18n.js?v=20261213b";
import {
  fetchCareerOpenings,
  fetchChatbotFaqs,
  fetchPricingData,
  insertCareerApplication,
  insertContactMessage,
  insertEnquiry,
  insertNewsletterSubscriber,
  isSupabaseConfigured,
  uploadPrivateFile,
} from "./supabase-client.js?v=20261213b";

const THEME_STORAGE_KEY = "syqorva_theme";
const CHAT_HISTORY_KEY = "syqorva_ai_history";
const MAX_RESUME_BYTES = 5 * 1024 * 1024;
const ALLOWED_RESUME_EXT = /\.(pdf|doc|docx)$/i;

export function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

let activeViewTransition = null;
export function safeViewTransition(callback) {
  if (!document.startViewTransition || prefersReducedMotion() || document.hidden) {
    callback();
    return;
  }
  try {
    if (activeViewTransition?.skipTransition) {
      activeViewTransition.skipTransition();
    }
    const vt = document.startViewTransition(callback);
    activeViewTransition = vt;
    vt.ready?.catch(() => {});
    vt.updateCallbackDone?.catch(() => {});
    vt.finished?.catch(() => {}).finally(() => {
      if (activeViewTransition === vt) activeViewTransition = null;
    });
  } catch {
    callback();
  }
}

export function showToast(message, type = "info") {
  if (!message) return;
  let stack = document.getElementById("syqorva-toast-stack");
  if (!stack) {
    stack = document.createElement("div");
    stack.id = "syqorva-toast-stack";
    stack.className = "toast-stack";
    stack.setAttribute("aria-live", "polite");
    document.body.appendChild(stack);
  }
  const item = document.createElement("div");
  item.className = `toast-item toast-${type}`;
  item.textContent = message;
  stack.appendChild(item);

  window.requestAnimationFrame(() => item.classList.add("is-visible"));
  window.setTimeout(() => {
    item.classList.remove("is-visible");
    window.setTimeout(() => item.remove(), 280);
  }, 3200);
}

export function buildWhatsAppUrl(message) {
  const num = APP_CONFIG.WHATSAPP_NUMBER || "919303323177";
  return `https://wa.me/${num}?text=${encodeURIComponent(message)}`;
}

export function attachDialogLightDismiss(dialog) {
  if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;
  dialog.addEventListener("click", (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    const inside =
      rect.top <= event.clientY &&
      event.clientY <= rect.top + rect.height &&
      rect.left <= event.clientX &&
      event.clientX <= rect.left + rect.width;
    if (!inside) dialog.close();
  });
}

/* ==========================================================================
   1. Multi-Palette Color Theme Switcher (6 Themes)
   ========================================================================== */
export const AGENCY_THEMES = [
  { id: "dark", label: "Cyber Navy", swatch: "linear-gradient(135deg, #0066ff, #00e5ff)" },
  { id: "light", label: "Arctic Light", swatch: "linear-gradient(135deg, #e0f2fe, #0052cc)" },
  { id: "emerald", label: "Emerald Matrix", swatch: "linear-gradient(135deg, #059669, #14f1d9)" },
  { id: "violet", label: "Quantum Violet", swatch: "linear-gradient(135deg, #7c3aed, #e879f9)" },
  { id: "solar", label: "Obsidian Gold", swatch: "linear-gradient(135deg, #ea580c, #fbbf24)" },
  { id: "crimson", label: "Crimson Cyber", swatch: "linear-gradient(135deg, #e11d48, #fb7185)" },
];

export function initThemeToggle() {
  const btn = document.getElementById("theme-toggle-btn");
  const validIds = new Set(AGENCY_THEMES.map((t) => t.id));
  let menu = null;

  const updateButtonAndMenu = (safe) => {
    const themeMeta = AGENCY_THEMES.find((t) => t.id === safe) || AGENCY_THEMES[0];
    if (btn) {
      btn.dataset.activeTheme = safe;
      btn.setAttribute("aria-label", `Theme: ${themeMeta.label}. Open color themes`);
      let dot = btn.querySelector(".theme-swatch-dot");
      if (!dot) {
        dot = document.createElement("span");
        dot.className = "theme-swatch-dot";
        dot.setAttribute("aria-hidden", "true");
        btn.prepend(dot);
      }
      dot.style.background = themeMeta.swatch;
      const label = btn.querySelector(".theme-toggle-label");
      if (label) label.textContent = "Themes";
    }
    if (menu) {
      menu.querySelectorAll(".theme-option").forEach((opt) => {
        const isCurrent = opt.dataset.themeId === safe;
        opt.setAttribute("aria-checked", String(isCurrent));
        const chk = opt.querySelector(".theme-option-check");
        if (chk) chk.textContent = isCurrent ? "✓" : "";
      });
    }
  };

  const applyTheme = (theme) => {
    const safe = validIds.has(theme) ? theme : "dark";
    document.documentElement.dataset.theme = safe;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, safe);
    } catch {
      // ignore
    }
    updateButtonAndMenu(safe);
  };

  if (btn && !btn.closest(".theme-switcher")) {
    const wrapper = document.createElement("div");
    wrapper.className = "theme-switcher";
    btn.parentNode.insertBefore(wrapper, btn);
    wrapper.appendChild(btn);

    btn.setAttribute("aria-haspopup", "menu");
    btn.setAttribute("aria-expanded", "false");

    menu = document.createElement("div");
    menu.className = "theme-menu";
    menu.setAttribute("role", "menu");
    menu.setAttribute("aria-label", "Choose website color theme");
    menu.hidden = true;

    AGENCY_THEMES.forEach((t) => {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "theme-option";
      item.dataset.themeId = t.id;
      item.setAttribute("role", "menuitemradio");
      item.setAttribute("aria-checked", "false");

      const sw = document.createElement("span");
      sw.className = "theme-option-swatch";
      sw.style.background = t.swatch;
      sw.setAttribute("aria-hidden", "true");

      const txt = document.createElement("span");
      txt.textContent = t.label;

      const chk = document.createElement("span");
      chk.className = "theme-option-check";
      chk.setAttribute("aria-hidden", "true");

      item.append(sw, txt, chk);
      item.addEventListener("click", () => {
        safeViewTransition(() => applyTheme(t.id));
        menu.hidden = true;
        btn.setAttribute("aria-expanded", "false");
        showToast(`Theme switched to ${t.label}`, "success");
      });
      menu.appendChild(item);
    });

    wrapper.appendChild(menu);

    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const opening = menu.hidden;
      menu.hidden = !opening;
      btn.setAttribute("aria-expanded", String(opening));
      if (opening) {
        menu.style.insetInlineStart = "auto";
        menu.style.insetInlineEnd = "0";
        menu.style.transform = "";
        let rect = menu.getBoundingClientRect();
        if (rect.left < 12) {
          menu.style.insetInlineStart = "0";
          menu.style.insetInlineEnd = "auto";
          rect = menu.getBoundingClientRect();
        }
        if (rect.right > window.innerWidth - 12) {
          const shift = Math.round(window.innerWidth - 12 - rect.right);
          menu.style.transform = `translateX(${shift}px)`;
        }
      }
    });

    document.addEventListener("click", (e) => {
      if (!menu.hidden && !wrapper.contains(e.target)) {
        menu.hidden = true;
        btn.setAttribute("aria-expanded", "false");
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !menu.hidden) {
        menu.hidden = true;
        btn.setAttribute("aria-expanded", "false");
        btn.focus();
      }
    });
  }

  let initial = "dark";
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (validIds.has(saved)) initial = saved;
  } catch {
    // ignore
  }
  applyTheme(initial);
}

/* ==========================================================================
   2. Multi-Language Support (English & Hindi)
   ========================================================================== */
export function initLanguageToggle() {
  let currentLang = applyLanguage(getSavedLanguage());
  const btn = document.getElementById("lang-toggle-btn");
  if (!btn) return;

  btn.addEventListener("click", () => {
    currentLang = currentLang === "en" ? "hi" : "en";
    safeViewTransition(() => applyLanguage(currentLang));
  });
}

/* ==========================================================================
   3. 5-Step Smart Project Cost Calculator (Supabase Admin Pricing or Custom Quote)
   ========================================================================== */
export async function initCostCalculator() {
  const root = document.getElementById("cost-calculator-app");
  if (!root) return;

  const typeSelect = document.getElementById("calc-project-type");
  const pagesWrap = document.getElementById("calc-pages-wrap");
  const pagesInput = document.getElementById("calc-pages");
  const pagesValue = document.getElementById("calc-pages-value");
  const reqContainer = document.getElementById("calc-requirements-list");
  const complexitySelect = document.getElementById("calc-complexity");
  const addonsContainer = document.getElementById("calc-addons-list");

  const budgetOut = document.getElementById("calc-estimate-range");
  const durationOut = document.getElementById("calc-estimate-duration");
  const breakdownOut = document.getElementById("calc-breakdown-list");
  const selectedSummaryOut = document.getElementById("calc-selected-summary");
  const quoteBtn = document.getElementById("calc-request-quote-btn");
  const waBtn = document.getElementById("calc-whatsapp-btn");

  if (!typeSelect || !reqContainer || !addonsContainer || !budgetOut) return;

  // Load admin-configured pricing if Supabase is connected
  let pricingSettingsMap = new Map();
  let pricingFeaturesMap = new Map();

  if (isSupabaseConfigured()) {
    try {
      const { settings, features } = await fetchPricingData();
      settings.forEach((s) => pricingSettingsMap.set(s.project_type, s));
      features.forEach((f) => pricingFeaturesMap.set(f.feature_key, f));
    } catch {
      // Leave unconfigured -> shows "Request a Custom Quote"
    }
  }

  // Populate Step 1 Project Types
  typeSelect.replaceChildren();
  CALCULATOR_CONFIG.projectTypes.forEach((pt) => {
    const opt = document.createElement("option");
    opt.value = pt.label;
    opt.dataset.group = pt.group;
    opt.textContent = pt.label;
    typeSelect.appendChild(opt);
  });

  // Populate Step 4 Additional Requirements
  addonsContainer.replaceChildren();
  CALCULATOR_CONFIG.additionalRequirements.forEach((add) => {
    const label = document.createElement("label");
    label.className = "addon-chip";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.value = add.label;
    cb.dataset.featureKey = add.key;
    const span = document.createElement("span");
    span.textContent = add.label;
    label.appendChild(cb);
    label.appendChild(span);
    addonsContainer.appendChild(label);
  });

  const renderRequirementsForGroup = (group) => {
    const list =
      CALCULATOR_CONFIG.featureGroups[group] ||
      CALCULATOR_CONFIG.featureGroups.Website;
    reqContainer.replaceChildren();
    if (pagesWrap) pagesWrap.hidden = group !== "Website";

    list.forEach((item) => {
      const label = document.createElement("label");
      label.className = "addon-chip";
      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.value = item.label;
      cb.dataset.featureKey = item.key;
      const span = document.createElement("span");
      span.textContent = item.label;
      label.appendChild(cb);
      label.appendChild(span);
      reqContainer.appendChild(label);
    });
  };

  let lastState = null;

  const calculateEstimate = () => {
    const selectedOpt = typeSelect.options[typeSelect.selectedIndex];
    const projectType = typeSelect.value;
    const group = selectedOpt?.dataset.group || "Website";
    const complexity = complexitySelect?.value || "Basic";
    const pages = group === "Website" ? Number(pagesInput?.value || 5) : 0;

    if (pagesValue) pagesValue.textContent = `${pages} pages`;

    const selectedReqs = Array.from(
      reqContainer.querySelectorAll("input:checked")
    ).map((cb) => ({
      key: cb.dataset.featureKey,
      label: cb.value,
    }));

    const selectedAddons = Array.from(
      addonsContainer.querySelectorAll("input:checked")
    ).map((cb) => ({
      key: cb.dataset.featureKey,
      label: cb.value,
    }));

    const allSelectedLabels = [
      ...(group === "Website" ? [`${pages} pages`] : []),
      ...selectedReqs.map((r) => r.label),
      ...selectedAddons.map((a) => a.label),
    ];

    if (selectedSummaryOut) {
      selectedSummaryOut.textContent = allSelectedLabels.length
        ? `${projectType} (${complexity}): ${allSelectedLabels.join(", ")}`
        : `${projectType} (${complexity})`;
    }

    const setting = pricingSettingsMap.get(projectType);
    const hasConfiguredPricing =
      Boolean(setting) &&
      setting.is_configured === true &&
      setting.base_price !== null &&
      Number(setting.base_price) > 0;

    if (breakdownOut) breakdownOut.replaceChildren();

    let estimateLabel = "Request a Custom Quote";

    if (!hasConfiguredPricing) {
      budgetOut.textContent = "Request a Custom Quote";
      if (durationOut) {
        durationOut.textContent =
          setting?.estimated_days || "Confirmed after requirement review";
      }
      if (breakdownOut) {
        const li = document.createElement("li");
        li.textContent =
          "Admin pricing has not been published for this category yet — submit your selected requirements for a custom quotation.";
        breakdownOut.appendChild(li);
      }
    } else {
      const base = Number(setting.base_price || 0);
      const perPage = Number(setting.per_page_price || 0);
      const pagesCost = group === "Website" ? Math.max(0, pages - 1) * perPage : 0;

      const multMap = {
        Basic: Number(setting.basic_multiplier || 1),
        Standard: Number(setting.standard_multiplier || 1.25),
        Advanced: Number(setting.advanced_multiplier || 1.6),
        Enterprise: Number(setting.enterprise_multiplier || 2.2),
      };
      const mult = multMap[complexity] || 1;

      let featuresTotal = 0;
      const lines = [
        `Base (${projectType}): ₹${base.toLocaleString("en-IN")}`,
      ];
      if (pagesCost > 0) {
        lines.push(`Pages (${pages}): ₹${pagesCost.toLocaleString("en-IN")}`);
      }

      [...selectedReqs, ...selectedAddons].forEach((item) => {
        const cfg = pricingFeaturesMap.get(item.key);
        const price = cfg && cfg.price != null ? Number(cfg.price) : 0;
        if (price > 0) {
          featuresTotal += price;
          lines.push(`${item.label}: ₹${price.toLocaleString("en-IN")}`);
        } else {
          lines.push(`${item.label}: Included / Custom`);
        }
      });

      const subtotal = (base + pagesCost + featuresTotal) * mult;
      const discountPct = Number(setting.discount_percent || 0);
      const discountAmt = subtotal * (discountPct / 100);
      const maint = selectedAddons.some((a) => a.label === "Maintenance")
        ? Number(setting.maintenance_charge || 0)
        : 0;

      const total = Math.max(0, subtotal - discountAmt + maint);
      estimateLabel = `₹${Math.round(total).toLocaleString("en-IN")}`;
      budgetOut.textContent = estimateLabel;

      if (mult !== 1) lines.push(`Complexity (${complexity}): ×${mult}`);
      if (discountAmt > 0) {
        lines.push(`Discount (${discountPct}%): -₹${Math.round(discountAmt).toLocaleString("en-IN")}`);
      }
      if (maint > 0) lines.push(`Maintenance: ₹${maint.toLocaleString("en-IN")}`);

      if (durationOut) {
        durationOut.textContent = setting.estimated_days || "Confirmed in quote";
      }

      if (breakdownOut) {
        lines.forEach((txt) => {
          const li = document.createElement("li");
          li.textContent = txt;
          breakdownOut.appendChild(li);
        });
      }
    }

    lastState = {
      projectType,
      complexity,
      selectedFeatures: allSelectedLabels,
      estimateLabel,
    };

    if (waBtn) {
      waBtn.href = buildWhatsAppUrl(
        `Hello SYQORVA TECHNOLOGIES,\nProject Type: ${projectType}\nComplexity: ${complexity}\nSelected Features: ${allSelectedLabels.join(", ") || "Core scope"}\nEstimator Output: ${estimateLabel}\nPlease share a detailed quote.`
      );
    }
  };

  typeSelect.addEventListener("change", () => {
    const opt = typeSelect.options[typeSelect.selectedIndex];
    renderRequirementsForGroup(opt?.dataset.group || "Website");
    calculateEstimate();
  });

  [pagesInput, complexitySelect, reqContainer, addonsContainer].forEach((el) => {
    if (!el) return;
    el.addEventListener("input", calculateEstimate);
    el.addEventListener("change", calculateEstimate);
  });

  if (quoteBtn) {
    quoteBtn.addEventListener("click", () => {
      if (!lastState) return;
      const formService = document.getElementById("project-type");
      const formBudget = document.getElementById("estimated-budget");
      const formComplexity = document.getElementById("enquiry-complexity");
      const formFeatures = document.getElementById("enquiry-features");
      const formDetails = document.getElementById("project-details");

      if (formService) formService.value = lastState.projectType;
      if (formBudget) formBudget.value = lastState.estimateLabel;
      if (formComplexity) formComplexity.value = lastState.complexity;
      if (formFeatures) {
        formFeatures.value = JSON.stringify(lastState.selectedFeatures);
      }
      if (formDetails) {
        formDetails.value = `Project Type: ${lastState.projectType}\nComplexity: ${lastState.complexity}\nSelected Features: ${lastState.selectedFeatures.join(", ") || "Standard scope"}\nEstimate Output: ${lastState.estimateLabel}`;
      }
      document.getElementById("contact")?.scrollIntoView({ behavior: "smooth" });
    });
  }

  renderRequirementsForGroup("Website");
  calculateEstimate();
}

/* ==========================================================================
   4. SYQORVA AI Chatbot (/api/chat + Honest Predefined FAQ Assistant Fallback)
   ========================================================================== */
const LOCAL_FAQ_KB = [
  {
    keywords: ["service", "services", "offer", "website", "app", "software", "crm", "erp", "saas", "ai", "seo", "api", "cloud"],
    answer:
      "SYQORVA TECHNOLOGIES provides 12 core IT & software services: Website Development, E-commerce Development, Mobile App Development, Custom Software, CRM & ERP, AI Chatbot & Automation, SaaS Product Development, UI/UX & Graphic Design, SEO & Digital Marketing, Cloud & Database Solutions, IT Support & Maintenance, and API Development & Integration.",
    actionLabel: "Explore Services",
    actionUrl: "/services/",
  },
  {
    keywords: ["cost", "price", "budget", "estimate", "quote", "calculator", "pricing"],
    answer:
      "You can configure your project type, features, and complexity in our 5-Step Smart Project Cost Calculator. If pricing is not pre-configured for a custom scope, click 'Request Detailed Quote' or reach us on WhatsApp (+91 9303323177).",
    actionLabel: "Open Cost Calculator",
    actionUrl: "/#calculator",
  },
  {
    keywords: ["portfolio", "project", "work", "prakash", "lotus", "manglam", "client"],
    answer:
      "Our completed paid client projects include Prakash Engineering Group (Crane Manufacturing & Engineering), White Lotus Engineering and Hydraulic Works (Hydraulic & Heavy Machinery), and Manglam Makeover (Beauty & Makeover Studio, Orai, UP — URL pending).",
    actionLabel: "View Portfolio",
    actionUrl: "/portfolio/",
  },
  {
    keywords: ["founder", "sakshi", "udyam", "company", "about", "register"],
    answer:
      "SYQORVA TECHNOLOGIES is founded by Sakshi Yadav (Founder & Web Solutions Developer) and registered under Udyam Registration Number UDYAM-UP-37-0038248. Tagline: 'Shaping the Future Through Technology.'",
    actionLabel: "About Founder",
    actionUrl: "/#founder",
  },
  {
    keywords: ["career", "intern", "internship", "job", "hiring", "apply"],
    answer:
      "Check our Careers section to view any admin-published active internship or engineering openings and submit your application with your resume.",
    actionLabel: "Go to Careers",
    actionUrl: "/#careers",
  },
  {
    keywords: ["contact", "whatsapp", "email", "phone", "call", "reach", "address", "orai"],
    answer:
      "You can contact Sakshi Yadav (Orai, Uttar Pradesh) directly via WhatsApp / Phone at +91 9303323177 or Email at sakshiydv788@gmail.com.",
    actionLabel: "Contact Section",
    actionUrl: "/#contact",
  },
];

export async function initChatbot() {
  const launcher = document.getElementById("ai-launcher-btn");
  const panel = document.getElementById("syqorva-ai-panel");
  const closeBtn = document.getElementById("ai-close-btn");
  const clearBtn = document.getElementById("ai-clear-btn");
  const modeLabel = document.getElementById("ai-mode-label");
  const messagesEl = document.getElementById("ai-messages");
  const typingEl = document.getElementById("ai-typing");
  const form = document.getElementById("ai-form");
  const input = document.getElementById("ai-input");
  const quickBtns = Array.from(document.querySelectorAll("[data-ai-prompt]"));

  if (!launcher || !panel || !messagesEl || !form || !input) return;

  let remoteFaqs = [];
  if (isSupabaseConfigured()) {
    try {
      remoteFaqs = await fetchChatbotFaqs();
    } catch {
      // keep local FAQ fallback
    }
  }

  let history = [];
  try {
    const saved = sessionStorage.getItem(CHAT_HISTORY_KEY);
    if (saved) history = JSON.parse(saved) || [];
  } catch {
    history = [];
  }

  const persistHistory = () => {
    try {
      sessionStorage.setItem(CHAT_HISTORY_KEY, JSON.stringify(history.slice(-20)));
    } catch {
      // ignore
    }
  };

  const renderMessageBubble = (sender, text, actionLabel, actionUrl) => {
    const bubble = document.createElement("div");
    bubble.className = `ai-msg ai-msg-${sender}`;
    const p = document.createElement("p");
    p.textContent = text;
    bubble.appendChild(p);

    if (actionLabel && actionUrl) {
      const a = document.createElement("a");
      a.href = actionUrl;
      if (/^https?:\/\//i.test(actionUrl)) {
        a.target = "_blank";
        a.rel = "noopener noreferrer";
      } else {
        a.addEventListener("click", () => setOpen(false));
      }
      a.className = "ai-msg-link";
      a.textContent = actionLabel;
      bubble.appendChild(a);
    }

    messagesEl.appendChild(bubble);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  };

  const renderInitialGreeting = () => {
    messagesEl.replaceChildren();
    renderMessageBubble(
      "bot",
      "Hello! I am SYQORVA AI. Ask me about our 12 services, project cost estimation, portfolio, careers, or contact details.",
      null,
      null
    );
    history.forEach((m) =>
      renderMessageBubble(m.role, m.text, m.actionLabel, m.actionUrl)
    );
  };

  const setOpen = (open) => {
    panel.hidden = !open;
    launcher.setAttribute("aria-expanded", String(open));
    if (open) input.focus();
  };

  launcher.addEventListener("click", () => setOpen(panel.hidden));
  if (closeBtn) closeBtn.addEventListener("click", () => setOpen(false));

  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      history = [];
      persistHistory();
      renderInitialGreeting();
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !panel.hidden) {
      setOpen(false);
      launcher.focus();
    }
  });

  const findFaqAnswer = (query) => {
    const lower = query.toLowerCase();
    const combined = [
      ...remoteFaqs.map((r) => ({
        keywords: String(r.keywords || "")
          .toLowerCase()
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        answer: r.answer,
        actionLabel: r.action_label,
        actionUrl: r.action_url,
      })),
      ...LOCAL_FAQ_KB,
    ];
    return combined.find((item) =>
      item.keywords.some((kw) => kw && lower.includes(kw))
    );
  };

  const handleUserMessage = async (text) => {
    renderMessageBubble("user", text);
    history.push({ role: "user", text });
    persistHistory();

    if (typingEl) typingEl.hidden = false;
    input.disabled = true;

    try {
      let replied = false;
      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: text, history: history.slice(-6) }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data && data.configured && data.reply) {
            if (modeLabel) modeLabel.textContent = "Live AI Assistant";
            renderMessageBubble("bot", data.reply);
            history.push({ role: "bot", text: data.reply });
            replied = true;
          }
        }
      } catch {
        // Static server or offline -> transparent FAQ fallback
      }

      if (!replied) {
        if (modeLabel) modeLabel.textContent = "FAQ Assistant Mode";
        const faq = findFaqAnswer(text);
        const replyText = faq
          ? faq.answer
          : "I am currently running in predefined FAQ mode. For custom project requirements, please submit the Project Enquiry form or connect on WhatsApp (+91 9303323177).";
        const actionLabel = faq ? faq.actionLabel : "Chat on WhatsApp";
        const actionUrl = faq ? faq.actionUrl : buildWhatsAppUrl(text);

        renderMessageBubble("bot", replyText, actionLabel, actionUrl);
        history.push({
          role: "bot",
          text: replyText,
          actionLabel,
          actionUrl,
        });
      }

      persistHistory();
    } catch {
      renderMessageBubble(
        "bot",
        "Something went wrong while answering. Please contact us directly at +91 9303323177 or sakshiydv788@gmail.com.",
        "Open Contact",
        "/#contact"
      );
    } finally {
      if (typingEl) typingEl.hidden = true;
      input.disabled = false;
      input.focus();
    }
  };

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const val = input.value.trim();
    if (!val) return;
    input.value = "";
    handleUserMessage(val);
  });

  quickBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const prompt = btn.dataset.aiPrompt || btn.textContent || "";
      if (prompt) handleUserMessage(prompt);
    });
  });

  renderInitialGreeting();
}

/* ==========================================================================
   5. Careers & Private Resume Upload Portal
   ========================================================================== */
export async function initCareersPortal() {
  const openingsList = document.getElementById("career-openings-list");
  const form = document.getElementById("careers-form");
  const positionSelect = document.getElementById("career-position");
  const resumeInput = document.getElementById("career-resume");
  const feedback = document.getElementById("careers-feedback");

  if (!form || !positionSelect) return;

  let activeOpenings = [];
  if (isSupabaseConfigured()) {
    try {
      activeOpenings = await fetchCareerOpenings(false);
    } catch {
      activeOpenings = [];
    }
  }

  if (openingsList) {
    openingsList.replaceChildren();
    if (!activeOpenings.length) {
      const empty = document.createElement("p");
      empty.className = "careers-empty-note";
      empty.textContent =
        "No active openings are currently published by the admin. You may submit a general internship / career application below.";
      openingsList.appendChild(empty);
    } else {
      activeOpenings.forEach((op) => {
        const card = document.createElement("div");
        card.className = "track-pill glass-card";
        card.textContent = `${op.title} (${op.type} • ${op.location})`;
        openingsList.appendChild(card);
      });
    }
  }

  positionSelect.replaceChildren();
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = "Select position / track";
  positionSelect.appendChild(placeholder);

  const optionsSource = activeOpenings.length
    ? activeOpenings.map((o) => ({ id: o.id, label: o.title }))
    : CAREER_CATEGORIES.map((c) => ({ id: "", label: c }));

  optionsSource.forEach((item) => {
    const opt = document.createElement("option");
    opt.value = item.label;
    opt.dataset.openingId = item.id || "";
    opt.textContent = item.label;
    positionSelect.appendChild(opt);
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!feedback) return;
    feedback.classList.remove("is-error", "is-success");

    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    const file = resumeInput?.files?.[0] || null;
    if (file) {
      if (!ALLOWED_RESUME_EXT.test(file.name)) {
        feedback.classList.add("is-error");
        feedback.textContent = "Please upload a PDF, DOC, or DOCX resume file.";
        return;
      }
      if (file.size > MAX_RESUME_BYTES) {
        feedback.classList.add("is-error");
        feedback.textContent = "Resume file size must be 5 MB or less.";
        return;
      }
    }

    const data = new FormData(form);
    const selectedOpt = positionSelect.options[positionSelect.selectedIndex];
    const openingId = selectedOpt?.dataset.openingId || null;

    const payload = {
      opening_id: openingId || null,
      applicant_name: String(data.get("applicantName") || "").trim(),
      email: String(data.get("email") || "").trim(),
      phone: String(data.get("phone") || "").trim(),
      location: String(data.get("location") || "").trim(),
      education: String(data.get("education") || "").trim(),
      skills: String(data.get("skills") || "").trim(),
      position_applied: String(data.get("position") || "").trim(),
      experience: String(data.get("experience") || "").trim(),
      cover_message: String(data.get("coverMessage") || "").trim(),
      resume_path: null,
    };

    if (!isSupabaseConfigured()) {
      feedback.classList.add("is-success");
      feedback.textContent =
        "Application validated (Supabase database & private resume storage connect during backend setup). Send directly via ";
      const mailLink = document.createElement("a");
      mailLink.href = `mailto:${APP_CONFIG.CONTACT_EMAIL}?subject=${encodeURIComponent(
        `Career Application: ${payload.position_applied} — ${payload.applicant_name}`
      )}&body=${encodeURIComponent(
        `Name: ${payload.applicant_name}\nEmail: ${payload.email}\nPhone: ${payload.phone}\nLocation: ${payload.location}\nEducation: ${payload.education}\nSkills: ${payload.skills}\nPosition: ${payload.position_applied}\nExperience: ${payload.experience}\n\nCover Message:\n${payload.cover_message}`
      )}`;
      mailLink.textContent = "Email to sakshiydv788@gmail.com";
      mailLink.style.fontWeight = "700";
      mailLink.style.textDecoration = "underline";
      feedback.appendChild(mailLink);
      feedback.append(".");
      return;
    }

    try {
      if (file) {
        const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const path = `applications/${Date.now()}-${cleanName}`;
        await uploadPrivateFile("resumes", path, file, false);
        payload.resume_path = path;
      }
      await insertCareerApplication(payload);
      feedback.classList.add("is-success");
      feedback.textContent = `Application submitted for ${payload.position_applied}. Thank you, ${payload.applicant_name}!`;
      form.reset();
    } catch (err) {
      feedback.classList.add("is-error");
      feedback.textContent = `Submission failed: ${err.message}`;
    }
  });
}

/* ==========================================================================
   6. Enquiry, Contact & Newsletter Forms
   ========================================================================== */
export function initPublicForms() {
  // Project Enquiry Form (with Cost Calculator metadata)
  const inquiryForm = document.getElementById("inquiry-form");
  const inquiryFeedback = document.getElementById("form-feedback");

  if (inquiryForm && inquiryFeedback) {
    inquiryForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      inquiryFeedback.classList.remove("is-error", "is-success");

      if (!inquiryForm.checkValidity()) {
        inquiryForm.reportValidity();
        inquiryFeedback.classList.add("is-error");
        inquiryFeedback.textContent =
          "Please fill in all required fields with a valid email address.";
        return;
      }

      const data = new FormData(inquiryForm);
      let featuresArr = [];
      try {
        featuresArr = JSON.parse(String(data.get("selectedFeatures") || "[]"));
      } catch {
        featuresArr = [];
      }

      const payload = {
        name: String(data.get("name") || "").trim(),
        business_name: String(data.get("business") || "").trim(),
        email: String(data.get("email") || "").trim(),
        phone: String(data.get("phone") || "").trim(),
        service_type: String(data.get("projectType") || "").trim(),
        complexity: String(data.get("complexity") || "").trim() || null,
        selected_features: Array.isArray(featuresArr) ? featuresArr : [],
        estimated_budget: String(data.get("estimatedBudget") || "").trim() || "Request a Custom Quote",
        details: String(data.get("details") || "").trim(),
      };

      const waUrl = buildWhatsAppUrl(
        `Hello SYQORVA TECHNOLOGIES,\nName: ${payload.name}\nBusiness: ${payload.business_name}\nService: ${payload.service_type}\nEstimate: ${payload.estimated_budget}\nDetails: ${payload.details}`
      );
      const mailUrl = `mailto:${APP_CONFIG.CONTACT_EMAIL}?subject=${encodeURIComponent(
        `Project Enquiry: ${payload.service_type} — ${payload.business_name}`
      )}&body=${encodeURIComponent(
        `Name: ${payload.name}\nBusiness: ${payload.business_name}\nEmail: ${payload.email}\nPhone: ${payload.phone}\nService: ${payload.service_type}\nBudget: ${payload.estimated_budget}\n\nDetails:\n${payload.details}`
      )}`;

      if (isSupabaseConfigured()) {
        try {
          await insertEnquiry(payload);
          inquiryFeedback.classList.add("is-success");
          inquiryFeedback.textContent = `Thank you, ${payload.name}. Your project enquiry has been saved securely — `;
          const waDirect = document.createElement("a");
          waDirect.href = waUrl;
          waDirect.target = "_blank";
          waDirect.rel = "noopener noreferrer";
          waDirect.textContent = "Continue on WhatsApp (+91 9303323177)";
          waDirect.style.fontWeight = "700";
          waDirect.style.textDecoration = "underline";
          inquiryFeedback.appendChild(waDirect);
          inquiryFeedback.append(".");
          inquiryForm.reset();
          return;
        } catch (err) {
          inquiryFeedback.classList.add("is-error");
          inquiryFeedback.textContent = `Could not save to database (${err.message}). `;
        }
      } else {
        inquiryFeedback.classList.add("is-success");
        inquiryFeedback.textContent = `Enquiry prepared for ${payload.name} (Supabase saves directly once configured). Send now via `;
      }

      const waLink = document.createElement("a");
      waLink.href = waUrl;
      waLink.target = "_blank";
      waLink.rel = "noopener noreferrer";
      waLink.textContent = "WhatsApp";
      waLink.style.fontWeight = "700";
      waLink.style.textDecoration = "underline";

      const mailLink = document.createElement("a");
      mailLink.href = mailUrl;
      mailLink.textContent = "Email";
      mailLink.style.fontWeight = "700";
      mailLink.style.textDecoration = "underline";

      inquiryFeedback.appendChild(waLink);
      inquiryFeedback.append(" or ");
      inquiryFeedback.appendChild(mailLink);
      inquiryFeedback.append(".");
    });
  }

  // Newsletter Form
  const newsletterForm = document.getElementById("newsletter-form");
  const newsletterFeedback = document.getElementById("newsletter-feedback");
  if (newsletterForm && newsletterFeedback) {
    newsletterForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      newsletterFeedback.classList.remove("is-error", "is-success");
      if (!newsletterForm.checkValidity()) {
        newsletterForm.reportValidity();
        return;
      }

      const email = String(new FormData(newsletterForm).get("email") || "").trim();
      const lang = document.documentElement.lang === "hi" ? "hi" : "en";

      if (!isSupabaseConfigured()) {
        newsletterFeedback.classList.add("is-error");
        newsletterFeedback.textContent =
          "Online subscription server is currently unavailable. Please contact sakshiydv788@gmail.com.";
        return;
      }

      try {
        await insertNewsletterSubscriber(email, lang);
        newsletterFeedback.classList.add("is-success");
        newsletterFeedback.textContent = "Subscribed successfully!";
        newsletterForm.reset();
      } catch (err) {
        newsletterFeedback.classList.add("is-error");
        newsletterFeedback.textContent =
          err.code === "23505"
            ? "This email is already subscribed."
            : `Subscription error: ${err.message}`;
      }
    });
  }

  // Simple Contact Message Form if present
  const contactMsgForm = document.getElementById("contact-message-form");
  const contactMsgFeedback = document.getElementById("contact-message-feedback");
  if (contactMsgForm && contactMsgFeedback) {
    contactMsgForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      contactMsgFeedback.classList.remove("is-error", "is-success");
      if (!contactMsgForm.checkValidity()) {
        contactMsgForm.reportValidity();
        return;
      }
      const data = new FormData(contactMsgForm);
      const payload = {
        name: String(data.get("name") || "").trim(),
        email: String(data.get("email") || "").trim(),
        phone: String(data.get("phone") || "").trim(),
        subject: String(data.get("subject") || "").trim(),
        message: String(data.get("message") || "").trim(),
      };
      if (!isSupabaseConfigured()) {
        contactMsgFeedback.classList.add("is-error");
        contactMsgFeedback.textContent =
          "Supabase database configuration required to save contact messages online.";
        return;
      }
      try {
        await insertContactMessage(payload);
        contactMsgFeedback.classList.add("is-success");
        contactMsgFeedback.textContent = "Message sent successfully!";
        contactMsgForm.reset();
      } catch (err) {
        contactMsgFeedback.classList.add("is-error");
        contactMsgFeedback.textContent = err.message;
      }
    });
  }
}

export function initPwaAppExperience() {
  const isCapacitor = Boolean(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  const isStandalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true ||
    isCapacitor;

  if ("serviceWorker" in navigator && !isCapacitor) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch(() => null);
    });
  }

  // Mobile bottom app navigation bar
  if (!document.getElementById("mobile-app-bar")) {
    const path = window.location.pathname;
    const navItems = [
      {
        href: "/",
        label: "Home",
        active: path === "/" || path === "/index.html",
        svg: '<path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9.5z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
      },
      {
        href: "/services/",
        label: "Services",
        active: path.startsWith("/services"),
        svg: '<rect x="3" y="3" width="7.5" height="7.5" rx="1.5" stroke="currentColor" stroke-width="1.8"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5" stroke="currentColor" stroke-width="1.8"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5" stroke="currentColor" stroke-width="1.8"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5" stroke="currentColor" stroke-width="1.8"/>',
      },
      {
        href: "/portfolio/",
        label: "Portfolio",
        active: path.startsWith("/portfolio"),
        svg: '<rect x="3" y="6" width="18" height="14" rx="2" stroke="currentColor" stroke-width="1.8"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" stroke="currentColor" stroke-width="1.8"/>',
      },
      {
        href: "/client/dashboard/",
        label: "Portal",
        active: path.startsWith("/client"),
        svg: '<circle cx="12" cy="8" r="3.5" stroke="currentColor" stroke-width="1.8"/><path d="M5 20a7 7 0 0 1 14 0" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
      },
    ];

    const bar = document.createElement("nav");
    bar.id = "mobile-app-bar";
    bar.className = "mobile-app-bar";
    bar.setAttribute("aria-label", "Mobile quick app navigation");

    navItems.forEach((item) => {
      const a = document.createElement("a");
      a.href = item.href;
      a.className = `mobile-app-link${item.active ? " is-active" : ""}`;
      if (item.active) a.setAttribute("aria-current", "page");
      a.innerHTML = `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">${item.svg}</svg><span>${item.label}</span>`;
      bar.appendChild(a);
    });

    document.body.appendChild(bar);
    document.body.classList.add("has-mobile-app-bar");
  }

  // Install App CTA when running in mobile/desktop browser (hidden when already installed)
  if (isStandalone) return;

  let deferredPrompt = null;
  const controls = document.querySelector(".header-controls");
  if (!controls || document.getElementById("pwa-install-btn")) return;

  const installBtn = document.createElement("button");
  installBtn.type = "button";
  installBtn.id = "pwa-install-btn";
  installBtn.className = "icon-pill-btn pwa-install-btn";
  installBtn.textContent = "Install App";
  installBtn.title = "Install SYQORVA App";

  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
  installBtn.hidden = !isIos;

  const navToggle = controls.querySelector(".nav-toggle");
  if (navToggle) {
    controls.insertBefore(installBtn, navToggle);
  } else {
    controls.appendChild(installBtn);
  }

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event;
    installBtn.hidden = false;
  });

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    installBtn.hidden = true;
    showToast("SYQORVA App installed successfully.", "success");
  });

  installBtn.addEventListener("click", async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice.catch(() => null);
      deferredPrompt = null;
      if (choice && choice.outcome === "accepted") {
        installBtn.hidden = true;
      }
      return;
    }
    if (isIos) {
      showToast("iPhone: Tap Share icon and choose 'Add to Home Screen'.", "info");
    } else {
      showToast("Open browser menu and select 'Install app' / 'Add to Home screen'.", "info");
    }
  });
}

export { PORTFOLIO_CATALOG, SERVICES_CATALOG };
