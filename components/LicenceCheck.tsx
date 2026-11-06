import React, { useEffect, useState } from 'react';
import {
  Search, ShieldCheck, ShieldAlert, ShieldX, Loader2, ExternalLink,
  Info, PhoneCall, MapPin, CalendarClock, Sparkles, Copy, Check
} from 'lucide-react';
import api from '../services/api';

interface LicenceCheckProps {
  onStartVerification?: () => void;
  triggerToast?: (msg: string) => void;
  /* SEO পাতার ভেতরে বসানোর সময়: নিজের প্যাডিং বাদ যায়, আর ভেতরের
     শিরোনাম <h1> থেকে <h2> হয় — পাতায় একটাই <h1> (নিবন্ধের) থাকে। */
  embed?: boolean;
}

type Result = {
  found: boolean;
  query?: string;
  rl_no?: string;
  name?: string;
  status?: string;
  status_bn?: string;
  risk?: string;
  valid_until?: string;
  phone?: string;
  address?: string;
  matched_by?: string;
  also_found?: string[];
  source?: string;
};

const RISK_STYLE: Record<string, { box: string; badge: string; icon: React.ReactNode; line: string }> = {
  LOW: {
    box: 'border-emerald-200 bg-emerald-50',
    badge: 'bg-emerald-600 text-white',
    icon: <ShieldCheck className="w-7 h-7 text-emerald-700" />,
    line: 'এই এজেন্সির লাইসেন্স সক্রিয় — সরকারি তালিকা অনুযায়ী এখন কাজ করার অনুমতি আছে। তবু কাগজ হাতে পাওয়ার পর সেটিও একবার যাচাই করে নিন।',
  },
  HIGH: {
    box: 'border-amber-200 bg-amber-50',
    badge: 'bg-amber-600 text-white',
    icon: <ShieldAlert className="w-7 h-7 text-amber-700" />,
    line: 'এই এজেন্সির লাইসেন্সের মেয়াদ শেষ। এদের মাধ্যমে টাকা দেওয়ার আগে খুব ভালো করে ভাবুন — সন্দেহ হলে BMET-এ সরাসরি ফোন করে মিলিয়ে নিন।',
  },
  CRITICAL: {
    box: 'border-red-200 bg-red-50',
    badge: 'bg-red-600 text-white',
    icon: <ShieldX className="w-7 h-7 text-red-700" />,
    line: 'সরকার এই লাইসেন্স বাতিল বা স্থগিত করেছে। এই এজেন্সিকে টাকা দেওয়া অত্যন্ত ঝুঁকিপূর্ণ — এখনই থামুন।',
  },
  UNKNOWN: {
    box: 'border-slate-300 bg-slate-50',
    badge: 'bg-slate-800 text-white',
    icon: <ShieldX className="w-7 h-7 text-slate-700" />,
    line: 'সরকারি লাইসেন্স তালিকায় এই নাম পাওয়া যায়নি — এটাই সবচেয়ে বড় সতর্ক সংকেত। টাকা দেওয়ার আগে অবশ্যই BMET-এ যাচাই করে নিন।',
  },
};

const LicenceCheck: React.FC<LicenceCheckProps> = ({ onStartVerification, triggerToast, embed }) => {
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(false);
  const [res, setRes] = useState<Result | null>(null);
  const [stats, setStats] = useState<any>(null);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    api.licenceStats().then(setStats).catch(() => {});
  }, []);

  const run = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const query = q.trim();
    if (query.length < 3) {
      setErr('অন্তত ৩টি অক্ষর লিখুন (এজেন্সির নাম বা RL নম্বর)।');
      return;
    }
    setErr(null);
    setLoading(true);
    setRes(null);
    try {
      const r = await api.licenceCheck(query);
      setRes(r as Result);
    } catch (e: any) {
      setErr(e?.message || 'খোঁজা যায়নি, আবার চেষ্টা করুন।');
    } finally {
      setLoading(false);
    }
  };

  const copy = (txt: string) => {
    navigator.clipboard?.writeText(txt);
    setCopied(true);
    triggerToast?.('কপি হয়েছে।');
    setTimeout(() => setCopied(false), 1500);
  };

  const style = RISK_STYLE[res?.risk || 'UNKNOWN'];
  /* embed মোডে শিরোনাম <h2> — নিবন্ধের <h1>-এর নিচে বসে, পাতায় একটাই H1 থাকে */
  const Heading = (embed ? 'h2' : 'h1') as 'h1' | 'h2';

  return (
    <div
      id="licence-check-tool"
      className={embed ? 'py-2' : 'max-w-3xl mx-auto px-4 py-10 md:py-16'}
    >
      <div className={embed ? 'text-left mb-6' : 'text-center mb-8'}>
        <div className="inline-flex items-center gap-2 bg-amber-500/10 border border-amber-500/30 text-amber-400 px-4 py-2 rounded-full text-[11px] font-black uppercase tracking-widest mb-5">
          <ShieldCheck className="w-4 h-4" /> ফ্রি সেবা — লগইন লাগবে না
        </div>
        <Heading
          className={
            embed
              ? 'text-xl md:text-2xl font-black text-white tracking-tight leading-tight'
              : 'text-3xl md:text-5xl font-black text-white tracking-tight leading-tight'
          }
        >
          আপনার এজেন্সির সরকারি লাইসেন্স আছে কি?
        </Heading>
        <p className={`text-slate-400 mt-4 text-sm md:text-base font-medium leading-relaxed ${embed ? 'max-w-none' : 'max-w-xl mx-auto'}`}>
          এজেন্সির নাম বা <b className="text-slate-200">RL নম্বর</b> লিখে ৩০ সেকেন্ডে দেখে নিন — জনশক্তি কর্মসংস্থান ও প্রশিক্ষণ
          ব্যুরোর (BMET) সরকারি তালিকা অনুযায়ী লাইসেন্স সক্রিয়, বাতিল, না মেয়াদোত্তীর্ণ। লগইন বা টাকা লাগে না।
        </p>
      </div>

      {stats && stats.total > 0 && (embed ? (
        /* SEO পাতায় (embed) তিনটি বড় কার্ড ফর্মটাকে ভাঁজের নিচে ঠেলে দেয় —
           তাই এক লাইনের সারসংক্ষেপ, তথ্য একই থাকে, ফর্ম উপরে থাকে। */
        <p className="text-[12px] md:text-[13px] text-slate-400 font-bold mb-4">
          সরকারি তালিকায় মোট <b className="text-white">{stats.total.toLocaleString('bn-BD')}</b> এজেন্সি · সক্রিয় নয়{' '}
          <b className="text-red-400">{stats.notActive.toLocaleString('bn-BD')}</b> ({stats.notActivePct}%)
        </p>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-8">
          <div className="bg-white/5 border border-white/10 rounded-2xl p-4 text-center">
            <p className="text-2xl font-black text-white">{stats.total.toLocaleString('bn-BD')}</p>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">মোট নিবন্ধিত এজেন্সি</p>
          </div>
          <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-4 text-center">
            <p className="text-2xl font-black text-red-400">{stats.notActive.toLocaleString('bn-BD')}</p>
            <p className="text-[10px] font-bold text-red-300/80 uppercase tracking-widest mt-1">সক্রিয় নয় (মেয়াদোত্তীর্ণ/বাতিল)</p>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-2xl p-4 text-center col-span-2 md:col-span-1">
            <p className="text-2xl font-black text-amber-400">{stats.notActivePct}%</p>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">শতকরা হিসাবে ঝুঁকিতে</p>
          </div>
        </div>
      ))}

      <form onSubmit={run} className="bg-white rounded-3xl p-3 md:p-4 shadow-2xl flex flex-col md:flex-row gap-3 text-slate-900">
        <div className="relative flex-1">
          <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
          <input
            id="licence-query-input"
            name="licenceQuery"
            type="text"
            aria-label="এজেন্সির নাম বা আরএল নম্বর"
            autoComplete="off"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="যেমন: RL1857  বা  1 Plus Overseas"
            className="w-full bg-slate-50 border-2 border-slate-100 focus:border-amber-500 focus:bg-white rounded-2xl pl-14 pr-4 py-5 outline-none font-bold text-slate-950 transition-all"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white px-8 py-5 rounded-2xl font-black text-sm uppercase tracking-widest transition-all active:scale-95 flex items-center justify-center gap-2"
        >
          {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'যাচাই করুন'}
        </button>
      </form>

      {err && <p className="text-red-400 text-sm font-bold mt-4 text-center">{err}</p>}

      {res && (
        <div className={`mt-6 rounded-3xl border-2 p-6 md:p-8 ${style.box} shadow-xl`}>
          <div className="flex items-start gap-4">
            <div className="shrink-0">{style.icon}</div>
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span className={`text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full ${style.badge}`}>
                  {res.found ? res.status_bn || res.status : 'তালিকায় নেই'}
                </span>
                {res.rl_no && (
                  <span className="text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full bg-white border border-slate-200 text-slate-700">
                    {res.rl_no}
                  </span>
                )}
              </div>

              <h2 className="text-xl md:text-2xl font-black text-slate-900 break-words">
                {res.found ? res.name : `“${res.query}” — এই নামে কোনো লাইসেন্স নেই`}
              </h2>

              <p className="text-sm text-slate-700 font-semibold mt-3 leading-relaxed">{style.line}</p>

              {res.found && (
                <div className="mt-4 space-y-2 text-sm">
                  {res.status_bn && (
                    <p className="text-slate-700">
                      <b>সরকারি অবস্থা:</b> {res.status}
                    </p>
                  )}
                  {res.valid_until && (
                    <p className="flex items-center gap-2 text-slate-700">
                      <CalendarClock className="w-4 h-4 text-slate-500" />
                      <b>মেয়াদ:</b> {res.valid_until}
                    </p>
                  )}
                  {res.phone && (
                    <p className="flex items-center gap-2 text-slate-700">
                      <PhoneCall className="w-4 h-4 text-slate-500" />
                      <b>ফোন:</b> {res.phone}
                    </p>
                  )}
                  {res.address && (
                    <p className="flex items-start gap-2 text-slate-700">
                      <MapPin className="w-4 h-4 text-slate-500 mt-1 shrink-0" />
                      <span>{res.address}</span>
                    </p>
                  )}
                  {res.matched_by === 'name' && (
                    <p className="text-[11px] text-slate-500 font-semibold italic">
                      নাম মিলিয়ে দেখানো হয়েছে — নিশ্চিত হতে RL নম্বর দিয়ে আবার যাচাই করুন।
                    </p>
                  )}
                  {res.also_found && res.also_found.length > 0 && (
                    <p className="text-[11px] text-slate-600 font-semibold">
                      একই মতো আরও নাম পাওয়া গেছে: {res.also_found.join(' · ')}
                    </p>
                  )}
                </div>
              )}

              {!res.found && (
                <div className="mt-4 bg-white/70 rounded-2xl p-4 border border-slate-200 text-slate-900">
                  <p className="text-sm text-slate-800 font-bold mb-2">এখন যা করবেন — ধাপে ধাপে</p>
                  <ul className="text-[13px] text-slate-700 space-y-1.5 font-medium list-disc list-inside">
                    <li>এখনই টাকা দেওয়া বন্ধ রাখুন — মৌখিক প্রতিশ্রুতিতে কান দেবেন না।</li>
                    <li>যে দালাল বা প্রতিনিধি আপনার সাথে কথা বলছে, তার নাম ও লাইসেন্স নম্বর লিখিতভাবে চান।</li>
                    <li>নাম ও নম্বর নিজে BMET-এ ফোন করে বা অফিসে গিয়ে মিলিয়ে নিন — তালিকায় না মেলা মানেই সবচেয়ে বড় ঝুঁকি।</li>
                  </ul>
                </div>
              )}

              {res.found && (
                <button
                  onClick={() => copy(`${res.rl_no} — ${res.name} — ${res.status} (oep.gov.bd)`)}
                  className="mt-5 inline-flex items-center gap-2 text-[11px] font-black uppercase tracking-widest bg-white border border-slate-200 hover:border-amber-400 px-4 py-2.5 rounded-xl text-slate-700 transition-colors"
                >
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  ফলাফল কপি করুন
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {res && onStartVerification && (
        <button
          onClick={onStartVerification}
          className="mt-6 w-full bg-amber-500 hover:bg-amber-400 text-slate-900 py-5 rounded-2xl font-black text-sm uppercase tracking-widest transition-all active:scale-95 shadow-xl shadow-amber-500/20 flex items-center justify-center gap-2"
        >
          <Sparkles className="w-5 h-5" /> আপনার ভিসার কাগজও যাচাই করান
        </button>
      )}

      <div className="mt-8 bg-white/5 border border-white/10 rounded-2xl p-5 flex gap-3">
        <Info className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
        <div className="text-[11px] text-slate-400 leading-relaxed font-medium">
          <p className="mb-2">
            <b className="text-slate-300">তথ্যের সূত্র:</b> জনশক্তি কর্মসংস্থান ও প্রশিক্ষণ ব্যুরো (BMET) —{' '}
            <a href="https://www.oep.gov.bd/agencies" target="_blank" rel="noreferrer" className="text-amber-400 hover:underline inline-flex items-center gap-1">
              oep.gov.bd/agencies <ExternalLink className="w-3 h-3" />
            </a>
            {stats?.updatedAt ? ` · হালনাগাদ: ${new Date(stats.updatedAt).toLocaleDateString('bn-BD')}` : ''}
          </p>
          <p>
            আমরা শুধু সরকারি তালিকা হুবহু দেখাচ্ছি — কোনো এজেন্সির বিরুদ্ধে নিজেরা কোনো অভিযোগ করছি না। এখানকার
            ফলাফল তথ্যের জন্য, আইনি পরামর্শ নয়। চূড়ান্ত সিদ্ধান্ত আপনার।
          </p>
        </div>
      </div>
    </div>
  );
};

export default LicenceCheck;
