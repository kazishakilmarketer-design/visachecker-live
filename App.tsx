
import React, { useState, useEffect } from 'react';
import { UserRole, UserStatus, User, AuditStatus, PaymentStatus, VisaDoc, AuditReport, Notification, AdminActionLog } from './types';
import LandingPage from './components/LandingPage';
const UserDashboard = React.lazy(() => import('./components/UserDashboard'));
const AdminDashboard = React.lazy(() => import('./components/AdminDashboard'));
const ChatWidget = React.lazy(() => import('./components/ChatWidget'));
import LegalContent from './components/LegalContent';
import LicenceCheck from './components/LicenceCheck';
import type { SeoRoute } from './components/seoRoutes';
import { SEO_PAGES } from './components/seoRoutes';
const SeoPage = React.lazy(() => import('./components/SeoPages').then(m => ({ default: m.SeoPage })));
const SeoFooter = React.lazy(() => import('./components/SeoPages').then(m => ({ default: m.SeoFooter })));
import { CountryGuide, CountriesIndex, isCountrySlug } from './components/CountryGuides';
import GuestReport from './components/GuestReport';
import AffiliatePortal from './components/AffiliatePortal';
import AffiliateTerms from './components/AffiliateTerms';
import { BENGALI_STRINGS } from './constants';
import api from './services/api';
import { ShieldCheck, LogOut, LayoutDashboard, User as UserIcon, Lock, Mail, Key, Loader2, ChevronLeft, Settings, X, MessageCircle, Phone, Home, Share2 } from 'lucide-react';

interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
}

type Page = 'LANDING' | 'USER_DASHBOARD' | 'ADMIN_DASHBOARD' | 'LICENCE' | 'TERMS' | 'PRIVACY' | 'CONTACT' | 'GUEST_REPORT' | 'AFFILIATE' | 'AFFILIATE_TERMS';

const App: React.FC = () => {
  const [currentPage, setCurrentPage] = useState<Page>('LANDING');
  const [previousPage, setPreviousPage] = useState<Page>('LANDING');
  // লগইন-লাগা পাতা চাইলে সেটিই "wanted page" হিসেবে মনে রাখা হয় — লগইনের পর ঠিক সেই পাতায় ফেরানো হয়
  const [pendingPage, setPendingPage] = useState<Page | null>(null);
  // গেস্ট ফিরতি লিংকের টোকেন (#/r/<token>)
  const [guestToken, setGuestToken] = useState<string>('');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [submissions, setSubmissions] = useState<VisaDoc[]>([]);
  const [reports, setReports] = useState<AuditReport[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [adminLogs, setAdminLogs] = useState<AdminActionLog[]>([]);
  const [showToast, setShowToast] = useState<string | null>(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'LOGIN' | 'SIGNUP'>('LOGIN');
  const [isAuthLoading, setIsAuthLoading] = useState(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // ---- সার্ভার থেকে সব ডেটা আনা (localStorage আর ব্যবহার হয় না) ----
  const [bootDone, setBootDone] = useState(false);
  const [settings, setSettings] = useState<{ paymentNumber?: string; mailConfigured?: boolean }>({});

  const mapDoc = (d: any): VisaDoc => ({
    id: d.id,
    userId: d.userId,
    country: d.country,
    visaType: d.visaType,
    agencyName: d.agencyName || '',
    isExpress: !!d.isExpress,
    packageType: d.packageType,
    status: d.status,
    paymentStatus: d.paymentStatus,
    transactionId: d.transactionId,
    amount: Number(d.amount) || 0,
    createdAt: d.createdAt,
    fileUrl: d.hasFile ? `/api/docs/${d.id}/file` : '',
    customerEmail: d.customerEmail || '',
  });

  const loadState = async () => {
    try {
      const s = await api.state();
      setUser({ id: s.user.id, email: s.user.email, role: s.user.role as UserRole });
      setSubmissions(s.docs.map(mapDoc));
      setReports(s.reports.map((r: any) => ({ ...r, verifiedAt: r.verifiedAt })) as AuditReport[]);
      setNotifications(s.notifications as Notification[]);
      setAdminLogs(
        s.logs.map((l: any) => ({
          id: l.id,
          adminEmail: l.admin_email,
          action: l.action,
          details: l.details,
          category: l.category,
          timestamp: l.timestamp,
        })) as AdminActionLog[]
      );
      setUsers(
        s.users.map((u: any) => ({
          id: u.id,
          email: u.email,
          role: u.role as UserRole,
          status: u.status as UserStatus,
          createdAt: u.created_at,
        })) as User[]
      );
      setSettings(s.settings || {});
      return s.user;
    } catch {
      return null;
    }
  };


  /* ---------- সিরিয়াসের SEO পেজ (আসল URL ভিত্তিক, হ্যাশ নয়) ---------- */
  const seoRouteOf = (path: string): SeoRoute | '' => {
    const clean = path.replace(/\/+$/, '') || '/';
    if (/^\/country\/[a-z-]+$/.test(clean) && isCountrySlug(clean.split('/')[2])) return clean as SeoRoute;
    return (SEO_PAGES.find((p) => p.path === clean)?.path as SeoRoute) || '';
  };
  const [seoPath, setSeoPath] = useState<SeoRoute | ''>(() => seoRouteOf(window.location.pathname));

  // SEO পেজে যাওয়া — ঠিকানা-বারে আসল URL লেখা হয় (সার্চ ইঞ্জিন ও শেয়ারের জন্য)
  const goPath = (to: string) => {
    const r = seoRouteOf(to);
    setSeoPath(r);
    setCurrentPage('LANDING');
    try { window.history.pushState({ seo: !!r }, '', r || '/'); } catch {}
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    (async () => {
      const u = await loadState();
      // ঠিকানায় নির্দিষ্ট পাতা থাকলে সেটাই আগে দেখানো হয় (ডিপ লিংক/শেয়ার করা লিংক)
      const path = seoRouteOf(window.location.pathname);
      if (path) {
        setSeoPath(path);
        setBootDone(true);
        return;
      }
      const initialSlug = window.location.hash.replace(/^#\/?/, '');
      if (initialSlug) {
        const { page: wanted, token } = parseHash(window.location.hash);
        if (token) {
          // গেস্ট ফিরতি লিংক (#/r/<token>) — লগইন ছাড়াই প্রাথমিক রিপোর্ট/স্কোর দেখা যাবে
          setGuestToken(token);
          setCurrentPage('GUEST_REPORT');
        } else {
          const needsAuth = wanted === 'USER_DASHBOARD' || wanted === 'ADMIN_DASHBOARD';
          if (!needsAuth || u) {
            setCurrentPage(wanted);
          } else {
            // আগে ইউজারকে চুপচাপ ল্যান্ডিংয়ে ফেলে দেওয়া হত, কারণ কিছুই বলা হত না।
            // এখন কারণসহ লগইন/রেজিস্টার গেট দেখানো হয়, আর লগইনের পর ঠিক এই পাতাতেই ফেরানো হয়।
            setPendingPage(wanted);
            setCurrentPage(wanted);
          }
        }
      } else if (u) {
        setCurrentPage(u.role === UserRole.ADMIN ? 'ADMIN_DASHBOARD' : 'USER_DASHBOARD');
      }
      setBootDone(true);
    })();
  }, []);

  // ESC চাপলে খোলা মডাল বন্ধ হবে — ইউজার যেন আটকে না যায়
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsAuthModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const triggerToast = (msg: string) => {
    setShowToast(msg);
    setTimeout(() => setShowToast(null), 3000);
  };

  const addNotification = (notif: Notification) => {
    setNotifications(prev => [notif, ...prev]);
  };

  const logAdminAction = (action: Omit<AdminActionLog, 'id' | 'timestamp' | 'adminEmail'>) => {
    if (!user) return;
    const newLog: AdminActionLog = {
      ...action,
      id: Math.random().toString(36).substr(2, 9),
      timestamp: Date.now(),
      adminEmail: user.email
    };
    setAdminLogs(prev => [newLog, ...prev].slice(0, 100));
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsAuthLoading(true);
    try {
      if (authMode === 'LOGIN') await api.login(email, password);
      else await api.signup(email, password);
      // সাইন-আপ ছাড়া জমা দেওয়া কাগজ থাকলে সেটি এখন এই অ্যাকাউন্টে যুক্ত হবে
      let claimed = 0;
      try {
        const c = await api.claimGuestDocs();
        claimed = c?.claimed || 0;
      } catch {
        /* গেস্ট জমা না থাকলে সমস্যা নেই */
      }
      const u = await loadState();
      setEmail("");
      setPassword("");
      setIsAuthModalOpen(false);
      // লগইনের আগে যে পাতা চাওয়া হয়েছিল (wanted page) — লগইনের পর ঠিক সেখানেই ফেরানো হয়
      const wanted = pendingPage;
      if (u && u.role === UserRole.ADMIN) {
        setCurrentPage(wanted === 'USER_DASHBOARD' ? 'USER_DASHBOARD' : 'ADMIN_DASHBOARD');
        triggerToast("অ্যাডমিন হিসেবে লগইন সফল হয়েছে।");
      } else {
        setCurrentPage(wanted === 'ADMIN_DASHBOARD' || !wanted ? 'USER_DASHBOARD' : wanted);
        triggerToast(
          claimed > 0
            ? `${claimed}টি আগের জমা আপনার অ্যাকাউন্টে যুক্ত হয়েছে ✓`
            : authMode === 'LOGIN'
            ? "লগইন সফল হয়েছে।"
            : "অ্যাকাউন্ট তৈরি হয়েছে। স্বাগতম!"
        );
      }
      setPendingPage(null);
    } catch (err: any) {
      triggerToast(err.message || "লগইন করা যায়নি।");
    } finally {
      setIsAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    try { await api.logout(); } catch { /* ignore */ }
    setUser(null);
    setSubmissions([]);
    setReports([]);
    setNotifications([]);
    setAdminLogs([]);
    setUsers([]);
    setPendingPage(null);
    setCurrentPage('LANDING');
    triggerToast("লগআউট করা হয়েছে।");
  };

  const handleChangePassword = async (current: string, next: string) => {
    await api.changePassword(current, next);
    triggerToast("পাসওয়ার্ড সফলভাবে পরিবর্তন করা হয়েছে।");
  };

  /* --- নতুন সাবমিশন: সার্ভারে যায়, সার্ভারই ID ও দাম ঠিক করে --- */
  const handleNewSubmission = async (doc: VisaDoc) => {
    if (!user) return;
    try {
      const res = await api.createDoc({
        country: doc.country,
        visaType: doc.visaType,
        agencyName: doc.agencyName,
        packageType: doc.packageType as string,
        imageBase64: (doc as any).fileUrl || '',
      });
      await loadState();
      if (res.licence && res.licence.found === false) {
        triggerToast("⚠️ এই এজেন্সির নাম সরকারি তালিকায় পাওয়া যায়নি — সাবধান হোন!");
      } else if (res.licence && res.licence.risk !== 'LOW') {
        triggerToast(`⚠️ এজেন্সির লাইসেন্স: ${res.licence.status_bn}`);
      } else {
        triggerToast(BENGALI_STRINGS.uploadSuccess);
      }
    } catch (err: any) {
      triggerToast(err.message || "জমা দেওয়া যায়নি।");
    }
  };

  /* --- যেকোনো পরিবর্তন: কাজের ধরন বুঝে সঠিক API-তে যায় --- */
  const handleUpdateStatus = async (id: string, updates: Partial<VisaDoc>) => {
    try {
      if (updates.transactionId && (
        updates.paymentStatus === PaymentStatus.PENDING ||
        updates.paymentStatus === PaymentStatus.PENDING_VERIFICATION
      )) {
        await api.payDoc(id, updates.transactionId);
        triggerToast("আপনার TrxID জমা হয়েছে — আমরা যাচাই করে রিপোর্ট আনলক করে দেব।");
      } else if (updates.paymentStatus === PaymentStatus.PAID) {
        await api.confirmPayment(id);
        triggerToast("পেমেন্ট নিশ্চিত ও ইনভয়েস তৈরি হয়েছে।");
      } else {
        await api.updateDoc(id, {
          status: updates.status,
          payment_status: updates.paymentStatus,
          transaction_id: updates.transactionId,
        });
      }
      await loadState();
    } catch (err: any) {
      triggerToast(err.message || "আপডেট করা যায়নি।");
    }
  };

  /* --- অ্যাডমিন: পেমেন্ট TrxID যাচাই (অনুমোদন / বাতিল) --- */
  const handleVerifyPayment = async (
    id: string,
    action: "approve" | "reject",
    reason?: string
  ) => {
    try {
      await api.verifyPayment(id, action, reason);
      await loadState();
      triggerToast(
        action === "approve"
          ? "পেমেন্ট অনুমোদিত — রিপোর্ট আনলক হয়েছে ও ইউজারকে ইমেইল পাঠানো হয়েছে।"
          : "পেমেন্ট বাতিল — TrxID মেলেনি, ইউজারকে জানানো হয়েছে।"
      );
    } catch (err: any) {
      triggerToast(err.message || "পেমেন্ট যাচাই করা যায়নি।");
    }
  };

  const handleSendReminder = async (id: string) => {
    try {
      await api.remind(id);
      await loadState();
      triggerToast("রিমাইন্ডার পাঠানো হয়েছে।");
    } catch (err: any) {
      triggerToast(err.message || "রিমাইন্ডার পাঠানো যায়নি।");
    }
  };

  /* --- অ্যাডমিন: AI অডিট চালানো (সার্ভারে, key আর ব্রাউজারে যায় না) --- */
  const handleAiAudit = async (docId: string) => {
    const res = await api.aiAudit(docId);
    return res.result;
  };

  /* --- অ্যাডমিন: রিপোর্ট সেভ (এখনো কাস্টমার দেখবে না) --- */
  const handleSaveReport = async (docId: string, payload: any) => {
    const res = await api.saveReport(docId, payload);
    await loadState();
    return res;
  };

  /* --- অ্যাডমিন: পাবলিশ (এখন কাস্টমার দেখবে + ইমেইল পাবে) --- */
  const handlePublishReport = async (docId: string) => {
    const res = await api.publishReport(docId);
    await loadState();
    return res;
  };

  const handleSendInvoiceEmail = async (docId: string) => {
    const res = await api.sendInvoice(docId);
    await loadState();
    return res;
  };

  /* ---------- ব্রাউজারের ব্যাক/ফরওয়ার্ড কাজ করার ব্যবস্থা (hash ভিত্তিক) ---------- */
  const PAGE_SLUG: Record<Page, string> = {
    LANDING: '',
    USER_DASHBOARD: 'dashboard',
    ADMIN_DASHBOARD: 'admin',
    LICENCE: 'agency-check',
    TERMS: 'terms',
    PRIVACY: 'privacy',
    CONTACT: 'contact',
    GUEST_REPORT: '',
    AFFILIATE: 'affiliate',
    AFFILIATE_TERMS: 'affiliate-terms',
  };
  const NAV_PAGES: Page[] = ['LANDING', 'USER_DASHBOARD', 'ADMIN_DASHBOARD', 'LICENCE', 'TERMS', 'PRIVACY', 'CONTACT', 'AFFILIATE', 'AFFILIATE_TERMS'];
  const slugToPage = (slug: string): Page =>
    (NAV_PAGES.find((p) => PAGE_SLUG[p] === slug) || 'LANDING') as Page;
  // ঠিকানা-বারের হ্যাশ পড়া: #/r/<token> = গেস্ট রিপোর্ট; বাকিগুলো সাধারণ পাতা
  const parseHash = (raw: string): { page: Page; token?: string } => {
    const slug = String(raw || '').replace(/^#\/?/, '');
    const m = /^r\/([a-f0-9]{32})$/.exec(slug);
    if (m) return { page: 'GUEST_REPORT', token: m[1] };
    return { page: slugToPage(slug) };
  };

  // পেজ বদলালে ঠিকানা-বারে লিখে রাখা (তাহলে ব্যাক বাটন কাজ করে)
  useEffect(() => {
    if (!bootDone) return;                      // বুট শেষ হওয়ার আগে হ্যাশ লেখা নয় — নইলে ডিপ লিংক মুছে যেত
    if (seoPath) return;                        // SEO পেজে ঠিকানা আসল URL-ই থাকে
    {
      const cur = window.location.hash || "";
      const isAnchor = cur && !cur.startsWith("#/") && !Object.values(PAGE_SLUG).includes(cur.slice(1));
      if (isAnchor) return;                     // #check-engine-এর মতো অ্যাংকর মুছে ফেলা যাবে না
    }
    const target = currentPage === 'GUEST_REPORT'
      ? ('#/r/' + guestToken)
      : '#' + (PAGE_SLUG[currentPage] || '');
    if (window.location.hash !== target) window.history.pushState(null, '', target);
  }, [currentPage, seoPath, guestToken, bootDone]);

  // ব্যাক/ফরোয়ার্ড চাপলে পেজ ফিরে আসা
  useEffect(() => {
    const onPop = () => {
      const p = seoRouteOf(window.location.pathname);
      setSeoPath(p);
      if (p) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
      const { page, token } = parseHash(window.location.hash);
      if (token) setGuestToken(token);
      setCurrentPage(page);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener('popstate', onPop);
    window.addEventListener('hashchange', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('hashchange', onPop);
    };
  }, []);

  // ল্যান্ডিং পেজের নির্দিষ্ট অংশে যাওয়া (সেবা ও মূল্য / কীভাবে কাজ করে / প্রশ্ন)
  const goSection = (id: string) => {
    const jump = () =>
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (currentPage !== 'LANDING') {
      setCurrentPage('LANDING');
      setTimeout(jump, 200);
    } else {
      jump();
    }
  };

  // সাইটের নম্বর (হোয়াটসঅ্যাপ/ফোন) — প্যানেল থেকে আসে
  const [publicInfo, setPublicInfo] = useState<any>(null);
  useEffect(() => {
    api.publicInfo().then(setPublicInfo).catch(() => {});
  }, []);
  const waNumber = String(publicInfo?.contact?.whatsapp || '').replace(/[^0-9]/g, '').replace(/^0+/, '').replace(/^(?!880)/, '880');
  const telNumber = String(publicInfo?.contact?.phone || '').replace(/[^0-9+]/g, '');


  const navigateToLegal = (page: 'TERMS' | 'PRIVACY' | 'CONTACT') => {
    setPreviousPage(currentPage);
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleUpdateUser = async (userId: string, updates: Partial<User>) => {
    try {
      await api.updateUser(userId, updates);
      await loadState();
      triggerToast("ব্যবহারকারীর তথ্য আপডেট করা হয়েছে।");
    } catch (err: any) {
      triggerToast(err.message || "আপডেট করা যায়নি।");
    }
  };

  const unreadCount = notifications.filter(n => !n.isRead && (user?.role === n.targetRole)).length;

  const Nav = () => (
    <nav className="bg-slate-900/80 backdrop-blur-md text-white p-4 shadow-lg sticky top-0 z-50 border-b border-white/5">
      <div className="max-w-7xl mx-auto flex justify-between items-center">
        <div 
          className="flex items-center gap-2 cursor-pointer group" 
          onClick={() => setCurrentPage('LANDING')}
        >
          <div className="bg-amber-500 p-2 rounded-lg group-hover:bg-amber-400 transition-colors">
            <ShieldCheck className="w-6 h-6 text-slate-900" />
          </div>
          <span className="text-xl font-bold tracking-tight">{BENGALI_STRINGS.appName}</span>
        </div>
        
        <div className="flex items-center gap-3 md:gap-6">
          <div className="hidden md:flex items-center gap-5 text-sm font-bold">
            <button onClick={() => goSection('pricing')} className="hover:text-amber-400 transition-colors">সেবা ও মূল্য</button>
            <button onClick={() => goSection('how')} className="hover:text-amber-400 transition-colors">কীভাবে কাজ করে</button>
            <button onClick={() => goSection('faq')} className="hover:text-amber-400 transition-colors">সাধারণ প্রশ্ন</button>
            {(currentPage !== 'LANDING' || seoPath) && (
              <button onClick={() => goPath('/')} className="flex items-center gap-1.5 text-amber-400 hover:text-amber-300 transition-colors">
                <Home className="w-4 h-4" /> হোম
              </button>
            )}
          </div>
          <button
            onClick={() => setCurrentPage('LICENCE')}
            className={`flex items-center gap-2 transition-colors ${currentPage === 'LICENCE' ? 'text-amber-500' : 'hover:text-amber-400'}`}
          >
            <ShieldCheck className="w-5 h-5" />
            <span className="hidden sm:inline">এজেন্সি যাচাই <span className="text-[10px] text-emerald-400 font-black">ফ্রি</span></span>
          </button>
          <button
            onClick={() => setCurrentPage('AFFILIATE')}
            className={`flex items-center gap-2 transition-colors ${currentPage === 'AFFILIATE' || currentPage === 'AFFILIATE_TERMS' ? 'text-amber-500' : 'hover:text-amber-400'}`}
          >
            <Share2 className="w-5 h-5" />
            <span className="hidden md:inline">এফিলিয়েট</span>
          </button>
          {user && (
            <>
              <button 
                onClick={() => setCurrentPage('USER_DASHBOARD')}
                className={`flex items-center gap-2 transition-colors ${currentPage === 'USER_DASHBOARD' ? 'text-amber-500' : 'hover:text-amber-400'}`}
              >
                <LayoutDashboard className="w-5 h-5" />
                <span className="hidden sm:inline">ইউজার ড্যাশবোর্ড</span>
              </button>
              {user.role === UserRole.ADMIN && (
                <button 
                  onClick={() => setCurrentPage('ADMIN_DASHBOARD')}
                  className={`flex items-center gap-2 transition-colors ${currentPage === 'ADMIN_DASHBOARD' ? 'text-amber-500' : 'hover:text-amber-400'}`}
                >
                  <Lock className="w-5 h-5" />
                  <span className="hidden sm:inline relative">
                    অ্যাডমিন ড্যাশবোর্ড
                    {unreadCount > 0 && (
                      <span className="absolute -top-3 -right-3 bg-red-500 text-white text-[10px] w-4 h-4 rounded-full flex items-center justify-center animate-pulse">
                        {unreadCount}
                      </span>
                    )}
                  </span>
                </button>
              )}
            </>
          )}
          
          {!user ? (
            <button 
              onClick={() => {
                setAuthMode('LOGIN');
                setIsAuthModalOpen(true);
              }}
              className="bg-amber-500 text-slate-900 px-6 py-2 rounded-full font-bold hover:bg-amber-400 transition-all active:scale-95"
            >
              লগইন / সাইনআপ
            </button>
          ) : (
            <div className="flex items-center gap-4">
               <div className="flex items-center gap-2 text-sm text-slate-700 border-r border-slate-700 pr-4">
                  <UserIcon className="w-4 h-4" />
                  <div className="flex flex-col">
                    <span className="text-[10px] leading-tight text-slate-800 truncate max-w-[80px]">{user.email}</span>
                    <span className={`text-[10px] leading-tight font-bold ${user.role === UserRole.ADMIN ? 'text-amber-500' : 'text-blue-400'}`}>
                      {user.role === UserRole.ADMIN ? 'অ্যাডমিন' : 'ব্যবহারকারী'}
                    </span>
                  </div>
               </div>
               <button 
                onClick={handleLogout}
                className="flex items-center gap-2 text-slate-700 hover:text-red-400"
               >
                <LogOut className="w-5 h-5" />
               </button>
            </div>
          )}
        </div>
      </div>
    </nav>
  );

  return (
    <div className="min-h-screen flex flex-col">
      <Nav />
      
      <main className="flex-1">
        {seoPath ? (
          seoPath.startsWith('/country/') ? (
            <CountryGuide slug={seoPath.split('/')[2]} go={goPath} />
          ) : seoPath === '/countries' ? (
            <CountriesIndex go={goPath} />
          ) : (
            <React.Suspense fallback={<div className="min-h-[60vh]" />}>
              <SeoPage route={seoPath} info={publicInfo || {}} go={goPath} />
            </React.Suspense>
          )
        ) : (
        <>
        {currentPage === 'LANDING' && (
          <LandingPage
            triggerToast={triggerToast}
            onNeedAccount={() => {
              setAuthMode('SIGNUP');
              setIsAuthModalOpen(true);
            }}
            onStart={() => {
            if (user) {
              setCurrentPage(user.role === UserRole.ADMIN ? 'ADMIN_DASHBOARD' : 'USER_DASHBOARD');
            } else {
              setIsAuthModalOpen(true);
            }
          }} />
        )}
        {currentPage === 'LANDING' && !seoPath && (
          <div className="max-w-6xl mx-auto px-5 md:px-8 pb-10">
            <React.Suspense fallback={<div className="h-24" />}>
              <SeoFooter go={goPath} />
            </React.Suspense>
          </div>
        )}

        {currentPage === 'GUEST_REPORT' && guestToken && (
          <GuestReport
            token={guestToken}
            triggerToast={triggerToast}
            onNeedAccount={() => {
              setAuthMode('SIGNUP');
              setIsAuthModalOpen(true);
            }}
            onGoHome={() => { setGuestToken(''); setCurrentPage('LANDING'); }}
          />
        )}

        {/* এফিলিয়েট প্রোগ্রাম — অংশগ্রহণকারীর নিজের পাতা (আবেদন → অনুমোদন → লিংক/ক্লিক/আয়) */}
        {currentPage === 'AFFILIATE' && (
          <div className="max-w-6xl mx-auto px-4 md:px-8 py-10">
            <AffiliatePortal
              userEmail={user?.email || ''}
              triggerToast={triggerToast}
              onNeedLogin={() => {
                setAuthMode(user ? 'LOGIN' : 'SIGNUP');
                setIsAuthModalOpen(true);
              }}
            />
            <div className="max-w-5xl mx-auto mt-6 text-center">
              <button
                onClick={() => setCurrentPage('AFFILIATE_TERMS')}
                className="text-xs font-bold text-slate-300 hover:text-amber-400 underline underline-offset-4"
              >
                এফিলিয়েট প্রোগ্রামের শর্তাবলি পড়ুন
              </button>
            </div>
          </div>
        )}

        {currentPage === 'AFFILIATE_TERMS' && (
          <div className="bg-white/95 backdrop-blur-md min-h-[60vh] rounded-[3rem] mt-12 mb-20 max-w-5xl mx-auto shadow-2xl">
            <div className="px-4 py-12 md:p-16">
              <div className="flex flex-wrap items-center gap-3 mb-8">
                <button
                  onClick={() => setCurrentPage('AFFILIATE')}
                  className="flex items-center gap-2 text-slate-800 hover:text-slate-950 font-bold transition-colors"
                >
                  <ChevronLeft className="w-5 h-5" /> এফিলিয়েট পাতায় ফিরুন
                </button>
              </div>
              <div className="text-slate-900">
                <AffiliateTerms />
              </div>
            </div>
          </div>
        )}
        
        {currentPage === 'USER_DASHBOARD' && user && (
          <React.Suspense fallback={<div className="min-h-[60vh]" />}><UserDashboard 
            submissions={submissions.filter(s => s.userId === user.id)} 
            reports={reports}
            setReports={setReports}
            onNewSubmission={handleNewSubmission}
            onUpdateDoc={handleUpdateStatus}
            onChangePassword={handleChangePassword}
            paymentNumber={settings.paymentNumber}
            packages={(settings as any).packages}
            paymentInstructions={(settings as any).paymentInstructions}
            triggerToast={triggerToast}
            currentUserEmail={user.email}
          /></React.Suspense>
        )}
        
        {currentPage === 'ADMIN_DASHBOARD' && user?.role === UserRole.ADMIN && (
          <React.Suspense fallback={<div className="min-h-[60vh]" />}><AdminDashboard 
            submissions={submissions}
            onUpdateDoc={handleUpdateStatus}
            reports={reports}
            setReports={setReports}
            notifications={notifications}
            setNotifications={setNotifications}
            triggerToast={triggerToast}
            adminLogs={adminLogs}
            logAdminAction={logAdminAction}
            currentUserEmail={user.email}
            currentUserId={user.id}
            users={users}
            onUpdateUser={handleUpdateUser}
            onAiAudit={handleAiAudit}
            onSaveReport={handleSaveReport}
            onPublishReport={handlePublishReport}
            onSendReminder={handleSendReminder}
            onSendInvoiceEmail={handleSendInvoiceEmail}
            onVerifyPayment={handleVerifyPayment}
            onChangePassword={handleChangePassword}
          /></React.Suspense>
        )}

        {user && user.role === UserRole.USER && (
          <React.Suspense fallback={<></>}><ChatWidget currentUser={{ id: user.id, email: user.email, role: user.role }} /></React.Suspense>
        )}

        {currentPage === 'LICENCE' && (
          <div>
            <div className="max-w-7xl mx-auto px-4 pt-6 flex flex-wrap items-center gap-3">
              <button
                onClick={() => setCurrentPage('LANDING')}
                className="flex items-center gap-2 bg-white/5 border border-white/10 hover:bg-white/10 text-white font-bold px-4 py-2.5 rounded-xl transition-colors text-sm"
              >
                <Home className="w-4 h-4 text-amber-400" /> হোমে ফিরুন
              </button>
              <button
                onClick={() => goSection('pricing')}
                className="flex items-center gap-2 bg-amber-500 hover:bg-amber-400 text-slate-900 font-black px-4 py-2.5 rounded-xl transition-colors text-sm"
              >
                ভিসা ও নথিপত্র যাচাই (পেইড)
              </button>
            </div>
            <LicenceCheck
            triggerToast={triggerToast}
            onStartVerification={() => {
              if (user) {
                setCurrentPage(user.role === UserRole.ADMIN ? 'ADMIN_DASHBOARD' : 'USER_DASHBOARD');
              } else {
                // সাইন-আপ ছাড়াই কাগজ জমা দেওয়া যাবে — সোজা যাচাই ইঞ্জিনে নিয়ে যাওয়া হয়
                goSection('check-engine');
              }
            }}
            />
          </div>
        )}

        {['TERMS', 'PRIVACY', 'CONTACT'].includes(currentPage) && (
          <div className="bg-white/95 backdrop-blur-md min-h-[60vh] rounded-[3rem] mt-12 mb-20 max-w-5xl mx-auto shadow-2xl">
            <div className="px-4 py-12 md:p-16">
               <div className="flex flex-wrap items-center gap-3 mb-8">
                 <button
                   onClick={() => setCurrentPage(previousPage || 'LANDING')}
                   className="flex items-center gap-2 text-slate-800 hover:text-slate-950 font-bold transition-colors"
                 >
                   <ChevronLeft className="w-5 h-5" /> ফিরে যান
                 </button>
                 <button
                   onClick={() => setCurrentPage('LANDING')}
                   className="flex items-center gap-2 bg-slate-900 text-white hover:bg-slate-800 font-bold px-4 py-2 rounded-xl transition-colors"
                 >
                   <Home className="w-4 h-4" /> হোমে ফিরুন
                 </button>
               </div>
               <div className="text-slate-900">
                  <LegalContent
                    type={currentPage as 'TERMS' | 'PRIVACY' | 'CONTACT'}
                    companyAddress={(settings as any).companyAddress}
                  />
               </div>
            </div>
          </div>
        )}

        {(currentPage === 'ADMIN_DASHBOARD' || currentPage === 'USER_DASHBOARD') && !user && (
          <div className="flex flex-col items-center justify-center py-20 px-4">
            <div className="max-w-lg w-full bg-slate-900/70 backdrop-blur-xl border border-white/10 rounded-[2rem] shadow-2xl p-8 text-center">
              <div className="bg-amber-500/15 border border-amber-500/30 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6">
                <Lock className="w-9 h-9 text-amber-400" />
              </div>
              <h2 className="text-2xl md:text-3xl font-black text-white mb-3">এই পাতাটি দেখতে অ্যাকাউন্ট প্রয়োজন</h2>
              <p className="text-slate-300 text-sm font-semibold leading-relaxed mb-6">
                আপনি যে পাতাটি খুলতে চেয়েছেন {currentPage === 'ADMIN_DASHBOARD' ? '(অ্যাডমিন ড্যাশবোর্ড)' : '(আপনার ড্যাশবোর্ড)'} সেটি ব্যক্তিগত।
                লগইন করলে ঠিক সেই পাতাতেই ফিরে যাবেন — সেখানে আপনার জমা দেওয়া কাগজ ও রিপোর্ট থাকবে।
              </p>

              <div className="bg-amber-500/10 border border-amber-500/20 rounded-2xl p-4 text-left mb-6">
                <p className="text-xs font-black text-amber-100 mb-2">অ্যাকাউন্ট খুললে কী পাবেন?</p>
                <ul className="text-[11px] text-amber-100/90 font-semibold leading-relaxed space-y-2">
                  <li className="flex gap-2">
                    <b className="text-amber-300">১</b>
                    <span><b>সব জমা ও রিপোর্ট এক জায়গায়</b> — আপনার কাগজের <b>ঝুঁকির মাত্রা (স্কোর)</b> ও রিপোর্ট ড্যাশবোর্ডে সংরক্ষিত থাকে, যেকোনো সময় দেখতে ও ডাউনলোড করতে পারেন।</span>
                  </li>
                  <li className="flex gap-2">
                    <b className="text-amber-300">২</b>
                    <span><b>পেমেন্টের ইনভয়েস</b> — পেমেন্ট নিশ্চিত হলে রসিদ আপনার অ্যাকাউন্টেই থাকে।</span>
                  </li>
                </ul>
                <p className="text-[10px] text-amber-100/70 font-semibold leading-relaxed mt-3">
                  অ্যাকাউন্ট ছাড়াও কাগজ জমা দেওয়া ও পেমেন্ট করা যায় — রিপোর্টের ফিরতি লিংকটিই আপনার প্রমাণ, কোনো কিছু হারায় না।
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  onClick={() => { setAuthMode('LOGIN'); setIsAuthModalOpen(true); }}
                  className="flex-1 bg-amber-500 text-slate-900 px-6 py-4 rounded-2xl font-black shadow-xl shadow-amber-500/20 hover:bg-amber-400 transition-all active:scale-95"
                >
                  লগইন করুন
                </button>
                <button
                  onClick={() => { setAuthMode('SIGNUP'); setIsAuthModalOpen(true); }}
                  className="flex-1 bg-white/5 border border-white/10 text-white px-6 py-4 rounded-2xl font-black hover:bg-white/10 transition-all active:scale-95"
                >
                  নতুন অ্যাকাউন্ট খুলুন
                </button>
              </div>
              <button
                onClick={() => { setPendingPage(null); setCurrentPage('LANDING'); }}
                className="mt-4 text-slate-400 hover:text-white text-xs font-bold"
              >
                হোমে ফিরুন
              </button>
            </div>
          </div>
        )}
        </>
        )}
      </main>

      {/* ভাসমান যোগাযোগ বাটন — অ্যাডমিন প্যানেলে নম্বর বসালেই সক্রিয় হয় */}
      {(waNumber || telNumber) && (
        <div className="fixed bottom-5 right-4 z-[150] flex flex-col gap-3">
          {waNumber && (
            <a
              href={`https://wa.me/${waNumber}`}
              target="_blank"
              rel="noreferrer"
              className="bg-emerald-500 hover:bg-emerald-400 text-white rounded-full shadow-2xl w-14 h-14 flex items-center justify-center transition-all active:scale-95"
              title="হোয়াটসঅ্যাপে লিখুন"
            >
              <MessageCircle className="w-7 h-7" />
            </a>
          )}
          {telNumber && (
            <a
              href={`tel:${telNumber}`}
              className="bg-amber-500 hover:bg-amber-400 text-slate-900 rounded-full shadow-2xl w-14 h-14 flex items-center justify-center transition-all active:scale-95"
              title="ফোন করুন"
            >
              <Phone className="w-6 h-6" />
            </a>
          )}
        </div>
      )}

      {isAuthModalOpen && (
        <div
          className="fixed inset-0 bg-slate-950/80 backdrop-blur-xl z-[200] flex items-center justify-center p-4"
          onClick={() => setIsAuthModalOpen(false)}
        >
          <div
            className="relative bg-white rounded-3xl w-full max-w-md shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200 text-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setIsAuthModalOpen(false)}
              aria-label="বন্ধ করুন"
              title="বন্ধ করুন"
              className="absolute top-3 right-3 z-10 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-full w-9 h-9 flex items-center justify-center transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="flex border-b border-slate-100">
              <button onClick={() => setAuthMode('LOGIN')} className={`flex-1 py-4 font-bold text-sm transition-colors ${authMode === 'LOGIN' ? 'text-amber-500 border-b-2 border-amber-500 bg-amber-50/50' : 'text-slate-700 hover:text-slate-800'}`}>লগইন (Login)</button>
              <button onClick={() => setAuthMode('SIGNUP')} className={`flex-1 py-4 font-bold text-sm transition-colors ${authMode === 'SIGNUP' ? 'text-amber-500 border-b-2 border-amber-500 bg-amber-50/50' : 'text-slate-700 hover:text-slate-800'}`}>নতুন অ্যাকাউন্ট (Sign Up)</button>
            </div>
            <div className="p-8">
              {pendingPage && (
                <div className="mb-5 bg-amber-50 border border-amber-200 rounded-xl p-3 text-left">
                  <p className="text-[11px] font-black text-amber-800">
                    এই পাতাটি দেখতে অ্যাকাউন্ট প্রয়োজন
                  </p>
                  <p className="text-[11px] text-amber-700 font-semibold leading-relaxed mt-1">
                    {authMode === 'LOGIN' ? 'লগইন করুন —' : 'অ্যাকাউন্ট খুলুন —'} আপনি যে পাতাটি চেয়েছিলেন সেখানেই ফিরে যাবেন
                    {pendingPage === 'ADMIN_DASHBOARD' ? ' (অ্যাডমিন ড্যাশবোর্ড)।' : ' (আপনার ড্যাশবোর্ড)।'}
                  </p>
                </div>
              )}
              <div className="mb-5 bg-slate-50 border border-slate-200 rounded-xl p-3 text-left">
                <p className="text-[11px] font-black text-slate-800 mb-1">কেন অ্যাকাউন্ট খুলবেন?</p>
                <ul className="text-[11px] text-slate-600 font-semibold leading-relaxed space-y-1">
                  <li>১) <b className="text-slate-800">সব রিপোর্ট এক জায়গায়</b> — আপনার কাগজের <b>ঝুঁকির মাত্রা (স্কোর)</b> ও রিপোর্ট সংরক্ষিত থাকে, যেকোনো সময় দেখতে ও ডাউনলোড করতে পারেন।</li>
                  <li>২) <b className="text-slate-800">ইনভয়েস ও রসিদ</b> — পেমেন্ট নিশ্চিত হলে সেটিও অ্যাকাউন্টেই থাকে।</li>
                </ul>
                <p className="text-[10px] text-slate-500 font-semibold leading-relaxed mt-2">
                  অ্যাকাউন্ট সম্পূর্ণ ঐচ্ছিক — ছাড়াও জমা ও পেমেন্ট করা যায়, রিপোর্ট ফিরতি লিংকেই থাকে।
                </p>
              </div>
              <form onSubmit={handleAuth} className="space-y-4">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-800 uppercase tracking-wider ml-1">ইমেইল ঠিকানা</label>
                  <div className="relative">
                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-700" />
                    <input type="email" placeholder="example@email.com" className="w-full bg-slate-50 border border-slate-200 rounded-xl px-12 py-4 focus:ring-2 focus:ring-amber-500 outline-none transition-all text-slate-900" value={email} onChange={(e) => setEmail(e.target.value)} required />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-800 uppercase tracking-wider ml-1">পাসওয়ার্ড</label>
                  <div className="relative">
                    <Key className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-700" />
                    <input type="password" placeholder="••••••••" className="w-full bg-slate-50 border border-slate-200 rounded-xl px-12 py-4 focus:ring-2 focus:ring-amber-500 outline-none transition-all text-slate-900" value={password} onChange={(e) => setPassword(e.target.value)} required />
                  </div>
                </div>
                <button type="submit" disabled={isAuthLoading} className="w-full bg-slate-900 text-white px-6 py-4 rounded-xl font-bold hover:bg-slate-800 transition-all shadow-lg flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed mt-4">
                  {isAuthLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : (authMode === 'LOGIN' ? 'লগইন করুন' : 'অ্যাকাউন্ট তৈরি করুন')}
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {showToast && (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-[100] bg-slate-900 text-white px-6 py-3 rounded-xl shadow-2xl border border-amber-500 animate-bounce">
          {showToast}
        </div>
      )}
      
      <footer className="bg-slate-950/50 backdrop-blur-md text-slate-600 py-16 px-4 mt-auto border-t border-white/5">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-12 text-center md:text-left">
          <div className="space-y-4">
            <div className="flex items-center gap-2 justify-center md:justify-start">
              <ShieldCheck className="w-6 h-6 text-amber-500" />
              <h3 className="text-white font-black text-xl tracking-tight">{BENGALI_STRINGS.appName}</h3>
            </div>
            <p className="text-sm leading-relaxed max-w-xs mx-auto md:mx-0 font-medium">{BENGALI_STRINGS.tagline}</p>
          </div>
          <div>
            <h3 className="text-white font-bold text-lg mb-6 uppercase tracking-widest text-[12px] opacity-50">প্রয়োজনীয় লিংক</h3>
            <ul className="space-y-4 text-sm font-bold">
              <li><button onClick={() => goSection('pricing')} className="hover:text-amber-500 transition-colors uppercase tracking-tight">সেবা ও মূল্য</button></li>
              <li><button onClick={() => goSection('how')} className="hover:text-amber-500 transition-colors uppercase tracking-tight">কীভাবে কাজ করে</button></li>
              <li><button onClick={() => goSection('faq')} className="hover:text-amber-500 transition-colors uppercase tracking-tight">সাধারণ প্রশ্ন</button></li>
              <li><button onClick={() => setCurrentPage('LICENCE')} className="hover:text-amber-500 transition-colors uppercase tracking-tight">এজেন্সি যাচাই (ফ্রি)</button></li>
              <li><button onClick={() => setCurrentPage('AFFILIATE')} className="hover:text-amber-500 transition-colors uppercase tracking-tight">এফিলিয়েট প্রোগ্রাম</button></li>
              <li><button onClick={() => navigateToLegal('TERMS')} className="hover:text-amber-500 transition-colors uppercase tracking-tight">শর্তাবলী</button></li>
              <li><button onClick={() => navigateToLegal('PRIVACY')} className="hover:text-amber-500 transition-colors uppercase tracking-tight">প্রাইভেসি পলিসি</button></li>
              <li><button onClick={() => navigateToLegal('CONTACT')} className="hover:text-amber-500 transition-colors uppercase tracking-tight">যোগাযোগ</button></li>
            </ul>
          </div>
          <div>
            <h3 className="text-white font-bold text-lg mb-6 uppercase tracking-widest text-[12px] opacity-50">আপনার তথ্য আমাদের কাছে সুরক্ষিত</h3>
            <p className="text-sm leading-relaxed font-medium">আপনার নথি ও তথ্য শুধু আমাদের নিজস্ব সার্ভারে সংরক্ষিত থাকে — কারও কাছে বিক্রি বা শেয়ার করা হয় না। সাইন-আপ ছাড়া জমা দেওয়া ফাইল নির্দিষ্ট সময় পর স্বয়ংক্রিয়ভাবে মুছে যায়।</p>
            {(publicInfo?.contact?.phone || publicInfo?.contact?.whatsapp) && (
              <div className="mt-4 space-y-2 text-sm font-bold">
                {publicInfo?.contact?.whatsapp && (
                  <a href={`https://wa.me/${waNumber}`} target="_blank" rel="noreferrer" className="flex items-center gap-2 justify-center md:justify-start hover:text-emerald-400 transition-colors">
                    <MessageCircle className="w-4 h-4" /> হোয়াটসঅ্যাপ: {publicInfo.contact.whatsapp}
                  </a>
                )}
                {publicInfo?.contact?.phone && (
                  <a href={`tel:${String(publicInfo.contact.phone).replace(/[^0-9+]/g, '')}`} className="flex items-center gap-2 justify-center md:justify-start hover:text-amber-400 transition-colors">
                    <Phone className="w-4 h-4" /> ফোন: {publicInfo.contact.phone}
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
        <div className="max-w-7xl mx-auto mt-16 pt-8 border-t border-white/5 text-center text-[10px] font-bold uppercase tracking-[0.2em] opacity-40">
          © {new Date().getFullYear()} {BENGALI_STRINGS.appName}. সকল স্বত্ব সংরক্ষিত।
        </div>
      </footer>
    </div>
  );
};

export default App;