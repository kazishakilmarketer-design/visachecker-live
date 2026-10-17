import React, { useEffect, useState } from 'react';
import {
  Users, MousePointerClick, ShoppingBag, Wallet, Copy, Check, Link2, Loader2,
  Send, AlertTriangle, CheckCircle2, Clock, XCircle, RefreshCw, Percent,
  BadgeCheck, ArrowRight, Info, Banknote
} from 'lucide-react';
import api from '../services/api';

/**
 * AffiliatePortal — অংশগ্রহণকারীর নিজের পাতা।
 *
 * নীতি (HARD):
 *  • গ্রাহকের নাম / ফোন / ইমেইল / ডকুমেন্ট আইডি এখানে কখনোই দেখানো হয় না।
 *    কেবল orderRef (৬ অক্ষরের রেফ), প্যাকেজ, টাকা, অবস্থা, তারিখ।
 *  • কমিশনের কোনো হার বা টাকার অঙ্ক কোডে বসানো থাকে না — সব সার্ভার থেকে আসে।
 *  • ratesReady === false হলে বোঝানো হয় যে মালিক এখনো হার বসাননি।
 */

interface AffiliatePortalProps {
  userEmail: string;
  triggerToast: (m: string) => void;
  onNeedLogin: () => void;
}

/* ---------- ছোট হেল্পার ---------- */

// বাংলা সংখ্যা ফরম্যাট
const bnNum = (n: number | null | undefined) => {
  const v = Number(n);
  return (Number.isFinite(v) ? v : 0).toLocaleString('bn-BD');
};

// টাকার অঙ্ক — শুধু সার্ভার থেকে আসা সংখ্যা, কোনো ডিফল্ট হার নয়
const taka = (n: number | null | undefined) => `৳${bnNum(Math.round(Number(n) || 0))}`;

// তারিখ — ছোট ফরম্যাট
const shortDate = (ms: number | null | undefined) => {
  if (!ms) return '—';
  const d = new Date(Number(ms));
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('bn-BD', { day: '2-digit', month: 'short', year: 'numeric' });
};

// প্যাকেজের বাংলা নাম
const pkgLabel = (code: string | null | undefined) => {
  const c = String(code || '').toUpperCase();
  if (c === 'REGULAR') return 'রেগুলার';
  if (c === 'EXPRESS') return 'এক্সপ্রেস';
  if (c === 'EMBASSY') return 'এক্সপার্ট';
  return String(code || '—');
};

// অর্ডার/কমিশনের অবস্থার চিপ
const CONV_CHIP: Record<string, { label: string; cls: string }> = {
  PENDING_DELIVERY: { label: 'ডেলিভারির অপেক্ষায়', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  PENDING: { label: 'অনুমোদনের অপেক্ষায়', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  APPROVED: { label: 'অনুমোদিত', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  PAID: { label: 'পরিশোধিত', cls: 'bg-teal-50 text-teal-700 border-teal-200' },
  BLOCKED: { label: 'আটকে গেছে', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  REJECTED: { label: 'বাতিল', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
};

const StatusChip: React.FC<{ status: string }> = ({ status }) => {
  const c = CONV_CHIP[String(status)] || { label: String(status || '—'), cls: 'bg-slate-100 text-slate-600 border-slate-200' };
  return (
    <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-black border whitespace-nowrap ${c.cls}`}>
      {c.label}
    </span>
  );
};

const PAYOUT_CHIP: Record<string, { label: string; cls: string }> = {
  REQUESTED: { label: 'অনুরোধ জমা', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  PAID: { label: 'টাকা পাঠানো হয়েছে', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  REJECTED: { label: 'বাতিল', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
};

// কপি — ক্লিপবোর্ড না থাকলে পুরোনো ফলব্যাক
const copyToClipboard = async (text: string): Promise<boolean> => {
  try {
    if (navigator?.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* ফলব্যাকে যাই */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, ta.value.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
};

/* ---------- ছোট উপাদান ---------- */

const Stat: React.FC<{ label: string; value: string; strong?: boolean }> = ({ label, value, strong }) => (
  <div className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-100 last:border-0">
    <span className="text-[11px] font-bold text-slate-500">{label}</span>
    <span className={`text-sm font-black tabular-nums ${strong ? 'text-emerald-600' : 'text-slate-900'}`}>{value}</span>
  </div>
);

const Card: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
  <div className={`bg-white border border-slate-100 rounded-2xl shadow-sm text-slate-900 ${className}`}>{children}</div>
);

const CardHead: React.FC<{ icon: React.ReactNode; title: string; hint?: string }> = ({ icon, title, hint }) => (
  <div className="flex items-start gap-2 mb-3">
    <span className="text-amber-500 mt-0.5">{icon}</span>
    <div>
      <h3 className="text-sm font-black text-slate-900 leading-tight">{title}</h3>
      {hint ? <p className="text-[11px] font-semibold text-slate-400 mt-0.5">{hint}</p> : null}
    </div>
  </div>
);

const AffiliatePortal: React.FC<AffiliatePortalProps> = ({ userEmail, triggerToast, onNeedLogin }) => {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [data, setData] = useState<any>(null);

  // আবেদন ফর্ম
  const [applyForm, setApplyForm] = useState({
    name: '',
    phone: '',
    email: userEmail || '',
    channel: '',
    note: '',
  });
  const [applying, setApplying] = useState(false);
  const [appliedMsg, setAppliedMsg] = useState('');

  // লিংক কপি
  const [copied, setCopied] = useState(false);

  // উইথড্র অনুরোধ
  const [payoutMethod, setPayoutMethod] = useState('BIKASH');
  const [payoutAccount, setPayoutAccount] = useState('');
  const [requesting, setRequesting] = useState(false);

  // সার্ভার থেকে সব হিসাব আনা
  const load = async () => {
    try {
      const d = await api.affiliateMe();
      setData(d || null);
      setLoadError('');
    } catch (e: any) {
      setLoadError(e?.message || 'তথ্য আনা যায়নি।');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // লগইন না থাকলে সার্ভার ৪০১ দেয় — তাই কেবল লগইন থাকলেই আনি
    if (!userEmail) {
      setLoading(false);
      return;
    }
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userEmail]);

  const partnerLink = data?.link ? `${typeof window !== 'undefined' ? window.location.origin : ''}${data.link}` : '';

  const handleCopy = async () => {
    if (!partnerLink) return;
    const ok = await copyToClipboard(partnerLink);
    if (ok) {
      setCopied(true);
      triggerToast('লিংক কপি হয়েছে।');
      window.setTimeout(() => setCopied(false), 2000);
    } else {
      triggerToast('কপি করা যায়নি — লিংকটি হাতে সিলেক্ট করে কপি করুন।');
    }
  };

  // আবেদন জমা
  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (applying) return;
    if (!applyForm.name.trim() || !applyForm.phone.trim() || !applyForm.channel.trim()) {
      triggerToast('নাম, মোবাইল আর কোথায় প্রচার করবেন — তিনটি লিখুন।');
      return;
    }
    setApplying(true);
    try {
      await api.affiliateApply({
        name: applyForm.name.trim(),
        phone: applyForm.phone.trim(),
        email: applyForm.email.trim() || undefined,
        channel: applyForm.channel.trim(),
        note: applyForm.note.trim() || undefined,
      });
      // জমা হওয়ার পর সার্ভার থেকেই নতুন অবস্থা আনি
      await load();
      setAppliedMsg('আবেদন জমা হয়েছে — যাচাইয়ের পর অনুমোদন পাবেন, তখনই লিংক কাজ শুরু করবে।');
      triggerToast('আবেদন জমা হয়েছে।');
    } catch (err: any) {
      triggerToast(err?.message || 'আবেদন জমা দেওয়া যায়নি।');
    } finally {
      setApplying(false);
    }
  };

  // উইথড্র অনুরোধ
  const handlePayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (requesting) return;
    if (!payoutAccount.trim()) {
      triggerToast('যে নম্বরে/অ্যাকাউন্টে টাকা নেবেন সেটি লিখুন।');
      return;
    }
    setRequesting(true);
    try {
      await api.affiliateRequestPayout({ method: payoutMethod, accountNo: payoutAccount.trim() });
      setPayoutAccount('');
      await load();
      triggerToast('উইথড্র অনুরোধ জমা হয়েছে।');
    } catch (err: any) {
      triggerToast(err?.message || 'অনুরোধ জমা দেওয়া যায়নি।');
    } finally {
      setRequesting(false);
    }
  };

  /* =================== ১) লগইন নেই — প্রোগ্রামের পরিচিতি =================== */
  if (!userEmail) {
    return (
      <div className="max-w-3xl mx-auto space-y-5">
        <div className="bg-slate-900/70 border border-white/10 rounded-2xl p-6 md:p-8 backdrop-blur-sm">
          <div className="flex items-center gap-2 text-amber-500 mb-3">
            <Users className="w-5 h-5" />
            <span className="text-[10px] font-black uppercase tracking-widest">এফিলিয়েট প্রোগ্রাম</span>
          </div>
          <h2 className="text-2xl md:text-3xl font-black text-white leading-tight">
            আমাদের সেবা বিক্রি করুন, <span className="text-amber-500">আসল অর্ডারের কমিশন</span> নিন
          </h2>
          <p className="text-sm text-slate-300 mt-3 leading-relaxed">
            আপনার লিংক শেয়ার করলে কেউ ভিসা যাচাইয়ের সেবা নিলে সেই অর্ডারের উপর কমিশন পাবেন।
            শুধু ক্লিকে কোনো টাকা নেই — টাকা আসে কেবল পেমেন্ট হওয়া আসল অর্ডার থেকে।
          </p>

          <div className="grid sm:grid-cols-3 gap-3 mt-6">
            {[
              { t: 'লিংক শেয়ার', d: 'ফেসবুক, ইউটিউব বা নিজের দালালি নেটওয়ার্কে লিংক দিন।' },
              { t: 'আসল অর্ডার', d: 'কে কত ক্লিক করল তা দেখা যাবে, কিন্তু টাকা আসবে অর্ডার থেকে।' },
              { t: 'কমিশন', d: 'ডেলিভারি ও মালিকের অনুমোদনের পর কমিশন তোলা যাবে।' },
            ].map((x) => (
              <div key={x.t} className="bg-white/5 border border-white/10 rounded-xl p-4">
                <p className="text-xs font-black text-white">{x.t}</p>
                <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">{x.d}</p>
              </div>
            ))}
          </div>

          <div className="flex items-start gap-2 mt-5 text-[11px] text-slate-400">
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            <p>কমিশনের হার মালিক নির্ধারণ করেন; অনুমোদনের সময় আপনার পাতায় তা দেখতে পাবেন।</p>
          </div>

          <button
            onClick={onNeedLogin}
            className="mt-6 inline-flex items-center gap-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm px-5 py-3 rounded-xl transition-all shadow-lg shadow-amber-500/20"
          >
            লগইন / অ্যাকাউন্ট খুলুন <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  /* =================== ২) লোডিং / ত্রুটি =================== */
  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 text-slate-300 py-16">
        <Loader2 className="w-5 h-5 animate-spin text-amber-500" />
        <span className="text-sm font-bold">তথ্য আনা হচ্ছে…</span>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="max-w-xl mx-auto">
        <Card className="p-6 text-center">
          <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto mb-2" />
          <p className="text-sm font-bold text-slate-800">{loadError}</p>
          <button
            onClick={() => { setLoading(true); load(); }}
            className="mt-4 inline-flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-black px-4 py-2.5 rounded-xl"
          >
            <RefreshCw className="w-3.5 h-3.5" /> আবার চেষ্টা করুন
          </button>
        </Card>
      </div>
    );
  }

  if (!data) return null;

  /* =================== ৩) এখনো আবেদন করেননি — আবেদন ফর্ম =================== */
  if (!data.affiliate) {
    return (
      <div className="max-w-2xl mx-auto space-y-4">
        <Card className="p-6">
          <div className="flex items-center gap-2 text-amber-600 mb-1">
            <Users className="w-5 h-5" />
            <span className="text-[10px] font-black uppercase tracking-widest">এফিলিয়েট আবেদন</span>
          </div>
          <h2 className="text-xl font-black text-slate-900 leading-tight">আমাদের সাথে কাজ করুন</h2>
          <p className="text-xs text-slate-500 font-semibold mt-1 leading-relaxed">
            কেউ আপনার লিংক দিয়ে আসল অর্ডার করলে কমিশন পাবেন। শুধু ক্লিকে কোনো টাকা নেই।
            আবেদন যাচাই করে মালিক অনুমোদন দেবেন।
          </p>

          {appliedMsg ? (
            <div className="mt-4 flex items-start gap-2 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-3 py-2.5 text-xs font-bold">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{appliedMsg}</span>
            </div>
          ) : null}

          <form onSubmit={handleApply} className="mt-5 space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1 ml-1">নাম</label>
                <input
                  value={applyForm.name}
                  onChange={(e) => setApplyForm({ ...applyForm, name: e.target.value })}
                  placeholder="আপনার নাম"
                  className="w-full bg-slate-50 border-2 border-slate-200 focus:border-amber-500 focus:bg-white rounded-xl px-4 py-2.5 outline-none font-semibold text-slate-900 text-sm transition-all"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1 ml-1">মোবাইল</label>
                <input
                  value={applyForm.phone}
                  onChange={(e) => setApplyForm({ ...applyForm, phone: e.target.value })}
                  placeholder="০১XXXXXXXXX"
                  inputMode="tel"
                  className="w-full bg-slate-50 border-2 border-slate-200 focus:border-amber-500 focus:bg-white rounded-xl px-4 py-2.5 outline-none font-semibold text-slate-900 text-sm transition-all"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1 ml-1">ইমেইল</label>
              <input
                value={applyForm.email}
                onChange={(e) => setApplyForm({ ...applyForm, email: e.target.value })}
                type="email"
                className="w-full bg-slate-50 border-2 border-slate-200 focus:border-amber-500 focus:bg-white rounded-xl px-4 py-2.5 outline-none font-semibold text-slate-900 text-sm transition-all"
              />
            </div>

            <div>
              <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1 ml-1">কোথায় প্রচার করবেন</label>
              <input
                value={applyForm.channel}
                onChange={(e) => setApplyForm({ ...applyForm, channel: e.target.value })}
                placeholder="ফেসবুক পেজ / ইউটিউব / দালাল নেটওয়ার্ক"
                className="w-full bg-slate-50 border-2 border-slate-200 focus:border-amber-500 focus:bg-white rounded-xl px-4 py-2.5 outline-none font-semibold text-slate-900 text-sm transition-all"
              />
            </div>

            <div>
              <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1 ml-1">অতিরিক্ত নোট</label>
              <textarea
                value={applyForm.note}
                onChange={(e) => setApplyForm({ ...applyForm, note: e.target.value })}
                rows={3}
                placeholder="অভিজ্ঞতা বা অন্য কোনো তথ্য (ঐচ্ছিক)"
                className="w-full bg-slate-50 border-2 border-slate-200 focus:border-amber-500 focus:bg-white rounded-xl px-4 py-3 outline-none font-semibold text-slate-900 text-sm transition-all resize-none"
              />
            </div>

            <button
              type="submit"
              disabled={applying}
              className="w-full inline-flex items-center justify-center gap-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-60 disabled:cursor-not-allowed text-slate-950 font-black text-sm px-5 py-3 rounded-xl transition-all shadow-lg shadow-amber-500/20"
            >
              {applying ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              {applying ? 'জমা হচ্ছে…' : 'আবেদন জমা দিন'}
            </button>
          </form>
        </Card>
      </div>
    );
  }

  /* =================== ৪) অনুমোদিত নয় — অবস্থার কার্ড =================== */
  if (data.affiliate.status !== 'APPROVED') {
    const st = String(data.affiliate.status);
    const tone =
      st === 'PENDING'
        ? { icon: <Clock className="w-6 h-6" />, head: 'যাচাইয়ের অপেক্ষায়', cls: 'bg-amber-50 border-amber-200 text-amber-800' }
        : st === 'SUSPENDED'
        ? { icon: <AlertTriangle className="w-6 h-6" />, head: 'অ্যাকাউন্ট সাময়িক বন্ধ', cls: 'bg-rose-50 border-rose-200 text-rose-800' }
        : { icon: <XCircle className="w-6 h-6" />, head: 'আবেদন অনুমোদিত হয়নি', cls: 'bg-slate-100 border-slate-200 text-slate-700' };

    return (
      <div className="max-w-xl mx-auto space-y-4">
        {appliedMsg ? (
          <div className="flex items-start gap-2 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl px-4 py-3 text-xs font-bold">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{appliedMsg}</span>
          </div>
        ) : null}

        <Card className="p-6">
          <div className={`flex items-start gap-3 rounded-xl border p-4 ${tone.cls}`}>
            <span className="mt-0.5">{tone.icon}</span>
            <div>
              <p className="text-sm font-black">{tone.head}</p>
              <p className="text-xs font-semibold mt-1 leading-relaxed">
                {data.notice || 'আপনার আবেদনের অবস্থা এখনো চূড়ান্ত হয়নি।'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 mt-4">
            <div className="bg-slate-50 border border-slate-100 rounded-xl p-3">
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">কোড</p>
              <p className="text-sm font-black text-slate-900 mt-0.5">{data.affiliate.code}</p>
            </div>
            <div className="bg-slate-50 border border-slate-100 rounded-xl p-3">
              <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">অবস্থা</p>
              <p className="text-sm font-black text-slate-900 mt-0.5">
                {st === 'PENDING' ? 'যাচাইয়ের অপেক্ষায়' : st === 'SUSPENDED' ? 'স্থগিত' : 'বাতিল'}
              </p>
            </div>
          </div>

          <button
            onClick={() => { setLoading(true); load(); }}
            className="mt-4 inline-flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-black px-4 py-2.5 rounded-xl"
          >
            <RefreshCw className="w-3.5 h-3.5" /> অবস্থা আবার দেখুন
          </button>
        </Card>
      </div>
    );
  }

  /* =================== ৫) অনুমোদিত — ড্যাশবোর্ড =================== */
  const clicks = data.clicks || {};
  const orders = data.orders || {};
  const earnings = data.earnings || {};
  const recent: any[] = Array.isArray(data.recent) ? data.recent : [];
  const payouts: any[] = Array.isArray(data.payouts) ? data.payouts : [];

  const minPayout = Number(earnings.minPayout) || 0;
  const available = Number(earnings.approvedAvailable) || 0;
  const openPayout = payouts.some((p) => p.status === 'REQUESTED');
  const canRequest = available >= minPayout && minPayout > 0 && !openPayout;

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      {/* শিরোনাম */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-black uppercase tracking-widest text-amber-500">এফিলিয়েট ড্যাশবোর্ড</p>
          <h2 className="text-xl md:text-2xl font-black text-white leading-tight">{data.affiliate.name}</h2>
        </div>
        <span className="inline-flex items-center gap-1.5 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-[10px] font-black px-3 py-1.5 rounded-full">
          <BadgeCheck className="w-3.5 h-3.5" /> অনুমোদিত
        </span>
      </div>

      {/* কমিশনের হার বসানো হয়নি */}
      {data.ratesReady === false ? (
        <div className="flex items-start gap-2 bg-amber-50 border border-amber-300 text-amber-900 rounded-2xl px-4 py-3">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
          <p className="text-xs font-bold leading-relaxed">
            কমিশনের হার এখনো মালিক ঠিক করেননি, তাই আয় ৳০ দেখাচ্ছে — হার বসলে পুরোনো অর্ডারগুলোতেও হিসাব বসে যাবে।
          </p>
        </div>
      ) : null}

      {/* (a) লিংক */}
      <Card className="p-5">
        <CardHead icon={<Link2 className="w-4 h-4" />} title="আপনার লিংক" hint="এই লিংকটি শেয়ার করলেই ক্লিক ও অর্ডার আপনার নামে জমা হবে।" />
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            readOnly
            value={partnerLink}
            onFocus={(e) => e.currentTarget.select()}
            className="flex-1 bg-slate-50 border-2 border-slate-200 rounded-xl px-3 py-2.5 text-xs font-bold text-slate-700 outline-none"
          />
          <button
            onClick={handleCopy}
            className="inline-flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-black px-4 py-2.5 rounded-xl transition-all"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'কপি হয়েছে' : 'কপি করুন'}
          </button>
        </div>
      </Card>

      {/* (b) চারটি হিসাবের গ্রুপ */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-4">
          <CardHead icon={<MousePointerClick className="w-4 h-4" />} title="ক্লিক" />
          <Stat label="মোট ক্লিক" value={bnNum(clicks.total)} />
          <Stat label="আলাদা ভিজিটর" value={bnNum(clicks.uniqueVisitors)} />
          <Stat label="শেষ ৩০ দিন" value={bnNum(clicks.last30Days)} />
        </Card>

        <Card className="p-4">
          <CardHead icon={<ShoppingBag className="w-4 h-4" />} title="অর্ডার" />
          <Stat label="মোট" value={bnNum(orders.total)} />
          <Stat label="ডেলিভারির অপেক্ষায়" value={bnNum(orders.pendingDelivery)} />
          <Stat label="অনুমোদনের অপেক্ষায়" value={bnNum(orders.awaitingApproval)} />
          <Stat label="অনুমোদিত" value={bnNum(orders.approved)} />
          <Stat label="পরিশোধিত" value={bnNum(orders.paid)} />
          <Stat label="আটকে যাওয়া" value={bnNum(orders.blocked)} />
        </Card>

        <Card className="p-4">
          <CardHead icon={<Wallet className="w-4 h-4" />} title="আয়" />
          <Stat label="ডেলিভারির অপেক্ষায়" value={taka(earnings.pendingDelivery)} />
          <Stat label="অনুমোদনের অপেক্ষায়" value={taka(earnings.awaitingApproval)} />
          <Stat label="অনুমোদিত" value={taka(earnings.approvedAvailable)} />
          <Stat label="পরিশোধিত" value={taka(earnings.paidTotal)} />
        </Card>

        <Card className="p-4">
          <CardHead icon={<Banknote className="w-4 h-4" />} title="উত্তোলন" />
          <Stat label="এখন তোলা যাবে" value={taka(available)} strong />
          <Stat label="সর্বনিম্ন উইথড্র" value={taka(minPayout)} />
          <Stat label="পরিশোধিত মোট" value={taka(earnings.paidTotal)} />
        </Card>
      </div>

      {/* (c) সাম্প্রতিক কমিশন */}
      <Card className="p-5">
        <CardHead icon={<Percent className="w-4 h-4" />} title="সাম্প্রতিক অর্ডার ও কমিশন" hint="গ্রাহকের কোনো ব্যক্তিগত তথ্য এখানে নেই — শুধু রেফারেন্স ও অঙ্ক।" />

        {recent.length === 0 ? (
          <p className="text-xs font-bold text-slate-400 py-6 text-center">
            এখনো কোনো অর্ডার আসেনি — লিংকটি বেশি করে শেয়ার করুন।
          </p>
        ) : (
          <div className="overflow-x-auto -mx-1">
            <table className="w-full text-left border-collapse min-w-[620px]">
              <thead>
                <tr className="border-b border-slate-200">
                  {['অর্ডার রেফ', 'প্যাকেজ', 'অর্ডারের টাকা', 'কমিশন', 'অবস্থা', 'তারিখ'].map((h) => (
                    <th key={h} className="py-2 px-2 text-[10px] font-black text-slate-400 uppercase tracking-widest whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {recent.map((r, i) => (
                  <tr key={`${r.orderRef}-${i}`} className="border-b border-slate-100 last:border-0">
                    <td className="py-2.5 px-2 text-xs font-black text-slate-900 tabular-nums">{r.orderRef || '—'}</td>
                    <td className="py-2.5 px-2 text-xs font-bold text-slate-600 whitespace-nowrap">{pkgLabel(r.packageType)}</td>
                    <td className="py-2.5 px-2 text-xs font-bold text-slate-700 tabular-nums whitespace-nowrap">{taka(r.orderAmount)}</td>
                    <td className="py-2.5 px-2 text-xs font-black tabular-nums whitespace-nowrap text-slate-900">
                      {Number(r.commission) > 0 ? taka(r.commission) : <span className="text-slate-400">শূন্য</span>}
                    </td>
                    <td className="py-2.5 px-2"><StatusChip status={r.status} /></td>
                    <td className="py-2.5 px-2 text-[11px] font-bold text-slate-500 whitespace-nowrap">{shortDate(r.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="grid lg:grid-cols-2 gap-3">
        {/* (d) উইথড্র অনুরোধ */}
        <Card className="p-5">
          <CardHead icon={<Send className="w-4 h-4" />} title="টাকা তোলার অনুরোধ" hint="অনুমোদিত কমিশন তোলার অনুরোধ করুন — মালিক দেখে টাকা পাঠাবেন।" />

          <form onSubmit={handlePayout} className="space-y-3">
            <div>
              <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1 ml-1">পদ্ধতি</label>
              <select
                value={payoutMethod}
                onChange={(e) => setPayoutMethod(e.target.value)}
                className="w-full bg-slate-50 border-2 border-slate-200 focus:border-amber-500 focus:bg-white rounded-xl px-4 py-2.5 outline-none font-semibold text-slate-900 text-sm transition-all"
              >
                <option value="BIKASH">বিকাশ</option>
                <option value="NAGAD">নগদ</option>
                <option value="BANK">ব্যাংক</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1 ml-1">অ্যাকাউন্ট নম্বর</label>
              <input
                value={payoutAccount}
                onChange={(e) => setPayoutAccount(e.target.value)}
                placeholder="মোবাইল নম্বর / অ্যাকাউন্ট নম্বর"
                inputMode="numeric"
                disabled={!canRequest}
                className="w-full bg-slate-50 border-2 border-slate-200 focus:border-amber-500 focus:bg-white rounded-xl px-4 py-2.5 outline-none font-semibold text-slate-900 text-sm transition-all disabled:opacity-60"
              />
            </div>

            <button
              type="submit"
              disabled={!canRequest || requesting}
              className="w-full inline-flex items-center justify-center gap-2 bg-amber-500 hover:bg-amber-400 disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none disabled:cursor-not-allowed text-slate-950 font-black text-sm px-5 py-3 rounded-xl transition-all shadow-lg shadow-amber-500/20"
            >
              {requesting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              {requesting ? 'অনুরোধ যাচ্ছে…' : 'অনুরোধ পাঠান'}
            </button>

            {!canRequest ? (
              <p className="text-[11px] font-bold text-slate-500 leading-relaxed">
                {openPayout
                  ? 'একটি উইথড্র অনুরোধ আগেই জমা আছে — মালিক সেটি দেখে টাকা পাঠাবেন।'
                  : `আপনার অনুমোদিত কমিশন এখন ${taka(available)}; সর্বনিম্ন ${taka(minPayout)} হলে তবেই অনুরোধ করা যাবে।`}
              </p>
            ) : (
              <p className="text-[11px] font-bold text-emerald-600">
                অনুমোদিত {taka(available)} তোলার জন্য প্রস্তুত।
              </p>
            )}
          </form>
        </Card>

        {/* (e) পরিশোধের ইতিহাস */}
        <Card className="p-5">
          <CardHead icon={<Wallet className="w-4 h-4" />} title="পরিশোধের ইতিহাস" />
          {payouts.length === 0 ? (
            <p className="text-xs font-bold text-slate-400 py-6 text-center">এখনো কোনো উইথড্র করা হয়নি।</p>
          ) : (
            <ul className="space-y-2">
              {payouts.map((p) => {
                const chip = PAYOUT_CHIP[String(p.status)] || { label: String(p.status), cls: 'bg-slate-100 text-slate-600 border-slate-200' };
                return (
                  <li key={p.id} className="flex items-center justify-between gap-3 bg-slate-50 border border-slate-100 rounded-xl px-3 py-2.5">
                    <div>
                      <p className="text-sm font-black text-slate-900 tabular-nums">{taka(p.amount)}</p>
                      <p className="text-[10px] font-bold text-slate-400 mt-0.5">
                        {p.method === 'BIKASH' ? 'বিকাশ' : p.method === 'NAGAD' ? 'নগদ' : p.method === 'BANK' ? 'ব্যাংক' : p.method} • {shortDate(p.requestedAt)}
                      </p>
                    </div>
                    <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-black border whitespace-nowrap ${chip.cls}`}>{chip.label}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
};

export default AffiliatePortal;
