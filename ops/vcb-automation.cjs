#!/usr/bin/env node
/* ============================================================================
   VisaCheckerBD — Automation runner (systemd timer, প্রতি ঘণ্টা)
   n8n-এর বিকল্প হিসেবে সার্ভারেই চলে, কোনো নতুন ডিপেন্ডেন্সি ছাড়া।

   কাজ:
     1) হেলথ মনিটর — সাইট/API ডাউন হলে বা ঠিক হলে Telegram অ্যালার্ট
     2) পেমেন্ট যাচাই বাকি (PENDING_VERIFICATION ২ ঘণ্টার বেশি) — অ্যাডমিনকে রিমাইন্ডার
     3) আনপেইড রিমাইন্ডার — ২৪ ঘণ্টা পর অ্যাকাউন্ট ধারীকে ইমেইল, গেস্টদের তালিকা অ্যাডমিনকে
     4) দৈনিক সারসংক্ষেপ — বাংলাদেশ সময় সকাল ৯টা (UTC ০৩:০০)
   ========================================================================== */
const path = require("path");
const fs = require("fs");
const https = require("https");

const APP = "/home/ubuntu/digiverse/visa-check-bd/app";
const DATA = process.env.DATA_DIR || path.join(APP, "data");
const PUBLIC = (process.env.PUBLIC_BASE_URL || "https://visacheckerbd.com").replace(/\/$/, "");
const Database = require(path.join(APP, "node_modules", "better-sqlite3"));
const db = new Database(path.join(DATA, "visachecker.db"));
db.pragma("busy_timeout = 5000");

const STATE_FILE = path.join(DATA, "automation-state.json");
let state = {};
try {
  state = JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
} catch {
  state = {};
}
if (!state.sent) state.sent = {};
state.healthDown = state.healthDown || false;

const now = () => Date.now();
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const bnTime = (ts) =>
  new Date(ts).toLocaleString("en-GB", { timeZone: "Asia/Dhaka", hour12: false });

function saveState() {
  state.sent = state.sent || {};
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(state));
  } catch (e) {
    console.error("state লেখা ব্যর্থ:", e.message);
  }
}
/* একই বার্তা বারবার নয় — key অনুযায়ী cooldown */
function shouldSend(key, cooldownMs) {
  const last = state.sent[key] || 0;
  if (now() - last < cooldownMs) return false;
  state.sent[key] = now();
  return true;
}

function escHtml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function postJson(url, body, headers = {}) {
  return new Promise((resolve) => {
    try {
      const u = new URL(url);
      const payload = JSON.stringify(body);
      const req = https.request(
        {
          hostname: u.hostname,
          path: u.pathname + u.search,
          method: "POST",
          family: 4,
          timeout: 15000,
          headers: {
            "Content-Type": "application/json",
            "Content-Length": Buffer.byteLength(payload),
            ...headers,
          },
        },
        (res) => {
          let txt = "";
          res.on("data", (c) => (txt += c));
          res.on("end", () => resolve({ status: res.statusCode, body: txt }));
        }
      );
      req.on("error", (e) => resolve({ status: 0, body: String(e.message || e) }));
      req.on("timeout", () => {
        req.destroy();
        resolve({ status: 0, body: "timeout" });
      });
      req.write(payload);
      req.end();
    } catch (e) {
      resolve({ status: 0, body: String(e.message || e) });
    }
  });
}

async function tg(html) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chat = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) {
    console.log("[tg] token/chat নেই — বাদ:", html.slice(0, 60));
    return false;
  }
  const r = await postJson(`https://api.telegram.org/bot${token}/sendMessage`, {
    chat_id: chat,
    text: html,
    parse_mode: "HTML",
    disable_web_page_preview: true,
  });
  if (r.status !== 200) console.error("[tg] ব্যর্থ:", r.status, r.body.slice(0, 120));
  return r.status === 200;
}

async function mail(to, subject, html, text) {
  try {
    const cfg = smtpConfig();
    if (!cfg.enabled || !cfg.host || !cfg.user || !cfg.pass) {
      console.error("[mail] SMTP কনফিগার করা নেই — বাদ:", to);
      return false;
    }
    const nodemailer = require(path.join(APP, "node_modules", "nodemailer"));
    const transporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.port === 465,
      auth: { user: cfg.user, pass: cfg.pass },
    });
    await transporter.sendMail({
      from: cfg.from,
      to,
      subject,
      html,
      text,
    });
    return true;
  } catch (e) {
    console.error("[mail] ব্যর্থ:", e.message);
    return false;
  }
}


/* SMTP সেটিংস ডেটাবেস থেকেই আসে (অ্যাডমিন প্যানেল → সেটিংস); env শুধু ফলব্যাক */
const crypto = require("crypto");
function decryptVal(v) {
  if (!v || !String(v).startsWith("enc:gcm:")) return v || "";
  try {
    let k = process.env.VCB_SECRET_KEY;
    if (!k) k = fs.readFileSync(path.join(DATA, ".secret.key"), "utf8").trim();
    const b = /^[a-f0-9]{64}$/i.test(k) ? Buffer.from(k, "hex") : Buffer.from(k, "base64");
    const key = b.length === 32 ? b : crypto.createHash("sha256").update(k).digest();
    const raw = Buffer.from(String(v).slice(8), "base64");
    const d = crypto.createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12));
    d.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8");
  } catch (e) {
    console.error("[decrypt] ব্যর্থ:", e.message);
    return "";
  }
}
function setting(key, fallback = "") {
  try {
    const r = db.prepare("SELECT value FROM settings WHERE key=?").get(key);
    return r ? r.value : fallback;
  } catch {
    return fallback;
  }
}
function smtpConfig() {
  const pass = decryptVal(setting("smtp_pass", process.env.SMTP_PASS || ""));
  return {
    host: setting("smtp_host", process.env.SMTP_HOST || ""),
    port: Number(setting("smtp_port", process.env.SMTP_PORT || "465")),
    user: setting("smtp_user", process.env.SMTP_USER || ""),
    pass,
    from: setting("smtp_from", process.env.SMTP_FROM || "") || setting("smtp_user", process.env.SMTP_USER || ""),
    enabled: setting("smtp_enabled", "1") !== "0",
  };
}

/* ---------------- 1) হেলথ মনিটর ---------------- */
async function healthCheck() {
  let ok = false;
  let detail = "";
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 12000);
    const r = await fetch(`${PUBLIC}/api/health`, { signal: ctrl.signal });
    clearTimeout(t);
    const j = await r.json().catch(() => ({}));
    ok = r.ok && j.ok === true && j.mail !== false;
    detail = `http=${r.status} ok=${j.ok} mail=${j.mail} ai=${j.ai} licences=${j.licences}`;
  } catch (e) {
    detail = String(e.message || e);
  }
  if (!ok) {
    if (shouldSend("health_down", 30 * 60 * 1000)) {
      await tg(`🔴 <b>VisaCheckerBD ডাউন / সমস্যা</b>\n${escHtml(detail)}\nসময়: ${bnTime(now())} (BD)`);
      state.healthDown = true;
    }
  } else if (state.healthDown) {
    await tg(`✅ <b>VisaCheckerBD আবার সচল</b>\n${escHtml(detail)}\nসময়: ${bnTime(now())} (BD)`);
    state.healthDown = false;
    state.sent.health_down = 0;
  }
  return ok;
}

/* ---------------- 2) PENDING_VERIFICATION রিমাইন্ডার ---------------- */
async function pendingPayments() {
  const cut = now() - 2 * HOUR;
  const rows = db
    .prepare(
      `SELECT id, country, visa_type, amount, transaction_id, contact_phone, created_at
       FROM docs WHERE payment_status='PENDING_VERIFICATION' AND created_at < ?`
    )
    .all(cut);
  const fresh = rows.filter((d) => shouldSend(`pend:${d.id}`, 6 * HOUR));
  if (!fresh.length) return 0;
  const lines = fresh.slice(0, 10).map((d) => {
    const wa = d.contact_phone
      ? `https://wa.me/880${String(d.contact_phone).replace(/\D/g, "").replace(/^880/, "")}`
      : "";
    return `• ${d.id} · ৳${d.amount} · TrxID ${d.transaction_id || "—"} · ফোন ${d.contact_phone || "নেই"}${wa ? `\n  WhatsApp: ${wa}` : ""}`;
  });
  await tg(
    `⏳ <b>পেমেন্ট যাচাই বাকি — ${fresh.length}টি</b>\n${escHtml(lines.join("\n"))}\n\nপ্যানেল → Unpaid/Verify থেকে অনুমোদন করুন।`
  );
  return fresh.length;
}

/* ---------------- 3) আনপেইড রিমাইন্ডার ---------------- */
async function unpaidNudges() {
  const from = now() - 72 * HOUR;
  const to = now() - 20 * HOUR;
  const rows = db
    .prepare(
      `SELECT d.id, d.user_id, d.country, d.visa_type, d.amount, d.contact_phone, u.email
       FROM docs d LEFT JOIN users u ON u.id = d.user_id
       WHERE d.payment_status='UNPAID' AND d.created_at BETWEEN ? AND ?`
    )
    .all(from, to);

  let mailed = 0;
  const guestList = [];
  for (const d of rows) {
    if (d.email) {
      if (shouldSend(`nudge_mail:${d.id}`, 7 * DAY)) {
        const ok = await mail(
          d.email,
          "আপনার ভিসা কাগজের ফ্রি স্ক্যান প্রস্তুত — পুরো রিপোর্ট আনলক করুন",
          `<div style="font:14px/1.7 -apple-system,Segoe UI,Roboto,sans-serif;color:#111">
             <p>আসসালামু আলাইকুম,</p>
             <p><b>${escHtml(d.country)} — ${escHtml(d.visa_type)}</b> কাগজের ফ্রি প্রাথমিক স্ক্যান সম্পন্ন হয়েছে।
             পুরো বিস্তারিত রিপোর্ট (প্রতিটি ঝুঁকির ব্যাখ্যা ও করণীয়) আনলক করতে ৳${d.amount} পেমেন্ট করুন।</p>
             <p><a href="${PUBLIC}/#/dashboard">ড্যাশবোর্ডে গিয়ে পেমেন্ট করুন</a></p>
             <p>— VisaChecker BD · 01738-239846</p>
           </div>`,
          `আপনার ${d.country} কাগজের ফ্রি স্ক্যান প্রস্তুত। পুরো রিপোর্ট আনলক করতে ৳${d.amount}/= পেমেন্ট করুন: ${PUBLIC}/#/dashboard`
        );
        if (ok) {
          mailed++;
        } else {
          state.sent[`nudge_mail:${d.id}`] = 0; // পরের রানে আবার চেষ্টা
        }
        await new Promise((r) => setTimeout(r, 600));
      }
    } else if (d.contact_phone) {
      guestList.push(d);
    }
  }

  if (guestList.length && shouldSend("guest_digest", 20 * HOUR)) {
    const lines = guestList.slice(0, 10).map((d) => {
      const wa = `https://wa.me/880${String(d.contact_phone).replace(/\D/g, "").replace(/^880/, "")}`;
      return `• ${d.id} · ${d.country} · ৳${d.amount} · ${d.contact_phone}\n  ${wa}`;
    });
    await tg(
      `📋 <b>আনপেইড গেস্ট — ২৪ ঘণ্টার বেশি (${guestList.length}টি)</b>\n${escHtml(lines.join("\n"))}\n\nএক ট্যাপে WhatsApp করে রিমাইন্ড করুন।`
    );
  }
  return mailed;
}

/* ---------------- 4) দৈনিক সারসংক্ষেপ ---------------- */
async function dailySummary() {
  const dhakaHour = Number(
    new Date().toLocaleString("en-GB", { timeZone: "Asia/Dhaka", hour: "2-digit", hour12: false })
  );
  const dayKey = new Date().toISOString().slice(0, 10);
  if (dhakaHour !== 9 || state.sent[`daily:${dayKey}`]) return false;
  const since = now() - DAY;
  const c = (sql, ...a) => db.prepare(sql).get(...a).c;
  const docs = c("SELECT COUNT(*) c FROM docs WHERE created_at >= ?", since);
  const paid = c("SELECT COUNT(*) c FROM docs WHERE payment_status='PAID' AND created_at >= ?", since);
  const pending = c("SELECT COUNT(*) c FROM docs WHERE payment_status='PENDING_VERIFICATION'");
  const overdue = c("SELECT COUNT(*) c FROM docs WHERE payment_status='PENDING_VERIFICATION' AND created_at < ?", now() - 3 * HOUR);
  const unpaid = c("SELECT COUNT(*) c FROM docs WHERE payment_status='UNPAID'");
  const inv = db.prepare("SELECT COUNT(*) c, COALESCE(SUM(amount),0) s FROM invoices WHERE paid_at >= ?").get(since);
  state.sent[`daily:${dayKey}`] = now();
  await tg(
    `<b>📊 VisaCheckerBD — দৈনিক সারসংক্ষেপ (${bnTime(now())})</b>\n` +
      `নতুন জমা: ${docs}\nপেইড (২৪ঘ): ${paid}  |  ইনভয়েস: ${inv.c}টি (৳${inv.s})\n` +
      `যাচাই অপেক্ষায়: ${pending}${overdue ? ` (৩ ঘণ্টার বেশি: ${overdue}টি ⚠️)` : ""}\nমোট আনপেইড: ${unpaid}`
  );
  return true;
}

(async () => {
  try {
    await healthCheck();
    await pendingPayments();
    await unpaidNudges();
    await dailySummary();
  } catch (e) {
    console.error("automation ব্যর্থ:", e.message);
  } finally {
    saveState();
    db.close();
  }
})();
