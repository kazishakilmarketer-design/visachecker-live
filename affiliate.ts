/**
 * affiliate.ts — এফিলিয়েট প্রোগ্রামের সব নিয়ম এক জায়গায়
 *
 * নীতি (মালিকের সিদ্ধান্ত, `DOCS/visa-services/AFFILIATE-SPEC.md`):
 *  ১. কমিশন শুধু **আসল অর্ডারে** — ক্লিকে নয়, তাই খরচ হয় আয়ের পরে।
 *  ২. কমিশনের **হার মালিক ঠিক করবেন**। কোডে কোনো ডিফল্ট হার নেই — হার না বসানো
 *     পর্যন্ত কমিশন ০ ও "মালিকের অনুমোদন" বাটন বন্ধ থাকে (নিজে হার ধরে নেওয়া নিষিদ্ধ)।
 *  ৩. পেমেন্ট নিশ্চিত + রিপোর্ট ডেলিভারি — দুইটাই হলে কমিশন "অপেক্ষমাণ" হয়।
 *  ৪. টাকা বের হয় শুধু মালিকের অনুমোদনে, সর্বনিম্ন ৳১,০০০ (SPEC-এর নিয়ম)।
 *  ৫. এফিলিয়েট গ্রাহকের কোনো ব্যক্তিগত তথ্য পায় না — কেবল সংখ্যা (ক্লিক/অর্ডার/টাকা)।
 */
import crypto from "crypto";
import db, { newId, now, getSetting, setSetting } from "./db";

export const RATES_KEY = "affiliate_rates";
export const MIN_PAYOUT_KEY = "affiliate_min_payout";
export const MIN_PAYOUT_DEFAULT = 1000; // SPEC: "পেমেন্ট ... সর্বনিম্ন ৳১,০০০"
/** একই IP থেকে ঘণ্টায় এতগুলোর বেশি ক্লিক = সন্দেহজনক (কমিশন হাতে যাচাই) */
export const CLICK_FLOOD_PER_HOUR = 60;

export type AffiliateStatus = "PENDING" | "APPROVED" | "SUSPENDED" | "REJECTED";
export type ConversionStatus =
  | "PENDING_DELIVERY" // টাকা এসেছে, রিপোর্ট এখনো দেওয়া হয়নি
  | "PENDING"          // ডেলিভারি হয়েছে — মালিকের অনুমোদনের অপেক্ষা
  | "APPROVED"         // মালিক অনুমোদন করেছেন — টাকা বের করার যোগ্য
  | "PAID"             // বিকাশ/নগদে দেওয়া হয়েছে
  | "BLOCKED"          // প্রতারণার নিয়মে আটকেছে
  | "REJECTED";        // মালিক বাতিল করেছেন

export type Rates = {
  /** শতকরা হার — কী কোড → সংখ্যা (যেমন ২০ মানে ২০%)। মালিক বসাবেন, কোড নয়। */
  percent?: Record<string, number>;
  /** নির্দিষ্ট টাকা — কী কোড → টাকা (বড় সেবার জন্য, দাম আলোচনা সাপেক্ষ) */
  fixed?: Record<string, number>;
};

/* ============================ ছোট সহায়ক ============================ */

export function normaliseCode(raw: any): string {
  return String(raw ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20);
}
export function isValidCode(c: string): boolean {
  return /^[A-Z0-9]{3,20}$/.test(c);
}

/** ফোন: স্পেস/ড্যাশ/()+৮৮ সরিয়ে ১১ ডিজিটের বাংলাদেশি নম্বর (না মিললে খালি) */
export function normalisePhone(raw: any): string {
  let s = String(raw == null ? "" : raw).replace(/[^\d+]/g, "").replace(/^\+/, "");
  if (s.startsWith("88")) s = s.slice(2);
  if (/^01[3-9]\d{8}$/.test(s)) return s;
  if (/^1[3-9]\d{8}$/.test(s)) return "0" + s;
  return "";
}
function normEmail(raw: any): string {
  const e = String(raw || "").trim().toLowerCase();
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) ? e : "";
}

/* ============================ এফিলিয়েট রেকর্ড ============================ */

export function getAffiliateById(id: string): any {
  if (!id) return null;
  return db.prepare("SELECT * FROM affiliates WHERE id=?").get(id) as any;
}
export function getAffiliateByCode(code: string): any {
  const c = normaliseCode(code);
  if (!isValidCode(c)) return null;
  return db.prepare("SELECT * FROM affiliates WHERE upper(code)=?").get(c) as any;
}
export function getAffiliateByPhoneOrEmail(phone: string, email: string): any {
  if (phone) {
    const r = db
      .prepare("SELECT * FROM affiliates WHERE phone=? AND status<>'REJECTED' ORDER BY created_at DESC LIMIT 1")
      .get(phone) as any;
    if (r) return r;
  }
  if (email) {
    const r = db
      .prepare("SELECT * FROM affiliates WHERE lower(email)=? AND status<>'REJECTED' ORDER BY created_at DESC LIMIT 1")
      .get(email) as any;
    if (r) return r;
  }
  return null;
}
/** লগইন করা অ্যাকাউন্টের এফিলিয়েট রেকর্ড — user_id আগে, না মিললে ইমেইল */
export function getAffiliateForUser(user: any): any {
  if (!user) return null;
  if (user.id) {
    const r = db.prepare("SELECT * FROM affiliates WHERE user_id=?").get(user.id) as any;
    if (r) return r;
  }
  const email = normEmail(user.email);
  if (!email) return null;
  const r = db
    .prepare("SELECT * FROM affiliates WHERE lower(email)=? AND status<>'REJECTED' ORDER BY created_at DESC LIMIT 1")
    .get(email) as any;
  // ইমেইল মিললে অ্যাকাউন্টটা স্থায়ীভাবে জুড়ে দেওয়া হয় (কেবল তখনই, যখন রেকর্ড খালি)
  if (r && !r.user_id) {
    db.prepare("UPDATE affiliates SET user_id=?, updated_at=? WHERE id=?").run(user.id, now(), r.id);
    return getAffiliateById(r.id);
  }
  return r;
}

function uniqueCode(preferred: string): string {
  const base = normaliseCode(preferred) || "AFF";
  for (let i = 0; i < 25; i++) {
    const candidate = i === 0 ? base : base.slice(0, 16) + String(crypto.randomInt(10, 99));
    if (!db.prepare("SELECT 1 FROM affiliates WHERE upper(code)=?").get(candidate)) return candidate;
  }
  return "AFF" + crypto.randomBytes(4).toString("hex").toUpperCase();
}

export function applyAffiliate(input: any): { ok: boolean; error?: string; affiliate?: any } {
  const name = String(input?.name || "").trim().slice(0, 80);
  const phone = normalisePhone(input?.phone);
  const email = normEmail(input?.email);
  const channel = String(input?.channel || "").trim().slice(0, 120);
  const note = String(input?.note || "").trim().slice(0, 400);

  if (name.length < 2) return { ok: false, error: "আপনার নাম লিখুন (অন্তত ২ অক্ষর)।" };
  if (!phone) return { ok: false, error: "সঠিক মোবাইল নম্বর দিন (১১ ডিজিট, যেমন ০১৭১২৩৪৫৬৭৮)।" };
  if (input?.email && !email) return { ok: false, error: "ইমেইল ঠিকানাটি সঠিক নয়।" };
  if (!channel) return { ok: false, error: "কোথায় প্রচার করবেন সেটি লিখুন (ফেসবুক পেজ/ইউটিউব/দালাল ইত্যাদি)।" };

  const existing = getAffiliateByPhoneOrEmail(phone, email);
  if (existing)
    return {
      ok: false,
      error:
        existing.status === "APPROVED"
          ? "এই নম্বর/ইমেইল দিয়ে আগেই এফিলিয়েট কোড আছে — আপনার পেজে ঢুকে দেখুন।"
          : "এই নম্বর/ইমেইল দিয়ে আগেই আবেদন জমা পড়েছে — অনুমোদনের অপেক্ষায় আছে।",
    };

  const id = newId("aff_");
  // কোড আবেদনকারীর নাম থেকেই তৈরি হয়; চালু হয় কেবল মালিকের অনুমোদনের পর
  const code = uniqueCode(String(input?.desiredCode || "") || (name.split(/\s+/)[0] || ""));
  db.prepare(
    `INSERT INTO affiliates(id,code,name,phone,email,channel,note,status,user_id,created_at,updated_at)
     VALUES(?,?,?,?,?,?,?,'PENDING',?,?,?)`
  ).run(
    id, code, name, phone, email || null, channel, note || null,
    input?.userId || null, now(), now()
  );
  if (input?.signupCookie)
    db.prepare("UPDATE affiliates SET signup_cookie=? WHERE id=?").run(
      String(input.signupCookie).slice(0, 40),
      id
    );
  return { ok: true, affiliate: getAffiliateById(id) };
}

export function setAffiliateStatus(id: string, status: AffiliateStatus, by: string): any {
  db.prepare("UPDATE affiliates SET status=?, approved_at=?, approved_by=?, updated_at=? WHERE id=?").run(
    status,
    status === "APPROVED" ? now() : null,
    status === "APPROVED" ? by : null,
    now(),
    id
  );
  return getAffiliateById(id);
}

export function setAffiliateCode(id: string, rawCode: string): { ok: boolean; error?: string } {
  const code = normaliseCode(rawCode);
  if (!isValidCode(code))
    return { ok: false, error: "কোডে ৩–২০টি ইংরেজি বড় হাতের অক্ষর বা সংখ্যা থাকবে (যেমন: RAHIM10)।" };
  const dup = getAffiliateByCode(code);
  if (dup && dup.id !== id) return { ok: false, error: "এই কোডটি অন্য একজন ব্যবহার করছে।" };
  db.prepare("UPDATE affiliates SET code=?, updated_at=? WHERE id=?").run(code, now(), id);
  return { ok: true };
}

export function listAffiliates(): any[] {
  return db.prepare("SELECT * FROM affiliates ORDER BY created_at DESC").all() as any[];
}

/* ============================ ক্লিক রেকর্ড ============================ */

function refererDomain(ref: string): string | null {
  try {
    return new URL(String(ref || "")).host.slice(0, 80) || null;
  } catch {
    return null;
  }
}

export function recordClick(o: {
  affiliate: any;
  path: string | null;
  referer: string | null;
  ipHash: string;
  cookieId: string;
}): { ok: boolean; suspicious: boolean } {
  try {
    db.prepare(
      `INSERT INTO affiliate_clicks(affiliate_id,code,path,referer,ip_hash,cookie_id,created_at)
       VALUES(?,?,?,?,?,?,?)`
    ).run(
      o.affiliate.id,
      o.affiliate.code,
      String(o.path || "/").slice(0, 120),
      refererDomain(String(o.referer || "")),
      o.ipHash,
      o.cookieId,
      now()
    );
    return { ok: true, suspicious: clickFlood(o.affiliate.id) };
  } catch {
    return { ok: false, suspicious: false };
  }
}

/** একই IP থেকে ঘণ্টায় অনেক ক্লিক = বট/নকল ট্রাফিকের লক্ষণ (কমিশন হাতে যাচাই হবে) */
export function clickFlood(affiliateId: string): boolean {
  const since = now() - 60 * 60 * 1000;
  const r = db
    .prepare(
      `SELECT ip_hash, COUNT(*) c FROM affiliate_clicks
       WHERE affiliate_id=? AND created_at>=? AND ip_hash IS NOT NULL
       GROUP BY ip_hash ORDER BY c DESC LIMIT 1`
    )
    .get(affiliateId, since) as any;
  return !!r && r.c >= CLICK_FLOOD_PER_HOUR;
}

/* ============================ কমিশনের হার (মালিকের) ============================ */

export function getRates(): Rates {
  try {
    const raw = getSetting(RATES_KEY, "");
    if (!raw) return {};
    const j = JSON.parse(raw);
    return { percent: j.percent || {}, fixed: j.fixed || {} };
  } catch {
    return {};
  }
}
export function ratesConfigured(): boolean {
  const r = getRates();
  return Object.keys(r.percent || {}).length > 0 || Object.keys(r.fixed || {}).length > 0;
}
/** হার বসানো হয় শুধু মালিকের হাত থেকে (অ্যাডমিন প্যানেল) — কোডে কোনো ডিফল্ট সংখ্যা নেই */
export function setRates(input: any): { ok: boolean; error?: string; rates?: Rates } {
  const clean = (obj: any, max: number) => {
    const out: Record<string, number> = {};
    if (obj && typeof obj === "object") {
      for (const [k, v] of Object.entries(obj)) {
        const code = normaliseCode(k);
        const n = Number(v);
        if (!isValidCode(code)) continue;
        if (!Number.isFinite(n) || n <= 0 || n > max) continue;
        out[code] = n;
      }
    }
    return out;
  };
  const percent = clean(input?.percent, 100);
  const fixed = clean(input?.fixed, 100000);
  if (!Object.keys(percent).length && !Object.keys(fixed).length)
    return { ok: false, error: "কোনো বৈধ হার পাওয়া যায়নি (শতকরা ১–১০০, নির্দিষ্ট টাকা ১–১,০০,০০০)।" };
  const rates: Rates = { percent, fixed };
  setSetting(RATES_KEY, JSON.stringify(rates));
  return { ok: true, rates };
}

export function calcCommission(
  rates: Rates,
  packageType: string,
  amount: number
): { bdt: number; rule: any } {
  const pkg = normaliseCode(packageType);
  const f = Number(rates.fixed?.[pkg]);
  if (Number.isFinite(f) && f > 0) return { bdt: Math.round(f), rule: { kind: "FIXED", value: f, pkg } };
  const p = Number(rates.percent?.[pkg]);
  if (Number.isFinite(p) && p > 0 && p <= 100) {
    const bdt = Math.round((Number(amount) || 0) * p / 100);
    if (bdt > 0) return { bdt, rule: { kind: "PERCENT", value: p, pkg, base: Number(amount) || 0 } };
  }
  // মালিকের হার এখনো বসেনি — নিজে কোনো হার ধরে নেওয়া হয় না
  return { bdt: 0, rule: { kind: "UNSET", pkg } };
}

export function minPayout(): number {
  const n = Number(getSetting(MIN_PAYOUT_KEY, String(MIN_PAYOUT_DEFAULT)));
  return Number.isFinite(n) && n > 0 ? n : MIN_PAYOUT_DEFAULT;
}

/* ============================ কমিশন তৈরি (প্রতারণার নিয়মসহ) ============================ */

/**
 * পেমেন্ট নিশ্চিত হওয়ার মুহূর্তে ডাকা হয়। ফেরত দেয়:
 *   { created:false, reason:'NO_AFFILIATE'|'EXISTS'|... } বা { created:true, conversion }
 *
 * আটকানোর নিয়ম (SPEC §৪):
 *  • এক অর্ডারে একবারই (doc_id UNIQUE + আগে খোঁজা)
 *  • নিজের রেফারেল নয় (একই ফোন/ইমেইল/অ্যাকাউন্ট)
 *  • একই TrxID দুই অর্ডারে → বাতিল
 *  • সন্দেহজনক ক্লিক → কমিশন লেখা হয় কিন্তু "হাতে যাচাই" চিহ্নিত থাকে
 *  • এফিলিয়েট স্থগিত হলে নতুন কমিশন হয় না
 */
export function createConversion(o: {
  doc: any;
  buyer: { email?: string; mobile?: string; phone?: string; userId?: string; cookie?: string };
  packageBn?: string;
}): { created: boolean; reason?: string; conversion?: any } {
  const doc = o.doc;
  if (!doc) return { created: false, reason: "NO_DOC" };
  const affiliate = doc.affiliate_id ? getAffiliateById(doc.affiliate_id) : null;
  if (!affiliate) return { created: false, reason: "NO_AFFILIATE" };
  if (affiliate.status !== "APPROVED") {
    db.prepare("UPDATE docs SET affiliate_id=NULL WHERE id=?").run(doc.id);
    return { created: false, reason: "AFFILIATE_NOT_APPROVED" };
  }

  // ---- নিয়ম ১: এক অর্ডারে একবারই ----
  const existing = db.prepare("SELECT * FROM affiliate_conversions WHERE doc_id=?").get(doc.id) as any;
  if (existing) return { created: false, reason: "EXISTS", conversion: existing };

  const guards: string[] = [];
  let blocked: string | null = null;

  // ---- নিয়ম ২: নিজের রেফারেল নয় ----
  const buyerPhones = [normalisePhone(o.buyer?.mobile), normalisePhone(o.buyer?.phone)].filter(Boolean);
  const buyerEmail = normEmail(o.buyer?.email);
  if (affiliate.user_id && o.buyer?.userId && affiliate.user_id === o.buyer.userId) blocked = "SELF_REFERRAL";
  if (!blocked && buyerPhones.includes(normalisePhone(affiliate.phone))) blocked = "SELF_REFERRAL";
  if (!blocked && buyerEmail && buyerEmail === normEmail(affiliate.email)) blocked = "SELF_REFERRAL";
  // একই ব্রাউজার থেকে আবেদন ও কেনা — "একই ব্রাউজার হলে বাতিল" (SPEC §৪)
  if (
    !blocked &&
    o.buyer?.cookie &&
    affiliate.signup_cookie &&
    String(o.buyer.cookie) === String(affiliate.signup_cookie)
  )
    blocked = "SELF_REFERRAL";

  // ---- নিয়ম ৩: একই TrxID দুই অর্ডারে নয় ----
  const tx = String(doc.transaction_id || "").trim();
  if (!blocked && tx) {
    const dup = db
      .prepare("SELECT id FROM docs WHERE upper(trim(transaction_id))=upper(?) AND id<>?")
      .get(tx, doc.id) as any;
    if (dup) blocked = "DUPLICATE_TRXID";
  }

  // ---- নিয়ম ৪: সন্দেহজনক ক্লিক → হাতে যাচাই ----
  const flood = clickFlood(affiliate.id);
  if (flood) guards.push("SUSPICIOUS_CLICKS");

  const rates = getRates();
  const calc = calcCommission(rates, doc.package_type, doc.amount);
  const status: ConversionStatus = blocked ? "BLOCKED" : "PENDING_DELIVERY";
  const id = newId("cnv_");
  const rule = {
    commission: calc.rule,
    guards,
    needsRate: calc.bdt === 0,
    affiliateCode: affiliate.code,
    packageBn: o.packageBn || doc.package_type || null,
    createdAtIso: new Date().toISOString(),
  };
  const reasonMap: Record<string, string> = {
    SELF_REFERRAL: "নিজের রেফারেল — কমিশন প্রযোজ্য নয় (একই ফোন/ইমেইল/অ্যাকাউন্ট)।",
    DUPLICATE_TRXID: "একই ট্রানজেকশন আইডি অন্য অর্ডারে ব্যবহার হয়েছে — কমিশন বাতিল।",
  };

  db.prepare(
    `INSERT INTO affiliate_conversions
      (id,affiliate_id,doc_id,code,package_type,order_amount,commission_bdt,status,rule_json,reason,created_at)
     VALUES(?,?,?,?,?,?,?,?,?,?,?)`
  ).run(
    id,
    affiliate.id,
    doc.id,
    affiliate.code,
    doc.package_type || null,
    Number(doc.amount) || 0,
    blocked ? 0 : calc.bdt,
    status,
    JSON.stringify(rule),
    blocked ? reasonMap[blocked] || blocked : null,
    now()
  );

  return {
    created: true,
    conversion: db.prepare("SELECT * FROM affiliate_conversions WHERE id=?").get(id) as any,
    ...(blocked ? { reason: blocked } : {}),
  };
}

/** রিপোর্ট ডেলিভারি (publish) হলে কমিশন "অপেক্ষমাণ" হয় */
export function markDelivered(docId: string): any {
  const c = db.prepare("SELECT * FROM affiliate_conversions WHERE doc_id=?").get(docId) as any;
  if (!c) return null;
  if (c.status !== "PENDING_DELIVERY") return c;
  db.prepare("UPDATE affiliate_conversions SET status='PENDING', delivered_at=? WHERE id=?").run(now(), c.id);
  return db.prepare("SELECT * FROM affiliate_conversions WHERE id=?").get(c.id) as any;
}

export function approveConversion(id: string, by: string): { ok: boolean; error?: string; conversion?: any } {
  const c = db.prepare("SELECT * FROM affiliate_conversions WHERE id=?").get(id) as any;
  if (!c) return { ok: false, error: "কমিশন রেকর্ড পাওয়া যায়নি।" };
  if (c.status !== "PENDING") return { ok: false, error: "এই কমিশনটি অনুমোদনের অবস্থায় নেই (এখন: " + c.status + ")" };
  if (!(Number(c.commission_bdt) > 0))
    return {
      ok: false,
      error: "কমিশনের হার এখনো ঠিক করা হয়নি — আগে অ্যাডমিন প্যানেলের 'কমিশনের হার' অংশে মালিকের হার বসান, তারপর আবার চেষ্টা করুন।",
    };
  db.prepare("UPDATE affiliate_conversions SET status='APPROVED', decided_at=?, decided_by=? WHERE id=?").run(
    now(),
    by,
    id
  );
  return { ok: true, conversion: db.prepare("SELECT * FROM affiliate_conversions WHERE id=?").get(id) as any };
}

export function rejectConversion(id: string, by: string, reason: string): any {
  db.prepare("UPDATE affiliate_conversions SET status='REJECTED', reason=?, decided_at=?, decided_by=? WHERE id=?").run(
    String(reason || "").slice(0, 300) || "মালিকের সিদ্ধান্তে বাতিল",
    now(),
    by,
    id
  );
  return db.prepare("SELECT * FROM affiliate_conversions WHERE id=?").get(id) as any;
}

/** হার বসানোর পর শূন্য-কমিশন সারিগুলো একবারใหม่ে হিসাব করা (ইতিহাস বদলায় না, হার বসে) */
export function recomputeUnpriced(by: string): number {
  const rows = db
    .prepare("SELECT * FROM affiliate_conversions WHERE commission_bdt=0 AND status IN ('PENDING_DELIVERY','PENDING')")
    .all() as any[];
  const rates = getRates();
  let n = 0;
  const upd = db.prepare("UPDATE affiliate_conversions SET commission_bdt=?, rule_json=?, decided_by=? WHERE id=?");
  for (const r of rows) {
    const calc = calcCommission(rates, r.package_type, r.order_amount);
    if (!(calc.bdt > 0)) continue;
    let rule: any = {};
    try {
      rule = JSON.parse(r.rule_json || "{}");
    } catch {
      rule = {};
    }
    rule.commission = calc.rule;
    rule.needsRate = false;
    rule.rateAppliedBy = by;
    rule.rateAppliedAt = new Date().toISOString();
    upd.run(calc.bdt, JSON.stringify(rule), by, r.id);
    n++;
  }
  return n;
}

/* ============================ পরিশোধ (মালিকের অনুমোদনে) ============================ */

export function sumsFor(affiliateId: string) {
  const rows = db
    .prepare("SELECT status, COUNT(*) c, COALESCE(SUM(commission_bdt),0) amt FROM affiliate_conversions WHERE affiliate_id=? GROUP BY status")
    .all(affiliateId) as any[];
  const out: Record<string, { count: number; amount: number }> = {};
  for (const r of rows) out[r.status] = { count: r.c, amount: r.amt };
  return out;
}

export function requestPayout(
  affiliateId: string,
  input: any
): { ok: boolean; error?: string; payout?: any } {
  const method = String(input?.method || "").trim().slice(0, 30);
  const accountNo = String(input?.accountNo || "").trim().slice(0, 40);
  if (!method) return { ok: false, error: "টাকাটা কীভাবে নিতে চান (বিকাশ/নগদ/ব্যাংক) লিখুন।" };
  if (accountNo.length < 6) return { ok: false, error: "যে নম্বরে/অ্যাকাউন্টে টাকা চান সেটি লিখুন।" };

  const open = db
    .prepare("SELECT * FROM affiliate_payouts WHERE affiliate_id=? AND status='REQUESTED' LIMIT 1")
    .get(affiliateId) as any;
  if (open) return { ok: false, error: "একটি উইথড্র অনুরোধ আগেই জমা আছে — মালিক দেখে টাকা পাঠাবেন।" };

  const sums = sumsFor(affiliateId);
  const available = sums["APPROVED"]?.amount || 0;
  const min = minPayout();
  if (available < min)
    return {
      ok: false,
      error: `টাকা তোলার সর্বনিম্ন সীমা ৳${min}। আপনার অনুমোদিত কমিশন এখন ৳${available} — পরিমাণ হলে অনুরোধ করতে পারবেন।`,
    };

  const id = newId("pay_");
  db.prepare(
    `INSERT INTO affiliate_payouts(id,affiliate_id,amount_bdt,method,account_no,status,requested_at)
     VALUES(?,?,?,?,?,'REQUESTED',?)`
  ).run(id, affiliateId, available, method, accountNo, now());
  return { ok: true, payout: db.prepare("SELECT * FROM affiliate_payouts WHERE id=?").get(id) as any };
}

/** মালিক "টাকা পাঠিয়েছি" চাপলে: কমিশনগুলো PAID + পরিশোধ রেকর্ড PAID (একসাথে) */
export function markPayoutPaid(id: string, by: string, input: any): { ok: boolean; error?: string; payout?: any } {
  const p = db.prepare("SELECT * FROM affiliate_payouts WHERE id=?").get(id) as any;
  if (!p) return { ok: false, error: "পরিশোধের অনুরোধ পাওয়া যায়নি।" };
  if (p.status === "PAID") return { ok: false, error: "এই পরিশোধ আগেই সম্পন্ন হয়েছে।" };
  const trx = String(input?.trxId || "").trim().slice(0, 40) || null;
  const tx = db.transaction(() => {
    db.prepare("UPDATE affiliate_payouts SET status='PAID', trx_id=?, note=?, decided_at=?, decided_by=? WHERE id=?").run(
      trx,
      String(input?.note || "").slice(0, 300) || null,
      now(),
      by,
      id
    );
    db.prepare(
      "UPDATE affiliate_conversions SET status='PAID', payout_id=? WHERE affiliate_id=? AND status='APPROVED' AND created_at<=?"
    ).run(id, p.affiliate_id, p.requested_at);
  });
  tx();
  return { ok: true, payout: db.prepare("SELECT * FROM affiliate_payouts WHERE id=?").get(id) as any };
}
export function rejectPayout(id: string, by: string, reason: string): any {
  db.prepare("UPDATE affiliate_payouts SET status='REJECTED', note=?, decided_at=?, decided_by=? WHERE id=?").run(
    String(reason || "").slice(0, 300) || "মালিকের সিদ্ধান্তে বাতিল",
    now(),
    by,
    id
  );
  return db.prepare("SELECT * FROM affiliate_payouts WHERE id=?").get(id) as any;
}

/* ============================ দেখানোর জন্য (এফিলিয়েটের নিজের পেজ) ============================ */

/**
 * এফিলিয়েট যা দেখবে — কেবল সংখ্যা।
 * গ্রাহকের নাম/ফোন/ইমেইল/ডকুমেন্ট আইডি **কখনোই** এখানে আসে না (SPEC §৪)।
 */
export function affiliateDashboard(affiliate: any) {
  const clicks = db
    .prepare(
      `SELECT COUNT(*) total, COUNT(DISTINCT ip_hash) unique_ips,
              SUM(CASE WHEN created_at>=? THEN 1 ELSE 0 END) last30
       FROM affiliate_clicks WHERE affiliate_id=?`
    )
    .get(now() - 30 * 24 * 60 * 60 * 1000, affiliate.id) as any;
  const sums = sumsFor(affiliate.id);
  const recent = db
    .prepare(
      `SELECT doc_id, package_type, order_amount, commission_bdt, status, created_at, delivered_at, decided_at, reason
       FROM affiliate_conversions WHERE affiliate_id=? ORDER BY created_at DESC LIMIT 50`
    )
    .all(affiliate.id) as any[];
  const payouts = db
    .prepare(
      `SELECT id, amount_bdt, method, status, requested_at, decided_at FROM affiliate_payouts
       WHERE affiliate_id=? ORDER BY requested_at DESC LIMIT 20`
    )
    .all(affiliate.id) as any[];

  return {
    affiliate: {
      id: affiliate.id,
      name: affiliate.name,
      code: affiliate.code,
      status: affiliate.status,
      channel: affiliate.channel,
      createdAt: affiliate.created_at,
    },
    link: `/r/${affiliate.code}`,
    clicks: {
      total: clicks?.total || 0,
      uniqueVisitors: clicks?.unique_ips || 0,
      last30Days: Number(clicks?.last30 || 0),
    },
    orders: {
      total: recent.filter((r) => r.status !== "BLOCKED").length,
      pendingDelivery: sums["PENDING_DELIVERY"]?.count || 0,
      awaitingApproval: sums["PENDING"]?.count || 0,
      approved: sums["APPROVED"]?.count || 0,
      paid: sums["PAID"]?.count || 0,
      blocked: sums["BLOCKED"]?.count || 0,
    },
    earnings: {
      pendingDelivery: sums["PENDING_DELIVERY"]?.amount || 0,
      awaitingApproval: sums["PENDING"]?.amount || 0,
      approvedAvailable: sums["APPROVED"]?.amount || 0,
      paidTotal: sums["PAID"]?.amount || 0,
      minPayout: minPayout(),
    },
    ratesReady: ratesConfigured(),
    // doc_id শুধু ভেতরের হিসাব — পেজে গ্রাহকের কোনো তথ্য দেখানো হয় না
    recent: recent.map((r) => ({
      orderRef: String(r.doc_id || "").slice(-6),
      packageType: r.package_type,
      orderAmount: r.order_amount,
      commission: r.commission_bdt,
      status: r.status,
      createdAt: r.created_at,
      deliveredAt: r.delivered_at,
      decidedAt: r.decided_at,
      reason: r.reason || null,
    })),
    payouts: payouts.map((p) => ({
      id: p.id,
      amount: p.amount_bdt,
      method: p.method,
      status: p.status,
      requestedAt: p.requested_at,
      decidedAt: p.decided_at,
    })),
  };
}

/* ============================ অ্যাডমিন প্যানেলের ডেটা ============================ */

export function adminOverview() {
  const list = listAffiliates().map((a: any) => {
    const sums = sumsFor(a.id);
    const clicks = db
      .prepare("SELECT COUNT(*) c FROM affiliate_clicks WHERE affiliate_id=?")
      .get(a.id) as any;
    return {
      id: a.id,
      code: a.code,
      name: a.name,
      phone: a.phone,
      email: a.email,
      channel: a.channel,
      status: a.status,
      userId: a.user_id,
      createdAt: a.created_at,
      approvedAt: a.approved_at,
      link: `/r/${a.code}`,
      clicks: clicks?.c || 0,
      suspicious: clickFlood(a.id),
      orders: Object.values(sums).reduce((n: number, s: any) => n + s.count, 0),
      pending: sums["PENDING"]?.count || 0,
      approvedAmt: sums["APPROVED"]?.amount || 0,
      paidAmt: sums["PAID"]?.amount || 0,
    };
  });
  const conversions = db
    .prepare(
      `SELECT c.*, a.name affName, a.code affCode FROM affiliate_conversions c
       JOIN affiliates a ON a.id=c.affiliate_id
       ORDER BY c.created_at DESC LIMIT 200`
    )
    .all() as any[];
  const payouts = db
    .prepare(
      `SELECT p.*, a.name affName, a.code affCode FROM affiliate_payouts p
       JOIN affiliates a ON a.id=p.affiliate_id ORDER BY p.requested_at DESC LIMIT 100`
    )
    .all() as any[];
  return {
    affiliates: list,
    conversions: conversions.map((c: any) => ({
      id: c.id,
      affiliateId: c.affiliate_id,
      affiliateName: c.affName,
      code: c.affCode,
      docId: c.doc_id,
      packageType: c.package_type,
      orderAmount: c.order_amount,
      commission: c.commission_bdt,
      status: c.status,
      reason: c.reason,
      rule: (() => {
        try {
          return JSON.parse(c.rule_json || "{}");
        } catch {
          return {};
        }
      })(),
      createdAt: c.created_at,
      deliveredAt: c.delivered_at,
    })),
    payouts: payouts.map((p: any) => ({
      id: p.id,
      affiliateId: p.affiliate_id,
      affiliateName: p.affName,
      code: p.affCode,
      amount: p.amount_bdt,
      method: p.method,
      accountNo: p.account_no,
      trxId: p.trx_id,
      status: p.status,
      note: p.note,
      requestedAt: p.requested_at,
    })),
    rates: getRates(),
    ratesConfigured: ratesConfigured(),
    minPayout: minPayout(),
    clickFloodLimit: CLICK_FLOOD_PER_HOUR,
  };
}
