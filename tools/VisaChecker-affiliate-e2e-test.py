#!/usr/bin/env python3
"""
VisaChecker-affiliate-e2e-test.py — এফিলিয়েট প্রোগ্রামের পুরো পথের পরীক্ষা

কী করে (লোকাল ডেটাবেস কপিতে, প্রোডাকশনে নয়):
  লিংক ক্লিক → ৩০ দিনের কুকি → গেস্ট অর্ডার → TrxID → অ্যাডমিন পেমেন্ট অনুমোদন
  → রিপোর্ট ডেলিভারি → কমিশন "অপেক্ষমাণ" → (হার না থাকলে আটকায়) → হার বসিয়ে হিসাব
  → অনুমোদন → উইথড্র অনুরোধ → পরিশোধ। সঙ্গে প্রতারণার ৪টি নিয়ম ও অনুমতি-নিয়ন্ত্রণ।

চালানো:
  python3 tools/VisaChecker-affiliate-e2e-test.py \
      --app-dir ~/digiverse/visa-check-bd-pr \
      --data-dir /tmp/aff-test --port 3499 \
      --log ~/digiverse/DOCS/visa-services/affiliate-evidence/10-e2e.log

সতর্কতা: DATA_DIR অবশ্যই প্রোডাকশন ডেটা ফোল্ডারের কপি হতে হবে (স্ক্রিপ্ট শুরুতে size/rowcount দেখায়)।
"""
import argparse
import http.cookiejar
import json
import os
import shutil
import sqlite3
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

RESULTS = []
LOG_LINES = []


def log(msg=""):
    print(msg)
    LOG_LINES.append(str(msg))


def check(name, cond, detail=""):
    ok = bool(cond)
    RESULTS.append((name, ok, detail))
    log(("  ✅ " if ok else "  ❌ ") + name + (f"  — {detail}" if detail else ""))
    return ok


class Browser:
    """কুকি জারসহ ছোট ব্রাউজার — রিডাইরেক্ট নিজে হ্যান্ডেল করে (৩০২ দেখার জন্য)"""

    def __init__(self, base):
        self.base = base
        self.jar = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(
            urllib.request.HTTPCookieProcessor(self.jar), NoRedirect()
        )

    def raw(self, method, path, body=None, headers=None):
        url = self.base + path
        data = None
        hdrs = {"User-Agent": "vcb-affiliate-e2e/1.0"}
        if body is not None:
            data = json.dumps(body).encode()
            hdrs["Content-Type"] = "application/json"
        if headers:
            hdrs.update(headers)
        req = urllib.request.Request(url, data=data, headers=hdrs, method=method)
        try:
            with self.opener.open(req, timeout=120) as r:
                return r.status, dict(r.headers), r.read()
        except urllib.error.HTTPError as e:
            raw = e.read()
            return e.code, dict(e.headers), raw

    def json(self, method, path, body=None, headers=None):
        status, hdrs, raw = self.raw(method, path, body, headers)
        try:
            return status, json.loads(raw.decode() or "{}"), hdrs
        except Exception:
            return status, {"_raw": raw.decode(errors="replace")[:400]}, hdrs

    def cookie(self, name):
        for c in self.jar:
            if c.name == name:
                return c
        return None


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def db_get(path, sql, args=()):
    con = sqlite3.connect(path)
    try:
        return con.execute(sql, args).fetchall()
    finally:
        con.close()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--app-dir", default=os.path.expanduser("~/digiverse/visa-check-bd-pr"))
    ap.add_argument("--data-dir", default="/tmp/aff-test")
    ap.add_argument("--port", type=int, default=3499)
    ap.add_argument("--log", default="")
    ap.add_argument("--keep-server", action="store_true")
    args = ap.parse_args()

    app = os.path.abspath(os.path.expanduser(args.app_dir))
    data = os.path.abspath(os.path.expanduser(args.data_dir))
    dbfile = os.path.join(data, "visachecker.db")
    base = f"http://127.0.0.1:{args.port}"

    if not os.path.exists(dbfile):
        log(f"❌ ডেটাবেস কপি নেই: {dbfile}")
        return 2
    os.makedirs(os.path.join(data, "uploads"), exist_ok=True)

    log("=" * 78)
    log("এফিলিয়েট প্রোগ্রাম — পুরো পথের পরীক্ষা (এন্ড-টু-এন্ড)")
    log(f"সময়        : {time.strftime('%Y-%m-%d %H:%M:%S')} UTC")
    log(f"অ্যাপ        : {app}")
    log(f"ডেটাবেস কপি : {dbfile}  ({os.path.getsize(dbfile)} bytes)")
    log("=" * 78)

    # --- টেস্ট ডেটাবেস কপিতে AI ও মেইল বন্ধ (প্রোডাকশনে কোনো ইমেইল/খরচ যাবে না) ---
    con = sqlite3.connect(dbfile)
    for k, v in (("ai_enabled", "0"), ("smtp_enabled", "0")):
        con.execute(
            "INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
            (k, v),
        )
    con.execute("DELETE FROM settings WHERE key='gemini_api_key'")
    # আগের পরীক্ষার বসানো হার/সীমা মুছে দিই — প্রতিবার "মালিকের হার বসানো হয়নি" অবস্থা থেকে শুরু
    con.execute("DELETE FROM settings WHERE key IN ('affiliate_rates','affiliate_min_payout')")
    con.commit()
    con.close()
    log("টেস্ট সেটআপ  : ai_enabled=0, smtp_enabled=0, gemini key সরানো (কপিতে)\n")

    env = dict(os.environ)
    env.update(
        {
            "PORT": str(args.port),
            "DATA_DIR": data,
            "NODE_ENV": "production",
            "PUBLIC_BASE_URL": base,
            "COOKIE_SECURE": "false",
            "ADMIN_EMAIL": "testadmin@example.test",
            "ADMIN_PASSWORD": "TestPass123!",
            "NODE_OPTIONS": "--max-old-space-size=500",
        }
    )
    env.pop("GEMINI_API_KEY", None)
    logf = open(os.path.join(data, "server.log"), "ab")
    proc = subprocess.Popen(
        [os.path.join(app, "node_modules/.bin/tsx"), "server.ts"],
        cwd=app,
        env=env,
        stdout=logf,
        stderr=subprocess.STDOUT,
    )
    try:
        browse = Browser(base)
        ready = False
        for _ in range(60):
            try:
                s, _b, _h = browse.json("GET", "/api/health")
                if s == 200:
                    ready = True
                    break
            except Exception:
                pass
            time.sleep(1)
        if not ready:
            log("❌ সার্ভার চালু হয়নি — ডেটা ফোল্ডারের server.log দেখুন")
            return 2
        log("সার্ভার       : চালু (লোকাল, কপি ডেটাবেসে)\n")

        stamp = str(int(time.time()))[-6:]
        buyer = Browser(base)
        admin = Browser(base)
        visitor = Browser(base)
        affjar = Browser(base)   # এফিলিয়েট নিজের ব্রাউজার থেকে আবেদন করে
        selfie = Browser(base)
        aff_user = Browser(base)

        # ============ ১) অ্যাকাউন্ট ও অ্যাডমিন ============
        log("১) অ্যাকাউন্ট ও অ্যাডমিন")
        s, b, _ = buyer.json(
            "POST", "/api/auth/signup",
            {"email": f"buyer{stamp}@example.test", "password": "BuyerPass123!", "name": "Buyer", "mobile": "01811111111"},
        )
        check("ক্রেতার অ্যাকাউন্ট তৈরি", s == 200 and b.get("user"), str(s))
        s, b, _ = admin.json(
            "POST", "/api/auth/login",
            {"email": "testadmin@example.test", "password": "TestPass123!"},
        )
        check("টেস্ট অ্যাডমিন লগইন", s == 200 and (b.get("user") or {}).get("role") == "ADMIN", str(s))

        # ============ ২) এফিলিয়েট আবেদন ============
        log("\n২) এফিলিয়েট আবেদন (অনুমোদনের আগে লিংক কাজ করবে না)")
        aff_phone = "017" + stamp + "00"   # প্রতি রানে আলাদা নম্বর (কপিতে পুরোনো সারি থাকে)
        aff_email = f"affiliate{stamp}@example.test"
        s, b, _ = affjar.json(
            "POST", "/api/affiliate/apply",
            {"name": "Rahim Uddin", "phone": aff_phone, "email": aff_email,
             "channel": "ফেসবুক পেজ (ভিসা টিপস)", "note": "e2e"},
        )
        code = (b or {}).get("code", "")
        check("আবেদন জমা ও কোড তৈরি", s == 200 and b.get("status") == "PENDING" and bool(code), f"{s} code={code}")
        rows = db_get(dbfile, "SELECT id,status,signup_cookie FROM affiliates WHERE upper(code)=?", (code.upper(),))
        aff_id = rows[0][0] if rows else ""
        check("ডেটাবেসে এফিলিয়েট রেকর্ড", bool(aff_id) and rows[0][1] == "PENDING", aff_id)

        s, _h, _r = visitor.raw("GET", f"/r/{code}")
        clicks_pending = db_get(dbfile, "SELECT COUNT(*) FROM affiliate_clicks WHERE affiliate_id=?", (aff_id,))[0][0]
        check("অননুমোদিত কোডে ক্লিক গণনা হয় না", s == 302 and clicks_pending == 0, f"status={s} clicks={clicks_pending}")

        s, b, _ = buyer.json("GET", "/api/admin/affiliates")
        check("সাধারণ ব্যবহারকারী অ্যাডমিন API পায় না (403)", s == 403, str(s))

        s, b, _ = admin.json("GET", "/api/admin/affiliates")
        listed = any(a["id"] == aff_id for a in (b.get("affiliates") or []))
        check("অ্যাডমিন তালিকায় আবেদন দেখা যায়", s == 200 and listed, str(s))

        s, b, _ = admin.json("POST", f"/api/admin/affiliates/{aff_id}/status", {"status": "APPROVED"})
        check("মালিকের অনুমোদন → APPROVED", s == 200 and b.get("affiliate", {}).get("status") == "APPROVED", str(s))

        # ============ ৩) লিংক + ৩০ দিনের কুকি ============
        log("\n৩) লিংক ক্লিক ও ৩০ দিনের কুকি")
        s, hdrs, _ = visitor.raw("GET", f"/r/{code}")
        ck = visitor.cookie("vc_ref")
        max_age = int(ck.expires - time.time()) if (ck and ck.expires) else -1
        check("রিডাইরেক্ট ৩০২ → সাইট", s == 302 and hdrs.get("Location") == "/", f"{s} → {hdrs.get('Location')}")
        check("vc_ref কুকি সেট ও ৩০ দিনের", bool(ck) and ck.value.upper() == code.upper() and max_age > 29 * 86400,
              f"value={ck.value if ck else None} age≈{max_age//86400}d")
        clicks = db_get(dbfile, "SELECT COUNT(*) FROM affiliate_clicks WHERE affiliate_id=?", (aff_id,))[0][0]
        check("ক্লিক রেকর্ড হয়েছে", clicks == 1, f"clicks={clicks}")
        ip_hashes = db_get(dbfile, "SELECT ip_hash FROM affiliate_clicks WHERE affiliate_id=?", (aff_id,))
        check("ক্লিকে পুরো IP রাখা হয়নি (শুধু হ্যাশ)", all(len(h[0] or "") == 16 for h in ip_hashes), ip_hashes[0][0] if ip_hashes else "-")

        s, hdrs, _ = visitor.raw("GET", "/r/NOSUCH99")
        clicks_bad = db_get(dbfile, "SELECT COUNT(*) FROM affiliate_clicks WHERE affiliate_id=?", (aff_id,))[0][0]
        check("ভুল কোডেও Redirect (এই এফিলিয়েটের নতুন ক্লিক নয়)",
              s == 302 and clicks_bad == clicks, f"{s} clicks={clicks_bad}")

        # ============ ৪) গেস্ট অর্ডার → TrxID → অনুমোদন ============
        log("\n৪) গেস্ট অর্ডার (কুকি থেকে এফিলিয়েট বসা) → পেমেন্ট")
        s, b, _ = visitor.json(
            "POST", "/api/docs/guest",
            {"country": "Saudi Arabia", "visaType": "Work Visa", "agencyName": "Greenland Overseas",
             "phone": "01822222222", "packageType": "REGULAR",
             "imageBase64": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="},
        )
        doc1 = (b.get("doc") or {}).get("id", "")
        check("গেস্ট অর্ডার তৈরি", s == 200 and bool(doc1), f"{s} {doc1}")
        link_row = db_get(dbfile, "SELECT affiliate_id FROM docs WHERE id=?", (doc1,))
        check("অর্ডারে affiliate_id বসেছে", bool(link_row) and link_row[0][0] == aff_id, str(link_row))

        tx1 = "TXE2E" + stamp + "A"
        s, b, _ = visitor.json("POST", f"/api/docs/guest/{doc1}/pay", {"transactionId": tx1})
        check("গেস্ট TrxID জমা", s == 200 and (b.get("doc") or {}).get("paymentStatus") == "PENDING_VERIFICATION", str(s))

        s, b, _ = admin.json("POST", f"/api/docs/{doc1}/confirm-payment", {})
        check("অ্যাডমিন পেমেন্ট অনুমোদন + ইনভয়েস", s == 200 and bool(b.get("invoiceNo")), f"{s} {b.get('invoiceNo')}")

        conv = db_get(dbfile, "SELECT id,status,commission_bdt,rule_json FROM affiliate_conversions WHERE doc_id=?", (doc1,))
        conv_id = conv[0][0] if conv else "MISSING"
        check("কমিশন রেকর্ড হয়েছে · অবস্থা = ডেলিভারির অপেক্ষায়",
              bool(conv) and conv[0][1] == "PENDING_DELIVERY", str(conv[:1]))
        try:
            rule0 = json.loads(conv[0][3] or "{}") if conv else {}
        except Exception:
            rule0 = {}
        check("হার বসানো না থাকলে কমিশন ৳০ (নিজে হার ধরা হয়নি)",
              bool(conv) and conv[0][2] == 0 and rule0.get("needsRate") is True
              and (rule0.get("commission") or {}).get("kind") == "UNSET",
              f"commission={conv[0][2] if conv else 'n/a'} rule={rule0.get('commission')}")

        # ============ ৫) ডেলিভারি → কমিশন "অপেক্ষমাণ" ============
        log("\n৫) রিপোর্ট ডেলিভারি → কমিশন অনুমোদনের অপেক্ষায়")
        s, b, _ = admin.json("POST", f"/api/docs/{doc1}/report",
                             {"score": 78, "status": "Suspicious", "riskFactors": ["লাইসেন্স সন্দেহজনক"],
                              "findings": "e2e টেস্ট রিপোর্ট", "officerName": "Test Officer"})
        check("রিপোর্ট সেভ", s == 200, str(s))
        s, b, _ = admin.json("POST", f"/api/docs/{doc1}/publish", {})
        conv = db_get(dbfile, "SELECT id,status,commission_bdt FROM affiliate_conversions WHERE doc_id=?", (doc1,))
        conv_id = conv[0][0] if conv else "MISSING"
        check("ডেলিভারির পর অবস্থা = অনুমোদনের অপেক্ষায়",
              s == 200 and bool(conv) and conv[0][1] == "PENDING", f"{s} {conv[0][1] if conv else 'n/a'}")

        s, b, _ = admin.json("POST", f"/api/admin/affiliates/conversions/{conv_id}/approve", {})
        check("হার না থাকলে অনুমোদন আটকায় (নিজে হার ধরা হয়নি)",
              s == 400 and "হার" in (b.get("error") or ""), f"{s} {(b.get('error') or '')[:60]}")

        # ============ ৬) মালিকের হার বসানো (পরীক্ষার সংখ্যা) ============
        log("\n৬) কমিশনের হার — শুধু মালিকের সেটিং (পরীক্ষায় বসানো সংখ্যা মালিকের সিদ্ধান্ত নয়)")
        s, b, _ = admin.json("POST", "/api/admin/affiliates/rates", {"percent": {"REGULAR": 20}})
        check("হার সংরক্ষণ (percent)", s == 200 and b.get("ratesConfigured") is True, str(s))
        s, b, _ = admin.json("POST", "/api/admin/affiliates/recompute", {})
        check("শূন্য-কমিশনে হার প্রয়োগ", s == 200 and b.get("updated") == 1, f"updated={b.get('updated')}")
        conv = db_get(dbfile, "SELECT commission_bdt,rule_json FROM affiliate_conversions WHERE doc_id=?", (doc1,))
        # ৳৫০০ অর্ডারে ২০% = ১০০ (পরীক্ষার সংখ্যা, শুধু গণিত যাচাই)
        check("কমিশনের অঙ্ক ঠিক (৫০০ × ২০% = ১০০)", bool(conv) and conv[0][0] == 100, f"commission={conv[0][0] if conv else 'n/a'}")
        s, b, _ = admin.json("POST", f"/api/admin/affiliates/conversions/{conv_id}/approve", {})
        check("মালিকের অনুমোদন → APPROVED", s == 200 and (b.get("conversion") or {}).get("status") == "APPROVED", str(s))

        # ============ ৭) এফিলিয়েটের নিজের পেজ ============
        log("\n৭) এফিলিয়েটের নিজের পেজ (শুধু সংখ্যা)")
        s, b, _ = aff_user.json("POST", "/api/auth/signup",
                                {"email": aff_email, "password": "AffPass123!", "name": "Rahim"})
        check("এফিলিয়েট ইমেইলে অ্যাকাউন্ট ⟷ রেকর্ড যুক্ত", s == 200, str(s))
        s, b, _ = aff_user.json("GET", "/api/affiliate/me")
        dash = b or {}
        check("প্যানেলে নিজের কোড ও লিংক", dash.get("link") == f"/r/{code}", str(dash.get("link")))
        check("ক্লিক সংখ্যা দেখা যায়", (dash.get("clicks") or {}).get("total") == 1, str(dash.get("clicks")))
        check("অর্ডার ও অনুমোদিত আয় দেখা যায়",
              (dash.get("orders") or {}).get("approved") == 1 and (dash.get("earnings") or {}).get("approvedAvailable") == 100,
              str(dash.get("earnings")))
        cust_leak = json.dumps(dash).lower()
        leak_hits = [k for k in ("01822222222", "buyer" + stamp, "contact_phone") if k in cust_leak]
        check("গ্রাহকের ব্যক্তিগত তথ্য এফিলিয়েট পায় না", not leak_hits, str(leak_hits))

        # ============ ৮) উইথড্র ও পরিশোধ ============
        log("\n৮) টাকা তোলা (সর্বনিম্ন সীমা) ও মালিকের পরিশোধ")
        s, b, _ = aff_user.json("POST", "/api/affiliate/request-payout", {"method": "BIKASH", "accountNo": "01711223344"})
        check("সর্বনিম্ন ৳১,০০০-এর কম থাকলে অনুরোধ আটকায়",
              s == 400 and ("1000" in (b.get("error") or "") or "১০০০" in (b.get("error") or "")),
              f"{s} {(b.get('error') or '')[:70]}")
        s, b, _ = admin.json("POST", "/api/admin/affiliates/rates", {"minPayout": 100})
        check("মালিকের সেটিং থেকে সর্বনিম্ন সীমা বদলায়", s == 200 and b.get("minPayout") == 100, str(b.get("minPayout")))
        s, b, _ = aff_user.json("POST", "/api/affiliate/request-payout", {"method": "BIKASH", "accountNo": "01711223344"})
        payout_id = (b.get("payout") or {}).get("id", "")
        check("উইথড্র অনুরোধ জমা (REQUESTED)", s == 200 and (b.get("payout") or {}).get("amount") == 100, f"{s} {payout_id}")
        s, b, _ = admin.json("POST", f"/api/admin/affiliates/payouts/{payout_id}/paid", {"trxId": "BKASTEST" + stamp})
        check("মালিক 'টাকা পাঠানো হয়েছে' দিলেন", s == 200 and (b.get("payout") or {}).get("status") == "PAID", str(s))
        conv = db_get(dbfile, "SELECT status,payout_id FROM affiliate_conversions WHERE doc_id=?", (doc1,))
        check("কমিশন অবস্থা PAID + পরিশোধে যুক্ত", bool(conv) and conv[0][0] == "PAID" and conv[0][1] == payout_id, str(conv))
        s, b, _ = aff_user.json("GET", "/api/affiliate/me")
        check("প্যানেলে পরিশোধিত আয় দেখায়",
              (b.get("earnings") or {}).get("paidTotal") == 100 and (b.get("earnings") or {}).get("approvedAvailable") == 0,
              str(b.get("earnings")))
        s, b, _ = admin.json("POST", "/api/admin/affiliates/rates", {"percent": {"REGULAR": 20}, "minPayout": 1000})
        check("সর্বনিম্ন সীমা আবার মালিকের মূল মানে", s == 200 and b.get("minPayout") == 1000, str(b.get("minPayout")))

        # ============ ৯) প্রতারণার নিয়ম ============
        log("\n৯) প্রতারণা-প্রতিরোধের নিয়ম")
        # (ক) এক অর্ডারে একবারই
        admin.json("POST", f"/api/docs/{doc1}/confirm-payment", {})
        again = db_get(dbfile, "SELECT COUNT(*) FROM affiliate_conversions WHERE doc_id=?", (doc1,))[0][0]
        check("এক অর্ডারে একবারই কমিশন (দুইবার অনুমোদনে নতুন সারি হয়নি)", again == 1, f"rows={again}")

        # (খ) নিজের রেফারেল — একই ফোন
        phone_jar = Browser(base)
        phone_jar.raw("GET", f"/r/{code}")
        s, b, _ = phone_jar.json(
            "POST", "/api/docs/guest",
            {"country": "UAE", "visaType": "Tourist", "agencyName": "", "phone": aff_phone,
             "packageType": "REGULAR",
             "imageBase64": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="},
        )
        doc2 = (b.get("doc") or {}).get("id", "")
        phone_jar.json("POST", f"/api/docs/guest/{doc2}/pay", {"transactionId": "TXE2E" + stamp + "B"})
        admin.json("POST", f"/api/docs/{doc2}/confirm-payment", {})
        c2 = db_get(dbfile, "SELECT status,reason FROM affiliate_conversions WHERE doc_id=?", (doc2,))
        check("নিজের ফোনে করা অর্ডারে কমিশন বাতিল", bool(c2) and c2[0][0] == "BLOCKED", str(c2))

        # (গ) একই TrxID দুই অর্ডারে
        dup_jar = Browser(base)
        dup_jar.raw("GET", f"/r/{code}")
        s, b, _ = dup_jar.json(
            "POST", "/api/docs/guest",
            {"country": "Qatar", "visaType": "Work Visa", "agencyName": "", "phone": "01833333333",
             "packageType": "REGULAR",
             "imageBase64": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="},
        )
        doc3 = (b.get("doc") or {}).get("id", "")
        con = sqlite3.connect(dbfile)
        con.execute("UPDATE docs SET transaction_id=? WHERE id=?", (tx1, doc3))
        con.commit()
        con.close()
        admin.json("POST", f"/api/docs/{doc3}/confirm-payment", {})
        c3 = db_get(dbfile, "SELECT status,reason FROM affiliate_conversions WHERE doc_id=?", (doc3,))
        check("একই TrxID দুই অর্ডারে → কমিশন বাতিল", bool(c3) and c3[0][0] == "BLOCKED", str(c3))

        # (ঘ) নিজের ব্রাউজার (একই কুকি থেকে আবেদন ও কেনা)
        s, b, _ = selfie.json("POST", "/api/auth/signup",
                              {"email": f"selfie{stamp}@example.test", "password": "SelfPass123!", "name": "Selfie"})
        s, b, _ = selfie.json("POST", "/api/affiliate/apply",
                              {"name": "Selfie Test", "phone": "018" + stamp + "11",
                               "email": f"selfie{stamp}@example.test", "channel": "নিজের টেস্ট"})
        code2 = (b or {}).get("code", "")
        rows2 = db_get(dbfile, "SELECT id FROM affiliates WHERE upper(code)=?", (code2.upper(),))
        aff2 = rows2[0][0] if rows2 else ""
        admin.json("POST", f"/api/admin/affiliates/{aff2}/status", {"status": "APPROVED"})
        selfie.raw("GET", f"/r/{code2}")
        s, b, _ = selfie.json(
            "POST", "/api/docs",
            {"country": "Malaysia", "visaType": "Work Visa", "agencyName": "", "packageType": "REGULAR",
             "imageBase64": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="},
        )
        doc4 = (b.get("doc") or {}).get("id", "")
        row4 = db_get(dbfile, "SELECT affiliate_id FROM docs WHERE id=?", (doc4,)) if doc4 else []
        check("একই ব্রাউজার থেকে আবেদন করে কিনলে এফিলিয়েট বসে না", s == 200 and bool(row4) and row4[0][0] is None,
              f"{s} affiliate_id={row4[0][0] if row4 else 'n/a'}")

        # ============ ১০) শেষ অবস্থা ============
        log("\n১০) শেষ অবস্থা (ডেটাবেস কপি)")
        for label, sql in (
            ("এফিলিয়েট", "SELECT COUNT(*) FROM affiliates"),
            ("ক্লিক", "SELECT COUNT(*) FROM affiliate_clicks"),
            ("কমিশন সারি", "SELECT COUNT(*) FROM affiliate_conversions"),
            ("পরিশোধ", "SELECT COUNT(*) FROM affiliate_payouts"),
        ):
            log(f"   {label}: {db_get(dbfile, sql)[0][0]}")
        by_status = db_get(dbfile, "SELECT status, COUNT(*) FROM affiliate_conversions GROUP BY status")
        log(f"   কমিশনের অবস্থা: {by_status}")
    finally:
        if not args.keep_server:
            proc.terminate()
            try:
                proc.wait(timeout=15)
            except Exception:
                proc.kill()
            logf.close()

    passed = sum(1 for _, ok, _ in RESULTS if ok)
    total = len(RESULTS)
    log("\n" + "=" * 78)
    log(f"ফলাফল: {passed}/{total} পরীক্ষা পাস" + ("  ✅ সব পাস" if passed == total else "  ❌ কিছু ব্যর্থ"))
    for name, ok, detail in RESULTS:
        if not ok:
            log(f"   ❌ {name} — {detail}")
    log("=" * 78)

    if args.log:
        os.makedirs(os.path.dirname(os.path.abspath(os.path.expanduser(args.log))), exist_ok=True)
        with open(os.path.expanduser(args.log), "w", encoding="utf-8") as f:
            f.write("\n".join(LOG_LINES) + "\n")
    return 0 if passed == total else 1


if __name__ == "__main__":
    sys.exit(main())
