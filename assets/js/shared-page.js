/**
 * SYQORVA TECHNOLOGIES — Shared Subpage & Motion Initialization
 * Used on /services/, /portfolio/, /admin/, /client/dashboard/, and 404.html.
 */

import {
  initChatbot,
  initLanguageToggle,
  initPwaAppExperience,
  initThemeToggle,
  prefersReducedMotion,
} from "./features.js?v=20261213b";

export function initNavigation() {
  const toggle = document.querySelector(".nav-toggle");
  const nav = document.getElementById("primary-nav");
  if (!toggle || !nav) return;

  const setOpen = (open) => {
    toggle.setAttribute("aria-expanded", String(open));
    nav.classList.toggle("is-open", open);
  };

  toggle.addEventListener("click", () => {
    setOpen(toggle.getAttribute("aria-expanded") !== "true");
  });

  nav.querySelectorAll("a").forEach((a) =>
    a.addEventListener("click", () => setOpen(false))
  );

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && nav.classList.contains("is-open")) {
      setOpen(false);
      toggle.focus();
    }
  });
}

export function initScrollReveals() {
  const items = Array.from(document.querySelectorAll("[data-reveal]"));
  if (
    !items.length ||
    prefersReducedMotion() ||
    !("IntersectionObserver" in window)
  ) {
    return;
  }

  document.documentElement.classList.add("js-reveal-ready");

  const observer = new IntersectionObserver(
    (entries) => {
      let idx = 0;
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.style.transitionDelay = `${Math.min(idx * 50, 200)}ms`;
          entry.target.classList.add("is-revealed");
          observer.unobserve(entry.target);
          idx += 1;
        }
      });
    },
    { threshold: 0.08, rootMargin: "0px 0px -30px 0px" }
  );

  items.forEach((el) => observer.observe(el));
}

export function initCardTiltAndSpotlight() {
  if (
    prefersReducedMotion() ||
    !window.matchMedia("(pointer: fine)").matches
  ) {
    return;
  }

  document.querySelectorAll(".glass-card").forEach((card) => {
    const canTilt = card.hasAttribute("data-tilt");
    card.addEventListener("pointermove", (e) => {
      const rect = card.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      card.style.setProperty("--mx", `${x.toFixed(1)}px`);
      card.style.setProperty("--my", `${y.toFixed(1)}px`);

      if (canTilt) {
        const px = (x / Math.max(1, rect.width) - 0.5) * 2;
        const py = (y / Math.max(1, rect.height) - 0.5) * 2;
        card.style.transform = `perspective(1000px) rotateX(${(-py * 4).toFixed(2)}deg) rotateY(${(px * 4).toFixed(2)}deg) translate3d(0, -4px, 0)`;
      }
    });

    card.addEventListener("pointerleave", () => {
      if (canTilt) card.style.transform = "";
    });
  });
}

export function supportsWebGL() {
  try {
    const testCanvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (testCanvas.getContext("webgl2") ||
          testCanvas.getContext("webgl") ||
          testCanvas.getContext("experimental-webgl"))
    );
  } catch {
    return false;
  }
}

export function isLowEndEnvironment() {
  const conn = navigator.connection;
  if (conn && conn.saveData) return true;
  if (
    typeof navigator.hardwareConcurrency === "number" &&
    navigator.hardwareConcurrency <= 2 &&
    typeof navigator.deviceMemory === "number" &&
    navigator.deviceMemory <= 2
  ) {
    return true;
  }
  return false;
}

let universeController = null;

export function setUniversePaused(paused) {
  if (universeController) universeController.setPaused(paused);
}

export function initUniverseBackgroundLazy() {
  const bg = document.getElementById("ambient-bg");
  const canvas = document.getElementById("universe-3d-canvas");
  if (!bg || !canvas) return;

  if (prefersReducedMotion() || !supportsWebGL() || isLowEndEnvironment()) {
    bg.dataset.universeState = "fallback";
    return;
  }

  const schedule = window.requestIdleCallback
    ? (cb) => window.requestIdleCallback(cb, { timeout: 450 })
    : (cb) => window.setTimeout(cb, 30);

  schedule(async () => {
    try {
      const { initUniverseBackground } = await import("./universe-bg.js?v=20261212e");
      universeController = initUniverseBackground({
        canvas,
        onReady: () => {
          bg.dataset.universeState = "ready";
        },
        onError: () => {
          bg.dataset.universeState = "fallback";
        },
      });
    } catch {
      bg.dataset.universeState = "fallback";
    }
  });
}

export function initScrollProgressBar() {
  if (document.getElementById("scroll-progress-bar")) return;
  const bar = document.createElement("div");
  bar.id = "scroll-progress-bar";
  bar.className = "scroll-progress-bar";
  bar.setAttribute("aria-hidden", "true");
  document.body.prepend(bar);

  const update = () => {
    const doc = document.documentElement;
    const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
    const ratio = Math.max(0, Math.min(1, window.scrollY / maxScroll));
    bar.style.transform = `scaleX(${ratio.toFixed(4)})`;
  };
  window.addEventListener("scroll", update, { passive: true });
  window.addEventListener("resize", update, { passive: true });
  update();
}

export function initSharedPageChrome() {
  initThemeToggle();
  initLanguageToggle();
  initNavigation();
  initScrollProgressBar();
  initScrollReveals();
  initCardTiltAndSpotlight();
  initChatbot();
  initPwaAppExperience();
  initUniverseBackgroundLazy();

  const yearEl = document.getElementById("current-year");
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());
}
