import React from 'react';
import { ArrowRight, FileCheck2, Stamp, Plane } from 'lucide-react';

/* ============================================================================
   ফানেলের পরের ধাপ — একই অর্ডার-পথ, একই হোয়াটসঅ্যাপ নম্বর, একই রিপোর্ট পাতা।
   প্রতিবার শুধু পরের একটি ধাপ দেখানো হয় (একসাথে পাঁচটা নয়)।
   এখানে "কিনুন" নয় — "আগ্রহ জানান", কারণ দাম/সুবিধা কাগজভেদে ভিন্ন।
   ========================================================================== */

const WA = '8801738239846';
const wa = (msg: string) => `https://wa.me/${WA}?text=${encodeURIComponent(msg)}`;

const STEPS = [
  {
    icon: <FileCheck2 className="w-5 h-5 text-amber-400" />,
    title: 'চুক্তি / অফার লেটার যাচাই',
    price: '৳৭০০',
    line: 'এজেন্সির চুক্তিতে লুকানো শর্ত, অতিরিক্ত অগ্রিম বা ফাঁদ আছে কি না — লিখিত মতামত।',
    msg: 'আসসালামু আলাইকুম, আমার চুক্তি/অফার লেটার যাচাই করাতে চাই (৳৭০০)।',
  },
  {
    icon: <Stamp className="w-5 h-5 text-emerald-400" />,
    title: 'নোটারি · e-অ্যাপোস্টাইল',
    price: 'কাগজভেদে',
    line: 'শিক্ষা/জন্মনিবন্ধন কাগজের সত্যায়ন — সরকারি ফি আলাদা, সার্ভিস ফি আগেই বলে দেওয়া হয়।',
    msg: 'আসসালামু আলাইকুম, নোটারি/e-অ্যাপোস্টাইল সম্পর্কে জানতে চাই।',
  },
  {
    icon: <Plane className="w-5 h-5 text-sky-400" />,
    title: 'ভিসা সাপোর্ট · এয়ার টিকেট',
    price: 'আলোচনা সাপেক্ষে',
    line: 'কাগজ প্রস্তুত হওয়ার পরের ধাপ — আমরা নিজে ভিসার নিশ্চয়তা দিই না, সঠিক পথ দেখাই।',
    msg: 'আসসালামু আলাইকুম, ভিসা সাপোর্ট / টিকেট নিয়ে কথা বলতে চাই।',
  },
];

const NextStepFunnel: React.FC<{ current?: string }> = ({ current }) => (
  <div className="mt-8 rounded-2xl border border-white/10 bg-white/[0.03] p-4 md:p-5">
    <p className="text-[11px] font-black uppercase tracking-widest text-amber-400 mb-1">পরের ধাপ</p>
    <p className="text-white font-black text-base md:text-lg mb-1">একই জায়গা থেকে বাকি কাজও সেরে ফেলুন</p>
    <p className="text-slate-400 text-[12.5px] mb-4">এখনই কিছু কিনতে হবে না — রিপোর্ট পড়ে সিদ্ধান্ত নিন। দরকার হলে হোয়াটসঅ্যাপে একটি বার্তা দিলেই আমরা দাম ও ধাপ জানিয়ে দেব।</p>
    <div className="space-y-2.5">
      {STEPS.filter((s) => s.title !== current).map((s) => (
        <a
          key={s.title}
          href={wa(s.msg)}
          target="_blank"
          rel="noreferrer"
          className="flex items-start gap-3 rounded-xl bg-slate-950/50 border border-white/10 p-3 hover:border-amber-400/40 transition-colors"
        >
          <span className="mt-0.5">{s.icon}</span>
          <span className="flex-1">
            <span className="flex items-center justify-between gap-2">
              <b className="text-white text-[13.5px]">{s.title}</b>
              <span className="text-amber-300 text-[12px] font-black whitespace-nowrap">{s.price}</span>
            </span>
            <span className="block text-slate-400 text-[12px] leading-relaxed mt-0.5">{s.line}</span>
          </span>
          <ArrowRight className="w-4 h-4 text-slate-500 mt-1" />
        </a>
      ))}
    </div>
    <p className="text-[11px] text-slate-500 mt-3">ⓘ প্রতিটি ধাপে একই অর্ডার-ফর্ম, একই বিকাশ মার্চেন্ট পেমেন্ট ও একই রিপোর্ট পাতা ব্যবহার হয়।</p>
  </div>
);

export default NextStepFunnel;
