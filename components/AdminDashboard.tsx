
import React, { useState, useRef, useEffect } from 'react';
import { VisaDoc, AuditStatus, PaymentStatus, AuditReport, AuthenticityLevel, Notification, UserRole, UserStatus, User, PackageType, AdminActionLog } from '../types';
import { chatService } from '../services/chatService';
import ChatWidget from './ChatWidget';
import AdminSettings from './AdminSettings';
import InvoiceModal from './InvoiceModal';
import api from '../services/api';
import { BENGALI_STRINGS, COUNTRIES } from '../constants';
import { 
  Users, DollarSign, Zap, Search, Eye, ShieldAlert, FileText, 
  Bell, Mail, ShieldCheck, Sparkles, Image as ImageIcon, 
  AlertCircle, CheckCircle2, ChevronRight, CreditCard, 
  ZoomIn, ZoomOut, RotateCw, X, Download, Loader2, 
  Activity, Clock as ClockIcon, Send, Settings as SettingsIcon, Database,
  CheckCircle, FileX, Info, Filter, RotateCcw, MoreVertical,
  DownloadCloud, Key, Lock, ShieldCheck as ShieldIcon, MessageSquare, 
  User as UserIcon, Shield, Check, Ban, UserCheck, UserX, Receipt, Printer, Share2
} from 'lucide-react';
import AffiliateAdmin from './AffiliateAdmin';
import { ChatSession } from '../types';

interface AdminDashboardProps {
  submissions: VisaDoc[];
  onUpdateDoc: (id: string, updates: Partial<VisaDoc>) => void | Promise<void>;
  reports: AuditReport[];
  setReports: React.Dispatch<React.SetStateAction<AuditReport[]>>;
  notifications: Notification[];
  setNotifications: React.Dispatch<React.SetStateAction<Notification[]>>;
  triggerToast: (msg: string) => void;
  adminLogs: AdminActionLog[];
  logAdminAction: (action: Omit<AdminActionLog, 'id' | 'timestamp' | 'adminEmail'>) => void;
  currentUserEmail: string;
  currentUserId: string;
  users: User[];
  onUpdateUser: (userId: string, updates: Partial<User>) => void | Promise<void>;
  onAiAudit: (docId: string) => Promise<any>;
  onSaveReport: (docId: string, payload: any) => Promise<any>;
  onPublishReport: (docId: string) => Promise<any>;
  onSendReminder: (docId: string) => Promise<any>;
  onSendInvoiceEmail: (docId: string) => Promise<any>;
  onVerifyPayment: (id: string, action: 'approve' | 'reject', reason?: string) => Promise<void>;
  onChangePassword: (current: string, next: string) => Promise<void>;
}

const AdminDashboard: React.FC<AdminDashboardProps> = ({ 
  submissions, 
  onUpdateDoc, 
  reports, 
  setReports, 
  notifications, 
  setNotifications, 
  triggerToast, 
  adminLogs, 
  logAdminAction, 
  currentUserEmail, 
  currentUserId,
  users = [],
  onUpdateUser,
  onAiAudit,
  onSaveReport,
  onPublishReport,
  onSendReminder,
  onSendInvoiceEmail,
  onVerifyPayment,
  onChangePassword
}) => {
  const [activeTab, setActiveTab] = useState<'CASES' | 'USERS' | 'AFFILIATES' | 'SETTINGS'>('CASES');
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [confirmPaymentDocId, setConfirmPaymentDocId] = useState<string | null>(null);
  const [viewInvoiceDocId, setViewInvoiceDocId] = useState<string | null>(null);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [rotation, setRotation] = useState(0);
  
  // Filtering state for Cases
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCountry, setFilterCountry] = useState('');

  // Filtering state for Users
  const [userSearchTerm, setUserSearchTerm] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'ALL' | UserRole>('ALL');
  const [userStatusFilter, setUserStatusFilter] = useState<'ALL' | UserStatus>('ALL');
  
  // State for payment verification confirmation
  const [isTxidVerified, setIsTxidVerified] = useState(false);
  
  const [activeAuditingIds, setActiveAuditingIds] = useState<Set<string>>(new Set());
  const [showNotifPanel, setShowNotifPanel] = useState(false);
  const [showLogsPanel, setShowLogsPanel] = useState(false);
  const [showEmailLogs, setShowEmailLogs] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showSupportPanel, setShowSupportPanel] = useState(false);
  const [chatSessions, setChatSessions] = useState<ChatSession[]>([]);
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);

  // Password change state
  const [passData, setPassData] = useState({ current: '', new: '', confirm: '' });

  // মালিকের ৩-সংখ্যার ড্যাশবোর্ড (ডেটাবেস থেকে আসল COUNT)
  const [overview, setOverview] = useState<null | {
    docsTotal: number; docsWeek: number;
    reportsTotal: number; reportsWeek: number;
    paidTotal: number; paidWeek: number;
    pendingVerification: number;
  }>(null);
  // পেমেন্ট যাচাই — বাতিলের কারণ ও ব্যস্ত-অবস্থা
  const [rejectDocId, setRejectDocId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [verifyingId, setVerifyingId] = useState<string | null>(null);

  // ফর্ম দিয়েছে — টাকা দেয়নি (আসল ডেটাবেস কুয়েরি) + ফানেলের ৪ ধাপ
  const [unpaid, setUnpaid] = useState<null | { count: number; docs: any[] }>(null);
  const [funnel, setFunnel] = useState<null | { today: any; last7: any }>(null);
  const [showUnpaid, setShowUnpaid] = useState(false);
  
  // Quick Actions Menu State
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const selectedDoc = submissions.find(s => s.id === selectedDocId);
  const activeReport = reports.find(r => r.docId === selectedDocId);
  const docToVerify = submissions.find(s => s.id === confirmPaymentDocId);
  const docForInvoice = submissions.find(s => s.id === viewInvoiceDocId);

  // Close menu on click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setActiveMenuId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (showSupportPanel) {
      chatService.connect(currentUserId, currentUserEmail, UserRole.ADMIN);
      const unsubscribe = chatService.onAllSessions((sessions) => {
        setChatSessions(sessions);
      });
      const unsubscribeUpdate = chatService.onSession((session) => {
          setChatSessions(prev => {
              const idx = prev.findIndex(s => s.id === session.id);
              if (idx > -1) {
                  const next = [...prev];
                  next[idx] = session;
                  return next;
              }
              return [...prev, session];
          });
      });
      return () => {
        unsubscribe();
        unsubscribeUpdate();
      };
    }
  }, [showSupportPanel, currentUserId, currentUserEmail]);

  // মালিকের ড্যাশবোর্ডের ৩টি সংখ্যা ডেটাবেস থেকে টেনে আনা (approve/reject হলে আবার)
  useEffect(() => {
    let alive = true;
    api.adminOverview()
      .then((o) => { if (alive) setOverview(o); })
      .catch(() => {});
    return () => { alive = false; };
  }, [submissions, reports]);

  // ফর্ম দিয়েছে — টাকা দেয়নি তালিকা + ফানেলের আসল সংখ্যা
  useEffect(() => {
    let alive = true;
    api.adminUnpaid()
      .then((u) => { if (alive) setUnpaid(u); })
      .catch(() => {});
    api.adminFunnel()
      .then((f) => { if (alive) setFunnel(f); })
      .catch(() => {});
    return () => { alive = false; };
  }, [submissions, reports]);

  // পেমেন্ট যাচাই করার তালিকা (TrxID জমা দেওয়া, অ্যাডমিনের সিদ্ধান্তের অপেক্ষায়)
  const pendingVerification = submissions.filter(
    (d) => d.paymentStatus === PaymentStatus.PENDING_VERIFICATION ||
           d.paymentStatus === PaymentStatus.PENDING
  );

  const handleVerifyAction = async (id: string, action: 'approve' | 'reject', reason?: string) => {
    setVerifyingId(id);
    try {
      await onVerifyPayment(id, action, reason);
      setRejectDocId(null);
      setRejectReason('');
    } finally {
      setVerifyingId(null);
    }
  };

  const totalUnreadChats = chatSessions.reduce((acc, s) => acc + s.unreadCount, 0);

  // Derive filtered submissions
  const filteredSubmissions = submissions.filter(doc => {
    const matchesSearch = doc.id.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          doc.country.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          doc.agencyName.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCountry = filterCountry === '' || doc.country === filterCountry;
    return matchesSearch && matchesCountry;
  });

  const clearAllFilters = () => {
    setSearchTerm('');
    setFilterCountry('');
    triggerToast("ফিল্টার রিসেট করা হয়েছে।");
  };

  const getPackagePrice = (pkg: PackageType) => {
    return BENGALI_STRINGS.packages[pkg].price;
  };

  const stats = {
    total: submissions.length,
    today: submissions.filter(s => new Date(s.createdAt).toDateString() === new Date().toDateString()).length,
    revenue: submissions.reduce((acc, curr) => curr.paymentStatus === PaymentStatus.PAID ? acc + getPackagePrice(curr.packageType) : acc, 0),
    pendingPriority: submissions.filter(s => (s.packageType === PackageType.EXPRESS || s.packageType === PackageType.EMBASSY) && s.status === AuditStatus.PENDING).length
  };

  const handleRunAI = async (doc: VisaDoc) => {
    if (activeAuditingIds.has(doc.id)) return;
    
    setActiveAuditingIds(prev => new Set(prev).add(doc.id));
    onUpdateDoc(doc.id, { status: AuditStatus.REVIEWING });

    logAdminAction({
      action: 'AI_REPORT_GENERATION_STARTED',
      details: `Started AI audit for ID: ${doc.id} (${doc.country})`,
      category: 'AI_GENERATION'
    });

    try {
      // AI কল এখন সার্ভারে হয় — ডকুমেন্টের ছবিটাও সার্ভারই দেখে (আগে অ্যাডমিনের AI ছবি দেখতই না)
      const aiResult = await onAiAudit(doc.id);

      if (aiResult) {
        await onSaveReport(doc.id, {
          score: aiResult.score,
          status: aiResult.status as AuthenticityLevel,
          riskFactors: aiResult.riskFactors,
          findings: aiResult.findings,
        });
        triggerToast("AI অডিট সম্পন্ন হয়েছে — এখন যাচাই করে পাবলিশ করুন।");

        logAdminAction({
          action: 'AI_REPORT_COMPLETED',
          details: `AI Audit successful for ${doc.id}. Status: ${aiResult.status}`,
          category: 'AI_GENERATION'
        });
      }
    } catch (err: any) {
      triggerToast(err?.message || "AI অডিট ব্যর্থ হয়েছে।");
      onUpdateDoc(doc.id, { status: AuditStatus.PENDING });
    } finally {
      setActiveAuditingIds(prev => {
        const next = new Set(prev);
        next.delete(doc.id);
        return next;
      });
    }
  };

  const handleApproveReport = async (id: string) => {
    try {
      await onPublishReport(id);
      setSelectedDocId(null);
      triggerToast("রিপোর্ট পাবলিশ হয়েছে — কাস্টমার ইমেইল পাবে।");
      logAdminAction({
        action: 'REPORT_PUBLISHED',
        details: `Admin approved and published report for ${id}`,
        category: 'REPORT_APPROVAL'
      });
    } catch (err: any) {
      triggerToast(err?.message || "রিপোর্ট পাবলিশ করা যায়নি।");
    }
  };

  const handleConfirmPayment = () => {
    if (confirmPaymentDocId && isTxidVerified) {
      onUpdateDoc(confirmPaymentDocId, { paymentStatus: PaymentStatus.PAID });
      const txid = docToVerify?.transactionId;
      setConfirmPaymentDocId(null);
      setIsTxidVerified(false); // Reset state
      triggerToast("পেমেন্ট সফলভাবে ভেরিফাই করা হয়েছে।");
      logAdminAction({
        action: 'PAYMENT_VERIFIED',
        details: `Verified payment for ${confirmPaymentDocId}. TXID: ${txid}`,
        category: 'PAYMENT_VERIFICATION'
      });
    }
  };

  const handleDownloadDoc = (doc: VisaDoc) => {
    if (!doc.fileUrl) return;
    const link = document.createElement('a');
    link.href = doc.fileUrl;
    link.download = `visa-audit-${doc.id}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    triggerToast("ডকুমেন্ট ডাউনলোড শুরু হয়েছে।");
  };

  const handleSendReminder = async (doc: VisaDoc) => {
    try {
      await onSendReminder(doc.id);
      triggerToast("পেমেন্ট রিমাইন্ডার পাঠানো হয়েছে।");
      logAdminAction({
        action: 'PAYMENT_REMINDER_SENT',
        details: `Sent payment reminder to user for doc ID: ${doc.id}`,
        category: 'SYSTEM'
      });
    } catch (err: any) {
      triggerToast(err?.message || "রিমাইন্ডার পাঠানো যায়নি।");
    }
  };

  const handleSendInvoiceEmail = async (doc: VisaDoc) => {
    try {
      await onSendInvoiceEmail(doc.id);
      triggerToast("ইনভয়েস ইমেইল পাঠানো হয়েছে।");
      logAdminAction({
        action: 'INVOICE_SENT',
        details: `Dispatched invoice for submission #${doc.id}`,
        category: 'PAYMENT_VERIFICATION'
      });
    } catch (err: any) {
      triggerToast(err?.message || "ইনভয়েস পাঠানো যায়নি।");
    }
  };

  const handleToggleUserRole = (targetUser: User) => {
    const newRole = targetUser.role === UserRole.ADMIN ? UserRole.USER : UserRole.ADMIN;
    onUpdateUser(targetUser.id, { role: newRole });
    triggerToast(`${targetUser.email} এর রোল পরিবর্তন করে ${newRole === UserRole.ADMIN ? 'অ্যাডমিন' : 'ব্যবহারকারী'} করা হয়েছে।`);
    logAdminAction({
      action: 'USER_ROLE_UPDATED',
      details: `Updated role for ${targetUser.email} to ${newRole}`,
      category: 'SYSTEM'
    });
  };

  const handleToggleUserStatus = (targetUser: User) => {
    const newStatus = targetUser.status === UserStatus.ACTIVE ? UserStatus.SUSPENDED : UserStatus.ACTIVE;
    onUpdateUser(targetUser.id, { status: newStatus });
    triggerToast(`${targetUser.email} এর স্ট্যাটাস ${newStatus === UserStatus.ACTIVE ? 'সক্রিয় (Active)' : 'স্থগিত (Suspended)'} করা হয়েছে।`);
    logAdminAction({
      action: 'USER_STATUS_UPDATED',
      details: `Updated status for ${targetUser.email} to ${newStatus}`,
      category: 'SYSTEM'
    });
  };

  const filteredUsers = (users || []).filter(u => {
    const matchesSearch = u.email.toLowerCase().includes(userSearchTerm.toLowerCase()) || 
                          u.id.toLowerCase().includes(userSearchTerm.toLowerCase());
    const matchesRole = userRoleFilter === 'ALL' || u.role === userRoleFilter;
    const matchesStatus = userStatusFilter === 'ALL' || u.status === userStatusFilter;
    return matchesSearch && matchesRole && matchesStatus;
  });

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
      triggerToast("পাসওয়ার্ড সফলভাবে পরিবর্তন করা হয়েছে।");
      logAdminAction({
        action: 'PASSWORD_CHANGED',
        details: `Admin password updated for ${currentUserEmail}`,
        category: 'SYSTEM'
      });
    } catch (err: any) {
      triggerToast(err?.message || "পাসওয়ার্ড পরিবর্তন করা যায়নি।");
    }
  };

  const closePreview = () => {
    setPreviewImageUrl(null);
    setZoomLevel(1);
    setRotation(0);
  };

  const markAllAsRead = () => {
    setNotifications(notifications.map(n => n.targetRole === UserRole.ADMIN ? { ...n, isRead: true } : n));
  };

  const clearNotifications = () => {
    setNotifications(notifications.filter(n => n.targetRole !== UserRole.ADMIN));
  };

  const adminNotifications = notifications.filter(n => n.targetRole === UserRole.ADMIN);
  const unreadCount = adminNotifications.filter(n => !n.isRead).length;

  const getPaymentBadge = (status: PaymentStatus) => {
    switch (status) {
      case PaymentStatus.UNPAID: return <span className="text-[10px] text-red-500 font-bold">বাকি (Unpaid)</span>;
      case PaymentStatus.PENDING: return <span className="text-[10px] text-amber-500 font-bold">যাচাই চলছে</span>;
      case PaymentStatus.PENDING_VERIFICATION: return <span className="text-[10px] text-amber-600 font-bold">যাচাই বাকি</span>;
      case PaymentStatus.PAID: return <span className="text-[10px] text-green-500 font-bold">Paid</span>;
    }
  };

  const getStatusBadge = (status: AuditStatus) => {
    switch (status) {
      case AuditStatus.PENDING: return <span className="px-3 py-1 bg-slate-50 text-slate-600 text-[10px] font-bold rounded-full border border-slate-100 uppercase tracking-widest">Pending</span>;
      case AuditStatus.REVIEWING: return <span className="px-3 py-1 bg-blue-50 text-blue-600 text-[10px] font-bold rounded-full border border-blue-100 uppercase tracking-widest animate-pulse">Scanning</span>;
      case AuditStatus.COMPLETED: return <span className="px-3 py-1 bg-green-50 text-green-600 text-[10px] font-bold rounded-full border border-green-100 uppercase tracking-widest">Certified</span>;
      case AuditStatus.REJECTED: return <span className="px-3 py-1 bg-red-50 text-red-600 text-[10px] font-bold rounded-full border border-red-100 uppercase tracking-widest">Flagged</span>;
    }
  };

  const getLogColor = (category: AdminActionLog['category']) => {
    switch (category) {
      case 'AI_GENERATION': return 'text-blue-500 bg-blue-500/10';
      case 'PAYMENT_VERIFICATION': return 'text-amber-500 bg-amber-500/10';
      case 'REPORT_APPROVAL': return 'text-green-500 bg-green-500/10';
      default: return 'text-slate-600 bg-slate-500/10';
    }
  };

  const isFilterActive = filterCountry !== '' || searchTerm !== '';

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 md:py-12">
      {/* Executive Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 md:mb-16 gap-6 md:gap-8">
        <div>
          <h1 className="text-3xl md:text-4xl font-bold text-slate-900 tracking-tight">অপারেশন কন্ট্রোল</h1>
          <p className="text-slate-700 mt-1 font-medium">সিস্টেমের সকল কার্যক্রম পর্যবেক্ষণ করুন</p>
        </div>
        <div className="flex w-full md:w-auto gap-4">
           <button 
             onClick={() => setShowSettingsModal(true)}
             className="flex-1 md:flex-none px-6 md:px-8 py-3 md:py-4 rounded-2xl md:rounded-[1.8rem] text-sm font-bold bg-white text-slate-600 border border-slate-100 hover:bg-slate-50 transition-all flex items-center justify-center gap-3 shadow-sm"
           >
             <SettingsIcon className="w-4 h-4" /> সেটিংস
           </button>
           <button 
             onClick={() => setShowLogsPanel(!showLogsPanel)}
             className={`flex-1 md:flex-none px-6 md:px-8 py-3 md:py-4 rounded-2xl md:rounded-[1.8rem] text-sm font-bold transition-all flex items-center justify-center gap-3 shadow-sm border ${showLogsPanel ? 'bg-slate-900 text-white border-slate-950' : 'bg-white text-slate-600 border-slate-100 hover:bg-slate-50'}`}
           >
             <Activity className="w-4 h-4" /> এক্টিভিটি লগ
           </button>
           <button 
             onClick={() => setShowSupportPanel(true)}
             className="flex-1 md:flex-none px-6 md:px-8 py-3 md:py-4 rounded-2xl md:rounded-[1.8rem] text-sm font-bold bg-slate-900 text-white border border-slate-950 hover:bg-slate-800 transition-all flex items-center justify-center gap-3 shadow-xl relative"
           >
             <MessageSquare className="w-4 h-4 text-amber-500" /> সাপোর্ট চ্যাট
             {totalUnreadChats > 0 && (
               <span className="absolute -top-2 -right-2 bg-red-500 text-white text-[10px] w-5 h-5 rounded-full flex items-center justify-center font-bold border-2 border-slate-900 animate-pulse">
                 {totalUnreadChats}
               </span>
             )}
           </button>
        </div>
      </div>

      {/* মালিকের ৩টি মূল সংখ্যা — ডেটাবেস থেকে আসল COUNT */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6 mb-8 md:mb-10">
        {[
          { label: 'মোট কাগজ জমা', value: overview?.docsTotal, week: overview?.docsWeek, icon: <FileText className="w-5 h-5 text-blue-300" /> },
          { label: 'রিপোর্ট তৈরি', value: overview?.reportsTotal, week: overview?.reportsWeek, icon: <ShieldCheck className="w-5 h-5 text-indigo-300" /> },
          { label: 'পেমেন্ট সফল (PAID)', value: overview?.paidTotal, week: overview?.paidWeek, icon: <DollarSign className="w-5 h-5 text-green-300" /> },
        ].map((c, i) => (
          <div key={i} className="bg-slate-900 text-white p-6 md:p-8 rounded-[2rem] shadow-xl relative overflow-hidden">
            <div className="absolute -right-6 -top-6 w-28 h-28 bg-white/5 rounded-full blur-2xl"></div>
            <div className="flex items-center justify-between mb-4 relative z-10">
              <span className="text-[11px] font-black uppercase tracking-widest text-slate-300">{c.label}</span>
              {c.icon}
            </div>
            <p className="text-5xl md:text-6xl font-black tracking-tighter relative z-10">
              {c.value === undefined || c.value === null ? '—' : c.value}
            </p>
            <p className="text-[11px] font-bold text-amber-400 mt-2 relative z-10">এই সপ্তাহে: +{c.week ?? 0}</p>
          </div>
        ))}
      </div>

      {/* পেমেন্ট যাচাই — TrxID জমা দেওয়া, অ্যাডমিনের সিদ্ধান্তের অপেক্ষায় */}
      {pendingVerification.length > 0 && (
        <div className="mb-8 md:mb-12 bg-white rounded-[2rem] border border-amber-200 shadow-sm overflow-hidden text-slate-900">
          <div className="p-5 md:p-6 border-b border-amber-100 bg-amber-50 flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-amber-600" />
            <h3 className="text-sm font-black uppercase tracking-widest text-amber-800">
              পেমেন্ট যাচাই — TrxID মিলিয়ে দেখুন ({pendingVerification.length})
            </h3>
          </div>
          <div className="divide-y divide-slate-100">
            {pendingVerification.map((doc) => (
              <div key={doc.id} className="p-5 md:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 flex-1">
                  <div>
                    <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-1">ইমেইল / ফোন</p>
                    <p className="text-xs font-bold text-slate-900 break-all">{doc.customerEmail || doc.customerPhone || '—'}</p>
                  </div>
                  <div>
                    <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-1">প্যাকেজ</p>
                    <p className="text-xs font-bold text-slate-900">{BENGALI_STRINGS.packages[doc.packageType]?.name || doc.packageType}</p>
                  </div>
                  <div>
                    <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-1">দাম</p>
                    <p className="text-xs font-bold text-slate-900">৳{(doc as any).amount || 0}</p>
                  </div>
                  <div>
                    <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-1">TrxID</p>
                    <p className="text-xs font-black text-blue-700 font-mono break-all">{doc.transactionId || '—'}</p>
                  </div>
                  <div>
                    <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-1">তারিখ</p>
                    <p className="text-xs font-bold text-slate-900">{new Date(doc.createdAt).toLocaleString('bn-BD')}</p>
                  </div>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button
                    disabled={verifyingId === doc.id}
                    onClick={() => handleVerifyAction(doc.id, 'approve')}
                    className="px-5 py-3 rounded-xl bg-green-600 text-white text-xs font-black hover:bg-green-700 transition-all disabled:opacity-50 flex items-center gap-2"
                  >
                    <CheckCircle className="w-4 h-4" /> অনুমোদন
                  </button>
                  <button
                    disabled={verifyingId === doc.id}
                    onClick={() => { setRejectDocId(doc.id); setRejectReason(''); }}
                    className="px-5 py-3 rounded-xl bg-red-50 text-red-600 border border-red-200 text-xs font-black hover:bg-red-100 transition-all disabled:opacity-50 flex items-center gap-2"
                  >
                    <Ban className="w-4 h-4" /> বাতিল
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ফানেলের ৪ ধাপ — আজ ও শেষ ৭ দিন (events টেবিল থেকে আসল COUNT) */}
      {funnel && (
        <div className="mb-8 md:mb-12 bg-white rounded-[2rem] border border-slate-100 shadow-sm p-5 md:p-6 text-slate-900">
          <div className="flex items-center gap-3 mb-4">
            <Activity className="w-5 h-5 text-blue-600" />
            <h3 className="text-sm font-black uppercase tracking-widest text-slate-900">ফানেল — ভিজিটর থেকে পেমেন্ট</h3>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: 'ভিজিটর', v: funnel.today.visitors, sub: `${funnel.today.visitorsHits} সার্ভার হিট` },
              { label: 'ফর্ম জমা দিয়েছে', v: funnel.today.formSubmitted, sub: `${funnel.today.payStepSeen} জন পেমেন্ট ধাপ দেখেছে` },
              { label: 'TrxID জমা', v: funnel.today.trxidSubmit, sub: `${funnel.today.paid}টি পেমেন্ট সম্পন্ন` },
              { label: 'পেমেন্ট সম্পন্ন', v: funnel.today.paid, sub: `৭ দিনে ${funnel.last7.paid}টি` },
            ].map((c) => (
              <div key={c.label} className="rounded-2xl bg-slate-50 border border-slate-100 p-4 text-slate-900">
                <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-1">{c.label}</p>
                <p className="text-3xl font-black text-slate-950 tracking-tighter">{c.v}</p>
                <p className="text-[10px] font-bold text-slate-600 mt-1">{c.sub}</p>
              </div>
            ))}
          </div>
          <p className="text-[10px] font-semibold text-slate-500 mt-3 leading-relaxed">
            আজকের হিসাব · শেষ ৭ দিন: ভিজিটর {funnel.last7.visitors} · ফর্ম জমা {funnel.last7.formSubmitted} ·
            পেমেন্ট ধাপ {funnel.last7.payStepSeen} · পেমেন্ট সম্পন্ন {funnel.last7.paid}।
            “ভিজিটর” সার্ভারের হিট (বট ও মেইল-স্ক্যানার সহ) — প্রকৃত মানুষ নয়।
          </p>
        </div>
      )}

      {/* ফর্ম দিয়েছে — টাকা দেয়নি: এক-ক্লিক হোয়াটসঅ্যাপ ফলো-আপ */}
      {unpaid && unpaid.count > 0 && (
        <div className="mb-8 md:mb-12 bg-white rounded-[2rem] border border-rose-200 shadow-sm overflow-hidden text-slate-900">
          <button
            onClick={() => setShowUnpaid(!showUnpaid)}
            className="w-full p-5 md:p-6 border-b border-rose-100 bg-rose-50 flex items-center justify-between gap-3 text-left"
          >
            <span className="flex items-center gap-3">
              <AlertCircle className="w-5 h-5 text-rose-600" />
              <span className="text-sm font-black uppercase tracking-widest text-rose-800">
                ফর্ম দিয়েছে — টাকা দেয়নি ({unpaid.count})
              </span>
            </span>
            <ChevronRight className={`w-5 h-5 text-rose-500 transition-transform ${showUnpaid ? 'rotate-90' : ''}`} />
          </button>
          {showUnpaid && (
            <div className="divide-y divide-slate-100">
              {unpaid.docs.map((d: any) => (
                <div key={d.id} className="p-5 md:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 flex-1">
                    <div>
                      <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-1">ডকুমেন্ট</p>
                      <p className="text-xs font-bold text-slate-900 break-all">{d.id}</p>
                    </div>
                    <div>
                      <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-1">ফোন</p>
                      <p className="text-xs font-black text-slate-900 font-mono">{d.phone || '—'}{d.guest ? '' : ' (রেজিস্টার্ড)'}</p>
                    </div>
                    <div>
                      <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-1">দেশ</p>
                      <p className="text-xs font-bold text-slate-900">{d.country}{d.visaType ? ` · ${d.visaType}` : ''}</p>
                    </div>
                    <div>
                      <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-1">দাম</p>
                      <p className="text-xs font-bold text-slate-900">৳{d.amount || 0}</p>
                    </div>
                    <div>
                      <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-1">তারিখ</p>
                      <p className="text-xs font-bold text-slate-900">{new Date(d.createdAt).toLocaleString('bn-BD')}</p>
                    </div>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    {d.waLink ? (
                      <a
                        href={d.waLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-5 py-3 rounded-xl bg-green-600 text-white text-xs font-black hover:bg-green-700 transition-all flex items-center gap-2"
                      >
                        <MessageSquare className="w-4 h-4" /> হোয়াটসঅ্যাপে বলুন
                      </a>
                    ) : (
                      <span className="px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-[10px] font-bold text-slate-500">
                        নম্বর নেই
                      </span>
                    )}
                    <button
                      onClick={() => setSelectedDocId(d.id)}
                      className="px-4 py-3 rounded-xl bg-white border border-slate-200 text-xs font-black text-slate-700 hover:bg-slate-50 transition-all"
                    >
                      কেস দেখুন
                    </button>
                  </div>
                </div>
              ))}
              <p className="p-4 text-[10px] font-semibold text-slate-500">
                এই তালিকাটি docs টেবিলের আসল অবস্থা — payment_status = UNPAID (শেষ {unpaid.count}টি)।
              </p>
            </div>
          )}
        </div>
      )}

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-8 mb-8 md:mb-16">
        <div className="bg-white p-6 md:p-10 rounded-[2rem] md:rounded-[2.5rem] shadow-sm border border-slate-50 hover:border-blue-100 transition-all group text-slate-900">
          <div className="flex justify-between items-start mb-6 md:mb-8">
            <div className="p-3 bg-blue-50 text-blue-600 rounded-xl group-hover:scale-110 transition-transform"><Users className="w-5 h-5" /></div>
            <span className="text-[10px] font-bold text-slate-700 uppercase tracking-widest">Case Load</span>
          </div>
          <p className="text-4xl md:text-5xl font-bold text-slate-950 tracking-tighter mb-2">{stats.total}</p>
          <span className="text-[10px] font-bold text-blue-500 bg-blue-50 px-3 py-1 rounded-full uppercase">+{stats.today} Today</span>
        </div>
        <div className="bg-white p-6 md:p-10 rounded-[2rem] md:rounded-[2.5rem] shadow-sm border border-slate-50 hover:border-indigo-100 transition-all group text-slate-900">
          <div className="flex justify-between items-start mb-6 md:mb-8">
            <div className="p-3 bg-indigo-50 text-indigo-600 rounded-xl group-hover:scale-110 transition-transform"><DollarSign className="w-5 h-5" /></div>
            <span className="text-[10px] font-bold text-slate-700 uppercase tracking-widest">Revenue</span>
          </div>
          <p className="text-4xl md:text-5xl font-bold text-slate-950 tracking-tighter mb-2">{stats.revenue.toLocaleString()} <span className="text-xl md:text-2xl font-medium">৳</span></p>
          <span className="text-[10px] font-bold text-slate-600 uppercase tracking-widest">Settle Value</span>
        </div>
        <div className="bg-white p-6 md:p-10 rounded-[2rem] md:rounded-[2.5rem] shadow-sm border border-slate-50 hover:border-red-100 transition-all group text-slate-900">
          <div className="flex justify-between items-start mb-6 md:mb-8">
            <div className="p-3 bg-red-50 text-red-500 rounded-xl group-hover:scale-110 transition-transform"><Zap className="w-5 h-5 animate-pulse" /></div>
            <span className="text-[10px] font-bold text-slate-700 uppercase tracking-widest">Active Express</span>
          </div>
          <p className="text-4xl md:text-5xl font-bold text-red-600 tracking-tighter mb-2">{stats.pendingPriority}</p>
          <span className="text-[10px] font-bold text-red-400/60 uppercase tracking-widest">Active Express</span>
        </div>
        <div className="bg-slate-900 p-6 md:p-10 rounded-[2rem] md:rounded-[2.5rem] text-white shadow-sm flex flex-col justify-between group overflow-hidden relative">
          <div className="absolute -right-4 -top-4 w-24 h-24 bg-white/5 rounded-full blur-2xl group-hover:bg-white/10 transition-all"></div>
          <div className="flex justify-between items-start mb-6 md:mb-8 opacity-70">
            <ShieldCheck className="w-5 h-5" />
            <span className="text-[10px] font-bold uppercase tracking-widest">AI Status</span>
          </div>
          <div>
            <p className="text-xl md:text-2xl font-bold italic tracking-tight">System Operational</p>
            <div className="flex items-center gap-2 mt-3">
               <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></div>
               <span className="text-[9px] font-bold text-white/70 uppercase">Uptime 99.9%</span>
            </div>
          </div>
        </div>
      </div>

      {/* Control Tabs Overlay */}
      <div className="flex flex-wrap gap-2 md:gap-4 mb-8">
         <button onClick={() => { setShowNotifPanel(!showNotifPanel); setShowEmailLogs(false); }} className={`flex-1 md:flex-none px-6 py-2.5 rounded-xl md:rounded-[1.5rem] text-[10px] font-bold uppercase tracking-widest transition-all flex items-center justify-center gap-3 border ${showNotifPanel ? 'bg-amber-500 text-white border-amber-500 shadow-lg' : 'bg-white text-slate-600 border-slate-100 hover:bg-slate-50'}`}>
           <Bell className="w-4 h-4" /> এলার্ট {unreadCount > 0 && `(${unreadCount})`}
         </button>
         <button onClick={() => { setShowEmailLogs(!showEmailLogs); setShowNotifPanel(false); }} className={`flex-1 md:flex-none px-6 py-2.5 rounded-xl md:rounded-[1.5rem] text-[10px] font-bold uppercase tracking-widest transition-all flex items-center justify-center gap-3 border ${showEmailLogs ? 'bg-blue-600 text-white border-blue-600 shadow-lg' : 'bg-white text-slate-600 border-slate-100 hover:bg-slate-50'}`}>
           <Send className="w-4 h-4" /> মেইল লগ
         </button>
      </div>

      {/* Notification and Log Panels */}
      {(showNotifPanel || showEmailLogs) && (
        <div className="mb-8 bg-white rounded-[2rem] p-6 md:p-10 border border-slate-100 shadow-xl animate-in slide-in-from-top-4 duration-300 text-slate-900">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-sm font-bold uppercase tracking-widest text-slate-900">{showNotifPanel ? 'System Alerts' : 'Email Log'}</h3>
            <div className="flex gap-4">
              {showNotifPanel && (
                <>
                  <button onClick={markAllAsRead} className="text-[10px] font-bold text-blue-500 hover:underline">Mark all read</button>
                  <button onClick={clearNotifications} className="text-[10px] font-bold text-red-500 hover:underline">Clear</button>
                </>
              )}
              <button onClick={() => { setShowNotifPanel(false); setShowEmailLogs(false); }} className="p-1 hover:bg-slate-100 rounded">✕</button>
            </div>
          </div>
          <div className="max-h-60 md:max-h-80 overflow-y-auto custom-scrollbar pr-2 space-y-3">
             {showNotifPanel ? (
               adminNotifications.length === 0 ? <p className="text-center py-8 text-slate-600 text-xs italic">No new alerts</p> :
               adminNotifications.map(n => (
                 <div key={n.id} className={`p-4 rounded-xl border flex flex-col md:flex-row justify-between items-start md:items-center gap-3 ${n.isRead ? 'bg-white border-slate-50 opacity-60 text-slate-900' : 'bg-amber-50 border-amber-100 shadow-sm text-slate-900'}`}>
                   <div className="flex gap-3">
                     <div className={`w-1.5 h-1.5 mt-1.5 rounded-full shrink-0 ${n.isRead ? 'bg-slate-300' : 'bg-amber-500 animate-pulse'}`}></div>
                     <div>
                       <p className="text-xs font-bold text-slate-900 leading-tight">{n.message}</p>
                       <p className="text-[9px] text-slate-600 mt-1 uppercase font-bold">{new Date(n.timestamp).toLocaleTimeString()}</p>
                     </div>
                   </div>
                  <div className="flex flex-col sm:flex-row gap-2 w-full md:w-auto shrink-0">
                    {n.invoiceData?.waLink && (
                      <a
                        href={n.invoiceData.waLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[10px] font-black text-white bg-green-600 hover:bg-green-700 px-3 py-1.5 rounded-lg flex items-center justify-center gap-1.5 transition-all"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        হোয়াটসঅ্যাপ {n.invoiceData?.phone ? `· ${n.invoiceData.phone}` : ''}
                      </a>
                    )}
                    {n.docId && <button onClick={() => { setSelectedDocId(n.docId!); setShowNotifPanel(false); }} className="text-[10px] font-bold text-amber-600 bg-white px-3 py-1.5 rounded-lg border border-amber-100 hover:bg-amber-500 hover:text-white transition-all w-full md:w-auto">View Case</button>}
                  </div>
                 </div>
               ))
             ) : (
               notifications.length === 0 ? <p className="text-center py-8 text-slate-600 text-xs italic">No mail logs found</p> :
               notifications.map(n => (
                 <div key={n.id} className="p-4 rounded-xl bg-slate-50 border border-slate-100 flex flex-col md:flex-row justify-between items-start md:items-center gap-3 text-slate-900">
                    <div className="flex gap-3">
                      <div className="p-2 bg-blue-50 text-blue-500 rounded-lg"><Mail className="w-4 h-4" /></div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">[{n.type}] To: {n.targetRole}</p>
                        <p className="text-[10px] text-slate-700 italic mt-1 leading-relaxed">"{n.message}"</p>
                      </div>
                    </div>
                    <span className="text-[9px] font-bold text-slate-600 uppercase tracking-widest shrink-0 w-full md:w-auto text-right">{new Date(n.timestamp).toLocaleString()}</span>
                 </div>
               ))
             )}
          </div>
        </div>
      )}

      {/* Settings Modal (Password Change) */}
      {showSettingsModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-[200] flex items-center justify-center p-4">
          <div className="bg-white rounded-[2.5rem] w-full max-w-md shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 text-slate-900">
            <div className="bg-slate-900 p-6 text-white flex justify-between items-center">
              <h2 className="text-lg font-bold flex items-center gap-3"><SettingsIcon className="w-5 h-5 text-amber-500" /> অ্যাকাউন্ট সেটিংস</h2>
              <button onClick={() => setShowSettingsModal(false)} className="text-slate-600 hover:text-white p-2">✕</button>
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

      {/* Primary Section Switcher (Case Registry vs User Directory) */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 mb-8">
        <div className="bg-slate-100 p-1.5 rounded-2xl flex items-center gap-2 w-full sm:w-auto text-slate-900">
          <button
            onClick={() => setActiveTab('CASES')}
            className={`flex-1 sm:flex-none px-6 py-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2.5 ${
              activeTab === 'CASES' 
                ? 'bg-white text-slate-900 shadow-md' 
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Database className="w-4 h-4 text-blue-600" />
            কেস রেজিস্ট্রি ({submissions.length})
          </button>
          <button
            onClick={() => setActiveTab('USERS')}
            className={`flex-1 sm:flex-none px-6 py-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2.5 ${
              activeTab === 'USERS' 
                ? 'bg-white text-slate-900 shadow-md' 
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Users className="w-4 h-4 text-amber-600" />
            ব্যবহারকারী তালিকা ({users.length})
          </button>
          <button
            onClick={() => setActiveTab('AFFILIATES')}
            className={`flex-1 sm:flex-none px-6 py-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2.5 ${
              activeTab === 'AFFILIATES'
                ? 'bg-white text-slate-900 shadow-md'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Share2 className="w-4 h-4 text-emerald-600" />
            এফিলিয়েট
          </button>
          <button
            onClick={() => setActiveTab('SETTINGS')}
            className={`flex-1 sm:flex-none px-6 py-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2.5 ${
              activeTab === 'SETTINGS'
                ? 'bg-white text-slate-900 shadow-md'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <SettingsIcon className="w-4 h-4 text-amber-600" />
            সেটিংস
          </button>
        </div>
      </div>

      {/* Main Registry */}
      {activeTab === 'CASES' && (
      <div className="bg-white rounded-[2rem] md:rounded-[3rem] shadow-sm border border-slate-50 overflow-hidden animate-in fade-in duration-200 text-slate-900">
        <div className="p-6 md:p-10 border-b border-slate-50 bg-slate-50/50 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 text-slate-900">
          <div className="flex items-center gap-4">
            <Database className="w-5 h-5 text-slate-600" />
            <h3 className="text-sm font-bold uppercase tracking-[0.2em] text-slate-700 whitespace-nowrap">Case Registry</h3>
          </div>
          
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 w-full lg:w-auto">
             {/* Country Filter Dropdown */}
             <div className="relative group min-w-[200px]">
                <Filter className={`absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 transition-colors ${filterCountry ? 'text-blue-500' : 'text-slate-600'}`} />
                <select 
                  className={`w-full bg-white border rounded-xl pl-10 pr-10 py-3 text-xs font-bold outline-none transition-all appearance-none text-slate-700 shadow-sm ${filterCountry ? 'border-blue-500 ring-4 ring-blue-500/5' : 'border-slate-200 focus:border-blue-400'}`}
                  value={filterCountry}
                  onChange={(e) => setFilterCountry(e.target.value)}
                >
                  <option value="">সকল দেশ (All Countries)</option>
                  {COUNTRIES.map(c => <option key={c.nameEn} value={c.nameBn}>{c.flag} {c.nameBn}</option>)}
                </select>
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-slate-600">
                  <ChevronRight className="w-4 h-4 rotate-90" />
                </div>
             </div>

             {/* Search Input */}
             <div className="relative w-full sm:w-auto">
                <Search className={`absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 transition-colors ${searchTerm ? 'text-blue-500' : 'text-slate-300'}`} />
                <input 
                  type="text" 
                  placeholder="ID, Agency or Location..." 
                  className={`w-full sm:w-64 bg-white border rounded-xl px-12 py-3 text-xs font-bold outline-none transition-all shadow-sm ${searchTerm ? 'border-blue-500 ring-4 ring-blue-500/5' : 'border-slate-200 focus:border-blue-400'} text-slate-900 placeholder:text-slate-400`} 
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
             </div>

             {/* Clear All Button - Only shows when filtering is active */}
             {isFilterActive && (
               <button 
                 onClick={clearAllFilters}
                 className="flex items-center justify-center gap-2 px-4 py-3 bg-red-50 text-red-600 rounded-xl text-xs font-black uppercase tracking-widest hover:bg-red-100 transition-all active:scale-95"
                 title="Clear all filters"
               >
                 <RotateCcw className="w-4 h-4" />
                 রিসেট
               </button>
             )}
             
             {/* Result Counter */}
             <div className="hidden sm:flex px-4 py-3 bg-slate-900 text-white rounded-xl text-[10px] font-black uppercase tracking-widest items-center gap-2">
               <span className="text-blue-400">{filteredSubmissions.length}</span> Results
             </div>
          </div>
        </div>

        {/* Desktop View Table */}
        <div className="hidden lg:block overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-white border-b border-slate-50 text-[10px] font-bold text-slate-600 uppercase tracking-widest">
                <th className="px-10 py-6">ID / Document</th>
                <th className="px-10 py-6">Nation / Type</th>
                <th className="px-10 py-6">Tier</th>
                <th className="px-10 py-6">Financial</th>
                <th className="px-10 py-6">Phase</th>
                <th className="px-10 py-6 text-right">Command</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {filteredSubmissions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-10 py-32 text-center text-slate-600">
                    <div className="flex flex-col items-center gap-4">
                      <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center text-slate-900">
                        <Search className="w-8 h-8 opacity-20" />
                      </div>
                      <p className="text-sm font-bold uppercase tracking-widest opacity-40">এই ফিল্টারে কোনো আবেদন পাওয়া যায়নি</p>
                      {isFilterActive && (
                        <button onClick={clearAllFilters} className="text-xs text-blue-500 font-black hover:underline">সকল আবেদন দেখুন</button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                filteredSubmissions.map((doc) => {
                  const docReport = reports.find(r => r.docId === doc.id);
                  const isThisDocAuditing = activeAuditingIds.has(doc.id);
                  return (
                    <tr key={doc.id} className="hover:bg-slate-50/50 transition-all duration-300 group">
                      <td className="px-10 py-8">
                        <div className="flex items-center gap-5">
                          <div className="w-12 h-12 bg-white rounded-xl border border-slate-100 p-1 shrink-0 group-hover:scale-105 transition-transform text-slate-900">
                            {doc.fileUrl ? (
                              <img src={doc.fileUrl} className="w-full h-full object-cover rounded-lg" alt="Asset" />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center bg-slate-50 rounded-lg text-slate-900"><ImageIcon className="w-5 h-5 text-slate-200" /></div>
                            )}
                          </div>
                          <div>
                            <p className="font-bold text-slate-950 uppercase text-xs mb-1">#{doc.id}</p>
                            <p className="text-[9px] font-bold text-slate-600 uppercase tracking-widest">{new Date(doc.createdAt).toLocaleDateString()}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-10 py-8">
                        <p className="font-bold text-slate-900 text-xs mb-1">{doc.country}</p>
                        <p className="text-[9px] font-bold text-slate-600 uppercase tracking-widest">{doc.visaType}</p>
                      </td>
                      <td className="px-10 py-8">
                        <span className={`text-[9px] font-bold uppercase tracking-widest px-3 py-1 rounded-full border ${
                          doc.packageType === PackageType.EMBASSY ? 'bg-slate-900 text-white border-slate-950' :
                          doc.packageType === PackageType.EXPRESS ? 'bg-amber-50 text-amber-600 border-amber-100' : 'bg-white text-slate-600 border-slate-200'
                        }`}>
                          {BENGALI_STRINGS.packages[doc.packageType].name}
                        </span>
                      </td>
                      <td className="px-10 py-8">
                        <div className="flex items-center gap-3">
                          {getPaymentBadge(doc.paymentStatus)}
                          {(doc.paymentStatus === PaymentStatus.PENDING || doc.paymentStatus === PaymentStatus.PENDING_VERIFICATION) && (
                            <button 
                              onClick={() => { setIsTxidVerified(false); setConfirmPaymentDocId(doc.id); }} 
                              className="px-3 py-1 bg-blue-600 text-white rounded-lg text-[10px] font-bold hover:bg-blue-700 transition-colors shadow-sm"
                            >
                              Verify
                            </button>
                          )}
                          {doc.paymentStatus === PaymentStatus.PAID && (
                            <button 
                              onClick={() => setViewInvoiceDocId(doc.id)}
                              className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg transition-colors flex items-center gap-1 text-[10px] font-bold"
                              title="ইনভয়েস দেখুন"
                            >
                              <Receipt className="w-3.5 h-3.5 text-slate-700" />
                              <span>ইনভয়েস</span>
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="px-10 py-8">{getStatusBadge(doc.status)}</td>
                      <td className="px-10 py-8 text-right relative">
                        <div className="flex items-center justify-end gap-2">
                          <button 
                            onClick={() => setSelectedDocId(doc.id)} 
                            className="p-2 bg-slate-50 text-slate-600 hover:bg-slate-900 hover:text-white rounded-lg transition-all"
                            title="View Details"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          
                          <div className="relative">
                            <button 
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveMenuId(activeMenuId === doc.id ? null : doc.id);
                              }}
                              className={`p-2 rounded-lg transition-all ${activeMenuId === doc.id ? 'bg-slate-900 text-white' : 'bg-slate-50 text-slate-600 hover:bg-slate-100'}`}
                            >
                              <MoreVertical className="w-4 h-4" />
                            </button>
                            
                            {activeMenuId === doc.id && (
                              <div ref={menuRef} className="absolute right-0 top-full mt-2 w-56 bg-white rounded-2xl shadow-2xl border border-slate-100 z-[60] overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200 text-slate-900">
                                <div className="p-2 space-y-1">
                                  <div className="px-3 py-2 text-[9px] font-black text-slate-600 uppercase tracking-widest border-b border-slate-50 mb-1">Quick Actions</div>
                                  
                                  <button 
                                    onClick={() => { setActiveMenuId(null); setSelectedDocId(doc.id); }}
                                    className="w-full flex items-center gap-3 px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 rounded-xl transition-colors"
                                  >
                                    <Eye className="w-4 h-4 text-slate-600" /> View Details
                                  </button>

                                  {doc.paymentStatus === PaymentStatus.PAID && (
                                    <>
                                      <button 
                                        onClick={() => { setActiveMenuId(null); setViewInvoiceDocId(doc.id); }}
                                        className="w-full flex items-center gap-3 px-3 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50 rounded-xl transition-colors"
                                      >
                                        <Receipt className="w-4 h-4 text-amber-600" /> ইনভয়েস দেখুন
                                      </button>
                                      <button 
                                        onClick={() => { setActiveMenuId(null); handleSendInvoiceEmail(doc); }}
                                        className="w-full flex items-center gap-3 px-3 py-2.5 text-xs font-bold text-blue-600 hover:bg-blue-50 rounded-xl transition-colors"
                                      >
                                        <Mail className="w-4 h-4" /> ইনভয়েস ইমেইল পাঠান
                                      </button>
                                    </>
                                  )}

                                  {doc.fileUrl && !docReport && (
                                    <button 
                                      onClick={() => { setActiveMenuId(null); handleRunAI(doc); }}
                                      disabled={isThisDocAuditing}
                                      className="w-full flex items-center gap-3 px-3 py-2.5 text-xs font-bold text-blue-600 hover:bg-blue-50 rounded-xl transition-colors disabled:opacity-50"
                                    >
                                      {isThisDocAuditing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                                      Generate AI Report
                                    </button>
                                  )}

                                  {(doc.paymentStatus === PaymentStatus.PENDING || doc.paymentStatus === PaymentStatus.PENDING_VERIFICATION) && (
                                    <button 
                                      onClick={() => { setActiveMenuId(null); setIsTxidVerified(false); setConfirmPaymentDocId(doc.id); }}
                                      className="w-full flex items-center gap-3 px-3 py-2.5 text-xs font-bold text-amber-600 hover:bg-amber-50 rounded-xl transition-colors"
                                    >
                                      <CreditCard className="w-4 h-4" /> Verify Payment
                                    </button>
                                  )}

                                  {doc.paymentStatus === PaymentStatus.UNPAID && (
                                    <button 
                                      onClick={() => { setActiveMenuId(null); handleSendReminder(doc); }}
                                      className="w-full flex items-center gap-3 px-3 py-2.5 text-xs font-bold text-red-600 hover:bg-red-50 rounded-xl transition-colors"
                                    >
                                      <Bell className="w-4 h-4" /> Send Reminder
                                    </button>
                                  )}

                                  {doc.fileUrl && (
                                    <button 
                                      onClick={() => { setActiveMenuId(null); handleDownloadDoc(doc); }}
                                      className="w-full flex items-center gap-3 px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 rounded-xl transition-colors"
                                    >
                                      <DownloadCloud className="w-4 h-4 text-slate-600" /> Download Document
                                    </button>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile View Cards */}
        <div className="lg:hidden p-4 md:p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredSubmissions.length === 0 ? (
             <div className="col-span-full py-24 text-center text-slate-600">
                <p className="text-sm font-bold uppercase tracking-widest opacity-40">কোনো আবেদন পাওয়া যায়নি</p>
                {isFilterActive && (
                  <button onClick={clearAllFilters} className="text-xs text-blue-500 font-black mt-4 underline">রিসেট করুন</button>
                )}
             </div>
          ) : (
            filteredSubmissions.map((doc) => {
              const docReport = reports.find(r => r.docId === doc.id);
              const isThisDocAuditing = activeAuditingIds.has(doc.id);
              return (
                <div key={doc.id} className="bg-slate-50/50 p-5 rounded-2xl border border-slate-100 space-y-5 text-slate-900">
                  <div className="flex justify-between items-start">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-white rounded-xl border border-slate-100 p-1 shrink-0 text-slate-900">
                        {doc.fileUrl ? <img src={doc.fileUrl} className="w-full h-full object-cover rounded-lg" alt="Asset" /> : <div className="w-full h-full flex items-center justify-center bg-slate-50 rounded-lg text-slate-900"><ImageIcon className="w-5 h-5 text-slate-200" /></div>}
                      </div>
                      <div>
                         <p className="font-bold text-slate-900 text-xs">#{doc.id}</p>
                         <p className="text-[9px] font-bold text-slate-600 uppercase tracking-widest">{doc.country}</p>
                      </div>
                    </div>
                    {getStatusBadge(doc.status)}
                  </div>
                  
                  <div className="grid grid-cols-2 gap-4 border-t border-slate-100 pt-4">
                    <div>
                      <p className="text-[9px] font-bold text-slate-600 uppercase tracking-widest mb-1">Tier</p>
                      <p className="text-[10px] font-bold text-slate-700">{BENGALI_STRINGS.packages[doc.packageType].name}</p>
                    </div>
                    <div>
                      <p className="text-[9px] font-bold text-slate-600 uppercase tracking-widest mb-1">Payment</p>
                      <div className="flex items-center gap-2">
                        {getPaymentBadge(doc.paymentStatus)}
                        {(doc.paymentStatus === PaymentStatus.PENDING || doc.paymentStatus === PaymentStatus.PENDING_VERIFICATION) && (
                          <button onClick={() => { setIsTxidVerified(false); setConfirmPaymentDocId(doc.id); }} className="p-1 bg-blue-50 text-blue-600 rounded"><CreditCard className="w-3 h-3" /></button>
                        )}
                        {doc.paymentStatus === PaymentStatus.PAID && (
                          <button onClick={() => setViewInvoiceDocId(doc.id)} className="p-1 bg-slate-200 text-slate-800 rounded text-[9px] font-bold flex items-center gap-1">
                            <Receipt className="w-3 h-3" /> ইনভয়েস
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-2 border-t border-slate-100 pt-4">
                     {doc.paymentStatus === PaymentStatus.PAID && (
                        <button onClick={() => handleSendInvoiceEmail(doc)} className="flex-1 bg-slate-100 text-slate-800 py-2.5 rounded-xl font-bold text-[10px] uppercase flex items-center justify-center gap-1.5">
                          <Mail className="w-3.5 h-3.5" /> মেইল ইনভয়েস
                        </button>
                     )}
                     {doc.paymentStatus === PaymentStatus.UNPAID && (
                        <button onClick={() => handleSendReminder(doc)} className="flex-1 bg-red-600 text-white py-2.5 rounded-xl font-bold text-[10px] uppercase flex items-center justify-center gap-2">
                          <Bell className="w-3.5 h-3.5" /> Reminder
                        </button>
                     )}
                     {doc.fileUrl && !docReport && (
                        <button onClick={() => handleRunAI(doc)} disabled={isThisDocAuditing} className="flex-1 bg-blue-600 text-white py-2.5 rounded-xl font-bold text-[10px] uppercase flex items-center justify-center gap-2">
                          {isThisDocAuditing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                          AI Audit
                        </button>
                     )}
                     <button onClick={() => setSelectedDocId(doc.id)} className="flex-1 bg-slate-900 text-white py-2.5 rounded-xl font-bold text-[10px] uppercase flex items-center justify-center gap-2">
                       <Eye className="w-3.5 h-3.5" /> View Detailed
                     </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
      )}

      {/* এফিলিয়েট প্রোগ্রাম — তালিকা, কমিশনের হার, অনুমোদন ও পরিশোধ */}
      {activeTab === 'AFFILIATES' && (
        <AffiliateAdmin triggerToast={triggerToast} />
      )}

      {/* Settings View */}
      {activeTab === 'SETTINGS' && (
        <AdminSettings triggerToast={triggerToast} />
      )}

      {/* User Directory View */}
      {activeTab === 'USERS' && (
        <div className="bg-white rounded-[2rem] md:rounded-[3rem] shadow-sm border border-slate-50 overflow-hidden animate-in fade-in duration-200 text-slate-900">
          {/* User Directory Header */}
          <div className="p-6 md:p-10 border-b border-slate-50 bg-slate-50/50 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 text-slate-900">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-amber-500 text-slate-900 rounded-2xl">
                <Users className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-black text-slate-900 tracking-tight">ব্যবহারকারী পরিচালনা (User Management)</h3>
                <p className="text-xs text-slate-600 font-medium">নিবন্ধিত সকল ব্যবহারকারীর ভূমিকা ও স্ট্যাটাস নিয়ন্ত্রণ করুন</p>
              </div>
            </div>
            
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 w-full lg:w-auto">
              {/* Role Filter */}
              <div className="relative group min-w-[150px]">
                <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <select 
                  className="w-full bg-white border border-slate-200 rounded-xl pl-9 pr-8 py-3 text-xs font-bold outline-none text-slate-700 focus:border-amber-500 transition-all appearance-none"
                  value={userRoleFilter}
                  onChange={(e) => setUserRoleFilter(e.target.value as any)}
                >
                  <option value="ALL">সকল রোল (All Roles)</option>
                  <option value={UserRole.ADMIN}>অ্যাডমিন (Admin)</option>
                  <option value={UserRole.USER}>ব্যবহারকারী (User)</option>
                </select>
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-slate-600">
                  <ChevronRight className="w-4 h-4 rotate-90" />
                </div>
              </div>

              {/* Status Filter */}
              <div className="relative group min-w-[150px]">
                <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <select 
                  className="w-full bg-white border border-slate-200 rounded-xl pl-9 pr-8 py-3 text-xs font-bold outline-none text-slate-700 focus:border-amber-500 transition-all appearance-none"
                  value={userStatusFilter}
                  onChange={(e) => setUserStatusFilter(e.target.value as any)}
                >
                  <option value="ALL">সকল স্ট্যাটাস (All Status)</option>
                  <option value={UserStatus.ACTIVE}>সক্রিয় (Active)</option>
                  <option value={UserStatus.SUSPENDED}>স্থগিত (Suspended)</option>
                </select>
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-slate-600">
                  <ChevronRight className="w-4 h-4 rotate-90" />
                </div>
              </div>

              {/* User Search Input */}
              <div className="relative w-full sm:w-auto">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input 
                  type="text" 
                  placeholder="ইমেইল বা আইডি খুঁজুন..." 
                  className="w-full sm:w-64 bg-white border border-slate-200 rounded-xl pl-11 pr-4 py-3 text-xs font-bold outline-none text-slate-800 focus:border-amber-500 transition-all"
                  value={userSearchTerm}
                  onChange={(e) => setUserSearchTerm(e.target.value)}
                />
              </div>

              {/* User Count Badge */}
              <div className="hidden sm:flex px-4 py-3 bg-slate-900 text-white rounded-xl text-[10px] font-black uppercase tracking-widest items-center gap-2">
                <span className="text-amber-400">{filteredUsers.length}</span> Users
              </div>
            </div>
          </div>

          {/* User Quick Metrics Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-6 md:p-8 bg-slate-50 border-b border-slate-100 text-slate-900">
            <div className="bg-white p-4 rounded-2xl border border-slate-100 text-slate-900">
              <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">মোট ইউজার</p>
              <p className="text-2xl font-black text-slate-900 mt-1">{users.length}</p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-slate-100 text-slate-900">
              <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">সক্রিয় ইউজার</p>
              <p className="text-2xl font-black text-green-600 mt-1">
                {users.filter(u => u.status === UserStatus.ACTIVE).length}
              </p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-slate-100 text-slate-900">
              <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">অ্যাডমিন সংখ্যা</p>
              <p className="text-2xl font-black text-amber-600 mt-1">
                {users.filter(u => u.role === UserRole.ADMIN).length}
              </p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-slate-100 text-slate-900">
              <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">স্থগিত ইউজার</p>
              <p className="text-2xl font-black text-red-500 mt-1">
                {users.filter(u => u.status === UserStatus.SUSPENDED).length}
              </p>
            </div>
          </div>

          {/* User List Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-white border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase tracking-widest">
                  <th className="px-8 py-5">ব্যবহারকারী (User Details)</th>
                  <th className="px-8 py-5">বর্তমান রোল (Role)</th>
                  <th className="px-8 py-5">অ্যাকাউন্ট স্ট্যাটাস (Status)</th>
                  <th className="px-8 py-5">নিবন্ধন তারিখ</th>
                  <th className="px-8 py-5">মোট আবেদন</th>
                  <th className="px-8 py-5 text-right">কন্ট্রোল অ্যাকশন (Manage)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-8 py-20 text-center text-slate-500">
                      <Users className="w-12 h-12 mx-auto text-slate-300 mb-3" />
                      <p className="font-bold">কোনো ব্যবহারকারী পাওয়া যায়নি।</p>
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((targetUser) => {
                    const userSubmissions = submissions.filter(s => s.userId === targetUser.id);
                    const isCurrentUser = targetUser.email === currentUserEmail;
                    return (
                      <tr key={targetUser.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="px-8 py-6">
                          <div className="flex items-center gap-4">
                            <div className="w-10 h-10 rounded-full bg-slate-900 text-white font-black flex items-center justify-center text-sm uppercase shrink-0">
                              {targetUser.email.charAt(0)}
                            </div>
                            <div>
                              <p className="font-black text-slate-900 text-sm flex items-center gap-2">
                                {targetUser.email}
                                {isCurrentUser && (
                                  <span className="text-[9px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full font-bold">
                                    আপনি (You)
                                  </span>
                                )}
                              </p>
                              <p className="text-[10px] font-mono text-slate-500 mt-0.5">UID: #{targetUser.id}</p>
                            </div>
                          </div>
                        </td>

                        {/* Role Column */}
                        <td className="px-8 py-6">
                          <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${
                            targetUser.role === UserRole.ADMIN 
                              ? 'bg-amber-50 text-amber-700 border border-amber-200' 
                              : 'bg-blue-50 text-blue-700 border border-blue-200'
                          }`}>
                            {targetUser.role === UserRole.ADMIN ? (
                              <>
                                <Shield className="w-3 h-3 text-amber-600" /> অ্যাডমিন (ADMIN)
                              </>
                            ) : (
                              <>
                                <UserIcon className="w-3 h-3 text-blue-600" /> ইউজার (USER)
                              </>
                            )}
                          </span>
                        </td>

                        {/* Status Column */}
                        <td className="px-8 py-6">
                          <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${
                            targetUser.status === UserStatus.ACTIVE 
                              ? 'bg-green-50 text-green-700 border border-green-200' 
                              : 'bg-red-50 text-red-700 border border-red-200'
                          }`}>
                            {targetUser.status === UserStatus.ACTIVE ? (
                              <>
                                <span className="w-2 h-2 rounded-full bg-green-500"></span> সক্রিয় (Active)
                              </>
                            ) : (
                              <>
                                <Ban className="w-3 h-3 text-red-500" /> স্থগিত (Suspended)
                              </>
                            )}
                          </span>
                        </td>

                        {/* Created At */}
                        <td className="px-8 py-6 text-slate-600 font-medium">
                          {targetUser.createdAt ? new Date(targetUser.createdAt).toLocaleDateString('bn-BD', {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric'
                          }) : '১৫ আগস্ট, ২০২৬'}
                        </td>

                        {/* Submissions count & Case Shortcut */}
                        <td className="px-8 py-6">
                          <button
                            onClick={() => {
                              setActiveTab('CASES');
                              setSearchTerm(targetUser.id);
                            }}
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 hover:text-blue-800 hover:underline"
                            title="এই ইউজারের আবেদনগুলো দেখুন"
                          >
                            <span>{userSubmissions.length} টি কেস</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </td>

                        {/* Actions Column */}
                        <td className="px-8 py-6 text-right">
                          <div className="flex items-center justify-end gap-2">
                            {/* Role Switch Button */}
                            <button
                              onClick={() => handleToggleUserRole(targetUser)}
                              disabled={isCurrentUser}
                              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 transition-all ${
                                isCurrentUser 
                                  ? 'opacity-40 cursor-not-allowed bg-slate-100 text-slate-400' 
                                  : targetUser.role === UserRole.ADMIN 
                                    ? 'bg-slate-100 hover:bg-slate-200 text-slate-700' 
                                    : 'bg-amber-50 hover:bg-amber-100 text-amber-800'
                              }`}
                              title={isCurrentUser ? 'নিজের রোল পরিবর্তন সম্ভব নয়' : 'রোল পরিবর্তন করুন'}
                            >
                              <Shield className="w-3.5 h-3.5" />
                              {targetUser.role === UserRole.ADMIN ? 'মেক ইউজার' : 'মেক অ্যাডমিন'}
                            </button>

                            {/* Status Switch Button */}
                            <button
                              onClick={() => handleToggleUserStatus(targetUser)}
                              disabled={isCurrentUser}
                              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 transition-all ${
                                isCurrentUser 
                                  ? 'opacity-40 cursor-not-allowed bg-slate-100 text-slate-400' 
                                  : targetUser.status === UserStatus.ACTIVE 
                                    ? 'bg-red-50 hover:bg-red-100 text-red-600' 
                                    : 'bg-green-50 hover:bg-green-100 text-green-700'
                              }`}
                              title={isCurrentUser ? 'নিজের অ্যাকাউন্ট সাসপেন্ড করা যাবে না' : 'স্ট্যাটাস পরিবর্তন করুন'}
                            >
                              {targetUser.status === UserStatus.ACTIVE ? (
                                <>
                                  <Ban className="w-3.5 h-3.5" /> সাসপেন্ড
                                </>
                              ) : (
                                <>
                                  <Check className="w-3.5 h-3.5" /> সক্রিয় করুন
                                </>
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* User List Mobile View */}
          <div className="md:hidden p-4 space-y-4">
            {filteredUsers.length === 0 ? (
              <div className="p-8 text-center text-slate-500 font-bold">কোনো ব্যবহারকারী পাওয়া যায়নি।</div>
            ) : (
              filteredUsers.map((targetUser) => {
                const userSubmissions = submissions.filter(s => s.userId === targetUser.id);
                const isCurrentUser = targetUser.email === currentUserEmail;
                return (
                  <div key={targetUser.id} className="bg-slate-50 p-5 rounded-2xl border border-slate-100 space-y-4 text-slate-900">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-slate-900 text-white font-black flex items-center justify-center text-sm uppercase">
                          {targetUser.email.charAt(0)}
                        </div>
                        <div>
                          <p className="font-bold text-slate-900 text-xs truncate max-w-[180px]">{targetUser.email}</p>
                          <p className="text-[10px] text-slate-500 font-mono">UID: #{targetUser.id}</p>
                        </div>
                      </div>
                      <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase ${
                        targetUser.status === UserStatus.ACTIVE ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'
                      }`}>
                        {targetUser.status === UserStatus.ACTIVE ? 'Active' : 'Suspended'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs bg-white p-3 rounded-xl border border-slate-100 text-slate-900">
                      <div>
                        <span className="text-slate-500 text-[10px] font-bold uppercase">রোল: </span>
                        <span className="font-black text-slate-900">{targetUser.role}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 text-[10px] font-bold uppercase">আবেদন: </span>
                        <span className="font-black text-blue-600">{userSubmissions.length} টি</span>
                      </div>
                    </div>

                    <div className="flex gap-2 pt-2 border-t border-slate-200">
                      <button
                        onClick={() => handleToggleUserRole(targetUser)}
                        disabled={isCurrentUser}
                        className="flex-1 bg-slate-200 text-slate-800 py-2 rounded-xl text-xs font-bold disabled:opacity-40"
                      >
                        {targetUser.role === UserRole.ADMIN ? 'Demote to User' : 'Promote to Admin'}
                      </button>
                      <button
                        onClick={() => handleToggleUserStatus(targetUser)}
                        disabled={isCurrentUser}
                        className={`flex-1 py-2 rounded-xl text-xs font-bold disabled:opacity-40 ${
                          targetUser.status === UserStatus.ACTIVE ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-800'
                        }`}
                      >
                        {targetUser.status === UserStatus.ACTIVE ? 'Suspend' : 'Activate'}
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Audit Dossier Modal */}
      {selectedDoc && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-6xl h-full md:h-[90vh] rounded-[2rem] md:rounded-[3rem] shadow-2xl flex flex-col overflow-hidden border border-white/20 text-slate-900">
            <div className="p-6 md:p-10 border-b border-slate-50 flex justify-between items-center bg-white shrink-0 text-slate-900">
              <div className="flex items-center gap-4">
                <div className="p-3 bg-blue-50 text-blue-600 rounded-2xl"><ShieldAlert className="w-6 h-6" /></div>
                <div>
                  <h2 className="text-xl md:text-2xl font-bold text-slate-950 tracking-tight">Case Dossier: {selectedDoc.id}</h2>
                  <p className="text-[10px] font-bold text-slate-600 uppercase tracking-widest mt-1">Institutional Audit Process</p>
                </div>
              </div>
              <button onClick={() => setSelectedDocId(null)} className="p-2 hover:bg-slate-50 rounded-full transition-colors">
                <X className="w-6 h-6 text-slate-600" />
              </button>
            </div>
            
            <div className="flex-1 overflow-y-auto p-6 md:p-12 custom-scrollbar bg-slate-50/20">
              <div className="grid grid-cols-1 lg:grid-cols-4 gap-8 md:gap-12 items-start">
                <div className="lg:col-span-1 space-y-8">
                   <div className="bg-white rounded-[2rem] p-4 shadow-sm border border-slate-100 overflow-hidden relative group aspect-[3/4] lg:aspect-auto lg:h-[400px] flex items-center justify-center text-slate-900">
                     {selectedDoc.fileUrl ? (
                       <>
                         <img src={selectedDoc.fileUrl} className="w-full h-full object-contain rounded-xl" alt="Asset" />
                         <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/10 backdrop-blur-[2px]">
                           <button onClick={() => setPreviewImageUrl(selectedDoc.fileUrl || null)} className="bg-white text-slate-900 px-6 py-2.5 rounded-full font-bold text-[10px] uppercase shadow-xl hover:scale-105 transition-all">Inspect Full</button>
                         </div>
                       </>
                     ) : <div className="text-slate-200 text-center"><FileText className="w-16 h-16 mx-auto mb-2 opacity-10" /><p className="text-[9px] font-bold uppercase">No Document</p></div>}
                   </div>
                   <div className="bg-white p-6 md:p-8 rounded-[2rem] border border-slate-100 shadow-sm space-y-6 text-slate-900">
                      <h4 className="text-[9px] font-bold text-slate-600 uppercase tracking-widest border-b border-slate-50 pb-4">Registry Info</h4>
                      <div className="space-y-4">
                        <div className="flex justify-between"><p className="text-[9px] font-bold text-slate-600 uppercase">Nation</p><p className="font-bold text-[11px] text-slate-900">{selectedDoc.country}</p></div>
                        <div className="flex justify-between"><p className="text-[9px] font-bold text-slate-600 uppercase">Visa Type</p><p className="font-bold text-[11px] text-slate-900">{selectedDoc.visaType}</p></div>
                        <div className="flex justify-between items-start gap-4"><p className="text-[9px] font-bold text-slate-600 uppercase">Agency</p><p className="font-bold text-[11px] text-slate-900 text-right leading-snug">{selectedDoc.agencyName || '-'}</p></div>
                        <div className="flex justify-between"><p className="text-[9px] font-bold text-slate-600 uppercase">Tier</p><p className="font-bold text-[11px] text-blue-600 uppercase">{selectedDoc.packageType}</p></div>
                      </div>
                   </div>
                </div>

                <div className="lg:col-span-3 space-y-8 md:space-y-12 pb-12">
                   <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                     <h3 className="text-[11px] font-bold text-slate-600 uppercase tracking-widest flex items-center gap-3"><Sparkles className="w-4 h-4 text-blue-500" /> AI Analysis Core</h3>
                     {!activeReport && (
                        <button onClick={() => handleRunAI(selectedDoc)} disabled={activeAuditingIds.has(selectedDoc.id)} className={`w-full sm:w-auto px-8 py-3.5 rounded-2xl text-[10px] font-bold uppercase tracking-widest shadow-xl transition-all ${activeAuditingIds.has(selectedDoc.id) ? 'bg-amber-100 text-amber-600 cursor-wait' : 'bg-blue-600 text-white hover:bg-blue-700 active:scale-95'}`}>
                          {activeAuditingIds.has(selectedDoc.id) ? 'Scanning System Assets...' : 'Initialize forensic audit'}
                        </button>
                     )}
                   </div>

                   {activeReport ? (
                     <div className="space-y-8 md:space-y-12 animate-in fade-in duration-500">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 md:gap-10">
                           <div className="bg-white p-8 md:p-10 rounded-[2.5rem] shadow-sm border border-slate-100 relative group overflow-hidden text-slate-900">
                              <p className="text-[10px] font-bold text-slate-600 uppercase tracking-widest mb-4">Verdict</p>
                              <div className={`text-4xl md:text-5xl font-bold tracking-tighter mb-4 ${
                                activeReport.status === AuthenticityLevel.GENUINE ? 'text-green-600' :
                                activeReport.status === AuthenticityLevel.SUSPICIOUS ? 'text-amber-600' : 'text-red-600'
                              }`}>
                                {activeReport.status}
                              </div>
                              <p className="text-[10px] text-slate-600 font-medium italic">Verification confidence based on visual pattern analysis.</p>
                           </div>
                           <div className="bg-slate-950 p-8 md:p-10 rounded-[2.5rem] shadow-sm text-white flex flex-col justify-center">
                              <p className="text-[10px] font-bold text-slate-600 uppercase tracking-widest mb-2">Authenticity Score</p>
                              <div className="flex items-baseline gap-2">
                                <span className="text-5xl md:text-6xl font-bold tracking-tighter text-blue-400">{activeReport.score}%</span>
                                <span className="text-xs font-bold text-slate-700">Reliability</span>
                              </div>
                              <div className="w-full bg-slate-800 h-1.5 mt-6 rounded-full overflow-hidden">
                                <div className="h-full bg-blue-500 transition-all duration-1000" style={{ width: `${activeReport.score}%` }}></div>
                              </div>
                           </div>
                        </div>

                        <div className="bg-white p-6 md:p-10 rounded-[2.5rem] shadow-sm border border-slate-100 space-y-10 text-slate-900">
                           <div className="space-y-6">
                             <h4 className="text-[10px] font-black text-slate-600 uppercase tracking-widest flex items-center gap-2"><AlertCircle className="w-4 h-4" /> Detected Anomalies</h4>
                             <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {activeReport.riskFactors.length === 0 ? (
                                  <div className="col-span-full p-6 bg-green-50 border border-green-100 rounded-2xl text-[11px] font-bold text-green-700 flex items-center gap-3"><CheckCircle2 className="w-4 h-4" /> No risk markers identified in this document.</div>
                                ) : (
                                  activeReport.riskFactors.map((r, i) => (
                                    <div key={i} className="flex gap-4 p-5 bg-slate-50 rounded-[1.5rem] text-[11px] font-bold text-slate-800 border border-slate-100 hover:bg-white hover:shadow-sm transition-all">
                                      <span className="text-red-500">•</span>
                                      <span className="leading-relaxed">{r}</span>
                                    </div>
                                  ))
                                )}
                             </div>
                           </div>

                           <div className="pt-10 border-t border-slate-50">
                             <h4 className="text-[10px] font-black text-slate-600 uppercase tracking-widest mb-4">Detailed Interpretation</h4>
                             <p className="text-sm md:text-base text-slate-700 font-medium leading-relaxed italic">"{activeReport.findings}"</p>
                           </div>
                        </div>

                        <div className="sticky bottom-0 bg-white p-6 border-t border-slate-50 flex flex-col sm:flex-row gap-4 text-slate-900">
                           <button onClick={() => { onUpdateDoc(selectedDoc.id, { status: AuditStatus.REJECTED }); setSelectedDocId(null); triggerToast("রিপোর্ট বাতিল করা হয়েছে।"); }} className="flex-1 bg-red-50 text-red-600 py-4 rounded-2xl font-bold text-xs uppercase tracking-widest hover:bg-red-600 hover:text-white transition-all">Reject & Flag</button>
                           <button onClick={() => handleApproveReport(selectedDoc.id)} className="flex-[2] bg-slate-900 text-white py-4 rounded-2xl font-bold text-xs uppercase tracking-widest shadow-xl hover:bg-slate-800 transition-all active:scale-95 flex items-center justify-center gap-3">
                             Approve & Publish Report
                             <ChevronRight className="w-4 h-4" />
                           </button>
                        </div>
                     </div>
                   ) : (
                     <div className="bg-slate-50/50 border-4 border-dashed border-slate-100 rounded-[3rem] py-32 text-center group text-slate-900">
                        {activeAuditingIds.has(selectedDoc.id) ? (
                          <div className="space-y-6">
                             <Loader2 className="w-12 h-12 text-blue-600 mx-auto animate-spin" />
                             <p className="text-blue-600 font-bold text-xs uppercase tracking-widest animate-pulse">Running Neural Inspection...</p>
                          </div>
                        ) : (
                          <div className="space-y-4">
                            <Sparkles className="w-10 h-10 text-slate-200 mx-auto group-hover:text-blue-300 transition-colors" />
                            <p className="text-slate-300 font-bold text-xs uppercase tracking-widest">Execute AI Analysis Sub-Routine</p>
                          </div>
                        )}
                     </div>
                   )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Payment Verification Modal with Mandatory Confirmation Step */}
      {confirmPaymentDocId && docToVerify && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[150] flex items-center justify-center p-4">
          <div className="bg-white rounded-[2rem] w-full max-w-md shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 text-slate-900">
            <div className="bg-slate-900 p-6 text-white flex justify-between items-center">
              <h2 className="text-lg font-bold flex items-center gap-2"><CreditCard className="w-5 h-5 text-amber-500" /> পেমেন্ট ভেরিফিকেশন</h2>
              <button onClick={() => { setConfirmPaymentDocId(null); setIsTxidVerified(false); }} className="text-slate-600 hover:text-white">✕</button>
            </div>
            <div className="p-8 space-y-6">
              <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200 text-center relative overflow-hidden group text-slate-900">
                <p className="text-[9px] font-black text-slate-600 uppercase mb-1 tracking-widest">Transaction ID (TXID)</p>
                <p className="text-2xl md:text-3xl font-black text-blue-600 font-mono break-all selection:bg-blue-100">{docToVerify.transactionId}</p>
                <div className="absolute top-0 right-0 p-2 opacity-10 group-hover:opacity-100 transition-opacity">
                   <button onClick={() => { navigator.clipboard.writeText(docToVerify.transactionId || ''); triggerToast('TXID কপিকৃত'); }} className="text-slate-600 hover:text-blue-500"><Download className="w-4 h-4" /></button>
                </div>
              </div>

              <div className="space-y-3 text-[11px] md:text-xs bg-slate-50/50 p-4 rounded-xl border border-slate-100 text-slate-900">
                <div className="flex justify-between border-b border-slate-100 pb-2">
                  <span className="text-slate-700 font-bold uppercase tracking-tight">প্যাকেজ:</span>
                  <span className="font-black text-slate-900">{BENGALI_STRINGS.packages[docToVerify.packageType].name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-700 font-bold uppercase tracking-tight">পরিমাণ:</span>
                  <span className="font-black text-slate-900">{BENGALI_STRINGS.packages[docToVerify.packageType].price} ৳</span>
                </div>
              </div>

              {/* Explicit Confirmation Checkbox */}
              <div className={`p-5 rounded-2xl border transition-all cursor-pointer select-none ${isTxidVerified ? 'bg-blue-50 border-blue-200 text-slate-900' : 'bg-amber-50/50 border-amber-100 hover:bg-amber-50'}`} onClick={() => setIsTxidVerified(!isTxidVerified)}>
                 <div className="flex items-start gap-4">
                    <div className={`w-6 h-6 rounded-md border-2 flex items-center justify-center shrink-0 transition-colors ${isTxidVerified ? 'bg-blue-600 border-blue-600' : 'bg-white border-slate-300 text-slate-900'}`}>
                       {isTxidVerified && <CheckCircle className="w-4 h-4 text-white" />}
                    </div>
                    <div>
                       <p className={`text-xs font-bold leading-relaxed ${isTxidVerified ? 'text-blue-900' : 'text-slate-600'}`}>
                         আমি ট্রানজেকশন আইডিটি ব্যাংক বা মোবাইল ব্যাংকিং স্টেটমেন্টের সাথে ম্যানুয়ালি মিলিয়ে দেখেছি।
                       </p>
                       <p className="text-[9px] text-amber-600 font-black uppercase mt-1 tracking-widest">এই ধাপটি আবশ্যিক</p>
                    </div>
                 </div>
              </div>

              <div className="flex gap-4">
                <button onClick={() => { setConfirmPaymentDocId(null); setIsTxidVerified(false); }} className="flex-1 py-4 font-bold text-xs text-slate-600 hover:text-slate-900 transition-colors">বাতিল</button>
                <button 
                  onClick={handleConfirmPayment} 
                  disabled={!isTxidVerified}
                  className={`flex-[2] py-4 rounded-xl font-bold text-xs shadow-lg transition-all flex items-center justify-center gap-3 ${
                    isTxidVerified ? 'bg-blue-600 text-white hover:bg-blue-700 active:scale-95' : 'bg-slate-100 text-slate-300 cursor-not-allowed'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4" />
                  পেমেন্ট নিশ্চিত করুন
                </button>
              </div>
              
              <div className="flex items-center gap-2 justify-center opacity-40">
                <AlertCircle className="w-3 h-3 text-slate-600" />
                <p className="text-[9px] font-bold text-slate-600 uppercase tracking-widest">Action recorded in audit trail</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Activity Log Overlay */}
      {showLogsPanel && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[150] flex justify-end p-0 md:p-4">
          <div className="bg-white w-full md:max-w-md h-full md:h-auto md:rounded-[2rem] shadow-2xl overflow-hidden animate-in slide-in-from-right duration-300 flex flex-col text-slate-900">
            <div className="p-6 md:p-8 border-b border-slate-100 flex justify-between items-center shrink-0">
              <div className="flex items-center gap-3">
                <Activity className="w-5 h-5 text-indigo-600" />
                <h3 className="text-lg font-bold uppercase tracking-tight">অডিট ট্রেইল</h3>
              </div>
              <button onClick={() => setShowLogsPanel(false)} className="text-slate-600 hover:text-slate-900">✕</button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-4 custom-scrollbar">
              {adminLogs.length === 0 ? <p className="text-center py-20 text-slate-600 text-xs">No admin logs recorded yet.</p> :
              adminLogs.map(log => (
                <div key={log.id} className="bg-slate-50 border border-slate-100 p-5 rounded-2xl space-y-2 group hover:bg-white hover:shadow-sm transition-all text-slate-900">
                  <div className="flex justify-between items-start">
                    <span className={`text-[9px] font-bold px-2 py-0.5 rounded uppercase ${getLogColor(log.category)}`}>{log.category}</span>
                    <span className="text-[9px] font-bold text-slate-600">{new Date(log.timestamp).toLocaleTimeString()}</span>
                  </div>
                  <h4 className="font-bold text-slate-900 text-xs">{log.action}</h4>
                  <p className="text-[10px] text-slate-700 leading-relaxed">{log.details}</p>
                  <p className="text-[9px] text-slate-300 font-bold uppercase">Admin: {log.adminEmail}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Enhanced Image Inspector */}
      {previewImageUrl && (
        <div className="fixed inset-0 bg-slate-950/98 backdrop-blur-2xl z-[250] flex flex-col animate-in fade-in duration-300">
          <div className="w-full bg-slate-900/80 backdrop-blur-md p-4 md:p-6 flex items-center justify-between z-[300] border-b border-white/5">
            <div className="flex items-center gap-3 md:gap-5">
              <div className="p-2.5 bg-blue-600 rounded-xl shadow-lg shadow-blue-600/20"><ShieldCheck className="w-5 h-5 md:w-6 md:h-6 text-white" /></div>
              <div className="hidden sm:block">
                <h4 className="text-white font-bold text-sm md:text-base tracking-tight">Inspector Pro v2.4</h4>
                <p className="text-[9px] md:text-[10px] text-white/40 font-bold uppercase tracking-[0.2em]">High-Precision Forensic View</p>
              </div>
            </div>
            
            <div className="flex items-center gap-1.5 md:gap-3 bg-white/5 p-1.5 md:p-2 rounded-2xl border border-white/10">
              <button onClick={() => setZoomLevel(prev => Math.min(prev + 0.25, 5))} className="p-2.5 md:p-3 text-white hover:bg-white/10 rounded-xl transition-all" title="Zoom In"><ZoomIn className="w-5 h-5" /></button>
              <button onClick={() => setZoomLevel(prev => Math.max(prev - 0.25, 0.5))} className="p-2.5 md:p-3 text-white hover:bg-white/10 rounded-xl transition-all" title="Zoom Out"><ZoomIn className="w-5 h-5 scale-x-[-1]" /></button>
              <div className="w-px h-8 bg-white/10 mx-1 md:mx-2"></div>
              <button onClick={() => setRotation(prev => (prev + 90) % 360)} className="p-2.5 md:p-3 text-white hover:bg-white/10 rounded-xl transition-all" title="Rotate"><RotateCw className="w-5 h-5" /></button>
              <button onClick={() => { setZoomLevel(1); setRotation(0); }} className="px-4 md:px-6 py-2.5 md:py-3 text-white hover:bg-white/10 rounded-xl text-[10px] md:text-[11px] font-bold uppercase tracking-widest transition-all">Reset</button>
              <div className="w-px h-8 bg-white/10 mx-1 md:mx-2"></div>
              <button onClick={closePreview} className="p-2.5 md:p-3 bg-red-600/20 text-red-400 hover:bg-red-600 hover:text-white rounded-xl transition-all"><X className="w-5 h-5 md:w-6 md:h-6" /></button>
            </div>
          </div>

          <div className="flex-1 w-full h-full flex items-center justify-center overflow-auto custom-scrollbar p-8 md:p-20 relative cursor-move">
            <div className="transition-transform duration-300 ease-out origin-center" style={{ transform: `scale(${zoomLevel}) rotate(${rotation}deg)` }}>
              <img src={previewImageUrl} className="max-w-[85vw] max-h-[80vh] shadow-[0_0_100px_rgba(0,0,0,0.5)] border-[12px] md:border-[20px] border-white/5 rounded-lg object-contain" alt="Asset" draggable="false" />
            </div>
            <div className="absolute bottom-8 left-1/2 -translate-x-1/2 bg-white/10 backdrop-blur-md px-6 py-3 rounded-full border border-white/10 text-[10px] font-bold text-white/60 uppercase tracking-widest shadow-2xl">
              Zoom: {Math.round(zoomLevel * 100)}% | Rotation: {rotation}°
            </div>
          </div>
        </div>
      )}
      {/* Support Panel */}
      {showSupportPanel && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-md z-[200] flex items-center justify-center p-4">
          <div className="bg-white rounded-[2.5rem] w-full max-w-5xl h-[80vh] shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-200 text-slate-900">
            <div className="bg-slate-900 p-6 text-white flex justify-between items-center shrink-0">
              <div className="flex items-center gap-3">
                <MessageSquare className="w-6 h-6 text-amber-500" />
                <div>
                  <h2 className="text-lg font-bold">সাপোর্ট সেন্টার (Support Center)</h2>
                  <p className="text-[10px] text-slate-400 uppercase tracking-widest">Real-time User Assistance</p>
                </div>
              </div>
              <button onClick={() => setShowSupportPanel(false)} className="text-slate-600 hover:text-white p-2">✕</button>
            </div>
            
            <div className="flex-1 flex overflow-hidden">
              {/* Sessions List */}
              <div className="w-80 border-r border-slate-100 flex flex-col bg-slate-50 text-slate-900">
                <div className="p-4 border-b border-slate-100">
                   <div className="relative">
                     <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                     <input type="text" placeholder="ইউজার খুঁজুন..." className="w-full bg-white border border-slate-200 rounded-xl pl-10 pr-4 py-2 text-xs outline-none focus:ring-2 focus:ring-amber-500 text-slate-900 placeholder:text-slate-400" />
                   </div>
                </div>
                <div className="flex-1 overflow-y-auto custom-scrollbar">
                  {chatSessions.length === 0 ? (
                    <div className="p-10 text-center opacity-40">
                      <MessageSquare className="w-10 h-10 mx-auto mb-2" />
                      <p className="text-[10px] font-bold uppercase tracking-widest">No active chats</p>
                    </div>
                  ) : (
                    chatSessions.sort((a, b) => b.lastMessageAt - a.lastMessageAt).map(session => (
                      <button 
                        key={session.id}
                        onClick={() => setSelectedChatId(session.id)}
                        className={`w-full p-4 flex items-center gap-3 border-b border-slate-100 transition-all hover:bg-white ${selectedChatId === session.id ? 'bg-white border-l-4 border-l-amber-500 text-slate-900' : ''}`}
                      >
                        <div className="w-10 h-10 bg-slate-200 rounded-full flex items-center justify-center shrink-0 text-slate-900">
                          <UserIcon className="w-5 h-5 text-slate-500" />
                        </div>
                        <div className="flex-1 text-left min-w-0">
                          <div className="flex justify-between items-center mb-1">
                            <p className="text-xs font-bold text-slate-900 truncate">{session.userEmail}</p>
                            {session.unreadCount > 0 && (
                              <span className="bg-red-500 text-white text-[9px] px-1.5 py-0.5 rounded-full font-bold">
                                {session.unreadCount}
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-slate-500 truncate">
                            {session.messages[session.messages.length - 1]?.text || 'No messages yet'}
                          </p>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>

              {/* Chat Area */}
              <div className="flex-1 flex flex-col bg-white text-slate-900">
                {selectedChatId ? (
                  <ChatWidget 
                    currentUser={{ id: currentUserId, email: currentUserEmail, role: UserRole.ADMIN }} 
                    targetSessionId={selectedChatId}
                  />
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center text-center p-12 opacity-30">
                    <div className="w-20 h-20 bg-slate-100 rounded-full flex items-center justify-center mb-6 text-slate-900">
                      <MessageSquare className="w-10 h-10 text-slate-400" />
                    </div>
                    <h3 className="text-xl font-bold text-slate-900 mb-2">চ্যাট নির্বাচন করুন</h3>
                    <p className="text-sm max-w-xs">বাম পাশের তালিকা থেকে একজন ব্যবহারকারী নির্বাচন করে কথা বলা শুরু করুন।</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Invoice Modal for Paid Submissions */}
      {viewInvoiceDocId && docForInvoice && (
        <InvoiceModal 
          doc={docForInvoice}
          userEmail={users.find(u => u.id === docForInvoice.userId)?.email}
          onClose={() => setViewInvoiceDocId(null)}
          triggerToast={triggerToast}
          isAdmin={true}
        />
      )}

      {/* পেমেন্ট বাতিল করার কারণ */}
      {rejectDocId && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[150] flex items-center justify-center p-4">
          <div className="bg-white rounded-[2rem] w-full max-w-md shadow-2xl overflow-hidden text-slate-900">
            <div className="bg-slate-900 p-6 text-white flex justify-between items-center">
              <h2 className="text-lg font-bold flex items-center gap-2"><Ban className="w-5 h-5 text-red-400" /> পেমেন্ট বাতিল</h2>
              <button onClick={() => { setRejectDocId(null); setRejectReason(''); }} className="text-slate-600 hover:text-white">✕</button>
            </div>
            <div className="p-8 space-y-5">
              <p className="text-xs text-slate-600 font-medium">TrxID মেলেনি বা পেমেন্ট পাওয়া যায়নি — কারণ লিখে বাতিল করুন। ইউজারকে ইমেইলে জানানো হবে ও ডকুমেন্ট আবার UNPAID হবে।</p>
              <textarea
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                rows={3}
                placeholder="যেমন: এই TrxID-র কোনো পেমেন্ট পাওয়া যায়নি / টাকার পরিমাণ মেলেনি"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-4 text-sm font-medium text-slate-900 outline-none focus:border-red-400"
              />
              <div className="flex gap-3">
                <button onClick={() => { setRejectDocId(null); setRejectReason(''); }} className="flex-1 py-4 rounded-xl bg-slate-100 text-slate-700 text-xs font-black hover:bg-slate-200">ফিরে যান</button>
                <button
                  onClick={() => handleVerifyAction(rejectDocId, 'reject', rejectReason || 'তথ্য মেলেনি')}
                  disabled={verifyingId === rejectDocId}
                  className="flex-[2] py-4 rounded-xl bg-red-600 text-white text-xs font-black hover:bg-red-700 disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  <Ban className="w-4 h-4" /> বাতিল করে জানান
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminDashboard;
