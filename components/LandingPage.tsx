
import React, { useEffect, useState } from 'react';
import { BENGALI_STRINGS } from '../constants';
import api from '../services/api';
import CheckEngine from './CheckEngine';
import {
  ShieldAlert, Cpu, Timer, ArrowRight, FileText, X, UserPlus, Upload, Sparkles,
  CreditCard, FileCheck, ShieldCheck, Phone, MessageCircle, Search, BadgeCheck, HelpCircle,
} from 'lucide-react';

/**
 * LandingPage — আগে সাইটের প্রথম ছাপ ছিল "ফ্রি আরএল নম্বর চেক করার সাইট"।
 * এখন (৩ অক্টোবর ২০২৬) নতুন সাজ: এক লাইনেই বোঝা যায় সাইটটি কী দেয়, আর দুইটি সেবার
 * ইঞ্জিন হিরোর ভেতরেই — পেইড (ভিসা ও নথিপত্র) + ফ্রি (এজেন্সি নিবন্ধন)।
 */

interface LandingPageProps {
  onStart: () => void;
  onNeedAccount?: (docId?: string) => void;
  triggerToast?: (msg: string) => void;
  onOpenLicencePage?: () => void;
}

const LandingPage: React.FC<LandingPageProps> = ({ onStart, onNeedAccount, triggerToast, onOpenLicencePage }) => {
  const [showHowItWorks, setShowHowItWorks] = useState(false);
  const [taglineIndex, setTaglineIndex] = useState(0);
  const [info, setInfo] = useState<any>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  // ফর্ম (চেক-ইঞ্জিন) পর্দায় এলে নিচের স্টিকি বাটন লুকাই — নইলে জমা-বাটনের চাপ নিজেই নিয়ে নেয়
  const [showCta, setShowCta] = useState(true);
  useEffect(() => {
    const el = document.getElementById('check-engine');
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setShowCta(!e.isIntersecting), { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const trustTaglines = [
    { text: 'দালালের কথায় নয় — কাগজ যাচাই করে', color: 'text-amber-500' },
    { text: 'সাইন-আপ ছাড়াই কাগজ জমা দিন', color: 'text-emerald-400' },
    { text: 'সরকারি তালিকায় এজেন্সি যাচাই — ফ্রি', color: 'text-cyan-400' },
    { text: 'পাসপোর্ট ছাড়ার আগেই প্রতারণা টের পাবেন', color: 'text-rose-400' },
  ];

  useEffect(() => {
    const timer = setInterval(() => setTaglineIndex((p) => (p + 1) % trustTaglines.length), 3000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    api.publicInfo().then(setInfo).catch(() => {});
  }, []);

  const packages: any[] = info?.packages?.length
    ? info.packages
    : [
        { code: 'REGULAR', nameBn: 'রেগুলার অডিট', price: 500, timeBn: '২৪ ঘণ্টা', timeSub: 'স্ট্যান্ডার্ড ডেলিভারি' },
        { code: 'EXPRESS', nameBn: 'এক্সপ্রেস অডিট', price: 1500, timeBn: '২ ঘণ্টা', timeSub: 'পেমেন্ট যাচাইয়ের পর ঘড়ি শুরু' },
        { code: 'EMBASSY', nameBn: 'এক্সপার্ট রিভিউ', price: 3000, timeBn: '১২ ঘণ্টা', timeSub: 'অবসরপ্রাপ্ত ইমিগ্রেশন অফিসার' },
      ];
  const pkgFor = (code: string) => packages.find((p) => p.code === code) || {};

  const steps = [
    {
      icon: <Upload className="w-7 h-7 text-amber-500" />,
      title: '১. কাগজের ছবি তুলুন — সাইন-আপ ছাড়াই',
      desc: 'এজেন্সি বা দালাল যে ভিসা/নথি দিয়েছে, তার পরিষ্কার ছবি তুলে দিন। কোন দেশ, ভিসার ধরন বেছে নিন — অ্যাকাউন্ট খোলার কোনো ঝামেলা নেই।',
    },
    {
      icon: <Sparkles className="w-7 h-7 text-emerald-500" />,
      title: '২. সঙ্গে সঙ্গে ফ্রি প্রাথমিক স্ক্যান',
      desc: 'AI নথিটি দেখে সঙ্গে সঙ্গে ঝুঁকির স্কোর ও স্পষ্ট সতর্কতা দেখায় — এক টাকা দেওয়ার আগেই।',
    },
    {
      icon: <CreditCard className="w-7 h-7 text-cyan-500" />,
      title: '৩. প্যাকেজ বেছে পেমেন্ট',
      desc: 'অ্যাকাউন্ট ছাড়াই পেমেন্ট করা যায় — চাইলে পরে অ্যাকাউন্ট খুলে রিপোর্ট সংরক্ষণ করুন। রেগুলার ৳৫০০ · এক্সপ্রেস ৳১,৫০০ · এক্সপার্ট ৳৩,০০০ — বিকাশ মার্চেন্ট পেমেন্টে।',
    },
    {
      icon: <FileCheck className="w-7 h-7 text-indigo-500" />,
      title: '৪. পূর্ণ রিপোর্ট হাতে',
      desc: 'বিস্তারিত ফলাফল, ঝুঁকির কারণ আর পরের করণীয় — ড্যাশবোর্ডে ডাউনলোড বা প্রিন্ট করে যেকোনো মানুষের সাথে দেখাতে পারবেন।',
    },
  ];

  const faqs = [
    {
      q: 'এই রিপোর্ট কি সরকারি সত্যায়ন?',
      a: 'না, এবং আমরা সেটা সোজা বলে দিচ্ছি। আমরা কোনো দূতাবাস, ইমিগ্রেশন বা সরকারি ভিসা ডেটাবেসের সাথে যুক্ত নই। রিপোর্ট মানে — AI বিশ্লেষণ ও সরকারি প্রকাশ্য তথ্যের (BMET/oep.gov.bd) ভিত্তিতে একটি সৎ মতামত। চূড়ান্ত সিদ্ধান্ত আপনারই; বড় টাকা দেওয়ার আগে অবশ্যই নিজে যাচাই করুন।',
    },
    {
      q: 'সাইন-আপ করতে হবে কি?',
      a: 'লাগে না। ছবি তুলে পাঠান, প্রাথমিক স্ক্যান দেখুন, পেমেন্টও অ্যাকাউন্ট ছাড়াই করুন। অ্যাকাউন্ট শুধু তখনই দরকার যদি রিপোর্টটি ড্যাশবোর্ডে সংরক্ষিত রাখতে চান (ঐচ্ছিক)।',
    },
    {
      q: 'এজেন্সির লাইসেন্স যাচাই কি সত্যিই ফ্রি?',
      a: 'হ্যাঁ — সম্পূর্ণ ফ্রি, লগইনও লাগে না। এজেন্সির নাম বা RL নম্বর লিখলেই সরকারি oep.gov.bd (BMET) তালিকা থেকে লাইসেন্স আছে কি না, সক্রিয় কি না — সঙ্গে সঙ্গে দেখতে পাবেন।',
    },
    {
      q: 'টাকা দিয়ে ঠকে গেলে কী হবে?',
      a: 'দুইটা প্রতিশ্রুতি আমাদের: (১) আমরা আগেই বলে দিই কাগজটা যাচাই করা সম্ভব কি না — সম্ভব না হলে পেমেন্টই লাগবে না। (২) রিপোর্টে যা লেখা আছে তা যদি ভুল প্রমাণ হয়, পেমেন্টের ২৪ ঘণ্টার মধ্যে জানালে টাকা ফেরত। আমরা ভিসা অনুমোদনের নিশ্চয়তা দিই না — শুধু কাগজের সত্যতা নিয়ে সৎ মতামত দিই।',
    },
    {
      q: 'আমার ছবি ও তথ্য কি গোপন থাকবে?',
      a: 'আপনার ছবি শুধু যাচাইয়ের কাজেই লাগে — বিশ্লেষণের জন্য AI (Google Gemini)-কে পাঠানো হয়, কিন্তু কারও কাছে বেচা হয় না, বিজ্ঞাপনে ব্যবহার হয় না। সাইন-আপ ছাড়া জমা দেওয়া ফাইল ৩০ দিন পরে স্বয়ংক্রিয়ভাবে মুছে যায়।',
    },
    {
      q: 'পেমেন্ট কীভাবে করব?',
      a: 'প্যানেলে দেওয়া বিকাশ মার্চেন্ট নম্বরে ফি পাঠিয়ে ট্রানজেকশন আইডি (TrxID) সাইটে বসিয়ে দিন। আমরা যাচাই করে রিপোর্ট খুলে দিই। পেমেন্টের আগেই ফ্রি স্ক্যানটি দেখা যায় — তাই আগে বুঝে নিন, পরে টাকা দিন।',
    },
    {
      q: 'রিপোর্ট কতটা নির্ভরযোগ্য?',
      a: 'আমরা যা পাই ঠিক তা-ই লিখি — বাড়িয়ে বলি না। কোথাও তথ্য যথেষ্ট না থাকলে সেটাও স্পষ্টভাবে লেখা হয়, যাতে আপনি নিজে সিদ্ধান্ত নিতে পারেন। একই কাগজের স্কোর সময়ে সময়ে কিছুটা বদলাতে পারে — এটি স্বাভাবিক।',
    },
  ];

  const contact = info?.contact || {};
  const waNumber = String(contact.whatsapp || '').replace(/[^0-9]/g, '').replace(/^0+/, '').replace(/^(?!880)/, '880');
  const telNumber = String(contact.phone || '').replace(/[^0-9+]/g, '');

  return (
    <div className="flex flex-col pb-20 md:pb-0">
      {/* মোবাইলে সবসময় হাতের কাছে মূল বাটন (ফর্ম দেখা গেলে লুকিয়ে যায়, যাতে জমা-বাটনে চাপ লাগে) */}
      {showCta && (
        <a
          href="#check-engine"
          className="md:hidden fixed z-40 bottom-3 left-3 right-[76px] bg-amber-500 text-slate-900 text-center font-black text-[15px] py-3.5 rounded-2xl shadow-[0_10px_30px_rgba(0,0,0,0.45)] active:scale-95"
          onClick={() => { try { (window as any).gtag?.("event", "cta_click", { cta: "sticky" }); } catch {} }}
        >
          কাগজ যাচাই শুরু করুন — ৳৫০০ থেকে
        </a>
      )}
      {/* ================= হিরো ================= */}
      <section className="relative pt-6 md:pt-24 pb-10 md:pb-16 px-4 overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-full opacity-20 pointer-events-none">
          <div className="absolute top-1/4 left-1/4 w-[300px] md:w-[500px] h-[300px] md:h-[500px] bg-amber-500 rounded-full blur-[100px] md:blur-[150px]"></div>
          <div className="absolute bottom-1/4 right-1/4 w-[300px] md:w-[500px] h-[300px] md:h-[500px] bg-blue-600 rounded-full blur-[100px] md:blur-[150px]"></div>
        </div>

        <div className="max-w-7xl mx-auto relative z-10 grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-12 items-center">
          {/* বাঁ দিক — কথা */}
          <div className="text-center lg:text-left">
            <div className="inline-flex items-center justify-center gap-3 bg-white/5 backdrop-blur-xl px-4 md:px-6 h-11 rounded-full border border-white/10 shadow-2xl mb-6">
              <ShieldAlert className={`w-4 h-4 md:w-5 md:h-5 transition-colors duration-700 ${trustTaglines[taglineIndex].color}`} />
              <span className={`uppercase tracking-widest text-[10px] md:text-[12px] font-black transition-colors duration-700 ${trustTaglines[taglineIndex].color}`}>
                {trustTaglines[taglineIndex].text}
              </span>
            </div>

            <h1 className="text-[26px] md:text-5xl xl:text-6xl font-black mb-4 md:mb-5 leading-[1.25] text-white tracking-tight">
              দালালের কথায় নয় —<br />
              <span className="text-amber-500">কাগজ যাচাই করে</span> তারপর পা বাড়ান
            </h1>

            <p className="text-[15px] md:text-xl text-slate-300 mb-5 md:mb-8 leading-[1.7] md:leading-relaxed font-medium max-w-xl mx-auto lg:mx-0">
              <span className="block">
                বিদেশে যাওয়ার আগে ভিসা সংক্রান্ত নথিপত্র যাচাইয়ের নির্ভরযোগ্য অনলাইন প্লাটফর্ম।
              </span>
              <span className="block mt-2.5 text-[13.5px] md:text-inherit">
                প্রতিদিন হাজারো মানুষ <b className="text-amber-400">ভুয়া কাগজে সর্বস্বান্ত</b> হচ্ছেন — টাকা দেওয়ার আগে জেনে নিন।
                <span className="hidden md:inline"> লাইসেন্সবিহীন ভুয়া এজেন্সি ও দালালের খপ্পরে পড়ে নিঃস্ব হচ্ছেন হাজারো মানুষ — তাদের পরবর্তী শিকার আপনি নন তো?</span>
              </span>
              <span className="hidden md:block mt-2.5 text-white font-semibold">
                জানতে হলে এজেন্সি বা দালালের তথ্য ও তার দেওয়া ভিসা সংক্রান্ত কাগজপত্র যাচাই করুন।
              </span>
            </p>

            <div className="flex flex-col items-stretch sm:items-start gap-3 mb-7">
              <a
                href="#check-engine"
                onClick={() => { try { (window as any).gtag?.("event", "cta_click", { cta: "hero" }); } catch {} }}
                className="bg-amber-500 text-slate-900 px-7 md:px-10 py-5 md:py-6 rounded-2xl font-black text-lg md:text-xl hover:bg-amber-400 transition-all flex items-center justify-center gap-3 shadow-[0_20px_50px_rgba(245,158,11,0.35)] active:scale-95"
              >
                <FileCheck className="w-6 h-6" />
                কাগজের ছবি দিন — ফ্রি স্ক্যান
              </a>
              <p className="text-[11px] md:text-xs font-bold text-slate-400 flex flex-wrap items-center gap-x-4 gap-y-1 justify-center sm:justify-start">
                <span className="flex items-center gap-1.5">
                  <BadgeCheck className="w-4 h-4 text-emerald-400" /> অ্যাকাউন্ট খোলার দরকার নেই
                </span>
                <span className="flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-400" /> প্রথমে ফ্রি স্ক্যান, পরে পেমেন্ট · যাচাই সম্ভব না হলে টাকা নেই
                </span>
              </p>
              <a
                href="https://wa.me/8801738239846?text=%E0%A6%86%E0%A6%B8%E0%A6%B8%E0%A6%BE%E0%A6%B2%E0%A6%BE%E0%A6%AE%E0%A7%81%20%E0%A6%86%E0%A6%B2%E0%A6%BE%E0%A6%87%E0%A6%95%E0%A7%81%E0%A6%AE%2C%20%E0%A6%86%E0%A6%AE%E0%A6%BE%E0%A6%B0%20%E0%A6%AD%E0%A6%BF%E0%A6%B8%E0%A6%BE%E0%A6%B0%20%E0%A6%95%E0%A6%BE%E0%A6%97%E0%A6%9C%20%E0%A6%AF%E0%A6%BE%E0%A6%9A%E0%A6%BE%E0%A6%87%20%E0%A6%95%E0%A6%B0%E0%A6%BE%E0%A6%A4%E0%A7%87%20%E0%A6%9A%E0%A6%BE%E0%A6%87%E0%A5%A4%20%E0%A6%95%E0%A7%80%20%E0%A6%95%E0%A7%80%20%E0%A6%B2%E0%A6%BE%E0%A6%97%E0%A6%AC%E0%A7%87%20%E0%A6%9C%E0%A6%BE%E0%A6%A8%E0%A6%BE%E0%A6%AC%E0%A7%87%E0%A6%A8%3F"
                onClick={() => { try { (window as any).gtag?.("event", "whatsapp_click", { from: "hero" }); } catch {} }}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-center gap-2 border border-emerald-500/50 text-emerald-300 font-bold text-[13.5px] py-3 rounded-2xl hover:bg-emerald-500/10 transition-colors"
              >
                💬 হোয়াটসঅ্যাপে এক প্রশ্ন করুন — সাথে সাথে উত্তর
              </a>
              <a
                href="#check-engine"
                className="text-[12px] md:text-sm font-bold text-emerald-300 hover:text-emerald-200 underline decoration-dotted underline-offset-4 text-center sm:text-left"
              >
                <ShieldCheck className="inline w-4 h-4 mr-1.5 -mt-0.5" />
                শুধু এজেন্সির লাইসেন্স যাচাই করবেন? — ফ্রি
              </a>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 justify-center lg:justify-start text-[11px] md:text-xs font-bold text-slate-400">
              {info?.licences?.total ? (
                <span className="flex items-center gap-1.5">
                  <BadgeCheck className="w-4 h-4 text-emerald-400" />
                  {info.licences.total.toLocaleString('bn-BD')} এজেন্সির সরকারি তালিকা
                </span>
              ) : null}
              <span className="flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-amber-400" /> পেমেন্টের আগেই ফ্রি স্ক্যান
              </span>
              <button onClick={() => setShowHowItWorks(true)} className="underline decoration-dotted hover:text-slate-200">
                কীভাবে কাজ করে?
              </button>
            </div>
          </div>

          {/* ডান দিক — চেকার ইঞ্জিন */}
          <div id="check-engine" className="scroll-mt-24">
            <CheckEngine compact triggerToast={triggerToast} onNeedAccount={onNeedAccount} initialTab="AUDIT" />
          </div>
        </div>
      </section>

      {/* ================= আমাদের লক্ষ্য ================= */}
      <section className="py-16 md:py-20 px-4 bg-white/[0.02] border-y border-white/5">
        <div className="max-w-4xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 bg-rose-500/10 border border-rose-500/25 text-rose-300 px-4 py-2 rounded-full text-[11px] font-black uppercase tracking-widest mb-6">
            <ShieldAlert className="w-4 h-4" /> কেন এই প্লাটফর্ম
          </div>
          <h2 className="text-2xl md:text-4xl font-black text-white mb-6 leading-snug">যে প্রশ্নটা কেউ জিজ্ঞেস করতে চায় না</h2>
          <p className="text-slate-300 text-sm md:text-lg leading-relaxed font-medium text-left md:text-center">
            প্রতিদিন হাজারো বাঙালি বিদেশে কাজের স্বপ্ন নিয়ে ট্রাভেল এজেন্সি ও দালালের হাতে কোটি কোটি টাকা তুলে দেন।
            অনেক ক্ষেত্রেই নথিপত্র ভুয়া, ভিসা জাল — আর স্বপ্নভঙ্গের সাথে জড়িয়ে যায় সারা জীবনের ঋণ। আগে জানার
            নির্ভরযোগ্য কোনো উপায় না থাকায় তারা ঠকতে ঠকতেই শেখে।
          </p>
          <p className="text-white text-base md:text-xl font-black leading-relaxed mt-6 bg-amber-500/10 border border-amber-500/25 rounded-2xl p-5 md:p-6">
            VisaChecker BD ঠিক সেই ফাঁকটুকু ভরতে এসেছে — যেন বিদেশে যাওয়ার স্বপ্ন কেউ জাল কাগজে বেচে না দিতে পারে,
            আর আপনার কষ্টের টাকা প্রতারকের পকেটে না যায়।
          </p>
        </div>
      </section>

      {/* ================= রিপোর্টে কী থাকে + নিশ্চয়তা (দামের আগে) ================= */}
      <section className="py-14 md:py-20 px-4">
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-8">
            <h2 className="text-2xl md:text-4xl font-black text-white mb-3">৳৫০০-এ আপনি ঠিক কী পাবেন</h2>
            <p className="text-slate-400 font-medium md:text-lg">কোনো অস্পষ্ট প্রতিশ্রুতি নয় — রিপোর্টে যা থাকবে, আগেই দেখে নিন।</p>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            {[
              { t: 'স্পষ্ট রায়', d: 'কাগজটি বিশ্বাসযোগ্য, সন্দেহজনক, নাকি প্রতারণার লক্ষণ আছে — এক লাইনে।' },
              { t: 'সমস্যার পূর্ণ তালিকা', d: 'কোথায় তথ্য মিলছে না, কোন সিল/লেখা/তারিখ অসঙ্গত — এক এক করে।' },
              { t: 'এজেন্সির সরকারি মিল', d: 'নাম ও RL নম্বর BMET/oep.gov.bd তালিকার সঙ্গে মিলিয়ে দেখা।' },
              { t: 'পরের ধাপ', d: 'এখন কী করবেন — কোথায় অভিযোগ, কী কাগজ চাইবেন, কত দিনে।' },
              { t: 'রিপোর্ট ডেলিভারি', d: 'এই পাতাতেই খুলে যাবে, সাথে ফোনে হোয়াটসঅ্যাপ বার্তা।' },
              { t: 'সৎ সীমা', d: 'আমরা দূতাবাস নই — ভিসা অনুমোদনের নিশ্চয়তা দিই না; কাগজের সত্যতা নিয়ে মতামত দিই।' },
            ].map((x) => (
              <div key={x.t} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <p className="text-white font-black text-[14px] mb-1">✓ {x.t}</p>
                <p className="text-slate-400 text-[12.5px] leading-relaxed">{x.d}</p>
              </div>
            ))}
          </div>
          <div className="mt-5 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 md:p-5 text-center">
            <p className="text-emerald-200 font-bold text-[13.5px] leading-relaxed">
              <b>নিশ্চয়তা:</b> কাগজটি যাচাই করা সম্ভব না হলে পেমেন্টই লাগবে না · রিপোর্ট ভুল প্রমাণ হলে <b>২৪ ঘণ্টার মধ্যে টাকা ফেরত</b>
            </p>
            <p className="text-slate-400 text-[12px] mt-1.5">নমুনা রিপোর্ট (ব্যক্তিগত তথ্য ঢাকা) দেখতে চাইলে হোয়াটসঅ্যাপে চেয়ে নিন।</p>
          </div>
        </div>
      </section>

      {/* ================= প্যাকেজ ও দাম ================= */}
      <section id="pricing" className="py-16 md:py-24 px-4 scroll-mt-24">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-2xl md:text-4xl font-black text-white mb-4 uppercase tracking-tight">প্যাকেজ ও মূল্য</h2>
            <div className="w-20 h-1.5 bg-amber-500 mx-auto rounded-full"></div>
            <p className="mt-5 text-slate-400 font-medium md:text-lg max-w-2xl mx-auto">
              সবার আগে ফ্রি স্ক্যানটি দেখুন — তারপর যেটা আপনার দরকার, সেটাই নিন। কোনো লুকানো খরচ নেই।
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {['REGULAR', 'EXPRESS', 'EMBASSY'].map((code, i) => {
              const p = pkgFor(code);
              const best = i === 0;
              return (
                <div
                  key={code}
                  className={`relative rounded-[2rem] p-7 md:p-8 border flex flex-col ${
                    best ? 'bg-amber-500/10 border-amber-500/40' : 'bg-slate-900/40 border-white/10'
                  }`}
                >
                  {best && (
                    <span className="absolute -top-3 left-7 bg-amber-500 text-slate-900 text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full">
                      সবচেয়ে জনপ্রিয়
                    </span>
                  )}
                  <h3 className="text-xl md:text-2xl font-black text-white">{p.nameBn || p.nameEn || code}</h3>
                  <div className="flex items-end gap-2 mt-4">
                    <span className="text-4xl md:text-5xl font-black text-amber-400">৳{(p.price || 0).toLocaleString('bn-BD')}</span>
                    <span className="text-xs font-bold text-slate-400 mb-2">/ কাগজ</span>
                  </div>
                  <p className="text-xs font-bold text-emerald-400 mt-3 flex items-center gap-2">
                    <Timer className="w-4 h-4" /> {p.timeBn || '—'} · {p.timeSub || ''}
                  </p>
                  <ul className="mt-5 space-y-2 text-[13px] text-slate-300 font-medium flex-1">
                    <li>• পেমেন্টের আগেই বিনামূল্যে প্রাথমিক স্ক্যান</li>
                    <li>• ঝুঁকির কারণ ও পরের করণীয় — সহজ বাংলায়</li>
                    <li>
                      • {code === 'EMBASSY'
                        ? 'অবসরপ্রাপ্ত ইমিগ্রেশন অফিসারের নিজ হাতে রিভিউ'
                        : code === 'EXPRESS'
                        ? '২ ঘণ্টায় পূর্ণ রিপোর্ট'
                        : '২৪ ঘণ্টায় পূর্ণ রিপোর্ট'}
                    </li>
                    <li>• এজেন্সির সরকারি oep.gov.bd লাইসেন্স মিলিয়ে দেখা</li>
                    <li>• ড্যাশবোর্ডে চ্যাট সাপোর্ট</li>
                  </ul>
                  <a
                    href="#check-engine"
                    onClick={() => {
                      try { window.dispatchEvent(new CustomEvent('vc:select-package', { detail: code })); } catch {}
                      try { (window as any).gtag?.("event", "cta_click", { cta: "package" }); } catch {}
                    }}
                    className={`mt-6 py-4 rounded-2xl font-black text-sm text-center transition-all active:scale-95 ${
                      best ? 'bg-amber-500 text-slate-900 hover:bg-amber-400' : 'bg-white/5 border border-white/10 text-white hover:bg-white/10'
                    }`}
                  >
                    এই প্যাকেজে যাচাই করান
                  </a>
                </div>
              );
            })}
          </div>
          <p className="text-center text-[11px] text-slate-500 font-semibold mt-6">
            পেমেন্ট: বিকাশ মার্চেন্ট পেমেন্ট {info?.paymentNumber ? `(${info.paymentNumber})` : ''} · ট্রানজেকশন আইডি দিলে যাচাই করে রিপোর্ট ছেড়ে দেওয়া হয়
          </p>
        </div>
      </section>

      {/* ================= ৪ ধাপে কাজ ================= */}
      <section id="how" className="py-16 md:py-24 px-4 bg-white/[0.02] border-y border-white/5 scroll-mt-24">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-2xl md:text-4xl font-black text-white mb-4 uppercase tracking-tight">কীভাবে কাজ করে</h2>
            <div className="w-20 h-1.5 bg-amber-500 mx-auto rounded-full"></div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
            {steps.map((s, i) => (
              <div key={i} className="bg-slate-900/40 border border-white/10 rounded-[1.75rem] p-6">
                <div className="w-14 h-14 bg-white/5 rounded-2xl flex items-center justify-center mb-5 border border-white/10">
                  {s.icon}
                </div>
                <h3 className="text-base md:text-lg font-black text-white mb-3 leading-snug">{s.title}</h3>
                <p className="text-[13px] text-slate-400 leading-relaxed font-medium">{s.desc}</p>
              </div>
            ))}
          </div>
          <div className="text-center mt-10">
            <button
              onClick={() => setShowHowItWorks(true)}
              className="bg-white/5 border border-white/10 hover:bg-white/10 text-white px-7 py-4 rounded-2xl font-bold text-sm"
            >
              বিস্তারিত দেখুন
            </button>
          </div>
        </div>
      </section>

      {/* ================= আমাদের বিশেষত্ব + সরকারি হিসাব ================= */}
      <section className="py-16 md:py-24 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-2xl md:text-4xl font-black text-white mb-4 uppercase tracking-tight">আমাদের বিশেষত্ব</h2>
            <div className="w-20 h-1.5 bg-amber-500 mx-auto rounded-full"></div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {BENGALI_STRINGS.features.map((f, idx) => (
              <div key={idx} className="relative h-full bg-slate-900/40 backdrop-blur-xl p-7 md:p-9 rounded-[2rem] border border-white/5 flex flex-col">
                <div className="w-14 h-14 bg-gradient-to-br from-amber-400 to-amber-600 rounded-2xl flex items-center justify-center mb-6 shadow-2xl shadow-amber-500/20">
                  {idx === 0 && <ShieldCheck className="w-7 h-7 text-slate-900" />}
                  {idx === 1 && <Timer className="w-7 h-7 text-slate-900" />}
                  {idx === 2 && <Cpu className="w-7 h-7 text-slate-900" />}
                </div>
                <h3 className="text-xl md:text-2xl font-black mb-3 text-white tracking-tight">{f.title}</h3>
                <p className="text-slate-400 leading-relaxed font-medium text-sm md:text-base">{f.desc}</p>
              </div>
            ))}
          </div>

          {info?.licences?.total ? (
            <div className="mt-12 grid grid-cols-1 sm:grid-cols-3 gap-5">
              <div className="bg-white/5 border border-white/10 rounded-3xl p-6 text-center">
                <div className="text-3xl md:text-4xl font-black text-white">{info.licences.total.toLocaleString('bn-BD')}</div>
                <div className="text-[11px] font-bold text-slate-400 uppercase tracking-widest mt-2">সরকারি তালিকায় নিবন্ধিত এজেন্সি</div>
              </div>
              <div className="bg-rose-500/10 border border-rose-500/30 rounded-3xl p-6 text-center">
                <div className="text-3xl md:text-4xl font-black text-rose-400">{info.licences.notActive.toLocaleString('bn-BD')}</div>
                <div className="text-[11px] font-bold text-rose-200/80 uppercase tracking-widest mt-2">যাদের লাইসেন্স সক্রিয় নয়</div>
              </div>
              <div className="bg-white/5 border border-white/10 rounded-3xl p-6 text-center">
                <div className="text-3xl md:text-4xl font-black text-emerald-400">ফ্রি</div>
                <div className="text-[11px] font-bold text-slate-400 uppercase tracking-widest mt-2">এজেন্সি যাচাই — লগইন ছাড়াই</div>
              </div>
            </div>
          ) : null}

          <div className="mt-8 bg-white/5 border border-white/10 rounded-2xl p-5 max-w-3xl mx-auto">
            <p className="text-[11px] md:text-xs text-slate-400 leading-relaxed font-medium text-center">
              <b className="text-slate-200">সৎ কথা:</b> আমরা কোনো দূতাবাস, ইমিগ্রেশন বা সরকারি ভিসা ডেটাবেসের সাথে যুক্ত নই।
              রিপোর্ট একটি মতামত — AI বিশ্লেষণ ও সরকারি পাবলিক তথ্যের (BMET/oep.gov.bd) সমন্বয়ে তৈরি। এজেন্সি যাচাইয়ের
              তথ্য সরকারি তালিকা হুবহু; কোনো প্রতিষ্ঠানের বিরুদ্ধে নিজেদের অভিযোগ নয়।
            </p>
          </div>
        </div>
      </section>

      {/* ================= সাধারণ প্রশ্ন ================= */}
      <section id="faq" className="py-16 md:py-24 px-4 bg-white/[0.02] border-y border-white/5 scroll-mt-24">
        <div className="max-w-3xl mx-auto">
          <div className="text-center mb-10">
            <h2 className="text-2xl md:text-4xl font-black text-white mb-4 uppercase tracking-tight">সাধারণ প্রশ্ন</h2>
            <div className="w-20 h-1.5 bg-amber-500 mx-auto rounded-full"></div>
          </div>
          <div className="space-y-3">
            {faqs.map((f, i) => (
              <div key={i} className="bg-slate-900/40 border border-white/10 rounded-2xl overflow-hidden">
                <button
                  onClick={() => setOpenFaq(openFaq === i ? null : i)}
                  className="w-full flex items-center justify-between gap-4 p-5 text-left"
                >
                  <span className="font-black text-white text-sm md:text-base flex items-center gap-3">
                    <HelpCircle className="w-4 h-4 text-amber-400 shrink-0" /> {f.q}
                  </span>
                  <span className="text-amber-400 text-xl font-black shrink-0">{openFaq === i ? '−' : '+'}</span>
                </button>
                {openFaq === i && (
                  <p className="px-5 pb-5 text-[13px] md:text-sm text-slate-400 leading-relaxed font-medium">{f.a}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ================= যোগাযোগ ================= */}
      <section id="contact" className="py-16 md:py-20 px-4 scroll-mt-24">
        <div className="max-w-3xl mx-auto bg-gradient-to-br from-amber-500 to-amber-600 rounded-[2rem] md:rounded-[3rem] p-8 md:p-14 text-center text-slate-900 shadow-[0_50px_100px_rgba(245,158,11,0.2)] relative overflow-hidden">
          <FileText className="absolute top-0 right-0 w-60 h-60 text-slate-900 opacity-5 -mr-12 -mt-12" />
          <h2 className="text-2xl md:text-4xl font-black mb-4 relative z-10 leading-tight">
            বুঝতে পারছেন না কোথা থেকে শুরু করবেন?
          </h2>
          <p className="text-base md:text-lg font-bold mb-8 relative z-10 opacity-90 max-w-xl mx-auto">
            সরাসরি কথা বলুন — কাগজ জমা দেওয়ার আগে যেকোনো প্রশ্ন করতে পারেন।
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center relative z-10">
            {waNumber ? (
              <a
                href={`https://wa.me/${waNumber}`}
                target="_blank"
                rel="noreferrer"
                className="bg-slate-900 text-white px-8 py-4 rounded-2xl font-black text-base hover:bg-slate-800 transition-all flex items-center justify-center gap-3"
              >
                <MessageCircle className="w-5 h-5 text-emerald-400" /> হোয়াটসঅ্যাপে লিখুন
              </a>
            ) : null}
            {telNumber ? (
              <a
                href={`tel:${telNumber}`}
                className="bg-white text-slate-900 px-8 py-4 rounded-2xl font-black text-base hover:bg-slate-100 transition-all flex items-center justify-center gap-3"
              >
                <Phone className="w-5 h-5" /> {contact.phone}
              </a>
            ) : null}
            {!waNumber && !telNumber && (
              <a
                href="#check-engine"
                className="bg-slate-900 text-white px-8 py-4 rounded-2xl font-black text-base hover:bg-slate-800 transition-all flex items-center justify-center gap-3"
                onClick={() => { try { (window as any).gtag?.("event", "cta_click", { cta: "bottom" }); } catch {} }}
              >
                <Search className="w-5 h-5 text-amber-400" /> এখনই কাগজ যাচাই করুন
              </a>
            )}
          </div>
          {!waNumber && !telNumber && (
            <p className="text-[11px] font-bold mt-4 relative z-10 opacity-70">
              (যোগাযোগের নম্বর সেট করা হলে এখানে হোয়াটসঅ্যাপ ও কল বাটন দেখা যাবে)
            </p>
          )}
        </div>
      </section>

      {/* ================= অডিট শুরু (পুরনো সিটিএ) ================= */}
      <section className="py-14 md:py-20 px-4">
        <div className="max-w-4xl mx-auto text-center">
          <h2 className="text-xl md:text-3xl font-black text-white mb-5 leading-snug">
            আজ না যাচাই করলে, কাল হয়তো টাকা ফেরানোর কেউ থাকবে না।
          </h2>
          <button
            onClick={onStart}
            className="bg-white text-slate-900 px-9 md:px-12 py-5 md:py-6 rounded-2xl font-black text-base md:text-lg hover:bg-slate-100 transition-all shadow-2xl active:scale-95 inline-flex items-center gap-3"
          >
            {BENGALI_STRINGS.getStarted}
            <ArrowRight className="w-5 h-5" />
          </button>
          <p className="text-[11px] text-slate-500 font-semibold mt-4">
            সাইন-আপ ছাড়াই জমা দেওয়া যায় · ফ্রি প্রাথমিক স্ক্যান · অ্যাকাউন্ট ছাড়াই পেমেন্ট
          </p>
        </div>
      </section>

      {/* ================= কীভাবে কাজ করে (মডাল) ================= */}
      {showHowItWorks && (
        <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-2xl z-[200] flex items-center justify-center p-4">
          <div className="bg-white rounded-[2rem] md:rounded-[3rem] w-full max-w-4xl shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-300 flex flex-col max-h-[90vh] text-slate-900">
            <div className="bg-slate-900 p-6 md:p-8 text-white flex justify-between items-center shrink-0">
              <div className="flex items-center gap-4">
                <div className="bg-amber-500 p-2 md:p-2.5 rounded-xl">
                  <ShieldAlert className="w-5 md:w-6 h-5 md:h-6 text-slate-900" />
                </div>
                <div>
                  <h2 className="text-xl md:text-2xl font-black tracking-tight uppercase">ভিসা যাচাইকরণ প্রক্রিয়া</h2>
                  <p className="text-slate-400 text-[10px] md:text-xs font-bold uppercase tracking-widest mt-1">
                    ৪টি সহজ ধাপে নিশ্চিত করুন
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowHowItWorks(false)}
                className="text-slate-400 hover:text-white bg-white/5 p-2 rounded-full transition-colors"
                aria-label="বন্ধ করুন"
              >
                <X className="w-5 md:w-6 h-5 md:h-6" />
              </button>
            </div>

            <div className="p-6 md:p-12 overflow-y-auto custom-scrollbar flex-1 bg-slate-50 text-slate-900">
              <div className="relative space-y-8 md:space-y-10 max-w-2xl mx-auto">
                <div className="absolute left-[27px] md:left-[31px] top-6 bottom-6 w-1 bg-slate-200"></div>
                {steps.map((step, index) => (
                  <div key={index} className="relative flex items-start gap-6 md:gap-8">
                    <div className="z-10 bg-slate-900 text-white w-14 md:w-16 h-14 md:h-16 rounded-2xl flex items-center justify-center font-black text-lg md:text-xl shrink-0 shadow-xl">
                      {index + 1}
                    </div>
                    <div className="flex-1 bg-white p-5 md:p-7 rounded-2xl md:rounded-3xl border border-slate-100 text-slate-900">
                      <div className="flex items-center gap-4 mb-3">
                        <div className="p-2 bg-slate-50 rounded-2xl">{step.icon}</div>
                        <h3 className="text-base md:text-xl font-black text-slate-900">{step.title}</h3>
                      </div>
                      <p className="text-slate-500 leading-relaxed font-medium text-sm md:text-base">{step.desc}</p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-10 md:mt-14 text-center bg-blue-50 p-7 md:p-9 rounded-[2rem] border border-blue-100 max-w-2xl mx-auto text-slate-900">
                <h4 className="font-black text-blue-900 mb-3 text-base md:text-xl">আপনার নিরাপত্তা আমাদের অগ্রাধিকার</h4>
                <p className="text-blue-700 leading-relaxed font-medium text-sm md:text-base">
                  আমরা সরাসরি কোনো দূতাবাসের সাথে জড়িত নই। আমাদের অডিট রিপোর্টটি AI বিশ্লেষণ এবং সরকারি উন্মুক্ত তথ্যের
                  ভিত্তিতে তৈরি। কোনো প্রকার লেনদেন করার আগে অবশ্যই রিপোর্টটি ভালো করে পড়ুন।
                </p>
              </div>
            </div>

            <div className="p-6 md:p-8 bg-white border-t border-slate-100 flex justify-center shrink-0">
              <button
                onClick={() => {
                  setShowHowItWorks(false);
                  document.getElementById('check-engine')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }}
                className="w-full sm:w-auto bg-amber-500 text-slate-900 px-10 md:px-12 py-4 md:py-5 rounded-2xl font-black text-base md:text-lg hover:bg-amber-400 transition-all shadow-xl active:scale-95 flex items-center justify-center gap-3"
              >
                যাচাই শুরু করুন
                <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default LandingPage;
