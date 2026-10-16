import React, { useState } from 'react';
import { Link2, Copy, Check, Share2, MessageCircle } from 'lucide-react';

/**
 * GuestReturnLink — গেস্ট (লগইন ছাড়া) কাগজ দিলে তার জন্য তৈরি ফিরতি লিংক দেখায়।
 * এই লিংকটি সংরক্ষণ/শেয়ার করলে ট্যাব বা ব্রাউজার বন্ধ হয়ে গেলেও সে নিজের
 * প্রাথমিক রিপোর্ট/স্কোর আবার দেখতে পারবে (লগইন ছাড়াই)।
 */
const GuestReturnLink: React.FC<{ url: string; compact?: boolean }> = ({ url, compact }) => {
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator !== 'undefined' && !!(navigator as any).share;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // পুরোনো ব্রাউজারের জন্য ফলব্যাক
      const t = document.createElement('textarea');
      t.value = url;
      document.body.appendChild(t);
      t.select();
      try { document.execCommand('copy'); } catch { /* ignore */ }
      document.body.removeChild(t);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const share = async () => {
    try {
      await (navigator as any).share({ title: 'VisaChecker BD রিপোর্ট', text: 'আমার কাগজ যাচাইয়ের রিপোর্ট', url });
    } catch { /* ইউজার বাতিল করলে কিছুই করি না */ }
  };

  const wa = `https://wa.me/?text=${encodeURIComponent('আমার কাগজ যাচাইয়ের রিপোর্ট: ' + url)}`;

  return (
    <div className={`rounded-2xl border border-emerald-500/30 bg-emerald-500/10 ${compact ? 'p-3.5' : 'p-4'}`}>
      <div className="flex items-start gap-2.5">
        <Link2 className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-black text-emerald-100">
            আপনার রিপোর্টের ফিরতি লিংক — সংরক্ষণ করে রাখুন
          </p>
          <p className="text-[10px] text-emerald-200/80 font-semibold mt-1 leading-relaxed">
            এই লিংকটি একবার কপি করে নিজের কাছে রেখে দিন — ট্যাব বা ব্রাউজার বন্ধ হয়ে গেলেও লগইন ছাড়াই আপনার প্রাথমিক স্কোর আবার দেখতে পাবেন।
            নিরাপত্তার জন্য লিংকটি অন্য কারও সাথে শেয়ার করবেন না।
          </p>

          <div className="mt-2.5 flex items-center gap-2">
            <input
              readOnly
              value={url}
              onFocus={(e) => e.currentTarget.select()}
              className="flex-1 min-w-0 bg-slate-950/60 border border-white/10 text-emerald-100 rounded-xl px-3 py-2.5 text-[11px] font-mono focus:outline-none focus:border-emerald-500/50"
            />
            <button
              onClick={copy}
              className="shrink-0 bg-emerald-500 hover:bg-emerald-400 text-slate-900 px-3.5 py-2.5 rounded-xl font-black text-xs flex items-center gap-1.5 active:scale-95 transition-all"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? 'কপি হয়েছে' : 'কপি'}
            </button>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-2">
            {canShare && (
              <button
                onClick={share}
                className="bg-white/5 hover:bg-white/10 border border-white/10 text-emerald-100 px-3 py-2 rounded-xl font-bold text-[11px] flex items-center gap-1.5 transition-colors"
              >
                <Share2 className="w-3.5 h-3.5" /> শেয়ার
              </button>
            )}
            <a
              href={wa}
              target="_blank"
              rel="noreferrer"
              className="bg-white/5 hover:bg-white/10 border border-white/10 text-emerald-100 px-3 py-2 rounded-xl font-bold text-[11px] flex items-center gap-1.5 transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5" /> হোয়াটসঅ্যাপে
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};

export default GuestReturnLink;
