import React from 'react';
import {
  ShieldCheck,
  Mail,
  Phone,
  MapPin,
  Scale,
  Lock,
  MessageSquare,
  AlertTriangle,
  Clock,
  MessageCircle,
  Trash2,
  Wallet,
  BadgeCheck,
  Landmark,
} from 'lucide-react';

interface LegalContentProps {
  type: 'TERMS' | 'PRIVACY' | 'CONTACT';
  /* অ্যাডমিন সেটিংসের ঠিকানা — খালি থাকলে প্লেসহোল্ডারই থাকে, বানানো ঠিকানা নয় */
  companyAddress?: string;
}

/* --- ছোট সহায়ক কম্পোনেন্ট (শুধু এই ফাইলের ভেতরে ব্যবহৃত) --- */

/* প্রকল্পের অনুমোদিত যোগাযোগ নম্বর — সাইটের কন্টাক্ট (settings.company_phone)-এর
   সঙ্গে একই। আগে এখানে একটি ভুয়া প্লেসহোল্ডার নম্বর বসানো ছিল, যা প্রকাশ্যে দেখা যেত। */
const COMPANY_PHONE_BN = '০১৭৩৮-২৩৯৮৪৬';

const SectionTitle: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h2 className="text-xl font-bold text-slate-900">{children}</h2>
);

/* মালিককে পরে পূরণ করতে হবে এমন তথ্য — ইচ্ছাকৃতভাবে চোখে পড়ার মতো দেখানো হয় */
const Placeholder: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="inline-block font-mono font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2 py-0.5 break-all">
    {children}
  </span>
);

const LastUpdated: React.FC = () => (
  <p className="text-slate-700 font-medium italic">সর্বশেষ আপডেট: সেপ্টেম্বর ২০২৬</p>
);

const LegalContent: React.FC<LegalContentProps> = ({ type, companyAddress }) => {
  if (type === 'TERMS') {
    return (
      <article className="prose prose-slate max-w-none animate-in fade-in slide-in-from-bottom-4 duration-500">
        <div className="flex items-center gap-3 mb-6">
          <Scale className="w-8 h-8 text-amber-500" />
          <h1 className="text-3xl font-black text-slate-900 mb-0">ব্যবহারের শর্তাবলী (Terms of Service)</h1>
        </div>
        <LastUpdated />
        <hr className="my-8 border-slate-100" />

        <p className="text-slate-700 leading-relaxed">
          অনুগ্রহ করে এই শর্তগুলো ভালোভাবে পড়ে নিন। আমাদের সেবা ব্যবহার করলে ধরে নেওয়া হবে যে আপনি এই শর্তগুলো মেনে নিয়েছেন।
        </p>

        <section className="space-y-6">
          <SectionTitle>১. আমাদের সেবা কী (What Our Service Is)</SectionTitle>
          <p className="text-slate-700 leading-relaxed">
            ভিসাচেকার বিডি একটি বেসরকারি প্রযুক্তি প্রতিষ্ঠান। আপনি আপনার ভিসা বা অন্য কোনো নথির ছবি আপলোড করেন। সেই ছবি
            বিশ্লেষণের জন্য গুগলের জেমিনি (Google Gemini) এপিআই-তে পাঠানো হয় এবং আমাদের সার্ভারে অডিট রিকোয়েস্টের সঙ্গে সংরক্ষণ
            করা হয়।
          </p>
          <p className="text-slate-700 leading-relaxed">এরপর আমরা একটি রিপোর্ট তৈরি করি, যেখানে থাকে:</p>
          <ul className="list-disc pl-6 space-y-2 text-slate-700 leading-relaxed">
            <li>সত্যতার স্কোর (০ থেকে ১০০)</li>
            <li>অবস্থা: প্রকৃত (Genuine), সন্দেহজনক (Suspicious) বা জাল (Fraud)</li>
            <li>ঝুঁকির কারণগুলো</li>
            <li>একটি লিখিত মতামত (ফলাফল)</li>
          </ul>
          <p className="text-slate-700 leading-relaxed">
            এছাড়া আমরা কোনো রিক্রুটিং এজেন্সির লাইসেন্স আছে কি নেই, তা সরকারের প্রকাশ্য তালিকা (oep.gov.bd — জনশক্তি কর্মসংস্থান
            ও প্রশিক্ষণ ব্যুরো) দেখে যাচাই করি।
          </p>

          <SectionTitle>২. আমাদের সেবা কী নয় (What Our Service Is Not)</SectionTitle>
          <p className="text-slate-700 leading-relaxed">
            আমরা কোনো দূতাবাস, কনস্যুলেট, সরকারি সংস্থা, রিক্রুটিং এজেন্সি বা ভিসা পরামর্শক প্রতিষ্ঠান নই।
          </p>
          <ul className="list-disc pl-6 space-y-2 text-slate-700 leading-relaxed">
            <li>আমরা ভিসা দিই না এবং কোনো ভিসার সিদ্ধান্তে প্রভাব ফেলতে পারি না।</li>
            <li>আমরা কোনো ভিসা পাওয়ার নিশ্চয়তা দিতে পারি না।</li>
            <li>আমাদের রিপোর্ট কোনো সরকারি কাগজ নয়।</li>
          </ul>

          <SectionTitle>৩. রিপোর্টের সীমাবদ্ধতা (Limitations of the Report)</SectionTitle>
          <p className="text-slate-700 leading-relaxed">
            আমাদের রিপোর্ট হলো কৃত্রিম বুদ্ধিমত্তার (AI) একটি মতামত এবং সরকারি প্রকাশ্য তথ্যের সমন্বয়।
          </p>
          <ul className="list-disc pl-6 space-y-2 text-slate-700 leading-relaxed">
            <li>আমরা কোনো দূতাবাস, ভিসা বা সরকারি ডাটাবেসের সঙ্গে মিলিয়ে যাচাই করি না।</li>
            <li>এটি কোনো আইনি গ্যারান্টি দেয় না।</li>
            <li>ছবির মান খারাপ হলে বা আলো কম হলে AI-এর ফলাফল ভিন্ন হতে পারে।</li>
            <li>একই নথির রিপোর্ট ভিন্ন সময়ে কিছুটা ভিন্ন আসতে পারে — এটি স্বাভাবিক।</li>
          </ul>

          <SectionTitle>৪. আপনার দায়িত্ব (Your Responsibility)</SectionTitle>
          <ul className="list-disc pl-6 space-y-2 text-slate-700 leading-relaxed">
            <li>আপনাকে শুধু নিজের আসল নথির ছবি আপলোড করতে হবে।</li>
            <li>
              নকল, এডিট করা বা জাল নথি আপলোড করা সম্পূর্ণ নিষিদ্ধ। এমন কিছু করলে আমরা অ্যাকাউন্ট বন্ধ করতে পারি এবং প্রয়োজনে
              আইনি ব্যবস্থা নিতে পারি।
            </li>
            <li>চূড়ান্ত সিদ্ধান্ত আপনার নিজের। রিপোর্ট দেখে টাকা দেওয়া, চুক্তি করা বা চাকরি ছাড়ার সিদ্ধান্ত আপনি নিজ দায়িত্বে নেবেন।</li>
            <li>প্রয়োজনে আপনি সরকারি দপ্তরে সরাসরি যোগাযোগ করে নিজে যাচাই করে নিন।</li>
          </ul>

          <SectionTitle>৫. এজেন্সি লাইসেন্স তথ্য (Agency Licence Information)</SectionTitle>
          <p className="text-slate-700 leading-relaxed">
            এজেন্সির লাইসেন্স সংক্রান্ত তথ্য আমরা সরকারের প্রকাশ্য তালিকা থেকে নিই। এটি আমাদের নিজের মতামত নয়। সরকার তালিকা
            হালনাগাদ করলে তথ্যও বদলাতে পারে, তাই সিদ্ধান্তের আগে আপনি নিজে oep.gov.bd-তে দেখে নিন।
          </p>

          <SectionTitle>৬. পেমেন্ট ও রিপোর্ট প্রকাশ (Payment and Report Delivery)</SectionTitle>
          <p className="text-slate-700 leading-relaxed">
            আপনি বিকাশ মার্চেন্ট পেমেন্ট (Payment) করে ফি পাঠিয়ে ট্রানজেকশন আইডি দেবেন। আমাদের একজন অ্যাডমিন নিজে হাতে পেমেন্ট যাচাই করার পর
            রিপোর্ট প্রকাশ করা হয়। তাই রিপোর্ট পেতে কিছুটা সময় লাগতে পারে।
          </p>
          <p className="text-slate-700 leading-relaxed">
            সর্বোচ্চ প্যাকেজে অবসরপ্রাপ্ত একজন ইমিগ্রেশন অফিসার আমাদের সঙ্গে যুক্ত হয়ে হাতে হাতে রিভিউ করেন। এই সেবা শুধু সেই
            প্যাকেজেই পাওয়া যায়।
          </p>

          <SectionTitle>৭. ফেরত (রিফান্ড) নীতি (Refund Policy)</SectionTitle>
          <ul className="list-disc pl-6 space-y-2 text-slate-700 leading-relaxed">
            <li>টেকনিক্যাল সমস্যার কারণে আমরা রিপোর্ট দিতে না পারলে পুরো ফি ফেরত দেওয়া হবে।</li>
            <li>ভুলে বা অপ্রয়োজনীয়ভাবে পেমেন্ট হয়ে গেলে, রিপোর্ট প্রকাশের আগে জানালে টাকা ফেরত দেওয়া হবে।</li>
            <li>কাগজটি যাচাই করা সম্ভব না হলে কোনো ফি নেওয়া হয় না।</li>
            <li>রিপোর্টে দেওয়া তথ্য ভুল প্রমাণ হলে <b>পেমেন্টের ২৪ ঘণ্টার মধ্যে</b> জানালে ফি ফেরত দেওয়া হবে।</li>
            <li>
              ফেরত চাইলে পেমেন্টের ২৪ ঘণ্টার মধ্যে যোগাযোগের ইমেইলে (<Placeholder>support@visacheckerbd.com</Placeholder>) অনুরোধ
              করুন। আপনার অর্ডার নম্বর ও ট্রানজেকশন আইডি লিখুন।
            </li>
          </ul>
          <p className="text-slate-700 leading-relaxed">
            অনুরোধ পেয়ে আমরা বিষয়টি যাচাই করি। ফেরত প্রযোজ্য হলে আমরা জানিয়ে দিই এবং কত দিনের মধ্যে টাকা ফিরবে তা জানাই।
            ফেরত সাধারণত আপনার বিকাশ নম্বরেই পাঠানো হয়।
          </p>

          <div className="bg-amber-50 p-6 rounded-2xl border border-amber-100 flex items-start gap-4 text-slate-900">
            <AlertTriangle className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
            <p className="text-sm font-bold text-amber-900 mb-0">
              আমাদের রিপোর্ট একটি AI-ভিত্তিক মতামত — কোনো সরকারি সত্যায়ন নয়। কোনো ভিসা পাবেন কি পাবেন না, তার কোনো গ্যারান্টি
              এই রিপোর্টে নেই।
            </p>
          </div>

          <SectionTitle>৮. শর্ত পরিবর্তনের অধিকার (Right to Update These Terms)</SectionTitle>
          <p className="text-slate-700 leading-relaxed">
            আমরা যেকোনো সময় এই শর্তাবলী পরিবর্তন বা হালনাগাদ করার অধিকার রাখি। বড় কোনো পরিবর্তন হলে আমরা ওয়েবসাইটে জানিয়ে দেব।
            উপরের "সর্বশেষ আপডেট" তারিখ দেখে নিতে পারেন। পরিবর্তনের পর সেবা ব্যবহার করলে নতুন শর্তে আপনার সম্মতি ধরে নেওয়া হবে।
          </p>

          <SectionTitle>৯. প্রযোজ্য আইন (Governing Law)</SectionTitle>
          <p className="text-slate-700 leading-relaxed">
            এই শর্তাবলী বাংলাদেশের আইন অনুযায়ী পরিচালিত ও ব্যাখ্যা করা হবে। কোনো বিরোধ দেখা দিলে তা বাংলাদেশের আদালতে নিষ্পত্তি
            হবে।
          </p>
        </section>
      </article>
    );
  }

  if (type === 'PRIVACY') {
    return (
      <article className="prose prose-slate max-w-none animate-in fade-in slide-in-from-bottom-4 duration-500">
        <div className="flex items-center gap-3 mb-6">
          <Lock className="w-8 h-8 text-blue-500" />
          <h1 className="text-3xl font-black text-slate-900 mb-0">প্রাইভেসি পলিসি (Privacy Policy)</h1>
        </div>
        <LastUpdated />
        <hr className="my-8 border-slate-100" />

        <p className="text-slate-700 leading-relaxed">
          আপনি আমাদের যে নথির ছবি দেন, সেটি অত্যন্ত সংবেদনশীল তথ্য। তাই আমরা কী তথ্য নিই, সেটি কোথায় যায় আর কতদিন রাখি — সব
          পরিষ্কারভাবে নিচে লিখেছি।
        </p>

        <section className="space-y-6">
          <SectionTitle>১. আমরা কী কী তথ্য সংগ্রহ করি (What Personal Data We Collect)</SectionTitle>
          <ul className="list-disc pl-6 space-y-2 text-slate-700 leading-relaxed">
            <li>নাম, ইমেইল ঠিকানা ও মোবাইল নম্বর</li>
            <li>আপনার আপলোড করা নথির ছবি (ভিসা, পাসপোর্ট বা অন্য কাগজ)</li>
            <li>পেমেন্টের ট্রানজেকশন আইডি এবং যে বিকাশ মার্চেন্ট অ্যাকাউন্টে টাকা পাঠিয়েছেন</li>
            <li>আইপি ঠিকানা, ব্রাউজারের তথ্য ও লগ ডেটা — শুধু নিরাপত্তা রক্ষা ও সমস্যা সমাধানের জন্য</li>
          </ul>

          <SectionTitle>২. নথির ছবি কোথায় যায় (Where Document Images Go)</SectionTitle>
          <p className="text-slate-700 leading-relaxed">
            আপনার আপলোড করা ছবি বিশ্লেষণের জন্য গুগলের জেমিনি (Google Gemini) এপিআই-তে পাঠানো হয়। গুগল সেখানকার নিজের নীতিমালা
            অনুযায়ী এই ডেটা প্রক্রিয়া করে। একই ছবি আমাদের সার্ভারেও অডিট রিকোয়েস্টের সঙ্গে সংরক্ষণ করা হয়।
          </p>

          <SectionTitle>৩. ছবি কীভাবে সংরক্ষণ করা হয় (How We Store Your Images)</SectionTitle>
          <p className="text-slate-700 leading-relaxed">
            নথির ছবি সংবেদনশীল তথ্য। তাই এগুলো শুধু অনুমোদিত ও সীমিত সংখ্যক কর্মী দেখতে পারেন (restricted access)। রিপোর্ট তৈরির
            জন্য প্রয়োজনীয় কাজ ছাড়া ছবিগুলো আর কোথাও ব্যবহার করা হয় না।
          </p>

          <SectionTitle>৪. তথ্য কতদিন রাখা হয় (How Long We Keep Your Data)</SectionTitle>
          <ul className="list-disc pl-6 space-y-2 text-slate-700 leading-relaxed">
            <li>রিপোর্ট প্রকাশের পর সাধারণত [৩০] দিন পর্যন্ত আপনার নথির ছবি ও রেকর্ড রাখা হয়।</li>
            <li>এরপর ছবিগুলো আমাদের সিস্টেম থেকে মুছে ফেলা হয়।</li>
            <li>পেমেন্টের হিসাব ও লেনদেনের রেকর্ড আইনি ও হিসাবরক্ষণের প্রয়োজনে কিছুটা বেশি দিন রাখতে হয়।</li>
          </ul>

          <SectionTitle>৫. আপনার তথ্য মুছে ফেলার অনুরোধ (Request Deletion of Your Data)</SectionTitle>
          <p className="text-slate-700 leading-relaxed">
            আপনি যেকোনো সময় আপনার তথ্য মুছে ফেলার অনুরোধ করতে পারেন। ইমেইল করুন{' '}
            <Placeholder>support@visacheckerbd.com</Placeholder> এই ঠিকানায়।
          </p>
          <ul className="list-disc pl-6 space-y-2 text-slate-700 leading-relaxed">
            <li>ইমেইলের বিষয় (Subject) লিখুন: Data Deletion Request</li>
            <li>যে ইমেইল বা মোবাইল নম্বর দিয়ে অর্ডার করেছিলেন, সেটি লিখুন</li>
            <li>আমরা পরিচয় যাচাই করে [৭] কর্মদিবসের মধ্যে আপনার ছবি ও ব্যক্তিগত তথ্য মুছে দেব</li>
            <li>যে রেকর্ড আইন অনুযায়ী রাখতে হয়, সেটি কেন রাখা হচ্ছে তা আমরা আপনাকে জানিয়ে দেব</li>
          </ul>

          <SectionTitle>৬. তৃতীয় পক্ষের কাছে তথ্য বিক্রি করা হয় না (We Do Not Sell Your Data)</SectionTitle>
          <p className="text-slate-700 leading-relaxed">
            আমরা আপনার ব্যক্তিগত তথ্য বা নথির ছবি কোনো তৃতীয় পক্ষের কাছে বিক্রি করি না। বিজ্ঞাপনের কোম্পানির কাছেও দিই না।
          </p>
          <p className="text-slate-700 leading-relaxed">শুধু দুটি ক্ষেত্রে তথ্য শেয়ার হয়:</p>
          <ul className="list-disc pl-6 space-y-2 text-slate-700 leading-relaxed">
            <li>ছবি বিশ্লেষণের জন্য গুগলের জেমিনি এপিআই</li>
            <li>আইন বা সরকারি কর্তৃপক্ষের বাধ্যতামূলক অনুরোধ</li>
          </ul>

          <SectionTitle>৭. নিরাপত্তা (Security)</SectionTitle>
          <p className="text-slate-700 leading-relaxed">
            আপনার তথ্য সুরক্ষিত রাখতে আমরা কারিগরি ও প্রশাসনিক ব্যবস্থা নিই। তবে ইন্টারনেটে শতভাগ নিরাপত্তার নিশ্চয়তা কেউ দিতে
            পারে না — সেটি আমরা সৎভাবে বলে দিচ্ছি।
          </p>

          <div className="bg-blue-50 p-6 rounded-2xl border border-blue-100 mt-8 flex items-start gap-4 text-slate-900">
            <ShieldCheck className="w-6 h-6 text-blue-600 shrink-0 mt-0.5" />
            <p className="text-sm font-bold text-blue-900 mb-0">
              আমরা আপনার গোপনীয়তাকে সম্মান করি। নথির ছবি সীমিত অনুমোদিত অ্যাকসেসের অধীনে রাখা হয় এবং কোনো অবস্থাতেই বিক্রি করা
              হয় না। মুছে ফেলার অনুরোধ করলে আমরা সেটি সময়মতো সম্পন্ন করি।
            </p>
          </div>
        </section>
      </article>
    );
  }

  return (
    <article className="animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex items-center gap-3 mb-8">
        <MessageSquare className="w-8 h-8 text-green-500" />
        <h1 className="text-3xl font-black text-slate-900 mb-0">যোগাযোগ (Contact Us)</h1>
      </div>

      <p className="text-slate-700 font-medium italic">সর্বশেষ আপডেট: সেপ্টেম্বর ২০২৬</p>
      <hr className="my-8 border-slate-100" />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="space-y-8">
          <p className="text-slate-700 leading-relaxed font-medium">
            আপনার কোনো প্রশ্ন, সমস্যা বা অভিযোগ থাকলে নিচের যেকোনো মাধ্যমে যোগাযোগ করতে পারেন। আমরা নিজে উত্তর দিই, তাই ইমেইল
            সবচেয়ে নির্ভরযোগ্য উপায়।
          </p>

          <div className="space-y-6">
            <div className="flex items-start gap-4">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-slate-900">
                <Mail className="w-6 h-6 text-slate-600" />
              </div>
              <div>
                <p className="text-[10px] font-black text-slate-700 uppercase tracking-widest mb-1">ইমেইল (Email)</p>
                <p className="font-bold text-slate-900">
                  <Placeholder>support@visacheckerbd.com</Placeholder>
                </p>
              </div>
            </div>

            <div className="flex items-start gap-4">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-slate-900">
                <Phone className="w-6 h-6 text-slate-600" />
              </div>
              <div>
                <p className="text-[10px] font-black text-slate-700 uppercase tracking-widest mb-1">ফোন (Phone)</p>
                <p className="font-bold text-slate-900">{COMPANY_PHONE_BN}</p>
              </div>
            </div>

            <div className="flex items-start gap-4">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-slate-900">
                <MessageCircle className="w-6 h-6 text-slate-600" />
              </div>
              <div>
                <p className="text-[10px] font-black text-slate-700 uppercase tracking-widest mb-1">হোয়াটসঅ্যাপ (WhatsApp)</p>
                <p className="font-bold text-slate-900">{COMPANY_PHONE_BN}</p>
              </div>
            </div>

            <div className="flex items-start gap-4">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-slate-900">
                <MapPin className="w-6 h-6 text-slate-600" />
              </div>
              <div>
                <p className="text-[10px] font-black text-slate-700 uppercase tracking-widest mb-1">অফিস ঠিকানা (Office Address)</p>
                <p className="font-bold text-slate-900">
                  {companyAddress && companyAddress.trim() ? (
                    companyAddress.trim()
                  ) : (
                    <Placeholder>[বাসা/ফ্লোর, রোড, এলাকা, ঢাকা-XXXX, বাংলাদেশ]</Placeholder>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-4">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-slate-900">
                <Clock className="w-6 h-6 text-slate-600" />
              </div>
              <div>
                <p className="text-[10px] font-black text-slate-700 uppercase tracking-widest mb-1">
                  সহায়তার সময় (Support Hours)
                </p>
                <p className="font-bold text-slate-900">
                  <Placeholder>[শনিবার – বৃহস্পতিবার, সকাল ১০টা – সন্ধ্যা ৬টা]</Placeholder>
                </p>
                <p className="text-sm text-slate-600 mt-1">শুক্রবার বন্ধ।</p>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-8">
          <div className="bg-slate-50 p-8 rounded-[2.5rem] border border-slate-100 text-slate-900">
            <h3 className="text-lg font-bold text-slate-900 mb-4">উত্তর পেতে কত সময় লাগে (Response Time)</h3>
            <ul className="space-y-3 text-sm text-slate-700 leading-relaxed font-medium">
              <li>ইমেইলে সাধারণত <Placeholder>[১]</Placeholder> কর্মদিবসের মধ্যে উত্তর দেওয়া হয়।</li>
              <li>ফোন বা হোয়াটসঅ্যাপে সহায়তার সময়ে সাধারণত <Placeholder>[২৪ ঘণ্টার]</Placeholder> মধ্যে উত্তর দেওয়া হয়।</li>
              <li>ভিড় বেশি হলে বা ছুটির দিনে একটু দেরি হতে পারে।</li>
            </ul>
          </div>

          <div className="bg-amber-50 p-8 rounded-[2.5rem] border border-amber-100 text-slate-900">
            <h3 className="text-lg font-bold text-amber-900 mb-4 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-600" /> মেসেজ পাঠানোর আগে (Before You Write)
            </h3>
            <ul className="space-y-3 text-sm text-amber-900 leading-relaxed font-medium">
              <li>আপনার অর্ডার নম্বর ও পেমেন্টের ট্রানজেকশন আইডি লিখুন।</li>
              <li>সমস্যা হলে স্ক্রিনশট দিলে দ্রুত সমাধান হয়।</li>
              <li>আমাদের সেবা ভিসার নিশ্চয়তা দেয় না — এই বিষয়ে আমরা কোনো প্রতিশ্রুতি দিতে পারি না।</li>
              <li>
                তথ্য মুছে ফেলার অনুরোধের জন্য বিষয় লিখুন: Data Deletion Request (ঠিকানা:{' '}
                <Placeholder>support@visacheckerbd.com</Placeholder>)
              </li>
            </ul>
          </div>

          <div className="bg-white p-8 rounded-[2.5rem] border border-slate-100 shadow-sm text-slate-900">
            <h3 className="text-lg font-bold text-slate-900 mb-4">অফিসিয়াল যাচাইয়ের ঠিকানা (Official Verification)</h3>
            <div className="space-y-4 text-sm text-slate-700 leading-relaxed font-medium">
              <div className="flex items-start gap-3">
                <Landmark className="w-5 h-5 text-slate-500 shrink-0 mt-0.5" />
                <p className="mb-0">
                  জনশক্তি কর্মসংস্থান ও প্রশিক্ষণ ব্যুরো (BMET) — এজেন্সির লাইসেন্স যাচাই: oep.gov.bd
                </p>
              </div>
              <div className="flex items-start gap-3">
                <BadgeCheck className="w-5 h-5 text-slate-500 shrink-0 mt-0.5" />
                <p className="mb-0">ভিসা সংক্রান্ত চূড়ান্ত তথ্যের জন্য সংশ্লিষ্ট দূতাবাসে সরাসরি যোগাযোগ করুন।</p>
              </div>
              <div className="flex items-start gap-3">
                <Wallet className="w-5 h-5 text-slate-500 shrink-0 mt-0.5" />
                <p className="mb-0">
                  পেমেন্ট গ্রহণ করা হয় শুধু বিকাশ মার্চেন্ট পেমেন্টে (Send Money বা Cash Out নয়)। অফিসিয়াল নম্বর:{' '}
                  <span className="font-bold text-slate-900">{COMPANY_PHONE_BN}</span>
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-10 bg-slate-900 text-white p-6 rounded-2xl flex items-start gap-4">
        <ShieldCheck className="w-6 h-6 text-emerald-400 shrink-0 mt-0.5" />
        <p className="text-sm font-medium leading-relaxed mb-0 text-slate-100">
          ভিসাচেকার বিডি একটি বেসরকারি প্রযুক্তি প্রতিষ্ঠান। আমরা কোনো দূতাবাস, কনস্যুলেট বা সরকারি সংস্থা নই এবং কোনো ভিসার
          সিদ্ধান্তে প্রভাব ফেলতে পারি না।
        </p>
      </div>
    </article>
  );
};

export default LegalContent;
