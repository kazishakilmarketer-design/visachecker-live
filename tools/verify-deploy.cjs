#!/usr/bin/env node
/**
 * VisaChecker BD — deploy-এর পরে acceptance test (এক কমান্ডে).
 *
 *   node tools/verify-deploy.cjs https://visacheckerbd.com
 *   node tools/verify-deploy.cjs http://127.0.0.1:3231        # deploy-পূর্ব লোকাল যাচাই
 *
 * কী যাচাই হয় — প্রতিটি প্রি-রেন্ডারড রুটে:
 *   1. HTTP 200
 *   2. নিজের <title> আছে, খালি নয়, এবং হোমপেজের টাইটেল নয় (সব রুটে টাইটেল আলাদা)
 *   3. <h1> ঠিক ১টি (প্রি-রেন্ডার ঠিকমতো #root-এ বসেছে কি না)
 *   4. <h2> >= ৫ (নিবন্ধের লেখা সত্যিই HTML-এ আছে)
 *   5. FAQPage JSON-LD পার্স হয় (আর্টিকেল রুটে বাধ্যতামূলক)
 *   6. HTML-এ ৳ অঙ্ক শুধু ৫০০ / ১৫০০ / ৩০০০ — অন্য কোনো ৳ সংখ্যা থাকলে FAIL
 *      (দাম বদলে গেলে এই টেস্ট ধরা পড়বে; সহজে মুছবেন না)
 *   7. ফোন: শুধু 01738-239846 অনুমোদিত। অন্য BD মোবাইল (01XXXXXXXXX, +880/
 *      +৮৮০, বাংলা অঙ্ক, ড্যাশ/স্পেস যেভাবেই হোক) → FAIL
 *   8. /licence-check-এ অন্তত ১টি <input> (ফ্রি চেক টুল আসলে পাতা আছে)
 *   9. ভুয়া URL → 404. ২০০ ফিরলে FAIL (soft-404 — Google-এ আবর্জনা ইনডেক্স হয়)
 *  10. /sitemap.xml-এ প্রতিটি রুটের <loc> আছে
 *
 * আউটপুট: প্রতি রুটে চেক-কলামসহ টেবিল, শেষে মোট PASS/FAIL, exit code
 * (সব পাস = 0, কোনো FAIL = 1)। শুধু Node stdlib — কোনো npm dependency নেই।
 */

'use strict';

const ROUTES = [
  // path, বাংলা নাম, FAQPage স্কিমা বাধ্যতামূলক কি না, h2-এর ন্যূনতম সংখ্যা (টুল পাতা আলাদা)
  ['/licence-check', 'লাইসেন্স যাচাই (ফ্রি টুল)', false, null],
  ['/notary-fee', 'নোটারি ফি', true, 5],
  ['/agency-verify', 'এজেন্সি যাচাই', true, 5],
  ['/dalal-chenar-upay', 'দালাল চেনার উপায়', true, 5],
  ['/visa-reject-hole-ki-korben', 'ভিসা রিজেক্ট', true, 5],
  ['/e-apostille-kivabe-korben', 'e-অ্যাপোস্টাইল', true, 5],
  ['/same-person-affidavit', 'একই ব্যক্তি হলফনামা', true, 5],
  ['/education-certificate-attestation', 'শিক্ষা সনদ সত্যায়ন', true, 5],
  ['/saudi-work-visa-documents', 'সৌদি ভিসার কাগজ', true, 5],
  ['/police-clearance-certificate', 'পুলিশ ক্লিয়ারেন্স', true, 5],
  ['/power-of-attorney', 'পাওয়ার অব অ্যাটর্নি', true, 5],
  ['/italy-student-visa-documents', 'ইতালি স্টুডেন্ট ভিসা', true, 5],
  ['/birth-certificate-correction', 'জন্মনিবন্ধন সংশোধন', true, 5],
  ['/certified-translation', 'সার্টিফায়েড অনুবাদ', true, 5],
  ['/bmet-registration-manpower-clearance', 'BMET / ম্যানপাওয়ার', true, 5],
  ['/experience-certificate', 'অভিজ্ঞতার সনদ', true, 5],
];

const FAKE_ROUTE = '/zzz-does-not-exist-123';
const ALLOWED_FEES = new Set([500, 1500, 3000]);
const ALLOWED_PHONE = '01738239846'; // 01738-239846 — সাইটে অনুমোদিত একমাত্র নম্বর
const TIMEOUT_MS = 20000;

/* ---------------- ছোট হেল্পার ---------------- */

const bnToEn = (s) => String(s).replace(/[০-৯]/g, (c) => String('০১২৩৪৫৬৭৮৯'.indexOf(c)));

const normDigits = (s) => bnToEn(s);

const textOf = (html) =>
  html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ');

const decodeEntities = (s) =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .trim();

function countTag(html, tag) {
  const m = html.match(new RegExp('<' + tag + '\\b', 'gi'));
  return m ? m.length : 0;
}

function extractTitle(html) {
  const m = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  return m ? decodeEntities(m[1]) : '';
}

function ldJsonBlocks(html) {
  const out = [];
  const re = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html))) out.push(m[1]);
  return out;
}

/* HTML-এ যত ৳ অঙ্ক আছে — বাংলা ও ইংরেজি অঙ্ক দুটোই, কমা বাদ দিয়ে */
function feeAmounts(html) {
  const found = [];
  const re = /৳\s*([0-9০-৯][0-9০-৯,\u00a0 ]*)/g;
  let m;
  while ((m = re.exec(html))) {
    const raw = m[1].replace(/[,\u00a0 ]/g, '');
    if (!raw) continue;
    found.push({ raw: m[0].trim(), value: Number(bnToEn(raw)) });
  }
  return found;
}

/* সব ফোন-সদৃশ অংশ; ড্যাশ/স্পেস সরিয়ে BD মোবাইল প্যাটার্নে মেলানো হয়।
   সাবধানতা: "BDGS-1732785954" জাতীয় সরকারি সেবা-আইডি ফোন নয় — তাই অক্ষর বা
   ড্যাশের ঠিক পরে শুরু হওয়া অঙ্ক-সিরিজ বাদ দেওয়া হয় (lookbehind), আর
   লম্বা অঙ্ক-সিরিজের ভেতরের অংশও বাদ ((?!\d))। */
function phoneMatches(html) {
  const txt = normDigits(textOf(html)).replace(/(\d)[\s\u00a0\-–—]+(?=\d)/g, '$1');
  const re = /(?<![\p{L}\p{N}_\-])(?:\+?88)?0?1[3-9]\d{8}(?!\d)/gu;
  const found = [];
  let m;
  while ((m = re.exec(txt))) {
    let n = m[0].replace(/^\+?88/, '');
    if (!n.startsWith('0')) n = '0' + n;
    found.push({ raw: m[0], norm: n });
  }
  return found;
}

async function get(url) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: ac.signal,
      redirect: 'manual',
      headers: { 'user-agent': 'VisaCheckerDeployAcceptance/1.0 (+acceptance test)' },
    });
    const body = await res.text();
    return { status: res.status, body };
  } finally {
    clearTimeout(t);
  }
}

/* ---------------- এক রুটের যাচাই ---------------- */

async function checkRoute(base, path, label, faqRequired, minH2, homeTitle) {
  const res = { path, label, checks: {}, fails: [], notes: [] };
  const mark = (key, ok, detail) => {
    res.checks[key] = ok === null ? 'skip' : ok ? 'pass' : 'fail';
    if (ok === false) res.fails.push(`${key}: ${detail}`);
    if (ok === null && detail) res.notes.push(`${key}: ${detail}`);
  };

  let r;
  try {
    r = await get(base + path);
  } catch (e) {
    mark('status', false, `রিকোয়েস্ট ব্যর্থ — ${e.message}`);
    return res;
  }

  const html = r.body;

  // ১. HTTP 200
  mark('status', r.status === 200, `HTTP ${r.status}`);

  // ২. নিজের টাইটেল
  const title = extractTitle(html);
  const titleOk = !!title && title !== homeTitle;
  mark(
    'title',
    titleOk,
    title ? `টাইটেল বাড়ির মতোই: "${title.slice(0, 60)}"` : 'টাইটেল নেই'
  );
  res.title = title;

  // ৩. h1 ঠিক ১টি
  const h1 = countTag(html, 'h1');
  mark('h1=1', h1 === 1, `h1 সংখ্যা ${h1}`);

  // ৪. h2 >= ৫ (আর্টিকেল রুটে; টুল পাতায় শুধু সংখ্যাটা দেখানো হয়)
  const h2 = countTag(html, 'h2');
  if (minH2 === null) mark('h2>=5', null, `টুল পাতা — h2 ${h2}টি (আর্টিকেল নয়)`);
  else mark('h2>=5', h2 >= minH2, `h2 সংখ্যা ${h2} (< ${minH2})`);

  // ৫. JSON-LD পার্স + (আর্টিকেলে) FAQPage
  const blocks = ldJsonBlocks(html);
  let parsedAny = false;
  let faqCount = 0;
  let parseErr = '';
  for (const b of blocks) {
    try {
      const j = JSON.parse(b);
      parsedAny = true;
      const arr = Array.isArray(j) ? j : [j];
      for (const o of arr) {
        if (o && o['@type'] === 'FAQPage') {
          const q = o.mainEntity;
          if (Array.isArray(q) && q.length > 0) faqCount++;
        }
      }
    } catch (e) {
      parseErr = e.message;
    }
  }
  if (faqRequired) {
    mark('faq-jsonld', faqCount > 0, parseErr ? `পার্স হয়নি: ${parseErr}` : 'FAQPage স্কিমা নেই');
  } else if (!blocks.length) {
    mark('faq-jsonld', null, 'এই পাতায় ld+json নেই (টুল পাতা)');
  } else {
    mark('faq-jsonld', parsedAny, parseErr ? `পার্স হয়নি: ${parseErr}` : 'FAQPage নেই (টুল পাতা — ঐচ্ছিক)');
  }

  // ৬. ৳ অঙ্ক কেবল ৫০০/১৫০০/৩০০০
  const fees = feeAmounts(html);
  const badFees = [...new Set(fees.filter((f) => !ALLOWED_FEES.has(f.value)).map((f) => f.raw))];
  mark(
    '৳-only',
    badFees.length === 0,
    `অননুমোদিত অঙ্ক: ${badFees.join(', ')}`
  );

  // ৭. ফোন নম্বর কেবল 01738-239846
  const phones = phoneMatches(html);
  const badPhones = [...new Set(phones.filter((p) => p.norm !== ALLOWED_PHONE).map((p) => p.raw))];
  mark(
    'phone',
    badPhones.length === 0,
    `অননুমোদিত নম্বর: ${badPhones.join(', ')}`
  );

  // ৮. /licence-check-এ ফর্ম
  if (path === '/licence-check') {
    const inputs = countTag(html, 'input');
    mark('input>=1', inputs >= 1, `input সংখ্যা ${inputs}`);
  }

  return res;
}

/* ---------------- ডিটেক্টরের নিজের পরীক্ষা (--self-test) ----------------
   স্ক্রিপ্ট "সব PASS" দেখালে সেটা কি সত্যিই যাচাই, না কি চেকগুলো কিছুই ধরছে না?
   নিচের ফিক্সচারগুলো ইচ্ছাকৃতভাবে ভাঙা — প্রতিটিতে FAIL ধরা পড়লেই চেক কাজ করছে। */

function selfTest() {
  const A = ALLOWED_PHONE;
  const cases = [
    // [নাম, ইনপুট HTML, ফোন-চেক ব্যর্থ হবে কি না, ৳-চেক ব্যর্থ হবে কি না]
    ['অনুমোদিত নম্বর (বাংলা+ড্যাশ)', `<p>যোগাযোগ: ০১৭৩৮-২৩৯৮৪৬</p>`, false, false],
    ['অনুমোদিত নম্বর (ইংরেজি)', `<p>Call 01738-239846</p>`, false, false],
    ['+880 ভ্যারিয়েন্ট', `<p>+880 1738-239846</p>`, false, false],
    ['অন্য মোবাইল (ইংরেজি)', `<p>01712-345678</p>`, true, false],
    ['অন্য মোবাইল (বাংলা অঙ্ক)', `<p>০১৮১২ ৩৪৫৬৭৮</p>`, true, false],
    ['+৮৮০ + বাংলা অঙ্ক', `<p>+৮৮০ ১৯১২-৩৪৫৬৭৮</p>`, true, false],
    ['স্কোরের ভেতরে লুকানো নম্বর', `<p>প্যাকেজ ৫, নম্বর 01399998888 ব্যবহার করুন</p>`, true, false],
    ['সরকারি সেবা আইডি (ফোন নয়)', `<p>mygov.bd/services?id=BDGS-1732785954</p>`, false, false],
    ['অনুমোদিত দাম', `<p>৳৫০০ · ৳১,৫০০ · ৳৩,০০০</p>`, false, false],
    ['নতুন দাম ঢুকে গেছে', `<p>৳৫০০ এবং ৳২,৫০০</p>`, false, true],
    ['ইংরেজি অঙ্কে দাম', `<p>মাত্র ৳ 800</p>`, false, true],
  ];
  let bad = 0;
  console.log('ডিটেক্টর self-test (ইচ্ছাকৃত ভাঙা ফিক্সচার ধরা পড়ছে কি না)');
  for (const [name, html, phoneShouldFail, feeShouldFail] of cases) {
    const phones = phoneMatches(html);
    const badPhones = phones.filter((p) => p.norm !== A);
    const badFees = feeAmounts(html).filter((f) => !ALLOWED_FEES.has(f.value));
    const phoneCaught = badPhones.length > 0;
    const feeCaught = badFees.length > 0;
    const ok = phoneCaught === phoneShouldFail && feeCaught === feeShouldFail;
    if (!ok) bad++;
    console.log(
      `  ${ok ? 'PASS' : 'FAIL'}  ${name}` +
        ` — ফোন ${phoneCaught ? 'ধরা পড়েছে' : 'পরিষ্কার'} (প্রত্যাশিত: ` +
        `${phoneShouldFail ? 'ধরা' : 'পরিষ্কার'}), ৳ ${feeCaught ? 'ধরা পড়েছে' : 'পরিষ্কার'} ` +
        `(প্রত্যাশিত: ${feeShouldFail ? 'ধরা' : 'পরিষ্কার'})`
    );
  }
  console.log(bad === 0 ? '\n✅ ডিটেক্টর ঠিক কাজ করছে' : `\n❌ ${bad}টি ফিক্সচারে ভুল ফল`);
  process.exit(bad === 0 ? 0 : 1);
}

/* ---------------- মূল প্রবাহ ---------------- */

async function main() {
  const arg = process.argv[2];
  if (arg === '--self-test') return selfTest();
  if (!arg) {
    console.error('ব্যবহার: node tools/verify-deploy.cjs <base-url>');
    console.error('উদাহরণ: node tools/verify-deploy.cjs https://visacheckerbd.com');
    process.exit(2);
  }
  const base = arg.replace(/\/+$/, '');

  console.log(`VisaChecker BD — deploy acceptance test`);
  console.log(`লক্ষ্য     : ${base}`);
  console.log(`রুট সংখ্যা  : ${ROUTES.length} (প্রি-রেন্ডারড)`);
  console.log(`সময়        : ${new Date().toISOString()}`);
  console.log('');

  let homeTitle = '';
  try {
    const home = await get(base + '/');
    homeTitle = extractTitle(home.body);
    console.log(`হোমপেজ     : HTTP ${home.status}, টাইটেল "${homeTitle.slice(0, 70)}"`);
  } catch (e) {
    console.log(`হোমপেজ     : রিকোয়েস্ট ব্যর্থ — ${e.message}`);
  }
  console.log('');

  const results = [];
  for (const [path, label, faqReq, minH2] of ROUTES) {
    results.push(await checkRoute(base, path, label, faqReq, minH2, homeTitle));
  }

  // টাইটেল সব রুটে আলাদা কি না (একই টাইটেল = রুটগুলো আসলে একই পাতা)
  const titles = new Map();
  for (const r of results) if (r.title) titles.set(r.title, [...(titles.get(r.title) || []), r.path]);
  const dupTitles = [...titles.values()].filter((v) => v.length > 1);

  // ভুয়া URL → 404
  let softFail = '';
  try {
    const fake = await get(base + FAKE_ROUTE);
    if (fake.status === 200) softFail = `HTTP 200 (soft-404)`;
    else if (fake.status !== 404) softFail = `HTTP ${fake.status} (404 প্রত্যাশিত)`;
  } catch (e) {
    softFail = `রিকোয়েস্ট ব্যর্থ — ${e.message}`;
  }

  // sitemap
  let sitemapOk = true;
  let sitemapMissing = [];
  let sitemapNote = '';
  try {
    const sm = await get(base + '/sitemap.xml');
    if (sm.status !== 200) {
      sitemapOk = false;
      sitemapNote = `HTTP ${sm.status}`;
    } else {
      const locs = new Set(
        [...sm.body.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) =>
          m[1].replace(/^https?:\/\/[^/]+/i, '').replace(/\/+$/, '') || '/'
        )
      );
      sitemapMissing = ROUTES.map(([p]) => p).filter((p) => !locs.has(p));
      sitemapOk = sitemapMissing.length === 0;
    }
  } catch (e) {
    sitemapOk = false;
    sitemapNote = `রিকোয়েস্ট ব্যর্থ — ${e.message}`;
  }

  /* ---- টেবিল ---- */
  const cols = ['status', 'title', 'h1=1', 'h2>=5', 'faq-jsonld', '৳-only', 'phone', 'input>=1'];
  const pad = (s, n) => {
    s = String(s);
    // বাংলা অক্ষরের প্রস্থ আলাদা — মোটামুটি হিসাব
    let w = 0;
    for (const ch of s) w += /[\u0980-\u09FF]/.test(ch) ? 2 : 1;
    return s + ' '.repeat(Math.max(0, n - w));
  };
  const header =
    pad('রুট', 44) + pad('ফলাফল', 12) + cols.map((c) => pad(c, Math.max(12, c.length + 2))).join('');
  console.log(header);
  console.log('-'.repeat(header.length));

  let pass = 0;
  let fail = 0;
  for (const r of results) {
    const routeFails = [...r.fails];
    if (r.checks.title === 'pass' && dupTitles.some((v) => v.includes(r.path) && v.length > 1)) {
      routeFails.push('title: অন্য রুটের সঙ্গে হুবহু একই টাইটেল');
    }
    const ok = routeFails.length === 0;
    if (ok) pass++;
    else fail++;
    const cells = cols.map((c) => {
      const v = r.checks[c];
      return pad(v === undefined ? '·' : v === 'skip' ? 'n/a' : v === 'pass' ? 'PASS' : 'FAIL', Math.max(12, c.length + 2));
    });
    console.log(pad(r.path, 44) + pad(ok ? 'PASS' : 'FAIL', 12) + cells.join(''));
    for (const f of routeFails) console.log('      ↳ ' + f);
  }

  console.log('');
  console.log('সাইট-ব্যাপী চেক');
  console.log(`  ${sitemapOk ? 'PASS' : 'FAIL'}  sitemap.xml — ${ROUTES.length}টি রুটের loc` +
    (sitemapOk ? '' : ` — অনুপস্থিত: ${sitemapMissing.join(', ') || sitemapNote}`));
  console.log(`  ${softFail ? 'FAIL' : 'PASS'}  ভুয়া URL ${FAKE_ROUTE} → 404${softFail ? ' — ' + softFail : ''}`);
  if (dupTitles.length) {
    for (const d of dupTitles) console.log(`  FAIL  একই টাইটেল: ${d.join(' ≈ ')}`);
  }

  console.log('');
  console.log(`মোট: ${results.length} রুট | PASS ${pass} | FAIL ${fail} | ` +
    `সাইট-ব্যাপী ${sitemapOk && !softFail && !dupTitles.length ? 'PASS' : 'FAIL'}`);

  const allOk = fail === 0 && sitemapOk && !softFail && dupTitles.length === 0;
  console.log(allOk ? '✅ সব acceptance চেক পাস — deploy ঠিক আছে' : '❌ কিছু চেক ব্যর্থ — উপরের FAIL লাইন দেখুন');
  process.exit(allOk ? 0 : 1);
}

main().catch((e) => {
  console.error('স্ক্রিপ্ট নিজেই ব্যর্থ:', e && e.stack ? e.stack : e);
  process.exit(2);
});
