
export enum UserRole {
  USER = 'USER',
  ADMIN = 'ADMIN'
}

export enum UserStatus {
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED'
}

export interface User {
  id: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  createdAt: number;
}

export enum AuditStatus {
  PENDING = 'PENDING',
  REVIEWING = 'REVIEWING',
  COMPLETED = 'COMPLETED',
  REJECTED = 'REJECTED'
}

export enum PaymentStatus {
  UNPAID = 'UNPAID',
  PENDING = 'PENDING',
  PENDING_VERIFICATION = 'PENDING_VERIFICATION',
  PAID = 'PAID'
}

export enum AuthenticityLevel {
  GENUINE = 'Genuine',
  SUSPICIOUS = 'Suspicious',
  FRAUD = 'Fraud'
}

export enum PackageType {
  REGULAR = 'REGULAR',
  EXPRESS = 'EXPRESS',
  EMBASSY = 'EMBASSY'
}

export interface PackageDetails {
  name: string;
  nameEn: string;
  price: number;
  time: string;
  timeSub: string;
  desc: string;
  tagline: string;
  badge?: string;
  badgeClass?: string;
  popular?: boolean;
  recommendedFor: string;
  inspectionDepth: string;
  supportLevel: string;
  certificateType: string;
  features: string[];
  highlightedFeatures?: string[];
}

export interface VisaDoc {
  id: string;
  userId: string;
  country: string;
  visaType: string;
  agencyName: string;
  isExpress: boolean;
  packageType: PackageType;
  status: AuditStatus;
  paymentStatus: PaymentStatus;
  transactionId?: string;
  amount?: number;
  createdAt: number;
  fileUrl?: string;
  customerEmail?: string;
}

export interface AuditReport {
  id: string;
  docId: string;
  score: number; // 0-100
  status: AuthenticityLevel;
  riskFactors: string[];
  findings: string;
  verifiedAt: number;
  reportId: string;
}

export interface SiteSettings {
  standardFee: number;
  expressFee: number;
}

export interface Notification {
  id: string;
  type: 'EXPRESS_SUBMISSION' | 'PAYMENT_RECEIVED' | 'PAYMENT_CONFIRMED' | 'AUDIT_COMPLETED' | 'PAYMENT_REMINDER' | 'INVOICE_SENT' | 'GUEST_SUBMISSION';
  message: string;
  timestamp: number;
  isRead: boolean;
  targetRole: UserRole;
  docId?: string;
  invoiceData?: {
    invoiceNo?: string;
    amount?: number;
    packageName?: string;
    txId?: string;
    userEmail?: string;
    /* এক-ক্লিক যোগাযোগ — অ্যাডমিন নোটিফিকেশনে কাস্টমারের নম্বর ও রেডি হোয়াটসঅ্যাপ লিংক */
    phone?: string;
    waLink?: string;
  };
}

export interface Invoice {
  invoiceNo: string;
  docId: string;
  userEmail: string;
  country: string;
  visaType: string;
  agencyName: string;
  packageType: PackageType;
  packageName: string;
  amount: number;
  transactionId: string;
  paymentStatus: PaymentStatus;
  paidAt: number;
  createdAt: number;
}

export interface AdminActionLog {
  id: string;
  adminEmail: string;
  action: string;
  details: string;
  timestamp: number;
  category: 'AI_GENERATION' | 'PAYMENT_VERIFICATION' | 'REPORT_APPROVAL' | 'SYSTEM';
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderEmail: string;
  senderRole: UserRole;
  text: string;
  timestamp: number;
  isRead: boolean;
}

export interface ChatSession {
  id: string; // userId
  userEmail: string;
  messages: ChatMessage[];
  lastMessageAt: number;
  unreadCount: number;
}
