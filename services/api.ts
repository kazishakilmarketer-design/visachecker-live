/**
 * services/api.ts — সার্ভারের সাথে কথা বলার একমাত্র জায়গা।
 * আগে অ্যাপ সব ডেটা ব্রাউজারের localStorage-এ রাখত; এখন সব সার্ভারে।
 */
export type ApiError = { error: string };

/** পেমেন্টের ফলাফল গেস্টকে দেখানোর জন্য (server: DB.latestPaymentNotice) */
export type PaymentNotice = {
  type: "PAYMENT_CONFIRMED" | "PAYMENT_REJECTED";
  message: string;
  timestamp: number;
};


/* ── Meta Pixel ইভেন্ট (পিক্সেল 1605268214160947) ──
   অ্যাডের অপ্টিমাইজেশনের জন্য ফানেলের প্রতিটি ধাপ পাঠানো হয়। fbq না থাকলে চুপচাপ বাদ যায়। */
function fbTrack(event: string, params?: Record<string, any>) {
  try {
    const w: any = typeof window !== "undefined" ? window : null;
    if (w && typeof w.fbq === "function") w.fbq("track", event, params || {});
  } catch {
    /* পিক্সেল ব্লকড হলে অ্যাপ চলবে */
  }
}

const j = async <T = any>(res: Response): Promise<T> => {
  let body: any = null;
  try {
    body = await res.json();
  } catch {
    /* খালি বডি */
  }
  if (!res.ok) throw new Error((body && body.error) || `সার্ভার ত্রুটি (${res.status})`);
  return body as T;
};

const post = (url: string, data?: any) =>
  fetch(url, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: data === undefined ? undefined : JSON.stringify(data),
  });

const patch = (url: string, data: any) =>
  fetch(url, {
    method: "PATCH",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });

export const api = {
  /* ---- auth ---- */
  me: () => fetch("/api/auth/me", { credentials: "same-origin" }).then(j<{ user: any }>),
  login: (email: string, password: string) =>
    post("/api/auth/login", { email, password }).then(j<{ user: any }>),
  signup: (email: string, password: string, name?: string, mobile?: string) =>
    post("/api/auth/signup", { email, password, name, mobile }).then(j<{ user: any }>),
  logout: () => post("/api/auth/logout").then(j),
  changePassword: (current: string, next: string) =>
    post("/api/auth/password", { current, next }).then(j),

  /* ---- state ---- */
  state: () =>
    fetch("/api/state", { credentials: "same-origin" }).then(
      j<{
        user: any;
        docs: any[];
        reports: any[];
        notifications: any[];
        logs: any[];
        users: any[];
        invoices: any[];
        settings: any;
      }>
    ),

  /* ---- docs ---- */
  createDoc: (payload: {
    country: string;
    visaType: string;
    agencyName?: string;
    packageType: string;
    imageBase64: string;
  }) => post("/api/docs", payload).then(j<{ doc: any; licence: any }>),

  updateDoc: (id: string, updates: any) => patch(`/api/docs/${id}`, updates).then(j),
  payDoc: (id: string, transactionId: string) =>
    post(`/api/docs/${id}/pay`, { transactionId }).then(j),
  confirmPayment: (id: string) => post(`/api/docs/${id}/confirm-payment`).then(j),
  verifyPayment: (id: string, action: "approve" | "reject", reason?: string) =>
    post(`/api/docs/${id}/payment-verify`, { action, reason }).then(j),
  remind: (id: string) => post(`/api/docs/${id}/remind`).then(j),
  sendInvoice: (id: string) => post(`/api/docs/${id}/invoice`).then(j),
  aiAudit: (id: string) => post(`/api/docs/${id}/ai-audit`).then(j<{ result: any }>),
  saveReport: (id: string, payload: any) => post(`/api/docs/${id}/report`, payload).then(j),
  publishReport: (id: string) => post(`/api/docs/${id}/publish`).then(j),
  preliminary: (payload: {
    country: string;
    visaType: string;
    agencyName?: string;
    imageBase64: string;
  }) => post("/api/ai/preliminary", payload).then(j<{ result: any; note: string }>),

  /* ---- licence (পাবলিক) ---- */
  licenceCheck: (q: string) =>
    fetch(`/api/licence/check?q=${encodeURIComponent(q)}`, { credentials: "same-origin" })
      .then(j)
      .then((r: any) => {
        fbTrack("Search", { search_string: q, found: !!r?.found });
        return r;
      }),
  licenceStats: () => fetch("/api/licence/stats").then(j),
  licenceRefresh: () => post("/api/licence/refresh").then(j),

  /* ---- পাবলিক তথ্য (লগইন ছাড়া): দাম, যোগাযোগ, সরকারি হিসাব ---- */
  publicInfo: () =>
    fetch("/api/public").then(
      j<{
        packages: any[];
        contact: { phone: string; whatsapp: string; address: string };
        paymentNumber: string;
        paymentInstructions: string;
        licences: { total: number; active: number; notActive: number };
      }>
    ),

  /* ---- গেস্ট সাবমিশন (সাইন-আপ ছাড়া) ---- */
  guestCreateDoc: (payload: {
    country: string;
    visaType: string;
    agencyName?: string;
    phone: string;
    packageType: string;
    imageBase64: string;
  }) =>
    post("/api/docs/guest", payload).then(
      j<{
        doc: any;
        licence: any;
        preliminary: any;
        next: string;
        guestToken: string;
        paymentNumber?: string;
        paymentInstructions?: string;
      }>
    ).then((r: any) => {
      fbTrack("Lead", { content_name: payload.packageType || "audit", value: 0, currency: "BDT" });
      return r;
    }),
  guestDocs: () =>
    fetch("/api/guest/docs", { credentials: "same-origin" }).then(
      j<{ docs: any[]; token: string }>
    ),
  guestDoc: (token: string) =>
    fetch(`/api/guest/doc/${encodeURIComponent(token)}`).then(
      j<{
        doc: any;
        preliminary: any;
        fullUnlocked: boolean;
        /** অনুমোদন/বাতিলের সর্বশেষ খবর — গেস্ট নিজেও জানতে পারে */
        paymentNotice?: PaymentNotice | null;
        guestToken: string;
        paymentNumber?: string;
        paymentInstructions?: string;
        contact?: { phone: string; whatsapp: string };
      }>
    ),
  claimGuestDocs: () => post("/api/guest/claim").then(j<{ claimed: number }>),

  /* ---- গেস্ট পেমেন্ট (লগইন ছাড়াই TrxID জমা) ---- */
  guestPay: (docId: string, transactionId: string) =>
    post(`/api/docs/guest/${encodeURIComponent(docId)}/pay`, { transactionId }).then(
      j<{ doc: any; message: string }>
    ).then((r: any) => {
      const amt = Number(r?.doc?.amount || 0);
      fbTrack("InitiateCheckout", { value: amt, currency: "BDT" });
      return r;
    }),
  payStepView: (docId?: string) => post("/api/guest/pay-step-view", { docId }).then(j),

  /* ---- chat ---- */
  chat: (userId?: string) =>
    fetch(`/api/chat${userId ? `?userId=${encodeURIComponent(userId)}` : ""}`, {
      credentials: "same-origin",
    }).then(j<{ sessions: any[]; messages: any[] }>),
  sendChat: (text: string, userId?: string) => post("/api/chat", { text, userId }).then(j),
  chatRead: (userId: string) => post(`/api/chat/${userId}/read`).then(j),

  /* ---- নোটিফিকেশন ---- */
  readNotification: (id: string) => post(`/api/notifications/${id}/read`).then(j),

  /* ---- অ্যাডমিন ---- */
  users: () => fetch("/api/admin/users", { credentials: "same-origin" }).then(j<{ users: any[] }>),
  updateUser: (id: string, updates: any) => patch(`/api/admin/users/${id}`, updates).then(j),

  /* ---- অ্যাডমিন সেটিংস ---- */
  adminSettings: () => fetch("/api/admin/settings", { credentials: "same-origin" }).then(j<any>),
  saveSettings: (data: any) =>
    fetch("/api/admin/settings", {
      method: "PUT",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }).then(j<any>),
  smtpTest: (body?: any) => post("/api/admin/settings/smtp-test", body || {}).then(j),
  seoTest: () => post("/api/admin/settings/seo-test", {}).then(j),
  resetPackages: () => post("/api/admin/settings/packages/reset").then(j<any>),
  aiSelftest: () => fetch("/api/ai/selftest", { credentials: "same-origin" }).then(j<any>),
  ordersCsvUrl: () => "/api/admin/export/orders.csv",
  backupDbUrl: () => "/api/admin/backup/db",
  adminOverview: () =>
    fetch("/api/admin/overview", { credentials: "same-origin" }).then(
      j<{
        docsTotal: number;
        docsWeek: number;
        reportsTotal: number;
        reportsWeek: number;
        paidTotal: number;
        paidWeek: number;
        pendingVerification: number;
      }>
    ),

  /* ---- অ্যাডমিন: ফর্ম দিয়েছে কিন্তু টাকা দেয়নি + ফানেল ---- */
  adminUnpaid: () =>
    fetch("/api/admin/unpaid", { credentials: "same-origin" }).then(
      j<{
        count: number;
        docs: Array<{
          id: string;
          country: string;
          visaType: string;
          agencyName: string;
          phone: string;
          amount: number;
          createdAt: number;
          guest: boolean;
          email: string;
          waLink: string;
        }>;
      }>
    ),
  adminFunnel: () =>
    fetch("/api/admin/funnel", { credentials: "same-origin" }).then(
      j<{
        today: FunnelStage;
        last7: FunnelStage;
      }>
    ),

  /* ---- এফিলিয়েট (অংশগ্রহণকারীর নিজের পাতা) ---- */
  affiliateMe: () =>
    fetch("/api/affiliate/me", { credentials: "same-origin" }).then(j<any>),
  affiliateApply: (data: {
    name: string;
    phone: string;
    email?: string;
    channel: string;
    note?: string;
  }) => post("/api/affiliate/apply", data).then(j<any>),
  affiliateRequestPayout: (data: { method: string; accountNo: string }) =>
    post("/api/affiliate/request-payout", data).then(j<any>),

  /* ---- অ্যাডমিন: এফিলিয়েট ---- */
  adminAffiliates: () =>
    fetch("/api/admin/affiliates", { credentials: "same-origin" }).then(j<any>),
  adminAffiliateStatus: (id: string, status: string) =>
    post(`/api/admin/affiliates/${encodeURIComponent(id)}/status`, { status }).then(j<any>),
  adminAffiliateCode: (id: string, code: string) =>
    post(`/api/admin/affiliates/${encodeURIComponent(id)}/code`, { code }).then(j<any>),
  adminAffiliateRates: (data: {
    percent?: Record<string, number>;
    fixed?: Record<string, number>;
    minPayout?: number;
  }) => post("/api/admin/affiliates/rates", data).then(j<any>),
  adminAffiliateRecompute: () => post("/api/admin/affiliates/recompute", {}).then(j<any>),
  adminAffiliateApprove: (conversionId: string) =>
    post(`/api/admin/affiliates/conversions/${encodeURIComponent(conversionId)}/approve`, {}).then(j<any>),
  adminAffiliateReject: (conversionId: string, reason: string) =>
    post(`/api/admin/affiliates/conversions/${encodeURIComponent(conversionId)}/reject`, { reason }).then(j<any>),
  adminAffiliatePayoutPaid: (payoutId: string, data: { trxId?: string; note?: string }) =>
    post(`/api/admin/affiliates/payouts/${encodeURIComponent(payoutId)}/paid`, data).then(j<any>),
  adminAffiliatePayoutReject: (payoutId: string, reason: string) =>
    post(`/api/admin/affiliates/payouts/${encodeURIComponent(payoutId)}/reject`, { reason }).then(j<any>),
};

export interface FunnelStage {
  visitors: number;
  visitorsHits: number;
  guestSubmit: number;
  orderStart: number;
  formSubmitted: number;
  payStepSeen: number;
  trxidSubmit: number;
  paid: number;
}

export default api;
