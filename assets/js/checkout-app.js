import { APP_CONFIG } from "./config.js";
import { createOrder, getCheckoutOrder, submitOrderUtr } from "./supabase-client.js";

const PACKAGES = {
  "micro-boost": {
    slug: "micro-boost",
    title: "Digital Card & WhatsApp Lead Booster",
    amount: 1250,
  },
  "starter-web": {
    slug: "starter-web",
    title: "48-Hour Business Website + Lead System",
    amount: 2500,
  },
  "growth-crm": {
    slug: "growth-crm",
    title: "Growth Website + CRM & Enquiry Portal",
    amount: 5000,
  },
};

let activeOrder = null;

function generateOrderCode() {
  const now = new Date();
  const stamp = now.toISOString().slice(0, 10).replace(/-/g, "");
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `SYQ-ORD-${stamp}-${suffix}`;
}

function renderActiveOrder(result) {
  const emptyBox = document.getElementById("rev-empty-checkout");
  const summaryBox = document.getElementById("rev-order-summary");
  if (!result?.found || !result.order) {
    emptyBox.hidden = false;
    summaryBox.hidden = true;
    return;
  }

  activeOrder = result.order;
  emptyBox.hidden = true;
  summaryBox.hidden = false;

  document.getElementById("sum-order-code").textContent = result.order.order_code;
  const statusEl = document.getElementById("sum-status");
  statusEl.textContent = result.order.status;
  statusEl.classList.toggle(
    "is-paid",
    ["VERIFIED_PAID", "IN_PROGRESS", "COMPLETED"].includes(result.order.status)
  );

  document.getElementById("sum-package").textContent = result.order.package_title;
  document.getElementById("sum-amount").textContent = `Rs.${Number(result.order.amount_inr).toLocaleString("en-IN")}`;
  document.getElementById("sum-customer").textContent = [
    result.order.customer_name,
    result.order.business_name,
    result.order.customer_email,
    result.order.utr_reference ? `UTR: ${result.order.utr_reference}` : "",
  ]
    .filter(Boolean)
    .join(" • ");

  const qrImg = document.getElementById("rev-qr-image");
  const qrFallback = document.getElementById("rev-qr-unconfigured");
  const qrLabel = document.getElementById("qr-title-label");
  const qrInstructions = document.getElementById("qr-instructions");

  if (result.payment_qr?.is_active && result.payment_qr?.qr_image_data) {
    qrImg.src = result.payment_qr.qr_image_data;
    qrImg.hidden = false;
    qrFallback.hidden = true;
    qrLabel.textContent = result.payment_qr.qr_label || "SYQORVA TECHNOLOGIES • Paytm Business UPI";
    qrInstructions.textContent =
      result.payment_qr.instructions ||
      `Pay exact amount Rs.${result.order.amount_inr} using Paytm / PhonePe / GPay and submit your UTR below.`;
  } else {
    qrImg.hidden = true;
    qrFallback.hidden = false;
    qrInstructions.textContent = "";
    const waText = encodeURIComponent(
      `Hello SYQORVA TECHNOLOGIES, I placed order ${result.order.order_code} (${result.order.package_title}, Rs.${result.order.amount_inr}). Please share your Paytm UPI QR to complete payment.`
    );
    document.getElementById("rev-wa-fallback").href =
      `https://wa.me/${APP_CONFIG.WHATSAPP_NUMBER}?text=${waText}`;
  }

  const utrInput = document.getElementById("utr-input");
  if (result.order.utr_reference && !utrInput.value) {
    utrInput.value = result.order.utr_reference;
  }

  const url = new URL(window.location.href);
  url.searchParams.set("order", result.order.order_code);
  url.searchParams.set("email", result.order.customer_email);
  window.history.replaceState({}, "", url.toString());
}

document.addEventListener("DOMContentLoaded", async () => {
  const params = new URLSearchParams(window.location.search);
  const pkgParam = params.get("pkg");
  const pkgSelect = document.getElementById("ord-pkg");
  if (pkgParam && PACKAGES[pkgParam] && pkgSelect) {
    pkgSelect.value = pkgParam;
  }

  const orderParam = params.get("order");
  const emailParam = params.get("email");
  if (orderParam && emailParam) {
    document.getElementById("trk-code").value = orderParam;
    document.getElementById("trk-email").value = emailParam;
    try {
      const res = await getCheckoutOrder(orderParam, emailParam);
      renderActiveOrder(res);
    } catch {
      // Ignore silent auto-load error
    }
  }

  document.getElementById("rev-order-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fb = document.getElementById("rev-order-feedback");
    fb.textContent = "Creating order in SYQORVA CRM...";
    const pkgSlug = pkgSelect.value;
    const pkg = PACKAGES[pkgSlug] || PACKAGES["starter-web"];
    const orderCode = generateOrderCode();
    try {
      const res = await createOrder({
        order_code: orderCode,
        customer_name: document.getElementById("ord-name").value.trim(),
        business_name: document.getElementById("ord-biz").value.trim(),
        customer_email: document.getElementById("ord-email").value.trim(),
        customer_phone: document.getElementById("ord-phone").value.trim(),
        package_slug: pkg.slug,
        package_title: pkg.title,
        amount_inr: pkg.amount,
        payment_notes: document.getElementById("ord-notes").value.trim(),
      });
      fb.textContent = `Order ${orderCode} created! Complete UPI verification on the right.`;
      document.getElementById("trk-code").value = orderCode;
      document.getElementById("trk-email").value = document.getElementById("ord-email").value.trim();
      renderActiveOrder(res);
      document.getElementById("rev-active-order-panel").scrollIntoView({ behavior: "smooth", block: "nearest" });
    } catch (err) {
      fb.textContent = err.message || "Could not create order right now.";
    }
  });

  document.getElementById("rev-track-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fb = document.getElementById("rev-track-feedback");
    const code = document.getElementById("trk-code").value.trim();
    const email = document.getElementById("trk-email").value.trim();
    fb.textContent = "Checking order status...";
    try {
      const res = await getCheckoutOrder(code, email);
      if (!res?.found) {
        fb.textContent = "No order matched that Order ID and Email.";
        return;
      }
      fb.textContent = `Loaded ${res.order.order_code} (${res.order.status}).`;
      renderActiveOrder(res);
    } catch (err) {
      fb.textContent = err.message || "Unable to fetch order status.";
    }
  });

  document.getElementById("rev-utr-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!activeOrder) return;
    const fb = document.getElementById("rev-utr-feedback");
    fb.textContent = "Submitting UTR reference...";
    try {
      const utr = document.getElementById("utr-input").value.trim();
      const note = document.getElementById("utr-note").value.trim();
      await submitOrderUtr(activeOrder.order_code, activeOrder.customer_email, utr, note);
      const refreshed = await getCheckoutOrder(activeOrder.order_code, activeOrder.customer_email);
      renderActiveOrder(refreshed);
      fb.textContent =
        "UTR recorded! Status is PENDING_VERIFICATION until independently confirmed against merchant Paytm/bank credit.";
    } catch (err) {
      fb.textContent = err.message || "Could not submit UTR reference.";
    }
  });
});
