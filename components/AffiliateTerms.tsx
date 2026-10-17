import React from 'react';
import {
  Handshake,
  Users,
  Wallet,
  ShieldCheck,
  AlertTriangle,
  Link2,
  CheckCircle2,
  EyeOff,
  FileCheck,
} from 'lucide-react';

/* --- ছোট সহায়ক কম্পোনেন্ট (শুধু এই ফাইলের ভেতরে ব্যবহৃত) --- */

const SectionTitle: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h2 className="text-xl font-bold text-slate-900">{children}</h2>
);

const LastUpdated: React.FC = () => (
  <p className="text-slate-700 font-medium italic">সর্বশেষ আপডেট: অক্টোবর ২০২৬</p>
);

/*
  কমিশনের হার এখনো চূড়ান্ত নয় — এটি মালিকের সিদ্ধান্ত।
  তাই এই নোটটি পাতার উপরে এবং কমিশন অংশে দুই জায়গায় চোখে পড়ার মতো দেখানো হয়েছে।
*/
const RateNotice: React.FC = () => (
  <div className="not-prose bg-amber-50 p-6 rounded-2xl border border-amber-200 flex items-start gap-4 text-slate-900">
    <AlertTriangle className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
    <p className="text-sm font-bold text-amber-900 mb-0 leading-relaxed">
      কমিশনের হার এখনো চূড়ান্ত হয়নি — মালিক নির্ধারণ করবেন; চূড়ান্ত হলে এই পাতায় জানানো হবে।
    </p>
  </div>
);

/* ধাপে ধাপে প্রক্রিয়া দেখানোর জন্য ছোট কার্ড */
const Step: React.FC<{ icon: React.ReactNode; title: string; children: React.ReactNode }> = ({
  icon,
  title,
  children,
}) => (
  <div className="not-prose flex items-start gap-3 bg-slate-50 border border-slate-100 rounded-xl p-4">
    <div className="shrink-0 text-slate-600">{icon}</div>
    <div>
      <p className="text-sm font-black text-slate-900 mb-1">{title}</p>
      <p className="text-sm text-slate-700 leading-relaxed mb-0">{children}</p>
    </div>
  </div>
);

const AffiliateTerms: React.FC = () => {
  return (
    <article className="prose prose-slate max-w-none animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex items-center gap-3 mb-6">
        <Handshake className="w-8 h-8 text-amber-500" />
        <h1 className="text-3xl font-black text-slate-900 mb-0">এফিলিয়েট প্রোগ্রামের শর্তাবলী (Affiliate Terms)</h1>
      </div>
      <LastUpdated />
      <hr className="my-8 border-slate-100" />

      <p className="text-slate-700 leading-relaxed">
        আপনি যদি আমাদের সেবা নিজের গ্রাহকদের কাছে পৌঁছে দিয়ে কমিশন পেতে চান, তাহলে এই পাতাটি পুরোটা পড়ে নিন। সহজ ভাষায়
        লেখা হয়েছে — কোনো জটিল আইনি শব্দ নেই। পড়লেই বুঝবেন আপনি কী পাবেন আর কী পাবেন না।
      </p>

      {/* উপরে সবচেয়ে গুরুত্বপূর্ণ নোট — কমিশনের হার এখনো নেই */}
      <div className="my-6">
        <RateNotice />
      </div>

      <section className="space-y-6">
        {/* ১) প্রোগ্রাম কী */}
        <SectionTitle>১. এই প্রোগ্রাম কী (What This Program Is)</SectionTitle>
        <p className="text-slate-700 leading-relaxed">
          আমরা বাইরের মানুষকে সুযোগ দিই আমাদের সেবা বিক্রি করার। আপনি এজেন্ট হতে পারেন, ইউটিউবার, ফেসবুক পেজ চালানো ভাই-বোন,
          অথবা এলাকার দালাল — যে-ই হোন, আমাদের লিংক নিজের গ্রাহকদের দেখালে সেই অর্ডার থেকে আপনি কমিশন পাবেন।
        </p>
        <p className="text-slate-700 leading-relaxed">
          একটা কথা খুব পরিষ্কার করে বলি: <strong>ক্লিকের জন্য কোনো টাকা নেই।</strong> কমিশন পাওয়া যাবে শুধু সেই অর্ডারে, যেখানে
          গ্রাহক আসল টাকা পেমেন্ট করেছেন <strong>এবং</strong> আমরা রিপোর্ট ডেলিভারি দিয়েছি। কেউ শুধু লিংকে ঢুকে চলে গেলে সেখানে
          আমাদের কোনো আয় হয় না — তাই আপনাকে দেওয়ারও কিছু থাকে না। হিসাবটা সোজা।
        </p>
        <p className="text-slate-700 leading-relaxed">
          আপনি আমাদের কোনো কর্মচারী নন, অংশীদারও নন। আপনি নিজের উদ্যোগে আমাদের সেবার কথা প্রচার করছেন, আর কাজ হলেই কমিশন পাচ্ছেন।
        </p>

        {/* ২) কে যোগ দিতে পারবেন ও কীভাবে */}
        <SectionTitle>২. কে যোগ দিতে পারবেন, আর কীভাবে (Who Can Join and How)</SectionTitle>
        <p className="text-slate-700 leading-relaxed">
          যার নিজের গ্রাহক আছে — ফেসবুক পেজ, ইউটিউব চ্যানেল, এলাকার লোকজনের সঙ্গে সম্পর্ক — সে-ই আবেদন করতে পারেন। কোনো টাকা
          লাগে না, কোনো ফি নেই। ধাপগুলো এই রকম:
        </p>
        <div className="not-prose space-y-3">
          <Step icon={<Users className="w-5 h-5" />} title="ধাপ এক — সাইটে ফর্ম পূরণ">
            নাম, ফোন নম্বর, ইমেইল, আর আপনি কোথায় প্রচার করবেন (যেমন ফেসবুক পেজের নাম বা চ্যানেল) — এগুলো লিখে দেবেন।
          </Step>
          <Step icon={<CheckCircle2 className="w-5 h-5" />} title="ধাপ দুই — মালিকের যাচাই ও অনুমোদন">
            আমরা নিজে দেখে যাচাই করি, তারপর অনুমোদন দিই। অনুমোদন না পাওয়া পর্যন্ত কেউ এফিলিয়েট হিসেবে গণ্য হবে না।
          </Step>
          <Step icon={<Link2 className="w-5 h-5" />} title="ধাপ তিন — নিজের কোড ও লিংক">
            অনুমোদনের পর আপনি পাবেন নিজের কোড আর লিংক। যেমন: visacheckerbd.com/r/RAHIM10 — এটাই আপনার নিজের লিংক, এতে
            আপনার নাম জমা থাকে।
          </Step>
          <Step icon={<FileCheck className="w-5 h-5" />} title="ধাপ চার — নিজের পেজে সব দেখুন">
            নিজের পেজে ঢুকে দেখতে পারবেন কত ক্লিক এসেছে, কত অর্ডার হয়েছে, কত টাকা জমেছে আর কত টাকা দেওয়া হয়েছে।
          </Step>
        </div>
        <p className="text-slate-700 leading-relaxed">
          অনুমোদন পাওয়ার আগে আমাদের নাম ব্যবহার করে কারও কাছ থেকে টাকা নেওয়া বা রিপোর্ট দেওয়ার প্রতিশ্রুতি দেওয়া যাবে না।
          এমন কিছু করলে আবেদন বাতিল হয়ে যাবে।
        </p>

        {/* ৩) কমিশনের হার */}
        <SectionTitle>৩. কমিশনের হার (Commission Rate)</SectionTitle>
        <p className="text-slate-700 leading-relaxed">
          কমিশনের হার মালিক নিজে ঠিক করবেন। এখন পর্যন্ত কোনো হার চূড়ান্ত হয়নি, তাই এই পাতায় কোনো হার লেখা নেই। আমরা বানিয়ে
          কোনো সংখ্যা দিচ্ছি না — এটাই সৎ পথ।
        </p>
        <p className="text-slate-700 leading-relaxed">
          হার চূড়ান্ত হলে এই পাতাতেই জানানো হবে, আর আপনার নিজের পেজেও দেখা যাবে। হার ঘোষণার আগে কোনো টাকার দাবি করা যাবে না।
          কেউ মুখে মুখে কোনো হার বললেও সেটি আমাদের পক্ষ থেকে প্রতিশ্রুতি নয় — যা এই পাতায় লেখা হবে, সেটাই চূড়ান্ত।
        </p>
        <div className="my-2">
          <RateNotice />
        </div>

        {/* ৪) ট্র্যাকিং */}
        <SectionTitle>৪. ট্র্যাকিং কীভাবে কাজ করে (How Tracking Works)</SectionTitle>
        <p className="text-slate-700 leading-relaxed">
          আপনার লিংক কে দেখল, কে অর্ডার করল — এই হিসাব রাখার ব্যবস্থা আছে। ধাপগুলো এমন:
        </p>
        <ul className="list-disc pl-6 space-y-2 text-slate-700 leading-relaxed">
          <li>কেউ আপনার লিংকে ঢুকলে তার ব্রাউজারে ৩০ দিনের একটি কুকি বসে যায়।</li>
          <li>ওই সময়ের মধ্যে সে অর্ডার করলে অর্ডারটি আপনার কোডের সঙ্গে জুড়ে যায়।</li>
          <li>গ্রাহক পেমেন্ট করলে এবং আমরা রিপোর্ট ডেলিভারি দিলে আপনার কমিশন "অপেক্ষমাণ" হিসেবে জমা হয়।</li>
          <li>রিপোর্ট ডেলিভারির পর মালিক নিজে যাচাই করে কমিশনটি "অনুমোদিত" করেন।</li>
          <li>অনুমোদনের পর মাসে একবার পেমেন্ট হয় — বিকাশ বা নগদে।</li>
        </ul>
        <p className="text-slate-700 leading-relaxed">
          ক্লিকের হিসাবে আমরা শুধু সংখ্যা রাখি — কতবার ক্লিক হলো, কোন সময়ে। গ্রাহকের কোনো ব্যক্তিগত তথ্য ক্লিকের খাতায় থাকে
          না।
        </p>

        {/* ৫) বাতিলের নিয়ম */}
        <SectionTitle>৫. কখন কমিশন বাতিল হয় (When Commission Is Cancelled)</SectionTitle>
        <p className="text-slate-700 leading-relaxed">
          নিয়মগুলো কঠোর, কারণ এগুলো সবার জন্য সমান। নিচের কোনো একটি ঘটলে সেই অর্ডারের কমিশন পাবেন না:
        </p>
        <ul className="list-disc pl-6 space-y-2 text-slate-700 leading-relaxed">
          <li>
            <strong>এক অর্ডারে একবারই কমিশন।</strong> একই অর্ডার দুইবার হিসাবে ধরলে দ্বিতীয়বারেরটা বাতিল হবে।
          </li>
          <li>
            <strong>নিজের রেফারেলে কমিশন নেই।</strong> আপনার নিজের ফোন নম্বর, ইমেইল বা ব্রাউজার দিয়ে অর্ডার করলে সেটি আপনার
            কমিশন নয়।
          </li>
          <li>
            <strong>একই TrxID (ট্রানজেকশন আইডি) দুই অর্ডারে ব্যবহার করলে</strong> দুই অর্ডারেরই কমিশন বাতিল হবে।
          </li>
          <li>
            <strong>একই IP থেকে অস্বাভাবিক হারে ক্লিক</strong> এলে ওই ক্লিকগুলোকে আমরা হাতে যাচাই করি — যাচাইয়ের ফল সৎ না হলে
            কমিশন দেওয়া হবে না।
          </li>
          <li>
            <strong>প্রতারণা প্রমাণ হলে</strong> অ্যাকাউন্ট বন্ধ হবে এবং জমানো সব কমিশন বাতিল হবে।
          </li>
          <li>
            <strong>বাতিল হওয়া অর্ডার</strong> বা গ্রাহককে ফেরত দেওয়া টাকার উপর কোনো কমিশন নেই।
          </li>
        </ul>
        <p className="text-slate-700 leading-relaxed">
          কোনো অর্ডার বাতিল হলে আপনার পেজে সেটি কমিশন তালিকায় দেখতে পাবেন। মনে সন্দেহ থাকলে লিখে জানাতে পারেন — আমরা হিসাবটা
          দেখিয়ে দেব।
        </p>

        {/* ৬) টাকা তোলা */}
        <SectionTitle>৬. টাকা তোলা (Withdrawal / Payout)</SectionTitle>
        <div className="not-prose bg-slate-50 border border-slate-100 rounded-2xl p-6 flex items-start gap-4">
          <Wallet className="w-6 h-6 text-slate-600 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-black text-slate-900 mb-2">সর্বনিম্ন উইথড্র: ৳১,০০০</p>
            <p className="text-sm text-slate-700 leading-relaxed mb-0">
              এর কম জমা থাকলে টাকা থেকে যায় — জমা থাকবে, পরে একসাথে তোলা যাবে। কিছু হারিয়ে যায় না।
            </p>
          </div>
        </div>
        <ul className="list-disc pl-6 space-y-2 text-slate-700 leading-relaxed">
          <li>অনুমোদিত কমিশন জমলে নিজের পেজ থেকে টাকা তোলার অনুরোধ করবেন।</li>
          <li>অনুরোধ আমরা হাতে যাচাই করি — অর্ডার, পেমেন্ট আর ক্লিকের হিসাব মিলিয়ে দেখি।</li>
          <li>সব ঠিক থাকলে মালিক নিজে টাকা পাঠাবেন — বিকাশ বা নগদে।</li>
          <li>পেমেন্ট হয় মাসে একবার। অনুরোধ করেছেন বলে সাথে সাথেই টাকা যাবে — এমন নয়।</li>
          <li>টাকা কখনো স্বয়ংক্রিয়ভাবে পাঠানো হয় না। প্রতিটি পেমেন্ট মালিকের অনুমোদনে হয়।</li>
        </ul>

        {/* ৭) গ্রাহকের তথ্য */}
        <SectionTitle>৭. গ্রাহকের তথ্য আপনি পাবেন না (Customer Data Stays With Us)</SectionTitle>
        <p className="text-slate-700 leading-relaxed">
          এফিলিয়েট হিসেবে আপনি গ্রাহকের নাম, ফোন নম্বর, ইমেইল বা কোনো নথির ছবি <strong>কখনোই</strong> পাবেন না। আপনার পেজে
          শুধু সংখ্যা দেখবেন — কত ক্লিক, কত অর্ডার, কত কমিশন।
        </p>
        <div className="not-prose bg-blue-50 border border-blue-100 rounded-2xl p-6 flex items-start gap-4">
          <EyeOff className="w-6 h-6 text-blue-600 shrink-0 mt-0.5" />
          <p className="text-sm font-medium text-blue-900 leading-relaxed mb-0">
            গ্রাহক আমাদেরই গ্রাহক। তার তথ্য চাওয়া, সংগ্রহ করার চেষ্টা করা বা অন্য কোথাও ছড়ানোর অধিকার আপনার নেই। এমন কিছু
            করলে অ্যাকাউন্ট সঙ্গে সঙ্গে বন্ধ করা হবে।
          </p>
        </div>

        {/* ৮) আমাদের অধিকার */}
        <SectionTitle>৮. আমাদের অধিকার (Our Rights)</SectionTitle>
        <ul className="list-disc pl-6 space-y-2 text-slate-700 leading-relaxed">
          <li>
            যেকোনো সময় এই শর্ত বদলানো বা নতুন নিয়ম যোগ করার অধিকার আমাদের আছে। বদল হলে উপরের তারিখ বদলে যাবে, আর বড় কোনো
            পরিবর্তন হলে সাইটে জানিয়ে দেওয়া হবে।
          </li>
          <li>
            কোনো অ্যাকাউন্ট সন্দেহজনক মনে হলে আমরা সেটি সাময়িকভাবে স্থগিত করতে পারি। তদন্ত শেষে সিদ্ধান্ত জানানো হবে — হয়
            চালু, নয় বন্ধ।
          </li>
          <li>
            নতুন শর্ত শুধু ভবিষ্যতের জন্য প্রযোজ্য। আগের কোনো অর্ডারের অনুমোদিত কমিশন কেবল শর্ত বদলের কারণে বাতিল হবে না।
          </li>
          <li>
            প্রোগ্রামটি যেকোনো সময় বন্ধ করার অধিকারও আমাদের আছে। বন্ধ হলে আগে যেসব কমিশন অনুমোদিত হয়েছে, সেগুলো পরিশোধ করা
            হবে।
          </li>
        </ul>

        {/* ৯) যোগাযোগ */}
        <SectionTitle>৯. যোগাযোগ (Contact)</SectionTitle>
        <p className="text-slate-700 leading-relaxed">
          কিছু বুঝতে না পারলে, হিসাবে গরমিল মনে হলে বা টাকা তোলার বিষয়ে প্রশ্ন থাকলে সরাসরি লিখুন:{' '}
          <a href="mailto:support@visacheckerbd.com" className="font-bold">
            support@visacheckerbd.com
          </a>
          । সাইটের যোগাযোগ পাতায়ও আমরা ঠিকানা, ফোন আর সহায়তার সময় দিয়ে রেখেছি।
        </p>
        <p className="text-slate-700 leading-relaxed">
          ইমেইল করলে অর্ডার নম্বর, ট্রানজেকশন আইডি বা আপনার এফিলিয়েট কোড লিখে দেবেন — তাতে দ্রুত উত্তর দিতে পারব।
        </p>

        <div className="not-prose bg-amber-50 p-6 rounded-2xl border border-amber-100 flex items-start gap-4 text-slate-900">
          <AlertTriangle className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
          <p className="text-sm font-bold text-amber-900 mb-0 leading-relaxed">
            ছোট করে মনে রাখুন: কমিশন শুধু আসল পেমেন্ট হওয়া ও রিপোর্ট ডেলিভারি হওয়া অর্ডারে — ক্লিকে নয়। হার মালিক ঠিক
            করবেন, আর ঘোষণার আগে কোনো টাকার দাবি নেই।
          </p>
        </div>

        <div className="not-prose bg-slate-900 text-white p-6 rounded-2xl flex items-start gap-4">
          <ShieldCheck className="w-6 h-6 text-emerald-400 shrink-0 mt-0.5" />
          <p className="text-sm font-medium leading-relaxed mb-0 text-slate-100">
            ভিসাচেকার বিডি একটি বেসরকারি প্রযুক্তি প্রতিষ্ঠান। এই প্রোগ্রামে যোগ দিলে আপনি আমাদের কর্মচারী বা অংশীদার হবেন না
            — আপনি নিজের উদ্যোগে প্রচার করছেন, আর নিয়ম মেনে কমিশন নিচ্ছেন।
          </p>
        </div>
      </section>
    </article>
  );
};

export default AffiliateTerms;
