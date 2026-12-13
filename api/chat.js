/**
 * SYQORVA TECHNOLOGIES — Secure Serverless AI Endpoint
 * Compatible with Vercel / Netlify / Cloudflare Node runtimes.
 * Uses server-side environment variables only (GEMINI_API_KEY or OPENAI_API_KEY).
 * Never exposes API keys in client-side JavaScript.
 */

const SYSTEM_CONTEXT = `You are SYQORVA AI, the official assistant for SYQORVA TECHNOLOGIES ("Shaping the Future Through Technology.").
Founder: Sakshi Yadav (Founder & Web Solutions Developer).
Udyam Registration Number: UDYAM-UP-37-0038248.
Contact: +91 9303323177 | sakshiydv788@gmail.com.
Services: Website Development, E-commerce Development, Mobile App Development, Custom Software Development, CRM & ERP Development, AI Chatbot & Automation, SaaS Product Development, UI/UX & Graphic Design, SEO & Digital Marketing, Cloud & Database Solutions, IT Support & Maintenance, API Development & Integration.
Real Completed Client Projects:
1. Prakash Engineering Group (Crane Manufacturing & Engineering) - https://prakash-engineering-pe-erp.vercel.app
2. White Lotus Engineering and Hydraulic Works (Engineering & Hydraulic Works) - https://whitelotusengineeringandhydraulicwork.netlify.app/
3. Manglam Makeover (Beauty & Makeover, Orai, Uttar Pradesh) - Website URL pending.
Rules: Never invent client statistics, awards, years of experience, fake reviews, or unconfigured prices. Recommend relevant services, explain how to use the cost calculator or enquiry form, and offer WhatsApp (+91 9303323177) when helpful.`;

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const message = String(body.message || "").trim();
    const history = Array.isArray(body.history) ? body.history.slice(-8) : [];

    if (!message || message.length > 1200) {
      return res.status(400).json({ error: "Message must be between 1 and 1200 characters." });
    }

    const geminiKey = process.env.GEMINI_API_KEY;
    const openaiKey = process.env.OPENAI_API_KEY;

    if (!geminiKey && !openaiKey) {
      return res.status(200).json({
        configured: false,
        mode: "faq",
        reply: null,
      });
    }

    if (geminiKey) {
      const contents = [
        ...history.map((item) => ({
          role: item.role === "user" ? "user" : "model",
          parts: [{ text: String(item.text || "").slice(0, 800) }],
        })),
        { role: "user", parts: [{ text: message }] },
      ];

      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: SYSTEM_CONTEXT }] },
            contents,
          }),
        }
      );

      if (!resp.ok) {
        return res.status(502).json({ error: "Upstream AI provider request failed." });
      }

      const data = await resp.json();
      const text =
        data?.candidates?.[0]?.content?.parts?.[0]?.text ||
        "I could not generate a response right now. Please contact +91 9303323177.";
      return res.status(200).json({ configured: true, mode: "ai", reply: text });
    }

    const messages = [
      { role: "system", content: SYSTEM_CONTEXT },
      ...history.map((item) => ({
        role: item.role === "user" ? "user" : "assistant",
        content: String(item.text || "").slice(0, 800),
      })),
      { role: "user", content: message },
    ];

    const oaResp = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${openaiKey}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages,
        max_tokens: 350,
      }),
    });

    if (!oaResp.ok) {
      return res.status(502).json({ error: "Upstream AI provider request failed." });
    }

    const oaData = await oaResp.json();
    const reply =
      oaData?.choices?.[0]?.message?.content ||
      "I could not generate a response right now. Please contact +91 9303323177.";
    return res.status(200).json({ configured: true, mode: "ai", reply });
  } catch {
    return res.status(500).json({ error: "Internal server error" });
  }
}
