import React, { useEffect, useState } from 'react';
import {
  Percent, Users, ListChecks, Wallet, Save, RefreshCw, Loader2, AlertTriangle,
  CheckCircle2, ShieldCheck, Link2, Ban, ThumbsUp, BadgeCheck, Loader2 as Spinner,
  Banknote, Info
} from 'lucide-react';
import api from '../services/api';

/**
 * AffiliateAdmin — মালিকের এফিলিয়েট প্যানেল।
 *
 * HARD নিয়ম: কমিশনের কোনো হার/অঙ্ক কোডে বসানো নেই।
 * ইনপুটগুলো খালি থাকে (সার্ভারে হার থাকলে সেটাই দেখায়); মালিক নিজে হার দিলেই কমিশন চলে।
 */

interface AffiliateAdminProps {
  triggerToast: (m: string) => void;
}

/* ---------- হেল্পার ---------- */

const bnNum = (n: number | null | undefined) => {
  const v = Number(n);
  return (Number.isFinite(v) ? v : 0).toLocaleString('bn-BD');
};
const taka = (n: number | null | undefined) => `৳${bnNum(Math.round(Number(n) || 0))}`;
const shortDate = (ms: number | null | undefined) => {
  if (!ms) return '—';
  const d = new Date(Number(ms));
  if (isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('bn-BD', { day: '2-digit', month: 'short', year: 'numeric' });
};

const pkgLabel = (code: string | null | undefined) => {
  const c = String(code || '').toUpperCase();
  if (c === 'REGULAR') return 'রেগুলার';
  if (c === 'EXPRESS') return 'এক্সপ্রেস';
  if (c === 'EMBASSY') return 'এক্সপার্ট';
  return String(code || '—');
};

const methodLabel = (m: string | null | undefined) => {
  const v = String(m || '').toUpperCase();
  if (v === 'BIKASH') return 'বিকাশ';
  if (v === 'NAGAD') return 'নগদ';
  if (v === 'BANK') return 'ব্যাংক';
  return String(m || '—');
};

const AFF_STATUS: Record<string, { label: string; cls: string }> = {
  PENDING: { label: 'যাচাইয়ের অপেক্ষায়', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  APPROVED: { label: 'অনুমোদিত', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  SUSPENDED: { label: 'স্থগিত', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  REJECTED: { label: 'বাতিল', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
};

const CONV_STATUS: Record<string, { label: string; cls: string }> = {
  PENDING_DELIVERY: { label: 'ডেলিভারির অপেক্ষায়', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  PENDING: { label: 'অনুমোদনের অপেক্ষায়', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  APPROVED: { label: 'অনুমোদিত', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  PAID: { label: 'পরিশোধিত', cls: 'bg-teal-50 text-teal-700 border-teal-200' },
  BLOCKED: { label: 'আটকে গেছে', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  REJECTED: { label: 'বাতিল', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
};

const PAY_STATUS: Record<string, { label: string; cls: string }> = {
  REQUESTED: { label: 'অনুরোধ জমা', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  PAID: { label: 'টাকা পাঠানো হয়েছে', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  REJECTED: { label: 'বাতিল', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
};

const Chip: React.FC<{ map: Record<string, { label: string; cls: string }>; value: string }> = ({ map, value }) => {
  const c = map[String(value)] || { label: String(value || '—'), cls: 'bg-slate-100 text-slate-600 border-slate-200' };
  return (
    <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-black border whitespace-nowrap ${c.cls}`}>
      {c.label}
    </span>
  );
};

const PKGS = [
  { code: 'REGULAR', label: 'রেগুলার' },
  { code: 'EXPRESS', label: 'এক্সপ্রেস' },
  { code: 'EMBASSY', label: 'এক্সপার্ট' },
];

const inp =
  'w-full bg-slate-50 border-2 border-slate-200 focus:border-amber-500 focus:bg-white rounded-xl px-4 py-2.5 outline-none font-semibold text-slate-900 text-sm transition-all';
const lbl = 'block text-[10px] font-black text-slate-500 uppercase tracking-widest mb-1 ml-1';
const card = 'bg-white border border-slate-100 rounded-2xl p-5 shadow-sm text-slate-900';
const btnSm = 'inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[10px] font-black border transition-all';

const TABS = [
  { id: 'RATES', label: 'কমিশনের হার', icon: <Percent className="w-4 h-4" /> },
  { id: 'AFFILIATES', label: 'এফিলিয়েট তালিকা', icon: <Users className="w-4 h-4" /> },
  { id: 'CONVERSIONS', label: 'কমিশন', icon: <ListChecks className="w-4 h-4" /> },
  { id: 'PAYOUTS', label: 'পরিশোধের অনুরোধ', icon: <Wallet className="w-4 h-4" /> },
] as const;

type TabId = (typeof TABS)[number]['id'];

const AffiliateAdmin: React.FC<AffiliateAdminProps> = ({ triggerToast }) => {
  const [tab, setTab] = useState<TabId>('RATES');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [data, setData] = useState<any>(null);

  // কমিশনের হার — সব ইনপুট শুরুতে খালি (সার্ভারে হার থাকলে সেটিই বসে)
  const [percent, setPercent] = useState<Record<string, string>>({ REGULAR: '', EXPRESS: '', EMBASSY: '' });
  const [fixed, setFixed] = useState<Record<string, string>>({ REGULAR: '', EXPRESS: '', EMBASSY: '' });
  const [minPayout, setMinPayout] = useState('');
  const [ratesInited, setRatesInited] = useState(false);

  // কোড বদলানোর খসড়া
  const [codeDraft, setCodeDraft] = useState<Record<string, string>>({});
  // কমিশন ফিল্টার
  const [convFilter, setConvFilter] = useState('');

  const load = async () => {
    try {
      const d = await api.adminAffiliates();
      setData(d || null);
      // সার্ভারে সত্যিই সংখ্যা থাকলে তবেই ইনপুটে দেখাই — নিজের কোনো ডিফল্ট নয়
      if (!ratesInited && d) {
        const p: Record<string, string> = { REGULAR: '', EXPRESS: '', EMBASSY: '' };
        const f: Record<string, string> = { REGULAR: '', EXPRESS: '', EMBASSY: '' };
        PKGS.forEach((x) => {
          const pv = d?.rates?.percent?.[x.code];
          const fv = d?.rates?.fixed?.[x.code];
          p[x.code] = typeof pv === 'number' && Number.isFinite(pv) ? String(pv) : '';
          f[x.code] = typeof fv === 'number' && Number.isFinite(fv) ? String(fv) : '';
        });
        setPercent(p);
        setFixed(f);
        setMinPayout(d?.minPayout ? String(d.minPayout) : '');
        setRatesInited(true);
      }
    } catch (e: any) {
      triggerToast(e?.message || 'এফিলিয়েট তথ্য আনা যায়নি।');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  /* ---------- হার সেভ ---------- */

  const numOrUndef = (v: string) => {
    const s = String(v || '').trim();
    if (!s) return undefined;
    const n = Number(s);
    return Number.isFinite(n) ? n : undefined;
  };

  const saveRates = async () => {
    const p: Record<string, number> = {};
    const f: Record<string, number> = {};
    PKGS.forEach((x) => {
      const pv = numOrUndef(percent[x.code]);
      const fv = numOrUndef(fixed[x.code]);
      if (pv !== undefined) p[x.code] = pv;
      if (fv !== undefined) f[x.code] = fv;
    });
    const min = numOrUndef(minPayout);
    if (!Object.keys(p).length && !Object.keys(f).length && min === undefined) {
      triggerToast('অন্তত একটি হার বা সর্বনিম্ন উইথড্র লিখুন।');
      return;
    }
    setBusy('rates');
    try {
      await api.adminAffiliateRates({
        percent: Object.keys(p).length ? p : undefined,
        fixed: Object.keys(f).length ? f : undefined,
        minPayout: min,
      });
      triggerToast('কমিশনের হার সেভ হয়েছে।');
      await load();
    } catch (e: any) {
      triggerToast(e?.message || 'হার সেভ করা যায়নি।');
    } finally {
      setBusy('');
    }
  };

  const recompute = async () => {
    if (!window.confirm('পুরোনো অর্ডারগুলোতে নতুন হার প্রয়োগ করা হবে — শুধু যেসব কমিশন এখনো শূন্য। চালিয়ে যাবেন?')) return;
    setBusy('recompute');
    try {
      await api.adminAffiliateRecompute();
      triggerToast('পুরোনো শূন্য-কমিশনে হার প্রয়োগ করা হয়েছে।');
      await load();
    } catch (e: any) {
      triggerToast(e?.message || 'পুনঃহিসাব করা যায়নি।');
    } finally {
      setBusy('');
    }
  };

  /* ---------- এফিলিয়েট অ্যাকশন ---------- */

  const changeStatus = async (id: string, status: string, code: string) => {
    const word = status === 'APPROVED' ? 'অনুমোদন' : status === 'SUSPENDED' ? 'স্থগিত' : 'বাতিল';
    if (!window.confirm(`${code} — ${word} করবেন?`)) return;
    setBusy(`st:${id}`);
    try {
      await api.adminAffiliateStatus(id, status);
      triggerToast(`${code} — ${word} সম্পন্ন হয়েছে।`);
      await load();
    } catch (e: any) {
      triggerToast(e?.message || 'অবস্থা বদলানো যায়নি।');
    } finally {
      setBusy('');
    }
  };

  const saveCode = async (id: string, oldCode: string) => {
    const next = String(codeDraft[id] || '').trim();
    if (!next) {
      triggerToast('নতুন কোডটি লিখুন।');
      return;
    }
    setBusy(`code:${id}`);
    try {
      await api.adminAffiliateCode(id, next);
      triggerToast(`কোড ${oldCode} → ${next} বদলানো হয়েছে।`);
      setCodeDraft((p) => ({ ...p, [id]: '' }));
      await load();
    } catch (e: any) {
      triggerToast(e?.message || 'কোড বদলানো যায়নি।');
    } finally {
      setBusy('');
    }
  };

  /* ---------- কমিশন ---------- */

  const approveConversion = async (id: string) => {
    setBusy(`ap:${id}`);
    try {
      await api.adminAffiliateApprove(id);
      triggerToast('কমিশন অনুমোদিত হয়েছে।');
      await load();
    } catch (e: any) {
      triggerToast(e?.message || 'অনুমোদন করা যায়নি।');
    } finally {
      setBusy('');
    }
  };

  const rejectConversion = async (id: string) => {
    const reason = window.prompt('বাতিলের কারণ লিখুন (এফিলিয়েট নিজের পাতায় দেখবে):', '');
    if (reason === null) return;
    if (!reason.trim()) {
      triggerToast('কারণ লেখা ছাড়া বাতিল করা যাবে না।');
      return;
    }
    setBusy(`rj:${id}`);
    try {
      await api.adminAffiliateReject(id, reason.trim());
      triggerToast('কমিশন বাতিল হয়েছে।');
      await load();
    } catch (e: any) {
      triggerToast(e?.message || 'বাতিল করা যায়নি।');
    } finally {
      setBusy('');
    }
  };

  /* ---------- পরিশোধ ---------- */

  const markPaid = async (id: string) => {
    const trxId = window.prompt('টাকা পাঠানোর TrxID লিখুন (ঐচ্ছিক, খালি রাখলেও চলবে):', '');
    if (trxId === null) return;
    setBusy(`pd:${id}`);
    try {
      await api.adminAffiliatePayoutPaid(id, { trxId: trxId.trim() || undefined });
      triggerToast('পরিশোধ সম্পন্ন হিসেবে চিহ্নিত হয়েছে।');
      await load();
    } catch (e: any) {
      triggerToast(e?.message || 'পরিশোধ চিহ্নিত করা যায়নি।');
    } finally {
      setBusy('');
    }
  };

  const rejectPayout = async (id: string) => {
    const reason = window.prompt('অনুরোধ বাতিলের কারণ লিখুন:', '');
    if (reason === null) return;
    if (!reason.trim()) {
      triggerToast('কারণ লেখা ছাড়া বাতিল করা যাবে না।');
      return;
    }
    setBusy(`pr:${id}`);
    try {
      await api.adminAffiliatePayoutReject(id, reason.trim());
      triggerToast('পরিশোধের অনুরোধ বাতিল হয়েছে।');
      await load();
    } catch (e: any) {
      triggerToast(e?.message || 'বাতিল করা যায়নি।');
    } finally {
      setBusy('');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 text-slate-300 py-14">
        <Loader2 className="w-5 h-5 animate-spin text-amber-500" />
        <span className="text-sm font-bold">এফিলিয়েট প্যানেল আনা হচ্ছে…</span>
      </div>
    );
  }

  if (!data) return null;

  const affiliates: any[] = Array.isArray(data.affiliates) ? data.affiliates : [];
  const conversions: any[] = Array.isArray(data.conversions) ? data.conversions : [];
  const payouts: any[] = Array.isArray(data.payouts) ? data.payouts : [];
  const shownConversions = convFilter ? conversions.filter((c) => c.status === convFilter) : conversions;
  const pendingPayouts = payouts.filter((p) => p.status === 'REQUESTED').length;
  const pendingConversions = conversions.filter((c) => c.status === 'PENDING').length;

  return (
    <div className="space-y-4">
      {/* শিরোনাম */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-black uppercase tracking-widest text-amber-500">অ্যাডমিন</p>
          <h2 className="text-xl md:text-2xl font-black text-white leading-tight">এফিলিয়েট ব্যবস্থাপনা</h2>
        </div>
        <button
          onClick={() => { setLoading(true); load(); }}
          className="inline-flex items-center gap-1.5 bg-white/10 hover:bg-white/20 border border-white/10 text-white text-[11px] font-black px-3 py-2 rounded-xl transition-all"
        >
          <RefreshCw className="w-3.5 h-3.5" /> রিফ্রেশ
        </button>
      </div>

      {/* হার বসানো হয়নি — সতর্কতা */}
      {data.ratesConfigured === false ? (
        <div className="flex items-start gap-2 bg-amber-50 border border-amber-300 text-amber-900 rounded-2xl px-4 py-3">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
          <p className="text-xs font-bold leading-relaxed">
            কমিশনের হার এখনো ঠিক করা হয়নি — হার না দেওয়া পর্যন্ত কোনো কমিশন অনুমোদন করা যাবে না।
          </p>
        </div>
      ) : null}

      {/* ট্যাব */}
      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => {
          const active = tab === t.id;
          const count =
            t.id === 'AFFILIATES' ? affiliates.length :
            t.id === 'CONVERSIONS' ? pendingConversions :
            t.id === 'PAYOUTS' ? pendingPayouts : 0;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-[11px] font-black transition-all border ${
                active
                  ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-lg shadow-amber-500/20'
                  : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
              }`}
            >
              {t.icon}
              {t.label}
              {count > 0 ? (
                <span className={`px-1.5 py-0.5 rounded-md text-[9px] ${active ? 'bg-slate-950/10' : 'bg-white/10'}`}>{bnNum(count)}</span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* ================= (a) কমিশনের হার ================= */}
      {tab === 'RATES' ? (
        <div className="space-y-3">
          <div className={card}>
            <div className="flex items-start gap-2 mb-4">
              <span className="text-amber-500 mt-0.5"><Percent className="w-4 h-4" /></span>
              <div>
                <h3 className="text-sm font-black text-slate-900">কমিশনের হার (মালিকের সিদ্ধান্ত)</h3>
                <p className="text-[11px] font-semibold text-slate-400 mt-0.5">
                  প্যাকেজভিত্তিক শতাংশ অথবা নির্দিষ্ট টাকা — দুটোর যেকোনো একটি দিন। শতাংশ আর টাকা একসাথে দিলে নির্দিষ্ট টাকা অগ্রাধিকার পাবে।
                </p>
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              {/* শতাংশ */}
              <div className="bg-slate-50 border border-slate-100 rounded-xl p-4">
                <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-3">শতাংশ (%)</p>
                <div className="space-y-2">
                  {PKGS.map((x) => (
                    <div key={`p-${x.code}`} className="flex items-center gap-2">
                      <span className="w-20 text-[11px] font-black text-slate-600">{x.label}</span>
                      <input
                        value={percent[x.code] || ''}
                        onChange={(e) => setPercent({ ...percent, [x.code]: e.target.value })}
                        placeholder="হার বসান"
                        inputMode="decimal"
                        className={inp}
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* নির্দিষ্ট টাকা */}
              <div className="bg-slate-50 border border-slate-100 rounded-xl p-4">
                <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-3">নির্দিষ্ট টাকা (৳)</p>
                <div className="space-y-2">
                  {PKGS.map((x) => (
                    <div key={`f-${x.code}`} className="flex items-center gap-2">
                      <span className="w-20 text-[11px] font-black text-slate-600">{x.label}</span>
                      <input
                        value={fixed[x.code] || ''}
                        onChange={(e) => setFixed({ ...fixed, [x.code]: e.target.value })}
                        placeholder="হার বসান"
                        inputMode="decimal"
                        className={inp}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-4 max-w-xs">
              <label className={lbl}>সর্বনিম্ন উইথড্র (৳)</label>
              <input
                value={minPayout}
                onChange={(e) => setMinPayout(e.target.value)}
                placeholder="হার বসান"
                inputMode="decimal"
                className={inp}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 mt-5">
              <button
                onClick={saveRates}
                disabled={busy === 'rates'}
                className="inline-flex items-center gap-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-black text-xs px-4 py-2.5 rounded-xl transition-all shadow-lg shadow-amber-500/20"
              >
                {busy === 'rates' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                হার সেভ করুন
              </button>
              <button
                onClick={recompute}
                disabled={busy === 'recompute'}
                className="inline-flex items-center gap-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white font-black text-xs px-4 py-2.5 rounded-xl transition-all"
              >
                {busy === 'recompute' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                পুরোনো শূন্য-কমিশনে হার প্রয়োগ
              </button>
            </div>

            <div className="flex items-start gap-2 mt-4 text-[11px] font-semibold text-slate-500">
              <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <p>
                হার দেওয়ার পর নতুন অর্ডারের কমিশন স্বয়ংক্রিয়ভাবে হিসাব হবে; আগের শূন্য-কমিশনগুলোতে
                “পুরোনো শূন্য-কমিশনে হার প্রয়োগ” চাপলেই হিসাব বসবে।
              </p>
            </div>
          </div>

          {/* বর্তমান হার */}
          <div className={card}>
            <h3 className="text-sm font-black text-slate-900 mb-3">সার্ভারে থাকা বর্তমান হার</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left min-w-[420px]">
                <thead>
                  <tr className="border-b border-slate-200">
                    {['প্যাকেজ', 'শতাংশ', 'নির্দিষ্ট ৳'].map((h) => (
                      <th key={h} className="py-2 px-2 text-[10px] font-black text-slate-400 uppercase tracking-widest">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {PKGS.map((x) => {
                    const pv = data?.rates?.percent?.[x.code];
                    const fv = data?.rates?.fixed?.[x.code];
                    return (
                      <tr key={`cur-${x.code}`} className="border-b border-slate-100 last:border-0">
                        <td className="py-2 px-2 text-xs font-black text-slate-800">{x.label}</td>
                        <td className="py-2 px-2 text-xs font-bold text-slate-600">
                          {typeof pv === 'number' ? `${bnNum(pv)}%` : <span className="text-slate-400">বসানো হয়নি</span>}
                        </td>
                        <td className="py-2 px-2 text-xs font-bold text-slate-600">
                          {typeof fv === 'number' ? taka(fv) : <span className="text-slate-400">বসানো হয়নি</span>}
                        </td>
                      </tr>
                    );
                  })}
                  <tr>
                    <td className="py-2 px-2 text-xs font-black text-slate-800">সর্বনিম্ন উইথড্র</td>
                    <td className="py-2 px-2 text-xs font-bold text-slate-600" colSpan={2}>{taka(data.minPayout)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="text-[10px] font-bold text-slate-400 mt-2">
              সন্দেহজনক ক্লিকের সীমা: ঘণ্টায় {bnNum(data.clickFloodLimit)} ক্লিকের বেশি হলে পতাকা ওঠে।
            </p>
          </div>
        </div>
      ) : null}

      {/* ================= (b) এফিলিয়েট তালিকা ================= */}
      {tab === 'AFFILIATES' ? (
        <div className={card}>
          <h3 className="text-sm font-black text-slate-900 mb-3">এফিলিয়েট তালিকা</h3>
          {affiliates.length === 0 ? (
            <p className="text-xs font-bold text-slate-400 py-6 text-center">এখনো কোনো এফিলিয়েট নেই।</p>
          ) : (
            <div className="overflow-x-auto -mx-1">
              <table className="w-full text-left min-w-[1080px]">
                <thead>
                  <tr className="border-b border-slate-200">
                    {['কোড', 'নাম', 'ফোন', 'কোথায় প্রচার', 'অবস্থা', 'ক্লিক', 'অর্ডার', 'অপেক্ষমাণ', 'অনুমোদিত ৳', 'পরিশোধিত ৳', 'কোড বদল', 'অ্যাকশন'].map((h) => (
                      <th key={h} className="py-2 px-2 text-[10px] font-black text-slate-400 uppercase tracking-widest whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {affiliates.map((a) => (
                    <tr key={a.id} className="border-b border-slate-100 last:border-0 align-top">
                      <td className="py-2.5 px-2 text-xs font-black text-slate-900 whitespace-nowrap">
                        {a.code}
                        {a.suspicious ? (
                          <span className="ml-1 inline-block px-1.5 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 text-[9px] font-black whitespace-nowrap">
                            সন্দেহজনক ক্লিক
                          </span>
                        ) : null}
                      </td>
                      <td className="py-2.5 px-2 text-xs font-bold text-slate-700 whitespace-nowrap">{a.name}</td>
                      <td className="py-2.5 px-2 text-xs font-bold text-slate-600 whitespace-nowrap tabular-nums">{a.phone}</td>
                      <td className="py-2.5 px-2 text-[11px] font-semibold text-slate-500 max-w-[160px]">{a.channel || '—'}</td>
                      <td className="py-2.5 px-2"><Chip map={AFF_STATUS} value={a.status} /></td>
                      <td className="py-2.5 px-2 text-xs font-bold text-slate-700 tabular-nums">{bnNum(a.clicks)}</td>
                      <td className="py-2.5 px-2 text-xs font-bold text-slate-700 tabular-nums">{bnNum(a.orders)}</td>
                      <td className="py-2.5 px-2 text-xs font-bold text-amber-700 tabular-nums">{bnNum(a.pending)}</td>
                      <td className="py-2.5 px-2 text-xs font-black text-emerald-700 tabular-nums whitespace-nowrap">{taka(a.approvedAmt)}</td>
                      <td className="py-2.5 px-2 text-xs font-bold text-slate-600 tabular-nums whitespace-nowrap">{taka(a.paidAmt)}</td>
                      <td className="py-2.5 px-2">
                        <div className="flex items-center gap-1">
                          <input
                            value={codeDraft[a.id] || ''}
                            onChange={(e) => setCodeDraft((p) => ({ ...p, [a.id]: e.target.value }))}
                            placeholder={a.code}
                            className="w-24 bg-slate-50 border-2 border-slate-200 focus:border-amber-500 rounded-lg px-2 py-1 text-[11px] font-bold text-slate-800 outline-none"
                          />
                          <button
                            onClick={() => saveCode(a.id, a.code)}
                            disabled={busy === `code:${a.id}`}
                            className={`${btnSm} bg-slate-900 text-white border-slate-900 hover:bg-slate-800 disabled:opacity-50`}
                          >
                            {busy === `code:${a.id}` ? <Spinner className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                          </button>
                        </div>
                      </td>
                      <td className="py-2.5 px-2">
                        <div className="flex flex-wrap items-center gap-1">
                          <button
                            onClick={() => changeStatus(a.id, 'APPROVED', a.code)}
                            disabled={busy === `st:${a.id}` || a.status === 'APPROVED'}
                            className={`${btnSm} bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 disabled:opacity-40`}
                          >
                            <ThumbsUp className="w-3 h-3" /> অনুমোদন
                          </button>
                          <button
                            onClick={() => changeStatus(a.id, 'SUSPENDED', a.code)}
                            disabled={busy === `st:${a.id}` || a.status === 'SUSPENDED'}
                            className={`${btnSm} bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100 disabled:opacity-40`}
                          >
                            <Ban className="w-3 h-3" /> স্থগিত
                          </button>
                          <button
                            onClick={() => changeStatus(a.id, 'REJECTED', a.code)}
                            disabled={busy === `st:${a.id}` || a.status === 'REJECTED'}
                            className={`${btnSm} bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100 disabled:opacity-40`}
                          >
                            <Ban className="w-3 h-3" /> বাতিল
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex items-start gap-2 mt-3 text-[11px] font-semibold text-slate-500">
            <Link2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <p>কোড বদলালে পুরোনো লিংক আর কাজ করবে না — নতুন লিংক এফিলিয়েটকে জানাতে হবে।</p>
          </div>
        </div>
      ) : null}

      {/* ================= (c) কমিশন ================= */}
      {tab === 'CONVERSIONS' ? (
        <div className={card}>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <h3 className="text-sm font-black text-slate-900">কমিশন তালিকা</h3>
            <select
              value={convFilter}
              onChange={(e) => setConvFilter(e.target.value)}
              className="bg-slate-50 border-2 border-slate-200 focus:border-amber-500 rounded-xl px-3 py-2 text-[11px] font-black text-slate-800 outline-none"
            >
              <option value="">সব</option>
              <option value="PENDING_DELIVERY">ডেলিভারির অপেক্ষায়</option>
              <option value="PENDING">অনুমোদনের অপেক্ষায়</option>
              <option value="APPROVED">অনুমোদিত</option>
              <option value="PAID">পরিশোধিত</option>
              <option value="BLOCKED">আটকে যাওয়া</option>
            </select>
          </div>

          {shownConversions.length === 0 ? (
            <p className="text-xs font-bold text-slate-400 py-6 text-center">এই অবস্থায় কোনো কমিশন নেই।</p>
          ) : (
            <div className="overflow-x-auto -mx-1">
              <table className="w-full text-left min-w-[1080px]">
                <thead>
                  <tr className="border-b border-slate-200">
                    {['এফিলিয়েট', 'অর্ডার রেফ', 'প্যাকেজ', 'অর্ডারের টাকা', 'কমিশন', 'নিয়ম', 'অবস্থা', 'কারণ', 'অ্যাকশন'].map((h) => (
                      <th key={h} className="py-2 px-2 text-[10px] font-black text-slate-400 uppercase tracking-widest whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {shownConversions.map((c) => {
                    const rule = c.rule || {};
                    const needsRate = rule.needsRate === true || Number(c.commission) === 0 || rule.kind === 'UNSET';
                    const ruleText =
                      rule.kind === 'FIXED'
                        ? `নির্দিষ্ট ৳${bnNum(rule.value)}`
                        : rule.kind === 'PERCENT'
                        ? `${bnNum(rule.value)}% (অর্ডারের ${taka(rule.base)})`
                        : 'হার বসানো হয়নি';
                    return (
                      <tr key={c.id} className="border-b border-slate-100 last:border-0 align-top">
                        <td className="py-2.5 px-2 text-xs font-bold text-slate-800 whitespace-nowrap">
                          {c.affiliateName}
                          <span className="block text-[10px] font-black text-slate-400">{c.code}</span>
                        </td>
                        <td className="py-2.5 px-2 text-xs font-black text-slate-900 tabular-nums whitespace-nowrap">
                          {String(c.docId || '').slice(-6) || '—'}
                        </td>
                        <td className="py-2.5 px-2 text-xs font-bold text-slate-600 whitespace-nowrap">{pkgLabel(c.packageType)}</td>
                        <td className="py-2.5 px-2 text-xs font-bold text-slate-700 tabular-nums whitespace-nowrap">{taka(c.orderAmount)}</td>
                        <td className="py-2.5 px-2 text-xs font-black tabular-nums whitespace-nowrap text-slate-900">
                          {Number(c.commission) > 0 ? taka(c.commission) : <span className="text-slate-400">শূন্য</span>}
                          {needsRate ? (
                            <span className="ml-1 inline-block px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200 text-[9px] font-black whitespace-nowrap">
                              হার বসানো হয়নি
                            </span>
                          ) : null}
                        </td>
                        <td className="py-2.5 px-2 text-[11px] font-semibold text-slate-500 max-w-[150px]">{ruleText}</td>
                        <td className="py-2.5 px-2"><Chip map={CONV_STATUS} value={c.status} /></td>
                        <td className="py-2.5 px-2 text-[11px] font-semibold text-slate-500 max-w-[160px]">{c.reason || '—'}</td>
                        <td className="py-2.5 px-2">
                          <div className="flex flex-wrap items-center gap-1">
                            {c.status === 'PENDING' ? (
                              <button
                                onClick={() => approveConversion(c.id)}
                                disabled={busy === `ap:${c.id}`}
                                className={`${btnSm} bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 disabled:opacity-50`}
                              >
                                {busy === `ap:${c.id}` ? <Spinner className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3 h-3" />} অনুমোদন
                              </button>
                            ) : null}
                            <button
                              onClick={() => rejectConversion(c.id)}
                              disabled={busy === `rj:${c.id}`}
                              className={`${btnSm} bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100 disabled:opacity-50`}
                            >
                              {busy === `rj:${c.id}` ? <Spinner className="w-3 h-3 animate-spin" /> : <Ban className="w-3 h-3" />} বাতিল
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {data.ratesConfigured === false ? (
            <p className="text-[11px] font-black text-amber-700 mt-3">
              হার বসানোর আগে কোনো কমিশন অনুমোদন করা যাবে না।
            </p>
          ) : null}
        </div>
      ) : null}

      {/* ================= (d) পরিশোধের অনুরোধ ================= */}
      {tab === 'PAYOUTS' ? (
        <div className={card}>
          <div className="flex items-center gap-2 mb-3">
            <span className="text-amber-500"><Banknote className="w-4 h-4" /></span>
            <h3 className="text-sm font-black text-slate-900">পরিশোধের অনুরোধ</h3>
          </div>

          {payouts.length === 0 ? (
            <p className="text-xs font-bold text-slate-400 py-6 text-center">এখনো কোনো উইথড্র অনুরোধ নেই।</p>
          ) : (
            <div className="overflow-x-auto -mx-1">
              <table className="w-full text-left min-w-[900px]">
                <thead>
                  <tr className="border-b border-slate-200">
                    {['এফিলিয়েট', 'টাকা', 'পদ্ধতি', 'অ্যাকাউন্ট', 'অবস্থা', 'তারিখ', 'অ্যাকশন'].map((h) => (
                      <th key={h} className="py-2 px-2 text-[10px] font-black text-slate-400 uppercase tracking-widest whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {payouts.map((p) => (
                    <tr key={p.id} className="border-b border-slate-100 last:border-0 align-top">
                      <td className="py-2.5 px-2 text-xs font-bold text-slate-800 whitespace-nowrap">
                        {p.affiliateName}
                        <span className="block text-[10px] font-black text-slate-400">{p.code}</span>
                      </td>
                      <td className="py-2.5 px-2 text-xs font-black text-slate-900 tabular-nums whitespace-nowrap">{taka(p.amount)}</td>
                      <td className="py-2.5 px-2 text-xs font-bold text-slate-600 whitespace-nowrap">{methodLabel(p.method)}</td>
                      <td className="py-2.5 px-2 text-xs font-bold text-slate-700 tabular-nums whitespace-nowrap">
                        {p.accountNo || '—'}
                        {p.trxId ? <span className="block text-[10px] font-semibold text-slate-400">TrxID: {p.trxId}</span> : null}
                      </td>
                      <td className="py-2.5 px-2"><Chip map={PAY_STATUS} value={p.status} /></td>
                      <td className="py-2.5 px-2 text-[11px] font-bold text-slate-500 whitespace-nowrap">{shortDate(p.requestedAt)}</td>
                      <td className="py-2.5 px-2">
                        <div className="flex flex-wrap items-center gap-1">
                          <button
                            onClick={() => markPaid(p.id)}
                            disabled={busy === `pd:${p.id}` || p.status === 'PAID'}
                            className={`${btnSm} bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 disabled:opacity-40`}
                          >
                            {busy === `pd:${p.id}` ? <Spinner className="w-3 h-3 animate-spin" /> : <BadgeCheck className="w-3 h-3" />} টাকা পাঠানো হয়েছে
                          </button>
                          <button
                            onClick={() => rejectPayout(p.id)}
                            disabled={busy === `pr:${p.id}` || p.status !== 'REQUESTED'}
                            className={`${btnSm} bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100 disabled:opacity-40`}
                          >
                            {busy === `pr:${p.id}` ? <Spinner className="w-3 h-3 animate-spin" /> : <Ban className="w-3 h-3" />} বাতিল
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex items-start gap-2 mt-3 text-[11px] font-semibold text-slate-500">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <p>টাকা পাঠানোর পর “টাকা পাঠানো হয়েছে” চাপলে সংশ্লিষ্ট কমিশনগুলো পরিশোধিত হিসেবে চিহ্নিত হবে।</p>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default AffiliateAdmin;
