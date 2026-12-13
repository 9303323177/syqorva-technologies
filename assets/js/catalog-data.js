/**
 * SYQORVA TECHNOLOGIES — Shared Services, Portfolio & Calculator Catalog Data
 * Serves as the single source of truth across homepage, /services/, /portfolio/,
 * Smart Cost Calculator, and SYQORVA AI FAQ fallback.
 */

export const SERVICES_CATALOG = [
  {
    slug: "website-development",
    num: "01",
    title: "Website Development",
    summary: "Business, corporate, portfolio, landing page, and educational websites built for speed and clarity.",
    description:
      "We design and develop responsive, SEO-ready websites tailored to showcase your brand, products, and inquiry channels reliably across desktop, tablet, and mobile devices.",
    features: [
      "Business & Corporate Websites",
      "Portfolio & Personal Websites",
      "High-Conversion Landing Pages",
      "Educational & Institutional Websites",
      "Responsive Mobile-First Architecture",
    ],
    benefits: [
      "Builds immediate business credibility for Indian and international clients",
      "Fast page loading with accessible semantic markup",
      "Direct enquiry capture via forms and WhatsApp integration",
    ],
    process: [
      "Requirement & Brand Discovery",
      "Wireframing & Responsive UI Design",
      "Frontend & CMS/Database Development",
      "Cross-Device QA & Launch",
    ],
    faqs: [
      {
        q: "Will my website work cleanly on mobile phones and tablets?",
        a: "Yes. Every website is built with responsive layouts and tested across desktop, tablet, and mobile viewports.",
      },
      {
        q: "Can I request a custom quote before starting?",
        a: "Yes. Use our Smart Project Cost Calculator or contact form to share your exact page and feature requirements.",
      },
    ],
  },
  {
    slug: "ecommerce-development",
    num: "02",
    title: "E-commerce Development",
    summary: "Online stores with product catalogues, inventory management, cart checkout, and payment gateways.",
    description:
      "Complete online shopping websites engineered to manage products, inventory, shopping carts, secure payment gateways, and streamlined order workflows.",
    features: [
      "Online Shopping Websites",
      "Product & Inventory Management",
      "Shopping Cart & Checkout Flows",
      "Payment Gateway Integration",
      "Order Management Systems",
    ],
    benefits: [
      "Enables 24/7 digital product discovery and ordering",
      "Centralizes stock levels and customer order tracking",
      "Supports scalable catalog growth for shops and manufacturers",
    ],
    process: [
      "Catalog & Order Workflow Mapping",
      "Storefront UI & Product Architecture",
      "Cart, Payment Gateway & Admin Integration",
      "Checkout Testing & Production Launch",
    ],
    faqs: [
      {
        q: "Can we manage products and orders ourselves after launch?",
        a: "Yes. We provide an admin interface to add products, update stock, and track order statuses.",
      },
      {
        q: "Do you integrate Indian and international payment gateways?",
        a: "Yes, payment gateways can be integrated based on your merchant account and business requirements.",
      },
    ],
  },
  {
    slug: "mobile-app-development",
    num: "03",
    title: "Mobile App Development",
    summary: "Android, business, e-commerce, customer, and web-app-to-mobile solutions.",
    description:
      "Purpose-built mobile applications for Android and cross-platform business workflows, connecting customers and teams directly with your cloud services.",
    features: [
      "Android Applications",
      "Internal Business Applications",
      "E-commerce Mobile Apps",
      "Customer Service & Booking Apps",
      "Web App to Mobile App Solutions",
    ],
    benefits: [
      "Puts your services and ordering directly on customers' phones",
      "Supports push notifications and authenticated customer access",
      "Synchronizes data cleanly with your web dashboard and database",
    ],
    process: [
      "Use-Case & Screen Flow Specification",
      "Mobile UI/UX Prototyping",
      "App Engineering & API Integration",
      "Device Testing & Release Packaging",
    ],
    faqs: [
      {
        q: "Can an existing web application be paired with a mobile app?",
        a: "Yes. We build API-connected mobile experiences and Web-App-to-Mobile solutions that share the same backend.",
      },
    ],
  },
  {
    slug: "custom-software-development",
    num: "04",
    title: "Custom Software Development",
    summary: "Tailored business software, billing & invoicing, HR/payroll, and institutional management systems.",
    description:
      "Bespoke web-based and operational software crafted around your exact internal workflows rather than forcing your team into rigid templates.",
    features: [
      "Custom Business Software",
      "Billing & Invoice Software",
      "HR & Payroll Management Tools",
      "School / College Management Systems",
      "Role-Based Access Control",
    ],
    benefits: [
      "Reduces manual spreadsheet errors and repetitive data entry",
      "Aligns directly with your approval and reporting structure",
      "Enforces secure role-based access for staff and management",
    ],
    process: [
      "Operational Audit & Data Modeling",
      "Role & Permission Matrix Design",
      "Full-Stack Application Build",
      "User Acceptance Testing & Deployment",
    ],
    faqs: [
      {
        q: "Can different staff roles have separate permissions?",
        a: "Yes. Role-based permissions ensure each user only accesses authorized modules and records.",
      },
    ],
  },
  {
    slug: "crm-erp-development",
    num: "05",
    title: "CRM & ERP Development",
    summary: "Lead pipelines, customer records, inventory, quotations, and enterprise resource dashboards.",
    description:
      "Centralized CRM and ERP platforms helping manufacturers, traders, and service companies track enquiries, quotations, stock, and project delivery in one system.",
    features: [
      "Lead & Enquiry Pipeline Tracking",
      "Quotation & Order Workflows",
      "Inventory & Procurement Modules",
      "Department Dashboards & Reporting",
      "Audit Trails & Role Security",
    ],
    benefits: [
      "Prevents lost customer leads and delayed follow-ups",
      "Provides real-time visibility across operations and orders",
      "Integrates seamlessly with website enquiry forms",
    ],
    process: [
      "Workflow & Entity Relationship Mapping",
      "Database Schema & RLS Setup",
      "Dashboard & Module Engineering",
      "Team Onboarding & Support",
    ],
    faqs: [
      {
        q: "Can website enquiries automatically enter the CRM?",
        a: "Yes. Enquiries submitted on your website can flow directly into your CRM dashboard.",
      },
    ],
  },
  {
    slug: "ai-chatbot-automation",
    num: "06",
    title: "AI Chatbot & Automation",
    summary: "Intelligent chatbots, WhatsApp automation, lead capture, and automated workflow reporting.",
    description:
      "Practical automation tools—from interactive FAQ/AI assistants and WhatsApp enquiry flows to automated reporting and lead routing.",
    features: [
      "Website AI & FAQ Chatbots",
      "WhatsApp Enquiry Automation",
      "Lead Capture & Status Routing",
      "Automated Operational Reports",
      "Webhook & Workflow Automation",
    ],
    benefits: [
      "Responds to customer questions around the clock",
      "Captures structured project leads without manual back-and-forth",
      "Reduces repetitive administrative tasks for small teams",
    ],
    process: [
      "Conversation & Workflow Mapping",
      "Knowledge Base & API Setup",
      "Fallback & Guardrail Testing",
      "Production Deployment & Monitoring",
    ],
    faqs: [
      {
        q: "What happens if we don't configure a paid AI API key yet?",
        a: "Your assistant safely runs in transparent FAQ mode using your curated knowledge base and directs visitors to your enquiry form or WhatsApp.",
      },
    ],
  },
  {
    slug: "saas-product-development",
    num: "07",
    title: "SaaS Product Development",
    summary: "Multi-tenant platforms, subscription portals, admin consoles, and custom online software products.",
    description:
      "End-to-end engineering for subscription-based online software products featuring multi-user isolation, admin panels, and customer self-service portals.",
    features: [
      "Multi-User Tenant Isolation (RLS)",
      "Subscription & Plan Architecture",
      "Admin Control Consoles",
      "Customer Self-Service Portals",
      "Scalable Cloud Database Design",
    ],
    benefits: [
      "Turns domain expertise into a scalable recurring software product",
      "Enforces strict tenant data isolation at the database level",
      "Built for iterative MVP launch and feature expansion",
    ],
    process: [
      "MVP Scope & Multi-Tenant Architecture",
      "Auth, Billing & Portal Design",
      "Core SaaS Engineering",
      "Security Review & Launch",
    ],
    faqs: [
      {
        q: "How is customer data separated in a multi-user SaaS platform?",
        a: "We enforce Row Level Security (RLS) policies in PostgreSQL so users can only access their own organization's records.",
      },
    ],
  },
  {
    slug: "ui-ux-graphic-design",
    num: "08",
    title: "UI/UX & Graphic Design",
    summary: "Modern website UI/UX, mobile app interfaces, logos, brand identity, and social creatives.",
    description:
      "Clean, futuristic visual design systems engineered for readability, accessibility, and cohesive brand identity across web, mobile, and social channels.",
    features: [
      "Website & Web App UI/UX",
      "Mobile Application Interfaces",
      "Logo Design & Brand Guidelines",
      "Color, Typography & Component Systems",
      "Social Media & Marketing Creatives",
    ],
    benefits: [
      "Creates an authoritative first impression for visitors",
      "Improves navigation clarity and task completion",
      "Maintains consistent branding across every customer touchpoint",
    ],
    process: [
      "Brand Positioning & Visual Direction",
      "Information Architecture & Wireframes",
      "High-Fidelity UI & Design Tokens",
      "Developer Handoff & QA",
    ],
    faqs: [
      {
        q: "Do you support both light and dark UI themes?",
        a: "Yes. We design accessible contrast palettes supporting both dark and light interfaces.",
      },
    ],
  },
  {
    slug: "seo-digital-marketing",
    num: "09",
    title: "SEO & Digital Marketing",
    summary: "Technical SEO, content optimization, social media management, and business profile support.",
    description:
      "Structured search engine optimization, semantic metadata, sitemaps, and digital presence optimization to help real businesses get discovered online.",
    features: [
      "Technical & On-Page SEO",
      "Sitemap, Robots & Open Graph Setup",
      "Social Media Content Management",
      "Google Business Profile Support (eligibility permitting)",
      "Website Traffic & Speed Optimization",
    ],
    benefits: [
      "Improves search engine crawlability and indexing clarity",
      "Presents rich link previews across social and messaging apps",
      "Aligns site content with real customer search intent",
    ],
    process: [
      "Technical & Metadata Audit",
      "Keyword & Content Structuring",
      "Schema, Sitemap & Speed Tuning",
      "Ongoing Review & Updates",
    ],
    faqs: [
      {
        q: "Do you guarantee specific search rankings?",
        a: "No ethical agency guarantees fixed search rankings; we implement technical best practices, clean metadata, and fast performance.",
      },
    ],
  },
  {
    slug: "cloud-database-solutions",
    num: "10",
    title: "Cloud & Database Solutions",
    summary: "PostgreSQL database architecture, cloud deployment, private storage, and backup security.",
    description:
      "Reliable cloud hosting setup, relational database modeling, Row Level Security permissions, and private file storage for modern business platforms.",
    features: [
      "PostgreSQL & Supabase Architecture",
      "Row Level Security (RLS) Policies",
      "Private File & Document Storage",
      "Cloud Deployment & DNS Setup",
      "Automated Backup & Access Controls",
    ],
    benefits: [
      "Protects sensitive client and business records at the database layer",
      "Works seamlessly with free-tier and scalable cloud hosting",
      "Ensures clean relational integrity across growing datasets",
    ],
    process: [
      "Data Modeling & Access Control Design",
      "Schema & Storage Provisioning",
      "Security Policy Testing",
      "Cloud Deployment & Documentation",
    ],
    faqs: [
      {
        q: "Can this run on cost-effective or free-tier cloud hosting?",
        a: "Yes. We architect projects to run cleanly on free-tier friendly stacks such as Vercel, Netlify, and Supabase.",
      },
    ],
  },
  {
    slug: "it-support-maintenance",
    num: "11",
    title: "IT Support & Maintenance",
    summary: "Ongoing website maintenance, bug fixing, software updates, security checks, and backups.",
    description:
      "Dependable post-launch technical support keeping your websites, software tools, and databases updated, secure, and running smoothly.",
    features: [
      "Routine Website Updates & Content Edits",
      "Bug Diagnosis & Resolution",
      "Dependency & Security Updates",
      "Technical Troubleshooting",
      "Scheduled Backup Verification",
    ],
    benefits: [
      "Prevents downtime and broken links as your business evolves",
      "Keeps forms, SSL, and integrations working reliably",
      "Gives your team a single responsive technical point of contact",
    ],
    process: [
      "Baseline Health & Security Check",
      "Issue Tracking & Priority Resolution",
      "Scheduled Updates & Backups",
      "Monthly Status Summary",
    ],
    faqs: [
      {
        q: "Can you maintain a website built by another developer?",
        a: "Yes, after an initial codebase review to assess its structure and dependencies.",
      },
    ],
  },
  {
    slug: "api-development-integration",
    num: "12",
    title: "API Development & Integration",
    summary: "REST/serverless APIs, third-party integrations, webhooks, and secure backend endpoints.",
    description:
      "Secure backend endpoints and API integrations connecting your website, mobile apps, payment gateways, WhatsApp links, and AI providers without exposing secrets.",
    features: [
      "Serverless REST API Endpoints",
      "Payment, Email & Webhook Integrations",
      "Third-Party SaaS & AI Provider Proxies",
      "Input Validation & Error Handling",
      "Server-Side Environment Secret Management",
    ],
    benefits: [
      "Keeps private API keys strictly off client browsers",
      "Connects disconnected software tools automatically",
      "Provides clean JSON contracts for web and mobile clients",
    ],
    process: [
      "API Contract & Security Design",
      "Serverless Endpoint Implementation",
      "Validation & Error-Path Testing",
      "Production Environment Configuration",
    ],
    faqs: [
      {
        q: "How are API keys kept secure?",
        a: "Sensitive keys are stored exclusively in server-side environment variables and never placed in frontend JavaScript.",
      },
    ],
  },
];

export const PORTFOLIO_CATALOG = [
  {
    slug: "prakash-engineering-group",
    title: "Prakash Engineering Group",
    industry: "Crane Manufacturing & Engineering",
    category: "engineering",
    projectType: "Business Website / Web Solutions",
    location: "Bhilai, Chhattisgarh, India",
    websiteUrl: "https://prakash-engineering-pe-erp.vercel.app",
    screenshotUrl: "/assets/images/prakash-engineering.png",
    description:
      "Business website and digital product catalogue showcasing EOT, gantry, and special-purpose cranes, industrial components, installation and maintenance services, technical modules, and direct quotation workflows.",
    highlights: [
      "Structured product catalogue covering EOT, Gantry & Special Purpose Cranes",
      "Technical engineering & crane sensor knowledge sections",
      "Direct quotation, PDF catalogue, and WhatsApp sharing workflows",
      "Responsive interface across desktop, tablet, and mobile devices",
    ],
  },
  {
    slug: "white-lotus-engineering",
    title: "White Lotus Engineering and Hydraulic Works",
    industry: "Engineering & Hydraulic Works",
    category: "engineering",
    projectType: "Business Website / Web Solutions",
    location: "Pithampur, Madhya Pradesh, India",
    websiteUrl: "https://whitelotusengineeringandhydraulicwork.netlify.app/",
    screenshotUrl: "/assets/images/white-lotus-hydraulic.png",
    description:
      "Business website built for an engineering and hydraulic works company, presenting hydraulic cylinder manufacturing, heavy machinery repair, engine-to-motor conversion workflows, safety standards, and quotation channels.",
    highlights: [
      "Showcase of hydraulic repair, cylinder manufacturing & HPU capabilities",
      "Dedicated Engine-to-Motor conversion workflow presentation",
      "Equipment specialization & safety procedure sections",
      "Direct helpline calling, WhatsApp & quotation request form",
    ],
  },
  {
    slug: "manglam-makeover",
    title: "Manglam Makeover",
    industry: "Beauty & Makeover",
    category: "beauty-lifestyle",
    projectType: "Business Website",
    location: "Orai, Uttar Pradesh",
    websiteUrl: "",
    screenshotUrl: "/assets/images/manglam-makeover.jpg",
    description:
      "Dedicated business website designed for a beauty, makeup, and makeover studio in Orai, Uttar Pradesh, presenting studio services, styling offerings, and client inquiry details in an elegant layout.",
    highlights: [
      "Tailored beauty, makeup, and makeover studio presence for Orai, Uttar Pradesh",
      "Clear service presentation for bridal and studio offerings",
      "Mobile-friendly inquiry and appointment discovery layout",
      "Live website URL pending final domain deployment",
    ],
  },
];

export const CALCULATOR_CONFIG = {
  projectTypes: [
    { label: "Business Website", group: "Website" },
    { label: "E-commerce Website", group: "Website" },
    { label: "Portfolio Website", group: "Website" },
    { label: "Landing Page", group: "Website" },
    { label: "Android App", group: "Mobile Application" },
    { label: "Custom Web Application", group: "Software" },
    { label: "CRM / ERP Software", group: "Software" },
    { label: "AI Chatbot", group: "Software" },
    { label: "SaaS Platform", group: "Software" },
    { label: "Custom Software", group: "Software" },
  ],
  featureGroups: {
    Website: [
      { key: "web_responsive", label: "Responsive design" },
      { key: "web_admin", label: "Admin panel" },
      { key: "web_contact", label: "Contact form" },
      { key: "web_blog", label: "Blog" },
      { key: "web_payment", label: "Payment gateway" },
      { key: "web_database", label: "Database" },
      { key: "web_login", label: "User login" },
    ],
    "Mobile Application": [
      { key: "mob_auth", label: "User authentication" },
      { key: "mob_push", label: "Push notifications" },
      { key: "mob_admin", label: "Admin panel" },
      { key: "mob_api", label: "API integration" },
      { key: "mob_database", label: "Database" },
      { key: "mob_payment", label: "Payment gateway" },
    ],
    Software: [
      { key: "soft_multiuser", label: "Multiple users" },
      { key: "soft_rbac", label: "Role-based permissions" },
      { key: "soft_reports", label: "Reports" },
      { key: "soft_dashboard", label: "Dashboard" },
      { key: "soft_inventory", label: "Inventory" },
      { key: "soft_billing", label: "Billing" },
      { key: "soft_crm", label: "CRM integration" },
    ],
  },
  complexities: ["Basic", "Standard", "Advanced", "Enterprise"],
  additionalRequirements: [
    { key: "add_uiux", label: "UI/UX Design" },
    { key: "add_seo", label: "SEO" },
    { key: "add_maintenance", label: "Maintenance" },
    { key: "add_hosting", label: "Hosting Setup" },
    { key: "add_domain", label: "Domain Setup" },
    { key: "add_security", label: "Security" },
    { key: "add_automation", label: "Automation" },
  ],
};

export const CAREER_CATEGORIES = [
  "Web Development Intern",
  "Frontend Development Intern",
  "Backend Development Intern",
  "UI/UX Design Intern",
  "Software Development Intern",
  "Digital Marketing Intern",
  "Business Development Intern",
];
