import React, { useEffect, useState } from 'react';
import {
  Save, Loader2, CreditCard, Mail, Package, Sparkles, Settings2, Plus, Trash2,
  RotateCcw, Send, Database, RefreshCw, Download, CheckCircle2, AlertCircle, ShieldCheck, Globe, Link2
} from 'lucide-react';
import api from '../services/api';

interface AdminSettingsProps {
  triggerToast: (msg: string) => void;
  onChanged?: () => void;
}

type Pkg = {
  code: string;
  nameBn: string;
  nameEn: string;
  price: number;
  timeBn: string;
  timeSub: string;
  active: boolean;
};

const TABS = [
  { id: 'PAYMENT', label: 'পেমেন্ট', icon: <CreditCard className="w-4 h-4" /> },
  { id: 'EMAIL', label: 'ইমেইল / SMTP', icon: <Mail className="w-4 h-4" /> },
  { id: 'PACKAGES', label: 'সার্ভিস প্যাকেজ', icon: <Package className="w-4 h-4" /> },
  { id: 'AI', label: 'AI সেটিংস', icon: <Sparkles className="w-4 h-4" /> },
  { id: 'SEO', label: 'সার্চ ও ইন্টিগ্রেশন', icon: <Globe className="w-4 h-4" /> },
  { id: 'SYSTEM', label: 'সিস্টেম ও ডেটা', icon: <Settings2 className="w-4 h-4" /> },
] as const;

const inp =
  'w-full bg-slate-50 border-2 border-slate-200 focus:border-amber-500 focus:bg-white rounded-xl px-4 py-3 outline-none font-semibold text-slate-900 transition-all';
const lbl = 'text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1 mb-1 block';
const card = 'bg-white border border-slate-100 rounded-2xl p-5 shadow-sm';

const AdminSettings: React.FC<AdminSettingsProps> = ({ triggerToast, onChanged }) => {
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('PAYMENT');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [selftestOut, setSelftestOut] = useState<any>(null);

  const [s, setS] = useState<any>({});
  const [pkgs, setPkgs] = useState<Pkg[]>([]);
  const [smtpPass, setSmtpPass] = useState('');
  const [aiKey, setAiKey] = useState('');
  const [bingKey, setBingKey] = useState('');
  const [gaJson, setGaJson] = useState('');
  const [seoOut, setSeoOut] = useState<any>(null);
  const [seoTesting, setSeoTesting] = useState(false);

  const load = async () => {
    try {
      const d = await api.adminSettings();
      setS(d);
      setPkgs(Array.isArray(d.packages) ? d.packages : []);
    } catch (e: any) {
      triggerToast(e?.message || 'সেটিংস আনা যায়নি');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const set = (k: string, v: any) => setS((p: any) => ({ ...p, [k]: v }));

  const save = async () => {
    setSaving(true);
    try {
      const payload: any = {
        payment_number: s.payment_number,
        payment_instructions: s.payment_instructions,
        smtp_host: s.smtp_host,
        smtp_port: s.smtp_port,
        smtp_user: s.smtp_user,
        smtp_from: s.smtp_from,
        smtp_enabled: s.smtp_enabled === '1' || s.smtp_enabled === true ? '1' : '0',
        ai_model: s.ai_model,
        ai_enabled: s.ai_enabled === '1' || s.ai_enabled === true ? '1' : '0',
        maintenance: s.maintenance === '1' || s.maintenance === true ? '1' : '0',
        maintenance_msg: s.maintenance_msg,
        company_phone: s.company_phone,
        company_whatsapp: s.company_whatsapp,
        company_address: s.company_address,
        ga4_property_id: s.ga4_property_id,
        packages: pkgs,
      };
      if (smtpPass.trim()) payload.smtp_pass = smtpPass.trim();
      if (aiKey.trim()) payload.gemini_api_key = aiKey.trim();
      if (bingKey.trim()) payload.bing_api_key = bingKey.trim();
      if (gaJson.trim()) payload.ga4_service_account_json = gaJson.trim();
      const r = await api.saveSettings(payload);
      setS((p: any) => ({ ...p, ...(r.settings || {}) }));
      const hadSmtpPass = !!smtpPass.trim();
      const hadAiKey = !!aiKey.trim();
      const hadSeo = !!bingKey.trim() || !!gaJson.trim();
      setSmtpPass('');
      setAiKey('');
      setBingKey('');
      setGaJson('');
      triggerToast(
        hadSmtpPass || hadAiKey || hadSeo
          ? 'সেটিংস সেভ হয়েছে ✅ পাসওয়ার্ড/key-ও সেভ হয়েছে'
          : 'সেটিংস সেভ হয়েছে ✅ সাথে সাথেই কার্যকর'
      );
      await load();
      onChanged?.();
    } catch (e: any) {
      triggerToast(e?.message || 'সেভ করা যায়নি');
    } finally {
      setSaving(false);
    }
  };

  const runSmtpTest = async () => {
    setTesting(true);
    try {
      // প্যানেলে যা লেখা আছে (পাসওয়ার্ডসহ) সেটাই আগে সেভ হয়ে যায়, তারপর টেস্ট যায়
      const r = await api.smtpTest({
        smtp_host: s.smtp_host,
        smtp_port: s.smtp_port,
        smtp_user: s.smtp_user,
        smtp_from: s.smtp_from,
        smtp_enabled: s.smtp_enabled === '1' || s.smtp_enabled === true ? '1' : '0',
        smtp_pass: smtpPass.trim() || undefined,
      });
      setSmtpPass('');
      await load();
      triggerToast(`টেস্ট ইমেইল পাঠানো হয়েছে → ${r.to}`);
    } catch (e: any) {
      triggerToast(e?.message || 'টেস্ট ব্যর্থ');
    } finally {
      setTesting(false);
    }
  };

  const runSeoTest = async () => {
    setSeoTesting(true);
    setSeoOut({ running: true });
    try {
      const r = await api.seoTest();
      setSeoOut(r);
      triggerToast(
        r?.bing?.ok && r?.ga?.ok
          ? 'দুইটাই ঠিকঠাক যুক্ত হয়েছে ✅'
          : 'ফলাফল দেখুন — কোনো একটা এখনো যুক্ত হয়নি'
      );
    } catch (e: any) {
      setSeoOut({ error: e?.message || 'যাচাই করা যায়নি' });
      triggerToast(e?.message || 'যাচাই করা যায়নি');
    } finally {
      setSeoTesting(false);
    }
  };

  const runAiTest = async () => {
    setSelftestOut({ running: true });
    try {
      setSelftestOut(await api.aiSelftest());
    } catch (e: any) {
      setSelftestOut({ ok: false, error: e?.message });
    }
  };

  const refreshLicences = async () => {
    setSaving(true);
    try {
      const r = await api.licenceRefresh();
      triggerToast(`সরকারি তালিকা হালনাগাদ: ${r.count}টি এজেন্সি`);
    } catch (e: any) {
      triggerToast(e?.message || 'হালনাগাদ ব্যর্থ');
    } finally {
      setSaving(false);
    }
  };

  const updPkg = (i: number, k: keyof Pkg, v: any) =>
    setPkgs((p) => p.map((x, j) => (j === i ? { ...x, [k]: v } : x)));

  const addPkg = () =>
    setPkgs((p) => [
      ...p,
      { code: `NEW${p.length + 1}`, nameBn: 'নতুন প্যাকেজ', nameEn: 'New Package', price: 1000, timeBn: '২৪ ঘণ্টা', timeSub: '', active: true },
    ]);

  const delPkg = (i: number) => setPkgs((p) => p.filter((_, j) => j !== i));

  if (loading)
    return (
      <div className="flex items-center justify-center py-24 text-slate-400">
        <Loader2 className="w-7 h-7 animate-spin" />
      </div>
    );

  const mailer = s.mailer || {};

  return (
    <div className="space-y-5">
      {/* ট্যাব */}
      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all ${
              tab === t.id ? 'bg-slate-900 text-white shadow-lg' : 'bg-white text-slate-600 border border-slate-200 hover:border-amber-400'
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {/* ─────────── পেমেন্ট ─────────── */}
      {tab === 'PAYMENT' && (
        <div className="space-y-4">
          <div className={card}>
            <h3 className="font-black text-slate-900 mb-1 flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-amber-500" /> কাস্টমার যেখানে টাকা পাঠাবে
            </h3>
            <p className="text-[11px] text-slate-500 font-semibold mb-4">
              এই নম্বরটাই কাস্টমারের পেমেন্ট স্ক্রিনে দেখাবে। পেমেন্ট পদ্ধতি এখন ম্যানুয়াল —
              কাস্টমার টাকা পাঠিয়ে TrxID দেয়, আপনি অ্যাডমিন প্যানেল থেকে নিশ্চিত করেন। কোনো gateway ফি নেই।
            </p>
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className={lbl}>বিকাশ মার্চেন্ট নম্বর</label>
                <input className={inp} value={s.payment_number || ''} onChange={(e) => set('payment_number', e.target.value)} placeholder="01648156585" />
              </div>
              <div>
                <label className={lbl}>হিসাবের ধরন</label>
                <div className="bg-emerald-50 border-2 border-emerald-200 rounded-xl px-4 py-3 text-[12px] font-bold text-emerald-800">
                  Merchandise / Personal Retail — প্রাপ্তিতে ০% চার্জ, ট্রেড লাইসেন্স লাগে না
                </div>
              </div>
            </div>
            <div className="mt-4">
              <label className={lbl}>পেমেন্ট নির্দেশনা (কাস্টমার যা পড়বে)</label>
              <textarea
                rows={3}
                className={inp}
                value={s.payment_instructions || ''}
                onChange={(e) => set('payment_instructions', e.target.value)}
              />
            </div>
          </div>
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-[11px] font-semibold text-amber-900 leading-relaxed">
            <b>মনে রাখুন:</b> টাকা পাঠানোর পর কাস্টমার যে TrxID দিবে, সেটা আপনি বিকাশ অ্যাপ/এসএমএস-এ মিলিয়ে
            নিশ্চিত করবেন। অটো-যাচাইয়ের জন্য পরে SSLCommerz/aamarPay যোগ করা যাবে — তখন ১.৮৫–৩.২৫% কমিশন লাগবে।
          </div>
        </div>
      )}

      {/* ─────────── ইমেইল ─────────── */}
      {tab === 'EMAIL' && (
        <div className="space-y-4">
          <div className={card}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-black text-slate-900 flex items-center gap-2">
                <Mail className="w-4 h-4 text-amber-500" /> SMTP (আসল ইমেইল পাঠানোর সেটিংস)
              </h3>
              <span
                className={`text-[10px] font-black px-3 py-1.5 rounded-full ${
                  mailer.configured ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
                }`}
              >
                {mailer.configured ? 'চালু ✅' : 'বন্ধ ❌'}
              </span>
            </div>
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className={lbl}>SMTP হোস্ট</label>
                <input className={inp} value={s.smtp_host || ''} onChange={(e) => set('smtp_host', e.target.value)} placeholder="mail.spacemail.com" />
              </div>
              <div>
                <label className={lbl}>পোর্ট</label>
                <input className={inp} value={s.smtp_port || ''} onChange={(e) => set('smtp_port', e.target.value)} placeholder="465" />
              </div>
              <div>
                <label className={lbl}>ইমেইল (ইউজারনেম)</label>
                <input className={inp} value={s.smtp_user || ''} onChange={(e) => set('smtp_user', e.target.value)} placeholder="support@visacheckerbd.com" />
              </div>
              <div>
                <label className={lbl}>পাসওয়ার্ড {mailer.passSet && <span className="text-emerald-600">(সেভ করা আছে)</span>}</label>
                <input
                  type="password"
                  className={inp}
                  value={smtpPass}
                  onChange={(e) => setSmtpPass(e.target.value)}
                  placeholder={mailer.passSet ? '•••••••• (খালি রাখলে অপরিবর্তিত থাকবে)' : 'Spacemail পাসওয়ার্ড'}
                />
              </div>
              <div className="md:col-span-2">
                <label className={lbl}>প্রেরকের নাম (From)</label>
                <input className={inp} value={s.smtp_from || ''} onChange={(e) => set('smtp_from', e.target.value)} placeholder="VisaChecker BD <support@visacheckerbd.com>" />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 mt-5">
              <button
                onClick={() => set('smtp_enabled', s.smtp_enabled === '1' ? '0' : '1')}
                className={`px-4 py-2.5 rounded-xl text-[11px] font-black uppercase tracking-wider ${
                  s.smtp_enabled === '1' ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'
                }`}
              >
                {s.smtp_enabled === '1' ? '✅ ইমেইল পাঠানো চালু আছে — বন্ধ করতে চাপুন' : '⛔ ইমেইল পাঠানো বন্ধ আছে — চালু করতে চাপুন'}
              </button>
              <button
                onClick={runSmtpTest}
                disabled={testing}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-[11px] font-black uppercase tracking-wider bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                টেস্ট ইমেইল পাঠান
              </button>
            </div>
            <p className="text-[11px] text-slate-500 font-semibold mt-4 leading-relaxed">
              এই SMTP দিয়ে কাস্টমার পাবে: সাবমিশন নিশ্চিতকরণ, পেমেন্ট নিশ্চিতকরণ, ইনভয়েস,
              রিপোর্ট প্রস্তুতের খবর, আর ফি বাকি থাকলে রিমাইন্ডার।
              <br />
              <b className="text-slate-700">টেস্ট ইমেইল চাপলেই উপরের তথ্য ও পাসওয়ার্ড নিজে থেকেই সেভ হয়ে যায়</b> — আগে
              আলাদা করে “সেভ করুন” চাপার দরকার নেই।
            </p>
          </div>
        </div>
      )}

      {/* ─────────── প্যাকেজ ─────────── */}
      {tab === 'PACKAGES' && (
        <div className="space-y-4">
          <div className={card}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-black text-slate-900 flex items-center gap-2">
                <Package className="w-4 h-4 text-amber-500" /> সার্ভিস প্যাকেজ ({pkgs.length}টি)
              </h3>
              <div className="flex gap-2">
                <button onClick={addPkg} className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-black bg-emerald-600 text-white hover:bg-emerald-500">
                  <Plus className="w-4 h-4" /> নতুন
                </button>
                <button
                  onClick={async () => {
                    if (!confirm('সব প্যাকেজ ডিফল্টে ফিরে যাবে। নিশ্চিত?')) return;
                    const r = await api.resetPackages();
                    setPkgs(r.packages);
                    triggerToast('ডিফল্ট প্যাকেজে ফেরানো হলো');
                  }}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-black border border-slate-200 text-slate-600 hover:border-amber-400"
                >
                  <RotateCcw className="w-4 h-4" /> ডিফল্ট
                </button>
              </div>
            </div>

            <div className="space-y-4">
              {pkgs.map((p, i) => (
                <div key={i} className="border border-slate-200 rounded-2xl p-4 bg-slate-50/60">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">
                      কোড: {p.code}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => updPkg(i, 'active', !p.active)}
                        className={`text-[10px] font-black px-3 py-1.5 rounded-full ${
                          p.active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-500'
                        }`}
                      >
                        {p.active ? 'সক্রিয়' : 'বন্ধ'}
                      </button>
                      <button onClick={() => delPkg(i)} className="text-red-500 hover:text-red-700 p-1.5">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <div className="grid md:grid-cols-4 gap-3">
                    <div className="md:col-span-2">
                      <label className={lbl}>প্যাকেজের নাম (বাংলা)</label>
                      <input className={inp} value={p.nameBn} onChange={(e) => updPkg(i, 'nameBn', e.target.value)} />
                    </div>
                    <div>
                      <label className={lbl}>দাম (৳)</label>
                      <input type="number" className={inp} value={p.price} onChange={(e) => updPkg(i, 'price', Number(e.target.value))} />
                    </div>
                    <div>
                      <label className={lbl}>ডেলিভারি সময়</label>
                      <input className={inp} value={p.timeBn} onChange={(e) => updPkg(i, 'timeBn', e.target.value)} placeholder="২৪ ঘণ্টা" />
                    </div>
                    <div className="md:col-span-2">
                      <label className={lbl}>ইংরেজি নাম</label>
                      <input className={inp} value={p.nameEn} onChange={(e) => updPkg(i, 'nameEn', e.target.value)} />
                    </div>
                    <div className="md:col-span-2">
                      <label className={lbl}>সাব-টাইটেল</label>
                      <input className={inp} value={p.timeSub} onChange={(e) => updPkg(i, 'timeSub', e.target.value)} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-slate-500 font-semibold mt-4">
              দাম বা নাম বদলালে সাথে সাথেই পুরো সাইটে কার্যকর হবে, আর সার্ভারও এই দামই আদায় করবে
              (ক্লায়েন্টের পাঠানো দাম কখনো বিশ্বাস করা হয় না)।
            </p>
          </div>
        </div>
      )}

      {/* ─────────── AI ─────────── */}
      {tab === 'AI' && (
        <div className="space-y-4">
          <div className={card}>
            <h3 className="font-black text-slate-900 flex items-center gap-2 mb-4">
              <Sparkles className="w-4 h-4 text-amber-500" /> AI (Gemini) সেটিংস
            </h3>
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className={lbl}>মডেল</label>
                <input className={inp} value={s.ai_model || ''} onChange={(e) => set('ai_model', e.target.value)} placeholder="gemini-3-flash-preview" />
              </div>
              <div>
                <label className={lbl}>
                  API key {s.aiKeySet && <span className="text-emerald-600">(সেভ করা আছে)</span>}
                </label>
                <input
                  type="password"
                  className={inp}
                  value={aiKey}
                  onChange={(e) => setAiKey(e.target.value)}
                  placeholder={s.aiKeySet ? '•••••••• (খালি রাখলে অপরিবর্তিত থাকবে)' : 'AIzaSy… এখানে বসান'}
                />
                <p className="text-[11px] text-slate-500 font-semibold mt-2 leading-relaxed">
                  key কোথায় পাবেন: aistudio.google.com → <b>Get API key</b> → Create API key → কপি করে এখানে বসিয়ে
                  নিচে <b>“সেভ করুন”</b> চাপুন। (দেখতে শুরু হয় <b>AIza…</b> দিয়ে)
                </p>
                <div className={`mt-2 rounded-xl px-3 py-2 text-[11px] font-bold ${s.aiKeySet ? 'bg-emerald-50 border border-emerald-200 text-emerald-800' : 'bg-red-50 border border-red-200 text-red-800'}`}>
                  {s.aiKeySet
                    ? `সেট করা আছে ✅ ${s.aiKeySource === 'panel' ? '(প্যানেল থেকে)' : '(env ফাইল থেকে)'}`
                    : 'এখনো সেট করা নেই — উপরের ঘরে key বসিয়ে সেভ করুন'}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-3 mt-5">
              <button
                onClick={() => set('ai_enabled', s.ai_enabled === '1' ? '0' : '1')}
                className={`px-4 py-2.5 rounded-xl text-[11px] font-black uppercase tracking-wider ${
                  s.ai_enabled === '1' ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'
                }`}
              >
                {s.ai_enabled === '1' ? '✅ AI অডিট চালু আছে — বন্ধ করতে চাপুন' : '⛔ AI অডিট বন্ধ আছে — চালু করতে চাপুন'}
              </button>
              <button onClick={runAiTest} className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-[11px] font-black uppercase tracking-wider bg-slate-900 text-white hover:bg-slate-800">
                <Sparkles className="w-4 h-4" /> key পরীক্ষা
              </button>
            </div>
            {selftestOut && (
              <pre className="mt-4 bg-slate-900 text-emerald-400 text-[11px] p-4 rounded-xl overflow-x-auto">
                {selftestOut.running ? 'চলছে…' : JSON.stringify(selftestOut, null, 2)}
              </pre>
            )}
          </div>
          <div className="bg-red-50 border border-red-200 rounded-2xl p-4 text-[11px] font-semibold text-red-900 leading-relaxed">
            <b>জরুরি:</b> Gemini-র ফ্রি টিয়ারে Google কাস্টমারের কনটেন্ট (ভিসা/পাসপোর্টের ছবি) নিজেদের
            প্রোডাক্ট উন্নয়নে ব্যবহার করতে পারে। আসল কাস্টমার নেওয়ার আগে <b>paid tier</b>-এ যাওয়া দরকার।
          </div>
        </div>
      )}

      {/* ─────────── সার্চ ও ইন্টিগ্রেশন ─────────── */}
      {tab === 'SEO' && (
        <div className="space-y-4">
          <div className={card}>
            <h3 className="font-black text-slate-900 flex items-center gap-2 mb-1">
              <Globe className="w-4 h-4 text-amber-500" /> Bing Webmaster (সার্চে র‍্যাংক দেখার জন্য)
            </h3>
            <p className="text-[11px] text-slate-500 font-semibold mb-4 leading-relaxed">
              কোথায় পাবেন: bing.com/webmasters → লগইন → উপরে ডানে <b>Settings (গিয়ার)</b> → <b>API access</b> →{' '}
              <b>API Key</b> → <b>Generate</b> → কপি করে নিচের ঘরে বসিয়ে সেভ করুন। একটাই key আপনার সব ভেরিফাইড
              সাইটের জন্য কাজ করবে।
            </p>
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className={lbl}>Bing API Key {s.bingKeySet && <span className="text-emerald-600">(সেভ করা আছে)</span>}</label>
                <input
                  type="password"
                  className={inp}
                  value={bingKey}
                  onChange={(e) => setBingKey(e.target.value)}
                  placeholder={s.bingKeySet ? '•••••••• (খালি রাখলে অপরিবর্তিত থাকবে)' : 'এখানে key বসান'}
                />
              </div>
              <div className="flex items-end">
                <div className={`w-full rounded-xl px-3 py-3 text-[11px] font-bold ${s.bingKeySet ? 'bg-emerald-50 border border-emerald-200 text-emerald-800' : 'bg-amber-50 border border-amber-200 text-amber-800'}`}>
                  {s.bingKeySet ? 'Bing key সেট করা আছে ✅' : 'এখনো সেট করা নেই — key বসিয়ে সেভ করুন'}
                </div>
              </div>
            </div>
          </div>

          <div className={card}>
            <h3 className="font-black text-slate-900 flex items-center gap-2 mb-1">
              <Link2 className="w-4 h-4 text-amber-500" /> Google Analytics 4 (কতজন আসছে, কোথা থেকে)
            </h3>
            <p className="text-[11px] text-slate-500 font-semibold mb-4 leading-relaxed">
              দুই ধাপ: (১) <b>Google Cloud Console</b>-এ একটা <b>Service Account</b> বানিয়ে তার <b>JSON key</b>{' '}
              নামান (নিচের ঘরে পুরো JSON পেস্ট করুন)। (২) সেই service account-এর ইমেইলটা <b>GA4 → Admin →
              Property access management</b>-এ <b>Viewer</b> হিসেবে যোগ করুন। বিস্তারিত ধাপ চ্যাটে দেওয়া আছে।
            </p>
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className={lbl}>GA4 Property ID (শুধু সংখ্যা)</label>
                <input className={inp} value={s.ga4_property_id || ''} onChange={(e) => set('ga4_property_id', e.target.value)} placeholder="123456789" />
                <p className="text-[11px] text-slate-500 font-semibold mt-2">
                  কোথায় পাবেন: GA4 → নিচে বাঁয়ে <b>Admin (⚙)</b> → <b>Property settings</b> → উপরে <b>Property ID</b> (৯-১০ সংখ্যার নম্বর)
                </p>
              </div>
              <div>
                <label className={lbl}>Service Account JSON {s.gaJsonSet && <span className="text-emerald-600">(সেভ করা আছে)</span>}</label>
                <textarea
                  rows={4}
                  className={inp + ' font-mono text-[11px]'}
                  value={gaJson}
                  onChange={(e) => setGaJson(e.target.value)}
                  placeholder={s.gaJsonSet ? '•••• (সেভ করা আছে — খালি রাখলে অপরিবর্তিত থাকবে)' : '{ "type": "service_account", "project_id": ..., "private_key": ..., "client_email": ... }'}
                />
              </div>
            </div>
            <div className={`mt-3 rounded-xl px-3 py-2 text-[11px] font-bold ${s.gaJsonSet ? 'bg-emerald-50 border border-emerald-200 text-emerald-800' : 'bg-amber-50 border border-amber-200 text-amber-800'}`}>
              {s.gaJsonSet ? 'GA4 service account সেভ করা আছে ✅' : 'এখনো সেট করা নেই — JSON পেস্ট করে সেভ করুন'}
            </div>
          </div>

          <div className={card}>
            <div className="flex flex-wrap gap-3 items-center">
              <button
                onClick={runSeoTest}
                disabled={seoTesting}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-[11px] font-black uppercase tracking-wider bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {seoTesting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />} সংযোগ যাচাই করুন
              </button>
              <span className="text-[11px] text-slate-500 font-semibold">
                Bing key আর GA4 — দুইটা ঠিকঠাক যুক্ত হয়েছে কি না নিজেই পরীক্ষা করে দেখুন
              </span>
            </div>
            {seoOut && (
              <pre className="mt-4 bg-slate-900 text-emerald-400 text-[11px] p-4 rounded-xl overflow-x-auto whitespace-pre-wrap">
                {seoOut.running ? 'পরীক্ষা চলছে…' : JSON.stringify(seoOut, null, 2)}
              </pre>
            )}
          </div>
        </div>
      )}

      {/* ─────────── সিস্টেম ─────────── */}
      {tab === 'SYSTEM' && (
        <div className="space-y-4">
          <div className={card}>
            <h3 className="font-black text-slate-900 mb-4 flex items-center gap-2">
              <Settings2 className="w-4 h-4 text-amber-500" /> যোগাযোগের তথ্য
            </h3>
            <div className="grid md:grid-cols-3 gap-4">
              <div>
                <label className={lbl}>ফোন</label>
                <input className={inp} value={s.company_phone || ''} onChange={(e) => set('company_phone', e.target.value)} />
              </div>
              <div>
                <label className={lbl}>WhatsApp</label>
                <input className={inp} value={s.company_whatsapp || ''} onChange={(e) => set('company_whatsapp', e.target.value)} />
              </div>
              <div>
                <label className={lbl}>ঠিকানা</label>
                <input className={inp} value={s.company_address || ''} onChange={(e) => set('company_address', e.target.value)} />
              </div>
            </div>
          </div>

          <div className={card}>
            <h3 className="font-black text-slate-900 mb-4 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-500" /> রক্ষণাবেক্ষণ মোড
            </h3>
            <div className="flex items-center gap-3 mb-3">
              <button
                onClick={() => set('maintenance', s.maintenance === '1' ? '0' : '1')}
                className={`px-4 py-2.5 rounded-xl text-[11px] font-black uppercase tracking-wider ${
                  s.maintenance === '1' ? 'bg-red-600 text-white' : 'bg-slate-200 text-slate-600'
                }`}
              >
                {s.maintenance === '1' ? 'রক্ষণাবেক্ষণ চালু' : 'স্বাভাবিক'}
              </button>
            </div>
            <input className={inp} value={s.maintenance_msg || ''} onChange={(e) => set('maintenance_msg', e.target.value)} />
          </div>

          <div className={card}>
            <h3 className="font-black text-slate-900 mb-4 flex items-center gap-2">
              <Database className="w-4 h-4 text-amber-500" /> ডেটা ও রক্ষণাবেক্ষণ
            </h3>
            <div className="flex flex-wrap gap-3">
              <button onClick={refreshLicences} className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-[11px] font-black uppercase tracking-wider bg-slate-900 text-white hover:bg-slate-800">
                <RefreshCw className="w-4 h-4" /> সরকারি এজেন্সি তালিকা হালনাগাদ
              </button>
              <a href={api.ordersCsvUrl()} className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-[11px] font-black uppercase tracking-wider border border-slate-200 text-slate-700 hover:border-amber-400">
                <Download className="w-4 h-4" /> অর্ডারের CSV (এক্সেল)
              </a>
              <a href={api.backupDbUrl()} className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-[11px] font-black uppercase tracking-wider border border-slate-200 text-slate-700 hover:border-amber-400">
                <Database className="w-4 h-4" /> ডেটাবেস ব্যাকআপ
              </a>
            </div>
            <p className="text-[11px] text-slate-500 font-semibold mt-4">
              সরকারি তালিকা প্রতি সপ্তাহে নিজে থেকেই হালনাগাদ হয়। জরুরি হলে এখান থেকে এখনই করতে পারেন।
            </p>
          </div>
        </div>
      )}

      {/* সেভ বার */}
      <div className="sticky bottom-4 bg-white border border-slate-200 rounded-2xl p-4 shadow-2xl flex items-center justify-between gap-4 text-slate-900">
        <p className="text-[11px] font-bold text-slate-500 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          পরিবর্তন সেভ করলে সাথে সাথেই সাইটে কার্যকর হবে
        </p>
        <button
          onClick={save}
          disabled={saving}
          className="flex items-center gap-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-900 px-6 py-3 rounded-xl font-black text-[11px] uppercase tracking-widest transition-all active:scale-95"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          সেভ করুন
        </button>
      </div>
    </div>
  );
};

export default AdminSettings;
