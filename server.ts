/**
 * server.ts — DIGIVERSE / VisaChecker BD
 * প্রোডাকশন ব্যাকএন্ড। আগের ভার্সনে কোনো ডেটাবেস/লগইন/ইমেইল ছিল না এবং
 * Gemini API key ব্রাউজারে চলে যেত — সবই এখন সার্ভারে।
 */
import "dotenv/config";
import express from "express";
import path from "path";
import fs from "fs";
import { createServer } from "http";
import { Server } from "socket.io";
import cookieParser from "cookie-parser";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import nodemailer from "nodemailer";
import { GoogleGenAI, Type } from "@google/genai";
import * as DB from "./db";
import * as AFF from "./affiliate";
import { PAGE_FAQ_JSONLD } from "./seoJsonLd";
/* নিবন্ধের HTML সার্ভারেই তৈরি করতে — ব্রাউজার/JS ছাড়াও পড়া যায় (crawler prerender) */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SeoPage, SEO_PAGES, type SeoRoute } from "./components/SeoPages";
/* কোন ঠিকানা "আসল" তা সার্ভার আর ক্লায়েন্ট একই ডেটা থেকে মেলায় (নিচে ৪০৪
   হ্যান্ডলার দেখুন) — হাতে লেখা আলাদা তালিকা রাখা হয়নি। */
import { isCountrySlug } from "./components/CountryGuides";

const PORT = Number(process.env.PORT || 3000);
const PROD = process.env.NODE_ENV === "production";
const app = express();
const httpServer = createServer(app);
/* socket.io — শুধু আমাদের নিজের origin থেকে, credential সহ (cross-site hijack বন্ধ) */
const ALLOWED_ORIGINS = (() => {
  const set = new Set<string>();
  const base = process.env.PUBLIC_BASE_URL || "https://visacheckerbd.com";
  set.add(base);
  try {
    const u = new URL(base);
    set.add(`${u.protocol}//${u.host}`);
    set.add(`${u.protocol}//www.${u.host}`);
  } catch {
    /* base ভুল হলে শুধু নিচের ফলব্যাক থাকবে */
  }
  set.add("http://localhost:3100");
  set.add("http://127.0.0.1:3200");
  return [...set];
})();
const io = new Server(httpServer, {
  cors: {
    origin: (origin, cb) => cb(null, !origin || ALLOWED_ORIGINS.includes(origin)),
    credentials: true,
  },
});

app.set("trust proxy", 1);
app.use(express.json({ limit: "16mb" }));
app.use(cookieParser());

/* ---- নিরাপত্তা হেডার (helmet-এর হালকা বিকল্প — বাইরের প্যাকেজ লাগে না) ---- */
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "geolocation=(), microphone=(), camera=()");
  res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  res.setHeader("X-XSS-Protection", "0");
  res.setHeader(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      // cdn.tailwindcss.com দরকার (স্টাইল রানটাইমে তৈরি হয়) — Play CDN eval ব্যবহার করে
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://cdn.tailwindcss.com https://www.googletagmanager.com https://esm.sh",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' data: https://fonts.gstatic.com",
      "img-src 'self' data: blob: https:",
      "connect-src 'self' ws: wss: https://www.google-analytics.com https://*.google-analytics.com https://analytics.google.com https://*.analytics.google.com https://www.google.com https://stats.g.doubleclick.net https://*.doubleclick.net https://www.googletagmanager.com",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "object-src 'none'",
    ].join("; ")
  );
  next();
});

/* ============================ সাধারণ পরিসংখ্যান ============================ */
/* কতজন এলো, কতজন ফ্রি চেক করল, কতজন অর্ডার শুরু করল — শুধু সংখ্যা।
   কারও নাম/ফোন/আইপি সম্পূর্ণ আকারে রাখা হয় না (হ্যাশ করা হয়)। */
function visitorHash(req: any): string {
  try {
    // req.ip (trust proxy দিয়ে যাচাই করা) — raw X-Forwarded-For নয়, নইলে হেডার জাল করে হিসাব নষ্ট করা যায়
    const ip = String(req.ip || "").trim();
    const ua = String(req.headers["user-agent"] || "");
    const day = new Date().toISOString().slice(0, 10);
    return crypto.createHash("sha256").update(`${ip}|${ua}|${day}`).digest("hex").slice(0, 16);
  } catch {
    return "x";
  }
}
app.use((req, _res, next) => {
  try {
    const isPublicPage =
      req.method === "GET" &&
      // /r/<এফিলিয়েট কোড> আলাদা হিসাবে যায় (affiliate_clicks) — পেজ-ভিউয়ের সংখ্যা নষ্ট হয় না
      !/^\/(api|assets|u|r|socket\.io|sitemap|robots|favicon)/.test(req.path) &&
      !/\.[a-z0-9]{2,5}$/i.test(req.path);
    if (isPublicPage) {
      const src = String(req.query.src || "").slice(0, 40);
      const r = String(req.query.r || "").toLowerCase().slice(0, 40);
      DB.logEvent("page_view", {
        path: req.path,
        ref: String(req.headers.referer || "").slice(0, 200),
        ipHash: visitorHash(req),
        meta: src || r ? { src: src || null, r: r || null } : undefined,
      });
      // ইমেইল ক্যাম্পেইনের লিংক হলে — কে ক্লিক করল তা হিসাবে লেখা হয়
      if (/^[a-f0-9]{16,}$/.test(r)) {
        DB.logEvent("campaign_visit", { ipHash: visitorHash(req), meta: { src: src || null, r } });
        DB.campaignMarkVisit(r);
      }
    }
  } catch {
    /* হিসাব রাখতে গিয়ে যেন সাইটের কাজ না থামে */
  }
  next();
});

/* ============================ আর মেইল নয় (আনসাবস্ক্রাইব) ============================ */
/* প্রতিটি ক্যাম্পেইন মেইলে এই লিংক থাকে — কেউ চাইলে এক ক্লিকে বাদ */
app.get("/u/:hash", (req, res) => {
  const h = String(req.params.hash || "").toLowerCase();
  const ok = /^[a-f0-9]{16,}$/.test(h);
  if (ok) DB.suppressAdd(h, undefined, "unsubscribe-link");
  DB.logEvent("unsubscribe", { ipHash: visitorHash(req), meta: { h: ok ? h.slice(0, 12) : "invalid" } });
  res.type("html").send(`<!DOCTYPE html><html lang="bn"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1"><title>তালিকা থেকে বাদ দেওয়া হয়েছে — VisaChecker BD</title>
  <style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#020617;
  font-family:'Noto Sans Bengali',system-ui,sans-serif;color:#e2e8f0;padding:24px}
  .card{max-width:520px;background:#0f172a;border:1px solid rgba(255,255,255,.08);border-radius:24px;padding:36px 28px;text-align:center}
  h1{font-size:22px;margin:0 0 14px;color:#fff}p{font-size:15px;line-height:1.8;color:#94a3b8;margin:0 0 22px}
  a{display:inline-block;background:#f59e0b;color:#0f172a;text-decoration:none;font-weight:800;padding:14px 22px;border-radius:14px}
  </style></head><body><div class="card">
  <h1>${ok ? "আপনাকে তালিকা থেকে বাদ দেওয়া হয়েছে ✓" : "লিংকটি ঠিক নয়"}</h1>
  <p>${ok
    ? "আমাদের কাছ থেকে আর কোনো প্রচারমূলক মেইল পাবেন না। তবে আপনার ভিসা/নথি যাচাইয়ের সেবা সবসময় খোলা থাকল।"
    : "লিংকটি অসম্পূর্ণ। সমস্যা হলে support@visacheckerbd.com এ লিখুন।"}</p>
  <a href="/">সাইটে ফিরে যান</a></div></body></html>`);
});

/* ============================ ইমেইল খোলার হিসাব (ওপেন ট্র্যাকিং পিক্সেল) ============================ */
/* প্রতিটি ক্যাম্পেইন মেইলে একটি ১×১ পিক্সেল থাকে — প্রাপক মেইল খুললেই হিট পড়ে।
   IMPORTANT: কোনো কারণেই যেন ইমেইল ক্লায়েন্টে ভাঙা ছবি না দেখায় — হিসাব লেখা
   ব্যর্থ হলেও সবসময় পিক্সেলটাই ফেরত দিই, তাই রেকর্ডিং try/catch ভেতরে। */
const OPEN_PIXEL = Buffer.from(
  "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
  "base64"
);
app.get("/t/:hash.gif", (req, res) => {
  try {
    const h = String(req.params.hash || "").toLowerCase().replace(/\.gif$/, "");
    if (/^[a-f0-9]{24}$/.test(h)) {
      const n = DB.campaignMarkOpen(h);
      if (n > 0)
        DB.logEvent("email_open", { ipHash: visitorHash(req), meta: { h: h.slice(0, 12) } });
    }
  } catch {
    /* হিসাবে গোলমাল হলেও পিক্সেল যাবে — কখনো মেইল ভাঙা দেখাবে না */
  }
  res.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.set("Pragma", "no-cache");
  res.set("Expires", "0");
  res.type("gif").send(OPEN_PIXEL);
});

/* ============================ কনফিগ ============================ */
/* ডিফল্ট — অ্যাডমিন প্যানেল থেকে যা বদলানো যাবে, তা ডেটাবেসে (settings টেবিলে) থাকবে */
export const DEFAULT_PACKAGES = [
  {
    code: "REGULAR",
    nameBn: "রেগুলার অডিট",
    nameEn: "Regular Audit",
    price: 500,
    timeBn: "২৪ ঘণ্টা",
    timeSub: "স্ট্যান্ডার্ড ডেলিভারি",
    active: true,
  },
  {
    code: "EXPRESS",
    nameBn: "এক্সপ্রেস অডিট",
    nameEn: "Express Audit",
    price: 1500,
    timeBn: "২ ঘণ্টা",
    timeSub: "সুপারফাস্ট এক্সপ্রেস ডেলিভারি",
    active: true,
  },
  {
    code: "EMBASSY",
    nameBn: "এক্সপার্ট রিভিউ",
    nameEn: "Expert Review",
    price: 3000,
    timeBn: "১২ ঘণ্টা",
    timeSub: "অবসরপ্রাপ্ত ইমিগ্রেশন অফিসার রিভিউ",
    active: true,
  },
];

export function getPackages(): any[] {
  try {
    const raw = DB.getSetting("packages", "");
    if (raw) {
      const p = JSON.parse(raw);
      if (Array.isArray(p) && p.length) return p;
    }
  } catch {
    /* ফিরে ডিফল্টে */
  }
  return DEFAULT_PACKAGES;
}
export function getPackage(code: string) {
  return getPackages().find((p: any) => p.code === code) || null;
}
export function priceOf(code: string): number {
  const p = getPackage(code);
  if (p && Number(p.price) >= 0) return Number(p.price);
  return DEFAULT_PACKAGES.find((d) => d.code === code)?.price ?? 500;
}
export function nameOf(code: string): string {
  const p = getPackage(code);
  return p?.nameBn || DEFAULT_PACKAGES.find((d) => d.code === code)?.nameBn || code;
}
export function paymentNumber(): string {
  return DB.getSetting("payment_number", process.env.PAYMENT_NUMBER || "01648156585");
}
/* পেমেন্ট নির্দেশনা — সাইটের সব পাতা ও প্যানেলের ফলব্যাক একটাই লেখা ব্যবহার করে।
   নম্বরটি বিকাশ MERCHANT (মালিক-নিশ্চিত), তাই Send Money / Cash Out গ্রহণযোগ্য নয়। */
export const PAYMENT_INSTRUCTIONS_BN =
  "টাকা পাঠানোর নিয়ম: বিকাশ অ্যাপ খুলুন → Payment (মার্চেন্ট/বিল পেমেন্ট) বেছে নিন → " +
  "মার্চেন্ট নম্বর 01648156585-এ ঠিক আপনার প্যাকেজের ফি পাঠান। " +
  "এই নম্বরে Send Money বা Cash Out করে টাকা পাঠালে আমরা সেটা গ্রহণ করতে পারি না — টাকা ফেরত পেতে সময় লাগবে।";
export function paymentInstructions(): string {
  return DB.getSetting("payment_instructions", PAYMENT_INSTRUCTIONS_BN);
}

export function aiModel(): string {
  return DB.getSetting("ai_model", process.env.GEMINI_MODEL || "gemini-3-flash-preview");
}
export function aiEnabled(): boolean {
  return DB.getSetting("ai_enabled", "1") === "1";
}
export function maintenanceOn(): boolean {
  return DB.getSetting("maintenance", "0") === "1";
}

/* পুরনো কোডের সুবিধার জন্য "লাইভ" গেটার — মান সবসময় ডেটাবেস থেকে আসে,
   তাই অ্যাডমিন প্যানেল থেকে দাম বদলালে সাথে সাথেই কার্যকর হয় */
export const PRICES: Record<string, number> = new Proxy(
  {},
  { get: (_t, k) => (typeof k === "string" ? priceOf(k) : undefined) }
) as any;
export const PACKAGE_BN: Record<string, string> = new Proxy(
  {},
  { get: (_t, k) => (typeof k === "string" ? nameOf(k) : undefined) }
) as any;

const MAX_UPLOAD = 8 * 1024 * 1024;
const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

const JWT_SECRET = (() => {
  const fromEnv = process.env.JWT_SECRET;
  if (fromEnv) return fromEnv;
  const stored = DB.getSetting("jwt_secret", "");
  if (stored) return stored;
  const s = crypto.randomBytes(32).toString("hex");
  DB.setSetting("jwt_secret", s);
  console.log("⚠️  JWT_SECRET env-এ নেই — একটি সিক্রেট তৈরি করে ডেটাবেসে রাখা হলো।");
  return s;
})();

const COOKIE = "vcb_session";
// HTTPS থাকলে secure কুকি, না থাকলে সাধারণ — নইলে http:// দিয়ে লগইনই করা যায় না
const COOKIE_SECURE = process.env.COOKIE_SECURE
  ? process.env.COOKIE_SECURE === "true"
  : (process.env.PUBLIC_BASE_URL || "").startsWith("https");
const cookieOpts = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: COOKIE_SECURE,
  maxAge: 1000 * 60 * 60 * 24 * 30,
  path: "/",
};

/* ============================ এফিলিয়েট লিংক (/r/<কোড>) ============================ */
/* কেউ এফিলিয়েটের লিংকে ঢুকলেই: ক্লিক রেকর্ড → ৩০ দিনের কুকি → সাইটে পাঠানো।
   কুকির কোডই পরে অর্ডারের সাথে জুড়ে যায় (SPEC §২)। ক্লিকে কোনো টাকা যায় না। */
const REF_COOKIE = "vc_ref"; // এফিলিয়েট কোড, ৩০ দিন
const VID_COOKIE = "vc_vid"; // ব্রাউজার আইডি — নিজের রেফারেল ধরার জন্য

function visitorId(req: any, res: any): string {
  const raw = String((req.cookies && req.cookies[VID_COOKIE]) || "").trim();
  if (/^[a-f0-9]{24}$/.test(raw)) return raw;
  const id = crypto.randomBytes(12).toString("hex");
  res.cookie(VID_COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: COOKIE_SECURE,
    maxAge: 1000 * 60 * 60 * 24 * 365,
    path: "/",
  });
  return id;
}

/* কুকিতে থাকা কোড → অনুমোদিত এফিলিয়েটের id (না মিললে null) */
function affiliateIdFromCookie(req: any): string | null {
  const code = AFF.normaliseCode((req.cookies && req.cookies[REF_COOKIE]) || "");
  if (!AFF.isValidCode(code)) return null;
  const aff = AFF.getAffiliateByCode(code);
  return aff && aff.status === "APPROVED" ? aff.id : null;
}

/* অর্ডারে বসানোর জন্য: কুকি থাকলে + নিজের ব্রাউজার নয় — তবেই এফিলিয়েট যুক্ত হয়।
   (এফিলিয়েট নিজেই আবেদন করা ব্রাউজার থেকে কিনলে কমিশন পাবে না — SPEC §৪) */
function affiliateIdForOrder(req: any): string | null {
  const id = affiliateIdFromCookie(req);
  if (!id) return null;
  const aff = AFF.getAffiliateById(id);
  const vid = String((req.cookies && req.cookies[VID_COOKIE]) || "").trim();
  if (aff && aff.signup_cookie && vid && String(aff.signup_cookie) === vid) return null;
  return id;
}

app.get("/r/:code", (req, res) => {
  const code = AFF.normaliseCode(req.params.code);
  const aff = AFF.getAffiliateByCode(code);
  /* গন্তব্য কেবল সাইটের ভেতরের পথ — বাইরের লিংকে পাঠানো যায় না (ওপেন রিডাইরেক্ট বন্ধ) */
  let to = String(req.query.to || "/");
  if (!/^\/[A-Za-z0-9\-_/?=&%.]*$/.test(to) || to.startsWith("//") || to.startsWith("/r/")) to = "/";

  if (aff && aff.status === "APPROVED") {
    const vid = visitorId(req, res);
    AFF.recordClick({
      affiliate: aff,
      path: to,
      referer: String(req.headers.referer || ""),
      ipHash: visitorHash(req),
      cookieId: vid,
    });
    res.cookie(REF_COOKIE, aff.code, {
      httpOnly: true,
      sameSite: "lax",
      secure: COOKIE_SECURE,
      maxAge: 1000 * 60 * 60 * 24 * 30, // ৩০ দিন
      path: "/",
    });
    DB.logEvent("affiliate_click", { ipHash: visitorHash(req), meta: { code: aff.code, to } });
  }
  res.setHeader("Cache-Control", "no-store");
  res.redirect(302, to);
});

/* ============================ ইমেইল ============================ */
/* SMTP এখন অ্যাডমিন প্যানেল থেকে সেট করা যায় — ডেটাবেসে থাকে, env শুধু ফলব্যাক */
function smtpConfig() {
  const host = DB.getSetting("smtp_host", process.env.SMTP_HOST || "");
  const port = Number(DB.getSetting("smtp_port", process.env.SMTP_PORT || "465"));
  const user = DB.getSetting("smtp_user", process.env.SMTP_USER || "");
  const pass = DB.getSetting("smtp_pass", process.env.SMTP_PASS || "");
  const from = DB.getSetting("smtp_from", process.env.SMTP_FROM || user);
  const enabled = DB.getSetting("smtp_enabled", "1") === "1";
  return { host, port, user, pass, from, enabled };
}

let _mailerCache: { key: string; t: any } | null = null;
function getMailer() {
  const c = smtpConfig();
  if (!c.enabled || !c.host || !c.user || !c.pass) return null;
  const key = `${c.host}:${c.port}:${c.user}:${c.pass}`;
  if (_mailerCache && _mailerCache.key === key) return _mailerCache.t;
  const t = nodemailer.createTransport({
    host: c.host,
    port: c.port,
    secure: c.port === 465,
    auth: { user: c.user, pass: c.pass },
  });
  _mailerCache = { key, t };
  return t;
}
export function mailConfigured() {
  return !!getMailer();
}
export function mailerStatus() {
  const c = smtpConfig();
  return {
    enabled: c.enabled,
    configured: !!getMailer(),
    host: c.host,
    port: c.port,
    user: c.user,
    from: c.from,
    passSet: !!c.pass,
  };
}

async function sendMail(to: string, subject: string, html: string, text: string) {
  const t = getMailer();
  const c = smtpConfig();
  if (!t) {
    console.log(`[MAIL অকনফিগারড] @${to} :: ${subject}`);
    return false;
  }
  try {
    await t.sendMail({ from: c.from || c.user, to, subject, html, text });
    return true;
  } catch (e: any) {
    console.error("[MAIL ব্যর্থ]", e.message);
    return false;
  }
}

const mail = {
  submitted: (to: string, docId: string) => ({
    subject: "আপনার ভিসা ডকুমেন্ট জমা হয়েছে — VisaChecker BD",
    text: `আপনার ডকুমেন্ট (ID: ${docId}) আমরা পেয়েছি। পরবর্তী ধাপ: ফি পরিশোধ করে ট্রানজেকশন আইডি দিলে অডিট শুরু হবে।`,
    html: `<p>আপনার ডকুমেন্ট (<b>${docId}</b>) আমরা পেয়েছি।</p><p>পরবর্তী ধাপ — ফি পরিশোধ করে ট্রানজেকশন আইডি <a href="${baseUrl()}">ড্যাশবোর্ডে</a> দিন।</p>`,
  }),
  paymentReceived: (to: string, docId: string, txId: string) => ({
    subject: "পেমেন্ট পেয়েছি — যাচাই চলছে",
    text: `ডকুমেন্ট ${docId} এর জন্য আপনার ট্রানজেকশন (${txId}) আমরা পেয়েছি। নিশ্চিত হলে রিপোর্ট খুলে দেওয়া হবে।`,
    html: `<p>ডকুমেন্ট <b>${docId}</b> এর ট্রানজেকশন আইডি <code>${txId}</code> পেয়েছি। যাচাই হয়ে গেলে রিপোর্ট উন্মুক্ত হবে।</p>`,
  }),
  paymentConfirmed: (to: string, docId: string, amount: number) => ({
    subject: "পেমেন্ট নিশ্চিত — অডিট শুরু হয়েছে",
    text: `৳${amount} পেমেন্ট নিশ্চিত হয়েছে (ডকুমেন্ট ${docId})। অডিট শুরু হয়েছে।`,
    html: `<p>৳${amount} পেমেন্ট নিশ্চিত হয়েছে (ডকুমেন্ট <b>${docId}</b>)। অডিট শুরু হয়েছে।</p>`,
  }),
  reportReady: (to: string, docId: string) => ({
    subject: "🎉 আপনার অডিট রিপোর্ট প্রস্তুত",
    text: `ডকুমেন্ট ${docId} এর রিপোর্ট প্রস্তুত। ড্যাশবোর্ডে গিয়ে দেখুন বা PDF করে রাখুন।`,
    html: `<p>আপনার অডিট রিপোর্ট (ডকুমেন্ট <b>${docId}</b>) প্রস্তুত।</p><p><a href="${baseUrl()}">ড্যাশবোর্ডে দেখুন</a> — চাইলে সেভ করে রাখুন।</p>`,
  }),
  paymentReminder: (to: string, docId: string, amount: number) => ({
    subject: "অডিট ফি বাকি আছে",
    text: `ডকুমেন্ট ${docId} এর ৳${amount} ফি এখনো জমা পড়েনি।`,
    html: `<p>ডকুমেন্ট <b>${docId}</b> এর <b>৳${amount}</b> ফি এখনো জমা পড়েনি। ফি না দিলে অডিট শুরু হবে না।</p>`,
  }),
  paymentRejected: (to: string, docId: string, reason: string) => ({
    subject: "পেমেন্ট যাচাই করা যায়নি — VisaChecker BD",
    text: `ডকুমেন্ট ${docId} এর ট্রানজেকশন আইডি যাচাই করা যায়নি। কারণ: ${reason || "তথ্য মেলেনি"}। ড্যাশবোর্ড থেকে সঠিক TrxID দিয়ে আবার জমা দিন।`,
    html: `<p>ডকুমেন্ট <b>${docId}</b> এর ট্রানজেকশন আইডি যাচাই করা যায়নি।</p><p><b>কারণ:</b> ${reason || "তথ্য মেলেনি"}</p><p><a href="${baseUrl()}">ড্যাশবোর্ডে</a> গিয়ে সঠিক TrxID দিয়ে আবার জমা দিন।</p>`,
  }),
};

function baseUrl() {
  return process.env.PUBLIC_BASE_URL || `http://localhost:${PORT}`;
}

/* ============================ auth ============================ */
function sign(user: any) {
  return jwt.sign({ uid: user.id, role: user.role }, JWT_SECRET, { expiresIn: "30d" });
}
function reqUser(req: any) {
  const raw = req.cookies?.[COOKIE];
  if (!raw) return null;
  try {
    const p = jwt.verify(raw, JWT_SECRET) as any;
    const u = DB.findUserById(p.uid);
    if (!u || u.status !== "ACTIVE") return null;
    return u;
  } catch {
    return null;
  }
}
function requireAuth(req: any, res: any, next: any) {
  const u = reqUser(req);
  if (!u) return res.status(401).json({ error: "লগইন প্রয়োজন" });
  req.user = u;
  next();
}
function requireAdmin(req: any, res: any, next: any) {
  if (!req.user || req.user.role !== "ADMIN")
    return res.status(403).json({ error: "অ্যাডমিন অনুমতি নেই" });
  next();
}
function publicUser(u: any) {
  return { id: u.id, email: u.email, name: u.name, mobile: u.mobile, role: u.role, status: u.status };
}

/* খুব সাধারণ রেট-লিমিট (মেমরি) — ব্রুট-ফোর্স ও রোবট ঠেকাতে */
const buckets = new Map<string, { n: number; t: number }>();
function rateLimit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  // মাঝে মাঝে পুরনো এন্ট্রি মুছি — নাহলে Map সীমাহীন বাড়ে (মেমরি DoS)
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) if (now - v.t > 60 * 60 * 1000) buckets.delete(k);
  }
  const b = buckets.get(key);
  if (!b || now - b.t > windowMs) {
    buckets.set(key, { n: 1, t: now });
    return true;
  }
  b.n++;
  return b.n <= max;
}

/* পুরো API-তে একটা উদার সার্বিক সীমা — বন্যার মতো অনুরোধে সাইট যেন বসে না যায়।
   ন্যায্য ব্যবহারে (একই IP থেকে একাধিক গ্রাহক) যাতে না লাগে, তাই সংখ্যাটা চওড়া। */
app.use("/api", (req: any, res: any, next: any) => {
  if (!rateLimit(`api:${req.ip || "x"}`, 2400, 5 * 60 * 1000))
    return res.status(429).json({ error: "অনেক বেশি অনুরোধ এসেছে — একটু পরে আবার চেষ্টা করুন।" });
  next();
});

/* ============================ Auth APIs ============================ */
app.post("/api/auth/signup", (req, res) => {
  const ip = req.ip || "x";
  if (!rateLimit(`signup:${ip}`, 10, 60 * 60 * 1000))
    return res.status(429).json({ error: "অনেকবার চেষ্টা হয়েছে, এক ঘণ্টা পরে দেখুন।" });
  const { email, password, name, mobile } = req.body || {};
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))
    return res.status(400).json({ error: "সঠিক ইমেইল দিন" });
  if (!password || String(password).length < 8)
    return res.status(400).json({ error: "পাসওয়ার্ড অন্তত ৮ অক্ষরের দিন" });
  if (DB.findUserByEmail(email))
    return res.status(409).json({ error: "এই ইমেইলে অ্যাকাউন্ট আছে — লগইন করুন" });

  // প্রথম অ্যাকাউন্টই অ্যাডমিন হয় না; অ্যাডমিন কেবল সার্ভার থেকেই তৈরি হয়
  const user = DB.createUser({ email, password, name, mobile, role: "USER" });
  res.cookie(COOKIE, sign(user), cookieOpts);
  res.json({ user: publicUser(user) });
});

app.post("/api/auth/login", (req, res) => {
  const ip = req.ip || "x";
  const { email, password } = req.body || {};
  if (!rateLimit(`login:${ip}:${email}`, 12, 15 * 60 * 1000))
    return res.status(429).json({ error: "অনেকবার ভুল হয়েছে — ১৫ মিনিট পরে চেষ্টা করুন।" });
  const user = DB.findUserByEmail(String(email || ""));
  if (!DB.verifyPassword(user, String(password || "")))
    return res.status(401).json({ error: "ইমেইল বা পাসওয়ার্ড ভুল" });
  if (user.status !== "ACTIVE")
    return res.status(403).json({ error: "আপনার অ্যাকাউন্ট স্থগিত" });
  res.cookie(COOKIE, sign(user), cookieOpts);
  res.json({ user: publicUser(user) });
});

app.post("/api/auth/logout", (req, res) => {
  res.clearCookie(COOKIE, { ...cookieOpts, maxAge: undefined });
  res.json({ ok: true });
});

app.get("/api/auth/me", (req, res) => {
  const u = reqUser(req);
  res.json({ user: u ? publicUser(u) : null });
});

app.post("/api/auth/password", requireAuth, (req, res) => {
  const { current, next } = req.body || {};
  if (!DB.verifyPassword(req.user, String(current || "")))
    return res.status(400).json({ error: "বর্তমান পাসওয়ার্ড ভুল" });
  if (!next || String(next).length < 8)
    return res.status(400).json({ error: "নতুন পাসওয়ার্ড অন্তত ৮ অক্ষরের দিন" });
  DB.setPassword(req.user.id, next);
  res.json({ ok: true });
});

/* ============================ স্টেট (অ্যাপ এক কলেই সব পায়) ============================ */
function shapeDoc(d: any) {
  return {
    id: d.id,
    userId: d.user_id,
    country: d.country,
    visaType: d.visa_type,
    agencyName: d.agency_name || "",
    isExpress: !!d.is_express,
    packageType: d.package_type,
    status: d.status,
    paymentStatus: d.payment_status,
    amount: d.amount,
    transactionId: d.transaction_id || undefined,
    createdAt: d.created_at,
    hasFile: !!d.file_path,
    licence: d.licence_json ? JSON.parse(d.licence_json) : null,
    customerEmail: d.customer_email || undefined,
    /* গেস্ট অর্ডারে ইমেইল নেই — ইনভয়েসে ফোন নম্বর দেখানো যায় */
    customerPhone: d.contact_phone || undefined,
  };
}
function shapeReport(r: any) {
  return {
    id: r.id,
    docId: r.doc_id,
    reportId: r.report_id,
    score: r.score,
    status: r.status,
    riskFactors: JSON.parse(r.risk_factors || "[]"),
    findings: r.findings,
    verifiedAt: r.verified_at,
    officerName: r.officer_name || undefined,
    officerNote: r.officer_note || undefined,
  };
}
function shapeNotif(n: any) {
  return {
    id: n.id,
    type: n.type,
    message: n.message,
    timestamp: n.timestamp,
    isRead: !!n.is_read,
    targetRole: n.target_role,
    docId: n.doc_id || undefined,
    invoiceData: n.invoice_json ? JSON.parse(n.invoice_json) : undefined,
  };
}

app.get("/api/state", requireAuth, (req, res) => {
  const u = req.user;
  const isAdmin = u.role === "ADMIN";

  const docs = isAdmin ? DB.listAllDocs() : DB.listDocsForUser(u.id);
  const docsWithEmail = docs.map((d: any) => ({
    ...d,
    customer_email: (DB.findUserById(d.user_id) || {}).email,
  }));

  const reports = isAdmin ? DB.listAllReports() : DB.listReportsForUser(u.id);

  res.json({
    user: publicUser(u),
    docs: docsWithEmail.map(shapeDoc),
    reports: reports.map(shapeReport),
    notifications: DB.listNotifications(u.role, u.id).map(shapeNotif),
    logs: isAdmin ? DB.listLogs() : [],
    users: isAdmin ? DB.listUsers() : [],
    invoices: isAdmin ? DB.listInvoices() : [],
    settings: {
      packages: getPackages(),
      paymentNumber: paymentNumber(),
      paymentInstructions: paymentInstructions(),
      mailConfigured: mailConfigured(),
      aiEnabled: aiEnabled(),
      maintenance: maintenanceOn(),
      maintenanceMsg: DB.getSetting(
        "maintenance_msg",
        "আমরা কিছুক্ষণের জন্য রক্ষণাবেক্ষণে আছি। একটু পরে আবার আসুন।"
      ),
      companyPhone: DB.getSetting("company_phone", ""),
      companyWhatsapp: DB.getSetting("company_whatsapp", ""),
      companyAddress: DB.getSetting("company_address", ""),
      ...(isAdmin ? { mailer: mailerStatus(), aiModel: aiModel() } : {}),
    },
  });
});

/* ============================ সাবমিশন ============================ */
app.post("/api/docs", requireAuth, async (req, res) => {
  const u = req.user;
  if (!rateLimit(`submit:${u.id}`, 20, 60 * 60 * 1000))
    return res.status(429).json({ error: "ঘণ্টায় ২০টির বেশি সাবমিশন সম্ভব নয়।" });

  const { country, visaType, agencyName, packageType, imageBase64 } = req.body || {};
  if (!country || !visaType) return res.status(400).json({ error: "দেশ ও ভিসার ধরন দিন" });
  if (!imageBase64) return res.status(400).json({ error: "ডকুমেন্টের ছবি দিন" });
  const active = getPackages().filter((p: any) => p.active !== false);
  const pkg = active.some((p: any) => p.code === packageType)
    ? packageType
    : active[0]?.code || "REGULAR";

  // ফাইল সেভ (ছবি কখনোই ব্রাউজারে জমা থাকবে না)
  let filePath: string | null = null;
  let fileMime = "image/jpeg";
  try {
    const m = /^data:([^;]+);base64,(.*)$/s.exec(String(imageBase64));
    const mime = m ? m[1] : "image/jpeg";
    const b64 = m ? m[2] : String(imageBase64);
    if (!ALLOWED_MIME.includes(mime))
      return res.status(400).json({ error: "শুধু JPG, PNG, WEBP বা PDF দেওয়া যাবে" });
    const buf = Buffer.from(b64, "base64");
    if (buf.length > MAX_UPLOAD)
      return res.status(413).json({ error: "ফাইল বড় হয়ে গেছে (সর্বোচ্চ ৮MB)। ছোট ছবি দিন।" });
    fileMime = mime;
    const ext =
      mime === "application/pdf" ? "pdf" : mime.replace("image/", "").replace("jpeg", "jpg");
    const name = `${Date.now()}_${crypto.randomBytes(6).toString("hex")}.${ext}`;
    fs.writeFileSync(path.join(DB.UPLOAD_DIR, name), buf);
    filePath = name;
  } catch (e: any) {
    return res.status(400).json({ error: "ফাইল প্রসেস করা যায়নি: " + e.message });
  }

  // এজেন্সির লাইসেন্স অটো-যাচাই (দালাল ধরার জন্য এটাই মূল ফিচার)
  const licence = agencyName ? lookupAgency(String(agencyName)) : null;

  const id = DB.newId("DOC-");
  const doc = DB.createDoc({
    id,
    user_id: u.id,
    country,
    visa_type: visaType,
    agency_name: agencyName || null,
    is_express: pkg === "EXPRESS" ? 1 : 0,
    package_type: pkg,
    status: "PENDING",
    payment_status: "UNPAID",
    amount: PRICES[pkg], // দাম সবসময় সার্ভার ঠিক করে — ক্লায়েন্টের কথায় নয়
    file_path: filePath,
    file_mime: fileMime,
    licence_json: licence ? JSON.stringify(licence) : null,
    // এফিলিয়েট কুকি থাকলে (৩০ দিনের) অর্ডারটি তার সাথে জুড়ে যায়
    affiliate_id: affiliateIdForOrder(req),
    created_at: Date.now(),
  });

  DB.createNotification({
    target_role: "ADMIN",
    type: pkg === "EXPRESS" ? "EXPRESS_SUBMISSION" : "PAYMENT_REMINDER",
    message: `নতুন ${PACKAGE_BN[pkg]} সাবমিশন — ${id} (${country})। এজেন্সি: ${
      agencyName || "দেওয়া হয়নি"
    }।`,
    doc_id: id,
  });

  const m = mail.submitted(u.email, id);
  sendMail(u.email, m.subject, m.html, m.text);

  DB.logEvent("order_start", {
    ipHash: visitorHash(req),
    meta: { doc: id, pkg, country, amount: PRICES[pkg], agency: agencyName || null },
  });

  // ফ্রি প্রিলিমিনারি স্ক্যান — সাথে সাথেই কাস্টমার কিছু দেখতে পায় (ফানেলের মূল ধাপ)
  let preliminary: any = null;
  if (aiClient()) {
    try {
      const r = await runAudit({
        country,
        visaType,
        agencyName: agencyName || undefined,
        imageBase64: String(imageBase64),
        preliminary: true,
        licence,
      });
      preliminary = DB.upsertReport({
        doc_id: id,
        report_id: `PRE-${id.slice(4, 10).toUpperCase()}`,
        score: r.score,
        status: r.status,
        risk_factors: r.riskFactors || [],
        findings: r.findings || "",
        verified_at: Date.now(),
      });
    } catch (e: any) {
      console.error("প্রিলিমিনারি স্ক্যান ব্যর্থ:", e.message);
    }
  }

  res.json({
    doc: shapeDoc({ ...doc, customer_email: u.email }),
    licence,
    preliminary: preliminary ? shapeReport(preliminary) : null,
  });
});

/* ============ গেস্ট সাবমিশন — সাইন-আপ ছাড়াই কাগজ জমা দেওয়ার সুবিধা ============ */
/* আগের ফ্লো: জমা দিন → ফ্রি স্ক্যান দেখুন → রিপোর্ট আনলক করতে অ্যাকাউন্ট খুলুন।
   ফাইল কারও কাছে যায় না; গেস্ট তার কুকি দিয়েই নিজের জমা দেখতে পায়। */
const GUEST_COOKIE = "vc_guest";

function guestTokenOf(req: any): string {
  const t = String((req.cookies && req.cookies[GUEST_COOKIE]) || "").trim();
  return /^[a-f0-9]{32}$/.test(t) ? t : "";
}
function setGuestCookie(res: any, token: string) {
  res.cookie(GUEST_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: COOKIE_SECURE,
    maxAge: 1000 * 60 * 60 * 24 * 30,
    path: "/",
  });
}

/* ---------- ফোন নম্বর + হোয়াটসঅ্যাপ (মালিকের এক-ক্লিক যোগাযোগ) ---------- */
/* স্পেস/ড্যাশ/()+৮৮০ সরিয়ে ১১ ডিজিটের বাংলাদেশি নম্বরে আনি। না মিললে খালি স্ট্রিং। */
function normaliseBdPhone(raw: any): string {
  let s = String(raw == null ? "" : raw).replace(/[^\d+]/g, "").replace(/^\+/, "");
  if (s.startsWith("88")) s = s.slice(2); // কান্ট্রি কোড ৮৮ সরাই
  if (/^01[3-9]\d{8}$/.test(s)) return s;
  if (/^1[3-9]\d{8}$/.test(s)) return "0" + s; // শূন্য ছাড়া ১০ ডিজিট
  return "";
}
const PHONE_ERR_BN = "সঠিক মোবাইল নম্বর দিন (১১ ডিজিট, যেমন ০১৭১২৩৪৫৬৭৮)";

/* অ্যাডমিন যেন এক ক্লিকে হোয়াটসঅ্যাপে কথা বলতে পারেন — নম্বর + আগেই লেখা বার্তা */
function waLink(phone: any, text: string): string {
  const p = normaliseBdPhone(phone);
  if (!p) return "";
  return `https://wa.me/88${p}?text=${encodeURIComponent(text)}`;
}
const WA_MSG_SUBMIT =
  "আসসালামু আলাইকুম, ভিসা চেকার বিডি থেকে বলছি — আপনার জমা দেওয়া কাগজটি দেখেছি।";
const WA_MSG_PAID =
  "আসসালামু আলাইকুম, ভিসা চেকার বিডি — আপনার পেমেন্টের তথ্য পেয়েছি, যাচাই করে জানাচ্ছি।";
const WA_MSG_UNPAID =
  "আসসালামু আলাইকুম, ভিসা চেকার বিডি — আপনার জমা দেওয়া কাগজটি যাচাইয়ের অপেক্ষায় আছে।";
/* আপলোড সেভ — অথেনটিকেটেড ও গেস্ট দুই রুটেই একই নিয়ম */
function saveUpload(imageBase64: string): { filePath: string; fileMime: string } {
  const m = /^data:([^;]+);base64,(.*)$/s.exec(String(imageBase64));
  const mime = m ? m[1] : "image/jpeg";
  const b64 = m ? m[2] : String(imageBase64);
  if (!ALLOWED_MIME.includes(mime)) throw new Error("শুধু JPG, PNG, WEBP বা PDF দেওয়া যাবে");
  const buf = Buffer.from(b64, "base64");
  if (buf.length > MAX_UPLOAD) throw new Error("ফাইল বড় হয়ে গেছে (সর্বোচ্চ ৮MB)। ছোট ছবি দিন।");
  const ext = mime === "application/pdf" ? "pdf" : mime.replace("image/", "").replace("jpeg", "jpg");
  const name = `${Date.now()}_${crypto.randomBytes(6).toString("hex")}.${ext}`;
  fs.writeFileSync(path.join(DB.UPLOAD_DIR, name), buf);
  return { filePath: name, fileMime: mime };
}

/* ---------- TrxID নিয়ম: যাচাই চলাকালীন বদলানো যাবে না, একই TrxID দুই অর্ডারে নয় ---------- */
const CONTACT_PAYMENT_BN = "01738-239846";
const TX_LOCKED_MSG =
  "আপনার আগের TrxID এখনো যাচাই চলছে — এই সময়ে নতুন TrxID জমা দেওয়া যাবে না। " +
  `বদলাতে হলে ${CONTACT_PAYMENT_BN} নম্বরে ফোন বা হোয়াটসঅ্যাপ করুন।`;
const TX_DUP_MSG =
  "এই TrxID আগেই অন্য অর্ডারে জমা পড়েছে — একই TrxID দুইবার ব্যবহার করা যায় না। " +
  `তথ্য ভুল হলে ${CONTACT_PAYMENT_BN} নম্বরে যোগাযোগ করুন।`;
/* ফেরত দেয় null (ঠিক আছে) অথবা {status, error} — দুই পেমেন্ট রুটেই একই নিয়ম */
function paymentTxIdGuard(doc: any, txId: string): { status: number; error: string } | null {
  const prev = String(doc.transaction_id || "").trim();
  if (doc.payment_status === "PENDING_VERIFICATION" && prev.toUpperCase() !== txId.toUpperCase())
    return { status: 409, error: TX_LOCKED_MSG };
  const dup = DB.findDocByTransactionId(txId, doc.id);
  if (dup) return { status: 409, error: TX_DUP_MSG };
  return null;
}

app.post("/api/docs/guest", async (req, res) => {
  const ip = req.ip || "x";
  // কড়া সীমা — কেউ যেন ব্যাঙ্গ না করে ফেলে
  if (!rateLimit(`guest:${ip}`, 3, 60 * 60 * 1000))
    return res.status(429).json({ error: "এক ঘণ্টায় সর্বোচ্চ ৩টি ফাইল জমা দেওয়া যায়। একটু পরে আবার চেষ্টা করুন।" });
  if (!rateLimit(`guestday:${ip}`, 10, 24 * 60 * 60 * 1000))
    return res.status(429).json({ error: "আজকের সীমা শেষ। আগামীকাল আবার চেষ্টা করুন বা হোয়াটসঅ্যাপে যোগাযোগ করুন।" });

  const { country, visaType, agencyName, phone, imageBase64, packageType } = req.body || {};
  if (!country || !visaType) return res.status(400).json({ error: "দেশ ও ভিসার ধরন দিন" });
  if (!imageBase64) return res.status(400).json({ error: "ডকুমেন্টের ছবি দিন" });

  /* প্যাকেজ: ক্লায়েন্ট যা বলুক, দাম সার্ভারের প্যাকেজ-তালিকা থেকেই বসে।
     না দিলে বা ভুল কোড দিলে REGULAR (৳৫০০) ধরা হয়। */
  const activePkgs = getPackages().filter((p: any) => p.active !== false);
  const pkg = activePkgs.some((p: any) => p.code === packageType)
    ? String(packageType)
    : activePkgs.find((p: any) => p.code === "REGULAR")?.code || activePkgs[0]?.code || "REGULAR";

  /* ফোন নম্বর এখন বাধ্যতামূলক — রিপোর্ট প্রস্তুত হলে এই নম্বরেই জানানো হবে */
  const phoneNorm = normaliseBdPhone(phone);
  if (!phoneNorm) return res.status(400).json({ error: PHONE_ERR_BN });

  let filePath: string, fileMime: string;
  try {
    ({ filePath, fileMime } = saveUpload(imageBase64));
  } catch (e: any) {
    return res.status(400).json({ error: e.message });
  }

  const licence = agencyName ? lookupAgency(String(agencyName)) : null;
  const token = guestTokenOf(req) || crypto.randomBytes(16).toString("hex");
  const id = DB.newId("DOC-");
  const doc = DB.createGuestDoc({
    id,
    country,
    visa_type: visaType,
    agency_name: agencyName || null,
    is_express: pkg === "EXPRESS" ? 1 : 0,
    package_type: pkg,
    status: "PENDING",
    payment_status: "UNPAID",
    amount: priceOf(pkg), // দাম সবসময় সার্ভারের প্যাকেজ-তালিকা থেকে — ক্লায়েন্টের কথায় নয়
    file_path: filePath,
    file_mime: fileMime,
    licence_json: licence ? JSON.stringify(licence) : null,
    guest_token: token,
    contact_phone: phoneNorm,
    affiliate_id: affiliateIdForOrder(req),
    created_at: Date.now(),
  });
  setGuestCookie(res, token);

  /* অ্যাডমিনের নোটিফিকেশনে কাস্টমারের নম্বর + এক-ক্লিক হোয়াটসঅ্যাপ লিংক থাকে */
  DB.createNotification({
    target_role: "ADMIN",
    type: "GUEST_SUBMISSION",
    message: `নতুন (সাইন-আপ ছাড়া) সাবমিশন — ${id} (${country})। প্যাকেজ: ${nameOf(pkg)} (৳${priceOf(pkg)})। ফোন: ${phoneNorm} — হোয়াটসঅ্যাপে যোগাযোগ করুন।`,
    doc_id: id,
    invoice_json: { phone: phoneNorm, waLink: waLink(phoneNorm, WA_MSG_SUBMIT) },
  });
  DB.logEvent("guest_submit", {
    ipHash: visitorHash(req),
    meta: { doc: id, country, agency: agencyName || null, phone: !!phoneNorm },
  });

  // সাথে সাথেই ফ্রি প্রিলিমিনারি স্ক্যান — কাস্টমার এখনই কিছু দেখে
  let preliminary: any = null;
  if (aiClient()) {
    try {
      const r = await runAudit({
        country,
        visaType,
        agencyName: agencyName || undefined,
        imageBase64: String(imageBase64),
        preliminary: true,
        licence,
      });
      preliminary = DB.upsertReport({
        doc_id: id,
        report_id: `PRE-${id.slice(4, 10).toUpperCase()}`,
        score: r.score,
        status: r.status,
        risk_factors: r.riskFactors || [],
        findings: r.findings || "",
        verified_at: Date.now(),
      });
    } catch (e: any) {
      console.error("প্রিলিমিনারি স্ক্যান ব্যর্থ:", e.message);
    }
  }

  res.json({
    doc: {
      id,
      country,
      visa_type: visaType,
      package_type: pkg,
      package_name: nameOf(pkg),
      status: "PENDING",
      payment_status: "UNPAID",
      amount: doc.amount,
    },
    licence,
    preliminary: preliminary ? shapeReport(preliminary) : null,
    // গেস্টের ফিরতি লিংকের টোকেন — এই লিংক দিয়েই সে ট্যাব বন্ধ করার পরেও রিপোর্ট ফিরে পাবে
    guestToken: token,
    paymentNumber: paymentNumber(),
    paymentInstructions: paymentInstructions(),
    next: "এখনই পেমেন্ট করতে পারেন — অ্যাকাউন্ট খোলার দরকার নেই। পেমেন্ট হলে রিপোর্ট এই পাতায়ই খুলে যাবে।",
  });
});

/* গেস্ট নিজের জমা টাকা জানাবে — লগইন ছাড়া, শুধু নিজের কুকি থাকলে (অ্যাডমিন পরে যাচাই করে) */
app.post("/api/docs/guest/:id/pay", (req, res) => {
  const ip = req.ip || "x";
  if (!rateLimit(`guestpay:${ip}`, 10, 60 * 60 * 1000))
    return res.status(429).json({ error: "অনেকবার চেষ্টা হয়েছে — একটু পরে আবার দিন।" });
  const token = guestTokenOf(req);
  if (!token) return res.status(401).json({ error: "আপনার সেশনের লিংকটি পাওয়া যায়নি — রিপোর্ট পাতাটি আবার খুলুন।" });
  const doc = DB.getDoc(String(req.params.id || ""));
  if (!doc || doc.guest_token !== token)
    return res.status(404).json({ error: "ডকুমেন্টটি এই সেশনে পাওয়া যায়নি।" });
  const txId = String(req.body?.transactionId || "").trim();
  if (txId.length < 6) return res.status(400).json({ error: "সঠিক ট্রানজেকশন আইডি দিন — কমপক্ষে ৬ অক্ষর" });
  if (doc.payment_status === "PAID")
    return res.status(400).json({ error: "এই পেমেন্ট আগেই নিশ্চিত হয়েছে" });
  const blocked = paymentTxIdGuard(doc, txId);
  if (blocked) return res.status(blocked.status).json({ error: blocked.error });

  DB.updateDoc(doc.id, { transaction_id: txId, payment_status: "PENDING_VERIFICATION" });
  DB.createNotification({
    target_role: "ADMIN",
    type: "PAYMENT_RECEIVED",
    message: `পেমেন্ট জমা পড়েছে (সাইন-আপ ছাড়া) — ${doc.id}, ট্রানজেকশন ${txId}। ফোন: ${doc.contact_phone || "নেই"} — যাচাই করে নিশ্চিত করুন।`,
    doc_id: doc.id,
    invoice_json: {
      phone: doc.contact_phone || "",
      waLink: waLink(doc.contact_phone, WA_MSG_PAID),
    },
  });
  DB.logEvent("trxid_submit", {
    ipHash: visitorHash(req),
    meta: { doc: doc.id, country: doc.country, guest: true },
  });
  res.json({
    doc: shapeDoc(DB.getDoc(doc.id)),
    message: "TrxID “" + txId + "” পেয়েছি — অ্যাডমিন যাচাই করে সাধারণত ১ ঘণ্টার মধ্যে রিপোর্ট খুলে দেবেন।",
  });
});

/* গেস্টের স্ক্রিনে পেমেন্ট কার্ড দেখা গেল — ফানেলের ৩ নম্বর ধাপ (হিসাব মাত্র) */
app.post("/api/guest/pay-step-view", (req, res) => {
  const ip = req.ip || "x";
  if (!rateLimit(`paystep:${ip}`, 30, 60 * 60 * 1000)) return res.json({ ok: true });
  const docId = String(req.body?.docId || "").slice(0, 60);
  DB.logEvent("pay_step_view", { ipHash: visitorHash(req), meta: { doc: docId || null } });
  res.json({ ok: true });
});

/* গেস্ট টোকেন দিয়ে রিপোর্ট দেখা — লগইন ছাড়াই প্রাথমিক স্কোর (শুধু নিজের টোকেন জানা থাকলে) */
app.get("/api/guest/doc/:token", (req, res) => {
  const ip = req.ip || "x";
  if (!rateLimit(`guestview:${ip}`, 120, 60 * 60 * 1000))
    return res.status(429).json({ error: "অনেকবার চেষ্টা হয়েছে — একটু পরে আবার দেখুন।" });
  const token = String(req.params.token || "").trim();
  if (!/^[a-f0-9]{32}$/.test(token))
    return res.status(400).json({ error: "লিংকটি সঠিক নয়।" });
  const docs = DB.listDocsByGuest(token);
  if (!docs.length)
    return res.status(404).json({
      error:
        "এই লিংকের রিপোর্ট পাওয়া যায়নি — সম্ভবত এটি কোনো অ্যাকাউন্টে যুক্ত হয়ে গেছে, অথবা লিংকটি ভুল। লগইন করে ড্যাশবোর্ডে দেখুন।",
    });
  const d = docs[0];
  const rep = DB.getReportByDoc(d.id);
  /* লিংক দিয়েই ফেরত আসা গেস্টের কুকি আবার বসাতে হবে — নইলে নতুন ব্রাউজার/ফোনে বা
     শেয়ার করা লিংকে রিপোর্ট দেখা গেলেও পেমেন্ট জমা দিতে গিয়ে ৪০১ হয়
     ("আপনার সেশনের লিংকটি পাওয়া যায়নি")। কুকি আগে শুধু জমা দেওয়ার সময় বসত। */
  setGuestCookie(res, token);
  res.json({
    doc: {
      id: d.id,
      country: d.country,
      visaType: d.visa_type,
      agencyName: d.agency_name || "",
      status: d.status,
      paymentStatus: d.payment_status,
      amount: d.amount,
      createdAt: d.created_at,
      hasFile: !!d.file_path,
      licence: d.licence_json ? JSON.parse(d.licence_json) : null,
      contactPhone: d.contact_phone || "",
      transactionId: d.transaction_id || "",
    },
    preliminary: rep && d.payment_status !== "PAID" ? shapeReport(rep) : null,
    /* পেমেন্ট PAID হলে গেস্টকে পুরো রিপোর্ট দিতে হবে — আগে এই ফিল্ডই ছিল না,
       তাই টাকা নেওয়ার পরেও গেস্ট শুধু "আনলক হয়েছে" বার্তা দেখত। */
    report: d.payment_status === "PAID" && rep ? shapeReport(rep) : null,
    fullUnlocked: d.payment_status === "PAID",
    /* গেস্টও জানতে পারে তার পেমেন্ট অনুমোদন হয়েছে কি বাতিল হয়েছে (কারণসহ) */
    paymentNotice: DB.latestPaymentNotice(d.id),
    guestToken: token,
    paymentNumber: paymentNumber(),
    paymentInstructions: paymentInstructions(),
    contact: {
      phone: DB.getSetting("company_phone", ""),
      whatsapp: DB.getSetting("company_whatsapp", ""),
    },
  });
});

/* গেস্ট নিজের জমাগুলো দেখবে (শুধু কুকি থাকলে) */
app.get("/api/guest/docs", (req, res) => {
  const token = guestTokenOf(req);
  if (!token) return res.json({ docs: [] });
  const docs = DB.listDocsByGuest(token).map((d: any) => {
    const rep = DB.getReportByDoc(d.id);
    return {
      id: d.id,
      country: d.country,
      visaType: d.visa_type,
      agencyName: d.agency_name,
      status: d.status,
      paymentStatus: d.payment_status,
      amount: d.amount,
      createdAt: d.created_at,
      hasFile: !!d.file_path,
      preview: rep && d.payment_status !== "PAID" ? shapeReport(rep) : null,
      paymentNotice: DB.latestPaymentNotice(d.id),
    };
  });
  res.json({ docs, token });
});

/* অ্যাকাউন্ট খোলার সাথে সাথেই গেস্টের জমাগুলো তার অ্যাকাউন্টে যুক্ত হবে */
app.post("/api/guest/claim", requireAuth, (req, res) => {
  const token = guestTokenOf(req);
  if (!token) return res.json({ claimed: 0 });
  const claimed = DB.claimGuestDocs(token, req.user.id);
  if (claimed > 0) {
    DB.addLog(req.user.email, "GUEST_DOCS_LINKED", `${claimed}টি জমা অ্যাকাউন্টে যুক্ত হলো`, "SYSTEM");
    DB.logEvent("guest_claimed", { ipHash: visitorHash(req), meta: { count: claimed, user: req.user.email } });
    res.clearCookie(GUEST_COOKIE, { path: "/" });
  }
  res.json({ claimed });
});

/* পাবলিক তথ্য — ল্যান্ডিং পেজের দাম, যোগাযোগ ও সরকারি হিসাব (লগইন লাগে না) */
app.get("/api/public", (_req, res) => {
  const st = DB.licenceStats() as any[];
  const total = st.reduce((a, r) => a + r.c, 0);
  const active = st.find((r) => String(r.status).toLowerCase() === "active")?.c || 0;
  res.json({
    packages: getPackages().filter((p: any) => p.active !== false),
    contact: {
      phone: DB.getSetting("company_phone", ""),
      whatsapp: DB.getSetting("company_whatsapp", ""),
      address: DB.getSetting("company_address", ""),
    },
    paymentNumber: DB.getSetting("payment_number", ""),
    paymentInstructions: paymentInstructions(),
    licences: { total, active, notActive: total - active },
  });
});

app.patch("/api/docs/:id", requireAuth, (req, res) => {
  const doc = DB.getDoc(req.params.id);
  if (!doc) return res.status(404).json({ error: "ডকুমেন্ট পাওয়া যায়নি" });
  const isOwner = doc.user_id === req.user.id;
  const isAdmin = req.user.role === "ADMIN";
  if (!isOwner && !isAdmin) return res.status(403).json({ error: "অনুমতি নেই" });

  const b = req.body || {};
  /* পেমেন্ট স্টেটাস কখনোই সরাসরি PATCH দিয়ে বদলানো যাবে না — এতে ইনভয়েস,
     নোটিফিকেশন ও TrxID যাচাই বাদ দিয়ে অর্ডার PAID হয়ে যেত (টাকা-নেওয়ার বাইপাস)। */
  if (b.payment_status !== undefined || b.paymentStatus !== undefined)
    return res.status(400).json({
      error:
        "পেমেন্ট স্টেটাস বদলাতে অনুগ্রহ করে ট্রানজেকশন আইডি যাচাই (payment-verify) ব্যবহার করুন",
    });
  const updates: any = {};
  if (isAdmin) {
    if (b.status) updates.status = b.status;
    if (b.transaction_id !== undefined) updates.transaction_id = b.transaction_id;
    if (b.agency_name !== undefined) updates.agency_name = b.agency_name;
  }
  if (isOwner && b.transactionId) updates.transaction_id = b.transactionId;

  if (updates.agency_name !== undefined || (isOwner && b.agencyName)) {
    const nm = updates.agency_name ?? b.agencyName;
    updates.agency_name = nm;
    const lic = nm ? lookupAgency(String(nm)) : null;
    updates.licence_json = lic ? JSON.stringify(lic) : null;
  }

  DB.updateDoc(doc.id, updates);
  if (isAdmin)
    DB.addLog(req.user.email, "DOC_UPDATE", `${doc.id}: ${JSON.stringify(updates)}`, "SYSTEM");
  res.json({ doc: shapeDoc(DB.getDoc(doc.id)) });
});

/* ইউজার পেমেন্ট জানায় */
app.post("/api/docs/:id/pay", requireAuth, (req, res) => {
  const doc = DB.getDoc(req.params.id);
  if (!doc) return res.status(404).json({ error: "ডকুমেন্ট পাওয়া যায়নি" });
  if (doc.user_id !== req.user.id) return res.status(403).json({ error: "অনুমতি নেই" });
  const txId = String(req.body?.transactionId || "").trim();
  if (txId.length < 6) return res.status(400).json({ error: "সঠিক ট্রানজেকশন আইডি দিন — কমপক্ষে ৬ অক্ষর" });
  if (doc.payment_status === "PAID")
    return res.status(400).json({ error: "এই পেমেন্ট আগেই নিশ্চিত হয়েছে" });
  const blocked = paymentTxIdGuard(doc, txId);
  if (blocked) return res.status(blocked.status).json({ error: blocked.error });

  DB.updateDoc(doc.id, { transaction_id: txId, payment_status: "PENDING_VERIFICATION" });
  const u = DB.findUserById(doc.user_id) || {};
  const payPhone = normaliseBdPhone(u.mobile || doc.contact_phone || "");
  DB.createNotification({
    target_role: "ADMIN",
    type: "PAYMENT_RECEIVED",
    message: `পেমেন্ট জমা পড়েছে — ${doc.id}, ট্রানজেকশন ${txId}।${payPhone ? ` ফোন: ${payPhone} — হোয়াটসঅ্যাপে যোগাযোগ করুন।` : ""} যাচাই করে নিশ্চিত করুন।`,
    doc_id: doc.id,
    invoice_json: payPhone ? { phone: payPhone, waLink: waLink(payPhone, WA_MSG_PAID) } : undefined,
  });
  const m = mail.paymentReceived(req.user.email, doc.id, txId);
  sendMail(req.user.email, m.subject, m.html, m.text);
  res.json({ doc: shapeDoc(DB.getDoc(doc.id)) });
});

/* পেমেন্ট নিশ্চিত করার আসল কাজ — ইনভয়েস তৈরি, স্টেট PAID, ইউজারকে জানানো (দুটি রুট থেকেই ডাকা হয়) */
function approvePaymentDoc(doc: any, adminEmail: string) {
  /* ---------- idempotent: একই অর্ডারের দ্বিতীয় ইনভয়েস নয় ---------- */
  /* /confirm-payment ও /payment-verify — দুটোই এই ফাংশন ডাকে। ডাবল ক্লিক বা
     দুই রুটে অনুমোদন হলে আগে প্রতিবার নতুন ইনভয়েস হতো (পরীক্ষায় ৪ অর্ডারে ৬ ইনভয়েস)।
     এখন doc_id-র ইনভয়েস আগেই থাকলে পুরোনোটার নম্বরই ফেরত যায়। */
  const existingInvoice = DB.findInvoiceByDoc(doc.id);
  if (existingInvoice) {
    if (doc.payment_status !== "PAID" || doc.status !== "REVIEWING")
      DB.updateDoc(doc.id, { payment_status: "PAID", status: "REVIEWING" });
    DB.addLog(
      adminEmail,
      "PAYMENT_CONFIRMED_REPEAT",
      `${doc.id} → নতুন ইনভয়েস তৈরি হয়নি, আগের ${existingInvoice.invoice_no} ফেরত দেওয়া হলো`,
      "PAYMENT_VERIFICATION"
    );
    return existingInvoice.invoice_no;
  }

  const invoiceNo = DB.nextInvoiceNo();
  /* গেস্ট (সাইন-আপ ছাড়া) অর্ডারে user_id NULL → কোনো ইমেইল নেই। ইনভয়েসের
     user_email কলাম এখন ঐচ্ছিক, তাই null পাঠানো হয় (আগে এখানেই ৫০০ হতো)। */
  const buyer = DB.findUserById(doc.user_id) || {};
  const buyerEmail: string | null = buyer.email || null;
  try {
    DB.createInvoice({
      invoice_no: invoiceNo,
      doc_id: doc.id,
      user_email: buyerEmail,
      country: doc.country,
      visa_type: doc.visa_type,
      agency_name: doc.agency_name,
      package_type: doc.package_type,
      package_name: PACKAGE_BN[doc.package_type],
      amount: doc.amount,
      transaction_id: doc.transaction_id,
      payment_status: "PAID",
      paid_at: Date.now(),
      created_at: Date.now(),
    });
  } catch (e: any) {
    /* দুটো রিকোয়েস্ট একসাথে এলে (double click) UNIQUE index ভেতরের গার্ডটা
       শেষরক্ষা করে — তখন নতুন ইনভয়েস আটকে পুরোনোটাই ফেরত দিই। */
    const raced = DB.findInvoiceByDoc(doc.id);
    if (!raced) throw e;
    DB.updateDoc(doc.id, { payment_status: "PAID", status: "REVIEWING" });
    DB.addLog(
      adminEmail,
      "PAYMENT_CONFIRMED_REPEAT",
      `${doc.id} → রেস অবস্থায় দ্বিতীয় ইনভয়েস আটকানো হলো, আগের ${raced.invoice_no} ফেরত`,
      "PAYMENT_VERIFICATION"
    );
    return raced.invoice_no;
  }
  DB.updateDoc(doc.id, { payment_status: "PAID", status: "REVIEWING" });
  DB.createNotification({
    user_id: doc.user_id,
    target_role: "USER",
    type: "PAYMENT_CONFIRMED",
    message: `পেমেন্ট নিশ্চিত হয়েছে (ইনভয়েস ${invoiceNo})। রিপোর্ট আনলক হয়েছে — অডিট শুরু হয়েছে।`,
    doc_id: doc.id,
  });
  DB.createNotification({
    user_id: doc.user_id,
    target_role: "USER",
    type: "INVOICE_SENT",
    message: `ইনভয়েস ${invoiceNo} — ৳${doc.amount}, প্যাকেজ: ${PACKAGE_BN[doc.package_type]}`,
    doc_id: doc.id,
    invoice_json: {
      invoiceNo,
      amount: doc.amount,
      packageName: PACKAGE_BN[doc.package_type],
      txId: doc.transaction_id,
      userEmail: buyerEmail,
      ...(buyerEmail ? {} : { phone: doc.contact_phone || null, guest: true }),
    },
  });
  if (buyerEmail) {
    const m = mail.paymentConfirmed(buyerEmail, doc.id, doc.amount);
    sendMail(buyerEmail, m.subject, m.html, m.text);
  }
  DB.addLog(adminEmail, "PAYMENT_CONFIRMED", `${doc.id} → ${invoiceNo}`, "PAYMENT_VERIFICATION");

  /* ---------- এফিলিয়েট: টাকা নিশ্চিত হলেই কমিশন লেখা শুরু ("ডেলিভারির অপেক্ষায়") ---------- */
  try {
    const conv = AFF.createConversion({
      doc,
      buyer: {
        email: buyerEmail || undefined,
        mobile: buyer.mobile || undefined,
        phone: doc.contact_phone || undefined,
        userId: doc.user_id || undefined,
      },
      packageBn: PACKAGE_BN[doc.package_type],
    });
    if (conv.created && conv.conversion) {
      DB.logEvent("affiliate_conversion", {
        meta: {
          doc: doc.id,
          affiliate: conv.conversion.affiliate_id,
          status: conv.conversion.status,
          commission: conv.conversion.commission_bdt,
        },
      });
      DB.createNotification({
        target_role: "ADMIN",
        type: "AFFILIATE_COMMISSION",
        message:
          conv.conversion.status === "BLOCKED"
            ? `এফিলিয়েট কমিশন আটকে গেছে (${conv.conversion.code}) — ${conv.conversion.reason}`
            : `এফিলিয়েট কমিশন অপেক্ষমাণ (${conv.conversion.code}) — ৳${conv.conversion.commission_bdt}। রিপোর্ট ডেলিভারি হলে অনুমোদনের তালিকায় আসবে।`,
        doc_id: doc.id,
      });
    } else if (conv.created === false && conv.reason && conv.reason !== "NO_AFFILIATE") {
      DB.addLog(adminEmail, "AFFILIATE_SKIPPED", `${doc.id}: ${conv.reason}`, "AFFILIATE");
    }
  } catch (e: any) {
    console.error("এফিলিয়েট কমিশন লেখা ব্যর্থ:", e.message);
  }

  return invoiceNo;
}

/* অ্যাডমিন পেমেন্ট নিশ্চিত করে → ইনভয়েস + ইউজারকে জানানো */
app.post("/api/docs/:id/confirm-payment", requireAuth, requireAdmin, (req, res) => {
  const doc = DB.getDoc(req.params.id);
  if (!doc) return res.status(404).json({ error: "ডকুমেন্ট পাওয়া যায়নি" });
  if (!doc.transaction_id)
    return res.status(400).json({ error: "আগে ট্রানজেকশন আইডি লাগবে" });

  const invoiceNo = approvePaymentDoc(doc, req.user.email);
  DB.logEvent("order_paid", {
    ipHash: visitorHash(req),
    meta: { doc: doc.id, invoice: invoiceNo, amount: doc.amount, pkg: doc.package_type },
  });
  res.json({ invoiceNo, doc: shapeDoc(DB.getDoc(doc.id)) });
});

/* অ্যাডমিন TrxID যাচাই করে: অনুমোদন (PAID, রিপোর্ট আনলক + ইমেইল) বা বাতিল (UNPAID, কারণ সহ) */
app.post("/api/docs/:id/payment-verify", requireAuth, requireAdmin, (req, res) => {
  const doc = DB.getDoc(req.params.id);
  if (!doc) return res.status(404).json({ error: "ডকুমেন্ট পাওয়া যায়নি" });
  const action = String(req.body?.action || "");

  if (action === "approve") {
    if (!doc.transaction_id)
      return res.status(400).json({ error: "ট্রানজেকশন আইডি নেই — যাচাই করা যাবে না" });
    const invoiceNo = approvePaymentDoc(doc, req.user.email);
    DB.logEvent("order_paid", {
      ipHash: visitorHash(req),
      meta: { doc: doc.id, invoice: invoiceNo, amount: doc.amount, pkg: doc.package_type },
    });
    return res.json({ ok: true, action: "approve", invoiceNo, doc: shapeDoc(DB.getDoc(doc.id)) });
  }

  if (action === "reject") {
    const reason = String(req.body?.reason || "").trim();
    DB.updateDoc(doc.id, { payment_status: "UNPAID" });
    DB.createNotification({
      user_id: doc.user_id,
      target_role: "USER",
      type: "PAYMENT_REJECTED",
      message: `পেমেন্ট যাচাই করা যায়নি — ${reason || "তথ্য মেলেনি"}। সঠিক TrxID দিয়ে আবার জমা দিন।`,
      doc_id: doc.id,
    });
    const to = (DB.findUserById(doc.user_id) || {}).email;
    if (to) {
      const m = mail.paymentRejected(to, doc.id, reason);
      sendMail(to, m.subject, m.html, m.text);
    }
    DB.addLog(req.user.email, "PAYMENT_REJECTED", `${doc.id}: ${reason || "কারণ দেওয়া হয়নি"}`, "PAYMENT_VERIFICATION");
    return res.json({ ok: true, action: "reject", doc: shapeDoc(DB.getDoc(doc.id)) });
  }

  return res.status(400).json({ error: "action দিতে হবে (approve / reject)" });
});

/* অ্যাডমিন রিপোর্ট সেভ (AI বা অফিসার রিভিউ) — এখনো কাস্টমারকে দেখা যায় না */
app.post("/api/docs/:id/report", requireAuth, requireAdmin, (req, res) => {
  const doc = DB.getDoc(req.params.id);
  if (!doc) return res.status(404).json({ error: "ডকুমেন্ট পাওয়া যায়নি" });
  const { score, status, riskFactors, findings, officerName, officerNote } = req.body || {};
  if (typeof score !== "number")
    return res.status(400).json({ error: "স্কোর লাগবে (০-১০০)" });

  const existing = DB.getReportByDoc(doc.id);
  // প্রিলিমিনারি রিপোর্ট (PRE-) থাকলে চূড়ান্ত রিপোর্টের নিজের আইডি হবে
  const reportId =
    existing && existing.report_id && !String(existing.report_id).startsWith("PRE-")
      ? existing.report_id
      : `VCB-${doc.id.slice(4, 12).toUpperCase()}`;
  const rep = DB.upsertReport({
    doc_id: doc.id,
    report_id: reportId,
    score: Math.max(0, Math.min(100, Math.round(score))),
    status: status || "Suspicious",
    risk_factors: riskFactors || [],
    findings: findings || "",
    verified_at: Date.now(),
    officer_name: officerName || null,
    officer_note: officerNote || null,
  });
  DB.updateDoc(doc.id, { status: "REVIEWING" });
  DB.addLog(req.user.email, "REPORT_SAVED", `${doc.id} → ${reportId}`, "REPORT_APPROVAL");
  res.json({ report: shapeReport(rep) });
});

/* রিপোর্ট পাবলিশ — এখন কাস্টমার দেখতে ও ইমেইল পায় */
app.post("/api/docs/:id/publish", requireAuth, requireAdmin, (req, res) => {
  const doc = DB.getDoc(req.params.id);
  if (!doc) return res.status(404).json({ error: "ডকুমেন্ট পাওয়া যায়নি" });
  const rep = DB.getReportByDoc(doc.id);
  if (!rep) return res.status(400).json({ error: "আগে রিপোর্ট তৈরি করুন" });

  DB.updateDoc(doc.id, { status: "COMPLETED" });
  DB.createNotification({
    user_id: doc.user_id,
    target_role: "USER",
    type: "AUDIT_COMPLETED",
    message: `আপনার অডিট রিপোর্ট (${rep.report_id}) প্রস্তুত।`,
    doc_id: doc.id,
  });
  const to = (DB.findUserById(doc.user_id) || {}).email;
  if (to) {
    const m = mail.reportReady(to, doc.id);
    sendMail(to, m.subject, m.html, m.text);
  }
  DB.addLog(req.user.email, "REPORT_PUBLISHED", `${doc.id} → ${rep.report_id}`, "REPORT_APPROVAL");

  /* ---------- এফিলিয়েট: রিপোর্ট ডেলিভারি হলো → কমিশন "অনুমোদনের অপেক্ষায়" ---------- */
  try {
    const conv = AFF.markDelivered(doc.id);
    if (conv && conv.status === "PENDING") {
      DB.createNotification({
        target_role: "ADMIN",
        type: "AFFILIATE_COMMISSION",
        message: `এফিলিয়েট কমিশন অনুমোদনের অপেক্ষায় (${conv.code}) — ৳${conv.commission_bdt}। অ্যাডমিন প্যানেল → এফিলিয়েট অংশে যাচাই করে অনুমোদন দিন।`,
        doc_id: doc.id,
      });
    }
  } catch (e: any) {
    console.error("এফিলিয়েট ডেলিভারি চিহ্নিত করা ব্যর্থ:", e.message);
  }

  res.json({ report: shapeReport(rep), mailSent: mailConfigured() });
});

/* রিমাইন্ডার পাঠানো (অ্যাডমিন) */
app.post("/api/docs/:id/remind", requireAuth, requireAdmin, (req, res) => {
  const doc = DB.getDoc(req.params.id);
  if (!doc) return res.status(404).json({ error: "ডকুমেন্ট পাওয়া যায়নি" });
  const to = (DB.findUserById(doc.user_id) || {}).email;
  DB.createNotification({
    user_id: doc.user_id,
    target_role: "USER",
    type: "PAYMENT_REMINDER",
    message: `৳${doc.amount} ফি এখনো বাকি (ডকুমেন্ট ${doc.id})।`,
    doc_id: doc.id,
  });
  if (to) {
    const m = mail.paymentReminder(to, doc.id, doc.amount);
    sendMail(to, m.subject, m.html, m.text);
  }
  DB.addLog(req.user.email, "REMINDER_SENT", doc.id, "PAYMENT_VERIFICATION");
  res.json({ ok: true, mailConfigured: mailConfigured() });
});

/* ইনভয়েস ইমেইল আবার পাঠানো (অ্যাডমিন) */
app.post("/api/docs/:id/invoice", requireAuth, requireAdmin, async (req, res) => {
  const doc = DB.getDoc(req.params.id);
  if (!doc) return res.status(404).json({ error: "ডকুমেন্ট পাওয়া যায়নি" });
  const user = DB.findUserById(doc.user_id);
  if (!user) return res.status(404).json({ error: "কাস্টমার পাওয়া যায়নি" });

  const invoiceNo = DB.nextInvoiceNo();
  DB.createInvoice({
    invoice_no: invoiceNo,
    doc_id: doc.id,
    user_email: user.email,
    country: doc.country,
    visa_type: doc.visa_type,
    agency_name: doc.agency_name,
    package_type: doc.package_type,
    package_name: PACKAGE_BN[doc.package_type],
    amount: doc.amount,
    transaction_id: doc.transaction_id || "PENDING",
    payment_status: doc.payment_status,
    paid_at: doc.payment_status === "PAID" ? Date.now() : null,
    created_at: Date.now(),
  });
  DB.createNotification({
    user_id: doc.user_id,
    target_role: "USER",
    type: "INVOICE_SENT",
    message: `ইনভয়েস ${invoiceNo} — ৳${doc.amount}, প্যাকেজ: ${PACKAGE_BN[doc.package_type]}`,
    doc_id: doc.id,
    invoice_json: {
      invoiceNo,
      amount: doc.amount,
      packageName: PACKAGE_BN[doc.package_type],
      txId: doc.transaction_id || "",
      userEmail: user.email,
    },
  });
  const sent = await sendMail(
    user.email,
    `ইনভয়েস ${invoiceNo} — VisaChecker BD`,
    `<p>ইনভয়েস নং: <b>${invoiceNo}</b></p><p>প্যাকেজ: ${PACKAGE_BN[doc.package_type]}</p><p>পরিমাণ: <b>৳${doc.amount}</b></p><p>ডকুমেন্ট আইডি: ${doc.id}</p>`,
    `ইনভয়েস ${invoiceNo} — ৳${doc.amount} (${PACKAGE_BN[doc.package_type]})`
  );
  DB.addLog(req.user.email, "INVOICE_SENT", `${invoiceNo} → ${user.email}`, "PAYMENT_VERIFICATION");
  res.json({ ok: true, invoiceNo, mailSent: sent });
});

/* আপলোড করা ফাইল — কেবল মালিক বা অ্যাডমিন */
app.get("/api/docs/:id/file", requireAuth, (req, res) => {
  const doc = DB.getDoc(req.params.id);
  if (!doc || !doc.file_path) return res.status(404).end();
  if (doc.user_id !== req.user.id && req.user.role !== "ADMIN")
    return res.status(403).end();
  const p = path.join(DB.UPLOAD_DIR, doc.file_path);
  if (!fs.existsSync(p)) return res.status(404).end();
  res.setHeader("Content-Type", doc.file_mime || "image/jpeg");
  res.setHeader("Cache-Control", "private, max-age=3600");
  fs.createReadStream(p).pipe(res);
});

/* ============================ AI (সার্ভার-সাইড) ============================ */
/* key অ্যাডমিন প্যানেল থেকে (ডেটাবেসে) আসে — না থাকলে env (GEMINI_API_KEY) ফলব্যাক।
   নতুন key বসালে রিস্টার্ট ছাড়াই কাজ করে (key বদলালে ক্লায়েন্ট নতুন করে তৈরি হয়)। */
function aiKey(): string {
  return DB.getSetting("gemini_api_key", process.env.GEMINI_API_KEY || "");
}
let _aiCache: { key: string; client: any } | null = null;
function aiClient(): any {
  const k = aiKey();
  if (!k) return null;
  if (_aiCache && _aiCache.key === k) return _aiCache.client;
  try {
    const c = new GoogleGenAI({ apiKey: k });
    _aiCache = { key: k, client: c };
    return c;
  } catch {
    return null;
  }
}

async function runAudit(opts: {
  country: string;
  visaType: string;
  agencyName?: string;
  imageBase64?: string;
  preliminary?: boolean;
  licence?: any;
}) {
  const client = aiClient();
  if (!client)
    throw new Error("Gemini API key সেট করা নেই — অ্যাডমিন প্যানেল → AI সেটিংস-এ key বসান");
  const licenceLine = opts.licence
    ? opts.licence.found
      ? `Recruiting agency "${opts.agencyName}" licence status per Bangladesh government list (oep.gov.bd): ${opts.licence.status} (RL ${opts.licence.rl_no}, valid until ${opts.licence.valid_until}).`
      : `The agency named "${opts.agencyName}" does NOT appear in Bangladesh's official recruiting-agency licence list. That is itself a major red flag (likely an unlicensed broker / "dalal").`
    : "Agency licence check not available (no agency name supplied).";

  const prompt = `You are assisting a document-review service in Bangladesh. Examine the attached visa/document image.
Destination country: ${opts.country}
Visa type: ${opts.visaType}
${licenceLine}

TASK: describe only what you can actually observe in the image plus the licence fact above.
Look for: mismatched fonts, inconsistent layout, misaligned stamps or seals, altered/edited regions, missing or implausible machine-readable zone, spelling errors in names, dates that contradict each other, photograph that looks pasted, and country-specific template implausibility for ${opts.country}.
${
    opts.preliminary
      ? "This is a QUICK preliminary scan: report only clear, obvious red flags and keep it short."
      : "This is a fuller review: be thorough and specific about what you see."
  }
IMPORTANT RULES:
- You are NOT connected to any embassy, immigration or visa database. Never claim a document is genuine or officially verified.
- The score is a risk indicator only: 0 = many red flags, 100 = nothing suspicious visible in the image.
- Never state that the visa is "guaranteed", "officially approved" or "verified by authorities".
- Write the findings in simple Bangla (একদম সোজা ভাষায়), 3-6 short sentences, addressed to the applicant.
- List each risk factor in simple Bangla, maximum 6 items.
Return JSON only.`;

  const parts: any[] = [{ text: prompt }];
  if (opts.imageBase64) {
    const m = /^data:([^;]+);base64,(.*)$/s.exec(opts.imageBase64);
    parts.push({
      inlineData: {
        mimeType: m ? m[1] : "image/jpeg",
        data: m ? m[2] : opts.imageBase64,
      },
    });
  }

  const response = await client.models.generateContent({
    model: aiModel(),
    contents: { parts },
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          score: { type: Type.NUMBER, description: "risk indicator 0-100, higher = less suspicious" },
          status: { type: Type.STRING, description: "One of: Genuine, Suspicious, Fraud" },
          riskFactors: { type: Type.ARRAY, items: { type: Type.STRING } },
          findings: { type: Type.STRING },
        },
        required: ["score", "status", "riskFactors", "findings"],
      },
    },
  });
  return JSON.parse(response.text || "{}");
}

/* ফ্রি প্রিলিমিনারি স্ক্যান — রেট-লিমিটেড, কারণ এর API খরচ আছে */
app.post("/api/ai/preliminary", (req, res) => {
  const ip = req.ip || "x";
  if (!rateLimit(`ai:${ip}`, 6, 24 * 60 * 60 * 1000))
    return res.status(429).json({ error: "আজকের ফ্রি চেক শেষ। আগামীকাল আবার চেষ্টা করুন।" });
  const { country, visaType, agencyName, imageBase64 } = req.body || {};
  if (!imageBase64) return res.status(400).json({ error: "ছবি দিন" });
  runAudit({
    country: country || "অজানা",
    visaType: visaType || "অজানা",
    agencyName,
    imageBase64,
    preliminary: true,
    licence: agencyName ? lookupAgency(String(agencyName)) : null,
  })
    .then((r) => res.json({ result: r, note: "এটি প্রাথমিক AI ইঙ্গিত, সরকারি যাচাই নয়।" }))
    .catch((e) => res.status(500).json({ error: e.message }));
});

/* অ্যাডমিন AI রিপোর্ট (ডকুমেন্ট সেভ + অফিসার রিভিউ পরে) */
app.post("/api/docs/:id/ai-audit", requireAuth, requireAdmin, async (req, res) => {
  const doc = DB.getDoc(req.params.id);
  if (!doc) return res.status(404).json({ error: "ডকুমেন্ট পাওয়া যায়নি" });
  let imageBase64: string | undefined;
  if (doc.file_path) {
    const p = path.join(DB.UPLOAD_DIR, doc.file_path);
    if (fs.existsSync(p))
      imageBase64 = `data:${doc.file_mime};base64,${fs.readFileSync(p).toString("base64")}`;
  }
  try {
    const r = await runAudit({
      country: doc.country,
      visaType: doc.visa_type,
      agencyName: doc.agency_name,
      imageBase64,
      licence: doc.licence_json ? JSON.parse(doc.licence_json) : null,
    });
    DB.updateDoc(doc.id, { status: "REVIEWING" });
    DB.addLog(req.user.email, "AI_GENERATED", doc.id, "AI_GENERATION");
    res.json({ result: r });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

/* ============================ AI সেলফ-টেস্ট ============================ */
/* আপনার Gemini key কাজ করছে কি না, আর কোন মডেল পাওয়া যাচ্ছে — এক ক্লিকে দেখা যায়। */
app.get("/api/ai/selftest", requireAuth, requireAdmin, async (req, res) => {
  const client = aiClient();
  const out: any = {
    keySet: !!aiKey(),
    keySource: DB.getSetting("gemini_api_key", "")
      ? "অ্যাডমিন প্যানেল (ডেটাবেস)"
      : process.env.GEMINI_API_KEY
      ? "env ফাইল"
      : "কোথাও সেট করা নেই",
    model: aiModel(),
    clientReady: !!client,
  };
  if (!client) {
    out.result = "Gemini key সেট করা নেই — অ্যাডমিন প্যানেল → AI সেটিংস-এ key বসিয়ে সেভ করুন";
    return res.json(out);
  }
  const t0 = Date.now();
  try {
    const r = await client.models.generateContent({
      model: aiModel(),
      contents: { parts: [{ text: 'শুধু এই JSON ফেরত দাও: {"ok": true}' }] },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: { ok: { type: Type.BOOLEAN } },
          required: ["ok"],
        },
      },
    });
    const usage: any = (r as any).usageMetadata || {};
    out.ok = true;
    out.ms = Date.now() - t0;
    out.reply = r.text;
    out.tokens = {
      input: usage.promptTokenCount ?? null,
      output: usage.candidatesTokenCount ?? null,
    };
    const inTok = usage.promptTokenCount || 0;
    const outTok = usage.candidatesTokenCount || 0;
    // gemini-3-flash-preview: $0.50/1M input, $3.00/1M output; ডলার ≈ ৳123
    out.estimatedCostBdtPerCall = +(((inTok * 0.5 + outTok * 3.0) / 1_000_000) * 123).toFixed(4);
    out.note = "key ঠিক আছে এবং এই মডেল পাওয়া যাচ্ছে।";
  } catch (e: any) {
    out.ok = false;
    out.ms = Date.now() - t0;
    out.error = e?.message || String(e);
    out.note =
      "key বা মডেল কাজ করছে না। GEMINI_MODEL বদলে দেখুন — যেমন gemini-2.5-flash বা gemini-3-flash-preview।";
  }
  res.json(out);
});

/* ============================ লাইসেন্স যাচাই (পাবলিক) ============================ */
export function lookupAgency(q: string) {
  const raw = String(q).trim();
  const rlMatch = /(\d{1,5})/.exec(raw.replace(/^RL/i, ""));
  if (/^rl\s*\d/i.test(raw) && rlMatch) {
    const key = `RL${String(parseInt(rlMatch[1], 10)).padStart(4, "0")}`;
    const row = DB.lookupLicenceByRl(key);
    if (row)
      return {
        found: true,
        rl_no: row.rl_no,
        name: row.name,
        status: row.status,
        status_bn: statusBn(row.status),
        risk: statusRisk(row.status),
        valid_until: row.valid_until,
        source: "oep.gov.bd",
      };
    return { found: false, query: raw, risk: "UNKNOWN", source: "oep.gov.bd" };
  }
  const rows = DB.searchLicencesByName(raw, 3);
  if (!rows.length) return { found: false, query: raw, risk: "UNKNOWN", source: "oep.gov.bd" };
  const best = rows[0];
  return {
    found: true,
    matched_by: "name",
    rl_no: best.rl_no,
    name: best.name,
    status: best.status,
    status_bn: statusBn(best.status),
    risk: statusRisk(best.status),
    valid_until: best.valid_until,
    also_found: rows.slice(1).map((r: any) => `${r.rl_no} — ${r.name}`),
    source: "oep.gov.bd",
  };
}

function statusBn(s: string) {
  const k = String(s).toLowerCase();
  return (
    {
      active: "সক্রিয়",
      expired: "মেয়াদ শেষ",
      cancelled: "বাতিল",
      suspended: "স্থগিত",
      "server locked": "লক করা",
    } as Record<string, string>
  )[k] || s;
}
function statusRisk(s: string) {
  const k = String(s).toLowerCase();
  if (k === "active") return "LOW";
  if (k === "expired") return "HIGH";
  return "CRITICAL";
}

app.get("/api/licence/check", (req, res) => {
  const ip = req.ip || "x";
  if (!rateLimit(`lic:${ip}`, 60, 60 * 60 * 1000))
    return res.status(429).json({ error: "একটু পরে আবার চেষ্টা করুন।" });
  const q = String(req.query.q || "").trim();
  if (q.length < 3) return res.status(400).json({ error: "কিছু লিখুন" });
  const lic = lookupAgency(q);
  DB.logEvent("licence_check", {
    ipHash: visitorHash(req),
    meta: { q, found: !!lic?.found, rl: (lic as any)?.rl_no || null },
  });
  if (!lic) return res.json({ found: false, query: q });
  if (lic.found) {
    const row = DB.lookupLicenceByRl(lic.rl_no);
    return res.json({ ...lic, address: row?.address, phone: row?.phone });
  }
  res.json(lic);
});

app.get("/api/licence/stats", (req, res) => {
  const rows = DB.licenceStats() as any[];
  const total = rows.reduce((a, r) => a + r.c, 0);
  const active = rows.find((r) => r.status.toLowerCase() === "active")?.c || 0;
  res.json({
    total,
    byStatus: rows,
    notActive: total - active,
    notActivePct: total ? +(((total - active) / total) * 100).toFixed(1) : 0,
    source: "https://www.oep.gov.bd/agencies",
    updatedAt: Number(DB.getSetting("licences_updated_at", "0")),
  });
});

/* সরকারি তালিকা নামানো */
export async function refreshLicences(): Promise<number> {
  const url = "https://www.oep.gov.bd/agencies";
  const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (VisaCheckerBD)" } });
  if (!r.ok) throw new Error(`oep.gov.bd → HTTP ${r.status}`);
  const html = await r.text();
  const decode = (x: string) =>
    x
      .replace(/<[^>]+>/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&nbsp;/g, " ")
      .replace(/&#39;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/\s+/g, " ")
      .trim();
  const rows: any[] = [];
  const seen = new Set<string>();
  for (const tr of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const cells = [...tr[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((c) => decode(c[1]));
    if (cells.length < 7) continue;
    const m = /RL\s*0*(\d{1,5})/.exec(cells[1]);
    if (!m) continue;
    const rl = `RL${String(parseInt(m[1], 10)).padStart(4, "0")}`;
    if (seen.has(rl + cells[2])) continue;
    seen.add(rl + cells[2]);
    rows.push({
      rl_no: rl,
      name: cells[2],
      address: cells[3],
      phone: cells[4],
      status: cells[5],
      valid_until: cells[6],
    });
  }
  if (rows.length < 100) throw new Error(`পার্সিং সন্দেহজনক — মাত্র ${rows.length} সারি`);
  DB.upsertLicences(rows);
  console.log(`✅ লাইসেন্স তালিকা হালনাগাদ: ${rows.length}টি এজেন্সি`);
  return rows.length;
}

app.post("/api/licence/refresh", requireAuth, requireAdmin, async (req, res) => {
  try {
    const n = await refreshLicences();
    DB.addLog(req.user.email, "LICENCE_REFRESH", `${n} rows`, "SYSTEM");
    res.json({ ok: true, count: n });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

/* ============================ চ্যাট (ডেটাবেসে) ============================ */
app.get("/api/chat", requireAuth, (req, res) => {
  if (req.user.role === "ADMIN") {
    const sessions = DB.listChatSessions();
    const userId = req.query.userId as string | undefined;
    res.json({ sessions, messages: userId ? DB.listChat(userId) : [] });
  } else {
    res.json({ sessions: [], messages: DB.listChat(req.user.id) });
  }
});

app.post("/api/chat", requireAuth, (req, res) => {
  const text = String(req.body?.text || "").trim().slice(0, 2000);
  if (!text) return res.status(400).json({ error: "কিছু লিখুন" });
  const isAdmin = req.user.role === "ADMIN";
  const userId = isAdmin ? String(req.body?.userId || "") : req.user.id;
  if (!userId) return res.status(400).json({ error: "কাস্টমার বাছুন" });
  const target = DB.findUserById(userId);
  if (!target) return res.status(404).json({ error: "কাস্টমার পাওয়া যায়নি" });

  DB.addChat({
    user_id: userId,
    user_email: target.email,
    sender_role: isAdmin ? "ADMIN" : "USER",
    sender_email: req.user.email,
    text,
  });
  const messages = DB.listChat(userId);
  io.to(`user:${userId}`).emit("chat", { userId, messages });
  io.to("admins").emit("chat", { userId, messages, sessions: DB.listChatSessions() });
  res.json({ ok: true, messages });
});

app.post("/api/chat/:userId/read", requireAuth, requireAdmin, (req, res) => {
  DB.markChatRead(req.params.userId);
  res.json({ ok: true });
});

/* ============================ নোটিফিকেশন ============================ */
app.post("/api/notifications/:id/read", requireAuth, (req, res) => {
  DB.markNotificationRead(req.params.id);
  res.json({ ok: true });
});

/* ============================ অ্যাডমিন: ইউজার ============================ */
/* সাইটের সাধারণ পরিসংখ্যান — শুধু অ্যাডমিন দেখবে */
app.get("/api/admin/stats", requireAuth, requireAdmin, (_req, res) => {
  res.json({
    today: DB.eventStats(1),
    last7: DB.eventStats(7),
    last30: DB.eventStats(30),
  });
});

/* মালিকের ড্যাশবোর্ডের ৩টি সংখ্যা — ডেটাবেস থেকে সরাসরি COUNT (বানানো নয়) */
app.get("/api/admin/overview", requireAuth, requireAdmin, (_req, res) => {
  res.json(DB.overviewCounts());
});

/* ফর্ম দিয়েছে — টাকা দেয়নি: UNPAID ডকুমেন্টের তালিকা + এক-ক্লিক হোয়াটসঅ্যাপ */
app.get("/api/admin/unpaid", requireAuth, requireAdmin, (_req, res) => {
  const docs = DB.unpaidDocs();
  res.json({
    count: docs.length,
    docs: docs.map((d: any) => ({
      id: d.id,
      country: d.country,
      visaType: d.visa_type,
      agencyName: d.agency_name || "",
      phone: d.contact_phone || "",
      amount: Number(d.amount) || 0,
      createdAt: d.created_at,
      guest: !d.user_id,
      email: d.user_id ? (DB.findUserById(d.user_id) || {}).email || "" : "",
      waLink: waLink(d.contact_phone, WA_MSG_UNPAID),
    })),
  });
});

/* ফানেলের ৪ ধাপ — আজ ও শেষ ৭ দিন (events.created_at মিলিসেকেন্ডে) */
app.get("/api/admin/funnel", requireAuth, requireAdmin, (_req, res) => {
  const nowMs = Date.now();
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  res.json({
    today: DB.funnelCounts(d.getTime()),
    last7: DB.funnelCounts(nowMs - 7 * 24 * 60 * 60 * 1000),
  });
});

/* ইমেইল ক্যাম্পেইনের হিসাব — কতজন পেল, কতজন এলো, কতজন বাদ পড়ল */
app.get("/api/admin/campaign", requireAuth, requireAdmin, (_req, res) => {
  res.json(DB.campaignStats());
});

app.get("/api/admin/users", requireAuth, requireAdmin, (req, res) => {
  res.json({ users: DB.listUsers() });
});
app.patch("/api/admin/users/:id", requireAuth, requireAdmin, (req, res) => {
  DB.updateUser(req.params.id, req.body || {});
  DB.addLog(req.user.email, "USER_UPDATE", `${req.params.id}: ${JSON.stringify(req.body)}`, "SYSTEM");
  res.json({ ok: true, users: DB.listUsers() });
});

/* ============================ অ্যাডমিন সেটিংস ============================ */
const SETTING_KEYS = [
  "payment_number",
  "payment_instructions",
  "smtp_host",
  "smtp_port",
  "smtp_user",
  "smtp_from",
  "smtp_enabled",
  "ai_model",
  "ai_enabled",
  "maintenance",
  "maintenance_msg",
  "company_phone",
  "company_whatsapp",
  "company_address",
  "ga4_property_id",
];

app.get("/api/admin/settings", requireAuth, requireAdmin, (req, res) => {
  const out: any = { packages: getPackages() };
  for (const k of SETTING_KEYS) out[k] = DB.getSetting(k, "");
  out.mailer = mailerStatus();
  out.aiKeySet = !!aiKey();
  out.aiKeySource = DB.getSetting("gemini_api_key", "") ? "panel" : process.env.GEMINI_API_KEY ? "env" : "none";
  out.bingKeySet = !!DB.getSetting("bing_api_key", "");
  out.gaJsonSet = !!DB.getSetting("ga4_service_account_json", "");
  res.json(out);
});

app.put("/api/admin/settings", requireAuth, requireAdmin, (req, res) => {
  const b = req.body || {};
  const saved: string[] = [];

  for (const k of SETTING_KEYS) {
    if (b[k] !== undefined && b[k] !== null) {
      DB.setSetting(k, String(b[k]));
      saved.push(k);
    }
  }
  // SMTP পাসওয়ার্ড খালি পাঠালে আগেরটা রেখে দেওয়া হয়
  if (typeof b.smtp_pass === "string" && b.smtp_pass.trim() !== "") {
    DB.setSetting("smtp_pass", b.smtp_pass.trim());
    saved.push("smtp_pass");
  }
  // Gemini key — অ্যাডমিন প্যানেল থেকেই বসানো যায় (খালি পাঠালে আগেরটা থাকবে)
  if (typeof b.gemini_api_key === "string" && b.gemini_api_key.trim() !== "") {
    DB.setSetting("gemini_api_key", b.gemini_api_key.trim());
    saved.push("gemini_api_key");
    DB.addLog(req.user.email, "AI_KEY_SAVED", "Gemini API key অ্যাডমিন প্যানেল থেকে সেভ করা হয়েছে", "SYSTEM");
  }
  // Bing Webmaster API key — অ্যাডমিন প্যানেল থেকেই (খালি পাঠালে আগেরটা থাকবে)
  if (typeof b.bing_api_key === "string" && b.bing_api_key.trim() !== "") {
    DB.setSetting("bing_api_key", b.bing_api_key.trim());
    saved.push("bing_api_key");
    DB.addLog(req.user.email, "SEO_KEY_SAVED", "Bing Webmaster API key সেভ করা হয়েছে", "SYSTEM");
  }
  // GA4 service account JSON (মূল্যবান ফাইল — কখনো ফেরত পাঠানো হয় না)
  if (typeof b.ga4_service_account_json === "string" && b.ga4_service_account_json.trim() !== "") {
    const raw = b.ga4_service_account_json.trim();
    try {
      const j = JSON.parse(raw);
      if (!j.client_email || !j.private_key) throw new Error("client_email/private_key নেই");
      DB.setSetting("ga4_service_account_json", raw);
      saved.push("ga4_service_account_json");
      DB.addLog(req.user.email, "SEO_KEY_SAVED", `GA4 service account সেভ (${j.client_email})`, "SYSTEM");
    } catch (e: any) {
      return res.status(400).json({ error: "GA4 JSON ঠিক নয়: " + e.message });
    }
  }
  if (Array.isArray(b.packages)) {
    const clean = b.packages
      .filter((p: any) => p && p.code)
      .map((p: any) => ({
        code: String(p.code).toUpperCase().slice(0, 20),
        nameBn: String(p.nameBn || p.code),
        nameEn: String(p.nameEn || p.code),
        price: Math.max(0, Math.round(Number(p.price) || 0)),
        timeBn: String(p.timeBn || ""),
        timeSub: String(p.timeSub || ""),
        active: p.active !== false,
      }));
    if (clean.length) {
      DB.setSetting("packages", JSON.stringify(clean));
      saved.push("packages");
    }
  }
  _mailerCache = null; // নতুন SMTP সেটিং সাথে সাথেই কার্যকর হবে
  DB.addLog(req.user.email, "SETTINGS_UPDATED", saved.join(", "), "SYSTEM");

  const out: any = { packages: getPackages(), mailer: mailerStatus() };
  for (const k of SETTING_KEYS) out[k] = DB.getSetting(k, "");
  res.json({ ok: true, saved, settings: out });
});

/* সংযোগ যাচাই: Bing Webmaster API key ও GA4 service account আসলেই কাজ করে কি না */
app.post("/api/admin/settings/seo-test", requireAuth, requireAdmin, async (req, res) => {
  const out: any = { bing: { ok: false, note: "" }, ga: { ok: false, note: "" } };

  // ---- Bing ----
  const bk = DB.getSetting("bing_api_key", "");
  if (!bk) out.bing.note = "Bing key এখনো সেভ করা হয়নি";
  else {
    try {
      const r = await fetch(`https://ssl.bing.com/webmaster/api.svc/json/GetUserSites?apikey=${encodeURIComponent(bk)}`, { signal: AbortSignal.timeout(20000) });
      const j: any = await r.json();
      if (j && Array.isArray(j.d)) {
        out.bing.ok = true;
        out.bing.sites = j.d.map((x: any) => x.Url);
        out.bing.note = `${j.d.length}টি সাইট পাওয়া গেছে`;
      } else out.bing.note = (j && (j.Message || j.ErrorCode)) || "Bing উত্তর দেয়নি";
    } catch (e: any) { out.bing.note = "সংযোগ ব্যর্থ: " + e.message; }
  }

  // ---- GA4 (service account → JWT → access token → property) ----
  const raw = DB.getSetting("ga4_service_account_json", "");
  const propId = DB.getSetting("ga4_property_id", "");
  if (!raw) out.ga.note = "GA4 service account JSON এখনো সেভ করা হয়নি";
  else if (!propId) out.ga.note = "GA4 Property ID দেওয়া হয়নি (যেমন 123456789)";
  else {
    try {
      const sa = JSON.parse(raw);   // crypto উপরে import করা আছে
      const now = Math.floor(Date.now() / 1000);
      const b64 = (o: any) => Buffer.from(JSON.stringify(o)).toString("base64url");
      const head = b64({ alg: "RS256", typ: "JWT" });
      const claim = b64({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/analytics.readonly", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 });
      const sg = crypto.createSign("RSA-SHA256");
      sg.update(head + "." + claim);
      const jwt = head + "." + claim + "." + sg.sign(sa.private_key).toString("base64url");
      const tr = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }),
        signal: AbortSignal.timeout(20000),
      });
      const tj: any = await tr.json();
      if (!tj.access_token) throw new Error(tj.error_description || "টোকেন পাওয়া যায়নি");
      const pr = await fetch(`https://analyticsadmin.googleapis.com/v1beta/properties/${propId}`, { headers: { Authorization: "Bearer " + tj.access_token }, signal: AbortSignal.timeout(20000) });
      const pj: any = await pr.json();
      if (pj && pj.name) {
        out.ga.ok = true;
        out.ga.property = pj.displayName || pj.name;
        out.ga.note = "সংযোগ সফল";
        out.ga.timeZone = pj.timeZone;
        // কোন সাইট/অ্যাপ ট্র্যাক করছে — ভুল প্রপার্টি হলে সাথে সাথে ধরা পড়বে
        try {
          const st = await (await fetch(`https://analyticsadmin.googleapis.com/v1beta/properties/${propId}/dataStreams`, { headers: { Authorization: "Bearer " + tj.access_token }, signal: AbortSignal.timeout(20000) })).json();
          out.ga.streams = (st.dataStreams || []).map((d: any) => (d.webStreamData && d.webStreamData.defaultUri) || d.displayName);
        } catch {}
        // ডেটা পড়ার API চালু আছে কি না
        try {
          const dr = await (await fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${propId}:runReport`, {
            method: "POST", headers: { Authorization: "Bearer " + tj.access_token, "Content-Type": "application/json" },
            body: JSON.stringify({ dateRanges: [{ startDate: "7daysAgo", endDate: "today" }], metrics: [{ name: "sessions" }] }),
            signal: AbortSignal.timeout(20000),
          })).json();
          if (dr.error) { out.ga.dataApiOk = false; out.ga.dataNote = dr.error.message; }
          else { out.ga.dataApiOk = true; out.ga.sessions7d = Number(dr.rows?.[0]?.metricValues?.[0]?.value || 0); }
        } catch (e: any) { out.ga.dataApiOk = false; out.ga.dataNote = e.message; }
      }
      else out.ga.note = (pj && pj.error && (pj.error.message || pj.error.status)) || "প্রপার্টি পাওয়া যায়নি — GA4-তে service account-এর ইমেইল ইউজার হিসেবে যোগ করা হয়েছে কি?";
    } catch (e: any) { out.ga.note = "ব্যর্থ: " + e.message; }
  }

  DB.addLog(req.user.email, "SEO_TEST", JSON.stringify({ bing: out.bing.ok, ga: out.ga.ok }), "SYSTEM");
  res.json(out);
});

app.post("/api/admin/settings/smtp-test", requireAuth, requireAdmin, async (req, res) => {
  const b = req.body || {};
  const to = String(b.to || req.user.email);
  /* প্যানেলে যা লেখা আছে সেটাই আগে সেভ করে নেওয়া হয় —
     নাহলে "সেভ করুন" চাপার আগে টেস্ট চাপলে "কনফিগার করা হয়নি" দেখায়। */
  for (const k of ["smtp_host", "smtp_port", "smtp_user", "smtp_from", "smtp_enabled"]) {
    if (b[k] !== undefined && b[k] !== null && String(b[k]).trim() !== "")
      DB.setSetting(k, String(b[k]).trim());
  }
  if (typeof b.smtp_pass === "string" && b.smtp_pass.trim() !== "")
    DB.setSetting("smtp_pass", b.smtp_pass.trim());
  const cfg = smtpConfig();
  if (!getMailer())
    return res.status(400).json({
      error: `SMTP এখনো কনফিগার করা হয়নি — ${
        !cfg.host ? "হোস্ট (mail.spacemail.com) " : ""
      }${!cfg.user ? "ইউজার (support@visacheckerbd.com) " : ""}${
        !cfg.pass ? "পাসওয়ার্ড " : ""
      }লেখা নেই। পাসওয়ার্ড ঘরে বসিয়ে আবার চেষ্টা করুন।`,
    });
  const ok = await sendMail(
    to,
    "VisaChecker BD — SMTP টেস্ট",
    `<p>এটি একটি টেস্ট ইমেইল। আপনার SMTP সেটিংস ঠিকভাবে কাজ করছে ✅</p><p>সময়: ${new Date().toLocaleString("bn-BD")}</p>`,
    `SMTP টেস্ট সফল — ${new Date().toISOString()}`
  );
  DB.addLog(req.user.email, "SMTP_TEST", `${to} → ${ok ? "সফল" : "ব্যর্থ"}`, "SYSTEM");
  if (!ok) return res.status(500).json({ error: "ইমেইল পাঠানো যায়নি — host/পোর্ট/পাসওয়ার্ড দেখুন।" });
  res.json({ ok: true, to });
});

app.post("/api/admin/settings/packages/reset", requireAuth, requireAdmin, (req, res) => {
  DB.setSetting("packages", JSON.stringify(DEFAULT_PACKAGES));
  DB.addLog(req.user.email, "PACKAGES_RESET", "ডিফল্ট প্যাকেজে ফেরানো হলো", "SYSTEM");
  res.json({ ok: true, packages: getPackages() });
});

/* অর্ডারের CSV রপ্তানি — হিসাব রাখার জন্য */
app.get("/api/admin/export/orders.csv", requireAuth, requireAdmin, (req, res) => {
  const docs = DB.listAllDocs();
  const head = [
    "ডকুমেন্ট আইডি",
    "কাস্টমার",
    "দেশ",
    "ভিসার ধরন",
    "এজেন্সি",
    "প্যাকেজ",
    "পরিমাণ",
    "পেমেন্ট",
    "ট্রানজেকশন",
    "স্টেটাস",
    "তারিখ",
  ];
  const esc = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [head.map(esc).join(",")];
  for (const d of docs) {
    const u = DB.findUserById(d.user_id) || {};
    lines.push(
      [
        d.id,
        u.email,
        d.country,
        d.visa_type,
        d.agency_name,
        nameOf(d.package_type),
        d.amount,
        d.payment_status,
        d.transaction_id,
        d.status,
        new Date(d.created_at).toISOString(),
      ]
        .map(esc)
        .join(",")
      );
  }
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="visachecker-orders.csv"`);
  res.send("\uFEFF" + lines.join("\n")); // BOM → এক্সেলে বাংলা ঠিক দেখাবে
});

/* ডেটাবেস ব্যাকআপ ডাউনলোড (ছবি ছাড়া, শুধু ডেটা) */
app.get("/api/admin/backup/db", requireAuth, requireAdmin, (req, res) => {
  const dbPath = path.join(process.env.DATA_DIR || path.join(process.cwd(), "data"), "visachecker.db");
  if (!fs.existsSync(dbPath)) return res.status(404).json({ error: "ডেটাবেস ফাইল পাওয়া যায়নি" });
  DB.addLog(req.user.email, "BACKUP_DOWNLOAD", dbPath, "SYSTEM");
  res.setHeader("Content-Type", "application/octet-stream");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="visachecker-${new Date().toISOString().slice(0, 10)}.db"`
  );
  fs.createReadStream(dbPath).pipe(res);
});

/* ============================ এফিলিয়েট প্রোগ্রাম (API) ============================ */
/* অংশগ্রহণকারীর নিজের পাতা — শুধু সংখ্যা; গ্রাহকের কোনো ব্যক্তিগত তথ্য এখানে আসে না */
app.post("/api/affiliate/apply", (req, res) => {
  const ip = req.ip || "x";
  if (!rateLimit(`affapply:${ip}`, 5, 60 * 60 * 1000))
    return res.status(429).json({ error: "এক ঘণ্টায় বেশি আবেদন এসেছে — একটু পরে চেষ্টা করুন।" });
  const r = AFF.applyAffiliate({ ...(req.body || {}), signupCookie: visitorId(req, res) });
  if (!r.ok) return res.status(400).json({ error: r.error });
  DB.logEvent("affiliate_apply", { ipHash: visitorHash(req), meta: { code: r.affiliate.code } });
  res.json({
    ok: true,
    status: r.affiliate.status,
    code: r.affiliate.code,
    message:
      "আবেদন জমা হয়েছে। আমরা যাচাই করে অনুমোদন দেব — অনুমোদনের পরেই আপনার লিংক কাজ শুরু করবে এবং এখানেই ক্লিক/অর্ডার/আয় দেখতে পাবেন।",
  });
});

app.get("/api/affiliate/me", requireAuth, (req, res) => {
  const aff = AFF.getAffiliateForUser(req.user);
  if (!aff) return res.json({ affiliate: null, canApply: true });
  res.json({
    ...AFF.affiliateDashboard(aff),
    canApply: false,
    // গ্রাহকের তথ্য নয় — শুধু এফিলিয়েটের নিজের হিসাব
    notice:
      aff.status === "PENDING"
        ? "আবেদন যাচাইয়ের অপেক্ষায় আছে — অনুমোদনের পর লিংকটি কাজ করবে।"
        : aff.status === "SUSPENDED"
        ? "আপনার অ্যাকাউন্ট সাময়িকভাবে বন্ধ আছে — যোগাযোগ করুন।"
        : aff.status === "REJECTED"
        ? "আবেদনটি অনুমোদিত হয়নি।"
        : "",
  });
});

app.post("/api/affiliate/request-payout", requireAuth, (req, res) => {
  const aff = AFF.getAffiliateForUser(req.user);
  if (!aff) return res.status(404).json({ error: "আপনার এফিলিয়েট রেকর্ড পাওয়া যায়নি।" });
  if (aff.status !== "APPROVED") return res.status(403).json({ error: "আপনার এফিলিয়েট কোড এখনো সক্রিয় নয়।" });
  const ip = req.ip || "x";
  if (!rateLimit(`affpayout:${aff.id}:${ip}`, 5, 24 * 60 * 60 * 1000))
    return res.status(429).json({ error: "দিনে ৫ বারের বেশি অনুরোধ করা যায় না।" });
  const r = AFF.requestPayout(aff.id, req.body || {});
  if (!r.ok) return res.status(400).json({ error: r.error });
  DB.addLog(req.user.email, "AFFILIATE_PAYOUT_REQUESTED", `${aff.code}: ৳${r.payout.amount_bdt}`, "AFFILIATE");
  res.json({
    ok: true,
    payout: { id: r.payout.id, amount: r.payout.amount_bdt, status: r.payout.status },
    message: "অনুরোধ জমা হয়েছে — মালিক যাচাই করে বিকাশ/নগদে পাঠাবেন।",
  });
});

/* ---------- অ্যাডমিন: তালিকা, অনুমোদন, কমিশন, পরিশোধ ---------- */
app.get("/api/admin/affiliates", requireAuth, requireAdmin, (_req, res) => {
  res.json(AFF.adminOverview());
});

app.post("/api/admin/affiliates/:id/status", requireAuth, requireAdmin, (req, res) => {
  const status = String(req.body?.status || "").toUpperCase();
  if (!["PENDING", "APPROVED", "SUSPENDED", "REJECTED"].includes(status))
    return res.status(400).json({ error: "status হবে PENDING / APPROVED / SUSPENDED / REJECTED" });
  const aff = AFF.getAffiliateById(String(req.params.id));
  if (!aff) return res.status(404).json({ error: "এফিলিয়েট পাওয়া যায়নি।" });
  const updated = AFF.setAffiliateStatus(aff.id, status as any, req.user.email);
  DB.addLog(req.user.email, "AFFILIATE_STATUS", `${aff.code}: ${aff.status} → ${status}`, "AFFILIATE");
  res.json({ ok: true, affiliate: { id: updated.id, code: updated.code, status: updated.status } });
});

app.post("/api/admin/affiliates/:id/code", requireAuth, requireAdmin, (req, res) => {
  const aff = AFF.getAffiliateById(String(req.params.id));
  if (!aff) return res.status(404).json({ error: "এফিলিয়েট পাওয়া যায়নি।" });
  const r = AFF.setAffiliateCode(aff.id, String(req.body?.code || ""));
  if (!r.ok) return res.status(400).json({ error: r.error });
  DB.addLog(req.user.email, "AFFILIATE_CODE", `${aff.code} → ${req.body?.code}`, "AFFILIATE");
  res.json({ ok: true, code: AFF.normaliseCode(req.body?.code) });
});

/* কমিশনের হার — কেবল মালিকের সিদ্ধান্ত। কোডে কোনো ডিফল্ট হার নেই। */
app.post("/api/admin/affiliates/rates", requireAuth, requireAdmin, (req, res) => {
  const b = req.body || {};
  if (b.minPayout !== undefined) {
    const n = Number(b.minPayout);
    if (!Number.isFinite(n) || n < 0) return res.status(400).json({ error: "minPayout সংখ্যা হবে।" });
    DB.setSetting(AFF.MIN_PAYOUT_KEY, String(Math.round(n)));
  }
  const hasRate = b.percent !== undefined || b.fixed !== undefined;
  if (!hasRate && b.minPayout === undefined)
    return res.status(400).json({ error: "percent / fixed / minPayout — অন্তত একটি দিন।" });
  if (hasRate) {
    const r = AFF.setRates({ percent: b.percent || {}, fixed: b.fixed || {} });
    if (!r.ok) return res.status(400).json({ error: r.error });
  }
  DB.addLog(
    req.user.email,
    "AFFILIATE_RATES_SET",
    JSON.stringify({ percent: b.percent || {}, fixed: b.fixed || {}, minPayout: b.minPayout ?? null }),
    "AFFILIATE"
  );
  res.json({ ok: true, rates: AFF.getRates(), ratesConfigured: AFF.ratesConfigured(), minPayout: AFF.minPayout() });
});

/* হার বসানোর পরে শূন্য-কমিশন সারিগুলোতে হার প্রয়োগ (পুরোনো সারি বদলায় না) */
app.post("/api/admin/affiliates/recompute", requireAuth, requireAdmin, (req, res) => {
  if (!AFF.ratesConfigured())
    return res.status(400).json({ error: "আগে কমিশনের হার বসান, তারপর হিসাব চালান।" });
  const n = AFF.recomputeUnpriced(req.user.email);
  if (n) DB.addLog(req.user.email, "AFFILIATE_RECOMPUTE", `${n}টি কমিশনে হার প্রয়োগ`, "AFFILIATE");
  res.json({ ok: true, updated: n });
});

app.post("/api/admin/affiliates/conversions/:id/approve", requireAuth, requireAdmin, (req, res) => {
  const r = AFF.approveConversion(String(req.params.id), req.user.email);
  if (!r.ok) return res.status(400).json({ error: r.error });
  DB.addLog(req.user.email, "AFFILIATE_COMMISSION_APPROVED", `${r.conversion.doc_id}: ৳${r.conversion.commission_bdt}`, "AFFILIATE");
  res.json({ ok: true, conversion: { id: r.conversion.id, status: r.conversion.status, commission: r.conversion.commission_bdt } });
});

app.post("/api/admin/affiliates/conversions/:id/reject", requireAuth, requireAdmin, (req, res) => {
  const c = AFF.rejectConversion(String(req.params.id), req.user.email, String(req.body?.reason || ""));
  DB.addLog(req.user.email, "AFFILIATE_COMMISSION_REJECTED", `${c.doc_id}: ${req.body?.reason || "কারণ নেই"}`, "AFFILIATE");
  res.json({ ok: true, conversion: { id: c.id, status: c.status } });
});

app.post("/api/admin/affiliates/payouts/:id/paid", requireAuth, requireAdmin, (req, res) => {
  const r = AFF.markPayoutPaid(String(req.params.id), req.user.email, req.body || {});
  if (!r.ok) return res.status(400).json({ error: r.error });
  DB.addLog(req.user.email, "AFFILIATE_PAYOUT_PAID", `${r.payout.id}: ৳${r.payout.amount_bdt}`, "AFFILIATE");
  res.json({ ok: true, payout: { id: r.payout.id, status: r.payout.status, amount: r.payout.amount_bdt } });
});

app.post("/api/admin/affiliates/payouts/:id/reject", requireAuth, requireAdmin, (req, res) => {
  const p = AFF.rejectPayout(String(req.params.id), req.user.email, String(req.body?.reason || ""));
  DB.addLog(req.user.email, "AFFILIATE_PAYOUT_REJECTED", `${p.id}: ${req.body?.reason || "কারণ নেই"}`, "AFFILIATE");
  res.json({ ok: true, payout: { id: p.id, status: p.status } });
});

/* ============================ হেলথ ============================ */
app.get("/api/health", (req, res) => {
  res.json({
    ok: true,
    prod: PROD,
    licences: DB.countLicences(),
    licencesUpdatedAt: Number(DB.getSetting("licences_updated_at", "0")),
    mail: mailConfigured(),
    ai: !!aiClient(),
    time: new Date().toISOString(),
  });
});

/* ============================ socket.io (চ্যাট) ============================ */
/* আগে চ্যাট শুধু মেমরিতে ছিল — সার্ভার রিস্টার্টে সব মুছে যেত।
   এখন ডেটাবেসে থাকে, তাই অ্যাডমিন অফলাইনে থাকলেও কাস্টমারের মেসেজ হারায় না। */
function buildSession(userId: string) {
  const rows = DB.listChat(userId);
  return {
    id: userId,
    userEmail: rows[0]?.user_email || "",
    messages: rows.map((r: any) => ({
      id: r.user_id,
      senderId: r.sender_role === "ADMIN" ? "admin" : r.user_id,
      senderEmail: r.sender_email,
      senderRole: r.sender_role,
      text: r.text,
      timestamp: r.timestamp,
      isRead: !!r.is_read,
    })),
    lastMessageAt: rows.length ? rows[rows.length - 1].timestamp : Date.now(),
    unreadCount: rows.filter((r: any) => !r.is_read && r.sender_role === "USER").length,
  };
}
function allSessions() {
  return DB.listChatSessions().map((s: any) => buildSession(s.user_id));
}

/* সেশন কুকি (handshake) থেকে ব্যবহারকারী যাচাই — কেউ যেন নিজেকে ADMIN বলে চালিয়ে না দেয় */
function userFromCookieHeader(cookieHeader: string | undefined) {
  if (!cookieHeader) return null;
  const m = /(?:^|;\s*)vcb_session=([^;]+)/.exec(cookieHeader);
  if (!m) return null;
  try {
    const p = jwt.verify(decodeURIComponent(m[1]), JWT_SECRET) as any;
    const u = DB.findUserById(p.uid);
    if (!u || u.status !== "ACTIVE") return null;
    return u as any;
  } catch {
    return null;
  }
}

/* কুকি ছাড়া কেউ connect-ই করতে পারবে না — আগে যে-কেউ "join {role:ADMIN}" পাঠিয়ে
   সব গ্রাহকের চ্যাট পড়তে পারত, সেটা এই middleware বন্ধ করে। */
io.use((socket, next) => {
  const u = userFromCookieHeader(socket.handshake.headers.cookie);
  if (!u) return next(new Error("unauthorized"));
  (socket as any).user = u;
  next();
});

io.on("connection", (socket) => {
  const me = (socket as any).user as any;
  const isAdmin = me.role === "ADMIN";

  socket.on("join", () => {
    // ক্লায়েন্ট যা-ই পাঠাক — পরিচয় শুধু সেশনের কুকি থেকেই আসে
    if (isAdmin) {
      socket.join("admins");
      socket.emit("all_sessions", allSessions());
    } else {
      socket.join(`user:${me.id}`);
      socket.emit("session_data", buildSession(me.id));
    }
  });

  socket.on("send_message", (msg: any) => {
    try {
      // নকল করা যায় না: ADMIN কি না তা সেশন থেকেই ঠিক হয়, msg.senderRole থেকে নয়
      const targetId = isAdmin ? String(msg?.id || "") : me.id;
      if (!targetId) return;
      const target = DB.findUserById(targetId);
      if (!target) return;

      DB.addChat({
        user_id: targetId,
        user_email: target.email,
        sender_role: isAdmin ? "ADMIN" : "USER",
        sender_email: me.email,
        text: String(msg?.text || "").slice(0, 2000),
      });

      const session = buildSession(targetId);
      io.to(`user:${targetId}`).emit("session_data", session);
      io.to("admins").emit("session_updated", session);
    } catch (e: any) {
      console.error("চ্যাট সেভ ব্যর্থ:", e.message);
    }
  });

  socket.on("mark_read", ({ sessionId }: any) => {
    if (isAdmin && sessionId) {
      DB.markChatRead(sessionId);
      io.to("admins").emit("session_updated", buildSession(sessionId));
    }
  });
});

/* ============================ স্টার্টআপ ============================ */
async function start() {
  DB.ensureAdmin();

  // প্রাথমিক সেটিংস — অ্যাডমিন প্যানেল থেকে পরে বদলানো যাবে
  if (!DB.getSetting("payment_number", "")) DB.setSetting("payment_number", "01648156585");
  if (!DB.getSetting("ai_enabled", "")) DB.setSetting("ai_enabled", "1");
  if (!DB.getSetting("smtp_enabled", "")) DB.setSetting("smtp_enabled", "1");

  if (DB.countLicences() === 0) {
    refreshLicences().catch((e) => console.error("প্রাথমিক লাইসেন্স লোড ব্যর্থ:", e.message));
  }
  // সপ্তাহে একবার সরকারি তালিকা হালনাগাদ
  setInterval(() => refreshLicences().catch((e) => console.error("লাইসেন্স রিফ্রেশ:", e.message)),
    7 * 24 * 60 * 60 * 1000);

  /* গেস্ট ফাইল পরিষ্কার: সাইন-আপ ছাড়া জমা দেওয়া, ৩০ দিন পুরনো, টাকা না দেওয়া ফাইল মুছে ফেলা
     (নাহলে সার্ভারের ডিস্ক ধীরে ধীরে ভরে যাবে) */
  const cleanGuestFiles = () => {
    try {
      let n = 0;
      for (const d of DB.staleGuestDocs(30)) {
        if (d.file_path) {
          try {
            fs.unlinkSync(path.join(DB.UPLOAD_DIR, d.file_path));
          } catch {
            /* ফাইল আগেই নেই */
          }
        }
        DB.deleteDoc(d.id);
        n++;
      }
      if (n) console.log(`🧹 পুরনো গেস্ট সাবমিশন পরিষ্কার: ${n}টি`);
    } catch (e: any) {
      console.error("গেস্ট ফাইল পরিষ্কার ব্যর্থ:", e.message);
    }
  };
  cleanGuestFiles();
  setInterval(cleanGuestFiles, 24 * 60 * 60 * 1000);

  if (PROD) {
    const dist = path.join(process.cwd(), "dist");
    app.use(express.static(dist, { index: false }));   // হোমপেজও যেন ক্যাচ-অল হ্যান্ডলারে যায় (title/description বসানোর জন্য)

    /* ---------- সার্চ ইঞ্জিনের জন্য প্রতিটি পেজের নিজের নাম ও বর্ণনা ---------- */
    const BASE = process.env.PUBLIC_BASE_URL || "https://visacheckerbd.com";
    const SEO_META: Record<string, { t: string; d: string }> = {
      "/": {
        t: "VisaChecker BD | ভিসা ও এজেন্সির নথিপত্র যাচাই করার প্ল্যাটফর্ম",
        // ১৬১ অক্ষরের পুরনো বর্ণনা SERP-এ কেটে যেত — ১৫৫ অক্ষরের নিচে আনা হলো
        d: "বিদেশে যাওয়ার আগে বাংলাদেশি কর্মীদের ভিসার কাগজ ও এজেন্সির লাইসেন্স যাচাই করুন — সরকারি আরএল চেক ফ্রি, নথিপত্রের অডিট রিপোর্ট ৳৫০০।",
      },
      "/licence-check": {
        t: "ট্রাভেল ও রিক্রুটিং এজেন্সির লাইসেন্স যাচাই (ফ্রি) — VisaChecker BD",
        d: "সরকারি আরএল (Recruiting Licence) নাম্বার দিয়ে ৩০ সেকেন্ডে যাচাই করুন এজেন্সির অনুমোদন আসল কি ভুয়া, মেয়াদ চালু আছে কি না। ২৮৬০টি এজেন্সির সরকারি তথ্য — সম্পূর্ণ ফ্রি।",
      },
      "/visa-document-check": {
        t: "ভিসা ও ভ্রমণ নথিপত্র যাচাই — টাকা দেওয়ার আগে কাগজ পরীক্ষা | VisaChecker BD",
        d: "এজেন্সি দেওয়া ভিসার কাগজ, অফার লেটার, চুক্তিপত্র আসল কি না — ছবি তুলে পাঠালেই বিশেষজ্ঞ অডিট রিপোর্ট। প্রতারণার আগেই সাবধান হোন।",
      },
      "/government-licence-directory": {
        // ২২/১১ SERP বিশ্লেষণের প্রস্তাব — অনুমোদন-সাপেক্ষ (আলাদা কমিট)
        t: "সরকারি রিক্রুটিং এজেন্সির তালিকা — ২৮৬০ আরএল নাম্বারসহ",
        d: "নাম বা আরএল নম্বর দিয়ে ২৮৬০ এজেন্সির সরকারি রেকর্ড খুঁজুন — সক্রিয় না নিষ্ক্রিয়, মেয়াদ কবে শেষ। জনস্বার্থে ফ্রি ও প্রকাশ্য।",
      },
      // কনটেন্ট: DOCS/visa-services/CONTENT/VisaChecker-BD-SEO-Notary-Fee-20261018-publish.md §১
      "/notary-fee": {
        // ২২/১১ SERP বিশ্লেষণের প্রস্তাব — অনুমোদন-সাপেক্ষ (আলাদা কমিট)
        t: "নোটারি করতে কত টাকা লাগে? খরচ কীভাবে ঠিক হয়",
        d: "এক গোটা অঙ্ক নয় — কোন অংশ নোটারির ফি, কোনটা অনুবাদ বা দপ্তরের। ভাঙা হিসাব চাওয়ার নিয়ম আর ঠকার জায়গাগুলো।",
      },
      // কনটেন্ট: DOCS/visa-services/CONTENT/VisaChecker-BD-SEO-AgencyVerify-20261018.md §১
      "/agency-verify": {
        // ২২/১১ SERP বিশ্লেষণের প্রস্তাব — অনুমোদন-সাপেক্ষ (আলাদা কমিট)
        t: "রিক্রুটিং এজেন্সির লাইসেন্স চেক — আরএল নম্বর দিয়ে যাচাই",
        d: "আরএল নম্বর দিয়ে BMET-র সরকারি তালিকায় নিজে মিলিয়ে নিন — ধাপে ধাপে। এজেন্সি ভুয়া হলে অভিযোগ কোথায়, চেনার ৫টি চিহ্ন।",
      },
      // কনটেন্ট: DOCS/visa-services/CONTENT/VisaChecker-BD-SEO-Visa-Fraud-Dalaler-China-20261019-publish.md §১
      "/dalal-chenar-upay": {
        t: "দালাল চেনার উপায়: টাকা দেওয়ার আগে যে কাগজ যাচাই করবেন",
        d: "দালাল চেনার উপায় — লাইসেন্স নম্বর, চুক্তি আর রসিদ দিয়ে টাকা দেওয়ার আগেই যাচাই করুন। নকল ভিসার ৭টি চিহ্ন, আইনের ধারা ও অভিযোগের পথ।",
      },
      // কনটেন্ট: DOCS/visa-services/CONTENT/VisaChecker-BD-SEO-Visa-Reject-Ki-Korben-20261020-publish.md (frontmatter: seo_title / meta_description)
      "/visa-reject-hole-ki-korben": {
        // ২২/১১ SERP বিশ্লেষণের প্রস্তাব — অনুমোদন-সাপেক্ষ (আলাদা কমিট)
        t: "ভিসা রিজেক্ট হলে কী করবেন — কারণ ও ৭২ ঘণ্টার কাজ",
        d: "রিজেক্ট মানে সোজা আপিল নয় — আগে চিঠির ধরন বুঝুন। আটটি সাধারণ কারণ, আপিল না রি-অ্যাপ্লাই, আর টাকা ফেরানোর পথ।",
      },
      // কনটেন্ট: DOCS/visa-services/CONTENT/VisaChecker-BD-SEO-eApostille-HowTo-20261018-publish.md §১
      "/e-apostille-kivabe-korben": {
        // ২২/১১ SERP বিশ্লেষণের প্রস্তাব — অনুমোদন-সাপেক্ষ (আলাদা কমিট)
        t: "e-অ্যাপোস্টাইল কীভাবে করবেন — কোন দপ্তরে, কোন ক্রমে",
        d: "‘ক’ না ‘খ’ শ্রেণি — ভুল হলে কাগজ ফেরত আসে। নোটারি থেকে MOFA পর্যন্ত সত্যায়নের ক্রম, myGov আবেদন ও চেকলিস্ট।",
      },
      // কনটেন্ট: DOCS/visa-services/CONTENT/VisaChecker-BD-SEO-Same-Person-Affidavit-20261026-publish.md (frontmatter: seo_title / meta_description)
      "/same-person-affidavit": {
        t: "কাগজে এক নাম, NID-তে আরেক — হলফনামায় সমাধান",
        d: "নামের বানান মিলছে না? কোন অমিল সংশোধনযোগ্য, কোনটায় হলফনামা লাগে, নোটারি না ম্যাজিস্ট্রেট, আর কোনটা নিশ্চিত বলা যায় না — ধাপে ধাপে।",
      },
      // কনটেন্ট: DOCS/visa-services/CONTENT/VisaChecker-BD-SEO-Education-Certificate-Attestation-20261026-publish.md §১
      "/education-certificate-attestation": {
        t: "শিক্ষা সনদ সত্যায়ন: কোনটা আগে, কোনটা পরে",
        d: "SSC/HSC সনদ ও ট্রান্সক্রিপ্টে বোর্ডের যাচাই, শিক্ষা মন্ত্রণালয়ের সত্যায়ন, শেষে e-অ্যাপোস্টাইল — কোনটা আগে, এখন অনলাইনে কী চলে, কোথায় ফাইল আটকায়।",
      },
      // কনটেন্ট: DOCS/visa-services/CONTENT/VisaChecker-BD-SEO-Saudi-Work-Visa-Documents-20261027-publish.md §১
      "/saudi-work-visa-documents": {
        t: "সৌদি ওয়ার্ক ভিসার কাগজপত্র: তালিকা ও সত্যায়নের ক্রম",
        d: "সৌদি আরব ওয়ার্ক ভিসায় কোন কাগজ লাগে, কোনটায় নোটারি আর কোনটায় ই-অ্যাপোস্টাইল, আর কোন কাগজ আপনার হাতের বাইরে — ক্রম ধরে, সরকারি সোর্সসহ।",
      },
      // কনটেন্ট: DOCS/visa-services/CONTENT/VisaChecker-BD-SEO-Police-Clearance-Certificate-20261103-publish.md §১
      "/police-clearance-certificate": {
        t: "পুলিশ ক্লিয়ারেন্স সার্টিফিকেট (PCC): কাগজ ও আবেদনের নিয়ম",
        d: "PCC কে দেয়, কী কাগজ লাগে, পাসপোর্টের কপি কে সত্যায়ন করে, আর ঠিকানার শর্তে কেন আবেদন আটকায় — পুলিশের নিজের পোর্টালের নিয়ম ধরে লেখা।",
      },
      // কনটেন্ট: DOCS/visa-services/CONTENT/VisaChecker-BD-SEO-Power-Of-Attorney-20261104-publish.md §১
      "/power-of-attorney": {
        t: "পাওয়ার অব অ্যাটর্নি / আমমোক্তারনামা: প্রবাসী গাইড ২০২৬",
        d: "বিদেশে বসে দেশে জমির কাজে পাওয়ার অব অ্যাটর্নি — কে দিতে পারে, নোটারি না দূতাবাস, কোনটা বাদ দিলে কাগজ অচল, ধাপে ধাপে ২০১২ আইনের নিয়ম।",
      },
      // কনটেন্ট: DOCS/visa-services/CONTENT/VisaChecker-BD-SEO-Italy-Student-Visa-Documents-20261106-publish.md §১
      "/italy-student-visa-documents": {
        t: "ইতালি স্টুডেন্ট ভিসা: কোন কাগজে সত্যায়ন লাগে, কোনটায় না",
        d: "ইতালি স্টুডেন্ট ভিসার VFS চেকলিস্ট বাংলায় — কোন কাগজে e-অ্যাপোস্টাইল, কোনটায় শুধু নোটারি, কোন ক্রমে করতে হবে, আর কোন কাগজে কিছুই লাগে না।",
      },
      // কনটেন্ট: DOCS/visa-services/CONTENT/VisaChecker-BD-SEO-Birth-Certificate-Correction-20261105-publish.md §১
      "/birth-certificate-correction": {
        t: "জন্মনিবন্ধন সংশোধন: নাম-জন্মতারিখ ভুল হলে কী করবেন",
        d: "জন্মসনদে নামের বানান, জন্মতারিখ বা পিতা-মাতার নাম ভুল? আইনের ১৫ ধারায় কীভাবে সংশোধন হয়, BDRIS-এ আবেদনের ধাপ, ৯০ দিনের নিয়ম, আর হলফনামা কখন কাজে লাগে।",
      },
      // কনটেন্ট: DOCS/visa-services/CONTENT/VisaChecker-BD-SEO-Certified-Translation-20261108-publish.md §১
      "/certified-translation": {
        t: "সার্টিফায়েড ইংরেজি অনুবাদ: নোটারি কখন লাগে, কখন লাগে না",
        d: "সার্টিফায়েড অনুবাদ মানে কী, কোন কাগজে অনুবাদ লাগে, আর নোটারি কখন সত্যিই দরকার — নোটারি আইন ও পাঁচটি দপ্তরের শর্ত মিলিয়ে বাংলায় ব্যাখ্যা।",
      },
      // কনটেন্ট: DOCS/visa-services/CONTENT/VisaChecker-BD-SEO-BMET-Registration-Manpower-Clearance-20261119-publish.md §১
      "/bmet-registration-manpower-clearance": {
        t: "BMET রেজিস্ট্রেশন ও ম্যানপাওয়ার কার্ড: স্ট্যাটাস চেক",
        d: "BMET নিবন্ধন কোথায় হয়, ম্যানপাওয়ার ক্লিয়ারেন্স মানে কোন ধাপ, স্ট্যাটাস কোথায় দেখবেন, ইসি কার্ড কোথা থেকে নামাবে — সরকারি পোর্টাল মিলিয়ে ব্যাখ্যা।",
      },
      // কনটেন্ট: DOCS/visa-services/CONTENT/VisaChecker-BD-SEO-Experience-Certificate-20261120-publish.md §১
      "/experience-certificate": {
        t: "অভিজ্ঞতার সনদ: ভিসার ফাইলে যাচাইযোগ্য কাগজ",
        d: "এক্সপেরিয়েন্স সার্টিফিকেটে কী কী থাকা দরকার, কোন অমিলে দূতাবাস সন্দেহ করে, আর কোন কাগজ দিয়ে তা প্রমাণ হয় — সরকারি সোর্স মিলিয়ে ব্যাখ্যা।",
      },
      "/packages": {
        t: "ভিসা নথিপত্র যাচাইয়ের প্যাকেজ ও মূল্য (৳৫০০ / ৳১৫০০ / ৳৩০০০) | VisaChecker BD",
        d: "রেগুলার ৳৫০০ (২৪ ঘণ্টা), এক্সপ্রেস ৳১৫০০ (২ ঘণ্টা), এক্সপার্ট ৳৩০০০ (১২ ঘণ্টা)। বিকাশে পেমেন্ট, লুকানো খরচ নেই।",
      },
      "/how-it-works": {
        t: "কীভাবে কাজ করে — ৪ ধাপে ভিসা ও নথিপত্র যাচাই | VisaChecker BD",
        d: "কাগজের ছবি তুলুন → সাইটে আপলোড করুন → যাচাই ও ক্রস-চেক → সহজ বাংলায় রিপোর্ট। সাইন-আপ ছাড়াও পাঠাতে পারবেন।",
      },
      "/faq": {
        t: "প্রশ্ন ও উত্তর — ভিসা লাইসেন্স ও নথি যাচাই | VisaChecker BD",
        d: "লাইসেন্স যাচাই কি ফ্রি? ডেটা কোথা থেকে আসে? কাগজ কি নিরাপদ? রিপোর্ট কত সময়ে পাবেন — সব প্রশ্নের সোজা উত্তর।",
      },
      "/contact": {
        t: "যোগাযোগ — VisaChecker BD (DIGIVERSE INTERNATIONAL)",
        d: "ফোন, হোয়াটসঅ্যাপ ও ইমেইলে যোগাযোগ করুন। বড় অঙ্কের টাকা দেওয়ার আগে কাগজ যাচাই করে নিন।",
      },
    };
    // দেশভিত্তিক গাইড পেজের শিরোনাম/বর্ণনা (কনটেন্ট কম্পোনেন্টের সঙ্গে একই তালিকা)
    const COUNTRY_SEO: [string, string][] = [
      ["saudi-arabia", "সৌদি আরব"],
      ["uae", "সংযুক্ত আরব আমিরাত (দুবাই)"],
      ["qatar", "কাতার"],
      ["oman", "ওমান"],
      ["kuwait", "কুয়েত"],
      ["malaysia", "মালয়েশিয়া"],
      ["italy", "ইতালি"],
      ["romania", "রোমানিয়া"],
      ["croatia", "ক্রোয়েশিয়া"],
      ["poland", "পোল্যান্ড"],
      ["portugal", "পর্তুগাল"],
      ["malta", "মাল্টা"],
    ];
    SEO_META["/countries"] = {
      t: "দেশভিত্তিক গাইড — বিদেশে যাওয়ার আগে কোন কাগজ যাচাই করবেন | VisaChecker BD",
      d: "মধ্যপ্রাচ্য ও ইউরোপের জনপ্রিয় গন্তব্যের জন্য আলাদা গাইড — ভিসার ধরন, প্রতারণার চিহ্ন ও টাকা দেওয়ার আগে করণীয়।",
    };
    for (const [slug, name] of COUNTRY_SEO) {
      SEO_META["/country/" + slug] = {
        t: `${name} যাওয়ার আগে কোন কাগজ যাচাই করবেন — ভিসা ও এজেন্সির ফাঁদ | VisaChecker BD`,
        d: `${name} যাওয়ার আগে এজেন্সির লাইসেন্স ও ভিসার নথি যাচাই করুন: সাধারণ ভিসার ধরন, প্রচলিত প্রতারণা ও টাকা দেওয়ার আগে করণীয়। ফ্রি লাইসেন্স চেক ও নথিপত্র অডিট।`,
      };
    }
    /* ---------- কোন ঠিকানা "আসল" — একমাত্র সূত্র ক্লায়েন্টের নিজের রাউটার ----------
       SPA হ্যাশ-ভিত্তিক (?/... হ্যাশ-রাউট), তাই পাথ-ভিত্তিক আসল রুট মাত্র দুটো ধরন:
         (ক) SeoPages.tsx-এর SEO_PAGES — এতে "/" আলাদা করে যোগ হয়,
         (খ) /country/<slug> যেখানে CountryGuides-এর isCountrySlug() সত্যি।
       দুটোই সরাসরি কম্পোনেন্ট ফাইল থেকে import করা — হাতে কপি করা তালিকা নেই,
       তাই ক্লায়েন্টে রুট যোগ/নাম-বদল হলে সার্ভারও একসাথে বদলায়। */
    const SEO_PATHS = new Set<string>(["/", ...SEO_PAGES.map((p) => String(p.path))]);
    const isRealRoute = (p: string): boolean => {
      if (SEO_PATHS.has(p)) return true;
      const m = /^\/country\/([a-z0-9-]+)$/.exec(p);
      return !!m && isCountrySlug(m[1]);
    };
    const NOT_FOUND_T = "পাতাটি পাওয়া যায়নি (৪০৪) — VisaChecker BD";
    const NOT_FOUND_D = "এই ঠিকানায় কোনো পাতা নেই — হয়তো বানান ভুল বা লিংক পুরনো। হোমপেজে ফিরে যান: এজেন্সির লাইসেন্স চেক সম্পূর্ণ ফ্রি, ভিসার নথিপত্রের যাচাই করা যায়।";

    const esc = (s: string) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    const JSONLD = {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "VisaChecker BD",
      url: BASE + "/",
      email: "support@visacheckerbd.com",
      parentOrganization: { "@type": "Organization", name: "DIGIVERSE INTERNATIONAL" },
      description: "বিদেশে যাওয়ার আগে এজেন্সির লাইসেন্স ও ভিসার নথিপত্র যাচাই করার প্ল্যাটফর্ম।",
    };

    /* ---------- ক্রলার-পাঠযোগ্য প্রি-রেন্ডার (SSR) ----------
       সমস্যা: SPA-র index.html-এ শুধু <div id="root"></div> আসে। জাভাস্ক্রিপ্ট
       না চালালে (বা Googlebot-এর প্রথম ক্রলে) নিবন্ধের একটি শব্দও পাওয়া যায় না।
       সমাধান: নিবন্ধের রেন্ডারিং করে **একই** React কম্পোনেন্ট (SeoPages.tsx-এর
       SeoPage) সার্ভারেই renderToStaticMarkup দিয়ে HTML বানিয়ে #root-এর ভেতরে
       বসানো হয়। লেখা হাতে কপি করা হয়নি — তাই ভবিষ্যতে কনটেন্ট বদলালে দুই জায়গায়
       বদলাতে হবে না, আর ব্রাউজারে React (createRoot) বসার পরেও হুবহু একই লেখা/মার্কআপ
       থাকে (createRoot প্রথম রেন্ডারে #root-এর ভেতরের সব সরিয়ে নিজে রেন্ডার করে —
       অর্থাৎ কোনো hydrate mismatch-এর ঝুঁকি নেই; দেখুন index.tsx)।
       রেন্ডার ব্যর্থ হলে বা অন্য রুট হলে আগের মতোই খালি #root যায় — পেজ ভাঙে না। */
    const PRERENDER_ROUTES = new Set<string>([
      /* /licence-check আগে এই তালিকায় ছিল না — ফলে ওই URL-এ #root-এ হোমপেজের
         static hero (<h1>দালালের কথায় নয়…</h1>) সার্ভ হতো, আর নিবন্ধের লেখা
         HTML-এ থাকত না। এখন এই পাতার নিজের <h1> + ফ্রি চেক টুলের ফর্ম + লেখা
         সবই সার্ভারেই তৈরি হয় (JS ছাড়াও পড়া যায়)। */
      "/licence-check",
      "/notary-fee",
      "/agency-verify",
      "/dalal-chenar-upay",
      "/visa-reject-hole-ki-korben",
      "/e-apostille-kivabe-korben",
      "/same-person-affidavit",
      "/education-certificate-attestation",
      "/saudi-work-visa-documents",
      "/police-clearance-certificate",
      "/power-of-attorney",
      "/italy-student-visa-documents",
      "/birth-certificate-correction",
      "/certified-translation",
      "/bmet-registration-manpower-clearance",
      "/experience-certificate",
    ]);
    /* নিরাপত্তা-জাল: প্রি-রেন্ডার বা SEO_META-য় এমন কী থাকলে যেটা আসল রুট নয়
       (ভবিষ্যতে কেউ রুটের নাম বদলে দিলে) — চুপচাপ ৪০৪ হয়ে যাওয়ার আগেই লগে ধরা পড়ুক। */
    for (const k of [...PRERENDER_ROUTES, ...Object.keys(SEO_META), ...Object.keys(PAGE_FAQ_JSONLD)]) {
      if (!isRealRoute(k)) console.warn(`⚠️  রুটটি SEO_META/প্রি-রেন্ডারে আছে কিন্তু SEO_PAGES-এ নেই → ৪০৪ হবে: ${k}`);
    }
    console.log(`   রুট গার্ড   : ${SEO_PATHS.size}টি SEO_PAGES পাথ + /country/<slug> — অজানা ঠিকানা এখন ৪০৪`);
    const prerenderCache = new Map<string, string>();
    /* #root-এর ভেতরের সব বদলে নিবন্ধের HTML বসায়।
       index.html-এর #root ভেতরটা আজ ফাঁকা নয় — তাতে হোমপেজের জন্য রাখা
       static hero (<h1>দালালের কথায় নয়…</h1>) বসানো। তাই শুধু "ফাঁকা প্লেসহোল্ডার"
       খুঁজলে প্রি-রেন্ডার কখনো বসে না; আর না সরিয়ে বসালে নিবন্ধের পেজে দুইটি <h1>
       ও ক্রলারের সামনে ভুল শিরোনাম চলে আসে। এখানে ভেতরটা পুরো সরানো হয় —
       ফাঁকা হোক বা ভরা, দুটো ভেরিয়েন্টেই একই ফল (নিবন্ধের নিজের একটাই <h1>)।
       নেস্টেড <div> থাকায় রেগেক্স নয়, depth গুনে বন্ধ ট্যাগ খোঁজা হয়;
       মিল না পেলে null ফেরে — তখন কলার আগের মতোই #root অপরিবর্তিত রাখে। */
    const spliceRoot = (html: string, inner: string): string | null => {
      const open = /<div[^>]*\bid=["']root["'][^>]*>/i.exec(html);
      if (!open) return null;
      const start = open.index + open[0].length;
      const tag = /<div\b[^>]*>|<\/div\s*>/gi;
      tag.lastIndex = start;
      let depth = 1;
      for (let m = tag.exec(html); m; m = tag.exec(html)) {
        depth += m[0][1] === "/" ? -1 : 1;
        if (depth === 0) return html.slice(0, start) + inner + html.slice(m.index);
      }
      return null;
    };
    const prerenderArticle = (key: string): string => {
      if (!PRERENDER_ROUTES.has(key)) return "";
      const cached = prerenderCache.get(key);
      if (cached !== undefined) return cached;
      try {
        // info={{}} — এই আটটি নিবন্ধে লাইসেন্স-সংখ্যা/প্যাকেজ ব্যবহার হয় না;
        // ফোন নাম্বারের ডিফল্ট মান কম্পোনেন্টের ভেতরেই আছে।
        const html = renderToStaticMarkup(
          createElement(SeoPage, { route: key as SeoRoute, info: {}, go: () => {} })
        );
        prerenderCache.set(key, html);
        return html;
      } catch (e) {
        console.error("⚠️  প্রি-রেন্ডার ব্যর্থ:", key, e);
        return "";
      }
    };

    /* ---------- সব URL-এর একক হ্যান্ডলার: আসল পাতা ২০০, অজানা ঠিকানা ৪০৪ ----------
       আগে এই হ্যান্ডলার **সব** অজানা URL-এ ২০০ + নিজের প্রতি <link rel="canonical">
       দিত। ফলে যেকোনো ভুয়া ঠিকানা (যেমন /e-apostille, /wp-admin) একটি ২০০ পাতা
       হয়ে উঠত যা নিজেকেই canonical বলে দাবি করে — ক্লাসিক "soft 404"। গুগল
       এই ধরনের অসীম সংখ্যক ঠিকানা ইনডেক্স করে ফেলে (লগে ইতিমধ্যে ৬৩টি ভুয়া পাথ),
       আর আসল পাতাগুলোর ক্রল-বাজেট নষ্ট হয়।
       এখন: unknown → HTTP 404 + robots noindex + কোনো canonical নয় (নিজের প্রতি
       নয়, হোমপেজেও নয় — বিভ্রান্তি এড়াতে canonical বাদ), তবু SPA শেল পাঠানো হয়
       যাতে মানুষ ফাঁকা পাতা না দেখে (React হোমপেজ রেন্ডার করে)। */
    app.get("*all", (req, res) => {
      const key = (req.path.replace(/\/+$/, "") || "/");
      const real = isRealRoute(key);
      /* /api/... অজানা ঠিকানা — HTML নয়, JSON 404 (আগে SPA শেল ২০০ যেত) */
      if (!real && key.startsWith("/api/")) {
        return res.status(404).json({ error: "এই API ঠিকানা নেই।" });
      }
      const meta = real ? (SEO_META[key] || SEO_META["/"]) : null;
      const canonical = BASE + (key === "/" ? "/" : key);
      fs.readFile(path.join(dist, "index.html"), "utf8", (err, html) => {
        if (err) {
          if (!real) res.status(404);
          return res.sendFile(path.join(dist, "index.html"));
        }
        if (!meta) {
          /* ---------- ৪০৪ ---------- */
          res.status(404);
          res.setHeader("X-Robots-Tag", "noindex, follow");
          const head404 = [
            `<meta name="description" content="${esc(NOT_FOUND_D)}">`,
            `<meta name="robots" content="noindex, follow">`,
            `<meta property="og:title" content="${esc(NOT_FOUND_T)}">`,
            `<meta property="og:description" content="${esc(NOT_FOUND_D)}">`,
          ].join("\n    ");
          const nf = html
            .replace(/<title>[\s\S]*?<\/title>/, () => `<title>${esc(NOT_FOUND_T)}</title>`)
            .replace("</head>", () => `    ${head404}\n</head>`);
          return res.type("html").send(nf);
        }
        // নতুন SEO পেজের FAQPage স্কিমা (কনটেন্ট ফাইলের §৪ — পেজে দেখানো FAQ-এর হুবহু স্কিমা ভার্সন)
        const pageFaq = PAGE_FAQ_JSONLD[key];
        const head = [
          `<meta name="description" content="${esc(meta.d)}">`,
          `<link rel="canonical" href="${canonical}">`,
          `<meta property="og:title" content="${esc(meta.t)}">`,
          `<meta property="og:description" content="${esc(meta.d)}">`,
          `<meta property="og:url" content="${canonical}">`,
          `<meta property="og:type" content="website">`,
          `<meta property="og:locale" content="bn_BD">`,
          `<meta name="twitter:card" content="summary_large_image">`,
          `<script type="application/ld+json">${JSON.stringify(JSONLD)}</script>`,
          ...(pageFaq ? [`<script type="application/ld+json">${JSON.stringify(pageFaq).replace(/</g, "\\u003c")}</script>`] : []),
        ].join("\n    ");
        const out = html
          .replace(/<title>[\s\S]*?<\/title>/, () => `<title>${esc(meta.t)}</title>`)
          .replace("</head>", () => `    ${head}\n</head>`);
        // নিবন্ধের স্ট্যাটিক HTML #root-এর ভেতরে (ক্রলার/JS-বিহীন পাঠকদের জন্য)
        const article = prerenderArticle(key);
        if (!article) return res.type("html").send(out);
        const withArticle = spliceRoot(out, article);
        if (withArticle === null) {
          console.error("⚠️  #root প্লেসহোল্ডার পাওয়া যায়নি — প্রি-রেন্ডার বসানো হয়নি:", key);
          return res.type("html").send(out);
        }
        return res.type("html").send(withArticle);
      });
    });
  } else {
    const { createServer: createVite } = await import("vite");
    const vite = await createVite({ server: { middlewareMode: true }, appType: "spa" });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`✅ VisaChecker BD ব্যাকএন্ড চালু — http://localhost:${PORT}`);
    console.log(`   ডেটা ফোল্ডার : ${process.env.DATA_DIR || path.join(process.cwd(), "data")}`);
    console.log(`   ইমেইল       : ${mailConfigured() ? "কনফিগার করা আছে" : "কনফিগার করা নেই (লগে যাবে)"}`);
    console.log(`   AI           : ${aiClient() ? aiModel() : "Gemini key নেই (অ্যাডমিন প্যানেল → AI সেটিংসে বসান)"}`);
    console.log(`   লাইসেন্স ডেটা: ${DB.countLicences()}টি`);
  });
}

start();
