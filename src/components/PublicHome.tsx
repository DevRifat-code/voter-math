import { useState } from 'react';
import {
  Play,
  Video,
  FileText,
  Calculator,
  Palette,
  Music,
  MapPin,
  BookOpen,
  ClipboardList,
  CreditCard,
  ShieldCheck,
  CalendarClock,
  ChevronDown,
  MessageCircle,
  Phone,
  Volume2,
  Check,
  Send,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  BRAND_INFO,
  type AppView,
  type SampleCategory,
  type SampleVideoItem,
} from '../types/app';
import { FAQ_ITEMS } from '../data/guideData';
import { IMG_CANDIDATE_POSTER } from '../data/samples';
import {
  UP_ELECTION_MILESTONES,
  getDhakaDaysRemaining,
  toBengaliDigits,
} from '../utils/electionMath';
import { OrderFormSection } from './OrderFormSection';

interface Props {
  samples: SampleVideoItem[];
  onOpenSample: (sample: SampleVideoItem) => void;
  onNavigate: (view: AppView) => void;
  selectedSampleCode: string;
  selectedQuantity: string;
  onSelectQuantity: (qty: string) => void;
  currentUid?: string;
}

const CATEGORY_TABS: Array<{ id: SampleCategory; label: string }> = [
  { id: 'member', label: 'মেম্বার' },
  { id: 'chairman', label: 'চেয়ারম্যান' },
  { id: 'woman', label: 'নারী সদস্য' },
];

export function PublicHome({
  samples,
  onOpenSample,
  onNavigate,
  selectedSampleCode,
  selectedQuantity,
  onSelectQuantity,
  currentUid,
}: Props) {
  const [sampleTab, setSampleTab] = useState<SampleCategory>('member');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const visibleSamples = samples
    .filter((s) => s.category === sampleTab)
    .sort((a, b) => a.orderIndex - b.orderIndex);

  const heroSample = samples[0];

  const scrollTo = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const handleChoosePackage = (qty: string) => {
    onSelectQuantity(qty);
    scrollTo('order');
  };

  const symbolDays = getDhakaDaysRemaining('2027-01-04');
  const voteDays = getDhakaDaysRemaining('2027-01-21');

  return (
    <div className="space-y-2">
      {/* 2. Deadline Strip */}
      <div className="bg-[#006A4E] dark:bg-[#0E3526] text-white">
        <div className="max-w-6xl mx-auto px-4 py-2.5 flex flex-col sm:flex-row sm:flex-wrap items-center justify-center gap-x-4 gap-y-0.5 text-center text-sm sm:text-base">
          <span className="font-semibold">
            প্রতীক বরাদ্দ ৪ জানুয়ারি ২০২৭
            <strong className="text-[#F2A900] ml-1.5 tabular-nums animate-countdown-pulse inline-block">
              ({symbolDays > 0 ? `${toBengaliDigits(symbolDays)} দিন বাকি` : 'চলমান'})
            </strong>
          </span>
          <span aria-hidden="true" className="hidden sm:inline opacity-60">·</span>
          <span className="font-semibold">
            ১ম ধাপের ভোট ২১ জানুয়ারি ২০২৭
            <strong className="text-[#F2A900] ml-1.5 tabular-nums animate-countdown-pulse inline-block">
              ({voteDays > 0 ? `${toBengaliDigits(voteDays)} দিন বাকি` : 'ভোটের দিন'})
            </strong>
          </span>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4">
        {/* 3. Hero Section */}
        <section className="py-8 md:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <div className="lg:col-span-7 space-y-5">
            <p className="inline-block rounded-full bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D] px-4 py-1.5 text-sm font-bold">
              ইউনিয়ন পরিষদ নির্বাচন ২০২৭ — চেয়ারম্যান, মেম্বার ও সংরক্ষিত নারী সদস্য
            </p>

            <h1 className="text-[38px] sm:text-5xl lg:text-[58px] font-extrabold leading-[1.15] text-[#1A1A1A] dark:text-white">
              পোস্টার নয়, প্রচার এখন{' '}
              <span className="text-[#D32F2F] dark:text-[#EF5350]">ভিডিওতে</span>
            </h1>

            <p className="text-lg sm:text-xl text-[#4A4A4A] dark:text-[#C5D4CB] max-w-2xl leading-relaxed">
              ছবি, এলাকার সমস্যা আর প্রতিশ্রুতি দিয়ে Facebook ও WhatsApp প্রচার ভিডিও এবং দুই কণ্ঠে নির্বাচনী গান — এক দিনে ডেলিভারি।
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => scrollTo('order')}
                className="rounded-full bg-[#006A4E] hover:bg-[#00523C] dark:bg-[#19C37D] dark:hover:bg-[#12A368] text-white dark:text-[#0B1F17] font-extrabold text-base px-7 py-3.5 min-h-[52px] inline-flex items-center gap-2 transition active:scale-95 cursor-pointer shadow-sm"
              >
                <Video className="w-5 h-5" />
                ভিডিও অর্ডার করুন
              </button>
              <button
                type="button"
                onClick={() => scrollTo('video')}
                className="rounded-full border-2 border-[#006A4E] dark:border-[#19C37D] text-[#006A4E] dark:text-[#19C37D] hover:bg-[#E6F4EA] dark:hover:bg-[#16372A] font-bold text-base px-7 py-3.5 min-h-[52px] inline-flex items-center gap-2 transition active:scale-95 cursor-pointer"
              >
                <Play className="w-5 h-5" />
                নমুনা দেখুন ({toBengaliDigits(samples.length)}টি)
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-2 text-sm text-[#555555] dark:text-[#B6C7BE]">
              <button type="button" onClick={() => onNavigate('guide')} className="hover:text-[#006A4E] underline-offset-4 hover:underline cursor-pointer">
                ভোট কবে ও গাইড
              </button>
              <span aria-hidden="true">·</span>
              <button type="button" onClick={() => onNavigate('song')} className="hover:text-[#006A4E] underline-offset-4 hover:underline cursor-pointer">
                প্রচার গান স্টুডিও
              </button>
              <span aria-hidden="true">·</span>
              <button type="button" onClick={() => onNavigate('tools')} className="hover:text-[#006A4E] underline-offset-4 hover:underline cursor-pointer">
                ভোটার স্লিপ ও সব টুল
              </button>
            </div>

            {/* Auto-updating milestones */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-3">
              {UP_ELECTION_MILESTONES.map((m) => {
                const d = getDhakaDaysRemaining(m.isoDate);
                return (
                  <div
                    key={m.id}
                    className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-3"
                  >
                    <p className="text-xs font-semibold text-[#555555] dark:text-[#B6C7BE] truncate">{m.label}</p>
                    <p className="text-sm font-extrabold text-[#1A1A1A] dark:text-white mt-0.5 tabular-nums">{m.dateLabelBn}</p>
                    <p className={`text-xs font-bold mt-0.5 tabular-nums ${d >= 0 ? 'text-[#D32F2F] dark:text-[#EF5350]' : 'text-[#006A4E] dark:text-[#19C37D]'}`}>
                      {d > 0 ? `${toBengaliDigits(d)} দিন বাকি` : d === 0 ? 'আজই' : 'সম্পন্ন'}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Mobile phone vertical 9:16 video preview featuring the real candidate poster */}
          <div className="lg:col-span-5 flex justify-center">
            <button
              type="button"
              onClick={() => heroSample && onOpenSample(heroSample)}
              aria-label="নমুনা ভিডিও কণ্ঠসহ চালু করুন"
              className="group relative w-[278px] sm:w-[310px] aspect-[9/16] rounded-[34px] p-2.5 bg-[#122B21] shadow-2xl border-4 border-[#006A4E]/30 transition hover:-translate-y-1 cursor-pointer text-left"
            >
              <div className="relative w-full h-full rounded-[26px] overflow-hidden bg-white flex flex-col">
                <div className="px-2.5 pt-2.5 pb-1.5 flex items-center justify-between text-[11px] font-bold bg-[#006A4E] text-white shrink-0">
                  <span className="bg-[#F2A900] text-[#1A1A1A] px-2 py-0.5 rounded-full tabular-nums">
                    নমুনা M-01 · ০:৪৫
                  </span>
                  <span className="bg-black/35 text-white px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                    <Volume2 className="w-3 h-3" /> কণ্ঠসহ
                  </span>
                </div>

                <div className="flex-1 min-h-0 bg-white p-1.5 flex items-center justify-center overflow-hidden">
                  <img
                    src={IMG_CANDIDATE_POSTER}
                    alt="মোঃ আবু রায়হান — ফুটবল মার্কা নির্বাচনী পোস্টার"
                    className="w-full h-full object-contain group-hover:scale-[1.02] transition duration-500"
                  />
                </div>

                <div className="bg-[#006A4E] px-3 py-2.5 flex items-center gap-2.5 text-white shrink-0">
                  <span className="w-9 h-9 rounded-full bg-[#F2A900] text-[#1A1A1A] flex items-center justify-center shrink-0 shadow-sm group-hover:scale-105 transition">
                    <Play className="w-4 h-4 ml-0.5 fill-current" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-extrabold truncate">মোঃ আবু রায়হান · ফুটবল</p>
                    <p className="text-[10px] text-[#E6F4EA] truncate">কণ্ঠসহ ভিডিও ডেমো চালু করুন</p>
                  </div>
                </div>
              </div>
            </button>
          </div>
        </section>

        {/* 4. "কী করতে চান?" Grid */}
        <section className="py-10">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#1A1A1A] dark:text-white mb-5">
            কী করতে চান?
          </h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {[
              { icon: Video, title: 'প্রচার ভিডিও', desc: 'পরিচিতি, প্রতিশ্রুতি ও মার্কা ভিডিও', action: () => scrollTo('video'), tint: 'bg-[#006A4E]/10 text-[#006A4E] dark:text-[#19C37D]' },
              { icon: FileText, title: 'ভোটার স্লিপ', desc: 'CSV থেকে A4 কাটার লাইনসহ স্লিপ', action: () => onNavigate('slip'), tint: 'bg-[#D32F2F]/10 text-[#D32F2F] dark:text-[#EF5350]' },
              { icon: Calculator, title: 'ভোটার হিসাব', desc: 'আমার/ভাবছে/কঠিন ও জয়ের লক্ষ্য', action: () => onNavigate('counter'), tint: 'bg-[#F2A900]/15 text-[#9A6B00] dark:text-[#F5B82E]' },
              { icon: Palette, title: 'ডিজাইন মেকার', desc: 'লিফলেট, ব্যানার ও Facebook পোস্ট', action: () => onNavigate('design'), tint: 'bg-[#006A4E]/10 text-[#006A4E] dark:text-[#19C37D]' },
            ].map((card) => (
              <button
                key={card.title}
                type="button"
                onClick={card.action}
                className="min-h-[120px] rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4 sm:p-5 text-left hover:-translate-y-0.5 hover:border-[#006A4E] transition shadow-sm cursor-pointer flex flex-col justify-between gap-2"
              >
                <div className={`w-11 h-11 rounded-2xl flex items-center justify-center ${card.tint}`}>
                  <card.icon className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-lg font-extrabold text-[#1A1A1A] dark:text-white">{card.title}</h3>
                  <p className="text-xs sm:text-sm text-[#555555] dark:text-[#B6C7BE] leading-snug mt-0.5">{card.desc}</p>
                </div>
              </button>
            ))}
          </div>

          {/* Secondary tool links row */}
          <div className="mt-4 flex flex-wrap gap-2">
            {[
              { icon: Music, label: 'প্রচার গান', view: 'song' as AppView },
              { icon: Users, label: 'পাড়া কালেকশন', view: 'para' as AppView },
              { icon: CreditCard, label: 'কর্মী আইডি কার্ড', view: 'idcard' as AppView },
              { icon: ShieldCheck, label: 'প্রতিশ্রুতি ট্র্যাকার', view: 'promise' as AppView },
              { icon: MapPin, label: 'ডিজিটাল ম্যাপ', view: 'map' as AppView },
              { icon: BookOpen, label: 'তথ্য ও গাইড', view: 'guide' as AppView },
              { icon: ClipboardList, label: 'খাতা (৬টি)', view: 'khata' as AppView },
              { icon: CalendarClock, label: 'পোস্ট শিডিউল', view: 'posts' as AppView },
            ].map((t) => (
              <button
                key={t.view}
                type="button"
                onClick={() => onNavigate(t.view)}
                className="min-h-[44px] rounded-full bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] hover:border-[#006A4E] px-4 py-2 text-sm font-semibold text-[#1A1A1A] dark:text-white inline-flex items-center gap-2 transition cursor-pointer whitespace-nowrap"
              >
                <t.icon className="w-4 h-4 text-[#006A4E] dark:text-[#19C37D]" />
                {t.label}
              </button>
            ))}
          </div>
        </section>

        {/* 5. Sample Video Gallery (#video) */}
        <section id="video" className="scroll-mt-24 py-12">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
            <div>
              <p className="text-sm font-bold text-[#006A4E] dark:text-[#19C37D]">
                কণ্ঠ ও মিউজিকসহ {toBengaliDigits(samples.length)}টি নমুনা স্লট
              </p>
              <h2 className="text-3xl md:text-4xl font-extrabold text-[#1A1A1A] dark:text-white">
                নমুনা প্রচার ভিডিও
              </h2>
            </div>

            <div className="inline-flex p-1 rounded-full bg-[#E6F4EA] dark:bg-[#16372A] self-start sm:self-auto">
              {CATEGORY_TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSampleTab(t.id)}
                  className={`rounded-full px-4 sm:px-5 py-2 min-h-[40px] text-sm font-bold transition whitespace-nowrap cursor-pointer ${
                    sampleTab === t.id
                      ? 'bg-[#006A4E] text-white dark:bg-[#19C37D] dark:text-[#0B1F17] shadow-sm'
                      : 'text-[#1A1A1A] dark:text-[#DCE6DE] hover:text-[#006A4E]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Featured Real Candidate Poster Showcase */}
          {heroSample && (
            <div className="mb-8 rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-4 sm:p-6 shadow-sm grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
              <div className="md:col-span-4 flex justify-center">
                <button
                  type="button"
                  onClick={() => onOpenSample(heroSample)}
                  className="w-full max-w-[230px] rounded-2xl overflow-hidden bg-white border border-[#DCE6DE] p-1.5 shadow-sm hover:shadow-md transition cursor-pointer"
                >
                  <img
                    src={IMG_CANDIDATE_POSTER}
                    alt="মোঃ আবু রায়হান — মূল পোস্টার"
                    className="w-full h-auto object-contain rounded-xl"
                  />
                </button>
              </div>
              <div className="md:col-span-8 space-y-3">
                <p className="inline-block rounded-full bg-[#E6F4EA] dark:bg-[#16372A] text-[#006A4E] dark:text-[#19C37D] px-3 py-1 text-xs font-bold">
                  প্রার্থীর মূল পোস্টার ও প্রস্তুতকৃত প্রচার
                </p>
                <h3 className="text-2xl sm:text-3xl font-extrabold text-[#1A1A1A] dark:text-white">
                  মোঃ আবু রায়হান <span className="text-[#D32F2F] dark:text-[#EF5350]">(ফুটবল মার্কা)</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm text-[#4A4A4A] dark:text-[#C5D4CB]">
                  <p><strong className="text-[#1A1A1A] dark:text-white">ইউনিয়ন:</strong> ০২ নং পলাশবাড়ী ইউনিয়ন</p>
                  <p><strong className="text-[#1A1A1A] dark:text-white">ওয়ার্ড ও পদ:</strong> ০৯ নং ওয়ার্ড · সাধারণ সদস্য</p>
                  <p><strong className="text-[#1A1A1A] dark:text-white">ভোটের তারিখ:</strong> ২১ জানুয়ারি ২০২৭ইং</p>
                  <p><strong className="text-[#1A1A1A] dark:text-white">প্রচারে:</strong> ০৯ নং ওয়ার্ড এর সর্বস্তরের এলাকাবাসী</p>
                </div>
                <p className="text-xs text-[#666666] dark:text-[#9AB0A3]">
                  মুদ্রণে: পুনম প্রিন্টার্স, কালাইহাট, সেতাবগঞ্জ, দিনাজপুর। (পোস্টারের তথ্য অনুযায়ী ভিডিও ও গান প্রিভিউ যুক্ত করা হয়েছে)
                </p>
                <div className="flex flex-wrap gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => onOpenSample(heroSample)}
                    className="rounded-full bg-[#006A4E] hover:bg-[#005740] text-white font-bold px-5 py-2.5 min-h-[44px] inline-flex items-center gap-2 text-sm cursor-pointer"
                  >
                    <Play className="w-4 h-4" /> কণ্ঠসহ ভিডিও শুনুন
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('song')}
                    className="rounded-full border-2 border-[#006A4E] dark:border-[#19C37D] text-[#006A4E] dark:text-[#19C37D] hover:bg-[#E6F4EA] dark:hover:bg-[#16372A] font-bold px-5 py-2.5 min-h-[44px] inline-flex items-center gap-2 text-sm cursor-pointer"
                  >
                    <Music className="w-4 h-4" /> প্রচার গান শুনুন
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
            {visibleSamples.map((sample) => {
              const isPoster = sample.thumbnailUrl.includes('/assets/aistudio/');
              return (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => onOpenSample(sample)}
                  className={`group relative aspect-[9/16] rounded-2xl overflow-hidden text-left shadow-sm border border-[#DCE6DE] dark:border-[#214738] hover:-translate-y-1 transition cursor-pointer ${
                    isPoster ? 'bg-white' : 'bg-[#0F241B]'
                  }`}
                >
                  <img
                    src={sample.thumbnailUrl}
                    alt={`${sample.code} ${sample.title}`}
                    referrerPolicy="no-referrer"
                    className={`w-full h-full transition duration-500 ${
                      isPoster
                        ? 'object-contain bg-white pt-8 pb-16 px-1.5'
                        : 'object-cover group-hover:scale-105'
                    }`}
                  />
                  {!isPoster && (
                    <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-transparent to-black/88" />
                  )}

                  <div className="absolute top-2.5 inset-x-2.5 flex items-center justify-between text-[11px] font-bold">
                    <span className="bg-[#F2A900] text-[#1A1A1A] px-2 py-0.5 rounded-full tabular-nums shadow-sm">
                      {sample.code}
                    </span>
                    <span className="bg-black/70 text-white px-2 py-0.5 rounded-full tabular-nums">
                      {sample.duration}
                    </span>
                  </div>

                  {!isPoster && (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className="w-12 h-12 rounded-full bg-[#006A4E]/90 text-white flex items-center justify-center border border-white/70 group-hover:scale-110 transition">
                        <Play className="w-5 h-5 ml-0.5" />
                      </span>
                    </div>
                  )}

                  <div className={`absolute bottom-0 inset-x-0 p-2.5 space-y-1.5 ${isPoster ? 'bg-[#0F241B]/95' : ''}`}>
                    <div className="rounded-xl bg-[#D32F2F] px-2.5 py-1.5 flex items-center justify-between gap-1.5">
                      <div className="min-w-0">
                        <p className="text-[10px] text-white/90 truncate">{sample.type}</p>
                        <p className="text-xs font-extrabold text-white truncate">{sample.candidateDemo}</p>
                      </div>
                      <span className="text-[10px] font-extrabold bg-[#F2A900] text-[#1A1A1A] px-1.5 py-0.5 rounded shrink-0">
                        {sample.symbolDemo}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-white/95 line-clamp-1 px-0.5">
                      {sample.title}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* 6. How It Works (3 steps) */}
        <section className="py-12">
          <div className="text-center mb-8">
            <h2 className="text-3xl md:text-4xl font-extrabold text-[#1A1A1A] dark:text-white">
              কীভাবে কাজ করে
            </h2>
            <p className="text-base text-[#555555] dark:text-[#B6C7BE] mt-1">মাত্র ৩টি সহজ ধাপে আপনার প্রচার ভিডিও</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              { step: '১', title: 'পাঠান', desc: 'প্রার্থীর নাম, পরিষ্কার ছবি, মার্কা ও এলাকার কথা ফর্ম অথবা WhatsApp ভয়েস মেসেজে পাঠান।', icon: Send },
              { step: '২', title: 'আমরা বানাই', desc: 'বাংলা লেখা, পরিষ্কার কণ্ঠ, ম্যাপ, ডিজাইন ও গান মিলিয়ে এক দিনে ভিডিও তৈরি করি।', icon: Sparkles },
              { step: '৩', title: 'দেখে টাকা দিন', desc: 'আগে ভিডিওর প্রিভিউ দেখবেন, বানান ও মান নিশ্চিত হলে তারপর পেমেন্ট করবেন।', icon: Check },
            ].map((item) => (
              <div
                key={item.step}
                className="rounded-3xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] p-6 space-y-3 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="w-11 h-11 rounded-2xl bg-[#006A4E] text-white font-extrabold text-xl flex items-center justify-center tabular-nums">
                    {item.step}
                  </span>
                  <item.icon className="w-6 h-6 text-[#F2A900]" />
                </div>
                <h3 className="text-2xl font-extrabold text-[#1A1A1A] dark:text-white">{item.title}</h3>
                <p className="text-base text-[#555555] dark:text-[#B6C7BE]">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 7. Packages (NO prices, NO fake stats) */}
        <section className="py-12">
          <div className="text-center mb-8">
            <h2 className="text-3xl md:text-4xl font-extrabold text-[#1A1A1A] dark:text-white">
              ভিডিও প্যাকেজ
            </h2>
            <p className="text-base text-[#555555] dark:text-[#B6C7BE] mt-1">
              আপনার প্রচারের প্রয়োজন অনুযায়ী পরিমাণ বেছে নিন
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                qty: '১টি ভিডিও',
                title: '১টি ভিডিও',
                sub: 'পরিচিতি অথবা প্রতীক প্রকাশের জন্য উপযুক্ত',
                features: ['9:16 মোবাইল ভিডিও ফরম্যাট', 'প্রার্থীর ছবি, নাম ও মার্কা', 'বাংলা কণ্ঠ ও ব্যাকগ্রাউন্ড মিউজিক', 'Facebook ও WhatsApp রেডি'],
                highlighted: false,
              },
              {
                qty: '৫টি ভিডিও',
                title: '৫টি ভিডিও',
                sub: 'সম্পূর্ণ প্রচারণার জন্য সেরা পরিকল্পনা',
                features: ['পরিচিতি, প্রতিশ্রুতি, সমস্যা ও ভোটের ডাক', 'এলাকার নাম ও সমস্যা অনুযায়ী আলাদা স্ক্রিপ্ট', 'দুই কণ্ঠে প্রচার গানের সুবিধা যুক্ত করা যায়', 'সংশোধন ও দ্রুত ডেলিভারি'],
                highlighted: true,
              },
              {
                qty: '১০টি ভিডিও',
                title: '১০টি ভিডিও',
                sub: 'চেয়ারম্যান ও বড় প্রচারণার জন্য পূর্ণ সেট',
                features: ['সব ধরনের ক্যাম্পেইন ও উৎসব শুভেচ্ছা', 'ওয়ার্ডভিত্তিক আলাদা বার্তা', 'প্রচার গান + ম্যাপ ও তথ্য ভিডিও', 'নিয়মিত কনটেন্ট পরামর্শ'],
                highlighted: false,
              },
            ].map((pkg) => (
              <div
                key={pkg.title}
                className={`rounded-3xl p-6 flex flex-col justify-between shadow-sm ${
                  pkg.highlighted
                    ? 'bg-white dark:bg-[#122B21] border-2 border-[#006A4E] dark:border-[#19C37D] relative'
                    : 'bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738]'
                }`}
              >
                <div>
                  {pkg.highlighted && (
                    <span className="inline-block rounded-full bg-[#F2A900] text-[#1A1A1A] text-xs font-extrabold px-3 py-1 mb-3">
                      বেশি নেওয়া হয়
                    </span>
                  )}
                  <h3 className="text-2xl font-extrabold text-[#1A1A1A] dark:text-white">{pkg.title}</h3>
                  <p className="text-sm text-[#555555] dark:text-[#B6C7BE] mt-1">{pkg.sub}</p>
                  <p className="mt-4 rounded-2xl bg-[#E6F4EA] dark:bg-[#16372A] px-4 py-3 text-sm font-bold text-[#006A4E] dark:text-[#19C37D] tabular-nums">
                    দাম জানতে WhatsApp করুন: {BRAND_INFO.phonePrimary}
                  </p>
                  <ul className="mt-5 space-y-2.5 text-sm text-[#1A1A1A] dark:text-[#E7F0EA]">
                    {pkg.features.map((f) => (
                      <li key={f} className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-[#006A4E] dark:text-[#19C37D] shrink-0 mt-1" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => handleChoosePackage(pkg.qty)}
                  className={`mt-6 w-full rounded-full py-3.5 min-h-[48px] font-bold transition cursor-pointer ${
                    pkg.highlighted
                      ? 'bg-[#006A4E] hover:bg-[#00523C] dark:bg-[#19C37D] dark:text-[#0B1F17] text-white'
                      : 'border-2 border-[#006A4E] dark:border-[#19C37D] text-[#006A4E] dark:text-[#19C37D] hover:bg-[#E6F4EA] dark:hover:bg-[#16372A]'
                  }`}
                >
                  এই প্যাকেজ বেছে নিন
                </button>
              </div>
            ))}
          </div>

          {/* Honest Notice Panel */}
          <div className="mt-6 rounded-3xl bg-[#E6F4EA] dark:bg-[#16372A] border border-[#006A4E]/20 p-6">
            <h3 className="text-lg font-extrabold text-[#006A4E] dark:text-[#19C37D] mb-2">
              আমাদের সৎ কথা
            </h3>
            <ul className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm text-[#1A1A1A] dark:text-[#E7F0EA]">
              <li className="flex items-start gap-2">
                <Check className="w-4 h-4 text-[#006A4E] dark:text-[#19C37D] shrink-0 mt-1" />
                <span>আমরা কখনো নির্বাচনে জয়ের গ্যারান্টি দিই না — সুন্দর প্রচারণা পৌঁছে দিই।</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="w-4 h-4 text-[#006A4E] dark:text-[#19C37D] shrink-0 mt-1" />
                <span>আগে আমাদের নমুনা ভিডিও কণ্ঠসহ দেখে তারপর সিদ্ধান্ত নিন।</span>
              </li>
              <li className="flex items-start gap-2">
                <Check className="w-4 h-4 text-[#006A4E] dark:text-[#19C37D] shrink-0 mt-1" />
                <span>একই ইউনিয়নের প্রতিদ্বন্দ্বী প্রার্থীর তথ্য অন্য কারো সাথে শেয়ার করা হয় না।</span>
              </li>
            </ul>
          </div>
        </section>

        {/* 8. Order Form */}
        <OrderFormSection
          selectedSampleCode={selectedSampleCode}
          selectedQuantity={selectedQuantity}
          currentUid={currentUid}
        />

        {/* 9. FAQ Accordion */}
        <section className="py-12 max-w-3xl mx-auto">
          <div className="text-center mb-8">
            <h2 className="text-3xl md:text-4xl font-extrabold text-[#1A1A1A] dark:text-white">
              সাধারণ প্রশ্নোত্তর (FAQ)
            </h2>
          </div>
          <div className="space-y-3">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className="rounded-2xl bg-white dark:bg-[#122B21] border border-[#DCE6DE] dark:border-[#214738] overflow-hidden"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full px-5 py-4 min-h-[56px] flex items-center justify-between gap-4 text-left font-bold text-[#1A1A1A] dark:text-white cursor-pointer"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`w-5 h-5 shrink-0 text-[#006A4E] dark:text-[#19C37D] transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 text-base text-[#555555] dark:text-[#B6C7BE] border-t border-[#DCE6DE]/60 dark:border-[#214738] pt-3">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* 10. Footer */}
      <footer className="mt-10 bg-[#0F291E] text-[#E7F0EA] border-t border-[#214738]">
        <div className="max-w-6xl mx-auto px-4 py-10 grid grid-cols-1 md:grid-cols-3 gap-6">
          <div>
            <h3 className="text-2xl font-extrabold text-white">{BRAND_INFO.name}</h3>
            <p className="text-sm text-[#B6C7BE] mt-1">{BRAND_INFO.englishName}</p>
            <p className="text-sm text-[#B6C7BE] mt-3 space-y-0.5">
              <span className="block">পরিচালনায়: {BRAND_INFO.operator}</span>
              <span className="block">{BRAND_INFO.address}</span>
            </p>
          </div>
          <div className="space-y-2">
            <h4 className="font-bold text-white">যোগাযোগ ও WhatsApp</h4>
            <a
              href={`tel:${BRAND_INFO.phonePrimary.replace(/-/g, '')}`}
              className="flex items-center gap-2 text-lg font-bold text-[#F2A900] tabular-nums"
            >
              <Phone className="w-5 h-5" />
              {BRAND_INFO.phonePrimary}
            </a>
            <a
              href={`tel:${BRAND_INFO.phoneSecondary.replace(/-/g, '')}`}
              className="flex items-center gap-2 text-base font-semibold text-[#E7F0EA] tabular-nums"
            >
              <Phone className="w-4 h-4" />
              {BRAND_INFO.phoneSecondary}
            </a>
            <a
              href={`https://wa.me/${BRAND_INFO.whatsappNumber}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex items-center gap-2 rounded-full bg-[#19C37D] text-[#0B1F17] font-bold px-5 py-2.5 text-sm"
            >
              <MessageCircle className="w-4 h-4" />
              WhatsApp-এ কথা বলুন
            </a>
          </div>
          <div>
            <h4 className="font-bold text-white mb-2">গুরুত্বপূর্ণ ঘোষণা</h4>
            <p className="text-sm text-[#B6C7BE] leading-relaxed">
              ভোটের মাঠ একটি বেসরকারি সেবা, নির্বাচন কমিশন বা কোনো সরকারি প্রতিষ্ঠানের সাথে যুক্ত নয়। চূড়ান্ত তথ্য রিটার্নিং অফিসার / নির্বাচন কমিশন থেকে যাচাই করুন।
            </p>
          </div>
        </div>
        <div className="border-t border-white/10 py-4 text-center text-xs text-[#9AB0A3]">
          © {toBengaliDigits(new Date().getFullYear())} {BRAND_INFO.name} — {BRAND_INFO.operator}, সেতাবগঞ্জ, দিনাজপুর।
        </div>
      </footer>
    </div>
  );
}
