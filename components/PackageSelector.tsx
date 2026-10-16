import React, { useState } from 'react';
import { PackageType, PackageDetails } from '../types';
import { BENGALI_STRINGS } from '../constants';
import { 
  Check, CheckCircle2, Clock, Zap, ShieldCheck, FileText, Sparkles, 
  Crown, ArrowRight, Layers, Flame, SlidersHorizontal, X, HelpCircle,
  Building2, BadgeCheck, ShieldAlert, Award
} from 'lucide-react';

interface PackageSelectorProps {
  selectedPackage?: PackageType;
  onSelectPackage?: (type: PackageType) => void;
  variant?: 'modal' | 'dashboard';
  onApplyWithPackage?: (type: PackageType) => void;
}

export const PackageSelector: React.FC<PackageSelectorProps> = ({
  selectedPackage = PackageType.EXPRESS,
  onSelectPackage,
  variant = 'modal',
  onApplyWithPackage
}) => {
  const [showComparison, setShowComparison] = useState(false);
  const [expandedPackage, setExpandedPackage] = useState<PackageType | null>(null);

  const packages = [
    { type: PackageType.REGULAR, details: BENGALI_STRINGS.packages.REGULAR },
    { type: PackageType.EXPRESS, details: BENGALI_STRINGS.packages.EXPRESS },
    { type: PackageType.EMBASSY, details: BENGALI_STRINGS.packages.EMBASSY }
  ];

  const handleSelect = (pkgType: PackageType) => {
    if (onSelectPackage) {
      onSelectPackage(pkgType);
    }
  };

  const handleApply = (pkgType: PackageType) => {
    if (onApplyWithPackage) {
      onApplyWithPackage(pkgType);
    } else if (onSelectPackage) {
      onSelectPackage(pkgType);
    }
  };

  const getPackageIcon = (type: PackageType, isSelected: boolean) => {
    switch (type) {
      case PackageType.REGULAR:
        return (
          <div className={`p-3 rounded-2xl transition-all ${isSelected ? 'bg-slate-900 text-white shadow-md' : 'bg-slate-100 text-slate-700'}`}>
            <FileText className="w-5 h-5" />
          </div>
        );
      case PackageType.EXPRESS:
        return (
          <div className={`p-3 rounded-2xl transition-all ${isSelected ? 'bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/30' : 'bg-amber-100 text-amber-800'}`}>
            <Zap className="w-5 h-5 fill-current" />
          </div>
        );
      case PackageType.EMBASSY:
        return (
          <div className={`p-3 rounded-2xl transition-all ${isSelected ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30' : 'bg-blue-100 text-blue-800'}`}>
            <Crown className="w-5 h-5" />
          </div>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Header and Comparison Trigger */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-1 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-sm md:text-base font-black text-slate-900 tracking-tight">
              {variant === 'modal' ? 'অডিট প্যাকেজ নির্বাচন করুন' : 'অডিট সার্ভিস প্যাকেজসমূহ'}
            </h3>
            <span className="bg-slate-100 text-slate-700 text-[10px] font-black uppercase px-2 py-0.5 rounded-full">
              ৩টি প্যাকেজ
            </span>
          </div>
          <p className="text-xs text-slate-600 font-medium mt-0.5">
            আপনার নথিপত্রের ধরন ও সময়ের অগ্রাধিকার অনুযায়ী উপযুক্ত প্যাকেজটি বেছে নিন
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowComparison(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 hover:border-slate-300 transition-all cursor-pointer group shrink-0"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-amber-500 group-hover:rotate-45 transition-transform" />
          <span>প্যাকেজ তুলনা দেখুন</span>
        </button>
      </div>

      {/* Package Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 lg:gap-6 items-stretch">
        {packages.map(({ type, details }) => {
          const isSelected = selectedPackage === type;
          const isPopular = details.popular;
          const isEmbassy = type === PackageType.EMBASSY;

          return (
            <div
              key={type}
              id={`package-card-${type.toLowerCase()}`}
              onClick={() => variant === 'modal' && handleSelect(type)}
              className={`relative rounded-3xl transition-all duration-300 flex flex-col justify-between overflow-hidden cursor-pointer group ${
                isSelected && variant === 'modal'
                  ? isEmbassy
                    ? 'border-2 border-blue-600 bg-blue-50/20 shadow-xl ring-4 ring-blue-500/10'
                    : isPopular
                    ? 'border-2 border-amber-500 bg-amber-50/20 shadow-xl ring-4 ring-amber-500/10'
                    : 'border-2 border-slate-900 bg-slate-50/50 shadow-xl ring-4 ring-slate-900/10 text-slate-900'
                  : 'border-2 border-slate-200/80 bg-white hover:border-slate-300 hover:shadow-lg text-slate-900'
              }`}
            >
              {/* Top Highlight Badge */}
              {details.badge && (
                <div className="absolute top-0 right-0 left-0 flex justify-end px-5 pt-3 pointer-events-none">
                  <span className={`inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full border shadow-sm ${details.badgeClass}`}>
                    {isPopular && <Flame className="w-3 h-3 text-amber-700 animate-pulse" />}
                    {isEmbassy && <Award className="w-3 h-3 text-blue-700" />}
                    {details.badge}
                  </span>
                </div>
              )}

              <div className="p-6 md:p-7 flex flex-col flex-1">
                {/* Header: Icon, Name, Tagline */}
                <div className="flex items-start justify-between gap-3 mb-4 mt-2">
                  <div className="flex items-center gap-3">
                    {getPackageIcon(type, isSelected)}
                    <div>
                      <h4 className="font-black text-slate-900 text-base md:text-lg tracking-tight leading-snug">
                        {details.name}
                      </h4>
                      <p className="text-[11px] text-slate-600 font-bold uppercase tracking-wider">
                        {details.nameEn}
                      </p>
                    </div>
                  </div>

                  {/* Radio / Selection Indicator for Modal */}
                  {variant === 'modal' && (
                    <div className="shrink-0 mt-1">
                      {isSelected ? (
                        <div className={`w-6 h-6 rounded-full flex items-center justify-center text-white shadow-sm ${
                          isEmbassy ? 'bg-blue-600' : isPopular ? 'bg-amber-500 text-slate-950' : 'bg-slate-900'
                        }`}>
                          <Check className="w-4 h-4 stroke-[3]" />
                        </div>
                      ) : (
                        <div className="w-6 h-6 rounded-full border-2 border-slate-300 group-hover:border-slate-400 bg-white text-slate-900" />
                      )}
                    </div>
                  )}
                </div>

                {/* Tagline / Subtitle */}
                <p className="text-xs text-slate-700 font-medium leading-relaxed mb-5 min-h-[36px]">
                  {details.desc}
                </p>

                {/* Price Section */}
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 mb-5 text-slate-900">
                  <div className="flex items-baseline justify-between">
                    <div>
                      <div className="flex items-baseline gap-1">
                        <span className="text-3xl font-black text-slate-950 tracking-tight">
                          ৳ {details.price.toLocaleString()}
                        </span>
                        <span className="text-xs font-bold text-slate-600">/ আবেদন</span>
                      </div>
                      <p className="text-[10px] text-slate-600 font-medium mt-0.5">
                        এককালীন ফি • কোনো গোপন চার্জ নেই
                      </p>
                    </div>

                    {/* SLA Badge */}
                    <div className="text-right">
                      <div className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-black text-xs shadow-sm ${
                        isPopular ? 'bg-amber-100 text-amber-900 border border-amber-200' :
                        isEmbassy ? 'bg-blue-100 text-blue-900 border border-blue-200' :
                        'bg-white text-slate-800 border border-slate-200'
                      }`}>
                        <Clock className="w-3.5 h-3.5" />
                        <span>{details.time}</span>
                      </div>
                      <p className="text-[9px] text-slate-600 font-bold uppercase mt-1">
                        {details.timeSub}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Key Features List */}
                <div className="space-y-2.5 flex-1 mb-6">
                  <p className="text-[10px] font-black text-slate-600 uppercase tracking-widest">
                    প্যাকেজে যা যা অন্তর্ভুক্ত:
                  </p>
                  <ul className="space-y-2">
                    {details.features.map((feature, fIdx) => (
                      <li key={fIdx} className="flex items-start gap-2.5 text-xs text-slate-700 font-medium leading-normal">
                        <div className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                          isEmbassy ? 'bg-blue-100 text-blue-700' :
                          isPopular ? 'bg-amber-100 text-amber-800' :
                          'bg-slate-100 text-slate-700'
                        }`}>
                          <Check className="w-3 h-3 stroke-[2.5]" />
                        </div>
                        <span className={details.highlightedFeatures?.includes(feature) ? 'font-black text-slate-900' : 'text-slate-700'}>
                          {feature}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Recommended For Box */}
                <div className="pt-3 border-t border-slate-100 mb-5">
                  <div className="flex items-start gap-2 text-[11px] text-slate-600">
                    <HelpCircle className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-slate-800 font-bold">কাদের জন্য:</strong> {details.recommendedFor}
                    </span>
                  </div>
                </div>

                {/* Action Button */}
                {variant === 'dashboard' ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleApply(type);
                    }}
                    className={`w-full py-3.5 px-4 rounded-2xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all active:scale-95 shadow-sm ${
                      isPopular
                        ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-amber-500/20 shadow-md'
                        : isEmbassy
                        ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-600/20 shadow-md'
                        : 'bg-slate-900 hover:bg-slate-800 text-white'
                    }`}
                  >
                    <span>এই প্যাকেজে আবেদন করুন</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSelect(type)}
                    className={`w-full py-3 px-4 rounded-2xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all ${
                      isSelected
                        ? isEmbassy
                          ? 'bg-blue-600 text-white shadow-md'
                          : isPopular
                          ? 'bg-amber-500 text-slate-950 shadow-md'
                          : 'bg-slate-900 text-white shadow-md'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    {isSelected ? (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>প্যাকেজটি নির্বাচিত</span>
                      </>
                    ) : (
                      <span>এই প্যাকেজটি নির্বাচন করুন</span>
                    )}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Comparison Modal */}
      {showComparison && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md z-[300] flex items-center justify-center p-4">
          <div className="bg-white rounded-[2rem] w-full max-w-4xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200 flex flex-col max-h-[90vh] text-slate-900">
            {/* Modal Header */}
            <div className="bg-slate-900 p-6 text-white flex justify-between items-center shrink-0">
              <div className="flex items-center gap-3">
                <div className="bg-amber-500 p-2 rounded-xl text-slate-950">
                  <SlidersHorizontal className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-black tracking-tight">অডিট প্যাকেজের তুলনা — এক নজরে</h3>
                  <p className="text-xs text-slate-400 font-medium">কোন প্যাকেজে কী পাবেন, স্পষ্ট করে দেখে নিন</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowComparison(false)}
                className="text-slate-400 hover:text-white bg-slate-800 p-2 rounded-full transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Comparison Table */}
            <div className="p-6 overflow-y-auto custom-scrollbar flex-1">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b-2 border-slate-100">
                      <th className="p-4 font-black text-slate-400 uppercase tracking-wider w-1/4">ফিচার ও মানদণ্ড</th>
                      {packages.map(({ type, details }) => (
                        <th key={type} className={`p-4 font-black text-center w-1/4 ${details.popular ? 'bg-amber-50/50 rounded-t-2xl' : ''}`}>
                          <div className="text-sm font-black text-slate-900">{details.name}</div>
                          <div className="text-lg font-black text-amber-600 mt-1">৳ {details.price.toLocaleString()}</div>
                          <div className="text-[10px] text-slate-500 font-bold uppercase mt-0.5">{details.time}</div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    <tr>
                      <td className="p-4 font-bold text-slate-900">রিপোর্ট পেতে সময়</td>
                      <td className="p-4 text-center font-bold text-slate-700">২৪ ঘণ্টা</td>
                      <td className="p-4 text-center font-black text-amber-600 bg-amber-50/30">মাত্র ২ ঘণ্টা</td>
                      <td className="p-4 text-center font-black text-blue-600">১২ ঘণ্টা</td>
                    </tr>
                    <tr>
                      <td className="p-4 font-bold text-slate-900">নথির AI বিশ্লেষণ</td>
                      <td className="p-4 text-center text-slate-600 font-medium">স্কোর, অবস্থা ও ঝুঁকির কারণ</td>
                      <td className="p-4 text-center font-bold text-slate-900 bg-amber-50/30">বিস্তারিত বিশ্লেষণ + ব্যাখ্যা</td>
                      <td className="p-4 text-center font-black text-slate-900">বিস্তারিত বিশ্লেষণ + ব্যাখ্যা</td>
                    </tr>
                    <tr>
                      <td className="p-4 font-bold text-slate-900">পেমেন্টের আগে ফ্রি প্রাথমিক স্ক্যান</td>
                      <td className="p-4 text-center text-green-600"><Check className="w-4 h-4 mx-auto" /></td>
                      <td className="p-4 text-center text-green-600 bg-amber-50/30"><Check className="w-4 h-4 mx-auto stroke-[3]" /></td>
                      <td className="p-4 text-center text-green-600"><Check className="w-4 h-4 mx-auto stroke-[3]" /></td>
                    </tr>
                    <tr>
                      <td className="p-4 font-bold text-slate-900">সরকারি oep.gov.bd (BMET) লাইসেন্স মিলিয়ে দেখা</td>
                      <td className="p-4 text-center text-green-600"><Check className="w-4 h-4 mx-auto" /></td>
                      <td className="p-4 text-center text-green-600 bg-amber-50/30"><Check className="w-4 h-4 mx-auto stroke-[3]" /></td>
                      <td className="p-4 text-center text-green-600"><Check className="w-4 h-4 mx-auto stroke-[3]" /></td>
                    </tr>
                    <tr>
                      <td className="p-4 font-bold text-slate-900">একজন মানুষের রিভিউ</td>
                      <td className="p-4 text-center text-slate-600">স্ট্যান্ডার্ড রিভিউ</td>
                      <td className="p-4 text-center font-bold text-slate-800 bg-amber-50/30">অগ্রাধিকার রিভিউ</td>
                      <td className="p-4 text-center text-blue-700 font-bold">অবসরপ্রাপ্ত ইমিগ্রেশন অফিসারের নিজ হাতে রিভিউ</td>
                    </tr>
                    <tr>
                      <td className="p-4 font-bold text-slate-900">রিপোর্ট ডাউনলোড ও প্রিন্ট</td>
                      <td className="p-4 text-center text-green-600"><Check className="w-4 h-4 mx-auto" /></td>
                      <td className="p-4 text-center text-green-600 bg-amber-50/30"><Check className="w-4 h-4 mx-auto stroke-[3]" /></td>
                      <td className="p-4 text-center text-green-600"><Check className="w-4 h-4 mx-auto stroke-[3]" /></td>
                    </tr>
                    <tr>
                      <td className="p-4 font-bold text-slate-900">ড্যাশবোর্ড চ্যাট সাপোর্ট</td>
                      <td className="p-4 text-center text-slate-600">স্ট্যান্ডার্ড সাপোর্ট</td>
                      <td className="p-4 text-center font-bold text-amber-700 bg-amber-50/30">অগ্রাধিকার সাপোর্ট</td>
                      <td className="p-4 text-center font-black text-blue-700">অগ্রাধিকার + বিশেষজ্ঞের মন্তব্য</td>
                    </tr>
                    <tr>
                      <td className="p-4 font-bold text-slate-900">দূতাবাসের অনুমোদন / সরকারি সিল / ভিসার নিশ্চয়তা</td>
                      <td className="p-4 text-center text-slate-400 font-semibold" colSpan={3}>— কোনো প্যাকেজেই নেই (আমরা দূতাবাস বা সরকারি সংস্থা নই)</td>
                    </tr>
                  </tbody>
                  <tfoot>
                    <tr>
                      <td className="p-4"></td>
                      {packages.map(({ type, details }) => (
                        <td key={type} className={`p-4 text-center ${details.popular ? 'bg-amber-50/50 rounded-b-2xl' : ''}`}>
                          <button
                            type="button"
                            onClick={() => {
                              setShowComparison(false);
                              if (variant === 'modal') {
                                handleSelect(type);
                              } else {
                                handleApply(type);
                              }
                            }}
                            className={`w-full py-2.5 px-3 rounded-xl font-black text-xs uppercase tracking-wider transition-all ${
                              selectedPackage === type && variant === 'modal'
                                ? 'bg-green-600 text-white'
                                : details.popular
                                ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                                : type === PackageType.EMBASSY
                                ? 'bg-blue-600 hover:bg-blue-700 text-white'
                                : 'bg-slate-900 hover:bg-slate-800 text-white'
                            }`}
                          >
                            {selectedPackage === type && variant === 'modal' ? 'নির্বাচিত ✓' : 'এই প্যাকেজটি নিন'}
                          </button>
                        </td>
                      ))}
                    </tr>
                  </tfoot>
                </table>
              </div>
              <p className="text-[11px] text-slate-500 mt-4 leading-relaxed text-center">
                মনে রাখুন: আমাদের রিপোর্ট AI বিশ্লেষণ ও সরকারি প্রকাশ্য তথ্যের ভিত্তিতে একটি মতামত — কোনো সরকারি সত্যায়ন, দূতাবাসের অনুমোদন বা ভিসার নিশ্চয়তা নয়।
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PackageSelector;
