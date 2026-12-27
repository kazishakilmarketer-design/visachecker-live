import React, { useEffect, useRef, useState } from 'react';
import {
  CreditCard, Loader2, Copy, ArrowRight, UserPlus, Clock,
  PhoneCall, ShieldCheck,
} from 'lucide-react';
import api from '../services/api';

/**
 * GuestPayCard — সাইন-আপ ছাড়াই পেমেন্টের ধাপ।
 * মালিকের নিয়ম: কাস্টমার কাগজ জমা দিলেই সাথে সাথে বিকাশ মার্চেন্ট নম্বর, টাকার পরিমাণ
 * ও TrxID ইনপুট দেখানো হয় — অ্যাকাউন্ট খোলা এখন পেমেন্টের পরে ও ঐচ্ছিক।
 * এই কার্ড দেখা গেলেই সার্ভারে `pay_step_view` ইভেন্ট লেখা হয় (ফানেল হিসাব)।
 */

interface Props {
  docId: string;
  amount?: number;
  paymentStatus?: string;
  paymentNumber?: string;
  /** নগদ (পার্সোনাল) — দ্বিতীয় পেমেন্ট পদ্ধতি */
  nagadNumber?: string;
  paymentInstructions?: string;
  /** ঐচ্ছিক অ্যাকাউন্ট — দিলে পেমেন্টের নিচে নরম অনুরোধ দেখানো হয় */
  onNeedAccount?: () => void;
  onPaid?: (doc: any) => void;
  triggerToast?: (msg: string) => void;
  onSeeReport?: () => void;
}

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
const bn = (v: string | number) =>
  String(v).replace(/\d/g, (d) => BN_DIGITS[Number(d)]);

const GuestPayCard: React.FC<Props> = ({
  docId,
  amount,
  paymentStatus,
  paymentNumber,
  nagadNumber,
  paymentInstructions,
  onNeedAccount,
  onPaid,
  triggerToast,
  onSeeReport,
}) => {
  const [status, setStatus] = useState(String(paymentStatus || 'UNPAID'));
  const [trx, setTrx] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState('');
  const [copied, setCopied] = useState('');
  const loggedRef = useRef('');

  const fee = Number(amount) > 0 ? Number(amount) : 500;
  const payNo = paymentNumber || '—';
  const nagadNo = nagadNumber || '';

  /* GuestReport পাতা রিফ্রেশ করলে কার্ডের অবস্থাও সাথে বদলাবে */
  useEffect(() => {
    setStatus(String(paymentStatus || 'UNPAID'));
  }, [paymentStatus]);

  /* পেমেন্ট কার্ড দেখা গেল → ফানেলের ৩ নম্বর ধাপ (প্রতি ডকে একবার) */
  useEffect(() => {
    if (!docId || loggedRef.current === docId) return;
    loggedRef.current = docId;
    api.payStepView(docId).catch(() => {});
    try { (window as any).gtag?.("event", "pay_view", { doc: docId ? "yes" : "no" }); } catch {}
  }, [docId]);

  const copyNumber = async (which: 'bkash' | 'nagad') => {
    const val = which === 'nagad' ? nagadNo : payNo;
    if (!val || val === '—') return;
    try {
      await navigator.clipboard.writeText(val);
      setCopied(which);
      setTimeout(() => setCopied(''), 1800);
    } catch {
      /* ইন-অ্যাপ ব্রাউজারে clipboard আটকে গেলে পুরোনো পদ্ধতি */
      try {
        const ta = document.createElement('textarea');
        ta.value = val; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.focus(); ta.select();
        document.execCommand('copy'); document.body.removeChild(ta);
        setCopied(which); setTimeout(() => setCopied(''), 1800);
      } catch {
        setErr('নম্বর কপি করা যায়নি — হাতে লিখে নিন: ' + val);
      }
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const t = trx.trim();
    if (t.length < 6) return setErr('সঠিক ট্রানজেকশন আইডি দিন — কমপক্ষে ৬ অক্ষর।');
    setErr('');
    setBusy(true);
    try {
      const r: any = await api.guestPay(docId, t);
      setStatus('PENDING_VERIFICATION');
      setDone(r?.message || `TrxID “${t}” পেয়েছি — অ্যাডমিন যাচাই করে রিপোর্ট খুলে দেবেন।`);
      triggerToast?.('পেমেন্টের তথ্য জমা হয়েছে — যাচাই চলছে');
      onPaid?.(r?.doc);
    } catch (e: any) {
      setErr(e?.message || 'জমা দেওয়া যায়নি — আবার চেষ্টা করুন।');
    } finally {
      setBusy(false);
    }
  };

  const isPaid = status === 'PAID';
  const isPending = status === 'PENDING_VERIFICATION' || status === 'PENDING';

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 md:p-5">
        <div className="flex items-center gap-2 mb-1">
          <CreditCard className="w-4 h-4 text-amber-300" />
          <h3 className="text-sm md:text-base font-black text-amber-100">
            {isPaid ? 'পেমেন্ট নিশ্চিত হয়েছে ✓' : isPending ? 'পেমেন্ট যাচাই চলছে' : 'এখানেই পেমেন্ট করুন — অ্যাকাউন্ট খোলার দরকার নেই'}
          </h3>
        </div>

        {isPaid && (
          <p className="text-[12px] text-amber-100/90 font-semibold leading-relaxed">
            আপনার পেমেন্ট যাচাই সম্পন্ন। পুরো রিপোর্ট নিচে খোলা হয়েছে — যেকোনো সময় এই পাতার লিংক দিয়ে ফিরে আসতে পারবেন।
          </p>
        )}

        {!isPaid && isPending && (
          <p className="text-[12px] text-amber-100/90 font-semibold leading-relaxed">
            {done || 'আপনার দেওয়া TrxID যাচাই করা হচ্ছে — সাধারণত ১ ঘণ্টার মধ্যে রিপোর্ট খুলে দেওয়া হয়।'}
            {onSeeReport && (
              <button
                onClick={onSeeReport}
                className="block mt-3 w-full bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-100 py-3 rounded-xl font-black text-xs flex items-center justify-center gap-2"
              >
                রিপোর্টের পাতা দেখুন (লগইন ছাড়াই) <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </p>
        )}

        {!isPaid && !isPending && (
          <>
            <p className="text-[12px] text-amber-100/90 font-semibold leading-relaxed mb-3">
              নিচের <b className="text-amber-50">মার্চেন্ট নম্বরে ৳{fee}</b> পাঠান (বিকাশ)।
              তারপর ট্রানজেকশন আইডি (TrxID) নিচে দিন। যাচাই সম্পন্ন হলে রিপোর্ট সাথে সাথে খুলে যাবে।
            </p>

            <div className="space-y-3">
              {/* বিকাশ — মার্চেন্ট */}
              <div className="rounded-xl bg-slate-950/60 border border-white/10 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">বিকাশ — মার্চেন্ট পেমেন্ট</p>
                  <span className="text-[10px] font-black text-pink-300">bKash</span>
                </div>
                <div className="flex items-center justify-between gap-3 mt-1">
                  <p className="text-base font-black text-white font-mono tracking-wider">{payNo}</p>
                  <button
                    type="button"
                    onClick={() => copyNumber('bkash')}
                    className="text-[10px] font-bold text-amber-300 hover:text-amber-200 flex items-center gap-1.5"
                  >
                    <Copy className="w-3.5 h-3.5" /> {copied === 'bkash' ? 'কপি হয়েছে ✓' : 'কপি'}
                  </button>
                </div>
                <p className="text-[10px] text-slate-300 font-semibold mt-2 leading-relaxed">
                  বিকাশ অ্যাপ → <b className="text-white">Payment</b> → মার্চেন্ট নম্বর দিন → ৳{fee} → PIN দিয়ে নিশ্চিত করুন।
                </p>
              </div>

              {/* তিনটি প্রতিশ্রুতি — পেমেন্টের ঠিক আগে */}
              <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-3 space-y-1.5">
                <p className="text-[11.5px] text-emerald-200 font-bold flex gap-2"><span>✓</span> মার্চেন্ট বিকাশ — ব্যক্তিগত নম্বরে টাকা নেওয়া হয় না</p>
                <p className="text-[11.5px] text-emerald-200 font-bold flex gap-2"><span>✓</span> কাগজ যাচাই করা সম্ভব না হলে পেমেন্ট লাগবে না</p>
                <p className="text-[11.5px] text-emerald-200 font-bold flex gap-2"><span>✓</span> রিপোর্ট ভুল প্রমাণ হলে ২৪ ঘণ্টার মধ্যে টাকা ফেরত</p>
              </div>

              {/* নগদ — পার্সোনাল */}
              {/* ব্যক্তিগত নমদ নম্বর আপাতত লুকানো — "শুধু মার্চেন্ট নম্বরে পেমেন্ট" প্রতিশ্রুতির সাথে মেলে না।
                  মালিক নগদ মার্চেন্ট নম্বর দিলে এখানে true করে দিলেই ফিরে আসবে। */}
              {false && nagadNo && (
                <div className="rounded-xl bg-slate-950/60 border border-white/10 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">নগদ — সেন্ড মানি</p>
                    <span className="text-[10px] font-black text-orange-300">Nagad</span>
                  </div>
                  <div className="flex items-center justify-between gap-3 mt-1">
                    <p className="text-base font-black text-white font-mono tracking-wider">{nagadNo}</p>
                    <button
                      type="button"
                      onClick={() => copyNumber('nagad')}
                      className="text-[10px] font-bold text-amber-300 hover:text-amber-200 flex items-center gap-1.5"
                    >
                      <Copy className="w-3.5 h-3.5" /> {copied === 'nagad' ? 'কপি হয়েছে ✓' : 'কপি'}
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-300 font-semibold mt-2 leading-relaxed">
                    নগদ অ্যাপ → <b className="text-white">Send Money</b> → নম্বর দিন → ৳{fee} → PIN দিয়ে নিশ্চিত করুন।
                  </p>
                </div>
              )}

              <div className="rounded-xl bg-slate-950/60 border border-white/10 p-3">
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">পরিমাণ</p>
                <p className="text-base font-black text-white">৳{fee}</p>
                <p className="text-[10px] text-slate-400 font-semibold mt-2 leading-relaxed">
                  ঠিক এই পরিমাণটাই পাঠান — কম বা বেশি হলে যাচাইয়ে দেরি হবে।
                </p>
              </div>
            </div>

            {paymentInstructions && (
              <p className="text-[10px] text-amber-100/70 font-semibold leading-relaxed mt-3">{paymentInstructions}</p>
            )}

            <form onSubmit={submit} className="mt-4 space-y-2">
              <label className="text-[10px] font-black uppercase tracking-widest text-amber-200 block">
                ট্রানজেকশন আইডি (TrxID) *
              </label>
              <input
                value={trx}
                onChange={(e) => setTrx(e.target.value)}
                placeholder="যেমন: 9F7X2K1L"
                className="w-full bg-slate-950/60 border border-white/15 text-white placeholder-slate-500 rounded-xl px-4 py-3 font-semibold focus:outline-none focus:border-amber-500/60 transition-colors text-sm"
              />
              {err && <p className="text-rose-300 text-xs font-bold">{err}</p>}
              <button
                type="submit"
                disabled={busy}
                className="w-full bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-900 py-4 rounded-2xl font-black text-sm flex items-center justify-center gap-2 active:scale-95 shadow-xl shadow-amber-500/20"
              >
                {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <ShieldCheck className="w-5 h-5" />}
                {busy ? 'জমা হচ্ছে…' : 'পেমেন্ট নিশ্চিত করুন'}
              </button>
            </form>

            <p className="text-[10px] text-amber-100/70 font-semibold mt-3 flex items-start gap-1.5 leading-relaxed">
              <Clock className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              যাচাই সাধারণত ১ ঘণ্টার মধ্যে — সময় লাগলে আমরা আপনার দেওয়া নম্বরেই জানাব।
            </p>
          </>
        )}
      </div>

      {/* অ্যাকাউন্ট এখন পেমেন্টের পরে ও সম্পূর্ণ ঐচ্ছিক */}
      {!isPaid && onNeedAccount && (
        <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
          <p className="text-[12px] md:text-sm font-black text-white flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-emerald-300" />
            অ্যাকাউন্ট ছাড়াও হবে — নম্বরে রিপোর্ট পৌঁছে দেব।
          </p>
          <p className="text-[11px] text-slate-300 font-semibold leading-relaxed mt-1.5">
            চাইলে (একদম ঐচ্ছিক) ছোট একটা অ্যাকাউন্ট খুলে নিতে পারেন — তাহলে রিপোর্ট আপনার নিজের ড্যাশবোর্ডে
            সবসময় সংরক্ষিত থাকবে, যেকোনো সময় ডাউনলোডও করতে পারবেন। না খুললেও রিপোর্ট এই পাতার লিংকে থাকবে —
            কোনো কিছু হারাবে না।
          </p>
          <button
            onClick={onNeedAccount}
            className="mt-3 w-full bg-white/5 hover:bg-white/10 border border-white/15 text-slate-100 py-3 rounded-2xl font-bold text-xs flex items-center justify-center gap-2 transition-colors"
          >
            <UserPlus className="w-4 h-4" /> অ্যাকাউন্ট খুলুন (ঐচ্ছিক)
          </button>
        </div>
      )}

      <p className="text-[10px] text-slate-500 font-semibold text-center leading-relaxed flex items-center justify-center gap-1.5">
        <PhoneCall className="w-3.5 h-3.5" /> পেমেন্টে সমস্যা হলে রিপোর্ট পাতার নিচের যোগাযোগ থেকে ফোন/হোয়াটসঅ্যাপ করুন।
      </p>
    </div>
  );
};

export default GuestPayCard;
