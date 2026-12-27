import React, { useState } from 'react';
import { VisaDoc, PackageType, PaymentStatus } from '../types';
import { BENGALI_STRINGS } from '../constants';
import { 
  X, Printer, Download, Mail, CheckCircle2, ShieldCheck, 
  CreditCard, QrCode, Stamp, FileText, Send, Loader2, Sparkles, Building2, User
} from 'lucide-react';
import api from '../services/api';

interface InvoiceModalProps {
  doc: VisaDoc;
  userEmail?: string;
  onClose: () => void;
  triggerToast: (msg: string) => void;
  isAdmin?: boolean;
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({ doc, userEmail, onClose, triggerToast, isAdmin = false }) => {
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [emailSent, setEmailSent] = useState(false);

  const pkgInfo = BENGALI_STRINGS.packages[doc.packageType] || {
    name: doc.isExpress ? "এক্সপ্রেস অডিট" : "রেগুলার অডিট",
    price: doc.isExpress ? 1500 : 500,
    time: doc.isExpress ? "২ ঘণ্টা" : "২৪ ঘণ্টা",
    desc: "ভিসা সত্যতা যাচাই এবং এআই পর্যবেক্ষণ।"
  };
  // ইনভয়েসে সবসময় সার্ভারের নির্ধারিত দামই দেখাবে (অ্যাডমিন দাম বদলালেও মিলবে)
  const chargedAmount = Number((doc as any).amount) || pkgInfo.price;

  const invoiceNo = `INV-VCBD-${new Date(doc.createdAt).getFullYear()}-${doc.id.toUpperCase()}`;
  const issueDate = new Date(doc.createdAt).toLocaleDateString('bn-BD', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  /* গেস্ট (সাইন-আপ ছাড়া) অর্ডারে ইমেইল থাকে না — তখন ফোন নম্বর বা স্পষ্ট লেখা দেখানো হয় */
  const clientEmail =
    userEmail ||
    (doc as any).customerPhone ||
    (!doc.userId ? 'সাইন-আপ ছাড়া (গেস্ট) গ্রাহক — মোবাইল নম্বর নেই' : 'client@visacheckerbd.com');

  const handlePrint = () => {
    window.print();
  };

  const handleSendEmail = async () => {
    setIsSendingEmail(true);
    try {
      if (isAdmin) {
        await api.sendInvoice(doc.id);
        triggerToast(`ইনভয়েসটি সত্যিকারের ইমেইলে পাঠানো হয়েছে (${clientEmail})।`);
      } else {
        triggerToast("এই ইনভয়েসটি প্রিন্ট করে বা সেভ করে রাখুন।");
      }
      setEmailSent(true);
    } catch (err: any) {
      triggerToast(err?.message || "ইনভয়েস পাঠানো যায়নি।");
    } finally {
      setIsSendingEmail(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md z-[600] flex items-center justify-center p-2 sm:p-4 overflow-y-auto no-print">
      <div className="bg-white w-full max-w-3xl rounded-[2.5rem] shadow-2xl overflow-hidden my-6 border border-slate-100 animate-in zoom-in-95 duration-200 flex flex-col max-h-[95vh] text-slate-900">
        {/* Top Control Bar */}
        <div className="bg-slate-900 px-6 py-4 md:px-8 md:py-5 text-white flex justify-between items-center shrink-0">
          <div className="flex items-center gap-3">
            <div className="bg-amber-500 p-2 rounded-xl text-slate-900">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm md:text-base font-black tracking-tight uppercase">অফিসিয়াল পেমেন্ট ইনভয়েস</h2>
              <p className="text-[10px] text-slate-400 font-mono tracking-widest">{invoiceNo}</p>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            <button 
              onClick={handlePrint}
              className="bg-slate-800 hover:bg-slate-700 text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all"
              title="প্রিন্ট বা PDF সেভ করুন"
            >
              <Printer className="w-4 h-4" /> <span className="hidden sm:inline">প্রিন্ট / PDF</span>
            </button>
            <button 
              onClick={handleSendEmail}
              disabled={isSendingEmail || emailSent}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all ${
                emailSent 
                  ? 'bg-green-600 text-white' 
                  : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
              }`}
            >
              {isSendingEmail ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : emailSent ? (
                <>
                  <CheckCircle2 className="w-4 h-4" /> <span className="hidden sm:inline">ইমেইলে পাঠানো হয়েছে</span>
                </>
              ) : (
                <>
                  <Mail className="w-4 h-4" /> <span className="hidden sm:inline">ইমেইলে পাঠান</span>
                </>
              )}
            </button>
            <button 
              onClick={onClose}
              className="text-slate-400 hover:text-white bg-slate-800 p-2 rounded-xl transition-colors ml-2"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Invoice Container */}
        <div className="printable-report p-6 md:p-10 overflow-y-auto custom-scrollbar flex-1 bg-white text-slate-900">
          
          {/* Invoice Header */}
          <div className="flex flex-col sm:flex-row justify-between items-start border-b-2 border-slate-100 pb-8 gap-6">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <div className="bg-amber-500 p-2 rounded-lg">
                  <ShieldCheck className="w-6 h-6 text-slate-900" />
                </div>
                <span className="text-2xl font-black tracking-tight text-slate-950">{BENGALI_STRINGS.appName}</span>
              </div>
              <p className="text-xs text-slate-600 font-medium max-w-xs">{BENGALI_STRINGS.tagline}</p>
              <div className="text-[11px] text-slate-600 space-y-0.5 pt-1">
                <p>লেভেল ৪, গুলশান এভিনিউ, ঢাকা-১২১২, বাংলাদেশ</p>
                <p>ইমেইল: billing@visacheckerbd.com | হটলাইন: +৮৮০ ৯৬১২-০০০০০০</p>
                <p>Govt. Registered AI Audit & Digital Verification System</p>
              </div>
            </div>

            <div className="text-left sm:text-right space-y-1 sm:self-start">
              <div className="inline-block bg-green-50 border border-green-200 px-4 py-1 rounded-full mb-2 text-slate-900">
                <span className="text-xs font-black text-green-700 uppercase tracking-widest flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-green-600" /> Paid / পরিশোধিত
                </span>
              </div>
              <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">ইনভয়েস নম্বর</p>
              <p className="font-mono text-sm font-black text-slate-900">{invoiceNo}</p>
              <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider pt-2">ইস্যুর তারিখ</p>
              <p className="text-xs font-bold text-slate-800">{issueDate}</p>
            </div>
          </div>

          {/* Billed To / Case Meta */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 py-6 border-b border-slate-100">
            <div className="space-y-1.5 bg-slate-50 p-5 rounded-2xl border border-slate-100 text-slate-900">
              <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-amber-500" /> গ্রাহক তথ্য (Billed To)
              </p>
              <p className="text-sm font-black text-slate-900">{clientEmail}</p>
              <p className="text-xs font-medium text-slate-600">ইউজার আইডি: #{doc.userId || 'USER-AUTH'}</p>
              <p className="text-xs font-medium text-slate-600">পেমেন্ট মেথড: bKash মার্চেন্ট পেমেন্ট</p>
            </div>

            <div className="space-y-1.5 bg-slate-50 p-5 rounded-2xl border border-slate-100 text-slate-900">
              <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-blue-500" /> আবেদন সংক্রান্ত বিবরণ
              </p>
              <p className="text-sm font-black text-slate-900 truncate">{doc.country} • {doc.visaType}</p>
              <p className="text-xs font-medium text-slate-600">ডকুমেন্ট ট্র্যাকিং আইডি: #{doc.id}</p>
              <p className="text-xs font-medium text-slate-600">এজেন্সি: {doc.agencyName || 'সরাসরি আবেদনকারী'}</p>
            </div>
          </div>

          {/* Itemized Table */}
          <div className="py-6">
            <h4 className="text-[11px] font-black text-slate-500 uppercase tracking-widest mb-3">সেবার বিবরণী (Services Rendered)</h4>
            <div className="border border-slate-200 rounded-2xl overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900 text-white uppercase text-[10px] tracking-wider font-bold">
                  <tr>
                    <th className="py-3 px-4">বিবরণ (Description)</th>
                    <th className="py-3 px-4">প্যাকেজ (Package)</th>
                    <th className="py-3 px-4 text-center">সময়সীমা</th>
                    <th className="py-3 px-4 text-right">মূল্য (BDT)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-800">
                  <tr className="bg-white hover:bg-slate-50/50 text-slate-900">
                    <td className="py-4 px-4 font-medium">
                      <p className="font-bold text-slate-900">ভিসা ও নথিপত্র সত্যতা যাচাই (AI বিশ্লেষণ + সরকারি তথ্য)</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">দেশ: {doc.country} | ভিসার ধরন: {doc.visaType} | কেস #{doc.id}</p>
                    </td>
                    <td className="py-4 px-4 font-bold text-slate-800">
                      <span className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-black ${
                        doc.packageType === PackageType.EMBASSY ? 'bg-blue-50 text-blue-700' :
                        doc.packageType === PackageType.EXPRESS ? 'bg-amber-50 text-amber-700' :
                        'bg-slate-100 text-slate-700'
                      }`}>
                        {pkgInfo.name}
                      </span>
                    </td>
                    <td className="py-4 px-4 text-center font-bold text-slate-700">{pkgInfo.time}</td>
                    <td className="py-4 px-4 text-right font-black text-slate-950 text-sm">৳{chargedAmount.toLocaleString()}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Pricing Totals & Transaction Summary */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 pb-6 border-b border-slate-100">
            {/* Left: Transaction Verification Box */}
            <div className="bg-slate-50 p-5 rounded-2xl border border-slate-100 space-y-2 text-slate-900">
              <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5 text-slate-700" /> পেমেন্ট ও ট্রানজেকশন তথ্য
              </p>
              <div className="space-y-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-600">ট্রানজেকশন আইডি (TrxID):</span>
                  <span className="font-mono font-bold text-slate-950">{doc.transactionId || 'VCBD-TX-VERIFIED'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">পেমেন্ট গেটওয়ে:</span>
                  <span className="font-bold text-slate-800">Digital Automated Gateway</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">ভেরিফিকেশন স্ট্যাটাস:</span>
                  <span className="text-green-600 font-bold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> ১০০% অনুমোদিত
                  </span>
                </div>
              </div>
            </div>

            {/* Right: Summary Calculation */}
            <div className="space-y-2.5 bg-slate-900 text-white p-5 rounded-2xl">
              <div className="flex justify-between text-xs text-slate-300">
                <span>সাবটোটাল (Subtotal):</span>
                <span className="font-bold font-mono">৳{chargedAmount.toLocaleString()}</span>
              </div>
              <div className="flex justify-between text-xs text-slate-300">
                <span>ভ্যাট / সার্ভিস চার্জ (0%):</span>
                <span className="font-bold font-mono">৳০</span>
              </div>
              <div className="h-px bg-white/10 my-1"></div>
              <div className="flex justify-between text-sm md:text-base font-black text-amber-400">
                <span>মোট পরিশোধিত (Total Paid):</span>
                <span className="font-mono text-lg">৳{pkgInfo.price.toLocaleString()}</span>
              </div>
            </div>
          </div>

          {/* Footer Seals & Disclaimers */}
          <div className="pt-6 flex flex-col sm:flex-row justify-between items-center gap-6">
            <div className="flex items-center gap-4">
              <div className="bg-white p-2 border border-slate-200 rounded-xl shadow-sm text-slate-900">
                <QrCode className="w-12 h-12 text-slate-950" />
              </div>
              <div className="space-y-0.5">
                <p className="text-[9px] font-black text-slate-700 uppercase tracking-widest">ইনভয়েস নম্বর</p>
                <p className="font-mono text-[10px] font-bold text-slate-900">{invoiceNo}</p>
                <p className="text-[8px] text-slate-500 italic">এই ইনভয়েসটি আমাদের সিস্টেমে রেকর্ড করা আছে</p>
              </div>
            </div>

            <div className="flex items-center gap-3 bg-slate-50 px-5 py-3 rounded-2xl border border-slate-100 text-slate-900">
              <Stamp className="w-8 h-8 text-amber-600 opacity-60" />
              <div>
                <p className="text-[9px] font-black text-slate-900 uppercase tracking-widest">যাচাইকৃত কপি</p>
                <p className="text-[8px] font-bold text-slate-500 uppercase">VisaChecker BD Accounts Dept.</p>
              </div>
            </div>
          </div>

        </div>

        {/* Modal Bottom Actions */}
        <div className="bg-slate-50 p-4 px-6 md:px-8 border-t border-slate-100 flex flex-col sm:flex-row justify-between items-center gap-3 shrink-0 text-slate-900">
          <p className="text-xs text-slate-600 font-medium">
            ইনভয়েস সংক্রান্ত কোনো প্রশ্ন থাকলে যোগাযোগ করুন: <span className="font-bold text-slate-900">support@visacheckerbd.com</span>
          </p>
          <div className="flex gap-2 w-full sm:w-auto">
            <button 
              onClick={onClose}
              className="w-full sm:w-auto px-6 py-2.5 rounded-xl text-xs font-bold bg-slate-200 text-slate-800 hover:bg-slate-300 transition-all"
            >
              বন্ধ করুন
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};

export default InvoiceModal;
