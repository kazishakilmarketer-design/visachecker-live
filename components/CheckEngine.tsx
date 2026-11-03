import React, { useEffect, useRef, useState } from 'react';
import {
  Search, Loader2, ShieldCheck, ShieldAlert, ShieldX, Upload, X, FileText,
  Sparkles, ArrowRight, Phone, BadgeCheck,
} from 'lucide-react';
import api from '../services/api';
import { COUNTRIES, VISA_TYPES, BENGALI_STRINGS } from '../constants';
import { PackageType } from '../types';
import GuestReturnLink from './GuestReturnLink';
import GuestPayCard from './GuestPayCard';

/* প্যানেলের প্যাকেজ-তালিকা না পাওয়া গেলে দেখানোর জন্য ফলব্যাক (দাম সার্ভারেই ঠিক হয়) */
const FALLBACK_PACKAGES = [PackageType.REGULAR, PackageType.EXPRESS, PackageType.EMBASSY].map(
  (code) => ({
    code,
    nameBn: BENGALI_STRINGS.packages[code].name,
    price: BENGALI_STRINGS.packages[code].price,
    timeBn: BENGALI_STRINGS.packages[code].time,
  })
);

/**
 * CheckEngine — সাইটের মূল যাচাই ইঞ্জিন, দুই অংশে:
 *   ১) এজেন্সি যাচাই (ফ্রি) — BMET/oep.gov.bd সরকারি তালিকা থেকে RL নম্বর/নাম
 *   ২) ভিসা ও নথিপত্র যাচাই (পেইড) — সাইন-আপ ছাড়াই ছবি জমা → সাথে সাথে ফ্রি প্রাথমিক স্ক্যান →
 *      তারপরই পেমেন্ট (বিকাশ মার্চেন্ট + TrxID) → পুরো রিপোর্ট। অ্যাকাউন্ট খোলা সম্পূর্ণ ঐচ্ছিক
 *      ও পেমেন্টের পরে — ফোন নম্বর বাধ্যতামূলক, যাতে রিপোর্ট সবসময় পৌঁছে দেওয়া যায়।
 * হিরো সেকশনে (compact) এবং আলাদা পেজেও ব্যবহার করা যায়।
 */

interface Props {
  triggerToast?: (msg: string) => void;
  onNeedAccount?: (docId?: string) => void;
  initialTab?: 'LICENCE' | 'AUDIT';
  compact?: boolean;
}

type Lic = {
  found: boolean;
  query?: string;
  rl_no?: string;
  name?: string;
  status?: string;
  status_bn?: string;
  risk?: string;
  valid_until?: string;
  address?: string;
  matched_by?: string;
  also_found?: string[];
};

const RISK: Record<string, { badge: string; text: string; icon: React.ReactNode }> = {
  LOW: {
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    text: 'লাইসেন্স সক্রিয় — সরকারি তালিকা অনুযায়ী এই এজেন্সি এখন কাজ করার অনুমতি পেয়েছে। তবু কাগজ হাতে পাওয়ার পর সেটিও একবার যাচাই করে নিন।',
    icon: <ShieldCheck className="w-5 h-5 text-emerald-400" />,
  },
  HIGH: {
    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    text: 'লাইসেন্সের মেয়াদ শেষ — এদের হাতে টাকা দেওয়ার আগে খুব ভালো করে ভাবুন, আর চাইলে BMET-এ সরাসরি ফোন করে মিলিয়ে নিন।',
    icon: <ShieldAlert className="w-5 h-5 text-amber-400" />,
  },
  CRITICAL: {
    badge: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    text: 'সরকার এই লাইসেন্স বাতিল বা স্থগিত করেছে — অত্যন্ত ঝুঁকিপূর্ণ। এখনই টাকা দেওয়া বন্ধ রাখুন।',
    icon: <ShieldX className="w-5 h-5 text-rose-400" />,
  },
  UNKNOWN: {
    badge: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
    text: 'সরকারি তালিকায় এই নাম পাওয়া যায়নি — এটাই সবচেয়ে বড় সতর্ক সংকেত। টাকা দেওয়ার আগে অবশ্যই BMET-এ যাচাই করুন।',
    icon: <ShieldX className="w-5 h-5 text-slate-300" />,
  },
};

const CheckEngine: React.FC<Props> = ({ triggerToast, onNeedAccount, initialTab = 'AUDIT', compact }) => {
  const [tab, setTab] = useState<'LICENCE' | 'AUDIT'>(initialTab);

  /* ---------- ১) ফ্রি এজেন্সি যাচাই ---------- */
  const [q, setQ] = useState('');
  const [licBusy, setLicBusy] = useState(false);
  const [lic, setLic] = useState<Lic | null>(null);
  const [licErr, setLicErr] = useState('');

  const runLicence = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const query = q.trim();
    if (query.length < 3) {
      setLicErr('এজেন্সির নাম বা RL নম্বর লিখুন (অন্তত ৩ অক্ষর)।');
      return;
    }
    setLicErr('');
    setLicBusy(true);
    setLic(null);
    try {
      const r: any = await api.licenceCheck(query);
      setLic(r);
    } catch (e: any) {
      setLicErr(e?.message || 'খোঁজা যায়নি — আবার চেষ্টা করুন।');
    } finally {
      setLicBusy(false);
    }
  };

  /* ---------- ২) পেইড: সাইন-আপ ছাড়া কাগজ জমা ---------- */
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({ country: '', visaType: '', agencyName: '', phone: '' });
  const [phoneErr, setPhoneErr] = useState('');
  const [payInfo, setPayInfo] = useState<{ paymentNumber?: string; paymentInstructions?: string }>({});
  /* প্যাকেজ বাছাই — ডিফল্ট রেগুলার (৳৫০০); দাম সার্ভারই ঠিক করে */
  const [pkg, setPkg] = useState<string>(PackageType.REGULAR);
  const [pkgList, setPkgList] = useState<any[]>([]);
  const [dataUrl, setDataUrl] = useState('');
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [result, setResult] = useState<any>(null);
  const [mine, setMine] = useState<any[]>([]);
  const [guestToken, setGuestToken] = useState<string>('');

  const loadMine = () =>
    api.guestDocs()
      .then((r) => {
        setMine(r.docs || []);
        if (r.token) setGuestToken(r.token);
      })
      .catch(() => {});
  useEffect(() => {
    loadMine();
  }, []);

  /* পেমেন্ট নম্বর ও নির্দেশনা — সাইন-আপ ছাড়াই দেখানো হয়; সাথে প্যাকেজের তালিকা */
  useEffect(() => {
    api.publicInfo()
      .then((p) => {
        setPayInfo({ paymentNumber: p.paymentNumber, paymentInstructions: p.paymentInstructions });
        const list = (p.packages || [])
          .filter((x: any) => x.active !== false)
          .map((x: any) => ({
            code: x.code,
            nameBn: x.nameBn || x.code,
            price: Number(x.price),
            timeBn: x.timeBn || '',
          }));
        if (list.length) setPkgList(list);
      })
      .catch(() => {});
  }, []);

  /* ১১ ডিজিটের বাংলাদেশি নম্বর — সার্ভারের নিয়মের সাথে হুবহু একই */
  const normPhone = (raw: string) => {
    let s = String(raw || '').replace(/[^\d+]/g, '').replace(/^\+/, '');
    if (s.startsWith('88')) s = s.slice(2);
    if (/^01[3-9]\d{8}$/.test(s)) return s;
    if (/^1[3-9]\d{8}$/.test(s)) return '0' + s;
    return '';
  };
  const PHONE_ERR = 'সঠিক মোবাইল নম্বর দিন (১১ ডিজিট, যেমন ০১৭১২৩৪৫৬৭৮)';

  const returnUrl = guestToken
    ? `${window.location.origin}/#/r/${guestToken}`
    : '';
  // ফিরতি লিংকের টোকেন জানা থাকলে সোজা রিপোর্ট পাতায় নিয়ে যাওয়া হয়
  const openReport = (tok?: string) => {
    const t = tok || guestToken;
    if (t) window.location.hash = '/r/' + t;
  };

  const pickFile = (f?: File | null) => {
    if (!f) return;
    if (f.size > 8 * 1024 * 1024) {
      setErr('ফাইল বড় হয়ে গেছে (সর্বোচ্চ ৮MB)। ছোট ছবি দিন।');
      return;
    }
    setErr('');
    setFileName(f.name);
    const rd = new FileReader();
    rd.onload = () => setDataUrl(String(rd.result || ''));
    rd.readAsDataURL(f);
  };

  const submitAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.country || !form.visaType) return setErr('দেশ ও ভিসার ধরন বেছে নিন।');
    if (!dataUrl) return setErr('ভিসা বা নথির ছবি দিন (JPG/PNG/PDF)।');
    /* মোবাইল নম্বর বাধ্যতামূলক — রিপোর্ট প্রস্তুত হলে এই নম্বরেই জানানো হবে */
    const phoneNorm = normPhone(form.phone);
    if (!phoneNorm) {
      setPhoneErr(PHONE_ERR);
      return setErr('জমা দেওয়ার আগে সঠিক মোবাইল/হোয়াটসঅ্যাপ নম্বরটি দিন।');
    }
    setPhoneErr('');
    setBusy(true);
    setErr('');
    setResult(null);
    try {
      const r = await api.guestCreateDoc({
        country: form.country,
        visaType: form.visaType,
        agencyName: form.agencyName || undefined,
        phone: phoneNorm,
        packageType: pkg,
        imageBase64: dataUrl,
      });
      setResult(r);
      if (r.guestToken) setGuestToken(r.guestToken);
      if (r.paymentNumber) setPayInfo({ paymentNumber: r.paymentNumber, paymentInstructions: r.paymentInstructions });
      triggerToast?.('জমা হয়েছে — ফ্রি প্রাথমিক স্ক্যান তৈরি');
      loadMine();
    } catch (e: any) {
      setErr(e?.message || 'জমা দেওয়া যায়নি — আবার চেষ্টা করুন।');
    } finally {
      setBusy(false);
    }
  };

  const score = Number(result?.preliminary?.score ?? -1);
  const pRiskFs: string[] = result?.preliminary?.riskFactors || [];
  /* এজেন্সি-লাইন দুই জায়গা থেকে আসতে পারে: ফ্রি ট্যাবের নিজের খোঁজা (lic) আর
     জমা দেওয়া কাগজের সঙ্গে সার্ভারের মিলিয়ে দেওয়া (result.licence)। আগে শুধু
     result.licence পড়া হচ্ছিল — ব্যবহারকারী বৈধ লাইসেন্স (যেমন RL1857) চেকে
     দেখার পরেও কাগজ জমা দিলে নিচে "সরকারি তালিকায় পাওয়া যায়নি" দেখাত, কারণ
     ফর্মের নাম কোনো লাইসেন্সের সঙ্গে না মিললে result.licence.found=false আসে।
     নিয়ম: যে সোর্সেই "পাওয়া গেছে" থাকে, সেটাই দেখানো হয়; না পেলে ট্যাবের নিজের
     ফল (ব্যবহারকারীর সবচেয়ে সদ্য খোঁজা) আগে, তারপর সার্ভারের ফল। */
  const licSources: (Lic | null)[] = [lic, result?.licence || null];
  const licRes: Lic | null = licSources.find((x) => x && x.found) || licSources.find(Boolean) || null;
  const licStyle = RISK[licRes?.risk || 'UNKNOWN'];
  const inp =
    'w-full bg-slate-950/60 border border-white/10 text-white placeholder-slate-500 rounded-xl px-4 py-3 font-semibold focus:outline-none focus:border-amber-500/60 transition-colors text-sm';

  return (
    <div className={`bg-slate-900/70 backdrop-blur-xl border border-white/10 rounded-[1.75rem] shadow-2xl ${compact ? 'p-4 md:p-5' : 'p-6 md:p-8'}`}>
      {/* দুই ট্যাব */}
      <div className="grid grid-cols-2 gap-2 mb-5">
        <button
          onClick={() => setTab('AUDIT')}
          className={`px-3 py-3 rounded-2xl text-[11px] md:text-xs font-black leading-snug transition-all ${
            tab === 'AUDIT'
              ? 'bg-amber-500 text-slate-900 shadow-lg shadow-amber-500/20'
              : 'bg-white/5 text-slate-300 hover:bg-white/10 border border-white/10'
          }`}
        >
          🟡 ভিসা ও নথিপত্র যাচাই
          <span className="block text-[9px] font-bold opacity-80 mt-0.5">পেইড · ৳৫০০ থেকে</span>
        </button>
        <button
          onClick={() => setTab('LICENCE')}
          className={`px-3 py-3 rounded-2xl text-[11px] md:text-xs font-black leading-snug transition-all ${
            tab === 'LICENCE'
              ? 'bg-emerald-500 text-slate-900 shadow-lg shadow-emerald-500/20'
              : 'bg-white/5 text-slate-300 hover:bg-white/10 border border-white/10'
          }`}
        >
          🟢 এজেন্সি নিবন্ধন যাচাই
          <span className="block text-[9px] font-bold opacity-80 mt-0.5">সম্পূর্ণ ফ্রি · লগইন লাগবে না</span>
        </button>
      </div>

      {/* ================= ফ্রি: এজেন্সি যাচাই ================= */}
      {tab === 'LICENCE' && (
        <div>
          <form onSubmit={runLicence} className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="RL নম্বর বা এজেন্সির নাম"
                className={`${inp} pl-11`}
              />
            </div>
            <button
              type="submit"
              disabled={licBusy}
              className="bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-900 px-6 py-3 rounded-xl font-black text-sm shrink-0 flex items-center justify-center gap-2 active:scale-95"
            >
              {licBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
              ফ্রি যাচাই
            </button>
          </form>
          <p className="text-[10px] text-slate-500 font-semibold mt-2">
            সূত্র: জনশক্তি কর্মসংস্থান ও প্রশিক্ষণ ব্যুরো (BMET) — oep.gov.bd · টাকা দেওয়ার আগে নিজের চোখে দেখে নিন
          </p>

          {licErr && <p className="text-rose-300 text-xs font-bold mt-3">{licErr}</p>}

          {lic && (
            <div className={`mt-4 rounded-2xl border p-4 ${licStyle.badge}`}>
              <div className="flex items-start gap-3">
                {licStyle.icon}
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-black uppercase tracking-widest">
                    {lic.found ? lic.status_bn || lic.status : 'সরকারি তালিকায় নেই'}
                  </div>
                  <h3 className="text-base md:text-lg font-black break-words mt-1">
                    {lic.found ? lic.name : `“${lic.query}” — এই নামে লাইসেন্স পাওয়া যায়নি`}
                  </h3>
                  <p className="text-[11px] md:text-xs font-semibold mt-2 leading-relaxed opacity-90">{licStyle.text}</p>
                  {lic.found && (
                    <p className="text-[11px] mt-2 font-bold opacity-90">
                      {lic.rl_no}
                      {lic.valid_until ? ` · মেয়াদ: ${lic.valid_until}` : ''}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          <button
            onClick={() => setTab('AUDIT')}
            className="mt-4 w-full bg-white/5 hover:bg-white/10 border border-white/10 text-white py-3 rounded-2xl font-bold text-xs flex items-center justify-center gap-2 transition-colors"
          >
            এজেন্সি বৈধ হলেও কাগজ জাল হতে পারে — আমার নথিও যাচাই করুন
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ================= পেইড: কাগজ যাচাই (সাইন-আপ ছাড়া জমা) ================= */}
      {tab === 'AUDIT' && (
        <div>
          {!result && (
            <form onSubmit={submitAudit} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={form.country}
                  onChange={(e) => setForm({ ...form, country: e.target.value })}
                  className={inp}
                >
                  <option value="">দেশ বেছে নিন</option>
                  {COUNTRIES.map((c) => (
                    <option key={c.nameBn} value={c.nameBn}>{c.nameBn}</option>
                  ))}
                </select>
                <select
                  value={form.visaType}
                  onChange={(e) => setForm({ ...form, visaType: e.target.value })}
                  className={inp}
                >
                  <option value="">ভিসার ধরন</option>
                  {VISA_TYPES.map((v) => (
                    <option key={v} value={v}>{v}</option>
                  ))}
                </select>
              </div>
              <input
                value={form.agencyName}
                onChange={(e) => setForm({ ...form, agencyName: e.target.value })}
                placeholder="এজেন্সির নাম (লিখলে সরকারি তালিকায় মিলিয়ে দেখা হবে)"
                className={inp}
              />

              {/* অডিট প্যাকেজ বাছাই — গেস্টও এক্সপ্রেস/এক্সপার্ট নিতে পারে */}
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1.5">
                  অডিট প্যাকেজ বেছে নিন *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(pkgList.length ? pkgList : FALLBACK_PACKAGES).map((p: any) => {
                    const on = pkg === p.code;
                    return (
                      <button
                        type="button"
                        key={p.code}
                        onClick={() => setPkg(p.code)}
                        className={`text-left rounded-xl border px-3 py-2.5 transition-colors ${
                          on
                            ? 'bg-amber-500 text-slate-900 border-amber-400 shadow-lg shadow-amber-500/20'
                            : 'bg-slate-950/60 text-slate-200 border-white/10 hover:border-amber-500/40'
                        }`}
                      >
                        <span className="block text-[11px] font-black leading-tight">{p.nameBn}</span>
                        <span className={`block text-[11px] font-bold mt-0.5 ${on ? 'text-slate-900/85' : 'text-slate-400'}`}>
                          ৳{p.price}
                          {p.timeBn ? ` · ${p.timeBn}` : ''}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[10px] text-slate-500 font-semibold mt-1.5">
                  দাম সার্ভারেই ঠিক হয় — এখন বেছে নিলেন:{' '}
                  <b className="text-slate-300">
                    {(pkgList.length ? pkgList : FALLBACK_PACKAGES).find((p: any) => p.code === pkg)?.nameBn || pkg}
                  </b>
                </p>
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1.5">
                  আপনার মোবাইল/হোয়াটসঅ্যাপ নম্বর *
                </label>
                <div className="relative">
                  <Phone className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                  <input
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel"
                    required
                    value={form.phone}
                    onChange={(e) => {
                      setForm({ ...form, phone: e.target.value });
                      if (phoneErr) setPhoneErr('');
                    }}
                    onBlur={() => setPhoneErr(form.phone && !normPhone(form.phone) ? PHONE_ERR : '')}
                    placeholder="০১৭১২৩৪৫৬৭৮"
                    className={`${inp} pl-11 ${phoneErr ? 'border-rose-500/60' : ''}`}
                  />
                </div>
                {phoneErr
                  ? <p className="text-rose-300 text-[11px] font-bold mt-1.5">{phoneErr}</p>
                  : <p className="text-[10px] text-slate-500 font-semibold mt-1.5">রিপোর্ট প্রস্তুত হলে এই নম্বরে জানাব</p>}
              </div>

              <input
                ref={fileRef}
                type="file"
                accept="image/*,.pdf"
                className="hidden"
                onChange={(e) => pickFile(e.target.files?.[0])}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="w-full border-2 border-dashed border-white/15 hover:border-amber-500/50 rounded-2xl p-4 text-center transition-colors"
              >
                {dataUrl ? (
                  <span className="flex items-center justify-center gap-2 text-emerald-300 font-bold text-xs">
                    <FileText className="w-4 h-4" /> {fileName} — বদলাতে চাপুন
                  </span>
                ) : (
                  <span className="flex flex-col items-center gap-1 text-slate-300">
                    <Upload className="w-5 h-5 text-amber-400" />
                    <span className="font-bold text-xs">ভিসা বা নথির ছবি তুলে দিন বা ফাইল বাছুন</span>
                    <span className="text-[10px] text-slate-500 font-semibold">JPG · PNG · PDF · সর্বোচ্চ ৮MB</span>
                  </span>
                )}
              </button>

              {err && <p className="text-rose-300 text-xs font-bold">{err}</p>}

              <button
                type="submit"
                disabled={busy}
                className="w-full bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-900 py-4 rounded-2xl font-black text-sm flex items-center justify-center gap-2 active:scale-95 shadow-xl shadow-amber-500/20"
              >
                {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <Sparkles className="w-5 h-5" />}
                {busy ? 'স্ক্যান চলছে…' : 'ফ্রি প্রাথমিক স্ক্যান করুন'}
              </button>

              <p className="text-[10px] text-slate-500 font-semibold text-center leading-relaxed">
                ✓ অ্যাকাউন্ট ছাড়াই জমা দেওয়া যায় · ✓ আগে ফ্রি স্ক্যান, পরে পেমেন্ট · ✓ আপনার ছবি কারও কাছে যায় না
              </p>
            </form>
          )}

          {result && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-white/10 bg-slate-950/50 p-4">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                    ফ্রি প্রাথমিক স্ক্যান
                  </span>
                  <span className="text-[10px] font-black uppercase tracking-widest text-amber-400">
                    {result.doc?.id}
                  </span>
                </div>

                {score >= 0 ? (
                  <>
                    <div className="flex items-end gap-3">
                      <span className="text-4xl font-black text-white">{score}</span>
                      <span className="text-sm font-bold text-slate-400 mb-1">/ ১০০ নিশ্চয়তা স্কোর</span>
                    </div>
                    <div className="h-2 rounded-full bg-white/10 mt-3 overflow-hidden">
                      <div
                        className={`h-full ${score >= 75 ? 'bg-emerald-500' : score >= 45 ? 'bg-amber-500' : 'bg-rose-500'}`}
                        style={{ width: `${Math.max(4, score)}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-slate-400 font-semibold mt-3 leading-relaxed">
                      {result.preliminary?.findings || 'প্রাথমিক স্ক্যান সম্পন্ন।'}
                    </p>
                    {pRiskFs.length > 0 && (
                      <ul className="mt-3 space-y-1.5">
                        {pRiskFs.slice(0, 4).map((f, i) => (
                          <li key={i} className="text-[11px] text-amber-300 font-semibold flex gap-2">
                            <span>•</span> {f}
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                ) : (
                  <p className="text-[12px] text-slate-300 font-semibold leading-relaxed">
                    আপনার কাগজ জমা হয়ে গেছে ✓ — বিশ্লেষণ কিছুক্ষণের মধ্যেই রিপোর্টে দেখা যাবে।
                  </p>
                )}
              </div>

              {licRes && (
                <div className={`rounded-2xl border p-4 ${licStyle.badge}`}>
                  <div className="flex items-start gap-3">
                    {licStyle.icon}
                    <div className="min-w-0">
                      <div className="text-[10px] font-black uppercase tracking-widest">এজেন্সি যাচাই</div>
                      <p className="text-sm font-black mt-1 break-words">
                        {licRes.found ? `${licRes.name} (${licRes.rl_no}) — ${licRes.status_bn || licRes.status}` : `“${licRes.query || licRes.name || ''}” — সরকারি তালিকায় পাওয়া যায়নি`}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* ৩) পেমেন্ট এখনই — কোনো অ্যাকাউন্ট ছাড়াই */}
              <GuestPayCard
                docId={result.doc?.id}
                amount={result.doc?.amount}
                paymentStatus={result.doc?.payment_status}
                paymentNumber={payInfo.paymentNumber}
                paymentInstructions={payInfo.paymentInstructions}
                onNeedAccount={() => onNeedAccount?.(result.doc?.id)}
                triggerToast={triggerToast}
                onSeeReport={returnUrl ? () => openReport() : undefined}
              />

              {returnUrl && <GuestReturnLink url={returnUrl} compact />}

              {returnUrl && (
                <button
                  onClick={() => openReport()}
                  className="w-full bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-200 py-3 rounded-2xl font-bold text-xs flex items-center justify-center gap-2 transition-colors"
                >
                  <FileText className="w-4 h-4" /> রিপোর্ট পাতায় দেখুন (লগইন ছাড়াই)
                </button>
              )}

              <button
                onClick={() => {
                  setResult(null);
                  setDataUrl('');
                  setFileName('');
                  setForm({ country: '', visaType: '', agencyName: '', phone: '' });
                }}
                className="w-full bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 py-3 rounded-2xl font-bold text-xs"
              >
                আরেকটি কাগজ যাচাই করব
              </button>
            </div>
          )}

          {/* গেস্টের আগের জমাগুলো */}
          {!result && mine.length > 0 && (
            <div className="mt-4 border-t border-white/10 pt-4">
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2">
                আপনার জমাগুলো ({mine.length}টি)
              </p>
              <div className="space-y-2">
                {mine.slice(0, 3).map((d) => (
                  <button
                    key={d.id}
                    onClick={() => openReport()}
                    className="w-full text-left bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl px-3 py-2 flex items-center justify-between gap-2 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-white truncate">
                        {d.country} · {d.visaType}
                      </p>
                      <p className="text-[10px] text-slate-400 font-semibold">
                        {d.id} · {d.paymentStatus === 'PAID' ? 'পেমেন্ট হয়েছে ✓' : `৳${d.amount} বাকি`}
                      </p>
                    </div>
                    <span className="shrink-0 flex items-center gap-1 text-[10px] font-bold text-emerald-300">
                      রিপোর্ট <BadgeCheck className={`w-4 h-4 ${d.paymentStatus === 'PAID' ? 'text-emerald-400' : 'text-slate-500'}`} />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default CheckEngine;
