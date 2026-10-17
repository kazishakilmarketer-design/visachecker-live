import React from 'react';
import { ShieldCheck, FileSearch, BookOpenCheck, Phone, ArrowRight, CheckCircle2, AlertTriangle } from 'lucide-react';

/* ============================================================================
   সিরিয়াস (SEO এজেন্ট) — সাইটের আলাদা আলাদা ঠিকানা (আসল URL) সহ পেজ
   উদ্দেশ্য: Google/Bing-এ আলাদা কীওয়ার্ডে র‍্যাংক করা। প্রতিটি পেজের
   নিজের ঠিকানা আছে (হ্যাশ নয়), সার্ভারেও এর title/description বসানো হয়।
   ========================================================================== */

export type SeoRoute =
  | '/countries'
  | `/country/${string}`
  | '/licence-check'
  | '/visa-document-check'
  | '/government-licence-directory'
  | '/packages'
  | '/how-it-works'
  | '/faq'
  | '/contact';

export const SEO_PAGES: { path: SeoRoute; label: string }[] = [
  { path: '/countries', label: 'দেশভিত্তিক গাইড' },
  { path: '/licence-check', label: 'লাইসেন্স যাচাই (ফ্রি)' },
  { path: '/visa-document-check', label: 'ভিসা নথিপত্র যাচাই' },
  { path: '/government-licence-directory', label: 'সরকারি লাইসেন্স ডিরেক্টরি' },
  { path: '/packages', label: 'প্যাকেজ ও মূল্য' },
  { path: '/how-it-works', label: 'কীভাবে কাজ করে' },
  { path: '/faq', label: 'প্রশ্ন-উত্তর' },
  { path: '/contact', label: 'যোগাযোগ' },
];

type Info = {
  packages?: any[];
  contact?: { phone?: string; whatsapp?: string; address?: string };
  paymentNumber?: string;
  licences?: { total?: number; active?: number; notActive?: number };
};

const bn = (n: any) => String(n ?? '').replace(/[0-9]/g, (x) => '০১২৩৪৫৬৭৮৯'[+x]);
const card = 'bg-white/5 border border-white/10 rounded-2xl p-5';
const h2c = 'text-lg md:text-xl font-black text-white mt-8 mb-3';
const pc = 'text-slate-300 leading-relaxed text-[15px] mb-3';

const CTA: React.FC<{ go: (p: string) => void; text: string; to?: string }> = ({ go, text, to = '/' }) => (
  <button
    onClick={() => go(to)}
    className="mt-4 inline-flex items-center gap-2 bg-amber-500 hover:bg-amber-400 text-slate-900 font-black px-6 py-3 rounded-xl transition-all"
  >
    {text} <ArrowRight className="w-4 h-4" />
  </button>
);

export const SeoFooter: React.FC<{ go: (p: string) => void }> = ({ go }) => (
  <footer className="mt-14 border-t border-white/10 pt-6">
    <p className="text-[11px] font-black text-slate-500 uppercase tracking-widest mb-3">আমাদের সেবা</p>
    <div className="flex flex-wrap gap-x-5 gap-y-2">
      {/* আসল <a href> — সার্চ ইঞ্জিন এই লিংকগুলো পড়তে পারে */}
      {SEO_PAGES.map((p) => (
        <a
          key={p.path}
          href={p.path}
          onClick={(e) => { e.preventDefault(); go(p.path); }}
          className="text-[13px] font-bold text-amber-400 hover:text-amber-300 hover:underline"
        >
          {p.label}
        </a>
      ))}
      <a href="/" onClick={(e) => { e.preventDefault(); go('/'); }} className="text-[13px] font-bold text-slate-400 hover:text-white">
        হোম
      </a>
    </div>
    <p className="text-[11px] text-slate-500 mt-4 leading-relaxed">
      VisaChecker BD — DIGIVERSE INTERNATIONAL · সরকারি প্রকাশ্য তথ্য ব্যবহার করে এজেন্সির লাইসেন্স যাচাই ও ভিসা/নথিপত্র অডিট।
      আমরা দূতাবাস বা সরকারি সংস্থা নই; আমাদের রিপোর্ট একটি বিশেষজ্ঞ মতামত, চূড়ান্ত সত্যায়ন নয়।
    </p>
  </footer>
);

export const SeoPage: React.FC<{ route: SeoRoute; info: Info; go: (p: string) => void }> = ({ route, info, go }) => {
  const L = info.licences || {};
  const contact = info.contact || {};
  const wa = String(contact.whatsapp || '').replace(/[^0-9]/g, '');

  const wrap = (title: string, sub: string, body: React.ReactNode) => (
    <div className="max-w-3xl mx-auto px-5 md:px-8 py-14">
      <h1 className="text-2xl md:text-4xl font-black text-white leading-snug mb-3">{title}</h1>
      <p className="text-amber-400/90 font-bold mb-6">{sub}</p>
      {body}
      <SeoFooter go={go} />
    </div>
  );

  if (route === '/licence-check') {
    return wrap(
      'ট্রাভেল ও রিক্রুটিং এজেন্সির লাইসেন্স যাচাই — সরকারি আরএল নাম্বার দিয়ে, ফ্রি',
      '৩০ সেকেন্ডে জেনে নিন — এজেন্সির অনুমোদন আসল, নাকি ভুয়া',
      <>
        <p className={pc}>
          বিদেশে কাজ বা ভ্রমণের জন্য টাকা দেওয়ার আগে সবচেয়ে জরুরি প্রশ্নটি হলো — <b>এই এজেন্সির সরকারি অনুমোদন (লাইসেন্স) আছে কি?</b>{' '}
          অনেক প্রতিষ্ঠান নিজেদের "সরকারি অনুমোদিত" বলে দাবি করে, অথচ তাদের আরএল (Recruiting Licence) নেই, কিংবা মেয়াদ শেষ হয়ে গেছে।
          অনেক সময় লাইসেন্স থাকলেও সেটি বাতিল বা স্থগিত করা হয়েছে।
        </p>
        <p className={pc}>
          আমাদের ফ্রি টুলে সরকারি আরএল নাম্বার বা এজেন্সির নাম লিখে সঙ্গে সঙ্গে নাম, ঠিকানা ও মেয়াদের অবস্থা দেখে নিতে পারবেন।
          টাকা বা লগইন লাগে না — শুধু ৩০ সেকেন্ড।
        </p>
        <div className={card}>
          <p className="text-white font-black mb-2 flex items-center gap-2"><BookOpenCheck className="w-4 h-4 text-amber-500" /> সরকারি তথ্যে এখন যা আছে</p>
          <ul className="text-slate-300 text-[15px] space-y-1">
            <li>মোট এজেন্সি: <b className="text-white">{bn(L.total ?? 2860)}</b> টি</li>
            <li>সক্রিয় লাইসেন্স: <b className="text-emerald-400">{bn(L.active ?? 2190)}</b> টি</li>
            <li>মেয়াদ শেষ / নিষ্ক্রিয়: <b className="text-red-400">{bn(L.notActive ?? 670)}</b> টি</li>
          </ul>
          <p className="text-[12px] text-slate-400 mt-3">সূত্র: সরকারি প্রকাশ্য তালিকা (BMET/আরএল ডেটা) — আমরা নিয়মিত হালনাগাদ করি। তালিকা হুবহু দেখানো হয়, নিজেদের কোনো অভিযোগ নয়।</p>
        </div>
        <h2 className={h2c}>যাচাই করলে যা জানা যায়</h2>
        <ul className="text-slate-300 text-[15px] space-y-2 mb-3">
          {['লাইসেন্সটি সত্যিই আছে কি না', 'মেয়াদ এখনো চালু আছে কি না', 'লাইসেন্স সক্রিয়, বাতিল, নাকি স্থগিত', 'এজেন্সির নাম ও ঠিকানা আপনার কাগজের সঙ্গে মিলছে কি না'].map((t) => (
            <li key={t} className="flex gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" /> {t}</li>
          ))}
        </ul>
        <h2 className={h2c}>যাচাই করা কেন জরুরি?</h2>
        <p className={pc}>
          প্রতি বছর বহু কর্মসংস্থানপ্রত্যাশী টাকা জমা দেওয়ার <b>পরে</b> জানতে পারেন — এজেন্সির অনুমোদন নেই, বা তারা সরকারি তালিকায় নেই।
          তখন টাকা ফেরত পাওয়ার লড়াই শুরু হয়, আর সময় চলে যায়। লাইসেন্স যাচাইয়ে লাগে আধা মিনিট — অথচ টাকা চলে গেলে ফেরানো কঠিন।
          এজন্যই এই যাচাইটি আমরা <b>সম্পূর্ণ ফ্রি</b> রেখেছি।
        </p>
        <CTA go={go} text="ফ্রি লাইসেন্স যাচাই করুন" />
      </>,
    );
  }

  if (route === '/visa-document-check') {
    return wrap(
      'ভিসা ও ভ্রমণ নথিপত্র যাচাই — টাকা জমা দেওয়ার আগেই কাগজ পরীক্ষা',
      'এজেন্সি যে কাগজ দিয়েছে সেটা আসল কি না — পিঠ দেয়ালে ঠেকার আগেই জেনে নিন',
      <>
        <p className={pc}>
          এজেন্সি বা দালাল ভিসার কাগজ, অফার লেটার, চুক্তিপত্র বা ইমেইলের ছবি দেয়। কিন্তু কোনটা আসল, কোথায় তথ্য মিলছে না —
          সাধারণ মানুষের পক্ষে তা যাচাই করা প্রায় অসম্ভব। অথচ বিদেশগামীদের বিরুদ্ধে সবচেয়ে বড় প্রতারণাটাই ঘটে এই কাগজগুলো ঘিরে।
        </p>
        <p className={pc}>
          আমাদের অডিটে আপনি শুধু ছবি তুলে পাঠাবেন — বিনামূল্যে প্রাথমিক স্ক্যান সঙ্গে সঙ্গে দেখতে পাবেন। এরপর অ্যাকাউন্ট না খুলেই
          পেমেন্ট করে পুরো রিপোর্ট আনলক করতে পারবেন: ঠিক কী যাচাই হয়েছে, কোথায় সন্দেহ আছে, আর পরের ধাপে কী করা উচিত।
        </p>
        <h2 className={h2c}>আমরা যা যাচাই করি</h2>
        <ul className="text-slate-300 text-[15px] space-y-2">
          {[
            'এজেন্সির নাম, ঠিকানা ও সরকারি লাইসেন্সের সঙ্গে কাগজের তথ্য মিলিয়ে দেখা',
            'নথিতে ব্যবহৃত লেখা, ছবি বা সিল কোথাও অসঙ্গত কি না',
            'ইমেইল, ফোন ও ব্যাংক/বিকাশ নাম্বার — আগের প্রতারণার নমুনার সঙ্গে মেলে কি না',
            'ভিসার ধরন ও দেশের নিয়মের সঙ্গে দাবিটি ঠিক আছে কি না',
            'চুক্তিপত্রে লুকানো শর্ত, অতিরিক্ত অগ্রিমের ঝুঁকি ও ফাঁদ',
          ].map((t) => (
            <li key={t} className="flex gap-2"><FileSearch className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" /> {t}</li>
          ))}
        </ul>
        <h2 className={h2c}>কীভাবে পাঠাবেন</h2>
        <p className={pc}>
          কাগজ বা স্ক্রিনের পরিষ্কার ছবি তুলে সাইটের <b>“ভিসা ও নথিপত্র যাচাই করুন (পেইড)”</b> অংশে আপলোড করুন। অ্যাকাউন্ট ছাড়াই জমা দিতে পারবেন।
          রিপোর্ট তৈরি হলে ডাউনলোড করা যাবে; অ্যাকাউন্ট খুলে রাখলে সেটি আপনার ড্যাশবোর্ডে সংরক্ষিতও থাকবে।
        </p>
        <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-4 text-[13px] text-red-200 leading-relaxed">
          <b>সৎ কথা:</b> আমরা দূতাবাস বা সরকারি সংস্থা নই — আমাদের রিপোর্ট একটি বিশেষজ্ঞ মতামত (AI বিশ্লেষণ + সরকারি তথ্য মিলিয়ে দেখার ফল), ১০০% সত্যায়ন নয়।
          রিপোর্টে যা পাওয়া যায় তা হুবহু থাকে; আমরা বাড়িয়ে কিছু বলি না।
        </div>
        <CTA go={go} text="নথিপত্র যাচাই শুরু করুন" />
      </>,
    );
  }

  if (route === '/government-licence-directory') {
    return wrap(
      'সরকারি অনুমোদিত রিক্রুটিং এজেন্সির তালিকা — আরএল নাম্বারসহ ডিরেক্টরি',
      `${bn(L.total ?? 2860)} টি এজেন্সির সরকারি রেকর্ড — নাম বা আরএল দিয়ে যাচাই করুন`,
      <>
        <p className={pc}>
          সরকার নিজেই এই তালিকা প্রকাশ্যে রাখে — আমরা সেটি জনগণের জন্য সহজে খোঁজার মতো করে দিয়েছি। যেকোনো এজেন্সির নাম বা
          লাইসেন্স নাম্বার (আরএল) দিয়ে খুঁজে দেখতে পারবেন: লাইসেন্স আছে কি না, মেয়াদ কখন শেষ, অবস্থা সক্রিয় কি না।
        </p>
        <div className="grid sm:grid-cols-3 gap-3">
          {[
            { k: 'মোট এজেন্সি', v: bn(L.total ?? 2860), c: 'text-white' },
            { k: 'সক্রিয়', v: bn(L.active ?? 2190), c: 'text-emerald-400' },
            { k: 'নিষ্ক্রিয় / মেয়াদোত্তীর্ণ', v: bn(L.notActive ?? 670), c: 'text-red-400' },
          ].map((x) => (
            <div key={x.k} className={card}>
              <p className="text-[11px] font-black text-slate-400 uppercase tracking-widest">{x.k}</p>
              <p className={`text-2xl font-black ${x.c}`}>{x.v}</p>
            </div>
          ))}
        </div>
        <h2 className={h2c}>যেভাবে ব্যবহার করবেন</h2>
        <ol className="text-slate-300 text-[15px] space-y-2 list-decimal list-inside">
          <li>এজেন্সির কাছ থেকে লাইসেন্স (আরএল) নাম্বার নিন — মৌখিক নয়, লিখিতভাবে চান।</li>
          <li>আমাদের সাইটে নাম্বার বা নাম দিয়ে যাচাই করুন (ফ্রি)।</li>
          <li>নাম, ঠিকানা ও মেয়াদ মিলিয়ে দেখুন — না মিললে টাকা দেওয়া এখনই থামান।</li>
        </ol>
        <p className="text-[12px] text-slate-400 mt-3">
          দাবিত্যাগ: আমরা সরকারি সংস্থা নই; এই তালিকা সরকারি প্রকাশ্য তথ্যের ভিত্তিতে তৈরি একটি ফ্রি সুবিধা। চূড়ান্ত নিশ্চিতকরণের জন্য সংশ্লিষ্ট সরকারি অফিসে যোগাযোগ করুন।
        </p>
        <CTA go={go} text="এখনই যাচাই করুন" />
      </>,
    );
  }

  if (route === '/packages') {
    const pkgs = Array.isArray(info.packages) && info.packages.length ? info.packages : [
      { code: 'REGULAR', nameBn: 'রেগুলার অডিট', price: 500, timeBn: '২৪ ঘণ্টা' },
      { code: 'EXPRESS', nameBn: 'এক্সপ্রেস অডিট', price: 1500, timeBn: '২ ঘণ্টা' },
      { code: 'EXPERT', nameBn: 'এক্সপার্ট অডিট', price: 3000, timeBn: '১২ ঘণ্টা' },
    ];
    return wrap(
      'ভিসা ও নথিপত্র যাচাইয়ের প্যাকেজ ও মূল্য',
      'একদম স্পষ্ট দাম — কোনো লুকানো খরচ নেই',
      <>
        <p className={pc}>আপনার প্রয়োজন অনুযায়ী প্যাকেজ বাছুন। সবচেয়ে দ্রুত প্যাকেজে রিপোর্ট ২ ঘণ্টায়, আর সাধারণ প্যাকেজে ২৪ ঘণ্টার মধ্যে হাতে পাবেন। সবার আগে ফ্রি প্রাথমিক স্ক্যান দেখে নিন — তারপর সিদ্ধান্ত।</p>
        <div className="grid md:grid-cols-3 gap-4">
          {pkgs.map((p: any) => (
            <div key={p.code} className={card}>
              <p className="text-white font-black text-lg">{p.nameBn}</p>
              <p className="text-3xl font-black text-amber-400 mt-2">৳{bn(p.price)}</p>
              <p className="text-slate-400 text-[13px] mt-1">{p.timeBn}{p.timeSub ? ` · ${p.timeSub}` : ''}</p>
              <ul className="text-slate-300 text-[13px] mt-3 space-y-1">
                <li>· পেমেন্টের আগেই ফ্রি প্রাথমিক স্ক্যান</li>
                <li>· নথির পূর্ণ যাচাই রিপোর্ট</li>
                <li>· সন্দেহের জায়গাগুলো আলাদা করে লেখা</li>
                <li>· এজেন্সির সরকারি oep.gov.bd লাইসেন্স মিলিয়ে দেখা</li>
                <li>· পরের করণীয় — ধাপে ধাপে</li>
              </ul>
            </div>
          ))}
        </div>
        <h2 className={h2c}>পেমেন্ট</h2>
        <p className={pc}>
          বিকাশ (bKash) নাম্বার: <b className="text-white">{info.paymentNumber || '—'}</b> — বিকাশ মার্চেন্ট পেমেন্ট করে ট্রানজেকশন আইডি (TrxID) সাইটে লিখে দিন।
          অ্যাডমিন যাচাই করলেই অডিট শুরু হয়ে যায়।
        </p>
        <CTA go={go} text="অডিট শুরু করুন" />
      </>,
    );
  }

  if (route === '/how-it-works') {
    return wrap(
      'কীভাবে কাজ করে — মাত্র ৪ ধাপে ভিসা ও নথিপত্র যাচাই',
      'ছবি তুলুন → ফ্রি স্ক্যান → রিপোর্ট',
      <>
        <div className="space-y-4">
          {[
            { n: '১', t: 'কাগজের পরিষ্কার ছবি তুলুন', d: 'এজেন্সি যে কাগজ, স্ক্রিনশট বা ইমেইল দিয়েছে তার স্পষ্ট ছবি নিন। পুরো পাতা দেখা যেতে হবে, ঝাপসা যেন না হয়।' },
            { n: '২', t: 'সাইটে আপলোড করুন — সাইন-আপ ছাড়াই', d: 'কোনো অ্যাকাউন্ট ছাড়াই সরাসরি পাঠাতে পারবেন। চাইলে অ্যাকাউন্ট খুলে রিপোর্ট সংরক্ষণ করে রাখতে পারবেন।' },
            { n: '৩', t: 'যাচাই ও মিলিয়ে দেখা', d: 'স্বয়ংক্রিয় AI স্ক্যান + সরকারি লাইসেন্স ডেটা মিলিয়ে সন্দেহের জায়গাগুলো চিহ্নিত করা হয়, আর একজন মানুষ সেটি দেখে নিশ্চিত করেন।' },
            { n: '৪', t: 'রিপোর্ট বুঝে নিন', d: 'কী পাওয়া গেছে, কোথায় ঝুঁকি, আর পরের ধাপে কী করা উচিত — সবটাই সহজ বাংলায় লেখা থাকে।' },
          ].map((s) => (
            <div key={s.n} className={card}>
              <p className="text-amber-500 font-black">ধাপ {s.n} — {s.t}</p>
              <p className="text-slate-300 text-[14px] mt-1 leading-relaxed">{s.d}</p>
            </div>
          ))}
        </div>
        <h2 className={h2c}>কত সময় লাগে</h2>
        <p className={pc}>নথি আপলোডের পর সাধারণত কয়েক মিনিটেই ফ্রি প্রাথমিক স্ক্যান দেখা যায়। এরপর নির্বাচিত প্যাকেজ অনুযায়ী ২ / ১২ / ২৪ ঘণ্টার মধ্যে পূর্ণ রিপোর্ট তৈরি হয়।</p>
        <CTA go={go} text="এখনই শুরু করুন" />
      </>,
    );
  }

  if (route === '/faq') {
    const faqs: [string, string][] = [
      ['লাইসেন্স যাচাই করতে কি টাকা লাগে?', 'না। সরকারি আরএল নাম্বার বা নাম দিয়ে এজেন্সির লাইসেন্স যাচাই আমাদের সাইটে সম্পূর্ণ ফ্রি — লগইনও লাগে না। টাকা লাগে শুধু নথিপত্রের বিস্তারিত অডিট রিপোর্টের জন্য (৳৫০০ থেকে শুরু)।'],
      ['এই ডেটা কোথা থেকে আসে?', 'সরকারি প্রকাশ্য আরএল/বিএমইটি (oep.gov.bd) তালিকা থেকে। আমরা সেটি নিয়মিত হালনাগাদ করে সহজে খোঁজার মতো করে দিই। আমরা কোনো ব্যক্তিগত তথ্য বিক্রি করি না।'],
      ['আপনারা কি দূতাবাস বা সরকারি সংস্থা?', 'না। VisaChecker BD একটি বেসরকারি যাচাই সেবা (DIGIVERSE INTERNATIONAL)। আমাদের রিপোর্ট একটি বিশেষজ্ঞ মতামত — চূড়ান্ত সত্যায়ন নয়, আর আমরা কোনো ভিসার নিশ্চয়তা দিতে পারি না।'],
      ['অডিটের রিপোর্ট কতটা নির্ভরযোগ্য?', 'আমরা যা পাই ঠিক তা-ই লিখি — বাড়িয়ে বলি না। কোথাও তথ্য যথেষ্ট না থাকলে সেটাও স্পষ্টভাবে লেখা হয়, যাতে আপনি নিজে সিদ্ধান্ত নিতে পারেন। একই নথির স্কোর সময়ে-সময়ে কিছুটা বদলাতে পারে।'],
      ['আমার কাগজ কি নিরাপদ থাকবে?', 'আপলোড করা কাগজ শুধু যাচাইয়ের কাজেই লাগে। অ্যাকাউন্ট না থাকলে নির্দিষ্ট সময় পর স্বয়ংক্রিয়ভাবে মুছে যায়; আমরা কাগজ কারও কাছে দিই না বা বিজ্ঞাপনে ব্যবহার করি না।'],
      ['সাইন-আপ করতে হবে কি?', 'ফ্রি প্রাথমিক স্ক্যান দেখতে বা কাগজ জমা দিতে নয় — সোজা ছবি তুলে পাঠাতে পারবেন। তবে রিপোর্ট সংরক্ষণ ও পরে ডাউনলোড করতে ছোট একটা অ্যাকাউন্ট খোলা ভালো।'],
      ['রিপোর্ট পেতে কত সময় লাগে?', 'প্যাকেজ অনুযায়ী ২ ঘণ্টা (এক্সপ্রেস), ১২ ঘণ্টা (এক্সপার্ট) বা ২৪ ঘণ্টা (রেগুলার)। ফ্রি প্রাথমিক স্ক্যান সাধারণত কয়েক মিনিটেই পাওয়া যায়।'],
      ['টাকা কীভাবে দেব?', `বিকাশ (bKash) — ${info.paymentNumber || 'সাইটে দেওয়া নাম্বারে'} বিকাশ মার্চেন্ট পেমেন্ট করে ট্রানজেকশন আইডি সাইটে লিখে দিলেই হয়। অ্যাডমিন যাচাই করে রিপোর্ট খুলে দেন।`],
    ];
    return wrap(
      'সাধারণ প্রশ্ন ও উত্তর — ভিসা লাইসেন্স ও নথি যাচাই',
      'যা সবাই জানতে চান, সোজা উত্তর',
      <>
        <div className="space-y-3">
          {faqs.map(([q, a]) => (
            <div key={q} className={card}>
              <p className="text-white font-black text-[15px] mb-1">{q}</p>
              <p className="text-slate-300 text-[14px] leading-relaxed">{a}</p>
            </div>
          ))}
        </div>
        <CTA go={go} text="যাচাই শুরু করুন" />
      </>,
    );
  }

  // /contact
  return wrap(
    'যোগাযোগ — VisaChecker BD',
    'প্রশ্ন থাকলে সরাসরি কথা বলুন',
    <>
      <div className={card}>
        <p className="text-white font-black mb-3 flex items-center gap-2"><Phone className="w-4 h-4 text-amber-500" /> আমাদের সাথে যোগাযোগ</p>
        <ul className="text-slate-300 text-[15px] space-y-2">
          {contact.phone ? (
            <li>ফোন: <a className="text-amber-400 font-bold" href={`tel:${String(contact.phone).replace(/[^0-9+]/g, '')}`}>{contact.phone}</a></li>
          ) : null}
          {wa ? (
            <li>হোয়াটসঅ্যাপ: <a className="text-emerald-400 font-bold" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer">{contact.whatsapp}</a></li>
          ) : null}
          <li>ইমেইল: <a className="text-amber-400 font-bold" href="mailto:support@visacheckerbd.com">support@visacheckerbd.com</a></li>
          {contact.address ? <li>ঠিকানা: {contact.address}</li> : null}
          <li>পেমেন্ট (বিকাশ): <b className="text-white">{info.paymentNumber || '—'}</b></li>
        </ul>
      </div>
      <div className="mt-4 bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 text-[13px] text-amber-200 leading-relaxed flex gap-2">
        <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
        <span>বড় অঙ্কের টাকা দেওয়ার আগে কাগজ যাচাই করে নিন — সন্দেহ হলে আগে যোগাযোগ করুন, পরে নয়।</span>
      </div>
      <div className="mt-6 flex items-center gap-2 text-slate-400 text-[13px]">
        <ShieldCheck className="w-4 h-4 text-emerald-400" /> আপনার দেওয়া কাগজ ও তথ্য গোপন রাখা হয়।
      </div>
      <CTA go={go} text="হোমে ফিরে যাচাই করুন" />
    </>,
  );
};
