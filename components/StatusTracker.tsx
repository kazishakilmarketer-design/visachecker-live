import React from 'react';
import { Check, Clock, Loader2, FileCheck2, CreditCard, ShieldCheck } from 'lucide-react';

/* ============================================================================
   P1 — ভিজ্যুয়াল স্ট্যাটাস ট্র্যাকার
   জমা → ফ্রি স্ক্যান → পেমেন্ট → অডিট চলছে → রিপোর্ট প্রস্তুত
   গেস্ট রিপোর্ট পাতা (ডার্ক) ও ইউজার ড্যাশবোর্ড (লাইট) — দুই থিমেই চলে।
   ========================================================================== */

type StepState = 'done' | 'active' | 'todo';

export interface TrackerStep {
  key: string;
  label: string;
  hint: string;
  state: StepState;
}

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
const bn = (n: number) => String(n).replace(/\d/g, (d) => BN_DIGITS[Number(d)]);

export function computeTrackerSteps(p: {
  status?: string;
  paymentStatus?: string;
  hasPreliminary?: boolean;
  hasReport?: boolean;
}): TrackerStep[] {
  const status = String(p.status || 'PENDING').toUpperCase();
  const pay = String(p.paymentStatus || 'UNPAID').toUpperCase();
  const paid = pay === 'PAID';
  const reportReady = !!p.hasReport || (paid && status === 'COMPLETED');
  const prelimDone = !!p.hasPreliminary || !!p.hasReport || paid || status !== 'PENDING';
  const verifying = pay === 'PENDING_VERIFICATION' || pay === 'PENDING';

  return [
    {
      key: 'submitted',
      label: 'জমা হয়েছে',
      hint: 'আপনার নথি গৃহীত হয়েছে',
      state: 'done',
    },
    {
      key: 'scan',
      label: 'ফ্রি স্ক্যান',
      hint: prelimDone ? 'প্রাথমিক ফলাফল প্রস্তুত' : 'কাগজ স্ক্যান করা হচ্ছে',
      state: prelimDone ? 'done' : 'active',
    },
    {
      key: 'payment',
      label: 'পেমেন্ট',
      hint: paid
        ? 'পেমেন্ট নিশ্চিত হয়েছে'
        : verifying
        ? 'TrxID যাচাই চলছে (সাধারণত ১ ঘণ্টা)'
        : 'এখনই ফি দিয়ে রিপোর্ট আনলক করুন',
      state: paid ? 'done' : verifying ? 'active' : 'todo',
    },
    {
      key: 'audit',
      label: 'অডিট চলছে',
      hint: reportReady
        ? 'বিস্তারিত যাচাই সম্পন্ন'
        : paid
        ? 'আমাদের টিম কাগজ যাচাই করছে'
        : 'পেমেন্টের পর শুরু হবে',
      state: reportReady ? 'done' : paid ? 'active' : 'todo',
    },
    {
      key: 'report',
      label: 'রিপোর্ট প্রস্তুত',
      hint: reportReady ? 'সম্পূর্ণ রিপোর্ট দেখা যাচ্ছে' : 'সবশেষে এখানে রিপোর্ট আসবে',
      state: reportReady ? 'done' : 'todo',
    },
  ];
}

const ICONS: Record<string, React.ReactNode> = {
  submitted: <FileCheck2 className="w-4 h-4" />,
  scan: <FileCheck2 className="w-4 h-4" />,
  payment: <CreditCard className="w-4 h-4" />,
  audit: <ShieldCheck className="w-4 h-4" />,
  report: <ShieldCheck className="w-4 h-4" />,
};

const StatusTracker: React.FC<{
  status?: string;
  paymentStatus?: string;
  hasPreliminary?: boolean;
  hasReport?: boolean;
  theme?: 'dark' | 'light';
  compact?: boolean;
}> = ({ status, paymentStatus, hasPreliminary, hasReport, theme = 'dark', compact = false }) => {
  const steps = computeTrackerSteps({ status, paymentStatus, hasPreliminary, hasReport });
  const dark = theme === 'dark';

  const doneCls = dark
    ? 'bg-emerald-500 border-emerald-400 text-slate-900'
    : 'bg-emerald-500 border-emerald-500 text-white';
  const activeCls = dark
    ? 'bg-amber-500 border-amber-400 text-slate-900'
    : 'bg-amber-500 border-amber-500 text-slate-900';
  const todoCls = dark
    ? 'bg-white/5 border-white/15 text-slate-400'
    : 'bg-slate-100 border-slate-200 text-slate-400';

  const labelCls = (s: StepState) =>
    s === 'done'
      ? dark
        ? 'text-emerald-200'
        : 'text-emerald-700'
      : s === 'active'
      ? dark
        ? 'text-amber-200'
        : 'text-amber-700'
      : dark
      ? 'text-slate-400'
      : 'text-slate-500';

  const hintCls = dark ? 'text-slate-400' : 'text-slate-500';
  const lineCls = (done: boolean) =>
    done
      ? dark
        ? 'bg-emerald-500/50'
        : 'bg-emerald-400'
      : dark
      ? 'bg-white/10'
      : 'bg-slate-200';

  return (
    <div
      className={`rounded-2xl border p-4 ${
        dark ? 'border-white/10 bg-white/[0.03]' : 'border-slate-100 bg-slate-50/70'
      } ${compact ? 'py-3' : 'py-4 md:py-5'}`}
    >
      <div className="flex items-center justify-between mb-3">
        <p
          className={`text-[10px] font-black uppercase tracking-widest ${
            dark ? 'text-slate-400' : 'text-slate-500'
          }`}
        >
          আপনার আবেদনের অবস্থা
        </p>
        <span className={`text-[10px] font-black ${dark ? 'text-slate-400' : 'text-slate-500'}`}>
          ধাপ {bn(steps.filter((s) => s.state === 'done').length)} / {bn(steps.length)}
        </span>
      </div>

      <ol className="flex flex-col md:flex-row md:items-start gap-2 md:gap-0">
        {steps.map((s, i) => (
          <React.Fragment key={s.key}>
            <li className="flex md:flex-1 md:flex-col items-center md:text-center gap-3 md:gap-1.5 md:px-1">
              <span
                className={`shrink-0 w-8 h-8 rounded-full border-2 flex items-center justify-center ${
                  s.state === 'done' ? doneCls : s.state === 'active' ? activeCls : todoCls
                }`}
              >
                {s.state === 'done' ? (
                  <Check className="w-4 h-4" strokeWidth={3} />
                ) : s.state === 'active' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  ICONS[s.key] || <Clock className="w-4 h-4" />
                )}
              </span>
              <div className="min-w-0 md:mt-1">
                <p className={`text-[11px] font-black leading-tight ${labelCls(s.state)}`}>
                  {s.label}
                </p>
                {!compact && (
                  <p className={`text-[10px] font-semibold leading-snug mt-0.5 ${hintCls}`}>
                    {s.hint}
                  </p>
                )}
              </div>
            </li>
            {i < steps.length - 1 && (
              <li
                aria-hidden
                className={`hidden md:block h-0.5 flex-1 mt-4 rounded-full ${lineCls(
                  s.state === 'done'
                )}`}
              />
            )}
          </React.Fragment>
        ))}
      </ol>

      {compact && (
        <p className={`text-[10px] font-semibold mt-2 ${hintCls}`}>
          বর্তমান ধাপ: {steps.find((s) => s.state === 'active')?.label || steps.filter((s) => s.state === 'done').pop()?.label}
        </p>
      )}
    </div>
  );
};

export default StatusTracker;
