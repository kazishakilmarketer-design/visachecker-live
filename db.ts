/**
 * db.ts — DIGIVERSE / VisaChecker BD
 * সব ডেটা এখন সার্ভারে (SQLite)। আগে সব কিছু ব্রাউজারের localStorage-এ ছিল,
 * যার ফলে অ্যাডমিন কাস্টমারের জমা দেখতেই পেত না।
 */
import Database from "better-sqlite3";
import bcrypt from "bcryptjs";
import path from "path";
import fs from "fs";
import crypto from "crypto";

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");
export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const db = new Database(path.join(DATA_DIR, "visachecker.db"));
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  name          TEXT,
  mobile        TEXT,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'USER',
  status        TEXT NOT NULL DEFAULT 'ACTIVE',
  created_at    INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS docs (
  id             TEXT PRIMARY KEY,
  user_id        TEXT NOT NULL,
  country        TEXT NOT NULL,
  visa_type      TEXT NOT NULL,
  agency_name    TEXT,
  is_express     INTEGER NOT NULL DEFAULT 0,
  package_type   TEXT NOT NULL DEFAULT 'REGULAR',
  status         TEXT NOT NULL DEFAULT 'PENDING',
  payment_status TEXT NOT NULL DEFAULT 'UNPAID',
  amount         INTEGER NOT NULL DEFAULT 0,
  transaction_id TEXT,
  file_path      TEXT,
  file_mime      TEXT,
  licence_json   TEXT,
  created_at     INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_docs_user ON docs(user_id);
CREATE INDEX IF NOT EXISTS idx_docs_status ON docs(status);

CREATE TABLE IF NOT EXISTS reports (
  id           TEXT PRIMARY KEY,
  doc_id       TEXT NOT NULL UNIQUE,
  report_id    TEXT NOT NULL,
  score        INTEGER NOT NULL,
  status       TEXT NOT NULL,
  risk_factors TEXT NOT NULL DEFAULT '[]',
  findings     TEXT NOT NULL DEFAULT '',
  verified_at  INTEGER NOT NULL,
  officer_name TEXT,
  officer_note TEXT,
  FOREIGN KEY (doc_id) REFERENCES docs(id)
);

CREATE TABLE IF NOT EXISTS notifications (
  id          TEXT PRIMARY KEY,
  user_id     TEXT,
  target_role TEXT NOT NULL DEFAULT 'USER',
  type        TEXT NOT NULL,
  message     TEXT NOT NULL,
  doc_id      TEXT,
  is_read     INTEGER NOT NULL DEFAULT 0,
  timestamp   INTEGER NOT NULL,
  invoice_json TEXT
);
CREATE INDEX IF NOT EXISTS idx_notif_target ON notifications(target_role, is_read);

CREATE TABLE IF NOT EXISTS invoices (
  invoice_no     TEXT PRIMARY KEY,
  doc_id         TEXT NOT NULL,
  user_email     TEXT NOT NULL,
  country        TEXT,
  visa_type      TEXT,
  agency_name    TEXT,
  package_type   TEXT,
  package_name   TEXT,
  amount         INTEGER NOT NULL,
  transaction_id TEXT,
  payment_status TEXT NOT NULL DEFAULT 'UNPAID',
  paid_at        INTEGER,
  created_at     INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_logs (
  id          TEXT PRIMARY KEY,
  admin_email TEXT NOT NULL,
  action      TEXT NOT NULL,
  details     TEXT,
  category    TEXT NOT NULL DEFAULT 'SYSTEM',
  timestamp   INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_logs_time ON admin_logs(timestamp);

CREATE TABLE IF NOT EXISTS chats (
  id            TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL,
  user_email    TEXT NOT NULL,
  sender_role   TEXT NOT NULL,
  sender_email  TEXT NOT NULL,
  text          TEXT NOT NULL,
  is_read       INTEGER NOT NULL DEFAULT 0,
  timestamp     INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_chat_user ON chats(user_id, timestamp);

CREATE TABLE IF NOT EXISTS licences (
  rl_no       TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  status      TEXT NOT NULL,
  valid_until TEXT,
  phone       TEXT,
  address     TEXT,
  updated_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_lic_name ON licences(name);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

/* ---------- সাইট পরিসংখ্যান: কতজন এলো, কী করল (ব্যক্তিগত তথ্য নয় — শুধু সংখ্যা) ---------- */
CREATE TABLE IF NOT EXISTS events (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  kind       TEXT NOT NULL,
  path       TEXT,
  ref        TEXT,
  ip_hash    TEXT,
  meta       TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_events_kind ON events(kind, created_at);

/* ---------- ইমেইল ক্যাম্পেইন (কে মেইল পেল, কে এলো, কে বাদ পড়ল) ---------- */
CREATE TABLE IF NOT EXISTS email_campaign (
  id          TEXT PRIMARY KEY,
  email       TEXT NOT NULL,
  email_hash  TEXT NOT NULL,
  list_name   TEXT,
  batch_no    INTEGER,
  status      TEXT NOT NULL DEFAULT 'PENDING',
  error       TEXT,
  src         TEXT,
  sent_at     INTEGER,
  visited_at  INTEGER,
  created_at  INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_campaign_email ON email_campaign(email);
CREATE INDEX IF NOT EXISTS idx_campaign_hash ON email_campaign(email_hash);
CREATE INDEX IF NOT EXISTS idx_campaign_batch ON email_campaign(list_name, batch_no);

CREATE TABLE IF NOT EXISTS email_suppress (
  email_hash TEXT PRIMARY KEY,
  email      TEXT,
  reason     TEXT,
  created_at INTEGER NOT NULL
);

/* ---------- এফিলিয়েট প্রোগ্রাম ---------- */
/* নিয়ম: কমিশন শুধু আসল অর্ডারে (ক্লিকে নয়)। এই চারটি টেবিল ছাড়া এফিলিয়েটের
   কোনো ডেটা নেই — গ্রাহকের নাম/ফোন/ফাইল কোথাও এফিলিয়েটের সাথে জোড়া থাকে না। */
CREATE TABLE IF NOT EXISTS affiliates (
  id          TEXT PRIMARY KEY,
  code        TEXT NOT NULL UNIQUE,   -- /r/<code> — সবসময় বড় হাতের অক্ষর/সংখ্যা
  name        TEXT NOT NULL,
  phone       TEXT NOT NULL,
  email       TEXT,
  channel     TEXT,                   -- কোথায় প্রচার করবেন (ফেসবুক পেজ/ইউটিউব/দালাল)
  note        TEXT,
  status      TEXT NOT NULL DEFAULT 'PENDING', -- PENDING|APPROVED|SUSPENDED|REJECTED
  user_id     TEXT,                   -- প্যানেলে ঢোকার অ্যাকাউন্ট (ইমেইল মিললে যুক্ত হয়)
  signup_cookie TEXT,                 -- আবেদনের সময়ের ব্রাউজার আইডি (নিজের রেফারেল ধরতে)
  approved_at INTEGER,
  approved_by TEXT,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_affiliate_code ON affiliates(upper(code));
CREATE INDEX IF NOT EXISTS idx_affiliate_status ON affiliates(status);
CREATE INDEX IF NOT EXISTS idx_affiliate_email ON affiliates(lower(email));

CREATE TABLE IF NOT EXISTS affiliate_clicks (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  affiliate_id TEXT NOT NULL,
  code         TEXT NOT NULL,
  path         TEXT,          -- কোথা থেকে কোথায় গেল (গন্তব্য পথ)
  referer      TEXT,          -- যে সাইট থেকে ক্লিক (কেবল ডোমেইন রাখা হয়)
  ip_hash      TEXT,          -- IP-এর হ্যাশ — পুরো IP কোথাও রাখা হয় না
  cookie_id    TEXT,          -- ভিজিটরের কুকি আইডি (একই ব্রাউজার চেনার জন্য)
  created_at   INTEGER NOT NULL,
  FOREIGN KEY (affiliate_id) REFERENCES affiliates(id)
);
CREATE INDEX IF NOT EXISTS idx_aclicks_aff ON affiliate_clicks(affiliate_id, created_at);
CREATE INDEX IF NOT EXISTS idx_aclicks_ip ON affiliate_clicks(affiliate_id, ip_hash, created_at);

/* এক অর্ডারে একবারই কমিশন — doc_id-তে UNIQUE, তাই কোড দিয়ে দুইবার লেখা যায় না */
CREATE TABLE IF NOT EXISTS affiliate_conversions (
  id             TEXT PRIMARY KEY,
  affiliate_id   TEXT NOT NULL,
  doc_id         TEXT NOT NULL UNIQUE,
  code           TEXT,
  package_type   TEXT,
  order_amount   INTEGER NOT NULL DEFAULT 0,
  commission_bdt INTEGER NOT NULL DEFAULT 0,
  status         TEXT NOT NULL DEFAULT 'PENDING_DELIVERY',
  -- PENDING_DELIVERY (টাকা এসেছে, রিপোর্ট দেওয়া হয়নি) → PENDING (মালিকের অনুমোদনের অপেক্ষা)
  -- → APPROVED → PAID · অথবা BLOCKED (প্রতারণা) / REJECTED (মালিক বাতিল করেছেন)
  rule_json      TEXT,       -- কোন নিয়মে কত হিসাব হলো (পরে যাচাই করার জন্য)
  reason         TEXT,
  payout_id      TEXT,
  created_at     INTEGER NOT NULL,
  delivered_at   INTEGER,
  decided_at     INTEGER,
  decided_by     TEXT,
  FOREIGN KEY (affiliate_id) REFERENCES affiliates(id)
);
CREATE INDEX IF NOT EXISTS idx_aconv_aff ON affiliate_conversions(affiliate_id, status);

CREATE TABLE IF NOT EXISTS affiliate_payouts (
  id           TEXT PRIMARY KEY,
  affiliate_id TEXT NOT NULL,
  amount_bdt   INTEGER NOT NULL,
  method       TEXT,        -- bKash / Nagad / ব্যাংক
  account_no   TEXT,
  trx_id       TEXT,
  status       TEXT NOT NULL DEFAULT 'REQUESTED', -- REQUESTED|PAID|REJECTED
  note         TEXT,
  requested_at INTEGER NOT NULL,
  decided_at   INTEGER,
  decided_by   TEXT,
  FOREIGN KEY (affiliate_id) REFERENCES affiliates(id)
);
CREATE INDEX IF NOT EXISTS idx_apayout_aff ON affiliate_payouts(affiliate_id, status);
`);

/* ---------- helpers ---------- */
export const now = () => Date.now();
export const newId = (p = "") =>
  p + crypto.randomBytes(9).toString("hex");

/* ---------- মাইগ্রেশন: গেস্ট (সাইন-আপ ছাড়া) সাবমিশন ---------- */
/* আগের docs টেবিলে user_id বাধ্যতামূলক ছিল — তখন সাইন-আপ ছাড়া কেউ কাগজ জমা দিতে পারত না।
   এখন guest_token + contact_phone যোগ করা হচ্ছে আর user_id ঐচ্ছিক করা হচ্ছে। */
function migrateDocsForGuests(): void {
  const cols = db.prepare("PRAGMA table_info(docs)").all() as any[];
  const hasGuest = cols.some((c) => c.name === "guest_token");
  const userNotNull = (cols.find((c) => c.name === "user_id") || {}).notnull === 1;
  if (hasGuest && !userNotNull) return;
  db.pragma("foreign_keys = OFF");
  db.transaction(() => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS docs_migrated (
        id             TEXT PRIMARY KEY,
        user_id        TEXT,
        country        TEXT NOT NULL,
        visa_type      TEXT NOT NULL,
        agency_name    TEXT,
        is_express     INTEGER NOT NULL DEFAULT 0,
        package_type   TEXT NOT NULL DEFAULT 'REGULAR',
        status         TEXT NOT NULL DEFAULT 'PENDING',
        payment_status TEXT NOT NULL DEFAULT 'UNPAID',
        amount         INTEGER NOT NULL DEFAULT 0,
        transaction_id TEXT,
        file_path      TEXT,
        file_mime      TEXT,
        licence_json   TEXT,
        guest_token    TEXT,
        contact_phone  TEXT,
        created_at     INTEGER NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id)
      );
      INSERT OR IGNORE INTO docs_migrated
        (id,user_id,country,visa_type,agency_name,is_express,package_type,status,
         payment_status,amount,transaction_id,file_path,file_mime,licence_json,created_at)
        SELECT id,user_id,country,visa_type,agency_name,is_express,package_type,status,
               payment_status,amount,transaction_id,file_path,file_mime,licence_json,created_at
        FROM docs;
      DROP TABLE docs;
      ALTER TABLE docs_migrated RENAME TO docs;
      CREATE INDEX IF NOT EXISTS idx_docs_user ON docs(user_id);
      CREATE INDEX IF NOT EXISTS idx_docs_status ON docs(status);
      CREATE INDEX IF NOT EXISTS idx_docs_guest ON docs(guest_token);
    `);
  })();
  db.pragma("foreign_keys = ON");
}
migrateDocsForGuests();

/* ---------- মাইগ্রেশন: ইনভয়েসে গেস্ট (সাইন-আপ ছাড়া) অর্ডার ---------- */
/* আগের invoices টেবিলে user_email বাধ্যতামূলক ছিল। গেস্ট অর্ডারে কোনো ইউজার/ইমেইল
   নেই (user_id NULL), তাই অ্যাডমিন "অনুমোদন" চাপলে ইনভয়েস লেখার সময়
   'NOT NULL constraint failed: invoices.user_email' ত্রুটি হতো → HTTP 500।
   এখন কলামটি ঐচ্ছিক; পুরোনো সারিগুলো হুবহু রাখা হয় (rebuild + copy)। */
function migrateInvoicesForGuests(): void {
  const cols = db.prepare("PRAGMA table_info(invoices)").all() as any[];
  const emailCol = cols.find((c) => c.name === "user_email");
  if (!emailCol || emailCol.notnull !== 1) return; // আগেই ঠিক আছে
  db.pragma("foreign_keys = OFF");
  db.transaction(() => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS invoices_migrated (
        invoice_no     TEXT PRIMARY KEY,
        doc_id         TEXT NOT NULL,
        user_email     TEXT,
        country        TEXT,
        visa_type      TEXT,
        agency_name    TEXT,
        package_type   TEXT,
        package_name   TEXT,
        amount         INTEGER NOT NULL,
        transaction_id TEXT,
        payment_status TEXT NOT NULL DEFAULT 'UNPAID',
        paid_at        INTEGER,
        created_at     INTEGER NOT NULL
      );
      INSERT OR IGNORE INTO invoices_migrated
        (invoice_no,doc_id,user_email,country,visa_type,agency_name,package_type,
         package_name,amount,transaction_id,payment_status,paid_at,created_at)
        SELECT invoice_no,doc_id,user_email,country,visa_type,agency_name,package_type,
               package_name,amount,transaction_id,payment_status,paid_at,created_at
        FROM invoices;
      DROP TABLE invoices;
      ALTER TABLE invoices_migrated RENAME TO invoices;
    `);
  })();
  db.pragma("foreign_keys = ON");
}
migrateInvoicesForGuests();

/* ---------- মাইগ্রেশন: একই অর্ডারে একটাই ইনভয়েস (UNIQUE index) ---------- */
/* /confirm-payment আর /payment-verify দুটোই approvePaymentDoc ডাকে, তাই একবার
   ডাবল ক্লিক হলেই একই doc_id-র দুই ইনভয়েস তৈরি হতো। পুরোনো ডেটাতে ডুপ্লিকেট
   থাকলে index বানানো হয় না (নইলে বুটেই ক্র্যাশ) — তখন কনসোলে জানানো হয়। */
function migrateInvoicesUniqueDoc(): void {
  try {
    const dups = db
      .prepare("SELECT doc_id, COUNT(*) c FROM invoices GROUP BY doc_id HAVING c > 1")
      .all() as any[];
    if (dups.length) {
      console.warn(
        `[invoices] ${dups.length}টি doc_id-তে একাধিক ইনভয়েস আছে (${dups
          .map((d) => `${d.doc_id}×${d.c}`)
          .slice(0, 10)
          .join(", ")}) — UNIQUE index তৈরি করা হলো না। রিপোর্ট/সমাধান ছাড়া index বানাবেন না।`
      );
      return;
    }
    db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_invoices_doc ON invoices(doc_id)");
  } catch (e: any) {
    console.warn("[invoices] UNIQUE index তৈরি করা যায়নি:", e.message);
  }
}
migrateInvoicesUniqueDoc();

/* ---------- মাইগ্রেশন: ক্যাম্পেইন মেইল খোলার হিসাব (ওপেন ট্র্যাকিং) ---------- */
/* আগের টেবিলে opened_at/open_count ছিল না — পিক্সেল হিট এলে প্রথম খোলার সময়
   opened_at বসে আর প্রতিবার open_count এক করে বাড়ে। পুরোনো ডেটা নষ্ট হয় না। */
function migrateCampaignForOpens(): void {
  const cols = db.prepare("PRAGMA table_info(email_campaign)").all() as any[];
  if (!cols.some((c) => c.name === "opened_at"))
    db.exec("ALTER TABLE email_campaign ADD COLUMN opened_at INTEGER");
  if (!cols.some((c) => c.name === "open_count"))
    db.exec("ALTER TABLE email_campaign ADD COLUMN open_count INTEGER NOT NULL DEFAULT 0");
}
migrateCampaignForOpens();

/* ---------- মাইগ্রেশন: অর্ডারে এফিলিয়েট (কে লিংকটি ছড়িয়েছে) ---------- */
/* পুরোনো সারিতে affiliate_id খালি থাকবে — কোনো অর্ডার/টাকার হিসাব বদলায় না।
   ALTER TABLE দিয়ে কেবল একটা ঐচ্ছিক কলাম যোগ হয়, তাই ডেটা কপি/রিবিল্ড লাগে না। */
function migrateDocsForAffiliate(): void {
  const cols = db.prepare("PRAGMA table_info(docs)").all() as any[];
  if (!cols.some((c) => c.name === "affiliate_id"))
    db.exec("ALTER TABLE docs ADD COLUMN affiliate_id TEXT");
}
migrateDocsForAffiliate();

export function makeSaltForEmail(): string {
  return crypto.randomBytes(8).toString("hex");
}

/* ---------- settings ---------- */
/* সিক্রেট মান ডেটাবেসে এনক্রিপ্ট করে রাখা হয় ("enc:gcm:" প্রিফিক্স সহ)।
   থ্রেট মডেল: অ্যাপ হিসেবে ফাইল-রিড পেলে (ব্যাকআপ/ট্রাভার্সাল) যেন সিক্রেট সরাসরি
   পড়া না যায় — চাবিটা প্রসেস-এনভায়রনমেন্টে (root-only /etc/vcb.env) আলাদা থাকে।
   চাবি না থাকলে পুরনো প্লেইনটেক্সট হিসেবেই চলবে (নিরাপদ ফলব্যাক)। */
const SECRET_KEYS = new Set([
  "jwt_secret",
  "gemini_api_key",
  "smtp_pass",
  "bing_api_key",
  "ga4_service_account_json",
]);
const ENC_PREFIX = "enc:gcm:";
function encKey(): Buffer | null {
  let k = process.env.VCB_SECRET_KEY;
  // স্ট্যান্ডঅ্যালোন tool/cron-এর জন্য চাবির ফাইল ফলব্যাক (chmod 600, data/ ফোল্ডারে)
  if (!k) {
    try {
      const p = path.join(DATA_DIR, ".secret.key");
      if (fs.existsSync(p)) k = fs.readFileSync(p, "utf8").trim();
    } catch {
      /* পড়া না গেলে চাবি নেই ধরা হবে */
    }
  }
  if (!k) return null;
  try {
    const b = /^[a-f0-9]{64}$/i.test(k) ? Buffer.from(k, "hex") : Buffer.from(k, "base64");
    return b.length === 32 ? b : crypto.createHash("sha256").update(k).digest();
  } catch {
    return null;
  }
}
function encryptValue(v: string): string {
  const key = encKey();
  if (!key) return v; // চাবি ছাড়া এনক্রিপশন সম্ভব নয় — আগের মতোই রাখা হলো
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([c.update(v, "utf8"), c.final()]);
  return ENC_PREFIX + Buffer.concat([iv, c.getAuthTag(), enc]).toString("base64");
}
function decryptValue(v: string): string {
  if (!v.startsWith(ENC_PREFIX)) return v; // পুরনো প্লেইনটেক্সট
  const key = encKey();
  if (!key) return "";
  try {
    const raw = Buffer.from(v.slice(ENC_PREFIX.length), "base64");
    const d = crypto.createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8");
  } catch (e: any) {
    console.error("⚠️  সিক্রেট ডিক্রিপ্ট ব্যর্থ:", e.message);
    return "";
  }
}
export function getSetting(key: string, fallback: string): string {
  const r = db.prepare("SELECT value FROM settings WHERE key=?").get(key) as any;
  if (!r) return fallback;
  return SECRET_KEYS.has(key) ? decryptValue(r.value) : r.value;
}
export function setSetting(key: string, value: string): void {
  const v = SECRET_KEYS.has(key) ? encryptValue(value) : value;
  db.prepare(
    "INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value"
  ).run(key, v);
}
/* একবারের মাইগ্রেশন: পুরনো প্লেইনটেক্সট সিক্রেট থাকলে এনক্রিপ্ট করে বসানো */
function migrateSecretsEncrypted(): void {
  if (!encKey()) return;
  try {
    for (const k of SECRET_KEYS) {
      const r = db.prepare("SELECT value FROM settings WHERE key=?").get(k) as any;
      if (r && r.value && !String(r.value).startsWith(ENC_PREFIX)) setSetting(k, String(r.value));
    }
  } catch (e: any) {
    console.error("সিক্রেট মাইগ্রেশন ব্যর্থ:", e.message);
  }
}
migrateSecretsEncrypted();

/* ---------- ইমেইল ক্যাম্পেইনের সহায়ক ---------- */
export function campaignMarkVisit(emailHash: string): void {
  try {
    db.prepare("UPDATE email_campaign SET visited_at=? WHERE email_hash=?").run(now(), emailHash);
  } catch {
    /* না মিললে কিছুই করতে হবে না */
  }
}
/* ইমেইল খোলার পিক্সেল হিট — প্রথম খুললে opened_at (একবারই), প্রতিবার open_count বাড়ে।
   কতগুলো সারি বদলাল তা ফেরত দেয় (০ মানে এমন কেউ নেই — ইভেন্ট লেখা হবে না)। */
export function campaignMarkOpen(emailHash: string): number {
  const h = String(emailHash || "").toLowerCase();
  if (!/^[a-f0-9]{24}$/.test(h)) return 0;
  const r = db
    .prepare(
      `UPDATE email_campaign
       SET open_count = COALESCE(open_count, 0) + 1,
           opened_at  = COALESCE(opened_at, ?)
       WHERE email_hash = ?`
    )
    .run(now(), h);
  return r.changes;
}
export function suppressAdd(emailHash: string, email?: string, reason = "unsubscribe"): void {
  db.prepare(
    "INSERT INTO email_suppress(email_hash,email,reason,created_at) VALUES(?,?,?,?) ON CONFLICT(email_hash) DO NOTHING"
  ).run(emailHash, email || null, reason, now());
}
export function isSuppressed(emailHash: string): boolean {
  return !!db.prepare("SELECT 1 FROM email_suppress WHERE email_hash=?").get(emailHash);
}
export function campaignStats() {
  const rows = db
    .prepare("SELECT status, COUNT(*) c FROM email_campaign GROUP BY status")
    .all() as any[];
  const byStatus: Record<string, number> = {};
  for (const r of rows) byStatus[r.status] = r.c;
  const visited = (db.prepare("SELECT COUNT(*) c FROM email_campaign WHERE visited_at IS NOT NULL").get() as any).c;
  const suppressed = (db.prepare("SELECT COUNT(*) c FROM email_suppress").get() as any).c;
  return { byStatus, visited, suppressed, total: Object.values(byStatus).reduce((a, b) => a + b, 0) };
}

/* ---------- ঘটনার হিসাব (পরিসংখ্যান) ---------- */
export function logEvent(
  kind: string,
  opts: { path?: string; ref?: string; ipHash?: string; meta?: any } = {}
): void {
  try {
    db.prepare(
      "INSERT INTO events(kind,path,ref,ip_hash,meta,created_at) VALUES(?,?,?,?,?,?)"
    ).run(
      kind,
      opts.path || null,
      opts.ref || null,
      opts.ipHash || null,
      opts.meta ? JSON.stringify(opts.meta) : null,
      now()
    );
  } catch {
    /* হিসাব রাখতে গিয়ে যেন সাইটের কাজ না থামে */
  }
}

export function eventStats(days = 1) {
  const since = now() - days * 24 * 60 * 60 * 1000;
  const rows = db
    .prepare(
      "SELECT kind, COUNT(*) c, COUNT(DISTINCT ip_hash) u FROM events WHERE created_at>=? GROUP BY kind"
    )
    .all(since) as any[];
  const events: Record<string, { count: number; uniques: number }> = {};
  for (const r of rows) events[r.kind] = { count: r.c, uniques: r.u };
  const orders = db
    .prepare("SELECT COUNT(*) c FROM docs WHERE created_at>=?")
    .get(since) as any;
  const paid = db
    .prepare(
      "SELECT COUNT(*) c, COALESCE(SUM(amount),0) amt FROM docs WHERE payment_status='PAID' AND created_at>=?"
    )
    .get(since) as any;
  const searchTop = db
    .prepare(
      `SELECT json_extract(meta,'$.q') q, COUNT(*) c FROM events
       WHERE kind='licence_check' AND created_at>=? AND json_extract(meta,'$.q') IS NOT NULL
       GROUP BY q ORDER BY c DESC LIMIT 10`
    )
    .all(since) as any[];
  return {
    days,
    events,
    ordersCreated: orders?.c || 0,
    ordersPaid: paid?.c || 0,
    revenueBdt: paid?.amt || 0,
    topSearches: searchTop,
  };
}

/* ফানেলের ৪ ধাপ — সব সংখ্যা events টেবিল থেকে আসল COUNT (বানানো নয়)।
   targets: ভিজিটর → ফর্ম জমা → পেমেন্ট ধাপ দেখা → পেমেন্ট সম্পন্ন */
export function funnelCounts(sinceMs: number) {
  const count = (kind: string) =>
    (
      db
        .prepare("SELECT COUNT(*) c FROM events WHERE kind=? AND created_at>=?")
        .get(kind, sinceMs) as any
    ).c as number;
  const visitors = (
    db
      .prepare(
        "SELECT COUNT(DISTINCT ip_hash) u FROM events WHERE kind='page_view' AND created_at>=?"
      )
      .get(sinceMs) as any
  ).u as number;
  return {
    visitors,                       // আলাদা ভিজিটর (সার্ভার হিট — বট সহ)
    visitorsHits: count("page_view"),
    guestSubmit: count("guest_submit"),
    orderStart: count("order_start"),
    formSubmitted: count("guest_submit") + count("order_start"),
    payStepSeen: count("pay_step_view"),
    trxidSubmit: count("trxid_submit"),
    paid: count("order_paid"),
  };
}

/* ---------- users ---------- */
export function findUserByEmail(email: string) {
  return db
    .prepare("SELECT * FROM users WHERE lower(email)=lower(?)")
    .get(email) as any;
}
export function findUserById(id: string) {
  return db.prepare("SELECT * FROM users WHERE id=?").get(id) as any;
}
export function createUser(opts: {
  email: string;
  password: string;
  name?: string;
  mobile?: string;
  role?: string;
}) {
  const id = newId("usr_");
  const hash = bcrypt.hashSync(opts.password, 10);
  db.prepare(
    `INSERT INTO users(id,email,name,mobile,password_hash,role,status,created_at)
     VALUES(?,?,?,?,?,?, 'ACTIVE', ?)`
  ).run(
    id,
    opts.email.toLowerCase(),
    opts.name || null,
    opts.mobile || null,
    hash,
    opts.role || "USER",
    now()
  );
  return findUserById(id);
}
export function verifyPassword(user: any, password: string): boolean {
  if (!user) return false;
  return bcrypt.compareSync(password, user.password_hash);
}
export function setPassword(userId: string, password: string) {
  db.prepare("UPDATE users SET password_hash=? WHERE id=?").run(
    bcrypt.hashSync(password, 10),
    userId
  );
}
export function updateUser(id: string, updates: Record<string, any>) {
  const allowed = ["name", "mobile", "role", "status"];
  const keys = Object.keys(updates).filter((k) => allowed.includes(k));
  if (!keys.length) return;
  const sql = `UPDATE users SET ${keys.map((k) => `${k}=?`).join(",")} WHERE id=?`;
  db.prepare(sql).run(...keys.map((k) => updates[k]), id);
}
export function listUsers() {
  return db
    .prepare("SELECT id,email,name,mobile,role,status,created_at FROM users ORDER BY created_at DESC")
    .all() as any[];
}

/* ---------- admin bootstrap ---------- */
export function ensureAdmin() {
  const email = (process.env.ADMIN_EMAIL || "admin@visacheckerbd.com").toLowerCase();
  const existing = findUserByEmail(email);
  if (existing) {
    if (existing.role !== "ADMIN")
      db.prepare("UPDATE users SET role='ADMIN' WHERE id=?").run(existing.id);
    return;
  }
  // পাসওয়ার্ড না দিলে র‍্যান্ডম তৈরি হবে এবং একবার কনসোলে ছাপা হবে (লগইনে সংরক্ষণ করুন)
  let pw = process.env.ADMIN_PASSWORD;
  let generated = false;
  if (!pw) {
    pw = crypto.randomBytes(9).toString("base64url");
    generated = true;
  }
  createUser({ email, password: pw, name: "DIGIVERSE Admin", role: "ADMIN" });
  if (generated) {
    console.log(
      `\n🔐 নতুন অ্যাডমিন তৈরি হয়েছে: ${email}\n   পাসওয়ার্ড (এবারই দেখানো হচ্ছে): ${pw}\n   এখনই লগইন করে বদলে নিন।\n`
    );
  }
}

/* ---------- docs ---------- */
export function createDoc(d: any) {
  db.prepare(
    `INSERT INTO docs(id,user_id,country,visa_type,agency_name,is_express,package_type,
       status,payment_status,amount,file_path,file_mime,licence_json,affiliate_id,created_at)
     VALUES(@id,@user_id,@country,@visa_type,@agency_name,@is_express,@package_type,
       @status,@payment_status,@amount,@file_path,@file_mime,@licence_json,@affiliate_id,@created_at)`
  ).run({ affiliate_id: null, ...d });
  return getDoc(d.id);
}
export function getDoc(id: string) {
  return db.prepare("SELECT * FROM docs WHERE id=?").get(id) as any;
}
export function listDocsForUser(userId: string) {
  return db
    .prepare("SELECT * FROM docs WHERE user_id=? ORDER BY created_at DESC")
    .all(userId) as any[];
}
export function listAllDocs() {
  return db.prepare("SELECT * FROM docs ORDER BY created_at DESC").all() as any[];
}
/* ফর্ম দিয়েছে — টাকা দেয়নি: এখনো UNPAID থাকা ডকুমেন্ট (অ্যাডমিনের ফলো-আপ তালিকা) */
export function unpaidDocs(limit = 300) {
  return db
    .prepare(
      `SELECT id,user_id,country,visa_type,agency_name,contact_phone,amount,created_at,payment_status
       FROM docs WHERE payment_status='UNPAID' ORDER BY created_at DESC LIMIT ?`
    )
    .all(limit) as any[];
}
export function updateDoc(id: string, u: Record<string, any>) {
  const allowed = [
    "status", "payment_status", "transaction_id", "amount",
    "licence_json", "agency_name", "country", "visa_type", "package_type", "is_express",
    "affiliate_id",
  ];
  const keys = Object.keys(u).filter((k) => allowed.includes(k));
  if (!keys.length) return;
  db.prepare(`UPDATE docs SET ${keys.map((k) => `${k}=?`).join(",")} WHERE id=?`).run(
    ...keys.map((k) => u[k]),
    id
  );
}

/* ---------- গেস্ট সাবমিশন (সাইন-আপ ছাড়া জমা দেওয়া) ---------- */
export function createGuestDoc(d: any) {
  db.prepare(
    `INSERT INTO docs(id,user_id,country,visa_type,agency_name,is_express,package_type,
       status,payment_status,amount,file_path,file_mime,licence_json,guest_token,contact_phone,affiliate_id,created_at)
     VALUES(@id,NULL,@country,@visa_type,@agency_name,@is_express,@package_type,
       @status,@payment_status,@amount,@file_path,@file_mime,@licence_json,@guest_token,@contact_phone,@affiliate_id,@created_at)`
  ).run({ affiliate_id: null, ...d });
  return getDoc(d.id);
}
export function listDocsByGuest(token: string) {
  return db
    .prepare("SELECT * FROM docs WHERE guest_token=? ORDER BY created_at DESC")
    .all(token) as any[];
}
export function claimGuestDocs(token: string, userId: string) {
  const r = db
    .prepare("UPDATE docs SET user_id=?, guest_token=NULL WHERE guest_token=? AND user_id IS NULL")
    .run(userId, token);
  return r.changes;
}
/* ৩০ দিনের বেশি পুরনো, টাকা না দেওয়া গেস্ট ফাইল — ডিস্ক পরিষ্কারের জন্য */
export function staleGuestDocs(days = 30) {
  const cut = now() - days * 24 * 60 * 60 * 1000;
  return db
    .prepare(
      "SELECT id, file_path FROM docs WHERE user_id IS NULL AND payment_status NOT IN ('PAID','PENDING_VERIFICATION') AND COALESCE(TRIM(transaction_id),'')='' AND created_at < ?"
    )
    .all(cut) as any[];
}

/* একই TrxID দুইটা অর্ডারে জমা পড়ছে কি না — excludeDocId বাদ দিয়ে খোঁজা হয়
   (নিজের ডকে আবার একই TrxID দিলে সেটা দ্বিগুণ ধরা হবে না)। */
export function findDocByTransactionId(txId: string, excludeDocId?: string) {
  const t = String(txId || "").trim();
  if (!t) return null;
  return db
    .prepare(
      `SELECT * FROM docs
       WHERE upper(trim(transaction_id)) = upper(?)
         AND (? IS NULL OR id <> ?)
       ORDER BY created_at DESC LIMIT 1`
    )
    .get(t, excludeDocId || null, excludeDocId || null) as any;
}

/* গেস্ট (সাইন-আপ ছাড়া) কাস্টমার পেমেন্টের ফলাফল জানতে পারে — অনুমোদন/বাতিলের
   নোটিফিকেশনটা user_id ছাড়াই লেখা হয়, তাই doc_id দিয়ে খুঁজে আনা হয়। */
export function latestPaymentNotice(docId: string) {
  if (!docId) return null;
  const r = db
    .prepare(
      `SELECT type, message, timestamp FROM notifications
       WHERE doc_id = ? AND type IN ('PAYMENT_CONFIRMED','PAYMENT_REJECTED')
       ORDER BY timestamp DESC, rowid DESC LIMIT 1`
    )
    .get(docId) as any;
  if (!r) return null;
  return { type: r.type, message: r.message, timestamp: r.timestamp };
}

export function deleteDoc(id: string) {
  db.prepare("DELETE FROM reports WHERE doc_id=?").run(id);
  db.prepare("DELETE FROM docs WHERE id=?").run(id);
}

/* ---------- reports ---------- */
export function upsertReport(r: any) {
  db.prepare(
    `INSERT INTO reports(id,doc_id,report_id,score,status,risk_factors,findings,verified_at,officer_name,officer_note)
     VALUES(@id,@doc_id,@report_id,@score,@status,@risk_factors,@findings,@verified_at,@officer_name,@officer_note)
     ON CONFLICT(doc_id) DO UPDATE SET
       score=excluded.score, status=excluded.status, risk_factors=excluded.risk_factors,
       findings=excluded.findings, verified_at=excluded.verified_at,
       officer_name=excluded.officer_name, officer_note=excluded.officer_note`
  ).run({
    id: r.id || newId("rep_"),
    doc_id: r.doc_id,
    report_id: r.report_id,
    score: r.score,
    status: r.status,
    risk_factors: JSON.stringify(r.risk_factors || []),
    findings: r.findings || "",
    verified_at: r.verified_at || now(),
    officer_name: r.officer_name || null,
    officer_note: r.officer_note || null,
  });
  return getReportByDoc(r.doc_id);
}
export function getReportByDoc(docId: string) {
  return db.prepare("SELECT * FROM reports WHERE doc_id=?").get(docId) as any;
}
export function listReportsForUser(userId: string) {
  return db
    .prepare(
      `SELECT r.* FROM reports r JOIN docs d ON d.id=r.doc_id
       WHERE d.user_id=? ORDER BY r.verified_at DESC`
    )
    .all(userId) as any[];
}
export function listAllReports() {
  return db.prepare("SELECT * FROM reports ORDER BY verified_at DESC").all() as any[];
}

/* ---------- মালিকের ড্যাশবোর্ডের ৩টি সংখ্যা (ডেটাবেস থেকে আসল COUNT) ---------- */
export function overviewCounts() {
  const weekAgo = now() - 7 * 24 * 60 * 60 * 1000;
  const c = (sql: string, ...args: any[]) =>
    ((db.prepare(sql).get(...args) as any) || {}).c || 0;
  return {
    docsTotal: c("SELECT COUNT(*) c FROM docs"),
    docsWeek: c("SELECT COUNT(*) c FROM docs WHERE created_at>=?", weekAgo),
    reportsTotal: c("SELECT COUNT(*) c FROM reports"),
    reportsWeek: c("SELECT COUNT(*) c FROM reports WHERE verified_at>=?", weekAgo),
    paidTotal: c("SELECT COUNT(*) c FROM docs WHERE payment_status='PAID'"),
    paidWeek: c("SELECT COUNT(*) c FROM invoices WHERE paid_at>=?", weekAgo),
    pendingVerification: c("SELECT COUNT(*) c FROM docs WHERE payment_status='PENDING_VERIFICATION'"),
  };
}

/* ---------- invoices ---------- */
export function createInvoice(i: any) {
  db.prepare(
    `INSERT INTO invoices(invoice_no,doc_id,user_email,country,visa_type,agency_name,
       package_type,package_name,amount,transaction_id,payment_status,paid_at,created_at)
     VALUES(@invoice_no,@doc_id,@user_email,@country,@visa_type,@agency_name,
       @package_type,@package_name,@amount,@transaction_id,@payment_status,@paid_at,@created_at)`
  ).run(i);
  return i.invoice_no;
}
export function listInvoices() {
  return db.prepare("SELECT * FROM invoices ORDER BY created_at DESC").all() as any[];
}
/* একই অর্ডারের একাধিক ইনভয়েস যেন না হয় — approvePaymentDoc এই ফাংশনে দেখে
   পুরোনো ইনভয়েস থাকলে নতুন তৈরি করে না। */
export function findInvoiceByDoc(docId: string) {
  return (
    (db
      .prepare("SELECT * FROM invoices WHERE doc_id=? ORDER BY created_at ASC, invoice_no ASC LIMIT 1")
      .get(docId) as any) || null
  );
}
export function nextInvoiceNo(): string {
  const c = (db.prepare("SELECT COUNT(*) c FROM invoices").get() as any).c + 1;
  const d = new Date();
  const ym = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}`;
  return `DV-VCB-${ym}-${String(c).padStart(4, "0")}`;
}

/* ---------- notifications ---------- */
export function createNotification(n: any) {
  db.prepare(
    `INSERT INTO notifications(id,user_id,target_role,type,message,doc_id,is_read,timestamp,invoice_json)
     VALUES(@id,@user_id,@target_role,@type,@message,@doc_id,0,@timestamp,@invoice_json)`
  ).run({
    id: n.id || newId("ntf_"),
    user_id: n.user_id || null,
    target_role: n.target_role || "USER",
    type: n.type,
    message: n.message,
    doc_id: n.doc_id || null,
    timestamp: n.timestamp || now(),
    invoice_json: n.invoice_json ? JSON.stringify(n.invoice_json) : null,
  });
}
export function listNotifications(targetRole: string, userId?: string) {
  if (targetRole === "ADMIN")
    return db
      .prepare("SELECT * FROM notifications WHERE target_role='ADMIN' ORDER BY timestamp DESC LIMIT 300")
      .all() as any[];
  return db
    .prepare(
      "SELECT * FROM notifications WHERE target_role='USER' AND user_id=? ORDER BY timestamp DESC LIMIT 300"
    )
    .all(userId) as any[];
}
export function markNotificationRead(id: string) {
  db.prepare("UPDATE notifications SET is_read=1 WHERE id=?").run(id);
}

/* ---------- admin logs ---------- */
export function addLog(adminEmail: string, action: string, details: string, category: string) {
  db.prepare(
    "INSERT INTO admin_logs(id,admin_email,action,details,category,timestamp) VALUES(?,?,?,?,?,?)"
  ).run(newId("log_"), adminEmail, action, details, category, now());
}
export function listLogs() {
  return db
    .prepare("SELECT * FROM admin_logs ORDER BY timestamp DESC LIMIT 500")
    .all() as any[];
}

/* ---------- chat (এখন ডেটাবেসে, তাই অ্যাডমিন অফলাইনে থাকলেও কাস্টমারের মেসেজ হারায় না) ---------- */
export function addChat(m: any) {
  db.prepare(
    `INSERT INTO chats(id,user_id,user_email,sender_role,sender_email,text,is_read,timestamp)
     VALUES(?,?,?,?,?,?,0,?)`
  ).run(newId("msg_"), m.user_id, m.user_email, m.sender_role, m.sender_email, m.text, now());
}
export function listChat(userId: string) {
  return db.prepare("SELECT * FROM chats WHERE user_id=? ORDER BY timestamp").all(userId) as any[];
}
export function listChatSessions() {
  return db
    .prepare(
      `SELECT user_id, user_email, MAX(timestamp) last_message_at, COUNT(*) total,
              SUM(CASE WHEN is_read=0 AND sender_role='USER' THEN 1 ELSE 0 END) unread_count
       FROM chats GROUP BY user_id ORDER BY last_message_at DESC`
    )
    .all() as any[];
}
export function markChatRead(userId: string) {
  db.prepare("UPDATE chats SET is_read=1 WHERE user_id=? AND sender_role='USER'").run(userId);
}

/* ---------- licences (সরকারি তালিকা) ---------- */
export function upsertLicences(rows: any[]) {
  const stmt = db.prepare(
    `INSERT INTO licences(rl_no,name,status,valid_until,phone,address,updated_at)
     VALUES(?,?,?,?,?,?,?)
     ON CONFLICT(rl_no) DO UPDATE SET name=excluded.name,status=excluded.status,
       valid_until=excluded.valid_until,phone=excluded.phone,address=excluded.address,
       updated_at=excluded.updated_at`
  );
  const tx = db.transaction((rs: any[]) => {
    for (const r of rs)
      stmt.run(r.rl_no, r.name, r.status, r.valid_until, r.phone, r.address, now());
  });
  tx(rows);
  setSetting("licences_updated_at", String(now()));
}
export function countLicences() {
  return (db.prepare("SELECT COUNT(*) c FROM licences").get() as any).c;
}
export function lookupLicenceByRl(rlNo: string) {
  return db.prepare("SELECT * FROM licences WHERE rl_no=?").get(rlNo) as any;
}
export function searchLicencesByName(q: string, limit = 8) {
  const like = `%${q}%`;
  return db
    .prepare("SELECT * FROM licences WHERE upper(name) LIKE upper(?) ORDER BY name LIMIT ?")
    .all(like, limit) as any[];
}
export function licenceStats() {
  return db
    .prepare("SELECT status, COUNT(*) c FROM licences GROUP BY status")
    .all() as any[];
}

export default db;
