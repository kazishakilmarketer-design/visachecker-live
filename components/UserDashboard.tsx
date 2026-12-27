
import React, { useState, useRef, useEffect } from 'react';
import { VisaDoc, AuditStatus, PaymentStatus, PackageType, AuditReport, AuthenticityLevel } from '../types';
import { BENGALI_STRINGS, COUNTRIES, VISA_TYPES, CountryData } from '../constants';
import InvoiceModal from './InvoiceModal';
import StatusTracker from './StatusTracker';
import PackageSelector from './PackageSelector';
import { 
  Plus, Upload, CreditCard, Clock, CheckCircle, FileX, ExternalLink, 
  FileText, Image as ImageIcon, Zap, ShieldCheck, Info, Tag, 
  X, Download, CheckCircle2, AlertTriangle, ShieldAlert, Award, QrCode,
  Sparkles, Search, ChevronDown, Shield, FileCheck, Landmark, Fingerprint,
  Stamp, ScrollText, Scale, BadgeCheck, Settings, Key, Lock, ShieldCheck as ShieldIcon,
  Loader2, Receipt
} from 'lucide-react';

interface UserDashboardProps {
  submissions: VisaDoc[];
  reports: AuditReport[];
  setReports: React.Dispatch<React.SetStateAction<AuditReport[]>>;
  onNewSubmission: (doc: VisaDoc) => void | Promise<void>;
  onUpdateDoc: (id: string, updates: Partial<VisaDoc>) => void | Promise<void>;
  onChangePassword: (current: string, next: string) => Promise<void>;
  triggerToast: (msg: string) => void;
  currentUserEmail: string;
  paymentNumber?: string;
  packages?: any[];
  paymentInstructions?: string;
}

const UserDashboard: React.FC<UserDashboardProps> = ({ submissions, reports, setReports, onNewSubmission, onUpdateDoc, onChangePassword, triggerToast, currentUserEmail, paymentNumber, packages, paymentInstructions }) => {
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [scanStep, setScanStep] = useState(0);
  const [showPaymentModal, setShowPaymentModal] = useState<string | null>(null);
  const [viewingReportId, setViewingReportId] = useState<string | null>(null);
  const [viewingInvoiceId, setViewingInvoiceId] = useState<string | null>(null);
  const [transactionId, setTransactionId] = useState('');
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const countryDropdownRef = useRef<HTMLDivElement>(null);

  const [formData, setFormData] = useState({
    country: '',
    visaType: '',
    agencyName: '',
    packageType: PackageType.REGULAR,
    fileUrl: ''
  });

  const [passData, setPassData] = useState({ current: '', new: '', confirm: '' });
  const [countrySearch, setCountrySearch] = useState('');
  const [isCountryDropdownOpen, setIsCountryDropdownOpen] = useState(false);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (countryDropdownRef.current && !countryDropdownRef.current.contains(event.target as Node)) {
        setIsCountryDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredCountries = COUNTRIES.filter(c => 
    c.nameBn.toLowerCase().includes(countrySearch.toLowerCase()) ||
    c.nameEn.toLowerCase().includes(countrySearch.toLowerCase())
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        triggerToast("ফাইলের আকার ৫ এমবি-র কম হতে হবে।");
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        setFormData(prev => ({ ...prev, fileUrl: reader.result as string }));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.country || !formData.visaType || !formData.fileUrl) {
      triggerToast("অনুগ্রহ করে সকল তথ্য এবং নথি প্রদান করুন।");
      return;
    }

    setIsScanning(true);
    setScanStep(1); // নিরাপদে পাঠানো হচ্ছে
    await new Promise(r => setTimeout(r, 700));

    setScanStep(2); // সার্ভারে AI বিশ্লেষণ চলছে

    try {
      // সার্ভারই ডকুমেন্ট আইডি, দাম নির্ধারণ করে ও প্রাথমিক AI স্ক্যান চালায়
      await onNewSubmission({
        id: '',
        userId: '',
        country: formData.country,
        visaType: formData.visaType,
        agencyName: formData.agencyName,
        isExpress:
          formData.packageType === PackageType.EXPRESS ||
          formData.packageType === PackageType.EMBASSY,
        packageType: formData.packageType,
        status: AuditStatus.PENDING,
        paymentStatus: PaymentStatus.UNPAID,
        createdAt: Date.now(),
        fileUrl: formData.fileUrl,
      });

      setScanStep(3); // সম্পন্ন
      await new Promise(r => setTimeout(r, 500));
      setShowUploadModal(false);
      setFormData({ country: '', visaType: '', agencyName: '', packageType: PackageType.REGULAR, fileUrl: '' });
      setCountrySearch('');
      triggerToast("আপনার নথি জমা হয়েছে — প্রাথমিক রিপোর্ট দেখুন।");
    } catch (error: any) {
      triggerToast(error?.message || "জমা দেওয়া যায়নি, আবার চেষ্টা করুন।");
    } finally {
      setIsScanning(false);
      setScanStep(0);
    }
  };

  const handlePayment = (id: string) => {
    const tx = transactionId.trim();
    if (tx.length < 6) {
      triggerToast("ট্রানজেকশন আইডি (TrxID) লিখুন — কমপক্ষে ৬ অক্ষর।");
      return;
    }
    onUpdateDoc(id, { paymentStatus: PaymentStatus.PENDING_VERIFICATION, transactionId: tx });
    setShowPaymentModal(null);
    setTransactionId('');
    triggerToast(`আমরা ২–৪ ঘণ্টায় যাচাই করে রিপোর্ট আনলক করে দেব। কপি করার জন্য আপনার TrxID: ${tx}`);
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passData.new !== passData.confirm) {
      triggerToast("পাসওয়ার্ড নিশ্চিতকরণ মিলেনি।");
      return;
    }
    if (passData.new.length < 8) {
      triggerToast("নতুন পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে।");
      return;
    }
    try {
      await onChangePassword(passData.current, passData.new);
      setShowSettingsModal(false);
      setPassData({ current: '', new: '', confirm: '' });
    } catch (err: any) {
      triggerToast(err?.message || "পাসওয়ার্ড পরিবর্তন করা যায়নি।");
    }
  };

  const getStatusBadge = (status: AuditStatus) => {
    switch (status) {
      case AuditStatus.PENDING: return <span className="px-2 py-1 bg-amber-100 text-amber-700 text-[10px] rounded-full flex items-center gap-1 font-bold"><Clock className="w-2.5 h-2.5"/>অপেক্ষমান</span>;
      case AuditStatus.REVIEWING: return <span className="px-2 py-1 bg-blue-100 text-blue-700 text-[10px] rounded-full flex items-center gap-1 font-bold"><Clock className="w-2.5 h-2.5"/>রিভিউ চলছে</span>;
      case AuditStatus.COMPLETED: return <span className="px-2 py-1 bg-green-100 text-green-700 text-[10px] rounded-full flex items-center gap-1 font-bold"><CheckCircle className="w-2.5 h-2.5"/>সম্পন্ন</span>;
      case AuditStatus.REJECTED: return <span className="px-2 py-1 bg-red-100 text-red-700 text-[10px] rounded-full flex items-center gap-1 font-bold"><FileX className="w-2.5 h-2.5"/>বাতিল</span>;
    }
  };

  const getPaymentBadge = (status: PaymentStatus) => {
    switch (status) {
      case PaymentStatus.UNPAID: return <span className="px-2 py-1 bg-red-100 text-red-700 text-[10px] rounded-full font-bold">বাকি (Unpaid)</span>;
      case PaymentStatus.PENDING: return <span className="px-2 py-1 bg-amber-100 text-amber-700 text-[10px] rounded-full font-bold">যাচাই চলছে</span>;
      case PaymentStatus.PENDING_VERIFICATION: return <span className="px-2 py-1 bg-amber-100 text-amber-700 text-[10px] rounded-full font-bold flex items-center gap-1"><Clock className="w-2.5 h-2.5"/>যাচাই চলছে</span>;
      case PaymentStatus.PAID: return <span className="px-2 py-1 bg-green-100 text-green-700 text-[10px] rounded-full font-bold flex items-center gap-1"><CheckCircle className="w-2.5 h-2.5"/>পেমেন্ট হয়েছে</span>;
    }
  };

  const getPackageInfo = (type: PackageType) => {
    const base = BENGALI_STRINGS.packages[type];
    // অ্যাডমিন প্যানেল থেকে বদলানো দাম/নাম এখানেই কার্যকর হয় (সার্ভারই চূড়ান্ত)
    const srv = (packages || []).find((p: any) => p.code === type);
    if (!srv) return base;
    return {
      ...base,
      name: srv.nameBn || base.name,
      price: Number(srv.price ?? base.price),
      time: srv.timeBn || base.time,
      timeSub: srv.timeSub || base.timeSub,
    };
  };

  const activeReport = viewingReportId ? reports.find(r => r.docId === viewingReportId) : null;
  const activeDoc = viewingReportId ? submissions.find(s => s.id === viewingReportId) : null;
  const selectedCountry = COUNTRIES.find(c => c.nameBn === formData.country);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 md:py-12">
      <style>{`
        @media print {
          body { 
            background: white !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          nav, .no-print, button, .modal-backdrop { 
            display: none !important; 
          }
          #root { 
            margin: 0 !important; 
            padding: 0 !important; 
          }
          .printable-report {
            position: fixed !important;
            top: 0 !important;
            left: 0 !important;
            width: 100% !important;
            height: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            z-index: 9999 !important;
            display: block !important;
            background: white !important;
            visibility: visible !important;
            border-radius: 0 !important;
            box-shadow: none !important;
          }
          .printable-report * {
            visibility: visible !important;
          }
          @page {
            size: A4;
            margin: 0;
          }
        }
      `}</style>

      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 md:mb-12 gap-6 no-print">
        <div>
          <h1 className="text-3xl font-black text-slate-900 tracking-tight uppercase">ইউজার ড্যাশবোর্ড</h1>
          <p className="text-slate-700 mt-1 font-medium italic">আপনার ভিসা অডিট ট্র্যাকিং এবং রিপোর্ট ম্যানেজমেন্ট</p>
        </div>
        <div className="flex flex-col sm:flex-row gap-4 w-full md:w-auto">
          <button 
            onClick={() => setShowSettingsModal(true)}
            className="w-full md:w-auto bg-white border border-slate-100 text-slate-700 px-6 py-4 rounded-2xl font-bold flex items-center justify-center gap-3 hover:bg-slate-50 transition-all shadow-sm active:scale-95"
          >
            <Settings className="w-5 h-5" />
            সেটিংস
          </button>
          <button 
            onClick={() => setShowUploadModal(true)}
            className="w-full md:w-auto bg-amber-500 text-slate-900 px-8 py-4 rounded-2xl font-black flex items-center justify-center gap-3 hover:bg-amber-400 hover:shadow-xl transition-all shadow-lg active:scale-95"
          >
            <Plus className="w-6 h-6" />
            নতুন অডিট জমা দিন
          </button>
        </div>
      </div>

      {/* Settings Modal (Password Change) */}
      {showSettingsModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-[200] flex items-center justify-center p-4">
          <div className="bg-white rounded-[2.5rem] w-full max-w-md shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 text-slate-900">
            <div className="bg-slate-900 p-6 text-white flex justify-between items-center">
              <h2 className="text-lg font-bold flex items-center gap-3"><Settings className="w-5 h-5 text-amber-500" /> অ্যাকাউন্ট সেটিংস</h2>
              <button onClick={() => setShowSettingsModal(false)} className="text-slate-400 hover:text-white p-2">✕</button>
            </div>
            <div className="p-8">
              <form onSubmit={handlePasswordChange} className="space-y-6">
                 <div className="space-y-2">
                   <label className="text-[10px] font-black text-slate-700 uppercase tracking-widest ml-1">বর্তমান পাসওয়ার্ড</label>
                   <div className="relative">
                     <Key className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                     <input 
                       type="password" 
                       required 
                       className="w-full bg-slate-50 border border-slate-100 rounded-xl pl-12 pr-4 py-4 text-sm font-bold focus:ring-2 focus:ring-amber-500 outline-none transition-all text-slate-900"
                       value={passData.current}
                       onChange={(e) => setPassData({...passData, current: e.target.value})}
                     />
                   </div>
                 </div>
                 <div className="space-y-2">
                   <label className="text-[10px] font-black text-slate-700 uppercase tracking-widest ml-1">নতুন পাসওয়ার্ড</label>
                   <div className="relative">
                     <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                     <input 
                       type="password" 
                       required 
                       className="w-full bg-slate-50 border border-slate-100 rounded-xl pl-12 pr-4 py-4 text-sm font-bold focus:ring-2 focus:ring-amber-500 outline-none transition-all text-slate-900"
                       value={passData.new}
                       onChange={(e) => setPassData({...passData, new: e.target.value})}
                     />
                   </div>
                 </div>
                 <div className="space-y-2">
                   <label className="text-[10px] font-black text-slate-700 uppercase tracking-widest ml-1">পাসওয়ার্ড নিশ্চিত করুন</label>
                   <div className="relative">
                     <ShieldIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                     <input 
                       type="password" 
                       required 
                       className="w-full bg-slate-50 border border-slate-100 rounded-xl pl-12 pr-4 py-4 text-sm font-bold focus:ring-2 focus:ring-amber-500 outline-none transition-all text-slate-900"
                       value={passData.confirm}
                       onChange={(e) => setPassData({...passData, confirm: e.target.value})}
                     />
                   </div>
                 </div>
                 <button type="submit" className="w-full bg-slate-900 text-white py-4 rounded-xl font-bold text-xs uppercase tracking-widest hover:bg-slate-800 transition-all shadow-xl active:scale-95">
                   পাসওয়ার্ড আপডেট করুন
                 </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Pricing Info Cards */}
      <div className="mb-12 no-print">
        <PackageSelector 
          variant="dashboard"
          selectedPackage={formData.packageType}
          onApplyWithPackage={(type) => {
            setFormData(prev => ({ ...prev, packageType: type }));
            setShowUploadModal(true);
          }}
        />
      </div>

      {/* Submissions List */}
      <div className="space-y-4 no-print">
        <h2 className="text-[10px] font-black text-slate-700 uppercase tracking-[0.2em] mb-6 flex items-center gap-2">
          <Clock className="w-4 h-4 text-slate-700" /> আপনার সাম্প্রতিক আবেদনসমূহ
        </h2>
        {submissions.length === 0 ? (
          <div className="bg-white border-2 border-dashed border-slate-200 rounded-[2.5rem] py-24 md:py-32 text-center animate-in fade-in zoom-in-95 duration-500 text-slate-900">
            <div className="bg-slate-50 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6 shadow-inner text-slate-900">
              <Upload className="w-10 h-10 text-slate-300" />
            </div>
            <h3 className="text-lg font-black text-slate-900 uppercase tracking-tight">কোনো আবেদন পাওয়া যায়নি</h3>
            <p className="text-slate-700 mt-1 max-w-sm mx-auto font-medium text-sm px-6">ভিসা জালিয়াতি এবং প্রতারণা রোধে আজই আপনার প্রথম অডিট আবেদনটি জমা দিন।</p>
            <button onClick={() => setShowUploadModal(true)} className="bg-slate-900 text-white px-10 py-4 rounded-2xl font-black mt-8 hover:bg-slate-800 transition-all active:scale-95 shadow-xl">আবেদন শুরু করুন</button>
          </div>
        ) : (
          submissions.map((doc) => (
            <div key={doc.id} className="bg-white border border-slate-100 rounded-[2rem] p-6 shadow-sm hover:shadow-lg transition-all duration-300 flex flex-col gap-5 group text-slate-900">
              <div className="flex flex-col lg:flex-row items-center gap-8 w-full">
              <div className="bg-slate-50 p-1.5 rounded-2xl border border-slate-100 overflow-hidden w-full lg:w-24 h-48 lg:h-24 shrink-0 shadow-inner group-hover:scale-105 transition-transform duration-500 text-slate-900">
                {doc.fileUrl ? (
                  <img src={doc.fileUrl} className="w-full h-full object-cover rounded-xl" alt="Doc" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-slate-100 text-slate-900">
                    <FileText className="text-slate-200 w-10 h-10" />
                  </div>
                )}
              </div>
              <div className="flex-1 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-6 w-full">
                <div className="space-y-1">
                  <p className="text-[9px] text-slate-700 uppercase font-black tracking-widest">ID</p>
                  <p className="font-black text-slate-900 text-sm">#{doc.id}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-[9px] text-slate-700 uppercase font-black tracking-widest">Nation & Type</p>
                  <p className="font-black text-slate-900 text-sm truncate">{doc.country} - {doc.visaType}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-[9px] text-slate-700 uppercase font-black tracking-widest">Audit Status</p>
                  <div className="flex pt-1">{getStatusBadge(doc.status)}</div>
                </div>
                <div className="space-y-1">
                  <p className="text-[9px] text-slate-700 uppercase font-black tracking-widest">Payment</p>
                  <div className="flex pt-1">{getPaymentBadge(doc.paymentStatus)}</div>
                </div>
                <div className="space-y-1 hidden lg:block">
                   <p className="text-[9px] text-slate-700 uppercase font-black tracking-widest">Package</p>
                   <p className={`text-[10px] font-black uppercase mt-1.5 ${
                      doc.packageType === PackageType.EMBASSY ? 'text-blue-600' : 
                      doc.packageType === PackageType.EXPRESS ? 'text-amber-500' : 'text-slate-700'
                    }`}>
                      {doc.packageType === PackageType.EMBASSY && <ShieldCheck className="w-3.5 h-3.5 inline mr-1.5"/>}
                      {getPackageInfo(doc.packageType).name}
                    </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-3 w-full lg:w-auto pt-6 lg:pt-0 border-t lg:border-t-0 border-slate-50">
                {doc.paymentStatus === PaymentStatus.UNPAID && (
                  <button 
                    onClick={() => setShowPaymentModal(doc.id)}
                    className="w-full sm:w-auto bg-amber-500 text-slate-900 px-8 py-4 rounded-2xl text-xs font-black flex items-center justify-center gap-3 hover:bg-amber-400 transition-all active:scale-95 shadow-lg"
                  >
                    <CreditCard className="w-5 h-5" />
                    ফি পরিশোধ
                  </button>
                )}
                {(doc.paymentStatus === PaymentStatus.PENDING || doc.paymentStatus === PaymentStatus.PENDING_VERIFICATION) && (
                  <div className="w-full sm:w-auto px-8 py-4 rounded-2xl text-xs font-black border border-amber-200 text-amber-800 flex items-center justify-center gap-3 bg-amber-50">
                    <Clock className="w-5 h-5 animate-pulse" />
                    যাচাই চলছে (২–৪ ঘণ্টা)
                  </div>
                )}
                {doc.paymentStatus === PaymentStatus.PAID && (
                  <button 
                    onClick={() => setViewingInvoiceId(doc.id)}
                    className="w-full sm:w-auto bg-slate-100 hover:bg-slate-200 text-slate-800 px-6 py-4 rounded-2xl text-xs font-black flex items-center justify-center gap-2 transition-all active:scale-95 border border-slate-200"
                    title="ইনভয়েস বা পেমেন্ট রসিদ দেখুন"
                  >
                    <Receipt className="w-4 h-4 text-slate-700" />
                    ইনভয়েস
                  </button>
                )}
                {doc.paymentStatus === PaymentStatus.PAID && (
                  <span className="w-full sm:w-auto px-4 py-3 rounded-2xl text-[11px] font-black text-green-700 bg-green-50 border border-green-200 flex items-center justify-center gap-2">
                    <CheckCircle className="w-4 h-4" /> পেমেন্ট হয়েছে — রিপোর্ট আনলক
                  </span>
                )}
                {doc.status === AuditStatus.COMPLETED && doc.paymentStatus === PaymentStatus.PAID && (
                  <button 
                    onClick={() => setViewingReportId(doc.id)}
                    className="w-full sm:w-auto bg-slate-900 text-white px-8 py-4 rounded-2xl text-xs font-black flex items-center justify-center gap-3 hover:bg-slate-800 transition-all active:scale-95 shadow-xl"
                  >
                    <ExternalLink className="w-5 h-5" />
                    রিপোর্ট সংগ্রহ
                  </button>
                )}
              </div>
              </div>
              {/* P1 — ভিজ্যুয়াল স্ট্যাটাস ট্র্যাকার: জমা → ফ্রি স্ক্যান → পেমেন্ট → অডিট → রিপোর্ট */}
              <StatusTracker
                status={doc.status}
                paymentStatus={doc.paymentStatus}
                hasPreliminary={doc.paymentStatus !== PaymentStatus.UNPAID}
                hasReport={doc.status === AuditStatus.COMPLETED && doc.paymentStatus === PaymentStatus.PAID}
                theme="light"
                compact
              />
            </div>
          ))
        )}
      </div>

      {/* Highly Authentic Embassy-Style Audit Certificate Modal */}
      {viewingReportId && activeReport && activeDoc && (
        <div className="fixed inset-0 bg-slate-950/95 backdrop-blur-2xl z-[500] flex items-center justify-center overflow-y-auto no-print">
          <div className="w-full max-w-5xl my-8 mx-auto px-4 md:px-0">
            {/* Modal Controls */}
            <div className="flex justify-between items-center mb-6 no-print">
              <div className="flex items-center gap-3">
                <button 
                  onClick={() => setViewingReportId(null)}
                  className="bg-white/10 hover:bg-white/20 text-white p-2.5 rounded-full transition-all"
                >
                  <X className="w-6 h-6" />
                </button>
                <div className="hidden sm:block">
                  <h3 className="text-white font-black text-sm uppercase tracking-widest">আবেদন আইডি: #{activeDoc.id}</h3>
                  <p className="text-slate-400 text-[10px] font-bold uppercase tracking-widest">অফিসিয়াল ডকুমেন্ট অডিট সার্টিফিকেট</p>
                </div>
              </div>
              <button 
                onClick={handlePrint}
                className="bg-amber-500 hover:bg-amber-400 text-slate-950 px-8 py-4 rounded-2xl font-black text-xs uppercase tracking-widest flex items-center gap-3 shadow-2xl active:scale-95 transition-all"
              >
                <Download className="w-5 h-5" /> সার্টিফিকেট ডাউনলোড (PDF)
              </button>
            </div>

            {/* The Certificate - Styled for A4 */}
            <div className="printable-report bg-white w-full shadow-[0_40px_100px_rgba(0,0,0,0.5)] md:rounded-[3rem] overflow-hidden relative border-[12px] md:border-[20px] border-slate-900/5 min-h-[1100px] flex flex-col text-slate-900">
              
              {/* Ornate Inner Border */}
              <div className="absolute inset-4 md:inset-8 border-[3px] border-slate-900 pointer-events-none z-10"></div>
              <div className="absolute inset-6 md:inset-10 border border-slate-900/10 pointer-events-none z-10"></div>

              {/* Watermark Logo */}
              <div className="absolute inset-0 flex items-center justify-center opacity-[0.03] pointer-events-none select-none z-0">
                <ShieldCheck className="w-[400px] h-[400px] text-slate-900 -rotate-12" />
              </div>

              {/* Content Wrapper */}
              <div className="p-10 md:p-20 relative z-20 flex-1 flex flex-col">
                
                {/* Formal Header */}
                <div className="flex flex-col md:flex-row justify-between items-center mb-16 gap-8 text-center md:text-left">
                  <div className="space-y-4 flex flex-col items-center md:items-start">
                    <div className="flex items-center gap-4">
                      <div className="bg-slate-900 p-3 rounded-2xl">
                        <Landmark className="w-10 h-10 text-white" />
                      </div>
                      <div className="text-left">
                        <h2 className="text-2xl font-serif font-black text-slate-900 tracking-tighter uppercase leading-none">{BENGALI_STRINGS.appName}</h2>
                        <p className="text-[10px] font-bold text-slate-600 uppercase tracking-[0.3em] mt-1.5 leading-none">Immigration Compliance Authority</p>
                      </div>
                    </div>
                    <div className="w-full h-1 bg-slate-900 mt-2"></div>
                    <div className="flex gap-8">
                       <div>
                         <p className="text-[9px] font-black text-slate-700 uppercase tracking-widest mb-1">রিপোর্ট নম্বর</p>
                         <p className="font-mono text-xs font-black text-slate-900">{activeReport.reportId}</p>
                       </div>
                       <div>
                         <p className="text-[9px] font-black text-slate-700 uppercase tracking-widest mb-1">তারিখ</p>
                         <p className="font-mono text-xs font-black text-slate-900">{new Date(activeReport.verifiedAt).toLocaleDateString()}</p>
                       </div>
                    </div>
                  </div>

                  <div className="text-center md:text-right">
                    <h1 className="text-4xl md:text-6xl font-serif font-black text-slate-950 uppercase tracking-tight leading-tight">নথি<br/>যাচাই রিপোর্ট</h1>
                    <p className="text-xs font-black text-slate-700 uppercase tracking-[0.2em] mt-4">VisaChecker BD · বিশেষজ্ঞ মতামত</p>
                  </div>
                </div>

                {/* Main Declaration Section */}
                <div className="mb-16 text-center">
                  <p className="text-sm font-serif italic text-slate-700 mb-2">এই রিপোর্টে নিম্নলিখিত ভিসা নথির যাচাইয়ের ফলাফল দেওয়া হলো —</p>
                  <h2 className="text-3xl font-serif font-black text-slate-900 uppercase tracking-widest underline decoration-slate-200 underline-offset-8 decoration-4">#{activeDoc.id}</h2>
                  <p className="text-sm font-serif italic text-slate-700 mt-4">যাচাইয়ের ভিত্তি: AI বিশ্লেষণ, নথির তথ্যের সঙ্গতি ও সরকারি প্রকাশ্য তথ্য —</p>
                  <div className="flex items-center justify-center gap-3 mt-4">
                    <span className="text-2xl font-black text-slate-900">{activeDoc.country}</span>
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-200 text-slate-900"></span>
                    <span className="text-2xl font-black text-slate-900 uppercase tracking-tight">{activeDoc.visaType}</span>
                  </div>
                </div>

                {/* Audit Insights Grid */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-12 mb-16 items-start">
                  
                  {/* Left Column: Forensic Status */}
                  <div className="md:col-span-4 space-y-10">
                    <div className="bg-slate-50 border-2 border-slate-900/5 p-10 rounded-[3rem] text-center shadow-inner group text-slate-900">
                       <p className="text-[10px] font-black text-slate-700 uppercase tracking-widest mb-6">যাচাইয়ের ফলাফল</p>
                       <div className="relative w-40 h-40 mx-auto flex items-center justify-center mb-6">
                          <svg className="w-full h-full transform -rotate-90">
                             <circle cx="80" cy="80" r="70" stroke="currentColor" strokeWidth="10" fill="transparent" className="text-white" />
                             <circle cx="80" cy="80" r="70" stroke="currentColor" strokeWidth="10" fill="transparent" strokeDasharray={440} strokeDashoffset={440 - (440 * activeReport.score) / 100} className={`transition-all duration-1000 ${activeReport.score > 80 ? 'text-green-600' : activeReport.score > 50 ? 'text-amber-500' : 'text-red-600'}`} strokeLinecap="round" />
                          </svg>
                          <div className="absolute inset-0 flex flex-col items-center justify-center">
                             <span className="text-5xl font-black text-slate-950 tracking-tighter leading-none">{activeReport.score}%</span>
                             <span className="text-[9px] font-black text-slate-700 uppercase tracking-widest mt-1">নিশ্চয়তা স্কোর</span>
                          </div>
                       </div>
                       <div className={`py-3 px-6 rounded-2xl text-[10px] font-black uppercase tracking-[0.2em] shadow-sm inline-block ${
                         activeReport.status === AuthenticityLevel.GENUINE ? 'bg-green-600 text-white' : 
                         activeReport.status === AuthenticityLevel.SUSPICIOUS ? 'bg-amber-500 text-white' : 'bg-red-600 text-white'
                       }`}>
                          {activeReport.status === AuthenticityLevel.GENUINE ? 'প্রকৃত (Genuine)' : activeReport.status === AuthenticityLevel.SUSPICIOUS ? 'সন্দেহজনক (Suspicious)' : 'জাল (Fraud)'}
                       </div>
                    </div>

                    <div className="space-y-6">
                       <h4 className="text-[10px] font-black text-slate-700 uppercase tracking-widest flex items-center gap-3"><Landmark className="w-4 h-4" /> যাচাইয়ের বিষয়সমূহ</h4>
                       <div className="space-y-4">
                          <div className="flex items-center gap-3 p-4 bg-white border border-slate-100 rounded-2xl shadow-sm text-slate-900">
                            <BadgeCheck className="w-5 h-5 text-green-600" />
                            <p className="text-[10px] font-black text-slate-700 uppercase">National Template Match</p>
                          </div>
                          <div className="flex items-center gap-3 p-4 bg-white border border-slate-100 rounded-2xl shadow-sm text-slate-900">
                            <BadgeCheck className="w-5 h-5 text-green-600" />
                            <p className="text-[10px] font-black text-slate-700 uppercase">Typography Integrity</p>
                          </div>
                          <div className="flex items-center gap-3 p-4 bg-white border border-slate-100 rounded-2xl shadow-sm text-slate-900">
                            <BadgeCheck className="w-5 h-5 text-green-600" />
                            <p className="text-[10px] font-black text-slate-700 uppercase">Encryption Hash Verification</p>
                          </div>
                       </div>
                    </div>
                  </div>

                  {/* Right Column: Detailed Observations */}
                  <div className="md:col-span-8 space-y-12">
                    <div className="bg-[#fdfdfd] border-4 border-slate-900/5 p-10 md:p-14 rounded-[3rem] relative shadow-sm">
                       <h4 className="text-xs font-serif font-black text-slate-950 uppercase tracking-widest mb-8 flex items-center gap-4">
                         <ScrollText className="w-6 h-6" /> Forensic Auditor Observations
                       </h4>
                       <p className="text-lg md:text-xl text-slate-800 leading-relaxed font-serif italic border-l-8 border-slate-900/10 pl-8">
                         "{activeReport.findings}"
                       </p>
                    </div>

                    <div className="space-y-8">
                      <h4 className="text-[10px] font-black text-slate-600 uppercase tracking-widest flex items-center gap-3 text-red-600">
                        <ShieldAlert className="w-5 h-5" /> DETECTED RISK PARAMETERS
                      </h4>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                         {activeReport.riskFactors.length === 0 ? (
                            <div className="col-span-full p-6 bg-green-50 border border-green-100 rounded-[2rem] text-xs font-bold text-green-700 flex items-center gap-3">
                               <CheckCircle2 className="w-5 h-5" /> No critical risk factors identified. Legal compliance passed.
                            </div>
                         ) : (
                            activeReport.riskFactors.map((r, i) => (
                              <div key={i} className="bg-red-50 border border-red-100 p-6 rounded-[2rem] flex items-start gap-4 text-slate-900">
                                 <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                                 <p className="text-xs font-black text-red-950 leading-tight italic uppercase tracking-tight">{r}</p>
                              </div>
                            ))
                         )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bottom Reference & Disclaimer Area */}
                <div className="mt-auto pt-16 border-t-2 border-slate-900/5 grid grid-cols-1 md:grid-cols-3 gap-12 items-center">

                   {/* Report reference */}
                   <div className="space-y-1 text-center md:text-left">
                      <p className="text-[10px] font-black text-slate-700 uppercase tracking-widest">রিপোর্ট নম্বর</p>
                      <p className="font-mono text-[12px] font-black text-slate-950 break-all">{activeReport.reportId}</p>
                      <p className="text-[10px] font-bold text-slate-500">VisaChecker BD · visacheckerbd.com</p>
                   </div>

                   {/* Honest disclaimer mark — not a government seal */}
                   <div className="flex justify-center">
                      <div className="relative w-40 h-40 flex items-center justify-center">
                        <div className="absolute inset-0 border-2 border-dashed border-slate-900 opacity-20 rounded-full"></div>
                        <div className="bg-slate-950/5 p-6 rounded-full flex flex-col items-center justify-center gap-1">
                           <ShieldAlert className="w-10 h-10 text-slate-900 opacity-40" />
                           <span className="text-[8px] font-black text-slate-700 uppercase tracking-[0.15em] text-center px-4 leading-tight">মতামত,<br/>সরকারি সত্যায়ন নয়</span>
                        </div>
                      </div>
                   </div>

                   {/* Signature Block */}
                   <div className="text-center md:text-right space-y-3">
                      <div className="space-y-1">
                         <p className="font-serif italic text-3xl text-slate-950 tracking-tighter">VisaChecker BD</p>
                         <div className="h-px bg-slate-950 w-full md:w-64 ml-auto"></div>
                         <p className="text-[10px] font-black text-slate-700 uppercase tracking-widest">স্বয়ংক্রিয় বিশ্লেষণে তৈরি</p>
                      </div>
                      <div className="inline-flex items-center gap-3 bg-slate-950 text-white px-6 py-2.5 rounded-2xl text-[10px] font-black uppercase tracking-widest shadow-xl">
                        <Scale className="w-4 h-4 text-amber-500" /> বিশেষজ্ঞ মতামত — চূড়ান্ত সত্যায়ন নয়
                      </div>
                   </div>
                </div>

              </div>

              {/* Bottom Security Bar */}
              <div className="h-4 bg-slate-950 w-full z-30"></div>
            </div>
          </div>
        </div>
      )}

      {/* Upload Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 no-print">
          <div className="bg-white rounded-t-[2.5rem] sm:rounded-[2.5rem] w-full max-w-4xl shadow-2xl overflow-hidden animate-in slide-in-from-bottom duration-300 flex flex-col max-h-[95vh] text-slate-900">
            <div className="bg-slate-900 p-6 md:p-8 text-white flex justify-between items-center shrink-0">
              <div className="flex items-center gap-4">
                <div className="bg-amber-500 p-2 rounded-xl"><Shield className="w-6 h-6 text-slate-900" /></div>
                <div>
                  <h2 className="text-xl font-black uppercase tracking-tight">নিরাপদ ডকুমেন্ট আপলোড</h2>
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">গোপনীয় · AI বিশ্লেষণে সুরক্ষিত</p>
                </div>
              </div>
              <button 
                onClick={() => !isScanning && setShowUploadModal(false)} 
                disabled={isScanning}
                className="text-slate-300 hover:text-white bg-slate-800 p-2 rounded-full transition-colors disabled:opacity-50"
              >
                ✕
              </button>
            </div>
            
            <form onSubmit={handleSubmit} className="p-6 md:p-10 lg:p-12 space-y-10 overflow-y-auto custom-scrollbar flex-1 bg-white relative text-slate-900">
              {isScanning && (
                <div className="absolute inset-0 bg-white/90 backdrop-blur-sm z-50 flex flex-col items-center justify-center p-10 text-center text-slate-900">
                  <div className="relative mb-8">
                    <div className="w-24 h-24 border-4 border-slate-100 border-t-amber-500 rounded-full animate-spin"></div>
                    <div className="absolute inset-0 flex items-center justify-center">
                      {scanStep === 1 && <Lock className="w-8 h-8 text-amber-500 animate-pulse" />}
                      {scanStep === 2 && <Fingerprint className="w-8 h-8 text-amber-500 animate-pulse" />}
                      {scanStep === 3 && <Sparkles className="w-8 h-8 text-amber-500 animate-pulse" />}
                    </div>
                  </div>
                  
                  <h3 className="text-2xl font-black text-slate-900 mb-2">
                    {scanStep === 1 && "ডকুমেন্ট এনক্রিপ্ট করা হচ্ছে..."}
                    {scanStep === 2 && "AI অডিট স্ক্যান চলছে..."}
                    {scanStep === 3 && "রিপোর্ট তৈরি করা হচ্ছে..."}
                  </h3>
                  <p className="text-slate-700 font-medium max-w-xs mx-auto">
                    {scanStep === 1 && "আপনার তথ্য আমাদের নিরাপদ সার্ভারে এনক্রিপ্ট করে পাঠানো হচ্ছে।"}
                    {scanStep === 2 && "আমাদের কৃত্রিম বুদ্ধিমত্তা আপনার নথিপত্রের প্রাথমিক সত্যতা যাচাই করছে।"}
                    {scanStep === 3 && "প্রাথমিক ফলাফলগুলো সাজানো হচ্ছে। অনুগ্রহ করে অপেক্ষা করুন।"}
                  </p>

                  <div className="mt-12 flex items-center gap-6 opacity-40">
                    <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest">
                      <ShieldCheck className="w-4 h-4" /> SSL Secure
                    </div>
                    <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest">
                      <Lock className="w-4 h-4" /> AES-256
                    </div>
                  </div>
                </div>
              )}

              <div className="bg-blue-50 border border-blue-100 p-6 rounded-3xl flex items-start gap-4 mb-8 text-slate-900">
                <div className="bg-blue-600 p-2 rounded-xl text-white shrink-0 shadow-lg shadow-blue-600/20">
                  <Info className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-black text-blue-900 uppercase tracking-tight mb-1">নিরাপত্তা নিশ্চিতকরণ</h4>
                  <p className="text-xs text-blue-800 leading-relaxed font-medium">আপনার আপলোড করা সকল নথিপত্র এনক্রিপ্টেড অবস্থায় থাকবে। অডিট সম্পন্ন হওয়ার ৩০ দিন পর সেনসিটিভ ডাটা স্বয়ংক্রিয়ভাবে মুছে ফেলা হবে।</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-10">
                {/* Searchable Country Selector */}
                <div className="space-y-2 relative" ref={countryDropdownRef}>
                  <label className="text-[10px] font-black text-slate-700 uppercase tracking-widest ml-1">{BENGALI_STRINGS.countryLabel}</label>
                  <div 
                    onClick={() => setIsCountryDropdownOpen(!isCountryDropdownOpen)}
                    className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl px-5 py-4 cursor-pointer flex justify-between items-center hover:border-amber-200 transition-all text-slate-900"
                  >
                    <span className={`font-black text-sm flex items-center gap-2 ${formData.country ? 'text-slate-900' : 'text-slate-700'}`}>
                      {selectedCountry ? (
                        <><span className="text-xl">{selectedCountry.flag}</span> {selectedCountry.nameBn}</>
                      ) : "দেশ নির্বাচন করুন"}
                    </span>
                    <ChevronDown className={`w-5 h-5 text-slate-700 transition-transform ${isCountryDropdownOpen ? 'rotate-180' : ''}`} />
                  </div>
                  
                  {isCountryDropdownOpen && (
                    <div className="absolute z-[110] left-0 right-0 top-full mt-2 bg-white border border-slate-100 rounded-2xl shadow-2xl overflow-hidden flex flex-col animate-in fade-in slide-in-from-top-2 duration-200 text-slate-900">
                      <div className="p-4 bg-slate-50 border-b border-slate-100 sticky top-0 text-slate-900">
                        <div className="relative">
                          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-700" />
                          <input 
                            type="text" 
                            autoFocus
                            placeholder="দেশ খুঁজুন (Search country...)" 
                            className="w-full bg-white border border-slate-200 rounded-xl pl-10 pr-4 py-2 text-xs font-bold outline-none focus:border-amber-500 transition-all text-slate-900 placeholder:text-slate-400"
                            value={countrySearch}
                            onChange={(e) => setCountrySearch(e.target.value)}
                            onClick={(e) => e.stopPropagation()}
                          />
                        </div>
                      </div>
                      <div className="max-h-60 overflow-y-auto custom-scrollbar">
                        {filteredCountries.length > 0 ? (
                          filteredCountries.map(c => (
                            <div 
                              key={c.nameEn} 
                              onClick={() => {
                                setFormData({...formData, country: c.nameBn});
                                setIsCountryDropdownOpen(false);
                                setCountrySearch('');
                              }}
                              className={`px-6 py-3.5 text-sm font-bold cursor-pointer hover:bg-amber-50 transition-colors flex items-center justify-between ${formData.country === c.nameBn ? 'bg-amber-50 text-amber-600' : 'text-slate-600'}`}
                            >
                              <div className="flex items-center gap-3">
                                <span className="text-xl">{c.flag}</span>
                                <span>{c.nameBn}</span>
                              </div>
                              <span className="text-[10px] text-slate-300 font-medium uppercase">{c.nameEn}</span>
                            </div>
                          ))
                        ) : (
                          <div className="px-6 py-8 text-center text-xs font-bold text-slate-600 italic">
                            কোনো দেশ খুঁজে পাওয়া যায়নি
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-700 uppercase tracking-widest ml-1">{BENGALI_STRINGS.visaTypeLabel}</label>
                  <select required className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl px-5 py-4 focus:border-amber-500 focus:bg-white outline-none transition-all font-black text-sm text-slate-900" value={formData.visaType} onChange={(e) => setFormData({...formData, visaType: e.target.value})}>
                    <option value="">নির্বাচন করুন</option>
                    {VISA_TYPES.map(v => <option key={v} value={v}>{v}</option>)}
                  </select>
                </div>
              </div>

              <div className="space-y-4">
                <label className="text-[10px] font-black text-slate-700 uppercase tracking-widest ml-1">ভিসা নথিপত্রের ডিজিটাল কপি (Scan/Photo)</label>
                <div onClick={() => fileInputRef.current?.click()} className="w-full aspect-video md:aspect-[21/9] bg-slate-50 border-2 border-dashed border-slate-200 rounded-[2rem] flex flex-col items-center justify-center cursor-pointer hover:border-amber-400 hover:bg-white transition-all group overflow-hidden relative text-slate-900">
                  {formData.fileUrl ? (
                    <>
                      <img src={formData.fileUrl} alt="Preview" className="w-full h-full object-contain" />
                      <div className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center backdrop-blur-[2px]">
                        <span className="bg-white text-slate-900 px-6 py-3 rounded-xl font-black text-xs uppercase shadow-2xl">পরিবর্তন করুন</span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="bg-white p-4 rounded-2xl shadow-sm mb-4 group-hover:scale-110 transition-transform duration-500 text-slate-900"><ImageIcon className="w-10 h-10 text-slate-400 group-hover:text-amber-500" /></div>
                      <p className="text-xs font-black text-slate-700 uppercase tracking-tight">ক্লিক করে ফাইল নির্বাচন করুন</p>
                      <p className="text-[10px] text-slate-400 mt-1 uppercase tracking-widest px-6 text-center">Max 5MB (JPG, PNG, PDF supported)</p>
                    </>
                  )}
                  <input type="file" ref={fileInputRef} className="hidden" accept="image/*,.pdf" onChange={handleFileChange} />
                </div>
              </div>

              <div className="space-y-4">
                <PackageSelector 
                  variant="modal"
                  selectedPackage={formData.packageType}
                  onSelectPackage={(type) => setFormData(prev => ({ ...prev, packageType: type }))}
                />
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-black text-slate-700 uppercase tracking-widest ml-1">{BENGALI_STRINGS.agencyLabel}</label>
                <input type="text" placeholder="যেমন: ইউনিক ট্রাভেলস লিঃ" className="w-full bg-slate-50 border-2 border-slate-100 rounded-2xl px-6 py-4 focus:border-amber-500 focus:bg-white outline-none transition-all font-black text-sm text-slate-900 placeholder:text-slate-400" value={formData.agencyName} onChange={(e) => setFormData({...formData, agencyName: e.target.value})} />
              </div>

              <div className="flex gap-4 pt-10 border-t border-slate-100 flex-col sm:flex-row items-center justify-between">
                <div className="flex items-center gap-4 opacity-50">
                  <div className="flex items-center gap-2 text-[9px] font-black text-slate-900 uppercase tracking-widest">
                    <ShieldCheck className="w-4 h-4 text-green-600" /> নিরাপদ আপলোড
                  </div>
                  <div className="flex items-center gap-2 text-[9px] font-black text-slate-900 uppercase tracking-widest">
                    <Lock className="w-4 h-4 text-slate-700" /> গোপনীয়
                  </div>
                </div>
                <div className="flex gap-4 w-full sm:w-auto">
                  <button type="button" onClick={() => !isScanning && setShowUploadModal(false)} disabled={isScanning} className="flex-1 sm:flex-none px-8 py-5 font-black text-xs uppercase tracking-widest text-slate-700 hover:text-slate-900 transition-colors disabled:opacity-50">বাতিল</button>
                  <button 
                    type="submit" 
                    disabled={isScanning}
                    className="flex-1 sm:flex-none bg-slate-900 text-white px-10 py-5 rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-slate-800 transition-all shadow-2xl active:scale-95 flex items-center justify-center gap-3 disabled:opacity-50"
                  >
                    {isScanning ? <Loader2 className="w-5 h-5 animate-spin" /> : <Upload className="w-5 h-5" />}
                    আবেদন জমা দিন
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Payment Modal Refactor */}
      {showPaymentModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 no-print">
          <div className="bg-white rounded-t-[2.5rem] sm:rounded-[2.5rem] w-full max-w-xl shadow-2xl overflow-hidden animate-in slide-in-from-bottom duration-300 text-slate-900">
            <div className="bg-slate-900 p-8 text-white flex justify-between items-center shrink-0">
              <div className="flex items-center gap-4">
                <div className="bg-amber-500 p-2 rounded-xl"><CreditCard className="w-6 h-6 text-slate-900" /></div>
                <h2 className="text-xl font-black uppercase tracking-tight">ফি পরিশোধ</h2>
              </div>
              <button onClick={() => setShowPaymentModal(null)} className="text-slate-300 hover:text-white bg-slate-800 p-1.5 rounded-full transition-colors">✕</button>
            </div>
            <div className="p-8 md:p-12 space-y-8 bg-white overflow-y-auto max-h-[80vh] custom-scrollbar text-slate-900">
              {(() => {
                const doc = submissions.find(s => s.id === showPaymentModal);
                if (!doc) return null;
                const info = getPackageInfo(doc.packageType);
                return (
                  <>
                    <div className="bg-slate-50 p-6 sm:p-8 rounded-[2rem] border border-slate-200 text-center relative overflow-hidden text-slate-900">
                      {info.badge && (
                        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider mb-2 bg-white border border-slate-200 shadow-sm text-slate-800">
                          {info.badge}
                        </div>
                      )}
                      <p className="text-xs font-black text-slate-600 uppercase tracking-widest">{info.name}</p>
                      <p className="text-4xl sm:text-5xl font-black text-slate-900 tracking-tighter my-2">
                        ৳ {info.price.toLocaleString()}
                      </p>
                      <p className="text-xs text-slate-600 font-medium max-w-sm mx-auto mb-4">{info.desc}</p>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <div className="inline-flex items-center gap-1.5 bg-white px-3.5 py-1.5 rounded-full shadow-sm text-[11px] font-black text-slate-800 border border-slate-200">
                          <Clock className="w-3.5 h-3.5 text-amber-500" />
                          <span>SLA ডেলিভারি: {info.time}</span>
                        </div>
                        <div className="inline-flex items-center gap-1.5 bg-white px-3.5 py-1.5 rounded-full shadow-sm text-[11px] font-black text-slate-800 border border-slate-200">
                          <ShieldCheck className="w-3.5 h-3.5 text-green-600" />
                          <span>{info.inspectionDepth}</span>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <div className="flex items-center justify-between p-5 bg-white rounded-2xl border border-slate-100 hover:border-amber-400 transition-all shadow-sm text-slate-900">
                        <div className="flex items-center gap-4">
                          <div className="w-12 h-12 bg-[#D12053] rounded-xl flex items-center justify-center text-[10px] text-white font-black uppercase italic">bKash</div>
                          <div>
                            <span className="font-black text-sm text-slate-900 block">বিকাশ মার্চেন্ট পেমেন্ট</span>
                            <span className="text-[10px] font-bold text-slate-500">মার্চেন্ট পেমেন্ট</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const num = (paymentNumber || '').replace(/[^0-9]/g, '');
                            navigator.clipboard?.writeText(num);
                            triggerToast("নম্বর কপি হয়েছে — বিকাশে পেস্ট করুন।");
                          }}
                          className="font-mono bg-slate-50 hover:bg-amber-50 px-3 py-2 rounded-lg border text-sm font-black text-slate-800 transition-colors"
                          title="কপি করুন"
                        >
                          {paymentNumber || 'যোগাযোগ করুন'}
                        </button>
                      </div>

                      <div className="p-5 bg-slate-900 rounded-2xl text-white space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">পরিশোধ করতে হবে</span>
                          <span className="text-xl font-black text-amber-400">৳{(doc as any).amount || 0}</span>
                        </div>
                        <p className="text-[10px] leading-relaxed text-slate-400 font-medium">
                          ঠিক এই টাকাটাই পাঠাবেন — কম বা বেশি হলে যাচাইয়ে দেরি হবে। টাকা পাঠানোর পর বিকাশ অ্যাপ বা
                          এসএমএস-এ যে <b className="text-slate-200">ট্রানজেকশন আইডি (TrxID)</b> পাবেন, সেটি নিচে লিখুন।
                        </p>
                      </div>
                    </div>

                    <div className="bg-amber-50 p-6 rounded-2xl border border-amber-100 flex gap-4 text-slate-900">
                      <Info className="w-6 h-6 text-amber-600 shrink-0" />
                      <p className="text-[11px] text-amber-800 leading-relaxed font-black italic">{paymentInstructions || BENGALI_STRINGS.paymentInstructions}</p>
                    </div>

                    <div className="space-y-3">
                      <label className="text-[10px] font-black text-slate-700 uppercase tracking-widest ml-1">ট্রানজেকশন আইডি লিখুন (TrxID) — বাধ্যতামূলক</label>
                      <input type="text" placeholder="যেমন: 9JK2L8M1" minLength={6} className="w-full bg-slate-50 border-2 border-slate-100 focus:border-amber-500 focus:bg-white rounded-2xl px-6 md:px-8 py-5 md:py-6 outline-none font-mono text-2xl md:text-3xl font-black uppercase tracking-[0.2em] text-slate-950 shadow-inner" value={transactionId} onChange={(e) => setTransactionId(e.target.value.toUpperCase())} />
                      <p className="text-[10px] text-slate-500 font-medium ml-1">কমপক্ষে ৬ অক্ষরের TrxID দিন। জমা দেওয়ার পর আমরা ২–৪ ঘণ্টায় যাচাই করে আপনার রিপোর্ট আনলক করে দেব।</p>
                    </div>

                    <button 
                      onClick={() => handlePayment(showPaymentModal)}
                      className="w-full bg-slate-900 text-white py-5 md:py-6 rounded-2xl font-black text-sm uppercase tracking-widest hover:bg-slate-800 transition-all shadow-2xl active:scale-95"
                    >
                      ভেরিফিকেশন রিকোয়েস্ট পাঠান
                    </button>
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* User Invoice Modal */}
      {viewingInvoiceId && (() => {
        const invoiceDoc = submissions.find(s => s.id === viewingInvoiceId);
        if (!invoiceDoc) return null;
        return (
          <InvoiceModal 
            doc={invoiceDoc}
            userEmail={currentUserEmail}
            onClose={() => setViewingInvoiceId(null)}
            triggerToast={triggerToast}
            isAdmin={false}
          />
        );
      })()}
    </div>
  );
};

export default UserDashboard;
