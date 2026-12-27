import React, { useCallback, useEffect, useState } from 'react';
import {
  Loader2, ShieldCheck, ShieldAlert, ShieldX, Home,
  FileText, AlertTriangle, RefreshCw, Clock, XCircle,
} from 'lucide-react';
import api from '../services/api';
import GuestReturnLink from './GuestReturnLink';
import NextStepFunnel from './NextStepFunnel';
import GuestPayCard from './GuestPayCard';
import StatusTracker from './StatusTracker';

/* বাংলা সংখ্যা ও তারিখ — ইংরেজি অঙ্ক গেস্টের পাতায় এলোমেলো দেখায় */
const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
const toBn = (v: any) => String(v ?? '').replace(/\d/g, (d) => BN_DIGITS[Number(d)]);
const fmtBnDate = (ts: any) => {
  const n = Number(ts);
  if (!n) return '';
  const dt = new Date(n);
  if (isNaN(dt.getTime())) return '';
  return toBn(
    `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()}`
  );
};

/* রিপোর্টের রায় — server এর reports.status (Genuine / Suspicious / Fraud) */
const VERDICT: Record<string, { label: string; cls: string }> = {
  Genuine: { label: 'প্রকৃত (Genuine)', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  Suspicious: { label: 'সন্দেহজনক (Suspicious)', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  Fraud: { label: 'জাল (Fraud)', cls: 'bg-rose-500/15 text-rose-300 border-rose-500/30' },
};

/**
 * GuestReport — গেস্ট টোকেনের ফিরতি লিংক (#/r/<token>) খুললে যে পাতাটি দেখানো হয়।
 * লগইন ছাড়াই কাস্টমার তার প্রাথমিক স্কোর/ঝুঁকির মাত্রা দেখে, ফিরতি লিংক কপি/শেয়ার করে,
 * এবং অ্যাকাউন্ট না খুলেই বিকাশ মার্চেন্ট পেমেন্ট করে TrxID জমা দেয় — অ্যাকাউন্ট খোলা ঐচ্ছিক।
 * পেমেন্ট অনুমোদন বা বাতিল হলে গেস্ট এখানেই ব্যানারে সেটা দেখতে পায় (server: paymentNotice)।
 */

interface Props {
  token: string;
  onNeedAccount: () => void;
  onGoHome: () => void;
  triggerToast?: (msg: string) => void;
}

const RISK: Record<string, { badge: string; icon: React.ReactNode; text: string }> = {
  LOW: { badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30', icon: <ShieldCheck className="w-5 h-5 text-emerald-400" />, text: 'লাইসেন্স সক্রিয় — সরকারি তালিকা অনুযায়ী এই এজেন্সি এখন কাজ করার অনুমতি পেয়েছে।' },
  HIGH: { badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30', icon: <ShieldAlert className="w-5 h-5 text-amber-400" />, text: 'লাইসেন্সের মেয়াদ শেষ — এদের হাতে টাকা দেওয়ার আগে খুব ভালো করে ভাবুন।' },
  CRITICAL: { badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30', icon: <ShieldX className="w-5 h-5 text-rose-400" />, text: 'সরকার এই লাইসেন্স বাতিল বা স্থগিত করেছে — অত্যন্ত ঝুঁকিপূর্ণ।' },
  UNKNOWN: { badge: 'bg-slate-500/15 text-slate-300 border-slate-500/30', icon: <ShieldX className="w-5 h-5 text-slate-300" />, text: 'সরকারি তালিকায় এই নাম পাওয়া যায়নি — এটাই সবচেয়ে বড় সতর্ক সংকেত।' },
};

const GuestReport: React.FC<Props> = ({ token, onNeedAccount, onGoHome, triggerToast }) => {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState<any>(null);

  const url = `${(typeof window !== 'undefined' ? window.location.origin : 'https://visacheckerbd.com')}/#/r/${token}`;

  const load = useCallback(
    (mode: 'first' | 'refresh' = 'first') => {
      if (mode === 'first') setLoading(true);
      else setRefreshing(true);
      setError('');
      return api.guestDoc(token)
        .then((r) => { setData(r); })
        .catch((e: any) => { setError(e?.message || 'রিপোর্ট আনতে সমস্যা হয়েছে।'); })
        .finally(() => {
          setLoading(false);
          setRefreshing(false);
        });
    },
    [token]
  );

  useEffect(() => { load('first'); }, [load]);

  const doc = data?.doc;
  const prelim = data?.preliminary;
  /* পেমেন্ট PAID হলে সার্ভার পুরো রিপোর্ট পাঠায় (data.report) — গেস্টও সেটা দেখবে */
  const report = data?.report || null;
  const score = Number(prelim?.score ?? -1);
  const pRiskFs: string[] = prelim?.riskFactors || [];
  const rRiskFs: string[] = report?.riskFactors || [];
  const lic = doc?.licence || null;
  const licStyle = RISK[lic?.risk || 'UNKNOWN'];
  const notice = data?.paymentNotice || null;
  const rejected = notice?.type === 'PAYMENT_REJECTED';
  const confirmed = notice?.type === 'PAYMENT_CONFIRMED';
  /* সার্ভারের বার্তা: "পেমেন্ট যাচাই করা যায়নি — {কারণ}। সঠিক TrxID দিয়ে আবার জমা দিন।" */
  const rejectReason = rejected
    ? String(notice.message || '')
        .replace(/^\s*পেমেন্ট যাচাই করা যায়নি\s*—\s*/, '')
        .replace(/।\s*সঠিক TrxID[\s\S]*$/, '')
        .replace(/।\s*$/, '')
        .trim()
    : '';

  const refreshBtn = (extra?: string) => (
    <button
      type="button"
      onClick={() => load('refresh')}
      disabled={refreshing}
      className={`bg-white/5 hover:bg-white/10 border border-emerald-500/40 text-emerald-100 px-4 py-2.5 rounded-xl font-black text-xs flex items-center justify-center gap-2 disabled:opacity-60 transition-colors ${extra || ''}`}
    >
      <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
      {refreshing ? 'দেখা হচ্ছে…' : 'অবস্থা দেখুন'}
    </button>
  );

  return (
    <div className="max-w-3xl mx-auto px-4 md:px-6 py-8 md:py-12">
      <div className="mb-5 flex items-center justify-between gap-2">
        <button
          onClick={onGoHome}
          className="flex items-center gap-2 bg-white/5 border border-white/10 hover:bg-white/10 text-white font-bold px-4 py-2.5 rounded-xl transition-colors text-sm"
        >
          <Home className="w-4 h-4 text-amber-400" /> হোমে ফিরুন
        </button>
        {!loading && !error && doc ? refreshBtn() : null}
      </div>

      {loading && (
        <div className="flex flex-col items-center justify-center py-24">
          <Loader2 className="w-10 h-10 text-amber-500 animate-spin mb-4" />
          <p className="text-slate-300 font-bold">আপনার রিপোর্ট আনা হচ্ছে…</p>
        </div>
      )}

      {!loading && error && (
        <div className="bg-white/5 border border-rose-500/30 rounded-3xl p-8 text-center">
          <AlertTriangle className="w-12 h-12 text-rose-400 mx-auto mb-4" />
          <h2 className="text-xl font-black text-white mb-2">রিপোর্ট পাওয়া গেল না</h2>
          <p className="text-slate-300 text-sm font-semibold leading-relaxed max-w-md mx-auto">{error}</p>
          <button
            onClick={onNeedAccount}
            className="mt-6 bg-amber-500 hover:bg-amber-400 text-slate-900 px-6 py-3 rounded-2xl font-black text-sm"
          >
            লগইন / নতুন অ্যাকাউন্ট খুলুন
          </button>
        </div>
      )}

      {!loading && !error && doc && (
        <div className="space-y-5">
          <div className="text-center">
            <p className="text-[11px] font-black uppercase tracking-widest text-amber-400">VisaChecker BD</p>
            <h1 className="text-2xl md:text-3xl font-black text-white mt-1">আপনার নথি যাচাইয়ের রিপোর্ট</h1>
            <p className="text-slate-400 text-xs font-semibold mt-2">
              {doc.id} · {doc.country} · {doc.visaType}
              {doc.agencyName ? ` · ${doc.agencyName}` : ''}
            </p>
            <p className="text-[12px] text-slate-300 font-semibold mt-3 leading-relaxed max-w-xl mx-auto">
              {report ? (
                <>
                  পেমেন্ট নিশ্চিত হয়েছে — নিচে আপনার <b className="text-white">সম্পূর্ণ যাচাই রিপোর্ট</b> দেখা যাচ্ছে।
                  লিংকটি সংরক্ষণ করুন, রিপোর্ট সবসময় এই পাতাতেই থাকবে।
                </>
              ) : (
                <>
                  নিচে আপনার কাগজের <b className="text-white">ফ্রি প্রাথমিক ফলাফল</b> দেখা যাচ্ছে। পুরো বিস্তারিত রিপোর্ট আনলক করতে
                  এখনই পেমেন্ট করুন — <b className="text-white">অ্যাকাউন্ট খোলার কোনো দরকার নেই</b>, আপনার এই জমাটি এই পাতাতেই থাকবে।
                </>
              )}
            </p>
          </div>

          {/* P1 — ভিজ্যুয়াল স্ট্যাটাস ট্র্যাকার: জমা → ফ্রি স্ক্যান → পেমেন্ট → অডিট → রিপোর্ট */}
          <StatusTracker
            status={doc.status}
            paymentStatus={doc.paymentStatus}
            hasPreliminary={!!prelim}
            hasReport={!!report}
            theme="dark"
          />

          {/* পেমেন্টের ফলাফল — অনুমোদন (সবুজ) বা বাতিল (কারণসহ) */}
          {confirmed && (
            <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4">
              <p className="text-sm font-black text-emerald-100 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4" /> পেমেন্ট নিশ্চিত হয়েছে — রিপোর্ট আনলক হয়েছে ✓
              </p>
              <p className="text-[11px] text-emerald-100/85 font-semibold mt-1.5 leading-relaxed">
                {notice.message}
              </p>
            </div>
          )}

          {rejected && (
            <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4">
              <p className="text-sm font-black text-rose-100 flex items-center gap-2">
                <XCircle className="w-4 h-4" /> আপনার পেমেন্ট যাচাই করা যায়নি
              </p>
              {rejectReason && (
                <p className="text-[12px] text-rose-100/90 font-bold mt-2 leading-relaxed">
                  কারণ: {rejectReason}
                </p>
              )}
              <p className="text-[11px] text-rose-100/80 font-semibold mt-2 leading-relaxed">
                টাকা কেটে নেওয়া হয়ে থাকলে TrxID ও টাকার পরিমাণ 01738-239846-এ (ফোন/হোয়াটসঅ্যাপ) জানান —
                আমরা মিলিয়ে দেখে রিপোর্ট খুলে দেব বা টাকা ফেরত দেব। সঠিক TrxID থাকলে নিচে আবার জমা দিন।
              </p>
              <div className="mt-3">{refreshBtn('w-full')}</div>
            </div>
          )}

          {/* যাচাই চলছে — গেস্ট নিজেই দেখতে পারবে */}
          {!notice && doc.paymentStatus === 'PENDING_VERIFICATION' && (
            <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4">
              <p className="text-sm font-black text-amber-100 flex items-center gap-2">
                <Clock className="w-4 h-4" /> আপনার TrxID যাচাই চলছে
              </p>
              <p className="text-[11px] text-amber-100/85 font-semibold mt-1.5 leading-relaxed">
                সাধারণত ১ ঘণ্টার মধ্যে রিপোর্ট খুলে দেওয়া হয়। এই পাতায় মাঝে মাঝে “অবস্থা দেখুন” চাপুন —
                নতুন করে কিছু জমা দেওয়ার দরকার নেই।
              </p>
              <div className="mt-3">{refreshBtn('w-full')}</div>
            </div>
          )}

          {/* পেমেন্ট নিশ্চিত — গেস্টের পুরো রিপোর্ট (স্কোর, মূল্যায়ন, ঝুঁকি, অফিসারের নোট) */}
          {report && (
            <div className="rounded-2xl border border-emerald-500/40 bg-slate-900/70 backdrop-blur-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <p className="text-sm font-black text-emerald-100 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4" /> পেমেন্ট নিশ্চিত — সম্পূর্ণ রিপোর্ট
                </p>
                {report.reportId && (
                  <span className="text-[10px] font-black uppercase tracking-widest text-emerald-400">
                    রিপোর্ট নম্বর: {report.reportId}
                  </span>
                )}
              </div>

              <div>
                <div className="flex items-end gap-3">
                  <span className="text-5xl font-black text-white">
                    {toBn(Math.round(Number(report.score) || 0))}
                  </span>
                  <span className="text-sm font-bold text-slate-400 mb-1.5">/ ১০০ নিশ্চয়তা স্কোর</span>
                </div>
                <div className="h-2.5 rounded-full bg-white/10 mt-3 overflow-hidden">
                  <div
                    className={`h-full ${
                      Number(report.score) >= 75 ? 'bg-emerald-500' : Number(report.score) >= 45 ? 'bg-amber-500' : 'bg-rose-500'
                    }`}
                    style={{ width: `${Math.max(4, Math.min(100, Number(report.score) || 0))}%` }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`text-[11px] font-black px-3 py-1.5 rounded-full border ${
                    (VERDICT[report.status] || { cls: 'bg-slate-500/15 text-slate-300 border-slate-500/30' }).cls
                  }`}
                >
                  {(VERDICT[report.status] || { label: report.status || '—' }).label}
                </span>
                {report.verifiedAt ? (
                  <span className="text-[11px] font-bold text-slate-400">
                    যাচাইয়ের তারিখ: {fmtBnDate(report.verifiedAt)}
                  </span>
                ) : null}
              </div>

              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5" /> মূল্যায়ন
                </p>
                <p className="text-[13px] text-slate-200 font-semibold leading-relaxed whitespace-pre-line">
                  {report.findings || 'রিপোর্টের বিস্তারিত লেখা এখনো যোগ করা হয়নি।'}
                </p>
              </div>

              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-rose-300 mb-2 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" /> ঝুঁকির বিষয়সমূহ
                </p>
                {rRiskFs.length === 0 ? (
                  <p className="text-[12px] text-emerald-300 font-semibold flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4" /> কোনো বড় ঝুঁকি পাওয়া যায়নি।
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {rRiskFs.map((f, i) => (
                      <li key={i} className="text-[12px] text-amber-200 font-semibold flex gap-2 leading-relaxed">
                        <span className="text-amber-400">•</span> {f}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {report.officerNote ? (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
                  <p className="text-[10px] font-black uppercase tracking-widest text-emerald-200 mb-1.5">
                    অফিসারের নোট{report.officerName ? ` · ${report.officerName}` : ''}
                  </p>
                  <p className="text-[12px] text-emerald-50 font-semibold leading-relaxed whitespace-pre-line">
                    {report.officerNote}
                  </p>
                </div>
              ) : null}

              <p className="text-[10px] text-slate-500 font-semibold leading-relaxed">
                এই রিপোর্ট আমাদের মতামত — সরকারি সত্যায়ন নয়।
              </p>
            </div>
          )}

          {/* পেমেন্টের আগে — ফ্রি প্রাথমিক স্ক্যান (PAID হলে এই কার্ডটি লুকিয়ে যায়) */}
          {!report && (
          <div className="rounded-2xl border border-white/10 bg-slate-900/70 backdrop-blur-xl p-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">ফ্রি প্রাথমিক স্ক্যান</span>
              <span className="text-[10px] font-black uppercase tracking-widest text-emerald-400">লগইন ছাড়াই দেখা যাচ্ছে ✓</span>
            </div>

            {(() => {
              const v = String(prelim?.verdict || '').toUpperCase();
              const label = v.includes('FRAUD') ? 'জাল / ঝুঁকিপূর্ণ'
                : v.includes('SUSPICIOUS') ? 'সন্দেহজনক'
                : v.includes('GENUINE') ? 'ঠিক আছে' : 'যাচাই চলছে';
              const tone = v.includes('FRAUD') ? 'text-rose-300 border-rose-500/50 bg-rose-500/10'
                : v.includes('SUSPICIOUS') ? 'text-amber-300 border-amber-500/50 bg-amber-500/10'
                : 'text-emerald-300 border-emerald-500/50 bg-emerald-500/10';
              const n = Number(prelim?.issueCount || 0);
              return (
                <>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`text-[11px] font-black px-2.5 py-1 rounded-full border ${tone}`}>{label}</span>
                    <span className="text-[11px] font-bold text-slate-300">স্কোর {prelim?.scoreBand || '—'} / ১০০</span>
                    {n > 0 && <span className="text-[11px] font-bold text-slate-400">· {n}টি সতর্কতা</span>}
                  </div>
                  {prelim?.headline && (
                    <p className="text-[12px] text-slate-300 font-semibold mt-3 leading-relaxed">{prelim.headline}</p>
                  )}
                  <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3">
                    <p className="text-[11px] font-black text-amber-200 mb-1.5">পুরো রিপোর্টে যা থাকবে</p>
                    <ul className="text-[11px] text-slate-300 font-semibold space-y-1 leading-relaxed">
                      <li>• প্রতিটি সমস্যার বিস্তারিত ব্যাখ্যা</li>
                      <li>• ঝুঁকির কারণগুলোর পূর্ণ তালিকা ও করণীয়</li>
                      <li>• স্কোর ও রায় — ডাউনলোডযোগ্য রিপোর্ট</li>
                    </ul>
                    <button
                      type="button"
                      onClick={() => document.getElementById('pay-card-anchor')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
                      className="mt-3 w-full bg-amber-500 hover:bg-amber-400 text-slate-900 py-3 rounded-xl font-black text-xs"
                    >
                      ৳{Number(doc?.amount || 500)} দিয়ে রিপোর্ট আনলক করুন ↓
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
          )}

          {/* এজেন্সির লাইসেন্স */}
          {lic && (
            <div className={`rounded-2xl border p-4 ${licStyle.badge}`}>
              <div className="flex items-start gap-3">
                {licStyle.icon}
                <div className="min-w-0">
                  <div className="text-[10px] font-black uppercase tracking-widest">এজেন্সি যাচাই (সরকারি তালিকা)</div>
                  <p className="text-sm font-black mt-1 break-words">
                    {lic.found ? `${lic.name} (${lic.rl_no}) — ${lic.status_bn || lic.status}` : 'সরকারি তালিকায় পাওয়া যায়নি'}
                  </p>
                  <p className="text-[11px] font-semibold mt-1 opacity-90">{licStyle.text}</p>
                </div>
              </div>
            </div>
          )}

          {/* ৩) এখনই পেমেন্ট — অ্যাকাউন্ট খোলা সম্পূর্ণ ঐচ্ছিক */}
          {data?.fullUnlocked ? (
            <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4">
              <p className="text-sm font-black text-emerald-100 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4" /> পেমেন্ট নিশ্চিত হয়েছে — পুরো রিপোর্ট খোলা হয়েছে ✓
              </p>
              <p className="text-[11px] text-emerald-100/85 font-semibold mt-1.5 leading-relaxed">
                ইনভয়েস ও সম্পূর্ণ রিপোর্ট আপনার অ্যাকাউন্টে সংরক্ষিত। এই পাতার লিংকও কাজ করবে।
              </p>
            </div>
          ) : (
            <div>
            <GuestPayCard
              docId={doc.id}
              amount={doc.amount}
              paymentStatus={doc.paymentStatus}
              paymentNumber={data?.paymentNumber}
              paymentInstructions={data?.paymentInstructions}
              nagadNumber={data?.nagadNumber}
              onNeedAccount={onNeedAccount}
              triggerToast={triggerToast}
            />
            </div>
          )}

          {/* ফিরতি লিংক — কপি/শেয়ার (হোঁচট খেলেও রিপোর্ট হারাবে না) */}
          <GuestReturnLink url={url} />

          {/* পরের ধাপ — একই অর্ডার-পথ, একই পেমেন্ট, একই রিপোর্ট পাতা */}
          <NextStepFunnel />

          <p className="text-[10px] text-slate-500 font-semibold text-center leading-relaxed flex items-center justify-center gap-1.5">
            <FileText className="w-3.5 h-3.5" /> আপনার ছবি শুধু যাচাইয়ের কাজে ব্যবহৃত হয় · রিপোর্ট এই ফিরতি লিংকেই থাকে।
          </p>
        </div>
      )}
    </div>
  );
};

export default GuestReport;
